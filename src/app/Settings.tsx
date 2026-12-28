import { useState } from 'react';
import { parseCsv } from '../engine/data';
import type { Costs, Limits } from '../engine/types';
import { download, getState, resetAll, restore, set, useStore } from '../store';

export function Settings() {
  const s = useStore();
  const [message, setMessage] = useState('');
  const [name, setName] = useState('');
  const cost = (k: keyof Costs, label: string) => <label>{label}<input type="number" min={0} max={5} step={0.01} value={s.costs[k]} onChange={e => set({ costs: { ...s.costs, [k]: Math.min(5, Math.max(0, +e.target.value)) } })} /></label>;
  const limit = (k: keyof Limits, label: string) => <label>{label}<input type="number" min={1} max={100} value={s.limits[k]} onChange={e => set({ limits: { ...s.limits, [k]: Math.min(100, Math.max(1, +e.target.value)) } })} /></label>;
  const prices = async (f: File) => {
    const sym = name.trim().toUpperCase();
    try {
      const bars = parseCsv(await f.text());
      const used = s.deployments.some(d => d.strategy.symbol === sym);
      if (used) throw new Error(`Delete the paper accounts for ${sym} before replacing its prices.`);
      set({ imported: { ...s.imported, [sym]: bars }, tries: {} });
      setMessage(`Imported ${bars.length} days for ${sym}.`);
    } catch (e) { setMessage((e as Error).message); }
  };
  return (
    <>
      <h1>Settings</h1>
      <p role="status" className={message ? 'notice' : ''}>{message}</p>
      <section className="panel"><h2>Virtual money and costs</h2><div className="row">
        <label>Starting cash for new runs (₹)<input type="number" min={1000} step={1000} value={s.cash} onChange={e => set({ cash: Math.max(1000, +e.target.value) })} /></label>
        {cost('brokeragePct', 'Brokerage (%)')}{cost('taxPct', 'Taxes and charges (%)')}{cost('slippagePct', 'Slippage (%)')}
      </div><p>Check these against your own broker's charges.</p></section>
      <section className="panel"><h2>Risk limits</h2><div className="row">{limit('maxPositionPct', 'Largest position (%)')}{limit('dailyLossPct', 'Pause after a daily loss of (%)')}{limit('maxDrawdownPct', 'Pause after a total fall of (%)')}</div></section>
      <section className="panel"><h2>Use your own prices</h2>
        <p>A CSV file with date, open, high, low, close and volume columns. Make sure you have the right to use the data.</p>
        <div className="row"><label>Symbol name<input value={name} onChange={e => setName(e.target.value)} placeholder="MYSTOCK" /></label>
          <label className="file">Price file<input type="file" accept=".csv" disabled={!name.trim()} onChange={e => e.target.files?.[0] && prices(e.target.files[0])} /></label></div>
      </section>
      <section className="panel"><h2>Your data</h2>
        <p>Data is stored in this browser. If you <a href="#/app/account">sign in</a>, it is also saved to your account.</p>
        <button onClick={() => download('trademind-backup.json', JSON.stringify(getState()))}>Download backup</button>
        <label className="file">Restore a backup<input type="file" accept=".json" onChange={async e => { try { restore(await e.target.files![0].text()); setMessage('Backup restored.'); } catch (x) { setMessage((x as Error).message); } }} /></label>
        <button className="danger" onClick={() => { if (confirm('Delete every strategy, paper account and setting? If you are signed in, your account copy is cleared too. This cannot be undone.')) { resetAll(); setMessage('All data deleted.'); } }}>Delete all data</button>
      </section>
    </>
  );
}
