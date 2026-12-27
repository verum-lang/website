---
sidebar_position: 7
title: ecc — криптография на эллиптических кривых
description: "Подписи Ed25519, X25519 ECDH, NIST P-256 ECDSA/ECDH, ECVRF (RFC 9381) и пороговые подписи BLS12-381 с поддержкой спариваний."
status: unverified
status_detail: "Ring 1.5 (byte-primitive). Реализации Ed25519, NIST P-256, X25519, ECVRF и BLS12-381 на чистом Verum. Наборы тестов соответствия в core-tests/security/ecc/* в инвентаре отмечены как unverified; X25519 воспроизводит векторы RFC 7748 в интерпретаторе, а BLS12-381 выполняется нативно на Уровне 1 AOT."
locale: "ru"
canonicalId: "stdlib/security/ecc"
canonicalSha256: "0067d9d9f1c785fb"
slug: "/ru/docs/stdlib/security/ecc"
---

# `core.security.ecc` — криптография на эллиптических кривых {#core-security-ecc-elliptic-curve-cryptography}

**Ring 1.5 (`byte-primitive`) — подписи, обмен ключами, VRF и спаривания на эллиптических кривых на чистом Verum**

:::info{title="Реализации кривых на чистом Verum"}

`core.security.ecc` поставляется с реализациями на чистом Verum для **Ed25519**
(RFC 8032), **NIST P-256** (FIPS 186-5), **ECVRF** (RFC 9381) и **BLS12-381**
(подписи IETF draft-05, спаривания и пороговое агрегирование), а также **X25519**
(RFC 7748) на базе зарегистрированного интринсика VBC `verum.x25519.scalar_mult`
— без C/C++-прослоек и без незарегистрированных интринсиков.
Реализации BLS12-381 на чистом Verum для распаковки точек, оптимального
спаривания Ате, мультиспаривания и билинейности выполняются нативно на Уровне 1
AOT без libc за пределами документированного ABI ОС.

:::

Модуль объявляет пять интерфейсов эллиптических кривых.

| Примитив | Кривая | Применение |
|---|---|---|
| **`ed25519`** | Edwards25519 | Современная схема подписи по умолчанию — SSH, Signal, WireGuard, современные сертификаты TLS 1.3, EdDSA JWT. Компактная (32 Б открытый ключ / 64 Б подпись), быстрая, детерминированная. |
| **`x25519`** | Curve25519 (Монтгомери) | Примитив ECDH по умолчанию — обмен ключами TLS 1.3 / QUIC, схемы тройного DH в стиле X3DH. Сочетается с `pq.ml_kem` для постквантово-гибридного `X25519MLKEM768`. |
| **`p256`** | NIST P-256 (secp256r1) | Развёртывания с валидацией FIPS, JWS ES256, наборы шифров TLS ECDSA. |
| **`vrf`** | Edwards25519 (ECVRF, RFC 9381) | Проверяемая случайная функция (VRF) — выбор лидера, сортиция, лотерея, NSEC5. Переиспользует ключевую пару Ed25519. |
| **`bls12_381`** | BLS12-381 (дружественная к спариваниям) | Пороговые + мультиподписи + агрегированные подписи, бэкенд ZK-спариваний (Halo2 / KZG10). Принята в Eth2 PoS, Drand, Filecoin, Zcash Sapling, компактных сертификатах Algorand, Chia. |

## Быстрый старт {#quick-start}

Выведите открытый ключ Ed25519 из 32-байтового семени, детерминированно подпишите сообщение согласно RFC 8032 и убедитесь, что подмена данных не проходит проверку подлинности:

```verum
mount core.security.ecc.ed25519.{
    Ed25519Seed, public_key, sign, verify,
};

fn main() {
    let seed: Ed25519Seed = [0x11 as Byte; 32];
    let pk = public_key(&seed);
    let msg: &[Byte] = b"verum-release-manifest-v1";
    let sig = sign(&seed, msg);
    assert(verify(&pk, msg, &sig).is_ok());
    assert(verify(&pk, b"tampered", &sig).is_err());
    print(f"ed25519 ok: pk={pk.len()}B, sig={sig.len()}B\n");
}
```

---

## Ed25519 — `core.security.ecc.ed25519` (RFC 8032) {#ed25519-core-security-ecc-ed25519-rfc-8032}

Модуль `core.security.ecc.ed25519` реализует детерминированную подпись Ed25519 и
строгую проверку по RFC 8032 §5.1.7 на чистом Verum над полем GF(2^255 − 19).
Это современный выбор по умолчанию для подписей в SSH, JWT (`EdDSA`), COSE,
сертификатах X.509 и подписи релизов.

### Поверхность API {#api-surface}

```verum
mount core.security.ecc.ed25519.{
    SEED_SIZE, PUBLIC_KEY_SIZE, SIGNATURE_SIZE,
    Ed25519Seed, Ed25519PublicKey, Ed25519Signature,
    Ed25519Error, Ed25519,
    sign, public_key, verify,
};

public const SEED_SIZE: Int = 32;
public const PUBLIC_KEY_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type Ed25519Seed is [Byte; 32];
public type Ed25519PublicKey is [Byte; 32];
public type Ed25519Signature is [Byte; 64];

public type Ed25519Error is
    | Malformed(Text)
    | VerificationFailed
    | BackendNotReady;
```

