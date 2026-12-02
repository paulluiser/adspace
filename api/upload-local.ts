import { randomUUID } from 'node:crypto';
import { blobEnabled, error, isAdmin, json, localFiles } from '../server/core.js';

/** Dev-only upload: keeps the file in server memory. On Vercel, connect Blob storage instead. */
export async function POST(req: Request) {
  if (!isAdmin(req)) return error('Wrong password', 401);
  if (blobEnabled || process.env.VERCEL) return error('Uploads on Vercel need Blob storage connected to the project.', 501);
  const type = req.headers.get('content-type') ?? 'application/octet-stream';
  if (!/^(image|video)\//.test(type)) return error('Only images and videos can be uploaded');
  const id = randomUUID();
  localFiles.set(id, { type, data: Buffer.from(await req.arrayBuffer()) });
  return json({ url: `/api/file?id=${id}` });
}
