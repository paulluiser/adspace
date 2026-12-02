import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { kv, kvMode } from './kv.js';
import { seedState, upgradeState } from '../src/lib/seed.js';
import type { State } from '../src/lib/types.js';

/**
 * Shared server logic for the api/ routes. Storage layout:
 *   state            the whole workspace as one JSON document
 *   ver              version counter, bumped on every save (screens poll it)
 *   pair:<CODE>      pairing record, expires after 15 minutes
 *   hb (hash)        screenId -> latest heartbeat
 *   cmd (hash)       screenId -> pending remote commands
 */

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? '';
const SECRET = process.env.TOKEN_SECRET || ADMIN_PASSWORD || 'adspace-dev-secret';
/** The Blob token, whatever prefix Vercel gave it (BLOB_READ_WRITE_TOKEN by default). */
export const blobToken =
  process.env.BLOB_READ_WRITE_TOKEN ||
  Object.entries(process.env).find(([k, v]) => k.endsWith('READ_WRITE_TOKEN') && v?.startsWith('vercel_blob_rw_'))?.[1] ||
  '';
export const blobEnabled = !!blobToken;
const PAIR_TTL = 15 * 60;

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
export const error = (message: string, status = 400) => json({ error: message }, status);

// Auth ------------------------------------------------------------------------
const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
export const checkAdminKey = (key: string | null | undefined) => !ADMIN_PASSWORD || same(key ?? '', ADMIN_PASSWORD);
export const isAdmin = (req: Request) => checkAdminKey(req.headers.get('x-admin-key'));

/** A device token is the screen id signed with the server secret, so it needs no lookup. */
export const deviceToken = (screenId: string) => `${screenId}.${createHmac('sha256', SECRET).update(screenId).digest('base64url').slice(0, 32)}`;
export function screenFromToken(token: unknown): string | null {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const screenId = token.slice(0, token.lastIndexOf('.'));
  return same(deviceToken(screenId), token) ? screenId : null;
}

// State ----------------------------------------------------------------------
export async function readState(): Promise<{ state: State; version: number }> {
  const [raw, ver] = await Promise.all([kv.get('state'), kv.get('ver')]);
  if (raw && ver) return { state: upgradeState(JSON.parse(raw)), version: Number(ver) };
  return writeState(seedState());
}

export async function writeState(state: State) {
  const version = await kv.incr('ver');
  await kv.set('state', JSON.stringify(state));
  return { state, version };
}

export const currentVersion = async () => Number((await kv.get('ver')) ?? 0);

export async function heartbeats() {
  const now = Date.now();
  const all = await kv.hgetall('hb');
  const out: Record<string, unknown> = {};
  for (const [id, raw] of Object.entries(all)) {
    const hb = JSON.parse(raw);
    out[id] = { ...hb, age: now - hb.at };
  }
  return out;
}

export const config = () => ({
  auth: !!ADMIN_PASSWORD,
  storage: kvMode,
  blob: blobEnabled,
  onVercel: !!process.env.VERCEL,
});

// Pairing ----------------------------------------------------------------------
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export async function createPairingCode() {
  for (let attempt = 0; attempt < 5; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) code += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
    if (await kv.get(`pair:${code}`)) continue;
    await kv.set(`pair:${code}`, JSON.stringify({ createdAt: Date.now() }), PAIR_TTL);
    return code;
  }
  throw new Error('Could not create a pairing code');
}

export async function readPairing(code: string) {
  const raw = await kv.get(`pair:${code.toUpperCase()}`);
  return raw ? (JSON.parse(raw) as { createdAt: number; screenId?: string; token?: string }) : null;
}

export async function claimPairing(code: string, screenId: string) {
  const rec = await readPairing(code);
  if (!rec || rec.screenId) return false;
  await kv.set(`pair:${code.toUpperCase()}`, JSON.stringify({ ...rec, screenId, token: deviceToken(screenId) }), 120);
  return true;
}

// Commands -----------------------------------------------------------------------
export type Command = { type: 'identify' | 'reload' | 'fullscreen' | 'exit-fullscreen'; at: number; id: string };
export async function queueCommand(screenId: string, type: Command['type']) {
  const raw = await kv.hget('cmd', screenId);
  const list: Command[] = raw ? JSON.parse(raw) : [];
  list.push({ type, at: Date.now(), id: randomUUID() });
  await kv.hset('cmd', screenId, JSON.stringify(list.slice(-5)));
}

export async function takeCommands(screenId: string): Promise<Command[]> {
  const raw = await kv.hget('cmd', screenId);
  if (!raw) return [];
  await kv.hdel('cmd', screenId);
  // Ignore commands older than a minute (the screen was offline when they were sent).
  return (JSON.parse(raw) as Command[]).filter((c) => Date.now() - c.at < 60_000);
}

// Local uploads (dev only, when Vercel Blob isn't configured) --------------------------
const g = globalThis as unknown as { __adsFiles?: Map<string, { type: string; data: Buffer }> };
export const localFiles = (g.__adsFiles ??= new Map());