| Элемент | Сигнатура | Примечания |
|---|---|---|
| `Ed25519.generate_seed` | `fn() -> Ed25519Seed` | Получает 32 байта из `core.random.secure` |
| `Ed25519.public_key` / `public_key` | `fn(seed: &[Byte; 32]) -> [Byte; 32]` | Детерминированный вывод открытого ключа (`SHA-512(seed)`, фиксация битов, `s * B`) |
| `Ed25519.public_key_from_slice` / `public_key_bytes` | `fn(&[Byte]) -> Result<[Byte; 32] / List<Byte>, Ed25519Error>` | Входные срезы проверяются на точную длину семени 32 байта |
| `Ed25519.sign` / `sign` | `fn(seed: &[Byte; 32], message: &[Byte]) -> [Byte; 64]` | Детерминированная подпись по RFC 8032 §5.1.6 (без ГСЧ во время подписания) |
| `Ed25519.sign_from_slice` / `sign_bytes` | `fn(&[Byte], &[Byte]) -> Result<[Byte; 64] / List<Byte>, Ed25519Error>` | Подписание по срезам с возвратом массива фиксированной длины или `List<Byte>` |
| `Ed25519.verify` / `verify` | `fn(public_key: &[Byte; 32], message: &[Byte], signature: &[Byte; 64]) -> Result<(), Ed25519Error>` | Строгая проверка по RFC 8032 |
| `Ed25519.verify_slices` | `fn(public_key: &[Byte], message: &[Byte], signature: &[Byte]) -> Result<(), Ed25519Error>` | Строгая проверка по срезам |
| `Ed25519.expanded_secret_key` | `fn(seed: &Ed25519Seed, public_key: &Ed25519PublicKey) -> [Byte; 64]` | Формирует 64-байтовый формат совместимости `seed \|\| public_key` |

### Семантика строгой проверки {#strict-validation-semantics}

`verify` и `verify_slices` отклоняют неканонические кодировки и точки малого
порядка до проверки уравнения подписи:

- Скаляр `S >= L` возвращает `Ed25519Error.Malformed`.
- Неканоническая сжатая кодировка открытого ключа или `R`, а также любой
  открытый ключ / `R` малого порядка возвращают `Ed25519Error.Malformed`.
- Несовпадение подписи возвращает не раскрывающую деталей ошибку
  `Ed25519Error.VerificationFailed`.

### Быстрый пример — подпись и проверка Ed25519 {#quick-example-ed25519-sign-and-verify}

```verum
mount core.security.ecc.ed25519.{Ed25519, Ed25519Error};

fn ed25519_roundtrip(msg: &[Byte]) -> Result<(), Ed25519Error> {
    let seed = Ed25519.generate_seed();
    let pk = Ed25519.public_key(&seed);
    let sig = Ed25519.sign(&seed, msg);
    Ed25519.verify(&pk, msg, &sig)
}
```

---

## NIST P-256 — `core.security.ecc.p256` (FIPS 186-5 / SEC 1) {#nist-p-256-core-security-ecc-p256-fips-186-5-sec-1}

Модуль `core.security.ecc.p256` реализует NIST P-256 (`secp256r1`) на чистом
Verum с 8×32-битной арифметикой Монтгомери CIOS, полным проективным сложением
Ренеса — Костелло — Батины, детерминированной подписью ECDSA по RFC 6979,
недетерминированной подписью ECDSA, согласованием ключей ECDH и преобразованием
ASN.1 DER `ECDSA-Sig-Value` для совместимости с X.509 / TLS / Sigstore.

### Поверхность API {#api-surface-1}

```verum
mount core.security.ecc.p256.{
    PRIVATE_KEY_SIZE, PUBLIC_KEY_UNCOMPRESSED_SIZE,
    PUBLIC_KEY_COMPRESSED_SIZE, SHARED_SECRET_SIZE, SIGNATURE_SIZE,
    P256PrivateKey, P256PublicKey, P256SharedSecret, P256Signature,
    P256Error, P256,
};

public const PRIVATE_KEY_SIZE: Int = 32;
public const PUBLIC_KEY_UNCOMPRESSED_SIZE: Int = 65;
public const PUBLIC_KEY_COMPRESSED_SIZE: Int = 33;
public const SHARED_SECRET_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type P256PrivateKey is [Byte; 32];
public type P256PublicKey is { bytes: List<Byte> }; // 33 Б сжатый или 65 Б несжатый SEC 1
public type P256SharedSecret is [Byte; 32];
public type P256Signature is [Byte; 64];            // фиксированная ширина r || s

public type P256Error is
    | InvalidPrivateKey(Text)
    | InvalidPublicKey(Text)
    | InvalidSignature(Text)
    | VerificationFailed
    | DerDecodeError(Text)
    | BackendNotReady;
```

