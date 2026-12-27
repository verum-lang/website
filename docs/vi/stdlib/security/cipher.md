---
sidebar_position: 5
title: cipher — AES + ChaCha20
description: Các nguyên thủy mã khối (AES) và mã dòng (ChaCha20). Được dùng nội bộ bởi các cấu trúc AEAD; hiếm khi dùng trực tiếp.
status: unverified
status_detail: "Vòng 1.5 (byte-primitive). Triển khai AES-128/256 và ChaCha20 thuần Verum. Các bộ kiểm thử tuân thủ vẫn chưa được xác minh trong danh mục; các vector FIPS 197 một khối của AES đạt trên cả trình thông dịch và AOT, và ChaCha20 đạt dưới trình thông dịch."
locale: "vi"
canonicalId: "stdlib/security/cipher"
canonicalSha256: "d434d404b2523e43"
slug: "/vi/docs/stdlib/security/cipher"
---

# `core.security.cipher` — mã đối xứng {#core-security-cipher-symmetric-ciphers}

**Vòng 1.5 (`byte-primitive`) — Mã khối AES-128/256 và mã dòng ChaCha20 thuần Verum**

## Bắt đầu nhanh {#quick-start}

Mã hóa và giải mã một khối 16 byte đơn lẻ bằng vector kiểm thử NIST FIPS 197 Phụ lục B (đối với dữ liệu ứng dụng, hãy ưu tiên [`core.security.aead`](/vi/docs/stdlib/security/aead)):

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128, aes128_encrypt_block, aes128_decrypt_block,
};

