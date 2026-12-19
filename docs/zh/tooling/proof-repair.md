---
sidebar_position: 13
title: 证明修复
description: "Verum 文档：证明修复。"
locale: "zh"
canonicalId: "tooling/proof-repair"
canonicalSha256: "318c2c8ea9536530"
slug: "/zh/docs/tooling/proof-repair"
---

# `verum proof-repair` — 结构化修复建议 {#verum-proof-repair-structured-repair-suggestions}

当内核拒绝某个项或类型检查器在某个证明义务上失败时，下游工具链（IDE / REPL / CLI）需要的不仅仅是一条错误消息——它需要按可能性排序的**可操作修复建议**、相关定理提示、深度链接文档，以及适用于 IDE 代码操作（code-action）的结构化字段。

`verum proof-repair` 即是该引擎的 CLI 接口。

## 心智模型 {#mental-model}

证明或内核失败会被归类为九种带类型的**失败类别（failure kind）**之一：

| 类别 | 原因 |
|---|---|
| `refine-depth`  | K-Refine 被拒绝：深度严格概括（depth-strict comprehension）不满足 `dp(P) < dp(A) + 1`。 |
| `positivity`    | K-Pos 被拒绝：归纳类型中存在严格正性（strict-positivity）违例。 |
| `universe`      | K-Univ 被拒绝：宇宙层级（universe-level）不一致。 |
| `fwax-not-prop` | K-FwAx 被拒绝：框架公理体不在 `Prop` 中。 |
| `adjunction`    | K-Adj-Unit / K-Adj-Counit 被拒绝：往返（round-trip）失败。 |
| `type-mismatch` | 类型合一（type unification）失败。 |
| `unbound-name`  | 引用了未绑定的名称。 |
| `apply-mismatch`| 被应用对象的签名与目标不匹配。 |
| `tactic-open`   | 策略返回了 `Open`——未能关闭该证明义务。 |

针对每种类别，引擎会输出 1–4 条按分数排序的**修复建议**。每条建议包含：

- `snippet` — 可直接插入的代码片段（IDE 可将其作为代码操作应用）。
- `rationale` — 一行说明理由。
- `applicability` — `machine_applicable` / `maybe_incorrect` /
  `has_placeholders` / `speculative`。
- `score` — 位于 `[0, 1]` 区间内的可能性评分。
- `doc_link` — 可选的文档深度链接。

## 子命令 {#subcommand}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

`--field` 可重复指定。各类别所需的必填字段会在前置阶段校验，错误消息会明确指出缺失的键名。

### 按失败类别划分的字段模式 {#field-schema-per-kind}

| 类别 | 必填 `--field` 键 |
|---|---|
| `refine-depth`  | `refined_type`, `predicate_depth` |
| `positivity`    | `type_name`, `constructor`, `position` |
| `universe`      | `source_universe`, `expected_universe` |
| `fwax-not-prop` | `axiom_name`, `body_sort` |
| `adjunction`    | `side`（必须为 `unit` 或 `counit`） |
| `type-mismatch` | `expected`, `actual` |
| `unbound-name`  | `name` |
| `apply-mismatch`| `lemma_name`, `actual_conclusion`, `goal` |
| `tactic-open`   | `tactic`, `reason` |

### 示例 {#examples}

```bash
$ verum proof-repair --kind unbound-name --field name=foo_lemma
Failure kind: unbound-name
Suggestions (2):

  1. [0.80 | has_placeholders] mount <module>.{foo_lemma};
     ↪ unbound name — add a `mount` declaration importing the symbol from its defining module
     📖 https://docs.verum.lang/kernel/module-system
  2. [0.50 | speculative]      // `foo_lemma` is undefined.  Did you mean a lemma in scope?
     ↪ unbound name — query the suggestion engine for near-miss alternatives
```

```bash
$ verum proof-repair --kind refine-depth \
    --field refined_type=CategoricalLevel \
    --field predicate_depth=ω·2 \
    --format json
{
  "schema_version": 1,
  "kind": "refine-depth",
  "suggestion_count": 2,
  "suggestions": [
    { "snippet": "// reduce the predicate's modal depth ...",
      "rationale": "K-Refine kernel rule requires the refinement predicate's depth to be strictly below the carrier-type's depth + 1",
      "applicability": "has_placeholders",
      "score": 0.85,
      "doc_link": "https://docs.verum.lang/kernel/k-refine" },
    { "snippet": "@require_extension(vfe_7) ...",
      "rationale": "Opt into the K-Refine-omega rule (ordinal-valued depth) when finite-depth refinement is too restrictive",
      "applicability": "speculative",
      "score": 0.45,
      "doc_link": "https://docs.verum.lang/kernel/k-refine-omega" }
  ]
}
```

## 验证契约 — `verum proof-repair` {#validation-contract}

| 规则 | 错误消息 |
|---|---|
| 未知的 `--kind` | `unknown --kind 'X' (valid: refine-depth, positivity, …)` |
| 缺少必填 `--field` | `--kind X requires --field <key>=<value>` |
| `--field` 格式错误（缺少 `=`） | `--field must be 'key=value', got '...'` |
| `--field` 键为空 | `--field key must be non-empty` |
| `adjunction --field side=garbage` | `--field side must be 'unit' or 'counit'` |
| `--max 0` | `--max must be > 0` |
| `--format` 不是 `plain`/`json` | `--format must be 'plain' or 'json'` |

