---
sidebar_position: 15
title: Примитивы аутентификации
description: JWT, COSE, TOTP/HOTP, хеширование паролей (Argon2id и PBKDF2), генерация токенов, HPKE и деревья Меркла
status: partial
status_detail: "Кольцо 5 (domain) и Кольцо 5.5 (верификаторы цепочки поставок). Наборы тестов соответствия в интерпретаторе проходят для core-tests/security/{jwt, cose, otp, password_hash, token, hpke, merkle, transparency_log}, sigstore/{attestation, checkpoint, entry_id, fulcio, types, verify}, tuf/{canonical, repository, role_verify} и подмодулей x509; паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "0d8e681389a157b8"
slug: "/ru/docs/stdlib/security/auth-primitives"
---

# Примитивы аутентификации `core.security` {#core-security-auth-primitives}

**Кольцо 5 (`domain`) — высокоуровневые примитивы аутентификации, подписи, хеширования паролей и криптографических обязательств**

Высокоуровневые примитивы аутентификации и авторизации, построенные поверх
низкоуровневой криптографии. К ним обращается каждый веб-сервис, мобильное
приложение и сценарий двухфакторной аутентификации (2FA).

## Краткий обзор {#at-a-glance}

| Модуль | Формат | Типичное применение |
| ------ | ------ | ------------------- |
| `jwt` | На основе JSON | Токены предъявителя API (bearer), OAuth/OIDC |
| `cose` | На основе CBOR | Ключи доступа WebAuthn (passkeys), CWT, mDoc |
| `otp` | Цифровая строка | Коды 2FA и подтверждения электронной почты |
| `password_hash` | Строка PHC | Хранение паролей учётных записей пользователей |
| `token` | Текст/байты | Идентификаторы сессий, CSRF-токены, API-ключи |
| `hpke` | Бинарный конверт | ECH, MLS, Privacy Pass |
| `merkle` | Хеш-дерево | Журналы прозрачности, Sigstore, TUF |

## Быстрый старт {#quick-start}

Подпишите и проверьте компактный JWT с алгоритмом HS256 и явным белым списком допустимых алгоритмов:

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtHeader, JwtKey, VerifyOptions, sign_compact, verify_compact,
};

fn main() {
    let secret: List<Byte> = b"verum-demo-hs256-secret-32-bytes!".to_list();
    let key = JwtKey.HmacSecret(secret);
    let header = JwtHeader.new(JwtAlgorithm.HS256).with_kid(Text.from("k1"));
    let claims = Text.from("{\"sub\":\"user-42\",\"role\":\"admin\"}");

    let token = sign_compact(&header, &claims, &key).unwrap();
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], 1_700_000_000, 60);
    assert(verify_compact(&token, &key, &opts).is_ok());
    print(f"jwt ok: len={token.len()}\n");
}
```

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, JwtPayload, JwtError, VerifyOptions,
    MAX_JWT_TOKEN_BYTES, sign_compact, verify_compact, decode_header_only,
};
```

### Подпись {#sign}

```verum
fn issue_token(secret_bytes: List<Byte>, claims_json: &Text) -> Result<Text, JwtError> {
    let key = JwtKey.HmacSecret(secret_bytes);
    let header = JwtHeader.new(JwtAlgorithm.HS256)
        .with_kid(Text.from("k1"));
    sign_compact(&header, claims_json, &key)
}
```

### Проверка {#verify}

`VerifyOptions` открывает свои пять полей конфигурации как публичные
(`allowed_algorithms`, `expected_iss`, `expected_aud`, `now_unix`,
`clock_skew_sec`) наряду с эргономичными конструкторами: создавайте его через
`VerifyOptions.new(allowed_algorithms, now_unix, clock_skew_sec)` — передавая
время в секундах эпохи Unix как `Int` — и добавляйте вызовы `.with_iss(...)` и
`.with_aud(...)` по мере необходимости:

