---
sidebar_position: 14
title: "capabilities — 支持的边界"
description: "值级能力限制、运行时权限门控、不受支持的授权注解，以及与运行时分类标签的区别。"
locale: "zh"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "adc0aa766d09b70d"
slug: "/zh/docs/stdlib/security/capabilities"
---

# 能力与分类边界 {#capabilities-and-classification-boundaries}

`core.security.capabilities` 不是可用的标准库模块，`@cap(...)` 也不是内置的授权契约。
请勿使用它们来确立谁可以调用函数或释放敏感数据。
未识别的属性可能会在产生警告的同时被接受；成功编译并不意味着该注解强制执行了某项策略。
请参阅[属性注册表](/zh/docs/reference/attribute-registry)。

对于系统调用和资源作用域上的显式运行时权限检查，标准库提供了独立的模块
`core.security.permission`（`check_permission`、`PermissionScope`、`PermissionDenied`），
它独立于值级能力类型和编译器分类注解运行。

## 值上的能力限制 {#capability-restrictions-on-values}

该语言提供了一种独立的能力受限类型形式：`T with [Read, Write]`。
它描述的是对值的限制，而不是向函数授予权限。
有关受支持的类型关系及其限制，请参阅[能力衰减](/zh/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)。

这些限制不实现用户身份认证，也不从运行时安全标签派生权限。
应用程序代码必须在执行受保护操作之前验证凭据并应用其授权策略。

## 运行时标签与降密 {#runtime-labels-and-declassification}

[`core.security.labels`](/zh/docs/stdlib/security/labels) 提供运行时分类标签。
`Labeled<T>` 包含一个运行时的 `Label` 字段，而不是标签类型参数。
其 API 没有提供 `declassify(Labeled<T>)` 函数、基于能力门控的提取器，或标签变更的自动审计。

该模块的 `combine` 回调接收原始值。
其输出标签不会约束该回调可以向日志或其他输出发送什么内容。
审查这些操作时应直接检查回调本身，而不是依赖 `@cap` 注解或推断出的降密报告。

## 编译器分类注解 {#compiler-classification-annotations}

编译器对 `@classification` 和 `@declassify` 的处理与运行时 `Labeled<T>` 标签是分开的。
在分类下行流遍历器（down-flow walker）中，函数上的 `@declassify` 会导致跳过该函数的函数体。
它不会提取 `Labeled<T>`、不要求 `@cap` 授权，也不证明释放数据是安全的。

常规编译管线在提升的 `mls_level` 下强制执行声明和上下文边界检查。
调用分类遍历器未集成到该管线中，且其分类辅助信息（sidecar）不提供词法或导入签名跟踪。
因此，通过声明检查既不能确立无干扰性（noninterference），也不能防止所有跨过程信息泄露。

注解读取器和遍历器定义在
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
和
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs) 中。
运行时标签不会自动配置该分析。
审查数据流时，请将注解处理、应用程序授权和运行时标签比较视为各自独立的关注点。

## 相关指南 {#related-guidance}

- [标签](/zh/docs/stdlib/security/labels) — 导出的 API、标签序关系以及回调限制。
- [安全指南](/zh/docs/guides/security) — 应用程序安全实践。
- [能力受限类型](/zh/docs/language/types#capability-restricted-types)
  — 值级类型语法。
