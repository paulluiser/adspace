/**
 * Tiny key-value layer. On Vercel it talks to Upstash Redis over its REST API
 * (no SDK needed). Without Redis credentials it falls back to process memory,
 * which is fine for `npm run dev` but NOT for Vercel (instances don't share memory).
 */
type Json = string | number | null | Json[];

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export const kvMode: 'redis' | 'memory' = url && token ? 'redis' : 'memory';

async function redis(cmd: (string | number)[]): Promise<Json> {
  const res = await fetch(url!, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  const data = (await res.json()) as { result?: Json; error?: string };
  if (data.error) throw new Error(`Redis: ${data.error}`);
  return data.result ?? null;
}

// Memory fallback ------------------------------------------------------------
const g = globalThis as unknown as { __adsMem?: Map<string, { v: unknown; exp?: number }> };
const mem = (g.__adsMem ??= new Map());
const live = (k: string) => {
  const e = mem.get(k);
  if (e?.exp && e.exp < Date.now()) {
    mem.delete(k);
    return undefined;
  }
  return e;
};
const hash = (k: string) => {
  let e = live(k);
  if (!e) mem.set(k, (e = { v: {} as Record<string, string> }));
  return e.v as Record<string, string>;
};

export const kv = {
  async get(key: string): Promise<string | null> {
    if (kvMode === 'redis') return (await redis(['GET', key])) as string | null;
    return (live(key)?.v as string) ?? null;
  },
  async set(key: string, value: string, exSeconds?: number) {
    if (kvMode === 'redis') return void (await redis(exSeconds ? ['SET', key, value, 'EX', exSeconds] : ['SET', key, value]));
    mem.set(key, { v: value, exp: exSeconds ? Date.now() + exSeconds * 1000 : undefined });
  },
  async del(key: string) {
    if (kvMode === 'redis') return void (await redis(['DEL', key]));
    mem.delete(key);
  },
  async incr(key: string): Promise<number> {
    if (kvMode === 'redis') return Number(await redis(['INCR', key]));
    const n = Number(live(key)?.v ?? 0) + 1;
    mem.set(key, { v: String(n) });
    return n;
  },
  async hset(key: string, field: string, value: string) {
    if (kvMode === 'redis') return void (await redis(['HSET', key, field, value]));
    hash(key)[field] = value;
  },
  async hget(key: string, field: string): Promise<string | null> {
    if (kvMode === 'redis') return (await redis(['HGET', key, field])) as string | null;
    return hash(key)[field] ?? null;
  },
  async hdel(key: string, field: string) {
    if (kvMode === 'redis') return void (await redis(['HDEL', key, field]));
    delete hash(key)[field];
  },
  async hgetall(key: string): Promise<Record<string, string>> {
    if (kvMode === 'redis') {
      const flat = ((await redis(['HGETALL', key])) as string[] | null) ?? [];
      const out: Record<string, string> = {};
      for (let i = 0; i < flat.length; i += 2) out[flat[i]] = flat[i + 1];
      return out;
    }
    return { ...hash(key) };
  },
};