```verum
fn validate_token(
    token: &Text,
    key: &JwtKey,
    now_unix: Int,
) -> Result<JwtPayload, JwtError> {
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], now_unix, 5)
        .with_iss(Text.from("acme"))
        .with_aud(Text.from("api.acme.example"));
    verify_compact(token, key, &opts)
}
```

Используйте `decode_header_only(&token)`, когда требуется прочитать
`header.key_id()` или `header.algorithm()` для выбора ключа проверки перед
вызовом `verify_compact` (никогда не доверяйте непроверенному заголовку).
Проверенные утверждения (claims) доступны через `parsed.claims()`. Токены
размером свыше `MAX_JWT_TOKEN_BYTES` (64 КиБ) отклоняются с ошибкой
`JwtError.TokenTooLong` ещё до разбора.

### Поддерживаемые алгоритмы {#supported-algorithms}

| ID | Вид | Ключ |
| -- | ---- | --- |
| `HS256` / `HS384` / `HS512` | HMAC | `JwtKey.HmacSecret` |
| `EdDSA` | Ed25519 | `JwtKey.Ed25519Seeded` / `JwtKey.Ed25519Public` |

`JwtAlgorithm` также объявляет варианты JOSE (`RS256`..`ES512`, `None`);
в настоящее время `parse_header` (используемая как в `verify_compact`, так и в
`decode_header_only`) распознаёт `"HS256"`, `"HS384"`, `"HS512"`,
`"EdDSA"` и `"none"` (отклоняя `"none"` с ошибкой `JwtError.AlgNone`,
а нераспознанные заголовки `"RS256"`..`"ES512"` — с ошибкой
`JwtError.AlgorithmMismatch`), тогда как `sign_compact` отклоняет `None` и
нереализованные варианты RSA/ECDSA с ошибкой `JwtError.WrongKeyKind`.

### Гарантии безопасности {#security-posture}

- **`"alg":"none"`** отклоняется безусловно (`JwtError.AlgNone`).
- **Подмена алгоритма** блокируется типизированным перечислением `JwtKey` —
  секрет HMAC не может быть передан там, где ожидается асимметричный ключ.
- **`allowed_algorithms`** обязателен при проверке — приём произвольного
  алгоритма запрещён.
- **Сравнение подписи** выполняется через `constant_time_eq`.
- **Контроль утверждений** — проверка `exp` / `nbf` с настраиваемым допуском
  `clock_skew_sec` относительно `now_unix: Int` по эпохе Unix, а также
  опциональная проверка равенства `iss` / `aud`.

## `cose` — подпись объектов CBOR (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders, CoseError,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

Конверт подписи на базе CBOR, лежащий в основе ключей доступа WebAuthn
(passkeys), CWT (CBOR Web Token, RFC 8392), мобильных водительских
удостоверений mDoc (ISO 18013-5) и токенов OAuth с привязкой DPoP. Поля
`CoseHeaders` приватны; конструируйте заголовки через `CoseHeaders.new(alg)`
и прикрепляйте опциональный идентификатор ключа с помощью `.with_kid(kid_bytes)`.

### Sign1 (один подписывающий) {#sign1-single-signer}

```verum
mount core.security.ecc.ed25519.{Ed25519Seed, Ed25519PublicKey};

fn roundtrip_sign1(
    sk: Ed25519Seed,
    pk: Ed25519PublicKey,
    id_bytes: List<Byte>,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.EdDSA).with_kid(id_bytes);
    let wire = sign1(&headers, payload, external_aad, &CoseKey.Ed25519Seeded(sk))?;
    verify_sign1(wire.as_slice(), external_aad, &CoseKey.Ed25519Verify(pk))
}
```

### Mac0 (MAC для одного получателя) {#mac0-single-recipient-mac}

```verum
fn roundtrip_mac0(
    key: &CoseKey,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.HS256);
    let wire = mac0(&headers, payload, external_aad, key)?;
    verify_mac0(wire.as_slice(), external_aad, key)
}
```

### Сетевой формат {#wire-layout}

