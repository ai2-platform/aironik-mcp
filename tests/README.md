# Protocol fixtures

`fixtures/php-signatures.json` was generated with PHP CLI using the exact
formula in `AironikIntegratorGuard` → `AironikProtocolGuard::signatureKey`.
It uses a synthetic key and covers a UTF-8 JSON POST and an empty GET body.
The Node tests read the committed fixture; PHP and network access are not required.

The original `php -r` command (run from the repository root):

```sh
php -r '$key="airi_".str_repeat("0123456789abcdef",4); $ts="1795780800"; $raw="{\"email\":\"client@example.com\",\"bot_name\":\"Бот / 🤖\",\"external_bot_id\":\"client-001\",\"description\":\"строка\\nдва\"}"; echo json_encode(["source"=>"AironikIntegratorGuard -> AironikProtocolGuard::signatureKey", "key"=>$key,"timestamp"=>$ts,"cases"=>[["raw_body"=>$raw,"signature"=>"sha256=".hash_hmac("sha256",$ts."\n".$raw,$key)],["raw_body"=>"","signature"=>"sha256=".hash_hmac("sha256",$ts."\n",$key)]]], JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE)."\n";'
```

For easier regeneration, the equivalent script is also included:

```sh
php tests/fixtures/generate-php-signatures.php > tests/fixtures/php-signatures.json
```
