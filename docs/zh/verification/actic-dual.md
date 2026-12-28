---
sidebar_position: 19
title: "OC / DC 对偶标准库 (Actic)"
description: "Verum 文档：OC / DC 对偶标准库 (Actic)。"
locale: "zh"
canonicalId: "verification/actic-dual"
canonicalSha256: "07849019cb695f89"
slug: "/zh/docs/verification/actic-dual"
---

# 客体中心与依赖中心——对偶标准库 {#object-centric-vs-dependency-centric-the-dual-stdlib}

> 根据 Diakrisis 108.T（AC/OC Morita 对偶定理），每个表述（articulation）
> α 都具有一个典范践行（canonical enactment）ε(α)。Verum 将该对偶作为
> 一等标准库层提供：`core.math.*`（OC，表述）与
> `core.action.*`（DC，践行）。α ⊣ ε 伴随（adjunction）由
> `epsilon` / `alpha_of` 配对实现，其中单位恒等式（unit identity）由内核强制执行，
> 而余单位恒等式（counit identity）则在规范变换典范化（gauge canonicalisation）意义下得到见证。

---

## 1. 对偶概述 {#1-the-duality-briefly}

一个**数学理论**可以通过两种互补的方式来呈现：

- **客体中心（Object-centric, OC）**——*存在*什么：对象、态射、公理、论域。
- **依赖中心（Dependency-centric, DC）**——*完成*什么：实践活动、主体所采取的步骤、推导的操作记录。

经典证明助手（Coq、Lean、Agda、F\*、…）只提供 OC 这一侧：定理、类型、策略（tactic）。而 DC 这一侧——即针对哪个表述激活了哪个 ε-原语（math、compute、observe、prove、decide、translate、construct）的轨迹——则交由用户 / IDE / 工具链自行处理。Diakrisis 108.T（AC/OC Morita 对偶定理）表明这两侧在范畴论上是等价的：每个表述都会自动诱导出一个典范践行，而每个践行都承载着唯一的表述。

Verum 是首个将这一对偶的**两侧**都作为标准库内置的证明助手。DC 侧支持以下能力：

- 按函数粒度的 ε-坐标审计（`verum audit --epsilon`）。
- 按定理粒度的 MSFS 坐标 `(Framework, ν, τ)` 投影。
- 对推导链的哪一步激活了*哪个* ε-原语进行组合推理——这是纯 OC 系统无法提供的粒度。

---

## 2. 八个 ε-原语 {#2-the-eight-ε-primitives}

`core.action.primitives` 提供了七个典范的 Diakrisis 原语动作，外加用于本体分类与包含关系检查的目录扩展 `ε_classify`。这八个原语构成了 Actic 对偶的全部叶子节点：

| 原语 | 表层名称 | Diakrisis 意图 |
|---|---|---|
| `EpsilonMath` | `ε_math` | 纯数学推理（直觉主义，命题即类型）。 |
| `EpsilonCompute` | `ε_compute` | 全可计算函数求值。 |
| `EpsilonObserve` | `ε_observe` | 对外部状态的只读观测。 |
| `EpsilonProve` | `ε_prove` | 通过策略 / 内核复核生成证明见证。 |
| `EpsilonDecide` | `ε_decide` | 基于可判定谓词的分支。 |
| `EpsilonTranslate` | `ε_translate` | 跨框架表述翻译（Kan 扩张）。 |
| `EpsilonConstruct` | `ε_construct` | 生成见证的构造性存在证明。 |
| `EpsilonClassify` | `ε_classify` | 本体分类 / 包含关系 / 实例检查（验证表层扩展）。 |

分类器谓词（`is_observational`、`is_constructive`、`is_proof_producing`、`is_decision_point`、`is_translation`、`is_classification`）将每个原语提升为 `Bool`，使用户代码无需穷举全部八种情况即可按 ε 的*种类*进行模式匹配。

