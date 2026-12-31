---
sidebar_position: 3
title: runtime
description: "core.runtime — runtime của Verum (ExecutionEnv, bộ thực thi, giám sát, nhóm luồng, phục hồi, bộ định thời, TLS) được tài liệu hóa theo bản triển khai trong core/runtime."
status: partial
status_detail: "Truy cập supervisor trong trình thông dịch hoạt động bình thường; việc sử dụng kết quả mượn thông qua các hàm truy cập khởi tạo lười trên mã gốc (native) có thể thất bại. Vòng đời của mutex guard và việc dọn dẹp tài nguyên gốc tổng quát vẫn chưa hoàn thiện. Hãy xem các giới hạn của API và mô-đun con bên dưới."
status_defects:
  - area: "luồng gốc trong trình thông dịch"
    summary: "Các thao tác tạo, join và detach pthread đều từ chối một cách tường minh. Trình thông dịch không cung cấp cơ chế thực thi đồng thời cô lập cho các hàm gọi lại của luồng gốc."
  - area: "nhóm luồng"
    summary: "Việc gửi tác vụ và join kết quả số nguyên thông qua PoolTaskHandle.join chạy được dưới trình thông dịch; các giá trị trả về kiểu tổng quát vẫn truyền kết quả qua kênh (channel)."
  - area: "cầu nối ngữ cảnh"
    summary: "Các khe ngữ cảnh (context slot) đọc và ghi đúng từ một tác vụ. Hai tác vụ ghi song song vào cùng một khe không đảm bảo tính nhất quán; hãy giới hạn ngữ cảnh trong phạm vi tác vụ đã cung cấp nó."
  - area: "cấp phát ngăn xếp"
    summary: "Các bộ cấp phát đều khép kín và sẵn sàng sử dụng, nhưng một phương thức trên khối implement được tham số hóa bởi hằng số tổng quát (const generic) không được phân giải — đây là phần lớn bề mặt API tiện dụng. Hãy gọi trực tiếp các hàm tự do."
  - area: "văn bản"
    summary: "Một cặp phân loại chữ hoa/thường Unicode bị phân loại sai. Mọi thứ khác trong bề mặt xử lý văn bản của runtime đều chính xác."
  - area: "thao tác bất đồng bộ"
    summary: "Việc đo thời gian trôi qua trong khoảng tạm ngủ (sleep) không đáng tin cậy dưới trình thông dịch. Hãy đọc trực tiếp đồng hồ ở cả hai đầu thay thế."
locale: "vi"
canonicalId: "stdlib/runtime"
canonicalSha256: "899124d6f7685b80"
slug: "/vi/docs/stdlib/runtime"
---

# `core.runtime` {#core-runtime}

