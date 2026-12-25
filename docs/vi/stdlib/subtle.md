---
sidebar_position: 8
title: "subtle — phép toán thời gian hằng, xóa trắng bộ nhớ"
description: "Các phép toán được định nghĩa bởi những gì máy KHÔNG được phép làm — tiết lộ thông tin qua thời gian thực thi, hoặc bỏ qua thao tác xóa bộ nhớ."
status: partial
locale: "vi"
canonicalId: "stdlib/subtle"
canonicalSha256: "4b1e552f5ebb6f60"
slug: "/vi/docs/stdlib/subtle"
---

# `core.subtle` — các phép toán được định nghĩa bởi điều KHÔNG được xảy ra {#core-subtle-operations-defined-by-what-must-not-happen}

Mã thông thường được đặc tả bởi giá trị mà nó tính toán. Các phép toán
ở đây được đặc tả bởi điều **không** được phép xảy ra trong khi tính toán —
đó là lý do vì sao một cách viết lại trông có vẻ hiển nhiên lại âm thầm phá hủy chúng.

* `constant_time` — phép so sánh và lựa chọn có thời gian thực thi không
  phụ thuộc vào dữ liệu bí mật. Toán tử `==` trên hai chuỗi byte thoát ngay ở điểm
  khác biệt đầu tiên, nên thời gian chạy của nó tiết lộ độ dài tiền tố đúng:
  đủ để giả mạo thẻ MAC từng byte một.
* `zeroize` — các thao tác xóa bộ nhớ sống sót qua quá trình tối ưu hóa. Trình biên dịch có thể xóa bỏ
  lệnh ghi vào vùng nhớ không bao giờ được đọc lại, vốn chính xác là hình thái
  của việc xóa khóa trước khi giải phóng.

Tính năng sinh số ngẫu nhiên nằm trong [`core.random`](/vi/docs/stdlib/random), nơi
lựa chọn giữa CSPRNG (`core.random.secure`) và bộ sinh tái lập được
(`core.random.deterministic`) được thực hiện tường minh ngay tại dòng `mount`.

Hai hàm nguyên thủy nhỏ mà mọi chương trình mật mã đều cần nằm tại đây — việc dùng
giải pháp thay thế ngây thơ (`==` thông thường hoặc lệnh xóa đơn giản bị khử ghi thừa
loại bỏ) vẫn vượt qua các bài kiểm thử thông thường nhưng làm rò rỉ bí mật trên môi trường sản xuất.

## Tại sao lại là hai phép toán này? {#why-these-two}

