---
sidebar_position: 5
title: "Cơ chế bên trong CBGR"
description: "Tài liệu Verum: Cơ chế bên trong CBGR."
locale: "vi"
canonicalId: "architecture/cbgr-internals"
canonicalSha256: "f143a7102b3349dc"
slug: "/vi/docs/architecture/cbgr-internals"
---

# Cơ chế bên trong CBGR {#cbgr-internals}

Trang này trình bày bố cục runtime, trình tự kiểm tra hợp lệ và các
phân tích thăng hạng tại thời điểm biên dịch đứng sau CBGR (tham chiếu
thế hệ dựa trên quyền năng). Để xem mô hình hướng tới người dùng, hãy
tham khảo [Ngôn ngữ → CBGR](/vi/docs/language/cbgr).

## Bắt đầu nhanh {#quick-start}

Truyền tham chiếu mượn dùng chung được quản lý (`&SlotCounter`) và tham chiếu mượn khả biến (`&mut SlotCounter`) qua ranh giới hàm để quan sát trực tiếp ngữ nghĩa tham chiếu CBGR:

```verum
/// Managed CBGR reference (`&T`) and mutable borrow (`&mut T`) checked across function boundaries.
type SlotCounter is { value: Int };

fn read_count(c: &SlotCounter) -> Int {
    c.value
}

fn bump(c: &mut SlotCounter, delta: Int) {
    c.value = c.value + delta;
}

fn main() {
    let mut c = SlotCounter { value: 10 };
    bump(&mut c, 5);
    assert_eq(read_count(&c), 15);
    print(f"cbgr counter value={read_count(&c)}");
}
```

## Cấu trúc dữ liệu {#data-structures}

### AllocationHeader {#allocationheader}

Kích thước 32 byte, được chèn ngay trước mọi vùng dữ liệu heap được
CBGR theo dõi, căn lề 32 byte (**nửa dòng cache 64 byte** trên x86_64
và aarch64). Cả trình thông dịch Tầng 0 và runtime AOT Tầng 1 đều dùng
chung một bố cục chuẩn duy nhất này, được khai báo trong
`core/mem/header.vr` và cố định bởi các hằng số offset
`ALLOCATION_HEADER_*` trong `crates/verum_common/src/layout.rs`.

```verum
// core/mem/header.vr
@repr(C, align(32))
public type AllocationHeader is {
    size: UInt32,            // Offset  0 (4 B) — kích thước payload theo byte (không tính header)
    alignment: UInt16,       // Offset  4 (2 B) — căn lề người dùng yêu cầu (đã kiểm tra ≤ 4096)
    base_offset: UInt16,     // Offset  6 (2 B) — địa chỉ header − địa chỉ gốc malloc (phần đệm đầu)
    generation: UInt32,      // Offset  8 (4 B) — bộ đếm thế hệ CBGR (nguyên tử)
    epoch_and_caps: UInt32,  // Offset 12 (4 B) — đóng gói: epoch (16 bit thấp) + quyền năng (16 bit cao)
    type_id: UInt32,         // Offset 16 (4 B) — định danh kiểu tại runtime
    flags: UInt32,           // Offset 20 (4 B) — các cờ trạng thái cấp phát
    ref_count: UInt32,       // Offset 24 (4 B) — bộ đếm tham chiếu nguyên tử (bắt đầu từ 1)
    total: UInt32,           // Offset 28 (4 B) — toàn bộ vùng malloc (phần đệm đầu + 32 + kích thước người dùng)
};
```

`generation` (offset 8) và `epoch_and_caps` (offset 12) nằm liền kề
nhau trên ranh giới 8 byte để `load_generation_epoch_combined()` có thể
đọc cả hai trong một lệnh nạp nguyên tử `Acquire` 64-bit duy nhất trên
đường dẫn nóng (hot path). Quá trình giải phóng và thu hồi cập nhật
header với thứ tự bộ nhớ `Release`/`AcqRel` để đảm bảo khả năng nhìn
thấy cho các luồng đọc mà không cần thêm hàng rào bộ nhớ đầy đủ (full
fence).

### ThinRef\<T\> {#thinref}

Kích thước 16 byte (vừa trong hai thanh ghi 64-bit). Được dùng cho kiểu
`T` có kích thước xác định trên Tầng 0 (`&T`) và Tầng 1 (`&checked T`);
Tầng 2 (`&unsafe T`) hạ bậc thành một con trỏ thô 8 byte.

```verum
// core/mem/thin_ref.vr
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,          // Offset  0 (8 B) — con trỏ tới payload người dùng (header ở ptr - 32)
    generation: UInt32,      // Offset  8 (4 B) — bộ đếm thế hệ kỳ vọng
    epoch_and_caps: UInt32,  // Offset 12 (4 B) — quyền năng (bit 0–15) + epoch (bit 16–31)
};
```

### FatRef\<T\> {#fatref}

Kích thước 32 byte (nửa dòng cache 64 byte). Được dùng khi `T` là kiểu
không có kích thước cố định (slice, đối tượng giao thức `dyn`) hoặc cho
các góc nhìn lát cắt con (subslice view) mang theo độ lệch byte tính từ
vùng cấp phát gốc.

```verum
// core/mem/fat_ref.vr
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,         // Offset  0 (8 B) — con trỏ tới payload người dùng
    generation: UInt32,        // Offset  8 (4 B) — bộ đếm thế hệ kỳ vọng
    epoch_and_caps: UInt32,    // Offset 12 (4 B) — quyền năng (bit 0–15) + epoch (bit 16–31)
    metadata: Int,             // Offset 16 (8 B) — độ dài slice hoặc con trỏ vtable dyn
    offset_from_base: UInt32,  // Offset 24 (4 B) — độ lệch byte từ vùng cấp phát gốc (cho subslice)
    reserved: UInt32,          // Offset 28 (4 B) — định dạng lưu trữ slice (0 = khe giá trị, 1/2/4/8 = số nguyên đóng gói, 0x84/0x88 = số thực dấu phẩy động đóng gói)
};
```

