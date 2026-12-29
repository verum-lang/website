---
sidebar_position: 4
title: "kdf — HKDF, PBKDF2 и Argon2id"
description: "Функции выведения ключей — HKDF (RFC 5869), PBKDF2-HMAC (RFC 8018) и ресурсоёмкий по памяти Argon2id (RFC 9106)."
status: partial
status_detail: "HKDF и PBKDF2 находятся на уровне Ring 1.5 (байтовые примитивы) и проходят в интерпретаторе (core-tests/security/kdf/{hkdf, pbkdf2}); Argon2id находится на уровне Ring 5 (доменный уровень), а core-tests/security/kdf/argon2 остаётся непроверенным в реестре соответствия."
locale: "ru"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "cb495c5d8efa7ffa"
slug: "/ru/docs/stdlib/security/kdf"
---

# `core.security.kdf` — функции выведения ключей {#core-security-kdf-key-derivation-functions}

**Ring 1.5 (`hkdf`, `pbkdf2`) / Ring 5 (`argon2`) — функции выведения ключей и растягивания паролей на чистом Verum**

| Подмодуль | Стандарт | Ring | Энтропия входа | Типичное применение |
|---|---|---|---|---|
| `core.security.kdf.hkdf` | RFC 5869 | Ring 1.5 | Высокоэнтропийный IKM (ECDH, CSPRNG, HSM) | Расписания ключей TLS 1.3 / QUIC, подключи с разделением доменов |
| `core.security.kdf.pbkdf2` | RFC 8018 §5.2 | Ring 1.5 | Низкоэнтропийные пароли | Растягивание паролей FIPS 140, SCRAM-SHA-256, унаследованные KDF |
| `core.security.kdf.argon2` | RFC 9106 (v0x13) | Ring 5 | Низкоэнтропийные пароли | Современное ресурсоёмкое по памяти хеширование паролей и выведение ключей |

## Быстрый старт {#quick-start}

Выведите независимые 32-байтовые ключи с разделением доменов из общего исходного ключевого материала с помощью `hkdf_sha256`:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};

fn main() {
    let salt: &[Byte] = b"verum-kdf-salt";
    let ikm: &[Byte] = b"high-entropy-input-keying-material";
    let info: &[Byte] = b"verum-session-key-v1";

    let mut derived: List<Byte> = [];
    hkdf_sha256(salt, ikm, info, 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);

    // Независимый контекст разделения доменов даёт отдельный ключ
    let mut other: List<Byte> = [];
    hkdf_sha256(salt, ikm, b"verum-mac-key-v1", 32, &mut other).unwrap();
    assert(derived != other);
    print(f"hkdf derived {derived.len()} bytes\n");
}
```

## Что такое KDF и зачем он нужен? {#what-is-a-kdf-and-why-do-we-need-one}

**Функция выведения ключей** (Key Derivation Function, KDF) превращает один секрет во множество
секретов. У вас есть «корневой» секрет — возможно, результат обмена
Диффи–Хеллмана, мастер-пароль или секрет, загруженный из
HSM — и вам нужно получить из него:

- ключ шифрования AEAD,
- отдельный ключ MAC,
- вектор инициализации (IV / nonce),
- подключи для конкретных задач приложения (по одному на сессию, на арендатора, …),

и все они должны быть криптографически независимы. Нельзя просто разрезать корневой
секрет на части: что если он длиной 128 бит, а вам нужны три 256-битных ключа? Что
если требуется криптографическая независимость между подключами, чтобы
утечка одного не скомпрометировала остальные?

KDF решает именно эту задачу. Передайте ей:

1. некоторый **исходный ключевой материал** (input keying material, IKM) — ваш корневой секрет,
2. необязательную **соль** (salt) — несекретную строку для диверсификации,
3. контекстную строку **info** для каждого вывода — тег разделения доменов,
4. **требуемую длину вывода**.

Она возвращает криптографически стойкие, выглядящие независимыми выходные
байты. Разные значения `info` дают независимые ключи из одного и того же
IKM; при современной криптографии невозможно восстановить IKM
по выводу или предсказать один вывод по другому.

## HKDF — стандартное решение {#hkdf-the-standard-answer}

Существует несколько KDF (PBKDF2, Argon2, scrypt, KDF1,
KDF2, X9.63). Для большинства современных протоколов правильный выбор —
**HKDF**, определённая в [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869):

- Стандартизирована.
- Построена на базе HMAC, поэтому её стойкость сводится к стойкости
  лежащей в основе хеш-функции.
- Поддерживает произвольную длину вывода.
- Используется в расписании ключей TLS 1.3, распределении ключей QUIC, протоколе Signal, современном
  выведении токенов OAuth, WireGuard, фреймворке Noise, …

**PBKDF2 / Argon2 / scrypt — совсем другие инструменты**: это
*парольные* KDF, намеренно спроектированные медленными. Используйте их для паролей,
а не для выведения сессионных ключей. HKDF предназначена для случаев, когда у вас уже есть
высокоэнтропийный IKM (общий секрет DH, случайные байты).

## Двухэтапная схема: Extract и Expand {#two-stage-extract-then-expand}

HKDF работает в два этапа:

```
           ┌─────────────┐        ┌──────────────┐
  IKM  ───▶│   EXTRACT   ├──PRK──▶│    EXPAND    ├───▶ output bytes
  salt ───▶│  HMAC-based │        │  HMAC-based  │
           └─────────────┘        └──────────────┘
                                          ▲
                                    info  │
                                  length  │
