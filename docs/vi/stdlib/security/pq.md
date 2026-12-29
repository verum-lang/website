---
sidebar_position: 8
title: "pq — hậu lượng tử (ML-KEM, ML-DSA, SPHINCS+)"
description: "NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — đóng gói khóa (KEM) và chữ ký số hậu lượng tử."
status: partial
status_detail: "Ring 5 (miền ứng dụng). Các triển khai bằng Verum thuần túy cho FIPS 203 ML-KEM, FIPS 204 ML-DSA và FIPS 205 SLH-DSA; core-tests/security/pq/{ml_kem, ml_dsa, sphincs_plus} đạt dưới trình thông dịch, với mức tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/security/pq"
canonicalSha256: "e87139fb525454db"
slug: "/vi/docs/stdlib/security/pq"
---

# `core.security.pq` — mật mã học hậu lượng tử {#core-security-pq-post-quantum-cryptography}

**Ring 5 (`domain`) — Đóng gói khóa và chữ ký số hậu lượng tử NIST bằng Verum thuần túy**

:::info{title="Hiện thực bằng Verum thuần túy"}

Cả ba chuẩn hậu lượng tử của NIST—**ML-KEM** (FIPS 203), **ML-DSA** (FIPS 204),
và **SLH-DSA / SPHINCS+** (FIPS 205, đầy đủ 12 bộ tham số SHA-2 và SHAKE)—đều được
hiện thực trực tiếp bằng Verum thuần túy trong `core/security/pq/` trên các mô-đun
SHA-2, SHA-3, SHAKE và CSPRNG của Verum, không có lớp đệm C/C++ nào và không có
intrinsic thời gian chạy chưa đăng ký nào.

:::


## Bắt đầu nhanh {#quick-start}

Chạy vòng khép kín tạo khóa, đóng gói khóa và mở gói khóa FIPS 203 ML-KEM-768 tất định bằng Verum thuần túy:

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,
    ml_kem_keygen_internal,
    ml_kem_encapsulate_internal,
    ml_kem_decapsulate,
};

