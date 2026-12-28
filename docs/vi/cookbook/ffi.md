---
title: Gọi thư viện C
description: 'Các khối extern "C", hợp đồng ranh giới, chuyển đổi kiểu dữ liệu.'
locale: "vi"
canonicalId: "cookbook/ffi"
canonicalSha256: "d606dae6148ff2d9"
slug: "/vi/docs/cookbook/ffi"
---

# Gọi thư viện C {#calling-into-a-c-library}

Verum giao tiếp trực tiếp với C. Không cần bindgen, không cần wrapper tự sinh — bạn chỉ cần viết hợp đồng ranh giới một lần, và trình biên dịch sẽ thực thi nó.

## Bắt đầu nhanh {#quick-start}

Định nghĩa một bản ghi `@repr(C)` tương thích C-ABI (`CPoint`) sẵn sàng vượt qua
ranh giới `extern "C"` và thực thi trực tiếp trong Verum:

```verum
@repr(C)
type CPoint is {
    x: Float64,
    y: Float64,
};

fn dot_c(a: &CPoint, b: &CPoint) -> Float64 {
    a.x * b.x + a.y * b.y
}

fn main() {
    let p = CPoint { x: 3.0, y: 4.0 };
    let q = CPoint { x: 2.0, y: 5.0 };
    assert_eq(dot_c(&p, &q), 26.0);
    print(f"ffi ok: dot={dot_c(&p, &q)}");
}
```

### Ranh giới {#the-boundary}

Giả sử có một thư viện C `libfoo.so` cung cấp các hàm sau:

```c
int  foo_init(void);
int  foo_compute(const double *xs, int len, double *out);
void foo_shutdown(void);
```

Một lớp bọc (wrapper) bằng Verum:

`src/foo_bindings.vr`:

```verum
@ffi("libfoo.so")
extern "C" {
    fn foo_init() -> Int32;
    fn foo_compute(xs: *const Float, len: Int32, out: *mut Float) -> Int32;
    fn foo_shutdown();
}

ffi FooC {
    @extern("libfoo.so")
    fn compute(xs: &[Float]) -> Result<Float, Error>;

    requires       xs.len() > 0;
    memory_effects = Reads(xs) + Allocates;
    thread_safe    = true;
    errors_via     = ReturnCode(result < 0);
    @ownership(borrow)

    @extern("libfoo.so")
    fn init() -> Result<(), Error>;
    @extern("libfoo.so")
    fn shutdown();
}
```

Khối `ffi FooC { ... }` là lớp bọc **được định kiểu**; khối `extern "C"` là liên kết thô. Mỗi điểm đầu vào chỉ định thư viện nguồn bằng `@extern`, và các mệnh đề hợp đồng đi sau một hàm sẽ thuộc về hàm đó: `requires` / `ensures`, `memory_effects`, `thread_safe`, `errors_via` và `@ownership` (`grammar/verum.ebnf`, *2.7 FFI Boundary Declarations*).

Các mệnh đề gắn vào hàm đứng ngay phía trên chúng, vì vậy một khối mở đầu bằng mệnh đề mà không có hàm nào sẽ không phân tích cú pháp được. Giá trị của chúng được kiểm tra chặt chẽ: `thread_safe = 42` bị từ chối với lỗi "expected 'true' or 'false'", và `memory_effects = Zzz` bị từ chối với lỗi "expected memory effect". Kết hợp nhiều hiệu ứng bộ nhớ bằng `+`, không dùng dấu phẩy.

### Dạng đơn giản hơn cho thư viện nhỏ {#simpler-form-for-small-libraries}

