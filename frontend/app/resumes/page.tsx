'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '../lib/api';
import { ErrorState, LoadingState } from '../ui/PageStates';
import './resume-library.css';

type Resume = {
  id: string;
  original_filename: string;
  content_type: string;
  file_size_bytes: number | null;
  is_primary: boolean;
  is_archived: boolean;
  created_at: string;
};

type ResumeAction = 'primary' | 'archive' | 'delete';

function formatFileSize(bytes: number | null): string {
  if (!bytes || bytes <= 0) return 'Size unavailable';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

function fileKind(resume: Resume): string {
  const extension = resume.original_filename.split('.').pop()?.toLowerCase();
  if (extension === 'pdf') return 'PDF';
  if (extension === 'docx') return 'DOCX';
  return extension ? extension.slice(0, 5).toUpperCase() : 'FILE';
}

export default function ResumeLibraryPage() {
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [search, setSearch] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const response = await apiFetch(`/resumes?include_archived=${includeArchived}`);
      if (response.status === 401) {
        window.location.replace('/');
        return;
      }
      if (!response.ok) throw new Error('Could not load Resume Library.');
      const payload: unknown = await response.json();
      if (!Array.isArray(payload)) throw new Error('Resume Library returned an unexpected response.');
      setResumes(payload as Resume[]);
      setError('');
    } finally {
      setLoading(false);
    }
  }, [includeArchived]);

  useEffect(() => {
    void load().catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : 'Could not load resumes.');
    });
  }, [load]);

  const visibleResumes = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return resumes;
    return resumes.filter(resume => resume.original_filename.toLocaleLowerCase().includes(query));
  }, [resumes, search]);

  const primaryCount = resumes.filter(resume => resume.is_primary).length;

  async function upload(file?: File) {
    if (!file) return;
    const validType = file.name.toLowerCase().endsWith('.pdf') || file.name.toLowerCase().endsWith('.docx');
    if (!validType) {
      setError('Choose a PDF or DOCX file.');
      return;
    }

    setUploading(true);
    setError('');
    try {
      const body = new FormData();
      body.append('file', file);
      const response = await apiFetch('/resumes', { method: 'POST', body });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(typeof payload.detail === 'string' ? payload.detail : 'Resume upload failed.');
      }
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Resume upload failed.');
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  async function mutate(resume: Resume, action: ResumeAction) {
    if (action === 'delete' && !window.confirm(`Permanently delete “${resume.original_filename}” and its extraction history? This cannot be undone.`)) return;

    setBusyAction(`${resume.id}:${action}`);
    setError('');
    setSuccessMessage('');
    try {
      const response = await apiFetch(
        `/resumes/${resume.id}${action === 'delete' ? '' : `/${action}`}`,
        { method: action === 'delete' ? 'DELETE' : 'POST' },
      );
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(typeof payload.detail === 'string' ? payload.detail : `Could not ${action} resume.`);
      }
      if (action === 'primary') {
        const updated = await response.json() as Resume;
        if (updated.id !== resume.id || updated.is_primary !== true) {
          throw new Error('The server did not confirm this resume as primary. Refresh the library and try again.');
        }
        // Update the previous and newly selected badges in one state transition.
        setResumes(current => current.map(item => ({
          ...item,
          is_primary: item.id === updated.id,
        })));
        setSuccessMessage(`${updated.original_filename} is now your primary resume. Your Career Profile will show this selection when refreshed.`);
      }
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not ${action} resume.`);
    } finally {
      setBusyAction(null);
    }
  }

  async function download(resume: Resume) {
    setBusyAction(`${resume.id}:download`);
    setError('');
    try {
      const response = await apiFetch(`/resumes/${resume.id}/file`);
      if (!response.ok) throw new Error('Could not download this resume.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = resume.original_filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not download this resume.');
    } finally {
      setBusyAction(null);
    }
  }

  if (loading && !resumes.length) {
    return <div className="resume-library"><div className="resume-library-inner rl-loading"><LoadingState title="Opening your Resume Library" description="Loading your source documents." /></div></div>;
  }

  if (error && !resumes.length) {
    return <div className="resume-library"><div className="resume-library-inner"><ErrorState title="Resume Library unavailable" description={error} onRetry={() => { void load().catch(cause => setError(cause instanceof Error ? cause.message : 'Could not load resumes.')); }} /></div></div>;
  }

  return (
    <main className="resume-library">
      <div className="resume-library-inner">
        <nav className="rl-breadcrumb" aria-label="Breadcrumb">
          <a href="/welcome">Workspace</a><span aria-hidden="true">/</span><span>Resume Library</span>
        </nav>

        <header className="rl-hero">
          <div>
            <p className="rl-eyebrow">Career data · Release 1</p>
            <h1>Your Resume Library</h1>
            <p className="rl-hero-copy">Keep your source documents organised. Choose a primary resume, revisit extraction history and manage the files that inform your career profile.</p>
          </div>
          <button className="rl-primary-action" type="button" onClick={() => fileInput.current?.click()} disabled={uploading}>
            <span className="rl-upload-icon" aria-hidden="true">↑</span>
            {uploading ? 'Uploading resume…' : 'Upload a resume'}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            disabled={uploading}
            onChange={event => { void upload(event.currentTarget.files?.[0]); }}
            hidden
            aria-label="Choose a PDF or DOCX resume"
          />
        </header>

        <section className="rl-summary" aria-label="Resume library summary">
          <div className="rl-summary-card"><span className="rl-summary-icon" aria-hidden="true">▤</span><div><strong>{resumes.length}</strong><span>{includeArchived ? 'RESUMES IN VIEW' : 'ACTIVE RESUMES'}</span></div></div>
          <div className="rl-summary-card"><span className="rl-summary-icon" aria-hidden="true">★</span><div><strong>{primaryCount}</strong><span>PRIMARY RESUME{primaryCount === 1 ? '' : 'S'}</span></div></div>
          <div className="rl-summary-card"><span className="rl-summary-icon" aria-hidden="true">⌁</span><div><strong>{visibleResumes.length}</strong><span>{search.trim() ? 'MATCHING FILES' : 'FILES DISPLAYED'}</span></div></div>
        </section>

        {error && <div className="rl-alert" role="alert"><span aria-hidden="true">!</span>{error}<button type="button" onClick={() => setError('')} aria-label="Dismiss error">×</button></div>}

        {successMessage && <div className="rl-alert" role="status" style={{ borderColor: '#cfe5d6', background: '#f4fbf6', color: '#236447' }}>{successMessage}<button type="button" onClick={() => setSuccessMessage('')} aria-label="Dismiss confirmation">×</button></div>}

        <section aria-labelledby="rl-files-heading">
          <div className="rl-toolbar">
            <div className="rl-section-heading">
              <h2 id="rl-files-heading">Your documents</h2>
              <p>{loading ? 'Refreshing your library…' : `${visibleResumes.length} of ${resumes.length} resumes shown`}</p>
            </div>
            <div className="rl-controls">
              <label className="rl-search"><span aria-hidden="true">⌕</span><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search filenames…" aria-label="Search resumes" /></label>
              <label className="rl-archive-toggle"><input type="checkbox" checked={includeArchived} onChange={event => { setLoading(true); setIncludeArchived(event.target.checked); }} /> Include archived</label>
            </div>
          </div>

          {visibleResumes.length === 0 ? (
            <div className="rl-empty">
              <span className="rl-empty-mark" aria-hidden="true">{resumes.length ? '⌕' : '▤'}</span>
              <h3>{resumes.length ? 'No matching resumes' : 'Your library is ready for its first resume'}</h3>
              <p>{resumes.length ? 'Try another filename or change the archive filter.' : 'Upload a PDF or DOCX file. FuturePath can then extract career details for you to review in your Career Profile.'}</p>
              {!resumes.length && <button className="rl-primary-action" type="button" onClick={() => fileInput.current?.click()} disabled={uploading}>↑ Upload your first resume</button>}
            </div>
          ) : (
            <div className="rl-resume-list" aria-live="polite">
              {visibleResumes.map(resume => (
                <article className="rl-resume-card" key={resume.id}>
                  <span className="rl-file-icon" aria-label={fileKind(resume) + ' document'}>{fileKind(resume)}</span>
                  <div className="rl-file-main">
                    <div className="rl-file-title-row">
                      <span className="rl-file-title" title={resume.original_filename}>{resume.original_filename}</span>
                      {resume.is_primary && <span className="rl-pill primary">★ Primary</span>}
                      {resume.is_archived && <span className="rl-pill archived">Archived</span>}
                    </div>
                    <div className="rl-file-meta">
                      <span>{formatDate(resume.created_at)}</span>
                      <span>{formatFileSize(resume.file_size_bytes)}</span>
                      <span>{fileKind(resume)} document</span>
                    </div>
                  </div>
                  <div className="rl-card-actions">
                    <button className="rl-action" type="button" onClick={() => void download(resume)} disabled={busyAction !== null} aria-label={`Download ${resume.original_filename}`}>↓ Download</button>
                    {!resume.is_archived && !resume.is_primary && <button className="rl-action" type="button" onClick={() => void mutate(resume, 'primary')} disabled={busyAction !== null}>Make primary</button>}
                    {!resume.is_archived && <button className="rl-action" type="button" onClick={() => void mutate(resume, 'archive')} disabled={busyAction !== null}>Archive</button>}
                    <button className="rl-action danger" type="button" onClick={() => void mutate(resume, 'delete')} disabled={busyAction !== null}>Delete</button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <footer className="rl-footer-links">
          <a className="rl-footer-link" href="/r1">▤ Career Profile <span aria-hidden="true">→</span></a>
          <a className="rl-footer-link" href="/r1/history">◷ Extraction history <span aria-hidden="true">→</span></a>
          <a className="rl-footer-link" href="/architecture">◇ Architecture Explorer <span aria-hidden="true">→</span></a>
        </footer>
      </div>
    </main>
  );
}
