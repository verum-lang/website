---
sidebar_position: 3
title: Mã byte VBC
description: "Tài liệu Verum: Mã byte VBC."
locale: "vi"
canonicalId: "architecture/vbc-bytecode"
canonicalSha256: "35dc723d304792f8"
slug: "/vi/docs/architecture/vbc-bytecode"
---

# VBC — Mã byte Verum {#vbc-verum-bytecode}

VBC (mã byte Verum) là biểu diễn trung gian thống nhất của Verum. Mọi
chương trình đều được hạ tầng xuống VBC; từ đó, trình thông dịch thực
thi trực tiếp mã này (Tầng 0) hoặc backend AOT hạ tầng xuống LLVM IR
(Tầng 1). Cùng định dạng mô-đun này cũng mang các kernel GPU được hạ
tầng qua MLIR sang PTX / HSACO / SPIR-V / Metal.

## Bắt đầu nhanh {#quick-start}

Chạy một hạt nhân vòng lặp và rẽ nhánh gọn nhẹ qua Tầng 0 (`verum run --interp`) hoặc kiểm tra mã byte thanh ghi đã hạ bậc của nó bằng `verum build --emit-vbc`:

```verum
/// Small loop and branch sequence ideal for inspecting with `verum build --emit-vbc` or `verum run --interp`.
fn collatz_steps(mut n: Int) -> Int {
    let mut steps = 0;
    while n > 1 {
        if n % 2 == 0 {
            n = n / 2;
        } else {
            n = 3 * n + 1;
        }
        steps = steps + 1;
    }
    steps
}

fn main() {
    let steps = collatz_steps(6);
    assert_eq(steps, 8);
    print(f"vbc collatz_steps(6) = {steps}");
}
```

## Mục tiêu thiết kế {#design-goals}

1. **IR duy nhất** — VBC vừa là mã byte vừa là đích hạ tầng; không có
   MIR tách biệt trong pipeline chính.
2. **Có kiểu (Typed)** — mọi giá trị và thanh ghi đều có một kiểu mà
   trình xác thực có thể kiểm tra được.
3. **Nhận thức CBGR** — các phép kiểm tra thế hệ / kỷ nguyên / quyền
   năng (CBGR — tham chiếu thế hệ dựa trên quyền năng) là các mã lệnh
   tường minh (`Ref`, `Deref`, `ChkRef`, `RefChecked`, `RefUnsafe`,
   `DropRef`), nhờ vậy các quyết định phân tầng được bảo toàn xuyên suốt
   tới tận backend.
4. **Nhận thức khối lập phương (Cubical-aware)** — các kiểu đường đi
   (path types) và phép vận chuyển (transports) có các mã lệnh riêng mà
   bộ sinh mã sẽ xóa thành phép đồng nhất trong các bản dựng phát hành.
5. **Khả chuyển (Portable)** — có thể tuần tự hóa để phân phối (các kho
   lưu trữ `.vbca` đã biên dịch mang VBC + siêu dữ liệu + các chứng chỉ
   chứng minh tùy chọn).

## Kiểm tra VBC trong thực tế {#inspecting-vbc}

| Mục tiêu | Lệnh | Ghi chú |
|---|---|---|
| Thực thi trực tiếp trên trình thông dịch VBC Tầng 0 | `verum run --interp src/main.vr` | Bỏ qua sinh mã LLVM cho chu trình sửa-chạy dưới một giây |
| Kiểm tra phiên bản định dạng VBC của trình biên dịch và tính tương thích lưu trữ | `verum vbc-version <ARCHIVE>` | In ra phiên bản lược đồ/định dạng VBC của một kho lưu trữ `.vbca` |
| Đo thời gian biên dịch theo từng pha (bao gồm hạ tầng VBC) | `verum build --timings` | Phân tách theo phân tích cú pháp, kiểm tra kiểu, hạ tầng VBC và sinh mã LLVM |
| Kiểm tra các quyết định thăng hạng tầng tham chiếu CBGR | `verum analyze --escape` | Hiển thị những tham chiếu `&T` nào được thăng hạng từ `Ref` lên `RefChecked` |

## Bản đồ mã lệnh (opcode) {#opcode-map}

VBC khai báo **249 mã lệnh chính** và **973 mã lệnh con** trong **20 bảng mở rộng** (`crates/verum_vbc/src/instruction.rs`).
Các con số này bao gồm cả những mục dành riêng.

Byte `0x82` được dành riêng trong bảng mã lệnh chính. Một ô trong bộ nhớ đệm không thể xác định hàm cần gọi.

