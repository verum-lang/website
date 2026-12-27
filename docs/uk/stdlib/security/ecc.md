---
sidebar_position: 7
title: "ecc — еліптична криптографія"
description: "Підписи Ed25519, X25519 ECDH, NIST P-256 ECDSA/ECDH, ECVRF (RFC 9381) та порогові підписи BLS12-381 із підтримкою парувань."
status: unverified
status_detail: "Ring 1.5 (byte-primitive). Реалізації Ed25519, NIST P-256, X25519, ECVRF та BLS12-381 чистою мовою Verum. Набори тестів відповідності в core-tests/security/ecc/* залишаються неверифікованими в інвентарі; X25519 відтворює тестові вектори RFC 7748 під інтерпретатором, а BLS12-381 виконується нативно на Рівні 1 AOT."
locale: "uk"
canonicalId: "stdlib/security/ecc"
canonicalSha256: "0067d9d9f1c785fb"
slug: "/uk/docs/stdlib/security/ecc"
---

# `core.security.ecc` — еліптична криптографія {#core-security-ecc-elliptic-curve-cryptography}

**Кільце 1.5 (`byte-primitive`) — Підписи на еліптичних кривих, обмін ключами, VRF та парування чистою мовою Verum**

:::info{title="Реалізації кривих чистою мовою Verum"}

`core.security.ecc` постачає реалізації чистою мовою Verum для **Ed25519**
(RFC 8032), **NIST P-256** (FIPS 186-5), **ECVRF** (RFC 9381) та **BLS12-381**
(підписи IETF draft-05, парування й порогова агрегація), а також **X25519**
(RFC 7748) на базі зареєстрованого інтринсика VBC `verum.x25519.scalar_mult`,
без жодних прошарків C/C++ і без незареєстрованих інтринсиків.
Реалізації BLS12-381 чистою мовою Verum для розпакування точок, оптимального
парування Ате, мультипарування та білінійності виконуються нативно на Рівні 1
AOT без libc поза межами задокументованого ABI ОС.

:::

Модуль оголошує п’ять інтерфейсів кривих.

| Примітив | Крива | Застосування |
|---|---|---|
| **`ed25519`** | Edwards25519 | Стандартна сучасна схема підпису — SSH, Signal, WireGuard, сучасні сертифікати TLS 1.3, JWT із EdDSA. Компактна (32 B pk / 64 B sig), швидка, детермінована. |
| **`x25519`** | Curve25519 (Монтгомері) | Стандартний примітив ECDH — обмін ключами TLS 1.3 / QUIC, схеми потрійного DH у стилі X3DH. Поєднується з `pq.ml_kem` для постквантово-гібридного `X25519MLKEM768`. |
| **`p256`** | NIST P-256 (secp256r1) | Розгортання з валідацією FIPS, JWS ES256, набори шифрів TLS ECDSA. |
| **`vrf`** | Edwards25519 (ECVRF, RFC 9381) | Верифікована випадкова функція — вибір лідера, жеребкування (sortition), лотереї, NSEC5. Повторно використовує пару ключів Ed25519. |
| **`bls12_381`** | BLS12-381 (дружня до парувань) | Порогові підписи, мультипідписи й агреговані підписи, бекенд ZK-парувань (Halo2 / KZG10). Використовується в Eth2 PoS, Drand, Filecoin, Zcash Sapling, компактних сертифікатах Algorand, Chia. |

## Швидкий старт {#quick-start}

Отримайте відкритий ключ Ed25519 із 32-байтового початкового значення (seed), детерміновано підпишіть повідомлення відповідно до RFC 8032 і переконайтеся, що підміна порушує автентифікацію:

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

`core.security.ecc.ed25519` реалізує детерміноване підписання Ed25519 та
строгу перевірку за RFC 8032 §5.1.7 чистою мовою Verum над GF(2^255 − 19).
Це стандартний сучасний вибір схеми підпису для SSH, JWT (`EdDSA`), COSE,
сертифікатів X.509 та підписання релізів.

### Поверхня API {#api-surface}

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

| Елемент | Сигнатура | Примітки |
|---|---|---|
| `Ed25519.generate_seed` | `fn() -> Ed25519Seed` | Отримує 32 байти з `core.random.secure` |
| `Ed25519.public_key` / `public_key` | `fn(seed: &[Byte; 32]) -> [Byte; 32]` | Детерміноване виведення відкритого ключа (`SHA-512(seed)`, обмеження бітів, `s * B`) |
| `Ed25519.public_key_from_slice` / `public_key_bytes` | `fn(&[Byte]) -> Result<[Byte; 32] / List<Byte>, Ed25519Error>` | Вхідні зрізи перевіряються на точну 32-байтну довжину зерна |
| `Ed25519.sign` / `sign` | `fn(seed: &[Byte; 32], message: &[Byte]) -> [Byte; 64]` | Детерміноване підписання за RFC 8032 §5.1.6 (без ГВЧ під час підписання) |
| `Ed25519.sign_from_slice` / `sign_bytes` | `fn(&[Byte], &[Byte]) -> Result<[Byte; 64] / List<Byte>, Ed25519Error>` | Підписання зі зрізів із поверненням фіксованого масиву або `List<Byte>` |
| `Ed25519.verify` / `verify` | `fn(public_key: &[Byte; 32], message: &[Byte], signature: &[Byte; 64]) -> Result<(), Ed25519Error>` | Строга перевірка за RFC 8032 |
| `Ed25519.verify_slices` | `fn(public_key: &[Byte], message: &[Byte], signature: &[Byte]) -> Result<(), Ed25519Error>` | Строга перевірка на зрізах |
| `Ed25519.expanded_secret_key` | `fn(seed: &Ed25519Seed, public_key: &Ed25519PublicKey) -> [Byte; 64]` | Формує 64-байтне представлення `seed \|\| public_key` для сумісності |

