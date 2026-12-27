---
sidebar_position: 20
title: "Các hợp đồng Intrinsic, Sao chép giá trị & ABI"
description: "Các bất biến của trình biên dịch và runtime chi phối điều phối intrinsic VBC, tham chiếu trả về, sao chép giá trị, bộ đệm byte FFI, hạ bậc liên đích và duyệt ngăn xếp hữu hạn."
locale: "vi"
canonicalId: "architecture/intrinsic-and-abi-contracts"
canonicalSha256: "44e952af6d32c4d2"
slug: "/vi/docs/architecture/intrinsic-and-abi-contracts"
---

# Các hợp đồng Intrinsic, Sao chép giá trị & ABI {#intrinsic-value-copy-abi-contracts}

Verum thực thi mọi chương trình thông qua một biểu diễn trung gian duy nhất — [mã byte VBC](/vi/docs/architecture/vbc-bytecode) — được sử dụng bởi cả trình thông dịch Tầng 0 và backend AOT LLVM Tầng 1. Vì cả hai tầng phải quan sát cùng một ngữ nghĩa giống hệt nhau mà không có lớp đệm (shim) runtime ẩn, ranh giới giữa khai báo ngôn ngữ, mã thao tác VBC, bố cục bộ nhớ và ABI ngoại lai được chi phối bởi sáu hợp đồng kiến trúc nghiêm ngặt:

1. **Điều phối Intrinsic ưu tiên VBC** — một sổ đăng ký duy nhất nắm giữ danh tính nguyên thủy; không tồn tại lớp trung gian C/C++ do dự án tự viết ở bất kỳ tầng nào.
2. **Duyệt hữu hạn & Luật Không tăng kích thước ngăn xếp** — các lượt của trình biên dịch và runtime sử dụng hàng đợi công việc hữu hạn tường minh trên ngăn xếp luồng hệ điều hành thông thường.
3. **Hợp đồng Tham chiếu trả về (`&T`)** — nguồn phát sinh mã máy được chọn thực tế và biên nhận tại điểm gọi nắm quyền quyết định việc một thanh ghi mang địa chỉ hay giá trị đã nạp sẵn.
4. **Hợp đồng Sao chép giá trị** — `CloneTyped` sao chép vùng lưu trữ thuộc quyền sở hữu theo các khai báo đã phân giải trên bảy ranh giới sao chép cú pháp.
5. **Hợp đồng Bộ đệm byte FFI** — bộ đệm `[Byte; N]` đóng gói, lát cắt `FatRef<T>` có bước nhảy bảo lưu và bố cục `sockaddr` nhận biết đích đi qua ABI C một cách sạch sẽ.
6. **Bất biến hạ bậc liên đích** — mọi quyết định sinh mã theo từng nền tảng đều đọc target triple của mô-đun LLVM, không bao giờ đọc hệ điều hành hay kiến trúc của máy chủ biên dịch.

```mermaid
flowchart LR
    Src["Mã nguồn Verum (.vr)"] --> VBC["Mã byte VBC + TypeRef"]
    Reg["Sổ đăng ký Intrinsic<br/>(verum_vbc::intrinsics)"] -. "danh tính & số đối số" .-> VBC
    VBC --> T0["Tầng 0: Trình thông dịch VBC<br/>xử lý mã thao tác trực tiếp"]
    VBC --> T1["Tầng 1: Hạ bậc LLVM AOT<br/>target_triple.rs + biên nhận mã máy"]
    T0 --> OS["OS ABI được tài liệu hóa<br/>(syscalls / libSystem / Win32)"]
    T1 --> OS
```

---

## Bắt đầu nhanh {#quick-start}

Kiểm chứng các thao tác đọc trường mượn và sao chép giá trị tường minh qua ranh giới bản ghi trong một đoạn mã chạy được:

```verum
/// Value-copy and returned-reference discipline: reading through `&Record` never aliases a stale slot.
type PacketHeader is { version: Int, length: Int };

fn header_version(h: &PacketHeader) -> Int {
    h.version
}

fn main() {
    let hdr = PacketHeader { version: 2, length: 128 };
    let copy_hdr = PacketHeader { version: hdr.version, length: hdr.length };
    assert_eq(header_version(&hdr), 2);
    assert_eq(copy_hdr.length, 128);
    print(f"abi-contracts header v{header_version(&hdr)} len={copy_hdr.length}");
}
```

## 1. Hợp đồng Điều phối Intrinsic ưu tiên VBC {#vbc-intrinsic-dispatch}

### Mô hình tư duy {#mental-model}

Các nguyên thủy của ngôn ngữ và thư viện chuẩn là **các intrinsic VBC**. Sổ đăng ký intrinsic (`crates/verum_vbc/src/intrinsics/`) nắm giữ danh tính chuẩn và số lượng đối số (arity) của mỗi thao tác. Trình thông dịch Tầng 0 thực thi trực tiếp lệnh VBC; backend Tầng 1 hạ bậc chính lệnh VBC đó xuống lệnh máy đích hoặc LLVM IR.

:::caution{title="Không lớp trung gian C/C++ tự viết"}
Không tầng thực thi nào được phép cài đặt một nguyên thủy Verum bằng cách gọi mã C hoặc C++ do dự án tự viết, biên dịch một shim C thành bitcode hoặc thư viện lưu trữ tĩnh, hay thay thế bằng một lối tắt Rust phía máy chủ không tường minh. Các liên kết của trình biên dịch máy chủ tới LLVM, LLD và TableGen, cùng với các OS ABI được tài liệu hóa tại ranh giới nền tảng (xem [Kiến trúc không phụ thuộc libc](/vi/docs/architecture/no-libc-architecture)), tách biệt với việc hạ bậc thao tác Verum.
:::

Thư viện chuẩn khai báo các intrinsic theo hai dạng hợp lệ:

```verum
// Dạng 1: Hàm bọc có phần thân dùng dạng gọi @intrinsic(...)
// (core/intrinsics/bitwise.vr)
public fn rotl<T>(x: T, n: UInt32) -> T {
    @intrinsic("rotate_left", x, n)
}

// Dạng 2: Khai báo không phần thân mang tên intrinsic chuẩn LLVM
// (core/math/bits.vr)
@inline(always)
@intrinsic("llvm.ctlz.i64")
public fn clz(x: UInt64) -> UInt32;
```

### Phần thân `@intrinsic` so với thẩm quyền bảng {#body-intrinsic-vs-table-authority}

