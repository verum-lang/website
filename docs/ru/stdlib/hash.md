---
sidebar_position: 6
title: "hash — дайджесты, сгруппированные по гарантиям"
description: "checksum / fast / crypto / legacy. Эти четыре категории не взаимозаменяемы, и строка mount сразу показывает, на какую из них вы полагаетесь."
status: partial
status_detail: "Реализации на чистом Verum в подмодулях checksum, fast, crypto и legacy покрыты под интерпретатором в наборах core-tests/hash/{checksum,fast,legacy,crypto} с контрольными векторами известных ответов для IEEE CRC-32, RFC 3720 CRC-32C, FNV, MurmurHash3, XXH64, FIPS 180-4 SHA-1/SHA-2, FIPS 202 SHA-3/SHAKE и BLAKE3; нативный паритет AOT для потребителей фиксированных массивов продолжает отслеживаться."
locale: "ru"
canonicalId: "stdlib/hash"
canonicalSha256: "82a226db0549d769"
slug: "/ru/docs/stdlib/hash"
---

# `core.hash` — хеш-функции, сгруппированные по предоставляемым гарантиям {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

**Кольцо 1.5 (`byte-primitive`) — байтовые дайджесты на чистом Verum без платформенных зависимостей и системных вызовов**

Хеш-функция выбирается по необходимому вам свойству, и четыре свойства
ниже **не** взаимозаменяемы. `core.hash` разделён по гарантиям — а не по
семействам алгоритмов и не по эпохам, — поэтому строка `mount` в точке
вызова явно сообщает, на что полагается вызывающий код, а небезопасная
подмена заметна на код-ревью без открытия реализации.

## Выбор семейства хеш-функций {#choosing-a-hash-family}

| Подмодуль | Гарантия | Для чего использовать | Для чего никогда не использовать |
|---|---|---|---|
| `core.hash.checksum` | Обнаруживает случайное повреждение | Целостность в сети и хранилище от помех | Всё, чего касается злоумышленник |
| `core.hash.fast` | Быстрая, с хорошим распределением, некриптографическая | Хеш-таблицы, скетчи, шардирование, ключи кэша | Адресация по содержимому, дедупликация, подписи |
| `core.hash.crypto` | Стойкая к коллизиям и прообразам | Обязательства (commitments), подписи, расписания ключей, адресация по содержимому | — |
| `core.hash.legacy` | Криптографическая по замыслу, взломанная на практике | Только там, где сетевой протокол жёстко предписывает конкретный дайджест | Любые свойства безопасности |
| [`core.mac`](/ru/docs/stdlib/mac) | Аутентификация сообщений с ключом | Проверка подлинности и целостности с помощью секретного ключа (HMAC, Poly1305, SipHash) | Бесключевая адресация по содержимому или контрольные суммы |

## Быстрый старт {#quick-start}

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.hash.crypto.blake3.{blake3};
mount core.hash.checksum.crc32c.{crc32c};
mount core.hash.fast.xxhash.{xxh64};

fn main() {
    let payload: &[Byte] = b"verum-stdlib-hash";
    let sha_digest: [Byte; 32] = Sha256.digest(payload);
    let b3_digest: [Byte; 32] = blake3(payload);
    let frame_crc: UInt32 = crc32c(payload);
    let shard_key: UInt64 = xxh64(payload, 0_u64);

    assert_eq(sha_digest.len(), 32);
    assert_eq(b3_digest.len(), 32);
    assert(frame_crc != 0_u32);
    assert(shard_key != 0_u64);
    print(f"crc32c={frame_crc}, xxh64={shard_key}\n");
}
```

## `core.hash.checksum` — `crc32`, `crc32c` {#core-hash-checksum-crc32-crc32c}

Контрольные суммы обнаруживают инверсии битов, усечённые записи и
повреждение носителей. Они не предоставляют никаких свойств безопасности:
подобрать второй вход с тем же CRC — тривиальная задача линейной алгебры.
Используйте их только тогда, когда модель угроз ограничивается случайным
шумом.

### `crc32` — IEEE 802.3 / RFC 1952 {#crc32-ieee-802-3-rfc-1952}

Стандартный отражённый многочлен `0xEDB88320` (`POLY`) с предварительным
XOR `0xFFFFFFFF` и финальным XOR `0xFFFFFFFF`, совместимый с zlib, gzip и PNG.

```verum
mount core.hash.checksum.crc32.{Crc32, POLY, crc32, crc32_continue};

