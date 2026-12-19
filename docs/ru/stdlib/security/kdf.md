---
sidebar_position: 4
title: kdf — выведение ключей HKDF
description: HKDF (RFC 5869) поверх SHA-256 / SHA-384 / SHA-512 — стандартная функция выведения ключей для TLS 1.3, QUIC и современных протоколов.
locale: "ru"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "4950e43dfe010352"
slug: "/ru/docs/stdlib/security/kdf"
---

# `core.security.kdf` — выведение ключей HKDF {#core-security-kdf-hkdf-key-derivation}

:::caution{title="HKDF-SHA-256 зависит от затронутой реализации дайджеста"}

Функции HKDF на базе SHA-256 вызывают HMAC-SHA-256, который финализирует состояния
SHA-256. Они подвержены
[сбою преобразования байтов SHA-256 в интерпретаторе](/ru/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests).
Это ограничение зависимости; успешное выведение ключей требует собственных
проверок выполнения. Приведённые ниже описания API и алгоритмов не
гарантируют работоспособность в интерпретаторе или при AOT-компиляции для каждого варианта.

:::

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
    | OutputTooLong { requested: Int, limit: Int }
    | InvalidPrk { len: Int };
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
mount core.security.ecc.x25519.{X25519};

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

    hkdf_sha256(salt, &shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, &shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, &shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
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

    Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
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

```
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
`HKDF-Expand-Label` для TLS 1.3 находится в `core.net.tls`, поскольку её
кодирование специфично для TLS. Эквивалентное выведение ключей в QUIC
(RFC 9001) использует `HKDF-Expand-Label` из TLS 1.3 дословно.

## Производительность {#performance}

Стоимость HKDF-Expand определяется вызовами HMAC в его цепочке:
один вызов HMAC на каждые `HashLen` байт вывода. При использовании эталонного HMAC
на чистом Verum:

| Размер вывода | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 Б | ~10 мкс | ~13 мкс | ~13 мкс |
| 256 Б | ~80 мкс | ~100 мкс | ~100 мкс |
| 4 КиБ | ~1.3 мс | ~1.6 мс | ~1.6 мс |

С аппаратным ускорением (SHA-NI / AVX-512) — примерно в 10 раз быстрее.

## Тестовые векторы — RFC 5869 §A {#test-vectors-rfc-5869-a}

Выборочная проверка:

```
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

Проверка VCS: `vcs/specs/L1-core/security/hmac_hkdf.vr`
(структура), а также прогоны по RFC 5869 в `L1-core/security/run/`.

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

## Структура файлов {#file-layout}

| Файл | Назначение |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} |

## Связанные модули {#related-modules}

- [`core.mac.hmac`](/ru/docs/stdlib/mac) —
  базовая PRF.
- [`core.hash.crypto`](/ru/docs/stdlib/hash) — хеш-функции,
  с которыми работает HMAC.
- [`core.net.tls`](/ru/docs/stdlib/net/tls/) — использует HKDF для
  расписания ключей TLS 1.3.

## `pbkdf2` — парольный KDF (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

HKDF — это расширитель исходного ключевого материала для секретов, уже обладающих
высокой энтропией (например, общих секретов Диффи–Хеллмана). PBKDF2 — это
итерационный расширитель для **входных данных с низкой энтропией** — паролей.

```verum
mount core.security.kdf.pbkdf2.{
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

let derived = pbkdf2_hmac_sha256(
    password_bytes, salt_bytes,
    600_000_u32,    // базовый уровень NIST SP 800-63B 2024
    32,             // байты вывода
)?;
```

Длина вывода ограничена 1 МиБ. Нулевое число итераций отклоняется.
Три разрядности PRF соответствуют существующему семейству HMAC — выбирайте
разрядность, подходящую под длину вашего последующего ключа.

О высокоуровневом **протоколе хеширования паролей** с модульными строками формата PHC,
минимальным порогом числа итераций и проверкой за постоянное время см.
[`password_hash`](/ru/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format).

## Ссылки {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — Выведение ключевого материала
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver)
  — рекомендации по числу итераций для проверки паролей (редакция 2024 года рекомендует ≥ 600k для SHA-256).
- Кравчик, «Cryptographic Extraction and Key Derivation» (2010) — доказательство стойкости HKDF.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — `HKDF-Expand-Label` в TLS 1.3.