fn main() {
    // Khóa và khối bản rõ theo NIST FIPS 197 Phụ lục B
    let key: AesKey128 = [
        0x2b as Byte, 0x7e as Byte, 0x15 as Byte, 0x16 as Byte,
        0x28 as Byte, 0xae as Byte, 0xd2 as Byte, 0xa6 as Byte,
        0xab as Byte, 0xf7 as Byte, 0x15 as Byte, 0x88 as Byte,
        0x09 as Byte, 0xcf as Byte, 0x4f as Byte, 0x3c as Byte,
    ];
    let mut block: [Byte; 16] = [
        0x32 as Byte, 0x43 as Byte, 0xf6 as Byte, 0xa8 as Byte,
        0x88 as Byte, 0x5a as Byte, 0x30 as Byte, 0x8d as Byte,
        0x31 as Byte, 0x31 as Byte, 0x98 as Byte, 0xa2 as Byte,
        0xe0 as Byte, 0x37 as Byte, 0x07 as Byte, 0x34 as Byte,
    ];

    let rk = RoundKeys128.expand(&key);
    aes128_encrypt_block(&rk, &mut block);
    // Bản mã FIPS 197 Phụ lục B bắt đầu bằng 0x39, 0x25, 0x84, 0x1d
    assert_eq(block[0], 0x39 as Byte);
    assert_eq(block[1], 0x25 as Byte);
    assert_eq(block[2], 0x84 as Byte);
    assert_eq(block[3], 0x1d as Byte);

    aes128_decrypt_block(&rk, &mut block);
    assert_eq(block[0], 0x32 as Byte);
    assert_eq(block[1], 0x43 as Byte);
    print("aes-128 block round-trip ok\n");
}
```

## Hai bộ mã, đều được dùng qua AEAD {#two-ciphers-both-used-through-aead}

Verum cung cấp sẵn hai bộ mã đối xứng, mỗi bộ thuộc một *họ* khác nhau:

- **AES** — một *mã khối* (block cipher). Mã hóa hoặc giải mã từng khối có kích thước cố định (16 byte) một lúc. Mã khối chỉ trở thành lược đồ mã hóa hữu ích khi được bọc trong một *chế độ hoạt động* (CTR, GCM, CBC, ECB, …).
- **ChaCha20** — một *mã dòng* (stream cipher). Tạo ra một dòng khóa (keystream) để bạn XOR với bản rõ. Tự nhiên mã hóa mọi độ dài; không cần chia khối, không cần đệm (padding).

Trong mã Verum chạy thực tế (production), bạn hầu như sẽ không bao giờ dùng trực tiếp các bộ mã này — bạn sẽ dùng tầng [`aead`](/vi/docs/stdlib/security/aead), tầng này ghép nối từng bộ mã với một bộ xác thực và cung cấp API đóng gói/mở hoàn chỉnh mà TLS 1.3 và QUIC cần.

Mô-đun này tồn tại vì:

1. Các cấu trúc AEAD cần một lõi mã hóa sạch, cô lập và dễ kiểm toán. Tách biệt phần mã hóa khỏi phần xác thực giúp dấu vết kiểm toán rõ ràng hơn.
2. Một số giao thức sử dụng chính đáng các bộ mã thô — ví dụ **bảo vệ tiêu đề** (header protection) của QUIC sử dụng AES một khối (không kèm chế độ) để che mặt nạ số gói tin. Phần đó xây dựng trực tiếp trên `aes.vr`, bỏ qua tầng AEAD.
3. Hiếm khi, một ứng dụng muốn sử dụng XOR dòng khóa tùy chỉnh (ví dụ các giao thức dựa trên luồng tùy biến).

Nếu bạn muốn mã hóa dữ liệu ứng dụng, **hãy bỏ qua trang này và sử dụng [`aead`](/vi/docs/stdlib/security/aead).**

## Bộ mã nào ở bên dưới? {#which-cipher-underneath}

Sự lựa chọn thể hiện chủ yếu ở tầng AEAD:

| AEAD | Bộ mã nền | Hành vi phần mềm thời gian hằng |
|---|---|---|
| AES-128-GCM | AES-128 | Tham chiếu thuần Verum dùng bảng tra (xem [Kênh kề](#side-channels)) |
| AES-256-GCM | AES-256 | Tham chiếu thuần Verum dùng bảng tra (khóa 256-bit) |
| ChaCha20-Poly1305 | ChaCha20 | Tự nhiên đạt thời gian hằng trong phần mềm thuần túy (chỉ ARX, không tra bảng) |

Hướng dẫn lựa chọn:

- Ưu tiên **ChaCha20-Poly1305** khi bạn cần hành vi thời gian hằng (constant-time) dễ dự đoán trong phần mềm thuần túy hoặc khi triển khai trên nhiều loại phần cứng khác nhau.
- Dùng **AES-128-GCM** hoặc **AES-256-GCM** khi tính tương thích giao thức yêu cầu AES-GCM (ví dụ các bộ mã TLS 1.3 / QUIC) hoặc khi bắt buộc phải có biên an toàn khóa 256-bit.

---

## AES — `core.security.cipher.aes` {#aes}

### AES là gì? {#what-is-aes}

AES (Advanced Encryption Standard) là bộ mã đối xứng được triển khai rộng rãi nhất thế giới. NIST FIPS 197, năm 2001. Kích thước khối 128 bit, các kích thước khóa 128/192/256 bit. Verum hỗ trợ 128 và 256 — AES-192 được lược bỏ có chủ đích vì không có giao thức hiện đại nào thương lượng nó.

Riêng AES không phải là một lược đồ mã hóa — nó là một phép hoán vị giả ngẫu nhiên (PRP). Bạn đưa cho nó một khối 16 byte + một khóa, nó trả về một khối 16 byte đã biến đổi. Để mã hóa dữ liệu dài hơn, bạn kết hợp nó với một **chế độ hoạt động** (mode of operation) — CTR/GCM cho AEAD, CBC cho tương tác hệ thống cũ, ECB một khối chỉ dành cho các trường hợp chuyên biệt hiếm gặp (bảo vệ tiêu đề QUIC).

### API {#api}

```verum
mount core.security.cipher.aes.{
    // Các hằng số cố định
    BLOCK_SIZE,                  // 16
    AES128_KEY_SIZE,             // 16
    AES128_NR,                   // 10 — số vòng
    AES128_NK,                   // 4  — độ dài khóa tính theo từ u32
    AES128_RK_WORDS,             // 44 — tổng số từ u32 khóa vòng

    AES256_KEY_SIZE,             // 32
    AES256_NR,                   // 14
    AES256_NK,                   // 8
    AES256_RK_WORDS,             // 60

    // Khóa định kiểu và trạng thái khóa vòng
    AesKey128,                   // [Byte; 16]
    AesKey256,                   // [Byte; 32]
    RoundKeys128,                // { w: [UInt32; 44] }
    RoundKeys256,                // { w: [UInt32; 60] }

    // Các phép toán
    aes128_encrypt_block,
    aes256_encrypt_block,
    aes128_decrypt_block,
    aes256_decrypt_block,
};

