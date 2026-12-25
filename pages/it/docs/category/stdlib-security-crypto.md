---
id: "page:/it/docs/category/stdlib-security-crypto"
slug: "/it/docs/category/stdlib-security-crypto"
title: "Primitive crittografiche"
description: "Indice delle pagine della documentazione Verum in Primitive crittografiche."
locale: "it"
canonicalId: "page:/docs/category/stdlib-security-crypto"
canonicalSha256: "e6952f47a9e90550"
---

# Primitive crittografiche {#cryptographic-primitives}

Sfoglia tutte le guide e le pagine di riferimento in **Primitive crittografiche**:

- [kdf — derivazione di chiavi HKDF](/it/docs/stdlib/security/kdf) — HKDF (RFC 5869) su SHA-256 / SHA-384 / SHA-512 — la funzione standard di derivazione delle chiavi per TLS 1.3, QUIC e i protocolli moderni.
- [cipher — AES + ChaCha20](/it/docs/stdlib/security/cipher) — Primitive di cifrario a blocchi (AES) e cifrario a flusso (ChaCha20). Usate internamente dalle costruzioni AEAD; raramente usate direttamente.
- [aead — cifrari AEAD (AES-GCM, ChaCha20-Poly1305)](/it/docs/stdlib/security/aead) — Crittografia autenticata con dati associati. AES-128/256-GCM e ChaCha20-Poly1305. Il livello AEAD usato da TLS 1.3 e QUIC.
- [ecc — crittografia a curve ellittiche](/it/docs/stdlib/security/ecc) — Firme Ed25519, X25519 ECDH, NIST P-256, ECVRF (RFC 9381), firme a soglia su curve con pairing BLS12-381.
- [pq — post-quantistica (ML-KEM, ML-DSA, SPHINCS+)](/it/docs/stdlib/security/pq) — NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — KEM e firme post-quantistiche.
- [zk — conoscenza zero Halo2 + STARK](/it/docs/stdlib/security/zk) — Halo2 + KZG10 (in stile Plonk su BLS12-381) e STARK + FRI (sicuro nel modello post-quantistico, setup trasparente). Due sistemi di prova a conoscenza zero complementari che condividono un design DSL per i circuiti.
- [Primitive di autenticazione](/it/docs/stdlib/security/auth-primitives) — JWT, COSE, TOTP/HOTP, hashing delle password, generazione di token, alberi di Merkle
