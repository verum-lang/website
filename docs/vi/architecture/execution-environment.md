---
sidebar_position: 15
title: "Môi trường thực thi (θ+)"
description: "Cách bộ nhớ, quyền năng, khôi phục lỗi và đồng thời hợp nhất trong một cấu trúc runtime duy nhất — nội bộ runtime của Verum, được tài liệu hóa đối chiếu với phần cài đặt."
locale: "vi"
canonicalId: "architecture/execution-environment"
canonicalSha256: "11a398be6479468f"
slug: "/vi/docs/architecture/execution-environment"
---

# Môi trường thực thi hợp nhất (θ+) {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv` lưu giữ các thiết lập bộ nhớ, ràng buộc quyền năng, trạng thái khôi phục và định danh tác vụ của một môi trường thực thi được tạo tường minh. `ExecutionEnv.new()` tạo một gốc độc lập. `core.runtime.run` cung cấp một gốc mới cho một hàm gọi lại đồng bộ dưới dạng `&mut ExecutionEnv`. Hãy giữ tham chiếu mượn ở bên trong hàm gọi lại. `fork()` tạo một nhánh con có định danh riêng và liên kết tới ID cha.

## Bắt đầu nhanh {#quick-start}

Cung cấp một giá trị ngữ cảnh tường minh và đọc nó qua ranh giới lời gọi để thấy mô hình phụ thuộc môi trường thực thi của Verum hoạt động:

```verum
/// Explicit context provisioning mirroring the execution environment pillars.
context EnvConfig {
    fn max_retries(&self) -> Int;
}

type DefaultEnv is { retries: Int };

implement DefaultEnv {
    fn max_retries(&self) -> Int { self.retries }
}

fn retry_budget() -> Int using [EnvConfig] {
    EnvConfig.max_retries()
}

fn main() {
    provide EnvConfig = DefaultEnv { retries: 3 };
    let budget = retry_budget();
    assert_eq(budget, 3);
    print(f"execution-environment retry_budget = {budget}");
}
```

## Các trường của môi trường {#environment-fields}

| Phần | Nội dung |
| --- | --- |
| Phần đầu (Header) | ID môi trường, thời điểm tạo, ID cha, các cờ |
| `MemoryContext` | Tầng CBGR, bộ cấp phát, bộ theo dõi thế hệ, trạng thái ranh giới gửi |
| `CapabilityContext` | Các khe ngữ cảnh và các ràng buộc động |
| `RecoveryContext` | Bộ giám sát, bộ ngắt mạch, chính sách thử lại, trình xử lý trì hoãn |
| `ConcurrencyContext` | Bộ lập lịch, trình điều khiển I/O, cô lập, song song và định danh tác vụ |

## Trụ cột 1 — `MemoryContext` {#pillar-1-memorycontext}

```verum
public type MemoryContext is {
    cbgr_tier: ExecutionTier,
    allocator: Maybe<&dyn Alloc>,
    gen_tracker: GenTracker,
    send_boundary: Bool,
    send_boundary_count: Int,
};
```

Một gốc độc lập không có bộ cấp phát đi kèm. Một môi trường được cấu hình sẽ mượn bộ cấp phát từ hồ sơ sở hữu nó.

### Các tầng an toàn lúc chạy (CBGR) {#runtime-safety-tiers-cbgr}

`detect_optimal_tier()` trong `core/runtime/env.vr` chọn thiết lập môi trường cho bản dựng hiện tại: `Tier0_Full` dưới `@cfg(debug_assertions)`, `Tier3_Unchecked` dưới `@cfg(runtime = "embedded")`, và `Tier1_Epoch` trong các trường hợp còn lại.

Tầng trên từng tham chiếu mà trình biên dịch thực sự gán là kiểu `CbgrTier` ba biến thể trong `crates/verum_cbgr`; xem [các tầng runtime](/vi/docs/architecture/runtime-tiers) để biết lý do hai loại này không khớp nhau 1-1. Bốn biến thể dưới đây là enum riêng của trường này:

| Biến thể          | Ngân sách thiết kế mỗi lần giải tham chiếu | Bảo đảm                              |
|-------------------|--------------------------------------------|--------------------------------------|
| `Tier0_Full`      | mục tiêu < 15 ns                           | CBGR đầy đủ: thế hệ + kỷ nguyên + biên |
| `Tier1_Epoch`     | ngân sách ~8 ns                            | Chỉ thế hệ + kỷ nguyên               |
| `Tier2_Gen`       | ngân sách ~3 ns                            | Chỉ thế hệ                           |
| `Tier3_Unchecked` | 0 ns                                       | Không kiểm tra lúc chạy (yêu cầu `unsafe`) |

Đối với từng tham chiếu riêng lẻ, trình biên dịch chọn `CbgrTier` tối thiểu mà nó có thể chứng minh là đúng đắn. Xem [nội bộ CBGR](/vi/docs/architecture/cbgr-internals) để biết phân tích thoát (escape analysis) điều phối lựa chọn đó.

### Ngữ nghĩa rẽ nhánh (tác vụ con) {#fork-semantics-child-tasks}

```verum
@inline
public fn fork(&self) -> MemoryContext {
    Self {
        cbgr_tier:           self.cbgr_tier,
        allocator:           self.allocator,
        gen_tracker:         GenTracker.new(),   // fresh generation
        send_boundary:       true,                // marks cross-task
        send_boundary_count: 0,
    }
}
```

Một nhánh con kế thừa bộ cấp phát và bắt đầu với bộ theo dõi thế hệ riêng của nó. Phép `fork` đặt cờ `send_boundary` của nó.

Mỗi cấp phát `Shared<T>` mang số đếm mạnh (strong) và yếu (weak) riêng. Một chủ sở hữu mới bắt đầu với số đếm mạnh bằng một. Nhân bản chủ sở hữu làm tăng số đếm đó lên hai. Khi chủ sở hữu được nhân bản rời khỏi khối lệnh của nó, số đếm trở về một.

## Trụ cột 2 — `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Cung cấp và truy xuất một giá trị {#providing-and-retrieving-a-value}

Tạo một `CapabilityLoan<T>` từ một giá trị có sẵn và truyền tham chiếu tới vật giữ đó cho `provide`. Một ràng buộc giữ cho vật giữ ở trạng thái đang được mượn. Cả vật giữ lẫn giá trị của nó đều phải sống qua lần sử dụng cuối cùng của môi trường. `get<T>()` trả về `Maybe<&T>` và kiểm tra kiểu được yêu cầu đối chiếu với kiểu đã được đăng ký bởi vật giữ. Một kiểu bản ghi khác có các trường giống hệt vẫn là một kiểu khác. Quá trình biên dịch mã gốc của phép tra cứu có kiểm tra này dừng ở bước kiểm tra kiểu lúc chạy. Trình thông dịch hỗ trợ nó trong cả mã byte biên dịch từ nguồn và mã byte đã lưu.

### Các khe đánh số {#numbered-slots}

`set_slot` cài đặt một vật giữ định kiểu tại một chỉ mục tường minh. `get_slot<T>` kiểm tra biên của khe và kiểu đã ghi nhận. Các mục đánh số và các mục động nằm trong các ánh xạ tách biệt. Một phép tra cứu có thể trả về `Maybe.None` mà không cần truy cập vào giá trị nào.

### Rẽ nhánh các ràng buộc {#forking-bindings}

`fork()` sao chép cả hai bảng ràng buộc. Cha và con có thể đọc cùng một giá trị đã cung cấp. Việc thay thế một ràng buộc của con giữ nguyên bảng của cha. Vật giữ ban đầu phải còn sống trong suốt thời gian một trong hai bảng còn tham chiếu tới nó.

## Trụ cột 3 — `RecoveryContext` {#pillar-3-recoverycontext}

Khả năng chịu lỗi, tích hợp với cây giám sát. Điểm mấu chốt là các trường hợp phổ biến được lưu **nội tuyến (inline)**, không nằm trên heap: đường dẫn nóng trả chi phí cấp phát bằng không.

