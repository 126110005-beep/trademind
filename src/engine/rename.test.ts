import { describe, expect, test } from 'vitest';
import { generateBars, SYMBOLS } from './data';
import { renameOldSymbols } from './rename';

describe('sample symbols', () => {
  test('no invented one is a real company or coin name', () => {
    const shown = Object.entries(SYMBOLS).filter(([, v]) => !v.live).map(([k, v]) => `${k} ${v.name}`).join(' ');
    expect(shown).not.toMatch(/nifty|reliance|tata|tcs|infy|infosys|hdfc|bitcoin|btc|ether|\beth\b/i);
  });
  test('prices are unchanged, so existing paper accounts still add up', () => {
    expect(generateBars('ORBIX', 750).find(b => b.date === '2026-11-23')!.close).toBeCloseTo(263.09, 1);
    // The close this series showed on this date before the rename.
    expect(generateBars('PLIVEX', 750).find(b => b.date === '2026-11-23')!.close).toBeCloseTo(814.24, 1);
  });
});

describe('saved data from before the rename', () => {
  const old = () => ({
    imported: {},
    saved: [{ symbol: 'NIFTYBEES', name: 'NIFTYBEES strategy' }],
    deployments: [{ id: '1', strategy: { symbol: 'BTC', name: 'BTC by hand' } }],
    alerts: [{ symbol: 'TCS' }],
    tries: { 'INFY|{"symbol":"INFY"}': 1 },
  });
  test('is moved to the new names', () => {
    const s: any = renameOldSymbols(old());
    expect(s.saved[0]).toEqual({ symbol: 'ORBIX', name: 'ORBIX strategy' });
    expect(s.deployments[0].strategy).toEqual({ symbol: 'BYTRA', name: 'BYTRA by hand' });
    expect(s.alerts[0].symbol).toBe('KOVIQ');
    expect(Object.keys(s.tries)[0]).toBe('ZUNARA|{"symbol":"ZUNARA"}');
  });
  test('leaves a symbol the user imported under an old name', () => {
    const s: any = renameOldSymbols({ ...old(), imported: { TCS: [] } });
    expect(s.alerts[0].symbol).toBe('TCS');
  });
});
