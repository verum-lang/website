---
sidebar_position: 2
title: "Capability——一等可能性"
description: "Capability 原语：每一项架构权限都是一个一等值，在组合过程中守恒，并与上下文系统正交。"
slug: "/zh/docs/architecture-types/primitives/capability"
locale: "zh"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "1291fcbbf6bd40f0"
---

# Capability——一等可能性 {#capability-first-class-possibility}

**能力（capability）**是一等架构权限：它是类型为 `Capability` 的值，显式声明、在 cog 组合过程中保持守恒，并在编译期进行检查。能力回答的问题是*“这个 cog 可以做什么？”*——而不是*“运行时必须装配哪些提供者”*（那是[上下文系统](../../language/context-system.md)的职责），也不是*“函数体携带了哪些计算属性”*（那是[计算属性](../../language/functions.md#purity-and-computational-properties)的职责）。

这三条轴的正交性已记录于[三条正交轴](../orthogonality.md)。本页聚焦于 Capability 原语本身。

## 1. 能力类型 {#1-the-capability-type}

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);
```

九个变体覆盖了完整的架构权限表面。每个变体都携带足够的有效负载，使审计员能够区分同一大类下的两个能力——`Read(File("./config"))` 与 `Read(File("./users"))` 是截然不同的。

配套的变体类型描述了每项能力的*目标*：

```verum
public type ResourceTag is
    | Database(Text)
    | File(Text)
    | Memory(Text)
    | Config(Text)
    | Logger
    | Random
    | CustomResource(Text);

public type ExecTarget is
    | Ffi(Text, Text)        // (library_name, symbol)
    | Syscall(Int)
    | Program(Text)
    | CustomTarget(Text);

public type PrivilegeRealm is
    | Admin
    | Root
    | Audit
    | CustomRealm(Text);

public type TaskLifetime is
    | ScopedToParent
    | Detached
    | Deadlined(Int);        // 以毫秒计的截止时长

public type ExpirationPolicy is
    | AtUnixTime(Int)        // Unix 纪元秒数
    | AfterDuration(Int)     // 以毫秒计的持续时长
    | OnEvent(Text);

public type PersistenceMedium is
    | Disk(Text)
    | DatabaseMedium(Text)
    | DistributedLog(Text);

public type NetProtocol is
    | Tcp
    | Udp
    | Unix
    | Tls
    | Quic
    | Http
    | Http2
    | Http3
    | Grpc
    | WebSocket
    | Mqtt
    | Amqp;

public type NetDirection is
    | Inbound | Outbound | Bidirectional;
```

12 个 `NetProtocol` 变体覆盖了 ATS-V 在架构层跟踪的规范线缆协议集合。HTTP 家族将 `Http`（HTTP/1.x）与 `Http2`、`Http3` 区分开来，因为针对已部署配置的审计检查各不相同——`Http2` 携带了 Rapid-Reset CVE-2023-44487 攻击面，`Http3` 引入了 QUIC 传输层考量，而 `Http`（1.x）则有其自身的运维特征。`WebSocket`、`Mqtt` 与 `Amqp` 变体覆盖了方向语义通常为 `Bidirectional` 的双向消息队列类协议。

## 2. 两个槽位——`exposes` 与 `requires` {#2-the-two-slots-exposes-vs-requires}

cog 的 `Shape` 携带两项独立编写的约束：

- **`requires`** 限制组件所需的能力。编译器会将推断出的函数体使用情况与该约束进行比较。任何超出显式需求的已识别使用都会触发 `AP-001 CapabilityEscalation`。
- **`exposes`** 描述为组合而提供给其他组件的能力。它不会赋予函数体额外的权限，仅靠函数体使用推断也无法验证该对外暴露表面。

省略某个字段表示不对该表面施加约束。显式的空列表则约束其为空。诸如 `foundation` 或 `lifecycle` 等元数据并不蕴含 `requires: []`。能力声明也不会安装运行时上下文提供者；那是[上下文系统](../../language/context-system.md)中 `provide` 与 `using` 的职责。

## 3. 组合过程中的能力守恒 {#3-capability-conservation-across-composition}

结构化组合检查会将消费方的需求与提供方暴露的能力进行对比。这检查的是所提供的架构值；它本身并不证明实现确实交付了这些能力、运行时提供者已经安装，或者替换组件能保持行为和资源所有权。

编译器能力推断会独立地通过已解析的调用传播事实。将辅助函数设为私有并不会移除其所需的能力。未解析的调用和开放行（open rows）在查询中仍保持可见，且不能从不完整的图中推断它们不存在。可靠的实现对应性声明还需要针对所选代码、配置以及边界契约的证据。

## 4. 人体工学构造器 {#4-ergonomic-constructors}

在以编程方式构造 `Capability`、`Boundary` 或 `ModuleShape` 值的 Verum 代码中（例如 Verum 侧审计辅助函数、测试夹具或 Shape 构建器），反复书写 `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` 会非常冗长。标准库在 [`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr) 中提供了十三个**人体工学能力构建函数**与两个 **`ExpirationPolicy` 构建函数**，直接返回规范的 `Capability` 变体。

