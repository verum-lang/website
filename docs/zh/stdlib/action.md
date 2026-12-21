---
sidebar_position: 25
title: "core.action — DC 侧 Diakrisis 施行"
description: "AC/OC 对偶中以依赖为中心 (DC) 的一半。涵盖阐述、施行、ε-原语、单子、交互博弈逻辑与规范化 (gauge canonicalisation)。"
status: regression-only
slug: "/zh/docs/stdlib/action"
locale: "zh"
canonicalId: "stdlib/action"
canonicalSha256: "4d1dee639d8c8bf5"
---

# `core.action` — DC 侧 Diakrisis 施行 {#core-action-the-dc-side-diakrisis-enactments}

`core.action` 模块是 Verum AC/OC 对偶中**以依赖为中心（Dependency-Centric, DC）**的一半。
`core.math` 提供的是*对象*——阐述（articulation）、定理与数学结构——而 `core.action` 提供的是*动作*：即每条阐述**激活了哪一个 ε-原语**的操作记录。

这两半由 Diakrisis 定理 108.T（AC/OC Morita 对偶）连接起来：每条阐述 `α` 都有一个规范施行 `ε(α)`，而每个施行都携带一条唯一的阐述。α ⊣ ε 伴随关系在 Verum 中通过 `epsilon` / `alpha_of` 算子对实现，其中单位恒等式由内核强制执行，而余单位恒等式则在规范化（gauge canonicalisation）意义下给出见证。

关于概念背景，请参阅[验证 → actic-dual](../verification/actic-dual.md)。本页记录实际的标准库接口表面。

## 1. 八个 ε-原语 {#1-the-eight-ε-primitives}

DC 侧识别八个 ε-原语——七个规范的 Diakrisis Actic 原语，加上用于本体分类的 `EpsilonClassify`：

```verum
public type Primitive is
    EpsilonMath        // 阐述数学命题
  | EpsilonCompute     // 执行计算
  | EpsilonObserve     // 记录观测
  | EpsilonProve       // 构造证明
  | EpsilonDecide      // 作出判定（算法化）
  | EpsilonTranslate   // 在不同表示之间映射
  | EpsilonConstruct   // 构造见证
  | EpsilonClassify;   // 将事物归入分类体系
```

每个变体都带有 `Epsilon` 前缀，共有八个——编写穷尽 `match` 时需要将 `EpsilonClassify` 与七个经典原语一并处理。

系统中的每个动作都提升到*恰好一个*原语。审计门控 `verum audit --epsilon` 按原语分组枚举每一个 `@enact(epsilon = ...)` 标记——它是 `--framework-axioms` 在 DC 侧的对应物。

## 2. 四个核心类型 {#2-the-four-core-types}

除上述 `Primitive` 外，`core.action` 还定义了三个核心数据类型——`Enactment`（`core.action.enactments`）、`Articulation`（`core.action.articulation`）与 `EffectKind`（`core.action.effects`）：

```verum
// 施行（enactment）是带有激活秩和其所施行的阐述的命名原语序列。
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};

public type Articulation is {
    framework: Text,                // 例如 "lurie_htt"
    citation:  Text,                // 例如 "HTT 6.2.2.7"
    lineage:   Text,
};

// 八种效应类型，按各自表示的单子族命名。
public type EffectKind is
    PureEffect
  | ReaderEffect
  | WriterEffect
  | ProbabilityEffect
  | ListEffect
  | StateEffect
  | ExceptionEffect
  | IoEffect;
```

`Enactment` 将一条 `Articulation`（所主张的内容）与其有序步骤列表 `steps: List<Primitive>`（如何施行）及 `activation_rank: Int` 配对。用于余单位恒等式的规范化由 `core.action.gauge.canonicalise` 单独提供。

## 3. 单子协议——范畴论基础设施 {#3-monad-protocols-the-categorical-infrastructure}

`core.action.effects` 提供 Kleisli 效应目录使用的三个单子协议：

```verum
public type EffectMonad is protocol {
    fn pure<A>(self, a: A) -> Self;
    fn bind<A, B>(self, f: fn(A) -> Self) -> Self;
};

public type StrongMonad is protocol {
    fn strength<A, B>(self, a: A) -> Self;
};

public type Commutative is protocol {};
```

具体的单子数据类型及其独立算子位于 `core/action/monads/`：

| 文件 | 类型 | 功能说明 |
|------|-------|--------------|
| `monads/pure.vr` | `Pure<A>` | 恒等单子 `Identity(A)`（可交换） |
| `monads/reader.vr` | `Reader<R, A>` | 将只读环境 `R` 贯通传递至各次施行中（可交换） |
| `monads/writer.vr` | `Writer<W, A>` | 在施行链上累积幺半群输出 `W`（当 `W` 可交换时可交换） |
| `monads/state.vr` | `State<S, A>` | 将类型为 `S` 的状态从一次计算传递到下一次计算，并产生类型为 `A` 的值（不可交换） |
| `monads/probability.vr` | `Probability<A>` | 带权重的有限离散分布（在独立张量下可交换） |
| `monads/quantum.vr` | `Quantum<A>` | 振幅加权的量子效应单子 |
| `monads/nondeterm.vr` | `Nondeterm<A>` | 按顺序枚举有限备选项（可交换） |
| `monads/exception.vr` | `Exception<E, A>` | 短路失败单子 `Throw(E) \| Done(A)`（不可交换） |
| `monads/io.vr` | `Io<A>` | 延迟执行的运行时 I/O 效应（不可交换） |