| Категория | Методы `P256` / `P256PublicKey` | Примечания |
|---|---|---|
| Генерация и импорт ключей | `P256.generate_private_key()`, `P256.private_key_from_bytes(&[Byte; 32])`, `P256.public_key(&[Byte; 32])`, `P256.public_key_from_sk_slice(&[Byte])`, `P256.public_key_from_bytes(&[Byte])`, `P256PublicKey.into_bytes(self)` | Проверяет секретные скаляры в `[1, n - 1]` и отклоняет точки SEC 1 вне кривой или на бесконечности; `public_key` выдаёт 65-байтовый несжатый формат SEC 1 (`0x04 \|\| x \|\| y`) |
| Согласование ключей ECDH | `P256.ecdh(&[Byte; 32], &P256PublicKey) -> Result<[Byte; 32], P256Error>`, `P256.ecdh_slices(&[Byte], &P256PublicKey) -> Result<List<Byte>, P256Error>` | Возвращает общую 32-байтовую координату `x` в big-endian; перед симметричным использованием пропустите через HKDF |
| Детерминированная ECDSA (RFC 6979) | `P256.sign(&[Byte; 32], &[Byte])`, `P256.sign_slices(&[Byte], &[Byte])`, `P256.sign_prehashed(&[Byte; 32], &[Byte; 32])`, `P256.sign_prehashed_slices(&[Byte], &[Byte])` | Детерминированно выводит nonce `k` через HMAC-SHA-256 DRBG (исключая восстановление ключа при повторном использовании nonce) |
| Рандомизированная ECDSA | `P256.sign_random(&[Byte; 32], &[Byte])`, `P256.sign_random_slices(&[Byte], &[Byte])` | Использует свежий nonce `k` от CSPRNG для каждой подписи |
| Проверка ECDSA | `P256.verify(&P256PublicKey, &[Byte], &[Byte; 64])`, `P256.verify_slices(&P256PublicKey, &[Byte], &[Byte])`, `P256.verify_prehashed(&P256PublicKey, &[Byte; 32], &[Byte; 64])`, `P256.verify_prehashed_slices(&P256PublicKey, &[Byte], &[Byte])` | Строгие проверки диапазона по FIPS 186-5 §6.4.2 (`r, s` в `[1, n - 1]`) и не раскрывающая деталей ошибка `VerificationFailed` |
| Совместимость с ASN.1 DER | `P256.signature_to_der(&[Byte; 64])`, `P256.signature_to_der_slice(&[Byte])`, `P256.signature_from_der(&[Byte])`, `P256.signature_from_der_bytes(&[Byte])` | Преобразует между фиксированным `r \|\| s` и строгим DER `SEQUENCE { INTEGER r, INTEGER s }` (RFC 3279 §2.2.3) |

### Быстрый пример — ECDSA, DER-кодирование и ECDH на P-256 {#quick-example-p-256-ecdsa-der-encoding-and-ecdh}

```verum
mount core.security.ecc.p256.{P256, P256Error};

fn p256_sign_and_ecdh(msg: &[Byte]) -> Result<Bool, P256Error> {
    let alice_sk = P256.generate_private_key();
    let alice_pk = P256.public_key(&alice_sk)?;

    // Детерминированная ECDSA по RFC 6979 + двустороннее преобразование DER для X.509 / TLS
    let raw_sig = P256.sign(&alice_sk, msg)?;
    let der_sig = P256.signature_to_der(&raw_sig);
    let parsed_sig = P256.signature_from_der(der_sig.as_slice())?;
    P256.verify(&alice_pk, msg, &parsed_sig)?;

    // Согласование ключей ECDH
    let bob_sk = P256.generate_private_key();
    let bob_pk = P256.public_key(&bob_sk)?;
    let s1 = P256.ecdh(&alice_sk, &bob_pk)?;
    let s2 = P256.ecdh(&bob_sk, &alice_pk)?;
    Result.Ok(s1 == s2)
}
```

---

## X25519 — `core.security.ecc.x25519` (RFC 7748) {#x25519-core-security-ecc-x25519-rfc-7748}

### Что такое ECDH и зачем он нужен? {#what-is-ecdh-and-why-do-we-need-it}

