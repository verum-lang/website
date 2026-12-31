---
sidebar_position: 6
title: hash — digests, grouped by guarantee
description: checksum / fast / crypto / legacy. The four are not interchangeable, and the mount line says which one you rely on.
status: partial
status_detail: "Pure-Verum implementations across checksum, fast, crypto, and legacy submodules are covered under the interpreter across core-tests/hash/{checksum,fast,legacy,crypto} with IEEE CRC-32, RFC 3720 CRC-32C, FNV, MurmurHash3, XXH64, FIPS 180-4 SHA-1/SHA-2, FIPS 202 SHA-3/SHAKE, and BLAKE3 known-answer vectors; native AOT parity across fixed-array consumers remains tracked."
---

# `core.hash` — hash functions, grouped by the guarantee they give

**Ring 1.5 (`byte-primitive`) — Pure-Verum byte digests without platform or syscall dependencies**

A hash function is chosen by the property you need, and the four
properties below are **not** interchangeable. `core.hash` is split by
guarantee — not by algorithm family or era — so the `mount` line at a
call site states what the caller relies on, and an unsafe substitution
is visible in code review without opening the implementation.

## Choosing a hash family {#choosing-a-hash-family}

| Submodule | Guarantee | Use for | Never use for |
|---|---|---|---|
| `core.hash.checksum` | Detects accidental corruption | Wire and storage integrity against noise | Anything an adversary touches |
| `core.hash.fast` | Fast, well-distributed, non-cryptographic | Hash tables, sketches, sharding, cache keys | Content addressing, dedup, signatures |
| `core.hash.crypto` | Collision- and preimage-resistant | Commitments, signatures, key schedules, content addressing | — |
| `core.hash.legacy` | Cryptographic by design, broken in practice | Only where a wire protocol mandates the exact digest | Any security property |
| [`core.mac`](/docs/stdlib/mac) | Keyed message authentication | Verifying authenticity and integrity with a secret key (HMAC, Poly1305, SipHash) | Unkeyed content addressing or checksums |

## Quick start {#quick-start}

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

## `core.hash.checksum` — `crc32`, `crc32c`

Checksums detect bit flips, truncated writes, and media corruption.
They provide no security property: computing a second input with the
same CRC is straightforward linear algebra. Use only when the threat
model is accidental noise.

### `crc32` — IEEE 802.3 / RFC 1952

Standard reflected polynomial `0xEDB88320` (`POLY`) with pre-XOR
`0xFFFFFFFF` and final XOR `0xFFFFFFFF`, matching zlib, gzip, and PNG.

```verum
mount core.hash.checksum.crc32.{Crc32, POLY, crc32, crc32_continue};

// One-shot
let digest: UInt32 = crc32(b"hello world");

// Streaming with non-destructive peek and continuation
let mut h = Crc32.new();
h.update(b"hello ");
let partial: UInt32 = h.peek();
h.update(b"world");
let final_crc: UInt32 = h.finalize();

// Continue from a previously finalized digest
let continued: UInt32 = crc32_continue(partial, b"world");
assert_eq(continued, final_crc);
```

| Item | Signature | Notes |
|---|---|---|
| `POLY` | `const UInt32 = 0xEDB88320` | IEEE 802.3 reflected polynomial |
| `Crc32.new` | `fn() -> Crc32` | Initializes pre-XOR state `0xFFFFFFFF` |
| `Crc32.from_state` | `fn(s: UInt32) -> Crc32` | Seeds raw internal state (pre-final-XOR) |
| `Crc32.update` | `fn(&mut self, chunk: &[Byte])` | Absorbs bytes into running CRC |
| `Crc32.peek` | `fn(&self) -> UInt32` | Returns finalized XORed value without consuming the accumulator |
| `Crc32.finalize` | `fn(&self) -> UInt32` | Returns final 32-bit digest (`state ^ 0xFFFFFFFF`) |
| `crc32` | `fn(data: &[Byte]) -> UInt32` | One-shot CRC-32 |
| `crc32_continue` | `fn(prev: UInt32, data: &[Byte]) -> UInt32` | Resumes from a previously finalized CRC-32 value |

### `crc32c` — Castagnoli polynomial

