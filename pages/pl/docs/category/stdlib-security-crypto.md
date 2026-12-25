---
id: "page:/pl/docs/category/stdlib-security-crypto"
slug: "/pl/docs/category/stdlib-security-crypto"
title: "Prymitywy kryptograficzne"
description: "Spis stron dokumentacji Verum w kategorii Prymitywy kryptograficzne."
locale: "pl"
canonicalId: "page:/docs/category/stdlib-security-crypto"
canonicalSha256: "e6952f47a9e90550"
---

# Prymitywy kryptograficzne {#cryptographic-primitives}

Przeglądaj wszystkie przewodniki i strony referencyjne w kategorii **Prymitywy kryptograficzne**:

- [kdf — wyprowadzanie kluczy HKDF](/pl/docs/stdlib/security/kdf) — HKDF (RFC 5869) na bazie SHA-256 / SHA-384 / SHA-512 — standardowa funkcja wyprowadzania kluczy dla TLS 1.3, QUIC oraz współczesnych protokołów.
- [cipher — AES + ChaCha20](/pl/docs/stdlib/security/cipher) — Prymitywy szyfru blokowego (AES) oraz szyfru strumieniowego (ChaCha20). Używane wewnętrznie przez konstrukcje AEAD; rzadko stosowane bezpośrednio.
- [aead — szyfry AEAD (AES-GCM, ChaCha20-Poly1305)](/pl/docs/stdlib/security/aead) — Uwierzytelnione szyfrowanie z danymi stowarzyszonymi. AES-128/256-GCM oraz ChaCha20-Poly1305. Warstwa AEAD stosowana w TLS 1.3 i QUIC.
- [ecc — kryptografia krzywych eliptycznych](/pl/docs/stdlib/security/ecc) — Podpisy Ed25519, X25519 ECDH, NIST P-256, ECVRF (RFC 9381), podpisy progowe oparte na parach dla BLS12-381.
- [pq — kryptografia postkwantowa (ML-KEM, ML-DSA, SPHINCS+)](/pl/docs/stdlib/security/pq) — NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — postkwantowe mechanizmy KEM oraz podpisy.
- [zk — dowody z wiedzą zerową Halo2 + STARK](/pl/docs/stdlib/security/zk) — Halo2 + KZG10 (w stylu Plonk nad BLS12-381) oraz STARK + FRI (bezpieczne postkwantowo, z przejrzystą konfiguracją). Dwa uzupełniające się systemy dowodów z wiedzą zerową o wspólnej architekturze DSL dla obwodów.
- [Prymitywy uwierzytelniania](/pl/docs/stdlib/security/auth-primitives) — JWT, COSE, TOTP/HOTP, haszowanie haseł, generowanie tokenów, drzewa Merkle’a
