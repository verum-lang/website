---
sidebar_position: 3
title: 理论互操作
description: 理论注册表、Kan 扩张翻译、下降一致性审计、JSON-RPC 互换协议、MSFS 坐标、Nieuwenhuis-Oliveras 同余闭包以及跨框架 Morita 桥接。
status: partial
status_detail: "解释器一致性测试已通过 core-tests/theory_interop 中的全部 5 个子模块：bridges 为 complete（其中 oc_dc_bridge 具有独立的 partial 套件），core、protocol、congruence_closure、coord 与 coord_ordinal 具有 partial 覆盖；原生 AOT 对等性与 MsfsCoord/MsfsTheoremCoord 套件单独追踪。"
locale: "zh"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "106d56406d514ec7"
slug: "/zh/docs/stdlib/theory-interop"
---

# `core.theory_interop` — 理论互换原语 {#core-theoryinterop-theory-interchange-primitives}

`core.theory_interop` 将**形式化表达的理论**作为 ∞-拓扑斯（∞-topos）中的对象进行组织、翻译与审计。它面向需要在不同系统间交换或比对形式理论的证明基础设施与外部工具链（定理证明器桥接、IDE 插件以及 LLM 辅助翻译器）。

- **环层级：**在 `core/rings.toml` 中位于 Ring 5（`domain`）；轻量依赖的 `core.theory_interop.coord` 子模块位于更底层的 **Ring 3（`runtime`）**，以便 `core.math.frameworks.registry` 与审计工具在不拉入完整 ∞-拓扑斯或 JSON-RPC 层的情况下解析坐标。
- **挂载路径：**`core.theory_interop`（子模块包括 `core`、`protocol`、`coord`、`congruence_closure` 和 `bridges`）。

:::caution{title="适用读者"}
如果你正在编写常规应用程序代码，则无需使用此模块。如果你正在基于 Verum 构建验证工具、证明助手桥接或自动化理论比对服务，请继续阅读。
:::

## 模块布局 {#module-layout}

| 子模块 | 环 | 操作 |
| --- | --- | --- |
| `core.theory_interop.core` | Ring 5 | 加载理论、翻译断言（手动或预言机辅助）、检查下降一致性、审计依赖图以及对裁决进行分类 |
| `core.theory_interop.protocol` | Ring 5 | JSON-RPC 2.0 线格式类型、类型化参数解析器、有状态服务端与方法分发器 |
| `core.theory_interop.coord` | Ring 3 | 障碍裁决分类（`TranslationVerdict`）、可数序数 `Ordinal` 代数以及 MSFS `(framework, ν, τ)` 坐标 |
| `core.theory_interop.congruence_closure` | Ring 5 | 有限基项 DAG 上的 Nieuwenhuis–Oliveras 同余闭包 |
| `core.theory_interop.bridges` | Ring 5 | 跨框架 Morita 桥接注册表（`MORITA_PAIR_OC_DC`、`MORITA_PAIR_OWL2_HTT`）与有向翻译标记 |

## 架构栈 {#architecture-stack}

`core.theory_interop` 是构建于 [`core.math`](/zh/docs/stdlib/math) 数学基础之上的**应用层**。`core.math` 的其他使用方——验证、内核可靠性元定理以及分离逻辑——无需承担 JSON-RPC 服务端或桥接注册表的导入开销。

```text
理论互操作应用层 (core.theory_interop)
 ├── core.vr               — load_theory, translate, translate_with_oracle, check_coherence, audit
 ├── protocol.vr           — JSON-RPC 服务端 (theory/list, theory/load, claim/translate, …)
 ├── coord.vr              — TranslationVerdict, Ordinal, MsfsCoord, MsfsTheoremCoord (Ring 3)
 ├── congruence_closure.vr — Nieuwenhuis-Oliveras 基项同余闭包
 └── bridges/              — owl2_to_htt, htt_to_owl2, oc_dc_bridge, MoritaBridgePair 注册表
        │
        ▼
数学基础 (core.math)
 ├── epistemic.vr       — EpistemicStatus, Theory, Claim, 状态传播
 ├── infinity_topos.vr  — ∞-拓扑斯, 下降, 相干性违例
 ├── kan_extension.vr   — Lan/Ran, 逗号范畴, 障碍
 ├── quantum_logic.vr   — 量子认知状态, 密度矩阵
 ├── giry.vr            — Giry 单子, LlmOracle, sample_above
 ├── cohesive.vr        — 内聚模态 (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, 认知扩张
 └── hott.vr            — 立方体 HoTT, 路径类型, 等价
```

## 选择理论互操作子模块 {#choosing-a-theory-interop-submodule}

