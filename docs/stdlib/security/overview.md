---
sidebar_position: 1
title: security — overview
description: Verum's security primitives — cryptography, PKI, supply-chain verification, runtime classification tags, regions, permission gating, workload identity, and secrets.
status: partial
status_detail: "Spans Ring 1.5 (aead, cipher, ecc, kdf.hkdf, kdf.pbkdf2), Ring 5 (domain security), and Ring 5.5 (integration clients). Interpreter conformance suites pass across aead, cipher, ecc, kdf.{hkdf, pbkdf2}, pq.{ml_kem, ml_dsa, sphincs_plus}, zk.{halo2, stark.air}, auth primitives (jwt, cose, otp, password_hash, token, hpke, merkle), transparency_log, x509 submodules (including ext/key_usage, name, ocsp, path_building, path_validation, sct, server_identity, spki, time, trust_store), tuf.{canonical, repository, role_verify}, sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}, webauthn.{attestation, authenticator_data, cose_key}, oidc, provenance, spiffe.{id, svid}, secrets.{core_protocol, aws, gcp, vault}, aws_credentials, permission, labels, regions, sig.rsa, and encrypt.rsa_oaep, with measured partial coverage in kdf.argon2 (fast suites), sigstore.rekor, util.zeroize, and webauthn.types; x509 validity_test, zk.stark.verifier, and native AOT parity require separate validation."
---

# `core.security` — overview

**Ring 1.5 (`byte-primitive`) / Ring 5 (`domain`) / Ring 5.5 (`integration-client`) — Consolidated pure-Verum security library**

The `core.security` subtree is Verum's consolidated security layer.
There are no parallel crypto stacks or C FFI shims: TLS 1.3, QUIC,
SPIFFE, WebAuthn, Sigstore, TUF, and application-level tokens all build
on the same pure-Verum implementations.

Byte-level primitives with no trust-policy dependencies live below this
subtree in Ring 1.5 (`core.hash`, `core.mac`, `core.random`,
`core.subtle`), while pure cryptographic algorithms inside
`core.security` (`cipher`, `aead`, `ecc`, `kdf.hkdf`, `kdf.pbkdf2`)
also sit at Ring 1.5 so `core.net` and `core.cog` can consume them
without upward dependencies. Networked clients (`spiffe.workload_api`,
`x509.{crl_client, ocsp_client, verifier}`, `sigstore`, `tuf`, `oidc`,
`transparency_log`, `secrets`) sit at Ring 5.5 above `core.net`.

## Design principles

### 1. Single horizontal layer, zero duplication

Crypto primitives live once and are shared across protocols and user
code. When QUIC seals a packet, it calls the same
`core.security.aead.chacha20_poly1305` used by TLS 1.3 and application
token encryption.

### 2. Fixed-size keys and nonces

Key and nonce types are fixed-size byte arrays: `AesKey128` is
`[Byte; 16]`, `AesKey256` is `[Byte; 32]`, `ChaChaKey` is `[Byte; 32]`,
and AEAD nonces are `[Byte; 12]`. Mis-sized keys or nonces fail at
type-checking rather than silently truncating or panicking at runtime.

### 3. Constant-time by construction {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Primitives in this layer are implemented in pure Verum and structured
at the source level to avoid secret-dependent timing leaks:

