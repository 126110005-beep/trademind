import { createClient } from 'npm:@supabase/supabase-js@2';
import { handle } from './handler.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

Deno.serve((req: Request) => handle(req, {
  userIdFor: async token => (await admin.auth.getUser(token)).data.user?.id ?? null,
  // Removing the user also removes their saved data, through the foreign key.
  deleteUser: async id => (await admin.auth.admin.deleteUser(id)).error?.message ?? null,
}));
