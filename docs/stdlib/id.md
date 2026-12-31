---
sidebar_position: 10
title: id — unique identifiers
description: UUID (v4 and v7), ULID, NanoID, and 64-bit Snowflake identifier generators, parsers, and selection guidance.
status: partial
status_detail: "UUID, ULID, NanoID, and Snowflake parsing, layout, protocol impls (Eq/Ord/Clone/Display/Debug), and generator suites carry partial interpreter coverage across core-tests/base/{uuid,ulid,nanoid,snowflake} and all core-tests/id/{protocols,nanoid,snowflake,ulid,uuid} suites; native AOT parity remains tracked."
---

# `core.id` — Unique identifiers

`core.id` provides four identifier generators at **Ring 2 (data)**: RFC 9562 UUIDs (`uuid`), Crockford Base32 ULIDs (`ulid`), URL-safe NanoIDs (`nanoid`), and 64-bit Snowflake IDs (`snowflake`).

`core.id` has **no root re-exports** — always mount from the specific submodule (`core.id.uuid`, `core.id.ulid`, `core.id.nanoid`, or `core.id.snowflake`).

## Choosing an identifier format {#choosing-an-identifier-format}

| Module | Size | Canonical text | Time-ordered | Entropy source | Coordination | Best for |
| --- | --- | --- | --- | --- | --- | --- |
| `core.id.uuid` (v4) | 128 bits | 36 chars (`8-4-4-4-12` hex) | No | OS CSPRNG (122 bits) | None | Cross-system interop where creation time must stay hidden. |
| `core.id.uuid` (v7) | 128 bits | 36 chars (`8-4-4-4-12` hex) | Yes (ms + 12-bit atomic counter) | OS CSPRNG (62 bits) | None | Relational database primary keys (B-tree locality) and RFC 9562 interop. |
| `core.id.ulid` | 128 bits | 26 chars (Crockford Base32) | Yes (48-bit ms) | OS CSPRNG (80 bits) | None | Compact, URL-safe, copy-paste-friendly time-sorted keys. |
| `core.id.nanoid` | Configurable (~126 bits default) | 21 chars (`A-Za-z0-9_-` default) | No | OS CSPRNG (rejection-sampled) | None | Short URL slugs, public resource tokens, custom alphabets. |
| `core.id.snowflake` | 64 bits | Unsigned 64-bit integer | Yes (41-bit ms + 12-bit sequence) | **None** (clock + worker + sequence) | Unique `worker_id` (`0..=1023`) per node | Compact 8-byte integer primary keys and partition keys in sharded fleets. |

## Quick start {#quick-start}

Generate monotonic RFC 9562 UUIDv7 identifiers and round-trip canonical text representations alongside deterministic Crockford Base32 ULIDs:

```verum
mount core.id.uuid.{v7, parse};
mount core.id.ulid.{Ulid, from_parts};

fn main() {
    // Time-ordered, intra-millisecond monotonic RFC 9562 UUIDv7
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let wire = a.to_text();
    assert_eq(parse(&wire).unwrap(), a);

    // Deterministic 26-char Crockford Base32 ULID fixture & parse round-trip
    let u = from_parts(1_700_000_000_000, 42);
    let decoded = Ulid.parse(&u.to_text()).unwrap();
    assert_eq(decoded.timestamp_ms(), 1_700_000_000_000_u64);
    assert_eq(decoded, u);
}
```

## `core.id.uuid` — RFC 9562 UUIDs

`core.id.uuid` generates, formats, parses, and orders 128-bit UUIDs. `Uuid` stores two 64-bit halves privately and implements `Clone`, `PartialEq`, `Eq`, `Ord` (lexicographic across 16 big-endian network-order bytes), `Display` (canonical lowercase `8-4-4-4-12` hex), and `Debug`.

- **Version 4 (`Uuid.new_v4` / `v4`):** 122 bits of OS CSPRNG entropy plus RFC 9562 version (`0b0100`) and variant (`0b10`) bits.
- **Version 7 (`Uuid.new_v7` / `v7`):** 48-bit Unix millisecond timestamp (from `SystemTime.now()`), 4-bit version (`0b0111`), a **12-bit process-wide atomic monotonic counter** (`rand_a`, per RFC 9562 §6.2 Method 1), 2-bit variant (`0b10`), and 62 CSPRNG random bits (`rand_b`). IDs minted inside the same millisecond preserve mint order; if the wall clock steps backwards, the stored millisecond holds steady and advances the counter until the clock catches up. At >4,096 v7 IDs within one millisecond, the generator re-reads the clock and waits for the next millisecond rather than consuming `rand_b` bits.

### UUID API reference

