from app.resume_processing import _career_extraction_schema, validate_extraction


def test_career_extraction_schema_is_strict_at_each_object_level():
    schema = _career_extraction_schema()

    def assert_strict(node):
        if isinstance(node, dict):
            if node.get("type") == "object":
                assert node.get("additionalProperties") is False
                assert set(node["required"]) == set(node["properties"])
                for value in node["properties"].values():
                    assert_strict(value)
            for value in node.values():
                assert_strict(value)
        elif isinstance(node, list):
            for value in node:
                assert_strict(value)

    assert_strict(schema)


def test_validate_extraction_normalizes_missing_arrays_and_metadata():
    result = validate_extraction({
        "summary": "Backend engineer",
        "experiences": [{"company_name": "Example", "job_title": "Engineer"}],
    })

    assert result["experiences"][0]["company_name"] == "Example"
    assert result["education"] == []
    assert result["skills"] == []
    assert result["projects"] == []
    assert result["certifications"] == []
    assert result["headline"] == ""


def test_validate_extraction_rejects_malformed_collection():
    try:
        validate_extraction({"summary": "Engineer", "skills": "Java"})
    except ValueError as exc:
        assert "skills" in str(exc)
    else:
        raise AssertionError("Expected malformed skills collection to be rejected")


def test_validate_extraction_rejects_empty_result():
    try:
        validate_extraction({})
    except ValueError as exc:
        assert "no usable career information" in str(exc)
    else:
        raise AssertionError("Expected empty extraction to be rejected")



def test_all_extracted_fact_types_include_evidence_and_confidence():
    schema = _career_extraction_schema()
    for field in ("experiences", "education", "skills", "projects", "certifications"):
        item_schema = schema["properties"][field]["items"]
        assert "evidence" in item_schema["properties"]
        assert "confidence" in item_schema["properties"]
        assert set(item_schema["required"]) == set(item_schema["properties"])
