---
sidebar_position: 3
title: "QPACK 标头压缩（RFC 9204）"
description: "静态表与动态表、前缀整数编码、Huffman 编解码器、编码器与解码器流指令以及字段节 API。"
status: partial
status_detail: "core.net.http3.qpack 会话适配器在 core-tests/net/http3/qpack 中已稳定（stable），细粒度的 core.net.h3.qpack.{decoder, dynamic_table, instructions, integer, static_table} 测试套件具备部分解释器覆盖；原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "070c2412975c5f2a"
slug: "/zh/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK 针对 HTTP/3 乱序的 QUIC 流对 HPACK 进行了改造。QPACK 不在请求标头块内部原地修改动态表，而是将表更新隔离到专用的单向*编码器*流和*解码器*流上，从而避免跨独立请求的队头阻塞。

## 快速开始 {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.qpack.{
    QpackHeaderField, encode_field_section, decode_field_section,
};
mount core.net.h3.qpack.static_table.{find as static_find};

fn main() {
    // 查找 RFC 9204 附录 A 中的规范静态表项（:method: GET = 索引 17）。
    assert_eq(static_find(&":method", &"GET"), Maybe.Some(17));

    // 编解码无状态 QPACK 字段节（RIC = 0，Delta Base = 0）。
    let headers: List<QpackHeaderField> = [
        QpackHeaderField { name: ":method".clone(), value: "GET".clone() },
        QpackHeaderField { name: ":scheme".clone(), value: "https".clone() },
        QpackHeaderField { name: ":path".clone(), value: "/".clone() },
    ];
    let encoded = encode_field_section(&headers);
    let decoded = decode_field_section(encoded.as_slice()).unwrap();
    assert_eq(decoded.len(), 3);
    assert_eq(decoded[0].name, ":method");
    assert_eq(decoded[0].value, "GET");
    print(f"qpack stateless round-trip ok: {encoded.len()}B\n");
}
```

## 子模块布局（`core.net.h3.qpack`） {#submodule-layout-core-net-h3-qpack}

| 模块 | 职责 |
| --- | --- |
| `core.net.h3.qpack.static_table` | RFC 9204 附录 A —— 99 个静态表项（`STATIC_TABLE_SIZE`、`get`、`find`） |
| `core.net.h3.qpack.dynamic_table` | 按字节限制的动态表，采用带引用追踪的最旧优先驱逐策略 |
| `core.net.h3.qpack.integer` | 前缀整数编解码器（RFC 9204 §4.1.1） |
| `core.net.h3.qpack.huffman` | 规范的 RFC 7541 附录 B Huffman 编码器与解码器 |
| `core.net.h3.qpack.encoder` | 无状态字段节编码器（`encode_field_section`，RIC=0 / Delta Base=0） |
| `core.net.h3.qpack.decoder` | 字段节解码器与 `QpackHeaderField` |
| `core.net.h3.qpack.instructions` | 编码器流与解码器流指令编解码器 |
| `core.net.h3.qpack.session` | 协调动态编码（`encode_stream`）与两条控制流的有状态 `QpackSession` |

## 前缀整数（§4.1.1） {#prefixed-integers-4-1-1}

整数打包在操作码字节的低 `N` 位中，当 `value >= 2^N - 1` 时溢出到 7 位延续字节（最高位设为 1）：

```text
if value < 2^N - 1:
    emit [opcode | value]
else:
    emit [opcode | (2^N - 1)]
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]
        remaining /= 128
    emit [remaining]
