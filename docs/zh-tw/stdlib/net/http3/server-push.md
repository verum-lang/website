---
sidebar_position: 5
title: "HTTP/3 伺服器推送 (RFC 9114 §4.6 + §7.2.5)"
description: "PushEmitter 預算追蹤、PUSH_PROMISE 發送、推送串流分幀、MAX_PUSH_ID 與 CANCEL_PUSH。"
status: partial
status_detail: "core.net.h3.{push, frame} 中的 PushEmitter、PushReservation 與推送訊框編解碼器在 core-tests/net/h3/push 與 core-tests/net/h3/frame 中具備部分直譯器一致性涵蓋；原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "6dd26eb50482c0cd"
slug: "/zh-tw/docs/stdlib/net/http3/server-push"
---

# HTTP/3 伺服器推送 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

HTTP/3 伺服器推送嚴格採取選擇性啟用（opt-in）：用戶端透過 `MAX_PUSH_ID` 宣告推送預算，伺服器在既有的請求串流上透過 `PUSH_PROMISE` 保留並宣告一次推送，隨後伺服器在專用的單向推送串流（`0x01`）上傳遞推送的回應。

## 快速入門 {#quick-start}

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

fn main() {
    let mut emitter = PushEmitter.new();
    let headers: List<Byte> = [0xD1_u8]; // QPACK 索引項目 :method GET

    // 在用戶端透過 MAX_PUSH_ID 授權之前，保留會以 BudgetExhausted 失敗。
    assert(emitter.reserve(headers.clone()) is Result.Err(PushError.BudgetExhausted { .. }));

    // 授權包含端點的推送 ID 0..=1、保留 ID 0，並編碼其 PUSH_PROMISE 訊框。
    emitter.grant(1_u64);
    let reservation = emitter.reserve(headers.clone()).unwrap();
    assert_eq(reservation.id(), 0_u64);

    let promise = reservation.into_frame();
    let mut wire: List<Byte> = List.new();
    encode_frame(&promise, &mut wire);
    assert(wire.len() > 0);

    // 追蹤 CANCEL_PUSH 與用戶端 GOAWAY 上限。
    emitter.mark_cancelled(1_u64);
    assert(emitter.is_cancelled(1_u64));
    emitter.mark_client_goneaway(1_u64);
    assert(emitter.reserve(headers) is Result.Err(PushError.ClientGoneAway));
    print(f"h3 push ok: {wire.len()}B\n");
}
```

## 生命週期 {#lifecycle}

```text
Client                    Server
------                    ------
MAX_PUSH_ID(n) --------->                           // 提高包含端點的預算上限
                        <----- PUSH_PROMISE(id, H)  // 於請求串流上宣告
                        <----- push uni-stream (id) // 型別 0x01 + push_id + HEADERS + DATA
[選用]
CANCEL_PUSH(id) -------->                           // 拒絕未決的推送
                        <----- CANCEL_PUSH(id)      // 伺服器撤回推送
