import { useState } from 'react';
import { supabase } from '../supabase';
import { deleteAccount, resolve, sendLink, signOut, syncNow, useSync } from '../sync/sync';

const LABEL = { 'signed-out': 'Signed out', syncing: 'Saving…', synced: 'Saved to your account', conflict: 'Waiting for your choice', error: 'Could not sync' };

export function Account() {
  const sync = useSync();
  const [email, setEmail] = useState('');
  const [note, setNote] = useState(() => new URLSearchParams(location.search).get('error_description') ?? '');
  const [busy, setBusy] = useState(false);

  if (!supabase) return <><h1>Account</h1><section className="panel narrow"><p>Accounts are not set up on this copy. Your data stays in this browser.</p></section></>;
  if (!sync.email) return (
    <>
      <h1>Sign in</h1>
      <section className="panel narrow">
        <p>Sign in to save your strategies and paper accounts, and open them on another device. You can keep using TradeMind without it.</p>
        <form className="row" onSubmit={async e => { e.preventDefault(); setBusy(true); setNote(await sendLink(email.trim())); setBusy(false); }}>
          <label>Email<input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
          <button className="primary" disabled={busy}>Email me a sign-in link</button>
        </form>
        <p role="status">{note}</p>
        <p className="empty">There is no password. We store your email and the data you create here. By signing in you agree to the <a href="#/terms">terms</a> and confirm you have read the <a href="#/privacy">privacy page</a>.</p>
      </section>
    </>
  );
  return (
    <>
      <h1>Account</h1>
      {sync.phase === 'conflict' && (
        <section className="notice" role="alert">
          <p>This device and your account have different data. Which one do you want to keep? The other will be replaced.</p>
          <button className="primary" onClick={() => resolve('account')}>Use the account copy</button>
          <button onClick={() => resolve('device')}>Keep this device’s copy</button>
        </section>
      )}
      <section className="panel narrow">
        <p>Signed in as <b>{sync.email}</b></p>
        <p role="status">{LABEL[sync.phase]}{sync.message && `: ${sync.message}`}</p>
        <button onClick={() => syncNow()} disabled={sync.phase === 'syncing'}>Sync now</button>
        <button onClick={() => signOut(false)}>Sign out</button>
        <button onClick={() => signOut(true)}>Sign out and clear this device</button>
        </section>
      <section className="panel narrow">
        <h2>Delete account</h2>
        <p>This permanently removes your account, email address and saved data from our database. Data in this browser stays until you clear it.</p>
        <button className="danger" disabled={sync.phase === 'syncing'} onClick={async () => { if (confirm(`Permanently delete the account ${sync.email} and its saved data? This cannot be undone.`) && await deleteAccount()) setNote('Your account and saved data were deleted.'); }}>Delete my account</button>
      </section>
    </>
  );
}
