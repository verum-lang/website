---
sidebar_position: 35
title: 强制转换标记
description: 类型如何显式选择加入编译器的跨类型强制转换——以及容器绝不能选择加入的原因。
locale: "zh"
canonicalId: "language/coercion-markers"
canonicalSha256: "4f5395a365b236d0"
slug: "/zh/docs/language/coercion-markers"
---

# 强制转换标记 {#coercion-markers}

Verum 的合一器（unifier）**不会**去猜测你的哪些类型可以代替另一个类型使用。类型必须通过实现 `core/base/coercion.vr` 中的标记协议（marker protocol）来显式选择加入。这些标记都是空协议——没有方法，没有运行时开销——从而使强制转换的边界成为一份**可读的声明**，而不是埋藏在编译器内部的一张表。

```verum
mount core.base.coercion.{IntCoercible};

type Fd is (Int);

implement IntCoercible for Fd {}   // Fd 现在可以代替 Int 使用

fn takes_int(n: Int) -> Int { n + 1 }

takes_int(Fd(7))   // 8
```

标记不仅适用于标准库类型，同样适用于你自己的类型。

## 快速开始 {#quick-start}

使用 `implement IntCoercible for CustomFd {}` 为自定义新类型（`CustomFd`）显式选择加入整数强制转换：

```verum
mount core.base.coercion.{IntCoercible};

type CustomFd is (Int);

implement IntCoercible for CustomFd {}

fn next_fd(n: Int) -> Int {
    n + 1
}

fn main() {
    let fd = CustomFd(7);
    assert_eq(next_fd(fd), 8);
    print(f"coercion-markers ok: next={next_fd(fd)}");
}
```

## 标记列表 {#the-markers}

| 标记 | 实现后获得的能力 | 适用类型 |
|------|------------------|----------|
| `IntCoercible` | 该类型可与 `Int` 双向合一。 | 运行时表示**就是**一个整数的新类型：`FileDesc`、`Port`、`Duration`（纳秒）、`MachPort`、`VmAddress`。 |
| `SizedNumeric` | 定长数值类型彼此之间可相互强制转换（`USize` ↔ `UInt64`、`Int32` ↔ `Int64`、`Duration` ↔ `Int64`）。 | `Duration`、`Instant` 等定长数值标量包装类型。在用户代码中很少需要。 |
| `TensorLike` | 在算术运算中支持 `Float ↔ Tensor<Float>`，从而使 `tensor + 1.0` 无需显式提升。 | 张量形态的值：`DynTensor`、`Vector`。 |
| `RangeLike` | 该类型可与 `(start, end)` 元组合一，从而与切片记法组合使用。 | 呈现区间形态的类型：`Range`、`RangeInclusive`。 |
| `ArrayCoercible` | 数组字面量（`[1, 2, 3]`）在使用点与该类型合一。 | 序列容器：`List`、`Deque`。 |
| `BytewiseFfi` | 该类型在 FFI 中可与 `[Byte]` / `[UInt8]` 合一。 | 内存布局**就是**紧凑 C 结构体字节镜像的类型：`Sockaddr`、`SockaddrIn`。绝不能用于 `SocketStream` 这类高层包装器。 |

`ArrayCoercible` 建立的是类型兼容性。实现它既不会为容器提供运行时转换，也不会改变已有值的存储方式。受支持的[将数组作为列表返回的转换](./types.md#returning-an-array-as-a-list)会在函数或闭包的返回边界执行分配与拷贝。其他使用点则需要各自独立的转换支持。

`core/base/coercion.vr` 中还存在一个 `Indexable`，但它**仅作为声明性标记**——合一器不会读取它，实现它不会触发任何编译器强制转换行为。索引操作（`xs[i]`）无需它即可工作。

## 何时不应实现标记 {#when-not-to-implement}

| 场景 | 建议做法 | 原因 |
|---|---|---|
| 需要防止意外混用的领域包装类型（如 `UserId` 与 `OrderId`） | **不要**实现 `IntCoercible` | 保留类型级区分，而非退回并坍缩为 `Int` |
| 高层网络或 I/O 句柄（`TcpStream`、`File`） | **不要**实现 `BytewiseFfi` | 只有扁平紧凑的 C 结构体字节镜像才允许与 `[Byte]` 合一 |
| 需要运行时转换的泛型容器 | 实现 `From` / `Into`，而非 `ArrayCoercible` | 标记仅引导类型合一；它们不会合成运行时转换逻辑 |

## 至关重要的原则 {#the-rule-that-matters}

> 仅当某个类型**本身就是**它所强制转换成的目标事物时，才为它实现标记。

`IntCoercible` 的语义是“该类型的值可用于任何声明为 `Int` 的位置，反之亦然”。这对于文件描述符是成立的。而对于 `Maybe`、`List` 或区间则不成立——它们*容纳*事物，本身并不是整数。

这一区分并非代码风格问题。在容器上添加标记会令该类型所有值的类型检查失效，而且这种失败是静默的：

```verum
// 如果 Maybe<T> 实现了 IntCoercible：
let m: Maybe<Int> = xs.first();
let z: Int = m;        // 被接受 —— 实际上未做任何转换
print(z + 1);          // 打印出一个每次运行都不同的大整数
```

`z` 持有的是 `Maybe` 的原始底层表示，而 `z + 1` 实际上是在对一个指针加一。没有 panic，没有警告，退出状态码为 0。只检查*能否运行*的测试会通过；只有检查输出结果的测试才能捕获这一错误。

同样的情形也适用于列表的 `let y: Int = xs;`，以及构造器参数：`Maybe.Some(xs.first())` 在承诺 `Maybe<Int>` 的地方构造出了 `Maybe<Maybe<Int>>`。

这三种情况都会被类型检查器拒绝：

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

## 索引操作不需要强制转换 {#indexing-does-not-need-a-coercion}

一个常见误区是这样推理：“`xs[i]` 产出一个定长整数，所以容器必须能与 `Int` 互相强制转换”。这并不成立。索引表达式产出的是**元素**，而元素与 `Int` 之间的拓宽（例如元素为 `USize` 时的 `slice[i] + 1`）早已由元素类型上的 `IntCoercible` 与 `SizedNumeric` 所覆盖。容器本身根本不会参与这次比较：

```verum
let mut xs: List<Int> = List.new();
xs.push(10); xs.push(20); xs.push(30);

let e: Int = xs[1];      // 得到的是元素，不涉及容器强制转换
let n: Int = xs.len();
for i in 0..3 { ... }    // 区间同理
```

## 标记检查清单 {#marker-checklist}

在添加 `implement <Marker> for MyType {}` 之前，请回答以下问题：

1. **运行时表示是否就是同一事物？** 基于 `Int` 的新类型符合 `IntCoercible` 的条件；而在多个字段中包含一个 `Int` 的记录类型则不符合。
2. **使用点是否需要运行时转换？** 标记本身不提供运行时转换。请检查编译器或具体方法是否在该使用点提供了所需的转换；仅有类型兼容性是不够的。
3. **使用方法是否更清晰？** `fd.as_int()` 只消耗一次调用，且绝不会被意外触发。当转换是为了便利而非表示同一性时，优先选用显式方法。

## 另请参阅 {#see-also}

- [类型](./types.md) —— 声明形式、新类型、别名
- [泛型](./generics.md) —— 类型参数如何合一
- [FFI](./ffi.md) —— `BytewiseFfi` 与字节缓冲区边界