Две стороны хотят согласовать общий секрет, ни разу не передавая его
по сети. Классическое решение: [обмен ключами
Диффи–Хеллмана](https://en.wikipedia.org/wiki/Diffie%E2%80%93Hellman_key_exchange).

```
Alice:                               Bob:
    a  ← random                        b  ← random
    A = g^a                            B = g^b
               ── A ──▶
               ◀── B ──
    S = B^a                            S = A^b
          Both end up with S = g^(ab)
```

Злоумышленник, прослушивающий канал, видит `A` и `B`, но для вычисления `S`
ему нужно найти `a` из `g^a` (**задача дискретного логарифмирования**,
которая считается вычислительно трудной).

Конструкция Диффи–Хеллмана работает в любой группе, где дискретное
логарифмирование трудно. **Эллиптический обмен Диффи–Хеллмана** (ECDH) использует группу
точек на эллиптической кривой вместо целых чисел по простому модулю —
меньшие ключи при том же уровне стойкости (32 байта против ~400 байт).

### Почему Curve25519? {#why-curve25519}

Даниэль Дж. Бернштейн разработал Curve25519 в 2005 году с несколькими блестящими
решениями, которые сделали её самой широко используемой кривой ECC сегодня:

1. **Уравнение:** `y^2 = x^3 + 486662 x^2 + x` над простым полем
   `2^255 - 19` (отсюда «25519»).
2. **Форма Монтгомери + лестница Монтгомери** — доминирующая структура
   алгоритма естественно выполняется за постоянное время, без ветвлений. Не нужно
   никаких особых ухищрений для защиты от сторонних каналов по времени.
3. **Все скаляры допустимы** — нет нужды проверять, попадает ли случайный
   32-байтовый скаляр в допустимый диапазон. Достаточно зафиксировать биты (clamp) и использовать.
4. **Нет атак на подгруппы простого порядка** — точки малой подгруппы в точности
   являются «точками малого порядка», которые отображаются в полностью нулевой общий
   секрет, который RFC 8446 / RFC 7748 рекомендуют отклонять (что
   наша библиотека делает автоматически).
5. **Высокая скорость в ПО.** В ~50–100 раз быстрее, чем P-256 или P-384
   без аппаратного ускорения. Отлично подходит для мобильных и встраиваемых систем.

Применение: стандарт по умолчанию в TLS 1.3 (RFC 8446), QUIC (RFC 9001), SSH, Signal,
WireGuard, WhatsApp, OpenSSH, Tor, Apple iMessage, Google Fi —
практически в каждом современном протоколе безопасности.

### Постквантовый контекст {#post-quantum-context}

Классический ECDH уязвим перед алгоритмом Шора на квантовом компьютере.
Современным постквантово-гибридным решением в TLS 1.3 / QUIC является **комбинированный**
обмен ключами `X25519MLKEM768` (Chrome 131+, ~36% HTTPS-трафика Cloudflare,
Apple iMessage): одновременно выполняются X25519 И ML-KEM-768,
а затем оба общих секрета пропускаются через KDF вместе. Обмен остаётся стойким, если
стойкой остаётся ХОТЯ БЫ ОДНА схема — двойная подстраховка как от классического
взлома ML-KEM, так и от квантового взлома ECDH.

Гибридная конструкция требует как скалярного умножения X25519, так и инкапсуляции ключа
ML-KEM. Verum объявляет эти два интерфейса раздельно. [Справочник ML-KEM](/ru/docs/stdlib/security/pq)

---

## API {#api}

```verum
mount core.security.ecc.x25519.{
    // Типы
    X25519SecretKey,        // [Byte; 32] — скаляр с зафиксированными битами
    X25519PublicKey,        // [Byte; 32] — u-координата
    X25519SharedSecret,     // [Byte; 32] — результат DH
    X25519Error,
    // Размеры
    SCALAR_SIZE,            // 32
    POINT_SIZE,             // 32
    SHARED_SECRET_SIZE,     // 32
    BASE_POINT,             // [Byte; 32] — базовая точка RFC 7748 (u=9)
    // Операции
    X25519,                 // тип-пространство имён
};

public type X25519Error is
    | AllZeroOutput         // собеседник прислал точку малого порядка (атака!)
    | BackendNotReady;      // отсутствует встроенный бэкенд (ошибка сборки)

implement X25519 {
    public fn generate_secret_key() -> X25519SecretKey;
    public fn public_key(sk: &X25519SecretKey) -> X25519PublicKey;
    public fn diffie_hellman(
        sk: &X25519SecretKey,
        peer_pk: &X25519PublicKey,
    ) -> Result<X25519SharedSecret, X25519Error>;
    public fn secret_key_from_bytes(raw: &[Byte; 32]) -> X25519SecretKey;
}
```

Все три 32-байтовых типа являются семантическими псевдонимами `[Byte; 32]`,
которые явно различают секретные ключи, открытые ключи и общие секреты в
сигнатурах API.

## Быстрый старт — полный обмен ECDH {#quick-start-full-ecdh-exchange}

### Настройка обеих сторон {#setting-up-both-ends}

```verum
mount core.security.ecc.x25519.{X25519, X25519Error};

// Алиса (локально)
let alice_sk = X25519.generate_secret_key();
let alice_pk = X25519.public_key(&alice_sk);

// Боб (локально)
let bob_sk = X25519.generate_secret_key();
let bob_pk = X25519.public_key(&bob_sk);

// --- Сетевой обмен: Алиса отправляет alice_pk Бобу, Боб отправляет bob_pk Алисе ---

// Алиса вычисляет общий секрет
let alice_shared = X25519.diffie_hellman(&alice_sk, &bob_pk)?;

// Боб вычисляет общий секрет
let bob_shared = X25519.diffie_hellman(&bob_sk, &alice_pk)?;

// alice_shared == bob_shared
```

### Использование общего секрета — всегда через HKDF {#using-the-shared-secret-always-via-hkdf}

Сырой общий секрет **небезопасно** использовать напрямую как ключ AEAD.
Всегда пропускайте его через HKDF, чтобы получить равномерно распределённые
сессионные ключи:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256, HkdfError};

