import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';

test('Only a signed PokerCoach session selects a migrated player', async t => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'fixture', alg: 'RS256', use: 'sig' };
  t.mock.method(globalThis, 'fetch', async () => Response.json({ keys: [jwk] }));

  // This test runs in its own process. Never request keys or tokens from Clerk.
  process.env.CLERK_SECRET_KEY = 'sk_live_' + 'fixture';
  process.env.CLERK_PLAYER_LINKS = 'user_newA:user_oldA,user_newB:user_oldB';
  const { requireAuth, optionalAuth } = await import('../packages/backend/src/middleware/auth');
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  function token(overrides = {}) {
    const header = encode({ alg: 'RS256', typ: 'JWT', kid: 'fixture' });
    const body = encode({
      iss: 'https://clerk.pokercoach.cc', sub: 'user_newA', sid: 'sess_fixture',
      azp: 'https://pokercoach.cc', nbf: now - 5, iat: now, exp: now + 120, ...overrides,
    });
    const data = header + '.' + body;
    return data + '.' + sign('RSA-SHA256', Buffer.from(data), privateKey).toString('base64url');
  }

  async function authenticate(jwt: string, middleware = requireAuth) {
    const req = { headers: { authorization: 'Bearer ' + jwt }, body: { userId: 'user_oldB' } };
    let status = 0;
    const res = { status(n: number) { status = n; return this; }, json() {} };
    await middleware(req as any, res as any, () => { status = 200; });
    return [status, (req as any).auth?.userId];
  }

  assert.deepEqual(await authenticate(token()), [200, 'user_oldA']);
  assert.deepEqual(await authenticate(token({ sub: 'user_newB' }), optionalAuth), [200, 'user_oldB']);
  assert.deepEqual(await authenticate(token({ sub: 'user_fresh' })), [200, 'user_fresh']);
  for (const invalid of [
    token({ azp: 'https://other.example' }), token({ azp: undefined }), token({ sid: '' }),
    token({ iss: 'https://other.example' }), token({ sub: 'user_oldA' }),
    token({ exp: now - 60 }), token().slice(0, -8),
  ]) {
    assert.deepEqual(await authenticate(invalid), [401, undefined]);
    assert.deepEqual(await authenticate(invalid, optionalAuth), [200, undefined]);
  }
});
