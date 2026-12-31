---
sidebar_position: 8
title: subtle — constant-time ops, zeroization
description: Operations defined by what the machine must NOT do — reveal timing, or elide a wipe.
status: partial
status_detail: "core-tests/subtle/constant_time is stable under the interpreter, and core-tests/subtle/zeroize and core-tests/security/util/constant_time carry partial interpreter coverage (with volatile-memset preservation pinned at the codegen level); core-tests/security/util/zeroize remains unverified and native AOT parity is tracked separately."
---

# `core.subtle` — operations defined by what must NOT happen

**Ring 1.5 (`byte-primitive`) — Side-channel-conscious comparison and volatile memory erasure**

Ordinary code is specified by the value it computes. The primitives in
`core.subtle` are specified by what must **not** happen while computing
it — which is why naive rewrites pass unit tests while leaking secrets
in production.

- `core.subtle.constant_time` — byte-slice equality, UTF-8 `Text`
  equality, and three-way byte-slice comparison structured with
  branchless bit-masking rather than short-circuiting `==`.
- `core.subtle.zeroize` — volatile memory wipes (`secure_zero`,
  `secure_zero_text`, `secure_zero_bytes`) that survive dead-store
  elimination across optimization levels.

Randomness lives in [`core.random`](/docs/stdlib/random), where the
choice between a CSPRNG (`core.random.secure`) and a reproducible
generator (`core.random.deterministic`) is explicit at the mount line.

## Choosing a side-channel-safe primitive {#choosing-a-subtle-primitive}

