---
sidebar_position: 3
title: runtime
description: "core.runtime — Verum 运行时（ExecutionEnv、执行器、监督树、线程池、恢复机制、定时器、TLS），依据 core/runtime 中的实现编写。"
status: partial
status_detail: "解释器下的监督器访问可以正常工作；原生代码中通过惰性初始化访问器使用借用结果可能会失败。互斥锁守卫生命周期以及通用的原生资源清理仍未完成。请查阅下方的 API 与子模块限制说明。"
status_defects:
  - area: "解释器中的原生线程"
    summary: "pthread 的创建、join 与 detach 会显式拒绝执行。解释器不提供原生线程回调的隔离并发执行。"
  - area: "线程池"
    summary: "在解释器下支持提交任务以及通过 PoolTaskHandle.join 获取整数结果；泛型类型返回值仍需通过通道（channel）传递。"
  - area: "上下文桥接"
    summary: "在单个任务中读取与写入上下文槽位可正常工作。两个任务并行写入同一槽位不保证一致性；请将上下文限制在提供它的任务内部使用。"
  - area: "栈分配"
    summary: "各分配器本身自包含且可用，但以 const 泛型参数化的 implement 块上的方法无法解析，而这构成了大部分易用性接口。请直接调用自由函数。"
  - area: "文本"
    summary: "有一对 Unicode 大小写分类映射存在误判。运行时文本接口的其余部分均正确。"
  - area: "异步操作"
    summary: "在解释器下跨休眠（sleep）测量经过的时间并不可靠。请改为直接在两端读取时钟。"
locale: "zh"
canonicalId: "stdlib/runtime"
canonicalSha256: "899124d6f7685b80"
slug: "/zh/docs/stdlib/runtime"
---

# `core.runtime` {#core-runtime}

