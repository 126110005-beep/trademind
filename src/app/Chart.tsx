import { useState } from 'react';

export interface Line { name: string; values: number[]; color: string }
const money = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

export function Chart({ dates, lines, marks = [], split }: { dates: string[]; lines: Line[]; marks?: { i: number; kind: 'buy' | 'sell' }[]; split?: number }) {
  const [at, setAt] = useState<number | null>(null);
  if (dates.length < 2) return <p className="empty">The chart appears after two market days.</p>;
  const W = 800, H = 300, L = 72, B = 24;
  const all = lines.flatMap(l => l.values);
  let min = Math.min(...all), max = Math.max(...all);
  const pad = (max - min) * 0.08 || max * 0.02 || 1; min -= pad; max += pad;
  const x = (i: number) => L + i / (dates.length - 1) * (W - L - 8);
  const y = (v: number) => 8 + (1 - (v - min) / (max - min)) * (H - B - 8);
  return (
    <figure className="chart">
      {lines.length > 1 && <figcaption>{lines.map(l => <span key={l.name}><i style={{ background: l.color }} />{l.name}</span>)}</figcaption>}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={lines.map(l => `${l.name}: from ${money(l.values[0])} to ${money(l.values.at(-1)!)}`).join('. ')}
        onPointerMove={e => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(dates.length - 1, Math.round(((e.clientX - r.left) / r.width * W - L) / (W - L - 8) * (dates.length - 1))))); }}
        onPointerLeave={() => setAt(null)}>
        {[0, 0.5, 1].map(t => { const v = min + (max - min) * t; return <g key={t}><line x1={L} x2={W - 8} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 8} y={y(v) + 4} textAnchor="end">{money(v)}</text></g>; })}
        {split != null && <><rect x={x(split)} y={8} width={W - 8 - x(split)} height={H - B - 8} className="holdout" /><text x={x(split) + 6} y={22}>Most recent 30%</text></>}
        <text x={L} y={H - 6}>{dates[0]}</text><text x={W - 8} y={H - 6} textAnchor="end">{dates.at(-1)}</text>
        {lines.map(l => <polyline key={l.name} pathLength={1} fill="none" stroke={l.color} strokeWidth={2} strokeLinejoin="round" points={l.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />)}
        {marks.map((m, k) => <path key={k} className={m.kind} d={m.kind === 'buy' ? `M${x(m.i)} ${y(lines[0].values[m.i]) + 6}l5 9h-10z` : `M${x(m.i)} ${y(lines[0].values[m.i]) - 6}l5 -9h-10z`} />)}
        {at != null && <line x1={x(at)} x2={x(at)} y1={8} y2={H - B} className="cross" />}
      </svg>
      <p className="readout">{at == null ? 'Point at the chart to read a day.' : <>{dates[at]}: {lines.map(l => <span key={l.name}>{l.name} <b>{money(l.values[at])}</b> </span>)}</>}</p>
    </figure>
  );
}
