import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { AuthDb, hashToken } from '../../src/authDb.js';

test('AuthDb hashes session tokens, enforces super_admin role, logs audit events & deletes accounts', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-auth-'));
  const prevAdmins = process.env.GATELOOM_ADMIN_GITHUB_LOGINS;
  process.env.GATELOOM_ADMIN_GITHUB_LOGINS = 'ravinlabs';
  try {
    const db = new AuthDb(path.join(tmpDir, 'gateloom.db'));
    const admin = db.upsertGitHubUser({ id: '101', login: 'RavinLabs', avatarUrl: 'https://example.com/a.png' });
    const member = db.upsertGitHubUser({ id: '202', login: 'alice', avatarUrl: 'https://example.com/b.png' });
    assert.equal(admin.role, 'super_admin');
    assert.equal(member.role, 'user');

    const webSess = db.createSession(member.id, 'web');
    assert.notEqual(hashToken(webSess.rawToken), webSess.rawToken);
    assert.equal(db.verifySession(webSess.rawToken)?.login, 'alice');

    const code = db.createHandoffCode(webSess.rawToken, member);
    assert.equal(db.consumeHandoffCode(code)?.user.id, '202');
    assert.equal(db.consumeHandoffCode(code), null); // one-time only

    db.logEvent('login', member.id, 'req-1');
    const overview = db.adminOverview();
    assert.equal(overview.totalUsers, 2);
    assert.equal(overview.activeSessions, 1);
    assert.equal(overview.recentEvents[0]?.action, 'login');

    db.revokeSession(webSess.rawToken);
    assert.equal(db.verifySession(webSess.rawToken), null);

    // Suspend blocks session verification and revokes active sessions
    const sess2 = db.createSession(member.id, 'electron');
    assert.equal(db.verifySession(sess2.rawToken)?.login, 'alice');
    assert.equal(db.setSuspended(member.id, true), true);
    assert.equal(db.verifySession(sess2.rawToken), null);
    assert.equal(db.adminOverview().suspendedUsers, 1);
    assert.equal(db.setSuspended(member.id, false), true);
    assert.equal(db.setPlan(member.id, 'pro'), true);

    db.deleteAccount(member.id);
    assert.equal(db.adminOverview().totalUsers, 1);
  } finally {
    if (prevAdmins === undefined) delete process.env.GATELOOM_ADMIN_GITHUB_LOGINS;
    else process.env.GATELOOM_ADMIN_GITHUB_LOGINS = prevAdmins;
  }
});
