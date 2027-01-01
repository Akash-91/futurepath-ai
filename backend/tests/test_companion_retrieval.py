from app.companion.retrieval import retrieve_knowledge


def test_retrieval_returns_only_bundled_project_sources():
    results = retrieve_knowledge("How does the FastAPI backend use PostgreSQL and Redis?")
    assert results
    assert all(item.source_path.startswith("app/companion/knowledge/") for item in results)
    assert any("architecture" in item.title.lower() or "backend" in item.title.lower() for item in results)


def test_retrieval_is_empty_for_unrelated_query():
    results = retrieve_knowledge("zebra astrophysics volcano")
    assert results == []


def test_retrieval_is_bounded():
    results = retrieve_knowledge("FuturePath architecture backend frontend PostgreSQL Redis", limit=2)
    assert len(results) <= 2
