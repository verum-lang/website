---
sidebar_position: 12
title: 证明草拟
description: "Verum 文档：证明草拟。"
locale: "zh"
canonicalId: "tooling/proof-drafting"
canonicalSha256: "5c97ea1bd813ebdb"
slug: "/zh/docs/tooling/proof-drafting"
---

# `verum proof-draft` — 零摩擦证明草拟 {#verum-proof-draft-zero-friction-proof-drafting}

`verum proof-draft` 是 Verum **排序策略建议引擎**的 IDE / REPL / CI 接口。给定定理名称 + 聚焦目标描述 + 可用引理列表，它会输出带理由、评分与分类的排序下一步策略建议 —— 这正是你在 IDE 中将鼠标悬停于未决证明目标上方时看到的数据。

## 快速开始 {#quick-start}

一个包含有界引理与定理的可运行文件，其未决目标可直接传入 `verum proof-draft`：

```verum
lemma succ_strictly_greater(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + 1 > n
{
    proof by auto
}

theorem double_nonneg(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + n >= 0
{
    proof by auto
}

fn clamp_nonneg(x: Int) -> Int {
    if x < 0 { 0 } else { x }
}

fn main() {
    let v = clamp_nonneg(7);
    assert(v + 1 > v);
    assert(v + v >= 0);
    print(f"proof-draft goal checked: v={v}");
}
```

## 心智模型 {#mental-model}

一个聚焦的证明状态包含：

- 一个**目标（goal）** —— 你当前正试图证明的命题。
- 一个**定理名称（theorem name）** —— 证明体的归属者，用于诊断归属。
- 一组作用域内的**可用引理（available lemmas）**，每条引理带有名称、签名以及谱系（`core` / `corpus` / 项目本地）。

建议引擎将该状态投影为一个排序后的**建议**列表。每条建议包含：

- `snippet` —— 可直接插入的策略调用（例如 `apply succ_pos`）。
- `rationale` —— 单行依据说明。
- `score` —— 位于 `[0, 1]` 之间的可能性评分。
- `category` —— `lemma` / `tactic` / `navigation` / `rewrite` / `llm`。

CLI 充当传输层：你的编辑器 / 构建脚本 / shell 通过调用它并读取结构化输出即可获取结果。同样的建议也会出现在 IDE 悬停面板、代码操作列表和自动补全项中。

## 子命令 {#subcommand}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

`--lemma` 标志可重复传入，并使用 `:::` 作为多组分分隔符（选择它是为了避免与标识符、类型及常见 shell 元字符冲突）：

```text
--lemma name:::signature[:::lineage]

  name      — 稳定标识符（通过 `apply name` 引用的名称）
  signature — 美化打印的类型 / 命题表示
  lineage   — 来源标签，若省略则默认为 "corpus"
```

示例：

```bash
$ verum proof-draft \
    --theorem thm \
    --goal "forall x. x > 0 -> succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core" \
    --max 5
Goal: forall x. x > 0 -> succ(x) > 0
Theorem: thm
Suggestions (5):

  1. [1.00 | lemma] apply succ_pos;
     ↪ lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0
  2. [0.60 | navigation] intro h;
     ↪ goal is a Π-type / implication — introduce the hypothesis as `h`
  3. [0.20 | tactic] apply auto;
     ↪ automated formal verification + tactic-registry search (verify=formal)
  4. [0.18 | tactic] apply lia;
     ↪ linear-integer-arithmetic decision procedure (kernel-checkable witness)
  5. [0.16 | tactic] apply decide;
     ↪ boolean-tautology truth-table decision (kernel-checkable witness)
```

`--max` 用于截断排序列表（默认为 5）。`--format json` 会输出适合 IDE 集成的结构化载荷：

