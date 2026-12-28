import { useState } from 'react';
import { parseStrategy } from '../engine/parse';
import { blankStrategy, type Condition, type Kind, type Operand, type OperandType, type Strategy } from '../engine/types';
import { download, set, symbols, useStore } from '../store';
import { TEMPLATES } from '../templates';
import { RuleSummary } from './ui';

const TYPES: [OperandType, string][] = [['price', 'Price'], ['sma', 'Simple average'], ['ema', 'Exponential average'], ['rsi', 'RSI'], ['volume', 'Volume'], ['avgVolume', 'Average volume'], ['value', 'Number']];

function OperandInput({ o, onChange, label }: { o: Operand; onChange: (o: Operand) => void; label: string }) {
  const periodic = ['sma', 'ema', 'rsi', 'avgVolume'].includes(o.type);
  return (
    <span className="operand">
      <select aria-label={label} value={o.type} onChange={e => { const type = e.target.value as OperandType; onChange(type === 'value' ? { type, value: 30 } : ['sma', 'ema', 'avgVolume'].includes(type) ? { type, period: 20 } : type === 'rsi' ? { type, period: 14 } : { type }); }}>
        {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      {periodic && <input type="number" min={2} max={250} aria-label={`${label} days`} value={o.period} onChange={e => onChange({ ...o, period: Math.max(2, +e.target.value) })} />}
      {o.type === 'value' && <input type="number" aria-label={`${label} number`} value={o.value} onChange={e => onChange({ ...o, value: +e.target.value })} />}
    </span>
  );
}

function Conditions({ title, list, mode, onList, onMode }: { title: string; list: Condition[]; mode: 'all' | 'any'; onList: (c: Condition[]) => void; onMode: (m: 'all' | 'any') => void }) {
  const patch = (i: number, p: Partial<Condition>) => onList(list.map((c, k) => k === i ? { ...c, ...p } : c));
  return (
    <fieldset>
      <legend>{title}</legend>
      {list.length > 1 && <select aria-label={`${title}: match`} value={mode} onChange={e => onMode(e.target.value as 'all' | 'any')}><option value="all">All of these</option><option value="any">Any of these</option></select>}
      {list.map((c, i) => (
        <div className="row" key={i}>
          <OperandInput label={`${title} left side`} o={c.left} onChange={left => patch(i, { left })} />
          <select aria-label="Comparison" value={c.op} onChange={e => patch(i, { op: e.target.value as Condition['op'] })}><option value="above">is above</option><option value="below">is below</option><option value="crossesAbove">crosses above</option><option value="crossesBelow">crosses below</option></select>
          <OperandInput label={`${title} right side`} o={c.right} onChange={right => patch(i, { right })} />
          <button className="quiet" onClick={() => onList(list.filter((_, k) => k !== i))}>Remove</button>
        </div>
      ))}
      <button onClick={() => onList([...list, { left: { type: 'price' }, op: 'above', right: { type: 'sma', period: 20 } }])}>Add condition</button>
    </fieldset>
  );
}

export function problems(s: Strategy): string[] {
  const out: string[] = [];
  if (!s.symbol) out.push('Choose a symbol.');
  if (s.kind === 'rules') {
    if (!s.entry.length) out.push('Add at least one buy condition.');
    if (!s.exit.length && !s.stopPct && !s.maxHoldDays) out.push('Add a sell condition, stop loss or time exit.');
  }
  if (s.kind === 'dca' && !(s.dca && s.dca.amount > 0 && s.dca.everyDays >= 1)) out.push('Set the amount and how often to buy.');
  if (s.kind === 'grid' && !(s.grid && s.grid.upper > s.grid.lower && s.grid.lower > 0 && s.grid.levels >= 2)) out.push('Set a price range and at least 2 steps.');
  if (!(s.sizePct > 0 && s.sizePct <= 100)) out.push('Capital share must be between 1 and 100%.');
  return out;
}

let draft: Strategy | null = null;
export const getDraft = () => draft;
export function openDraft(s: Strategy) { draft = structuredClone(s); }

export function Build() {
  const store = useStore();
  const [s, setS] = useState<Strategy>(() => draft ?? blankStrategy('NIFTYBEES'));
  const [text, setText] = useState('');
  const [questions, setQuestions] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const update = (p: Partial<Strategy>) => { const next = { ...s, ...p }; draft = next; setS(next); setMessage(''); };
  const num = (v: string) => v === '' ? undefined : Math.max(0, +v);
  const issues = problems(s);

  const read = () => { const r = parseStrategy(text); setQuestions(r.questions); if (r.strategy) update(r.strategy); };
  const save = () => {
    const old = store.saved.find(x => x.id === s.id);
    const next = { ...s, version: old ? old.version + 1 : 1 };
    set({ saved: [...store.saved.filter(x => x.id !== s.id), next] });
    update(next); setMessage(`Saved version ${next.version}.`);
  };
  const importFile = async (f: File) => {
    try {
      const x = JSON.parse(await f.text());
      if (!x.symbol || !x.kind || !Array.isArray(x.entry) || !Array.isArray(x.exit)) throw new Error();
      update({ ...blankStrategy(x.symbol), ...x, id: blankStrategy('').id, version: 1 });
    } catch { setMessage('That file is not a TradeMind strategy.'); }
  };

  return (
    <>
      <h1>Build a strategy</h1>
      <section className="panel">
        <label htmlFor="plain">Describe it in your own words</label>
        <textarea id="plain" rows={3} value={text} onChange={e => setText(e.target.value)} placeholder="Buy NIFTYBEES when the 20-day average crosses above the 50-day, sell on the reverse, put in 20% of capital with a 5% stop loss" />
        <button className="primary" onClick={read} disabled={!text.trim()}>Turn into rules</button>
        {questions.length > 0 && <ul className="notice" role="status">{questions.map(q => <li key={q}>{q}</li>)}</ul>}
      </section>
      <div className="split">
        <section className="panel">
          <h2>Edit the rules</h2>
          <div className="row">
            <label>Name<input value={s.name} onChange={e => update({ name: e.target.value })} /></label>
            <label>Symbol<select value={s.symbol} onChange={e => update({ symbol: e.target.value })}><option value="">Choose…</option>{symbols().map(x => <option key={x}>{x}</option>)}</select></label>
            <label>Type<select value={s.kind} onChange={e => { const kind = e.target.value as Kind; update({ kind, dca: s.dca ?? { everyDays: 5, amount: 1000 }, grid: s.grid ?? { lower: 0, upper: 0, levels: 6 } }); }}><option value="rules">Buy and sell rules</option><option value="dca">Scheduled buying</option><option value="grid">Price grid</option></select></label>
          </div>
          {s.kind === 'rules' && <>
            <Conditions title="Buy when" list={s.entry} mode={s.entryMode} onList={entry => update({ entry })} onMode={entryMode => update({ entryMode })} />
            <Conditions title="Sell when" list={s.exit} mode={s.exitMode} onList={exit => update({ exit })} onMode={exitMode => update({ exitMode })} />
          </>}
          {s.kind === 'dca' && s.dca && <div className="row">
            <label>Amount per buy (₹)<input type="number" value={s.dca.amount} onChange={e => update({ dca: { ...s.dca!, amount: +e.target.value } })} /></label>
            <label>Every how many market days<input type="number" min={1} value={s.dca.everyDays} onChange={e => update({ dca: { ...s.dca!, everyDays: Math.max(1, Math.round(+e.target.value)) } })} /></label>
          </div>}
          {s.kind === 'grid' && s.grid && <div className="row">
            <label>Lowest price<input type="number" value={s.grid.lower} onChange={e => update({ grid: { ...s.grid!, lower: +e.target.value } })} /></label>
            <label>Highest price<input type="number" value={s.grid.upper} onChange={e => update({ grid: { ...s.grid!, upper: +e.target.value } })} /></label>
            <label>Steps<input type="number" min={2} value={s.grid.levels} onChange={e => update({ grid: { ...s.grid!, levels: Math.round(+e.target.value) } })} /></label>
          </div>}
          <div className="row">
            {s.kind !== 'dca' && <label>Capital used (%)<input type="number" min={1} max={100} value={s.sizePct} onChange={e => update({ sizePct: +e.target.value })} /></label>}
            <label>Stop loss (%)<input type="number" min={0} value={s.stopPct ?? ''} onChange={e => update({ stopPct: num(e.target.value) })} /></label>
            <label>Target (%)<input type="number" min={0} value={s.targetPct ?? ''} onChange={e => update({ targetPct: num(e.target.value) })} /></label>
            {s.kind === 'rules' && <label>Sell after days<input type="number" min={0} value={s.maxHoldDays ?? ''} onChange={e => update({ maxHoldDays: num(e.target.value) })} /></label>}
          </div>
        </section>
        <section className="panel">
          <h2>Check what will run</h2>
          <RuleSummary s={s} />
          {issues.length > 0 ? <ul className="notice">{issues.map(i => <li key={i}>{i}</li>)}</ul> : <>
            <a className="button primary" href="#/app/backtest">Backtest these rules</a>
            <button onClick={save}>Save strategy</button>
            <button onClick={() => download(`${s.name}.json`, JSON.stringify(s, null, 2))}>Export file</button>
          </>}
          <label className="file">Import a strategy file<input type="file" accept=".json" onChange={e => e.target.files?.[0] && importFile(e.target.files[0])} /></label>
          <p role="status">{message}</p>
        </section>
      </div>
      <section className="panel">
        <h2>Start from a template</h2>
        <ul className="list">{TEMPLATES.map(t => { const x = t.build(); return <li key={x.name}><div><b>{x.name}</b><p>{t.about}</p></div><button onClick={() => update(t.build())}>Use</button></li>; })}</ul>
        {store.saved.length > 0 && <><h2>Your saved strategies</h2><ul className="list">{store.saved.map(x => <li key={x.id}><div><b>{x.name}</b><p>{x.symbol}, version {x.version}</p></div><span><button onClick={() => update(structuredClone(x))}>Open</button><button className="quiet" onClick={() => set({ saved: store.saved.filter(y => y.id !== x.id) })}>Delete</button></span></li>)}</ul></>}
      </section>
    </>
  );
}
