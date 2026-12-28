---
sidebar_position: 15
title: 执行环境（θ+）
description: 内存、能力、错误恢复与并发如何在单一运行时结构中统一——对照实现记录 Verum 运行时的内部机制。
locale: "zh"
canonicalId: "architecture/execution-environment"
canonicalSha256: "11a398be6479468f"
slug: "/zh/docs/architecture/execution-environment"
---

# 统一执行环境（θ+） {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv` 保存了显式创建的执行环境的内存设置、能力绑定、恢复状态以及任务标识。`ExecutionEnv.new()` 创建一个独立的根环境。`core.runtime.run` 向同步回调提供一个新的根环境，类型为 `&mut ExecutionEnv`。请将该借用保持在回调内部。`fork()` 创建一个具有自身标识且关联父级 ID 的子环境。

## 快速上手 {#quick-start}

显式提供一个上下文值并跨调用边界读取它，以实际查看 Verum 的执行环境依赖模型：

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

## 环境字段 {#environment-fields}

| 部分 | 内容 |
| --- | --- |
| 头部 | 环境 ID、创建时间、父级 ID、标志位 |
| `MemoryContext` | CBGR 层级、分配器、代际追踪器、跨任务发送边界状态 |
| `CapabilityContext` | 上下文槽位与动态绑定 |
| `RecoveryContext` | 监督器、熔断器、重试策略、延迟处理器 |
| `ConcurrencyContext` | 调度器、I/O 驱动、隔离级别、并行度与任务标识 |

## 支柱 1 —— `MemoryContext` {#pillar-1-memorycontext}

```verum
public type MemoryContext is {
    cbgr_tier: ExecutionTier,
    allocator: Maybe<&dyn Alloc>,
    gen_tracker: GenTracker,
    send_boundary: Bool,
    send_boundary_count: Int,
};
```

独立的根环境没有附带的分配器。已配置的环境会向其所属的运行时配置文件借用分配器。

### 运行时安全层级（CBGR） {#runtime-safety-tiers-cbgr}

`core/runtime/env.vr` 中的 `detect_optimal_tier()` 为当前构建选择环境设置：在 `@cfg(debug_assertions)` 下返回 `Tier0_Full`，在 `@cfg(runtime = "embedded")` 下返回 `Tier3_Unchecked`，其余情况返回 `Tier1_Epoch`。

编译器实际为每个引用分配的层级是 `crates/verum_cbgr` 中的三变体 `CbgrTier`；关于两者为何不一一对应，请参阅[运行时层级](/zh/docs/architecture/runtime-tiers)。下表中的四个变体属于该字段自身的枚举：

| 变体 | 每次解引用的设计预算 | 保证 |
|---|---|---|
| `Tier0_Full` | < 15 ns 目标 | 完整 CBGR（基于能力与代际的引用）：代际 + 纪元 + 边界 |
| `Tier1_Epoch` | ~8 ns 预算 | 仅代际 + 纪元 |
| `Tier2_Gen` | ~3 ns 预算 | 仅代际 |
| `Tier3_Unchecked` | 0 ns | 无运行时检查（需要 `unsafe`） |

针对单个引用，编译器会选择它能证明可靠的最低 `CbgrTier`。有关驱动该选择的逃逸分析，请参阅 [CBGR 内部机制](/zh/docs/architecture/cbgr-internals)。

### Fork 语义（子任务） {#fork-semantics-child-tasks}

```verum
@inline
public fn fork(&self) -> MemoryContext {
    Self {
        cbgr_tier:           self.cbgr_tier,
        allocator:           self.allocator,
        gen_tracker:         GenTracker.new(),   // 全新代际
        send_boundary:       true,                // 标记跨任务边界
        send_boundary_count: 0,
    }
}
```

子环境会继承分配器，并从全新的代际追踪器开始。`fork` 会设置其 `send_boundary` 标志。

每次 `Shared<T>` 分配都携带各自的强引用计数和弱引用计数。新所有者的初始强引用计数为 1。克隆该所有者会使其计数增至 2。当被克隆的所有者离开其作用域块时，计数恢复为 1。

## 支柱 2 —— `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### 提供与获取值 {#providing-and-retrieving-a-value}

从现有值创建一个 `CapabilityLoan<T>`，并将该持有者的引用传递给 `provide`。绑定会保持对该持有者的借用。持有者及其内部值都必须至少存活到最后一次使用该环境之后。`get<T>()` 返回 `Maybe<&T>`，并将请求的类型与持有者注册的类型进行核对。即使字段完全相同，不同的记录类型也是不同的类型。这种带检查的查找在原生编译路径上止步于运行时类型测试。解释器在源码编译与已保存字节码中均支持该查找。