```

## `PushEmitter`（`core.net.h3.push`） {#pushemitter-core-net-h3-push}

`core.net.h3.push`（由 `core.net.h3` 重新匯出）提供 `PushEmitter`、`PushReservation`、`PushError` 與 `PUSH_STREAM_TYPE`（`0x01_u8`）。

### API 摘要 {#api-summary}

| 符號 | 簽章／角色 | 行為 |
|---|---|---|
| `PUSH_STREAM_TYPE` | `UInt8 = 0x01_u8` | 單向推送串流前綴位元組（RFC 9114 §6.2.2；`Byte` 為 `UInt8` 的別名）。 |
| `PushEmitter.new()` | `() -> PushEmitter` | 建立發射器，在呼叫 `grant(...)` 之前沒有推送預算。 |
| `emitter.grant(max_id)` | `(&mut self, UInt64)` | 提高包含端點的 `MAX_PUSH_ID` 上限（絕不降低既有授權）。 |
| `emitter.reserve(headers)` | `(&mut self, List<Byte>) -> Result<PushReservation, PushError>` | 在預算內配置下一個推送 ID，或回傳 `BudgetExhausted` / `ClientGoneAway`。 |
| `emitter.mark_cancelled(id)` / `is_cancelled(id)` | `(&mut self, UInt64)` / `(&self, UInt64) -> Bool` | 在開啟推送串流前追蹤 `CANCEL_PUSH` 訊框。 |
| `emitter.mark_client_goneaway(max_id)` | `(&mut self, UInt64)` | 將未來的保留限制於對端 `GOAWAY` 推送 ID 上限。 |
| `reservation.id()` / `into_frame()` | `(&self) -> UInt64` / `(self) -> H3Frame` | 讀取保留的推送 ID 或轉換為 `H3Frame.PushPromiseFrame`。 |

- `PushEmitter.new()` 初始時沒有用戶端授權；在授權之前呼叫 `reserve(headers)` 會回傳 `PushError.BudgetExhausted { requested, limit }`。
- `grant(max_id)` 設定包含端點的上限（`grant(0_u64)` 允許推送 ID `0`）。較小或重複的授權會保留已收到的最高上限。
- `reserve(encoded_headers)` 回傳 `Result<PushReservation, PushError>`，並公開 `id(&self) -> UInt64` 與 `into_frame(self) -> H3Frame`（產生 `H3Frame.PushPromiseFrame`；參閱[快速入門](#quick-start)）。
- 在開啟推送串流之前，使用 `mark_cancelled(push_id)` 記錄用戶端取消並以 `is_cancelled(push_id)` 檢查。
- 使用 `mark_client_goneaway(max_push_id)` 記錄用戶端 `GOAWAY` 限制，使後續等於或高於 `max_push_id` 的保留回傳 `PushError.ClientGoneAway`。`PushError.AlreadyCancelled(UInt64)` 則供整合層執行取消強制檢查使用。
- `PushEmitter` 在本機追蹤推送預算、取消與 `GOAWAY` 上限；`H3Connection.on_control_frame` 目前將 `MAX_PUSH_ID` 與 `CANCEL_PUSH` 視為空操作（no-op）接收而不會更新推送狀態，因此將 `PushEmitter` 接線以及端對端開啟並寫入推送單向串流皆由伺服器整合層處理。

## 傳輸分幀 {#wire-framing}

### `PUSH_PROMISE`（`0x05`，§7.2.5） {#pushpromise-0x05-7-2-5}

```text
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..),   // 經 QPACK 編碼的模擬請求標頭
}
```

### 推送單向串流（§4.6） {#push-unidirectional-stream-4-6}

```text
[varint 0x01]                     // STREAM_TYPE_PUSH / PUSH_STREAM_TYPE
[varint push_id]                  // 對應 PUSH_PROMISE
[HEADERS frame]                   // 推送回應的狀態與標頭
[DATA frame * N]                  // 推送回應主體
[可選的尾端 HEADERS]
```

`core.net.h3.frame` 提供 `STREAM_TYPE_PUSH`、`UniStreamType.PushStream(UInt64)`、`encode_stream_type` 與 `decode_stream_type`。

### `MAX_PUSH_ID`（`0x0D`）與 `CANCEL_PUSH`（`0x03`） {#maxpushid-0x0d-and-cancelpush-0x03}

- **`H3Frame.MaxPushIdFrame(id)`**：由用戶端在其控制串流上傳送，以允許小於或等於 `id` 的推送 ID。省略 `MAX_PUSH_ID` 會使伺服器推送維持停用狀態。
- **`H3Frame.CancelPushFrame(push_id)`**：由任一對等端傳送，以取消未決的推送。若伺服器已經開啟該推送串流，則會以 `H3ErrorCode.H3_REQUEST_CANCELLED`（`0x010C`）重設該串流。

## 另請參閱 {#see-also}

- [`core.net.h3` 概覽](/zh-tw/docs/stdlib/net/http3/) — 模組對照表與一致性狀態。
- [HTTP/3 訊框](/zh-tw/docs/stdlib/net/http3/frames) — 控制串流與單向串流型別。
- [QPACK](/zh-tw/docs/stdlib/net/http3/qpack) — 為 `PUSH_PROMISE` 編碼模擬請求標頭。
