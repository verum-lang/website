---
id: "page:/zh/blog"
slug: "/zh/blog"
title: "Verum 工程博客"
description: "用 Verum 追查三类问题：脚本中的边界错误、重启后丢失的写入，以及通过全部输出测试的契约违规。"
locale: "zh"
canonicalId: "page:/blog"
canonicalSha256: "42942e0c6187d224"
---

# Verum 工程博客 {#verum-engineering-blog}

为什么检查通过了，程序却仍有缺陷？我们从一段可以亲手运行的脚本开始。每篇文章只改一个细节，看看观察什么才能发现错误。

## [对于一个端口号，Verum 能证明什么？](/zh/blog/verum-examined) {#verum-examined-making-program-intent-checkable}

*2026-04-17 · Verum 团队*

服务接受端口 443，却拒绝 65535。运行脚本，改动一个比较运算符，再让验证器找出违反契约的输入。

## [一次写入何时才算完成？](/zh/blog/architecture-as-types) {#architecture-as-types-contracts-that-survive-agent-written-changes}

*2026-04-25 · Verum 团队*

客户端收到了版本 42 保存成功的确认，重启后读到的却是版本 41。沿着写入流程，找出恢复测试该在哪一步模拟故障。

## [AI 智能体、八个正确答案和一份被违反的契约](/zh/blog/ai-agents-tests-and-proofs) {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

*2026-10-28 · Verum 团队*

智能体修改了分支条件，八种输入的输出都保持不变。跟踪沿途的函数调用，才能发现测试遗漏的前置条件违规。
