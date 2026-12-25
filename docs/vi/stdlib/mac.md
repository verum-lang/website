---
sidebar_position: 7
title: "mac — HMAC + Poly1305"
description: "Mã xác thực thông điệp có khóa — họ HMAC-SHA-2 và bộ xác thực dùng một lần Poly1305."
status: unverified
locale: "vi"
canonicalId: "stdlib/mac"
canonicalSha256: "1757ccaef6154c97"
slug: "/vi/docs/stdlib/mac"
---

# `core.mac` — mã xác thực thông điệp (có khóa) {#core-mac-message-authentication-codes-keyed}

## MAC là gì và tại sao chúng ta cần nó? {#what-is-a-mac-and-why-do-we-need-one}

**Mã xác thực thông điệp** (Message Authentication Code — MAC) là một thẻ có kích thước cố định
được tính từ:

- một **thông điệp** (bất kỳ chuỗi byte nào), và
- một **khóa bí mật** (được chia sẻ giữa bên gửi và bên nhận).

Thẻ này chứng minh hai điều cho bất kỳ ai nắm giữ cùng khóa đó:

1. **Tính xác thực** — thông điệp thực sự đến từ người sở hữu khóa.
2. **Tính toàn vẹn** — thông điệp không bị thay đổi trong quá trình truyền tải.

Nếu không có MAC, kẻ tấn công có khả năng sửa đổi các byte trên đường truyền có thể
giả mạo hoặc can thiệp vào thông điệp. TLS, QUIC, cookie HTTP, token API,
bản cập nhật phần mềm — tất cả đều dựa vào MAC ở lớp bên dưới.

### So sánh MAC, hàm băm và chữ ký số {#mac-vs-hash-vs-signature}

Người mới bắt đầu thường nhầm lẫn các khái niệm này. Sự khác biệt rất quan trọng:

| Cơ chế | Bí mật? | Bên xác minh công khai? | Công dụng |
|---|---|---|---|
| Hàm băm (SHA-256) | Không có khóa | Bất kỳ ai cũng tính được | Mã kiểm tổng (checksum), định danh tệp |
| MAC (HMAC) | Bí mật chia sẻ | Chỉ người giữ khóa | Toàn vẹn bản ghi TLS, cookie |
| Chữ ký số (Ed25519) | Khóa riêng (bên ký), khóa công khai (bên xác minh) | Bất kỳ ai có khóa công khai | Ký chứng chỉ, ký phần mềm |

Hãy dùng MAC khi **cả hai** phía đều chia sẻ một bí mật. Hãy dùng chữ ký số khi
**chỉ bên ký** được phép tạo thẻ.

### Hai thuật toán MAC được cung cấp ở đây {#two-macs-ship-here}

Thư viện chuẩn của Verum cung cấp hai thuật toán, mỗi loại phù hợp nhất cho một tác vụ khác nhau:

