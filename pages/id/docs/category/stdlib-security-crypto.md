---
id: "page:/id/docs/category/stdlib-security-crypto"
slug: "/id/docs/category/stdlib-security-crypto"
title: "Primitif kriptografi"
description: "Indeks halaman dokumentasi Verum di bawah Primitif kriptografi."
locale: "id"
canonicalId: "page:/docs/category/stdlib-security-crypto"
canonicalSha256: "e6952f47a9e90550"
---

# Primitif kriptografi {#cryptographic-primitives}

Jelajahi semua panduan dan halaman referensi di **Primitif kriptografi**:

- [kdf — derivasi kunci HKDF](/id/docs/stdlib/security/kdf) — HKDF (RFC 5869) di atas SHA-256 / SHA-384 / SHA-512 — fungsi derivasi kunci standar untuk TLS 1.3, QUIC, dan protokol modern.
- [cipher — AES + ChaCha20](/id/docs/stdlib/security/cipher) — Primitif penyandi blok (AES) dan penyandi aliran (ChaCha20). Digunakan secara internal oleh konstruksi AEAD; jarang digunakan secara langsung.
- [aead — penyandi AEAD (AES-GCM, ChaCha20-Poly1305)](/id/docs/stdlib/security/aead) — Enkripsi terautentikasi dengan data terkait. AES-128/256-GCM dan ChaCha20-Poly1305. Lapisan AEAD yang digunakan oleh TLS 1.3 dan QUIC.
- [ecc — kriptografi kurva eliptik](/id/docs/stdlib/security/ecc) — Tanda tangan Ed25519, X25519 ECDH, NIST P-256, ECVRF (RFC 9381), tanda tangan ambang batas ramah-pasangan BLS12-381.
- [pq — pasca-kuantum (ML-KEM, ML-DSA, SPHINCS+)](/id/docs/stdlib/security/pq) — NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — KEM dan tanda tangan pasca-kuantum.
- [zk — bukti nol-pengetahuan Halo2 + STARK](/id/docs/stdlib/security/zk) — Halo2 + KZG10 (bergaya Plonk di atas BLS12-381) dan STARK + FRI (aman pasca-kuantum, penyiapan transparan). Dua sistem bukti nol-pengetahuan yang saling melengkapi dengan desain DSL sirkuit bersama.
- [Primitif autentikasi](/id/docs/stdlib/security/auth-primitives) — JWT, COSE, TOTP/HOTP, hashing kata sandi, pembuatan token, pohon Merkle
