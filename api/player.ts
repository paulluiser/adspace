import { currentVersion, error, json, readState, screenFromToken, takeCommands } from '../server/core.js';
import { kv } from '../server/kv.js';

const LIVE_MS = 12_000;

type Stored = Record<string, unknown> & { at: number; instances?: Record<string, number>; left?: boolean };

/**
 * Player poll: reports the screen's heartbeat, collects pending commands,
 * and returns the workspace only when it changed since the player's version.
 *
 * Each open player tab sends its own `instance` id, so the admin can see when
 * one screen is playing on several devices. A closing tab sends `bye`, which
 * marks the screen offline immediately instead of waiting for heartbeats to stop.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as
    | { token?: string; v?: number; hb?: Record<string, unknown>; instance?: string; bye?: boolean; report?: { ms?: number; plays?: number } }
    | null;
  const screenId = screenFromToken(body?.token);
  if (!screenId) return error('Unknown screen', 401);

  const now = Date.now();
  const instance = typeof body?.instance === 'string' ? body.instance.slice(0, 64) : 'unknown';
  const prevRaw = await kv.hget('hb', screenId);
  const prev: Stored | null = prevRaw ? JSON.parse(prevRaw) : null;

  // Keep only instances heard from recently.
  const instances: Record<string, number> = {};
  for (const [id, at] of Object.entries(prev?.instances ?? {})) if (now - at < LIVE_MS && id !== instance) instances[id] = at;

  if (body?.bye) {
    // This tab is closing. If another tab still plays this screen, keep it online.
    const others = Object.keys(instances).length;
    const record: Stored = others
      ? { ...(prev ?? {}), at: Math.max(...Object.values(instances)), instances }
      : { ...(prev ?? {}), at: prev?.at ?? now, instances: {}, left: true, leftAt: now };
    await kv.hset('hb', screenId, JSON.stringify(record));
    return json({ ok: true });
  }

  instances[instance] = now;
  // A screen that was cut off reports how long, and how many slides it kept playing meanwhile.
  const r = body?.report;
  const lastOutage =
    r && typeof r.ms === 'number' && r.ms > 0 && r.ms < 30 * 86_400_000
      ? { from: now - r.ms, to: now, plays: Math.max(0, Math.round(Number(r.plays) || 0)) }
      : prev?.lastOutage;
  await kv.hset('hb', screenId, JSON.stringify({ ...(body?.hb ?? {}), at: now, instances, left: false, lastOutage }));

  const [version, commands] = await Promise.all([currentVersion(), takeCommands(screenId)]);
  const build = process.env.VERCEL_GIT_COMMIT_SHA ?? '';
  if (version && version === body?.v) return json({ screenId, version, commands, build, now: Date.now() });

  const fresh = await readState();
  if (!fresh.state.screens.some((s) => s.id === screenId)) {
    await kv.hdel('hb', screenId);
    return json({ unpaired: true });
  }
  return json({ screenId, version: fresh.version, state: fresh.state, commands, build, now: Date.now() });
}
