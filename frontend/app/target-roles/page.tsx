'use client';

import { useCallback, useEffect, useState } from "react";
import { apiFetch, apiJson } from "../lib/api";
import { EmptyState, LoadingState } from "../ui/PageStates";

type TargetRole = { id: string; title: string; seniority?: string | null; location?: string | null; work_mode?: string | null; is_active?: boolean; deleted_at?: string | null }; 
type RoleSource = { id: string; source_label: string | null; original_filename: string | null; content_type: string | null; file_size_bytes: number | null; content_hash: string; is_active: boolean; requirements_confirmed_at: string | null; created_at: string };
type Requirement = { id: string; text: string; skill: string | null; importance: string };
type MatchEvidence = { user_skill_id: string; skill_name: string; skill_category: string | null; proficiency_level: number | null; years_experience: number | null; last_used_date: string | null; evidence_notes: string | null; source_resume_id: string | null };
type Match = { requirement_id: string; requirement: string; skill: string | null; importance: string; classification: string; score: number; rationale: string; evidence_snapshot: MatchEvidence | null };
type CareerAction = { id: string; action_type: string; skill: string; title: string; description: string; priority: string; status: "not_started" | "in_progress" | "completed" };
type Assessment = { id: string; source_id: string; overall_score: number | null; known_requirement_count: number; unknown_requirement_count: number; scoring_version: string; matches: Match[] };
type AssessmentHistoryItem = { id: string; source_id: string; overall_score: number | null; known_requirement_count: number; unknown_requirement_count: number; created_at: string };
type CareerProfileForSuggestions = {
  primary_resume?: { original_filename?: string | null } | null;
  profile?: { headline?: string | null; professional_summary?: string | null; target_roles?: string[] | null };
  experiences?: Array<{ job_title?: string | null; company_name?: string | null; description?: string | null }>;
  skills?: Array<{ name?: string | null; category?: string | null }>;
};

function deriveSuggestedRoles(data: CareerProfileForSuggestions): string[] {
  const profile = data.profile ?? {};
  const experienceText = (data.experiences ?? []).flatMap(item => [item.job_title, item.company_name, item.description]).filter(Boolean).join(" ");
  const skillText = (data.skills ?? []).flatMap(item => [item.name, item.category]).filter(Boolean).join(" ");
  const evidence = [profile.headline, profile.professional_summary, experienceText, skillText].filter(Boolean).join(" ").toLowerCase();
  const extracted = (profile.target_roles ?? []).filter((value): value is string => typeof value === "string" && value.trim().length > 0).map(value => value.trim());
  const candidates = [
    { title: "Senior Java Backend Engineer", terms: ["java", "spring", "microservices", "kafka", "redis", "jpa", "hibernate"] },
    { title: "Lead Backend Engineer", terms: ["java", "spring", "backend", "microservices", "technical lead", "mentoring", "architecture"] },
    { title: "Solution Architect", terms: ["architecture", "system design", "microservices", "integration", "cloud", "solution"] },
    { title: "Cloud Solutions Architect", terms: ["azure", "aws", "gcp", "cloud", "kubernetes", "docker", "terraform"] },
    { title: "Platform Engineer", terms: ["kubernetes", "docker", "terraform", "devops", "ci/cd", "platform", "observability"] },
    { title: "Senior Software Engineer", terms: ["software engineer", "software developer", "full stack", "application development", "engineering"] },
    { title: "Engineering Manager", terms: ["engineering manager", "team lead", "people management", "delivery lead"] }
  ];
  const ranked = candidates.map(candidate => ({ ...candidate, score: candidate.terms.reduce((score, term) => score + (evidence.includes(term) ? 1 : 0), 0) }))
    .filter(candidate => candidate.score > 0).sort((a, b) => b.score - a.score);
  const output: string[] = [];
  for (const role of [...extracted, ...ranked.map(item => item.title)]) {
    if (!output.some(item => item.toLowerCase() === role.toLowerCase())) output.push(role);
    if (output.length === 4) break;
  }
  const fallbackTitle = (data.experiences ?? []).find(item => item.job_title?.trim())?.job_title?.trim();
  for (const role of [fallbackTitle, "Senior Software Engineer", "Backend Engineer", "Solution Architect"]) {
    if (role && !output.some(item => item.toLowerCase() === role.toLowerCase())) output.push(role);
    if (output.length === 4) break;
  }
  return output;
}


