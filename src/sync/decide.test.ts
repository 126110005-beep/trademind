import { describe, expect, test } from 'vitest';
import { decide, type Situation } from './decide';

const base: Situation = { userId: 'me', remote: 't1', lastUser: 'me', lastSynced: 't1', dirty: false, localEmpty: false };
const run = (p: Partial<Situation>) => decide({ ...base, ...p });

describe('what to do with this device and the account copy', () => {
  test('nothing changed anywhere', () => expect(run({})).toBe('none'));
  test('only this device changed', () => expect(run({ dirty: true })).toBe('push'));
  test('only the account changed', () => expect(run({ remote: 't2' })).toBe('pull'));
  test('both changed, so ask', () => expect(run({ remote: 't2', dirty: true })).toBe('conflict'));
  test('first sign-in with no account copy uploads', () => expect(run({ remote: null, lastUser: null, lastSynced: null, dirty: true })).toBe('push'));
  test('a new device with nothing on it downloads', () => expect(run({ lastUser: null, lastSynced: null, localEmpty: true })).toBe('pull'));
  test('unsynced work meeting an existing account copy asks', () => expect(run({ lastUser: null, lastSynced: null, dirty: true })).toBe('conflict'));
  test('clearing data on this device is uploaded, not undone', () => expect(run({ dirty: true, localEmpty: true })).toBe('push'));
  test('another person’s data is never uploaded without asking', () => expect(run({ remote: null, lastUser: 'someone', dirty: true })).toBe('conflict'));
  test('a deleted account copy is restored from the same user’s device', () => expect(run({ remote: null })).toBe('push'));
});
