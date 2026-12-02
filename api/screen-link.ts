import { deviceToken, error, isAdmin, json } from '../server/core.js';

/** Admin: a direct player link for an existing screen, so a device can join without pairing. */
export function GET(req: Request) {
  if (!isAdmin(req)) return error('Wrong password', 401);
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return error('Screen is required');
  return json({ token: deviceToken(id) });
}
