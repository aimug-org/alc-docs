// Unit check of functions/_lib/newsletter.js: token round-trip, expiry, tampering, blocklist. Run: node scripts/test-newsletter.mjs
import assert from 'node:assert/strict';
import { TOKEN, isBlocked, makeToken, readToken } from '../functions/_lib/newsletter.js';

const secret = 'test-secret';
const t = await makeToken('a@example.com', secret, 1000);
assert.equal(await readToken(t, secret, 2000), 'a@example.com', 'round-trip');
assert.equal(await readToken(t, secret, 1000 + 7 * 86400e3 + 1), null, 'expired');
assert.equal(await readToken(t, 'other-secret', 2000), null, 'wrong secret');
assert.equal(await readToken(t.slice(0, -2) + 'xx', secret, 2000), null, 'tampered signature');
const [payload, sig] = t.split('.');
assert.equal(await readToken(`${payload.replace(/^./, 'Z')}.${sig}`, secret, 2000), null, 'tampered payload');
assert.equal(await readToken('', secret), null, 'empty');
assert.equal(await readToken(undefined, secret), null, 'undefined');
assert.equal(isBlocked('Bob@Example.com', 'bob@example.com, x@y.z'), true, 'exact, case-insensitive');
assert.equal(isBlocked('jane.smith@example.com', 'smith'), true, 'fragment');
assert.equal(isBlocked('ok@example.com', 'bob@example.com'), false, 'clean');
assert.equal(isBlocked('ok@example.com', undefined), false, 'no list');
assert.equal(TOKEN.test(t), true, 'token matches the embed charset');
assert.equal(TOKEN.test(t + '"'), false, 'quote never embeds');
console.log('newsletter lib: all checks passed');
