---
sidebar_position: 2
title: "Capability——一等可能性"
description: "Capability 原语：每一项架构权限都是一个一等值，在组合过程中守恒，并与上下文系统正交。"
slug: "/zh/docs/architecture-types/primitives/capability"
locale: "zh"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "9e782772b3736f23"
---

# Capability——一等可能性 {#capability-first-class-possibility}

**能力（capability）**是一等架构权限：它是类型为 `Capability` 的值，显式声明、在 cog 组合过程中保持守恒，并在编译期进行检查。能力回答的问题是*“这个 cog 可以做什么？”*——而不是*“这个 cog 在运行时被允许做什么”*（那是[上下文系统](../../language/context-system.md)的职责），也不是*“函数体实际携带了哪些副作用”*（那是[属性系统](../../language/type-properties.md)的职责）。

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
    | Ffi(Text, Text)        // (库名, 符号)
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
    | Deadlined(Int);          // Unix 时间戳截止期限

public type ExpirationPolicy is
    | AtUnixTime(Int)
    | AfterDuration(Int)       // 秒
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

12 个 NetProtocol 变体覆盖了 ATS-V 在架构层跟踪的规范线缆协议集合。HTTP 家族将 `Http`（HTTP/1.1）与 `Http2`、`Http3` 区分开来，因为针对已部署配置的审计协议检查各不相同——`Http2` 携带了 Rapid-Reset CVE-2023-44487 攻击面，`Http3` 引入了 QUIC 传输层考量，而 `Http`（1.1）则有其自身的历史 CVE 区间。`WebSocket` / `Mqtt` / `Amqp` 变体覆盖了方向语义为 `Bidirectional` 的双向消息队列类协议。

## 2. 两个槽位——`exposes` 与 `requires` {#2-the-two-slots-exposes-vs-requires}

cog 的 `Shape` 携带两项独立编写的约束：

- **`requires`** 限制组件所需的能力。编译器会将推断出的函数体使用情况与该约束进行比较。任何超出显式需求的已识别使用都会触发 `AP-001 CapabilityEscalation`。
- **`exposes`** 描述为组合而提供给其他组件的能力。它不会赋予函数体额外的权限，仅靠函数体使用推断也无法验证该对外暴露表面。

省略某个字段表示不对该表面施加约束。显式的空列表则约束其为空。诸如 `foundation` 或 `lifecycle` 等元数据并不蕴含 `requires: []`。能力声明也不会安装运行时上下文提供者；那是[上下文系统](../../language/context-system.md)中 `provide` 与 `using` 的职责。

## 3. 组合过程中的能力守恒 {#3-capability-conservation-across-composition}

结构化组合检查会将消费方的需求与提供方暴露的能力进行对比。这检查的是所提供的架构值；它本身并不证明实现确实交付了这些能力、运行时提供者已经安装，或者替换组件能保持行为和资源所有权。

编译器能力推断会独立地通过已解析的调用传播事实。将辅助函数设为私有并不会移除其所需的能力。未解析的调用和开放行（open rows）在查询中仍保持可见，且不能从不完整的图中推断它们不存在。可靠的实现对应性声明还需要针对所选代码、配置以及边界契约的证据。

## 4. 人体工学构造器 {#4-ergonomic-constructors}

