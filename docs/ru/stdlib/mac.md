---
sidebar_position: 7
title: mac — HMAC + Poly1305
description: "Коды аутентификации сообщений с ключом — HMAC-SHA-{256, 384, 512, 1} и одноразовый аутентификатор Poly1305."
status: partial
status_detail: "Реализации HMAC и Poly1305 на чистом Verum. Наборы соответствия в интерпретаторе в core-tests/mac/hmac и core-tests/mac/poly1305 проверяют RFC 4231 (SHA-256/384/512), RFC 2202 (SHA-1), RFC 8439 §2.5.2 (Poly1305), потоковое разбиение на фрагменты, предварительное хеширование длинных ключей и позитивные/негативные проверки за постоянное время; паритет с нативным AOT требует отдельной валидации."
locale: "ru"
canonicalId: "stdlib/mac"
canonicalSha256: "c676fab582f2468c"
slug: "/ru/docs/stdlib/mac"
---

# `core.mac` — коды аутентификации сообщений (с ключом) {#core-mac-message-authentication-codes-keyed}

**Кольцо 1.5 (`byte-primitive`) — коды аутентификации сообщений с ключом на чистом Verum**

**Код аутентификации сообщений (MAC)** вычисляет тег фиксированного размера
по секретному разделяемому ключу и сообщению, доказывая как **подлинность**
(создано обладателем ключа), так и **целостность** (не изменено при передаче).

| Примитив | Секрет? | Публичный верификатор? | Типичное применение |
|---|---|---|---|
| Хеш (`core.hash.crypto`) | Нет | Любой | Идентичность содержимого, обязательства |
| MAC (`core.mac`) | Разделяемый ключ | Только обладатели ключа | Cookies, API-токены, HKDF/PBKDF2, теги AEAD |
| Подпись (`core.security.ecc`, `core.security.sig`) | Закрытый ключ подписи | Любой с открытым ключом | Сертификаты, подпись релизов, JWT RS/EdDSA |

В `core.mac` поставляются два семейства MAC:

- **[HMAC](#hmac)** (`core.mac.hmac`) — универсальный хеш с ключом поверх
  SHA-256, SHA-384, SHA-512 и унаследованного SHA-1. Работает с ключом
  любой длины и допускает многократное использование для разных сообщений.
  По умолчанию выбирайте **HMAC-SHA-256**.
- **[Poly1305](#poly1305)** (`core.mac.poly1305`) — быстрый 16-байтовый
  **одноразовый** аутентификатор, используемый внутри `ChaCha20Poly1305`.
  Один ключ Poly1305 никогда не должен аутентифицировать более одного сообщения.

## Выбор примитива MAC {#choosing-a-mac-primitive}

| Задача | API | Размер тега | Дисциплина работы с ключом |
|---|---|---|---|
| Аутентификация сообщений общего назначения (cookies, вебхуки, API-токены, HKDF) | `hmac_sha256` / `verify_hmac_sha256` (`HmacSha256`) | `32` байта | Многоразовый разделяемый ключ любой длины (выбор по умолчанию) |
| Высокочастотная подпись и проверка под одним долгоживущим ключом | `PreparedHmacSha256` | `32` байта | Один раз предварительно поглощает внутренний и внешний блоки заполнения; обращайтесь со значением как с секретным материалом |
| MAC с широким выходом или совместимость с TLS 1.3 / JWT HS384 и HS512 | `hmac_sha384` / `hmac_sha512` (`HmacSha384` / `HmacSha512`) | `48` / `64` байта | Многоразовый разделяемый ключ; размер блока SHA-512 — `128` байт |
| Совместимость с унаследованными протоколами (RFC 4226 HOTP / RFC 6238 TOTP) | `hmac_sha1` / `verify_hmac_sha1` (`HmacSha1`) | `20` байт | Только для совместимости с унаследованными протоколами; для новых протоколов используйте `hmac_sha256` |
| Пользовательский AEAD или гарантированно одноразовый аутентификатор | `Poly1305` / `poly1305_mac` / `poly1305_verify` | `16` байт | **Строго одноразовый** 32-байтовый ключ — повторное использование ключа нарушает подлинность |
| Конфиденциальность и целостность вместе (аутентифицированное шифрование) | [`core.security.aead`](/ru/docs/stdlib/security/aead) (`ChaCha20Poly1305`, `AesGcm`) | `16` байт | Автоматически управляет выведением одноразового числа (nonce) и тега на каждое сообщение |

---

## HMAC {#hmac}

`core.mac.hmac` реализует [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)
на чистом Verum:

```
HMAC(key, message) = H( (key' XOR 0x5C...) || H( (key' XOR 0x36...) || message ) )
```

Конструкция с двойным хешированием устойчива к атакам удлинением
сообщения (length-extension), которые ломают наивные схемы `H(key || message)`
на хешах Меркла–Дамгора.

### Поверхность API {#api-surface}

```verum
mount core.mac.hmac.{
    HmacSha256, PreparedHmacSha256, hmac_sha256, verify_hmac_sha256,
    HmacSha384, hmac_sha384, verify_hmac_sha384,
    HmacSha512, hmac_sha512, verify_hmac_sha512,
    HmacSha1, hmac_sha1, verify_hmac_sha1,
};
```

| Тип / Функция | Размер выхода | Методы / Сигнатура | Типичное применение |
|---|---|---|---|
| `HmacSha256` / `hmac_sha256` / `verify_hmac_sha256` | `[Byte; 32]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 32]) -> Bool` / `hmac_sha256(key, data)` / `verify_hmac_sha256(key, data, expected)` | MAC по умолчанию, TLS 1.3 SHA-256, JWT HS256, HKDF/PBKDF2 |
| `PreparedHmacSha256` | `[Byte; 32]` | `new(key: &[Byte])`, `mac(&self, data: &[Byte]) -> [Byte; 32]`, `verify(&self, data: &[Byte], expected: &[Byte; 32]) -> Bool` | Предварительно поглощённые внутреннее и внешнее заполнения (pads) для многократного вычисления MAC и проверки за постоянное время под одним ключом |
| `HmacSha384` / `hmac_sha384` / `verify_hmac_sha384` | `[Byte; 48]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 48]) -> Bool` / `hmac_sha384(key, data)` / `verify_hmac_sha384(key, data, expected)` | TLS 1.3 AES-256-GCM-SHA384, JWT HS384 |
| `HmacSha512` / `hmac_sha512` / `verify_hmac_sha512` | `[Byte; 64]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 64]) -> Bool` / `hmac_sha512(key, data)` / `verify_hmac_sha512(key, data, expected)` | JWT HS512, выведение ключей с широким выходом |
| `HmacSha1` / `hmac_sha1` / `verify_hmac_sha1` | `[Byte; 20]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 20]) -> Bool` / `hmac_sha1(key, data)` / `verify_hmac_sha1(key, data, expected)` | Совместимость с унаследованными протоколами (RFC 4226 HOTP, RFC 6238 TOTP) |

Все методы `.verify(...)` и свободные функции `verify_hmac_*` делегируют напрямую в [`core.subtle.constant_time.constant_time_eq`](/ru/docs/stdlib/subtle), чтобы вызывающий код никогда не допускал сравнений `==` с ранним выходом.

### Повторное использование ключа с `PreparedHmacSha256` {#key-reuse-with-preparedhmacsha256}

Когда один и тот же ключ используется для множества сообщений,
`PreparedHmacSha256.new(key)` один раз поглощает внутреннее и внешнее
ключевые заполнения и ответвляет эти состояния при каждом вызове `mac(data)`,
избегая повторного дополнения ключа и сжатия начального блока. Относитесь к
значению `PreparedHmacSha256` как к секретному ключевому материалу.
Нативное выполнение AOT для криптовызовов, возвращающих массивы, требует
отдельной проверки согласно [ограничениям хранения результатов вызовов с массивами в нативном коде](/ru/docs/architecture/codegen#storage-of-array-call-results).

### Быстрый старт — подпись и проверка cookie {#quick-start}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn sign_cookie(cookie_key: &[Byte; 32], payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(cookie_key, payload);
    (payload.to_list(), tag)
}

fn verify_cookie(cookie_key: &[Byte; 32], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(cookie_key, payload);
    // Всегда используйте constant_time_eq, никогда не `==`.
    constant_time_eq(&expected, tag)
}

fn main() {
    // В промышленной эксплуатации загружайте 32-байтовый ключ из менеджера секретов.
    let cookie_key: [Byte; 32] = [0x42_u8; 32];
    let payload: [Byte; 11] = [115, 101, 115, 115, 105, 111, 110, 61, 52, 50, 59];
    let (_, tag) = sign_cookie(&cookie_key, &payload);
    assert(verify_cookie(&cookie_key, &payload, &tag));
}
```

### Потоковый режим — для больших сообщений {#streaming-large-messages}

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

### `HmacSha1` и совместимость с унаследованными протоколами {#hmacsha1-and-legacy-interop}

Хотя стойкость SHA-1 к коллизиям в цифровых подписях взломана, в RFC 6151
отмечается, что ключевая конструкция HMAC не разрушается аналогичным образом.
`HmacSha1` и `hmac_sha1` существуют для протоколов, которые предписывают
HMAC-SHA-1 (в частности, значения по умолчанию для RFC 4226 HOTP и
RFC 6238 TOTP). Для всех новых протоколов предпочитайте `hmac_sha256`.

### Эталонные тестовые векторы (RFC 4231 / RFC 2202) {#reference-test-vectors-rfc-4231-rfc-2202}

Для `key = 0x0b`, повторённого 20 раз, и `data = b"Hi There"`:

| Алгоритм | Ожидаемый тег (hex) |
|---|---|
| HMAC-SHA-1 | `b617318655057264e28bc0b6fb378c8ef146be00` |
| HMAC-SHA-256 | `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7` |
| HMAC-SHA-384 | `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6` |
| HMAC-SHA-512 | `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854` |

### Вопросы безопасности {#security-considerations}

- **Проверка за постоянное время обязательна.** Сравнивайте теги с помощью
  [`core.subtle.constant_time.constant_time_eq`](/ru/docs/stdlib/subtle),
  а не через `==`.
- **Размер ключа.** RFC 2104 рекомендует использовать ключи не короче длины
  выхода хеша `L`. Ключи длиннее размера блока (`64` Б для SHA-1/SHA-256,
  `128` Б для SHA-384/SHA-512) предварительно хешируются до `L` байт.
- **Сначала проверяйте, затем разбирайте.** Аутентифицируйте сетевые кадры
  до запуска сложных парсеров тела сообщения.
- **Разделяйте ключи по доменам.** Выводите отдельные ключи HMAC для
  каждого протокола через HKDF, а не переиспользуйте один ключ между контекстами.

---

## Poly1305 {#poly1305}

`core.mac.poly1305` реализует [RFC 8439 §2.5](https://datatracker.ietf.org/doc/html/rfc8439#section-2.5) —
**одноразовый** аутентификатор Вегмана–Картера над полем GF(2^130 − 5),
формирующий 16-байтовый тег из 32-байтового ключа.

:::caution{title="Инвариант одноразового ключа — никогда не используйте ключ Poly1305 повторно"}
Аутентификация двух различных сообщений одним и тем же 32-байтовым ключом
Poly1305 раскрывает секретный параметр `r` и позволяет произвольно
подделывать теги. Прикладной код почти всегда должен использовать
[`core.security.aead.chacha20_poly1305`](/ru/docs/stdlib/security/aead#chacha20-poly1305),
который выводит свежий одноразовый ключ из `ChaCha20(key, counter = 0, nonce)`
для каждого сообщения. Используйте `Poly1305` напрямую только при создании
собственного AEAD или протокола, гарантирующего однократное использование ключа.
:::

### Поверхность API {#api-surface-1}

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

// Потоковый режим
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
    public fn verify(self, expected: &Poly1305Tag) -> Bool;
}

// Однократный вызов
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
public fn poly1305_verify(key: &Poly1305Key, data: &[Byte], expected: &Poly1305Tag) -> Bool;
```

### Быстрый пример {#quick-example}

```verum
mount core.mac.poly1305.{Poly1305Key, Poly1305Tag, poly1305_mac};

fn authenticate_once(one_time_key: &Poly1305Key, message: &[Byte]) -> Poly1305Tag {
    poly1305_mac(one_time_key, message)
}
```

### Алгоритм и примечания к реализации {#algorithm-and-implementation-notes}

1. 32-байтовый одноразовый ключ разделяется на `r = key[0..16]` (младшие 16 байт)
   и `s = key[16..32]` (старшие 16 байт).
2. `Poly1305.new` автоматически выполняет маскирование (clamping) `r` (очищая
   верхние 4 бита байтов 3, 7, 11, 15 и нижние 2 бита байтов 4, 8, 12).
3. Каждый 16-байтовый блок накапливается в пяти 26-битных разрядах `UInt32` с
   промежуточными произведениями `UInt64` и отложенным переносом по модулю
   2^130 − 5.
4. Финальное приведение использует маскирование переноса без ветвлений перед
   сложением с `s` по модулю 2^128 и сериализацией в little-endian.

`core.mac.poly1305` полностью выполняется на чистом Verum без C FFI и без
отдельных флагов аппаратного ускорения.

### Эталонный тестовый вектор (RFC 8439 §2.5.2) {#reference-test-vector-rfc-8439-2-5-2}

```
key (r || s, 32-byte one-time key):
  85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
  r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8  (bytes 0..16, clamped before use)
  s = 01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b  (bytes 16..32, one-time pad)
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

## Структура файлов {#file-layout}

| Файл | Назначение |
|---|---|
| `core/mac/mod.vr` | Зонтичный модуль, экспортирующий `hmac` и `poly1305` |
| `core/mac/hmac.vr` | `HmacSha256`, `PreparedHmacSha256`, `HmacSha384`, `HmacSha512`, `HmacSha1` и однократные функции |
| `core/mac/poly1305.vr` | `Poly1305`, `Poly1305Key`, `Poly1305Tag` и `poly1305_mac` |

## См. также {#see-also}

- [`core.hash`](/ru/docs/stdlib/hash) — базовые дайджесты SHA-2 и унаследованный SHA-1
- [`core.security.kdf`](/ru/docs/stdlib/security/kdf) — HKDF и PBKDF2, построенные на HMAC
- [`core.security.aead`](/ru/docs/stdlib/security/aead) — AEAD ChaCha20-Poly1305 (рекомендуемая обёртка для Poly1305)
- [`core.subtle`](/ru/docs/stdlib/subtle) — сравнение тегов с защитой от утечек по времени (`constant_time_eq`) и затирание памяти
- [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104), [RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231), [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)
