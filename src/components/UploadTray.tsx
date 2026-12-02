import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { uploadFile } from '../lib/actions';
import { MAX_UPLOAD_BYTES } from '../lib/upload';
import { Button } from '../ui/adspace';
import { toast } from '../ui/toast';

type Job = {
  id: string;
  file: File;
  status: 'uploading' | 'done' | 'failed';
  loaded: number;
  total: number;
  percent: number;
  startedAt: number;
  error?: string;
};

const mb = (b: number) => (b / 1024 / 1024).toFixed(b < 10 * 1024 * 1024 ? 1 : 0);
function timeLeft(j: Job) {
  const elapsed = (Date.now() - j.startedAt) / 1000;
  if (j.loaded <= 0 || elapsed < 1.5) return '';
  const secs = Math.round((j.total - j.loaded) / (j.loaded / elapsed));
  if (secs < 5) return 'almost done';
  return secs < 60 ? `about ${secs}s left` : `about ${Math.round(secs / 60)} min left`;
}

/**
 * Upload queue with per-file progress, cancel and retry. It lives outside any
 * page, so uploads keep going (and stay visible) while you move around the admin.
 */
let jobs: Job[] = [];
const listeners = new Set<() => void>();
const controllers = new Map<string, AbortController>();
const set = (next: Job[]) => {
  jobs = next;
  listeners.forEach((l) => l());
};
const patch = (id: string, p: Partial<Job>) => set(jobs.map((j) => (j.id === id ? { ...j, ...p } : j)));

async function run(job: Job) {
  const ctrl = new AbortController();
  controllers.set(job.id, ctrl);
  patch(job.id, { status: 'uploading', loaded: 0, percent: 0, startedAt: Date.now(), error: undefined });
  try {
    await uploadFile(job.file, (p) => patch(job.id, { loaded: p.loaded, total: p.total || job.total, percent: p.percent }), ctrl.signal);
    patch(job.id, { status: 'done', percent: 100, loaded: job.total });
    const f = job.file;
    // MP4 (H.264) plays on every TV; .mov, .webm and HEVC often don't.
    if (f.type.startsWith('video/') && f.type !== 'video/mp4') toast(`Uploaded ${f.name}. Some TVs can’t play ${f.type.replace('video/', '').toUpperCase()} video; MP4 (H.264) works everywhere.`);
    else toast(`Uploaded ${f.name}`);
    window.setTimeout(() => set(jobs.filter((j) => j.id !== job.id)), 3000);
  } catch (e) {
    patch(job.id, { status: 'failed', error: (e as Error).message });
  } finally {
    controllers.delete(job.id);
  }
}

export function addUploads(files: FileList | File[]) {
  const next: Job[] = Array.from(files).map((file) => {
    const base: Job = { id: Math.random().toString(36).slice(2), file, status: 'uploading', loaded: 0, total: file.size, percent: 0, startedAt: Date.now() };
    if (!/^(image|video)\//.test(file.type)) return { ...base, status: 'failed', error: 'Only images and videos can be uploaded.' };
    if (file.size > MAX_UPLOAD_BYTES) return { ...base, status: 'failed', error: 'This file is larger than 200 MB. Export a smaller version and try again.' };
    return base;
  });
  set([...jobs, ...next]);
  next.filter((j) => j.status === 'uploading').forEach(run);
}
const cancel = (id: string) => controllers.get(id)?.abort();
const retry = (id: string) => {
  const job = jobs.find((j) => j.id === id);
  if (job) run(job);
};
const dismiss = (id: string) => set(jobs.filter((j) => j.id !== id));

export function useUploadJobs() {
  const list = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => jobs,
  );
  return { jobs: list, active: list.filter((j) => j.status === 'uploading').length };
}

export function UploadTray() {
  const { jobs, active } = useUploadJobs();

  // Leaving the page would cancel uploads in progress; ask first.
  useEffect(() => {
    if (!active) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [active]);

  const [, tick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => tick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [active]);
  if (!jobs.length) return null;
  const failed = jobs.filter((j) => j.status === 'failed').length;

  return createPortal(
    <section className="upload-tray" aria-label="Uploads">
      <header className="upload-tray-head">
        <strong>{active ? `Uploading ${active} file${active > 1 ? 's' : ''}` : failed ? `${failed} upload${failed > 1 ? 's' : ''} failed` : 'Uploads finished'}</strong>
      </header>
      <ul className="upload-list">
        {jobs.map((j) => (
          <li key={j.id} className={`upload-item is-${j.status}`}>
            <div className="upload-row">
              <span className="upload-name" title={j.file.name}>{j.file.name}</span>
              {j.status === 'uploading' && (
                <Button size="sm" variant="plain" onClick={() => cancel(j.id)} aria-label={`Cancel upload of ${j.file.name}`}>Cancel</Button>
              )}
              {j.status === 'failed' && (
                <span className="row-gap">
                  {!/Only images|larger than/.test(j.error ?? '') && (
                    <Button size="sm" variant="tinted" onClick={() => retry(j.id)}>Retry</Button>
                  )}
                  <Button size="sm" variant="plain" onClick={() => dismiss(j.id)} aria-label={`Dismiss ${j.file.name}`}>Dismiss</Button>
                </span>
              )}
            </div>
            {j.status !== 'failed' && (
              <div className="upload-bar" role="progressbar" aria-label={`${j.file.name} upload`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={j.percent}>
                <span style={{ transform: `scaleX(${j.percent / 100})` }} />
              </div>
            )}
            <p className={j.status === 'failed' ? 'error' : 'upload-meta'}>
              {j.status === 'failed'
                ? j.error
                : j.status === 'done'
                  ? `Done · ${mb(j.total)} MB`
                  : `${j.percent}% · ${mb(j.loaded)} of ${mb(j.total)} MB${timeLeft(j) ? ` · ${timeLeft(j)}` : ''}`}
            </p>
          </li>
        ))}
      </ul>
    </section>,
    document.body,
  );
}
