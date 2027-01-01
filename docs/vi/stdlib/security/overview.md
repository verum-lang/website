---
sidebar_position: 1
title: "security — tổng quan"
description: "Các nguyên thủy bảo mật của Verum — mật mã học, PKI, xác minh chuỗi cung ứng, thẻ phân loại thời gian chạy, vùng nhớ, cổng kiểm soát quyền, danh tính khối lượng công việc và bí mật."
status: partial
status_detail: "Trải dài từ Ring 1.5 (aead, cipher, ecc, kdf.hkdf, kdf.pbkdf2), Ring 5 (bảo mật miền), đến Ring 5.5 (máy khách tích hợp). Các bộ kiểm thử tuân thủ trên trình thông dịch đạt cho aead, cipher, ecc, kdf.{hkdf, pbkdf2}, pq.{ml_kem, ml_dsa, sphincs_plus}, zk.{halo2, stark.air}, các nguyên thủy xác thực (jwt, cose, otp, password_hash, token, hpke, merkle), transparency_log, các mô-đun con x509 (bao gồm ext/key_usage, name, ocsp, path_building, path_validation, sct, server_identity, spki, time, trust_store), tuf.{canonical, repository, role_verify}, sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}, webauthn.{attestation, authenticator_data, cose_key}, oidc, provenance, spiffe.{id, svid}, secrets.{core_protocol, aws, gcp, vault}, aws_credentials, permission, labels, regions, sig.rsa và encrypt.rsa_oaep, với độ bao phủ một phần đã đo đạc cho kdf.argon2 (các bộ kiểm thử nhanh), sigstore.rekor, util.zeroize và webauthn.types; x509 validity_test, zk.stark.verifier và mức tương đương AOT gốc cần xác thực riêng."
locale: "vi"
canonicalId: "stdlib/security/overview"
canonicalSha256: "70c27312c22b2e9e"
slug: "/vi/docs/stdlib/security/overview"
---

# `core.security` — tổng quan {#core-security-overview}

**Ring 1.5 (`byte-primitive`) / Ring 5 (`domain`) / Ring 5.5 (`integration-client`) — Thư viện bảo mật thuần Verum hợp nhất**

Cây mô-đun con `core.security` là tầng bảo mật hợp nhất của Verum.
Không có các ngăn xếp mật mã song song hay lớp đệm C FFI: TLS 1.3, QUIC,
SPIFFE, WebAuthn, Sigstore, TUF và token cấp ứng dụng đều xây dựng trên
cùng một bộ cài đặt thuần Verum.

Các nguyên thủy mức byte không phụ thuộc chính sách tin cậy nằm bên dưới
cây con này tại Ring 1.5 (`core.hash`, `core.mac`, `core.random`,
`core.subtle`), trong khi các thuật toán mật mã thuần túy bên trong
`core.security` (`cipher`, `aead`, `ecc`, `kdf.hkdf`, `kdf.pbkdf2`) cũng nằm
ở Ring 1.5 để `core.net` và `core.cog` có thể tiêu thụ chúng mà không tạo
phụ thuộc ngược lên trên. Các máy khách kết nối mạng (`spiffe.workload_api`,
`x509.{crl_client, ocsp_client, verifier}`, `sigstore`, `tuf`, `oidc`,
`transparency_log`, `secrets`) nằm ở Ring 5.5 bên trên `core.net`.

## Nguyên lý thiết kế {#design-principles}

### 1. Một tầng ngang duy nhất, không trùng lặp {#1-single-horizontal-layer-zero-duplication}

Các nguyên thủy mật mã chỉ tồn tại một lần và được chia sẻ xuyên suốt các giao
thức cũng như mã người dùng. Khi QUIC niêm phong một gói tin, nó gọi đúng
`core.security.aead.chacha20_poly1305` đang được dùng bởi TLS 1.3 và thao tác
mã hóa token ứng dụng.

### 2. Khóa và nonce kích thước cố định {#2-fixed-size-keys-and-nonces}

Các kiểu khóa và nonce là mảng byte kích thước cố định: `AesKey128` là
`[Byte; 16]`, `AesKey256` là `[Byte; 32]`, `ChaChaKey` là `[Byte; 32]`, và
các nonce AEAD là `[Byte; 12]`. Khóa hoặc nonce sai kích thước sẽ thất bại
ngay tại bước kiểm tra kiểu thay vì âm thầm cắt ngắn hay panic tại thời gian chạy.

