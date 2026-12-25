---
sidebar_position: 2
title: "HTTP/3 訊框（RFC 9114 §7）"
description: "請求、回應與控制串流上每種 HTTP/3 訊框型別的位元組精確線路配置。"
locale: "zh-tw"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "144379506a04d945"
slug: "/zh-tw/docs/stdlib/net/http3/frames"
---

# HTTP/3 訊框 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

每個 HTTP/3 訊框皆具備以下共通結構：

```
HTTP/3 Frame Format {
    Type (i),              ← QUIC varint
    Length (i),            ← QUIC varint：有效負載位元組數
    Frame Payload (..),
}
```

訊框透過以下三種串流傳遞：

- **控制串流（Control stream）** — 由通訊雙方各自開啟一次、帶有串流型別前綴 `0x00` 的單向串流；承載 `SETTINGS`、`CANCEL_PUSH`、`GOAWAY` 與 `MAX_PUSH_ID`。
- **請求 / 回應串流（Request / response streams）** — 由用戶端發起的雙向 QUIC 串流（串流 ID 為 `4 × N`，最高至 `2⁶² − 4`）；承載 `DATA`、`HEADERS` 與（伺服器 → 用戶端）`PUSH_PROMISE`。
- **推送串流（Push stream）** — 由伺服器發起的單向串流，以串流型別前綴 `0x01` 後接 `push_id` varint 開頭；承載 `HEADERS` 與 `DATA`。

Type 與 Length 皆為 QUIC 變長整數（RFC 9000 §16）。請求或控制串流上的未知訊框型別「必須（MUST）」被忽略（RFC 9114 §7.2.8）。來自 RFC 8701 的 GREASE 訊框型別 `0x1F × N + 0x21` 即用於驗證此規範。

## 訊框目錄 {#frame-catalogue}

| 型別 | 名稱 | 控制串流 | 請求串流 | 語意 |
|-----:|------|:-------:|:-------:|------|
| 0x00 | `DATA` | — | ✓ | 主體位元組串流 |
| 0x01 | `HEADERS` | — | ✓ | 經 QPACK 編碼的欄位區段 |
| 0x03 | `CANCEL_PUSH` | ✓ | — | 拒絕伺服器推送（`push_id` varint） |
| 0x04 | `SETTINGS` | ✓ | — | 參數清單 `(id, value)` varint 配對 |
| 0x05 | `PUSH_PROMISE` | — | ✓ | 伺服器推送宣告（`push_id` + 標頭） |
| 0x07 | `GOAWAY` | ✓ | — | 優雅關閉（`stream_id` 或 `push_id`） |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | 提高推送額度（`max_push_id`） |
| 任意 | `ReservedFrame` | 兩者皆可 | 兩者皆可 | 直接穿透；依 RFC 9114 §7.2.8 忽略 |

在 `core.net.h3.frame` 中，`encode_frame(&H3Frame, &mut List<Byte>)` 與 `decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` 會序列化及剖析 `H3Frame` 和型別（`DataFrame`、`HeadersFrame`、`CancelPushFrame`、`SettingsFrame`、`PushPromiseFrame`、`GoawayFrame`、`MaxPushIdFrame`、`ReservedFrame`）。解碼錯誤會以 `H3FrameError`（`Truncated`、`VarintFailure` 或 `InvalidValue(Text)`）呈現。

## SETTINGS 訊框主體（§7.2.4） {#settings-frame-body-7-2-4}

