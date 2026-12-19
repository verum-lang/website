---
sidebar_position: 3
title: QPACK 标头压缩 (RFC 9204)
description: 静态表与动态表、前缀整数编码、Huffman 编解码器、编码器/解码器流指令以及字段节。
locale: "zh"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "c073ecae076223b2"
slug: "/zh/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK 是专为 HTTP/3 乱序流传输改造的 HPACK 变体。与 HPACK 的流内动态表更新不同，QPACK 将表变更隔离到独立的*编码器*流和*解码器*流上，从而使请求流上的字段节能够引用该表，而不会造成队头阻塞。

`core.net.h3.qpack` 模块划分：

| 模块 | 职责 |
|--------|------|
| `qpack.static_table` | RFC 9204 附录 A —— 99 个静态表项 |
| `qpack.dynamic_table` | 按字节限制的动态表，采用最旧优先驱逐策略 |
| `qpack.integer` | 前缀整数编解码器 (§4.1.1) |
| `qpack.huffman` | Huffman 编码器 / 解码器 (RFC 7541 附录 B) |
| `qpack.encoder` | 字段节生成器 |
| `qpack.decoder` | 字段节解析器 + `QpackHeaderField` |
| `qpack.instructions` | 编码器与解码器流操作码 |
| `qpack.session` | 将编码器/解码器与其对应流绑定的封装 |

## 前缀整数 (§4.1.1) {#prefixed-integers-4-1-1}

整数使用首字节低位的可变长度前缀以及最高位为 1 的延续字节进行编码：

```
if value < 2^N - 1:
    emit [opcode | value]           ← N 位前缀 + 操作码
else:
    emit [opcode | (2^N - 1)]       ← 掩码溢出
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]   ← 置位延续位
        remaining /= 128
    emit [remaining]                ← 末字节，最高位清零
```

示例（操作码 0x00 的 5 位前缀）：

| 值 | 线格式 |
|------:|------|
| 10 | `0x0A` |
| 31 | `0x1F 0x00`（内联上限，后接 0 延续字节） |
| 32 | `0x1F 0x01` |
| 1337 | `0xDF 0x9A 0x0A`（操作码为 0xC0，5 位前缀） |

