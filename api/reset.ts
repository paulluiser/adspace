import { error, isAdmin, json, writeState } from '../server/core.js';
import { seedState } from '../src/lib/seed.js';

/** Admin: restore the sample workspace. */
export async function POST(req: Request) {
  if (!isAdmin(req)) return error('Wrong password', 401);
  return json(await writeState(seedState()));
}