Mọi hàm công khai của thư viện chuẩn có phần thân là một lời gọi `@intrinsic("...", args)` duy nhất **không được phép** đồng thời được đăng ký trước trong `register_stdlib_intrinsics` (`crates/verum_vbc/src/codegen/mod.rs`).

- Lời gọi `@intrinsic(...)` trong phần thân mã nguồn là thẩm quyền điều phối duy nhất.
- Bảng đăng ký trước được dành riêng độc quyền cho các bí danh phương thức không có phần thân (chẳng hạn các phương thức runtime của `Duration`, `Instant`, `Stopwatch`, `PerfCounter` và `DeadlineTimer`) vốn không có phần thân Verum song song.
- Danh tính khả gọi đến từ `intrinsic_name`, trong khi quyền sở hữu mã nguồn khả thi đến từ `has_source_body`. Các lời gọi trực tiếp và các lời gọi thông qua giá trị hàm hạng nhất giữ nguyên danh tính, số đối số và kiểm tra quyền năng giống hệt nhau.
- Các cài đặt mã máy gắn kết nghiêm ngặt thông qua danh tính sổ đăng ký chuẩn và ABI đã kiểm tra — chỉ riêng một tên ký hiệu trùng khớp không cấp quyền gắn kết intrinsic, và các khai báo intrinsic không được hỗ trợ sẽ thất bại tường minh thay vì tự tạo giá trị `Unit` mặc định.

### Yêu cầu bí danh chuẩn LLVM {#llvm-canonical-alias-requirement}

Mọi khai báo không phần thân `@intrinsic("llvm.<name>.<width>")` trong `core/` phải có một bí danh tương ứng trong `crates/verum_vbc/src/intrinsics/mod.rs::lookup_intrinsic`. Nếu thiếu ánh xạ đó, quá trình hạ bậc lời gọi không thể chặn đứng khai báo và rơi xuống một lời gọi rỗng không phần thân trả về `Unit`.

| Thuộc tính chuẩn LLVM | Mục sổ đăng ký chuẩn |
|---|---|
| `llvm.ctlz.i64`, `llvm.ctlz.i32`, `ctlz` | `clz` |
| `llvm.cttz.i64`, `llvm.cttz.i32`, `cttz` | `ctz` |
| `llvm.ctpop.i64`, `llvm.ctpop.i32`, `ctpop` | `popcnt` |
| `llvm.bswap.i64`, `llvm.bswap.i32`, `llvm.bswap.i16` | `bswap` |
| `llvm.bitreverse.i64`, `llvm.bitreverse.i32` | `bitreverse` |
| `llvm.x86.rdtscp` | `rdtscp` |

### Kỷ luật số lượng đối số tại điểm gọi {#call-site-arity-discipline}

Mọi điểm gọi `@intrinsic("...", args)` phải truyền số lượng đối số bằng đúng `param_count` của mục sổ đăng ký. Ví dụ, các phép xoay hai toán hạng (`rotl`, `rotr`) điều phối tới `@intrinsic("rotate_left", x, n)` và `@intrinsic("rotate_right", x, n)`, trong khi các phép dịch phễu ba toán hạng (`fshl`, `fshr`) truyền đủ cả ba toán hạng (`@intrinsic("fshl", a, b, c)`). Nghiêm cấm việc đệm thanh ghi bằng không âm thầm hoặc cắt bớt toán hạng.

### Kiến trúc ô lưu trữ nền `static mut` {#static-mut-backing-cell-architecture}

Một khai báo `static` thông thường sở hữu một ô lưu trữ nền ổn định trong suốt vòng đời chương trình; một `@thread_local static` sở hữu một ô lưu trữ nền ổn định trên mỗi luồng hệ điều hành gốc. Việc lấy địa chỉ thô của một `static` có tên được hạ bậc trực tiếp xuống các mã thao tác địa chỉ ô thay vì tự tạo một mẫu bit tham chiếu mã hóa bằng thanh ghi:

- `MemSubOpcode::StaticMutAddr` (`0x40`) — mã hóa thanh ghi đích và một khe khai báo được định vị lại 16-bit.
- `MemSubOpcode::StaticMutAddrSized` (`0x41`) — bổ sung độ rộng byte nội tuyến cho các cấp phát phẳng rộng hơn.

```verum
static mut AUDIT_FLAGS: UInt8 = 0_u8;

@thread_local
static mut WORKER_EPOCH: UInt64 = 0_u64;

public unsafe fn raw_audit_ptr() -> *mut UInt8 {
    // Hạ bậc thành StaticMutAddr (0x40) trỏ tới ô lưu trữ nền ổn định.
    &mut AUDIT_FLAGS as *mut UInt8
}
```

Cả hai tầng thực thi đều duy trì cùng các bất biến lưu trữ:

- Các lệnh nạp được quản lý, phép gán, tham chiếu mượn (`StaticSlotRef`) và ép kiểu con trỏ thô quan sát chính xác cùng một ô lưu trữ nền đã căn chỉnh ở độ rộng đã khai báo — bảo toàn số nguyên có dấu hẹp, mã hóa byte `Bool` và các mẫu bit `Float32`/`Float64` chuẩn IEEE.
- Khi khởi động chương trình, các hàm khởi tạo `static` chạy theo thứ tự khai báo sau khi khởi tạo runtime; mỗi luồng gốc chạy các bộ khởi tạo `@thread_local` của riêng nó một cách lười biếng ngay lần truy nhập đầu tiên. Một bộ khởi tạo đã hoàn tất giữ nguyên giá trị khi tái nhập, trong khi một bộ khởi tạo thất bại có thể thử lại sau khi cuộn ngược (unwinding).
- Các thực thể trình thông dịch riêng biệt sở hữu các ô `static` độc lập.

### Gắn thẻ tham chiếu CBGR & Điều phối ba tầng {#cbgr-reference-tagging-three-tier-dispatch}

[Mô hình tham chiếu ba tầng](/vi/docs/architecture/cbgr-internals) của Verum hạ bậc các phép mượn dựa trên phân tích thoát (escape analysis) và các bảo đảm chứng minh an toàn:

| Tầng | Cú pháp | Chi phí phụ trội mục tiêu | Thực thi |
|---|---|---|---|
| Tầng 0 | `&T`, `&mut T` | `< 15 ns` | Kiểm tra thế hệ + kỷ nguyên + quyền năng lúc chạy |
| Tầng 1 | `&checked T`, `&checked mut T` | `0 ns` | An toàn thoát được trình biên dịch chứng minh |
| Tầng 2 | `&unsafe T`, `&unsafe mut T` | `0 ns` | Nghĩa vụ chứng minh `unsafe` tường minh |

