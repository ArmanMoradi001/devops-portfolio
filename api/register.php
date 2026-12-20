<?php
/** Create a user account. */
declare(strict_types=1);

require __DIR__ . '/db.php';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    qc_json(['error' => 'POST required'], 405);
}

$email = strtolower(qc_post_field('email'));
$password = qc_post_field('password');

if (filter_var($email, FILTER_VALIDATE_EMAIL) === false || strlen($password) < 8) {
    qc_json(['error' => 'Invalid email or password shorter than 8 characters'], 400);
}

try {
    $pdo = qc_db();

    $check = $pdo->prepare('SELECT id FROM users WHERE email = ?');
    $check->execute([$email]);
    if ($check->fetch()) {
        qc_json(['error' => 'Email is already registered'], 409);
    }

    $hash = password_hash($password, PASSWORD_DEFAULT);
    $insert = $pdo->prepare(
        'INSERT INTO users (email, password_hash) VALUES (?, ?) RETURNING id'
    );
    $insert->execute([$email, $hash]);

    qc_json(['ok' => true, 'user_id' => (int) $insert->fetchColumn()], 201);
} catch (Throwable $e) {
    error_log('[register] ' . $e->getMessage());
    qc_json(['error' => 'Registration is temporarily unavailable'], 503);
}
