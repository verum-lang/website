---
title: "Примітиви автентифікації"
description: "JWT, COSE, TOTP/HOTP, хешування паролів, генерація токенів, дерева Меркла"
locale: "uk"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "94c9954d18e235d0"
slug: "/uk/docs/stdlib/security/auth-primitives"
---

# Примітиви автентифікації `core.security` {#core-security-auth-primitives}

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

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, VerifyOptions,
    sign_compact, verify_compact,
};
```

### Підписання {#sign}

```verum
let key = JwtKey.HmacSecret(secret_bytes);
let header = JwtHeader.new(JwtAlgorithm.HS256)
    .with_kid(Text.from("k1"));
let token = jwt.sign_compact(&header, &claims_json, &key)?;
```

### Перевірка {#verify}

```verum
let opts = VerifyOptions {
    allowed_algorithms: [JwtAlgorithm.HS256],
    expected_iss: Some(Text.from("acme")),
    expected_aud: None,
    now_unix: Instant.now(),
    clock_skew_sec: 5,
};
let parsed = jwt.verify_compact(&token, &key, &opts)?;
```

### Підтримувані алгоритми {#supported-algorithms}

| ID | Різновид | Ключ |
| -- | -------- | ---- |
| HS256 / HS384 / HS512 | HMAC | `JwtKey.HmacSecret` |
| EdDSA | Ed25519 | `JwtKey.Ed25519Seeded` / `Ed25519Public` |

### Підхід до безпеки {#security-posture}

- **`"alg":"none"`** відхиляється безумовно (обхід CVE-2015-2951
  неможливо увімкнути повторно).
- **Підміну алгоритму (algorithm confusion)** заблоковано типізованим переліком `JwtKey` —
  секрет HMAC не може пройти там, де очікується асиметричний ключ.
- **`allowed_algorithms`** є обов’язковим під час перевірки — шаблонна
  політика «приймати все, що заявляє токен» не підтримується.
- **Порівняння підписів** виконується через `constant_time_eq`.
- **Перевірка тверджень (claims)** — `exp` / `nbf` із налаштовним
  допуском розсинхронізації годинника, необов’язкова перевірка рівності `iss` / `aud`.

## `cose` — підписання об’єктів CBOR (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

Конверт підписання на основі CBOR, що лежить в основі ключів доступу WebAuthn, CWT
(CBOR Web Token, RFC 8392), мобільних водійських посвідчень mDoc
(ISO 18013-5) та токенів OAuth із прив’язкою DPoP.

### Sign1 (один підписувач) {#sign1-single-signer}

```verum
let wire = cose.sign1(
    &CoseHeaders { alg: CoseAlg.EdDSA, kid: Some(id_bytes) },
    payload, external_aad, &CoseKey.Ed25519Seeded(sk),
)?;

// Перевірка на стороні співрозмовника.
let payload = cose.verify_sign1(
    &wire, external_aad, &CoseKey.Ed25519Verify(pk),
)?;
```

### Mac0 (MAC для одного отримувача) {#mac0-single-recipient-mac}

```verum
let wire = cose.mac0(
    &CoseHeaders { alg: CoseAlg.HS256, kid: None },
    payload, external_aad, &key,
)?;

let payload = cose.verify_mac0(&wire, external_aad, &key)?;
```

### Формат передавання {#wire-layout}

```
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Захищені заголовки (`{1: alg, [4: kid]}`) серіалізуються через
`cbor.encode_canonical`, тож верифікатор і підписувач бачать побайтово
ідентичні вхідні дані незалежно від порядку вставлення ключів у CBOR-відображенні.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS,
};
```

### Генерація + перевірка {#generate-verify}

```verum
// Спільний секрет завдовжки 32 байти.
let secret = otp.generate_secret(otp.DEFAULT_SECRET_BYTES);

// Класичний крок 30 с, 6-значний код, SHA-256 (рекомендовано замість SHA-1).
let code = otp.totp(
    secret.as_slice(), Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256,
)?;

