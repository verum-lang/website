---
sidebar_position: 1
title: security — overview
description: Verum's security primitives — cryptography, runtime classification tags, regions, capabilities, identity, secrets. Unified industrial-standard library.
---

# `core.security` — overview

The `core.security` subtree is Verum's consolidated security layer.
It includes runtime classification tags and explicit flow comparisons;
applications decide how to apply those comparisons. There are no parallel crypto stacks,
nor shortcut FFI wrappers — the layer below TLS, QUIC, SPIFFE,
gRPC tokens, and application-level AEAD tokens is the **same code**.

## Design principles

### 1. Single horizontal layer, zero duplication

The guiding architectural decision: crypto primitives live once, in
`core.security`, and are consumed by every protocol. When a QUIC
packet needs AEAD, it calls the same `aead.chacha20_poly1305` that
TLS 1.3's record layer uses, and the same that the application
itself can use to seal a cookie.

If you find yourself wanting to wrap a different crypto library for
"just this one use case", it's a bug. Open an issue.

### 2. Refinement-typed keys and nonces

All key and nonce types are fixed-size byte arrays. `AesKey128` is
`[Byte; 16]`, `AesKey256` is `[Byte; 32]`, `ChaChaKey` is `[Byte; 32]`,
every AEAD nonce is `[Byte; 12]` (RFC 8446 / RFC 9001 convention).
Mis-sized keys or nonces are a **type error**, not a runtime
condition. Nonce-reuse bugs that haunt cipher APIs in other
ecosystems are made structurally harder to write.

### 3. Constant-time by construction — with hardware accel for perf

Every primitive in this layer is constant-time at the algorithm
level. Reference implementations use:

- no data-dependent branches on secret data;
- no memory accesses indexed by secret bytes (with the noted
  exception of AES, which uses S-box lookups — see
  [`cipher`](/docs/stdlib/security/cipher#side-channels));
- fixed-count iterations;
- constant-time comparisons via
  [`core.subtle.constant_time.constant_time_eq`](/docs/stdlib/subtle).

For production throughput, every hot path has a
`@cfg(feature = "crypto-accel")` substitution point that binds to
hardware primitives (AES-NI, VAES-512, SHA-NI, PCLMULQDQ, ARMv8
Crypto Extensions). Reference code remains available and is
differentially tested against the accelerated path via property
tests in `vcs/specs/L1-core/security/`.

### 4. Production-first, standards-aligned

The algorithm standards define the expected behavior and test vectors.
Matching those vectors in Verum requires successful execution of the
specific API and backend; see [runtime status](#runtime-status) for known
limitations.

- FIPS 180-4 (SHA-2 family)
- FIPS 197 (AES)
- NIST SP 800-38D (AES-GCM)
- NIST FIPS 203 / 204 / 205 (ML-KEM / ML-DSA / SLH-DSA post-quantum)
- RFC 2104 (HMAC), 4231 (HMAC test vectors)
- RFC 5869 (HKDF)
- RFC 7748 (Curve25519 / X25519)
- RFC 8032 (Ed25519)
- RFC 8439 (ChaCha20-Poly1305)
- RFC 8446 (TLS 1.3), 9001 (QUIC), 9113 (HTTP/2)
- RFC 9381 (ECVRF — Verifiable Random Function)
- IETF draft-irtf-cfrg-bls-signature (BLS12-381 signatures + threshold aggregation)
- IETF draft-irtf-cfrg-pairing-friendly-curves (BLS12-381 parameter pinning)
- BLAKE3 specification (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020)
- Halo2 specification (Zcash Foundation, builds on Bowe / Grigg / Hopwood 2019)
- Ben-Sasson et al. STARK + FRI (2018)

## Module map

The tree below maps to `core/security/` exactly — every filename
is linked to a dedicated documentation page.

```
# Digests, MACs, entropy and constant-time primitives are NOT here: they
# are computation over bytes, they depend on `core` alone, and they live
# below this module so that a Bloom filter can obtain a hash without
# depending on the crypto stack.
#
#   core/hash/    — checksum / fast / crypto / legacy   (see: stdlib/hash)
#   core/mac/     — HMAC, Poly1305                      (see: stdlib/mac)
#   core/random/  — secure vs deterministic             (see: stdlib/random)
#   core/subtle/  — constant-time compare, zeroization  (see: stdlib/subtle)
#
# What remains below is what genuinely reasons about trust.

core/security/
├── kdf/
│   └── hkdf.vr         — HKDF-{SHA-256, SHA-384, SHA-512}
├── cipher/
│   ├── aes.vr          — AES-128 / AES-256 block cipher
│   └── chacha20.vr     — ChaCha20 stream cipher
├── aead/
│   ├── aes_gcm.vr      — AES-128-GCM / AES-256-GCM AEAD
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 AEAD
├── ecc/
│   ├── ed25519.vr      — Ed25519 signatures (RFC 8032)
│   ├── p256.vr         — NIST P-256 (FIPS 186-4)
│   ├── x25519.vr       — Curve25519 ECDH (RFC 7748)
│   ├── vrf.vr          — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381)
│   └── bls12_381.vr    — BLS12-381 pairing curve, threshold + aggregate sigs
├── pq/
│   ├── ml_kem.vr       — ML-KEM-512/768/1024 (FIPS 203)
│   ├── ml_dsa.vr       — ML-DSA (FIPS 204)
│   └── sphincs_plus.vr — SLH-DSA / SPHINCS+ (FIPS 205) — 12 parameter sets
├── zk/
│   ├── halo2/          — Halo2 + KZG10 (Plonk-style over BLS12-381)
│   │   ├── circuit.vr  —   circuit DSL (Column / Selector / Gate / Lookup)
│   │   ├── srs.vr      —   universal SRS + ceremony
│   │   ├── prover.vr   —   precompute + prove + prove_with_aux
│   │   └── verifier.vr —   verify + verify_batch
│   └── stark/          — STARK + FRI (PQ-secure, transparent setup)
│       ├── air.vr      —   AIR DSL (Expr / TransitionConstraint / BoundaryConstraint)
│       ├── prover.vr   —   prove
│       └── verifier.vr —   AirVk + verify + verify_batch
├── spiffe/
│   ├── id.vr           — SPIFFE URI parsing
│   ├── svid.vr         — X.509-SVID + JWT-SVID types
│   └── workload_api.vr — SPIRE client
├── secrets/
│   ├── core_protocol.vr — Secrets-backend abstraction
│   ├── aws.vr          — AWS Secrets Manager
│   ├── gcp.vr          — GCP Secret Manager
│   └── vault.vr        — HashiCorp Vault
├── labels.vr           — Runtime classification tags
└── regions.vr          — Region-based isolation
```

## Documentation map

### Cryptographic primitives

- [**`kdf`**](/docs/stdlib/security/kdf) — HKDF (Extract/Expand)
- [**`cipher`**](/docs/stdlib/security/cipher) — AES, ChaCha20
- [**`aead`**](/docs/stdlib/security/aead) — AES-GCM, ChaCha20-Poly1305
- [**`ecc`**](/docs/stdlib/security/ecc) — Ed25519, P-256, X25519, ECVRF (RFC 9381), BLS12-381 (pairing + threshold sigs)
- [**`pq`**](/docs/stdlib/security/pq) — ML-KEM, ML-DSA, SPHINCS+ post-quantum
- [**`zk`**](/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) and STARK + FRI (PQ-secure)

### Below this module — byte primitives, not security policy

- [**`core.hash`**](/docs/stdlib/hash) — digests grouped by guarantee: checksum / fast / crypto / legacy
- [**`core.mac`**](/docs/stdlib/mac) — HMAC-SHA-family + Poly1305
- [**`core.random`**](/docs/stdlib/random) — secure (CSPRNG) vs deterministic (reproducible)
- [**`core.subtle`**](/docs/stdlib/subtle) — constant-time comparison, zeroization

### Identity, secrets, policy

- [**`spiffe`**](/docs/stdlib/security/spiffe) — workload identity (SPIFFE/SPIRE)
- [**`secrets`**](/docs/stdlib/security/secrets) — cloud / Vault secrets backends
- [**`labels`**](/docs/stdlib/security/labels) — runtime tags and flow comparisons
- [**`regions`**](/docs/stdlib/security/regions) — region-based isolation
- [**`capabilities`**](/docs/stdlib/security/capabilities) — capability restrictions and annotation limitations

## TLS 1.3 / QUIC cipher-suite coverage

This matrix is the concrete justification of the "single horizontal
layer" claim. Every TLS 1.3 cipher-suite that QUIC negotiates
is implementable with modules from this subtree alone.

| Cipher-suite | Hash | KDF | AEAD | KEX |
|--------------|------|-----|------|-----|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/docs/stdlib/hash) | [`hkdf_sha256`](/docs/stdlib/security/kdf) | [`aes_gcm-128`](/docs/stdlib/security/aead) | [`x25519`](/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/docs/stdlib/hash) | [`hkdf_sha384`](/docs/stdlib/security/kdf) | [`aes_gcm-256`](/docs/stdlib/security/aead) | [`x25519`](/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/docs/stdlib/hash) | [`hkdf_sha256`](/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/docs/stdlib/security/aead) | [`x25519`](/docs/stdlib/security/ecc) |
| `X25519MLKEM768` (PQ hybrid) | — | — | — | [`x25519`](/docs/stdlib/security/ecc) + [`ml_kem-768`](/docs/stdlib/security/pq) |

:::caution{title="What this matrix claims, and what it does not"}

`X25519`, `ML-KEM`, `ML-DSA`, `SLH-DSA`, `BLS12-381`, `Halo2`, and `STARK`
are implemented in pure Verum without external C shims or unregistered
intrinsics. End-to-end protocol conformance still requires separate validation
per algorithm and execution tier; see the table below for current per-primitive
tier status.

:::

## Threat model and what the layer does NOT cover

- **Endpoint compromise.** If the process has been compromised,
  nothing this library does prevents key theft. Use hardware-backed
  keystores for high-value keys (platform KMS, HSM via
  [`secrets`](/docs/stdlib/security/secrets)).

- **Physical side channels.** Power analysis, electromagnetic
  emanations, acoustic attacks are out of scope. If you need
  resistance against those, run your secrets inside a TEE (Intel
  SGX / TDX, AMD SEV-SNP, ARM CCA). The library's constant-time
  discipline protects against *timing* side channels only.

- **Cryptanalytic breaks.** When a primitive is broken, the
  library's mitigation is to flag deprecation via a compile-time
  warning in the next release and to provide a migration path.
  Downstream protocols with public configs (TLS 1.3 cipher-suite
  negotiation) remove the broken primitive from their defaults
  while leaving it available under an explicit opt-in flag.

- **Misuse of one-time keys.** Poly1305's security depends on the
  MAC key being used **exactly once**. The
  [`aead`](/docs/stdlib/security/aead) construction derives a fresh
  Poly1305 key from ChaCha20 for every message — follow the same
  pattern if you're building a bespoke scheme.

- **Weak RNG.** All randomness in this library comes from the
  platform CSPRNG (`getrandom(2)`, `arc4random_buf`,
  `BCryptGenRandom`). Do NOT supply your own "random" bytes
  unless they originate from an audited CSPRNG.

## Relationship to other Verum docs

- **[guides/security](/docs/guides/security)** — the high-level
  practitioner's guide: what Verum prevents by construction and
  what requires programmer discipline.
- **[language/cbgr](/docs/language/cbgr)** — memory safety.
- **[verification/contracts](/docs/verification/contracts)** —
  formal contracts on crypto functions (constant-time refinement,
  nonce-non-reuse invariants in progress).
- **[stdlib/net](/docs/stdlib/net)** — TLS 1.3 record layer,
  QUIC, HTTP/3 all consume the primitives here.

## Runtime status

| Primitive | Status | Notes |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | ⚠️ Partial | SHA-256 interpreter finalization fails while indexing an inferred big-endian byte result. Native digest execution also has array-representation limitations. Each algorithm and backend needs separate validation; see [hash runtime limitations](/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-1 (legacy) | ⚠️ Interpreter only | Same shape and the same fault: `abc` gives `a9993e36…` under the interpreter, `0x0` inside `Sha1.update` under AOT. |
| BLAKE3 | ⚠️ Interpreter only | Same shape and the same fault: `abc` gives `6437b3ac…` under the interpreter, `0x0` inside `Blake3.update` under AOT. |
| HMAC-SHA-{256,384,512} | ⚠️ Partial | HMAC-SHA-256 finalizes the affected SHA-256 states. This dependency prevents a general interpreter-support claim; native execution also has array-access limitations. See [HMAC](/docs/stdlib/mac#hmac) for the scope. |
| HKDF-SHA-{256,384,512} | ⚠️ Partial | HKDF-SHA-256 depends on HMAC-SHA-256 and the affected SHA-256 finalizer. Successful derivation requires separate execution checks for each variant and backend; see [HKDF](/docs/stdlib/security/kdf). |
| AES-128 (block cipher) | ✅ Production | Reference + AES-NI / ARMv8 hook. Verified against the FIPS-197 C.1 vector at BOTH tiers, byte for byte: key `2b7e151628aed2a6abf7158809cf4f3c`, plaintext `3243f6a8885a308d313198a2e0370734`, ciphertext `3925841d02dc09fbdc118597196a0b32`. Checked against the published vector rather than against "it no longer crashes" — a resolved-but-wrong block cipher produces a zero tag and never crashes at all. |
| AES-256 (block cipher) | ✅ Production | Verified against the FIPS-197 C.3 vector at BOTH tiers, byte for byte: key `000102…1f`, plaintext `00112233445566778899aabbccddeeff`, ciphertext `8ea2b7ca516745bfeafc49904b496089`. Measured separately from AES-128 — the 60-word key schedule is its own code path and the 128-bit vector does not speak for it. |
| AES-GCM | ⚠️ Interpreter only | The 12-byte IV path used by TLS/QUIC has an interpreter control with a 4-byte ciphertext and 16-byte tag. The recorded AOT control completes `Aes128Gcm.new` but faults in `gcm_encrypt_common` while reading the GHASH subkey through `h: &[Byte; 16]`, a reference to a packed byte field. |
| ChaCha20 | ⚠️ Interpreter only | RFC 8439. Correct under the interpreter — `chacha20_xor` over 8 zero bytes returns 8 non-zero keystream bytes — and the AOT binary faults at `0x7a385155bee7079f`. That address is the keystream itself used as a pointer: `chacha20_block` RETURNS a packed `[Byte; 64]`, and indexing it hits the same runtime container classifier described under the digests. Checked through both the low-level block function and the `chacha20_xor` API, which fault at the identical address. |
| Poly1305 | ⚠️ Interpreter only | 5 × 26-bit limbs. Correct under the interpreter — `poly1305_mac` returns a 16-byte all-non-zero tag — and the AOT binary faults at `0x0` inside `Poly1305.update`, the same shape as the digests: a `[Byte; N]` buffer field read through the runtime container classifier. Checked. |
| ChaCha20-Poly1305 AEAD | ⚠️ Interpreter only | RFC 8439. Correct under the interpreter: a 4-byte plaintext gives a 4-byte ciphertext and a 16-byte all-non-zero tag. The AOT binary faults at `0x0` inside `chacha20_block` — both of this construction's halves are affected on their own (see the two rows above), and it dies in the cipher half first. Checked. |
| X25519 | Interpreter | Public-key derivation and key agreement reproduce the RFC 7748 vectors from source and serialized bytecode. The native scalar operation implements the Montgomery ladder. A native build of the public methods can stop during fixed-array lowering. |
| ML-KEM | ✅ Pure Verum | FIPS 203 ML-KEM-512 / 768 / 1024 implemented in pure Verum (`core/security/pq/ml_kem.vr`) over SHA-3 / SHAKE with NTT arithmetic and implicit-rejection decapsulation. |
| ML-DSA | ✅ Pure Verum | FIPS 204 ML-DSA-44 / 65 / 87 implemented in pure Verum (`core/security/pq/ml_dsa.vr`) with hedged signing and verification. |
| SLH-DSA (SPHINCS+) | ✅ Pure Verum | FIPS 205 all 12 parameter sets (SHA-2 and SHAKE, `s`/`f`) implemented in pure Verum (`core/security/pq/sphincs_plus.vr`) with iterative treehash. |
| BLS12-381 | ✅ Pure Verum | 32-bit-limb CIOS Montgomery arithmetic, tower `F_{p^2} -> F_{p^6} -> F_{p^12}`, point decompression, optimal Ate pairing, multi-pairing, bilinearity, RFC 9380 SSWU hash-to-curve, IETF draft-05 signatures, aggregation, and threshold Shamir combine (`core/security/ecc/bls12_381.vr`); executes natively in Tier 1 AOT and Tier 0 without libc outside the documented OS ABI. |
| Halo2 + KZG10 & STARK + FRI | ✅ Pure Verum | Pure-Verum Plonkish + KZG10 engine over BLS12-381 (`core/security/zk/halo2/engine.vr`) and STARK + FRI engine over Goldilocks/BabyBear/Mersenne31/custom fields (`core/security/zk/stark/engine.vr`). |
| Ed25519 | ✅ Pure Verum | RFC 8032 signatures in `core/security/ecc/ed25519.vr` (shared with ECVRF). |
| P-256 (ECDSA + ECDHE) | ✅ Pure Verum | FIPS 186-4 NIST P-256 curve arithmetic, ECDH, and ECDSA in `core/security/ecc/p256.vr`. |
| RSA-PSS (verify-only) | ⚠️ Partial | Legacy cert chains |
| AES-GCM-SIV | ⚠️ Partial | Nonce-misuse-resistant |

## Citations

When citing this library in a paper or audit report, use:

```
Verum Security Library, core.security/*.vr,
Verum Language Platform, 2026.
```

Implementations align with:

- NIST FIPS 180-4 (Secure Hash Standard)
- NIST FIPS 197 (Advanced Encryption Standard)
- NIST FIPS 203 (Module-Lattice-Based Key-Encapsulation)
- NIST FIPS 204 (Module-Lattice-Based Digital Signature)
- NIST SP 800-38D (Galois/Counter Mode)
- IETF RFC 2104, 4231, 5869, 7748, 8439, 8446, 9001