参见 [`qpack_integer_kat`](#references)。

## 静态表 (§3.2.2) {#static-table-3-2-2}

规范固化了 99 个表项。关键行如下：

| 索引 | 名称 | 值 |
|------:|------|-------|
| 0 | `:authority` | `""` |
| 1 | `:path` | `/` |
| 17 | `:method` | `GET` |
| 19 | `:method` | `OPTIONS` |
| 23 | `:scheme` | `https` |
| 25 | `:status` | `200` |
| 71 | `:status` | `500` |
| 95 | `user-agent` | `""` |

使用 `core.net.h3.qpack.static_table.get(index)` 读取表项。字段解码器按顺序返回带索引的名称和值。索引为 99 的静态索引字段会返回 `QpackDecodeError.InvalidIndex(99)`。字段节解码器中的动态索引字段会返回 `DynamicTableNotSupported`。若要解码引用动态表项的字段节，请使用会话。

## 动态表 (§3.2.1) {#dynamic-table-3-2-1}

`DynamicTable.new(max_capacity)` 以字节为单位设置上限。表初始容量为零。`set_capacity` 会拒绝超过上限的值，并返回 `DynamicTableError.CapacityExceedsSettings`。每个表项占用其名称和值的 UTF-8 字节长度之和再加 32 字节。驱逐从最旧的表项开始，并在遇到仍有引用的表项时停止。

`insert` 和 `duplicate` 返回绝对 `UInt64` 索引。`get_by_absolute` 返回 `Maybe<DynEntry>`。字段节使用相对于节基址（section base）的索引，包括用于较新表项的基址后索引（post-base index）。

参见 [`qpack_dynamic_table`](#references)。

## 编码器流指令 (§4.3.1) {#encoder-stream-instructions-4-3-1}

操作码分类（首字节的高位）：

| 操作码 | 指令 | 前缀宽度 |
|:------:|-------------|:------------:|
| `001` | Set Dynamic Table Capacity（设置动态表容量） | 5 位 |
| `1T`  | Insert with Name Reference（按名称引用插入，T = 静态标志） | 6 位 |
| `01H` | Insert with Literal Name（按字面名称插入，H = Huffman 标志） | 5 位 |
| `000` | Duplicate（复制现有表项） | 5 位 |

操作码字节布局：

```
Set Capacity:            0 0 1 x x x x x
Insert w/ Name Ref:      1 T x x x x x x     (T=1 → 静态, T=0 → 动态)
Insert w/ Literal Name:  0 1 H x x x x x
Duplicate:               0 0 0 x x x x x
```

参见 [`qpack_instructions_kat`](#references)。

## 解码器流指令 (§4.3.2) {#decoder-stream-instructions-4-3-2}

| 操作码 | 指令 | 前缀宽度 |
|:------:|-------------|:------------:|
| `1`    | Section Acknowledgement（字段节确认） | 7 位 |
| `01`   | Stream Cancellation（流取消） | 6 位 |
| `00`   | Insert Count Increment（插入计数递增） | 6 位 |

```
Section Ack:             1 x x x x x x x     (stream_id)
Stream Cancel:           0 1 x x x x x x     (stream_id)
Insert Count Increment:  0 0 x x x x x x     (delta)
```

## 字段节 (§4.5) {#field-sections-4-5}

字段节是 `HEADERS` 或 `PUSH_PROMISE` 帧的载荷。前缀如下：

```
[Encoded Required Insert Count（8 位前缀，变长整数）]
[Sign-bit + Delta Base（7 位前缀，变长整数）]
[field lines...]
```

仅使用静态表的字段节以 `0x00 0x00` 开头。下一字节的高位标识表示形式。`T` 置位时选择静态表，`N` 标记绝不可被索引的字段，`H` 表示采用 Huffman 编码的名称。

| 操作码 | 字段行 | 前缀 |
|:------:|------|:------:|
| `1T` | 索引字段行（Indexed） | 6 位 |
| `01NT` | 带名称引用的字面量（Literal with a name reference） | 4 位 |
| `001NH` | 带字面名称的字面量（Literal with a literal name） | 3 位 |
| `0001` | 基址后索引（Indexed, post-base） | 4 位 |
| `0000N` | 带基址后名称引用的字面量（Literal with a post-base name reference） | 3 位 |

示例 —— `:method: GET`（静态索引 17）：

```
[0x00 0x00]        ← RIC + Delta Base
[0xD1]             ← 0xC0 | 17 — 索引字段行，静态
```

示例 —— `GET https://example.com/` 的三字段请求行：

```
[0x00 0x00]
[0xD1]             ← :method GET (静态 17)
[0xD7]             ← :scheme https (静态 23)
[0xC1]             ← :path / (静态 1)
```

参见 [`qpack_field_section_kat`](#references)。

## Huffman 编解码器 (RFC 7541 附录 B) {#huffman-codec-rfc-7541-appendix-b}

QPACK 复用 HPACK 的 Huffman 表。字段行内的字符串带有一个前导位，用于指示采用 Huffman 编码还是字面量编码：

```
[H x x x x x x x]   ← H = Huffman 标志，长度采用 7 位前缀
[encoded bytes...]
```

编码器当且仅当编码后的长度严格短于原始字节长度时才选择 Huffman 编码。参见 [`qpack_huffman_roundtrip`](#references) 与 [`rfc9204_qpack_huffman`](#references)。

公共解码器接受来自 EOS 前缀的零到七个尾随 1 比特。它会拒绝输入中的完整 EOS 码、更长的填充以及不完整的码字。使用该 RFC 码本时，`www.example.com` 使用 89 个内容比特并占用 12 字节。解释器还能对完整的 256 字节字母表完成往返编解码。当前在 macOS 上进行本地编译时，会在降低解码器固定大小工作数组阶段停止。

## API 接口 {#api-surface}

对带有 `QpackHeaderField` 的无状态字段节，请使用 `core.net.h3.qpack.encode_field_section` 和 `decode_field_section`。针对 HTTP/2 的 `HeaderField` 值，`core.net.http3.qpack` 导出了 `QpackEncoder` 和 `QpackDecoder`。每个实例都持有可变会话状态。使用协商好的表容量和受阻流上限构造两者。

1. 在可变编码器上调用 `encode`。它会将字段节和任何编码器流更新分别追加到独立的输出缓冲区。
2. 将有序更新送入 `feed_encoder_stream`。单次调用可以只提供一条指令的一部分。在可变解码器上以流 ID 和完整的字段节调用 `decode`。
3. 遇到 `DecodeOutput.Blocked` 时，保留输入并在更多更新到达后在同一流上重试。若要放弃该流，调用 `cancel_stream`。超过协商上限会返回 `BlockedStreamLimitExceeded`。
4. 将来自 `take_decoder_stream` 的字节发送给对端的 `feed_decoder_stream`。该反馈包含字段节确认、插入计数递增以及释放未决引用的取消指令。

## 参考资料 {#references}

- `vcs/specs/L2-standard/net/h3/qpack_integer_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_rfc9204.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table_surface.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encode_decode_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_field_section_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_instructions_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_session_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/qpack_error_variants.vr`
- `vcs/specs/L2-standard/net/kat/rfc9204_qpack_huffman.vr`
