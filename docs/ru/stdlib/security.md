---
sidebar_position: 2
title: security
description: "Стандартная библиотека безопасности — криптографические примитивы, теги классификации времени выполнения, идентификация рабочих нагрузок, секреты и регионы."
status: partial
status_detail: "Криптографические примитивы (KDF, включая Argon2id, шифры, AEAD, ECC, PQ, Halo2/STARK ZK), JWT, COSE, OTP, WebAuthn (типы, ключи COSE, данные аутентификатора, аттестация, регистрация и сквозная аутентификация Ed25519), метки безопасности, полномочия, секреты, регионы, SPIFFE, X.509, TUF, Sigstore и утилиты постоянновременного сравнения и обнуления имеют частичное покрытие в интерпретаторе по core-tests/security/*; живые внешние конечные точки KMS/OIDC и нативный паритет AOT отслеживаются отдельно."
locale: "ru"
canonicalId: "stdlib/security"
canonicalSha256: "3fb2de60b44ab1e6"
slug: "/ru/docs/stdlib/security"
---

# `core.security` {#core-security}

`core.security` охватывает криптографические конструкции, учётные данные, PKI,
проверку цепочек поставок, идентификацию рабочих нагрузок, хранилища секретов,
теги классификации времени выполнения и изоляцию на основе регионов:

- **Криптографические конструкции** — KDF (`core.security.kdf`: `hkdf` RFC 5869, `pbkdf2` RFC 8018, `argon2` RFC 9106 Argon2id), симметричные
  шифры (`cipher`: AES, ChaCha20), AEAD (`aead`: AES-GCM,
  ChaCha20-Poly1305), эллиптическая криптография (`ecc`: Ed25519,
  X25519, P-256, ECVRF, спаривание BLS12-381), подписи и шифрование RSA
  (`sig`, `encrypt`), постквантовая криптография (`pq`: ML-KEM, ML-DSA,
  SPHINCS+), HPKE (`hpke`: RFC 9180) и системы доказательств с нулевым разглашением
  (`zk`: Halo2 + KZG10, STARK + FRI).
- **Высокоуровневые примитивы аутентификации и учётных данных** — JWT (`jwt`, RFC 7519/7515),
  COSE (`cose`, RFC 9052), TOTP/HOTP (`otp`, RFC 4226/6238), хеширование паролей в модульном
  формате PHC (`password_hash`), токены сессий/CSRF/OTP (`token`), WebAuthn/FIDO2 (`webauthn`), OIDC (`oidc`) и учётные данные AWS (`aws_credentials`).
- **Целостность, PKI и происхождение (provenance)** — деревья Меркла (`merkle`, RFC 6962),
  журналы прозрачности (`transparency_log`), происхождение SLSA/DSSE/in-toto (`provenance`), TUF (`tuf`), Sigstore (`sigstore`) и
  проверка подлинности сервера по X.509 (`x509`) + RFC 6125.
- **Теги классификации времени выполнения** (`labels`) и явные сравнения потоков.
- **Идентификация рабочих нагрузок** (`spiffe` — SPIFFE / SPIRE).
- **Хранилища секретов** (`secrets` — HashiCorp Vault, AWS Secrets Manager,
  GCP Secret Manager).
- **Изоляция на основе регионов** (`regions`) и управление возможностями во время
  выполнения (`permission`).

