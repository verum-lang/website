---
sidebar_position: 17
title: LLM 策略协议
description: "Verum 文档：LLM 策略协议。"
locale: "zh"
canonicalId: "tooling/llm-tactic"
canonicalSha256: "a0f791f7cf0f8395"
slug: "/zh/docs/tooling/llm-tactic"
---

# `verum llm-tactic` — LCF 风格快速失败（Fail-Closed）的 LLM 证明提议器 {#verum-llm-tactic-lcf-style-fail-closed-llm-proof-proposer}

Verum 是首个**通过构造保证** LLM 辅助可靠性的证明助手。LLM 可以为任何目标提议策略序列，但该提议在提交前**始终会由内核重新检查**。只要内核拒绝了其中任意一步，整个提议就会被丢弃，审计追踪也会记录该次拒绝。

LLM 绝不会绕过内核。这正是推广后的 LCF 原则：无论由谁或由什么工具提议，每一个项都必须经过内核检查。

## 快速开始 {#quick-start}

下面是一个已验证的算术证明目标，可通过 `verum llm-tactic` 提议、审计并重放其证明记录：

```verum
/// A verified arithmetic goal whose proof transcript can be proposed and audited via `verum llm-tactic`.
theorem sum_nonneg_pair(a: Int, b: Int)
    requires a >= 0 && a < 1_000_000 && b >= 0 && b < 1_000_000
    ensures a + b >= 0
{
    proof by auto
}

fn combine_scores(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let total = combine_scores(42, 58);
    assert_eq(total, 100);
    print(f"llm-tactic verified score: {total}");
}
```

## 心智模型 {#mental-model}

该协议由四个部分组成：

1. **目标摘要** — 对当前聚焦证明状态的类型化投影（定理名称 + 命题 + 假设 + 作用域内引理 + 最近策略历史 + 作用域内框架公理）。
2. **LLM 适配器** — 为目标提议一条策略序列。返回模型 ID + 提示词哈希 + 补全结果哈希 + 解析后的策略序列。
3. **内核检查器** — 针对目标重新检查每一步提议。快速失败（Fail-closed）：任何检查器无法*证明*其可靠性的步骤都会被拒绝。
4. **审计追踪** — 按模型 ID + 提示词哈希 + 补全哈希键控的仅追加事件日志，从而保证每份证明都可从日志中复现。

`verum llm-tactic propose` 负责端到端编排一轮协议执行。

## 子命令参考 {#subcommand-reference}

```bash
verum llm-tactic propose --theorem <T> --goal <G> \
                         [--lemma name:::signature]… \
                         [--hyp name:type]… \
                         [--history step]… \
                         [--model <ID>] \
                         [--hint <TEXT>] \
                         [--persist] [--audit <PATH>] \
                         [--format plain|json]

verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]

verum llm-tactic models [--format plain|json]
```

### `propose` {#propose}

执行一轮协议：向已配置的适配器请求一条策略序列；通过检查门禁重新检查每一步；输出判定结果。传入 `--hint <TEXT>` 会运行 `echo` 适配器（按 `--model` 标注，默认为 `mock`）；省略 `--hint` 则会运行 `mock` 适配器及其默认序列（`intro`、`auto`）。

```bash
$ verum llm-tactic propose \
    --theorem succ_pos_thm \
    --goal "succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0" \
    --hint "intro
apply succ_pos
auto"
Theorem      : succ_pos_thm
Goal         : succ(x) > 0
Model        : mock
Prompt hash  : 3ac10fee5b9d4a3a699af43b61366a8119d7906ae1adc36d454807b1031794fd

Verdict      : ACCEPTED (3 step(s) kernel-checked)
```

一个无效提议的示例：

```bash
$ verum llm-tactic propose --theorem t --goal P \
    --hint "completely_invalid_step"
Theorem      : t
Goal         : P
Model        : mock
Prompt hash  : 7ef935c142f7d30b8f10757742bc366df6633c2dbe63ec2ef24fe43cf2a90ea4

Verdict      : REJECTED
  failed at step #1
  reason : unrecognised tactic shape 'completely_invalid_step' — accept only `apply NAME` or canonical tactics
```

（内核拒绝会产生非零退出码；CI 会自动捕获这一点。）

### `audit-trail` {#audit-trail}

从磁盘读取所有已记录的事件：

```bash
$ verum llm-tactic audit-trail --format json
{
  "schema_version": 1,
  "path": "target/.verum_cache/llm-proofs.jsonl",
  "count": 4,
  "events": [
    { "kind": "LlmInvoked", "model_id": "mock", "theorem": "thm_0",
      "prompt_hash": "...", "completion_hash": "...",
      "tactic_count": 2, "elapsed_ms": 0, "timestamp": 1714478400 },
    { "kind": "KernelAccepted", "model_id": "mock", "theorem": "thm_0",
      ..., "steps_checked": 2, "timestamp": 1714478400 },
    ...
  ]
}
```

每条事件都携带 **model_id + prompt_hash + completion_hash**，因此证明是可复现的：用相同的提示词重新运行适配器应当生成相同的补全结果，内核则会以完全相同的方式重新检查它。

### `models` {#models}

列出可用的适配器：

```bash
$ verum llm-tactic models
Available LLM tactic adapters (V0):

  mock
    Deterministic mock adapter — returns a canned tactic sequence.
    Used for tests + golden-CI shape pinning.
  echo
    Echo adapter — emits the user-supplied --hint text as the tactic
    sequence.  Useful when you have a pre-computed sequence and want
    the LCF-style kernel re-check loop without an actual model in the
    loop.

Production cloud / on-device adapters plug in via the same trait
without CLI changes.
```