// Однократный вызов
let digest: UInt32 = crc32(b"hello world");

// Потоковая обработка с неразрушающим peek и продолжением
let mut h = Crc32.new();
h.update(b"hello ");
let partial: UInt32 = h.peek();
h.update(b"world");
let final_crc: UInt32 = h.finalize();

// Продолжение от ранее финализированного дайджеста
let continued: UInt32 = crc32_continue(partial, b"world");
assert_eq(continued, final_crc);
```

| Элемент | Сигнатура | Примечания |
|---|---|---|
| `POLY` | `const UInt32 = 0xEDB88320` | Отражённый многочлен IEEE 802.3 |
| `Crc32.new` | `fn() -> Crc32` | Инициализирует состояние предварительного XOR `0xFFFFFFFF` |
| `Crc32.from_state` | `fn(s: UInt32) -> Crc32` | Задаёт сырое внутреннее состояние (до финального XOR) |
| `Crc32.update` | `fn(&mut self, chunk: &[Byte])` | Поглощает байты в текущий расчёт CRC |
| `Crc32.peek` | `fn(&self) -> UInt32` | Возвращает финализированное значение после XOR без поглощения аккумулятора |
| `Crc32.finalize` | `fn(&self) -> UInt32` | Возвращает итоговый 32-битный дайджест (`state ^ 0xFFFFFFFF`) |
| `crc32` | `fn(data: &[Byte]) -> UInt32` | Однократный CRC-32 |
| `crc32_continue` | `fn(prev: UInt32, data: &[Byte]) -> UInt32` | Продолжает расчёт от ранее финализированного значения CRC-32 |

### `crc32c` — многочлен Кастаньоли {#crc32c-castagnoli-polynomial}

Отражённый многочлен `0x82F63B78_u32` (`CRC32C_POLYNOMIAL`). Обеспечивает
более сильное обнаружение ошибок по расстоянию Хэмминга на коротких кадрах,
чем IEEE CRC-32; применяется в SCTP (RFC 4960 §6.8), iSCSI (RFC 7143),
ext4/btrfs/XFS и облачных контрольных суммах объектов.

```verum
mount core.hash.checksum.crc32c.{Crc32c, CRC32C_POLYNOMIAL, crc32c};

let digest: UInt32 = crc32c(b"123456789"); // 0xE3069283 (RFC 3720)

let mut h = Crc32c.new();
h.update(b"12345");
h.update(b"6789");
let out: UInt32 = h.finalize_into();
assert_eq(out, digest);
```

| Элемент | Сигнатура | Примечания |
|---|---|---|
| `CRC32C_POLYNOMIAL` | `const UInt32 = 0x82F63B78_u32` | Отражённый многочлен Кастаньоли |
| `Crc32c.new` | `fn() -> Crc32c` | Инициализирует состояние предварительного XOR (`Default`, `Clone`, `PartialEq`, `Eq`, `Debug`) |
| `Crc32c.from_state` | `fn(s: UInt32) -> Crc32c` | Задаёт сырое внутреннее состояние (до финального XOR) |
| `Crc32c.update` | `fn(&mut self, data: &[Byte])` | Поглощает байты |
| `Crc32c.peek` | `fn(&self) -> UInt32` | Неразрушающий просмотр текущей финализированной контрольной суммы |
| `Crc32c.finalize` | `fn(&self) -> UInt32` | Непоглощающая финализация |
| `Crc32c.finalize_into` | `fn(self) -> UInt32` | Поглощающая финализация |
| `crc32c` | `fn(data: &[Byte]) -> UInt32` | Однократный CRC-32C |
| `crc32c_continue` | `fn(previous: UInt32, data: &[Byte]) -> UInt32` | Продолжает расчёт от ранее финализированного значения CRC-32C |

## `core.hash.fast` — `fnv`, `murmur3`, `xxhash` {#core-hash-fast-fnv-murmur3-xxhash}

Быстрые некриптографические хеши без ключа для хеш-таблиц, скетчей
мощности, шардирования и ключей кэша.

:::warning{title="Опасность hash-flooding"}
Поскольку эти хеши не используют ключ и общеизвестны, злоумышленник,
управляющий ключами, может целенаправленно вызывать коллизии и ухудшать
время поиска в хеш-таблице до линейного. На недоверенных границах
используйте хеш с ключом через [`core.mac.hmac`](/ru/docs/stdlib/mac) или
задавайте случайное начальное значение из
[`core.random.secure`](/ru/docs/stdlib/random).
:::

### `xxhash` — XXH64 {#xxhash-xxh64}

64-битный хеш Янна Колле, использующий 4-канальный аккумулятор для входов
длиной от 32 байт и 3-раундовый лавинный финализатор. Потоковый и
однократный пути дают идентичные дайджесты.

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let streamed: UInt64 = hasher.finalize();
```

