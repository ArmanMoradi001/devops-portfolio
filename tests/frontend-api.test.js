/**
 * Checks that the frontend is wired to the PHP API.
 * Run: node --test tests/frontend-api.test.js
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, 'site', file), 'utf8');

test('login and registration forms use the API ids', () => {
  const html = read('index.html');
  for (const id of ['loginForm', 'loginEmail', 'loginPassword', 'registerForm', 'registerEmail', 'registerPassword', 'authMessage', 'registerMessage', 'logoutBtn']) {
    assert.match(html, new RegExp(`id="${id}"`), `missing id: ${id}`);
  }
  assert.match(html, /<script src="js\/api\.js"><\/script>/);
});

test('contact page has a comment form and loads the API script', () => {
  const html = read('contact.html');
  for (const id of ['commentForm', 'commentBody', 'userCommentList', 'commentMessage']) {
    assert.match(html, new RegExp(`id="${id}"`), `missing id: ${id}`);
  }
  assert.match(html, /<script src="js\/api\.js"><\/script>/);
});

test('frontend script calls every API endpoint', () => {
  const js = read('js/api.js');
  for (const endpoint of ['login.php', 'register.php', 'logout.php', 'comments.php']) {
    assert.match(js, new RegExp(`/api/${endpoint.replace('.', '\\.')}`), `missing ${endpoint}`);
  }
  assert.match(js, /credentials:\s*'same-origin'/, 'cookies must be sent with requests');
});
