'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '../../lib/api';

type Resume = { id: string; original_filename: string; created_at: string };
type Run = { id: string; run_number: number; status: string; created_at: string; completed_at?: string | null; fact_count: number; pending_review_count: number };
type ResumeHistory = { resume: Resume; runs: Run[] };
type ConflictCandidate = { id: string; source_resume_id: string; source_filename?: string | null; values: Record<string, unknown> };
type Conflict = { fact_type: string; identity: unknown[]; candidates: ConflictCandidate[] };
type Evidence = { id: string; fact_type: string; fact_index: number; fact_entity_id?: string | null; fact_entity_type?: string | null; extracted_fact: Record<string, unknown>; corrected_fact?: Record<string, unknown> | null; evidence_text?: string | null; confidence?: number | null; source_match_status: string; review_status: string; review_note?: string | null };

async function waitForResumeProcessing(resumeId: string): Promise<void> {
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 1000));
    const response = await apiFetch(`/resumes/${resumeId}/processing-job`);
    if (!response.ok) throw new Error('Could not read processing status.');
    const job = await response.json() as { status: string; error_message?: string | null } | null;
    if (job && ['succeeded', 'failed'].includes(job.status)) {
      if (job.status === 'failed') throw new Error(job.error_message || 'Resume reprocessing failed.');
      return;
    }
  }
  throw new Error('Reprocessing is still running. Refresh the page to check its status.');
}

