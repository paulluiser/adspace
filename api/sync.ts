import { currentVersion, error, heartbeats, isAdmin, json, readState } from '../server/core.js';

/** Admin poll: the workspace (only when it changed since ?v=) plus every screen's heartbeat. */
export async function GET(req: Request) {
  if (!isAdmin(req)) return error('Wrong password', 401);
  const since = Number(new URL(req.url).searchParams.get('v') ?? 0);
  const version = await currentVersion();
  const hb = await heartbeats();
  if (version && version === since) return json({ version, heartbeats: hb, now: Date.now() });
  const fresh = await readState();
  return json({ version: fresh.version, state: fresh.state, heartbeats: hb, now: Date.now() });
}
