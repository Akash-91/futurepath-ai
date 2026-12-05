from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from app import main


class FakeSession:
    def __init__(self, existing_user=None, commit_error=None):
        self.existing_user = existing_user
        self.commit_error = commit_error
        self.added = None
        self.committed = False
        self.rolled_back = False

    def scalar(self, _statement):
        return self.existing_user

    def add(self, instance):
        self.added = instance

    def commit(self):
        if self.commit_error:
            raise self.commit_error
        self.committed = True
        self.added.id = uuid4()
        self.added.is_active = True

    def refresh(self, _instance):
        return None

    def rollback(self):
        self.rolled_back = True


@pytest.fixture
def client_and_session(monkeypatch):
    session = FakeSession()
    main.app.dependency_overrides[main.get_db] = lambda: session
    monkeypatch.setattr(main, "hash_password", lambda password: f"hashed:{password}")
    monkeypatch.setattr(main, "create_access_token", lambda subject: "test-session-token")
    with TestClient(main.app) as client:
        yield client, session
    main.app.dependency_overrides.clear()


def test_registration_creates_account_and_http_only_session_cookie(client_and_session):
    client, session = client_and_session

    response = client.post(
        "/auth/register",
        json={
            "username": "akash",
            "email": "Akash@example.com",
            "password": "StrongPassword123",
        },
    )

    assert response.status_code == 201
    body = response.json()
    assert body["username"] == "akash"
    assert body["email"] == "akash@example.com"
    assert "password_hash" not in body
    assert session.committed is True
    assert session.added.password_hash == "hashed:StrongPassword123"

    cookie = response.headers["set-cookie"]
    assert "futurepath_session=test-session-token" in cookie
    assert "httponly" in cookie.lower()
    assert "samesite=lax" in cookie.lower()


def test_registration_rejects_existing_username_or_email(client_and_session):
    client, session = client_and_session
    session.existing_user = object()

    response = client.post(
        "/auth/register",
        json={
            "username": "akash",
            "email": "akash@example.com",
            "password": "StrongPassword123",
        },
    )

    assert response.status_code == 409
    assert response.json()["detail"] == "Username or email is already registered."
    assert session.added is None
    assert session.committed is False


def test_registration_converts_unique_constraint_race_to_conflict(client_and_session):
    client, session = client_and_session
    session.commit_error = IntegrityError("INSERT", {}, Exception("unique violation"))

    response = client.post(
        "/auth/register",
        json={
            "username": "akash",
            "email": "akash@example.com",
            "password": "StrongPassword123",
        },
    )

    assert response.status_code == 409
    assert session.rolled_back is True
    assert "set-cookie" not in response.headers


@pytest.mark.parametrize(
    "payload",
    [
        {"username": "ab", "email": "akash@example.com", "password": "StrongPassword123"},
        {"username": "akash", "email": "not-an-email", "password": "StrongPassword123"},
        {"username": "akash", "email": "akash@example.com", "password": "short"},
    ],
)
def test_registration_rejects_invalid_payloads(client_and_session, payload):
    client, session = client_and_session

    response = client.post("/auth/register", json=payload)

    assert response.status_code == 422
    assert session.added is None
