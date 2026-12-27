---
sidebar_position: 18
title: 证明 REPL
description: "Verum 文档：证明 REPL。"
locale: "zh"
canonicalId: "tooling/proof-repl"
canonicalSha256: "008b0170a7937cc2"
slug: "/zh/docs/tooling/proof-repl"
---

# `verum proof-repl` — 带分步反馈的实时证明 REPL {#verum-proof-repl-live-proof-repl-with-stepwise-feedback}

`verum proof-repl` 是证明 REPL 状态机的非交互式批处理驱动器。您可以全部在 shell 中应用策略、通过撤销 / 重做（undo / redo）导航、请求提示，并将生成的证明树导出为 Graphviz DOT，同时在每一步获得完整的内核级反馈。

它面向三类受众而设计：

- **数学家**：在脚本文件中一步一步推敲证明，并确定性地重放（replay）它。
- **IDE / TUI 集成**（自然的生产消费端）：嵌入同一套状态机，并将其作为面板呈现。
- **CI 脚本**：将证明抄本（proof transcript）固定为回归测试。

## 快速开始 {#quick-start}

一个小型算术引理与可执行检查，可直接在 `verum proof-repl` 中分步执行：

```verum
/// A small arithmetic lemma suitable for stepwise replay in `verum proof-repl`.
lemma add_comm_int(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}

fn sum_pair(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let lhs = sum_pair(13, 29);
    let rhs = sum_pair(29, 13);
    assert_eq(lhs, rhs);
    print(f"proof-repl lemma checked: {lhs} == {rhs}");
}
```

## 心智模型 {#mental-model}

一个 REPL 会话包含三部分：

1. 一个**定理**（名称 + 当前聚焦命题）以及内核检查器用于校验 `apply NAME` 步骤的**引理作用域**。
2. 一个记录已接受策略的**历史栈**——每次 `apply` 成功时入栈。`undo` 将栈顶弹出至重做栈；在 `undo` 之后执行新的 `apply` 会清空重做栈。
3. 一棵**证明树**——由已接受步骤构成的有向无环图，适合可视化为 Graphviz DOT。

每条命令都会产生一条带类型的响应，其中包含新状态的快照以及步骤裁决（Accepted / 附带原因的 Rejected / NoOp / Hints / Tree）。被拒绝的步骤**不会修改状态**——LCF 的失败关闭（fail-closed）契约贯穿始终。

批处理 CLI 会话（`DefaultReplSession`）通过 `PatternKernelChecker` 校验每一步策略（检查标准策略形态，并依据传入的 `--lemma` 作用域解析 `apply NAME`）。完整的语义证明消解由 `verum verify` 与 `verum elaborate-proof` 执行。

## 子命令参考 {#subcommand-reference}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]

verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

### `batch` {#batch}

以非交互方式运行一串 REPL 命令。命令可来自文件（`--commands`）和/或重复的 `--cmd` 标志；两路命令流按 CLI 顺序拼接（文件优先，随后为内联命令）。

#### 命令脚本语法 {#command-script-syntax}

每行一条命令。空行和 `#` 注释会被跳过。

| 行内容 | 命令 |
|---|---|
| `apply <tactic>`（或直接写 `<tactic>`） | 应用一条策略。 |
| `undo` | 撤销上一个已接受的步骤。 |
| `redo` | 重新应用最近一次被撤销的步骤。 |
| `status` | 打印当前未闭目标快照。 |
| `show-goals` | 与 `status` 相同（别名）。 |
| `show-context` | 与 `status` 相同（作用域中的假设与引理）。 |
| `visualise`（或 `visualize`） | 将当前证明树渲染为 DOT。 |
| `hint` | 最多返回 5 条按排名排序的下一步建议。 |
| `hint <N>` | 最多返回 `N` 条建议。 |
| `# anything` | 注释，跳过。 |

为方便使用，不匹配任何关键字的裸行会被视为 `apply <line>`——`intro` 与 `apply intro` 等价。

#### 纯文本输出 {#plain-output}

```bash
$ verum proof-repl batch \
    --theorem succ_pos \
    --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --cmd "intro h" \
    --cmd "apply succ_pos_lemma" \
    --cmd "auto" \
    --cmd visualise
REPL transcript (4 command(s) executed):

  [  1] ✓ apply  intro h  (0ms)  history=1
  [  2] ✓ apply  apply succ_pos_lemma  (0ms)  history=2
  [  3] ✓ apply  auto  (0ms)  history=3
  [  4] visualise:
         digraph proof_tree { ... }

Summary:
  Accepted      3
  Tree          1

Final state:
  history_depth : 3
  redo_depth    : 0
  applied_steps : 3 step(s)
```

#### JSON 输出 {#json-output}

结构化载荷适用于 IDE / CI 消费：

```json
{
  "schema_version": 1,
  "count": 4,
  "responses": [
    { "kind": "Accepted", "tactic": "intro h", "elapsed_ms": 0,
      "snapshot": { "theorem_name": "succ_pos", "goals": [...], "focused_goal_id": 0,
        "focused_proposition": "succ(x) > 0", "open_goals": ["succ(x) > 0"],
        "applied_steps": ["intro h"], "history_depth": 1, "redo_depth": 0 } },
    { "kind": "Accepted", "tactic": "apply succ_pos_lemma", "elapsed_ms": 0, ... },
    { "kind": "Accepted", "tactic": "auto", "elapsed_ms": 0, ... },
    { "kind": "Tree", "dot": "digraph proof_tree {\n  ...\n}" }
  ],
  "summary": { "Accepted": 3, "Tree": 1 },
  "final_state": { "theorem_name": "succ_pos", "goals": [], "focused_goal_id": null,
    "focused_proposition": "", "open_goals": [],
    "applied_steps": ["intro h", "apply succ_pos_lemma", "auto"],
    "history_depth": 3, "redo_depth": 0 }
}
```

