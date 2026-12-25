---
sidebar_position: 4
title: kdf — dẫn xuất khóa HKDF
description: HKDF (RFC 5869) trên SHA-256 / SHA-384 / SHA-512 — hàm dẫn xuất khóa tiêu chuẩn cho TLS 1.3, QUIC và các giao thức hiện đại.
locale: "vi"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "edf9fcc4cf6f7ff3"
slug: "/vi/docs/stdlib/security/kdf"
---

# `core.security.kdf` — dẫn xuất khóa HKDF {#core-security-kdf-hkdf-key-derivation}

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
    | OutputTooLong { requested: Int, limit: Int }
    | InvalidPrk { len: Int };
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
mount core.security.ecc.x25519.{X25519};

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

    hkdf_sha256(salt, &shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, &shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, &shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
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

    Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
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

```
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)

struct {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " + Label;
    opaque context<0..255> = Context;
} HkdfLabel;
```

Cấu trúc `HkdfLabel` đó trở thành tham số `info`. Tiền tố `"tls13 "` mang lại cho TLS 1.3 sự phân tách miền riêng biệt với các giao thức khác sử dụng cùng HKDF.

Thư viện chuẩn của Verum cung cấp HKDF ở mức nguyên thủy; lớp bọc `HKDF-Expand-Label` của TLS 1.3 nằm trong `core.net.tls` vì cách mã hóa của nó đặc thù cho TLS. Phép dẫn xuất khóa tương đương của QUIC (RFC 9001) tái sử dụng nguyên văn `HKDF-Expand-Label` của TLS 1.3.

## Hiệu năng {#performance}

Chi phí của HKDF-Expand bị chi phối bởi các lời gọi HMAC trong chuỗi của nó: một phép HMAC cho mỗi `HashLen` byte đầu ra. Với bản tham chiếu HMAC thuần Verum:

| Kích thước đầu ra | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 B | ~10 µs | ~13 µs | ~13 µs |
| 256 B | ~80 µs | ~100 µs | ~100 µs |
| 4 KiB | ~1.3 ms | ~1.6 ms | ~1.6 ms |

## Vector kiểm thử — RFC 5869 §A {#test-vectors-rfc-5869-a}

Kiểm tra nhanh:

```
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

Kiểm chứng VCS: `vcs/specs/L1-core/security/hmac_hkdf.vr` (kiểm tra hình thái) cùng các lượt chạy theo RFC 5869 trong `L1-core/security/run/`.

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

## Bố cục tệp {#file-layout}

| Tệp | Vai trò |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} |

## Các mô-đun liên quan {#related-modules}

- [`core.mac.hmac`](/vi/docs/stdlib/mac) — PRF nền.
- [`core.hash.crypto`](/vi/docs/stdlib/hash) — các hàm băm dùng để tạo khóa cho HMAC.
- [`core.net.tls`](/vi/docs/stdlib/net/tls/) — tiêu thụ HKDF cho lịch trình khóa TLS 1.3.

## `pbkdf2` — KDF dựa trên mật khẩu (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

HKDF là bộ kéo giãn vật liệu khóa đầu vào dành cho các bí mật vốn đã có entropy cao (ví dụ bí mật chung dẫn xuất từ DH). PBKDF2 là bộ kéo giãn dựa trên vòng lặp dành cho **đầu vào có entropy thấp** — mật khẩu.

```verum
mount core.security.kdf.pbkdf2.{
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

let derived = pbkdf2_hmac_sha256(
    password_bytes, salt_bytes,
    600_000_u32,    // Mức cơ sở NIST SP 800-63B 2024
    32,             // số byte đầu ra
)?;
```

Độ dài đầu ra bị giới hạn tối đa ở 1 MiB. Đầu vào có số vòng lặp bằng 0 bị từ chối. Ba độ rộng PRF khớp với họ HMAC hiện có — hãy chọn độ rộng khớp với độ dài khóa ở tầng sau của bạn.

Đối với **giao thức băm mật khẩu** bậc cao hơn với chuỗi định dạng mô-đun PHC, ngưỡng tối thiểu số vòng lặp và kiểm chứng thời gian hằng — hãy xem [`password_hash`](/vi/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format).

## Tài liệu tham khảo {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — Dẫn xuất vật liệu khóa
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver) — hướng dẫn số vòng lặp trình kiểm chứng mật khẩu (bản sửa đổi 2024 khuyến nghị ≥ 600k cho SHA-256).
- Krawczyk, "Cryptographic Extraction and Key Derivation" (2010) — chứng minh bảo mật HKDF.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — `HKDF-Expand-Label` của TLS 1.3.
