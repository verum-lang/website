---
sidebar_position: 2
title: security
description: "Стандартная библиотека безопасности — криптографические примитивы, теги классификации времени выполнения, идентификация рабочих нагрузок, секреты и регионы."
status: regression-only
locale: "ru"
canonicalId: "stdlib/security"
canonicalSha256: "5cab22ed2962c312"
slug: "/ru/docs/stdlib/security"
---

# `core.security` {#core-security}

`core.security` охватывает криптографические конструкции, учётные данные, PKI,
проверку цепочек поставок, идентификацию рабочих нагрузок, хранилища секретов,
теги классификации времени выполнения и изоляцию на основе регионов:

- **Криптографические конструкции** — KDF (`kdf`: HKDF, PBKDF2), симметричные
  шифры (`cipher`: AES, ChaCha20), AEAD (`aead`: AES-GCM,
  ChaCha20-Poly1305), эллиптическая криптография (`ecc`: Ed25519,
  X25519, P-256, ECVRF, спаривание BLS12-381), подписи и шифрование RSA
  (`sig`, `encrypt`), постквантовая криптография (`pq`: ML-KEM, ML-DSA,
  SPHINCS+), HPKE (`hpke`: RFC 9180) и системы доказательств с нулевым разглашением
  (`zk`: Halo2 + KZG10, STARK + FRI).
- **Высокоуровневые примитивы аутентификации и учётных данных** — JWT (RFC 7519/7515),
  COSE (RFC 9052), TOTP/HOTP (RFC 4226/6238), хеширование паролей в модульном
  формате PHC, токены сессий/CSRF/OTP, WebAuthn, OIDC и учётные данные AWS.
- **Целостность, PKI и происхождение (provenance)** — деревья Меркла (RFC 6962),
  журналы прозрачности (transparency logs), происхождение SLSA/DSSE/in-toto, TUF,
  Sigstore и проверка подлинности сервера по X.509 + RFC 6125.
- **Теги классификации времени выполнения** (`labels`) и явные сравнения потоков.
- **Идентификация рабочих нагрузок** (`spiffe` — SPIFFE / SPIRE).
- **Хранилища секретов** (`secrets` — HashiCorp Vault, AWS Secrets Manager,
  GCP Secret Manager).
- **Изоляция на основе регионов** (`regions`) и управление возможностями во время
  выполнения (`permission`).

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
(arc) типа `UInt32`. `Oid.from` копирует переданный срез. Его реализации `PartialEq`
и `Eq` сравнивают полную последовательность. Его реализация `Hash` использует
канонический хеш `List`, включая длину последовательности и каждую дугу. Отдельно
выделенные идентификаторы с одинаковыми дугами считаются равными и передают
одинаковые значения в хешер. Обобщённые функции могут требовать реализации этих
протоколов.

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
Для RSA значение `public` ключа содержит PEM-блок `PUBLIC KEY`
(SubjectPublicKeyInfo), модуль имеет длину не менее 2048 бит, а подпись представлена
в шестнадцатеричном формате. Поддерживаемые схемы — `rsassa-pkcs1v15-sha256` и
`rsassa-pss-sha256`. PSS использует SHA-256 для MGF1 и соль длиной 32 байта.
`verify_one_signature` возвращает `UnavailableVerifier` для Ed25519 и P-256.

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

Источник: [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr).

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

- [`kdf`](/ru/docs/stdlib/security/kdf) — HKDF + PBKDF2 (HMAC-SHA256/384/512)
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
- `otp` — HOTP (RFC 4226) + TOTP (RFC 6238); равномерная выборка с отклонением
  (rejection-sampled), проверка с окном ± для компенсации дрейфа часов, URI
  подготовки `otpauth://`
- `password_hash` — модульный формат PHC с бэкендом PBKDF2-HMAC-SHA256;
  минимум 100 тыс. итераций, проверка за постоянное время
- `token` — токены сессий/CSRF/OTP на базе CSPRNG (URL-safe base64, hex,
  числовые) с минимальной энтропией 128 бит
- `merkle` — дерево Меркла в стиле CT (RFC 6962); доказательства включения
  с продвижением нечётных листьев (защита от CVE-2012-2459)

:::caution{title="Всё, чему нужна свежая случайность, останавливается на Уровне 0"}
Проверено. Три из указанных выше модулей не могут вернуть значение под
интерпретатором и завершаются с ошибкой в момент запроса случайных байтов:

```text
Pbkdf2Sha256Hasher.with_defaults().hash(pw)  →  [xmod-unresolved]
otp.generate_secret(20)                      →  [xmod-unresolved]
token.generate_bytes(16)                     →  [xmod-unresolved]

Panic: [xmod-unresolved] cross-module call to '...fill_secure...'
never resolved: the callee's body is absent from the assembled module
```

Сама функция `random.secure.fill_secure` работает исправно — при прямом вызове
из вашей собственной программы она корректно заполняет буфер (4 из 4 байтов
ненулевые). Не разрешается именно вызов из одного модуля стандартной библиотеки в
другой, поэтому соль, секрет OTP и токен сессии не генерируются вовсе, а не
генерируются слабо. Та же паника останавливает адресные токены QUIC и ключи
stateless-reset.

**Воспринимайте это как «не запускается», а не «работает слабо».** Ничто здесь
не создаёт значения с низкой энтропией; вызов аварийно завершается.
`rsa_oaep.mgf1_sha1`, которому не нужна свежая случайность, работает — так что
сбой точно отслеживает зависимость от случайности.
:::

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
