import assert from 'node:assert/strict';
import { trustedRequestOrigin } from '../lib/request-origin.ts';

function check(origin, configured = 'http://localhost:3000', environment = 'development', target = origin, host) {
  return trustedRequestOrigin(new Request(`${target ?? configured}/api/message-attachments`, {
    method: 'POST', headers: { ...(origin ? { origin } : {}), ...(host ? { host } : {}) },
  }), configured, environment);
}
for (const host of ['localhost', '127.0.0.1', '[::1]']) {
  const origin = `http://${host}:3000`;
  assert.equal(check(origin), origin);
}
assert.equal(check('http://127.0.0.1:3000', 'http://localhost:3000', 'production'), null);
assert.equal(check('http://127.0.0.1:3000', 'https://app.example', 'development'), null);
assert.equal(check('http://127.0.0.1:3001'), null);
assert.equal(check('https://127.0.0.1:3000'), null);
assert.equal(check('http://localhost.evil.test:3000'), null);
assert.equal(check(null), null);
assert.equal(check('null', undefined, undefined, 'http://localhost:3000'), null);
assert.equal(check('http://127.0.0.1:3000', undefined, undefined, 'http://evil.test:3000'), null);
assert.equal(check('http://127.0.0.1:3000', undefined, undefined, 'http://localhost:3000', 'localhost:3000'), null);
assert.equal(check('https://app.example', 'https://app.example/', 'production'), 'https://app.example');
assert.equal(check('https://evil.test', 'https://app.example', 'production'), null);
console.log('PASS request origins: local aliases, exact production origin, missing/foreign origins, port and host isolation');
