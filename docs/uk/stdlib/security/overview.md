---
sidebar_position: 1
title: "security — огляд"
description: "Примітиви безпеки Verum — криптографія, PKI, верифікація ланцюга постачання, мітки класифікації часу виконання, регіони, контроль повноважень, ідентичність робочих навантажень та секрети."
status: partial
status_detail: "Охоплює Кільце 1.5 (aead, cipher, ecc, kdf.hkdf, kdf.pbkdf2), Кільце 5 (доменна безпека) та Кільце 5.5 (інтеграційні клієнти). Набори тестів відповідності в інтерпретаторі проходять для aead, cipher, ecc, kdf.{hkdf, pbkdf2}, pq.{ml_kem, ml_dsa, sphincs_plus}, zk.{halo2, stark.air}, примітивів автентифікації (jwt, cose, otp, password_hash, token, hpke, merkle), transparency_log, підмодулів x509 (зокрема ext/key_usage, name, ocsp, path_building, path_validation, sct, server_identity, spki, time, trust_store), tuf.{canonical, repository, role_verify}, sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}, webauthn.{attestation, authenticator_data, cose_key}, oidc, provenance, spiffe.{id, svid}, secrets.{core_protocol, aws, gcp, vault}, aws_credentials, permission, labels, regions, sig.rsa та encrypt.rsa_oaep, із виміряним частковим покриттям у kdf.argon2 (швидкі набори), sigstore.rekor, util.zeroize та webauthn.types; x509 validity_test, zk.stark.verifier і паритет нативного AOT потребують окремої валідації."
locale: "uk"
canonicalId: "stdlib/security/overview"
canonicalSha256: "70c27312c22b2e9e"
slug: "/uk/docs/stdlib/security/overview"
---

# `core.security` — огляд {#core-security-overview}

**Кільце 1.5 (`byte-primitive`) / Кільце 5 (`domain`) / Кільце 5.5 (`integration-client`) — Консолідована бібліотека безпеки чистою мовою Verum**

Піддерево `core.security` — це консолідований рівень безпеки Verum.
Тут немає ані паралельних криптографічних стеків, ані прошарків C FFI:
TLS 1.3, QUIC, SPIFFE, WebAuthn, Sigstore, TUF та токени рівня застосунку
побудовано на тих самих реалізаціях чистою мовою Verum.

Побайтові примітиви без залежностей від політик довіри розташовані нижче цього
піддерева в Кільці 1.5 (`core.hash`, `core.mac`, `core.random`,
`core.subtle`), тоді як чисті криптографічні алгоритми всередині
`core.security` (`cipher`, `aead`, `ecc`, `kdf.hkdf`, `kdf.pbkdf2`)
також належать до Кільця 1.5, щоб `core.net` і `core.cog` могли споживати їх
без висхідних залежностей. Мережеві клієнти (`spiffe.workload_api`,
`x509.{crl_client, ocsp_client, verifier}`, `sigstore`, `tuf`, `oidc`,
`transparency_log`, `secrets`) розташовані в Кільці 5.5 поверх `core.net`.

## Принципи проєктування {#design-principles}

### 1. Єдиний горизонтальний рівень, нуль дублювання {#1-single-horizontal-layer-zero-duplication}

Криптографічні примітиви живуть в одному місці й поділяються між протоколами
та кодом користувача. Коли QUIC запечатує пакет, він викликає ту саму
`core.security.aead.chacha20_poly1305`, яку використовують TLS 1.3 і шифрування
токенів застосунку.

### 2. Ключі та nonce фіксованого розміру {#2-fixed-size-keys-and-nonces}

Типи ключів і nonce є байтовими масивами фіксованого розміру: `AesKey128` — це
`[Byte; 16]`, `AesKey256` — `[Byte; 32]`, `ChaChaKey` — `[Byte; 32]`,
а nonce AEAD — `[Byte; 12]`. Ключі або nonce неправильного розміру відхиляються
на етапі перевірки типів замість тихого обрізання чи паніки під час виконання.

