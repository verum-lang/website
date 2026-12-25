---
sidebar_position: 3
title: QPACK 標頭壓縮 (RFC 9204)
description: 靜態與動態表、前綴整數編碼、霍夫曼編解碼器、編碼器／解碼器串流指令，以及欄位區段。
locale: "zh-tw"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "c073ecae076223b2"
slug: "/zh-tw/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK 是為 HTTP/3 亂序串流傳遞而調整的 HPACK 變體。不同於 HPACK 在同一個串流內進行動態表更新，QPACK 將表格異動隔離到獨立的*編碼器*（encoder）與*解碼器*（decoder）串流上，使請求串流上的欄位區段能夠參考表格而不會造成隊頭阻塞（head-of-line blocking）。

`core.net.h3.qpack` 模組劃分：

| 模組 | 職責 |
|--------|------|
| `qpack.static_table` | RFC 9204 附錄 A — 99 個靜態項目 |
| `qpack.dynamic_table` | 受位元組數限制且採最舊優先逐出的動態表 |
| `qpack.integer` | 前綴整數編解碼器（§4.1.1） |
| `qpack.huffman` | 霍夫曼編碼器／解碼器（RFC 7541 附錄 B） |
| `qpack.encoder` | 欄位區段產生器 |
| `qpack.decoder` | 欄位區段解析器 + `QpackHeaderField` |
| `qpack.instructions` | 編碼器 + 解碼器串流作業碼 |
| `qpack.session` | 將編碼器／解碼器繫結至其串流的包裝器 |

## 前綴整數（§4.1.1） {#prefixed-integers-4-1-1}

整數在第一個位元組的低位元中使用變長前綴編碼，並搭配最高位元設為 1 的接續位元組：

```
if value < 2^N - 1:
    emit [opcode | value]           ← N 位元前綴 + 作業碼
else:
    emit [opcode | (2^N - 1)]       ← 遮罩溢位
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]   ← 設定接續位元
        remaining /= 128
    emit [remaining]                ← 最終位元組，最高位元清除
```

範例（5 位元前綴搭配作業碼 0x00）：

| 值 | 線路編碼 |
|------:|------|
| 10 | `0x0A` |
| 31 | `0x1F 0x00`（內嵌上限後接 0 接續位元組） |
| 32 | `0x1F 0x01` |
| 1337 | `0xDF 0x9A 0x0A`（搭配作業碼 0xC0、5 位元前綴） |

