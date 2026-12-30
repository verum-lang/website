---
sidebar_position: 15
title: "Примітиви автентифікації"
description: "JWT, COSE, TOTP/HOTP, хешування паролів (Argon2id та PBKDF2), генерація токенів, HPKE та дерева Меркла"
status: partial
status_detail: "Кільце 5 (domain) і Кільце 5.5 (верифікатори ланцюга постачання). Набори тестів відповідності в інтерпретаторі проходять для core-tests/security/{jwt, cose, otp, password_hash, token, hpke, merkle, transparency_log}, sigstore/{attestation, checkpoint, entry_id, fulcio, types, verify}, tuf/{canonical, repository, role_verify} та підмодулів x509; паритет нативного AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "0d8e681389a157b8"
slug: "/uk/docs/stdlib/security/auth-primitives"
---

# Примітиви автентифікації `core.security` {#core-security-auth-primitives}

**Кільце 5 (`domain`) — Високорівневі примітиви автентифікації, підписування, хешування паролів та криптографічних зобов'язань**

Високорівневі примітиви автентифікації та авторизації, побудовані поверх
низькорівневої криптографії. Кожен вебсервіс, мобільний застосунок і процес
двофакторної автентифікації (2FA) спирається на один із них.

## Огляд {#at-a-glance}

| Модуль | Формат | Типове застосування |
| ------ | ------ | ------------------- |
| `jwt` | На основі JSON | Bearer-токени API, OAuth/OIDC |
| `cose` | На основі CBOR | Ключі доступу WebAuthn (passkeys), CWT, mDoc |
| `otp` | Цифровий рядок | Коди 2FA / підтвердження електронної пошти |
| `password_hash` | Рядок PHC | Зберігання паролів облікових записів користувачів |
| `token` | Текст/байти | Ідентифікатори сесій, CSRF-токени, API-ключі |
| `hpke` | Двійковий конверт | ECH, MLS, Privacy Pass |
| `merkle` | Хеш-дерево | Журнали прозорості, Sigstore, TUF |

## Швидкий старт {#quick-start}

Підпишіть і перевірте компактний HS256 JWT із явним переліком дозволених алгоритмів:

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

### Підписування {#sign}

```verum
fn issue_token(secret_bytes: List<Byte>, claims_json: &Text) -> Result<Text, JwtError> {
    let key = JwtKey.HmacSecret(secret_bytes);
    let header = JwtHeader.new(JwtAlgorithm.HS256)
        .with_kid(Text.from("k1"));
    sign_compact(&header, claims_json, &key)
}
```

### Перевірка {#verify}

`VerifyOptions` відкриває свої п'ять полів конфігурації як публічні
(`allowed_algorithms`, `expected_iss`, `expected_aud`, `now_unix`,
`clock_skew_sec`) поряд з ергономічними конструкторами: створюйте його за допомогою
`VerifyOptions.new(allowed_algorithms, now_unix, clock_skew_sec)` —
передаючи секунди епохи Unix як `Int` — та ланцюжково викликайте `.with_iss(...)` і
`.with_aud(...)` за потреби:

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

Використовуйте `decode_header_only(&token)`, коли потрібно оглянути `header.key_id()`
або `header.algorithm()` для вибору ключа перевірки перед викликом
`verify_compact` (ніколи не довіряйте неперевіреному заголовку). Отримуйте доступ до
перевірених тверджень (claims) через `parsed.claims()`. Токени, що перевищують
`MAX_JWT_TOKEN_BYTES` (64 КіБ), відхиляються з `JwtError.TokenTooLong` ще до розбору.

### Підтримувані алгоритми {#supported-algorithms}

| ID | Тип | Ключ |
| -- | ---- | --- |
| `HS256` / `HS384` / `HS512` | HMAC | `JwtKey.HmacSecret` |
| `EdDSA` | Ed25519 | `JwtKey.Ed25519Seeded` / `JwtKey.Ed25519Public` |

`JwtAlgorithm` також оголошує варіанти JOSE (`RS256`..`ES512`, `None`);
наразі `parse_header` (яка використовується як у `verify_compact`, так і в
`decode_header_only`) розпізнає `"HS256"`, `"HS384"`, `"HS512"`,
`"EdDSA"` і `"none"` (відхиляючи `"none"` із `JwtError.AlgNone`,
а нерозпізнані заголовки `"RS256"`..`"ES512"` — із
`JwtError.AlgorithmMismatch`), тоді як `sign_compact` відхиляє `None` і
нереалізовані варіанти RSA/ECDSA з `JwtError.WrongKeyKind`.

