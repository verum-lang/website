---
sidebar_position: 7
title: "mac — HMAC + Poly1305"
description: "Mã xác thực thông điệp có khóa — HMAC-SHA-{256, 384, 512, 1} và bộ xác thực dùng một lần Poly1305."
status: partial
status_detail: "Triển khai HMAC và Poly1305 thuần Verum. Các bộ kiểm thử tuân thủ trình thông dịch trong core-tests/mac/hmac và core-tests/mac/poly1305 xác minh RFC 4231 (SHA-256/384/512), RFC 2202 (SHA-1), RFC 8439 §2.5.2 (Poly1305), tương đương phân mảnh luồng, băm trước khóa dài và các kiểm tra xác minh thời gian hằng dương tính/âm tính; tương đương AOT gốc đòi hỏi xác thực riêng."
locale: "vi"
canonicalId: "stdlib/mac"
canonicalSha256: "c676fab582f2468c"
slug: "/vi/docs/stdlib/mac"
---

# `core.mac` — mã xác thực thông điệp (có khóa) {#core-mac-message-authentication-codes-keyed}

**Vòng 1.5 (`byte-primitive`) — Mã xác thực thông điệp có khóa thuần Verum**

Một **Mã xác thực thông điệp (MAC)** tính ra một thẻ có kích thước cố định từ
một khóa bí mật dùng chung và một thông điệp, chứng minh đồng thời **tính xác
thực** (được tạo bởi người giữ khóa) và **tính toàn vẹn** (không bị sửa đổi trên
đường truyền).

| Nguyên thủy | Bí mật? | Bên xác minh công khai? | Ứng dụng điển hình |
|---|---|---|---|
| Hàm băm (`core.hash.crypto`) | Không có | Bất kỳ ai | Danh tính nội dung, cam kết |
| MAC (`core.mac`) | Khóa dùng chung | Chỉ người giữ khóa | Cookie, token API, HKDF/PBKDF2, thẻ AEAD |
| Chữ ký (`core.security.ecc`, `core.security.sig`) | Khóa ký bí mật | Bất kỳ ai có khóa công khai | Chứng chỉ, ký bản phát hành, JWT RS/EdDSA |

Hai họ MAC được cung cấp trong `core.mac`:

- **[HMAC](#hmac)** (`core.mac.hmac`) — hàm băm có khóa đa dụng trên
  SHA-256, SHA-384, SHA-512, và SHA-1 cũ. Hoạt động với mọi độ dài khóa và có
  thể tái sử dụng qua nhiều thông điệp. Chọn **HMAC-SHA-256** làm mặc định.
- **[Poly1305](#poly1305)** (`core.mac.poly1305`) — bộ xác thực **dùng một lần**
  16 byte tốc độ cao được sử dụng bên trong `ChaCha20Poly1305`. Một khóa
  Poly1305 không bao giờ được xác thực nhiều hơn một thông điệp.

## Chọn nguyên thủy MAC {#choosing-a-mac-primitive}

| Nhu cầu | API | Kích thước thẻ | Kỷ luật khóa |
|---|---|---|---|
| Xác thực thông điệp đa dụng (cookie, webhook, token API, HKDF) | `hmac_sha256` / `verify_hmac_sha256` (`HmacSha256`) | `32` byte | Khóa dùng chung tái sử dụng được với mọi độ dài (lựa chọn mặc định) |
| Ký/xác minh tần suất cao dưới một khóa sống lâu | `PreparedHmacSha256` | `32` byte | Hấp thụ sẵn các khối đệm trong/ngoài một lần; xem giá trị như vật liệu bí mật |
| MAC đầu ra rộng hoặc tương tác TLS 1.3 / JWT HS384 & HS512 | `hmac_sha384` / `hmac_sha512` (`HmacSha384` / `HmacSha512`) | `48` / `64` byte | Khóa dùng chung tái sử dụng được; kích thước khối SHA-512 là `128` byte |
| Tương thích giao thức cũ (RFC 4226 HOTP / RFC 6238 TOTP) | `hmac_sha1` / `verify_hmac_sha1` (`HmacSha1`) | `20` byte | Chỉ dùng cho tương tác định dạng dây cũ; ưu tiên `hmac_sha256` cho giao thức mới |
| AEAD tùy chỉnh hoặc bộ xác thực bảo đảm dùng một lần | `Poly1305` / `poly1305_mac` / `poly1305_verify` | `16` byte | Khóa 32 byte **nghiêm ngặt dùng một lần** — tái sử dụng khóa sẽ phá vỡ tính xác thực |
| Đồng thời bảo mật và toàn vẹn (mã hóa có xác thực) | [`core.security.aead`](/vi/docs/stdlib/security/aead) (`ChaCha20Poly1305`, `AesGcm`) | `16` byte | Tự động quản lý nonce theo từng thông điệp + dẫn xuất thẻ |

---

## HMAC {#hmac}

`core.mac.hmac` cài đặt [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)
bằng Verum thuần túy:

```text
HMAC(key, message) = H( (key' XOR 0x5C...) || H( (key' XOR 0x36...) || message ) )
```

Cấu trúc băm hai lần chống lại các cuộc tấn công kéo dài độ dài vốn phá vỡ các
lược đồ `H(key || message)` ngây thơ trên các hàm băm Merkle–Damgård.

### Bề mặt API {#api-surface}

```verum
mount core.mac.hmac.{
    HmacSha256, PreparedHmacSha256, hmac_sha256, verify_hmac_sha256,
    HmacSha384, hmac_sha384, verify_hmac_sha384,
    HmacSha512, hmac_sha512, verify_hmac_sha512,
    HmacSha1, hmac_sha1, verify_hmac_sha1,
};
```

| Kiểu / Hàm | Kích thước đầu ra | Phương thức / Chữ ký | Ứng dụng điển hình |
|---|---|---|---|
| `HmacSha256` / `hmac_sha256` / `verify_hmac_sha256` | `[Byte; 32]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 32]) -> Bool` / `hmac_sha256(key, data)` / `verify_hmac_sha256(key, data, expected)` | MAC mặc định, TLS 1.3 SHA-256, JWT HS256, HKDF/PBKDF2 |
| `PreparedHmacSha256` | `[Byte; 32]` | `new(key: &[Byte])`, `mac(&self, data: &[Byte]) -> [Byte; 32]`, `verify(&self, data: &[Byte], expected: &[Byte; 32]) -> Bool` | Phần đệm trong/ngoài đã hấp thụ sẵn cho các MAC lặp lại và xác minh thời gian hằng dưới cùng một khóa |
| `HmacSha384` / `hmac_sha384` / `verify_hmac_sha384` | `[Byte; 48]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 48]) -> Bool` / `hmac_sha384(key, data)` / `verify_hmac_sha384(key, data, expected)` | TLS 1.3 AES-256-GCM-SHA384, JWT HS384 |
| `HmacSha512` / `hmac_sha512` / `verify_hmac_sha512` | `[Byte; 64]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 64]) -> Bool` / `hmac_sha512(key, data)` / `verify_hmac_sha512(key, data, expected)` | JWT HS512, dẫn xuất khóa đầu ra rộng |
| `HmacSha1` / `hmac_sha1` / `verify_hmac_sha1` | `[Byte; 20]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 20]) -> Bool` / `hmac_sha1(key, data)` / `verify_hmac_sha1(key, data, expected)` | Tương tác giao thức cũ (RFC 4226 HOTP, RFC 6238 TOTP) |

Mọi phương thức `.verify(...)` và các hàm tự do `verify_hmac_*` đều ủy quyền trực tiếp cho [`core.subtle.constant_time.constant_time_eq`](/vi/docs/stdlib/subtle) để bên gọi không bao giờ rơi vào phép so sánh `==` thoát sớm.

### Tái sử dụng khóa với `PreparedHmacSha256` {#key-reuse-with-preparedhmacsha256}

Khi nhiều thông điệp dùng chung một khóa, `PreparedHmacSha256.new(key)` hấp thụ
các phần đệm trong và ngoài có khóa đúng một lần rồi phân nhánh các trạng thái
đó ở mỗi lần gọi `mac(data)`, tránh việc đệm khóa và nén khối đầu lặp đi lặp lại.
Hãy đối xử với giá trị `PreparedHmacSha256` như vật liệu khóa bí mật.
Thực thi AOT gốc cho các lời gọi mật mã trả về mảng đòi hỏi xác thực riêng theo
[các giới hạn lưu trữ mảng ở tầng gốc](/vi/docs/architecture/codegen#storage-of-array-call-results).

### Khởi động nhanh — ký và xác minh một cookie {#quick-start}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn sign_cookie(cookie_key: &[Byte; 32], payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(cookie_key, payload);
    (payload.to_list(), tag)
}

fn verify_cookie(cookie_key: &[Byte; 32], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(cookie_key, payload);
    // Luôn dùng constant_time_eq, không bao giờ dùng `==`.
    constant_time_eq(&expected, tag)
}

fn main() {
    // Tải khóa 32 byte từ trình quản lý bí mật của bạn trong môi trường sản xuất.
    let cookie_key: [Byte; 32] = [0x42_u8; 32];
    let payload: [Byte; 11] = [115, 101, 115, 115, 105, 111, 110, 61, 52, 50, 59];
    let (_, tag) = sign_cookie(&cookie_key, &payload);
    assert(verify_cookie(&cookie_key, &payload, &tag));
}
```

### Truyền luồng — thông điệp lớn {#streaming-large-messages}

```verum
mount core.mac.hmac.{HmacSha256};
mount core.io.{Read, IoError};

fn sign_large_stream<R: Read>(reader: &mut R, key: &[Byte]) -> Result<[Byte; 32], IoError> {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    Result.Ok(mac.finalize())
}
```

### `HmacSha1` và tương tác hệ thống cũ {#hmacsha1-and-legacy-interop}

Mặc dù SHA-1 đã bị phá vỡ về tính kháng va chạm trong chữ ký số, RFC 6151 chỉ ra
rằng cấu trúc có khóa của HMAC không sụp đổ theo cùng cách đó. `HmacSha1` và
`hmac_sha1` tồn tại cho các giao thức bắt buộc HMAC-SHA-1 (đáng chú ý là mặc
định của RFC 4226 HOTP và RFC 6238 TOTP). Hãy ưu tiên `hmac_sha256` cho mọi
giao thức mới.

### Vector kiểm thử tham chiếu (RFC 4231 / RFC 2202) {#reference-test-vectors-rfc-4231-rfc-2202}

Với `key = 0x0b` lặp lại 20 lần và `data = b"Hi There"`:

| Thuật toán | Thẻ kỳ vọng (hex) |
|---|---|
| HMAC-SHA-1 | `b617318655057264e28bc0b6fb378c8ef146be00` |
| HMAC-SHA-256 | `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7` |
| HMAC-SHA-384 | `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6` |
| HMAC-SHA-512 | `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854` |

### Lưu ý bảo mật {#security-considerations}

- **Xác minh thời gian hằng là bắt buộc.** So sánh các thẻ bằng
  [`core.subtle.constant_time.constant_time_eq`](/vi/docs/stdlib/subtle),
  không bao giờ dùng `==`.
- **Định cỡ khóa.** RFC 2104 khuyến nghị khóa có độ dài tối thiểu bằng đầu ra
  băm `L`. Các khóa dài hơn kích thước khối (`64` B cho SHA-1/SHA-256, `128` B cho
  SHA-384/SHA-512) được băm trước xuống còn `L` byte.
- **Xác minh trước khi phân tích.** Xác thực các khung dây truyền trước khi chạy
  các bộ phân tích phần thân phức tạp.
- **Phân tách miền khóa.** Dẫn xuất các khóa HMAC riêng biệt cho từng giao thức
  qua HKDF thay vì tái sử dụng một khóa qua nhiều ngữ cảnh.

---

## Poly1305 {#poly1305}

`core.mac.poly1305` cài đặt [RFC 8439 §2.5](https://datatracker.ietf.org/doc/html/rfc8439#section-2.5),
một bộ xác thực **dùng một lần** kiểu Wegman–Carter trên GF(2^130 − 5) tạo ra
một thẻ 16 byte từ một khóa 32 byte.

:::caution{title="Bất biến khóa dùng một lần — không bao giờ tái sử dụng khóa Poly1305"}
Xác thực hai thông điệp phân biệt dưới cùng một khóa Poly1305 32 byte sẽ làm rò
rỉ tham số bí mật `r` và cho phép giả mạo thẻ tùy ý. Mã ứng dụng hầu như luôn
nên dùng [`core.security.aead.chacha20_poly1305`](/vi/docs/stdlib/security/aead#chacha20-poly1305),
mô-đun này dẫn xuất một khóa dùng một lần mới từ `ChaCha20(key, counter = 0, nonce)`
cho mỗi thông điệp. Chỉ dùng trực tiếp `Poly1305` khi xây dựng một AEAD hoặc
giao thức tùy chỉnh cung cấp khóa được bảo đảm chỉ dùng duy nhất một lần.
:::

### Bề mặt API {#api-surface-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac, poly1305_verify,
    KEY_SIZE, TAG_SIZE,
};

public const KEY_SIZE: Int = 32;
public const TAG_SIZE: Int = 16;

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// Dạng luồng
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
    public fn verify(self, expected: &Poly1305Tag) -> Bool;
}

// Một lần
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
public fn poly1305_verify(key: &Poly1305Key, data: &[Byte], expected: &Poly1305Tag) -> Bool;
```

### Ví dụ nhanh {#quick-example}

```verum
mount core.mac.poly1305.{Poly1305Key, Poly1305Tag, poly1305_mac};

fn authenticate_once(one_time_key: &Poly1305Key, message: &[Byte]) -> Poly1305Tag {
    poly1305_mac(one_time_key, message)
}
```

### Thuật toán và ghi chú cài đặt {#algorithm-and-implementation-notes}

1. Tách khóa dùng một lần 32 byte thành `r = key[0..16]` (16 byte thấp) và
   `s = key[16..32]` (16 byte cao).
2. `Poly1305.new` tự động kẹp bit cho `r` (xóa 4 bit cao của các byte 3, 7, 11,
   15 và 2 bit thấp của các byte 4, 8, 12).
3. Mỗi khối 16 byte được tích lũy trên năm phần tử `UInt32` 26-bit với tích
   trung gian `UInt64` và lan truyền nhớ lười theo modulo 2^130 − 5.
4. Phép rút gọn cuối cùng dùng mặt nạ nhớ không rẽ nhánh trước khi cộng `s` theo
   modulo 2^128 và tuần tự hóa theo little-endian.

`core.mac.poly1305` thực thi hoàn toàn bằng Verum thuần túy không có C FFI hay
cờ tính năng tăng tốc phần cứng riêng.

### Vector kiểm thử tham chiếu (RFC 8439 §2.5.2) {#reference-test-vector-rfc-8439-2-5-2}

```text
key (r || s, 32-byte one-time key):
  85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
  r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8  (bytes 0..16, clamped before use)
  s = 01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b  (bytes 16..32, one-time pad)
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

## Bố cục tệp {#file-layout}

| Tệp | Vai trò |
|---|---|
| `core/mac/mod.vr` | Mô-đun tổng xuất ra `hmac` và `poly1305` |
| `core/mac/hmac.vr` | `HmacSha256`, `PreparedHmacSha256`, `HmacSha384`, `HmacSha512`, `HmacSha1`, và các hàm một lần |
| `core/mac/poly1305.vr` | `Poly1305`, `Poly1305Key`, `Poly1305Tag`, và `poly1305_mac` |

## Xem thêm {#see-also}

- [`core.hash`](/vi/docs/stdlib/hash) — các hàm băm nền SHA-2 và SHA-1 cũ
- [`core.security.kdf`](/vi/docs/stdlib/security/kdf) — HKDF và PBKDF2 xây dựng trên HMAC
- [`core.security.aead`](/vi/docs/stdlib/security/aead) — ChaCha20-Poly1305 AEAD (lớp bọc được khuyến nghị cho Poly1305)
- [`core.subtle`](/vi/docs/stdlib/subtle) — so sánh thẻ an toàn thời gian (`constant_time_eq`) và xóa trắng bộ nhớ
- [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104), [RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231), [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)
