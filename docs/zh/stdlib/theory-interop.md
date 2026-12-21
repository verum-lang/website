---
sidebar_position: 3
title: 理论互操作
description: 理论注册表、翻译、相干性审计、JSON-RPC 交互协议。
status: partial
locale: "zh"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "dcfb0928aae1bc68"
slug: "/zh/docs/stdlib/theory-interop"
---

# `core.theory_interop` —— 理论互换原语 {#core-theoryinterop-theory-interchange-primitives}

这是一个面向研究场景的标准库模块，用于将**形式化表达的理论**作为 ∞-拓扑斯（∞-topos）中的对象进行组织、翻译与审计。它专为需要在不同工具之间交换或比对理论的证明基础设施及外部工具链而设计（定理证明器桥接、IDE 插件、大语言模型驱动的翻译器）。

:::note{title="规范模块路径"}
请从 `core.theory_interop`（或其子模块 `core.theory_interop.core`、`protocol`、`coord`、`congruence_closure` 和 `bridges`）导入理论互操作 API。
:::

:::caution{title="适用读者"}
如果你正在编写常规应用程序代码，则无需使用此模块。如果你正在基于 Verum 构建定理证明器或集成外部自动推理器，请继续阅读。
:::

## 模块布局 {#module-layout}

| 模块 | 操作 |
|---|---|
| `core` | 加载理论、翻译断言（claim）、检查相干性以及审计依赖关系 |
| `protocol` | 分发请求并编码 JSON 响应结果 |
| `coord` | 将已发布框架解析为坐标 |
| `congruence_closure` | 判定带未解释函数符号的项之间的等式关系 |
| `bridges` | 在受支持的理论表示之间进行翻译 |

## 架构栈 {#architecture-stack}

`core.theory_interop` 是构建于 [`math`](/zh/docs/stdlib/math) 下庞大数学栈之上的**应用层**。调用方获得的是单行调用 API；范畴论细节则完全隔离在调用点之外。

这种分层是有意为之。`core/math/` 是所有数学原语的规范归属地，可供任何位置复用；而本模块则是专用于理论互操作的窄用户接口。其他构建在 `core/math/` 之上的组件——验证、内核可靠性元定理、分离逻辑——无需承担引入 JSON-RPC 服务器或桥接注册表的导入开销。

```
理论互操作应用层（本模块）
 ├── core.vr      — load_theory, translate, check_coherence, audit
 └── protocol.vr  — JSON-RPC 服务器（theory/list, claim/translate, …）
        │
        ▼
数学基础层（core/math/）
 ├── epistemic.vr       — EpistemicStatus、Theory 及有限断言覆盖
 ├── infinity_topos.vr  — ∞-拓扑斯、下降（descent）、相干性违例
 ├── kan_extension.vr   — Lan/Ran、逗号范畴、障碍（obstruction）
 ├── quantum_logic.vr   — 量子认知状态、密度矩阵
 ├── giry.vr            — Giry 单子、LLM 预言机
 ├── cohesive.vr        — 凝聚模态（Π ⊣ Disc ⊣ Γ ⊣ coDisc）
 ├── day_convolution.vr — Day ⊗、认知扩展
 └── hott.vr            — 立方同伦类型论（cubical HoTT）、路径类型、等价
```

## 快速开始 {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new("point", ClaimType.Concept,
        "An object in the plane", EpistemicStatus.Definition)));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## 核心类型 {#core-types}

### 注册表 {#registry}

`new_registry()` 返回一个空注册表。`list_theories(&registry)` 按加载顺序返回各理论的名称。`find_theory(&registry, &name)` 在对应名称存在时返回借用的条目。当名称为空或已注册时，`load_theory` 返回 `None`。下一次成功加载将分配下一个句柄编号。

### `LoadedTheory` {#loadedtheory}

`handle()` 标识该条目。`claim_count()` 统计命题断言数量，`dependency_count()` 统计单条有向依赖边的数量。`snapshot()` 返回一个拥有所有权的图副本，用于状态传播等操作。

### 加载 {#loading}

