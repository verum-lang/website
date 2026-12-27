---
sidebar_position: 7
title: "ecc — mật mã đường cong elliptic"
description: "Chữ ký Ed25519, trao đổi khóa X25519 ECDH, NIST P-256 ECDSA/ECDH, ECVRF (RFC 9381) và chữ ký ngưỡng thân thiện với ghép cặp BLS12-381."
status: unverified
status_detail: "Ring 1.5 (nguyên thủy byte). Các bản cài đặt thuần Verum cho Ed25519, NIST P-256, X25519, ECVRF và BLS12-381. Các bộ kiểm thử tuân thủ dưới core-tests/security/ecc/* vẫn chưa được xác minh trong bảng kiểm kê; X25519 tái tạo lại các vector RFC 7748 dưới trình thông dịch và BLS12-381 thực thi nguyên bản trong AOT Tầng 1."
locale: "vi"
canonicalId: "stdlib/security/ecc"
canonicalSha256: "0067d9d9f1c785fb"
slug: "/vi/docs/stdlib/security/ecc"
---

# `core.security.ecc` — mật mã đường cong elliptic {#core-security-ecc-elliptic-curve-cryptography}

**Ring 1.5 (`byte-primitive`) — Chữ ký, trao đổi khóa, VRF và ghép cặp đường cong elliptic thuần Verum**

:::info{title="Các triển khai đường cong thuần Verum"}

`core.security.ecc` cung cấp các triển khai thuần Verum cho **Ed25519** (RFC 8032), **NIST P-256** (FIPS 186-5), **ECVRF** (RFC 9381), và **BLS12-381** (chữ ký, phép ghép cặp và tổng hợp ngưỡng theo IETF draft-05), cùng với **X25519** (RFC 7748) được hỗ trợ bởi hàm nội tại VBC đã đăng ký `verum.x25519.scalar_mult`, với không bất kỳ lớp đệm C/C++ nào và không có hàm nội tại chưa đăng ký. Việc giải nén điểm BLS12-381 thuần Verum, ghép cặp optimal Ate, đa ghép cặp và tính song tuyến thực thi nguyên bản ở AOT Tầng 1 mà không phụ thuộc libc ngoài OS ABI đã được tài liệu hóa.

:::

Mô-đun này khai báo năm giao diện đường cong.

| Nguyên thủy | Đường cong | Trường hợp sử dụng |
|---|---|---|
| **`ed25519`** | Edwards25519 | Lược đồ chữ ký hiện đại mặc định — SSH, Signal, WireGuard, chứng chỉ TLS 1.3 hiện đại, JWT EdDSA. Nhỏ gọn (khóa công khai 32 B / chữ ký 64 B), nhanh, tất định. |
| **`x25519`** | Curve25519 (Montgomery) | Nguyên thủy ECDH mặc định — trao đổi khóa TLS 1.3 / QUIC, luồng triple-DH kiểu X3DH. Kết hợp với `pq.ml_kem` cho lai hậu lượng tử `X25519MLKEM768`. |
| **`p256`** | NIST P-256 (secp256r1) | Triển khai đạt chuẩn FIPS, JWS ES256, các bộ mã TLS ECDSA. |
| **`vrf`** | Edwards25519 (ECVRF, RFC 9381) | Hàm ngẫu nhiên có thể kiểm chứng (Verifiable Random Function) — bầu chọn nút dẫn đầu, phân bổ ngẫu nhiên (sortition), xổ số, NSEC5. Tái sử dụng cặp khóa Ed25519. |
| **`bls12_381`** | BLS12-381 (thân thiện với ghép cặp) | Chữ ký ngưỡng + đa chữ ký + chữ ký tổng hợp, phần phụ trợ ghép cặp ZK (Halo2 / KZG10). Được áp dụng bởi Eth2 PoS, Drand, Filecoin, Zcash Sapling, chứng chỉ nén Algorand, Chia. |

## Bắt đầu nhanh {#quick-start}

Dẫn xuất khóa công khai Ed25519 từ hạt giống 32 byte, ký một thông điệp tất định theo RFC 8032 và xác minh rằng dữ liệu bị sửa đổi sẽ không vượt qua bước xác thực:

```verum
mount core.security.ecc.ed25519.{
    Ed25519Seed, public_key, sign, verify,
};

fn main() {
    let seed: Ed25519Seed = [0x11 as Byte; 32];
    let pk = public_key(&seed);
    let msg: &[Byte] = b"verum-release-manifest-v1";
    let sig = sign(&seed, msg);
    assert(verify(&pk, msg, &sig).is_ok());
    assert(verify(&pk, b"tampered", &sig).is_err());
    print(f"ed25519 ok: pk={pk.len()}B, sig={sig.len()}B\n");
}
```

---

## Ed25519 — `core.security.ecc.ed25519` (RFC 8032) {#ed25519-core-security-ecc-ed25519-rfc-8032}

`core.security.ecc.ed25519` cài đặt chữ ký Ed25519 tất định và phép xác minh
nghiêm ngặt theo RFC 8032 §5.1.7 bằng Verum thuần túy trên trường GF(2^255 − 19).
Đây là lựa chọn chữ ký hiện đại mặc định cho SSH, JWT (`EdDSA`), COSE, chứng
chỉ X.509 và ký phát hành.

### Bề mặt API {#api-surface}

```verum
mount core.security.ecc.ed25519.{
    SEED_SIZE, PUBLIC_KEY_SIZE, SIGNATURE_SIZE,
    Ed25519Seed, Ed25519PublicKey, Ed25519Signature,
    Ed25519Error, Ed25519,
    sign, public_key, verify,
};

public const SEED_SIZE: Int = 32;
public const PUBLIC_KEY_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type Ed25519Seed is [Byte; 32];
public type Ed25519PublicKey is [Byte; 32];
public type Ed25519Signature is [Byte; 64];

public type Ed25519Error is
    | Malformed(Text)
    | VerificationFailed
    | BackendNotReady;
```