```text
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Защищённые заголовки (`{1: alg, [4: kid]}`) сериализуются через
`core.encoding.cbor.encode_canonical`, благодаря чему проверяющий и
подписывающий получают побайтово идентичные входные данные независимо от
порядка вставки ключей в CBOR-карту.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, OtpError, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS, MIN_SECRET_BYTES,
    DEFAULT_SECRET_BYTES, MAX_TOTP_WINDOW,
};
```

### Генерация и проверка {#generate-verify}

`totp` и `totp_verify` принимают секунды эпохи Unix как `UInt64` (а не
`Instant.now()`). При `step_sec == 0` возвращается `OtpError.InvalidStep`, а
`totp_verify` отклоняет отрицательные окна рассинхронизации и окна свыше
`MAX_TOTP_WINDOW` (`100` шагов).

```verum
fn demo_totp(now_unix: UInt64) -> Result<Bool, OtpError> {
    // 32-байтовый общий секрет CSPRNG (ограничен снизу до >= MIN_SECRET_BYTES = 20)
    let secret = generate_secret(DEFAULT_SECRET_BYTES);

    // Шаг 30 секунд, 6-значный код, HMAC-SHA-256 (рекомендуется вместо SHA-1)
    let code = totp(
        secret.as_slice(), now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256,
    )?;

    // Проверка с допуском рассинхронизации часов ±1 шаг (сравнение за постоянное время)
    let ok = totp_verify(
        secret.as_slice(), &code, now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256, 1,
    );
    Result.Ok(ok)
}
```

### QR-код регистрации {#enrollment-qr}

```verum
let uri = provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    DEFAULT_DIGITS, DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&algorithm=SHA256&digits=6&period=30
```

Google Authenticator, Authy, FreeOTP и 1Password считывают этот URI напрямую
при сканировании QR-кода. Вариант `OtpHash.Sha1` доступен для совместимости с
устаревшими аутентификаторами наряду с `OtpHash.Sha256` и `OtpHash.Sha512`.

## `password_hash` — модульный формат PHC {#passwordhash-phc-modular-format}

Протокол `PasswordHasher` предоставляет методы
`hash(&self, password: &[Byte]) -> Result<Text, PasswordHashError>` и
`verify(&self, password: &[Byte], phc_hash: &Text) -> Result<Bool, PasswordHashError>`.
Каждая строка PHC содержит идентификатор алгоритма, проверенные параметры, соль
и тег, а проверка сравнивает теги за постоянное время.

### Поддержка Argon2id {#argon2id-support}

Реализация **Argon2id** (версия `0x13`) по RFC 9106 на чистом Verum поверх
BLAKE2b (RFC 7693) находится в `core.security.kdf.argon2` и реэкспортируется
модулем `core.security.password_hash` (`Argon2idHasher`, `Argon2idProfile`,
`Argon2idParams`, `params_from_profile`, `validate_params`,
`ARGON2_OWASP_MIN_MEMORY_KIB`, `ARGON2_OWASP_MIN_TIME`). Для сырого вывода
ключа с опциональным секретом (pepper) и ассоциированными данными вызывайте
`core.security.kdf.argon2.derive_raw`.

```verum
mount core.security.password_hash.{
    Argon2idHasher, Argon2idProfile, PasswordHasher, PasswordHashError,
};

fn store_and_check(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // Значения по умолчанию OWASP Sensitive: 19 456 КиБ, 2 итерации, 1 полоса, соль 16 Б, тег 32 Б
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    // "$argon2id$v=19$m=19456,t=2,p=1$<salt_b64u>$<tag_b64u>"

    hasher.verify(password, &phc)
}
```

`Argon2idHasher.from_profile(profile)` проверяет параметры профиля на
соответствие минимальным требованиям OWASP и создаёт хешер с 16-байтовой
солью из CSPRNG и 32-байтовым тегом:

| Профиль | Память (КиБ) | Итерации | Параллелизм |
| --- | ---: | ---: | ---: |
| `Argon2idProfile.Sensitive` | 19 456 | 2 | 1 |
| `Argon2idProfile.Interactive` | 65 536 | 3 | 4 |
| `Argon2idProfile.Paranoid` | 262 144 | 8 | 1 |

