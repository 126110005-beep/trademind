export function sma(v: number[], p: number): number[] {
  let sum = 0;
  return v.map((x, i) => { sum += x; if (i >= p) sum -= v[i - p]; return i >= p - 1 ? sum / p : NaN; });
}
export function ema(v: number[], p: number): number[] {
  const k = 2 / (p + 1);
  let prev = NaN;
  return v.map((x, i) => {
    if (i === p - 1) prev = v.slice(0, p).reduce((a, b) => a + b, 0) / p;
    else if (i >= p) prev = x * k + prev * (1 - k);
    return prev;
  });
}
export function rsi(v: number[], p: number): number[] {
  let gain = 0, loss = 0;
  return v.map((x, i) => {
    if (i === 0) return NaN;
    const d = x - v[i - 1], g = Math.max(d, 0), l = Math.max(-d, 0);
    if (i <= p) { gain += g / p; loss += l / p; }
    else { gain = (gain * (p - 1) + g) / p; loss = (loss * (p - 1) + l) / p; }
    if (i < p) return NaN;
    return loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  });
}
