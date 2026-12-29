---
sidebar_position: 12
title: "labels — 运行时分类标签"
description: "标签值、显式流比较以及 Labeled 包装器 API。"
status: partial
status_detail: "Ring 5（domain）。core-tests/security/labels 在解释器下通过，覆盖 Label 变体、Labeled 构造、flows_to 排序与 join；原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/security/labels"
canonicalSha256: "630f57a493af1335"
slug: "/zh/docs/stdlib/security/labels"
---

# `core.security.labels` — 运行时分类标签 {#core-security-labels-runtime-classification-tags}

**Ring 5（`domain`）— 运行时信息流分类标签**

`core.security.labels` 将值与分类标签配对，并提供用于比较和组合这些标签的函数。标签是一个运行时值：携带 `Secret` 的 `Labeled<Text>` 与携带 `Public` 的 `Labeled<Text>` 具有相同的类型。该包装器不会自动阻止信息流向日志、响应或其他输出。

## 快速开始 {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
}
```

### API 概览 {#api-summary}

| 符号 | 签名 | 作用 |
|---|---|---|
| `labeled` | `fn<T>(label: Label, value: T) -> Labeled<T>` | 附加运行时分类标签（`public label`、`public value`） |
| `flows_to` | `fn(lo: Label, hi: Label) -> Bool` | 检查规范排序（`Public <= Internal <= Secret <= TopSecret`）或同名 `Custom { name }` |
| `join` | `fn(a: Label, b: Label) -> Label` | 规范标签上的最小上界（不可比的自定义标签回退为 `TopSecret`） |
| `combine` | `fn<T, U>(a: Labeled<T>, b: Labeled<U>, op: fn(T, U) -> T) -> Labeled<T>` | 对载荷应用 `op` 并为结果附加 `join(a.label, b.label)` 标签 |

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
    | Custom { public name: Text };
```

`Label` 实现了 `PartialEq`、`Eq`、`Clone`、`Display` 和 `Debug`。
`flows_to(lo, hi)` 根据以下规范排序返回一个 `Bool`：

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

该函数仅比较标签；调用方决定如何使用比较结果。例如，从 `Secret` 到 `Public` 的比较返回 `false`，而反向比较返回 `true`。

自定义标签仅流向具有相同名称的自定义标签。它不会流向任何规范标签（包括 `Public` 与 `TopSecret`），也不接受来自规范标签的流。本模块未提供用于声明额外排序关系的 API。如果应用需要不同的排序规则，必须自行实现并应用相应的策略。

## `Labeled<T>` 包装器 {#the-labeled-wrapper}

`Labeled<T>` 公开暴露两个字段：`public label: Label` 与 `public value: T`（且 `Label.Custom` 公开暴露 `public name: Text`）。请使用 `labeled` 工厂函数构造带标签的值，并使用 `combine` 在二元操作间传播标签；外部代码在合适场景下可直接检查 `x.label` 与 `x.value`：

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` 直接附加传入的标签，而不验证值是如何取得的。`combine` 使用两个原始值调用 `op`，然后返回带有通过 `join` 组合后的标签的结果。该回调返回 `T`，因此 `combine` 并非从 `Labeled<T>` 到 `Labeled<U>` 的通用转换。

该回调是普通函数。标签传播不会限制其副作用或阻止其暴露参数。在涉及机密性的场合，请审查回调行为和输出操作；运行时标签携带的是显式分类元数据，而非编译期信息流限制。

## 比较与组合标签 {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| 输入 | `join` 结果 |
|---|---|
| 两个规范标签 | 规范排序中更高的标签 |
| 同名的自定义标签 | 该自定义标签 |
| 不同的自定义标签，或自定义标签与规范标签 | `TopSecret` |

对于规范标签，`join` 计算最小上界。不可比较的自定义标签所回退返回的 `TopSecret` 仅是一个返回值：`flows_to` 依然会拒绝从自定义标签流向 `TopSecret`。切勿将该回退值视为在自定义策略下允许两个输入同时流向结果的证明。

## 在应用中使用标签 {#using-labels-in-an-application}

请在应用持有相关标签的地方使用 `Label` 与 `flows_to` 进行显式分类决策，并在需要强制执行策略的操作之前检查其结果；本模块不附带内置的受检日志或序列化适配器，因此策略强制执行仍由调用点显式负责。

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

请通过产生日志与公开响应的应用代码本身来确保机密信息不外泄。创建 `Labeled<T>` 不会让日志记录器追踪其标签，普通的 `Text` 也不会因为经过该包装器就变成受静态约束的类型。

本模块不提供 `declassify(Labeled<T>)` 操作、自动标签降级审计或 `verum analyze --label-lattice` 命令。编译器分类注解属于独立机制；运行时的 `Label` 字段不会配置它们。在依赖注解来授权操作之前，请参阅[能力限制](/zh/docs/stdlib/security/capabilities)。

## 源码与相关指南 {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr) — 上述函数的声明与实现。
- [安全指南](/zh/docs/guides/security) — 应用安全实践。
- [区域（Regions）](/zh/docs/stdlib/security/regions) — 内存区域 API 与限制。
