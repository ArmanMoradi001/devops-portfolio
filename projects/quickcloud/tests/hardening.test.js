/**
 * Checks for runtime hardening: health checks, resource limits and backups.
 * Run: node --test tests/hardening.test.js
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const repositoryRoot = path.resolve(root, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('every application service has a health check', () => {
  const compose = read('docker-compose.yaml');

  // web inherits its health check from the Dockerfile image
  assert.match(read('Dockerfile'), /HEALTHCHECK/);

  for (const service of ['php', 'db']) {
    const block = compose.split(new RegExp(`\\n  ${service}:`))[1]
      .split(/\n  [a-z][a-z-]*:/)[0];
    assert.match(block, /healthcheck:/, `${service} has no health check`);
  }
});

test('application services have CPU and memory limits', () => {
  const compose = read('docker-compose.yaml');
  for (const service of ['web', 'php', 'db']) {
    const block = compose.split(new RegExp(`\\n  ${service}:`))[1]
      .split(/\n  [a-z][a-z-]*:/)[0];
    assert.match(block, /deploy:/, `${service} has no deploy block`);
    assert.match(block, /cpus:/, `${service} has no CPU limit`);
    assert.match(block, /memory:/, `${service} has no memory limit`);
    assert.match(block, /pids:/, `${service} has no pids limit`);
  }
});

test('a database backup script exists and uses pg_dump', () => {
  const script = read('scripts/backup-db.sh');
  assert.match(script, /pg_dump/);
  assert.match(script, /docker compose exec -T db/);
  assert.match(script, /POSTGRES_DB/);
});

test('backup output is gitignored', () => {
  const gitignore = fs.readFileSync(path.join(repositoryRoot, '.gitignore'), 'utf8');
  assert.match(gitignore, /backups\//);
});