| 需求 | 使用 | 主要接口 |
| --- | --- | --- |
| 加载断言图、运行手动或预言机辅助翻译、检查下降一致性并审计循环与悬空引用 | `core.theory_interop.core` | `TheoryRegistry`、`load_theory`、`translate`、`translate_with_oracle`、`check_coherence`、`audit_theory` |
| 通过严格的 JSON-RPC 2.0 边界对外暴露理论注册表、翻译、审计与一致性检查 | `core.theory_interop.protocol` | `TheoryInteropServer`、`JsonRpcRequest`、`handle_request`、`serve_request` |
| 在 Ring 3 解析 MSFS `(framework, ν, τ)` 坐标、比较可数序数或对障碍裁决进行分类 | `core.theory_interop.coord` | `Ordinal`、`MsfsCoord`、`MsfsTheoremCoord`、`TranslationVerdict`、`verdict_of` |
| 在保证终止的前提下判定有限 DAG 上的基项相等性 | `core.theory_interop.congruence_closure` | `Term`、`EquationSet`、`congruence_close`、`closure_merged`、`closure_representative` |
| 检查双向 Morita 桥接注册表（`OC ↔ DC`、`OWL 2 ↔ HTT`）或运行构造性规范（gauge）判定 | `core.theory_interop.bridges` | `MoritaBridgePair`、`registered_morita_pairs`、`owl2_to_htt`、`htt_to_owl2`、`oc_dc_bridge` |
| 直接使用底层数学原语或独立内核证明消除，无需引入 JSON-RPC 或桥接层 | [`core.math`](/zh/docs/stdlib/math)、[`core.proof`](/zh/docs/stdlib/proof) | `epistemic`、`infinity_topos`、`kan_extension`、`ProofCertificate` |

## 快速开始 {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new(
        "point",
        ClaimType.Concept,
        "An object in the plane",
        EpistemicStatus.Definition,
    )));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## 核心操作（`core.theory_interop.core`） {#core-operations-core-theoryinterop-core}

### 注册表与理论加载 {#registry-and-theory-loading}

`new_registry()` 返回一个空的 `TheoryRegistry`。`list_theories(&registry)` 按加载顺序返回已注册的名称。`find_theory(&registry, &name)` 返回 `Maybe<&LoadedTheory>`。对于空名称或重复名称，`load_theory(&mut registry, theory)` 返回 `Maybe.None` 且不消耗句柄；每个获准注册的理论都会从 `1` 开始分配下一个连续整数句柄。

`Theory.new(name)` 创建一个空的具名断言图。`add_claim(claim)` 按插入顺序一次性接受每个非空断言标识符（这定义了断言映射中使用的整数索引）。`add_dependency(source, target)` 从已知断言记录一条前置条件边，拒绝空目标与重复边，同时保留缺失目标以便审计器将其报告为悬空引用。

| 类型 / 函数 | 签名 | 语义 |
| --- | --- | --- |
| `TheoryRegistry` | `{ theories: List<LoadedTheory>, translations: List<TranslationRecord>, next_handle: Int }` | 已加载理论与已记录翻译的内存注册表 |
| `new_registry` | `fn() -> TheoryRegistry` | 创建一个空注册表（`next_handle: 1`） |
| `LoadedTheory` | `{ theory: Theory, registry_handle: Int, claim_count: Int, dependency_count: Int }` | 方法：`handle(&self) -> Int`、`claim_count(&self) -> Int`、`dependency_count(&self) -> Int`、`snapshot(&self) -> Theory` |
| `load_theory` | `fn(registry: &mut TheoryRegistry, theory: Theory) -> Maybe<LoadedTheory>` | 注册唯一且非空的理论名称 |
| `find_theory` | `fn(registry: &TheoryRegistry, name: &Text) -> Maybe<&LoadedTheory>` | 按名称借用已注册的理论条目 |
| `list_theories` | `fn(registry: &TheoryRegistry) -> List<Text>` | 按准入顺序返回已注册名称 |
| `TheoryRegistry.has_translation` | `fn(&self, source: &Text, target: &Text) -> Bool` | 当且仅当 `(source, target)` 存在翻译记录时为 `true` |
| `TheoryRegistry.translate_claims` | `fn(&mut self, source: &Text, target: &Text, mapping: &List<(Int, Int)>) -> Maybe<TranslationResult>` | 校验并记录（或原子替换）断言映射；无效映射会保留任何既有记录 |

### 翻译与预言机辅助映射 {#translation-and-oracle-assisted-mapping}

每个目标断言在 `TranslationResult` 中均分配有一个槽位。`optimistic_rank(index)` 返回映射到该目标的最强源状态等级，而 `conservative_rank(index)` 返回最弱状态等级（对于未映射目标或越界索引，两者均返回 `Maybe.None`）。`target_count()` 统计所有目标断言，包括未映射的断言。