Ở Tầng 0, trình thông dịch biểu diễn tham chiếu dưới ba hình dạng runtime riêng biệt — cộng thêm các phép chiếu khe heap có thể thu hồi (`RefField`, `RefFieldNamed`, `RefListElement`):

1. **Tham chiếu thanh ghi CBGR có phân biệt (`Value::cbgr_regref`)** — được phát ra cho các phép mượn thanh ghi khung (`&x`). Được đóng gói bên trong `TAG_UNIT` (`0x3`) với bit tải trọng 47 làm dấu hiệu phân biệt, bit 46 làm tính khả biến, các bit 24–45 làm bộ đếm thế hệ 22-bit và các bit 0–23 làm chỉ số thanh ghi tuyệt đối 24-bit (`crates/verum_vbc/src/value.rs`). Vì `TAG_UNIT` có bit 47 được bật hoàn toàn tách rời khỏi cả `TAG_INTEGER` lẫn `Value::unit()` (tải trọng 0), không số nguyên nào của người dùng — bất kể dấu hay độ lớn — có thể va chạm hoặc giả mạo một tham chiếu thanh ghi. Mọi thao tác tra cứu đều xác thực cả giới hạn khung thanh ghi đang hoạt động (`registers.is_live_slot`) lẫn sự bằng nhau của thế hệ (`crates/verum_vbc/src/interpreter/dispatch_table/handlers/cbgr_helpers.rs`).
2. **Con trỏ nội bộ heap / phép chiếu khe** — được phát ra khi mượn một trường bản ghi hoặc phần tử vùng chứa (`&record.field`, `&xs[i]`). Các phép chiếu trường được quản lý cấp các vé heap có thể thu hồi ghi lại chính xác chủ sở hữu, phạm vi trường, thế hệ, kỷ nguyên và các quyền năng; việc giải phóng chủ sở hữu ngay lập tức thu hồi mọi vé đang tồn tại.
3. **`ThinRef<T>`** — cấu trúc heap/CBGR 16 byte (`ptr`, `generation`, `epoch_and_caps`).

Mọi điểm giải bọc của trình thông dịch (`resolve_arg_value`, điều phối phương thức, lập chỉ mục) phải xử lý đối xứng tất cả các hình dạng tham chiếu để một vô hướng được mượn, một trường được mượn và một phần tử lát cắt được mượn hành xử giống hệt nhau.

### Khóa lát cắt chuẩn & Tính đối xứng biểu diễn {#canonical-slice-keys-representation-symmetry}

Hai bất biến điều phối đi kèm ngăn chặn sự phân kỳ giữa các tầng:

- **Khóa điều phối lát cắt chuẩn (`Slice`)**: `implement<T> [T]` trong `core/collections/slice.vr` đăng ký mọi phương thức lát cắt dưới tiền tố `Slice` (`Slice.len`, `Slice.is_empty`, `Slice.iter`, …). Mọi lớp phân giải phương thức — sinh mã VBC, điều phối Tầng 0 và `lower_call_method` Tầng 1 — chuẩn hóa `[T]`, `&[T]`, `&mut [T]`, `&checked [T]` và `&unsafe [T]` thành `Slice` trong khi giữ các mảng cố định `[T; N]` tách biệt. Phân tích khả đạt tương tự cũng bảo tồn các phương thức `Slice.*` mặc dù lát cắt được tạo bởi `RefSlice` thay vì `New`/`NewG`.
- **Quyền sở hữu bố cục hàm tạo–phương thức**: bất kỳ điểm chặn runtime nào thay thế một bố cục heap tùy chỉnh cho một kiểu thư viện chuẩn phải sở hữu **cả** việc khởi tạo lẫn các lệnh đọc phương thức dưới một vị từ duy nhất (`WellKnownType::has_builtin_constructor_intercept`), hoặc không sở hữu cả hai. Các kiểu như `Channel<T>` và `Once` thực thi toàn bộ phần thân thư viện chuẩn đã khai báo của chúng từ đầu đến cuối khi không có điểm chặn bố cục thống nhất nào bao phủ mọi thao tác.

---

## 2. Duyệt hữu hạn & Luật Không tăng kích thước ngăn xếp {#bounded-traversal}

Các AST đệ quy, các khởi tạo generic lồng nhau, các định nghĩa kiểu tuần hoàn và đồ thị giá trị sâu không bao giờ được đe dọa tràn ngăn xếp lời gọi của máy chủ.

:::warning{title="Nghiêm cấm các giải pháp tình thế làm tăng kích thước ngăn xếp"}
`stacker`, chuyển đổi ngăn xếp động (dynamic stack switching), ngăn xếp phân đoạn (segmented stacks) và tăng kích thước ngăn xếp luồng hệ điều hành bị nghiêm cấm trên toàn bộ trình biên dịch, trình tiền biên dịch và runtime. Việc khuếch đại ngăn xếp đệ quy của máy chủ phải được thay thế bằng các hàng đợi công việc tường minh cấp phát trên heap và các thao tác có cận cấu trúc.
:::

Mọi miền đệ quy tuân theo ba quy tắc:

1. **Danh sách công việc lặp tường minh**: hợp nhất kiểu, lập kế hoạch sao chép giá trị (`copy_plan`), phân tích luồng dữ liệu CFG và tuần tự hóa duyệt các ngăn xếp hoặc hàng đợi hữu hạn tường minh thay vì đệ quy trên ngăn xếp lời gọi gốc.
2. **Ngân sách tài nguyên hữu hạn**: mỗi lượt duyệt hữu hạn định nghĩa các trần tường minh mà khi cạn kiệt sẽ phát ra chẩn đoán sạch sẽ hoặc phương án dự phòng bảo toàn — không bao giờ gây hành vi không xác định hay lỗi ngăn xếp.
3. **Xác thực trên ngăn xếp thông thường**: cả các đầu vào hợp lệ lồng sâu lẫn các đường từ chối giới hạn tài nguyên đều được kiểm thử trên ngăn xếp luồng hệ điều hành mặc định (bao gồm cả luồng làm việc `verum_stdlib_precompiler` độc lập).