### 3. Константний час за побудовою {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Примітиви цього шару реалізовані чистою мовою Verum і структуровані на рівні
вихідного коду так, щоб уникати залежних від секретів часових витоків:

- жодних умовних переходів потоку керування, залежних від секрету;
- жодних звернень до пам’яті за індексом, залежним від секрету (за
  зазначеним винятком пошуку в таблиці S-box AES — див.
  [`cipher`](/uk/docs/stdlib/security/cipher#side-channels));
- фіксовані межі ітерацій;
- безпечні до таймінг-атак порівняння через
  [`core.subtle.constant_time.constant_time_eq`](/uk/docs/stdlib/subtle).

Усі криптографічні алгоритми компілюються напряму через VBC та нативне
зниження LLVM без зовнішніх бібліотек C чи окремих прошарків апаратного
прискорення. Автоматична перевірка кодогенерації за сталий час на рівні
компілятора ще не ввімкнена; див. [`core.subtle`](/uk/docs/stdlib/subtle).

### 4. Відповідність стандартам {#4-standards-aligned}

Реалізації відповідають опублікованим стандартам і тестовим векторам відомих
відповідей (стан виконання за алгоритмами на рівнях інтерпретатора та AOT
підсумовано в розділі [Стан часу виконання](#runtime-status)):

- FIPS 180-4 (SHA-2), FIPS 202 (SHA-3 / SHAKE), FIPS 197 (AES), SP 800-38D (AES-GCM)
- FIPS 203 (ML-KEM), FIPS 204 (ML-DSA), FIPS 205 (SLH-DSA / SPHINCS+)
- RFC 2104 / 4231 (HMAC), RFC 5869 (HKDF), RFC 8018 (PBKDF2), RFC 9106 (Argon2id)
- RFC 7748 (X25519), RFC 8032 (Ed25519), FIPS 186-4 (P-256), RFC 8017 (RSA PKCS#1 v1.5 / PSS / OAEP)
- RFC 8439 (ChaCha20-Poly1305), RFC 9180 (HPKE), RFC 9381 (ECVRF)
- RFC 5280 (X.509), RFC 7515 / 7519 (JWS / JWT), RFC 9052 (COSE), RFC 4226 / 6238 (HOTP / TOTP)
- RFC 6962 / 9162 (журнали сертифікатів / прозорості), TUF, SLSA / in-toto / DSSE, Sigstore, WebAuthn / FIDO2, OIDC
- IETF draft-irtf-cfrg-bls-signature (BLS12-381), Halo2 + KZG10, STARK + FRI

## Карта модулів {#module-map}

```text
# Побайтові примітиви Кільця 1.5 нижче core.security:
#   core/hash/    — checksum / fast / crypto / legacy   (stdlib/hash)
#   core/mac/     — HMAC-SHA-{1,256,384,512}, Poly1305  (stdlib/mac)
#   core/random/  — secure CSPRNG проти deterministic   (stdlib/random)
#   core/subtle/  — порівняння за сталий час, занулення (stdlib/subtle)

core/security/
├── kdf/
│   ├── hkdf.vr             — HKDF-SHA-{256, 384, 512} (Кільце 1.5)
│   ├── pbkdf2.vr           — PBKDF2-HMAC-SHA-{256, 384, 512} (Кільце 1.5)
│   └── argon2.vr           — Argon2id + BLAKE2b (RFC 9106, Кільце 5)
├── cipher/
│   ├── aes.vr              — блоковий шифр AES-128 / AES-256 (Кільце 1.5)
│   └── chacha20.vr         — потоковий шифр ChaCha20 (Кільце 1.5)
├── aead/
│   ├── aes_gcm.vr          — AES-128-GCM / AES-256-GCM (Кільце 1.5)
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 (Кільце 1.5)
├── ecc/
│   ├── ed25519.vr          — підписи Ed25519 (RFC 8032, Кільце 1.5)
│   ├── p256.vr             — NIST P-256 ECDSA + ECDH (Кільце 1.5)
│   ├── x25519.vr           — Curve25519 ECDH (RFC 7748, Кільце 1.5)
│   ├── vrf.vr              — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381, Кільце 1.5)
│   └── bls12_381.vr        — парування, агрегація та порогові підписи BLS12-381 (Кільце 1.5)
├── sig/
│   └── rsa.vr              — перевірка RSASSA-PKCS1-v1_5 та RSA-PSS (Кільце 5)
├── encrypt/
│   └── rsa_oaep.vr         — шифрування відкритим ключем RSA-OAEP (Кільце 5)
├── pq/
│   ├── ml_kem.vr           — ML-KEM-512/768/1024 (FIPS 203, Кільце 5)
│   ├── ml_dsa.vr           — ML-DSA-44/65/87 (FIPS 204, Кільце 5)
│   └── sphincs_plus.vr     — SLH-DSA / SPHINCS+ (FIPS 205, Кільце 5)
├── zk/
│   ├── halo2/              — Halo2 + KZG10 над BLS12-381 (circuit, srs, prover, verifier, engine)
│   └── stark/              — прозорі доведення STARK + FRI (air, prover, verifier, engine)
├── x509/                   — DER-сертифікати X.509, розширення, валідація ланцюга/шляху,
│                             сховище довіри, SPKI, SCT, клієнти та перевіряльник CRL/OCSP (Кільце 5 / 5.5)
├── jwt.vr                  — JSON Web Tokens (RFC 7519 / 7515)
├── cose.vr                 — CBOR Object Signing and Encryption (RFC 9052)
├── otp.vr                  — HOTP (RFC 4226) та TOTP (RFC 6238)
├── password_hash.vr        — модульний формат PHC (PBKDF2-HMAC-SHA256 + Argon2id)
├── token.vr                — криптографічно випадкові токени (URL-safe, hex, числові)
├── hpke/                   — Hybrid Public Key Encryption (RFC 9180)
├── merkle.vr               — двійкове дерево Меркла RFC 6962 та доведення належності
├── transparency_log.vr     — журнал прозорості лише на дописування, контрольні точки, доведення узгодженості (Кільце 5.5)
├── provenance.vr           — конверти DSSE, твердження in-toto, атестації SLSA Build L3
├── tuf/                    — The Update Framework (клієнт, репозиторій, верифікація ролей; Кільце 5.5)
├── sigstore/               — перевірка безключового підписання (Fulcio, Rekor, контрольні точки; Кільце 5.5)
├── webauthn/               — церемонії реєстрації та автентифікації FIDO2 / WebAuthn
├── oidc.vr                 — виявлення OpenID Connect, кеш JWKS, перевірка токенів (Кільце 5.5)
├── spiffe/
│   ├── id.vr               — розбір URI SPIFFE (Кільце 5)
│   ├── svid.vr             — типи X.509-SVID і JWT-SVID (Кільце 5)
│   └── workload_api.vr     — клієнт SPIRE Workload API (Кільце 5.5)
├── secrets/
│   ├── core_protocol.vr    — протокол SecretStore (Кільце 5.5)
│   ├── aws.vr              — клієнт AWS Secrets Manager (Кільце 5.5)
│   ├── gcp.vr              — клієнт GCP Secret Manager (Кільце 5.5)
│   └── vault.vr            — клієнт HashiCorp Vault KV v2 (Кільце 5.5)
├── aws_credentials.vr      — спільний матеріал облікових даних AWS IAM / STS (Кільце 5)
├── permission.vr           — маршрутизатор повноважень часу виконання (`PermissionScope`, `check_permission`)
├── labels.vr               — мітки класифікації часу виконання (`Label`, `Labeled<T>`, `flows_to`, `join`)
└── regions.vr              — модель обчислення регіонів Тофте–Тальпіна
```

Парасольковий модуль `core.security` реекспортує `Sha256`, `Sha1`, `Blake3`,
`blake3`, `blake3_keyed`, `blake3_derive_key`, `HmacSha256`,
`hmac_sha256`, `hkdf_extract_sha256`, `hkdf_expand_sha256`,
`hkdf_sha256`, `HkdfError`, `constant_time_eq` та
`constant_time_compare`.

## Вибір модуля безпеки {#choosing-a-security-module}

| Потреба | Модуль(і) | Ring | Окрема сторінка |
| --- | --- | --- | --- |
| Автентифіковане шифрування (AES-GCM, ChaCha20-Poly1305) | `core.security.aead` | Ring 1.5 | [AEAD](./aead) |
| Виведення ключів і хешування паролів (HKDF, PBKDF2, Argon2id) | `core.security.kdf`, `core.security.password_hash` | Ring 1.5 / 5 | [KDF](./kdf) |
| Цифрові підписи та обмін ключами (Ed25519, P-256, X25519, BLS12-381, RSA) | `core.security.ecc`, `core.security.sig.rsa` | Ring 1.5 / 5 | [ECC](./ecc) |
| Постквантові KEM і підписи (ML-KEM, ML-DSA, SLH-DSA) | `core.security.pq` | Ring 5 | [Постквантова криптографія](./pq) |
| Доведення з нульовим розголошенням (Halo2/KZG10, STARK/FRI) | `core.security.zk` | Ring 5 | [Нульове розголошення](./zk) |
| Токени, MFA, WebAuthn, HPKE, Меркл і ланцюг постачання (JWT, COSE, TOTP, TUF, Sigstore) | `core.security.{jwt, cose, otp, webauthn, hpke, tuf, sigstore, provenance}` | Ring 5 / 5.5 | [Примітиви автентифікації](./auth-primitives) |
| Ідентичність робочих навантажень (SPIFFE / SPIRE SVID) та хмарні сховища секретів | `core.security.spiffe`, `core.security.secrets` | Ring 5 / 5.5 | [SPIFFE](./spiffe) · [Секрети](./secrets) |
| Контроль повноважень часу виконання, мітки IFC та часи життя регіонів | `core.security.{permission, labels, regions}` | Ring 5 | [Повноваження](./capabilities) · [Мітки](./labels) · [Регіони](./regions) |

## Швидкий старт {#quick-start}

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

## Карта документації {#documentation-map}

### Криптографічні примітиви {#cryptographic-primitives}

- [**`kdf`**](/uk/docs/stdlib/security/kdf) — HKDF, PBKDF2-HMAC та Argon2id
- [**`cipher`**](/uk/docs/stdlib/security/cipher) — AES-128 / AES-256 та ChaCha20
- [**`aead`**](/uk/docs/stdlib/security/aead) — AES-GCM та ChaCha20-Poly1305
- [**`ecc`**](/uk/docs/stdlib/security/ecc) — Ed25519, NIST P-256, X25519, ECVRF та BLS12-381
- [**`pq`**](/uk/docs/stdlib/security/pq) — ML-KEM, ML-DSA та SLH-DSA (SPHINCS+)
- [**`zk`**](/uk/docs/stdlib/security/zk) — Halo2 + KZG10 та STARK + FRI

### Автентифікація, токени та вищорівневі примітиви {#authentication-tokens-and-higher-level-primitives}

- [**`auth-primitives`**](/uk/docs/stdlib/security/auth-primitives) — JWT, COSE, HOTP/TOTP, `token`, PHC `password_hash` (PBKDF2 + Argon2id), HPKE та доведення Меркла

### Нижче цього модуля — побайтові примітиви {#below-this-module-byte-primitives}

- [**`core.hash`**](/uk/docs/stdlib/hash) — дайджести, згруповані за гарантіями: checksum / fast / crypto / legacy
- [**`core.mac`**](/uk/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} і Poly1305
- [**`core.random`**](/uk/docs/stdlib/random) — криптографічно стійкий CSPRNG проти детермінованого PRNG
- [**`core.subtle`**](/uk/docs/stdlib/subtle) — порівняння за сталий час і волатильне занулення

### Ідентичність, секрети та політики {#identity-secrets-and-policy}

- [**`spiffe`**](/uk/docs/stdlib/security/spiffe) — ідентичність робочих навантажень (SPIFFE / SPIRE)
- [**`secrets`**](/uk/docs/stdlib/security/secrets) — бекенди секретів AWS, GCP та Vault
- [**`capabilities`**](/uk/docs/stdlib/security/capabilities) — `core.security.permission`, можливості на рівні значень та межі анотацій компілятора
- [**`labels`**](/uk/docs/stdlib/security/labels) — мітки класифікації часу виконання та порівняння потоків
- [**`regions`**](/uk/docs/stdlib/security/regions) — модель обчислення регіонів Тофте–Тальпіна

## Покриття наборів шифрів TLS 1.3 / QUIC {#tls-1-3-quic-cipher-suite-coverage}

Кожен набір шифрів TLS 1.3, узгоджуваний QUIC, компонується безпосередньо
з примітивів Кільця 1.5:

| Набір шифрів | Хеш | KDF | AEAD | Обмін ключами |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/uk/docs/stdlib/hash) | [`hkdf_sha256`](/uk/docs/stdlib/security/kdf) | [`aes_gcm` (128)](/uk/docs/stdlib/security/aead) | [`x25519`](/uk/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/uk/docs/stdlib/hash) | [`hkdf_sha384`](/uk/docs/stdlib/security/kdf) | [`aes_gcm` (256)](/uk/docs/stdlib/security/aead) | [`x25519`](/uk/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/uk/docs/stdlib/hash) | [`hkdf_sha256`](/uk/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/uk/docs/stdlib/security/aead) | [`x25519`](/uk/docs/stdlib/security/ecc) |

*(NIST P-256 ECDHE також узгоджується через `NamedGroup.Secp256r1`; постквантовий гібрид `X25519MLKEM768` можна скомпонувати вручну за допомогою [`ml_kem`](/uk/docs/stdlib/security/pq) Кільця 5 + `x25519` + `hkdf_sha256`, і він ще не підключений до узгодження в `core.net.tls13`.)*

## Модель загроз і межі {#threat-model-and-boundaries}

- **Компрометація кінцевої точки.** Внутрішньопроцесна криптографія не може
  захистити від скомпрометованого хоста чи дампа пам’яті процесу. Зберігайте
  кореневі ключі в зовнішніх бекендах KMS/HSM через [`secrets`](/uk/docs/stdlib/security/secrets).
- **Фізичні побічні канали.** Атаки за живленням, електромагнітним
  випромінюванням та внесенням несправностей перебувають поза межами
  програмної області.
- **Одноразові ключі та nonce.** Ніколи не використовуйте повторно ключ
  Poly1305 або пару AEAD `(key, nonce)`.
- **Джерело ентропії.** Криптографічна випадковість повинна надходити з
  [`core.random.secure`](/uk/docs/stdlib/random), і ніколи з
  `core.random.deterministic`.

## Стан часу виконання {#runtime-status}

| Примітив | Статус | Примітки |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Частково | Чистий Verum; `Sha256.digest` збігається з векторами FIPS 180-4 під інтерпретатором. Нативне виконання AOT має обмеження представлення масивів фіксованого розміру й потребує окремої валідації для кожного алгоритму; див. [`core.hash`](/uk/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Чистий Verum | Губка Keccak-f[1600] чистою мовою Verum, що підтримує `Sha3_256`, `Sha3_512`, `Shake128` і `Shake256` (спільна з ML-KEM, ML-DSA та SLH-DSA). |
| SHA-1 (застарілий) | Інтерпретатор | Чистий Verum (`core.hash.legacy.sha1`); лише для сумісності зі старими протоколами. |
| BLAKE3 | Інтерпретатор | Чистий Verum (`core.hash.crypto.blake3`); безключовий, ключовий режими, режим KDF і XOF. |
| HMAC-SHA-{1, 256, 384, 512} | Частково | Чистий Verum; `hmac_sha256` проходить вектори RFC 4231 під інтерпретатором; нативний AOT потребує окремої валідації. Див. [HMAC](/uk/docs/stdlib/mac#hmac). |
| HKDF, PBKDF2, Argon2id | Частково / Чистий Verum | Чистий Verum у `hkdf.vr`, `pbkdf2.vr` і `argon2.vr` (RFC 9106 Argon2id + BLAKE2b); див. [`kdf`](/uk/docs/stdlib/security/kdf). |
| AES-128 / AES-256 (блоковий шифр) | Обидва рівні | Еталон чистою мовою Verum, перевірений за векторами FIPS 197 C.1 / C.3 в інтерпретаторі та AOT. |
| AES-GCM | Інтерпретатор | Шлях із 12-байтовим nonce верифіковано під інтерпретатором; нативний AOT наразі стикається з обмеженнями пониження полів упакованих масивів байтів. |
| ChaCha20 / Poly1305 / ChaCha20-Poly1305 | Інтерпретатор | Реалізації RFC 8439 чистою мовою Verum, верифіковані під інтерпретатором; нативний AOT поділяє обмеження пониження упакованих масивів. |
| Ed25519 / P-256 / ECVRF / X25519 | Чистий Verum + інтринсик X25519 | Ed25519, P-256 та ECVRF реалізовані чистою мовою Verum у `core/security/ecc/`; X25519 делегує скалярне множення до `@intrinsic("verum.x25519.scalar_mult")` і відтворює вектори RFC 7748 в інтерпретаторі. |
| BLS12-381 | Чистий Verum | Арифметика Монтгомері CIOS чистою мовою Verum, вежа `F_{p^2} → F_{p^6} → F_{p^12}`, оптимальне парування Ате, hash-to-curve SSWU за RFC 9380, агрегація та порогове об’єднання Шаміра (`core/security/ecc/bls12_381.vr`). |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Частково | Перевірка (`core/security/sig/rsa.vr`) має часткове дворіневе покриття; шифрування OAEP міститься в `core/security/encrypt/rsa_oaep.vr`. |
| ML-KEM / ML-DSA / SLH-DSA | Чистий Verum | Реалізації FIPS 203, FIPS 204 і FIPS 205 чистою мовою Verum у `core/security/pq/`. |
| Halo2 + KZG10 і STARK + FRI | Чистий Verum | Рушії чистою мовою Verum у `core/security/zk/halo2/` та `core/security/zk/stark/`. |
| X.509 / TUF / Sigstore / Transparency Log / WebAuthn / OIDC / Provenance | Частково | Модулі чистою мовою Verum у `core/security/`; набори відповідності в інтерпретаторі проходять для підмодулів `x509` (зокрема `ext/key_usage`, `name`, `ocsp`, `path_building`, `path_validation`, `sct`, `server_identity`, `spki`, `time`, `trust_store`), `tuf.{canonical, repository, role_verify}`, `sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}`, `transparency_log`, `webauthn.{attestation, authenticator_data, cose_key}`, `oidc` і `provenance`, тоді як `sigstore/rekor`, `webauthn/types` та `x509/validity_test` залишаються неверифікованими. |
| Labels / JWT / Примітиви автентифікації | Частково | Набори відповідності в інтерпретаторі проходять для `labels`, `jwt`, `cose`, `otp`, `password_hash`, `token`, `hpke`, `merkle`, `permission` і `regions`; паритет нативного AOT потребує окремої валідації. |

## Див. також {#see-also}

- [Посібник із безпеки](/uk/docs/guides/security) — практики безпеки застосунків
- [Безпека пам’яті CBGR](/uk/docs/language/cbgr) — трирівнева модель посилань
- [Контракти та верифікація](/uk/docs/verification/contracts) — формальні анотації контрактів
- [`core.net`](/uk/docs/stdlib/net) — споживачі TLS 1.3, QUIC і HTTP/3