### `murmur3` — MurmurHash3 (32-битный и 128-битный x64) {#murmur3-murmurhash3-32-bit-and-128-bit-x64}

Совместим на уровне формата с `Murmur3Partitioner` в Cassandra, Guava и
партиционированием Apache Spark.

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

public type Murmur3Hash128 is {
    public high: UInt64,
    public low: UInt64,
};

let h32: UInt32 = murmur3_32(key_bytes, seed_u32);
let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed_u64);
let hi: UInt64 = h128.high();
let lo: UInt64 = h128.low();
```

`Murmur3Hash128` хранит поля `high: UInt64` и `low: UInt64`, доступные через
методы `high(&self) -> UInt64` и `low(&self) -> UInt64`, и реализует
`Clone`, `PartialEq`, `Eq` и `Debug`. `Crc32`, `Crc32c`, `Fnv1a32` и
`Fnv1a64` реализуют `Default`, `Clone`, `PartialEq`, `Eq` и `Debug`;
`XxHash64` реализует `Default` (начальное значение `0`), `Clone` и `Debug`.

### `fnv` — FNV-1 и FNV-1a (32-битный и 64-битный) {#fnv-fnv-1-and-fnv-1a-32-bit-and-64-bit}

Бестабличные хеши Фаулера–Нолла–Во с минимальным состоянием, подходящие для
коротких ключей. Предпочитайте FNV-1a (сначала XOR, затем умножение) варианту
FNV-1, если только сетевой формат явно не предписывает FNV-1.

```verum
mount core.hash.fast.fnv.{
    FNV_OFFSET_32, FNV_PRIME_32, FNV_OFFSET_64, FNV_PRIME_64,
    fnv1_32, fnv1a_32, fnv1_64, fnv1a_64,
    Fnv1a32, Fnv1a64,
};

let one_shot: UInt64 = fnv1a_64(b"short-key");

let mut h = Fnv1a64.new();
h.update(b"short-");
h.update(b"key");
assert_eq(h.finalize(), one_shot);
```

| Элемент | Сигнатура | Примечания |
|---|---|---|
| `FNV_OFFSET_32`, `FNV_PRIME_32` | константы `UInt32` (`0x811C9DC5`, `0x01000193`) | Стандартные 32-битные база и простое число FNV |
| `FNV_OFFSET_64`, `FNV_PRIME_64` | константы `UInt64` (`0xCBF29CE484222325`, `0x100000001B3`) | Стандартные 64-битные база и простое число FNV |
| `fnv1_32`, `fnv1a_32` | `fn(data: &[Byte]) -> UInt32` | Однократный 32-битный FNV-1 / FNV-1a |
| `fnv1_64`, `fnv1a_64` | `fn(data: &[Byte]) -> UInt64` | Однократный 64-битный FNV-1 / FNV-1a |
| `Fnv1a32`, `Fnv1a64` | `new()`, `update(&mut self, &[Byte])`, `finalize(&self)` | Потоковые хешеры FNV-1a |

## `core.hash.legacy` — `sha1` {#core-hash-legacy-sha1}

:::caution{title="Криптографически взломан в части стойкости к коллизиям"}
Стойкость SHA-1 к коллизиям взломана на практике (включая коллизии с
выбранным префиксом). Никогда не используйте `core.hash.legacy.sha1` для
цифровых подписей, сертификатов, обязательств или дедупликации по содержимому.
Применяйте его только там, где внешний сетевой протокол требует байты SHA-1
(например, рукопожатие `Sec-WebSocket-Accept` по RFC 6455 или совместимость
со старым форматом объектов Git).
:::

```verum
mount core.hash.legacy.sha1.{Sha1, SHA1_DIGEST_SIZE, SHA1_BLOCK_SIZE};

let one_shot: [Byte; 20] = Sha1.digest(b"abc");

