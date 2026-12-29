'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '../lib/api';
import { EmptyState, ErrorState, LoadingState } from '../ui/PageStates';

type Evidence = { id: string; filename: string };
type PrimaryResume = { id: string; original_filename: string; created_at: string };
type Item = {
  id?: string;
  headline?: string | null;
  professional_summary?: string | null;
  job_title?: string | null;
  company_name?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  is_current?: boolean;
  description?: string | null;
  source_resume_id?: string | null;
  qualification?: string | null;
  institution?: string | null;
  evidence_notes?: string | null;
  name?: string | null;
  category?: string | null;
  issuing_organization?: string | null;
};
type R1 = { confirmed: boolean; primary_resume: PrimaryResume | null; profile: Item | null; experiences: Item[]; education: Item[]; projects: Item[]; certifications: Item[]; skills: Item[]; evidence: Record<string, Evidence> };

function formatCareerDate(value?: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" }).format(parsed);
}

function EvidenceBadge({ id, evidence }: { id?: string | null; evidence: Record<string, Evidence> }) {
  if (!id || !evidence[id]) return <span style={{ fontSize: 12, opacity: .6 }}>No source linked</span>;
  return <span title={`Source resume: ${evidence[id].filename}`} style={{ fontSize: 12, padding: '3px 7px', borderRadius: 12, border: '1px solid #cfcac0' }}>Source: {evidence[id].filename}</span>;
}

export default function R1Page() {
  const router = useRouter();
  const [data, setData] = useState<R1 | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const response = await apiFetch('/r1/career-profile');
    if (response.status === 401) { router.push('/'); return; }
    if (!response.ok) throw new Error('Could not load R1 profile');
    setData(await response.json() as R1);
  }, [router]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      void load()
        .catch((error: unknown) => {
          if (active) setMessage(error instanceof Error ? error.message : 'Could not load R1 profile.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    });
    return () => { active = false; };
  }, [load]);

  async function confirm() {
    setConfirming(true); setMessage('');
    try {
      const response = await apiFetch('/r1/career-profile/confirm', { method: 'POST' });
      if (!response.ok) throw new Error('Could not confirm the profile.');
      await load();
      setMessage('Career profile confirmed. Future resume processing will not overwrite confirmed data.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not confirm the profile.');
    } finally {
      setConfirming(false);
    }
  }

  if (loading) return <LoadingState title="Loading career profile" description="Retrieving your confirmed career information and evidence." />;
  if (!data) return <ErrorState title="Career profile unavailable" description={message || 'We could not load your profile.'} onRetry={() => { setLoading(true); void load().catch((error: unknown) => setMessage(error instanceof Error ? error.message : 'Could not load R1 profile.')).finally(() => setLoading(false)); }} />;
  const p = data.profile ?? {};

  return <main className="r1-page r1-profile-page">
    <section style={{ maxWidth: 1050, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28 }}>
        <div><div style={{ letterSpacing: 2, fontSize: 12 }}>FUTUREPATH AI · R1</div><h1 style={{ margin: '8px 0' }}>Career Profile</h1><p style={{ margin: 0 }}>AI-extracted facts are evidence; your confirmed corrections are authoritative.</p></div>
        <div style={{ display: 'flex', gap: 14 }}><a href="/r1/history" style={{ color: 'inherit' }}>Extraction history</a><a href="/r1/edit" style={{ color: 'inherit' }}>Edit profile</a><a href="/welcome" style={{ color: 'inherit' }}>Back to dashboard</a></div>
      </div>

      <section style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16 }}>Primary resume</h2>
            <p style={{ margin: '6px 0 0' }}>{data.primary_resume?.original_filename || 'No primary resume selected'}</p>
          </div>
          <a href="/resumes" style={{ color: 'inherit', fontWeight: 700 }}>Manage resumes →</a>
        </div>
        <p style={{ margin: '8px 0 0', fontSize: 12, opacity: .7 }}>
          This is your selected source document. Career facts below remain consolidated across your reviewed resume evidence and profile edits.
        </p>
      </section>

      <section style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 20, alignItems: 'center' }}>
          <div><h2 style={{ margin: 0 }}>{p.headline || 'Career profile'}</h2><p>{p.professional_summary || 'No professional summary has been extracted yet.'}</p></div>
          <div style={{ textAlign: 'right' }}>{data.confirmed ? <strong>✓ Confirmed by you</strong> : <button onClick={confirm} disabled={confirming} style={button}>{confirming ? 'Confirming…' : 'Confirm career profile'}</button>}</div>
        </div>
        {message && <p style={{ marginBottom: 0 }}>{message}</p>}
      </section>

      <section style={card}><h2>Experience</h2>{data.experiences.length ? data.experiences.map((x, i) => <article key={x.id ?? i} style={item}><h3 style={{ marginBottom: 5 }}>{x.job_title} · {x.company_name}</h3><p className="r1-experience-dates">{formatCareerDate(x.start_date) ?? "Start date not captured"} – {x.is_current ? "Present" : (formatCareerDate(x.end_date) ?? "End date not captured")}</p><p>{x.description}</p><EvidenceBadge id={x.source_resume_id} evidence={data.evidence}/></article>) : <EmptyState title="No experience yet" description="Experience entries will appear here after resume extraction or manual profile updates." />}</section>

      <section style={card}><h2>Education</h2>{data.education.length ? data.education.map((x, i) => <article key={x.id ?? i} style={item}><h3>{x.qualification || 'Education'}</h3><p>{x.institution}</p><p className="r1-experience-dates">{formatCareerDate(x.start_date) ?? "Start date not captured"} – {formatCareerDate(x.end_date) ?? "End date not captured"}</p><EvidenceBadge id={x.source_resume_id} evidence={data.evidence}/></article>) : <EmptyState title="No education yet" description="Education entries will appear here after resume extraction or manual profile updates." />}</section>

      <section style={card}><h2>Skills <span style={{ fontSize: 14, fontWeight: 'normal' }}>({data.skills.length})</span></h2><div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{data.skills.map((x, i) => <span key={x.id ?? i} title={x.evidence_notes || undefined} style={pill}>{x.name}{x.category ? ` · ${x.category}` : ''}</span>)}</div></section>

      <section style={card}><h2>Projects</h2>{data.projects.length ? data.projects.map((x, i) => <article key={x.id ?? i} style={item}><h3>{x.name}</h3><p>{x.description}</p><EvidenceBadge id={x.source_resume_id} evidence={data.evidence}/></article>) : <p>No projects extracted.</p>}</section>

      <section style={card}><h2>Certifications</h2>{data.certifications.length ? data.certifications.map((x, i) => <article key={x.id ?? i} style={item}><h3>{x.name}</h3><p>{x.issuing_organization || ''}</p><EvidenceBadge id={x.source_resume_id} evidence={data.evidence}/></article>) : <p>No certifications extracted.</p>}</section>
    </section>
  </main>;
}

const card: React.CSSProperties = { background: 'white', borderRadius: 16, padding: 28, boxShadow: '0 4px 24px rgba(0,0,0,.06)', marginBottom: 20 };
const item: React.CSSProperties = { borderTop: '1px solid #e5e1d8', paddingTop: 16, marginTop: 16 };
const button: React.CSSProperties = { padding: '11px 16px', cursor: 'pointer' };
const pill: React.CSSProperties = { padding: '8px 10px', border: '1px solid #d7d2c7', borderRadius: 20, fontSize: 13 };