Reflected polynomial `0x82F63B78_u32` (`CRC32C_POLYNOMIAL`). Offers
stronger Hamming-distance error detection than IEEE CRC-32 on short
frames; used by SCTP (RFC 4960 §6.8), iSCSI (RFC 7143), ext4/btrfs/XFS,
and cloud object checksums.

```verum
mount core.hash.checksum.crc32c.{Crc32c, CRC32C_POLYNOMIAL, crc32c};

let digest: UInt32 = crc32c(b"123456789"); // 0xE3069283 (RFC 3720)

let mut h = Crc32c.new();
h.update(b"12345");
h.update(b"6789");
let out: UInt32 = h.finalize_into();
assert_eq(out, digest);
```

| Item | Signature | Notes |
|---|---|---|
| `CRC32C_POLYNOMIAL` | `const UInt32 = 0x82F63B78_u32` | Castagnoli reflected polynomial |
| `Crc32c.new` | `fn() -> Crc32c` | Initializes pre-XOR state (`Default`, `Clone`, `PartialEq`, `Eq`, `Debug`) |
| `Crc32c.from_state` | `fn(s: UInt32) -> Crc32c` | Seeds raw internal state (pre-final-XOR) |
| `Crc32c.update` | `fn(&mut self, data: &[Byte])` | Absorbs bytes |
| `Crc32c.peek` | `fn(&self) -> UInt32` | Non-destructive peek at the running finalized checksum |
| `Crc32c.finalize` | `fn(&self) -> UInt32` | Non-consuming finalization |
| `Crc32c.finalize_into` | `fn(self) -> UInt32` | Consuming finalization |
| `crc32c` | `fn(data: &[Byte]) -> UInt32` | One-shot CRC-32C |
| `crc32c_continue` | `fn(previous: UInt32, data: &[Byte]) -> UInt32` | Resumes from a previously finalized CRC-32C value |

## `core.hash.fast` — `fnv`, `murmur3`, `xxhash`

Fast, unkeyed, non-cryptographic hashes for hash tables, cardinality
sketches, sharding, and cache keys.

:::warning{title="Hash-flooding hazard"}
Because these hashes are unkeyed and public, an adversary who controls
keys can trigger deliberate collisions and degrade hash-table lookups
to linear time. Across untrusted boundaries, key the hash with
[`core.mac.hmac`](/docs/stdlib/mac) or seed from
[`core.random.secure`](/docs/stdlib/random).
:::

### `xxhash` — XXH64

Yann Collet's 64-bit hash using a 4-lane accumulator for inputs of at
least 32 bytes and a 3-round avalanche finalizer. Streaming and
one-shot paths produce identical digests.

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let streamed: UInt64 = hasher.finalize();
```

### `murmur3` — MurmurHash3 (32-bit and 128-bit x64)

Wire-compatible with Cassandra `Murmur3Partitioner`, Guava, and Apache
Spark partitioning.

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

`Murmur3Hash128` stores `high: UInt64` and `low: UInt64`, accessible
through `high(&self) -> UInt64` and `low(&self) -> UInt64`, and implements
`Clone`, `PartialEq`, `Eq`, and `Debug`. `Crc32`, `Crc32c`, `Fnv1a32`,
and `Fnv1a64` implement `Default`, `Clone`, `PartialEq`, `Eq`, and `Debug`;
`XxHash64` implements `Default` (seed `0`), `Clone`, and `Debug`.

### `fnv` — FNV-1 and FNV-1a (32-bit and 64-bit)

Table-free Fowler–Noll–Vo hashes with minimal state, suited to short
keys. Prefer FNV-1a (XOR-then-multiply) over FNV-1 unless a wire format
specifically mandates FNV-1.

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

| Item | Signature | Notes |
|---|---|---|
| `FNV_OFFSET_32`, `FNV_PRIME_32` | `UInt32` constants (`0x811C9DC5`, `0x01000193`) | Standard 32-bit FNV basis and prime |
| `FNV_OFFSET_64`, `FNV_PRIME_64` | `UInt64` constants (`0xCBF29CE484222325`, `0x100000001B3`) | Standard 64-bit FNV basis and prime |
| `fnv1_32`, `fnv1a_32` | `fn(data: &[Byte]) -> UInt32` | One-shot 32-bit FNV-1 / FNV-1a |
| `fnv1_64`, `fnv1a_64` | `fn(data: &[Byte]) -> UInt64` | One-shot 64-bit FNV-1 / FNV-1a |
| `Fnv1a32`, `Fnv1a64` | `new()`, `update(&mut self, &[Byte])`, `finalize(&self)` | Streaming FNV-1a hashers |

## `core.hash.legacy` — `sha1`

:::caution{title="Cryptographically broken for collision resistance"}
SHA-1 collision resistance is broken in practice (including chosen-prefix
collisions). Never use `core.hash.legacy.sha1` for digital signatures,
certificates, commitments, or content-addressed deduplication. Use it
only where an external wire protocol mandates SHA-1 bytes (such as the
RFC 6455 WebSocket `Sec-WebSocket-Accept` handshake or legacy Git object
interop).
:::

```verum
mount core.hash.legacy.sha1.{Sha1, SHA1_DIGEST_SIZE, SHA1_BLOCK_SIZE};

