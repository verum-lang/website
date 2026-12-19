---
sidebar_position: 6
title: hash — digests, grouped by guarantee
description: checksum / fast / crypto / legacy. The four are not interchangeable, and the mount line says which one you rely on.
status: unverified
---

# `core.hash` — hash functions, grouped by the guarantee they give

A hash function is chosen by the property you need, and the four
properties below are **not** interchangeable. This module is split by
guarantee — not by algorithm family, not by era — so the `mount` line
at a call site already states what the caller relies on, and a wrong
choice is visible in review without opening the file.

| module | guarantee | use for | never use for |
|---|---|---|---|
| `core.hash.checksum` | detects ACCIDENTAL corruption | wire/storage integrity against noise | anything an attacker touches |
| `core.hash.fast` | fast, well-distributed, NON-cryptographic | hash tables, sketches, sharding, cache keys | content addressing, dedup, signatures |
| `core.hash.crypto` | collision- and preimage-resistant | commitments, signatures, key schedules, content addressing | — |
| `core.hash.legacy` | cryptographic by design, BROKEN in practice | only where a wire protocol mandates the bytes | any security property |

Keyed authentication is not a hash — see [`core.mac`](/docs/stdlib/mac).

## `core.hash.checksum` — crc32, crc32c

Checksums detect bit flips, truncated writes and bad sectors. They give
no security property at all: producing a second input with the same CRC
is a linear-algebra exercise, not an attack. Use when the adversary is
noise.

## `core.hash.fast` — fnv, murmur3, xxhash

Fast, unkeyed, non-cryptographic. The right default for hash tables,
cardinality sketches, sharding and cache keys.

**The one hazard:** these are unkeyed and their internals are public, so
an adversary who chooses inputs can compute collisions and degrade a
hash table to a list — an algorithmic-complexity denial of service. When
inputs cross a trust boundary, key the hash with
[`core.mac.hmac`](/docs/stdlib/mac), or seed the sketch from
[`core.random.secure`](/docs/stdlib/random).

## `core.hash.legacy` — sha1

Nothing here is a free choice. SHA-1's collision resistance is dead
(SHAttered, 2017; chosen-prefix collisions since 2020). Preimage
resistance still stands, which is why RFC 6455 may keep using it: the
WebSocket accept-key is a handshake echo that derives no security
property from the digest. Never use SHA-1 for signatures, certificates,
commitments or deduplication.

## `core.hash.crypto` — the collision-resistant digests

:::caution{title="SHA-256 validation is backend-specific"}

