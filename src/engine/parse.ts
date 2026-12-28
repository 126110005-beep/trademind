import { SYMBOLS } from './data';
import { blankStrategy, type Condition, type Op, type Operand, type Strategy } from './types';

function operand(t: string): Operand | null {
  let m;
  if ((m = t.match(/(\d+)[- ]?day (exponential |ema )?(?:moving )?(?:average|sma|ma|ema)\b/))) return { type: m[2] || / ema/.test(m[0]) ? 'ema' : 'sma', period: +m[1] };
  if (/\brsi\b/.test(t)) return { type: 'rsi', period: 14 };
  if (/\bprice\b/.test(t)) return { type: 'price' };
  return null;
}

function conditions(t: string): Condition[] {
  return t.split(/\band\b/).flatMap(part => {
    const m = part.match(/(crosses above|crosses over|crosses below|crosses under|is above|goes above|rises above|above|over|is below|goes below|falls below|drops below|below|under)/);
    if (!m) return [];
    const op: Op = /cross.*(above|over)/.test(m[1]) ? 'crossesAbove' : /cross/.test(m[1]) ? 'crossesBelow' : /above|over/.test(m[1]) ? 'above' : 'below';
    const before = part.slice(0, m.index), after = part.slice(m.index! + m[1].length);
    const left = operand(before) ?? { type: 'price' as const };
    const value = after.match(/^\s*(?:the\s+)?₹?\s*(\d+(?:\.\d+)?)(?![\d-]|\.\d| ?day)/);
    const bare = after.match(/^\s*(?:the\s+)?(\d+)[- ]?day\b/);
    const right: Operand | null = value ? { type: 'value', value: +value[1] } : operand(after) ?? (bare && left.period ? { type: left.type, period: +bare[1] } : null);
    return right ? [{ left, op, right }] : [];
  });
}

export function parseStrategy(input: string): { strategy: Strategy | null; questions: string[] } {
  const t = input.toLowerCase().replace(/,(?=\d{3})/g, '');
  if (/which (stock|coin|share)|what should i buy|will .*go (up|down)|recommend|stock tip|multibagger/.test(t))
    return { strategy: null, questions: ["I can't recommend what to buy. Describe a rule you want to test, and name the symbol."] };

  const symbol = Object.keys(SYMBOLS).find(k => new RegExp(`\\b${k.toLowerCase()}\\b`).test(t)) ?? (/\b(bitcoin|btc)\b/.test(t) ? 'BTCINR' : /\b(ethereum|ether|eth)\b/.test(t) ? 'ETHINR' : '');
  const s = blankStrategy(symbol);
  const questions: string[] = [];
  if (!symbol) questions.push(`Which symbol? Choose one of: ${Object.keys(SYMBOLS).join(', ')}.`);

  let m;
  if ((m = t.match(/(\d+(?:\.\d+)?)\s*% (?:trailing )?stop|stop[- ]?loss (?:of |at )?(\d+(?:\.\d+)?)\s*%/))) s.stopPct = +(m[1] ?? m[2]);
  if ((m = t.match(/(\d+(?:\.\d+)?)\s*% (?:profit )?target|target (?:of |at )?(\d+(?:\.\d+)?)\s*%/))) s.targetPct = +(m[1] ?? m[2]);
  if ((m = t.match(/(?:after|hold for) (\d+) days/))) s.maxHoldDays = +m[1];
  const size = t.match(/(\d+(?:\.\d+)?)\s*% of (?:my |the )?(?:capital|money|cash|portfolio)/);
  if (size) s.sizePct = +size[1];

  const every = t.match(/every (\d+ days|day|week|month)/);
  const grid = t.match(/grid.*?(?:between|from) ₹?(\d+(?:\.\d+)?) (?:and|to) ₹?(\d+(?:\.\d+)?)/);
  if (grid) {
    s.kind = 'grid';
    s.grid = { lower: +grid[1], upper: +grid[2], levels: +(t.match(/(\d+) (?:levels|steps)/)?.[1] ?? 0) };
    if (!s.grid.levels) questions.push('How many grid levels?');
    if (s.grid.upper <= s.grid.lower) questions.push('The upper grid price must be higher than the lower one.');
    if (!size) questions.push('What share of capital should the whole grid use?');
  } else if (every) {
    s.kind = 'dca';
    const amount = t.match(/(?:invest|buy)\s+(?:₹|rs\.?\s*|inr )?(\d+)/);
    const days = every[1] === 'day' ? 1 : every[1] === 'week' ? 5 : every[1] === 'month' ? 21 : parseInt(every[1]);
    s.dca = { everyDays: days, amount: amount ? +amount[1] : 0 };
    if (!amount) questions.push('How much should each scheduled buy be, in rupees?');
  } else {
    const [buy, ...rest] = t.split(/\b(?:sell|exit)\b/);
    const sellText = rest.join(' ');
    s.entry = conditions(buy);
    if (/revers|opposite/.test(sellText)) {
      const flip: Record<Op, Op> = { above: 'below', below: 'above', crossesAbove: 'crossesBelow', crossesBelow: 'crossesAbove' };
      s.exit = s.entry.map(c => ({ ...c, op: flip[c.op] }));
    } else s.exit = conditions(sellText);
    if (!s.entry.length) questions.push('When should it buy? For example: "when RSI is below 30".');
    if (!s.exit.length && !s.stopPct && !s.maxHoldDays) questions.push('When should it exit? Add a sell rule or a stop loss.');
    if (!size) questions.push('What share of capital should each buy use? For example: "20% of capital".');
  }
  if (s.sizePct <= 0 || s.sizePct > 100) questions.push('Capital share must be between 1% and 100%.');
  s.name = `${symbol || 'New'} ${s.kind === 'grid' ? 'grid' : s.kind === 'dca' ? 'scheduled buys' : 'strategy'}`;
  return { strategy: s, questions };
}