implement RoundKeys128 {
    public fn expand(key: &AesKey128) -> RoundKeys128;
}

implement RoundKeys256 {
    public fn expand(key: &AesKey256) -> RoundKeys256;
}

public fn aes128_encrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_encrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
public fn aes128_decrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_decrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
```

### Khái niệm — khóa vòng, SubBytes, ShiftRows, MixColumns {#concepts-round-keys-subbytes-shiftrows-mixcolumns}

AES xử lý mỗi khối 16 byte qua:

1. Một bước **cộng khóa ban đầu** (XOR khối với khóa vòng 0).
2. Một số **vòng đầy đủ** (9 đối với AES-128, 13 đối với AES-256), mỗi vòng gồm:
   - **SubBytes** — thay thế từng byte qua hộp S-box 256 phần tử cố định.
   - **ShiftRows** — xoay vị trí các byte trong ma trận trạng thái.
   - **MixColumns** — nhân từng cột với một đa thức cố định trong GF(2^8). Khuếch tán mọi byte trên toàn cột.
   - **AddRoundKey** — XOR với khóa vòng tiếp theo.
3. Một **vòng cuối** giống hệt vòng đầy đủ nhưng không có MixColumns.

Chuỗi khóa vòng (44 `UInt32` cho AES-128, 60 cho AES-256) được mở rộng một lần từ khóa mật mã qua `RoundKeys128.expand` hoặc `RoundKeys256.expand`. Việc lưu trữ chúng giúp các phép toán khối không phải dẫn xuất lại trên mỗi khối.

### Ví dụ nhanh — mã hóa một khối {#quick-example-encrypt-one-block}

```verum
mount core.security.cipher.aes.{AesKey128, RoundKeys128, aes128_encrypt_block};

fn encrypt_one_block() -> [Byte; 16] {
    // FIPS 197 Phụ lục C.1 — vector kiểm thử AES-128 chuẩn mực.
    let key: AesKey128 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
    ];
    let rk = RoundKeys128.expand(&key);

    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes128_encrypt_block(&rk, &mut block);

    // block == 69c4e0d86a7b0430d8cdb78070b4c55a (hex)
    block
}
```

### AES-256 {#aes-256}

```verum
mount core.security.cipher.aes.{AesKey256, RoundKeys256, aes256_encrypt_block};

fn encrypt_one_block_256() -> [Byte; 16] {
    let key: AesKey256 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
        0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17,
        0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f,
    ];
    let rk = RoundKeys256.expand(&key);
    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes256_encrypt_block(&rk, &mut block);
    // block == 8ea2b7ca516745bfeafc49904b496089
    block
}
```

### Giải mã một khối (FIPS 197 §5.3) {#single-block-decryption-fips-197-5-3}

`aes128_decrypt_block` và `aes256_decrypt_block` triển khai bộ mã nghịch đảo FIPS 197 §5.3 (`InvShiftRows` → `InvSubBytes` → `AddRoundKey` → `InvMixColumns`), duyệt **cùng** lịch trình `RoundKeys128` / `RoundKeys256` đã mở rộng theo thứ tự vòng ngược lại, nhờ đó bên gọi không cần một lịch trình khóa giải mã riêng.

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128,
    aes128_encrypt_block, aes128_decrypt_block,
};

fn roundtrip_block(key: &AesKey128, plain: [Byte; 16]) -> [Byte; 16] {
    let rk = RoundKeys128.expand(key);
    let mut block = plain;
    aes128_encrypt_block(&rk, &mut block);
    aes128_decrypt_block(&rk, &mut block);
    block
}
```

Các chế độ AEAD hiện đại như AES-GCM dựa trên chế độ bộ đếm và chỉ gọi `aes128_encrypt_block` / `aes256_encrypt_block` cho cả mã hóa lẫn giải mã. Các hàm khối nghịch đảo tồn tại cho những bên gọi tương tác với các giao thức chế độ khối; đối với dữ liệu ứng dụng, luôn ưu tiên [`core.security.aead`](/vi/docs/stdlib/security/aead).

