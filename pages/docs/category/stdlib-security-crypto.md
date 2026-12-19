---
id: "page:/docs/category/stdlib-security-crypto"
slug: "/docs/category/stdlib-security-crypto"
title: "Cryptographic primitives"
description: "Index of Verum documentation pages under Cryptographic primitives."
---

# Cryptographic primitives

Browse all guides and reference pages in **Cryptographic primitives**:

- [kdf — HKDF key-derivation](/docs/stdlib/security/kdf) — HKDF (RFC 5869) over SHA-256 / SHA-384 / SHA-512 — the standard key-derivation function for TLS 1.3, QUIC, and modern protocols.
- [cipher — AES + ChaCha20](/docs/stdlib/security/cipher) — Block cipher (AES) and stream cipher (ChaCha20) primitives. Used internally by the AEAD constructions; rarely used directly.
- [aead — AEAD ciphers (AES-GCM, ChaCha20-Poly1305)](/docs/stdlib/security/aead) — Authenticated encryption with associated data. AES-128/256-GCM and ChaCha20-Poly1305. The AEAD layer used by TLS 1.3 and QUIC.
- [ecc — elliptic-curve cryptography](/docs/stdlib/security/ecc) — Ed25519 signatures, X25519 ECDH, NIST P-256, ECVRF (RFC 9381), BLS12-381 pairing-friendly threshold signatures.
- [pq — post-quantum (ML-KEM, ML-DSA, SPHINCS+)](/docs/stdlib/security/pq) — NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — post-quantum KEM and signatures.
- [zk — Halo2 + STARK zero-knowledge](/docs/stdlib/security/zk) — Halo2 + KZG10 (Plonk-style over BLS12-381) and STARK + FRI (PQ-secure, transparent setup). Two complementary zero-knowledge proof systems sharing a circuit-DSL design.
- [Auth primitives](/docs/stdlib/security/auth-primitives) — JWT, COSE, TOTP/HOTP, password hashing, token generation, Merkle trees