```verum
mount core.action.primitives.{
    EpsilonProve,
    EpsilonObserve,
    EpsilonMath,
    primitive_as_text,
    is_proof_producing,
    is_observational,
    is_constructive,
};

fn check_primitives() {
    assert(primitive_as_text(EpsilonProve) == "ε_prove");
    assert(is_proof_producing(EpsilonProve));
    assert(is_observational(EpsilonObserve));
    assert(is_constructive(EpsilonMath));
}
```

---

## 3. Articulation 类型 {#3-the-articulation-type}

`core.action.articulation` 提供了 Articulation 的语法投影——一个携带框架名称、引文和谱系的扁平记录类型：

```verum
@derive(Clone)
public type Articulation is {
    framework: Text,
    citation:  Text,
    lineage:   Text,
};
```

中性元 `raw_actic_articulation()` 用于直接从裸 ε-原语提升而来的践行——它表达了“这是 Diakrisis Actic §1（典范原语），尚未选定具体基础”。`primitive_articulation(p)` 生成按原语划分的 Actic 表述；`articulation_eq(a, b)` 为结构相等性判断。

这是 Diakrisis 2-范畴概念的*语法*投影：真正的 Articulation 是 `⟨⟨·⟩⟩`（Rich 基础的分类 2-叠 `𝔐`，MSFS）中的对象。该扁平记录足以应付标准库层面的运算；完整的 2-范畴结构位于 [`core.theory_interop`](msfs-coord.md) 中。

---

## 4. 践行 (Enactments) {#4-enactments}

`core.action.enactments` 提供了 `Enactment` 类型——一组 ε-原语序列外加一个 A-模态激活秩（activation rank），并附着于它所践行的 Articulation：

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### 4.1 构造器与基本操作 {#4-1-constructors-and-elementary-operations}

| 操作 | Diakrisis 典范别名 | 语义 |
|---|---|---|
| `primitive_enact(p)` | — | 将单个 ε-原语提升为 `Enactment`，其中 `articulation = primitive_articulation(p)`。 |
| `identity_enact()` | — | 空践行；激活秩为 0；`articulation = raw_actic_articulation()`。 |
| `compose(a, b)` | `enact_then(a, b)` | 顺序组合 `a then b`。步骤列表拼接；激活秩取最大值；表述进行吸收（raw 会被非 raw 吸收；非 raw 不匹配则回退为 raw 以标记规范冲突）。 |
| `enact_par(a, b)` | — | 并行组合 `a ‖ b`。在标准库层观测上与 `compose` 相同；保留为独立的公共接口，以便未来 CCS 风格的并行机制在不破坏调用点的情况下进行特化。 |
| `activation(e)` | `activate(e)` | 应用一次 A-模态；将 `activation_rank` 加 1。 |
| `activation_iterate(e, n)` | `activate_n(e, n)` | A-模态按有限 `n` 次的有界迭代。 |
| `is_autopoietic(e)` | — | 谓词：`activation_rank ≥ AUTOPOIETIC_THRESHOLD = 64`。 |
| `autopoiesis(e)` | — | 闭包操作：若满足自创生（autopoietic）则返回 `canonicalise(e)`，否则原样返回 `e`。 |

Diakrisis 典范名称（`enact_then`、`enact_par`、`activate`、`activate_n`、`autopoiesis`）与 Verum 历史名称（`compose`、`activation`、`activation_iterate`、`is_autopoietic`）均已公开且保持稳定；用户代码可任选其一。

### 4.2 α ⊣ ε 伴随 {#4-2-the-α-ε-adjunction}

```verum
public fn epsilon(alpha: Articulation) -> Enactment {
    Enactment {
        name:            "ε(".concat(articulation_as_text(alpha.clone())).concat(")"),
        steps:           List.new(),
        activation_rank: 0,
        articulation:    alpha,
    }
}

public fn alpha_of(e: Enactment) -> Articulation {
    e.articulation
}

public fn is_adjoint(alpha: Articulation, e: Enactment) -> Bool {
    articulation_eq(alpha, alpha_of(e))
}
```