### 3. Thời gian hằng ngay từ thiết kế {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Các nguyên thủy trong tầng này được cài đặt bằng Verum thuần túy và có cấu
trúc ở mức mã nguồn nhằm tránh rò rỉ định thời phụ thuộc bí mật:

- không có nhánh luồng điều khiển phụ thuộc bí mật;
- không có tra cứu bộ nhớ đánh chỉ mục theo bí mật (ngoại trừ đã lưu ý là tra
  cứu bảng S-box của AES — xem
  [`cipher`](/vi/docs/stdlib/security/cipher#side-channels));
- cận lặp cố định;
- so sánh an toàn trước định thời thông qua
  [`core.subtle.constant_time.constant_time_eq`](/vi/docs/stdlib/subtle).

Mọi thuật toán mật mã đều biên dịch trực tiếp qua VBC và hạ bậc LLVM gốc mà
không cần thư viện C ngoài hay lớp đệm tăng tốc phần cứng tách biệt. Việc
kiểm chứng sinh mã thời gian hằng tự động do trình biên dịch cưỡng chế hiện
chưa được bật; xem [`core.subtle`](/vi/docs/stdlib/subtle).

### 4. Tuân thủ chuẩn mực {#4-standards-aligned}

Các bản cài đặt tuân thủ những chuẩn mực đã công bố và các vector kiểm thử
đáp án chuẩn (trạng thái thực thi từng thuật toán trên trình thông dịch và
tầng AOT được tóm tắt tại [Trạng thái thời gian chạy](#runtime-status)):

- FIPS 180-4 (SHA-2), FIPS 202 (SHA-3 / SHAKE), FIPS 197 (AES), SP 800-38D (AES-GCM)
- FIPS 203 (ML-KEM), FIPS 204 (ML-DSA), FIPS 205 (SLH-DSA / SPHINCS+)
- RFC 2104 / 4231 (HMAC), RFC 5869 (HKDF), RFC 8018 (PBKDF2), RFC 9106 (Argon2id)
- RFC 7748 (X25519), RFC 8032 (Ed25519), FIPS 186-4 (P-256), RFC 8017 (RSA PKCS#1 v1.5 / PSS / OAEP)
- RFC 8439 (ChaCha20-Poly1305), RFC 9180 (HPKE), RFC 9381 (ECVRF)
- RFC 5280 (X.509), RFC 7515 / 7519 (JWS / JWT), RFC 9052 (COSE), RFC 4226 / 6238 (HOTP / TOTP)
- RFC 6962 / 9162 (Certificate / Transparency Logs), TUF, SLSA / in-toto / DSSE, Sigstore, WebAuthn / FIDO2, OIDC
- IETF draft-irtf-cfrg-bls-signature (BLS12-381), Halo2 + KZG10, STARK + FRI

## Bản đồ mô-đun {#module-map}

```text
# Các nguyên thủy byte Ring 1.5 bên dưới core.security:
#   core/hash/    — checksum / fast / crypto / legacy   (stdlib/hash)
#   core/mac/     — HMAC-SHA-{1,256,384,512}, Poly1305  (stdlib/mac)
#   core/random/  — CSPRNG an toàn so với PRNG tất định (stdlib/random)
#   core/subtle/  — so sánh thời gian hằng, xóa về 0   (stdlib/subtle)

core/security/
├── kdf/
│   ├── hkdf.vr             — HKDF-SHA-{256, 384, 512} (Ring 1.5)
│   ├── pbkdf2.vr           — PBKDF2-HMAC-SHA-{256, 384, 512} (Ring 1.5)
│   └── argon2.vr           — Argon2id + BLAKE2b (RFC 9106, Ring 5)
├── cipher/
│   ├── aes.vr              — Mã khối AES-128 / AES-256 (Ring 1.5)
│   └── chacha20.vr         — Mã dòng ChaCha20 (Ring 1.5)
├── aead/
│   ├── aes_gcm.vr          — AES-128-GCM / AES-256-GCM (Ring 1.5)
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 (Ring 1.5)
├── ecc/
│   ├── ed25519.vr          — Chữ ký Ed25519 (RFC 8032, Ring 1.5)
│   ├── p256.vr             — NIST P-256 ECDSA + ECDH (Ring 1.5)
│   ├── x25519.vr           — Curve25519 ECDH (RFC 7748, Ring 1.5)
│   ├── vrf.vr              — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381, Ring 1.5)
│   └── bls12_381.vr        — Ghép cặp BLS12-381, chữ ký tổng hợp & ngưỡng (Ring 1.5)
├── sig/
│   └── rsa.vr              — Xác minh RSASSA-PKCS1-v1_5 và RSA-PSS (Ring 5)
├── encrypt/
│   └── rsa_oaep.vr         — Mã hóa khóa công khai RSA-OAEP (Ring 5)
├── pq/
│   ├── ml_kem.vr           — ML-KEM-512/768/1024 (FIPS 203, Ring 5)
│   ├── ml_dsa.vr           — ML-DSA-44/65/87 (FIPS 204, Ring 5)
│   └── sphincs_plus.vr     — SLH-DSA / SPHINCS+ (FIPS 205, Ring 5)
├── zk/
│   ├── halo2/              — Halo2 + KZG10 trên BLS12-381 (circuit, srs, prover, verifier, engine)
│   └── stark/              — Chứng minh minh bạch STARK + FRI (air, prover, verifier, engine)
├── x509/                   — Chứng chỉ DER X.509, phần mở rộng, xác thực chuỗi/đường dẫn,
│                             kho tin cậy, SPKI, SCT, máy khách & trình xác minh CRL/OCSP (Ring 5 / 5.5)
├── jwt.vr                  — JSON Web Tokens (RFC 7519 / 7515)
├── cose.vr                 — CBOR Object Signing and Encryption (RFC 9052)
├── otp.vr                  — HOTP (RFC 4226) và TOTP (RFC 6238)
├── password_hash.vr        — Định dạng mô-đun PHC (PBKDF2-HMAC-SHA256 + Argon2id)
├── token.vr                — Token ngẫu nhiên mật mã (an toàn URL, hex, số)
├── hpke/                   — Hybrid Public Key Encryption (RFC 9180)
├── merkle.vr               — Cây Merkle nhị phân RFC 6962 và bằng chứng chứa
├── transparency_log.vr     — Nhật ký minh bạch chỉ nối thêm, điểm kiểm tra, bằng chứng nhất quán (Ring 5.5)
├── provenance.vr           — Phong bì DSSE, phát biểu in-toto, chứng thực SLSA Build L3
├── tuf/                    — The Update Framework (máy khách, kho lưu trữ, xác minh vai trò; Ring 5.5)
├── sigstore/               — Xác minh ký không khóa (Fulcio, Rekor, điểm kiểm tra; Ring 5.5)
├── webauthn/               — Nghi thức đăng ký & xác thực FIDO2 / WebAuthn
├── oidc.vr                 — Khám phá OpenID Connect, bộ đệm JWKS, xác minh token (Ring 5.5)
├── spiffe/
│   ├── id.vr               — Phân tích cú pháp URI SPIFFE (Ring 5)
│   ├── svid.vr             — Các kiểu X.509-SVID và JWT-SVID (Ring 5)
│   └── workload_api.vr     — Máy khách SPIRE Workload API (Ring 5.5)
├── secrets/
│   ├── core_protocol.vr    — Giao thức SecretStore (Ring 5.5)
│   ├── aws.vr              — Máy khách AWS Secrets Manager (Ring 5.5)
│   ├── gcp.vr              — Máy khách GCP Secret Manager (Ring 5.5)
│   └── vault.vr            — Máy khách HashiCorp Vault KV v2 (Ring 5.5)
├── aws_credentials.vr      — Vật liệu thông tin xác thực AWS IAM / STS dùng chung (Ring 5)
├── permission.vr           — Cổng kiểm soát bộ định tuyến quyền thời gian chạy (`PermissionScope`, `check_permission`)
├── labels.vr               — Thẻ phân loại thời gian chạy (`Label`, `Labeled<T>`, `flows_to`, `join`)
└── regions.vr              — Mô hình phép tính vùng Tofte-Talpin
```

Mô-đun gộp `core.security` tái xuất `Sha256`, `Sha1`, `Blake3`,
`blake3`, `blake3_keyed`, `blake3_derive_key`, `HmacSha256`,
`hmac_sha256`, `hkdf_extract_sha256`, `hkdf_expand_sha256`,
`hkdf_sha256`, `HkdfError`, `constant_time_eq`, và
`constant_time_compare`.

## Chọn mô-đun bảo mật {#choosing-a-security-module}

| Nhu cầu | Mô-đun | Ring | Trang chuyên biệt |
| --- | --- | --- | --- |
| Mã hóa có xác thực (AES-GCM, ChaCha20-Poly1305) | `core.security.aead` | Ring 1.5 | [AEAD](./aead) |
| Dẫn xuất khóa & băm mật khẩu (HKDF, PBKDF2, Argon2id) | `core.security.kdf`, `core.security.password_hash` | Ring 1.5 / 5 | [KDF](./kdf) |
| Chữ ký số & trao đổi khóa (Ed25519, P-256, X25519, BLS12-381, RSA) | `core.security.ecc`, `core.security.sig.rsa` | Ring 1.5 / 5 | [ECC](./ecc) |
| KEM và chữ ký hậu lượng tử (ML-KEM, ML-DSA, SLH-DSA) | `core.security.pq` | Ring 5 | [Hậu lượng tử](./pq) |
| Chứng minh không tiết lộ thông tin (Halo2/KZG10, STARK/FRI) | `core.security.zk` | Ring 5 | [Không tiết lộ thông tin](./zk) |
| Token, MFA, WebAuthn, HPKE, Merkle & chuỗi cung ứng (JWT, COSE, TOTP, TUF, Sigstore) | `core.security.{jwt, cose, otp, webauthn, hpke, tuf, sigstore, provenance}` | Ring 5 / 5.5 | [Nguyên thủy xác thực](./auth-primitives) |
| Danh tính khối lượng công việc (SPIFFE / SPIRE SVID) và kho bí mật đám mây | `core.security.spiffe`, `core.security.secrets` | Ring 5 / 5.5 | [SPIFFE](./spiffe) · [Bí mật](./secrets) |
| Cổng kiểm soát quyền thời gian chạy, thẻ IFC và vòng đời vùng nhớ | `core.security.{permission, labels, regions}` | Ring 5 | [Năng lực](./capabilities) · [Thẻ phân loại](./labels) · [Vùng nhớ](./regions) |

## Bắt đầu nhanh {#quick-start}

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

## Bản đồ tài liệu {#documentation-map}

### Các nguyên thủy mật mã {#cryptographic-primitives}

- [**`kdf`**](/vi/docs/stdlib/security/kdf) — HKDF, PBKDF2-HMAC, và Argon2id
- [**`cipher`**](/vi/docs/stdlib/security/cipher) — AES-128 / AES-256 và ChaCha20
- [**`aead`**](/vi/docs/stdlib/security/aead) — AES-GCM và ChaCha20-Poly1305
- [**`ecc`**](/vi/docs/stdlib/security/ecc) — Ed25519, NIST P-256, X25519, ECVRF, và BLS12-381
- [**`pq`**](/vi/docs/stdlib/security/pq) — ML-KEM, ML-DSA, và SLH-DSA (SPHINCS+)
- [**`zk`**](/vi/docs/stdlib/security/zk) — Halo2 + KZG10 và STARK + FRI

### Xác thực, token và các nguyên thủy bậc cao {#authentication-tokens-and-higher-level-primitives}

- [**`auth-primitives`**](/vi/docs/stdlib/security/auth-primitives) — JWT, COSE, HOTP/TOTP, `token`, PHC `password_hash` (PBKDF2 + Argon2id), HPKE, và bằng chứng Merkle

### Bên dưới mô-đun này — nguyên thủy byte {#below-this-module-byte-primitives}

- [**`core.hash`**](/vi/docs/stdlib/hash) — các hàm băm nhóm theo bảo đảm: checksum / fast / crypto / legacy
- [**`core.mac`**](/vi/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} và Poly1305
- [**`core.random`**](/vi/docs/stdlib/random) — CSPRNG an toàn so với PRNG tất định
- [**`core.subtle`**](/vi/docs/stdlib/subtle) — so sánh thời gian hằng và xóa sạch bộ nhớ về 0 (volatile)

### Danh tính, bí mật và chính sách {#identity-secrets-and-policy}

- [**`spiffe`**](/vi/docs/stdlib/security/spiffe) — danh tính khối lượng công việc (SPIFFE / SPIRE)
- [**`secrets`**](/vi/docs/stdlib/security/secrets) — các phần phụ trợ bí mật AWS, GCP và Vault
- [**`capabilities`**](/vi/docs/stdlib/security/capabilities) — `core.security.permission`, năng lực mức giá trị, và ranh giới chú thích trình biên dịch
- [**`labels`**](/vi/docs/stdlib/security/labels) — thẻ phân loại thời gian chạy và phép so sánh luồng
- [**`regions`**](/vi/docs/stdlib/security/regions) — mô hình phép tính vùng Tofte-Talpin

## Phạm vi bao phủ bộ mã TLS 1.3 / QUIC {#tls-1-3-quic-cipher-suite-coverage}

Mọi bộ mã TLS 1.3 được QUIC thương lượng đều lắp ghép trực tiếp từ các nguyên
thủy ở Ring 1.5:

| Bộ mã (Cipher-suite) | Băm | KDF | AEAD | Trao đổi khóa |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/vi/docs/stdlib/hash) | [`hkdf_sha256`](/vi/docs/stdlib/security/kdf) | [`aes_gcm` (128)](/vi/docs/stdlib/security/aead) | [`x25519`](/vi/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/vi/docs/stdlib/hash) | [`hkdf_sha384`](/vi/docs/stdlib/security/kdf) | [`aes_gcm` (256)](/vi/docs/stdlib/security/aead) | [`x25519`](/vi/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/vi/docs/stdlib/hash) | [`hkdf_sha256`](/vi/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/vi/docs/stdlib/security/aead) | [`x25519`](/vi/docs/stdlib/security/ecc) |

*(NIST P-256 ECDHE cũng được thương lượng qua `NamedGroup.Secp256r1`; lược đồ lai hậu lượng tử `X25519MLKEM768` có thể được lắp ghép thủ công bằng Ring 5 [`ml_kem`](/vi/docs/stdlib/security/pq) + `x25519` + `hkdf_sha256`, và hiện chưa được nối vào quá trình thương lượng của `core.net.tls13`.)*

## Mô hình đe dọa và ranh giới {#threat-model-and-boundaries}

- **Xâm phạm điểm cuối.** Mật mã học nội tiến trình không thể phòng vệ trước
  một máy chủ bị xâm phạm hay kết xuất bộ nhớ tiến trình. Hãy lưu trữ khóa gốc
  trong các phần phụ trợ KMS/HSM bên ngoài qua [`secrets`](/vi/docs/stdlib/security/secrets).
- **Kênh kề vật lý.** Các tấn công phân tích công suất, bức xạ điện từ (EM) và
  chèn lỗi nằm ngoài phạm vi phần mềm.
- **Khóa và nonce dùng một lần.** Không bao giờ dùng lại một khóa Poly1305 hay
  một cặp `(key, nonce)` AEAD.
- **Nguồn entropy.** Tính ngẫu nhiên mật mã phải đến từ
  [`core.random.secure`](/vi/docs/stdlib/random), tuyệt đối không dùng
  `core.random.deterministic`.

## Trạng thái thời gian chạy {#runtime-status}

| Nguyên thủy | Trạng thái | Ghi chú |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Một phần | Thuần Verum; `Sha256.digest` khớp các vector FIPS 180-4 dưới trình thông dịch. Thực thi AOT gốc có giới hạn biểu diễn mảng cố định và cần xác thực riêng theo từng thuật toán; xem [`core.hash`](/vi/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Thuần Verum | Hàm xốp Keccak-f[1600] thuần Verum hỗ trợ `Sha3_256`, `Sha3_512`, `Shake128`, và `Shake256` (dùng chung với ML-KEM, ML-DSA và SLH-DSA). |
| SHA-1 (kế thừa) | Trình thông dịch | Thuần Verum (`core.hash.legacy.sha1`); chỉ dùng để tương tác với giao thức cũ. |
| BLAKE3 | Trình thông dịch | Thuần Verum (`core.hash.crypto.blake3`); hỗ trợ các chế độ không khóa, có khóa, KDF và XOF. |
| HMAC-SHA-{1, 256, 384, 512} | Một phần | Thuần Verum; `hmac_sha256` đạt các vector RFC 4231 dưới trình thông dịch; AOT gốc cần xác thực riêng. Xem [HMAC](/vi/docs/stdlib/mac#hmac). |
| HKDF, PBKDF2, Argon2id | Một phần / Thuần Verum | Thuần Verum trên `hkdf.vr`, `pbkdf2.vr`, và `argon2.vr` (RFC 9106 Argon2id + BLAKE2b); xem [`kdf`](/vi/docs/stdlib/security/kdf). |
| AES-128 / AES-256 (mã khối) | Cả hai tầng | Bản tham chiếu thuần Verum được xác minh theo các vector FIPS 197 C.1 / C.3 trên trình thông dịch và AOT. |
| AES-GCM | Trình thông dịch | Đường dẫn nonce 12 byte được xác minh dưới trình thông dịch; AOT gốc hiện chạm giới hạn hạ bậc trường mảng byte đóng gói. |
| ChaCha20 / Poly1305 / ChaCha20-Poly1305 | Trình thông dịch | Các cài đặt RFC 8439 thuần Verum được xác minh dưới trình thông dịch; AOT gốc dùng chung giới hạn hạ bậc mảng đóng gói. |
| Ed25519 / P-256 / ECVRF / X25519 | Thuần Verum + intrinsic X25519 | Ed25519, P-256 và ECVRF là thuần Verum trong `core/security/ecc/`; X25519 ủy quyền phép nhân vô hướng cho `@intrinsic("verum.x25519.scalar_mult")` và tái tạo lại các vector RFC 7748 trên trình thông dịch. |
| BLS12-381 | Thuần Verum | Số học Montgomery CIOS thuần Verum, tháp `F_{p^2} → F_{p^6} → F_{p^12}`, ghép cặp optimal Ate, băm lên đường cong RFC 9380 SSWU, tổng hợp và kết hợp ngưỡng Shamir (`core/security/ecc/bls12_381.vr`). |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Một phần | Phần xác minh (`core/security/sig/rsa.vr`) có mức bao phủ hai tầng một phần; mã hóa OAEP nằm trong `core/security/encrypt/rsa_oaep.vr`. |
| ML-KEM / ML-DSA / SLH-DSA | Thuần Verum | Các cài đặt thuần Verum theo FIPS 203, FIPS 204 và FIPS 205 dưới `core/security/pq/`. |
| Halo2 + KZG10 & STARK + FRI | Thuần Verum | Các bộ máy thuần Verum dưới `core/security/zk/halo2/` và `core/security/zk/stark/`. |
| X.509 / TUF / Sigstore / Transparency Log / WebAuthn / OIDC / Provenance | Một phần | Các mô-đun thuần Verum dưới `core/security/`; các bộ kiểm thử tuân thủ trên trình thông dịch đạt cho các mô-đun con `x509` (bao gồm `ext/key_usage`, `name`, `ocsp`, `path_building`, `path_validation`, `sct`, `server_identity`, `spki`, `time`, `trust_store`), `tuf.{canonical, repository, role_verify}`, `sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}`, `transparency_log`, `webauthn.{attestation, authenticator_data, cose_key}`, `oidc` và `provenance`, trong khi `sigstore/rekor`, `webauthn/types` và `x509/validity_test` vẫn chưa được xác minh. |
| Labels / JWT / Nguyên thủy xác thực | Một phần | Các bộ kiểm thử tuân thủ trên trình thông dịch đạt cho `labels`, `jwt`, `cose`, `otp`, `password_hash`, `token`, `hpke`, `merkle`, `permission` và `regions`; mức tương đương AOT gốc cần được xác thực riêng. |

## Xem thêm {#see-also}

- [Hướng dẫn bảo mật](/vi/docs/guides/security) — thực hành bảo mật ứng dụng
- [An toàn bộ nhớ CBGR](/vi/docs/language/cbgr) — mô hình tham chiếu ba tầng
- [Hợp đồng và kiểm chứng](/vi/docs/verification/contracts) — các chú thích hợp đồng hình thức
- [`core.net`](/vi/docs/stdlib/net) — các bên tiêu thụ TLS 1.3, QUIC và HTTP/3
