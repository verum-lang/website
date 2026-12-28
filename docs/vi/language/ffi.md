---
sidebar_position: 19
title: "FFI"
description: "Tài liệu Verum: FFI."
locale: "vi"
canonicalId: "language/ffi"
canonicalSha256: "6f0d9ad132fe5ddd"
slug: "/vi/docs/language/ffi"
---

# Giao diện hàm ngoại lai (FFI) {#foreign-function-interface}

Verum giao tiếp bằng C. Mọi ranh giới FFI đều sử dụng C ABI — không phải C++,
không phải `extern "Rust"` của Rust, và không phải một tầng liên kết bậc cao
che giấu việc chuyển đổi dữ liệu (marshalling). Đây là **tính trung thực ngữ
nghĩa** được áp dụng cho tương tác liên ngôn ngữ: ranh giới là một khế ước ở
mức hệ thống, và Verum từ chối giả vờ khác đi.

## Bắt đầu nhanh {#quick-start}

Định nghĩa một bản ghi `@repr(C)` tương thích với C-ABI (`CMetrics`) cùng các trường FFI có độ rộng cố định
(`Int64`, `Float64`) sẵn sàng đi qua ranh giới `extern "C"`:

```verum
@repr(C)
type CMetrics is {
    samples: Int64,
    sum: Float64,
};

fn mean_c(m: &CMetrics) -> Float64 {
    if m.samples == 0 { 0.0 } else { m.sum / (m.samples as Float64) }
}

fn main() {
    let m = CMetrics { samples: 4, sum: 10.0 };
    assert_eq(mean_c(&m), 2.5);
    print(f"ffi-lang ok: mean={mean_c(&m)}");
}
```

## Khối `extern "C"` {#extern-c-blocks}

```verum
extern "C" {
    fn malloc(size: Int) -> *mut Byte;
    fn free(ptr: *mut Byte);
    fn printf(fmt: *const Byte, ...) -> Int;
}
```

Khai báo các hàm C khả dụng cho Verum. Các khai báo này không sinh mã —
chúng mô tả chữ ký của ký hiệu ngoại lai.

:::caution{title="Một Text không phải là chuỗi C"}

Một lời gọi biến thiên (variadic) hoạt động — `snprintf(buf, 32, fmt, 42)` trả
về 2 và ghi `42` ở cả hai tầng — nhưng đối số định dạng ở trên là một
`const char *` của C, và `Text.as_ptr()` không trả về kiểu đó cho bạn. `Text`
được gắn tiền tố độ dài và không có ký tự kết thúc, nên hàm được gọi sẽ đọc
vượt quá cuối chuỗi cho đến khi tìm thấy một byte không ở đâu đó trong heap.

Lỗi phụ thuộc vào bộ nhớ heap liền kề, nên rất dễ bị bỏ sót. Các chuỗi có độ
dài giống hệt nhau có thể hành xử khác nhau tùy theo byte nào tình cờ nằm ngay
sau chúng trong bộ nhớ:

```
"%ld"      thành công nếu theo sau là 0      "%d"       thành công nếu theo sau là 0
"%ld-x"    thành công nếu theo sau là 0      "abcde"    thành công nếu theo sau là 0
"%ld-%ld"  đọc vượt quá cuối vùng nhớ vào các byte liền kề
```

Hãy tự tạo chuỗi C với một byte `0` tường minh, hoặc truyền một lát cắt byte
(byte slice) kèm theo độ dài của nó ở nơi hàm được gọi chấp nhận.

:::

:::note{title="Độ rộng trong phần đuôi biến thiên (variadic tail)"}

Các đối số ở phần đuôi không có kiểu được khai báo, nên chúng được truyền với
độ rộng riêng của Verum: `Int` là 64-bit, `Float` là 64-bit. Điều đó khớp với
những gì `%ld`, `%lld`, `%f` và `%p` đọc. Nó **không** khớp với `%d`, vốn đọc
32 bit — và sự cắt cụt diễn ra âm thầm:

```
%d   với 4294967338   in ra 42
%ld  với 4294967338   in ra 4294967338
```

Hãy dùng bộ chỉ định định dạng 64-bit, hoặc tự thu hẹp giá trị trước khi gọi.

:::

## Quy ước gọi {#calling-convention}

```verum
@extern("C", calling_convention = "stdcall")
fn win_api_call(x: Int) -> Int;
```

Các quy ước gọi: `C`, `stdcall`, `fastcall`, `sysv64`, `system`,
`interrupt`, và `naked` (cho tương tác hợp ngữ).