| Item | Signature | Description |
| --- | --- | --- |
| `Uuid.new_v4` / `v4` | `fn new_v4() -> Uuid` | Generate a random v4 UUID using `core.sys.common.random_bytes`. |
| `Uuid.new_v7` / `v7` | `fn new_v7() -> Uuid` | Generate a time-ordered, intra-millisecond monotonic v7 UUID. |
| `Uuid.nil` / `nil` | `fn nil() -> Uuid` | Return the all-zero nil UUID (`00000000-0000-0000-0000-000000000000`, RFC 9562 §5.9). |
| `Uuid.max` / `max` | `fn max() -> Uuid` | Return the all-one max UUID (`ffffffff-ffff-ffff-ffff-ffffffffffff`, RFC 9562 §5.10). |
| `Uuid.is_nil` / `Uuid.is_max` | `fn ...(&self) -> Bool` | Check whether all 128 bits are zero (`nil`) or one (`max`). |
| `Uuid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Uuid` | Construct from 16 big-endian bytes. |
| `Uuid.parse` / `parse` | `fn parse(s: &Text) -> Result<Uuid, UuidError>` | Parse canonical 36-character dashed hex (upper or lower case). Requires `-` at byte offsets 8, 13, 18, and 23. |
| `Uuid.version` | `fn version(&self) -> Int` | Extract the 4-bit version nibble (`0..=15`; `4` for v4, `7` for v7). |
| `Uuid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Serialize to 16 big-endian bytes. |
| `Uuid.to_text` | `fn to_text(&self) -> Text` | Format as canonical lowercase `8-4-4-4-12` hex with dashes. |
| `UuidError` | `{ position: Int, message: Text }` (private fields) | Parse error implementing `Display`, `Debug`, `PartialEq`, and `Eq`. |

### UUID example

```verum
mount core.id.uuid.{Uuid, v4, v7, parse};

fn main() {
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let token = v4();
    let wire = token.to_text();
    let decoded = parse(&wire).unwrap();
    assert_eq(token, decoded);

    // Lexicographic byte ordering: 0x7f... sorts before 0x80...
    let lo = Uuid.parse(&"7fffffff-ffff-ffff-ffff-ffffffffffff").unwrap();
    let hi = Uuid.parse(&"80000000-0000-0000-0000-000000000000").unwrap();
    assert(lo < hi);
}
```

## `core.id.ulid` — Crockford Base32 ULIDs

A ULID packs a 48-bit Unix millisecond timestamp followed by 80 bits of OS CSPRNG randomness into 128 bits, rendered as 26 uppercase Crockford Base32 characters (`0-9`, `A-Z` excluding `I`, `L`, `O`, `U`).

`Ulid.parse` and `parse` accept case-insensitive Crockford Base32 input and map aliases `I`/`L` to `1` and `O` to `0`. The leading digit must decode to `0..=7`; values `8..=31` exceed 128 bits and return `UlidError.Overflow` per the [ULID specification](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings).

### ULID API reference

| Item | Signature | Description |
| --- | --- | --- |
| `ULID_ALPHABET` | `const ULID_ALPHABET: [Byte; 32]` | Canonical 32-byte Crockford Base32 alphabet. |
| `Ulid.new` / `Ulid.now` / `generate` | `fn new() -> Ulid` | Generate a fresh ULID from `SystemTime.now()` and 10 OS CSPRNG bytes. |
| `Ulid.parse` / `parse` | `fn parse(s: &Text) -> Result<Ulid, UlidError>` | Decode a 26-character Crockford Base32 string. |
| `Ulid.from_parts` | `fn from_parts(timestamp_ms: UInt64, rand: &[Byte; 10]) -> Ulid` | Construct from an explicit 48-bit timestamp and 10-byte random payload. Panics if `timestamp_ms > 0xFFFFFFFFFFFF_u64`. |
| `Ulid.from_parts_seeded` | `fn from_parts_seeded(timestamp_ms: UInt64, rand_seed: UInt64) -> Ulid` | Deterministic test constructor placing `rand_seed`'s 8 little-endian bytes into the first 8 random bytes (final 2 bytes zero). |
| `from_parts` *(free function)* | `fn from_parts(timestamp_ms: Int, rand_seed: Int) -> Ulid` | Free-function alias for `Ulid.from_parts_seeded` (clamping negative inputs to `0_u64`). |
| `Ulid.nil` | `fn nil() -> Ulid` | Return the all-zero nil ULID (`00000000000000000000000000`). |
| `Ulid.is_nil` | `fn is_nil(&self) -> Bool` | Return `true` iff all 128 bits are zero. |
| `Ulid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Ulid` | Construct from 16 big-endian bytes (6-byte timestamp + 10-byte randomness). |
| `Ulid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Serialize to 16 big-endian bytes. |
| `Ulid.timestamp_ms` | `fn timestamp_ms(&self) -> UInt64` | Extract the 48-bit Unix millisecond timestamp. |
| `Ulid.to_text` | `fn to_text(&self) -> Text` | Format as 26 uppercase Crockford Base32 characters (also used by `Display`). |
| `UlidError` | `InvalidLength(Int)` or `InvalidCharacter(Byte)` or `Overflow` | Parse error implementing `Display`, `Debug`, `PartialEq`, and `Eq`. |