### Профіль безпеки {#security-posture}

- **`"alg":"none"`** безумовно відхиляється (`JwtError.AlgNone`).
- **Плутанина алгоритмів** блокується типізованим переліком `JwtKey` —
  секрет HMAC не може пройти там, де очікується асиметричний ключ.
- **`allowed_algorithms`** є обов'язковим під час перевірки — довільний
  вибір алгоритму заборонено.
- **Порівняння підпису** через `constant_time_eq`.
- **Перевірка тверджень** — `exp` / `nbf` із налаштовуваним допуском
  `clock_skew_sec` відносно епохи Unix `now_unix: Int`, а також необов'язкові
  перевірки рівності `iss` / `aud`.

## `cose` — підписування об'єктів CBOR (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders, CoseError,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

Конверт підписування на основі CBOR, що лежить в основі ключів доступу WebAuthn (passkeys),
CWT (CBOR Web Token, RFC 8392), мобільних водійських посвідчень mDoc
(ISO 18013-5) і токенів OAuth із прив'язкою DPoP. Поля `CoseHeaders` є
приватними; конструюйте заголовки через `CoseHeaders.new(alg)` і додавайте
необов'язковий ідентифікатор ключа за допомогою `.with_kid(kid_bytes)`.

### Sign1 (один підписувач) {#sign1-single-signer}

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

### Mac0 (MAC для одного отримувача) {#mac0-single-recipient-mac}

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

### Дротова структура {#wire-layout}

```text
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Захищені заголовки (`{1: alg, [4: kid]}`) серіалізуються через
`core.encoding.cbor.encode_canonical`, тож перевіряльник і підписувач бачать
побайтово ідентичні вхідні дані незалежно від порядку вставлення ключів карти CBOR.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, OtpError, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS, MIN_SECRET_BYTES,
    DEFAULT_SECRET_BYTES, MAX_TOTP_WINDOW,
};
```

### Генерація та перевірка {#generate-verify}

`totp` і `totp_verify` приймають секунди епохи Unix як `UInt64` (а не
`Instant.now()`). Значення `step_sec == 0` повертає `OtpError.InvalidStep`, а
`totp_verify` відхиляє від'ємні вікна розсинхронізації або вікна понад
`MAX_TOTP_WINDOW` (`100` кроків).

```verum
fn demo_totp(now_unix: UInt64) -> Result<Bool, OtpError> {
    // 32-байтовий спільний секрет із CSPRNG (обмежений знизу MIN_SECRET_BYTES = 20)
    let secret = generate_secret(DEFAULT_SECRET_BYTES);

    // 30-секундний крок, 6-значний код, HMAC-SHA-256 (рекомендовано замість SHA-1)
    let code = totp(
        secret.as_slice(), now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256,
    )?;

    // Перевірка з допуском відхилення годинника ±1 крок (порівняння за сталий час)
    let ok = totp_verify(
        secret.as_slice(), &code, now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256, 1,
    );
    Result.Ok(ok)
}
```

### QR-код для підключення {#enrollment-qr}

```verum
let uri = provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    DEFAULT_DIGITS, DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&algorithm=SHA256&digits=6&period=30
```

Google Authenticator, Authy, FreeOTP та 1Password напряму споживають цей URI
через сканування QR-коду. `OtpHash.Sha1` доступний для сумісності зі
старими автентифікаторами поряд з `OtpHash.Sha256` і `OtpHash.Sha512`.

## `password_hash` — модульний формат PHC {#passwordhash-phc-modular-format}

Протокол `PasswordHasher` надає `hash(&self, password: &[Byte]) -> Result<Text, PasswordHashError>`
та `verify(&self, password: &[Byte], phc_hash: &Text) -> Result<Bool, PasswordHashError>`.
Кожен рядок PHC містить ідентифікатор алгоритму, перевірені параметри,
сіль і тег, а перевірка порівнює теги за сталий час.

### Підтримка Argon2id {#argon2id-support}

