---
sidebar_position: 9
title: "执行环境 (θ+)"
description: "内存、能力、错误恢复与并发如何在同一运行时结构中统一起来——基于具体实现的 Verum 运行时内部机制文档。"
locale: "zh"
canonicalId: "architecture/execution-environment"
canonicalSha256: "ea6c06aade91374f"
slug: "/zh/docs/architecture/execution-environment"
---

# 统一执行环境 (θ+) {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv` 保存显式创建的执行环境的内存设置、能力绑定、恢复状态以及任务标识。`ExecutionEnv.new()` 创建一个独立的根环境。`core.runtime.run` 会将一个全新的根环境作为 `&mut ExecutionEnv` 提供给同步回调函数。请勿让该借用逃逸出回调函数之外。`fork()` 创建一个子环境，子环境拥有自己的标识并保留指向父 ID 的链接。

## 环境字段 {#environment-fields}

| 区域 | 内容 |
| --- | --- |
| Header | 环境 ID、创建时间、父 ID、标志位 |
| `MemoryContext` | CBGR（基于能力与代际的引用）层级、分配器、代际跟踪器、发送边界状态 |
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

独立的根环境没有附带的分配器。已配置的环境则向其所属的运行时配置（profile）借用分配器。

### 运行时安全层级（CBGR） {#runtime-safety-tiers-cbgr}

`detect_optimal_tier()` 为当前构建选择环境设置。

编译器按引用实际分配的层级是 `crates/verum_cbgr` 中的三变体 `CbgrTier`；关于两者为何不一一对应，请参见[运行时层级](/zh/docs/architecture/runtime-tiers)。下表中的四个变体是该字段自身的枚举：

| 变体 | 每次解引用开销 | 安全保证 |
|---|---|---|
| `Tier0_Full` | ≤ 15 ns 目标（代际 + 纪元实测 1.2–1.7 ns） | 完整 CBGR：代际 + 纪元 + 边界检查 |
| `Tier1_Epoch` | 1.2–1.7 ns | 仅代际 + 纪元检查 |
| `Tier2_Gen` | < Tier1_Epoch | 仅代际检查 |
| `Tier3_Unchecked` | 0 ns | 无运行时检查（需要 `unsafe`） |

编译器会为每个引用选择其能证明正确的最低层级。驱动该选择的逃逸分析详见 [CBGR 内部机制](/zh/docs/architecture/cbgr-internals)。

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

子环境继承分配器，并以自己的代际跟踪器启动。`fork` 会设置其 `send_boundary` 标志。

每次 `Shared<T>` 分配都自带强引用计数与弱引用计数。新所有者的强引用计数初始为 1。克隆该所有者会将计数升至 2；当克隆出的所有者离开其作用域块时，计数回落为 1。

## 支柱 2 —— `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### 提供与获取值 {#providing-and-retrieving-a-value}

从现有值创建 `CapabilityLoan<T>`，并将该持有者的引用传给 `provide`。绑定会保持对该持有者的借用。在环境的最后一次使用之前，持有者及其内部值都必须保持存活。`get<T>()` 返回 `Maybe<&T>`，并将所请求的类型与持有者注册的类型进行核对。即便两个记录拥有完全相同的字段，只要类型不同就仍是不同的类型。目前该受检查找的原生编译止步于运行时类型测试；解释器则在源码编译与已保存字节码中均予以支持。

### 编号槽位 {#numbered-slots}

`set_slot` 在显式索引位置安装一个带类型的持有者。`get_slot<T>` 会检查槽位边界与所记录的类型。编号条目与动态条目使用各自独立的映射表。查找操作可以在不访问底层值的情况下返回 `Maybe.None`。

### Fork 绑定表 {#forking-bindings}

`fork()` 会复制两张绑定表。父环境与子环境可以读取同一个已提供的值。替换子环境中的绑定不会影响父表。只要任一绑定表仍引用原始持有者，该持有者就必须保持存活。

## 支柱 3 —— `RecoveryContext` {#pillar-3-recoverycontext}

与监督树集成的容错机制。核心细节在于：常见情形均采用**内联**存储而非堆分配，因此热路径不会产生任何堆分配开销。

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

### `InlineCircuitBreaker` —— 64 字节 {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type InlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // 最多 24 字节内联名称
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

每个环境拥有八个紧凑熔断器槽位以及一张溢出表。每个紧凑槽位可容纳最长 24 个 UTF-8 字节的名称、16 位失败与试探计数，以及 32 位毫秒级冷却时间。更宽泛的策略、更长的名称以及额外条目则会进入溢出表。查找未注册的名称将返回 `Maybe.None`。

