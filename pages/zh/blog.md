---
id: "page:/zh/blog"
slug: "/zh/blog"
ogType: "website"
title: "Verum 工程博客"
description: "了解 Verum 编程语言的演进与实际应用。"
locale: "zh"
canonicalId: "page:/blog"
canonicalSha256: "f6f9a602eb45d1e7"
---

# Verum 工程博客 {#verum-engineering-blog}

了解 Verum 编程语言的演进与实际应用。

## [AI 生成的补丁通过了所有输入测试，还要审查什么？](/zh/blog/ai-agents-tests-and-proofs) {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

*2026-10-28 · Verum 团队*

改动分支条件，八条断言全部通过。换个实验，只把一条断言改错，证明仍能通过。用 Verum 复现这两种结果。

## [缓存里是第 42 版，重启后还剩什么？](/zh/blog/architecture-as-types) {#architecture-as-types-contracts-that-survive-agent-written-changes}

*2026-04-25 · Verum 团队*

在 Verum 测试中移动一行代码，让程序提前确认写入成功。再试着只丢掉请求键，看看为什么一次重试就会创建第 43 版。

## [为什么 Verum 有时允许端口号为 0，有时却不允许？](/zh/blog/verum-examined) {#verum-examined-making-program-intent-checkable}

*2026-04-17 · Verum 团队*

对比标准库中的两个函数，找出端口号为 65535 时才会暴露的错误，再看看为什么一个拒绝所有端口的函数也能通过验证。
