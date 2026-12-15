/**
 * Frontend / static-structure tests.
 * Dependency-free: uses Node's built-in test runner.
 * Run: node --test tests/frontend.test.js
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const pages = [
  'index.html', 'about.html', 'features.html',
  'pricing.html', 'hosting.html', 'domain.html', 'contact.html',
];
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

/** Extract local src/href references, ignoring external/fragment/data URLs. */
function localRefs(html) {
  const found = [];
  const re = /\b(?:src|href)\s*=\s*["']([^"']+)["']/gi;
  let match;
  while ((match = re.exec(html)) !== null) {
    found.push(match[1]);
  }
  return found
    .filter((ref) => !/^(?:https?:)?\/\/|^#|^mailto:|^tel:|^data:|^javascript:/i.test(ref))
    .map((ref) => ref.split(/[?#]/)[0])
    .filter(Boolean);
}

test('all pages exist and declare the QuickCloud title', () => {
  for (const page of pages) {
    const html = read(page);
    assert.match(html, /<title>\s*QuickCloud/i, `${page} is missing its title`);
  }
});

test('every local asset and internal page link resolves', () => {
  for (const page of pages) {
    for (const ref of localRefs(read(page))) {
      assert.ok(
        fs.existsSync(path.join(root, ref)),
        `${page} references missing file: ${ref}`,
      );
    }
  }
});

test('no hardcoded Google Maps API key is committed', () => {
  const sources = fs.readdirSync(root).filter((f) => /\.(?:html|php)$/.test(f));
  for (const file of sources) {
    assert.doesNotMatch(
      read(file),
      /AIza[0-9A-Za-z_-]{20,}/,
      `possible live API key in ${file}`,
    );
  }
});

test('contact form exposes the fields the handler reads', () => {
  const html = read('contact.html');
  assert.match(html, /id="contactform"[^>]*action="contact\.php"/);
  for (const field of ['first_name', 'last_name', 'email', 'phone', 'comments', 'verify']) {
    assert.match(html, new RegExp(`(?:name|id)="${field}"`), `missing field: ${field}`);
  }
  assert.match(html, /\brequired\b/, 'client-side validation is missing');
});

test('backend keeps configuration out of source', () => {
  const php = read('contact.php');
  assert.match(php, /\bgetenv\s*\(/, 'handler must read environment variables');
  assert.match(
    php,
    /qc_config\s*\(\s*['"]CONTACT_EMAIL['"]\s*\)/,
    'recipient must come from the CONTACT_EMAIL environment variable',
  );
  assert.doesNotMatch(php, /example@yourdomain\.com/);
  assert.doesNotMatch(php, /^\s*(?:if\s*\()?\s*get_magic_quotes_gpc\s*\(/m);
});

test('all JavaScript files parse cleanly', () => {
  const dir = path.join(root, 'js');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));
  assert.ok(files.length > 0, 'no JS files found');
  for (const file of files) {
    const result = spawnSync(process.execPath, ['--check', path.join(dir, file)], {
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, `${file}: ${result.stderr}`);
  }
});
