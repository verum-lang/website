---
sidebar_position: 5
title: "Hàm nội tại (intrinsics)"
description: "Các hàm nội tại trình biên dịch — số học, xử lý bit, số thực, bộ nhớ, nguyên tử, tensor, GPU, thời gian chạy và các thao tác phần cứng cấp thấp."
status: partial
status_detail: "Độ bao phủ tuân thủ trên trình thông dịch và native trải rộng trên các hàm nội tại arithmetic, bitwise, conversion, float, memory, atomic, control, type_info, simd, tensor và gpu, với các khoảng trống Tier-1 AOT theo từng mô-đun con đã được ghi nhận và theo dõi trong INVENTORY.md."
locale: "vi"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "af8bf169e8a6ea88"
slug: "/vi/docs/stdlib/intrinsics"
---

# `core.intrinsics` — Hàm nội tại trình biên dịch {#core-intrinsics-compiler-intrinsics}

Cầu nối do trình biên dịch cung cấp giữa mã Verum và các thao tác CPU hoặc
thời gian chạy. Các mô-đun thư viện chuẩn bậc cao hơn bọc các hàm này bằng
những API an toàn; trang này liệt kê bề mặt thô dành cho tác giả hệ thống
thời gian chạy, người viết trình điều khiển và chuyên gia vi tối ưu hóa.

## Ưu tiên các API thư viện chuẩn bậc cao {#prefer-high-level-apis}

Hầu hết mã ứng dụng nên gắn kết các lớp bọc bậc cao an toàn thay vì gọi trực tiếp `core.intrinsics.*`:

| Nhóm hàm nội tại | Mô-đun bậc cao nên dùng thay thế |
|---|---|
| `arithmetic` / `bitwise` / `conversion` | Các phương thức gắn sẵn trên `Int`, `Float`, `UInt*`, `Int*` trong [`core.base`](./base) |
| `float` (lượng giác sơ cấp, mũ, căn bậc hai, làm tròn) | [`core.math`](./math) |
| `atomic` (nạp, lưu, CAS, hàng rào) | `AtomicInt`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering` trong [`core.sync`](./sync) |
| `memory` (cấp phát, sao chép, chưa khởi tạo) | `Heap<T>`, `Shared<T>`, `MaybeUninit<T>` trong [`core.base`](./base) và [`core.mem`](./mem) |
| `simd` / `tensor` / `gpu` | [`core.simd`](./simd), `core.math.tensor` và [`core.math`](./math) |
| `lowlevel` / `platform` / `runtime.*` | [`core.sys`](./sys) và [`core.runtime`](./runtime) |

## Chọn nhóm hàm nội tại {#choosing-an-intrinsic-group}

Sử dụng bảng quyết định này khi triển khai các nguyên thủy thời gian chạy, trình cấp phát hoặc nhân cấp thấp mà không thể biểu diễn thông qua các lớp bọc thư viện chuẩn bậc cao hơn:

| Tác vụ | Mô-đun con hàm nội tại | Ring | Ghi chú |
| --- | --- | --- | --- |
| Số học số nguyên có kiểm tra, bao vòng, bão hòa hoặc mở rộng | `core.intrinsics.arithmetic` | Ring 0 | Các nguyên thủy chính xác theo độ rộng làm nền cho thao tác gắn sẵn trên `Int`/`UInt*` |
| Dịch bit, xoay bit, dịch phễu, `clz`/`ctz`/`popcnt`, hoán đổi byte | `core.intrinsics.bitwise` | Ring 0 | Tất định xuyên suốt Tầng 0 và Tầng 1 |
| Làm tròn IEEE 754, FMA/FMS, phân loại, diễn giải lại bit | `core.intrinsics.float`, `core.intrinsics.conversion` | Ring 0 | Ưu tiên `core.math` cho toán học vô hướng khả chuyển |
| Nạp, lưu, CAS, thao tác RMW không khóa, hàng rào bộ nhớ/trình biên dịch | `core.intrinsics.atomic` | Ring 0 | Ưu tiên `core.sync` (`AtomicInt`, `AtomicBool`, `AtomicPtr`) |
| Sao chép con trỏ thô, `uninit`/`zeroed`, khối volatile, thao tác lát cắt thô | `core.intrinsics.memory` | Ring 0 | Bảo toàn chứng thực bố cục; ưu tiên các lớp bọc an toàn trong `core.mem` |
| Bố cục kiểu thời gian biên dịch (`size`, `alignment`, `stride`, `needs_drop`) | `core.intrinsics.type_info` | Ring 0 | Các thuộc tính bố cục thuộc quyền sở hữu của khai báo |
| Gợi ý rẽ nhánh, bẫy, `catch_unwind`, siêu dữ liệu đích, `spin_hint` | `core.intrinsics.control`, `core.intrinsics.platform` | Ring 0 | RNG của hệ điều hành và ranh giới unwind |
| Làn vector, thao tác tensor mờ đục và nhân thiết bị/luồng GPU | `core.intrinsics.simd`, `core.intrinsics.tensor`, `core.intrinsics.gpu` | Ring 0 | Ưu tiên `core.simd` và `core.math.tensor` |
| Móc nối ABI thời gian chạy trực tiếp (bất đồng bộ, CBGR, bộ nhớ thô, đồng bộ hóa, TLS, kịch bản) | `core.intrinsics.runtime.*` | Ring 0 | Ranh giới thời gian chạy nội bộ; dùng `core.async`/`core.runtime`/`core.sys` |
| Thanh ghi đặc thù kiến trúc, tính năng CPU, thao tác nhân và MMIO | `core.intrinsics.lowlevel.*` | Ring 1 | `x86_64`, `aarch64` và `kernel` là `@llvm_only`; `mmio` chạy trên cả hai tầng |

## Bắt đầu nhanh {#quick-start}

Gọi trực tiếp số học có kiểm tra, phép đếm bit chính xác theo độ rộng và các thuộc tính bố cục kiểu thuộc quyền sở hữu của khai báo:

```verum
mount core.intrinsics.arithmetic.{checked_add, saturating_sub};
mount core.intrinsics.bitwise.{clz_u32, popcnt_u32};

