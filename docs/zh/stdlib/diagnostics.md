---
sidebar_position: 3
title: core.diagnostics
description: 只读运行时内省总览模块 —— PanicReport、CBGR（基于能力与代际的引用）分配视图、能力审计环形缓冲区、调用栈帧与异步任务快照。
status: partial
status_detail: "core-tests/diagnostics 针对 PanicReport、Location 组合与 panic 上下文格式化具备 partial 解释器覆盖；异步 TaskInfo 与 MemHeaderView 运行时构造器仍在持续跟进中。"
locale: "zh"
canonicalId: "stdlib/diagnostics"
canonicalSha256: "4d9a0e270849fc1a"
slug: "/zh/docs/stdlib/diagnostics"
---

# `core.diagnostics` {#core-diagnostics}

`core.diagnostics` 是 Verum 面向用户的可观测性总览模块（Ring 4，`language-services`，定义于 `core/diagnostics.vr`）。它将来自三个较底层的只读内省接口组合为单一稳定的导入目标，并提供用于组装多层 panic 转储信息的 `PanicReport`：

| 源模块 | Ring 层级 | `core.diagnostics` 重新导出的接口 |
| --- | --- | --- |
| `core.base.panic` | 0 (`primitive`) | `PanicInfo`, `Location` |
| `core.mem.diagnostics` | 1 (`platform`) | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count`, `CallFrame`, `current_call_stack` |
| `core.mem.cap_audit` / `core.mem.cap_audit_ring` | 1 (`platform`) | `CapEvent`, `CapEventKind`, `CAP_AUDIT_RING_CAPACITY`, `record_*` 辅助函数、环形缓冲区提交/查询/开关函数 |
| `core.async.diagnostics` | 3 (`runtime`) | `TaskInfo`, `TaskLifecycleState` |

请通过 `core.diagnostics` 挂载导入，而非直接深入各层局部模块，这样应用程序和 panic 钩子代码就不会受内部布局变更的影响。

## 设计保证 {#design-guarantees}

- **只读快照。** 每个诊断类型都是按值传递的元数据快照。没有任何类型会暴露可变运行时状态、原始任务 continuation、future 或可能绕过 CBGR（基于能力与代际的引用）或异步取消机制的 `&unsafe T` 负载指针。
- **跨线程安全。** 快照值不包含指向已发生 panic 的栈或活跃执行器栈帧的借用引用，因此报告可以安全地跨线程边界传递并序列化到日志中。
- **按需启用的运行时开销。** 未被引用的重新导出不产生任何开销；能力审计环形缓冲区默认在原子开关（`enable_cap_audit` / `disable_cap_audit`）后处于关闭状态，以确保 CBGR 热路径维持在 15 ns 以内的验证预算。

## 选择诊断原语 {#choosing-a-diagnostic-primitive}

| 需求 | 原语 | 说明 |
| --- | --- | --- |
| 组装结合线程、任务与 CBGR 上下文的 panic 现场转储 | `PanicReport`（`PanicReport.from_info`、`format_panic_context`） | 紧凑的单行 `Display` 适用于 OOM 路径；多节转储适用于崩溃日志 |
| 检查 CBGR 分配头或活跃分配计数 | `MemHeaderView`、`header_view_of`、`live_allocations`、`live_allocation_count` | 只读按值快照，不暴露 `&unsafe` 负载指针 |
| 按需审计 CBGR 能力检查 | `CapEvent`、`CapEventKind`、`enable_cap_audit` / `disable_cap_audit` | 默认在原子开关后处于关闭状态，以确保 15 ns 以内的热路径不受影响 |
| 捕获最内层优先的调用栈帧 | `CallFrame`、`current_call_stack(skip)` | 传入 `1` 以跳过 panic 钩子栈帧，或传入 `0` 从捕获点开始 |
| 快照异步执行器任务元数据 | `TaskInfo`、`TaskLifecycleState` | 跨线程安全的元数据快照，不借用活跃的 continuation |
| 持续的生产环境计数器、直方图或分布式 span | [`core.metrics`](/zh/docs/stdlib/metrics) / [`core.tracing`](/zh/docs/stdlib/tracing) | 应使用运维遥测模块，而非崩溃时的诊断快照 |

## 快速开始 {#quick-start}

从 `PanicInfo` 构造 `PanicReport`，按需叠加可用的线程、任务、CBGR 或调用栈上下文，然后将其格式化为紧凑的单行日志条目（`Display`）或多节详细转储（`format_panic_context`）：

```verum
mount core.diagnostics.{PanicReport, PanicInfo, Location};

