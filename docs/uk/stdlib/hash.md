---
sidebar_position: 6
title: "hash — дайджести, згруповані за гарантіями"
description: "checksum / fast / crypto / legacy. Ці чотири категорії не є взаємозамінними, і рядок mount одразу вказує, на яку саме гарантію ви покладаєтеся."
status: partial
status_detail: "Реалізації чистою мовою Verum у підмодулях checksum, fast, crypto та legacy покриті в інтерпретаторі наборами core-tests/hash/{checksum,fast,legacy,crypto} із векторами відомих відповідей для IEEE CRC-32, RFC 3720 CRC-32C, FNV, MurmurHash3, XXH64, FIPS 180-4 SHA-1/SHA-2, FIPS 202 SHA-3/SHAKE та BLAKE3; нативний паритет AOT для споживачів фіксованих масивів продовжує відстежуватися."
locale: "uk"
canonicalId: "stdlib/hash"
canonicalSha256: "82a226db0549d769"
slug: "/uk/docs/stdlib/hash"
---

# `core.hash` — геш-функції, згруповані за гарантіями, які вони надають {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

**Кільце 1.5 (`byte-primitive`) — байтові дайджести чистою мовою Verum без залежностей від платформи чи системних викликів**

Геш-функцію обирають за властивістю, яка вам потрібна, і чотири перелічені нижче
властивості **не** є взаємозамінними. `core.hash` поділено за гарантією — не за
родиною алгоритмів і не за епохою — тож рядок `mount` у точці виклику вже заявляє,
на що покладається сторона виклику, а помилкова заміна помітна під час перегляду коду
навіть без відкриття реалізації.

## Вибір родини геш-функцій {#choosing-a-hash-family}

| Підмодуль | Гарантія | Використовувати для | Ніколи не використовувати для |
|---|---|---|---|
| `core.hash.checksum` | Виявляє випадкові пошкодження | Цілісності під час передавання й зберігання проти шумів | Усього, чого торкається зловмисник |
| `core.hash.fast` | Швидкий, добре розподілений, некриптографічний | Геш-таблиць, скетчів, шардингу, ключів кешу | Адресації за вмістом, дедуплікації, підписів |
| `core.hash.crypto` | Стійкий до колізій та знаходження прообразу | Зобов'язань, підписів, розкладів ключів, адресації за вмістом | — |
| `core.hash.legacy` | Криптографічний за задумом, зламаний на практиці | Лише там, де точний дайджест диктує мережевий протокол | Будь-яких властивостей безпеки |
| [`core.mac`](/uk/docs/stdlib/mac) | Автентифікація повідомлень із ключем | Перевірки автентичності й цілісності за допомогою секретного ключа (HMAC, Poly1305, SipHash) | Безключової адресації за вмістом або контрольних сум |

## Швидкий старт {#quick-start}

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

Контрольні суми виявляють перекидання бітів, обірвані записи та пошкодження носія.
Вони не надають жодних властивостей безпеки: обчислити другий вхід із таким самим
CRC — це проста лінійна алгебра. Використовуйте їх лише тоді, коли моделлю загроз є випадковий шум.

### `crc32` — IEEE 802.3 / RFC 1952 {#crc32-ieee-802-3-rfc-1952}

Стандартний відбитий поліном `0xEDB88320` (`POLY`) із попереднім XOR
`0xFFFFFFFF` та фінальним XOR `0xFFFFFFFF`, що відповідає zlib, gzip і PNG.

```verum
mount core.hash.checksum.crc32.{Crc32, POLY, crc32, crc32_continue};

// Однокроковий виклик
let digest: UInt32 = crc32(b"hello world");

// Потоковий режим із неруйнівним переглядом і продовженням
let mut h = Crc32.new();
h.update(b"hello ");
let partial: UInt32 = h.peek();
h.update(b"world");
let final_crc: UInt32 = h.finalize();

// Продовження від раніше фіналізованого дайджесту
let continued: UInt32 = crc32_continue(partial, b"world");
assert_eq(continued, final_crc);
```

