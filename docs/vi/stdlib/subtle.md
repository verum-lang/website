---
sidebar_position: 8
title: "subtle — phép toán thời gian hằng, xóa trắng bộ nhớ"
description: "Các phép toán được định nghĩa bởi những gì máy KHÔNG được phép làm — tiết lộ thời gian thực thi, hoặc bỏ qua thao tác xóa bộ nhớ."
status: partial
status_detail: "core-tests/subtle/constant_time ở trạng thái stable dưới trình thông dịch, còn core-tests/subtle/zeroize và core-tests/security/util/constant_time có độ bao phủ trình thông dịch một phần (với việc bảo toàn volatile-memset được ghim ở cấp sinh mã); core-tests/security/util/zeroize vẫn ở trạng thái unverified và tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/subtle"
canonicalSha256: "faa93cde8f7b705c"
slug: "/vi/docs/stdlib/subtle"
---

# `core.subtle` — các phép toán được định nghĩa bởi điều KHÔNG được xảy ra {#core-subtle-operations-defined-by-what-must-not-happen}

**Vòng 1.5 (`byte-primitive`) — So sánh có ý thức về kênh kề và xóa bộ nhớ khả biến**

Mã thông thường được đặc tả bởi giá trị mà nó tính toán. Các phép toán nguyên
thủy trong `core.subtle` được đặc tả bởi điều **không** được phép xảy ra trong
khi tính toán — đó là lý do vì sao các cách viết lại ngây thơ vẫn vượt qua kiểm
thử đơn vị nhưng lại làm rò rỉ bí mật trong môi trường sản xuất.

- `core.subtle.constant_time` — kiểm tra bằng nhau trên lát cắt byte, kiểm tra
  bằng nhau trên `Text` UTF-8 và so sánh ba chiều trên lát cắt byte được cấu trúc
  bằng mặt nạ bit không rẽ nhánh thay vì toán tử `==` ngắn mạch.
- `core.subtle.zeroize` — các thao tác xóa trắng bộ nhớ khả biến (`secure_zero`,
  `secure_zero_text`, `secure_zero_bytes`) sống sót qua pha loại bỏ phép ghi
  chết (dead-store elimination) ở mọi cấp độ tối ưu hóa.

Tính năng sinh số ngẫu nhiên nằm trong [`core.random`](/vi/docs/stdlib/random),
nơi lựa chọn giữa CSPRNG (`core.random.secure`) và bộ sinh tái lập được
(`core.random.deterministic`) được thực hiện tường minh ngay tại dòng `mount`.

## Chọn nguyên thủy an toàn trước kênh kề {#choosing-a-subtle-primitive}