| Hệ thống con | Cấu trúc hữu hạn | Giới hạn tường minh | Hành vi khi cạn kiệt |
|---|---|---|---|
| Sao chép giá trị định kiểu (`verum_vbc::copy_plan`) | Ngăn xếp công việc tường minh + sổ cái giao dịch | `CopyLimits`: `max_work = 1 << 20`, `max_allocation_bytes = 64 MiB` (tải trọng/nền) | `CopyFailure::WorkLimit` hoặc `AllocationLimit` tất định + cuộn ngược toàn bộ |
| Biên nhận phát mã máy (`verum_codegen`) | Bảng điểm/thân gọn theo từng lượt biên dịch | `131,072` điểm, `524,288` từ đối số, `1,024` đối số/điểm, `262,144` lệnh/thân | Hủy bằng chứng sạch sẽ; dự phòng bảo toàn |
| Phân tích phép chiếu mã máy (`verum_codegen`) | Danh sách công việc CFG có thứ tự + cây ký hiệu cấp phát trước | `512` nút ký hiệu (độ sâu `16`), `4,096` nút sự kiện sống, `256` thanh ghi, `64` đối tượng mới, `64` trạng thái CFG chờ, `16,384` lệnh/thân, `32` thân đệ quy hoạt động, `2,000,000` tổng số lệnh | Trả về `Unknown` (không phát lệnh nạp suy đoán) |

---

## 3. Hợp đồng Tham chiếu trả về (`&T`) {#returned-reference-contract}

### Mô hình tư duy {#mental-model-1}

Xét một hàm truy nhập chuẩn trả về tham chiếu vào vùng lưu trữ thuộc quyền sở hữu của bộ nhận:

```verum
type Path is {
    inner: Text,
};

implement Path {
    public fn as_str(&self) -> &Text {
        &self.inner
    }
}
```

Tại thời điểm chạy, chỉ riêng kiểu bề mặt `&Text` không cho backend mã máy Tầng 1 biết từ 64-bit vật lý nào nằm trong thanh ghi đích của bên gọi:

- **Quy ước ĐỊA CHỈ khe (Slot ADDRESS)**: thanh ghi giữ địa chỉ của khe lưu trữ chứa tay cầm `Text`; một bộ đọc trường hoặc bộ tiêu thụ phương thức phải thực hiện một lần nạp trước khi áp dụng bố cục, trong khi `*r` hoặc trả tiếp `r` ra ngoài sử dụng trực tiếp địa chỉ đó.
- **Quy ước GIÁ TRỊ đã nạp sẵn (Pre-loaded VALUE)**: thanh ghi đã giữ sẵn giá trị phần tử đã nạp (gắn thẻ `InteriorReference::LoadedElement`); bộ đọc trường đọc trực tiếp từ giá trị đó, và một lần nạp thừa sẽ giải tham chiếu dữ liệu người dùng như một con trỏ.

### Bốn nguồn phát sinh mã máy {#the-four-native-producers}

Vì chỉ riêng cú pháp không xác định duy nhất mã thao tác VBC được phát ra cho một phép mượn, hợp đồng phân loại các nguồn phát sinh tham chiếu theo lệnh VBC:

| Dạng mã nguồn | Lệnh VBC | Biểu diễn thanh ghi Tầng 0 | Biểu diễn mã máy Tầng 1 |
|---|---|---|---|
| `&self.field` | `CbgrExtended::RefField` (`0x0C`) | Vé khe heap có thể thu hồi | **ĐỊA CHỈ** khe |
| `unsafe { &(*ptr).field }` | `FfiExtended::StructFieldAddr` (`0x4F`) | Khe được quản lý hoặc **ĐỊA CHỈ** byte ABI ngoại lai | **ĐỊA CHỈ** trường |
| `&self.items[i]` (dùng chung) | `CbgrExtended::RefListElement` (`0x0B`, access `1`) | Tham chiếu phần tử có kiểm tra thu hồi được | **GIÁ TRỊ** phần tử đã nạp sẵn (`LoadedElement`) |
| `&mut self.items[i]` (khả ghi) | `CbgrExtended::RefListElement` (`0x0B`, access `2`) | Tham chiếu phần tử khả ghi có kiểm tra | **ĐỊA CHỈ** lưu trữ + độ rộng phần tử vật lý |
| `unsafe { &*p.offset(i) }` | `MemExtended::DerefValue` (`0x1E`) | **GIÁ TRỊ** phần tử đã nạp sẵn | **ĐỊA CHỈ** lưu trữ |

:::note{title="Tại sao DerefValue khác nhau giữa các tầng"}
`DerefValue` (`0x1E`) khẳng định rằng một con trỏ thô bất biến trỏ tới một khe `Value` Verum duy nhất (không phải một mảng bản ghi bố cục C nội tuyến). Ở Tầng 0, lệnh `Deref` tổng quát không thể phân biệt một địa chỉ gắn thẻ số nguyên với một giá trị số nguyên, vì vậy `DerefValue` thực hiện lệnh nạp ngay tại nguồn phát sinh. Ở Tầng 1, `Deref` đã nạp qua địa chỉ thô sẵn rồi, nên `DerefValue` bảo toàn địa chỉ và tránh giải tham chiếu hai lần. Các phép mượn khả biến (`&mut *p`) luôn giữ nguyên địa chỉ ở cả hai tầng để các lệnh ghi chạm tới vùng lưu trữ nền.
:::

### Tại sao chỉ riêng khai báo `&T` không đủ thẩm quyền {#why-declared-t-alone-is-not-authority}

Việc hạ bậc mã máy không thể dựa vào chữ ký `&T` đã khai báo — hay thậm chí đọc một thân VBC một cách cô lập — để quyết định có phát lệnh nạp hay không:

1. **Cùng cách viết, vật mang khác nhau**: `SliceIter.next` (`RefListElement`) và các trình lặp con trỏ thô (`RefRawAddr` / `0x0D`) đều khai báo `-> Maybe<&T>`, nhưng lại có thể mang các từ tải trọng trái ngược nhau.
2. **Tham chiếu được bọc (`Maybe<&T>`)**: khi một tham chiếu đi qua ranh giới trả về bên trong tải trọng của một kiểu tổng (`GetVariantData` / `GetVariantDataRef`), thẩm quyền trích xuất phải được giới hạn trong đúng chủ sở hữu kiểu tổng, thẻ biến thể và trường tương ứng. Việc bóc tách vô điều kiện trên `Result<&T, E>` sẽ làm hỏng `Err` (vốn cũng chiếm trường 0), và việc bóc tách `Maybe<&mut T>` sẽ làm mất vùng lưu trữ cho phép ghi xuyên suốt.
3. **Thay thế lúc chạy làm vô hiệu các giả định trên thân VBC**: nếu quá trình hạ bậc mã máy chuyển hướng một lời gọi sang một intrinsic hoặc hàm trợ giúp runtime thay vì thân VBC nguồn, việc đọc thân VBC chưa được thực thi đó sẽ suy luận nhầm địa chỉ khe trên một kết quả vô hướng.

