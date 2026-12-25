from app.architecture_routes import is_architecture_explorer_allowed


def test_architecture_allowlist_matches_user_id():
    user_id = "0e8b3c18-74b7-4e51-9d24-c4b7f4e3e3a1"
    assert is_architecture_explorer_allowed(user_id, user_id)


def test_architecture_allowlist_trims_entries_and_rejects_unlisted_user():
    allowed = " 0e8b3c18-74b7-4e51-9d24-c4b7f4e3e3a1 , 8f4d0d77-bc7c-4c12-8d58-5c7c1d08aef1 "
    assert is_architecture_explorer_allowed("8f4d0d77-bc7c-4c12-8d58-5c7c1d08aef1", allowed)
    assert not is_architecture_explorer_allowed("other-user-id", allowed)


def test_architecture_allowlist_denies_missing_user_or_empty_configuration():
    assert not is_architecture_explorer_allowed(None, "0e8b3c18-74b7-4e51-9d24-c4b7f4e3e3a1")
    assert not is_architecture_explorer_allowed("0e8b3c18-74b7-4e51-9d24-c4b7f4e3e3a1", "")