export default function TargetRolesPage() {
  const [roles, setRoles] = useState<TargetRole[]>([]);
  const [roleId, setRoleId] = useState("");
  const [title, setTitle] = useState("");
  const [suggestedRoles, setSuggestedRoles] = useState<string[]>([]);
  const [activeResumeName, setActiveResumeName] = useState("");
  const [selectedSuggestedRole, setSelectedSuggestedRole] = useState("");
  const [seniority, setSeniority] = useState("Mid-level");
  const [sourceText, setSourceText] = useState("");
  const [sourceLabel, setSourceLabel] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [jdInputMode, setJdInputMode] = useState<"paste" | "upload">("paste");
  const [sources, setSources] = useState<RoleSource[]>([]);
  const [showDeletedRoles, setShowDeletedRoles] = useState(false);
  const [editingRoleId, setEditingRoleId] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editSeniority, setEditSeniority] = useState("");
  const [requirements, setRequirements] = useState<Requirement[]>([]);
  const [activeSourceId, setActiveSourceId] = useState("");
  const [requirementsConfirmed, setRequirementsConfirmed] = useState(false);
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [actions, setActions] = useState<CareerAction[]>([]);
  const [assessmentHistory, setAssessmentHistory] = useState<AssessmentHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadRoles = useCallback(async () => {
    await apiJson("/auth/me");
    const [data, careerProfile] = await Promise.all([
      apiJson<TargetRole[]>(`/r2/target-roles?include_deleted=${showDeletedRoles}`),
      apiJson<CareerProfileForSuggestions>("/r1/career-profile"),
    ]);
    setRoles(data);
    setActiveResumeName(careerProfile.primary_resume?.original_filename ?? "");
    setSuggestedRoles(deriveSuggestedRoles(careerProfile).filter(suggestion => !data.some(role => !role.deleted_at && role.title.trim().toLowerCase() === suggestion.toLowerCase())));
    setRoleId(current => data.some(role => role.id === current && !role.deleted_at) ? current : (data.find(role => !role.deleted_at)?.id ?? ""));
  }, [showDeletedRoles]);

  const loadSources = useCallback(async () => {
    if (!roleId) { setSources([]); setAssessmentHistory([]); return; }
    const data = await apiJson<RoleSource[]>(`/r2/target-roles/${roleId}/sources?include_archived=true`);
    setSources(data);
    const history = await apiJson<AssessmentHistoryItem[]>(`/r2/target-roles/${roleId}/assessments`);
    setAssessmentHistory(history);
  }, [roleId]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      void loadSources().catch(e => {
        if (active) setError(e instanceof Error ? e.message : "Unable to load job description sources.");
      });
    });
    return () => { active = false; };
  }, [loadSources]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      void loadRoles()
        .catch(e => {
          if (active) setError(e instanceof Error ? e.message : "Unable to load target roles.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    });
    return () => { active = false; };
  }, [loadRoles]);

  async function createRole(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const role = await apiJson<TargetRole>("/r2/target-roles", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, seniority }),
      });
      await loadRoles();
      setRoleId(role.id);
      setTitle("");
      setSelectedSuggestedRole("");
      setNotice("Target role created. Add a job description to continue.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to create target role."); }
    finally { setBusy(false); }
  }

  async function addSource(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!roleId) { setError("Create or select a target role first."); return; }
    setBusy(true); setError(""); setNotice(""); setAssessment(null);
    try {
      const result = await apiJson<{source_id: string; requirements?: Requirement[]; requirement_count: number}>(`/r2/target-roles/${roleId}/sources`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source_text: sourceText, source_label: sourceLabel || "Pasted job description" }),
      });
      setActiveSourceId(result.source_id);
      setRequirements(result.requirements ?? []);
      setRequirementsConfirmed(false);
      setActions([]);
      await loadSources();
      setNotice(`Saved job description and extracted ${result.requirement_count} requirements. Review and confirm them before assessment.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to process job description."); }
    finally { setBusy(false); }
  }


  async function uploadSource(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!roleId || !selectedFile) { setError("Select a PDF or DOCX job description first."); return; }
    setBusy(true); setError(""); setNotice(""); setAssessment(null);
    try {
      const form = new FormData();
      form.append("file", selectedFile);
      if (sourceLabel.trim()) form.append("source_label", sourceLabel.trim());
      const response = await apiFetch(`/r2/target-roles/${roleId}/sources/upload`, { method: "POST", body: form });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        const detail = result && typeof result === "object" && "detail" in result ? String(result.detail) : `Upload failed (${response.status}).`;
        throw new Error(detail);
      }
      setActiveSourceId(result.source_id);
      setRequirements(result.requirements ?? []);
      setRequirementsConfirmed(false);
      setActions([]);
      setSelectedFile(null);
      await loadSources();
      setNotice(`Uploaded ${selectedFile.name} and extracted ${result.requirement_count} requirements. Review and confirm them before assessment.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to upload job description."); }
    finally { setBusy(false); }
  }

  async function reviewSource(sourceId: string) {
    if (!roleId) return;
    setBusy(true); setError(""); setAssessment(null); setActions([]);
    try {
      const result = await apiJson<{requirements: Requirement[]; requirements_confirmed_at: string | null}>("/r2/target-roles/" + roleId + "/sources/" + sourceId + "/requirements");
      setActiveSourceId(sourceId);
      setRequirements(result.requirements);
      setRequirementsConfirmed(Boolean(result.requirements_confirmed_at));
      setNotice(result.requirements_confirmed_at ? "Loaded previously confirmed requirements. You can review or update them." : "Review and correct the extracted requirements, then confirm them.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load job requirements."); }
    finally { setBusy(false); }
  }

  function updateRequirement(index: number, patch: Partial<Requirement>) {
    setRequirements(current => current.map((item, i) => i === index ? { ...item, ...patch } : item));
    setRequirementsConfirmed(false);
    setAssessment(null);
    setActions([]);
  }

  async function confirmRequirements() {
    if (!roleId || !activeSourceId || requirements.length === 0) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await apiJson("/r2/target-roles/" + roleId + "/sources/" + activeSourceId + "/confirm-requirements", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requirements }),
      });
      setRequirementsConfirmed(true);
      await loadSources();
      setNotice("Job requirements confirmed. You can now run the career gap assessment.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to confirm job requirements."); }
    finally { setBusy(false); }
  }
  async function archiveSource(sourceId: string) {
    if (!roleId) return;
    setBusy(true); setError("");
    try {
      await apiFetch(`/r2/target-roles/${roleId}/sources/${sourceId}`, { method: "DELETE" });
      await loadSources();
      if (activeSourceId === sourceId) {
        setActiveSourceId("");
        setRequirements([]);
        setRequirementsConfirmed(false);
        setAssessment(null);
        setActions([]);
      }
      setNotice("Job description archived. Existing assessments are retained.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to archive job description."); }
    finally { setBusy(false); }
  }

  async function restoreSource(sourceId: string) {
    if (!roleId) return;
    setBusy(true); setError("");
    try {
      await apiJson(`/r2/target-roles/${roleId}/sources/${sourceId}/restore`, { method: "POST" });
      await loadSources();
      setNotice("Job description restored.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to restore job description."); }
    finally { setBusy(false); }
  }


  async function saveRoleEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingRoleId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await apiJson(`/r2/target-roles/${editingRoleId}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: editTitle, seniority: editSeniority }),
      });
      setEditingRoleId("");
      await loadRoles();
      setNotice("Target role updated.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to update target role."); }
    finally { setBusy(false); }
  }

  async function setRoleActive(role: TargetRole, active: boolean) {
    setBusy(true); setError("");
    try {
      await apiJson(`/r2/target-roles/${role.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: active }),
      });
      await loadRoles();
      setNotice(active ? "Target role restored." : "Target role archived.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to update target role."); }
    finally { setBusy(false); }
  }

  async function deleteRole(role: TargetRole) {
    if (!window.confirm(`Move "${role.title}" to deleted roles? Its assessments will be retained.`)) return;
    setBusy(true); setError("");
    try {
      await apiFetch(`/r2/target-roles/${role.id}`, { method: "DELETE" });
      await loadRoles();
      setNotice("Target role moved to deleted roles. Assessment history was preserved.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to delete target role."); }
    finally { setBusy(false); }
  }

  async function restoreRole(roleIdToRestore: string) {
    setBusy(true); setError("");
    try {
      await apiJson(`/r2/target-roles/${roleIdToRestore}/restore`, { method: "POST" });
      await loadRoles();
      setNotice("Target role restored.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to restore target role."); }
    finally { setBusy(false); }
  }

  async function runAssessment() {
    if (!roleId || !activeSourceId || !requirementsConfirmed) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await apiJson<Assessment>(`/r2/target-roles/${roleId}/assessments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source_id: activeSourceId }),
      });
      const actionRows = await apiJson<CareerAction[]>(`/r2/assessments/${result.id}/actions`);
      setAssessment(result);
      setActions(actionRows);
      const history = await apiJson<AssessmentHistoryItem[]>(`/r2/target-roles/${roleId}/assessments`);
      setAssessmentHistory(history);
      setNotice("Assessment saved with an actionable development plan. The score reflects known requirements only.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to create assessment."); }
    finally { setBusy(false); }
  }

  async function viewPastAssessment(assessmentId: string) {
    setBusy(true); setError("");
    try {
      const result = await apiJson<Assessment>("/r2/assessments/" + assessmentId);
      const actionRows = await apiJson<CareerAction[]>("/r2/assessments/" + assessmentId + "/actions");
      setAssessment(result);
      setActions(actionRows);
      setNotice("Loaded the saved assessment snapshot and its action progress.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load assessment history."); }
    finally { setBusy(false); }
  }
  async function updateActionStatus(actionId: string, status: CareerAction["status"]) {
    setBusy(true); setError("");
    try {
      await apiJson("/r2/actions/" + actionId, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      setActions(current => current.map(action => action.id === actionId ? { ...action, status } : action));
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to update action progress."); }
    finally { setBusy(false); }
  }
  if (loading) return <LoadingState title="Loading target roles" description="Retrieving your saved roles and requirements." />;

  return <main className="workspace-shell">
    <div className="workspace-container">
      <header className="workspace-nav">
        <a className="workspace-brand" href="/welcome"><span className="brand-mark"><span /></span><span>futurepath<span className="brand-ai">.ai</span></span></a>
        <div className="nav-actions"><a className="ghost-button" href="/welcome">Career workspace</a><a className="ghost-button" href="/architecture">Behind the Scenes</a></div>
      </header>
      <section className="workspace-hero">
        <div><p className="workspace-kicker">R2 · TARGET ROLE INTELLIGENCE</p><h1>Understand your role gap.</h1><p>Compare a job description with skills you have explicitly confirmed in your career profile. Every match includes its reasoning.</p>{activeResumeName && <p className="r2-active-profile">Using active profile: <strong>{activeResumeName}</strong> · Change the primary resume in Resume Library to switch career context.</p>}</div>
        <div className="hero-status"><span className="status-dot" /> EVIDENCE-BASED MATCHING</div>
      </section>

      {error && <section className="workspace-alert" role="alert"><strong>Could not complete this step.</strong><span>{error}</span><button onClick={() => setError("")}>Dismiss</button></section>}
      {notice && <p className="r2-notice" role="status">{notice}</p>}

      <div className="r2-layout">
        <section className="workspace-card">
          <p className="card-kicker">01 · TARGET ROLE</p>
          <h2 className="r2-card-title">Choose Your Career Direction</h2><p className="r2-role-intro">Start with a role that matches your background, or type the role you want to grow into.</p>
          <label className="r2-field">Existing target role
            <select value={roleId} onChange={e => { setRoleId(e.target.value); setAssessment(null); setRequirements([]); setActiveSourceId(""); setRequirementsConfirmed(false); setActions([]); }} className="r2-control">
              <option value="">Select a target role</option>
              {roles.filter(role => !role.deleted_at).map(role => <option key={role.id} value={role.id}>{role.title}{role.is_active ? "" : " · archived"}</option>)}
            </select>
          </label>
          <label className="r2-field r2-checkbox-field"><input type="checkbox" checked={showDeletedRoles} onChange={e => setShowDeletedRoles(e.target.checked)} /> <span>Show deleted roles</span></label>
          {roles.map(role => <div className="r2-source-row r2-role-row" key={role.id}><span>{role.title}{role.deleted_at ? " · deleted" : ""}</span><div className="r2-role-actions">{role.deleted_at ? <button className="r2-action-restore" type="button" onClick={() => restoreRole(role.id)} disabled={busy}>Restore</button> : <><button className="r2-action-edit" type="button" onClick={() => { setEditingRoleId(role.id); setEditTitle(role.title); setEditSeniority(role.seniority ?? ""); }} disabled={busy}>Edit</button><button className="r2-action-archive" type="button" onClick={() => setRoleActive(role, !role.is_active)} disabled={busy}>{role.is_active ? "Archive" : "Restore"}</button><button className="r2-action-delete" type="button" onClick={() => deleteRole(role)} disabled={busy}>Delete</button></>}</div></div>)}
          {editingRoleId && <form onSubmit={saveRoleEdit} className="r2-form"><label className="r2-field">Edit target role title<input className="r2-control" value={editTitle} onChange={e => setEditTitle(e.target.value)} maxLength={200} required /></label><label className="r2-field">Seniority<input className="r2-control" value={editSeniority} onChange={e => setEditSeniority(e.target.value)} maxLength={80} /></label><div><button className="save-button" type="submit" disabled={busy}>Save changes</button><button className="ghost-button" type="button" onClick={() => setEditingRoleId("")}>Cancel</button></div></form>}
          {roles.length === 0 && <EmptyState title="No target roles yet" description="Create your first target role to start comparing job requirements with your confirmed career profile." />}
          <form onSubmit={createRole} className="r2-form">
            <div className="r2-role-suggestions">
              <div className="r2-suggestion-heading">
                <div><span className="r2-suggestion-eyebrow">PERSONALISED STARTING POINTS</span><strong>Roles that may fit your experience</strong></div>
                <small>Based on your extracted skills, headline and work history. These are suggestions—not a decision about your career.</small>
              </div>
              <div className="r2-suggestion-grid">
                {suggestedRoles.map((role, index) => (
                  <button className={selectedSuggestedRole === role ? "r2-suggestion-card is-selected" : "r2-suggestion-card"} type="button" key={role}
                    onClick={() => { setSelectedSuggestedRole(role); setTitle(role); }} aria-pressed={selectedSuggestedRole === role}>
                    <span className="r2-suggestion-number">0{index + 1}</span><strong>{role}</strong>
                    <small>{selectedSuggestedRole === role ? "Selected — ready to create" : "Use this role"}</small>
                  </button>
                ))}
              </div>
            </div>
            <label className="r2-field r2-manual-role">Or write your own target role
              <input className="r2-control" value={title} onChange={e => { setTitle(e.target.value); setSelectedSuggestedRole(""); }} placeholder="Type any role, e.g. Principal Backend Engineer" maxLength={200} required />
              <small>You can edit a suggestion above or enter a completely different role here.</small>
            </label>
            <label className="r2-field">Seniority
              <select className="r2-control" value={seniority} onChange={e => setSeniority(e.target.value)}>
                <option>Entry-level</option><option>Mid-level</option><option>Senior</option><option>Lead</option><option>Principal</option>
              </select>
            </label>
            <button className="save-button" type="submit" disabled={busy}>{busy ? "Working…" : "Create target role"} <span>→</span></button>
          </form>
        </section>

        <section className="workspace-card">
          <p className="card-kicker">02 · JOB DESCRIPTION</p>
          <h2 className="r2-card-title">Add the role requirements</h2>
          <div className="r2-jd-intake">
            <div className="r2-jd-intake-heading">
              <div><span className="r2-intake-step">START HERE</span><h3>Bring in a job description</h3><p>Paste the posting or upload the original document. We will extract requirements for your review.</p></div>
            </div>
            <div className="r2-jd-tabs" role="tablist" aria-label="Job description input method">
              <button type="button" role="tab" aria-selected={jdInputMode === "paste"} className={jdInputMode === "paste" ? "active" : ""} onClick={() => setJdInputMode("paste")}>Paste text</button>
              <button type="button" role="tab" aria-selected={jdInputMode === "upload"} className={jdInputMode === "upload" ? "active" : ""} onClick={() => setJdInputMode("upload")}>Upload PDF / DOCX</button>
            </div>
            <label className="r2-field">Source label <span className="r2-optional">(optional)</span>
              <input className="r2-control" value={sourceLabel} onChange={e => setSourceLabel(e.target.value)} placeholder="e.g. Senior Java Engineer · Company name" maxLength={200} />
            </label>
            {jdInputMode === "paste" ? (
              <form onSubmit={addSource} className="r2-form r2-jd-form">
                <label className="r2-field">Job description text
                  <textarea className="r2-control r2-textarea" value={sourceText} onChange={e => setSourceText(e.target.value)} placeholder={"Paste the complete job posting here. Include responsibilities, required skills and preferred qualifications.\n\nExample:\n- Java and Spring Boot experience required\n- Kafka and distributed systems preferred"} maxLength={20000} required />
                  <small>{sourceText.length.toLocaleString()} / 20,000 characters · Remote URLs are not fetched in this MVP.</small>
                </label>
                <button className="save-button" type="submit" disabled={busy || !roleId || !sourceText.trim()}>{busy ? "Extracting…" : "Save and extract requirements"} <span>→</span></button>
              </form>
            ) : (
              <form onSubmit={uploadSource} className="r2-form r2-jd-form">
                <div className="r2-field">
                  <span>Job description file</span>
                  <label className="r2-upload-zone">
                    <input className="r2-file-input" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e => setSelectedFile(e.target.files?.[0] ?? null)} />
                    <span className="r2-upload-icon">↑</span>
                    <strong>{selectedFile ? selectedFile.name : "Choose a PDF or DOCX file"}</strong>
                    <small>{selectedFile ? "File selected · ready to extract" : "Click to browse · maximum 10 MB"}</small>
                  </label>
                  {selectedFile && <button className="r2-file-clear" type="button" onClick={() => setSelectedFile(null)}>Remove selected file</button>}
                </div>
                <button className="save-button" type="submit" disabled={busy || !roleId || !selectedFile}>{busy ? "Uploading…" : "Upload and extract requirements"} <span>→</span></button>
              </form>
            )}
          </div>
          <div className="r2-source-library"><h3>Saved job descriptions</h3>
            {sources.length === 0 ? <p>No saved job descriptions for this role yet.</p> : sources.map(source => <div className="r2-source-row" key={source.id}><span><strong>{source.source_label || source.original_filename || "Job description"}{activeSourceId === source.id ? " · currently reviewing" : ""}</strong><small>{new Date(source.created_at).toLocaleString()} · {source.content_hash.slice(0, 10)}… · {source.requirements_confirmed_at ? "requirements confirmed" : "review required"}</small></span><div>{source.is_active && <button type="button" onClick={() => reviewSource(source.id)} disabled={busy}>{activeSourceId === source.id ? "Reload review" : "Review"}</button>}{source.is_active ? <button type="button" onClick={() => archiveSource(source.id)} disabled={busy}>Archive</button> : <button type="button" onClick={() => restoreSource(source.id)} disabled={busy}>Restore</button>}</div></div>)}
          </div>
        </section>
      </div>

      {requirements.length > 0 && <section className="workspace-card r2-results">
        <div className="card-top"><div><p className="card-kicker">03 · REQUIREMENT REVIEW</p><h2 className="r2-card-title">Review and correct the job requirements</h2></div><span className="card-count">{requirements.length}</span></div>
        <p className="r2-footnote">Reviewing: {sources.find(source => source.id === activeSourceId)?.source_label || sources.find(source => source.id === activeSourceId)?.original_filename || "Selected job description"}. Check each extracted requirement, correct the wording, map an unknown skill if you can, and mark whether it is required or preferred. Assessment is locked until you confirm this review.</p>
        <div className="r2-requirements">{requirements.map((item, index) => <div className="r2-requirement" key={item.id}>
          <div className="r2-form">
            <label className="r2-field">Requirement<input className="r2-control" value={item.text} onChange={e => updateRequirement(index, { text: e.target.value })} maxLength={2000} /></label>
            <label className="r2-field">Normalized skill (leave blank if unknown)<input className="r2-control" value={item.skill ?? ""} onChange={e => updateRequirement(index, { skill: e.target.value || null })} maxLength={120} placeholder="e.g. Kubernetes" /></label>
            <label className="r2-field">Importance<select className="r2-control" value={item.importance} onChange={e => updateRequirement(index, { importance: e.target.value })}><option value="required">Required</option><option value="preferred">Preferred</option></select></label>
          </div>
          <span className={item.skill ? "r2-tag" : "r2-tag unknown"}>{item.skill ? "mapped" : "unknown"}</span>
        </div>)}</div>
        <button className="save-button" type="button" onClick={confirmRequirements} disabled={busy || !activeSourceId || requirementsConfirmed}>{requirementsConfirmed ? "Requirements confirmed ✓" : "Confirm reviewed requirements"} <span>→</span></button>
        <button className="save-button" type="button" onClick={runAssessment} disabled={busy || !requirementsConfirmed}>{busy ? "Assessing…" : "Compare with my confirmed profile"} <span>→</span></button>
        <p className="r2-footnote">Your confirmed R1 profile and these confirmed job requirements are the only inputs to the assessment.</p>
      </section>}

      {assessment && <section className="workspace-card r2-results">
        <div className="card-top"><div><p className="card-kicker">04 · GAP ASSESSMENT</p><h2 className="r2-card-title">Your evidence-backed match</h2></div><span className="card-count">{assessment.overall_score === null ? "—" : `${assessment.overall_score}%`}</span></div>
        <div className="r2-summary">
          <div><strong>{assessment.known_requirement_count}</strong><span>Mapped requirements</span></div>
          <div><strong>{assessment.unknown_requirement_count}</strong><span>Needs review</span></div>
          <div><strong>{assessment.scoring_version}</strong><span>Scoring rule</span></div>
        </div>
        <div className="r2-requirements">{assessment.matches.map((match, index) => <div className="r2-requirement" key={index}><div><strong>{match.skill ?? "Unmapped requirement"}</strong><p>{match.requirement}</p><small>{match.importance} requirement · {match.rationale}</small>{match.evidence_snapshot && <small>Confirmed profile evidence: {match.evidence_snapshot.skill_name}{match.evidence_snapshot.proficiency_level ? ` · proficiency ${match.evidence_snapshot.proficiency_level}/5` : ""}{match.evidence_snapshot.years_experience !== null ? ` · ${match.evidence_snapshot.years_experience} years` : ""}{match.evidence_snapshot.evidence_notes ? ` · ${match.evidence_snapshot.evidence_notes}` : ""}</small>}</div><span className={`r2-tag ${match.classification}`}>{match.classification}</span></div>)}</div>
        <p className="r2-footnote">Assessed job description: {sources.find(source => source.id === assessment.source_id)?.source_label || sources.find(source => source.id === assessment.source_id)?.original_filename || "Saved job description"}.</p>
        <p className="r2-footnote">This is a transparent comparison of confirmed profile evidence, not a hiring probability. The score excludes unknown requirements and uses the versioned rule shown above.</p>
      </section>}
      {assessment && <section className="workspace-card r2-results">
        <div className="card-top"><div><p className="card-kicker">05 · ACTION PLAN</p><h2 className="r2-card-title">Your next practical steps</h2></div><span className="card-count">{actions.filter(action => action.status === "completed").length}/{actions.length}</span></div>
        {actions.length === 0 ? <p>No learning or project actions were generated. Your confirmed profile currently covers all mapped requirements, or remaining requirements need manual mapping.</p> :
          <div className="r2-requirements">{actions.map(action => <div className="r2-requirement" key={action.id}>
            <div><strong>{action.title}</strong><p>{action.description}</p><small>{action.skill} · {action.action_type} · {action.priority} priority</small></div>
            <select className="r2-control" value={action.status} onChange={e => updateActionStatus(action.id, e.target.value as CareerAction["status"])} disabled={busy}><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="completed">Completed</option></select>
          </div>)}</div>}
      </section>}
      {assessmentHistory.length > 0 && <section className="workspace-card r2-results">
        <div className="card-top"><div><p className="card-kicker">ASSESSMENT HISTORY</p><h2 className="r2-card-title">Previous comparisons</h2></div><span className="card-count">{assessmentHistory.length}</span></div>
        <div className="r2-requirements">{assessmentHistory.map(item => <div className="r2-source-row" key={item.id}>
          <span><strong>{item.overall_score === null ? "Score unavailable" : item.overall_score + "% known-skill fit"}</strong><small>{sources.find(source => source.id === item.source_id)?.source_label || sources.find(source => source.id === item.source_id)?.original_filename || "Job description"} · {new Date(item.created_at).toLocaleString()} · {item.known_requirement_count} mapped · {item.unknown_requirement_count} unknown</small></span>
          <button type="button" onClick={() => viewPastAssessment(item.id)} disabled={busy}>View</button>
        </div>)}</div>
      </section>}
    </div>
  </main>;
}