### `InlineRetryPolicy` —— 32 字节 {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type InlineRetryPolicy is {
    type_id_hash:       UInt64,   // 用于按错误类型查找
    max_attempts:       UInt16,
    current_attempt:    UInt16,
    backoff_strategy:   UInt8,    // 0=Fixed, 1=Linear, 2=Exponential
    backoff_base_ms:    UInt16,
    backoff_max_ms:     UInt16,
    jitter_factor:      UInt8,    // 0-255 对应 0%-100%
    _padding:           [Byte; 12],
};
```

四个槽位用于存放内联重试策略，可选的溢出映射表归属于该环境。

### 继承规则 {#inheritance-rules}

子环境继承监督器与重试设置，同时以空的熔断器表和延迟栈启动。父环境保留其自身的表。

### 延迟处理器 {#deferred-handlers}

`push_defer` 在当前环境上注册一个 `fn()`。`run_defers()` 按注册的逆序移除各个处理器并各执行一次。该显式栈可以独立于语言层面的词法 `defer` 单独使用。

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

新创建的环境拥有自身的任务 ID。`fork` 会记录父标识、继承已配置的服务，并以独立的任务局部存储启动。独立的根环境则使执行器与 I/O 驱动保持为空。

## 隔离模型 {#isolation-models}

`Shared`、`SendOnly` 与 `Full` 均属于环境设置。在 `SupervisorSpawnConfig` 中设置隔离级别或优先级覆盖即描述了一个受限作用域的子任务。对于调度器无法应用的设置，当前的分离提交（detached submission）API 会将 Future 原样返回给调用方。

## 运行时配置文件 {#runtime-profiles}

`core/runtime/mod.vr` 暴露了**五种运行时配置文件**，通过 `@cfg(runtime = "…")` 选择。每种配置文件会换入不同的执行器实现，但底层均建立在 θ+ 之上。

| 配置文件 | 适用场景 | 约束条件 |
|---|---|---|
| `full` | 服务器、多核应用程序 | 工作窃取执行器、线程、堆 |
| `single_thread` | WASM、浏览器、单线程部署 | 单线程执行器、堆 |
| `no_async` | 批处理工具、命令行程序 | 仅阻塞 I/O，无 Future |
| `no_heap` | 实时系统、安全关键系统 | 仅栈分配，无堆 |
| `embedded` | 微控制器、独立裸机环境 | 最小原语集，除 core 外无标准库 |

若程序的需求超出所选配置文件的能力，将会触发**编译期错误**而非运行时失败。如果传递依赖中使用了 `Heap<T>`，`verum build` 会拒绝在 `runtime = "no_heap"` 下完成链接。

## 作用域与任务生命周期 {#scope-and-task-lifecycle}

`core.runtime.is_initialized()` 报告调用线程当前是否已进入显式环境作用域。`run` 与 `run_operation` 会持有栈帧令牌直至同步回调完成。嵌套作用域各自进入独立的栈帧。在正常返回或栈展开时，解释器会恢复先前的线程局部上下文槽位。原生栈展开目前仍可能在抵达回调前失败。

`SupervisorSpawnConfig.apply_to_env(parent.fork())` 将带类型的绑定与受支持的环境设置应用到作用域子环境。返回的环境保留其提供者借用并仍处于对应的作用域内。分离提交使用活跃的 `AsyncRuntime` 与带类型的 `JoinHandle`；被拒绝的提交会通过 `ConfiguredSpawnError` 返回其原始 Future。详见[标准库运行时参考](/zh/docs/stdlib/runtime#execution-environment-runtime-env)。

语言级别的依赖注入与异步轮询拥有各自的 API。应用程序可以独立于 `provide` 和 `using` 使用显式能力绑定。

## 字节码与操作系统边界 {#zero-ffi-execution-path}

运行时通过 **VBC（Verum 字节码）原语 / 操作码**来建模操作系统操作。下表描述字节码边界本身，并不说明解释器处理器或原生降级（lowering）如何具体抵达操作系统：

| 子系统 | 原语 | VBC 操作码 |
|---|---|---:|
| 内存 | `sys.mmap`、`sys.munmap` | `0xF1` |
| 同步 | `sys.futex`、`sys.atomic_*` | `0xF2` |
| I/O | `sys.io_uring_enter`、`sys.kqueue`、IOCP | `0xF4` |
| 时间 | `sys.clock_gettime` | `0xF5` |

cog 的字节码及其声明的能力可以离线校验，但该校验并不证明解释器或生成的可执行程序的外部依赖情况。宿主机解释器处理器可以使用 libc；而生成的 AOT 代码必须满足严格的目标边界。两者必须实现相同的已声明操作语义。参见[宿主机与 AOT 产物的独立检查](/zh/docs/architecture/no-libc-architecture)。

## 另请参阅 {#see-also}

- **[运行时层级](/zh/docs/architecture/runtime-tiers)** —— 解释器 / AOT 的选择及 θ+ 与两者的交互方式。
- **[异步与并发](/zh/docs/language/async-concurrency)** —— 语言层面的调度与汇合。
- **[CBGR 内部机制](/zh/docs/architecture/cbgr-internals)** —— `MemoryContext` 的语义。
- **[上下文系统](/zh/docs/language/context-system)** —— `CapabilityContext` 的语义。
- **[错误处理](/zh/docs/language/error-handling)** —— `RecoveryContext` 的语义与监督树。
- **[stdlib → runtime](/zh/docs/stdlib/runtime)** —— 面向用户的 API（`Runtime`、`Supervisor`、`block_on`）。
