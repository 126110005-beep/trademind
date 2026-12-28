export function pinProgress(top: number, height: number, viewport: number): number {
  const travel = height - viewport;
  return travel <= 0 ? 1 : Math.min(1, Math.max(0, -top / travel));
}
