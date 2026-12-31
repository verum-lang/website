---
sidebar_position: 3
title: core.diagnostics
description: "Bao gói nội quan thời gian chạy chỉ đọc — PanicReport, khung nhìn cấp phát CBGR, vòng kiểm toán quyền năng, khung gọi hàm và ảnh chụp tác vụ bất đồng bộ."
status: partial
status_detail: "core-tests/diagnostics có độ bao phủ trình thông dịch một phần trên PanicReport, cấu thành Location và định dạng ngữ cảnh panic; các trình dựng runtime TaskInfo bất đồng bộ và MemHeaderView vẫn đang được theo dõi."
locale: "vi"
canonicalId: "stdlib/diagnostics"
canonicalSha256: "4d9a0e270849fc1a"
slug: "/vi/docs/stdlib/diagnostics"
---

# `core.diagnostics` {#core-diagnostics}

`core.diagnostics` là bao gói quan sát hướng tới người dùng của Verum (Vành 4, `language-services`, được định nghĩa trong `core/diagnostics.vr`). Mô-đun này kết hợp các bề mặt nội quan chỉ đọc từ ba lớp thấp hơn thành một đích nhập ổn định và bổ sung `PanicReport` để lắp ghép các bản kết xuất panic đa lớp:

| Mô-đun nguồn | Vành | Bề mặt được tái xuất bởi `core.diagnostics` |
| --- | --- | --- |
| `core.base.panic` | 0 (`primitive`) | `PanicInfo`, `Location` |
| `core.mem.diagnostics` | 1 (`platform`) | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count`, `CallFrame`, `current_call_stack` |
| `core.mem.cap_audit` / `core.mem.cap_audit_ring` | 1 (`platform`) | `CapEvent`, `CapEventKind`, `CAP_AUDIT_RING_CAPACITY`, các hàm trợ giúp `record_*`, các hàm ghi nhận/truy vấn/bật-tắt vòng |
| `core.async.diagnostics` | 3 (`runtime`) | `TaskInfo`, `TaskLifecycleState` |

Hãy nhập (`mount`) từ `core.diagnostics` thay vì đi thẳng vào các mô-đun cục bộ theo từng lớp để mã ứng dụng và hook xử lý panic được cách ly khỏi các thay đổi bố cục nội bộ.

## Bảo đảm thiết kế {#design-guarantees}

- **Ảnh chụp chỉ đọc.** Mọi kiểu chẩn đoán đều là ảnh chụp siêu dữ liệu truyền theo giá trị. Không kiểu nào để lộ trạng thái thời gian chạy khả biến, phần tiếp tục (continuation) thô của tác vụ, future, hay con trỏ tải trọng `&unsafe T` có thể vượt qua CBGR hoặc cơ chế hủy bất đồng bộ.
- **An toàn xuyên luồng.** Giá trị ảnh chụp không chứa tham chiếu mượn trỏ vào ngăn xếp đã panic hoặc khung bộ thực thi đang sống, vì vậy các báo cáo có thể đi qua ranh giới luồng và tuần tự hóa vào nhật ký một cách an toàn.
- **Chi phí thời gian chạy tùy chọn.** Việc tái xuất không tốn chi phí khi không được tham chiếu, và vòng kiểm toán quyền năng khởi đầu ở trạng thái tắt phía sau một cổng nguyên tử (`enable_cap_audit` / `disable_cap_audit`) để đường dẫn nóng CBGR giữ nguyên ngân sách xác thực dưới 15 ns.

## Chọn nguyên thủy chẩn đoán {#choosing-a-diagnostic-primitive}

| Nhu cầu | Nguyên thủy | Ghi chú |
| --- | --- | --- |
| Lắp ghép bản kết xuất tại điểm panic kết hợp ngữ cảnh luồng, tác vụ và CBGR | `PanicReport` (`PanicReport.from_info`, `format_panic_context`) | `Display` một dòng gọn nhẹ cho các đường dẫn OOM; bản kết xuất nhiều phần cho nhật ký sự cố |
| Kiểm tra tiêu đề cấp phát CBGR hoặc số lượng cấp phát đang sống | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count` | Ảnh chụp chỉ đọc truyền theo giá trị mà không để lộ con trỏ tải trọng `&unsafe` |
| Kiểm toán các bước kiểm tra quyền năng CBGR theo yêu cầu | `CapEvent`, `CapEventKind`, `enable_cap_audit` / `disable_cap_audit` | Mặc định tắt phía sau một cổng nguyên tử để không làm ảnh hưởng đường dẫn nóng dưới 15 ns |
| Chụp các khung gọi hàm theo thứ tự từ trong cùng ra ngoài | `CallFrame`, `current_call_stack(skip)` | Truyền `1` để bỏ qua khung panic-hook hoặc `0` để bắt đầu ngay tại điểm chụp |
| Chụp ảnh siêu dữ liệu tác vụ bộ thực thi bất đồng bộ | `TaskInfo`, `TaskLifecycleState` | Ảnh chụp siêu dữ liệu an toàn xuyên luồng mà không mượn các phần tiếp tục đang sống |
| Bộ đếm, biểu đồ tần suất hoặc span phân tán liên tục trên môi trường sản xuất | [`core.metrics`](/vi/docs/stdlib/metrics) / [`core.tracing`](/vi/docs/stdlib/tracing) | Dùng các mô-đun đo từ xa vận hành thay vì ảnh chụp chẩn đoán khi xảy ra sự cố |