let one_shot: [Byte; 20] = Sha1.digest(b"abc");

let mut h = Sha1.new();
h.update(b"ab");
h.update(b"c");
let streamed: [Byte; 20] = h.finalize();
```

| Item | Signature | Notes |
|---|---|---|
| `SHA1_DIGEST_SIZE` | `const Int = 20` | 160-bit digest size |
| `SHA1_BLOCK_SIZE` | `const Int = 64` | 512-bit block size |
| `Sha1.new` | `fn() -> Sha1` | Creates a fresh streaming state (`Default`) |
| `Sha1.fork` | `fn(&self) -> Sha1` | Clones mid-stream state for prefix sharing |
| `Sha1.update` | `fn(&mut self, data: &[Byte])` | Absorbs input bytes |
| `Sha1.finalize` | `fn(mut self) -> [Byte; 20]` | Consumes state and returns 20-byte digest |
| `Sha1.digest` | `fn(data: &[Byte]) -> [Byte; 20]` | One-shot SHA-1 |

## `core.hash.crypto` — the collision-resistant digests {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="Backend verification scope"}
Under the VBC interpreter, `core-tests/hash/{checksum,fast,legacy,crypto}`
verify CRC-32, CRC-32C, FNV, MurmurHash3, XXH64, SHA-1, SHA-256, SHA-384,
SHA-512, SHA3-256, SHA3-512, SHAKE128, SHAKE256, and BLAKE3 (keyless,
multi-chunk tree, keyed MAC, KDF, and XOF) against reference vectors.

This does not establish full CAVP certification or native AOT parity across
every consumer; native fixed-array consumers retain
[storage and control-flow limits](/docs/architecture/codegen#storage-of-array-call-results).
Validate each target algorithm and backend separately.
:::

Three collision-resistant hash families ship in pure Verum using
branch-free integer arithmetic with no external C dependencies:

- **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. Default
  for TLS 1.3, signatures, and standard wire digests.
- **SHA-3 and SHAKE** (`sha3`) — FIPS PUB 202 Keccak-f[1600] sponge
  (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Used by
  post-quantum schemes (ML-KEM, ML-DSA, SLH-DSA) and XOF workloads.
- **BLAKE3** (`blake3`) — fast tree-structured hash with keyless,
  keyed MAC, context-binding KDF, and XOF modes.

| Algorithm | Block / rate | Output | Typical use |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | TLS 1.3 HKDF default, signatures, Rekor entry IDs |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Ed25519 internal hash, HKDF-SHA512 |
| SHA3-256 | 136 B (rate) | 32 B | FIPS 202 sponge digest, post-quantum key schedules |
| SHA3-512 | 72 B (rate) | 64 B | FIPS 202 wide sponge digest |
| SHAKE128 / SHAKE256 | 168 B / 136 B (rate) | Arbitrary (XOF) | ML-KEM / ML-DSA matrix and seed expansion |
| BLAKE3 | 64 B | 32 B / arbitrary (XOF) | Content addressing, Merkle commitments, fast streaming |

### SHA-2 API surface

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE, H_INIT, K, digest};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512, compress_block};

// Streaming state
let mut s: Sha256 = Sha256.new();
s.update(b"prefix");

// Fork copies chaining words, byte count, and partial block for prefix sharing
let mut branch = s.fork();
branch.update(b"-a");
let digest_a: [Byte; 32] = branch.finalize();

s.update(b"-b");
let digest_b: [Byte; 32] = s.finalize();

// One-shot
let one_shot: [Byte; 32] = Sha256.digest(b"abc");
```