## 四种事件类型 {#the-four-event-kinds}

每轮协议执行会产生 1–2 条审计事件：

| 事件 | 触发时机 |
|---|---|
| `LlmInvoked` | 已查询适配器并返回了提议（无论内核结果如何）。 |
| `KernelAccepted` | 内核成功重新检查了每一步。 |
| `KernelRejected` | 内核至少拒绝了一个步骤（携带 `failed_step_index` + `reason`）。 |
| `ProtocolError` | 适配器自身发生错误（传输 / 配置 / 拒绝响应）。 |

成功的一轮会发出 `LlmInvoked` + `KernelAccepted`。被拒绝的一轮会发出 `LlmInvoked` + `KernelRejected`。适配器失败则仅发出 `ProtocolError`。

## 验证契约 — `verum llm-tactic propose` {#validation-contract}

| 规则 | 错误 |
|---|---|
| `--theorem` 为空 | `--theorem must be non-empty` |
| `--goal` 为空 | `--goal must be non-empty` |
| `--format` 不是 `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` 格式错误（缺少 `:::`） | ``--lemma must be `name:::signature`, got `<value>` `` |
| `--lemma` 的名称或签名为空 | `--lemma name + signature must be non-empty` |
| `--hyp` 格式错误（缺少 `:`） | ``--hyp must be `name:type`, got `<value>` `` |
| `--hyp` 的名称或类型为空 | `--hyp name + type must be non-empty` |
| 内核拒绝了该提议 | 非零退出码，`kernel rejected the LLM proposal` |

## 持久化 {#persistence}

默认情况下，审计追踪仅在单次 `propose` 调用期间驻留内存。传入 `--persist` 可将事件刷新写入磁盘：

```bash
verum llm-tactic propose --theorem foo --goal P \
    --persist --audit target/.verum_cache/llm-proofs.jsonl
```

未指定 `--audit` 时，默认路径为 `target/.verum_cache/llm-proofs.jsonl`（相对于项目清单所在目录）。

## 快速失败（Fail-Closed）契约 {#the-fail-closed-contract}

该协议的决定性不变量是：**内核判定具有权威性**。无论 LLM 提议了什么，也无论审计追踪记录了什么，将策略序列提交到证明体的唯一途径就是让内核接受每一步。

这意味着：

- 存在缺陷的 LLM（编造不存在的策略幻觉）总是会产生 `KernelRejected` 事件。证明体保持不变。
- 恶意适配器（试图注入 `apply axiom_of_choice` 来证明 `False`）无法得逞，除非 `axiom_of_choice` 本身已经是作用域内合法的框架引用——而在这种情况下，由用户对该信任负责。
- 网络故障（云端 LLM 不可达）会产生 `ProtocolError` 事件。证明体保持不变；用户可以重试或切换适配器。

在每一种失败模式下，**内核都是唯一事实来源**。

### 检查边界 {#checking-boundary}

在 CLI 中，`verum llm-tactic propose` 运行来自 `verum_verification::llm_tactic` 的 `PatternKernelChecker`，对照标准策略清单校验每一步的策略头（tactic head），并验证每个 `apply NAME` 目标均出现在所传入的 `--lemma` 列表中。持有活动 `verum_kernel::AxiomRegistry` 的库与编译器调用方可使用 `KernelInferChecker`，依据已注册的公理与定义强制执行经内核认证的 `apply NAME` 解析；完整的语义证明消解则通过 `verum verify` 与 `verum elaborate-proof` 完成。

## 本地与云端 {#local-vs-cloud}

CLI 当前自带两个参考适配器（用于确定性测试运行的 `mock`，以及用于通过 `--hint` 手动传入序列的 `echo`）。外部的本地端侧适配器或远程 HTTP 适配器通过同一 Rust 接口 `verum_verification::llm_tactic::LlmTacticAdapter` 接入，并经过完全相同的 `KernelGate` 重检与 JSONL `AuditTrail` 记录（包含 `model_id`、`prompt_hash` 和 `completion_hash`）。

## CI 用法 {#ci-usage}

在回归测试语料库中固定审计追踪的事件计数，以便第一时间发现未来的提议回归问题：

```bash
# 在使用 `verum llm-tactic propose --persist` 记录提议之后：
EXPECTED_ACCEPTS=42
ACCEPTS=$(verum llm-tactic audit-trail --format json \
          | jq '[.events[] | select(.kind == "KernelAccepted")] | length')
[ "$ACCEPTS" -eq "$EXPECTED_ACCEPTS" ] || exit 1
```

审计追踪同时也是**证明历史审计**的基线：评审人员可以运行 `verum llm-tactic audit-trail` 查看具体哪些步骤是由哪个模型提议的，从而对语料库中由 LLM 辅助完成的证明做出知情的信任决策。

## 交叉引用 {#cross-references}

- **[策略目录](/zh/docs/tooling/tactic-catalogue)** — 每个提议策略都必须遵守的组合子接口。
- **[证明草拟](/zh/docs/tooling/proof-drafting)** — 不依赖 LLM 的排序建议路径；适用于不希望引入模型的 IDE 悬停面板。
- **[证明修复](/zh/docs/tooling/proof-repair)** — 当内核拒绝时，向修复引擎请求排好序的结构化修复方案。
- **[验证 → 反例](/zh/docs/verification/counterexamples)** — 当 SMT 对内核拒绝的步骤返回 SAT 时，反例模型即为其失败细节。