| Елемент | Сигнатура | Примітки |
|---|---|---|
| `POLY` | `const UInt32 = 0xEDB88320` | Відбитий поліном IEEE 802.3 |
| `Crc32.new` | `fn() -> Crc32` | Ініціалізує стан перед XOR значенням `0xFFFFFFFF` |
| `Crc32.from_state` | `fn(s: UInt32) -> Crc32` | Задає сирий внутрішній стан (до фінального XOR) |
| `Crc32.update` | `fn(&mut self, chunk: &[Byte])` | Поглинає байти в поточний CRC |
| `Crc32.peek` | `fn(&self) -> UInt32` | Повертає фіналізоване значення після XOR без споживання акумулятора |
| `Crc32.finalize` | `fn(&self) -> UInt32` | Повертає фінальний 32-бітний дайджест (`state ^ 0xFFFFFFFF`) |
| `crc32` | `fn(data: &[Byte]) -> UInt32` | Однокроковий CRC-32 |
| `crc32_continue` | `fn(prev: UInt32, data: &[Byte]) -> UInt32` | Продовжує з раніше фіналізованого значення CRC-32 |

### `crc32c` — поліном Кастаньйолі {#crc32c-castagnoli-polynomial}

Відбитий поліном `0x82F63B78_u32` (`CRC32C_POLYNOMIAL`). Забезпечує
сильніше виявлення помилок за відстанню Геммінга, ніж IEEE CRC-32, на коротких
кадрах; використовується в SCTP (RFC 4960 §6.8), iSCSI (RFC 7143), ext4/btrfs/XFS
та хмарних контрольних сумах об'єктів.

```verum
mount core.hash.checksum.crc32c.{Crc32c, CRC32C_POLYNOMIAL, crc32c};

let digest: UInt32 = crc32c(b"123456789"); // 0xE3069283 (RFC 3720)

let mut h = Crc32c.new();
h.update(b"12345");
h.update(b"6789");
let out: UInt32 = h.finalize_into();
assert_eq(out, digest);
```

| Елемент | Сигнатура | Примітки |
|---|---|---|
| `CRC32C_POLYNOMIAL` | `const UInt32 = 0x82F63B78_u32` | Відбитий поліном Кастаньйолі |
| `Crc32c.new` | `fn() -> Crc32c` | Ініціалізує стан перед XOR (`Default`, `Clone`, `PartialEq`, `Eq`, `Debug`) |
| `Crc32c.from_state` | `fn(s: UInt32) -> Crc32c` | Задає сирий внутрішній стан (до фінального XOR) |
| `Crc32c.update` | `fn(&mut self, data: &[Byte])` | Поглинає байти |
| `Crc32c.peek` | `fn(&self) -> UInt32` | Неруйнівний перегляд поточної фіналізованої контрольної суми |
| `Crc32c.finalize` | `fn(&self) -> UInt32` | Неруйнівна фіналізація |
| `Crc32c.finalize_into` | `fn(self) -> UInt32` | Споживна фіналізація |
| `crc32c` | `fn(data: &[Byte]) -> UInt32` | Однокроковий CRC-32C |
| `crc32c_continue` | `fn(previous: UInt32, data: &[Byte]) -> UInt32` | Продовжує з раніше фіналізованого значення CRC-32C |

## `core.hash.fast` — `fnv`, `murmur3`, `xxhash` {#core-hash-fast-fnv-murmur3-xxhash}

Швидкі безключові некриптографічні геші для геш-таблиць, скетчів
потужності, шардингу та ключів кешу.

:::warning{title="Загроза переповнення геш-таблиці колізіями (hash-flooding)"}
Оскільки ці геші не використовують ключ і є публічними, зловмисник, що контролює
ключі, може спричиняти навмисні колізії та деградувати пошук у геш-таблиці
до лінійного часу. На недовірених межах захищайте геш ключем за допомогою
[`core.mac.hmac`](/uk/docs/stdlib/mac) або задавайте початкове значення з
[`core.random.secure`](/uk/docs/stdlib/random).
:::

### `xxhash` — XXH64 {#xxhash-xxh64}