## Bắt đầu nhanh {#quick-start}

Khởi tạo một `PanicReport` từ `PanicInfo`, bồi đắp thêm ngữ cảnh luồng, tác vụ, CBGR hoặc ngăn xếp cuộc gọi hiện có, rồi định dạng nó thành một mục nhật ký một dòng gọn nhẹ (`Display`) hoặc một bản kết xuất nhiều phần (`format_panic_context`):

```verum
mount core.diagnostics.{PanicReport, PanicInfo, Location};

fn main() {
    let info = PanicInfo {
        message: "index out of bounds".clone(),
        location: Maybe.Some(Location.new("src/buffer.vr".clone(), 42, 13)),
    };

    let report = PanicReport.from_info(info)
        .with_thread_name("worker-3".clone());

    // Tóm tắt một dòng qua Display:
    // [FATAL] panic[msg=index out of bounds,thread=worker-3]
    print(f"[FATAL] {report}");

    // Bản kết xuất thụt lề nhiều phần:
    print(report.format_panic_context());
}
```

## `PanicReport` {#panicreport}

`PanicReport` là bản ghi tổng hợp của bao gói cho các bản kết xuất tại điểm panic. Chỉ `info` là bắt buộc; mọi trường khác phản ánh ngữ cảnh có thể tồn tại hoặc không tại điểm panic (mã đồng bộ so với tác vụ bộ thực thi so với vi phạm con trỏ CBGR).

```verum
public type PanicReport is {
    public info: PanicInfo,
    public task: Maybe<TaskInfo>,
    public header: Maybe<MemHeaderView>,
    public call_stack: List<CallFrame>,
    public thread_name: Text,
};
```

| Trường | Ý nghĩa |
| --- | --- |
| `info` | Luôn có mặt. Thông điệp panic và `Location` nguồn tùy chọn. |
| `task` | Ảnh chụp tác vụ bất đồng bộ khi panic xảy ra bên trong một tác vụ do bộ thực thi điều phối có sẵn chẩn đoán tác vụ. |
| `header` | Ảnh chụp cấp phát CBGR khi một thao tác con trỏ (sử dụng sau giải phóng, vi phạm quyền năng) kích hoạt panic và có quyền truy cập vào `AllocationHeader`. |
| `call_stack` | Các khung gọi hàm theo thứ tự từ trong cùng ra ngoài (khớp với `current_call_stack`). Rỗng khi không thể duyệt khung hoặc bị bỏ qua. |
| `thread_name` | Nhãn luồng hệ điều hành khi được đặt. `Text` rỗng được coi là chưa đặt tên. |

