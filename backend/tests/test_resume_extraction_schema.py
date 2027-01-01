import pytest

from app.resume_processing import _career_extraction_schema, deterministic_extract, validate_extraction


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



@pytest.mark.parametrize("confidence", [0, 0.25, 0.5, 0.99, 1, None])
def test_validate_extraction_accepts_confidence_in_range(confidence):
    result = validate_extraction({
        "summary": "Engineer",
        "experiences": [{"company_name": "Example", "confidence": confidence}],
    })
    assert result["experiences"][0]["confidence"] == confidence


@pytest.mark.parametrize("confidence", [-0.01, 1.01, float("nan"), float("inf"), True, "0.8"])
def test_validate_extraction_rejects_invalid_confidence(confidence):
    with pytest.raises(ValueError, match="confidence"):
        validate_extraction({
            "summary": "Engineer",
            "experiences": [{"company_name": "Example", "confidence": confidence}],
        })


@pytest.mark.parametrize("field", ["experiences", "education", "skills", "projects", "certifications"])
def test_validate_extraction_rejects_non_object_fact_instead_of_dropping_it(field):
    with pytest.raises(ValueError, match=field):
        validate_extraction({"summary": "Engineer", field: [{"name": "valid"}, "malformed"]})


def test_validate_extraction_checks_evidence_against_source_text():
    result = validate_extraction({
        "summary": "Engineer",
        "skills": [
            {"name": "Spring Boot", "evidence": "Built Spring Boot services", "confidence": 0.9},
            {"name": "Azure", "evidence": "Designed Azure infrastructure", "confidence": 0.8},
            {"name": "Kafka", "evidence": None, "confidence": None},
        ],
    }, source_text="Built   Spring Boot services for payments.")

    assert result["skills"][0]["evidence_status"] == "source_match"
    assert result["skills"][1]["evidence_status"] == "no_source_match"
    assert result["skills"][2]["evidence_status"] == "missing"


def test_validate_extraction_rejects_non_string_evidence():
    with pytest.raises(ValueError, match="evidence"):
        validate_extraction({
            "summary": "Engineer",
            "skills": [{"name": "Java", "evidence": {"text": "Java"}}],
        })


def test_confidence_schema_declares_zero_to_one_bounds():
    schema = _career_extraction_schema()
    for field in ("experiences", "education", "skills", "projects", "certifications"):
        confidence = schema["properties"][field]["items"]["properties"]["confidence"]
        assert confidence["minimum"] == 0
        assert confidence["maximum"] == 1



def test_validate_extraction_evidence_matching_supports_unicode_and_normalization():
    result = validate_extraction({
        "summary": "Engineer",
        "skills": [{"name": "Kubernetes", "evidence": "Doświadczenie: ŻÓŁĆ"}],
    }, source_text="Doświadczenie — ŻÓŁĆ")
    assert result["skills"][0]["evidence_status"] == "source_match"


def test_validate_extraction_rejects_extremely_large_integer_confidence():
    with pytest.raises(ValueError, match="confidence"):
        validate_extraction({
            "summary": "Engineer",
            "experiences": [{"company_name": "Example", "confidence": 10 ** 10000}],
        })


def test_validate_extraction_does_not_call_literal_match_semantic_verification():
    result = validate_extraction({
        "summary": "Engineer",
        "skills": [{"name": "Java", "evidence": "Java"}],
    }, source_text="Java appears in a list of job requirements.")
    assert result["skills"][0]["evidence_status"] == "source_match"

@pytest.mark.parametrize(
    ("experience_line", "expected_company", "expected_location"),
    [
        ("Product Analyst - Different Company | Remote Jan 2020 - Present", "Different Company", "Remote"),
        ("Product Analyst | Different Company | Remote Jan 2020 - Present", "Different Company", "Remote"),
        ("Product Analyst | Different Company Jan 2020 - Present", "Different Company", None),
        ("Product Analyst — Different Company Jan 2020 - Present", "Different Company", None),
    ],
)
def test_deterministic_extract_parses_common_experience_header_formats(
    experience_line, expected_company, expected_location
):
    resume_text = "\n".join(
        [
            "Candidate Two | Product Analyst",
            "PROFESSIONAL EXPERIENCE",
            experience_line,
            "Delivered measurable improvements.",
            "EDUCATION",
            "BTech | Example Institute 2015-2019",
        ]
    )

    result = deterministic_extract(resume_text)

    assert len(result["experiences"]) == 1
    experience = result["experiences"][0]
    assert experience["job_title"] == "Product Analyst"
    assert experience["company_name"] == expected_company
    assert experience["location"] == expected_location

