---
sidebar_position: 1
title: "security — обзор"
description: "Примитивы безопасности Verum — криптография, PKI, верификация цепочки поставок, теги классификации времени выполнения, регионы, контроль разрешений, идентификация рабочих нагрузок и секреты."
status: partial
status_detail: "Охватывает Ring 1.5 (aead, cipher, ecc, kdf.hkdf, kdf.pbkdf2), Ring 5 (доменная безопасность) и Ring 5.5 (клиенты интеграции). Наборы тестов соответствия в интерпретаторе проходят для aead, cipher, ecc, kdf.{hkdf, pbkdf2}, pq.{ml_kem, ml_dsa, sphincs_plus}, zk.{halo2, stark.air}, примитивов аутентификации (jwt, cose, otp, password_hash, token, hpke, merkle), transparency_log, подмодулей x509 (включая ext/key_usage, name, ocsp, path_building, path_validation, sct, server_identity, spki, time, trust_store), tuf.{canonical, repository, role_verify}, sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}, webauthn.{attestation, authenticator_data, cose_key}, oidc, provenance, spiffe.{id, svid}, secrets.{core_protocol, aws, gcp, vault}, aws_credentials, permission, labels, regions, sig.rsa и encrypt.rsa_oaep, с измеренным частичным покрытием в kdf.argon2 (быстрые наборы), sigstore.rekor, util.zeroize и webauthn.types; x509 validity_test, zk.stark.verifier и паритет нативного AOT требуют отдельной валидации."
locale: "ru"
canonicalId: "stdlib/security/overview"
canonicalSha256: "70c27312c22b2e9e"
slug: "/ru/docs/stdlib/security/overview"
---

# `core.security` — обзор {#core-security-overview}

**Ring 1.5 (`byte-primitive`) / Ring 5 (`domain`) / Ring 5.5 (`integration-client`) — консолидированная библиотека безопасности на чистом Verum**

Поддерево `core.security` — это консолидированный уровень безопасности Verum.
Здесь нет параллельных криптографических стеков или прослоек C FFI: TLS 1.3,
QUIC, SPIFFE, WebAuthn, Sigstore, TUF и прикладные токены строятся поверх одних
и тех же реализаций на чистом Verum.

Примитивы байтового уровня без зависимостей от политик доверия находятся ниже
этого поддерева в Ring 1.5 (`core.hash`, `core.mac`, `core.random`,
`core.subtle`), а чистые криптографические алгоритмы внутри `core.security`
(`cipher`, `aead`, `ecc`, `kdf.hkdf`, `kdf.pbkdf2`) также размещены в Ring 1.5,
чтобы `core.net` и `core.cog` могли использовать их без восходящих
зависимостей. Сетевые клиенты (`spiffe.workload_api`,
`x509.{crl_client, ocsp_client, verifier}`, `sigstore`, `tuf`, `oidc`,
`transparency_log`, `secrets`) располагаются в Ring 5.5 поверх `core.net`.

## Принципы проектирования {#design-principles}

### 1. Единый горизонтальный слой, ноль дублирования {#1-single-horizontal-layer-zero-duplication}

Криптографические примитивы определены единожды и используются совместно всеми
протоколами и прикладным кодом. Когда QUIC запечатывает пакет, он вызывает ту же
реализацию `core.security.aead.chacha20_poly1305`, что и TLS 1.3 и шифрование
прикладных токенов.

### 2. Ключи и nonce фиксированного размера {#2-fixed-size-keys-and-nonces}

Типы ключей и nonce являются байтовыми массивами фиксированного размера:
`AesKey128` — это `[Byte; 16]`, `AesKey256` — `[Byte; 32]`, `ChaChaKey` —
`[Byte; 32]`, а AEAD-nonce — `[Byte; 12]`. Ключи или nonce неверного размера
отклоняются на этапе проверки типов, а не молча усекаются или вызывают панику
во время выполнения.

### 3. Выполнение за постоянное время по конструкции {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Примитивы этого уровня реализованы на чистом Verum и структурированы на
уровне исходного кода так, чтобы исключать утечки по времени, зависящие от
секретов:

- отсутствие ветвлений потока управления, зависящих от секретных данных;
- отсутствие обращений к памяти с индексацией по секрету (за отмеченным
  исключением табличных поисков S-box в AES — см.
  [`cipher`](/ru/docs/stdlib/security/cipher#side-channels));
- фиксированные границы циклов;
- стойкие к атакам по времени сравнения через
  [`core.subtle.constant_time.constant_time_eq`](/ru/docs/stdlib/subtle).

Все криптографические алгоритмы компилируются напрямую через VBC и нативное
понижение LLVM без внешних библиотек C и отдельных прослоек аппаратного
ускорения. Автоматическая верификация кодогенерации на постоянное время
компилятором пока не включена; см. [`core.subtle`](/ru/docs/stdlib/subtle).

### 4. Соответствие стандартам {#4-standards-aligned}

Реализации следуют опубликованным стандартам и тестовым векторам известных
ответов (статус выполнения по каждому алгоритму в интерпретаторе и AOT
приведён в разделе [Статус во время выполнения](#runtime-status)):

- FIPS 180-4 (SHA-2), FIPS 202 (SHA-3 / SHAKE), FIPS 197 (AES), SP 800-38D (AES-GCM)
- FIPS 203 (ML-KEM), FIPS 204 (ML-DSA), FIPS 205 (SLH-DSA / SPHINCS+)
- RFC 2104 / 4231 (HMAC), RFC 5869 (HKDF), RFC 8018 (PBKDF2), RFC 9106 (Argon2id)
- RFC 7748 (X25519), RFC 8032 (Ed25519), FIPS 186-4 (P-256), RFC 8017 (RSA PKCS#1 v1.5 / PSS / OAEP)
- RFC 8439 (ChaCha20-Poly1305), RFC 9180 (HPKE), RFC 9381 (ECVRF)
- RFC 5280 (X.509), RFC 7515 / 7519 (JWS / JWT), RFC 9052 (COSE), RFC 4226 / 6238 (HOTP / TOTP)
- RFC 6962 / 9162 (журналы сертификатов / прозрачности), TUF, SLSA / in-toto / DSSE, Sigstore, WebAuthn / FIDO2, OIDC
- IETF draft-irtf-cfrg-bls-signature (BLS12-381), Halo2 + KZG10, STARK + FRI

## Карта модулей {#module-map}

```text
# Байтовые примитивы Ring 1.5 ниже core.security:
#   core/hash/    — контрольные суммы / быстрые / крипто / устаревшие (stdlib/hash)
#   core/mac/     — HMAC-SHA-{1,256,384,512}, Poly1305                 (stdlib/mac)
#   core/random/  — стойкий CSPRNG и детерминированный ПГСЧ           (stdlib/random)
#   core/subtle/  — сравнение за постоянное время, обнуление          (stdlib/subtle)

core/security/
├── kdf/
│   ├── hkdf.vr             — HKDF-SHA-{256, 384, 512} (Ring 1.5)
│   ├── pbkdf2.vr           — PBKDF2-HMAC-SHA-{256, 384, 512} (Ring 1.5)
│   └── argon2.vr           — Argon2id + BLAKE2b (RFC 9106, Ring 5)
├── cipher/
│   ├── aes.vr              — блочный шифр AES-128 / AES-256 (Ring 1.5)
│   └── chacha20.vr         — поточный шифр ChaCha20 (Ring 1.5)
├── aead/
│   ├── aes_gcm.vr          — AES-128-GCM / AES-256-GCM (Ring 1.5)
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 (Ring 1.5)
├── ecc/
│   ├── ed25519.vr          — подписи Ed25519 (RFC 8032, Ring 1.5)
│   ├── p256.vr             — NIST P-256 ECDSA + ECDH (Ring 1.5)
│   ├── x25519.vr           — Curve25519 ECDH (RFC 7748, Ring 1.5)
│   ├── vrf.vr              — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381, Ring 1.5)
│   └── bls12_381.vr        — спаривания, агрегированные и пороговые подписи BLS12-381 (Ring 1.5)
├── sig/
│   └── rsa.vr              — проверка RSASSA-PKCS1-v1_5 и RSA-PSS (Ring 5)
├── encrypt/
│   └── rsa_oaep.vr         — шифрование с открытым ключом RSA-OAEP (Ring 5)
├── pq/
│   ├── ml_kem.vr           — ML-KEM-512/768/1024 (FIPS 203, Ring 5)
│   ├── ml_dsa.vr           — ML-DSA-44/65/87 (FIPS 204, Ring 5)
│   └── sphincs_plus.vr     — SLH-DSA / SPHINCS+ (FIPS 205, Ring 5)
├── zk/
│   ├── halo2/              — Halo2 + KZG10 над BLS12-381 (circuit, srs, prover, verifier, engine)
│   └── stark/              — прозрачные доказательства STARK + FRI (air, prover, verifier, engine)
├── x509/                   — DER-сертификаты X.509, расширения, валидация цепочек/путей,
│                             хранилище доверия, SPKI, SCT, клиенты CRL/OCSP и верификатор (Ring 5 / 5.5)
├── jwt.vr                  — JSON Web Tokens (RFC 7519 / 7515)
├── cose.vr                 — CBOR Object Signing and Encryption (RFC 9052)
├── otp.vr                  — HOTP (RFC 4226) и TOTP (RFC 6238)
├── password_hash.vr        — модульный формат PHC (PBKDF2-HMAC-SHA256 + Argon2id)
├── token.vr                — криптографические случайные токены (URL-safe, hex, цифровые)
├── hpke/                   — гибридное шифрование с открытым ключом (RFC 9180)
├── merkle.vr               — двоичное дерево Меркла RFC 6962 и доказательства включения
├── transparency_log.vr     — журнал прозрачности append-only, контрольные точки, доказательства согласованности (Ring 5.5)
├── provenance.vr           — конверты DSSE, утверждения in-toto, аттестации SLSA Build L3
├── tuf/                    — The Update Framework (клиент, репозиторий, проверка ролей; Ring 5.5)
├── sigstore/               — бесключевая проверка подписи (Fulcio, Rekor, контрольные точки; Ring 5.5)
├── webauthn/               — церемонии регистрации и аутентификации FIDO2 / WebAuthn
├── oidc.vr                 — обнаружение OpenID Connect, кэш JWKS, проверка токенов (Ring 5.5)
├── spiffe/
│   ├── id.vr               — разбор SPIFFE URI (Ring 5)
│   ├── svid.vr             — типы X.509-SVID и JWT-SVID (Ring 5)
│   └── workload_api.vr     — клиент SPIRE Workload API (Ring 5.5)
├── secrets/
│   ├── core_protocol.vr    — протокол SecretStore (Ring 5.5)
│   ├── aws.vr              — клиент AWS Secrets Manager (Ring 5.5)
│   ├── gcp.vr              — клиент GCP Secret Manager (Ring 5.5)
│   └── vault.vr            — клиент HashiCorp Vault KV v2 (Ring 5.5)
├── aws_credentials.vr      — общие учётные данные AWS IAM / STS (Ring 5)
├── permission.vr           — контроль разрешений маршрутизатора времени выполнения (`PermissionScope`, `check_permission`)
├── labels.vr               — теги классификации времени выполнения (`Label`, `Labeled<T>`, `flows_to`, `join`)
└── regions.vr              — модель исчисления регионов Тофте — Талпина
```

Зонтичный модуль `core.security` реэкспортирует `Sha256`, `Sha1`, `Blake3`,
`blake3`, `blake3_keyed`, `blake3_derive_key`, `HmacSha256`,
`hmac_sha256`, `hkdf_extract_sha256`, `hkdf_expand_sha256`,
`hkdf_sha256`, `HkdfError`, `constant_time_eq` и `constant_time_compare`.

## Выбор модуля безопасности {#choosing-a-security-module}

| Задача | Модуль (модули) | Ring | Отдельная страница |
| --- | --- | --- | --- |
| Аутентифицированное шифрование (AES-GCM, ChaCha20-Poly1305) | `core.security.aead` | Ring 1.5 | [AEAD](./aead) |
| Вывод ключей и хеширование паролей (HKDF, PBKDF2, Argon2id) | `core.security.kdf`, `core.security.password_hash` | Ring 1.5 / 5 | [KDF](./kdf) |
| Цифровые подписи и обмен ключами (Ed25519, P-256, X25519, BLS12-381, RSA) | `core.security.ecc`, `core.security.sig.rsa` | Ring 1.5 / 5 | [ECC](./ecc) |
| Постквантовые KEM и подписи (ML-KEM, ML-DSA, SLH-DSA) | `core.security.pq` | Ring 5 | [Постквантовая криптография](./pq) |
| Доказательства с нулевым разглашением (Halo2/KZG10, STARK/FRI) | `core.security.zk` | Ring 5 | [Нулевое разглашение](./zk) |
| Токены, MFA, WebAuthn, HPKE, Меркл и цепочка поставок (JWT, COSE, TOTP, TUF, Sigstore) | `core.security.{jwt, cose, otp, webauthn, hpke, tuf, sigstore, provenance}` | Ring 5 / 5.5 | [Примитивы аутентификации](./auth-primitives) |
| Идентификация рабочих нагрузок (SPIFFE / SPIRE SVID) и облачные хранилища секретов | `core.security.spiffe`, `core.security.secrets` | Ring 5 / 5.5 | [SPIFFE](./spiffe) · [Секреты](./secrets) |
| Контроль разрешений времени выполнения, метки IFC и времена жизни регионов | `core.security.{permission, labels, regions}` | Ring 5 | [Возможности](./capabilities) · [Метки](./labels) · [Регионы](./regions) |

## Быстрый старт {#quick-start}

```verum
mount core.collections.list.{List};
mount core.security.{Sha256, hmac_sha256, hkdf_sha256, constant_time_eq};

fn main() {
    let payload: [Byte; 5] = [0x68_u8, 0x65_u8, 0x6C_u8, 0x6C_u8, 0x6F_u8];
    let digest = Sha256.digest(&payload[..]);

    let key: [Byte; 4] = [0x01_u8, 0x02_u8, 0x03_u8, 0x04_u8];
    let tag_a = hmac_sha256(&key[..], &digest[..]);
    let tag_b = hmac_sha256(&key[..], &digest[..]);
    assert(constant_time_eq(&tag_a[..], &tag_b[..]));

    let mut derived: List<Byte> = List.new();
    let salt: [Byte; 0] = [];
    let info: [Byte; 4] = [0x76_u8, 0x31_u8, 0x2D_u8, 0x6B_u8];
    hkdf_sha256(&salt[..], &key[..], &info[..], 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);
    print(f"security quick start ok: {derived.len()}B\n");
}
```

## Карта документации {#documentation-map}

### Криптографические примитивы {#cryptographic-primitives}

- [**`kdf`**](/ru/docs/stdlib/security/kdf) — HKDF, PBKDF2-HMAC и Argon2id
- [**`cipher`**](/ru/docs/stdlib/security/cipher) — AES-128 / AES-256 и ChaCha20
- [**`aead`**](/ru/docs/stdlib/security/aead) — AES-GCM и ChaCha20-Poly1305
- [**`ecc`**](/ru/docs/stdlib/security/ecc) — Ed25519, NIST P-256, X25519, ECVRF и BLS12-381
- [**`pq`**](/ru/docs/stdlib/security/pq) — ML-KEM, ML-DSA и SLH-DSA (SPHINCS+)
- [**`zk`**](/ru/docs/stdlib/security/zk) — Halo2 + KZG10 и STARK + FRI

### Аутентификация, токены и примитивы более высокого уровня {#authentication-tokens-and-higher-level-primitives}

- [**`auth-primitives`**](/ru/docs/stdlib/security/auth-primitives) — JWT, COSE, HOTP/TOTP, `token`, PHC `password_hash` (PBKDF2 + Argon2id), HPKE и доказательства Меркла

### Ниже этого модуля — байтовые примитивы {#below-this-module-byte-primitives}

- [**`core.hash`**](/ru/docs/stdlib/hash) — дайджесты по гарантиям: контрольные суммы / быстрые / крипто / устаревшие
- [**`core.mac`**](/ru/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} и Poly1305
- [**`core.random`**](/ru/docs/stdlib/random) — стойкий CSPRNG против детерминированного ПГСЧ
- [**`core.subtle`**](/ru/docs/stdlib/subtle) — сравнение за постоянное время и volatile-обнуление

### Идентичность, секреты и политики {#identity-secrets-and-policy}

- [**`spiffe`**](/ru/docs/stdlib/security/spiffe) — идентификация рабочих нагрузок (SPIFFE / SPIRE)
- [**`secrets`**](/ru/docs/stdlib/security/secrets) — бэкенды секретов AWS, GCP и Vault
- [**`capabilities`**](/ru/docs/stdlib/security/capabilities) — `core.security.permission`, возможности уровня значений и границы аннотаций компилятора
- [**`labels`**](/ru/docs/stdlib/security/labels) — теги классификации времени выполнения и сравнения потоков
- [**`regions`**](/ru/docs/stdlib/security/regions) — модель исчисления регионов Тофте — Талпина

## Покрытие комплектов шифров TLS 1.3 / QUIC {#tls-1-3-quic-cipher-suite-coverage}

Каждый комплект шифров TLS 1.3, согласуемый QUIC, собирается напрямую из
примитивов Ring 1.5:

| Комплект шифров | Хеш | KDF | AEAD | Обмен ключами |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/ru/docs/stdlib/hash) | [`hkdf_sha256`](/ru/docs/stdlib/security/kdf) | [`aes_gcm` (128)](/ru/docs/stdlib/security/aead) | [`x25519`](/ru/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/ru/docs/stdlib/hash) | [`hkdf_sha384`](/ru/docs/stdlib/security/kdf) | [`aes_gcm` (256)](/ru/docs/stdlib/security/aead) | [`x25519`](/ru/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/ru/docs/stdlib/hash) | [`hkdf_sha256`](/ru/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/ru/docs/stdlib/security/aead) | [`x25519`](/ru/docs/stdlib/security/ecc) |

*(NIST P-256 ECDHE также согласуется через `NamedGroup.Secp256r1`; постквантовый гибрид `X25519MLKEM768` можно собрать вручную с помощью Ring 5 [`ml_kem`](/ru/docs/stdlib/security/pq) + `x25519` + `hkdf_sha256`, и он пока не подключён в согласование `core.net.tls13`.)*

## Модель угроз и границы {#threat-model-and-boundaries}

- **Компрометация конечной точки.** Внутрипроцессная криптография не может
  защитить от скомпрометированного хоста или дампа памяти процесса. Храните
  корневые ключи во внешних бэкендах KMS/HSM через
  [`secrets`](/ru/docs/stdlib/security/secrets).
- **Физические сторонние каналы.** Атаки по энергопотреблению, ЭМ-излучению и
  внесению сбоев находятся вне программной области действия.
- **Одноразовые ключи и nonce.** Никогда не используйте повторно ключ Poly1305
  или пару `(key, nonce)` для AEAD.
- **Источник энтропии.** Криптографическая случайность должна поступать из
  [`core.random.secure`](/ru/docs/stdlib/random), но не из
  `core.random.deterministic`.

## Статус во время выполнения {#runtime-status}

| Примитив | Статус | Примечания |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Частично | Чистый Verum; `Sha256.digest` совпадает с векторами FIPS 180-4 в интерпретаторе. Нативное выполнение AOT имеет ограничения представления фиксированных массивов и требует отдельной валидации по каждому алгоритму; см. [`core.hash`](/ru/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Чистый Verum | Губка Keccak-f[1600] на чистом Verum, поддерживающая `Sha3_256`, `Sha3_512`, `Shake128` и `Shake256` (используется совместно с ML-KEM, ML-DSA и SLH-DSA). |
| SHA-1 (устаревший) | Интерпретатор | Чистый Verum (`core.hash.legacy.sha1`); только для совместимости с устаревшими протоколами. |
| BLAKE3 | Интерпретатор | Чистый Verum (`core.hash.crypto.blake3`); бесключевой, ключевой, KDF и XOF режимы. |
| HMAC-SHA-{1, 256, 384, 512} | Частично | Чистый Verum; `hmac_sha256` проходит векторы RFC 4231 в интерпретаторе; нативный AOT требует отдельной валидации. См. [HMAC](/ru/docs/stdlib/mac#hmac). |
| HKDF, PBKDF2, Argon2id | Частично / Чистый Verum | Чистый Verum в `hkdf.vr`, `pbkdf2.vr` и `argon2.vr` (RFC 9106 Argon2id + BLAKE2b); см. [`kdf`](/ru/docs/stdlib/security/kdf). |
| AES-128 / AES-256 (блочный шифр) | Оба уровня | Эталон на чистом Verum проверен на векторах FIPS 197 C.1 / C.3 в интерпретаторе и AOT. |
| AES-GCM | Интерпретатор | Путь с 12-байтовым nonce проверен в интерпретаторе; нативный AOT в настоящее время сталкивается с ограничениями понижения полей упакованных байтовых массивов. |
| ChaCha20 / Poly1305 / ChaCha20-Poly1305 | Интерпретатор | Реализации RFC 8439 на чистом Verum проверены в интерпретаторе; нативный AOT разделяет ограничения понижения упакованных массивов. |
| Ed25519 / P-256 / ECVRF / X25519 | Чистый Verum + интринсик X25519 | Ed25519, P-256 и ECVRF реализованы на чистом Verum в `core/security/ecc/`; X25519 делегирует скалярное умножение `@intrinsic("verum.x25519.scalar_mult")` и воспроизводит векторы RFC 7748 в интерпретаторе. |
| BLS12-381 | Чистый Verum | Арифметика Монтгомери CIOS на чистом Verum, башня `F_{p^2} → F_{p^6} → F_{p^12}`, оптимальное спаривание Ате, хеширование на кривую SSWU по RFC 9380, агрегирование и пороговое объединение по Шамиру (`core/security/ecc/bls12_381.vr`). |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Частично | Проверка (`core/security/sig/rsa.vr`) имеет частичное покрытие на обоих уровнях; шифрование OAEP находится в `core/security/encrypt/rsa_oaep.vr`. |
| ML-KEM / ML-DSA / SLH-DSA | Чистый Verum | Реализации FIPS 203, FIPS 204 и FIPS 205 на чистом Verum в `core/security/pq/`. |
| Halo2 + KZG10 и STARK + FRI | Чистый Verum | Движки на чистом Verum в `core/security/zk/halo2/` и `core/security/zk/stark/`. |
| X.509 / TUF / Sigstore / Transparency Log / WebAuthn / OIDC / Provenance | Частично | Модули на чистом Verum в `core/security/`; наборы тестов соответствия в интерпретаторе проходят для подмодулей `x509` (включая `ext/key_usage`, `name`, `ocsp`, `path_building`, `path_validation`, `sct`, `server_identity`, `spki`, `time`, `trust_store`), `tuf.{canonical, repository, role_verify}`, `sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}`, `transparency_log`, `webauthn.{attestation, authenticator_data, cose_key}`, `oidc` и `provenance`, тогда как `sigstore/rekor`, `webauthn/types` и `x509/validity_test` остаются непроверенными. |
| Labels / JWT / Примитивы аутентификации | Частично | Наборы тестов соответствия в интерпретаторе проходят для `labels`, `jwt`, `cose`, `otp`, `password_hash`, `token`, `hpke`, `merkle`, `permission` и `regions`; паритет нативного AOT требует отдельной валидации. |

## См. также {#see-also}

- [Руководство по безопасности](/ru/docs/guides/security) — практические приёмы безопасности приложений
- [Безопасность памяти CBGR](/ru/docs/language/cbgr) — трёхуровневая модель ссылок
- [Контракты и верификация](/ru/docs/verification/contracts) — формальные аннотации контрактов
- [`core.net`](/ru/docs/stdlib/net) — потребители TLS 1.3, QUIC и HTTP/3