## Trình tự kiểm tra {#check-sequence}

Vì payload người dùng bắt đầu sau `AllocationHeader` 32 byte
(`HEADER_SIZE = 32`) và `generation` nằm ở offset `+8` bên trong
header, nên `header.generation` nằm tại **`user_ptr - 24`** (`-32 + 8`).

```verum
// Kiểm tra đường dẫn nhanh về mặt khái niệm khớp với core/mem/header.vr
unsafe fn validate_thin_ref<T>(r: ThinRef<T>) -> &unsafe T {
    let header = AllocationHeader.from_user_ptr(r.ptr as &unsafe Byte);
    if header.load_generation() != r.generation {
        panic("use-after-free detected: CBGR generation mismatch");
    }
    r.ptr
}
```

Trên x86_64, đường dẫn nhanh kiểm tra thế hệ hạ bậc xuống:

```asm
    mov    rax, [rdi]                 ; nạp r.ptr (payload người dùng, sau AllocationHeader 32 byte)
    mov    ecx, [rax - 24]            ; nạp header.generation (offset +8 bên trong header 32 byte)
    cmp    ecx, [rdi + 8]             ; so sánh với r.generation
    jne    .uaf_handler
    ret
```

Đường dẫn nhanh kiểm tra hợp lệ của CBGR hướng tới **ngân sách thiết kế
`< 15 ns`** cho mỗi lần giải tham chiếu Tầng 0 (và chi phí kiểm tra
`0 ns` cho `&checked T` ở Tầng 1 và `&unsafe T` ở Tầng 2 dưới AOT).

## Bộ cấp phát {#allocator}

Tầng bộ nhớ thư viện chuẩn (`core/mem/segment.vr`,
`core/mem/size_class.vr`, `core/mem/allocator.vr`) tuân theo thiết kế
heap phân đoạn kiểu Mimalloc:

- **Segment** (`MemSegment`): vùng bộ nhớ ảo 32 MiB được chia thành các
  lát 64 KiB, cấp phát vật lý theo nhu cầu (lazily committed).
- **Page**: trang slab 64 KiB trong một segment; mỗi trang phục vụ một
  lớp kích thước (size class).
- **Size classes** (`core/mem/size_class.vr`): 73 ngăn (`BIN_COUNT = 73`)
  giãn cách theo bước ~12.5% từ 8 byte đến 5 MiB, với ngăn 73 xử lý các
  cấp phát lớn trực tiếp.
- **Per-thread local heap** (`AllocatorLocalHeap`): bộ nhớ đệm cục bộ
  theo luồng để cấp phát đường dẫn nhanh không khóa và rút gọn các giải
  phóng từ xa (remote-free).

Giải phóng một đối tượng:
1. Thu hồi nguyên tử `header.generation` (tăng giá trị lên và xử lý tràn
   vòng bằng cách tăng epoch).
2. Điều phối quá trình thu hồi thông qua `core/mem/hazard.vr`:
   - `Heap<T>.drop` kiểm tra vị từ đường dẫn nhanh
     `hazard_domain_active()` (`TABLE != 0`). Khi không có luồng nào
     công bố hazard pointer, nó chạy trực tiếp
     `@intrinsic("heap_slot_drop", self.ptr)` và `cbgr_dealloc`; khi
     miền đang hoạt động, nó ủy quyền cho
     `retire_cbgr_with_drop(ptr, drop_fn)`, hàm này thu hồi thế hệ
     (`cbgr_invalidate`, `SeqCst`) và trì hoãn cả việc hủy payload lẫn
     giải phóng vật lý trong khi bất kỳ `HazardGuard` /
     `ThinRefGuard<T>` nào còn đang bảo vệ `ptr`.
   - `cbgr_dealloc` định tuyến qua `retire_cbgr_raw(ptr)`, hàm này đi
     đường dẫn nhanh trực tiếp tới `cbgr_deallocate` khi không có miền
     hazard nào hoạt động, và ngược lại sẽ thu hồi thế hệ
     (`cbgr_invalidate`) rồi trì hoãn giải phóng vật lý trong khi `ptr`
     được bảo vệ bởi hazard.
   - Nếu việc cấp phát một `RetiredNode` thất bại do hết bộ nhớ (OOM)
     trong khi `ptr` đang được bảo vệ, cả `retire_cbgr_raw` và
     `retire_cbgr_with_drop` đều giữ vùng cấp phát ở trạng thái đã thu
     hồi và để rò rỉ có chủ đích thay vì unwind ra khỏi `Drop` hoặc
     giải phóng một khối đang được bảo vệ.

Miền hazard toàn tiến trình (`GLOBAL_HAZARD_DOMAIN` / `HazardDomain`)
duy trì tối đa `MAX_THREADS = 256` hàng luồng căn chỉnh theo dòng cache,
mỗi hàng có `HAZARD_POINTERS_PER_THREAD = 8` khe con trỏ nguyên tử, cùng
với một danh sách thu hồi không khóa được quét theo lô ở ngưỡng
`RETIRED_THRESHOLD = 64` (hoặc theo yêu cầu qua `force_reclaim_all()` và
`cleanup_thread_hazards()`). Một luồng đọc có thể công bố tường minh
một vùng cấp phát CBGR thông qua `acquire_hazard`, kiểm tra lại nguồn của
nó và giữ `HazardGuard` kiểu `affine` (`ptr`, `is_protecting`,
`release`, `release_in_place`, `Drop`) cho tới lần truy cập cuối cùng;
một chủ sở hữu gỡ bỏ vùng cấp phát khỏi trạng thái công bố dùng chung
sẽ chuyển nó tới `retire_hazard(ptr, size)`. Các luồng đọc được bảo vệ
và chủ sở hữu thực hiện thu hồi phải cùng tuân thủ giao thức này.

