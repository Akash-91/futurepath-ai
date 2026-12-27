'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { EmptyState, ErrorState, LoadingState } from '../ui/PageStates';

type Resume = {
  id: string;
  original_filename: string;
  content_type: string;
  file_size_bytes: number | null;
  is_primary: boolean;
  is_archived: boolean;
  created_at: string;
};

export default function ResumeLibraryPage() {
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);

  async function load() {
    const response = await apiFetch(`/resumes?include_archived=${includeArchived}`);
    if (response.status === 401) { window.location.href = '/'; return; }
    if (!response.ok) throw new Error('Could not load Resume Library.');
    setResumes(await response.json());
  }

  useEffect(() => {
    load().catch(e => setError(e instanceof Error ? e.message : 'Could not load resumes.'))
      .finally(() => setLoading(false));
  }, [includeArchived]);

  async function upload(file?: File) {
    if (!file) return;
    setUploading(true); setError('');
    try {
      const body = new FormData();
      body.append('file', file);
      const response = await apiFetch('/resumes', { method: 'POST', body });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.detail || 'Resume upload failed.');
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Resume upload failed.');
    } finally { setUploading(false); }
  }

  async function mutate(id: string, action: 'primary' | 'archive' | 'delete') {
    if (action === 'delete' && !window.confirm('Permanently delete this resume and its extraction history?')) return;
    const response = await apiFetch(`/resumes/${id}${action === 'delete' ? '' : `/${action}`}`, { method: action === 'delete' ? 'DELETE' : 'POST' });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      setError(payload.detail || `Could not ${action} resume.`);
      return;
    }
    await load();
  }

  async function download(resume: Resume) {
    const response = await apiFetch(`/resumes/${resume.id}/file`);
    if (!response.ok) { setError('Could not download this resume.'); return; }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = resume.original_filename; anchor.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <LoadingState title="Loading Resume Library" description="Retrieving your uploaded resumes." />;
  if (error && !resumes.length) return <ErrorState title="Resume Library unavailable" description={error} onRetry={() => { setLoading(true); load().catch(e => setError(e.message)).finally(() => setLoading(false)); }} />;

  return <main style={{ minHeight: '100vh', padding: '40px 24px', background: '#f7f5ef', color: '#17241f' }}>
    <section style={{ maxWidth: 1050, margin: '0 auto' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
        <div><p style={{ letterSpacing: 2, fontSize: 12 }}>FUTUREPATH AI · R1</p><h1>Resume Library</h1><p>Keep source documents, processing history and your primary resume in one place.</p></div>
        <label style={button}>{uploading ? 'Uploading…' : 'Upload PDF / DOCX'}<input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" disabled={uploading} onChange={e => { void upload(e.target.files?.[0]); e.currentTarget.value = ''; }} style={{ display: 'none' }} /></label>
      </header>
      <p><label><input type="checkbox" checked={includeArchived} onChange={e => setIncludeArchived(e.target.checked)} /> Include archived resumes</label></p>
      {error && <p role="alert" style={{ color: '#a12d2d' }}>{error}</p>}
      {!resumes.length ? <EmptyState title="No resumes found" description="Upload a PDF or DOCX resume to start building your career profile." /> :
        <div style={{ display: 'grid', gap: 14 }}>{resumes.map(resume => <article key={resume.id} style={card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
            <div><h2 style={{ margin: '0 0 6px' }}>{resume.original_filename}</h2><p style={{ margin: 0, opacity: .7 }}>{new Date(resume.created_at).toLocaleString()} · {resume.file_size_bytes ? `${Math.round(resume.file_size_bytes / 1024)} KB` : 'Size unavailable'}</p></div>
            <div>{resume.is_primary && <strong>Primary resume · </strong>}{resume.is_archived && <strong>Archived</strong>}</div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
            <button style={button} onClick={() => void download(resume)}>Download</button>
            {!resume.is_archived && !resume.is_primary && <button style={button} onClick={() => void mutate(resume.id, 'primary')}>Set primary</button>}
            {!resume.is_archived && <button style={button} onClick={() => void mutate(resume.id, 'archive')}>Archive</button>}
            <button style={button} onClick={() => void mutate(resume.id, 'delete')}>Delete</button>
          </div>
        </article>)}</div>}
      <p style={{ marginTop: 24 }}><a href="/r1" style={{ color: 'inherit' }}>Open Career Profile →</a></p>
    </section>
  </main>;
}

const card: React.CSSProperties = { background: 'white', borderRadius: 16, padding: 22, boxShadow: '0 4px 24px rgba(0,0,0,.05)' };
const button: React.CSSProperties = { display: 'inline-block', padding: '10px 14px', border: '1px solid #bdb7aa', borderRadius: 9, background: 'white', color: '#17241f', cursor: 'pointer', textDecoration: 'none' };
