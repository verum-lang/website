---
sidebar_position: 2
title: "HTTP/3 フレーム (RFC 9114 §7)"
description: "リクエスト・レスポンス・制御ストリーム上のすべての HTTP/3 フレーム型のバイト単位のワイヤレイアウト。"
locale: "ja"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "144379506a04d945"
slug: "/ja/docs/stdlib/net/http3/frames"
---

# HTTP/3 フレーム — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

すべての HTTP/3 フレームは次の共通フォーマットを持ちます。

```
HTTP/3 Frame Format {
    Type (i),              ← QUIC varint
    Length (i),            ← QUIC varint: ペイロードのバイト数
    Frame Payload (..),
}
```

フレームは次のストリーム上で運ばれます。

- **制御ストリーム (Control stream)** — 各ピアが 1 回だけ開く、ストリーム型プレフィックス `0x00` の単方向ストリーム。`SETTINGS`、`CANCEL_PUSH`、`GOAWAY`、`MAX_PUSH_ID` を運びます。
- **リクエスト／レスポンスストリーム** — クライアント開始の双方向 QUIC ストリーム（ストリーム ID は `4 × N`、最大 `2⁶² − 4`）。`DATA`、`HEADERS`、および（サーバー → クライアント方向で）`PUSH_PROMISE` を運びます。
- **プッシュストリーム (Push stream)** — サーバー開始の単方向ストリームで、ストリーム型プレフィックス `0x01` に続けて `push_id` の varint が付きます。`HEADERS` と `DATA` を運びます。

Type と Length はいずれも QUIC 可変長整数（RFC 9000 §16）です。リクエストストリームや制御ストリーム上の未知のフレーム型は無視しなければなりません（RFC 9114 §7.2.8）。RFC 8701 の GREASE フレーム型 `0x1F × N + 0x21` はこの規律を検証するために使用されます。

## フレームカタログ {#frame-catalogue}

| 型 | 名前 | 制御 | リクエスト | セマンティクス |
|-----:|------|:-------:|:-------:|-----------|
| 0x00 | `DATA` | — | ✓ | ボディのバイトストリーム |
| 0x01 | `HEADERS` | — | ✓ | QPACK エンコード済みフィールドセクション |
| 0x03 | `CANCEL_PUSH` | ✓ | — | サーバープッシュを拒否（`push_id` varint） |
| 0x04 | `SETTINGS` | ✓ | — | パラメータリスト `(id, value)` の varint ペア |
| 0x05 | `PUSH_PROMISE` | — | ✓ | サーバープッシュの予告（`push_id` + ヘッダ） |
| 0x07 | `GOAWAY` | ✓ | — | グレースフルシャットダウン（`stream_id` または `push_id`） |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | プッシュ上限の引き上げ（`max_push_id`） |
| 任意 | `ReservedFrame` | 両方 | 両方 | パススルー；RFC 9114 §7.2.8 に従い無視 |

`core.net.h3.frame` では、`encode_frame(&H3Frame, &mut List<Byte>)` と `decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` が `H3Frame` 直和型（`DataFrame`、`HeadersFrame`、`CancelPushFrame`、`SettingsFrame`、`PushPromiseFrame`、`GoawayFrame`、`MaxPushIdFrame`、`ReservedFrame`）をシリアライズおよびパースします。デコードエラーは `H3FrameError`（`Truncated`、`VarintFailure`、`InvalidValue(Text)`）として返されます。

## SETTINGS フレーム本体 (§7.2.4) {#settings-frame-body-7-2-4}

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

登録済み識別子（`core.net.h3.frame` および `core.net.h3.settings`）:

| ID | 名前 | デフォルト | RFC |
|---:|------|--------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | 未指定 | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (無効) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (無効) | RFC 9297 |

