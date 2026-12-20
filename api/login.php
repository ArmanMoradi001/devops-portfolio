<?php
/** Start a session for a registered user. */
declare(strict_types=1);

require __DIR__ . '/db.php';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    qc_json(['error' => 'POST required'], 405);
}

$email = strtolower(qc_post_field('email'));
$password = qc_post_field('password');

if ($email === '' || $password === '') {
    qc_json(['error' => 'Email and password are required'], 400);
}

try {
    $pdo = qc_db();
    $stmt = $pdo->prepare('SELECT id, password_hash FROM users WHERE email = ?');
    $stmt->execute([$email]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($password, $user['password_hash'])) {
        qc_json(['error' => 'Invalid email or password'], 401);
    }

    session_set_cookie_params([
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => isset($_SERVER['HTTPS']),
    ]);
    session_start();
    session_regenerate_id(true);
    $_SESSION['user_id'] = (int) $user['id'];

    qc_json(['ok' => true]);
} catch (Throwable $e) {
    error_log('[login] ' . $e->getMessage());
    qc_json(['error' => 'Login is temporarily unavailable'], 503);
}
