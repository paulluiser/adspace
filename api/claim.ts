import { claimPairing, error, isAdmin, json } from '../server/core.js';

/** Admin: link a pairing code to a screen the admin has just created. */
export async function POST(req: Request) {
  if (!isAdmin(req)) return error('Wrong password', 401);
  const body = (await req.json().catch(() => null)) as { code?: string; screenId?: string } | null;
  if (!body?.code || !body.screenId) return error('Code and screen are required');
  const ok = await claimPairing(body.code, body.screenId);
  return ok ? json({ ok: true }) : error('No player is showing that code, or it has expired.', 404);
}