:::note{title="属性语法与库级构建函数"}
在 `@arch_module(requires: [...], exposes: [...])` 属性中，内核解析器（`verum_kernel::arch_parse::parse_capability`）直接从 AST 解析**规范的 `Capability.<Variant>(...)` 构造器形式**。请在 `@arch_module(...)` 注解内部使用规范构造器，并在库级构造 `Capability` 值的 Verum 代码中使用 `capability_*` 函数。
:::

### 4.1 网络能力构建函数 {#4-1-network-capability-builders}

| 构建函数 | 等价规范形式 | 用途 |
|---|---|---|
| `capability_http_inbound()`       | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)`        | HTTP/1.1 入站（旧版客户端） |
| `capability_http2_inbound()`      | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`       | HTTP/2 入站（浏览器 + 现代 CLI） |
| `capability_http3_inbound()`      | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)`       | HTTP/3 入站（QUIC） |
| `capability_http_outbound()`      | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)`       | 出站 HTTP（任意版本，抽象表示） |
| `capability_grpc_inbound()`       | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)`        | gRPC 服务端 |
| `capability_websocket_inbound()`  | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)`   | WebSocket 服务端 |

### 4.2 持久化能力构建函数 {#4-2-persistence-capability-builders}

| 构建函数 | 等价规范形式 | 用途 |
|---|---|---|
| `capability_persist_database(connection_tag: Text)` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` | SQL 连接（例如 `"postgres"`、`"mysql/main"`） |
| `capability_persist_disk(path: Text)`               | `Capability.Persist(PersistenceMedium.Disk(path))`                     | 文件系统 / 对象存储 URI（例如 `"s3://bucket/prefix/"`） |
| `capability_persist_log(topic: Text)`               | `Capability.Persist(PersistenceMedium.DistributedLog(topic))`          | Kafka / NATS / Redis-Streams 主题 |

### 4.3 派生任务能力构建函数 {#4-3-spawn-capability-builders}

| 构建函数 | 等价规范形式 | 用途 |
|---|---|---|
| `capability_spawn_structured()`                                  | `Capability.Spawn(TaskLifetime.ScopedToParent)`                  | 结构化并发派生（规范默认值） |
| `capability_spawn_detached()`                                    | `Capability.Spawn(TaskLifetime.Detached)`                        | 由运维人员控制停机的长驻守护任务 |
| `capability_spawn_deadlined(d: &Duration)`                       | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))`         | 具有显式截止期限的工作任务 |

### 4.4 时限能力构建函数 {#4-4-time-bound-capability-builders}

| 构建函数 | 等价规范形式 | 用途 |
|---|---|---|
| `capability_time_bounded(d: &Duration)` | `Capability.TimeBound(expiration_after_duration(d))` | 在类型化时长后过期的能力（会话、签名 URL 租约） |
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | 直接配合 `Capability.TimeBound(...)` 使用的底层 `ExpirationPolicy` 形式 |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | 用于绝对截止时间的底层 `ExpirationPolicy` 形式 |