| Mục | Chữ ký | Ghi chú |
|---|---|---|
| `Ed25519.generate_seed` | `fn() -> Ed25519Seed` | Lấy 32 byte từ `core.random.secure` |
| `Ed25519.public_key` / `public_key` | `fn(seed: &[Byte; 32]) -> [Byte; 32]` | Dẫn xuất khóa công khai tất định (`SHA-512(seed)`, kẹp bit, `s * B`) |
| `Ed25519.public_key_from_slice` / `public_key_bytes` | `fn(&[Byte]) -> Result<[Byte; 32] / List<Byte>, Ed25519Error>` | Đầu vào lát cắt được xác thực đúng độ dài hạt giống 32 byte |
| `Ed25519.sign` / `sign` | `fn(seed: &[Byte; 32], message: &[Byte]) -> [Byte; 64]` | Ký tất định RFC 8032 §5.1.6 (không dùng RNG tại thời điểm ký) |
| `Ed25519.sign_from_slice` / `sign_bytes` | `fn(&[Byte], &[Byte]) -> Result<[Byte; 64] / List<Byte>, Ed25519Error>` | Ký dựa trên lát cắt trả về mảng cố định hoặc `List<Byte>` |
| `Ed25519.verify` / `verify` | `fn(public_key: &[Byte; 32], message: &[Byte], signature: &[Byte; 64]) -> Result<(), Ed25519Error>` | Xác minh nghiêm ngặt RFC 8032 |
| `Ed25519.verify_slices` | `fn(public_key: &[Byte], message: &[Byte], signature: &[Byte]) -> Result<(), Ed25519Error>` | Xác minh nghiêm ngặt dựa trên lát cắt |
| `Ed25519.expanded_secret_key` | `fn(seed: &Ed25519Seed, public_key: &Ed25519PublicKey) -> [Byte; 64]` | Tạo bố cục tương tác 64 byte `seed \|\| public_key` |

### Ngữ nghĩa xác thực nghiêm ngặt {#strict-validation-semantics}

`verify` và `verify_slices` từ chối các mã hóa không chuẩn tắc và các điểm bậc
nhỏ trước khi kiểm tra phương trình chữ ký:

- Vô hướng `S >= L` trả về `Ed25519Error.Malformed`.
- Khóa công khai nén hoặc mã hóa `R` không chuẩn tắc, hoặc bất kỳ khóa công
  khai / `R` bậc nhỏ nào, đều trả về `Ed25519Error.Malformed`.
- Sai lệch chữ ký trả về `Ed25519Error.VerificationFailed` mù giá trị (không
  làm lộ chi tiết nội bộ).

### Ví dụ nhanh — ký và xác minh Ed25519 {#quick-example-ed25519-sign-and-verify}

```verum
mount core.security.ecc.ed25519.{Ed25519, Ed25519Error};

fn ed25519_roundtrip(msg: &[Byte]) -> Result<(), Ed25519Error> {
    let seed = Ed25519.generate_seed();
    let pk = Ed25519.public_key(&seed);
    let sig = Ed25519.sign(&seed, msg);
    Ed25519.verify(&pk, msg, &sig)
}
```

---

## NIST P-256 — `core.security.ecc.p256` (FIPS 186-5 / SEC 1) {#nist-p-256-core-security-ecc-p256-fips-186-5-sec-1}

`core.security.ecc.p256` cài đặt NIST P-256 (`secp256r1`) bằng Verum thuần túy
với số học Montgomery CIOS 8×32-bit, phép cộng xạ ảnh hoàn toàn
Renes–Costello–Batina, ký ECDSA tất định theo RFC 6979, ký ECDSA không tất
định, thỏa thuận khóa ECDH và chuyển đổi `ECDSA-Sig-Value` ASN.1 DER cho
tương tác X.509 / TLS / Sigstore.

### Bề mặt API {#api-surface-1}

```verum
mount core.security.ecc.p256.{
    PRIVATE_KEY_SIZE, PUBLIC_KEY_UNCOMPRESSED_SIZE,
    PUBLIC_KEY_COMPRESSED_SIZE, SHARED_SECRET_SIZE, SIGNATURE_SIZE,
    P256PrivateKey, P256PublicKey, P256SharedSecret, P256Signature,
    P256Error, P256,
};

public const PRIVATE_KEY_SIZE: Int = 32;
public const PUBLIC_KEY_UNCOMPRESSED_SIZE: Int = 65;
public const PUBLIC_KEY_COMPRESSED_SIZE: Int = 33;
public const SHARED_SECRET_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type P256PrivateKey is [Byte; 32];
public type P256PublicKey is { bytes: List<Byte> }; // 33 B nén hoặc 65 B không nén SEC 1
public type P256SharedSecret is [Byte; 32];
public type P256Signature is [Byte; 64];            // r || s độ rộng cố định

public type P256Error is
    | InvalidPrivateKey(Text)
    | InvalidPublicKey(Text)
    | InvalidSignature(Text)
    | VerificationFailed
    | DerDecodeError(Text)
    | BackendNotReady;
```

