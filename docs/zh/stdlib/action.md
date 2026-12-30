---
sidebar_position: 25
title: "core.action — DC 侧 Diakrisis 施行"
description: "AC/OC 对偶中以依赖为中心（DC）的一半：ε-原语、阐述、施行、规范化（gauge canonicalisation）、Kleisli 单子、有界交互博弈逻辑与相干性监控。"
status: partial
status_detail: "core.action 的全部 9 个子模块（primitives、articulation、enactments、gauge、verify、effects、ludics、ludics_lazy 以及七个单子测试套件：candidates、exception、nondeterm、probability、pure、quantum、writer）均已通过解释器一致性测试；gauge 与 verify 同时具备原生 LLVM 验证证据。monads/io 与 monads/reader_state 仍受阻于函数指针效应约束。"
slug: "/zh/docs/stdlib/action"
locale: "zh"
canonicalId: "stdlib/action"
canonicalSha256: "bd9f2b03483f3c60"
---

# `core.action` — DC 侧 Diakrisis 施行 {#core-action-the-dc-side-diakrisis-enactments}

`core.action` 是 Verum AC/OC 对偶中**以依赖为中心（Dependency-Centric, DC）**的一半。[`core.math`](/zh/docs/stdlib/math) 定义的是*对象* —— 阐述（articulation）、定理与数学结构 —— 而 `core.action` 定义的是*动作*：即记录实际施行了哪些 ε-原语、施行如何在规范（gauge）意义下组合与规范化、Kleisli 单子族如何分类并发相干性，以及有界交互博弈逻辑（ludics）交互如何判定正交性。

- **Ring 层级：** 位于 `core/rings.toml` 的 Ring 3（`runtime`）。
- **挂载路径：** `core.action`（包含子模块 `primitives`、`articulation`、`enactments`、`gauge`、`verify`、`effects`、`ludics`、`ludics_lazy` 与 `monads`）。
- **何时选择 `core.action` 而非替代方案：** 使用 `core.action` 处理操作性施行记录、规范等价性、ε-原语审计、Kleisli 单子定律模型以及交互博弈逻辑切消去（cut-elimination）。如需应用程序依赖注入，请使用 [`core.context`](/zh/docs/stdlib/context)；如需日常容器与错误处理，请使用 [`core.base`](/zh/docs/stdlib/base) 中的 `List`、`Maybe` 和 `Result`。

AC/OC 对偶的两半通过 Diakrisis 定理 108.T（AC/OC Morita 对偶）连接起来：每条 `Articulation` α 都有一个规范的语法自施行 `epsilon(α)`，而每个 `Enactment` 都携带一条由 `alpha_of(e)` 恢复的唯一 `Articulation`。`α ⊣ ε` 的单位恒等式直接成立，而余单位恒等式则在 `core.action.gauge` 的规范化意义下给出见证。

关于概念背景，请参阅[验证 → actic-dual](/zh/docs/verification/actic-dual)。

## 选择 `core.action` 子模块 {#choosing-an-action-submodule}

| 目标 | 推荐入口 | 核心类型与入口点 |
|---|---|---|
| 记录 ε-原语、组合施行并验证规范相干性 | `primitives`、`articulation`、`enactments`、`gauge`、`verify` | `Primitive`、`Articulation`、`Enactment`、`canonicalise`、`gauge_equivalent`、`CoherenceMonitor`、`ConsistencyReport` |
| 分类效应交换律与 Kleisli 单子定律 | `effects`、`monads` | `EffectMonad`、`StrongMonad`、`Commutative`、`EffectKind`，具体模型 `Pure`/`Reader`/`Writer`/`State`/`Io` |
| 检查有界 Girard 风格交互博弈逻辑正交性与切消去 | `ludics`、`ludics_lazy` | `Locus`、`Design`、`LazyDesign`、`bounded_cut_elim`、`OrthogonalityVerdict` |
| 日常应用依赖注入或错误处理（非 Diakrisis 记录） | [`core.context`](./context.md) / [`core.base`](./base.md) | `using [...]` / `provide`、`Maybe<T>`、`Result<T, E>` |

## 模块概览 {#module-overview}

| 子模块 | 职责 |
| --- | --- |
| `core.action.primitives` | 八个 ε-原语（`Primitive`）、规范文本标签以及六个分类谓词 |
| `core.action.articulation` | `Articulation` 记录、原始 Actic 构造函数、结构相等性与格式化 |
| `core.action.enactments` | `Enactment` 组合（`compose`、`enact_then`、`enact_par`）、激活模态、自创生（autopoiesis）以及 `α ⊣ ε` 伴随算子 |
| `core.action.gauge` | 规范化（`canonicalise`）、等价性测试（`gauge_equivalent`）以及幂等性谓词 |
| `core.action.verify` | 审计裁定（`AuditVerdict`）、批量 `gauge_consistency` 与流式 `CoherenceMonitor` |
| `core.action.effects` | Kleisli 单子协议（`EffectMonad`、`StrongMonad`、`Commutative`）、`EffectKind`、`EffectEpsilon` 与交换律定理 |
| `core.action.ludics` | Girard 风格的交互博弈逻辑协议（`Locus`、`Design`、`Dessein`）、有界切消去门禁与正交性定理 |
| `core.action.ludics_lazy` | 余归纳 `LazyDesign`、`CUT_ELIM_DEFAULT_DEPTH`、`bounded_cut_elim` 与三值 `OrthogonalityVerdict` |
| `core.action.monads` | 具体的强单子（`Pure`、`Reader`、`Writer`、`State`、`Probability`、`Quantum`、`Exception`、`Nondeterm`、`Io`）及其一阶定律模型 |