`state_run` 返回计算得到的值及其后的最终状态。在此示例中，`state_modify` 使输入递增，`state_bind` 将更新后的状态传递给 `state_get`。调用 `value_and_state(18)` 将返回 `(20, 20)`。

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

`state_get` 通过其 `Clone` 实现复制传入的值。克隆体可以携带已存储在该值中的共享引用。返回指向状态内联字段的引用会超出调用的生命周期，因此会被拒绝。如果将同一个局部计算两次传递给 `state_run`，第二次调用可能会报告潜在写入。对于可复制的计算，请在第一次调用之前绑定其第二份副本。

`nondeterm_map(m, f)` 对每个候选项调用一次 `f` 并保留其顺序。`nondeterm_bind(m, f)` 按相同顺序拼接每次调用返回的备选项。空备选项不贡献任何值。这两个函数都可以从命名函数或闭包推导可调用类型。来自输入或捕获变量的引用必须比存储该引用的结果活得更久。

`nondeterm_strength` 和 `prob_strength` 借用其共享输入，并为每个备选项调用其 `Clone` 实现。备选项保持原有顺序，每个概率也保留其权重。如果克隆体包含指向源值的引用，请在使用结果期间保持源值存活。`prob_bind` 将每个外层权重与对应内层结果的权重相乘。`writer_bind` 按先后顺序合并先前的输出与回调的输出。

## 4. Ludics——交互式证明结构 {#4-ludics-interactive-proof-structure}

`core.action` 提供了一个 **ludics** 层（Girard 的基于交互的证明论），将*博弈（games）*作为一等对象暴露出来：

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};

// 两个轨迹点（locus）以及生产性检查所遍历的共递归调用点。
public type LazyDesign is {
    source_locus: Text,
    target_locus: Text,
    corec_calls:  List<CorecursiveCall>,
};
```

`core.action.ludics_lazy` 中的两种有界深度判定结果：

| 判定结果 | 变体与含义 |
|---------|--------------------|
| `CutElimVerdict` | `Normalised { steps_taken: Int }` / `DepthExceeded` / `NotBisimilar` —— `bounded_cut_elim` 的结果（默认深度 `CUT_ELIM_DEFAULT_DEPTH = 1000`）。 |
| `OrthogonalityVerdict` | `Orthogonal` / `NonOrthogonal` / `DepthBoundReached` —— `orthogonal` 的结果。 |

ludics 层由 `coherent` 验证策略（[渐进验证](../verification/gradual-verification.md)）用于识别 α/ε 双向博弈。

## 5. 规范化（Gauge canonicalisation）——余单位见证 {#5-gauge-canonicalisation-the-counit-witness}

规范化会将每一段连续的 `EpsilonObserve` 步骤替换为单次观测，并保留其余原语的顺序。空施行会变成其原始阐述对应的零秩恒等施行。非空施行则保留其激活秩和阐述。

`gauge_equivalent` 比较两个规范形式的激活秩和有序原语序列。使用 `activation_rank()` 读取激活秩，使用 `step_count()` 读取长度，并使用 `step(index)` 读取单个原语。索引从零开始；超出序列范围的索引返回 `Maybe.None`。

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
public fn is_canonical(e: Enactment) -> Bool;
public fn canonical_size(e: Enactment) -> Int;
public fn canonicalise_idempotent(e: Enactment) -> Bool;
```

审计门控 `verum audit --round-trip` 会遍历每条定理的 α ⊣ ε 往返过程，并报告其规范等价类成员资格。

## 6. AuditVerdict、ConsistencyReport 与 CoherenceMonitor {#6-auditverdict-consistencyreport-and-coherencemonitor}

`core.action.verify` 暴露 DC 侧的*审计*层：

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

// 两者均限定在单个 epsilon 范围内，且只做计数而不收集列表。
public type ConsistencyReport is {
    epsilon:          Text,
    declared_count:   Int,
    consistent_count: Int,
    divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,   // 第一个一致的施行
    consistent:     Int,
    divergent:      Int,
};

public fn verify_epsilon(declared: Primitive, observed: Enactment)
    -> AuditVerdict;
public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>)
    -> ConsistencyReport;
public fn monitor_new(epsilon: Primitive) -> CoherenceMonitor;
public fn monitor_observe(m: &mut CoherenceMonitor, e: Enactment) -> Bool;
public fn monitor_report(m: &CoherenceMonitor) -> ConsistencyReport;
public fn monitor_is_coherent(m: &CoherenceMonitor) -> Bool;
```

这两个类型都不会跨原语聚合：每份报告都针对单个 ε（记录在其自身的 `epsilon` 字段中），各项计数是 `Int` 而不是按原语或按框架统计的列表。这里没有 `gauge_violations` 列表——发生分歧时会递增 `divergent_count`，而保留下来的施行是 `representative`，即用来评判其余施行的第一个一致施行。

## 7. 交叉引用 {#7-cross-references}

- [验证 → actic-dual](../verification/actic-dual.md) —— 对偶定理。
- [验证 → gradual-verification](../verification/gradual-verification.md) —— 消费 `core.action` 的 `coherent_static` / `coherent_runtime` / `coherent` 策略。
- [工具链 → CLI](../tooling/cli.md#audit-subcommands) —— `--epsilon` 与 `--coherent` 审计门控。
- [验证 → coherence](../verification/coherence.md) —— 操作一致性层。
- [标准库 → math](./math.md) —— AC 侧的配套模块（施行所指向的*对象*）。