## Быстрый старт {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};
mount core.subtle.constant_time.constant_time_eq_text;

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));
    assert_eq(join(pub_val.label, sec_val.label), Label.Secret);

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
    assert(constant_time_eq_text(&"sig_v1", &"sig_v1"));
}
```

## Выбор подмодуля безопасности {#choosing-a-security-submodule}

| Задача | Подмодуль | Руководство |
|---|---|---|
| Вывод ключей или хеширование паролей | `core.security.kdf.{hkdf, pbkdf2, argon2}`, `core.security.password_hash` | [`kdf`](./security/kdf) |
| Аутентифицированное шифрование (AEAD) | `core.security.aead` (AES-GCM, ChaCha20-Poly1305), `core.security.hpke` | [`aead`](./security/aead) |
| Цифровые подписи и обмен ключами | `core.security.ecc` (Ed25519, X25519, P-256, BLS12-381), `core.security.pq` (ML-KEM, ML-DSA) | [`ecc`](./security/ecc) / [`pq`](./security/pq) |
| Веб-/API-токены и аутентификация | `core.security.{jwt, cose, otp, token, webauthn, oidc}` | [`auth-primitives`](./security/auth-primitives) |
| Облачные секреты и идентификация рабочих нагрузок | `core.security.secrets.{vault, aws, gcp}`, `core.security.spiffe` | [`secrets`](./security/secrets) / [`spiffe`](./security/spiffe) |
| PKI, журналы Меркла, цепочки поставок | `core.security.{x509, merkle, transparency_log, provenance, tuf, sigstore}` | Рассмотрено ниже |
| Метки времени выполнения, регионы, разрешения | `core.security.{labels, regions, permission}` | [`labels`](./security/labels) / [`regions`](./security/regions) / [`capabilities`](./security/capabilities) |
| Сравнение за постоянное время и обнуление памяти | `core.subtle.{constant_time, zeroize}` (Ring 1.5) | [`subtle`](./subtle) |

:::info{title="Хеши, MAC, случайность и примитивы постоянного времени находятся в Ring 1.5"}
Побайтовые примитивы дайджестов, MAC, энтропии, а также примитивы постоянного
времени и обнуления памяти **не** находятся в `core.security`. Они расположены ниже,
в Ring 1.5, чтобы нижележащие слои (`core.collections`, `core.encoding`, `core.storage`)
могли использовать их без зависимости от стека безопасности:

- [`core.hash`](/ru/docs/stdlib/hash) — контрольные суммы, быстрые некриптографические хеши, SHA-2 / SHA-3 / BLAKE3, устаревший SHA-1
- [`core.mac`](/ru/docs/stdlib/mac) — HMAC-SHA-2 и Poly1305
- [`core.random`](/ru/docs/stdlib/random) — криптостойкий ГСЧ (`core.random.secure`) и детерминированный ГПСЧ (`core.random.deterministic`)
- [`core.subtle`](/ru/docs/stdlib/subtle) — сравнение за постоянное время и volatile-обнуление памяти

`core.security` для удобства реэкспортирует отдельные часто используемые типы
(`Sha256`, `Blake3`, `HmacSha256`, `constant_time_eq`), но их каноническое
расположение — указанные выше модули Ring 1.5.
:::

Полную карту модулей и архитектурный контекст см. в
**[обзоре безопасности](/ru/docs/stdlib/security/overview)**.

## Идентификация сертификатов, цепочки и отзыв {#certificate-identity-paths-and-revocation}

`parse_certificate` сохраняет байты сертификата, подписанную часть TBSCertificate
и подпись. Клонирование `X509Certificate` разделяет неизменяемый результат разбора.
`verify_server_identity` сопоставляет DNS-имена с DNS-записями Subject Alternative Name,
а IP-литералы — с IP-записями. DNS-запись, содержащая IP-адрес, не может удовлетворить
проверку по IP.

`build_paths` возвращает цепочки-кандидаты, заканчивающиеся доверенным якорем
из переданного хранилища доверия. Вызывающая сторона должна провалидировать выбранную
цепочку. `build_ocsp_request` кодирует серийный номер листового сертификата, а также
хеши закодированного имени субъекта (subject name) и битовой строки открытого ключа
издателя. Парсеры ответов OCSP и CRL в настоящее время возвращают ошибки. Поэтому
строгая проверка отзыва (hard-fail revocation checking) не может установить положительный
статус по полученному ответу. Повреждённая (poisoned) блокировка кэша CRL возвращает
`CrlOperationError.CachePoisoned`.

Аттестации WebAuthn packed и FIDO U2F проверяют подпись с помощью учётных данных или
листового сертификата аттестации, как предусмотрено форматом. Вызывающая сторона
проверяет цепочку сертификатов аттестации по настроенным корневым сертификатам
доверия. Аттестация Apple возвращает `WebAuthnError.InvalidAttestation`, поскольку
её nonce сертификата и привязка ключа учётных данных не поддерживаются.

`core.security.x509.SpkiRsaPublicKey` представляет компоненты RSA, декодированные из
SubjectPublicKeyInfo. Верификатор подписей принимает отдельный тип
`core.security.sig.rsa.RsaPublicKey`.

## Идентификаторы объектов X.509 {#x-509-object-identifiers}

`core.security.x509.oid.Oid` хранит упорядоченную последовательность значений дуг
(arc) типа `UInt32`. `Oid.from` копирует переданный срез. Он реализует `Clone`,
`PartialEq`, `Eq`, `Hash`, `Display` и `Debug`; равенство сравнивает полную
последовательность, а `Hash` использует канонический хеш `List`, включая длину
последовательности и каждую дугу. Отдельно выделенные идентификаторы с
одинаковыми дугами считаются равными и передают одинаковые значения в хешер.
Обобщённые функции могут требовать реализации этих протоколов.

## Равенство значений происхождения {#provenance-value-equality}

`ResourceDescriptor`, `BuildDefinition`, `Builder`, `RunDetails` и `SlsaProvenance`
реализуют `PartialEq`. Для аннотаций и параметров сборки они используют равенство
значений JSON.

## Подписи ролей TUF {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures` проверяет канонические байты
элемента `signed` в конверте по определению `RoleDef` и карте доверенных ключей.
Каждый авторизованный идентификатор ключа засчитывается один раз после успешной
проверки. Повторные подписи и ключи вне роли не увеличивают счётчик.
`RoleDef.new(keyids, threshold)` возвращает `Maybe.None` при пороге меньше единицы.
Когда роль не набирает нужного числа подписей, `InsufficientSignatures` сообщает
число проверенных подписей и требуемый порог.