## Phơi bày Verum ra C {#exposing-verum-to-c}

```verum
@extern("C")
public fn verum_add(a: Int, b: Int) -> Int {
    a + b
}
```

Một `@extern("C") public fn` được phát sinh với liên kết kiểu C. Tên của nó
phải là một định danh C hợp lệ.

## Khế ước biên {#boundary-contracts}

Mọi ranh giới FFI đều phải khai báo một khế ước biên — không chỉ kiểu dữ liệu,
mà cả các đảm bảo:

```verum
ffi MyLib {
    @extern("C")
    fn my_lib_process(
        input: *const Byte,
        len:   Int,
        out:   *mut Byte,
    ) -> Int;

    requires      len >= 0 && len <= 1024;
    requires      !out.is_null();
    ensures       result >= 0 => bytes_written_up_to(out, result);
    memory_effects = Reads(input);
    memory_effects = Writes(out);
    thread_safe   = true;
    errors_via    = ReturnCode(result < 0);
    @ownership(transfer_to = "caller")
}
```

Các thành phần của khế ước:

- **`requires`** — tiền điều kiện mà bên gọi phải đảm bảo.
- **`ensures`** — hậu điều kiện mà thư viện cam kết.
- **`memory_effects`** — những gì lời gọi đọc, ghi, cấp phát, giải phóng. Các tùy chọn:
  - `Pure` — không có tác dụng phụ bộ nhớ (không đọc, ghi, cấp phát hoặc giải phóng).
  - `Reads(path, ...)` — đọc từ (các) vùng nhớ đã cho (bộ phân tích cú pháp hiện hành chấp nhận các đường dẫn phân tách bằng dấu phẩy; `grammar/verum.ebnf` liệt kê dạng cơ sở một đường dẫn).
  - `Writes(path, ...)` — ghi vào (các) vùng nhớ đã cho.
  - `Allocates` — cấp phát bộ nhớ heap mới (bên gọi nhận quyền sở hữu).
  - `Deallocates(path)` — giải phóng bộ nhớ tại `path`.
  - Kết hợp với `+`: `Reads(input) + Writes(out) + Allocates`.
- **`thread_safe`** — kiểu Boolean. Liệu lời gọi có an toàn khi gọi đồng thời
  mà không cần đồng bộ hóa bên ngoài hay không.
- **`errors_via`** — cách lỗi được báo cáo:
  - `None` — không thể lỗi.
  - `Errno` — `errno` cục bộ theo luồng.
  - `ReturnCode(pattern)` — giá trị trả về đánh dấu (sentinel). Bộ phân tích cú pháp hiện hành cũng chấp nhận các biểu thức so sánh như `ReturnCode(result < 0)` ("giá trị trả về âm là lỗi") bên cạnh các dạng mẫu từ `grammar/verum.ebnf`.
  - `ReturnValue(expr)` — lời gọi trả về một giá trị phân biệt; nếu nó bằng
    `expr`, lỗi đã được báo hiệu. Hậu tố tùy chọn `with Errno` cho biết errno
    mang mã lỗi: `ReturnValue(0) with Errno` (hoặc kiểm tra `result.is_null()` cho các giá trị trả về kiểu con trỏ).
  - `Exception` — ranh giới tháo gỡ/ngoại lệ ngoại lai trong văn phạm giao thức
    lỗi FFI (bản thân `extern "C++"` không được hỗ trợ; hãy bọc các thư viện
    C++ trong một lớp đệm `extern "C"`).
- **`@ownership(...)`** — khai báo một chế độ sở hữu duy nhất cho ranh giới:
  - `transfer_to = "caller"` — lời gọi trả về một tài nguyên được sở hữu;
    bên gọi phải giải phóng nó.
  - `transfer_from = "caller"` — lời gọi nhận quyền sở hữu của một đối số;
    bên gọi không được sử dụng nó nữa.
  - `borrow` — không thay đổi quyền sở hữu; bên gọi giữ quyền sở hữu.
  - `shared` — cả hai bên đều giữ một góc nhìn có đếm tham chiếu.

Các khế ước này trở thành nghĩa vụ SMT tại mọi vị trí gọi.

## Con trỏ thô {#raw-pointers}

```verum
*const T            // con trỏ thô bất biến
*mut T              // con trỏ thô khả biến
*volatile T         // đọc volatile
*volatile mut T     // ghi volatile
```