fn session_keys(shared: &X25519SharedSecret) -> Result<SessionKeys, HkdfError> {
    let mut aead_key: List<Byte> = List.with_capacity(32);
    hkdf_sha256(
        b"protocol-v1-salt",
        shared.as_slice(),
        b"aead key",
        32,
        &mut aead_key,
    )?;
    // ... аналогично выведите mac_key, nonce_iv ...
    Result.Ok(SessionKeys { aead: aead_key, /* ... */ })
}
```

Это базовая форма цепочки TLS 1.3 «early secret» → «handshake
secret» → «master secret».

### Детерминированные тестовые векторы {#deterministic-test-vectors}

Для воспроизводимых тестов передайте скаляр напрямую:

```verum
let alice_sk: X25519SecretKey = X25519.secret_key_from_bytes(&[
    0x77, 0x07, 0x6d, 0x0a, 0x73, 0x18, 0xa5, 0x7d,
    0x3c, 0x16, 0xc1, 0x72, 0x51, 0xb2, 0x66, 0x45,
    0xdf, 0x4c, 0x2f, 0x87, 0xeb, 0xc0, 0x99, 0x2a,
    0xb1, 0x77, 0xfb, 0xa5, 0x1d, 0xb9, 0x2c, 0x2a,
]);
// secret_key_from_bytes применяет фиксацию битов (clamping) автоматически
```

Это скаляр `alice` из RFC 7748 §6.1; используйте его в паре со скаляром Боба
из того же RFC для детерминированных сквозных тестов.

---

## Детали алгоритма — для специалистов {#algorithm-details-for-professionals}

### Фиксация битов скаляра (RFC 7748 §5) {#scalar-clamping-rfc-7748-5}

X25519 требует, чтобы скаляры удовлетворяли условиям:

```
scalar[0]  &= 248     // сбросить 3 младших бита
scalar[31] &= 127     // сбросить старший бит
scalar[31] |=  64     // установить предпоследний старший бит
```

Эффекты:

1. Старший бит фиксирован → число итераций лестницы Монтгомери
   постоянно независимо от секретного скаляра. Критично для выполнения за постоянное
   время.
2. Сброс 3 младших битов гарантирует, что скаляр кратен
   кофактору (8) → устраняет любой вклад компоненты кручения малого
   порядка.
3. Установка бита 254 гарантирует, что скаляры ≥ 2^254 → предотвращает целый класс
   атак на слабые скаляры.

Наши функции `secret_key_from_bytes` и `generate_secret_key` применяют эту
фиксацию автоматически. Вызывающий код никогда не видит незафиксированный скаляр.

### Лестница Монтгомери (RFC 7748 §5) {#montgomery-ladder-rfc-7748-5}

Скалярное умножение `k * P` на кривой Монтгомери использует
**лестницу Монтгомери**:

```python
for each bit of k from msb to lsb:
    if bit == 0:  (X_1, X_2) = (ladder_double(X_1), ladder_add(X_1, X_2, base))
    else:         (X_1, X_2) = (ladder_add(X_1, X_2, base), ladder_double(X_2))
```

На практике реализации используют **условный обмен** (`cswap`),
чтобы объединить обе ветви в единый путь выполнения за постоянное время. Именно
поэтому Curve25519 так удобно и безопасно реализовывать.

API X25519 делегирует скалярное умножение на Curve25519 операции
`verum.x25519.scalar_mult`, которая зарегистрирована в реестре интринсиков VBC
и обеспечивает как вычисление открытого ключа, так и ECDH.

### Базовая точка {#base-point}

Базовая точка по RFC 7748 — `u = 9`. Вычисление `public_key(sk)` запускает
лестницу на базовой точке:

```
public = X25519_scalar_mult(sk, BASE_POINT)
       = sk * G on Curve25519   # в представлении Монтгомери
```

`BASE_POINT` публично экспортируется как `[Byte; 32]` (представление числа 9
в little-endian) для тех, кому нужно явно вычислить `sk * G` —
например, для пакетной проверки нескольких открытых ключей.

### Отклонение полностью нулевого результата {#all-zero-output-rejection}

Когда собеседник присылает «точку малого порядка» (одну из 12 точек
малого порядка на Curve25519), общий секрет `sk * peer_pk` представляет собой
**точку из одних нулей**. Это может произойти:

- **Случайно** — некорректные реализации генерируют мусорные ключи.
- **Злонамеренно** — в некоторых сценариях атак на рукопожатия TLS
  `полностью нулевой общий секрет` позволяет атакующему принудительно задать
  известное значение сессионных ключей.

RFC 8446 §7.4.2 и RFC 7748 §6.1 предписывают отклонять полностью нулевые
общие секреты. Реализация `diffie_hellman` в Verum делает это автоматически
и возвращает `Result.Err(X25519Error.AllZeroOutput)`. Вызывающий код должен трактовать
эту ошибку как фатальный сбой рукопожатия.

### Размеры и преобразования {#sizes-and-conversions}

Все три типа при передаче по сети имеют вид `[Byte; 32]`:

- **Секретный ключ**: скаляр с зафиксированными битами, байты в little-endian. Никогда
  не раскрывайте.
- **Открытый ключ**: u-координата (Montgomery-X) точки `sk * G`. Безопасно
  передавать в открытом виде.
- **Общий секрет**: u-координата точки `sk * peer_pk`. Пропустите через
  HKDF перед использованием.

### Свойство вклада (contributory) — почему важен `AllZeroOutput` {#contributory-property-why-allzerooutput-matters}

RFC 7748 определяет, что `X25519(k, u)` **равен** u-координате
`k * u`. Стандарт НЕ уточняет, следует ли отклонять
«вырожденные» значения `u`. В RFC этот выбор называется
«contributory» против «non-contributory»:

- **Contributory** (как делают TLS 1.3 / QUIC): отклонять полностью нулевой
  результат. Требует, чтобы обе стороны внесли нетривиальный вклад в
  секрет.
- **Non-contributory** (как делает Signal): принимать полностью нулевой
  результат и выводить из него дальнейшие ключи. Это позволяет одному участнику
  в одностороннем порядке задавать общий секрет.

По умолчанию мы используем режим contributory, так как именно он нужен для TLS 1.3. Если
вам нужен non-contributory (Signal, некоторые варианты X3DH), перехватите
`AllZeroOutput` и продолжайте работу.

---

## Соображения безопасности {#security-considerations}

`X25519.generate_secret_key()` заполняет массив фиксированного размера данными от операционной системы.
Оба конструктора секретного ключа X25519 сбрасывают три младших бита первого
байта, сбрасывают старший бит последнего байта и устанавливают его предпоследний старший бит.
`X25519.diffie_hellman` проверяет все 32 байта после скалярного умножения и
возвращает `X25519Error.AllZeroOutput` при полностью нулевом результате.

### Что нужно обеспечить самостоятельно {#what-you-must-handle}

- **Хранение секретного ключа.** Скаляры с зафиксированными битами длиной 32 байта так же чувствительны,
  как и долгосрочные ключи. Храните их в защищённом хранилище ключей; обнуляйте память при
  освобождении (см. [`core.subtle`](/ru/docs/stdlib/subtle) для `core.subtle.zeroize.secure_zero`).
- **Последующий KDF.** Никогда не используйте сырой `X25519SharedSecret` в качестве
  ключа AEAD. Пропускайте его через HKDF со специфичными для протокола солью и
  контекстом `info` (см. [`kdf`](/ru/docs/stdlib/security/kdf)).
- **Защита от повтора.** Сам по себе ECDH не защищает от атак повторного воспроизведения. Комбинируйте
  с nonce или порядковым номером.
- **Аутентификация.** Эфемерный ECDH с обеих сторон даёт идеальную
  прямую секретность (PFS), НО не даёт аутентификации. Комбинируйте с подписями
  (Ed25519 или ML-DSA), если нужно знать, что вы общаетесь с нужным
  собеседником.

### Атака с точкой малого порядка в деталях {#low-order-point-attack-in-detail}

Если собеседник присылает:

- Нейтральный элемент (`u = 0`),
- Координату `y` точки кручения порядка 2, 4 или 8, либо
- Одну из 9 конкретных u-координат «малого порядка», перечисленных в
  [Curve25519](https://cr.yp.to/ecdh.html),

тогда `sk * peer_pk` всегда равен нейтральному элементу, независимо от вашего
секретного ключа. Это означает, что общий секрет одинаков для каждого
участника — и злоумышленник знает его значение.

Наша функция `diffie_hellman` вычисляет результат, сравнивает его с
шаблоном из одних нулей и возвращает `AllZeroOutput`, чтобы рукопожатие
безопасно завершилось ошибкой.

### Неаутентифицированный DH — недостающая половина {#unauthenticated-dh-the-missing-half}

X25519 обеспечивает **конфиденциальность** (злоумышленник не может узнать
общий секрет), но НЕ **аутентификацию** (злоумышленник может выдать
себя за собеседника с помощью атаки «человек посередине»). Реальные протоколы сочетают
ECDH с:

- **Эфемерными ключами, подписанными сертификатом** (TLS 1.3 с
  `CertificateVerify`).
- **Предварительно общими ключами идентичности** (Signal, Noise).
- **TOFU / проверкой отпечатков** (known-hosts в SSH).

Примитив `X25519` сам по себе — лишь один уровень более крупного стека
аутентификации. Не используйте его в чистом виде, если у обеих сторон уже нет
аутентифицированного канала.

---

## Тестовые векторы — RFC 7748 §6.1 {#test-vectors-rfc-7748-6-1}

```
alice_sk = 77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a
alice_pk = 8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a