| Module | Constants | Streaming methods | One-shot / helpers |
|---|---|---|---|
| `core.hash.crypto.sha256` | `BLOCK_SIZE = 64`, `OUTPUT_SIZE = 32`, `H_INIT`, `K` | `Sha256.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 32]` | `Sha256.digest(&[Byte])`, free `digest(&[Byte])` |
| `core.hash.crypto.sha384` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 48` | `Sha384.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 48]` | `Sha384.digest(&[Byte])`, free `digest(&[Byte])` |
| `core.hash.crypto.sha512` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 64` | `Sha512.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 64]` | `Sha512.digest(&[Byte])`, free `digest(&[Byte])`, `compress_block(&mut [UInt64; 8], &[Byte; 128])` |

`Sha384` reuses `core.hash.crypto.sha512`'s internal `compress_words_buf`
and `compress_words_slice` helpers with FIPS 180-4 §5.3.4 initial values
and truncates the output to 48 bytes.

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

### Standard SHA-2 test vectors

Reference FIPS 180-4 expected outputs for self-checking (not a claim of
full CAVP certification across every backend):

| Input | SHA-256 output (hex) |
|---|---|
| `""` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| Input | SHA-384 output (hex) |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| Input | SHA-512 output (hex) |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

---

## SHA-3 and SHAKE (FIPS PUB 202)

`core.hash.crypto.sha3` implements the Keccak-f[1600] sponge in pure
Verum for fixed-length digests (`Sha3_256`, `Sha3_512`) and
extendable-output functions (`Shake128`, `Shake256`).

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
    SHA3_256_RATE, SHA3_256_OUTPUT_SIZE,
    SHA3_512_RATE, SHA3_512_OUTPUT_SIZE,
    SHAKE128_RATE, SHAKE256_RATE,
};