| Dải mã         | Nhóm lệnh                   | Các mã lệnh tiêu biểu |
|----------------|-----------------------------|------------------------|
| 0x00 – 0x0F    | Nạp / di chuyển / chuyển đổi | `Mov`, `LoadK`, `LoadI`, `LoadF`, `LoadTrue`, `LoadSmallI`, `Nop`, `CvtIF`, `CvtFI`, `CvtIC` |
| 0x10 – 0x1F    | Số học số nguyên & mở rộng  | `AddI`, `SubI`, `MulI`, `DivI`, `ModI`, `NegI`, `AbsI`, `PowI`, `Inc`, `Dec`, `CvtToI`, `UDivI`, `UModI`, `Extended` (0x1F) |
| 0x20 – 0x2F    | Số học dấu phẩy động & mở rộng | `AddF`, `SubF`, `MulF`, `DivF`, `NegF`, `PowF`, `MathExtended` (0x29), `SimdExtended` (0x2A), `CharExtended` (0x2B) |
| 0x30 – 0x3F    | Thao tác bit + số học tổng quát | `Band`, `Bor`, `Bxor`, `Bnot`, `Shl`, `Shr`, `Ushr`, `AddG`, `SubG`, `MulG`, `DivG` |
| 0x40 – 0x4F    | So sánh                     | `EqI`/`NeI`/`LtI`/`LeI`/`GtI`/`GeI`, `EqF`/`NeF`/`LtF`/`LeF`/`GtF`/`GeF`, `EqG`, `CmpG`, `EqRef`, `CmpExtended` (0x4F) |
| 0x50 – 0x5F    | Luồng điều khiển            | `Jmp`, `JmpIf`, `JmpNot`, `JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`, `Ret`, `RetV`, `Call`, `TailCall`, `CallM`, `CallClosure`, `CallR` |
| 0x60 – 0x6F    | Đối tượng / tập hợp         | `New`, `NewG`, `GetF`, `SetF`, `GetE`, `SetE`, `Len`, `NewArray`, `NewList`, `ListPush`, `ListPop`, `NewMap`, `MapGet`, `MapSet`, `MapContains`, `Clone` |
| **0x70 – 0x77**| **Tham chiếu CBGR**         | **`Ref`, `RefMut`, `Deref`, `DerefMut`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`** |
| 0x78 – 0x7F    | CBGR / văn bản / tham chiếu có kiểu | `CbgrExtended` (0x78), `TextExtended` (0x79), `RefLocal` (0x7A), `RefObj` (0x7B), `RefCheckedMut` (0x7C), `RefUnsafeMut` (0x7D) |
| 0x80 – 0x8F    | Điều phối tổng quát         | `CallG`, `CallV`, `MakeVariant`, `SetVariantData`, `GetVariantData`, `GetTag`, `NewClosure`, `GetVariantDataRef`, `TypeOf`, `MakePi`, `MakeSigma`, `MakeWitness` |
| 0x90 – 0x9F    | Khớp mẫu & logic            | `IsVar`, `AsVar`, `Unpack`, `Pack`, `Switch`, `MatchGuard`, `And`, `Or`, `Xor`, `Not`, `IsType` |
| 0xA0 – 0xAF    | Bất đồng bộ / đồng thời có cấu trúc | `Spawn`, `Await`, `Yield`, `Select`, `Join`, `FutureReady`, `FutureGet`, `AsyncNext`, `NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error`, `AsyncYield` |
| 0xB0 – 0xBF    | Ngữ cảnh / quyền năng / meta | `CtxGet`, `CtxProvide`, `CtxEnd`, `PushContext`, `PopContext`, `Attenuate`, `HasCapability`, `RequireCapability`, `MetaEval`, `MetaQuote`, `MetaSplice`, `MetaReflect`, `FfiExtended` (0xBC), `ArithExtended` (0xBD), `LogExtended` (0xBE), `MemExtended` (0xBF) |
| 0xC0 – 0xCF    | Lặp / văn bản / tập hợp     | `IterNew`, `IterNext`, `GenCreate`, `GenNext`, `GenHasNext`, `ToString`, `Concat`, `NewSet`, `SetInsert`, `SetContains`, `SetRemove`, `CharToStr`, `NewRange`, `NewDeque`, `Push`, `Pop` |
| 0xD0 – 0xDF    | Ngoại lệ / hợp đồng / cubical / kênh | `Throw`, `TryBegin`, `TryEnd`, `GetException`, `Spec`, `Guard`, `Assert`, `Panic`, `Unreachable`, `DebugPrint`, `Requires`, `Ensures`, `Invariant`, `NewChannel`, **`CubicalExtended` (0xDE)**, `DebugDF` (0xDF) |
| 0xE0 – 0xEF    | Lời gọi hệ thống / nguyên tử / vi phân tự động | `SyscallLinux`, `Mmap`, `Munmap`, `AtomicLoad`, `AtomicStore`, `AtomicCas`, `AtomicFence`, `IoSubmit`, `IoPoll`, `TlsGet`, `TlsSet`, `GradBegin`, `GradEnd`, `GradCheckpoint`, `GradAccumulate`, `GradStop` |
| 0xF0 – 0xF3    | Hệ thống / thời gian / Mach / đồng bộ | `TimeExtended` (0xF0), `SysExtended` (0xF1), `MachExtended` (0xF2), `SyncExtended` (0xF3) |
| 0xF8 – 0xFD    | GPU / tensor / ML           | `GpuExtended` (0xF8), `GpuSync` (0xF9), `GpuMemcpy` (0xFA), `GpuAlloc` (0xFB), `TensorExtended` (0xFC), `MlExtended` (0xFD) |

Các khe mã lệnh `0xF4–0xF7` và `0xFE–0xFF` chưa được gán. Các mã lệnh
tensor cấp cao kế thừa trước đây đã được hợp nhất vào `TensorExtended`
(`0xFC`), giải phóng dải `0xF0–0xF3` cho các phần mở rộng về thời gian
nền tảng, hệ điều hành/runtime, Mach VM và đồng bộ hóa.

### Các bảng mã lệnh mở rộng {#extended-opcode-tables}

Các mã lệnh tiền tố chính điều phối vào các bảng mã lệnh con byte thứ
hai:

- **`TimeExtended` (0xF0)** — đồng hồ đơn điệu (monotonic), thời gian
  thực (realtime), đơn điệu thô (raw-monotonic), đồng hồ CPU của luồng/tiến
  trình, ngủ theo nano-giây/mili-giây, và `Rdtscp` (`TimeSubOpcode`, 8
  phép toán).
- **`SysExtended` (0xF1)** — PID/TID, `Mmap`/`Munmap`/`Madvise`, entropy
  và RNG, theo dõi tín hiệu Linux, truy vấn tầng thực thi, khung dấu vết
  ngăn xếp (backtrace frames), biến môi trường/argv, thao tác khe ngữ
  cảnh, và chờ sẵn sàng I/O (`SysSubOpcode`, 32 phép toán).
- **`MachExtended` (0xF2)** — Darwin Mach VM (`VmAllocate`,
  `VmDeallocate`, `VmProtect`), semaphore Mach, chuỗi lỗi, và
  `SleepUntil` (`MachSubOpcode`, 9 phép toán).
- **`SyncExtended` (0xF3)** — chờ/đánh thức futex, spinlock,
  park/unpark, waitgroup, phép toán đọc-sửa-ghi nguyên tử (RMW), rào
  chắn luồng/trình biên dịch, và truy cập khe TLS (`SyncSubOpcode`, 23
  phép toán).
- **`TensorExtended` (0xFC)** — không gian tên lệnh tensor thống nhất
  được hỗ trợ bởi `TensorSubOpcode` (152 phép toán: nhân ma trận, nhân
  ma trận theo lô, tích chập, einsum, softmax, chuẩn hóa tầng, chuẩn
  hóa theo lô, phép thu gọn, lập chỉ mục, các trình trợ giúp regex/hình
  học) và bảng tràn `TensorExtSubOpcode` (17 phép toán: `RmsNorm`,
  `FlashAttention`, `Fft`, `Scatter`, các view liên tiếp, các hook
  quyền).
- **`GpuExtended` (0xF8)** — khởi chạy kernel, đồng bộ, sao chép bộ nhớ,
  quản lý luồng (stream) và sự kiện, cấp phát trên thiết bị
  (`GpuSubOpcode`, 97 phép toán).
- **`CubicalExtended` (0xDE)** — đường đi / khoảng / đồng đẳng đơn giá
  (univalence) (`CubicalSubOpcode`, 19 phép toán): `PathRefl`,
  `PathLambda`, `PathApp`, `PathSym`, `PathTrans`, `PathAp`,
  `Transport`, `Hcomp`, `IntervalI0`, `IntervalI1`, `IntervalMeet`,
  `IntervalJoin`, `IntervalRev`, `Ua`, `UaInv`, `EquivFwd`, `EquivBwd`, `GlueEmpty`, `Unglue`.
- **`SimdExtended` (0x2A)** — 67 phép toán SIMD bao gồm `VecSplat`,
  `VecLoad`, `VecAdd`, `VecFma`, `VecShuffle`, `VecReduce`, thu thập /
  phân tán (gather / scatter). Số lượng biến thể được ghim bởi bài kiểm
  tra hồi quy `simd_meta_count_pinned_at_sixty_seven` trên
  `SimdSubOpcode::ALL`.
- **`MathExtended` (0x29)**, **`LogExtended` (0xBE)**,
  **`FfiExtended` (0xBC)**, **`MemExtended` (0xBF)**, **`ArithExtended`
  (0xBD)**, **`CharExtended` (0x2B)**, **`TextExtended` (0x79)**,
  **`CbgrExtended` (0x78)**, **`CmpExtended` (0x4F)**,
  **`MlExtended` (0xFD)** — các phần mở rộng theo từng nhóm.
- **`Extended` (0x1F)** — byte mở rộng đa dụng dành cho các lệnh hạng
  nhất không thuộc riêng không gian tên của một nhóm nào
  (`ExtendedSubOpcode`, 109 phép toán). Định dạng truyền tải
  `[0x1F] [sub_op:u8] [operands...]`. Mã lệnh con `0x00` được dành
  riêng làm điểm neo tương thích tiến; bộ mã hóa không phát ra nó, còn
  bộ giải mã chấp nhận nó như một lệnh rỗng (no-op).

#### Tiền tố độ dài toán hạng mở rộng {#extended-operand-length-prefix}

Các nhóm có tiền tố độ dài bao gồm số học, FFI, bộ nhớ, CBGR, tensor
và các phép toán GPU. Bố cục truyền tải của chúng là:

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [operand bytes]
```

