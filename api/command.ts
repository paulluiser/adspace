import { error, isAdmin, json, queueCommand, type Command } from '../server/core.js';

const TYPES: Command['type'][] = ['identify', 'reload', 'fullscreen', 'exit-fullscreen'];

/** Admin: queue a remote command; the screen picks it up on its next poll (a few seconds). */
export async function POST(req: Request) {
  if (!isAdmin(req)) return error('Wrong password', 401);
  const body = (await req.json().catch(() => null)) as { screenId?: string; type?: Command['type'] } | null;
  if (!body?.screenId || !body.type || !TYPES.includes(body.type)) return error('Unknown command');
  await queueCommand(body.screenId, body.type);
  return json({ ok: true });
}