### Строга семантика валідації {#strict-validation-semantics}

`verify` та `verify_slices` відхиляють неканонічні кодування та
точки малого порядку до перевірки рівняння підпису:

- Скаляр `S >= L` повертає `Ed25519Error.Malformed`.
- Неканонічне стиснене кодування відкритого ключа або `R`, а також будь-який
  відкритий ключ чи `R` малого порядку повертає `Ed25519Error.Malformed`.
- Невідповідність підпису повертає сліпу до значень помилку
  `Ed25519Error.VerificationFailed` (без розкриття внутрішніх деталей).

### Короткий приклад — підпис і перевірка Ed25519 {#quick-example-ed25519-sign-and-verify}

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

`core.security.ecc.p256` реалізує NIST P-256 (`secp256r1`) чистою мовою Verum
із 8×32-бітною арифметикою Монтгомері CIOS, повним проєктивним додаванням
Ренеса–Костелло–Батіни, детермінованим підписанням ECDSA за RFC 6979,
недетермінованим підписанням ECDSA, узгодженням ключів ECDH і перетворенням
ASN.1 DER `ECDSA-Sig-Value` для сумісності з X.509 / TLS / Sigstore.

### Поверхня API {#api-surface-1}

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
public type P256PublicKey is { bytes: List<Byte> }; // 33 B стиснений або 65 B нестиснений SEC 1
public type P256SharedSecret is [Byte; 32];
public type P256Signature is [Byte; 64];            // фіксованої ширини r || s

public type P256Error is
    | InvalidPrivateKey(Text)
    | InvalidPublicKey(Text)
    | InvalidSignature(Text)
    | VerificationFailed
    | DerDecodeError(Text)
    | BackendNotReady;
```

| Категорія | Методи `P256` / `P256PublicKey` | Примітки |
|---|---|---|
| Генерація й імпорт ключів | `P256.generate_private_key()`, `P256.private_key_from_bytes(&[Byte; 32])`, `P256.public_key(&[Byte; 32])`, `P256.public_key_from_sk_slice(&[Byte])`, `P256.public_key_from_bytes(&[Byte])`, `P256PublicKey.into_bytes(self)` | Перевіряє приватні скаляри в `[1, n - 1]` і відхиляє точки поза кривою або нейтральний елемент SEC 1; `public_key` формує 65-байтний нестиснений SEC 1 (`0x04 \|\| x \|\| y`) |
| Узгодження ключів ECDH | `P256.ecdh(&[Byte; 32], &P256PublicKey) -> Result<[Byte; 32], P256Error>`, `P256.ecdh_slices(&[Byte], &P256PublicKey) -> Result<List<Byte>, P256Error>` | Повертає 32-байтну спільну `x`-координату в порядку big-endian; пропустіть через HKDF перед симетричним використанням |
| Детермінований ECDSA (RFC 6979) | `P256.sign(&[Byte; 32], &[Byte])`, `P256.sign_slices(&[Byte], &[Byte])`, `P256.sign_prehashed(&[Byte; 32], &[Byte; 32])`, `P256.sign_prehashed_slices(&[Byte], &[Byte])` | Детерміновано виводить nonce `k` через HMAC-SHA-256 DRBG (унеможливлює відновлення ключа при повторному використанні nonce) |
| Рандомізований ECDSA | `P256.sign_random(&[Byte; 32], &[Byte])`, `P256.sign_random_slices(&[Byte], &[Byte])` | Бере свіжий CSPRNG nonce `k` для кожного підпису |
| Перевірка ECDSA | `P256.verify(&P256PublicKey, &[Byte], &[Byte; 64])`, `P256.verify_slices(&P256PublicKey, &[Byte], &[Byte])`, `P256.verify_prehashed(&P256PublicKey, &[Byte; 32], &[Byte; 64])`, `P256.verify_prehashed_slices(&P256PublicKey, &[Byte], &[Byte])` | Строгі перевірки діапазону FIPS 186-5 §6.4.2 (`r, s` у `[1, n - 1]`) і сліпа до значень `VerificationFailed` |
| Сумісність з ASN.1 DER | `P256.signature_to_der(&[Byte; 64])`, `P256.signature_to_der_slice(&[Byte])`, `P256.signature_from_der(&[Byte])`, `P256.signature_from_der_bytes(&[Byte])` | Перетворює між фіксованим `r \|\| s` і строгим DER `SEQUENCE { INTEGER r, INTEGER s }` (RFC 3279 §2.2.3) |

### Короткий приклад — P-256 ECDSA, кодування DER та ECDH {#quick-example-p-256-ecdsa-der-encoding-and-ecdh}

```verum
mount core.security.ecc.p256.{P256, P256Error};

