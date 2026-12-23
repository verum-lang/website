---
id: "page:/zh/blog/ai-agents-tests-and-proofs"
slug: "/zh/blog/ai-agents-tests-and-proofs"
title: "AI 生成的补丁通过了所有输入测试，还要审查什么？"
description: "改动分支条件，八条断言全部通过。换个实验，只把一条断言改错，证明仍能通过。用 Verum 复现这两种结果。"
publishedAt: "2026-10-28"
authors: ["Verum 团队"]
tags: ["ai-agents", "testing", "contracts", "verification"]
locale: "zh"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "07b16a8cf9907e44"
---

# AI 生成的补丁通过了所有输入测试，还要审查什么？ {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Verum 工程博客](/zh/blog) · 3 / 3 · *发布于 2026-10-28 · Verum 团队*

试着和编程智能体一起做一次代码审查。问问它，把 `if ready && requested` 简化为 `if requested` 是否安全。支持这种改法的理由很直观。辅助函数计算结果时已经检查了 `ready`，测试也覆盖了三个布尔输入的所有组合。

在下面的例子里，改过的程序确实通过了全部八条断言。验证器却发现，有两组输入会使同一处调用违反辅助函数的契约。我们先复现这两项结果，再反过来做个实验，只改错一条断言。

## 完整的返回值表 {#the-feedback-loop-can-validate-its-own-misunderstanding}

把这段 [Verum 示例代码](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr)保存为 `contracted_transition.vr`。入口函数对 `publish` 的每一种输入组合都测试一次。这里的发布操作只产生一个布尔值，表示是否发布。进程不会向外发送任何消息。

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn checked_finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    let permission = ready;
    finish(permission, accepted)
}

fn publish(ready: Bool, requested: Bool, accepted: Bool) -> Bool
    ensures result == (ready && requested && accepted)
{
    if ready && requested {
        checked_finish(ready, accepted)
    } else {
        false
    }
}