对于每个已映射的目标，局部障碍值为 `min(|conservative - original| / max(original, 1), 1.0)`。每个未映射目标贡献 `1.0`。`quality()` 等于 `1.0 - average_obstruction()`，空目标理论的质量为 `1.0`。

| 类型 / 函数 | 签名 | 语义 |
| --- | --- | --- |
| `TranslationRecord` | `{ source_name: Text, target_name: Text, mapping: List<(Text, Text)>, deviation: Float }` | 两个具名理论之间存储的对应关系 |
| `TranslationResult` | 方法：`target_count(&self) -> Int`、`optimistic_rank(&self, index: Int) -> Maybe<Int>`、`conservative_rank(&self, index: Int) -> Maybe<Int>`、`average_obstruction(&self) -> Float`、`maximum_obstruction(&self) -> Float`、`quality(&self) -> Float` | 按目标统计的状态边界与聚合障碍统计信息 |
| `translate` | `fn(source: &LoadedTheory, target: &LoadedTheory, partial_map: &List<(Int, Int)>) -> Maybe<TranslationResult>` | 对 `(source_idx, target_idx)` 对构成的部分函数求值；出现重复源索引或越界索引时返回 `Maybe.None` |
| `translate_with_oracle` | `fn<C: InfinityCategory, D: InfinityCategory>(source: &LoadedTheory, target: &LoadedTheory, oracle: &LlmOracle<C, D>, confidence: Float{> 0.0 && <= 1.0}) -> Maybe<TranslationResult>` | 使用从断言 ID 派生的 `ContextEmbedding`，为每个源断言查询 `sample_above(oracle, &ctx, confidence)`，解析匹配的目标断言 ID，跳过词表外或低置信度条目，然后委托给 `translate` |
| `translation_verdict` | `fn(result: &TranslationResult) -> TranslationVerdict` | 通过 `verdict_of` 对 `result.average_obstruction()` 进行分类 |
| `translation_admits` | `fn(result: &TranslationResult) -> Bool` | 对除 `TranslationVerdict.Untranslatable` 之外的所有裁决返回 `true` |

### 一致性检查 {#coherence-checking}

`check_coherence(&registry, &pairs)` 检查所提供的有序理论名称对的已记录翻译。缺失的记录会产生违例；对于可复合的对，它会检查已映射的断言是否延续至下一个理论，并将直接翻译与复合翻译及偏差进行比较。

`CoherenceResult` 实现了 `Display` 与 `Debug`（由于 `Obstruction` 携带 `List<CoherenceViolation>`，因此特意省略了 `Eq`）。

| 类型 / 函数 | 签名 | 语义 |
| --- | --- | --- |
| `CoherenceResult` | `Coherent { global_quality: Float } \| Obstruction { violations: List<CoherenceViolation>, severity: Float }` | 方法：`violation_count(&self) -> Int`、`obstruction_severity(&self) -> Maybe<Float>` |
| `check_coherence` | `fn(registry: &TheoryRegistry, translation_pairs: &List<(Text, Text)>) -> CoherenceResult` | 针对已记录翻译执行下降一致性检查 |
| `is_coherent` | `fn(result: &CoherenceResult) -> Bool` | 对 `Coherent` 返回 `true`，对 `Obstruction` 返回 `false`（即使 `severity == 0.0`） |
| `coherence_quality` | `fn(result: &CoherenceResult) -> Float` | `Coherent` 时返回 `global_quality`，`Obstruction` 时返回 `max(0.0, 1.0 - severity)` |

### 依赖审计（`AuditResult`） {#dependency-auditing-auditresult}

`audit_theory(&mut theory)` 沿断言图传播状态（对前置条件具有较弱状态的断言进行降级），并迭代遍历图以检测循环与悬空引用。健康度计算为 `1.0 - min(total_issues / claim_count, 1.0)`（当 `claim_count == 0` 时为 `1.0`）。`audit_meta()` 审计内置的三断言元理论 `T_meta`。

```verum
public type AuditResult is {
    theory_name:           Text,
    claim_count:           Int,
    dependency_count:      Int,
    status_changes:        List<StatusChange>,
    circular_dependencies: List<List<Text>>,
    dangling_references:   List<(Text, Text)>,
    health:                Float,
};
```

`AuditResult` 上的访问器方法（其字段为模块私有）：`name(&self) -> Text`、`claim_count(&self) -> Int`、`dependency_count(&self) -> Int`、`status_change_count(&self) -> Int`、`cycle_count(&self) -> Int`、`dangling_count(&self) -> Int` 与 `health(&self) -> Float`。