### Biên nhận gọi mã máy dùng chung (`Call`, `CallG`, `CallM`) {#shared-native-call-receipts-call-callg-callm}

Các phương thức được phân giải tĩnh hạ bậc thành `Call { func_id }`, các lời gọi generic hạ bậc thành `CallG`, và các lời gọi phương thức động/giao thức hạ bậc thành `CallM`. Cả ba đường phát mã đều ghi lại một **biên nhận phát mã máy** dùng chung đại diện cho lời gọi thực sự đã phát ra:

```mermaid
flowchart TD
    Emit["Phát lệnh Call / CallG / CallM"] --> Receipt["Biên nhận phát mã máy<br/>• thân LLVM hàm được gọi đã niêm phong<br/>• các vị trí đối số sau thích nghi<br/>• vật mang kết quả đã chuẩn hóa"]
    Receipt --> Check{"Thân đã niêm phong &<br/>nguồn phát sinh đã được chứng minh?"}
    Check -- "Không (bị thay thế / mờ đục / tuần hoàn / chạm ngân sách)" --> Noop["Unknown → không phát lệnh nạp suy đoán"]
    Check -- "SlotAddress + bên gọi muốn nội dung" --> Load["Phát một lệnh nạp tại điểm gọi"]
    Check -- "SlotAddress + bên gọi giải tham chiếu / ghi / trả về" --> Pass["Giữ nguyên địa chỉ khe"]
    Check -- "LoadedElement" --> Mark["Ghi nhận InteriorReference::LoadedElement"]
```

- **Tính chặt chẽ của phép duyệt bất đối xứng**: phép duyệt ngược phía hàm được gọi từ `Ret` phải **vững chắc (sound)** — bất kỳ lệnh không thể đọc được, sự thay thế mờ đục hoặc lệnh trả về hỗn hợp nào đều đóng vai trò như một rào chắn trả về `Unknown` (một dương tính giả sẽ giải tham chiếu một thứ không phải con trỏ). Phép duyệt xuôi theo số phận phía bên gọi là **không triệt tiêu** qua các nhánh luồng điều khiển loại trừ lẫn nhau để một phép mượn khả biến được trả về (như `MapEntry.or_insert_with`) không bao giờ bị nhầm với một lượt đọc nội dung cục bộ.
- **Tham chiếu trường truyền làm đối số**: hạ bậc `RefField` mã máy có thể giữ lại một giá trị trường đã nạp cho các bộ đọc cục bộ trong khi duy trì một cấu trúc phụ trợ runtime theo từng bí danh để giữ địa chỉ trường gốc (được xóa khi ghi đè, lan truyền qua `Mov`). Các tham số tham chiếu vô hướng, tham chiếu `unsafe` và tham số khả biến chỉ ghi nhận địa chỉ trường gốc để các phép thay thế tại chỗ (`swap`, `replace`) cập nhật trực tiếp trường bản ghi sở hữu.
- **Bộ thích nghi generic và bước nhảy hẹp**: một bộ thích nghi đa hình duy nhất như `EnumerateIter.next` hoặc `SkipIter.next` điều phối động trên các trình lặp bên trong không đồng nhất (`List<Int>` với khe 8-byte so với `&[Byte]` với bước nhảy 1-byte). Không quy tắc điểm gọi tĩnh nào có thể khôi phục một bước nhảy hẹp đã bị xóa qua một độ sâu bộ thích nghi tùy ý; việc vận chuyển tham chiếu phần tử hẹp đòi hỏi siêu dữ liệu độ rộng ở cấp độ vật mang thay vì đoán tại điểm gọi.

---

## 4. Hợp đồng Sao chép giá trị {#value-copy-contract}

### Mô hình tư duy {#mental-model-2}

Trong Verum, sao chép một giá trị bảo toàn nguồn gốc và cấp cho đích quyền sở hữu độc lập đối với mọi thành phần thuộc quyền sở hữu. Ranh giới sở hữu được xác định độc quyền bởi **các khai báo kiểu đã phân giải** (`TypeRef` được `CloneTyped` mang vào `verum_vbc::copy_plan`), không bao giờ được suy luận từ tên kiểu ngắn, tiêu đề heap hay hình dạng con trỏ thô.

```verum
type Document is {
    title: Text,
    tags: List<Text>,
    owner: Shared<Text>,
};

fn duplicate_doc(src: Document) -> (Document, Document) {
    let independent = src;                  // Sao chép vị trí -> CloneTyped:
                                            //   title & tags được sao chép sâu;
                                            //   owner giữ cùng vùng cấp phát Shared<Text>.
    let fresh = Document {                  // Giá trị tạm mới -> di chuyển trực tiếp, không sao chép thừa.
        title: "Draft",
        tags: ["spec"],
        owner: src.owner,                   // Sao chép vị trí của Shared<Text> -> giữ đếm nguyên tử (+1).
    };
    (independent, fresh)
}
```

### Quy tắc sao chép cốt lõi {#core-copy-rules}

1. **Vị trí sao chép, giá trị tạm chuyển giao**: các liên kết có tên (bao gồm `self`) và các phép giải tham chiếu tường minh (`*r`) thực hiện sao chép khi kiểu của chúng cho phép sao chép; các giá trị tạm mới di chuyển trực tiếp vào đích. Các chủ sở hữu affine và tuyến tính chuyển giao nghĩa vụ của mình thay vì gọi `CloneTyped`.
2. **Thành phần thuộc quyền sở hữu sao chép theo kiểu đã khai báo**: các bản ghi, bộ (tuple), tải trọng kiểu tổng đang hoạt động, mảng cố định, `Text`, `List<T>`, `Deque<T>` và `Map<K, V>` cấp phát vùng lưu trữ độc lập thuộc quyền sở hữu và sao chép đệ quy từng thành phần con thuộc quyền sở hữu thông qua `copy_plan`.
3. **Sở hữu dùng chung vẫn dùng chung**: sao chép `Shared<T>` giữ lại vùng cấp phát hiện có qua `RetainCopy` (tăng nguyên tử thêm 1). Sao chép `Weak<T>` thêm một bên quan sát (tăng nguyên tử thêm 2, bảo toàn bit chiếm quyền thấp của nhóm mạnh được dùng trong quá trình hủy tải trọng). Một `Weak<T>` vẫn có thể được sao chép sau khi tay cầm mạnh cuối cùng bị hủy và luôn nâng cấp thành `Maybe.None`.
4. **Tham chiếu vẫn là tham chiếu**: sao chép `&T`, `&checked T` hoặc `&unsafe T` sao chép bộ mô tả tham chiếu và các từ bổ nghĩa của nó mà không nhân bản hay kéo dài vòng đời của đối tượng được trỏ tới.
5. **Quyền đi trước việc sao chép**: một tài nguyên affine hoặc tuyến tính, tham chiếu khả biến, khai báo kiểu chưa phân giải, hoặc bao đóng có môi trường bắt giữ không thuộc quyền sở hữu không bao giờ nhận được quyền sao chép từ biểu diễn runtime của nó. Việc sao chép giá trị thông thường không bao giờ gọi một phương thức `Clone` tùy ý do người dùng định nghĩa.

