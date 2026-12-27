---
sidebar_position: 4
title: "kdf — HKDF, PBKDF2 và Argon2id"
description: "Các hàm dẫn xuất khóa — HKDF (RFC 5869), PBKDF2-HMAC (RFC 8018) và Argon2id tốn bộ nhớ (RFC 9106)."
status: unverified
status_detail: "HKDF và PBKDF2 nằm ở Ring 1.5 (nguyên thủy byte); Argon2id nằm ở Ring 5 (miền ứng dụng). Cả ba đều là các triển khai bằng Verum thuần túy có bộ kiểm thử dưới core-tests/security/kdf/* vẫn ở trạng thái chưa xác minh trong bảng kiểm kê tuân thủ."
locale: "vi"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "9bff9fbec4a55575"
slug: "/vi/docs/stdlib/security/kdf"
---

# `core.security.kdf` — các hàm dẫn xuất khóa {#core-security-kdf-key-derivation-functions}

**Ring 1.5 (`hkdf`, `pbkdf2`) / Ring 5 (`argon2`) — Các hàm dẫn xuất khóa và kéo giãn mật khẩu bằng Verum thuần túy**

| Mô-đun con | Chuẩn | Ring | Entropy đầu vào | Công dụng điển hình |
|---|---|---|---|---|
| `core.security.kdf.hkdf` | RFC 5869 | Ring 1.5 | IKM entropy cao (ECDH, CSPRNG, HSM) | Lịch trình khóa TLS 1.3 / QUIC, khóa con tách miền |
| `core.security.kdf.pbkdf2` | RFC 8018 §5.2 | Ring 1.5 | Mật khẩu entropy thấp | Kéo giãn mật khẩu FIPS 140, SCRAM-SHA-256, KDF kế thừa |
| `core.security.kdf.argon2` | RFC 9106 (v0x13) | Ring 5 | Mật khẩu entropy thấp | Băm mật khẩu tốn bộ nhớ hiện đại và dẫn xuất khóa |

## Bắt đầu nhanh {#quick-start}

Dẫn xuất các khóa 32 byte tách miền độc lập từ vật liệu khóa đầu vào dùng chung bằng `hkdf_sha256`:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};

fn main() {
    let salt: &[Byte] = b"verum-kdf-salt";
    let ikm: &[Byte] = b"high-entropy-input-keying-material";
    let info: &[Byte] = b"verum-session-key-v1";

    let mut derived: List<Byte> = [];
    hkdf_sha256(salt, ikm, info, 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);

    // Ngữ cảnh phân tách miền độc lập tạo ra một khóa khác biệt
    let mut other: List<Byte> = [];
    hkdf_sha256(salt, ikm, b"verum-mac-key-v1", 32, &mut other).unwrap();
    assert(derived != other);
    print(f"hkdf derived {derived.len()} bytes\n");
}
```

## KDF là gì và vì sao chúng ta cần nó? {#what-is-a-kdf-and-why-do-we-need-one}

Một **Hàm dẫn xuất khóa** (Key Derivation Function — KDF) biến một bí mật thành nhiều bí mật. Bạn có một bí mật "gốc" — có thể là đầu ra của một cuộc trao đổi Diffie-Hellman, một mật khẩu chủ, hoặc một bí mật tải từ HSM — và từ đó bạn cần:

- một khóa mã hóa AEAD,
- một khóa MAC riêng biệt,
- một IV / nonce,
- các khóa con theo từng ứng dụng (mỗi phiên một khóa, mỗi đối tượng thuê một khóa, …),

tất cả đều độc lập về mặt mật mã học. Bạn không thể chỉ cắt đôi bí mật gốc: điều gì xảy ra nếu nó dài 128 bit nhưng bạn lại cần ba khóa 256 bit? Điều gì xảy ra nếu bạn cần tính độc lập mật mã học giữa các khóa con để việc lộ một khóa không làm lộ các khóa còn lại?

Một KDF giải quyết chính xác vấn đề này. Bạn đưa cho nó:

1. một ít **vật liệu khóa đầu vào** (IKM) — bí mật gốc của bạn,
2. một **salt** tùy chọn — một chuỗi không bí mật dùng để đa dạng hóa,
3. một chuỗi **info** riêng cho từng đầu ra — thẻ phân tách miền (domain-separation tag),
4. **độ dài đầu ra mong muốn**.

Nó trả về các byte đầu ra có vẻ độc lập và mạnh về mặt mật mã học. Các giá trị `info` khác nhau tạo ra các khóa độc lập từ cùng một IKM; không có cách nào (với trình độ mật mã học hiện tại) khôi phục IKM từ đầu ra hoặc suy đoán chéo từ đầu ra này sang đầu ra khác.

## HKDF — câu trả lời tiêu chuẩn {#hkdf-the-standard-answer}

Có nhiều KDF tồn tại ngoài thực tế (PBKDF2, Argon2, scrypt, KDF1, KDF2, X9.63). Đối với hầu hết các giao thức hiện đại, câu trả lời đúng là **HKDF**, được định nghĩa trong [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869):

- Được chuẩn hóa.
- Được xây dựng từ HMAC, nên tính bảo mật của nó quy về tính bảo mật của hàm băm nền.
- Hỗ trợ độ dài đầu ra tùy ý.
- Được dùng bởi lịch trình khóa TLS 1.3, tạo khóa QUIC, Signal Protocol, dẫn xuất token OAuth hiện đại, WireGuard, framework Noise, …

**PBKDF2 / Argon2 / scrypt là những thứ hoàn toàn khác** — chúng là các KDF *dựa trên mật khẩu* được thiết kế để chạy chậm. Hãy dùng chúng cho mật khẩu, không dùng để dẫn xuất khóa phiên. HKDF dành cho trường hợp bạn đã có một IKM có entropy cao (bí mật chung DH, các byte ngẫu nhiên).

## Hai giai đoạn: Extract rồi Expand {#two-stage-extract-then-expand}

HKDF hoạt động qua hai giai đoạn:

```
           ┌─────────────┐        ┌──────────────┐
  IKM  ───▶│   EXTRACT   ├──PRK──▶│    EXPAND    ├───▶ output bytes
  salt ───▶│  HMAC-based │        │  HMAC-based  │
           └─────────────┘        └──────────────┘
                                          ▲
                                    info  │
                                  length  │
