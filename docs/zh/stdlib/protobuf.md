---
title: "core.protobuf — Protocol Buffers 线格式编解码器"
description: "规范 Protocol Buffers 线格式（Google 的 google.protobuf）的低级编码器/解码器。包含 tag / varint / fixed / length-delimited 编码、流式 Cursor 读取器及零拷贝视图辅助函数。"
status: regression-only
locale: "zh"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c78847b78dd5578a"
slug: "/zh/docs/stdlib/protobuf"
---

# `core.protobuf` — Protocol Buffers 线格式编解码器 {#core-protobuf-protocol-buffers-wire-format-codec}

用于规范 Protocol Buffers 线格式的低级编码器与解码器。足以满足手工构建 gRPC 或 Connect 客户端及服务端消息布局、与使用 protobuf 的外部服务集成，以及实现复用 varint / 长度前缀帧（length-delimited framing）词汇表的自定义二进制协议。

本模块不提供基于 `.proto` 文件的 Schema 驱动代码生成；`core.protobuf` 刻意保持在协议线格式层（wire layer），以便调用方将其与任意自定义代数数据类型（ADT）自由组合。

## 规范对齐 {#spec-alignment}

| 关注点 | 依据规范 |
|---|---|
| 线格式 | [Google Protocol Buffers 线格式规范](https://protobuf.dev/programming-guides/encoding/) |
| Varint 编码 | 小端序 base-128；最高有效位（MSB）= 延续位（continuation bit） |
| ZigZag 有符号整数编码 | `(n << 1) ^ (n >> 31)`（32 位）、`(n << 1) ^ (n >> 63)`（64 位） |
| Fixed32 / Fixed64 | 针对 `float` / `double` 的 IEEE 754 `bitcast`；小端序 |
| Length-delimited | 变长整数（varint）长度前缀，后接 `len` 个原始字节 |
| 组（Group）线类型（3、4） | 拒绝——仅限 proto2 且已被规范弃用 |

## 模块布局 {#module-layout}

| 子模块 | 用途 |
|---|---|
| `core.protobuf.wire` | `WireType`、varint / ZigZag / fixed / length-delimited 编解码器、`Cursor` |
| `core.protobuf.error` | `ProtobufError`、`DecodeResult<T> = Result<T, ProtobufError>` |

## 线类型 {#wire-types}

| 线类型值 | 变体 | 用途 |
|---|---|---|
| 0 | `WireType.Varint` | `int32`、`int64`、`uint32`、`uint64`、`bool`、`enum`、`sint32`、`sint64` |
| 1 | `WireType.Fixed64` | `fixed64`、`sfixed64`、`double` |
| 2 | `WireType.LengthDelim` | `string`、`bytes`、嵌套消息、打包重复字段（packed repeat） |
| 3 | *（无对应变体——拒绝）* | proto2 组起始标记；`WireType` 不对其建模，`WireType.from_u8` 返回 `ProtobufError.UnsupportedGroup` |
| 4 | *（无对应变体——拒绝）* | proto2 组结束标记；同上 |
| 5 | `WireType.Fixed32` | `fixed32`、`sfixed32`、`float` |

```verum
public type WireType is
    | Varint
    | Fixed64
    | LengthDelim
    | Fixed32;
```

## 标签（Tag）编码 {#tag-encoding}

标签是一个等于 `(field_number << 3) | wire_type` 的 varint：

```verum
public fn tag_value(field_number: UInt32, wire_type: WireType) -> UInt32;
public fn write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType);
```

字段编号 `0` 为保留值（解码时会返回 `ProtobufError.InvalidFieldNumber(0)` 并拒绝）。

## 编码器 API {#encoder-api}

```verum
public fn write_varint(out: &mut List<Byte>, value: UInt64);

public fn write_sint32(out: &mut List<Byte>, value: Int32);   // ZigZag + varint
public fn write_sint64(out: &mut List<Byte>, value: Int64);

public fn write_fixed32(out: &mut List<Byte>, value: UInt32);
public fn write_fixed64(out: &mut List<Byte>, value: UInt64);

public fn write_float32(out: &mut List<Byte>, value: Float);
public fn write_float64(out: &mut List<Byte>, value: Float);

public fn write_bool(out: &mut List<Byte>, value: Bool);

public fn write_string(out: &mut List<Byte>, value: &Text);
public fn write_bytes(out: &mut List<Byte>, value: &[Byte]);
```

规则：

- `write_string` / `write_bytes` 先写入长度 varint 前缀，随后追加原始字节（写入时不重复校验 UTF-8——`Text` 接口通过构造保证了有效 UTF-8）。
- `write_float32` / `write_float64` 通过 `to_bits` + `write_fixed32 / _64` 输出 IEEE 754 位模式——零别名（zero-aliasing），无需经由 `Text` 进行往返转换。
- 组合完整消息严格遵循“先标签后载荷（tag-then-payload）”的顺序：

```verum
// message M { int32 f1 = 1; string f2 = 2; fixed64 f3 = 3; }
let mut out: List<Byte> = [];
write_tag(&mut out, 1, WireType.Varint);       write_varint(&mut out, 150_u64);
write_tag(&mut out, 2, WireType.LengthDelim);  write_string(&mut out, &"hello");
write_tag(&mut out, 3, WireType.Fixed64);      write_fixed64(&mut out, 0xDEAD_BEEF_u64);
```

## ZigZag 有符号 varint 编码 {#zigzag-signed-varint-encoding}

```text
encoded = (n << 1) ^ (n >> 31)     // sint32
encoded = (n << 1) ^ (n >> 63)     // sint64
```

由以下四个纯函数实现：

```verum
public fn encode_zigzag_32(n: Int32) -> UInt32;
public fn encode_zigzag_64(n: Int64) -> UInt64;
public fn decode_zigzag_32(n: UInt32) -> Int32;
public fn decode_zigzag_64(n: UInt64) -> Int64;
```

`write_sint32` / `write_sint64` 将 `encode_zigzag_*` 与 `write_varint` 组合；`read_sint32` / `read_sint64` 则执行逆向组合。

## 解码器 API（低级） {#decoder-api-low-level}

```verum
public fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
public fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>;
public fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>;
public fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>;
public fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
```

每个函数都会返回 `(decoded_value, new_pos)`，使调用方无需手动维护显式位置变量即可在同一缓冲区上串联连续读取。`new_pos - pos` 即为本次消耗的字节数。

## 流式读取器 — `Cursor` {#streaming-reader-cursor}

```verum
public type Cursor is {
    buf: &[Byte],
    pos: Int,
};

let mut cursor = Cursor.new(&buf);
while !cursor.at_end() {
    let (field, wire_type) = cursor.read_tag()?;
    match (field, wire_type) {
        (1, WireType.Varint)      => handle_f1(cursor.read_varint()?),
        (2, WireType.LengthDelim) => handle_f2(cursor.read_string()?),
        (3, WireType.Fixed64)     => handle_f3(cursor.read_fixed64()?),
        (_, wt)                   => cursor.skip(wt)?,   // 转发未知字段
    }
}
```

Cursor 方法参考：

| 方法 | 返回值 |
|---|---|
| `read_tag()` | `(field_number: UInt32, wire_type: WireType)` |
| `read_varint()` / `read_sint32` / `read_sint64` | 解码后的整数 |
| `read_fixed32` / `read_fixed64` | 按小端序解码的定长整数 |
| `read_bool()` | 由 varint 解析得到的 `Bool`（`0` ↔ `false`，非零 ↔ `true`） |
| `read_string()` | 经过 UTF-8 校验的 `Text`（非法输入时产生 `InvalidUtf8`） |
| `read_bytes()` | 拥有所有权的 `List<Byte>` |
| `read_length_delim_view()` | `(offset: Int, len: Int)` —— 指向 `buf` 的零拷贝视图 |
| `skip(wire_type)` | 跳过未知形态的字段 |
| `at_end()` | `Bool` —— 当 `pos == buf.len()` 时为 true |

`read_length_delim_view` 形态是零拷贝 gRPC / Connect 解码器的关键性能路径——调用方直接对源缓冲区进行切片，而不必分配新的 `List<Byte>`。

## 错误模型 {#error-model}

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { declared: Int, available: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | LengthTooLarge { declared: Int, limit: Int }
    | UnsupportedGroup;

public type DecodeResult<T> is Result<T, ProtobufError>;
```

| 变体 | 触发时机 |
|---|---|
| `UnexpectedEof` | 读取器在字段中途遇到缓冲区末尾 |
| `VarintOverflow` | Varint 延续链超过 10 字节（规范上限） |
| `InvalidWireType { bits }` | 低 3 位不属于 `{0,1,2,3,4,5}` |
| `InvalidLength { declared, available }` | 长度前缀声明的值大于剩余缓冲区长度 |
| `InvalidUtf8` | `read_string` 未通过 Unicode 标量值校验 |
| `InvalidFieldNumber(0)` | 字段编号为 0（规范保留） |
| `UnsupportedGroup` | 线类型 3 或 4（已弃用的 proto2 组） |

## 性能说明 {#performance-notes}

- Varint 读/写是一个受限于 10 字节的紧凑循环（该规范上限可防止 `UInt64` 溢出）。若恶意输入在超过 10 字节后仍将延续位置为 1，则会触发 `VarintOverflow`。
- 定长读/写是单次小端序加载/存储操作；在 x86-64 上会编译为一条 `MOV` 指令（AOT 路径）或一次 4/8 字节 memcpy（解释器）。
- `read_length_delim_view` 返回 `(offset, len)` 二元组，以便调用方无拷贝地切入输入缓冲区——这是零拷贝 gRPC 的热路径。
- `read_string` 中的 UTF-8 校验采用与 `core.text.text.from_utf8` 相同的确定有限自动机（DFA），并为合法 ASCII 提供快速路径。

## 未知字段转发 {#unknown-field-forwarding}

实现 Schema 版本 N 的 gRPC 服务端必须将传入请求中的未知字段原封不动地转发给上游服务。`Cursor.skip(wire_type)` 调用无需解析载荷即可跳过任意字段——配合记录行进中的缓冲区范围，调用方即可在响应中重新输出原始的未知字节。

```verum
fn forward_unknown(cursor: &mut Cursor, out: &mut List<Byte>, field: UInt32, wt: WireType) -> DecodeResult<()> {
    let start = cursor.pos;
    cursor.skip(wt)?;
    let raw = &cursor.buf[start..cursor.pos];
    write_tag(out, field, wt);
    for b in raw { out.push(*b); }
    Ok(())
}
```

## 另请参阅 {#see-also}

- [`stdlib/encoding`](/zh/docs/stdlib/encoding) — 当线格式不是 protobuf 时可用的 JSON / CBOR / MessagePack / Base64 / varint 编解码器。
- [`stdlib/http2`](/zh/docs/stdlib/http2) — gRPC / Connect 所依托的传输层协议。
- Google 的 [protobuf 语言指南](https://protobuf.dev/programming-guides/proto3/)，了解 `.proto` Schema 约定。
