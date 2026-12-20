/**
 * HTTP integration tests against the PHP built-in server.
 * Dependency-free: Node's built-in test runner + global fetch.
 * Run: node --test tests/backend.test.js   (requires `php` on PATH)
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const port = Number(process.env.TEST_PORT || 8099);
const base = `http://127.0.0.1:${port}`;
const pages = [
  'index.html', 'about.html', 'features.html',
  'pricing.html', 'hosting.html', 'domain.html', 'contact.html',
];

let server;

before(async () => {
  server = spawn('php', [
    '-d', 'sendmail_path=/bin/true', // mail() stub: always succeeds
    '-S', `127.0.0.1:${port}`,
    path.join(root, 'tests/php-router.php'),
  ], {
    cwd: root,
    env: {
      ...process.env,
      CONTACT_EMAIL: 'tests@example.com',
      CONTACT_FROM: 'no-reply@example.com',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const res = await fetch(`${base}/index.html`);
      if (res.ok) return;
    } catch (_) {
      // server not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`PHP dev server did not start on port ${port}`);
});

after(() => {
  if (server && !server.killed) server.kill('SIGTERM');
});

function post(fields) {
  return fetch(`${base}/contact.php`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString(),
  });
}

test('all static pages return HTTP 200 with a title', async () => {
  for (const page of pages) {
    const res = await fetch(`${base}/${page}`);
    assert.equal(res.status, 200, page);
    assert.match(await res.text(), /<title>/, page);
  }
});

test('contact.php rejects GET with HTTP 405', async () => {
  const res = await fetch(`${base}/contact.php`);
  assert.equal(res.status, 405);
  assert.match(await res.text(), /POST requests only/);
});

test('contact.php rejects an empty POST', async () => {
  const res = await post({});
  assert.equal(res.status, 400);
});

test('valid submission succeeds', async () => {
  const res = await post({
    first_name: 'Ada',
    last_name: 'Lovelace',
    email: 'ada@example.com',
    comments: 'Hello, I would like a quote.',
  });
  assert.equal(res.status, 200);
  assert.match(await res.text(), /success_page/);
});

test('invalid email is rejected with HTTP 400', async () => {
  const res = await post({
    first_name: 'Ada',
    email: 'not-an-email',
    comments: 'Hello there',
  });
  assert.equal(res.status, 400);
  assert.match(await res.text(), /valid email address/);
});

test('missing name is rejected with HTTP 400', async () => {
  const res = await post({ email: 'ada@example.com', comments: 'Hello there' });
  assert.equal(res.status, 400);
  assert.match(await res.text(), /must enter your name/);
});

test('honeypot submissions are silently accepted', async () => {
  const res = await post({
    first_name: 'Bot',
    email: 'bot@example.com',
    comments: 'spam',
    verify: 'filled-by-a-bot',
  });
  assert.equal(res.status, 200);
  assert.match(await res.text(), /success_page/);
});