Реалізація RFC 9106 **Argon2id** (версія `0x13`) на чистому Verum на основі
RFC 7693 BLAKE2b міститься в `core.security.kdf.argon2` і повторно експортується
з `core.security.password_hash` (`Argon2idHasher`, `Argon2idProfile`,
`Argon2idParams`, `params_from_profile`, `validate_params`,
`ARGON2_OWASP_MIN_MEMORY_KIB`, `ARGON2_OWASP_MIN_TIME`). Для сирого виведення
ключів із необов'язковим секретом (pepper) та асоційованими даними викликайте
`core.security.kdf.argon2.derive_raw`.

```verum
mount core.security.password_hash.{
    Argon2idHasher, Argon2idProfile, PasswordHasher, PasswordHashError,
};

fn store_and_check(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // Типові налаштування OWASP Sensitive: 19 456 КіБ, 2 ітерації, 1 лінія, сіль 16 Б, тег 32 Б
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    // "$argon2id$v=19$m=19456,t=2,p=1$<salt_b64u>$<tag_b64u>"

    hasher.verify(password, &phc)
}
```

`Argon2idHasher.from_profile(profile)` перевіряє параметри профілю
на відповідність мінімальним вимогам OWASP і конструює гешер із 16-байтовою
сіллю CSPRNG та 32-байтовим тегом:

| Профіль | Пам'ять (КіБ) | Ітерації | Паралелізм |
| --- | ---: | ---: | ---: |
| `Argon2idProfile.Sensitive` | 19,456 | 2 | 1 |
| `Argon2idProfile.Interactive` | 65,536 | 3 | 4 |
| `Argon2idProfile.Paranoid` | 262,144 | 8 | 1 |

`Argon2idProfile.Custom { memory_kib, iterations, parallelism }` (або
`Argon2idProfile.custom(memory_kib, iterations, parallelism)`) перевіряється
за тими самими межами: пам'ять `12_288..=4_194_304` КіБ,
`2..=2_147_483_647` ітерацій, `1..=64` ліній і
`memory_kib >= 8 * parallelism`. Значення поза діапазоном повертають
`PasswordHashError.WeakParameters`. Див.
[`core.security.kdf`](/uk/docs/stdlib/security/kdf) щодо `derive_raw` і
повного набору констант параметрів.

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

| Межа | Ліміт | Дія поза діапазоном |
| ----- | ----- | -------------------- |
| Мінімум ітерацій | `MIN_PBKDF2_ITERATIONS` = `100_000_u32` | `PasswordHashError.WeakParameters` |
| Максимум ітерацій | `MAX_PBKDF2_ITERATIONS` = `10_000_000_u32` | `PasswordHashError.WeakParameters` (застосовується під час PHC `verify`; `pbkdf2_hmac_sha256` відображає порушення верхньої межі під час `hash` на `EncodingError`) |
| Довжина солі | `>= 8` (типово `DEFAULT_SALT_BYTES = 16`) | `PasswordHashError.WeakParameters` |
| Довжина виходу | `>= 16` (типово `DEFAULT_OUTPUT_BYTES = 32`) | `PasswordHashError.WeakParameters` |

`Argon2idHasher` та `Pbkdf2Sha256Hasher` ніколи мовчки не знижують рівень захисту і не
перемикають алгоритми: рядок PHC з іншим ідентифікатором алгоритму
повертає `PasswordHashError.UnsupportedBackend`, коли кількість сегментів
збігається, або `PasswordHashError.MalformedHash`, коли кількість `$`-сегментів
відрізняється (`6` сегментів для Argon2id проти `5` сегментів для PBKDF2-SHA256).

## `token` — токени сесій / CSRF / числові коди підтвердження {#token-session-csrf-numeric-verification-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};

// Типовий варіант за OWASP — URL-безпечний Base64, 256 бітів ентропії (32 байти)
let session = generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Шістнадцятковий токен у нижньому регістрі (128 бітів ентропії = 16 байтів)
let api_key = generate_hex(16);

// Рівномірний десятковий код підтвердження (відхилювальна вибірка для усунення зміщення за модулем)
let email_code = generate_numeric(6);

// Порівняння за сталий час
let ok = compare_tokens(&incoming, &stored_in_db);
```

Усі конструктори черпають дані з `core.random.secure` (CSPRNG).
`MIN_TOKEN_BYTES = 16` піднімає запити меншої байтової довжини до 128 бітів
ентропії. `generate_numeric(digits)` використовує відхилювальну вибірку над
32-бітовим рівномірним вибором, тож кожна десяткова цифра на кожній позиції має
однакову ймовірність без зміщення за модулем.

## `hpke` — гібридне шифрування з відкритим ключем (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation, HpkeError,
};
```