- no secret-dependent control-flow branches;
- no secret-indexed memory lookups (with the noted exception of AES
  S-box table lookups — see
  [`cipher`](/docs/stdlib/security/cipher#side-channels));
- fixed iteration bounds;
- timing-safe comparisons via
  [`core.subtle.constant_time.constant_time_eq`](/docs/stdlib/subtle).

All cryptographic algorithms compile directly through VBC and native
LLVM lowering without external C libraries or separate
hardware-acceleration shims. Automatic compiler-enforced constant-time
codegen verification is not yet enabled; see
[`core.subtle`](/docs/stdlib/subtle).

### 4. Standards-aligned

Implementations follow published standards and known-answer test
vectors (per-algorithm execution status across interpreter and AOT
tiers is summarized in [Runtime status](#runtime-status)):

- FIPS 180-4 (SHA-2), FIPS 202 (SHA-3 / SHAKE), FIPS 197 (AES), SP 800-38D (AES-GCM)
- FIPS 203 (ML-KEM), FIPS 204 (ML-DSA), FIPS 205 (SLH-DSA / SPHINCS+)
- RFC 2104 / 4231 (HMAC), RFC 5869 (HKDF), RFC 8018 (PBKDF2), RFC 9106 (Argon2id)
- RFC 7748 (X25519), RFC 8032 (Ed25519), FIPS 186-4 (P-256), RFC 8017 (RSA PKCS#1 v1.5 / PSS / OAEP)
- RFC 8439 (ChaCha20-Poly1305), RFC 9180 (HPKE), RFC 9381 (ECVRF)
- RFC 5280 (X.509), RFC 7515 / 7519 (JWS / JWT), RFC 9052 (COSE), RFC 4226 / 6238 (HOTP / TOTP)
- RFC 6962 / 9162 (Certificate / Transparency Logs), TUF, SLSA / in-toto / DSSE, Sigstore, WebAuthn / FIDO2, OIDC
- IETF draft-irtf-cfrg-bls-signature (BLS12-381), Halo2 + KZG10, STARK + FRI

## Module map

```text
# Ring 1.5 byte primitives below core.security:
#   core/hash/    — checksum / fast / crypto / legacy   (stdlib/hash)
#   core/mac/     — HMAC-SHA-{1,256,384,512}, Poly1305  (stdlib/mac)
#   core/random/  — secure CSPRNG vs deterministic PRNG (stdlib/random)
#   core/subtle/  — constant-time compare, zeroization  (stdlib/subtle)

core/security/
├── kdf/
│   ├── hkdf.vr             — HKDF-SHA-{256, 384, 512} (Ring 1.5)
│   ├── pbkdf2.vr           — PBKDF2-HMAC-SHA-{256, 384, 512} (Ring 1.5)
│   └── argon2.vr           — Argon2id + BLAKE2b (RFC 9106, Ring 5)
├── cipher/
│   ├── aes.vr              — AES-128 / AES-256 block cipher (Ring 1.5)
│   └── chacha20.vr         — ChaCha20 stream cipher (Ring 1.5)
├── aead/
│   ├── aes_gcm.vr          — AES-128-GCM / AES-256-GCM (Ring 1.5)
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 (Ring 1.5)
├── ecc/
│   ├── ed25519.vr          — Ed25519 signatures (RFC 8032, Ring 1.5)
│   ├── p256.vr             — NIST P-256 ECDSA + ECDH (Ring 1.5)
│   ├── x25519.vr           — Curve25519 ECDH (RFC 7748, Ring 1.5)
│   ├── vrf.vr              — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381, Ring 1.5)
│   └── bls12_381.vr        — BLS12-381 pairing, aggregate & threshold sigs (Ring 1.5)
├── sig/
│   └── rsa.vr              — RSASSA-PKCS1-v1_5 and RSA-PSS verification (Ring 5)
├── encrypt/
│   └── rsa_oaep.vr         — RSA-OAEP public-key encryption (Ring 5)
├── pq/
│   ├── ml_kem.vr           — ML-KEM-512/768/1024 (FIPS 203, Ring 5)
│   ├── ml_dsa.vr           — ML-DSA-44/65/87 (FIPS 204, Ring 5)
│   └── sphincs_plus.vr     — SLH-DSA / SPHINCS+ (FIPS 205, Ring 5)
├── zk/
│   ├── halo2/              — Halo2 + KZG10 over BLS12-381 (circuit, srs, prover, verifier, engine)
│   └── stark/              — STARK + FRI transparent proofs (air, prover, verifier, engine)
├── x509/                   — X.509 DER certificates, extensions, chain/path validation,
│                             trust store, SPKI, SCT, CRL/OCSP clients & verifier (Ring 5 / 5.5)
├── jwt.vr                  — JSON Web Tokens (RFC 7519 / 7515)
├── cose.vr                 — CBOR Object Signing and Encryption (RFC 9052)
├── otp.vr                  — HOTP (RFC 4226) and TOTP (RFC 6238)
├── password_hash.vr        — PHC modular format (PBKDF2-HMAC-SHA256 + Argon2id)
├── token.vr                — Cryptographic random tokens (URL-safe, hex, numeric)
├── hpke/                   — Hybrid Public Key Encryption (RFC 9180)
├── merkle.vr               — RFC 6962 binary Merkle tree and inclusion proofs
├── transparency_log.vr     — Append-only transparency log, checkpoints, consistency proofs (Ring 5.5)
├── provenance.vr           — DSSE envelopes, in-toto statements, SLSA Build L3 attestations
├── tuf/                    — The Update Framework (client, repository, role verification; Ring 5.5)
├── sigstore/               — Keyless signing verification (Fulcio, Rekor, checkpoints; Ring 5.5)
├── webauthn/               — FIDO2 / WebAuthn registration & authentication ceremonies
├── oidc.vr                 — OpenID Connect discovery, JWKS cache, token verification (Ring 5.5)
├── spiffe/
│   ├── id.vr               — SPIFFE URI parsing (Ring 5)
│   ├── svid.vr             — X.509-SVID and JWT-SVID types (Ring 5)
│   └── workload_api.vr     — SPIRE Workload API client (Ring 5.5)
├── secrets/
│   ├── core_protocol.vr    — SecretStore protocol (Ring 5.5)
│   ├── aws.vr              — AWS Secrets Manager client (Ring 5.5)
│   ├── gcp.vr              — GCP Secret Manager client (Ring 5.5)
│   └── vault.vr            — HashiCorp Vault KV v2 client (Ring 5.5)
├── aws_credentials.vr      — Shared AWS IAM / STS credential material (Ring 5)
├── permission.vr           — Runtime permission router gating (`PermissionScope`, `check_permission`)
├── labels.vr               — Runtime classification tags (`Label`, `Labeled<T>`, `flows_to`, `join`)
└── regions.vr              — Tofte-Talpin region calculus model
```

The umbrella `core.security` re-exports `Sha256`, `Sha1`, `Blake3`,
`blake3`, `blake3_keyed`, `blake3_derive_key`, `HmacSha256`,
`hmac_sha256`, `hkdf_extract_sha256`, `hkdf_expand_sha256`,
`hkdf_sha256`, `HkdfError`, `constant_time_eq`, and
`constant_time_compare`.

## Choosing a security module {#choosing-a-security-module}

| Need | Module(s) | Ring | Dedicated page |
| --- | --- | --- | --- |
| Authenticated encryption (AES-GCM, ChaCha20-Poly1305) | `core.security.aead` | Ring 1.5 | [AEAD](./aead) |
| Key derivation & password hashing (HKDF, PBKDF2, Argon2id) | `core.security.kdf`, `core.security.password_hash` | Ring 1.5 / 5 | [KDF](./kdf) |
| Digital signatures & key exchange (Ed25519, P-256, X25519, BLS12-381, RSA) | `core.security.ecc`, `core.security.sig.rsa` | Ring 1.5 / 5 | [ECC](./ecc) |
| Post-quantum KEM and signatures (ML-KEM, ML-DSA, SLH-DSA) | `core.security.pq` | Ring 5 | [Post-quantum](./pq) |
| Zero-knowledge proofs (Halo2/KZG10, STARK/FRI) | `core.security.zk` | Ring 5 | [Zero-knowledge](./zk) |
| Tokens, MFA, WebAuthn, HPKE, Merkle & supply-chain (JWT, COSE, TOTP, TUF, Sigstore) | `core.security.{jwt, cose, otp, webauthn, hpke, tuf, sigstore, provenance}` | Ring 5 / 5.5 | [Auth primitives](./auth-primitives) |
| Workload identity (SPIFFE / SPIRE SVIDs) and cloud secret stores | `core.security.spiffe`, `core.security.secrets` | Ring 5 / 5.5 | [SPIFFE](./spiffe) · [Secrets](./secrets) |
| Runtime permission gates, IFC labels, and region lifetimes | `core.security.{permission, labels, regions}` | Ring 5 | [Capabilities](./capabilities) · [Labels](./labels) · [Regions](./regions) |

## Quick start {#quick-start}

```verum
mount core.collections.list.{List};
mount core.security.{Sha256, hmac_sha256, hkdf_sha256, constant_time_eq};

fn main() {
    let payload: [Byte; 5] = [0x68_u8, 0x65_u8, 0x6C_u8, 0x6C_u8, 0x6F_u8];
    let digest = Sha256.digest(&payload[..]);

    let key: [Byte; 4] = [0x01_u8, 0x02_u8, 0x03_u8, 0x04_u8];
    let tag_a = hmac_sha256(&key[..], &digest[..]);
    let tag_b = hmac_sha256(&key[..], &digest[..]);
    assert(constant_time_eq(&tag_a[..], &tag_b[..]));

    let mut derived: List<Byte> = List.new();
    let salt: [Byte; 0] = [];
    let info: [Byte; 4] = [0x76_u8, 0x31_u8, 0x2D_u8, 0x6B_u8];
    hkdf_sha256(&salt[..], &key[..], &info[..], 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);
    print(f"security quick start ok: {derived.len()}B\n");
}
```

## Documentation map

### Cryptographic primitives

- [**`kdf`**](/docs/stdlib/security/kdf) — HKDF, PBKDF2-HMAC, and Argon2id
- [**`cipher`**](/docs/stdlib/security/cipher) — AES-128 / AES-256 and ChaCha20
- [**`aead`**](/docs/stdlib/security/aead) — AES-GCM and ChaCha20-Poly1305
- [**`ecc`**](/docs/stdlib/security/ecc) — Ed25519, NIST P-256, X25519, ECVRF, and BLS12-381
- [**`pq`**](/docs/stdlib/security/pq) — ML-KEM, ML-DSA, and SLH-DSA (SPHINCS+)
- [**`zk`**](/docs/stdlib/security/zk) — Halo2 + KZG10 and STARK + FRI

### Authentication, tokens, and higher-level primitives

- [**`auth-primitives`**](/docs/stdlib/security/auth-primitives) — JWT, COSE, HOTP/TOTP, `token`, PHC `password_hash` (PBKDF2 + Argon2id), HPKE, and Merkle proofs

### Below this module — byte primitives

- [**`core.hash`**](/docs/stdlib/hash) — digests grouped by guarantee: checksum / fast / crypto / legacy
- [**`core.mac`**](/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} and Poly1305
- [**`core.random`**](/docs/stdlib/random) — secure CSPRNG vs deterministic PRNG
- [**`core.subtle`**](/docs/stdlib/subtle) — constant-time comparison and volatile zeroization

### Identity, secrets, and policy

- [**`spiffe`**](/docs/stdlib/security/spiffe) — workload identity (SPIFFE / SPIRE)
- [**`secrets`**](/docs/stdlib/security/secrets) — AWS, GCP, and Vault secrets backends
- [**`capabilities`**](/docs/stdlib/security/capabilities) — `core.security.permission`, value-level capabilities, and compiler annotation boundaries
- [**`labels`**](/docs/stdlib/security/labels) — runtime classification tags and flow comparisons
- [**`regions`**](/docs/stdlib/security/regions) — Tofte-Talpin region calculus model

## TLS 1.3 / QUIC cipher-suite coverage

Every TLS 1.3 cipher-suite negotiated by QUIC composes directly from
Ring 1.5 primitives:

| Cipher-suite | Hash | KDF | AEAD | Key exchange |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/docs/stdlib/hash) | [`hkdf_sha256`](/docs/stdlib/security/kdf) | [`aes_gcm` (128)](/docs/stdlib/security/aead) | [`x25519`](/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/docs/stdlib/hash) | [`hkdf_sha384`](/docs/stdlib/security/kdf) | [`aes_gcm` (256)](/docs/stdlib/security/aead) | [`x25519`](/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/docs/stdlib/hash) | [`hkdf_sha256`](/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/docs/stdlib/security/aead) | [`x25519`](/docs/stdlib/security/ecc) |

*(NIST P-256 ECDHE is also negotiated via `NamedGroup.Secp256r1`; post-quantum hybrid `X25519MLKEM768` can be composed manually using Ring 5 [`ml_kem`](/docs/stdlib/security/pq) + `x25519` + `hkdf_sha256`, and is not yet wired into `core.net.tls13` negotiation.)*

## Threat model and boundaries

- **Endpoint compromise.** In-process cryptography cannot defend
  against a compromised host or process memory dump. Store root keys in
  external KMS/HSM backends via [`secrets`](/docs/stdlib/security/secrets).
- **Physical side channels.** Power, EM, and fault-injection attacks
  are outside software scope.
- **One-time keys and nonces.** Never reuse a Poly1305 key or an AEAD
  `(key, nonce)` pair.
- **Entropy source.** Cryptographic randomness must come from
  [`core.random.secure`](/docs/stdlib/random), never
  `core.random.deterministic`.

## Runtime status {#runtime-status}

| Primitive | Status | Notes |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Partial | Pure Verum; `Sha256.digest` matches FIPS 180-4 vectors under the interpreter. Native AOT execution has fixed-array representation limits and requires separate validation per algorithm; see [`core.hash`](/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Pure Verum | Pure-Verum Keccak-f[1600] sponge supporting `Sha3_256`, `Sha3_512`, `Shake128`, and `Shake256` (shared with ML-KEM, ML-DSA, and SLH-DSA). |
| SHA-1 (legacy) | Interpreter | Pure Verum (`core.hash.legacy.sha1`); legacy protocol interop only. |
| BLAKE3 | Interpreter | Pure Verum (`core.hash.crypto.blake3`); keyless, keyed, KDF, and XOF modes. |
| HMAC-SHA-{1, 256, 384, 512} | Partial | Pure Verum; `hmac_sha256` passes RFC 4231 vectors under the interpreter; native AOT requires separate validation. See [HMAC](/docs/stdlib/mac#hmac). |
| HKDF, PBKDF2, Argon2id | Partial / Pure Verum | Pure Verum across `hkdf.vr`, `pbkdf2.vr`, and `argon2.vr` (RFC 9106 Argon2id + BLAKE2b); see [`kdf`](/docs/stdlib/security/kdf). |
| AES-128 / AES-256 (block cipher) | Both tiers | Pure-Verum reference verified against FIPS 197 C.1 / C.3 vectors on interpreter and AOT. |
| AES-GCM | Interpreter | 12-byte nonce path verified under the interpreter; native AOT currently hits packed byte-array field lowering limits. |
| ChaCha20 / Poly1305 / ChaCha20-Poly1305 | Interpreter | Pure-Verum RFC 8439 implementations verified under the interpreter; native AOT shares packed-array lowering limits. |
| Ed25519 / P-256 / ECVRF / X25519 | Pure Verum + X25519 intrinsic | Ed25519, P-256, and ECVRF are pure Verum in `core/security/ecc/`; X25519 delegates scalar multiplication to `@intrinsic("verum.x25519.scalar_mult")` and reproduces RFC 7748 vectors on the interpreter. |
| BLS12-381 | Pure Verum | Pure-Verum CIOS Montgomery arithmetic, tower `F_{p^2} → F_{p^6} → F_{p^12}`, optimal Ate pairing, RFC 9380 SSWU hash-to-curve, aggregation, and Shamir threshold combine (`core/security/ecc/bls12_381.vr`). |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Partial | Verification (`core/security/sig/rsa.vr`) carries partial dual-tier coverage; OAEP encryption lives in `core/security/encrypt/rsa_oaep.vr`. |
| ML-KEM / ML-DSA / SLH-DSA | Pure Verum | FIPS 203, FIPS 204, and FIPS 205 pure-Verum implementations under `core/security/pq/`. |
| Halo2 + KZG10 & STARK + FRI | Pure Verum | Pure-Verum engines under `core/security/zk/halo2/` and `core/security/zk/stark/`. |
| X.509 / TUF / Sigstore / Transparency Log / WebAuthn / OIDC / Provenance | Partial | Pure-Verum modules under `core/security/`; interpreter conformance suites pass for `x509` submodules (including `ext/key_usage`, `name`, `ocsp`, `path_building`, `path_validation`, `sct`, `server_identity`, `spki`, `time`, `trust_store`), `tuf.{canonical, repository, role_verify}`, `sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}`, `transparency_log`, `webauthn.{attestation, authenticator_data, cose_key}`, `oidc`, and `provenance`, while `sigstore/rekor`, `webauthn/types`, and `x509/validity_test` remain unverified. |
| Labels / JWT / Auth primitives | Partial | Interpreter conformance suites pass for `labels`, `jwt`, `cose`, `otp`, `password_hash`, `token`, `hpke`, `merkle`, `permission`, and `regions`; native AOT parity requires separate validation. |

## See also

- [Security guide](/docs/guides/security) — application security practices
- [CBGR memory safety](/docs/language/cbgr) — three-tier reference model
- [Contracts and verification](/docs/verification/contracts) — formal contract annotations
- [`core.net`](/docs/stdlib/net) — TLS 1.3, QUIC, and HTTP/3 consumers