fn main() {
    let d: [Byte; 32] = [0x11 as Byte; 32];
    let z: [Byte; 32] = [0x22 as Byte; 32];
    let m: [Byte; 32] = [0x33 as Byte; 32];

    let kp = ml_kem_keygen_internal(MlKemVariant.MlKem768, &d, &z).unwrap();
    let enc = ml_kem_encapsulate_internal(MlKemVariant.MlKem768, kp.public_key.as_slice(), &m).unwrap();
    let shared = ml_kem_decapsulate(MlKemVariant.MlKem768, kp.secret_key.as_slice(), enc.ciphertext.as_slice()).unwrap();

    assert_eq(shared.len(), 32);
    assert_eq(shared, enc.shared_secret);
    print(f"ml-kem-768 ok: pk={kp.public_key.len()}B, ct={enc.ciphertext.len()}B, ss={shared.len()}B\n");
}
```

## Tại sao cần hậu lượng tử ngay bây giờ? {#why-post-quantum-now}

Mật mã khóa công khai cổ điển (RSA, ECDH, ECDSA) được bảo vệ bởi
độ khó của bài toán phân tích thừa số nguyên và logarit rời rạc.
**Thuật toán Shor**, khi chạy trên một máy tính lượng tử đủ lớn,
sẽ giải cả hai bài toán đó trong thời gian đa thức. Hiện nay chưa có máy tính lượng tử nào như vậy
tồn tại, nhưng:

- "Ghi lại ngay, giải mã sau" — kẻ tấn công ghi lại các phiên bắt tay TLS
  hôm nay có thể giải mã chúng khi máy tính lượng tử xuất hiện.
  Dữ liệu có thời hạn bảo mật dài (hồ sơ y tế, bí mật quốc gia)
  đã gặp rủi ro *ngay hôm nay*.
- NIST đã hoàn thiện ba chuẩn PQ vào tháng 8 năm 2024. Các trình duyệt và
  CDN lớn đã triển khai chúng trên môi trường sản xuất:
  - Chrome 131+ (mặc định X25519MLKEM768).
  - Cloudflare (triển khai rộng rãi trên lưu lượng HTTPS).
  - Apple iMessage (triển khai PQ3).

Verum cung cấp sẵn cả ba chuẩn PQ của NIST được hoàn thiện vào tháng 8 năm 2024:

| Chuẩn | Mục đích | Vai trò |
|---|---|---|
| **FIPS 203 — ML-KEM** (Module-Lattice KEM, tiền thân Kyber) | Cơ chế Đóng gói Khóa (KEM) | Thay thế ECDH cổ điển / kết hợp lai |
| **FIPS 204 — ML-DSA** (Module-Lattice DSA, tiền thân Dilithium) | Chữ ký Số | Thay thế RSA / ECDSA cổ điển |
| **FIPS 205 — SLH-DSA** (Stateless Hash-based DSA, tiền thân SPHINCS+) | Chữ ký Số | Biện pháp dự phòng chống phá vỡ cấu trúc đại số của ML-DSA — độ an toàn chỉ dựa trên tính kháng va chạm hàm băm |

## Khi nào tôi cần mật mã PQ? {#when-do-i-need-pq-crypto}

Ngay bây giờ, đối với các giao thức cần bảo vệ trước tấn công ghi lại ngay,
giải mã sau: hãy lắp ghép một trao đổi khóa **lai** `X25519 + ML-KEM-768`
bằng `core.security.ecc.x25519`, `core.security.pq.ml_kem` và
`core.security.kdf.hkdf` (lưu ý: `core.net.tls` / `core.net.tls13`
hiện thương lượng `X25519` và `Secp256r1` cổ điển và chưa nối
`X25519MLKEM768` vào quá trình bắt tay TLS 1.3).

Lai có nghĩa là: chạy đồng thời X25519 VÀ ML-KEM-768, kết hợp
hai bí mật chia sẻ thông qua HKDF. An toàn miễn là MỘT TRONG HAI lược đồ còn đứng vững —
bảo vệ hai lớp chống lại cả hai rủi ro:

- Sự sụp đổ cổ điển của ML-KEM (lược đồ PQ mới hơn, ít được nghiên cứu hơn).
- Sự sụp đổ lượng tử của X25519 (mối đe dọa dài hạn).

Đối với chữ ký trên chứng chỉ / bản cập nhật phần mềm: hệ sinh thái
vẫn đang chuyển đổi. ML-DSA đã được FIPS phê duyệt nhưng hiện có rất ít chuỗi X.509
sử dụng nó (nén / kích thước chứng chỉ là trở ngại triển khai).
Hãy dùng nó cho xác thực nội bộ giữa các dịch vụ nơi bạn
kiểm soát cả hai đầu; trì hoãn cho PKI công cộng cho đến khi hệ sinh thái CA bắt kịp.

## Kiến trúc: Verum thuần túy {#architecture-pure-verum}

Cả ba mô-đun hậu lượng tử đều được hiện thực trực tiếp bằng Verum thuần túy, không có
tầng trung gian C/C++ và không có phụ thuộc FFI bên ngoài:

- `core/security/pq/ml_kem.vr` — FIPS 203 ML-KEM-512/768/1024 với số học đa thức NTT trên `core.hash.crypto.sha3` (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`) và `core.random.secure`.
- `core/security/pq/ml_dsa.vr` — FIPS 204 ML-DSA-44/65/87 với số học NTT, lấy mẫu loại bỏ (rejection sampling), ký có trộn ngẫu nhiên / tất định và ký/xác minh gắn ngữ cảnh.
- `core/security/pq/sphincs_plus.vr` — FIPS 205 SLH-DSA trên đầy đủ 12 bộ tham số (SHA-2 và SHAKE, `s`/`f`) dùng cấu trúc treehash lặp chặt chẽ, không đệ quy.

---

## ML-KEM — `core.security.pq.ml_kem` {#ml-kem-core-security-pq-mlkem}

### ML-KEM là gì? {#what-is-ml-kem}

Một **Cơ chế Đóng gói Khóa** (KEM) là một biến thể hai thông điệp của
mã hóa khóa công khai:

```
        Alice                          Bob
   ┌──────────────┐               ┌────────────────┐
   │ (pk_A, sk_A) │ ─── pk_A ───▶ │ encapsulate    │
   └──────────────┘               │   dùng pk_A,   │
                                  │   tạo ra       │
                                  │     (ct, ss)   │
                                  └────────┬───────┘
         ◀───────── ct ────────────────────┘
   ┌──────────────┐
   │ decapsulate  │
   │  dùng sk_A,  │
   │  khôi phục ss│
   └──────────────┘
```

`ss` là bí mật chia sẻ (32 byte đối với ML-KEM). Sau một vòng gửi
PK và một vòng gửi CT, cả hai bên đều có `ss`. Khác với ECDH, cơ chế này
bất đối xứng — chỉ người nắm giữ `sk_A` mới có thể giải đóng gói.

### Các bộ tham số {#parameter-sets}

FIPS 203 §8 định nghĩa ba bộ tham số:

| Biến thể | Cấp NIST | Độ an toàn | PK | SK | CT | Sử dụng |
|---|---|---|---|---|---|---|
| ML-KEM-512 | Cấp 1 | ~128-bit | 800 B | 1632 B | 768 B | Giới hạn kích thước |
| ML-KEM-768 | Cấp 3 | ~192-bit | 1184 B | 2400 B | 1088 B | **Mặc định khuyến nghị** (TLS) |
| ML-KEM-1024 | Cấp 5 | ~256-bit | 1568 B | 3168 B | 1568 B | Biên độ an toàn cao |

Lược đồ lai TLS 1.3 / QUIC `X25519MLKEM768` sử dụng biến thể ở giữa
vì nó cân bằng giữa biên độ an toàn và băng thông bắt tay.

### API {#api}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,       // MlKem512 | MlKem768 | MlKem1024
    PqError,
    MlKemKeyPair,
    MlKemEncapsulation,
    // Hằng số độ dài
    ML_KEM_SHARED_SECRET_LEN,        // 32
    ML_KEM_512_PK_LEN,   ML_KEM_512_SK_LEN,   ML_KEM_512_CT_LEN,
    ML_KEM_768_PK_LEN,   ML_KEM_768_SK_LEN,   ML_KEM_768_CT_LEN,
    ML_KEM_1024_PK_LEN,  ML_KEM_1024_SK_LEN,  ML_KEM_1024_CT_LEN,
    // Các thao tác
    ml_kem_keygen,
    ml_kem_encapsulate,
    ml_kem_decapsulate,
};

public type MlKemKeyPair is {
    public variant: MlKemVariant,
    public public_key: List<Byte>,    // độ dài = variant.public_key_len()
    public secret_key: List<Byte>,    // độ dài = variant.secret_key_len()
};

public type MlKemEncapsulation is {
    public variant: MlKemVariant,
    public ciphertext: List<Byte>,    // độ dài = variant.ciphertext_len()
    public shared_secret: List<Byte>, // độ dài luôn bằng 32
};

public fn ml_kem_keygen(variant: MlKemVariant) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate(variant: MlKemVariant, public_key: &[Byte]) -> Result<MlKemEncapsulation, PqError>;
public fn ml_kem_decapsulate(variant: MlKemVariant, secret_key: &[Byte], ciphertext: &[Byte]) -> Result<List<Byte>, PqError>;
// Các điểm vào nội bộ FIPS 203 tất định (cho kiểm thử đáp án biết trước):
public fn ml_kem_keygen_internal(variant: MlKemVariant, d: &[Byte; 32], z: &[Byte; 32]) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate_internal(variant: MlKemVariant, public_key: &[Byte], m: &[Byte; 32]) -> Result<MlKemEncapsulation, PqError>;
```

Các phương thức trợ giúp trên biến thể:

```verum
implement MlKemVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn ciphertext_len(&self) -> Int;
    public fn shared_secret_len(&self) -> Int;   // luôn là 32
}
```

### Lỗi {#errors}

```verum
public type PqError is
    | InvalidKeyLength { public expected: Int, public actual: Int }
    | InvalidCiphertextLength { public expected: Int, public actual: Int }
    | RngFailed
    | BackendUnavailable
    | DecapsulationFailure;     // hiếm gặp — chỉ dành cho đầu vào sai định dạng
