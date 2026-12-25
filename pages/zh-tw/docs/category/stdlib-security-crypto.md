---
id: "page:/zh-tw/docs/category/stdlib-security-crypto"
slug: "/zh-tw/docs/category/stdlib-security-crypto"
title: "密碼學原語"
description: "密碼學原語分類下的 Verum 文件頁面索引。"
locale: "zh-tw"
canonicalId: "page:/docs/category/stdlib-security-crypto"
canonicalSha256: "e6952f47a9e90550"
---

# 密碼學原語 {#cryptographic-primitives}

瀏覽**密碼學原語**下的所有指南與參考頁面：

- [kdf — HKDF 金鑰衍生](/zh-tw/docs/stdlib/security/kdf) — 基於 SHA-256 / SHA-384 / SHA-512 的 HKDF（RFC 5869）—— TLS 1.3、QUIC 與現代協定的標準金鑰衍生函式。
- [cipher — AES + ChaCha20](/zh-tw/docs/stdlib/security/cipher) — 區塊加密（AES）與串流加密（ChaCha20）原語。由 AEAD 建構在內部使用；極少直接使用。
- [aead — AEAD 加密演算法（AES-GCM、ChaCha20-Poly1305）](/zh-tw/docs/stdlib/security/aead) — 附帶關聯資料的認證加密（AEAD）。AES-128/256-GCM 與 ChaCha20-Poly1305。TLS 1.3 與 QUIC 所使用的 AEAD 層。
- [ecc — 橢圓曲線密碼學](/zh-tw/docs/stdlib/security/ecc) — Ed25519 簽章、X25519 ECDH、NIST P-256、ECVRF（RFC 9381）、BLS12-381 配對友善閾值簽章。
- [pq — 後量子密碼學（ML-KEM、ML-DSA、SPHINCS+）](/zh-tw/docs/stdlib/security/pq) — NIST FIPS 203（ML-KEM / Kyber）、FIPS 204（ML-DSA / Dilithium）、FIPS 205（SLH-DSA / SPHINCS+）——後量子金鑰封裝機制（KEM）與簽章。
- [zk — Halo2 + STARK 零知識證明](/zh-tw/docs/stdlib/security/zk) — Halo2 + KZG10（基於 BLS12-381 的 Plonk 風格）與 STARK + FRI（具備後量子安全性與透明設定）。共用電路 DSL 設計的兩種互補零知識證明系統。
- [驗證原語](/zh-tw/docs/stdlib/security/auth-primitives) — JWT、COSE、TOTP/HOTP、密碼雜湊、權杖產生與 Merkle 樹
