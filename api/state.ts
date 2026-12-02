import { error, isAdmin, json, writeState } from '../server/core.js';
import type { State } from '../src/lib/types.js';

/** Admin save: replaces the whole workspace document. */
export async function POST(req: Request) {
  if (!isAdmin(req)) return error('Wrong password', 401);
  const body = (await req.json().catch(() => null)) as { state?: State } | null;
  const s = body?.state;
  if (!s || !Array.isArray(s.media) || !Array.isArray(s.playlists) || !Array.isArray(s.screens)) return error('Invalid workspace');
  const { version } = await writeState(s);
  return json({ version });
}