### Hàm tạo, bộ dựng và vị từ {#constructors-builders-and-predicates}

```verum
implement PanicReport {
    public fn from_info(info: PanicInfo) -> PanicReport;

    public fn with_task(mut self, task: TaskInfo) -> PanicReport;
    public fn with_header(mut self, header: MemHeaderView) -> PanicReport;
    public fn with_call_stack(mut self, frames: List<CallFrame>) -> PanicReport;
    public fn with_thread_name(mut self, name: Text) -> PanicReport;

    public fn has_task(&self) -> Bool;
    public fn has_header(&self) -> Bool;
    public fn has_thread_name(&self) -> Bool;
    public fn has_call_stack(&self) -> Bool;

    public fn format_panic_context(&self) -> Text;
}
```

- `from_info(info)` tạo một báo cáo tối thiểu với `task` và `header` là `Maybe.None`, `call_stack` rỗng và `thread_name` rỗng (`has_*()` đều trả về `false`).
- `with_thread_name("")` khiến `has_thread_name()` tiếp tục trả về `false`.
- `with_call_stack(current_call_stack(1))` bỏ qua chính khung panic-hook; truyền `0` để bắt đầu ngay tại lời gọi chụp.

### Giao thức định dạng {#formatting-protocols}

- **`format_panic_context(&self) -> Text`** kết xuất một bản đổ nhiều phần bắt đầu bằng `PanicReport at panic site:`, với các phần thụt lề hai dấu cách theo thứ tự: `panic`, `at` (khi `info.location()` là `Some`), `thread`, `task` (qua `TaskInfo.format_panic_context`), `header` (qua `MemHeaderView.format_panic_context`), và `call stack` (`#0`, `#1`, …). Vì nó tạo ra một `Text` sở hữu, các trình xử lý panic trên đường dẫn hết bộ nhớ (OOM) nên ưu tiên `Display` hoặc từng bộ định dạng thành phần riêng lẻ.
- **`Display`** phát ra một dòng thân thiện với nhật ký: `panic[msg=<msg>,thread=<name>,task=<id>,alloc_gen=<gen>]`, bỏ qua bất kỳ phân đoạn tùy chọn nào không có mặt.
- **`Debug`** phát ra một bản kết xuất có cấu trúc nhiều dòng, ủy quyền cho cài đặt `Debug` của từng thành phần hiện diện.

## Định danh panic (`PanicInfo` và `Location`) {#panic-identity-panicinfo-and-location}

Được tái xuất từ `core.base.panic`:

```verum
public type Location is {
    public file: Text,
    public line: Int,
    public column: Int,
};

public type PanicInfo is {
    public message: Text,
    public location: Maybe<Location>,
};
```

| Kiểu / Phương thức | Chữ ký / Hành vi |
| --- | --- |
| `Location.new` | `fn new(file: Text, line: Int, column: Int) -> Location` |
| `Location` (`Display`, `Debug`) | Định dạng thành `file:line:column`. |
| `PanicInfo.new` | `fn new(message: Text, location: Maybe<Location>) -> PanicInfo` |
| `PanicInfo.message` | `fn message(&self) -> &Text` |
| `PanicInfo.location` | `fn location(&self) -> Maybe<&Location>` |
| `PanicInfo` (`Debug`) | Định dạng thành `PanicInfo { message: ..., at file:line:column }` (bỏ `at` khi `location` là `Maybe.None`). |

## Nội quan cấp phát CBGR (`MemHeaderView`) {#cbgr-allocation-introspection-memheaderview}

Được tái xuất từ `core.mem.diagnostics`, `MemHeaderView` chụp một ảnh chụp nhất quán theo thứ tự Acquire của một `AllocationHeader` CBGR 32 byte mà không để lộ bất kỳ con trỏ thô nào tới dữ liệu người dùng.

