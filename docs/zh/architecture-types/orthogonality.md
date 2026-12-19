---
sidebar_position: 10
title: "三条正交轴——能力、属性、上下文"
description: "为何 Verum 携带三个相互独立的静态跟踪维度、各自跟踪的内容，以及为何将它们合并属于范畴错误。"
slug: "/zh/docs/architecture-types/orthogonality"
locale: "zh"
canonicalId: "architecture-types/orthogonality"
canonicalSha256: "4ae8917a2aee52c0"
---

# 三条正交轴——能力、属性、上下文 {#three-orthogonal-axes-capability-property-context}

对 Verum 的一个常见误解是：*“能力（capabilities）、属性（properties）和上下文系统（context system）都在描述函数做什么——它们肯定是用三种语法表达同一件事吧？”* 并非如此。这三者是**正交的**：各自跟踪不同的方面、运行在不同的阶段、带来不同的开销，并因不同的原因而失败。将它们混为一谈属于范畴错误，会使代码库在微妙之处欠缺约束。

本页通过示例说明为何 Verum 将这三者区分开来、它们如何协同工作，以及各自能捕获其他二者无法捕获的哪类缺陷。

## 1. 三条轴一览 {#1-the-three-axes-at-a-glance}

| 轴 | 所在位置 | 跟踪内容 | 阶段 | 开销 | 失败模式 |
|------|----------------|----------------|-------|------|--------------|
| **能力（Capability）** | `@arch_module(exposes: [...], requires: [...])` | cog 被*允许*做什么 | 编译期架构检查 | 0 ns | `AP-001 CapabilityEscalation` —— 函数体需要超出其显式需求约束的 X |
| **属性（Property）** | 携带在函数类型上的 `PropertySet` | 函数*体*实际做什么 | 编译期函数类型检查 | 0 ns | 属性系统不匹配 —— `{Pure}` 函数调用了 `{IO}` 函数 |
| **上下文（Context）** | `fn` 上的 `using [Database, Logger]` 子句 | 运行时*此刻*必须注入哪些提供者（provider） | 编译期 DI 签名；运行时查找 | ~5–30 ns | `unresolved_provider` —— 调用点缺少 `provide` 代码块 |

三条轴、三个阶段、三种失败表现——之所以这样设计，是因为它们对应审查者在审阅函数时提出的三个不同的*工程问题*：

- *“系统的这一部分被允许这样做吗？”* —— 能力。
- *“这个函数实际执行了什么计算？”* —— 属性。
- *“这个函数在调用那一刻需要什么？”* —— 上下文。

单一机制无法同时回答这三个问题，否则至少会在其中两个维度上丢失精度。

## 2. 正交性演示 {#2-the-orthogonality-demonstrated}

考虑四个各自携带这三条轴不同组合的函数：

### 2.1 纯算术——三者皆无 {#2-1-pure-arithmetic-none-of-the-three}

```verum
fn square(x: Int) -> Int { x * x }
```

- **能力：** 无 —— 纯计算。
- **属性：** `{Pure}` —— 无副作用。
- **上下文：** 无 —— 不需要提供者。

最简单的函数形式。三条轴均处于零位。类型检查器分别确认每一项；没有任何一项是由其他两项推导出来的。

### 2.2 日志记录——属性 + 上下文，无额外能力 {#2-2-logging-property-context-no-capability}

```verum
fn log_result(x: Int) -> Int
    using [Logger]
{
    Logger.info(f"got {x}");
    x
}
```

- **能力：** *cog* 必须在其 `requires` 中声明 `Capability.Read(ResourceTag.Logger)`。函数本身并不引入新的能力。
- **属性：** `{IO}` —— 函数体通过 Logger 执行 I/O。
- **上下文：** `using [Logger]` —— 运行时必须注入一个 Logger 提供者。

使用某个上下文的函数会在 cog 级别隐式地*要求*对应的能力。而带有某个属性的函数不一定需要上下文（例如，由直接的文件系统调用产生、且不经过任何上下文提供者的 `{IO}`）。

### 2.3 直接文件写入——能力 + 属性，无上下文 {#2-3-direct-file-write-capability-property-no-context}

```verum
mount core.io.file.write_bytes;
mount core.io.protocols.IoResult;

fn dump_to_disk(data: &[Byte]) -> IoResult<()> {
    write_bytes(&"/tmp/dump", data)
}
```

- **能力：** cog 必须暴露 `Capability.Write(ResourceTag.File("/tmp/dump"))`。
- **属性：** `{IO, Fallible}` —— 函数体执行可能失败的文件 I/O。
- **上下文：** 无 —— `write_bytes` 是 `core.io.file` 中的自由函数，并非从提供者获取的能力。

在这里，能力与属性同步出现，但上下文并未介入。该函数通过一个最终落到系统调用的无状态层访问文件；运行时上下文为空。

### 2.4 完整三元组——gRPC 出站 + DI + 属性 {#2-4-the-full-triple-grpc-outbound-di-property}