Số đếm byte cho phép bộ giải mã cấu trúc xác định vị trí của lệnh tiếp
theo ngay cả khi nó chỉ cần sao chép phần tải trọng. Mã lệnh `Extended`
đa dụng sử dụng một định dạng khác, trong đó mã lệnh con xác định trực
tiếp các toán hạng.

Tại thời điểm thực thi, mỗi toán hạng thanh ghi, số nguyên và dấu phẩy
động phải nằm gọn bên trong hàm hiện tại. Một toán hạng bị cắt cụt sẽ
gây ra lỗi `InvalidBytecode` tại bộ đếm chương trình bắt đầu của nó,
ngay cả khi có một hàm khác nằm nối tiếp ngay sau trong mô-đun.

### Các mã lệnh lát cắt (`CbgrExtended` 0x00–0x0A) {#slice-opcodes-cbgrextended-0x00-0x0a}

Lát cắt (slice) trong VBC là các giá trị `FatRef` mang siêu dữ liệu
`(ptr, len, elem_size)` trong trường `reserved` (`0 = NaN-boxed Value`,
`1/2/4/8 = bước nhảy số nguyên thô`, `0x84/0x88 = số thực đóng gói`).
Các mã lệnh con tương ứng:

| Mã lệnh con        | Mã    | Định dạng                                | Ghi chú |
|--------------------|-------|------------------------------------------|---------|
| `RefSlice`         | 0x00  | `dst, src, start, len`                   | Tham chiếu con từ một mảng/danh sách; suy ra bước nhảy từ `ObjectHeader` nguồn. |
| `RefInterior`      | 0x01  | `dst, base, field_offset:u32`            | Tham chiếu nội tại trường struct. |
| `RefArrayElement`  | 0x02  | `dst, base, index`                       | Tham chiếu phần tử mảng. |
| `RefTrait`         | 0x03  | `dst, src, vtable_id:u32`                | Con trỏ béo của đối tượng trait. |
| `Unslice`          | 0x04  | `dst, slice_ref`                         | Trích xuất con trỏ thô. |
| `SliceLen`         | 0x05  | `dst, slice_ref`                         | Đọc `metadata` từ `FatRef`. |
| `SliceGet`         | 0x06  | `dst, slice_ref, index`                  | Nhận biết bước nhảy (tôn trọng `reserved`). |
| `SliceGetUnchecked`| 0x07  | `dst, slice_ref, index`                  | Tương tự, không kiểm tra biên. |
| `SliceSubslice`    | 0x08  | `dst, src, start, end`                   | Tạo lát cắt con có nhận biết bước nhảy. |
| `SliceSplitAt`     | 0x09  | `dst1, dst2, src, mid`                   | Hai `FatRef` `[0..mid)` / `[mid..len)`. |
| `RefSliceRaw`      | 0x0A  | `dst, ptr, len, stride:u8`               | Tạo một `FatRef` bắt đầu tại con trỏ thô với bước nhảy phần tử được chỉ định (1, 2, 4 hoặc 8 byte). |

