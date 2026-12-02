import { getAdminKey, type ServerConfig } from './api';

let blobEnabled = false;
let onVercel = false;
export const setUploadConfig = (c: ServerConfig) => {
  blobEnabled = c.blob;
  onVercel = c.onVercel;
};

export const MAX_UPLOAD_BYTES = 200 * 1024 * 1024;
export type Progress = { loaded: number; total: number; percent: number };

/** An upload problem worded for the person uploading. */
export class UploadError extends Error {}

function explain(e: unknown): UploadError {
  if (e instanceof UploadError) return e;
  const msg = e instanceof Error ? e.message : String(e);
  if ((e as Error)?.name === 'AbortError' || /abort/i.test(msg)) return new UploadError('Upload cancelled.');
  if (/wrong password|401/i.test(msg)) return new UploadError('Your session expired. Sign in again, then retry.');
  if (/content type|not allowed/i.test(msg)) return new UploadError('Only images and videos can be uploaded.');
  if (/too large|maximum|size/i.test(msg)) return new UploadError('This file is larger than 200 MB. Export a smaller version and try again.');
  if (/blob storage|501|no token/i.test(msg)) return new UploadError('Uploads aren’t set up on the server yet. Connect Vercel Blob to the project.');
  if (/network|failed to fetch|load failed|timeout/i.test(msg) || !navigator.onLine)
    return new UploadError('The connection dropped during the upload. Check your internet and retry.');
  return new UploadError('The upload didn’t go through. Try again.');
}

/** Uploads an image or video and returns its public URL. Reports progress and can be cancelled. */
export async function uploadMedia(file: File, onProgress?: (p: Progress) => void, signal?: AbortSignal): Promise<string> {
  if (!/^(image|video)\//.test(file.type)) throw new UploadError('Only images and videos can be uploaded.');
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError('This file is larger than 200 MB. Export a smaller version and try again.');
  try {
    if (blobEnabled) {
      // Straight from the browser to Vercel Blob; the server only signs the upload.
      const { upload } = await import('@vercel/blob/client');
      const safe = file.name.replace(/[^\w.-]+/g, '-');
      const blob = await upload(`media/${safe}`, file, {
        access: 'public',
        handleUploadUrl: '/api/upload',
        clientPayload: getAdminKey(),
        abortSignal: signal,
        onUploadProgress: (e) => onProgress?.({ loaded: e.loaded, total: e.total, percent: Math.round(e.percentage) }),
      });
      return blob.url;
    }
    if (onVercel) throw new UploadError('Uploads aren’t set up on the server yet. Connect Vercel Blob to the project.');
    return await localUpload(file, onProgress, signal);
  } catch (e) {
    throw explain(e);
  }
}

/** Dev server upload with progress (fetch can't report upload progress, XHR can). */
function localUpload(file: File, onProgress?: (p: Progress) => void, signal?: AbortSignal) {
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload-local');
    xhr.setRequestHeader('Content-Type', file.type);
    xhr.setRequestHeader('x-admin-key', getAdminKey());
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.({ loaded: e.loaded, total: e.total, percent: Math.round((e.loaded / e.total) * 100) });
    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && data.url) resolve(data.url);
        else reject(new Error(data.error || `Upload failed (${xhr.status})`));
      } catch {
        reject(new Error(`Upload failed (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error('network error'));
    xhr.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'));
    signal?.addEventListener('abort', () => xhr.abort());
    xhr.send(file);
  });
}