```

Lưu ý: trong các triển khai đúng đắn, **việc giải đóng gói không bao giờ thất bại đối với một
bản mã thực sự không hợp lệ**. ML-KEM đạt an toàn IND-CCA2 nhờ
biến đổi Fujisaki-Okamoto; bản mã của kẻ tấn công tạo ra một
bí mật chia sẻ "từ chối ngầm định" mang tính tất định mà bên kia sẽ
sử dụng, dẫn tới lỗi khớp xác thực ở tầng dưới thay vì
một lỗi có thể quan sát được. Điều này bảo vệ chống lại các oracle bản mã chọn trước.

### Khởi đầu nhanh — chu trình đầy đủ PQ-KEM {#quick-start-full-pq-kem-round-trip}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant, PqError, ml_kem_keygen, ml_kem_encapsulate, ml_kem_decapsulate,
};

fn example() -> Result<(), PqError> {
    let v = MlKemVariant.MlKem768;

    // 1. Alice tạo một cặp khóa.
    let alice = ml_kem_keygen(v)?;

    // 2. Alice công bố alice.public_key; Bob lấy nó về.
    // … đường truyền …

    // 3. Bob đóng gói dựa trên PK của Alice.
    //    Anh ấy nhận được: một bản mã để gửi đi, và một bí mật chia sẻ để giữ lại.
    let bob_enc = ml_kem_encapsulate(v, &alice.public_key)?;
    let bob_shared = &bob_enc.shared_secret;
    // … gửi bob_enc.ciphertext cho Alice …

    // 4. Alice giải đóng gói bằng khóa bí mật của mình.
    let alice_shared = ml_kem_decapsulate(v, &alice.secret_key, &bob_enc.ciphertext)?;

    // alice_shared == bob_shared
    assert_eq(alice_shared.as_slice(), bob_shared.as_slice());
    Result.Ok(())
}
```

### Trao đổi khóa lai PQ với X25519 {#pq-hybrid-kex-with-x25519}

Mẫu chuẩn mực của TLS 1.3 / QUIC:

```verum
mount core.security.ecc.x25519.{X25519};
mount core.security.pq.ml_kem.{MlKemVariant, ml_kem_keygen, ml_kem_encapsulate};
mount core.security.kdf.hkdf.{hkdf_sha256};

// Client quảng bá CẢ phần chia sẻ cổ điển lẫn phần chia sẻ PQ.
let ecdh_sk = X25519.generate_secret_key();
let ecdh_pk = X25519.public_key(&ecdh_sk);
let pq_kp   = ml_kem_keygen(MlKemVariant.MlKem768)?;

// `key_share` của client gửi trên đường truyền = ecdh_pk || pq_kp.public_key

// Server nhận, đóng gói, gửi lại cả hai phần chia sẻ:
let ecdh_ss = X25519.diffie_hellman(&server_ecdh_sk, &ecdh_pk)?;
let pq_enc  = ml_kem_encapsulate(MlKemVariant.MlKem768, &pq_kp.public_key)?;

// Kết hợp: bí mật chia sẻ "lai" là ecdh_ss || pq_ss, sau đó chạy qua HKDF.
let mut combined: List<Byte> = List.with_capacity(64);
for b in &ecdh_ss[..] { combined.push(*b); }
for b in pq_enc.shared_secret.as_slice() { combined.push(*b); }

let mut session_key: List<Byte> = List.with_capacity(32);
hkdf_sha256(b"x25519mlkem768", combined.as_slice(), b"session", 32, &mut session_key)?;
```

Các ứng dụng cần thỏa thuận khóa hậu lượng tử lai có thể nối trực tiếp
cấu trúc lắp ghép này qua `X25519`, `ml_kem` và `hkdf_sha256` (các
phiên bắt tay TLS 1.3 tích hợp trong `core.net.tls` hiện thương lượng
`X25519` và `Secp256r1`).

---

## ML-DSA — `core.security.pq.ml_dsa` {#ml-dsa-core-security-pq-mldsa}

### ML-DSA là gì? {#what-is-ml-dsa}

Một lược đồ chữ ký số. Alice ký một thông điệp bằng khóa bí mật
của mình; bất kỳ ai giữ khóa công khai của cô đều có thể xác minh chữ ký. Khác với
ECDH/ML-KEM (bí mật chia sẻ giữa hai bên), chữ ký có
*tính khả xác minh công khai*.

