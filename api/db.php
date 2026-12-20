<?php
/**
 * Shared database helpers for the QuickCloud API.
 * Connection settings come from environment variables, never from source.
 */

declare(strict_types=1);

function qc_db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $host = getenv('DB_HOST') ?: 'db';
    $name = getenv('DB_NAME') ?: 'quickcloud';
    $user = getenv('DB_USER') ?: 'quickcloud';
    $pass = getenv('DB_PASSWORD') ?: '';

    $dsn = 'pgsql:host=' . $host . ';dbname=' . $name;
    $pdo = new PDO($dsn, $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

    return $pdo;
}

function qc_json(array $data, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data);
    exit;
}

function qc_post_field(string $name): string
{
    $value = $_POST[$name] ?? '';
    return is_string($value) ? trim($value) : '';
}