### 4.5 属性声明与库级构造对比 {#4-5-attribute-declaration-vs-library-construction}

在 `@arch_module(...)` 中使用**规范**变体构造器的模块声明（由 `arch_parse` 直接解析）：

```verum
@arch_module(
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http,  NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
)
module verum_registry.root;
```

在 **Verum 库代码**中使用 `core.architecture.types` 中的人体工学构建函数构造完全相同的能力列表：

```verum
mount core.architecture.types.{
    Capability,
    capability_http2_inbound,
    capability_http_outbound,
    capability_persist_database,
    capability_persist_disk,
    capability_spawn_structured,
    capability_time_bounded,
};
mount core.time.duration.Duration;

public fn registry_capabilities() -> List<Capability> {
    [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres"),
        capability_persist_disk("s3://verum-registry-prod/"),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ]
}
```

两者生成完全相同的规范 `Capability` 变体值。跨端锚点测试套件（[cross-side-pin](../cross-side-pin.md)，经由 `pin_capability_variants_aligned`）在 `core/architecture/types.vr` 与 `verum_kernel` 之间锚定九个 `Capability` 变体、`capability_tag` 以及 `CapabilitySchema`；十三个 `capability_*` 与两个 `expiration_*` 辅助构建函数是直接建立在这些变体之上的纯 Verum 便捷构造器。

### 4.6 何时直接使用规范变体 {#4-6-when-to-use-canonical-variants-directly}

以下三种情况要求或更适合直接使用规范构造器：

1. **`@arch_module(...)` 属性**：内核属性解析器直接匹配规范的 `Capability.<Variant>(...)` 构造器形式。
2. **模式匹配**：遍历 `exposes` 或 `requires` 的审计消费方需要针对 `Capability.Read(...)`、`Capability.Network(...)` 等进行匹配。
3. **不常见的形态**：`Capability.Network(NetProtocol.Mqtt, NetDirection.Bidirectional)` 没有构建函数——规范构造器覆盖完整的 `NetProtocol × NetDirection` 空间。

## 5. 基于行的能力推断 {#5-row-based-capability-inference}

编译器通过基于行的传递分析（`verum_kernel::arch_capability_inference` 与 `phase_ats_v`）从函数体推断所需能力：

- 直接调用注册在 `canonical_ontology()` 中的路径（例如 `core.io.fs.read_file`、`core.net.tcp.connect`、`core.shell.exec`、`core.security.random.bytes`、`core.io.fs.fsync`）会产生 `computed` 能力原子。
- 调用边会沿本地辅助函数（包括相互递归的强连通分量 SCC）以及当前会话中先前编译的模块传递性地传播摘要。
- 通过协议参数发起的调用会将其协议的 `@max_shape(...)` 界限贡献为 `cited` 事实；未解析的被调用方与开放回调行会被显式呈现，而非凭空猜测。

当模块编写了 `@arch_module(requires: [...])` 时，任何超出该锚定的推断能力都会触发 `ATS-V-AP-001 CapabilityEscalation`。可通过以下命令直接检查推断表层、手写锚定、越权升级、冗余权限与未解析调用：

```bash
verum arch query --at src/avatar_store.vr --json
```