- Giải tham chiếu là `unsafe`.
- Một con trỏ thô có thể là null — tạo một con trỏ null bằng `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` và kiểm tra bằng `ptr.is_null()` (Verum không có từ khóa `null`).
- Không có bảo vệ CBGR — đây là các địa chỉ thuần túy.
- **Tham số đầu ra khả biến trên bí danh con trỏ**: việc lấy
  `&mut handle as *mut Handle` trên một biến cục bộ khả biến hoặc tham số có
  kiểu là bí danh con trỏ thô (như `type Handle is *mut Byte;` hoặc `PthreadT`)
  sẽ trỏ tới ô ngăn xếp (stack slot) của gắn kết thay vì giá trị con trỏ đang
  được lưu. Các hàm C điền vào tham số đầu ra (`*mut Handle`) sẽ ghi handle mới
  trực tiếp trở lại gắn kết của bên gọi trong cả Tầng 0 lẫn AOT Tầng 1, trong
  khi phép mượn bất biến (`&ptr`) tiếp tục thực thi quyền truy cập chỉ đọc.

## Bố cục bộ nhớ {#layout}

Các kiểu đi qua ranh giới FFI phải có bố cục ổn định. Hãy dùng `@repr(C)`:

```verum
@repr(C)
type CStruct is {
    id:      Int32,
    name:    *const Byte,   // UTF-8 kết thúc bằng null
    padding: [UInt8; 4],
};
```

Các trường mảng kích thước cố định nội tuyến `[T; N]` bên trong các bản ghi
`@repr(C)` và các bản ghi được tham chiếu từ `extern` mang chính xác kích thước,
căn lề và vùng lưu trữ phần tử theo C ABI xuyên suốt cả quá trình biên dịch mã
nguồn lẫn định dạng dây VBC tuần tự hóa (serialized VBC wire format), bao gồm
mảng các bản ghi và mảng lồng nhau. Việc phân giải bố cục mở rộng xuyên qua các
bí danh kiểu đã khai báo (chẳng hạn `type CcBytes is [Byte; 20];`), các kiểu
bao bọc đơn trường trong suốt (`type Handle is (*mut Byte);`), các kiểu liệt kê
đơn vị mang biểu diễn số nguyên tường minh (`@repr(UInt8)`, `@repr(Int32)`, và
các biểu diễn số nguyên độ rộng cố định khác), các mô-đun nội tuyến lồng nhau,
và các khai báo đơn hàm `@ffi("...") extern fn` bên cạnh các khối `extern "C"`
và `ffi`.

Trình thông dịch chuyển đổi qua lại giữa bố cục C đã khai báo và vùng lưu trữ
phần tử Verum đang hoạt động theo cả hai chiều; một mảng cố định nội tuyến
được bố trí trực tiếp bên trong bản ghi thay vì bị thay thế bằng con trỏ.

Kiểm tra hợp lệ bố cục thất bại đóng (fail closed) ở thời điểm biên dịch thay
vì âm thầm bịa ra các trường kích thước bằng con trỏ:

- Kích thước mảng phải phân giải thành hằng số dương nằm trong giới hạn kích
  thước bố cục, và mức lồng ghép tổng hợp cùng mở rộng bí danh bị giới hạn độ
  sâu (tối đa 8 cấp).
- Các kiểu trường phi-C không được hỗ trợ — `Tuple`, `Slice` không xác định kích
  thước, `Text`, kiểu tổng quát (generic), đường dẫn kiểu chưa phân giải, kiểu
  tổng không có `@repr(...)` số nguyên tường minh, bí danh kiểu tuần hoàn hoặc
  quá sâu, và các bản ghi đệ quy theo giá trị — đều là lỗi thời điểm biên dịch.
- Mảng cố định `[T; N]` (trực tiếp hoặc qua bí danh kiểu) không thể được truyền
  hoặc trả về theo giá trị trong chữ ký hàm ngoại lai. Hãy truyền một con trỏ
  hoặc tham chiếu thay thế: `&[T; N]`, `&mut [T; N]`, `&unsafe [T; N]`,
  `*const [T; N]`, và `*mut [T; N]` vẫn là các tham số con trỏ hợp lệ.