伴随 `α ⊣ ε` 在*核心数据*层面得到实现：

- **单位恒等式** `η_α : α ≡ alpha_of(epsilon(α))` 是**定义性的（definitional）**——内核在典范化后直接发出等式。类型规则 `K-Adj-Unit` 赋予了这一地位：

  ```
    Γ ⊢ α : Articulation
    ─────────────────────────────────────── (K-Adj-Unit)
    Γ ⊢ alpha_of(epsilon(α)) ≡ α
  ```

- **余单位恒等式** `ε_e : epsilon(alpha_of(e)) ↦ canonicalise(e)` 对一般的 `e` 而言是一个**真正的松弛 2-胞腔（proper lax 2-cell）**——`epsilon(alpha_of(e))` 是 `e` 所属表述的语法自践行，它不包含任何步骤；而一般的 `e` 拥有自身的步骤。两者在规范意义下等价（*gauge-equivalent*），当且仅当 `e` 与其语法自身在规范意义下等价（由 `gauge_equivalent` 判定）。当两者一致时：

  ```
    Γ ⊢ e : Enactment    gauge_equivalent(epsilon(alpha_of(e)), e)
    ─────────────────────────────────────────────────────────────── (K-Adj-Counit)
    Γ ⊢ canonicalise(epsilon(alpha_of(e))) ≡ canonicalise(e)
  ```

Diakrisis 108.T 将该对偶陈述为严格的 (∞, ∞)-范畴等价；Verum 的标准库实现在单位方向上忠实于严格相等，而在余单位方向上是松弛的（规范等价）。松弛余单位正是标准库数据层在不离开一阶类型的情况下所能见证的极限——将其加强为严格形式需要内核级的 2-函子机制，而这一层刻意回避了该复杂性。

### 4.3 规范典范化 (Gauge canonicalisation) {#4-3-gauge-canonicalisation}

`core.action.gauge` 提供了用于判定哪些践行“在规范变换意义下相同”的典范化操作：

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
```

`canonicalise` 会折叠相邻的观测段（`ε_observe ∘ ε_observe = ε_observe` 的幂等性），在 `steps` 非空时保留 `activation_rank`（当 `steps` 为空时重置为 `activation_rank = 0`），并保留表述。`gauge_equivalent` 通过将两侧规约到典范形式来判定等价性。

### 4.4 ε-审计 {#4-4-ε-audit}

`core.action.verify` 提供了可操作的 ε-审计：

```verum
public type AuditVerdict is
    Consistent | TooWeak | TooStrong | GaugeMismatch;

public fn verify_epsilon(declared: Primitive, observed: Enactment) -> AuditVerdict;

public type ConsistencyReport is {
    epsilon: Text,
    declared_count: Int,
    consistent_count: Int,
    divergent_count: Int,
};

public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport;
```

`verify_epsilon` 检查*声明的* ε-坐标（即用户通过 `@enact(epsilon = "ε_prove")` 标注的内容）是否与*观测到的*践行（实际执行的原语链）一致。例如，声明 `ε_prove` 却从未生成证明见证会产生 `TooStrong`；声明 `ε_observe` 却运行构造性原语则会产生 `TooWeak`。该审计通过 `verum audit --epsilon` 接入 CLI。

---

## 5. `@enact` 注解 {#5-the-enact-annotation}

```verum
@enact(epsilon: "ε_prove")
public fn prove_yoneda() -> Proven<Yoneda> using [Theorem];

@enact(epsilon = "ε_observe")
public fn read_state() -> State using [Database];

