---
sidebar_position: 4
title: mem
description: Tham chiếu thế hệ dựa trên quyền năng (CBGR) — Heap, Shared, bộ cấp phát, thao tác thô.
status: partial
status_detail: "Bố cục ThinRef/FatRef của CBGR, mặt nạ quyền năng, arena theo thế hệ, con trỏ nguy hại (hazard pointer), thu hồi theo kỷ nguyên và các lớp kích thước bộ cấp phát có độ bao phủ một phần trên trình thông dịch và native trên core-tests/mem/*."
locale: "vi"
canonicalId: "stdlib/mem"
canonicalSha256: "d59bc1d85e947cf5"
slug: "/vi/docs/stdlib/mem"
---

# `core.mem` — Quản lý bộ nhớ {#core-mem-memory-management}

`core.mem` là tầng quản lý bộ nhớ **Vòng 1 (`platform`)** triển khai CBGR (Tham chiếu thế hệ dựa trên quyền năng), biểu diễn tham chiếu ba tầng (`ThinRef`, `FatRef`), suy giảm quyền năng, thu hồi theo kỷ nguyên và con trỏ nguy hại (hazard pointer), các arena tăng tuyến tính theo thế hệ, và ngăn xếp bộ cấp phát kiểu Mimalloc (`Segment`, 73 lớp kích thước, `LocalHeap` cục bộ theo luồng).

- **Đường dẫn gắn kết (mount):** `mount core.mem.{...};` (cho các tái xuất ở gốc) hoặc các mô-đun con tường minh như `core.mem.hazard`, `core.mem.capability`, `core.mem.allocator`, và `core.mem.arena`.
- **Khi nào dùng `core.mem` so với `core.base`:** Mã ứng dụng thông thường cấp phát qua `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>` và các tham chiếu định kiểu từ [`core.base`](/vi/docs/stdlib/base) (trong `core.prelude`). Hãy tìm đến `core.mem` khi viết bộ cấp phát tùy chỉnh, arena theo phạm vi, bên đọc không khóa được bảo vệ bằng hazard, logic suy giảm quyền năng, hoặc chẩn đoán runtime.

## Chọn chiến lược cấp phát bộ nhớ {#choosing-an-allocation-strategy}

| Nhu cầu | Kiểu / Mô-đun | Phạm vi & chi phí |
|---|---|---|
| Giá trị sở hữu đơn lẻ trên heap | `Heap<T>` (`core.base` / prelude) | Chủ sở hữu duy nhất, hủy tất định, được theo dõi bởi CBGR |
| Chia sẻ quyền sở hữu giữa các tác vụ | `Shared<T>` / `Weak<T>` (`core.base` / prelude) | Đếm tham chiếu nguyên tử + tham chiếu yếu phá chu trình |
| Cấp phát hàng loạt theo yêu cầu/khung, giải phóng cùng lúc | `GenerationalArena` (`core.mem.arena`) | Cấp phát tăng nhanh + `reset()` toàn bộ arena |
| Đọc đồng thời không khóa với giải phóng trì hoãn | `HazardPointer` / `EpochManager` (`core.mem.{hazard, epoch}`) | Thu hồi không khóa an toàn không cần khóa toàn cục |
| Suy giảm quyền đọc/ghi/ủy quyền của con trỏ thô | `CAP_*`, `delegate_capability` (`core.mem.capability`) | Kiểm tra mặt nạ bit quyền năng tường minh |
| Cấp phát slab / lớp kích thước tùy chỉnh | `LocalHeap`, `Segment` (`core.mem.allocator`) | 73 lớp kích thước kiểu Mimalloc cho nội bộ runtime |

## Bắt đầu nhanh {#quick-start}

```verum
mount core.mem.{
    GenerationalArena, ArenaConfig,
    CAP_OWNED, CAP_READ_ONLY, delegate_capability, validate_read, validate_write,
};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.default());
    let addr = arena.alloc(64);
    assert(addr != 0 && arena.contains_ptr(addr));

    let read_only = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(validate_read(read_only) && !validate_write(read_only));

    arena.reset();
    arena.destroy();
}
```

## Trạng thái mô-đun {#module-status}

Mỗi mô-đun nguồn trong `core.mem` mang một khai báo `@arch_module(..., lifecycle: Lifecycle.Definition)`
trong mã nguồn cùng với mức độ bao phủ tuân thủ tương ứng trong `core-tests/mem/`.
Bảng dưới đây ghi nhận vòng đời được khai báo của từng mô-đun con và mức độ bao phủ
tuân thủ runtime hiện tại trên Tầng 0 (`--interp`) và Tầng 1 (`--aot`).

| Trục | Ký hiệu | Ý nghĩa |
|---|---|---|
| **Tầng** | `--interp` ✓ / `--aot` ✓ | Cả hai tầng đều kiểm chứng giao diện công khai của mô-đun; `--interp` là bắt buộc, `--aot` theo dõi mức tương đương mã máy. |
| **Mức độ bao phủ kiểm thử** | full / partial / none | "Full" đòi hỏi các bộ kiểm thử đơn vị, tính chất, tích hợp và hồi quy trong `core-tests/<x>/<y>/`. |

### Trạng thái từng mô-đun trong `core.mem` {#core-mem-per-module-status}

Bảng này phản ánh vòng đời `@arch_module` được khai báo trong từng tệp nguồn
cộng với trạng thái bao phủ kiểm thử trong `core-tests/mem/`.

| Tệp | Vòng đời | Tầng | Kiểm thử | Ghi chú |
|---|---|---|---|---|
| `capability.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/capability/` — các bit quyền năng, mặt nạ bit và quy luật suy giảm quyền |
| `header.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/header/` — bố cục `AllocationHeader` 32 byte và các hàm truy cập thế hệ/kỷ nguyên (epoch) |
| `size_class.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/size_class/` — tra cứu lớp kích thước, căn chỉnh và định kích thước tiêu đề trang |
| `thin_ref.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/thin_ref/` — khứ hồi trường hàm tạo, `.message()` và `.eq()` được bao phủ dưới trình thông dịch |
| `fat_ref.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/fat_ref/` — bố cục tham chiếu dày (fat reference) 32 byte và các hàm truy cập siêu dữ liệu |
| `hazard.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/hazard/` — `hazard_stats()`, `force_reclaim_all()` và `cleanup_thread_hazards()` chạy thực tế đạt yêu cầu dưới trình thông dịch |
| `epoch.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/epoch/` — giao diện đọc và ghi được bao phủ; thao tác tăng kỷ nguyên dùng chung ô vô hướng và phép toán nguyên tử với `current_epoch` và hàm trợ giúp đặt lại |
| `allocator.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/allocator/` — các cấu trúc tĩnh và khứ hồi `cbgr_alloc` thực tế qua `Heap<T>` / `Shared<T>`; `realloc` xuyên ranh giới, bộ cấp phát ngữ cảnh và quét toàn bộ AOT vẫn ở mức một phần |
| `arena.vr` | Definition | partial | full | `core-tests/mem/arena/` — các hằng số, hàm tạo `ArenaConfig` (`default`, `fixed`, `custom`), dữ liệu kèm theo biến thể `ArenaError`, cùng vòng đời mở rộng theo khối ghim (chunked growth), chụp nhanh/khôi phục và đặt lại |
| `segment.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/segment/` — các khối 32 MiB theo kiểu Mimalloc |
| `heap.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/heap/` — đường dẫn nhanh cục bộ luồng, `Heap.new` thực tế, các biến thể `HeapError`, các trường `HeapStats`, chuyển đổi `From<SegmentError>`, và khóa mã hóa con trỏ từ nguồn entropy của HĐH (`init_encoding_keys`, `encoding_keys_are_seeded`) |
| `diagnostics.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/diagnostics/` — giao diện quan sát chỉ đọc |
| `cap_audit.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/cap_audit/` — sự kiện chuyển đổi quyền năng |
| `cap_audit_ring.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/cap_audit_ring/` — bộ đệm vòng SPMC không khóa |
| `mem_raw.vr` (trong `core.intrinsics.runtime`) | Definition | `--interp` ✓ · `--aot` ✓ | full | `memcpy_addr`/`memmove_addr`/`memset_addr`/`memcmp_addr`/`strlen`/`strcmp` và các phép nguyên thủy nạp/lưu thô — xem `core-tests/intrinsics/` |
| `mod.vr` (gốc mô-đun) | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/mod/` — các kiểu ở gốc mô-đun (`UseAfterFreeError`, `RevocationError`, `CbgrTier`), hàm truy cập tầng thực thi và tái xuất tổng hợp (bao gồm `init_encoding_keys` và `encoding_keys_are_seeded`) qua `mount core.mem.{Name}` |

Các mô-đun sẽ nâng cấp lên `--interp` ✓ · `--aot` ✓ khi các bộ kiểm thử đơn vị,
tính chất, tích hợp và hồi quy đạt trên cả hai tầng.

### Phạm vi kiểm thử bao phủ {#coverage-boundaries}

Một phép kiểm soát bộ lặp tập trung có kết quả khớp nhau giữa trình thông dịch và mã máy:

```verum
let mut s: Int = 0;
for x in xs.iter() { s = s + *x; }
```

Điều này không chứng minh mọi đường dẫn bộ điều hợp (adaptor) hay hàm tạo của bộ lặp.
Các tầng tham chiếu, `Heap<T>`, bề mặt arena và kỷ nguyên đều có bộ kiểm thử
tuân thủ trên trình thông dịch; mức độ bao phủ mã máy cần được xác lập cho từng
API cụ thể đang dùng. Xem bộ kiểm thử tuân thủ của từng mô-đun trong `core-tests/mem/`
để biết phạm vi chính xác.

## Giao diện API theo từng tệp {#file-by-file-api-surface}

| Tệp | Nội dung bên trong |
|---|---|
| `allocator.vr` | Giao thức `Allocator`, `cbgr_alloc`/`cbgr_dealloc`/`cbgr_realloc`, `Layout`, `AllocError` |
| `header.vr` | `AllocationHeader` (siêu dữ liệu CBGR 32 byte), bí danh `MemValidationError` / `ValidationError`, các bit `FLAG_*` |
| `thin_ref.vr` | `ThinRef<T>` (16 byte), `ThinRefGuard<T>`, `deref_thin` |
| `fat_ref.vr` | `FatRef<T>` (32 byte) |
| `hazard.vr` | `HazardGuard`, `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `force_reclaim_all`, `cleanup_thread_hazards` |
| `epoch.vr` | `EpochManager` — theo dõi kỷ nguyên và các hàm gọi lại (callback) khi vô hiệu hóa |
| `capability.vr` | `MemCapability` + các bit `CAP_*`, các hàm trợ giúp bao chứa/suy giảm/ủy quyền/thu hồi/xác thực, `pack_epoch_caps` / `unpack_epoch` / `unpack_caps` |
| `arena.vr` | `GenerationalArena`, `ArenaConfig`, `ArenaSnapshot`, `ArenaError` — arena tăng tuyến tính trên byte với cơ chế mở rộng ghim theo khối và vô hiệu hóa thế hệ O(1) |
| `segment.vr` | `Segment` — vùng bộ nhớ ảo 32 MiB theo kiểu mimalloc |
| `size_class.vr` | Bảng 73 lớp kích thước (theo kiểu Mimalloc); `size_to_bin` / `bin_to_size` / `aligned_size` |
| `heap.vr` | `LocalHeap` — cấp phát cục bộ theo luồng; khóa mã hóa con trỏ danh sách tự do `init_encoding_keys` / `encoding_keys_are_seeded` |
| `diagnostics.vr` | Giao diện quan sát chỉ đọc `MemHeaderView`; `live_allocations` |
| `cap_audit.vr` | Kiểu sự kiện chuyển đổi quyền năng `CapEvent` |
| `cap_audit_ring.vr` | Bộ đệm vòng SPMC không khóa cho `CapEvent`; `record_revoke` / `record_attenuate` / `record_ref_*` / `record_gen_bump` |
| `mem_raw.vr` (trong `core.intrinsics.runtime`, không thuộc `core.mem`) | `memcpy_addr`, `memmove_addr`, `memset_addr`, `memcmp_addr`, `strlen`, `strcmp` — tất cả đều nhận địa chỉ thô |

