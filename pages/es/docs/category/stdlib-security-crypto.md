---
id: "page:/es/docs/category/stdlib-security-crypto"
slug: "/es/docs/category/stdlib-security-crypto"
title: "Primitivas criptográficas"
description: "Índice de páginas de documentación de Verum bajo Primitivas criptográficas."
locale: "es"
canonicalId: "page:/docs/category/stdlib-security-crypto"
canonicalSha256: "e6952f47a9e90550"
---

# Primitivas criptográficas {#cryptographic-primitives}

Explora todas las guías y páginas de referencia en **Primitivas criptográficas**:

- [kdf — derivación de claves HKDF](/es/docs/stdlib/security/kdf) — HKDF (RFC 5869) sobre SHA-256 / SHA-384 / SHA-512: la función estándar de derivación de claves para TLS 1.3, QUIC y protocolos modernos.
- [cipher — AES y ChaCha20](/es/docs/stdlib/security/cipher) — Primitivas de cifrado por bloques (AES) y cifrado de flujo (ChaCha20). Utilizadas internamente por las construcciones AEAD; rara vez se usan de forma directa.
- [aead — cifrados AEAD (AES-GCM, ChaCha20-Poly1305)](/es/docs/stdlib/security/aead) — Cifrado autenticado con datos asociados. AES-128/256-GCM y ChaCha20-Poly1305. La capa AEAD utilizada por TLS 1.3 y QUIC.
- [ecc — criptografía de curva elíptica](/es/docs/stdlib/security/ecc) — Firmas Ed25519, ECDH X25519, NIST P-256, ECVRF (RFC 9381), firmas umbral basadas en emparejamientos BLS12-381.
- [pq — poscuántica (ML-KEM, ML-DSA, SPHINCS+)](/es/docs/stdlib/security/pq) — NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+): KEM y firmas poscuánticas.
- [zk — conocimiento cero Halo2 + STARK](/es/docs/stdlib/security/zk) — Halo2 + KZG10 (estilo Plonk sobre BLS12-381) y STARK + FRI (seguridad poscuántica, configuración transparente). Dos sistemas complementarios de pruebas de conocimiento cero que comparten un diseño de DSL para circuitos.
- [Primitivas de autenticación](/es/docs/stdlib/security/auth-primitives) — JWT, COSE, TOTP/HOTP, hash de contraseñas, generación de tokens, árboles de Merkle