| Nhu cầu | Phương án ngây thơ bị lỗi | Dùng thay thế bằng |
|---|---|---|
| So sánh một thẻ bí mật hoặc khóa với các byte không đáng tin cậy | `==` (thoát ở byte khác nhau đầu tiên) | [`constant_time_eq`](#constant-time-equality) |
| So sánh các chuỗi UTF-8 bí mật (mã băm hex, bearer token, MAC base64) | `==` trên `Text` (ngắn mạch ở byte khác nhau đầu tiên) | [`constant_time_eq_text`](#constant-time-equality) |
| So sánh mảng byte bí mật số nguyên lớn hoặc độ dài cố định | Vòng lặp `<` / `==` theo thứ tự từ điển | [`constant_time_compare`](#constant-time-equality) |
| Xóa các lát cắt byte hoặc bộ đệm bí mật trước khi hủy | Gán thông thường hoặc `memset` không khả biến (bị DSE xóa mất) | [`secure_zero` / `secure_zero_bytes`](#zeroise-clearing-secrets-from-memory) |
| Xóa các bộ đệm `Text` UTF-8 bí mật trước khi hủy | Gán lại hoặc để `Text` bị hủy mà không xóa trắng | [`secure_zero_text`](#zeroise-clearing-secrets-from-memory) |
| Xác minh thẻ xác thực HMAC hoặc Poly1305 có khóa | Tính thẻ và kiểm tra bằng `==` | [`core.mac`](/vi/docs/stdlib/mac) (`verify_hmac_*` / `poly1305_verify` ủy quyền cho `constant_time_eq`) |

## Bắt đầu nhanh {#quick-start}

```verum
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};
mount core.subtle.zeroize.secure_zero;

fn main() {
    let expected: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    let candidate: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    assert(constant_time_eq(&expected[..], &candidate[..]));
    assert(constant_time_eq_text(&"tok_abc", &"tok_abc"));
    assert(!constant_time_eq_text(&"tok_abc", &"tok_xyz"));

    let mut key: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    secure_zero(&mut key[..]);
    assert_eq(key[0], 0_u8);
    assert_eq(key[3], 0_u8);
}
```

---

## Kiểm tra bằng nhau thời gian hằng {#constant-time-equality}

### Vì sao toán tử `==` thông thường thất bại {#why-ordinary-fails}

So sánh hai lát cắt byte bằng `==` sẽ ngắn mạch ngay tại vị trí không khớp đầu
tiên. Thời gian thực thi tỷ lệ thuận với độ dài tiền tố trùng khớp, cho phép kẻ
tấn công gửi các phép thăm dò lặp lại để khôi phục dần một thẻ MAC hoặc token bí
mật từng byte một.

### Cài đặt không rẽ nhánh ở cấp mã nguồn {#source-level-branchless-implementation}

`core.subtle.constant_time` tránh các nhánh phụ thuộc bí mật và tra cứu bộ nhớ
được lập chỉ mục bởi bí mật ngay ở cấp mã nguồn Verum:

- `constant_time_eq(a, b)` kiểm tra độ dài công khai trước, rồi lặp qua từng
  byte tích lũy `diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32))` và kiểm
  tra `diff == 0` một lần sau vòng lặp.
- `constant_time_eq_text(a, b)` ủy quyền trực tiếp cho
  `constant_time_eq(a.as_bytes(), b.as_bytes())` trên các lát cắt byte UTF-8
  nền để phép so sánh chuỗi bí mật dùng chung bộ tích lũy không rẽ nhánh.
- `constant_time_compare(a, b)` duyệt qua từng byte của hai lát cắt có độ dài
  bằng nhau và dùng mặt nạ không rẽ nhánh
  `let nonzero_mask = (diff | (0 - diff)) >> 63; let zero_mask = !nonzero_mask; diff = diff | (d & zero_mask);`
  để độ lệch byte khác không đầu tiên được chốt lại mà không rẽ nhánh bên
  trong vòng lặp; chỉ giá trị trả về công khai cuối cùng (`-1`, `0`, hoặc `1`)
  mới được phân loại ở cuối.

### Bề mặt API {#api-surface}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_eq_text,
    constant_time_compare,
};

@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

@verify(constant_time)
public fn constant_time_eq_text(a: &Text, b: &Text) -> Bool;

@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

| Hàm | Giá trị trả về | Hành vi khi độ dài không bằng nhau |
|---|---|---|
| `constant_time_eq(a: &[Byte], b: &[Byte])` | `Bool` | Trả về `false` ngay lập tức; độ dài được coi là công khai |
| `constant_time_eq_text(a: &Text, b: &Text)` | `Bool` | Trả về `false` ngay lập tức; độ dài byte UTF-8 được coi là công khai |
| `constant_time_compare(a: &[Byte], b: &[Byte])` | `Int` (`-1`, `0`, `1`) | So sánh độ dài ngay lập tức (`-1` nếu `a.len() < b.len()`, `1` nếu ngược lại) |

:::warning{title="Ranh giới sinh mã hiện tại cho @verify(constant_time)"}
Cả ba hàm đều mang `@verify(constant_time)` trong mã nguồn để ghi nhận chủ
đích và sử dụng các thuật toán mặt nạ bit thuần Verum nhằm tránh rẽ nhánh phụ
thuộc bí mật ở cấp mã nguồn. **Việc xác minh tự động ở trình biên dịch/sinh mã
cho quá trình hạ bậc máy thời gian hằng hiện chưa được cưỡng chế**: các pha tối
ưu hóa LLVM hiện chưa được chặn cổng hoặc kiểm toán tự động bởi
`@verify(constant_time)` để chứng minh không có lệnh đích nào đưa vào rẽ nhánh
phụ thuộc bí mật. Khi các bảo đảm thời gian cấp phần cứng là tối quan trọng, hãy
kiểm tra mã hợp ngữ đích được sinh ra cho nền tảng và mức tối ưu hóa của bạn.
:::

### Khi nào sử dụng {#when-to-use}

Luôn dùng `constant_time_eq` (cho lát cắt byte) hoặc `constant_time_eq_text`
(cho các giá trị `Text` UTF-8) thay cho `==` khi so sánh:

- Thẻ xác thực HMAC, Poly1305, hoặc BLAKE3 có khóa (byte thô, hex, hoặc base64).
- Giá trị băm mật khẩu, bearer token, khóa API, và định danh phiên.
- Dấu vân tay chứng chỉ và các thành phần byte chữ ký.

Phép giải mã AEAD bậc cao (`Aes128Gcm.decrypt`, `Aes256Gcm.decrypt`,
`ChaCha20Poly1305.decrypt`) đã tự động gọi `constant_time_eq` ở bên trong. Nếu
chính độ dài cũng là bí mật, hãy đệm cả hai đầu vào về cùng một độ dài cố định
trước khi so sánh.

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};

fn verify_tag(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)
}

fn verify_bearer_token(expected: &Text, provided: &Text) -> Bool {
    constant_time_eq_text(expected, provided)
}
```

---

## Xóa trắng bộ nhớ (Zeroise) — xóa bí mật khỏi bộ nhớ {#zeroise-clearing-secrets-from-memory}

### Vì sao xóa bằng 0 thông thường thất bại {#why-plain-zeroing-fails}

Ghi các số 0 vào một bộ đệm ngay trước khi nó ra khỏi phạm vi là một phép ghi
chết (dead store): các pha tối ưu hóa (`DeadStoreElimination`, `MemCpyOpt`) có
thể loại bỏ hoàn toàn các phép ghi không khả biến, để lại khóa hoặc bản rõ trong
bộ nhớ tiến trình, vùng tráo (swap), hoặc bản kết xuất sự cố.

### Bề mặt API — `core.subtle.zeroize` {#api-surface-core-subtle-zeroize}

`core.subtle.zeroize` đi qua intrinsic VBC `secure_zero`, vốn hạ bậc thành lệnh
LLVM `memset` khả biến (`llvm.memset.p0.i64(..., i1 true)`). Vì phép ghi là khả
biến, các pha tối ưu hóa từ `-O0` đến `-O3` và LTO đều bảo toàn thao tác ghi đè.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Xóa trắng một lát cắt byte qua memset khả biến. Lát cắt rỗng là không làm gì.
public fn secure_zero(slice: &mut [Byte]);

/// Thay thế mọi byte trong `text` bằng NUL trong khi bảo toàn độ dài byte.
/// Vùng lưu trữ có sở hữu được xóa bằng phép ghi khả biến; vùng lưu trữ hậu thuẫn bởi
/// hằng chuỗi hoặc dùng chung được thay bằng một bộ đệm mới điền đầy số 0.
public fn secure_zero_text(text: &mut Text);

/// Xóa trắng `n` byte tại `ptr` qua memset khả biến.
/// An toàn: `ptr` phải khác null và trỏ tới một vùng nhớ có thể ghi, được truy cập
/// độc quyền có ít nhất `n` byte.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Ví dụ nhanh — xóa vật liệu khóa tạm thời {#quick-example-wiping-ephemeral-key-material}

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text};

fn use_ephemeral_secret() {
    let mut key: [Byte; 32] = derive_session_key();
    authenticate(&key);
    secure_zero(&mut key);

    let mut token = fetch_bearer_token();
    send_header(&token);
    secure_zero_text(&mut token);
}
```

### Bất biến và cạm bẫy {#invariants-and-pitfalls}

- **Không giải phóng vùng lưu trữ.** `secure_zero` ghi đè các byte tại chỗ mà
  không giải phóng vật chứa. Hãy hủy hoặc giải phóng sau khi xóa trắng.
- **Chỉ bao phủ bộ đệm được cung cấp.** Bất kỳ bản sao nào được nhân bản trước đó
  vẫn giữ nguyên các byte gốc của chúng; tránh vô tình sao chép bộ đệm bí mật.
- **Yêu cầu truy cập độc quyền.** Xóa lát cắt cưỡng chế truy cập khả biến độc
  quyền; `secure_zero_bytes` đòi hỏi bên gọi duy trì tính hợp lệ và tính độc
  quyền cho đủ `n` byte.
- **Bí mật ngắn hạn và dọn dẹp khi có lỗi.** Chỉ nạp vật liệu khóa trong phạm
  vi tối thiểu cần thiết và xóa trắng dọc theo cả nhánh lỗi lẫn nhánh trả về
  bình thường. Tránh in các bộ đệm bí mật vào nhật ký hoặc chẩn đoán.

## Bố cục tệp {#file-layout}

| Tệp | Vai trò |
|---|---|
| `core/subtle/mod.vr` | Mô-đun tổng xuất ra `constant_time` và `zeroize` |
| `core/subtle/constant_time.vr` | `constant_time_eq`, `constant_time_eq_text`, và `constant_time_compare` |
| `core/subtle/zeroize.vr` | `secure_zero`, `secure_zero_text`, và `secure_zero_bytes` |

## Xem thêm {#see-also}

- [`core.mac`](/vi/docs/stdlib/mac) — sinh thẻ HMAC và Poly1305 (ghép cặp xác minh với `constant_time_eq`)
- [`core.security.aead`](/vi/docs/stdlib/security/aead) — mã hóa có xác thực sử dụng `constant_time_eq` ở bên trong
- [`core.security.spiffe`](/vi/docs/stdlib/security/spiffe) — thông tin xác thực danh tính khối lượng công việc được xóa bằng `secure_zero`
- [`core.random`](/vi/docs/stdlib/random) — CSPRNG `core.random.secure` và `core.random.deterministic`