`H3Settings.defaults()` は識別子 `0x06` を省略します。非圧縮フィールドセクションの有限な最大サイズを広告するには、`with_field_section_limit(n)` を呼び出します。ゼロは明示的にエンコードされます。`2⁶² − 1`（`QUIC_VARINT_MAX`）を超える値は QUIC 可変長整数に収まらないため `H3Error.SettingOutOfRange` を返します。`field_section_limit()` はピアが設定を省略していれば `Maybe.None`、値を指定していれば `Maybe.Some(n)` を返します。未知の識別子は `H3Settings.extras` に保持されます。[RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2) を参照してください。

`qpack_max_table_capacity=4`、`max_field_section_size=8` のバイト正確な `SETTINGS`:

```
[0x04]        ← SETTINGS 型
[0x04]        ← 長さ = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

[`frame_encode_kat`](#references) および [`settings_codepoints`](#references) を参照してください。

## フレームの正当性 (§7.2) {#frame-legality-7-2}

| フレーム | 制御ストリーム上 | リクエストストリーム上 | プッシュストリーム上 |
|-------|:---:|:---:|:---:|
| `DATA` | ✗ | ✓ | ✓ |
| `HEADERS` | ✗ | ✓ | ✓ |
| `CANCEL_PUSH` | ✓ | ✗ | ✗ |
| `SETTINGS` | 先頭のみ | ✗ | ✗ |
| `PUSH_PROMISE` | ✗ | ✓ (サーバー → クライアント) | ✗ |
| `GOAWAY` | ✓ | ✗ | ✗ |
| `MAX_PUSH_ID` | ✓ | ✗ | ✗ |
| `ReservedFrame` | ✓ | ✓ | ✓ |

`H3Frame` 型は 2 つの述語メソッドを公開しています。

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

誤ったストリーム上の不正なフレームは `H3Error.UnexpectedFrame { on_stream_kind, frame_type }` を生成し（重複する `SETTINGS` フレームは `H3Error.SettingsRepeat` を生成します）、いずれもワイヤ上のアプリケーションエラーコード `H3ErrorCode.H3_FRAME_UNEXPECTED`（`0x0105`）に対応付けられます。

## 接続の確立 {#connection-establishment}

各ピアは、ストリーム型プレフィックス（制御ストリームは varint `0x00`）に続けて直ちに `SETTINGS` フレームを書き込むことで制御ストリームを開きます。

```
[0x00]                                ← 制御ストリーム型 (varint)
[0x04] [len] [settings entries...]    ← SETTINGS フレーム
[further control frames...]
```

その他の単方向ストリーム型（`UniStreamType`、`encode_stream_type` と `decode_stream_type` でエンコード／デコード）:

- **プッシュストリーム** — 型 `0x01`（直後に `push_id` varint、サーバー開始）
- **QPACK エンコーダストリーム** — 型 `0x02`
- **QPACK デコーダストリーム** — 型 `0x03`

各エンドポイントは独自の制御、エンコーダ、デコーダ単方向ストリームを送出します。[QPACK](./qpack) を参照してください。

## サーバープッシュの流れ {#server-push-flow}

クライアントは `MAX_PUSH_ID` を広告してプッシュを許可します。サーバーはプッシュ対象リソースの `push_id` を参照する `PUSH_PROMISE` をリクエストストリーム上で送信した後、レスポンスのヘッダとボディを運ぶプッシュ単方向ストリームを開きます。

`PUSH_PROMISE` のワイヤレイアウト:

```
[0x05]                          ← 型
[length]                        ← varint: push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← QPACK フィールドセクション
```

フロー制御:

- `CANCEL_PUSH(push_id)` — いずれの側からも未完了のプッシュを拒否できます。
- `MAX_PUSH_ID(id)` — クライアントがサーバーのプッシュ許容上限を引き上げます。

[サーバープッシュ](./server-push)を参照してください。

## GOAWAY {#goaway}

制御ストリーム上のグレースフルシャットダウン信号です。ペイロードは単一の varint です。

- **サーバーから:** サーバーが処理する最後のクライアント開始リクエスト `stream_id`。
- **クライアントから:** クライアントが受け入れる最後の `push_id`。

その識別子を超える後続ストリームは `H3ErrorCode.H3_REQUEST_CANCELLED`（`0x010C`）で拒否されます。

## 参照 {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