64-бітний геш Янна Колле (Yann Collet), що використовує 4-смуговий акумулятор
для входів щонайменше 32 байти та 3-раундовий лавинний фіналізатор. Потоковий та
однокроковий шляхи видають ідентичні дайджести.

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let streamed: UInt64 = hasher.finalize();
```

### `murmur3` — MurmurHash3 (32-бітний і 128-бітний x64) {#murmur3-murmurhash3-32-bit-and-128-bit-x64}

Сумісний на рівні дроту з `Murmur3Partitioner` у Cassandra, Guava та
партиціюванням Apache Spark.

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

`Murmur3Hash128` зберігає `high: UInt64` і `low: UInt64`, доступні
через `high(&self) -> UInt64` та `low(&self) -> UInt64`, і реалізує
`Clone`, `PartialEq`, `Eq` та `Debug`. `Crc32`, `Crc32c`, `Fnv1a32` і
`Fnv1a64` реалізують `Default`, `Clone`, `PartialEq`, `Eq` та `Debug`;
`XxHash64` реалізує `Default` (початкове значення `0`), `Clone` та `Debug`.

### `fnv` — FNV-1 і FNV-1a (32-бітний і 64-бітний) {#fnv-fnv-1-and-fnv-1a-32-bit-and-64-bit}

Безтабличні геші Фаулера–Нолла–Во з мінімальним станом, придатні для коротких
ключів. Надавайте перевагу FNV-1a (XOR, потім множення) над FNV-1, якщо тільки
дротовий формат спеціально не вимагає FNV-1.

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

| Елемент | Сигнатура | Примітки |
|---|---|---|
| `FNV_OFFSET_32`, `FNV_PRIME_32` | Константи `UInt32` (`0x811C9DC5`, `0x01000193`) | Стандартні 32-бітні базис і просте число FNV |
| `FNV_OFFSET_64`, `FNV_PRIME_64` | Константи `UInt64` (`0xCBF29CE484222325`, `0x100000001B3`) | Стандартні 64-бітні базис і просте число FNV |
| `fnv1_32`, `fnv1a_32` | `fn(data: &[Byte]) -> UInt32` | Однокроковий 32-бітний FNV-1 / FNV-1a |
| `fnv1_64`, `fnv1a_64` | `fn(data: &[Byte]) -> UInt64` | Однокроковий 64-бітний FNV-1 / FNV-1a |
| `Fnv1a32`, `Fnv1a64` | `new()`, `update(&mut self, &[Byte])`, `finalize(&self)` | Потокові гешери FNV-1a |

## `core.hash.legacy` — `sha1` {#core-hash-legacy-sha1}

:::caution{title="Криптографічно зламаний щодо стійкості до колізій"}
Стійкість SHA-1 до колізій зламана на практиці (включно з колізіями з обраним
префіксом). Ніколи не використовуйте `core.hash.legacy.sha1` для цифрових підписів,
сертифікатів, зобов'язань або адресації дедуплікації за вмістом. Застосовуйте його
лише там, де зовнішній дротовий протокол вимагає байти SHA-1 (як-от рукостискання
WebSocket `Sec-WebSocket-Accept` за RFC 6455 або сумісність зі старими об'єктами Git).
:::

```verum
mount core.hash.legacy.sha1.{Sha1, SHA1_DIGEST_SIZE, SHA1_BLOCK_SIZE};

let one_shot: [Byte; 20] = Sha1.digest(b"abc");

