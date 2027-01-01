from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi import HTTPException

from app import learning_routes
from app.learning_routes import SessionCompletion, SessionHeartbeat, SessionStart


class FakeSession:
    def __init__(self, row=None):
        self.row = row
        self.added = None
        self.commits = 0

    def get(self, _model, _key):
        return self.row

    def scalar(self, _statement):
        return self.row

    def add(self, row):
        self.added = row
        self.row = row

    def commit(self):
        self.commits += 1


@pytest.fixture
def user(monkeypatch):
    account = SimpleNamespace(id=uuid4(), is_active=True)
    monkeypatch.setattr(learning_routes, "current_user", lambda request, db: account)
    return account


def test_start_creates_user_scoped_learning_visit(user):
    db = FakeSession()
    session_id = uuid4()
    response = learning_routes.start_session(
        SessionStart(session_id=session_id, content_id="postgres.indexes",
                     content_title="PostgreSQL indexes", mode="book"),
        SimpleNamespace(), db,
    )
    assert response == {"session_id": str(session_id), "created": True}
    assert db.added.user_id == user.id
    assert db.added.content_id == "postgres.indexes"
    assert db.commits == 1


def test_start_is_idempotent_for_same_user_and_session(user):
    existing = SimpleNamespace(id=uuid4(), user_id=user.id, content_id="postgres.indexes")
    db = FakeSession(existing)
    response = learning_routes.start_session(
        SessionStart(session_id=existing.id, content_id="postgres.indexes",
                     content_title="PostgreSQL indexes"),
        SimpleNamespace(), db,
    )
    assert response["created"] is False
    assert db.commits == 1


def test_start_rejects_session_id_owned_by_another_user(user):
    db = FakeSession(SimpleNamespace(id=uuid4(), user_id=uuid4()))
    with pytest.raises(HTTPException) as error:
        learning_routes.start_session(
            SessionStart(session_id=uuid4(), content_id="postgres.indexes",
                         content_title="PostgreSQL indexes"),
            SimpleNamespace(), db,
        )
    assert error.value.status_code == 409


def test_heartbeat_is_idempotent_and_caps_reported_time(user):
    row = SimpleNamespace(
        id=uuid4(), user_id=user.id, active_seconds=0, progress=0.0,
        interaction_count=0, last_heartbeat_seq=0, completed=False,
        last_seen_at=datetime.now(timezone.utc) - timedelta(seconds=40),
    )
    db = FakeSession(row)
    payload = SessionHeartbeat(sequence=1, active_seconds_delta=30, progress=0.45, interaction_count=3)
    first = learning_routes.heartbeat(row.id, payload, SimpleNamespace(), db)
    second = learning_routes.heartbeat(row.id, payload, SimpleNamespace(), db)
    assert first["active_seconds"] == 30
    assert second["active_seconds"] == 30
    assert row.last_heartbeat_seq == 1
    assert row.progress == 0.45


def test_heartbeat_rejects_payload_larger_than_delta_limit():
    with pytest.raises(ValueError):
        SessionHeartbeat(sequence=1, active_seconds_delta=31, progress=0.2, interaction_count=0)


def test_completion_requires_self_check_and_minimum_server_recorded_engagement(user):
    row = SimpleNamespace(id=uuid4(), user_id=user.id, active_seconds=45, progress=0.8,
                           completed=False, completed_at=None, reflection_char_count=0)
    db = FakeSession(row)
    with pytest.raises(HTTPException) as error:
        learning_routes.complete_session(row.id, SessionCompletion(reflection_char_count=60, self_checked=False), SimpleNamespace(), db)
    assert error.value.status_code == 422
    result = learning_routes.complete_session(row.id, SessionCompletion(reflection_char_count=60, self_checked=True), SimpleNamespace(), db)
    assert result["completed"] is True
    assert row.reflection_char_count == 60
    assert db.commits == 1


def test_completion_rejects_insufficient_engagement(user):
    row = SimpleNamespace(id=uuid4(), user_id=user.id, active_seconds=10, progress=0.3,
                           completed=False, completed_at=None, reflection_char_count=0)
    with pytest.raises(HTTPException) as error:
        learning_routes.complete_session(row.id, SessionCompletion(reflection_char_count=60, self_checked=True), SimpleNamespace(), FakeSession(row))
    assert error.value.status_code == 409


def test_learning_session_cannot_be_read_or_updated_by_another_user(user):
    db = FakeSession(None)
    with pytest.raises(HTTPException) as error:
        learning_routes._owned_session(db, user, uuid4())
    assert error.value.status_code == 404



def test_heartbeat_cannot_claim_more_time_than_server_observed(user):
    row = SimpleNamespace(
        id=uuid4(), user_id=user.id, active_seconds=0, progress=0.0,
        interaction_count=0, last_heartbeat_seq=0, completed=False,
        last_seen_at=datetime.now(timezone.utc),
    )
    db = FakeSession(row)
    result = learning_routes.heartbeat(
        row.id, SessionHeartbeat(sequence=1, active_seconds_delta=30, progress=0.1, interaction_count=0),
        SimpleNamespace(), db,
    )
    assert result["active_seconds"] <= 5
