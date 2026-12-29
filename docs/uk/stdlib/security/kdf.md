---
sidebar_position: 4
title: "kdf — HKDF, PBKDF2 та Argon2id"
description: "Функції виведення ключів — HKDF (RFC 5869), PBKDF2-HMAC (RFC 8018) та вимогливий до пам’яті Argon2id (RFC 9106)."
status: partial
status_detail: "HKDF і PBKDF2 містяться на Рівні 1.5 (байтові примітиви) та проходять під інтерпретатором (core-tests/security/kdf/{hkdf, pbkdf2}); Argon2id — на Рівні 5 (доменний), а core-tests/security/kdf/argon2 залишається неперевіреним в інвентарі відповідності."
locale: "uk"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "cb495c5d8efa7ffa"
slug: "/uk/docs/stdlib/security/kdf"
---

# `core.security.kdf` — функції виведення ключів {#core-security-kdf-key-derivation-functions}

**Рівень 1.5 (`hkdf`, `pbkdf2`) / Рівень 5 (`argon2`) — функції виведення ключів і розтягування паролів на чистому Verum**

| Підмодуль | Стандарт | Рівень | Ентропія входу | Типове застосування |
|---|---|---|---|---|
| `core.security.kdf.hkdf` | RFC 5869 | Рівень 1.5 | Високоентропійний IKM (ECDH, CSPRNG, HSM) | Розклади ключів TLS 1.3 / QUIC, підключі з розділенням доменів |
| `core.security.kdf.pbkdf2` | RFC 8018 §5.2 | Рівень 1.5 | Низькоентропійні паролі | Розтягування паролів для FIPS 140, SCRAM-SHA-256, застарілі KDF |
| `core.security.kdf.argon2` | RFC 9106 (v0x13) | Рівень 5 | Низькоентропійні паролі | Сучасне вимогливе до пам’яті гешування паролів і виведення ключів |

## Швидкий старт {#quick-start}

Виведіть незалежні 32-байтні ключі з розділенням доменів зі спільного вхідного ключового матеріалу за допомогою `hkdf_sha256`:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};

fn main() {
    let salt: &[Byte] = b"verum-kdf-salt";
    let ikm: &[Byte] = b"high-entropy-input-keying-material";
    let info: &[Byte] = b"verum-session-key-v1";

    let mut derived: List<Byte> = [];
    hkdf_sha256(salt, ikm, info, 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);

    // Незалежний контекст розділення доменів створює інший ключ
    let mut other: List<Byte> = [];
    hkdf_sha256(salt, ikm, b"verum-mac-key-v1", 32, &mut other).unwrap();
    assert(derived != other);
    print(f"hkdf derived {derived.len()} bytes\n");
}
```

## Що таке KDF і навіщо він потрібен? {#what-is-a-kdf-and-why-do-we-need-one}

**Функція виведення ключів** (Key Derivation Function, KDF) перетворює
один секрет на багато секретів. У вас є «кореневий» секрет — можливо,
результат обміну Діффі–Геллмана, майстер-пароль або секрет, завантажений
із HSM — і з нього потрібно отримати:

- ключ шифрування AEAD,
- окремий ключ MAC,
- IV / nonce,
- підключі, специфічні для застосунку (по одному на сесію, на орендаря тощо),

причому всі вони мають бути криптографічно незалежними. Не можна просто
розрізати кореневий секрет: а що, як він має 128 бітів, а вам потрібно три
256-бітні ключі? А що, як потрібна криптографічна незалежність між
підключами, щоб витік одного не скомпрометував решту?

KDF розв’язує саме цю задачу. Подайте їй:

1. певний **вхідний ключовий матеріал** (IKM) — ваш кореневий секрет,
2. необов’язкову **сіль (salt)** — несекретний рядок для диверсифікації,
3. окремий для кожного виходу рядок **`info`** — тег розділення доменів,
4. **бажану довжину виходу**.

Натомість вона повертає криптографічно стійкі, візуально незалежні
вихідні байти. Різні значення `info` дають незалежні ключі з того самого
IKM; за сучасної криптографії неможливо відновити IKM із виходу або
передбачити один вихід за іншим.

## HKDF — стандартне рішення {#hkdf-the-standard-answer}

Існує кілька KDF (PBKDF2, Argon2, scrypt, KDF1, KDF2, X9.63). Для
більшості сучасних протоколів правильним вибором є **HKDF**, визначений у
[RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869):

- Стандартизований.
- Побудований на основі HMAC, тому його стійкість зводиться до стійкості
  базової хеш-функції.
- Підтримує довільну довжину виходу.
- Використовується в розкладі ключів TLS 1.3, ключуванні QUIC, протоколі Signal,
  сучасному виведенні токенів OAuth, WireGuard, фреймворку Noise тощо.

**PBKDF2 / Argon2 / scrypt — це інша категорія** — вони є *парольними*
KDF, спроєктованими бути повільними. Використовуйте їх для паролів, а не для
виведення ключів сесії. HKDF призначено для випадків, коли ви вже маєте
IKM із високою ентропією (спільний секрет DH, випадкові байти).

## Два етапи: Extract, а потім Expand {#two-stage-extract-then-expand}

HKDF працює у два етапи:

```
           ┌─────────────┐        ┌──────────────┐
  IKM  ───▶│   EXTRACT   ├──PRK──▶│    EXPAND    ├───▶ вихідні байти
  salt ───▶│ на базі HMAC│        │ на базі HMAC │
           └─────────────┘        └──────────────┘
                                          ▲
                                    info  │
                                  length  │
