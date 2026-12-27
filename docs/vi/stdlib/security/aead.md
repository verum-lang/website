---
sidebar_position: 6
title: "aead — Mã hóa AEAD (AES-GCM, ChaCha20-Poly1305)"
description: "Mã hóa có xác thực với dữ liệu liên kết. AES-128/256-GCM và ChaCha20-Poly1305. Tầng AEAD được TLS 1.3 và QUIC sử dụng."
status: unverified
status_detail: "Ring 1.5 (nguyên thủy byte). Các bản cài đặt thuần Verum cho AES-GCM và ChaCha20-Poly1305. Các bộ kiểm thử vẫn chưa được xác minh trong bảng kiểm kê tuân thủ; kiểm thử vector đáp án chuẩn trên trình thông dịch đạt trong khi AOT gốc gặp chung giới hạn hạ bậc trường mảng byte đóng gói."
locale: "vi"
canonicalId: "stdlib/security/aead"
canonicalSha256: "b66ac55faa9e824b"
slug: "/vi/docs/stdlib/security/aead"
---

# `core.security.aead` — mã hóa có xác thực {#core-security-aead-authenticated-encryption}

**Ring 1.5 (`byte-primitive`) — Mã hóa có xác thực với dữ liệu liên kết thuần Verum**

## Bắt đầu nhanh {#quick-start}

Niêm phong và mở một thông điệp bằng `chacha20_poly1305_seal` / `chacha20_poly1305_open`, đồng thời kiểm chứng rằng việc giả mạo dữ liệu liên kết (AAD) sẽ làm xác thực thất bại:

```verum
mount core.security.aead.chacha20_poly1305.{
    chacha20_poly1305_seal, chacha20_poly1305_open,
};
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};

fn main() {
    let key: ChaChaKey = [0x42 as Byte; 32];
    let nonce: ChaChaNonce = [0x07 as Byte; 12];
    let aad: &[Byte] = b"header:v1";
    let plaintext: &[Byte] = b"hello authenticated world";

    let mut sealed: List<Byte> = [];
    chacha20_poly1305_seal(&key, &nonce, aad, plaintext, &mut sealed).unwrap();
    assert_eq(sealed.len(), plaintext.len() + 16);

    let mut opened: List<Byte> = [];
    chacha20_poly1305_open(&key, &nonce, aad, sealed.as_slice(), &mut opened).unwrap();
    assert_eq(opened.len(), plaintext.len());
    let mut i = 0;
    while i < plaintext.len() {
        assert_eq(opened[i], plaintext[i]);
        i = i + 1;
    }

    // Giả mạo AAD làm xác thực thất bại một cách rõ ràng
    let mut bad_out: List<Byte> = [];
    assert(chacha20_poly1305_open(&key, &nonce, b"header:v2", sealed.as_slice(), &mut bad_out).is_err());
    print(f"aead ok: sealed={sealed.len()} bytes, opened={opened.len()} bytes\n");
}
```

## AEAD là gì và tại sao nó lại quan trọng? {#what-is-aead-and-why-does-it-matter}

**AEAD** là viết tắt của **A**uthenticated **E**ncryption with
**A**ssociated **D**ata (Mã hóa có xác thực với dữ liệu liên kết). Đây là cách thức hiện đại, *bắt buộc* để
mã hóa dữ liệu có thể bị can thiệp khi truyền tải.

Một lược đồ AEAD thực hiện ba việc trong một lần gọi duy nhất:

1. **Mã hóa** bản rõ → bản mã (sử dụng khóa dùng chung + nonce duy nhất).
2. **Xác thực** bản mã — tạo ra một thẻ ngắn (16 byte) mà bên nhận sẽ kiểm tra.
3. **Xác thực dữ liệu liên kết (AAD)** — các byte bổ sung *không* được mã hóa
   nhưng *được* bảo vệ bởi thẻ (tiêu đề gói tin, siêu dữ liệu định tuyến, …).

