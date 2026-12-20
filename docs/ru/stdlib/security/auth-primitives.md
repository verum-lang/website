---
title: Примитивы аутентификации
description: JWT, COSE, TOTP/HOTP, хеширование паролей, генерация токенов, деревья Меркла
locale: "ru"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "94c9954d18e235d0"
slug: "/ru/docs/stdlib/security/auth-primitives"
---

# Примитивы аутентификации `core.security` {#core-security-auth-primitives}

Высокоуровневые примитивы аутентификации и авторизации, построенные поверх
низкоуровневой криптографии. К одному из них обращается каждый веб-сервис, мобильное приложение и
сценарий двухфакторной аутентификации (2FA).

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

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, VerifyOptions,
    sign_compact, verify_compact,
};
```

### Подпись {#sign}

```verum
let key = JwtKey.HmacSecret(secret_bytes);
let header = JwtHeader.new(JwtAlgorithm.HS256)
    .with_kid(Text.from("k1"));
let token = jwt.sign_compact(&header, &claims_json, &key)?;
```

### Проверка {#verify}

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

### Поддерживаемые алгоритмы {#supported-algorithms}

| Идентификатор | Вид | Ключ |
| ------------- | --- | ---- |
| HS256 / HS384 / HS512 | HMAC | `JwtKey.HmacSecret` |
| EdDSA | Ed25519 | `JwtKey.Ed25519Seeded` / `Ed25519Public` |

### Профиль безопасности {#security-posture}

- **`"alg":"none"`** отклоняется безусловно (обход CVE-2015-2951
  невозможно включить повторно).
- **Путаница алгоритмов** блокируется типизированным перечислением `JwtKey` —
  секрет HMAC невозможно передать туда, где ожидается асимметричный ключ.
- **`allowed_algorithms`** обязателен при проверке — универсальный режим
  «принимать всё, что заявлено в токене» не поддерживается.
- **Сравнение подписи** выполняется через `constant_time_eq`.
- **Проверка утверждений (claims)** — `exp` / `nbf` с настраиваемым
  допуском расхождения часов, необязательная проверка равенства `iss` / `aud`.

## `cose` — Подпись объектов CBOR (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

Конверт подписи на основе CBOR, лежащий в основе ключей доступа WebAuthn (passkeys), CWT
(CBOR Web Token, RFC 8392), мобильных водительских удостоверений mDoc
(ISO 18013-5) и токенов OAuth с привязкой DPoP.

### Sign1 (один подписант) {#sign1-single-signer}

```verum
let wire = cose.sign1(
    &CoseHeaders { alg: CoseAlg.EdDSA, kid: Some(id_bytes) },
    payload, external_aad, &CoseKey.Ed25519Seeded(sk),
)?;

// Проверка на противоположной стороне.
let payload = cose.verify_sign1(
    &wire, external_aad, &CoseKey.Ed25519Verify(pk),
)?;
```

### Mac0 (MAC для одного получателя) {#mac0-single-recipient-mac}

```verum
let wire = cose.mac0(
    &CoseHeaders { alg: CoseAlg.HS256, kid: None },
    payload, external_aad, &key,
)?;

let payload = cose.verify_mac0(&wire, external_aad, &key)?;
```

### Формат передачи {#wire-layout}

```
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Защищённые заголовки ({1: alg, [4: kid]}) сериализуются через
`cbor.encode_canonical`, чтобы проверяющий и подписывающий получали побайтово идентичные
входные данные независимо от порядка вставки ключей в отображение CBOR.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS,
};
```

### Генерация + проверка {#generate-verify}

```verum
// Общий секрет длиной 32 байта.
let secret = otp.generate_secret(otp.DEFAULT_SECRET_BYTES);

// Классический шаг 30 с, 6-значный код, SHA-256 (рекомендуется вместо SHA-1).
let code = otp.totp(
    secret.as_slice(), Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256,
)?;

