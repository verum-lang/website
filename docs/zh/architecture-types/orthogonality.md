---
sidebar_position: 10
title: "三条正交轴——能力、属性、上下文"
description: "为何 Verum 携带三个相互独立的静态跟踪维度、各自跟踪的内容，以及为何将它们合并属于范畴错误。"
slug: "/zh/docs/architecture-types/orthogonality"
locale: "zh"
canonicalId: "architecture-types/orthogonality"
canonicalSha256: "640b4e8855328911"
---

# 三条正交轴——能力、属性、上下文 {#three-orthogonal-axes-capability-property-context}

对 Verum 的一个常见误解是：*“能力（capabilities）、属性（properties）和上下文系统（context system）都在描述函数做什么——它们肯定是用三种语法表达同一件事吧？”* 并非如此。这三者是**正交的**：各自跟踪不同的方面、运行在不同的阶段、带来不同的开销，并因不同的原因而失败。将它们混为一谈属于范畴错误，会使代码库在微妙之处欠缺约束。

本页通过示例说明为何 Verum 将这三者区分开来、它们如何协同工作，以及各自能捕获其他二者无法捕获的哪类缺陷。

## 1. 三条轴一览 {#1-the-three-axes-at-a-glance}

| 轴 | 所在位置 | 跟踪内容 | 阶段 | 开销 | 失败模式 |
|------|----------------|----------------|-------|------|--------------|
| **能力（Capability）** | `@arch_module(exposes: [...], requires: [...])` | cog 被*允许*做什么 | 编译期架构检查 | 0 ns | `ATS-V-AP-001 CapabilityEscalation` —— 函数体行使了超出其显式 `requires` 约束的能力 |
| **属性（Property）** | 携带在函数类型上的 `PropertySet`（`pure fn` 检查） | 函数*体*实际做什么 | 编译期函数类型检查 | 0 ns | `E503` —— `pure fn` 调用了 `IO`、`Async`、`Mutates`、`FFI` 或 `Spawns` 操作 |
| **上下文（Context）** | `fn` 上的 `using [Database, Logger]` 子句 | 运行时*此刻*必须注入哪些提供者（provider） | 编译期 DI 签名；运行时查找 | ~5–30 ns | `E600` / `E613` —— 调用点缺少 `provide` 或 `using [...]` 中未声明上下文 |

三条轴、三个阶段、三种失败表现——之所以这样设计，是因为它们对应审查者在审阅函数时提出的三个不同的*工程问题*：

- *“系统的这一部分被允许这样做吗？”* —— 能力。
- *“这个函数实际执行了什么计算？”* —— 属性。
- *“这个函数在调用那一刻需要什么？”* —— 上下文。

单一机制无法同时回答这三个问题，否则至少会在其中两个维度上丢失精度。

## 2. 正交性演示 {#2-the-orthogonality-demonstrated}

考虑四个各自携带这三条轴不同组合的函数：

### 2.1 纯算术——三者皆无 {#2-1-pure-arithmetic-none-of-the-three}

```verum
pure fn square(x: Int) -> Int { x * x }
```

- **能力：** 无 —— 纯计算。
- **属性：** `{Pure}` —— 无 I/O、异步、可变性或外部读写。
- **上下文：** 无 —— 不需要提供者。

最简单的函数形式。三条轴均处于零位。类型检查器分别确认每一项；没有任何一项是由其他两项推导出来的。

### 2.2 日志记录——属性 + 上下文、cog 级能力 {#2-2-logging-property-context-cog-level-capability}

```verum
fn log_result(x: Int) -> Int
    using [Logger]
{
    Logger.info(f"got {x}");
    x
}
```

- **能力：** *cog* 在锚定其架构能力表面时，在其 `requires` 中声明 `Capability.Read(ResourceTag.Logger)`（或在 `@arch_module(...)` 内拼写为 `Capability.Custom("logger")` 的规范自定义能力，对应 `core.architecture.types.Capability` 中的 Verum 变体 `Capability.CustomCapability("logger")`）。函数本身并不引入新的架构声明。
- **属性：** `{IO}` —— 函数体通过 `Logger` 执行 I/O。
- **上下文：** `using [Logger]` —— 运行时必须注入一个 `Logger` 提供者。

使用某个上下文的函数携带一项运行时 DI 需求，而 cog 则独立地锚定架构能力。带有某个计算属性的函数不一定需要上下文（例如，由直接的文件操作产生、且不经过任何上下文提供者的 `{IO}`）。

