'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';

type Resume = { id: string; original_filename: string; created_at: string };
type Run = { id: string; run_number: number; status: string; created_at: string; completed_at?: string | null; fact_count: number; pending_review_count: number };
type ResumeHistory = { resume: Resume; runs: Run[] };
type Evidence = { id: string; fact_type: string; fact_index: number; extracted_fact: Record<string, unknown>; evidence_text?: string | null; confidence?: number | null; source_match_status: string; review_status: string };

export default function R1HistoryPage() {
  const [histories, setHistories] = useState<ResumeHistory[]>([]);
  const [selected, setSelected] = useState<Evidence[]>([]);
  const [comparison, setComparison] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');

  async function load() {
    const response = await apiFetch('/resumes?include_archived=true');
    if (response.status === 401) { window.location.href = '/'; return; }
    if (!response.ok) throw new Error('Could not load Resume Library.');
    const resumes = await response.json() as Resume[];
    const values = await Promise.all(resumes.map(async resume => {
      const historyResponse = await apiFetch(`/r1/resumes/${resume.id}/extractions`);
      if (!historyResponse.ok) throw new Error(`Could not load extraction history for ${resume.original_filename}.`);
      const history = await historyResponse.json();
      return { resume, runs: history.runs as Run[] };
    }));
    setHistories(values);
  }

  useEffect(() => { load().catch(error => setMessage(error.message)); }, []);

  async function viewRun(runId: string) {
    setBusy(runId); setMessage(''); setComparison(null);
    try {
      const response = await apiFetch(`/r1/extractions/${runId}`);
      if (!response.ok) throw new Error('Could not load extraction details.');
      const body = await response.json();
      setSelected(body.evidence as Evidence[]);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not load extraction.'); }
    finally { setBusy(''); }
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
      setMessage(`Reprocessing queued. Job ID: ${body.job_id}`);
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
      {selected.length > 0 && <section style={card}>
        <h2>Fact-level evidence</h2>
        {selected.map(item => <article key={item.id} style={runStyle}>
          <strong>{item.fact_type}</strong> · {item.source_match_status} · {item.review_status}
          <p>{item.evidence_text || 'No evidence snippet supplied.'}</p>
          <small>Model confidence: {item.confidence ?? 'Not provided'} (uncalibrated estimate)</small>
          <pre style={pre}>{JSON.stringify(item.extracted_fact, null, 2)}</pre>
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
