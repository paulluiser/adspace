import { useEffect, useState } from 'react';
import type { Heartbeat } from './types';
import { api } from './api';
import { getHeartbeat, subscribeStore } from './store';

/**
 * Live channel between the admin and screens, over the API. Screens poll every
 * few seconds; commands and changes ride back on that poll.
 */
export const ONLINE_MS = 12_000;

/**
 * - online: checked in within the last 12 seconds
 * - stale: went quiet without closing. The network or our servers may be down, but
 *   the screen is most likely still playing its saved content. Never turns into
 *   "offline" by itself: only a closed player or a removed screen is offline.
 * - offline: the player was closed
 * - idle: never connected
 */
export type ScreenStatus = 'online' | 'stale' | 'offline' | 'idle';
export function statusOf(hb: Heartbeat | null, now = Date.now()): ScreenStatus {
  if (!hb) return 'idle';
  if (hb.left) return 'offline';
  return now - hb.at < ONLINE_MS ? 'online' : 'stale';
}

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const span = (ms: number) => {
  const m = Math.round(ms / 60_000);
  if (m < 1) return `${Math.max(1, Math.round(ms / 1000))}s`;
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
};

/** "Saved for offline: 12 of 12 files", or null when unknown. */
export function offlineReadiness(hb: Heartbeat | null) {
  if (hb?.caps && !hb.caps.offline) return 'Offline playback not supported on this device: it plays while online';
  const o = hb?.offline;
  if (!o || !o.needed) return null;
  return o.cached >= o.needed ? `Ready offline · all ${o.needed} files saved` : `Saving for offline · ${o.cached} of ${o.needed} files`;
}

/** "Chromium 85 · Samsung Tizen 6.5 · 1920×1080 · no video", or null if the device hasn't reported yet. */
export function deviceSummary(hb: Heartbeat | null) {
  const c = hb?.caps;
  if (!c) return null;
  const gaps = [!c.video && 'no MP4 video', !c.fullscreen && 'no full screen', !c.storage && 'no storage', c.lite && 'lite mode'].filter(Boolean);
  return [c.browser, c.platform, c.screen, ...gaps].join(' · ');
}

/** "Lost connection 2:04–2:22 pm (18 min) and kept playing: 41 slides shown." */
export function outageSummary(hb: Heartbeat | null) {
  const o = hb?.lastOutage;
  if (!o) return null;
  return `Last cut off ${clock(o.from)}–${clock(o.to)} (${span(o.to - o.from)}) and kept playing: ${o.plays} slide${o.plays === 1 ? '' : 's'} shown.`;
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
  if (!hb.left && now - hb.at >= ONLINE_MS) return `Not reporting since ${clock(hb.at)} · likely still playing saved content`;
  const label = hb.left ? 'Player closed' : 'Last seen';
  const s = Math.max(0, Math.round((now - hb.at) / 1000));
  if (s < 10) return hb.left ? 'Player closed just now' : 'Last seen just now';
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
