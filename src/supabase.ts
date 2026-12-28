import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

/** Null when the environment is not set up, so the app still runs on browser storage alone. */
// PKCE returns the sign-in code in the query string, which leaves the hash free for page routing.
export const supabase = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null;
