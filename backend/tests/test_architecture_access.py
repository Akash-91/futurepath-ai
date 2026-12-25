from types import SimpleNamespace

from app.architecture_routes import is_active_architecture_user


def test_architecture_explorer_allows_active_authenticated_user():
    user = SimpleNamespace(is_active=True)
    assert is_active_architecture_user(user)


def test_architecture_explorer_rejects_inactive_user():
    user = SimpleNamespace(is_active=False)
    assert not is_active_architecture_user(user)


def test_architecture_explorer_rejects_missing_user():
    assert not is_active_architecture_user(None)