## 快速开始 {#quick-start}

```verum
mount core.action.primitives.{Primitive};
mount core.action.articulation.{articulation_new};
mount core.action.enactments.{
    alpha_epsilon_alpha_roundtrip,
    compose,
    epsilon,
    is_adjoint,
    primitive_enact,
};
mount core.action.gauge.{canonicalise, gauge_equivalent};
mount core.action.verify.{monitor_is_coherent, monitor_new, monitor_observe, monitor_report};

fn main() {
    // 1. 见证 α ⊣ ε 伴随往返
    let alpha = articulation_new("lurie_htt", "HTT 6.2.2.7", "descent");
    let self_enacted = epsilon(alpha.clone());
    assert(is_adjoint(alpha.clone(), self_enacted));
    assert(alpha_epsilon_alpha_roundtrip(alpha));

    // 2. 组合原语施行并规范化连续的观测步骤
    let obs_twice = compose(
        primitive_enact(Primitive.EpsilonObserve),
        primitive_enact(Primitive.EpsilonObserve),
    );
    let obs_once = primitive_enact(Primitive.EpsilonObserve);
    assert(gauge_equivalent(obs_twice.clone(), obs_once.clone()));
    assert_eq(canonicalise(obs_twice.clone()).step_count(), 1);

    // 3. 在施行流上追踪规范相干性
    let mut mon = monitor_new(Primitive.EpsilonObserve);
    assert(monitor_observe(&mut mon, obs_twice));
    assert(monitor_observe(&mut mon, obs_once));
    assert(monitor_is_coherent(&mon));
    assert_eq(monitor_report(&mon).consistent_count, 2);
}
```

## 1. 原语与阐述 {#1-primitives-and-articulations}

### `core.action.primitives` {#core-action-primitives}

DC 侧识别八个 ε-原语 —— 七个规范的 Diakrisis Actic 原语，加上用于本体分类任务（包含关系、实例检查和分类体系遍历）的 `EpsilonClassify`。每个变体都带有 `Epsilon` 前缀，且必须在穷尽的 `match` 中处理：

```verum
@derive(Clone)
public type Primitive is
    EpsilonMath
  | EpsilonCompute
  | EpsilonObserve
  | EpsilonProve
  | EpsilonDecide
  | EpsilonTranslate
  | EpsilonConstruct
  | EpsilonClassify;
```

`Primitive` 实现了 `Clone`、`Copy`、`PartialEq`、`Eq`、`Display`（渲染来自 `primitive_as_text` 的规范 ε-标签）和 `Debug`（渲染变体名）。

| 变体 | `primitive_as_text` | 返回 `true` 的分类谓词 | 职责 |
| --- | --- | --- | --- |
| `Primitive.EpsilonMath` | `"ε_math"` | `is_constructive` | 阐述数学命题 |
| `Primitive.EpsilonCompute` | `"ε_compute"` | `is_constructive` | 执行计算 |
| `Primitive.EpsilonObserve` | `"ε_observe"` | `is_observational` | 记录观测 |
| `Primitive.EpsilonProve` | `"ε_prove"` | `is_proof_producing` | 构造证明 |
| `Primitive.EpsilonDecide` | `"ε_decide"` | `is_decision_point` | 执行算法决策 |
| `Primitive.EpsilonTranslate` | `"ε_translate"` | `is_translation` | 在表示之间映射 |
| `Primitive.EpsilonConstruct` | `"ε_construct"` | `is_constructive` | 构建显式见证 |
| `Primitive.EpsilonClassify` | `"ε_classify"` | `is_classification` | 在本体或分类体系中分类 |

| 函数 | 签名 | 行为 |
| --- | --- | --- |
| `primitive_as_text` | `fn(e: Primitive) -> Text` | 规范的 Unicode ε-标签（`"ε_math"`、`"ε_compute"`……） |
| `is_observational` | `fn(e: Primitive) -> Bool` | 仅对 `EpsilonObserve` 为 `true` |
| `is_constructive` | `fn(e: Primitive) -> Bool` | 对 `EpsilonConstruct`、`EpsilonMath` 和 `EpsilonCompute` 为 `true` |
| `is_proof_producing` | `fn(e: Primitive) -> Bool` | 仅对 `EpsilonProve` 为 `true` |
| `is_decision_point` | `fn(e: Primitive) -> Bool` | 仅对 `EpsilonDecide` 为 `true` |
| `is_translation` | `fn(e: Primitive) -> Bool` | 仅对 `EpsilonTranslate` 为 `true` |
| `is_classification` | `fn(e: Primitive) -> Bool` | 仅对 `EpsilonClassify` 为 `true` |
| `primitive_eq` | `fn(a: Primitive, b: Primitive) -> Bool` | 通过比较规范 ε-标签判定相等 |

