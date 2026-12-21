---
sidebar_position: 1
title: "security — огляд"
description: "Примітиви безпеки Verum — криптографія, мітки класифікації часу виконання, регіони, повноваження, ідентичність, секрети. Єдина бібліотека промислового стандарту."
locale: "uk"
canonicalId: "stdlib/security/overview"
canonicalSha256: "14cbac91e2f63278"
slug: "/uk/docs/stdlib/security/overview"
---

# `core.security` — огляд {#core-security-overview}

Піддерево `core.security` — це консолідований рівень безпеки Verum.
Воно містить мітки класифікації часу виконання та явні порівняння потоків;
застосунки самі вирішують, як застосовувати ці порівняння. Немає ані
паралельних криптографічних стеків, ані спрощених FFI-обгорток — рівень під
TLS, QUIC, SPIFFE, токенами gRPC і токенами AEAD рівня застосунку є
**тим самим кодом**.

## Принципи проєктування {#design-principles}

### 1. Єдиний горизонтальний рівень, нуль дублювання {#1-single-horizontal-layer-zero-duplication}

Ключове архітектурне рішення: криптографічні примітиви живуть в одному місці —
у `core.security` — і використовуються кожним протоколом. Коли пакету QUIC
потрібен AEAD, він викликає ту саму функцію `aead.chacha20_poly1305`, яку
використовує рівень записів TLS 1.3, і ту саму, яку сам застосунок може
використати для запечатування cookie.

Якщо вам захотілося обгорнути іншу криптографічну бібліотеку «лише для цього
одного випадку», це помилка. Відкрийте issue.

### 2. Ключі та одноразові числа (nonce) з типами-уточненнями {#2-refinement-typed-keys-and-nonces}

Усі типи ключів і nonce є масивами байтів фіксованого розміру. `AesKey128` — це
`[Byte; 16]`, `AesKey256` — `[Byte; 32]`, `ChaChaKey` — `[Byte; 32]`,
кожен AEAD-nonce — `[Byte; 12]` (угода RFC 8446 / RFC 9001).
Ключі або nonce неправильного розміру — це **помилка типізації**, а не умова часу
виконання. Помилки повторного використання nonce, що переслідують шифрувальні API
в інших екосистемах, стає структурно важче допустити.

### 3. Константний час за побудовою {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Кожен примітив на цьому рівні реалізовано чистою мовою Verum і спроєктовано для
виконання за константний час на рівні алгоритму:

