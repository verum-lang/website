---
sidebar_position: 7
title: 派生协议实现
description: 根据 Verum 类型的字段自动生成受检查的 Clone、相等性、哈希、排序、默认值以及类型化数据库行实现。
locale: "zh"
canonicalId: "language/meta/derives"
canonicalSha256: "cd7b2aed8aaacfbd"
slug: "/zh/docs/language/meta/derives"
---

# 派生协议实现 {#derived-protocol-implementations}

当类型的行为可直接由其存储字段推导时，可使用 `@derive`。编译器会生成普通的 `implement` 块并经由常规类型检查器检查，因此泛型调用方可以在签名中要求这些协议约束。

| 属性 | 目标 | 行为 |
| --- | --- | --- |
| `@derive(Clone)` | 具名记录或和类型 | 根据其字段重新构造记录或当前激活的变体。 |
| `@clone(copy)` | 派生 `Clone` 的类型的具名字段 | 直接复制存储的值。要求其载体实现 `Copy`，并保留字段声明的精化。 |
| `@derive(PartialEq)` | 具名记录或和类型 | 通过各自声明的相等性操作比较对应字段。不同变体比较结果为不等。 |
| `@derive(Eq)` | 具名记录或和类型 | 生成结构化比较，并要求其组件满足自反相等性（`Eq`）。 |
| `@derive(Hash)` | 具名记录或和类型 | 按声明顺序对字段求哈希。和类型还会对其激活变体的判别式求哈希。 |
| `@derive(Ord)` | 非空项目记录 | 按声明顺序生成字典序比较。标准库通过针对 `Ord` 的泛化实现提供 `PartialOrd`。 |
| `@derive(Default)` | 非空项目记录 | 通过调用每个字段类型的 `Default.default()` 来构造记录。 |
| `@derive(TypedRow)` / `@derive(MysqlTypedRow)` | 数据库行记录 | 为 PostgreSQL/SQLite 或 MySQL 结果行生成类型化 SQL 行解码实现。 |

## Clone {#clone}

生成的方法借用源值。对于每个普通字段，它调用其精确存储类型的 `Clone` 实现。自定义实现可以分配内存、共享存储或计算新值；容器会继承这些选择。和类型会保留其判别式，并仅访问所选变体的载荷。

具名字段可以通过 `@clone(copy)` 显式请求精确的值复制。该字段的载体必须实现 `Copy`。对于精化字段，编译器按其完整声明类型读取原值，从而保留其谓词。若调用任意载体的 `clone`，则无法提供此类保证。

```verum
@derive(Clone)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}
```

在此处，`sequence` 原封不动地复制，而 `value` 使用其自身的 `Clone` 实现。持有 `Sample<T>` 的调用方必须提供 `T: Clone` 的证据。为一个类型提供名为 `clone` 的固有方法仅提供该方法本身；协议约束需要协议实现。

当复制依赖于跨字段的不变量，或者某个字段需要特定领域操作来维护其不变量时，请手动编写 `implement Clone for T`。该实现必须构造出完整的值。有关赋值与自有存储语义，请参阅
[值复制契约](/zh/docs/language/memory-model#copy-depth)。

## 相等性与哈希 {#equality-and-hashing}

对于允许非自反值（例如浮点 `NaN`）的关系，请使用 `PartialEq`。仅当每个存储组件都支持自反相等性时，才选择 `Eq`。

为键手动定义相等性或哈希时，请确保相等的键向哈希器输入完全相同的数据。对于派生实现的和类型，当前激活变体的判别式会同时参与相等性与哈希计算。

## 排序与默认值 {#ordering-and-defaults}

在项目构建中，编译器会为非空记录生成 `Ord` 与 `Default`：

- 派生的 `Ord` 按声明顺序使用 `Ordering.then` 串联 `self.<field>.cmp(&other.<field>)`。标准库通过其泛化实现 `implement<T: Ord> PartialOrd for T` 提供 `PartialOrd`。
- 派生的 `Default` 通过为每个字段调用 `<FieldType>.default()` 来构造记录。

## 不受支持的派生 {#unsupported-derives}

在项目源码中请求未被应用的 `@derive(...)` 会产生警告 `W0507`。这包括用户自定义的派生名称以及尚无常规源码生成器的协议（例如 `Copy`、`Debug`、`Display`、`Serialize`、`Deserialize` 或 `Builder`）。请为这些协议提供显式的 `implement Proto for T` 块。有关完整的派生表，请参阅
[属性注册表](/zh/docs/reference/attribute-registry#derive)。