fn p256_sign_and_ecdh(msg: &[Byte]) -> Result<Bool, P256Error> {
    let alice_sk = P256.generate_private_key();
    let alice_pk = P256.public_key(&alice_sk)?;

    // Детермінований ECDSA RFC 6979 + кругове перетворення DER для X.509 / TLS
    let raw_sig = P256.sign(&alice_sk, msg)?;
    let der_sig = P256.signature_to_der(&raw_sig);
    let parsed_sig = P256.signature_from_der(der_sig.as_slice())?;
    P256.verify(&alice_pk, msg, &parsed_sig)?;

    // Узгодження ключів ECDH
    let bob_sk = P256.generate_private_key();
    let bob_pk = P256.public_key(&bob_sk)?;
    let s1 = P256.ecdh(&alice_sk, &bob_pk)?;
    let s2 = P256.ecdh(&bob_sk, &alice_pk)?;
    Result.Ok(s1 == s2)
}
```

---

## X25519 — `core.security.ecc.x25519` (RFC 7748) {#x25519-core-security-ecc-x25519-rfc-7748}

### Що таке ECDH і навіщо він потрібен? {#what-is-ecdh-and-why-do-we-need-it}

Дві сторони хочуть узгодити спільний секрет, жодного разу не передаючи його
мережею. Класичне рішення: [обмін ключами Діффі–Геллмана](https://en.wikipedia.org/wiki/Diffie%E2%80%93Hellman_key_exchange).

```
Аліса:                                 Боб:
    a  ← випадкове                         b  ← випадкове
    A = g^a                                B = g^b
               ── A ──▶
               ◀── B ──
    S = B^a                                S = A^b
          Обидва отримують S = g^(ab)
```

Зловмисник, який прослуховує канал, бачить `A` і `B`, але щоб отримати `S`,
повинен обчислити `a` з `g^a` (**задача дискретного логарифмування**, що
вважається обчислювально складною).

Конструкція Діффі–Геллмана працює в будь-якій групі, де дискретний логарифм
складний. **Еліптичний Діффі–Геллман** (ECDH) використовує групу точок на
еліптичній кривій замість цілих чисел за простим модулем — менші ключі для
того самого рівня стійкості (32 байти проти ~400 байтів).

### Чому Curve25519? {#why-curve25519}

Деніел Дж. Бернштейн (Daniel J. Bernstein) спроєктував Curve25519 у 2005 році
з кількома блискучими рішеннями, які роблять її найпоширенішою кривою ECC сьогодні:

1. **Рівняння:** `y^2 = x^3 + 486662 x^2 + x` над простим полем
   `2^255 - 19` (звідси «25519»).
2. **Форма Монтгомері + драбина Монтгомері** — основна структура алгоритму
   природно виконується за сталий час, без розгалужень. Не потрібні
   окремі заходи для захисту від часових побічних каналів.
3. **Усі скаляри коректні** — не потрібно перевіряти, чи потрапляє випадковий
   32-байтний скаляр у припустимий діапазон. Достатньо обрізати біти (clamp) і працювати.
4. **Захист від атак на підгрупи простого порядку** — точки малих підгруп — це
   саме «точки малого порядку», що відображаються в повністю нульовий спільний
   секрет, який RFC 8446 / RFC 7748 рекомендують відхиляти (що наша бібліотека
   робить автоматично).
5. **Швидка в програмному забезпеченні.** У ~50–100× швидша за P-256 або P-384
   без апаратного прискорення. Чудово підходить для мобільних і вбудованих пристроїв.

Поширення: усталений вибір у TLS 1.3 (RFC 8446), QUIC (RFC 9001), SSH, Signal,
WireGuard, WhatsApp, OpenSSH, Tor, Apple iMessage, Google Fi — фактично
кожний сучасний протокол безпеки.

### Постквантовий контекст {#post-quantum-context}

Класичний ECDH вразливий до алгоритму Шора на квантовому комп’ютері.
Сучасне постквантово-гібридне рішення в TLS 1.3 / QUIC — це **комбінований**
обмін ключами `X25519MLKEM768` (Chrome 131+, Cloudflare ~36% усього HTTPS,
Apple iMessage): одночасно виконуються X25519 ТА ML-KEM-768, після чого обидва
спільні секрети об’єднуються через KDF. Обмін безпечний, якщо безпечний ХОЧА Б
ОДИН із них — подвійна страховка одночасно проти класичного зламу ML-KEM та
квантового зламу ECDH.

Гібридна конструкція потребує як скалярного множення X25519, так і інкапсуляції
ключів ML-KEM. Verum оголошує ці два інтерфейси окремо. [Довідник ML-KEM](/uk/docs/stdlib/security/pq)

---

## API {#api}

```verum
mount core.security.ecc.x25519.{
    // Типи
    X25519SecretKey,        // [Byte; 32] — скаляр з обмеженням бітів (clamped)
    X25519PublicKey,        // [Byte; 32] — u-координата
    X25519SharedSecret,     // [Byte; 32] — результат DH
    X25519Error,
    // Розміри
    SCALAR_SIZE,            // 32
    POINT_SIZE,             // 32
    SHARED_SECRET_SIZE,     // 32
    BASE_POINT,             // [Byte; 32] — базова точка RFC 7748 (u=9)
    // Операції
    X25519,                 // тип-простір імен
};