| Nhóm | Phương thức trên `P256` / `P256PublicKey` | Ghi chú |
|---|---|---|
| Sinh và nhập khóa | `P256.generate_private_key()`, `P256.private_key_from_bytes(&[Byte; 32])`, `P256.public_key(&[Byte; 32])`, `P256.public_key_from_sk_slice(&[Byte])`, `P256.public_key_from_bytes(&[Byte])`, `P256PublicKey.into_bytes(self)` | Xác thực vô hướng riêng tư trong `[1, n - 1]` và từ chối các điểm SEC 1 nằm ngoài đường cong hoặc điểm đơn vị; `public_key` phát ra dạng SEC 1 không nén 65 byte (`0x04 \|\| x \|\| y`) |
| Thỏa thuận khóa ECDH | `P256.ecdh(&[Byte; 32], &P256PublicKey) -> Result<[Byte; 32], P256Error>`, `P256.ecdh_slices(&[Byte], &P256PublicKey) -> Result<List<Byte>, P256Error>` | Trả về tọa độ `x` chung 32 byte big-endian; đưa qua HKDF trước khi dùng cho mã hóa đối xứng |
| ECDSA tất định (RFC 6979) | `P256.sign(&[Byte; 32], &[Byte])`, `P256.sign_slices(&[Byte], &[Byte])`, `P256.sign_prehashed(&[Byte; 32], &[Byte; 32])`, `P256.sign_prehashed_slices(&[Byte], &[Byte])` | Dẫn xuất nonce `k` tất định qua HMAC-SHA-256 DRBG (loại bỏ khôi phục khóa do tái sử dụng nonce) |
| ECDSA ngẫu nhiên | `P256.sign_random(&[Byte; 32], &[Byte])`, `P256.sign_random_slices(&[Byte], &[Byte])` | Lấy nonce `k` mới từ CSPRNG cho mỗi chữ ký |
| Xác minh ECDSA | `P256.verify(&P256PublicKey, &[Byte], &[Byte; 64])`, `P256.verify_slices(&P256PublicKey, &[Byte], &[Byte])`, `P256.verify_prehashed(&P256PublicKey, &[Byte; 32], &[Byte; 64])`, `P256.verify_prehashed_slices(&P256PublicKey, &[Byte], &[Byte])` | Kiểm tra khoảng nghiêm ngặt theo FIPS 186-5 §6.4.2 (`r, s` trong `[1, n - 1]`) và lỗi `VerificationFailed` mù giá trị |
| Tương tác ASN.1 DER | `P256.signature_to_der(&[Byte; 64])`, `P256.signature_to_der_slice(&[Byte])`, `P256.signature_from_der(&[Byte])`, `P256.signature_from_der_bytes(&[Byte])` | Chuyển đổi qua lại giữa `r \|\| s` độ rộng cố định và DER nghiêm ngặt `SEQUENCE { INTEGER r, INTEGER s }` (RFC 3279 §2.2.3) |

### Ví dụ nhanh — ECDSA P-256, mã hóa DER và ECDH {#quick-example-p-256-ecdsa-der-encoding-and-ecdh}

```verum
mount core.security.ecc.p256.{P256, P256Error};

fn p256_sign_and_ecdh(msg: &[Byte]) -> Result<Bool, P256Error> {
    let alice_sk = P256.generate_private_key();
    let alice_pk = P256.public_key(&alice_sk)?;

    // ECDSA tất định RFC 6979 + khứ hồi DER cho X.509 / TLS
    let raw_sig = P256.sign(&alice_sk, msg)?;
    let der_sig = P256.signature_to_der(&raw_sig);
    let parsed_sig = P256.signature_from_der(der_sig.as_slice())?;
    P256.verify(&alice_pk, msg, &parsed_sig)?;

    // Thỏa thuận khóa ECDH
    let bob_sk = P256.generate_private_key();
    let bob_pk = P256.public_key(&bob_sk)?;
    let s1 = P256.ecdh(&alice_sk, &bob_pk)?;
    let s2 = P256.ecdh(&bob_sk, &alice_pk)?;
    Result.Ok(s1 == s2)
}
```

---

## X25519 — `core.security.ecc.x25519` (RFC 7748) {#x25519-core-security-ecc-x25519-rfc-7748}

### ECDH là gì và vì sao chúng ta cần nó? {#what-is-ecdh-and-why-do-we-need-it}

