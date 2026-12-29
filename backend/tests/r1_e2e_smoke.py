"""End-to-end R1 and R2 acceptance smoke test for a fresh CI Compose stack."""
import time
from uuid import uuid4

import httpx


BASE_URL = "http://127.0.0.1:8000"
USERNAME = "ci_r1_acceptance"
EMAIL = "ci-r1-acceptance@example.com"
PASSWORD = "Strong-CI-Password-2026"


def make_pdf(lines: list[str]) -> bytes:
    """Create a minimal one-page, text-based PDF without external tooling."""
    def escape(value: str) -> str:
        return value.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

    commands = ["BT", "/F1 10 Tf", "50 780 Td", "14 TL"]
    for index, line in enumerate(lines):
        if index:
            commands.append("T*")
        commands.append(f"({escape(line)}) Tj")
    commands.append("ET")
    stream = "\n".join(commands).encode("ascii", errors="replace")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
    ]
    output = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for number, obj in enumerate(objects, start=1):
        offsets.append(len(output))
        output.extend(f"{number} 0 obj\n".encode())
        output.extend(obj)
        output.extend(b"\nendobj\n")
    xref_offset = len(output)
    output.extend(f"xref\n0 {len(objects) + 1}\n".encode())
    output.extend(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        output.extend(f"{offset:010d} 00000 n \n".encode())
    output.extend(
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n".encode()
    )
    return bytes(output)


def resume_lines(name: str, role: str, company: str, skill: str) -> list[str]:
    return [
        f"{name} | {role}",
        "PROFESSIONAL SUMMARY",
        f"Experienced {role} with practical delivery experience in {skill}.",
        "TECHNICAL SKILLS",
        f"Tools: {skill}, Python, SQL",
        "PROFESSIONAL EXPERIENCE",
        f"{role} - {company} | Remote Jan 2020 - Present",
        "Delivered measurable improvements and collaborated with cross-functional teams.",
        "EDUCATION",
        "BTech | Example Institute 2015-2019",
        "PROJECTS",
        "Quality Automation Platform | Python",
        "Built a repeatable automated testing workflow.",
        "CERTIFICATIONS",
        "Certified Quality Practitioner",
    ]


def wait_for_job(client: httpx.Client, resume_id: str) -> dict:
    deadline = time.monotonic() + 90
    while time.monotonic() < deadline:
        response = client.get(f"/resumes/{resume_id}/processing-job")
        response.raise_for_status()
        job = response.json()
        if job and job["status"] in {"succeeded", "failed"}:
            assert job["status"] == "succeeded", job
            return job
        time.sleep(1)
    raise AssertionError(f"Resume processing timed out: {resume_id}")


def upload_resume(client: httpx.Client, lines: list[str]) -> str:
    response = client.post(
        "/resumes",
        files={"file": ("acceptance-resume.pdf", make_pdf(lines), "application/pdf")},
    )
    assert response.status_code == 202, response.text
    resume_id = response.json()["id"]
    wait_for_job(client, resume_id)
    return resume_id


def main() -> None:
    with httpx.Client(base_url=BASE_URL, timeout=20, follow_redirects=True) as client:
        health = client.get("/health")
        health.raise_for_status()

        anonymous = httpx.Client(base_url=BASE_URL, timeout=20)
        try:
            assert anonymous.get("/r2/target-roles").status_code in {401, 403}
        finally:
            anonymous.close()

        # Use a fresh identity for every run so the test is repeatable against
        # a persistent local/CI database without deleting existing test data.
        run_id = uuid4().hex[:12]
        test_username = f"ci_r1_{run_id}"
        test_email = f"ci-r1-{run_id}@example.com"

        registered = client.post(
            "/auth/register",
            json={"username": test_username, "email": test_email, "password": PASSWORD},
        )
        assert registered.status_code == 201, registered.text
        user_id = registered.json()["id"]

        # Exercise a real sign-out/sign-in round trip, not only the registration cookie.
        logged_out = client.post("/auth/logout")
        logged_out.raise_for_status()
        login = client.post(
            "/auth/login",
            data={"username": test_username, "password": PASSWORD},
        )
        assert login.status_code == 200, login.text
        assert login.json()["user"]["id"] == user_id

        first_resume = upload_resume(
            client,
            resume_lines("Candidate One", "QA Engineer", "Example Systems", "Selenium"),
        )
        first_primary = client.post(f"/resumes/{first_resume}/primary")
        assert first_primary.status_code == 200, first_primary.text
        assert first_primary.json()["is_primary"] is True
        first_library = client.get("/resumes")
        first_library.raise_for_status()
        assert sum(item["is_primary"] for item in first_library.json()) == 1
        profile = client.get("/r1/career-profile")
        profile.raise_for_status()
        first_profile = profile.json()
        assert first_profile["primary_resume"]["id"] == first_resume, first_profile
        assert first_profile["profile"], first_profile
        assert first_profile["experiences"], first_profile
        assert first_profile["education"], first_profile
        assert first_profile["skills"], first_profile

        # The workspace's profile form sends only the profile section; other extracted
        # sections must remain intact when the user edits a headline or summary.
        partial_save = client.put(
            "/r1/career-profile",
            json={"profile": {"headline": "Partial UI Edit"}},
        )
        assert partial_save.status_code == 200, partial_save.text
        after_partial_save = client.get("/r1/career-profile")
        after_partial_save.raise_for_status()
        first_profile = after_partial_save.json()
        assert first_profile["experiences"], first_profile
        assert first_profile["education"], first_profile
        assert first_profile["skills"], first_profile

        # Persist a user correction, then explicitly confirm it.
        corrected_headline = "User Confirmed Headline"
        update = client.put(
            "/r1/career-profile",
            json={
                "profile": {
                    "headline": corrected_headline,
                    "professional_summary": "User-reviewed and corrected summary.",
                },
                "experiences": first_profile["experiences"],
                "education": first_profile["education"],
                "projects": first_profile["projects"],
                "certifications": first_profile["certifications"],
                "skills": first_profile["skills"],
            },
        )
        assert update.status_code == 200, update.text
        assert update.json()["saved"] is True

        confirm = client.post("/r1/career-profile/confirm")
        assert confirm.status_code == 200, confirm.text
        assert confirm.json()["confirmed"] is True

        confirmed = client.get("/r1/career-profile")
        confirmed.raise_for_status()
        assert confirmed.json()["confirmed"] is True
        assert confirmed.json()["profile"]["headline"] == corrected_headline

        # Editing a confirmed profile must clear confirmation until the user confirms again.
        revised_headline = "User Confirmed Headline - Revised"
        correction_after_confirmation = client.put(
            "/r1/career-profile",
            json={
                "profile": {**confirmed.json()["profile"], "headline": revised_headline},
                "experiences": confirmed.json()["experiences"],
                "education": confirmed.json()["education"],
                "projects": confirmed.json()["projects"],
                "certifications": confirmed.json()["certifications"],
                "skills": confirmed.json()["skills"],
            },
        )
        assert correction_after_confirmation.status_code == 200, correction_after_confirmation.text
        assert correction_after_confirmation.json()["confirmed"] is False
        unconfirmed = client.get("/r1/career-profile")
        assert unconfirmed.status_code == 200
        assert unconfirmed.json()["confirmed"] is False
        reconfirm = client.post("/r1/career-profile/confirm")
        assert reconfirm.status_code == 200 and reconfirm.json()["confirmed"] is True

        # R2 first vertical slice: target role -> JD requirements -> explainable assessment.
        role_response = client.post(
            "/r2/target-roles",
            json={"title": "Senior QA Automation Engineer", "seniority": "Senior", "work_mode": "remote"},
        )
        assert role_response.status_code == 201, role_response.text
        role_id = role_response.json()["id"]
        role_list = client.get("/r2/target-roles")
        assert role_list.status_code == 200 and any(item["id"] == role_id for item in role_list.json())
        role_read = client.get(f"/r2/target-roles/{role_id}")
        assert role_read.status_code == 200 and role_read.json()["title"] == "Senior QA Automation Engineer"
        role_patch = client.patch(f"/r2/target-roles/{role_id}", json={"location": "Remote"})
        assert role_patch.status_code == 200 and role_patch.json()["location"] == "Remote"
        source_response = client.post(
            f"/r2/target-roles/{role_id}/sources",
            json={
                "source_label": "CI acceptance job description",
                "source_text": (
                    "Requirements\n"
                    "- Python and SQL are required\n"
                    "- AWS knowledge is preferred\n"
                    "- Playwright experience is preferred\n"
                    "- Familiarity with proprietary internal platform Zeta"
                ),
            },
        )
        assert source_response.status_code == 201, source_response.text
        assert source_response.json()["requirement_count"] == 5

        # Requirements must be reviewed and explicitly confirmed before matching.
        blocked_assessment = client.post(f"/r2/target-roles/{role_id}/assessments")
        assert blocked_assessment.status_code == 409, blocked_assessment.text
        extracted = client.get(
            f"/r2/target-roles/{role_id}/sources/{source_response.json()['source_id']}/requirements"
        )
        assert extracted.status_code == 200, extracted.text
        reviewed_requirements = extracted.json()["requirements"]
        reviewed_requirements[0]["text"] = "Python engineering experience required"
        incomplete_confirmation = client.post(
            f"/r2/target-roles/{role_id}/sources/{source_response.json()['source_id']}/confirm-requirements",
            json={"requirements": reviewed_requirements[:-1]},
        )
        assert incomplete_confirmation.status_code == 422, incomplete_confirmation.text
        confirmed_requirements = client.post(
            f"/r2/target-roles/{role_id}/sources/{source_response.json()['source_id']}/confirm-requirements",
            json={"requirements": reviewed_requirements},
        )
        assert confirmed_requirements.status_code == 200, confirmed_requirements.text
        assert confirmed_requirements.json()["confirmed"] is True

        assessment_response = client.post(f"/r2/target-roles/{role_id}/assessments")
        assert assessment_response.status_code == 201, assessment_response.text
        assessment = assessment_response.json()
        classifications = [item["classification"] for item in assessment["matches"]]
        assert classifications.count("matched") >= 2, assessment
        assert "missing" in classifications, assessment
        assert "partial" in classifications, assessment
        assert "unknown" in classifications, assessment
        matched_with_evidence = next(
            item for item in assessment["matches"] if item["matched_user_skill_id"]
        )
        evidence_snapshot = matched_with_evidence["evidence_snapshot"]
        assert evidence_snapshot, matched_with_evidence
        assert evidence_snapshot["user_skill_id"] == matched_with_evidence["matched_user_skill_id"]
        assert evidence_snapshot["skill_name"], evidence_snapshot
        assert assessment["source_content_hash"] == source_response.json()["content_hash"]
        retrieved_assessment = client.get(f"/r2/assessments/{assessment['id']}")
        assert retrieved_assessment.status_code == 200, retrieved_assessment.text
        assert assessment["requirements_snapshot_hash"], assessment

        # Editing the source after an assessment must not rewrite its historical requirement snapshot.
        original_match = assessment["matches"][0]
        original_requirement = original_match["requirement"]
        revised_source_requirements = client.get(
            f"/r2/target-roles/{role_id}/sources/{source_response.json()['source_id']}/requirements"
        ).json()["requirements"]
        # Mutate the exact requirement represented by the selected historical match.
        # Several skills can be extracted from one source line, so source_position
        # alone is not a unique ordering key.
        matching_source_requirement = next(
            row for row in revised_source_requirements
            if row["id"] == original_match["requirement_id"]
        )
        matching_source_requirement["text"] = "Revised wording for a future assessment only"
        revise_source = client.post(
            f"/r2/target-roles/{role_id}/sources/{source_response.json()['source_id']}/confirm-requirements",
            json={"requirements": revised_source_requirements},
        )
        assert revise_source.status_code == 200, revise_source.text
        immutable_assessment = client.get(f"/r2/assessments/{assessment['id']}")
        assert immutable_assessment.status_code == 200, immutable_assessment.text
        immutable_matches_by_id = {
            row["requirement_id"]: row for row in immutable_assessment.json()["matches"]
        }
        assert immutable_matches_by_id[original_match["requirement_id"]]["requirement"] == original_requirement
        assert immutable_assessment.json()["requirements_snapshot_hash"] == assessment["requirements_snapshot_hash"]

        actions_response = client.get(f"/r2/assessments/{assessment['id']}/actions")
        assert actions_response.status_code == 200, actions_response.text
        actions = actions_response.json()
        assert actions and any(action["action_type"] == "learning" for action in actions), actions
        assert any(action["action_type"] == "project" for action in actions), actions
        action_update = client.patch(f"/r2/actions/{actions[0]['id']}", json={"status": "in_progress"})
        assert action_update.status_code == 200 and action_update.json()["status"] == "in_progress", action_update.text
        assessment_history = client.get(f"/r2/target-roles/{role_id}/assessments")
        assert assessment_history.status_code == 200 and len(assessment_history.json()) == 1, assessment_history.text

        # Multiple active job descriptions can exist for one role. The assessment
        # must use the exact source the user reviewed, not silently use the newest.
        source_id = source_response.json()["source_id"]
        newer_source = client.post(
            f"/r2/target-roles/{role_id}/sources",
            json={
                "source_label": "Newer posting version",
                "source_text": "Requirements\n- Go and Kubernetes experience required",
            },
        )
        assert newer_source.status_code == 201, newer_source.text
        newer_source_id = newer_source.json()["source_id"]
        newer_requirements = client.get(
            f"/r2/target-roles/{role_id}/sources/{newer_source_id}/requirements"
        ).json()["requirements"]
        newer_confirmation = client.post(
            f"/r2/target-roles/{role_id}/sources/{newer_source_id}/confirm-requirements",
            json={"requirements": newer_requirements},
        )
        assert newer_confirmation.status_code == 200, newer_confirmation.text

        selected_source_assessment = client.post(
            f"/r2/target-roles/{role_id}/assessments",
            json={"source_id": source_id},
        )
        assert selected_source_assessment.status_code == 201, selected_source_assessment.text
        assert selected_source_assessment.json()["source_id"] == source_id
        assert selected_source_assessment.json()["source_content_hash"] == source_response.json()["content_hash"]

        invalid_source_assessment = client.post(
            f"/r2/target-roles/{role_id}/assessments",
            json={"source_id": "not-a-uuid"},
        )
        assert invalid_source_assessment.status_code == 422, invalid_source_assessment.text
        empty_source_assessment = client.post(
            f"/r2/target-roles/{role_id}/assessments",
            json={"source_id": ""},
        )
        assert empty_source_assessment.status_code == 422, empty_source_assessment.text
        foreign_source_assessment = client.post(
            f"/r2/target-roles/{role_id}/assessments",
            json={"source_id": str(uuid4())},
        )
        assert foreign_source_assessment.status_code == 404, foreign_source_assessment.text

        # A source belonging to another target role must not be accepted.
        secondary_role = client.post("/r2/target-roles", json={"title": "Secondary target role"})
        assert secondary_role.status_code == 201, secondary_role.text
        secondary_role_id = secondary_role.json()["id"]
        secondary_source = client.post(
            f"/r2/target-roles/{secondary_role_id}/sources",
            json={"source_text": "Requirements\n- Java experience required"},
        )
        assert secondary_source.status_code == 201, secondary_source.text
        cross_role_source_assessment = client.post(
            f"/r2/target-roles/{role_id}/assessments",
            json={"source_id": secondary_source.json()["source_id"]},
        )
        assert cross_role_source_assessment.status_code == 404, cross_role_source_assessment.text

        assessment_history = client.get(f"/r2/target-roles/{role_id}/assessments")
        assert assessment_history.status_code == 200 and len(assessment_history.json()) == 2, assessment_history.text

        archived_source = client.delete(f"/r2/target-roles/{role_id}/sources/{source_id}")
        assert archived_source.status_code == 204, archived_source.text
        archived_source_assessment = client.post(
            f"/r2/target-roles/{role_id}/assessments",
            json={"source_id": source_id},
        )
        assert archived_source_assessment.status_code == 404, archived_source_assessment.text
        active_sources = client.get(f"/r2/target-roles/{role_id}/sources")
        assert active_sources.status_code == 200 and all(row["id"] != source_id for row in active_sources.json())
        restored_source = client.post(f"/r2/target-roles/{role_id}/sources/{source_id}/restore")
        assert restored_source.status_code == 200 and restored_source.json()["is_active"] is True

        # A second account must not be able to read the first user's target role.
        other = httpx.Client(base_url=BASE_URL, timeout=20)
        try:
            other_run_id = uuid4().hex[:12]
            other_registration = other.post(
                "/auth/register",
                json={
                    "username": f"ci_r2_other_{other_run_id}",
                    "email": f"ci-r2-other-{other_run_id}@example.com",
                    "password": PASSWORD,
                },
            )
            assert other_registration.status_code == 201, other_registration.text
            forbidden_role = other.get(f"/r2/target-roles/{role_id}")
            assert forbidden_role.status_code == 404, forbidden_role.text
            forbidden_actions = other.get(f"/r2/assessments/{assessment['id']}/actions")
            assert forbidden_actions.status_code == 404, forbidden_actions.text
            other_role = other.post("/r2/target-roles", json={"title": "Other user's role"})
            assert other_role.status_code == 201, other_role.text
            other_source = other.post(
                f"/r2/target-roles/{other_role.json()['id']}/sources",
                json={"source_text": "Requirements\n- Rust experience required"},
            )
            assert other_source.status_code == 201, other_source.text
            non_owned_source_assessment = client.post(
                f"/r2/target-roles/{role_id}/assessments",
                json={"source_id": other_source.json()["source_id"]},
            )
            assert non_owned_source_assessment.status_code == 404, non_owned_source_assessment.text
        finally:
            other.close()

        deleted_role = client.delete(f"/r2/target-roles/{role_id}")
        assert deleted_role.status_code == 204, deleted_role.text
        hidden_role = client.get(f"/r2/target-roles/{role_id}")
        assert hidden_role.status_code == 404, hidden_role.text
        deleted_roles = client.get("/r2/target-roles", params={"include_deleted": "true"})
        assert deleted_roles.status_code == 200 and any(row["id"] == role_id and row["deleted_at"] for row in deleted_roles.json())
        restored_role = client.post(f"/r2/target-roles/{role_id}/restore")
        assert restored_role.status_code == 200, restored_role.text

        # Removing a matched skill from the live R1 profile must not erase the
        # evidence snapshot retained by an earlier immutable R2 assessment.
        profile_before_skill_removal = client.get("/r1/career-profile")
        assert profile_before_skill_removal.status_code == 200, profile_before_skill_removal.text
        profile_data = profile_before_skill_removal.json()
        removed_skill_id = evidence_snapshot["user_skill_id"]
        retained_skills = [skill for skill in profile_data["skills"] if skill["id"] != removed_skill_id]
        assert len(retained_skills) == len(profile_data["skills"]) - 1
        profile_edit = client.put(
            "/r1/career-profile",
            json={
                "profile": profile_data["profile"],
                "experiences": profile_data["experiences"],
                "education": profile_data["education"],
                "projects": profile_data["projects"],
                "certifications": profile_data["certifications"],
                "skills": retained_skills,
            },
        )
        assert profile_edit.status_code == 200, profile_edit.text
        assert profile_edit.json()["confirmed"] is False
        profile_reconfirmed = client.post("/r1/career-profile/confirm")
        assert profile_reconfirmed.status_code == 200, profile_reconfirmed.text
        historical_after_profile_edit = client.get(f"/r2/assessments/{assessment['id']}")
        assert historical_after_profile_edit.status_code == 200, historical_after_profile_edit.text
        historical_match = next(
            item for item in historical_after_profile_edit.json()["matches"]
            if item["requirement_id"] == matched_with_evidence["requirement_id"]
        )
        assert historical_match["matched_user_skill_id"] is None
        assert historical_match["evidence_snapshot"] == evidence_snapshot

        # A later resume must create new evidence without overwriting confirmed user data.
        second_resume = upload_resume(
            client,
            resume_lines("Candidate Two", "Product Analyst", "Different Company", "Tableau"),
        )
        after_second_upload = client.get("/r1/career-profile")
        after_second_upload.raise_for_status()
        final_profile = after_second_upload.json()
        second_primary = client.post(f"/resumes/{second_resume}/primary")
        assert second_primary.status_code == 200, second_primary.text
        assert second_primary.json()["is_primary"] is True
        switched_profile = client.get("/r1/career-profile")
        switched_profile.raise_for_status()
        assert switched_profile.json()["primary_resume"]["id"] == second_resume
        primary_extraction = switched_profile.json()["primary_resume"]["extraction"]
        assert primary_extraction and primary_extraction["run_number"] == 1, switched_profile.json()["primary_resume"]
        assert primary_extraction["data"].get("experiences"), primary_extraction
        assert any(
            row.get("company_name") == "Different Company"
            for row in primary_extraction["data"]["experiences"]
        ), primary_extraction["data"].get("experiences")
        assert final_profile["confirmed"] is True
        assert final_profile["profile"]["headline"] == revised_headline
        assert first_resume != second_resume


        # A newly uploaded resume is retained as evidence while the profile is
        # confirmed. Explicit acceptance imports one selected fact without
        # changing the user's confirmed headline or other existing facts.
        second_history = client.get(f"/r1/resumes/{second_resume}/extractions")
        assert second_history.status_code == 200, second_history.text
        second_run = second_history.json()["runs"][0]
        second_detail = client.get(f"/r1/extractions/{second_run['id']}")
        assert second_detail.status_code == 200, second_detail.text
        second_experience = next(
            (row for row in second_detail.json()["evidence"] if row["fact_type"] == "experience"),
            None,
        )
        assert second_experience and not second_experience["fact_entity_id"], second_detail.json()
        accepted = client.post(
            f"/r1/evidence/{second_experience['id']}/review",
            json={"action": "accepted", "note": "Explicitly imported from second resume."},
        )
        assert accepted.status_code == 200, accepted.text
        assert accepted.json()["fact_entity_id"]
        accepted_profile = client.get("/r1/career-profile")
        assert accepted_profile.status_code == 200
        accepted_data = accepted_profile.json()
        assert any(
            row["company_name"] == "Different Company"
            for row in accepted_data["experiences"]
        ), accepted_data["experiences"]
        assert accepted_data["profile"]["headline"] == revised_headline
        duplicate_review = client.post(
            f"/r1/evidence/{second_experience['id']}/review",
            json={"action": "rejected"},
        )
        assert duplicate_review.status_code == 409, duplicate_review.text

        # Cross-resume conflict discovery is user-scoped and available even when
        # there are currently no conflicting records.
        conflicts_response = client.get("/r1/career-profile/conflicts")
        assert conflicts_response.status_code == 200, conflicts_response.text
        assert "conflicts" in conflicts_response.json()

        # Immutable extraction history, evidence persistence, comparison and reprocessing.
        history_before = client.get(f"/r1/resumes/{first_resume}/extractions")
        assert history_before.status_code == 200, history_before.text
        runs_before = history_before.json()["runs"]
        assert len(runs_before) >= 1, runs_before
        first_run_detail = client.get(f"/r1/extractions/{runs_before[0]['id']}")
        assert first_run_detail.status_code == 200, first_run_detail.text
        evidence_rows = first_run_detail.json()["evidence"]
        assert evidence_rows, first_run_detail.json()
        experience_evidence = next(
            (row for row in evidence_rows if row["fact_type"] == "experience"),
            None,
        )
        assert experience_evidence and experience_evidence["fact_entity_id"], evidence_rows
        review = client.post(
            f"/r1/evidence/{experience_evidence['id']}/review",
            json={
                "action": "corrected",
                "corrected_fact": {
                    "description": "User-reviewed evidence correction from R1 E2E.",
                },
                "note": "Validated correction workflow.",
            },
        )
        assert review.status_code == 200, review.text
        assert review.json()["review_status"] == "corrected"
        immutable_detail = client.get(f"/r1/extractions/{runs_before[0]['id']}")
        immutable_detail.raise_for_status()
        reviewed_row = next(
            row for row in immutable_detail.json()["evidence"]
            if row["id"] == experience_evidence["id"]
        )
        assert reviewed_row["extracted_fact"] == experience_evidence["extracted_fact"]
        assert reviewed_row["corrected_fact"]["description"] == "User-reviewed evidence correction from R1 E2E."
        rejected_candidate = next(
            (row for row in evidence_rows if row["fact_type"] == "skill" and row["review_status"] == "pending"),
            None,
        )
        if rejected_candidate:
            rejected = client.post(
                f"/r1/evidence/{rejected_candidate['id']}/review",
                json={"action": "rejected", "note": "Rejected in automated acceptance test."},
            )
            assert rejected.status_code == 200, rejected.text
            assert rejected.json()["review_status"] == "rejected"

        # A reprocess creates a new immutable run and does not overwrite the confirmed profile.
        reprocess = client.post(f"/r1/resumes/{first_resume}/reprocess")
        assert reprocess.status_code == 202, reprocess.text
        wait_for_job(client, first_resume)
        history_after = client.get(f"/r1/resumes/{first_resume}/extractions")
        assert history_after.status_code == 200, history_after.text
        runs_after = history_after.json()["runs"]
        assert len(runs_after) == len(runs_before) + 1, runs_after
        compare = client.get(
            f"/r1/resumes/{first_resume}/extractions/compare",
            params={"from_run": runs_before[0]["id"], "to_run": runs_after[0]["id"]},
        )
        assert compare.status_code == 200, compare.text
        assert "added" in compare.json() and "removed" in compare.json() and "changed" in compare.json()
        after_reprocess = client.get("/r1/career-profile")
        assert after_reprocess.status_code == 200
        assert after_reprocess.json()["profile"]["headline"] == revised_headline

        print(
            "R1 + R2 E2E PASS:",
            {
                "user_id": user_id,
                "first_resume_id": first_resume,
                "second_resume_id": second_resume,
                "registration_login": "passed",
                "worker_extraction": "passed",
                "profile_correction": "passed",
                "profile_confirmation": "passed",
                "confirmed_profile_protection": "passed",
                "explicit_second_resume_import": "passed",
                "extraction_history": "passed",
                "evidence_persistence": "passed",
                "evidence_review_correction": "passed",
                "evidence_review_rejection": "passed",
                "review_decision_is_one_time": "passed",
                "reprocessing": "passed",
                "run_comparison": "passed",
                "multi_resume_conflict_discovery": "passed",
                "r2_target_role_lifecycle": "passed",
                "r2_requirement_review_confirmation": "passed",
                "r2_evidence_based_assessment": "passed",
                "r2_immutable_assessment_snapshots": "passed",
                "r2_evidence_snapshot_immutability": "passed",
                "r2_explicit_source_selection": "passed",
                "r2_career_action_progress": "passed",
                "r2_assessment_history": "passed",
                "r2_cross_user_isolation": "passed",
            },
        )


if __name__ == "__main__":
    main()