内部已证形式化定理（`@verify(formal)`，`proof by auto`，在 `core.theory_interop.core` 中为模块私有）：`yoneda_fully_faithful`、`translation_quality_bounded`、`coherent_translations_compose`、`meta_audit_succeeds` 与 `zero_obstruction_exact`。

## JSON-RPC 线协议（`core.theory_interop.protocol`） {#json-rpc-wire-protocol-core-theoryinterop-protocol}

### 封套类型与响应辅助函数 {#envelope-types-and-response-helpers}

| 类型 / 函数 | 签名 / 字段 | 语义 |
| --- | --- | --- |
| `JsonRpcRequest` | `{ id: Int, method: Text, params: Text }` *（私有字段）* | 构造器 `JsonRpcRequest.new(id, method, params)`；`id = -1` 表示通知 |
| `JsonRpcResponse` | `{ id: Int, result: Maybe<Text>, error: Maybe<JsonRpcError> }` *（私有字段）* | 访问器 `id(&self) -> Int`、`result(&self) -> Maybe<Text>`；`result` 与 `error` 恰好填充其中之一 |
| `JsonRpcError` | `{ code: Int, message: Text }` *（私有字段）* | 实现 `Display`、`Debug`、`PartialEq`、`Eq` |
| `make_request` | `fn(method: Text, params: Text) -> JsonRpcRequest` | 分配 `id = 1` 的便捷构造器 |
| `is_ok` | `fn(resp: &JsonRpcResponse) -> Bool` | 当且仅当 `resp.result` 为 `Maybe.Some(_)` 时为 `true` |
| `is_err` | `fn(resp: &JsonRpcResponse) -> Bool` | 当且仅当 `resp.error` 为 `Maybe.Some(_)` 时为 `true` |
| `error_code` | `fn(resp: &JsonRpcResponse) -> Int` | 返回数字错误码，若不存在错误则返回 `0` |

### 类型化参数记录与解析器 {#typed-parameter-records-and-parsers}

参数解码器通过严格 JSON 解析（`core.encoding.json.parse_strict`）解析单个完整 JSON 文档，并拒绝重复的对象键、理论体内的未知字段或空标识符。加载的 `body` 或对数组（`map` / `pairs`）既可以直接作为 JSON 传入，也可以作为嵌套的 JSON 编码字符串传入。

| 记录 | 字段 | 解析函数 |
| --- | --- | --- |
| `LoadParams` | `{ theory: Theory }` *（私有字段）* | `parse_load_params(params: &Text) -> Maybe<LoadParams>` — 预期包含 `name` 与 `body`（`claims` 及/或 `dependencies`） |
| `TranslateParams` | `{ source: Text, target: Text, mapping: List<(Int, Int)> }` *（私有字段）* | `parse_translate_params(params: &Text) -> Maybe<TranslateParams>` — 预期包含 `source`、`target` 与可选的 `map` |
| `AuditParams` | `{ theory_name: Text }` *（私有字段）* | `parse_audit_params(params: &Text) -> Maybe<AuditParams>` — 预期包含 `theory` |
| `CoherenceParams` | `{ pairs: List<(Text, Text)> }` *（私有字段）* | `parse_coherence_params(params: &Text) -> Maybe<CoherenceParams>` — 预期包含 `pairs` |

`body.claims` 中的每个断言对象必须恰好携带四个字段：`id`、`claim_type`（`ClaimType` 变体名）、`content` 与 `status`（`EpistemicStatus` 变体名）。

### 服务端与方法目录 {#server-and-method-catalogue}

`new_server()` 返回一个空的 `TheoryInteropServer`。`handle_request(&mut server, req)`（由在伞形模块根部 `core.theory_interop` 重导出的 `serve_request` 包装）分发单个请求并返回其响应。

| 方法 | 参数 | 成功时的 JSON 结果 |
| --- | --- | --- |
| `theory/list` | JSON 对象（`{}`） | 按加载顺序排列的已注册理论名称数组 |
| `theory/load` | `name`、`body` | `{ "loaded": true, "name": "...", "handle": <Int> }` |
| `theory/audit` | `theory` | `theory`、各项计数（`claims`、`dependencies`、`status_changes`、`circular_dependencies`、`dangling_references`）与 `health`（审计拥有所有权的快照） |
| `claim/translate` | `source`、`target`、可选的 `map` | `optimistic_count`、`conservative_count`、`obstruction_avg`、`obstruction_max`、`quality` |
| `theory/coherence` | `pairs` | `{ "coherent": true, "global_quality": ..., "violations": [] }` 或 `{ "coherent": false, "severity": ..., "violation_count": ... }` |
| `meta/audit` | JSON 对象（`{}`） | 内置 `T_meta` 审计结果 |

**分发器返回的错误码：**