### 编号槽位 {#numbered-slots}

`set_slot` 在显式索引处安装一个带类型的持有者。`get_slot<T>` 会检查槽位边界以及所记录的类型。编号条目与动态条目使用各自独立的映射表。查找可以在不访问值的情况下返回 `Maybe.None`。

### 派生绑定 {#forking-bindings}

`fork()` 会复制两张绑定表。父环境与子环境可以读取同一个已提供的值。替换子环境中的绑定不会影响父环境中的表。只要任一表仍引用原始持有者，该持有者就必须保持存活。

## 支柱 3 —— `RecoveryContext` {#pillar-3-recoverycontext}

与监督树集成的容错机制。其关键细节在于常见情形采用**内联**存储，而非堆分配：热路径不产生任何内存分配开销。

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

### `EnvInlineCircuitBreaker` —— 64 字节 {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type EnvInlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // 最多 24 个 UTF-8 字节的内联名称
    state: UInt8,                          // 0=Closed, 1=Open, 2=HalfOpen
    failure_count:       UInt16,
    success_count:       UInt16,           // 用于半开状态试探
    failure_threshold:   UInt16,
    required_successes:  UInt16,
    timeout_ms:          UInt32,
    last_transition_ms:  UInt32,
    _padding:            [Byte; 18],
};
```

每个环境拥有八个紧凑型 `EnvInlineCircuitBreaker` 槽位以及一张溢出表（`EnvCircuitBreakers.overflow: Maybe<Map<Text, CircuitBreaker>>`）。紧凑槽位可容纳最多 24 个 UTF-8 字节的服务名、16 位失败（`<= 65535`）与试探（`<= 65535`）计数，以及 32 位毫秒级冷却时间（`<= 4294967295`）。更宽泛的策略、更长的名称和超出八个的额外条目会溢出到溢出映射；使用超出紧凑上限的参数重新注册内联服务时，会移除其内联槽位并迁移至 `overflow`。服务通过 `register_circuit_breaker` 注册，通过 `get_circuit_breaker` 查询（未注册的名称返回 `Maybe.None`）。

### `EnvInlineRetryPolicy` / `InlineRetryPolicy` —— 32 字节 {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type EnvInlineRetryPolicy is {
    type_id_hash:       UInt64,   // 用于按错误类型查找
    max_attempts:       UInt16,
    current_attempt:    UInt16,
    backoff_strategy:   UInt8,    // 0=Fixed, 1=Linear, 2=Exponential
    backoff_base_ms:    UInt16,
    backoff_max_ms:     UInt16,
    jitter_factor:      UInt8,    // 0-255 = 0%-100%
    _padding:           [Byte; 12],
};
```

四个槽位用于存放内联重试策略（`core/runtime/env.vr` 中 `RecoveryContext` 使用 `EnvInlineRetryPolicy`，采用上述带有 `backoff_strategy`、`jitter_factor` 和 `_padding: [Byte; 12]` 的布局；`core/runtime/recovery.vr` 另外定义了 32 字节的 `InlineRetryPolicy`，带有 `backoff_type`、`jitter_type`、`jitter_value` 与 `_padding: [Byte; 11]`）。可选的 `retry_policies_overflow` 映射归属于该环境。

### 继承规则 {#inheritance-rules}

子环境会继承监督器和重试设置。它从空的熔断器表和空的延迟栈开始。父环境则保留其自身的表。

### 延迟处理器 {#deferred-handlers}

`push_defer` 在当前环境上注册一个 `fn()`。`run_defers()` 按注册的逆序移除处理器，并逐个调用一次。这个显式栈可以独立于语言层面的词法 `defer` 使用。

## 支柱 4 —— `ConcurrencyContext` {#pillar-4-concurrencycontext}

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

新创建的环境拥有自己的任务 ID。`fork` 会记录父级标识，继承已配置的服务，并从自己的任务局部存储开始。独立的根环境将执行器和 I/O 驱动留空。

## 隔离模型 {#isolation-models}

`Shared`、`SendOnly` 和 `Full` 是环境设置。在 `SupervisorSpawnConfig` 中设置隔离或优先级覆盖用于描述一个受作用域限制的子任务。对于其调度器无法应用的设置，分离式提交 API 会将 future 返回给调用方。

## 运行时配置文件 {#runtime-profiles}

