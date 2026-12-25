---
id: "page:/vi/docs/category/stdlib-security-crypto"
slug: "/vi/docs/category/stdlib-security-crypto"
title: "Các nguyên thủy mật mã học"
description: "Mục lục các trang tài liệu Verum thuộc mục Các nguyên thủy mật mã học."
locale: "vi"
canonicalId: "page:/docs/category/stdlib-security-crypto"
canonicalSha256: "e6952f47a9e90550"
---

# Các nguyên thủy mật mã học {#cryptographic-primitives}

Duyệt tất cả các hướng dẫn và trang tham chiếu trong **Các nguyên thủy mật mã học**:

- [kdf — dẫn xuất khóa HKDF](/vi/docs/stdlib/security/kdf) — HKDF (RFC 5869) trên SHA-256 / SHA-384 / SHA-512 — hàm dẫn xuất khóa tiêu chuẩn cho TLS 1.3, QUIC và các giao thức hiện đại.
- [cipher — AES + ChaCha20](/vi/docs/stdlib/security/cipher) — Các nguyên thủy mã khối (AES) và mã dòng (ChaCha20). Được dùng nội bộ bởi các cấu trúc AEAD; hiếm khi dùng trực tiếp.
- [aead — mã AEAD (AES-GCM, ChaCha20-Poly1305)](/vi/docs/stdlib/security/aead) — Mã hóa xác thực kèm dữ liệu liên kết (AEAD). AES-128/256-GCM và ChaCha20-Poly1305. Tầng AEAD được dùng bởi TLS 1.3 và QUIC.
- [ecc — mật mã đường cong elliptic](/vi/docs/stdlib/security/ecc) — Chữ ký Ed25519, X25519 ECDH, NIST P-256, ECVRF (RFC 9381), chữ ký ngưỡng thân thiện ghép cặp BLS12-381.
- [pq — hậu lượng tử (ML-KEM, ML-DSA, SPHINCS+)](/vi/docs/stdlib/security/pq) — NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — cơ chế đóng gói khóa (KEM) và chữ ký hậu lượng tử.
- [zk — không tiết lộ thông tin Halo2 + STARK](/vi/docs/stdlib/security/zk) — Halo2 + KZG10 (kiểu Plonk trên BLS12-381) và STARK + FRI (bảo mật hậu lượng tử, thiết lập minh bạch). Hai hệ thống chứng minh không tiết lộ thông tin bổ trợ nhau, dùng chung một thiết kế DSL mạch.
- [Các nguyên thủy xác thực](/vi/docs/stdlib/security/auth-primitives) — JWT, COSE, TOTP/HOTP, băm mật khẩu, tạo token, cây Merkle
