---
sidebar_position: 5
title: "HTTP/3 サーバープッシュ (RFC 9114 §4.6 + §7.2.5)"
description: "PushEmitter バジェット追跡、PUSH_PROMISE 送出、プッシュストリームフレーミング、MAX_PUSH_ID、および CANCEL_PUSH。"
status: partial
status_detail: "core.net.h3.{push, frame} の PushEmitter、PushReservation、およびプッシュフレームコーデックは core-tests/net/h3/push および core-tests/net/h3/frame で部分的なインタプリタ適合性カバレッジを備えています。ネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "6dd26eb50482c0cd"
slug: "/ja/docs/stdlib/net/http3/server-push"
---

# HTTP/3 サーバープッシュ — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

HTTP/3 サーバープッシュは厳密にオプトイン方式です。クライアントが `MAX_PUSH_ID` を介してプッシュバジェットを通知し、サーバーは既存のリクエストストリーム上で `PUSH_PROMISE` を介してプッシュを予約・通知したうえで、専用の単方向プッシュストリーム（`0x01`）上でプッシュされたレスポンスを配信します。

## クイックスタート {#quick-start}

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

fn main() {
    let mut emitter = PushEmitter.new();
    let headers: List<Byte> = [0xD1_u8]; // QPACK インデックス済み :method GET

    // クライアントからの MAX_PUSH_ID 許可前は、予約は BudgetExhausted で失敗します。
    assert(emitter.reserve(headers.clone()) is Result.Err(PushError.BudgetExhausted { .. }));

    // 包含的なプッシュ ID 0..=1 を許可し、ID 0 を予約してその PUSH_PROMISE フレームをエンコードします。
    emitter.grant(1_u64);
    let reservation = emitter.reserve(headers.clone()).unwrap();
    assert_eq(reservation.id(), 0_u64);

    let promise = reservation.into_frame();
    let mut wire: List<Byte> = List.new();
    encode_frame(&promise, &mut wire);
    assert(wire.len() > 0);

    // CANCEL_PUSH およびクライアントの GOAWAY 上限を追跡します。
    emitter.mark_cancelled(1_u64);
    assert(emitter.is_cancelled(1_u64));
    emitter.mark_client_goneaway(1_u64);
    assert(emitter.reserve(headers) is Result.Err(PushError.ClientGoneAway));
    print(f"h3 push ok: {wire.len()}B\n");
}
```

## ライフサイクル {#lifecycle}

```text
Client                    Server
------                    ------
MAX_PUSH_ID(n) --------->                           // 包含バジェットを引き上げ
                        <----- PUSH_PROMISE(id, H)  // リクエストストリーム上で通知
                        <----- push uni-stream (id) // type 0x01 + push_id + HEADERS + DATA
[任意]
CANCEL_PUSH(id) -------->                           // 未完了のプッシュを拒否
                        <----- CANCEL_PUSH(id)      // サーバーがプッシュを取り下げ