### Bảy vị trí sao chép cú pháp {#the-seven-syntactic-copy-positions}

Quá trình sinh mã VBC phát ra lệnh `CloneTyped` mang theo khai báo tại bảy ranh giới cú pháp (cộng thêm các lời gọi `.clone()` cấu trúc đã kiểm tra khi không có phương thức ghi đè của người dùng nào áp dụng):

| # | Vị trí sao chép | Ví dụ Verum | Ngữ nghĩa |
|---|---|---|---|
| 1 | Liên kết cục bộ | `let b = a;` | Sao chép vị trí `a`; chuyển giao các giá trị tạm mới |
| 2 | Phép gán | `b = a;` | Sao chép vị trí `a` vào khe đích `b` |
| 3 | Trường bản ghi / viết tắt | `Holder { value }` | Sao chép vị trí có tên vào vùng lưu trữ trường thuộc quyền sở hữu |
| 4 | Tải trọng kiểu tổng / trường biến thể | `Choice.Value(value)` | Sao chép tải trọng vào vùng lưu trữ biến thể đang hoạt động |
| 5 | Đối số gọi theo giá trị háo hức | `fn consume(v: Holder)` / `async fn` / `CallM` | Sao chép vị trí có thể sao chép tại ranh giới gọi; hàm được gọi kiểm kê và dọn dẹp các tham số giá trị |
| 6 | Kết quả tham số được chiếu | `fn take_item(h: Holder) -> Item { h.item }` | Sao chép trường/phần tử được chiếu trước khi quá trình dọn dẹp tham số bao ngoài chạy |
| 7 | Chuyển giao sở hữu generic & lặp mảng | `[seed; count]` (`count > 1`) hoặc vị trí `T` generic | Sao chép từng khe dưới chứng kiến kiểu cụ thể; lặp một phần tử di chuyển trực tiếp |

Việc chuyển giao đuôi khối lệnh được chi phối bởi `ResultDemand`: khi một biểu thức bao ngoài tiêu thụ giá trị đuôi của khối và đuôi đó định danh một liên kết cục bộ, liên kết này chuyển vào thanh ghi kết quả mà không kích hoạt `DropRef` từ vựng sớm; khi giá trị của khối bị loại bỏ (như trong một câu lệnh biểu thức hoặc thân vòng lặp), biến cục bộ giữ nguyên việc dọn dẹp phạm vi thông thường.

### Thao tác lưu trữ & Bảo đảm giao dịch {#storage-operations-transactional-guarantees}

| Hình dạng đã khai báo | Thao tác lưu trữ `CloneTyped` |
|---|---|
| Bộ mã hóa vô hướng hoặc `Text` tức thời | Bảo toàn giá trị vật mang mà không cấp phát heap |
| Bản ghi `Text` trên heap | Cấp phát bản ghi và bộ đệm byte độc lập cho tiền tố đã khởi tạo (bỏ qua dung lượng dự phòng); được xác minh bởi biên nhận lưu trữ của nguồn phát sinh |
| Tham chiếu (`&T`, `&checked T`, `&unsafe T`) | Bảo toàn tham chiếu và các từ bổ nghĩa mà không duyệt qua đích trỏ tới |
| Thực thể khả gọi (`fn(...) -> ...`) | Xác minh chính xác nguồn phát sinh môi trường rỗng và chữ ký ngữ nghĩa trước khi bảo toàn vật mang; từ chối các bắt giữ không thuộc quyền sở hữu |
| Bản ghi hoặc bộ (tuple) | Cấp phát vùng lưu trữ độc lập và sao chép mọi trường thuộc quyền sở hữu |
| Kiểu tổng | Sao chép tải trọng biến thể đã khai báo đang hoạt động vào vùng lưu trữ độc lập |
| Mảng cố định `[T; N]` | Sao chép chính xác `N` phần tử theo khai báo phần tử (kiểm tra quyền đọc, phạm vi sống, định dạng và độ dài chính xác) |
| `List<T>` hoặc `Deque<T>` đã đăng ký | Cấp phát vùng lưu trữ nền độc lập và sao chép các phần tử đã khởi tạo |
| `Map<K, V>` đã đăng ký | Cấp phát bảng độc lập và sao chép các khóa cùng giá trị đang chiếm chỗ |
| `Shared<T>` / `Weak<T>` đã đăng ký | Cấp phát lớp bọc tay cầm nông và giữ bộ đếm một cách nguyên tử qua `RetainCopy` (bảo toàn quyền ghi khe qua hạ bậc mã máy) |

Mọi lần thực thi `CloneTyped` đều mang tính **giao dịch (transactional)**:

- Việc xác thực lưu trữ và toàn bộ các lần cấp phát tải trọng mới đều hoàn tất **trước** khi bất kỳ lệnh tăng bộ đếm giữ tay cầm dùng chung nào được thực thi.
- Kết quả chỉ được công bố sau khi mọi lệnh giữ thành công; nếu có bất kỳ lỗi nào, vùng lưu trữ mới cấp phát được giải phóng và chỉ các lần tăng bộ đếm giữ của giao dịch hiện tại bị cuộn ngược.
- Các phần tử con thuộc quyền sở hữu lặp lại được sao chép độc lập; các chu trình đi qua vùng lưu trữ thuộc quyền sở hữu bị từ chối (`CopyFailure::OwnedCycle`), trong khi các chu trình đi qua `Shared<T>` hoặc tham chiếu không bị duyệt qua.
- Các mã lỗi (`InvalidStorage`, `OwnedCycle`, `WorkLimit`, `AllocationLimit`, `AllocationFailure`, `RetainRefused`, `RollbackFailure`) không bao giờ lùi về đặt bí danh nông (shallow aliasing).
- Các lệnh ghi bộ nhớ thô độ rộng cố định (`store_byte`, `store_i32`, `store_i64` và `*ptr = v` thô) theo dõi số phận của khe được trỏ tới và thực thi các quyền mượn chỉ đọc cục bộ một cách tự nhiên trong cả AOT Tầng 1 lẫn Tầng 0, từ chối các lệnh ghi qua con trỏ bắt nguồn từ các phép mượn bất biến.

