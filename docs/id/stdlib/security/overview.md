---
sidebar_position: 1
title: security — ikhtisar
description: Primitif keamanan Verum — kriptografi, tag klasifikasi runtime, wilayah, kapabilitas, identitas, dan rahasia. Pustaka berstandar industri yang terpadu.
locale: "id"
canonicalId: "stdlib/security/overview"
canonicalSha256: "c90a33ee16833964"
slug: "/id/docs/stdlib/security/overview"
---

# `core.security` — ikhtisar {#core-security-overview}

Subpohon `core.security` adalah lapisan keamanan terkonsolidasi milik Verum.
Lapisan ini mencakup tag klasifikasi runtime dan perbandingan aliran eksplisit;
aplikasi menentukan sendiri cara menerapkan perbandingan tersebut. Tidak ada tumpukan kripto paralel,
maupun pembungkus FFI jalan pintas — lapisan di bawah TLS, QUIC, SPIFFE,
token gRPC, dan token AEAD tingkat aplikasi adalah **kode yang sama**.

## Prinsip desain {#design-principles}

### 1. Satu lapisan horizontal tunggal, tanpa duplikasi {#1-single-horizontal-layer-zero-duplication}

Keputusan arsitektural yang menjadi pedoman: primitif kripto hanya ada di satu tempat, yaitu di
`core.security`, dan digunakan oleh setiap protokol. Ketika paket QUIC
membutuhkan AEAD, ia memanggil `aead.chacha20_poly1305` yang sama dengan yang
digunakan lapisan rekaman TLS 1.3, dan fungsi yang sama pula yang dapat digunakan
aplikasi itu sendiri untuk menyegel cookie.

Jika Anda merasa perlu membungkus pustaka kripto lain hanya untuk
"satu kasus penggunaan ini saja", itu adalah bug. Buka laporan masalah (issue).

### 2. Kunci dan nonce bertipe penyempurnaan {#2-refinement-typed-keys-and-nonces}

Semua tipe kunci dan nonce berupa larik bita berukuran tetap. `AesKey128` adalah
`[Byte; 16]`, `AesKey256` adalah `[Byte; 32]`, `ChaChaKey` adalah `[Byte; 32]`,
dan setiap nonce AEAD adalah `[Byte; 12]` (konvensi RFC 8446 / RFC 9001).
Kunci atau nonce dengan ukuran yang salah merupakan **galat tipe**, bukan kondisi
runtime. Bug penggunaan ulang nonce yang menghantui API sandi di ekosistem
lain dibuat jauh lebih sulit untuk ditulis secara struktural.

### 3. Constant-time berdasarkan konstruksi {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Setiap primitif pada lapisan ini diimplementasikan dalam Verum murni dan dirancang untuk
eksekusi constant-time pada tingkat algoritma:

- tidak ada percabangan yang bergantung pada data rahasia;
- tidak ada akses memori yang diindeks oleh bita rahasia (dengan pengecualian
  yang dicatat pada AES, yang menggunakan pencarian tabel S-box — lihat
  [`cipher`](/id/docs/stdlib/security/cipher#side-channels));
- iterasi dengan jumlah tetap;
- perbandingan constant-time melalui
  [`core.subtle.constant_time.constant_time_eq`](/id/docs/stdlib/subtle).

Semua algoritma kriptografi dikompilasi langsung melalui VBC (bytecode Verum) dan
penurunan LLVM native tanpa pustaka C eksternal maupun shim akselerasi perangkat keras terpisah.

### 4. Mengutamakan produksi, selaras standar {#4-production-first-standards-aligned}

Standar algoritma mendefinisikan perilaku dan vektor uji yang diharapkan.
Pencocokan vektor tersebut di Verum memerlukan eksekusi yang berhasil pada
API dan backend spesifik; lihat [status runtime](#runtime-status) untuk keterbatasan
yang diketahui.

- FIPS 180-4 (keluarga SHA-2)
- FIPS 197 (AES)
- NIST SP 800-38D (AES-GCM)
- NIST FIPS 203 / 204 / 205 (ML-KEM / ML-DSA / SLH-DSA pasca-kuantum)
- RFC 2104 (HMAC), 4231 (vektor uji HMAC)
- RFC 5869 (HKDF)
- RFC 7748 (Curve25519 / X25519)
- RFC 8032 (Ed25519)
- RFC 8439 (ChaCha20-Poly1305)
- RFC 8446 (TLS 1.3), 9001 (QUIC), 9113 (HTTP/2)
- RFC 9381 (ECVRF — Verifiable Random Function)
- IETF draft-irtf-cfrg-bls-signature (tanda tangan BLS12-381 + agregasi ambang batas)
- IETF draft-irtf-cfrg-pairing-friendly-curves (penetapan parameter BLS12-381)
- Spesifikasi BLAKE3 (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020)
- Spesifikasi Halo2 (Zcash Foundation, dibangun di atas Bowe / Grigg / Hopwood 2019)
- Ben-Sasson dkk. STARK + FRI (2018)

## Peta modul {#module-map}

Pohon di bawah ini memetakan `core/security/` secara persis — setiap nama berkas
ditautkan ke halaman dokumentasi khusus.

```
# Digest, MAC, entropi, dan primitif constant-time TIDAK berada di sini: semuanya
# adalah komputasi atas bita, hanya bergantung pada `core`, dan ditempatkan
# di bawah modul ini agar filter Bloom dapat memperoleh hash tanpa
# bergantung pada tumpukan kripto.
#
#   core/hash/    — checksum / fast / crypto / legacy   (lihat: stdlib/hash)
#   core/mac/     — HMAC, Poly1305                      (lihat: stdlib/mac)
#   core/random/  — aman vs deterministik               (lihat: stdlib/random)
#   core/subtle/  — perbandingan constant-time, penolisasi (lihat: stdlib/subtle)
#
# Yang tersisa di bawah ini adalah komponen yang benar-benar menalar tentang kepercayaan.

core/security/
├── kdf/
│   └── hkdf.vr         — HKDF-{SHA-256, SHA-384, SHA-512}
├── cipher/
│   ├── aes.vr          — sandi blok AES-128 / AES-256
│   └── chacha20.vr     — sandi aliran ChaCha20
├── aead/
│   ├── aes_gcm.vr      — AEAD AES-128-GCM / AES-256-GCM
│   └── chacha20_poly1305.vr — AEAD ChaCha20-Poly1305
├── ecc/
│   ├── ed25519.vr      — tanda tangan Ed25519 (RFC 8032)
│   ├── p256.vr         — NIST P-256 (FIPS 186-4)
│   ├── x25519.vr       — ECDH Curve25519 (RFC 7748)
│   ├── vrf.vr          — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381)
│   └── bls12_381.vr    — kurva pairing BLS12-381, tanda tangan ambang batas + agregat
├── pq/
│   ├── ml_kem.vr       — ML-KEM-512/768/1024 (FIPS 203)
│   ├── ml_dsa.vr       — ML-DSA (FIPS 204)
│   └── sphincs_plus.vr — SLH-DSA / SPHINCS+ (FIPS 205) — 12 set parameter
├── zk/
│   ├── halo2/          — Halo2 + KZG10 (gaya Plonk di atas BLS12-381)
│   │   ├── circuit.vr  —   DSL sirkuit (Column / Selector / Gate / Lookup)
│   │   ├── srs.vr      —   SRS universal + seremoni
│   │   ├── prover.vr   —   precompute + prove + prove_with_aux
│   │   └── verifier.vr —   verify + verify_batch
│   └── stark/          — STARK + FRI (aman-PQ, penyiapan transparan)
│       ├── air.vr      —   DSL AIR (Expr / TransitionConstraint / BoundaryConstraint)
│       ├── prover.vr   —   prove
│       └── verifier.vr —   AirVk + verify + verify_batch
├── spiffe/
│   ├── id.vr           — penguraian URI SPIFFE
│   ├── svid.vr         — tipe X.509-SVID + JWT-SVID
│   └── workload_api.vr — klien SPIRE
├── secrets/
│   ├── core_protocol.vr — abstraksi backend rahasia
│   ├── aws.vr          — AWS Secrets Manager
│   ├── gcp.vr          — GCP Secret Manager
│   └── vault.vr        — HashiCorp Vault
├── labels.vr           — tag klasifikasi runtime
└── regions.vr          — isolasi berbasis wilayah
```

## Peta dokumentasi {#documentation-map}

### Primitif kriptografi {#cryptographic-primitives}

- [**`kdf`**](/id/docs/stdlib/security/kdf) — HKDF (Extract/Expand)
- [**`cipher`**](/id/docs/stdlib/security/cipher) — AES, ChaCha20
- [**`aead`**](/id/docs/stdlib/security/aead) — AES-GCM, ChaCha20-Poly1305
- [**`ecc`**](/id/docs/stdlib/security/ecc) — Ed25519, P-256, X25519, ECVRF (RFC 9381), BLS12-381 (pairing + tanda tangan ambang batas)
- [**`pq`**](/id/docs/stdlib/security/pq) — ML-KEM, ML-DSA, SPHINCS+ pasca-kuantum
- [**`zk`**](/id/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) dan STARK + FRI (aman-PQ)

### Di bawah modul ini — primitif bita, bukan kebijakan keamanan {#below-this-module-byte-primitives-not-security-policy}

- [**`core.hash`**](/id/docs/stdlib/hash) — digest yang dikelompokkan menurut jaminan: checksum / fast / crypto / legacy
- [**`core.mac`**](/id/docs/stdlib/mac) — keluarga HMAC-SHA + Poly1305
- [**`core.random`**](/id/docs/stdlib/random) — aman (CSPRNG) vs deterministik (dapat direproduksi)
- [**`core.subtle`**](/id/docs/stdlib/subtle) — perbandingan constant-time, penolisasi

### Identitas, rahasia, kebijakan {#identity-secrets-policy}

- [**`spiffe`**](/id/docs/stdlib/security/spiffe) — identitas beban kerja (SPIFFE/SPIRE)
- [**`secrets`**](/id/docs/stdlib/security/secrets) — backend rahasia cloud / Vault
- [**`labels`**](/id/docs/stdlib/security/labels) — tag runtime dan perbandingan aliran
- [**`regions`**](/id/docs/stdlib/security/regions) — isolasi berbasis wilayah
- [**`capabilities`**](/id/docs/stdlib/security/capabilities) — pembatasan kapabilitas dan keterbatasan anotasi

## Cakupan cipher-suite TLS 1.3 / QUIC {#tls-1-3-quic-cipher-suite-coverage}

Matriks ini adalah pembenaran konkret dari klaim "satu lapisan horizontal
tunggal". Setiap cipher-suite TLS 1.3 yang dinegosiasikan QUIC
dapat diimplementasikan hanya menggunakan modul dari subpohon ini.

| Cipher-suite | Hash | KDF | AEAD | KEX |
|--------------|------|-----|------|-----|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/id/docs/stdlib/hash) | [`hkdf_sha256`](/id/docs/stdlib/security/kdf) | [`aes_gcm-128`](/id/docs/stdlib/security/aead) | [`x25519`](/id/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/id/docs/stdlib/hash) | [`hkdf_sha384`](/id/docs/stdlib/security/kdf) | [`aes_gcm-256`](/id/docs/stdlib/security/aead) | [`x25519`](/id/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/id/docs/stdlib/hash) | [`hkdf_sha256`](/id/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/id/docs/stdlib/security/aead) | [`x25519`](/id/docs/stdlib/security/ecc) |
| `X25519MLKEM768` (hibrida PQ) | — | — | — | [`x25519`](/id/docs/stdlib/security/ecc) + [`ml_kem-768`](/id/docs/stdlib/security/pq) |

:::caution{title="Apa yang diklaim matriks ini, dan apa yang tidak"}

`X25519`, `ML-KEM`, `ML-DSA`, `SLH-DSA`, `BLS12-381`, `Halo2`, dan `STARK`
diimplementasikan dalam Verum murni tanpa shim C eksternal maupun intrinsik
yang tidak terdaftar. Kesesuaian protokol ujung-ke-ujung tetap memerlukan validasi terpisah
untuk setiap algoritma dan tingkat eksekusi; lihat tabel di bawah untuk status tingkat
per primitif.

:::

## Model ancaman dan apa yang TIDAK dicakup lapisan ini {#threat-model-and-what-the-layer-does-not-cover}

- **Kompromi titik akhir (endpoint).** Jika proses telah dikompromikan,
  tidak ada apa pun yang dilakukan pustaka ini yang dapat mencegah pencurian kunci. Gunakan penyimpanan kunci
  berbasis perangkat keras untuk kunci bernilai tinggi (KMS platform, HSM melalui
  [`secrets`](/id/docs/stdlib/security/secrets)).

- **Saluran samping fisik.** Analisis daya, emanasi elektromagnetik,
  dan serangan akustik berada di luar cakupan. Jika Anda membutuhkan
  ketahanan terhadap serangan tersebut, jalankan rahasia Anda di dalam TEE (Intel
  SGX / TDX, AMD SEV-SNP, ARM CCA). Disiplin constant-time pada pustaka ini
  hanya melindungi dari saluran samping *pewaktu (timing)*.

- **Terobosan kriptanalisis.** Ketika sebuah primitif berhasil dipatahkan,
  mitigasi pustaka ini adalah mengeluarkan peringatan pengusangan waktu-kompilasi
  dan menyediakan jalur migrasi.
  Protokol hilir dengan konfigurasi publik (negosiasi cipher-suite
  TLS 1.3) menghapus primitif yang rusak tersebut dari nilai bawaannya
  sambil tetap menyediakannya di bawah penanda pilih-ikut (opt-in) eksplisit.

- **Penyalahgunaan kunci sekali pakai.** Keamanan Poly1305 bergantung pada
  kunci MAC yang digunakan **tepat satu kali**. Konstruksi
  [`aead`](/id/docs/stdlib/security/aead) menurunkan kunci Poly1305 baru
  dari ChaCha20 untuk setiap pesan — ikuti pola yang sama
  jika Anda membangun skema khusus.

- **RNG yang lemah.** Semua keacakan dalam pustaka ini berasal dari
  CSPRNG platform (`getrandom(2)`, `arc4random_buf`,
  `BCryptGenRandom`). JANGAN memasok bita "acak" Anda sendiri
  kecuali bita tersebut berasal dari CSPRNG yang telah diaudit.

## Hubungan dengan dokumentasi Verum lainnya {#relationship-to-other-verum-docs}

- **[guides/security](/id/docs/guides/security)** — panduan praktis
  tingkat tinggi: apa yang dicegah Verum berdasarkan konstruksi dan
  apa yang memerlukan disiplin pemrogram.
- **[language/cbgr](/id/docs/language/cbgr)** — keamanan memori.
- **[verification/contracts](/id/docs/verification/contracts)** —
  kontrak formal pada fungsi kripto (penyempurnaan constant-time dan
  invarian ketidakterulangan nonce).
- **[stdlib/net](/id/docs/stdlib/net)** — lapisan rekaman TLS 1.3,
  QUIC, dan HTTP/3 semuanya menggunakan primitif di sini.

## Status runtime {#runtime-status}

| Primitif | Status | Catatan |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Parsial | Implementasi Verum murni; `Sha256.digest` cocok dengan vektor uji FIPS 180-4 pada interpreter. Eksekusi digest AOT native masih memiliki keterbatasan representasi larik-tetap dan memerlukan validasi terpisah per algoritma; lihat [`core.hash`](/id/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Verum Murni | Spons Keccak-f[1600] Verum murni yang mendukung SHA3-256/384/512 dan SHAKE128/256 (digunakan bersama ML-KEM, ML-DSA, dan SLH-DSA). |
| SHA-1 (lawas) | Interpreter | Verum murni; cocok dengan vektor jawaban yang diketahui (`abc` → `a9993e36…`) pada interpreter; eksekusi AOT native masih dibatasi oleh penurunan medan larik-bita tetap. |
| BLAKE3 | Interpreter | Verum murni; cocok dengan vektor jawaban yang diketahui (`abc` → `6437b3ac…`) pada interpreter; eksekusi AOT native masih dibatasi oleh penurunan medan larik-bita tetap. |
| HMAC-SHA-{256,384,512} | Parsial | Verum murni; `hmac_sha256` lulus vektor uji RFC 4231 pada interpreter; eksekusi AOT native memerlukan validasi terpisah. Lihat [HMAC](/id/docs/stdlib/mac#hmac). |
| HKDF-SHA-{256,384,512} | Parsial | Verum murni; `hkdf_sha256` berjalan ujung-ke-ujung pada interpreter; eksekusi AOT native memerlukan validasi terpisah. Lihat [HKDF](/id/docs/stdlib/security/kdf). |
| AES-128 (sandi blok) | Kedua tingkat | Implementasi referensi Verum murni terverifikasi terhadap vektor FIPS-197 C.1 pada Tingkat 0 maupun Tingkat 1 AOT (kunci `2b7e151628aed2a6abf7158809cf4f3c`, plaintext `3243f6a8885a308d313198a2e0370734`, ciphertext `3925841d02dc09fbdc118597196a0b32`). |
| AES-256 (sandi blok) | Kedua tingkat | Implementasi Verum murni terverifikasi terhadap vektor FIPS-197 C.3 pada Tingkat 0 maupun Tingkat 1 AOT (kunci `000102…1f`, plaintext `00112233445566778899aabbccddeeff`, ciphertext `8ea2b7ca516745bfeafc49904b496089`). |
| AES-GCM | Interpreter | Jalur IV 12-bita yang digunakan oleh TLS/QUIC lulus pada interpreter. AOT native mengalami fault di dalam `gcm_encrypt_common` saat membaca subkunci GHASH melalui referensi medan larik-bita terkemas. |
| ChaCha20 | Interpreter | Sandi RFC 8439 Verum murni terverifikasi pada interpreter; AOT native mengalami fault saat mengindeks blok `[Byte; 64]` terkemas yang dikembalikan. |
| Poly1305 | Interpreter | Limb 5 × 26-bit terverifikasi pada interpreter; AOT native mengalami fault saat membaca medan penyangga `[Byte; N]` terkemas di dalam `Poly1305.update`. |
| ChaCha20-Poly1305 AEAD | Interpreter | AEAD RFC 8439 Verum murni terverifikasi pada interpreter; AOT native berbagi keterbatasan penurunan larik terkemas ChaCha20 dan Poly1305 di atas. |
| X25519 | Interpreter | Penurunan kunci publik dan kesepakatan kunci mereproduksi vektor RFC 7748 dari sumber dan bytecode terserialisasi. Operasi skalar native mengimplementasikan tangga Montgomery; build native metode publik masih dapat menemui batas penurunan larik-tetap. |
| ML-KEM | Verum Murni | FIPS 203 ML-KEM-512 / 768 / 1024 diimplementasikan dalam Verum murni (`core/security/pq/ml_kem.vr`) di atas SHA-3 / SHAKE dengan aritmetika NTT dan dekapsulasi penolakan implisit. |
| ML-DSA | Verum Murni | FIPS 204 ML-DSA-44 / 65 / 87 diimplementasikan dalam Verum murni (`core/security/pq/ml_dsa.vr`) dengan penandatanganan berpagar (hedged signing) dan verifikasi. |
| SLH-DSA (SPHINCS+) | Verum Murni | FIPS 205 seluruh 12 set parameter (SHA-2 dan SHAKE, `s`/`f`) diimplementasikan dalam Verum murni (`core/security/pq/sphincs_plus.vr`) dengan treehash iteratif. |
| BLS12-381 | Verum Murni | Aritmetika Montgomery CIOS 32-bit-limb, menara `F_{p^2} -> F_{p^6} -> F_{p^12}`, dekompresi titik, pairing Ate optimal, multi-pairing, bilinearitas, hash-to-curve SSWU RFC 9380, tanda tangan IETF draft-05, agregasi, dan kombinasi Shamir ambang batas (`core/security/ecc/bls12_381.vr`); dieksekusi secara native pada Tingkat 1 AOT dan Tingkat 0 tanpa libc di luar ABI OS yang terdokumentasi. |
| Halo2 + KZG10 & STARK + FRI | Verum Murni | Mesin Plonkish + KZG10 Verum murni di atas BLS12-381 (`core/security/zk/halo2/engine.vr`) dan mesin STARK + FRI di atas medan Goldilocks/BabyBear/Mersenne31/kustom (`core/security/zk/stark/engine.vr`). |
| Ed25519 | Verum Murni | Tanda tangan RFC 8032 di `core/security/ecc/ed25519.vr` (digunakan bersama ECVRF). |
| P-256 (ECDSA + ECDHE) | Verum Murni | Aritmetika kurva FIPS 186-4 NIST P-256, ECDH, dan ECDSA di `core/security/ecc/p256.vr`. |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Verum Murni | Verifikasi (`core/security/sig/rsa.vr`) dan enkripsi OAEP (`core/security/encrypt/rsa_oaep.vr`) dalam Verum murni. |
| AES-GCM-SIV | Parsial | AEAD tahan penyalahgunaan nonce. |

## Kutipan {#citations}

Saat mengutip pustaka ini dalam makalah atau laporan audit, gunakan:

```
Verum Security Library, core.security/*.vr,
Verum Language Platform, 2026.
```

Implementasi selaras dengan:

- NIST FIPS 180-4 (Secure Hash Standard)
- NIST FIPS 197 (Advanced Encryption Standard)
- NIST FIPS 203 (Module-Lattice-Based Key-Encapsulation)
- NIST FIPS 204 (Module-Lattice-Based Digital Signature)
- NIST SP 800-38D (Galois/Counter Mode)
- IETF RFC 2104, 4231, 5869, 7748, 8439, 8446, 9001