```verum
@ffi("libfoo.so")
extern "C" {
    fn foo_init() -> Int32;
    fn foo_shutdown();
    fn foo_compute(xs: *const Float, len: Int32, out: *mut Float) -> Int32;
}

public fn foo_init_safe() -> Result<(), Error> {
    let rc = unsafe { foo_init() };
    if rc == 0 { Result.Ok(()) }
    else { Result.Err(Error.new(f"foo_init failed: {rc}")) }
}

public fn foo_compute_safe(xs: &[Float]) -> Result<Float, Error> {
    let mut out = 0.0;
    let rc = unsafe {
        foo_compute(
            xs.as_ptr() as *const Float,
            xs.len() as Int32,
            &mut out as *mut Float,
        )
    };
    match rc {
        0 => Result.Ok(out),
        n => Result.Err(Error.new(f"foo_compute: {n}")),
    }
}
```

### Chuyển đổi kiểu dữ liệu {#type-marshalling}

| Kiểu C | Kiểu tương ứng trong Verum |
|---|---|
| `int`, `int32_t` | `Int32` |
| `long`, `int64_t` | `Int64` |
| `unsigned`, `uint32_t` | `UInt32` |
| `size_t` | `USize` |
| `float` | `Float32` |
| `double` | `Float` (hoặc `Float64`) |
| `bool` / `_Bool` | `Bool` |
| `char *` (chuỗi C) | `*const Byte` + độ dài tường minh; chuyển sang `Text` qua `Text.from_utf8` |
| `const T *` (mảng) | `*const T` + độ dài tách riêng |
| `T *` (tham số đầu ra) | `*mut T` |
| `void *` | `*const Byte` hoặc kiểu mờ (opaque type) |
| `struct Foo { ... }` | `@repr(C) type Foo is { ... };` |
| `enum Foo { A = 0, B = 1 }` | `@repr(C)` / `@repr(Int32)` `type Foo is \| A \| B;` (các giá trị phân biệt `= N` tường minh được phân tích cú pháp rồi loại bỏ; hãy dùng các hằng số `Int32` cho giá trị enum C tùy chỉnh) |

### Chuỗi {#strings}

Chuỗi C kết thúc bằng ký tự null. Để truyền vào C:

Không có hàm trợ giúp `to_c_string` — thư viện chuẩn tự xây dựng bộ đệm thủ công, và `core/sys/fs_watch.vr` là mẫu tham chiếu:

```verum
fn nul_terminate(t: &Text) -> List<Byte> {
    let mut out = List.with_capacity(t.len() + 1);
    for b in t.clone().into_bytes().iter() { out.push(*b); }
    out.push(0);
    out
}

let c_string = nul_terminate(&"hello");
unsafe { c_fn(c_string.as_ptr()); }
```

Để nhận từ C:

```verum
unsafe {
    let ptr = c_fn_returning_string();
    // Bạn phải biết độ dài: C chỉ trả về con trỏ chứ không trả về lát cắt.
    // Gọi `strlen` nếu thư viện không cho biết độ dài, sau đó giải mã.
    // core.intrinsics.memory.slice_from_raw_parts
    let bytes = slice_from_raw_parts(ptr, len);
    let text  = Text.from_utf8(bytes)?;
    // ptr là tham chiếu mượn; nếu C sở hữu nó, đừng giải phóng.
}
```

### Kiểu cấu trúc — `@repr(C)` {#structs-repr-c}

```verum
@repr(C)
type CPoint is {
    x: Float64,
    y: Float64,
};

@ffi("libgeom.so")
extern "C" {
    fn distance(a: *const CPoint, b: *const CPoint) -> Float64;
}

let a = CPoint { x: 0.0, y: 0.0 };
let b = CPoint { x: 3.0, y: 4.0 };
let d = unsafe { distance(&a as *const CPoint, &b as *const CPoint) };     // 5.0
```

`@repr(C)` đảm bảo:
- Thứ tự trường = thứ tự khai báo.
- Phần đệm (padding) khớp với C ABI.
- Không có bit thẻ (tag bits) cho các kiểu `Copy`.

Đối với newtype trong suốt bọc quanh kiểu nguyên thủy, dùng `@repr(transparent)`.

### Hàm gọi lại (Callbacks) {#callbacks}