| 错误码 | 含义 |
| --- | --- |
| `-32601` | 未知方法 |
| `-32602` | 无效或格式错误的参数、重复的理论名称或越界的断言映射 |
| `1001` | 在注册表中未找到具名理论 |
| `1002` | 在 `theory/coherence` 期间请求的理论对没有已记录的翻译 |

`theory/load` 参数载荷示例：

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## 跨框架桥接（`core.theory_interop.bridges`） {#cross-framework-bridges-core-theoryinterop-bridges}

`core.theory_interop.bridges` 将有向翻译标记包注册为统一的 `MoritaBridgePair` 条目，并由 `verum audit --bridge-discharge` 进行审计。

| 项 | 签名 / 值 | 语义 |
| --- | --- | --- |
| `MoritaBridgePair` | `{ public forward_framework, public inverse_framework, public verdict: TranslationVerdict, public forward_markers: Int, public inverse_markers: Int }` | 双向桥接对的元数据记录 |
| `is_morita_equivalent` | `fn(pair: MoritaBridgePair) -> Bool` | 当且仅当 `pair.verdict` 为 `TranslationVerdict.Morita` 时为 `true` |
| `bridge_admits_round_trip` | `fn(pair: MoritaBridgePair) -> Bool` | 委托给 `verdict_admits(pair.verdict)` |
| `marker_pairing_balanced` | `fn(pair: MoritaBridgePair) -> Bool` | 当且仅当 `pair.forward_markers == pair.inverse_markers` 时为 `true` |
| `bridge_round_trip_property` | `@framework(diakrisis, ...)` `axiom` | 断言平衡配对与允许往返的通用可靠性声明 |
| `MORITA_PAIR_OC_DC` | `forward: "oc_articulation"`、`inverse: "dc_enactment"`、`1` / `1` 标记 | 已注册的 AC/OC Morita 对 |
| `MORITA_PAIR_OWL2_HTT` | `forward: "owl2_fs"`、`inverse: "lurie_htt"`、`31` / `31` 标记 | 针对 DL 可判定片段注册的 OWL 2 ↔ HTT Morita 对 |
| `registered_morita_pairs` | `fn() -> List<MoritaBridgePair>` | 返回 `[MORITA_PAIR_OC_DC, MORITA_PAIR_OWL2_HTT]` |

### `bridges.owl2_to_htt` 与 `bridges.htt_to_owl2` {#bridges-owl2tohtt-and-bridges-htttoowl2}

前向桥接（`owl2_to_htt.vr`）将 OWL 2 直接语义算子（`core.math.frameworks.owl2_fs`）映射为 Lurie HTT 范畴像（预层、单态射、伴随对、极限/余极限与丰富函子），而逆向桥接（`htt_to_owl2.vr`）则针对 DL 可判定片段将这些 HTT 像映射回 OWL 2 原像。两个桥接文件跨越六个层级声明了 **31 对配对的公开翻译公理**，与 `MORITA_PAIR_OWL2_HTT`（`forward_markers: 31`、`inverse_markers: 31`）一致：5 条类级别公理、6 条对象属性公理、8 条特征标志公理、7 条类表达式公理、2 条个体公理与 3 条数据属性公理（`DataProperty`、`DataSomeValuesFrom` 与 `DataAllValuesFrom`）。

`owl2_to_htt.vr` 与 `htt_to_owl2.vr` 中的每一条公理均在 OWL 2 的 `Interpretation` 协议与源表达式上进行了见证参数化，并带有非空洞的、受 `Interpretation` 门控的 `ensures` 子句。

:::note{title="OWL 2 ↔ HTT 片段范围"}
Morita 等价性在不注入闭世界假设的前提下对 OWL 2 DL 直接语义片段保持忠实；DL 可判定片段之外的高阶 HTT 对象仅作近似。
:::

### `bridges.oc_dc_bridge` {#bridges-ocdcbridge}

在来自 `core.action` 的 `Articulation` 与 `Enactment` 上操作：

| 项 | 种类 / 签名 | 语义 |
| --- | --- | --- |
| `translate` | `fn(alpha: Articulation) -> Enactment` | 左伴随 `epsilon(alpha)` |
| `inverse` | `fn(e: Enactment) -> Articulation` | 右伴随 `alpha_of(e)` |
| `canonicalize` | `fn(alpha: Articulation) -> Articulation` | 当前片段上的恒等规范代表元 |
| `GaugeDecision` | `Equivalent { canonical_rep } \| Distinct { left_normal, right_normal }` | 构造性等价/分离见证 |
| `decide_gauge_on_fragment` | `fn(alpha_1: Articulation, alpha_2: Articulation) -> GaugeDecision` | 构造性地比较规范化后的表述 |
| `GaugeVerdict` | `Decidable \| SemiDecidable \| Undecidable` | 操作可判定性分类 |
| `gauge_verdict_for` | `fn(_alpha_1: &Articulation, _alpha_2: &Articulation) -> GaugeVerdict` | 目前对所有对保守返回 `GaugeVerdict.SemiDecidable` |
| `RoundTripCertificate`、`Sigma1Certificate`、`UndecidabilityReduction` | 见证记录 | 面向 Diakrisis 第 16 章公理（`round_trip_property`、`gauge_decidability_finite`、`gauge_semi_decidability_recursive`、`gauge_undecidable_general`）的结构化见证 |