```

**Extract** сжимает потенциально слабый вход (IKM + salt) в
равномерно распределённый *псевдослучайный ключ* (PRK) фиксированного размера.

**Expand** берёт PRK и контекст (`info`) и формирует
запрошенное число выходных байтов через цепочку HMAC.

Их можно объединить в одном вызове (`hkdf_sha256(salt, ikm, info, len, out)`)
или вызывать раздельно, если нужно переиспользовать PRK для нескольких
разных контекстов `info`.

## API {#api}

```verum
mount core.security.kdf.hkdf.{
    HkdfError,
    // Вариант SHA-256
    hkdf_extract_sha256, hkdf_expand_sha256, hkdf_sha256,
    MAX_EXPAND_OUTPUT_256,
    // Вариант SHA-384
    hkdf_extract_sha384, hkdf_expand_sha384, hkdf_sha384,
    MAX_EXPAND_OUTPUT_384,
    // Вариант SHA-512
    hkdf_extract_sha512, hkdf_expand_sha512, hkdf_sha512,
    MAX_EXPAND_OUTPUT_512,
};
```

### Extract — возвращает PRK фиксированного размера {#extract-returns-prk-of-fixed-size}

```verum
public fn hkdf_extract_sha256(salt: &[Byte], ikm: &[Byte]) -> [Byte; 32];
public fn hkdf_extract_sha384(salt: &[Byte], ikm: &[Byte]) -> [Byte; 48];
public fn hkdf_extract_sha512(salt: &[Byte], ikm: &[Byte]) -> [Byte; 64];
```

- `salt = &[]` согласно RFC 5869 §2.2 трактуется как заполненная нулями строка
  длиной, равной выходу хеша (32/48/64 байта 0x00). Это безопасно, но
  HKDF без соли немного слабее, чем с солью; всегда передавайте соль,
  если она у вас есть.

### Expand — любая длина вывода до 255 × HashLen {#expand-any-output-length-up-to-255-hashlen}

```verum
public fn hkdf_expand_sha256(
    prk: &[Byte],     // должен быть ≥ 32 байт (HashLen)
    info: &[Byte],    // контекст разделения доменов (может быть пустым)
    length: Int,      // ≤ 255 * 32 = 8160
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_expand_sha384 — prk ≥ 48, length ≤ 255 * 48 = 12240
// hkdf_expand_sha512 — prk ≥ 64, length ≤ 255 * 64 = 16320
```

### Объединённый вызов — Extract + Expand в одном вызове {#combined-extract-expand-in-one-call}

```verum
public fn hkdf_sha256(
    salt: &[Byte], ikm: &[Byte],
    info: &[Byte], length: Int,
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_sha384 / hkdf_sha512 — идентичная форма, другая хеш-функция
```

### Ошибки {#errors}

```verum
public type HkdfError is
    | OutputTooLong { public requested: Int, public limit: Int }
    | InvalidPrk { public len: Int };
```

- `OutputTooLong` — запрошено больше 255 × HashLen байт.
  Решение: используйте более широкий хеш (SHA-512: 16320 Б) или два PRK с
  разными значениями `info`.
- `InvalidPrk` — переданный в `expand` PRK короче
  HashLen. Возникает только при обходе этапа `extract`.

### Константы {#constants}

```verum
MAX_EXPAND_OUTPUT_256  // 255 * 32 = 8160
MAX_EXPAND_OUTPUT_384  // 255 * 48 = 12240
MAX_EXPAND_OUTPUT_512  // 255 * 64 = 16320
```

## Быстрый старт — выведение сессионных ключей из общего секрета {#quick-start-deriving-session-keys-from-a-shared-secret}

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};
mount core.security.ecc.x25519.{X25519, X25519SecretKey, X25519PublicKey};

fn establish_session(my_sk: &X25519SecretKey, peer_pk: &X25519PublicKey)
    -> Result<SessionKeys, Error>
{
    // Шаг 1. Диффи–Хеллман даёт нам 32-байтовый общий секрет (IKM).
    let shared = X25519.diffie_hellman(my_sk, peer_pk)?;

    // Шаг 2. Используем HKDF для выведения отдельных ключей для шифрования +
    //        аутентификации + соли nonce, каждый со своей
    //        строкой `info` для разделения доменов.
    let mut aead_key: List<Byte> = List.with_capacity(32);
    let mut mac_key:  List<Byte> = List.with_capacity(32);
    let mut nonce_iv: List<Byte> = List.with_capacity(12);

    // Соль: любые несекретные данные — ID сессии, транскрипт рукопожатия,
    // идентификатор протокола. Здесь используем константную метку.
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

Три строки `info` (`"aead key"`, `"mac key"`, `"nonce iv"`)
обеспечивают **разделение доменов** — несмотря на то что все три ключа выводятся
из одного общего секрета, цепочка HMAC в `expand` гарантирует их
криптографическую независимость.

## Extract + повторное использование PRK для нескольких Expand {#extract-reuse-prk-for-several-expands}

Когда нужно получить несколько ключей из одного IKM без повторного вызова
`extract`:

```verum
fn derive_suite_of_keys(master: &[Byte]) -> Result<SessionKeys, HkdfError> {
    // Выполняем Extract один раз.
    let prk = hkdf_extract_sha256(b"session-salt", master);

    // Выполняем Expand многократно с разными info.
    let mut k1: List<Byte> = List.with_capacity(32);
    let mut k2: List<Byte> = List.with_capacity(32);
    let mut k3: List<Byte> = List.with_capacity(16);
    hkdf_expand_sha256(&prk, b"enc", 32, &mut k1)?;
    hkdf_expand_sha256(&prk, b"mac", 32, &mut k2)?;
    hkdf_expand_sha256(&prk, b"iv",  16, &mut k3)?;

    Result.Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
}
```

Именно по этому шаблону TLS 1.3 выводит всё своё расписание ключей из
единого PRK, полученного в ходе рукопожатия.

## Алгоритм — для специалистов {#algorithm-for-professionals}

### Extract (RFC 5869 §2.2) {#extract-rfc-5869-2-2}

```
PRK = HMAC-Hash(salt, IKM)
```

Если `salt` пуста, в качестве соли используется `HashLen` нулевых байтов. Выход
имеет длину `HashLen` байт.

### Expand (RFC 5869 §2.3) {#expand-rfc-5869-2-3}

```
N = ceil(L / HashLen)
T(0) = пустая строка
T(i) = HMAC-Hash(PRK, T(i-1) || info || i)   # i — один байт
OKM  = T(1) || T(2) || ... || T(N), усечённый до L байт
```

`i` — однобайтовый счётчик, начинающийся с 1; ограничение `N ≤ 255` задаёт предел
вывода в `255 × HashLen` байт.

Свойство цепочки (`T(i)` зависит от `T(i-1)`) обеспечивает стойкость HKDF
к классу атак, ослабляющих выведение при параллельном вычислении.

### Почему бы не использовать просто HMAC(PRK, info)? {#why-not-just-hmac-prk-info}

Потому что это даёт фиксированный 32-байтовый вывод, а не произвольную длину.
HKDF-Expand оборачивает HMAC в конструкцию режима счётчика, позволяя
запрашивать любую длину до `255 × HashLen`.

### Зачем цепочка T(i) вместо HMAC(PRK, info || i)? {#why-chained-t-i-instead-of-hmac-prk-info-i}

Цепочка предотвращает класс атак, при которых злоумышленник получает
ранний блок вывода и пытается предсказать по нему последующий вывод. Благодаря
цепочке вычисление `T(3)` требует предварительного вычисления `T(1)` и `T(2)`;
короткого пути нет.

## Какой вариант выбрать? {#which-variant-should-i-use}

| Протокол, который вы реализуете | Используйте |
|---|---|
| TLS 1.3 `TLS_AES_128_GCM_SHA256` | HKDF-SHA-256 |
| TLS 1.3 `TLS_AES_256_GCM_SHA384` | HKDF-SHA-384 |
| TLS 1.3 `TLS_CHACHA20_POLY1305_SHA256` | HKDF-SHA-256 |
| QUIC (наследуется от согласованного шифра TLS 1.3) | тот, который выбрал TLS |
| Фреймворк Noise | HKDF-SHA-256 (по умолчанию) или -SHA-512 (повышенная стойкость) |
| Протокол Signal | HKDF-SHA-256 |
| Собственный протокол, целевая стойкость 128 бит | HKDF-SHA-256 |
| Собственный протокол, целевая стойкость 256 бит или готовность к PQ | HKDF-SHA-512 |

Для новой разработки **почти всегда подходит HKDF-SHA-256**.
HKDF-SHA-512 удваивает максимальный бюджет вывода и обеспечивает больший
запас стойкости против будущих атак, но обходится примерно в 2 раза дороже по
пропускной способности.

## TLS 1.3 HKDF-Expand-Label {#tls-1-3-hkdf-expand-label}

TLS 1.3 определяет надстройку над HKDF-Expand со специальным
кодированием `info`:

```text
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)

struct {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " + Label;
    opaque context<0..255> = Context;
} HkdfLabel;
```

Эта структура `HkdfLabel` передаётся в качестве параметра `info`. Префикс
`"tls13 "` даёт TLS 1.3 собственное разделение доменов с
другими протоколами, использующими тот же HKDF.

Стандартная библиотека Verum предоставляет HKDF на уровне примитивов; обёртка
`HKDF-Expand-Label` (`hkdf_expand_label`) для TLS 1.3 находится в
`core.net.tls13.keyschedule.hkdf_label`, поскольку её кодирование специфично
для TLS. Эквивалентное выведение ключей в QUIC (RFC 9001) использует
`HKDF-Expand-Label` из TLS 1.3 дословно.

## Производительность {#performance}

Стоимость HKDF-Expand определяется вызовами HMAC в его цепочке:
один вызов HMAC на каждые `HashLen` байт вывода. При использовании эталонного HMAC
на чистом Verum:

| Размер вывода | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 Б | ~10 мкс | ~13 мкс | ~13 мкс |
| 256 Б | ~80 мкс | ~100 мкс | ~100 мкс |
| 4 КиБ | ~1.3 мс | ~1.6 мс | ~1.6 мс |

## Тестовые векторы — RFC 5869 §A {#test-vectors-rfc-5869-a}

Выборочная проверка:

```text
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

## Соображения безопасности {#security-considerations}

- **Повторное использование соли допустимо** — в отличие от nonce, соли HKDF могут (и
  обычно должны) быть стабильными в рамках развёртывания. Распространённый шаблон —
  идентификатор протокола вроде `"tls13 key"` или
  `"my-app-v1 session"`.

- **Повторное использование PRK между доменами допустимо при разных `info`.** HKDF
  специально спроектирована так, чтобы извлечь ключ один раз и расширять его многократно.

- **IKM должен иметь энтропию ≥ `HashLen` × 8 бит**, чтобы получить полную
  стойкость базовой хеш-функции.

- **Усечение вывода безопасно** — в отличие от тега MAC, вывод HKDF можно
  использовать любой длины вплоть до максимума без ущерба для безопасности
  (байты вывода криптографически независимы).

- **HKDF — это НЕ хеш паролей.** Если вашим IKM является пароль пользователя
  (низкая энтропия, 10–30 бит), используйте PBKDF2 / Argon2 / scrypt.
  HKDF предполагает, что IKM уже обладает высокой энтропией.

## Частые ошибки {#common-mistakes}

1. **Использование пустого `info` везде.** Разные сценарии применения ключей,
   выведенных из одного и того же IKM, ДОЛЖНЫ иметь разные значения `info`.
   Иначе вы выводите один и тот же ключ для разных целей,
   что нарушает разделение доменов.

2. **Использование HKDF для хеширования паролей.** HKDF не предназначена быть
   медленной. Хеширование паролей требует ресурсоёмкой по памяти функции с настраиваемой стоимостью
   (Argon2id, scrypt).

3. **Запрос более 255 × HashLen байт.** Это жёсткое
   ограничение конструкции — однобайтовый счётчик в Expand. Если
   нужно больше, используйте SHA-512 (максимум 16 КиБ) или выполните Extract дважды с
   разными солями.

4. **Передача PRK в качестве IKM во второй Extract.** HKDF спроектирована
   не так. Вместо этого выполняйте Extract один раз, а Expand — многократно.

## `pbkdf2` — парольный KDF (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

`core.security.kdf.pbkdf2` (Ring 1.5) реализует итерационное растягивание
ключей для низкоэнтропийных паролей и совместимости с FIPS 140 / SCRAM
для всех трёх разрядностей SHA-2 HMAC.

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

| Ограничение | Значение | Ошибка при нарушении |
|---|---|---|
| `out_len` | `1..=1_048_576` (ограничение 1 МиБ) | `Pbkdf2Error.BadOutputLength` |
| `iterations` | `1..=MAX_PBKDF2_ITERATIONS` (`10_000_000_u32`) | `Pbkdf2Error.BadIterations` |

Внутри `pbkdf2_hmac_sha256` используется `PreparedHmacSha256`, чтобы
внутреннее и внешнее дополнение (pad) HMAC для пароля вычислялось один раз
на выведение, а не на каждую итерацию.

```verum
mount core.security.kdf.pbkdf2.{pbkdf2_hmac_sha256, Pbkdf2Error};

fn derive_fips_key(password: &[Byte], salt: &[Byte]) -> Result<List<Byte>, Pbkdf2Error> {
    // NIST SP 800-63B рекомендует >= 600 000 итераций для HMAC-SHA-256
    pbkdf2_hmac_sha256(password, salt, 600_000_u32, 32)
}
```

О хранении паролей в формате PHC с обязательным нижним порогом числа
итераций (`MIN_PBKDF2_ITERATIONS = 100_000`) и проверкой за постоянное время см.
[`core.security.password_hash`](/ru/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format).

---

## `argon2` — ресурсоёмкий по памяти KDF Argon2id (RFC 9106) {#argon2-argon2id-memory-hard-kdf-rfc-9106}

`core.security.kdf.argon2` (Ring 5) реализует RFC 9106 Argon2id (версия `0x13`)
на чистом Verum поверх RFC 7693 BLAKE2b, функции `H'` переменной длины,
сжатия BlaMka `G`/`P` и гибридной индексации блоков (независимой от данных
и зависимой от данных). Модуль предоставляет:

- **`Argon2idHasher`** — хеширование паролей с минимальными порогами OWASP,
  реализующее `PasswordHasher` (также реэкспортируется из
  `core.security.password_hash`), которое формирует и проверяет стандартные
  строки PHC (`$argon2id$v=19$m=<m>,t=<t>,p=<p>$<salt_b64u>$<tag_b64u>`).
- **`derive_raw`** — прямое выведение ключей по RFC 9106 с поддержкой
  необязательных входов `secret` («перец») и `associated_data`.

### Константы и именованные профили {#constants-and-named-profiles}

| Константа / Профиль | Значение | Примечания |
|---|---|---|
| `ARGON2_VERSION` | `0x13` (19) | Зафиксированная версия RFC 9106 |
| `ARGON2_MIN_SALT_BYTES` / `ARGON2_MAX_SALT_BYTES` | `16` / `256` | Соль по умолчанию при хешировании паролей — 16 байт (`derive_raw` принимает `8..=256`) |
| `ARGON2_MIN_TAG_BYTES` / `ARGON2_MAX_TAG_BYTES` | `16` / `64` | Тег по умолчанию у хешера — 32 байта (`derive_raw` принимает `4..=64`) |
| `ARGON2_OWASP_MIN_MEMORY_KIB` / `ARGON2_MAX_MEMORY_KIB` | `12_288` (12 МиБ) / `4_194_304` (4 ГиБ) | Проверяется в `validate_params` и `Argon2idHasher` |
| `ARGON2_OWASP_MIN_TIME` / `ARGON2_MAX_TIME` | `2` / `2_147_483_647` | Проверяется в `validate_params` и `Argon2idHasher` |
| `ARGON2_MIN_PARALLELISM` / `ARGON2_MAX_PARALLELISM` | `1` / `64` | Проверяется вместе с условием `memory_kib >= 8 * parallelism` |
| `Argon2idProfile.Sensitive` | `m = 19_456` КиБ, `t = 2`, `p = 1` | Профиль OWASP по умолчанию для чувствительных данных (`Argon2idHasher.owasp_sensitive()`) |
| `Argon2idProfile.Interactive` | `m = 65_536` КиБ, `t = 3`, `p = 4` | Профиль для интерактивного входа |
| `Argon2idProfile.Paranoid` | `m = 262_144` КиБ, `t = 8`, `p = 1` | Высоконадежная офлайн-защита ключей |
| `Argon2idProfile.Custom { memory_kib, iterations, parallelism }` | Задаётся оператором | Конструируется напрямую или через `Argon2idProfile.custom(m, t, p)` |

### Поверхность API {#api-surface}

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

### Быстрые примеры — хеширование паролей PHC и прямое выведение ключей {#quick-examples-phc-password-hashing-and-raw-key-derivation}

```verum
mount core.security.kdf.argon2.{
    Argon2idHasher, Argon2idProfile, Argon2idParams, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

fn hash_and_verify_password(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // Настройки OWASP Sensitive по умолчанию: 19 МиБ, 2 итерации, 1 поток, 16-байтная соль из CSPRNG, 32-байтный тег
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

`derive_raw` проверяет границы спецификации RFC 9106 §3 (`m >= 8 * p`,
`t >= 1`, `1 <= p <= 64`, `8 <= salt.len() <= 256`, `4 <= tag_len <= 64`),
благодаря чему тестовые векторы RFC 9106 и пользовательские KDF работают
напрямую; для хранения паролей пользователей всегда предпочитайте
`Argon2idHasher`, который применяет повышенные минимальные пороги OWASP по
памяти и числу итераций как в `hash`, так и в `verify`.

## Структура файлов {#file-layout}

| Файл | Назначение |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} (RFC 5869, Ring 1.5) |
| `core/security/kdf/pbkdf2.vr` | PBKDF2-HMAC-SHA-{256, 384, 512} (RFC 8018, Ring 1.5) |
| `core/security/kdf/argon2.vr` | Argon2id + BLAKE2b на чистом Verum (RFC 9106, Ring 5) |

## Связанные модули {#related-modules}

- [`core.mac.hmac`](/ru/docs/stdlib/mac) — базовая PRF для HKDF и PBKDF2.
- [`core.hash.crypto`](/ru/docs/stdlib/hash) — базовые хеш-функции SHA-2.
- [`core.security.password_hash`](/ru/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format) — протокол `PasswordHasher` и обёртки модульного формата PHC.
- [`core.net.tls`](/ru/docs/stdlib/net/tls/) — использует HKDF для расписания ключей TLS 1.3.

## Ссылки {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [RFC 9106 — Argon2 Memory-Hard Function](https://www.rfc-editor.org/rfc/rfc9106.html)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — Выведение ключевого материала
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver) — рекомендации по числу итераций для проверки паролей
- Кравчик, «Cryptographic Extraction and Key Derivation» (2010) — доказательство стойкости HKDF.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — `HKDF-Expand-Label` в TLS 1.3.