---

## Tham chiếu — ba tầng {#references-three-tiers}

### `ThinRef<T>` — 16 byte {#thinref-16-bytes}

```verum
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,
    generation: UInt32,
    epoch_and_caps: UInt32,   // bit 0-15: cờ quyền năng; bit 16-31: kỷ nguyên
};
```

Dùng cho `&T` khi `T: Sized`. `generation` và `epoch_and_caps` được
cố định tại thời điểm tạo tham chiếu; phép kiểm tra CBGR so sánh chúng với
`AllocationHeader` của vùng cấp phát trong quá trình xác thực. Xác thực mã máy
kiểm tra tư cách thành viên vùng cấp phát còn sống dưới khóa bucket của sổ đăng ký
cấp phát trước khi đọc thế hệ khác không, kỷ nguyên và phần giao giữa quyền năng
bản chụp với quyền năng hiện tại — ngăn ngừa lỗi truy cập ngay cả sau khi bộ cấp phát
giải phóng trang hệ điều hành. Giải tham chiếu có kiểm tra thông qua
`ThinRef<T>.try_deref(&self)` hoặc `deref_thin` trả về một `ThinRefGuard<T>`
kiểu `affine` có phạm vi, giữ khe hazard đã công bố trong suốt mọi lượt đọc
cho đến khi bị hủy (drop).

Tham chiếu đóng gói **quyền năng ở phần thấp, kỷ nguyên ở phần cao**: `pack_epoch_caps`
(`capability.vr`) là `((epoch as UInt32) << 16) | (caps as UInt32)`. Hãy đọc chúng
bằng `unpack_epoch` / `unpack_caps`, hoặc qua các phương thức `.epoch()` /
`.capabilities()` trên tham chiếu, thay vì tự dịch bit thủ công.

### `FatRef<T>` — 32 byte {#fatref-32-bytes}

```verum
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,        // xóa kiểu về Byte; kiểu phần tử vẫn giữ trong `T`
    generation: UInt32,
    epoch_and_caps: UInt32,   // bit 0-15: quyền năng; bit 16-31: kỷ nguyên
    metadata: Int,            // độ dài lát cắt, con trỏ vtable dyn-protocol, v.v.
    offset_from_base: UInt32, // khác không đối với tham chiếu nội tại
    reserved: UInt32,         // định dạng lưu trữ lát cắt
};
```

Bản chụp lát cắt (slice) lưu số lượng phần tử và độ lệch byte tính từ vùng cấp phát gốc. Định dạng lưu trữ của nó ghi nhận khoảng cách giữa các phần tử trong bộ nhớ. Giá trị 0 biểu thị các ô giá trị 8 byte, các giá trị 1, 2, 4 và 8 biểu thị số nguyên đóng gói chặt (packed), còn `0x84` và `0x88` biểu thị số thực dấu phẩy động đóng gói chặt. Siêu dữ liệu của đối tượng giao thức chứa con trỏ vtable của nó. Các thao tác lát cắt chấp nhận `FatRef<[T]>`.

Đối với vùng cấp phát CBGR còn sống, hàm tạo không an toàn `fat_ref_from_heap` đọc thế hệ, kỷ nguyên và các quyền hiện tại từ tiêu đề cấp phát. Hãy cung cấp số lượng phần tử đã khởi tạo, các quyền yêu cầu và định dạng lưu trữ thực tế. `slice_view` và `split_at` bảo toàn danh tính đó và tính độ lệch theo byte, kể cả với các lát cắt lồng nhau.

Truyền bộ nhớ nền đã định kiểu gốc khi truy cập một phần tử. `read_element` sao chép một giá trị có kiểu triển khai `Copy`. Hai hàm khách (visitor) nhận một lát cắt một phần tử: chia sẻ đối với `with_element` và độc quyền đối với `with_element_mut`. Trong ví dụ dưới đây, thao tác ghi chạm tới chỉ mục 3 của bộ nhớ nền gốc.

```verum
mount core.mem.UseAfterFreeError;
mount core.mem.fat_ref.{FatRef, read_element, slice_view, with_element_mut};

fn set_in_subslice(
    snapshot: &FatRef<[Byte]>, backing: &mut [Byte],
) -> Result<Byte, UseAfterFreeError> {
    let part = slice_view(snapshot, 2, 3)?;
    with_element_mut(&part, backing, 1, |cell: &mut [Byte]| { cell[0] = 42_u8; })?;
    read_element(&part, backing, 1)
}
```

Thu hồi quyền cũng mượn bộ nhớ nền gốc. Với quyền thu hồi (revoke), `snapshot.revoke(backing)` vô hiệu hóa mọi bản sao và lát cắt con của thế hệ đó. Gọi thu hồi lặp lại sẽ trả về lỗi.

Vật mang vật lý có bố cục như trình bày ở trên. Một truy vấn mã byte như `FatRef<[Int]>.size` cần bằng chứng bố cục đích cho biểu diễn C này. Một ảnh nhị phân thiếu bằng chứng đó sẽ báo `unresolved declared type layout`.

### `AllocationHeader` — 32 byte, căn chỉnh theo dòng cache {#allocationheader-32-bytes-cache-aligned}

```verum
@repr(C, align(32))
public type AllocationHeader is {
    size:           UInt32,   // độ lệch  0 — byte dữ liệu, không tính tiêu đề
    alignment:      UInt16,   // độ lệch  4 — căn chỉnh yêu cầu (đã kiểm <= 4096)
    base_offset:    UInt16,   // độ lệch  6 — địa chỉ tiêu đề - gốc malloc
    generation:     UInt32,   // độ lệch  8 — nguyên tử; tăng khi giải phóng (HOT)
    epoch_and_caps: UInt32,   // độ lệch 12 — nguyên tử; kỷ nguyên thấp, quyền năng cao
    type_id:        UInt32,   // độ lệch 16
    flags:          UInt32,   // độ lệch 20
    ref_count:      UInt32,   // độ lệch 24 — nguyên tử; cấp phát khởi đầu bằng 1
    total:          UInt32,   // độ lệch 28 — phần đệm đầu + tiêu đề + dữ liệu
};
```

Chính xác 32 byte, căn chỉnh 32 byte, và thứ tự trường CHÍNH LÀ thứ tự byte —
`ALLOCATION_HEADER_EPOCH_OFFSET` (12) và `_CAPABILITIES_OFFSET` (14) đánh chỉ mục
trực tiếp vào `epoch_and_caps` của tiêu đề trên kiến trúc little-endian.
Biểu diễn tiêu đề cấp phát này khác với bản chụp tham chiếu.
Hãy đọc các trường của tiêu đề qua `load_epoch()` và `load_capabilities()`; các
hàm trợ giúp đóng/mở gói tham chiếu chỉ áp dụng cho bản chụp `ThinRef` và `FatRef`.

Được gắn ngay phía trước mọi vùng cấp phát được CBGR theo dõi. Tiêu đề nằm trong
cùng dòng cache với (hoặc liền kề với) đối tượng, nên phép kiểm tra CBGR
thường là một lượt trúng (hit) L1 nóng.

### Xác thực tham chiếu {#reference-validation}

Truy cập an toàn đòi hỏi siêu dữ liệu cấp phát phải còn tồn tại xuyên suốt quá trình
xác thực và thao tác truy cập bộ nhớ kế tiếp. Với vùng cấp phát còn sống, phép kiểm tra
so sánh thế hệ khác không và kỷ nguyên của tham chiếu với tiêu đề cấp phát, sau đó
lấy giao giữa quyền năng của tham chiếu với quyền năng hiện tại của chủ sở hữu.
Đọc đòi hỏi quyền Read; ghi biến đổi đòi hỏi thêm quyền Write. Một quyền năng đã bị
thu hồi không thể khôi phục bằng cách tạo tham chiếu trường từ một bản chụp cũ hơn.

Trong AOT mã máy Tầng 1, xác thực CBGR (`verum_cbgr_validate_ref`,
`verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`) và
thu hồi (`verum_cbgr_invalidate`) kiểm tra tư cách thành viên vùng cấp phát còn sống dưới
khóa bucket của sổ đăng ký cấp phát trước khi đọc các trường thế hệ, kỷ nguyên hoặc
quyền năng. Việc kiểm tra tư cách thành viên dưới khóa ngăn ngừa lỗi trên các vùng
chưa ánh xạ hoặc đã giải phóng (kể cả các trang lớn đã hủy ánh xạ bởi HĐH) và
loại bỏ tranh chấp TOCTOU khi thu hồi đồng thời mà không cần che chắn tín hiệu hay
đọc tiêu đề không kiểm tra sau xác thực. Trình thông dịch cũng kiểm tra sổ đăng ký
cấp phát của mình trước khi đọc tiêu đề cấp phát cầu nối.

Thiết kế runtime nhắm tới thời gian kiểm tra CBGR dưới 15 ns. Đó là ngân sách
hiệu năng, không phải cam kết cho mọi backend hay chứng minh an toàn bộ nhớ.

---

## `Heap<T>` — cấp phát sở hữu duy nhất {#heap-unique-owned-allocation}

`Heap<T>` và `Shared<T>` được khai báo trong `core.base.memory`, không phải trong
`core.mem` — hãy nạp chúng từ `core.base` (`mount core.base.{Heap, Shared};`).
Chúng được tài liệu hóa tại đây vì bố cục của chúng là bộ ba CBGR
(`ptr`, `generation`, `epoch`) và mọi thao tác trên chúng đều đi qua
bộ cấp phát của `core.mem`.

```verum
Heap.new(value) -> Heap<T>                      // hoảng loạn (panic) khi OOM
Heap.new_default() -> Heap<T>                   // T: Default
Heap.new_zeroed() -> Heap<T>
Heap.try_new(value) -> Result<Heap<T>, AllocError>
Heap.from_raw(ptr: &unsafe mut T) -> Heap<T>    // không an toàn (unsafe)
```

### Quyền sở hữu {#ownership}

`Heap<T>` có một chủ sở hữu affine. Tham số truyền theo giá trị chuyển giao chủ sở hữu đó.
Mượn bằng `&Heap<T>` hoặc `&mut Heap<T>` giữ lại quyền sở hữu cho bên gọi.
Một ràng buộc suy diễn kiểu như `let item = Heap.new(value)` mang cùng
hợp đồng sở hữu như một ràng buộc được gán kiểu tường minh.

`into_raw` chuyển giao vùng cấp phát cho bên gọi. Để thu hồi lại nó, hãy truyền
chính con trỏ đó đúng một lần vào `Heap.from_raw` với đúng kiểu phần tử ban đầu.