`TextSubOpcode::AsBytes` (`0x34`, thuộc `TextExtended` 0x79) là đích
điều phối cho `text.as_bytes()` bất kể giá trị là chuỗi nhỏ đóng gói
NaN (NaN-boxed small string) hay `Text` được cấp phát trên heap. Nó hiện
thực hóa một `FatRef` lát cắt byte với `elem_size = 1`, sao chép sáu
byte nội tuyến của chuỗi nhỏ vào một bộ đệm heap mới để tham chiếu trả
về có một địa chỉ ổn định.

Các bảng lớn nhất là `TensorSubOpcode` (152), `ExtendedSubOpcode` (109),
`GpuSubOpcode` (97), `MathSubOpcode` (84), `MlSubOpcode` (70),
`MemSubOpcode` (67), `SimdSubOpcode` (67), `ArithSubOpcode` (64), và
`CbgrSubOpcode` (60).

## Định dạng mô-đun {#module-format}

Một mô-đun VBC có bố cục tự mô tả:

```
header:
  magic:        "VBC1"
  version:      (major, minor)
  flags:        bitfield
  module_name_offset: string-table offset
string_table:   unique UTF-8 strings, with the empty string at offset 0
type_table:     list of interned types
const_table:    list of interned constants
function_table: list of function definitions
  each function:
    name, signature, local types, bytecode, debug info
proof_certificates:  optional — for @verify(certified)
metadata:            module-level attributes
```

Mã byte mô-đun hỗ trợ nén LZ4 và Zstd. Quá trình nạp dựng lên các bảng
và mã byte đã giải mã; định dạng này không cam kết giải tuần tự hóa
không sao chép (zero-copy deserialisation).

### Tính tương thích kho lưu trữ và phạm vi hiển thị trường {#archive-compatibility-and-field-visibility}

Định dạng mô-đun nhị phân VBC hiện tại là **`2.157`** (`VERSION_MAJOR = 2`,
`VERSION_MINOR = 157` trong `crates/verum_vbc/src/format.rs`). Vỏ chứa
kho lưu trữ `.vbca` bên ngoài mang phiên bản riêng của nó, **`1.2`**
(`ARCHIVE_VERSION_MAJOR = 1`, `ARCHIVE_VERSION_MINOR = 2` trong
`crates/verum_vbc/src/archive.rs`), bổ sung các trang dải byte hằng
số/kiểu dùng chung đã nén (`ArchiveFlags::SHARED_BASE`, được giải mã qua
`crates/verum_vbc/src/archive/compact.rs`) với các chuỗi delta dự đoán
byte khả nghịch để các mô-đun trong một kho lưu trữ tái sử dụng các
tiền tố bảng chung mà không lưu trữ lại các byte giống hệt nhau.

Các tệp phụ siêu dữ liệu của trình biên dịch sử dụng định dạng
**`VRMETA2`** phân mảnh, nạp theo nhu cầu (`b"VRMETA2\0"`, lược đồ
**v51**, `CORE_METADATA_VERSION = 51` trong
`crates/verum_types/src/core_metadata.rs` và `core_metadata_index.rs`).
Phần tiêu đề 64 byte cung cấp giá trị băm nội dung BLAKE3 O(1), theo
sau là một thư mục siêu dữ liệu nén zstd và các mảnh (shard) zstd theo
từng mô-đun được xác minh bằng hàm băm BLAKE3 riêng của từng mảnh và
được giải mã lười ở lần truy cập đầu tiên. Các bộ nhớ đệm siêu dữ liệu
có phiên bản lược đồ không khớp với trình biên dịch đang dùng sẽ bị từ
chối và phải được tạo lại từ mã nguồn.

Độ lệch chuỗi bằng không luôn định danh chuỗi rỗng. Các tên khác rỗng
có các độ lệch phân biệt; tiêu đề mô-đun định danh tên của nó thông qua
`module_name_offset`. Các mục chuỗi có độ lệch byte duy nhất và liên
tiếp. Quá trình nạp sẽ từ chối các bảng thiếu mục chuỗi rỗng, có chuỗi
trùng lặp hoặc độ lệch không nhất quán, thay vì phỏng đoán xem một độ
lệch dự định đặt tên cho khai báo nào. Hãy dựng lại các kho lưu trữ bị
ảnh hưởng từ mã nguồn bằng bộ công cụ hiện tại; việc thay đổi tiêu đề
phiên bản không thể sửa chữa các định danh mơ hồ.

Kể từ VBC 2.25, các bộ mô tả trường mang đầy đủ phạm vi hiển thị đã
khai báo, bao gồm các giới hạn đối với phạm vi cog hoặc mô-đun. Các
mô-đun trước VBC 2.25 giải mã mà không có chính sách khai báo này; một
chính sách bị thiếu vẫn được coi là không xác định vì cờ hiển thị thô
cũ hơn không thể tái tạo lại nó. Do đó, việc vượt qua kiểm tra tương
thích định dạng không thiết lập được chính sách truy cập trường mà trình
biên dịch cần.