// Перевірка з допуском ±1 крок на розбіжність годинників.
let ok = otp.totp_verify(
    secret.as_slice(), &candidate, Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256, 1,
);
```

Перевірка використовує `constant_time_eq` — час виконання для хибного коду
не відрізняється від часу виконання для правильного коду.

### QR-код для налаштування {#enrollment-qr}

```verum
let uri = otp.provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    otp.DEFAULT_DIGITS, otp.DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&...
```

Google Authenticator, Authy, FreeOTP та 1Password приймають цей
URI безпосередньо через сканування QR-коду.

### Рівномірність цифр {#digit-uniformity}

`generate_numeric(digits)` використовує вибірку з відхиленням (rejection sampling)
над рівномірним 32-бітним значенням, щоб усунути зміщення за модулем — кожна
цифра на кожній позиції рівноймовірна, навіть для абеток, розмір яких не є
степенем 10.

## `password_hash` — модульний формат PHC {#passwordhash-phc-modular-format}

Протокол `PasswordHasher` надає методи `hash` і `verify`. Обирайте
реалізацію явно. Рядок PHC зберігає ідентифікатор алгоритму,
параметри, сіль (salt) та тег.

### Підтримка Argon2id {#argon2id-support}

**Verum не може створювати або перевіряти хеші Argon2id.** Бібліотека надає
`Argon2idHasher` і перевіряє його конфігурацію. Функція виведення
повертає `PasswordHashError.UnsupportedBackend` для коректних вхідних даних.
Отже, конструювання хешера або перевірка профілю нічого не говорить про
доступність алгоритму виведення. Трактуйте цю помилку як недоступну
операцію. Невідповідність пароля повернула б `Result.Ok(false)`.

`Argon2idHasher.from_profile` перевіряє такі параметри:

| Профіль | Пам’ять (KiB) | Ітерації | Паралелізм |
| --- | ---: | ---: | ---: |
| `Sensitive` | 19,456 | 2 | 1 |
| `Interactive` | 65,536 | 3 | 4 |
| `Paranoid` | 262,144 | 8 | 1 |

Профіль `Custom` приймає `memory_kib`, `iterations` і `parallelism`.
Валідатор приймає від 12 288 до 4 194 304 KiB пам’яті, від 2 до 2 147 483 647
ітерацій і від 1 до 64 потоків (lanes). Пам’ять також має становити щонайменше
вісім KiB на потік. Значення поза межами діапазону дають `PasswordHashError.WeakParameters`.
Некоректний рядок PHC може завершитися помилкою під час розбору ще до запуску виведення.

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS,
};
```

```verum
let hasher = Pbkdf2Sha256Hasher.with_defaults()
    .with_iterations(600_000);   // NIST SP 800-63B 2024

let phc: Text = hasher.hash(password_bytes)?;
// "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

let ok = hasher.verify(password_bytes, &phc)?;
```

| Межа | Мінімум / поріг | Дія при порушенні |
| ---- | --------------- | ----------------- |
| Ітерації | `MIN_PBKDF2_ITERATIONS` = 100,000 | `WeakParameters` |
| Байти солі | 8 | `WeakParameters` |
| Вихідні байти | 16 | `WeakParameters` |
| Верхня межа ітерацій | `MAX_PBKDF2_ITERATIONS` = 10,000,000 | `WeakParameters` |

Явний вибір `Pbkdf2Sha256Hasher` використовує реалізацію PBKDF2.
Операція Argon2id ніколи не перемикає алгоритми при помилці.

Будь-яка конфігурація нижче порога відхиляється під час хешування — без
тихого відкату. Рядок PHC містить усі параметри, тому перевірка не потребує
побічних відомостей про те, з якими налаштуваннями було створено хешер.

## `token` — токени сесій / CSRF / OTP {#token-session-csrf-otp-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};
```

```verum
// Типове значення OWASP — URL-безпечний base64, 256 біт ентропії.
let session = token.generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Hex зручніший для журналів.
let api_key = token.generate_hex(16);

// Перевірка за час, незалежний від збігу початкових байтів.
let ok = token.compare_tokens(&incoming, &stored_in_db);
```

Усі конструктори проходять через `fill_secure` (CSPRNG); без відкату
до слабкого PRNG. `MIN_TOKEN_BYTES = 16` обмежує знизу будь-який випадковий
запит короткого токена до 128 біт ентропії.

## `hpke` — гібридне шифрування з відкритим ключем (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation,
};
```