### 2.3 直接文件写入——能力 + 属性、无上下文 {#2-3-direct-file-write-capability-property-no-context}

```verum
mount core.io.file.write_bytes;
mount core.io.protocols.IoResult;

fn dump_to_disk(data: &[Byte]) -> IoResult<()> {
    write_bytes(&"/tmp/dump", data)
}
```

- **能力：** cog 的架构锚定涵盖 `Capability.Write(ResourceTag.File("/tmp/dump"))`。
- **属性：** `{IO, Fallible}` —— 函数体执行可能失败的文件 I/O。
- **上下文：** 无 —— `write_bytes` 是 `core.io.file` 中的自由函数，并非从 `using [...]` 获取的提供者。

在这里，能力与属性同步出现，但上下文并未介入。该函数通过一个无状态库层访问文件；运行时上下文列表为空。

### 2.4 完整三元组——gRPC 出站 + DI + 属性 {#2-4-the-full-triple-grpc-outbound-di-property}

```verum
async fn fetch_score(user: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Tracer]
{
    let span = Tracer.start_span("fetch_score");
    Logger.info(f"checking user {user}");
    let result = FraudClient.score(user).await;
    Tracer.end_span(span);
    result
}
```

- **能力：** cog 锚定 `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`（用于出站 gRPC）、`Capability.Read(ResourceTag.Logger)`，以及 `@arch_module(...)` 中的 `Capability.Custom("tracing")`（在 Verum `Capability` 枚举上表示为 `Capability.CustomCapability("tracing")`，并注册于 `core.architecture.capability_ontology`）。
- **属性：** `{Async, Fallible, IO}`。
- **上下文：** `using [FraudClient, Logger, Tracer]`。

三条轴在此均非平凡。每一条轴都能捕获不同类别的缺陷：

- *能力*会捕获：cog 锚定了 `requires` 却未允许出站 gRPC，而函数体实际行使了它 —— `ATS-V-AP-001`。
- *属性*会捕获：`pure fn` 调用了 `fetch_score` —— 计算属性错误（`E503`）。
- *上下文*会捕获：调用点没有 `provide` 一个 `FraudClient` —— 上下文检查错误（`E600`）。

去掉其中任何一条轴，都会让上述某类缺陷悄然溜过检查。

## 3. 为何不将它们统一？ {#3-why-not-unify-them}

一种自然的设计直觉是：“这看起来有冗余；不如把三者合并成一个机制”。反对这样做的理由如下：

### 3.1 不同的抽象层级 {#3-1-different-abstraction-levels}

- **能力**位于 *cog* 层级 —— 关于编译单元的静态架构事实。
- **属性**位于*函数*层级 —— 关于特定函数体及其被调用者的静态事实。
- **上下文**位于*调用*层级 —— 通过 `provide` 作用域按每次调用解析的动态依赖。

每一项都在不同的作用域内具有意义。将单一轴固定在其中任一作用域上，都会在其他作用域丢失信息。

### 3.2 不同的受众 {#3-2-different-audiences}

- 能力面向**架构师 / 审计员**：“这个 cog 被允许做什么？”
- 属性面向**调用方**：“我调用它时应当预期什么行为？”
- 上下文面向**运行时 / 运维人员**：“我必须装配哪些提供者？”

统一的机制会迫使每一类受众在面向他人的信息中艰难筛选。

### 3.3 不同的成本特征 {#3-3-different-cost-profiles}

- 能力检查与属性检查均为纯编译期操作；零运行时开销。
- 上下文解析发生在运行时 —— 每次调用的提供者查找成本约为 ~5–30 ns。

把上下文提升到架构层级（能力）会丧失动态分派能力；把能力下放到运行时则会丧失编译期强制约束。这种成本不对称迫使二者分离。

### 3.4 不同的失败恢复方式 {#3-4-different-failure-recoveries}

- 能力失败是*架构*缺陷 —— cog 的实际调用超出了其声明的 `requires` 锚定。
- 属性不匹配是*函数契约*错误 —— `pure fn` 违反了其纯度界限。
- 上下文解析失败是*装配*错误 —— 外层作用域没有 `provide` 所需的依赖。

每类错误都需要不同的修复规程。

## 4. 它们如何协同——蕴含链 {#4-how-they-cooperate-the-implication-chain}

三条轴在失败判定上相互独立，但在充分性上彼此关联：

