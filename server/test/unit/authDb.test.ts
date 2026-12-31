import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { AuthDb, hashToken } from '../../src/auth/authDb.js';
import { hashOtpCode } from '../../src/auth/authCrypto.js';

test('AuthDb decouples GitHub from super_admin, verifies email OTPs, enforces lockout & deletes accounts', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-auth-'));
  const db = new AuthDb(path.join(tmpDir, 'gateloom.db'));

  // GitHub OAuth users are always standard users (never auto-promoted to super_admin)
  const ghUser = db.upsertGitHubUser({ id: '101', login: 'RavinLabs', avatarUrl: 'https://example.com/a.png' });
  const member = db.upsertGitHubUser({ id: '202', login: 'alice', avatarUrl: 'https://example.com/b.png' });
  assert.equal(ghUser.role, 'user');
  assert.equal(member.role, 'user');

  // Independent Super Admin created via email + scrypt + TOTP flow
  const admin = db.upsertEmailUser('owner@example.com', 'super_admin');
  assert.equal(admin.role, 'super_admin');
  assert.ok(admin.id.startsWith('admin:'));

  // Email OTP: valid consume (one-time)
  db.saveEmailOtp('bob@example.com', hashOtpCode('bob@example.com', '123456'));
  assert.equal(db.verifyAndConsumeEmailOtp('bob@example.com', hashOtpCode('bob@example.com', '000000')).reason, 'mismatch');
  assert.equal(db.verifyAndConsumeEmailOtp('bob@example.com', hashOtpCode('bob@example.com', '123456')).ok, true);
  assert.equal(db.verifyAndConsumeEmailOtp('bob@example.com', hashOtpCode('bob@example.com', '123456')).reason, 'missing');

  // Email OTP: lockout after 5 wrong attempts
  db.saveEmailOtp('carol@example.com', hashOtpCode('carol@example.com', '654321'));
  for (let i = 0; i < 4; i++) {
    assert.equal(db.verifyAndConsumeEmailOtp('carol@example.com', hashOtpCode('carol@example.com', '111111')).reason, 'mismatch');
  }
  assert.equal(db.verifyAndConsumeEmailOtp('carol@example.com', hashOtpCode('carol@example.com', '111111')).reason, 'too_many_attempts');

  const webSess = db.createSession(member.id, 'web');
  assert.notEqual(hashToken(webSess.rawToken), webSess.rawToken);
  assert.equal(db.verifySession(webSess.rawToken)?.login, 'alice');

  const code = db.createHandoffCode(webSess.rawToken, member);
  assert.equal(db.consumeHandoffCode(code)?.user.id, '202');
  assert.equal(db.consumeHandoffCode(code), null); // one-time only

  db.logEvent('login', member.id, 'req-1');
  const overview = db.adminOverview();
  assert.equal(overview.totalUsers, 3);
  assert.equal(overview.activeSessions, 1);
  assert.equal(overview.recentEvents[0]?.action, 'login');

  db.revokeSession(webSess.rawToken);
  assert.equal(db.verifySession(webSess.rawToken), null);

  // Suspend blocks session verification and revokes active sessions
  const sess2 = db.createSession(member.id, 'electron');
  assert.equal(db.verifySession(sess2.rawToken)?.login, 'alice');
  // Multi-device logout revokes all active sessions for that user
  const sess3 = db.createSession(member.id, 'web');
  assert.equal(db.countActiveSessions(member.id), 2);
  assert.equal(db.revokeAllSessions(member.id), 2);
  assert.equal(db.countActiveSessions(member.id), 0);
  assert.equal(db.verifySession(sess3.rawToken), null);
  const sess4 = db.createSession(member.id, 'electron');
  assert.equal(db.verifySession(sess4.rawToken)?.login, 'alice');
  assert.equal(db.setSuspended(member.id, true), true);
  assert.equal(db.verifySession(sess4.rawToken), null);
  assert.equal(db.adminOverview().suspendedUsers, 1);
  assert.equal(db.setSuspended(member.id, false), true);
  assert.equal(db.setPlan(member.id, 'pro'), true);

  db.deleteAccount(member.id);
  assert.equal(db.adminOverview().totalUsers, 2);
});
