/**
 * The server's clock, as seen from this device. Wall tiles (and admin previews)
 * time slide changes and video against it, so separate screens change in step.
 * Each sync reply carries the server time; the sample with the shortest round
 * trip is the most accurate, so we keep the best of the recent ones.
 */
const KEY = 'adspace.clockOffset';
let offset = (() => {
  try {
    return Number(localStorage.getItem(KEY)) || 0;
  } catch {
    return 0;
  }
})();
let samples: { rtt: number; offset: number }[] = [];

export function recordServerTime(serverNow: number, sentAt: number, receivedAt: number) {
  if (!serverNow) return;
  const rtt = receivedAt - sentAt;
  samples = [...samples, { rtt, offset: serverNow + rtt / 2 - receivedAt }].slice(-8);
  offset = samples.reduce((best, s) => (s.rtt < best.rtt ? s : best)).offset;
  try {
    localStorage.setItem(KEY, String(Math.round(offset)));
  } catch {
    /* storage blocked */
  }
}

/** Current time on the server's clock, in ms. */
export const serverNow = () => Date.now() + offset;