### Vì sao không có AES-192? {#why-no-aes-192}

AES-192 cung cấp mức bảo mật nằm giữa AES-128 và AES-256 nhưng đổi lại kích thước khóa bất tiện (24 byte) và hiếm gặp trong các giao thức. TLS 1.3 không thương lượng AES-192 và QUIC cũng không thương lượng nó. Việc loại bỏ nó giúp bề mặt kiểm toán gọn nhẹ hơn.

### Phân tích chuyên sâu thuật toán — dành cho chuyên gia {#algorithm-deep-dive-for-professionals}

#### Mở rộng khóa (FIPS 197 §5.2) {#key-expansion-fips-197-5-2}

Đối với AES-128 (Nk = 4, Nr = 10, tổng `Nk × (Nr+1) = 44` từ u32):

```
W[0..Nk] = key[0..4] as u32 words, big-endian
for i in Nk..44:
    temp = W[i-1]
    if i mod Nk == 0:
        temp = SubWord(RotWord(temp)) XOR Rcon[i / Nk]
    W[i] = W[i - Nk] XOR temp
```

Đối với AES-256 (Nk = 8, Nr = 14, tổng `4 * 15 = 60` từ), vòng lặp cũng thực hiện `if i mod Nk == 4: temp = SubWord(temp)` để khớp với đặc tả — bước SubWord bổ sung sau mỗi 4 từ này bù cho lịch trình khóa dài hơn.

`RoundKeys128.expand` và `RoundKeys256.expand` của Verum là bản chuyển dịch trực tiếp.

#### Hàm vòng (FIPS 197 §5.1 & §5.3) {#round-function-fips-197-5-1-5-3}

Vòng xuôi đọc 16 byte trạng thái qua hộp S-box xuôi 256 byte (`SBOX`), ánh xạ trực tiếp các chỉ số cột của ShiftRows, áp dụng MixColumns và XOR với khóa vòng.

**MixColumns** nhân từng cột với `{03}x^3 + {01}x^2 + {01}x + {02}` trong GF(2^8). Hàm trợ giúp `xtime` thực hiện phép nhân với `{02}` (dịch trái kèm đa thức rút gọn `{1b}`); `xtime(x) ^ x` cho kết quả `{03}x`. Vòng ngược sử dụng `INV_SBOX` và kết hợp `xtime` để tạo các hệ số nhân GF(2^8) là `{09}`, `{0b}`, `{0d}`, `{0e}` cho `InvMixColumns`.

#### Số học trường {#field-arithmetic}

Các phần tử GF(2^8) được biểu diễn dưới dạng `Byte` (8-bit không dấu). Đa thức rút gọn cho AES là `x^8 + x^4 + x^3 + x + 1` (= `0x11b` dưới dạng giá trị 9-bit). `xtime` dịch trái 1 bit, mặt nạ về 8 bit, kiểm tra bit cao (`b & 0x80`) và XOR có điều kiện với `0x1B` khi bit đó được bật.

### Kênh kề {#side-channels}

`core/security/cipher/aes.vr` cung cấp triển khai tham chiếu thuần Verum sử dụng các bảng tra 256 byte (`SBOX` và `INV_SBOX`) và một nhánh phụ thuộc dữ liệu trong `xtime`. **Việc tra bảng vào một S-box 256 byte dễ bị tấn công theo thời gian bộ nhớ đệm (cache-timing) trên phần cứng dùng chung** — một kẻ tấn công nằm cùng trên một CPU vật lý có thể quan sát các lần truy cập dòng cache và khôi phục các byte khóa bằng thống kê. Việc thay thế bằng phần cứng AES-NI / ARMv8 Crypto Extension không nằm trong mô-đun tham chiếu thuần Verum.