Giải tham chiếu có kiểm tra qua `ThinRef<T>.try_deref` và `deref_thin`
công bố một hazard pointer `SeqCst` trước khi chạy kiểm tra đầy đủ thế
hệ và epoch trên mọi tầng thực thi (bao gồm AOT) rồi trả về một
`ThinRefGuard<T>` kiểu `affine` theo phạm vi (`Deref<Target = T>`,
`as_ref`, `as_ptr`, `release` và `Drop`). Việc hủy `ThinRefGuard<T>`
gọi `HazardGuard.release_in_place()`, xóa khe hazard (`SeqCst`) và chạy
`force_reclaim_all()` bất cứ khi nào `RETIRED_COUNT != 0` để việc hủy
payload bị trì hoãn và giải phóng vật lý được thu hồi một cách tất định
khi guard bảo vệ cuối cùng giải phóng, trong khi các phép mượn suy dẫn
vẫn bị ràng buộc tĩnh vào phạm vi của guard.

## Tràn vòng thế hệ {#generation-wraparound}

Các thế hệ là số nguyên 32-bit (từ `GEN_INITIAL = 1` đến
`GEN_MAX = 0xFFFF_FFFE`, dành riêng `0` cho `GEN_UNALLOCATED`), có thể
tràn vòng sau khoảng ~4.29 tỷ lần cấp phát trên cùng một khe.

**Giải pháp**: các epoch 16-bit (`UInt16`), được lưu trong 16 bit thấp
của `AllocationHeader.epoch_and_caps` (offset 12) và được phản chiếu ở
16 bit cao của `ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps`. Khi
`AllocationHeader.increment_generation` chạm tới `GEN_MAX`, nó thực
hiện:

1. Tăng nguyên tử epoch 16-bit qua một vòng lặp CAS trên
   `epoch_and_caps` (bảo toàn mặt nạ quyền năng 16 bit cao và panic khi
   tràn `UInt16` tại `0xFFFF` thay vì âm thầm tràn vòng và tạo ra xung
   đột bí danh ABA).
2. Đặt lại `generation` về `GEN_INITIAL` thông qua CAS.
3. Thông báo cho trình quản lý epoch toàn cục
   (`core.mem.epoch.notify_generation_wraparound` trong `core/mem/epoch.vr`).

Bất kỳ tham chiếu cũ nào mang epoch trước đó đều thất bại khi kiểm tra
hợp lệ ở lần giải tham chiếu tiếp theo, ngay cả khi bộ đếm thế hệ
32-bit đạt lại cùng một giá trị.

## Các bit quyền năng {#capability-bits}

8 bit thấp của trường `capabilities` 16-bit (16 bit cao của
`AllocationHeader.epoch_and_caps`, 16 bit thấp của
`ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps`) mã hóa một tập
quyền năng bộ nhớ suy giảm đơn điệu (`MemCapability` trong
`core/mem/capability.vr`):

| Bit | Tên | Ý nghĩa |
|-----|-----|---------|
| 0 | `CAP_READ` | cho phép đọc (luôn được bật đối với tham chiếu còn sống) |
| 1 | `CAP_WRITE` | cho phép ghi |
| 2 | `CAP_EXECUTE` | đối tượng đích có thể gọi được (con trỏ hàm) |
| 3 | `CAP_DELEGATE` | tham chiếu có thể tạo các tham chiếu con |
| 4 | `CAP_REVOKE` | chủ giữ có thể thu hồi các bản sao đang lưu hành |
| 5 | `CAP_BORROWED` | đây là một phép mượn, không phải chủ sở hữu |
| 6 | `CAP_MUTABLE` | ngữ nghĩa `&mut` (truy cập độc quyền) |
| 7 | `CAP_NO_ESCAPE` | gợi ý tối ưu hóa: không thể thoát khỏi hàm |

**Suy giảm đơn điệu**: quyền năng chỉ có thể bị *gỡ bỏ* khi một tham
chiếu được truyền đi — phép biến đổi `Database.readonly()` xóa
`CAP_WRITE` một lần và kết quả không bao giờ có thể lấy lại quyền đó.
Trình biên dịch thực thi điều này tại mọi điểm chuyển đổi, và cơ chế
suy giảm header tại runtime (`AllocationHeader.attenuate_capabilities`)
áp dụng mặt nạ `fetch_and` nguyên tử để các luồng đồng thời không thể
khôi phục các bit đã bị gỡ.

Một nhánh điều phối có bảo vệ ghi sẽ kiểm tra bit bắt buộc:

```verum
assert(has_capability(caps, CAP_WRITE));
```

Phép kiểm tra hạ bậc thành một lệnh bitwise AND và một nhánh rẽ có điều
kiện duy nhất.

## Bộ phân tích thời điểm biên dịch {#compile-time-analysis-suite}

Các quyết định phân tầng cho phép trình biên dịch phát ra `&checked T`
thay vì `&T` Tầng 0 mặc định đến từ một tổ hợp các phân tích trong
`verum_cbgr`:

| Mô-đun | Vai trò |
|--------|---------|
| `tier_analysis.rs`          | API hợp nhất — tổng hợp các kết quả dưới đây thành quyết định phân tầng cho từng tham chiếu |
| `escape_analysis.rs`        | luồng dữ liệu tiến; bốn trạng thái: `NoEscape`, `MayEscape`, `Escapes`, `Unknown` |
| `escape_categories.rs`      | tinh chỉnh `Escapes` bằng dữ liệu nguồn gốc cho quyết định SBGL |
| `ownership_analysis.rs`     | theo dõi di chuyển/mượn/tiêu thụ trên từng tham chiếu |
| `concurrency_analysis.rs`   | phát hiện tranh chấp dữ liệu dựa trên `Send`/`Sync` |
| `lifetime_analysis.rs`      | kiểm tra mượn cổ điển |
| `nll_analysis.rs`           | vòng đời phi từ vựng (suy luận vùng mịn) |
| `polonius_analysis.rs`      | theo dõi nguồn gốc kiểu Polonius cho các trường hợp khó |
| `dominance_analysis.rs`     | thăng hạng dựa trên cây thống trị (dominator) |
| `points_to_analysis.rs`     | đồ thị trỏ tới (points-to) kiểu Andersen |
| `smt_alias_verification.rs` | chứng minh bí danh dựa trên SMT khi các phân tích khác chưa đủ kết luận |

Đường ống dẫn từng tham chiếu đi qua mỗi phân tích, tạo ra
`TierAnalysisResult` ghi nhận quyết định theo từng `RefId` cùng với số
liệu thống kê phục vụ báo cáo phân bố tầng của trình tối ưu hóa.

### Quy tắc thăng hạng {#promotion-rule}

Chỉ những tham chiếu được phân loại là `NoEscape` mới đủ điều kiện
thăng hạng SBGL (stack-backed generation-less — đặt trên ngăn xếp,
không cần thế hệ). `MayEscape` và `Escapes` giữ nguyên ở Tầng 0. Khi
các phân tích thuần cú pháp không thể kết luận,
`smt_alias_verification.rs` truy vấn bộ giải SMT xem hai tham chiếu có
thể trỏ cùng vùng nhớ (alias) hay không — mọi kết quả không đạt tới
một chứng minh không bí danh đều lùi về Tầng 0.

## Ngân sách độ trễ {#latency-budgets}

CBGR được thiết kế xoay quanh các ngân sách độ trễ và bộ nhớ hướng tới
người dùng hết sức nghiêm ngặt:

| Thao tác | Ngân sách thiết kế | Ghi chú |
|----------|--------------------|---------|
| Kiểm tra giải tham chiếu Tầng 0 `&T` | `< 15 ns` | Một lệnh nạp-so sánh-rẽ nhánh đối chiếu `header.generation` tại `[ptr - 24]` (hoặc nạp 64-bit kết hợp cả `generation` + `epoch_and_caps`). |
| Giải tham chiếu Tầng 1 `&checked T` | Chi phí kiểm tra `0 ns` | Nạp trực tiếp sau khi phân tích thoát / cây thống trị tại thời điểm biên dịch thực hiện thăng hạng. |
| Giải tham chiếu Tầng 2 `&unsafe T` | Chi phí kiểm tra `0 ns` | Nạp con trỏ thô 8 byte bên trong `unsafe`. |
| Chi phí bộ nhớ phụ thêm | Mục tiêu `< 5%` | `AllocationHeader` 32 byte (nửa dòng cache) + `ThinRef<T>` 16 byte. |
| Đường dẫn nhanh cấp phát / giải phóng | Không khóa theo luồng | Được phục vụ từ các trang 64 KiB của `AllocatorLocalHeap` với tăng nguyên tử `generation` khi giải phóng. |

## Các opcode phân tầng VBC {#vbc-tier-opcodes}

Mỗi tầng là một lệnh VBC riêng biệt, vì vậy quyết định phân tầng hiển
thị xuyên suốt xuống tận mã byte — cả trình thông dịch Tầng 0 lẫn đường
ống hạ bậc AOT Tầng 1 đều đọc cùng các opcode này:

| Opcode | Ký hiệu | Ý nghĩa |
|--------|---------|---------|
| 0x70 | `Ref`           | Mượn bất biến Tầng 0 |
| 0x71 | `RefMut`        | Mượn khả biến Tầng 0 |
| 0x72 | `Deref`         | Giải tham chiếu có kiểm tra CBGR |
| 0x73 | `DerefMut`      | Giải tham chiếu khả biến có kiểm tra |
| 0x74 | `ChkRef`        | Kiểm tra hợp lệ tường minh (chốt bảo vệ) |
| 0x75 | `RefChecked`    | Tầng 1 — trình biên dịch chứng minh an toàn, chi phí kiểm tra 0 ns trong AOT |
| 0x76 | `RefUnsafe`     | Tầng 2 — không an toàn, chi phí kiểm tra 0 ns trong AOT |
| 0x77 | `DropRef`       | Hủy một tham chiếu (chỉ ghi sổ kế toán) |
| 0x7A | `RefLocal`      | Tham chiếu vô hướng cục bộ trên ngăn xếp có kiểu (địa chỉ alloca trong AOT) |
| 0x7B | `RefObj`        | Tham chiếu đối tượng heap có kiểu (truyền thẳng con trỏ trong AOT) |
| 0x7C | `RefCheckedMut` | Tham chiếu khả biến Tầng 1 |
| 0x7D | `RefUnsafeMut`  | Tham chiếu khả biến Tầng 2 |

### Hành vi các tầng qua chế độ thực thi {#tier-behaviour-across-execution-modes}

| Chế độ | Giải tham chiếu Tầng 0 | Giải tham chiếu Tầng 1 | Giải tham chiếu Tầng 2 |
|--------|------------------------|------------------------|------------------------|
| Trình thông dịch Tầng 0 | kiểm tra đầy đủ | kiểm tra đầy đủ (an toàn là trên hết) | kiểm tra đầy đủ (an toàn là trên hết) |
| AOT Tầng 1 (LLVM, debug) | kiểm tra đầy đủ | nạp trực tiếp | nạp trực tiếp |
| AOT Tầng 1 (LLVM, release) | kiểm tra đầy đủ, lược bỏ khi phân tích thoát chứng minh an toàn | nạp trực tiếp | nạp trực tiếp |