public type X25519Error is
    | AllZeroOutput         // співрозмовник надіслав точку малого порядку (атака!)
    | BackendNotReady;      // відсутній бекенд інтринсиків (помилка збірки)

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

Усі три 32-байтні типи є семантичними псевдонімами `[Byte; 32]`, які чітко
розрізняють секретні ключі, відкриті ключі та спільні секрети в сигнатурах API.

## Швидкий старт — повний обмін ECDH {#quick-start-full-ecdh-exchange}

### Налаштування обох сторін {#setting-up-both-ends}

```verum
mount core.security.ecc.x25519.{X25519, X25519Error};

// Аліса (локально)
let alice_sk = X25519.generate_secret_key();
let alice_pk = X25519.public_key(&alice_sk);

// Боб (локально)
let bob_sk = X25519.generate_secret_key();
let bob_pk = X25519.public_key(&bob_sk);

// --- Обмін мережею: Аліса надсилає alice_pk Бобу, Боб надсилає bob_pk Алісі ---

// Аліса обчислює спільний секрет
let alice_shared = X25519.diffie_hellman(&alice_sk, &bob_pk)?;

// Боб обчислює спільний секрет
let bob_shared = X25519.diffie_hellman(&bob_sk, &alice_pk)?;

// alice_shared == bob_shared
```

### Використання спільного секрету — завжди через HKDF {#using-the-shared-secret-always-via-hkdf}

Сирий спільний секрет **небезпечно** використовувати безпосередньо як ключ AEAD.
Завжди пропускайте його через HKDF, щоб отримати рівномірно розподілені
ключі сесії:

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
    // ... аналогічно виведіть mac_key, nonce_iv ...
    Result.Ok(SessionKeys { aead: aead_key, /* ... */ })
}
```

Це базова форма ланцюжка TLS 1.3 «early secret» → «handshake secret» → «master secret».

### Детерміновані тестові вектори {#deterministic-test-vectors}

Для відтворюваних тестів передавайте скаляр напряму:

```verum
let alice_sk: X25519SecretKey = X25519.secret_key_from_bytes(&[
    0x77, 0x07, 0x6d, 0x0a, 0x73, 0x18, 0xa5, 0x7d,
    0x3c, 0x16, 0xc1, 0x72, 0x51, 0xb2, 0x66, 0x45,
    0xdf, 0x4c, 0x2f, 0x87, 0xeb, 0xc0, 0x99, 0x2a,
    0xb1, 0x77, 0xfb, 0xa5, 0x1d, 0xb9, 0x2c, 0x2a,
]);
// secret_key_from_bytes застосовує обмеження бітів автоматично
```

Це скаляр `alice` із RFC 7748 §6.1; поєднуйте його зі скаляром Боба
з того самого RFC для детермінованих кругових тестів.

---

## Деталі алгоритму — для фахівців {#algorithm-details-for-professionals}

### Обмеження бітів скаляра (RFC 7748 §5) {#scalar-clamping-rfc-7748-5}

X25519 вимагає, щоб скаляри задовольняли такі умови:

```
scalar[0]  &= 248     // обнулити молодші 3 біти
scalar[31] &= 127     // обнулити старший біт
scalar[31] |=  64     // встановити другий за старшинством біт
```

Ефекти:

1. Старший біт зафіксовано → кількість ітерацій драбини Монтгомері
   стала незалежно від секретного скаляра. Критично для сталого часу виконання.
2. Обнулення молодших 3 бітів гарантує, що скаляр кратний кофактору (8) →
   усуває будь-який внесок від компоненти малого порядку на скруті кривої.
3. Встановлення біта 254 гарантує скаляри ≥ 2^254 → блокує цілий клас
   атак на слабкі скаляри.

Наші `secret_key_from_bytes` і `generate_secret_key` застосовують це
обмеження автоматично. Викликачі ніколи не бачать необрізаний скаляр.

### Драбина Монтгомері (RFC 7748 §5) {#montgomery-ladder-rfc-7748-5}

Скалярне множення `k * P` на кривій Монтгомері використовує
**драбину Монтгомері**:

```python
for each bit of k from msb to lsb:
    if bit == 0:  (X_1, X_2) = (ladder_double(X_1), ladder_add(X_1, X_2, base))
    else:         (X_1, X_2) = (ladder_add(X_1, X_2, base), ladder_double(X_2))