## MSFS 坐标与序数代数（`core.theory_interop.coord`） {#msfs-coordinates-and-ordinal-algebra-core-theoryinterop-coord}

### `Ordinal` {#ordinal}

`Ordinal` 使用 `{ public omega_coefficient: Int, public finite_offset: Int }` 编码低于 `ε_0` 的形如 `ω · n + k` 的可数序数，并按字典序排列。两个分量均必须为非负数；构造器会保留原始 `Int` 输入以便诊断，而无效的负值对既没有序数顺序也没有有效标签。

| 函数 | 签名 | 语义 |
| --- | --- | --- |
| `ord_zero` | `fn() -> Ordinal` | `0`（`omega_coefficient: 0, finite_offset: 0`） |
| `ord_finite` | `fn(n: Int) -> Ordinal` | 有限序数 `n` |
| `ord_omega` | `fn() -> Ordinal` | `ω`（`omega_coefficient: 1, finite_offset: 0`） |
| `ord_omega_plus` | `fn(k: Int) -> Ordinal` | `ω + k` |
| `ord_omega_times` | `fn(n: Int) -> Ordinal` | `ω · n` |
| `ord_omega_times_plus` | `fn(n: Int, k: Int) -> Ordinal` | `ω · n + k` |
| `ord_lt` | `fn(a: Ordinal, b: Ordinal) -> Bool` | 字典严格序（先比较 `omega_coefficient`，再比较 `finite_offset`）；任一操作数包含负分量时返回 `false` |
| `ord_eq` | `fn(a: Ordinal, b: Ordinal) -> Bool` | 结构化的按分量相等（包括无效值对） |
| `ord_max` | `fn(a: Ordinal, b: Ordinal) -> Ordinal` | 字典序最大值；若一侧无效则传播该无效操作数 |
| `ord_is_finite` | `fn(o: Ordinal) -> Bool` | 当且仅当 `o` 有效且 `o.omega_coefficient == 0` 时为 `true` |
| `ord_is_transfinite` | `fn(o: Ordinal) -> Bool` | 当且仅当 `o` 有效且 `o.omega_coefficient > 0` 时为 `true` |
| `ord_as_text` | `fn(o: Ordinal) -> Text` | 渲染为 `"0"`、`"2"`、`"12"`、`"ω"`、`"ω+1"`、`"ω·2+1"` 等，当任一分量为负时渲染为 `"invalid"` |

### `MsfsLabel`、`MsfsCoordOrigin`、`MsfsCoord` 与 `MsfsTheoremCoord` {#msfslabel-msfscoordorigin-msfscoord-and-msfstheoremcoord}

坐标声明用于区分框架 `(ν, τ)` 标签的来源（`tau == true` 表示内涵，`false` 表示外延），而非为未知框架捏造一个回退标签：

- `MsfsLabel { public ordinal: Ordinal, public tau: Bool }` —— 有效的 `(ν, τ)` 坐标标签。
- `MsfsCoordOrigin` —— `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`。
- `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }` —— 将框架名称与其来源配对（`msfs_coord(framework, ordinal, tau)` 构造一个 `MsfsCoordOrigin.Supplied` 条目；`coord_of(articulation)` 在内置目录中查找该阐释（articulation）的框架）。
- 访问器：`coord_framework(c) -> Text`、`coord_origin(c) -> MsfsCoordOrigin`、`coord_label(c) -> Maybe<MsfsLabel>`（对于 `Unregistered`、`MetaClassifier` 或传入无效负序数的情况返回 `Maybe.None`）、`coord_as_text(c) -> Text` 以及 `coord_eq(a, b) -> Bool`。
- `auto_induced_epsilon_coord(c)` 保留相同的 `MsfsCoord`（由 `auto_induced_epsilon_coord_preserves(c)` 验证）。