### Các bộ tham số {#parameter-sets-1}

FIPS 204 §3.6:

| Biến thể | Cấp NIST | Độ an toàn | PK | SK | Sig | Sử dụng |
|---|---|---|---|---|---|---|
| ML-DSA-44 | Cấp 2 | ~128-bit | 1312 B | 2560 B | 2420 B | Giới hạn kích thước |
| ML-DSA-65 | Cấp 3 | ~192-bit | 1952 B | 4032 B | 3309 B | **Mặc định khuyến nghị** |
| ML-DSA-87 | Cấp 5 | ~256-bit | 2592 B | 4896 B | 4627 B | Biên độ an toàn cao |

Chữ ký lớn hơn nhiều so với cổ điển (chữ ký ECDSA P-256 = 64
byte). Chuỗi chứng chỉ tạo ra chi phí băng thông đáng kể — đây
là rào cản triển khai chính trong PKI công cộng hiện nay.

### API {#api-1}

```verum
mount core.security.pq.ml_dsa.{
    MlDsaVariant,       // MlDsa44 | MlDsa65 | MlDsa87
    MlDsaKeyPair,
    MlDsaSignature,
    // Hằng số
    ML_DSA_44_PK_LEN,   ML_DSA_44_SK_LEN,   ML_DSA_44_SIG_LEN,
    ML_DSA_65_PK_LEN,   ML_DSA_65_SK_LEN,   ML_DSA_65_SIG_LEN,
    ML_DSA_87_PK_LEN,   ML_DSA_87_SK_LEN,   ML_DSA_87_SIG_LEN,
    // Các thao tác
    ml_dsa_keygen,
    ml_dsa_sign,
    ml_dsa_sign_deterministic,
    ml_dsa_sign_with_context,
    ml_dsa_verify,
    ml_dsa_verify_with_context,
};

public type MlDsaKeyPair is {
    public variant: MlDsaVariant,
    public public_key: List<Byte>,
    public secret_key: List<Byte>,
};

public type MlDsaSignature is {
    public variant: MlDsaVariant,
    public bytes: List<Byte>,
};

public fn ml_dsa_keygen(variant: MlDsaVariant) -> Result<MlDsaKeyPair, PqError>;
public fn ml_dsa_sign(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_deterministic(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_with_context(
    variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte], ctx: &[Byte],
) -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_verify(variant: MlDsaVariant, public_key: &[Byte],
                     message: &[Byte], signature: &[Byte]) -> Result<Bool, PqError>;
public fn ml_dsa_verify_with_context(
    variant: MlDsaVariant, public_key: &[Byte],
    message: &[Byte], ctx: &[Byte], signature: &[Byte],
) -> Result<Bool, PqError>;
```

Lưu ý `ml_dsa_verify` trả về `Result<Bool, PqError>`:

- `Result.Ok(true)` — chữ ký hợp lệ.
- `Result.Ok(false)` — chữ ký không hợp lệ (bao gồm sai độ dài chữ ký hoặc ngữ cảnh dài quá 255 byte).
- `Result.Err(PqError.InvalidKeyLength { ... })` — sai độ dài khóa công khai.

### Ví dụ nhanh {#quick-example}

```verum
mount core.security.pq.PqError;
mount core.security.pq.ml_dsa.{MlDsaVariant, ml_dsa_keygen, ml_dsa_sign, ml_dsa_verify};

fn example() -> Result<(), PqError> {
    let v = MlDsaVariant.MlDsa65;

    // Bên ký
    let kp = ml_dsa_keygen(v)?;
    let message = b"release binary sha256: ...";
    let sig = ml_dsa_sign(v, &kp.secret_key, message)?;

    // Bên xác minh (bên tách biệt, đã nắm giữ kp.public_key)
    let ok = ml_dsa_verify(v, &kp.public_key, message, &sig.bytes)?;
    assert_eq(ok, true);
    Result.Ok(())
}
```

### Ký có trộn ngẫu nhiên {#hedged-signing}

