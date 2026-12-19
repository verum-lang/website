---
id: "page:/fr/docs/category/stdlib-security-crypto"
slug: "/fr/docs/category/stdlib-security-crypto"
title: "Primitives cryptographiques"
description: "Index des pages de documentation Verum dans la catégorie Primitives cryptographiques."
locale: "fr"
canonicalId: "page:/docs/category/stdlib-security-crypto"
canonicalSha256: "e6952f47a9e90550"
---

# Primitives cryptographiques {#cryptographic-primitives}

Parcourez tous les guides et pages de référence dans **Primitives cryptographiques** :

- [kdf — dérivation de clés HKDF](/fr/docs/stdlib/security/kdf) — HKDF (RFC 5869) sur SHA-256 / SHA-384 / SHA-512 — la fonction standard de dérivation de clés pour TLS 1.3, QUIC et les protocoles modernes.
- [cipher — AES + ChaCha20](/fr/docs/stdlib/security/cipher) — Primitives de chiffrement par bloc (AES) et de chiffrement par flot (ChaCha20). Utilisées en interne par les constructions AEAD ; rarement utilisées directement.
- [aead — chiffrements AEAD (AES-GCM, ChaCha20-Poly1305)](/fr/docs/stdlib/security/aead) — Chiffrement authentifié avec données associées. AES-128/256-GCM et ChaCha20-Poly1305. La couche AEAD utilisée par TLS 1.3 et QUIC.
- [ecc — cryptographie sur courbes elliptiques](/fr/docs/stdlib/security/ecc) — Signatures Ed25519, ECDH X25519, NIST P-256, ECVRF (RFC 9381), signatures à seuil sur courbes à couplage BLS12-381.
- [pq — cryptographie post-quantique (ML-KEM, ML-DSA, SPHINCS+)](/fr/docs/stdlib/security/pq) — NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — KEM et signatures post-quantiques.
- [zk — preuves à divulgation nulle de connaissance Halo2 + STARK](/fr/docs/stdlib/security/zk) — Halo2 + KZG10 (de style Plonk sur BLS12-381) et STARK + FRI (sécurité post-quantique, configuration transparente). Deux systèmes complémentaires de preuves à divulgation nulle de connaissance partageant une conception de DSL de circuits.
- [Primitives d'authentification](/fr/docs/stdlib/security/auth-primitives) — JWT, COSE, TOTP/HOTP, hachage de mots de passe, génération de jetons, arbres de Merkle
