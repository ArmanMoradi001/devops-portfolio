/**
 * Wires the QuickCloud frontend to the PHP API.
 * No build step required — plain browser JavaScript.
 */
(function () {
    'use strict';

    function post(url, data) {
        return fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams(data).toString(),
            credentials: 'same-origin'
        }).then(function (response) {
            return response.json().catch(function () { return {}; }).then(function (body) {
                if (!response.ok) throw new Error(body.error || 'Request failed');
                return body;
            });
        });
    }

    function message(id, text, ok) {
        var el = document.getElementById(id);
        if (!el) return;
        el.textContent = text;
        el.style.color = ok ? '#2e7d32' : '#c62828';
    }

    var loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', function (event) {
            event.preventDefault();
            post('/api/login.php', {
                email: document.getElementById('loginEmail').value,
                password: document.getElementById('loginPassword').value
            }).then(function () {
                message('authMessage', 'Logged in successfully.', true);
            }).catch(function (error) {
                message('authMessage', error.message, false);
            });
        });
    }

    var registerForm = document.getElementById('registerForm');
    if (registerForm) {
        registerForm.addEventListener('submit', function (event) {
            event.preventDefault();
            post('/api/register.php', {
                email: document.getElementById('registerEmail').value,
                password: document.getElementById('registerPassword').value
            }).then(function () {
                message('registerMessage', 'Account created. You can log in now.', true);
                registerForm.reset();
            }).catch(function (error) {
                message('registerMessage', error.message, false);
            });
        });
    }

    var logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', function () {
            post('/api/logout.php', {}).then(function () {
                message('authMessage', 'Logged out.', true);
            }).catch(function (error) {
                message('authMessage', error.message, false);
            });
        });
    }

    var list = document.getElementById('userCommentList');
    function loadComments() {
        if (!list) return;
        fetch('/api/comments.php', { credentials: 'same-origin' })
            .then(function (response) { return response.json(); })
            .then(function (body) {
                list.innerHTML = '';
                (body.comments || []).forEach(function (comment) {
                    var item = document.createElement('div');
                    item.className = 'comment-item';
                    var author = document.createElement('strong');
                    author.textContent = comment.email;
                    var text = document.createElement('p');
                    text.textContent = comment.body;
                    item.appendChild(author);
                    item.appendChild(text);
                    list.appendChild(item);
                });
            })
            .catch(function () {
                message('commentMessage', 'Could not load comments.', false);
            });
    }

    var commentForm = document.getElementById('commentForm');
    if (commentForm) {
        commentForm.addEventListener('submit', function (event) {
            event.preventDefault();
            post('/api/comments.php', {
                body: document.getElementById('commentBody').value
            }).then(function () {
                message('commentMessage', 'Comment posted.', true);
                commentForm.reset();
                loadComments();
            }).catch(function (error) {
                message('commentMessage', error.message, false);
            });
        });
        loadComments();
    }
})();