`Ulid` implements `Clone`, `PartialEq`, `Eq`, `Ord` (lexicographic 128-bit big-endian order matching Crockford Base32), `Display`, and `Debug`.

:::caution{title="Ulid.from_parts vs free function from_parts"}
The static method `Ulid.from_parts(timestamp_ms: UInt64, rand: &[Byte; 10])` takes an explicit 10-byte random array, whereas the free function `core.id.ulid.from_parts(timestamp_ms: Int, rand_seed: Int)` forwards to `Ulid.from_parts_seeded`.
:::

### ULID example

```verum
mount core.id.ulid.{Ulid, UlidError, from_parts};

fn main() {
    let parsed = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert_eq(parsed.timestamp_ms(), 0x0123456789ab_u64);
    assert_eq(parsed.to_text(), "014D2PF2DB20S58XMRQBEFW492");
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));

    // Deterministic test fixture via the seeded free function:
    let zero = from_parts(0, 0);
    assert_eq(zero.to_text(), "00000000000000000000000000");
}
```

## `core.id.nanoid` — Compact URL-safe IDs

`core.id.nanoid` generates short random strings using unbiased power-of-two bitmask rejection sampling over OS CSPRNG bytes (`core.sys.common.random_bytes`). The default 21-character URL-safe alphabet (`A-Z`, `a-z`, `0-9`, `_`, `-`) provides 126 bits of entropy.

### NanoID API reference

| Item | Signature | Description |
| --- | --- | --- |
| `NANOID_DEFAULT_LENGTH` / `DEFAULT_LEN` | `const ...: Int = 21` | Default length (21 characters = 126 bits over 64 symbols). |
| `NANOID_ALPHABET` | `const NANOID_ALPHABET: [Byte; 64]` | Default URL-safe alphabet (`A-Za-z0-9_-`). |
| `NANOID_DEFAULT_ALPHABET` | `const NANOID_DEFAULT_ALPHABET: &[Byte; 64]` | Reference alias to `NANOID_ALPHABET`. |
| `generate` | `fn generate() -> Text` | Generate a 21-character URL-safe ID. |
| `generate_len` / `generate_with_length` | `fn generate_len(n: Int) -> Text` | Generate an `n`-character URL-safe ID. |
| `generate_with_alphabet` | `fn generate_with_alphabet(alphabet: &[Byte], n: Int) -> Text` | Sample `n` Unicode scalars uniformly from a UTF-8 `alphabet` of up to 256 scalars (at most 1024 raw bytes). |

**Alphabet validation rules:**

- An empty `alphabet` or `n <= 0` returns empty `Text` without requesting entropy.
- Invalid UTF-8, raw byte lengths above `1024`, or more than `256` Unicode scalars cause a panic before entropy is requested.
- Each sampled position emits one complete Unicode scalar; for example, `generate_with_alphabet("é".as_bytes(), 4)` returns `"éééé"`.

### NanoID example

```verum
mount core.id.nanoid.{generate, generate_len, generate_with_alphabet};

fn main() {
    let slug = generate();
    assert_eq(slug.len(), 21);

    let short = generate_len(10);
    assert_eq(short.len(), 10);

    let hex_id = generate_with_alphabet(b"0123456789abcdef", 16);
    assert_eq(hex_id.len(), 16);
}
```

## `core.id.snowflake` — 64-bit time-ordered IDs

A Snowflake ID packs three unsigned fields into a positive 64-bit integer using **no random entropy**:

```text
bit 63      : 0 (always non-negative when read as signed Int64)
bits 62..22 : 41-bit millisecond offset since configured epoch_ms (~69.7 years)
bits 21..12 : 10-bit worker_id (0..=1023)
bits 11..0  : 12-bit per-millisecond sequence (0..=4095)
```

If the system clock moves backwards (`now_ms < last_ts_ms`), `next_id` returns `SnowflakeError.ClockRegressed(delta_ms)` instead of emitting a non-monotone ID. If the system clock predates the configured epoch (`now_ms < epoch_ms`), `next_id` returns `SnowflakeError.ClockBeforeEpoch(delta_ms)`. When all 4,096 sequence slots within one millisecond are consumed, `next_id` busy-spins until the next millisecond tick.