```verum
public type RecoveryContext is {
    supervision: Maybe<&SupervisorHandle>,
    strategy: Maybe<RuntimeRecoveryStrategy>,
    circuit_breakers: EnvCircuitBreakers,
    retry_policies_inline: [EnvInlineRetryPolicy; 4],
    retry_policy_count: UInt8,
    retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>,
    defer_stack: List<DeferHandler>,
};
```

### `EnvInlineCircuitBreaker` — 64 byte {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type EnvInlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // up to 24 UTF-8 bytes inline
    state: UInt8,                          // 0=Closed, 1=Open, 2=HalfOpen
    failure_count:       UInt16,
    success_count:       UInt16,           // for half-open trial
    failure_threshold:   UInt16,
    required_successes:  UInt16,
    timeout_ms:          UInt32,
    last_transition_ms:  UInt32,
    _padding:            [Byte; 18],
};
```

Mỗi môi trường sở hữu tám khe `EnvInlineCircuitBreaker` gọn nhẹ và một bảng tràn (`EnvCircuitBreakers.overflow: Maybe<Map<Text, CircuitBreaker>>`). Một khe gọn chứa tên dịch vụ tối đa 24 byte UTF-8, số đếm lỗi (`<= 65535`) và số đếm thử nghiệm (`<= 65535`) 16-bit, cùng thời gian chờ nguội 32-bit tính bằng mili-giây (`<= 4294967295`). Các chính sách rộng hơn, tên dài hơn và các mục bổ sung sẽ tràn sang ánh xạ `overflow`; việc đăng ký lại một dịch vụ nội tuyến với các tham số vượt ngoài giới hạn gọn sẽ xóa khe nội tuyến của nó và di trú nó vào `overflow`. Dịch vụ được đăng ký bằng `register_circuit_breaker` và truy vấn bằng `get_circuit_breaker`, trả về `Maybe.None` cho tên chưa đăng ký.

### `EnvInlineRetryPolicy` / `InlineRetryPolicy` — 32 byte {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type EnvInlineRetryPolicy is {
    type_id_hash:       UInt64,   // used for per-error-type lookup
    max_attempts:       UInt16,
    current_attempt:    UInt16,
    backoff_strategy:   UInt8,    // 0=Fixed, 1=Linear, 2=Exponential
    backoff_base_ms:    UInt16,
    backoff_max_ms:     UInt16,
    jitter_factor:      UInt8,    // 0-255 = 0%-100%
    _padding:           [Byte; 12],
};
```

Bốn khe lưu giữ các chính sách thử lại nội tuyến (`EnvInlineRetryPolicy` bên trong `RecoveryContext` ở `core/runtime/env.vr`, sử dụng bố cục trên với `backoff_strategy`, `jitter_factor`, và `_padding: [Byte; 12]`; `core/runtime/recovery.vr` định nghĩa một `InlineRetryPolicy` 32-byte riêng với `backoff_type`, `jitter_type`, `jitter_value`, và `_padding: [Byte; 11]`). Ánh xạ tùy chọn `retry_policies_overflow` thuộc về môi trường.

### Quy tắc kế thừa {#inheritance-rules}

Một nhánh con kế thừa bộ giám sát và các thiết lập thử lại. Nó bắt đầu với bảng ngắt mạch và ngăn xếp defer rỗng. Nhánh cha giữ nguyên các bảng của riêng mình.

### Trình xử lý trì hoãn {#deferred-handlers}

`push_defer` đăng ký một `fn()` trên môi trường này. `run_defers()` gỡ bỏ các trình xử lý theo thứ tự ngược với thứ tự đăng ký và gọi mỗi trình xử lý một lần. Ngăn xếp tường minh này có thể được sử dụng độc lập với từ khóa `defer` theo phạm vi từ vựng của ngôn ngữ.

## Trụ cột 4 — `ConcurrencyContext` {#pillar-4-concurrencycontext}

```verum
public type ConcurrencyContext is {
    executor: Maybe<&dyn RuntimeExecutor>,
    io_driver: Maybe<&dyn RuntimeIoDriver>,
    isolation: EnvIsolationLevel,
    parallelism: ParallelismConfig,
    task_id: EnvTaskId,
    restart_policy: Maybe<RuntimeRestartPolicy>,
    task_locals: TaskLocalStorage,
};
```