// Проверка с допуском расхождения часов ±1 шаг.
let ok = otp.totp_verify(
    secret.as_slice(), &candidate, Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256, 1,
);
```

Проверка использует `constant_time_eq` — время при неверном коде
неотличимо от времени при верном коде.

### QR-код для регистрации {#enrollment-qr}

```verum
let uri = otp.provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    otp.DEFAULT_DIGITS, otp.DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&...
```

Google Authenticator / Authy / FreeOTP / 1Password считывают этот
URI напрямую при сканировании QR-кода.

### Равномерность цифр {#digit-uniformity}

`generate_numeric(digits)` использует отбрасывающую выборку (rejection sampling) поверх 32-битного
равномерного распределения, чтобы исключить смещение по модулю — каждая цифра на каждой
позиции равновероятна даже для алфавитов с мощностью, не являющейся степенью 10.

## `password_hash` — модульный формат PHC {#passwordhash-phc-modular-format}

Протокол `PasswordHasher` предоставляет `hash` и `verify`. Выбирайте
реализацию явно. Строка PHC хранит идентификатор алгоритма,
параметры, соль и тег.

### Поддержка Argon2id {#argon2id-support}

**Verum не может вычислять или проверять хеши Argon2id.** Библиотека предоставляет
`Argon2idHasher` и валидирует его конфигурацию. Функция выведения
возвращает `PasswordHashError.UnsupportedBackend` для корректных входных данных.
Поэтому создание хешера или валидация профиля ничего не говорят о
доступности алгоритма выведения. Рассматривайте эту ошибку как
недоступную операцию. Несовпадение пароля вернуло бы `Result.Ok(false)`.

`Argon2idHasher.from_profile` проверяет следующие параметры.

| Профиль | Память (КиБ) | Итерации | Параллелизм |
| --- | ---: | ---: | ---: |
| `Sensitive` | 19,456 | 2 | 1 |
| `Interactive` | 65,536 | 3 | 4 |
| `Paranoid` | 262,144 | 8 | 1 |

Профиль `Custom` принимает `memory_kib`, `iterations` и `parallelism`.
Валидатор принимает от 12,288 до 4,194,304 КиБ памяти, от 2 до 2,147,483,647
итераций и от 1 до 64 линий (lanes). Память также должна составлять не менее 8 КиБ на
линию. Значения вне диапазона приводят к `PasswordHashError.WeakParameters`.
Некорректно сформированная строка PHC может завершиться ошибкой при разборе ещё до запуска выведения.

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

| Ограничение | Нижний/верхний порог | Действие при выходе за предел |
| ----------- | ------------------- | ----------------------------- |
| Итерации | `MIN_PBKDF2_ITERATIONS` = 100,000 | `WeakParameters` |
| Байты соли | 8 | `WeakParameters` |
| Байты вывода | 16 | `WeakParameters` |
| Потолок итераций | `MAX_PBKDF2_ITERATIONS` = 10,000,000 | `WeakParameters` |

Явный выбор `Pbkdf2Sha256Hasher` использует реализацию PBKDF2.
Операция Argon2id никогда не переключается на другой алгоритм при ошибке.

Любая конфигурация ниже минимального порога отклоняется на этапе хеширования — без
тихого отката. Строка PHC несёт в себе все параметры, поэтому
для проверки не требуется знание по стороннему каналу о том, с какими настройками
был создан хешер.

## `token` — токены сессии / CSRF / OTP {#token-session-csrf-otp-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};
```

```verum
// Значение по умолчанию OWASP — URL-безопасный base64, энтропия 256 бит.
let session = token.generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Шестнадцатеричный формат удобнее для журналов.
let api_key = token.generate_hex(16);

// Проверка за время, не зависящее от совпадения начальных байтов.
let ok = token.compare_tokens(&incoming, &stored_in_db);
```

Все конструкторы проходят через `fill_secure` (CSPRNG); откат к
слабому ГПСЧ отсутствует. `MIN_TOKEN_BYTES = 16` поднимает любой случайный
запрос короткого токена до 128-битной энтропии.