```verum
fn fetch_score(user: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Tracer]
{
    let span = Tracer.start_span("fetch_score");
    Logger.info(f"checking user {user}");
    let result = FraudClient.score(user);
    Tracer.end_span(span);
    result
}
```

- **能力：** cog 暴露 `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`（FraudClient 发起出站 gRPC 通信），并要求 `Capability.Read(ResourceTag.Logger)` 与 `Read(Tracer)`。
- **属性：** `{Async, Fallible, IO}`。
- **上下文：** `using [FraudClient, Logger, Tracer]`。

三条轴在此均非平凡。每一条轴都能捕获不同类别的缺陷：

- *能力*会捕获：cog 声称自己*不*发起出站 gRPC，但函数体调用了 FraudClient —— `AP-001`。
- *属性*会捕获：声明为 `{Pure}` 的调用方函数调用了 `fetch_score` —— 属性系统错误。
- *上下文*会捕获：调用点没有 `provide` 一个 FraudClient —— 运行时 DI 错误。

去掉其中任何一条轴，都会让上述某类缺陷悄然溜过检查。

## 3. 为何不将它们统一？ {#3-why-not-unify-them}

一种自然的设计直觉是：“这看起来有冗余；不如把三者合并成一个机制”。反对这样做的理由如下：

### 3.1 不同的抽象层级 {#3-1-different-abstraction-levels}

- **能力**位于 *cog* 层级 —— 关于编译单元的静态架构事实。
- **属性**位于*函数*层级 —— 关于特定函数体的静态事实。
- **上下文**位于*调用*层级 —— 按每次调用解析的动态依赖。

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

- 能力失败是*架构*错误 —— 代码无法通过审查，也无法通过编译。
- 属性不匹配是*类型*错误 —— 调用方的预期有误。
- 上下文解析失败是*部署*错误 —— 二进制程序本身正确，但运行时配置有误。

每类错误都需要不同的修复规程。

## 4. 它们如何协同——蕴含链 {#4-how-they-cooperate-the-implication-chain}

三条轴在失败判定上相互独立，但在充分性上彼此关联：

```text
context     →  capability   :  using [Database] 蕴含 cog 需要 Read(Database)
property    →  capability   :  函数体的 {IO} 属性蕴含 cog 触及了某种 I/O 资源
capability  ↛  property     :  暴露某种能力并不蕴含函数体使用了它
property    ↛  context      :  函数体的 {IO} 并不蕴含是由上下文驱动的 I/O
```

编译器利用这些蕴含关系：

- 声明了 `using [Database]` 的函数会自动计入其所属 cog 的有效 `requires` 列表。如果 cog *显式声明*的 requires 遗漏了 `Read(Database)`，就会触发提示。
- 若函数体具有 `{Network}` 属性（由属性类型检查器捕获），且网络操作为出站方向，则它会自动计入该 cog 的 `exposes`。

这些蕴含关系是保守的——允许过度声明，声明不足才会报错。

## 5. 编译期与运行时的划分 {#5-the-compile-time-runtime-split}

编译期工作按三个顺序阶段展开：

```text
   ┌─────────────────────────────────────┐
   │  阶段 1：值类型检查                 │
   │  （Hindley-Milner + 精化类型）      │
   │                                     │
   │  → 检查属性不匹配                   │
   │  → 检查上下文解析签名               │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  阶段 2：ATS-V 架构检查             │
   │  （对照函数体检查 Shape）           │
   │                                     │
   │  → 检查能力纪律                     │
   │  → 检查边界保持                     │
   │  → 检查生命周期顺序                 │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  阶段 3：反模式目录                 │
   │  （32 项 RFC 编号检查）             │
   │                                     │
   │  → AP-001 .. AP-032                 │
   └─────────────────────────────────────┘
```

阶段 1 与阶段 2 相互独立——属性/上下文检查不参考架构检查，反之亦然。阶段 3 消费前两个阶段的输出。

在运行时，*只有*上下文系统的依赖注入（DI）继续存在。能力与属性会被擦除；它们仅存在于编译期。

## 6. 具体的诊断界面 {#6-concrete-diagnostic-surfaces}

每条轴都有各自独立的诊断家族，配备稳定的错误码和回链 URL。

### 6.1 能力诊断 —— `ATS-V-AP-NNN` {#6-1-capability-diagnostics-ats-v-ap-nnn}

```text
error[ATS-V-AP-001]: capability escalation
  --> src/payment.vr:42:5
   |
42 |     net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                     does not expose Network capability.
   |
note: cog `payment.settlement` declares
        @arch_module(exposes: [Capability.Read(Database("ledger"))])
note: this body requires Capability.Network(Tcp, Outbound)
help: add `Capability.Network(Tcp, Outbound)` to `exposes`,
      or move the network call into a child cog whose Shape
      encapsulates the capability.
```

### 6.2 属性诊断 —— `VERUM-TYPE-PROP-NNN` {#6-2-property-diagnostics-verum-type-prop-nnn}

