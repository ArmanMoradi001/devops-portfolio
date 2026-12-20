/**
 * Configuration checks for the PostgreSQL service.
 * Run: node --test tests/database.test.js
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('Compose defines PostgreSQL with a persistent volume', () => {
  const compose = read('docker-compose.yaml');
  assert.match(compose, /image:\s*postgres:16-alpine/);
  assert.match(compose, /pgdata:\/var\/lib\/postgresql\/data/);
  assert.match(compose, /^volumes:\s*$/m);
  assert.match(compose, /pgdata:\s*\{\}/);
});

test('PostgreSQL has a health check and no published host port', () => {
  const compose = read('docker-compose.yaml');
  assert.match(compose, /pg_isready/);
  assert.match(compose, /expose:\s*\n\s*- "5432"/);
  const dbBlock = compose.split(/\n  db:/)[1].split(/\n  [a-z-]+:/)[0];
  assert.doesNotMatch(dbBlock, /ports:/, 'db must not be published to the host');
});

test('.env.example documents database settings', () => {
  const example = read('.env.example');
  for (const key of ['POSTGRES_DB', 'POSTGRES_USER', 'POSTGRES_PASSWORD']) {
    assert.match(example, new RegExp(`^${key}=`, 'm'), `${key} missing from .env.example`);
  }
});