fn main() {
    assert_eq(checked_add(40_i32, 2_i32), Maybe.Some(42_i32));
    assert_eq(saturating_sub(3_u8, 10_u8), 0_u8);
    assert_eq(clz_u32(1_u32), 31);
    assert_eq(popcnt_u32(0b1011_u32), 3);
    assert_eq(Int64.size, 8);
    assert_eq(Int64.alignment, 8);
}
```

### Phân tầng Ring: Ring 0 so với Ring 1 {#ring-layering-ring-0-vs-ring-1}

| Cây con | Ring | Lý do |
|---|---|---|
| `core.intrinsics` (`arithmetic`, `bitwise`, `float`, `atomic`, `memory`, `type_info`, `conversion`, `control`, `platform`, `simd`, `tensor`, `gpu`, `runtime.*`) | **Ring 0 (`primitive`, cố kết)** | Các nguyên thủy cốt lõi được trình biên dịch nhận diện, phụ thuộc lẫn nhau với `core.base` (`Maybe`, `Result`) và `core.types`. |
| `core.intrinsics.lowlevel` (`x86_64`, `aarch64`, `kernel`, `mmio`) | **Ring 1 (`platform`, cố kết)** | Việc thăm dò tính năng phần cứng (`lowlevel.aarch64`) đọc `core.sys.linux.auxv`, và `core.sys` xây dựng trực tiếp trên các hàm nội tại này. |

| Danh mục | Mô-đun / Tệp | Vai trò |
|---|---|---|
| [Số học](#arithmetic) | `arithmetic.vr` | Số học số nguyên/số học có kiểm tra, bao vòng, bão hòa, báo tràn và mở rộng |
| [Xử lý bit](#bitwise) | `bitwise.vr` | Thao tác bit, dịch bit, xoay bit, dịch phễu, đếm bit bật/bit không, hoán đổi byte/bit |
| [Số thực dấu phẩy động](#float) | `float.vr` | Toán sơ cấp, làm tròn, FMA/FMS, phân loại IEEE 754 và diễn giải lại bit |
| [Nguyên tử](#atomic) | `atomic.vr` | Nạp, lưu, CAS, thao tác RMW tổng quát và theo độ rộng, cùng hàng rào bộ nhớ/trình biên dịch |
| [Bộ nhớ](#memory) | `memory.vr` | Sao chép khối/có kiểu, con trỏ thô, lát cắt, `uninit`/`zeroed`, `list_storage_move`, khối volatile |
| [Thông tin kiểu](#type-info) | `type_info.vr` | Thuộc tính bố cục thời gian biên dịch (`size`, `alignment`, `stride`, `bits`, `id`, `name`), `needs_drop`, `min_align` |
| [Chuyển đổi kiểu](#conversion) | `conversion.vr` | Ép kiểu số, `bitcast`, chuyển đổi byte theo thứ tự endian, bộ mã hóa/giải mã bit IEEE 754 |
| [Điều khiển](#control) | `control.vr` | Gợi ý rẽ nhánh (`likely`/`unlikely`/`expect`), `trap`/`abort`/`panic`, `catch_unwind`, RNG của hệ điều hành |
| [Nền tảng](#platform) | `platform.vr` | Truy vấn đích (`is_debug`, `target_os`/`arch`, `target_has_atomic`/`feature`), `rdtsc`/`rdtscp`, `spin_hint` |
| [SIMD](#simd) | `simd.vr` | Phủ vector mức làn (splat), trích xuất/chèn, tráo đổi (shuffle), số học, rút gọn, mặt nạ |
| [Tensor](#tensor) | `tensor.vr` | Tạo tensor handle mờ đục, hình dạng, đại số tuyến tính, rút gọn, tích chập, chuẩn hóa |
| [GPU](#gpu) | `gpu.vr` | Quản lý thiết bị, cấp phát, truyền dữ liệu, luồng, sự kiện, ghi nhận đồ thị, khởi chạy nhân |
| [Thời gian chạy](#runtime) | `runtime/*.vr` | ABI thời gian chạy cho thao tác bất đồng bộ, CBGR, động cơ I/O, bộ nhớ thô, syscall OS, kịch bản, đồng bộ hóa, văn bản, tầng thực thi, thời gian, TLS |
| [Cấp thấp](#low-level) | `lowlevel/*.vr` | Các hàm nội tại phần cứng đặc thù kiến trúc ở Ring 1 (`x86_64`, `aarch64`, `kernel`, `mmio`) |

Các chú thích bạn sẽ gặp trên các khai báo hàm nội tại:
- `@intrinsic("…")` — gắn kết một khai báo với một khóa hàm nội tại VBC đã đăng ký.
- `@llvm_only` — chỉ khả dụng khi hạ bậc (lowering) xuống LLVM (không có trong
  trình thông dịch VBC).
- `@inline(always)` — trình biên dịch luôn nội tuyến (inline).
- `@target_feature(enable = "…")` — yêu cầu một tính năng CPU đích cụ thể.

---

## Các khóa hàm nội tại chưa đăng ký {#unimplemented-intrinsic-keys}

Một hàm được khai báo với khóa `@intrinsic` chưa đăng ký sẽ thất bại theo cơ
chế đóng an toàn (fail closed): khi biên dịch mã người dùng sẽ phát cảnh báo về
khóa không xác định, và khi gọi hàm sẽ kích hoạt một bẫy thời gian chạy nêu
tên khóa bị thiếu thay vì trả về một giá trị giữ chỗ.

Tất cả các khóa `verum.*` có không gian tên được khai báo trong `core/`
(`verum.io.write_stderr`, `verum.process.exit` và
`verum.x25519.scalar_mult`) đều đã được đăng ký trong sổ đăng ký VBC, không
còn khóa `verum.*` nào chưa được triển khai trong thư viện chuẩn. Các nguyên
thủy mật mã (SHA-2, SHA-3/SHAKE, BLAKE3, Ed25519, NIST P-256 và các lược đồ
hậu lượng tử), TLS 1.3, QUIC, HTTP/3, các phép toán dấu phẩy động IEEE 754
tất định (`core.math.ieee754_deterministic`), danh tính SPIFFE, Kubernetes và
các máy khách lưu trữ bí mật (`core.security.secrets`) đều được triển khai bằng
Verum thuần túy trên nền các nguyên thủy VBC đã đăng ký thay vì các hàm nội
tại máy chủ chưa triển khai.

Các nguyên thủy ngôn ngữ và thư viện chuẩn được triển khai trực tiếp dưới dạng
hàm nội tại VBC đã đăng ký, được hạ bậc bởi trình thông dịch và phần phụ trợ
LLVM gốc, hoàn toàn không có lớp đệm (shim) C/C++ do dự án tự viết. Việc lựa
chọn đích và các giới hạn theo tầng vẫn được áp dụng (ví dụ: các hàm nội tại
phần cứng `@llvm_only` không khả dụng trong trình thông dịch VBC). [Công cụ CLI](/vi/docs/tooling/cli)
báo cáo chẩn đoán hàm nội tại theo từng bản dựng cho đích đã chọn.

## Trạng thái tuân thủ theo mô-đun con {#conformance-status-by-submodule}

Các trạng thái tuân theo [quy ước trạng thái](./status-convention.md), với các
bộ kiểm thử tuân thủ nằm trong `core-tests/intrinsics/<module>/`.

| Mô-đun con | Trạng thái | Bộ kiểm thử tuân thủ & ghi chú |
|---|---|---|
| `arithmetic` | `partial` | [`core-tests/intrinsics/arithmetic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/arithmetic) — các phép toán số nguyên có kiểm tra và bão hòa tổng quát tuân thủ độ rộng toán hạng đã khai báo; các họ phép toán khác cần được xác thực riêng. |
| `bitwise` | `partial` | [`core-tests/intrinsics/bitwise`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/bitwise) — các phép dịch, xoay, đếm bit và hoán đổi cốt lõi đã được bao phủ; các hồi quy tập con vẫn đang được theo dõi. |
| `float` | `partial` | [`core-tests/intrinsics/float`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/float) — các hàm trợ giúp sơ cấp, làm tròn (`roundeven`/`rint`/`nearbyint` qua `RoundEvenF64`), cực trị (`minimum`/`maximum`) và phân loại được bao phủ trên cả hai tầng; phép phủ định dấu phẩy động đa hình (`fneg`/`fms`) vẫn còn hạn chế trong hạ bậc AOT. |
| `memory` | `partial` | [`core-tests/intrinsics/memory`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/memory) — các thao tác mức giá trị và cầu nối con trỏ thô; `uninit<T>()` và `zeroed<T>()` bảo toàn siêu dữ liệu bố cục lưu trữ đã khai báo (`InitMemory`) qua quá trình khởi tạo tổng quát trên cả hai tầng. |
| `atomic` | `partial` | [`core-tests/intrinsics/atomic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/atomic) — bộ kiểm thử trình thông dịch kiểm nghiệm load/store/RMW/CAS/hàng rào; việc xử lý bộ đôi `(observed, succeeded)` của compare-and-swap trong AOT và vùng lưu trữ nguyên tử dựa trên con trỏ thô `List` vẫn chỉ hoàn thiện một phần. |
| `type_info` | `partial` | [`core-tests/intrinsics/type_info`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/type_info) — thuộc tính kiểu bảo toàn chứng thực khai báo ở cả hai tầng; `needs_drop<T>()` đọc kế hoạch hủy đã khai báo và từ chối các chứng thực chưa đầy đủ. |
| `conversion` | `partial` | [`core-tests/intrinsics/conversion`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/conversion) — xem [hạn chế chuyển đổi byte](#byte-conversion-limitations); việc diễn giải lại bit Float32 cũng có một hạn chế trong AOT. |
| `control` | `partial` | [`core-tests/intrinsics/control`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/control) — gợi ý rẽ nhánh, lệnh không làm gì và hàm trợ giúp ngẫu nhiên của hệ điều hành vượt qua dưới trình thông dịch; khôi phục tải trọng panic của `catch_unwind` và việc mở hộp `expect<T>` tổng quát trong biểu thức số học vẫn còn hạn chế. |
| `platform` | `partial` | [`core-tests/intrinsics/platform`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/platform) — siêu dữ liệu đích, năng lực nguyên tử, truy vấn tính năng CPU, `rdtsc`/`rdtscp`, `spin_hint`. |
| `tensor` | `partial` | [`core-tests/intrinsics/tensor`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/tensor) — trình thông dịch chạy đầy đủ nhân CPU; AOT hạ bậc nhóm lõi và bẫy tường minh ở các thao tác chưa hỗ trợ. |
| `simd` / `gpu` | `partial` | [`core-tests/intrinsics/simd`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/simd) · [`core-tests/intrinsics/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/gpu) — `simd` hiện hạ bậc về dự phòng vô hướng một làn; `gpu` thiếu tuân thủ phần phụ trợ hoàn chỉnh. |
| `lowlevel/*` | `partial` | [`core-tests/intrinsics/lowlevel/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/lowlevel/mod) — `lowlevel.mmio` hoạt động trên cả hai tầng; `x86_64`, `aarch64` và `kernel` mang tính đặc quyền/`@llvm_only` và không khả dụng trong trình thông dịch. |
| `runtime/tier,time,mem_raw,cbgr,sync,tls` | `partial` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — các bộ kiểm thử cầu nối thời gian chạy bao phủ truy vấn tầng thực thi, đồng hồ, bộ nhớ thô, CBGR, futex/spinlock/hàng rào/waitgroup và khe TLS vượt qua dưới trình thông dịch. |
| `runtime/text` | `partial` | [`core-tests/intrinsics/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/text) — cầu nối thời gian chạy UTF-8 và mã hóa văn bản cấp thấp vượt qua các bộ kiểm thử đơn vị/thuộc tính dưới trình thông dịch; một số đường dẫn tích hợp chọn lọc vẫn chỉ hoàn thiện một phần. |
| `runtime/io,os` | `unverified` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — các cầu nối hàm nội tại cấp thấp cho động cơ I/O và syscall OS vẫn chưa được kiểm chứng. |
| `runtime/scripting` | `partial` | [`core-tests/intrinsics/runtime/scripting`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/scripting) — trình thông dịch bao phủ phân loại kết quả, `last_error_kind`, biến toàn cục, nhiên liệu sandbox và chuyển đổi `List`; AOT không có hook trình biên dịch báo mã lỗi `4`. |
| `runtime/async_ops` / `runtime/syscall` | `unverified` | [`core-tests/intrinsics/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/async_ops) · [`core-tests/intrinsics/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/syscall) — các khai báo ABI thô; nên ưu tiên các lớp bọc có kiểu trong `core.async` và `core.sys`. |
| `mod` mô-đun gộp | `partial` | [`core-tests/intrinsics/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/mod) · [`core-tests/intrinsics/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/mod) — ưu tiên danh sách tái xuất khẩu tường minh hơn `mount` dấu ngoặc nhọn dùng ký tự đại diện. |

Các hạn chế mở mang tính xuyên suốt: giải tham chiếu con trỏ thô dưới kiểm tra
Tầng 0, phân giải không tất định của `mount` dấu ngoặc nhọn bằng ký tự đại diện
trên mô-đun gộp, một số thân hàm nội tại tổng quát được biên dịch sẵn ngoài bộ
kiểm thử số học, ép kiểu các hằng nguyên trần `Int` sang tham số `USize`/`ISize`
trên các hàm tự do biên dịch sẵn, lựa chọn nhánh dự phòng `@cfg` trên các mục
`const`, và cô lập trạng thái giữa các kiểm thử khi chạy bộ kiểm thử trình
thông dịch ở mức đồng thời cao.

---

## Số học {#arithmetic}

Số học tổng quát trên `<T>` không ràng buộc hoặc `<T: Integer>`. Nhiều biến thể bao phủ ngữ nghĩa
kiểm tra (`checked`) / bao vòng (`wrapping`) / bão hòa (`saturating`) / báo tràn (`overflowing`).

Đối với các đối số số nguyên cùng kiểu, `checked_add`, `checked_sub` và
`checked_mul` trả về `None` nếu kết quả chính xác nằm ngoài miền giá trị của
kiểu đó. Các hàm tương ứng `saturating_add`, `saturating_sub` và
`saturating_mul` kẹp kết quả về biên gần nhất. Ví dụ, cộng 250 và 10 dưới kiểu
`UInt8` cho `None` đối với phép cộng kiểm tra và 255 đối với phép cộng bão hòa.
Với toán hạng `Int64`, cùng lời gọi đó trả về `Some(260)` và 260.

```verum
// Cơ bản
add<T>(a: T, b: T) -> T         sub<T>(a, b) -> T        mul<T>(a, b) -> T
div<T>(a, b) -> T                rem<T>(a, b) -> T        neg<T>(a) -> T
abs<T>(a) -> T                   signum<T>(a) -> T

// Có kiểm tra — trả về Maybe<T>; None khi tràn số
checked_add<T>(a, b) -> Maybe<T>    checked_sub / checked_mul / checked_div
checked_rem / checked_neg / checked_abs / checked_shl / checked_shr

// Báo tràn — trả về (result, overflowed: Bool)
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr
add_overflow<T>(a, b) -> (T, Bool)  sub_overflow / mul_overflow

// Bao vòng — số học mô-đun, không tràn số
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_div / wrapping_rem / wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

// Bão hòa — kẹp ở T.MIN / T.MAX
saturating_add<T>(a, b) -> T      saturating_sub / saturating_mul
saturating_div<T: Integer>(a, b) -> T
saturating_neg / saturating_abs

// So sánh
eq<T>(a, b) -> Bool        ne / lt / le / gt / ge
min<T>(a, b) -> T          max<T>(a, b) -> T        clamp<T>(x, lo, hi) -> T

// Số học mở rộng
widening_mul<T: Integer>(a, b) -> (T, T)          // phần thấp, phần cao
widening_mul_signed<T: Integer>(a, b) -> (T, T)
carrying_add<T: Integer>(a, b, carry: Bool) -> (T, Bool)
borrowing_sub<T: Integer>(a, b, borrow: Bool) -> (T, Bool)

// Tiện ích
leading_sign_bits<T>(a) -> Int
ilog2<T>(a) -> Int                       ilog10<T>(a) -> Int
is_power_of_two<T: Integer>(a) -> Bool
checked_next_power_of_two<T: Integer>(a) -> Maybe<T>
wrapping_next_power_of_two<T: Integer>(a) -> T
```

`widening_mul` trả về nửa thấp và nửa cao của tích không dấu ở độ rộng số
nguyên đã khai báo. `widening_mul_signed` diễn giải cả hai toán hạng dưới dạng
giá trị bù hai có dấu ở độ rộng đó. `carrying_add` và `borrowing_sub` trả về
cờ nhớ hoặc cờ mượn không dấu ở cùng độ rộng, kể cả khi các đối số mang kiểu
có dấu. Ví dụ, nhân hai giá trị `255_u8` tạo ra `(1_u8, 254_u8)`. Các phép toán
từ máy chấp nhận số nguyên nguyên thủy và các bí danh trong suốt của chúng
thông qua `core.base.protocols.Integer`. Việc chuyển đổi giá trị `UInt128` bằng
`as T` sử dụng độ rộng và tính có dấu của đích khi `T: Integer`. Ví dụ,
`254_u128` trở thành `-2_i8` với `Int8` và `254_u8` với `UInt8`. Các bản ghi
do người dùng định nghĩa có thể cung cấp phép toán số học thông qua các giao
thức toán tử như `Mul`.

Các biến thể theo độ rộng cụ thể (ví dụ `wrapping_add_u32`, `saturating_mul_u8`)
được cung cấp để tránh khởi tạo tổng quát trên các đường dẫn nóng.

### Điều kiện panic ở các dạng bẫy lỗi {#panic-conditions-on-the-trapping-forms}

Các phép toán không mang tiền tố `checked` / `wrapping` / `saturating` sẽ
panic với các đầu vào dưới đây. Hãy dùng họ `checked_*` để khôi phục mà
không bị panic.

| Phép toán | Panic khi (số nguyên có dấu T) | Hành vi với số thực |
|----|-------------------------------|-----------------|
| `add` / `sub` / `mul` | tràn trên / tràn dưới | IEEE 754 — bão hòa về `±inf` |
| `div` | `b == 0`; **và** `T.MIN / -1` (kết quả toán học không biểu diễn được) | `x / 0.0 = ±inf`; `0.0 / 0.0 = NaN` |
| `rem` | `b == 0`; `T.MIN % -1` | IEEE 754 |
| `neg` / `abs` | `T.MIN` (kết quả toán học `\|T.MIN\|` không biểu diễn được) | đảo dấu / `abs(NaN) = NaN`, `abs(±inf) = +inf` |
| `wrapping_div` / `wrapping_rem` | `b == 0` (cặp `T.MIN / -1` bao vòng thay vì panic) | không áp dụng |

`signum` là hàm toàn phần: trả về `-1` / `0` / `1` cho số nguyên; với số thực
NaN thì trả về NaN. `add` / `sub` / `mul` trên kiểu `T` không dấu là các phép
toán mô-đun thông thường theo độ rộng bit và không bao giờ panic do tràn số.

### Trạng thái tuân thủ — số học (một phần) {#conformance-status-arithmetic-partial}

Bộ kiểm thử: `core-tests/intrinsics/arithmetic/`.

**Được bao phủ dưới `--interp`:** `add`, `sub`, `mul`, `div`, `rem`, `neg`,
`abs`, `abs_signed`, `signum`; `checked_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(kèm `_u64`); `add_overflow`, `sub_overflow`, `mul_overflow`, và
`overflowing_add`/`sub`/`mul`/`neg`/`shl`/`shr`; `wrapping_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(`Int`) và các hàm theo độ rộng `wrapping_*_u8`/`_i8`/`_u32`;
`saturating_add`/`sub`/`mul`/`div`/`neg`/`abs` và `saturating_*_u8`/`_i8`/`_u16`/`_i16`/`_u32`/`_i32`/`_i64`;
`widening_mul`, `widening_mul_signed`, `carrying_add`, `borrowing_sub`; các hàm
bọc so sánh (`eq`/`ne`/`lt`/`le`/`gt`/`ge`); và các tiện ích số nguyên
(`leading_sign_bits`, `ilog2`, `ilog10`, `is_power_of_two`,
`checked_next_power_of_two`, `wrapping_next_power_of_two`). Các phép toán không
có mã thao tác VBC chuyên dụng (`checked_rem`, `checked_shl`/`shr`,
`overflowing_neg`/`shl`/`shr`, `saturating_div`, `widening_mul[_signed]`,
`carrying_add`, `borrowing_sub`, `leading_sign_bits`, `ilog10`,
`is_power_of_two`, `checked_next_power_of_two`, `wrapping_next_power_of_two`)
được triển khai trực tiếp dưới dạng thân hàm Verum thuần túy trong
`core/intrinsics/arithmetic.vr`. Các khai báo `mount X.{name}` tường minh gắn
trực tiếp tên hàm nội tại đã nạp mà không xung đột với các hàm nạp chồng chưa
nạp. Các hàm tự do tổng quát `min`, `max` và `clamp` hạ tầng qua các hàm nội tại
so sánh tổng quát (`le` / `ge`) để có thứ tự chính xác trên cả kiểu số nguyên
lẫn dấu phẩy động (khớp với `x.min(y)`, `x.max(y)` và `x.clamp(lo, hi)`).

**Hạn chế đã biết:**

- **Điều phối lời gọi lồng nhau:** các lời gọi hàm nội tại tổng quát lồng nhau
  như `mul(a, add(b, c))` có thể điều phối nhầm lời gọi bên ngoài. Hãy ưu tiên
  dạng toán tử (`==`, `<`, `+`, `*`, …) và các hàm nội tại theo độ rộng cụ thể
  (`saturating_add_u32`, …) trong các biểu thức tổng quát lồng nhau.

---

## Xử lý bit {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: UInt32) -> T   shr (số học)  lshr (logic)  ashr (số học)
rotl<T>(a, n: UInt32) -> T  rotr<T>(a, n: UInt32) -> T
fshl<T>(a, b, n: UInt32) -> T  fshr<T>(a, b, n: UInt32) -> T  // dịch phễu (funnel shift)

clz<T>(a) -> Int            // đếm số bit 0 ở đầu
ctz<T>(a) -> Int            // đếm số bit 0 ở cuối
popcnt<T>(a) -> Int         // đếm số bit 1
leading_ones<T>(a) -> Int   trailing_ones<T>(a) -> Int

bswap<T>(a) -> T            bitreverse<T>(a) -> T
byte_swap_bits<T>(a) -> T
```

Các biến thể có kích thước cố định: `clz_u32`, `ctz_u64`, `popcnt_u64`, v.v.

Mọi dạng tổng quát đều vận hành ở **độ rộng 64-bit** (giá trị số nguyên VBC
là i64 tại thời gian chạy — cùng mô hình với [số học](#arithmetic)). Các biến
thể đếm `_u32` có độ rộng chính xác: `clz_u32` trừ đi phần dư 32 bit của vật
chứa (`clz64(x) - 32`) và `ctz_u32` đặt một bit canh (`ctz64(x | 1<<32)`) để
một từ toàn số 0 trả về `32`, chứ không phải `64`.

`byte_swap_bits` đảo ngược thứ tự bit *bên trong* từng byte (vị trí các byte
giữ nguyên) — đồng nhất thức `byte_swap_bits = bswap ∘ bitreverse`. `ashr` mở
rộng dấu; `lshr` điền số 0; `shr` đơn thuần là dịch phải số học.

### Trạng thái tuân thủ — xử lý bit (một phần) {#conformance-status-bitwise-complete}

Bộ kiểm thử: `core-tests/intrinsics/bitwise/`. Cả `verum test --interp` và
`verum test --aot` đều kiểm nghiệm bề mặt xử lý bit công khai, bao gồm các định
luật đại số Boolean (giao hoán, kết hợp, De Morgan, phân phối, lũy đẳng), các
bất biến thao tác bit (tự nghịch đảo, bảo toàn `popcnt`, nghịch đảo phép xoay),
`clz_u32`/`ctz_u32` chính xác theo độ rộng, dịch phải logic và số học
(`lshr`/`ashr`), và `byte_swap_bits`. Các hồi quy chọn lọc vẫn đang được theo
dõi trong bảng kiểm kê tuân thủ.

Ở chế độ dựng AOT thông thường, cog thư viện chuẩn `core` được cung cấp từ
kho lưu trữ biên dịch sẵn nhúng sẵn để trình sinh mã gốc chỉ biên dịch các hàm
có thể đi tới được.

---

## Số thực dấu phẩy động {#float}

```verum
// Sơ cấp
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int32) -> T
hypot<T>(x, y) -> T

// Làm tròn
floor<T>(x) -> T           ceil / round / roundeven / trunc / nearbyint / rint

// Hợp nhất (Fused)
fma<T>(a, b, c) -> T       // a*b+c làm tròn một lần
fms<T>(a, b, c) -> T       // a*b-c

// Dấu / độ lớn
copysign<T>(mag, sign) -> T
minnum / maxnum            // xử lý NaN theo IEEE 754
minimum / maximum          // nhận biết số 0 có dấu
fmod / remquo              fabs / fneg

// Lượng giác
sin / cos / tan / asin / acos / atan / atan2 / sincos

// Hyperbolic
sinh / cosh / tanh / asinh / acosh / atanh

// Phân loại
is_nan / is_inf / is_finite / is_normal / is_subnormal
is_sign_negative / is_sign_positive / is_infinite
```

Với `Float32` và `Float64`, `exp10(x)` tính mười lũy thừa `x`. Cả hai số 0 có
dấu đều cho kết quả là một. Âm vô cực cho dương không và dương vô cực cho dương
vô cực.

`remquo(x, y)` trả về phần dư IEEE và một giá trị `Int`. Hàm làm tròn thương
số tới số nguyên gần nhất, ưu tiên số nguyên chẵn khi ở chính giữa. Kết quả
số nguyên giữ lại bảy bit thấp của độ lớn thương số cùng với dấu của thương số.
Phần dư bằng 0 giữ nguyên dấu của `x`. Đầu vào NaN, số bị chia vô cực hoặc số
chia bằng 0 cho kết quả `(NaN, 0)`. Với số bị chia hữu hạn và số chia vô cực,
kết quả là `(x, 0)`.

### Thao tác bit IEEE 754 {#ieee-754-bit-operations}

```verum
f32_to_bits(f: Float32) -> UInt32          f32_from_bits(b: UInt32) -> Float32
f64_to_bits(f: Float64) -> UInt64          f64_from_bits(b: UInt64) -> Float64

f32_infinity() / f32_neg_infinity() / f32_nan()
f64_infinity() / f64_neg_infinity() / f64_nan()

infinity() -> Float       nan() -> Float        epsilon() -> Float
min_positive() -> Float   max_float() -> Float
```

Mô hình thời gian chạy: số thực VBC là IEEE **f64** (`Float32` được mở rộng
thành `f64` tại thời gian chạy); các dạng tổng quát dùng `f64` tự nhiên còn
`_f32`/`_f64` mang đúng độ rộng của chúng. Hầu hết các hàm điều phối thông qua
mã thao tác `MathExtended` (~2 ns).

### Trạng thái tuân thủ — số thực dấu phẩy động (một phần) {#conformance-status-float-partial}

Bộ kiểm thử: `core-tests/intrinsics/float/`. Cả hai tầng đều đăng ký và hạ bậc
toán học sơ cấp, làm tròn chẵn khi ở chính giữa (`roundeven`, `rint`, `nearbyint`
qua `MathSubOpcode::RoundEvenF64`), `trunc` (qua `trunc_f64`), cực trị
(`minimum`, `maximum`), vị từ phân loại (`is_subnormal`, `is_sign_negative`,
`is_sign_positive`), `expm1`, `log1p`, `hypot`, `cbrt`, `powi` và các hằng số
IEEE-754 (`epsilon`, `min_positive`, `max_float`).

**Hạn chế đã biết — chỉ AOT (trình thông dịch đạt):** phép phủ định số thực
đa hình (`fneg`/`fms`) không đổi dấu số thực trong quá trình hạ bậc AOT.

---

## Nguyên tử (Atomic) {#atomic}

`MemoryOrder` có năm biến thể: `Relaxed`, `Acquire`, `Release`, `AcqRel` và
`SeqCst`. Mọi thao tác đều nhận một thứ tự bộ nhớ tường minh.

| Thao tác | Ràng buộc tổng quát | Lưu trữ và kết quả |
|---|---|---|
| `atomic_load` | `T: Atomic` | Đọc `&T`, trả về `T` |
| `atomic_store` | `T: Atomic` | Ghi một giá trị vào `&mut T` |
| `atomic_xchg` | `T: Atomic` | Hoán đổi qua `&mut T`, trả về giá trị cũ |
| `atomic_cmpxchg`, `atomic_cmpxchg_weak` | `T: Atomic` | So sánh và hoán đổi qua `&mut T`, trả về `(T, Bool)` |
| `atomic_add`, `atomic_sub` | `T: Atomic + Integer` | Cập nhật qua `&mut T`, trả về giá trị cũ |
| `atomic_max`, `atomic_min` | `T: Atomic + Integer` | Dùng phép so sánh có dấu và trả về giá trị cũ |
| `atomic_umax`, `atomic_umin` | `T: Atomic + Integer` | Dùng phép so sánh không dấu và trả về giá trị cũ |
| `atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor` | `T: Atomic + Integer` | Thực hiện cập nhật từng bit và trả về giá trị cũ |

Phép so sánh-và-hoán-đổi nhận riêng thứ tự thành công và thứ tự thất bại. Biến
thể yếu (`weak`) có thể thất bại giả (spuriously). `atomic_fence(order)` và
`compiler_fence(order)` cung cấp hàng rào đồng bộ không cần toán hạng lưu trữ.

`Atomic` và `Integer` là các năng lực độc lập: số học số nguyên bao gồm cả giá
trị 128-bit, trong khi các triển khai nguyên tử chuẩn bao phủ độ rộng vô hướng
lên tới 64 bit. `target_has_atomic<T>()` kiểm tra hỗ trợ cho đích đã chọn; chỉ
riêng việc triển khai giao thức không khẳng định hỗ trợ của đích hay tính không
khóa (lock freedom).

11 thao tác RMW tổng quát (`atomic_xchg`, `atomic_add`, `atomic_sub`,
`atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor`, `atomic_max`,
`atomic_min`, `atomic_umax`, `atomic_umin`) có các mục đăng ký bảo toàn độ
rộng trực tiếp (`DeclaredAtomicRmw`); `atomic_load`, `atomic_store`,
`atomic_cmpxchg` và `atomic_cmpxchg_weak` vẫn bí danh tới các thao tác VBC
64-bit, vì vậy hãy dùng các nguyên thủy theo độ rộng cụ thể cho vùng lưu trữ
hẹp hơn. Các hàm chuyển tiếp tổng quát cũng có thể bị từ chối với lỗi `E312`
trong lúc bộ kiểm tra xác lập nguồn gốc tham chiếu được lưu. Những hạn chế này
nằm trong đường dẫn hàm bọc tổng quát, độc lập với truy vấn năng lực của đích.
Xem [triển khai điều phối hàm nội tại](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs).

### Các nguyên thủy VBC trực tiếp theo độ rộng {#vbc-direct-width-specific-primitives}

```verum
atomic_load_u8/u16/u32/u64/i32/i64/ptr(ptr, order: UInt8) -> T
atomic_store_u8/u16/u32/u64/i32/i64/ptr(ptr, value, order: UInt8)
atomic_cas_u8/u16/u32/u64/i32/i64/ptr(ptr, expected, desired, success_order: UInt8, failure_order: UInt8) -> (T, Bool)
atomic_fetch_add_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_sub_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_and_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_or_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_xor_u8/u32/u64(ptr, mask, order: UInt8) -> T
atomic_exchange_u8/u16/u32/u64/i32/i64(ptr, new, order: UInt8) -> T
```

### Kích thước Int (theo độ rộng con trỏ nền tảng) {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

Mọi hàm nội tại `atomic_cas_*` đều trả về `(T, Bool)` — `(observed_value, succeeded)`:
khi thành công `observed == expected` và `desired` được ghi vào (`succeeded == true`);
khi thất bại `observed` là giá trị hiện tại của ô nhớ và ô nhớ không bị chạm tới
(`succeeded == false`). Các hằng số `ORDERING_*` là bậc thang độ mạnh kiểu `UInt8`
(`Relaxed` = `0` … `SeqCst` = `4`) được các hàm nội tại theo độ rộng tiêu thụ;
ADT `MemoryOrder` là bề mặt có kiểu phủ lên trên chúng.

### Trạng thái tuân thủ — nguyên tử (một phần) {#conformance-status-atomic-partial}

Bộ kiểm thử: `core-tests/intrinsics/atomic/`. Các kiểm thử tuân thủ đơn luồng
xác minh ngữ nghĩa giá trị (kết quả đọc-sửa-ghi và giá trị trước đó được trả
về) cho load/store, `fetch_add`/`sub`/`and`/`or`/`xor`, `exchange`,
compare-and-swap và các hàng rào đồng bộ dưới trình thông dịch. Các thao tác
nạp, lưu, so sánh-hoán-đổi và RMW nguyên tử cũng vận hành đồng nhất xuyên qua
ranh giới lời gọi trên cả thanh ghi vô hướng cục bộ bị phơi bày lẫn trường bản
ghi qua Tầng 0 và Tầng 1, đồng thời từ chối rõ ràng các vật chứa không tương
thích (tiêu đề đối tượng heap được quản lý, độ rộng vô hướng không khớp, địa chỉ
thanh ghi phơi bày đã thu hồi, toán hạng không phải số nguyên và ghi qua mượn
chỉ đọc) trước khi truy cập bộ nhớ.

**Hạn chế đã biết — chỉ AOT:** các kiểm thử vận hành thực thi thao tác nguyên
tử thông qua con trỏ thô lấy từ `List.as_mut_ptr()` thất bại dưới AOT (bao gồm
cả `store` và `load` thông thường) do đường dẫn lưu trữ con trỏ thô dựa trên
`List` của AOT chứ không phải do bản thân các lệnh nguyên tử. Kiểu `MemoryOrder`,
các hằng số `ORDERING_*` và hàng rào đồng bộ đều đạt trên cả hai tầng. Ngữ nghĩa
thứ tự giữa các luồng thuộc về một bộ kiểm thử đồng thời (nằm ngoài phạm vi
tại đây).

---

## Bộ nhớ {#memory}

```verum
// Khối lớn
memmove(dst: &mut Byte, src: &Byte, count: USize)
memcpy(dst: &mut Byte, src: &Byte, count: USize)
memset(dst: &mut Byte, val: Byte, count: USize)
memcmp(a: &Byte, b: &Byte, count: USize) -> Int32

// Có kiểu
copy<T>(src: &T, dst: &mut T)
copy_nonoverlapping<T>(src: &T, dst: &mut T, count: USize) // UB nếu chồng lấn
swap<T>(a: &mut T, b: &mut T)
replace<T>(dst: &mut T, value: T) -> T
forget<T>(value: T)                                // rò rỉ, không gọi drop
transmute<S, D>(value: S) -> D                    // diễn giải lại bit

// Con trỏ
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: USize)
ptr_offset<T>(p: *const T, count: ISize) -> *const T
ptr_offset_mut<T>(p: *mut T, count: ISize) -> *mut T
ptr_add<T>(p, count) / ptr_sub<T>(p, count)
null_ptr<T>() -> *const T          null_ptr_mut<T>() -> *mut T
ptr_is_null<T>(p) -> Bool
ptr_is_aligned<T>(p) -> Bool       ptr_is_aligned_to<T>(p, align: USize) -> Bool
drop_in_place<T>(p: *mut T)

// Lát cắt (slice, unsafe)
slice_from_raw_parts<T>(p: *const T, len: USize) -> &[T]
slice_from_raw_parts_mut<T>(p: *mut T, len: USize) -> &mut [T]
slice_len<T>(s: &[T]) -> USize
slice_as_ptr<T>(s: &[T]) -> *const T
slice_as_mut_ptr<T>(s: &mut [T]) -> *mut T
slice_get_unchecked<T>(s: &[T], i: USize) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: USize) -> &mut T
slice_subslice<T>(s: &[T], start: USize, end: USize) -> &[T]
slice_subslice_mut<T>(s: &mut [T], start: USize, end: USize) -> &mut [T]
slice_split_at<T>(s: &[T], at: USize) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: USize) -> (&mut [T], &mut [T])

// Khởi tạo thô
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// Thao tác thanh ghi đơn từ core.intrinsics.lowlevel.mmio
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// Thao tác khối unsafe & lưu trữ danh sách từ core.intrinsics.memory
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
// Các hàm trợ giúp cùng họ: list_storage_stride, list_storage_read, list_storage_write, list_storage_resize
volatile_copy<T>(src: *const T, dst: *mut T, count: USize)
volatile_set<T>(dst: *mut T, val: T, count: USize)

// Chuyển đổi tham chiếu
ptr_to_ref<T>(p: *const T) -> &T                   // UB nếu null
ptr_to_mut_ref<T>(p: *mut T) -> &mut T
```

Một lát cắt (slice) thô trên `*const Byte` đọc các byte liên tiếp bắt đầu từ
địa chỉ được cung cấp. Để ghi byte tại chỗ, hãy truyền một `*mut Byte` vào
`slice_from_raw_parts_mut`. Độ dài đếm theo số phần tử. Khi chủ sở hữu là một
`List<Byte>`, hãy dùng phương thức `as_slice()` hoặc `as_mut_slice()` của nó
để góc nhìn giữ nguyên bố cục lưu trữ của danh sách.

`list_storage_move` di chuyển `count` ô phần tử bên trong một danh sách được
mượn độc quyền và trả về `()`. Cả hai miền phải nằm vừa trong dung lượng của
danh sách và có thể chồng lấn lên nhau. Thao tác giữ nguyên độ dài và không
chạy bất kỳ phép sao chép hay hủy phần tử nào. Người gọi phải tự theo dõi
những ô nào vẫn đang ở trạng thái đã khởi tạo và đảm bảo mỗi giá trị sống
được hủy đúng một lần. Việc di chuyển một tham chiếu giữa các ô vẫn bảo toàn
thời gian sống ban đầu của nó.

Các lời gọi trực tiếp `@intrinsic("replace", slot, replacement)` tuân theo cùng
hợp đồng ghi ô có kiểm tra như `core.base.memory.replace`: bộ kiểm tra kiểu
xác minh số lượng đối số, yêu cầu tham chiếu ô khả biến độc quyền, kiểm tra
định kiểu của giá trị thay thế, thực thi các quy tắc mượn tại lời gọi và tiêu
thụ affine, từ chối việc thoát tham chiếu có kiểm tra, bảo toàn theo dõi nguồn
gốc tải trọng cũ trên giá trị trả về và giữ nguyên nguồn gốc ghi khoản mượn
được lưu trên ô đích.

### Theo dõi trạng thái khởi tạo {#tracking-initialization}

Hãy dùng `Maybe<T>` khi bạn cần kiểm tra xem một ô có đang giữ giá trị hay
không. `is_some()` kiểm tra biến thể mà không đọc vào vùng lưu trữ thô.
`replace(value)` lưu `Some(value)` và trả về giá trị tùy chọn trước đó.
`take()` trả về tùy chọn hiện tại và để lại `None`. Số 0 là một tải trọng hợp lệ.

```verum
fn main() {
    let mut slot: Maybe<Int> = Maybe.None;
    assert(!slot.is_some());
    let previous = slot.replace(0);
    assert(previous.is_none());
    assert(slot.is_some());
    let value = slot.take();
    assert(value == Maybe.Some(0));
    assert(slot.is_none());
}
```

Trong `core.intrinsics.memory`, các hàm `unsafe` là `uninit<T>()` và
`zeroed<T>()` trả về trực tiếp `T` và bảo toàn bố cục lưu trữ đã khai báo của
`T` (`InitMemory`) qua quá trình khởi tạo tổng quát trên cả hai tầng thực thi.
Hãy khởi tạo vùng lưu trữ từ `uninit<T>()` trước khi đọc hoặc hủy nó. Chỉ sử
dụng kết quả của `zeroed<T>()` như một giá trị khi mẫu bit toàn số 0 hợp lệ
cho kiểu `T`.

Đối với khởi tạo thủ công, `core.base.memory.MaybeUninit<T>` bọc một giá trị
`T` duy nhất mà không có thẻ trạng thái khởi tạo. Hãy tự mình theo dõi các lần
ghi thành công, bao gồm cả những lần ghi qua `as_mut_ptr()`. Chỉ gọi
`assume_init()`, `assume_init_ref()` hoặc `assume_init_mut()` sau khi đã xác
lập rằng ô đó chứa một `T` hợp lệ. Một tham chiếu thô không thể tự xác lập
điều đó.

Phương thức `write(value)` của lớp bọc ghi đè lên ô mà không hủy tải trọng cũ.
Việc hủy lớp bọc cũng bỏ qua hàm hủy của tải trọng. Trước khi tái sử dụng hoặc
giải phóng vùng lưu trữ, hãy di chuyển ra ngoài hoặc hủy mọi giá trị đang sống
đúng một lần.

### Bộ nhớ thô và căn chỉnh {#raw-memory-and-alignment}

Dùng `ptr_is_aligned<T>` để kiểm tra địa chỉ so với `T.alignment`. Phép kiểm
tra này không đọc giá trị và không xác lập rằng địa chỉ còn sống. Dùng
`ptr_read_unaligned<T>` hoặc `ptr_write_unaligned<T>` cho giá trị tại một địa
chỉ có thể thiếu căn chỉnh tự nhiên của `T`. Người gọi cần một vùng nhớ sống,
có thể đọc hoặc có thể ghi bao phủ toàn bộ giá trị. Một giá trị được đọc từ
vùng lưu trữ phải có biểu diễn hợp lệ cho kiểu đã khai báo của nó. Hãy gọi
`volatile_copy` và `volatile_set` trong một khối `unsafe`. Tham số `count` tính
theo số phần tử. Hãy truyền một kiểu số nguyên cụ thể có độ rộng 8, 16, 32
hoặc 64 bit, `Float32`, `Float64`, `Bool` hoặc `Char`. Một tham số kiểu mở
hoặc một bản ghi có cùng kích thước không thể xác lập kiểu phần tử.

Đối với `count` khác 0, hãy cung cấp các con trỏ đã căn chỉnh và đủ không gian
có thể ghi tại đích. Phép sao chép cũng cần các phần tử nguồn đã khởi tạo và
đọc được. Các vùng nhớ chồng lấn được cho phép. Một phép tự sao chép thực hiện
đầy đủ từng lần đọc và ghi volatile. Giá trị `count` bằng 0 cho phép con trỏ
null. Truy cập volatile không cung cấp tính nguyên tử hay đồng bộ hóa.

Một thao tác ghi thô chuyển quyền sở hữu đối số của nó và bỏ qua hàm hủy của
nội dung trước đó. Hãy giải phóng mọi chủ sở hữu trước đó trước khi ghi. Sau
khi đọc ngược một giá trị affine ra, hãy tiêu thụ chủ sở hữu đó một lần và coi
các byte cũ là chưa khởi tạo. Một bản ghi gồm nhiều trường chiếm các ô giá trị
Verum hoàn chỉnh. Đối với định dạng dây bên ngoài, hãy đọc từng trường vô hướng
riêng lẻ và xử lý tường minh thứ tự byte.

---

## Thông tin kiểu {#type-info}

Dùng các thuộc tính kiểu cho bố cục lưu trữ và danh tính. Chúng giữ lại chính
xác các đối số kiểu xuyên qua các lời gọi tổng quát và mã byte đã lưu.

| Thuộc tính | Kết quả | Ý nghĩa |
|----------|--------|---------|
| `T.size` | `Int` | Kích thước lưu trữ khai báo tính bằng byte |
| `T.alignment` | `Int` | Căn chỉnh lưu trữ bắt buộc |
| `T.stride` | `Int` | Bước nhảy (stride) phần tử mảng đã căn chỉnh |
| `T.bits` | `Int` | Kích thước lưu trữ khai báo tính bằng bit |
| `T.id` | `UInt64` | Danh tính được kiểm tra trong một chương trình đã liên kết |
| `T.name` | `Text` | Tên chẩn đoán của kiểu đầy đủ |

Kích thước đến từ khai báo đã phân giải, bao gồm các bí danh và đối số tổng
quát. Cách viết tên kiểu không tự xác lập bố cục của nó. Thiếu siêu dữ liệu
bố cục sẽ gây lỗi; nó không tự sinh ra kích thước từ máy mặc định.

`T.id` nhận diện kiểu đầy đủ đã phân giải trong phạm vi một chương trình đã
liên kết. Các bí danh dùng chung danh tính với đích của chúng; các khai báo
danh nghĩa và các đối số tổng quát vẫn tách biệt. Phần triển khai kiểm tra
khóa đầy đủ trước khi chấp nhận một định danh rút gọn. Thiếu chứng thực hoặc
xung đột sẽ sinh ra lỗi. Các con số này không phải là lược đồ bền vững hay định
danh xuyên bản dựng. Xem [thuộc tính kiểu](/vi/docs/language/type-properties#names-and-identifiers).

`T.name` phân giải các bí danh và bao gồm cả chủ sở hữu danh nghĩa lẫn đối số
tổng quát. Đây là văn bản chẩn đoán, không phải khóa duy nhất hay sự cho phép
để ép kiểu giá trị. Các kiểu hàm có thể gọi mà hợp đồng tính toán đầy đủ
không khả dụng cho VBC và các phép chiếu chưa phân giải sẽ bị từ chối thay vì
được gán một tên đã xóa kiểu.

`core.intrinsics.type_info` xuất khẩu thêm hai truy vấn nữa:

- `needs_drop<T>() -> Bool` báo cáo liệu kế hoạch hủy thuộc quyền sở hữu của
  khai báo thực tế có thực hiện dọn dẹp hay không. Thiếu bằng chứng về trường
  hoặc hàm hủy sẽ gây lỗi. Một bản ghi có quyền sở hữu vẫn đòi hỏi dọn dẹp ngay
  cả khi các trường của nó là kiểu vô hướng.
- `min_align() -> USize` lấy mức căn chỉnh nguyên thủy tối thiểu từ bố cục byte
  đã khai báo.


---

## Chuyển đổi kiểu {#conversion}

```verum
// Số nguyên ↔ số thực
int_to_float<I, F>(x: I) -> F        uint_to_float<U, F>(x: U) -> F
float_to_int<F, I>(x: F) -> I        float_to_uint<F, U>(x: F) -> U

// Độ chính xác
fpext<S, D>(x: S) -> D               fptrunc<S, D>(x: S) -> D
sext<S, D>(x: S) -> D                zext<S, D>(x: S) -> D
itrunc<S, D>(x: S) -> D

// Diễn giải lại mức bit
unsafe fn bitcast<S, D>(x: S) -> D   // vô hướng số có độ rộng bằng nhau

// Bố cục byte
to_le_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_be_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_ne_bytes<T, const N: USize>(x: T) -> [Byte; N]
from_le_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_be_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_ne_bytes<T, const N: USize>(bytes: [Byte; N]) -> T

// Theo độ rộng cụ thể: đầu vào/đầu ra Int, với mảng 2, 4 hoặc 8 byte
to_le_bytes_2 / _4 / _8
to_be_bytes_2 / _4 / _8
from_le_bytes_2 / _4 / _8
from_be_bytes_2 / _4 / _8

// Thứ tự byte (Endianness)
to_le<T>(x) / to_be<T>(x) / from_le<T>(x) / from_be<T>(x)

// Hàm tiện ích
int_to_bytes<T, const N: USize>(x: T) -> [Byte; N]
f32_to_bits(f) -> UInt32             f32_from_bits(b) -> Float32
f64_to_bits(f) -> UInt64             f64_from_bits(b) -> Float64
```

Dùng `bitcast` bên trong một khối `unsafe` để diễn giải lại các bit của một
giá trị số nguyên hoặc số thực dấu phẩy động IEEE. Cả hai đối số kiểu phải phân
giải thành các đại lượng vô hướng số có độ rộng bit bằng nhau. Một tham chiếu,
bản ghi hoặc handle không thể đóng vai trò vô hướng số chỉ vì vùng lưu trữ của
nó có cùng kích thước.

Với các cặp IEEE cố định, hãy dùng `f32_to_bits`, `f32_from_bits`, `f64_to_bits`
và `f64_from_bits`. Trình thông dịch từ chối các mẫu NaN binary64 có thể xung
đột với thẻ giá trị của nó. Trên các đích little-endian, `to_le` và `from_le`
giữ nguyên thứ tự byte còn `to_be` và `from_be` đảo ngược thứ tự byte.

### Trạng thái tuân thủ — chuyển đổi kiểu (một phần) {#conformance-status-conversion-partial}

Bộ kiểm thử: `core-tests/intrinsics/conversion/`.

Hỗ trợ chuyển đổi byte phụ thuộc vào khai báo số và phần phụ trợ thực thi
được chọn. Các khai báo trong
[`core/intrinsics/conversion.vr`](https://github.com/verum-lang/verum/blob/main/core/intrinsics/conversion.vr)
chỉ rõ hình dạng kết quả; bộ sinh được chọn cũng quyết định cách lưu trữ của chúng.

### Hạn chế chuyển đổi byte {#byte-conversion-limitations}

Các kiểm tra trình thông dịch thông thường trên macOS arm64 xác minh từng byte
đầu ra cho các dạng sau:

| Lời gọi và gán kết quả | Trình thông dịch |
|---|---|
| `UInt64.to_be_bytes()`, kiểu kết quả suy diễn | Các byte kỳ vọng đạt, kể cả đọc theo chỉ mục trong vòng lặp. |
| `UInt64.to_be_bytes()` hoặc `UInt64.to_le_bytes()`, kết quả `[Byte; 8]` tường minh | Các byte kỳ vọng đạt. |
| Hằng mảng `[Byte; 8]` có định kiểu | Các byte kỳ vọng đạt. |
| `UInt16.to_be_bytes()` với `[Byte; 2]`, hoặc `UInt32.to_be_bytes()` với `[Byte; 4]` | Các byte kỳ vọng đạt. |

Việc xác thực AOT vẫn tách biệt. Các kiểm soát LLVM/JIT tập trung bao phủ một
số thân hàm số học và vùng lưu trữ kết quả lời gọi mảng, nhưng không khẳng
định các chương trình AOT hoàn chỉnh, chuyển đổi ngược hay việc sử dụng tùy ý
qua ranh giới hàm. Các bộ tiêu thụ gốc với vùng lưu trữ chưa được chứng minh
vẫn giữ nguyên các
[từ chối biên dịch đã được ghi nhận](/vi/docs/architecture/codegen#storage-of-array-call-results).

Các mảng byte kích thước cố định không có một bố cục lưu trữ phổ quát duy nhất.
Một số hàm có chữ ký mảng giống hệt nhau có thể trả về giá trị đóng gói chặt
hoặc giá trị dựa trên danh sách. Việc ràng buộc một kết quả vào `[Byte; N]` tự
nó không sao chép kết quả đó vào một bộ đệm byte liên tiếp. Cả kiểu trả về
được khai báo lẫn phép kiểm tra phần tử đạt đều không tự xác lập một con trỏ
byte thô an toàn cho FFI. Hãy tuân thủ
[hợp đồng bộ đệm byte](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md)
cho đúng bộ sinh và bộ tiêu thụ trên phần phụ trợ đích.

[`Sha256.digest`](/vi/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)
cũng trả về hàm băm kỳ vọng cho một đầu vào đã biết đáp án thông qua trình
thông dịch thông thường, bao gồm phép chuyển đổi độ dài big-endian nội bộ của
nó. Các hàm băm khác và việc thực thi hàm băm gốc cần xác thực riêng.

Việc diễn giải lại bit Float32 có một hạn chế AOT riêng: `f32_to_bits` và
`f32_from_bits` có thể trả về `0` thay vì mẫu bit kỳ vọng.

---

## Điều khiển {#control}

```verum
trap() -> !                         // hủy bỏ — "không được phép thực thi"
unsafe fn unreachable() -> !         // gợi ý UB
debugtrap()                          // điểm ngắt gỡ lỗi
nop()                                 // lệnh giữ chỗ không làm gì
unsafe fn assume(cond: Bool)          // gợi ý cho bộ tối ưu hóa
likely(cond: Bool) -> Bool            // gợi ý dự đoán rẽ nhánh
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T, locality: UInt32)
prefetch_write<T>(p: *mut T, locality: UInt32)

panic(msg: Text) -> !
abort() -> !                          // dừng ngay; không tháo ngăn xếp (unwinding)
debug_assert(cond, msg)
unsafe fn unreachable_unchecked() -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> !

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // RNG của hệ điều hành
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` chạy một hàm gọi lại đồng bộ và trả về
giá trị của nó trong `Result.Ok`. Nếu bắt được panic, lỗi trả về là một
`IntrinsicPanicInfo`. Gọi `message()` để mượn văn bản thông báo và `location()`
để lấy một `IntrinsicSourceLocation` được mượn tùy chọn. Đọc vị trí bằng
`file()`, `line()`, `column()` và `offset()`. Điểm vào `panic_impl` cung cấp
tệp, dòng và cột và ghi nhận độ dời (offset) bằng 0.
[Kiểm thử tải trọng panic](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### Trạng thái tuân thủ — điều khiển (chưa xác minh) {#conformance-status-control-value-surface-both-tiers}

Bộ kiểm thử: `core-tests/intrinsics/control/` (`verum test --interp` và `--aot`).

Các hàm nội tại **gợi ý rẽ nhánh** trong suốt về mặt ngữ nghĩa — chúng định
hướng bộ tối ưu hóa đồng thời trả về nguyên vẹn toán hạng chính: `likely(c)` /
`unlikely(c)` trả về `c`, và `expect<T>(v, hint)` trả về `v` (gợi ý chỉ mang
tính tham khảo).

`likely`, `unlikely` và `expect` hạ bậc thông qua hàm nội tại đã đăng ký
`expect`, trả về nguyên vẹn đối số thứ nhất và coi toán hạng gợi ý chỉ là
tham khảo trên cả hai tầng thực thi.

Các thao tác được bao phủ gồm đồng nhất thức gợi ý rẽ nhánh (`Int` / `Bool` / `Text`),
`nop()` / `assume(true)` / `debug_assert(true)`, `random_float()` ∈
`[0.0, 1.0)`, `random_u64()` và các gợi ý nhúng trong luồng điều khiển.

**Hạn chế đã biết:** `expect<T>` tổng quát có thể trả về một biểu diễn giá
trị được đóng hộp (boxed) khiến phép dùng trong số học (`acc + expect(i * i, 0)`)
cho kết quả sai; các gợi ý không tổng quát `likely` và `unlikely` không bị ảnh
hưởng.

Các kiểm thử tải trọng panic bao phủ trường hợp hàm gọi lại hoàn tất bình
thường và khôi phục một panic có thông tin vị trí trong trình thông dịch, bao
gồm thực thi từ mã byte đã tuần tự hóa. Mức bao phủ cho các thao tác phân kỳ
và nạp trước (prefetch) vẫn chỉ hoàn thiện một phần.

---

## Nền tảng {#platform}

Các hằng số đích và chế độ dựng sử dụng cấu hình biên dịch đã chọn. `is_debug()`
tuân theo cờ khẳng định gỡ lỗi (debug-assertions); `is_release()` là phần bù
của nó. Các truy vấn này mô tả đích biên dịch, không phải máy đang chạy trình
biên dịch.

```verum
is_debug() -> Bool          is_release() -> Bool

target_os() -> UInt8           // mã hóa rút gọn, xem platform.vr
target_arch() -> UInt8
target_pointer_width() -> UInt32
target_is_little_endian() -> Bool

rdtsc() -> UInt64                         // x86_64
rdtscp() -> (UInt64, UInt32)              // x86_64
spin_hint()                                // lệnh pause / yield
```

Trên x86_64, `rdtscp()` đọc đồng thời bộ đếm dấu thời gian và `IA32_TSC_AUX`.
Hệ điều hành chọn giá trị phụ trợ này. Nó có thể mang ý nghĩa khác với ID
bộ xử lý. Việc thực thi đòi hỏi quyền dùng CPUID và đọc bộ đếm, và sẽ thất
bại trên CPU không có RDTSCP. Thao tác này không cung cấp hàng rào bộ nhớ đầy
đủ hay đồng bộ hóa giữa các lõi.

`target_has_atomic<T>()` báo cáo hỗ trợ lưu trữ nguyên tử cho một kiểu số
nguyên, boolean hoặc con trỏ đã khai báo, bao gồm các bí danh. Nó kết hợp giới
hạn độ rộng nguyên tử của phần phụ trợ đã chọn với các độ rộng được VBC triển
khai. Kích thước bằng nhau không khiến một bản ghi trở thành nguyên tử; các đối
số kiểu chưa phân giải bị từ chối. Mã byte tổng quát giữ lại chứng thực kiểu
và đánh giá nó dựa trên đích thực thi.

`target_has_feature(feature: Text)` kiểm tra danh mục tính năng CPU đã chọn
theo tên chính xác. Các tên bị tắt hoặc không xác định trả về `false`; siêu dữ
liệu đích không khả dụng gây ra lỗi. Các tùy chọn CPU và tính năng chi phối
cả hai truy vấn lẫn việc sinh mã gốc. Tên CPU và công tắc tính năng không hợp
lệ sẽ bị từ chối.

Hỗ trợ lưu trữ nguyên tử tuân theo mô hình thực thi của đích; nó không hứa hẹn
đa luồng bộ nhớ dùng chung. Ví dụ, WebAssembly có thể hỗ trợ các thao tác lưu
trữ nguyên tử trong mô hình đơn luồng của mình mà không cần tính năng CPU
`atomics`. Hãy dùng truy vấn tính năng khi sự phân biệt đó quan trọng. Các hàm
này không mở rộng các vị từ `@cfg` được hỗ trợ. Bộ nhúng VBC độc lập phải cung
cấp năng lực đích một cách tường minh; năng lực bị thiếu không bao giờ biến
thành câu trả lời phỏng đoán.

---

## SIMD {#simd}

Các nguyên thủy mức làn (`core/intrinsics/simd.vr`). API bậc cao hơn nằm tại
[`simd`](/vi/docs/stdlib/simd).

```verum
simd_splat<V, T>(val: T) -> V
simd_extract<V, T>(vec: V, idx: UInt32) -> T
simd_insert<V, T>(vec: V, idx: UInt32, val: T) -> V
simd_shuffle<V, M>(a: V, b: V, mask: M) -> V

// Giảm chiều ngang (Horizontal reductions)
simd_reduce_add<V, T>(vec: V) -> T
simd_reduce_mul<V, T>(vec: V) -> T
simd_reduce_min<V, T>(vec: V) -> T
simd_reduce_max<V, T>(vec: V) -> T
simd_reduce_and<V, T>(vec: V) -> T
simd_reduce_or<V, T>(vec: V) -> T
simd_reduce_xor<V, T>(vec: V) -> T

// Số học theo từng phần tử
simd_add<V>(a: V, b: V) -> V      simd_sub<V>(a: V, b: V) -> V
simd_mul<V>(a: V, b: V) -> V      simd_div<V>(a: V, b: V) -> V
simd_neg<V>(a: V) -> V            simd_abs<V>(a: V) -> V
simd_sqrt<V>(a: V) -> V           simd_fma<V>(a: V, b: V, c: V) -> V
simd_min<V>(a: V, b: V) -> V      simd_max<V>(a: V, b: V) -> V

// So sánh và chọn theo mặt nạ
simd_cmp_eq<V, M>(a: V, b: V) -> M   simd_cmp_ne<V, M>(a: V, b: V) -> M
simd_cmp_lt<V, M>(a: V, b: V) -> M   simd_cmp_le<V, M>(a: V, b: V) -> M
simd_cmp_gt<V, M>(a: V, b: V) -> M   simd_cmp_ge<V, M>(a: V, b: V) -> M
simd_select<M, V>(mask: M, a: V, b: V) -> V

// Phép toán bit và dịch bit
simd_bitwise_and<V>(a: V, b: V) -> V  simd_bitwise_or<V>(a: V, b: V) -> V
simd_bitwise_xor<V>(a: V, b: V) -> V  simd_bitwise_not<V>(a: V) -> V
simd_shift_left<V, S>(a: V, amount: S) -> V
simd_shift_right<V, S>(a: V, amount: S) -> V
```

---

## Tensor {#tensor}

Tính toán tensor thời gian chạy trên **các handle mờ đục** (`Int` ở bề mặt).
Làm nền cho `math.tensor` và ngăn xếp vi phân tự động (autodiff). Trình thông
dịch thực thi các nhân CPU (`crates/verum_vbc/src/interpreter/tensor.rs`; bao
gồm SVD/QR/eig/einsum/conv2d); Tầng 1 hạ bậc trực tiếp xuống LLVM IR mà không
dùng lớp đệm C/C++.

**Hợp đồng dây và mã hóa mã thao tác con.** Mọi hàm nội tại tensor đều phát ra
`Opcode::TensorExtended` (`0xFC`) với các toán hạng `[dst][mode?][arg-registers…]` —
mọi giá trị đều đi qua thanh ghi, không bao giờ dưới dạng tức thời nội tuyến,
và phong bì byte toán hạng (chứ không phải lượt đọc của nhánh xử lý) thúc đẩy
dòng lệnh tiến tới. Đây là thẩm quyền duy nhất được dùng chung bởi bộ phát mã,
các nhánh trình thông dịch và bộ hạ bậc AOT. Bên trong `TensorSubOpcode`:

- `TensorSubOpcode::BatchNorm` được gán mã thao tác con **`0xB9`**.
- Byte mã thao tác con **`0xFF`** được dành riêng vĩnh viễn làm
  `TENSOR_EXT_ESCAPE_SUB_OP` cho các phong bì thoát mở rộng `TensorExtSubOpcode`
  (`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`).
  `TensorSubOpcode::from_byte(0xFF)` vĩnh viễn là `None`, đảm bảo các toán
  hạng `BatchNorm` không thể va chạm với phong bì thoát.

### Kiểu dữ liệu phần tử (các hằng số `DTYPE_*`) {#element-dtypes-dtype-constants}

Truyền các hằng số này cho `tensor_new` / `tensor_fill` / `tensor_from_slice` /
`tensor_cast` — chúng phản chiếu mã hóa byte `DType` thời gian chạy:

| Hằng số | Id | | Hằng số | Id |
|---|---|---|---|---|
| `DTYPE_F32` | 0 | | `DTYPE_U64` | 8 |
| `DTYPE_F64` | 1 | | `DTYPE_U32` | 9 |
| `DTYPE_F16` | 2 | | `DTYPE_U16` | 10 |
| `DTYPE_BF16` | 3 | | `DTYPE_U8` | 11 |
| `DTYPE_I64` | 4 | | `DTYPE_BOOL` | 12 |
| `DTYPE_I32` | 5 | | `DTYPE_COMPLEX64` | 13 |
| `DTYPE_I16` | 6 | | `DTYPE_COMPLEX128` | 14 |
| `DTYPE_I8` | 7 | | | |

Các thao tác đọc (`tensor_get_scalar → Float`) và ghi (`tensor_set_scalar`,
điền giá trị, sao chép `from_slice`) đều **tự chuyển đổi dtype** theo cả hai
chiều, bao gồm cả tensor F32 và số nguyên. Việc cấp phát, khởi tạo lát cắt
và giải phóng tensor gốc (`verum_tensor_free`) tính toán kích thước byte của
bộ đệm nền từ `dtype` dạng `u8` lưu trong tiêu đề tensor (`16` byte mỗi phần
tử cho `DTYPE_COMPLEX128`, `8` byte mỗi phần tử cho các dtype vô hướng) để độ
rộng cấp phát và giải phóng luôn khớp nhau.

### Bảng mã thao tác {#op-code-tables}

| `tensor_unop` op | | op | | op |
|---|---|---|---|---|
| 0 neg | | 5 sin | | 10 relu |
| 1 abs | | 6 cos | | 11 gelu |
| 2 sqrt | | 7 tan | | 12 silu |
| 3 exp | | 8 tanh | | 13 floor |
| 4 log | | 9 sigmoid | | 14 ceil |

`tensor_binop`: 0 add · 1 sub · 2 mul · 3 div · 4 pow · 5 mod ·
6 min · 7 max.
`tensor_cmp`: 0 eq · 1 ne · 2 lt · 3 le · 4 gt · 5 ge (tensor Bool).
`tensor_reduce`: 0 sum · 1 **prod** · 2 max · 3 min · 4 **mean** ·
5 var (axis &lt; 0 rút gọn toàn bộ).
`tensor_cumulative`: 0 sum · 1 prod · 2 max · 3 min.

Các giá trị byte được định nghĩa bởi `TensorUnaryOp`, `TensorBinaryOp`,
`TensorReduceOp` và `CompareOp` trong các định nghĩa lệnh VBC.

### Bề mặt API theo nhóm {#surface-by-group}

```verum
// Tạo mới                         // Bộ sinh (Factories)
tensor_new(shape, dtype)           tensor_arange(start, end, step)
tensor_fill(shape, value, dtype)   tensor_linspace(start, end, steps)
tensor_from_slice(data, shape, d)  tensor_eye(n)
tensor_from_array(data)            tensor_rand(shape) / tensor_randn(shape)
tensor_clone(t)                    tensor_randint(low, high, shape)

// Hình dạng                       // Đánh chỉ mục
tensor_reshape(t, shape)           tensor_slice(t, ranges)
tensor_transpose(t)                tensor_index(t, indices)
tensor_permute(t, perm)            tensor_index_select(t, dim, idx)
tensor_squeeze(t)                  tensor_gather(t, dim, indices)
tensor_unsqueeze(t, dim)           tensor_concat(tensors, dim)  // List các handle
tensor_repeat(t, times)            tensor_stack(tensors, dim)   // List các handle
tensor_contiguous(t)               tensor_split(t, chunks, dim) // → List
tensor_broadcast(t, shape)

// Theo từng phần tử               // Đại số tuyến tính
tensor_binop(a, b, op)             tensor_matmul / tensor_mm / tensor_mv
tensor_unop(t, op)                 tensor_bmm(a, b)   tensor_dot(a, b)
tensor_cmp(a, b, op)               tensor_outer(a, b)
tensor_where(cond, a, b)           tensor_einsum(expr, tensors)
tensor_clamp(t, lo, hi)            tensor_solve(a, b) tensor_tri_solve(a, b)
tensor_cast(t, dtype)              tensor_inverse(t)  tensor_det(t) → Float
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float  tensor_cholesky(t)
tensor_lerp(a, b, w)

// Rút gọn                         // Chuẩn hóa
tensor_reduce(t, op, axis)         tensor_softmax(t, axis)      // theo từng làn
tensor_reduce_all(t, op)           tensor_log_softmax(t, axis)  // LSE ổn định
tensor_argmax(t, axis)  // → TENSOR chỉ mục I64 (axis<0 ⇒ toàn cục phẳng)
tensor_topk(t, k, axis) // → tensor GIÁ TRỊ, sắp xếp giảm dần
tensor_cumulative(t, op, axis)     tensor_layer_norm(t, ns, w, b)
                                   tensor_batch_norm(t, mean, var, w, b)
tensor_norm(t, p, dim)             tensor_rms_norm(t, w)

// Tích chập (đệm hợp lệ valid padding, bước nhảy stride 1)
tensor_conv(input, kernel)     // Toán hạng 1-D tự động bọc thành NCHW
tensor_conv2d(input, kernel)   // Đầu vào NCHW, hạt nhân OIHW

// Nâng cao
tensor_scatter(t, dim, indices, src)   tensor_nonzero(t)
tensor_one_hot(indices, classes)       tensor_fft(t)
tensor_flash_attention(q, k, v)        // softmax(Q·Kᵀ/√dₖ)·V
```

### Hợp đồng đầu ra đơn {#single-output-contracts}

Bề mặt `.vr` trả về MỘT handle duy nhất, vì vậy mỗi phép phân rã trả về
**thừa số chính** được ghi nhận của nó: `tensor_qr → Q`,
`tensor_svd → các giá trị kỳ dị`, `tensor_lu → U`,
`tensor_eig`/`tensor_eigh → các giá trị riêng`, `tensor_topk → các giá trị`,
`tensor_split → handle` (trả về một handle tới danh sách đã tách). Các bộ (tuple) trả về nhiều thừa
số không được phơi bày qua bề mặt handle thô này; hãy dùng các phép phân rã của
`core.math.linalg` khi cần toàn bộ các thừa số.

### Hợp đồng theo tầng thực thi {#tier-contract}

* **Trình thông dịch (Tầng 0)** — đầy đủ bề mặt, nhân CPU;
  tuân thủ: `core-tests/intrinsics/tensor`.
* **AOT (Tầng 1)** — nhóm lõi (`new`/`fill`/`from_slice`/truy cập phần tử/
  `binop`/`unop`/`matmul`/`reduce`/`reshape`/`transpose`/`softmax`/`clone`)
  hạ bậc xuống thân IR gốc; mọi thao tác khác hạ bậc thành một bẫy thời gian
  chạy nêu tên thao tác không được hỗ trợ thay vì thành một hàm ngoại chưa
  định nghĩa, nhờ vậy thao tác không hỗ trợ sẽ báo lỗi tại điểm gọi thay vì
  ở bước liên kết. Phép rút gọn theo trục và softmax theo trục nằm trong số
  các thao tác chưa có hạ bậc Tầng 1.

### Các hạn chế đã biết {#open-defects}

| Hạn chế | Ý nghĩa đối với bạn |
|---|---|
| Phép phát tán (broadcasting) không trả về gì cho một lát hàng với ma trận | Mở rộng toán hạng một cách tường minh trước phép toán. |
| `det` và `trace` trả lời qua sai kênh giá trị | Kết quả của chúng không dùng được; hãy tính từ phép phân rã thừa số thay thế. |
| Phép rút gọn và softmax bỏ qua `axis` khi biên dịch trước (AOT) | Chúng rút gọn trên toàn bộ phần tử. Dưới trình thông dịch, `axis` được tuân thủ. |
| Tensor thiếu thu hồi tự động và định dạng `Display` | Tensor gốc lưu siêu dữ liệu tiêu đề nội bộ `dtype`/hình dạng cho việc cấp phát và `verum_tensor_free`, nhưng tensor không được thu hồi tự động qua các vòng lặp dài và hiển thị dưới dạng handle thô bên trong f-string. |
| Truy cập phần tử bỏ qua bước nhảy (stride) của góc nhìn (view) | Hãy đọc qua tensor gốc thay vì qua một góc nhìn. |

---

## GPU {#gpu}

Các hàm nội tại điều phối cấp thấp (`core/intrinsics/gpu.vr`) được sử dụng bởi `math.gpu` và `@kernel`. Mọi hàm ở tầng thô này đều không tổng quát và trao đổi các handle/mã trạng thái `Int` mờ đục:

```verum
// Quản lý thiết bị
gpu_get_device() -> Int
gpu_set_device(device: Int) -> Int
gpu_device_reset() -> Int
gpu_mem_info(device: Int) -> Int
gpu_can_peer(dev_a: Int, dev_b: Int) -> Int
gpu_enable_peer(dev_a: Int, dev_b: Int) -> Int
gpu_disable_peer(dev_a: Int, dev_b: Int) -> Int

// Cấp phát
gpu_malloc(size: Int, memory_space: Int) -> Int
gpu_malloc_managed(size: Int, flags: Int) -> Int
gpu_free(ptr: Int) -> Int
gpu_pin_memory(ptr: Int, size: Int) -> Int / gpu_unpin_memory(ptr: Int) -> Int
gpu_prefetch(ptr: Int, size: Int, device: Int) -> Int

// Truyền dữ liệu
gpu_memcpy(dst: Int, src: Int, size: Int) -> Int
gpu_memcpy_async(dst: Int, src: Int, size: Int, stream: Int) -> Int
gpu_memcpy_h2d / d2h / d2d
gpu_memset(ptr: Int, value: Int, size: Int) -> Int
gpu_memset_async(ptr: Int, value: Int, size: Int, stream: Int) -> Int

// Luồng (Streams) & sự kiện (Events)
gpu_stream_create() -> Int                   gpu_stream_create_prio(priority: Int) -> Int
gpu_stream_destroy(stream: Int) -> Int       gpu_stream_query(stream: Int) -> Int
gpu_stream_wait_event(stream: Int, event: Int) -> Int
gpu_sync(stream: Int) -> Int / gpu_sync_all() -> Int

gpu_event_create() -> Int                    gpu_event_create_f(flags: Int) -> Int
gpu_event_destroy(event: Int) -> Int         gpu_event_record(event: Int, stream: Int) -> Int
gpu_event_sync(event: Int) -> Int            gpu_event_query(event: Int) -> Int
gpu_event_elapsed(start: Int, stop: Int) -> Int

// Khởi chạy nhân (Kernel launch, 6 đối số: kernel_id, grid, block, shared_mem, stream, args)
gpu_launch(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int
gpu_launch_coop(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int

// API Đồ thị (ghi nhận + phát lại)
gpu_graph_create() -> Int / gpu_graph_destroy(graph: Int) -> Int
gpu_graph_begin(stream: Int) -> Int / gpu_graph_end(stream: Int) -> Int
gpu_graph_inst(graph: Int) -> Int
gpu_graph_launch(exec: Int, stream: Int) -> Int

// Liệt kê thiết bị
gpu_enumerate_cuda() -> Int
gpu_enumerate_metal() -> Int
gpu_enumerate_rocm() -> Int / gpu_enumerate_vulkan() -> Int

// Đo hiệu năng (Profiling)
gpu_marker_push(name: Int) -> Int
gpu_marker_pop() -> Int
```

---

## Thời gian chạy (Runtime) {#runtime}

Các hàm nội tại tầng thời gian chạy dưới `core/intrinsics/runtime/` làm nền cho các tính năng thời gian chạy đang hoạt động. Xem [`runtime`](/vi/docs/stdlib/runtime)
để biết các biến thể đã cấu hình.

### Bất đồng bộ (`runtime/async_ops.vr`) {#async-runtime-asyncops-vr}

Mô-đun này khai báo ABI thời gian chạy thô. Các handle mờ đục của nó không
triển khai `Future`, và bản thân một khai báo không khẳng định hỗ trợ từ
phần phụ trợ.

Hàm thăm dò một lần có kiểu là
`core.async.intrinsics.future_poll_sync<F: Future>(future: &mut F, cx: &mut Context) -> Maybe<F.Output>`.
Hàm này gọi phần triển khai `Future.poll` đã chọn một lần với `&mut Context`
của người gọi, trả về `Some(value)` cho `Poll.Ready(value)` và `None` cho
`Poll.Pending`. Một future đang chờ có thể nhân bản bộ đánh thức (waker) được
cung cấp để thông báo về sau, và một giá trị sẵn sàng bảo toàn mọi thời gian
sống tham chiếu do future hoặc ngữ cảnh cung cấp. Hàm này không điều khiển bộ
thực thi (executor).

Các thao tác thô `@intrinsic("future_poll_sync")` và
`@intrinsic("exec_with_recovery")` chưa có triển khai. Các lời gọi đến những
khai báo này bị VM từ chối; quá trình hạ bậc AOT từ chối các khai báo không
hỗ trợ có thể đi tới được. Không thể suy ra kết quả đang chờ hay khôi phục
thành công từ các thao tác thô này. Hãy dùng giao diện `Future` có kiểu cho
việc thăm dò; các API khôi phục cần phần triển khai và xác thực riêng.

Các khai báo thô khác được tái xuất từ `core.intrinsics` gồm `spawn_with_env`,
`executor_spawn`, `executor_block_on`, `default_executor`, `default_io_driver`,
`global_allocator`, `middleware_chain_empty`, `single_thread_block_on`,
`async_sleep_ms`, `async_sleep_ns`, `spawn_supervised`,
`supervisor_log_escalation` và `supervisor_set_parent`, cùng với
`RecoveryError` (được tái xuất từ `RawRecoveryError`) và các kiểu bọc handle
mờ đục `RawJoinHandleOpaque`, `RawExecutorHandle`, `RawFutureHandle`,
`RawSupervisorHandleOpaque`, `RawChildSpecOpaque`, `RawExecutionEnvOpaque`,
`RawRecoveryContextOpaque`, `RawCircuitBreakerOpaque`, `RawIODriverHandle`,
`RawMiddlewareChainOpaque` và `RawSingleThreadExecutorOpaque`. Xem
[bất đồng bộ](/vi/docs/stdlib/async) và [thời gian chạy](/vi/docs/stdlib/runtime)
để biết các API có kiểu và các hạn chế của chúng.

### TLS (`runtime/tls.vr`) {#tls-runtime-tls-vr}

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() -> *const Byte    tls_frame_pop()

unsafe fn tls_read_ptr<T>(offset: Int) -> *const T    unsafe fn tls_write_ptr<T>(offset: Int, ptr: *const T)
unsafe fn tls_read_i32(offset: Int) -> Int32          unsafe fn tls_write_i32(offset: Int, v: Int32)
unsafe fn tls_read_usize(offset: Int) -> USize        unsafe fn tls_write_usize(offset: Int, v: USize)
```

### Lời gọi hệ thống (`runtime/syscall.vr`) {#syscalls-runtime-syscall-vr}

```verum
syscall0(num) -> Int
syscall1(num, a0) -> Int
syscall2(num, a0, a1) -> Int
syscall3(num, a0, a1, a2) -> Int
syscall4(num, a0..a3) -> Int
syscall5(num, a0..a4) -> Int
syscall6(num, a0..a5) -> Int
```

### Thời gian (`runtime/time.vr`) {#time-runtime-time-vr}

```verum
monotonic_nanos() -> UInt64
realtime_secs() -> Int64       realtime_nanos() -> UInt64
num_cpus() -> Int
sleep_ms(ms) / sleep_ns(ns)
```

`num_cpus()` truy vấn máy chủ thực thi tại thời gian chạy. Quá trình hạ bậc
AOT cung cấp triển khai cho Linux và macOS; các đích không được hỗ trợ sẽ bị
từ chối. Lỗi truy vấn hệ điều hành được báo cáo dưới dạng lỗi thay vì bịa ra
một số lượng bộ xử lý giả.

### Bộ nhớ thô (`runtime/mem_raw.vr`) {#raw-memory-runtime-memraw-vr}

Các thao tác bộ nhớ theo địa chỉ thô (con trỏ `Int`) — lớp chi tiết mức byte
nằm dưới các con trỏ có kiểu của `core/intrinsics/memory.vr`. Địa chỉ là các số
nguyên thuần túy (lấy từ `cbgr_allocate` hoặc FFI); mọi độ dời đều tính theo byte.

```verum
memcpy_addr(dst: Int, src: Int, n: Int) -> Int      // không chồng lấn (@intrinsic("memcpy"))
memmove_addr(dst: Int, src: Int, n: Int) -> Int     // an toàn khi chồng lấn (@intrinsic("memmove"))
memset_addr(dst: Int, value: Int, n: Int) -> Int    // điền value % 256 (@intrinsic("memset"))
memzero(dst: Int, n: Int) -> Int                    // lớp bọc trên memset_addr(dst, 0, n)
memcmp_addr(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0 (@intrinsic("memcmp"))

strlen(s: Int) -> Int                               // tới ký tự NUL đầu tiên
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

Hậu tố `_addr` trên `memcpy_addr`, `memmove_addr`, `memset_addr` và
`memcmp_addr` phân biệt các hàm nhận địa chỉ `Int` này với các khai báo
`memcpy`, `memmove`, `memset` và `memcmp` nhận con trỏ có kiểu trong
`core.intrinsics.memory`.

### Lời gọi hệ thống OS (`runtime/os.vr`) {#os-syscalls-runtime-os-vr}

Các hàm nội tại ranh giới nhân tập trung làm nền cho `core.sys`, `core.io`,
`core.net` và `core.base.panic`. Các khai báo giữ nguyên quy ước đặt tên
`__*_raw`; Tầng 0 điều phối qua các trình xử lý thời gian chạy VBC trong khi
Tầng 1 phát ra LLVM IR theo bộ ba đích (`syscall`/`svc #0` trên Linux,
`libSystem` trên macOS, `kernel32`/`ntdll` trên Windows).

| Nhóm | Các hàm |
|---|---|
| **File I/O** | `__file_open_raw(path, flags, mode)`, `__file_close_raw(fd)`, `__file_read_raw(fd, buf, len)`, `__file_write_raw(fd, buf, len)`, `__file_seek_raw(fd, offset, whence)`, `__file_size_raw(fd)`, `__file_delete_raw(path)`, `__mkdir_raw(path, mode)`, `__file_read_to_string_raw(path)`, `__file_write_string_raw(path, content)`, `__file_write_text_raw(fd, content)` |
| **TCP / UDP** | `__tcp_connect_raw`, `__tcp_listen_raw`, `__tcp_listen_v2_raw(host, port, backlog, flags)` (`TCP_LISTEN_FLAG_REUSEPORT = 1`), `__tcp_local_port_raw`, `__tcp_accept_raw`, `__tcp_send_raw`, `__tcp_recv_raw`, `__tcp_close_raw`, `__udp_bind_raw`, `__udp_send_raw`, `__udp_recv_raw`, `__udp_close_raw` |
| **I/O hết hạn của bộ phản ứng** | `__io_wait_readable_raw(fd, timeout_ms)`, `__io_wait_writable_raw(fd, timeout_ms)`, `__tcp_accept_timeout_raw`, `__tcp_send_timeout_raw`, `__tcp_recv_timeout_raw`, `__tcp_connect_timeout_raw`, `__udp_recv_timeout_raw` (trạng thái: `>0` có tiến triển, `0` rỗng/không có, `-1` EOF, `-2` hết hạn, `-3` lỗi bộ phản ứng, `-4` lỗi I/O) |
| **Thời gian & cấp phát thô** | `__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`, `__alloc_raw(size, align)`, `__alloc_zeroed_raw(size, align)`, `__dealloc_raw(ptr, size, align)` |
| **Tiến trình & môi trường** | `__process_spawn_raw(program, args, capture_stdout, capture_stderr)`, `__process_wait_raw(pid)`, `__fd_read_all_raw(fd)`, `__fd_close_raw(fd)`, `__ptr_read_i64(ptr, index)`, `__ptr_free(ptr)`, `__args_count_raw()`, `__arg_bytes_raw(index) -> &[Byte]`, `__environment_bytes_raw() -> List<Byte>` |
| **Ngữ cảnh, defer & đồng bộ** | `__ctx_get_raw`, `__ctx_provide_raw`, `__ctx_end_raw`, `__defer_push_raw`, `__defer_pop_raw`, `__defer_run_to_raw`, `__defer_depth_raw`, `__mutex_{new,lock,unlock,trylock}_raw`, `__cond_{new,wait,timedwait,signal,broadcast}_raw`, `__gen_close_raw` |
| **Stderr & thoát** | `write_stderr(s: &Text)` (`@intrinsic("verum.io.write_stderr")`), `exit_process(code: Int) -> !` (`@intrinsic("verum.process.exit")`) |

### Động cơ I/O và socket (`runtime/io.vr`) {#i-o-engine-and-sockets-runtime-io-vr}

Các hàm nội tại bộ ghép kênh sẵn sàng cấp thấp và tùy chọn socket làm nền cho
`core.io.engine` (`epoll` trên Linux, `kqueue` trên macOS, IOCP + WinSock trên
Windows):

```verum
// Bộ ghép kênh sẵn sàng
__io_engine_new_raw(capacity: Int) -> Int
__io_engine_destroy_raw(engine: Int) -> Int
__io_submit_raw(engine: Int, fd: Int, events: Int) -> Int
__io_poll_raw(engine: Int, max: Int, timeout_ns: Int) -> Int
__io_remove_raw(engine: Int, fd: Int) -> Int
__io_modify_raw(engine: Int, fd: Int, events: Int) -> Int
__io_is_ready_raw(engine: Int, fd: Int, events: Int) -> Int
__io_take_ready_raw(engine: Int, fd: Int, events: Int) -> Int

// Tùy chọn socket
__socket_set_nonblocking_raw(fd: Int) -> Int
__socket_set_blocking_raw(fd: Int) -> Int
__socket_set_reuseaddr_raw(fd: Int) -> Int
__socket_set_nodelay_raw(fd: Int) -> Int
__socket_set_keepalive_raw(fd: Int) -> Int
__socket_get_error_raw(fd: Int) -> Int

// Socket I/O bất đồng bộ qua động cơ
__async_accept_raw(engine: Int, listen_fd: Int, timeout_ns: Int) -> Int
__async_read_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
__async_write_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
```

### Kịch bản nhúng (`runtime/scripting.vr`) {#embedded-scripting-runtime-scripting-vr}

Các ràng buộc trình thông dịch VBC từ máy chủ sang kịch bản bên dưới API tiện
dụng [`core.script`](/vi/docs/stdlib/script). Mã ứng dụng nên ưu tiên
`core.script`; chỉ sử dụng các hàm nội tại này khi xây dựng ràng buộc máy chủ
tùy chỉnh. Việc biên dịch mã nguồn đòi hỏi phải có hook trình biên dịch được cài
đặt (khả dụng trong CLI và REPL); các tệp nhị phân AOT đã cắt bỏ không có hook
trình biên dịch sẽ báo mã lỗi `4` (`compiler-unavailable`).

| Nhóm | Kiểu / Hàm |
|---|---|
| **Handle mờ đục** | `RawScriptEngine` (`(Int)`), `RawScriptOutcome` (`(*const Byte)`), `RawScriptSession` (`(*const Byte)`), `RawScriptWorld` (`(*const Byte)`) |
| **Động cơ & sandbox** | `script_engine_new()`, `script_engine_new_sandboxed(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64)`, `script_engine_free(engine)` |
| **Đánh giá & phiên liên kết** | `script_engine_eval(engine, source)`, `script_engine_call(engine, source, fn_name)`, `script_engine_call_args<T>(engine, source, fn_name, args)`, `script_engine_link2(engine, a, b)`, `script_engine_link(engine, sources)`, `script_session_call(session, fn_name)`, `script_session_free(session)`, `script_engine_stdout`, `script_engine_last_error`, `script_engine_last_error_kind` (`0` không có, `1` biên dịch, `2` thời gian chạy, `3` không tìm thấy điểm vào, `4` không có trình biên dịch, `5` nội bộ) |
| **Kiểm tra kết quả** | `script_outcome_is_ok`, `script_outcome_kind` (`0` Nil, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` mờ đục), `script_outcome_as_{int,float,bool,text}`, `script_outcome_error`, `script_outcome_stdout`, `script_outcome_free` |
| **Chuyển đổi tập hợp** | `script_outcome_list_{len,elem_kind,elem_int,elem_float,elem_bool,elem_text,elem_sub}`, `script_outcome_map_{len,key_kind,value_kind,key_*,value_*,key_sub,value_sub}` |
| **Biến toàn cục & gọi lại** | Phía máy chủ: `script_engine_set_global_{int,text,bool,float,value}`, `script_engine_register(engine, name, f: fn(Int) -> Int)`. Phía kịch bản: `script_global_{kind,int,text,bool,float,list,map}`, `script_host_call_int(name, arg)` |
| **Thế giới dùng chung** | `script_world_new()`, `script_world_eval(world, source)`, `script_world_free(world)`, `script_set_{int,text,bool,float,list,map}` |

### Đồng bộ hóa (`runtime/sync.vr`) {#sync-runtime-sync-vr}

```verum
futex_wait(addr: *const UInt32, expected: UInt32, timeout_ns: UInt64) -> Int32
futex_wake(addr: *const UInt32, count: UInt32) -> Int32
futex_wake_one(addr: *const UInt32) -> Int32 / futex_wake_all(addr: *const UInt32) -> Int32

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)

// Các nguyên thủy WaitGroup thô:
// __waitgroup_new_raw, __waitgroup_add_raw, __waitgroup_done_raw,
// __waitgroup_wait_raw, __waitgroup_try_wait_raw, __waitgroup_destroy_raw
```

### CBGR (`runtime/cbgr.vr`) {#cbgr-runtime-cbgr-vr}

```verum
// Xác thực — không bẫy lỗi (trả về phán quyết; các bẫy kiểu ChkRef là
// kiểm tra tại điểm giải tham chiếu, không phải API này)
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
unsafe fn cbgr_get_generation(ptr: *const Byte) -> UInt32

// Cầu nối cấp phát công khai — API con trỏ người dùng trên mô hình
// AllocationHeader 32-byte (size@0, align@4, generation@8, epoch@12,
// flags@20). Cả hai tầng dùng chung bố cục: AOT qua runtime verum_cbgr_*,
// trình thông dịch qua phần triển khai giống hệt từng bit.
// Căn chỉnh được tuân thủ tới 32 (lũy thừa của 2); 0 = thất bại.
unsafe fn cbgr_allocate(size: Int, align: Int) -> Int
unsafe fn cbgr_deallocate(user_ptr: Int)            // không làm gì với 0
unsafe fn cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // bảo toàn min(old,new)

// Các nguyên thủy kiểm tra & vòng đời thời gian chạy bổ sung:
// cbgr_validate_ref, cbgr_invalidate, cbgr_epoch_begin, cbgr_new_generation,
// cbgr_revoke, cbgr_register_root, cbgr_check, cbgr_check_fat,
// cbgr_check_write, cbgr_ref_count, cbgr_ref_release
```

### Văn bản (`runtime/text.vr`) {#text-runtime-text-vr}

```verum
mount core.intrinsics.runtime.text.{text_copy, text_byte_len};

fn snapshot(source: &Text) -> (Text, Int) {
    (text_copy(source), text_byte_len(source))
}
```

Bản sao sở hữu các byte UTF-8 riêng và bảo toàn các ký tự NUL nhúng bên trong.
Độ dài đếm theo số byte. Cả hai thao tác đều chấp nhận văn bản được mượn, bao
gồm các giá trị được tạo tại thời gian chạy.

| Thao tác | Kết quả |
| --- | --- |
| `text_capacity(&Text)` | Dung lượng lưu trữ khả dụng tính bằng byte |
| `text_as_bytes(&Text)`, `text_adopt_owned`, `text_release_storage` | Góc nhìn byte thô và các hàm trợ giúp vòng đời vùng lưu trữ có quyền sở hữu |
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` và `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | `Text` có quyền sở hữu |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | `Char` và `(Char, Int)` cho một lát cắt byte |
| `char_encode_utf8(ch, buf)` | Số byte UTF-8 đã ghi vào lát cắt byte khả biến |
| `char_is_alphabetic`, `char_is_numeric`, `char_is_alphanumeric`, `char_is_whitespace`, `char_is_control`, `char_is_uppercase`, `char_is_lowercase` | Vị từ phân loại ký tự Unicode (`Char -> Bool`) |
| `char_to_uppercase`, `char_to_lowercase`, `char_escape_debug`, `char_general_category` | Ánh xạ chữ hoa/thường, thoát chuỗi gỡ lỗi và tra cứu phân loại tổng quát Unicode |
| `panic(&Text)`, `debug_assert(Bool, &Text)` | Các hook panic thời gian chạy và kiểm chứng gỡ lỗi nhận thông điệp văn bản |


### Tầng thực thi (`runtime/tier.vr`) {#execution-tier-runtime-tier-vr}

```verum
is_interpreted() -> Bool        // true trong trình thông dịch VBC (Tầng 0); false trong AOT
get_tier() -> UInt8             // 0 = trình thông dịch VBC, 3 = LLVM AOT
tier_promote(func_id: UInt32)   // gợi ý nâng tầng thực thi
```

`get_tier()` báo cáo tầng thực thi VBC/AOT (`0` cho trình thông dịch VBC,
`3` cho LLVM AOT); Verum biên dịch sang trình thông dịch VBC hoặc AOT gốc mà
không có JIT. Các tầng an toàn tham chiếu CBGR (`ExecutionTier`) là một kiểu
riêng được định nghĩa trong `core.runtime.env`.

---

## Cấp thấp (Ring 1, `@llvm_only`) {#low-level}

`core.intrinsics.lowlevel` nằm ở **Ring 1 (`platform`)** thay vì Ring 0 vì việc
phát hiện phần cứng tương tác với `core.sys` (ví dụ, `lowlevel.aarch64` kiểm tra
`core.sys.linux.auxv`). Các hàm nội tại đặc thù kiến trúc trong `x86_64`,
`aarch64` và `kernel` mang chú thích `@llvm_only` và không khả dụng trong trình
thông dịch VBC; các nguyên thủy thanh ghi volatile trong `lowlevel.mmio` được
hỗ trợ trên cả hai tầng.

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| Mục | Chữ ký / Kiểu | Mô tả |
|---|---|---|
| `detect_capabilities` | `fn detect_capabilities() -> CpuCapabilities` | Ảnh chụp nhanh năng lực CPU đích khả chuyển. |
| `MAX_SIMD_WIDTH` | `const MAX_SIMD_WIDTH: Int` | Độ rộng thanh ghi SIMD tối đa của đích tính bằng bit. |
| `PREFERRED_SIMD_WIDTH` | `const PREFERRED_SIMD_WIDTH: Int` | Độ rộng thanh ghi SIMD ưu tiên của đích tính bằng bit. |

### `lowlevel/mmio.vr` {#lowlevel-mmio-vr}

Các thao tác truy cập thanh ghi I/O ánh xạ bộ nhớ (MMIO) volatile và hàng rào
bộ nhớ, được dùng chung giữa các trình điều khiển kim loại trần (`core.sys.mmio`)
và đồng bộ hóa cấp thấp. Cả trình thông dịch và AOT gốc đều phát ra các truy cập
volatile đúng độ rộng của thanh ghi (con trỏ phải trỏ tới vùng lưu trữ sống,
được căn chỉnh tự nhiên).

```verum
// Nạp và lưu thanh ghi volatile
@intrinsic("volatile_load")
public fn volatile_load<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store")
public fn volatile_store<T: Copy>(ptr: *volatile mut T, value: T);

@intrinsic("volatile_load_acquire")
public fn volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store_release")
public fn volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T);

// Hàng rào bộ nhớ (BarrierKind được tái xuất bởi core.sys.mmio)
public type BarrierKind is
    | Compiler    // Chỉ ngăn trình biên dịch sắp xếp lại lệnh
    | Acquire     // Hàng rào nạp (load barrier)
    | Release     // Hàng rào lưu (store barrier)
    | AcqRel      // Acquire + release
    | SeqCst;     // Tính nhất quán tuần tự đầy đủ

public fn barrier(kind: BarrierKind);

@intrinsic("dsb")
public fn dsb();   // Hàng rào đồng bộ hóa dữ liệu

@intrinsic("isb")
public fn isb();   // Hàng rào đồng bộ hóa lệnh
```

Trên các đích có hệ điều hành (trình thông dịch và AOT), `barrier(kind)` hiện là
một lớp bọc không làm gì trong khi `volatile_load_acquire` / `volatile_store_release`
và các hàm nội tại nguyên tử mang ngữ nghĩa thứ tự tường minh; các bản dựng
nhân hệ điều hành và nhúng ghép cặp `volatile_*` với `dsb()` và `isb()`.


### `lowlevel/x86_64.vr` (chỉ x86_64) {#lowlevel-x8664-vr-x8664-only}

```verum
public type X86CpuFeatures is {
    has_sse3: Bool,    has_ssse3: Bool,   has_sse41: Bool,   has_sse42: Bool,
    has_avx: Bool,     has_avx2: Bool,    has_avx512f: Bool, has_avx512dq: Bool,
    has_avx512bw: Bool, has_avx512vl: Bool, has_fma: Bool,   has_bmi1: Bool,
    has_bmi2: Bool,    has_popcnt: Bool,  has_lzcnt: Bool,   has_aes: Bool,
    has_pclmulqdq: Bool, has_sha: Bool,   has_cx16: Bool,
};
public type CpuFeatures is X86CpuFeatures;
cpu_features() -> X86CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<MASK: meta UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask, scale: UInt8)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(src: Vec16f, mask, a, b)
fmadd_ps_512_mask(a, b, c, mask, rounding: UInt32)
compress_ps_512(a, mask) / expand_ps_512(src: Vec16f, mask, a)
conflict_d_512(a)

// Thao tác bit
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// Mật mã học
aesenc / aesenclast / aesdec
pclmulqdq<IMM: meta UInt8>(a, b)
sha256msg1 / sha256rnds2

// Đặc quyền & điều khiển nhân
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr2 / read_cr3 / write_cr3 / read_cr4 / write_cr4 / read_cr8 / write_cr8 / invlpg
lidt / sidt / lgdt / sgdt / ltr / x86_str / lldt / sldt
cli / sti / hlt / iretq / swapgs / syscall_fast / sysretq
wbinvd / clflush / clflushopt / clwb

// Định thời / tuần tự hóa
rdtsc / rdtscp / mfence / lfence / sfence / pause

// Cổng I/O
inb(port) / outb(port, val) / inw / outw / inl / outl
```

### `lowlevel/aarch64.vr` (chỉ aarch64) {#lowlevel-aarch64-vr-aarch64-only}

```verum
// Mọi trường năng lực đều mang tiền tố `has_`, kể cả các trường từng được
// viết tắt trước đây; `sve_width` là trường UInt32 duy nhất.
type Aarch64CpuFeatures is {
    has_neon: Bool,
    has_sve: Bool, has_sve2: Bool, sve_width: UInt32,
    has_dotprod: Bool, has_fp16: Bool, has_bf16: Bool, has_i8mm: Bool,
    has_sha256: Bool, has_sha512: Bool, has_aes: Bool, has_crc32: Bool,
    has_lse: Bool, has_rdm: Bool,
};
type CpuFeatures is Aarch64CpuFeatures;      // bí danh khả chuyển
cpu_features() -> Aarch64CpuFeatures

// Số thực NEON
vfmaq_f32(a, b, c) / vfmsq_f32(a, b, c)
vsqrtq_f32(v)  vrecpeq_f32(v)  vrsqrteq_f32(v)   vrecpsq_f32(a, b)
vpaddq_f32(a, b)   vmaxvq_f32(v) / vminvq_f32(v) / vaddvq_f32(v)

// Số nguyên NEON
vpaddq_s16 / vmlal_s16 / vabdq_s8 / vqtbl1q_u8 / vrev32q_u8 / vrev64q_u8

// Tích vô hướng (Dot-product, cộng dồn: acc + dot(a, b))
vdotq_s32(acc, a, b) / vdotq_u32(acc, a, b)

// Mật mã học
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// Nguyên tử LSE
ldadd_i64 / swp_i64 / cas_i64

// Thanh ghi hệ thống & ngoại lệ
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0
read_tpidr_el0 / write_tpidr_el0
read/write_{ttbr0,ttbr1,sctlr,tcr,mair,vbar}_el1 / read_{esr,far}_el1
eret / hvc / smc

// Hàng rào bộ nhớ
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// Bộ nhớ đệm (Cache) & TLB
dc_cvac / dc_civac / dc_ivac / dc_cvau / ic_ivau / ic_iallu
tlbi_vmalle1 / tlbi_vaae1 / tlbi_vmalle1is

// Gợi ý
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// Điểm vào khởi động
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// Phần mở đầu / kết thúc ngắt & điều khiển ngắt
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
disable_interrupts() / restore_interrupts(flags) / enable_interrupts()
interrupts_enabled() -> Bool / save_and_disable_interrupts() -> UInt64
```

---

## Tham chiếu chéo {#cross-references}

- **[simd](/vi/docs/stdlib/simd)** — các lớp bọc bậc cao trên nền hàm nội tại SIMD.
- **[math](/vi/docs/stdlib/math)** — các lớp libm, tensor, GPU được xây dựng trên các hàm nội tại này.
- **[mem](/vi/docs/stdlib/mem)** — CBGR (tham chiếu thế hệ dựa trên quyền năng) sử dụng các hàm nội tại nguyên tử + bộ nhớ.
- **[sys](/vi/docs/stdlib/sys)** — các hàm nội tại lời gọi hệ thống điều khiển các thao tác nền tảng.
- **[Ngôn ngữ → thuộc tính](/vi/docs/language/attributes)** — `@llvm_only`, `@intrinsic`, `@target_feature`.
