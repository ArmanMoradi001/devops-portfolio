/**
 * Configuration checks for the mail service.
 * Run: node --test tests/mail.test.js
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('PHP image installs msmtp and uses the runtime entrypoint', () => {
  const dockerfile = read('Dockerfile.php');
  assert.match(dockerfile, /msmtp/);
  assert.match(dockerfile, /ENTRYPOINT\s+\["\/usr\/local\/bin\/php-entrypoint\.sh"\]/);
});

test('entrypoint builds msmtp config from environment variables', () => {
  const entrypoint = read('docker/php-entrypoint.sh');
  assert.match(entrypoint, /SMTP_HOST/);
  assert.match(entrypoint, /SMTP_PASSWORD/);
  assert.match(entrypoint, /sendmail_path/);
  assert.match(entrypoint, /exec\s+"\$@"/);
});

test('Compose passes SMTP settings to the PHP service', () => {
  const compose = read('docker-compose.yaml');
  for (const key of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_TLS']) {
    assert.match(compose, new RegExp(`${key}:`), `${key} is missing from Compose`);
  }
});

test('.env.example documents all mail variables', () => {
  const example = read('.env.example');
  for (const key of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_TLS']) {
    assert.match(example, new RegExp(`^${key}=`, 'm'), `${key} missing from .env.example`);
  }
});
