---
sidebar_position: 2
title: "HTTP/3 訊框（RFC 9114 §7）"
description: "每種 HTTP/3 訊框型別的線路配置、串流合法性規則、SETTINGS 識別碼、單向串流前綴與 GOAWAY 語意。"
status: partial
status_detail: "HTTP/3 訊框編解碼器與串流型別輔助函式已實作於 core.net.h3.{frame, settings}，並在 core-tests/net/h3/frame、core-tests/net/h3/settings 與 core-tests/net/h3 中具備部分直譯器一致性涵蓋；原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "9cb78422f01a5002"
slug: "/zh-tw/docs/stdlib/net/http3/frames"
---

# HTTP/3 訊框 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

每個 HTTP/3 訊框皆共用 RFC 9114 §7.1 的線路格式：

```text
HTTP/3 Frame Format {
    Type (i),              // QUIC 可變長度整數
    Length (i),            // QUIC 可變長度整數：載荷位元組長度
    Frame Payload (..),
}
```

訊框透過三種 QUIC 串流類別傳遞：

- **控制串流（Control stream）** — 以串流型別 `0x00` 為前綴的單向串流，每個對端開啟一次；承載 `SETTINGS`、`CANCEL_PUSH`、`GOAWAY` 與 `MAX_PUSH_ID`。
- **請求／回應串流（Request / response streams）** — 用戶端發起的雙向串流（ID 為 `4 * N`）；承載 `DATA`、`HEADERS` 以及（由伺服器傳給用戶端的）`PUSH_PROMISE`。
- **推送串流（Push streams）** — 由伺服器發起、以串流型別 `0x01` 後接 `push_id` 為前綴的單向串流；承載 `HEADERS` 與 `DATA`。

請求或控制串流上的未知訊框型別會依 RFC 9114 §7.2.8 保留為 `H3Frame.ReservedFrame` 並予以忽略（包含 GREASE 型別 `0x1F * N + 0x21`）。

## 快速入門 {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{
    H3Frame, UniStreamType,
    encode_frame, decode_frame, encode_stream_type, decode_stream_type,
    SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE,
};

fn main() {
    // 為控制串流加上 0x00 前綴，隨後附加 SETTINGS 訊框。
    let mut wire: List<Byte> = List.new();
    encode_stream_type(&UniStreamType.ControlStream, &mut wire);

    let entries: List<(UInt64, UInt64)> = [
        (SETTING_QPACK_MAX_TABLE_CAPACITY, 4_u64),
        (SETTING_MAX_FIELD_SECTION_SIZE, 8_u64),
    ];
    let settings = H3Frame.SettingsFrame(entries);
    assert(settings.is_control_stream_legal());
    assert(!settings.is_request_stream_legal());
    encode_frame(&settings, &mut wire);

    // 先解碼單向串流前綴，再解碼 SETTINGS 訊框。
    let (stream_kind, prefix_len) = decode_stream_type(wire.as_slice()).unwrap();
    assert(stream_kind is UniStreamType.ControlStream);

    let (decoded, end_pos) = decode_frame(wire.as_slice(), prefix_len).unwrap();
    assert_eq(end_pos, wire.len());
    assert(decoded.is_control_stream_legal());
    print(f"h3 control stream + settings ok: {wire.len()}B\n");
}
```

## 訊框目錄 {#frame-catalogue}

| 型別 | 名稱 | 控制 | 請求 | 語意 |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `DATA` | — | 是 | 主體位元組串流 |
| `0x01` | `HEADERS` | — | 是 | QPACK 編碼的欄位區段 |
| `0x03` | `CANCEL_PUSH` | 是 | — | 拒絕伺服器推送（`push_id` varint） |
| `0x04` | `SETTINGS` | 是 | — | `(id, value)` varint 配對的參數清單 |
| `0x05` | `PUSH_PROMISE` | — | 是 | 伺服器推送公告（`push_id` + 標頭） |
| `0x07` | `GOAWAY` | 是 | — | 優雅關閉（`stream_id` 或 `push_id`） |
| `0x0D` | `MAX_PUSH_ID` | 是 | — | 提高伺服器推送 ID 上限 |
| 其他 | `ReservedFrame` | 是 | 是 | 忽略的擴充或 GREASE 訊框（RFC 9114 §7.2.8） |

`core.net.h3.frame` 在 `H3Frame`（`DataFrame`、`HeadersFrame`、`CancelPushFrame`、`SettingsFrame`、`PushPromiseFrame`、`GoawayFrame`、`MaxPushIdFrame`、`ReservedFrame`）之上提供 `encode_frame(&H3Frame, &mut List<Byte>)` 與 `decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>`。解碼錯誤會回報 `H3FrameError`（`Truncated`、`VarintFailure` 或 `InvalidValue(Text)`）。

## `SETTINGS` 訊框（`0x04`，§7.2.4） {#settings-frame-0x04-7-2-4}

```text
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

