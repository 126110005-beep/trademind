export interface Bar { date: string; open: number; high: number; low: number; close: number; volume: number }
export type OperandType = 'price' | 'sma' | 'ema' | 'rsi' | 'volume' | 'avgVolume' | 'value';
export interface Operand { type: OperandType; period?: number; value?: number }
export type Op = 'above' | 'below' | 'crossesAbove' | 'crossesBelow';
export interface Condition { left: Operand; op: Op; right: Operand }
export type Kind = 'rules' | 'dca' | 'grid' | 'manual';
export interface Strategy {
  id: string; name: string; symbol: string; kind: Kind; version: number;
  entry: Condition[]; exit: Condition[]; entryMode: 'all' | 'any'; exitMode: 'all' | 'any';
  sizePct: number; stopPct?: number; targetPct?: number; maxHoldDays?: number;
  dca?: { everyDays: number; amount: number };
  grid?: { lower: number; upper: number; levels: number };
}
export interface Costs { brokeragePct: number; taxPct: number; slippagePct: number }
export interface Limits { maxPositionPct: number; dailyLossPct: number; maxDrawdownPct: number }
export interface Order { side: 'buy' | 'sell'; reason: string; detail: string; amount?: number; qty?: number; lots?: number; notBefore?: string }
export interface LogEvent { date: string; kind: 'buy' | 'sell' | 'pause' | 'skip'; price: number; qty: number; reason: string; detail: string; version: number }
export interface Trade { entryDate: string; exitDate: string; entryPrice: number; exitPrice: number; qty: number; pnl: number; reason: string }
export interface Account {
  startCash: number; cash: number; qty: number; basis: number; entryIndex: number; entryDate: string;
  cursor: number; peak: number; lastEquity: number; paused: string; pending: Order | null;
  gridLevel: number | null; lots: number;
  log: LogEvent[]; trades: Trade[]; equity: { date: string; value: number }[];
}
export const NO_COSTS: Costs = { brokeragePct: 0, taxPct: 0, slippagePct: 0 };
export const DEFAULT_COSTS: Costs = { brokeragePct: 0.03, taxPct: 0.12, slippagePct: 0.05 };
export const DEFAULT_LIMITS: Limits = { maxPositionPct: 100, dailyLossPct: 8, maxDrawdownPct: 25 };
export const blankStrategy = (symbol: string): Strategy => ({
  id: Math.random().toString(36).slice(2, 9), name: 'New strategy', symbol, kind: 'rules', version: 1,
  entry: [], exit: [], entryMode: 'all', exitMode: 'any', sizePct: 20,
});