大多数生产 cog 会手工组装其 `exposes` / `requires` 列表，而反复书写 `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` 冗长到足以掩盖意图。标准库在 [`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr) 中提供了一组**人体工学构建函数**，直接生成规范的 Capability 值。这些函数只是语法糖——上述规范变体构造器仍可用于程序化构造与模式匹配。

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
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | 直接配合 `Capability.TimeBound(...)` 使用的底层 ExpirationPolicy 形式 |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | 用于绝对截止时间的底层 ExpirationPolicy 形式 |

### 4.5 惯用写法与规范写法对比 {#4-5-idiomatic-vs-canonical-comparison}

使用**规范**变体构造器的注册表处理器声明：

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

使用**人体工学构建函数**（惯用写法）的等价声明：

```verum
@arch_module(
    exposes: [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres".to_text()),
        capability_persist_disk("s3://verum-registry-prod/".to_text()),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ],
)
module verum_registry.root;
```

两种等价表面，编译出完全相同的 `Shape`。审计门禁、内核解析器以及锚点测试对这两种形式一视同仁——两者都会降级为相同的 Capability 变体值。鼓励 cog 作者在高频场景（HTTP、数据库、派生任务、时限）使用人体工学构建函数，而将规范变体构造器留给不常见的协议/方向组合或程序化生成场景。

### 4.6 何时直接使用规范变体 {#4-6-when-to-use-canonical-variants-directly}

人体工学构建函数覆盖了高频场景。以下三种情况需要直接使用规范形式：

1. **模式匹配**：遍历 `exposes` 分支的审计包消费方必须针对 `Capability.Read(...)` / `Capability.Network(...)` 等进行 `match` —— 此时不涉及构建函数。
2. **程序化构造**：在运行时合成能力的代码（测试夹具、审计包回放）可能更倾向于使用显式构造器以求清晰。
3. **不常见的形态**：`Capability.Network(NetProtocol.Mqtt, NetDirection.Bidirectional)` 没有构建函数——消息队列协议出现频率较低，规范形式是唯一路径。

锚点规范（[cross-side-pin](../cross-side-pin.md)）会验证每个构建函数都具有稳定的签名并返回文档所述的规范形式。添加新的构建函数时，必须同步更新锚点。

## 5. 从 mount 语句推断能力 {#5-capability-inference-from-mounts}

Verum 编译器能够从导入图中*推断*所需能力。挂载 `core.io.fs` 的 cog 会自动获得 `Capability.Read(ResourceTag.File("**"))` 作为需求，因为 `core.io.fs` 所暴露的能力会流入任何导入它的模块中。

这种推断是保守的——推断出的能力会被加入 cog 的有效 `requires` 列表，但 cog 自身*声明*的 `requires` 与 `exposes` 仍具有权威性。如果推断出的需求超出了 cog 的声明范围，推断引擎会发出一条提示：

```text
hint[ATS-V-INFER-CAP-001]: cog `app.avatar_store` mounts
  `core.io.fs` which exposes `Read(File("**"))`. Consider
  declaring this in `requires` to make the dependency
  explicit.
```

该提示仅作信息告知；可通过以下两种方式之一消除它：(a) 显式列出该能力，或 (b) 将该 mount 限制在私有子 cog 内部，由子 cog 的 Shape 封装此能力。

## 6. `consumes` 字段 {#6-the-consumes-field}

紧邻 `exposes` 与 `requires` 的是 `Shape.consumes` 字段：

```verum
public consumes: List<Text>,    // 被消耗的资源标签
```

`requires` 列出运行时必须提供的能力——通常是*可再生*的（Logger 在多次调用间持续存在）——而 `consumes` 则列出被*消耗殆尽*的能力。消耗 `"randomness/4 bytes"` 的 cog 正在从运行时的熵池中进行一次性提取；架构类型系统会跟踪这一提取，使审计员能够通过遍历导入图计算整个程序的总随机性预算。

`consumes` 字符串采用自由格式以保证前向可扩展性。其规范词汇表如下：

| 标签 | 含义 |
|-----|---------|
| `"randomness/N"` | N 字节的密码学随机性 |
| `"clock/monotonic"` | 一次单调时钟读取 |
| `"deadline/N seconds"` | 父任务截止期限预算中的 N 秒 |
| `"file_descriptor/N"` | N 次文件描述符分配 |
| `"network_socket/N"` | N 个网络套接字 |

## 7. 能力 — 属性 — 上下文：三者的正交性 {#7-capability-property-context-the-orthogonality}

一个常见误解是：“能力与副作用是一回事，只是写在架构层面上”。并非如此。这三个概念相互*正交*，扮演着不同的角色。

| 轴 | 所在位置 | 检查时机 | 开销 |
|------|----------------|-------------------|------|
| **能力（Capability）** | `@arch_module(exposes: [...])` | 编译期架构检查 | 0 ns |
| **属性（Property）** | `fn f(...) -> T {...}` 携带 `PropertySet`（Pure / IO / Async / Fallible / Mutates） | 编译期函数类型检查 | 0 ns |
| **上下文（Context）** | `fn` 上的 `using [Database, Logger]` 子句 | 编译期 DI 签名，运行时查找 | ~5–30 ns 查找 |

一个函数可以同时：

- 在架构上*暴露* `Capability.Network(Grpc, Outbound)`（该 cog 拥有发起出站 gRPC 调用的权利）。
- 携带 `{Async, Fallible, IO}` 属性（其函数体实际执行可能失败的异步 I/O）。
- 要求上下文 `using [Logger, MetricsSink]`（运行时必须提供这些提供者）。

三条轴各自覆盖不同的侧面：

- 函数体*执行*了网络 I/O，但其所属 cog 未暴露 `Network` —— 这是 `AP-001 CapabilityEscalation`。
- 标记为 `{Pure}` 的函数，其函数体实际执行了 I/O —— 这是属性类型错误（由值类型检查器捕获，而非 ATS-V）。
- 带有 `using [Logger]` 的函数，其调用点没有 `provide` Logger —— 这是上下文解析错误（由上下文系统捕获，而非 ATS-V）。

完整讨论请参见[三条正交轴](../orthogonality.md)。

## 8. 子结构数量约束 {#8-substructural-quantity}

能力的“线性性”——它是否只能使用一次、可多次使用，还是绝不允许复制？——并*不*在 `Capability` 变体内部表达。Verum 已经通过 `@quantity(0|1|omega)` 在绑定上携带了一套子结构逻辑规范：

| 数量 | 含义 |
|----------|---------|
| `0` | 绑定可以不被使用（相干逻辑） |
| `1` | 绑定必须被恰好使用一次（线性） |
| `omega` | 绑定可以自由使用（无限制） |

能力*绑定*（在运行时持有该能力的值）会继承其所处绑定形式的数量规范。线性能力——即恰好只能行使一次的能力——会在 `@quantity(1)` 下绑定。能力*类型*本身保持不变。

这种分解使 `Capability` 保持精简（仅九个变体），并将线性性委派给既有的子结构表层语法。ATS-V 对此零新增数量机制。

## 9. 能力与上下文系统——二者的桥接 {#9-capability-and-the-context-system-bridging-the-two}

上下文系统（`using [Database, Logger]`）是 Verum 的运行时依赖注入（DI）机制；能力原语是 Verum 的编译期架构机制。二者通过一条单向转换规则协同工作：

```text
context  →  capability    : 每一个上下文条目都蕴含一项 Read(<resource>) 能力
capability ↛ context       : 能力并不蕴含上下文（过度声明是允许的）
```

声明了 `using [Database, Logger]` 的函数，在其外围 cog 中至少必须列出：

- 对应 Database 的 `Capability.Read(ResourceTag.Database(name))`
- 对应 Logger 的 `Capability.Read(ResourceTag.Logger)`

如果 cog 的 `exposes` 列表遗漏了其中之一，类型检查器就会*在使用该上下文的调用点*（而不仅仅是在 cog 声明处）发出 CapabilityEscalation 诊断。这确保了诊断能精准定位到违规代码。

## 10. 自定义能力 {#10-custom-capabilities}

需要超出规范集合的能力标签的代码库可以使用 `Capability.CustomCapability(Text)`。其中的文本为自由格式，并像规范变体一样参与能力守恒检查。约定做法是在自定义标签前加上 cog 的命名空间前缀，例如 `"my_app/admin_console"`。

自定义能力在某种意义上是二等的，因为审计门禁并不理解它们的语义。自定义能力会原封不动地出现在 `verum audit --arch-discharges` 报告中；审计员需自行负责理解其含义。

## 11. 实战示例——能力流 {#11-worked-example-capability-flow}

考虑一个三层 cog 调用栈：

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (HTTP 边界)              (Avatar 逻辑)             (S3 网络调用)
```

对应的架构 Shape：

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // 注意：不暴露 Network —— 封装 s3_client
)
module app.avatar_store;

