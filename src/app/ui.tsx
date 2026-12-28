import type { ReactNode } from 'react';
import { describe } from '../engine/engine';
import type { LogEvent, Strategy } from '../engine/types';

export const rupees = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const pct = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;
export const Figure = ({ label, value, tone }: { label: string; value: ReactNode; tone?: number }) =>
  <div className="figure"><dt>{label}</dt><dd className={tone == null ? '' : tone >= 0 ? 'gain' : 'loss'}>{value}</dd></div>;

export function RuleSummary({ s }: { s: Strategy }) {
  const join = (cs: Strategy['entry'], mode: string) => cs.map(describe).join(mode === 'all' ? ' and ' : ' or ');
  const rows: [string, string][] = s.kind === 'dca' && s.dca ? [['Buy', `${rupees(s.dca.amount)} every ${s.dca.everyDays} market days`]]
    : s.kind === 'grid' && s.grid ? [['Range', `${rupees(s.grid.lower)} to ${rupees(s.grid.upper)} in ${s.grid.levels} steps`], ['Capital', `${s.sizePct}% across the grid`]]
    : s.kind === 'manual' ? [['Orders', 'Placed by you']]
    : [['Buy when', join(s.entry, s.entryMode) || 'Nothing yet'], ['Sell when', join(s.exit, s.exitMode) || 'No sell rule'], ['Each buy uses', `${s.sizePct}% of capital`]];
  if (s.stopPct) rows.push(['Stop loss', `${s.stopPct}% below buy price`]);
  if (s.targetPct) rows.push(['Target', `${s.targetPct}% above buy price`]);
  if (s.maxHoldDays) rows.push(['Time exit', `After ${s.maxHoldDays} days`]);
  return <dl className="rules">{[['Symbol', s.symbol] as [string, string], ...rows].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

export function LogTable({ log }: { log: LogEvent[] }) {
  if (!log.length) return <p className="empty">No decisions yet. Move the market forward to let the rules run.</p>;
  return (
    <div className="scroll"><table><thead><tr><th>Date</th><th>Action</th><th>Qty</th><th>Price</th><th>Why</th><th>Version</th></tr></thead>
      <tbody>{[...log].reverse().slice(0, 100).map((e, i) => <tr key={i}><td>{e.date}</td><td>{e.reason}</td><td>{e.qty ? +e.qty.toFixed(6) : ''}</td><td>{rupees(+e.price.toFixed(2))}</td><td>{e.detail}</td><td>{e.version}</td></tr>)}</tbody></table></div>
  );
}