let mut h = Sha1.new();
h.update(b"ab");
h.update(b"c");
let streamed: [Byte; 20] = h.finalize();
```

| Элемент | Сигнатура | Примечания |
|---|---|---|
| `SHA1_DIGEST_SIZE` | `const Int = 20` | Размер 160-битного дайджеста |
| `SHA1_BLOCK_SIZE` | `const Int = 64` | Размер 512-битного блока |
| `Sha1.new` | `fn() -> Sha1` | Создаёт новое потоковое состояние (`Default`) |
| `Sha1.fork` | `fn(&self) -> Sha1` | Клонирует промежуточное потоковое состояние для разделения префикса |
| `Sha1.update` | `fn(&mut self, data: &[Byte])` | Поглощает входные байты |
| `Sha1.finalize` | `fn(mut self) -> [Byte; 20]` | Поглощает состояние и возвращает 20-байтовый дайджест |
| `Sha1.digest` | `fn(data: &[Byte]) -> [Byte; 20]` | Однократный SHA-1 |

## `core.hash.crypto` — дайджесты, стойкие к коллизиям {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="Область верификации бэкендов"}
Под интерпретатором VBC наборы `core-tests/hash/{checksum,fast,legacy,crypto}`
проверяют CRC-32, CRC-32C, FNV, MurmurHash3, XXH64, SHA-1, SHA-256, SHA-384,
SHA-512, SHA3-256, SHA3-512, SHAKE128, SHAKE256 и BLAKE3 (без ключа,
многочанковое дерево, MAC с ключом, KDF и XOF) по эталонным векторам.

Это не устанавливает полной сертификации CAVP или нативного паритета AOT для
каждого потребителя; потребители фиксированных массивов в нативном коде
сохраняют [ограничения хранения и потока управления](/ru/docs/architecture/codegen#storage-of-array-call-results).
Проверяйте каждый целевой алгоритм и бэкенд отдельно.
:::

Три семейства хешей, стойких к коллизиям, поставляются на чистом Verum с
использованием целочисленной арифметики без ветвлений и без внешних
C-зависимостей:

- **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. Выбор по
  умолчанию для TLS 1.3, подписей и стандартных сетевых дайджестов.
- **SHA-3 и SHAKE** (`sha3`) — губка Keccak-f[1600] по FIPS PUB 202
  (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Используется в
  постквантовых схемах (ML-KEM, ML-DSA, SLH-DSA) и задачах XOF.
- **BLAKE3** (`blake3`) — быстрый древовидный хеш с режимами без ключа,
  MAC с ключом, KDF с привязкой к контексту и XOF.

| Алгоритм | Блок / скорость (rate) | Выход | Типичное применение |
|---|---|---|---|
| SHA-256 | 64 Б | 32 Б | HKDF по умолчанию в TLS 1.3, подписи, идентификаторы записей Rekor |
| SHA-384 | 128 Б | 48 Б | `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 Б | 64 Б | Внутренний хеш Ed25519, HKDF-SHA512 |
| SHA3-256 | 136 Б (rate) | 32 Б | Дайджест губки FIPS 202, расписания постквантовых ключей |
| SHA3-512 | 72 Б (rate) | 64 Б | Широкий дайджест губки FIPS 202 |
| SHAKE128 / SHAKE256 | 168 Б / 136 Б (rate) | Произвольный (XOF) | Развёртывание матриц и семян в ML-KEM / ML-DSA |
| BLAKE3 | 64 Б | 32 Б / произвольный (XOF) | Адресация по содержимому, обязательства Меркла, быстрая потоковая обработка |

### Поверхность API SHA-2 {#sha-2-api-surface}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE, H_INIT, K, digest};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512, compress_block};

// Потоковое состояние
let mut s: Sha256 = Sha256.new();
s.update(b"prefix");

// fork копирует слова цепочки, счётчик байтов и неполный блок для разделения префикса
let mut branch = s.fork();
branch.update(b"-a");
let digest_a: [Byte; 32] = branch.finalize();

s.update(b"-b");
let digest_b: [Byte; 32] = s.finalize();

// Однократный вызов
let one_shot: [Byte; 32] = Sha256.digest(b"abc");
```

| Модуль | Константы | Потоковые методы | Однократные / вспомогательные |
|---|---|---|---|
| `core.hash.crypto.sha256` | `BLOCK_SIZE = 64`, `OUTPUT_SIZE = 32`, `H_INIT`, `K` | `Sha256.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 32]` | `Sha256.digest(&[Byte])`, свободная функция `digest(&[Byte])` |
| `core.hash.crypto.sha384` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 48` | `Sha384.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 48]` | `Sha384.digest(&[Byte])`, свободная функция `digest(&[Byte])` |
| `core.hash.crypto.sha512` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 64` | `Sha512.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 64]` | `Sha512.digest(&[Byte])`, свободная функция `digest(&[Byte])`, `compress_block(&mut [UInt64; 8], &[Byte; 128])` |

`Sha384` переиспользует внутренние вспомогательные функции `compress_words_buf`
и `compress_words_slice` из `core.hash.crypto.sha512` с начальными значениями
по FIPS 180-4 §5.3.4 и усекает результат до 48 байт.

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.io.{Read, IoError};

fn hash_stream<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Result.Ok(s.finalize())
}
```