`Theory.new(name)` 创建一个空的具名断言图。`add_claim(claim)` 对每个非空断言标识符仅接受一次。标识符保留其插入顺序，该顺序决定了断言映射中使用的索引。`add_dependency(source, target)` 记录从已知断言到前置条件的边。它拒绝空目标与重复边，但会保留缺失目标以供审计器检查。

## 翻译 {#translation}

### `TranslationResult` {#translationresult}

每个目标断言在结果中都占有一个位置。`optimistic_rank(index)` 返回映射到该位置的所有断言中的最强状态。`conservative_rank(index)` 则返回最弱状态。若目标没有来自源的贡献或索引越界，两者均返回 `None`。`target_count()` 包含未映射的目标。

对于已映射的目标，障碍度（obstruction）定义为保守状态等级与原始状态等级之间的绝对差值，除以“1 与原始等级中的较大者”，并将上限截断为 1。未映射的目标贡献 1。`quality()` 等于 1 减去平均障碍度。空目标的 `quality()` 为 1。

### 操作 {#operations}

当提供有效的偏函数映射时，`translate(&source, &target, &mapping)` 返回 `Some(result)`。映射中的每一对将源索引连接到目标索引。多个源可以映射到同一个目标。重复的源索引或越界索引将导致返回 `None`。

`registry.translate_claims(&source_name, &target_name, &mapping)` 还会记录该对应关系以供相干性检查使用。成功调用会替换该有序理论对先前的对应记录；无效映射则会保留原有记录不变。

## 相干性 {#coherence}

### `CoherenceResult` {#coherenceresult}

`is_coherent(&result)` 报告判定结论。`coherence_quality(&result)` 报告全局质量分。存在障碍的结果还会暴露 `violation_count()` 和 `obstruction_severity()`。

### 操作 {#operations-1}

`check_coherence(&registry, &pairs)` 会检查所提供有序理论名称对已记录的翻译映射。缺失记录会产生相干性违例。对于可复合（composable）的一对映射，它会检查已映射断言能否继续传递到下一理论中。当存在直接翻译时，它会比对实际的断言目标以及直接翻译与复合翻译之间的偏差。

## 审计 {#auditing}

`audit_theory(&mut theory)` 通过断言图传播状态。拥有较弱前置条件的断言可能会被降级。结果报告状态变更次数、检测到的依赖环数量、悬空引用数量以及断言与边的计数。RPC 操作针对拥有所有权的快照执行审计。`audit_meta()` 对内置的三断言图执行审计。

## JSON-RPC 协议（`protocol.vr`） {#json-rpc-protocol-protocol-vr}

### 信封类型 {#envelope-types}

使用 `JsonRpcRequest.new(id, method, params)` 构造请求。ID 为整数，参数为 JSON 对象文本。响应会保留相同的 ID。成功的响应在 `result()` 中携带 JSON 文本；失败时，`error_code(&response)` 返回数字错误码。

### 类型化参数记录 {#typed-parameter-records}

解码器会读取完整的 JSON 文档，并拒绝重复解码的对象键。加载请求体包含可选的 `claims` 和 `dependencies` 数组。每条断言提供其唯一的 `id`、`claim_type`、文本 `content` 以及使用 `core.math.epistemic` 变体名称表示的 `status`。每条依赖是一对断言标识符。翻译映射包含成对的整数索引。相干性请求包含成对的理论名称。请求体或映射对数组也可以作为 JSON 编码字符串提供。

### 服务器 {#server}

`new_server()` 返回一个空服务器。`handle_request(&mut server, request)`（在伞形模块根路径亦重导出为 `serve_request`）消耗一个请求并返回其响应。格式错误的断言、映射或依赖会在服务器发布新状态之前返回错误 `-32602`。加载已存在的名称同样会报错。未知理论产生错误 `1001`。缺少已记录翻译的相干性请求产生错误 `1002`。未知方法产生错误 `-32601`。

### 方法目录 {#method-catalogue}