let mut h = Sha1.new();
h.update(b"ab");
h.update(b"c");
let streamed: [Byte; 20] = h.finalize();
```

| Елемент | Сигнатура | Примітки |
|---|---|---|
| `SHA1_DIGEST_SIZE` | `const Int = 20` | Розмір 160-бітного дайджесту |
| `SHA1_BLOCK_SIZE` | `const Int = 64` | Розмір 512-бітного блоку |
| `Sha1.new` | `fn() -> Sha1` | Створює новий потоковий стан (`Default`) |
| `Sha1.fork` | `fn(&self) -> Sha1` | Клонує проміжний потоковий стан для спільного префікса |
| `Sha1.update` | `fn(&mut self, data: &[Byte])` | Поглинає вхідні байти |
| `Sha1.finalize` | `fn(mut self) -> [Byte; 20]` | Споживає стан і повертає 20-байтовий дайджест |
| `Sha1.digest` | `fn(data: &[Byte]) -> [Byte; 20]` | Однокроковий SHA-1 |

## `core.hash.crypto` — стійкі до колізій дайджести {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="Обсяг верифікації бекендів"}
В інтерпретаторі VBC набори `core-tests/hash/{checksum,fast,legacy,crypto}`
перевіряють CRC-32, CRC-32C, FNV, MurmurHash3, XXH64, SHA-1, SHA-256, SHA-384,
SHA-512, SHA3-256, SHA3-512, SHAKE128, SHAKE256 і BLAKE3 (безключовий,
багаточанкове дерево, ключовий MAC, KDF та XOF) за еталонними векторами.

Це не встановлює повної сертифікації CAVP чи нативного паритету AOT для
кожного споживача; нативні споживачі фіксованих масивів зберігають
[обмеження збереження та потоку керування](/uk/docs/architecture/codegen#storage-of-array-call-results).
Перевіряйте кожен цільовий алгоритм і бекенд окремо.
:::

Три родини стійких до колізій гешів постачаються чистою мовою Verum із
використанням цілочисельної арифметики без розгалужень і без зовнішніх залежностей від C:

- **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. Типовий вибір
  для TLS 1.3, підписів і стандартних дротових дайджестів.
- **SHA-3 і SHAKE** (`sha3`) — губка Keccak-f[1600] за FIPS PUB 202
  (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Використовується у
  постквантових схемах (ML-KEM, ML-DSA, SLH-DSA) та XOF-навантаженнях.
- **BLAKE3** (`blake3`) — швидкий деревоподібний геш із безключовим режимом,
  ключовим MAC, контекстно-прив'язаним KDF та XOF.

| Алгоритм | Блок / швидкість (rate) | Вихід | Типове застосування |
|---|---|---|---|
| SHA-256 | 64 Б | 32 Б | Типовий HKDF у TLS 1.3, підписи, ідентифікатори записів Rekor |
| SHA-384 | 128 Б | 48 Б | `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 Б | 64 Б | Внутрішній геш Ed25519, HKDF-SHA512 |
| SHA3-256 | 136 Б (rate) | 32 Б | Губчастий дайджест FIPS 202, постквантові розклади ключів |
| SHA3-512 | 72 Б (rate) | 64 Б | Широкий губчастий дайджест FIPS 202 |
| SHAKE128 / SHAKE256 | 168 Б / 136 Б (rate) | Довільний (XOF) | Розгортання матриць та початкових значень ML-KEM / ML-DSA |
| BLAKE3 | 64 Б | 32 Б / довільний (XOF) | Адресація за вмістом, зобов'язання Меркла, швидке потокове гешування |

### Поверхня API SHA-2 {#sha-2-api-surface}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE, H_INIT, K, digest};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512, compress_block};

// Потоковий стан
let mut s: Sha256 = Sha256.new();
s.update(b"prefix");

// fork копіює слова ланцюга, лічильник байтів і неповний блок для спільного префікса
let mut branch = s.fork();
branch.update(b"-a");
let digest_a: [Byte; 32] = branch.finalize();

s.update(b"-b");
let digest_b: [Byte; 32] = s.finalize();

// Однокроковий виклик
let one_shot: [Byte; 32] = Sha256.digest(b"abc");
```

| Модуль | Константи | Потокові методи | Однокрокові / допоміжні |
|---|---|---|---|
| `core.hash.crypto.sha256` | `BLOCK_SIZE = 64`, `OUTPUT_SIZE = 32`, `H_INIT`, `K` | `Sha256.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 32]` | `Sha256.digest(&[Byte])`, вільна функція `digest(&[Byte])` |
| `core.hash.crypto.sha384` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 48` | `Sha384.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 48]` | `Sha384.digest(&[Byte])`, вільна функція `digest(&[Byte])` |
| `core.hash.crypto.sha512` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 64` | `Sha512.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 64]` | `Sha512.digest(&[Byte])`, вільна функція `digest(&[Byte])`, `compress_block(&mut [UInt64; 8], &[Byte; 128])` |

`Sha384` повторно використовує внутрішні допоміжні функції `compress_words_buf`
і `compress_words_slice` із `core.hash.crypto.sha512` з початковими значеннями
FIPS 180-4 §5.3.4 та обрізає вихід до 48 байтів.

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

### Стандартні тестові вектори SHA-2 {#standard-sha-2-test-vectors}

Еталонні очікувані результати FIPS 180-4 для самоперевірки (не є твердженням про
повну сертифікацію CAVP на кожному бекенді):

| Вхід | Вихід SHA-256 (hex) |
|---|---|
| `""` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| Вхід | Вихід SHA-384 (hex) |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| Вхід | Вихід SHA-512 (hex) |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

---

## SHA-3 і SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` реалізує губку Keccak-f[1600] чистою мовою Verum
для дайджестів фіксованої довжини (`Sha3_256`, `Sha3_512`) та функцій із
розширюваним виходом (`Shake128`, `Shake256`).

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
    SHA3_256_RATE, SHA3_256_OUTPUT_SIZE,
    SHA3_512_RATE, SHA3_512_OUTPUT_SIZE,
    SHAKE128_RATE, SHAKE256_RATE,
};