- **[HMAC](#hmac)** — hàm băm có khóa đa dụng. Xây dựng trên nền
  SHA-2. Hoạt động với mọi kích thước khóa và mọi kích thước thông điệp. Được dùng bởi
  TLS 1.3 HKDF, JWT HS256/384/512, ký cookie, và hầu hết mọi nơi khác.
- **[Poly1305](#poly1305)** — bộ xác thực **dùng một lần**.
  Cực kỳ nhanh, nhưng mỗi khóa chỉ được phép dùng **đúng một lần**. Kết hợp nó
  với một mã dòng (ChaCha20) để tạo thành AEAD hoàn chỉnh. Được dùng
  bên trong `chacha20_poly1305`.

Nếu bạn chưa chắc nên chọn loại nào: hãy dùng **HMAC-SHA-256**. Đó là
câu trả lời đúng trong 95% trường hợp.

---

## HMAC {#hmac}

### Tái sử dụng khóa cho nhiều thông điệp {#reuse-a-key-across-messages}

Hãy nạp `core.mac.hmac.PreparedHmacSha256` khi nhiều thông điệp dùng chung một
khóa. `PreparedHmacSha256.new(key)` hấp thụ phần đệm trong (inner pad) và đệm ngoài (outer pad) có khóa một lần duy nhất.
Mỗi lần gọi `mac(data)` sẽ mượn trạng thái này và trả về một thẻ 32-byte mới.
Hãy coi trạng thái đã chuẩn bị này như dữ liệu khóa bí mật. PBKDF2-HMAC-SHA-256 sử dụng
phép toán này cho các vòng lặp liên tiếp.

Bài kiểm thử đáp án biết trước (known-answer test) của VBC kiểm tra thẻ cho các thông điệp khác nhau dưới cùng một khóa,
một khóa dài hơn kích thước khối của SHA-256, và một kết quả PBKDF2 nhiều khối.
Thực thi mã gốc (native) cần được xác thực riêng đối với cơ chế xử lý mảng.
[Chương trình đáp án biết trước của Verum](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr)
· [Lưu trữ mảng kết quả gọi hàm ở mã gốc](/vi/docs/architecture/codegen#storage-of-array-call-results).

### HMAC là gì? {#what-is-hmac}

HMAC, được định nghĩa trong [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104),
là một cấu trúc biến bất kỳ hàm băm nào (SHA-256, SHA-384,
SHA-512, ...) thành một MAC. Đây là tiêu chuẩn công nghiệp mặc định để
xác thực thông điệp bằng khóa chia sẻ.

Thuật toán (để hình dung trực quan):

```
HMAC(key, message) = H( (key XOR 0x5C...) || H( (key XOR 0x36...) || message ) )
```

trong đó `H` là hàm băm nền tảng. Việc băm hai lần với phần đệm XOR
khác nhau giúp ngăn chặn tấn công kéo dài độ dài (length-extension attack) vốn có thể
phá vỡ cấu trúc `H(key || message)` ngây thơ.

### API {#api}

`core.mac` của Verum cung cấp ba kiểu HMAC dạng luồng (mỗi kiểu
cho một biến thể SHA-2) cùng ba hàm trợ giúp gọi một lần (one-shot):

```verum
mount core.mac.hmac.{
    HmacSha256, HmacSha384, HmacSha512,
    hmac_sha256, hmac_sha384, hmac_sha512,
};
```

#### Dạng luồng — dành cho thông điệp lớn {#streaming-for-large-messages}

```verum
public type HmacSha256 is { ... };

implement HmacSha256 {
    public fn new(key: &[Byte]) -> HmacSha256;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> [Byte; 32];
}

// HmacSha384 — finalize trả về [Byte; 48]
// HmacSha512 — finalize trả về [Byte; 64]
```

#### Gọi một lần — tiện lợi cho thông điệp nhỏ {#one-shot-convenience-for-small-messages}

```verum
public fn hmac_sha256(key: &[Byte], data: &[Byte]) -> [Byte; 32];
public fn hmac_sha384(key: &[Byte], data: &[Byte]) -> [Byte; 48];
public fn hmac_sha512(key: &[Byte], data: &[Byte]) -> [Byte; 64];
```

### Khởi đầu nhanh — ký cookie {#quick-start-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

// nạp từ kho bí mật, KHÔNG ghi cứng trong mã nguồn
const COOKIE_KEY: [Byte; 32] = load_secret("cookie_key");

fn sign_cookie(payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(&COOKIE_KEY, payload);
    (payload.to_list(), tag)   // `to_list`; `vec` không phải từ vựng của Verum
}

fn verify_cookie(payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(&COOKIE_KEY, payload);
    // ⚠ dùng constant_time_eq, KHÔNG dùng `==`. Xem mục "Lưu ý bảo mật" bên dưới.
    constant_time_eq(&expected, tag)
}
```

### Dạng luồng — dành cho thông điệp lớn {#streaming-for-large-messages-1}

```verum
fn sign_large_file<R: Read>(reader: &mut R, key: &[Byte]) -> [Byte; 32] {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf).unwrap();
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    mac.finalize()
}
```

### Nên chọn biến thể HMAC nào? {#which-hmac-variant}

| Bạn đang triển khai... | Nên dùng |
|---|---|
| Bắt tay TLS 1.3 AES-128-GCM-SHA256 | HMAC-SHA-256 |
| Bắt tay TLS 1.3 AES-256-GCM-SHA384 | HMAC-SHA-384 |
| JWT với HS256 | HMAC-SHA-256 |
| JWT với HS384 / HS512 | HMAC-SHA-384 / -SHA-512 |
| Token API thông thường | HMAC-SHA-256 (thẻ ngắn nhất nhưng vẫn đủ an toàn) |
| Giao thức tùy chỉnh, dự phòng dài hạn | HMAC-SHA-512 (biên độ bảo mật dài hạn) |

### Thuật toán — dành cho chuyên gia {#algorithm-for-professionals}

RFC 2104 §2. Cho kích thước khối `B` (phụ thuộc hàm băm: 64 với SHA-256,
128 với SHA-384/512) và kích thước đầu ra `L`:

```
1. If len(key) > B:   key' = H(key)         # băm trước khóa
   else if len(key) < B:  key' = key || 0x00...0   # đệm bit 0 đến B
   else:                 key' = key

2. ipad = 0x36...0x36 (B byte)
   opad = 0x5C...0x5C (B byte)

3. HMAC(key, msg) = H( (key' XOR opad) || H( (key' XOR ipad) || msg ) )
```

`HmacSha256.new` của Verum tính trước `(key' XOR ipad)` và
khởi tạo sẵn trạng thái băm trong tại thời điểm tạo đối tượng, do đó các lệnh gọi `update`
đưa dữ liệu trực tiếp vào hàm nén trong — không tốn thêm chi phí
trên mỗi byte so với SHA-256 thuần.

### Vector kiểm thử — RFC 4231 {#test-vectors-rfc-4231}

Cả ba biến thể đều vượt qua mọi vector trong
[RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231). Kiểm tra mẫu:

- key = `0x0b * 20`, data = `b"Hi There"`
- HMAC-SHA-256 = `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7`
- HMAC-SHA-384 = `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6`
- HMAC-SHA-512 = `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854`

### Lưu ý bảo mật {#security-considerations}

- **Bắt buộc so sánh theo thời gian hằng số.** Việc so sánh thẻ bằng `==`
  tạo ra kênh kề thời gian (timing side-channel) — kẻ tấn công có thể xác định từng byte
  của thẻ bằng cách đo thời gian phản hồi. Luôn dùng
  [`constant_time_eq`](/vi/docs/stdlib/subtle).

- **Độ dài khóa.** RFC 2104 khuyến nghị khóa có độ dài ≥ L (kích thước đầu ra) byte.
  Khóa ngắn hơn vẫn hoạt động nhưng làm giảm biên độ chống vét cạn. Khóa dài hơn
  B (kích thước khối) sẽ được băm trước xuống còn L byte.

- **HMAC so với `hash(key || msg)`.** Cách thứ hai bị phá vỡ đối với
  các hàm băm Merkle-Damgård (SHA-2) do tấn công kéo dài độ dài.
  Không bao giờ tự chế MAC. Hãy dùng HMAC.

- **Hàm băm nền thời gian hằng số.** Cả ba biến thể SHA-2 đều có tính chất
  thời gian hằng số tự nhiên (không rẽ nhánh phụ thuộc vào byte đầu vào). Do đó HMAC
  kế thừa thuộc tính này.

- **Khả năng linh hoạt thuật toán (algorithm agility).** Các giao thức lớp trên (TLS 1.3, JWT, v.v.)
  thương lượng biến thể HMAC tại thời điểm chạy. Mã của bạn nên chấp nhận
  bất kỳ biến thể nào khớp với bộ mã hóa (cipher-suite) đã thương lượng.

### Các lỗi thường gặp {#common-mistakes}

1. **Dùng HMAC trên dữ liệu chưa tin cậy mà không xác minh trước.** Nếu
   bộ phân tích tải trọng (payload parser) bị sập do đầu vào sai định dạng, bước kiểm tra thẻ sẽ không bao giờ
   chạy. Luôn làm theo thứ tự: phân tích độ dài → xác minh thẻ → phân tích thân dữ liệu.

2. **Tái sử dụng khóa giữa các giao thức.** Khóa HMAC phải được
   *tách miền* (domain-separated): một khóa cho mỗi giao thức, dẫn xuất qua HKDF từ một
   khóa chủ nếu cần.

3. **Cắt ngắn thẻ.** Một số giao thức cắt ngắn HMAC-SHA-256 xuống
   16 byte ("HMAC-SHA-256-128"). Điều này làm giảm mức độ bảo mật
   từ 128 bit xuống 64 bit (giới hạn nghịch lý ngày sinh). Đừng cắt ngắn trừ khi
   đặc tả yêu cầu tường minh (TLS 1.3 hay JWT JWS thì được; giao thức
   tùy ý của riêng bạn thì không).

---

## Poly1305 {#poly1305}

### Poly1305 là gì? {#what-is-poly1305}

Poly1305, được định nghĩa trong [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439),
là một **bộ xác thực dùng một lần kiểu Wegman-Carter**. Nó tạo ra thẻ 16-byte
từ khóa 32-byte và thông điệp có độ dài bất kỳ, với đặc điểm:

- **Rất nhanh** — nhanh hơn HMAC-SHA-256 khoảng ~10× khi chạy bằng phần mềm.
- **Dùng một lần** — khóa chỉ được phép sử dụng **đúng một lần**. Tuyệt đối không lặp lại. Tái sử dụng
  khóa sẽ giúp kẻ tấn công khôi phục được khóa chỉ từ hai thẻ.

Ràng buộc "dùng một lần" nghe có vẻ đáng sợ nhưng rất dễ thỏa mãn: hãy ghép
Poly1305 với một mã dòng dẫn xuất khóa mới từ cặp (khóa, nonce)
cho mỗi thông điệp. Đó chính xác là cách AEAD
ChaCha20-Poly1305 hoạt động — khóa Poly1305 là 32 byte đầu tiên
của `ChaCha20(key, counter=0, nonce)`.

### Khi nào nên dùng Poly1305 trực tiếp {#when-to-use-poly1305-directly}

Hầu như không bao giờ. Thay vào đó hãy dùng [`chacha20_poly1305`
AEAD](/vi/docs/stdlib/security/aead) — nó tự động xử lý việc dẫn xuất khóa
cho từng thông điệp và kết hợp xác thực với mã hóa.

Kiểu `Poly1305` được công khai ra ngoài vì:

- Bạn có thể đang triển khai một **AEAD tùy chỉnh** sử dụng Poly1305
  theo cách khác (ví dụ: lớp bên trong của một lược đồ xác thực lồng nhau,
  hoặc một biến thể phục vụ nghiên cứu học thuật).
- Bạn có thể đang tích hợp một giao thức (ví dụ: các trường `mac1` /
  `mac2` của Wireguard) vốn dùng Poly1305 trực tiếp với một khóa tạm thời.

Nếu không thuộc hai trường hợp trên: hãy dùng `chacha20_poly1305` hoặc HMAC.

### API {#api-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac,
    KEY_SIZE, TAG_SIZE,
};

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// Dạng luồng
public type Poly1305 is { ... };
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
}

