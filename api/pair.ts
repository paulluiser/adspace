import { createPairingCode, error, json, readPairing } from '../server/core.js';

/** Player: get a fresh pairing code to show on screen. Anyone may call this; a code controls nothing until an admin claims it. */
export async function POST() {
  return json({ code: await createPairingCode() });
}

/** Player: poll until an admin claims the code. */
export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get('code') ?? '';
  if (!/^[A-Z0-9]{6}$/i.test(code)) return error('Invalid code');
  const rec = await readPairing(code);
  if (!rec) return json({ status: 'expired' });
  if (!rec.token) return json({ status: 'waiting' });
  return json({ status: 'paired', screenId: rec.screenId, token: rec.token });
}