// Однокрокові дайджести фіксованої довжини (масив або List<Byte>)
let d256: [Byte; 32] = sha3_256(b"abc");
let d256_list: List<Byte> = Sha3_256.digest_list(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// Потоковий SHA3-256
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update_byte(0x77_u8);
let out_list: List<Byte> = s.finalize_list();

// Розширюваний вихід (XOF) через SHAKE256
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_byte: Byte = xof.squeeze_byte();
let mut buf: List<Byte> = List.new();
xof.squeeze_into(&mut buf, 64);

// Однокроковий XOF
let derived: List<Byte> = Shake256.xof(b"domain-seed", 64);
```

| Тип / Функція | API | Примітки |
|---|---|---|
| `Sha3_256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `finalize(mut self) -> [Byte; 32]`, `finalize_list(&mut self) -> List<Byte>`, `digest(&[Byte]) -> [Byte; 32]`, `digest_list(&[Byte]) -> List<Byte>` | Швидкість `SHA3_256_RATE` (136 Б), вихід `SHA3_256_OUTPUT_SIZE` (32 Б) |
| `Sha3_512` | Та сама поверхня з виходом `[Byte; 64]` | Швидкість `SHA3_512_RATE` (72 Б), вихід `SHA3_512_OUTPUT_SIZE` (64 Б) |
| `Shake128`, `Shake256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `squeeze(&mut self, out_len: Int) -> List<Byte>`, `squeeze_into(&mut self, dst: &mut List<Byte>, out_len: Int)`, `squeeze_byte(&mut self) -> Byte`, `xof(data: &[Byte], out_len: Int) -> List<Byte>` | Швидкості `SHAKE128_RATE` (168 Б) і `SHAKE256_RATE` (136 Б) |
| Вільні скорочення | `sha3_256`, `sha3_512`, `shake128`, `shake256` | Обгортки рівня модуля над `.digest` і `.xof` |

Виклик `update` або `update_byte` на екземплярі `Shake128` чи `Shake256`
після початку витискання (`squeeze`) викликає паніку.

---

## BLAKE3 {#blake3}

BLAKE3 надає єдиний 7-раундовий деревоподібний примітив стиснення, що
підтримує три доменно-розділені режими (безключовий дайджест, ключовий MAC
і контекстно-прив'язаний KDF) плюс XOF-вихід довільної довжини.

### Вибір між BLAKE3 та SHA-2 {#choosing-blake3-vs-sha-2}

| Властивість | BLAKE3 | SHA-2 |
|---|---|---|
| Деревоподібне стиснення | Так | Ні |
| Нативний режим ключового MAC | Так (`blake3_keyed`) | Потребує обгортки HMAC |
| Нативний контекстно-прив'язаний KDF | Так (`blake3_derive_key`) | Потребує обгортки HKDF |
| Розширюваний вихід (XOF) | Так (`finalize_xof`) | Ні |
| Набори шифрів FIPS 180-4 / TLS 1.3 | Ні | Так |

### Поверхня API {#api-surface}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Однокроковий безключовий геш
let h: [Byte; 32] = blake3(b"hello world");

// Ключовий геш (режим MAC)
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// Контекстно-прив'язаний KDF
let ctx = Text.from("my-app v1 token-signing");
let subkey: [Byte; 32] = blake3_derive_key(&ctx, &master_key);

// Потоковий режим
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let digest: [Byte; 32] = s.finalize();

// XOF — вихід довільної довжини у зріз або щойно виділений List<Byte>
let mut xof = Blake3.new();
xof.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
xof.finalize_xof(&mut output);

let mut xof2 = Blake3.default();
xof2.update(seed);
let derived_bytes: List<Byte> = xof2.finalize_xof_list(64);
```

| Режим | Конструктор | Розділення доменів | Сценарій використання |
|---|---|---|---|
| Безключовий дайджест | `Blake3.new()` | Типовий IV | Адресація за вмістом, дерева Меркла, загальний дайджест |
| Ключовий MAC | `Blake3.new_keyed(key: &[Byte; 32])` | Прапорець `KEYED_HASH` | Автентифіковані теги |
| Виведення ключів | `Blake3.new_derive_key(context: &Text)` | Прапорці `DERIVE_KEY_*` | Незалежні підключі для кожного рядка контексту |

Константи: `BLOCK_SIZE = 64`, `CHUNK_SIZE = 1024`, `OUTPUT_SIZE = 32`,
`KEY_LEN = 32`. Низькорівнева функція стиснення також відкрита як
`compress_reference`.

### Реалізація {#backend-dispatch}

`core.hash.crypto.blake3` виконує єдину послідовну реалізацію чистою мовою
Verum над 1024-байтовими чанками та збалансованими батьківськими злиттями з
використанням `UInt32`-арифметики сталого часу. Ідентичний код чистою мовою
Verum виконується як в інтерпретаторі VBC, так і в нативному бекенді AOT без
зовнішніх бібліотечних залежностей від C чи SIMD.

### Примітки щодо побічних каналів {#side-channel-notes}

- **Перевірка тегів MAC:** використовуючи `blake3_keyed` як MAC, завжди
  порівнюйте теги за допомогою
  [`core.subtle.constant_time.constant_time_eq`](/uk/docs/stdlib/subtle),
  а не `==`.
- **Подовження довжини (length extension):** SHA-256 і SHA-512 є гешами
  Меркла–Дамгора та вразливі до атак подовження довжини за помилкового
  використання у вигляді `hash(key || msg)`. Завжди використовуйте
  [`core.mac.hmac`](/uk/docs/stdlib/mac) для ключової автентифікації SHA-2.
  (SHA-3, SHAKE та BLAKE3 захищені від подовження довжини за своєю конструкцією.)

## Статус і структура файлів {#status-file-layout}

| Файл | Статус | Роль |
|---|---|---|
| `core/hash/checksum/crc32.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — контрольна сума CRC-32 / IEEE 802.3 |
| `core/hash/checksum/crc32c.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — контрольна сума CRC-32C / Кастаньйолі (RFC 3720) |
| `core/hash/fast/fnv.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — FNV-1 і FNV-1a (32-бітні та 64-бітні, однокрокові й потокові) |
| `core/hash/fast/murmur3.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — MurmurHash3 (32-бітний і 128-бітний x64) |
| `core/hash/fast/xxhash.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — швидкий некриптографічний геш XXH64 |
| `core/hash/crypto/sha256.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-384 (FIPS 180-4, спільно використовує `sha512.compress_block`) |
| `core/hash/crypto/sha512.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-512 (FIPS 180-4, експортує `compress_block`) |
| `core/hash/crypto/sha3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA3-256, SHA3-512, SHAKE128, SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — BLAKE3 (безключовий, ключовий, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | **partial** | [core-tests/hash/legacy](https://github.com/verum-lang/verum/tree/main/core-tests/hash/legacy) — SHA-1 (лише для сумісності зі старими дротовими протоколами) |

## Див. також {#see-also}

- [`core.mac`](/uk/docs/stdlib/mac) — ключові HMAC-SHA-{1, 256, 384, 512} і Poly1305
- [`core.subtle`](/uk/docs/stdlib/subtle) — `core.subtle.constant_time.constant_time_eq` і волатильне занулення
- [`core.security.kdf`](/uk/docs/stdlib/security/kdf) — виведення ключів HKDF, PBKDF2 та Argon2id
- [`core.random`](/uk/docs/stdlib/random) — генератори CSPRNG та ГВЧ із початковим значенням
- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4), [FIPS PUB 202](https://doi.org/10.6028/NIST.FIPS.202) та [специфікація BLAKE3](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
