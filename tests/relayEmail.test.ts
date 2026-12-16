import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needsBackupEmail } from '../packages/frontend/src/lib/relayEmail';

const email = (emailAddress: string, status = 'verified') => ({ emailAddress, verification: { status } });
const apple = email('private@privaterelay.appleid.com');
const other = email('player@example.org');

test('Only relay users need the Apple recovery prompt', () => {
  assert.equal(needsBackupEmail([]), false);
  assert.equal(needsBackupEmail([other]), false);
  assert.equal(needsBackupEmail([apple]), true);
  assert.equal(needsBackupEmail([apple, email('other@PrivateRelay.AppleID.com')]), true);
});

test('Only a verified non-relay backup clears the prompt, regardless of primary address', () => {
  assert.equal(needsBackupEmail([apple, { ...other, verification: null }]), true);
  assert.equal(needsBackupEmail([apple, email('other@example.org', 'unverified')]), true);
  assert.equal(needsBackupEmail([apple, email('other+clerk_test@example.org')]), true);
  assert.equal(needsBackupEmail([apple, other]), false);
  assert.equal(needsBackupEmail([other, apple]), false);
});
