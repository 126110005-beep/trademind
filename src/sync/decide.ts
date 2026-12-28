export interface Situation {
  userId: string;
  remote: string | null;      // version stamp of the account copy, if there is one
  lastUser: string | null;    // whose data this device last synced
  lastSynced: string | null;  // version stamp at that sync
  dirty: boolean;             // changed on this device since then
  localEmpty: boolean;
}
export type Action = 'push' | 'pull' | 'conflict' | 'none';

export function decide(s: Situation): Action {
  const same = s.lastUser === s.userId;
  if (s.lastUser && !same && !s.localEmpty) return 'conflict';
  if (s.remote === null) return 'push';
  if (same && s.lastSynced === s.remote) return s.dirty ? 'push' : 'none';
  if (s.localEmpty || (same && !s.dirty)) return 'pull';
  return 'conflict';
}
