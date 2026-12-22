<?php
/** List comments (GET) or add one (POST, login required). */
declare(strict_types=1);

require __DIR__ . '/db.php';

session_set_cookie_params([
    'httponly' => true,
    'samesite' => 'Lax',
    'secure' => isset($_SERVER['HTTPS']),
]);
session_start();

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    $pdo = qc_db();

    if ($method === 'GET') {
        $rows = $pdo->query(
            'SELECT c.id, u.email, c.body, c.created_at
               FROM comments c
               JOIN users u ON u.id = c.user_id
              ORDER BY c.id DESC
              LIMIT 50'
        )->fetchAll();

        qc_json(['comments' => $rows]);
    }

    if ($method === 'POST') {
        if (empty($_SESSION['user_id'])) {
            qc_json(['error' => 'Please log in first'], 401);
        }

        $body = qc_post_field('body');
        if ($body === '' || strlen($body) > 2000) {
            qc_json(['error' => 'Comment must be between 1 and 2000 characters'], 400);
        }

        $stmt = $pdo->prepare(
            'INSERT INTO comments (user_id, body) VALUES (?, ?) RETURNING id, created_at'
        );
        $stmt->execute([(int) $_SESSION['user_id'], $body]);
        $row = $stmt->fetch();

        qc_json(['ok' => true, 'id' => (int) $row['id'], 'created_at' => $row['created_at']], 201);
    }

    qc_json(['error' => 'Method not allowed'], 405);
} catch (Throwable $e) {
    error_log('[comments] ' . $e->getMessage());
    qc_json(['error' => 'Comments are temporarily unavailable'], 503);
}
