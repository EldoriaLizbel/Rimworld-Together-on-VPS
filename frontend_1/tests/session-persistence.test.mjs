import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cookieOptions, createSessionToken, readSessionToken, startSession } from '../src/server/auth.js';

test('remembered sessions survive the normal lifetime but still expire, and cookie persistence is opt-in', t => {
  process.env.SESSION_SECRET = 'session-persistence-test-only-'.repeat(3);
  let clock = Math.floor(Date.now() / 1000) * 1000;
  t.mock.method(Date, 'now', () => clock);
  const start = clock / 1000;
  const standard = createSessionToken('sample');
  const remembered = createSessionToken('sample', true);
  const payload = token => JSON.parse(Buffer.from(token.split('.')[0], 'base64url'));
  assert.equal(payload(standard).exp - start, 8 * 3600);
  assert.equal(payload(remembered).exp - start, 30 * 86400);
  assert(!('maxAge' in cookieOptions(false)));
  assert.equal(cookieOptions(true).maxAge, 30 * 86400);
  assert.equal(cookieOptions(true).httpOnly, true);
    clock = (start + 8 * 3600 + 1) * 1000;
    assert.equal(readSessionToken(standard), null);
    assert.equal(readSessionToken(remembered), 'sample');
    clock = (start + 30 * 86400 + 1) * 1000;
    assert.equal(readSessionToken(remembered), null);
});

test('database session expiry matches the signed token for both login choices', async () => {
  process.env.SESSION_SECRET = 'session-persistence-test-only-'.repeat(3);
  const previous = globalThis.__llPool;
  const inserts = [];
  globalThis.__llPool = { query: async (sql, params) => {
    if (sql.startsWith('INSERT')) inserts.push({sql, params});
    return {rows: [], rowCount: 1};
  }};
  try {
    for (const remember of [false, true]) {
      const token = await startSession('sample', remember);
      const payload = JSON.parse(Buffer.from(token.split('.')[0], 'base64url'));
      const insert = inserts.at(-1);
      assert(insert.sql.includes('to_timestamp($3)'));
      assert.equal(insert.params[2], payload.exp);
      assert.equal(insert.params[1], 'sample');
      assert(!insert.params.includes(token), 'Only a digest should be stored');
    }
  } finally { globalThis.__llPool = previous; }
});
