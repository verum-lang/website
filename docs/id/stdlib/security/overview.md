---
sidebar_position: 1
title: "security — ikhtisar"
description: "Primitif keamanan Verum — kriptografi, PKI, verifikasi rantai pasok, tag klasifikasi waktu eksekusi, wilayah, gerbang izin, identitas beban kerja, dan rahasia."
status: partial
status_detail: "Mencakup Ring 1.5 (aead, cipher, ecc, kdf.hkdf, kdf.pbkdf2), Ring 5 (keamanan domain), dan Ring 5.5 (klien integrasi). Rangkaian kesesuaian interpreter lulus pada aead, cipher, ecc, kdf.{hkdf, pbkdf2}, pq.{ml_kem, ml_dsa, sphincs_plus}, zk.{halo2, stark.air}, primitif autentikasi (jwt, cose, otp, password_hash, token, hpke, merkle), transparency_log, submodul x509 (termasuk ext/key_usage, name, ocsp, path_building, path_validation, sct, server_identity, spki, time, trust_store), tuf.{canonical, repository, role_verify}, sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}, webauthn.{attestation, authenticator_data, cose_key}, oidc, provenance, spiffe.{id, svid}, secrets.{core_protocol, aws, gcp, vault}, aws_credentials, permission, labels, regions, sig.rsa, dan encrypt.rsa_oaep, dengan cakupan parsial terukur pada kdf.argon2 (rangkaian cepat), sigstore.rekor, util.zeroize, dan webauthn.types; x509 validity_test, zk.stark.verifier, dan kesetaraan AOT native memerlukan validasi terpisah."
locale: "id"
canonicalId: "stdlib/security/overview"
canonicalSha256: "70c27312c22b2e9e"
slug: "/id/docs/stdlib/security/overview"
---

# `core.security` — ikhtisar {#core-security-overview}

**Ring 1.5 (`byte-primitive`) / Ring 5 (`domain`) / Ring 5.5 (`integration-client`) — Pustaka keamanan pure-Verum terkonsolidasi**

Subpohon `core.security` adalah lapisan keamanan terkonsolidasi milik Verum.
Tidak ada tumpukan kripto paralel atau shim C FFI: TLS 1.3, QUIC, SPIFFE,
WebAuthn, Sigstore, TUF, dan token tingkat aplikasi semuanya dibangun di
atas implementasi pure-Verum yang sama.

Primitif tingkat-byte tanpa ketergantungan kebijakan kepercayaan berada di
bawah subpohon ini pada Ring 1.5 (`core.hash`, `core.mac`, `core.random`,
`core.subtle`), sedangkan algoritma kriptografis murni di dalam
`core.security` (`cipher`, `aead`, `ecc`, `kdf.hkdf`, `kdf.pbkdf2`) juga
berada di Ring 1.5 sehingga `core.net` dan `core.cog` dapat mengonsumsinya
tanpa ketergantungan ke atas. Klien berjaringan (`spiffe.workload_api`,
`x509.{crl_client, ocsp_client, verifier}`, `sigstore`, `tuf`, `oidc`,
`transparency_log`, `secrets`) berada di Ring 5.5 di atas `core.net`.

## Prinsip desain {#design-principles}

### 1. Satu lapisan horizontal tunggal, tanpa duplikasi {#1-single-horizontal-layer-zero-duplication}

Primitif kripto hanya hidup satu kali dan dibagi di seluruh protokol serta
kode pengguna. Ketika QUIC menyegel sebuah paket, ia memanggil
`core.security.aead.chacha20_poly1305` yang sama dengan yang digunakan oleh
TLS 1.3 dan enkripsi token aplikasi.

### 2. Kunci dan nonce berukuran tetap {#2-fixed-size-keys-and-nonces}

Tipe kunci dan nonce adalah larik byte berukuran tetap: `AesKey128` adalah
`[Byte; 16]`, `AesKey256` adalah `[Byte; 32]`, `ChaChaKey` adalah
`[Byte; 32]`, dan nonce AEAD adalah `[Byte; 12]`. Kunci atau nonce yang
salah ukuran gagal pada pemeriksaan tipe alih-alih dipotong diam-diam atau
mengalami panik saat runtime.