Hai bên muốn thống nhất một bí mật chung mà không bao giờ phải gửi nó qua đường truyền mạng. Giải pháp cổ điển: [trao đổi khóa Diffie–Hellman](https://en.wikipedia.org/wiki/Diffie%E2%80%93Hellman_key_exchange).

```
Alice:                               Bob:
    a  ← random                        b  ← random
    A = g^a                            B = g^b
               ── A ──▶
               ◀── B ──
    S = B^a                            S = A^b
         Both end up with S = g^(ab)
```

Kẻ tấn công nghe lén đường truyền nhìn thấy `A` và `B` nhưng để suy ra `S`, hắn cần tính `a` từ `g^a` (**bài toán logarit rời rạc**, được tin là khó).

Cấu trúc Diffie-Hellman hoạt động trên bất kỳ nhóm nào mà bài toán logarit rời rạc là khó. **Diffie-Hellman trên đường cong Elliptic** (ECDH) sử dụng nhóm các điểm trên một đường cong elliptic thay cho các số nguyên modulo một số nguyên tố — khóa nhỏ hơn nhiều cho cùng mức độ bảo mật (32 byte so với ~400 byte).

### Vì sao là Curve25519? {#why-curve25519}

Daniel J. Bernstein thiết kế Curve25519 vào năm 2005 với một số lựa chọn xuất sắc khiến nó trở thành đường cong ECC được triển khai rộng rãi nhất ngày nay:

1. **Phương trình:** `y^2 = x^3 + 486662 x^2 + x` trên trường nguyên tố `2^255 - 19` (do đó có tên "25519").
2. **Dạng Montgomery + thang Montgomery (Montgomery ladder)** — cấu trúc thuật toán chủ đạo tự nhiên chạy trong thời gian hằng, không rẽ nhánh. Không cần xử lý đặc biệt để tránh kênh kề thời gian.
3. **Mọi vô hướng đều hợp lệ** — không cần kiểm tra xem một vô hướng 32 byte ngẫu nhiên có rơi vào miền hợp lệ hay không. Chỉ cần kẹp bit (clamp) và dùng.
4. **Không có tấn công nhóm con bậc nguyên tố** — các điểm thuộc nhóm con bậc nhỏ chính là những "điểm bậc thấp" ánh xạ về bí mật chung toàn số không, điều mà RFC 8446 / RFC 7748 khuyến nghị từ chối (thư viện của chúng ta thực hiện việc này tự động).
5. **Nhanh trên phần mềm.** Nhanh hơn ~50–100× so với P-256 hoặc P-384 khi không có tăng tốc phần cứng. Phù hợp cho thiết bị di động / nhúng.

Mức độ phổ biến: mặc định của TLS 1.3 (RFC 8446), QUIC (RFC 9001), SSH, Signal, Wireguard, WhatsApp, OpenSSH, Tor, Apple iMessage, Google Fi — về cơ bản là hầu hết mọi giao thức bảo mật hiện đại.

### Bối cảnh hậu lượng tử {#post-quantum-context}

ECDH cổ điển bị phá vỡ bởi thuật toán Shor trên máy tính lượng tử. Giải pháp lai hậu lượng tử (PQ-hybrid) ngày nay trong TLS 1.3 / QUIC là trao đổi khóa **kết hợp** `X25519MLKEM768` (Chrome 131+, ~36% HTTPS của Cloudflare, Apple iMessage): chạy đồng thời X25519 VÀ ML-KEM-768, sau đó đưa cả hai bí mật chung qua KDF cùng nhau. Quá trình trao đổi vẫn an toàn nếu MỘT TRONG HAI an toàn — một giải pháp bảo hiểm kép chống lại cả việc phá vỡ cổ điển đối với ML-KEM lẫn việc phá vỡ lượng tử đối với ECDH.

Một cấu trúc lai cần cả phép nhân vô hướng X25519 và đóng gói khóa ML-KEM. Verum khai báo hai giao diện này tách biệt nhau. [Tài liệu tham khảo ML-KEM](/vi/docs/stdlib/security/pq)

---

## API {#api}

```verum
mount core.security.ecc.x25519.{
    // Các kiểu
    X25519SecretKey,        // [Byte; 32] — vô hướng đã kẹp bit
    X25519PublicKey,        // [Byte; 32] — tọa độ u
    X25519SharedSecret,     // [Byte; 32] — kết quả của DH
    X25519Error,
    // Kích thước
    SCALAR_SIZE,            // 32
    POINT_SIZE,             // 32
    SHARED_SECRET_SIZE,     // 32
    BASE_POINT,             // [Byte; 32] — điểm cơ sở RFC 7748 (u=9)
    // Các phép toán
    X25519,                 // kiểu không gian tên
};

public type X25519Error is
    | AllZeroOutput         // đối tác đã gửi điểm bậc thấp (tấn công!)
    | BackendNotReady;      // thiếu phần phụ trợ nội tại (lỗi bản dựng)

implement X25519 {
    public fn generate_secret_key() -> X25519SecretKey;
    public fn public_key(sk: &X25519SecretKey) -> X25519PublicKey;
    public fn diffie_hellman(
        sk: &X25519SecretKey,
        peer_pk: &X25519PublicKey,
    ) -> Result<X25519SharedSecret, X25519Error>;
    public fn secret_key_from_bytes(raw: &[Byte; 32]) -> X25519SecretKey;
}
```

Cả ba kiểu 32 byte đều là bí danh kiểu ngữ nghĩa của `[Byte; 32]`, giúp phân biệt rõ ràng khóa bí mật, khóa công khai và bí mật chung trong chữ ký API.

## Bắt đầu nhanh — trao đổi ECDH đầy đủ {#quick-start-full-ecdh-exchange}

### Thiết lập ở cả hai đầu {#setting-up-both-ends}

```verum
mount core.security.ecc.x25519.{X25519, X25519Error};

// Alice (cục bộ)
let alice_sk = X25519.generate_secret_key();
let alice_pk = X25519.public_key(&alice_sk);

// Bob (cục bộ)
let bob_sk = X25519.generate_secret_key();
let bob_pk = X25519.public_key(&bob_sk);

// --- Trao đổi qua mạng: Alice gửi alice_pk cho Bob, Bob gửi bob_pk cho Alice ---

// Alice tính bí mật chung
let alice_shared = X25519.diffie_hellman(&alice_sk, &bob_pk)?;

// Bob tính bí mật chung
let bob_shared = X25519.diffie_hellman(&bob_sk, &alice_pk)?;

// alice_shared == bob_shared
```

### Sử dụng bí mật chung — luôn thông qua HKDF {#using-the-shared-secret-always-via-hkdf}

Bí mật chung thô **không** an toàn để dùng trực tiếp làm khóa AEAD. Luôn đưa nó qua HKDF để thu được các khóa phiên có phân bố đều:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256, HkdfError};

fn session_keys(shared: &X25519SharedSecret) -> Result<SessionKeys, HkdfError> {
    let mut aead_key: List<Byte> = List.with_capacity(32);
    hkdf_sha256(
        b"protocol-v1-salt",
        shared.as_slice(),
        b"aead key",
        32,
        &mut aead_key,
    )?;
    // ... dẫn xuất mac_key, nonce_iv tương tự ...
    Result.Ok(SessionKeys { aead: aead_key, /* ... */ })
}
```

Đây là dạng cơ bản của chuỗi "early secret" → "handshake secret" → "master secret" trong TLS 1.3.

### Vector kiểm thử tất định {#deterministic-test-vectors}

Để có các kiểm thử tái lập được, hãy truyền trực tiếp một vô hướng đã kẹp bit:

```verum
let alice_sk: X25519SecretKey = X25519.secret_key_from_bytes(&[
    0x77, 0x07, 0x6d, 0x0a, 0x73, 0x18, 0xa5, 0x7d,
    0x3c, 0x16, 0xc1, 0x72, 0x51, 0xb2, 0x66, 0x45,
    0xdf, 0x4c, 0x2f, 0x87, 0xeb, 0xc0, 0x99, 0x2a,
    0xb1, 0x77, 0xfb, 0xa5, 0x1d, 0xb9, 0x2c, 0x2a,
]);
// secret_key_from_bytes tự động áp dụng kẹp bit
```

Đây là vô hướng `alice` từ RFC 7748 §6.1; ghép với vô hướng của Bob từ cùng RFC đó để kiểm thử khứ hồi tất định.

---

## Chi tiết thuật toán — dành cho chuyên gia {#algorithm-details-for-professionals}

### Kẹp bit vô hướng (RFC 7748 §5) {#scalar-clamping-rfc-7748-5}

X25519 yêu cầu các vô hướng phải thỏa mãn:

```
scalar[0]  &= 248     // xóa 3 bit thấp nhất
scalar[31] &= 127     // xóa bit cao nhất
scalar[31] |=  64     // bật bit cao thứ hai
```

Tác dụng:

1. Bit cao nhất được cố định → số lần lặp của thang Montgomery là hằng số bất kể vô hướng bí mật có giá trị gì. Điều này tối quan trọng cho thời gian hằng.
2. Xóa 3 bit thấp nhất đảm bảo vô hướng là bội số của hệ số đồng bậc (cofactor = 8) → loại bỏ mọi đóng góp từ thành phần xoắn bậc nhỏ.
3. Bật bit 254 đảm bảo vô hướng ≥ 2^254 → chặn đứng một lớp tấn công nhắm vào các vô hướng yếu.

Hàm `secret_key_from_bytes` và `generate_secret_key` của chúng ta tự động áp dụng phép kẹp bit này. Bên gọi không bao giờ nhìn thấy một vô hướng chưa được kẹp bit.

### Thang Montgomery (RFC 7748 §5) {#montgomery-ladder-rfc-7748-5}

Phép nhân vô hướng `k * P` trên đường cong Montgomery sử dụng **thang Montgomery**:

```python
for each bit of k from msb to lsb:
    if bit == 0:  (X_1, X_2) = (ladder_double(X_1), ladder_add(X_1, X_2, base))
    else:         (X_1, X_2) = (ladder_add(X_1, X_2, base), ladder_double(X_2))
