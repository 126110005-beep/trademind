import { useSyncExternalStore } from 'react';
import * as store from '../store';
import { getState, resetAll, restore, subscribe } from '../store';
import { supabase } from '../supabase';
import { decide } from './decide';

export interface SyncStatus { phase: 'signed-out' | 'syncing' | 'synced' | 'conflict' | 'error'; email: string; message: string }
interface Meta { lastUser: string | null; lastSynced: string | null; dirty: boolean }
interface Row { data: unknown; updated_at: string }

const KEY = 'trademind.sync';
const readMeta = (): Meta => {
  try { return { lastUser: null, lastSynced: null, dirty: false, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; }
  catch { return { lastUser: null, lastSynced: null, dirty: false }; }
};
let meta = readMeta();
const saveMeta = (patch: Partial<Meta>) => { meta = { ...meta, ...patch }; try { localStorage.setItem(KEY, JSON.stringify(meta)); } catch { /* storage full: the store already warns */ } };

let status: SyncStatus = { phase: 'signed-out', email: '', message: '' };
const listeners = new Set<() => void>();
const show = (patch: Partial<SyncStatus>) => { status = { ...status, ...patch }; listeners.forEach(f => f()); };
export const useSync = () => useSyncExternalStore(f => (listeners.add(f), () => void listeners.delete(f)), () => status);

let userId = '';
let applying = false;
let running: Promise<void> | null = null;
let timer = 0;
let conflictRow: Row | null = null;

const isEmpty = () => { const s = getState(); return !s.saved.length && !s.deployments.length && !s.alerts.length && !Object.keys(s.imported).length; };
function apply(change: () => void) { applying = true; try { change(); } finally { applying = false; } }

async function fetchRow(): Promise<Row | null> {
  const { data, error } = await supabase!.from('user_state').select('data, updated_at').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data;
}

/** Upload only if the account copy is still the version we last saw. */
async function push(remote: string | null) {
  const id = userId, snapshot = getState();
  saveMeta({ dirty: false });
  const table = supabase!.from('user_state');
  const request = remote
    ? table.update({ data: snapshot }).eq('user_id', id).eq('updated_at', remote).select('updated_at')
    : table.insert({ user_id: id, data: snapshot }).select('updated_at');
  const { data, error } = await request;
  if (error || !data?.length) {
    saveMeta({ dirty: true });
    throw error ?? new Error('Your account copy changed while saving. Choose Sync now.');
  }
  if (id === userId) saveMeta({ lastUser: id, lastSynced: data[0].updated_at });
}

async function run() {
  if (!userId) return;
  show({ phase: 'syncing', message: '' });
  try {
    const id = userId, row = await fetchRow();
    if (id !== userId) return;
    const action = decide({ userId: id, remote: row?.updated_at ?? null, lastUser: meta.lastUser, lastSynced: meta.lastSynced, dirty: meta.dirty, localEmpty: isEmpty() });
    if (action === 'conflict') { conflictRow = row; show({ phase: 'conflict' }); return; }
    if (action === 'push') await push(row?.updated_at ?? null);
    if (action === 'pull' && row) apply(() => restore(JSON.stringify(row.data)));
    if (action === 'pull' || action === 'none') saveMeta({ lastUser: id, lastSynced: row?.updated_at ?? null, dirty: false });
    show({ phase: 'synced' });
  } catch (e) {
    show({ phase: 'error', message: (e as { message?: string }).message ?? 'Sync failed.' });
  }
}

/** One sync at a time; a request made during a sync runs after it. */
export function syncNow(): Promise<void> {
  const next = (running ?? Promise.resolve()).then(run);
  running = next;
  return next;
}

export async function resolve(keep: 'account' | 'device') {
  if (status.phase !== 'conflict') return;
  const row = conflictRow;
  try {
    if (keep === 'account') {
      apply(() => row ? restore(JSON.stringify(row.data)) : resetAll());
      saveMeta({ lastUser: userId, lastSynced: row?.updated_at ?? null, dirty: false });
      if (!row) await push(null);
    } else await push(row?.updated_at ?? null);
    conflictRow = null;
    show({ phase: 'synced', message: '' });
  } catch (e) {
    show({ phase: 'error', message: (e as { message?: string }).message ?? 'Sync failed.' });
  }
}

export async function sendLink(email: string): Promise<string> {
  const { error } = await supabase!.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
  if (!error) return `Check ${email} for a sign-in link. Open it in this same browser.`;
  if (/not authorized/i.test(error.message)) return 'This address cannot receive sign-in emails yet. The site owner needs to set up email sending.';
  if (/rate limit|seconds/i.test(error.message)) return 'Too many sign-in emails were requested. Wait a while and try again.';
  return error.message;
}

export async function signOut(clearDevice: boolean) {
  if (meta.dirty && status.phase !== 'conflict') await syncNow();
  if (clearDevice && meta.dirty && !confirm('Recent changes have not reached your account. Clear this device anyway?')) return;
  await supabase!.auth.signOut({ scope: 'local' });
  userId = '';
  if (clearDevice) { apply(resetAll); saveMeta({ lastUser: null, lastSynced: null, dirty: false }); }
  show({ phase: 'signed-out', email: '', message: '' });
}

/** Removes the account and its saved data. Data on this device stays. */
export async function deleteAccount(): Promise<boolean> {
  clearTimeout(timer);
  await running; // Let an upload in progress finish first.
  const { error } = await supabase!.functions.invoke('delete-account');
  if (error) { show({ phase: 'error', message: 'The account could not be deleted. Try again, or contact us.' }); return false; }
  await supabase!.auth.signOut({ scope: 'local' });
  userId = '';
  saveMeta({ lastUser: null, lastSynced: null, dirty: true });
  show({ phase: 'signed-out', email: '', message: '' });
  return true;
}

export function startSync() {
  subscribe(() => {
    if (applying || store.deriving) return;
    saveMeta({ dirty: true });
    if (!userId || status.phase === 'conflict') return;
    clearTimeout(timer);
    timer = window.setTimeout(syncNow, 2000);
  });
  if (!supabase) return;
  supabase.auth.onAuthStateChange((_event, session) => {
    const id = session?.user.id ?? '';
    if (id === userId) return;
    userId = id;
    show({ email: session?.user.email ?? '', phase: id ? 'syncing' : 'signed-out', message: '' });
    // Supabase advises against calling it again from inside this callback.
    if (id) setTimeout(syncNow, 0);
  });
  addEventListener('focus', () => { if (userId && status.phase !== 'conflict') void syncNow(); });
}