```

На практиці реалізації використовують **умовний обмін** (`cswap`),
щоб об’єднати обидві гілки в єдиний шлях коду зі сталим часом виконання.
Саме це робить Curve25519 напрочуд простою для безпечної реалізації.

API X25519 делегує скалярне множення на Curve25519 операції
`verum.x25519.scalar_mult`, яка зареєстрована в реєстрі інтринсиків VBC
і забезпечує як виведення відкритого ключа, так і ECDH.

### Базова точка {#base-point}

Базова точка RFC 7748 — це `u = 9`. Обчислення `public_key(sk)` запускає
драбину на базовій точці:

```
public = X25519_scalar_mult(sk, BASE_POINT)
       = sk * G на Curve25519   # у поданні Монтгомері
```

`BASE_POINT` експортовано публічно як `[Byte; 32]` (подання числа 9 у
little-endian) для тих, кому потрібно виконувати `sk * G` явно —
наприклад, для пакетної перевірки кількох відкритих ключів.

### Відхилення повністю нульового результату {#all-zero-output-rejection}

Коли співрозмовник надсилає «точку малого порядку» (одну з 12 точок
малого порядку на Curve25519), спільний секрет `sk * peer_pk` є
**повністю нульовою точкою**. Це може статися:

- **Випадково** — некоректні реалізації генерують сміттєві ключі.
- **Зловмисно** — за певних сценаріїв атак на рукостискання TLS
  `all-zero shared secret` дозволяє зловмиснику нав’язати відоме значення
  ключів сесії.

І RFC 8446 §7.4.2, і RFC 7748 §6.1 зобов’язують відхиляти повністю нульові
спільні секрети. `diffie_hellman` у Verum робить це автоматично та повертає
`Result.Err(X25519Error.AllZeroOutput)`. Викликачі мають трактувати цю помилку як
фатальний збій рукостискання.

### Розміри та перетворення {#sizes-and-conversions}

Усі три типи передаються як `[Byte; 32]`:

- **Секретний ключ**: скаляр з обмеженням бітів, байти у little-endian.
  Ніколи не розкривайте.
- **Відкритий ключ**: u-координата (Монтгомері-X) точки `sk * G`.
  Безпечно передавати відкритим текстом.
- **Спільний секрет**: u-координата точки `sk * peer_pk`. Пропустіть
  через HKDF перед використанням.

### Властивість внеску — чому `AllZeroOutput` важливий {#contributory-property-why-allzerooutput-matters}

RFC 7748 визначає, що `X25519(k, u)` **є** u-координатою `k * u`.
Він НЕ уточнює, чи слід відхиляти її для «вироджених» значень `u`.
RFC називає цей вибір «contributory» (зі спільним внеском) проти «non-contributory»:

- **Contributory** (як у TLS 1.3 / QUIC): відхиляти повністю нульовий
  результат. Вимагає, щоб обидві сторони зробили нетривіальний внесок у секрет.
- **Non-contributory** (як у Signal): приймати повністю нульовий результат
  і виводити з нього подальші ключі. Це дозволяє учаснику одноосібно
  визначати спільний секрет.

Усталено ми обираємо режим contributory, бо саме його потребує TLS 1.3.
Якщо вам потрібен non-contributory (Signal, деякі варіанти X3DH),
перехопіть `AllZeroOutput` і продовжуйте.

---

## Міркування щодо безпеки {#security-considerations}

`X25519.generate_secret_key()` заповнює масив фіксованого розміру від
операційної системи. Обидва конструктори секретного ключа X25519 обнуляють
три молодші біти першого байта, обнуляють старший біт останнього байта та
встановлюють його другий за старшинством біт. `X25519.diffie_hellman` перевіряє
всі 32 байти після скалярного множення й повертає `X25519Error.AllZeroOutput`
для повністю нульового результату.

### Що ви повинні забезпечити {#what-you-must-handle}

- **Зберігання секретних ключів.** Скаляри довжиною 32 байти з обмеженням
  бітів настільки ж чутливі, як і довготривалі ключі. Зберігайте їх у
  безпечному сховищі ключів; зануляйте пам’ять при звільненні (див.
  [`core.subtle`](/uk/docs/stdlib/subtle) для `core.subtle.zeroize.secure_zero`).
- **Подальший KDF.** Ніколи не використовуйте сирий `X25519SharedSecret` як
  ключ AEAD. Пропустіть його через HKDF із сіллю та контекстом `info`,
  специфічними для протоколу (див. [`kdf`](/uk/docs/stdlib/security/kdf)).
- **Запобігання повторам (replay).** Сам по собі ECDH не запобігає повторним
  атакам. Поєднуйте його з nonce або номером послідовності.
- **Автентифікація.** Ефемерно-ефемерний ECDH забезпечує ідеальну пряму
  секретність (PFS), АЛЕ не автентифікацію. Поєднуйте з підписами
  (Ed25519 або ML-DSA), якщо потрібно знати, що ви спілкуєтеся з правильним
  співрозмовником.

### Атака точкою малого порядку в деталях {#low-order-point-attack-in-detail}

Якщо співрозмовник надсилає:

- Нейтральну точку (`u = 0`),
- Координату `y` точки 2-, 4- або 8-кручення, або
- Одну з 9 специфічних u-координат «малого порядку», перелічених у
  [Curve25519](https://cr.yp.to/ecdh.html),

тоді `sk * peer_pk` завжди дорівнює нейтральному елементу, незалежно від
вашого секретного ключа. Це означає, що спільний секрет однаковий для
кожного учасника — зловмисник знає, чому він дорівнює.

Наша функція `diffie_hellman` обчислює результат, перевіряє його на
повністю нульовий шаблон і повертає `AllZeroOutput`, тож рукостискання
безпечно переривається.

### Неавтентифікований DH — відсутня половина {#unauthenticated-dh-the-missing-half}

X25519 забезпечує **конфіденційність** (зловмисник не може дізнатися
спільний секрет), але НЕ **автентифікацію** (зловмисник може видавати
себе за співрозмовника через атаку «людина посередині»). Справжні
протоколи поєднують ECDH із:

- **Ефемерними ключами, підписаними сертифікатом** (TLS 1.3 із
  `CertificateVerify`).
- **Попередньо розділеними ключами ідентичності** (Signal, Noise).
- **TOFU / перевіркою відбитків** (SSH `known_hosts`).

Примітив `X25519` сам по собі є лише одним шаром більшого стеку автентифікації.
Не використовуйте його окремо, якщо обидві сторони вже не мають
автентифікованого каналу.

---

## Тестові вектори — RFC 7748 §6.1 {#test-vectors-rfc-7748-6-1}

```
alice_sk = 77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a
alice_pk = 8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a