請參閱 [`qpack_integer_kat`](#references)。

## 靜態表（§3.2.2） {#static-table-3-2-2}

於規格訂定時即固定為 99 個項目。主要列如下：

| 索引 | 名稱 | 值 |
|------:|------|-------|
| 0 | `:authority` | `""` |
| 1 | `:path` | `/` |
| 17 | `:method` | `GET` |
| 19 | `:method` | `OPTIONS` |
| 23 | `:scheme` | `https` |
| 25 | `:status` | `200` |
| 71 | `:status` | `500` |
| 95 | `user-agent` | `""` |

使用 `core.net.h3.qpack.static_table.get(index)` 來讀取項目。欄位解碼器會依序傳回索引對應的名稱與值。索引為 99 的靜態索引欄位會傳回 `QpackDecodeError.InvalidIndex(99)`。欄位區段解碼器中的動態索引欄位會傳回 `DynamicTableNotSupported`。若要解碼參考動態項目的區段，請使用工作階段（session）。

## 動態表（§3.2.1） {#dynamic-table-3-2-1}

`DynamicTable.new(max_capacity)` 以位元組為單位設定上限。表格起始容量為零。若傳入超過上限的值，`set_capacity` 會以 `DynamicTableError.CapacityExceedsSettings` 拒絕。每個項目的開銷為其名稱與值的 UTF-8 位元組長度總和加上 32 位元組。逐出會從最舊的項目開始，並在遇到仍有參考的項目時停止。

`insert` 與 `duplicate` 會傳回絕對的 `UInt64` 索引。`get_by_absolute` 會傳回 `Maybe<DynEntry>`。欄位區段使用的索引是相對於區段基底（section base），其中也包含指向較新項目的基底後索引（post-base index）。

請參閱 [`qpack_dynamic_table`](#references)。

## 編碼器串流指令（§4.3.1） {#encoder-stream-instructions-4-3-1}

作業碼分類（第一位元組的高位元）：

| 作業碼 | 指令 | 前綴寬度 |
|:------:|-------------|:------------:|
| `001` | Set Dynamic Table Capacity | 5 位元 |
| `1T`  | Insert with Name Reference（T = 靜態旗標） | 6 位元 |
| `01H` | Insert with Literal Name（H = 霍夫曼旗標） | 5 位元 |
| `000` | Duplicate（參考現有項目） | 5 位元 |

作業碼位元組佈局：

```
Set Capacity:            0 0 1 x x x x x
Insert w/ Name Ref:      1 T x x x x x x     (T=1 → 靜態，T=0 → 動態)
Insert w/ Literal Name:  0 1 H x x x x x
Duplicate:               0 0 0 x x x x x
```

請參閱 [`qpack_instructions_kat`](#references)。

## 解碼器串流指令（§4.3.2） {#decoder-stream-instructions-4-3-2}

| 作業碼 | 指令 | 前綴寬度 |
|:------:|-------------|:------------:|
| `1`    | Section Acknowledgement | 7 位元 |
| `01`   | Stream Cancellation | 6 位元 |
| `00`   | Insert Count Increment | 6 位元 |

```
Section Ack:             1 x x x x x x x     (stream_id)
Stream Cancel:           0 1 x x x x x x     (stream_id)
Insert Count Increment:  0 0 x x x x x x     (delta)
```

## 欄位區段（§4.5） {#field-sections-4-5}

欄位區段是 `HEADERS` 或 `PUSH_PROMISE` 訊框的酬載。前綴格式：

```
[Encoded Required Insert Count (8-bit prefix, varint)]
[Sign-bit + Delta Base (7-bit prefix, varint)]
[field lines...]
```

僅使用靜態表的區段以 `0x00 0x00` 開頭。下一個位元組的高位元用於識別表示法。`T` 設為 1 時選擇靜態表，`N` 標記絕不可索引的欄位，而 `H` 表示採用霍夫曼編碼的名稱。

| 作業碼 | 欄位行 | 前綴 |
|:------:|------|:------:|
| `1T` | Indexed | 6 位元 |
| `01NT` | Literal with a name reference | 4 位元 |
| `001NH` | Literal with a literal name | 3 位元 |
| `0001` | Indexed, post-base | 4 位元 |
| `0000N` | Literal with a post-base name reference | 3 位元 |

範例 — `:method: GET`（靜態索引 17）：

```
[0x00 0x00]        ← RIC + Delta Base
[0xD1]             ← 0xC0 | 17 — 索引欄位行，靜態
```

範例 — `GET https://example.com/` 的三欄位請求行：

```
[0x00 0x00]
[0xD1]             ← :method GET（靜態 17）
[0xD7]             ← :scheme https（靜態 23）
[0xC1]             ← :path /（靜態 1）
```

請參閱 [`qpack_field_section_kat`](#references)。

## 霍夫曼編解碼器（RFC 7541 附錄 B） {#huffman-codec-rfc-7541-appendix-b}

QPACK 重用了 HPACK 霍夫曼表。欄位行內的字串帶有一個前導位元，用於指示採用霍夫曼編碼或字面編碼：

```
[H x x x x x x x]   ← H = 霍夫曼旗標，長度採 7 位元前綴
[encoded bytes...]
```

僅當編碼後的長度嚴格小於原始位元組長度時，編碼器才會選擇霍夫曼編碼。請參閱 [`qpack_huffman_roundtrip`](#references) 與 [`rfc9204_qpack_huffman`](#references)。

公開解碼器接受來自 EOS 前綴的零至七個尾隨 1 位元。它會拒絕輸入中出現完整的 EOS 碼、過長的填補以及不完整的碼字。使用 RFC 碼本時，`www.example.com` 使用 89 個內容位元並佔用 12 個位元組。直譯器也能完整往返測試全部 256 個位元組字元集。目前在 macOS 上進行原生編譯時，降階處理（lowering）解碼器的固定大小工作陣列會停止編譯。

## API 介面 {#api-surface}

對於無狀態的區段與 `QpackHeaderField`，請使用 `core.net.h3.qpack.encode_field_section` 與 `decode_field_section`。針對 HTTP/2 `HeaderField` 值，`core.net.http3.qpack` 提供了 `QpackEncoder` 與 `QpackDecoder`。每個實例皆擁有可變的工作階段狀態。請使用雙方協商好的表格容量與受阻串流上限來建構兩者。

1. 在可變編碼器上呼叫 `encode`。它會將欄位區段與任何編碼器串流更新附加到各自獨立的輸出緩衝區。
2. 將有序的更新送入 `feed_encoder_stream`。單次呼叫可只提供指令的一部分。接著以串流 ID 與完整的欄位區段在可變解碼器上呼叫 `decode`。
3. 當傳回 `DecodeOutput.Blocked` 時，保留輸入並在更多更新抵達後於同一串流上重試。若要放棄該串流，請呼叫 `cancel_stream`。超過協商上限會傳回 `BlockedStreamLimitExceeded`。
4. 將來自 `take_decoder_stream` 的位元組傳送給對端的 `feed_decoder_stream`。這些回饋包含確認（acknowledgment）、插入計數遞增（insertion count increment）以及用於釋放未決參考的取消通知（cancellation）。

## 參考資料 {#references}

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