Trên các mục tiêu ARM và x86 64-bit, bên gọi AOT có thể cho mượn một bản ghi
`@repr(C)` phẳng được khởi tạo cục bộ gồm các trường Boolean và số nguyên cho
một hàm ngoại lai có chữ ký cố định. Trình biên dịch bố trí từng trường tại độ
dịch C đã khai báo của nó. Đối với tham số khả biến, nó sao chép ngược các
trường trở lại sau lời gọi. Ví dụ, `kevent` trên Darwin báo cáo bốn byte khả
dụng cho một pipe chứa bốn byte. Bộ lọc có dấu và toàn bộ giá trị người dùng
kích thước con trỏ của nó đều truyền tới bên gọi nguyên vẹn.

Backend AOT gốc phải có khả năng nhận diện vùng cấp phát của bản ghi và khớp
tên cùng kiểu trường đã khai báo của nó. Hạ tầng hạ cấp mã gốc (native lowering)
thất bại đóng — thay vì truyền các phần đầu đối tượng Verum thô — đối với giá
trị trả về tổng hợp theo giá trị, tham số tổng hợp theo giá trị đòi hỏi điều
chỉnh trường, lời gọi tổng hợp biến thiên hoặc gián tiếp chưa được điều chỉnh,
bản ghi có vùng lưu trữ không xác định, và các bố cục có mảng nội tuyến hoặc
bản ghi lồng nhau cần chuyển đổi.

`@repr(transparent)` cho các lớp bao bọc kiểu mới (newtype wrappers):

```verum
@repr(transparent)
type Handle is (*mut Byte);
```

## Tương tác chuỗi {#string-interop}

Chuỗi C là `*const Byte` (kết thúc bằng null). Verum không có `from_c_str`: một
con trỏ không phải là một lát cắt, vì vậy bạn cung cấp độ dài và giải mã tường
minh.

```verum
mount core.intrinsics.memory.{slice_from_raw_parts};

let c: *const Byte = ...;
let bytes          = unsafe { slice_from_raw_parts(c, len) };
let text: Text     = Text.from_utf8(bytes)?;
```

`Text.from_utf8` trả về `Result<Text, Utf8Error>` — việc kiểm tra hợp lệ là
một giá trị bạn phải xử lý, không phải thứ diễn ra âm thầm trong một phép
chuyển đổi. Thay vào đó, `Text.from_utf8_lossy` thay thế bằng các ký tự thay
thế. Các dãy byte thô không kết thúc bằng null dùng `&unsafe [Byte]`.

## Hàm gọi lại (Callback) {#callbacks}

Truyền một hàm Verum có tên vào một tham số kiểu hàm của khai báo `extern "C"`.
Trình biên dịch gốc sử dụng các kiểu tham số và kết quả để sinh điểm vào C. Hàm
so sánh sau đây nhận hai con trỏ tới các byte đang sống và trả về một `Int32` âm,
bằng không hoặc dương.

```verum
extern "C" {
    fn bsearch(key: *const Byte, base: *const Byte, count: USize, width: USize,
               compare: fn(*const Byte, *const Byte) -> Int32) -> *mut Byte;
}

fn compare_bytes(left: *const Byte, right: *const Byte) -> Int32 {
    let a = @intrinsic("load_byte", left as Int);
    let b = @intrinsic("load_byte", right as Int);
    if a < b { -1 } else if a == b { 0 } else { 1 }
}
```

Một hàm gọi lại có thể nhận con trỏ thô và các giá trị vô hướng được hỗ trợ.
Các đối số và giá trị trả về của nó phải khớp với chữ ký C đã khai báo. Điểm
vào gốc có thời gian sống bằng cả chương trình. Bên gọi phải giữ mọi dữ liệu
được truy cập qua con trỏ còn sống trong mỗi lần gọi. Trạng thái bị bắt giữ,
ngữ cảnh thời điểm chạy, hàm bất đồng bộ, chữ ký có ném lỗi và kiểu tổng hợp
truyền theo giá trị đòi hỏi một giao diện khác.

## Tích hợp hệ thống biên dịch {#build-system-integration}

`Verum.toml` (tên viết thường `verum.toml` được chấp nhận như phương án dự phòng kế thừa):

```toml
[linker]
library_paths = ["/usr/local/lib"]
libraries = ["ssl", "crypto"]
extra_flags = ["-Wl,--as-needed"]

[linker.linux]
libraries = ["ssl", "crypto"]

[linker.macos]
extra_flags = ["-framework", "Security"]

[linker.windows]
libraries = ["kernel32", "user32"]
```

Hoặc dùng kịch bản biên dịch cho các thiết lập phức tạp. Xem
**[Hệ thống biên dịch](/vi/docs/tooling/build-system)**.