标准库在 `core/runtime/` 和 `core/sys/` 中围绕带有 `@cfg(runtime = "...")` 标记的**六种运行时配置文件**进行组织。该分类对应**[运行时层级与配置文件](/zh/docs/architecture/runtime-tiers#axis-3-runtime-profiles)**：

:::caution{title="运行时配置文件选择"}
这六种配置文件定义了标准库的预期分类，各模块也相应带有 `@cfg(runtime = "...")` 属性。不存在用于选择配置文件的 CLI 标志或 `[build] runtime` 清单配置项，对不受支持特性的构建期拒绝（例如在 `no_heap` 下拒绝链接 `Heap<T>`）也未实现。标准库预编译器通过 `verum_compiler::module_utils` 中的 `DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` 排除 `embedded` 和 `none` 配置文件，而其余四种保持编译。
:::

| 配置文件 | 执行器 | 堆 | 线程 | I/O 驱动 | 使用场景 |
|---|---|---|---|---|---|
| `full` | 工作窃取 | 系统分配器 | 操作系统线程 | `io_uring` / `kqueue` / IOCP | 服务器、CLI 工具、桌面应用 |
| `single_thread` | 协作式 | 系统分配器 | 仅当前线程 | 单线程反应器 | WASM、浏览器、单核嵌入式 |
| `no_async` | — | 系统分配器 | 操作系统线程 | 阻塞式 POSIX / Windows | 批处理工具、无 future 的 CLI |
| `no_heap` | 协作式 | 仅栈内存 | 仅当前线程 | 仅轮询 | 实时系统、安全关键系统 |
| `embedded` | — | 仅栈内存 | 仅当前线程 | 仅 MMIO / 寄存器 | 微控制器、独立裸机环境 |
| `no_runtime` (`@cfg(runtime = "none")`) | — | 仅栈内存 | 仅当前线程 | 无 | 完全无运行时 —— `core/sys/no_runtime.vr` |

在 `core/runtime/config.vr` 中，`FullRuntime`、`SingleThreadRuntime` 与 `SyncRuntime` 通过 `PlatformIOEngine` 实现 `RuntimeIoDriver`（在 `submit` 期间执行有界阻塞传输，并将拥有所有权、单次交付的完成结果入队），而 `@cfg(any(runtime = "no_heap", runtime = "embedded"))` 将 `no_heap` 与 `embedded` 均映射到 `EmbeddedRuntime`（`StackAllocator<4096>`、`NoopExecutor`、`NoopDriver`）。

## 作用域与任务生命周期 {#scope-and-task-lifecycle}

`core.runtime.is_initialized()` 通过检测 `ctx_has(RUNTIME_SCOPE_SLOT)`（槽位 `12_u8`）报告调用线程是否处于活跃的运行时作用域中。`run`、`run_operation`（基于 `RuntimeOperation`）以及 `with_runtime<R, F>` 会进入仿射类型 `RuntimeFrame`，压入一个线程局部上下文帧并将其令牌写入 `RUNTIME_SCOPE_SLOT`，返回 `Result<(), RuntimeScopeError>`（`Initialization(RuntimeInitError) | Context(SysContextError)`）。`with_runtime` 还会将已初始化的配置文件封装在仿射类型 `RuntimeOwner<R>` 中，在回调与环境退出后由其 `Drop` 调用 `profile.shutdown()`。嵌套作用域压入独立帧并接收各自独立的环境；在返回或栈展开时，解释器会恢复先前的线程局部上下文槽位。原生路径的栈展开可能在到达回调前失败。

环境以 `&mut ExecutionEnv` 的形式直接传入受作用域限制的回调，而不通过全局查找或独立的进入/退出函数暴露。`ExecutionEnv` 提供 `id()`、`parent_id()`、`age_nanos()`、`memory()` / `memory_mut()`、`capabilities()` / `capabilities_mut()`、`error_recovery()` / `error_recovery_mut()`、`concurrency()` / `concurrency_mut()` 以及 `cleanup()`（也会由 `Drop` 自动调用）。

`SupervisorSpawnConfig.apply_to_env(parent.fork())` 会将带类型的绑定以及受支持的环境设置应用到受作用域限制的子环境。返回的环境会保留其提供者借用，并保持在其作用域内。分离式提交使用当前活跃的 `AsyncRuntime` 和带类型的 `JoinHandle`。被拒绝的提交会通过 `ConfiguredSpawnError` 返回其原始 future。请参阅[标准库运行时参考](/zh/docs/stdlib/runtime#execution-environment-runtime-env)。

语言级别的依赖注入与异步轮询拥有各自独立的 API。应用程序可以独立于 `provide` 和 `using` 使用显式能力绑定。

## 字节码与操作系统边界 {#zero-ffi-execution-path}

运行时通过定义在 `crates/verum_vbc/src/instruction.rs` 中的 **VBC（Verum 字节码）内联函数和系统操作码**对操作系统操作进行建模。下表描述了字节码边界；它们本身并不决定解释器处理器或原生降级实现如何触及操作系统。

### 直接系统操作码（`0xE0–0xEA`） {#direct-system-opcodes-0xe0-0xea}

| 操作码 | 名称 | 作用 |
|---:|---|---|
| `0xE0` | `SyscallLinux` | 原始 Linux 系统调用：`dst = syscall(num, a1..a6)` |
| `0xE1` | `Mmap` | 映射内存区域（`sys.mmap`） |
| `0xE2` | `Munmap` | 解除内存区域映射（`sys.munmap`） |
| `0xE3` | `AtomicLoad` | 原子加载（`sys.atomic_load`） |
| `0xE4` | `AtomicStore` | 原子存储（`sys.atomic_store`） |
| `0xE5` | `AtomicCas` | 原子比较并交换（`sys.atomic_cas`） |
| `0xE6` | `AtomicFence` | 内存屏障（`sys.atomic_fence`） |
| `0xE7` | `IoSubmit` | 向当前活跃的 I/O 引擎提交 I/O 操作（`io_uring`、`kqueue`、IOCP） |
| `0xE8` | `IoPoll` | 轮询当前活跃 I/O 引擎的完成事件 |
| `0xE9` | `TlsGet` | 读取线程局部存储槽位 |
| `0xEA` | `TlsSet` | 写入线程局部存储槽位 |

### 扩展系统族网关（`0xF0–0xF3`） {#extended-system-family-gateways-0xf0-0xf3}

扩展系统族采用封包编码 `[opcode][sub_op:u8][len:varint][operands...]`：

| 操作码 | 网关 | 子操作码枚举 | 涵盖的操作 |
|---:|---|---|---|
| `0xF0` | `TimeExtended` | `TimeSubOpcode` | 单调/实时/CPU 时钟（`clock_gettime`）、`nanosleep`、毫秒级休眠、x86_64 `rdtscp` |
| `0xF1` | `SysExtended` | `SysSubOpcode` | `getpid` / `gettid`、`mmap` / `munmap` / `madvise`、`getentropy`、环境变量/argv、上下文槽位操作、I/O 就绪等待、层级内省、回溯栈 |
| `0xF2` | `MachExtended` | `MachSubOpcode` | Apple/Mach 操作：`vm_allocate` / `vm_deallocate` / `vm_protect`、Mach 信号量、`mach_wait_until` |
| `0xF3` | `SyncExtended` | `SyncSubOpcode` | 跨平台 `futex` / `__ulock_wait`、自旋锁、线程停放/唤醒、等待组、原子读改写（RMW）、线程/编译器屏障、TLS 槽位操作 |

cog 的字节码及其声明的能力可以离线验证。但这种验证并不能证明解释器或生成的可执行文件的依赖项符合要求。宿主解释器处理器可以使用基线操作系统库；生成的 AOT 代码则必须满足严格的目标无 libc 边界，且任何层级都不得使用项目自行编写的 C/C++ 中间层来实现 Verum 操作。两个层级必须实现相同的已声明操作语义。请参阅[独立的宿主与 AOT 产物检查](/zh/docs/architecture/no-libc-architecture)。

## 另请参阅 {#see-also}

- **[运行时层级](/zh/docs/architecture/runtime-tiers)** —— 解释器与 AOT 的选择，以及 θ+ 如何与两者交互。
- **[异步与并发](/zh/docs/language/async-concurrency)** —— 语言层面的调度与任务汇合（joining）。
- **[CBGR 内部机制](/zh/docs/architecture/cbgr-internals)** —— `MemoryContext` 语义。
- **[上下文系统](/zh/docs/language/context-system)** —— `CapabilityContext` 语义。
- **[错误处理](/zh/docs/language/error-handling)** —— `RecoveryContext` 语义与监督树。
- **[stdlib → runtime](/zh/docs/stdlib/runtime)** —— 面向用户的 API（`run`、`with_runtime`、`ExecutionEnv`、`Supervisor`、`Runtime`）。