Một heap có thể sở hữu một hàm hoặc một bao đóng (closure). Chữ ký được lưu của nó
bao gồm kiểu tham số và kiểu trả về, các ngữ cảnh bắt buộc và việc hàm có thể
tạm ngưng (suspend) hay không. Một thao tác kỳ vọng chữ ký khác sẽ thất bại trước khi
hàm gọi lại được lưu bị giải phóng. Một bao đóng giữ các giá trị đã bắt (captured) còn sống
cho đến khi chủ sở hữu cuối cùng giải phóng nó.

Một `List<Heap<T>>` sở hữu từng vùng cấp phát được chèn vào nó. Truyền một giá trị heap
có tên vào `push` chuyển giao trách nhiệm giải phóng vùng cấp phát đó, kể cả khi
hàm thực hiện việc đẩy kết thúc trước khi danh sách được đọc.

### Kiểm tra nội tại {#introspection}

```verum
h.as_ref() -> &T                   h.as_mut() -> &mut T
h.into_inner() -> T                h.into_raw() -> &unsafe mut T
h.leak() -> &mut T                 // rò rỉ có chủ đích; trả về tham chiếu mut thời gian sống tĩnh
h.generation() -> UInt32
h.epoch() -> UInt16
h.capabilities() -> UInt16
h.is_valid() -> Bool
h.is_allocated() / h.is_freed() -> Bool
h.header_generation() / h.header_epoch() / h.header_size()
h.current_epoch() -> UInt16        // kỷ nguyên của tiêu đề, không phải của tham chiếu
```

### Giao thức triển khai {#implements}

`Deref`, `DerefMut`, `Drop`, `Clone` (nếu `T: Clone`),
`Debug`, `Display` (cả hai nếu `T` có), `Eq`, `Ord`, `Hash`,
`Default` (nếu `T: Default`).