@enact("ε_construct")
public fn build_witness() -> Witness;
```

三种等价的表层形式：

| 形式 | 降级结果 |
|---|---|
| `@enact(epsilon: "...")` | 命名参数冒号 ⇒ `Binary { op: Assign, left: Path("epsilon"), right: Literal }` |
| `@enact(epsilon = "...")` | 命名参数等号 ⇒ 相同的 Binary Assign 形态 |
| `@enact("...")` | 位置参数 ⇒ 裸字符串字面量 |

`EnactAttr::from_attribute` 解析器接受上述全部三种形式。典范化同时接受八个原语名称（将 `epsilon_prove`、`epsilon_decide` 等 ASCII 回退名称映射到对应的 `ε_prove`、`ε_decide`、…）以及康托尔范式（Cantor normal form）序数坐标（`"0"`、`"ω"`、`"ω+k"`、`"ω·n+k"`、`"ω²"`、`"Ω"`，以及 `"omega"`、`"omega^2"` 等 ASCII 拼写）。

`verum audit --epsilon`（可选配合 `--format json`）会遍历以 `verum.toml` 为根目录的项目并打印 ε-分布：每个 ε 桶中有多少个声明。格式错误的标记（未知原语或序数、缺少参数）会被标出，并附带典范原语列表作为修复建议。

---

## 6. 与 Diakrisis 规范的交叉核对 {#6-cross-checking-against-the-diakrisis-specification}

DC 层的 Diakrisis 规范分为六章：基础对偶原语（Ch 02）、七个典范操作（Ch 03–05）、Actic 侧定理（Ch 06）、可靠性论证（Ch 07–08）以及 Verum 标准库映射（Ch 09）。Verum 的实现在七个原语和典范操作名称上与 Ch 09 映射逐字吻合；在以下三处存在刻意差异：

| 方面 | Diakrisis 纲要 | Verum 实现 |
|---|---|---|
| `activate_n(e, n: Ordinal)` | `n` 是超限序数（Ordinal） | `n` 是有限整数 `Int` |
| `enact_par` 语义 | “真并行组合”（CCS 风格） | 在观测上与 `compose`（顺序）完全一致——具有相同的可观测轨迹，无 CCS 调度层 |
| α ⊣ ε 余单位恒等式 | 根据 108.T 的严格 (∞, ∞)-范畴等价 | 在规范典范化意义下的松弛 2-胞腔 |

这些差异是有意为之的分层设计：标准库层交付了在一阶类型与有限算术内所能见证的全部对偶特性，而内核层则承载严格 / 超限形式的机制。

---

## 7. 实战示例——`prove_yoneda` 践行 {#7-worked-example-the-proveyoneda-enactment}

```verum
mount core.action.primitives.{EpsilonObserve, EpsilonMath, EpsilonProve};
mount core.action.articulation.{Articulation, articulation_new};
mount core.action.enactments.{Enactment, compose, primitive_enact, epsilon, is_adjoint};
mount core.action.verify.{verify_epsilon, verdict_as_text, Consistent};

