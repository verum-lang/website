---
sidebar_position: 7
title: "mac — HMAC + Poly1305"
description: "Коди автентифікації повідомлень із ключем — HMAC-SHA-{256, 384, 512, 1} та одноразовий автентифікатор Poly1305."
status: partial
status_detail: "Реалізації HMAC і Poly1305 чистою мовою Verum. Набори тестів відповідності в інтерпретаторі в core-tests/mac/hmac і core-tests/mac/poly1305 перевіряють RFC 4231 (SHA-256/384/512), RFC 2202 (SHA-1), RFC 8439 §2.5.2 (Poly1305), еквівалентність потокового оброблення частинами, попереднє гешування довгих ключів та позитивні/негативні перевірки verify за сталого часу; нативна відповідність AOT потребує окремої валідації."
locale: "uk"
canonicalId: "stdlib/mac"
canonicalSha256: "c676fab582f2468c"
slug: "/uk/docs/stdlib/mac"
---

# `core.mac` — коди автентифікації повідомлень (із ключем) {#core-mac-message-authentication-codes-keyed}

**Кільце 1.5 (`byte-primitive`) — коди автентифікації повідомлень із ключем чистою мовою Verum**

**Код автентифікації повідомлення (Message Authentication Code, MAC)** обчислює
тег фіксованого розміру із секретного спільного ключа та повідомлення, доводячи як
**автентичність** (створено власником ключа), так і **цілісність** (не змінено під час передавання).

| Примітив | Секрет? | Публічний верифікатор? | Типове застосування |
|---|---|---|---|
| Геш (`core.hash.crypto`) | Немає | Будь-хто | Ідентичність вмісту, зобов'язання |
| MAC (`core.mac`) | Спільний ключ | Лише власники ключа | Cookie, API-токени, HKDF/PBKDF2, теги AEAD |
| Підпис (`core.security.ecc`, `core.security.sig`) | Приватний ключ підпису | Будь-хто з публічним ключем | Сертифікати, підпис релізів, JWT RS/EdDSA |

У `core.mac` постачаються дві родини MAC:

- **[HMAC](#hmac)** (`core.mac.hmac`) — універсальний ключовий геш поверх
  SHA-256, SHA-384, SHA-512 та застарілого SHA-1. Працює з ключами будь-якої
  довжини й придатний для багаторазового використання між повідомленнями. Типово обирайте **HMAC-SHA-256**.
- **[Poly1305](#poly1305)** (`core.mac.poly1305`) — швидкий 16-байтовий
  **одноразовий** автентифікатор, що використовується всередині `ChaCha20Poly1305`.
  Ключ Poly1305 ніколи не можна використовувати для автентифікації більш як одного повідомлення.

## Вибір примітива MAC {#choosing-a-mac-primitive}

| Потреба | API | Розмір тегу | Дисципліна роботи з ключем |
|---|---|---|---|
| Автентифікація повідомлень загального призначення (cookie, вебхуки, API-токени, HKDF) | `hmac_sha256` / `verify_hmac_sha256` (`HmacSha256`) | `32` байти | Багаторазовий спільний ключ будь-якої довжини (типовий вибір) |
| Високочастотне підписування й перевірка під одним довготривалим ключем | `PreparedHmacSha256` | `32` байти | Один раз попередньо поглинає внутрішній і зовнішній блоки доповнення; ставтеся до значення як до секретного матеріалу |
| MAC із широким виходом або сумісність із TLS 1.3 / JWT HS384 та HS512 | `hmac_sha384` / `hmac_sha512` (`HmacSha384` / `HmacSha512`) | `48` / `64` байти | Багаторазовий спільний ключ; розмір блока SHA-512 становить `128` байтів |
| Сумісність зі старими протоколами (RFC 4226 HOTP / RFC 6238 TOTP) | `hmac_sha1` / `verify_hmac_sha1` (`HmacSha1`) | `20` байтів | Лише для сумісності зі старими протоколами; для нових протоколів надавайте перевагу `hmac_sha256` |
| Користувацький AEAD або гарантовано одноразовий автентифікатор | `Poly1305` / `poly1305_mac` / `poly1305_verify` | `16` байтів | **Суворо одноразовий** 32-байтовий ключ — повторне використання ключа порушує автентичність |
| Конфіденційність і цілісність разом (автентифіковане шифрування) | [`core.security.aead`](/uk/docs/stdlib/security/aead) (`ChaCha20Poly1305`, `AesGcm`) | `16` байтів | Автоматично керує виведенням одноразового числа (nonce) і тегу для кожного повідомлення |

---

## HMAC {#hmac}

`core.mac.hmac` реалізує [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)
чистою мовою Verum:

```
HMAC(key, message) = H( (key' XOR 0x5C...) || H( (key' XOR 0x36...) || message ) )
```

Конструкція подвійного гешування стійка до атак подовження довжини, які ламають
наївні схеми `H(key || message)` поверх гешів Меркла–Дамгора.

### Поверхня API {#api-surface}

```verum
mount core.mac.hmac.{
    HmacSha256, PreparedHmacSha256, hmac_sha256, verify_hmac_sha256,
    HmacSha384, hmac_sha384, verify_hmac_sha384,
    HmacSha512, hmac_sha512, verify_hmac_sha512,
    HmacSha1, hmac_sha1, verify_hmac_sha1,
};
```

| Тип / Функція | Розмір виходу | Методи / Сигнатура | Типове застосування |
|---|---|---|---|
| `HmacSha256` / `hmac_sha256` / `verify_hmac_sha256` | `[Byte; 32]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 32]) -> Bool` / `hmac_sha256(key, data)` / `verify_hmac_sha256(key, data, expected)` | Типовий MAC, TLS 1.3 SHA-256, JWT HS256, HKDF/PBKDF2 |
| `PreparedHmacSha256` | `[Byte; 32]` | `new(key: &[Byte])`, `mac(&self, data: &[Byte]) -> [Byte; 32]`, `verify(&self, data: &[Byte], expected: &[Byte; 32]) -> Bool` | Попередньо поглинені внутрішнє й зовнішнє доповнення (pads) для багаторазових MAC і перевірки за сталого часу під одним ключем |
| `HmacSha384` / `hmac_sha384` / `verify_hmac_sha384` | `[Byte; 48]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 48]) -> Bool` / `hmac_sha384(key, data)` / `verify_hmac_sha384(key, data, expected)` | TLS 1.3 AES-256-GCM-SHA384, JWT HS384 |
| `HmacSha512` / `hmac_sha512` / `verify_hmac_sha512` | `[Byte; 64]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 64]) -> Bool` / `hmac_sha512(key, data)` / `verify_hmac_sha512(key, data, expected)` | JWT HS512, виведення ключів із широким виходом |
| `HmacSha1` / `hmac_sha1` / `verify_hmac_sha1` | `[Byte; 20]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 20]) -> Bool` / `hmac_sha1(key, data)` / `verify_hmac_sha1(key, data, expected)` | Сумісність зі старими протоколами (RFC 4226 HOTP, RFC 6238 TOTP) |

Усі методи `.verify(...)` та автономні функції `verify_hmac_*` делегують безпосередньо до [`core.subtle.constant_time.constant_time_eq`](/uk/docs/stdlib/subtle), щоб викликачі ніколи не потрапляли в пастку порівняння `==` з раннім виходом.

### Повторне використання ключа через `PreparedHmacSha256` {#key-reuse-with-preparedhmacsha256}

Коли багато повідомлень використовують один ключ, `PreparedHmacSha256.new(key)`
поглинає ключові внутрішнє й зовнішнє доповнення один раз і розгалужує ці стани при
кожному виклику `mac(data)`, уникаючи повторного доповнення ключа та стиснення
початкового блока. Ставтеся до значення `PreparedHmacSha256` як до секретного
ключового матеріалу. Нативне виконання AOT для криптографічних викликів, що повертають
масиви, потребує окремої валідації відповідно до
[обмежень нативного зберігання масивів](/uk/docs/architecture/codegen#storage-of-array-call-results).

### Швидкий старт — підписування й перевірка cookie {#quick-start}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn sign_cookie(cookie_key: &[Byte; 32], payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(cookie_key, payload);
    (payload.to_list(), tag)
}

fn verify_cookie(cookie_key: &[Byte; 32], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(cookie_key, payload);
    // Завжди використовуйте constant_time_eq, ніколи `==`.
    constant_time_eq(&expected, tag)
}

fn main() {
    // У продакшені завантажуйте 32-байтовий ключ із вашого менеджера секретів.
    let cookie_key: [Byte; 32] = [0x42_u8; 32];
    let payload: [Byte; 11] = [115, 101, 115, 115, 105, 111, 110, 61, 52, 50, 59];
    let (_, tag) = sign_cookie(&cookie_key, &payload);
    assert(verify_cookie(&cookie_key, &payload, &tag));
}
```

### Потоковий режим — великі повідомлення {#streaming-large-messages}

```verum
mount core.mac.hmac.{HmacSha256};
mount core.io.{Read, IoError};

fn sign_large_stream<R: Read>(reader: &mut R, key: &[Byte]) -> Result<[Byte; 32], IoError> {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    Result.Ok(mac.finalize())
}
```

### `HmacSha1` і сумісність зі спадщиною {#hmacsha1-and-legacy-interop}

Хоча SHA-1 зламано щодо стійкості до колізій у цифрових підписах,
RFC 6151 зазначає, що ключова конструкція HMAC не зазнає такого ж краху.
`HmacSha1` і `hmac_sha1` існують для протоколів, які вимагають
HMAC-SHA-1 (зокрема типових профілів RFC 4226 HOTP і RFC 6238 TOTP). Для всіх
нових протоколів надавайте перевагу `hmac_sha256`.

### Еталонні тестові вектори (RFC 4231 / RFC 2202) {#reference-test-vectors-rfc-4231-rfc-2202}

Для `key = 0x0b`, повтореного 20 разів, і `data = b"Hi There"`:

| Алгоритм | Очікуваний тег (hex) |
|---|---|
| HMAC-SHA-1 | `b617318655057264e28bc0b6fb378c8ef146be00` |
| HMAC-SHA-256 | `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7` |
| HMAC-SHA-384 | `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6` |
| HMAC-SHA-512 | `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854` |

### Міркування безпеки {#security-considerations}

- **Перевірка за сталого часу є обов'язковою.** Порівнюйте теги за допомогою
  [`core.subtle.constant_time.constant_time_eq`](/uk/docs/stdlib/subtle),
  ніколи через `==`.
- **Розмір ключа.** RFC 2104 рекомендує ключі завдовжки щонайменше з вихід гешу
  `L`. Ключі, довші за розмір блока (`64` Б для SHA-1/SHA-256,
  `128` Б для SHA-384/SHA-512), попередньо гешуються до `L` байтів.
- **Перевіряйте перед розбором.** Автентифікуйте дротові кадри до запуску
  складних парсерів тіла повідомлення.
- **Розділяйте ключі за доменами.** Виводьте окремі ключі HMAC для кожного протоколу
  через HKDF, а не використовуйте один ключ у різних контекстах.

---

## Poly1305 {#poly1305}

`core.mac.poly1305` реалізує [RFC 8439 §2.5](https://datatracker.ietf.org/doc/html/rfc8439#section-2.5) —
**одноразовий** автентифікатор Вегмана–Картера в полі GF(2^130 − 5), що
формує 16-байтовий тег із 32-байтового ключа.

:::caution{title="Інваріант одноразового ключа — ніколи не використовуйте ключ Poly1305 повторно"}
Автентифікація двох різних повідомлень одним і тим самим 32-байтовим ключем
Poly1305 розкриває секретний параметр `r` і уможливлює довільне підроблення тегів.
Код застосунку майже завжди має використовувати
[`core.security.aead.chacha20_poly1305`](/uk/docs/stdlib/security/aead#chacha20-poly1305),
який для кожного повідомлення виводить свіжий одноразовий ключ із
`ChaCha20(key, counter = 0, nonce)`. Застосовуйте `Poly1305` напряму лише при побудові
власного AEAD або протоколу, що гарантує одноразовість ключа.
:::

### Поверхня API {#api-surface-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac, poly1305_verify,
    KEY_SIZE, TAG_SIZE,
};

public const KEY_SIZE: Int = 32;
public const TAG_SIZE: Int = 16;

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// Потоковий режим
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
    public fn verify(self, expected: &Poly1305Tag) -> Bool;
}

// Однокроковий виклик
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
public fn poly1305_verify(key: &Poly1305Key, data: &[Byte], expected: &Poly1305Tag) -> Bool;
```

### Швидкий приклад {#quick-example}

```verum
mount core.mac.poly1305.{Poly1305Key, Poly1305Tag, poly1305_mac};

fn authenticate_once(one_time_key: &Poly1305Key, message: &[Byte]) -> Poly1305Tag {
    poly1305_mac(one_time_key, message)
}
```

### Алгоритм і примітки до реалізації {#algorithm-and-implementation-notes}

1. Розділіть 32-байтовий одноразовий ключ на `r = key[0..16]` (молодші 16 байтів)
   і `s = key[16..32]` (старші 16 байтів).
2. `Poly1305.new` автоматично фіксує (clamping) `r` (обнуляючи старші 4 біти
   байтів 3, 7, 11, 15 і молодші 2 біти байтів 4, 8, 12).
3. Кожен 16-байтовий блок накопичується в п'яти 26-бітних сегментах (limbs) `UInt32`
   із проміжними добутками `UInt64` та лінивим поширенням переносу за модулем 2^130 − 5.
4. Фінальне зведення використовує маскування переносу без розгалужень перед
   додаванням `s` за модулем 2^128 і серіалізацією в little-endian.

`core.mac.poly1305` виконується повністю чистою мовою Verum без C FFI та
окремих прапорців апаратного прискорення.

### Еталонний тестовий вектор (RFC 8439 §2.5.2) {#reference-test-vector-rfc-8439-2-5-2}

```
key (r || s, 32-byte one-time key):
  85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
  r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8  (bytes 0..16, clamped before use)
  s = 01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b  (bytes 16..32, one-time pad)
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

## Структура файлів {#file-layout}

| Файл | Роль |
|---|---|
| `core/mac/mod.vr` | Парасольковий модуль, що експортує `hmac` і `poly1305` |
| `core/mac/hmac.vr` | `HmacSha256`, `PreparedHmacSha256`, `HmacSha384`, `HmacSha512`, `HmacSha1` та однокрокові функції |
| `core/mac/poly1305.vr` | `Poly1305`, `Poly1305Key`, `Poly1305Tag` і `poly1305_mac` |

## Див. також {#see-also}

- [`core.hash`](/uk/docs/stdlib/hash) — базові дайджести SHA-2 та застарілий SHA-1
- [`core.security.kdf`](/uk/docs/stdlib/security/kdf) — HKDF і PBKDF2, побудовані на HMAC
- [`core.security.aead`](/uk/docs/stdlib/security/aead) — AEAD ChaCha20-Poly1305 (рекомендована обгортка для Poly1305)
- [`core.subtle`](/uk/docs/stdlib/subtle) — порівняння тегів за сталого часу (`constant_time_eq`) і занулення
- [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104), [RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231), [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)