```

以 5 位前缀为例：

| 值 | 线协议字节 |
| ---: | --- |
| `10` | `0x0A`（操作码 `0x00`） |
| `31` | `0x1F 0x00`（行内最大值 + 零延续字节） |
| `32` | `0x1F 0x01` |
| `1337` | `0xDF 0x9A 0x0A`（操作码 `0xC0`） |

## 静态表与动态表（§3.2） {#static-and-dynamic-tables-3-2}

### 静态表（`static_table`） {#static-table-statictable}

99 个不可变表项（`0..=98`），包括 `:authority`（`0`）、`:path: /`（`1`）、`:method: GET`（`17`）、`:method: OPTIONS`（`19`）、`:scheme: https`（`23`）、`:status: 200`（`25`）、`:status: 500`（`71`）以及 `user-agent`（`95`）。

使用 `core.net.h3.qpack.static_table.get(index)` 读取表项。索引 `>= 99` 的静态索引字段返回 `QpackDecodeError.InvalidIndex(index)`。向无状态的 `decode_field_section` 传入动态索引字段会返回 `DynamicTableNotSupported`；动态引用请使用 `QpackSession` 或 `core.net.http3.qpack.QpackDecoder`。

### 动态表（`dynamic_table`） {#dynamic-table-dynamictable}

`DynamicTable.new(max_capacity)` 以字节为单位确立容量上限，并以 `0` 活跃容量启动。`set_capacity` 会以 `DynamicTableError.CapacityExceedsSettings` 拒绝超过 `max_capacity` 的值。每个表项占用 `name.len() + value.len() + 32` 字节。驱逐时会优先移除最旧的未引用表项，并拒绝驱逐仍存在未决流引用的表项。`insert` 与 `duplicate` 返回携带所分配绝对索引的 `Result<UInt64, DynamicTableError>`，通过 `get_by_absolute` 查找。

## 编码器流与解码器流指令（§4.3） {#encoder-and-decoder-stream-instructions-4-3}

### 编码器流（§4.3.1） {#encoder-stream-4-3-1}

| 高位比特 | 指令 | 前缀位宽 |
| :---: | --- | :---: |
| `001` | 设置动态表容量（Set Dynamic Table Capacity） | 5 位 |
| `1T` | 带名称引用的插入（`T=1` 静态，`T=0` 动态） | 6 位 |
| `01H` | 带字面量名称的插入（`H=1` Huffman） | 5 位 |
| `000` | 复制现有动态表项 | 5 位 |

### 解码器流（§4.3.2） {#decoder-stream-4-3-2}

| 高位比特 | 指令 | 前缀位宽 |
| :---: | --- | :---: |
| `1` | 字段节确认（`stream_id`） | 7 位 |
| `01` | 流取消（`stream_id`） | 6 位 |
| `00` | 插入计数递增（`delta`） | 6 位 |

## 字段节（§4.5） {#field-sections-4-5}

每个 `HEADERS` 或 `PUSH_PROMISE` 载荷均以两字段前缀开头：

```text
[Encoded Required Insert Count (8-bit prefix)]
[Sign-bit + Delta Base (7-bit prefix)]
[field lines...]
```

纯静态块以 `0x00 0x00` 开头。字段行操作码（`T` = 静态，`N` = 永不索引，`H` = Huffman）：

| 高位比特 | 字段行表示 | 前缀 |
| :---: | --- | :---: |
| `1T` | 索引字段行 | 6 位 |
| `01NT` | 带名称引用的字面量字段行 | 4 位 |
| `001NH` | 带字面量名称的字面量字段行 | 3 位 |
| `0001` | 基址后索引字段行 | 4 位 |
| `0000N` | 带基址后名称引用的字面量字段行 | 3 位 |

例如，`GET https://example.com/` 的静态伪标头编码为 `[0x00, 0x00, 0xD1, 0xD7, 0xC1]`（`:method GET` = `0xC0 | 17`，`:scheme https` = `0xC0 | 23`，`:path /` = `0xC0 | 1`）。

## Huffman 编解码器（RFC 7541 附录 B） {#huffman-codec-rfc-7541-appendix-b}

字符串字面量值带有前导 `H` 标志和 7 位前缀的字节长度（字面量名称在 `001NHxxx` 字段行中使用 3 位长度前缀，在 `01Hxxxxx` `InsertWithLiteralName` 编码器指令中使用 5 位前缀）。编码器仅在 Huffman 编码结果严格短于原始字节时才选用它。解码器接受 0–7 个尾部 `1` 比特的 EOS 填充，并拒绝完整的 EOS 码字、长于 7 比特的填充或被截断的码字。

:::note{title="macOS 原生编译说明"}
解释器能够完整往返测试整个 256 字节的 Huffman 字母表。目前原生 macOS AOT 编译在降级解码器的定长工作数组时会中止。
:::

## 有状态会话 API（`core.net.http3.qpack`） {#stateful-session-api-core-net-http3-qpack}

对于基于 `QpackHeaderField` 的无状态字段节，请使用 `core.net.h3.qpack.{encode_field_section, decode_field_section}`。对于基于 HTTP/2 `HeaderField` 值的有状态动态压缩，请使用协商后的表容量与阻塞流上限构造 `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`：

1. 在可变的 `QpackEncoder` 上调用 `encode`，将字段节和任何编码器流指令分别追加到单独的输出缓冲区中。
2. 将有序的编码器流字节喂入 `QpackDecoder.feed_encoder_stream`（跨调用会缓冲不完整指令），随后使用 `stream_id` 与完整的字段节调用 `decode`。
3. 遇到 `DecodeOutput.Blocked` 时，保留已编码字段节并在收到更多编码器更新后重试，或者在放弃该流时调用 `cancel_stream`。超过协商的阻塞流上限会返回 `BlockedStreamLimitExceeded`。
4. 使用 `take_decoder_stream` 排空解码器反馈，并将其喂给对端的 `feed_decoder_stream`，以便释放未决的动态表引用。

## 另见 {#see-also}

- [`core.net.h3` 概览](/zh/docs/stdlib/net/http3/) — 模块地图与一致性表。
- [HTTP/3 帧](/zh/docs/stdlib/net/http3/frames) — `HEADERS`、`PUSH_PROMISE` 与 QPACK 流前缀。
- [`core.net.http2`](/zh/docs/stdlib/http2) — 共享 RFC 7541 Huffman 表的 HPACK 实现。