```

Trong thực tế, các triển khai sử dụng **hoán đổi có điều kiện** (`cswap`) để hợp nhất cả hai nhánh thành một đường thực thi thời gian hằng duy nhất. Đây là lý do khiến Curve25519 nổi tiếng là dễ triển khai một cách an toàn.

API X25519 ủy quyền phép nhân vô hướng Curve25519 cho `verum.x25519.scalar_mult`, được đăng ký trong sổ đăng ký hàm nội tại VBC và làm nền cho cả dẫn xuất khóa công khai lẫn ECDH.

### Điểm cơ sở {#base-point}

Điểm cơ sở theo RFC 7748 là `u = 9`. Việc tính `public_key(sk)` chạy thang trên điểm cơ sở:

```
public = X25519_scalar_mult(sk, BASE_POINT)
       = sk * G on Curve25519   # in Montgomery representation
```

`BASE_POINT` được công khai dưới dạng `[Byte; 32]` (biểu diễn little-endian của 9) cho bất kỳ ai cần thực hiện `sk * G` một cách tường minh — ví dụ kiểm chứng theo lô nhiều khóa công khai.

### Từ chối đầu ra toàn số không {#all-zero-output-rejection}

Khi đối tác gửi một "điểm bậc thấp" (một trong 12 điểm bậc nhỏ trên Curve25519), bí mật chung `sk * peer_pk` là **điểm toàn số không**. Điều này có thể xảy ra:

- **Vô tình** — các triển khai lỗi tạo ra khóa rác.
- **Có chủ đích xấu** — trong một số kịch bản tấn công bắt tay TLS, `all-zero shared secret` cho phép kẻ tấn công ép các khóa phiên về một giá trị đã biết.

Cả RFC 8446 §7.4.2 và RFC 7748 §6.1 đều bắt buộc từ chối bí mật chung toàn số không. Hàm `diffie_hellman` của Verum thực hiện việc này tự động và trả về `Result.Err(X25519Error.AllZeroOutput)`. Bên gọi nên coi lỗi này là một lỗi bắt tay nghiêm trọng.

### Kích thước và chuyển đổi {#sizes-and-conversions}

Cả ba kiểu đều là `[Byte; 32]` trên đường truyền:

- **Khóa bí mật**: vô hướng đã kẹp bit, các byte little-endian. Tuyệt đối không tiết lộ.
- **Khóa công khai**: tọa độ u (Montgomery-X) của `sk * G`. An toàn để gửi ở dạng rõ.
- **Bí mật chung**: tọa độ u của `sk * peer_pk`. Đưa qua HKDF trước khi dùng.

### Tính chất đóng góp — vì sao `AllZeroOutput` quan trọng {#contributory-property-why-allzerooutput-matters}

RFC 7748 quy định rằng `X25519(k, u)` **là** tọa độ u của `k * u`. Nó KHÔNG quy định liệu kết quả này có nên bị từ chối đối với các giá trị u "suy biến" hay không. RFC gọi lựa chọn này là "có tính đóng góp" (contributory) so với "không có tính đóng góp" (non-contributory):

- **Có tính đóng góp** (cách TLS 1.3 / QUIC thực hiện): từ chối đầu ra toàn số không. Yêu cầu cả hai bên đóng góp một cách không tầm thường vào bí mật.
- **Không có tính đóng góp** (cách Signal thực hiện): chấp nhận đầu ra toàn số không và dẫn xuất tiếp các khóa từ nó. Điều này cho phép một bên tham gia đơn phương quyết định bí mật chung.

Chúng ta mặc định theo hướng có tính đóng góp vì đó là điều TLS 1.3 cần. Nếu bạn cần chế độ không có tính đóng góp (Signal, một số biến thể X3DH), hãy bắt `AllZeroOutput` và tiếp tục.

---

## Cân nhắc bảo mật {#security-considerations}

`X25519.generate_secret_key()` điền một mảng cố định từ hệ điều hành. Cả hai hàm khởi tạo khóa bí mật X25519 đều xóa ba bit thấp của byte đầu tiên, xóa bit cao của byte cuối cùng và bật bit cao kế tiếp của nó. `X25519.diffie_hellman` kiểm tra toàn bộ 32 byte sau phép nhân vô hướng và trả về `X25519Error.AllZeroOutput` nếu kết quả toàn số không.

### Những gì bạn phải tự xử lý {#what-you-must-handle}

- **Lưu trữ khóa bí mật.** Các vô hướng 32 byte đã kẹp bit nhạy cảm ngang với khóa dài hạn. Hãy lưu trữ trong kho khóa an toàn; xóa sạch bộ nhớ về 0 khi hủy (xem [`core.subtle`](/vi/docs/stdlib/subtle) cho `core.subtle.zeroize.secure_zero`).
- **KDF ở tầng sau.** Không bao giờ sử dụng `X25519SharedSecret` thô làm khóa AEAD. Hãy đưa nó qua HKDF với salt và ngữ cảnh info đặc thù cho giao thức (xem [`kdf`](/vi/docs/stdlib/security/kdf)).
- **Chống phát lại (Replay).** Chỉ riêng ECDH không ngăn được tấn công phát lại. Hãy ghép nối với một nonce hoặc số thứ tự.
- **Xác thực.** ECDH tạm thời hai phía (ephemeral-ephemeral) mang lại tính bảo mật chuyển tiếp hoàn hảo NHƯNG không có xác thực. Hãy kết hợp với chữ ký (Ed25519 hoặc ML-DSA) nếu bạn cần biết chắc mình đang trao đổi với đúng đối tác.

### Chi tiết về tấn công điểm bậc thấp {#low-order-point-attack-in-detail}

Nếu đối tác gửi:

- Điểm đơn vị (`u = 0`),
- Tọa độ `y` của một điểm xoắn bậc 2, 4 hoặc 8, hoặc
- Một trong 9 tọa độ u "bậc nhỏ" cụ thể được liệt kê trong [Curve25519](https://cr.yp.to/ecdh.html),

thì `sk * peer_pk` luôn bằng điểm đơn vị, bất kể khóa bí mật của bạn là gì. Điều đó nghĩa là bí mật chung giống hệt nhau cho mọi bên tham gia — kẻ tấn công biết chính xác nó là gì.

Hàm `diffie_hellman` của chúng ta tính kết quả, đối chiếu với mẫu toàn số không và trả về `AllZeroOutput` để quá trình bắt tay thất bại một cách an toàn.

### DH không xác thực — nửa còn thiếu {#unauthenticated-dh-the-missing-half}

X25519 cung cấp **tính bí mật** (kẻ tấn công không thể biết bí mật chung) nhưng KHÔNG cung cấp **tính xác thực** (kẻ tấn công có thể giả mạo đối tác bằng tấn công xen giữa — man-in-the-middle). Các giao thức thực tế ghép ECDH với:

- **Khóa tạm thời được ký bởi chứng chỉ** (TLS 1.3 với `CertificateVerify`).
- **Khóa danh tính chia sẻ trước** (Signal, Noise).
- **TOFU / xác minh dấu vân tay** (SSH known-hosts).

Chỉ riêng nguyên thủy `X25519` là một tầng trong một ngăn xếp xác thực lớn hơn. Đừng dùng trần nó trừ khi cả hai bên đã có sẵn một kênh được xác thực.

---

## Vector kiểm thử — RFC 7748 §6.1 {#test-vectors-rfc-7748-6-1}

```
alice_sk = 77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a
alice_pk = 8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a

