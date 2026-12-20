/**
 * Checks for the PHP API layer.
 * Run: node --test tests/api.test.js
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('PHP image has PostgreSQL support and ships the API files', () => {
  const dockerfile = read('Dockerfile.php');
  assert.match(dockerfile, /pdo_pgsql/);
  assert.match(dockerfile, /COPY api\//);
});

test('API endpoints exist', () => {
  for (const file of ['db.php', 'register.php', 'login.php', 'comments.php', 'logout.php']) {
    assert.ok(fs.existsSync(path.join(root, 'api', file)), `missing api/${file}`);
  }
});

test('queries use prepared statements and passwords are hashed', () => {
  const db = read('api/db.php');
  assert.match(db, /new PDO/);
  assert.doesNotMatch(db, /\$pdo->query\(\s*['"].*\$_/);

  const register = read('api/register.php');
  assert.match(register, /password_hash\(/);
  assert.match(register, /\$pdo->prepare\(/);

  const login = read('api/login.php');
  assert.match(login, /password_verify\(/);
  assert.match(login, /\$pdo->prepare\(/);
});

test('database schema defines users and comments tables', () => {
  const sql = read('db/init.sql');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS users/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS comments/);
  assert.match(sql, /REFERENCES users\(id\)/);
});

test('database credentials are injected through Compose, not hardcoded', () => {
  const compose = read('docker-compose.yaml');
  assert.match(compose, /DB_HOST:\s*"db"/);
  assert.match(compose, /DB_PASSWORD:/);
  assert.match(compose, /condition: service_healthy/);
});
