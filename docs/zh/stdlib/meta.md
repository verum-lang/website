---
sidebar_position: 1
title: "meta — 编译期元编程"
description: "编译期编程——词法记号、AST、反射、代码引用（quote）、能力上下文。"
status: partial
locale: "zh"
canonicalId: "stdlib/meta"
canonicalSha256: "9505b4de26ccf914"
slug: "/zh/docs/stdlib/meta"
---

# `core.meta` —— 编译期元编程 {#core-meta-compile-time-metaprogramming}

`core.meta` 提供标准库的编译期元编程接口：词法记号流、准引用（quasi-quotation）、源码位置跨度、类型与条目反射、属性与 `@cfg` 解析、能力上下文以及策略元编程。

## 模块地图 {#module-map}

| 模块 | 职责 | 核心条目 |
|---|---|---|
| `core.meta.token` | 词法记号流与词法树 | `TokenStream`、`Token`、`TokenKind`、`TokenTree`、`TokenGroup`、`Delimiter`、`LexError` |
| `core.meta.quote` | 准引用与语法构建器 | `QuoteBuilder`、`GroupBuilder`、`QuotePart`、`ident`、`string`、`int`、`join_with`、`parens`、`braces`、`brackets` |
| `core.meta.reflection` | 零开销编译期反射 | `TypeKind`、`FieldInfo`、`VariantInfo`、`ProtocolInfo`、`FunctionInfo`、`GenericParam`、`Visibility`、`OwnershipInfo`、`MethodResolution` |
| `core.meta.attribute` | 属性与 `@cfg` 元数据 | `Attribute`、`AttributeArg`、`MetaAttributeValue`、`CfgPredicate`、`DeriveInfo`、`ReprInfo` |
| `core.meta.span` | 源码跨度与位置信息 | `MetaSpan`、`SpanFlags`、`SourceLocation`、`SpanRange`、`MultiSpan` |
| `core.meta.contexts` | 编译期能力上下文与 AST 句柄 | `TypeInfo`、`AstAccess`、`CompileDiag`、`BuildAssets`、`MetaRuntime`、`MacroState`、`CodeSearch`、`ProjectInfo`、`SourceMap`、`Schema`、`DepGraph`、`MetaBench`、`StageInfo`、`Hygiene`、`MetaExpr`、`Item`、`Pattern`、`Statement`、`MetaBlock` |
| `core.meta.tactic` | 基于 `MetaTerm` 的策略元编程 | `MetaTerm`、`meta_quote`、`meta_splice`、`meta_reflect`、`meta_custom`、`meta_normalise` |
| `core.meta.framework_hygiene` | `@framework` 与 `@enact` 的编译期检查 | `HygieneSeverity`、`HygieneDiagnostic`、`validate_foundation_neutral_name`、`validate_epsilon_canonicalisable` |
| `core.meta.diakrisis_attrs` | 提示性基础分类属性 | Diakrisis 坐标轴注解 |
| `core.meta.oracle` | 实验性证明建议预言机接口 | 接受前须经验证的非信任建议 |

## 读取配置谓词 {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` 接受带有一个参数的 `cfg` 属性。位置标识符表示一个标志（flag）。命名字符串表示一个键及其值。对于 `@cfg(target_os = "linux")`，在已解析的谓词上调用 `as_key_value()` 会返回包含键值对 `("target_os", "linux")` 的 `Maybe.Some`。字段本身保持私有。标志和复合谓词从此访问器返回 `Maybe.None`。

在构造元数据时，对于命名条件请使用 `AttributeArg.named` 配合 `MetaAttributeValue.string`。命名标识符不能替代字符串。格式错误的子项会使整个 `all`、`any` 或 `not` 表达式失效。元数据读取器沿任意路径最多接受 128 个谓词节点（含根节点）。

## 另请参阅 {#see-also}

- **[语言 → 元编程](/zh/docs/language/meta/overview)** —— 用户接口概览。
- **[语言 → 属性](/zh/docs/language/attributes)** —— 本模块支持的 `@` 形式。
- **[proof](/zh/docs/stdlib/proof)** —— 证明反射会消费 `TypeInfo` / `FunctionInfo`。
- **[参考 → 策略](/zh/docs/reference/tactics)** —— `Custom` 所解析到的已注册策略名称。