CLI 审计门禁 `verum audit --epsilon` 按原语分组枚举每一个 `@enact(epsilon = ...)` 标记 —— 这是 `--framework-axioms` 在 DC 侧的对应工具。

### `core.action.articulation` {#core-action-articulation}

`Articulation` 是框架公理或 Actic 原语在运行时的语法投影，将框架名称、引文和谱系配对。它实现了 `Clone`、`PartialEq`、`Eq`、`Hash`、`Display`（渲染为 `"<framework>:<lineage>"`）和 `Debug`。

```verum
@derive(Clone)
public type Articulation is {
    public framework: Text,
    public citation:  Text,
    public lineage:   Text,
};
```

| 函数 | 签名 | 行为 |
| --- | --- | --- |
| `articulation_new` | `fn(framework: Text, citation: Text, lineage: Text) -> Articulation` | 直接构造一条阐述 |
| `raw_actic_articulation` | `fn() -> Articulation` | 用于裸施行的中性 Actic 阐述（`framework: "actic.raw"`，`lineage: "actic.raw"`） |
| `primitive_articulation` | `fn(p: Primitive) -> Articulation` | `lineage` 为 `primitive_as_text(p)` 的原始 Actic 阐述 |
| `articulation_eq` | `fn(a: Articulation, b: Articulation) -> Bool` | 跨越 `framework`、`citation` 与 `lineage` 的逐字段结构相等性 |
| `articulation_as_text` | `fn(a: Articulation) -> Text` | 渲染为 `"<framework>:<lineage>"` |
| `is_raw_actic` | `fn(a: Articulation) -> Bool` | 当且仅当 `a.framework == "actic.raw"` 时为 `true` |

## 2. 施行与 α ⊣ ε 伴随 {#2-enactments-and-the-α-ε-adjunction}

`core.action.enactments` 定义了 `Enactment`、其组合与激活算子、自创生闭包以及 `α ⊣ ε` 伴随见证。`Enactment` 实现了 `Clone`、`PartialEq`、`Eq`、`Display` 和 `Debug`。

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### `Enactment` 上的方法 {#methods-on-enactment}

| 方法 | 签名 | 行为 |
| --- | --- | --- |
| `step_count` | `fn(&self) -> Int` | `steps` 中已记录的原语数量 |
| `step` | `fn(&self, index: Int) -> Maybe<Primitive>` | 从零开始索引的原语访问器；越界时返回 `Maybe.None` |
| `activation_rank` | `fn(&self) -> Int` | 当前激活阶数 |

### 构造函数、组合、激活与伴随 {#constructors-composition-activation-and-adjunction}

| 项 | 签名 | 语义 |
| --- | --- | --- |
| `primitive_enact` | `fn(e: Primitive) -> Enactment` | 阶数为 `0`、携带 `primitive_articulation(e)` 的单步施行 |
| `identity_enact` | `fn() -> Enactment` | 空施行（`name: "id_ε"`，阶数 `0`，`raw_actic_articulation()`） |
| `compose` | `fn(a: Enactment, b: Enactment) -> Enactment` | 顺序组合（`"a ∘ b"`）：拼接 `steps`，取 `activation_rank` 的 `max`，并按下方吸收规则解析 `articulation` |
| `enact_then` | `fn(a: Enactment, b: Enactment) -> Enactment` | `compose` 的 Diakrisis 拼写别名 |
| `enact_par` | `fn(a: Enactment, b: Enactment) -> Enactment` | 并行组合（`"a ∥ b"`）：当前将步骤、阶数与阐述委托给 `compose`，同时在 `name` 中保留并行语义意图 |
| `activation` | `fn(e: Enactment) -> Enactment` | 将 `activation_rank` 递增 `1` |
| `activate` | `fn(e: Enactment) -> Enactment` | `activation` 的别名 |
| `activation_iterate` | `fn(e: Enactment, k: Int) -> Enactment` | 将 `activation_rank` 增加 `k`；当 `k <= 0` 时原封不动返回 `e.clone()` |
| `activate_n` | `fn(e: Enactment, n: Int) -> Enactment` | `activation_iterate` 的别名 |
| `AUTOPOIETIC_THRESHOLD` | `public let AUTOPOIETIC_THRESHOLD: Int = 64` | 自创生闭包所需的最低 `activation_rank` |
| `is_autopoietic` | `fn(e: Enactment) -> Bool` | 当且仅当 `e.activation_rank >= AUTOPOIETIC_THRESHOLD` 时为 `true` |
| `autopoiesis` | `fn(e: Enactment) -> Enactment` | 若 `is_autopoietic(e)` 成立，返回 `e` 的规范化范式；否则原样返回 `e` |
| `epsilon` | `fn(alpha: Articulation) -> Enactment` | 语法自施行 `ε(α)`，具有空 `steps`、阶数 `0` 以及 `articulation: alpha` |
| `alpha_of` | `fn(e: Enactment) -> Articulation` | 返回 `e.articulation` 的左伴随 |
| `is_adjoint` | `fn(alpha: Articulation, e: Enactment) -> Bool` | 单位/余单位见证：当且仅当 `articulation_eq(alpha, alpha_of(e))` 时为 `true` |
| `alpha_epsilon_alpha_roundtrip` | `fn(alpha: Articulation) -> Bool` | 检查 `articulation_eq(alpha, alpha_of(epsilon(alpha)))` |
| `epsilon_alpha_epsilon_roundtrip_for_auto_induced` | `fn(e: Enactment) -> Bool` | 检查 `e` 在 `activation_rank` 与 `articulation` 上是否匹配 `epsilon(alpha_of(e))` |