於 `core.net.h3.frame` 中已註冊的識別碼（前三項由 `core.net.h3` 重新匯出）：

| ID | 常數 | 預設值 | RFC |
| ---: | --- | ---: | --- |
| `0x01` | `SETTING_QPACK_MAX_TABLE_CAPACITY` | `0` | RFC 9204 §5 |
| `0x06` | `SETTING_MAX_FIELD_SECTION_SIZE` | 未指定 | RFC 9114 §7.2.4.1 |
| `0x07` | `SETTING_QPACK_BLOCKED_STREAMS` | `0` | RFC 9204 §5 |
| `0x08` | `SETTING_ENABLE_CONNECT_PROTOCOL` | `0`（關閉） | RFC 9220 |
| `0x33` | `SETTING_H3_DATAGRAM` | `0`（關閉） | RFC 9297 |

`H3Settings.defaults()` 省略 `0x06`。呼叫 `with_field_section_limit(n)` 可公告有限的未壓縮標頭大小上限（含 `0`）；超過 `2⁶² − 1` 的值會回傳 `H3Error.SettingOutOfRange`。省略時 `field_section_limit()` 回傳 `Maybe.None`，有提供時則回傳 `Maybe.Some(n)`。未知識別碼會保留在 `H3Settings` 內部（其 `extras` 欄位為私有），並可透過 `H3Settings.to_entries(&self)` 檢視。

帶有 `qpack_max_table_capacity = 4` 與 `max_field_section_size = 8` 的 `SETTINGS` 訊框範例：

```text
[0x04]        // SETTINGS type
[0x04]        // length = 4 bytes
[0x01 0x04]   // qpack_max_table_capacity = 4
[0x06 0x08]   // max_field_section_size = 8
```

## 串流合法性（§7.2） {#stream-legality-7-2}

| 訊框 | 控制串流 | 請求串流 | 推送串流 |
| --- | :---: | :---: | :---: |
| `DATA` | 否 | 是 | 是 |
| `HEADERS` | 否 | 是 | 是 |
| `CANCEL_PUSH` | 是 | 否 | 否 |
| `SETTINGS` | 僅限第一個訊框 | 否 | 否 |
| `PUSH_PROMISE` | 否 | 是（伺服器對用戶端） | 否 |
| `GOAWAY` | 是 | 否 | 否 |
| `MAX_PUSH_ID` | 是 | 否 | 否 |
| `ReservedFrame` | 是 | 是 | 是 |

`H3Frame` 公開了 `is_control_stream_legal(&self) -> Bool` 與 `is_request_stream_legal(&self) -> Bool`。錯置的訊框會產生 `H3Error.UnexpectedFrame { on_stream_kind, frame_type }`，而重複的 `SETTINGS` 訊框則會產生 `H3Error.SettingsRepeat`；兩者皆對應至線路代碼 `H3ErrorCode.H3_FRAME_UNEXPECTED`（`0x0105`）。

## 單向串流前綴（§6.2） {#unidirectional-stream-prefixes-6-2}

通訊雙方皆以 varint 前綴 `0x00` 開啟其控制串流，並緊接著發送 `SETTINGS`：

```text
[0x00]                                // ControlStream
[0x04] [len] [settings entries...]    // SETTINGS frame
[subsequent control frames...]
```

`UniStreamType`（`core.net.h3.frame` 中的 `encode_stream_type` / `decode_stream_type`）涵蓋：

- `0x00` — 控制串流（`STREAM_TYPE_CONTROL`）
- `0x01` — 推送串流（`STREAM_TYPE_PUSH`，後接 `push_id` varint）
- `0x02` — QPACK 編碼器串流
- `0x03` — QPACK 解碼器串流

## `GOAWAY`（`0x07`） {#goaway-0x07}

在控制串流上傳送的優雅關閉訊號，攜帶一個 varint：

- **伺服器對用戶端**：伺服器將處理的最後一個用戶端發起之請求 `stream_id`。
- **用戶端對伺服器**：用戶端將接受的最後一個 `push_id`。

超過該門檻的串流會以 `H3ErrorCode.H3_REQUEST_CANCELLED`（`0x010C`）遭拒。

## 延伸閱讀 {#see-also}

- [`core.net.h3` 概覽](/zh-tw/docs/stdlib/net/http3/) — 模組對照表與一致性狀態。
- [QPACK](/zh-tw/docs/stdlib/net/http3/qpack) — `HEADERS` 與 `PUSH_PROMISE` 內部的欄位區段編碼。
- [伺服器推送](/zh-tw/docs/stdlib/net/http3/server-push) — `PUSH_PROMISE`、`MAX_PUSH_ID` 與 `CANCEL_PUSH`。