Nếu trình biên dịch báo cáo phạm vi hiển thị đã lưu trữ hoặc khai báo
không xác định và yêu cầu dựng lại cog khai báo, hãy dựng lại cog đó
từ mã nguồn bằng bộ công cụ hiện tại với lệnh
[`verum cog precompile`](/vi/docs/reference/cli-commands#verum-cog-precompile).
Việc dựng lại bảo toàn các chính sách khai báo của mã nguồn trong kho
lưu trữ mới; việc thay đổi tiêu đề phiên bản của kho lưu trữ không cung
cấp được siêu dữ liệu bị thiếu.

### Khai báo khả gọi và môi trường {#callable-declarations-and-environments}

Siêu dữ liệu mã nguồn phân biệt yêu cầu khả gọi `F: fn(A) -> B` với
phương trình kiểu chính xác `where F = fn(A) -> B`. Một yêu cầu khả gọi
kiểm tra xem một đối số có thỏa mãn hợp đồng gọi đã khai báo hay không;
nó không thay thế danh tính của đối số đó bằng chữ ký hàm. VBC bảo toàn
sự phân biệt này trong các khai báo hàm, kiểu và triển khai được giữ
lại (được đưa vào từ VBC 2.64 và tiếp tục duy trì trong 2.155). Các
vật mang cũ hơn không thể thiết lập sự phân biệt này sẽ bị từ chối; các
khai báo độc lập, không mơ hồ không đòi hỏi biểu diễn mã nguồn mới hơn
đó.

Việc tạo bao đóng (closure) mang theo các kiểu bắt giữ (capture types)
đã khai báo, các đối số kiểu theo phạm vi từ vựng và một hợp đồng sở
hữu môi trường tường minh (được thêm vào trong VBC 2.63). Chỉ riêng
chữ ký hàm không thiết lập được ai sở hữu các biến bắt giữ của nó.
Trình thông dịch sao chép các biến bắt giữ bất biến thông qua giao dịch
sao chép có kiểu dùng chung và giữ lại môi trường kết quả qua các bản
sao khả gọi; chủ sở hữu cuối cùng sẽ hủy các biến bắt giữ của nó. Bằng
chứng bị thiếu, không nhất quán hoặc không được hỗ trợ sẽ dẫn đến từ
chối. Xem [bao đóng](/vi/docs/language/functions#closures) để biết các
ranh giới đối với biên dịch gốc và bắt giữ khả biến.

### Kiểu hàm đa hình có phạm vi {#scoped-polymorphic-function-types}

Các tham số kiểu bậc 2 có phạm vi từ vựng tường minh. Dưới một bộ ràng
buộc đưa vào `N` tham số, các ID nhỏ hơn `N` trỏ tới các tham số cục
bộ; ID `N + k` trỏ tới tham số `k` của phạm vi bao ngoài. Các bộ ràng
buộc lồng nhau áp dụng cùng quy tắc. Phép thế bảo toàn các tham số được
lượng hóa cục bộ và dịch chuyển các tham số tự do khi đi qua một bộ
ràng buộc, sao cho một kiểu bên ngoài không thể bắt giữ một kiểu cục bộ.

Kể từ VBC 2.35, thẻ kiểu `0x0C` mã hóa biểu diễn này trong cả chữ ký
mô-đun và toán hạng lệnh. Các thẻ bậc 2 trước đó, `0x09` trong bảng
mô-đun và `0x08` trong lệnh, bị từ chối vì chúng không phân biệt các
phạm vi này. Việc thay đổi tiêu đề không thể sửa chữa sự phân biệt bị
thiếu: hãy dựng lại cog và các tạo phẩm thư viện chuẩn từ mã nguồn bằng
trình biên dịch tương ứng. Các mã hóa kiểu kế thừa khác được hỗ trợ vẫn
giữ nguyên ý nghĩa của chúng.

Các vật mang kiểu JSON sử dụng `ScopedRank2Function`; tên cũ
`Rank2Function` bị từ chối. Các mã hóa serde nhị phân không có phiên bản
không thể phân biệt hai ý nghĩa và bị từ chối đối với các kiểu bậc 2.
Các công cụ nhị phân phải sử dụng codec VBC có phiên bản. Dấu niêm phong
chữ ký sử dụng mã nguồn cũng sử dụng mã hóa kiểu chuẩn tắc đó và một
miền băm dành riêng; một dấu niêm phong cũ hơn không thể ủy quyền cho
ngữ nghĩa phạm vi đã thay đổi.

### Sự hiện diện của phần thân mã nguồn {#source-body-presence}

Kể từ VBC 2.24, các bộ mô tả hàm sử dụng bit cờ thứ 3 để ghi nhận liệu
khai báo mã nguồn có phần thân hay không. Một khối rỗng được tính là có
phần thân; một khai báo chuyển tiếp (forward declaration) thì không.
Các bộ mô tả tổng hợp và các mô-đun từ các phiên bản định dạng cũ hơn
không thiết lập được sự thật này. Trình đọc không suy luận điều đó từ mã
byte khác rỗng: một khai báo chuyển tiếp có thể chứa một lệnh trả về
được sinh ra.

Quá trình nạp kho lưu trữ bảo toàn thông tin này phục vụ việc chọn
phương thức số học. Nó xác định một phần thân mã nguồn đã khai báo, mà
không thiết lập vùng lưu trữ trả về, hành vi sở hữu hay tính đúng đắn
của nó. Xem
[điều phối phương thức số học](/vi/docs/stdlib/base#method-dispatch-surface).

## Ranh giới tin cậy khi nạp mô-đun {#module-load-trust-boundary}

Việc nạp một mô-đun `.vbc` đi qua một ranh giới tin cậy: các byte có
thể đến từ chính trình biên dịch của tiến trình này (đáng tin cậy) hoặc
từ đĩa, mạng, hay một kho lưu trữ cog dùng chung (không đáng tin cậy).
Runtime cung cấp **hai tầng nạp** để mỗi vị trí gọi khai báo tường
minh giả định tin cậy của mình.

### Nạp nới lỏng (nguồn đáng tin cậy) {#lenient-load-trusted-source}

Tầng nới lỏng chỉ thực hiện giải mã cấu trúc + kiểm tra cờ "có thể
thông dịch không?" của V-LLSI, không làm gì thêm. Hãy dùng tầng này khi
mã byte đến từ trình biên dịch đang chạy ngay lúc đó — ví dụ, sau khi
`verum run` dựng một chương trình trong tiến trình và chuyển thẳng mã
byte vừa phát ra cho trình thông dịch. Việc chạy trình xác thực trên mã
byte mà nguồn gốc đã được tin cậy sẽ là công việc dư thừa.

### Nạp có xác thực (nguồn không đáng tin cậy) {#validated-load-untrusted-source}

Tầng có xác thực chạy bốn lượt kiểm tra trước khi mô-đun được phép thực
thi:

1. **Giải mã cấu trúc** — giống như tầng nới lỏng.
2. **Xác minh hàm băm nội dung.** Phần tiêu đề mang một dấu vân tay
   BLAKE3 tính trên các byte sau tiêu đề. Tại thời điểm nạp, runtime
   tính lại dấu vân tay và từ chối mọi sự không khớp. Điều này phát hiện
   mọi hành vi sửa đổi dù chỉ một bit trên tạo phẩm trên đĩa. Phép kiểm
   tra chạy **trước khi giải nén**, vì hàm băm bao phủ các byte thô
   trên đường truyền — hành vi giả mạo bị bắt trước khi phải trả chi
   phí giải nén.
3. **Xác minh hàm băm phụ thuộc.** Một dấu vân tay độc lập của đồ thị
   phụ thuộc phân phối cog (một giá trị BLAKE3 tính trên các hàm băm
   phụ thuộc nối tiếp nhau). Cho phép bộ nhớ đệm bản dựng, trình kiểm tra
   khả năng tái tạo, hoặc trình phân giải cog so sánh cây phụ thuộc của
   hai mô-đun trong `O(1)` mà không cần duyệt toàn bộ bảng phụ thuộc.
4. **Xác thực mã byte theo từng lệnh.** Duyệt mã byte của mọi hàm và
   từ chối:
   - Các tham chiếu hàm nằm ngoài phạm vi trong `Call` / `TailCall` /
     `CallG` / `NewClosure`.
   - **Không khớp số lượng đối số (call-arity)** — số lượng đối số tại
     mỗi vị trí gọi phải khớp với số lượng tham số đã khai báo của đích
     gọi.
   - Các tham chiếu thanh ghi vượt quá kích thước tệp thanh ghi đã khai
     báo của hàm.
   - Các độ lệch rẽ nhánh (`Jmp` / `JmpIf` / `JmpNot` / `JmpCmp` /
     `Switch` / `TryBegin`) rơi ra ngoài vùng mã byte của hàm, hoặc đáp
     xuống giữa một lệnh trong luồng toán hạng của lệnh khác.
   - Các tham chiếu nằm ngoài phạm vi tới bể hằng số (constant pool),
     bảng chuỗi, hoặc bảng kiểu.
   - Lỗi giải mã giữa chừng (số lượng byte mã byte của một hàm quá nhỏ
     so với chuỗi lệnh đã mã hóa).

Khi trình xác thực tìm thấy nhiều khiếm khuyết, chẩn đoán được kết
xuất thành một danh sách đánh số — đầy đủ chi tiết điều tra thay vì
chỉ là một bản tóm tắt đếm số lượng.

Hãy sử dụng tầng có xác thực bất cứ khi nào mã byte đến từ nơi nào đó
khác ngoài trình biên dịch trong tiến trình này: các kho lưu trữ nạp từ
đĩa, các mô-đun kéo từ registry cog, các tệp truyền qua dòng lệnh, mã
byte nạp qua mạng, hoặc các mô-đun chia sẻ qua IPC. Chi phí là `O(N)`
theo tổng số byte (hàm băm) + `O(M)` theo số lượng lệnh, chỉ trả một
lần khi nạp. Quá trình thực thi kiểm tra từng toán hạng đối chiếu với
hàm đang hoạt động.

### Các cơ chế phòng vệ ở tầng mã hóa {#encoding-layer-defenses}

Bốn lượt nạp có xác thực ở trên vận hành trên các byte đã được giải mã.
Các cơ chế phòng vệ bổ sung nằm sâu hơn một tầng — ngay tại bộ giải mã
byte và trình đọc kho lưu trữ:

#### Số nguyên độ dài biến thiên toàn chiều rộng {#full-width-variable-length-integers}

Một số nguyên VBC không dấu sử dụng tối đa mười byte. Mỗi byte trong
chín byte đầu tiên đóng góp bảy bit tải trọng. Nếu có byte thứ mười,
các giá trị hợp lệ duy nhất của nó là `0x00` và `0x01`. Tải trọng lớn
hơn sẽ vượt quá 64 bit, và một bit tiếp tục sẽ đòi hỏi byte thứ mười
một. Chín byte `0xff` theo sau bởi `0x01` mã hóa `u64::MAX`. Chính
những byte đó mã hóa `i64::MIN` khi lệnh yêu cầu một số nguyên có dấu
ZigZag.

Kho lưu trữ và trình thông dịch thực thi quy tắc độ rộng này. Các giá
trị ngắn vẫn có thể có các mã hóa dài hơn (ví dụ, cả `00` và `80 00`
đều giải mã thành không). Các hệ thống cần một biểu diễn byte duy nhất
nên sử dụng dạng ngắn nhất của bộ mã hóa.

#### Cơ chế bảo vệ cấp phát với kích thước thù địch {#hostile-size-allocation-guards}

Các trình xử lý điều phối của trình thông dịch dựng một `Layout` cấp
phát từ các toán hạng mã byte (`CbgrAlloc` trong `ffi_extended.rs`;
`GpuAlloc`, `MallocManaged`, `GpuMemAlloc`, `Free` trong `gpu.rs`) xử lý
các kích thước thù địch gần `isize::MAX` mà không gây hoảng loạn
(panic) hoặc âm thầm hạ cấp xuống một layout nhỏ hơn:

- **Các đường dẫn cấp phát** trả về con trỏ null khi tạo layout thất
  bại (hợp đồng lỗi cấp phát tiêu chuẩn).
- **Các đường dẫn giải phóng** từ chối gọi `dealloc` với một layout
  không khớp, chuyển về phương án an toàn nếu việc tái tạo layout thất
  bại.

#### Giới hạn khuếch đại bộ nhớ ở cấp kho lưu trữ {#archive-memory-amplification-bounds}

Một kho lưu trữ `.vbca` đã biên dịch trên đĩa là một thư mục chứa các
mục mô-đun; tiêu đề mang `module_count`, và mỗi mục chỉ mục khai báo
`name_len`, `dep_count`, và `data_size`. Nếu không có giới hạn, các
kích thước do kẻ tấn công kiểm soát này có thể biến một tiêu đề thù địch
32 byte thành yêu cầu cấp phát nhiều terabyte trước khi phần tải trọng
được đọc.

[`verum cog precompile`](/vi/docs/reference/cli-commands#verum-cog-precompile)
tạo ra các kho lưu trữ `.vbca` đã biên dịch.
[`verum package publish`](/vi/docs/tooling/cog-packages#source-archive)
gửi các tệp tarball mã nguồn nén sử dụng một định dạng xuất bản riêng
biệt.

Trình giải tuần tự hóa thực thi các cận trên kiến trúc **trước bất kỳ
phép cấp phát nào** (`crates/verum_vbc/src/archive.rs`):

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — các kho lưu trữ vượt quá số
  lượng mô-đun này, bao gồm một tiêu đề khai báo `u32::MAX`, bị từ chối
  ngay tại cổng tiêu đề.
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — tên mô-đun là các đường dẫn
  phân tách bằng dấu chấm; 16 KB chứa được khoảng 1.000 phân đoạn.
- **`MAX_DEPS_PER_MODULE     = 4 096`** — từ chối số lượng phụ thuộc
  trên mỗi mô-đun phi thực tế.
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — mã byte của một mô-đun đơn lẻ
  vượt quá 1 GB sẽ bị từ chối.

Mỗi lỗi từ chối nêu rõ tên trường vi phạm để phân loại xử lý ngay lập
tức.

#### Giới hạn khuếch đại bộ nhớ ở cấp bảng mô-đun {#module-table-memory-amplification-bounds}

Trình giải tuần tự hóa theo từng mô-đun thực thi cùng loại phòng vệ ở
tầng dưới một lớp (`crates/verum_vbc/src/deserialize.rs`): tiêu đề mô-đun
khai báo bốn trường `*_count` — `type_table_count`,
`function_table_count`, `constant_pool_count`, và
`specialization_table_count` — mỗi trường được chặn tối đa ở
**`1 048 576`** (`MAX_*_ENTRIES = 1 << 20`) trước khi bất kỳ bộ đệm bảng
nào được cấp phát. Các vi phạm trả về lỗi định kiểu
`TableTooLarge { field, count, max }`.

#### Giới hạn khuếch đại bộ nhớ ở cấp bộ mô tả {#descriptor-level-memory-amplification-bounds}

Mỗi bộ mô tả kiểu, hàm và chuyên biệt hóa mang các số đếm mã hóa varint
được chặn giới hạn trước khi bất kỳ tập hợp cấp bộ mô tả nào được cấp
phát:

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR     = 64`** — khớp với giới hạn
  đệ quy của front-end.
- **`MAX_FIELDS_PER_DESCRIPTOR          = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL      = 4 096`**
- **`MAX_ASSOC_TYPES_PER_PROTOCOL_IMPL  = 256`**

Các số đếm lồng nhau trên mỗi tham số, mỗi biến thể và mỗi tham chiếu
kiểu mang các giới hạn chặt chẽ hơn:

- **`MAX_BOUNDS_PER_TYPE_PARAM       = 64`** — ràng buộc giao thức trên
  một tham số kiểu (`fn f<T: P + Q>`).
- **`MAX_FIELDS_PER_VARIANT          = 1 024`** — các trường struct trên
  mỗi biến thể (`Some { a, b, c }`).
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — số lượng đối số khởi tạo
  tổng quát (`MyType<Int, Text, …>`).
- **`MAX_FN_TYPE_REF_PARAMS          = 256`** — số lượng tham số chữ ký
  kiểu hàm.
- **`MAX_FN_TYPE_REF_CONTEXTS        = 32`** — danh sách ngữ cảnh của
  kiểu hàm (`using [Logger, Database, …]`).

#### Giới hạn phân đoạn mã byte {#bytecode-section-bounds}

Các phân đoạn mã byte nén giới hạn `uncompressed_size` trước khi cấp
phát cho giải nén:

- **`MAX_DECOMPRESSED_BYTECODE_BYTES = 1 GB`** — từ chối các tiêu đề độ
  dài bị thổi phồng trước khi đặt trước bộ đệm giải nén.

Các phân đoạn mã byte có kích thước bằng không bị từ chối ngay tại đầu
vào và số học độ lệch phân đoạn luôn sử dụng phép cộng có kiểm tra tràn.

### Bề mặt triển khai (Rust) {#implementation-surface-rust}

Ranh giới tin cậy được phơi bày trên crate `verum_vbc` dưới dạng các cặp
nới lỏng/có xác thực (`deserialize_module` /
`deserialize_module_validated` và `Interpreter::try_new` /
`try_new_validated`), trong khi `VbcArchive::load_module` gọi vô điều
kiện `deserialize_archive_member_validated`. Lỗi xác thực xuất hiện dưới
dạng `InterpreterError::ValidationFailed { module_name, reason }`, trong
đó `reason` mang danh sách khiếm khuyết đã kết xuất.

### Xác thực tại thời điểm sinh mã {#codegen-time-validation}

Ngoài việc xác thực tại thời điểm nạp, pipeline sinh mã cũng chạy cùng
trình xác thực cấu trúc đó trên mọi mô-đun vừa dựng xong trước khi trả
về cho bên gọi. Cổng kiểm soát là `CodegenConfig.validate`, mặc định là
`true` để các bản dựng sản xuất luôn có lưới an toàn:

| Trường | Mặc định | Chức năng |
|--------|----------|-----------|
| `validate` | `true` | Sau khi `build_module()` dựng `VbcModule` cuối cùng từ trạng thái sinh mã tích lũy, `finalize_module` gọi `validate::validate_module(&module)` (chế độ nghiêm ngặt). Các lỗi xác thực xuất hiện dưới dạng `CodegenError::internal` kèm theo tên mô-đun và chẩn đoán nền tảng được nhúng trong thông báo. |

Chỉ tắt qua `config.validate = false` khi bên gọi đã xác thực ở thượng
nguồn (ví dụ, một lần dựng lại tăng dần tái sử dụng một mô-đun đã được
xác thực trước đó). Trình xác thực chạy trong `O(module-size)`.

## Trình thông dịch {#interpreter}

Trình thông dịch mã byte (`verum_vbc::interpreter`) điều phối thông qua
một bảng được chia thành **89 tệp trình xử lý** dưới
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/` (75 tệp cấp
cao nhất bao gồm `mod.rs`, cộng với 14 tệp lồng nhau trong
`arith_extended/`, `extended/`, `memory_collections/`, `scalar_leaf/`, và
`scalar_run/`), được nhóm theo họ lệnh:

- `cbgr.rs` + `cbgr_helpers.rs` — `Ref` / `Deref` / kiểm tra tầng và
  `CbgrExtended` (`0x78`).
- `cubical.rs` — các mã lệnh con `0xDE` (được xóa khi sinh mã AOT; thực
  thi trực tiếp trong trình thông dịch / REPL).
- `time_extended.rs`, `sys_extended.rs`, `mach_extended.rs`,
  `sync_extended.rs` — các mã lệnh con `0xF0–0xF3` về định thời, hệ
  điều hành/runtime, Mach VM, và đồng bộ hóa.
- `tensor_extended.rs` — các mã lệnh con tensor thống nhất `0xFC`
  (`TensorSubOpcode` và `TensorExtSubOpcode`).
- `ml_extended.rs` — các mã lệnh con ML `0xFD`.
- `gpu.rs` — điều phối GPU `0xF8–0xFB` (được thực thi qua trình mô
  phỏng CPU trong trình thông dịch).
- `method_dispatch.rs` + `object_dispatch.rs` — phân giải phương thức
  giao thức và đối tượng.
- `async_nursery.rs` + `async_runtime.rs` — đồng thời có cấu trúc
  `0xA0–0xAF`.
- `context.rs` + `ctx_runtime.rs` — ngăn xếp quyền năng và ngữ cảnh
  `0xB0–0xB7`.
- `meta.rs` — phản chiếu (reflection) và trích dẫn (quoting) tại thời
  điểm biên dịch `0xB8–0xBB`.
- Các trình xử lý theo từng nhóm còn lại bao phủ số học số nguyên/số
  thực/tổng quát, phép toán bit, so sánh, luồng điều khiển, lời gọi, sao
  chép/giữ lại có kiểu, tập hợp (`list_storage.rs`, `deque_storage.rs`,
  `text_storage.rs`), trình lặp, trình sinh, ngoại lệ, cầu nối runtime
  cho tệp/mạng/tiến trình/stdio/môi trường/đường dẫn, và SIMD.

Trạng thái thực thi nằm trong `interpreter::state` — một tệp thanh ghi,
một ngăn xếp lời gọi, vùng nhớ heap CBGR, và ngăn xếp ngữ cảnh.

## Hạ tầng AOT (AOT lowering) {#aot-lowering}

`verum_codegen::llvm::vbc_lowering` duyệt qua VBC và phát ra LLVM IR
tương đương. Quá trình hạ tầng CBGR nhận biết tầng ánh xạ
`verum_vbc::types::CbgrTier` (`Tier0` / `Tier1` / `Tier2`) sang
`RefTier` (`Tier0` / `Tier1` / `Tier2`) dựa trên mã lệnh của tham chiếu
(`Ref` so với `RefChecked` so với `RefUnsafe`). Các mã lệnh khối lập
phương hạ tầng xuống phép đồng nhất / truyền thẳng (xóa bỏ chứng minh).

Các ràng buộc lời gọi mảng giữ lại quyền truy cập phần tử tổng quát cho
đến khi vùng lưu trữ vật lý được thiết lập. Hạ tầng LLVM suy ra vùng
lưu trữ đó từ bộ tạo thực thi được chọn, chứ không phải từ hình dạng
mảng đã khai báo hay cờ phần thân mã nguồn. Phân tích bị chặn của nó
phân biệt các kết quả dạng danh sách và dạng đóng gói và từ chối các
trường hợp tham số hoặc luồng điều khiển không được hỗ trợ; xem
[lưu trữ kết quả lời gọi mảng](/vi/docs/architecture/codegen#storage-of-array-call-results).

## Hạ tầng GPU (GPU lowering) {#gpu-lowering}

Các hàm `@device(gpu)` định tuyến qua `verum_codegen::mlir` thay vì
LLVM — các phép toán `TensorExtended` (`0xFC`) chẳng hạn như
`BatchMatmul`, `Conv`, và `FlashAttention` hạ tầng qua
`verum.tensor` → `linalg` → phương ngữ `gpu` → PTX / HSACO / SPIR-V /
Metal. Xem **[sinh mã → backend MLIR](/vi/docs/architecture/codegen#mlir-backend)**.

## Mã mang chứng minh (Proof-carrying code) {#proof-carrying-code}

Khi `@verify(certified)` được thiết lập, VBC bao gồm các chứng chỉ
chứng minh:

```
certificate:
  obligation:   SMT obligation hash
  proof_term:   serialised proof (size varies)
  verifier:     "backend-a" | "backend-b" | "portfolio" | "manual"
  signed_by:    build identity
```

Các bên tiêu thụ ở hạ nguồn có thể tin cậy chứng chỉ và bỏ qua bước xác
minh, kiểm tra lại chứng minh ngoại tuyến qua `verum_proof`, hoặc xác
minh lại bằng một lượt chạy bộ giải mới.

## Kiểm tra và phân tích {#inspection}

Tạo bản kết xuất VBC dễ đọc cho con người như một phần của bản dựng:

```bash
verum build --emit-vbc
```

Bản kết xuất được ghi bên cạnh tệp đầu vào dưới dạng `<input>.vbc.txt`
(`input.with_extension("vbc.txt")`). Để xem phân tích chi tiết theo từng
giai đoạn, hãy thêm `--timings`.

## Xem thêm {#see-also}

- **[Pipeline biên dịch](/vi/docs/architecture/compilation-pipeline)**
  — VBC được phát ra ở Giai đoạn 5.
- **[Sinh mã (Codegen)](/vi/docs/architecture/codegen)** — VBC → LLVM / MLIR.
- **[Các tầng thực thi](/vi/docs/architecture/runtime-tiers)** — thông
  dịch Tầng 0 so với AOT Tầng 1.
- **[Nội bộ CBGR](/vi/docs/architecture/cbgr-internals#vbc-tier-opcodes)**
  — chi tiết các mã lệnh 0x70–0x77 (và tham chiếu có kiểu 0x7A–0x7D).