```text
error[VERUM-TYPE-PROP-002]: property mismatch
  --> src/lib.vr:11:12
   |
11 |     pure_calc(fetch_score(user))
   |               ^^^^^^^^^^^^^^^^^ this expression has
   |                                 properties {Async, IO},
   |                                 but `pure_calc` requires
   |                                 properties {Pure}.
```

### 6.3 上下文诊断 —— `VERUM-CTX-NNN` {#6-3-context-diagnostics-verum-ctx-nnn}

```text
error[VERUM-CTX-003]: unresolved provider
  --> src/main.vr:7:5
   |
7  |     fetch_score(user_id)
   |     ^^^^^^^^^^^^^^^^^^^ requires `FraudClient` provider.
   |
help: add a `provide { FraudClient = …; }` block at the
      enclosing scope, or wire FraudClient into the
      application's root context.
```

这三个诊断家族在跨版本间保持稳定，并索引于[参考 → 诊断注册表](/zh/docs/reference/glossary)。

## 7. 实战示例——同一段代码，三种视角 {#7-worked-example-the-same-code-three-perspectives}

从每一条轴观察同一个函数：

```verum
@arch_module(
    exposes:  [Capability.Network(Grpc, Outbound),
               Capability.Read(ResourceTag.Database("users"))],
    requires: [Capability.Read(ResourceTag.Logger),
               Capability.Read(ResourceTag.Clock)],
)
module payment.score;

public fn score_user(uid: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Clock]
{
    let now = Clock.now();
    Logger.info(f"scoring user {uid} at {now}");
    let raw = users_db.lookup(uid)?;
    FraudClient.score(raw)
}
```

从不同角度看到的同一个函数：

| 视角 | 它告诉我们什么 |
|-------|------------------|
| **架构师**（能力轴） | 该 cog 发起出站 gRPC 通信并读取 `users` 数据库。它需要外围系统提供 Logger 和 Clock。 |
| **调用方**（属性轴） | 该函数具有 `{Async, Fallible, IO}` 属性——它可能挂起、可能失败并执行 I/O。 |
| **运维人员**（上下文轴） | 在运行时，调用点必须 `provide` FraudClient、Logger 和 Clock。 |

三类受众、三种独立规范，全部由同一份代码承载。这三者中的任何一个都无法在不丢失信息的情况下从其他二者推导得出。

## 8. 正交性的应用——选择正确的轴 {#8-the-orthogonality-applied-choosing-the-right-axis}

面向代码审查者的指导原则：

- *“这个 cog 绝不应写入磁盘。”* → **能力**约束。通过 `@arch_module(exposes: [...])` 表达，并依靠 AP-001 强制执行。
- *“这个函数绝不能阻塞。”* → **属性**约束。通过函数的 `PropertySet` 表达（例如在热路径循环中拒绝 `{IO}`）。
- *“这次调用现在就需要一个日志器。”* → **上下文**约束。通过函数上的 `using [Logger]` 表达。

选择与粒度相匹配的轴。能力约束作用于 cog 内的*所有*代码；属性约束作用于*单个*函数；上下文约束作用于*单次*调用。

## 9. 澄清常见困惑 {#9-common-confusions-resolved}

### “`using [Logger]` 不就已经是一种能力了吗？” {#isn-t-using-logger-already-a-capability}

不是。`using [Logger]` 是一种*运行时依赖注入绑定*——日志器值必须在调用点可用。与之对应的能力是 `Capability.Read(ResourceTag.Logger)`，它是一项架构权限。带 `using [Logger]` 的函数会*蕴含*该 cog 必须要求此能力（编译器会强制检查这一点），但二者处于不同的层级。

### “代数效应不就是干这个的吗？” {#aren-t-algebraic-effects-exactly-this}

Verum **没有** Koka 意义上的代数效应。计算属性系统是一种*非代数的*效果跟踪器——它为函数类型标注 `PropertySet`，但不提供处理器（handler）机制。上下文系统*根本不是*效应系统——它是带有能力类型化的依赖注入。将“属性”与“代数效应”混为一谈是 Verum 语境下特有的范畴错误。

### “为什么不把能力放在函数上而不是 cog 上？” {#why-not-put-capabilities-on-functions-instead-of-cogs}

按函数划分的能力作为推导视图已经存在（计算属性系统即负责跟踪函数体的行为）。而*显式声明*的能力位于 cog 层级，因为架构审查是以 cog 为粒度的——审计员关心的是*模块*，而非*函数*。为每个函数声明能力会使注解负担增加 100 倍，却不会带来任何精度提升。

## 10. 交叉引用 {#10-cross-references}

- [能力原语](./primitives/capability.md) —— 架构权限类型。
- [类型属性](../language/type-properties.md) —— 函数级计算属性跟踪器。
- [上下文系统](../language/context-system.md) —— 运行时 DI 机制。
- [反模式 AP-001 CapabilityEscalation](./anti-patterns/classical.md#ap-001)。
- [反模式 AP-022 CapabilityLaundering](./anti-patterns/articulation.md#ap-022) —— 在边界处滥用同一条轴的情形。
- [验证 → 可靠性门禁](../verification/soundness-gates.md) —— 在审计层级确认三条轴在跨版本间保持独立。