```

**Extract** стискає потенційно слабкий вхід (IKM + salt) у рівномірно
розподілений *псевдовипадковий ключ* (PRK) фіксованого розміру.

**Expand** бере PRK і контекст (`info`) та генерує потрібну кількість
вихідних байтів через ланцюжок HMAC.

Ви можете об’єднати їх в одному виклику (`hkdf_sha256(salt, ikm, info, len, out)`)
або використовувати окремо, коли хочете повторно застосувати PRK для кількох
різних контекстів `info`.

## API {#api}

```verum
mount core.security.kdf.hkdf.{
    HkdfError,
    // Варіант SHA-256
    hkdf_extract_sha256, hkdf_expand_sha256, hkdf_sha256,
    MAX_EXPAND_OUTPUT_256,
    // Варіант SHA-384
    hkdf_extract_sha384, hkdf_expand_sha384, hkdf_sha384,
    MAX_EXPAND_OUTPUT_384,
    // Варіант SHA-512
    hkdf_extract_sha512, hkdf_expand_sha512, hkdf_sha512,
    MAX_EXPAND_OUTPUT_512,
};
```

### Extract — повертає PRK фіксованого розміру {#extract-returns-prk-of-fixed-size}

```verum
public fn hkdf_extract_sha256(salt: &[Byte], ikm: &[Byte]) -> [Byte; 32];
public fn hkdf_extract_sha384(salt: &[Byte], ikm: &[Byte]) -> [Byte; 48];
public fn hkdf_extract_sha512(salt: &[Byte], ikm: &[Byte]) -> [Byte; 64];
```

- `salt = &[]` трактується згідно з RFC 5869 §2.2 як заповнений нулями рядок
  довжиною у вихід хешу (32/48/64 байти `0x00`). Це безпечно, але несолений
  HKDF дещо слабший за солений; завжди передавайте сіль, якщо вона у вас є.

### Expand — довільна довжина виходу до 255 × HashLen {#expand-any-output-length-up-to-255-hashlen}

```verum
public fn hkdf_expand_sha256(
    prk: &[Byte],     // має бути ≥ 32 байтів (HashLen)
    info: &[Byte],    // контекст розділення доменів (може бути порожнім)
    length: Int,      // ≤ 255 * 32 = 8160
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_expand_sha384 — prk ≥ 48, length ≤ 255 * 48 = 12240
// hkdf_expand_sha512 — prk ≥ 64, length ≤ 255 * 64 = 16320
```

### Комбінований — Extract + Expand в одному виклику {#combined-extract-expand-in-one-call}

```verum
public fn hkdf_sha256(
    salt: &[Byte], ikm: &[Byte],
    info: &[Byte], length: Int,
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_sha384 / hkdf_sha512 — ідентична форма, інший хеш
```

### Помилки {#errors}

```verum
public type HkdfError is
    | OutputTooLong { public requested: Int, public limit: Int }
    | InvalidPrk { public len: Int };
```

- `OutputTooLong` — ви запросили більше ніж 255 × HashLen байтів.
  Рішення: використовуйте ширший хеш (SHA-512: 16320 B) або два PRK
  із різними значеннями `info`.
- `InvalidPrk` — PRK, який ви передали до `expand`, коротший за HashLen.
  Трапляється лише тоді, коли ви обійшли `extract`.

### Константи {#constants}

```verum
MAX_EXPAND_OUTPUT_256  // 255 * 32 = 8160
MAX_EXPAND_OUTPUT_384  // 255 * 48 = 12240
MAX_EXPAND_OUTPUT_512  // 255 * 64 = 16320
```

## Швидкий старт — виведення ключів сесії зі спільного секрету {#quick-start-deriving-session-keys-from-a-shared-secret}

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};
mount core.security.ecc.x25519.{X25519, X25519SecretKey, X25519PublicKey};

fn establish_session(my_sk: &X25519SecretKey, peer_pk: &X25519PublicKey)
    -> Result<SessionKeys, Error>
{
    // Крок 1. Діффі–Геллман дає нам 32-байтний спільний секрет (IKM).
    let shared = X25519.diffie_hellman(my_sk, peer_pk)?;

    // Крок 2. Використовуємо HKDF для виведення окремих ключів для шифрування +
    //         автентифікації + солі nonce, кожного зі своїм
    //         окремим рядком `info` для розділення доменів.
    let mut aead_key: List<Byte> = List.with_capacity(32);
    let mut mac_key:  List<Byte> = List.with_capacity(32);
    let mut nonce_iv: List<Byte> = List.with_capacity(12);

    // Сіль: будь-що несекретне; ID сесії, транскрипт рукостискання,
    // ідентифікатор протоколу — усе підійде. Тут беремо сталу мітку.
    let salt = b"my-protocol-v1";

    hkdf_sha256(salt, shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Result.Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
}
```

Три рядки `info` (`"aead key"`, `"mac key"`, `"nonce iv"`)
забезпечують **розділення доменів** — хоча всі три ключі виводяться
з одного спільного секрету, ланцюжок HMAC в `expand` гарантує, що
вони криптографічно незалежні.

## Extract + повторне використання PRK для кількох Expand {#extract-reuse-prk-for-several-expands}

Коли потрібно кілька ключів із того самого IKM без повторного
запуску `extract`:

```verum
fn derive_suite_of_keys(master: &[Byte]) -> Result<SessionKeys, HkdfError> {
    // Виконуємо extract один раз.
    let prk = hkdf_extract_sha256(b"session-salt", master);

    // Виконуємо expand багато разів із різним info.
    let mut k1: List<Byte> = List.with_capacity(32);
    let mut k2: List<Byte> = List.with_capacity(32);
    let mut k3: List<Byte> = List.with_capacity(16);
    hkdf_expand_sha256(&prk, b"enc", 32, &mut k1)?;
    hkdf_expand_sha256(&prk, b"mac", 32, &mut k2)?;
    hkdf_expand_sha256(&prk, b"iv",  16, &mut k3)?;

    Result.Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
}
```

Саме за цією схемою TLS 1.3 виводить увесь свій розклад ключів з
єдиного PRK, отриманого під час рукостискання.

## Алгоритм — для фахівців {#algorithm-for-professionals}

### Extract (RFC 5869 §2.2) {#extract-rfc-5869-2-2}

```
PRK = HMAC-Hash(salt, IKM)
```

Якщо `salt` порожній, як сіль використовуйте `HashLen` нульових байтів.
Вихід має довжину `HashLen` байтів.

### Expand (RFC 5869 §2.3) {#expand-rfc-5869-2-3}

```
N = ceil(L / HashLen)
T(0) = порожній рядок
T(i) = HMAC-Hash(PRK, T(i-1) || info || i)   # i — один байт
OKM  = T(1) || T(2) || ... || T(N), усічено до L байтів
```

`i` — це однобайтовий лічильник, що починається з 1; умова `N ≤ 255`
обмежує вихід до `255 × HashLen` байтів.

Властивість ланцюжка (`T(i)` залежить від `T(i-1)`) забезпечує HKDF
стійкість до послаблення через паралельні атаки.

### Чому не просто HMAC(PRK, info)? {#why-not-just-hmac-prk-info}

Тому що це фіксований 32-байтний вихід, а не довільної довжини.
HKDF-Expand обгортає HMAC у конструкцію в режимі лічильника, що
дозволяє запитувати будь-яку довжину до 255 × HashLen.

### Чому ланцюговий T(i) замість HMAC(PRK, info || i)? {#why-chained-t-i-instead-of-hmac-prk-info-i}

Ланцюжок нейтралізує клас атак, у яких зловмисник отримує ранній вихід
і намагається використати його для передбачення пізнішого виходу. Із
ланцюжком обчислення T(3) потребує попереднього обчислення T(1) і T(2);
короткого шляху немає.

## Який варіант варто використовувати? {#which-variant-should-i-use}

| Протокол, який ви реалізуєте | Використовуйте |
|---|---|
| TLS 1.3 `TLS_AES_128_GCM_SHA256` | HKDF-SHA-256 |
| TLS 1.3 `TLS_AES_256_GCM_SHA384` | HKDF-SHA-384 |
| TLS 1.3 `TLS_CHACHA20_POLY1305_SHA256` | HKDF-SHA-256 |
| QUIC (успадковує від узгодженого шифру TLS 1.3) | той самий, який обрав TLS |
| Фреймворк Noise | HKDF-SHA-256 (типово) або -SHA-512 (висока безпека) |
| Протокол Signal | HKDF-SHA-256 |
| Власний протокол, цільова стійкість 128 бітів | HKDF-SHA-256 |
| Власний протокол, цільова стійкість 256 бітів або готовність до PQ | HKDF-SHA-512 |

Для нової розробки **HKDF-SHA-256 майже завжди є правильним вибором**.
HKDF-SHA-512 подвоює бюджет виходу й забезпечує більший запас стійкості
проти майбутніх атак, але коштує приблизно вдвічі більше за пропускною здатністю.

## TLS 1.3 HKDF-Expand-Label {#tls-1-3-hkdf-expand-label}

TLS 1.3 визначає шар поверх HKDF-Expand зі специфічним кодуванням `info`:

```text
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)

struct {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " + Label;
    opaque context<0..255> = Context;
} HkdfLabel;
```

Ця структура `HkdfLabel` стає параметром `info`. Префікс `"tls13 "`
надає TLS 1.3 власне розділення доменів від інших протоколів, що
використовують той самий HKDF.

Стандартна бібліотека Verum надає HKDF на рівні примітива; обгортка
`HKDF-Expand-Label` (`hkdf_expand_label`) для TLS 1.3 міститься у
`core.net.tls13.keyschedule.hkdf_label`, оскільки її кодування
специфічне для TLS. Еквівалентне виведення ключів у QUIC
(RFC 9001) дослівно повторно використовує `HKDF-Expand-Label` із TLS 1.3.

## Продуктивність {#performance}

Вартість HKDF-Expand визначається викликами HMAC у його ланцюжку:
один HMAC на кожні `HashLen` байтів виходу. З еталонною реалізацією
HMAC на чистому Verum:

| Розмір виходу | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 B | ~10 µs | ~13 µs | ~13 µs |
| 256 B | ~80 µs | ~100 µs | ~100 µs |
| 4 KiB | ~1.3 ms | ~1.6 ms | ~1.6 ms |

## Тестові вектори — RFC 5869 §A {#test-vectors-rfc-5869-a}

Вибіркова перевірка:

```text
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

## Міркування щодо безпеки {#security-considerations}

- **Повторне використання солі допустиме** — на відміну від nonce, солі HKDF
  можуть (і зазвичай мають) бути стабільними для розгортання. Типовий патерн —
  ідентифікатор протоколу на кшталт `"tls13 key"` або `"my-app-v1 session"`.

- **Повторне використання PRK у різних доменах прийнятне, якщо `info` різний.**
  HKDF спеціально спроєктована так, щоб виконувати `extract` один раз і
  `expand` багато разів.

- **IKM має містити ≥ `HashLen` × 8 бітів ентропії**, щоб отримати повну
  стійкість базової хеш-функції.

- **Усічення виходу безпечне** — на відміну від тегу MAC, вихід HKDF можна
  використовувати за будь-якої довжини до максимуму без втрати стійкості
  (вихідні байти криптографічно незалежні).

- **HKDF — НЕ хеш для паролів.** Якщо вашим IKM є пароль користувача
  (низька ентропія, 10–30 бітів), використовуйте натомість PBKDF2 / Argon2 / scrypt.
  HKDF передбачає, що IKM уже має високу ентропію.

## Типові помилки {#common-mistakes}

1. **Використання порожнього `info` всюди.** Різні сценарії застосування
   ключів, виведених із того самого IKM, ПОВИННІ мати різні значення `info`.
   Інакше ви виводите той самий ключ для різних цілей, що порушує
   розділення доменів.

2. **Використання HKDF для хешування паролів.** HKDF не спроєктована бути
   повільною. Хешування паролів потребує функції з високими вимогами до
   пам’яті та налаштовною вартістю (Argon2id, scrypt).

3. **Запит понад 255 × HashLen байтів.** Це жорстке обмеження конструкції —
   1-байтовий лічильник в Expand. Якщо потрібно більше, використовуйте
   SHA-512 (максимум 16 KiB) або виконайте `extract` двічі з різними солями.

4. **Передання PRK як IKM до другого `extract`.** HKDF так не
   працює. Замість цього виконайте `extract` один раз і `expand` багато разів.

## `pbkdf2` — KDF на основі паролів (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

`core.security.kdf.pbkdf2` (Рівень 1.5) реалізує ітераційне розтягування
ключів для паролів із низькою ентропією та сумісності з FIPS 140 / SCRAM
усіх трьох розрядностей SHA-2 HMAC.

```verum
mount core.security.kdf.pbkdf2.{
    MAX_PBKDF2_ITERATIONS, Pbkdf2Error,
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

public const MAX_PBKDF2_ITERATIONS: UInt32 = 10_000_000_u32;

public type Pbkdf2Error is
      OutputTooLong
    | BadIterations
    | BadOutputLength;

public fn pbkdf2_hmac_sha256(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha384(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha512(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;
```

| Обмеження | Значення | Помилка при порушенні |
|---|---|---|
| `out_len` | `1..=1_048_576` (обмеження 1 MiB) | `Pbkdf2Error.BadOutputLength` |
| `iterations` | `1..=MAX_PBKDF2_ITERATIONS` (`10_000_000_u32`) | `Pbkdf2Error.BadIterations` |

`pbkdf2_hmac_sha256` усередині використовує `PreparedHmacSha256`, тож
внутрішні й зовнішні доповнення HMAC для пароля поглинаються один раз на
виведення, а не на кожній ітерації.

```verum
mount core.security.kdf.pbkdf2.{pbkdf2_hmac_sha256, Pbkdf2Error};

fn derive_fips_key(password: &[Byte], salt: &[Byte]) -> Result<List<Byte>, Pbkdf2Error> {
    // NIST SP 800-63B рекомендує >= 600,000 ітерацій для HMAC-SHA-256
    pbkdf2_hmac_sha256(password, salt, 600_000_u32, 32)
}
```

Щодо зберігання паролів у форматі PHC із примусовою нижньою межею кількості
ітерацій (`MIN_PBKDF2_ITERATIONS = 100_000`) та верифікацією за сталий час див.
[`core.security.password_hash`](/uk/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format).

---

## `argon2` — Argon2id вимогливий до пам’яті KDF (RFC 9106) {#argon2-argon2id-memory-hard-kdf-rfc-9106}

`core.security.kdf.argon2` (Рівень 5) реалізує на чистому Verum RFC 9106
Argon2id (версія `0x13`) на базі RFC 7693 BLAKE2b, функції змінної довжини
`H'`, стиснення BlaMka `G`/`P` та гібридної незалежної від даних / залежної
від даних індексації блоків. Модуль надає:

- **`Argon2idHasher`** — гешування паролів із мінімальними порогами OWASP,
  що реалізує `PasswordHasher` (також реекспортований із
  `core.security.password_hash`), створюючи й перевіряючи стандартні рядки PHC
  (`$argon2id$v=19$m=<m>,t=<t>,p=<p>$<salt_b64u>$<tag_b64u>`).
- **`derive_raw`** — пряме виведення ключів за RFC 9106 із підтримкою
  необов’язкових входів `secret` (pepper) та `associated_data`.

### Константи та іменовані профілі {#constants-and-named-profiles}

| Константа / Профіль | Значення | Примітки |
|---|---|---|
| `ARGON2_VERSION` | `0x13` (19) | Фіксована версія RFC 9106 |
| `ARGON2_MIN_SALT_BYTES` / `ARGON2_MAX_SALT_BYTES` | `16` / `256` | Типова сіль гешу пароля — 16 байтів (`derive_raw` приймає `8..=256`) |
| `ARGON2_MIN_TAG_BYTES` / `ARGON2_MAX_TAG_BYTES` | `16` / `64` | Типовий тег гешера — 32 байти (`derive_raw` приймає `4..=64`) |
| `ARGON2_OWASP_MIN_MEMORY_KIB` / `ARGON2_MAX_MEMORY_KIB` | `12_288` (12 MiB) / `4_194_304` (4 GiB) | Контролюється `validate_params` і `Argon2idHasher` |
| `ARGON2_OWASP_MIN_TIME` / `ARGON2_MAX_TIME` | `2` / `2_147_483_647` | Контролюється `validate_params` і `Argon2idHasher` |
| `ARGON2_MIN_PARALLELISM` / `ARGON2_MAX_PARALLELISM` | `1` / `64` | Контролюється разом із `memory_kib >= 8 * parallelism` |
| `Argon2idProfile.Sensitive` | `m = 19_456` KiB, `t = 2`, `p = 1` | Типовий профіль OWASP для чутливих даних (`Argon2idHasher.owasp_sensitive()`) |
| `Argon2idProfile.Interactive` | `m = 65_536` KiB, `t = 3`, `p = 4` | Профіль для інтерактивного входу |
| `Argon2idProfile.Paranoid` | `m = 262_144` KiB, `t = 8`, `p = 1` | Високий рівень безпеки для захисту офлайн-ключів |
| `Argon2idProfile.Custom { memory_kib, iterations, parallelism }` | Заданий оператором | Конструюється напряму або через `Argon2idProfile.custom(m, t, p)` |

### Поверхня API {#api-surface}

```verum
mount core.security.kdf.argon2.{
    ARGON2_VERSION,
    ARGON2_MIN_SALT_BYTES, ARGON2_MAX_SALT_BYTES,
    ARGON2_MIN_TAG_BYTES, ARGON2_MAX_TAG_BYTES,
    ARGON2_OWASP_MIN_MEMORY_KIB, ARGON2_MAX_MEMORY_KIB,
    ARGON2_OWASP_MIN_TIME, ARGON2_MAX_TIME,
    ARGON2_MIN_PARALLELISM, ARGON2_MAX_PARALLELISM,
    Argon2idProfile, Argon2idParams, Argon2idHasher,
    params_from_profile, validate_params, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

public type Argon2idParams is {
    public memory_kib:  Int,
    public iterations:  Int,
    public parallelism: Int,
};

public fn params_from_profile(profile: &Argon2idProfile) -> Argon2idParams;
public fn validate_params(p: &Argon2idParams) -> Result<(), PasswordHashError>;

public fn derive_raw(
    password:        &[Byte],
    salt:            &[Byte],
    secret:          &[Byte],
    associated_data: &[Byte],
    params:          &Argon2idParams,
    tag_len:         Int,
) -> Result<List<Byte>, PasswordHashError>;
```

### Швидкі приклади — гешування паролів PHC та пряме виведення ключів {#quick-examples-phc-password-hashing-and-raw-key-derivation}

```verum
mount core.security.kdf.argon2.{
    Argon2idHasher, Argon2idProfile, Argon2idParams, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

fn hash_and_verify_password(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // Типові налаштування OWASP Sensitive: 19 MiB, 2 ітерації, 1 лінія, 16-байтна сіль CSPRNG, 32-байтний тег
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    hasher.verify(password, &phc)
}

fn derive_vault_key(
    passphrase: &[Byte],
    salt: &[Byte],
    pepper: &[Byte],
) -> Result<List<Byte>, PasswordHashError> {
    let params = Argon2idParams.new(65_536, 3, 4);
    derive_raw(passphrase, salt, pepper, b"vault-v1", &params, 32)
}
```

`derive_raw` перевіряє межі специфікації RFC 9106 §3 (`m >= 8 * p`,
`t >= 1`, `1 <= p <= 64`, `8 <= salt.len() <= 256`, `4 <= tag_len <= 64`),
тож тестові вектори RFC 9106 і користувацькі викликачі KDF працюють напряму;
для зберігання паролів користувачів завжди віддавайте перевагу
`Argon2idHasher`, який примусово застосовує вищі пороги OWASP для пам’яті
та ітерацій як у `hash`, так і у `verify`.

## Структура файлів {#file-layout}

| Файл | Роль |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} (RFC 5869, Рівень 1.5) |
| `core/security/kdf/pbkdf2.vr` | PBKDF2-HMAC-SHA-{256, 384, 512} (RFC 8018, Рівень 1.5) |
| `core/security/kdf/argon2.vr` | Argon2id + BLAKE2b на чистому Verum (RFC 9106, Рівень 5) |

## Пов’язані модулі {#related-modules}

- [`core.mac.hmac`](/uk/docs/stdlib/mac) — базовий PRF для HKDF і PBKDF2.
- [`core.hash.crypto`](/uk/docs/stdlib/hash) — базові геші SHA-2.
- [`core.security.password_hash`](/uk/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format) — протокол `PasswordHasher` та обгортки модульного формату PHC.
- [`core.net.tls`](/uk/docs/stdlib/net/tls/) — використовує HKDF для розкладу ключів TLS 1.3.

## Джерела {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [RFC 9106 — Argon2 Memory-Hard Function](https://www.rfc-editor.org/rfc/rfc9106.html)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — Derivation of Keying Material
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver) — настанови щодо ітерацій верифікатора паролів
- Krawczyk, «Cryptographic Extraction and Key Derivation» (2010) — доведення безпеки HKDF.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — `HKDF-Expand-Label` у TLS 1.3.
