import { describe, expect, test } from 'vitest';
import { pinProgress } from './progress';

describe('progress through a pinned section', () => {
  // A 3000px section in a 1000px window scrolls 2000px while pinned.
  test('is 0 before it reaches the top', () => expect(pinProgress(500, 3000, 1000)).toBe(0));
  test('is half way through', () => expect(pinProgress(-1000, 3000, 1000)).toBe(0.5));
  test('stays at 1 after it leaves', () => expect(pinProgress(-9000, 3000, 1000)).toBe(1));
  test('is complete for a section that cannot pin', () => expect(pinProgress(0, 800, 1000)).toBe(1));
});