bob_sk   = 5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb
bob_pk   = de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f

shared = 4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742
```

Các giá trị này lấy từ RFC 7748 và đưa ra các kết quả kỳ vọng cho phép nhân vô hướng. Phép kẹp bit khả dụng có thể được kiểm thử riêng biệt.

---

## Bố cục tệp {#file-layout}

| Tệp | Vai trò |
|---|---|
| `core/security/ecc/ed25519.vr`   | Chữ ký Ed25519 thuần Verum (RFC 8032) |
| `core/security/ecc/p256.vr`      | NIST P-256 ECDH & ECDSA thuần Verum (FIPS 186-5) |
| `core/security/ecc/x25519.vr`    | Curve25519 / X25519 ECDH thang Montgomery (RFC 7748) |
| `core/security/ecc/vrf.vr`       | ECVRF-EDWARDS25519-SHA512-TAI thuần Verum theo RFC 9381 |
| `core/security/ecc/bls12_381.vr` | Phép toán nhóm BLS12-381 thuần Verum, ghép cặp optimal Ate, chữ ký IETF & ngưỡng |

## Các mô-đun liên quan {#related-modules}

- [`core.security.pq.ml_kem`](/vi/docs/stdlib/security/pq) — ghép cặp với X25519 cho lai hậu lượng tử `X25519MLKEM768`.
- [`core.security.kdf.hkdf`](/vi/docs/stdlib/security/kdf) — luôn hậu xử lý bí mật chung thông qua HKDF.
- [`core.subtle`](/vi/docs/stdlib/subtle) — `core.subtle.zeroize.secure_zero` để xóa sạch bộ nhớ vô hướng; `core.subtle.constant_time.constant_time_eq` nếu bạn so sánh các khóa công khai.
- [`core.net.tls`](/vi/docs/stdlib/net/tls/) — tiêu thụ X25519 trong `key_share` bắt tay TLS 1.3.

## Tài liệu tham khảo {#references}

- [RFC 7748 — Elliptic Curves for Security](https://datatracker.ietf.org/doc/html/rfc7748)
- [RFC 8446 §4.2.8](https://datatracker.ietf.org/doc/html/rfc8446#section-4.2.8) — `key_share` TLS 1.3
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC
- Bernstein, [Curve25519: new Diffie-Hellman speed records](https://cr.yp.to/ecdh/curve25519-20060209.pdf) (2006)
- [Dự án fiat-crypto](https://github.com/mit-plv/fiat-crypto) — nghiên cứu tổng hợp số học trường đã được kiểm chứng
- [NIST SP 800-186](https://doi.org/10.6028/NIST.SP.800-186) — Khuyến nghị cho mật mã học dựa trên logarit rời rạc

---

## ECVRF — Hàm ngẫu nhiên có thể kiểm chứng (RFC 9381) {#ecvrf-verifiable-random-function-rfc-9381}

VRF là một hàm giả ngẫu nhiên "có thể kiểm chứng": người nắm giữ khóa bí mật tạo ra một đầu ra duy nhất cho bất kỳ đầu vào nào kèm theo một *bằng chứng* (proof) về tính đúng đắn; bất kỳ ai có khóa công khai đều có thể kiểm tra bằng chứng đó. Đầu ra không thể giả mạo và có tính giả ngẫu nhiên ngay cả đối với người giữ khóa công khai.

### VRF được dùng ở đâu {#where-vrfs-are-used}

* **Bầu chọn nút dẫn đầu công bằng** — người đề xuất khối được chọn bằng VRF trên hạt giống của vòng. Quyền dẫn đầu có thể kiểm chứng được nhưng không thể đoán trước.
* **Phân bổ ngẫu nhiên (Sortition)** trong các ủy ban theo trọng số cổ phần (Algorand, drand).
* **Chống liệt kê trong DNS** — NSEC5 dùng VRF để ẩn tập hợp các bản ghi tồn tại trong vùng DNS.
* **Xổ số / phân phối VRF-NFT** — tính ngẫu nhiên trên chuỗi có thể chứng minh là công bằng.

### Bộ mã (Ciphersuite) {#ciphersuite}

`ECVRF-EDWARDS25519-SHA512-TAI` (RFC 9381 §5.5) — nhóm Edwards25519 + hàm băm SHA-512 + băm lên đường cong kiểu thử-và-tăng (try-and-increment). Đây là bộ mã ECVRF tiêu chuẩn được cung cấp bởi `core.security.ecc.vrf`.

### Kích thước trên đường truyền {#wire-sizes}

| Đối tượng | Kích thước |
|--------|------|
| Khóa bí mật (= hạt giống Ed25519) | 32 B |
| Khóa công khai | 32 B |
| Bằng chứng π (Γ‖c‖s = 32+16+32) | 80 B |
| Đầu ra β (SHA-512 của mã hóa Γ chuẩn) | 64 B |

### Tái sử dụng khóa với Ed25519 {#key-reuse-with-ed25519}

Khóa sk 32 byte **chính là** hạt giống Ed25519 từng bit một; khóa pk 32 byte **chính là** khóa công khai Ed25519 từng bit một. Sự phân tách miền đến từ thẻ bộ mã ECVRF (`0x03`) được gắn tiền tố vào mọi phép băm nội bộ, vì vậy một khóa tài khoản duy nhất phục vụ được cho cả hai giao thức mà không bị giả mạo chéo giao thức (RFC 9381 §3 xác nhận việc sử dụng kép này).

### API {#api-1}

```verum
mount core.security.ecc.vrf.{
    Ecvrf, VrfSecretKey, VrfPublicKey, VrfProof, VrfOutput,
    VrfProveResult, VrfError,
};