| 框架 | 来源 / ν | τ |
| --- | --- | --- |
| `diakrisis` | `MetaClassifier`（标签不适用） | — |
| `actic.raw`、`zfc_two_inacc`、`hott`、`cubical`、`mltt`、`cic`、`eff`、`diakrisis_*`、`msfs_*` | `Catalogue(0)` | 外延（`false`） |
| `bounded_arithmetic_v_0` .. `bounded_arithmetic_i_delta_0` | `Catalogue(0)` .. `Catalogue(5)` | 外延（`false`） |
| `owl2_fs` | `Catalogue(1)` | 内涵（`true`） |
| `petz_classification` | `Catalogue(2)` | 外延（`false`） |
| `arnold_catastrophe` | `Catalogue(2)` | 内涵（`true`） |
| `lurie_htt` | `Catalogue(ω)` | 内涵（`true`） |
| `connes_reconstruction` | `Catalogue(ω)` | 外延（`false`） |
| `baez_dolan` | `Catalogue(ω + 1)` | 内涵（`true`） |
| `schreiber_dcct` | `Catalogue(ω + 2)` | 内涵（`true`） |
| 其他任意框架名称 | `Unregistered`（`coord_label` 返回 `Maybe.None`） | — |

`MsfsTheoremCoord { dependencies: List<MsfsCoord>, dependency_max: Maybe<MsfsLabel> }` 通过 `theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord` 聚合定理的多框架依赖，并通过 `theorem_coord_as_text(t)` 渲染：

- `dependency_coords(t) -> List<MsfsCoord>` 按顺序返回输入坐标（保留重复项与来源）。
- `dependency_label(t) -> Maybe<MsfsLabel>` 当 `coords` 非空且每个依赖都具有有效的 `coord_label` 时，返回 `Maybe.Some`，其中包含所有输入的序数最大值（`ord_max`）与 `tau` 合取；空输入或任意无标签/无效依赖均产生 `Maybe.None`。该折叠计算的是依赖上界，绝不确立判定最小值（`minimum_status=unproven`）。

### `TranslationVerdict` {#translationverdict}

`TranslationVerdict`（`Morita`、`Strong`、`Moderate`、`Weak`、`Untranslatable`；实现 `PartialEq`、`Eq`、`Clone`、`Copy`、`Display`、`Debug`）通过 `verdict_of(obstruction: Float)` 对障碍得分进行分类。`verdict_as_text` 渲染小写标签（`"morita"`、`"strong"`、`"moderate"`、`"weak"`、`"untranslatable"`），而 `verdict_admits` 对除 `Untranslatable` 之外的每个变体返回 `true`。

| 障碍值 | `TranslationVerdict` | `verdict_admits` |
| --- | --- | --- |
| `<= 0.0` | `TranslationVerdict.Morita` | `true` |
| `(0.0, 0.05]` | `TranslationVerdict.Strong` | `true` |
| `(0.05, 0.20]` | `TranslationVerdict.Moderate` | `true` |
| `(0.20, 0.50]` | `TranslationVerdict.Weak` | `true` |
| `> 0.50` | `TranslationVerdict.Untranslatable` | `false` |

## 同余闭包（`core.theory_interop.congruence_closure`） {#congruence-closure-core-theoryinterop-congruenceclosure}

`core.theory_interop.congruence_closure` 基于 `core.collections.union_find.UnionFindInt` 实现了 **Nieuwenhuis–Oliveras** 基项同余闭包过程。之所以刻意避免 Knuth–Bendix 完备化，是因为它可能发散；而在有限基项 DAG 上的签名表同余闭包总是能在至多 `O(|terms|)` 轮内终止（每轮以 `O(|terms| · α(|terms|) · arity_avg · log|terms|)` 复杂度对非常量项签名 `"symbol|c0,c1,..."` 进行哈希）。

### API 参考 {#api-reference}

| 类型 / 函数 | 签名 / 字段 | 语义 |
| --- | --- | --- |
| `Term` | `{ id: Int, symbol: Text, args: List<Int>, arity: Int }` *（私有字段）* | 整数索引基项 DAG（`0..n`）中的节点 |
| `term_new` | `fn(id: Int, symbol: Text, args: List<Int>) -> Term` | 构造项并缓存 `arity` |
| `term_is_constant` | `fn(t: Term) -> Bool` | 当且仅当 `t.arity == 0` 时为 `true` |
| `term_syntactic_eq` | `fn(a: Term, b: Term) -> Bool` | 闭包前基于 `symbol`、`arity` 与 `args` 的语法相等性 |
| `Equation` | `{ lhs: Int, rhs: Int }` *（私有字段）* | 项 ID 上的输入等式 `lhs ≡ rhs` |
| `equation_new` | `fn(lhs: Int, rhs: Int) -> Equation` | 构造等式 |
| `EquationSet` | `{ terms: List<Term>, equations: List<Equation> }` *（私有字段）* | 完整的有限项全集与待闭合等式 |
| `equation_set_new` | `fn(terms: List<Term>, equations: List<Equation>) -> EquationSet` | 构造等式集 |
| `CongruenceClosure` | `{ uf: UnionFindInt, iterations_to_fixpoint: Int }` *（私有字段）* | 最终等价类与收敛迭代次数 |
| `congruence_close` | `fn(eqs: EquationSet) -> CongruenceClosure` | 使用 `eqs.equations` 为 `UnionFindInt` 播种并迭代签名表合并直至不动点 |
| `closure_representative` | `fn(c: &CongruenceClosure, t_id: Int) -> Int` | `t_id` 所属等价类的规范代表元 ID |
| `closure_merged` | `fn(c: &CongruenceClosure, t1_id: Int, t2_id: Int) -> Bool` | 当且仅当 `t1_id` 与 `t2_id` 共享同一代表元时为 `true` |