**`compose` 与 `enact_par` 中的阐述吸收：** 若任一操作数携带原始 Actic 阐述（`is_raw_actic`），则已阐述的一方胜出。若双方携带相同的非原始阐述，则保留该阐述。若双方携带不同的非原始阐述，组合后的施行会重置为 `raw_actic_articulation()` 以标记跨阐述不匹配。

## 3. Kleisli 单子目录（`core.action.effects`） {#3-kleisli-monad-catalogue-core-action-effects}

:::note{title="Kleisli 单子与计算属性的区别"}
Verum **没有**代数效应（algebraic effects）；编译器通过**计算属性**（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`）追踪编译期副作用。`core.action.effects` 是来自 Diakrisis 定理 17.T1 与推论 17.C2 的范畴论 Kleisli 单子目录，按张量交换律和 ε-坐标对单子族进行分类，以支持 `@verify(coherent)` 推理。
:::

### 单子协议 {#monad-protocols}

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

### 运行时分类器类型与函数 {#runtime-classifier-types-and-functions}

`EffectKind` 枚举了八个标准单子族，并实现了 `Clone`、`Copy`、`PartialEq`、`Eq`、`Display` 和 `Debug`。`EffectEpsilon` 将其结构性 Diakrisis ε-坐标分桶为 `EpsZero`、`EpsOmega` 或 `EpsOmegaPlusOne`。

| `EffectKind` 变体 | `effect_kind_name` | `Display` | `is_commutative_effect` | `effect_epsilon` | `effect_epsilon_coord` |
| --- | --- | --- | --- | --- | --- |
| `EffectKind.PureEffect` | `"Pure"` | `"pure"` | `true` | `EffectEpsilon.EpsZero` | `"0"` |
| `EffectKind.ReaderEffect` | `"Reader"` | `"reader"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.WriterEffect` | `"Writer"` | `"writer"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ProbabilityEffect` | `"Probability"` | `"probability"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ListEffect` | `"List"` | `"list"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.StateEffect` | `"State"` | `"state"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.ExceptionEffect` | `"Exception"` | `"exception"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.IoEffect` | `"Io"` | `"io"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |

| 函数 | 签名 | 行为 |
| --- | --- | --- |
| `is_commutative_effect` | `fn(kind: EffectKind) -> Bool` | 对五个可交换族为 `true`；对 `StateEffect`、`ExceptionEffect` 和 `IoEffect` 为 `false` |
| `effect_epsilon` | `fn(kind: EffectKind) -> EffectEpsilon` | 结构性 ε-坐标桶 |
| `effect_epsilon_coord` | `fn(kind: EffectKind) -> Text` | Unicode 字符串渲染（`"0"`、`"ω"`、`"ω + 1"`） |
| `effect_kind_name` | `fn(kind: EffectKind) -> Text` | 用于审计和 JSON-RPC 输出的规范首字母大写名称 |
| `parallel_pair_coherent` | `fn(k1: EffectKind, k2: EffectKind) -> Bool` | 当且仅当 `k1` 和 `k2` 均可交换时为 `true` |
| `parallel_coherent` | `fn(kinds: List<EffectKind>) -> Bool` | 当且仅当每个元素都满足 `is_commutative_effect` 时为 `true`（空列表返回 `true`） |

### 已证分类定理 {#proved-classification-theorems}

所有按族分类的命题以及成对并发相干性推论均针对 `is_commutative_effect` 和 `effect_epsilon` 通过结构化方式证明（`proof by auto`），并带有 `@framework(diakrisis, ...)` 标注：

- `effect_pure_is_commutative`（`PureEffect`：可交换，`EpsZero`）
- `effect_reader_is_commutative`（`ReaderEffect`：可交换，`EpsOmega`）
- `effect_writer_commutative_iff_monoid_commutative`（`WriterEffect`：可交换，`EpsOmega`）
- `effect_probability_is_commutative`（`ProbabilityEffect`：可交换，`EpsOmega`）
- `effect_list_is_commutative`（`ListEffect`：可交换，`EpsOmega`）
- `effect_state_is_not_commutative`（`StateEffect`：不可交换，`EpsOmegaPlusOne`）
- `effect_exception_is_not_commutative`（`ExceptionEffect`：不可交换，`EpsOmegaPlusOne`）
- `effect_io_is_not_commutative`（`IoEffect`：不可交换，`EpsOmegaPlusOne`）
- `concurrent_coherence_under_commutativity`（任意可交换对的对称 `parallel_pair_coherent`）