| Need | Naive alternative that fails | Use instead |
|---|---|---|
| Compare a secret tag or key against untrusted bytes | `==` (exits on first differing byte) | [`constant_time_eq`](#constant-time-equality) |
| Compare secret UTF-8 strings (hex digests, bearer tokens, base64 MACs) | `==` on `Text` (short-circuits on first differing byte) | [`constant_time_eq_text`](#constant-time-equality) |
| Compare big-integer or fixed-length secret byte arrays | Lexicographic `<` / `==` loop | [`constant_time_compare`](#constant-time-equality) |
| Erase secret byte slices or buffers before drop | Plain assignment or non-volatile `memset` (deleted by DSE) | [`secure_zero` / `secure_zero_bytes`](#zeroise-clearing-secrets-from-memory) |
| Erase secret UTF-8 `Text` buffers before drop | Reassigning or letting `Text` drop without wiping | [`secure_zero_text`](#zeroise-clearing-secrets-from-memory) |
| Verify a keyed HMAC or Poly1305 authentication tag | Computing tag and checking with `==` | [`core.mac`](/docs/stdlib/mac) (`verify_hmac_*` / `poly1305_verify` delegate to `constant_time_eq`) |

## Quick start {#quick-start}

```verum
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};
mount core.subtle.zeroize.secure_zero;

fn main() {
    let expected: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    let candidate: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    assert(constant_time_eq(&expected[..], &candidate[..]));
    assert(constant_time_eq_text(&"tok_abc", &"tok_abc"));
    assert(!constant_time_eq_text(&"tok_abc", &"tok_xyz"));

    let mut key: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    secure_zero(&mut key[..]);
    assert_eq(key[0], 0_u8);
    assert_eq(key[3], 0_u8);
}
```

---

## Constant-time equality {#constant-time-equality}

### Why ordinary `==` fails

Comparing two byte slices with `==` short-circuits at the first
mismatch. Execution time scales with the length of the matching prefix,
allowing an attacker who submits repeated probes to recover a secret
MAC tag or token one byte at a time.

### Source-level branchless implementation

`core.subtle.constant_time` avoids secret-dependent branches and
secret-indexed memory lookups at the Verum source level:

- `constant_time_eq(a, b)` checks public lengths first, then loops over
  every byte accumulating `diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32))`
  and tests `diff == 0` once after the loop.
- `constant_time_eq_text(a, b)` delegates directly to
  `constant_time_eq(a.as_bytes(), b.as_bytes())` over the underlying
  UTF-8 byte slices so secret string comparisons share the same
  branchless accumulator.
- `constant_time_compare(a, b)` iterates across every byte of
  equal-length slices and uses the branchless zero-mask
  `let nonzero_mask = (diff | (0 - diff)) >> 63; let zero_mask = !nonzero_mask; diff = diff | (d & zero_mask);`
  so the first non-zero byte difference is latched without branching
  inside the loop; only the final public return value (`-1`, `0`, or
  `1`) is classified at the end.

### API surface

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_eq_text,
    constant_time_compare,
};

@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

@verify(constant_time)
public fn constant_time_eq_text(a: &Text, b: &Text) -> Bool;

@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

| Function | Return | Behavior on unequal lengths |
|---|---|---|
| `constant_time_eq(a: &[Byte], b: &[Byte])` | `Bool` | Returns `false` immediately; length is treated as public |
| `constant_time_eq_text(a: &Text, b: &Text)` | `Bool` | Returns `false` immediately; UTF-8 byte length is treated as public |
| `constant_time_compare(a: &[Byte], b: &[Byte])` | `Int` (`-1`, `0`, `1`) | Compares lengths immediately (`-1` if `a.len() < b.len()`, `1` otherwise) |

:::warning{title="Current codegen boundary for @verify(constant_time)"}
All three functions carry `@verify(constant_time)` in source to document
the intent and use pure-Verum bit-mask algorithms that avoid
secret-dependent branches at the source level. **Automatic
compiler/codegen verification of constant-time machine lowering is not
yet enforced**: LLVM optimization passes are not currently gated or
audited automatically by `@verify(constant_time)` to prove that no
target instruction introduces a secret-dependent branch. Where
hardware-level timing guarantees are critical, inspect the generated
target assembly for your platform and optimization level.
:::

### When to use

Always use `constant_time_eq` (for byte slices) or
`constant_time_eq_text` (for UTF-8 `Text` values) instead of `==` when
comparing:

- HMAC, Poly1305, or BLAKE3-keyed authentication tags (raw bytes, hex,
  or base64).
- Password hashes, bearer tokens, API keys, and session identifiers.
- Certificate fingerprints and signature byte components.

High-level AEAD decryption (`Aes128Gcm.decrypt`, `Aes256Gcm.decrypt`,
`ChaCha20Poly1305.decrypt`) already calls `constant_time_eq`
internally. If lengths themselves are secret, pad both inputs to a
common fixed length before comparing.

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};

fn verify_tag(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)
}

fn verify_bearer_token(expected: &Text, provided: &Text) -> Bool {
    constant_time_eq_text(expected, provided)
}
```

---

## Zeroise — clearing secrets from memory {#zeroise-clearing-secrets-from-memory}

### Why plain zeroing fails

Writing zeros to a buffer just before it goes out of scope is a dead
store: optimizing passes (`DeadStoreElimination`, `MemCpyOpt`) may
elide non-volatile stores completely, leaving keys or plaintext in
process memory, swap, or crash dumps.

### API surface — `core.subtle.zeroize`

`core.subtle.zeroize` routes through the `secure_zero` VBC intrinsic,
which lowers to a volatile LLVM `memset`
(`llvm.memset.p0.i64(..., i1 true)`). Because the write is volatile,
optimization passes across `-O0` through `-O3` and LTO preserve the
overwrite.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Zero a byte slice via volatile memset. Empty slices are a no-op.
public fn secure_zero(slice: &mut [Byte]);

/// Replace every byte in `text` with NUL while preserving byte length.
/// Owned storage is wiped with volatile writes; literal-backed or shared
/// storage is replaced with a fresh zero-filled buffer.
public fn secure_zero_text(text: &mut Text);

/// Zero `n` bytes at `ptr` via volatile memset.
/// Safety: `ptr` must be non-null and point to a writable, exclusively
/// accessed region of at least `n` bytes.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Quick example — wiping ephemeral key material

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

### Invariants and pitfalls

- **Does not deallocate storage.** `secure_zero` overwrites bytes in
  place without freeing the container. Drop or deallocate after wiping.
- **Covers only the supplied buffer.** Any copies cloned earlier retain
  their original bytes; avoid accidental clones of secret buffers.
- **Exclusive access required.** Slice wiping enforces exclusive mutable
  access; `secure_zero_bytes` requires the caller to uphold validity and
  exclusivity for `n` bytes.
- **Short-lived secrets and cleanup on error.** Load key material only
  for the minimal scope needed and wipe along error paths as well as
  normal returns. Avoid printing secret buffers in logs or diagnostics.

## File layout

| File | Role |
|---|---|
| `core/subtle/mod.vr` | Umbrella module exporting `constant_time` and `zeroize` |
| `core/subtle/constant_time.vr` | `constant_time_eq`, `constant_time_eq_text`, and `constant_time_compare` |
| `core/subtle/zeroize.vr` | `secure_zero`, `secure_zero_text`, and `secure_zero_bytes` |

## See also

- [`core.mac`](/docs/stdlib/mac) — HMAC and Poly1305 tag generation (pair verification with `constant_time_eq`)
- [`core.security.aead`](/docs/stdlib/security/aead) — authenticated encryption using `constant_time_eq` internally
- [`core.security.spiffe`](/docs/stdlib/security/spiffe) — workload identity credentials wiped with `secure_zero`
- [`core.random`](/docs/stdlib/random) — `core.random.secure` CSPRNG and `core.random.deterministic`
