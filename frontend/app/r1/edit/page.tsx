'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '../../lib/api';

type ProfileDraft = {
  headline: string;
  professional_summary: string;
  current_location: string;
  years_experience: string;
  target_roles: string;
  preferred_work_modes: string;
};

type SectionsDraft = {
  experiences: unknown[];
  education: unknown[];
  projects: unknown[];
  certifications: unknown[];
  skills: unknown[];
};

const inputStyle: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: 12, borderRadius: 9,
  border: '1px solid #ccc', font: 'inherit',
};

export default function R1EditPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileDraft>({
    headline: '', professional_summary: '', current_location: '',
    years_experience: '', target_roles: '', preferred_work_modes: '',
  });
  const [sections, setSections] = useState('');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiFetch('/r1/career-profile')
      .then(async response => {
        if (response.status === 401) { router.push('/'); return null; }
        if (!response.ok) throw new Error('Could not load profile');
        return response.json();
      })
      .then(value => {
        if (!active || !value) return;
        const p = value.profile ?? {};
        setProfile({
          headline: p.headline ?? '',
          professional_summary: p.professional_summary ?? '',
          current_location: p.current_location ?? '',
          years_experience: p.years_experience == null ? '' : String(p.years_experience),
          target_roles: Array.isArray(p.target_roles) ? p.target_roles.join(', ') : '',
          preferred_work_modes: Array.isArray(p.preferred_work_modes) ? p.preferred_work_modes.join(', ') : '',
        });
        setSections(JSON.stringify({
          experiences: value.experiences ?? [],
          education: value.education ?? [],
          projects: value.projects ?? [],
          certifications: value.certifications ?? [],
          skills: value.skills ?? [],
        }, null, 2));
      })
      .catch(error => { if (active) setMessage(error instanceof Error ? error.message : 'Could not load profile.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [router]);

  function update<K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) {
    setProfile(current => ({ ...current, [key]: value }));
  }

  async function save() {
    setSaving(true); setMessage('');
    try {
      const structured = JSON.parse(sections) as SectionsDraft;
      if (!structured || typeof structured !== 'object' || Array.isArray(structured)) {
        throw new Error('Structured career details must be a JSON object.');
      }
      const years = profile.years_experience.trim() ? Number(profile.years_experience) : null;
      if (years !== null && (!Number.isFinite(years) || years < 0)) {
        throw new Error('Years of experience must be a non-negative number.');
      }
      const payload = {
        profile: {
          headline: profile.headline.trim() || null,
          professional_summary: profile.professional_summary.trim() || null,
          current_location: profile.current_location.trim() || null,
          years_experience: years,
          target_roles: profile.target_roles.split(',').map(value => value.trim()).filter(Boolean),
          preferred_work_modes: profile.preferred_work_modes.split(',').map(value => value.trim()).filter(Boolean),
        },
        ...structured,
      };
      const response = await apiFetch('/r1/career-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || 'Could not save profile');
      setMessage('Career profile saved. Review the updated profile and confirm it when you are satisfied.');
    } catch (error: unknown) {
      setMessage(error instanceof SyntaxError
        ? 'Structured career details contain invalid JSON. Correct the JSON before saving.'
        : error instanceof Error ? error.message : 'Unable to save profile.');
    } finally { setSaving(false); }
  }

  return <main className="r1-page r1-edit-page">
    <section style={{ maxWidth: 1000, margin: '0 auto', background: 'white', padding: 28, borderRadius: 16 }}>
      <a href="/r1" style={{ color: 'inherit' }}>← Career Profile</a>
      <h1>Edit Career Profile</h1>
      <p>Update your professional identity and career preferences. Your structured career history is preserved below. Saving clears the previous confirmation so you can review and confirm the revised profile.</p>
      {loading ? <p>Loading your profile…</p> : <>
        <h2>Professional identity</h2>
        <label style={{ display: 'block', marginBottom: 14 }}>Professional headline
          <input value={profile.headline} onChange={event => update('headline', event.target.value)} style={inputStyle} maxLength={200} />
        </label>
        <label style={{ display: 'block', marginBottom: 14 }}>Professional summary
          <textarea value={profile.professional_summary} onChange={event => update('professional_summary', event.target.value)} style={{ ...inputStyle, minHeight: 140 }} />
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
          <label>Current location
            <input value={profile.current_location} onChange={event => update('current_location', event.target.value)} style={inputStyle} maxLength={160} />
          </label>
          <label>Years of experience
            <input type="number" min="0" step="0.5" value={profile.years_experience} onChange={event => update('years_experience', event.target.value)} style={inputStyle} />
          </label>
          <label>Target roles (comma-separated)
            <input value={profile.target_roles} onChange={event => update('target_roles', event.target.value)} style={inputStyle} />
          </label>
          <label>Preferred work modes (comma-separated)
            <input value={profile.preferred_work_modes} onChange={event => update('preferred_work_modes', event.target.value)} style={inputStyle} />
          </label>
        </div>
        <section style={{ marginTop: 24, borderTop: '1px solid #e5e1d8', paddingTop: 18 }}>
          <button type="button" onClick={() => setAdvancedOpen(value => !value)} style={{ padding: '9px 12px' }}>
            {advancedOpen ? 'Hide' : 'Edit'} structured career details
          </button>
          <p>Advanced editor for experience, education, projects, certifications and skills. Keep each section as a JSON array. Existing source IDs and evidence fields should be retained when editing.</p>
          {advancedOpen && <textarea value={sections} onChange={event => setSections(event.target.value)} style={{ ...inputStyle, minHeight: 520, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 13 }} spellCheck={false} />}
        </section>
        <div style={{ marginTop: 18, display: 'flex', gap: 10 }}>
          <button onClick={save} disabled={saving} style={{ padding: '11px 16px' }}>{saving ? 'Saving…' : 'Save career profile'}</button>
          <a href="/r1" style={{ padding: '11px 16px' }}>Cancel</a>
        </div>
      </>}
      {message && <p role="status">{message}</p>}
    </section>
  </main>;
}
