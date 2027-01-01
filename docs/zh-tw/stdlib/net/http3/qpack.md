---
sidebar_position: 3
title: "QPACK 標頭壓縮 (RFC 9204)"
description: "靜態與動態表、前綴整數編碼、霍夫曼編解碼器、編碼器與解碼器串流指令，以及欄位區段 API。"
status: partial
status_detail: "core.net.http3.qpack 工作階段配接器在 core-tests/net/http3/qpack 中為 stable，細粒度的 core.net.h3.qpack.{decoder, dynamic_table, instructions, integer, static_table} 測試套件具備部分直譯器涵蓋；原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "070c2412975c5f2a"
slug: "/zh-tw/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK 針對 HTTP/3 的亂序 QUIC 串流調整了 HPACK。不同於 HPACK 直接在請求標頭區塊內就地異動動態表，QPACK 將表格更新隔離到專用的單向*編碼器*（encoder）與*解碼器*（decoder）串流上，以避免跨獨立請求的隊頭阻塞（head-of-line blocking）。

## 快速入門 {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.qpack.{
    QpackHeaderField, encode_field_section, decode_field_section,
};
mount core.net.h3.qpack.static_table.{find as static_find};

fn main() {
    // 查詢 RFC 9204 附錄 A 中的正準靜態項目（:method: GET = 索引 17）。
    assert_eq(static_find(&":method", &"GET"), Maybe.Some(17));

    // 編解碼無狀態 QPACK 欄位區段（RIC = 0，Delta Base = 0）。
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

## 子模組配置（`core.net.h3.qpack`） {#submodule-layout-core-net-h3-qpack}

| 模組 | 角色 |
| --- | --- |
| `core.net.h3.qpack.static_table` | RFC 9204 附錄 A — 99 個靜態項目（`STATIC_TABLE_SIZE`、`get`、`find`） |
| `core.net.h3.qpack.dynamic_table` | 受位元組數限制且具備參考追蹤與最舊優先逐出的動態表 |
| `core.net.h3.qpack.integer` | 前綴整數編解碼器（RFC 9204 §4.1.1） |
| `core.net.h3.qpack.huffman` | 正準 RFC 7541 附錄 B 霍夫曼編碼器與解碼器 |
| `core.net.h3.qpack.encoder` | 無狀態欄位區段編碼器（`encode_field_section`，RIC=0 / Delta Base=0） |
| `core.net.h3.qpack.decoder` | 欄位區段解碼器與 `QpackHeaderField` |
| `core.net.h3.qpack.instructions` | 編碼器串流與解碼器串流指令編解碼器 |
| `core.net.h3.qpack.session` | 協調動態編碼（`encode_stream`）與兩個控制串流的具狀態 `QpackSession` |

## 前綴整數（§4.1.1） {#prefixed-integers-4-1-1}

整數會打包至操作碼位元組的低 `N` 位元中，當 `value >= 2^N - 1` 時則溢位至 7 位元的接續位元組（最高位元設為 1）：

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

以 5 位元前綴為例：

| 值 | 線路位元組 |
| ---: | --- |
| `10` | `0x0A`（操作碼 `0x00`） |
| `31` | `0x1F 0x00`（內嵌最大值 + 零接續位元組） |
| `32` | `0x1F 0x01` |
| `1337` | `0xDF 0x9A 0x0A`（操作碼 `0xC0`） |

## 靜態與動態表（§3.2） {#static-and-dynamic-tables-3-2}

### 靜態表（`static_table`） {#static-table-statictable}

99 個不可變項目（`0..=98`），包含 `:authority`（`0`）、`:path: /`（`1`）、`:method: GET`（`17`）、`:method: OPTIONS`（`19`）、`:scheme: https`（`23`）、`:status: 200`（`25`）、`:status: 500`（`71`）與 `user-agent`（`95`）。

使用 `core.net.h3.qpack.static_table.get(index)` 讀取項目。索引 `>= 99` 的靜態索引欄位會回傳 `QpackDecodeError.InvalidIndex(index)`。將動態索引欄位傳遞給無狀態的 `decode_field_section` 會回傳 `DynamicTableNotSupported`；若需要動態參考，請使用 `QpackSession` 或 `core.net.http3.qpack.QpackDecoder`。

### 動態表（`dynamic_table`） {#dynamic-table-dynamictable}

`DynamicTable.new(max_capacity)` 以位元組為單位設定上限並從 `0` 作用中容量開始。`set_capacity` 會以 `DynamicTableError.CapacityExceedsSettings` 拒絕高於 `max_capacity` 的值。每個項目消耗 `name.len() + value.len() + 32` 位元組。逐出會優先移除最舊且無未決參考的項目，並拒絕逐出仍有未決串流參考的項目。`insert` 與 `duplicate` 會回傳帶有指派絕對索引的 `Result<UInt64, DynamicTableError>`，透過 `get_by_absolute` 查詢。

## 編碼器與解碼器串流指令（§4.3） {#encoder-and-decoder-stream-instructions-4-3}

### 編碼器串流（§4.3.1） {#encoder-stream-4-3-1}

| 高位元 | 指令 | 前綴寬度 |
| :---: | --- | :---: |
| `001` | Set Dynamic Table Capacity | 5 位元 |
| `1T` | Insert with Name Reference（`T=1` 靜態、`T=0` 動態） | 6 位元 |
| `01H` | Insert with Literal Name（`H=1` 霍夫曼編碼） | 5 位元 |
| `000` | Duplicate 既有的動態項目 | 5 位元 |

### 解碼器串流（§4.3.2） {#decoder-stream-4-3-2}

| 高位元 | 指令 | 前綴寬度 |
| :---: | --- | :---: |
| `1` | Section Acknowledgement（`stream_id`） | 7 位元 |
| `01` | Stream Cancellation（`stream_id`） | 6 位元 |
| `00` | Insert Count Increment（`delta`） | 6 位元 |

## 欄位區段（§4.5） {#field-sections-4-5}

每個 `HEADERS` 或 `PUSH_PROMISE` 酬載皆以 2 欄位前綴開頭：

```text
[Encoded Required Insert Count (8-bit prefix)]
[Sign-bit + Delta Base (7-bit prefix)]
[field lines...]
```

僅含靜態項目的區塊以 `0x00 0x00` 開頭。欄位行操作碼（`T` = 靜態、`N` = 永不索引、`H` = 霍夫曼）：

| 高位元 | 欄位行表示法 | 前綴 |
| :---: | --- | :---: |
| `1T` | Indexed field line | 6 位元 |
| `01NT` | Literal field line with name reference | 4 位元 |
| `001NH` | Literal field line with literal name | 3 位元 |
| `0001` | Indexed field line, post-base | 4 位元 |
| `0000N` | Literal field line with post-base name reference | 3 位元 |

例如，`GET https://example.com/` 的靜態虛擬標頭會編碼為 `[0x00, 0x00, 0xD1, 0xD7, 0xC1]`（`:method GET` = `0xC0 | 17`、`:scheme https` = `0xC0 | 23`、`:path /` = `0xC0 | 1`）。

## 霍夫曼編解碼器（RFC 7541 附錄 B） {#huffman-codec-rfc-7541-appendix-b}

字串常值的值帶有一個前導 `H` 旗標與 7 位元前綴的位元組長度（常值名稱在 `001NHxxx` 欄位行中使用 3 位元長度前綴，而在 `01Hxxxxx` `InsertWithLiteralName` 編碼器指令中使用 5 位元前綴）。編碼器僅在霍夫曼編碼嚴格短於原始位元組時才選用它。解碼器接受 0–7 個尾隨 `1` 位元的 EOS 填補，並拒絕完整的 EOS 代碼、超過 7 位元的填補或截斷的碼字。

:::note{title="macOS 原生編譯注意事項"}
直譯器可完整來回轉換所有 256 位元組霍夫曼字母表。原生 macOS AOT 編譯目前在降階解碼器的固定大小工作陣列時會停止。
:::

## 具狀態工作階段 API（`core.net.http3.qpack`） {#stateful-session-api-core-net-http3-qpack}

針對基於 `QpackHeaderField` 的無狀態區段，請使用 `core.net.h3.qpack.{encode_field_section, decode_field_section}`。針對基於 HTTP/2 `HeaderField` 值的具狀態動態壓縮，請以協商後的表格容量與受阻串流上限建構 `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`：

1. 在可變的 `QpackEncoder` 上呼叫 `encode`，將欄位區段與任何編碼器串流指令分別附加至不同的輸出緩衝區。
2. 將有序的編碼器串流位元組餵入 `QpackDecoder.feed_encoder_stream`（部分指令會在多次呼叫間緩衝），接著以 `stream_id` 與完整欄位區段呼叫 `decode`。
3. 收到 `DecodeOutput.Blocked` 時，請保留已編碼的區段並在更多編碼器更新到達後重試，或在放棄該串流時呼叫 `cancel_stream`。超過協商後的受阻串流上限會回傳 `BlockedStreamLimitExceeded`。
4. 使用 `take_decoder_stream` 排空解碼器回饋，並將其餵入對端的 `feed_decoder_stream`，使未決的動態表參考得以釋放。

## 另請參閱 {#see-also}

- [`core.net.h3` 概觀](/zh-tw/docs/stdlib/net/http3/) — 模組對照表與一致性表格。
- [HTTP/3 訊框](/zh-tw/docs/stdlib/net/http3/frames) — `HEADERS`、`PUSH_PROMISE` 與 QPACK 串流前綴。
- [`core.net.http2`](/zh-tw/docs/stdlib/http2) — 共用 RFC 7541 霍夫曼表的 HPACK。
