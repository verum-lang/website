---
sidebar_position: 5
title: "HTTP/3 サーバープッシュ (RFC 9114 §4.6 + §7.2.5)"
description: "PUSH_PROMISE の送出、push_id のライフサイクル、MAX_PUSH_ID バジェット、および CANCEL_PUSH。"
locale: "ja"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "dbebc3c33830ba5c"
slug: "/ja/docs/stdlib/net/http3/server-push"
---

# HTTP/3 サーバープッシュ — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

サーバープッシュにより、オリジンはクライアントが必要とするリソースを、
リクエストされる前に先回りして送信できます。（実用上廃止された）HTTP/2 のプッシュとは
異なり、HTTP/3 のプッシュはスコープが明確に限定されています。クライアントが `MAX_PUSH_ID` で
明示的にオプトインし、サーバーが `PUSH_PROMISE` で予告し、サーバーがリソースごとに
プッシュ単方向ストリームを開きます。

## ライフサイクル {#lifecycle}

```
Client                    Server
──────                    ──────
MAX_PUSH_ID(n) ────────►                          ← バジェットを引き上げ
                        ◄──── PUSH_PROMISE(id,H)   ← リクエストストリーム上で予告
                        ◄──── push stream id=1   ← 単方向ストリームを開く (type 0x01)
                              [push_id][HEADERS][DATA...]
[任意]
CANCEL_PUSH(id) ───────►                          ← 未完了のプッシュを拒否
                        ◄──── CANCEL_PUSH(id)    ← サーバーが取り下げ
```

## PushEmitter (RFC 9114 §4.6) {#pushemitter-rfc-9114-4-6}

`PushEmitter.new()` はクライアントからの許可がない状態で開始します。`reserve(headers)` は、
ピアが最大プッシュ ID を通知するまで `PushError.BudgetExhausted` を返します。
`grant(0)` は ID 0 に対する 1 件の予約のみを許可します。それより大きい上限は、
通知された ID 自体を含みます。同じ許可を繰り返したり、より小さい値を渡したりした場合は、
それまでに受信した最大の上限値が維持されます。

予約に成功すると、`id()` を通じてその ID を取得できます。`into_frame()` の結果を
`encode_frame` に渡して、リクエストストリーム上に PUSH_PROMISE を書き込みます。
このフレームは同じ ID と、`reserve` に渡された QPACK ヘッダバイト列を保持します。
インタプリタはこれらのフレームをエンコードします。macOS では、`encode_frame` への
ネイティブ呼び出しが、1 バイトの DATA フレームの場合を含め、終了コード 1 でプログラムを
終了させることがあります。

クライアントが ID をキャンセルしたときは、その ID を `mark_cancelled(id)` に渡し、
さらにデータを送信する前に `is_cancelled(id)` を確認してください。`mark_client_goneaway(cap)` は、
`cap` 以上の後続の予約を拒否します。

## PUSH_PROMISE フレーム (§7.2.5) {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← QPACK フィールドセクション
}
```

（プッシュストリームではなく）*リクエストストリーム* 上で送出されます。`Push ID` は、
後続のどのプッシュ単方向ストリームがレスポンスを運ぶかを識別します。`Encoded Field Section` は、
サーバーがシミュレートしている *リクエスト* ヘッダの QPACK ワイヤ表現です。

## プッシュ単方向ストリーム本体 (§4.6) {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← ストリーム型 = Push Stream
[varint push_id]                ← PUSH_PROMISE と一致
[HEADERS frame]                 ← レスポンスステータス + レスポンスヘッダ
[DATA frame × N]                ← レスポンスボディ
[任意の TRAILERS]
```

## MAX_PUSH_ID フレーム (§7.2.7) {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

クライアントは MAX_PUSH_ID を送信して上限を引き上げます。サーバーは通知された最大値以下の ID を
使用できます。

## CANCEL_PUSH フレーム (§7.2.3) {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

どちらのピアからも送信できます。クライアントは未完了の約束を拒否するために、サーバーは
プッシュストリームを開く前に取り下げるために使用します。サーバーがすでにストリームを
開いている場合は、`H3_REQUEST_CANCELLED` でリセットします。

## 設定 {#configuration}

クライアントは MAX_PUSH_ID を省略することでサーバープッシュを無効のままにできます。
サーバーは拒否された予約をスキップし、元のリクエストの処理を続行できます。

## 参照 {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — PUSH_PROMISE / CANCEL_PUSH / MAX_PUSH_ID
  エンコーダ
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — PUSH_PROMISE
  + CANCEL_PUSH + MAX_PUSH_ID バイト完全一致テスト
