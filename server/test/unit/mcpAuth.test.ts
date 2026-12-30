import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { AuthDb } from '../../src/authDb.js';

test('AuthDb issues, rotates, verifies, and revokes hashed per-user MCP tokens', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateloom-mcp-auth-'));
  const prevDir = process.env.GATELOOM_DATA_DIR;
  process.env.GATELOOM_DATA_DIR = dir;
  try {
    const db = new AuthDb();
    const user = db.upsertGitHubUser({
      id: '4242',
      login: 'mcp-tester',
      displayName: 'MCP Tester',
      email: 'mcp@example.com',
      avatarUrl: '',
    });
    assert.equal(db.getMcpTokenStatus(user.id).active, false);

    const first = db.issueMcpToken(user.id);
    assert.match(first.rawToken, /^gl_mcp_/);
    assert.equal(db.getMcpTokenStatus(user.id).active, true);
    assert.equal(db.verifySession(first.rawToken)?.id, user.id);

    // Rotation revokes the previous MCP token immediately
    const second = db.issueMcpToken(user.id);
    assert.notEqual(second.rawToken, first.rawToken);
    assert.equal(db.verifySession(first.rawToken), null);
    assert.equal(db.verifySession(second.rawToken)?.id, user.id);

    // Revocation clears the active MCP token immediately
    assert.equal(db.revokeMcpToken(user.id), 1);
    assert.equal(db.verifySession(second.rawToken), null);
    assert.equal(db.getMcpTokenStatus(user.id).active, false);
  } finally {
    if (prevDir === undefined) delete process.env.GATELOOM_DATA_DIR;
    else process.env.GATELOOM_DATA_DIR = prevDir;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