Однонабірна реалізація — поширений профіль HPKE, який підтримує
кожне розгортання:

| Роль | ID | Значення |
| ---- | -- | ----- |
| KEM | `0x0020` | DHKEM(X25519, HKDF-SHA256) |
| KDF | `0x0001` | HKDF-SHA256 |
| AEAD | `0x0003` | ChaCha20-Poly1305 |
| Режим | `0` | Base |

Використовується в ECH (Encrypted ClientHello, TLS 1.3), обміні повідомленнями MLS,
Privacy Pass та Oblivious DoH.

### Відправник {#sender}

```verum
let (enc, mut ctx) = setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Отримувач {#receiver}

```verum
let mut ctx = setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

Порядкові номери монотонно зростають; переповнення є фатальним
згідно з RFC 9180 §5.2. Відкритий текст ніколи не розкривається в разі збою
розшифрування AEAD.

## `merkle` — двійкове дерево Меркла (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Кожен лист прив'язується до своїх початкових байтів і позиції. Верифікатор
використовує автентифікований корінь і розмір дерева для перевірки доведення
належності (inclusion proof).

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Щоб передати доведення, викличте `proof.into_siblings()`. Результат містить
32-байтові сестринські хеші SHA-256 у порядку від листа до кореня. Відновіть
доведення через `InclusionProof.from_siblings(siblings)` і перевірте його за
автентифікованим коренем, розміром дерева, індексом листа й початковими байтами
листа. Зайвий або відсутній сестринський вузол призводить до провалу перевірки.

