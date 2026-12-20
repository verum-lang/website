---
sidebar_position: 10
title: id — unique identifiers
description: UUID, ULID, NanoID and Snowflake. Not primitives of the language — they read a clock and draw entropy.
status: partial
---

# `core.id` — unique identifiers

Generators for identifiers that must not collide.

They lived in `core/base/` until the stdlib's ring law measured the
consequence: `base` is ring 0, the language's own vocabulary, and these
modules mount `core.time.system_time` (ring 2). `core.base.snowflake`
was claiming that a Snowflake ID is a primitive of the LANGUAGE,
alongside `Maybe` and `Result`. It is not — it is a timestamp, a machine
id and a sequence number.

| module | shape |
|---|---|
| `core.id.uuid` | RFC 9562 UUIDs |
| `core.id.ulid` | lexicographically sortable, timestamp-prefixed (Crockford base32) |
| `core.id.nanoid` | short, URL-safe, entropy only — 21 chars, 126 bits |
| `core.id.snowflake` | 64-bit: timestamp + machine + sequence |

## NanoID alphabets

`generate_with_alphabet(alphabet, n)` accepts a UTF-8 byte slice with up to 256 symbols. Each sampled symbol is one whole Unicode scalar. With the alphabet `é` and a requested length of four, the result is `éééé`. A malformed or oversized alphabet causes a panic before the generator requests entropy. An empty alphabet or a nonpositive requested length returns empty text.

## ULID text format

`Ulid.parse` and `parse` read the same 26 Crockford Base32 digits. Both accept lowercase input and the aliases I and L for 1 and O for 0. The first digit must decode to 0 through 7. A larger value returns `UlidError.Overflow`. The formatter emits uppercase digits with the timestamp followed by all ten entropy bytes in network order. [ULID specification](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

```verum
mount core.id.ulid.{Ulid, UlidError};

fn main() {
    let value = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert(value.timestamp_ms() == 0x0123456789ab);
    assert(value.to_text().eq("014D2PF2DB20S58XMRQBEFW492"));
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));
}
```

## UUID ordering

`Uuid` implements `Clone`, `Eq`, and `Ord`. Comparison examines the 16 network-order bytes lexicographically. For example, `7fffffff-ffff-ffff-ffff-ffffffffffff` sorts before `80000000-0000-0000-0000-000000000000`. The same order applies when UUIDs identify sources in a MySQL GTID set.

## Snowflake decoding

`parse(id, epoch_ms)` decodes a 64-bit Snowflake identifier into a `SnowflakeParts` value whose fields are private. Callers inspect the decoded components through the public read-only accessors `parts.timestamp_ms()`, `parts.worker_id()`, and `parts.sequence()`; direct field reads or mutations fail visibility checking (`E202`). `SnowflakeParts` implements `PartialEq`, `Eq`, and `Debug`.

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut generator = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = generator.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);
    let again = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert(parts.worker_id() == 7_u64);
    assert(parts.sequence() == 0_u64);
    assert(parts == again);
}
```

## An identifier is not a secret

All four draw from [`core.random.secure`](/docs/stdlib/random), so the
entropy is sound. That is a property of the GENERATOR, not of the
format: `ulid` and `snowflake` embed a timestamp by design and reveal
their creation time to anyone holding one. If you need a value an
observer cannot correlate, `nanoid` carries no structure — or draw the
bytes yourself.

None of these is a hash. For content addressing see
[`core.hash.crypto`](/docs/stdlib/hash); for a keyed tag see
[`core.mac`](/docs/stdlib/mac).

## Per-module status

| file | status | detail |
|---|---|---|
| `uuid.vr`            | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse` and `Uuid.from_bytes` are stable.  |
| `ulid.vr` | **partial** | `Ulid.new()`, `Ulid.now()` and `generate()` read the system clock and ten bytes of operating-system entropy. Entropy failure stops generation. The interpreter supports generation, formatting, parsing and explicit construction from parts. Native compilation of the fixed-array argument in `Ulid.from_parts` requires support for its argument storage. [ULID conformance tests](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **partial** | [NanoID tests](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) cover the default URL-safe alphabet and length. The custom generator checks its UTF-8 alphabet and samples one character per output position. |
| `snowflake.vr`       | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — unit, property, integration, and regression suites pass under both the interpreter and native AOT. Covered behavior includes `Snowflake.new` validation, the layout constants, the `SnowflakeError` variants and their equality, the parse-then-build identity, and `SnowflakeParts` read-only accessors and equality. |
