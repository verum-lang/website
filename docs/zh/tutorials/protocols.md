---
sidebar_position: 11
title: 协议
description: "构建一个小型 Serialize/Deserialize 框架，动手学习 Verum 的接口系统。"
locale: "zh"
canonicalId: "tutorials/protocols"
canonicalSha256: "5c46c5452d3eeac2"
slug: "/zh/docs/tutorials/protocols"
---

# 教程：协议 {#tutorial-protocols}

协议是 Verum 的接口抽象——等价于 Rust 的 trait 或 Haskell 的 type class。本教程将从零构建一个**小型序列化框架**：定义协议、为核心类型实现它、为用户类型派生它，并演示泛型与协议约束如何组合。

**耗时：45 分钟。**

**前置条件：**泛型（参见[语言概览](/zh/docs/getting-started/tour)）、基础模式匹配。

## 第 1 步 — 定义协议 {#step-1-define-the-protocol}

```verum
// src/serialize.vr
public type Serialize is protocol {
    fn write(&self, out: &mut SerializeBuf);
}

public type SerializeBuf is { bytes: List<Byte> };

implement SerializeBuf {
    public fn new() -> Self {
        Self { bytes: List.new() }
    }

    public fn push_byte(&mut self, b: Byte) {
        self.bytes.push(b);
    }

    public fn push_bytes(&mut self, b: &[Byte]) {
        self.bytes.extend(b);
    }

    public fn into_bytes(self) -> List<Byte> {
        self.bytes
    }
}
```

`Serialize` 实现的唯一职责就是将自身字节写入缓冲区。为求简明，这里的缓冲区 API 是具体类型（未对输出目标做泛型化）；真正的框架会使用一个 `Write` 协议。我们后面会逐步演进过去。

## 第 2 步 — 为基础类型实现协议 {#step-2-implement-for-primitives}

```verum
// src/impls.vr
mount .self.serialize.*;

implement Serialize for Int {
    fn write(&self, out: &mut SerializeBuf) {
        let bytes = self.to_le_bytes();       // 小端序，8 字节
        out.push_bytes(&bytes);
    }
}

implement Serialize for Bool {
    fn write(&self, out: &mut SerializeBuf) {
        out.push_byte(if *self { 1 } else { 0 });
    }
}

implement Serialize for Text {
    fn write(&self, out: &mut SerializeBuf) {
        let bytes = self.as_bytes();
        let len = bytes.len();
        (len as Int).write(out);              // 长度前缀
        out.push_bytes(bytes);
    }
}
```

每一个实现都是一套编码配方。注意 `Text` 中的递归调用——`(len as Int).write(out)` 调用了 `Int` 的实现。

## 第 3 步 — 为元组实现协议 {#step-3-implement-for-a-tuple}

协议可与泛型自然组合：

```verum
implement<A: Serialize, B: Serialize> Serialize for (A, B) {
    fn write(&self, out: &mut SerializeBuf) {
        self.0.write(out);
        self.1.write(out);
    }
}
```

现在 `(42, "hello")`、`(true, false)` 以及任何分量本身满足 `Serialize` 的二元组都可以直接使用了。

## 第 4 步 — 使用协议 {#step-4-use-the-protocol}

```verum
// src/main.vr
mount .self.serialize.*;
mount .self.impls.*;

fn main() {
    let mut out = SerializeBuf.new();
    42.write(&mut out);
    "hello".write(&mut out);
    (true, 100).write(&mut out);

    let bytes = out.into_bytes();
    print(f"wrote {bytes.len()} bytes: {bytes:?}");
}
```

```bash
$ verum run
wrote 26 bytes: [42, 0, 0, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 104, 101, 108, 108, 111, 1, 100, 0, 0, 0, 0, 0, 0, 0]
```

## 第 5 步 — 为 `List<T>` 实现协议 {#step-5-implement-for-list}

```verum
implement<T: Serialize> Serialize for List<T> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);        // 长度前缀
        for item in self.iter() {
            item.write(out);
        }
    }
}
```

有了它，`List<Int>`、`List<Text>` 和 `List<(Bool, Int)>` 全部都可以序列化——编译器会自动构造正确的实现链。

## 第 6 步 — 为用户类型派生协议 {#step-6-derive-for-user-types}

为每条记录类型手写 `Serialize` 会很繁琐。使用 `@derive(Serialize)` 让编译器为你生成它：

```verum
@derive(Serialize)
type User is {
    id:    Int,
    name:  Text,
    admin: Bool,
};

fn main() {
    let u = User { id: 42, name: "Alice", admin: true };
    let mut out = SerializeBuf.new();
    u.write(&mut out);
    print(f"{out.into_bytes().len()} bytes");
}
```

`@derive(Serialize)` 会合成最直观的实现：按声明顺序依次写入每个字段。对于变体，派生宏还会为判别标签写入一个标签字节。

请参阅 [cookbook/write-a-derive](/zh/docs/cookbook/write-a-derive) 了解如何编写自己的派生宏——底层采用完全相同的机制。

## 第 7 步 — 添加第二个协议（`Deserialize`） {#step-7-add-a-second-protocol-deserialize}