bob_sk   = 5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb
bob_pk   = de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f

shared = 4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742
```

Ці значення походять із RFC 7748 і дають очікувані результати для
скалярного множення. Наявну операцію обмеження бітів можна перевірити окремо.

---

## Структура файлів {#file-layout}

| Файл | Роль |
|---|---|
| `core/security/ecc/ed25519.vr`   | Підписи Ed25519 чистою мовою Verum (RFC 8032) |
| `core/security/ecc/p256.vr`      | NIST P-256 ECDH та ECDSA чистою мовою Verum (FIPS 186-5) |
| `core/security/ecc/x25519.vr`    | Curve25519 / X25519 ECDH за драбиною Монтгомері (RFC 7748) |
| `core/security/ecc/vrf.vr`       | ECVRF-EDWARDS25519-SHA512-TAI чистою мовою Verum згідно з RFC 9381 |
| `core/security/ecc/bls12_381.vr` | Групові операції BLS12-381, оптимальне парування Ате, підписи IETF і порогові підписи чистою мовою Verum |

## Пов’язані модулі {#related-modules}

- [`core.security.pq.ml_kem`](/uk/docs/stdlib/security/pq) — поєднуйте з
  X25519 для постквантово-гібридного `X25519MLKEM768`.
- [`core.security.kdf.hkdf`](/uk/docs/stdlib/security/kdf) — завжди
  виконуйте постобробку спільного секрету через HKDF.
- [`core.subtle`](/uk/docs/stdlib/subtle) — `core.subtle.zeroize.secure_zero` для очищення
  пам’яті скалярів; `core.subtle.constant_time.constant_time_eq`, якщо порівнюєте відкриті ключі.
- [`core.net.tls`](/uk/docs/stdlib/net/tls/) — використовує X25519 у
  `key_share` рукостискання TLS 1.3.

## Джерела {#references}

- [RFC 7748 — Elliptic Curves for Security](https://datatracker.ietf.org/doc/html/rfc7748)
- [RFC 8446 §4.2.8](https://datatracker.ietf.org/doc/html/rfc8446#section-4.2.8) — `key_share` у TLS 1.3
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC
- Bernstein, [«Curve25519: new Diffie-Hellman speed records»](https://cr.yp.to/ecdh/curve25519-20060209.pdf) (2006)
- [Проєкт fiat-crypto](https://github.com/mit-plv/fiat-crypto) — дослідження синтезу верифікованої арифметики скінченних полів
- [NIST SP 800-186](https://doi.org/10.6028/NIST.SP.800-186) — Рекомендації щодо криптографії на основі дискретного логарифма

---

## ECVRF — верифікована випадкова функція (RFC 9381) {#ecvrf-verifiable-random-function-rfc-9381}

VRF — це «верифікована» псевдовипадкова функція: власник секретного
ключа створює унікальний вихід для будь-якого входу разом із *доведенням*
коректності; будь-хто з відкритим ключем може перевірити доведення. Вихід
неможливо підробити, і він є псевдовипадковим навіть відносно відкритого ключа.

### Де використовуються VRF {#where-vrfs-are-used}

* **Справедливий вибір лідера** — ініціатор блоку обирається через VRF
  за початковим значенням (seed) раунду. Лідерство можна перевірити, але
  неможливо передбачити заздалегідь.
* **Жеребкування (sortition)** у комітетах зі зважуванням за часткою (Algorand, drand).
* **Захист від перерахування в DNS** — NSEC5 використовує VRF для приховування
  наявної множини записів зони.
* **Лотереї / розподіл VRF-NFT** — довідно справедлива ончейн-випадковість.

### Набір шифрів {#ciphersuite}

`ECVRF-EDWARDS25519-SHA512-TAI` (RFC 9381 §5.5) — група Edwards25519 +
хеш SHA-512 + відображення на криву методом спроб та інкременту (try-and-increment).
Це стандартний набір шифрів ECVRF, який надає `core.security.ecc.vrf`.

### Розміри передавання {#wire-sizes}

| Об’єкт | Розмір |
|--------|--------|
| Секретний ключ (= seed Ed25519) | 32 B |
| Відкритий ключ | 32 B |
| Доведення π (Γ‖c‖s = 32+16+32) | 80 B |
| Вихід β (SHA-512 канонічного кодування Γ) | 64 B |

### Повторне використання ключів із Ed25519 {#key-reuse-with-ed25519}

32-байтний `sk` **побітово ідентичний** початковому значенню (seed) Ed25519;
32-байтний `pk` **побітово ідентичний** відкритому ключу Ed25519.
Розділення доменів забезпечується тегом набору ECVRF (`0x03`), що
додається префіксом у кожному внутрішньому хеші, тому єдиний ключ
облікового запису обслуговує обидва протоколи без міжпротокольної підробки
(RFC 9381 §3 схвалює таке подвійне використання).

### API {#api-1}

```verum
mount core.security.ecc.vrf.{
    Ecvrf, VrfSecretKey, VrfPublicKey, VrfProof, VrfOutput,
    VrfProveResult, VrfError,
};