FIPS 204 §6 định nghĩa cả chữ ký **tất định** (deterministic) và chữ ký **có trộn ngẫu nhiên** (hedged).
`ml_dsa_sign` của Verum dùng ký có trộn ngẫu nhiên: mỗi
chữ ký lấy mẫu ngẫu nhiên mới từ CSPRNG thời gian chạy,
kết hợp với giá trị băm của thông điệp. Điều này phòng vệ trước các
tấn công chèn lỗi (fault-injection) vào chữ ký tất định trong khi vẫn giữ nguyên các
thuộc tính bảo mật của cả hai chế độ.

---

## SPHINCS+ — `core.security.pq.sphincs_plus` {#sphincs-core-security-pq-sphincsplus}

### SPHINCS+ là gì {#what-is-sphincs}

Một lược đồ chữ ký số *dựa trên hàm băm không trạng thái*. Độ an toàn dựa
trên **tính kháng va chạm + tính kháng tiền ảnh thứ hai** của
hàm băm nền tảng — và không gì khác. Không cấu trúc
đại số, không giả định dàn, không bài toán lý thuyết số.

Điều này biến SPHINCS+ thành lựa chọn PQ bảo thủ nhất hiện có:
các thuật toán lượng tử đã biết (biến thể của Grover và Brassard) giới hạn
cuộc tấn công ở hệ số công việc tổng quát O(2^(n/2)), vốn là cùng một
mức sàn mà mọi phần tử nguyên thủy dựa trên hàm băm đều đối mặt. Nếu phân tích mật mã dàn
tiến triển nhanh hơn dự kiến và ML-DSA bị bẻ gãy, SPHINCS+ là
phương án dự phòng không dùng chung mô hình lỗi đó.

### Đánh đổi so với ML-DSA {#trade-offs-vs-ml-dsa}

| Thuộc tính | SPHINCS+ | ML-DSA |
|---|---|---|
| Khóa công khai | 32–64 B | 1.3–2.6 KB |
| Khóa bí mật | 64–128 B | 2.5–4.9 KB |
| Chữ ký | 7.8–49.9 KB | 2.4–4.6 KB |
| Thông lượng ký | chậm (~3–100 ms) | nhanh (~0.5–2 ms) |
| Thông lượng xác minh | nhanh (~30–200 µs) | nhanh (~50–200 µs) |
| Giả định bảo mật | chỉ kháng va chạm hàm băm | dàn (M-LWE / M-SIS) |

Hầu hết các triển khai sản xuất dùng ML-DSA làm chữ ký chính
và SPHINCS+ làm lớp dự phòng — ví dụ, chứng chỉ lai X.509
ký chéo bằng cả hai lược đồ. Ứng dụng được phép
tin cậy phần hợp; kẻ tấn công buộc phải phá vỡ cả hai.

### Mười hai bộ tham số {#twelve-parameter-sets}

Mười hai bộ tham số được chuẩn hóa (FIPS 205 §10.1 Bảng 2):

* **Họ hàm băm** — SHA-2 hoặc SHAKE.
* **Mức bảo mật** — 128 / 192 / 256 bit PQ.
* **Biến thể** — `s` (chữ ký nhỏ, ký chậm hơn) hoặc `f` (ký nhanh, chữ ký lớn hơn).

```verum
public type SphincsPlusVariant is
    | SlhDsaSha2_128s | SlhDsaSha2_128f
    | SlhDsaSha2_192s | SlhDsaSha2_192f
    | SlhDsaSha2_256s | SlhDsaSha2_256f
    | SlhDsaShake_128s | SlhDsaShake_128f
    | SlhDsaShake_192s | SlhDsaShake_192f
    | SlhDsaShake_256s | SlhDsaShake_256f;
```

Các hàm truy xuất kích thước theo từng biến thể tương tự như ML-DSA:

```verum
implement SphincsPlusVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn signature_len(&self) -> Int;
    public fn nist_category(&self) -> Int;     // 1, 3 hoặc 5
    public fn is_fast(&self) -> Bool;          // true đối với các biến thể `f`
}
```

### API {#api-2}

