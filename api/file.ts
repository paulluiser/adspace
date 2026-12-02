import { localFiles } from '../server/core.js';

/** Dev-only: serves files stored by upload-local. */
export function GET(req: Request) {
  const f = localFiles.get(new URL(req.url).searchParams.get('id') ?? '');
  if (!f) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(f.data), { headers: { 'Content-Type': f.type, 'Cache-Control': 'public, max-age=31536000, immutable' } });
}