Nếu bản mã hoặc AAD bị sửa đổi trên đường truyền, quá trình giải mã thất bại
dứt khoát với lỗi `TagMismatch` — bản rõ không bao giờ bị lộ ra.
Điều này ngăn chặn toàn bộ các lớp tấn công:

- **Lật bit (Bit-flipping)** trong bản mã (cuộc tấn công chế độ CTR kinh điển).
- **Tấn công padding-oracle** (cuộc tấn công chế độ CBC kinh điển).
- **Tấn công bản mã chọn lọc (Chosen-ciphertext)** nói chung.

TLS 1.3 (RFC 8446) yêu cầu AEAD. QUIC (RFC 9001) yêu cầu AEAD.
Các bộ mã hóa CBC "mã hóa rồi MAC" (encrypt-then-MAC) cũ của TLS 1.2 đã bị
loại bỏ vì chúng là một giải pháp chắp vá AEAD dễ sai sót tinh vi trong việc kiểm chứng MAC
ở nhiều bản triển khai.

Nếu bạn đang mã hóa dữ liệu sẽ được lưu trữ hoặc truyền đi: hãy dùng
một AEAD. Không dùng AES thô + HMAC thô. Không dùng CBC + HMAC-rồi-mã-hóa.
Hãy dùng AEAD. Mọi lúc.

## Hai AEAD, một hình dạng API {#two-aeads-one-api-shape}

```text
┌──────────────────────────────────────────────────────────────────┐
│                 API AEAD (cùng hình dạng cho cả hai)             │
│                                                                  │
│  encrypt(iv, aad, pt, &mut ct, &mut tag)                         │
│  decrypt(iv, aad, ct, &tag, &mut pt) -> Result<(), Error>        │
│  *_seal(key, iv, aad, pt, &mut sealed)  // ciphertext || tag     │
│  *_open(key, iv, aad, sealed, &mut pt)                           │
└──────────────────────────────────────────────────────────────────┘
            │                                    │
            ▼                                    ▼
   ┌────────────────────┐              ┌──────────────────────────┐
   │  AES-128/256-GCM   │              │  ChaCha20-Poly1305       │
   │                    │              │                          │
   │  NIST SP 800-38D   │              │  RFC 8439 §2.8           │
   │  Thuần Verum       │              │  Thuần Verum (ARX)       │
   │  Mặc định TLS/QUIC │              │  Phần mềm thời gian hằng │
   └────────────────────┘              └──────────────────────────┘
```

Cả hai AEAD đều phơi bày cùng một hợp đồng `encrypt(iv, aad, plaintext, &mut ct,
&mut tag)` / `decrypt(iv, aad, ct, &tag, &mut pt)`, trả về
`Result<(), GcmError>` đối với AES-GCM và `Result<(), AeadError>` đối với
ChaCha20-Poly1305.

## Tôi nên dùng AEAD nào? {#which-aead-should-i-use}

| Kịch bản | Khuyến nghị |
|---|---|
| Máy chủ có AES-NI, mã hóa khối lượng lớn | AES-128-GCM hoặc AES-256-GCM |
| Máy khách di động, nhạy cảm với pin | ChaCha20-Poly1305 |
| Hệ thống nhúng không có tăng tốc AES | ChaCha20-Poly1305 |
| Bạn cần bảo mật dài hạn (50+ năm) | AES-256-GCM |
| Bạn đang lưu trữ dữ liệu tĩnh (data at rest) | cái nào cũng được — AES-256-GCM phổ biến |
| Tương tác với TLS 1.3 | được thương lượng khi bắt tay (handshake) |
| Tương tác với QUIC | kế thừa thương lượng của TLS 1.3 |

Khi còn phân vân, **hãy làm theo khuyến nghị của đặc tả giao thức**. Đối với
các thiết kế mới không bị ràng buộc bởi giao thức, **AES-128-GCM trên máy chủ
có AES-NI, ChaCha20-Poly1305 trên máy không có** — đây cũng chính là thứ mà
TLS 1.3 thực sự thương lượng trong thực tế.