```verum
mount core.security.pq.sphincs_plus.{
    SphincsPlusVariant, SphincsPlusKeyPair, SphincsPlusSignature,
    slh_dsa_keygen, slh_dsa_sign, slh_dsa_verify,
};

let kp = slh_dsa_keygen(SphincsPlusVariant.SlhDsaSha2_128s)?;
let sig = slh_dsa_sign(kp.variant, &kp.secret_key, b"message")?;
let ok = slh_dsa_verify(sig.variant, &kp.public_key, b"message", &sig.bytes)?;
assert(ok);
```

### Ký có trộn ngẫu nhiên (mặc định) {#hedged-signing-default}

`slh_dsa_sign` là ký có trộn ngẫu nhiên theo FIPS 205 Alg. 19/22: tính
ngẫu nhiên `n`-byte mới (`opt_rand`) được lấy từ `core.random.secure.secure_random_bytes(n)`
và đưa trực tiếp vào `PRF_msg(SK.prf, opt_rand, M')`. Nếu CSPRNG trả về
ít hơn `n` byte, hàm sẽ lùi về `PK.seed` (chế độ tất định) — chữ ký
vẫn hợp lệ; tổn thất duy nhất là khả năng chống chèn lỗi. Các điểm vào
tất định (`slh_dsa_sign_deterministic`) và gắn ngữ cảnh
(`slh_dsa_sign_with_context` / `slh_dsa_verify_with_context`) cũng được
xuất ra.

### Khi nào chọn biến thể nào {#when-to-choose-which-variant}

| Kịch bản | Khuyến nghị |
|---|---|
| Ngân sách pubkey trên chuỗi nhỏ; ký một lần | `SlhDsaSha2_128s` |
| Ký nhanh cho luồng ghi log thông lượng cao | `SlhDsaSha2_128f` |
| Mức sàn PQ 256-bit cao nhất; ký một lần xác minh nhiều lần | `SlhDsaSha2_256s` |
| Ngăn xếp mật mã toàn bộ SHAKE | `SlhDsaShake_*` tương ứng |

---

## Các lưu ý về bảo mật {#security-considerations}

### Từ chối ngầm định trong ML-KEM {#implicit-rejection-in-ml-kem}

Hàm `decapsulate` của ML-KEM **không bao giờ** trả về lỗi "bản mã
không hợp lệ" rõ ràng cho một đầu vào đúng định dạng và đúng độ dài.
Kẻ tấn công gửi một bản mã rác sẽ nhận lại một
bí mật chia sẻ tất định — cụ thể là `Hash(sk, ct)` — mà
chúng không thể dự đoán nếu không có sk.

Đây là tính chất then chốt của biến đổi Fujisaki-Okamoto: việc sử dụng
bí mật chia sẻ "sai" ở tầng dưới sẽ dẫn tới lỗi xác thực
rất xa khâu giải đóng gói, khiến kẻ tấn công không thu được thông tin gì.

Giao thức của bạn phải tiếp tục sử dụng bí mật chia sẻ trả về và
để quá trình xác thực AEAD bình thường thất bại. **Không được** xử lý
đặc biệt cho bản mã "có vẻ sai" bằng cách từ chối sớm — điều đó làm rò rỉ
thông tin.

### Lưu trữ khóa {#key-storage}

- Khóa bí mật ML-KEM có kích thước 1.6–3.2 KiB — không phải một giá trị đặc duy nhất như
  số vô hướng ECDH 32-byte. Hãy lưu trữ chúng cẩn thận; không hoán đổi các mảnh
  với khóa khác.
- Khóa bí mật ML-DSA có kích thước 2.5–4.9 KiB.
- Xóa sạch bộ nhớ khi hủy (drop); ưu tiên kho khóa phần cứng cho các khóa dài hạn.

### Kênh kề {#side-channels}

- Cả ba lược đồ đều được hiện thực bằng Verum thuần túy với kỷ luật thời gian
  hằng số; các phép toán dàn và cây băm tránh rẽ nhánh dựa trên bit bí mật.
- Phép nhân đa thức (đường nóng) dùng biến đổi lý thuyết số
  (NTT) vốn có tính thời gian hằng số tự nhiên.
- Không dùng bảng tra cứu được đánh chỉ mục bởi các bit bí mật.

### Kết hợp lai với cổ điển — khuyến nghị {#hybrid-with-classical-recommended}

