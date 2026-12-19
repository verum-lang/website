---
id: "page:/ru/docs/category/stdlib-security-crypto"
slug: "/ru/docs/category/stdlib-security-crypto"
title: "Криптографические примитивы"
description: "Список страниц документации Verum в разделе «Криптографические примитивы»."
locale: "ru"
canonicalId: "page:/docs/category/stdlib-security-crypto"
canonicalSha256: "e6952f47a9e90550"
---

# Криптографические примитивы {#cryptographic-primitives}

Просмотрите все руководства и справочные страницы в разделе **Криптографические примитивы**:

- [kdf — выработка ключей HKDF](/ru/docs/stdlib/security/kdf) — HKDF (RFC 5869) поверх SHA-256 / SHA-384 / SHA-512 — стандартная функция выработки ключей для TLS 1.3, QUIC и современных протоколов.
- [cipher — AES + ChaCha20](/ru/docs/stdlib/security/cipher) — Примитивы блочного шифра (AES) и потокового шифра (ChaCha20). Используются внутри конструкций AEAD и редко применяются напрямую.
- [aead — шифры AEAD (AES-GCM, ChaCha20-Poly1305)](/ru/docs/stdlib/security/aead) — Аутентифицированное шифрование с присоединёнными данными. AES-128/256-GCM и ChaCha20-Poly1305. Слой AEAD, используемый в TLS 1.3 и QUIC.
- [ecc — криптография на эллиптических кривых](/ru/docs/stdlib/security/ecc) — Подписи Ed25519, X25519 ECDH, NIST P-256, ECVRF (RFC 9381), пороговые подписи на дружественных к спариванию кривых BLS12-381.
- [pq — постквантовая криптография (ML-KEM, ML-DSA, SPHINCS+)](/ru/docs/stdlib/security/pq) — NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — постквантовые KEM и подписи.
- [zk — доказательства с нулевым разглашением Halo2 + STARK](/ru/docs/stdlib/security/zk) — Halo2 + KZG10 (в стиле Plonk поверх BLS12-381) и STARK + FRI (постквантовая стойкость, прозрачная настройка). Две взаимодополняющие системы доказательств с нулевым разглашением на основе общего DSL для схем.
- [Примитивы аутентификации](/ru/docs/stdlib/security/auth-primitives) — JWT, COSE, TOTP/HOTP, хеширование паролей, генерация токенов, деревья Меркла