Trình thông dịch chủ đích kiểm tra hợp lệ *mọi* phép giải tham chiếu
bất kể tầng nào — đây là bộ thực thi an toàn mặc định. Tầng 1 và
Tầng 2 mang lại lợi ích lược bỏ kiểm tra 0 ns dưới LLVM AOT Tầng 1, nơi
phép kiểm tra được chứng minh tĩnh để loại bỏ. Quá trình thực thi sản
xuất sử dụng hai tầng này (trình thông dịch VBC Tầng 0 và LLVM AOT
Tầng 1, cùng MLIR AOT cho các kernel GPU); các điểm vào JIT thử nghiệm
tồn tại trong `verum_compiler` và `verum_codegen::mlir::jit` phục vụ
phát triển tương tác hơn là một tầng sản xuất.

### Hạ bậc MLIR {#mlir-lowering}

Phương ngữ MLIR `verum` phản ánh các phép toán CBGR của VBC (`crates/verum_codegen/src/mlir/dialect/cbgr.rs`):

```
verum.cbgr_alloc         / verum.cbgr_realloc
verum.cbgr_check         / verum.cbgr_get_gen     / verum.cbgr_inc_gen
verum.cbgr_deref         / verum.cbgr_deref_unchecked
verum.cbgr_store         / verum.cbgr_drop
verum.cbgr_borrow_scope  / verum.cbgr_borrow_yield
verum.cbgr_promote       / verum.cbgr_demote      / verum.cbgr_escape_annotate
```

Trong quá trình hạ bậc LLVM (`crates/verum_codegen/src/llvm/vbc_lowering.rs`),
mỗi `verum_vbc::types::CbgrTier` ánh xạ tới `RefTier` tương ứng:

- `CbgrTier::Tier0` (`RefTier::Tier0`) — tham chiếu được quản lý; phát ra mã
  kiểm tra hợp lệ đầy đủ đối chiếu với hợp đồng header `core/mem`.
- `CbgrTier::Tier1` (`RefTier::Tier1`) — `&checked T` được trình biên dịch
  chứng minh an toàn; hạ bậc thành phép nạp trực tiếp không cần kiểm tra thế hệ.
- `CbgrTier::Tier2` (`RefTier::Tier2`) — `&unsafe T` được lập trình viên
  chứng minh an toàn; hạ bậc thành phép nạp thô không kiểm tra.

## Luồng và đồng thời {#threads-and-concurrency}

CBGR được thiết kế để không khóa trên đường dẫn nhanh:

- Heap cục bộ theo luồng tránh tranh chấp.
- Các thế hệ được đọc bằng phép nạp nguyên tử (không cần hàng rào bộ
  nhớ trên mô hình TSO của x86_64).
- Các hazard pointer (`core/mem/hazard.vr`) bảo vệ những luồng đọc đồng
  thời trước việc thu hồi bộ nhớ sớm.

Trên các kiến trúc có thứ tự bộ nhớ yếu (aarch64), thứ tự `Acquire` khi
giải tham chiếu và `Release`/`AcqRel` khi giải phóng và thu hồi đảm
bảo khả năng nhìn thấy xuyên luồng theo yêu cầu.

## Các tùy chỉnh cấu hình phân tích {#analysis-configuration-knobs}

CBGR cung cấp một bề mặt cấu hình đồng nhất trên mọi lượt phân tích
tĩnh. **Mọi cổng kiểm soát liệt kê dưới đây đều được mã tiêu thụ tôn
trọng** và được ghim bởi một bài kiểm thử đơn vị bên trong mô-đun phân
tích tương ứng — hợp đồng hướng tới người dùng là "đặt trường cấu
hình, quan sát sự khác biệt".

Các cấu hình chia sẻ một hình thái thống nhất:

* Mỗi `*Config` mang các giá trị mặc định phù hợp cho môi trường sản
  xuất.
* Khi cùng một cấu hình có nhiều lập trường (tích cực so với bảo thủ so
  với tắt), các hàm tạo tiện ích sẽ phơi bày chúng.
* Khi tồn tại một struct kết quả, nó phản chiếu các cờ boolean của cấu
  hình qua các bộ truy cập `*()` để các bộ dựng chẩn đoán không bao giờ
  cần đọc lại trạng thái nội bộ của bộ phân tích.
* Các trường ngưỡng kiểu `min_confidence` lọc đồng nhất mọi lớp cảnh
  báo (một lượt lọc cho mỗi bộ phát hiện, được áp dụng tập trung).
* Các trường giới hạn `max_*` với mặc định `0` có nghĩa là "không giới
  hạn"; bất kỳ giá trị dương nào cũng giới hạn chi phí phân tích với
  cái giá là có thể bỏ sót các mục ở phần đuôi bị cắt bớt (được ghi chú
  ngay trong mã nguồn bộ phân tích).

### `LifetimeAnalysisConfig` {#lifetimeanalysisconfig}

