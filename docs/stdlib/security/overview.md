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

### 3. Constant-time by construction {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Every primitive in this layer is implemented in pure Verum and designed for
constant-time execution at the algorithm level:

- no data-dependent branches on secret data;
- no memory accesses indexed by secret bytes (with the noted
  exception of AES, which uses S-box lookups — see
  [`cipher`](/docs/stdlib/security/cipher#side-channels));
- fixed-count iterations;
- constant-time comparisons via
  [`core.subtle.constant_time.constant_time_eq`](/docs/stdlib/subtle).

All cryptographic algorithms compile directly through VBC and native LLVM
lowering without external C libraries or separate hardware-acceleration shims.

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
| SHA-256, SHA-384, SHA-512 | Partial | Pure-Verum implementations; `Sha256.digest` matches FIPS 180-4 test vectors under the interpreter. Native AOT digest execution still has fixed-array representation limitations and requires separate validation per algorithm; see [`core.hash`](/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Pure Verum | Pure-Verum Keccak-f[1600] sponge supporting SHA3-256/384/512 and SHAKE128/256 (shared with ML-KEM, ML-DSA, and SLH-DSA). |
| SHA-1 (legacy) | Interpreter | Pure Verum; matches known-answer vectors (`abc` → `a9993e36…`) under the interpreter; native AOT execution remains limited by fixed byte-array field lowering. |
| BLAKE3 | Interpreter | Pure Verum; matches known-answer vectors (`abc` → `6437b3ac…`) under the interpreter; native AOT execution remains limited by fixed byte-array field lowering. |
| HMAC-SHA-{256,384,512} | Partial | Pure Verum; `hmac_sha256` passes RFC 4231 test vectors under the interpreter; native AOT execution requires separate validation. See [HMAC](/docs/stdlib/mac#hmac). |
| HKDF-SHA-{256,384,512} | Partial | Pure Verum; `hkdf_sha256` runs end-to-end under the interpreter; native AOT execution requires separate validation. See [HKDF](/docs/stdlib/security/kdf). |
| AES-128 (block cipher) | Both tiers | Pure-Verum reference implementation verified against the FIPS-197 C.1 vector on both Tier 0 and Tier 1 AOT (key `2b7e151628aed2a6abf7158809cf4f3c`, plaintext `3243f6a8885a308d313198a2e0370734`, ciphertext `3925841d02dc09fbdc118597196a0b32`). |
| AES-256 (block cipher) | Both tiers | Pure-Verum implementation verified against the FIPS-197 C.3 vector on both Tier 0 and Tier 1 AOT (key `000102…1f`, plaintext `00112233445566778899aabbccddeeff`, ciphertext `8ea2b7ca516745bfeafc49904b496089`). |
| AES-GCM | Interpreter | The 12-byte IV path used by TLS/QUIC passes under the interpreter. Native AOT currently faults inside `gcm_encrypt_common` when reading the GHASH subkey through a packed byte-array field reference. |
| ChaCha20 | Interpreter | Pure-Verum RFC 8439 cipher verified under the interpreter; native AOT currently faults when indexing the returned packed `[Byte; 64]` block. |
| Poly1305 | Interpreter | 5 × 26-bit limbs verified under the interpreter; native AOT currently faults when reading the packed `[Byte; N]` buffer field inside `Poly1305.update`. |
| ChaCha20-Poly1305 AEAD | Interpreter | Pure-Verum RFC 8439 AEAD verified under the interpreter; native AOT shares the ChaCha20 and Poly1305 packed-array lowering limitation above. |
| X25519 | Interpreter | Public-key derivation and key agreement reproduce the RFC 7748 vectors from source and serialized bytecode. The native scalar operation implements the Montgomery ladder; native builds of public methods can still hit fixed-array lowering limits. |
| ML-KEM | Pure Verum | FIPS 203 ML-KEM-512 / 768 / 1024 implemented in pure Verum (`core/security/pq/ml_kem.vr`) over SHA-3 / SHAKE with NTT arithmetic and implicit-rejection decapsulation. |
| ML-DSA | Pure Verum | FIPS 204 ML-DSA-44 / 65 / 87 implemented in pure Verum (`core/security/pq/ml_dsa.vr`) with hedged signing and verification. |
| SLH-DSA (SPHINCS+) | Pure Verum | FIPS 205 all 12 parameter sets (SHA-2 and SHAKE, `s`/`f`) implemented in pure Verum (`core/security/pq/sphincs_plus.vr`) with iterative treehash. |
| BLS12-381 | Pure Verum | 32-bit-limb CIOS Montgomery arithmetic, tower `F_{p^2} -> F_{p^6} -> F_{p^12}`, point decompression, optimal Ate pairing, multi-pairing, bilinearity, RFC 9380 SSWU hash-to-curve, IETF draft-05 signatures, aggregation, and threshold Shamir combine (`core/security/ecc/bls12_381.vr`); executes natively in Tier 1 AOT and Tier 0 without libc outside the documented OS ABI. |
| Halo2 + KZG10 & STARK + FRI | Pure Verum | Pure-Verum Plonkish + KZG10 engine over BLS12-381 (`core/security/zk/halo2/engine.vr`) and STARK + FRI engine over Goldilocks/BabyBear/Mersenne31/custom fields (`core/security/zk/stark/engine.vr`). |
| Ed25519 | Pure Verum | RFC 8032 signatures in `core/security/ecc/ed25519.vr` (shared with ECVRF). |
| P-256 (ECDSA + ECDHE) | Pure Verum | FIPS 186-4 NIST P-256 curve arithmetic, ECDH, and ECDSA in `core/security/ecc/p256.vr`. |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Pure Verum | Verification (`core/security/sig/rsa.vr`) and OAEP encryption (`core/security/encrypt/rsa_oaep.vr`) in pure Verum. |
| AES-GCM-SIV | Partial | Nonce-misuse-resistant AEAD. |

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