```verum
public type MemHeaderView is {
    public generation: UInt32,
    public epoch: UInt16,
    public capabilities: UInt16,
    public size: UInt32,
    public alignment: UInt32,
    public type_id: UInt32,
    public flags: UInt32,
    public ref_count: UInt32,
};
```

| Mục | Chữ ký / Hành vi |
| --- | --- |
| `MemHeaderView.from_header` | `fn from_header(header: &AllocationHeader) -> MemHeaderView` — nạp `generation`/`epoch` qua đường dẫn nhanh Acquire và chụp các quyền năng, trường bố cục, cờ và bộ đếm tham chiếu. |
| `MemHeaderView.from_user_ptr` | `unsafe fn from_user_ptr(ptr: &unsafe Byte) -> MemHeaderView` — lùi lại `HEADER_SIZE` (32 byte) từ một con trỏ người dùng do CBGR quản lý. |
| `header_view_of` | `unsafe fn header_view_of(ptr: &unsafe Byte) -> Maybe<MemHeaderView>` — trả về `Maybe.None` cho con trỏ null; ngược lại chụp phần đầu đứng sau `ptr`. Điểm vào được khuyến nghị cho các panic hook. |
| `generation(&self)` / `flags(&self)` | Bộ truy cập trả về `UInt32`. |
| `can_read(&self)` / `can_write(&self)` / `can_mutate(&self)` / `can_revoke(&self)` | Vị từ bit quyền năng (`CAP_READ`, `CAP_WRITE`, `CAP_MUTABLE`, `CAP_REVOKE`). |
| `total_bytes(&self)` | `HEADER_SIZE + self.size as Int` (phần đầu cộng với số byte tải trọng). |
| `format_panic_context(&self)` | Khối phần đầu CBGR thụt lề hai dấu cách cho các bản kết xuất panic. |
| `Display` / `Debug` | Một dòng `alloc[gen=...,epoch=...,size=...,cap=0x...,refs=...]` (`Display`) và phân rã từng trường nhiều dòng (`Debug`). |
| `live_allocations()` | `fn live_allocations() -> List<MemHeaderView>` — ranh giới liệt kê có định dạng ổn định. |
| `live_allocation_count()` | `fn live_allocation_count() -> Int` — ranh giới đếm cấp phát đang sống có định dạng ổn định. |

## Ngăn xếp cuộc gọi (`CallFrame` và `current_call_stack`) {#call-stacks-callframe-and-currentcallstack}

Được tái xuất từ `core.mem.diagnostics`, `CallFrame` biểu diễn một khung truyền theo giá trị trong ngăn xếp cuộc gọi theo thứ tự từ trong cùng ra ngoài:

```verum
public type CallFrame is {
    public function: Text,
    public file: Text,
    public line: Int,
    public column: Int,
    public instruction_pointer: UInt64,
};
```

| Mục | Chữ ký / Hành vi |
| --- | --- |
| `CallFrame.from_ip` | `fn from_ip(ip: UInt64) -> CallFrame` — tạo một khung chưa giải mã ký hiệu từ địa chỉ trả về thô hoặc độ dời lệnh VBC (`0` được dành riêng làm giá trị canh gác không có khung). |
| `CallFrame.new` | `fn new(function: Text, file: Text, line: Int, column: Int, instruction_pointer: UInt64) -> CallFrame` — tạo một khung đã giải mã ký hiệu. |
| `is_symbolicated(&self)` | Trả về `true` khi `function` không rỗng. |
| `Display` / `Debug` | `Display` định dạng `function (file:line:column)` khi đã giải mã ký hiệu, hoặc `<unsymbolicated 0xIP>` trong trường hợp ngược lại. |
| `current_call_stack(skip)` | `fn current_call_stack(skip: Int) -> List<CallFrame>` — chụp các khung theo thứ tự từ trong cùng ra ngoài, bỏ qua `skip` khung trên cùng. |

