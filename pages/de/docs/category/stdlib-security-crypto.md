---
id: "page:/de/docs/category/stdlib-security-crypto"
slug: "/de/docs/category/stdlib-security-crypto"
title: "Kryptografische Primitive"
description: "Übersicht der Verum-Dokumentationsseiten unter Kryptografische Primitive."
locale: "de"
canonicalId: "page:/docs/category/stdlib-security-crypto"
canonicalSha256: "e6952f47a9e90550"
---

# Kryptografische Primitive {#cryptographic-primitives}

Durchsuchen Sie alle Leitfäden und Referenzseiten unter **Kryptografische Primitive**:

- [kdf — HKDF-Schlüsselableitung](/de/docs/stdlib/security/kdf) — HKDF (RFC 5869) über SHA-256 / SHA-384 / SHA-512 — die Standard-Schlüsselableitungsfunktion für TLS 1.3, QUIC und moderne Protokolle.
- [cipher — AES + ChaCha20](/de/docs/stdlib/security/cipher) — Primitive für Blockchiffren (AES) und Stromchiffren (ChaCha20). Intern von den AEAD-Konstruktionen verwendet; selten direkt eingesetzt.
- [aead — AEAD-Chiffren (AES-GCM, ChaCha20-Poly1305)](/de/docs/stdlib/security/aead) — Authentifizierte Verschlüsselung mit assoziierten Daten. AES-128/256-GCM und ChaCha20-Poly1305. Die von TLS 1.3 und QUIC verwendete AEAD-Schicht.
- [ecc — Elliptische-Kurven-Kryptografie](/de/docs/stdlib/security/ecc) — Ed25519-Signaturen, X25519-ECDH, NIST P-256, ECVRF (RFC 9381), paarungsfreundliche BLS12-381-Schwellenwertsignaturen.
- [pq — Post-Quanten-Kryptografie (ML-KEM, ML-DSA, SPHINCS+)](/de/docs/stdlib/security/pq) — NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — Post-Quanten-KEM und -Signaturen.
- [zk — Halo2 + STARK Zero-Knowledge](/de/docs/stdlib/security/zk) — Halo2 + KZG10 (Plonk-artig über BLS12-381) und STARK + FRI (PQ-sicher, transparentes Setup). Zwei komplementäre Zero-Knowledge-Beweissysteme mit gemeinsamem Circuit-DSL-Design.
- [Auth-Primitive](/de/docs/stdlib/security/auth-primitives) — JWT, COSE, TOTP/HOTP, Passwort-Hashing, Token-Generierung, Merkle-Bäume
