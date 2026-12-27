---
sidebar_position: 13
title: 证明修复
description: "Verum 文档：证明修复。"
locale: "zh"
canonicalId: "tooling/proof-repair"
canonicalSha256: "b8a03c61c26099a3"
slug: "/zh/docs/tooling/proof-repair"
---

# `verum proof-repair` — 结构化修复建议 {#verum-proof-repair-structured-repair-suggestions}

当内核拒绝某个项或类型检查器在某个证明义务上失败时，下游工具链（IDE / REPL / CLI）需要的不仅仅是一条错误消息——它需要按可能性排序的**可操作修复建议**、相关定理提示、深度链接文档，以及适用于 IDE 代码操作（code-action）的结构化字段。

`verum proof-repair` 即是该引擎的 CLI 接口。

## 快速开始 {#quick-start}

一个经过验证的函数，展示了当减法契约验证失败时 `verum proof-repair` 所建议的强化前置条件：

```verum
/// A bounded counter illustrating a contract obligation that `verum proof-repair`
/// diagnoses when a guard is missing and verifies once strengthened.
fn safe_decrement(n: Int) -> Int
    requires n > 0
    ensures result >= 0
{
    n - 1
}

fn main() {
    let after = safe_decrement(5);
    assert_eq(after, 4);
    print(f"repaired contract holds: safe_decrement(5) = {after}");
}
```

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
- `doc_link` — 可选的符号引用 URI（省略时为 `null`）。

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
$ verum proof-repair --kind apply-mismatch \
    --field lemma_name=add_comm \
    --field actual_conclusion="a + b == b + a" \
    --field goal="x + 0 == x"
Failure kind: apply-mismatch
Suggestions (2):

  1. [0.78 | has_placeholders] // `add_comm` concludes:  a + b == b + a
     ↪ applied lemma's conclusion does not unify with the current goal
  2. [0.35 | maybe_incorrect] apply auto;
     ↪ fall back to the auto tactic — automated proof search may discharge the goal automatically
```

```bash
$ verum proof-repair --kind refine-depth \
    --field refined_type=CategoricalLevel \
    --field predicate_depth=ω·2 \
    --format json
```

```json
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

:::note{title="占位 doc_link URI"}
`DefaultRepairEngine` 发出的 `doc_link` 字符串（例如
`https://docs.verum.lang/kernel/k-refine`）是符号化的规则引用 URI，
而非本网站上的可访问网页 URL。关于 Verum 内核规则的在线文档，请参阅
[验证 → 可信内核](/zh/docs/verification/trusted-kernel)。
:::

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
2. **将该类型声明为余归纳类型**（评分 0.35，`speculative`）——若您需要的是生产性（productive）而非良基（well-founded）自引用，请使用 `coinductive` 关键字（`type T is coinductive { ... };`），而非归纳类型声明。

### `universe` {#universe}

K-Univ 要求源类型的宇宙层级 ≤ 期望宇宙层级。

1. **添加显式宇宙提升（universe ascent）**（评分 0.8）——用 `Lift<T>(_)` 包装，或标注类型以提升宇宙层级。

### `fwax-not-prop` {#fwax-not-prop}

K-FwAx 仅允许 `Prop` 类型的框架公理体。任何其他类型都会允许用户公设任意可计算函数。

1. **重构为 `Prop` 值谓词**，或者
2. **使用常规定义性绑定**（`fn`、`const` 或 `type`）替代 `axiom` 声明，若您需要的是可计算定义。（注：`DefaultRepairEngine` 输出的原始注释片段将 `@def` 用作简写散文；Verum 并没有 `@def` 属性。）

### `adjunction` {#adjunction}

K-Adj-Unit / K-Adj-Counit 强制执行 α ⊣ ε 往返恒等式。

1. **检查往返恒等式**（评分 0.7）——在规范等价（gauge equivalence）意义下验证 `alpha_of(epsilon(α)) ≡ α`（或在余单位元侧验证对偶恒等式）。

### `type-mismatch` {#type-mismatch}

推断类型与期望类型不一致。

1. **添加显式转换 / 强制转型**（评分 0.75），或修复外围项。

### `unbound-name` {#unbound-name}

所引用的标识符在当前作用域中无法解析。

1. **添加 `mount`**（评分 0.8）——`mount <module>.{name};`。
2. **查询 `verum proof-draft`**（评分 0.5，`speculative`），使用 `verum proof-draft --theorem <T> --goal <G> --lemma <name:::signature>` 获取按排名排序的引理/策略候选项（注：`DefaultRepairEngine` 输出的原始注释片段会打印一个占位的 `verum proof-draft --suggest` 提示，该标志并非有效的 CLI 标志；参见[证明起草](/zh/docs/tooling/proof-drafting)）。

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

每条建议都会携带一个 `doc_link` 字段（`null` 或符号化规则引用 URI），连同 `snippet`、`rationale`、`applicability` 与 `score` 一并供 IDE 代码操作渲染使用。

## 组合自定义修复引擎 {#composing-custom-repair-engines}

项目本地引擎可以与默认目录并列接入——例如 LLM 修复适配器、感知 MSFS 语料库的适配器、项目本地快捷方式目录。CLI 接口保持不变；合并后的建议会按评分重新排序，评分相同时按来源顺序打破平局。

## 调用范围 {#future-integration}

`verum proof-repair` 在命令行上显式接受 `--kind` 与结构化的 `--field key=value` 输入，并以纯文本或带版本的 JSON（`schema_version: 1`）输出按评分排序的修复建议。IDE 集成与自动化脚本直接利用从编译器或验证诊断中提取的失败元数据调用该命令，而非在 `verum verify` 内部进行自动内联投影。

## 交叉引用 {#cross-references}

- **[验证 → 反例](/zh/docs/verification/counterexamples)** — 当 SMT 返回 SAT 时，模型即是失败细节；该修复引擎是其*构造性*互补。
- **[策略目录](/zh/docs/tooling/tactic-catalogue)** — 许多修复片段都引用了策略调用（`apply auto;`、`mount X;`）；该目录是策略形态的唯一权威来源。
- **[参考 → 术语表](/zh/docs/reference/glossary)** — 错误码说明的交叉链接。