| Nhu cầu | Giải pháp ngây thơ thất bại | Cách dùng đúng |
|---|---|---|
| So sánh lát cắt byte bí mật với dữ liệu người dùng cung cấp | `==` | [`constant_time_eq`](#constant-time-equality) |
| Xóa các byte bí mật hoặc `Text` khỏi bộ nhớ trước khi hủy | `= 0` / `memset` thường | [`secure_zero` / `secure_zero_text`](#zeroise-clearing-secrets-from-memory) |

Điểm chung: mỗi giải pháp thay thế trông đều có vẻ đúng, chạy qua các bài kiểm thử, nhưng lại rò rỉ
bí mật trong thực tế khi đối mặt với các cuộc tấn công thực thụ.

---

## So sánh bằng thời gian hằng {#constant-time-equality}

### Vấn đề {#the-problem}

Giả sử bạn đang xác minh thẻ HMAC đi kèm với một yêu cầu. Phép kiểm tra
ngây thơ:

```verum
if received_tag == expected_tag {
    accept();
} else {
    reject();
}
```

Trên CPU hiện đại, `==` trên các lát cắt byte đoản mạch ngay tại vị trí
khác nhau đầu tiên. Thời gian hàm này thực thi tỷ lệ thuận với
độ dài của tiền tố trùng khớp:

- 0 byte trùng khớp → ~1 ns.
- 1 byte trùng khớp → ~2 ns.
- 2 byte trùng khớp → ~3 ns.
- ...

Kẻ tấn công đo thời gian phản hồi qua nhiều lần thăm dò sẽ suy ra được
thẻ từng byte một, bắt đầu từ byte đầu tiên và tiến dần về sau.
Một thẻ MAC 32 byte (độ bảo mật 256 bit) sụp đổ sau khoảng 32 × 256 = 8192
lần thăm dò tới máy chủ từ xa — hoàn toàn khả thi để thực thi.

Cuộc tấn công này không phải lý thuyết suông. Vụ [khôi phục khóa ký
Xbox 360](https://www.youtube.com/watch?v=9Jrht_UwA7o), cuộc
[tấn công TLS Lucky-13](https://en.wikipedia.org/wiki/Lucky_Thirteen_attack),
và [tấn công kênh kề thời gian trên OpenSSL ECDSA](https://eprint.iacr.org/2018/367)
— tất cả đều sử dụng cùng lớp kênh kề thời gian này.

### Giải pháp {#the-fix}

`constant_time_eq(a, b)` chạy trong cùng một khoảng thời gian
bất kể điểm khác biệt đầu tiên nằm ở đâu. Phần triển khai:

```verum
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool {
    if a.len() != b.len() { return false; }
    let mut diff: UInt32 = 0;
    let mut i = 0;
    while i < a.len() {
        diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32));
        i = i + 1;
    }
    diff == 0
}
```

Các tính chất then chốt:

1. **Không đoản mạch.** Vòng lặp luôn chạy đủ `a.len()` lần trong mọi
   tình huống.
2. **Tích lũy XOR vào `diff`.** `diff` bằng `0` khi và chỉ khi mọi byte đều
   khớp. Việc đọc `diff == 0` ở cuối là điểm duy nhất
   nơi kết quả rời khỏi miền thời gian hằng.
3. **Kiểm tra độ dài KHÔNG phải bí mật.** Kẻ tấn công vốn đã biết trước
   độ dài mẫu thăm dò của chúng (do chính chúng gửi lên), nên trả về sớm khi
   lệch độ dài không làm rò rỉ thêm thông tin nào chúng chưa biết.

### API {#api}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_compare,
};

/// Trả về true khi và chỉ khi hai lát cắt có cùng độ dài VÀ mọi byte
/// đều khớp. Thời gian chạy là O(n) bất kể nội dung đầu vào.
@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

/// So sánh ba chiều (-1 / 0 / +1 giống strcmp) — thời gian hằng.
/// Được dùng bởi hàm so sánh MPI trong các hàm mật mã số nguyên lớn.
@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

Thuộc tính `@verify(constant_time)` là một yêu cầu gửi tới backend sinh mã
nhằm **từ chối** mọi tối ưu hóa có thể đưa vào lại các nhánh rẽ hoặc truy cập
bộ nhớ phụ thuộc dữ liệu. Các bản dựng sản xuất có chú thích này
cưỡng chế ràng buộc đó ngay tại thời điểm biên dịch.

### Khi nào nên dùng — mọi lúc bạn so sánh bí mật {#when-to-use-every-time-you-compare-secrets}

Luôn dùng `constant_time_eq` (không bao giờ dùng `==`) khi:

- Xác minh thẻ đầu ra HMAC / Poly1305 / HKDF.
- So sánh thẻ AEAD với giá trị đã tính toán (bản thân hàm `decrypt` của AEAD
  đã tự làm điều này bên trong; nếu bạn tự viết phần mật mã kết hợp,
  bạn cũng phải làm vậy).
- Xác minh các "thành phần số nguyên" của chữ ký ECDSA / Ed25519 / ML-DSA
  với một mẫu kỳ vọng.
- Xác minh mật khẩu (mặc dù *băm mật khẩu* như Argon2
  phù hợp hơn HMAC cho mật khẩu).
- Kiểm tra dấu vân tay chứng chỉ.
- So sánh bất kỳ bí mật mật mã nào (khóa phiên, bearer token, …).

### Khi nào KHÔNG nên dùng {#when-not-to-use}

- Cho **dữ liệu không bí mật** — đường dẫn tệp, URL, tên header, định danh
  giao thức. `==` hoàn toàn ổn và nhanh hơn.
- Cho các **khối dữ liệu mờ được kiểm tra tiền tố độ dài** mà bản thân độ dài
  cũng là bí mật — trong trường hợp đó trước tiên hãy đệm các đầu vào về cùng kích thước,
  rồi mới so sánh.

### Ví dụ nhanh — ký cookie {#quick-example-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn verify_cookie(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)    // ⚠ KHÔNG dùng `expected == *tag`
}
```

### Ví dụ — xác minh thẻ AEAD (được xử lý sẵn cho bạn) {#example-verifying-an-aead-tag-done-for-you}

Các API AEAD cấp cao (`Aes128Gcm.decrypt`,
`ChaCha20Poly1305.decrypt`) đã sử dụng sẵn `constant_time_eq`
bên trong. Bạn chỉ cần gọi nó khi làm việc bên dưới lớp AEAD.

### Thuật toán — tại sao `diff == 0` lại an toàn {#algorithm-why-diff-0-is-safe}

Phép kiểm tra `diff == 0` ở cuối tạo ra một Bool từ số nguyên 32-bit.
Trên hầu hết kiến trúc CPU, `CMP` + `SETE` biên dịch phép này thành
một chỉ thị không rẽ nhánh duy nhất. Trên các kiến trúc nơi trình biên dịch
có thể chèn lệnh nhảy có điều kiện, thuộc tính
`@verify(constant_time)` khiến bộ sinh mã hạ bậc xuống
thao tác bit (`diff |= (diff >> 16); diff |= (diff >> 8); …`)
để duy trì không rẽ nhánh.

---

## Zeroise — xóa sạch bí mật khỏi bộ nhớ {#zeroise-clearing-secrets-from-memory}

### Vấn đề {#the-problem-1}

Khi một giá trị mang bí mật (khóa riêng tư, khóa phiên,
mật khẩu) ra khỏi phạm vi, các byte vẫn còn lưu lại trong bộ nhớ cho đến khi
thứ khác ghi đè lên chúng. Bộ nhớ phân trang có thể bị đẩy xuống đĩa qua
swap; core dump có thể chụp lại nó; kẻ tấn công hậu kiểm (phân tích pháp y
trên thiết bị bị thu giữ) có thể khôi phục được chúng.

Cách làm ngây thơ `buf = [0; 32]` không giúp ích — trình biên dịch tối ưu hóa thông minh
thấy rằng `buf` không bao giờ được đọc lại nữa và xóa sạch lệnh ghi xóa đó
như một phép "khử ghi thừa" (dead store elimination). Điều này đã làm sập bẫy mã mật mã trong
mọi ngôn ngữ — OpenSSL phải đưa ra `OPENSSL_cleanse`,
libsodium có `sodium_memzero`, Rust có crate `zeroize`.

### Giải pháp {#the-fix-1}

Một hàm `zeroise` thực hiện:

1. Ghi các số không vào bộ nhớ.
2. Có hiệu ứng phụ dễ thấy đối với trình biên dịch nhằm ngăn DSE.
3. Lý tưởng nhất là dùng lời gọi hệ thống đặc thù nền tảng (`explicit_bzero`,
   `memset_s`, `SecureZeroMemory`) khi sẵn có.

### API — `core.subtle.zeroize` {#api-core-subtle-zeroize}

`core.subtle.zeroize` định tuyến qua hàm nội tại của trình biên dịch `secure_zero`,
vốn hạ bậc xuống `memset` volatile của LLVM (`llvm.memset.p0.i64(..., i1 true)`).
Vì thao tác ghi là volatile, các lượt tối ưu hóa bao gồm khử ghi thừa
và `MemCpyOpt` vẫn giữ nguyên nó từ `-O0` đến `-O3` và LTO.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Ghi 0 vào lát cắt byte qua memset volatile. Lát cắt rỗng là no-op.
public fn secure_zero(slice: &mut [Byte]);

/// Thay thế mọi byte trong `text` bằng NUL mà vẫn giữ nguyên độ dài byte.
/// Vùng lưu trữ sở hữu được xóa bằng ghi volatile; vùng lưu trữ từ literal hoặc chia sẻ
/// được thay thế bằng một bộ đệm mới chứa toàn số 0.
public fn secure_zero_text(text: &mut Text);

/// Ghi 0 vào `n` byte tại `ptr` qua memset volatile.
/// An toàn: `ptr` phải khác null và trỏ tới một vùng có thể ghi, được truy cập
/// độc quyền có kích thước ít nhất `n` byte.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Ví dụ nhanh — xóa sạch bộ đệm khóa tạm thời {#quick-example-wiping-a-temporary-key-buffer}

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

Các bất biến và cạm bẫy chính:

- **Không giải phóng vùng nhớ.** `secure_zero` ghi đè các byte tại chỗ và không
  thu hồi vùng chứa. Hãy hủy hoặc giải phóng giá trị sau khi xóa trắng.
- **Chỉ bao phủ bộ đệm được truyền vào.** Các bản sao được tạo ra trước khi gọi
  `secure_zero` hoặc `secure_zero_text` vẫn giữ nguyên các byte ban đầu của chúng.
- **Ghi đè thời gian hằng.** Mọi byte của lát cắt đều được ghi mà không có
  nhánh rẽ phụ thuộc dữ liệu.

### Thực hành tốt nhất — phòng vệ theo chiều sâu {#best-practices-defence-in-depth}

- **Bí mật ngắn hạn.** Giữ các khóa trong phạm vi càng ngắn
  càng tốt. Nạp từ kho khóa ngay trước khi dùng, xóa sạch
  ngay sau đó.
- **Không in gỡ lỗi (debug-print).** Từ chối định dạng `Debug` cho các kiểu bí mật. Một
  thuộc tính `@opaque_debug` trong tương lai sẽ cưỡng chế điều này một cách tĩnh.
- **Kho khóa phần cứng.** Với các khóa dài hạn, nơi lý tưởng nhất là
  không bao giờ nằm trong bộ nhớ tiến trình — mô-đun bảo mật phần cứng (HSM),
  KMS nền tảng, hoặc khối dữ liệu niêm phong TPM chỉ giải mã khi sử dụng.
- **Tránh sự cố Drop-khi-panic.** Tình trạng panic trong lúc drop có thể ngăn
  thao tác xóa trắng chạy. Nên ưu tiên các mẫu [`ScopeGuard`](/vi/docs/stdlib/runtime)
  giúp xóa trắng khi thoát phạm vi trong mọi tình huống.

---

## Mối quan hệ với các mô-đun khác {#relationship-to-other-modules}

- [`mac/hmac`](/vi/docs/stdlib/mac) — họ HMAC-SHA-2.
  Luôn xác minh thẻ bằng `constant_time_eq`.
- [`aead`](/vi/docs/stdlib/security/aead) — hàm giải mã AEAD đã sử dụng sẵn
  `constant_time_eq` bên trong.
- [`random`](/vi/docs/stdlib/random) — các bộ sinh ngẫu nhiên an toàn mật mã và
  tất định (`core.random.secure` /
  `core.random.deterministic`).

---

## Bố cục tệp {#file-layout}

| Tệp | Vai trò |
|---|---|
| `core/subtle/mod.vr` | Mô-đun bao trùm tái xuất `constant_time` và `zeroize` |
| `core/subtle/constant_time.vr` | So sánh bằng an toàn thời gian (`constant_time_eq`) và so sánh ba chiều (`constant_time_compare`) |
| `core/subtle/zeroize.vr` | Xóa bộ nhớ volatile (`secure_zero`, `secure_zero_text`, `secure_zero_bytes`) |

## Tài liệu tham khảo {#references}

- [Bài báo về tấn công thời gian của Bernstein](http://cr.yp.to/antiforgery/cachetiming-20050414.pdf) — tấn công cache-timing kinh điển trên AES
- [Nguyên tắc thiết kế của `libsodium`](https://libsodium.gitbook.io/doc/)
- [Crate `subtle` của Rust](https://docs.rs/subtle/) — các hàm nguyên thủy thời gian hằng tương tự cho hệ sinh thái Rust