On macOS arm64, an ordinary interpreter `Sha256.digest` call completes and
matches every expected digest byte for a known-answer input spanning a block.
This exercises updates, compression, padding and finalization in the
[`Sha256` implementation](https://github.com/verum-lang/verum/blob/main/core/hash/crypto/sha256.vr),
including its inferred `UInt64.to_be_bytes()` length conversion.

This result does not establish full algorithm conformance, other hash
implementations or native digest execution. Native array consumers retain
[storage and control-flow limits](/docs/architecture/codegen#storage-of-array-call-results).
Focused LLVM/JIT conversion checks do not validate a complete AOT digest
program. Each algorithm and backend needs its own validation.

:::

Three hash families ship as first-class primitives:

* **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. The
  TLS 1.3 default, signature ecosystems, and standard wire digests.
* **SHA-3 & SHAKE** (`sha3`) — FIPS PUB 202 Keccak-f[1600] sponge
  (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Used by
  post-quantum schemes (ML-KEM, ML-DSA, SLH-DSA) and XOF workloads.
* **BLAKE3** (`blake3`) — modern fast hash with three modes
  (keyless / keyed / context-binding KDF) and an extendable-output
  XOF mode. Default for content addressing, modern Merkle
  commitment, fast streaming.

| Variant | Block / rate size | Output size | Typical use |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | TLS 1.3 HKDF default, most signatures, checksums, Rekor v1 entry IDs |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384` suite, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Ed25519 internal hash, HKDF-SHA512, wide-output variants |
| SHA3-256 | 136 B (rate) | 32 B | FIPS 202 sponge digest, post-quantum key schedules |
| SHA3-512 | 72 B (rate) | 64 B | FIPS 202 wide sponge digest |
| SHAKE128 / SHAKE256 | 168 B / 136 B (rate) | arbitrary (XOF) | ML-KEM / ML-DSA matrix and seed expansion |
| BLAKE3 | 64 B | 32 B (default) / arbitrary (XOF) | content addressing, IPFS CIDv1, Merkle commitment, fast streaming |

All variants are natively constant-time and route hot-path
compression through `@intrinsic` so SIMD / hardware-acceleration
backends activate at link time (`@cfg(feature = "crypto-accel")`
binds SHA-NI / ARMv8 SHA-2 Crypto Extensions for SHA-2; BLAKE3
selects between the BLAKE3-team upstream / NEON / AVX2 / AVX-512
backends per the runtime feature-flag set).

## API surface

### Type + constructors

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512};

// Streaming state
let mut s: Sha256 = Sha256.new();

// One-shot
let digest: [Byte; 32] = Sha256.digest(data);
```

### Streaming operations

Use `update` to feed bytes and `finalize` to consume a streaming state.
For SHA-256, `fork()` copies the chaining words, byte count and partial block.
When several messages share a prefix, absorb it once and fork before appending
each suffix. Finalizing one branch leaves the others available.
The known-answer program checks both digests after a fork inside a block.
[SHA-256 fork test](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr).

### Size constants

```verum
core.hash.crypto.sha256.BLOCK_SIZE   // 64
core.hash.crypto.sha256.OUTPUT_SIZE  // 32

core.hash.crypto.sha384.BLOCK_SIZE   // 128 (inherited from SHA-512)
core.hash.crypto.sha384.OUTPUT_SIZE  // 48

core.hash.crypto.sha512.BLOCK_SIZE   // 128
core.hash.crypto.sha512.OUTPUT_SIZE  // 64
```

### Low-level compression primitive (SHA-512)

Exposed for SHA-384, SHA-512/256, and any other SHA-512-based scheme
that shares the compression function:

```verum
public fn compress_block(
    h: &mut [UInt64; 8],
    block: &[Byte; 128],
);
```

## Basic usage

### One-shot hash

```verum
mount core.hash.crypto.sha256.{Sha256};

fn example_one_shot() {
    let data = b"The quick brown fox jumps over the lazy dog";
    let digest: [Byte; 32] = Sha256.digest(data);
    // digest == d7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592
}
```

### Streaming (for large inputs)

```verum
fn hash_file<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Ok(s.finalize())
}
```

### SHA-512 for wider outputs

```verum
mount core.hash.crypto.sha512.{Sha512};

fn pbkdf2_wide_key(password: &[Byte], salt: &[Byte]) -> [Byte; 64] {
    // Suppose you want a 512-bit key for deriving two 256-bit sub-keys.
    Sha512.digest(&concat(password, salt))
}
```

## Algorithm details

### SHA-256 (FIPS 180-4 §6.2)

- Processes 512-bit (64-byte) blocks.
- 64 rounds per block.
- Eight 32-bit working registers (H[0..8]).
- Big-endian serialisation for the final digest.
- Initial H values — first 32 bits of fractional parts of square
  roots of the first 8 primes (2..19).
- Round constants K[0..64] — first 32 bits of fractional parts of
  cube roots of the first 64 primes.

### SHA-512 (FIPS 180-4 §6.4)

- Processes 1024-bit (128-byte) blocks.
- 80 rounds per block.
- Eight 64-bit working registers.
- 128-bit length field in the padding (carry-propagation across
  `length_hi` + `length_lo` in the stream state).

### SHA-384 (FIPS 180-4 §5.3.4)

Identical compression to SHA-512, differing only in:

- The initial H values (FIPS §5.3.4, taken from fractional parts of
  square roots of primes 23..53).
- The final output is truncated to H[0..6] (384 bits = 48 bytes).

The `sha384.vr` module is therefore a thin streaming wrapper that
reuses `sha512.compress_block` directly.

## Test vectors

The tables below give standard expected outputs for checking an
implementation. They do not establish that every variant and backend has
passed a complete FIPS or NIST CAVP conformance run.

| Input | SHA-256 output (hex) |
|---|---|
| `""` (empty) | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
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

VCS discharge: `vcs/specs/L1-core/security/sha2_kat.vr` (shape) and
CAVP-driven runs under `L1-core/security/run/` (byte-exact).

---

## SHA-3 and SHAKE (FIPS PUB 202)

`core.hash.crypto.sha3` implements the Keccak-f[1600] sponge in pure Verum for
fixed-length digests (`Sha3_256`, `Sha3_512`) and extendable-output functions
(`Shake128`, `Shake256`). Each hasher supports streaming `update` / `update_byte`
and prefix sharing via `fork()`.

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
};

// One-shot fixed-length digests
let d256: [Byte; 32] = sha3_256(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// Streaming SHA3-256
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update(b"world");
let digest: [Byte; 32] = s.finalize();

// Extendable-output (XOF) via SHAKE256
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_64: List<Byte> = xof.squeeze(64);
```

Rate and output constants: `SHA3_256_RATE` (136), `SHA3_256_OUTPUT_SIZE` (32),
`SHA3_512_RATE` (72), `SHA3_512_OUTPUT_SIZE` (64), `SHAKE128_RATE` (168), and
`SHAKE256_RATE` (136). Calling `update` or `update_byte` on a `Shake128` or
`Shake256` instance after squeezing panics.

---

## BLAKE3

BLAKE3 (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020) is the
modern fast hash. Three modes from a single primitive, parallelisable
tree-structured compression, optional XOF for arbitrary output length.

### When to choose BLAKE3 over SHA-2

| Property | BLAKE3 | SHA-2 |
|---|---|---|
| Throughput (modern x86 + AVX-512) | 2–4 GiB/s/core | 0.5–1.5 GiB/s/core (with SHA-NI) |
| Throughput (ARM NEON) | 1–2 GiB/s/core | ~1 GiB/s/core |
| Tree-structured (parallel) | ✓ | ✗ |
| Keyed-hash mode (replaces HMAC) | ✓ | needs HMAC wrapper |
| Context-binding KDF | ✓ (`derive_key`) | needs HKDF wrapper |
| Extendable output (XOF) | ✓ | ✗ |
| FIPS 180-4 / NIST | ✗ | ✓ |
| TLS 1.3 ciphersuite ID | ✗ | ✓ |

Use BLAKE3 for content addressing, modern Merkle commitment, fast
streaming. Use SHA-2 where FIPS / NIST / TLS 1.3 mandates.

### API surface

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// One-shot keyless hash.
let h: [Byte; 32] = blake3(b"hello world");

// Keyed-hash (MAC mode) — replaces HMAC-BLAKE2.
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// Context-binding KDF — independent sub-keys per usage tag.
let subkey: [Byte; 32] = blake3_derive_key(
    &"my-app v1 token-signing".into(),
    &master_key,
);

// Streaming.
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let h: [Byte; 32] = s.finalize();

// XOF — arbitrary-length output.
let mut s = Blake3.new();
s.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
s.finalize_xof(&mut output);
```

### Three modes — domain separation

The three modes share a single compression function and differ only
in the **flag byte** mixed into the IV:

| Mode | Constructor | Domain flag | Use case |
|---|---|---|---|
| keyless hash | `Blake3.new()` | (none) | content addressing, generic digest |
| keyed hash | `Blake3.new_keyed(&key32)` | `KEYED_HASH` | MAC; replaces HMAC-BLAKE2 |
| derive_key | `Blake3.new_derive_key(&context_text)` | `DERIVE_KEY_*` | KDF; replaces HKDF for BLAKE3-pinned schemes |

The flag-byte separation guarantees that
`blake3(x) ≠ blake3_keyed(k, x) ≠ blake3_derive_key(ctx, x)` for any
input — using the wrong mode for a given key is structurally
detectable.

### Tree structure

Input is split into 1024-byte **chunks**. Each chunk processes 16
× 64-byte blocks via the compression function and produces a 32-byte
chunk-CV (chaining value). Adjacent chunk-CVs merge pairwise via a
**parent compression** call into a parent-CV; the tree is balanced
with the Bao-style canonical layout. `finalize` walks the right edge
producing the 32-byte root digest (or, in XOF mode, an
indefinitely-long stream).

Trees are *parallelisable*: independent chunks compress in parallel,
and the merge pass is a logarithmic fold.

### Backend dispatch

Hot loops route through `@intrinsic("verum.crypto.blake3_*")`:

* `verum.crypto.blake3_compress` — single-block compression
  function. Backend choice (BLAKE3-team upstream / NEON / AVX2 /
  AVX-512) is selected by the runtime feature-flag set at link time.
* `verum.crypto.blake3_compress_chunks` — process N consecutive
  chunks in parallel (uses SIMD lanes for chunk-level parallelism).
* `verum.crypto.blake3_compress_parents` — same shape for the
  merge pass.
* `verum.crypto.blake3_finalize_xof` — extract `n` bytes from XOF
  state.

When no backend feature flag is selected, a pure-Verum reference
path (`compress_reference`) provides correctness. Reference
throughput is ~150–400 MB/s on modern x86-64; sufficient for
handshakes / per-message hashing but not for bulk hashing.
Production deployments should always enable an accelerated backend.

### Constants

```verum
core.hash.crypto.blake3.BLOCK_SIZE   // 64
core.hash.crypto.blake3.CHUNK_SIZE   // 1024
core.hash.crypto.blake3.OUTPUT_SIZE  // 32
core.hash.crypto.blake3.KEY_LEN      // 32
```

### Constant-time / side-channels

BLAKE3's compression is by construction free of secret-data-dependent
branches and memory accesses (all-arithmetic mixing on UInt32). The
implementation respects this property; pair the *output comparison*
site with `core.subtle.constant_time_eq` when using BLAKE3 as
a MAC (`keyed_hash`).

### Reference

* BLAKE3 specification, "BLAKE3: one function, fast everywhere",
  O'Connor / Aumasson / Neves / Wilcox-O'Hearn, 2020-01-09.
  [github.com/BLAKE3-team/BLAKE3-specs](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
* IETF draft-aumasson-blake3-01 (informational).

## Performance

Reference throughput (pure Verum, no acceleration):

| Platform | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 (Zen 4, 4.5 GHz) | ~300 MB/s | ~200 MB/s |
| ARM Neoverse N1 | ~200 MB/s | ~150 MB/s |

Accelerated (`@cfg(feature = "crypto-accel")`):

| Platform | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 with SHA-NI | ~3 GB/s | — (no HW accel in SHA-NI) |
| x86_64 with AVX-512 | ~2.5 GB/s | ~2 GB/s |
| ARMv8 FEAT_SHA2 | ~4 GB/s | ~2 GB/s |

Use streaming `update` for inputs that don't fit comfortably in
memory; the one-shot `digest` convenience allocates zero extra
buffers beyond the input slice.

## Side-channel notes

- **Timing safety.** The reference implementation is branch-free
  over input bytes: the round loop has a fixed iteration count,
  and no table lookups are indexed by secret data (all bit-ops and
  fixed-index H[] / K[] accesses).

- **Length-extension.** SHA-256 and SHA-512 are Merkle-Damgård
  hashes and thus vulnerable to length-extension attacks if used
  directly as a keyed MAC (`hash(key || message)`). This is NOT a
  defect of the hash — it's a protocol error. For authentication,
  always use [`core.mac.hmac`](/docs/stdlib/mac)
  which is designed to resist length-extension.

- **Collision resistance.** SHA-256 is still cryptographically
  collision-resistant; public pre-image and second-preimage attacks
  remain out of reach. SHA-1 is deprecated for signatures but
  remains available in `core.hash.legacy.sha1` for protocols
  that require it (Git SHA-1, legacy HMAC-SHA1 in TOTP, etc.).

## Relation to other modules

- [`core.mac.hmac`](/docs/stdlib/mac) uses SHA-2
  as its compression function.
- [`core.security.kdf.hkdf`](/docs/stdlib/security/kdf) builds on
  HMAC-SHA-{256, 384, 512}.
- [`core.net.tls`](/docs/stdlib/net/tls/) uses SHA-256/SHA-384 in
  the TLS 1.3 key schedule and the transcript hash.

## File layout

| File | Role |
|---|---|
| `core/hash/checksum/crc32.vr` | CRC-32 / IEEE 802.3 — non-cryptographic checksum |
| `core/hash/checksum/crc32c.vr` | CRC-32C / Castagnoli — non-cryptographic checksum |
| `core/hash/fast/fnv.vr` | FNV-1 and FNV-1a (32-bit and 64-bit) — fast non-cryptographic hash |
| `core/hash/fast/murmur3.vr` | MurmurHash3 (32-bit and 128-bit) — fast non-cryptographic hash |
| `core/hash/fast/xxhash.vr` | XXH64 — fast non-cryptographic hash |
| `core/hash/crypto/sha256.vr` | SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | SHA-384 (FIPS 180-4, shares `sha512.compress_block`) |
| `core/hash/crypto/sha512.vr` | SHA-512 (FIPS 180-4, exposes `compress_block`) |
| `core/hash/crypto/sha3.vr` | SHA3-256, SHA3-512, SHAKE128, SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | BLAKE3 (keyless digest, keyed MAC, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | SHA-1 (legacy wire compatibility only) |

Module umbrellas live at `core/hash/mod.vr` and `core/hash/{checksum,fast,crypto,legacy}/mod.vr`.

## `crc32` — non-cryptographic checksum

Packaged alongside the SHA-2 family because it is a byte-oriented
digest, but **this is not a cryptographic hash** — adversaries can
trivially reproduce any target checksum. Use SHA-256 or HMAC when
the integrity check must be tamper-resistant.

```verum
mount core.hash.checksum.crc32.{Crc32, crc32, crc32_continue};

// one-shot
let digest: UInt32 = crc32(b"hello world");

// streaming
let mut h = Crc32.new();
h.update(chunk1);
h.update(chunk2);
let digest: UInt32 = h.finalize();
```

Standard IEEE 802.3 / RFC 1952 (gzip) polynomial 0xEDB88320 with
reflected input, reflected output, pre-XOR `0xFFFFFFFF`, and final
XOR `0xFFFFFFFF`. Matches zlib's `crc32`, the `crc32` CLI, Python's
`binascii.crc32`, and Rust's `crc32fast.hash`.

## `crc32c` — Castagnoli polynomial

```verum
mount core.hash.checksum.crc32c.{Crc32c, crc32c};
let digest: UInt32 = crc32c(b"123456789");   // 0xE3069283 (RFC 3720)
```

Reflected polynomial `0x82F63B78` (Castagnoli). Better error-
detection properties than CRC-32/IEEE over 27..127-bit payloads
(Koopman & Chakravarty 2004). Used by SCTP (RFC 4960 §6.8),
iSCSI data digest (RFC 7143 §10.4.3), ext4/btrfs/f2fs/XFS
filesystems, Google Cloud Storage object checksums. SSE4.2 /
ARMv8 CRC32C hardware instructions can accelerate ~10× behind
a follow-up intrinsic.

## `xxhash` — XXH64 fast non-crypto hash

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let h: UInt64 = hasher.finalize();
```

Yann Collet's XXH64. The non-crypto speed champion: ~3 GB/s in
pure Verum (4-lane parallel accumulator for inputs ≥ 32 bytes;
seed + PRIME64_5 for smaller inputs; final 3-round avalanche).
Streaming output always equals one-shot — the `update` /
`finalize` path buffers tails identically.

Used by Facebook RocksDB blob-file integrity, LZ4 frame-format
content checksums, ClickHouse analytics column hashing, Redis
rax, Ceph. **Not** cryptographic — adversarial inputs trivially
collide.

## `murmur3` — MurmurHash3 (32-bit + 128-bit)

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

let h32: UInt32 = murmur3_32(key_bytes, seed);

let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed);
// { high: UInt64, low: UInt64 }
```

Austin Appleby 2011. Wire-compatible with Cassandra
Murmur3Partitioner, Guava `Hashing.murmur3_*`, Apache Spark
partitioning, Apache Commons Codec, Rust `fastmurmur3`. Two
variants — 32-bit for hash tables, 128-bit (x64 variant) when
birthday collisions at scale matter.

Same "not cryptographic" caveat as XXH64 — partition keys,
BloomFilter fingerprints, dedup fingerprints only. Use SHA-256
or HMAC against untrusted peers.

## `fnv` — FNV-1 and FNV-1a (32-bit + 64-bit)

```verum
mount core.hash.fast.fnv.{fnv1_32, fnv1a_32, fnv1_64, fnv1a_64};

let h32: UInt32 = fnv1a_32(b"short-key");
let h64: UInt64 = fnv1a_64(b"short-key");
```

Fowler–Noll–Vo non-cryptographic hashes with zero lookup tables and
minimal startup overhead, suited to short keys and compact targets.
Prefer `fnv1a_*` (XOR-then-multiply) over `fnv1_*` unless a wire
format specifically requires FNV-1.

## References

- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4) — Secure Hash Standard
- [RFC 6234](https://datatracker.ietf.org/doc/html/rfc6234) — informational SHA-2
- [NIST CAVP test vectors](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program)