## `hpke` — Гибридное шифрование с открытым ключом (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation,
};
```

Реализация с одним набором алгоритмов — общий профиль HPKE, который
поддерживает каждое развёртывание:

| Роль | ID | Значение |
| ---- | -- | -------- |
| KEM | 0x0020 | DHKEM(X25519, HKDF-SHA256) |
| KDF | 0x0001 | HKDF-SHA256 |
| AEAD | 0x0003 | ChaCha20-Poly1305 |
| Режим | 0 | Base |

Используется в ECH (Encrypted ClientHello, TLS 1.3), протоколе обмена сообщениями MLS,
Privacy Pass, Oblivious DoH.

### Отправитель {#sender}

```verum
let (enc, mut ctx) = hpke.setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Получатель {#receiver}

```verum
let mut ctx = hpke.setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

Порядковые номера монотонно возрастают; переполнение является фатальной ошибкой
согласно RFC 9180 §5.2. Открытый текст никогда не раскрывается при ошибке
расшифрования AEAD (`open`).

## `merkle` — Двоичное дерево Меркла (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Каждый лист фиксирует свои исходные байты и позицию. Проверяющий использует
аутентифицированный корень и размер дерева для проверки доказательства включения.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Для передачи доказательства вызовите `proof.into_siblings()`. Результат содержит
32-байтовые сестринские хеши SHA-256 в порядке от листа к корню. Восстановите доказательство
с помощью `InclusionProof.from_siblings(siblings)` и проверьте его по
аутентифицированному корню, размеру дерева, индексу листа и исходным байтам листа.
Лишний или отсутствующий сестринский узел приводит к провалу проверки.

Для журнала, работающего только в режиме добавления, `core.security.transparency_log.consistency_proof`
формирует путь между двумя размерами префиксов, включая исторический заголовок.
`verify_consistency` проверяет этот путь по обоим переданным заголовкам дерева.
Функция отклоняет некорректную длину хешей, изменённые корни для непустых префиксов
и лишние сестринские узлы. Проверяйте подпись каждого заголовка по ожидаемому
ключу оператора, прежде чем доверять ему. [RFC 9162, доказательства согласованности Меркла](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Хеширование с разделением доменов {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

Префиксные байты 0x00 / 0x01 предотвращают коллизии второго прообраза
между листьями и внутренними узлами (Halevi–Krawczyk, 1997).

Для записей Rekor v1 `core.security.sigstore.entry_id.RekorEntryId.parse`
принимает 64-символьный шестнадцатеричный хеш листа с необязательным 16-символьным шестнадцатеричным
префиксом идентификатора дерева. Его метод `decode_body` возвращает декодированные байты, если их хеш
листа совпадает. Чтобы подтвердить включение, проверьте путь аудита по
аутентифицированной контрольной точке.

### Обработка нечётного числа листьев {#odd-leaf-handling}

Когда на уровне нечётное число элементов, последний элемент
переносится без изменений на следующий уровень — это соответствует RFC 6962 и
исключает коллизию дублирования семейства Bitcoin (CVE-2012-2459),
при которой два разных дерева могли хешироваться в один и тот же корень.

## Ответы Sigstore {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` принимает срез
байтов, содержащий ответ Fulcio v2. Она принимает один встроенный (embedded) или отдельный (detached)
вариант SCT и возвращает каждый PEM-сертификат в формате DER в исходном порядке.
Отдельный вариант также возвращает декодированные байты `signedCertificateTimestamp`
в `scts_raw`. Встроенные временные метки остаются внутри сертификата. Парсер
проверяет ограничение 256 КиБ, кодировку UTF-8, дублирующиеся ключи JSON, а также метку и количество
блоков PEM в каждом элементе массива. `P256PublicKey` предоставляет свою кодировку SEC 1 через
`into_bytes()`. Вспомогательные функции открытого ключа Fulcio и доказательства владения возвращают
`Result`, чтобы вызывающий код мог распространить ошибку операции с ключом P-256.

`core.security.sigstore.rekor.parse_log_entry_response` принимает список байтов,
содержащий одну запись Rekor v1. Она проверяет UUID по точному
декодированному телу и сохраняет исходное тело Base64 и подписанную временную метку записи (SET).
Функция декодирует hashedrekord 0.0.1, intoto 0.0.2 и dsse 0.0.1. Другие типы
и версии сохраняют свой исходный JSON в `EntryBody.Raw`. Разобранный дайджест
предоставляет алгоритм и шестнадцатеричную строку через `algorithm()` и `hex()`.
`EntryBody` реализует `PartialEq`. Его вариант `Raw` сравнивает сохранённый
JSON структурно.

`core.security.sigstore.rekor.verify_inclusion_proof` проверяет членство по
локальному индексу шарда в доказательстве. Запись также содержит подписанный виртуальный
индекс в журнале. Аутентифицируйте контрольную точку и SET, чтобы использовать результат как
подписанное свидетельство журнала.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`
создаёт контрольную точку Rekor из аутентифицированных метаданных шарда. Нешардированный
журнал начинается с нуля. Доказательство в позиции 2 в шарде, начинающемся с 1000, должно
сопровождать подписанную запись с индексом 1002. Проверяющий требует совпадения журнала,
размера дерева и корня, проверяет подписанную временную метку записи и пересчитывает
путь Меркла. Недопустимые хеши и непредставимые диапазоны индексов возвращают `None`.

`IdentityMatcher.matches(subject)` проверяет точное совпадение субъекта, шаблон glob или домен.
Символ `?` в шаблоне glob соответствует одному скалярному значению Unicode. Домен соответствует хосту URI
субъекта HTTP или HTTPS либо домену субъекта электронной почты. Информация о пользователе в URL,
пути, параметры запроса и фрагменты не определяют хост. Текущее расширение издателя OIDC в Fulcio
кодирует одну строку DER UTF8String. Если сертификат
также содержит устаревшее расширение издателя, их тексты должны совпадать.

Входные данные проверяющего создаются с помощью `ExpectedIdentity.new(issuer, matcher)` и
`SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`.
`RekorClientConfig.new(base_url, public_key, log_id_hex)` принимает ключ P-256
и идентификатор журнала из доверенных метаданных вызывающей стороны и проверяет
32-байтовую кодировку идентификатора. Идентификатор журнала и SET используют точные записанные байты.

Разобранный `X509Certificate` предоставляет доступ к исходным байтам через неизменяемые
срезы. `der_bytes()` возвращает весь сертификат целиком, `tbs_der_bytes()`
возвращает полный TBSCertificate в кодировке DER, который подписал издатель, а
`signature_bytes()` возвращает октеты подписи после счётчика неиспользуемых битов BIT STRING.
Каждый срез заимствует свой сертификат. Проверяющие могут сравнивать
или хешировать исходные байты без повторного кодирования сертификата.

`validate_chain` принимает сначала сертификат конечного субъекта, затем любые
промежуточные сертификаты и опционально якорь доверия. Пустой путь или путь,
содержащий только доверенный якорь, возвращает `ChainError.EmptyChain`.
`TrustStore.contains` сравнивает закодированное имя субъекта и открытый ключ.
Неизвестный издатель, лист до начала окна действия и просроченный лист
порождают различные ошибки.

Ограничения DNS-имён используют поля разрешённых и исключённых поддеревьев `GeneralSubtrees`
в сертификате. Сопоставление нечувствительно к регистру ASCII и учитывает
границы меток. Исключённое поддерево также исключает своих потомков.
Подписи сертификатов Ed25519 проверяются напрямую с помощью реализации RFC 8032
на чистом Verum в `core.security.ecc.ed25519` (арифметика в поле GF(2^255 − 19)
в стиле ref10 со строгой проверкой канонического кодирования и точек малого
порядка) без каких-либо внешних библиотек и отдельных хостовых интринсиков.

## Дополнительное чтение {#further-reading}

- [`hash`](/ru/docs/stdlib/hash) — базовые примитивы SHA / CRC /
  некриптографических отпечатков.
- [`ecc`](/ru/docs/stdlib/security/ecc) — кривые Ed25519 / X25519 / P-256,
  на которых строятся эти примитивы.
- [encoding/cbor](/ru/docs/stdlib/encoding) + [encoding/jcs](/ru/docs/stdlib/encoding)
  — уровни сериализации, поверх которых работают COSE и JSON с подписью JCS.