```text
context     →  capability   :  using [Database] motivates pinning Read(Database) in requires
property    →  capability   :  body's {IO} / Reads(Network) / Writes(FileSystem) reflects cog I/O
capability  ↛  property     :  declaring a capability does NOT imply every function body uses it
property    ↛  context      :  body's {IO} does NOT imply context-driven DI
```

编译器检查该边界的方式如下：

- 基于行的能力推断（`phase_ats_v` 与 `verum arch query`）会从函数体中已识别的原语调用提取能力原子，沿着已解析的调用和协议的 `@max_shape` 界限传递性地传播它们，并对照手写的 `@arch_module(requires: [...])` 锚定进行裁决。
- `exposes` 独立声明组合期间向对等 cog 提供的表层（`B.requires ⊆ A.exposes`）；它不会放宽函数体允许行使的能力范围。
- 当推断表层闭合时，过度声明会作为 `dead_rights` 单独呈现；而相对于显式 `requires` 锚定的声明不足，则会触发 `AP-001` 越权升级错误。

## 5. 编译期与运行时的划分 {#5-the-compile-time-runtime-split}

编译期工作按顺序阶段展开：

```text
   ┌─────────────────────────────────────┐
   │  阶段 1：值类型检查                 │
   │  （Hindley-Milner + 精化类型）      │
   │                                     │
   │  → 检查计算属性                     │
   │  → 检查上下文签名（E6xx）           │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  阶段 2：ATS-V 架构检查             │
   │  （phase_ats_v：Shape + 行推断）    │
   │                                     │
   │  → 检查能力纪律                     │
   │  → 检查边界与生命周期锚定           │
   │  → 检查证明诚实性输入               │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  阶段 3：反模式目录                 │
   │  （46 项 RFC 编号检查）             │
   │                                     │
   │  → AP-001 .. AP-046                 │
   └─────────────────────────────────────┘
```

值类型检查与 ATS-V 架构检查是相互独立的层级；46 种反模式目录消费已解析的 `Shape`、推断出的能力表层、跨 cog 注册表以及证明诚实性输入。

在运行时，*只有*上下文系统的依赖注入（DI）继续存在。能力与计算属性会被擦除；它们仅存在于编译期。

## 6. 具体的诊断界面 {#6-concrete-diagnostic-surfaces}

每条轴都有各自独立的诊断家族，配备稳定的错误码：

### 6.1 能力诊断 —— `ATS-V-AP-NNN` {#6-1-capability-diagnostics-ats-v-ap-nnn}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not declare Network in `requires`.
   |
note: cog `payment.settlement` declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
```

### 6.2 计算属性诊断 —— `E503` / `E504` {#6-2-computational-property-diagnostics-e503-e504}

```text
error<E503>: a pure function has side effects
  --> src/lib.vr:11:12
   |
11 |     pure_calc(fetch_score(user))
   |               ^^^^^^^^^^^^^^^^^ calls a function with computational
   |                                 properties {Async, IO}, excluded by `pure fn`.
```

### 6.3 上下文诊断 —— `E600` / `E613` {#6-3-context-diagnostics-e600-e613}

```text
error<E600>: context not provided
  --> src/main.vr:7:5
   |
7  |     fetch_score(user_id)
   |     ^^^^^^^^^^^^^^^^^^^^ requires `FraudClient` provider in scope.
   |
help: add `provide FraudClient = …;` in an enclosing scope, or
      declare `using [FraudClient]` on the enclosing function.
```

规范术语与 `ATS-V-AP-NNN` 注册表请参阅[术语表](/zh/docs/reference/glossary)与[反模式概览](./anti-patterns/overview.md)。

## 7. 实战示例——同一段代码，三种视角 {#7-worked-example-the-same-code-three-perspectives}

从每一条轴观察同一个函数：

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
               Capability.Read(ResourceTag.Database("users")),
               Capability.Read(ResourceTag.Logger),
               Capability.Read(ResourceTag.Config("fraud"))],
    exposes:  [Capability.Read(ResourceTag.Database("users"))],
)
module payment.score;

public async fn score_user(uid: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Config]
{
    let threshold = Config.get("fraud_threshold");
    Logger.info(f"scoring user {uid} against {threshold}");
    let raw = users_db.lookup(uid)?;
    FraudClient.score(raw).await
}
```

从不同角度看到的同一个函数：

