import { blankStrategy, type Strategy } from './engine/types';

const make = (p: Partial<Strategy> & { name: string; symbol: string }): Strategy => ({ ...blankStrategy(p.symbol), ...p });
export const TEMPLATES: { about: string; build: () => Strategy }[] = [
  { about: 'Buys when the short average rises above the long one, and sells when it drops back.', build: () => make({ name: 'Trend follower', symbol: 'NIFTYBEES', entry: [{ left: { type: 'sma', period: 20 }, op: 'crossesAbove', right: { type: 'sma', period: 50 } }], exit: [{ left: { type: 'sma', period: 20 }, op: 'crossesBelow', right: { type: 'sma', period: 50 } }], stopPct: 8 }) },
  { about: 'Buys after a sharp fall (low RSI) and sells after a recovery.', build: () => make({ name: 'Dip buyer', symbol: 'INFY', entry: [{ left: { type: 'rsi', period: 14 }, op: 'below', right: { type: 'value', value: 35 } }], exit: [{ left: { type: 'rsi', period: 14 }, op: 'above', right: { type: 'value', value: 60 } }], stopPct: 7 }) },
  { about: 'Buys a move above the 50-day average on heavy volume.', build: () => make({ name: 'Volume breakout', symbol: 'RELIANCE', entry: [{ left: { type: 'price' }, op: 'crossesAbove', right: { type: 'ema', period: 50 } }, { left: { type: 'volume' }, op: 'above', right: { type: 'avgVolume', period: 20 } }], exit: [{ left: { type: 'price' }, op: 'crossesBelow', right: { type: 'ema', period: 50 } }], stopPct: 6, targetPct: 18 }) },
  { about: 'Invests a fixed amount every week, whatever the price.', build: () => make({ name: 'Weekly investor', symbol: 'NIFTYBEES', kind: 'dca', dca: { everyDays: 5, amount: 2000 } }) },
  { about: 'Buys in steps as price falls through a range and sells as it rises.', build: () => make({ name: 'Range grid', symbol: 'HDFCBANK', kind: 'grid', sizePct: 60, grid: { lower: 650, upper: 1000, levels: 8 } }) },
];