// Gọi một lần
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
```

### Ví dụ nhanh {#quick-example}

```verum
// ⚠ KHÔNG BAO GIỜ dùng cùng một khóa hai lần với Poly1305!
// Cách dùng thực tế: dẫn xuất `poly_key` qua ChaCha20(master_key, counter=0, nonce).
let poly_key: Poly1305Key = derive_one_time_key();
let tag = poly1305_mac(&poly_key, message);
// ... bên nhận tính lại cùng thẻ đó, so sánh bằng constant_time_eq ...
```

### Thuật toán — dành cho chuyên gia {#algorithm-for-professionals-1}

RFC 8439 §2.5. Tính toán trên trường nguyên tố GF(2^130 − 5):

```
1. Chia khóa 32-byte thành r (16 byte thấp) và s (16 byte cao).
2. Kẹp bit (clamp) r: xóa 4 bit cao của các byte 3,7,11,15 và 2 bit thấp của 4,8,12.
3. Bộ tích lũy a = 0.
4. Với mỗi khối 16-byte m của đầu vào (khối cuối được đệm 0 với
   byte 0x01 đặt ngay sau byte nội dung cuối cùng):
      a = (a + interpret_as_integer(m) + 2^128) * r   (mod p)
5. Tag = (a + s) mod 2^128    (tuần tự hóa theo thứ tự little-endian)
```

Số hạng `2^128` ở bước 4 là bit "1" ngầm định được nối thêm vào mỗi
khối đầy; các khối cuối ngắn hơn được đặt bit này một cách tường minh bên trong
khối đã đệm.

Bản tham chiếu của Verum lưu `a` dưới dạng năm đoạn 26-bit trong `UInt32`, thực hiện
phép nhân bằng thuật toán nhân cơ bản rút gọn trễ (schoolbook lazy reduction) sang các giá trị trung gian `UInt64`,
và lan truyền nhớ (carry) một lần mỗi khối. Bước rút gọn cuối cùng
sử dụng phép trừ có điều kiện theo thời gian hằng số thông qua mặt nạ nhớ (carry mask)
(không có nhánh rẽ phụ thuộc vào bí mật).

`@cfg(feature = "crypto-accel")` thay thế phép nhân bên trong bằng các biến thể vector hóa
AVX2 / NEON sử dụng rút gọn trễ — thông lượng điển hình đạt
2–4 GiB/s so với ~100 MiB/s của bản tham chiếu.

### Lý do của việc kẹp bit (clamping) {#clamping-rationale}

Kẹp bit `r` (dùng mặt nạ đưa một số bit nhất định về 0) là yếu tố giúp Poly1305
đạt được tính an toàn dùng một lần về mặt lý thuyết thông tin. Phép kẹp bit đảm bảo rằng
phân phối của `r * (a + m + 2^128) mod p` trên tập `r` đã kẹp bit ngẫu nhiên đồng đều
là gần như đồng đều — nhờ đó cận băm phổ quát Wegman-Carter chuẩn được áp dụng.

Việc bỏ qua hoặc sửa đổi phép kẹp bit **sẽ phá hủy hoàn toàn lập luận bảo mật**.
`Poly1305.new` tự động thực hiện kẹp bit — tuyệt đối không bỏ qua bước này.

### Lưu ý bảo mật {#security-considerations-1}

- **Khóa dùng một lần, không có ngoại lệ.** Việc tái sử dụng cùng cặp `(r, s)` cho
  hai thông điệp khác nhau cho phép kẻ tấn công khôi phục `r` và giả mạo
  thẻ tùy ý. Cấu trúc AEAD tồn tại chính là để
  ngăn chặn điều này bằng cách dẫn xuất khóa mới cho mỗi nonce.

- **Độ dài thẻ là 16 byte.** Không được cắt ngắn. Thẻ 128-bit là
  đầu ra chuẩn của Poly1305; thẻ ngắn hơn sẽ làm mất mức bảo mật xuống dưới
  ngưỡng chấp nhận được.

- **Xác minh theo thời gian hằng số.** Quy tắc giống như HMAC — so sánh thẻ
  bằng [`constant_time_eq`](/vi/docs/stdlib/subtle), không dùng `==`.

- **Poly1305 không phải là hàm băm.** Khóa `(r, s)` là thành phần cốt lõi của
  bảo mật; Poly1305 không có khóa là vô nghĩa.

### Vector kiểm thử — RFC 8439 {#test-vectors-rfc-8439}

Kiểm tra mẫu (RFC 8439 §2.5.2):

```
r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
s = đã nhúng sẵn trong bài kiểm thử; khóa 32-byte đầy đủ:
key = 85d6be7857556d337f4452fe42d506a8 0103808afb0db2fd4abff6af4149f51b
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