fn main() {
    let info = PanicInfo {
        message: "index out of bounds".clone(),
        location: Maybe.Some(Location.new("src/buffer.vr".clone(), 42, 13)),
    };

    let report = PanicReport.from_info(info)
        .with_thread_name("worker-3".clone());

    // 通过 Display 输出单行摘要：
    // [FATAL] panic[msg=index out of bounds,thread=worker-3]
    print(f"[FATAL] {report}");

    // 多节缩进转储：
    print(report.format_panic_context());
}
```

## `PanicReport` {#panicreport}

`PanicReport` 是该总览模块用于组装 panic 现场转储的记录类型。只有 `info` 是必填字段；其余每个字段都对应 panic 现场可能存在也可能不存在的上下文（同步代码、执行器任务或 CBGR 指针违规）。

```verum
public type PanicReport is {
    public info: PanicInfo,
    public task: Maybe<TaskInfo>,
    public header: Maybe<MemHeaderView>,
    public call_stack: List<CallFrame>,
    public thread_name: Text,
};
```

| 字段 | 含义 |
| --- | --- |
| `info` | 始终存在。包含 panic 消息及可选的源码 `Location`。 |
| `task` | 当 panic 发生在启用了任务诊断的执行器驱动任务中时，记录异步任务快照。 |
| `header` | 当指针操作（释放后使用、能力违规）触发 panic 且能够访问 `AllocationHeader` 时，记录 CBGR 分配快照。 |
| `call_stack` | 按从最内层到最外层顺序排列的调用栈帧（与 `current_call_stack` 一致）。当栈帧回溯不可用或被跳过时为空。 |
| `thread_name` | 设置后的操作系统线程标签。空 `Text` 视为未命名。 |

### 构造器、构建器与谓词 {#constructors-builders-and-predicates}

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

- `from_info(info)` 创建一个最小报告，其中 `task` 和 `header` 为 `Maybe.None`，`call_stack` 为空，`thread_name` 为空（所有 `has_*()` 均返回 `false`）。
- `with_thread_name("")` 会使 `has_thread_name()` 仍返回 `false`。
- `with_call_stack(current_call_stack(1))` 会跳过 panic 钩子本身的栈帧；传入 `0` 则从捕获调用处开始。

### 格式化协议 {#formatting-protocols}

- **`format_panic_context(&self) -> Text`** 渲染以 `PanicReport at panic site:` 开头的多节转储，按顺序包含以两个空格缩进的小节：`panic`、`at`（当 `info.location()` 为 `Some` 时）、`thread`、`task`（通过 `TaskInfo.format_panic_context`）、`header`（通过 `MemHeaderView.format_panic_context`）以及 `call stack`（`#0`、`#1`、…）。由于它会构造一个拥有所有权的 `Text`，OOM（内存不足）路径上的 panic 处理器应优先使用 `Display` 或各个独立的组件格式化器。
- **`Display`** 输出适合日志记录的单行格式：`panic[msg=<msg>,thread=<name>,task=<id>,alloc_gen=<gen>]`，省略任何缺失的可选字段。
- **`Debug`** 输出多行结构化转储，将各字段委托给对应存在组件的 `Debug` 实现。

## Panic 身份信息（`PanicInfo` 与 `Location`） {#panic-identity-panicinfo-and-location}

从 `core.base.panic` 重新导出：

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

| 类型 / 方法 | 签名 / 行为 |
| --- | --- |
| `Location.new` | `fn new(file: Text, line: Int, column: Int) -> Location` |
| `Location` (`Display`, `Debug`) | 格式化为 `file:line:column`。 |
| `PanicInfo.new` | `fn new(message: Text, location: Maybe<Location>) -> PanicInfo` |
| `PanicInfo.message` | `fn message(&self) -> &Text` |
| `PanicInfo.location` | `fn location(&self) -> Maybe<&Location>` |
| `PanicInfo` (`Debug`) | 格式化为 `PanicInfo { message: ..., at file:line:column }`（当 `location` 为 `Maybe.None` 时省略 `at`）。 |