@arch_module(
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

类型检查器确认如下事项：

1. `storage.s3_client` 暴露出站 TCP。✓
2. `app.avatar_store` 导入了 `s3_client`，后者传递性地贡献了出站 TCP——但 `avatar_store` 并*未*暴露出站 Network。因此函数体必须将网络调用*封装*在表面只处理 `Avatar` 值的函数之后。编译器遍历 cog 函数体；如果任何公开函数返回或接受网络类型（TcpStream、GrpcChannel 等），就会触发 `AP-001 CapabilityEscalation`。
3. `app.web_handler` 暴露入站 HTTP 并与 `avatar_store` 组合。web_handler 的公开接口是 HTTP；它*看不到*底层的 S3 调用。✓

该组合在架构层上是良类型的。审计员只需阅读这三个 Shape，无需阅读任何函数体，即可看清架构意图。

## 12. 能力与安全边界 {#12-capability-and-security-boundaries}

ATS-V 能力是一种*架构*纪律，而非沙箱。它们告诉审计员*程序可以做什么*；单靠它们本身并不能阻止恶意 cog 触及系统调用层。关于运行时沙箱，请参见 [security/regions](../../stdlib/security/regions.md) 与 [security/labels](../../stdlib/security/labels.md)，二者在相同的能力词汇表下实现了运行时标签流控制。

架构能力与运行时区域（region）协同工作：一个声明了 `Capability.Network(Tcp, Outbound)` 但在运行时剥夺网络访问权限的区域内运行的 cog，在架构上是良类型的，但*将会*触发运行时检查拦截。这两层是相互独立的质量门禁。

## 13. 交叉引用 {#13-cross-references}

- [三条正交轴](../orthogonality.md) —— 能力 / 属性 / 上下文。
- [Boundary](./boundary.md) —— 跨越 cog 边缘流动的内容。
- [Shape](./shape.md) —— 聚合载体。
- [反模式 AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [反模式 AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [上下文系统](../../language/context-system.md) —— 将能力暴露为提供者的运行时 DI 机制。
- [类型属性](../../language/type-properties.md) —— 函数级计算属性系统。
- [安全能力](../../stdlib/security/capabilities.md) —— 运行时标签流强制执行机制。