`Argon2idProfile.Custom { memory_kib, iterations, parallelism }` (или
`Argon2idProfile.custom(memory_kib, iterations, parallelism)`) проверяется по
тем же границам: память `12_288..=4_194_304` КиБ, итерации
`2..=2_147_483_647`, полосы `1..=64` и `memory_kib >= 8 * parallelism`. Значения
вне допустимого диапазона возвращают `PasswordHashError.WeakParameters`. См.
[`core.security.kdf`](/ru/docs/stdlib/security/kdf) для описания `derive_raw` и
полного списка констант параметров.

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS, MAX_PBKDF2_ITERATIONS,
};

fn pbkdf2_roundtrip(password_bytes: &[Byte]) -> Result<Bool, PasswordHashError> {
    let hasher = Pbkdf2Sha256Hasher.with_defaults()
        .with_iterations(600_000_u32);

    let phc: Text = hasher.hash(password_bytes)?;
    // "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

    hasher.verify(password_bytes, &phc)
}
```

| Ограничение | Предел | Действие при выходе за диапазон |
| ----- | ----- | -------------------- |
| Минимум итераций | `MIN_PBKDF2_ITERATIONS` = `100_000_u32` | `PasswordHashError.WeakParameters` |
| Максимум итераций | `MAX_PBKDF2_ITERATIONS` = `10_000_000_u32` | `PasswordHashError.WeakParameters` (проверяется при PHC `verify`; `pbkdf2_hmac_sha256` преобразует превышение максимума при `hash` в `EncodingError`) |
| Байты соли | `>= 8` (по умолчанию `DEFAULT_SALT_BYTES = 16`) | `PasswordHashError.WeakParameters` |
| Байты результата | `>= 16` (по умолчанию `DEFAULT_OUTPUT_BYTES = 32`) | `PasswordHashError.WeakParameters` |

`Argon2idHasher` и `Pbkdf2Sha256Hasher` никогда не понижают стойкость и не
переключают алгоритмы молча: строка PHC с другим идентификатором алгоритма
возвращает `PasswordHashError.UnsupportedBackend`, если число сегментов
совпадает, либо `PasswordHashError.MalformedHash`, если число сегментов с `$`
отличается (`6` сегментов для Argon2id против `5` сегментов для PBKDF2-SHA256).

## `token` — токены сессий, CSRF и числовые коды подтверждения {#token-session-csrf-numeric-verification-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};

// Значение по умолчанию OWASP — URL-безопасный Base64, 256 бит энтропии (32 байта)
let session = generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Шестнадцатеричный токен в нижнем регистре (128 бит энтропии = 16 байт)
let api_key = generate_hex(16);

// Равномерный десятичный код подтверждения (отклоняющая выборка без смещения modulo)
let email_code = generate_numeric(6);

// Сравнение за постоянное время
let ok = compare_tokens(&incoming, &stored_in_db);
```

Все конструкторы запрашивают случайные данные из `core.random.secure` (CSPRNG).
`MIN_TOKEN_BYTES = 16` повышает запросы слишком короткой длины как минимум до
128 бит энтропии. `generate_numeric(digits)` использует отклоняющую выборку
(rejection sampling) поверх равномерного 32-битного числа, благодаря чему каждая
десятичная цифра в каждой позиции равновероятна без смещения от взятия остатка.