## Ba quy tắc cứng — hãy đọc kỹ hai lần {#the-three-hard-rules-read-twice}

1. **Không bao giờ dùng lại một nonce với cùng một khóa.** Không một lần nào. Việc tái sử dụng
   nonce phá vỡ cả AES-GCM và ChaCha20-Poly1305 một cách *thảm khốc*
   — kẻ tấn công có thể khôi phục khóa xác thực và giả mạo
   các thông điệp tùy ý. Thư viện chuẩn cung cấp AES-GCM và
   ChaCha20-Poly1305; các lược đồ chống lạm dụng nonce như
   AES-GCM-SIV và XChaCha20-Poly1305 nonce mở rộng hiện chưa được
   cung cấp. Đối với mọi bộ mã hóa được phân phối, các nonce phải **duy nhất trên mỗi
   cặp (khóa, thông điệp)**.

2. **Không bao giờ cắt ngắn thẻ.** Toàn bộ thẻ 16 byte là
   đảm bảo xác thực. Việc cắt ngắn xuống 8 hoặc 12 byte
   làm suy yếu đáng kể giới hạn chống giả mạo.

3. **Không bao giờ để lộ bản rõ từng phần từ một lần giải mã thất bại.**
   Thư viện đã thực thi sẵn điều này: `decrypt` kiểm chứng thẻ *trước khi*
   tiết lộ bất kỳ bản rõ nào. Nếu bạn gọi trực tiếp các nguyên thủy cấp thấp hơn,
   bạn phải bảo toàn bất biến này.

Đây không phải là những đặc thù riêng của Verum — chúng là các quy tắc AEAD phổ quát.
Mọi hệ thống triển khai AEAD an toàn đều tuân thủ chúng.

---

## AES-GCM — `core.security.aead.aes_gcm` {#aes-gcm}

### AES-GCM là gì? {#what-is-aes-gcm}

