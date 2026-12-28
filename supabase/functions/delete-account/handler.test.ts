import { describe, expect, test, vi } from 'vitest';
import { handle } from './handler';

const deps = () => ({
  userIdFor: vi.fn(async (token: string) => token === 'good' ? 'user-1' : null),
  deleteUser: vi.fn(async (_id: string) => null as string | null),
});
const request = (method: string, token?: string, body?: string) =>
  new Request('https://x.test', { method, body, headers: token ? { Authorization: `Bearer ${token}` } : {} });

describe('delete account', () => {
  test('deletes the signed-in user', async () => {
    const d = deps();
    expect((await handle(request('POST', 'good'), d)).status).toBe(200);
    expect(d.deleteUser).toHaveBeenCalledWith('user-1');
  });
  test('ignores any user id sent in the body', async () => {
    const d = deps();
    await handle(request('POST', 'good', '{"userId":"victim"}'), d);
    expect(d.deleteUser).toHaveBeenCalledWith('user-1');
  });
  test.each([undefined, 'forged'])('refuses without a valid sign-in (%s)', async token => {
    const d = deps();
    expect((await handle(request('POST', token), d)).status).toBe(401);
    expect(d.deleteUser).not.toHaveBeenCalled();
  });
  test('only acts on POST', async () => {
    const d = deps();
    expect((await handle(request('GET', 'good'), d)).status).toBe(405);
    expect((await handle(request('OPTIONS'), d)).status).toBe(204);
    expect(d.deleteUser).not.toHaveBeenCalled();
  });
  test('reports a failure instead of claiming success', async () => {
    const d = deps();
    d.deleteUser.mockResolvedValue('database is down');
    expect((await handle(request('POST', 'good'), d)).status).toBe(500);
  });
});