#### 退出码 {#exit-code}

`batch` 在发生**任何内核拒绝**时均以非零退出码退出——这就是面向 CI 的契约：任何破坏先前已接受（Accepted）抄本的回归都会导致构建失败。

### `tree` {#tree}

应用一串 `--apply <STEP>` 标志，并将生成的证明树输出为 Graphviz DOT。在语义上等价于命令全为 `apply` 且末尾带一条 `visualise` 的 `batch`，但仅输出 DOT——不含抄本，也不含摘要。可通过管道传给 Graphviz：

```bash
verum proof-repl tree \
    --theorem succ_pos --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --apply "intro h" \
    --apply "apply succ_pos_lemma" \
    --apply auto \
| dot -Tsvg -oproof.svg
```

发生任何内核拒绝时以非零退出码退出。

## 验证契约 — `verum proof-repl batch` {#validation-contract}

| 规则 | 错误 |
|---|---|
| `--theorem` 为空 | `--theorem must be non-empty` |
| `--goal` 为空 | `--goal must be non-empty` |
| `--format` 不是 `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` 格式错误（缺少 `:::`） | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` 的名称或签名为空 | `--lemma name + signature must be non-empty` |
| 裸 `apply` 缺少策略 | `line <N>: apply: tactic must be non-empty` |
| 命令脚本语法错误 | `line <N>: <error>` |
| `batch` 期间发生任何拒绝 | 非零退出码，``REPL rejected `<tactic>`: <reason>`` |
| `tree` 期间发生任何拒绝 | 非零退出码，``tree: kernel rejected `<tactic>`: <reason>`` |

## 引理作用域 {#lemma-scope}

`--lemma name:::signature[:::lineage]` 标志与 **[证明草拟](/zh/docs/tooling/proof-drafting)** 接口保持一致：作用域中的每条引理都会被内核检查器识别为合法的 `apply NAME` 目标。`lineage` 默认为 `repl`。

```bash
--lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core"
--lemma "add_comm:::∀ a b. a + b = b + a:::corpus"
```

## 证明树 DOT 格式 {#the-proof-tree-dot-format}

每个已接受的步骤都会成为一个节点；有向边将后继步骤串联起来：

```dot
digraph proof_tree {
  rankdir=TB;
  node [shape=box, style=rounded];
  goal_root [label="goal: succ(x) > 0", style="rounded,filled", fillcolor=lightblue];
  step_1 [label="1: intro h\n(0ms)"];
  step_2 [label="2: apply succ_pos_lemma\n(0ms)"];
  step_3 [label="3: auto\n(0ms)"];
  goal_root -> step_1;
  step_1 -> step_2;
  step_2 -> step_3;
}
```

可通过管道传给 `dot -Tsvg` / `dot -Tpng` 进行可视化；渲染后的图形可嵌入自动论文生成器的输出中（参见 **[自动论文生成器](/zh/docs/tooling/auto-paper)**）。

## CI 用法 {#ci-usage}

固定一份证明抄本，使未来对语料库的任何变更都能立即暴露出来：

```bash
# .github/workflows/proof-regression.yml
verum proof-repl batch \
    --theorem ring_add_comm \
    --goal "forall a b. a + b = b + a" \
    --commands proofs/ring_add_comm.repl
```

任何内核级回归或 `apply` 目标重命名都会产生非零退出码，从而使构建失败。`.repl` 文件是人类可读的证明脚本——易于 diff，也易于评审。

## 心智模型小结 {#mental-model-summary}

- REPL 会话将未闭目标栈从初始定理一步一个 `apply` 地推进至空栈。
- 每条命令都会产生一条带类型的响应（Accepted / Rejected / Undone / Redone / NoOp / Hints / Tree / Status / Error）。
- 支持重做的历史栈使交互式探索成本极低：撤销错误的一步，尝试另一条路径。
- 证明树记录每一个已接受的步骤，用于可视化与文档生成。
- `batch` 是非交互式驱动器；交互式 TUI 是同一套状态机的另一个消费端。

## 交叉引用 {#cross-references}

- **[策略目录](/zh/docs/tooling/tactic-catalogue)** — 每条策略都必须遵守的组合子接口。
- **[证明草拟](/zh/docs/tooling/proof-drafting)** — 当在某个目标上卡住时，REPL 的 `hint` 命令消费同一套建议引擎。
- **[证明修复](/zh/docs/tooling/proof-repair)** — 当某个步骤失败时，修复引擎生成按排名排序的结构化修复方案。
- **[LLM 策略协议](/zh/docs/tooling/llm-tactic)** — 允许 LLM 提议策略的 LCF 风格失败关闭循环；REPL 内核检查器使用的是同一套接口。
- **[自动论文生成器](/zh/docs/tooling/auto-paper)** — 每个渲染出的定理都可以为其论文草稿嵌入自身的证明树（DOT）。