bob_sk   = 5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb
bob_pk   = de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f

shared = 4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742
```

Эти значения взяты из RFC 7748 и дают ожидаемые результаты для скалярного
умножения. Доступную операцию фиксации битов можно протестировать отдельно.

---

## Структура файлов {#file-layout}

| Файл | Назначение |
|---|---|
| `core/security/ecc/ed25519.vr`   | Подписи Ed25519 на чистом Verum (RFC 8032) |
| `core/security/ecc/p256.vr`      | NIST P-256 ECDH и ECDSA на чистом Verum (FIPS 186-5) |
| `core/security/ecc/x25519.vr`    | Curve25519 / X25519 ECDH по лестнице Монтгомери (RFC 7748) |
| `core/security/ecc/vrf.vr`       | ECVRF-EDWARDS25519-SHA512-TAI на чистом Verum по RFC 9381 |
| `core/security/ecc/bls12_381.vr` | Групповые операции BLS12-381, оптимальное спаривание Ате, подписи IETF и пороговые схемы на чистом Verum |

## Связанные модули {#related-modules}

- [`core.security.pq.ml_kem`](/ru/docs/stdlib/security/pq) — используйте в паре с
  X25519 для постквантово-гибридного `X25519MLKEM768`.
- [`core.security.kdf.hkdf`](/ru/docs/stdlib/security/kdf) — всегда
  обрабатывайте общий секрет через HKDF.
- [`core.subtle`](/ru/docs/stdlib/subtle) — `core.subtle.zeroize.secure_zero`
  для очистки памяти со скалярами; `core.subtle.constant_time.constant_time_eq` при сравнении
  открытых ключей.
- [`core.net.tls`](/ru/docs/stdlib/net/tls/) — использует X25519 в
  расширении `key_share` рукопожатия TLS 1.3.

## Ссылки {#references}

- [RFC 7748 — Elliptic Curves for Security](https://datatracker.ietf.org/doc/html/rfc7748)
- [RFC 8446 §4.2.8](https://datatracker.ietf.org/doc/html/rfc8446#section-4.2.8) — `key_share` в TLS 1.3
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC
- Бернштейн, [Curve25519: new Diffie-Hellman speed records](https://cr.yp.to/ecdh/curve25519-20060209.pdf) (2006)
- [Проект fiat-crypto](https://github.com/mit-plv/fiat-crypto) — исследования по синтезу верифицированной арифметики полей
- [NIST SP 800-186](https://doi.org/10.6028/NIST.SP.800-186) — Рекомендации по криптографии на основе дискретного логарифмирования

---

## ECVRF — Проверяемая случайная функция (RFC 9381) {#ecvrf-verifiable-random-function-rfc-9381}

VRF — это «проверяемая» псевдослучайная функция: владелец секретного ключа
формирует уникальный вывод для любого входа вместе с *доказательством*
корректности; любой, кто знает открытый ключ, может проверить это доказательство.
Вывод невозможно подделать, и он псевдослучаен даже относительно
открытого ключа.

### Где применяются VRF {#where-vrfs-are-used}

* **Честный выбор лидера** — предложивший блок выбирается через VRF по
  семени раунда. Лидерство проверяемо, но непредсказуемо
  заранее.
* **Сортиция** в комитетах, взвешенных по доле владения (Algorand, drand).
* **Защита от перечисления в DNS** — NSEC5 использует VRF для сокрытия множества
  существующих записей зоны.
* **Лотерея / распределение VRF-NFT** — доказуемо честная случайность
  в блокчейне.

### Набор шифров {#ciphersuite}

`ECVRF-EDWARDS25519-SHA512-TAI` (RFC 9381 §5.5) — группа
Edwards25519 + хеш SHA-512 + хеширование на кривую методом проб и приращений (try-and-increment). Это стандартный набор шифров ECVRF, предоставляемый `core.security.ecc.vrf`.

### Размеры при передаче {#wire-sizes}

| Объект | Размер |
|--------|--------|
| Секретный ключ (= семя Ed25519) | 32 Б |
| Открытый ключ | 32 Б |
| Доказательство π (Γ‖c‖s = 32+16+32) | 80 Б |
| Вывод β (SHA-512 от канонической кодировки Γ) | 64 Б |

### Переиспользование ключей с Ed25519 {#key-reuse-with-ed25519}

32-байтовый `sk` **побитово совпадает** с семенем Ed25519; 32-байтовый
`pk` **побитово совпадает** с открытым ключом Ed25519. Разделение доменов
обеспечивается тегом набора ECVRF (`0x03`), добавляемым в начало каждого внутреннего
хеша, поэтому один ключ учётной записи обслуживает оба протокола без
возможности межпротокольной подделки (RFC 9381 §3 одобряет такое двойное использование).

### API {#api-1}

```verum
mount core.security.ecc.vrf.{
    Ecvrf, VrfSecretKey, VrfPublicKey, VrfProof, VrfOutput,
    VrfProveResult, VrfError,
};