---

## Bố cục tệp {#file-layout}

| Tệp | Vai trò |
|---|---|
| `core/mac/hmac.vr` | HMAC-SHA-{256, 384, 512} |
| `core/mac/poly1305.vr` | Poly1305 |

## Các mô-đun liên quan {#related-modules}

- [`core.hash.crypto`](/vi/docs/stdlib/hash) — thành phần nền tảng SHA-2
  mà HMAC xây dựng dựa trên đó.
- [`core.security.kdf.hkdf`](/vi/docs/stdlib/security/kdf) — sử dụng HMAC
  làm hàm giả ngẫu nhiên (PRF) nền tảng.
- [`core.security.aead`](/vi/docs/stdlib/security/aead) — AEAD
  ChaCha20-Poly1305, là cách Poly1305 thực sự được sử dụng trong
  TLS / QUIC.
- [`core.subtle.constant_time`](/vi/docs/stdlib/subtle) —
  so sánh thẻ theo thời gian hằng số (bắt buộc).

## Tài liệu tham khảo {#references}

- [RFC 2104 — HMAC](https://datatracker.ietf.org/doc/html/rfc2104)
- [RFC 4231 — Identifiers and test vectors for HMAC-SHA-2](https://datatracker.ietf.org/doc/html/rfc4231)
- [RFC 8439 — ChaCha20-Poly1305 for IETF protocols](https://datatracker.ietf.org/doc/html/rfc8439)
- Bellare, Canetti, Krawczyk, "Keying Hash Functions for Message
  Authentication" (1996) — chứng minh bảo mật cho HMAC.
- Bernstein, "The Poly1305-AES message-authentication code" (2005).