## Những gì Verum không làm {#what-verum-does-not-do}

- **Không có bindgen**: Verum không tự động sinh các liên kết FFI từ tệp tiêu
  đề C. Liên kết một thư viện C là một hành động soạn thảo khế ước có chủ đích.
- **Không có `extern "C++"`**: C++ với vô vàn biến thể ABI nằm ngoài phạm vi.
  Hãy bọc C++ trong một lớp đệm C (C shim).
- **Không tự động chuyển đổi (auto-marshalling)**: `Text` không âm thầm biến
  thành `char*`. Chính bạn viết phép chuyển đổi.

## Ví dụ thực hành — liên kết `libsodium` tối thiểu {#worked-example-a-minimal-libsodium-binding}

```verum
ffi Sodium {
    @extern("C")
    fn sodium_init() -> Int;

    @extern("C")
    fn randombytes_buf(buf: *mut Byte, size: Int);

    @extern("C")
    fn crypto_secretbox_easy(
        ciphertext: *mut Byte,
        message:    *const Byte,
        message_len: Int,
        nonce:      *const Byte,
        key:        *const Byte,
    ) -> Int;

    requires      message_len >= 0;
    memory_effects = Reads(message, nonce, key);
    memory_effects = Writes(ciphertext);
    thread_safe   = true;
    errors_via    = ReturnCode(result != 0);
    @ownership(borrow)
}

const KEY_BYTES:     Int = 32;
const NONCE_BYTES:   Int = 24;
const MAC_BYTES:     Int = 16;
const MAX_MSG_BYTES: Int = 1024;

// Bộ đệm byte FFI PHẢI đi qua ranh giới C dưới dạng mảng `[Byte; N]` đóng gói
// (hoặc các lát cắt con `&[Byte]` / `&mut [Byte]` được hậu thuẫn bởi vùng lưu
// trữ byte đóng gói), không bao giờ dùng `List<Byte>.as_mut_ptr()`, bởi vì
// `List<Byte>` lưu các khe NaN-boxed 8-byte thay vì các byte `uint8_t` liên tiếp.
public fn seal(message: &[Byte], key: &[Byte; 32]) -> List<Byte> {
    assert(message.len() <= MAX_MSG_BYTES);
    assert(Sodium.sodium_init() >= 0);

    let mut nonce: [Byte; NONCE_BYTES] = [0_u8; NONCE_BYTES];
    unsafe {
        Sodium.randombytes_buf((&mut nonce[..]).as_mut_ptr(), NONCE_BYTES);
    }

    let out_len = message.len() + MAC_BYTES;
    let mut out_buf: [Byte; MAX_MSG_BYTES + MAC_BYTES] = [0_u8; MAX_MSG_BYTES + MAC_BYTES];
    let rc = unsafe {
        Sodium.crypto_secretbox_easy(
            (&mut out_buf[0..out_len]).as_mut_ptr(), message.as_ptr(), message.len(),
            (&nonce[..]).as_ptr(), (&key[..]).as_ptr(),
        )
    };
    assert(rc == 0);

    let mut framed: List<Byte> = List.with_capacity(NONCE_BYTES + out_len);
    let mut i = 0;
    while i < NONCE_BYTES {
        framed.push(nonce[i]);
        i = i + 1;
    }
    let mut j = 0;
    while j < out_len {
        framed.push(out_buf[j]);
        j = j + 1;
    }
    framed
}
```

Mọi khối `unsafe` đều có phạm vi hẹp, khế ước biên ghim chặt những gì thư viện
đọc và ghi, và SMT giải quyết các điều kiện `requires` tại mỗi vị trí gọi. Xem
**[Cookbook → FFI](/vi/docs/cookbook/ffi)** để theo dõi hướng dẫn đầy đủ bao
gồm cả dịch lỗi.

## Xem thêm {#see-also}

- **[Cookbook → FFI](/vi/docs/cookbook/ffi)** — hướng dẫn từ đầu đến cuối kèm
  dịch lỗi qua ranh giới.
- **[Ngôn ngữ → thuộc tính](/vi/docs/language/attributes)** — `@extern`,
  `@repr`.
- **[Thư viện chuẩn → sys](/vi/docs/stdlib/sys)** — tầng khởi tạo nhân V-LLSI,
  nơi sử dụng cùng cơ chế FFI này.
- **[Kiến trúc → sinh mã](/vi/docs/architecture/codegen)** — cách backend LLVM
  phát sinh các trampoline FFI.