```

**Extract** nén đầu vào có thể còn yếu (IKM + salt) thành một *khóa giả ngẫu nhiên* (PRK) có phân bố đều và kích thước cố định.

**Expand** nhận PRK và một ngữ cảnh (`info`) rồi tạo ra số byte đầu ra được yêu cầu thông qua một chuỗi các phép HMAC.

Bạn có thể gộp chúng trong một lời gọi (`hkdf_sha256(salt, ikm, info, len, out)`) hoặc sử dụng riêng lẻ khi bạn muốn tái sử dụng PRK cho nhiều ngữ cảnh `info` khác nhau.

## API {#api}

```verum
mount core.security.kdf.hkdf.{
    HkdfError,
    // Biến thể SHA-256
    hkdf_extract_sha256, hkdf_expand_sha256, hkdf_sha256,
    MAX_EXPAND_OUTPUT_256,
    // Biến thể SHA-384
    hkdf_extract_sha384, hkdf_expand_sha384, hkdf_sha384,
    MAX_EXPAND_OUTPUT_384,
    // Biến thể SHA-512
    hkdf_extract_sha512, hkdf_expand_sha512, hkdf_sha512,
    MAX_EXPAND_OUTPUT_512,
};
```

### Extract — trả về PRK có kích thước cố định {#extract-returns-prk-of-fixed-size}

```verum
public fn hkdf_extract_sha256(salt: &[Byte], ikm: &[Byte]) -> [Byte; 32];
public fn hkdf_extract_sha384(salt: &[Byte], ikm: &[Byte]) -> [Byte; 48];
public fn hkdf_extract_sha512(salt: &[Byte], ikm: &[Byte]) -> [Byte; 64];
```

- `salt = &[]` được xử lý theo RFC 5869 §2.2 như một chuỗi toàn số không có độ dài bằng độ dài đầu ra hàm băm (32/48/64 byte giá trị 0x00). Cách này vẫn an toàn nhưng HKDF không có salt yếu hơn đôi chút so với có salt; hãy luôn truyền vào một salt nếu bạn có.

### Expand — độ dài đầu ra bất kỳ tối đa 255 × HashLen {#expand-any-output-length-up-to-255-hashlen}

```verum
public fn hkdf_expand_sha256(
    prk: &[Byte],     // phải ≥ 32 byte (HashLen)
    info: &[Byte],    // ngữ cảnh phân tách miền (có thể rỗng)
    length: Int,      // ≤ 255 * 32 = 8160
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_expand_sha384 — prk ≥ 48, length ≤ 255 * 48 = 12240
// hkdf_expand_sha512 — prk ≥ 64, length ≤ 255 * 64 = 16320
```

### Kết hợp — Extract + Expand trong một lời gọi {#combined-extract-expand-in-one-call}

```verum
public fn hkdf_sha256(
    salt: &[Byte], ikm: &[Byte],
    info: &[Byte], length: Int,
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_sha384 / hkdf_sha512 — cấu trúc giống hệt, khác hàm băm
```

### Lỗi {#errors}

```verum
public type HkdfError is
    | OutputTooLong { public requested: Int, public limit: Int }
    | InvalidPrk { public len: Int };
```

- `OutputTooLong` — bạn đã yêu cầu nhiều hơn 255 × HashLen byte. Giải pháp: dùng một hàm băm rộng hơn (SHA-512: 16320 B) hoặc hai PRK với các giá trị `info` khác nhau.
- `InvalidPrk` — PRK bạn cung cấp cho `expand` ngắn hơn HashLen. Chỉ xảy ra nếu bạn bỏ qua bước `extract`.

### Hằng số {#constants}

```verum
MAX_EXPAND_OUTPUT_256  // 255 * 32 = 8160
MAX_EXPAND_OUTPUT_384  // 255 * 48 = 12240
MAX_EXPAND_OUTPUT_512  // 255 * 64 = 16320
```

## Bắt đầu nhanh — dẫn xuất khóa phiên từ bí mật chung {#quick-start-deriving-session-keys-from-a-shared-secret}

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};
mount core.security.ecc.x25519.{X25519, X25519SecretKey, X25519PublicKey};

fn establish_session(my_sk: &X25519SecretKey, peer_pk: &X25519PublicKey)
    -> Result<SessionKeys, Error>
{
    // Bước 1. Diffie-Hellman cho chúng ta một bí mật chung 32 byte (IKM).
    let shared = X25519.diffie_hellman(my_sk, peer_pk)?;

    // Bước 2. Dùng HKDF để dẫn xuất các khóa riêng biệt cho mã hóa +
    //         xác thực + một salt cho nonce, mỗi khóa được gắn bởi một
    //         chuỗi `info` khác nhau để phân tách miền.
    let mut aead_key: List<Byte> = List.with_capacity(32);
    let mut mac_key:  List<Byte> = List.with_capacity(32);
    let mut nonce_iv: List<Byte> = List.with_capacity(12);

    // Salt: bất kỳ dữ liệu không bí mật nào; ID phiên, bản ghi bắt tay,
    // định danh giao thức — đều dùng được. Ở đây ta dùng một nhãn cố định.
    let salt = b"my-protocol-v1";

    hkdf_sha256(salt, shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Result.Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
}
```

Ba chuỗi `info` (`"aead key"`, `"mac key"`, `"nonce iv"`) đảm bảo **phân tách miền** — dù cả ba khóa đều được dẫn xuất từ cùng một bí mật chung, chuỗi HMAC trong `expand` đảm bảo chúng độc lập về mặt mật mã học.

## Extract + tái sử dụng PRK cho nhiều lần Expand {#extract-reuse-prk-for-several-expands}

Khi bạn muốn nhiều khóa từ cùng một IKM mà không cần chạy lại `extract`:

```verum
fn derive_suite_of_keys(master: &[Byte]) -> Result<SessionKeys, HkdfError> {
    // Extract một lần.
    let prk = hkdf_extract_sha256(b"session-salt", master);

    // Expand nhiều lần với info khác nhau.
    let mut k1: List<Byte> = List.with_capacity(32);
    let mut k2: List<Byte> = List.with_capacity(32);
    let mut k3: List<Byte> = List.with_capacity(16);
    hkdf_expand_sha256(&prk, b"enc", 32, &mut k1)?;
    hkdf_expand_sha256(&prk, b"mac", 32, &mut k2)?;
    hkdf_expand_sha256(&prk, b"iv",  16, &mut k3)?;

    Result.Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
}
```

Mẫu này chính là cách TLS 1.3 dẫn xuất toàn bộ lịch trình khóa của nó từ một PRK duy nhất sinh ra trong quá trình bắt tay.

## Thuật toán — dành cho chuyên gia {#algorithm-for-professionals}

### Extract (RFC 5869 §2.2) {#extract-rfc-5869-2-2}

```
PRK = HMAC-Hash(salt, IKM)
```

Nếu `salt` rỗng, hãy dùng `HashLen` byte 0 làm salt. Đầu ra có độ dài `HashLen` byte.

### Expand (RFC 5869 §2.3) {#expand-rfc-5869-2-3}

```
N = ceil(L / HashLen)
T(0) = empty string
T(i) = HMAC-Hash(PRK, T(i-1) || info || i)   # i is a single byte
OKM  = T(1) || T(2) || ... || T(N), truncated to L bytes
```

`i` là một bộ đếm một byte bắt đầu từ 1; `N ≤ 255` là yếu tố giới hạn đầu ra ở mức `255 × HashLen` byte.

Tính chất nối chuỗi (`T(i)` phụ thuộc vào `T(i-1)`) là yếu tố mang lại cho HKDF khả năng kháng các tấn công làm suy yếu song song.

### Vì sao không chỉ dùng HMAC(PRK, info)? {#why-not-just-hmac-prk-info}

Bởi vì đó là đầu ra cố định 32 byte, không phải độ dài tùy ý. HKDF-Expand bọc HMAC trong một cấu trúc chế độ bộ đếm cho phép bạn yêu cầu bất kỳ độ dài nào tối đa 255 × HashLen.

### Vì sao dùng chuỗi T(i) nối tiếp thay vì HMAC(PRK, info || i)? {#why-chained-t-i-instead-of-hmac-prk-info-i}

Chuỗi nối tiếp đánh bại một lớp tấn công trong đó kẻ tấn công thu được một đầu ra sớm và cố dùng nó để dự đoán một đầu ra sau. Với chuỗi này, việc tính T(3) đòi hỏi phải tính T(1) và T(2) trước; không có đường tắt.

## Tôi nên dùng biến thể nào? {#which-variant-should-i-use}

| Giao thức bạn đang triển khai | Sử dụng |
|---|---|
| TLS 1.3 `TLS_AES_128_GCM_SHA256` | HKDF-SHA-256 |
| TLS 1.3 `TLS_AES_256_GCM_SHA384` | HKDF-SHA-384 |
| TLS 1.3 `TLS_CHACHA20_POLY1305_SHA256` | HKDF-SHA-256 |
| QUIC (kế thừa từ bộ mã TLS 1.3 đã thương lượng) | theo lựa chọn của TLS |
| Framework Noise | HKDF-SHA-256 (mặc định) hoặc -SHA-512 (bảo mật cao) |
| Signal Protocol | HKDF-SHA-256 |
| Giao thức tùy chỉnh, mục tiêu bảo mật 128-bit | HKDF-SHA-256 |
| Giao thức tùy chỉnh, mục tiêu bảo mật 256-bit hoặc sẵn sàng hậu lượng tử | HKDF-SHA-512 |

Đối với một thiết kế mới, **HKDF-SHA-256 hầu như luôn là lựa chọn đúng**. HKDF-SHA-512 tăng gấp đôi hạn mức đầu ra và cung cấp biên an toàn lớn hơn trước các cuộc tấn công trong tương lai nhưng tốn gấp khoảng 2× về thông lượng.

## HKDF-Expand-Label của TLS 1.3 {#tls-1-3-hkdf-expand-label}

TLS 1.3 định nghĩa một tầng nằm trên HKDF-Expand với một cách mã hóa `info` cụ thể:

```text
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)

struct {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " + Label;
    opaque context<0..255> = Context;
} HkdfLabel;
```

Cấu trúc `HkdfLabel` đó trở thành tham số `info`. Tiền tố `"tls13 "` mang lại cho TLS 1.3 sự phân tách miền riêng biệt với các giao thức khác sử dụng cùng HKDF.

Thư viện chuẩn của Verum cung cấp HKDF ở mức nguyên thủy; lớp bọc `HKDF-Expand-Label` (`hkdf_expand_label`) của TLS 1.3 nằm trong `core.net.tls13.keyschedule.hkdf_label` vì cách mã hóa của nó đặc thù cho TLS. Phép dẫn xuất khóa tương đương của QUIC (RFC 9001) tái sử dụng nguyên văn `HKDF-Expand-Label` của TLS 1.3.

## Hiệu năng {#performance}

Chi phí của HKDF-Expand bị chi phối bởi các lời gọi HMAC trong chuỗi của nó: một phép HMAC cho mỗi `HashLen` byte đầu ra. Với bản tham chiếu HMAC thuần Verum:

| Kích thước đầu ra | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 B | ~10 µs | ~13 µs | ~13 µs |
| 256 B | ~80 µs | ~100 µs | ~100 µs |
| 4 KiB | ~1.3 ms | ~1.6 ms | ~1.6 ms |

## Vector kiểm thử — RFC 5869 §A {#test-vectors-rfc-5869-a}

Kiểm tra nhanh:

```text
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

## Cân nhắc bảo mật {#security-considerations}

- **Tái sử dụng salt là ổn** — không giống như nonce, salt của HKDF có thể (và thường nên) ổn định theo từng môi trường triển khai. Mẫu phổ biến là một định danh giao thức như `"tls13 key"` hoặc `"my-app-v1 session"`.

- **Tái sử dụng PRK qua các miền là ổn nếu `info` khác nhau.** HKDF được thiết kế đặc biệt để cho phép bạn extract một lần và expand nhiều lần.

- **IKM nên có entropy ≥ `HashLen` × 8 bit** để đạt được mức bảo mật đầy đủ từ hàm băm nền.

- **Cắt ngắn đầu ra là an toàn** — không giống như thẻ MAC, đầu ra HKDF có thể được dùng ở bất kỳ độ dài nào tối đa đến giới hạn của nó mà không làm suy giảm bảo mật (các byte đầu ra độc lập về mặt mật mã học).

- **HKDF KHÔNG phải là hàm băm mật khẩu.** Nếu IKM của bạn là mật khẩu người dùng (entropy thấp, 10–30 bit), hãy dùng PBKDF2 / Argon2 / scrypt thay thế. HKDF giả định IKM vốn đã có entropy cao.

## Các lỗi thường gặp {#common-mistakes}

1. **Dùng `info` rỗng ở mọi nơi.** Các trường hợp sử dụng khác nhau cho các khóa được dẫn xuất từ cùng một IKM BẮT BUỘC phải có các giá trị `info` khác nhau. Nếu không, bạn đang dẫn xuất cùng một khóa cho các mục đích khác nhau, điều này phá vỡ sự phân tách miền.

2. **Dùng HKDF để băm mật khẩu.** HKDF không được thiết kế để chạy chậm. Việc băm mật khẩu cần một hàm tốn bộ nhớ (memory-hard) có chi phí điều chỉnh được (Argon2id, scrypt).

3. **Yêu cầu nhiều hơn 255 × HashLen byte.** Đây là giới hạn cứng của cấu trúc — bộ đếm 1 byte trong Expand. Nếu bạn cần nhiều hơn, hãy dùng SHA-512 (tối đa 16 KiB), hoặc extract hai lần với các salt khác nhau.

4. **Truyền PRK làm IKM vào một lần extract thứ hai.** Đó không phải cách HKDF được thiết kế. Thay vào đó, hãy extract một lần, expand nhiều lần.

## `pbkdf2` — KDF dựa trên mật khẩu (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

`core.security.kdf.pbkdf2` (Ring 1.5) hiện thực cơ chế kéo giãn khóa dựa trên vòng lặp
cho mật khẩu có entropy thấp và khả năng tương tác FIPS 140 / SCRAM
trên cả ba độ rộng SHA-2 HMAC.

```verum
mount core.security.kdf.pbkdf2.{
    MAX_PBKDF2_ITERATIONS, Pbkdf2Error,
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

public const MAX_PBKDF2_ITERATIONS: UInt32 = 10_000_000_u32;

public type Pbkdf2Error is
      OutputTooLong
    | BadIterations
    | BadOutputLength;

public fn pbkdf2_hmac_sha256(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha384(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha512(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;
```

| Ràng buộc | Giá trị | Lỗi khi vi phạm |
|---|---|---|
| `out_len` | `1..=1_048_576` (trần 1 MiB) | `Pbkdf2Error.BadOutputLength` |
| `iterations` | `1..=MAX_PBKDF2_ITERATIONS` (`10_000_000_u32`) | `Pbkdf2Error.BadIterations` |

`pbkdf2_hmac_sha256` sử dụng `PreparedHmacSha256` ở bên trong để các lớp đệm
HMAC bên trong và bên ngoài của mật khẩu chỉ bị hấp thụ một lần cho mỗi lần dẫn xuất
thay vì một lần cho mỗi vòng lặp.

```verum
mount core.security.kdf.pbkdf2.{pbkdf2_hmac_sha256, Pbkdf2Error};

fn derive_fips_key(password: &[Byte], salt: &[Byte]) -> Result<List<Byte>, Pbkdf2Error> {
    // NIST SP 800-63B khuyến nghị >= 600,000 vòng lặp cho HMAC-SHA-256
    pbkdf2_hmac_sha256(password, salt, 600_000_u32, 32)
}
```

Để lưu trữ mật khẩu định dạng PHC có cưỡng chế ngưỡng số vòng lặp tối thiểu
(`MIN_PBKDF2_ITERATIONS = 100_000`) và xác minh theo thời gian hằng,
hãy xem [`core.security.password_hash`](/vi/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format).

---

## `argon2` — KDF tốn bộ nhớ Argon2id (RFC 9106) {#argon2-argon2id-memory-hard-kdf-rfc-9106}

`core.security.kdf.argon2` (Ring 5) hiện thực Argon2id (phiên bản `0x13`) theo RFC 9106
bằng Verum thuần túy, dựa trên BLAKE2b (RFC 7693), hàm `H'` độ dài biến thiên,
phép nén BlaMka `G`/`P` và cơ chế đánh chỉ mục khối lai giữa độc lập dữ liệu và
phụ thuộc dữ liệu. Mô-đun cung cấp cả hai:

- **`Argon2idHasher`** — băm mật khẩu theo ngưỡng sàn OWASP hiện thực
  `PasswordHasher` (cũng được xuất lại từ `core.security.password_hash`),
  tạo và xác minh các chuỗi PHC chuẩn
  (`$argon2id$v=19$m=<m>,t=<t>,p=<p>$<salt_b64u>$<tag_b64u>`).
- **`derive_raw`** — dẫn xuất khóa trực tiếp theo RFC 9106 hỗ trợ đầu vào tùy chọn
  `secret` (pepper) và `associated_data`.

### Hằng số và cấu hình định danh {#constants-and-named-profiles}

| Hằng số / Cấu hình | Giá trị | Ghi chú |
|---|---|---|
| `ARGON2_VERSION` | `0x13` (19) | Phiên bản RFC 9106 cố định |
| `ARGON2_MIN_SALT_BYTES` / `ARGON2_MAX_SALT_BYTES` | `16` / `256` | Salt mặc định khi băm mật khẩu là 16 byte (`derive_raw` chấp nhận `8..=256`) |
| `ARGON2_MIN_TAG_BYTES` / `ARGON2_MAX_TAG_BYTES` | `16` / `64` | Thẻ mặc định của hasher là 32 byte (`derive_raw` chấp nhận `4..=64`) |
| `ARGON2_OWASP_MIN_MEMORY_KIB` / `ARGON2_MAX_MEMORY_KIB` | `12_288` (12 MiB) / `4_194_304` (4 GiB) | Được cưỡng chế bởi `validate_params` và `Argon2idHasher` |
| `ARGON2_OWASP_MIN_TIME` / `ARGON2_MAX_TIME` | `2` / `2_147_483_647` | Được cưỡng chế bởi `validate_params` và `Argon2idHasher` |
| `ARGON2_MIN_PARALLELISM` / `ARGON2_MAX_PARALLELISM` | `1` / `64` | Được cưỡng chế cùng với `memory_kib >= 8 * parallelism` |
| `Argon2idProfile.Sensitive` | `m = 19_456` KiB, `t = 2`, `p = 1` | Mặc định OWASP mức nhạy cảm (`Argon2idHasher.owasp_sensitive()`) |
| `Argon2idProfile.Interactive` | `m = 65_536` KiB, `t = 3`, `p = 4` | Cấu hình đăng nhập tương tác |
| `Argon2idProfile.Paranoid` | `m = 262_144` KiB, `t = 8`, `p = 1` | Bảo vệ khóa ngoại tuyến độ bảo mật cao |
| `Argon2idProfile.Custom { memory_kib, iterations, parallelism }` | Do người vận hành cung cấp | Khởi tạo trực tiếp hoặc qua `Argon2idProfile.custom(m, t, p)` |

### Bề mặt API {#api-surface}

```verum
mount core.security.kdf.argon2.{
    ARGON2_VERSION,
    ARGON2_MIN_SALT_BYTES, ARGON2_MAX_SALT_BYTES,
    ARGON2_MIN_TAG_BYTES, ARGON2_MAX_TAG_BYTES,
    ARGON2_OWASP_MIN_MEMORY_KIB, ARGON2_MAX_MEMORY_KIB,
    ARGON2_OWASP_MIN_TIME, ARGON2_MAX_TIME,
    ARGON2_MIN_PARALLELISM, ARGON2_MAX_PARALLELISM,
    Argon2idProfile, Argon2idParams, Argon2idHasher,
    params_from_profile, validate_params, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

public type Argon2idParams is {
    public memory_kib:  Int,
    public iterations:  Int,
    public parallelism: Int,
};

public fn params_from_profile(profile: &Argon2idProfile) -> Argon2idParams;
public fn validate_params(p: &Argon2idParams) -> Result<(), PasswordHashError>;

public fn derive_raw(
    password:        &[Byte],
    salt:            &[Byte],
    secret:          &[Byte],
    associated_data: &[Byte],
    params:          &Argon2idParams,
    tag_len:         Int,
) -> Result<List<Byte>, PasswordHashError>;
```

### Ví dụ nhanh — băm mật khẩu PHC và dẫn xuất khóa thô {#quick-examples-phc-password-hashing-and-raw-key-derivation}

```verum
mount core.security.kdf.argon2.{
    Argon2idHasher, Argon2idProfile, Argon2idParams, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

fn hash_and_verify_password(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // Mặc định OWASP Sensitive: 19 MiB, 2 vòng lặp, 1 làn, salt CSPRNG 16 byte, thẻ 32 byte
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    hasher.verify(password, &phc)
}

fn derive_vault_key(
    passphrase: &[Byte],
    salt: &[Byte],
    pepper: &[Byte],
) -> Result<List<Byte>, PasswordHashError> {
    let params = Argon2idParams.new(65_536, 3, 4);
    derive_raw(passphrase, salt, pepper, b"vault-v1", &params, 32)
}
```

`derive_raw` cưỡng chế các cận đặc tả RFC 9106 §3 (`m >= 8 * p`,
`t >= 1`, `1 <= p <= 64`, `8 <= salt.len() <= 256`, `4 <= tag_len <= 64`)
để các vector kiểm thử RFC 9106 và các bên gọi KDF tùy chỉnh hoạt động trực tiếp; đối với việc
lưu trữ mật khẩu người dùng, luôn ưu tiên `Argon2idHasher`, vốn cưỡng chế các
ngưỡng sàn bộ nhớ và vòng lặp cao hơn của OWASP trên cả `hash` lẫn `verify`.

## Bố cục tệp {#file-layout}

| Tệp | Vai trò |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} (RFC 5869, Ring 1.5) |
| `core/security/kdf/pbkdf2.vr` | PBKDF2-HMAC-SHA-{256, 384, 512} (RFC 8018, Ring 1.5) |
| `core/security/kdf/argon2.vr` | Argon2id + BLAKE2b thuần Verum (RFC 9106, Ring 5) |

## Các mô-đun liên quan {#related-modules}

- [`core.mac.hmac`](/vi/docs/stdlib/mac) — PRF nền cho HKDF và PBKDF2.
- [`core.hash.crypto`](/vi/docs/stdlib/hash) — các hàm băm SHA-2 nền.
- [`core.security.password_hash`](/vi/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format) — giao thức `PasswordHasher` và các lớp bọc định dạng mô-đun PHC.
- [`core.net.tls`](/vi/docs/stdlib/net/tls/) — tiêu thụ HKDF cho lịch trình khóa TLS 1.3.

## Tài liệu tham khảo {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [RFC 9106 — Argon2 Memory-Hard Function](https://www.rfc-editor.org/rfc/rfc9106.html)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — Dẫn xuất vật liệu khóa
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver) — hướng dẫn số vòng lặp trình kiểm chứng mật khẩu
- Krawczyk, "Cryptographic Extraction and Key Derivation" (2010) — chứng minh bảo mật HKDF.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — `HKDF-Expand-Label` của TLS 1.3.
