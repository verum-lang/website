---
id: "page:/ja/docs/category/stdlib-security-crypto"
slug: "/ja/docs/category/stdlib-security-crypto"
title: "暗号プリミティブ"
description: "「暗号プリミティブ」配下の Verum ドキュメントページ一覧。"
locale: "ja"
canonicalId: "page:/docs/category/stdlib-security-crypto"
canonicalSha256: "e6952f47a9e90550"
---

# 暗号プリミティブ {#cryptographic-primitives}

**暗号プリミティブ** に含まれるすべてのガイドとリファレンスページを参照できます：

- [kdf — HKDF 鍵導出](/ja/docs/stdlib/security/kdf) — SHA-256 / SHA-384 / SHA-512 上の HKDF（RFC 5869）。TLS 1.3、QUIC、および現代的なプロトコルにおける標準的な鍵導出関数です。
- [cipher — AES と ChaCha20](/ja/docs/stdlib/security/cipher) — ブロック暗号（AES）とストリーム暗号（ChaCha20）のプリミティブ。AEAD 構成によって内部的に使用され、直接使用されることはまれです。
- [aead — AEAD 暗号（AES-GCM、ChaCha20-Poly1305）](/ja/docs/stdlib/security/aead) — 関連データ付き認証付き暗号。AES-128/256-GCM および ChaCha20-Poly1305。TLS 1.3 および QUIC で使用される AEAD レイヤーです。
- [ecc — 楕円曲線暗号](/ja/docs/stdlib/security/ecc) — Ed25519 署名、X25519 ECDH、NIST P-256、ECVRF（RFC 9381）、BLS12-381 ペアリング対応しきい値署名。
- [pq — 耐量子暗号（ML-KEM、ML-DSA、SPHINCS+）](/ja/docs/stdlib/security/pq) — NIST FIPS 203（ML-KEM / Kyber）、FIPS 204（ML-DSA / Dilithium）、FIPS 205（SLH-DSA / SPHINCS+） — 耐量子 KEM および署名。
- [zk — Halo2 と STARK ゼロ知識証明](/ja/docs/stdlib/security/zk) — Halo2 + KZG10（BLS12-381 上の Plonk スタイル）および STARK + FRI（耐量子安全、透過的セットアップ）。共通の回路 DSL 設計を持つ 2 つの相補的なゼロ知識証明システムです。
- [認証プリミティブ](/ja/docs/stdlib/security/auth-primitives) — JWT、COSE、TOTP/HOTP、パスワードハッシュ、トークン生成、マークル木