- жодних розгалужень, що залежать від секретних даних;
- жодних доступів до пам’яті, індексованих секретними байтами (за зазначеним
  винятком AES, який використовує пошук у S-box — див.
  [`cipher`](/uk/docs/stdlib/security/cipher#side-channels));
- фіксовану кількість ітерацій;
- порівняння за константний час через
  [`core.subtle.constant_time.constant_time_eq`](/uk/docs/stdlib/subtle).

Усі криптографічні алгоритми компілюються безпосередньо через VBC і нативне
пониження LLVM без зовнішніх бібліотек C або окремих прошарків апаратного
прискорення.

### 4. Орієнтація на продакшн, відповідність стандартам {#4-production-first-standards-aligned}

Стандарти алгоритмів визначають очікувану поведінку та тестові вектори.
Відповідність цим векторам у Verum потребує успішного виконання конкретного
API та бекенду; див. [стан часу виконання](#runtime-status) щодо відомих
обмежень.

- FIPS 180-4 (сімейство SHA-2)
- FIPS 197 (AES)
- NIST SP 800-38D (AES-GCM)
- NIST FIPS 203 / 204 / 205 (постквантові ML-KEM / ML-DSA / SLH-DSA)
- RFC 2104 (HMAC), 4231 (тестові вектори HMAC)
- RFC 5869 (HKDF)
- RFC 7748 (Curve25519 / X25519)
- RFC 8032 (Ed25519)
- RFC 8439 (ChaCha20-Poly1305)
- RFC 8446 (TLS 1.3), 9001 (QUIC), 9113 (HTTP/2)
- RFC 9381 (ECVRF — Verifiable Random Function)
- IETF draft-irtf-cfrg-bls-signature (підписи BLS12-381 + порогова агрегація)
- IETF draft-irtf-cfrg-pairing-friendly-curves (закріплення параметрів BLS12-381)
- Специфікація BLAKE3 (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020)
- Специфікація Halo2 (Zcash Foundation, базується на Bowe / Grigg / Hopwood 2019)
- Ben-Sasson et al. STARK + FRI (2018)

## Карта модулів {#module-map}

Дерево нижче точно відповідає `core/security/` — кожне ім’я файлу
пов’язане з окремою сторінкою документації.

```
# Дайджести, MAC, ентропія та примітиви константного часу НЕ тут: це
# обчислення над байтами, вони залежать лише від `core` і живуть
# нижче цього модуля, щоб фільтр Блума міг отримати геш без
# залежності від криптографічного стека.
#
#   core/hash/    — контрольна сума / швидкі / крипто / застарілі (див.: stdlib/hash)
#   core/mac/     — HMAC, Poly1305                                (див.: stdlib/mac)
#   core/random/  — безпечний vs детермінований                   (див.: stdlib/random)
#   core/subtle/  — порівняння за константний час, занулення      (див.: stdlib/subtle)
#
# Нижче залишається лише те, що справді міркує про довіру.

core/security/
├── kdf/
│   └── hkdf.vr         — HKDF-{SHA-256, SHA-384, SHA-512}
├── cipher/
│   ├── aes.vr          — блоковий шифр AES-128 / AES-256
│   └── chacha20.vr     — потоковий шифр ChaCha20
├── aead/
│   ├── aes_gcm.vr      — AEAD AES-128-GCM / AES-256-GCM
│   └── chacha20_poly1305.vr — AEAD ChaCha20-Poly1305
├── ecc/
│   ├── ed25519.vr      — підписи Ed25519 (RFC 8032)
│   ├── p256.vr         — NIST P-256 (FIPS 186-4)
│   ├── x25519.vr       — Curve25519 ECDH (RFC 7748)
│   ├── vrf.vr          — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381)
│   └── bls12_381.vr    — крива зі спарюванням BLS12-381, порогові + агреговані підписи
├── pq/
│   ├── ml_kem.vr       — ML-KEM-512/768/1024 (FIPS 203)
│   ├── ml_dsa.vr       — ML-DSA (FIPS 204)
│   └── sphincs_plus.vr — SLH-DSA / SPHINCS+ (FIPS 205) — 12 наборів параметрів
├── zk/
│   ├── halo2/          — Halo2 + KZG10 (у стилі Plonk над BLS12-381)
│   │   ├── circuit.vr  —   DSL схем (Column / Selector / Gate / Lookup)
│   │   ├── srs.vr      —   універсальний SRS + церемонія
│   │   ├── prover.vr   —   precompute + prove + prove_with_aux
│   │   └── verifier.vr —   verify + verify_batch
│   └── stark/          — STARK + FRI (PQ-безпечний, прозоре налаштування)
│       ├── air.vr      —   AIR DSL (Expr / TransitionConstraint / BoundaryConstraint)
│       ├── prover.vr   —   prove
│       └── verifier.vr —   AirVk + verify + verify_batch
├── spiffe/
│   ├── id.vr           — розбір SPIFFE URI
│   ├── svid.vr         — типи X.509-SVID + JWT-SVID
│   └── workload_api.vr — клієнт SPIRE
├── secrets/
│   ├── core_protocol.vr — абстракція бекендів секретів
│   ├── aws.vr          — AWS Secrets Manager
│   ├── gcp.vr          — GCP Secret Manager
│   └── vault.vr        — HashiCorp Vault
├── labels.vr           — мітки класифікації часу виконання
└── regions.vr          — ізоляція на основі регіонів
```

## Карта документації {#documentation-map}

### Криптографічні примітиви {#cryptographic-primitives}

- [**`kdf`**](/uk/docs/stdlib/security/kdf) — HKDF (Extract/Expand)
- [**`cipher`**](/uk/docs/stdlib/security/cipher) — AES, ChaCha20
- [**`aead`**](/uk/docs/stdlib/security/aead) — AES-GCM, ChaCha20-Poly1305
- [**`ecc`**](/uk/docs/stdlib/security/ecc) — Ed25519, P-256, X25519, ECVRF (RFC 9381), BLS12-381 (спарювання + порогові підписи)
- [**`pq`**](/uk/docs/stdlib/security/pq) — постквантові ML-KEM, ML-DSA, SPHINCS+
- [**`zk`**](/uk/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) та STARK + FRI (PQ-безпечний)

### Нижче цього модуля — байтові примітиви, не політика безпеки {#below-this-module-byte-primitives-not-security-policy}

- [**`core.hash`**](/uk/docs/stdlib/hash) — дайджести, згруповані за гарантіями: контрольна сума / швидкі / крипто / застарілі
- [**`core.mac`**](/uk/docs/stdlib/mac) — сімейство HMAC-SHA + Poly1305
- [**`core.random`**](/uk/docs/stdlib/random) — безпечний (CSPRNG) vs детермінований (відтворюваний)
- [**`core.subtle`**](/uk/docs/stdlib/subtle) — порівняння за константний час, занулення

### Ідентичність, секрети, політика {#identity-secrets-policy}

- [**`spiffe`**](/uk/docs/stdlib/security/spiffe) — ідентичність робочих навантажень (SPIFFE/SPIRE)
- [**`secrets`**](/uk/docs/stdlib/security/secrets) — хмарні бекенди секретів / Vault
- [**`labels`**](/uk/docs/stdlib/security/labels) — мітки часу виконання та порівняння потоків
- [**`regions`**](/uk/docs/stdlib/security/regions) — ізоляція на основі регіонів
- [**`capabilities`**](/uk/docs/stdlib/security/capabilities) — обмеження повноважень і обмеження анотацій

## Покриття наборів шифрів TLS 1.3 / QUIC {#tls-1-3-quic-cipher-suite-coverage}

Ця матриця є конкретним обґрунтуванням твердження про «єдиний горизонтальний
рівень». Кожен набір шифрів TLS 1.3, який узгоджує QUIC, можна реалізувати
лише за допомогою модулів із цього піддерева.

| Набір шифрів | Геш | KDF | AEAD | KEX |
|--------------|-----|-----|------|-----|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/uk/docs/stdlib/hash) | [`hkdf_sha256`](/uk/docs/stdlib/security/kdf) | [`aes_gcm-128`](/uk/docs/stdlib/security/aead) | [`x25519`](/uk/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/uk/docs/stdlib/hash) | [`hkdf_sha384`](/uk/docs/stdlib/security/kdf) | [`aes_gcm-256`](/uk/docs/stdlib/security/aead) | [`x25519`](/uk/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/uk/docs/stdlib/hash) | [`hkdf_sha256`](/uk/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/uk/docs/stdlib/security/aead) | [`x25519`](/uk/docs/stdlib/security/ecc) |
| `X25519MLKEM768` (PQ-гібрид) | — | — | — | [`x25519`](/uk/docs/stdlib/security/ecc) + [`ml_kem-768`](/uk/docs/stdlib/security/pq) |

:::caution{title="Що ця матриця стверджує, а чого ні"}

`X25519`, `ML-KEM`, `ML-DSA`, `SLH-DSA`, `BLS12-381`, `Halo2` та `STARK`
реалізовані чистою мовою Verum без зовнішніх прошарків C або незареєстрованих
інтринсиків. Наскрізна відповідність протоколам усе одно потребує окремої
валідації для кожного алгоритму й рівня виконання; поточний стан окремих
примітивів за рівнями див. у таблиці нижче.

:::

## Модель загроз і чого цей рівень НЕ покриває {#threat-model-and-what-the-layer-does-not-cover}

- **Компрометація кінцевої точки.** Якщо процес скомпрометовано, ніщо в цій
  бібліотеці не запобіжить викраденню ключів. Використовуйте апаратні сховища
  ключів для високоцінних ключів (платформний KMS, HSM через
  [`secrets`](/uk/docs/stdlib/security/secrets)).

- **Фізичні сторонні канали.** Аналіз енергоспоживання, електромагнітні
  випромінювання, акустичні атаки виходять за межі цього рівня. Якщо вам потрібен
  захист від них, виконуйте роботу із секретами всередині TEE (Intel SGX / TDX,
  AMD SEV-SNP, ARM CCA). Дисципліна константного часу цієї бібліотеки захищає
  лише від *часових* сторонніх каналів.

- **Криптоаналітичні злами.** Коли примітив зламано, пом’якшенням з боку
  бібліотеки є позначення його застарілим через попередження часу компіляції
  в наступному релізі та надання шляху міграції. Нижчестоячі протоколи з
  публічними конфігураціями (узгодження наборів шифрів TLS 1.3) прибирають
  зламаний примітив зі своїх налаштувань за замовчуванням, залишаючи його
  доступним під явним прапорцем увімкнення.

- **Неправильне використання одноразових ключів.** Безпека Poly1305 залежить від
  того, щоб MAC-ключ використовувався **рівно один раз**. Конструкція
  [`aead`](/uk/docs/stdlib/security/aead) виводить свіжий ключ Poly1305 із
  ChaCha20 для кожного повідомлення — дотримуйтеся того самого патерну, якщо
  будуєте власну схему.

- **Слабкий ГВЧ.** Уся випадковість у цій бібліотеці надходить із платформного
  CSPRNG (`getrandom(2)`, `arc4random_buf`, `BCryptGenRandom`). НЕ передавайте
  власні «випадкові» байти, якщо вони не походять з аудитованого CSPRNG.

## Зв’язок з іншою документацією Verum {#relationship-to-other-verum-docs}

- **[guides/security](/uk/docs/guides/security)** — високорівневий посібник
  для практиків: чому Verum запобігає за побудовою, а що потребує дисципліни
  програміста.
- **[language/cbgr](/uk/docs/language/cbgr)** — безпека пам’яті.
- **[verification/contracts](/uk/docs/verification/contracts)** — формальні
  контракти для криптографічних функцій (уточнення константного часу,
  інваріанти неповторення nonce у розробці).
- **[stdlib/net](/uk/docs/stdlib/net)** — рівень записів TLS 1.3, QUIC, HTTP/3
  використовують тутешні примітиви.

## Стан часу виконання {#runtime-status}

| Примітив | Стан | Примітки |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Частково | Реалізації чистою мовою Verum; `Sha256.digest` відповідає тестовим векторам FIPS 180-4 в інтерпретаторі. Нативне виконання дайджестів у AOT зберігає обмеження представлення масивів фіксованого розміру й потребує окремої валідації для кожного алгоритму; див. [`core.hash`](/uk/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Чистий Verum | Губка Keccak-f[1600] чистою мовою Verum із підтримкою SHA3-256/384/512 і SHAKE128/256 (спільно з ML-KEM, ML-DSA та SLH-DSA). |
| SHA-1 (застарілий) | Інтерпретатор | Чистий Verum; відповідає еталонним векторам (`abc` → `a9993e36…`) в інтерпретаторі; нативне виконання в AOT обмежене пониженням полів фіксованих байтових масивів. |
| BLAKE3 | Інтерпретатор | Чистий Verum; відповідає еталонним векторам (`abc` → `6437b3ac…`) в інтерпретаторі; нативне виконання в AOT обмежене пониженням полів фіксованих байтових масивів. |
| HMAC-SHA-{256,384,512} | Частково | Чистий Verum; `hmac_sha256` проходить тестові вектори RFC 4231 в інтерпретаторі; нативне виконання в AOT потребує окремої перевірки. Див. [HMAC](/uk/docs/stdlib/mac#hmac). |
| HKDF-SHA-{256,384,512} | Частково | Чистий Verum; `hkdf_sha256` працює наскрізно в інтерпретаторі; нативне виконання в AOT потребує окремої перевірки. Див. [HKDF](/uk/docs/stdlib/security/kdf). |
| AES-128 (блоковий шифр) | Обидва рівні | Еталонна реалізація чистою мовою Verum, перевірена за вектором FIPS-197 C.1 на Рівні 0 і в AOT Рівня 1 (ключ `2b7e151628aed2a6abf7158809cf4f3c`, відкритий текст `3243f6a8885a308d313198a2e0370734`, шифротекст `3925841d02dc09fbdc118597196a0b32`). |
| AES-256 (блоковий шифр) | Обидва рівні | Реалізація чистою мовою Verum, перевірена за вектором FIPS-197 C.3 на Рівні 0 і в AOT Рівня 1 (ключ `000102…1f`, відкритий текст `00112233445566778899aabbccddeeff`, шифротекст `8ea2b7ca516745bfeafc49904b496089`). |
| AES-GCM | Інтерпретатор | Шлях із 12-байтним IV, що використовується TLS/QUIC, проходить в інтерпретаторі. Нативний AOT наразі падає в `gcm_encrypt_common` під час читання підключа GHASH через посилання на запаковане поле байтового масиву. |
| ChaCha20 | Інтерпретатор | Шифр RFC 8439 чистою мовою Verum, перевірений в інтерпретаторі; нативний AOT наразі падає під час індексування поверненого запакованого блока `[Byte; 64]`. |
| Poly1305 | Інтерпретатор | 5 × 26-бітних лімбів, перевірено в інтерпретаторі; нативний AOT наразі падає під час читання запакованого буферного поля `[Byte; N]` всередині `Poly1305.update`. |
| ChaCha20-Poly1305 AEAD | Інтерпретатор | AEAD RFC 8439 чистою мовою Verum, перевірений в інтерпретаторі; нативний AOT поділяє обмеження пониження запакованих масивів ChaCha20 і Poly1305, описане вище. |
| X25519 | Інтерпретатор | Виведення відкритого ключа та узгодження ключів відтворюють вектори RFC 7748 із вихідного коду та серіалізованого байткоду. Нативна скалярна операція реалізує сходи Монтгомері; нативне складання публічних методів усе ще може наштовхуватися на обмеження пониження масивів фіксованого розміру. |
| ML-KEM | Чистий Verum | FIPS 203 ML-KEM-512 / 768 / 1024, реалізовано чистою мовою Verum (`core/security/pq/ml_kem.vr`) поверх SHA-3 / SHAKE з арифметикою NTT та декапсуляцією з неявним відхиленням. |
| ML-DSA | Чистий Verum | FIPS 204 ML-DSA-44 / 65 / 87, реалізовано чистою мовою Verum (`core/security/pq/ml_dsa.vr`) з підписанням із підмішуванням випадковості (hedged) та перевіркою. |
| SLH-DSA (SPHINCS+) | Чистий Verum | FIPS 205 — усі 12 наборів параметрів (SHA-2 і SHAKE, `s`/`f`), реалізовано чистою мовою Verum (`core/security/pq/sphincs_plus.vr`) з ітеративним treehash. |
| BLS12-381 | Чистий Verum | 32-бітова кінцівочна арифметика Монтгомері CIOS, вежа `F_{p^2} -> F_{p^6} -> F_{p^12}`, розпакування точок, оптимальне парування Ате, мультипарування, білінійність, відображення на криву SSWU згідно з RFC 9380, підписи IETF draft-05, агрегація та порогове об'єднання Шаміра (`core/security/ecc/bls12_381.vr`); виконується нативно на Рівні 1 AOT та Рівні 0 без libc поза межами задокументованого ABI ОС. |
| Halo2 + KZG10 та STARK + FRI | Чистий Verum | Рушій Plonkish + KZG10 чистою мовою Verum над BLS12-381 (`core/security/zk/halo2/engine.vr`) та рушій STARK + FRI над полями Goldilocks / BabyBear / Mersenne31 / довільними полями (`core/security/zk/stark/engine.vr`). |
| Ed25519 | Чистий Verum | Підписи RFC 8032 у `core/security/ecc/ed25519.vr` (спільно використовується з ECVRF). |
| P-256 (ECDSA + ECDHE) | Чистий Verum | Арифметика кривої NIST P-256 (FIPS 186-4), ECDH та ECDSA у `core/security/ecc/p256.vr`. |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Чистий Verum | Перевірка підписів (`core/security/sig/rsa.vr`) та шифрування OAEP (`core/security/encrypt/rsa_oaep.vr`) чистою мовою Verum. |
| AES-GCM-SIV | Частково | AEAD, стійкий до повторного використання nonce. |

## Цитування {#citations}

Під час цитування цієї бібліотеки в науковій статті чи аудиторському звіті
використовуйте:

```
Verum Security Library, core.security/*.vr,
Verum Language Platform, 2026.
```

Реалізації узгоджені з:

- NIST FIPS 180-4 (Secure Hash Standard)
- NIST FIPS 197 (Advanced Encryption Standard)
- NIST FIPS 203 (Module-Lattice-Based Key-Encapsulation)
- NIST FIPS 204 (Module-Lattice-Based Digital Signature)
- NIST SP 800-38D (Galois/Counter Mode)
- IETF RFC 2104, 4231, 5869, 7748, 8439, 8446, 9001
