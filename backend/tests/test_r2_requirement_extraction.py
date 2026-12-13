from app.r2_routes import _canonical, _requirements


def test_requirement_parser_extracts_known_skills_and_importance():
    parsed = _requirements(
        """
        Requirements
        - Strong Python and SQL experience required
        - AWS knowledge is preferred
        - Experience collaborating with cross-functional teams
        """
    )
    assert len(parsed) == 3
    assert parsed[0][1] == "python"
    assert parsed[0][2] == "required"
    assert parsed[1][1] == "aws"
    assert parsed[1][2] == "preferred"
    assert parsed[2][1] is None


def test_skill_aliases_normalize_to_canonical_names():
    assert _canonical("Experience with PostgreSQL and postgres") == "postgresql"
    assert _canonical("K8s cluster operations") == "kubernetes"
    assert _canonical("PowerBI dashboards") == "power bi"


def test_unknown_requirements_are_not_guessed():
    parsed = _requirements("- Familiarity with proprietary internal platform Zeta")
    assert parsed[0][1] is None