Реалізація з одним набором алгоритмів — поширений профіль HPKE, який
підтримує кожне розгортання:

| Роль | ID | Значення |
| ---- | -- | -------- |
| KEM | 0x0020 | DHKEM(X25519, HKDF-SHA256) |
| KDF | 0x0001 | HKDF-SHA256 |
| AEAD | 0x0003 | ChaCha20-Poly1305 |
| Режим | 0 | Base |

Використовується в ECH (Encrypted ClientHello, TLS 1.3), обміні повідомленнями MLS,
Privacy Pass, Oblivious DoH.

### Відправник {#sender}

```verum
let (enc, mut ctx) = hpke.setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Отримувач {#receiver}

```verum
let mut ctx = hpke.setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

Номери послідовності монотонно зростають; переповнення є фатальним
згідно з RFC 9180 §5.2. Відкритий текст ніколи не розкривається при
помилці відкриття AEAD.

## `merkle` — двійкове дерево Меркла (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Кожен листок фіксує свої початкові байти та позицію. Верифікатор використовує
автентифікований корінь і розмір дерева для перевірки доведення включення.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Щоб передати доведення, викличте `proof.into_siblings()`. Результат містить
32-байтні хеші SHA-256 сусідніх вузлів у порядку від листка до кореня. Відновіть
доведення через `InclusionProof.from_siblings(siblings)` і перевірте його відносно
автентифікованого кореня, розміру дерева, індексу листка та початкових байтів листка.
Зайвий або відсутній сусідній вузол призводить до провалу перевірки.