| Trường | Mặc định | Điều gì được kiểm soát |
|--------|----------|------------------------|
| `infer_lifetimes` | `true` | Pha 1 (tạo vòng đời cho mỗi tham chiếu). Khi là `false`, bộ phân tích bỏ qua hoàn toàn Pha 1; các pha sau nhận được ánh xạ `ref_lifetimes` rỗng. Được dùng bởi các trình nhúng nhập ID vòng đời từ một IR thượng nguồn. |
| `check_outlives` | `true` | Pha 4 (giải ràng buộc). Khi là `false`, vectơ ràng buộc vẫn được đưa ra (các bên gọi tự chạy bộ giải riêng sẽ tiêu thụ nó) nhưng `violations` giữ rỗng và `stats.constraints_solved == 0`. |
| `detailed_diagnostics` | `true` | Được phơi bày qua `LifetimeAnalysisResult.detailed_diagnostics()`. Các bộ dựng chẩn đoán tham khảo nó để chọn giữa hiển thị chi tiết (span / vùng / chuỗi) và hiển thị gọn (tóm tắt một dòng). |
| `max_iterations` | `1000` | Cận trên cho vòng lặp điểm bất động tính sống (liveness). Ngăn các CFG bệnh lý chạy phân tích với thời gian không giới hạn. |

### `NllConfig` {#nllconfig}

| Trường | Mặc định | Điều gì được kiểm soát |
|--------|----------|------------------------|
| `two_phase_borrows` | `true` | Được phơi bày qua `NllAnalysisResult.two_phase_borrows_enabled()`. Các bộ dựng chẩn đoán tham khảo cờ này khi giải thích lỗi từ chối mượn một pha — khi là `false`, thông báo có thể gợi ý bật mượn hai pha làm cách khắc phục; khi là `true`, việc từ chối mang tính cấu trúc. |
| `polonius_mode` | `false` | Được phơi bày qua `NllAnalysisResult.polonius_mode()`. Gắn thẻ kết quả cho quá trình tiêu thụ theo dõi nguồn gốc Polonius ở hạ nguồn. |
| `max_iterations` | `1000` | Cận trên cho cả hai vòng lặp điểm bất động tính sống và giải ràng buộc. |
| `detailed_diagnostics` | `true` | Được phơi bày qua `NllAnalysisResult.detailed_diagnostics()` để chọn hiển thị chi tiết hay gọn. |

### `OwnershipAnalysisConfig` {#ownershipanalysisconfig}

| Trường | Mặc định | Điều gì được kiểm soát |
|--------|----------|------------------------|
| `track_stack` | `false` | Khi là `false`, các cấp phát `AllocationKind::Stack` bị loại khỏi phân tích (vòng đời ngăn xếp mang tính cấu trúc, không phải kiểu heap). |
| `track_temporaries` | `false` | Tương tự `track_stack` đối với `AllocationKind::Temporary` (các cấp phát kết quả biểu thức). Các trình nhúng cần theo dõi chúng có thể bật chọn. |
| `detect_leaks` | `true` | Lượt phát hiện rò rỉ bộ nhớ. Khi là `false`, danh sách cảnh báo rò rỉ luôn rỗng bất kể trạng thái phân tích. |
| `min_confidence` | `0.5` | Lọc mọi lớp cảnh báo (double-free, use-after-free, rò rỉ) có `confidence` thấp hơn ngưỡng. |
| `max_blocks` | `0` (không giới hạn) | Giới hạn số khối CFG được duyệt trong `extract_allocation_sites`. Đánh đổi: giới hạn chi phí phân tích với nguy cơ bỏ sót cấp phát ở phần đuôi bị cắt. |

### `PoloniusConfig` {#poloniusconfig}

| Trường | Mặc định | Điều gì được kiểm soát |
|--------|----------|------------------------|
| `max_iterations` | `1000` | Cận trên cho vòng lặp điểm bất động kiểu Datalog trong `compute_output_facts`. |
| `location_sensitive` | `true` | Được phơi bày qua `PoloniusAnalysisResult.is_location_sensitive()`. Các bộ dựng chẩn đoán tham khảo cờ này khi giải thích lỗi từ chối cho mượn — khi là `false`, thông báo có thể gợi ý bật phân tích nhạy vị trí; khi là `true`, việc từ chối mang tính cấu trúc. |
| `check_moves` | `true` | Được phơi bày qua `PoloniusAnalysisResult.check_moves_enabled()`. Các thành phần tiêu thụ hạ nguồn bọc bộ phân tích với tích hợp `MoveTracker` kiểm tra cờ này trước khi tra cứu bộ theo dõi — `false` sẽ ẩn lớp lỗi di chuyển khỏi bề mặt chẩn đoán. |

### `EscapeAnalysisConfig` {#escapeanalysisconfig}

| Trường | Mặc định | Điều gì được kiểm soát |
|--------|----------|------------------------|
| `enable_interprocedural` | `true` | Phân tích thoát liên thủ tục (xuyên hàm). Tắt cờ này sẽ quay về kết quả bảo thủ theo từng hàm. |
| `max_iterations` | `100` | Cận trên cho vòng lặp điểm bất động liên thủ tục. |

### `AbstractionConfig` (trừu tượng hóa vị từ nhạy đường dẫn) {#abstractionconfig-path-sensitive-predicate-abstraction}

| Trường | Mặc định | Điều gì được kiểm soát |
|--------|----------|------------------------|
| `max_abstraction_level` | `4` | Giới hạn mức độ trừu tượng hóa được yêu cầu bởi `abstract_predicate`. Giá trị cao hơn → tích cực hơn (kém chính xác hơn). |
| `path_threshold` | `50` | `merge_similar_paths` bỏ qua xử lý khi số lượng đường dẫn thấp hơn ngưỡng này. |
| `use_z3_equivalence` | `true` | Kiểm soát `check_equivalence_z3`. Khi là `false`, phương thức trả về đáp án bảo thủ "không chứng minh được tương đương" mà không gọi tầng SMT (bộ đếm thống kê vẫn tăng). Được phơi bày qua `z3_equivalence_enabled()`. |
| `use_subsumption` | `true` | Kiểm soát `check_subsumption_z3` một cách đối xứng. Được phơi bày qua `subsumption_enabled()`. |
| `use_widening` | `true` | Công tắc tổng cho `abstract_level3`. Khi là `false`, mức 3 lùi về mức 2 (không mở rộng) — giữ độ chính xác với chi phí hội tụ chậm hơn trên các vòng lặp lồng sâu. Được phơi bày qua `widening_enabled()`. |
| `widening_threshold` | `3` | Khi bật mở rộng (widening): thực hiện mở rộng sau số lần lặp này trên cùng một mã băm vị từ. |
| `max_cache_size` | `10000` | Giới hạn bộ nhớ đệm trừu tượng hóa / tương đương / bao hàm để kiềm chế tăng trưởng bộ nhớ trên các lần chạy dài. |
| `incremental_merging` | `true` | Được phơi bày qua `incremental_merging_enabled()`. Các bộ liệt kê ngoài tạo danh sách đường dẫn tham khảo cờ này để quyết định gộp dần đường dẫn khi chúng được sinh ra (tăng dần) hay tích lũy toàn bộ danh sách rồi gộp một lần ở cuối. |