> **状态说明。** 请参阅[标准库状态徽章体系](/zh/docs/stdlib/overview#stdlib-status-badge-system)。

运行时模块是语言与操作系统交互的唯一接口层。凡是底层涉及 `sys.*` 调用的功能——调度、Future、线程、定时器、内存区域、TLS、重试循环——都集中于此。`core/runtime/` 在六种配置文件体系中定义了五种运行时配置文件（`full`、`single_thread`、`no_async`、`no_heap`、`embedded`），并与纯无运行时配置 `none`（`core/sys/no_runtime.vr`）并列；每种配置文件都会替换进以下接口的兼容实现。关于如何选择配置文件，请参阅[运行时层级 → 运行时配置文件](/zh/docs/architecture/runtime-tiers#axis-3-runtime-profiles)。

本文档记录的全部内容均与 `core/runtime/` 中的 `.vr` 源码一致。标有*（协议）*的条目表示由多个配置文件共同实现的类型化接口；标有*（记录类型）*的条目表示具体类型。

## 选择运行时表层 {#choosing-a-runtime-surface}

| 目标 | 子模块 | 核心类型与入口点 |
|---|---|---|
| 按任务携带内存、能力、恢复与并发四大支柱 | `core.runtime.env` | `ExecutionEnv.new()`、`root.fork()`、`MemoryContext`、`CapabilityContext` |
| 选择目标运行时配置文件（`full`、`single_thread`、`no_async`、`embedded`） | `core.runtime.config` | `RuntimeConfig`、`RuntimeInitError`、`RuntimeIoDriver`、`IoOp` |
| 监督可重启的子任务与监督树 | `core.runtime.supervisor` | `Supervisor`、`SupervisorHandle`、`ChildSpec`、`RestartStrategy` |
| 重试瞬时失败或熔断级联错误 | `core.runtime.recovery` | `RecoveryRetryPolicy`、`RecoveryBackoffStrategy`、`RecoveryCircuitBreaker` |
| 将阻塞任务卸载到有界工作线程池 | `core.runtime.pool`、`core.runtime.task_queue` | `ThreadPool`、`PoolTaskHandle`、`WorkDeque`、`BoundedQueue` |
| 直接派生或检查操作系统线程 | `core.runtime.thread` | `Thread`、`ThreadBuilder`、`ThreadId`、`StackTrace` |
| 定长缓冲区 / 无堆分配区域 | `core.runtime.stack_alloc` | `StackAllocator`、`ArenaAllocator`、`PoolAllocator` |

## 快速开始 {#quick-start}

通过 `core.runtime.env` 检查 CBGR 执行层级契约与根任务标识：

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

## 子模块状态概览 {#submodule-status-overview}

下表汇总了 `core-tests/runtime/` 下各子模块的一致性状态（Ring 3，其中 `runtime.thread` 与 `runtime.pool` 为 `core.async` 提供底层操作系统线程与工作线程池原语）：

| 模块 | 状态 | 一致性测试套件与备注 |
|---|---|---|
| `runtime.env` | `partial` | [`core-tests/runtime/env`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/env) — `ExecutionEnv`、`CapabilityContext`、`RecoveryContext` |
| `runtime.cbgr` | `partial` | [`core-tests/runtime/cbgr`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/cbgr) — CBGR 运行时界面的规范重导出 |
| `runtime.sync` | `partial` | [`core-tests/runtime/sync`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/sync) — `spin_loop_hint` 的轻量级重导出（源自 `core.intrinsics.runtime.sync`） |
| `runtime.syscall` | `partial` | [`core-tests/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/syscall) — 原始系统调用内建函数的轻量级规范重导出 |
| `runtime.time` | `partial` | [`core-tests/runtime/time`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/time) — `core.intrinsics.runtime.time` 的轻量级重导出 |
| `runtime.tls` | `partial` | [`core-tests/runtime/tls`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/tls) — 线程局部存储槽位重导出 |
| `runtime.text` | `partial` | [`core-tests/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/text) — 文本解析、格式化、UTF-8 编码与字符分类内建函数 |
| `runtime.async_ops` | `partial` | [`core-tests/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/async_ops) — 在解释器下跨休眠（sleep）测量经过的时间不可靠 |
| `runtime.ctx_bridge` | `partial` | [`core-tests/runtime/ctx_bridge`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/ctx_bridge) — 活跃的解释器与原生测试已通过；并行写入同一上下文槽位仍在跟进中 |
| `runtime.pool` | `partial` | [`core-tests/runtime/pool`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/pool) — 提交与 join 可运行；`ThreadPool` 接收 `fn(Int) -> Int` / `fn(Int)` 回调 |
| `runtime.thread` | `partial` | [`core-tests/runtime/thread`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/thread) — 限定于 `@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`；macOS 原生线程支持 spawn/join/detach，而解释器拒绝创建原生线程 |
| `runtime.config` | `partial` | [`core-tests/runtime/config`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/config) — 配置文件配置（`RuntimeConfig`、`IoOp`）；有两条展示路径不完整 |
| `runtime.stack_alloc` | `unverified` | [`core-tests/runtime/stack_alloc`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/stack_alloc) — 栈、区域和对象池分配器可在源码编译与已保存的 VBC 中运行；通过归档查找 const 泛型方法存在单独的限制 |
| `runtime.recovery` | `partial` | [`core-tests/runtime/recovery`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/recovery) — 重试策略与熔断器；作用域守卫上的外部 `Drop` 不会被执行 |
| `runtime.spawn` | `partial` | [`core-tests/runtime/spawn`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/spawn) — 带配置的分离（detached）任务需要调度器对其选项的支持 |
| `runtime.task_queue` | `partial` | [`core-tests/runtime/task_queue`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/task_queue) — 泛型队列为每个环形缓冲区使用一个互斥锁；原生并发仍需单独验证 |
| `runtime.supervisor` | `partial` | [`core-tests/runtime/supervisor`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/supervisor) — 解释器下的根监督器访问通过；原生代码中借用访问根监督器可能会失败 |
| `runtime.mod` | `partial` | [`core-tests/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/mod) — 同步作用域会在解释器中恢复线程局部状态；原生回调入口存在所有权限制 |

后端覆盖度必须单独验证。解释器测试通过并不代表原生代码的返回引用或资源生命周期行为正确。

**已知限制：**在解释器下，重复访问根监督器可以正常工作。在原生执行中，惰性初始化能够成功生成一次预期值，但通过 `root_supervisor()` 所使用的访问器链使用该借用结果时可能会失败。仅初始化成功并不足以保证对所返回引用的安全访问。

互斥锁守卫的生命周期也仍不完整：解释器检查可能会在守卫仍处于作用域内时报告互斥锁已解锁。通用的原生自有资源销毁与锁守卫清理同样不完整。请参阅[互斥锁限制](./sync.md#mutex)与[资源生命周期](/zh/docs/language/references#resource-lifetime)。

## 模块地图 {#module-map}

| 子模块 | 内容 |
|---|---|
| `runtime.env` | **`ExecutionEnv` (θ+)** — 内存 / 能力 / 恢复 / 并发上下文。 |
| `runtime.config` | `RuntimeConfig` 协议与各配置文件的具体实现。 |
| `runtime.executor` | `RuntimeExecutor` 协议与 `NoopExecutor`。 |
| `runtime.supervisor` | 监督树 — `Supervisor`、`SupervisorHandle`、`ChildSpec`、重启策略。 |
| `runtime.recovery` | 重试策略、熔断器、退避与抖动（jitter）。 |
| `runtime.pool` | 阻塞任务、有界工作队列与结果句柄（`ThreadPool`、`PoolTaskHandle`）。 |
| `runtime.thread` | 操作系统线程（`Thread`、`ThreadBuilder`、`ThreadJoinHandle<T>`、`StackTrace`）。 |
| `runtime.time` | 重导出 `monotonic_nanos`、`realtime_secs`、`realtime_nanos`、`num_cpus`、`sleep_ms`、`sleep_ns`。 |
| `runtime.tls` | 线程局部存储（TLS）原语。 |
| `runtime.stack_alloc` | 固定缓冲区分配器 `StackAllocator`、`ArenaAllocator` 与 `PoolAllocator`。 |
| `runtime.task_queue` | 工作窃取与有界队列（`WorkDeque`、`Stealer`、`StealResult`、`WorkStealingPool`、`BoundedQueue`）。 |
| `runtime.syscall` | 平台 `sys.*` 内建函数导入。 |
| `runtime.sync` | 仅作为 `spin_loop_hint` 的轻量级重导出（源自 `core.intrinsics.runtime.sync`）。 |
| `runtime.cbgr` | CBGR（基于能力与代际的引用）运行时胶水层：代际 / 纪元追踪器。 |
| `runtime.ctx_bridge` | 在基于槽位的上下文访问与语言的 `using [...]` 子句之间架设桥梁。 |
| `runtime.text` | 重导出运行时文本内建函数。 |
| `runtime.async_ops` | 操作码级别的 `await` / `select` 实现。 |
| `runtime.spawn` | 带作用域的环境选项，以及向活动异步执行器提交类型化任务。 |

## 执行环境 — `runtime.env` {#execution-environment-runtime-env}

`ExecutionEnv.new()` 创建一个不附带分配器、执行器或 I/O 驱动的独立根环境；`root.fork()` 会继承能力绑定、重试策略及已配置的运行时服务，同时为子环境分配新的 ID、代际追踪器、熔断器表和延迟栈。它的四大支柱是 `MemoryContext`（携带 `ExecutionTier`）、`CapabilityContext`、`RecoveryContext` 以及 `ConcurrencyContext`（携带 `EnvIsolationLevel` 与 `RuntimeRestartPolicy`）。`ExecutionEnv` 提供 `id()`、`parent_id()`、`age_nanos()`、`memory()` / `memory_mut()`、`capabilities()` / `capabilities_mut()`、`error_recovery()` / `error_recovery_mut()`、`concurrency()` / `concurrency_mut()` 以及 `cleanup()`（也会由 `Drop` 自动调用）。

若要将环境作用域限定于同步操作，请调用 `core.runtime.run(operation: fn(&mut ExecutionEnv)) -> Result<(), RuntimeScopeError>`，或实现 `RuntimeOperation` 协议（`fn apply(self, env: &mut ExecutionEnv)`）并将值传入 `run_operation`。进入带作用域的入口会压入一个线程局部上下文帧，并将其帧令牌写入 `RUNTIME_SCOPE_SLOT`（槽位 `12_u8`），因此 `core.runtime.is_initialized()` 可报告调用线程是否处于活跃的运行时作用域内；环境本身作为 `&mut ExecutionEnv` 显式传给回调，而不通过全局环境访问器获取。嵌套调用会压入独立帧并获得各自独立的环境；内部仿射守卫 `RuntimeFrame` 在析构时会弹出帧，从而在解释器下于正常返回与栈展开时均能恢复外层状态。初始化失败与上下文帧错误返回 `RuntimeScopeError`（`Initialization(RuntimeInitError) | Context(SysContextError)`）。原生回调入口在执行自有值复制时可能失败。

`CapabilityLoan<T>`（`CapabilityLoan.new(&value)`）持有带类型的借用，由 `CapabilityBinding.from(&loan)` 存入 `CapabilityContext` 的编号 `slots` 或动态 `dynamic_ctx` 表中。对于借用它们的每一个环境，都必须保证原始值与借用持有者保持存活。以下示例在子环境中覆盖配额并分别读取父子配额；该带检查的查找可在解释器中运行，而原生编译会在动态类型测试处中止。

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

`RecoveryContext` 将任务局部的容错状态内联嵌入结构中，以避免热路径上的堆分配：

- **熔断器（`EnvCircuitBreakers`）：** 八个 64 字节内联 `EnvInlineCircuitBreaker` 槽位用于存放名称不超过 24 UTF-8 字节且策略上限满足 `failures_to_open <= 65535`、`trial_limit <= 65535`、`cooldown_ms <= 4294967295` 的服务。更宽泛的策略、更长的名称以及超出八个的条目会溢出至自有堆映射（`overflow: Maybe<Map<Text, CircuitBreaker>>`）；使用超出紧凑上限的参数重新注册内联服务时，会移除其内联槽位并迁移到 `overflow`。通过 `register_circuit_breaker(name, config)` 与 `get_circuit_breaker(&name)` 注册和查询服务。
- **重试策略与延迟栈：** 四个 32 字节内联 `EnvInlineRetryPolicy` 槽位配合可选的 `retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>`，外加由 `push_defer` / `run_defers` 驱动的 LIFO `defer_stack`（在 `Drop` 时由 `ExecutionEnv.cleanup` 自动执行）。

`SupervisorSpawnConfig.with_context(&holder)`（也可通过带有任务 `PriorityLevel` 的 `SpawnConfigBuilder` 构建）为 `apply_to_env(parent.fork())` 提供同类绑定。分离式 `spawn_with` 接受输出类型为 `Send` 的 `Send` Future 并返回 `Result`。其成功值为活动执行器的类型化 join 句柄。每种错误变体均拥有输入 Future 的所有权。`NoActiveExecutor` 报告缺少执行器，`ScopedEnvironment` 报告存在显式激活的借用环境，`UnsupportedConfiguration` 报告执行器无法跨 poll 保留的覆盖配置。请参阅[环境字段与 fork 语义](/zh/docs/architecture/execution-environment)。

## 运行时配置 {#runtime-configuration}

`with_runtime<R, F>(operation)` 会初始化配置文件 `R: RuntimeConfig`，进入一个 `RUNTIME_SCOPE_SLOT` 帧，构造带有该配置文件分配器借用句柄（以及在启用 `async` / `io` 特性时附带执行器和 I/O 驱动）的 `ExecutionEnv`，并将 `(&R, &mut ExecutionEnv)` 借用给同步回调。内部仿射守卫 `RuntimeOwner<R>` 保证在解释器中无论正常返回还是栈展开，回调及其环境结束后都会执行一次 `profile.shutdown()`。`run` 与 `run_operation` 则用于创建不初始化自定义配置文件的作用域。

宿主配置文件（`FullRuntime`、`SingleThreadRuntime`、`SyncRuntime`）的 `RuntimeAllocator` 由 `TieredAllocator` 或 `SimpleAllocator` 支撑（在 macOS 上搭配线程级 `ProfileTls` 租约追踪）；`EmbeddedRuntime` 使用内联的 `StackAllocator<4096>` 以及 `NoopExecutor` 和 `NoopDriver`。

`core.runtime.config.RuntimeConfig` 将每个配置文件与一个分配器、一个执行器和一个 I/O 驱动关联起来。每个执行器都有生命周期。针对 `RuntimeExecutor` 编写的泛型代码可以检查其任务计数并关闭它。例如，同步配置文件中没有任何被调度的异步任务。

配置文件通过 `allocator_ref()`、`executor_handle()` 和 `io_driver_ref()` 借出自身服务。挂载 `RuntimeConfig` 即可调用它们。即使应用程序未启用任何包特性（feature），这些方法也属于每个配置文件协议的一部分。自定义配置文件需实现全部三个访问器。同步配置文件可返回 `NoopExecutor`，嵌入式配置文件可返回 `NoopDriver`。实际可用的操作取决于具体的服务实现。

要准备 I/O 请求，请从 `core.runtime.config` 挂载 `IoOp`（驱动实现 `RuntimeIoDriver`，产出 `IoCompletion`，并通过 `RuntimeIoError` 报告失败）。每个变体都暴露构造它所需的字段。`Read` 和 `Write` 接收描述符、借用缓冲区与偏移量。`Connect` 接收描述符与借用套接字地址。`Accept` 和 `Close` 接收描述符。构造请求本身不会执行 I/O。

`full` 配置文件的驱动会在 `submit` 期间执行操作，并可能阻塞调用方。成功提交会返回一个不透明的 `IoHandle`。将其传入同一驱动的 `wait` 即可一次性消费结果。即使提交成功，操作本身仍有可能失败。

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

### 选择运行时配置文件 {#choosing-a-runtime-profile}

在 x86-64 或 ARM64 架构的 macOS 与 Linux，以及 x86-64 架构的 Windows 上，默认配置启用 `runtime = "full"`。显式指定的运行时设置会覆盖该默认值。构建库时所用的配置文件决定了其归档中包含哪些声明。精简版归档无法为请求完整运行时的应用程序提供 `FullRuntime`。

`full` 与 `single_thread` 配置文件暴露 `core.runtime.task_queue`。`WorkDeque` 的所有者弹出最新任务，窃取者（stealer）则获取最旧任务。繁忙的环形缓冲区会向 `steal()` 返回 `StealResult.Retry`。会等待环形缓冲区互斥锁的操作包括 `push`、`pop`、`try_pop` 与 `steal_retry`。执行器另行使用一个独立队列存放定时调度的任务。

`full`、`single_thread` 与 `no_async` 中的平台 I/O 驱动都在 `submit` 期间执行操作。提交可能阻塞。驱动在返回前会将结果入队并释放调用方的借用缓冲区。读写可能部分完成，每次提交最多处理 4096 字节。请使用 `wait(handle)` 或 `poll` 一次性消费每个结果。驱动处于打开状态时，缺失的句柄会返回 `WouldBlock`。

`FullRuntime` 与 `SingleThreadRuntime` 使用 `ProfileExecutor`。其 `AsyncExecutor` 契约增加了两项操作：`block_on(future)` 返回具体 Future 的关联 `Output`；`spawn(future)` 返回 `JoinHandle<F.Output>`，并要求 Future 与其输出均满足 `Send`。需要这两种操作的代码可以声明 `AsyncExecutor` 约束。

## 配置异步工作线程 {#configuring-asynchronous-workers}

`AsyncRuntimeConfig.worker_threads(count)` 会覆盖配置文件的工作线程数。设为零表示保持在调用线程上轮询；正数表示请求对应数量的工作线程；负数则会返回错误。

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

将校验后的配置传入 `AsyncRuntime.with_config`。`full` 配置文件会请求宿主的逻辑 CPU 核心数；`single_thread` 配置文件会将数量设为零并禁用工作窃取（work stealing）。

## 运行时指标与基准测试 — `runtime.mod` {#runtime-metrics-and-benchmarking-runtime-mod}

`core.runtime` 还定义了轻量级的 `Runtime` 指标门面以及供 `@bench` 函数使用的内置基准测试框架：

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

`Runtime` 门面的方法均为占位访问器，报告 `0`（`current_epoch`、`memory_usage`、`allocation_count`）或执行空操作（`advance_epoch`、`validate_all`）。

对于基于迭代的计时，`core.runtime` 提供 `Bencher`（`new`、`iter`、`ns_per_iter`、`elapsed`、`with_iterations`）、辅助函数 `benchmark(name, f) -> BenchmarkResult`、`BenchmarkResult`（`name`、`ns_per_iter`、`iterations`、`total_ns`）以及 `Benchmark` 上下文（`new`、`run`、`report`）。

`core.runtime` 还从 `core.intrinsics` 重导出了用于执行器与监督器接入的底层运行时内建函数：`global_allocator`、`default_executor`、`default_io_driver`、`middleware_chain_empty`、`single_thread_block_on`、`exec_with_recovery`、`spawn_supervised`、`supervisor_log_escalation` 以及 `supervisor_set_parent`。

## 监督机制 — `runtime.supervisor` {#supervision-runtime-supervisor}

面向异步任务的 Erlang/OTP 风格监督机制。监督器管理一组子任务；每个子任务都有一个 `ChildSpec`，用于声明子任务失败时监督器的响应策略。

### 核心类型 {#key-types}

```verum
public type SupervisorId is (UInt64);
public type ChildId      is (UInt64);

public type SupervisionStrategy is
    | OneForOne          // 仅重启失败的子任务
    | OneForAll          // 任意子任务失败时重启所有子任务
    | RestForOne;        // 重启失败的子任务及其后续子任务

// 注意不是 `RestartStrategy` —— 该名称属于 `runtime.env` 中的另一类型。
// 监督器版本带有前缀。
public type SupervisorRestartStrategy is
    | Permanent          // 总是重启
    | Transient          // 仅在异常退出时重启
    | Temporary;         // 从不重启

public type FailureReason is
    | NormalExit
    | ErrorExit(Text)
    | Panic(Text)
    | Timeout
    | Cancelled
    | Manual             // 操作员手动触发的重启
    | SupervisorShutdown;

public type ChildStatus is
    | Running | Starting | Restarting | Terminated | Failed | Stopped;

// 这是一个追踪器，而非一对配置项：计数器为原子类型且内嵌于该类型中，
// 因此监督器无需加锁即可读取时间窗口。
public type RestartIntensity is {
    max_restarts:    UInt16,
    window_ms:       UInt64,
    restart_count:   AtomicU16,
    window_start_ms: AtomicU64,
    last_restart_ms: AtomicU64,
};

// 没有 `start` 工厂、没有 `modules` 列表、没有 `ty`、没有 `significant` ——
// 子任务仅需命名并被调度，工作任务通过 `SupervisorHandle.supervise` 传入，
// 而非存放在规格中。
public type ChildSpec is {
    name:                Text,
    restart:             SupervisorRestartStrategy,
    shutdown_timeout_ms: UInt32,
    max_restarts:        UInt16,
    restart_window_secs: UInt32,
    priority:            UInt8,        // 优先级越高越早启动、越晚停止
};

public type ShutdownStrategy is
    | Graceful { public timeout_ms: UInt32 }   // 取消、等待，超时后强制停止
    | Brutal   { public timeout_ms: UInt32 }   // 极短超时后强制停止
    | Infinite;                                // 无限等待
```

`ChildSpec.new(name)` 默认给出 Transient / 5000 ms / 每 60 s 最多 10 次重启 / 优先级 100；`ChildSpec.permanent(name)` 仅在重启策略上有所不同。`ShutdownStrategy.graceful()` 为 5000 ms，`ShutdownStrategy.brutal()` 为 100 ms。

`ChildSpec` 和 `SupervisorRestartStrategy` 实现了 `Clone`。克隆子任务规格会保留其名称、重启策略、限制、超时与优先级。配置对象也可以持有并克隆一个可选的子任务规格。

### 创建监督器 {#creating-a-supervisor}

```verum
// 时间窗口在此以两个普通数字存储；`RestartIntensity` 是监督器基于它们构建的
// 运行时追踪器。这里没有 `AutoShutdownStrategy`，且名称为 `Text` 而非 `Maybe<Text>`。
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
    public fn one_for_one(name: Text) -> Self;      // 以及另外两种策略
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

请向 `supervise` 传入一个工厂函数，以便每次重启时都能创建全新的 Future。使用 `status()` 检查已注册和正在运行的子任务数量。在 `shutdown()` 期间，监督器会关闭新任务注册并按优先级顺序停止各子任务。

`set_parent(&parent)` 会保留弱引用连接。只要希望父监督器继续接收故障上报，就必须保持其句柄存活。尝试将监督器链接到自身或其后代之一会返回 `SupervisorError.InvalidSpec`，并保留原有的父监督器。

### 内置快捷函数 {#built-in-shortcuts}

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

### 故障上报（Escalation） {#escalation}

当监督器超出 `RestartIntensity` 时，它会根据 `EscalationPolicy` 向其父监督器上报：

```verum
public type EscalationPolicy is
    | RestartSubtree         // 重启该监督器下的全部子任务
    | EscalateToParent       // @default 分支
    | Terminate              // 停止整棵监督树
    | LogAndIgnore;          // 适用于非关键子任务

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

`EscalateToParent` 会沿着存活的父节点链接向上传递，直到抵达采用其他策略的监督器。如果链条末端的监督器同样配置为 `EscalateToParent`，则会记录失败日志并关闭其全部子任务。上报消息中会包含初始失败原因以及转发该上报的各级监督器 ID。

## 恢复机制 — `runtime.recovery` {#recovery-runtime-recovery}

重试循环、熔断器、退避与抖动策略。在所有配置文件中均可用（包括 `no_async` —— 同步形式使用完全相同的类型）。

### 重试 {#retry}

此模块中的每个名称都带有 `Recovery` 前缀——不存在无前缀的 `BackoffStrategy` 与 `RetryPolicy`。延迟单位为毫秒而非 `Duration`，且没有 Fibonacci 分支。

```verum
public type RecoveryBackoffStrategy is
    | Fixed       { public delay_ms: UInt64 }
    | Linear      { public base_ms: UInt64, public increment_ms: UInt64, public max_ms: UInt64 }
    | Exponential { public base_ms: UInt64, public max_ms: UInt64, public multiplier: Int }
    | None;                                       // 立即重试

implement RecoveryBackoffStrategy {
    public fn calculate_delay_ms(&self, attempt: Int) -> UInt64;
    public fn exponential(base_ms: UInt64, max_ms: UInt64) -> Self;   // 倍率为 2
}

// 和类型，而非函数类型。
public type RetryPredicate is
    | AllErrors
    | TransientOnly                    // 超时、连接重置
    | Custom(fn(&Text) -> Bool);

public type JitterConfig is
    | None
    | Proportional(UInt8)              // 延迟的百分比 0-100
    | Fixed(UInt64)                    // 上下浮动该毫秒数
    | Full;                            // 0 .. delay

implement JitterConfig {
    public fn apply(&self, delay_ms: UInt64) -> UInt64;
}

// 配置与策略是两个独立类型：策略对象持有运行时状态。
public type RuntimeRetryConfig is {
    public max_attempts: Int,
    public backoff:      RecoveryBackoffStrategy,
    public jitter:       JitterConfig,
    public retry_on:     RetryPredicate,
};

public type RecoveryRetryPolicy is {
    public config:          RuntimeRetryConfig,
    public current_attempt: Int,               // 已记录的重试次数；从零开始
    public total_retries:   Int,
    public last_error:      Maybe<Text>,
};
```

重试策略会接管传入 `record_retry(message)` 的消息所有权。最新消息可通过 `last_error` 访问。调用 `reset()` 会清空该消息并重置 `current_attempt`，而累计生命周期计数 `total_retries` 会保留。

### 熔断器 {#circuit-breaker}

```verum
// 三个无载荷变体 —— 超时截止时间与试探计数作为状态保存在熔断器上，
// 而非附带在状态变体中。
public type RecoveryCircuitState is
    | Closed                 // 正常
    | Open                   // 拒绝请求
    | HalfOpen;              // 试探恢复中

public type RecoveryCircuitBreakerConfig is {
    public failure_threshold:  UInt16,
    public required_successes: UInt16,
    public timeout_ms:         UInt32,        // 经过此时间后从 Open -> HalfOpen
    public error_predicate:    ErrorPredicate,
};

public type RecoveryCircuitBreaker is { /* 原子状态 */ };
public type CircuitBreakerStats is { /* 计数器 */ };
public type CircuitBreakerError<E> is
    | Open                     // 熔断器拒绝了调用；无内部错误
    | Failed(E);               // 调用已执行并失败，携带 E
```

`execute_with_retry` 接收一个可变策略与一个零参数函数。每次尝试都会调用该函数以创建一个输出为 `Result<T, E>` 的新 Future。`execute_with_circuit_breaker` 接收一个共享熔断器与同类函数。处于开启状态的熔断器会在调用该函数前直接返回 `CircuitBreakerError.Open`。即使配置的谓词将该错误排除在失败计数之外，调用失败仍会返回 `CircuitBreakerError.Failed(error)`。

两个辅助函数都可以返回工厂函数已持有的引用。被引用对象必须在返回结果之后依然存活。Future 可以先挂起再返回该引用。若尝试返回指向临时 Future 自身所拥有字段的引用，将会给调用方留下悬垂引用，因此编译器会拒绝此类实现。

### 内联变体 {#the-inline-variants}

`InlineCircuitBreaker` 和 `InlineRetryPolicy` 按值存储，以避免热路径上的堆分配；上文的 `RecoveryCircuitBreaker` 和 `RecoveryRetryPolicy` 则面向跨任务共享的长生命周期状态。`RuntimeRecoveryStrategy` 用于在两者之间进行选择。

## 线程 — `runtime.thread` {#threads-runtime-thread}

操作系统级线程。仅在具备线程支持的配置文件中可用（`full`、`no_async`）；在 `single_thread`、`no_heap` 与 `embedded` 中不可用。该模块将 `@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))` 声明为其受支持的平台边界；FreeBSD 在模块边界被排除，而不会回退到宿主实现。

在 macOS 上，`ThreadId.current()` 与 `Thread.current_id()` 返回调用线程的 Darwin 内核标识符。让出调度（yield）会保留该身份。`Thread.available_parallelism()` 报告当前进程可用的处理器数量。`Thread.sleep_ms(n)` 与 `Thread.sleep(duration)` 会挂起调用线程。零或负的时长会立即返回。由于调度延迟，正时长的休眠可能比请求的时间更久。

在原生 macOS 上，`Thread.builder().name("sum").spawn(calculate)` 会启动一个可 join 的线程。若 `calculate` 返回 `19 * 4 - 3`，对句柄执行 join 会返回 `Result.Ok(73)`。回调必须是同步函数且不捕获任何值。带有捕获局部变量的闭包或被拒绝的栈大小会在回调运行前返回 `ThreadError.SpawnFailed`。请使用 `ThreadBuilder.spawn` 处理启动失败；便捷函数 `Thread.spawn` 在失败时会直接 panic。高层构建器在原生 Linux 与 Windows 上返回 `SpawnFailed`。

句柄只能 join 一次。其标识符在工作线程启动后即可获取。执行 join 会等待工作线程结束，并将其结果移动给调用方。回调中的 panic 会产生 `ThreadError.Panicked`。原生 join 失败会产生 `ThreadError.JoinFailed`。丢弃未 join 的句柄会分离（detach）工作线程，其结果将在工作线程结束后释放。

解释器会对 `pthread_create`、`pthread_join` 和 `pthread_detach`（包括带有显式外部链接名称的声明）报告不支持该操作。它同样拒绝原始的 Linux `clone` 和 `clone3` 系统调用。

```verum
public type ThreadId is { public id: UInt64 };  // PartialEq, Eq, Hash, Clone, Copy, Debug, Display
public type Thread   is ();

public type affine ThreadJoinHandle<T> is { /* 私有字段 */ };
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

`StackTrace.capture()` 会记录调用线程上最多 64 个活动栈帧，从最内层调用开始。解释器会提供函数名及可用的源码位置，其栈帧中的指令指针为零。原生 macOS 栈帧包含返回地址，其符号和源码字段为空。其他原生目标平台可能返回空追踪。

在索引 `trace.frames()` 之前，请先检查 `trace.len()` 或 `trace.is_empty()`。例如，`trace.frames()[0].ip` 在原生 macOS 上读取最内层的返回地址。`StackTrace.empty()` 在所有层级上都会构造一个空栈追踪。

## 阻塞工作线程池 {#blocking-worker-pools}

对于接收整数参数的阻塞式工作任务，请使用 `ThreadPool`。请传入自由函数或不捕获任何值的闭包。即使可调用对象是通过另一个函数间接传入的，提交时也会进行检查；捕获了值或引用的回调会在进入队列前被拒绝。

局部线程池会复用其工作线程。进程级全局线程池会在首次提交时启动。`pool.submit(func, arg)` 是实例方法，而 `ThreadPool.global_submit(func, arg)` 是 `ThreadPool` 上的**静态**方法；两者均接受 `fn(Int) -> Int` 并返回 `PoolTaskHandle`，因此任务可以按任意顺序回收。

| 方法 | 种类 | 签名 |
|---|---|---|
| `ThreadPool.new` | 静态方法 | `fn new(num_workers: Int) -> ThreadPool`（当 `<= 0` 时默认为 `4`） |
| `ThreadPool.submit` | 实例方法 | `fn submit(&self, func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.global_submit` | 静态方法 | `fn global_submit(func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.dispatch` | 实例方法 | `fn dispatch(&self, func: fn(Int), arg: Int)` |
| `ThreadPool.global_dispatch` | 静态方法 | `fn global_dispatch(func: fn(Int), arg: Int)` |
| `PoolTaskHandle.join` | 实例方法 | `fn join(&mut self) -> Int`（幂等；后续调用返回 `0`） |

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

解释器会在调用线程上执行通过 `submit` 与 `global_submit` 提交的任务。在 Darwin 平台上，原生工作线程会在操作系统线程上执行该回调；其他原生目标平台不提供此线程池。正数工作线程计数决定局部线程池大小；传入零或负数则会选择四个工作线程。

对于自行发布完成结果的任务，请使用 `pool.dispatch(callback, arg)` 或 `ThreadPool.global_dispatch(callback, arg)`。两者均接收 `fn(Int)` 并返回 `Unit`。公开线程池的回调必须在无挂起的情况下完成。在 Darwin 平台上，当队列接纳任务后 dispatch 即返回；队列已满时会等待容量空出。解释器会在提交期间直接运行局部回调，并将嵌套的全局回调排入下一轮调度器轮次。关闭局部线程池会排空其已接纳的任务。

异步数据库工作线程与文件系统监视器通过独立的调度器操作进入。解释器会在运行其第一条指令前将工作线程入队，并在挂起让出（yield）期间保留其局部值。

丢弃局部线程池会 join 其所有工作线程。完成句柄的生命周期可以超过该线程池。首次调用 `join()` 会返回回调结果，后续调用则返回零。丢弃未收集的句柄会等待任务完成并丢弃其结果。

## 时间 — `runtime.time` {#time-runtime-time}

`runtime.time` 是 `core.intrinsics.runtime.time` 中规范、已接线声明的轻量级重导出——为两个执行层维护单一规范定义，而非重复维护多套运行时模块树。`Instant`、`Duration` 以及日历类型位于 [`core.time`](/zh/docs/stdlib/time)，不在此处。

```verum
public mount core.intrinsics.runtime.time.{
    monotonic_nanos,   // fn() -> UInt64 — 单调纳秒数
    realtime_secs,     // fn() -> Int64  — Unix 秒
    realtime_nanos,    // fn() -> UInt64 — Unix 纳秒
    num_cpus,          // fn() -> Int    — 逻辑 CPU 数量
    sleep_ms,          // fn(ms: UInt64)
    sleep_ns,          // fn(ns: UInt64)
};
```

调用方挂载时会保留每次重导出的限定目标。`core-tests/runtime/time/` 通过该垫片检查 `monotonic_nanos` 与 `num_cpus`，确保它们抵达预期的运行时实现。

## 线程局部存储 — `runtime.tls` {#thread-local-storage-runtime-tls}

`runtime.tls` 是 `core.intrinsics.runtime.tls` 的轻量级重导出——它是位于专用 `user_tls_slots` 存储之上的原始槽位 API（VBC 操作码 `TlsGet` `0xE9` / `TlsSet` `0xEA`、`SyncExtended` `0xF3` 的 `TlsSlot*` 子操作码 `0x50–0x54`，以及 `PushContext` / `PopContext` `0xB3` / `0xB4`；上下文系统填充独立的高位槽位，不会发生冲突）。

```verum
public mount core.intrinsics.runtime.tls.{
    tls_get_base,      // fn() -> *mut Byte
    tls_slot_get,      // fn(UInt8) -> *const Byte
    tls_slot_set,      // fn(UInt8, *const Byte)
    tls_slot_clear,    // fn(UInt8)
    tls_slot_has,      // fn(UInt8) -> Bool
    tls_frame_push,    // fn() -> *const Byte   — 成对平衡调用：
    tls_frame_pop,     // fn()                  — 弹出栈顶帧
    tls_read_ptr, tls_write_ptr,      // <T> 原始偏移访问
    tls_read_i32, tls_write_i32,
    tls_read_usize, tls_write_usize,
};
```

请注意帧纪律：`tls_frame_pop()` 不接受任何参数——它是平衡栈弹出，而非基于令牌的恢复操作。

## 栈 / 区域 / 对象池分配器 — `runtime.stack_alloc` {#stack-arena-pool-allocators-runtime-stackalloc}

基于固定 `[Byte; SIZE]` 缓冲区的确定性延迟分配器。主要用途为 `no_heap` / `embedded` 配置文件（`EmbeddedRuntime` 的分配器）。该模块不受 cfg 门控限制；其自包含实现同样可在完整运行时上使用（如请求级区域、连接池）。实际 API 界面如下：

```verum
public type StackAllocator<const SIZE: Int> is { /* 缓冲区 + 碰撞指针栈顶 + 水位线 */ };
public type StackSavepoint is { public top: Int, public alloc_count: Int };
public type ArenaAllocator<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> is { /* 分块结构 */ };
public type PoolAllocator<const BLOCK_SIZE: Int, const BLOCK_COUNT: Int> is { /* 空闲链表 */ };
// 预设尺寸：TinyStackAllocator (1 KiB) / Small (4) / Medium (16) / Large (64)

implement<const SIZE: Int> StackAllocator<SIZE> {
    public fn new() -> Self;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn dealloc(&mut self, ptr: *mut Byte, layout: Layout);   // 仅支持 LIFO
    public fn save(&self) -> StackSavepoint;
    public fn restore(&mut self, savepoint: StackSavepoint);
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining(&self) -> Int;
    public fn watermark(&self) -> Int;
    public fn alloc_count(&self) -> Int;
    public fn reset(&mut self);       // 保留生命周期最高水位线
    public fn reset_all(&mut self);   // 同时清零水位线
}
```

这三种分配器均实现了 `core.mem.allocator.Alloc`。栈分配器会在后备缓冲区内对齐返回的地址。当请求的大小与对齐无法容纳于当前块时，区域分配器会切换至后续块。对象池会独立于块内容追踪空闲块，包括小于机器字长的块。超大或耗尽的请求会保留现有存活的分配。重分配会保留能容纳进新大小的已初始化前缀。

以下对象池仅能容纳一个块。第二次分配会报告容量耗尽，而第一个块中的字节在被释放之前始终保持可读。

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

具体类型以及通过 `Alloc` 进行的调用在源码编译与已保存的 VBC（Verum 字节码）中均可正常工作。通过标准库归档加载 const 泛型方法存在单独的方法查找限制。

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

`ScopedStack<SIZE>` 与 `ScopedArena<CHUNK_SIZE, MAX_CHUNKS>` 包装对 `StackAllocator` 或 `ArenaAllocator` 的可变借用，并在 `Drop` 时自动恢复其保存点。便捷别名包括 `SmallArena`（4 KiB × 16）、`MediumArena`（16 KiB × 32）与 `ConnectionPool`（`PoolAllocator<1024, 128>`）。

构建期的配置文件强制执行（例如在 `no_heap` 下拒绝 `Heap.new(v)`）尚未实现；请参阅[运行时层级 → 运行时配置文件](/zh/docs/architecture/runtime-tiers#axis-3-runtime-profiles)。

## 上下文桥接 — `runtime.ctx_bridge` {#context-bridge-runtime-ctxbridge}

`core.runtime.ctx_bridge` 将 AOT 生成的 `CtxGet`、`CtxProvide`、`CtxEnd` 以及 spawn 跳板（trampoline）桥接至 `core.sys.common` 中的规范槽位存储（AOT 下为平台 TLS 槽位；Tier 0 下为解释器的 `ContextStack`）。

| 函数 | 签名 | 行为 |
|---|---|---|
| `env_ctx_get` | `fn env_ctx_get(slot_id: Int) -> Int` | 读取 `slot_id` 对应的原始槽位字；若未设置或越界则返回 `0`。 |
| `env_ctx_set` | `fn env_ctx_set(slot_id: Int, value: Int)` | 将 `value` 安装至槽位 `slot_id`；若 `slot_id` 超出 `0..CONTEXT_SLOT_COUNT` 范围则触发 panic。 |
| `env_ctx_end` | `fn env_ctx_end(slot_id: Int)` | 在作用域退出时清除槽位 `slot_id`；若 `slot_id` 超出 `0..CONTEXT_SLOT_COUNT` 范围则触发 panic。 |
| `env_active_slot_count` | `fn env_active_slot_count() -> Int` | 统计 `0..CONTEXT_SLOT_COUNT` 中当前已填充的上下文槽位数量。 |
| `env_install_parent_contexts` | `fn env_install_parent_contexts(slots_ptr: Int, count: Int)` | 从父 spawn 缓冲区将 `count` 个紧凑的 16 字节 `(slot_id: Int64, value: Int64)` 条目复制到子线程的 TLS 槽位，附带空指针、负计数及溢出检查。 |

## 工作窃取与有界队列 — `runtime.task_queue` {#work-stealing-and-bounded-queues-runtime-taskqueue}

`core.runtime.task_queue` 提供由互斥锁保护的泛型工作窃取双端队列以及有界 MPMC FIFO 队列（区别于执行器内部固定大小的 `ChaseLevDeque`）。所有者从尾部弹出最新任务（`pop_back`），而窃取者从头部认领最旧任务（`pop_front`）。

| 类型 | 核心方法 | 语义 |
|---|---|---|
| `StealResult<T>` | `Success(T) \| Empty \| Retry`；`is_success()`、`is_empty()`、`into_option() -> Maybe<T>` | 非阻塞窃取尝试的结果（目标队列锁受争用时返回 `Retry`）。 |
| `WorkDeque<T: Send>` | `new()`、`with_capacity(cap)`、`stealer() -> Stealer<T>`、`push(value)`、`pop() -> Maybe<T>`、`try_pop()`、`len()`、`is_empty()`、`capacity()` | 所有者侧双端队列（`DEFAULT_CAPACITY = 256`、`MIN_CAPACITY = 16`、`MAX_CAPACITY = 1 << 24`）。当 `T: Send` 时实现 `Send` + `Sync`。 |
| `Stealer<T: Send>` | `steal() -> StealResult<T>`、`steal_retry() -> Maybe<T>`、`steal_batch(&mut List<T>, max: Int) -> Int`、`len()`、`is_empty()`、`Clone` | 可克隆的窃取句柄。`steal()` 对繁忙的环形缓冲区返回 `Retry` 以跳过；`steal_retry()` 与 `steal_batch()` 会等待锁。 |
| `WorkStealingPool<T: Send>` | `new(worker_count)`、`deque(worker_id) -> &WorkDeque<T>`、`stealers_for(worker_id) -> &List<Stealer<T>>`、`try_steal(worker_id, start_index: &mut Int) -> Maybe<T>`、`total_tasks() -> Int` | 按工作线程划分的双端队列集合，支持在成功时推进 `start_index` 的轮询式同伴窃取。 |
| `BoundedQueue<T: Send>` | `new(capacity)`、`try_push(value) -> Result<(), T>`、`try_pop() -> Maybe<T>`、`len()`、`is_empty()`、`is_full()`、`capacity()` | 有界 MPMC FIFO（容量向上取整至 2 的幂，最小为 2）。队列已满时返回 `Result.Err(value)` 而不会丢弃元素。 |

## 类型化并发 — `core.concurrency` {#typed-concurrency-core-concurrency}

关于 `core.async` 与 `core.sync` 之外的更高层级类型化并发模型，请参阅 **[`core.concurrency`](/zh/docs/stdlib/concurrency)**：

- `core.concurrency.process` — Hoare-CSP 与 π-演算进程代数，并发进程通过类型化通道进行组合。
- `core.concurrency.session` — Honda-Vasconcelos-Kubo 会话类型通道协议（`Send`、`Recv`、`End`），在编译期检查以防止协议不匹配与死锁。

关于操作系统子进程执行（`Command`、`Child`、`ExitStatus`、`Stdio`），请参阅 **[`core.io`](/zh/docs/stdlib/io)**（`core.io.process`）。
关于终端与 TTY 控制，请参阅 **[`core.term`](/zh/docs/stdlib/term)**。

## 另请参阅 {#see-also}

- **[架构 → 执行环境](/zh/docs/architecture/execution-environment)**
  — 完整的 θ+ 布局与生命周期。
- **[架构 → 运行时层级](/zh/docs/architecture/runtime-tiers)**
  — 执行模式、CBGR 安全层级以及六种运行时配置文件。
- **[标准库 → 异步](/zh/docs/stdlib/async)** — `Future`、`Task`、`nursery`、`spawn_with`、通道与流。
- **[标准库 → 并发](/zh/docs/stdlib/concurrency)** — π-演算进程代数与会话类型协议。
- **[标准库 → io](/zh/docs/stdlib/io)** — 文件、流与子进程（`core.io.process`）。
- **[标准库 → 同步](/zh/docs/stdlib/sync)** — 互斥锁、读写锁、原子操作、屏障。
- **[标准库 → term](/zh/docs/stdlib/term)** — 终端样式、布局与 TTY 原语。
- **[语言特性 → 异步与并发](/zh/docs/language/async-concurrency)**
  — 面向用户的语言级构造。
- **[语言特性 → 错误处理](/zh/docs/language/error-handling)** —
  `throws`、`try`、`recover`、`defer`、`errdefer`。
