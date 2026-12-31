---
sidebar_position: 36
title: "core.protobuf — Protocol Buffers 线格式编解码器"
description: "低级 Protocol Buffers 线格式编码器与流式 ProtobufCursor 解码器，提供 varint、ZigZag、定宽整数与有界长度前缀原语。"
status: partial
status_detail: "在解释器下，core-tests/protobuf/wire 为 stable，core-tests/protobuf/error 具有 partial 覆盖率；完整的原生 AOT 对等性仍在跟进中。"
locale: "zh"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c976ed9b284d7204"
slug: "/zh/docs/stdlib/protobuf"
---

# `core.protobuf` — Protocol Buffers 线格式编解码器 {#core-protobuf-protocol-buffers-wire-format-codec}

`core.protobuf` 在 **Ring 5（domain）** 层为 [Protocol Buffers 线格式](https://protobuf.dev/programming-guides/encoding/)提供低级编码器与流式解码器。它为你提供构建 gRPC/Connect 封包、与外部 protobuf 服务互操作或封装自定义二进制协议所需的线格式原语，无需引入代码生成。

由 Schema 驱动的 `.proto` 代码生成刻意置于本模块之外——请直接将 `core.protobuf` 与普通的 Verum 类型组合使用。

## 快速开始：编码与解码消息 {#quick-start}

以下示例编码了一条包含 varint、ZigZag 有符号整数、字符串和 fixed64 字段的消息，随后使用 `Cursor`（`ProtobufCursor` 的重导出别名）对其进行解码，同时跳过未知字段：

```verum
mount core.protobuf.{
    Cursor, DecodeResult, WireType,
    write_fixed64, write_sint32, write_string, write_tag, write_varint,
};

type Event is {
    id: UInt64,
    delta: Int32,
    label: Text,
    trace_bits: UInt64,
};

fn encode_event(ev: &Event) -> List<Byte> {
    let mut out: List<Byte> = List.new();
    write_tag(&mut out, 1_u32, WireType.Varint);       write_varint(&mut out, ev.id);
    write_tag(&mut out, 2_u32, WireType.Varint);       write_sint32(&mut out, ev.delta);
    write_tag(&mut out, 3_u32, WireType.LengthDelim);  write_string(&mut out, &ev.label);
    write_tag(&mut out, 4_u32, WireType.Fixed64);      write_fixed64(&mut out, ev.trace_bits);
    out
}

fn decode_event(wire: &[Byte]) -> DecodeResult<Event> {
    let mut cursor = Cursor.new(wire);
    let mut ev = Event { id: 0_u64, delta: 0_i32, label: "", trace_bits: 0_u64 };
    while !cursor.at_end() {
        let (field, wt) = cursor.read_tag()?;
        match (field, wt) {
            (1_u32, WireType.Varint)      => { ev.id = cursor.read_varint()?; }
            (2_u32, WireType.Varint)      => { ev.delta = cursor.read_sint32()?; }
            (3_u32, WireType.LengthDelim) => { ev.label = cursor.read_string()?; }
            (4_u32, WireType.Fixed64)     => { ev.trace_bits = cursor.read_fixed64()?; }
            (_, other_wt)                 => { cursor.skip(other_wt)?; }
        }
    }
    Result.Ok(ev)
}

fn main() {
    let orig = Event { id: 42_u64, delta: -7_i32, label: "boot", trace_bits: 0xCAFE_u64 };
    let wire = encode_event(&orig);
    let back = decode_event(wire.as_slice()).unwrap();
    assert_eq(back.id, 42_u64);
    assert_eq(back.delta, -7_i32);
    assert_eq(back.label, "boot");
    assert_eq(back.trace_bits, 0xCAFE_u64);
}
```

## 选择 protobuf 线格式原语 {#choosing-a-protobuf-primitive}

| 需求 | 线格式原语 | 说明 |
| --- | --- | --- |
| 非负整数、布尔值与枚举（`uint32`/`uint64`/`bool`/`enum`） | `write_varint` / `read_varint`（`WireType.Varint`） | 紧凑的 base-128 varint（1–10 字节）；频繁出现负整数时应避免使用 |
| 常见负值的有符号整数（`sint32`/`sint64`） | `write_sint32` / `write_sint64`（`read_sint32` / `read_sint64`） | 应用 ZigZag 编码，使 `-1`、`-2` 等仅占 1 字节而非 10 字节 |
| 定宽 32/64 位哈希、位集合或 IEEE 浮点数 | `write_fixed32` / `write_fixed64` / `write_float32` / `write_float64` | 固定 4 字节或 8 字节小端序布局（`WireType.Fixed32` / `WireType.Fixed64`） |
| UTF-8 字符串、字节块、内嵌消息或紧凑重复字段 | `write_string` / `write_bytes`（`WireType.LengthDelim`） | 带长度前缀的载荷，解码时受 `MAX_LENGTH_DELIM` 上限约束 |
| 含未知字段的前向兼容解码 | `cursor.skip(wire_type)` | 跳过无法识别的字段编号；遇到已弃用的 proto2 组时返回 `UnsupportedGroup` 拒绝 |
| 人类可读的配置文件或 JSON/Base64/十六进制载荷 | [`core.configuration`](/zh/docs/stdlib/configuration) / [`core.encoding`](/zh/docs/stdlib/encoding) | 当无 Schema 的可读性比二进制线格式紧凑性更重要时，优先选用文本/配置编解码器 |

## 模块布局 {#module-layout}

| 模块 | 导出项 |
| --- | --- |
| `core.protobuf` | 根重导出：`WireType`、`Cursor`（`ProtobufCursor` 别名）、`tag_value`、`write_tag`、`write_varint`、`write_sint32`、`write_sint64`、`write_fixed32`、`write_fixed64`、`write_float32`、`write_float64`、`write_bool`、`write_string`、`write_bytes`、`read_varint`、`read_sint32`、`read_sint64`、`read_fixed32`、`read_fixed64`、`encode_zigzag_32`、`encode_zigzag_64`、`decode_zigzag_32`、`decode_zigzag_64`、`ProtobufError`、`DecodeResult`。 |
| `core.protobuf.wire` | `ProtobufCursor`、`WireType`、**`MAX_LENGTH_DELIM`** 以及所有编码器/解码器函数的定义模块。 |
| `core.protobuf.error` | `ProtobufError` 与 `DecodeResult<T> is Result<T, ProtobufError>`。 |

## 线类型与标签 {#wire-types-and-tags}

`WireType` 对四种现行 protobuf 线类型进行建模，并显式拒绝已弃用的 proto2 组（group）标签（`3` 与 `4`）：

| 线类型值 | `WireType` 变体 | Protobuf 字段类型 |
| --- | --- | --- |
| `0` | `WireType.Varint` | `int32`、`int64`、`uint32`、`uint64`、`bool`、`enum`、`sint32`、`sint64` |
| `1` | `WireType.Fixed64` | `fixed64`、`sfixed64`、`double` |
| `2` | `WireType.LengthDelim` | `string`、`bytes`、内嵌消息、紧凑重复字段（packed repeated field） |
| `3`、`4` | *(拒绝)* | 已弃用的 proto2 组起止标记 —— `WireType.from_u8` 返回 `ProtobufError.UnsupportedGroup` |
| `5` | `WireType.Fixed32` | `fixed32`、`sfixed32`、`float` |
| `6+` | *(拒绝)* | `WireType.from_u8` 返回 `ProtobufError.InvalidWireType(b)` |

方法与标签辅助函数：

- `WireType.to_u8(&self) -> UInt8`
- `WireType.from_u8(b: UInt8) -> Result<WireType, ProtobufError>`
- `tag_value(field_number: UInt32, wire_type: WireType) -> UInt32` —— 计算 `(field_number << 3) | wire_type.to_u8()`
- `write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType)` —— 将 `tag_value` 编码为 varint 输出

字段编号 `0` 由 protobuf 规范保留；`read_tag` 会拒绝它并返回 `ProtobufError.InvalidFieldNumber(0)`。

## 编码器 API {#encoder-api}

所有编码器均向 `out: &mut List<Byte>` 追加小端序字节：

| 函数 | 签名 | 线格式编码 |
| --- | --- | --- |
| `write_varint` | `fn write_varint(out: &mut List<Byte>, value: UInt64)` | Base-128 无符号变长整数（1–10 字节）。 |
| `write_sint32` | `fn write_sint32(out: &mut List<Byte>, value: Int32)` | 32 位 ZigZag + varint。 |
| `write_sint64` | `fn write_sint64(out: &mut List<Byte>, value: Int64)` | 64 位 ZigZag + varint。 |
| `write_fixed32` | `fn write_fixed32(out: &mut List<Byte>, value: UInt32)` | 4 字节小端序整数。 |
| `write_fixed64` | `fn write_fixed64(out: &mut List<Byte>, value: UInt64)` | 8 字节小端序整数。 |
| `write_float32` | `fn write_float32(out: &mut List<Byte>, value: Float)` | 通过 `@intrinsic("f32_to_bits", value as Float32)` 获取 IEEE 754 `f32` 位模式 + `write_fixed32`。 |
| `write_float64` | `fn write_float64(out: &mut List<Byte>, value: Float)` | 通过 `@intrinsic("f64_to_bits", value)` 获取 IEEE 754 `f64` 位模式 + `write_fixed64`。 |
| `write_bool` | `fn write_bool(out: &mut List<Byte>, value: Bool)` | Varint `1_u64` 或 `0_u64`。 |
| `write_string` | `fn write_string(out: &mut List<Byte>, value: &Text)` | Varint 字节长度 + 原始 UTF-8 字节。 |
| `write_bytes` | `fn write_bytes(out: &mut List<Byte>, value: &[Byte])` | Varint 字节长度 + 原始字节。 |

此外还导出了纯 ZigZag 转换辅助函数：

- `encode_zigzag_32(n: Int32) -> UInt32` 与 `decode_zigzag_32(n: UInt32) -> Int32`
- `encode_zigzag_64(n: Int64) -> UInt64` 与 `decode_zigzag_64(n: UInt64) -> Int64`

## 无状态解码器函数 {#stateless-decoder-functions}

每个低级解码器接收 `buf: &[Byte]` 与字节偏移 `pos: Int`，返回 `Result<(T, Int), ProtobufError>`，其中包含已解码值与更新后的游标位置：

| 函数 | 签名 | 校验逻辑 |
| --- | --- | --- |
| `read_varint` | `fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | 上限为 10 字节；拒绝第 10 字节存在溢出位（`(b & 0x7F) > 1`），返回 `ProtobufError.VarintOverflow`，防止非规范编码与 `UInt64` 值发生别名冲突。 |
| `read_sint32` | `fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>` | Varint + 32 位 ZigZag 解码。 |
| `read_sint64` | `fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>` | Varint + 64 位 ZigZag 解码。 |
| `read_fixed32` | `fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>` | 4 字节小端序读取；若剩余字节不足 4 字节则返回 `UnexpectedEof`。 |
| `read_fixed64` | `fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | 8 字节小端序读取；若剩余字节不足 8 字节则返回 `UnexpectedEof`。 |

:::note{title="尚无 read_float32 / read_float64 辅助函数"}
`core.protobuf.wire` 提供了 `write_float32` 和 `write_float64`，但目前尚未提供对应的 `read_float32` 与 `read_float64` 读取函数。要解码 IEEE 754 float/double 字段，请使用 `read_fixed32` 或 `read_fixed64`（或 `Cursor.read_fixed32` / `Cursor.read_fixed64`）读取原始位模式，再在调用方代码中完成位转换。
:::

## 流式读取器 — `ProtobufCursor`（`Cursor`） {#streaming-reader-protobufcursor-cursor}

`ProtobufCursor`（在 `core.protobuf` 中重导出为 `Cursor`）拥有一个复制而来的 `buf: List<Byte>` 并追踪 `pos: Int`。**`buf` 与 `pos` 均为私有字段**——请通过 `position()` 与 `at_end()` 检查游标进度，并通过 `read_length_delim_view()` 读取内嵌切片。

```verum
// 定义在 core.protobuf.wire 中（字段为私有）：
public type ProtobufCursor is {
    buf: List<Byte>,
    pos: Int,
};
```

| 方法 | 签名 | 行为 |
| --- | --- | --- |
| `ProtobufCursor.new` | `fn new(buf: &[Byte]) -> ProtobufCursor` | 将 `buf` 复制到内部 `List<Byte>`（`List.from_slice(buf)`），起始位置 `pos = 0`。 |
| `at_end` | `fn at_end(&self) -> Bool` | 当 `position() >= buf.len()` 时返回 `true`。 |
| `position` | `fn position(&self) -> Int` | 距离缓冲区起始处的当前字节偏移。 |
| `read_tag` | `fn read_tag(&mut self) -> Result<(UInt32, WireType), ProtobufError>` | 解码标签 varint，校验线类型，拒绝字段编号 `0`。 |
| `read_varint` | `fn read_varint(&mut self) -> Result<UInt64, ProtobufError>` | 读取无符号 64 位 varint。 |
| `read_sint32` / `read_sint64` | `fn read_sint32(&mut self) -> Result<Int32, ProtobufError>` / `-> Result<Int64, ProtobufError>` | 读取 ZigZag 有符号 varint。 |
| `read_fixed32` / `read_fixed64` | `fn read_fixed32(&mut self) -> Result<UInt32, ProtobufError>` / `-> Result<UInt64, ProtobufError>` | 读取 4 字节或 8 字节小端序整数。 |
| `read_bool` | `fn read_bool(&mut self) -> Result<Bool, ProtobufError>` | 读取 varint（`0` 为 `false`，非零为 `true`）。 |
| `read_length_delim_view` | `fn read_length_delim_view(&mut self) -> Result<(Int, Int), ProtobufError>` | 依据 `MAX_LENGTH_DELIM` 与缓冲区边界校验长度，推进 `pos`，并在不分配拷贝的情况下返回 `(start, len)` 偏移量。 |
| `read_string` | `fn read_string(&mut self) -> Result<Text, ProtobufError>` | 读取长度前缀切片并校验 UTF-8（遇到无效字节返回 `InvalidUtf8`）。 |
| `read_bytes` | `fn read_bytes(&mut self) -> Result<List<Byte>, ProtobufError>` | 将长度前缀切片读取为拥有所有权的 `List<Byte>`。 |
| `skip` | `fn skip(&mut self, wire_type: WireType) -> Result<(), ProtobufError>` | 跳过给定线类型的一个字段。 |

### 恶意输入安全上限（`MAX_LENGTH_DELIM`） {#hostile-input-safety-cap-maxlengthdelim}

`core.protobuf.wire.MAX_LENGTH_DELIM` 为 **`32 * 1024 * 1024`**（32 MiB），且必须从 `core.protobuf.wire` 挂载（未在 `core.protobuf` 根路径重导出）。`read_length_delim_view` 分三层防御 OOM 与整数溢出攻击：

1. 拒绝超出 `Int.MAX` 的线长度（返回 `LengthTooLarge`，其中 `declared: -1` 且 `limit: MAX_LENGTH_DELIM`）。
2. 在进行任何内存分配之前拒绝超出 `MAX_LENGTH_DELIM` 的线长度（返回 `LengthTooLarge`）。
3. 检查 `pos + len` 是否存在回绕与缓冲区越界（返回 `InvalidLength`）。

## 内嵌消息与未知字段转发 {#embedded-messages-and-unknown-field-forwarding}

由于 `ProtobufCursor` 的缓冲区与偏移字段均为私有，在解码嵌套消息或逐字节保留未知字段时，请将原始的 `wire: &[Byte]` 切片与 `cursor` 一同保留：

```verum
mount core.protobuf.{Cursor, DecodeResult, WireType, write_tag};

/// 解码嵌套的长度前缀消息，无需预先复制其切片。
fn decode_embedded(wire: &[Byte], cursor: &mut Cursor) -> DecodeResult<Cursor> {
    let (start, len) = cursor.read_length_delim_view()?;
    Result.Ok(Cursor.new(&wire[start..start + len]))
}

/// 将未知字段原样转发至输出 protobuf 缓冲区。
fn forward_unknown(
    wire: &[Byte],
    cursor: &mut Cursor,
    out: &mut List<Byte>,
    field: UInt32,
    wt: WireType,
) -> DecodeResult<()> {
    let start = cursor.position();
    cursor.skip(wt)?;
    let end = cursor.position();
    write_tag(out, field, wt);
    out.extend_from_slice(&wire[start..end]);
    Result.Ok(())
}
```

## 错误模型 {#error-model}

`ProtobufError` 实现了 `Display`、`Debug`、`PartialEq` 和 `Eq`，且 `DecodeResult<T>` 为 `Result<T, ProtobufError>`：

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { public declared: Int, public available: Int }
    | LengthTooLarge { public declared: Int, public limit: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | UnsupportedGroup;
```

| 变体 | 载荷 | 返回时机 |
| --- | --- | --- |
| `UnexpectedEof` | *(无)* | 输入在标签、varint 或定长字段中途意外结束。 |
| `VarintOverflow` | *(无)* | Varint 超过 10 字节，或第 10 字节携带无效高位。 |
| `InvalidWireType` | `(UInt8)` | 标签低 3 位不在 `{0, 1, 2, 3, 4, 5}` 中（具体为 `6` 或 `7`）。 |
| `InvalidLength` | `{ public declared: Int, public available: Int }` | 长度前缀载荷超出了缓冲区剩余字节。 |
| `LengthTooLarge` | `{ public declared: Int, public limit: Int }` | 声明长度超过 `MAX_LENGTH_DELIM`（32 MiB）或 `Int.MAX`。 |
| `InvalidUtf8` | *(无)* | `read_string` 遇到无效的 UTF-8 字节。 |
| `InvalidFieldNumber` | `(UInt64)` | 标签解码出保留字段编号 `0`。 |
| `UnsupportedGroup` | *(无)* | 已弃用的 proto2 组线类型 `3` 或 `4`。 |

## 状态 {#status}

| 文件 | 状态 | 备注 |
| --- | --- | --- |
| `mod.vr` | **undocumented** | 仅包含根重导出。 |
| `error.vr` | **partial** | [core-tests/protobuf/error](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/error) —— `ProtobufError` 变体、相等性矩阵、`Display` 与 `Debug`。 |
| `wire.vr` | **stable** | [core-tests/protobuf/wire](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/wire) —— 解释器下的 `WireType`、规范 10 字节 varint、ZigZag、定宽类型、`ProtobufCursor`、`MAX_LENGTH_DELIM` 与 `skip`。 |

## 另请参阅 {#see-also}

- [`core.encoding`](/zh/docs/stdlib/encoding) —— JSON、Base64、十六进制与独立 varint 编解码器。
- [`core.net` / HTTP/2](/zh/docs/stdlib/http2) —— gRPC 与 Connect 底层使用的 HTTP/2 帧层。
- [`core.compress`](/zh/docs/stdlib/compress) —— gzip 与 Zstd 消息压缩。