> **Chú giải trạng thái.** Xem [hệ thống huy hiệu trạng thái thư viện chuẩn](/vi/docs/stdlib/overview#stdlib-status-badge-system).

Mô-đun runtime là nơi duy nhất ngôn ngữ giao tiếp với hệ điều hành. Mọi
thứ có lệnh gọi `sys.*` ở bên dưới — lập lịch, future, luồng, bộ định thời,
vùng nhớ arena, TLS, vòng lặp thử lại — đều nằm tại đây. `core/runtime/`
định nghĩa năm hồ sơ runtime (`full`, `single_thread`, `no_async`,
`no_heap`, `embedded`), cùng với hồ sơ tối giản `none`
(`core/sys/no_runtime.vr`) trong hệ phân loại sáu hồ sơ; mỗi hồ sơ sẽ hoán
đổi bằng một bản triển khai tương thích cho các giao diện bên dưới. Xem
[các tầng runtime → hồ sơ](/vi/docs/architecture/runtime-tiers#axis-3-runtime-profiles)
để biết khi nào nên chọn hồ sơ nào.

Mọi nội dung được tài liệu hóa ở đây đều khớp với mã nguồn `.vr` trong
`core/runtime/`. Các mục được đánh dấu *(giao thức)* là các giao diện có
kiểu được nhiều hồ sơ triển khai; các mục được đánh dấu *(bản ghi)* là
các kiểu cụ thể.

## Chọn bề mặt runtime {#choosing-a-runtime-surface}

| Mục tiêu | Mô-đun con | Các kiểu & điểm vào chính |
|---|---|---|
| Mang theo các trụ cột bộ nhớ, năng lực, phục hồi và đồng thời cho từng tác vụ | `core.runtime.env` | `ExecutionEnv.new()`, `root.fork()`, `MemoryContext`, `CapabilityContext` |
| Chọn một hồ sơ runtime đích (`full`, `single_thread`, `no_async`, `embedded`) | `core.runtime.config` | `RuntimeConfig`, `RuntimeInitError`, `RuntimeIoDriver`, `IoOp` |
| Giám sát các tác vụ con & cây tác vụ có thể khởi động lại | `core.runtime.supervisor` | `Supervisor`, `SupervisorHandle`, `ChildSpec`, `RestartStrategy` |
| Thử lại các lỗi tạm thời hoặc ngắt chuỗi lỗi lan truyền | `core.runtime.recovery` | `RecoveryRetryPolicy`, `RecoveryBackoffStrategy`, `RecoveryCircuitBreaker` |
| Đẩy công việc chặn sang các nhóm luồng worker có giới hạn | `core.runtime.pool`, `core.runtime.task_queue` | `ThreadPool`, `PoolTaskHandle`, `WorkDeque`, `BoundedQueue` |
| Khởi tạo hoặc kiểm tra trực tiếp luồng hệ điều hành | `core.runtime.thread` | `Thread`, `ThreadBuilder`, `ThreadId`, `StackTrace` |
| Vùng cấp phát bộ nhớ đệm cố định / không dùng heap | `core.runtime.stack_alloc` | `StackAllocator`, `ArenaAllocator`, `PoolAllocator` |

## Bắt đầu nhanh {#quick-start}

Kiểm tra các hợp đồng tầng thực thi CBGR và định danh tác vụ gốc thông qua `core.runtime.env`:

```verum
mount core.runtime.env.{ExecutionTier, EnvTaskId};

fn main() {
    let full = ExecutionTier.Tier0_Full;
    let unchecked = ExecutionTier.Tier3_Unchecked;
    assert(full.requires_generation());
    assert(!unchecked.requires_generation());

    let root = EnvTaskId.main();
    assert(root.parent_id is Maybe.None);
}
```

## Tổng quan trạng thái các mô-đun con {#submodule-status-overview}

Bảng dưới đây tóm tắt trạng thái tuân thủ theo từng mô-đun con trên
`core-tests/runtime/` (Vành 3, trong đó `runtime.thread` và `runtime.pool`
cung cấp các nguyên thủy luồng hệ điều hành và nhóm worker nền tảng cho `core.async`):

| Mô-đun | Trạng thái | Bộ kiểm thử tuân thủ & ghi chú |
|---|---|---|
| `runtime.env` | `partial` | [`core-tests/runtime/env`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/env) — `ExecutionEnv`, `CapabilityContext`, `RecoveryContext` |
| `runtime.cbgr` | `partial` | [`core-tests/runtime/cbgr`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/cbgr) — tái xuất chuẩn hóa bề mặt runtime CBGR |
| `runtime.sync` | `partial` | [`core-tests/runtime/sync`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/sync) — lớp tái xuất mỏng của `spin_loop_hint` (từ `core.intrinsics.runtime.sync`) |
| `runtime.syscall` | `partial` | [`core-tests/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/syscall) — lớp tái xuất mỏng chuẩn hóa các hàm nội tại syscall thô |
| `runtime.time` | `partial` | [`core-tests/runtime/time`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/time) — lớp tái xuất mỏng của `core.intrinsics.runtime.time` |
| `runtime.tls` | `partial` | [`core-tests/runtime/tls`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/tls) — tái xuất các khe cục bộ theo luồng |
| `runtime.text` | `partial` | [`core-tests/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/text) — các hàm nội tại phân tích văn bản, định dạng, mã hóa UTF-8 và phân loại ký tự |
| `runtime.async_ops` | `partial` | [`core-tests/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/async_ops) — thời gian trôi qua đo được trong khoảng tạm ngủ không đáng tin cậy dưới trình thông dịch |
| `runtime.ctx_bridge` | `partial` | [`core-tests/runtime/ctx_bridge`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/ctx_bridge) — các kiểm thử đang hoạt động trên trình thông dịch và native đều vượt qua; việc ghi song song vào cùng một khe ngữ cảnh vẫn đang được theo dõi |
| `runtime.pool` | `partial` | [`core-tests/runtime/pool`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/pool) — submit và join chạy được; `ThreadPool` chấp nhận các hàm gọi lại `fn(Int) -> Int` / `fn(Int)` |
| `runtime.thread` | `partial` | [`core-tests/runtime/thread`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/thread) — được giới hạn trong `@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`; luồng gốc macOS hỗ trợ spawn/join/detach trong khi trình thông dịch từ chối tạo luồng gốc |
| `runtime.config` | `partial` | [`core-tests/runtime/config`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/config) — cấu hình hồ sơ (`RuntimeConfig`, `IoOp`); hai đường dẫn hiển thị chưa hoàn thiện |
| `runtime.stack_alloc` | `unverified` | [`core-tests/runtime/stack_alloc`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/stack_alloc) — các bộ cấp phát ngăn xếp, arena và pool chạy được trong VBC biên dịch từ mã nguồn và VBC đã lưu; việc tra cứu kho lưu trữ cho các phương thức hằng số tổng quát có một giới hạn riêng biệt |
| `runtime.recovery` | `partial` | [`core-tests/runtime/recovery`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/recovery) — chính sách thử lại và bộ ngắt mạch; bản triển khai `Drop` ngoại lai trên scope guard không được thực thi |
| `runtime.spawn` | `partial` | [`core-tests/runtime/spawn`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/spawn) — các tác vụ tách rời có cấu hình đòi hỏi hỗ trợ của bộ lập lịch cho các tùy chọn của chúng |
| `runtime.task_queue` | `partial` | [`core-tests/runtime/task_queue`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/task_queue) — các hàng đợi tổng quát sử dụng một mutex cho mỗi hàng đợi vòng; thực thi đồng thời trên mã gốc cần được xác thực riêng |
| `runtime.supervisor` | `partial` | [`core-tests/runtime/supervisor`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/supervisor) — truy cập supervisor gốc trong trình thông dịch đạt; truy cập mượn supervisor gốc trên mã gốc có thể thất bại |
| `runtime.mod` | `partial` | [`core-tests/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/mod) — các phạm vi đồng bộ khôi phục trạng thái cục bộ theo luồng trong trình thông dịch; điểm vào hàm gọi lại gốc có giới hạn về quyền sở hữu |

Độ bao phủ trên backend phải được xác thực riêng. Các kiểm tra thành công
trên trình thông dịch không chứng minh tính đúng đắn của tham chiếu trả về
hoặc vòng đời tài nguyên trên mã gốc.

**Các giới hạn đã biết:** việc truy cập `root_supervisor` lặp đi lặp lại
hoạt động dưới trình thông dịch. Trong thực thi mã gốc, quá trình khởi tạo
lười tạo ra giá trị kỳ vọng một lần, nhưng việc sử dụng kết quả mượn thông
qua chuỗi truy cập mà `root_supervisor()` sử dụng có thể thất bại. Chỉ
riêng việc khởi tạo thành công không đảm bảo quyền truy cập an toàn vào
tham chiếu trả về.

Vòng đời của mutex guard cũng vẫn chưa hoàn thiện: một phép kiểm tra trên
trình thông dịch có thể báo mutex đã được mở khóa trong khi guard vẫn còn
trong phạm vi. Việc hủy tài nguyên sở hữu trên mã gốc tổng quát và dọn
dẹp lock-guard vẫn chưa hoàn thiện. Xem [các giới hạn của mutex](./sync.md#mutex)
và [vòng đời tài nguyên](/vi/docs/language/references#resource-lifetime).

## Bản đồ mô-đun {#module-map}

| Mô-đun con        | Nội dung                                                          |
|-------------------|-------------------------------------------------------------------|
| `runtime.env`     | **`ExecutionEnv` (θ+)** — bộ nhớ / quyền năng / phục hồi / đồng thời. |
| `runtime.config`  | Giao thức `RuntimeConfig` và các bản triển khai theo từng hồ sơ.  |
| `runtime.executor` | Giao thức `RuntimeExecutor` và `NoopExecutor`.                   |
| `runtime.supervisor` | Cây giám sát — `Supervisor`, `SupervisorHandle`, `ChildSpec`, các chiến lược khởi động lại. |
| `runtime.recovery` | Chính sách thử lại, bộ ngắt mạch, lùi thời gian (backoff) và nhiễu ngẫu nhiên (jitter). |
| `runtime.pool`    | Tác vụ chặn, hàng đợi worker giới hạn và handle kết quả (`ThreadPool`, `PoolTaskHandle`). |
| `runtime.thread`  | Luồng hệ điều hành (`Thread`, `ThreadBuilder`, `ThreadJoinHandle<T>`, `StackTrace`). |
| `runtime.time`    | Tái xuất `monotonic_nanos`, `realtime_secs`, `realtime_nanos`, `num_cpus`, `sleep_ms`, `sleep_ns`. |
| `runtime.tls`     | Thành phần nguyên thủy lưu trữ cục bộ theo luồng (TLS).          |
| `runtime.stack_alloc` | `StackAllocator`, `ArenaAllocator` và `PoolAllocator` dùng bộ đệm cố định. |
| `runtime.task_queue` | Hàng đợi đánh cắp công việc và hàng đợi giới hạn (`WorkDeque`, `Stealer`, `StealResult`, `WorkStealingPool`, `BoundedQueue`). |
| `runtime.syscall` | Nhập các hàm nội tại nền tảng `sys.*`.                            |
| `runtime.sync`    | Lớp tái xuất mỏng chỉ chứa `spin_loop_hint` (từ `core.intrinsics.runtime.sync`). |
| `runtime.cbgr`    | Lớp kết nối CBGR-runtime: các bộ theo dõi thế hệ (generation) / kỷ nguyên (epoch). |
| `runtime.ctx_bridge` | Cầu nối giữa truy cập ngữ cảnh dựa trên khe và mệnh đề `using [...]` của ngôn ngữ. |
| `runtime.text`    | Tái xuất các hàm nội tại xử lý văn bản của runtime.               |
| `runtime.async_ops` | Triển khai `await` / `select` ở cấp độ mã lệnh (op-code).        |
| `runtime.spawn`   | Tùy chọn môi trường có phạm vi và gửi tác vụ có kiểu tới bộ thực thi bất đồng bộ đang hoạt động. |

## Môi trường thực thi — `runtime.env` {#execution-environment-runtime-env}

`ExecutionEnv.new()` tạo một môi trường gốc độc lập không gắn bộ cấp phát,
bộ thực thi hoặc trình điều khiển I/O; `root.fork()` tạo một môi trường con
với ID mới, bộ theo dõi thế hệ, bảng bộ ngắt mạch và ngăn xếp defer mới
trong khi kế thừa các ràng buộc quyền năng, chính sách thử lại và các dịch
vụ runtime đã cấu hình. Bốn trụ cột của nó là `MemoryContext` (mang `ExecutionTier`),
`CapabilityContext`, `RecoveryContext` và `ConcurrencyContext`
(mang `EnvIsolationLevel` và `RuntimeRestartPolicy`).
`ExecutionEnv` cung cấp `id()`, `parent_id()`,
`age_nanos()`, `memory()` / `memory_mut()`, `capabilities()` /
`capabilities_mut()`, `error_recovery()` / `error_recovery_mut()`,
`concurrency()` / `concurrency_mut()`, và `cleanup()` (được gọi tự động bởi
`Drop`).

Để gắn phạm vi một môi trường vào một thao tác đồng bộ, hãy gọi
`core.runtime.run(operation: fn(&mut ExecutionEnv)) -> Result<(), RuntimeScopeError>`,
hoặc triển khai giao thức `RuntimeOperation` (`fn apply(self, env: &mut ExecutionEnv)`)
và truyền giá trị đó vào `run_operation`. Lời gọi theo phạm vi sẽ đẩy một
khung ngữ cảnh cục bộ theo luồng và ghi nhận token khung của nó vào
`RUNTIME_SCOPE_SLOT` (khe `12_u8`), nhờ đó `core.runtime.is_initialized()`
báo cáo liệu luồng đang gọi có nằm trong một phạm vi runtime đang hoạt động
hay không; bản thân môi trường được truyền tường minh dưới dạng
`&mut ExecutionEnv` cho hàm gọi lại thay vì truy xuất qua một hàm truy cập
toàn cục ngầm định. Các lời gọi lồng nhau sẽ đẩy các khung độc lập và nhận
các môi trường riêng biệt; việc hủy guard affine nội bộ `RuntimeFrame` sẽ
lấy khung ra khỏi ngăn xếp khi trả về bình thường lẫn khi giải phóng ngăn
xếp (unwind) trong trình thông dịch. Các lỗi khởi tạo và lỗi khung ngữ cảnh
trả về `RuntimeScopeError` (`Initialization(RuntimeInitError) | Context(SysContextError)`).
Điểm vào hàm gọi lại trên mã gốc có thể thất bại trong quá trình sao chép
một giá trị sở hữu.

Một `CapabilityLoan<T>` (`CapabilityLoan.new(&value)`) giữ một tham chiếu
mượn có kiểu mà `CapabilityBinding.from(&loan)` lưu vào các bảng `slots`
đánh số hoặc `dynamic_ctx` động của `CapabilityContext`. Hãy giữ cho cả
giá trị lẫn đối tượng giữ khoản mượn tồn tại trong suốt vòng đời của mọi
môi trường mượn chúng. Ví dụ này ghi đè một hạn mức trong môi trường con và
đọc lại cả hai hạn mức. Phép tra cứu có kiểm tra chạy trong trình thông dịch;
quá trình biên dịch mã gốc dừng tại phép kiểm tra kiểu động.

```verum
mount core.runtime.env.{CapabilityContext, CapabilityLoan};
type Quota is { limit: Int };
type Audit is { limit: Int };
fn main() {
    let original = Quota { limit: 41 };
    let override_value = Quota { limit: 73 };
    let root_loan = CapabilityLoan.new(&original);
    let child_loan = CapabilityLoan.new(&override_value);
    let root = CapabilityContext.new().provide(&root_loan);
    let child = root.fork().provide(&child_loan);
    let parent_quota = root.get<Quota>().expect("parent quota");
    let child_quota = child.get<Quota>().expect("child quota");
    assert_eq(parent_quota.limit, 41);
    assert_eq(child_quota.limit, 73);
    assert(child.get<Audit>().is_none());
}
```

`RecoveryContext` nhúng trực tiếp trạng thái chịu lỗi cục bộ theo tác vụ
nhằm tránh cấp phát heap trên đường dẫn nóng:

- **Bộ ngắt mạch (`EnvCircuitBreakers`):** tám khe nội tuyến
  `EnvInlineCircuitBreaker` kích thước 64 byte lưu trữ các dịch vụ có tên
  vừa trong 24 byte UTF-8 và có giới hạn chính sách thỏa mãn
  `failures_to_open <= 65535`, `trial_limit <= 65535`, và
  `cooldown_ms <= 4294967295`. Các chính sách rộng hơn, tên dài hơn và các
  mục vượt quá tám khe sẽ tràn sang một bản đồ sở hữu trên heap
  (`overflow: Maybe<Map<Text, CircuitBreaker>>`); việc đăng ký lại một dịch
  vụ nội tuyến với các tham số vượt ngoài giới hạn gọn sẽ gỡ bỏ khe nội
  tuyến của nó và chuyển nó vào `overflow`. Đăng ký và truy vấn các dịch
  vụ thông qua `register_circuit_breaker(name, config)` và
  `get_circuit_breaker(&name)`.
- **Chính sách thử lại và defer:** bốn khe nội tuyến `EnvInlineRetryPolicy`
  kích thước 32 byte kèm theo `retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>`
  tùy chọn, cùng với một ngăn xếp LIFO `defer_stack` được điều khiển bởi
  `push_defer` / `run_defers` (được thực thi tự động bởi
  `ExecutionEnv.cleanup` khi `Drop`).

`SupervisorSpawnConfig.with_context(&holder)` (cũng có thể dựng qua
`SpawnConfigBuilder` với mức ưu tiên tác vụ `PriorityLevel`) cung cấp cùng loại ràng buộc
đó cho `apply_to_env(parent.fork())`. Hàm tách rời `spawn_with` nhận một
future `Send` có đầu ra `Send` và trả về một `Result`. Giá trị thành công
của nó là join handle có kiểu của bộ thực thi đang hoạt động. Mỗi biến thể
lỗi đều sở hữu future đầu vào. `NoActiveExecutor` báo hiệu không có bộ thực
thi, `ScopedEnvironment` báo hiệu một môi trường mượn đang hoạt động tường
minh, và `UnsupportedConfiguration` báo hiệu một ghi đè mà bộ thực thi
không thể giữ lại qua các lần poll. Xem [các trường môi trường và ngữ nghĩa fork](/vi/docs/architecture/execution-environment).

## Cấu hình runtime {#runtime-configuration}

`with_runtime<R, F>(operation)` khởi tạo hồ sơ `R: RuntimeConfig`, đi vào
một khung `RUNTIME_SCOPE_SLOT`, dựng một `ExecutionEnv` được cấu hình với
các handle mượn tới bộ cấp phát của hồ sơ (cộng thêm bộ thực thi và trình
điều khiển I/O khi các tính năng `async` / `io` được bật), và cho phép hàm
gọi lại đồng bộ mượn `(&R, &mut ExecutionEnv)`. Một guard affine nội bộ
`RuntimeOwner<R>` đảm bảo `profile.shutdown()` chạy đúng một lần sau khi
hàm gọi lại và môi trường của nó kết thúc, cả khi trả về bình thường lẫn
khi giải phóng ngăn xếp trong trình thông dịch. `run` và `run_operation` tạo
một phạm vi mà không khởi tạo một hồ sơ tùy chỉnh.

Các hồ sơ trên máy chủ (`FullRuntime`, `SingleThreadRuntime`, `SyncRuntime`)
dựa vào `TieredAllocator` hoặc `SimpleAllocator` cho `RuntimeAllocator`
của chúng (kết hợp với cơ chế theo dõi lease cục bộ theo luồng `ProfileTls`
trên macOS); `EmbeddedRuntime` sử dụng `StackAllocator<4096>` nội tuyến
cùng `NoopExecutor` và `NoopDriver`.

`core.runtime.config.RuntimeConfig` gắn kết mỗi hồ sơ với một bộ cấp phát,
một bộ thực thi và một trình điều khiển I/O. Mọi bộ thực thi đều có một
vòng đời. Mã tổng quát hóa theo `RuntimeExecutor` có thể kiểm tra số lượng
tác vụ của nó và tắt nó đi. Ví dụ, hồ sơ đồng bộ không có công việc bất
đồng bộ nào được lập lịch.

Một hồ sơ cho mượn các dịch vụ của riêng mình thông qua `allocator_ref()`,
`executor_handle()` và `io_driver_ref()`. Hãy mount `RuntimeConfig` để gọi
chúng. Các phương thức này là một phần của giao thức trong mọi hồ sơ, ngay
cả khi ứng dụng không bật bất kỳ tính năng gói (package feature) nào. Các
hồ sơ tùy chỉnh triển khai cả ba hàm truy cập. Các hồ sơ đồng bộ có thể trả
về `NoopExecutor` và các hồ sơ nhúng có thể trả về `NoopDriver`. Dịch vụ cụ
thể sẽ quyết định những thao tác nào hoạt động.

Để chuẩn bị một yêu cầu, hãy mount `IoOp` từ `core.runtime.config` (các trình
điều khiển triển khai `RuntimeIoDriver`, trả về `IoCompletion` và báo cáo lỗi
qua `RuntimeIoError`). Mỗi
biến thể cung cấp các trường cần thiết để khởi tạo nó. `Read` và `Write`
nhận một bộ mô tả (descriptor), một bộ đệm mượn và một độ dời (offset).
`Connect` nhận một bộ mô tả và một địa chỉ socket mượn. `Accept` và
`Close` nhận một bộ mô tả. Việc khởi tạo một yêu cầu chưa thực hiện I/O.

Trình điều khiển của hồ sơ `full` thực hiện thao tác trong quá trình
`submit` và có thể chặn luồng gọi. Một lần gửi thành công trả về một
`IoHandle` mờ (opaque). Truyền nó vào `wait` trên cùng trình điều khiển để
tiêu thụ kết quả một lần. Một thao tác vẫn có thể thất bại ngay cả khi việc
gửi yêu cầu đã thành công.

```verum
mount core.runtime.executor.{NoopExecutor, RuntimeExecutor};

fn active_after_shutdown<E: RuntimeExecutor>(executor: &E) -> Int {
    executor.shutdown();
    executor.active_tasks()
}

fn main() {
    let executor = NoopExecutor;
    assert_eq(active_after_shutdown(&executor), 0);
}
```

### Chọn hồ sơ runtime {#choosing-a-runtime-profile}

Cấu hình mặc định cho macOS và Linux trên x86-64 hoặc ARM64, và Windows
trên x86-64, bật `runtime = "full"`. Một thiết lập runtime tường minh sẽ
thay thế mặc định đó. Hồ sơ được dùng để chuẩn bị một thư viện quyết định
những khai báo nào có trong kho lưu trữ (archive) của nó. Một kho lưu trữ
rút gọn không thể cung cấp `FullRuntime` cho một ứng dụng yêu cầu hồ sơ đó.

Các hồ sơ `full` và `single_thread` cung cấp `core.runtime.task_queue`.
Chủ sở hữu `WorkDeque` lấy ra tác vụ mới nhất. Một đối tượng đánh cắp
(stealer) lấy tác vụ cũ nhất. Một hàng đợi vòng đang bận trả về
`StealResult.Retry` cho `steal()`. Các thao tác phải chờ mutex của hàng đợi
vòng bao gồm `push`, `pop`, `try_pop` và `steal_retry`. Bộ thực thi sử dụng
một hàng đợi riêng cho các tác vụ đã lập lịch.

Trình điều khiển I/O nền tảng trong `full`, `single_thread` và `no_async`
thực hiện thao tác trong quá trình `submit`. Lời gọi gửi có thể chặn. Trình
điều khiển xếp kết quả vào hàng đợi và giải phóng bộ đệm mượn của bên gọi
trước khi trả về. Các thao tác đọc và ghi có thể hoàn thành một phần, với
tối đa 4096 byte mỗi lần gửi. Tiêu thụ từng kết quả một lần bằng
`wait(handle)` hoặc `poll`. Một handle không tồn tại sẽ trả về `WouldBlock`
trong khi trình điều khiển vẫn đang mở.

`FullRuntime` và `SingleThreadRuntime` sử dụng `ProfileExecutor`. Hợp đồng
`AsyncExecutor` của nó bổ sung hai thao tác. `block_on(future)` trả về
kiểu liên kết `Output` của future cụ thể. `spawn(future)` trả về một
`JoinHandle<F.Output>` và yêu cầu cả future lẫn đầu ra của nó phải thỏa mãn
`Send`. Mã cần một trong hai thao tác có thể khai báo ràng buộc
`AsyncExecutor`.

## Cấu hình các worker bất đồng bộ {#configuring-asynchronous-workers}

`AsyncRuntimeConfig.worker_threads(count)` ghi đè số lượng worker của hồ sơ.
Giá trị không giữ việc poll trên luồng đang gọi. Một giá trị dương yêu cầu
số lượng worker tương ứng. Một giá trị âm trả về lỗi.

```verum
mount core.async.executor.AsyncRuntimeConfig;

fn main() {
    let local = AsyncRuntimeConfig.default().worker_threads(0).unwrap();
    assert_eq(local.configured_worker_threads(), 0);
    let parallel = local.worker_threads(3).unwrap();
    assert_eq(parallel.configured_worker_threads(), 3);
    assert(parallel.worker_threads(-1).is_err());
}
```

Truyền cấu hình đã xác thực vào `AsyncRuntime.with_config`. Hồ sơ `full`
yêu cầu số lượng CPU logic của máy chủ. Hồ sơ đơn luồng (`single_thread`)
đặt số lượng về không và tắt cơ chế đánh cắp công việc.

## Chỉ số runtime và đo hiệu năng — `runtime.mod` {#runtime-metrics-and-benchmarking-runtime-mod}

`core.runtime` cũng định nghĩa giao diện chỉ số nhẹ `Runtime` và bộ khung đo
hiệu năng tích hợp được sử dụng bởi các hàm `@bench`:

```verum
public type Runtime is ();

implement Runtime {
    public fn current_epoch() -> UInt32;
    public fn memory_usage() -> Int;
    public fn advance_epoch();
    public fn allocation_count() -> Int;
    public fn validate_all();
}
```

Các phương thức của giao diện `Runtime` là các hàm truy cập giữ chỗ báo
cáo `0` (`current_epoch`, `memory_usage`, `allocation_count`) hoặc thực
hiện các lệnh gọi không tác dụng (`advance_epoch`, `validate_all`).

Đối với đo thời gian theo số vòng lặp, `core.runtime` cung cấp `Bencher`
(`new`, `iter`, `ns_per_iter`, `elapsed`, `with_iterations`), hàm trợ giúp
`benchmark(name, f) -> BenchmarkResult`, `BenchmarkResult` (`name`,
`ns_per_iter`, `iterations`, `total_ns`), và ngữ cảnh `Benchmark` (`new`,
`run`, `report`).

`core.runtime` cũng tái xuất các hàm nội tại runtime cấp thấp từ
`core.intrinsics` để kết nối bộ thực thi và supervisor: `global_allocator`,
`default_executor`, `default_io_driver`, `middleware_chain_empty`,
`single_thread_block_on`, `exec_with_recovery`, `spawn_supervised`,
`supervisor_log_escalation` và `supervisor_set_parent`.

## Giám sát — `runtime.supervisor` {#supervision-runtime-supervisor}

Cơ chế giám sát kiểu Erlang/OTP trên các tác vụ bất đồng bộ. Một supervisor
sở hữu một tập hợp các tác vụ con; mỗi tác vụ con có một `ChildSpec` khai
báo cách supervisor phản ứng khi tác vụ con đó gặp lỗi.

### Các kiểu chính {#key-types}

```verum
public type SupervisorId is (UInt64);
public type ChildId      is (UInt64);

public type SupervisionStrategy is
    | OneForOne          // chỉ khởi động lại tác vụ con bị lỗi
    | OneForAll          // khởi động lại mọi tác vụ con khi có bất kỳ lỗi nào
    | RestForOne;        // khởi động lại tác vụ con bị lỗi và các tác vụ đứng sau nó

// KHÔNG phải `RestartStrategy` — tên đó thuộc về một kiểu khác trong
// `runtime.env`. Kiểu của supervisor có tiền tố.
public type SupervisorRestartStrategy is
    | Permanent          // luôn khởi động lại
    | Transient          // chỉ khởi động lại khi thoát bất thường
    | Temporary;         // không bao giờ khởi động lại

public type FailureReason is
    | NormalExit
    | ErrorExit(Text)
    | Panic(Text)
    | Timeout
    | Cancelled
    | Manual             // khởi động lại do người vận hành khởi xướng
    | SupervisorShutdown;

public type ChildStatus is
    | Running | Starting | Restarting | Terminated | Failed | Stopped;

// Một bộ theo dõi, không phải một cặp thiết lập: các bộ đếm mang tính nguyên tử
// và nằm trong kiểu, nên supervisor đọc cửa sổ mà không cần khóa.
public type RestartIntensity is {
    max_restarts:    UInt16,
    window_ms:       UInt64,
    restart_count:   AtomicU16,
    window_start_ms: AtomicU64,
    last_restart_ms: AtomicU64,
};

// Không có hàm tạo `start`, không có danh sách `modules`, không có `ty`, không có
// `significant` — một tác vụ con được đặt tên và lập lịch, còn công việc được
// giao cho `SupervisorHandle.supervise` thay vì lưu trong spec.
public type ChildSpec is {
    name:                Text,
    restart:             SupervisorRestartStrategy,
    shutdown_timeout_ms: UInt32,
    max_restarts:        UInt16,
    restart_window_secs: UInt32,
    priority:            UInt8,        // càng cao khởi động càng sớm, dừng càng muộn
};

public type ShutdownStrategy is
    | Graceful { public timeout_ms: UInt32 }   // hủy, chờ, rồi cưỡng bức
    | Brutal   { public timeout_ms: UInt32 }   // cưỡng bức sau một khoảng chờ tối thiểu
    | Infinite;                                // chờ vô hạn
```

`ChildSpec.new(name)` thiết lập Transient / 5000 ms / 10 lần khởi động
lại trong 60 giây / độ ưu tiên 100; `ChildSpec.permanent(name)` chỉ khác ở
chiến lược khởi động lại. `ShutdownStrategy.graceful()` có thời gian chờ
5000 ms và `ShutdownStrategy.brutal()` là 100 ms.

`ChildSpec` và `SupervisorRestartStrategy` triển khai `Clone`. Việc nhân
bản một đặc tả tác vụ con giữ nguyên tên, chính sách khởi động lại, các
giới hạn, thời gian chờ và độ ưu tiên của nó. Một cấu hình cũng có thể giữ
và nhân bản một đặc tả tác vụ con tùy chọn.

### Tạo supervisor {#creating-a-supervisor}

```verum
// Cửa sổ nằm ở đây dưới dạng hai số thông thường; `RestartIntensity` là bộ
// theo dõi lúc chạy mà supervisor dựng từ chúng. Không có `AutoShutdownStrategy`,
// và tên có kiểu `Text`, không phải `Maybe<Text>`.
public type SupervisorConfig is {
    strategy:                  SupervisionStrategy,
    max_restarts:              UInt16,
    restart_window_secs:       UInt32,
    escalation:                EscalationPolicy,
    shutdown:                  ShutdownStrategy,
    enable_circuit_breaker:    Bool,
    circuit_breaker_threshold: UInt16,
    name:                      Text,
};

implement SupervisorConfig {
    public fn one_for_one(name: Text) -> Self;      // và hai chiến lược còn lại
}

implement SupervisorHandle {
    public fn new(config: SupervisorConfig) -> Self;
    public fn root(config: SupervisorConfig) -> Self;
    public fn id(&self) -> SupervisorId;
    public fn name(&self) -> Text;
    public fn status(&self) -> SupervisorStatus;
    public fn set_parent(&self, parent: &SupervisorHandle) -> Result<(), SupervisorError>;

    public async fn supervise<F, T>(...) -> Result<ChildId, SupervisorError>;
    public async fn restart(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn terminate(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn shutdown(&self) -> Result<(), SupervisorError>;
}

public type SupervisorStatus is {
    id: SupervisorId, name: Text, strategy: SupervisionStrategy,
    child_count: Int, running_count: Int,
    total_restarts: UInt64, last_restart_ns: UInt64, is_running: Bool,
};

public type SupervisorError is
    | TooManyRestarts { public count: Int, public window_secs: UInt32 }
    | ChildNotFound(ChildId)
    | ShuttingDown
    | ShutdownTimedOut(ChildId)
    | SpawnFailed(Text)
    | ChannelClosed
    | InvalidSpec(Text)
    | NoParentSupervisor
    | Other(Text);
```

Truyền một hàm tạo (factory) vào `supervise` để mỗi lần khởi động lại tạo
ra một future mới. Dùng `status()` để kiểm tra số lượng tác vụ con đã đăng
ký và đang chạy. Trong quá trình `shutdown()`, supervisor đóng việc đăng ký
và dừng các tác vụ con theo thứ tự ưu tiên.

`set_parent(&parent)` giữ một liên kết yếu. Hãy giữ handle tới supervisor
cha trong suốt thời gian nó cần nhận các thông báo leo thang. Việc cố gắng
liên kết một supervisor với chính nó hoặc với một trong các nhánh con cháu
của nó sẽ trả về `SupervisorError.InvalidSpec` và giữ nguyên supervisor cha
hiện tại.

### Các hàm tiện ích tích hợp {#built-in-shortcuts}

```verum
public fn root_supervisor() -> &SupervisorHandle;

public async fn spawn_supervised<F, T>(future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_permanent<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_temporary<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;
```

### Leo thang xử lý sự cố {#escalation}

Khi một supervisor vượt quá `RestartIntensity`, nó sẽ leo thang lên
supervisor cha của mình theo `EscalationPolicy`:

```verum
public type EscalationPolicy is
    | RestartSubtree         // khởi động lại mọi tác vụ con của supervisor này
    | EscalateToParent       // nhánh @default
    | Terminate              // dừng toàn bộ cây
    | LogAndIgnore;          // dành cho các tác vụ con không trọng yếu

public type EscalationReason is
    | RestartLimitExceeded {
          child_id: ChildId, child_name: Text,
          max_restarts: UInt16, window_secs: UInt32,
          last_failure: FailureReason,
      }
    | SubSupervisorEscalation {
          supervisor_id: SupervisorId, reason: Heap<EscalationReason>,
      }
    | InternalFault { error: Text }
    | AllStrategiesExhausted;
```

`EscalateToParent` đi theo các liên kết cha đang hoạt động cho đến khi gặp
một supervisor có chính sách khác. Nếu supervisor cuối cùng trong chuỗi
cũng dùng `EscalateToParent`, nó sẽ ghi nhật ký lỗi và tắt các tác vụ con
của mình. Thông điệp leo thang bao gồm lỗi gốc ban đầu và ID của các
supervisor đã chuyển tiếp nó.

## Phục hồi — `runtime.recovery` {#recovery-runtime-recovery}

Các vòng lặp thử lại, bộ ngắt mạch, lùi thời gian (backoff) và nhiễu ngẫu
nhiên (jitter). Khả dụng trên mọi hồ sơ (bao gồm `no_async` — dạng đồng
bộ sử dụng cùng các kiểu dữ liệu).

### Thử lại {#retry}

Mọi tên trong mô-đun này đều mang tiền tố `Recovery` — các tên không có
tiền tố như `BackoffStrategy` và `RetryPolicy` không được khai báo. Độ trễ
tính bằng mili-giây, không dùng `Duration`, và không có nhánh Fibonacci.

```verum
public type RecoveryBackoffStrategy is
    | Fixed       { public delay_ms: UInt64 }
    | Linear      { public base_ms: UInt64, public increment_ms: UInt64, public max_ms: UInt64 }
    | Exponential { public base_ms: UInt64, public max_ms: UInt64, public multiplier: Int }
    | None;                                       // thử lại ngay lập tức

implement RecoveryBackoffStrategy {
    public fn calculate_delay_ms(&self, attempt: Int) -> UInt64;
    public fn exponential(base_ms: UInt64, max_ms: UInt64) -> Self;   // hệ số nhân 2
}

// Một kiểu tổng, không phải kiểu hàm.
public type RetryPredicate is
    | AllErrors
    | TransientOnly                    // hết thời gian chờ, ngắt kết nối
    | Custom(fn(&Text) -> Bool);

public type JitterConfig is
    | None
    | Proportional(UInt8)              // phần trăm 0-100 của độ trễ
    | Fixed(UInt64)                    // cộng hoặc trừ chừng này ms
    | Full;                            // 0 .. độ trễ

implement JitterConfig {
    public fn apply(&self, delay_ms: UInt64) -> UInt64;
}

// Cấu hình và chính sách là hai kiểu riêng: chính sách mang
// trạng thái đang chạy.
public type RuntimeRetryConfig is {
    public max_attempts: Int,
    public backoff:      RecoveryBackoffStrategy,
    public jitter:       JitterConfig,
    public retry_on:     RetryPredicate,
};

public type RecoveryRetryPolicy is {
    public config:          RuntimeRetryConfig,
    public current_attempt: Int,               // số lần thử lại đã ghi nhận; bắt đầu từ 0
    public total_retries:   Int,
    public last_error:      Maybe<Text>,
};
```

Chính sách thử lại nhận quyền sở hữu thông điệp được truyền vào
`record_retry(message)`. Thông điệp gần nhất có sẵn trong `last_error`.
Việc gọi `reset()` sẽ xóa thông điệp đó và đặt lại `current_attempt`. Bộ
đếm trọn đời `total_retries` được giữ nguyên.

### Bộ ngắt mạch {#circuit-breaker}

```verum
// Ba biến thể trần — hạn chót và số lần thử nghiệm là trạng thái trên
// bộ ngắt mạch, không phải dữ liệu kèm theo của trạng thái.
public type RecoveryCircuitState is
    | Closed                 // bình thường
    | Open                   // đang từ chối
    | HalfOpen;              // đang kiểm tra phục hồi

public type RecoveryCircuitBreakerConfig is {
    public failure_threshold:  UInt16,
    public required_successes: UInt16,
    public timeout_ms:         UInt32,        // chuyển Open -> HalfOpen sau khoảng này
    public error_predicate:    ErrorPredicate,
};

public type RecoveryCircuitBreaker is { /* trạng thái nguyên tử */ };
public type CircuitBreakerStats is { /* các bộ đếm */ };
public type CircuitBreakerError<E> is
    | Open                     // bộ ngắt mạch đã từ chối lời gọi; không có lỗi bên trong
    | Failed(E);               // lời gọi đã chạy và thất bại, mang theo E
```

`execute_with_retry` nhận một chính sách khả biến (mutable) và một hàm
không tham số. Mỗi lần thử sẽ gọi hàm đó để tạo một future mới với
`Output = Result<T, E>`. `execute_with_circuit_breaker` nhận một bộ ngắt
mạch dùng chung và cùng loại hàm như trên. Một bộ ngắt mạch đang mở trả về
`CircuitBreakerError.Open` trước khi gọi hàm. Một lời gọi thất bại trả về
`CircuitBreakerError.Failed(error)`, ngay cả khi vị từ lỗi đã cấu hình loại
trừ lỗi đó khỏi bộ đếm lỗi.

Cả hai hàm trợ giúp đều có thể trả về một tham chiếu mà hàm tạo (factory)
đã nắm giữ sẵn. Đối tượng được tham chiếu phải tồn tại lâu hơn kết quả trả
về. Một future có thể tạm dừng rồi mới trả về tham chiếu đó. Việc trả về
tham chiếu tới một trường do future tạm thời sở hữu sẽ khiến bên gọi nhận
về một tham chiếu treo (dangling reference), vì vậy trình biên dịch từ chối
bản triển khai đó.

### Các biến thể nội tuyến {#the-inline-variants}

`InlineCircuitBreaker` và `InlineRetryPolicy` được lưu theo giá trị nhằm
tránh cấp phát heap trên đường dẫn nóng; `RecoveryCircuitBreaker` và
`RecoveryRetryPolicy` ở trên dành cho trạng thái sống lâu được chia sẻ giữa
các tác vụ. `RuntimeRecoveryStrategy` lựa chọn giữa chúng.

## Luồng — `runtime.thread` {#threads-runtime-thread}

Luồng ở cấp độ hệ điều hành. Chỉ khả dụng trên các hồ sơ có hỗ trợ đa
luồng (`full`, `no_async`). Bị đình chỉ trên `single_thread`, `no_heap`,
`embedded`. Mô-đun khai báo
`@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`
làm ranh giới nền tảng được hỗ trợ; FreeBSD bị loại trừ tại ranh giới
mô-đun thay vì quay về dùng một bản triển khai của máy chủ.

Trên macOS, `ThreadId.current()` và `Thread.current_id()` trả về định danh
nhân Darwin của luồng đang gọi. Việc nhường quyền thực thi (yield) vẫn giữ
nguyên định danh đó. `Thread.available_parallelism()` báo cáo số lượng bộ
xử lý khả dụng cho tiến trình. `Thread.sleep_ms(n)` và
`Thread.sleep(duration)` tạm dừng luồng đang gọi. Thời lượng bằng không
hoặc âm sẽ trả về ngay lập tức. Việc lập lịch có thể khiến khoảng tạm ngủ
dương kéo dài hơn yêu cầu.

Trên macOS gốc, `Thread.builder().name("sum").spawn(calculate)` khởi chạy
một luồng có thể join. Nếu `calculate` trả về `19 * 4 - 3`, việc join
handle sẽ trả về `Result.Ok(73)`. Hàm gọi lại phải đồng bộ và không bắt giữ
(capture) bất kỳ giá trị nào. Một closure có biến cục bộ bị bắt giữ hoặc
kích thước ngăn xếp bị từ chối sẽ trả về `ThreadError.SpawnFailed` trước
khi hàm gọi lại chạy. Dùng `ThreadBuilder.spawn` để xử lý lỗi khởi tạo.
Hàm tiện ích `Thread.spawn` sẽ panic khi thất bại. Bộ dựng cấp cao trả về
`SpawnFailed` trên Linux và Windows gốc.

Một handle chỉ có thể join một lần. Định danh của nó trở nên khả dụng khi
worker bắt đầu chạy. Phép join đợi worker hoàn tất và di chuyển kết quả
của nó về cho bên gọi. Một panic trong hàm gọi lại tạo ra
`ThreadError.Panicked`. Một phép join gốc thất bại tạo ra
`ThreadError.JoinFailed`. Việc hủy (drop) một handle chưa join sẽ tách rời
(detach) worker. Kết quả của nó được giải phóng khi worker kết thúc.

Trình thông dịch báo lỗi thao tác không được hỗ trợ đối với
`pthread_create`, `pthread_join` và `pthread_detach`, bao gồm cả các khai
báo có tên liên kết ngoại lai tường minh. Nó cũng từ chối các syscall
`clone` và `clone3` thô trên Linux.

```verum
public type ThreadId is { public id: UInt64 };  // PartialEq, Eq, Hash, Clone, Copy, Debug, Display
public type Thread   is ();

public type affine ThreadJoinHandle<T> is { /* các trường riêng tư */ };
implement<T> ThreadJoinHandle<T> {
    public fn id(&self) -> ThreadId;
    public fn name(&self) -> Maybe<&Text>;
    public fn is_finished(&self) -> Bool;
    public fn join(mut self) -> Result<T, ThreadError>;
}

public type ThreadBuilder is {
    public name: Maybe<Text>,
    public stack_size: Maybe<Int>,
};

implement ThreadBuilder {
    public fn new() -> ThreadBuilder;
    public fn name(self, name: Text) -> ThreadBuilder;
    public fn stack_size(self, size: Int) -> ThreadBuilder;
    public fn spawn<T: Send>(self, f: fn() -> T)
        -> Result<ThreadJoinHandle<T>, ThreadError>;
}

implement Thread {
    public fn spawn<T: Send>(f: fn() -> T) -> ThreadJoinHandle<T>;
    public fn builder() -> ThreadBuilder;
    public fn current_id() -> ThreadId;
    public fn yield_now();
    public fn sleep(duration: Duration);
    public fn sleep_ms(ms: Int);
    public fn available_parallelism() -> Int;
    public fn park();
    public fn unpark(thread_id: ThreadId);
}

public type ThreadError is
    | SpawnFailed | JoinFailed | Panicked | InvalidName;

public type ThreadStackFrame is {
    public ip: UInt64,
    public symbol: Maybe<Text>,
    public file: Maybe<Text>,
    public line: Maybe<Int>,
    public column: Maybe<Int>,
};
```

`StackTrace.capture()` ghi nhận tối đa 64 khung ngăn xếp đang hoạt động trên
luồng đang gọi, bắt đầu từ lời gọi trong cùng. Trình thông dịch cung cấp
tên hàm và vị trí mã nguồn nếu có. Các khung của nó có con trỏ lệnh bằng
không. Các khung trên macOS gốc chứa địa chỉ trả về. Các trường ký hiệu
(symbol) và mã nguồn của chúng để trống. Các đích mã gốc khác có thể trả
về một dấu vết rỗng.

Hãy kiểm tra `trace.len()` hoặc `trace.is_empty()` trước khi truy cập chỉ
mục trên `trace.frames()`. Ví dụ, `trace.frames()[0].ip` đọc địa chỉ trả
về trong cùng trên macOS gốc. `StackTrace.empty()` khởi tạo một dấu vết
rỗng trên mọi tầng.

## Nhóm worker chặn {#blocking-worker-pools}

Sử dụng `ThreadPool` cho các tác vụ chặn có tham số nguyên. Hãy dùng một
hàm tự do hoặc một closure không bắt giữ giá trị nào. Thao tác gửi tác vụ
sẽ kiểm tra đối tượng khả gọi ngay cả khi nó được truyền qua một hàm khác.
Một hàm gọi lại có bắt giữ giá trị hoặc tham chiếu sẽ bị từ chối trước khi
tác vụ đi vào hàng đợi.

Một nhóm cục bộ tái sử dụng các worker của mình. Nhóm dùng chung toàn tiến
trình được khởi động ở lần gửi tác vụ đầu tiên. `pool.submit(func, arg)`
là một phương thức thực thể (instance method) trong khi `ThreadPool.global_submit(func, arg)`
là một phương thức **tĩnh** trên `ThreadPool`; cả hai đều nhận `fn(Int) -> Int`
và trả về một `PoolTaskHandle`, nhờ vậy các tác vụ có thể được thu thập kết quả
theo bất kỳ thứ tự nào.

| Phương thức | Loại | Chữ ký |
|---|---|---|
| `ThreadPool.new` | Tĩnh | `fn new(num_workers: Int) -> ThreadPool` (mặc định là `4` khi `<= 0`) |
| `ThreadPool.submit` | Thực thể | `fn submit(&self, func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.global_submit` | Tĩnh | `fn global_submit(func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.dispatch` | Thực thể | `fn dispatch(&self, func: fn(Int), arg: Int)` |
| `ThreadPool.global_dispatch` | Tĩnh | `fn global_dispatch(func: fn(Int), arg: Int)` |
| `PoolTaskHandle.join` | Thực thể | `fn join(&mut self) -> Int` (lũy đẳng; các lần gọi sau trả về `0`) |

```verum
mount core.runtime.pool.ThreadPool;

fn triple(x: Int) -> Int { x * 3 }

fn main() {
    let pool = ThreadPool.new(2);
    let mut first = pool.submit(triple, 15);
    let mut second = ThreadPool.global_submit(triple, 9);
    assert_eq(second.join(), 27);
    assert_eq(first.join(), 45);
}
```

Trình thông dịch thực thi các tác vụ được gửi bằng `submit` và
`global_submit` trên chính luồng đang gọi. Trên Darwin, các worker gốc
thực thi hàm gọi lại trên các luồng của hệ điều hành. Các đích mã gốc khác
không cung cấp nhóm worker này. Một số lượng worker dương chọn kích thước
cho nhóm cục bộ. Truyền số không hoặc số âm sẽ chọn bốn worker.

Đối với một tác vụ tự công bố trạng thái hoàn thành của riêng nó, hãy dùng
`pool.dispatch(callback, arg)` hoặc `ThreadPool.global_dispatch(callback, arg)`.
Cả hai đều nhận `fn(Int)` và trả về `Unit`. Các hàm gọi lại công khai của
nhóm phải hoàn thành mà không tạm dừng (suspend). Trên Darwin, `dispatch`
trả về khi hàng đợi tiếp nhận tác vụ. Một hàng đợi đầy sẽ chờ đến khi có
chỗ trống. Trình thông dịch chạy hàm gọi lại cục bộ ngay trong lúc gửi và
xếp các hàm gọi lại toàn cục lồng nhau vào lượt tiếp theo của bộ lập lịch.
Việc đóng một nhóm cục bộ sẽ rút cạn (drain) các tác vụ đã tiếp nhận của nó.

Các worker cơ sở dữ liệu bất đồng bộ và trình theo dõi hệ thống tệp đi vào
thông qua một thao tác lập lịch riêng biệt. Trình thông dịch xếp worker vào
hàng đợi trước khi chạy lệnh đầu tiên của nó và bảo toàn các giá trị cục
bộ của nó qua một lần nhường quyền thực thi (yield).

Việc hủy (drop) nhóm cục bộ sẽ join các worker của nó. Một handle hoàn
thành có thể tồn tại lâu hơn nhóm đó. Lần gọi `join()` đầu tiên của nó trả
về kết quả của hàm gọi lại, và các lần gọi tiếp theo trả về không. Việc
hủy một handle chưa thu thập sẽ đợi hoàn thành và loại bỏ kết quả.

## Thời gian — `runtime.time` {#time-runtime-time}

`runtime.time` là một lớp tái xuất mỏng của các khai báo
chuẩn hóa đã kết nối trong `core.intrinsics.runtime.time` — một nguồn chân
lý duy nhất cho cả hai tầng, duy trì một định nghĩa chuẩn duy nhất thay vì
nhân bản các cây runtime. `Instant`, `Duration` và các kiểu lịch biểu nằm
trong [`core.time`](/vi/docs/stdlib/time), không nằm ở đây.

```verum
public mount core.intrinsics.runtime.time.{
    monotonic_nanos,   // fn() -> UInt64 — nano-giây đơn điệu
    realtime_secs,     // fn() -> Int64  — giây Unix
    realtime_nanos,    // fn() -> UInt64 — nano-giây Unix
    num_cpus,          // fn() -> Int    — số CPU logic
    sleep_ms,          // fn(ms: UInt64)
    sleep_ns,          // fn(ns: UInt64)
};
```

Các lệnh mount phía người dùng bảo toàn đích định danh đầy đủ của mỗi mục
tái xuất. `core-tests/runtime/time/` kiểm tra `monotonic_nanos` và
`num_cpus` thông qua lớp chuyển tiếp này để chúng đi tới đúng bản triển
khai runtime dự kiến.

## Lưu trữ cục bộ theo luồng — `runtime.tls` {#thread-local-storage-runtime-tls}

`runtime.tls` là một lớp tái xuất mỏng của `core.intrinsics.runtime.tls` —
API khe thô trên một kho `user_tls_slots` chuyên biệt (các opcode VBC
`TlsGet` `0xE9` / `TlsSet` `0xEA`, `SyncExtended` `0xF3` với các opcode con
`TlsSlot*` `0x50–0x54`, và `PushContext` / `PopContext` `0xB3` / `0xB4`;
hệ thống ngữ cảnh điền vào các khe cao riêng biệt nên không thể va chạm).

```verum
public mount core.intrinsics.runtime.tls.{
    tls_get_base,      // fn() -> *mut Byte
    tls_slot_get,      // fn(UInt8) -> *const Byte
    tls_slot_set,      // fn(UInt8, *const Byte)
    tls_slot_clear,    // fn(UInt8)
    tls_slot_has,      // fn(UInt8) -> Bool
    tls_frame_push,    // fn() -> *const Byte   — cặp cân bằng:
    tls_frame_pop,     // fn()                  — lấy khung ĐỈNH ra
    tls_read_ptr, tls_write_ptr,      // <T> truy cập độ dời thô
    tls_read_i32, tls_write_i32,
    tls_read_usize, tls_write_usize,
};
```

Lưu ý quy tắc khung: `tls_frame_pop()` KHÔNG nhận tham số — đó là thao tác
lấy ra theo ngăn xếp cân bằng, không phải khôi phục theo địa chỉ token.

## Bộ cấp phát ngăn xếp / arena / pool — `runtime.stack_alloc` {#stack-arena-pool-allocators-runtime-stackalloc}

Các bộ cấp phát có độ trễ xác định trên các bộ đệm cố định `[Byte; SIZE]`.
Công dụng CHÍNH là cho các hồ sơ `no_heap` / `embedded` (bộ cấp phát của
`EmbeddedRuntime`). Mô-đun này không bị giới hạn bởi cfg; các bản triển
khai khép kín của nó cũng khả dụng trên runtime `full` (arena cho yêu cầu,
pool cho kết nối). Bề mặt API thực tế:

```verum
public type StackAllocator<const SIZE: Int> is { /* bộ đệm + đỉnh bump + mức cao nhất */ };
public type StackSavepoint is { public top: Int, public alloc_count: Int };
public type ArenaAllocator<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> is { /* phân đoạn */ };
public type PoolAllocator<const BLOCK_SIZE: Int, const BLOCK_COUNT: Int> is { /* danh sách trống */ };
// Cài đặt sẵn: TinyStackAllocator (1 KiB) / Small (4) / Medium (16) / Large (64)

implement<const SIZE: Int> StackAllocator<SIZE> {
    public fn new() -> Self;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn dealloc(&mut self, ptr: *mut Byte, layout: Layout);   // chỉ theo thứ tự LIFO
    public fn save(&self) -> StackSavepoint;
    public fn restore(&mut self, savepoint: StackSavepoint);
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining(&self) -> Int;
    public fn watermark(&self) -> Int;
    public fn alloc_count(&self) -> Int;
    public fn reset(&mut self);       // giữ nguyên mức cao nhất trọn đời
    public fn reset_all(&mut self);   // xóa luôn mức cao nhất
}
```

Cả ba bộ cấp phát đều triển khai `core.mem.allocator.Alloc`. Phép cấp phát
ngăn xếp căn chỉnh địa chỉ trả về bên trong bộ đệm nền. Một arena chuyển
sang phân đoạn (chunk) tiếp theo khi kích thước và độ căn chỉnh yêu cầu
không vừa trong phân đoạn hiện tại. Một pool theo dõi các khối trống tách
biệt với nội dung của chúng, kể cả các khối nhỏ hơn một từ máy. Một yêu
cầu quá cỡ hoặc cạn tài nguyên vẫn bảo toàn các vùng cấp phát đang hoạt
động. Việc tái cấp phát bảo toàn tiền tố đã khởi tạo vừa với kích thước mới.

Pool này có chỗ cho một khối. Lần cấp phát thứ hai báo cạn tài nguyên, và
byte trong khối đầu tiên vẫn đọc được cho đến khi khối đó được giải phóng.

```verum
mount core.runtime.stack_alloc.PoolAllocator;
mount core.mem.allocator.{Alloc, AllocError, Layout};

fn reserve_byte<A: Alloc>(store: &mut A) -> Result<*mut Byte, AllocError> {
    store.alloc(Layout.from_size_align(1, 1))
}

fn pooled_byte() -> Bool {
    let mut pool = PoolAllocator<4, 1>.new();
    let byte = match reserve_byte(&mut pool) {
        Result.Ok(ptr) => ptr,
        Result.Err(_) => return false,
    };
    unsafe { *byte = 37; }
    let full = pool.alloc_block() is Result.Err;
    let retained = unsafe { *byte } == 37;
    pool.free_block(byte);
    full && retained && pool.available() == 1
}
```

Các kiểu cụ thể và các lời gọi thông qua `Alloc` hoạt động trong VBC biên
dịch từ mã nguồn và VBC đã lưu. Việc nạp một phương thức hằng số tổng quát
thông qua kho lưu trữ thư viện chuẩn có một giới hạn tra cứu phương thức
riêng biệt.

```verum
public type ArenaSavepoint is { chunk: Int, pos: Int, total: Int };

implement<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> ArenaAllocator<CHUNK_SIZE, MAX_CHUNKS> {
    public fn new() -> Self;
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining_in_chunk(&self) -> Int;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn reset(&mut self);
    public fn save(&self) -> ArenaSavepoint;
    public fn restore(&mut self, savepoint: ArenaSavepoint);
}
```

`ScopedStack<SIZE>` và `ScopedArena<CHUNK_SIZE, MAX_CHUNKS>` bọc một tham
chiếu mượn khả biến của `StackAllocator` hoặc `ArenaAllocator` và tự động
khôi phục điểm lưu (savepoint) của nó khi `Drop`. Các bí danh tiện dụng bao
gồm `SmallArena` (4 KiB × 16), `MediumArena` (16 KiB × 32), và
`ConnectionPool` (`PoolAllocator<1024, 128>`).

Việc thực thi ràng buộc hồ sơ tại thời điểm dựng — chẳng hạn như từ chối
`Heap.new(v)` dưới `no_heap` — chưa được triển khai; xem
[các tầng runtime → hồ sơ](/vi/docs/architecture/runtime-tiers#axis-3-runtime-profiles).

## Cầu nối ngữ cảnh — `runtime.ctx_bridge` {#context-bridge-runtime-ctxbridge}

`core.runtime.ctx_bridge` kết nối các lệnh `CtxGet`, `CtxProvide`, `CtxEnd`
và các trampoline sinh tác vụ do AOT phát ra tới kho khe chuẩn hóa trong
`core.sys.common` (các khe TLS của nền tảng dưới AOT; `ContextStack` của
trình thông dịch dưới Tầng 0).

| Hàm | Chữ ký | Hành vi |
|---|---|---|
| `env_ctx_get` | `fn env_ctx_get(slot_id: Int) -> Int` | Đọc từ thô trong khe cho `slot_id`, hoặc `0` nếu chưa đặt hay vượt phạm vi. |
| `env_ctx_set` | `fn env_ctx_set(slot_id: Int, value: Int)` | Cài đặt `value` vào khe `slot_id`; panic nếu `slot_id` nằm ngoài `0..CONTEXT_SLOT_COUNT`. |
| `env_ctx_end` | `fn env_ctx_end(slot_id: Int)` | Xóa khe `slot_id` khi thoát phạm vi; panic nếu `slot_id` nằm ngoài `0..CONTEXT_SLOT_COUNT`. |
| `env_active_slot_count` | `fn env_active_slot_count() -> Int` | Đếm số khe ngữ cảnh hiện đang có giá trị trong `0..CONTEXT_SLOT_COUNT`. |
| `env_install_parent_contexts` | `fn env_install_parent_contexts(slots_ptr: Int, count: Int)` | Sao chép `count` mục `(slot_id: Int64, value: Int64)` 16 byte đóng gói từ bộ đệm sinh tác vụ của cha vào các khe TLS của luồng con kèm kiểm tra con trỏ null, số lượng âm và tràn số. |

## Hàng đợi đánh cắp công việc và hàng đợi giới hạn — `runtime.task_queue` {#work-stealing-and-bounded-queues-runtime-taskqueue}

`core.runtime.task_queue` cung cấp các hàng đợi hai đầu đánh cắp công việc
tổng quát được bảo vệ bằng mutex và một hàng đợi FIFO MPMC giới hạn (tách biệt
với `ChaseLevDeque` kích thước cố định nội bộ của bộ thực thi). Chủ sở hữu
lấy ra tác vụ mới nhất (`pop_back`) trong khi bên đánh cắp nhận tác vụ cũ
nhất (`pop_front`).

| Kiểu | Các phương thức chính | Ngữ nghĩa |
|---|---|---|
| `StealResult<T>` | `Success(T) \| Empty \| Retry`; `is_success()`, `is_empty()`, `into_option() -> Maybe<T>` | Kết quả của một lần thử đánh cắp không chặn (`Retry` khi khóa của hàng đợi nạn nhân đang bị tranh chấp). |
| `WorkDeque<T: Send>` | `new()`, `with_capacity(cap)`, `stealer() -> Stealer<T>`, `push(value)`, `pop() -> Maybe<T>`, `try_pop()`, `len()`, `is_empty()`, `capacity()` | Hàng đợi hai đầu phía chủ sở hữu (`DEFAULT_CAPACITY = 256`, `MIN_CAPACITY = 16`, `MAX_CAPACITY = 1 << 24`). Cài đặt `Send` + `Sync` khi `T: Send`. |
| `Stealer<T: Send>` | `steal() -> StealResult<T>`, `steal_retry() -> Maybe<T>`, `steal_batch(&mut List<T>, max: Int) -> Int`, `len()`, `is_empty()`, `Clone` | Handle đánh cắp có thể nhân bản. `steal()` bỏ qua các hàng đợi vòng đang bận với `Retry`; `steal_retry()` và `steal_batch()` đợi khóa. |
| `WorkStealingPool<T: Send>` | `new(worker_count)`, `deque(worker_id) -> &WorkDeque<T>`, `stealers_for(worker_id) -> &List<Stealer<T>>`, `try_steal(worker_id, start_index: &mut Int) -> Maybe<T>`, `total_tasks() -> Int` | Tập hợp các hàng đợi hai đầu theo từng worker với cơ chế đánh cắp vòng tròn giữa các đồng cấp, đẩy `start_index` lên khi thành công. |
| `BoundedQueue<T: Send>` | `new(capacity)`, `try_push(value) -> Result<(), T>`, `try_pop() -> Maybe<T>`, `len()`, `is_empty()`, `is_full()`, `capacity()` | Hàng đợi FIFO MPMC giới hạn (dung lượng được làm tròn lên lũy thừa của hai, tối thiểu 2). Hàng đợi đầy trả về `Result.Err(value)` mà không hủy bỏ mục đó. |

## Đồng thời có kiểu — `core.concurrency` {#typed-concurrency-core-concurrency}

Đối với các mô hình đồng thời có kiểu ở mức cao hơn ngoài `core.async` và
`core.sync`, xem **[`core.concurrency`](/vi/docs/stdlib/concurrency)**:

- `core.concurrency.process` — đại số tiến trình Hoare-CSP và π-calculus
  trong đó các tiến trình đồng thời kết hợp qua các kênh có kiểu.
- `core.concurrency.session` — các giao thức kênh kiểu phiên (session-typed)
  Honda-Vasconcelos-Kubo (`Send`, `Recv`, `End`) được kiểm tra tại thời
  điểm biên dịch để ngăn chặn sai lệch giao thức và khóa chết (deadlock).

Đối với thực thi tiến trình con của hệ điều hành (`Command`, `Child`,
`ExitStatus`, `Stdio`), xem **[`core.io`](/vi/docs/stdlib/io)** (`core.io.process`).
Đối với điều khiển đầu cuối và TTY, xem **[`core.term`](/vi/docs/stdlib/term)**.

## Xem thêm {#see-also}

- **[kiến trúc → môi trường thực thi](/vi/docs/architecture/execution-environment)**
  — bố cục đầy đủ của θ+ và vòng đời.
- **[kiến trúc → các tầng runtime](/vi/docs/architecture/runtime-tiers)**
  — chế độ thực thi, các tầng an toàn CBGR, và sáu hồ sơ runtime.
- **[stdlib → bất đồng bộ](/vi/docs/stdlib/async)** — `Future`, `Task`,
  `nursery`, `spawn_with`, kênh (channel), luồng dữ liệu (stream).
- **[stdlib → đồng thời](/vi/docs/stdlib/concurrency)** — đại số tiến trình
  π-calculus và các giao thức kiểu phiên.
- **[stdlib → io](/vi/docs/stdlib/io)** — tệp, luồng dữ liệu và tiến trình con (`core.io.process`).
- **[stdlib → đồng bộ hóa](/vi/docs/stdlib/sync)** — mutex, rwlock,
  atomic, rào chắn (barrier).
- **[stdlib → term](/vi/docs/stdlib/term)** — định kiểu giao diện, bố cục và nguyên thủy TTY đầu cuối.
- **[ngôn ngữ → bất đồng bộ & đồng thời](/vi/docs/language/async-concurrency)**
  — các cấu trúc ngôn ngữ hướng người dùng.
- **[ngôn ngữ → xử lý lỗi](/vi/docs/language/error-handling)** —
  `throws`, `try`, `recover`, `defer`, `errdefer`.
