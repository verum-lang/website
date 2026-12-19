---
sidebar_position: 1
title: "meta — 编译期元编程"
description: "编译期编程——词法记号、AST、反射、代码引用（quote）、能力上下文。"
status: partial
locale: "zh"
canonicalId: "stdlib/meta"
canonicalSha256: "e5c1cce121c30c1b"
slug: "/zh/docs/stdlib/meta"
---

## 读取配置谓词 {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` 接受带有一个参数的 `cfg` 属性。位置标识符表示一个标志（flag）。命名字符串表示一个键及其值。对于 `@cfg(target_os = "linux")`，在已解析的谓词上调用 `as_key_value()` 会返回包含键值对 `("target_os", "linux")` 的 `Maybe.Some`。字段本身保持私有。标志和复合谓词从此访问器返回 `Maybe.None`。

在构造元数据时，对于命名条件请使用 `AttributeArg.named` 配合 `MetaAttributeValue.string`。命名标识符不能替代字符串。格式错误的子项会使整个 `all`、`any` 或 `not` 表达式失效。元数据读取器沿任意路径最多接受 128 个谓词节点（含根节点）。

## 另请参阅 {#see-also}

- **[语言 → 元编程](/zh/docs/language/meta/overview)** —— 用户接口概览。
- **[语言 → 属性](/zh/docs/language/attributes)** —— 本模块支持的 `@` 形式。
- **[proof](/zh/docs/stdlib/proof)** —— 证明反射会消费 `TypeInfo` / `FunctionInfo`。
- **[参考 → 策略](/zh/docs/reference/tactics)** —— `Custom` 所解析到的已注册策略名称。