AES-GCM kết hợp AES ở **chế độ Counter** (để bảo mật tính bí mật) với
**GHASH** (một MAC băm đa thức trên trường GF(2^128)). Được định nghĩa trong
[NIST SP 800-38D (2007)](https://doi.org/10.6028/NIST.SP.800-38D).
Được chuẩn hóa trong TLS từ phiên bản 1.2 trở đi và bắt buộc trong TLS 1.3.

### API {#api}

```verum
mount core.security.aead.aes_gcm.{
    Aes128Gcm, Aes256Gcm,
    GcmError,
    GCM_IV_LEN,                 // 12
    GCM_TAG_LEN,                // 16
    GCM_MAX_PT_BYTES_PER_NONCE, // 68_719_476_704 (2^36 - 32)
    aes128_gcm_seal, aes128_gcm_open,
    aes256_gcm_seal, aes256_gcm_open,
};

public type GcmError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement Aes128Gcm {
    public fn new(key: &AesKey128) -> Aes128Gcm;

    public fn encrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), GcmError>;
}

// Aes256Gcm — hình dạng giống hệt; khóa là &AesKey256 (32 byte)
```

### IV 12 byte — quy ước của TLS/QUIC {#12-byte-iv-the-tls-quic-convention}

API của chúng tôi **chỉ** chấp nhận IV 12 byte. NIST SP 800-38D cũng cho phép
các IV có độ dài tùy ý thông qua phép dẫn xuất nội bộ `GHASH(IV || 0^s || len(IV))`,
nhưng:

- IV 12 byte sử dụng cấu trúc trực tiếp `J_0 = IV || 0x00000001`
  (nhanh hơn, đơn giản hơn).
- Mọi giao thức hiện đại (TLS 1.3, QUIC, tài liệu gốc GCM-SIV,
  IPsec ESP) đều chuẩn hóa ở mức 12 byte.
- Các độ dài IV không chuẩn là một cái bẫy dễ dùng sai: phép dẫn xuất GHASH
  dự phòng tốn thêm một khối AES-ECB và làm rối mô hình
  tính duy nhất của nonce.

Bằng cách chỉ phơi bày đường dẫn 12 byte, chúng tôi giúp việc vô tình viết mã
tái sử dụng nonce trở nên khó xảy ra hơn.

### Ví dụ nhanh {#quick-example}

```verum
mount core.security.cipher.aes.{AesKey128};
mount core.security.aead.aes_gcm.{Aes128Gcm, GcmError};

fn round_trip(
    key: &AesKey128,
    iv: &[Byte; 12],
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, GcmError> {
    let cipher = Aes128Gcm.new(key);

    // Đóng gói (Seal)
    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    cipher.encrypt(iv, aad, pt, &mut ct, &mut tag);

    // … gửi ct + tag (và aad) qua mạng …

    // Mở gói (Open)
    let mut recovered = List.with_capacity(ct.len());
    cipher.decrypt(iv, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### AES-256-GCM {#aes-256-gcm}

```verum
mount core.security.cipher.aes.{AesKey256};
mount core.security.aead.aes_gcm.{Aes256Gcm};

// 32 byte, từ kho lưu trữ khóa của bạn
let key: AesKey256 = load_key();
let cipher = Aes256Gcm.new(&key);
// API encrypt/decrypt giống hệt Aes128Gcm
```

### Thuật toán — dành cho chuyên gia {#algorithm-for-professionals}

#### Thiết lập {#setup}

```
H    = E_K(0^128)                    # "khóa con băm" — khóa GHASH
J_0  = IV || 0x00 0x00 0x00 0x01     # bộ đếm ban đầu (trường hợp IV 96-bit)
```

#### Mã hóa {#encrypt}

```
C = GCTR_K(inc_32(J_0), P)           # chế độ counter bắt đầu tại J_0+1
S = GHASH_H(A || pad_to_16 || C || pad_to_16 || len(A) || len(C))
T = E_K(J_0) XOR S                   # thẻ xác thực
```

- `GCTR_K(counter, plain)` thực hiện XOR bản rõ với `E_K(counter)`,
  `E_K(counter+1)`, `E_K(counter+2)`, …
- `GHASH_H(X)` là hàm băm đa thức trong GF(2^128) dùng khóa H;
  đa thức rút gọn `x^128 + x^7 + x^2 + x + 1`.

#### Giải mã {#decrypt}

Kiểm chứng thẻ *trước*:

```
S'  = GHASH_H(A || pad || C || pad || len(A) || len(C))
T'  = E_K(J_0) XOR S'
if T' != T:   return Err(TagMismatch)
else:         return GCTR_K(inc_32(J_0), C)
```

Phép so sánh thẻ sử dụng
[`constant_time_eq`](/vi/docs/stdlib/subtle) — thiết yếu để
ngăn chặn các cuộc tấn công định thời vốn có thể cho phép kẻ tấn công giả mạo
thẻ từng byte một.

### Chi tiết nội bộ và cài đặt GHASH {#ghash-internals-and-implementation}

GHASH là một hàm băm phổ quát Wegman-Carter trong GF(2^128). Với mỗi
khối 16 byte, XOR nó vào bộ tích lũy, sau đó nhân bộ tích lũy
với `H` trong GF(2^128). Đa thức rút gọn được
biểu diễn đảo ngược bit là `0xE1` ở byte cao của một khối 16 byte
— xem `core/security/aead/aes_gcm.vr` (`gf_mul`).

`core.security.aead.aes_gcm` là một bản cài đặt **thuần Verum** không có
lớp đệm C FFI và không có các cờ tính năng tăng tốc phần cứng riêng biệt.
Vì bộ mã khối AES thuần Verum nền tảng sử dụng bảng tra cứu S-box, hãy ưu
tiên `ChaCha20Poly1305` khi cần thực thi phần mềm thuần túy theo thời gian
hằng trên phần cứng dùng chung.

Để đóng khung trên đường truyền trong một lời gọi (`ciphertext || tag`),
mô-đun cũng cung cấp `aes128_gcm_seal`, `aes128_gcm_open`, `aes256_gcm_seal`,
và `aes256_gcm_open`.

---

## ChaCha20-Poly1305 — `core.security.aead.chacha20_poly1305` {#chacha20-poly1305}

### Nó là gì? {#what-is-it}

Cấu trúc AEAD RFC 8439 kết hợp ChaCha20 với Poly1305. Vẻ đẹp
của thiết kế này:

- **Poly1305 là một MAC dùng một lần (one-time MAC)** — nhưng cấu trúc này dẫn xuất một
  khóa Poly1305 mới cho mỗi thông điệp từ `ChaCha20(key, counter=0, nonce)`.
- Mỗi cặp (key, nonce) duy nhất nhận được một khóa Poly1305 độc lập của riêng nó.
  Kỷ luật khóa dùng một lần diễn ra tự động — bạn không cần phải
  bận tâm về nó.
- Dữ liệu được mã hóa bằng `ChaCha20(key, counter=1..N, nonce)`.
- Mọi thứ chỉ chạy trên các phép ADD, XOR và nhân số nguyên trong các
  nguyên thủy nền tảng. **Tự nhiên có thời gian hằng số trong phần mềm.**

Đây là điều khiến nó trở thành AEAD được ưu tiên lựa chọn cho di động/nhúng.

### API {#api-1}

```verum
mount core.security.aead.chacha20_poly1305.{
    ChaCha20Poly1305,
    AeadError,
    KEY_SIZE,                       // 32
    NONCE_SIZE,                     // 12
    TAG_SIZE,                       // 16
    CHACHA_MAX_PT_BYTES_PER_NONCE,  // 274_877_906_880
    chacha20_poly1305_seal,
    chacha20_poly1305_open,
};

public type AeadError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement ChaCha20Poly1305 {
    public fn new(key: &ChaChaKey) -> ChaCha20Poly1305;

    public fn encrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), AeadError>;
}
```

Bí danh kiểu nonce: `ChaChaNonce` từ `cipher/chacha20.vr` cũng
là `[Byte; 12]`, vì vậy nó có thể được sử dụng thay thế cho nhau với kiểu
`[Byte; 12]` của các tham số AEAD.

### Ví dụ nhanh {#quick-example-1}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};
mount core.security.aead.chacha20_poly1305.{ChaCha20Poly1305, AeadError};

fn round_trip(
    key: &ChaChaKey,
    nonce: &ChaChaNonce,
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, AeadError> {
    let aead = ChaCha20Poly1305.new(key);

    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    aead.encrypt(nonce, aad, pt, &mut ct, &mut tag);

    let mut recovered = List.with_capacity(ct.len());
    aead.decrypt(nonce, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### Thuật toán — RFC 8439 §2.8.1 {#algorithm-rfc-8439-2-8-1}

```
# Dẫn xuất khóa Poly1305 dùng một lần từ khối ChaCha20 đầu tiên.
poly_key = ChaCha20(key, counter=0, nonce)[0..32]