let sk = Ecvrf.generate_secret_key();
let pk = Ecvrf.public_key(&sk);

// Prove — детерминированный; одинаковые (sk, alpha) → одинаковые (proof, β).
let alpha = b"synarc/proposer-election/v1/epoch=42/slot=137";
let r = Ecvrf.prove(&sk, alpha);
//  r.proof : VrfProof  (80 B)
//  r.output: VrfOutput (64 B — псевдослучайный)

// Verify — отклонение в строгом режиме (s ≥ L, Γ вне кривой, pk малого порядка)
// возвращается как типизированная ошибка VrfError.
let beta = Ecvrf.verify(&pk, alpha, &r.proof)?;
assert_eq(beta, r.output);

// Числовая выборка в [0, modulus) — без смещения за счёт отбрасывания.
let leader_index: UInt64 = Ecvrf.output_to_int_below(&beta, validator_count);
```

### Детерминированность {#determinism}

Как и подпись Ed25519, вычисление доказательства ECVRF **полностью детерминировано**. При
создании доказательства свежая случайность не требуется. Детерминированный nonce выводится
из `sk` и `alpha` через SHA-512 (RFC 9381 §5.4.2.2).

### Ссылки {#references-1}

* [RFC 9381 — Verifiable Random Functions (VRFs)](https://www.rfc-editor.org/rfc/rfc9381.html)
* История черновиков IRTF CFRG — `draft-irtf-cfrg-vrf-15` (принят в RFC 9381 без опечаток).

---

## BLS12-381 — пороговые подписи, дружественные к спариваниям {#bls12-381-pairing-friendly-threshold-signatures}

BLS12-381 — это эллиптическая кривая, дружественная к спариваниям, принятая в
современных протоколах, которым нужны короткие подписи и
пороговая или агрегированная композиция: Eth2 PoS, Drand, Filecoin,
Zcash Sapling/Orchard, компактные сертификаты Algorand, Chia.

### Сводка по кривой {#curve-summary}

* Простое поле 𝔽_p с p ≈ 2³⁸¹ (~128-битная классическая стойкость).
* G1: подгруппа простого порядка кривой E(𝔽_p) порядка r ≈ 2²⁵⁵.
  Сжатая точка: **48 Б**.
* G2: подгруппа простого порядка кривой E'(𝔽_p²) того же порядка r.
  Сжатая точка: **96 Б**.
* GT: корни r-й степени из единицы в 𝔽_p¹². Цель спаривания. **576 Б** (12 × 48 Б).
* Спаривание e: G1 × G2 → GT (оптимальное спаривание Ате, цикл Миллера ~64 бита).

### Два набора шифров {#two-ciphersuites}

```verum
public type BlsCipherSuite is
    | MinPk     // открытый ключ G1 (48 B), подпись G2 (96 B) — стандарт в Eth2 / Drand
    | MinSig;   // открытый ключ G2 (96 B), подпись G1 (48 B) — Filecoin StorageMarket