Khi cần thực thi phần mềm thời gian hằng trên phần cứng dùng chung hoặc không đáng tin cậy mà không có tập lệnh AES phần cứng, hãy ưu tiên **ChaCha20** (thông qua [`core.security.aead.chacha20_poly1305`](/vi/docs/stdlib/security/aead#chacha20-poly1305)), bộ mã này chỉ dùng các phép toán ARX thời gian hằng.

### Vector kiểm thử — FIPS 197 Phụ lục C {#test-vectors-fips-197-appendix-c}

Các vector kiểm thử khứ hồi mã hóa/giải mã một khối AES-128 (FIPS 197 Phụ lục C.1) và AES-256 (Phụ lục C.3) khớp với các đầu ra FIPS 197 đã công bố trên cả thực thi trình thông dịch và AOT.

---

## ChaCha20 — `core.security.cipher.chacha20` {#chacha20}

### ChaCha20 là gì? {#what-is-chacha20}

ChaCha20 là một bộ mã dòng do Daniel J. Bernstein thiết kế, được chuẩn hóa trong [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439). Các đặc điểm chính:

- Khóa 256-bit, nonce 96-bit (biến thể IETF), bộ đếm 32-bit.
- Tạo ra một khối dòng khóa 64 byte cho mỗi cặp (khóa, bộ đếm, nonce).
- Mã hóa = bản rõ XOR dòng khóa. Giải mã hoàn toàn giống hệt.
- **Tự nhiên đạt thời gian hằng trong phần mềm.** Không bảng tra, không rẽ nhánh phụ thuộc dữ liệu. Chỉ dùng ADD / XOR / ROT trên các từ 32-bit.

Lựa chọn ưu tiên cho:

- Các nền tảng không có phần cứng AES (di động, nhúng, CPU đời cũ).
- Các tình huống mà hành vi thực thi phần mềm thời gian hằng dễ dự đoán đóng vai trò quan trọng.
- Bộ mã `TLS_CHACHA20_POLY1305_SHA256` của TLS 1.3.

### API {#api-1}

```verum
mount core.security.cipher.chacha20.{
    KEY_SIZE,       // 32
    NONCE_SIZE,     // 12
    BLOCK_SIZE,     // 64
    ChaChaKey,      // [Byte; 32]
    ChaChaNonce,    // [Byte; 12]
    chacha20_block,
    chacha20_xor,
};

public fn chacha20_block(
    key: &ChaChaKey,
    counter: UInt32,
    nonce: &ChaChaNonce,
) -> [Byte; 64];

public fn chacha20_xor(
    key: &ChaChaKey,
    initial_counter: UInt32,
    nonce: &ChaChaNonce,
    data: &[Byte],
    out: &mut List<Byte>,
);
```

### Ví dụ nhanh — dòng khóa thô {#quick-example-raw-keystream}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_block};

fn derive_block() -> [Byte; 64] {
    let key: ChaChaKey = [0; 32];
    let nonce: ChaChaNonce = [0; 12];
    chacha20_block(&key, 1, &nonce)
}
```

### Ví dụ nhanh — mã hóa và giải mã một thông điệp {#quick-example-encrypt-and-decrypt-a-message}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_xor};

fn xor_stream(key: &ChaChaKey, nonce: &ChaChaNonce, input: &[Byte]) -> List<Byte> {
    let mut out = List.with_capacity(input.len());
    chacha20_xor(key, 1, nonce, input, &mut out);   // counter=1 theo RFC 8439
    out
}

fn roundtrip(key: &ChaChaKey, nonce: &ChaChaNonce, pt: &[Byte]) -> List<Byte> {
    let ct = xor_stream(key, nonce, pt);
    // Giải mã giống hệt — XOR là phép nghịch đảo của chính nó
    xor_stream(key, nonce, ct.as_slice())
}
```

### Giá trị khởi đầu của bộ đếm {#counter-starting-value}

- Bộ đếm **0** được dành riêng để dẫn xuất khóa Poly1305 dùng một lần trong AEAD ChaCha20-Poly1305.
- Bộ đếm **1** là điểm bắt đầu mã hóa phần thân dữ liệu.

Nếu bạn dùng ChaCha20 thô bên ngoài AEAD, hãy bắt đầu từ `counter = 0` nếu bạn cần toàn bộ dòng khóa; bắt đầu từ `counter = 1` nếu bạn tuân theo quy ước RFC 8439 để tương thích liên thông.

### Thuật toán — dành cho chuyên gia {#algorithm-for-professionals}

#### Ma trận trạng thái (RFC 8439 §2.3) {#the-state-matrix-rfc-8439-2-3}

ChaCha20 hoạt động trên một ma trận 4×4 gồm các `UInt32`:

```
row 0:  c   c   c   c       constants "expand 32-byte k" in little-endian
row 1:  k0  k1  k2  k3      key words 0..4
row 2:  k4  k5  k6  k7      key words 4..8
row 3:  n0  n1  n2  n3      n0 = counter, n1..n3 = nonce
```

#### Vòng phần tư (Quarter-round) {#quarter-round}

```text
quarter_round(a, b, c, d):
    a += b;  d ^= a;  d = d.rotate_left(16);
    c += d;  b ^= c;  b = b.rotate_left(12);
    a += b;  d ^= a;  d = d.rotate_left(8);
    c += d;  b ^= c;  b = b.rotate_left(7);
```

Một vòng kép (double-round) áp dụng quarter-round cho:

- Bốn bộ bốn theo cột: (0,4,8,12), (1,5,9,13), (2,6,10,14), (3,7,11,15).
- Bốn bộ bốn theo đường chéo: (0,5,10,15), (1,6,11,12), (2,7,8,13), (3,4,9,14).

Tổng cộng 20 vòng (= 10 cột + 10 đường chéo). Sau các vòng lặp, cộng lại trạng thái ban đầu (phép cộng cuộn 32-bit) và tuần tự hóa theo little-endian → 64 byte.

#### Diễn tiến của bộ đếm và nonce {#counter-and-nonce-evolution}

Trên mỗi khối, `counter` tăng thêm 1 (có cuộn tròn; các bên gọi như TLS và QUIC áp đặt giới hạn tối đa 2^32 × 64-byte bản rõ trên mỗi nonce để bộ đếm không bao giờ bị cuộn vòng dưới cùng một cặp khóa/nonce). Nonce giữ nguyên cố định cho toàn bộ thông điệp.

### Hồ sơ kênh kề của ChaCha20 {#chacha20-side-channel-profile}

ChaCha20 tự nhiên đạt thời gian hằng trong phần mềm — không tra bảng, không rẽ nhánh dựa trên bí mật. `core/security/cipher/chacha20.vr` triển khai các vòng lặp thuần túy bằng phép cộng cuộn 32-bit, XOR và xoay bit, bảo toàn thực thi thời gian hằng trong Verum thuần túy mà không cần phần cứng đặc biệt.

### Vector kiểm thử — RFC 8439 §2.3.2 {#test-vectors-rfc-8439-2-3-2}

```text
key   = 00010203040506070809...1f (32 bytes, ascending)
nonce = 000000090000004a00000000
counter = 1
block =
    10f1e7e4d13b5915500fdd1fa32071c4 c7d1f4c733c068030422aa9ac3d46c4e
    d2826446079faa0914c2d705d98b02a2 b5129cd1de164eb9cbd083e8a2503c4e
```

---

## Bố cục tệp {#file-layout}

| Tệp | Vai trò |
|---|---|
| `core/security/cipher/aes.vr` | Lõi mã hóa và giải mã khối AES-128 + AES-256 |
| `core/security/cipher/chacha20.vr` | Khối ChaCha20 + dòng XOR |

## Các mô-đun liên quan {#related-modules}

- [`core.security.aead.aes_gcm`](/vi/docs/stdlib/security/aead#aes-gcm) — AES ở chế độ GCM, có xác thực.
- [`core.security.aead.chacha20_poly1305`](/vi/docs/stdlib/security/aead#chacha20-poly1305) — ChaCha20 ghép cặp với Poly1305.
- [`core.mac.poly1305`](/vi/docs/stdlib/mac#poly1305) — bộ xác thực dùng một lần được ghép cặp với ChaCha20 trong AEAD.

## Tài liệu tham khảo {#references}

- [NIST FIPS PUB 197](https://doi.org/10.6028/NIST.FIPS.197) — AES
- [RFC 8439 §2](https://datatracker.ietf.org/doc/html/rfc8439#section-2) — Đặc tả ChaCha20
- Bernstein, ["ChaCha, a variant of Salsa20"](https://cr.yp.to/chacha.html) (2008)
- Daemen & Rijmen, *The Design of Rijndael* (2002) — cuốn sách thiết kế AES.