`congruence_closure.vr` 中受信任边界的 `@framework(diakrisis, ...)` 公理：`congruence_close_terminates`、`congruence_close_sound`、`congruence_close_complete` 与 `gauge_decidability_via_congruence_closure`。

### 示例：从 `a ≡ b` 推导出 `f(a) ≡ f(b)` {#example-deriving-f-a-f-b-from-a-b}

```verum
mount core.theory_interop.congruence_closure.{
    closure_merged,
    congruence_close,
    equation_new,
    equation_set_new,
    term_new,
};

fn main() {
    let t_a  = term_new(0, "a", []);
    let t_b  = term_new(1, "b", []);
    let t_fa = term_new(2, "f", [0]);
    let t_fb = term_new(3, "f", [1]);

    let eqs = equation_set_new([t_a, t_b, t_fa, t_fb], [equation_new(0, 1)]);
    let closure = congruence_close(eqs);
    assert(closure_merged(&closure, 2, 3));
}
```

## 状态 {#status}

| 文件 | 状态 | 说明 |
| --- | --- | --- |
| `core.vr` | **partial** | [core-tests/theory_interop/core](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/core) 覆盖 `TheoryRegistry`、`load_theory`、`translate`、`check_coherence`、`audit_theory`、`audit_meta` 与裁决辅助函数 |
| `protocol.vr` | **partial** | [core-tests/theory_interop/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/protocol) 覆盖 JSON-RPC 2.0 参数解析器、全部六个服务端方法以及 `-32601`/`-32602`/`1001`/`1002` 错误路径 |
| `congruence_closure.vr` | **partial** | [core-tests/theory_interop/congruence_closure](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/congruence_closure) 覆盖 `Term` 构造器、语法相等性、Nieuwenhuis–Oliveras 同余传播与不动点收敛 |
| `coord.vr` | **partial** | `TranslationVerdict`（[core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord)）与 `Ordinal`（[core-tests/theory_interop/coord_ordinal](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord_ordinal)）在解释器下通过；`MsfsCoord` / `MsfsTheoremCoord` 测试套件单独追踪 |
| `bridges/` | **complete** | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) 覆盖 `MORITA_PAIR_OC_DC`、`MORITA_PAIR_OWL2_HTT` 与 `registered_morita_pairs()`，且 [core-tests/theory_interop/bridges/oc_dc_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges/oc_dc_bridge) 覆盖 `translate`、`inverse`、`canonicalize` 与 `decide_gauge_on_fragment`；`htt_to_owl2` 在 DL 可判定片段上保持忠实，包含 31 个与 `owl2_to_htt` 一一配对的见证参数化逆向标记 |

## 另请参阅 {#see-also}

- **[标准库 → math](/zh/docs/stdlib/math)** — 底层的 ∞-拓扑斯、Kan 扩张、认知状态与 Giry 构造。
- **[标准库 → action](/zh/docs/stdlib/action)** — 由 `oc_dc_bridge` 与 `coord` 使用的 `Articulation` 与 `Enactment` 类型。
- **[标准库 → proof](/zh/docs/stdlib/proof)** — 翻译后定理的证明证书。
- **[验证 → 证明](/zh/docs/verification/proofs)** — 翻译后的定理如何呈现为 Verum `theorem` 声明。
- **[验证 → MSFS 坐标](/zh/docs/verification/msfs-coord)** — 可操作的坐标一致性审计。
- **[验证 → OWL 2](/zh/docs/verification/owl2)** — `owl2_to_htt` 桥接中的 OWL 2 一侧。
- **[验证 → 框架公理](/zh/docs/verification/framework-axioms)** — 审计 `@framework` 与 `@framework_translate` 边界。
- **[验证 → 行动对偶](/zh/docs/verification/actic-dual)** — 由 `oc_dc_bridge` 实现的 AC/OC 对偶性。
- **[实战指南 → OWL 2 推理](/zh/docs/cookbook/owl2-reasoning)** — 端到端本体推理示例。