Для журналу з дописуванням лише в кінець `core.security.transparency_log.consistency_proof`
будує шлях між двома розмірами префіксів, включно з історичним заголовком (head).
`verify_consistency` перевіряє цей шлях щодо обох переданих заголовків дерева.
Вона відхиляє некоректну довжину хешів, змінені корені для непорожніх префіксів
і зайві сестринські вузли. Перевіряйте підпис кожного заголовка за очікуваним ключем
оператора, перш ніж довіряти йому. [RFC 9162, доведення узгодженості Меркла](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Хешування з розділенням доменів {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

Префіксні байти 0x00 / 0x01 запобігають колізіям другого прообразу
між листами та внутрішніми вузлами (Halevi–Krawczyk 1997).

Для записів Rekor v1 функція `core.security.sigstore.entry_id.RekorEntryId.parse`
приймає 64-символьний шістнадцятковий хеш листа з необов'язковим 16-символьним
шістнадцятковим префіксом ID дерева. Її метод `decode_body` повертає декодовані
байти, коли їхній хеш листа збігається. Щоб підтвердити належність, перевірте
шлях аудиту за автентифікованою контрольною точкою.

### Обробка непарної кількості листів {#odd-leaf-handling}

Коли на рівні є непарна кількість елементів, останній елемент
піднімається на наступний рівень без змін — це відповідає RFC 6962 і
дозволяє уникнути колізії дублювання з родини Bitcoin (CVE-2012-2459),
коли два різні дерева могли хешуватися в той самий корінь.

## Відповіді Sigstore {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` приймає зріз
байтів із відповіддю Fulcio v2. Вона приймає один вбудований або відокремлений
варіант SCT і повертає кожен сертифікат PEM у форматі DER у переданому порядку.
Відокремлений варіант також повертає декодовані байти `signedCertificateTimestamp`
у `scts_raw`. Вбудовані мітки часу залишаються в сертифікаті. Парсер
перевіряє обмеження 256 КіБ, UTF-8, дублікати ключів JSON, а також мітку й кількість
блоків PEM у кожному елементі масиву. `P256PublicKey` надає своє кодування SEC 1 через
`into_bytes()`. Допоміжні функції відкритого ключа та доведення володіння Fulcio
повертають `Result`, щоб викликачі могли поширювати збій операції з ключем P-256.

`core.security.sigstore.rekor.parse_log_entry_response` приймає список байтів,
що містить один запис Rekor v1. Вона звіряє UUID із точним декодованим тілом
та зберігає початкове тіло Base64 і підписану мітку часу запису (SET).
Вона декодує `hashedrekord` 0.0.1, `intoto` 0.0.2 та `dsse` 0.0.1. Інші види
й версії зберігають свій початковий JSON у `EntryBody.Raw`. Розібраний дайджест
надає свій алгоритм і шістнадцятковий рядок через `algorithm()` та `hex()`.
`EntryBody` реалізує `PartialEq`. Його варіант `Raw` порівнює збережений
JSON структурно.

`core.security.sigstore.rekor.verify_inclusion_proof` перевіряє належність за
локальним для шарда індексом доведення. Запис також несе свій підписаний
віртуальний індекс журналу. Автентифікуйте контрольну точку й SET, щоб
використовувати результат як підписаний доказ журналу.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`
конструює контрольну точку Rekor з автентифікованих метаданих шарда. Нешардований
журнал починається з нуля. Доведення на позиції 2 у шарді, що починається з 1000, має
супроводжувати підписаний запис за індексом 1002. Верифікатор вимагає той самий
журнал, розмір дерева та корінь, перевіряє підписану мітку часу запису й повторно
обчислює шлях Меркла. Некоректні хеші та непредставні діапазони індексів повертають `None`.

`IdentityMatcher.matches(subject)` перевіряє точний суб'єкт, glob-шаблон або домен.
Символ `?` у glob-шаблоні зіставляється з одним скаляром Unicode. Домен зіставляється
з хостом HTTP- або HTTPS-URI суб'єкта чи доменом електронної пошти суб'єкта. Інформація
про користувача в URL, шляхи, параметри запиту та фрагменти не задають хост. Поточне
розширення OIDC-видавця Fulcio кодує один `UTF8String` DER. Коли сертифікат також
містить застаріле розширення видавця, їхній текст повинен збігатися.

Створюйте вхідні дані верифікатора за допомогою `ExpectedIdentity.new(issuer, matcher)` і
`SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`.
`RekorClientConfig.new(base_url, public_key, log_id_hex)` приймає ключ P-256
і ідентифікатор журналу з довірених метаданих викликача та перевіряє
32-байтове кодування ідентифікатора. Ідентифікатор журналу та SET використовують точно
записані байти.

Розібраний `X509Certificate` відкриває початкові байти через незмінні зрізи.
`der_bytes()` повертає весь сертифікат, `tbs_der_bytes()` повертає повний
DER-кодований `TBSCertificate`, підписаний видавцем, а `signature_bytes()`
повертає октети підпису після лічильника невикористаних бітів у `BIT STRING`. Кожен зріз
позичає свій сертифікат. Верифікатори можуть порівнювати або хешувати початкові байти
без повторного кодування сертифіката.

`validate_chain` приймає спочатку кінцевий сертифікат, потім усі проміжні та, за
потреби, якір довіри. Порожній ланцюжок або ланцюжок, що містить лише довірений якір,
повертає `ChainError.EmptyChain`. `TrustStore.contains` порівнює закодоване ім'я суб'єкта
та відкритий ключ. Невідомий видавець, сертифікат до початку терміну дії та прострочений
сертифікат дають різні помилки.

Обмеження DNS-імен використовують поля дозволених і виключених `GeneralSubtrees`
у сертифікаті. Зіставлення нечутливе до регістру ASCII та поважає межі міток.
Виключене піддерево також виключає всіх своїх нащадків.
Підписи сертифікатів Ed25519 перевіряються безпосередньо через реалізацію RFC 8032 на
чистому Verum у `core.security.ecc.ed25519` (арифметика `GF(2^255 − 19)` у стилі ref10
зі суворою перевіркою канонічного кодування та підгруп малого порядку), без потреби в жодній
зовнішній бібліотеці чи окремому хостовому інтринсику.

## Додаткові матеріали {#further-reading}

- [`hash`](/uk/docs/stdlib/hash) — базові примітиви SHA / CRC /
  некриптографічних відбитків.
- [`ecc`](/uk/docs/stdlib/security/ecc) — криві Ed25519 / X25519 / P-256,
  на яких будуються ці примітиви.
- [encoding/cbor](/uk/docs/stdlib/encoding) + [encoding/jcs](/uk/docs/stdlib/encoding)
  — шари серіалізації, поверх яких працюють COSE та JSON із підписом JCS.