Профиль TUF в Verum использует схему канонизации JSON по RFC 8785 (JCS).
`verify_one_signature` поддерживает четыре схемы подписи на чистом Verum:

- `ed25519` — 32-байтовый открытый ключ (hex или PEM `PUBLIC KEY`
  SubjectPublicKeyInfo) и 64-байтовая шестнадцатеричная подпись через
  `core.security.ecc.ed25519.Ed25519`.
- `ecdsa-sha2-nistp256` — открытый ключ P-256 (hex или PEM `PUBLIC KEY`
  SubjectPublicKeyInfo) и шестнадцатеричная DER-подпись через
  `core.security.ecc.p256.P256`.
- `rsassa-pkcs1v15-sha256` и `rsassa-pss-sha256` — RSA PEM `PUBLIC KEY`
  (SubjectPublicKeyInfo) с модулем не менее 2048 бит и шестнадцатеричной
  подписью (PSS использует SHA-256 для MGF1 и 32-байтовую соль).

Неизвестные имена схем возвращают `UnsupportedScheme`, а несоответствующие пары
типа ключа и схемы возвращают `MalformedKey`.

Низкоуровневые функции `core.security.sig.rsa` проверяют подписи PKCS#1 v1.5 и PSS
с SHA-256, SHA-384 или SHA-512. `verify_pkcs1_v15` и `verify_pss` принимают байты
сообщения. Их аналоги `_prehashed` принимают дайджест точной длины выбранного хеша.
Обе функции PSS принимают явную длину соли.
[Проверка ролей](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
и [проверка RSA](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr).

## Локальные репозитории TUF {#local-tuf-repositories}

`TufKey` сравнивает тип ключа, схему и ключевой материал JSON через `PartialEq`.

`core.security.tuf.repository.LocalRepository` читает метаданные и целевые файлы
через `core.io.file.read_async`. Запрос корневой версии 2 читает
`metadata/2.root.json` в любом режиме снимков. Timestamp всегда использует
`metadata/timestamp.json`. В режиме согласованных снимков (consistent-snapshot)
запрошенная версия также добавляется как префикс к именам метаданных snapshot,
targets и делегированных метаданных. `compose_metadata_url` следует тем же правилам
именований для HTTP-репозиториев. Оба транспорта применяют ограничение размера для
запрошенной роли или целевого файла.

Ошибка операционной системы `NotFound` преобразуется в `RepoError.NotFound` для
метаданных или `RepoError.TargetNotFound` для целевого файла. Остальные файловые
ошибки остаются `RepoError.IoFailure`; ошибки прав доступа и разрешения путей не
сообщаются как отсутствующее содержимое. Методы не требуют контекста файловой системы.

Передайте закреплённый по содержимому конверт `root.json` в `parse_root_public`,
затем передайте полученный корень в `trusted_state_new`. `rotate_root(&mut state, bytes)`
принимает в точности следующую версию корня после проверки подписанной полезной нагрузки
под ролью предыдущего корня и ролью предлагаемого корня. При ошибке
`state.root_version()` продолжает возвращать предыдущую версию.

`update(&mut state, &repository).await` аутентифицирует метаданные timestamp, snapshot
и верхнеуровневые targets. `download_target(&state, &repository, &path)` при
необходимости загружает соответствующие делегирования. Каждый родитель задаёт
авторизованные ключи, порог подписей и ограничения путей для дочернего элемента.
Путь может соответствовать подписанному шаблону glob или SHA-256-префиксу его
UTF-8 байтов. Клиент проверяет длину загруженного целевого файла и заявленные хеши
перед возвратом его байтов.

Для офлайн-поиска `cache_delegated_targets` проверяет подписанный делегированный
конверт по доверенному снимку и указанному родителю. `lookup_target` использует
проверенные метаданные, уже присутствующие в состоянии. Реализации репозитория
могут возвращать `RepoError.NotFound { role, version }` для отсутствующей ревизии
метаданных.

В режиме согласованных снимков как `LocalRepository.fetch_target`, так и
`compose_target_url` добавляют переданный хеш перед базовым именем целевого файла.
Например, логический путь `bin/café` становится `bin/<hash>.café`. Если
согласованные снимки отключены или хеш не передан, путь остаётся `bin/café`.

`repo_cache_insert` сохраняет список байтов и время его вставки.
`repo_cache_lookup` возвращает независимую копию, пока запись находится в пределах
своего TTL, включая секунду истечения срока. Чтение после истечения срока, до
метки времени вставки или из повреждённой (poisoned) блокировки даёт `Maybe.None`.
Первый писатель, восстановивший повреждённый кэш, заменяет его содержимое новой
записью.

Источники: [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr) (репозитории, составление URL и `RepoCache`) и [`core/security/tuf/client.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/client.vr) (`parse_root_public`, `trusted_state_new`, `rotate_root`, `update`, `download_target`, `cache_delegated_targets` и `lookup_target`; импортируйте `parse_root_public`, `rotate_root` и `cache_delegated_targets` напрямую из `core.security.tuf.client`).

## Учётные данные, OIDC и журналы прозрачности {#credentials-oidc-transparency-log}

Три модуля безопасности верхнего уровня обеспечивают совместное использование учётных данных, федеративную проверку идентичности и доступный только для дозаписи аудит в `core.storage`, `core.cog` и `core.security`:

| Модуль | Назначение | Ключевой публичный интерфейс |
|---|---|---|
| `core.security.aws_credentials` | Единый источник учётных данных AWS IAM / STS, совместно используемый `core.security.secrets.aws` и `core.storage.s3.signing` (Ring 5) | `AwsCredentials.new`, `.with_session_token`, `.access_key_id`; `Debug` всегда выводит `AwsCredentials([redacted])` |
| `core.security.oidc` | Обнаружение OpenID Connect (`/.well-known/openid-configuration`), загрузка JWKS с TTL-кэшированием и валидация JWT по RFC 8725 (Ring 5.5) | `OidcProviderConfig`, `DiscoveryError`, `Jwks`, `decode_jwks`, `jwks_lookup`, `JwksCache`, `jwks_cache_new`, `OidcAudience`, `OidcVerifyOptions`, `verify_options_default`, `OidcVerifier`, `well_known_issuer`, `ISSUER_GITHUB_ACTIONS`, `ISSUER_GITLAB_CI`, `ISSUER_SIGSTORE_PUBLIC`, `ISSUER_GOOGLE`, `ISSUER_BUILDKITE`, `ISSUER_CIRCLECI` |
| `core.security.transparency_log` | Журнал прозрачности только для дозаписи с тайловой адресацией по RFC 6962 / RFC 9162, обязательствами `SignedTreeHead` на Ed25519 и доказательствами согласованности (Ring 5.5) | `TILE_SIZE` (256), `LogLeaf`, `SignedTreeHead`, `TileCoord`, `Tile`, `LogError`, `TransparencyLog`, `new`, `append`, `sign_current_tree_head`, `verify_sth`, `inclusion_proof`, `verify_inclusion`, `consistency_proof`, `verify_consistency`, `tiles_for_inclusion`, `tile_at`, `canonical_sth_message` |
| `core.security.sigstore` | Бесключевая подпись и проверка кода через Rekor v2, CSR-сертификаты Fulcio, пакеты DSSE и привязки идентичности OIDC | `SigstoreBundle`, `SigstoreTrustRoot`, `ExpectedIdentity`, `IdentityMatcher`, `RekorClientConfig`, `FulcioClientConfig`, `TrustedCheckpoint`, `verify_bundle`, `submit_entry`, `request_signing_cert`, `verify_inclusion_proof` |
| `core.security.webauthn` | Серверные церемонии регистрации и аутентификации проверяющей стороны (relying party) WebAuthn Level 3 / FIDO2 CTAP2 с ключами COSE_Key (Ed25519, EC2, RSA) и проверками аттестации | `AuthenticatorData`, `AttestationObject`, `CredentialPublicKey`, `RegistrationOptions`, `AuthenticationOptions`, `VerifiedCredential`, `AuthenticationResult`, `WebAuthnError`, `decode_cose_key`, `parse_authenticator_data`, `verify_registration`, `verify_authentication` |

```verum
mount core.security.aws_credentials.{AwsCredentials};
mount core.security.oidc.{
    OidcAudience, verify_options_default, well_known_issuer, ISSUER_GITHUB_ACTIONS,
};
mount core.security.x509.oid.{Oid};

fn configure_identity() {
    // Контейнер учётных данных AWS со скрытием секретов, общий для Secrets Manager и S3 SigV4.
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-material")
        .with_session_token("sts-session-token");
    assert_eq(*creds.access_key_id(), "AKIAEXAMPLE");

    // Параметры верификатора OIDC для доверенной публикации (точное совпадение издателя и аудитории;
    // OidcAudience предоставляет Single(Text) и OneOf(Set<Text>)).
    let issuer = well_known_issuer(&"github-actions").unwrap_or(ISSUER_GITHUB_ACTIONS);
    let _opts = verify_options_default(issuer, OidcAudience.Single("verum-registry"));

    // Равенство значений и хеширование X.509 OID.
    let sha256_rsa = Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]);
    assert_eq(sha256_rsa, Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]));
}
```

## Быстрые ссылки {#quick-links}

### Базовые примитивы (Ring 1.5 — вне `core.security`) {#foundational-primitives-ring-1-5-outside-core-security}

- [`core.hash`](/ru/docs/stdlib/hash) — SHA-256/384/512, SHA-3/SHAKE, BLAKE3,
  CRC-32/32C, FNV, XXH64, MurmurHash3 (32 + 128 бит), устаревший SHA-1
- [`core.mac`](/ru/docs/stdlib/mac) — семейство HMAC-SHA-2 + Poly1305
- [`core.random`](/ru/docs/stdlib/random) — системный CSPRNG (`core.random.secure`) +
  детерминированные ГПСЧ (`core.random.deterministic`)
- [`core.subtle`](/ru/docs/stdlib/subtle) — сравнение за постоянное время
  (`constant_time`) + volatile-обнуление памяти (`zeroize`)

### Криптографические конструкции в `core.security` {#cryptographic-constructions-in-core-security}

- [`kdf`](/ru/docs/stdlib/security/kdf) — `hkdf` (RFC 5869), `pbkdf2` (RFC 8018 HMAC-SHA256/384/512) и `argon2` (RFC 9106 Argon2id с профилями OWASP 2024 и форматированием PHC)
- [`cipher`](/ru/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/ru/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/ru/docs/stdlib/security/ecc) — Ed25519, X25519 ECDH, P-256, ECVRF (RFC 9381), спаривание BLS12-381 + пороговые подписи
- [`pq`](/ru/docs/stdlib/security/pq) — постквантовые ML-KEM + ML-DSA + SPHINCS+
- [`zk`](/ru/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) + STARK + FRI (постквантово-стойкие)
- `hpke` — гибридное шифрование с открытым ключом RFC 9180 (Mode Base:
  DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305) — примитив, лежащий в основе
  ECH, MLS и Privacy Pass
- `sig` / `encrypt` — проверка подписей RSA PKCS#1 v1.5 / PSS и шифрование
  RSA-OAEP для совместимости с унаследованными системами

### Примитивы токенов и учётных данных {#token-credential-primitives}

- `jwt` — JSON Web Tokens (RFC 7519 + 7515) с HS256/384/512 и EdDSA;
  `alg:none` отклоняется, подмена алгоритма блокируется типизированным
  `JwtKey`, сравнение подписи за постоянное время
- `cose` — CBOR Object Signing and Encryption (RFC 9052);
  Sign1 (EdDSA) + Mac0 (HS256/384/512) — формат, лежащий в основе ключей
  доступа WebAuthn (passkeys), CWT, mDoc
- `webauthn` — проверка на стороне relying party по FIDO2 / WebAuthn Level 2
  (`types`, `cose_key`, `authenticator_data`, `attestation`,
  `register`, `authenticate`) с декодированием ключей COSE, разбором
  аттестации CBOR, контролем `rpIdHash`/UP/UV/signCount и проверкой
  утверждений Ed25519/ECDSA/RSA
- `otp` — HOTP (RFC 4226) + TOTP (RFC 6238); равномерная выборка с отклонением
  (rejection-sampled), проверка с окном ± для компенсации дрейфа часов, URI
  подготовки `otpauth://`
