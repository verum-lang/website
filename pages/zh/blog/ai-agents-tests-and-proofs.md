---
id: "page:/zh/blog/ai-agents-tests-and-proofs"
slug: "/zh/blog/ai-agents-tests-and-proofs"
title: "AI 智能体、八个正确答案和一份被违反的契约"
description: "当所有输出都正确时，如何审查 AI 智能体对 Verum 代码的修改？我们追踪一次调用，寻找满足前置条件的输入，并核对证明究竟保证了什么。"
publishedAt: "2026-10-28"
authors: ["Verum 团队"]
tags: ["ai-agents", "testing", "verification", "architecture", "research"]
locale: "zh"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "8f6db5bc9710b8e0"
---

# AI 智能体、八个正确答案和一份被违反的契约 {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Verum 工程博客](/zh/blog) · 3 / 3 · *发布于 2026-10-28 · Verum 团队*

把一个接收三个布尔参数的函数交给编程智能体，让它测试所有输入组合。它可以列出完整的真值表，逐格核对一份独立编写的规格说明，却依然漏掉一个错误。

我们用[一段简短的 Verum 代码](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr)做一次审查练习。**除了返回值**，你还会让智能体记录什么？

## 完美的真值表里少了一个问题 {#the-feedback-loop-can-validate-its-own-misunderstanding}

函数 `publish(ready, requested, accepted)` 当且仅当三个实参都为真时才应返回真。若 `ready && requested` 成立，它就调用 `checked_finish(ready, accepted)`，否则返回假。辅助函数又调用 `finish`，其函数体计算 `ready && accepted`。两个辅助函数都要求调用时 `ready` 为真。

假设有人提议把分支条件简化为 `requested`，理由是 `finish` 反正还会检查是否就绪。在纸上展开布尔表达式，你会发现，就所有返回值而言，这个说法完全正确。可修改后的代码也允许程序用超出声明范围的参数调用辅助函数。

## 改一个条件，跟踪调用过程 {#more-execution-is-not-necessarily-more-discrimination}

```diff
-    if ready && requested {
+    if requested {
```

以 `(false, true, true)` 为例。原来的分支直接返回假。修改后的分支调用 `checked_finish(false, true)`。如果把函数体当作布尔公式求值，结果依旧为假。如果执行时检查前置条件，程序可能在调用处就停下来。

请智能体设计一个能区分这两条路径的测试。执行轨迹可以告诉我们辅助函数有没有运行。还可以追问，每次可达的调用是否都满足前置条件？[从源码重放证明的测试](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/finite.rs)在这个例子中检查了五项证明义务，包括三个函数各自的契约，以及两个调用点各自的前置条件。枚举输出会漏掉后面两项。

## 谁能修改验收标准？ {#a-green-target-can-move-while-the-agent-is-pursuing-it}

智能体可以通过删除 `requires ready` 让检查通过。这样一来，所有调用方都获得了一项新权限。将来实现 `finish` 时，开发者也许会在打开资源的那一刻就假定准备工作已经完成。是否扩大允许的输入范围，应由负责契约的人决定，并审查所有依赖该契约的实现。

我们会要求把契约改动单独列出来。有时，几行说明调用方现在多了哪些权限的文字，比一整页自动生成的测试更有用。

## 保留将来仍能复现的失败案例 {#repositories-evolve-their-obligations-must-survive}

保存最初的输入，并说明它为什么重要。如果重构时把辅助函数内联到了调用处，再去检查函数名就失去了意义。“就绪之前不得发布”这条规则仍可能成立。要采用这种表述，就得指出究竟哪一步执行了发布操作。这个布尔示例没有存储机制，也没有提供持久性保证。

## 核对报告背后的证据 {#the-report-is-another-artifact-to-verify}

做负向对照时，要记下拒绝发生在哪一步。缺少一个导入项就可能让进程以错误状态退出，检查器甚至还没看到那次调用。保存完整的原始源码、选中的声明、工具标识、命令、退出码和全部响应。另一位审查者应当能够重复运行，找到同一项证明义务。

## 重启让差别显现 {#why-stateful-systems-expose-the-weakness}

假设某项服务承诺，已确认的版本在重启后仍可读取。在写入请求入队之后、事务提交之前暂停写入进程。若服务确认了该版本，就停掉进程，重新打开存储，按标识符读取这个版本。只检查是否成功入队会漏掉数据丢失。一个从来不确认任何请求的服务也能逃过这项持久性检查。还需要单独规定进展条件，说明服务运转正常时必须在什么情况下答复客户端。

## 与 SYNARC 合作的经验 {#lessons-from-an-agent-developed-learning-system}