Для журналу з дописуванням лише в кінець `core.security.transparency_log.consistency_proof`
створює шлях між двома розмірами префікса, включно з історичним заголовком (head).
`verify_consistency` перевіряє цей шлях відносно обох наданих заголовків дерева.
Вона відхиляє некоректні довжини хешів, змінені корені для непорожніх префіксів
і зайві сусідні вузли. Перевіряйте підпис кожного заголовка відносно очікуваного
ключа оператора, перш ніж довіряти йому. [RFC 9162, доведення узгодженості Меркла](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Хешування з розділенням доменів {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

Префіксні байти `0x00` / `0x01` запобігають колізіям другого прообразу
між листками та внутрішніми вузлами (Halevi-Krawczyk, 1997).

Для записів Rekor v1 `core.security.sigstore.entry_id.RekorEntryId.parse`
приймає 64-символьний hex-хеш листка з необов’язковим 16-символьним hex-префіксом
ідентифікатора дерева. Його метод `decode_body` повертає декодовані байти, якщо
їхній хеш листка збігається. Щоб установити включення, перевірте шлях аудиту
відносно автентифікованої контрольної точки (checkpoint).

### Обробка непарної кількості листків {#odd-leaf-handling}

Коли рівень має непарну кількість записів, останній запис переноситься
на наступний рівень без змін — це відповідає RFC 6962 і дозволяє уникнути
колізії дублювання сімейства Bitcoin (CVE-2012-2459), де два різні дерева
могли давати однаковий хеш кореня.

## Відповіді Sigstore {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` приймає зріз байтів,
що містить відповідь Fulcio v2. Вона приймає один вбудований або відокремлений
варіант SCT і повертає кожен PEM-сертифікат у форматі DER у поданому порядку.
Відокремлений варіант також повертає декодовані байти `signedCertificateTimestamp`
у `scts_raw`. Вбудовані мітки часу залишаються в сертифікаті. Парсер перевіряє
обмеження у 256 KiB, кодування UTF-8, дублікати ключів JSON, а також мітку та
кількість блоків PEM у кожному елементі масиву. `P256PublicKey` надає своє
кодування SEC 1 через `into_bytes()`. Допоміжні функції відкритого ключа Fulcio
та доведення володіння повертають `Result`, щоб викликачі могли поширювати
помилки операцій із ключем P-256.

`core.security.sigstore.rekor.parse_log_entry_response` приймає список байтів,
що містить один запис Rekor v1. Вона звіряє UUID із точним декодованим тілом
та зберігає початкове тіло в Base64 і підписану мітку часу запису.
Вона декодує `hashedrekord 0.0.1`, `intoto 0.0.2` та `dsse 0.0.1`. Інші різновиди
та версії зберігають свій початковий JSON у `EntryBody.Raw`. Розібраний дайджест
надає свій алгоритм і шістнадцятковий рядок через `algorithm()` та `hex()`.
`EntryBody` реалізує `PartialEq`. Його варіант `Raw` порівнює збережений
JSON структурно.

`core.security.sigstore.rekor.verify_inclusion_proof` перевіряє належність за
локальним індексом шарду з доведення. Запис також містить свій підписаний віртуальний
індекс у журналі. Автентифікуйте контрольну точку та SET, щоб використовувати
результат як підписаний доказ журналу.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`
конструює контрольну точку Rekor з автентифікованих метаданих шарду. Журнал без
шардування починається з нуля. Доведення на позиції 2 у шарді, що починається з 1000,
має супроводжувати підписаний запис із індексом 1002. Верифікатор вимагає той самий
журнал, розмір дерева та корінь, перевіряє підписану мітку часу запису і повторно
обчислює шлях Меркла. Некоректні хеші та непредставні діапазони індексів повертають `None`.

`IdentityMatcher.matches(subject)` перевіряє точний суб’єкт, шаблон (glob) або домен.
Символ `?` у шаблоні відповідає одному скаляру Unicode. Домен збігається з хостом
URI суб’єкта HTTP або HTTPS або з доменом електронної пошти суб’єкта. Інформація
користувача в URL, шляхи, запити та фрагменти не визначають хост. Поточне розширення
OIDC issuer у Fulcio кодує один DER UTF8String. Якщо сертифікат також містить застаріле
розширення issuer, їхні тексти мають збігатися.

Створюйте вхідні дані верифікатора за допомогою `ExpectedIdentity.new(issuer, matcher)` та
`SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`.
`RekorClientConfig.new(base_url, public_key, log_id_hex)` приймає ключ P-256 та
ідентифікатор журналу з довірених метаданих викликача і перевіряє кодування
32-байтного ідентифікатора. Ідентифікатор журналу та SET використовують точні зафіксовані байти.

Розібраний `X509Certificate` надає початкові байти через незмінні зрізи.
`der_bytes()` повертає весь сертифікат, `tbs_der_bytes()` повертає повний
DER-кодований TBSCertificate, який підписав видавець, а `signature_bytes()` повертає
октети підпису після лічильника невикористаних бітів BIT STRING. Кожен зріз
запозичує свій сертифікат. Верифікатори можуть порівнювати або хешувати початкові
байти без повторного кодування сертифіката.

`validate_chain` приймає спочатку сертифікат кінцевого суб’єкта, далі будь-які
проміжні сертифікати й за потреби якір довіри. Порожній шлях або шлях, що містить
лише довірений якір, повертає `ChainError.EmptyChain`. `TrustStore.contains` порівнює
закодоване ім’я суб’єкта та відкритий ключ. Невідомий видавець, листок до початку
його вікна чинності та прострочений листок дають різні помилки.

Обмеження імен DNS використовують поля дозволених і виключених `GeneralSubtrees`
у сертифікаті. Зіставлення нечутливе до регістру ASCII і враховує межі міток.
Виключене піддерево також виключає своїх нащадків. Підписи сертифікатів Ed25519
перевіряються безпосередньо через реалізацію RFC 8032 на чистому Verum у
`core.security.ecc.ed25519` (арифметика в полі GF(2^255 − 19) у стилі ref10 зі
строгою перевіркою канонічного кодування та точок малого порядку), без потреби
у зовнішніх бібліотеках чи окремих хостових інтринсиках.

## Додаткова література {#further-reading}

- [`hash`](/uk/docs/stdlib/hash) — базові примітиви SHA / CRC /
  некриптографічних відбитків.
- [`ecc`](/uk/docs/stdlib/security/ecc) — криві Ed25519 / X25519 / P-256,
  на яких будуються ці примітиви.
- [encoding/cbor](/uk/docs/stdlib/encoding) + [encoding/jcs](/uk/docs/stdlib/encoding)
  — шари серіалізації, поверх яких працюють COSE та підписаний за JCS JSON.