```verum
public type Deserialize is protocol {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError>;
}

public type DeserializeBuf is {
    bytes: List<Byte>,
    pos:   Int,
};

implement DeserializeBuf {
    public fn new(bytes: List<Byte>) -> Self {
        Self { bytes, pos: 0 }
    }

    public fn read_byte(&mut self) -> Result<Byte, DeserializeError> {
        if self.pos >= self.bytes.len() {
            return Result.Err(DeserializeError.Eof);
        }
        let b = self.bytes[self.pos];
        self.pos += 1;
        Result.Ok(b)
    }

    public fn read_bytes(&mut self, n: Int) -> Result<&[Byte], DeserializeError> {
        if self.pos + n > self.bytes.len() {
            return Result.Err(DeserializeError.Eof);
        }
        let slice = &self.bytes[self.pos..self.pos + n];
        self.pos += n;
        Result.Ok(slice)
    }
}

type DeserializeError is Eof | InvalidData(Text);
```

以及往返实现：

```verum
implement Deserialize for Int {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError> {
        let bytes = input.read_bytes(8)?;
        Result.Ok(Int.from_le_bytes(bytes.try_into().unwrap()))
    }
}
```

## 第 8 步 — 协议扩展（`extends`） {#step-8-protocol-extension-extends}

使用 `extends` 组合多个协议：

```verum
public type Serde is protocol extends Serialize + Deserialize {
    // 任何同时实现了 Serialize 和 Deserialize 的类型
    // 都会自动实现 Serde。
}

fn roundtrip<T: Serde>(value: &T) -> Result<T, DeserializeError> {
    let mut out = SerializeBuf.new();
    value.write(&mut out);
    let mut input = DeserializeBuf.new(out.into_bytes());
    T.read(&mut input)
}
```

`Serde` 是一个**标记协议**——它不新增任何方法，但任何同时实现了 `Serialize` 与 `Deserialize` 的类型都会自动获得它。当需要在边界处要求完整的序列化/反序列化往返能力时，它非常实用。

## 第 9 步 — 关联类型 {#step-9-associated-types}

对于产出特定类型结果的协议：

```verum
public type Parser is protocol {
    type Output;
    fn parse(&self, input: &Text) -> Result<Self.Output, ParseError>;
}

type IntParser is ();

implement Parser for IntParser {
    type Output = Int;
    fn parse(&self, input: &Text) -> Result<Int, ParseError> {
        input.trim().parse_int().ok_or(ParseError.InvalidInt)
    }
}
```

签名中的 `Self.Output` 引用实现者所选定的类型。调用 `IntParser.parse("42")` 会得到 `Result<Int, ParseError>`——类型系统会将你的选择一路传播出去。

## 第 10 步 — 泛型关联类型（GAT） {#step-10-generic-associated-types-gats}

关联类型本身也可以带有参数，从而让实现者提供的是一个类型*构造器*，而非单一类型：

```verum
public type Wrapper is protocol {
    type Wrapped<T>;
    fn wrap<T>(&self, x: T) -> Self.Wrapped<T>;
};
```

实现时必须使用相同数量的参数来绑定它——例如 `type Wrapped<T> = List<T>;`，而不是 `type Wrapped = List<Int>;`。

GAT 是实现高阶抽象的核心工具。注意在这里生命周期**不是**参数：`type Iter<'a>` 虽可通过解析，但生命周期标注会被检查器丢弃，因此该写法实际上声明了一个不带任何参数的关联类型。请参阅 [language/protocols](/zh/docs/language/protocols#generic-associated-types-gats)。

## 第 11 步 — 特化 {#step-11-specialisation}

对于某些存在更快专用实现的类型，可以使用 `@specialize`：

```verum
@specialize
implement Serialize for List<Byte> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);
        out.push_bytes(self.as_slice());    // 单次 memcpy，无需逐元素调用
    }
}
```

泛型的 `implement<T: Serialize> for List<T>` 对 `List<Int>` 或 `List<Text>` 依然有效；编译器仅对 `List<Byte>` 选用这个特化版本。

## 你构建了什么 {#what-you-built}

一个精简但真实可用的序列化框架：

- `Serialize` / `Deserialize` 协议。
- 基础类型、元组与 `List<T>` 的实现。
- 在用户类型上使用 `@derive(Serialize)`。
- 作为同时扩展两者的标记协议 `Serde`。
- 关联类型（`Parser.Output`）。
- 针对 `List<Byte>` 的特化实现。

在此过程中，你已经接触了：

- 协议的定义与实现。
- 受协议约束的泛型参数。
- 使用 `extends` 进行协议扩展。
- 协议方法的递归调用（`Text` 调用 `Int` 的实现）。
- 通过 `@derive(...)` 使用派生机制。

## 接下来阅读什么 {#what-to-read-next}

- **[language/protocols](/zh/docs/language/protocols)**——GAT、负向约束、特化与一致性（coherence）。
- **[language/generics](/zh/docs/language/generics)**——类型参数、约束与高阶类型（HKT）。
- **[cookbook/write-a-derive](/zh/docs/cookbook/write-a-derive)**——如何编写自己的 `@derive(...)` 宏。
- **[language/metaprogramming](/zh/docs/language/meta/overview)**——派生背后的 `meta fn` / `quote` 基础。
- **[`stdlib/base`](/zh/docs/stdlib/base)**——标准库内置的协议（Eq、Ord、Hash、Clone、Display、Debug、Default 等）。