Không lược đồ PQ nào có được hàng thập kỷ kiểm chứng phân tích mật mã
như RSA / ECC. Đồng thuận của cộng đồng (NIST, IETF, Chrome,
Cloudflare, …) là triển khai **lược đồ lai** trong tương lai gần.
Ngay cả khi một lỗ hổng của ML-KEM bị phát hiện, nhánh X25519 cổ điển
vẫn giữ cho phiên bắt tay an toàn.

Hãy lắp ghép `X25519` + `ml_kem` + `hkdf_sha256` bất cứ khi nào một giao
thức yêu cầu trao đổi khóa lai (`core.net.tls` hiện thương lượng `X25519`
và `Secp256r1` cổ điển).

### Phát lại chữ ký {#signature-replay}

ML-DSA cung cấp *tính chống chối bỏ* về việc ai đã ký một thông điệp nhưng KHÔNG
chống phát lại (replay). Hãy luôn đưa một định danh duy nhất (nonce,
dấu thời gian, số thứ tự) vào thông điệp được ký nếu phát lại là một
mối lo ngại.

---

## Đặc tính hiệu năng {#performance-characteristics}

Cả ba lược đồ đều thực thi thông qua các triển khai NTT, SHA-2 và
SHA-3/SHAKE thuần Verum không có thư viện C bên ngoài. Các thao tác ML-KEM
đạt mức dưới một mili-giây trong mã native (chậm hơn vài lần
so với X25519 ECDH); việc ký ML-DSA có độ trễ biến thiên do
vòng lặp lấy mẫu loại bỏ; các biến thể SLH-DSA `f` tối ưu hóa độ trễ khi ký
để đổi lấy chữ ký lớn hơn, trong khi các biến thể `s` tối thiểu hóa
kích thước chữ ký.

## Vector kiểm thử {#test-vectors}

Các vector kiểm thử đáp án biết trước NIST ACVP bao phủ ML-KEM, ML-DSA và
SLH-DSA:

- [NIST ACVP post-quantum cryptography](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program/post-quantum-cryptography)

Các thư mục kiểm thử tuân thủ nằm dưới `core-tests/security/pq/ml_kem`,
`core-tests/security/pq/ml_dsa` và `core-tests/security/pq/sphincs_plus`
(đạt dưới trình thông dịch; mức tương đương AOT gốc được theo dõi riêng).

---

## Bố cục tệp {#file-layout}

| Tệp | Vai trò |
|---|---|
| `core/security/pq/ml_kem.vr`       | ML-KEM-512/768/1024 |
| `core/security/pq/ml_dsa.vr`       | ML-DSA-44/65/87 |
| `core/security/pq/sphincs_plus.vr` | SLH-DSA-{SHA2,SHAKE}-{128,192,256}{s,f} — 12 bộ tham số |
| `core/security/pq/mod.vr`          | Xuất lại công khai |

## Các mô-đun liên quan {#related-modules}

- [`core.security.ecc.x25519`](/vi/docs/stdlib/security/ecc) — ghép cặp
  với ML-KEM cho KEX lai PQ.
- [`core.security.kdf.hkdf`](/vi/docs/stdlib/security/kdf) — kết hợp
  các bí mật chia sẻ lai thông qua HKDF.
- [`core.net.tls`](/vi/docs/stdlib/net/tls/) — giao vận TLS 1.3 (hiện thương lượng `X25519` và `Secp256r1`).

## Tài liệu tham khảo {#references}

- [NIST FIPS 203 — ML-KEM](https://doi.org/10.6028/NIST.FIPS.203)
- [NIST FIPS 204 — ML-DSA](https://doi.org/10.6028/NIST.FIPS.204)
- [NIST FIPS 205 — SLH-DSA](https://doi.org/10.6028/NIST.FIPS.205)
- [IETF draft-ietf-tls-hybrid-design](https://datatracker.ietf.org/doc/draft-ietf-tls-hybrid-design/) — Thiết kế lai cho TLS
- [Cloudflare: The state of PQ in TLS](https://blog.cloudflare.com/pq-2024)
- Bernstein, Lange, "Post-quantum cryptography" (2017), *Nature*
