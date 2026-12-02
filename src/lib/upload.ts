import { api, getAdminKey, type ServerConfig } from './api';

let blobEnabled = false;
export const setUploadConfig = (c: ServerConfig) => {
  blobEnabled = c.blob;
};

/** Uploads an image or video and returns its public URL. */
export async function uploadMedia(file: File): Promise<string> {
  if (blobEnabled) {
    // Straight from the browser to Vercel Blob; the server only signs the upload.
    const { upload } = await import('@vercel/blob/client');
    const safe = file.name.replace(/[^\w.-]+/g, '-');
    const blob = await upload(`media/${safe}`, file, { access: 'public', handleUploadUrl: '/api/upload', clientPayload: getAdminKey() });
    return blob.url;
  }
  const res = await api<{ url: string }>('/api/upload-local', { method: 'POST', body: file, headers: { 'Content-Type': file.type } });
  return res.url;
}