let sk = Ecvrf.generate_secret_key();
let pk = Ecvrf.public_key(&sk);

// Chứng minh — tất định; cùng (sk, alpha) → cùng (proof, β).
let alpha = b"synarc/proposer-election/v1/epoch=42/slot=137";
let r = Ecvrf.prove(&sk, alpha);
//  r.proof : VrfProof  (80 B)
//  r.output: VrfOutput (64 B — giả ngẫu nhiên)

// Kiểm chứng — từ chối ở chế độ nghiêm ngặt (s ≥ L, Γ ngoài đường cong, pk bậc thấp)
// biểu hiện thành kiểu lỗi VrfError.
let beta = Ecvrf.verify(&pk, alpha, &r.proof)?;
assert_eq(beta, r.output);

// Rút số trong [0, modulus) — không thiên lệch nhờ lấy mẫu loại bỏ.
let leader_index: UInt64 = Ecvrf.output_to_int_below(&beta, validator_count);
```

### Tính tất định {#determinism}

Giống như ký Ed25519, phép chứng minh ECVRF là **hoàn toàn tất định**. Không cần tính ngẫu nhiên mới tại thời điểm chứng minh. Nonce tất định được dẫn xuất từ `sk` và `alpha` thông qua SHA-512 (RFC 9381 §5.4.2.2).

### Tài liệu tham khảo {#references-1}

* [RFC 9381 — Verifiable Random Functions (VRFs)](https://www.rfc-editor.org/rfc/rfc9381.html)
* Lịch sử bản nháp IRTF CFRG — `draft-irtf-cfrg-vrf-15` (chuyển thành RFC 9381 đã sạch lỗi đính chính).

---

## BLS12-381 — chữ ký ngưỡng thân thiện với ghép cặp {#bls12-381-pairing-friendly-threshold-signatures}

BLS12-381 là đường cong elliptic thân thiện với ghép cặp được áp dụng bởi các giao thức hiện đại cần chữ ký ngắn kèm khả năng tổ hợp ngưỡng/tổng hợp: Eth2 PoS, Drand, Filecoin, Zcash Sapling/Orchard, chứng chỉ nén Algorand, Chia.

### Tóm tắt đường cong {#curve-summary}

* Trường nguyên tố 𝔽_p với p ≈ 2³⁸¹ (mức bảo mật cổ điển ~128-bit).
* G1: nhóm con bậc nguyên tố của E(𝔽_p) có bậc r ≈ 2²⁵⁵. Điểm nén: **48 B**.
* G2: nhóm con bậc nguyên tố của E'(𝔽_p²) có cùng bậc r. Điểm nén: **96 B**.
* GT: các căn bậc r của đơn vị trong 𝔽_p¹². Đích ghép cặp. **576 B** (12 × 48 B).
* Phép ghép cặp e: G1 × G2 → GT (optimal-Ate, vòng lặp Miller ~64-bit).

### Hai bộ mã {#two-ciphersuites}

```verum
public type BlsCipherSuite is
    | MinPk     // khóa công khai G1 (48 B), chữ ký G2 (96 B) — mặc định Eth2 / Drand
    | MinSig;   // khóa công khai G2 (96 B), chữ ký G1 (48 B) — Filecoin StorageMarket