```json
{
  "schema_version": 1,
  "theorem": "thm",
  "goal": "forall x. x > 0 -> succ(x) > 0",
  "suggestion_count": 5,
  "suggestions": [
    { "snippet": "apply succ_pos;", "rationale": "lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0", "score": 1.0000, "category": "lemma" },
    { "snippet": "intro h;", "rationale": "goal is a Π-type / implication — introduce the hypothesis as `h`", "score": 0.6000, "category": "navigation" },
    { "snippet": "apply auto;", "rationale": "automated formal verification + tactic-registry search (verify=formal)", "score": 0.2000, "category": "tactic" },
    { "snippet": "apply lia;", "rationale": "linear-integer-arithmetic decision procedure (kernel-checkable witness)", "score": 0.1800, "category": "tactic" },
    { "snippet": "apply decide;", "rationale": "boolean-tautology truth-table decision (kernel-checkable witness)", "score": 0.1600, "category": "tactic" }
  ]
}
```

## 排序契约 {#ranking-contract}

默认引擎遵循三条规则：

1. **直接合一优先。** 结论在结构上与目标匹配的引理得分为 1.0 并排在第一位。
2. **Π 形目标提供 `intro`。** 当目标为量词或蕴含式时，引擎会以 ≥ 0.6 的评分提供相应的导航步骤（如 `intro h`、`witness e` 等）。
3. **始终提供兜底方案。** 即使不存在直接匹配，引擎也会输出兜底策略候选（评分为 0.20 的 `apply auto;`、评分为 0.18 的 `apply lia;` 以及评分为 0.16 的 `apply decide;`），确保用户不会收到空列表。

零分建议会被过滤：签名与目标不共享任何结构元素的引理会被丢弃（避免出现杂乱的 `apply unrelated_lemma;`）。

## 验证契约 — `verum proof-draft` {#validation-contract}

处理器会预先校验输入并输出可操作的错误信息：

| 规则 | 错误信息 |
|---|---|
| `--theorem` 为空 | `--theorem must be non-empty` |
| `--goal` 为空 | `--goal must be non-empty` |
| `--max 0` | `--max must be > 0` |
| `--format` 不是 `plain` / `json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` 格式错误（缺少 `:::`） | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` 的 `name` 为空 | `--lemma name component must be non-empty` |
| `--lemma` 的 `signature` 为空 | `--lemma signature component must be non-empty` |

每条规则都会产生非零退出码，以便 CI 流水线依赖该契约。

## 典型 IDE 集成 {#typical-ide-integration}

从任意编辑器的“显示建议”钩子中提取的简单 shell 循环：

```bash
verum proof-draft \
  --theorem "$THEOREM" \
  --goal "$FOCUSED_GOAL" \
  --lemma "$LEMMA1:::$SIG1:::$LINEAGE1" \
  --lemma "$LEMMA2:::$SIG2:::$LINEAGE2" \
  --format json \
| jq -r '.suggestions[] | "\(.score)\t\(.snippet)"'
```

按 IDE 进行缓存是调用方的职责；CLI 本身是无状态的。

## 在证明中使用建议 {#using-suggestions-in-your-proofs}

当 IDE 返回排序列表时，自然的工作流是将排名第一的建议应用到未决证明体中并重复该过程：

```verum
@verify(formal)
theorem succ_strictly_positive(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        // 建议 #1: apply succ_pos;
        apply succ_pos
    };
```

如果建议 #1 没能闭合目标，请注意引擎是在**原始**状态上运行的 —— 请针对部分证明所产生的新目标重新调用 `verum proof-draft`。大多数 IDE 集成会在每次按键后自动刷新。

## 组合自定义建议引擎 {#composing-custom-suggestion-engines}

`verum proof-draft` CLI 运行的是 `DefaultSuggestionEngine`。库与 IDE 集成可以实现并组合额外的 `verum_verification::proof_drafting::SuggestionEngine` 后端——例如提议适配器或注册表搜索模糊匹配器——并在向用户展示之前按评分合并并重新排序其 `Suggestion` 列表。

## 交叉引用 {#cross-references}

- **[策略目录](/zh/docs/tooling/tactic-catalogue)** — 每条建议所基于的底层组合子接口。
- **[证明修复](/zh/docs/tooling/proof-repair)** — 当目标*失败*时，向修复引擎请求排好序的结构化修复方案。
- **[验证 → 策略 DSL](/zh/docs/verification/tactic-dsl)** — 建议所编译生成的证明脚本语法。
- **[验证 → 证明](/zh/docs/verification/proofs)** — 完整的证明体语法与执行模型。
