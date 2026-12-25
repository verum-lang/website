---
sidebar_position: 1
title: "security — tổng quan"
description: "Các phần tử nguyên thủy bảo mật của Verum — mật mã học, thẻ phân loại thời gian chạy, vùng, quyền năng, danh tính, bí mật. Thư viện chuẩn công nghiệp thống nhất."
locale: "vi"
canonicalId: "stdlib/security/overview"
canonicalSha256: "c90a33ee16833964"
slug: "/vi/docs/stdlib/security/overview"
---

# `core.security` — tổng quan {#core-security-overview}

Cây mô-đun con `core.security` là tầng bảo mật hợp nhất của Verum.
Nó bao gồm các thẻ phân loại thời gian chạy và phép so sánh luồng tường minh;
ứng dụng sẽ quyết định cách áp dụng các phép so sánh đó. Không có các ngăn xếp mật mã song song,
cũng không có lớp bọc FFI đường tắt — tầng bên dưới TLS, QUIC, SPIFFE,
token gRPC và token AEAD ở tầng ứng dụng đều là **cùng một mã nguồn**.

## Nguyên lý thiết kế {#design-principles}

### 1. Một tầng ngang duy nhất, không trùng lặp {#1-single-horizontal-layer-zero-duplication}

Quyết định kiến trúc cốt lõi: các phần tử nguyên thủy mật mã chỉ tồn tại một lần trong
`core.security` và được dùng chung bởi mọi giao thức. Khi một gói tin QUIC
cần AEAD, nó gọi đúng hàm `aead.chacha20_poly1305` mà
tầng bản ghi của TLS 1.3 sử dụng, và cũng chính hàm đó mà ứng dụng
có thể dùng để niêm phong một cookie.

Nếu bạn thấy mình muốn bọc một thư viện mật mã khác cho
"chỉ riêng trường hợp này", đó là một lỗi thiết kế. Hãy mở một issue.

### 2. Khóa và nonce được định kiểu tinh chỉnh {#2-refinement-typed-keys-and-nonces}

Tất cả các kiểu khóa và nonce đều là mảng byte kích thước cố định. `AesKey128` là
`[Byte; 16]`, `AesKey256` là `[Byte; 32]`, `ChaChaKey` là `[Byte; 32]`,
mọi nonce AEAD đều là `[Byte; 12]` (quy ước RFC 8446 / RFC 9001).
Khóa hoặc nonce sai kích thước là một **lỗi kiểu**, không phải một điều kiện
thời gian chạy. Các lỗi tái sử dụng nonce vốn gây ám ảnh cho các API mật mã ở những
hệ sinh thái khác được ngăn chặn chặt chẽ hơn ngay từ cấu trúc.

### 3. Thời gian hằng số ngay từ thiết kế {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Mọi phần tử nguyên thủy trong tầng này đều được hiện thực bằng Verum thuần túy và được thiết kế để
thực thi theo thời gian hằng số ở mức thuật toán:

- không rẽ nhánh phụ thuộc dữ liệu trên dữ liệu bí mật;
- không truy cập bộ nhớ được đánh chỉ mục theo byte bí mật (với ngoại lệ
  đã ghi nhận của AES, vốn dùng tra cứu S-box — xem
  [`cipher`](/vi/docs/stdlib/security/cipher#side-channels));
- số vòng lặp cố định;
- phép so sánh thời gian hằng số thông qua
  [`core.subtle.constant_time.constant_time_eq`](/vi/docs/stdlib/subtle).

Tất cả các thuật toán mật mã đều biên dịch trực tiếp qua VBC (mã byte Verum) và hạ bậc LLVM
gốc mà không cần thư viện C bên ngoài hay lớp đệm tăng tốc phần cứng riêng biệt.

### 4. Ưu tiên thực tế sản xuất, tuân theo chuẩn mực {#4-production-first-standards-aligned}

Các chuẩn thuật toán định nghĩa hành vi kỳ vọng và các vector kiểm thử.
Việc khớp các vector đó trong Verum đòi hỏi thực thi thành công của
API và backend cụ thể; xem [trạng thái thời gian chạy](#runtime-status) để biết các giới hạn đã ghi nhận.

- FIPS 180-4 (họ SHA-2)
- FIPS 197 (AES)
- NIST SP 800-38D (AES-GCM)
- NIST FIPS 203 / 204 / 205 (ML-KEM / ML-DSA / SLH-DSA hậu lượng tử)
- RFC 2104 (HMAC), 4231 (vector kiểm thử HMAC)
- RFC 5869 (HKDF)
- RFC 7748 (Curve25519 / X25519)
- RFC 8032 (Ed25519)
- RFC 8439 (ChaCha20-Poly1305)
- RFC 8446 (TLS 1.3), 9001 (QUIC), 9113 (HTTP/2)
- RFC 9381 (ECVRF — Hàm ngẫu nhiên có thể kiểm chứng)
- IETF draft-irtf-cfrg-bls-signature (chữ ký BLS12-381 + tổng hợp ngưỡng)
- IETF draft-irtf-cfrg-pairing-friendly-curves (cố định tham số BLS12-381)
- Đặc tả BLAKE3 (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020)
- Đặc tả Halo2 (Zcash Foundation, xây dựng trên Bowe / Grigg / Hopwood 2019)
- Ben-Sasson và cộng sự STARK + FRI (2018)

## Bản đồ mô-đun {#module-map}

Cây dưới đây ánh xạ chính xác tới `core/security/` — mỗi tên tệp
đều được liên kết tới một trang tài liệu chuyên biệt.

```
# Hàm băm, MAC, entropy và các phần tử nguyên thủy thời gian hằng số KHÔNG nằm ở đây: chúng
# là phép tính trên byte, chỉ phụ thuộc vào `core`, và nằm
# bên dưới mô-đun này để một bộ lọc Bloom có thể lấy hàm băm mà không cần
# phụ thuộc vào ngăn xếp mật mã.
#
#   core/hash/    — checksum / fast / crypto / legacy   (xem: stdlib/hash)
#   core/mac/     — HMAC, Poly1305                      (xem: stdlib/mac)
#   core/random/  — an toàn vs tất định                 (xem: stdlib/random)
#   core/subtle/  — so sánh thời gian hằng số, xóa về 0 (xem: stdlib/subtle)
#
# Phần còn lại dưới đây là những gì thực sự suy luận về sự tin cậy.

core/security/
├── kdf/
│   └── hkdf.vr         — HKDF-{SHA-256, SHA-384, SHA-512}
├── cipher/
│   ├── aes.vr          — Mã khối AES-128 / AES-256
│   └── chacha20.vr     — Mã dòng ChaCha20
├── aead/
│   ├── aes_gcm.vr      — AEAD AES-128-GCM / AES-256-GCM
│   └── chacha20_poly1305.vr — AEAD ChaCha20-Poly1305
├── ecc/
│   ├── ed25519.vr      — Chữ ký Ed25519 (RFC 8032)
│   ├── p256.vr         — NIST P-256 (FIPS 186-4)
│   ├── x25519.vr       — Curve25519 ECDH (RFC 7748)
│   ├── vrf.vr          — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381)
│   └── bls12_381.vr    — Đường cong ghép cặp BLS12-381, chữ ký ngưỡng + tổng hợp
├── pq/
│   ├── ml_kem.vr       — ML-KEM-512/768/1024 (FIPS 203)
│   ├── ml_dsa.vr       — ML-DSA (FIPS 204)
│   └── sphincs_plus.vr — SLH-DSA / SPHINCS+ (FIPS 205) — 12 bộ tham số
├── zk/
│   ├── halo2/          — Halo2 + KZG10 (kiểu Plonk trên BLS12-381)
│   │   ├── circuit.vr  —   DSL mạch (Column / Selector / Gate / Lookup)
│   │   ├── srs.vr      —   SRS phổ quát + nghi thức khởi tạo
│   │   ├── prover.vr   —   precompute + prove + prove_with_aux
│   │   └── verifier.vr —   verify + verify_batch
│   └── stark/          — STARK + FRI (an toàn hậu lượng tử, thiết lập minh bạch)
│       ├── air.vr      —   DSL AIR (Expr / TransitionConstraint / BoundaryConstraint)
│       ├── prover.vr   —   prove
│       └── verifier.vr —   AirVk + verify + verify_batch
├── spiffe/
│   ├── id.vr           — Phân tích cú pháp SPIFFE URI
│   ├── svid.vr         — Các kiểu X.509-SVID + JWT-SVID
│   └── workload_api.vr — Client SPIRE
├── secrets/
│   ├── core_protocol.vr — Trừu tượng hóa backend bí mật
│   ├── aws.vr          — AWS Secrets Manager
│   ├── gcp.vr          — GCP Secret Manager
│   └── vault.vr        — HashiCorp Vault
├── labels.vr           — Thẻ phân loại thời gian chạy
└── regions.vr          — Cô lập dựa trên vùng
```

## Bản đồ tài liệu {#documentation-map}

### Các phần tử nguyên thủy mật mã học {#cryptographic-primitives}

- [**`kdf`**](/vi/docs/stdlib/security/kdf) — HKDF (Extract/Expand)
- [**`cipher`**](/vi/docs/stdlib/security/cipher) — AES, ChaCha20
- [**`aead`**](/vi/docs/stdlib/security/aead) — AES-GCM, ChaCha20-Poly1305
- [**`ecc`**](/vi/docs/stdlib/security/ecc) — Ed25519, P-256, X25519, ECVRF (RFC 9381), BLS12-381 (ghép cặp + chữ ký ngưỡng)
- [**`pq`**](/vi/docs/stdlib/security/pq) — ML-KEM, ML-DSA, SPHINCS+ hậu lượng tử
- [**`zk`**](/vi/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) và STARK + FRI (an toàn hậu lượng tử)

### Bên dưới mô-đun này — phần tử nguyên thủy byte, không phải chính sách bảo mật {#below-this-module-byte-primitives-not-security-policy}

- [**`core.hash`**](/vi/docs/stdlib/hash) — giá trị băm nhóm theo mức đảm bảo: checksum / fast / crypto / legacy
- [**`core.mac`**](/vi/docs/stdlib/mac) — họ HMAC-SHA + Poly1305
- [**`core.random`**](/vi/docs/stdlib/random) — an toàn (CSPRNG) vs tất định (tái lập được)
- [**`core.subtle`**](/vi/docs/stdlib/subtle) — so sánh thời gian hằng số, xóa về 0

### Danh tính, bí mật, chính sách {#identity-secrets-policy}

- [**`spiffe`**](/vi/docs/stdlib/security/spiffe) — danh tính khối lượng công việc (SPIFFE/SPIRE)
- [**`secrets`**](/vi/docs/stdlib/security/secrets) — các backend bí mật đám mây / Vault
- [**`labels`**](/vi/docs/stdlib/security/labels) — thẻ thời gian chạy và so sánh luồng
- [**`regions`**](/vi/docs/stdlib/security/regions) — cô lập dựa trên vùng
- [**`capabilities`**](/vi/docs/stdlib/security/capabilities) — giới hạn quyền năng và giới hạn chú thích

## Độ bao phủ bộ mã hóa TLS 1.3 / QUIC {#tls-1-3-quic-cipher-suite-coverage}

Ma trận này là minh chứng cụ thể cho tuyên bố "một tầng ngang duy
nhất". Mọi bộ mã hóa TLS 1.3 mà QUIC thương lượng
đều có thể được hiện thực chỉ với các mô-đun từ cây con này.

| Bộ mã hóa | Hash | KDF | AEAD | KEX |
|--------------|------|-----|------|-----|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/vi/docs/stdlib/hash) | [`hkdf_sha256`](/vi/docs/stdlib/security/kdf) | [`aes_gcm-128`](/vi/docs/stdlib/security/aead) | [`x25519`](/vi/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/vi/docs/stdlib/hash) | [`hkdf_sha384`](/vi/docs/stdlib/security/kdf) | [`aes_gcm-256`](/vi/docs/stdlib/security/aead) | [`x25519`](/vi/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/vi/docs/stdlib/hash) | [`hkdf_sha256`](/vi/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/vi/docs/stdlib/security/aead) | [`x25519`](/vi/docs/stdlib/security/ecc) |
| `X25519MLKEM768` (lai PQ) | — | — | — | [`x25519`](/vi/docs/stdlib/security/ecc) + [`ml_kem-768`](/vi/docs/stdlib/security/pq) |

:::caution{title="Ma trận này khẳng định điều gì và KHÔNG khẳng định điều gì"}

`X25519`, `ML-KEM`, `ML-DSA`, `SLH-DSA`, `BLS12-381`, `Halo2` và `STARK`
được hiện thực bằng Verum thuần túy mà không có lớp đệm C bên ngoài hay các
intrinsic chưa đăng ký. Sự tuân thủ giao thức đầu-cuối vẫn đòi hỏi kiểm chứng riêng
theo từng thuật toán và từng tầng thực thi; xem bảng bên dưới để biết trạng thái
theo tầng của từng phần tử nguyên thủy.

:::

## Mô hình đe dọa và những gì tầng này KHÔNG bao phủ {#threat-model-and-what-the-layer-does-not-cover}

- **Xâm phạm điểm cuối.** Nếu tiến trình đã bị xâm phạm,
  không gì trong thư viện này có thể ngăn chặn việc đánh cắp khóa. Hãy dùng các kho khóa
  được hỗ trợ phần cứng cho những khóa giá trị cao (KMS nền tảng, HSM thông qua
  [`secrets`](/vi/docs/stdlib/security/secrets)).

- **Kênh kề vật lý.** Phân tích công suất, bức xạ điện từ,
  tấn công âm học nằm ngoài phạm vi. Nếu bạn cần
  chống lại các hình thức đó, hãy chạy bí mật của bạn bên trong một TEE (Intel
  SGX / TDX, AMD SEV-SNP, ARM CCA). Kỷ luật thời gian hằng số của thư viện
  chỉ bảo vệ chống lại các kênh kề *thời gian* (timing side channels).

- **Phá vỡ giải thuật mật mã.** Khi một phần tử nguyên thủy bị bẻ khóa,
  biện pháp giảm thiểu của thư viện là phát cảnh báo ngừng sử dụng (deprecation)
  tại thời điểm biên dịch và cung cấp lộ trình di chuyển.
  Các giao thức tầng dưới có cấu hình công khai (thương lượng bộ mã hóa
  TLS 1.3) sẽ loại bỏ phần tử nguyên thủy bị bẻ khóa khỏi mặc định
  trong khi vẫn giữ nó khả dụng dưới một cờ bật tường minh.

- **Lạm dụng khóa dùng một lần.** Độ an toàn của Poly1305 phụ thuộc vào việc
  khóa MAC chỉ được dùng **đúng một lần**. Cấu trúc
  [`aead`](/vi/docs/stdlib/security/aead) dẫn xuất một khóa Poly1305 mới
  từ ChaCha20 cho mỗi thông điệp — hãy tuân theo cùng
  mẫu này nếu bạn xây dựng một lược đồ tùy chỉnh.

- **RNG yếu.** Mọi tính ngẫu nhiên trong thư viện này đều đến từ
  CSPRNG của nền tảng (`getrandom(2)`, `arc4random_buf`,
  `BCryptGenRandom`). KHÔNG tự cung cấp các byte "ngẫu nhiên" của riêng bạn
  trừ khi chúng bắt nguồn từ một CSPRNG đã được kiểm toán.

## Quan hệ với các tài liệu Verum khác {#relationship-to-other-verum-docs}

- **[guides/security](/vi/docs/guides/security)** — hướng dẫn dành cho người thực hành
  ở mức cao: những gì Verum ngăn chặn ngay từ thiết kế và
  những gì đòi hỏi kỷ luật của lập trình viên.
- **[language/cbgr](/vi/docs/language/cbgr)** — an toàn bộ nhớ.
- **[verification/contracts](/vi/docs/verification/contracts)** —
  hợp đồng hình thức trên các hàm mật mã (tinh chỉnh thời gian hằng số và
  bất biến không tái sử dụng nonce).
- **[stdlib/net](/vi/docs/stdlib/net)** — tầng bản ghi TLS 1.3,
  QUIC, HTTP/3 đều tiêu thụ các phần tử nguyên thủy tại đây.

## Trạng thái thời gian chạy {#runtime-status}

| Phần tử nguyên thủy | Trạng thái | Ghi chú |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Một phần | Hiện thực Verum thuần túy; `Sha256.digest` khớp các vector kiểm thử FIPS 180-4 dưới trình thông dịch. Việc thực thi digest trên AOT gốc vẫn còn giới hạn biểu diễn mảng cố định và cần kiểm chứng riêng theo từng thuật toán; xem [`core.hash`](/vi/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Verum thuần túy | Bọt biển Keccak-f[1600] bằng Verum thuần túy hỗ trợ SHA3-256/384/512 và SHAKE128/256 (dùng chung với ML-KEM, ML-DSA và SLH-DSA). |
| SHA-1 (kế thừa) | Trình thông dịch | Verum thuần túy; khớp các vector đã biết (`abc` → `a9993e36…`) dưới trình thông dịch; thực thi AOT gốc vẫn bị giới hạn bởi hạ bậc trường mảng byte cố định. |
| BLAKE3 | Trình thông dịch | Verum thuần túy; khớp các vector đã biết (`abc` → `6437b3ac…`) dưới trình thông dịch; thực thi AOT gốc vẫn bị giới hạn bởi hạ bậc trường mảng byte cố định. |
| HMAC-SHA-{256,384,512} | Một phần | Verum thuần túy; `hmac_sha256` vượt qua các vector kiểm thử RFC 4231 dưới trình thông dịch; thực thi AOT gốc cần kiểm chứng riêng. Xem [HMAC](/vi/docs/stdlib/mac#hmac). |
| HKDF-SHA-{256,384,512} | Một phần | Verum thuần túy; `hkdf_sha256` chạy đầu-cuối dưới trình thông dịch; thực thi AOT gốc cần kiểm chứng riêng. Xem [HKDF](/vi/docs/stdlib/security/kdf). |
| AES-128 (mã khối) | Cả hai tầng | Hiện thực tham chiếu Verum thuần túy được kiểm chứng khớp vector FIPS-197 C.1 trên cả Tầng 0 và Tầng 1 AOT (khóa `2b7e151628aed2a6abf7158809cf4f3c`, bản rõ `3243f6a8885a308d313198a2e0370734`, bản mã `3925841d02dc09fbdc118597196a0b32`). |
| AES-256 (mã khối) | Cả hai tầng | Hiện thực Verum thuần túy được kiểm chứng khớp vector FIPS-197 C.3 trên cả Tầng 0 và Tầng 1 AOT (khóa `000102…1f`, bản rõ `00112233445566778899aabbccddeeff`, bản mã `8ea2b7ca516745bfeafc49904b496089`). |
| AES-GCM | Trình thông dịch | Nhánh IV 12-byte dùng bởi TLS/QUIC chạy đạt dưới trình thông dịch. AOT gốc gặp lỗi bên trong `gcm_encrypt_common` khi đọc khóa con GHASH qua tham chiếu trường mảng byte đóng gói. |
| ChaCha20 | Trình thông dịch | Mã hóa RFC 8439 bằng Verum thuần túy được kiểm chứng dưới trình thông dịch; AOT gốc gặp lỗi khi đánh chỉ mục khối `[Byte; 64]` đóng gói trả về. |
| Poly1305 | Trình thông dịch | Các limb 5 × 26-bit được kiểm chứng dưới trình thông dịch; AOT gốc gặp lỗi khi đọc trường đệm `[Byte; N]` đóng gói bên trong `Poly1305.update`. |
| ChaCha20-Poly1305 AEAD | Trình thông dịch | AEAD RFC 8439 bằng Verum thuần túy được kiểm chứng dưới trình thông dịch; AOT gốc chia sẻ cùng giới hạn hạ bậc mảng đóng gói của ChaCha20 và Poly1305 nêu trên. |
| X25519 | Trình thông dịch | Dẫn xuất khóa công khai và thỏa thuận khóa tái lập các vector RFC 7748 từ mã nguồn và mã byte tuần tự hóa. Phép toán vô hướng gốc hiện thực thang Montgomery; bản dựng gốc của các phương thức công khai vẫn có thể vướng giới hạn hạ bậc mảng cố định. |
| ML-KEM | Verum thuần túy | FIPS 203 ML-KEM-512 / 768 / 1024 hiện thực bằng Verum thuần túy (`core/security/pq/ml_kem.vr`) trên SHA-3 / SHAKE với số học NTT và giải đóng gói từ chối ngầm định. |
| ML-DSA | Verum thuần túy | FIPS 204 ML-DSA-44 / 65 / 87 hiện thực bằng Verum thuần túy (`core/security/pq/ml_dsa.vr`) với ký có trộn ngẫu nhiên và xác minh. |
| SLH-DSA (SPHINCS+) | Verum thuần túy | FIPS 205 đầy đủ 12 bộ tham số (SHA-2 và SHAKE, `s`/`f`) hiện thực bằng Verum thuần túy (`core/security/pq/sphincs_plus.vr`) với treehash lặp. |
| BLS12-381 | Verum thuần túy | Số học Montgomery CIOS 32-bit-limb, tháp `F_{p^2} -> F_{p^6} -> F_{p^12}`, giải nén điểm, ghép cặp Ate tối ưu, đa ghép cặp, tính song tuyến tính, hash-to-curve SSWU RFC 9380, chữ ký IETF draft-05, tổng hợp và kết hợp ngưỡng Shamir (`core/security/ecc/bls12_381.vr`); thực thi gốc trên Tầng 1 AOT và Tầng 0 không phụ thuộc libc ngoài ABI hệ điều hành đã tài liệu hóa. |
| Halo2 + KZG10 & STARK + FRI | Verum thuần túy | Bộ máy Plonkish + KZG10 bằng Verum thuần túy trên BLS12-381 (`core/security/zk/halo2/engine.vr`) và bộ máy STARK + FRI trên các trường Goldilocks/BabyBear/Mersenne31/tùy chỉnh (`core/security/zk/stark/engine.vr`). |
| Ed25519 | Verum thuần túy | Chữ ký RFC 8032 trong `core/security/ecc/ed25519.vr` (dùng chung với ECVRF). |
| P-256 (ECDSA + ECDHE) | Verum thuần túy | Số học đường cong NIST P-256 FIPS 186-4, ECDH và ECDSA trong `core/security/ecc/p256.vr`. |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Verum thuần túy | Xác minh (`core/security/sig/rsa.vr`) và mã hóa OAEP (`core/security/encrypt/rsa_oaep.vr`) bằng Verum thuần túy. |
| AES-GCM-SIV | Một phần | AEAD kháng lạm dụng nonce. |

## Trích dẫn {#citations}

Khi trích dẫn thư viện này trong bài báo hoặc báo cáo kiểm toán, hãy dùng:

```
Verum Security Library, core.security/*.vr,
Verum Language Platform, 2026.
```

Các hiện thực tuân theo:

- NIST FIPS 180-4 (Chuẩn Băm An toàn)
- NIST FIPS 197 (Chuẩn Mã hóa Tiên tiến)
- NIST FIPS 203 (Đóng gói Khóa Dựa trên Dàn Mô-đun)
- NIST FIPS 204 (Chữ ký Số Dựa trên Dàn Mô-đun)
- NIST SP 800-38D (Chế độ Galois/Counter)
- IETF RFC 2104, 4231, 5869, 7748, 8439, 8446, 9001