```

Bản nháp IETF cố định cả hai. `MinPk` là chuẩn cho đồng thuận BFT trình xác thực dùng chữ ký ngưỡng + đa chữ ký (mọi chuỗi tập trình xác thực hiện đại đều dùng nó). `MinSig` là chuẩn ở những nơi chữ ký riêng lẻ chiếm ưu thế.

Trộn lẫn các bộ mã trong cùng một phép tổng hợp sẽ phát sinh `BlsError.AggregateMismatch` tại runtime — quy tắc cốt lõi giúp ngăn chặn hầu hết các lỗi BLS trong thực tế sản xuất.

### Bề mặt API {#api-surface-2}

```verum
mount core.security.ecc.bls12_381.{
    BlsCipherSuite, G1Point, G2Point, GTElement, Scalar,
    BlsSecretKey, BlsPublicKey, BlsSignature, BlsProofOfPossession,
    BlsError,
    pairing, multi_pairing,
    aggregate_signatures, aggregate_public_keys,
    aggregate_verify, fast_aggregate_verify,
    threshold_combine, ThresholdId, ThresholdShare,
};

// Sinh khóa.
let sk = BlsSecretKey.generate();                       // CSPRNG
let pk = sk.public_key(BlsCipherSuite.MinPk);

// Ký + kiểm chứng.
let sig = sk.sign(BlsCipherSuite.MinPk, b"message");
sig.verify(&pk, b"message")?;

// Đa chữ ký (mọi người ký cùng một thông điệp m). Cần PoP trước.
let pop  = sk.prove_possession(BlsCipherSuite.MinPk);
pk.verify_possession(&pop)?;
let sigs: List<BlsSignature> = [sig1, sig2, sig3];
let pks:  List<BlsPublicKey> = [pk1, pk2, pk3];
let agg_sig = aggregate_signatures(&sigs)?;
let agg_pk  = aggregate_public_keys(&pks)?;
fast_aggregate_verify(&pks, b"message", &agg_sig)?;

// Aggregate-verify (mỗi người ký có thông điệp riêng).
aggregate_verify(&public_keys, &messages, &agg_sig)?;
```

### `BlsError` {#blserror}

```verum
public type BlsError is
    | InvalidPoint(Text)
    | InvalidScalar
    | InvalidPublicKey
    | InvalidSignature(Text)
    | VerificationFailed
    | AggregateMismatch(Text)
    | ThresholdRebuildFailed(Text)
    | BackendNotReady;
```

`BlsError` triển khai `Display`, `Debug`, `PartialEq`, và `Eq`, cho phép khẳng định bằng trực tiếp (`==` / `!=`) và chẩn đoán có định dạng trên toàn bộ tám biến thể lỗi.

### Ngưỡng (t-trên-n Shamir) {#threshold-t-of-n-shamir}

```verum
let share_sig = ThresholdShare.sign(
    &my_share_scalar,
    BlsCipherSuite.MinPk,
    ThresholdId { value: 7 },
    b"epoch-boundary-block-hash",
);

// Kết hợp ≥ t phần chia thành một chữ ký đầy đủ dưới khóa công khai nhóm.
// Nội suy Lagrange trong 𝔽_r trên các ID phần chia phân biệt.
let group_sig = threshold_combine(&shares, threshold)?;
```

### Băm lên đường cong (Hash-to-curve) {#hash-to-curve}

`G1Point.hash_to_curve(msg, dst)` và `G2Point.hash_to_curve(msg, dst)` triển khai RFC 9380 §8.8.{1,2}: SSWU + XMD:SHA-256. Các thẻ DST được cố định bởi `BlsCipherSuite.dst()` theo bản nháp IETF §4.2.3.

### Triển khai thuần Verum {#pure-verum-implementation}

`core/security/ecc/bls12_381.vr` là một triển khai hoàn chỉnh **100% thuần Verum** với không FFI, không lớp đệm C/C++ và không có hàm nội tại chưa đăng ký:

- **Số học trường & tháp mở rộng**: Số học Montgomery CIOS dùng limb 32-bit trên `UInt64` (12 limb cho `F_p`, 8 limb cho `F_r`) và toàn bộ tháp mở rộng `F_{p^2} -> F_{p^6} -> F_{p^12}`.
- **Quy tắc nhóm & kiểm tra nhóm con**: Công thức cộng xạ ảnh đầy đủ `E_1` / `E_2`, kiểm tra thành viên nhóm con `G1` / `G2` nhanh và băm lên đường cong RFC 9380 SSWU với ánh xạ đẳng cấu 11-isogeny / 3-isogeny và khử hệ số đồng bậc.
- **Ghép cặp & chữ ký**: Phép ghép cặp optimal Ate (`pairing`) và đa ghép cặp (`multi_pairing`) với lũy thừa cuối cùng tối ưu, ký/kiểm chứng BLS theo IETF draft-05, bằng chứng sở hữu (`prove_possession` / `verify_possession`), tổng hợp chữ ký & khóa công khai, và khôi phục ngưỡng Shamir `t`-trên-`n` (`threshold_combine`).
- **Thực thi nguyên bản AOT Tầng 1**: Giải nén điểm (`G1Point.from_compressed` / `G2Point.from_compressed`), ghép cặp optimal Ate, đa ghép cặp và tính song tuyến thực thi nguyên bản ở AOT Tầng 1 cũng như Tầng 0, với không phụ thuộc libc ngoài OS ABI đã được tài liệu hóa.

### Tài liệu tham khảo {#references-2}

* [draft-irtf-cfrg-bls-signature-05](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bls-signature/) — Chữ ký BLS IETF
* [draft-irtf-cfrg-pairing-friendly-curves-11](https://datatracker.ietf.org/doc/draft-irtf-cfrg-pairing-friendly-curves/) — Cố định tham số BLS12-381
* [RFC 9380](https://www.rfc-editor.org/rfc/rfc9380.html) — Băm lên đường cong Elliptic
* Bowe, "[BLS12-381: New zk-SNARK Elliptic Curve Construction](https://electriccoin.co/blog/new-snark-curve/)" (2017)
* Boneh, Drijvers, Neven, "[Compact Multi-Signatures for Smaller Blockchains](https://eprint.iacr.org/2018/483)" (2018) — kỹ thuật chống khóa giả mạo (anti-rogue-key)