let sk = Ecvrf.generate_secret_key();
let pk = Ecvrf.public_key(&sk);

// Доведення — детерміноване; однакові (sk, alpha) → однакові (proof, β).
let alpha = b"synarc/proposer-election/v1/epoch=42/slot=137";
let r = Ecvrf.prove(&sk, alpha);
//  r.proof : VrfProof  (80 B)
//  r.output: VrfOutput (64 B — псевдовипадкове)

// Перевірка — відхилення в строгому режимі (s ≥ L, Γ поза кривою, pk малого порядку)
// проявляється як типізована помилка VrfError.
let beta = Ecvrf.verify(&pk, alpha, &r.proof)?;
assert_eq(beta, r.output);

// Числова вибірка в [0, modulus) — без зміщення через відхилення.
let leader_index: UInt64 = Ecvrf.output_to_int_below(&beta, validator_count);
```

### Детермінованість {#determinism}

Як і підписання Ed25519, доведення ECVRF є **повністю детермінованим**.
Свіжа випадковість під час доведення не використовується. Детермінований
nonce виводиться з `sk` та `alpha` через SHA-512 (RFC 9381 §5.4.2.2).

### Джерела {#references-1}

* [RFC 9381 — Verifiable Random Functions (VRFs)](https://www.rfc-editor.org/rfc/rfc9381.html)
* Історія чернетки IRTF CFRG — `draft-irtf-cfrg-vrf-15` (увійшла до RFC 9381 без errata).

---

## BLS12-381 — порогові підписи з підтримкою парувань {#bls12-381-pairing-friendly-threshold-signatures}

BLS12-381 — це дружня до парувань еліптична крива, прийнята сучасними
протоколами, яким потрібні короткі підписи разом із пороговою та агрегованою
композицією: Eth2 PoS, Drand, Filecoin, Zcash Sapling/Orchard, компактні
сертифікати Algorand, Chia.

### Характеристики кривої {#curve-summary}

* Просте поле 𝔽_p із p ≈ 2³⁸¹ (~128-бітна класична стійкість).
* G1: підгрупа простого порядку в E(𝔽_p) порядку r ≈ 2²⁵⁵.
  Стиснена точка: **48 B**.
* G2: підгрупа простого порядку в E'(𝔽_p²) того самого порядку r.
  Стиснена точка: **96 B**.
* GT: корені r-го степеня з одиниці в 𝔽_p¹². Ціль парування. **576 B** (12 × 48 B).
* Парування e: G1 × G2 → GT (оптимальне парування Ате, ~64-бітний цикл Міллера).

### Два набори шифрів {#two-ciphersuites}

```verum
public type BlsCipherSuite is
    | MinPk     // Відкритий ключ G1 (48 B), підпис G2 (96 B) — усталено в Eth2 / Drand
    | MinSig;   // Відкритий ключ G2 (96 B), підпис G1 (48 B) — Filecoin StorageMarket
