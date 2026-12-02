import { config, json } from '../server/core.js';

/** What the client needs to know about this deployment (no secrets). */
export function GET() {
  return json(config());
}
