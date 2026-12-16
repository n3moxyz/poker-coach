import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playerResolver } from '../packages/backend/src/lib/playerIdentity';

const links = 'user_newA:user_oldA,user_newB:user_oldB';

test('Each migrated sign-in opens its own saved player, fresh sign-ins keep their IDs', () => {
  const resolve = playerResolver(links, true);
  assert.equal(resolve('user_newB'), 'user_oldB');
  assert.equal(resolve('user_newA'), 'user_oldA');
  assert.equal(resolve('user_fresh'), 'user_fresh');
  assert.throws(() => resolve('user_oldA'));
  assert.throws(() => resolve(''));
  assert.throws(() => resolve('email@example.com'));
});

test('Development keeps original player IDs even if links are staged', () => {
  const resolve = playerResolver(links, false);
  assert.equal(resolve('user_oldA'), 'user_oldA');
  assert.equal(resolve('user_newB'), 'user_newB');
});

test('Missing, duplicate, malformed and chained production links fail closed', () => {
  for (const invalid of [
    undefined, '', 'user_a', 'user_a:user_a', 'user_a:user_b:user_c',
    'junk:user_a', 'user_a:junk', links + ',user_newA:user_oldC',
    links + ',user_newC:user_oldB', links + ',user_oldA:user_oldC',
    links + ',user_newC:user_newA',
  ]) assert.throws(() => playerResolver(invalid, true));
});
