---
id: "page:/tr/docs/category/stdlib-security-crypto"
slug: "/tr/docs/category/stdlib-security-crypto"
title: "Kriptografik ilkeller"
description: "Kriptografik ilkeller altındaki Verum belgeleri dizini."
locale: "tr"
canonicalId: "page:/docs/category/stdlib-security-crypto"
canonicalSha256: "e6952f47a9e90550"
---

# Kriptografik ilkeller {#cryptographic-primitives}

**Kriptografik ilkeller** kapsamındaki tüm kılavuzlara ve başvuru sayfalarına göz atın:

- [kdf — HKDF anahtar türetme](/tr/docs/stdlib/security/kdf) — SHA-256 / SHA-384 / SHA-512 üzerinde HKDF (RFC 5869) — TLS 1.3, QUIC ve modern protokoller için standart anahtar türetme işlevi.
- [cipher — AES + ChaCha20](/tr/docs/stdlib/security/cipher) — Blok şifre (AES) ve akış şifresi (ChaCha20) ilkelleri. AEAD yapıları tarafından dahili olarak kullanılır; nadiren doğrudan kullanılır.
- [aead — AEAD şifreleri (AES-GCM, ChaCha20-Poly1305)](/tr/docs/stdlib/security/aead) — İlişkili verili kimlik doğrulamalı şifreleme. AES-128/256-GCM ve ChaCha20-Poly1305. TLS 1.3 ve QUIC tarafından kullanılan AEAD katmanı.
- [ecc — eliptik eğri kriptografisi](/tr/docs/stdlib/security/ecc) — Ed25519 imzaları, X25519 ECDH, NIST P-256, ECVRF (RFC 9381), BLS12-381 eşleme dostu eşik imzaları.
- [pq — kuantum sonrası (ML-KEM, ML-DSA, SPHINCS+)](/tr/docs/stdlib/security/pq) — NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — kuantum sonrası KEM ve imzalar.
- [zk — Halo2 + STARK sıfır bilgi](/tr/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381 üzerinde Plonk tarzı) ve STARK + FRI (PQ-güvenli, şeffaf kurulum). Ortak bir devre-DSL tasarımını paylaşan iki tamamlayıcı sıfır bilgi kanıt sistemi.
- [Kimlik doğrulama ilkelleri](/tr/docs/stdlib/security/auth-primitives) — JWT, COSE, TOTP/HOTP, parola özetleme, belirteç üretimi, Merkle ağaçları