```

## `PushEmitter`（`core.net.h3.push`） {#pushemitter-core-net-h3-push}

`core.net.h3.push`（`core.net.h3` により再エクスポート）は `PushEmitter`、`PushReservation`、`PushError`、および `PUSH_STREAM_TYPE`（`0x01_u8`）を提供します。

### API サマリー {#api-summary}

| シンボル | シグネチャ / 役割 | 振る舞い |
|---|---|---|
| `PUSH_STREAM_TYPE` | `UInt8 = 0x01_u8` | 単方向プッシュストリームのプレフィックスバイト（RFC 9114 §6.2.2、`Byte` は `UInt8` のエイリアス）。 |
| `PushEmitter.new()` | `() -> PushEmitter` | `grant(...)` が呼ばれるまでプッシュバジェットのないエミッタを作成します。 |
| `emitter.grant(max_id)` | `(&mut self, UInt64)` | 包含的な `MAX_PUSH_ID` 上限を引き上げます（既存の許可を下げることはありません）。 |
| `emitter.reserve(headers)` | `(&mut self, List<Byte>) -> Result<PushReservation, PushError>` | バジェット内で次のプッシュ ID を割り当てるか、`BudgetExhausted` / `ClientGoneAway` を返します。 |
| `emitter.mark_cancelled(id)` / `is_cancelled(id)` | `(&mut self, UInt64)` / `(&self, UInt64) -> Bool` | プッシュストリームを開く前に `CANCEL_PUSH` フレームを追跡します。 |
| `emitter.mark_client_goneaway(max_id)` | `(&mut self, UInt64)` | 今後の予約をピアの `GOAWAY` プッシュ ID 上限に制限します。 |
| `reservation.id()` / `into_frame()` | `(&self) -> UInt64` / `(self) -> H3Frame` | 予約されたプッシュ ID を読み取るか、`H3Frame.PushPromiseFrame` へ変換します。 |

- `PushEmitter.new()` はクライアントからの許可なしの状態から開始します。許可前に `reserve(headers)` を呼び出すと `PushError.BudgetExhausted { requested, limit }` を返します。
- `grant(max_id)` は包含的な上限を設定します（`grant(0_u64)` はプッシュ ID `0` を許可します）。より低い、または重複する許可では、受信した最高上限が保持されます。
- `reserve(encoded_headers)` は `Result<PushReservation, PushError>` を返し、`id(&self) -> UInt64` および `into_frame(self) -> H3Frame`（`H3Frame.PushPromiseFrame` を生成。[クイックスタート](#quick-start) を参照）を公開します。
- プッシュストリームを開く前に、`mark_cancelled(push_id)` でクライアントのキャンセルを記録し、`is_cancelled(push_id)` で確認してください。
- 後続の `max_push_id` 以上の予約が `PushError.ClientGoneAway` を返すように、`mark_client_goneaway(max_push_id)` でクライアントの `GOAWAY` 制限を記録します。統合層のキャンセル強制向けに `PushError.AlreadyCancelled(UInt64)` も利用可能です。
- `PushEmitter` はプッシュバジェット、キャンセル、および `GOAWAY` 上限をローカルで追跡します。現在 `H3Connection.on_control_frame` は `MAX_PUSH_ID` と `CANCEL_PUSH` をプッシュ状態を更新しない no-op として受け入れるため、`PushEmitter` の接続やプッシュ単方向ストリームをエンドツーエンドで開いて書き込む処理はサーバー統合層で扱われます。

## ワイヤフレーミング {#wire-framing}

### `PUSH_PROMISE`（`0x05`、§7.2.5） {#pushpromise-0x05-7-2-5}

```text
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..),   // QPACK エンコードされた擬似リクエストヘッダ
}
```

### プッシュ単方向ストリーム（§4.6） {#push-unidirectional-stream-4-6}

```text
[varint 0x01]                     // STREAM_TYPE_PUSH / PUSH_STREAM_TYPE
[varint push_id]                  // PUSH_PROMISE に一致
[HEADERS frame]                   // プッシュされたレスポンスステータス + ヘッダ
[DATA frame * N]                  // プッシュされたレスポンスボディ
[任意の末尾 HEADERS]
```

`core.net.h3.frame` は `STREAM_TYPE_PUSH`、`UniStreamType.PushStream(UInt64)`、`encode_stream_type`、および `decode_stream_type` を提供します。

### `MAX_PUSH_ID`（`0x0D`）および `CANCEL_PUSH`（`0x03`） {#maxpushid-0x0d-and-cancelpush-0x03}

- **`H3Frame.MaxPushIdFrame(id)`**: `id` 以下のプッシュ ID を許可するために、クライアントが自身の制御ストリーム上で送信します。`MAX_PUSH_ID` を省略するとサーバープッシュは無効のままになります。
- **`H3Frame.CancelPushFrame(push_id)`**: 未完了のプッシュをキャンセルするためにいずれかのピアから送信されます。サーバーがすでにプッシュストリームを開いている場合、`H3ErrorCode.H3_REQUEST_CANCELLED`（`0x010C`）でそのストリームをリセットします。

## 関連項目 {#see-also}

- [`core.net.h3` 概要](/ja/docs/stdlib/net/http3/) — モジュールマップと適合性ステータス。
- [HTTP/3 フレーム](/ja/docs/stdlib/net/http3/frames) — 制御ストリームおよび単方向ストリームの型。
- [QPACK](/ja/docs/stdlib/net/http3/qpack) — `PUSH_PROMISE` 用の擬似リクエストヘッダのエンコード。