## 排序契约 {#ranking-contract}

建议按 `score` 降序排列；分数相同时按来源顺序打破平局。每种类别至少生成 1 条建议，以确保 IDE 消费端永远不会收到空列表。

## 按类别划分的建议目录 {#per-kind-suggestion-catalogue}

### `refine-depth` {#refine-depth}

当谓词的模态深度未严格低于载体类型深度加 1 时，K-Refine 会拒绝该深度严格精化。修复器提供以下建议：

1. **降低谓词深度**（评分 0.85，`has_placeholders`）——原则上最根本的修复；重构谓词使其满足 `dp(P) < dp(A) + 1`。
2. **启用 K-Refine-omega**（评分 0.45，`speculative`）——当有限深度确实过于受限时，通过 `@require_extension(vfe_7)` 请求序数深度（ordinal-valued depth）规则。

### `positivity` {#positivity}

K-Pos 会拒绝非严格正性递归（Berardi 1998 表明任何负位置出现都可推导出 `False`）。

1. **调整递归引用的位置**（评分 0.9，`has_placeholders`）——将递归类型移至严格正性位置（位于所有箭头的右侧，且永不出现在函数类型参数内部）。
2. **转换为 `@coinductive`**（评分 0.35，`speculative`）——若您需要的是生产性（productive）而非良基（well-founded）自引用，请改将该类型声明为余归纳（coinductive）类型。

### `universe` {#universe}

K-Univ 要求源类型的宇宙层级 ≤ 期望宇宙层级。

1. **添加显式宇宙提升（universe ascent）**（评分 0.8）——用 `Lift<T>(_)` 包装，或标注类型以提升宇宙层级。

### `fwax-not-prop` {#fwax-not-prop}

K-FwAx 仅允许 `Prop` 类型的框架公理体。任何其他类型都会允许用户公设任意可计算函数。

1. **重构为 `Prop` 值谓词**，或者
2. **降级为 `@def`**（若您需要的是定义性绑定）。

### `adjunction` {#adjunction}

K-Adj-Unit / K-Adj-Counit 强制执行 α ⊣ ε 往返恒等式。

1. **检查往返恒等式**（评分 0.7）——在规范等价（gauge equivalence）意义下验证 `alpha_of(epsilon(α)) ≡ α`（或在余单位元侧验证对偶恒等式）。

### `type-mismatch` {#type-mismatch}

推断类型与期望类型不一致。

1. **添加显式转换 / 强制转型**（评分 0.75），或修复外围项。

### `unbound-name` {#unbound-name}

所引用的标识符在当前作用域中无法解析。

1. **添加 `mount`**（评分 0.8）——`mount <module>.{name};`。
2. **查询建议引擎**以通过 `verum proof-draft --suggest` 获取近似匹配候选项。

### `apply-mismatch` {#apply-mismatch}

所应用引理的结论无法与当前目标合一。

1. **使用显式参数实例化该引理**（评分 0.78，`has_placeholders`）——参见 `apply X with [a, b]`。
2. **回退至 `apply auto;`**（评分 0.35，`maybe_incorrect`）——组合 SMT 搜索可能会自动解除该目标。

### `tactic-open` {#tactic-open}

该策略未能关闭目标；请串联替代策略或转入手动证明。

1. **串联更严格的策略**（评分 0.55，`speculative`）——`apply <tactic> || apply auto || apply lia`。

## 典型 IDE 集成 {#typical-ide-integration}

```bash
# 当一次 verify 运行因内核规则拒绝而失败时，IDE 会以结构化失败数据
# 调用外部命令，并将排名靠前的建议渲染为代码操作。
verum proof-repair --kind unbound-name --field name=foo_lemma --format json \
| jq '.suggestions[0]'
```

当用户在代码操作上选择“More info（更多信息）”时，每条建议中的文档链接会在浏览器中打开。

## 组合自定义修复引擎 {#composing-custom-repair-engines}

项目本地引擎可以与默认目录并列接入——例如 LLM 修复适配器、感知 MSFS 语料库的适配器、项目本地快捷方式目录。CLI 接口保持不变；合并后的建议会按评分重新排序，评分相同时按来源顺序打破平局。

## 未来集成 {#future-integration}

当前的 CLI 需要用户手动提供 `--kind` 和结构化字段。自然的生产路径是自动投影：在 `verum verify` 期间发生的每一次内核拒绝都会映射到带类型的失败类别，诊断发射器会内联调用修复引擎，IDE 消费端无需额外启用即可在每一条类型错误 / 精化失败 / 内核拒绝诊断中看到排序后的修复建议。

该投影机制正在推进中；CLI 接口现已率先交付，以便外部工具链今天即可针对稳定的 JSON 模式进行对接。

## 交叉引用 {#cross-references}

- **[验证 → 反例](/zh/docs/verification/counterexamples)** — 当 SMT 返回 SAT 时，模型即是失败细节；该修复引擎是其*构造性*互补。
- **[策略目录](/zh/docs/tooling/tactic-catalogue)** — 许多修复片段都引用了策略调用（`apply auto;`、`mount X;`）；该目录是策略形态的唯一权威来源。
- **[参考 → 术语表](/zh/docs/reference/glossary)** — 错误码说明的交叉链接。
