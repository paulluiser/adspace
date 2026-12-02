import { currentVersion, error, json, readState, screenFromToken, takeCommands } from '../server/core.js';
import { kv } from '../server/kv.js';

/**
 * Player poll: reports the screen's heartbeat, collects pending commands,
 * and returns the workspace only when it changed since the player's version.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { token?: string; v?: number; hb?: Record<string, unknown> } | null;
  const screenId = screenFromToken(body?.token);
  if (!screenId) return error('Unknown screen', 401);

  await kv.hset('hb', screenId, JSON.stringify({ ...(body?.hb ?? {}), at: Date.now() }));
  const [version, commands] = await Promise.all([currentVersion(), takeCommands(screenId)]);
  if (version && version === body?.v) return json({ screenId, version, commands });

  const fresh = await readState();
  if (!fresh.state.screens.some((s) => s.id === screenId)) {
    await kv.hdel('hb', screenId);
    return json({ unpaired: true });
  }
  return json({ screenId, version: fresh.version, state: fresh.state, commands });
}
