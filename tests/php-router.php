<?php
// Route the separated site and PHP source trees during local HTTP tests.
declare(strict_types=1);

$root = dirname(__DIR__);
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';

if ($path === '/contact.php') {
    require $root . '/backend/contact.php';
    return true;
}

if (str_starts_with($path, '/api/')) {
    $endpoint = realpath($root . '/backend' . $path);
    $apiRoot = realpath($root . '/backend/api');
    if ($endpoint !== false && $apiRoot !== false && str_starts_with($endpoint, $apiRoot . DIRECTORY_SEPARATOR) && is_file($endpoint)) {
        require $endpoint;
        return true;
    }
    http_response_code(404);
    return true;
}

$relative = ltrim(rawurldecode($path), '/');
$file = realpath($root . '/site/' . ($relative === '' ? 'index.html' : $relative));
$siteRoot = realpath($root . '/site');
if ($file === false || $siteRoot === false || !str_starts_with($file, $siteRoot . DIRECTORY_SEPARATOR) || !is_file($file)) {
    http_response_code(404);
    return true;
}

header('Content-Type: ' . (mime_content_type($file) ?: 'application/octet-stream'));
readfile($file);
return true;