fn main() {
    assert(!publish(false, false, false));
    assert(!publish(false, false, true));
    assert(!publish(false, true, false));
    assert(!publish(false, true, true));
    assert(!publish(true, false, false));
    assert(!publish(true, false, true));
    assert(!publish(true, true, false));
    assert(publish(true, true, true));
    print("contracted-transition: all input cases passed");
}
```

分别运行以下三条命令，以免其中一条失败后，看不到下一条的结果。

```sh
verum check contracted_transition.vr
verum run --interp contracted_transition.vr
verum verify contracted_transition.vr
```

程序打印 `contracted-transition: all input cases passed`。[验证报告](/zh/docs/architecture/verification-pipeline)显示三个函数的契约均已证明，还列出 `main: no obligations`。请记住最后这一行。

## 去掉一项保护条件 {#more-execution-is-not-necessarily-more-discrimination}

在 `publish` 中只改动下面这一处，再执行一遍全部三条命令。

```diff
-    if ready && requested {
+    if requested {
```

`check` 通过了。解释器打印的消息和原来一字不差。验证报告中，`finish` 和 `checked_finish` 仍然通过了验证。出错的是 `publish`。

```text
Counterexample:
  ready = false
  requested = true

Violates: call to 'checked_finish' requires ready (precondition)
```

函数有三个参数，为什么反例中没有 `accepted`？把验证器给出的两个值代入，看看会发生什么。

| `accepted` | 原来的执行路径 | 修改后的执行路径 | 两者的返回值 |
|---|---|---|---|
| `false` | 跳过调用 | `checked_finish(false, false)` | `false` |
| `true` | 跳过调用 | `checked_finish(false, true)` | `false` |

两次调用在 `accepted` 的值起作用之前就违反了 `requires ready`。用解释器运行时，`finish` 中的 `ready && accepted` 仍然算出 `false`，恰好符合第三条和第四条断言的预期。给返回值表增加再多行，也无法区分这两条执行路径。

如果智能体把两个辅助函数的 `requires ready` 都删掉呢？这会改变所有调用方都要遵守的参数约束，还会产生新的证明义务。对于 `finish(false, true)`，函数体返回 `false`，而 `ensures result == accepted` 要求返回 `true`。契约的改动需要单独审查。

## 这次只把测试改错 {#the-evaluator-itself-can-be-wrong}

恢复原来的分支条件，只改 `main` 中的最后一条断言。

```diff
-    assert(publish(true, true, true));
+    assert(!publish(true, true, true));
```

这次解释器在断言处停止。验证器仍然报告三个函数的契约均已证明，并显示 `main: no obligations`。错误出在断言的预期值。三个函数的契约都没有变。

把结果放在一起比较。两次修改都从原始文件开始。

| 源码 | `check` | `run --interp` | `verify` |
|---|---|---|---|
| 原始版本 | 通过 | 八条断言全部通过 | 三个函数的契约均已证明 |
| 去掉 `ready &&` | 通过 | 八条断言全部通过 | `publish` 中的调用不满足前置条件 |
| 将最后一条断言取反 | 通过 | `main` 中的断言失败 | 三个函数的契约均已证明 |

这两处小改动可以检验审查流程本身。如果自动化流程放过其中任何一种改动，就可以据此判断漏查了哪一项结果。

## 查看单个声明的验证证据 {#the-verum-workflow-we-want-to-make-ordinary}

还有一种办法可以检查这次调用。你需要 `jq` 和一个单独的工作进程，用于[从源码回放原生证明](/zh/docs/tooling/native-proof-replay)。为 `contracted_transition.vr` 的三个版本分别准备一个目录，在各自目录中执行下面的命令，以便保留全部三份报告。

```sh
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, accepted: .native.accepted, cases: .implementation.input_cases,
     obligations: [.implementation.obligations[]? |
       [.owner.declaration, .kind, .callee.declaration]], diagnostic}' report.json
```

对原始文件，返回的状态是 `verified`，`accepted` 字段为 `true`。选中的函数有八种输入组合。报告列出五项证明义务，其中三项是 `function_contract`。另外两项 `body_call` 分别对应 `publish` 调用 `checked_finish` 和 `checked_finish` 调用 `finish`。这是源码中两个不同的调用点。前面表格中的两行则是到达同一调用点的两组不同输入。

改动分支后，返回的状态是 `rejected`，`accepted` 字段为 `false`，诊断代码为 `type_mismatch`。消息指明了 `publish` 中的 `BodyCall` 证明义务。源码已经通过 `verum check`。这次类型不匹配是原生检查器在检查证明时发现的。

将断言取反的版本仍然得到 `verified`。比较完整报告里的 `source.sha256` 和 `source.span.sha256`。整个文件的哈希值变了，选中声明的哈希值却没有变。在这里，`main` 调用 `publish`。检查 `publish` 及其调用的辅助函数，并不会检查调用方对结果的预期。

## 应该要求智能体提供什么？ {#what-exists-and-what-remains-to-build}

三个工作进程的退出码都是 0，包括拒绝证明的那一个。请把请求和完整响应连同原样保存的源码、工具标识和退出状态一起保留。核对选中的声明及其验证结论。如果负向测试要揭示的是一次错误调用，就必须看到针对该调用的诊断。遇到不支持的语法或触及资源上限时，这项实验仍然没有结论。

对于这个补丁，请智能体说明分支条件如何保证程序执行到调用点时 `ready` 为真。原来的条件能保证这一点，拟议的改法却做不到。上面第一张表中的任意一行都足以说明，为什么即使每个返回值都符合预期，也应该拒绝这份补丁。

[端口号的例子](/zh/blog/verum-examined)检查契约是否完整表达了需求。[故障恢复的例子](/zh/blog/architecture-as-types)说明两次重试即使执行的操作不同，也可以得到相同的版本号。