Trên macOS, `bsearch` trong libSystem nhận một bộ so sánh trên địa chỉ hai phần tử. Khai báo kiểu hàm gọi lại trên hàm ngoại lai và truyền tên của bộ so sánh Verum. Nạp từng phần tử theo độ rộng đã khai báo của nó.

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

Hai lời gọi dưới đây nằm trong cùng một hàm để vùng lưu trữ khóa và mảng tồn tại suốt mỗi lần tìm kiếm.

```verum
let sorted: [Byte; 4] = [3, 17, 41, 101];
let needle: Byte = 41;
let missing: Byte = 32;
let base = &sorted[0] as *const Byte;
let present = unsafe { bsearch(&needle as *const Byte, base, 4, 1, compare_bytes) };
let absent = unsafe { bsearch(&missing as *const Byte, base, 4, 1, compare_bytes) };
```

Lần tra cứu thứ nhất trả về con trỏ tới phần tử có giá trị 41. Lần thứ hai trả về con trỏ null vì 32 không có mặt. Bộ so sánh chạy đồng bộ trong suốt mỗi lần gọi.

### Liên kết {#linking}

Tên thư viện trên `@ffi("libfoo.so")` và `@extern("libfoo.so")` xác định thư
viện ngoại lai ngay tại vị trí khai báo. `verum.toml` không có bảng
`[ffi.<name>]` — hãy truyền thêm đường dẫn tìm kiếm thư viện gốc và các tham
số trình liên kết dưới mục `[linker]` trong `verum.toml` (hoặc thông qua môi
trường trình liên kết của nền tảng trong quá trình `verum build`).

### Handle mờ (Opaque handles) {#opaque-handles}

Các API C trả về con trỏ `void *` mờ bọc `*mut Byte` trong một newtype
`@repr(transparent)`:

```verum
@repr(transparent)
type FooHandle is (*mut Byte);

@ffi("libfoo.so")
extern "C" {
    fn foo_new() -> FooHandle;
    fn foo_free(h: FooHandle);
    fn foo_use(h: FooHandle, x: Int) -> Int;
}

public type Foo is { h: FooHandle };

implement Foo {
    public fn new() -> Foo { Foo { h: unsafe { foo_new() } } }
    public fn use_(&self, x: Int) -> Int { unsafe { foo_use(self.h, x) } }
}

implement Drop for Foo {
    fn drop(&mut self) { unsafe { foo_free(self.h); } }
}
```

### Các lỗi thường gặp {#pitfalls}

- **Không hoảng loạn (panic) xuyên qua ranh giới FFI.** Bọc thân hàm `extern "C" fn` trong `try { ... } recover { _ => sentinel_error_code }`.
- **Không lưu trữ tham chiếu bên trong mã C.** C không biết gì về CBGR (tham chiếu thế hệ dựa trên quyền năng); bất kỳ tham chiếu Verum nào bạn truyền sang về thực chất đều trở thành `&unsafe T` ở phía C.
- **Con trỏ null**: luôn kiểm tra. Dùng `ptr.is_null()` trước khi giải tham chiếu.
- **Kích thước**: `Int` trong Verum mặc định là 64-bit; `int` trong C là 32-bit. Hãy dùng `Int32` một cách tường minh trong chữ ký hàm.
- **Căn chỉnh và đóng gói**: dùng `@repr(packed)` nếu struct C được đóng gói (packed); nếu không, mặc định theo căn chỉnh chuẩn.

### Xem thêm {#see-also}

- **[Ngôn ngữ → FFI](/vi/docs/language/ffi)** — ngữ pháp hợp đồng ranh giới đầy đủ.
- **[intrinsics → memory](/vi/docs/stdlib/intrinsics#memory)** — các thao tác con trỏ thô.
- **[sys](/vi/docs/stdlib/sys)** — tầng lời gọi hệ thống V-LLSI (một ví dụ FFI quy mô lớn hơn).