## 4. 具体强单子（`core.action.monads`） {#4-concrete-strong-monads-core-action-monads}

`core.action.monads` 为目录中的每个单子族以及 `Quantum<A>` 提供了具体数据类型、独立的 Kleisli 组合子以及附带已证单子定律定理（`proof by auto`）的可判定一阶定律模型。

### 具体单子参考 {#concrete-monad-reference}

| 子模块 | 类型与表示 | 可交换 / ν | 独立组合子 | 一阶定律模型与已证定理 |
| --- | --- | --- | --- | --- |
| `monads.pure` | `Pure<A> is Identity(A)` | 是 / `0` | `pure_unit`、`pure_bind`、`pure_strength`、`pure_extract`、`pure_eq` | `PureInt`（`pure_int_unit`、`pure_int_extract`、`pure_int_bind_add`）；`pure_left_identity`、`pure_right_identity`、`pure_associativity`、`pure_commutativity` |
| `monads.reader` | `Reader<R, A> is { run: async fn(R) -> A }` | 是 / `ω` | `reader_unit`、`reader_ask`、`reader_bind`、`reader_strength`、`reader_run`、`reader_local` | `ReaderAffine`（`reader_affine_unit`、`reader_affine_run`、`reader_affine_bind`）；`reader_left_identity`、`reader_right_identity`、`reader_associativity`、`reader_commutativity` |
| `monads.writer` | `Writer<W, A> is { public value: A, public output: W }` | 当 `W` 可交换时 / `ω` | `writer_unit`、`writer_tell`、`writer_bind`、`writer_strength`、`writer_run`、`writer_censor` | `WriterInt`（`writer_int_unit`、`writer_int_bind`）；`writer_left_identity`、`writer_right_identity`、`writer_associativity`、`writer_commutativity_iff_monoid_commutative` |
| `monads.state` | `State<S, A> is { run: async fn(S) -> (A, S) }` | 否 / `ω + 1` | `state_unit`、`state_get`、`state_put`、`state_modify`、`state_bind`、`state_strength`、`state_run`、`state_eval`、`state_exec` | `StateRes`（`state_unit_m`、`state_get_m`、`state_put_m`、`state_bind_shift`）；`state_left_identity`、`state_right_identity`、`state_associativity`、`state_is_not_commutative`、`state_requires_sync_under_parallel` |
| `monads.probability` | `Probability<A> is { support: List<(A, Float)> }` | 是 / `ω` | `prob_unit`、`prob_bernoulli`、`prob_bind`、`prob_strength`、`prob_total_weight`、`prob_float_eq` | 整数基点代数（`prob_unit_weight_bps`、`prob_product_weight_bps`、`prob_mass_mul`）；`prob_left_identity`、`prob_right_identity`、`prob_associativity`、`prob_commutativity`、`prob_normalisation_invariant` |
| `monads.quantum` | `Quantum<A> is { state_tag: Text, value: A }` | 仅测量前 / `ω` 或 `ω + 1` | `quantum_unit`、`quantum_bind`、`quantum_strength` | `QuantumState`（`q_unit_m`、`q_bind_shift`、`q_project_zero`、`q_dagger_m`）；`quantum_left_identity`、`quantum_right_identity`、`quantum_associativity`、`quantum_tensor_commutativity`、`quantum_sequential_non_commutativity`、`quantum_dagger_compact_structure`、`quantum_cptp_factorisation` |
| `monads.exception` | `Exception<E, A> is Throw(E) \| Done(A)` | 否 / `ω + 1` | `exception_unit`、`exception_throw`、`exception_bind`、`exception_strength`、`exception_catch`、`exception_map_err`、`exception_is_done`、`exception_is_throw`、`exception_eq` | `ExcModel`（`exc_unit_m`、`exc_throw_m`、`exc_bind_m`、`exc_catch_m`）；`exception_left_identity`、`exception_right_identity`、`exception_associativity`、`exception_is_not_commutative`、`exception_catch_throw`、`exception_catch_done` |
| `monads.nondeterm` | `Nondeterm<A> is { candidates: List<A> }` | 是（多重集） / `ω` | `nondeterm_unit`、`nondeterm_zero`、`nondeterm_bind`、`nondeterm_strength`、`nondeterm_combine`、`nondeterm_from_list`、`nondeterm_to_list`、`nondeterm_count`、`nondeterm_is_empty`、`nondeterm_guard`、`nondeterm_map`、`nondeterm_count_eq` | 基数模型（`nd_unit_count`、`nd_zero_count`、`nd_bind_count`、`nd_combine_count`）；`nondeterm_left_identity`、`nondeterm_right_identity`、`nondeterm_associativity`、`nondeterm_left_zero`、`nondeterm_combine_zero_left`、`nondeterm_combine_zero_right`、`nondeterm_is_commutative` |
| `monads.io` | `Io<A> is { thunk: async fn() -> A }` | 否 / `ω + 1` | `io_unit`、`io_bind`、`io_strength`、`io_map`、`io_then`、`io_defer`、`io_run`、`io_from_thunk` | `IoTraceModel`（`io_unit_m`、`io_emit_m`、`io_seq_m`）；`io_left_identity`、`io_right_identity`、`io_associativity`、`io_is_not_commutative`、`io_then_is_bind_discard` |

