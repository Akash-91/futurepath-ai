'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '../lib/api';
import { EmptyState, ErrorState, LoadingState } from '../ui/PageStates';

type Evidence = { id: string; filename: string };
type PrimaryResume = { id: string; original_filename: string; created_at: string; extraction: { id: string; run_number: number; completed_at: string | null; data: Record<string, unknown> } | null };
type Item = {
  id?: string;
  headline?: string | null;
  professional_summary?: string | null;
  current_location?: string | null;
  years_experience?: number | null;
  target_roles?: string[] | null;
  preferred_work_modes?: string[] | null;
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
  employment_type?: string | null;
  location?: string | null;
  achievements?: string[] | null;
  field_of_study?: string | null;
  grade?: string | null;
  role?: string | null;
  technologies?: string[] | null;
  credential_id?: string | null;
  credential_url?: string | null;
  issue_date?: string | null;
  expiry_date?: string | null;
  proficiency_level?: number | null;
  years_experience?: number | null;
  last_used_date?: string | null;
};
type R1 = { confirmed: boolean; primary_resume: PrimaryResume | null; profile: Item | null; experiences: Item[]; education: Item[]; projects: Item[]; certifications: Item[]; skills: Item[]; evidence: Record<string, Evidence> };

function formatCareerDate(value?: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" }).format(parsed);
}