# Mã hóa bản rõ bắt đầu từ counter=1.
ciphertext = ChaCha20_XOR(key, counter=1, nonce, plaintext)

# Xây dựng đầu vào cho MAC.
mac_data =
      AAD        || zero_pad_to_16(AAD)
   || ciphertext || zero_pad_to_16(ciphertext)
   || le64(len(AAD)) || le64(len(ciphertext))

# Tính thẻ xác thực.
tag = Poly1305(poly_key, mac_data)
```

Kiểm chứng: tính lại `tag` từ bản mã+AAD nhận được,
so sánh với thẻ trên đường truyền bằng `constant_time_eq`, sau đó và chỉ sau đó
mới giải mã bằng ChaCha20_XOR.

### Ghi chú triển khai {#implementation-notes}

`core.security.aead.chacha20_poly1305` chạy hoàn toàn bằng Verum thuần túy
trên nền `core.security.cipher.chacha20` và `core.mac.poly1305`, không dùng
tra cứu bảng và không có các cờ tính năng tăng tốc phần cứng riêng biệt. Để
đóng khung `ciphertext || tag` trong một lời gọi, hãy dùng
`chacha20_poly1305_seal` và `chacha20_poly1305_open`.

### Vector kiểm thử — RFC 8439 §2.8.2 {#test-vectors-rfc-8439-2-8-2}

```text
key       = 80 81 82 83 84 85 86 87 88 89 8a 8b 8c 8d 8e 8f
            90 91 92 93 94 95 96 97 98 99 9a 9b 9c 9d 9e 9f
