<?php
// Run: php tests/fixtures/generate-php-signatures.php
// Also reproducible with php -r; see tests/README.md. Test key is synthetic.
$key = 'airi_'.str_repeat('0123456789abcdef', 4);
$ts = '1795780800';
$raw = '{"email":"client@example.com","bot_name":"Бот / 🤖","external_bot_id":"client-001","description":"строка\nдва"}';
echo json_encode([
    'source' => 'AironikIntegratorGuard -> AironikProtocolGuard::signatureKey',
    'key' => $key,
    'timestamp' => $ts,
    'cases' => array_map(static fn($body) => [
        'raw_body' => $body,
        'signature' => 'sha256='.hash_hmac('sha256', $ts."\n".$body, $key),
    ], [$raw, '']),
], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)."\n";