function PrimaryResumeSnapshot({ data }: { data: Record<string, unknown> }) {
  const experiences = Array.isArray(data.experiences) ? data.experiences as Record<string, unknown>[] : [];
  const education = Array.isArray(data.education) ? data.education as (string | Record<string, unknown>)[] : [];
  const skills = Array.isArray(data.skills) ? data.skills as (string | Record<string, unknown>)[] : [];
  const projects = Array.isArray(data.projects) ? data.projects as Record<string, unknown>[] : [];
  const certifications = Array.isArray(data.certifications) ? data.certifications as Record<string, unknown>[] : [];
  const list = (value: unknown) => Array.isArray(value) ? value.filter(Boolean).join(', ') : '';
  return <div style={{ marginTop: 16 }}>
    {(typeof data.headline === 'string' || typeof data.summary === 'string') && <div style={item}>
      {typeof data.headline === 'string' && <h3 style={{ marginTop: 0 }}>{data.headline}</h3>}
      {typeof data.summary === 'string' && <p>{data.summary}</p>}
    </div>}
    {experiences.length > 0 && <div style={item}><h3>Extracted experience ({experiences.length})</h3>{experiences.map((x, i) => <article key={i} style={{ marginBottom: 14 }}><strong>{String(x.job_title || x.title || 'Role')} · {String(x.company_name || x.company || 'Company not captured')}</strong><p>{[x.start_date, x.end_date || (x.is_current ? 'Present' : '')].filter(Boolean).join(' – ')}</p>{typeof x.description === 'string' && <p>{x.description}</p>}{list(x.achievements) && <ul>{(x.achievements as string[]).map((a, j) => <li key={j}>{a}</li>)}</ul>}</article>)}</div>}
    {education.length > 0 && <div style={item}><h3>Extracted education ({education.length})</h3>{education.map((x, i) => <p key={i}>{typeof x === 'string' ? x : [x.qualification || x.degree, x.field_of_study || x.field, x.institution || x.school].filter(Boolean).join(' · ')}</p>)}</div>}
    {skills.length > 0 && <div style={item}><h3>Extracted skills ({skills.length})</h3><p>{skills.map(x => typeof x === 'string' ? x : String(x.name || '')).filter(Boolean).join(' · ')}</p></div>}
    {projects.length > 0 && <div style={item}><h3>Extracted projects ({projects.length})</h3>{projects.map((x, i) => <p key={i}><strong>{String(x.name || 'Project')}</strong>{x.description ? ` — ${String(x.description)}` : ''}</p>)}</div>}
    {certifications.length > 0 && <div style={item}><h3>Extracted certifications ({certifications.length})</h3><p>{certifications.map(x => String(x.name || '')).filter(Boolean).join(' · ')}</p></div>}
    {![data.headline, data.summary, experiences.length, education.length, skills.length, projects.length, certifications.length].some(Boolean) && <p>No structured details were returned by the latest extraction.</p>}
  </div>;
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
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ margin: 0 }}>Primary resume extraction</h2>
            <p style={{ margin: '6px 0 0' }}>{data.primary_resume?.extraction ? `Latest successful extraction · Run #${data.primary_resume.extraction.run_number}` : 'No successful extraction is available for the selected resume.'}</p>
          </div>
          {data.primary_resume?.extraction && <a href="/r1/history" style={{ color: 'inherit', fontWeight: 700 }}>Review extraction evidence →</a>}
        </div>
        {data.primary_resume?.extraction ? <PrimaryResumeSnapshot data={data.primary_resume.extraction.data} /> : <p>Upload or reprocess this resume to make its extracted content available here.</p>}
        <p style={{ marginBottom: 0, fontSize: 12, opacity: .7 }}>This section follows the selected primary resume. The canonical Career Profile below remains consolidated and preserves your reviewed or manually managed facts.</p>
      </section>

      <section style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 20, alignItems: 'center' }}>
          <div style={{ flex: 1 }}><h2 style={{ margin: 0 }}>{p.headline || 'Career profile'}</h2><p>{p.professional_summary || 'No professional summary has been extracted yet.'}</p><div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: 13 }}>{p.current_location && <span>Location: {p.current_location}</span>}{p.years_experience != null && <span>· {p.years_experience} years experience</span>}{Array.isArray(p.target_roles) && p.target_roles.length > 0 && <span>· Target roles: {p.target_roles.join(', ')}</span>}{Array.isArray(p.preferred_work_modes) && p.preferred_work_modes.length > 0 && <span>· Work modes: {p.preferred_work_modes.join(', ')}</span>}</div></div>
          <div style={{ textAlign: 'right' }}>{data.confirmed ? <strong>✓ Confirmed by you</strong> : <button onClick={confirm} disabled={confirming} style={button}>{confirming ? 'Confirming…' : 'Confirm career profile'}</button>}</div>
        </div>
        {message && <p style={{ marginBottom: 0 }}>{message}</p>}
      </section>

      <section style={card}><h2>Experience</h2>{data.experiences.length ? data.experiences.map((x, i) => <article key={x.id ?? i} style={item}><h3 style={{ marginBottom: 5 }}>{x.job_title} · {x.company_name}</h3><p className="r1-experience-dates">{formatCareerDate(x.start_date) ?? "Start date not captured"} – {x.is_current ? "Present" : (formatCareerDate(x.end_date) ?? "End date not captured")}</p><p>{x.employment_type || ''}{x.location ? ` · ${x.location}` : ''}</p><p>{x.description}</p>{Array.isArray(x.achievements) && x.achievements.length > 0 && <ul>{x.achievements.map((achievement, index) => <li key={index}>{achievement}</li>)}</ul>}<EvidenceBadge id={x.source_resume_id} evidence={data.evidence}/></article>) : <EmptyState title="No experience yet" description="Experience entries will appear here after resume extraction or manual profile updates." />}</section>

      <section style={card}><h2>Education</h2>{data.education.length ? data.education.map((x, i) => <article key={x.id ?? i} style={item}><h3>{x.qualification || 'Education'}</h3><p>{x.institution}{x.field_of_study ? ` · ${x.field_of_study}` : ''}</p>{x.grade && <p>Grade: {x.grade}</p>}{x.description && <p>{x.description}</p>}<p className="r1-experience-dates">{formatCareerDate(x.start_date) ?? "Start date not captured"} – {formatCareerDate(x.end_date) ?? "End date not captured"}</p><EvidenceBadge id={x.source_resume_id} evidence={data.evidence}/></article>) : <EmptyState title="No education yet" description="Education entries will appear here after resume extraction or manual profile updates." />}</section>

      <section style={card}><h2>Skills <span style={{ fontSize: 14, fontWeight: 'normal' }}>({data.skills.length})</span></h2><div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{data.skills.map((x, i) => <span key={x.id ?? i} title={x.evidence_notes || undefined} style={pill}>{x.name}{x.category ? ` · ${x.category}` : ''}{x.proficiency_level ? ` · Level ${x.proficiency_level}/5` : ''}{x.years_experience ? ` · ${x.years_experience} yrs` : ''}</span>)}</div></section>

      <section style={card}><h2>Projects</h2>{data.projects.length ? data.projects.map((x, i) => <article key={x.id ?? i} style={item}><h3>{x.name}</h3>{x.role && <p>{x.role}</p>}<p>{x.description}</p>{Array.isArray(x.technologies) && <p>Technologies: {x.technologies.join(', ')}</p>}<EvidenceBadge id={x.source_resume_id} evidence={data.evidence}/></article>) : <p>No projects extracted.</p>}</section>

      <section style={card}><h2>Certifications</h2>{data.certifications.length ? data.certifications.map((x, i) => <article key={x.id ?? i} style={item}><h3>{x.name}</h3><p>{x.issuing_organization || ''}</p>{x.credential_id && <p>Credential ID: {x.credential_id}</p>}<p>{x.issue_date ? formatCareerDate(x.issue_date) : ''}{x.expiry_date ? ` – ${formatCareerDate(x.expiry_date)}` : ''}</p><EvidenceBadge id={x.source_resume_id} evidence={data.evidence}/></article>) : <p>No certifications extracted.</p>}</section>
    </section>
  </main>;
}

const card: React.CSSProperties = { background: 'white', borderRadius: 16, padding: 28, boxShadow: '0 4px 24px rgba(0,0,0,.06)', marginBottom: 20 };
const item: React.CSSProperties = { borderTop: '1px solid #e5e1d8', paddingTop: 16, marginTop: 16 };
const button: React.CSSProperties = { padding: '11px 16px', cursor: 'pointer' };
const pill: React.CSSProperties = { padding: '8px 10px', border: '1px solid #d7d2c7', borderRadius: 20, fontSize: 13 };
