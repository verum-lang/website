---
id: "page:/uk/docs/category/stdlib-security-crypto"
slug: "/uk/docs/category/stdlib-security-crypto"
title: "Криптографічні примітиви"
description: "Індекс сторінок документації Verum у розділі «Криптографічні примітиви»."
locale: "uk"
canonicalId: "page:/docs/category/stdlib-security-crypto"
canonicalSha256: "e6952f47a9e90550"
---

# Криптографічні примітиви {#cryptographic-primitives}

Переглянути всі посібники та довідникові сторінки в розділі **Криптографічні примітиви**:

- [kdf — формування ключів HKDF](/uk/docs/stdlib/security/kdf) — HKDF (RFC 5869) поверх SHA-256 / SHA-384 / SHA-512 — стандартна функція формування ключів для TLS 1.3, QUIC і сучасних протоколів.
- [cipher — AES + ChaCha20](/uk/docs/stdlib/security/cipher) — Примітиви блочного шифру (AES) та потокового шифру (ChaCha20). Використовуються всередині конструкцій AEAD; напряму застосовуються рідко.
- [aead — шифри AEAD (AES-GCM, ChaCha20-Poly1305)](/uk/docs/stdlib/security/aead) — Автентифіковане шифрування з асоційованими даними. AES-128/256-GCM та ChaCha20-Poly1305. Шар AEAD, що використовується в TLS 1.3 і QUIC.
- [ecc — криптографія на еліптичних кривих](/uk/docs/stdlib/security/ecc) — Підписи Ed25519, X25519 ECDH, NIST P-256, ECVRF (RFC 9381), порогові підписи на дружніх до спарювання кривих BLS12-381.
- [pq — постквантова криптографія (ML-KEM, ML-DSA, SPHINCS+)](/uk/docs/stdlib/security/pq) — NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — постквантові KEM та підписи.
- [zk — доведення з нульовим розголошенням Halo2 + STARK](/uk/docs/stdlib/security/zk) — Halo2 + KZG10 (у стилі Plonk поверх BLS12-381) та STARK + FRI (постквантово стійке, прозоре налаштування). Дві взаємодоповнювальні системи доведень із нульовим розголошенням, що поділяють спільний дизайн DSL для схем.
- [Примітиви автентифікації](/uk/docs/stdlib/security/auth-primitives) — JWT, COSE, TOTP/HOTP, гешування паролів, генерація токенів, дерева Меркла