:::note{title="Các hàm ranh giới đang chờ bộ sinh phía thời gian chạy"}
`live_allocations()`, `live_allocation_count()` và `current_call_stack(skip)` là các ranh giới API có định dạng ổn định nhưng các hook thời gian chạy phía bộ sinh của chúng chưa được nối dây. Cho đến khi chỉ mục cấp phát toàn cục phụ trợ và bộ duyệt khung VBC Tầng 0 / DWARF Tầng 1 được hoàn thiện, `live_allocations()` và `current_call_stack(_)` trả về một `List` rỗng, còn `live_allocation_count()` trả về `0`. Do đó kết quả rỗng có nghĩa là bộ sinh chưa hoạt động, chứ không phải không có cấp phát hoặc khung nào tồn tại.
:::

## Vòng kiểm toán quyền năng CBGR (`CapEvent` và `CapEventKind`) {#cbgr-capability-audit-ring-capevent-and-capeventkind}

Trong khi `MemHeaderView` chụp trạng thái hiện tại của một cấp phát, vòng kiểm toán quyền năng ghi lại lịch sử giới hạn gồm các chuyển đổi trạng thái CBGR đã ghi nhận phục vụ gỡ lỗi pháp y cho các lỗi sử dụng sau giải phóng, thu hồi kép, thu hẹp quyền năng và lỗi đếm tham chiếu.

### `CapEventKind` {#capeventkind}

```verum
public type CapEventKind is
    | Revoke
    | Attenuate
    | RefIncr
    | RefDecr
    | GenBump
    | EpochAdvance;
```

Cài đặt `Display` (tên dạng snake-case: `revoke`, `attenuate`, `ref_incr`, `ref_decr`, `gen_bump`, `epoch_advance`), `Debug`, `PartialEq` và `Eq`.

| Biến thể | Chuyển đổi được ghi nhận |
| --- | --- |
| `Revoke` | CAS `try_revoke` thành công (thế hệ được tăng; các cuộc tranh chấp thất bại không phát sinh sự kiện). |
| `Attenuate` | Thu hẹp quyền năng đơn điệu thông qua `attenuate_capabilities`. |
| `RefIncr` | Tăng bộ đếm tham chiếu trên đường dẫn chậm (các lần mượn `&checked` không sửa đổi `ref_count`). |
| `RefDecr` | Giảm bộ đếm tham chiếu. |
| `GenBump` | `increment_generation` tường minh khi tái sử dụng phân đoạn. |
| `EpochAdvance` | Tiến kỷ nguyên (epoch) toàn cục khi thế hệ bị tràn vòng (`ptr_id == 0`; độ lệch kỷ nguyên được mang trong các trường `capabilities_before` / `capabilities_after`). |

### `CapEvent` {#capevent}

```verum
public type CapEvent is {
    public kind: CapEventKind,
    public seq: UInt64,
    public ptr_id: UInt64,
    public generation_before: UInt32,
    public generation_after: UInt32,
    public capabilities_before: UInt16,
    public capabilities_after: UInt16,
    public timestamp_ns: UInt64,
};
```

| Phương thức | Chữ ký / Hành vi |
| --- | --- |
| `CapEvent.new` | `fn new(kind, ptr_id, generation_before, generation_after, capabilities_before, capabilities_after, timestamp_ns) -> CapEvent` — khởi tạo một sự kiện chưa ghi nhận (`seq == 0`). |
| `sequence(&self)` | Trả về số thứ tự đơn điệu do vòng gán (`0` trước khi ghi nhận). |
| `is_committed(&self)` | Trả về `self.seq != 0`. |
| `bumped_generation(&self)` | Trả về `true` cho `CapEventKind.Revoke` và `CapEventKind.GenBump`. |
| `modified_capabilities(&self)` | Trả về `true` cho `CapEventKind.Revoke` và `CapEventKind.Attenuate`. |
| `cleared_capabilities(&self)` | Trả về `self.capabilities_before & !self.capabilities_after`. |
| `format_panic_context(&self)` | Khối sự kiện kiểm toán thụt lề hai dấu cách cho các bản kết xuất panic. |
| `Display` / `Debug` | Một dòng `cap_event[seq=...,kind=...,ptr=0x...,gen=...->...,cap=0x...->0x...]` (`Display`) và bản kết xuất nhiều dòng (`Debug`). |

