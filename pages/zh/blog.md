---
id: "page:/zh/blog"
slug: "/zh/blog"
ogType: "website"
title: "Verum 工程博客"
description: "结合实例，介绍如何测试 Verum 脚本、追查数据写入后丢失的原因，以及验证 AI 智能体编写的代码是否遵守契约。"
locale: "zh"
canonicalId: "page:/blog"
canonicalSha256: "042cf97387050aa2"
---

# Verum 工程博客 {#verum-engineering-blog}

只改了一行代码，怎样发现其中的错误？我们动手修改 Verum 程序，跟踪函数调用，看看哪些行为能通过测试来检查，哪些性质可以严格证明。

## [AI 智能体、八个正确答案和一份被违反的契约](/zh/blog/ai-agents-tests-and-proofs) {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

*2026-10-28 · Verum 团队*

智能体修改了分支条件，八种输入的输出都保持不变。跟踪沿途的函数调用，才能发现测试遗漏的前置条件违规。

## [一次写入何时才算完成？](/zh/blog/architecture-as-types) {#architecture-as-types-contracts-that-survive-agent-written-changes}

*2026-04-25 · Verum 团队*

客户端收到了版本 42 保存成功的确认，重启后读到的却是版本 41。沿着写入流程，找出恢复测试该在哪一步模拟故障。

## [对于一个端口号，Verum 能证明什么？](/zh/blog/verum-examined) {#verum-examined-making-program-intent-checkable}

*2026-04-17 · Verum 团队*

服务接受端口 443，却拒绝 65535。运行脚本，改动一个比较运算符，再让验证器找出违反契约的输入。