### 示例：使用 `State<S, A>` 串联状态 {#example-threading-state-with-state}

`state_run` 返回计算得到的值以及最终状态。在此示例中，`state_modify` 将输入加二，而 `state_bind` 将更新后的状态传递给 `state_get`。调用 `value_and_state(18)` 返回 `(20, 20)`。

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

### 借用、克隆与排序语义 {#borrowing-cloning-and-ordering-semantics}

- `state_get` 通过其 `Clone` 实现复制传入值。克隆体可以携带已存储在该值中的共享引用。返回指向状态内联字段的引用将超出调用生命周期，因此会被拒绝。如果将同一个局部计算两次传递给 `state_run`，第二次调用可能会报告潜在的写入冲突；对于可复制的计算，请在第一次调用前绑定其第二个副本。
- `nondeterm_map(m, f)` 为每个候选项调用一次 `f` 并保留它们的顺序。`nondeterm_bind(m, f)` 按相同顺序拼接每次调用返回的备选项，空备选项不贡献任何值。两者均从具名函数或闭包推导可调用对象类型。从输入或捕获中返回的引用必须比存储它的结果存活更久。
- `nondeterm_strength` 与 `prob_strength` 借用其共享输入（`&A`）并为每个备选项调用其 `Clone` 实现，保留候选项顺序与概率权重。如果克隆体借用了其源对象，请在使用结果期间保持源对象存活。
- `prob_bind` 将每个外层权重乘以对应内层结果的权重，而不合并重复值。`prob_bernoulli(p)` 将 `p` 钳制在 `[0.0, 1.0]`。
- `writer_bind(m, f, combine)` 将先前的输出作为第一个参数传给 `combine`，将回调的输出作为第二个参数。

## 5. 交互博弈逻辑与有界惰性切消去 {#5-ludics-and-bounded-lazy-cut-elimination}

`core.action` 提供了两部分构成的 **ludics**（Girard 基于交互的证明语义）层，供 `coherent` 验证策略使用（参见[渐进式验证](/zh/docs/verification/gradual-verification)）。

### 协议接口（`core.action.ludics`） {#protocol-surface-core-action-ludics}

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};
```

| 项 | 签名 / 种类 | 语义 |
| --- | --- | --- |
| `cut_elim_admits_normal_form_at` | `fn<D: Design>(d: &D, depth_budget: Int{>= 0}) -> Bool` | 检查设计上的正预算与位点（locus）极性 |
| `ludics_budget_admits` | `fn(depth_budget: Int{>= 0}) -> Bool` | `depth_budget > 0` |
| `ludics_pair_orthogonal` | `fn(left_ok: Bool, right_ok: Bool) -> Bool` | 两个设计切消去门禁的合取 |
| `designs_orthogonal_at` | `fn<D: Design>(d1: &D, d2: &D, depth_budget: Int{>= 0}) -> Bool` | 对两个设计应用 `cut_elim_admits_normal_form_at` |
| `cut_elim_normal_form_exists` | 已证 `theorem` | 带有 `steps_used <= depth_budget` 的正预算允许归约 |
| `cut_elim_commutes_with_composition` | 已证 `theorem` | 正预算在保持可采纳性的同时按加法组合 |
| `orthogonal_iff_cut_succeeds` | 已证 `theorem` | 左右正预算蕴含 `ludics_pair_orthogonal` |
| `ludics_perf_equivalence` | 已证 `theorem` | 极性对偶具有对合性 |
| `ludics_lazy_evaluation_required` | 已证 `theorem` | 惰性余不动点（cofix）模式排除及早求值 |

### 有界惰性切消去（`core.action.ludics_lazy`） {#bounded-lazy-cut-elimination-core-action-ludicslazy}

由于交互博弈逻辑设计可能无限分支，`core.action.ludics_lazy` 通过来自 `core.base.coinductive` 的观测迹与生产率见证来惰性地表示策略。

```verum
@derive(Clone)
public type LazyDesign is {
    public source_locus: Text,
    public target_locus: Text,
    public corec_calls:  List<CorecursiveCall>,
};

public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000;

@derive(Clone)
public type CutElimVerdict is
    | Normalised { public steps_taken: Int }
    | DepthExceeded
    | NotBisimilar;

@derive(Clone)
public type OrthogonalityVerdict is
    | Orthogonal
    | NonOrthogonal
    | DepthBoundReached;