nonce     = 07 00 00 00 40 41 42 43 44 45 46 47
aad       = 50 51 52 53 c0 c1 c2 c3 c4 c5 c6 c7
plain     = "Ladies and Gentlemen of the class of '99: If I could
             offer you only one tip for the future, sunscreen would be it."
ciphertext= d3 1a 8d 34 64 8e 60 db 7b 86 af bc 53 ef 7e c2
            a4 ad ed 51 29 6e 08 fe a9 e2 b5 a7 36 ee 62 d6
            3d be a4 5e 8c a9 67 12 82 fa fb 69 da 92 72 8b
            1a 71 de 0a 9e 06 0b 29 05 d6 a5 b6 7e cd 3b 36
            92 dd bd 7f 2d 77 8b 8c 98 03 ae e3 28 09 1b 58
            fa b3 24 e4 fa d6 75 94 55 85 80 8b 48 31 d7 bc
            3f f4 de f0 8e 4b 7a 9d e5 76 d2 65 86 ce c6 4b
            61 16
tag       = 1a e1 0b 59 4f 09 e2 6a 7e 90 2e cb d0 60 06 91
```

---

## Các cân nhắc bảo mật — dùng chung cho cả hai AEAD {#security-considerations-shared-by-both-aeads}

### Tính duy nhất của nonce — quy tắc số 1 {#nonce-uniqueness-the-1-rule}

Cả AES-GCM và ChaCha20-Poly1305 đều **bị phá vỡ thảm khốc** nếu một
cặp (khóa, nonce) mã hóa hai thông điệp khác nhau:

- Kẻ tấn công thực hiện XOR hai bản mã và thu được phép XOR của hai
  bản rõ — lỗ hổng mã dòng kinh điển.
- Tệ hơn, kẻ tấn công có thể khôi phục khóa xác thực và giả mạo
  các thông điệp tùy ý cho cặp (khóa, nonce) đó.

Các chiến lược đảm bảo tính duy nhất:

1. **Nonce dựa trên bộ đếm** — duy trì một bộ đếm 64-bit cho mỗi khóa,
   tuần tự hóa vào 8 byte thấp của nonce 12 byte. Đây là cấu trúc
   TLS / QUIC phổ biến nhất.
2. **Nonce 96-bit ngẫu nhiên** — ~2^48 nonce trước khi chạm ngưỡng xung đột
   sinh nhật (birthday-bound). Chấp nhận được cho vài tỷ thông điệp trên mỗi khóa.
3. **XOR với một số thứ tự** — TLS 1.3 thực tế thực hiện XOR số thứ tự
   bản ghi (record sequence number) của nó vào một IV tĩnh cố định theo khóa. Cách này
   tất định nhưng vẫn đảm bảo tính duy nhất miễn là số thứ tự không bị tràn quay vòng.

API của Verum **không** cưỡng chế tính duy nhất của nonce — đó là trách nhiệm
của bên gọi. Nếu bạn thấy mình chưa chắc chắn, hãy tra cứu xem giao thức
mục tiêu của bạn thực hiện điều đó như thế nào.

### Giới hạn độ dài thông điệp {#message-length-limits}

- **AES-GCM**: tối đa `2^36 - 32 = ~64 GiB` mỗi thông điệp. Giới hạn này
  xuất phát từ bộ đếm 32-bit + kích thước khối 128-bit. Hãy xoay vòng khóa
  trước khi tiệm cận ngưỡng này.
- **ChaCha20-Poly1305**: tối đa `2^38 - 64 = 274_877_906_880` byte (~256 GiB) mỗi thông điệp (`(2^32 - 1) × 64`, vì bộ đếm `0` dùng để dẫn xuất khóa Poly1305 dùng một lần).

Trong thực tế, TLS 1.3 xoay vòng khóa *rất xa* bên dưới các giới hạn này
(cứ mỗi 2^24 ≈ 16 triệu bản ghi).

### Giả mạo thẻ {#tag-forgery}

Cả hai AEAD đều có thẻ 128-bit. Việc giả mạo đòi hỏi trung bình 2^128 lần đoán —
bất khả thi về mặt tính toán. Không được cắt ngắn.

### Ngữ nghĩa của dữ liệu liên kết đã xác thực (AAD) {#authenticated-associated-data-aad-semantics}

- AAD được xác thực nhưng **không được mã hóa**. Nó truyền đi ở dạng
  rõ.
- Công dụng điển hình: các tiêu đề giao thức (loại bản ghi TLS, số gói tin
  QUIC, siêu dữ liệu định tuyến).
- AAD + bản rõ được gắn kết về mặt mật mã. Sửa đổi bất kỳ phần nào
  mà không có khóa → `TagMismatch`.

KHÔNG đưa bí mật vào AAD. Nó là bản rõ.

### Khi nào ChaCha20-Poly1305 an toàn hơn đôi chút {#when-chacha20-poly1305-is-slightly-safer}

ChaCha20-Poly1305 có một lợi thế kiến trúc so với AES-GCM: nó
KHÔNG cần một bản triển khai AES thời gian hằng số (điều rất khó làm
trong phần mềm). Trên các nền tảng không có AES-NI, AES tham chiếu
trở thành đường dẫn dễ bị tổn thương bởi tấn công định thời bộ nhớ đệm (cache-timing);
ChaCha20 tự nhiên an toàn trước tấn công định thời.

Vì lý do này, AWS khuyến nghị ChaCha20-Poly1305 cho mã hóa phía máy khách
trên thiết bị di động, và Google ưu tiên mạnh mẽ nó cho
QUIC trên Android.

---

## Bố cục tệp {#file-layout}

| Tệp | Vai trò |
|---|---|
| `core/security/aead/aes_gcm.vr` | AES-128-GCM + AES-256-GCM |
| `core/security/aead/chacha20_poly1305.vr` | ChaCha20-Poly1305 AEAD |

## Các mô-đun liên quan {#related-modules}

- [`core.security.cipher.aes`](/vi/docs/stdlib/security/cipher#aes) — mã khối nền tảng.
- [`core.security.cipher.chacha20`](/vi/docs/stdlib/security/cipher#chacha20) — mã dòng nền tảng.
- [`core.mac.poly1305`](/vi/docs/stdlib/mac#poly1305) — MAC dùng một lần bên trong ChaCha20-Poly1305.
- [`core.subtle.constant_time`](/vi/docs/stdlib/subtle) — kiểm chứng thẻ thời gian hằng số.
- [`core.security.kdf.hkdf`](/vi/docs/stdlib/security/kdf) — thường dùng để dẫn xuất khóa AEAD từ một bí mật dùng chung.

## Tài liệu tham khảo {#references}

- [NIST SP 800-38D](https://doi.org/10.6028/NIST.SP.800-38D) — AES-GCM / GMAC
- [RFC 8439 §2.8](https://datatracker.ietf.org/doc/html/rfc8439#section-2.8) — ChaCha20-Poly1305 AEAD
- [RFC 5116](https://datatracker.ietf.org/doc/html/rfc5116) — giao diện AEAD
- [RFC 7905](https://datatracker.ietf.org/doc/html/rfc7905) — bộ mã hóa TLS ChaCha20-Poly1305
- [RFC 8446 §5.2](https://datatracker.ietf.org/doc/html/rfc8446#section-5.2) — cách dùng AEAD trong TLS 1.3
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — bảo vệ gói tin QUIC
- Rogaway, "Authenticated encryption and the GCM security proof" (2004)