```

Чернетка IETF фіксує обидва. `MinPk` є канонічним для порогового та
мультипідписового валідаторського BFT (його використовує кожен сучасний
блокчейн із набором валідаторів). `MinSig` є канонічним там, де домінують
індивідуальні підписи.

Змішування наборів у межах одного агрегату викликає `BlsError.AggregateMismatch`
під час виконання — опорне правило, що запобігає більшості помилок BLS у продакшені.

### Поверхня API {#api-surface-2}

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

// Генерація ключів.
let sk = BlsSecretKey.generate();                       // CSPRNG
let pk = sk.public_key(BlsCipherSuite.MinPk);

// Підписання + перевірка.
let sig = sk.sign(BlsCipherSuite.MinPk, b"message");
sig.verify(&pk, b"message")?;

// Мультипідпис (усі підписують одне й те саме m). Спочатку потрібен PoP.
let pop  = sk.prove_possession(BlsCipherSuite.MinPk);
pk.verify_possession(&pop)?;
let sigs: List<BlsSignature> = [sig1, sig2, sig3];
let pks:  List<BlsPublicKey> = [pk1, pk2, pk3];
let agg_sig = aggregate_signatures(&sigs)?;
let agg_pk  = aggregate_public_keys(&pks)?;
fast_aggregate_verify(&pks, b"message", &agg_sig)?;

// Агрегована перевірка (кожен підписувач має власне повідомлення).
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

`BlsError` реалізує `Display`, `Debug`, `PartialEq` та `Eq`, забезпечуючи прямі перевірки рівності (`==` / `!=`) і форматовану діагностику для всіх восьми варіантів помилок.

### Порогові підписи (t-із-n Шаміра) {#threshold-t-of-n-shamir}

```verum
let share_sig = ThresholdShare.sign(
    &my_share_scalar,
    BlsCipherSuite.MinPk,
    ThresholdId { value: 7 },
    b"epoch-boundary-block-hash",
);

// Об’єднання ≥ t часток у повний підпис під груповим відкритим ключем.
// Інтерполяція Лагранжа в 𝔽_r за різними ідентифікаторами часток.
let group_sig = threshold_combine(&shares, threshold)?;
```

### Відображення на криву (hash-to-curve) {#hash-to-curve}

`G1Point.hash_to_curve(msg, dst)` і `G2Point.hash_to_curve(msg, dst)`
реалізують RFC 9380 §8.8.{1,2}: SSWU + XMD:SHA-256. Теги DST
фіксуються через `BlsCipherSuite.dst()` згідно з чернеткою IETF §4.2.3.

### Реалізація чистою мовою Verum {#pure-verum-implementation}

`core/security/ecc/bls12_381.vr` — це повна реалізація **на 100 % чистою мовою
Verum** без FFI, без прошарків C/C++ і без незареєстрованих інтринсиків:

- **Арифметика полів і вежі розширень**: 32-бітова кінцівочна арифметика Монтгомері CIOS над `UInt64` (12 кінцівок для `F_p`, 8 кінцівок для `F_r`) і повна вежа розширень `F_{p^2} -> F_{p^6} -> F_{p^12}`.
- **Групові закони й перевірки підгруп**: повні проєктивні формули додавання `E_1` / `E_2`, швидкі перевірки належності до підгруп `G1` / `G2` та відображення на криву SSWU згідно з RFC 9380 з 11-ізогенним / 3-ізогенним відображенням і очищенням кофактора.
- **Парування та підписи**: оптимальне парування Ате (`pairing`) і мультипарування (`multi_pairing`) з оптимальним фінальним піднесенням до степеня, підписання/перевірка BLS за IETF draft-05, доведення володіння (`prove_possession` / `verify_possession`), агрегація підписів і відкритих ключів, а також порогова реконструкція `t`-із-`n` Шаміра (`threshold_combine`).
- **Нативне виконання на Рівні 1 AOT**: розпакування точок (`G1Point.from_compressed` / `G2Point.from_compressed`), оптимальне парування Ате, мультипарування та білінійність виконуються нативно як на Рівні 1 AOT, так і на Рівні 0, без libc поза межами задокументованого ABI ОС.

### Джерела {#references-2}

* [draft-irtf-cfrg-bls-signature-05](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bls-signature/) — підписи IETF BLS
* [draft-irtf-cfrg-pairing-friendly-curves-11](https://datatracker.ietf.org/doc/draft-irtf-cfrg-pairing-friendly-curves/) — фіксація параметрів BLS12-381
* [RFC 9380](https://www.rfc-editor.org/rfc/rfc9380.html) — хешування на еліптичні криві
* Bowe, [«BLS12-381: New zk-SNARK Elliptic Curve Construction»](https://electriccoin.co/blog/new-snark-curve/) (2017)
* Boneh, Drijvers, Neven, [«Compact Multi-Signatures for Smaller Blockchains»](https://eprint.iacr.org/2018/483) (2018) — прийом проти підставних ключів (anti-rogue-key)