Một môi trường mới tạo có ID tác vụ riêng. Một nhánh `fork` ghi nhận định danh cha, kế thừa các dịch vụ đã cấu hình và bắt đầu với vùng lưu trữ cục bộ theo tác vụ riêng. Một gốc độc lập để trống bộ thực thi và trình điều khiển I/O.

## Các mô hình cô lập {#isolation-models}

`Shared`, `SendOnly` và `Full` là các thiết lập môi trường. Việc đặt ghi đè mức cô lập hoặc độ ưu tiên trong `SupervisorSpawnConfig` mô tả một nhánh con có phạm vi. API gửi tác vụ tách rời trả lại future cho bên gọi đối với các thiết lập mà bộ lập lịch của nó không thể áp dụng.

## Các hồ sơ runtime {#runtime-profiles}

Thư viện chuẩn được tổ chức xoay quanh **sáu hồ sơ runtime** gắn thẻ `@cfg(runtime = "...")` xuyên suốt `core/runtime/` và `core/sys/`. Hệ phân loại khớp với **[Các tầng và hồ sơ runtime](/vi/docs/architecture/runtime-tiers#axis-3-runtime-profiles)**:

:::caution{title="Lựa chọn hồ sơ runtime"}
Sáu hồ sơ này định nghĩa hệ phân loại dự kiến của thư viện chuẩn, và các mô-đun mang thuộc tính `@cfg(runtime = "...")` tương ứng. Không có cờ CLI hay khóa manifest `[build] runtime` để chọn một hồ sơ, và việc từ chối tại thời điểm dựng các tính năng không được hỗ trợ (chẳng hạn từ chối liên kết `Heap<T>` dưới `no_heap`) hiện chưa được cài đặt. Bộ tiền biên dịch stdlib loại trừ các hồ sơ `embedded` và `none` thông qua `DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` trong `verum_compiler::module_utils`, trong khi bốn hồ sơ còn lại vẫn được biên dịch vào.
:::

| Hồ sơ | Bộ thực thi | Heap | Luồng | Trình điều khiển I/O | Trường hợp sử dụng |
|---|---|---|---|---|---|
| `full` | Đánh cắp công việc (Work-stealing) | Bộ cấp phát hệ thống | Luồng OS | `io_uring` / `kqueue` / IOCP | Máy chủ, CLI, ứng dụng desktop |
| `single_thread` | Hợp tác (Cooperative) | Bộ cấp phát hệ thống | Chỉ luồng hiện tại | Reactor đơn luồng | WASM, trình duyệt, nhúng đơn nhân |
| `no_async` | — | Bộ cấp phát hệ thống | Luồng OS | POSIX / Windows chặn | Công cụ xử lý lô, CLI không dùng future |
| `no_heap` | Hợp tác (Cooperative) | Chỉ ngăn xếp | Chỉ luồng hiện tại | Chỉ thăm dò (polling) | Thời gian thực, trọng yếu về an toàn |
| `embedded` | — | Chỉ ngăn xếp | Chỉ luồng hiện tại | Chỉ MMIO / thanh ghi | Vi điều khiển, độc lập không OS |
| `no_runtime` (`@cfg(runtime = "none")`) | — | Chỉ ngăn xếp | Chỉ luồng hiện tại | Không có | Không có runtime nào — `core/sys/no_runtime.vr` |

Trong `core/runtime/config.vr`, `FullRuntime`, `SingleThreadRuntime` và `SyncRuntime` cài đặt `RuntimeIoDriver` thông qua `PlatformIOEngine` (truyền dẫn chặn có giới hạn trong khi `submit` với các hoàn thành xếp hàng thuộc sở hữu và giao một lần), trong khi `@cfg(any(runtime = "no_heap", runtime = "embedded"))` ánh xạ cả `no_heap` lẫn `embedded` sang `EmbeddedRuntime` (`StackAllocator<4096>`, `NoopExecutor`, `NoopDriver`).

## Vòng đời phạm vi và tác vụ {#scope-and-task-lifecycle}

`core.runtime.is_initialized()` kiểm tra `ctx_has(RUNTIME_SCOPE_SLOT)` (khe `12_u8`) để báo cáo xem luồng đang gọi có nằm trong một phạm vi runtime đang hoạt động hay không. `run`, `run_operation` (trên `RuntimeOperation`), và `with_runtime<R, F>` đi vào một `RuntimeFrame` tuyến tính (affine) đẩy một khung ngữ cảnh cục bộ theo luồng và cài đặt token của nó vào `RUNTIME_SCOPE_SLOT`, trả về `Result<(), RuntimeScopeError>` (`Initialization(RuntimeInitError) | Context(SysContextError)`). `with_runtime` cũng bọc hồ sơ đã khởi tạo trong một `RuntimeOwner<R>` tuyến tính mà `Drop` của nó chạy `profile.shutdown()` sau khi hàm gọi lại và môi trường thoát. Các phạm vi lồng nhau đẩy các khung độc lập và nhận các môi trường tách biệt; khi trả về hoặc giải phóng ngăn xếp (unwind), trình thông dịch khôi phục các khe ngữ cảnh cục bộ theo luồng trước đó. Quá trình unwind mã gốc có thể thất bại trước khi chạm tới hàm gọi lại.

Môi trường được truyền trực tiếp vào hàm gọi lại có phạm vi dưới dạng `&mut ExecutionEnv` thay vì phơi bày qua tra cứu toàn cục ngầm hay các hàm enter/exit tách rời. `ExecutionEnv` cung cấp `id()`, `parent_id()`, `age_nanos()`, `memory()` / `memory_mut()`, `capabilities()` / `capabilities_mut()`, `error_recovery()` / `error_recovery_mut()`, `concurrency()` / `concurrency_mut()`, và `cleanup()` (cũng được gọi tự động bởi `Drop`).

`SupervisorSpawnConfig.apply_to_env(parent.fork())` áp dụng các ràng buộc đã định kiểu và các thiết lập môi trường được hỗ trợ lên một nhánh con có phạm vi. Môi trường trả về giữ nguyên các tham chiếu mượn tới bên cung cấp của nó và vẫn nằm trong phạm vi của chúng. Việc gửi tách rời sử dụng `AsyncRuntime` đang hoạt động và một `JoinHandle` đã định kiểu. Một yêu cầu gửi bị từ chối sẽ trả lại future ban đầu của nó qua `ConfiguredSpawnError`. Xem [tài liệu tham khảo thư viện chuẩn runtime](/vi/docs/stdlib/runtime#execution-environment-runtime-env).

Cơ chế tiêm phụ thuộc ở cấp ngôn ngữ và thăm dò bất đồng bộ có các API riêng của chúng. Một ứng dụng có thể sử dụng các ràng buộc quyền năng tường minh độc lập với `provide` và `using`.

## Mã byte và ranh giới OS {#zero-ffi-execution-path}

Runtime mô hình hóa các thao tác hệ điều hành thông qua **các hàm nội tại VBC và mã thao tác hệ thống** được định nghĩa trong `crates/verum_vbc/src/instruction.rs`. Các bảng bên dưới mô tả ranh giới mã byte; bản thân chúng không tự chứng minh cách một trình xử lý của trình thông dịch hay một bước hạ bậc mã gốc chạm tới OS.

### Mã thao tác hệ thống trực tiếp (`0xE0–0xEA`) {#direct-system-opcodes-0xe0-0xea}

| Mã thao tác | Tên | Vai trò |
|---:|---|---|
| `0xE0` | `SyscallLinux` | Syscall Linux thô: `dst = syscall(num, a1..a6)` |
| `0xE1` | `Mmap` | Ánh xạ vùng nhớ (`sys.mmap`) |
| `0xE2` | `Munmap` | Hủy ánh xạ vùng nhớ (`sys.munmap`) |
| `0xE3` | `AtomicLoad` | Đọc nguyên tử (`sys.atomic_load`) |
| `0xE4` | `AtomicStore` | Ghi nguyên tử (`sys.atomic_store`) |
| `0xE5` | `AtomicCas` | So sánh-và-hoán đổi nguyên tử (`sys.atomic_cas`) |
| `0xE6` | `AtomicFence` | Hàng rào bộ nhớ (`sys.atomic_fence`) |
| `0xE7` | `IoSubmit` | Gửi các thao tác I/O tới bộ máy I/O đang hoạt động (`io_uring`, `kqueue`, IOCP) |
| `0xE8` | `IoPoll` | Thăm dò bộ máy I/O đang hoạt động để nhận hoàn thành |
| `0xE9` | `TlsGet` | Đọc khe lưu trữ cục bộ theo luồng |
| `0xEA` | `TlsSet` | Ghi khe lưu trữ cục bộ theo luồng |

### Các cổng họ hệ thống mở rộng (`0xF0–0xF3`) {#extended-system-family-gateways-0xf0-0xf3}

Các họ hệ thống mở rộng sử dụng mã hóa bọc `[opcode][sub_op:u8][len:varint][operands...]`:

| Mã thao tác | Cổng | Enum mã thao tác con | Các thao tác được bao phủ |
|---:|---|---|---|
| `0xF0` | `TimeExtended` | `TimeSubOpcode` | Đồng hồ đơn điệu/thời gian thực/CPU (`clock_gettime`), `nanosleep`, ngủ theo mili-giây, `rdtscp` trên x86_64 |
| `0xF1` | `SysExtended` | `SysSubOpcode` | `getpid` / `gettid`, `mmap` / `munmap` / `madvise`, `getentropy`, môi trường/argv, thao tác khe ngữ cảnh, chờ sẵn sàng I/O, nội quan tầng, vết ngăn xếp ngược |
| `0xF2` | `MachExtended` | `MachSubOpcode` | Thao tác Apple/Mach: `vm_allocate` / `vm_deallocate` / `vm_protect`, semaphore Mach, `mach_wait_until` |
| `0xF3` | `SyncExtended` | `SyncSubOpcode` | `futex` / `__ulock_wait` đa nền tảng, khóa xoay, tạm dừng/đánh thức luồng, waitgroup, RMW nguyên tử, hàng rào luồng/trình biên dịch, thao tác khe TLS |

Mã byte và các quyền năng được khai báo của một cog có thể được kiểm tra hợp lệ ngoại tuyến. Việc kiểm tra hợp lệ đó không chứng minh các phụ thuộc của trình thông dịch hay tệp thực thi được sinh ra. Các trình xử lý của trình thông dịch trên máy chủ có thể sử dụng các thư viện OS nền tảng; mã AOT được sinh ra phải thỏa mãn ranh giới không phụ thuộc libc nghiêm ngặt của mục tiêu, và không tầng nào được dùng các lớp trung gian C/C++ tự viết của dự án cho các thao tác Verum. Cả hai tầng phải cài đặt cùng một ngữ nghĩa thao tác đã khai báo. Xem [các bước kiểm tra tách biệt cho sản phẩm máy chủ và AOT](/vi/docs/architecture/no-libc-architecture).

## Xem thêm {#see-also}

- **[Các tầng runtime](/vi/docs/architecture/runtime-tiers)** — lựa chọn giữa trình thông dịch/AOT và cách θ+ tương tác với từng chế độ.
- **[Bất đồng bộ & đồng thời](/vi/docs/language/async-concurrency)** — lập lịch và hợp nhất ở cấp ngôn ngữ.
- **[Nội bộ CBGR](/vi/docs/architecture/cbgr-internals)** — ngữ nghĩa của `MemoryContext`.
- **[Hệ thống ngữ cảnh](/vi/docs/language/context-system)** — ngữ nghĩa của `CapabilityContext`.
- **[Xử lý lỗi](/vi/docs/language/error-handling)** — ngữ nghĩa của `RecoveryContext` và cây giám sát.
- **[stdlib → runtime](/vi/docs/stdlib/runtime)** — các API hướng người dùng (`run`, `with_runtime`, `ExecutionEnv`, `Supervisor`, `Runtime`).