```

`CutElimVerdict` 实现了 `Clone`、`PartialEq`、`Eq`、`Display`（`"normalised after <N> steps"`、`"depth-exceeded"`、`"not-bisimilar"`）和 `Debug`。`OrthogonalityVerdict` 实现了 `Clone`、`Copy`、`PartialEq`、`Eq`、`Display`（`"orthogonal"`、`"non-orthogonal"`、`"depth-bound-reached"`）和 `Debug`。

| 项 | 签名 | 语义 |
| --- | --- | --- |
| `lazy_design` | `fn(source_locus: Text, target_locus: Text, corec_calls: List<CorecursiveCall>) -> LazyDesign` | 构造惰性交互博弈逻辑设计 |
| `lazy_design_is_productive` | `fn(d: LazyDesign) -> Bool` | 通过 `core.base.coinductive.check_productivity` 检查 `corec_calls` 的受保护性 |
| `CUT_ELIM_DEFAULT_DEPTH` | `public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000` | 默认有界归约深度 |
| `bounded_cut_elim` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> CutElimVerdict` | 受生产率门控的切消去：若任一设计不具生产率则立即返回 `DepthExceeded`；否则运行 `bisimilar_up_to(trace1, trace2, depth_bound)` |
| `orthogonal` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> OrthogonalityVerdict` | 将 `Normalised` 映射为 `Orthogonal`，`NotBisimilar` 映射为 `NonOrthogonal`，`DepthExceeded` 映射为 `DepthBoundReached` |
| `verdict_is_decided` | `fn(v: OrthogonalityVerdict) -> Bool` | 对 `Orthogonal` 与 `NonOrthogonal` 为 `true`；对 `DepthBoundReached` 为 `false` |
| `verdict_is_depth_bound` | `fn(v: OrthogonalityVerdict) -> Bool` | 仅对 `DepthBoundReached` 为 `true` |

`core.action.ludics_lazy` 中的已证定理（`proof by auto`）：`bounded_cut_elim_sound`、`depth_bound_reached_distinct_from_non_orthogonal` 与 `productivity_gate_necessary`。

## 6. 规范化（`core.action.gauge`） {#6-gauge-canonicalisation-core-action-gauge}

规范化会将每一段连续的 `EpsilonObserve` 步骤折叠为单次观测，并保留所有其他原语的顺序。空施行会化为原始阐述对应的零阶恒等施行（`name: "id_ε"`）；非空施行保留其激活阶数和阐述，且 `name` 为 `"ε_canonical"`。

`gauge_equivalent` 比较两种规范形式的激活阶数与有序原语序列。使用 `activation_rank()` 读取阶数，使用 `step_count()` 读取长度，使用 `step(index)` 读取单个原语（从零开始索引；越界返回 `Maybe.None`）。

| 函数 | 签名 | 语义 |
| --- | --- | --- |
| `canonicalise` | `fn(e: Enactment) -> Enactment` | 将 `e` 归约为其规范范式 |
| `gauge_equivalent` | `fn(a: Enactment, b: Enactment) -> Bool` | 当且仅当 `canonicalise(a)` 与 `canonicalise(b)` 具有相同的阶数和原语序列时为 `true` |
| `canonical_size` | `fn(e: Enactment) -> Int` | `canonicalise(e)` 的步骤数 |
| `is_canonical` | `fn(e: Enactment) -> Bool` | 当且仅当 `e` 的阶数和步骤序列已等于其规范形式时为 `true` |
| `canonicalise_idempotent` | `fn(e: Enactment) -> Bool` | 运行时检查 `canonicalise(canonicalise(e))` 是否匹配 `canonicalise(e)` |

审计门禁 `verum audit --round-trip` 遍历每条定理的 `α ⊣ ε` 往返并报告规范等价类成员资格。

## 7. 审计裁定与相干性监控（`core.action.verify`） {#7-audit-verdicts-and-coherence-monitoring-core-action-verify}

`core.action.verify` 提供单施行 ε-检查、批量规范一致性报告以及流式 `CoherenceMonitor`。

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

public type ConsistencyReport is {
    public epsilon:          Text,
    public declared_count:   Int,
    public consistent_count: Int,
    public divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,
    consistent:     Int,
    divergent:      Int,
};
```

| 函数 | 签名 | 语义 |
| --- | --- | --- |
| `verdict_as_text` | `fn(v: AuditVerdict) -> Text` | 渲染为 `"consistent"`、`"too-weak"`、`"too-strong"` 或 `"gauge-mismatch"` |
| `verify_epsilon` | `fn(declared: Primitive, observed: Enactment) -> AuditVerdict` | 将 `observed` 规范化并对照 `declared` 校验（见下方规则） |
| `gauge_consistency` | `fn(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport` | 通过 `gauge_equivalent` 将 `observed` 中的每一项与规范化后的首项进行比较 |
| `autopoietic_flag` | `fn(e: Enactment) -> Bool` | 委托给 `is_autopoietic(e)` |
| `monitor_new` | `fn(epsilon: Primitive) -> CoherenceMonitor` | 创建一个 `representative: Maybe.None` 且计数为零的空监控器 |
| `monitor_observe` | `fn(m: &mut CoherenceMonitor, e: Enactment) -> Bool` | 首次观测以 `e` 作为 `representative` 种子并返回 `true`；后续观测累加 `consistent`（`true`）或 `divergent`（`false`） |
| `monitor_report` | `fn(m: &CoherenceMonitor) -> ConsistencyReport` | 将监控器状态快照导出为 `ConsistencyReport` |
| `monitor_is_coherent` | `fn(m: &CoherenceMonitor) -> Bool` | 当且仅当 `m.divergent == 0` 时为 `true`（为空时亦空泛地成立） |

