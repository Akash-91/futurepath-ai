'use client';

import { useCallback, useEffect, useState } from "react";
import { apiFetch, apiJson } from "../lib/api";
import { EmptyState, LoadingState } from "../ui/PageStates";

type TargetRole = { id: string; title: string; seniority?: string | null; location?: string | null; work_mode?: string | null; is_active?: boolean; deleted_at?: string | null }; 
type RoleSource = { id: string; source_label: string | null; original_filename: string | null; content_type: string | null; file_size_bytes: number | null; content_hash: string; is_active: boolean; created_at: string };
type Requirement = { text: string; skill: string | null; importance: string };
type Match = { requirement: string; skill: string | null; importance: string; classification: string; score: number; rationale: string };
type Assessment = { id: string; overall_score: number | null; known_requirement_count: number; unknown_requirement_count: number; scoring_version: string; matches: Match[] };

export default function TargetRolesPage() {
  const [roles, setRoles] = useState<TargetRole[]>([]);
  const [roleId, setRoleId] = useState("");
  const [title, setTitle] = useState("");
  const [seniority, setSeniority] = useState("Mid-level");
  const [sourceText, setSourceText] = useState("");
  const [sourceLabel, setSourceLabel] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sources, setSources] = useState<RoleSource[]>([]);
  const [showDeletedRoles, setShowDeletedRoles] = useState(false);
  const [editingRoleId, setEditingRoleId] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editSeniority, setEditSeniority] = useState("");
  const [requirements, setRequirements] = useState<Requirement[]>([]);
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadRoles = useCallback(async () => {
    await apiJson("/auth/me");
    const data = await apiJson<TargetRole[]>(`/r2/target-roles?include_deleted=${showDeletedRoles}`);
    setRoles(data);
    setRoleId(current => data.some(role => role.id === current && !role.deleted_at) ? current : (data.find(role => !role.deleted_at)?.id ?? ""));
  }, [showDeletedRoles]);

  const loadSources = useCallback(async () => {
    if (!roleId) { setSources([]); return; }
    const data = await apiJson<RoleSource[]>(`/r2/target-roles/${roleId}/sources?include_archived=true`);
    setSources(data);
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
      setNotice("Target role created. Add a job description to continue.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to create target role."); }
    finally { setBusy(false); }
  }

  async function addSource(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!roleId) { setError("Create or select a target role first."); return; }
    setBusy(true); setError(""); setNotice(""); setAssessment(null);
    try {
      const result = await apiJson<{requirements?: Requirement[]; requirement_count: number}>(`/r2/target-roles/${roleId}/sources`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source_text: sourceText, source_label: sourceLabel || "Pasted job description" }),
      });
      setRequirements(result.requirements ?? []);
      await loadSources();
      setNotice(`Saved job description and extracted ${result.requirement_count} requirement records. Unknown requirements remain flagged for review.`);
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
      setRequirements(result.requirements ?? []);
      setSelectedFile(null);
      await loadSources();
      setNotice(`Uploaded ${selectedFile.name} and extracted ${result.requirement_count} requirement records.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to upload job description."); }
    finally { setBusy(false); }
  }

  async function archiveSource(sourceId: string) {
    if (!roleId) return;
    setBusy(true); setError("");
    try {
      await apiFetch(`/r2/target-roles/${roleId}/sources/${sourceId}`, { method: "DELETE" });
      await loadSources();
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
    if (!roleId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await apiJson<Assessment>(`/r2/target-roles/${roleId}/assessments`, { method: "POST" });
      setAssessment(result);
      setNotice("Assessment saved. The score reflects known requirements only; unknown requirements are shown separately.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to create assessment."); }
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
        <div><p className="workspace-kicker">R2 · TARGET ROLE INTELLIGENCE</p><h1>Understand your role gap.</h1><p>Compare a job description with skills you have explicitly confirmed in your career profile. Every match includes its reasoning.</p></div>
        <div className="hero-status"><span className="status-dot" /> EVIDENCE-BASED MATCHING</div>
      </section>

      {error && <section className="workspace-alert" role="alert"><strong>Could not complete this step.</strong><span>{error}</span><button onClick={() => setError("")}>Dismiss</button></section>}
      {notice && <p className="r2-notice" role="status">{notice}</p>}

      <div className="r2-layout">
        <section className="workspace-card">
          <p className="card-kicker">01 · TARGET ROLE</p>
          <h2 className="r2-card-title">Choose your direction</h2>
          <label className="r2-field">Existing target role
            <select value={roleId} onChange={e => { setRoleId(e.target.value); setAssessment(null); setRequirements([]); }} className="r2-control">
              <option value="">Select a target role</option>
              {roles.filter(role => !role.deleted_at).map(role => <option key={role.id} value={role.id}>{role.title}{role.is_active ? "" : " · archived"}</option>)}
            </select>
          </label>
          <label className="r2-field"><input type="checkbox" checked={showDeletedRoles} onChange={e => setShowDeletedRoles(e.target.checked)} /> Show deleted roles</label>
          {roles.map(role => <div className="r2-source-row" key={role.id}><span>{role.title}{role.deleted_at ? " · deleted" : ""}</span><div>{role.deleted_at ? <button type="button" onClick={() => restoreRole(role.id)} disabled={busy}>Restore</button> : <><button type="button" onClick={() => { setEditingRoleId(role.id); setEditTitle(role.title); setEditSeniority(role.seniority ?? ""); }} disabled={busy}>Edit</button><button type="button" onClick={() => setRoleActive(role, !role.is_active)} disabled={busy}>{role.is_active ? "Archive" : "Restore"}</button><button type="button" onClick={() => deleteRole(role)} disabled={busy}>Delete</button></>}</div></div>)}
          {editingRoleId && <form onSubmit={saveRoleEdit} className="r2-form"><label className="r2-field">Edit target role title<input className="r2-control" value={editTitle} onChange={e => setEditTitle(e.target.value)} maxLength={200} required /></label><label className="r2-field">Seniority<input className="r2-control" value={editSeniority} onChange={e => setEditSeniority(e.target.value)} maxLength={80} /></label><div><button className="save-button" type="submit" disabled={busy}>Save changes</button><button className="ghost-button" type="button" onClick={() => setEditingRoleId("")}>Cancel</button></div></form>}
          {roles.length === 0 && <EmptyState title="No target roles yet" description="Create your first target role to start comparing job requirements with your confirmed career profile." />}
          <form onSubmit={createRole} className="r2-form">
            <label className="r2-field">New target role title
              <input className="r2-control" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Senior QA Automation Engineer" maxLength={200} required />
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
          <form onSubmit={addSource} className="r2-form">
            <label className="r2-field">Source label (optional)
              <input className="r2-control" value={sourceLabel} onChange={e => setSourceLabel(e.target.value)} placeholder="Company / role / posting" maxLength={200} />
            </label>
            <label className="r2-field">Paste job description
              <textarea className="r2-control r2-textarea" value={sourceText} onChange={e => setSourceText(e.target.value)} placeholder={"Paste the job description here. Bullet points work best.\n\nExample:\n- Python and SQL experience required\n- AWS preferred"} maxLength={20000} required />
              <small>{sourceText.length.toLocaleString()} / 20,000 characters. Remote URLs are not fetched in this MVP.</small>
            </label>
            <button className="save-button" type="submit" disabled={busy || !roleId}>{busy ? "Extracting…" : "Extract requirements"} <span>→</span></button>
          </form>
          <form onSubmit={uploadSource} className="r2-form">
            <label className="r2-field">Or upload a job description (PDF / DOCX, max 10 MB)
              <input className="r2-control" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e => setSelectedFile(e.target.files?.[0] ?? null)} />
            </label>
            <button className="save-button" type="submit" disabled={busy || !roleId || !selectedFile}>{busy ? "Uploading…" : "Upload and extract"} <span>→</span></button>
          </form>
          <div className="r2-source-library"><h3>Saved job descriptions</h3>
            {sources.length === 0 ? <p>No saved job descriptions for this role yet.</p> : sources.map(source => <div className="r2-source-row" key={source.id}><span><strong>{source.source_label || source.original_filename || "Job description"}</strong><small>{new Date(source.created_at).toLocaleString()} · {source.content_hash.slice(0, 10)}…</small></span><div>{source.is_active ? <button type="button" onClick={() => archiveSource(source.id)} disabled={busy}>Archive</button> : <button type="button" onClick={() => restoreSource(source.id)} disabled={busy}>Restore</button>}</div></div>)}
          </div>
        </section>
      </div>

      {requirements.length > 0 && <section className="workspace-card r2-results">
        <div className="card-top"><div><p className="card-kicker">03 · EXTRACTED REQUIREMENTS</p><h2 className="r2-card-title">Review what the role asks for</h2></div><span className="card-count">{requirements.length}</span></div>
        <div className="r2-requirements">{requirements.map((item, index) => <div className="r2-requirement" key={index}><div><strong>{item.skill ?? "Unmapped requirement"}</strong><p>{item.text}</p></div><span className={item.skill ? "r2-tag" : "r2-tag unknown"}>{item.importance} · {item.skill ? "mapped" : "review"}</span></div>)}</div>
        <button className="save-button" type="button" onClick={runAssessment} disabled={busy}>{busy ? "Assessing…" : "Compare with my confirmed profile"} <span>→</span></button>
        <p className="r2-footnote">Assessment requires a confirmed R1 profile. Unmapped requirements are not silently scored as missing.</p>
      </section>}

      {assessment && <section className="workspace-card r2-results">
        <div className="card-top"><div><p className="card-kicker">04 · GAP ASSESSMENT</p><h2 className="r2-card-title">Your evidence-backed match</h2></div><span className="card-count">{assessment.overall_score === null ? "—" : `${assessment.overall_score}%`}</span></div>
        <div className="r2-summary">
          <div><strong>{assessment.known_requirement_count}</strong><span>Mapped requirements</span></div>
          <div><strong>{assessment.unknown_requirement_count}</strong><span>Needs review</span></div>
          <div><strong>{assessment.scoring_version}</strong><span>Scoring rule</span></div>
        </div>
        <div className="r2-requirements">{assessment.matches.map((match, index) => <div className="r2-requirement" key={index}><div><strong>{match.skill ?? "Unmapped requirement"}</strong><p>{match.requirement}</p><small>{match.rationale}</small></div><span className={`r2-tag ${match.classification}`}>{match.classification}</span></div>)}</div>
        <p className="r2-footnote">This is a transparent comparison of confirmed profile evidence, not a hiring probability. The score excludes unknown requirements and uses the versioned rule shown above.</p>
      </section>}
    </div>
  </main>;
}