```

Черновик IETF фиксирует оба варианта. `MinPk` каноничен для пороговых схем и
BFT с мультиподписью валидаторов (его использует каждая современная сеть с набором валидаторов).
`MinSig` каноничен там, где преобладают индивидуальные подписи.

Смешивание наборов при агрегации вызывает `BlsError.AggregateMismatch`
во время выполнения — критическое правило, предотвращающее большинство ошибок
в промышленном использовании BLS.

### Поверхность API {#api-surface-2}

```verum
mount core.security.ecc.bls12_381.{
    BlsCipherSuite, G1Point, G2Point, GTElement, Scalar,
    BlsSecretKey, BlsPublicKey, BlsSignature, BlsProofOfPossession,
    BlsError,
    pairing, multi_pairing,
    aggregate_signatures, aggregate_public_keys,
    aggregate_verify, fast_aggregate_verify,
    threshold_combine, ThresholdId, ThresholdShare,
};

// Генерация ключей.
let sk = BlsSecretKey.generate();                       // CSPRNG
let pk = sk.public_key(BlsCipherSuite.MinPk);

// Подпись + проверка.
let sig = sk.sign(BlsCipherSuite.MinPk, b"message");
sig.verify(&pk, b"message")?;

// Мультиподпись (все подписывают одно и то же m). Сначала требуется PoP.
let pop  = sk.prove_possession(BlsCipherSuite.MinPk);
pk.verify_possession(&pop)?;
let sigs: List<BlsSignature> = [sig1, sig2, sig3];
let pks:  List<BlsPublicKey> = [pk1, pk2, pk3];
let agg_sig = aggregate_signatures(&sigs)?;
let agg_pk  = aggregate_public_keys(&pks)?;
fast_aggregate_verify(&pks, b"message", &agg_sig)?;

// Агрегированная проверка (у каждого подписанта своё сообщение).
aggregate_verify(&public_keys, &messages, &agg_sig)?;
```

### `BlsError` {#blserror}

```verum
public type BlsError is
    | InvalidPoint(Text)
    | InvalidScalar
    | InvalidPublicKey
    | InvalidSignature(Text)
    | VerificationFailed
    | AggregateMismatch(Text)
    | ThresholdRebuildFailed(Text)
    | BackendNotReady;
```

`BlsError` реализует `Display`, `Debug`, `PartialEq` и `Eq`, что позволяет
выполнять прямые проверки на равенство (`==` / `!=`) и получать форматированную
диагностику для всех восьми вариантов ошибок.

### Пороговая схема (t-из-n по Шамиру) {#threshold-t-of-n-shamir}

```verum
let share_sig = ThresholdShare.sign(
    &my_share_scalar,
    BlsCipherSuite.MinPk,
    ThresholdId { value: 7 },
    b"epoch-boundary-block-hash",
);

// Объединение ≥ t долей в полную подпись для группового открытого ключа.
// Интерполяция Лагранжа в 𝔽_r по различным идентификаторам долей.
let group_sig = threshold_combine(&shares, threshold)?;
```

### Хеширование на кривую {#hash-to-curve}

`G1Point.hash_to_curve(msg, dst)` и `G2Point.hash_to_curve(msg, dst)`
реализуют RFC 9380 §8.8.{1,2}: SSWU + XMD:SHA-256. Теги DST
зафиксированы через `BlsCipherSuite.dst()` согласно черновику IETF §4.2.3.

### Реализация на чистом Verum {#pure-verum-implementation}

`core/security/ecc/bls12_381.vr` — это полная реализация **на 100% на чистом
Verum** без FFI, без C/C++-прослоек и без незарегистрированных интринсиков:

- **Арифметика полей и башни расширений**: CIOS-арифметика Монтгомери с 32-битными словами поверх `UInt64` (12 слов для `F_p`, 8 слов для `F_r`) и полная башня расширений `F_{p^2} -> F_{p^6} -> F_{p^12}`.
- **Групповые законы и проверки подгрупп**: полные проективные формулы сложения для `E_1` / `E_2`, быстрые проверки принадлежности подгруппам `G1` / `G2` и хеширование на кривую SSWU по RFC 9380 с 11-изогенией / 3-изогенией и очисткой кофактора.
- **Спаривания и подписи**: оптимальное спаривание Ате (`pairing`) и мультиспаривание (`multi_pairing`) с оптимальным финальным возведением в степень, подпись и проверка BLS по IETF draft-05, доказательства владения (`prove_possession` / `verify_possession`), агрегирование подписей и открытых ключей, а также пороговая реконструкция `t`-из-`n` по Шамиру (`threshold_combine`).
- **Нативное выполнение на Уровне 1 AOT**: распаковка точек (`G1Point.from_compressed` / `G2Point.from_compressed`), оптимальное спаривание Ате, мультиспаривание и билинейность выполняются нативно как на Уровне 1 AOT, так и на Уровне 0, без libc за пределами документированного ABI ОС.

### Ссылки {#references-2}

* [draft-irtf-cfrg-bls-signature-05](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bls-signature/) — Подписи BLS IETF
* [draft-irtf-cfrg-pairing-friendly-curves-11](https://datatracker.ietf.org/doc/draft-irtf-cfrg-pairing-friendly-curves/) — Фиксация параметров BLS12-381
* [RFC 9380](https://www.rfc-editor.org/rfc/rfc9380.html) — Хеширование на эллиптические кривые
* Боуи, «[BLS12-381: New zk-SNARK Elliptic Curve Construction](https://electriccoin.co/blog/new-snark-curve/)» (2017)
* Боне, Драйверс, Невен, «[Compact Multi-Signatures for Smaller Blockchains](https://eprint.iacr.org/2018/483)» (2018) — приём защиты от подмены ключей (anti-rogue-key)