**`verify_epsilon` 强制执行的规则：**

- `Primitive.EpsilonObserve`：若规范化后的施行中存在任何非观测步骤，则返回 `AuditVerdict.TooWeak`；否则返回 `Consistent`。
- `Primitive.EpsilonProve`：若没有任何步骤满足 `is_proof_producing`，则返回 `AuditVerdict.TooStrong`；否则返回 `Consistent`。
- `Primitive.EpsilonConstruct`：若规范化后的施行非空且不包含任何满足 `is_constructive` 的步骤，则返回 `AuditVerdict.TooStrong`；否则返回 `Consistent`。
- `EpsilonMath`、`EpsilonCompute`、`EpsilonDecide`、`EpsilonTranslate` 与 `EpsilonClassify`：返回 `AuditVerdict.Consistent`。

`ConsistencyReport` 与 `CoherenceMonitor` 均不跨多种原语聚合：它们各自限定在单个 `epsilon` 内，以 `Int` 字段统计一致和发散的施行数量，且仅保留第一条规范化后的施行作为 `representative`。

:::tip{title="避免与 verdict_as_text 重名冲突"}
`core.theory_interop.coord` 也为 `TranslationVerdict` 定义了一个名为 `verdict_as_text` 的公开函数。在同一文件中同时导入这两个模块时，请使用限定调用（`core.action.verify.verdict_as_text`）或仅导入您需要的变体。
:::

## 当前限制 {#current-limitations}

- **结构化并行组合：** `enact_par` 当前合并步骤与激活阶数的方式与 `compose` 完全相同；尚未实现区分交错或进程演算的规范化处理。
- **具体单子载体：** `Quantum<A>` 当前包装的是不透明的 `state_tag: Text` 与值载体 `A`，而非复数希尔伯特空间振幅向量、量子门或物理测量原语。`Probability<A>` 仅对有限离散支集建模（不支持连续分布；参考测度密度请参见 `core.math.giry`）。
- **一阶单子定律模型：** `core.action.monads.*` 中已证的单子定律定理是在可判定的一阶载体模型（`PureInt`、`ReaderAffine`、`WriterInt`、`StateRes`、基点质量、`QuantumState`、`ExcModel`、候选项计数、`IoTraceModel`）上解除的，而非高阶外延函数相等性。
- **有界交互博弈逻辑：** `core.action.ludics_lazy` 中的切消去与正交性作用于以 `depth_bound` 为上限的有限深度观测迹。当任一设计未通过生产率门控（`!lazy_design_is_productive(...)`）时，将返回 `DepthExceeded` / `DepthBoundReached`；在 `depth_bound` 深度内保持一致且具生产率的迹则返回 `Normalised { steps_taken: depth_bound }`（`Orthogonal`）。

## 状态 {#status}

| 子模块 | 状态 | 一致性套件 |
| --- | --- | --- |
| `primitives.vr` | **partial** | [core-tests/action/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/action/primitives) |
| `articulation.vr` | **partial** | [core-tests/action/articulation](https://github.com/verum-lang/verum/tree/main/core-tests/action/articulation) |
| `enactments.vr` | **partial** | [core-tests/action/enactments](https://github.com/verum-lang/verum/tree/main/core-tests/action/enactments) |
| `gauge.vr` | **partial** | [core-tests/action/gauge](https://github.com/verum-lang/verum/tree/main/core-tests/action/gauge) |
| `verify.vr` | **partial** | [core-tests/action/verify](https://github.com/verum-lang/verum/tree/main/core-tests/action/verify) |
| `effects.vr` | **partial** | [core-tests/action/effects](https://github.com/verum-lang/verum/tree/main/core-tests/action/effects) |
| `ludics.vr` | **partial** | [core-tests/action/ludics](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics) |
| `ludics_lazy.vr` | **partial** | [core-tests/action/ludics_lazy](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics_lazy) |
| `monads/` | **partial** | [core-tests/action/monads](https://github.com/verum-lang/verum/tree/main/core-tests/action/monads)（`candidates`、`exception`、`nondeterm`、`probability`、`pure`、`quantum` 与 `writer` 在解释器下通过；`io` 与 `reader_state` 仍未验证） |

## 另见 {#see-also}

- [验证 → actic-dual](/zh/docs/verification/actic-dual) — AC/OC 对偶定理。
- [验证 → gradual-verification](/zh/docs/verification/gradual-verification) — `coherent_static`、`coherent_runtime` 与 `coherent` 验证策略。
- [验证 → coherence](/zh/docs/verification/coherence) — 操作相干性保证。
- [工具链 → CLI](/zh/docs/tooling/cli#audit-subcommands) — `--epsilon`、`--round-trip` 与 `--coherent` 审计门禁。
- [Stdlib → math](/zh/docs/stdlib/math) — 施行所针对的对象所在的 OC 侧对应模块。
- [Stdlib → theory interop](/zh/docs/stdlib/theory-interop) — `oc_dc_bridge` 往返桥接与 MSFS 坐标。
