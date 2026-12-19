---
sidebar_position: 7
title: 派生协议实现
description: 根据 Verum 类型的字段生成经过检查的 Clone、相等性与哈希实现。
locale: "zh"
canonicalId: "language/meta/derives"
canonicalSha256: "a61f72da076bcdc5"
slug: "/zh/docs/language/meta/derives"
---

# 派生协议实现 {#derived-protocol-implementations}

当类型的行为直接取决于其存储字段时，可以使用 `@derive`。编译器会生成普通的协议实现。泛型调用方可以在其签名中要求这些实现。

| 属性 | 行为 |
| --- | --- |
| `@derive(Clone)` | 根据其字段重构记录或当前激活的变体。 |
| `@derive(PartialEq)` | 通过对应字段声明的相等性操作比较字段。不同变体比较为不相等。 |
| `@derive(Eq)` | 生成结构化比较，并要求其组成成分具有自反相等性。 |
| `@derive(Hash)` | 按声明顺序对字段进行哈希。和类型还会对其激活变体的判别标签（discriminator）进行哈希。 |

## Clone {#clone}

生成的方法会借用源值。对于每个普通字段，它会调用精确存储类型的 `Clone` 实现。自定义实现可以分配内存、共享存储或计算新值。容器会继承这些选择。和类型会保留其判别标签，并仅访问所选变体的载荷。

命名字段可以使用 `@clone(copy)` 显式请求精确的值复制。该字段的载体（carrier）必须实现 `Copy`。对于精化字段，编译器会按其完整的声明类型读取原始值，从而保留其谓词。调用任意载体的 `clone` 则无法提供此类保证。

```verum
@derive(Clone)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}
```

在此例中，`sequence` 会原封不动地被复制，而载荷则使用其自身的 `Clone` 实现。使用 `Sample<T>` 的调用方必须提供 `T: Clone` 的证据。为一个类型提供名为 `clone` 的固有方法仅能提供该方法本身；协议约束要求提供协议实现。

当复制依赖于字段之间的关系，或者某个字段需要特定于领域的运算以维持其不变量时，请手动编写 `implement Clone`。该实现必须构造出完整的值。[值复制契约](/zh/docs/language/memory-model#copy-depth)描述了赋值语义以及对自有存储和引用的处理方式。

## 相等性与哈希 {#equality-and-hashing}

对于允许非自反值的关系，请使用 `PartialEq`。仅当每个存储组件都支持自反相等性时才选择 `Eq`。例如，包含浮点数字段的记录无法从其记录结构中获得自反性证明。

为键手动定义相等性或哈希时，请确保两个相等的键向哈希器（hasher）输入等价的数据。对于派生的和类型，激活变体同时参与相等性判断与哈希计算。

## 排序与默认值 {#ordering-and-defaults}

项目编译器可以为非空记录生成 `Ord` 和 `Default`。派生的排序按声明顺序以字典序比较字段。派生的默认值调用每个字段类型的默认构造函数。标准库为实现 `Ord` 的类型提供 `PartialOrd`。

## 不支持的派生 {#unsupported-derives}

未生效的项目派生会触发 `W0507`。这包括用户自定义派生的请求，以及对生成序列化、显示（display）或构建器（builder）的请求。请显式提供所需的协议实现。[属性参考](/zh/docs/reference/attribute-registry#derive)列出了所有可用的形式。