### `PromotionConfig` {#promotionconfig}

| Trường | Mặc định | Điều gì được kiểm soát |
|--------|----------|------------------------|
| `enable_promotion` | `true` | Công tắc tổng. Khi là `false`, mọi tham chiếu rơi về `KeepManagedConservative` bất kể kết quả phân tích. |
| `extra_conservative` | `false` | Bổ sung các kiểm tra an toàn vượt qua `async`/`await` + đường ngoại lệ vào phán quyết thăng hạng. `aggressive()` tắt cờ này; `conservative()` bật nó. |
| `allow_heap_promotion` | `false` | Khi là `false` (mặc định), một tham chiếu có `is_stack_allocated == false` lùi về `KeepManagedConservative` ngay cả khi phân tích thống trị + phân tích thoát chấp thuận. Đây là mặc định an toàn — thăng hạng có gốc trên heap cần thêm phân tích tính sống mà bộ phân tích chưa tạo ra cho tham chiếu đó. `PromotionConfig::aggressive()` chuyển nó thành `true`. |
| `confidence_threshold` | `0.95` | Ngưỡng tin cậy mang tính thông tin được ghi lại trên cấu hình thăng hạng. |

Các hàm tạo tiện ích:

| Hàm tạo | Tác dụng |
|---------|----------|
| `default()` | Bật thăng hạng với mặc định heap an toàn (không thăng hạng heap). |
| `aggressive()` | Bật thăng hạng, cho phép thăng hạng heap, ngưỡng tin cậy thấp hơn (0.80). |
| `conservative()` | Bật thăng hạng với `extra_conservative` được đặt và ngưỡng tin cậy chặt (0.99). |
| `disabled()` | Tắt công tắc tổng — mọi tham chiếu giữ nguyên chế độ được quản lý. |

### `ConcurrencyAnalysisConfig` {#concurrencyanalysisconfig}

| Trường | Mặc định | Điều gì được kiểm soát |
|--------|----------|------------------------|
| `detect_data_races` | `true` | Lượt phát hiện tranh chấp dữ liệu. `false` trả về danh sách cảnh báo tranh chấp dữ liệu rỗng. |
| `detect_deadlocks` | `true` | Phát hiện chu trình khóa (deadlock). `false` trả về danh sách cảnh báo deadlock rỗng. |
| `check_thread_safety` | `true` | Quét bề mặt `Send`/`Sync`. |
| `min_confidence` | `0.5` | Lọc mọi cảnh báo có `confidence` thấp hơn ngưỡng. |
| `max_accesses` | `0` (không giới hạn) | Giới hạn danh sách truy cập bộ nhớ của bộ phân tích. Khi chạm ngưỡng, `extract_accesses` trả về sớm. |

### `EnhancedContextConfig` (phân tích nhạy ngữ cảnh) {#enhancedcontextconfig-context-sensitive-analysis}

| Trường | Mặc định | Điều gì được kiểm soát |
|--------|----------|------------------------|
| `flow_sensitive` | `false` | Được phơi bày qua `ContextSensitiveAnalyzer.flow_sensitive_enabled()`. Các phân tích hạ nguồn duy trì trạng thái theo luồng tham khảo cờ này để quyết định cài đặt hay bỏ qua ánh xạ trạng thái luồng. |
| `adaptive_depth` | `false` | Khi là `true`, `with_config` cài đặt một `AdaptiveDepthPolicy::new(default_depth, max_depth)` để khe phụ thuộc được kích hoạt. Được phơi bày qua `adaptive_depth_enabled()`. |
| `compression` | `false` | Khi là `true`, `with_config` cài đặt một `ContextCompressor` mới nếu chưa có; các bộ nén tùy chỉnh có sẵn được bảo toàn. Được phơi bày qua `compression_enabled()`. |
| `default_depth` | `3` | Độ sâu phân tích mặc định dùng khi `adaptive_depth == false`. Được phơi bày qua `default_depth()`. |
| `max_depth` | `10` | Cận trên cứng về độ sâu ngữ cảnh (kiểm tra an toàn). Được phơi bày qua `max_depth()`. |

Hàm tạo tiện ích `EnhancedContextConfig::all_enabled()` bật cả ba
boolean thành `true` và giữ nguyên các giá trị độ sâu mặc định
(`3` / `10`). Gọi `with_config(EnhancedContextConfig::all_enabled())`
trên một `ContextSensitiveAnalyzer::new()` mới tạo ra cùng hình thái
hiệu lực như hàm tạo `with_all_enhancements()` — `depth_policy` + bộ
nén được tự động cài đặt.

### `ParallelConfig` (phân tích song song nhạy ngữ cảnh) {#parallelconfig-context-sensitive-parallel-analysis}

