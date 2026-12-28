import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

// A stand-in for the one table and the auth calls, since a real sign-in needs an emailed link.
const db = vi.hoisted(() => ({ row: null as null | { data: any; updated_at: string }, version: 0, auth: null as any, deleteError: null as null | { message: string }, invoked: [] as string[] }));
vi.mock('../supabase', () => {
  const table = () => {
    let write: any, expected: string | undefined, insert = false;
    const q: any = {
      select: () => (write ? Promise.resolve(commit()) : q),
      eq: (column: string, value: string) => { if (column === 'updated_at') expected = value; return q; },
      maybeSingle: async () => ({ data: structuredClone(db.row), error: null }),
      insert: (v: any) => { write = v; insert = true; return q; },
      update: (v: any) => { write = v; return q; },
    };
    const commit = () => {
      if (insert ? db.row : db.row?.updated_at !== expected) return { data: [], error: null };
      db.row = { data: structuredClone(write.data), updated_at: `v${++db.version}` };
      return { data: [{ updated_at: db.row.updated_at }], error: null };
    };
    return q;
  };
  return { supabase: { from: table, functions: { invoke: async (name: string) => { db.invoked.push(name); return { error: db.deleteError }; } }, auth: { onAuthStateChange: (f: any) => { db.auth = f; }, signOut: async () => ({}) } } };
});

const memory = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v) });
vi.stubGlobal('window', globalThis);
vi.stubGlobal('confirm', () => true);
vi.stubGlobal('addEventListener', () => {});

let sync: typeof import('./sync'), store: typeof import('../store');
beforeAll(async () => {
  store = await import('../store'); sync = await import('./sync');
  sync.startSync();
});
const signIn = async (id: string) => { db.auth('SIGNED_IN', { user: { id, email: `${id}@example.test` } }); await sync.syncNow(); };
const alert = (id: string) => ({ id, symbol: 'TCS', op: 'above' as const, value: 1 });
const ids = () => store.getState().alerts.map(a => a.id);

describe('syncing', () => {
  beforeEach(async () => { await sync.signOut(true); db.row = null; });

  test('first sign-in uploads what is on the device', async () => {
    store.set({ alerts: [alert('mine')] });
    await signIn('a');
    expect(db.row!.data.alerts).toHaveLength(1);
  });
  test('an empty device downloads the account copy', async () => {
    db.row = { data: { ...store.getState(), alerts: [alert('cloud')] }, updated_at: 'v0' };
    await signIn('a');
    expect(ids()).toEqual(['cloud']);
  });
  test('changes on both sides wait for a choice and overwrite nothing', async () => {
    store.set({ alerts: [alert('first')] });
    await signIn('a');
    store.set({ alerts: [alert('device')] });
    db.row = { data: { ...db.row!.data, alerts: [alert('other-device')] }, updated_at: 'v99' };
    await sync.syncNow();
    expect(db.row.data.alerts[0].id).toBe('other-device');
    expect(ids()).toEqual(['device']);
    await sync.resolve('account');
    expect(ids()).toEqual(['other-device']);
  });
  test('another user signing in on this browser does not receive the data without a choice', async () => {
    store.set({ alerts: [alert('private')] });
    await signIn('a');
    await sync.signOut(false);
    db.row = null;
    await signIn('b');
    expect(db.row).toBeNull();
    await sync.resolve('account');
    expect(ids()).toEqual([]);
    expect(db.row!.data.alerts).toEqual([]);
  });
});

describe('deleting the account', () => {
  beforeEach(async () => { await sync.signOut(true); db.row = null; db.invoked = []; db.deleteError = null; });

  test('calls the server, keeps the data on this device and signs out', async () => {
    store.set({ alerts: [alert('kept')] });
    await signIn('a');
    expect(await sync.deleteAccount()).toBe(true);
    expect(db.invoked).toEqual(['delete-account']);
    expect(ids()).toEqual(['kept']);
    expect(JSON.parse(memory.get('trademind.sync')!)).toMatchObject({ lastUser: null, lastSynced: null });
  });
  test('stays signed in when the server fails', async () => {
    await signIn('a');
    db.deleteError = { message: 'no' };
    expect(await sync.deleteAccount()).toBe(false);
    expect(JSON.parse(memory.get('trademind.sync')!).lastUser).toBe('a');
  });
});
