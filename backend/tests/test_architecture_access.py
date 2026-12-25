from app.architecture_routes import is_architecture_explorer_allowed


def test_architecture_allowlist_matches_email_case_insensitively():
    assert is_architecture_explorer_allowed("Dev@Example.com", "dev@example.com, ops@example.com")


def test_architecture_allowlist_trims_entries_and_rejects_unlisted_email():
    assert is_architecture_explorer_allowed("ops@example.com", " dev@example.com , ops@example.com ")
    assert not is_architecture_explorer_allowed("other@example.com", "dev@example.com")


def test_architecture_allowlist_denies_missing_email_or_empty_configuration():
    assert not is_architecture_explorer_allowed(None, "dev@example.com")
    assert not is_architecture_explorer_allowed("dev@example.com", "")