### Điều khiển bộ đệm vòng, bộ ghi và bộ đọc {#ring-buffer-controls-recorders-and-readers}

Được tái xuất dưới các tên ổn định từ `core.mem.cap_audit_ring`:

| Mục | Chữ ký | Vai trò |
| --- | --- | --- |
| `CAP_AUDIT_RING_CAPACITY` | `const CAP_AUDIT_RING_CAPACITY: Int = 256` | Dung lượng khe lũy thừa của hai cố định của vòng kiểm toán toàn cục. |
| `enable_cap_audit` | `fn enable_cap_audit()` | Lưu kiểu Release để đặt cờ ghi thời gian chạy thành bật (lũy đẳng). |
| `disable_cap_audit` | `fn disable_cap_audit()` | Tắt các lần ghi nhận mới; các sự kiện đã ghi nhận vẫn đọc được. |
| `cap_audit_is_enabled` | `fn cap_audit_is_enabled() -> Bool` | Kiểm tra đường dẫn nóng kiểu Relaxed xem việc ghi có đang hoạt động không. |
| `commit_cap_event` | `fn commit_cap_event(event: CapEvent) -> UInt64` | Trả về `0` khi đang tắt; ngược lại đặt trước một số thứ tự đơn điệu, xuất bản vào vòng khe không khóa và trả về số thứ tự đã gán. |
| `recent_cap_events` | `fn recent_cap_events(n: Int) -> List<CapEvent>` | Chụp tối đa `n` (kẹp theo `CAP_AUDIT_RING_CAPACITY`) sự kiện đã ghi nhận gần nhất theo thứ tự `seq` tăng dần, bỏ qua các khe đang bận hoặc đã bị ghi đè. |
| `cap_event_count` | `fn cap_event_count() -> UInt64` | Trả về số thứ tự cao nhất đã được đặt trước kể từ khi tiến trình khởi động. |
| `record_revoke` | `fn record_revoke(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Ghi nhận một chuyển đổi `CapEventKind.Revoke`. |
| `record_attenuate` | `fn record_attenuate(ptr_id: UInt64, generation: UInt32, capabilities_before: UInt16, capabilities_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Ghi nhận một chuyển đổi `CapEventKind.Attenuate`. |
| `record_ref_incr` | `fn record_ref_incr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Ghi nhận một chuyển đổi `CapEventKind.RefIncr`. |
| `record_ref_decr` | `fn record_ref_decr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Ghi nhận một chuyển đổi `CapEventKind.RefDecr`. |
| `record_gen_bump` | `fn record_gen_bump(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Ghi nhận một chuyển đổi `CapEventKind.GenBump`. |
| `record_epoch_advance` | `fn record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Ghi nhận một chuyển đổi `CapEventKind.EpochAdvance` toàn cục. |

```verum
mount core.diagnostics.{
    enable_cap_audit, disable_cap_audit,
    record_attenuate, recent_cap_events,
};
mount core.mem.capability.{CAP_READ, CAP_WRITE};

fn inspect_recent_capability_events() {
    enable_cap_audit();

    let _seq = record_attenuate(
        0x1000,
        1,
        CAP_READ | CAP_WRITE,
        CAP_READ,
        0,
    );

    let events = recent_cap_events(16);
    for event in events {
        print(f"{event}");
    }

    disable_cap_audit();
}
```

## Nội quan tác vụ bất đồng bộ (`TaskInfo` và `TaskLifecycleState`) {#async-task-introspection-taskinfo-and-tasklifecyclestate}

Được tái xuất từ `core.async.diagnostics`, các kiểu này cung cấp phép chiếu xóa kiểu của trạng thái tác vụ bộ thực thi, phù hợp cho bảng tác vụ dị chủng và báo cáo panic.

### `TaskLifecycleState` {#tasklifecyclestate}

```verum
public type TaskLifecycleState is
    | Pending
    | Running
    | Parked
    | Completed
    | Cancelled
    | Failed;
```

Cài đặt `Display` (chữ thường: `pending`, `running`, `parked`, `completed`, `cancelled`, `failed`), `Debug`, `PartialEq` và `Eq`. `Completed`, `Cancelled` và `Failed` là các trạng thái kết thúc.

### `TaskInfo` {#taskinfo}

Tất cả năm trường của `TaskInfo` đều là riêng tư; hãy khởi tạo giá trị qua `TaskInfo.new` và đọc các trường thông qua các hàm lấy (getter) công khai bên dưới:

```verum
public type TaskInfo is {
    id: TaskId,
    state: TaskLifecycleState,
    name: Text,
    poll_count: Int,
    last_error: Text,
};
```

| Phương thức | Chữ ký / Hành vi |
| --- | --- |
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` |
| `id(&self)` | Trả về `&TaskId` (gọi `.as_int()` để lấy định danh tác vụ dạng số). |
| `state(&self)` | Trả về `&TaskLifecycleState` — trạng thái vòng đời hiện tại của tác vụ. |
| `name(&self)` | Trả về `&Text` — tên chẩn đoán của tác vụ (rỗng khi chưa đặt tên). |
| `poll_count(&self)` | Trả về `Int` — tổng số lần thăm dò (poll) đã hoàn thành của tác vụ cho tới nay. |
| `last_error(&self)` | Trả về `&Text` — mô tả lỗi được ghi nhận gần nhất (rỗng khi không có). |
| `is_terminal(&self)` | Trả về `true` cho `Completed`, `Cancelled` hoặc `Failed`; `false` cho `Pending`, `Running` hoặc `Parked`. |
| `format_panic_context(&self)` | Khối tác vụ bất đồng bộ thụt lề hai dấu cách (bao gồm `last_error` khi không rỗng). |
| `Display` / `Debug` | Một dòng `task[id=...,state=...,polls=...,name=...]` (`Display`) và bản kết xuất có cấu trúc nhiều dòng (`Debug`). |

## Trạng thái tuân thủ {#conformance-status}

| Mô-đun | Trạng thái | Bộ kiểm thử tuân thủ |
| --- | --- | --- |
| `core/diagnostics.vr` | **partial** | [core-tests/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/diagnostics) — bao phủ `PanicReport.from_info`, `with_thread_name`, các vị từ `has_*`, `format_panic_context`, `Display`/`Debug` và kết hợp `Location` trên trình thông dịch. Các đường dẫn tích hợp `with_task`, `with_header` và `with_call_stack` trực tiếp, các bài kiểm thử bao gói kiểm toán quyền năng và tính tương đương AOT gốc vẫn còn bỏ ngỏ. |

Xem [quy ước trạng thái](/vi/docs/stdlib/status-convention) để biết định nghĩa các nhãn.

## Tài liệu liên quan {#related-documentation}

- [`core.mem`](/vi/docs/stdlib/mem) — bộ cấp phát CBGR, `AllocationHeader` và mặt nạ quyền năng.
- [`core.async`](/vi/docs/stdlib/async) — tác vụ, bộ thực thi, nursery và hủy bỏ.
- [`core.tracing`](/vi/docs/stdlib/tracing) — truy vết phân tán tương thích OpenTelemetry.
- [`core.metrics`](/vi/docs/stdlib/metrics) — bộ đếm, đồng hồ đo và biểu đồ tần suất tương thích Prometheus.
- [Chẩn đoán sự cố](/vi/docs/tooling/diagnostics) — báo cáo sự cố cấp chuỗi công cụ và `verum diagnose`.