fn main() {
    let alpha: Articulation = articulation_new(
        "lurie_htt",
        "Lurie 2009 — HTT 6.2.2.7",
        "yoneda_embedding_fully_faithful",
    );

    // 基于 Lurie HTT 表述构建一个生成证明的践行。
    let e: Enactment = compose(
        primitive_enact(EpsilonObserve),    // 观测图表
        compose(
            primitive_enact(EpsilonMath),   // 数学推理步骤
            primitive_enact(EpsilonProve),  // 生成见证
        ),
    );

    // 由于该链条由裸原语构建，alpha_of 返回 "actic.raw" ——
    // 要附着 Lurie HTT 表述，请与 epsilon(alpha) 组合：
    let attached: Enactment = compose(epsilon(alpha.clone()), e);

    // 伴随单位：alpha_of 往返保留表述。
    assert(is_adjoint(alpha.clone(), attached.clone()));

    // ε-审计：声明的 ε_prove 必须与观测到的链条一致。
    match verify_epsilon(EpsilonProve, attached) {
        Consistent => print("ok"),
        other      => panic(verdict_as_text(other)),
    }
}
```

该示例展示了三个操作层次：

1. **原语组合**——ε-原语的顺序 `then` 链接。
2. **表述附着**——`compose(epsilon(α), e)` 将裸链条提升为附着到特定 Rich 基础的链条。
3. **审计**——`verify_epsilon` 判定声明的意图（`ε_prove`）是否与观测到的链条一致。

---

## 8. 标准库中的源码位置 {#8-where-to-look-in-the-standard-library}

| 表层接口 | 源码位置 |
|---------|--------|
| `core.action.*` 骨架——类型、构造器、遍历 | `core/action/` |
| Articulation + α ⊣ ε 配对（`epsilon`、`alpha_of`） | `core/action/articulation.vr`、`core/action/enactments.vr` |
| `@enact` 属性与 `verum audit --epsilon` | `audit` 模块 |
| `core.theory_interop` Yoneda / Kan / 下降——另见 [MSFS 坐标](msfs-coord.md) | `core/theory_interop/` |
| Diakrisis 典范别名（`enact_then`、`enact_par`、`activate`、`activate_n`、`autopoiesis`） | `core/action/enactments.vr` |

---

## 9. 延伸阅读 {#9-further-reading}

- [操作相干性](coherence.md) —— `core/verify/coherence.vr`：在 `@verify(coherent)` 策略层将 AC/OC 对偶操作化的 `CoherenceCert` 承载协议。提供供 `verum audit --coherent` 消费的双向 α-cert ⟺ ε-cert 见证。
- [坐标一致性与框架可靠性审计](coord-consistency-audit.md) —— 在语料库审计时交叉检查 Articulation 引文的审计遍历器。
- [MSFS 坐标](msfs-coord.md) —— `core.theory_interop` 以及消费 Articulation 的 `(Framework, ν, τ)` 格投影。
- [表述卫生性](articulation-hygiene.md) —— 在类型层与 OC/DC 标准库配对的表层卫生性检查。
- [框架公理](framework-axioms.md) —— `@framework(name, citation)` 公理如何将 Articulation 安装到内核中。

## 实现界面——内核模块 {#implementation-surface-kernel-modules}

α/ε 双向系统位于三个内核模块中（完整的信任布局见 [内核模块映射](./kernel-module-map.md)）：

| 模块 | 职责 |
|--------|------|
| `verum_kernel::eps_mu` | ε-μ 风格相干性机制；提供供 `@verify(coherent_*)` 策略调用的 `check_eps_mu_coherence`（严格失败关闭）、`check_eps_mu_coherence_with_witness` 和 `check_eps_mu_coherence_v3_final`（审计记录）谓词。 |
| `verum_kernel::diakrisis_bridge` | K-Round-Trip 全称典范化的可信边界。每个 `BridgeId` admit 都命名了一个具体的 Diakrisis 预印本结果（段落 + 定理编号）——例如 `BridgeId::ConfluenceOfModalRewrite` 引用 Diakrisis 定理 16.10。当预印本定稿且该结果作为结构化算法落地时，相应的 admit 会被移除，调用点将依据现已可推导的引理重新检查。 |
| `verum_kernel::adjoint_functor` | 伴随对 L ⊣ R——α ⊣ ε 配对所实例化的范畴基础设施。 |

`verum audit --bridge-admits` 门禁会枚举每一个活跃的 `BridgeId` admit（`verum_kernel::round_trip::enumerate_bridge_admits`），在每次发布时输出 IOU 清单，以便用户追踪哪些 Diakrisis 预印本结果仍处于 admitted 状态、哪些已完成消除（discharged）。此外，`verum audit --bridge-discharge` 会遍历 `apply kernel_*_strict(args)` 调用点，并通过 `verum_kernel::dispatch_intrinsic` 回放带字面量参数的调用。参见[审计协议](../architecture-types/audit-protocol.md)。

- Diakrisis Ch 12-actic —— 本层所实现的上游规范。关键章节：Ch 02（AC 原语与 ε-原语列表）、Ch 04（108.T 对偶定理）、Ch 09（本模块逐字遵循的 Verum 标准库映射规范）。
