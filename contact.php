<?php
/**
 * QuickCloud contact form endpoint.
 *
 * Design notes:
 *  - PHP 7.4+ and 8.x compatible (get_magic_quotes_gpc() was removed in PHP 8.0).
 *  - Every deployment setting comes from the environment, never from source.
 *  - Responses are HTML fragments consumed by js/custom.js.
 */

declare(strict_types=1);

/**
 * Strip CR/LF/NUL (header-injection vectors) and surrounding whitespace.
 */
function qc_clean($value): string
{
    if (!is_string($value)) {
        return '';
    }
    return trim(str_replace(["\r", "\n", "\0"], '', $value));
}

/**
 * Read configuration from the environment with a safe fallback.
 */
function qc_config(string $name, string $default = ''): string
{
    $value = getenv($name);
    return ($value === false || $value === '') ? $default : qc_clean($value);
}

/**
 * Emit an error fragment with an honest HTTP status code.
 */
function qc_fail(string $message, int $status = 400): void
{
    http_response_code($status);
    echo '<div class="error_message">' . htmlspecialchars($message, ENT_QUOTES, 'UTF-8') . '</div>';
    exit;
}

/**
 * Emit the success fragment. The id="success_page" marker is asserted by js/custom.js.
 */
function qc_success(string $name): void
{
    $safe = htmlspecialchars($name, ENT_QUOTES, 'UTF-8');
    echo "<fieldset><div id='success_page'>";
    echo '<h1>Email Sent Successfully.</h1>';
    echo "<p>Thank you <strong>{$safe}</strong>, your message has been submitted to us.</p>";
    echo '</div></fieldset>';
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    header('Allow: POST');
    qc_fail('Attention! This endpoint accepts POST requests only.', 405);
}

if (empty($_POST)) {
    qc_fail('Attention! No form data was submitted.', 400);
}

// --- Input -----------------------------------------------------------------
$first_name = qc_clean($_POST['first_name'] ?? '');
$last_name  = qc_clean($_POST['last_name'] ?? '');
$email      = qc_clean($_POST['email'] ?? '');
$phone      = qc_clean($_POST['phone'] ?? '');
$service    = qc_clean($_POST['select_service'] ?? '');
$budget     = qc_clean($_POST['select_price'] ?? '');
$comments   = qc_clean($_POST['comments'] ?? '');
$verify     = qc_clean($_POST['verify'] ?? '');

// Honeypot: hidden field that real users never fill. Stay silent for bots.
if ($verify !== '') {
    qc_success($first_name);
}

// --- Validation ------------------------------------------------------------
if ($first_name === '') {
    qc_fail('Attention! You must enter your name.');
}
if (strlen($first_name) > 100 || strlen($comments) > 5000) {
    qc_fail('Attention! Your submission is too long.');
}
if ($email === '' || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
    qc_fail('Attention! Please enter a valid email address.');
}
if ($comments === '') {
    qc_fail('Attention! Please enter your message.');
}

// --- Configuration ---------------------------------------------------------
$recipient = qc_config('CONTACT_EMAIL');
$from      = qc_config('CONTACT_FROM', 'no-reply@quickcloud.local');
$prefix    = qc_config('CONTACT_SUBJECT_PREFIX', 'QuickCloud');

if (filter_var($recipient, FILTER_VALIDATE_EMAIL) === false) {
    error_log('[contact] CONTACT_EMAIL is missing or invalid; refusing to send.');
    qc_fail('Attention! The contact service is not configured. Please try again later.', 503);
}
if (filter_var($from, FILTER_VALIDATE_EMAIL) === false) {
    $from = 'no-reply@quickcloud.local';
}

// --- Message ---------------------------------------------------------------
$subject = $prefix . ': message from ' . $first_name;

$body  = 'You have been contacted by ' . $first_name . ' ' . $last_name . '.' . PHP_EOL;
$body .= 'Service: ' . ($service !== '' ? $service : 'not specified') . PHP_EOL;
$body .= 'Budget: ' . ($budget !== '' ? $budget : 'not specified') . PHP_EOL;
$body .= PHP_EOL . 'Message:' . PHP_EOL . $comments . PHP_EOL . PHP_EOL;
$body .= 'Reply to: ' . $email . ($phone !== '' ? ' / phone: ' . $phone : '') . PHP_EOL;
$body  = wordwrap($body, 70);

// All values above have been stripped of CR/LF, so headers cannot be injected.
$headers = implode("\r\n", [
    'From: ' . $from,
    'Reply-To: ' . $email,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
]);

// --- Delivery --------------------------------------------------------------
$sent = false;
try {
    $sent = mail($recipient, $subject, $body, $headers);
} catch (Throwable $e) {
    error_log('[contact] mail() exception: ' . $e->getMessage());
}

if ($sent !== true) {
    error_log('[contact] Failed to deliver message from ' . $email . ' to ' . $recipient);
    qc_fail('Attention! We could not send your message right now. Please try again later.', 503);
}

error_log('[contact] Message delivered from ' . $email);
qc_success($first_name);