| Trường | Mặc định | Điều gì được kiểm soát |
|--------|----------|------------------------|
| `threshold` | `10` | `should_parallelize` chỉ trả về `true` khi kích thước đầu vào đạt ngưỡng này. Dưới ngưỡng, `analyze_parallel` chạy tuần tự. |
| `max_threads` | `0` (mặc định của rayon) | Khi `> 0`, `analyze_parallel` cài đặt một `rayon::ThreadPool` riêng giới hạn đúng số luồng thợ đó trong suốt lời gọi. Nếu dựng pool thất bại thì lùi về pool toàn cục. |
| `work_stealing` | `true` | Lập trường được ghi nhận. Bộ lập lịch nền của Rayon luôn dùng work-stealing; bộ truy cập `work_stealing_enabled()` tồn tại cho các chẩn đoán cần phơi bày lập trường đã khai báo. |

### `ValueTrackingConfig` (theo dõi giá trị cụ thể để tinh chỉnh phân tích thoát) {#valuetrackingconfig-concrete-value-tracking-for-escape-refinement}

| Trường | Mặc định | Điều gì được kiểm soát |
|--------|----------|------------------------|
| `enable_constant_propagation` | `true` | Các phép ghi giá trị cụ thể trong `propagate_constant`, đường dẫn nhanh hằng số bên trong `propagate_binop`, và đường hợp nhất thành hằng số trong `propagate_phi`. Khi là `false`, không có trạng thái cụ thể nào được ghi lại; bước gộp hằng số ở hạ nguồn không nhìn thấy gì. |
| `enable_range_analysis` | `true` | Nhánh tinh chỉnh miền giá trị bên trong `propagate_binop`. Khi là `false`, phép tính miền giá trị bị bỏ qua hoàn toàn. |
| `enable_symbolic_execution` | `true` | Các phép ghi phản chiếu ký hiệu trong `propagate_constant`, `propagate_binop` và `propagate_phi`. Khi là `false`, không có `SymbolicValue` nào được dựng. |
| `max_iterations` | `100` | Giới hạn số vòng lặp danh sách công việc trong `track_concrete_values_with_config`. Giới hạn chi phí phân tích trên các CFG bệnh lý; khi vượt quá, quá trình lan truyền dừng lại với các trạng thái khối đã ghi nhận tính tới thời điểm đó (kết quả từng phần tốt nhất có thể). |

Ba cổng miền độc lập với nhau — tắt theo dõi hằng số vẫn giữ theo dõi
ký hiệu và miền giá trị hoạt động (và ngược lại) để bên gọi có thể xây
dựng một hồ sơ chi phí / độ chính xác chính xác cho từng phân tích. Cấu
hình được truyền khi khởi tạo `ValuePropagator` hoặc điều khiển bộ phân
tích thoát nâng cao; cả hai đều tôn trọng cùng hình thái
`ValueTrackingConfig` và lan truyền các cổng đồng nhất qua danh sách
công việc của chúng.

### `DiagnosticsConfig` {#diagnosticsconfig}

| Trường | Mặc định | Điều gì được kiểm soát |
|--------|----------|------------------------|
| `file_name` | `<source>` | Tên tệp nguồn của span dùng trong các chẩn đoán được hiển thị. |
| `include_tier_reasons` | `true` | Đính kèm lý do ở Tầng 0 (loại thoát, trạng thái thống trị, v.v.) dưới dạng ghi chú. |
| `confidence_threshold` | `0.7` | Ẩn các cảnh báo có độ tin cậy thấp hơn ngưỡng. |
| `include_help` | `true` | Đính kèm gợi ý sửa lỗi chuẩn. |
| `include_doc_urls` | `true` | Đính kèm URL `verum-lang.org/errors/<code>`. |

### Các bài kiểm thử đấu nối (bằng chứng hiệu lực) {#wire-up-tests-proof-of-effect}

Mỗi cổng liệt kê ở trên đều có một bài kiểm thử đơn vị tương ứng bên
trong mô-đun phân tích của nó để khẳng định hiệu lực đã tài liệu hóa của
trường đó:

| Mô-đun | Các bài kiểm thử đấu nối |
|--------|--------------------------|
| `lifetime_analysis` | `infer_lifetimes_false_skips_phase_1`, `check_outlives_false_returns_empty_violation_list`, `detailed_diagnostics_flows_to_result` |
| `nll_analysis` | `nll_config_flows_to_result` (bảng chân trị 8 ô trên ba biến boolean) |
| `ownership_analysis` | `min_confidence_filters_low_confidence_warnings`, `max_blocks_caps_extraction_walk` |
| `concurrency_analysis` | `min_confidence_filters_low_confidence_warnings`, `max_accesses_caps_extraction` |
| `polonius_analysis` | `polonius_config_flows_to_result` (bảng chân trị 4 ô trên hai biến boolean) |
| `predicate_abstraction` | `config_accessors_mirror_construction_values` (bảng chân trị 16 ô trên bốn biến boolean, trong `tests/predicate_abstraction_integration_tests.rs`) |
| `context_enhancements` | `enhanced_context_config_drives_dependencies`, `parallel_config_max_threads_round_trips_through_accessor` |
| `promotion_decision` | `allow_heap_promotion_default_vs_aggressive` |

Chạy danh sách kiểm thử tại máy cục bộ bằng lệnh:

```bash
cargo test -p verum_cbgr --lib analysis
```

## Xem thêm {#see-also}

- **[Thư viện chuẩn → mem](/vi/docs/stdlib/mem)** — API hướng tới người dùng.
- **[Ngôn ngữ → CBGR](/vi/docs/language/cbgr)** — mô hình dành cho lập trình viên.
- **[Các tầng thực thi](/vi/docs/architecture/runtime-tiers)** — CBGR trên trình thông dịch / AOT.