## `hpke` — гибридное шифрование с открытым ключом (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation, HpkeError,
};
```

Однонаборная реализация — распространённый профиль HPKE, поддерживаемый всеми
развёртываниями:

| Роль | ID | Значение |
| ---- | -- | ----- |
| KEM | `0x0020` | DHKEM(X25519, HKDF-SHA256) |
| KDF | `0x0001` | HKDF-SHA256 |
| AEAD | `0x0003` | ChaCha20-Poly1305 |
| Режим | `0` | Base |

Используется в ECH (Encrypted ClientHello, TLS 1.3), MLS-сообщениях,
Privacy Pass и Oblivious DoH.

### Отправитель {#sender}

```verum
let (enc, mut ctx) = setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Получатель {#receiver}

```verum
let mut ctx = setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

Порядковые номера монотонно возрастают; переполнение с переносом фатально
согласно RFC 9180 §5.2. Открытый текст никогда не раскрывается при ошибке
расшифровки AEAD.

## `merkle` — двоичное дерево Меркла (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Каждый лист связывается обязательством со своими исходными байтами и позицией.
Проверяющий использует аутентифицированный корень и размер дерева для проверки
доказательства включения.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Чтобы передать доказательство, вызовите `proof.into_siblings()`. Результат
содержит 32-байтовые сестринские хеши SHA-256 в порядке от листа к корню.
Восстановите доказательство через `InclusionProof.from_siblings(siblings)` и
проверьте его по аутентифицированному корню, размеру дерева, индексу листа и
исходным байтам листа. Лишний или отсутствующий сестринский узел приводит к
отказу проверки.

Для журнала только с добавлением (append-only) функция
`core.security.transparency_log.consistency_proof` строит путь между двумя
размерами префикса, включая исторический заголовок дерева.
`verify_consistency` проверяет этот путь по обоим переданным заголовкам. Она
отклоняет некорректные длины хешей, изменившиеся корни для непустых префиксов
и лишние сестринские узлы. Проверьте подпись каждого заголовка по ожидаемому
ключу оператора, прежде чем доверять ему. [RFC 9162, доказательства согласованности Меркла](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Доменно-разделённое хеширование {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

Байты-префиксы 0x00 / 0x01 предотвращают коллизии второго прообраза между
листьями и внутренними узлами (Halevi-Krawczyk, 1997).

Для записей Rekor v1 метод `core.security.sigstore.entry_id.RekorEntryId.parse`
принимает 64-символьный шестнадцатеричный хеш листа с опциональным
16-символьным шестнадцатеричным префиксом идентификатора дерева. Его метод
`decode_body` возвращает декодированные байты, если совпадает их хеш листа.
Чтобы подтвердить включение, проверьте путь аудита по аутентифицированной
контрольной точке (checkpoint).

### Обработка нечётного числа листьев {#odd-leaf-handling}

Когда на уровне нечётное число элементов, последний элемент переносится на
следующий уровень без изменений — это соответствует RFC 6962 и устраняет
коллизию дублирования семейства Bitcoin (CVE-2012-2459), при которой два
различных дерева могли давать один и тот же корневой хеш.

## Ответы Sigstore {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` принимает срез
байтов, содержащий ответ Fulcio v2. Она принимает один встроенный (embedded)
или отсоединённый (detached) вариант SCT и возвращает каждый PEM-сертификат в
виде DER в переданном порядке. Отсоединённый вариант также возвращает
декодированные байты `signedCertificateTimestamp` в `scts_raw`. Встроенные
метки времени остаются в сертификате. Парсер проверяет ограничение в 256 КиБ,
UTF-8, дублирующиеся ключи JSON, а также метку и число блоков PEM в каждом
элементе массива. `P256PublicKey` предоставляет свою кодировку SEC 1 через
`into_bytes()`. Вспомогательные функции открытого ключа и доказательства
владения (proof-of-possession) Fulcio возвращают `Result`, чтобы вызывающий код
мог распространить ошибку операции с ключом P-256.

`core.security.sigstore.rekor.parse_log_entry_response` принимает список байтов,
содержащий одну запись Rekor v1. Она сверяет UUID с точным декодированным
телом и сохраняет исходное тело в Base64 и подписанную метку времени записи
(SET). Декодируются типы `hashedrekord` 0.0.1, `intoto` 0.0.2 и `dsse` 0.0.1.
Другие виды и версии сохраняют свой исходный JSON в `EntryBody.Raw`.
Разобранный дайджест предоставляет алгоритм и шестнадцатеричную строку через
`algorithm()` и `hex()`. `EntryBody` реализует `PartialEq`. Его вариант `Raw`
сравнивает сохранённый JSON структурно.

`core.security.sigstore.rekor.verify_inclusion_proof` проверяет принадлежность
по локальному для шарда индексу доказательства. Запись также несёт свой
подписанный виртуальный индекс в журнале. Аутентифицируйте контрольную точку
и SET, чтобы использовать результат в качестве подписанного свидетельства
журнала.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`
конструирует контрольную точку Rekor из аутентифицированных метаданных шарда.
Нешардированный журнал начинается с нуля. Доказательство на позиции 2 в шарде,
начинающемся с 1000, должно сопровождать подписанную запись с индексом 1002.
Верификатор требует тот же журнал, размер дерева и корень, проверяет
подписанную метку времени записи и пересчитывает путь Меркла. Недопустимые
хеши и непредставимые диапазоны индексов возвращают `None`.

`IdentityMatcher.matches(subject)` проверяет точное совпадение субъекта, шаблон
glob или домен. Символ `?` в шаблоне glob соответствует одному скаляру Unicode.
Домен сопоставляется с именем хоста URI субъекта HTTP или HTTPS либо с доменом
субъекта электронной почты. Сведения о пользователе в URL, пути, параметры
запроса и фрагменты не задают имя хоста. Текущее расширение издателя OIDC в
Fulcio кодирует одну строку DER UTF8String. Если сертификат также несёт
устаревшее расширение издателя, их текст должен совпадать.

Создавайте входные данные верификатора с помощью
`ExpectedIdentity.new(issuer, matcher)` и
`SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`.
`RekorClientConfig.new(base_url, public_key, log_id_hex)` принимает ключ P-256
и идентификатор журнала из доверенных метаданных вызывающей стороны и проверяет
32-байтовую кодировку идентификатора. Идентификатор журнала и SET используют
точные зафиксированные байты.

Разобранный `X509Certificate` предоставляет исходные байты через неизменяемые
срезы. `der_bytes()` возвращает весь сертификат, `tbs_der_bytes()` возвращает
полный DER-кодированный `TBSCertificate`, подписанный издателем, а
`signature_bytes()` возвращает октеты подписи после счётчика неиспользуемых бит
в `BIT STRING`. Каждый срез заимствует свой сертификат. Верификаторы могут
сравнивать или хешировать исходные байты без повторного кодирования
сертификата.

`validate_chain` принимает сначала сертификат конечной сущности, затем
промежуточные сертификаты и опционально якорь доверия. Пустой путь или путь,
содержащий только доверенный якорь, возвращает `ChainError.EmptyChain`.
`TrustStore.contains` сравнивает закодированное имя субъекта и открытый ключ.
Неизвестный издатель, лист до начала периода действия и просроченный лист
порождают отдельные ошибки.

Ограничения DNS-имён используют разрешённые и исключённые поля
`GeneralSubtrees` в сертификате. Сопоставление нечувствительно к регистру ASCII и
учитывает границы меток. Исключённое поддерево также исключает своих потомков.
Подписи сертификатов Ed25519 проверяются напрямую через реализацию RFC 8032 на
чистом Verum в `core.security.ecc.ed25519` (арифметика в стиле ref10 над
GF(2^255 − 19) со строгими проверками канонического кодирования и малого
порядка) без внешней библиотеки или отдельного хост-интринсика.

## Дополнительное чтение {#further-reading}

- [`hash`](/ru/docs/stdlib/hash) — базовые примитивы SHA / CRC и
  некриптографических отпечатков.
- [`ecc`](/ru/docs/stdlib/security/ecc) — кривые Ed25519 / X25519 / P-256, на
  которых строятся эти примитивы.
- [encoding/cbor](/ru/docs/stdlib/encoding) + [encoding/jcs](/ru/docs/stdlib/encoding)
  — уровни сериализации, поверх которых работают COSE и подписанный JCS JSON.