// One-shot fixed-length digests (array or List<Byte>)
let d256: [Byte; 32] = sha3_256(b"abc");
let d256_list: List<Byte> = Sha3_256.digest_list(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// Streaming SHA3-256
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update_byte(0x77_u8);
let out_list: List<Byte> = s.finalize_list();

// Extendable-output (XOF) via SHAKE256
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_byte: Byte = xof.squeeze_byte();
let mut buf: List<Byte> = List.new();
xof.squeeze_into(&mut buf, 64);

// One-shot XOF
let derived: List<Byte> = Shake256.xof(b"domain-seed", 64);
```

| Type / Function | API | Notes |
|---|---|---|
| `Sha3_256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `finalize(mut self) -> [Byte; 32]`, `finalize_list(&mut self) -> List<Byte>`, `digest(&[Byte]) -> [Byte; 32]`, `digest_list(&[Byte]) -> List<Byte>` | Rate `SHA3_256_RATE` (136 B), output `SHA3_256_OUTPUT_SIZE` (32 B) |
| `Sha3_512` | Same surface with `[Byte; 64]` output | Rate `SHA3_512_RATE` (72 B), output `SHA3_512_OUTPUT_SIZE` (64 B) |
| `Shake128`, `Shake256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `squeeze(&mut self, out_len: Int) -> List<Byte>`, `squeeze_into(&mut self, dst: &mut List<Byte>, out_len: Int)`, `squeeze_byte(&mut self) -> Byte`, `xof(data: &[Byte], out_len: Int) -> List<Byte>` | Rates `SHAKE128_RATE` (168 B) and `SHAKE256_RATE` (136 B) |
| Free shorthands | `sha3_256`, `sha3_512`, `shake128`, `shake256` | Module-level wrappers over `.digest` and `.xof` |

Calling `update` or `update_byte` on a `Shake128` or `Shake256`
instance after squeezing has begun panics.

---

## BLAKE3 {#blake3}

BLAKE3 provides a single 7-round tree-structured compression primitive
supporting three domain-separated modes (keyless digest, keyed MAC, and
context-binding KDF) plus arbitrary-length XOF output.

### Choosing BLAKE3 vs SHA-2

| Property | BLAKE3 | SHA-2 |
|---|---|---|
| Tree-structured compression | Yes | No |
| Native keyed-hash MAC mode | Yes (`blake3_keyed`) | Requires HMAC wrapper |
| Native context-binding KDF | Yes (`blake3_derive_key`) | Requires HKDF wrapper |
| Extendable output (XOF) | Yes (`finalize_xof`) | No |
| FIPS 180-4 / TLS 1.3 ciphersuites | No | Yes |

### API surface

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// One-shot keyless hash
let h: [Byte; 32] = blake3(b"hello world");

// Keyed-hash (MAC mode)
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// Context-binding KDF
let ctx = Text.from("my-app v1 token-signing");
let subkey: [Byte; 32] = blake3_derive_key(&ctx, &master_key);

// Streaming
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let digest: [Byte; 32] = s.finalize();

// XOF — arbitrary-length output into a slice or freshly allocated List<Byte>
let mut xof = Blake3.new();
xof.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
xof.finalize_xof(&mut output);

let mut xof2 = Blake3.default();
xof2.update(seed);
let derived_bytes: List<Byte> = xof2.finalize_xof_list(64);
```

| Mode | Constructor | Domain separation | Use case |
|---|---|---|---|
| Keyless digest | `Blake3.new()` | Default IV | Content addressing, Merkle trees, generic digest |
| Keyed MAC | `Blake3.new_keyed(key: &[Byte; 32])` | `KEYED_HASH` flag | Authenticated tags |
| Key derivation | `Blake3.new_derive_key(context: &Text)` | `DERIVE_KEY_*` flags | Independent sub-keys per context string |

Constants: `BLOCK_SIZE = 64`, `CHUNK_SIZE = 1024`, `OUTPUT_SIZE = 32`,
`KEY_LEN = 32`. The low-level compression function is also exposed as
`compress_reference`.

### Implementation {#backend-dispatch}

`core.hash.crypto.blake3` runs a single sequential pure-Verum
implementation over 1024-byte chunks and balanced parent merges using
constant-time `UInt32` arithmetic. Identical pure-Verum code executes
under both the VBC interpreter and the native AOT backend without
external C or SIMD library dependencies.

### Side-channel notes

- **MAC tag verification:** When using `blake3_keyed` as a MAC, always
  compare tags with
  [`core.subtle.constant_time.constant_time_eq`](/docs/stdlib/subtle),
  never `==`.
- **Length extension:** SHA-256 and SHA-512 are Merkle–Damgård hashes
  and are vulnerable to length-extension if misused as
  `hash(key || msg)`. Always use [`core.mac.hmac`](/docs/stdlib/mac)
  for keyed SHA-2 authentication. (SHA-3, SHAKE, and BLAKE3 are immune
  to length extension by construction.)

## Status & file layout

| File | Status | Role |
|---|---|---|
| `core/hash/checksum/crc32.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — CRC-32 / IEEE 802.3 checksum |
| `core/hash/checksum/crc32c.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — CRC-32C / Castagnoli checksum (RFC 3720) |
| `core/hash/fast/fnv.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — FNV-1 and FNV-1a (32-bit and 64-bit, one-shot and streaming) |
| `core/hash/fast/murmur3.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — MurmurHash3 (32-bit and 128-bit x64) |
| `core/hash/fast/xxhash.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — XXH64 fast non-cryptographic hash |
| `core/hash/crypto/sha256.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-384 (FIPS 180-4, shares `sha512.compress_block`) |
| `core/hash/crypto/sha512.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-512 (FIPS 180-4, exposes `compress_block`) |
| `core/hash/crypto/sha3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA3-256, SHA3-512, SHAKE128, SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — BLAKE3 (keyless, keyed, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | **partial** | [core-tests/hash/legacy](https://github.com/verum-lang/verum/tree/main/core-tests/hash/legacy) — SHA-1 (legacy wire compatibility only) |

## See also

- [`core.mac`](/docs/stdlib/mac) — keyed HMAC-SHA-{1, 256, 384, 512} and Poly1305
- [`core.subtle`](/docs/stdlib/subtle) — `core.subtle.constant_time.constant_time_eq` and volatile zeroization
- [`core.security.kdf`](/docs/stdlib/security/kdf) — HKDF, PBKDF2, and Argon2id key derivation
- [`core.random`](/docs/stdlib/random) — CSPRNG and seeded PRNG generators
- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4), [FIPS PUB 202](https://doi.org/10.6028/NIST.FIPS.202), and [BLAKE3 specification](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
