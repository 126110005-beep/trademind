const NEW: Record<string, string> = { NIFTYBEES: 'ORBIX', RELIANCE: 'VELTARA', TCS: 'KOVIQ', INFY: 'ZUNARA', HDFCBANK: 'PLIVEX', BTC: 'BYTRA', ETH: 'ZEPHI' };

/** Move data saved under the old sample names to the invented ones, keeping anything the user imported. */
export function renameOldSymbols<T extends { imported?: Record<string, unknown> }>(state: T): T {
  const olds = Object.keys(NEW).filter(k => !state.imported?.[k]);
  const pattern = new RegExp(`\\b(${olds.join('|')})\\b`, 'g');
  const swap = (text: string) => olds.length ? text.replace(pattern, k => NEW[k]) : text;
  const { imported, ...rest } = state;
  return { ...JSON.parse(swap(JSON.stringify(rest))), imported };
}