| 方法 | 参数 | 结果 |
|---|---|---|
| `theory/list` | 对象 | 按加载顺序排列的已注册理论名称 |
| `theory/load` | `name`, `body` | 已注册名称与句柄 |
| `theory/audit` | `theory` | 计数、状态变更数、环与悬空引用数、健康度 |
| `claim/translate` | `source`, `target`, 可选 `map` | 扩展计数、平均与最大障碍度、质量分 |
| `theory/coherence` | `pairs` | 相干性结论及全局质量或严重程度 |
| `meta/audit` | 对象 | 内置审计结果 |

## 示例 {#example}

加载请求可以直接携带普通的 JSON 对象作为其请求体。

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## 跨框架桥接（`bridges/`） {#cross-framework-bridges-bridges}

在具名外部框架之间建立的具体翻译。每个桥接都是带有 `@framework(...)` 标记注册并接受 `verum audit --bridge-discharge` 审计的承重构件。

### `bridges/owl2_to_htt.vr` + `bridges/htt_to_owl2.vr` —— Morita 对偶 {#bridges-owl2tohtt-vr-bridges-htttoowl2-vr-morita-pair}

OWL 2 直接语义 ↔ 高阶拓扑斯理论（Higher Topos Theory）的 **Morita 等价对**。正向桥接（`owl2_to_htt.vr`）将每个 OWL 2 算子映射到其在 HTT 中的范畴像（预层 / 单态射 / 伴随对 / 函子范畴）；逆向桥接（`htt_to_owl2.vr`）将每个 HTT 像映射回其在 OWL 2 中的原像。**每个方向各 31 个标记**，呈现 1 对 1 配对。

**单一注册表条目。** 该配对在 `bridges/mod.vr` 中注册为 `MORITA_PAIR_OWL2_HTT`，使用统一的 `MoritaBridgePair` 记录类型——该记录涵盖了 Verum 发布的每一组桥接对。系统没有按桥接单独设置的 `Fidelity` 分类器或往返模块：`core.theory_interop.coord` 中的规范枚举 `TranslationVerdict` 统一对每组配对进行分类，并由单条 `bridge_round_trip_property` 公理支撑每一组桥接对的可靠性声明。

**可靠性声明。** 遵循 W3C OWL 2 Direct Semantics §5.6 进行忠实翻译——不会暗中注入封闭世界假设。Morita 等价性通过统一的标记配对以及支撑每个已注册桥接对的 `bridge_round_trip_property` 公理在结构上得以确立。

**交叉参考：**

- [验证 → OWL 2 集成](/zh/docs/verification/owl2)
  —— 完整的 OWL 2 技术栈。
- [Cookbook → OWL 2 推理](/zh/docs/cookbook/owl2-reasoning)
  —— 类似 Pizza 本体的端到端示例。
- [`owl2_fs` 框架包](/zh/docs/verification/framework-axioms)
  —— 框架公理清单。

### `bridges/oc_dc_bridge.vr` {#bridges-ocdcbridge-vr}

该桥接操作来自 `core.action` 的 `Articulation` 和 `Enactment` 记录。`translate(articulation)` 创建一个包含所提供 articulation 的 enactment。`inverse(enactment)` 返回该存储的 articulation，保留其框架、引文与谱系信息。

`canonicalize(articulation)` 返回其输入。`decide_gauge_on_fragment` 比较规范化后的 articulation，并返回构造性的 `GaugeDecision`（`Equivalent { canonical_rep }` 或 `Distinct { left_normal, right_normal }`）。规范谓词 `gauge_verdict_for(&left, &right)` 接收两个 articulation，并对每一对均返回 `GaugeVerdict.SemiDecidable`。该模块还定义了见证记录 `RoundTripCertificate`、`Sigma1Certificate` 和 `UndecidabilityReduction`，以及基于这些类型的 Diakrisis 框架公理。`bridges/mod.vr` 在 `registered_morita_pairs()` 中同时注册了 `MORITA_PAIR_OC_DC` 与 `MORITA_PAIR_OWL2_HTT`。

---

## MSFS 坐标（`coord.vr`） {#msfs-coordinate-coord-vr}