- `password_hash` — модульный формат PHC с бэкендом PBKDF2-HMAC-SHA256;
  минимум 100 тыс. итераций, проверка за постоянное время
- `token` — токены сессий/CSRF/OTP на базе CSPRNG (URL-safe base64, hex,
  числовые) с минимальной энтропией 128 бит
- `merkle` — дерево Меркла в стиле CT (RFC 6962); доказательства включения
  с продвижением нечётных листьев (защита от CVE-2012-2459)

Модули `password_hash`, `otp` и `token` получают свежие соли, секреты и
случайные байты через `core.random.secure` (`fill_secure` / `fill_secure_array`)
на базе системного CSPRNG.

### Идентификация, секреты, политики {#identity-secrets-policy}

- [`spiffe`](/ru/docs/stdlib/security/spiffe) — идентификация рабочих нагрузок
- [`secrets`](/ru/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/ru/docs/stdlib/security/labels) — теги времени выполнения и сравнения потоков
- [`regions`](/ru/docs/stdlib/security/regions) — изоляция на основе регионов
- [`capabilities`](/ru/docs/stdlib/security/capabilities) — ограничения возможностей и ограничения аннотаций

## С чего начать {#where-to-start}

- **Впервые сталкиваетесь с криптографией?** Прочитайте сначала
  [обзор](/ru/docs/stdlib/security/overview), чтобы получить архитектурный контекст
  и модель угроз, а затем перейдите к быстрому старту по нужному примитиву.
- **Строите TLS / QUIC?** Вам понадобятся
  [`aead`](/ru/docs/stdlib/security/aead),
  [`kdf`](/ru/docs/stdlib/security/kdf),
  [`ecc`](/ru/docs/stdlib/security/ecc) и
  [`pq`](/ru/docs/stdlib/security/pq). Основная часть работы с TLS происходит внутри
  [`core.net.tls`](/ru/docs/stdlib/net), который использует их в качестве базовых
  примитивов.
- **Обрабатываете ПДн / регулируемые данные?**
  [`labels`](/ru/docs/stdlib/security/labels) описывает теги времени выполнения
  и их ограничения. Ваше приложение должно само обеспечивать соблюдение политик
  на границах журналирования, ответов и прочего вывода.
- **Работаете в Kubernetes?**
  [`spiffe`](/ru/docs/stdlib/security/spiffe) предоставляет идентификацию рабочих
  нагрузок через SPIRE; [`secrets`](/ru/docs/stdlib/security/secrets) даёт доступ
  к секретам Vault / облачных хранилищ.

## Связанные руководства {#related-guides}

- [Практическое руководство по безопасности](/ru/docs/guides/security) — что Verum
  предотвращает по построению, а что требует дисциплины программиста.