---

## 5. Hợp đồng Bộ đệm byte FFI {#ffi-byte-buffer-contract}

### Mô hình tư duy {#mental-model-3}

Các API C và hệ điều hành ngoại lai kỳ vọng các byte thô liên tiếp (`void*`, `const uint8_t*`), trong khi các vùng chứa Verum tổng quát lưu trữ các khe `Value` 8-byte đóng hộp NaN. Việc vượt qua ranh giới FFI một cách an toàn đòi hỏi **các mảng byte đóng gói**, **các lát cắt có bước nhảy bảo lưu** và **chữ ký hàm bọc nhận lát cắt**.

```verum
@ffi("libSystem.B.dylib")
extern {
    fn read(fd: Int32, buf: &unsafe Byte, count: Int) -> Int;
}

// Quy tắc: Các hàm bọc FFI nhận &[Byte] / &mut [Byte] và trích xuất con trỏ thô bên trong.
public fn safe_read(fd: Int32, buf: &mut [Byte]) -> Int {
    read(fd, buf.as_mut_ptr() as &unsafe Byte, buf.len())
}

public fn read_chunk(fd: Int32) -> Int {
    // Quy tắc: Chú thích tường minh [Byte; N] để cấp phát vùng lưu trữ TypeId::U8 đóng gói.
    let mut scratch: [Byte; 1024] = [0_u8; 1024];
    safe_read(fd, &mut scratch[..])
}
```

### `[Byte; N]` đóng gói so với `List<Byte>` đóng hộp NaN {#packed-byte-n-vs-nan-boxed-list}

| Dạng | Biểu diễn nền | Bước nhảy phần tử | An toàn cho `void*` của C? |
|---|---|---|---|
| `let mut b: [Byte; N] = [0_u8; N];` | `NewByteArray` đóng gói (`0x30`, `TypeId::U8`) | `1 byte` liên tiếp | **Có** |
| `let mut b = [0_u8; N];` (không chú thích) | `List` tổng quát (`TypeId::LIST`) | `8 bytes` (các khe `Value` đóng hộp NaN) | **Không** (làm hỏng AOT; cần marshalling) |

Tầng 0 và Tầng 1 cũng đặt siêu dữ liệu cấp phát khác nhau xung quanh các mảng đóng gói:

- **Trình thông dịch Tầng 0**: `heap.alloc` gắn `ObjectHeader` vào phía trước; tham chiếu đối tượng trỏ tới nền tiêu đề, và tải trọng byte liên tiếp bắt đầu tại `base + OBJECT_HEADER_SIZE`.
- **LLVM AOT Tầng 1**: `verum_cbgr_allocate` đặt `AllocationHeader` 32-byte **phía sau** con trỏ người dùng trả về (`user_ptr - 32`). Các độ dời tiến từ con trỏ người dùng đọc trực tiếp các byte tải trọng, và độ dài thời điểm biên dịch `N` của `[T; N]` được frontend gấp gọn tại `.len()`, `is_empty()`, `len(x)`, `&a[..]`, `a[..]` và `&a`.

### Bố cục `FatRef<T>` bước nhảy bảo lưu {#reserved-stride-fatref-layout}

Các lát cắt không kích thước cố định truyền qua VBC dưới dạng các bộ mô tả `FatRef<T>` 32-byte (`core/mem/fat_ref.vr`, `@repr(C, size(32), align(8))`):

```text
Độ dời   Kích thước  Trường             Ý nghĩa
------   ----------  ------             -------
0x00     8 B         ptr                Con trỏ dữ liệu liên tiếp (base + tiêu đề hoặc dữ liệu nền)
0x08     4 B         generation         Thế hệ cấp phát CBGR kỳ vọng
0x0C     4 B         epoch_and_caps     Bit 0..15: quyền năng | Bit 16..31: kỷ nguyên
0x10     8 B         metadata           Số lượng phần tử (lát cắt) hoặc con trỏ vtable (dyn)
0x18     4 B         offset_from_base   Độ dời byte từ nền cấp phát (lát cắt con)
0x1C     4 B         reserved           Định dạng lưu trữ: 0 = khe Value, 1/2/4/8 = số nguyên đóng gói,
                                        0x84/0x88 = Float32/Float64 đóng gói
```

Cả `RefSlice` lẫn các bộ tiêu thụ lát cắt (`Unslice`, `SliceLen`, `Subslice`, `SplitAt`, `SliceGet`) đều tra cứu một bộ phân loại vùng chứa thống nhất (`emit_container_view`) bao phủ các ô lát cắt 24-byte chuẩn (`{data@0, len@8, elem@16}`), các gói `BYTE_SLICE` có đóng dấu (tạo bởi `Text.as_bytes()`), và các đối tượng `List`, đồng thời tôn trọng bước nhảy phần tử tĩnh do frontend phát ra bất cứ khi nào kiểu mảng được biết tĩnh.

### Trích xuất con trỏ, bỏ kích thước và mượn bản ghi {#pointer-extraction-unsizing-and-record-borrowing}

- **Ép kiểu lát cắt con**: một `&arr` / `&mut arr` trần trên bất kỳ `[T; N]` nào bỏ kích thước thông qua `RefSlice` thành đúng cùng một `FatRef` gắn thẻ bước nhảy như `&arr[..]` / `&mut arr[..]`. Việc viết `&buf[..]` / `&mut buf[..]` vẫn là cách viết rõ ràng nhất tại các ranh giới FFI.
- **`.as_ptr()` / `.as_mut_ptr()`**: trả về con trỏ dữ liệu phần tử đầu tiên liên tiếp trên cả lát cắt con `&[Byte]` / `&mut [Byte]` lẫn các mảng `[Byte; N]` đóng gói.
- **Không bao giờ `transmute` một lát cắt**: `transmute(slice)` diễn giải lại các bit của bộ mô tả `FatRef` 32-byte thay vì trích xuất `slice.ptr`, khiến các lệnh ghi của C làm hỏng bộ mô tả thay vì bộ đệm.
- **Nhận lát cắt, không bao giờ nhận con trỏ thô, trong các hàm bọc an toàn**: các hàm trợ giúp FFI an toàn nhận `&[Byte]` / `&mut [Byte]` và gọi `.as_ptr()` / `.as_mut_ptr()` bên trong hàm bọc.
- **Vô hướng và bản ghi không phải bộ đệm byte không định kiểu**: không bao giờ ép kiểu `&scalar as &unsafe Byte` hay `&record as &unsafe Byte` cho một tải trọng `void*` thô — hãy tuần tự hóa các byte không định kiểu vào một `[Byte; N]` đóng gói. Đối với các struct C định kiểu, hãy khai báo `@repr(C)`: các truy nhập trường con trỏ `(*p).field` sử dụng độ dời byte theo ABI đích, và các lời gọi ngoại lai chữ ký cố định mượn một bản ghi `@repr(C)` cụ thể gồm các trường Boolean và số nguyên sẽ đóng gói các khe từ Verum của nó vào một biến tạm C đã căn chỉnh và sao chép ngược các trường khả biến khi trả về.
- **Tham số đầu ra khả biến cho bí danh con trỏ thô**: việc lấy `&mut handle as *mut Handle` trên một biến cục bộ hoặc tham số khả biến có kiểu là bí danh con trỏ thô (chẳng hạn `type Handle is *mut Byte;` hoặc `PthreadT`) trỏ tới khe ngăn xếp của liên kết đó thay vì giá trị con trỏ được lưu, cho phép các tham số đầu ra C (`*mut Handle`) ghi ngược các tay cầm sạch sẽ ở cả hai tầng trong khi vẫn bảo toàn các kiểm tra mượn bất biến trên `&ptr`.

