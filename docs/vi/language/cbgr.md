---
sidebar_position: 12
title: CBGR
description: "Tài liệu Verum: CBGR."
locale: "vi"
canonicalId: "language/cbgr"
canonicalSha256: "f46ad7be4a29bcd9"
slug: "/vi/docs/language/cbgr"
---

# CBGR — Tham chiếu thế hệ dựa trên quyền năng {#cbgr-capability-based-generational-references}

**CBGR (tham chiếu thế hệ dựa trên quyền năng)** là cơ chế an toàn bộ
nhớ mặc định của Verum cho các tham chiếu `&T`. Nó phát hiện lỗi
dùng-sau-khi-giải-phóng (use-after-free) và giải-phóng-kép (double-free)
tại thời điểm chạy trong **ngân sách thiết kế `< 15 ns`** cho mỗi lần
giải tham chiếu (đo được ở mức **~1.2–1.7 ns** trên các header nóng) —
nhanh hơn một lời gọi `malloc`, chậm hơn một truy cập thanh ghi.

Trang này giải thích ý tưởng cốt lõi. Để xem chi tiết cấu trúc dữ liệu,
hãy xem **[Cấu trúc nội tại CBGR](/vi/docs/architecture/cbgr-internals)**.

## Vấn đề đặt ra {#the-problem}

Quản lý bộ nhớ thủ công gặp sự cố khi bạn giải tham chiếu một con trỏ sau
khi đối tượng của nó đã bị giải phóng. Bộ thu gom rác (garbage
collection) giải quyết điều này bằng cách không chịu giải phóng cho đến
khi không còn ai chạm tới được đối tượng; cái giá phải trả là các đợt
tăng vọt độ trễ và đánh mất quyền kiểm soát.

Verum muốn có cả quyền kiểm soát _lẫn_ sự an toàn. CBGR là điểm dung hòa
đó.

## Ý tưởng gói gọn trong một đoạn văn {#the-idea-in-one-paragraph}

Mỗi cấp phát trên heap mang theo một **tiêu đề (header)** nhỏ chứa một
**bộ đếm thế hệ (generation counter)**. Mỗi tham chiếu bao gồm một bản
sao của thế hệ mà nó được cấp phát tương ứng. Khi bạn giải tham chiếu,
môi trường chạy so sánh hai giá trị này. Nếu chúng khớp, đối tượng vẫn
là đúng đối tượng bạn từng nhận tham chiếu tới, và phép truy cập được
tiếp tục. Nếu chúng khác nhau, đối tượng đã bị giải phóng (hoặc bị thu
hồi) và phép truy cập bị từ chối.

## Hình dạng của một tham chiếu {#what-a-reference-looks-like}

**`ThinRef<T>` — 16 byte:**

| Độ lệch | Kích thước | Trường          | Mục đích                             |
|--------:|-----------:|-----------------|--------------------------------------|
|       0 | 8 B        | `pointer`       | địa chỉ đối tượng                    |
|       8 | 4 B        | `generation`    | bộ đếm ứng với lúc cấp phát          |
|      12 | 4 B        | `epoch / caps`  | kỷ nguyên phạm vi + vectơ bit quyền năng |

Đối với các kiểu chưa xác định kích thước (unsized), lát cắt (slice),
đối tượng giao thức và tham chiếu nội tại, môi trường chạy dùng
`FatRef<T>` — tổng cộng 32 byte. Nó xếp chồng ba trường lên trên một
`ThinRef`: một từ siêu dữ liệu 8 byte (độ dài cho lát cắt, con trỏ vtable
cho `dyn`), một độ lệch 4 byte (cho tham chiếu nội tại), và một trường
dự trữ 4 byte để căn lề và dùng cho tương lai.

## Hình dạng của một tiêu đề (header) {#what-a-header-looks-like}

**`AllocationHeader` — 32 byte, `@repr(C, align(32))`, đặt ngay trước phần tải dữ liệu (payload) của đối tượng (`core/mem/header.vr`):**

| Độ lệch | Kiểu | Trường | Mục đích |
|--------:|------|--------|----------|
| 0 | `UInt32` | `size` | kích thước payload theo byte (không gồm header) |
| 4 | `UInt16` | `alignment` | căn lề người dùng yêu cầu (kiểm tra ≤ 4096) |
| 6 | `UInt16` | `base_offset` | địa chỉ header − địa chỉ gốc malloc (khoảng bù căn lề đầu) |
| 8 | `UInt32` | `generation` | bộ đếm thế hệ hiện tại (nguyên tử; tăng khi giải phóng / thu hồi) |
| 12 | `UInt32` | `epoch_and_caps` | từ nguyên tử đóng gói: `UInt16` epoch (độ lệch 12, 16 bit thấp) + `UInt16` capabilities (độ lệch 14, 16 bit cao) |
| 16 | `UInt32` | `type_id` | định danh kiểu lúc chạy |
| 20 | `UInt32` | `flags` | cờ trạng thái cấp phát |
| 24 | `UInt32` | `ref_count` | bộ đếm tham chiếu nguyên tử (bắt đầu từ 1) |
| 28 | `UInt32` | `total` | toàn bộ kích thước malloc (khoảng bù đầu + header 32 byte + kích thước người dùng) |

