import { useEffect, useState } from 'react';
import type { Heartbeat } from './types';
import { api } from './api';
import { getHeartbeat, subscribeStore } from './store';

/**
 * Live channel between the admin and screens, over the API. Screens poll every
 * few seconds; commands and changes ride back on that poll.
 */
export const ONLINE_MS = 12_000;

export type ScreenStatus = 'online' | 'offline' | 'idle';
export function statusOf(hb: Heartbeat | null, now = Date.now()): ScreenStatus {
  if (!hb) return 'idle';
  if (hb.left) return 'offline';
  return now - hb.at < ONLINE_MS ? 'online' : 'offline';
}

/** How many player tabs are playing this screen right now. */
export function deviceCount(hb: Heartbeat | null, now = Date.now()) {
  if (!hb || hb.left) return 0;
  return Object.values(hb.instances ?? {}).filter((t) => now - t < ONLINE_MS).length || (now - hb.at < ONLINE_MS ? 1 : 0);
}

/** A short warning when an online screen isn't in the state it appears to be. */
export function screenWarning(hb: Heartbeat | null, now = Date.now()): string | null {
  if (statusOf(hb, now) !== 'online') return null;
  const n = deviceCount(hb, now);
  if (n > 1) return `Open on ${n} devices`;
  if (hb!.visible === false) return 'Player tab is hidden';
  return null;
}

export function lastSeen(hb: Heartbeat | null, now = Date.now()) {
  if (!hb) return 'Never connected';
  const label = hb.left ? 'Disconnected' : 'Last seen';
  const s = Math.max(0, Math.round((now - hb.at) / 1000));
  if (s < 10) return hb.left ? 'Disconnected just now' : 'Last seen just now';
  if (s < 60) return `${label} ${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${label} ${m} min ago`;
  const h = Math.round(m / 60);
  return `${label} ${h < 24 ? `${h} h` : `${Math.round(h / 24)} d`} ago`;
}

/** Re-render when heartbeats arrive, and every `ms` so "seen 5s ago" stays current. */
export function useHeartbeats(ms = 2000) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    const id = window.setInterval(bump, ms);
    const off = subscribeStore(bump);
    return () => {
      clearInterval(id);
      off();
    };
  }, [ms]);
  return getHeartbeat;
}

export type CommandType = 'identify' | 'reload' | 'fullscreen' | 'exit-fullscreen';
export const sendCommand = (screenId: string, type: CommandType) =>
  api('/api/command', { method: 'POST', body: JSON.stringify({ screenId, type }) });

// Pairing --------------------------------------------------------------------
export const PAIR_TTL_MS = 15 * 60_000;
export const requestPairingCode = () => api<{ code: string }>('/api/pair', { method: 'POST', admin: false }).then((r) => r.code);
export const pollPairing = (code: string) =>
  api<{ status: 'waiting' | 'expired' | 'paired'; screenId?: string; token?: string }>(`/api/pair?code=${code}`, { admin: false });
export const claimPairingCode = (code: string, screenId: string) =>
  api('/api/claim', { method: 'POST', body: JSON.stringify({ code: code.toUpperCase(), screenId }) });

/** A link that opens the player straight into an existing screen, without pairing. */
export async function playerLink(screenId: string) {
  const { token } = await api<{ token: string }>(`/api/screen-link?id=${encodeURIComponent(screenId)}`);
  return `${location.origin}${location.pathname}#/player/${token}`;
}