完整查询契约请参阅 [ATS-V-2 推断优先架构](../ats-v2-direction.md#what-ships-today)。

## 6. `consumes` 字段 {#6-the-consumes-field}

在 `ModuleShape` 上紧邻 `exposes` 与 `requires` 的是 `consumes: List<Text>`，用于声明 cog 消耗的有界资源（例如熵池或计算预算）：

```verum
@arch_module(
    consumes: ["randomness/16384 bytes", "compute/1000000 ops"],
)
module my_app.keygen;
```

`requires` 列出允许 cog 函数体使用的能力，而 `consumes` 则追踪显式的消耗条目。为防止自由格式字符串注入下游核算（`AT-5` 封堵 `kernel_arch_consumes_format_check`），每个条目都必须符合规范文法：

```text
<resource_kind>/<positive_int> <unit>
```

其中 `<unit>` 为 `{bytes, ops, ms, ns}` 之一。格式错误的条目会在 `Error` 级别触发 [`AP-025 DeclarationDrift`](../anti-patterns/articulation.md#ap-025)。

| 示例条目 | 含义 |
|---------------|---------|
| `"randomness/16384 bytes"` | 16 384 字节的密码学随机性 |
| `"compute/1000000 ops"` | 1 000 000 次有界计算操作 |
| `"deadline/50 ms"` | 50 毫秒的截止期限预算 |
| `"timer/500 ns"` | 500 纳秒的计时器预算 |

## 7. 能力 — 属性 — 上下文：三者的正交性 {#7-capability-property-context-the-orthogonality}

一个常见误解是：“能力与副作用是一回事，只是写在架构层面上”。并非如此。这三个概念相互*正交*，扮演着不同的角色。

| 轴 | 所在位置 | 检查时机 | 开销 |
|------|----------------|-------------------|------|
| **能力（Capability）** | `@arch_module(requires: [...], exposes: [...])` | 编译期架构检查 | 0 ns |
| **属性（Property）** | `fn f(...) -> T {...}` 携带 `PropertySet`（`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …） | 编译期函数类型检查 | 0 ns |
| **上下文（Context）** | `fn` 上的 `using [Database, Logger]` 子句 | 编译期 DI 签名，运行时查找 | ~5–30 ns 查找 |

一个函数可以同时：

- 隶属于 `requires` 允许 `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)` 的 cog。
- 携带计算属性 `{Async, Fallible, IO}`（其函数体实际执行可能失败的异步 I/O）。
- 要求上下文 `using [Logger, MetricsSink]`（运行时必须提供这些提供者）。

三条轴各自覆盖不同的侧面：

- 函数体行使了超出其所属 cog 显式编写的 `requires` 锚定的网络 I/O —— 这是 `ATS-V-AP-001 CapabilityEscalation`。
- `pure fn` 的函数体实际执行了 I/O —— 这是计算属性错误（`E503`，由类型检查捕获，而非 ATS-V）。
- 带有 `using [Logger]` 的函数，其调用点没有 `provide` `Logger` —— 这是上下文解析错误（`E600`，由上下文系统捕获，而非 ATS-V）。

完整讨论请参见[三条正交轴](../orthogonality.md)。

## 8. 子结构数量约束 {#8-substructural-quantity}

能力的多重性——某个绑定是被擦除、恰好使用一次还是自由使用——并*不*在 `Capability` 变体内部表达。Verum 通过绑定上的 `@quantity(0 | 1 | omega)` 携带量化类型论（QTT，Quantitative Type Theory）纪律：

| 数量 | 含义 |
|----------|---------|
| `0` | 已擦除 —— 仅限编译期 / 证明期绑定，零次运行时使用 |
| `1` | 线性 —— 绑定必须被恰好使用一次 |
| `omega` | 无限制 —— 绑定可以自由使用（默认值） |

能力*绑定*会继承其绑定位置的数量纪律。线性能力——即恰好只能行使一次的能力——会在 `@quantity(1)` 下绑定（违规对应 `verum_kernel::arch_anti_pattern` 中的 `AP-002 CapabilityLeak` 与 `AP-016 CapabilityDuplication`，它们通过内核测试/探针驱动，目前尚未接入 `PhaseInputs` 或 `verum audit --arch-corpus`）。`Capability` *类型*本身保持精简（仅九个变体），并将多重性委派给既有的子结构表层。

## 9. 能力与上下文系统——二者的桥接 {#9-capability-and-the-context-system-bridging-the-two}

上下文系统（`using [Database, Logger]`）是 Verum 的运行时依赖注入（DI）机制；能力原语是 Verum 的编译期架构机制。二者以非对称方式协同工作：

```text
context    →  capability  : using [Database, Logger] motivates pinning those resources in requires
capability ↛  context     : declaring a capability does NOT install or imply a runtime provider
```

函数依赖 `Database` 与 `Logger` 的 cog 会在 `@arch_module(requires: [...])` 中记录对应的架构锚定——例如 `Capability.Read(ResourceTag.Database("main"))` 与 `Capability.Read(ResourceTag.Logger)`——而调用点则通过 `provide` 提供运行时实现。能力声明绝不会合成运行时提供者，而运行时的 `provide` 块也绝不会放宽 cog 显式编写的 `@arch_module(requires: [...])` 锚定。

## 10. 自定义能力 {#10-custom-capabilities}

需要超出八个内置变体的能力标签的代码库，在 Verum 侧使用 `Capability.CustomCapability(Text)`（在 `@arch_module(...)` 内部使用 `Capability.Custom("tag")`）。

为封堵攻击向量 `AT-1`（`core.architecture.anti_patterns` 中的 `kernel_arch_capability_ontology_check`），自定义能力标签**不是**任意未经校验的字符串：在 `@arch_module(...)` 声明中使用的每一个自定义标签都必须注册在规范能力本体（`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`）或语料库扩展注册表中。七个基线已注册自定义标签为：

- `"logger"`、`"metrics"`、`"tracing"`（可观测性）
- `"config_read"`、`"config_admin"`（配置；`config_admin` 设置了 `transfers_privilege: true`）
- `"supervisor_spawn"`（结构化并发监督）
- `"kernel_intrinsic"`（内核消解调用；`transfers_privilege: true`）

未注册的自定义标签会在 ATS-V 阶段被拒绝，而不会作为未经检查的权限静默通过。

## 11. 实战示例——能力流 {#11-worked-example-capability-flow}

考虑一个三层 cog 调用栈：

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (HTTP 边界)              (Avatar 逻辑)             (S3 网络调用)
```

对应的架构 Shape：

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    exposes:  [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    requires:      [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // 注意：不暴露 Network —— 封装 s3_client
)
module app.avatar_store;

@arch_module(
    requires:      [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

架构检查确认如下事项：

1. `storage.s3_client` 在 `requires` 中锚定出站 TCP，并在 `exposes` 中对外提供它。
2. `app.avatar_store` 与 `storage.s3_client` 组合（后者的 `exposes` 满足出站 TCP 需求），且仅向上游调用方暴露数据库读写能力，而不重新暴露 `Network`。
3. `app.web_handler` 与 `app.avatar_store` 组合（后者的 `exposes` 满足 `web_handler` 的数据库需求），并暴露入站 HTTP。

审计员阅读这三个 Shape 即可看清跨越调用栈的能力封装意图；`verum arch query` 会对照各 cog 手写的 `requires` 锚定验证其函数体。

## 12. 能力与安全边界 {#12-capability-and-security-boundaries}

ATS-V 能力是一种*架构*纪律，而非沙箱。它们告诉审计员*程序可以做什么*；单靠它们本身并不能阻止恶意 cog 触及系统调用层。关于运行时沙箱，请参见 [security/regions](../../stdlib/security/regions.md) 与 [security/labels](../../stdlib/security/labels.md)，二者在相同的能力词汇表下实现了运行时标签流控制。

架构能力与运行时区域（region）协同工作：一个声明了 `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` 但在运行时剥夺网络访问权限的区域内运行的 cog，在架构上是良类型的，但*将会*触发运行时检查拦截。这两层是相互独立的质量门禁。

## 13. 交叉引用 {#13-cross-references}

- [三条正交轴](../orthogonality.md) —— 能力 / 属性 / 上下文。
- [Boundary](./boundary.md) —— 跨越 cog 边缘流动的内容。
- [Shape](./shape.md) —— 聚合载体。
- [ATS-V-2 推断优先架构](../ats-v2-direction.md) —— 基于行的能力推断与 `verum arch query`。
- [反模式 AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [反模式 AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [上下文系统](../../language/context-system.md) —— 将依赖暴露为提供者的运行时 DI 机制。
- [函数 —— 纯度与计算属性](../../language/functions.md#purity-and-computational-properties) —— 函数级计算属性系统。
- [安全能力](../../stdlib/security/capabilities.md) —— 运行时标签流强制执行机制。
