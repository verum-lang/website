---
sidebar_position: 5
title: "HTTP/3 サーバープッシュ (RFC 9114 §4.6 + §7.2.5)"
description: "PUSH_PROMISE の送出、push_id のライフサイクル、MAX_PUSH_ID バジェット、および CANCEL_PUSH。"
locale: "ja"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "c1b695626a431e12"
slug: "/ja/docs/stdlib/net/http3/server-push"
---

# HTTP/3 サーバープッシュ — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

サーバープッシュは、クライアントが要求する前に必要となるレスポンスをオリジンが先回りして送信する仕組みです。HTTP/3 ではサーバープッシュの適用範囲が明確に制御されており、クライアントが `MAX_PUSH_ID` 上限を通知することでオプトインし、サーバーは既存のリクエストストリーム上で `PUSH_PROMISE` を送出して通知したうえで、専用の単方向プッシュストリームでレスポンスを配信します。

## ライフサイクル {#lifecycle}

```
クライアント               サーバー
───────────               ────────
MAX_PUSH_ID(n) ────────►                          ← バジェット上限を引き上げ
                        ◄──── PUSH_PROMISE(id,H)   ← リクエストストリーム上で通知
                        ◄──── プッシュストリーム(id) ← 単方向ストリームを開始 (type 0x01)
                              [push_id][HEADERS][DATA...]
[任意]
CANCEL_PUSH(id) ───────►                          ← 未完了のプッシュを拒否
                        ◄──── CANCEL_PUSH(id)    ← サーバーが取り下げ
```

## PushEmitter (RFC 9114 §4.6) {#pushemitter-rfc-9114-4-6}

`core.net.h3.push`（`core.net.h3.*` からも再エクスポート）は `PushEmitter`、`PushReservation`、`PushError`、および `PUSH_STREAM_TYPE` を提供します。

`PushEmitter.new()` はクライアントからの付与がない状態で開始します。付与を受け取る前に `reserve(headers)` を呼び出すと `PushError.BudgetExhausted { requested, limit }` を返します。`grant(0)` はプッシュ ID `0` に対する 1 件の予約を許可し、それより大きい上限値は通知された ID を含みます。同じ上限の再付与やより小さい値の指定では、これまでに受信した最大の上限値が維持されます。

`reserve(encoded_headers)` が成功すると `PushReservation` を返します。

- `id(&self) -> UInt64` は割り当てられたプッシュ ID を返します。
- `into_frame(self) -> H3Frame` は、プッシュ ID と `reserve` に渡された QPACK エンコード済みリクエストヘッダーを保持する `H3Frame.PushPromiseFrame` を返します。

得られたフレームを `core.net.h3.frame.encode_frame(&frame, &mut out)` に渡して、元のリクエストストリーム上に `PUSH_PROMISE` をシリアライズします。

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

クライアントがプッシュ ID をキャンセルした場合は `mark_cancelled(push_id)` で記録し、プッシュストリームを開く前やデータを書き込む前に `is_cancelled(push_id)` を確認します。`mark_client_goneaway(max_push_id)` はクライアントからの `GOAWAY` 閾値を記録し、`max_push_id` 以上の後続予約を `PushError.ClientGoneAway` で失敗させます。`PushError` には、統合レイヤー側でキャンセル検査を行う呼び出し元向けの `AlreadyCancelled(UInt64)` も定義されています。

`PushEmitter` はサーバー側のプッシュ ID バジェット、キャンセル集合、および `GOAWAY` 上限をローカルに管理します。`H3Connection` はコントロールストリーム上の `CANCEL_PUSH` および `MAX_PUSH_ID` フレームを受け入れますが、単方向プッシュストリームの開始と書き込みをエンドツーエンドで駆動するのは呼び出し元またはサーバー統合レイヤーの役割です。

## PUSH_PROMISE フレーム (§7.2.5) {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← QPACK フィールドセクション
}
```

プッシュストリームではなく*リクエストストリーム*上で送信されます。`Push ID` はどの単方向プッシュストリームがレスポンスを運ぶかを識別します。`Encoded Field Section` は、サーバーが想定する*リクエスト*ヘッダーの QPACK フィールドセクションです。

## プッシュ単方向ストリーム本体 (§4.6) {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← ストリーム種別 = Push Stream
[varint push_id]                ← PUSH_PROMISE と一致
[HEADERS フレーム]              ← レスポンスステータス + レスポンスヘッダー
[DATA フレーム × N]             ← レスポンスボディ
[任意の TRAILERS]
```

`core.net.h3.push.PUSH_STREAM_TYPE` はストリーム種別バイト `0x01_u8` を定義します。`core.net.h3.frame` は単方向ストリームプレフィックスのエンコード・デコード用に `STREAM_TYPE_PUSH`、`UniStreamType.PushStream(UInt64)`、`encode_stream_type`、および `decode_stream_type` も提供します。

## MAX_PUSH_ID フレーム (§7.2.7) {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

クライアントはコントロールストリーム上で `H3Frame.MaxPushIdFrame(id)` を送信して上限を引き上げます。サーバーは通知された最大値以下のプッシュ ID を使用できます。

## CANCEL_PUSH フレーム (§7.2.3) {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

双方のピアが `H3Frame.CancelPushFrame(push_id)` を送信できます。クライアントは未完了のプロミスを拒否するため、サーバーはプッシュストリームを開く前に取り下げるために使用します。サーバーが既にストリームを開いている場合は `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`) でストリームをリセットします。

## 設定 {#configuration}

クライアントは `MAX_PUSH_ID` を送信しないことでサーバープッシュを無効のままにできます。サーバーは `PushError.BudgetExhausted` または `PushError.ClientGoneAway` の予約エラーを無視し、プッシュを行わずに元のリクエスト処理を継続できます。

## 参照 {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — `PUSH_PROMISE` / `CANCEL_PUSH` / `MAX_PUSH_ID` および `UniStreamType` エンコーダ
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — `PUSH_PROMISE` + `CANCEL_PUSH` + `MAX_PUSH_ID` バイト一致 KAT