和 [SYNARC](https://synarc.ai) 一起研究学习系统时，我们遇到了同样的审查问题。下面三个例子展示了观测对象的选择如何影响结论。

### 合并两段历史什么时候才划算？ {#when-the-test-and-the-claim-agree-on-the-wrong-mathematics}

二元 Krichevsky–Trofimov（KT）预测器把每个符号的计数初值设为 ½。用 `Q` 表示它赋予某个有序符号串的概率。分别编码两个串时，第二个串开始前要把计数恢复为初值。拼接后编码则会沿用第一个串的计数。

如果给合并设定的固定权重是三分之一，拼接串的概率除以两个独立编码概率的乘积，所得比值大于三时，合并就划算。考虑十六个零后面再接十六个零，或者接十六个一。[Lean 模型](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/KTMerge.lean)从序列预测器的定义出发，推导出了这两个比值。

$$
\frac{Q(0^{32})}{Q(0^{16})\,Q(0^{16})}
=\frac{315208830571481}{62142696120150}>3,
$$

$$
\frac{Q(0^{16}1^{16})}{Q(0^{16})\,Q(1^{16})}
=\frac{1}{601080390}<1.
$$

独立抛掷一枚公平硬币时，这两个完整序列各自出现的概率都是 `2⁻³²`。第一个序列足以抵偿合并的代价。第二个序列还没扣除代价就已经吃亏。对于长度同为任意正整数 `n` 的两段相反符号，这种损失始终存在。出现 `j` 个一之后，预测下一个一的概率，分子同为 `j + 1/2`，合并后的分母却从 `j + 1` 增加到 `n + j + 1`，每一项因子都变小了。仅凭数据来自同一种分布，无法保证到达某个固定长度后合并必定有利。

证明第一个分数大于三只解决了算术问题。这个分数与预测器之间的关系另有[专门的检查和故意构造的错误命题](https://github.com/verum-lang/verum/blob/main/verification/external/lean/test_kt_merge.py)。

### 下一步动作能区分当前相同的观测 {#equal-observations-now-do-not-imply-equal-behavior-later}

只观察奇偶性时，状态 0 和 2 无法区分。对它们做一次除以二的整数除法，再观察奇偶性。现在一个是偶数，另一个是奇数。合并状态之前，要检查每个允许的动作能否保持所提出的等价关系。对于确定性转移，结合当前观测相同这一前提，就能用归纳法证明，在任何有限动作序列上，沿途的观测都相同。

### 重置可能抹掉正在评估的事件 {#a-successful-reset-can-erase-the-event-being-judged}

某个动作结束了一轮交互。重置后，系统拿到了下一轮的第一次观测。应该用哪个观测来训练针对原动作的预测器？[动作采集模型](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionCapture.lean)把这两个观测存入不同字段。即使重启成功，也补不回缺失的终止观测。

### 故意漏掉一条记录，检验评估工具 {#the-evaluator-itself-can-be-wrong}

[导出检查器](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_action_capture_export.py)把收到的记录与模型进行比较。哪些记录真正到达了检查器？如果生成文件时漏掉了整轮失败的交互，文件内部仍可能完全自洽。要发现这种遗漏，可以用一份独立记录已发出动作的日志核对导出文件。收到的所有案例都吻合，依然无法说明被遗漏的那一例。

## 揭示结果之前先固定预测 {#frontier-ai-adds-a-moving-evaluator}

对于自适应预测器，先保存预测值和产生它的状态版本，再让预测器看到下一次观测。对保存下来的预测评分，然后允许更新。作为对照，固定已有历史和随机取值，只改变未来的观测。如果先前的预测竟然变了，就要追查未来的信息从哪里泄漏到了过去。重复实验取得相同的好成绩，也可能只是重复了同一处泄漏。

## 证明检查器能确认什么？ {#proof-producing-agents-need-an-independent-checker-too}

假设要从 `x == 7` 推出 `x < 8`。把结论换成 `x == 8`。赋值 `x = 7` 满足前提，同时推翻了修改后的主张。它是一个**同时满足前提与结论之否定的模型**。证明证书则包含针对某个特定判断的推导。检查器可以在声明的假设下核验这份推导。

现在把前提改得自相矛盾。两个蕴含式都成立，却没有一个描述了实际可能发生的调用。因此，我们还要单独索取一组满足前置条件的具体参数作为见证。

## 给智能体一项可复现的 Verum 任务 {#the-verum-workflow-we-want-to-make-ordinary}

将链接中的示例保存为 `contracted_transition.vr`。确保 `PATH` 中包含 `jq` 和 `verum-source-replay`，然后在同一目录下运行以下命令。请求与完整响应都会保存下来，供复核时使用。

```bash
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, diagnostic, obligations: .implementation.obligations}' report.json
```

1. 按照[原生证明重放指南](/zh/docs/tooling/native-proof-replay)，把完整示例放进 JSON 请求的 `source` 字段，选择 `verum-source-finite/1`，将 `declaration` 设为 `publish`。把请求送入 `verum-source-replay --worker` 的标准输入。我们得到的 JSON 中，`status` 为 `verified`，`implementation.obligations` 有五项。检查每次调用对应的源码范围。
2. 修改分支条件。**两次运行的进程退出码都是 0。** 修改后的 `status` 为 `rejected`，`diagnostic.code` 为 `type_mismatch`，`diagnostic.message` 指向 `publish` 中的 `BodyCall` 证明义务。若遇到不支持的语法或耗尽了资源预算，这项实验就还没有结论。
3. 选择 `finish` 并使用 `--check-requires`，查看 `implementation.requires_evidence.status`。我们得到 `inhabited`，见证满足 `ready = true`。[工作进程测试](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/finite_requires_worker.rs)还展示了一个前提为 `a && !a` 的例子，蕴含式得到证明，前提的状态却是 `empty`。没有前置条件时返回 `unconditional`。若为 `inconclusive`，是否存在合法输入仍待确定。
4. 对照预期命题独立重放证书。回归测试删除了一项辅助证明，要求两种原生检查程序都拒绝修改后的证明集合。

## 哪些结论可以签字认可？ {#what-exists-and-what-remains-to-build}

编译器在 [`ProofSummary`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/proof_verification.rs) 中记录验证元数据。[验证流水线](/zh/docs/architecture/verification-pipeline)与从源码重放证明提供的证据有所不同。这个例子足以让我们接受一项经过检查的主张，范围限于翻译到形式系统中的函数及其调用。我们依然会要求服务团队用准备交付的二进制文件进行重启实验。

本系列前两篇文章讨论了[如何用 Verum 表达程序意图](/zh/blog/verum-examined)和[如何用类型描述架构](/zh/blog/architecture-as-types)。
