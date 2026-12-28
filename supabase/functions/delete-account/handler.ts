export interface Deps {
  userIdFor(token: string): Promise<string | null>;
  deleteUser(id: string): Promise<string | null>;
}

const CORS = {
  'Access-Control-Allow-Origin': '*', // Safe: the caller must still present their own sign-in token.
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

/** Deletes the account that owns the token, and no other. */
export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' });
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '');
  const id = token ? await deps.userIdFor(token) : null;
  if (!id) return reply(401, { error: 'Sign in again, then retry.' });
  const failure = await deps.deleteUser(id);
  if (failure) { console.error('delete-account failed:', failure); return reply(500, { error: 'The account could not be deleted. Try again later.' }); }
  return reply(200, { deleted: true });
}
