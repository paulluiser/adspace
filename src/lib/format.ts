/** "1 item", "3 items". */
export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/** Whole-number percentages that always add up to 100 (largest remainder method). */
export function percentages(values: number[]) {
  const total = values.reduce((t, v) => t + v, 0) || 1;
  const exact = values.map((v) => (v / total) * 100);
  const out = exact.map(Math.floor);
  let left = 100 - out.reduce((t, v) => t + v, 0);
  exact
    .map((v, i) => ({ i, r: v - Math.floor(v) }))
    .sort((a, b) => b.r - a.r)
    .forEach(({ i }) => {
      if (left-- > 0) out[i]++;
    });
  return out;
}
