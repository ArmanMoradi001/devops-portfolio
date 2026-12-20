<?php
/**
 * PHP-level tests for contact.php.
 *
 * Runs the real handler in a subprocess with controlled environment and a
 * sendmail stub, so no PHPUnit and no mail server are needed.
 * Run: php tests/contact_cli_test.php
 */

declare(strict_types=1);

$php     = getenv('PHP_BIN') ?: 'php';
$handler = __DIR__ . '/../backend/contact.php';
$passed  = 0;
$failed  = 0;

/**
 * Execute contact.php with a given $_POST and environment.
 * Returns ['output' => string, 'ok' => bool].
 */
function runHandler(string $php, string $handler, array $post, array $env, string $sendmail): array
{
    $code = '$_SERVER["REQUEST_METHOD"]="POST";'
        . '$_POST=' . var_export($post, true) . ';'
        . 'putenv("CONTACT_EMAIL");putenv("CONTACT_FROM");putenv("CONTACT_SUBJECT_PREFIX");'
        . 'foreach(' . var_export($env, true) . ' as $k=>$v){putenv($k."=".$v);}'
        . 'include ' . var_export($handler, true) . ';';

    $cmd    = $php . ' -d sendmail_path=' . escapeshellarg($sendmail) . ' -r ' . escapeshellarg($code);
    $output = shell_exec($cmd);

    return [
        'output' => is_string($output) ? $output : '',
        'ok'     => strpos((string) $output, 'success_page') !== false,
    ];
}

function check(string $name, bool $condition, string $detail = ''): void
{
    global $passed, $failed;
    if ($condition) {
        $passed++;
        echo "PASS  {$name}\n";
    } else {
        $failed++;
        echo "FAIL  {$name}" . ($detail !== '' ? " -- {$detail}" : '') . "\n";
    }
}

$valid = [
    'first_name' => 'Ada',
    'last_name'  => 'Lovelace',
    'email'      => 'ada@example.com',
    'comments'   => 'Hello, I would like a quote.',
];
$configured = ['CONTACT_EMAIL' => 'tests@example.com'];

$r = runHandler($php, $handler, $valid, $configured, '/bin/true');
check('valid submission returns success fragment', $r['ok'], $r['output']);

$r = runHandler($php, $handler, $valid, [], '/bin/true');
check(
    'missing CONTACT_EMAIL reports configuration error',
    strpos($r['output'], 'not configured') !== false,
    $r['output'],
);

$r = runHandler($php, $handler, array_merge($valid, ['email' => 'bad-email']), $configured, '/bin/true');
check(
    'invalid email is rejected',
    strpos($r['output'], 'valid email address') !== false,
    $r['output'],
);

$r = runHandler($php, $handler, array_merge($valid, ['verify' => 'bot']), $configured, '/bin/true');
check('honeypot is silently accepted', $r['ok'], $r['output']);

$r = runHandler($php, $handler, $valid, $configured, '/bin/false');
check(
    'failed mail delivery reports an error',
    strpos($r['output'], 'could not send') !== false,
    $r['output'],
);

echo "\n{$passed} passed, {$failed} failed\n";
exit($failed === 0 ? 0 : 1);