```
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

已註冊的識別碼（`core.net.h3.frame` 與 `core.net.h3.settings`）：

| ID | 名稱 | 預設值 | RFC |
|---:|------|-------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | 未指定 | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0（關閉） | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0（關閉） | RFC 9297 |

`H3Settings.defaults()` 會省略識別碼 `0x06`。若要宣告有限的未壓縮欄位區段大小上限，請呼叫 `with_field_section_limit(n)`。零值會明確編碼。超過 `2⁶² − 1`（`QUIC_VARINT_MAX`）的數值無法放入 QUIC 變長整數，因此會回傳 `H3Error.SettingOutOfRange`。當對端省略該設定時，`field_section_limit()` 會回傳 `Maybe.None`；當對端提供數值時則回傳 `Maybe.Some(n)`。未知識別碼會保留在 `H3Settings.extras` 中。請參閱 [RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2)。

當 `qpack_max_table_capacity=4`、`max_field_section_size=8` 時，位元組精確的 `SETTINGS` 如下：

```
[0x04]        ← SETTINGS 型別
[0x04]        ← 長度 = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

請參閱 [`frame_encode_kat`](#references) 與 [`settings_codepoints`](#references)。

## 訊框合法性（§7.2） {#frame-legality-7-2}

| 訊框 | 控制串流 | 請求串流 | 推送串流 |
|------|:---:|:---:|:---:|
| `DATA` | ✗ | ✓ | ✓ |
| `HEADERS` | ✗ | ✓ | ✓ |
| `CANCEL_PUSH` | ✓ | ✗ | ✗ |
| `SETTINGS` | 僅限首個訊框 | ✗ | ✗ |
| `PUSH_PROMISE` | ✗ | ✓（伺服器 → 用戶端） | ✗ |
| `GOAWAY` | ✓ | ✗ | ✗ |
| `MAX_PUSH_ID` | ✓ | ✗ | ✗ |
| `ReservedFrame` | ✓ | ✓ | ✓ |

`H3Frame` 型別公開兩個述詞方法：

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

在錯誤的串流上出現不合法的訊框會產生 `H3Error.UnexpectedFrame { on_stream_kind, frame_type }`（重複的 `SETTINGS` 訊框則會產生 `H3Error.SettingsRepeat`）；兩者皆對應至線路應用程式碼 `H3ErrorCode.H3_FRAME_UNEXPECTED`（`0x0105`）。

## 連線建立 {#connection-establishment}

通訊雙方各自藉由寫入串流型別前綴（控制串流為 varint `0x00`）並緊接著傳送 `SETTINGS` 訊框來開啟控制串流：

```
[0x00]                                ← 控制串流型別 (varint)
[0x04] [len] [settings entries...]    ← SETTINGS 訊框
[further control frames...]
```

其他單向串流型別（`UniStreamType`，由 `encode_stream_type` 與 `decode_stream_type` 編碼／解碼）：

- **推送串流** — 型別 `0x01`（後接 `push_id` varint，由伺服器發起）
- **QPACK 編碼器串流** — 型別 `0x02`
- **QPACK 解碼器串流** — 型別 `0x03`

每個端點皆會各自發出自己的控制、編碼器與解碼器單向串流。請參閱 [QPACK](./qpack)。

## 伺服器推送流程 {#server-push-flow}

用戶端透過宣告 `MAX_PUSH_ID` 來允許推送；伺服器在請求串流上傳送參照某個被推送資源 `push_id` 的 `PUSH_PROMISE`，接著開啟一個承載回應標頭與主體的推送單向串流。

`PUSH_PROMISE` 線路配置：

```
[0x05]                          ← 型別
[length]                        ← varint: push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← QPACK 欄位區段
```

流量控制：

- `CANCEL_PUSH(push_id)` — 任一方拒絕尚未完成的推送。
- `MAX_PUSH_ID(id)` — 用戶端提高伺服器的推送額度。

請參閱[伺服器推送](./server-push)。

## GOAWAY {#goaway}

控制串流上的優雅關閉訊號。有效負載為單一 varint：

- **來自伺服器：**伺服器將會處理的最後一個由用戶端發起之請求 `stream_id`。
- **來自用戶端：**用戶端將會接受的最後一個 `push_id`。

高於該識別碼的新增串流將會以 `H3ErrorCode.H3_REQUEST_CANCELLED`（`0x010C`）予以拒絕。

## 參考資料 {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
