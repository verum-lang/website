---
sidebar_position: 12
title: "labels — 运行时分类标签"
description: "标签值、显式流比较以及 Labeled 包装器 API。"
locale: "zh"
canonicalId: "stdlib/security/labels"
canonicalSha256: "e4d9378061f99f20"
slug: "/zh/docs/stdlib/security/labels"
---

# `core.security.labels` — 运行时分类标签 {#core-security-labels-runtime-classification-tags}

`core.security.labels` 将值与分类标签配对，并提供用于比较和组合这些标签的函数。标签是一个运行时值：携带 `Secret` 的 `Labeled<Text>` 与携带 `Public` 的 `Labeled<Text>` 具有相同的类型。该包装器不会自动阻止信息流向日志、响应或其他输出。

## 标签与排序 {#labels-and-ordering}

```verum
mount core.security.labels.{
    Label, Labeled, labeled, flows_to, join, combine,
};

public type Label is
    | Public
    | Internal
    | Secret
    | TopSecret
    | Custom { name: Text };
```

`flows_to(lo, hi)` 根据以下规范排序返回一个 `Bool`：

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

该函数负责比较标签；调用方决定如何使用比较结果。例如，从 `Secret` 到 `Public` 的比较返回 `false`，而反向比较返回 `true`。

自定义标签仅流向具有相同名称的自定义标签。它既不流向任何规范标签（包括 `Public` 和 `TopSecret`），也不从任何规范标签流出。该模块没有提供声明额外排序关系的 API。如果您的应用程序需要不同的排序规则，则必须单独实现并应用该策略。

## `Labeled<T>` 包装器 {#the-labeled-wrapper}

`Labeled<T>` 存储一个 `label: Label` 和一个 `value: T`。在其声明中，这两个字段均为私有。公共 API 提供了 `labeled` 工厂函数和 `combine`；它不提供字段访问器、提取方法或 `map` 函数。外部代码应使用导出的操作，而不是直接构造记录或读取其字段。

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` 会直接附加所提供的标签，而不会验证该值是如何获取的。`combine` 会使用两个原始值调用 `op`，然后返回一个携带由 `join` 组合后的标签的结果。由于回调函数返回 `T`，因此 `combine` 并非从 `Labeled<T>` 到 `Labeled<U>` 的通用转换。

该回调函数是一个普通函数。标签传播既不限制其副作用，也不阻止其暴露参数。在任何涉及机密性的场景中，都应审查回调行为和输出操作；仅凭私有字段本身并不能建立信息流控制。

## 比较与组合标签 {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| 输入 | `join` 结果 |
|---|---|
| 两个规范标签 | 规范排序中较高的标签 |
| 具有相同名称的自定义标签 | 该自定义标签 |
| 不同的自定义标签，或自定义标签与规范标签的组合 | `TopSecret` |

对于规范标签，`join` 计算最小上界。对于不可比较的自定义标签，回退返回 `TopSecret` 仅是一个返回值：`flows_to` 仍然会拒绝从自定义标签流向 `TopSecret`。请勿将此回退结果视为在自定义策略下两个输入都允许流向该结果的证明。

## 在应用程序中使用标签 {#using-labels-in-an-application}

当您的应用程序拥有相关标签时，可使用 `Label` 和 `flows_to` 进行显式分类决策。在执行需要强制实施策略的操作之前检查结果。由于该包装器没有公开的检查 API，它无法通过公共接口提供通用的受检日志记录或序列化适配器。

```verum
mount core.security.labels.{Label, Labeled, labeled, flows_to, join, combine};

fn main() {
    assert(flows_to(Label.Public, Label.Secret));
    assert(!flows_to(Label.Secret, Label.Public));

    let a: Labeled<Int> = labeled(Label.Internal, 10);
    let b: Labeled<Int> = labeled(Label.Secret, 20);
    let _sum: Labeled<Int> = combine(a, b, |x, y| x + y);

    let combined_tag = join(Label.Internal, Label.Secret);
    assert(flows_to(combined_tag, Label.TopSecret));
    print("labels: ok");
}
```

通过产生输出的应用程序代码，将密钥排除在日志和公开响应之外。创建 `Labeled<T>` 不会让日志记录器追踪其标签，普通的 `Text` 也不会因为经过此包装器而变成静态受限类型。

该模块不提供 `declassify(Labeled<T>)` 操作、自动标签降级审计或 `verum analyze --label-lattice` 命令。编译器分类注解是另一套独立机制；运行时 `Label` 字段不会配置它们。在依赖注解来授权操作之前，请参阅[能力限制](/zh/docs/stdlib/security/capabilities)。

## 源码与相关指南 {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  —— 上述函数的声明与实现。
- [安全指南](/zh/docs/guides/security) —— 应用程序安全实践。
- [区域](/zh/docs/stdlib/security/regions) —— 内存区域 API 及其限制。