### 3. Waktu-konstan secara konstruksi {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Primitif pada lapisan ini diimplementasikan dalam pure-Verum dan disusun pada
tingkat sumber untuk menghindari kebocoran pewaktuan yang bergantung pada
rahasia:

- tidak ada percabangan alur kendali yang bergantung pada rahasia;
- tidak ada pencarian memori yang diindeks rahasia (dengan pengecualian tabel
  pencarian S-box AES — lihat
  [`cipher`](/id/docs/stdlib/security/cipher#side-channels));
- batas iterasi tetap;
- perbandingan aman-pewaktu melalui
  [`core.subtle.constant_time.constant_time_eq`](/id/docs/stdlib/subtle).

Semua algoritma kriptografis dikompilasi langsung melalui penurunan VBC dan
LLVM native tanpa pustaka C eksternal atau shim akselerasi perangkat keras
terpisah. Verifikasi pembangkitan kode waktu-konstan otomatis yang ditegakkan
kompilator belum diaktifkan; lihat [`core.subtle`](/id/docs/stdlib/subtle).

### 4. Selaras dengan standar {#4-standards-aligned}

Implementasi mengikuti standar terpublikasi dan vektor uji *known-answer*
(status eksekusi per algoritma di seluruh tingkat interpreter dan AOT
dirangkum dalam [Status runtime](#runtime-status)):

- FIPS 180-4 (SHA-2), FIPS 202 (SHA-3 / SHAKE), FIPS 197 (AES), SP 800-38D (AES-GCM)
- FIPS 203 (ML-KEM), FIPS 204 (ML-DSA), FIPS 205 (SLH-DSA / SPHINCS+)
- RFC 2104 / 4231 (HMAC), RFC 5869 (HKDF), RFC 8018 (PBKDF2), RFC 9106 (Argon2id)
- RFC 7748 (X25519), RFC 8032 (Ed25519), FIPS 186-4 (P-256), RFC 8017 (RSA PKCS#1 v1.5 / PSS / OAEP)
- RFC 8439 (ChaCha20-Poly1305), RFC 9180 (HPKE), RFC 9381 (ECVRF)
- RFC 5280 (X.509), RFC 7515 / 7519 (JWS / JWT), RFC 9052 (COSE), RFC 4226 / 6238 (HOTP / TOTP)
- RFC 6962 / 9162 (Log Sertifikat / Transparansi), TUF, SLSA / in-toto / DSSE, Sigstore, WebAuthn / FIDO2, OIDC
- IETF draft-irtf-cfrg-bls-signature (BLS12-381), Halo2 + KZG10, STARK + FRI

## Peta modul {#module-map}

```text
# Primitif byte Ring 1.5 di bawah core.security:
#   core/hash/    — checksum / fast / crypto / legacy   (stdlib/hash)
#   core/mac/     — HMAC-SHA-{1,256,384,512}, Poly1305  (stdlib/mac)
#   core/random/  — CSPRNG aman vs PRNG deterministik   (stdlib/random)
#   core/subtle/  — perbandingan waktu-konstan, nolisasi (stdlib/subtle)

core/security/
├── kdf/
│   ├── hkdf.vr             — HKDF-SHA-{256, 384, 512} (Ring 1.5)
│   ├── pbkdf2.vr           — PBKDF2-HMAC-SHA-{256, 384, 512} (Ring 1.5)
│   └── argon2.vr           — Argon2id + BLAKE2b (RFC 9106, Ring 5)
├── cipher/
│   ├── aes.vr              — Sandi blok AES-128 / AES-256 (Ring 1.5)
│   └── chacha20.vr         — Sandi aliran ChaCha20 (Ring 1.5)
├── aead/
│   ├── aes_gcm.vr          — AES-128-GCM / AES-256-GCM (Ring 1.5)
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 (Ring 1.5)
├── ecc/
│   ├── ed25519.vr          — Tanda tangan Ed25519 (RFC 8032, Ring 1.5)
│   ├── p256.vr             — ECDSA + ECDH NIST P-256 (Ring 1.5)
│   ├── x25519.vr           — ECDH Curve25519 (RFC 7748, Ring 1.5)
│   ├── vrf.vr              — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381, Ring 1.5)
│   └── bls12_381.vr        — Pairing BLS12-381, tanda tangan agregat & ambang (Ring 1.5)
├── sig/
│   └── rsa.vr              — Verifikasi RSASSA-PKCS1-v1_5 dan RSA-PSS (Ring 5)
├── encrypt/
│   └── rsa_oaep.vr         — Enkripsi kunci publik RSA-OAEP (Ring 5)
├── pq/
│   ├── ml_kem.vr           — ML-KEM-512/768/1024 (FIPS 203, Ring 5)
│   ├── ml_dsa.vr           — ML-DSA-44/65/87 (FIPS 204, Ring 5)
│   └── sphincs_plus.vr     — SLH-DSA / SPHINCS+ (FIPS 205, Ring 5)
├── zk/
│   ├── halo2/              — Halo2 + KZG10 atas BLS12-381 (circuit, srs, prover, verifier, engine)
│   └── stark/              — Bukti transparan STARK + FRI (air, prover, verifier, engine)
├── x509/                   — Sertifikat DER X.509, ekstensi, validasi rantai/path,
│                             penyimpanan kepercayaan, SPKI, SCT, klien & pemverifikasi CRL/OCSP (Ring 5 / 5.5)
├── jwt.vr                  — JSON Web Tokens (RFC 7519 / 7515)
├── cose.vr                 — CBOR Object Signing and Encryption (RFC 9052)
├── otp.vr                  — HOTP (RFC 4226) dan TOTP (RFC 6238)
├── password_hash.vr        — Format modular PHC (PBKDF2-HMAC-SHA256 + Argon2id)
├── token.vr                — Token acak kriptografis (URL-safe, hex, numerik)
├── hpke/                   — Hybrid Public Key Encryption (RFC 9180)
├── merkle.vr               — Pohon Merkle biner RFC 6962 dan bukti inklusi
├── transparency_log.vr     — Log transparansi append-only, checkpoint, bukti konsistensi (Ring 5.5)
├── provenance.vr           — Amplop DSSE, pernyataan in-toto, atestasi SLSA Build L3
├── tuf/                    — The Update Framework (klien, repositori, verifikasi peran; Ring 5.5)
├── sigstore/               — Verifikasi penandatanganan tanpa-kunci (Fulcio, Rekor, checkpoint; Ring 5.5)
├── webauthn/               — Upacara pendaftaran & autentikasi FIDO2 / WebAuthn
├── oidc.vr                 — Penemuan OpenID Connect, tembolok JWKS, verifikasi token (Ring 5.5)
├── spiffe/
│   ├── id.vr               — Penguraian URI SPIFFE (Ring 5)
│   ├── svid.vr             — Tipe X.509-SVID dan JWT-SVID (Ring 5)
│   └── workload_api.vr     — Klien SPIRE Workload API (Ring 5.5)
├── secrets/
│   ├── core_protocol.vr    — Protokol SecretStore (Ring 5.5)
│   ├── aws.vr              — Klien AWS Secrets Manager (Ring 5.5)
│   ├── gcp.vr              — Klien GCP Secret Manager (Ring 5.5)
│   └── vault.vr            — Klien HashiCorp Vault KV v2 (Ring 5.5)
├── aws_credentials.vr      — Materi kredensial AWS IAM / STS bersama (Ring 5)
├── permission.vr           — Gerbang perute izin runtime (`PermissionScope`, `check_permission`)
├── labels.vr               — Tag klasifikasi runtime (`Label`, `Labeled<T>`, `flows_to`, `join`)
└── regions.vr              — Model kalkulus wilayah Tofte-Talpin
```

Payung `core.security` mengekspor ulang `Sha256`, `Sha1`, `Blake3`, `blake3`,
`blake3_keyed`, `blake3_derive_key`, `HmacSha256`, `hmac_sha256`,
`hkdf_extract_sha256`, `hkdf_expand_sha256`, `hkdf_sha256`, `HkdfError`,
`constant_time_eq`, dan `constant_time_compare`.

## Memilih modul keamanan {#choosing-a-security-module}

| Kebutuhan | Modul | Ring | Halaman khusus |
| --- | --- | --- | --- |
| Enkripsi terautentikasi (AES-GCM, ChaCha20-Poly1305) | `core.security.aead` | Ring 1.5 | [AEAD](./aead) |
| Derivasi kunci & hashing kata sandi (HKDF, PBKDF2, Argon2id) | `core.security.kdf`, `core.security.password_hash` | Ring 1.5 / 5 | [KDF](./kdf) |
| Tanda tangan digital & pertukaran kunci (Ed25519, P-256, X25519, BLS12-381, RSA) | `core.security.ecc`, `core.security.sig.rsa` | Ring 1.5 / 5 | [ECC](./ecc) |
| KEM dan tanda tangan pasca-kuantum (ML-KEM, ML-DSA, SLH-DSA) | `core.security.pq` | Ring 5 | [Pasca-kuantum](./pq) |
| Bukti zero-knowledge (Halo2/KZG10, STARK/FRI) | `core.security.zk` | Ring 5 | [Zero-knowledge](./zk) |
| Token, MFA, WebAuthn, HPKE, Merkle & rantai pasok (JWT, COSE, TOTP, TUF, Sigstore) | `core.security.{jwt, cose, otp, webauthn, hpke, tuf, sigstore, provenance}` | Ring 5 / 5.5 | [Primitif autentikasi](./auth-primitives) |
| Identitas beban kerja (SPIFFE / SPIRE SVID) dan penyimpanan rahasia cloud | `core.security.spiffe`, `core.security.secrets` | Ring 5 / 5.5 | [SPIFFE](./spiffe) · [Rahasia](./secrets) |
| Gerbang izin runtime, label IFC, dan masa hidup wilayah | `core.security.{permission, labels, regions}` | Ring 5 | [Kapabilitas](./capabilities) · [Label](./labels) · [Wilayah](./regions) |

## Mulai cepat {#quick-start}

```verum
mount core.collections.list.{List};
mount core.security.{Sha256, hmac_sha256, hkdf_sha256, constant_time_eq};

fn main() {
    let payload: [Byte; 5] = [0x68_u8, 0x65_u8, 0x6C_u8, 0x6C_u8, 0x6F_u8];
    let digest = Sha256.digest(&payload[..]);

    let key: [Byte; 4] = [0x01_u8, 0x02_u8, 0x03_u8, 0x04_u8];
    let tag_a = hmac_sha256(&key[..], &digest[..]);
    let tag_b = hmac_sha256(&key[..], &digest[..]);
    assert(constant_time_eq(&tag_a[..], &tag_b[..]));

    let mut derived: List<Byte> = List.new();
    let salt: [Byte; 0] = [];
    let info: [Byte; 4] = [0x76_u8, 0x31_u8, 0x2D_u8, 0x6B_u8];
    hkdf_sha256(&salt[..], &key[..], &info[..], 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);
    print(f"security quick start ok: {derived.len()}B\n");
}
```

## Peta dokumentasi {#documentation-map}

### Primitif kriptografis {#cryptographic-primitives}

- [**`kdf`**](/id/docs/stdlib/security/kdf) — HKDF, PBKDF2-HMAC, dan Argon2id
- [**`cipher`**](/id/docs/stdlib/security/cipher) — AES-128 / AES-256 dan ChaCha20
- [**`aead`**](/id/docs/stdlib/security/aead) — AES-GCM dan ChaCha20-Poly1305
- [**`ecc`**](/id/docs/stdlib/security/ecc) — Ed25519, NIST P-256, X25519, ECVRF, dan BLS12-381
- [**`pq`**](/id/docs/stdlib/security/pq) — ML-KEM, ML-DSA, dan SLH-DSA (SPHINCS+)
- [**`zk`**](/id/docs/stdlib/security/zk) — Halo2 + KZG10 dan STARK + FRI

### Autentikasi, token, dan primitif tingkat tinggi {#authentication-tokens-and-higher-level-primitives}

- [**`auth-primitives`**](/id/docs/stdlib/security/auth-primitives) — JWT, COSE, HOTP/TOTP, `token`, `password_hash` PHC (PBKDF2 + Argon2id), HPKE, dan bukti Merkle

### Di bawah modul ini — primitif byte {#below-this-module-byte-primitives}

- [**`core.hash`**](/id/docs/stdlib/hash) — digest dikelompokkan menurut jaminan: checksum / fast / crypto / legacy
- [**`core.mac`**](/id/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} dan Poly1305
- [**`core.random`**](/id/docs/stdlib/random) — CSPRNG aman vs PRNG deterministik
- [**`core.subtle`**](/id/docs/stdlib/subtle) — perbandingan waktu-konstan dan nolisasi volatile

### Identitas, rahasia, dan kebijakan {#identity-secrets-and-policy}

- [**`spiffe`**](/id/docs/stdlib/security/spiffe) — identitas beban kerja (SPIFFE / SPIRE)
- [**`secrets`**](/id/docs/stdlib/security/secrets) — backend rahasia AWS, GCP, dan Vault
- [**`capabilities`**](/id/docs/stdlib/security/capabilities) — `core.security.permission`, kapabilitas tingkat nilai, dan batas anotasi kompilator
- [**`labels`**](/id/docs/stdlib/security/labels) — tag klasifikasi runtime dan perbandingan aliran
- [**`regions`**](/id/docs/stdlib/security/regions) — model kalkulus wilayah Tofte-Talpin

## Cakupan cipher-suite TLS 1.3 / QUIC {#tls-1-3-quic-cipher-suite-coverage}

Setiap cipher-suite TLS 1.3 yang dinegosiasikan oleh QUIC dikomposisikan
langsung dari primitif Ring 1.5:

| Cipher-suite | Hash | KDF | AEAD | Pertukaran kunci |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/id/docs/stdlib/hash) | [`hkdf_sha256`](/id/docs/stdlib/security/kdf) | [`aes_gcm` (128)](/id/docs/stdlib/security/aead) | [`x25519`](/id/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/id/docs/stdlib/hash) | [`hkdf_sha384`](/id/docs/stdlib/security/kdf) | [`aes_gcm` (256)](/id/docs/stdlib/security/aead) | [`x25519`](/id/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/id/docs/stdlib/hash) | [`hkdf_sha256`](/id/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/id/docs/stdlib/security/aead) | [`x25519`](/id/docs/stdlib/security/ecc) |

*(NIST P-256 ECDHE juga dinegosiasikan melalui `NamedGroup.Secp256r1`; hibrida pasca-kuantum `X25519MLKEM768` dapat dikomposisikan secara manual menggunakan [`ml_kem`](/id/docs/stdlib/security/pq) Ring 5 + `x25519` + `hkdf_sha256`, dan belum terhubung ke dalam negosiasi `core.net.tls13`.)*

## Model ancaman dan batas {#threat-model-and-boundaries}

- **Kompromi titik ujung.** Kriptografi dalam-proses tidak dapat bertahan
  terhadap host yang terkompromi atau pembuangan memori proses. Simpan kunci
  akar di backend KMS/HSM eksternal melalui [`secrets`](/id/docs/stdlib/security/secrets).
- **Saluran samping fisik.** Serangan daya, EM, dan injeksi kesalahan berada
  di luar cakupan perangkat lunak.
- **Kunci dan nonce sekali-pakai.** Jangan pernah menggunakan ulang kunci
  Poly1305 atau pasangan AEAD `(key, nonce)`.
- **Sumber entropi.** Keacakan kriptografis harus berasal dari
  [`core.random.secure`](/id/docs/stdlib/random), bukan
  `core.random.deterministic`.

## Status runtime {#runtime-status}

| Primitif | Status | Catatan |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Parsial | Pure-Verum; `Sha256.digest` cocok dengan vektor FIPS 180-4 di bawah interpreter. Eksekusi AOT native memiliki batas representasi larik-tetap dan memerlukan validasi terpisah per algoritma; lihat [`core.hash`](/id/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Pure-Verum | Sponge Keccak-f[1600] pure-Verum yang mendukung `Sha3_256`, `Sha3_512`, `Shake128`, dan `Shake256` (dibagi bersama ML-KEM, ML-DSA, dan SLH-DSA). |
| SHA-1 (warisan) | Interpreter | Pure-Verum (`core.hash.legacy.sha1`); hanya untuk interop protokol warisan. |
| BLAKE3 | Interpreter | Pure-Verum (`core.hash.crypto.blake3`); mode tanpa kunci, berkunci, KDF, dan XOF. |
| HMAC-SHA-{1, 256, 384, 512} | Parsial | Pure-Verum; `hmac_sha256` lulus vektor RFC 4231 di bawah interpreter; AOT native memerlukan validasi terpisah. Lihat [HMAC](/id/docs/stdlib/mac#hmac). |
| HKDF, PBKDF2, Argon2id | Parsial / Pure-Verum | Pure-Verum di `hkdf.vr`, `pbkdf2.vr`, dan `argon2.vr` (RFC 9106 Argon2id + BLAKE2b); lihat [`kdf`](/id/docs/stdlib/security/kdf). |
| AES-128 / AES-256 (sandi blok) | Kedua tingkat | Referensi pure-Verum terverifikasi terhadap vektor FIPS 197 C.1 / C.3 pada interpreter dan AOT. |
| AES-GCM | Interpreter | Jalur nonce 12-byte terverifikasi di bawah interpreter; AOT native saat ini terbentur batas penurunan field larik-byte terkemas. |
| ChaCha20 / Poly1305 / ChaCha20-Poly1305 | Interpreter | Implementasi RFC 8439 pure-Verum terverifikasi di bawah interpreter; AOT native berbagi batas penurunan larik-terkemas. |
| Ed25519 / P-256 / ECVRF / X25519 | Pure-Verum + intrinsik X25519 | Ed25519, P-256, dan ECVRF merupakan pure-Verum di `core/security/ecc/`; X25519 mendelegasikan perkalian skalar ke `@intrinsic("verum.x25519.scalar_mult")` dan mereproduksi vektor RFC 7748 di interpreter. |
| BLS12-381 | Pure-Verum | Aritmetika Montgomery CIOS pure-Verum, menara `F_{p^2} → F_{p^6} → F_{p^12}`, pairing Ate optimal, hash-to-curve SSWU RFC 9380, agregasi, dan penggabungan ambang Shamir (`core/security/ecc/bls12_381.vr`). |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Parsial | Verifikasi (`core/security/sig/rsa.vr`) memiliki cakupan dual-tier parsial; enkripsi OAEP berada di `core/security/encrypt/rsa_oaep.vr`. |
| ML-KEM / ML-DSA / SLH-DSA | Pure-Verum | Implementasi pure-Verum FIPS 203, FIPS 204, dan FIPS 205 di bawah `core/security/pq/`. |
| Halo2 + KZG10 & STARK + FRI | Pure-Verum | Mesin pure-Verum di bawah `core/security/zk/halo2/` dan `core/security/zk/stark/`. |
| X.509 / TUF / Sigstore / Transparency Log / WebAuthn / OIDC / Provenance | Parsial | Modul pure-Verum di bawah `core/security/`; rangkaian kesesuaian interpreter lulus untuk submodul `x509` (termasuk `ext/key_usage`, `name`, `ocsp`, `path_building`, `path_validation`, `sct`, `server_identity`, `spki`, `time`, `trust_store`), `tuf.{canonical, repository, role_verify}`, `sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}`, `transparency_log`, `webauthn.{attestation, authenticator_data, cose_key}`, `oidc`, dan `provenance`, sementara `sigstore/rekor`, `webauthn/types`, dan `x509/validity_test` tetap belum terverifikasi. |
| Labels / JWT / Primitif autentikasi | Parsial | Rangkaian kesesuaian interpreter lulus untuk `labels`, `jwt`, `cose`, `otp`, `password_hash`, `token`, `hpke`, `merkle`, `permission`, dan `regions`; kesetaraan AOT native memerlukan validasi terpisah. |

## Lihat juga {#see-also}

- [Panduan keamanan](/id/docs/guides/security) — praktik keamanan aplikasi
- [Keamanan memori CBGR](/id/docs/language/cbgr) — model referensi tiga-tingkat
- [Kontrak dan verifikasi](/id/docs/verification/contracts) — anotasi kontrak formal
- [`core.net`](/id/docs/stdlib/net) — pengguna TLS 1.3, QUIC, dan HTTP/3
