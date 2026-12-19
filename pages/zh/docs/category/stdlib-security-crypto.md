---
id: "page:/zh/docs/category/stdlib-security-crypto"
slug: "/zh/docs/category/stdlib-security-crypto"
title: "密码学原语"
description: "“密码学原语”分类下的 Verum 文档页面索引。"
locale: "zh"
canonicalId: "page:/docs/category/stdlib-security-crypto"
canonicalSha256: "e6952f47a9e90550"
---

# 密码学原语 {#cryptographic-primitives}

浏览**密码学原语**下的所有指南与参考页面：

- [kdf — HKDF 密钥派生](/zh/docs/stdlib/security/kdf) — 基于 SHA-256 / SHA-384 / SHA-512 的 HKDF（RFC 5869）——TLS 1.3、QUIC 与现代协议的标准密钥派生函数。
- [cipher — AES 与 ChaCha20](/zh/docs/stdlib/security/cipher) — 分组密码（AES）与流密码（ChaCha20）原语。供 AEAD 构造内部使用；极少直接调用。
- [aead — AEAD 密码（AES-GCM、ChaCha20-Poly1305）](/zh/docs/stdlib/security/aead) — 带关联数据的认证加密。支持 AES-128/256-GCM 与 ChaCha20-Poly1305。TLS 1.3 和 QUIC 所使用的 AEAD 层。
- [ecc — 椭圆曲线密码学](/zh/docs/stdlib/security/ecc) — Ed25519 签名、X25519 ECDH、NIST P-256、ECVRF（RFC 9381）以及 BLS12-381 配对友好门限签名。
- [pq — 后量子密码（ML-KEM、ML-DSA、SPHINCS+）](/zh/docs/stdlib/security/pq) — NIST FIPS 203（ML-KEM / Kyber）、FIPS 204（ML-DSA / Dilithium）、FIPS 205（SLH-DSA / SPHINCS+）——后量子密钥封装机制与签名。
- [zk — Halo2 + STARK 零知识证明](/zh/docs/stdlib/security/zk) — Halo2 + KZG10（基于 BLS12-381 的 Plonk 风格）与 STARK + FRI（抗后量子、透明可信设置）。两种互补的零知识证明系统共享统一的电路 DSL 设计。
- [认证原语](/zh/docs/stdlib/security/auth-primitives) — JWT、COSE、TOTP/HOTP、口令哈希、令牌生成、Merkle 树