### Стандартные тестовые векторы SHA-2 {#standard-sha-2-test-vectors}

Эталонные ожидаемые результаты FIPS 180-4 для самопроверки (не являются
заявлением о полной сертификации CAVP на каждом бэкенде):

| Вход | Выход SHA-256 (hex) |
|---|---|
| `""` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| Вход | Выход SHA-384 (hex) |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| Вход | Выход SHA-512 (hex) |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

---

## SHA-3 и SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` реализует губку Keccak-f[1600] на чистом Verum
для дайджестов фиксированной длины (`Sha3_256`, `Sha3_512`) и функций с
расширяемым выводом (`Shake128`, `Shake256`).

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
    SHA3_256_RATE, SHA3_256_OUTPUT_SIZE,
    SHA3_512_RATE, SHA3_512_OUTPUT_SIZE,
    SHAKE128_RATE, SHAKE256_RATE,
};

// Однократные дайджесты фиксированной длины (массив или List<Byte>)
let d256: [Byte; 32] = sha3_256(b"abc");
let d256_list: List<Byte> = Sha3_256.digest_list(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// Потоковый SHA3-256
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update_byte(0x77_u8);
let out_list: List<Byte> = s.finalize_list();

// Расширяемый вывод (XOF) через SHAKE256
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_byte: Byte = xof.squeeze_byte();
let mut buf: List<Byte> = List.new();
xof.squeeze_into(&mut buf, 64);

// Однократный XOF
let derived: List<Byte> = Shake256.xof(b"domain-seed", 64);
```

| Тип / Функция | API | Примечания |
|---|---|---|
| `Sha3_256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `finalize(mut self) -> [Byte; 32]`, `finalize_list(&mut self) -> List<Byte>`, `digest(&[Byte]) -> [Byte; 32]`, `digest_list(&[Byte]) -> List<Byte>` | Скорость `SHA3_256_RATE` (136 Б), выход `SHA3_256_OUTPUT_SIZE` (32 Б) |
| `Sha3_512` | Та же поверхность с выходом `[Byte; 64]` | Скорость `SHA3_512_RATE` (72 Б), выход `SHA3_512_OUTPUT_SIZE` (64 Б) |
| `Shake128`, `Shake256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `squeeze(&mut self, out_len: Int) -> List<Byte>`, `squeeze_into(&mut self, dst: &mut List<Byte>, out_len: Int)`, `squeeze_byte(&mut self) -> Byte`, `xof(data: &[Byte], out_len: Int) -> List<Byte>` | Скорости `SHAKE128_RATE` (168 Б) и `SHAKE256_RATE` (136 Б) |
| Сокращённые функции | `sha3_256`, `sha3_512`, `shake128`, `shake256` | Обёртки уровня модуля над `.digest` и `.xof` |

Вызов `update` или `update_byte` у экземпляра `Shake128` или `Shake256` после
начала выжимания (squeeze) вызывает панику.

---

## BLAKE3 {#blake3}

BLAKE3 предоставляет единый 7-раундовый древовидный примитив сжатия,
поддерживающий три разделённых по доменам режима (дайджест без ключа, MAC с
ключом и KDF с привязкой к контексту), а также вывод произвольной длины XOF.

### Выбор между BLAKE3 и SHA-2 {#choosing-blake3-vs-sha-2}

| Свойство | BLAKE3 | SHA-2 |
|---|---|---|
| Древовидное сжатие | Да | Нет |
| Нативный режим MAC с ключом | Да (`blake3_keyed`) | Требует обёртку HMAC |
| Нативный KDF с привязкой к контексту | Да (`blake3_derive_key`) | Требует обёртку HKDF |
| Расширяемый вывод (XOF) | Да (`finalize_xof`) | Нет |
| FIPS 180-4 / наборы шифров TLS 1.3 | Нет | Да |

### Поверхность API {#api-surface}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Однократный хеш без ключа
let h: [Byte; 32] = blake3(b"hello world");

// Хеш с ключом (режим MAC)
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// KDF с привязкой к контексту
let ctx = Text.from("my-app v1 token-signing");
let subkey: [Byte; 32] = blake3_derive_key(&ctx, &master_key);

// Потоковая обработка
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let digest: [Byte; 32] = s.finalize();

// XOF — вывод произвольной длины в срез или свежевыделенный List<Byte>
let mut xof = Blake3.new();
xof.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
xof.finalize_xof(&mut output);

let mut xof2 = Blake3.default();
xof2.update(seed);
let derived_bytes: List<Byte> = xof2.finalize_xof_list(64);
```

| Режим | Конструктор | Разделение доменов | Сценарий использования |
|---|---|---|---|
| Дайджест без ключа | `Blake3.new()` | Стандартный IV | Адресация по содержимому, деревья Меркла, общий дайджест |
| MAC с ключом | `Blake3.new_keyed(key: &[Byte; 32])` | Флаг `KEYED_HASH` | Аутентифицированные теги |
| Выведение ключей | `Blake3.new_derive_key(context: &Text)` | Флаги `DERIVE_KEY_*` | Независимые подключи для каждой строки контекста |

Константы: `BLOCK_SIZE = 64`, `CHUNK_SIZE = 1024`, `OUTPUT_SIZE = 32`,
`KEY_LEN = 32`. Низкоуровневая функция сжатия также экспортируется как
`compress_reference`.

### Реализация {#backend-dispatch}

`core.hash.crypto.blake3` выполняет единую последовательную реализацию на
чистом Verum над 1024-байтовыми чанками и сбалансированным слиянием родительских
узлов с использованием арифметики `UInt32` за постоянное время. Идентичный код
на чистом Verum исполняется как в интерпретаторе VBC, так и в нативном бэкенде
AOT без внешних библиотек на C или SIMD.

### Примечания по побочным каналам {#side-channel-notes}

- **Проверка тегов MAC:** при использовании `blake3_keyed` в качестве MAC
  всегда сравнивайте теги через
  [`core.subtle.constant_time.constant_time_eq`](/ru/docs/stdlib/subtle),
  а не через `==`.
- **Расширение длины (length extension):** SHA-256 и SHA-512 являются хешами
  Меркла–Дамгора и уязвимы к атаке удлинением, если их ошибочно применять как
  `hash(key || msg)`. Для аутентификации SHA-2 с ключом всегда используйте
  [`core.mac.hmac`](/ru/docs/stdlib/mac). (SHA-3, SHAKE и BLAKE3 защищены от
  удлинения по построению.)

## Статус и структура файлов {#status-file-layout}

| Файл | Статус | Назначение |
|---|---|---|
| `core/hash/checksum/crc32.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — контрольная сумма CRC-32 / IEEE 802.3 |
| `core/hash/checksum/crc32c.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — контрольная сумма CRC-32C / Castagnoli (RFC 3720) |
| `core/hash/fast/fnv.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — FNV-1 и FNV-1a (32- и 64-битные, однократные и потоковые) |
| `core/hash/fast/murmur3.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — MurmurHash3 (32-битный и 128-битный x64) |
| `core/hash/fast/xxhash.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — быстрый некриптографический хеш XXH64 |
| `core/hash/crypto/sha256.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-384 (FIPS 180-4, разделяет `sha512.compress_block`) |
| `core/hash/crypto/sha512.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-512 (FIPS 180-4, экспортирует `compress_block`) |
| `core/hash/crypto/sha3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA3-256, SHA3-512, SHAKE128, SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — BLAKE3 (без ключа, с ключом, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | **partial** | [core-tests/hash/legacy](https://github.com/verum-lang/verum/tree/main/core-tests/hash/legacy) — SHA-1 (только для совместимости с унаследованными протоколами) |

## См. также {#see-also}

- [`core.mac`](/ru/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} и Poly1305 с ключом
- [`core.subtle`](/ru/docs/stdlib/subtle) — `core.subtle.constant_time.constant_time_eq` и энергонезависимое (volatile) затирание
- [`core.security.kdf`](/ru/docs/stdlib/security/kdf) — выведение ключей HKDF, PBKDF2 и Argon2id
- [`core.random`](/ru/docs/stdlib/random) — генераторы CSPRNG и детерминированные PRNG
- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4), [FIPS PUB 202](https://doi.org/10.6028/NIST.FIPS.202) и [спецификация BLAKE3](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