## CBGR 分配内省（`MemHeaderView`） {#cbgr-allocation-introspection-memheaderview}

从 `core.mem.diagnostics` 重新导出，`MemHeaderView` 以 Acquire 内存序对 32 字节 CBGR `AllocationHeader` 捕获一致的快照，且不暴露任何指向用户数据的原始指针。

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

| 项目 | 签名 / 行为 |
| --- | --- |
| `MemHeaderView.from_header` | `fn from_header(header: &AllocationHeader) -> MemHeaderView` —— 通过 Acquire 快速路径加载 `generation`/`epoch`，并快照能力位、布局字段、标志位和引用计数。 |
| `MemHeaderView.from_user_ptr` | `unsafe fn from_user_ptr(ptr: &unsafe Byte) -> MemHeaderView` —— 从受 CBGR 管理的用户指针向后回退 `HEADER_SIZE`（32 字节）。 |
| `header_view_of` | `unsafe fn header_view_of(ptr: &unsafe Byte) -> Maybe<MemHeaderView>` —— 对空指针返回 `Maybe.None`；否则快照 `ptr` 背后的分配头。推荐作为 panic 钩子的入口函数。 |
| `generation(&self)` / `flags(&self)` | 返回 `UInt32` 的访问器。 |
| `can_read(&self)` / `can_write(&self)` / `can_mutate(&self)` / `can_revoke(&self)` | 能力位谓词（`CAP_READ`、`CAP_WRITE`、`CAP_MUTABLE`、`CAP_REVOKE`）。 |
| `total_bytes(&self)` | `HEADER_SIZE + self.size as Int`（分配头与负载总字节数）。 |
| `format_panic_context(&self)` | 用于 panic 转储的双空格缩进 CBGR 分配头块。 |
| `Display` / `Debug` | 单行格式 `alloc[gen=...,epoch=...,size=...,cap=0x...,refs=...]`（`Display`）与多行字段明细（`Debug`）。 |
| `live_allocations()` | `fn live_allocations() -> List<MemHeaderView>` —— 格式稳定的枚举边界函数。 |
| `live_allocation_count()` | `fn live_allocation_count() -> Int` —— 格式稳定的活跃分配计数边界函数。 |

## 调用栈（`CallFrame` 与 `current_call_stack`） {#call-stacks-callframe-and-currentcallstack}

从 `core.mem.diagnostics` 重新导出，`CallFrame` 表示按从最内层到最外层顺序排列的调用栈中的一个按值传递栈帧：

```verum
public type CallFrame is {
    public function: Text,
    public file: Text,
    public line: Int,
    public column: Int,
    public instruction_pointer: UInt64,
};
```

| 项目 | 签名 / 行为 |
| --- | --- |
| `CallFrame.from_ip` | `fn from_ip(ip: UInt64) -> CallFrame` —— 从原始返回地址或 VBC（Verum 字节码）指令偏移构造未符号化的栈帧（`0` 保留作为无栈帧哨兵值）。 |
| `CallFrame.new` | `fn new(function: Text, file: Text, line: Int, column: Int, instruction_pointer: UInt64) -> CallFrame` —— 构造已符号化的栈帧。 |
| `is_symbolicated(&self)` | 当 `function` 非空时返回 `true`。 |
| `Display` / `Debug` | 已符号化时 `Display` 格式化为 `function (file:line:column)`，否则为 `<unsymbolicated 0xIP>`。 |
| `current_call_stack(skip)` | `fn current_call_stack(skip: Int) -> List<CallFrame>` —— 按从最内层到最外层顺序捕获栈帧，跳过顶部 `skip` 个栈帧。 |

:::note{title="等待运行时产生方的边界函数"}
`live_allocations()`、`live_allocation_count()` 和 `current_call_stack(skip)` 是格式稳定的 API 边界，其产生方一侧的运行时钩子尚未接入。在全局分配索引边车表以及 Tier 0 VBC / Tier 1 DWARF 栈帧遍历器落地之前，`live_allocations()` 和 `current_call_stack(_)` 返回空 `List`，而 `live_allocation_count()` 返回 `0`。因此，空结果表示产生方尚未激活，而非实际存在零个分配或栈帧。
:::

