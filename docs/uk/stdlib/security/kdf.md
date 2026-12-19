---
sidebar_position: 4
title: "kdf — виведення ключів HKDF"
description: "HKDF (RFC 5869) поверх SHA-256 / SHA-384 / SHA-512 — стандартна функція виведення ключів для TLS 1.3, QUIC і сучасних протоколів."
locale: "uk"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "4950e43dfe010352"
slug: "/uk/docs/stdlib/security/kdf"
---

# `core.security.kdf` — виведення ключів HKDF {#core-security-kdf-hkdf-key-derivation}

:::caution{title="HKDF-SHA-256 залежить від ураженої реалізації дайджесту"}

Функції HKDF на базі SHA-256 викликають HMAC-SHA-256, який фіналізує стани
SHA-256. Вони схильні до
[помилки перетворення байтів SHA-256 в інтерпретаторі](/uk/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests).
Це обмеження залежності; успішне виведення ключів потребує власних
перевірок виконання. Наведені нижче описи API й алгоритмів не гарантують
робочу поведінку інтерпретатора чи AOT для кожного варіанта.

:::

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
    | OutputTooLong { requested: Int, limit: Int }
    | InvalidPrk { len: Int };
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
mount core.security.ecc.x25519.{X25519};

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

    hkdf_sha256(salt, &shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, &shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, &shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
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

    Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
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

```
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
`HKDF-Expand-Label` для TLS 1.3 міститься у `core.net.tls`, оскільки її
кодування специфічне для TLS. Еквівалентне виведення ключів у QUIC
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

З апаратним прискоренням (SHA-NI / AVX-512) — поділіть приблизно на 10×.

## Тестові вектори — RFC 5869 §A {#test-vectors-rfc-5869-a}

Вибіркова перевірка:

```
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

Перевірка у VCS: `vcs/specs/L1-core/security/hmac_hkdf.vr`
(форма), а також прогони на основі RFC-5869 у `L1-core/security/run/`.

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

## Структура файлів {#file-layout}

| Файл | Роль |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} |

## Пов’язані модулі {#related-modules}

- [`core.mac.hmac`](/uk/docs/stdlib/mac) — базовий PRF.
- [`core.hash.crypto`](/uk/docs/stdlib/hash) — хеші, якими
  ключується HMAC.
- [`core.net.tls`](/uk/docs/stdlib/net/tls/) — використовує HKDF для
  розкладу ключів TLS 1.3.

## `pbkdf2` — KDF на основі паролів (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

HKDF — це розширювач вхідного ключового матеріалу для секретів із уже
високою ентропією (наприклад, спільних секретів, отриманих через DH).
PBKDF2 — це ітераційний розширювач для **входів із низькою ентропією** — паролів.

```verum
mount core.security.kdf.pbkdf2.{
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

let derived = pbkdf2_hmac_sha256(
    password_bytes, salt_bytes,
    600_000_u32,    // базова рекомендація NIST SP 800-63B 2024
    32,             // вихідні байти
)?;
```

Довжину виходу обмежено 1 MiB. Вхід із нульовою кількістю ітерацій відхиляється.
Три ширини PRF відповідають наявній родині HMAC — обирайте ту ширину, що
відповідає довжині вашого подальшого ключа.

Для високорівневого **протоколу хешування паролів** із модульним форматом
рядків PHC, нижньою межею кількості ітерацій та перевіркою за сталий час —
див. [`password_hash`](/uk/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format).

## Джерела {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — Derivation of Keying Material
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver)
  — настанови щодо ітерацій верифікатора паролів (редакція 2024 року рекомендує ≥ 600 тис. для SHA-256).
- Krawczyk, «Cryptographic Extraction and Key Derivation» (2010) — доведення безпеки HKDF.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — `HKDF-Expand-Label` у TLS 1.3.