| 视角 | 它告诉我们什么 |
|-------|------------------|
| **架构师**（能力轴） | 该 cog 的 `requires` 锚定允许出站 gRPC、读取 `users` 数据库、日志记录以及读取 `fraud` 配置；其 `exposes` 表层向对等方提供数据库读取能力。 |
| **调用方**（属性轴） | 该函数携带 `{Async, Fallible, IO}` 属性——它可能挂起、可能返回 `Err` 并执行 I/O。 |
| **运维人员**（上下文轴） | 在运行时，调用点必须 `provide` 一个 `FraudClient`、一个 `Logger` 和一个 `Config` 提供者。 |

三类受众、三种独立规范，全部由同一份代码承载。这三者中的任何一个都无法在不丢失信息的情况下从其他二者推导得出。

## 8. 正交性的应用——选择正确的轴 {#8-the-orthogonality-applied-choosing-the-right-axis}

面向代码审查者的指导原则：

- *“这个 cog 绝不应写入磁盘。”* → **能力**约束。通过 `@arch_module(requires: [...])` 表达，并依靠 `AP-001`（以及 `verum arch query`）强制执行。
- *“这个函数绝不能执行 I/O 或修改调用方状态。”* → **属性**约束。将函数标记为 `pure fn`，使编译器拒绝 `IO`、`Async`、`Mutates`、`ReadsExternal`、`WritesExternal`、`FFI` 与 `Spawns`。
- *“这次调用现在就需要一个日志器。”* → **上下文**约束。通过函数上的 `using [Logger]` 表达。

选择与粒度相匹配的轴。能力约束作用于 cog 内的*所有*代码；属性约束作用于*单个*函数；上下文约束作用于*单次*调用。

## 9. 澄清常见困惑 {#9-common-confusions-resolved}

### “`using [Logger]` 不就已经是一种能力了吗？” {#isn-t-using-logger-already-a-capability}

不是。`using [Logger]` 是一种*运行时依赖注入绑定*——必须在调用点通过 `provide` 提供一个 `Logger` 提供者。与之对应的架构能力是 `Capability.Read(ResourceTag.Logger)`（或在 `@arch_module(...)` 中拼写为 `Capability.Custom("logger")`，在 `core.architecture.types.Capability` 中表示为 `Capability.CustomCapability("logger")`），它是 `@arch_module(...)` 中的编译期架构权限。二者位于不同层级，回答不同问题。

### “代数效应不就是干这个的吗？” {#aren-t-algebraic-effects-exactly-this}

Verum **没有**代数效应。计算属性系统在编译期跟踪 `PropertySet`（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`、`Divergent`、`Allocates`、`Deallocates`、`ReadsExternal`、`WritesExternal`、`FFI`、`Spawns`，外加带资源标签的 `Reads` / `Writes` / `SpawnsKind`），完全不涉及任何处理器（handler）机制。上下文系统是带有静态需求检查的依赖注入，而非代数效应处理器。将计算属性称为“代数效应”会同时误述这两种机制。

### “为什么不把能力放在函数上而不是 cog 上？” {#why-not-put-capabilities-on-functions-instead-of-cogs}

按函数划分的能力行作为*推断*视图是存在的（`verum arch query` 会输出逐函数的 `functions[].atoms` 与 `open_over` 行变量，协议接缝则通过 `@max_shape(...)` 约束实现）。而主要的*声明式*能力锚定位于 cog 层级，因为架构审查是以 cog 为粒度的——审计员审视的是模块与组合接缝，而不是在每个私有辅助函数上重复维护注解。

## 10. 交叉引用 {#10-cross-references}

- [能力原语](./primitives/capability.md) —— 架构权限类型。
- [函数 —— 纯度与计算属性](../language/functions.md#purity-and-computational-properties) —— 函数级 `pure fn` 与 `PropertySet` 检查。
- [上下文系统](../language/context-system.md) —— 运行时 DI 机制（`context`、`provide`、`using`）。
- [ATS-V-2 推断优先架构](./ats-v2-direction.md) —— 基于行的能力推断与 `verum arch query`。
- [反模式 AP-001 CapabilityEscalation](./anti-patterns/classical.md#ap-001)。
- [反模式 AP-022 CapabilityLaundering](./anti-patterns/articulation.md#ap-022) —— 跨越组合链的多跳能力越权升级。
- [验证 → 可靠性门禁](../verification/soundness-gates.md) —— 跨发布版本的审计级验证门禁。