### Bố cục `sockaddr` theo từng nền tảng {#per-platform-sockaddr-layout}

Quá trình tuần tự hóa địa chỉ socket (`serialize_socket_addr` và `deserialize_socket_addr` trong `core/net/udp.vr` và `core/net/tcp.vr`) phải khớp với bố cục byte của nhân đích:

| Độ dời | BSD / macOS (`sockaddr_in`) | Linux / Windows (`sockaddr_in`) |
|---|---|---|
| `0` | `sin_len` (`16` cho IPv4, `28` cho IPv6) | byte thấp `sin_family` (`AF_INET` / `AF_INET6`) |
| `1` | `sin_family` (`AF_INET` / `AF_INET6`) | byte cao `sin_family` (`0`) |
| `2..3` | `sin_port` (big-endian) | `sin_port` (big-endian) |
| `4..7` | `sin_addr` (4 octet IPv4) | `sin_addr` (4 octet IPv4) |
| `8..15` | `sin_zero` (8 byte không) | `sin_zero` (8 byte không) |

Đọc byte `0` trên macOS trả về `sin_len` (`16`), không phải `AF_INET`; các nhánh `@cfg(target_os = ...)` cổng theo nền tảng đảm bảo cả tuần tự hóa lẫn giải tuần tự hóa đều thống nhất với nhân.

---

## 6. Bất biến hạ bậc liên đích (`target_triple.rs`) {#cross-target-lowering}

Mọi quyết định theo từng nền tảng trong quá trình phát LLVM IR — số hiệu syscall, bố cục `sockaddr`, hằng số tùy chọn socket, bộ truy nhập `errno`, nguyên thủy futex và sàn hợp lệ con trỏ heap — **phải kiểm tra target triple của mô-đun LLVM**, không bao giờ dùng cổng chỉ thị `#[cfg(target_os = "...")]` hay `#[cfg(target_arch = "...")]` của Rust máy chủ.

:::warning{title="Các cổng cfg máy chủ làm hỏng biên dịch chéo"}
`#[cfg(target_os = "...")]` của máy chủ gắn kết khi chính `verum_codegen` được biên dịch, chứ không phải khi chương trình của người dùng được hạ bậc. Một trình biên dịch macOS nhắm đích Linux aarch64 sẽ phát ra các lời gọi `libSystem` của Darwin và các hằng số `CLOCK_MONOTONIC` của Darwin thay vì các syscall `svc #0` của Linux (`SYS_clock_gettime = 113` trên aarch64 so với `228` trên x86_64); một trình biên dịch Linux nhắm đích Darwin sẽ phát ra các bẫy nhân Linux thô vào một tệp nhị phân Mach-O.
:::

`crates/verum_codegen/src/llvm/target_triple.rs` là API kiểm tra chuẩn duy nhất:

| API trợ giúp | Phạm vi | Thứ nó lựa chọn |
|---|---|---|
| `target_is_linux(module)` | LLVM `Module` | Hạ bậc không phụ thuộc libc qua `syscall` / `svc #0` trực tiếp |
| `target_is_darwin(module)` | LLVM `Module` | ABI `libSystem.B.dylib` của Apple (`macos`, `ios`, `tvos`, `watchos`) |
| `target_is_windows(module)` | LLVM `Module` | ABI `kernel32.dll` + `ntdll.dll` |
| `target_is_freebsd(module)` / `target_is_bsd(module)` | LLVM `Module` | Họ ABI BSD (`freebsd`, `openbsd`, `netbsd`, `dragonfly`) |
| `target_is_x86_64(module)` / `target_is_aarch64(module)` | LLVM `Module` | Bảng syscall và hạ bậc lệnh theo từng kiến trúc |
| `target_supports_native_futex(module)` | LLVM `Module` | `__ulock_wait`/`__ulock_wake` trên Darwin hoặc `SYS_futex` trên Linux x86_64/aarch64 |
| `heap_floor(module)` | LLVM `Module` | Sàn hợp lệ con trỏ (`0x1_0000_0000` trên Darwin; `0x1_0000` ở nơi khác) |
| `triple_str_is_*` / `triple_str_os_family(triple)` | Chuỗi triple thô | Lựa chọn cờ trình liên kết và runtime trước khi tạo mô-đun |

---

## Xem thêm {#see-also}

- [Mã byte VBC](/vi/docs/architecture/vbc-bytecode) — mã hóa lệnh, bảng mã thao tác mở rộng và định dạng truyền tải mã byte.
- [Nội bộ CBGR](/vi/docs/architecture/cbgr-internals) — `AllocationHeader`, `ThinRef<T>`, `FatRef<T>` và cơ chế kiểm tra thế hệ.
- [Sinh mã (Codegen)](/vi/docs/architecture/codegen) — đường ống hạ bậc VBC-sang-LLVM Tầng 1.
- [Kiến trúc không phụ thuộc libc](/vi/docs/architecture/no-libc-architecture) — các ranh giới hệ điều hành nghiêm ngặt cho chương trình được sinh ra và quy trình xác minh.
- [Kiến trúc vòng thư viện chuẩn](/vi/docs/architecture/stdlib-ring-architecture) — phân lớp chín vòng của `core/` và tiền biên dịch `.vbca`.