`coord_of(articulation)` 返回一个包含其框架名称、序数 ν 以及布尔值 τ 的 `MsfsCoord`。τ 为真时呈现为内涵（intensional），为假时呈现为外延（extensional）。框架名称决定了坐标取值。具有相同框架名称但不同引文的两个 articulation 拥有相同的坐标。

| 框架 | ν | τ |
| --- | --- | --- |
| `actic.raw` | 0 | 外延（extensional） |
| `petz_classification` | 2 | 外延（extensional） |
| `arnold_catastrophe` | 2 | 内涵（intensional） |
| `owl2_fs` | 1 | 内涵（intensional） |
| `lurie_htt` | ω | 内涵（intensional） |
| `connes_reconstruction` | ω | 外延（extensional） |
| `baez_dolan` | ω + 1 | 内涵（intensional） |
| `schreiber_dcct` | ω + 2 | 内涵（intensional） |
| 其他任意框架名称 | 0 | 内涵（intensional） |

`Ordinal` 存储 ω 的整数系数以及有限偏移量。`ord_omega_times_plus(n, k)` 构造 ω·n + k。`ord_lt` 先比较系数，再比较偏移量。`theorem_coord` 按输入顺序保留框架名称并取最大序数。仅当所有输入均为内涵时，其 τ 才为内涵。空输入具有零序数与内涵 τ。

`verdict_of(obstruction)` 根据障碍度分数对翻译进行分类。`verdict_admits` 接受表中前四种判定结果。

| 障碍度 | `TranslationVerdict` |
| --- | --- |
| ≤ 0 | `Morita` |
| 大于 0 至 0.05 | `Strong` |
| 大于 0.05 至 0.20 | `Moderate` |
| 大于 0.20 至 0.50 | `Weak` |
| 大于 0.50 | `Untranslatable` |

---

## 同余闭包（`congruence_closure.vr`） {#congruence-closure-congruenceclosure-vr}

用于处理导入理论中等式片段的基于并查集（union-find）的同余闭包机制。当可信基需要识别从外部证明器证明对象中提升出来的结构等式时，由 SMT 回放路径调用。其实现采用标准的 Nelson-Oppen 风格 E-图（E-graph）及商代表元（quotient representatives）。

---

## 状态 {#status}

| 文件 | 状态 | 说明 |
|---|---|---|
| `core.vr` | **undocumented** | 完整的 load / translate / check_coherence / audit —— 在 `core-tests/` 中无一致性测试套件 |
| `protocol.vr` | **undocumented** | 6 个 JSON-RPC 方法（`theory/list`、`theory/load`、`theory/audit`、`claim/translate`、`theory/coherence`、`meta/audit`）—— 在 `core-tests/` 中无一致性测试套件 |
| `congruence_closure.vr` | **undocumented** | 并查集 + 同余规则 + 饱和 —— 在 `core-tests/` 中无一致性测试套件 |
| `coord.vr` | **unverified** | 完整注册表 + 序数坐标解析器 —— [core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord) |
| `bridges/` | **complete** / 混合状态 | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) 覆盖了 `MORITA_PAIR_OC_DC`、`MORITA_PAIR_OWL2_HTT` 以及 `registered_morita_pairs()`；`htt_to_owl2` 覆盖不含 ∞-广群的 DL 可判定片段 |

## 另请参阅 {#see-also}

- **[math → infinity_topos](/zh/docs/stdlib/math)** —— 底层 ∞-拓扑斯构造。
- **[math → kan_extension](/zh/docs/stdlib/math)** —— 保定理的函子翻译。
- **[proof](/zh/docs/stdlib/proof)** —— 已翻译定理的证明证书。
- **[验证 → 证明](/zh/docs/verification/proofs)** —— 互操作翻译后的定理如何成为 Verum 的 `theorem` 声明。
- **[验证 → MSFS 坐标](/zh/docs/verification/msfs-coord)** —— 操作性的坐标一致性机制。
- **[验证 → OWL 2](/zh/docs/verification/owl2)** —— `owl2_to_htt` 桥接的 OWL 2 侧。
- **[验证 → actic-dual](/zh/docs/verification/actic-dual)** —— `oc_dc_bridge` 所实现的 AC/OC 对偶性。