## CBGR 能力审计环形缓冲区（`CapEvent` 与 `CapEventKind`） {#cbgr-capability-audit-ring-capevent-and-capeventkind}

`MemHeaderView` 对分配的当前状态进行快照，而能力审计环形缓冲区则记录有限长度的已提交 CBGR 状态转换历史，用于对释放后使用、重复撤销、能力收窄和引用计数缺陷进行取证调试。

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

实现 `Display`（蛇形命名：`revoke`、`attenuate`、`ref_incr`、`ref_decr`、`gen_bump`、`epoch_advance`）、`Debug`、`PartialEq` 和 `Eq`。

| 变体 | 记录的状态转换 |
| --- | --- |
| `Revoke` | 成功的 `try_revoke` CAS（代际递增；竞争失败不产生记录）。 |
| `Attenuate` | 通过 `attenuate_capabilities` 进行的单调能力收窄。 |
| `RefIncr` | 慢路径引用计数递增（`&checked` 借用不会修改 `ref_count`）。 |
| `RefDecr` | 引用计数递减。 |
| `GenBump` | 段重用时显式调用的 `increment_generation`。 |
| `EpochAdvance` | 代际回绕时的全局纪元推进（`ptr_id == 0`；纪元变化量存放在 `capabilities_before` / `capabilities_after` 字段中）。 |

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

| 方法 | 签名 / 行为 |
| --- | --- |
| `CapEvent.new` | `fn new(kind, ptr_id, generation_before, generation_after, capabilities_before, capabilities_after, timestamp_ns) -> CapEvent` —— 构造未提交的事件（`seq == 0`）。 |
| `sequence(&self)` | 返回由环形缓冲区分配的单调序列号（提交前为 `0`）。 |
| `is_committed(&self)` | 返回 `self.seq != 0`。 |
| `bumped_generation(&self)` | 对 `CapEventKind.Revoke` 和 `CapEventKind.GenBump` 返回 `true`。 |
| `modified_capabilities(&self)` | 对 `CapEventKind.Revoke` 和 `CapEventKind.Attenuate` 返回 `true`。 |
| `cleared_capabilities(&self)` | 返回 `self.capabilities_before & !self.capabilities_after`。 |
| `format_panic_context(&self)` | 用于 panic 转储的双空格缩进审计事件块。 |
| `Display` / `Debug` | 单行格式 `cap_event[seq=...,kind=...,ptr=0x...,gen=...->...,cap=0x...->0x...]`（`Display`）与多行转储（`Debug`）。 |

### 环形缓冲区控制、记录器与读取器 {#ring-buffer-controls-recorders-and-readers}

以稳定名称从 `core.mem.cap_audit_ring` 重新导出：