`generation` (`UInt32` tại độ lệch 8) và `epoch_and_caps` (`UInt32` tại
độ lệch 12) nằm kề nhau trên ranh giới 8-byte để vừa khít vào một phép nạp
nguyên tử `Acquire` 64-bit duy nhất trên đường dẫn nóng; giải phóng hoặc thu hồi
một đối tượng sẽ cập nhật chúng với thứ tự `Release`/`AcqRel`. Xem
**[kiến trúc → cấu trúc nội tại CBGR](/vi/docs/architecture/cbgr-internals#allocationheader)**
để biết bố cục bit chính xác.

## Phép kiểm tra {#the-check}

Trong mã người dùng, các tham chiếu `&T` và `&mut T` thông thường tự động
mang kiểm tra hợp lệ CBGR, trong khi `&checked T` lược bỏ phép kiểm tra lúc
chạy một khi phân tích thoát chứng minh được tính an toàn:

```verum
fn read_point(p: &Int) -> Int {
    *p
}

fn add_checked(a: &checked Int, b: &checked Int) -> Int {
    *a + *b
}

fn main() {
    let x = Heap.new(40);
    let y = 2;
    assert_eq(read_point(&*x) + add_checked(&checked y, &checked 0), 42);
}
```

Về mặt khái niệm, mỗi phép giải tham chiếu Tầng 0 thực hiện một phép kiểm tra
thế hệ và kỷ nguyên:

```text
deref(r: ThinRef<T>) -> &T:
    hdr = allocation_header(r.pointer)
    if hdr.generation != r.generation || hdr.epoch != r.epoch:
        panic("use after free / expired reference")
    return &*r.pointer
```

Ba lệnh nạp, một phép so sánh, một nhánh điều kiện — giữ cho bước xác thực
Tầng 0 nằm gọn trong ngân sách thiết kế `< 15 ns` của Verum (mô hình tham chiếu
ba tầng). Bản thân cơ chế được mô tả tại
[Kiến trúc → Cấu trúc nội tại CBGR](/vi/docs/architecture/cbgr-internals).

Ở Tầng 1 AOT bản địa, bước xác thực lúc chạy (`verum_cbgr_validate_ref`,
`verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`) và
thu hồi (`verum_cbgr_invalidate`) xác minh tư cách thành viên cấp phát còn
sống dưới khóa ngăn (bucket lock) của sổ đăng ký cấp phát trước khi đọc
các trường thế hệ, kỷ nguyên hoặc quyền năng. Điều này ngăn chặn lỗi
truy cập trên các vùng cấp phát chưa ánh xạ hoặc đã giải phóng (bao gồm
các trang lớn đã gỡ ánh xạ ở tầng OS) và triệt tiêu các cuộc tranh đua
TOCTOU khi thu hồi đồng thời mà không cần che tín hiệu hay đọc header
chưa kiểm tra sau khi xác thực.

Phép giải tham chiếu có kiểm tra thông qua `ThinRef<T>.try_deref` hoặc
`deref_thin` trả về một `ThinRefGuard<T>` có phạm vi `affine`
(`Deref<Target = T>`, `as_ref`, `as_ptr`, `release`, và `Drop`). Sau khi
từ chối con trỏ null và trường hợp thiếu quyền năng đọc, nó công bố một
con trỏ nguy hiểm (hazard pointer) với thứ tự bộ nhớ `SeqCst` trước khi
chạy kiểm tra thế hệ và kỷ nguyên đầy đủ trên mọi tầng thực thi bao gồm
cả AOT (không có đường vòng chỉ kiểm tra null) và giữ khe hazard đó
xuyên suốt mọi lượt đọc cho tới khi bị hủy, qua đó ràng buộc tĩnh các
lượt mượn suy ra với phạm vi của guard. `Heap<T>.drop` và `cbgr_dealloc`
thu hồi thế hệ ngay lập tức trong khi trì hoãn việc hủy payload và giải
phóng vật lý cho đến khi các hazard guard đang hoạt động được nhả ra,
thu hồi một cách tất định khi guard bảo vệ cuối cùng bị hủy.

## Vì sao không chỉ kiểm tra biên (bounds-check)? {#why-not-just-bounds-check}

Kiểm tra biên ngăn việc đánh chỉ mục vượt quá phạm vi; nó hoàn toàn bất
lực trước các con trỏ cũ sau khi giải phóng. Ngược lại, CBGR ngăn truy
cập qua con trỏ cũ nhưng tự nó không kiểm tra biên của chỉ mục. Chúng là
hai cơ chế an toàn trực giao — và Verum sử dụng cả hai.

## Tràn vòng thế hệ (Generation wraparound) {#generation-wraparound}

Số thế hệ có kích thước 32-bit. Ở tốc độ một cấp phát trên một đối tượng
mỗi nano-giây, hiện tượng tràn vòng mất ~4,3 giây. Để ngăn việc tái sử
dụng lại một số thế hệ trong khi các tham chiếu cũ vẫn trỏ tới nó, bộ
cấp phát sử dụng **kỷ nguyên (epochs)**: khi số thế hệ 32-bit bị tràn vòng,
một phép CAS nguyên tử sẽ tăng kỷ nguyên 16-bit lên và đặt lại số thế hệ
(kỷ nguyên tiến lên một cách tường minh khi tràn vòng, không dựa vào đồng hồ
chạy nền định kỳ), làm mất hiệu lực các tham chiếu mang dấu kỷ nguyên trước
đó. Việc này được môi trường chạy xử lý tự động.

## Các bit quyền năng {#capability-bits}

Từ `epoch / caps` của một tham chiếu được phân chia giữa định danh kỷ
nguyên và **tám bit quyền năng**, rút ra từ một tập cố định với tính chất
**thu hẹp đơn điệu (monotonic attenuation)** (các quyền năng chỉ có thể
bị gỡ bớt đi khi tham chiếu được truyền qua lại):

| Bit | Tên          | Ý nghĩa                                                    |
|-----|--------------|------------------------------------------------------------|
| 0   | `READ`       | cho phép đọc (được bật cho mọi tham chiếu đang sống)       |
| 1   | `WRITE`      | cho phép ghi                                               |
| 2   | `EXECUTE`    | đích có thể gọi thực thi                                   |
| 3   | `DELEGATE`   | có thể trao sang một ngữ cảnh khác                         |
| 4   | `REVOKE`     | bên nắm giữ có thể thu hồi các bản sao đang lưu hành       |
| 5   | `BORROWED`   | đây là một lượt mượn, không phải chủ sở hữu                |
| 6   | `MUTABLE`    | ngữ nghĩa `&mut` (truy cập độc quyền)                      |
| 7   | `NO_ESCAPE`  | gợi ý tối ưu hóa — không thể thoát ra ngoài                |

Đây là cách `Database with [Read]` trở thành một giá trị lúc chạy — tham
chiếu `Database` bị xóa bit `Write`, và một lời gọi tới
`Database.write(...)` sẽ thất bại tại phép kiểm tra quyền năng vốn chỉ
tốn một lệnh AND cộng một lệnh rẽ nhánh (~1 ns).

Tại thời điểm biên dịch, quan hệ kiểu con quyền năng chỉ cưỡng chế phép thu hẹp
đơn điệu theo một chiều duy nhất:

    một giá trị [ReadWrite] ở nơi yêu cầu [Read]    được chấp nhận
    một giá trị [Read] ở nơi yêu cầu [ReadWrite]    error<E411>

`ReadWrite` cấp quyền `Read` và `Write`, còn `Admin` cấp mọi quyền, do
đó việc trao bớt một quyền năng không cần nghi thức rườm rà — chỉ cần
truyền giá trị. Việc tự nhận thêm quyền năng bị từ chối: "một quyền năng
có thể được trao bớt đi, không bao giờ có thể tự lấy thêm".

Tại các vị trí gọi hàm, phép thu hẹp diễn ra trực tiếp từ tập quyền năng
đã khai báo của tham số. Các tham chiếu cũng có thể được thu hẹp tường
minh bằng `r.attenuate(Capability.ReadOnly)` hoặc
`r.attenuate(Capability.ReadWrite)`, vốn mã hóa một mặt nạ bit quyền
năng CBGR chuẩn xác (`READ` hoặc `READ | WRITE`) và cưỡng chế tính không
mở rộng đơn điệu xuyên suốt cả Tầng 0 (trình thông dịch VBC (mã byte
Verum)) và Tầng 1 (AOT bản địa) cho `ThinRef`, `FatRef`, các khe chiếu
(projected slots), và các lượt mượn trường được phơi bày. Việc thu hẹp
một tham chiếu chỉ đọc hoặc đã thu hẹp bằng `Capability.ReadWrite` không
bao giờ lấy lại được quyền ghi, và các quyền năng không được hỗ trợ hoặc
mặt nạ quyền năng giả mạo ở tầng truyền dẫn (wire) đều bị từ chối tường
minh trong quá trình sinh mã, giải mã bytecode, điều phối Tầng 0 và hạ
bậc Tầng 1. Các quyền mượn chỉ đọc cục bộ cũng được cưỡng chế bản địa
trên các lệnh lưu thô độ rộng cố định (`store_byte`, `store_i32`,
`store_i64`, và phép gán thô `*ptr = value`), nhờ đó một con trỏ suy xuất
từ một lượt mượn bất biến không thể vượt qua cơ chế bảo vệ chỉ đọc.

## Khi nào phép kiểm tra được lược bỏ {#when-the-check-is-elided}

Trình biên dịch phát sinh phép kiểm tra CBGR đầy đủ (hướng tới `< 15 ns`) cho
`&T`. Nó **không phát sinh gì cả** cho `&checked T` — phân tích thoát
(escape analysis) (một trong mười một bước phân tích thời điểm biên dịch
trong `verum_cbgr`) đã chứng minh phép kiểm tra là không cần thiết.
Chứng minh đó được lưu lại trong các tạo tác biên dịch; bạn có thể kiểm
tra xem những tham chiếu nào đã được thăng hạng bằng lệnh:

```bash
$ verum analyze --escape
CBGR Escape Analysis Report
  Functions analyzed: 12
  Tier 1 (0ns):       47 references promoted (94.0%)
  Tier 0 (~1.5ns):     3 references retained (6.0%)
```

Hoặc kết xuất toàn bộ bộ phân tích với `verum analyze --all`. Trên mã
nguồn viết theo chuẩn mực ngôn ngữ, tỷ lệ thăng hạng thông thường đạt
60–95%.

## Thực thi phân tầng {#tiered-execution}

Trong trình thông dịch VBC, các phép kiểm tra CBGR chạy bằng phần mềm.
Trong backend LLVM AOT, chúng được hạ bậc xuống các lệnh mã máy gốc và
thường xuyên được bộ tối ưu của LLVM gộp gọn khi nằm kề nhau hoặc bên
trong các vòng lặp hẹp. Trong các nhân GPU (GPU kernels), CBGR bị tắt
theo thiết kế (các nhân vận hành trên một vùng bộ nhớ tách biệt với các
truy cập đã được kiểm tra tĩnh).

## Số liệu hiệu năng {#performance-numbers}

Ngân sách thiết kế kiến trúc của Verum cho phép xác thực CBGR Tầng 0 là
`< 15 ns` mỗi lần kiểm tra. Các vi chuẩn (microbenchmark) Criterion trong
`crates/verum_cbgr/benches/production_targets.rs` đo được các thủ tục xác
thực trên đường dẫn nóng thấp hơn nhiều so với ngân sách đó:

| Thao tác | Đo được / mục tiêu | Ghi chú |
|-----------|-------------------|---------|
| Giải tham chiếu `&checked T` / `&unsafe T` | Chi phí kiểm tra `0 ns` | Đã kiểm chứng lúc biên dịch hoặc chứng minh thủ công; không nạp header CBGR |
| Kiểm tra CBGR `&T` hợp lệ | `~1.6 ns` (mục tiêu `< 15 ns`) | Xác thực thế hệ + kỷ nguyên trên header nóng trong cache |
| Kiểm tra CBGR `&T` không hợp lệ | `~1.2 ns` | Từ chối đường dẫn nhanh khi lệch thế hệ |
| Lô 100 phép kiểm tra `&T` | `~1.25 ns` / phép kiểm tra | Xác thực header được khấu hao trên cache nóng |

Hãy đo lại trên phần cứng mục tiêu của bạn bằng `cargo bench -p verum_cbgr --bench production_targets`.
Header được đặt liền kề với vùng cấp phát để các mẫu truy cập điển hình giữ
nó nằm cùng một dòng cache với phần tải (payload).

## Mô hình tư duy {#mental-model}

Hãy hình dung CBGR là việc **đánh đổi một chi phí hằng số nhỏ trên mỗi
lần giải tham chiếu để loại bỏ hoàn toàn cả một lớp lỗ hổng bảo mật
của CVEs**. Ở mức vài nano-giây cho mỗi lần kiểm tra, chi phí này gần như vô
hình trong đa số mã nguồn. Đối với các vòng lặp nóng, phân tích thoát (escape analysis) sẽ
lược bỏ phép kiểm tra. Đối với những đoạn mã mà bộ phân tích không thể
tự suy diễn, bạn có thể chủ động yêu cầu `&checked T` và để trình biên
dịch chỉ cho bạn biết phần nào cần tái cấu trúc.

## Xem thêm {#see-also}

- **[Tham chiếu](/vi/docs/language/references)** — ba tầng tham chiếu từ
  góc độ người dùng.
- **[Cấu trúc nội tại CBGR](/vi/docs/architecture/cbgr-internals)** — môi
  trường chạy, thuật toán phân tích thoát và chi tiết triển khai.
- **[Công cụ → analyze](/vi/docs/tooling/cli)** — chạy báo cáo thăng
  hạng CBGR.