Phần triển khai `Heap<T>.clone()` được khai báo sẽ cấp phát một `Heap` mới
chứa kết quả của `T.clone()`. Vùng cấp phát mới không tự làm cho kết quả đó
độc lập đệ quy: các tham chiếu lồng nhau và các tay nắm `Shared` vẫn giữ
mức độ chia sẻ được quy định bởi hợp đồng clone riêng của chúng.
Xem [độ sâu sao chép](/vi/docs/language/memory-model#copy-depth); riêng `T: Clone`
không hứa hẹn một bản chụp cô lập sâu hay được hỗ trợ trên mọi backend.

Trình thông dịch từ chối lệnh gọi `Heap.clone()` tường minh trên vùng cấp phát CBGR
bản địa của nó bằng một chẩn đoán bố cục vật mang; vùng cấp phát CBGR bản địa
không hỗ trợ `Heap.clone()` trong trình thông dịch.
[Kiểm tra vật mang trong trình thông dịch](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs).

---

## `Shared<T>` — đếm tham chiếu nguyên tử {#shared-atomically-ref-counted}

Mỗi lần gọi thành công `Shared.new(value)` tạo một vùng cấp phát riêng biệt.
Clone một tay nắm sẽ thêm một chủ sở hữu mạnh (strong owner) cho cùng vùng cấp phát đó. Nếu `s` khởi đầu
là chủ sở hữu duy nhất, `s.ptr_eq(&copy)` trả về `true` cho `let copy = s.clone();`.
Số đếm mạnh tăng từ một lên hai và trở về một khi `copy` rời khỏi phạm vi.

Một mô-đun tự khai báo `Shared<T>` riêng có thể nhập kiểu chuẩn bằng
`mount core.base.memory.Shared as SharedAllocation;`. Trong mô-đun đó,
`SharedAllocation.new(37)` gọi hàm tạo chuẩn và `Shared.new(36)`
gọi hàm tạo được khai báo cục bộ.

```verum
Shared.new(value) -> Shared<T>
Shared.try_new(value) -> Result<Shared<T>, AllocError>
Shared.new_default() -> Shared<T>               // T: Default

s.clone() -> Shared<T>              // tăng bộ đếm tham chiếu
s.downgrade() -> Weak<T>            // không tăng bộ đếm mạnh
s.strong_count() -> Int
s.weak_count() -> Int
s.is_unique() -> Bool               // strong == 1; KHÔNG cho biết gì về weak
s.get_mut() -> Maybe<&mut T>        // Some khi strong == 1 VÀ weak == 0
s.make_unique() -> &mut T           // sao chép khi ghi (copy-on-write); T: Clone
s.try_unwrap() -> Result<T, Shared<T>>          // Ok khi duy nhất
s.ptr_eq(&other) -> Bool            // cùng vùng cấp phát, không phải cùng giá trị
s.borrow() -> &T                    s.borrow_mut() -> &mut T
s.generation() -> UInt32            s.epoch() -> UInt16
```

Hai điều kiện này khác nhau: sau một lần gọi `downgrade()`,
`is_unique()` vẫn là `true` (bộ đếm mạnh vẫn bằng 1) trong khi `get_mut()`
trả về `Maybe.None` vì vẫn tồn tại một bên quan sát yếu (weak observer).

`Weak<T>` mang cùng bộ ba và không giữ cho giá trị còn sống:

```verum
Weak.from(&shared) -> Weak<T>
w.upgrade() -> Maybe<Shared<T>>     // Some khi đích còn sống
w.is_alive() -> Bool
w.strong_count() -> Int             w.weak_count() -> Int
```

Sao chép một tay nắm yếu làm tăng `weak_count()` thêm một. Hủy bản sao đó
giải phóng một bên quan sát. Vùng cấp phát vẫn khả dụng cho các bên quan sát khác
sau khi chủ sở hữu mạnh cuối cùng bị hủy, và khi đó `upgrade()` trả về `Maybe.None`.

---

## Giao thức bộ cấp phát {#allocator-protocol}

```verum
type Allocator is protocol {
    fn alloc(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    fn alloc_zeroed(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    unsafe fn dealloc(&self, ptr: &unsafe Byte) -> Result<(), AllocError>;
    unsafe fn realloc(&self, ptr: &unsafe Byte, old_size: Int, new_size: Int,
               align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
};
```

Hai điểm về chữ ký đó đóng vai trò then chốt:

* giao thức nhận **`size` và `align` tách biệt**, không nhận `Layout` —
  `Layout` là kiểu trợ giúp được mã container sử dụng, không thuộc giao thức này;
* `alloc` trả về một **bộ ba** `(ptr, generation, epoch)`, không phải một
  con trỏ trần. Đó là các thành phần con trỏ, thế hệ và epoch
  cần thiết để dựng một `ThinRef` đã được xác thực trực tiếp từ kết quả trả về của bộ cấp phát
  thay vì đọc ngược lại từ tiêu đề.

`GlobalAllocator` là phần triển khai mặc định; nó chuyển tiếp tới
`cbgr_alloc` và các hàm đi kèm dưới đây.

### `Layout` {#layout}

```verum
type Layout is {
    public size_:  Int,   // byte
    public align_: Int,   // byte (lũy thừa của 2)
};

implement Layout {
    fn new<T>() -> Layout                                   // T.size, T.alignment
    fn from_size_align(size: Int, align: Int) -> Layout     // panic nếu đầu vào sai
    fn try_from_size_align(size: Int, align: Int)
        -> Result<Layout, AllocError>                        // có thể thất bại
    fn from_size(size: Int) -> Layout                       // căn chỉnh tự nhiên
    fn size(&self) -> Int
    fn align(&self) -> Int
    fn repeat(&self, n: Int) -> Layout                      // bố cục [T; N]
    fn try_repeat(&self, n: Int) -> Result<Layout, AllocError>
    fn extend(&self, other: Layout) -> Layout               // bố cục nối tiếp
    fn try_extend(&self, other: Layout) -> Result<Layout, AllocError>
}
```

`from_size_align` hoảng loạn khi gặp căn chỉnh không hợp lệ (không dương hoặc
không phải lũy thừa của 2) hoặc kích thước âm — hãy dùng `try_from_size_align` ở mọi
ranh giới tin cậy (FFI, đầu vào giải tuần tự hóa).

### `AllocError` {#allocerror}

```verum
type AllocError is
    | OutOfMemory        { public requested: Int }
    | InvalidSize        { public size: Int }
    | InvalidAlignment   { public alignment: Int }
    | MmapFailed         { public code: Int }
    | MunmapFailed       { public code: Int }
    | PageExhausted
    | InvalidPointer
    | CapacityOverflow   { public requested: Int }
    | UnsupportedOs      { public op: Text }
    | AllocationTooLarge { public requested: Int, public max_size: Int }
    ;

e.message() -> Text          // dễ đọc cho người
```

Triển khai `Display` (định tuyến qua `.message()`), `Debug` và `Eq`
(theo từng biến thể; các biến thể mang dữ liệu so sánh dữ liệu kèm theo).

### Bộ cấp phát mặc định — `cbgr_alloc` {#default-allocator-cbgralloc}

```verum
fn cbgr_alloc(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
fn cbgr_alloc_zeroed(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
unsafe fn cbgr_dealloc(ptr: &unsafe Byte) -> Result<(), AllocError>
unsafe fn cbgr_realloc(ptr: &unsafe Byte, old_size: Int, new_size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
```

Giải phóng và thay đổi kích thước thô đòi hỏi phạm vi `unsafe`. Bên gọi sở hữu
độc quyền khối còn sống, cung cấp kích thước ban đầu khi thay đổi kích thước, và chấm dứt mọi
lượt sử dụng địa chỉ cũ khi thành công. Việc thay đổi kích thước thất bại vẫn giữ nguyên
vùng cấp phát ban đầu khả dụng. `cbgr_dealloc` đọc kích thước từ tiêu đề cấp phát.

### Bộ cấp phát theo phạm vi ngữ cảnh {#context-scoped-allocator}

Một hàm khai báo `using [AllocationContext]` để sử dụng bộ cấp phát của bên gọi. Gắn thực thể bằng `provide AllocationContext = AllocationProvider.new(&allocator as &dyn Allocator);`. Một phạm vi lồng nhau có thể cung cấp thực thể riêng của nó. Rời khỏi phạm vi đó sẽ khôi phục nhà cung cấp bao ngoài.

`alloc`, `alloc_zeroed` và `realloc` trả về một con trỏ thô có thể ghi, thế hệ cấp phát và kỷ nguyên. Hãy truyền lại con trỏ đó cho cùng bộ cấp phát. Đối với `MemStackAllocator`, `reset()` làm cho các byte đã đặt trước sẵn sàng tái sử dụng và `shutdown()` giải phóng khối nhớ nền. Hãy dùng xong mọi con trỏ đang mở trước. Arena chỉ có một chủ sở hữu. Hủy bỏ nó sẽ giải phóng khối nhớ nền.

```verum
mount core.base.result.Result;
mount core.intrinsics.runtime.mem_raw.{load_byte, store_byte};
mount core.mem.allocator.{AllocationContext, AllocationProvider, Allocator, AllocError, GlobalAllocator};

fn write_byte() -> Result<Int, AllocError> using [AllocationContext] {
    let (ptr, _, _) = AllocationContext.alloc_zeroed(8, 8)?;
    store_byte(ptr as Int, 73);
    let value = load_byte(ptr as Int);
    unsafe { AllocationContext.dealloc(ptr) }?;
    Result.Ok(value)
}

fn with_global_allocator() -> Result<Int, AllocError> {
    let global: GlobalAllocator = GlobalAllocator;
    provide AllocationContext = AllocationProvider.new(&global as &dyn Allocator);
    write_byte()
}
```

Các thao tác lưu thô độ rộng cố định (`store_byte`, `store_i32`, `store_i64`, và thao tác thô
`*ptr = value`) theo dõi quyền ghi ô cục bộ một cách tự nhiên trong AOT Tầng 1 cũng như
Tầng 0, từ chối các lượt ghi qua con trỏ bắt nguồn từ phép mượn chỉ đọc trong khi
bảo toàn quyền ghi cấp phát được giữ lại xuyên qua `retain_copy`.

### Thống kê heap dạng slab {#slab-heap-statistics}

`AllocatorLocalHeap.new(thread_id)` tạo một heap tường minh (cùng với `TieredAllocator`, `SimpleAllocator` và `MemStackAllocator`). Bản chụp `stats() -> AllocStats` của nó đếm các lượt cấp phát thành công, lượt giải phóng, lượt ánh xạ lớn trực tiếp, tổng số byte đã yêu cầu tích lũy và số trang slab đang được ánh xạ hiện tại. Hàm `mapped_slab_pages()` toàn tiến trình đếm các ánh xạ slab trên toàn bộ các heap này. Một trang trống có thể tiếp tục được giữ ánh xạ để tái sử dụng. Gọi `release_empty_pages()` trên chủ sở hữu để thu gom các ô đã trả về và hủy ánh xạ các trang trống. Kết quả thành công trả về số lượng trang đã được giải phóng.

Đối với khối còn sống lấy trực tiếp từ `cbgr_alloc` hoặc `cbgr_realloc`, hàm không an toàn `get_header_from_ptr` đọc tiêu đề CBGR nội tuyến của nó.

---

## Căn chỉnh {#alignment}

```verum
fn align_up(value: Int, align: Int) -> Int      // core.mem.allocator
fn align_down(value: Int, align: Int) -> Int    // core.mem.allocator
fn aligned_size(size: Int, align: Int) -> Int   // core.mem.size_class
```

Không có `is_aligned(value, align)` — hãy kiểm tra nó bằng
`align_down(value, align) == value`. Các vị từ mức con trỏ nằm trong
`core.intrinsics.memory` (`ptr_is_aligned`, `ptr_is_aligned_to`).

---

## Con trỏ nguy hiểm (Hazard pointer) {#hazard-pointers}

Bên đọc gọi `acquire_hazard(ptr)`, kiểm tra lại nguồn dùng chung đã cung cấp con trỏ, và giữ `HazardGuard` trả về còn sống trong suốt quá trình truy cập. Mỗi luồng có thể giữ tối đa tám guard. Hủy (drop) một guard giải phóng khe của nó để tái sử dụng ngay lập tức, theo bất kỳ thứ tự nào. Phương thức tiêu thụ `guard.release()` kết thúc sự bảo vệ một cách tường minh, và `guard.release_in_place()` xóa trạng thái công bố một cách lũy đẳng (được dùng bởi các hàm hủy của lớp bọc như `ThinRefGuard<T>`).

Luồng sở hữu gỡ bỏ vùng cấp phát khỏi danh sách công bố dùng chung trước khi gọi `unsafe { retire_hazard(ptr, size); }` đúng một lần. Hãy truyền một khối lấy từ `core.mem.allocator.cbgr_alloc` hoặc hàm nội tại cấp thấp `core.intrinsics.runtime.cbgr.cbgr_allocate` cùng kích thước dương ban đầu của nó. Một lượt quét sẽ giải phóng vùng lưu trữ CBGR nền sau khi guard cuối cùng bảo vệ địa chỉ đó bị hủy. `force_reclaim_all()` quét các mục chờ thu hồi từ mọi luồng. `cleanup_thread_hazards()` giải phóng đăng ký của luồng đang gọi. Các guard vẫn còn sống tiếp tục bảo vệ vùng cấp phát của chúng.

Giải tham chiếu có kiểm tra qua `ThinRef<T>.try_deref(&self) -> Result<ThinRefGuard<T>, UseAfterFreeError>` hoặc `deref_thin<T>(thin: &ThinRef<T>) -> Result<ThinRefGuard<T>, UseAfterFreeError>` trả về một `ThinRefGuard<T>` kiểu `affine` theo phạm vi (triển khai `Deref<Target = T>`, `as_ref`, `as_ptr`, `release`, và `Drop`). Sau khi từ chối con trỏ null và trường hợp thiếu quyền đọc, `try_deref` công bố một hazard pointer với thứ tự bộ nhớ `SeqCst` trước khi chạy đầy đủ kiểm tra thế hệ và kỷ nguyên trên mọi tầng thực thi bao gồm cả AOT (không có đường tắt chỉ kiểm tra null), và giữ lại khe hazard đã công bố bên trong `ThinRefGuard<T>` xuyên suốt mọi lượt đọc cho đến khi guard bị hủy. Các phép mượn suy ra qua `*guard` hoặc `guard.as_ref()` bị ràng buộc tĩnh vào phạm vi của guard (`E312` từ chối các phép mượn thoát ra ngoài). `Heap<T>.drop` và `cbgr_dealloc` phối hợp thu hồi thông qua `core.mem.hazard`: thế hệ bị thu hồi ngay lập tức trong khi việc hủy payload và giải phóng bộ nhớ vật lý được hoãn lại cho đến khi tất cả các hazard guard đang hoạt động được giải phóng, thu hồi tất định khi guard bảo vệ cuối cùng bị hủy.

### API miền hazard, guard và thu hồi CBGR {#hazard-domain-guard-and-cbgr-retirement-api}

`HazardGuard`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `hazard_stats`, và `force_reclaim_all` được tái xuất tại `core.mem`. Gắn kết trực tiếp `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `hazard_domain_active`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `cleanup_thread_hazards` cùng các hằng số tinh chỉnh từ `core.mem.hazard`.

```verum
// Tay cầm miền hazard toàn tiến trình (mount từ core.mem.hazard)
public type HazardDomain is {};
public const GLOBAL_HAZARD_DOMAIN: HazardDomain = HazardDomain {};

implement HazardDomain {
    public fn advance_epoch(&self) -> Int;   // AcqRel fetch-add; trả về kỷ nguyên trước đó
    public fn current_epoch(&self) -> Int;   // nạp Acquire
}

// Kiểm tra đường dẫn nhanh: true khi bất kỳ luồng nào đã công bố một hazard pointer
public fn hazard_domain_active() -> Bool;

// Guard công bố một khe kiểu affine
public type affine HazardGuard is { ... };

implement HazardGuard {
    public fn ptr(&self) -> &unsafe Byte;
    public fn is_protecting(&self, ptr: &unsafe Byte) -> Bool;
    public fn release(self);
    public fn release_in_place(&mut self);   // lũy đẳng; kích hoạt thu hồi nếu có mục đang chờ
}

// Thu nhận, thu hồi, tái sử dụng và tháo dỡ luồng
public fn acquire_hazard(ptr: &unsafe Byte) -> HazardGuard;
public unsafe fn retire_hazard(ptr: &unsafe Byte, size: Int);
public unsafe fn retire_cbgr_raw(ptr: &unsafe Byte);
public unsafe fn retire_cbgr_with_drop(ptr: &unsafe mut Byte, drop_fn: async fn(&unsafe mut Byte));
public fn force_reclaim_all();
public fn cleanup_thread_hazards();
```

| Hàm | Hành vi |
|---|---|
| `retire_hazard(ptr, size)` | Vô hiệu hóa thế hệ CBGR và xếp `ptr` (từ `cbgr_alloc` hoặc `core.intrinsics.runtime.cbgr.cbgr_allocate`) vào hàng đợi để `cbgr_deallocate` trì hoãn; kích hoạt `force_reclaim_all()` khi đạt `RETIRED_THRESHOLD`. Hoảng loạn nếu `ptr` là null hoặc `size <= 0`. |
| `retire_cbgr_raw(ptr)` | Được dùng bởi `cbgr_dealloc`. Đi thẳng tới `cbgr_deallocate` khi không có miền hazard hoạt động; ngược lại thu hồi thế hệ (`SeqCst`) và giải phóng ngay nếu không được bảo vệ, hoặc xếp hàng đợi nếu bất kỳ `HazardGuard` nào đang ghim `ptr`. |
| `retire_cbgr_with_drop(ptr, drop_fn)` | Được dùng bởi `Heap<T>.drop`. Thu hồi thế hệ (`SeqCst`) trước, sau đó chạy `drop_fn(ptr)` và `cbgr_deallocate` ngay khi không được bảo vệ, hoặc trì hoãn cả việc hủy payload và giải phóng bộ nhớ cho đến khi guard bảo vệ cuối cùng bị hủy. |
| `GLOBAL_HAZARD_DOMAIN.advance_epoch()` / `current_epoch()` | Tăng hoặc đọc bộ đếm kỷ nguyên của miền hazard một cách nguyên tử (`AcqRel` / `Acquire`). |

### Khả năng quan sát — `HazardStats` {#observability-hazardstats}

```verum
type HazardStats is {
    protected_count: Int,    // số địa chỉ khác null được bảo vệ phân biệt trên mọi luồng
    retired_count:   Int,    // số mục đang chờ thu hồi trên mọi luồng
    thread_count:    Int,    // số luồng đã đăng ký
};

fn hazard_stats() -> HazardStats;

implement HazardStats {
    fn needs_reclaim(&self) -> Bool {
        self.retired_count >= RETIRED_THRESHOLD
    }
    fn estimated_retired_bytes(&self, avg_size: Int) -> Int {
        self.retired_count * avg_size
    }
}
```

### Hằng số {#constants}

```verum
const HAZARD_POINTERS_PER_THREAD: Int = 8;      // số khe mỗi luồng
const RETIRED_THRESHOLD:          Int = 64;     // khấu hao chi phí quét
const MAX_THREADS:                Int = 256;    // giới hạn toàn cục
```

---

## Trình quản lý kỷ nguyên {#epoch-manager}

Một trình quản lý toàn cục duy nhất, truy cập thông qua biến tĩnh `GLOBAL_EPOCH` thay
vì thông qua hàm tạo `global()`:

```verum
static mut GLOBAL_EPOCH: EpochManager;

implement EpochManager {
    fn current_epoch(&self) -> UInt64;
    fn increment_epoch(&mut self) -> UInt64;
    fn wraparound_count(&self) -> Int;
    fn register_callback(&mut self, callback: EpochCallback) -> Int;
    fn unregister_callback(&mut self, id: Int) -> Bool;
    fn register_revocation_callback(&mut self, cb: RevocationCallback) -> Int;
    fn unregister_revocation_callback(&mut self, id: Int) -> Bool;
}

// Các hàm bao bọc cấp mô-đun trên cùng biến tĩnh — nên ưu tiên dùng các hàm này.
fn current_epoch() -> UInt64
fn wraparound_count() -> Int
fn register_epoch_callback(callback: EpochCallback) -> Int
fn unregister_epoch_callback(id: Int) -> Bool
fn register_revocation_callback(callback: RevocationCallback) -> Int
fn unregister_revocation_callback(id: Int) -> Bool

type EpochCallback is fn(UInt64);
type RevocationCallback is fn(&unsafe Byte, UInt32, UInt32, UInt16);
```

Bộ đếm kỷ nguyên toàn cục và bộ đếm quay vòng (wraparound) được đọc từ cùng trình quản lý ghi nhận các thay đổi thế hệ. Một lượt tăng kỷ nguyên cập nhật các bộ đếm trước khi gọi các hàm gọi lại đã đăng ký. Trình quản lý chụp nhanh danh sách hàm gọi lại của nó dưới khóa và nhả khóa trước khi thực thi các hàm gọi lại. Gỡ bỏ một hàm gọi lại sẽ ngăn nó xuất hiện trong các bản chụp kế tiếp.

`MemHeaderView.from_header(&header)` ghi nhận các cờ cấp phát tại thời điểm tạo bản chụp. Gọi `flags()` trên bản chụp đó sẽ trả về giá trị đã ghi nhận bất chấp các thay đổi sau này đối với tiêu đề.

Khớp kỷ nguyên là một phần tách biệt của quá trình xác thực bản chụp. Bộ cấp phát cầu nối
của trình thông dịch và bộ cấp phát CBGR mã máy sử dụng bộ cấp phát thế hệ có giới hạn:
thao tác cấp phát từ chối khi cạn kiệt thay vì quay vòng, và thu hồi một vùng cấp phát
sẽ đặt thế hệ của nó về không. Một yêu cầu cấp phát thế hệ tường minh sử dụng cùng
bộ cấp phát đó và phát sinh lỗi runtime khi cạn kiệt; nó không thu hồi các vùng cấp phát
đang tồn tại. Các quy tắc này không làm cho siêu dữ liệu đã giải phóng trở nên an toàn để truy cập.

Đối với trình quản lý kỷ nguyên của thư viện chuẩn:

* bộ đếm có kiểu **`UInt64`**, nhưng chỉ 16 bit thấp của nó đi vào một
  tham chiếu — đó là nửa `EPOCH_MAX: UInt16 = 0xFFFF` của
  `epoch_and_caps`;
* nó tăng lên khi có lời gọi `increment_epoch()`, không chạy theo bộ định thời.
  `DEFAULT_SYNC_INTERVAL = 1000` là số lượng **phép kiểm tra** giữa các lần
  nạp lại trong `EpochCache` theo từng luồng, không phải mili-giây.

```verum
type EpochCache is { cached_epoch: UInt64, checks_since_sync: Int,
                     sync_interval: Int };

fn get_thread_epoch_cache() -> &mut EpochCache;
fn cached_epoch() -> UInt64;
fn invalidate_epoch_cache();

// Điều khiển kỷ nguyên tất định chỉ dùng cho kiểm thử
fn reset_for_tests();
fn increment_epoch_for_tests() -> UInt64;
```

---

## Quyền năng {#capabilities}

`core.mem.capability` (được tái xuất đầy đủ tại `core.mem`) định nghĩa dàn quyền năng đơn điệu được mang trong 16 bit thấp của mọi `ThinRef` và `FatRef`. Quyền năng chỉ có thể bị suy giảm (thu hẹp) — một khi đã bị gỡ bỏ, quyền không thể được khôi phục nếu không tạo một tham chiếu mới từ chủ sở hữu có đặc quyền cao hơn.

```verum
// Các cờ bit thô, một bit cho mỗi quyền năng.
const CAP_READ:      UInt16 = 1 << 0;
const CAP_WRITE:     UInt16 = 1 << 1;
const CAP_EXECUTE:   UInt16 = 1 << 2;
const CAP_DELEGATE:  UInt16 = 1 << 3;
const CAP_REVOKE:    UInt16 = 1 << 4;
const CAP_BORROWED:  UInt16 = 1 << 5;
const CAP_MUTABLE:   UInt16 = 1 << 6;
const CAP_NO_ESCAPE: UInt16 = 1 << 7;
const CAP_ALL:       UInt16 = 0x00FF;   // các bit 8..15 chưa được gán

// Các tổ hợp có tên, định nghĩa theo các bit ở trên.
const CAP_READ_ONLY:     UInt16 = CAP_READ;
const CAP_READ_WRITE:    UInt16 = CAP_READ | CAP_WRITE;
const CAP_OWNED:         UInt16 = CAP_READ | CAP_WRITE | CAP_DELEGATE
                                | CAP_REVOKE | CAP_MUTABLE;
const CAP_BORROW_SHARED: UInt16 = CAP_READ | CAP_BORROWED;
const CAP_BORROW_MUT:    UInt16 = CAP_READ | CAP_WRITE | CAP_BORROWED
                                | CAP_MUTABLE;
const CAP_EXECUTABLE:    UInt16 = CAP_READ | CAP_EXECUTE;

// Kiểu bao bọc an toàn kiểu cho tám bit quyền năng bộ nhớ.
public type MemCapability is
    | Read | Write | Execute | Delegate
    | Revoke | Borrowed | Mutable | NoEscape
    ;

implement MemCapability {
    public fn to_bit(&self) -> UInt16;
    public fn is_present(&self, flags: UInt16) -> Bool;
}
```

### Các hàm trợ giúp quyền năng (`core.mem.capability`) {#capability-helpers-core-mem-capability}

Toàn bộ các hàm trợ giúp bên dưới được tái xuất từ `core.mem`:

| Danh mục | Hàm | Ngữ nghĩa |
|---|---|---|
| **Bao chứa** | `has_capability(flags: UInt16, cap: UInt16) -> Bool` | `true` khi `(flags & cap) != 0`. |
| **Bao chứa** | `has_all_capabilities(flags: UInt16, required: UInt16) -> Bool` | `true` khi mọi bit trong `required` đều có mặt trong `flags`. |
| **Suy giảm** | `attenuate(flags: UInt16, mask: UInt16) -> UInt16` | Chỉ giữ lại các bit trong `flags & mask` (thu hẹp đơn điệu). |
| **Suy giảm** | `remove_capability(flags: UInt16, to_remove: UInt16) -> UInt16` | Xóa các bit được chỉ định (`flags & !to_remove`). |
| **Vị từ** | `can_delegate(flags: UInt16) -> Bool` | Kiểm tra `CAP_DELEGATE`. |
| **Vị từ** | `can_revoke(flags: UInt16) -> Bool` | Kiểm tra `CAP_REVOKE`. |
| **Vị từ** | `is_borrowed(flags: UInt16) -> Bool` | Kiểm tra `CAP_BORROWED`. |
| **Vị từ** | `can_mutate(flags: UInt16) -> Bool` | Đòi hỏi **cả** `CAP_MUTABLE` và `CAP_WRITE`. |
| **Vị từ** | `can_execute(flags: UInt16) -> Bool` | Kiểm tra `CAP_EXECUTE`. |
| **Ủy quyền** | `delegate_capability(parent_caps: UInt16, requested: UInt16) -> Maybe<UInt16>` | Trả về `Maybe.Some(requested)` khi và chỉ khi `can_delegate(parent_caps)` và `has_all_capabilities(parent_caps, requested)`; ngược lại `Maybe.None`. |
| **Thu hồi** | `revoke_capability(caps: UInt16, to_revoke: UInt16) -> Maybe<UInt16>` | Trả về `Maybe.Some(caps & !to_revoke)` khi và chỉ khi `can_revoke(caps)`; ngược lại `Maybe.None`. |
| **Mẫu sẵn** | `owned_capabilities() -> UInt16` | Trả về `CAP_OWNED`. |
| **Mẫu sẵn** | `shared_borrow_capabilities() -> UInt16` | Trả về `CAP_BORROW_SHARED`. |
| **Mẫu sẵn** | `mutable_borrow_capabilities() -> UInt16` | Trả về `CAP_BORROW_MUT`. |
| **Xác thực** | `validate_read(flags: UInt16) -> Bool` | Đòi hỏi `CAP_READ`. |
| **Xác thực** | `validate_write(flags: UInt16) -> Bool` | Đòi hỏi cả `CAP_WRITE` và `CAP_MUTABLE`. |
| **Xác thực** | `validate_execute(flags: UInt16) -> Bool` | Đòi hỏi `CAP_EXECUTE`. |
| **Đóng gói** | `pack_epoch_caps(epoch: UInt16, capabilities: UInt16) -> UInt32` | Đóng gói kỷ nguyên vào các bit 16..31 và quyền năng vào các bit 0..15. |
| **Đóng gói** | `unpack_epoch(epoch_and_caps: UInt32) -> UInt16` | Trích xuất kỷ nguyên 16 bit cao từ từ nhớ tham chiếu. |
| **Đóng gói** | `unpack_caps(epoch_and_caps: UInt32) -> UInt16` | Trích xuất quyền năng 16 bit thấp từ từ nhớ tham chiếu. |

```verum
mount core.mem.{
    MemCapability, CAP_OWNED, CAP_READ_ONLY, CAP_WRITE,
    delegate_capability, revoke_capability, pack_epoch_caps, unpack_epoch, unpack_caps,
};

fn main() {
    let sub = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(MemCapability.Read.is_present(sub));
    assert(!MemCapability.Write.is_present(sub));
    assert(delegate_capability(sub, CAP_READ_ONLY).is_none()); // không có CAP_DELEGATE

    let ro_owner = revoke_capability(CAP_OWNED, CAP_WRITE).unwrap();
    let packed = pack_epoch_caps(7_u16, ro_owner);
    assert_eq(unpack_epoch(packed), 7_u16);
    assert_eq(unpack_caps(packed), ro_owner);
}
```

Được nhúng vào 16 bit **thấp** của trường `epoch_and_caps` trên
tham chiếu — `unpack_caps` là `(epoch_and_caps & 0xFFFF) as UInt16`.
`Database with [Read]` biên dịch thành một tham chiếu chỉ bật `CAP_READ`;
mọi nỗ lực gọi phương thức ghi sẽ vấp phải phép kiểm tra tại thời điểm biên dịch
đối chiếu với tập quyền năng yêu cầu của phương thức đó.

---

## `GenerationalArena` {#generationalarena}

Một **arena cấp phát tuyến tính (bump arena) trên byte**, không phải slotmap: nó không tổng quát (generic),
nó trả về địa chỉ thô (`Int`) thay vì tay nắm định kiểu, và không có
`ArenaHandle`, `insert`, `get` hay `remove`. Không có gì được giải phóng riêng lẻ —
`reset()` giải phóng mọi khối đã rút lui, tái sử dụng bộ đệm đang hoạt động, và tăng
một bộ đếm thế hệ dùng chung để vô hiệu hóa đồng loạt mọi tham chiếu đang trỏ vào arena.

```verum
type GenerationalArena is { ... };

GenerationalArena.new(capacity: Int) -> GenerationalArena
GenerationalArena.with_config(config: ArenaConfig) -> GenerationalArena

a.alloc(size: Int) -> Int                        // địa chỉ; 0 khi thất bại
a.alloc_aligned(size: Int, alignment: Int) -> Int // không tự động mở rộng trên đường dẫn này
a.reset()                     // giải phóng các khối đã rút lui, tái sử dụng bộ đệm hoạt động, tăng thế hệ
a.destroy()                   // giải phóng toàn bộ khối và đánh dấu arena đã hủy

a.generation() -> Int         a.used() -> Int        a.capacity() -> Int
a.remaining() -> Int          a.alloc_count() -> Int a.reset_count() -> Int
a.is_destroyed() -> Bool      a.contains_ptr(ptr: Int) -> Bool

// Lưu và khôi phục lùi vị trí con trỏ cấp phát qua các khối trong cùng một thế hệ.
type ArenaSnapshot is { ... };
a.snapshot() -> ArenaSnapshot
a.restore(snap: ArenaSnapshot) -> Bool     // false nếu đã cũ hoặc có reset() xen vào
```

### Mở rộng ghim theo khối {#chunked-pinning-growth}

`GenerationalArena.new(capacity)` tạo một arena kích thước cố định thông qua
`ArenaConfig.fixed(capacity)`. Khi được tạo với một `ArenaConfig` có thể mở rộng
(như `ArenaConfig.default()` hoặc `ArenaConfig.custom(initial, max, growth)`),
`alloc(size)` sử dụng cơ chế **mở rộng ghim theo khối (chunked pinning growth)**:
khi khối đang hoạt động không thể đáp ứng yêu cầu, arena cấp phát một khối mới
được điền số không và ghim cố định khối trước đó tại chỗ thay vì di dời hay giải phóng
bộ nhớ cũ. Do đó, các con trỏ thô hiện có và các tay nắm `ArenaRegion` nội bộ vẫn
hợp lệ tại đúng địa chỉ của chúng cho đến khi được tua lại qua `restore()`, vô hiệu hóa
qua `reset()`, hoặc giải phóng qua `destroy()`.

- `alloc(size)` mở rộng tối đa tới `config.max_capacity` trên tất cả các khối còn sống;
  đặt `max_capacity == 0` trong `ArenaConfig.custom` sẽ chọn chế độ **mở rộng
  không giới hạn** (chỉ bị giới hạn bởi cấp phát HĐH và biên số nguyên).
- `alloc_aligned(size, alignment)` **không** kích hoạt tự động mở rộng — nó
  trả về `0` khi cấp phát đã căn chỉnh vượt quá dung lượng của khối đang hoạt động
  (hoặc khi `alignment` không dương hay không phải lũy thừa của hai).
  Hãy định trước dung lượng ban đầu khi các lượt cấp phát cần căn chỉnh vượt quá
  `ARENA_ALIGNMENT`.
- `used()` và `capacity()` báo cáo tổng số trên **toàn bộ các khối còn sống**
  (khối đang hoạt động cộng với các khối đã rút lui được ghim).
- `remaining()` báo cáo số byte còn lại của **khối đang hoạt động** trước khi
  mở rộng (`active_capacity - active_used`).
- `contains_ptr(ptr)` kiểm tra sự bao chứa địa chỉ trên cả khối đang hoạt động
  lẫn toàn bộ các khối đã rút lui được ghim (chỉ kiểm tra địa chỉ; không xác thực thế hệ).

### Bản chụp nhanh, đặt lại và tháo dỡ {#snapshots-reset-and-teardown}

`snapshot()` ghi lại vị trí của arena qua các khối (tổng số byte đã dùng,
chỉ mục khối đang hoạt động, độ lệch trong khối đang hoạt động, số lượt cấp phát, thế hệ, và
phiên bản tua lại). `restore(snap)` tua lại xuyên qua ranh giới các khối khi
arena đã mở rộng sau thời điểm chụp: nó giải phóng khối đang hoạt động cùng mọi khối đã rút lui
mới hơn, khôi phục khối của bản chụp thành khối đang hoạt động, rồi lùi con trỏ cấp phát
cũng như `alloc_count`. `restore` trả về `false` nếu bản chụp đã cũ (khác arena,
có `reset()` hoặc `destroy()` xen vào, hoặc bản chụp thuộc một nhánh tua lại đã bị hủy bỏ).

`restore` tua lại **mà không** tăng thế hệ, nên các tham chiếu thô trỏ vào
khoảng đã lùi trở nên bất hợp lệ về địa chỉ (và các khối đã giải phóng bị hủy ánh xạ)
mà không gây lỗi kiểm tra thế hệ CBGR; các tay nắm `ArenaRegion` nội bộ
cũng ghi nhận phiên bản tua lại để các cấp phát đã loại bỏ không bao giờ được hồi sinh.
`reset()` mới là thao tác làm tăng thế hệ để CBGR phát hiện tham chiếu cũ: nó giải phóng
toàn bộ các khối đã rút lui, đưa thống kê phần đã rút lui về không, đặt lại con trỏ cấp phát
và `alloc_count` của bộ đệm đang hoạt động về `0` trong khi giữ bộ đệm đang hoạt động
được ánh xạ để tái sử dụng, và tăng `generation` cùng `reset_count`.

`GenerationalArena` không có triển khai `Drop`: hãy gọi `destroy()`
một cách tường minh để giải phóng cả các khối đã rút lui lẫn bộ đệm đang hoạt động và
đánh dấu arena đã hủy (`is_destroyed() == true`).

`GenerationalArena` **không** triển khai `Allocator` — để cài đặt một
bộ cấp phát tuyến tính cho một phạm vi, hãy dùng `MemStackAllocator` (xem
[bộ cấp phát theo phạm vi ngữ cảnh](#context-scoped-allocator)).

Arena là lựa chọn chuẩn mực cho:
- Cây AST (vòng đời bộ phân tích cú pháp)
- Đối tượng engine trò chơi (theo phạm vi khung hình)
- Dữ liệu theo phạm vi yêu cầu (tác vụ máy chủ web)

### Cấu hình — `ArenaConfig` {#configuration-arenaconfig}

```verum
type ArenaConfig is {
    initial_capacity: Int,    // byte
    max_capacity:     Int,    // byte; 0 = mở rộng không giới hạn
    growth_factor:    Int,    // phần trăm; 200 = nhân đôi khi mở rộng
};
```

| Hàm tạo | Ban đầu / tối đa / tăng trưởng |
|---|---|
| `ArenaConfig.default()` | 64 KiB / 256 MiB / 200% (2×) |
| `ArenaConfig.fixed(capacity: Int)` | `capacity` / `capacity` / 100% (không mở rộng) |
| `ArenaConfig.custom(initial, max, growth)` | byte tường minh; `max == 0` cho phép mở rộng không giới hạn |

### Lỗi — `ArenaError` {#errors-arenaerror}

```verum
type ArenaError is
    | OutOfMemory       { requested: Int, available: Int }
    | ExceedsMaxCapacity { requested: Int, max: Int }
    | InvalidAlignment   { alignment: Int }
    | AlreadyDestroyed
    ;

e.message() -> Text                  // trình định dạng dễ đọc cho người
```

Triển khai `Display` (định tuyến qua `.message()`), `Debug` (hiển thị
tên biến thể và dấu ngoặc nhọn dữ liệu kèm theo), `PartialEq`, và `Eq`.

### Hằng số {#constants-1}

```verum
const DEFAULT_ARENA_CAPACITY: Int = 65_536;       // 64 KiB
const MAX_ARENA_CAPACITY:     Int = 268_435_456;  // 256 MiB
const DEFAULT_GROWTH_FACTOR:  Int = 200;          // 200% = nhân đôi
const ARENA_ALIGNMENT:        Int = 8;            // từ 64-bit
const ARENA_GEN_INITIAL:      Int = 1;            // khớp với CBGR GEN_INITIAL
```

---

## Bộ cấp phát phân đoạn (nội bộ) {#segment-allocator-internal}

```verum
// Các hằng số phân vùng
const SEGMENT_SIZE:           Int = 32 * 1024 * 1024;   // 32 MiB
const SLICE_SIZE:             Int = 64 * 1024;          // 64 KiB
const SLICES_PER_SEGMENT:     Int = 512;                // 32 MiB ÷ 64 KiB
const SEGMENT_ALIGN:          Int = SEGMENT_SIZE;
const SMALL_PAGE_SIZE:        Int = SLICE_SIZE;
const MEDIUM_PAGE_SIZE:       Int = 8 * SLICE_SIZE;     // 512 KiB
const LARGE_PAGE_THRESHOLD:   Int = MEDIUM_PAGE_SIZE;

// Các byte trạng thái lát cắt
const SLICE_FREE:             UInt8 = 0;
const SLICE_USED:             UInt8 = 1;
const SLICE_SPAN_START:       UInt8 = 2;
const SLICE_SPAN_CONTINUE:    UInt8 = 3;

// Các loại phân đoạn
const SEGMENT_NORMAL:         UInt8 = 0;
const SEGMENT_HUGE:           UInt8 = 1;

type Segment is MemSegment;             // bí danh
type SegmentError is
    | MmapFailed   { code: Int }
    | MunmapFailed { code: Int }
    | OutOfMemory
    | UnsupportedOs { op: Text }
    ;

fn segment_alloc(thread_id: UInt64) -> Result<&mut MemSegment, SegmentError>;
fn segment_free(seg: &mut MemSegment);
fn segment_abandon(seg: &mut MemSegment);
fn ptr_to_segment(ptr: &unsafe Byte) -> &MemSegment;
fn get_segment_stats() -> SegmentStats;   // cùng với SliceInfo theo từng lát cắt
```

Các lượt cấp phát được gom nhóm thành `BIN_COUNT` (73) lớp kích thước giãn cách theo khoảng ~12,5%
(`SIZE_CLASSES`, `BIN_HUGE`, `BIN_FULL`, `QUEUE_COUNT`,
`SMALL_SIZE_MAX`, `MEDIUM_SIZE_MAX`, `LARGE_SIZE_MAX`,
`HUGE_SIZE_THRESHOLD`, `PageKind`, `SizeClassStats`, cùng các hàm trợ giúp
`size_to_bin`, `bin_to_size`, `slices_for_bin`, `page_size_for_bin`,
`blocks_per_page`, `aligned_size`, `is_small_size`, `is_medium_size`,
`is_large_size`, `is_huge_size`, `page_kind_for_bin`, `optimal_bin`,
`fragmentation_percent` trong `size_class.vr`). Các đối tượng nhỏ được lấy từ
phân đoạn cục bộ luồng thông qua `segment_alloc`; các cấp phát vừa / lớn được
theo dõi sổ sách riêng biệt.

---

## `LocalHeap` {#localheap}

```verum
type LocalHeap is { ... };

// Vòng đời
init_thread_heap() -> Result<(), HeapError>
shutdown_thread_heap()
unsafe fn get_heap() -> Result<&mut LocalHeap, HeapError>;

// Khóa mã hóa con trỏ danh sách tự do (tái xuất từ `core.mem`)
init_encoding_keys()
encoding_keys_are_seeded() -> Bool

// Cấp phát (Tầng 0: thông qua `cbgr_alloc` của CBGR thay vì gọi trực tiếp)
heap_alloc(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_alloc_zeroed(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_free(ptr: &unsafe Byte) -> Result<(), HeapError>
heap_free_validated(ptr: &unsafe Byte, gen: UInt32, epoch: UInt16)
    -> Result<(), HeapError>

// Khả năng quan sát
get_heap_stats() -> HeapStats
```

`heap_alloc` trả về `(ptr, generation, epoch)`. Đối với cấp phát dạng slab, thế hệ là thế hệ nền của trang cộng với bộ đếm khe của nó. Một cấp phát khổng lồ chuyên biệt lấy cả hai giá trị từ tiêu đề phân đoạn. Truyền thế hệ và kỷ nguyên đã lưu vào `heap_free_validated`. Mỗi thao tác heap mượn heap của luồng hiện tại trong suốt thời gian thực thi lời gọi. Bên gọi lấy tham chiếu khả biến bằng `get_heap` phải giải phóng nó trước thao tác heap tiếp theo hoặc lệnh tắt heap. Lượt cấp phát đầu tiên lấy ID luồng hiện tại từ HĐH. Nếu ID không khả dụng, kết quả trả về là `ThreadIdUnavailable`. Việc đọc thống kê giữ nguyên một heap chưa khởi tạo mà không đụng chạm tới nó.

`init_encoding_keys()` khởi tạo hạt giống khóa mã hóa con trỏ heap tiến trình (`ENCODE_KEY`) từ nguồn entropy của HĐH qua `core.sys.common.random_bytes`, thực hiện tối đa 2 lần thử lại có giới hạn để thu được giá trị khác không và cài đặt khóa bằng phép so sánh-hoán đổi nguyên tử (`AcqRel`/`Acquire`). Lời gọi có tính lũy đẳng (idempotent), và mỗi trang slab đã khởi tạo sở hữu khóa riêng được chọn cho nó, nên việc thử lại nguồn entropy không thể làm hỏng các liên kết danh sách tự do hiện có. `encoding_keys_are_seeded() -> Bool` là vị từ trạng thái 1-bit báo cáo xem khóa mã hóa con trỏ heap tiến trình đã được gieo hạt giống hay chưa mà không tiết lộ bất kỳ bit khóa nào. Cả hai hàm đều được tái xuất từ `core.mem`.

### `HeapStats` {#heapstats}

```verum
type HeapStats is {
    alloc_count:     UInt64,
    dealloc_count:   UInt64,
    bytes_allocated: UInt64,
    bytes_freed:     UInt64,
    live_count:      UInt64,
    live_bytes:      UInt64,
    pages_in_use:    UInt32,
    segments_owned:  UInt32,
};

HeapStats.new() -> HeapStats   // mọi trường đều bằng không — hàm khởi tạo bootstrap
```

### Lỗi — `HeapError` {#errors-heaperror}

```verum
type HeapError is
    | OutOfMemory
    | PageExhausted
    | ThreadIdUnavailable
    | InvalidPointer
    | InvalidSize        { size: Int }
    | InvalidAlignment   { alignment: Int }
    | SegmentError       { inner: SegmentError }    // From<SegmentError>
    | UseAfterFree
    ;
```

| | |
|---|---|
| `e.message() -> Text` | dễ đọc cho người |
| `HeapError.from(seg_err: SegmentError) -> HeapError` | triển khai `From` |

Triển khai `Display` (định tuyến qua `.message()`), `Debug` và `Eq`
(theo từng biến thể; các biến thể mang dữ liệu so sánh dữ liệu kèm theo).

### Hằng số {#constants-2}

```verum
const DIRECT_LOOKUP_SIZE:        Int    = 129;   // wsize 0..128 (đường dẫn nhanh không khóa)
const PAGE_HEADER_SIZE:          Int    = 128;   // khai báo trong size_class.vr,
                                                 // nơi blocks_per_page sử dụng nó

const PAGE_FLAG_IN_FULL_QUEUE:   UInt16 = 0x0001;
const PAGE_FLAG_HAS_ALIGNED:     UInt16 = 0x0002;
const PAGE_FLAG_ZERO_INIT:       UInt16 = 0x0004;
```

Mỗi luồng sở hữu heap riêng của mình. Một lượt giải phóng xuyên luồng thêm khối được trả lại vào danh sách nguyên tử của trang sở hữu nó.

Mỗi trang slab dành riêng 128 byte (`PAGE_HEADER_SIZE`) cho `HeapPageHeader` của nó. Vùng lưu trữ khối liên tiếp theo sau bởi một byte thế hệ cho mỗi khối. `blocks_per_page(bin)` tính toán cho cả hai vùng này. Một trang 64 KiB chứa được 7.267 khối 8 byte.

`PageQueue.peek()` trả về địa chỉ đã ánh xạ của trang đầu hàng đợi. Các phương thức không an toàn `push_front`, `push_back` và `remove` đòi hỏi một hàng đợi được sở hữu độc quyền. Một trang đã liên kết phải tiếp tục được ánh xạ tại cùng địa chỉ cho đến khi bị gỡ bỏ. Gỡ bỏ một trang thuộc về hàng đợi khác sẽ trả về `false` và giữ nguyên trạng thái của cả hai hàng đợi.

---

## Các kiểu lỗi CBGR {#cbgr-error-types}

Bề mặt xác thực tham chiếu trả về hai kiểu lỗi: bản ghi `UseAfterFreeError` và kiểu tổng 4 biến thể `RevocationError`.

### `UseAfterFreeError` — kiểu bản ghi {#useafterfreeerror-record-type}

```verum
public type UseAfterFreeError is {
    expected_gen:   UInt32,
    expected_epoch: UInt16,
    actual:         Maybe<(UInt32, UInt16)>,
    type_name:      Text,
    description:    Text,
};

implement UseAfterFreeError {
    public fn new(
        expected_gen: UInt32, actual_gen: UInt32,
        expected_epoch: UInt16, actual_epoch: UInt16,
        type_name: Text,
    ) -> UseAfterFreeError;
    public fn null_pointer(type_name: Text) -> UseAfterFreeError;
    public fn capability_violation(capability: Text, type_name: Text) -> UseAfterFreeError;

    public fn expected_snapshot(&self) -> (UInt32, UInt16);
    public fn actual_snapshot(&self) -> Maybe<(UInt32, UInt16)>;
    public fn type_name(&self) -> &Text;
    public fn message(&self) -> Text;
}
```

`expected_snapshot()` trả về thế hệ và kỷ nguyên được lưu trong tham chiếu.
`actual_snapshot()` trả về `Maybe.Some((generation, epoch))` khi phép kiểm tra
quan sát được cả hai giá trị. Một tham chiếu null, một lần từ chối quyền năng,
lỗi không khớp chủ sở hữu hoặc phép kiểm tra cấp phát chỉ trả về một giá trị boolean
sẽ mang `Maybe.None`. `type_name()` xác định kiểu giá trị. `message()` mô tả lý do từ chối.
Triển khai `Display`, `Debug`, `PartialEq` và `Eq`.

```verum
mount core.base.memory.Heap;
mount core.mem.capability.CAP_READ;
mount core.mem.thin_ref.thin_ref_from_heap;

fn set_value(slot: &mut Int) { *slot = 53; }

fn main() {
    let (mut owner, snapshot) = unsafe { thin_ref_from_heap(Heap.new(41), CAP_READ) };
    let err = snapshot.try_with_mut(&mut owner, set_value).unwrap_err();
    assert(err.actual_snapshot().is_none());
    assert(err.message().contains(&"write"));
    assert(*owner.as_ref() == 41);
}
```

Dùng `UseAfterFreeError.new(expected_gen, actual_gen, expected_epoch, actual_epoch, type_name)`
khi có sẵn cả hai giá trị quan sát được. `null_pointer(type_name)` và
`capability_violation(capability, type_name)` tạo các thông báo chẩn đoán
tương ứng. `Display` và `Debug` đều bao gồm thông điệp này.

### `RevocationError` — kiểu tổng 4 biến thể {#revocationerror-4-variant-sum}

```verum
public type RevocationError is
    | NullPointer          { type_name: Text }
    | CapabilityViolation  { type_name: Text }
    | AlreadyRevoked       { type_name: Text }
    | Internal             { type_name: Text, reason: Text }
    ;

implement RevocationError {
    public fn null_pointer(type_name: Text) -> RevocationError;
    public fn capability_violation(type_name: Text) -> RevocationError;
    public fn already_revoked(type_name: Text) -> RevocationError;
    public fn internal_error(type_name: Text, reason: Text) -> RevocationError;
    public fn message(&self) -> Text;
}
```

Triển khai `Display`, `Debug`, `PartialEq` và `Eq`.

---

## Vòng kiểm toán quyền năng {#capability-audit-ring}

Hệ thống CBGR ghi lại mọi chuyển đổi trạng thái quyền năng dưới dạng một
`CapEvent` và ghi nhận nó vào một bộ đệm vòng đơn nhà sản xuất / đa
người tiêu thụ không khóa (`cap_audit_ring.vr`). Các bên quan sát — trình xử lý
hậu kiểm hoảng loạn (panic post-mortem), trình giám sát runtime và giao diện gỡ lỗi —
đọc các sự kiện gần đây thông qua `recent(n)`.

### `CapEventKind` — thẻ 6 biến thể {#capeventkind-6-variant-tag}

```verum
type CapEventKind is
    | Revoke         // quyền năng bị thu hồi (ví dụ: ghi→đọc)
    | Attenuate      // quyền năng bị thu hẹp (giữ lại tập con)
    | RefIncr        // tăng bộ đếm tham chiếu
    | RefDecr        // giảm bộ đếm tham chiếu
    | GenBump        // trường thế hệ được tăng lên (đường dẫn giải phóng)
    | EpochAdvance   // tăng kỷ nguyên để bảo vệ quay vòng
    ;
```

### `CapEvent` — bản ghi 8 trường {#capevent-8-field-record}

```verum
type CapEvent is {
    kind:                CapEventKind,
    seq:                 UInt64,    // do vòng đệm gán khi ghi nhận; 0 = chưa ghi nhận
    ptr_id:              UInt64,    // địa chỉ con trỏ người dùng CBGR, dùng làm định danh ổn định
    generation_before:   UInt32,
    generation_after:    UInt32,    // bằng nhau khi sự kiện không tăng nó
    capabilities_before: UInt16,
    capabilities_after:  UInt16,    // bằng nhau khi sự kiện không chạm tới quyền năng
    timestamp_ns:        UInt64,    // đồng hồ đơn điệu; 0 khi không hỗ trợ
};
```

Trường cuối cùng là một **dấu thời gian (timestamp)**, không phải kỷ nguyên — vòng đệm
ghi lại thời điểm chuyển đổi xảy ra, và kỷ nguyên không nằm trong sự kiện này.

| | |
|---|---|
| `CapEvent.new(kind, ptr_id, gen_before, gen_after, caps_before, caps_after, timestamp_ns) -> CapEvent` | trả về seq=0 |
| `event.bumped_generation() -> Bool` | true đối với Revoke + GenBump |


`bumped_generation()` **dựa theo loại sự kiện (kind-driven)**, không dựa theo hiệu số: nó trả về
`true` khi và chỉ khi loại là `Revoke` hoặc `GenBump`, bất kể
các giá trị thế hệ trước/sau có khác nhau hay không. Ngữ nghĩa dựa trên ý định này
khớp với hợp đồng chú thích tài liệu và được chốt cố định trong bộ kiểm thử
kiểm toán.

### API của vòng đệm {#ring-api}

```verum
const CAP_AUDIT_RING_CAPACITY: Int = 256;       // lũy thừa của 2 để chia lấy dư hiệu quả

is_enabled() -> Bool
enable()                                         // có tính lũy đẳng
disable()
count() -> UInt64                                // số thứ tự cuối cùng đã đặt chỗ kể từ khi đặt lại
recent(n: Int) -> List<CapEvent>                 // bị chặn bởi min(n, số phần tử đang có trong vòng)

// Mỗi hàm ghi chỉ nhận những trường mà loại của riêng nó có thể thay đổi, và mỗi hàm
// trả về số thứ tự ghi nhận (0 khi vòng đệm đang tắt).
record_revoke(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
              caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_attenuate(ptr_id: UInt64, generation: UInt32,
                 caps_before: UInt16, caps_after: UInt16,
                 timestamp_ns: UInt64) -> UInt64
record_ref_incr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_ref_decr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_gen_bump(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
                caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16,
                     timestamp_ns: UInt64) -> UInt64   // toàn cục; ptr_id = 0

commit(event: CapEvent) -> UInt64                // phần đuôi dùng chung của các hàm ghi
```

`count()` trả về số thứ tự đặt chỗ mới nhất. Một bên ghi có thể vẫn đang công bố sự kiện đó tại thời điểm bộ đếm được đọc. Tắt ghi nhận vẫn bảo toàn bộ đếm và các mục hiện có.

`recent(n)` kiểm tra tối đa 256 khe và trả về các sự kiện theo thứ tự tăng dần của số thứ tự. Một yêu cầu không dương trả về danh sách rỗng. Bên đọc giữ một khe trong khi sao chép dữ liệu của nó và bỏ qua khe đang bị chiếm hoặc đã bị ghi đè. Mỗi sự kiện trả về là một bản chụp độc lập, nên các lượt ghi nhận sau đó và thao tác đặt lại trong kiểm thử vẫn giữ nguyên nội dung đã trả về.

Tại gốc bao quát `core.mem`, các hàm trợ giúp vòng không tiền tố được tái xuất dưới tên
`commit_cap_event`, `recent_cap_events`, `cap_event_count`,
`enable_cap_audit`, `disable_cap_audit` và `cap_audit_is_enabled`.

---

## Chẩn đoán chỉ đọc {#read-only-diagnostics}

`core.mem.diagnostics` là giao diện kiểm tra nội tại — không có thao tác
gây biến đổi. Được sử dụng bởi trình xử lý hậu kiểm hoảng loạn, trình giám sát runtime
và các tích hợp trình gỡ lỗi.

### `MemHeaderView` — bản chụp tiêu đề cấp phát {#memheaderview-snapshot-of-an-allocation-header}

```verum
type MemHeaderView is {
    generation:   UInt32,
    epoch:        UInt16,   // 16 bit thấp của epoch_and_caps trong tiêu đề
    capabilities: UInt16,   // 16 bit cao của cùng từ nhớ đó
    size:         UInt32,
    alignment:    UInt32,
    type_id:      UInt32,
    flags:        UInt32,
    ref_count:    UInt32,
};

MemHeaderView.from_header(header: &AllocationHeader) -> MemHeaderView
```

### `CallFrame` — mục dấu vết ngăn xếp {#callframe-stack-trace-entry}

```verum
type CallFrame is {
    function:            Text,   // rỗng khi phân giải ký hiệu thất bại
    file:                Text,   // rỗng khi bỏ lỡ bản đồ nguồn
    line:                Int,    // đánh chỉ mục từ 1; 0 = không rõ
    column:              Int,    // đánh chỉ mục từ 1; 0 = không rõ
    instruction_pointer: UInt64, // 0 là giá trị đánh dấu "không có khung"
};

implement CallFrame {
    fn from_ip(ip: UInt64) -> CallFrame;   // khung chưa phân giải ký hiệu
}
```

### Các hàm {#functions}

```verum
header_view_of(header: &AllocationHeader) -> MemHeaderView
live_allocations() -> List<MemHeaderView>
live_allocation_count() -> Int
current_call_stack(skip: Int) -> List<CallFrame>
```

Việc kết nối phía nhà sản xuất (ghi các bản chụp `MemHeaderView` từ bộ cấp phát
trên mỗi `cbgr_alloc`, điền ngăn xếp lời gọi từ thông tin gỡ lỗi VBC)
thuộc trách nhiệm của bộ cấp phát CBGR và trình gỡ lỗi trình thông dịch —
những phần đó được kiểm thử riêng biệt.

---

## Thao tác bộ nhớ thô {#raw-memory-operations}

Có hai họ hàm và chúng không thể thay thế cho nhau.

`core.intrinsics.memory` — nhận tham chiếu, được hạ tầng xuống phép nội tại
LLVM cùng tên:

```verum
fn memcpy(dst: &mut Byte, src: &Byte, count: USize)
fn memmove(dst: &mut Byte, src: &Byte, count: USize)   // an toàn khi chồng lấn
fn memset(dst: &mut Byte, val: Byte, count: USize)
fn memcmp(a: &Byte, b: &Byte, count: USize) -> Int
```

`core.intrinsics.runtime.mem_raw` — nhận **địa chỉ**, kèm phần dự phòng
cho trình thông dịch viết bằng Verum, dành cho mã nắm giữ địa chỉ thô
thay vì tham chiếu:

```verum
fn memcpy_addr(dst: Int, src: Int, n: Int) -> Int
fn memmove_addr(dst: Int, src: Int, n: Int) -> Int      // an toàn khi chồng lấn
fn memset_addr(dst: Int, value: Int, n: Int) -> Int
fn memcmp_addr(a: Int, b: Int, n: Int) -> Int
fn strlen(s: Int) -> Int                                // kết thúc bằng NUL
fn strcmp(a: Int, b: Int) -> Int
```

Cả hai họ đều bỏ qua CBGR. Chỉ sử dụng trong phần triển khai bộ cấp phát,
ranh giới FFI, hoặc khi bạn có thể chứng minh tính an toàn bằng phương pháp khác.

Khi các thao tác từ 8 byte thô (`ptr_read`, `ptr_write`) truy cập vào con trỏ
được xuất ra từ `List<Int>.as_ptr()` / `as_mut_ptr()` hoặc vùng nhớ nền ô giá trị
của `Deque<Int>`, runtime theo dõi dải nhớ nền đã xuất đó xuyên suốt Tầng 0 và
Tầng 1 (bảo toàn mã hóa/giải mã ô giá trị Verum và thu hồi các phép chiếu
trước khi vùng nhớ nền bị giải phóng) mà không làm thay đổi ngữ nghĩa từ máy thuần túy
cho bộ nhớ `cbgr_alloc` thô, `List<Byte>` đóng gói chặt, hoặc bộ đệm ngoại lai.

`core.base.memory.zero(&mut first, count)` đòi hỏi phạm vi `unsafe`. Bên gọi
cung cấp một vùng cấp phát có quyền ghi độc quyền bao phủ `count` giá trị
liên tiếp và đảm bảo rằng các byte 0 tạo thành một biểu diễn hợp lệ cho từng
giá trị. Số lượng phần tử phải không âm và tổng số byte phải vừa trong
`Int`. Thao tác này ghi đè các giá trị trước đó mà không chạy hàm hủy của chúng.

---

## Hằng số {#constants-3}

```verum
// Bố cục và cờ của AllocationHeader (core.mem.header)
const HEADER_SIZE:     Int    = 32;
const HEADER_ALIGN:    Int    = 32;
const GEN_INITIAL:     UInt32 = 1;
const GEN_MAX:         UInt32 = 0xFFFF_FFFE;
const GEN_UNALLOCATED: UInt32 = 0;

// Các hằng số bit của AllocationFlags
const FLAG_PINNED:      UInt32 = 1 << 0;
const FLAG_LEAKED:      UInt32 = 1 << 1;
const FLAG_SHARED:      UInt32 = 1 << 2;
const FLAG_WEAK:        UInt32 = 1 << 3;
const FLAG_CAPABILITY:  UInt32 = 1 << 4;
const FLAG_ARENA:       UInt32 = 1 << 5;
const FLAG_NUMA_PINNED: UInt32 = 1 << 6;
const FLAG_LARGE:       UInt32 = 1 << 7;
const FLAG_BORROWED:    UInt32 = 1 << 8;

const EPOCH_MAX:       UInt16 = 0xFFFF;       // core.mem.epoch
const DEFAULT_SYNC_INTERVAL: Int = 1000;      // chu kỳ đồng bộ lại bộ đệm kỷ nguyên

const SSO_CAPACITY:    Int = 23;              // core.text — dung lượng nội tuyến
const PAGE_SIZE:       Int = 65536;           // core.mem.allocator — 64 KiB,
                                              // tức là 16 trang HĐH kích thước 4 KiB
```

`PAGE_SIZE` ở đây là trang của **bộ cấp phát**, không phải trang của HĐH; hằng số
4096 byte nằm ở `core.sys.common.PAGE_SIZE` (kiểu `USize`).

---

## Lỗi {#errors}

Ba kiểu lỗi được khai báo mỗi kiểu một lần ở phía trên: `UseAfterFreeError`
và `RevocationError` tại mục [Các kiểu lỗi CBGR](#cbgr-error-types),
`AllocError` tại mục [Giao thức bộ cấp phát](#allocerror).

Khi xảy ra vi phạm CBGR, runtime sẽ:
1. Tạo một `UseAfterFreeError` với đầy đủ ngữ cảnh chẩn đoán.
2. Gọi trình xử lý hoảng loạn (panic handler) đã cài đặt (mặc định: hủy bỏ tiến trình kèm dấu vết
   ngăn xếp).

---

## Các tầng thực thi CBGR {#cbgr-execution-tiers}

Bộ chọn riêng của `core.mem` là `CbgrTier` — có bốn biến thể, không phải hai, và
không có `ExecutionMode` hay `current_mode()`:

```verum
type CbgrTier is
    | Interpreter    // xác thực đầy đủ
    | BaselineJit
    | OptimizingJit
    | Aot            // xác thực tối thiểu
    ;

fn get_execution_tier() -> CbgrTier;
fn set_execution_tier(tier: CbgrTier);
```

Các hàm thăm dò runtime nằm trong `core.intrinsics.runtime.tier`:

```verum
fn is_interpreted() -> Bool    // chỉ true dưới trình thông dịch VBC
fn get_tier() -> UInt8         // 0 = VBC, 1 = JIT cơ bản,
                               // 2 = JIT tối ưu hóa, 3 = AOT
```

Dưới AOT, cả hai đều là hằng số tại thời điểm biên dịch. Tầng thực thi quyết định cách
tạo phép kiểm tra CBGR, không quyết định việc nó có chạy hay không:

- **Trình thông dịch**: kiểm tra bằng phần mềm ở mọi lần giải tham chiếu, thông qua mã lệnh VBC
  `Deref` / `DerefMut` — đường dẫn an toàn mặc định, vì
  trình thông dịch xác thực mọi tham chiếu bất kể
  tầng CBGR tĩnh của tham chiếu đó.
- **AOT**: mỗi tầng CBGR được hạ tầng thành một chuỗi mã riêng biệt trong
  LLVM IR. Tham chiếu tầng 0 phát sinh mẫu lệnh nạp-so sánh-rẽ nhánh;
  tham chiếu tầng 1 được phân tích thoát (escape analysis) chứng minh an toàn được lược bỏ thành một
  lệnh nạp trực tiếp (0 ns); tham chiếu tầng 2 `&unsafe T` biên dịch thành một
  lệnh nạp trực tiếp không kiểm tra.

Không có tầng JIT nào ở giữa; một chương trình Verum chạy hoặc trong
trình thông dịch hoặc dưới dạng mã máy đã biên dịch AOT. `CbgrTier.BaselineJit`,
`CbgrTier.OptimizingJit` và các giá trị `1` / `2` của `get_tier` là các tên
dành riêng không bao giờ được chọn hay trả về — hãy coi giá trị tầng khác không là
"đã biên dịch", chứ không phải "đã biên dịch JIT".

---

## Xem thêm {#cross-references}

- **[Ngôn ngữ → mô hình bộ nhớ](/vi/docs/language/memory-model)** — câu chuyện ở cấp người dùng.
- **[Ngôn ngữ → tham chiếu](/vi/docs/language/references)** — `&T` / `&checked T` / `&unsafe T`.
- **[Ngôn ngữ → CBGR](/vi/docs/language/cbgr)** — mô hình khái niệm.
- **[Kiến trúc → cấu trúc nội bộ CBGR](/vi/docs/architecture/cbgr-internals)** — cấu trúc dữ liệu + thuật toán.
- **[intrinsics](/vi/docs/stdlib/intrinsics)** — `ptr_read`, `ptr_write`, `volatile_load/store`.
- **[sys](/vi/docs/stdlib/sys)** — `os_alloc` / `os_free` cấp hệ điều hành bên dưới bộ cấp phát phân đoạn.
