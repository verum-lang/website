---
sidebar_position: 7
title: 派生协议实现
description: 根据 Verum 类型的字段自动生成受检查的 Clone、相等性、哈希、排序、默认值以及类型化数据库行实现。
locale: "zh"
canonicalId: "language/meta/derives"
canonicalSha256: "cf9dcaa55c052053"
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

## 快速开始 {#quick-start}

在泛型记录上派生 `Clone`、`PartialEq` 和 `Eq`，将 `@clone(copy)` 与精化字段结合使用，并将该记录传递给受 `T: Clone` 约束的泛型调用方：

```verum
@derive(Clone, PartialEq, Eq)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}

fn main() {
    let original = Sample { sequence: 1, value: "ready" };
    let copied = copy_sample(&original);
    assert(original == copied);
    assert_eq(copied.sequence, 1);
    print(f"derives ok: seq={copied.sequence}");
}
```

## Clone {#clone}

生成的方法借用源值。对于每个普通字段，它调用其精确存储类型的 `Clone` 实现。自定义实现可以分配内存、共享存储或计算新值；容器会继承这些选择。和类型会保留其判别式，并仅访问所选变体的载荷。

具名字段可以通过 `@clone(copy)` 显式请求精确的值复制。该字段的载体必须实现 `Copy`。对于精化字段，编译器按其完整声明类型读取原值，从而保留其谓词。若调用任意载体的 `clone`，则无法提供此类保证。

在上面的 `Sample<T>` 中，`sequence` 原封不动地复制，而 `value` 使用其自身的 `Clone` 实现。持有 `Sample<T>` 的调用方必须提供 `T: Clone` 的证据。为一个类型提供名为 `clone` 的固有方法仅提供该方法本身；协议约束需要协议实现。

当复制依赖于跨字段的不变量，或者某个字段需要特定领域操作来维护其不变量时，请手动编写 `implement Clone for T`。该实现必须构造出完整的值。有关赋值与自有存储语义，请参阅
[值复制契约](/zh/docs/language/memory-model#copy-depth)。

## 相等性与哈希 {#equality-and-hashing}

对于允许非自反值（例如浮点 `NaN`）的关系，请使用 `PartialEq`。仅当每个存储组件都支持自反相等性时，才选择 `Eq`。

```verum
@derive(PartialEq, Eq, Hash)
type EndpointKey is {
    host: Text,
    port: Int,
};
```

为键手动定义相等性或哈希时，请确保相等的键向哈希器输入完全相同的数据（`a == b` 意味着哈希输入完全一致）。对于派生实现的和类型，当前激活变体的判别式会同时参与相等性与哈希计算，因此不同变体绝不会意外发生冲突。

## 排序与默认值 {#ordering-and-defaults}

在项目构建中，编译器会为非空记录生成 `Ord` 与 `Default`：

- 派生的 `Ord` 按声明顺序使用 `Ordering.then` 串联 `self.<field>.cmp(&other.<field>)`。由于字段顺序决定了排序优先级，请将最重要的比较键放在最前面。标准库通过其泛化实现 `implement<T: Ord> PartialOrd for T` 提供 `PartialOrd`。
- 派生的 `Default` 通过为每个字段调用 `<FieldType>.default()` 来构造记录。

```verum
@derive(PartialEq, Eq, Ord, Default)
type PriorityItem is {
    rank: Int,
    label: Text,
};
```

## 在派生实现与手动实现之间选择 {#choosing-derived-vs-manual}

| 场景 | 推荐做法 |
| --- | --- |
| 每个字段都同等地参与克隆、相等性、哈希或排序 | 使用 `@derive(...)` 以避免样板代码，并在字段变更时自动保持同步。 |
| 类型缓存了派生元数据（例如预计算的哈希或时间戳），且不应影响相等性 | 手动编写 `implement PartialEq`、`Eq` 与 `Hash`，以一致地排除缓存字段。 |
| 记录具有跨字段精化或自定义规范默认值（例如非零容量或端口） | 手动编写 `implement Default`，使默认值满足每一项不变量。 |
| 类型需要可读格式或诊断格式（`Display`、`Debug`）或线缆序列化 | 编写显式的 `implement Display` / `implement Debug` 块，而非依赖 `@derive`。 |

## 不受支持的派生 {#unsupported-derives}

在项目源码中请求未被应用的 `@derive(...)` 会产生警告 `W0507`。这包括用户自定义的派生名称以及尚无常规源码生成器的协议（例如 `Copy`、`Debug`、`Display`、`Serialize`、`Deserialize` 或 `Builder`）。请为这些协议提供显式的 `implement Proto for T` 块。有关完整的派生表，请参阅
[属性注册表](/zh/docs/reference/attribute-registry#derive)。

## 另请参阅 {#see-also}

- [协议](/zh/docs/language/protocols) — 编写手动协议实现与泛化实现。
- [内存模型与复制深度](/zh/docs/language/memory-model#copy-depth) — 赋值与自有存储的值复制规则。
- [属性注册表](/zh/docs/reference/attribute-registry#derive) — `@derive` 与 `@clone(copy)` 的完整编译器参考。