export default function R1HistoryPage() {
  const router = useRouter();
  const [histories, setHistories] = useState<ResumeHistory[]>([]);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [canonicalChoices, setCanonicalChoices] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Evidence[]>([]);
  const [selectedRunId, setSelectedRunId] = useState('');
  const [corrections, setCorrections] = useState<Record<string, string>>({});
  const [comparison, setComparison] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const response = await apiFetch('/resumes?include_archived=true');
    if (response.status === 401) { router.push('/'); return; }
    if (!response.ok) throw new Error('Could not load Resume Library.');
    const resumes = await response.json() as Resume[];
    const values = await Promise.all(resumes.map(async resume => {
      const historyResponse = await apiFetch(`/r1/resumes/${resume.id}/extractions`);
      if (!historyResponse.ok) throw new Error(`Could not load extraction history for ${resume.original_filename}.`);
      const history = await historyResponse.json();
      return { resume, runs: history.runs as Run[] };
    }));
    setHistories(values);
    const conflictResponse = await apiFetch('/r1/career-profile/conflicts');
    if (!conflictResponse.ok) throw new Error('Could not load cross-resume conflicts.');
    const conflictBody = await conflictResponse.json();
    setConflicts(conflictBody.conflicts as Conflict[]);
    setCanonicalChoices(current => {
      const next = { ...current };
      for (const conflict of conflictBody.conflicts as Conflict[]) {
        const key = `${conflict.fact_type}:${JSON.stringify(conflict.identity)}`;
        if (!next[key] || !conflict.candidates.some(candidate => candidate.id === next[key])) {
          next[key] = conflict.candidates[0]?.id || '';
        }
      }
      return next;
    });
  }, [router]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      void load().catch(error => {
        if (active) setMessage(error instanceof Error ? error.message : 'Could not load extraction history.');
      });
    });
    return () => { active = false; };
  }, [load]);

  async function viewRun(runId: string) {
    setBusy(runId); setMessage(''); setComparison(null);
    try {
      const response = await apiFetch(`/r1/extractions/${runId}`);
      if (!response.ok) throw new Error('Could not load extraction details.');
      const body = await response.json();
      setSelectedRunId(runId);
      setSelected(body.evidence as Evidence[]);
      const editable: Record<string, string[]> = {
        experience: ['company_name', 'job_title', 'employment_type', 'location', 'start_date', 'end_date', 'is_current', 'description', 'achievements'],
        education: ['institution', 'qualification', 'field_of_study', 'start_date', 'end_date', 'grade', 'description'],
        skill: ['proficiency_level', 'years_experience', 'last_used_date', 'evidence_notes'],
        project: ['name', 'role', 'description', 'technologies', 'project_url', 'start_date', 'end_date'],
        certification: ['name', 'issuing_organization', 'credential_id', 'credential_url', 'issue_date', 'expiry_date', 'does_not_expire'],
      };
      setCorrections(Object.fromEntries((body.evidence as Evidence[]).map(item => [
        item.id,
        JSON.stringify(Object.fromEntries(Object.entries(item.extracted_fact).filter(([key]) => (editable[item.fact_type] || []).includes(key))), null, 2),
      ])));
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not load extraction.'); }
    finally { setBusy(''); }
  }

  async function resolveConflict(conflict: Conflict) {
    const key = `${conflict.fact_type}:${JSON.stringify(conflict.identity)}`;
    const canonicalId = canonicalChoices[key];
    const duplicateIds = conflict.candidates.map(candidate => candidate.id).filter(id => id !== canonicalId);
    if (!canonicalId || duplicateIds.length === 0) return;
    setBusy(key); setMessage('');
    try {
      const response = await apiFetch('/r1/career-profile/conflicts/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fact_type: conflict.fact_type, canonical_id: canonicalId, duplicate_ids: duplicateIds }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || 'Could not reconcile career facts.');
      setMessage('Conflict resolved. The selected fact is now canonical; duplicate entries are retained as superseded provenance.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not reconcile career facts.');
    } finally { setBusy(''); }
  }

  async function reviewEvidence(item: Evidence, action: 'accepted' | 'rejected' | 'corrected') {
    setBusy(item.id); setMessage('');
    try {
      const payload: Record<string, unknown> = { action };
      if (action === 'corrected') {
        let corrected: unknown;
        try { corrected = JSON.parse(corrections[item.id] || '{}'); }
        catch { throw new Error('Correction must be valid JSON.'); }
        if (!corrected || typeof corrected !== 'object' || Array.isArray(corrected)) {
          throw new Error('Correction must be a JSON object.');
        }
        payload.corrected_fact = corrected;
      }
      const response = await apiFetch(`/r1/evidence/${item.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || 'Could not save evidence review.');
      setMessage(`Evidence marked ${action}.`);
      if (selectedRunId) await viewRun(selectedRunId);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save evidence review.');
    } finally { setBusy(''); }
  }

  async function compareRuns(resumeId: string, runs: Run[]) {
    if (runs.length < 2) { setMessage('At least two extraction runs are required for comparison.'); return; }
    setBusy(resumeId); setMessage(''); setSelected([]);
    try {
      const [latest, previous] = [runs[0], runs[1]];
      const params = new URLSearchParams({ from_run: previous.id, to_run: latest.id });
      const response = await apiFetch(`/r1/resumes/${resumeId}/extractions/compare?${params}`);
      if (!response.ok) throw new Error('Could not compare extraction runs.');
      setComparison(await response.json());
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not compare runs.'); }
    finally { setBusy(''); }
  }

  async function reprocess(resumeId: string) {
    setBusy(resumeId); setMessage('');
    try {
      const response = await apiFetch(`/r1/resumes/${resumeId}/reprocess`, { method: 'POST' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || 'Could not start reprocessing.');
      setMessage(`Reprocessing queued. Waiting for worker completion…`);
      await waitForResumeProcessing(resumeId);
      setMessage('Reprocessing completed. Extraction history refreshed.');
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not reprocess resume.'); }
    finally { setBusy(''); }
  }

  return <main style={{ minHeight: '100vh', padding: 36, background: '#f7f5ef', color: '#17241f', fontFamily: 'Arial, sans-serif' }}>
    <section style={{ maxWidth: 1100, margin: '0 auto' }}>
      <a href="/r1" style={{ color: 'inherit' }}>← Career Profile</a>
      <h1>Extraction history</h1>
      <p>Every processing run is retained separately. Compare runs to inspect changes; reprocessing does not replace earlier extraction output.</p>
      {message && <p role="status">{message}</p>}
      {histories.map(({ resume, runs }) => <section key={resume.id} style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <div><h2 style={{ margin: 0 }}>{resume.original_filename}</h2><small>Uploaded {new Date(resume.created_at).toLocaleString()}</small></div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button disabled={busy === resume.id} onClick={() => reprocess(resume.id)} style={button}>Reprocess</button>
            <button disabled={busy === resume.id || runs.length < 2} onClick={() => compareRuns(resume.id, runs)} style={button}>Compare latest two</button>
          </div>
        </div>
        {runs.length === 0 ? <p>No extraction runs yet.</p> : runs.map(run => <div key={run.id} style={runStyle}>
          <div><strong>Run #{run.run_number}</strong> · {run.status} · {new Date(run.created_at).toLocaleString()}</div>
          <small>{run.fact_count} facts · {run.pending_review_count} pending review</small>
          <button disabled={busy === run.id} onClick={() => viewRun(run.id)} style={linkButton}>{busy === run.id ? 'Loading…' : 'View evidence'}</button>
        </div>)}
      </section>)}
      <section style={card}>
        <h2>Cross-resume reconciliation</h2>
        <p>Review facts that appear in more than one resume with differing details. Choose the canonical record; complementary fields are merged and conflicting values remain as in your selected record.</p>
        {conflicts.length === 0 ? <p>No cross-resume conflicts detected.</p> : conflicts.map(conflict => {
          const key = `${conflict.fact_type}:${JSON.stringify(conflict.identity)}`;
          return <article key={key} style={runStyle}>
            <strong>{conflict.fact_type}</strong> · {conflict.candidates.length} candidate records
            {conflict.candidates.map(candidate => <div key={candidate.id} style={{ margin: '10px 0', padding: 10, background: '#f7f5ef', borderRadius: 8 }}>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input type="radio" name={key} checked={canonicalChoices[key] === candidate.id} onChange={() => setCanonicalChoices(current => ({ ...current, [key]: candidate.id }))} />
                <strong>{candidate.source_filename || 'Unknown resume'}</strong>
              </label>
              <pre style={pre}>{JSON.stringify(candidate.values, null, 2)}</pre>
            </div>)}
            <button disabled={busy === key} onClick={() => resolveConflict(conflict)} style={button}>Keep selected and reconcile duplicates</button>
          </article>;
        })}
      </section>
      {selected.length > 0 && <section style={card}>
        <h2>Fact-level evidence</h2>
        {selected.map(item => <article key={item.id} style={runStyle}>
          <strong>{item.fact_type}</strong> · {item.source_match_status} · {item.review_status}
          <p>{item.evidence_text || 'No evidence snippet supplied.'}</p>
          <small>Model confidence: {item.confidence ?? 'Not provided'} (uncalibrated estimate)</small>
          <small>Canonical link: {item.fact_entity_type && item.fact_entity_id ? `${item.fact_entity_type} · ${item.fact_entity_id}` : 'Not linked'}</small>
          <pre style={pre}>{JSON.stringify(item.extracted_fact, null, 2)}</pre>
          {item.corrected_fact && <><strong>User correction</strong><pre style={pre}>{JSON.stringify(item.corrected_fact, null, 2)}</pre></>}
          {item.review_status === 'pending' && <>
            <label htmlFor={`correction-${item.id}`}>Correction JSON (edit only fields you want to change)</label>
            <textarea id={`correction-${item.id}`} value={corrections[item.id] || '{}'} onChange={event => setCorrections(current => ({ ...current, [item.id]: event.target.value }))} style={{ ...pre, display: 'block', width: '100%', minHeight: 120, fontFamily: 'monospace' }} />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button disabled={busy === item.id} onClick={() => reviewEvidence(item, 'accepted')} style={button}>Accept</button>
              <button disabled={busy === item.id} onClick={() => reviewEvidence(item, 'rejected')} style={button}>Reject</button>
              <button disabled={busy === item.id || !item.fact_entity_id} onClick={() => reviewEvidence(item, 'corrected')} style={button}>Save correction</button>
            </div>
          </>}
          {item.review_note && <small>Review note: {item.review_note}</small>}
        </article>)}
      </section>}
      {comparison && <section style={card}><h2>Run comparison</h2><pre style={pre}>{JSON.stringify(comparison, null, 2)}</pre></section>}
    </section>
  </main>;
}

const card: React.CSSProperties = { background: 'white', borderRadius: 16, padding: 24, margin: '18px 0', boxShadow: '0 4px 24px rgba(0,0,0,.05)' };
const runStyle: React.CSSProperties = { borderTop: '1px solid #e5e1d8', paddingTop: 14, marginTop: 14 };
const button: React.CSSProperties = { padding: '9px 13px', cursor: 'pointer' };
const linkButton: React.CSSProperties = { marginLeft: 12, cursor: 'pointer' };
const pre: React.CSSProperties = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', background: '#f7f5ef', padding: 12, borderRadius: 8, fontSize: 12 };
