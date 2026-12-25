---
sidebar_position: 5
title: HTTP/3 伺服器推送 (RFC 9114 §4.6 + §7.2.5)
description: PUSH_PROMISE 發送、push_id 生命週期、MAX_PUSH_ID 預算與 CANCEL_PUSH。
locale: "zh-tw"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "c1b695626a431e12"
slug: "/zh-tw/docs/stdlib/net/http3/server-push"
---

# HTTP/3 伺服器推送 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

伺服器推送（server push）允許來源端在用戶端提出請求之前，預先傳送用戶端將會需要的回應。HTTP/3 明確地界定了伺服器推送的範圍：用戶端透過宣告 `MAX_PUSH_ID` 上限來選擇啟用，伺服器則在現有的請求串流上以 `PUSH_PROMISE` 宣告推送，並在專用的單向推送串流上傳遞推送的回應。

## 生命週期 {#lifecycle}

```
Client                    Server
──────                    ──────
MAX_PUSH_ID(n) ────────►                          ← 提高預算上限
                        ◄──── PUSH_PROMISE(id,H)   ← 於請求串流上宣告
                        ◄──── push stream (id)   ← 開啟單向串流（型別 0x01）
                              [push_id][HEADERS][DATA...]
[選用]
CANCEL_PUSH(id) ───────►                          ← 拒絕未決的推送
                        ◄──── CANCEL_PUSH(id)    ← 伺服器取消推送
```

## PushEmitter（RFC 9114 §4.6） {#pushemitter-rfc-9114-4-6}

`core.net.h3.push`（由 `core.net.h3.*` 重新匯出）提供了 `PushEmitter`、`PushReservation`、`PushError` 與 `PUSH_STREAM_TYPE`。

`PushEmitter.new()` 初始時沒有用戶端授予的額度。在任何授權之前呼叫 `reserve(headers)` 會傳回 `PushError.BudgetExhausted { requested, limit }`。`grant(0)` 允許為推送 ID `0` 進行單次保留；較高的上限皆包含所宣告的 ID。重複授予或傳入較小的值會保留先前已收到的最高上限。

成功呼叫 `reserve(encoded_headers)` 會傳回一個 `PushReservation`：

- `id(&self) -> UInt64` 傳回所配置的推送 ID。
- `into_frame(self) -> H3Frame` 傳回一個 `H3Frame.PushPromiseFrame`，內含推送 ID 與提供給 `reserve` 的 QPACK 編碼請求標頭。

將產生的訊框傳遞給 `core.net.h3.frame.encode_frame(&frame, &mut out)`，即可在原始請求串流上將 `PUSH_PROMISE` 序列化：

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

let mut emitter = PushEmitter.new();
emitter.grant(3_u64);

let headers: List<Byte> = [0xD1_u8]; // QPACK indexed :method GET
let reservation = emitter.reserve(headers)?;
let push_id = reservation.id();

let promise = reservation.into_frame();
let mut wire: List<Byte> = List.new();
encode_frame(&promise, &mut wire);
```

當用戶端取消某個推送 ID 時，使用 `mark_cancelled(push_id)` 加以記錄，並在開啟或寫入推送串流前檢查 `is_cancelled(push_id)`。`mark_client_goneaway(max_push_id)` 會記錄用戶端的 `GOAWAY` 門檻值，使得後續等於或高於 `max_push_id` 的保留請求以 `PushError.ClientGoneAway` 失敗。`PushError` 也定義了 `AlreadyCancelled(UInt64)`，供在整合層強制執行取消檢查的呼叫端使用。

`PushEmitter` 在本機端管理伺服器端的推送 ID 預算、取消集合與 `GOAWAY` 上限；`H3Connection` 會在控制串流上接收 `CANCEL_PUSH` 與 `MAX_PUSH_ID` 訊框，而端對端開啟與寫入單向推送串流則由呼叫端或伺服器整合層驅動。

## PUSH_PROMISE 訊框（§7.2.5） {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← QPACK 欄位區段
}
```

發送於*請求串流*上（而非推送串流）。`Push ID` 用於識別哪一條單向推送串流負責承載該回應。`Encoded Field Section` 是伺服器正在模擬之*請求*標頭的 QPACK 欄位區段。

## 推送單向串流主體（§4.6） {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← 串流型別 = Push Stream
[varint push_id]                ← 與 PUSH_PROMISE 相符
[HEADERS frame]                 ← 回應狀態 + 回應標頭
[DATA frame × N]                ← 回應主體
[選用 TRAILERS]
```

`core.net.h3.push.PUSH_STREAM_TYPE` 定義了串流型別位元組 `0x01_u8`。`core.net.h3.frame` 亦提供 `STREAM_TYPE_PUSH`、`UniStreamType.PushStream(UInt64)`、`encode_stream_type` 與 `decode_stream_type`，用於封裝與解析單向串流前綴。

## MAX_PUSH_ID 訊框（§7.2.7） {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

用戶端藉由在其控制串流上傳送 `H3Frame.MaxPushIdFrame(id)` 來提高上限。伺服器可使用小於或等於所宣告最大值的推送 ID。

## CANCEL_PUSH 訊框（§7.2.3） {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

任一對端皆可傳送 `H3Frame.CancelPushFrame(push_id)`：用戶端用以拒絕未決的承諾，伺服器則用以在開啟推送串流前撤回承諾。若伺服器已開啟該串流，則會以 `H3ErrorCode.H3_REQUEST_CANCELLED`（`0x010C`）重設該串流。

## 組態設定 {#configuration}

用戶端只要省略 `MAX_PUSH_ID` 即可停用伺服器推送。伺服器則可忽略 `PushError.BudgetExhausted` 或 `PushError.ClientGoneAway` 保留錯誤，繼續提供原始請求的服務而不進行推送。

## 參考資料 {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — `PUSH_PROMISE` / `CANCEL_PUSH` / `MAX_PUSH_ID` 與 `UniStreamType` 編碼器
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — `PUSH_PROMISE` + `CANCEL_PUSH` + `MAX_PUSH_ID` 位元組精確 KAT