| 项目 | 签名 | 作用 |
| --- | --- | --- |
| `CAP_AUDIT_RING_CAPACITY` | `const CAP_AUDIT_RING_CAPACITY: Int = 256` | 全局审计环形缓冲区的固定 2 的幂槽位容量。 |
| `enable_cap_audit` | `fn enable_cap_audit()` | 以 Release 序将运行时记录标志置为启用（幂等）。 |
| `disable_cap_audit` | `fn disable_cap_audit()` | 禁用新事件的提交；已提交的事件仍可读取。 |
| `cap_audit_is_enabled` | `fn cap_audit_is_enabled() -> Bool` | Relaxed 序热路径检查，判断记录是否处于激活状态。 |
| `commit_cap_event` | `fn commit_cap_event(event: CapEvent) -> UInt64` | 禁用时返回 `0`；否则预留单调序列号，写入无锁槽位环形缓冲区，并返回分配的序列号。 |
| `recent_cap_events` | `fn recent_cap_events(n: Int) -> List<CapEvent>` | 按 `seq` 升序快照最多 `n` 个（上限为 `CAP_AUDIT_RING_CAPACITY`）最近已提交的事件，跳过当前正忙或已被覆盖的槽位。 |
| `cap_event_count` | `fn cap_event_count() -> UInt64` | 返回自进程启动以来预留的最高序列号。 |
| `record_revoke` | `fn record_revoke(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | 记录一次 `CapEventKind.Revoke` 转换。 |
| `record_attenuate` | `fn record_attenuate(ptr_id: UInt64, generation: UInt32, capabilities_before: UInt16, capabilities_after: UInt16, timestamp_ns: UInt64) -> UInt64` | 记录一次 `CapEventKind.Attenuate` 转换。 |
| `record_ref_incr` | `fn record_ref_incr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | 记录一次 `CapEventKind.RefIncr` 转换。 |
| `record_ref_decr` | `fn record_ref_decr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | 记录一次 `CapEventKind.RefDecr` 转换。 |
| `record_gen_bump` | `fn record_gen_bump(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | 记录一次 `CapEventKind.GenBump` 转换。 |
| `record_epoch_advance` | `fn record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16, timestamp_ns: UInt64) -> UInt64` | 记录一次全局 `CapEventKind.EpochAdvance` 转换。 |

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

## 异步任务内省（`TaskInfo` 与 `TaskLifecycleState`） {#async-task-introspection-taskinfo-and-tasklifecyclestate}

从 `core.async.diagnostics` 重新导出，这些类型提供了执行器任务状态的类型擦除投影，适用于异构任务表和 panic 报告。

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

实现 `Display`（小写：`pending`、`running`、`parked`、`completed`、`cancelled`、`failed`）、`Debug`、`PartialEq` 和 `Eq`。`Completed`、`Cancelled` 和 `Failed` 为终态。

### `TaskInfo` {#taskinfo}

`TaskInfo` 的全部五个字段均为私有；请通过 `TaskInfo.new` 构造值，并通过下方的公开 getter 方法读取字段：

```verum
public type TaskInfo is {
    id: TaskId,
    state: TaskLifecycleState,
    name: Text,
    poll_count: Int,
    last_error: Text,
};
```

| 方法 | 签名 / 行为 |
| --- | --- |
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` |
| `id(&self)` | 返回 `&TaskId`（调用 `.as_int()` 获取数值型任务标识符）。 |
| `state(&self)` | 返回 `&TaskLifecycleState` —— 任务的当前生命周期状态。 |
| `name(&self)` | 返回 `&Text` —— 任务的诊断名称（未命名时为空）。 |
| `poll_count(&self)` | 返回 `Int` —— 该任务截至目前已完成的轮询次数。 |
| `last_error(&self)` | 返回 `&Text` —— 最近记录的失败描述（无失败时为空）。 |
| `is_terminal(&self)` | 对 `Completed`、`Cancelled` 或 `Failed` 返回 `true`；对 `Pending`、`Running` 或 `Parked` 返回 `false`。 |
| `format_panic_context(&self)` | 双空格缩进的异步任务块（当 `last_error` 非空时包含该字段）。 |
| `Display` / `Debug` | 单行格式 `task[id=...,state=...,polls=...,name=...]`（`Display`）与多行结构化转储（`Debug`）。 |

## 一致性状态 {#conformance-status}

| 模块 | 状态 | 一致性套件 |
| --- | --- | --- |
| `core/diagnostics.vr` | **partial** | [core-tests/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/diagnostics) —— 覆盖解释器上的 `PanicReport.from_info`、`with_thread_name`、`has_*` 谓词、`format_panic_context`、`Display`/`Debug` 以及 `Location` 组合。`with_task`、`with_header`、实时 `with_call_stack` 集成路径、能力审计总览测试以及原生 AOT 对等性仍待完善。 |

状态标签定义请参阅[状态约定](/zh/docs/stdlib/status-convention)。

## 相关文档 {#related-documentation}

- [`core.mem`](/zh/docs/stdlib/mem) —— CBGR 分配器、`AllocationHeader` 与能力掩码。
- [`core.async`](/zh/docs/stdlib/async) —— 任务、执行器、nursery 与取消机制。
- [`core.tracing`](/zh/docs/stdlib/tracing) —— 兼容 OpenTelemetry 的分布式追踪。
- [`core.metrics`](/zh/docs/stdlib/metrics) —— 兼容 Prometheus 的计数器、仪表与直方图。
- [崩溃诊断](/zh/docs/tooling/diagnostics) —— 工具链级崩溃报告与 `verum diagnose`。
