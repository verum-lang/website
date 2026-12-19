---
sidebar_position: 8
title: subtle — constant-time ops, zeroization
description: Operations defined by what the machine must NOT do — reveal timing, or elide a wipe.
status: partial
---

# `core.subtle` — operations defined by what must NOT happen

Ordinary code is specified by the value it computes. The operations
here are specified by what must **not** happen while computing it —
which is why an obvious-looking rewrite silently destroys them.

* `constant_time` — comparison and selection whose timing does not
  depend on secret data. `==` on two byte strings exits at the first
  difference, so its running time reveals the length of the correct
  prefix: enough to forge a MAC tag byte by byte.
* `zeroize` — wipes that survive optimisation. A compiler may delete a
  store to memory that is never read again, which is exactly the shape
  of erasing a key before free.

Randomness lives in [`core.random`](/docs/stdlib/random), where the
choice between a CSPRNG (`core.random.secure`) and a reproducible
generator (`core.random.deterministic`) is made explicitly at the mount line.

Two small primitives that every cryptographic program needs live here — using
the naive alternative (regular `==` or a plain clear that dead-store
elimination removes) passes ordinary tests while leaking secrets in production.

## Why these two?

| Need | Naive alternative that fails | What to use |
|---|---|---|
| Compare a secret byte-slice to a user-supplied one | `==` | [`constant_time_eq`](#constant-time-equality) |
| Clear secret bytes or `Text` from memory before drop | `= 0` / plain `memset` | [`secure_zero` / `secure_zero_text`](#zeroise-clearing-secrets-from-memory) |

The theme: each alternative looks right, runs in tests, but leaks
secrets in production when subjected to practical attacks.

---

## Constant-time equality

### The problem

Suppose you're verifying an HMAC tag attached to a request. The
naive check:

```verum
if received_tag == expected_tag {
    accept();
} else {
    reject();
}
```

On modern CPUs, `==` on byte slices short-circuits on the first
mismatch. The time this function takes is proportional to the
length of the matching prefix:

- 0 matching bytes → ~1 ns.
- 1 matching byte → ~2 ns.
- 2 matching bytes → ~3 ns.
- ...

An attacker measuring response time over many probes learns the
tag byte-by-byte, starting with the first byte and progressing.
A 32-byte MAC (256 bits of security) falls in roughly 32 × 256 = 8192
probes to a remote server — feasible to execute.

This attack is not theoretical. The [Xbox 360 signing-key
recovery](https://www.youtube.com/watch?v=9Jrht_UwA7o), the
[lucky-13 TLS attack](https://en.wikipedia.org/wiki/Lucky_Thirteen_attack),
the [timing attacks on OpenSSL ECDSA](https://eprint.iacr.org/2018/367)
— all use this same class of timing side-channel.

### The fix

`constant_time_eq(a, b)` runs for the same amount of time
regardless of where the first mismatch lies. The implementation:

```verum
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool {
    if a.len() != b.len() { return false; }
    let mut diff: UInt32 = 0;
    let mut i = 0;
    while i < a.len() {
        diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32));
        i = i + 1;
    }
    diff == 0
}
```

Key properties:

1. **No short-circuit.** The loop iterates `a.len()` times no matter
   what.
2. **XOR-accumulation into `diff`.** `diff` is `0` iff every byte
   matched. Reading `diff == 0` at the end is the single point
   where the result leaves the constant-time domain.
3. **Length check is NOT secret.** The attacker already knows the
   length of their probe (they submitted it), so returning early on
   a length mismatch doesn't leak anything they didn't already have.

### API

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_compare,
};

/// Returns true iff the two slices have equal length AND every byte
/// matches. Runtime is O(n) regardless of input content.
@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

/// Three-way comparison (-1 / 0 / +1 like strcmp) — constant-time.
/// Used by MPI compare in big-integer crypto primitives.
@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

The `@verify(constant_time)` attribute is a request to the codegen
backend to **reject** any optimisation that would re-introduce
data-dependent branches or memory accesses. Production builds with
this annotation enforce the constraint at compile time.

### When to use — every time you compare secrets

Always use `constant_time_eq` (never `==`) when:

- Verifying an HMAC / Poly1305 / HKDF output tag.
- Comparing an AEAD tag with a computed value (the AEAD's own
  `decrypt` does this internally; if you wrote your own combined
  crypto, you must too).
- Verifying an ECDSA / Ed25519 / ML-DSA signature's "integer
  components" against an expected pattern.
- Verifying passwords (though *password hashing* like Argon2 is
  more appropriate than HMAC for passwords).
- Checking certificate fingerprints.
- Comparing any cryptographic secret (session key, bearer token, …).

### When NOT to use

- For **non-secret data** — file paths, URLs, header names, protocol
  identifiers. `==` is fine and faster.
- For **length-prefix-validated** opaque blobs where the length is
  itself a secret — in that case first pad inputs to a common size,
  then compare.

### Quick example — signing a cookie

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn verify_cookie(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)    // ⚠ NOT `expected == *tag`
}
```

### Example — verifying an AEAD tag (done for you)

The high-level AEAD APIs (`Aes128Gcm.decrypt`,
`ChaCha20Poly1305.decrypt`) already use `constant_time_eq`
internally. You only need to call it if you're working below the
AEAD layer.

### Algorithm — why `diff == 0` is safe

The `diff == 0` check at the end produces a Bool from a 32-bit
integer. On most CPU architectures, `CMP` + `SETE` compile this to
a single non-branching instruction. On architectures where
the compiler might insert a conditional jump, the
`@verify(constant_time)` attribute causes the codegen to lower to
bit manipulation (`diff |= (diff >> 16); diff |= (diff >> 8); …`)
to stay branch-free.

---

## Zeroise — clearing secrets from memory

### The problem

When a secret-carrying value (a private key, a session key, a
password) goes out of scope, the bytes remain in memory until
something else overwrites them. Paged memory may reach disk via
swap; core dumps may capture it; a post-mortem attacker (forensic
analysis of a seized device) can recover them.

Naive `buf = [0; 32]` doesn't help — a clever optimising compiler
sees that `buf` is never read again and deletes the clear entirely
as "dead store elimination". This has bitten cryptographic code in
every language — OpenSSL had to introduce `OPENSSL_cleanse`,
libsodium has `sodium_memzero`, Rust has the `zeroize` crate.

### The fix

A `zeroise` function that:

1. Writes zeros to memory.
2. Has a compiler-visible side effect preventing DSE.
3. Ideally uses a platform-specific syscall (`explicit_bzero`,
   `memset_s`, `SecureZeroMemory`) when available.

### API — `core.subtle.zeroize`

`core.subtle.zeroize` routes through the `secure_zero` compiler intrinsic,
which lowers to a volatile LLVM `memset` (`llvm.memset.p0.i64(..., i1 true)`).
Because the write is volatile, optimization passes including dead-store
elimination and `MemCpyOpt` preserve it across `-O0` through `-O3` and LTO.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Zero a byte slice via volatile memset. Empty slices are a no-op.
public fn secure_zero(slice: &mut [Byte]);

/// Replace every byte in `text` with NUL while preserving its byte length.
/// Owned storage is wiped with volatile writes; literal-backed or shared
/// storage is replaced with a fresh zero-filled buffer.
public fn secure_zero_text(text: &mut Text);

/// Zero `n` bytes at `ptr` via volatile memset.
/// Safety: `ptr` must be non-null and point to a writable, exclusively
/// accessed region of at least `n` bytes.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Quick example — wiping a temporary key buffer

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text};

fn use_ephemeral_secret() {
    let mut key: [Byte; 32] = derive_session_key();
    authenticate(&key);
    secure_zero(&mut key);

    let mut token = fetch_bearer_token();
    send_header(&token);
    secure_zero_text(&mut token);
}
```

Key invariants and pitfalls:

- **Does not free storage.** `secure_zero` overwrites bytes in place and does
  not deallocate the container. Drop or deallocate the value after wiping.
- **Covers only the supplied buffer.** Copies created before calling
  `secure_zero` or `secure_zero_text` retain their original bytes.
- **Constant-time overwrite.** Every byte of the slice is written without
  data-dependent branches.

### Best practices — defence in depth

- **Short-lived secrets.** Keep keys in scope for as short a time
  as possible. Load from keystore immediately before use, zeroise
  after.
- **No debug-print.** Refuse to `Debug`-format secret types. A
  future `@opaque_debug` attribute will enforce this statically.
- **Hardware keystores.** For long-term keys, the ideal place is
  never in process memory at all — hardware security module (HSM),
  platform KMS, or a TPM-sealed blob decrypted only on use.
- **Avoid Drop-on-panic quirks.** A panic-on-drop can prevent the
  zeroise from running. Prefer [`ScopeGuard`](/docs/stdlib/runtime)
  patterns that zeroise on scope exit regardless.

---

## Relationship to other modules

- [`mac/hmac`](/docs/stdlib/mac) — the HMAC-SHA-2 family.
  Always verify tags with `constant_time_eq`.
- [`aead`](/docs/stdlib/security/aead) — AEAD decrypt already uses
  `constant_time_eq` internally.
- [`random`](/docs/stdlib/random) — cryptographically secure and
  deterministic random generators (`core.random.secure` /
  `core.random.deterministic`).

---

## File layout

| File | Role |
|---|---|
| `core/subtle/mod.vr` | Umbrella module re-exporting `constant_time` and `zeroize` |
| `core/subtle/constant_time.vr` | Timing-safe equality (`constant_time_eq`) and three-way comparison (`constant_time_compare`) |
| `core/subtle/zeroize.vr` | Volatile memory wiping (`secure_zero`, `secure_zero_text`, `secure_zero_bytes`) |

## References

- [Bernstein's timing-attack paper](http://cr.yp.to/antiforgery/cachetiming-20050414.pdf) — the canonical cache-timing attack on AES
- [`libsodium` design principles](https://libsodium.gitbook.io/doc/)
- [Rust `subtle` crate](https://docs.rs/subtle/) — similar constant-time primitives for the Rust ecosystem