### Snowflake API reference

| Item | Signature / Value | Description |
| --- | --- | --- |
| `WORKER_BITS` / `SEQUENCE_BITS` | `10` / `12` (`Int`) | Bit widths for worker ID and sequence fields. |
| `MAX_WORKER` / `MAX_SEQUENCE` | `1023_u64` / `4095_u64` (`UInt64`) | Inclusive upper bounds for worker ID and per-ms sequence. |
| `WORKER_SHIFT` / `TIMESTAMP_SHIFT` | `12_u64` / `22_u64` (`UInt64`) | Bit shift offsets within the 64-bit ID. |
| `DEFAULT_EPOCH_MS` | `1_288_834_974_657_u64` | Default Twitter epoch (`2010-11-04T01:42:54.657Z`). |
| `Snowflake.new` / `with_epoch` | `fn new(epoch_ms: UInt64, worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Construct a generator with a custom epoch; rejects `worker_id > 1023`. |
| `Snowflake.using_default_epoch` / `using_default_epoch` | `fn using_default_epoch(worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Construct using `DEFAULT_EPOCH_MS`. |
| `Snowflake.next_id` | `fn next_id(&mut self) -> Result<UInt64, SnowflakeError>` | Emit the next strictly increasing 64-bit ID. |
| `Snowflake.worker_id` / `epoch_ms` | `fn ...(&self) -> UInt64` | Read the generator's bound worker ID or epoch. |
| `parse` | `fn parse(id: UInt64, epoch_ms: UInt64) -> SnowflakeParts` | Decompose a 64-bit ID into timestamp, worker ID, and sequence. |
| `SnowflakeParts` | `timestamp_ms()`, `worker_id()`, `sequence()` (`-> UInt64`) | Read-only decoded view (private fields; implements `PartialEq`, `Eq`, `Debug`). |
| `SnowflakeError` | `WorkerIdOutOfRange(UInt64)` or `ClockRegressed(UInt64)` or `ClockBeforeEpoch(UInt64)` | Error type implementing `Display`, `Debug`, `PartialEq`, and `Eq`. |

### Snowflake example

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut gen = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = gen.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert_eq(parts.worker_id(), 7_u64);
    assert_eq(parts.sequence(), 0_u64);
}
```

## Security boundary: an identifier is not a secret

:::warning{title="Entropy sources and information leakage"}
- `uuid`, `ulid`, and `nanoid` draw their random bytes directly from the OS CSPRNG via `core.sys.common.random_bytes` and **panic** if kernel entropy is unavailable rather than emitting zero-entropy identifiers.
- `snowflake` draws **zero random entropy** — its output is completely determined by wall-clock time, worker ID, and sequence number.
- `uuid` v7, `ulid`, and `snowflake` embed creation timestamps by design; anyone holding one can read when it was issued (and for `snowflake`, infer worker topology and issuance rate).
- Do not use any `core.id` format as a cryptographic key, MAC, or password-reset secret. Use [`core.random.secure`](/docs/stdlib/random) for secret material, [`core.hash`](/docs/stdlib/hash) for content addressing, and [`core.mac`](/docs/stdlib/mac) for authenticated tags.
:::

## Per-module status

| File | Status | Notes |
| --- | --- | --- |
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) and [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — `Uuid.parse`, `from_bytes`/`to_bytes`, `nil`/`max`, `Display`/`Debug`, ordering, and v4/v7 generation covered under the interpreter. |
| `ulid.vr` | **partial** | [core-tests/base/ulid](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) and [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — interpreter covers generation, formatting, parsing, `nil`/`from_bytes`/`to_bytes`, and `Clone`/`Eq`/`Ord`/`Display`/`Debug`; native AOT parity for fixed-array arguments remains tracked. |
| `nanoid.vr` | **partial** | [core-tests/base/nanoid](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) — covers the default URL-safe alphabet, custom length, and UTF-8 alphabet validation. |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — unit, property, integration, and regression suites cover `Snowflake.new` validation, layout constants, `SnowflakeError`, parse/build identity, and `SnowflakeParts` accessors. |

## See also

- [`core.random`](/docs/stdlib/random) — OS CSPRNG bytes (`secure`) vs reproducible PRNGs (`deterministic`).
- [`core.hash`](/docs/stdlib/hash) — cryptographic and fast hashing for content addressing.
- [`core.mac`](/docs/stdlib/mac) — keyed message authentication codes.
- [`core.time`](/docs/stdlib/time) — wall-clock `SystemTime` and monotonic `Instant`.
