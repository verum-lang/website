---
sidebar_position: 2
title: "HTTP/3 フレーム (RFC 9114 §7)"
description: "リクエスト、レスポンス、および制御ストリーム上の全 HTTP/3 フレーム型のバイト単位で正確なワイヤレイアウトです。"
locale: "ja"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "221f2015c3d103a5"
slug: "/ja/docs/stdlib/net/http3/frames"
---

# HTTP/3 フレーム — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

すべての HTTP/3 フレームは共通の形式を持ちます。

```
HTTP/3 Frame Format {
    Type (i),              ← QUIC varint
    Length (i),            ← QUIC varint: ペイロードのバイト数
    Frame Payload (..),
}
```

フレームは次のストリーム上で運ばれます。

- **制御ストリーム（Control stream）** — サーバー開始の単方向ストリーム 0x03；SETTINGS、CANCEL_PUSH、GOAWAY、MAX_PUSH_ID。
- **リクエスト／レスポンスストリーム** — 双方向ストリーム 0x00–0xFFFFFFFC；DATA、HEADERS、PUSH_PROMISE。
- **プッシュストリーム（Push stream）** — サーバー開始の単方向ストリーム 0x01；HEADERS、DATA。

Type と Length はいずれも QUIC varint（§16）です。リクエストストリームまたは制御ストリーム上の未知のフレーム型は無視しなければなりません（MUST、§7.2.8）。RFC 8701 の GREASE フレーム型 `0x1F × N + 0x21` はその規律をテストするためのものです。

## フレームカタログ {#frame-catalogue}

| Type | 名前 | 制御 | リクエスト | セマンティクス |
|-----:|------|:----:|:----------:|----------------|
| 0x00 | `DATA` | — | ✓ | ボディのバイトストリーム |
| 0x01 | `HEADERS` | — | ✓ | QPACK エンコード済みフィールドセクション |
| 0x03 | `CANCEL_PUSH` | ✓ | — | サーバープッシュの拒否（push_id varint） |
| 0x04 | `SETTINGS` | ✓ | — | パラメータリスト（id, value）の varint ペア |
| 0x05 | `PUSH_PROMISE` | — | ✓ | サーバープッシュ通知（push_id + headers） |
| 0x07 | `GOAWAY` | ✓ | — | グレースフルシャットダウン（stream_id または push_id） |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | プッシュ上限の引き上げ（max_push_id） |
| 任意 | `ReservedFrame` | 両方 | 両方 | パススルー、無視 (.8) |

## SETTINGS フレームボディ（§7.2.4） {#settings-frame-body-7-2-4}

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

登録済み識別子：

| ID | 名前 | デフォルト | RFC |
|---:|------|-----------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | 未指定 | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (off) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (off) | RFC 9297 |

`H3Settings.defaults()` は識別子 0x06 を省略します。非圧縮フィールドセクションサイズの有限な最大値を広告するには、`with_field_section_limit(n)` を呼び出してください。0 は明示的にエンコードされます。2⁶² − 1 を超える値は QUIC 可変長整数に収まらないため `H3Error.SettingOutOfRange` を返します。`field_section_limit()` は、ピアがこの設定を省略した場合は `Maybe.None`、値を指定した場合は `Maybe.Some(n)` を返します。[RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2)

`qpack_max_table_capacity=4`、`max_field_section_size=8` を指定したバイト単位で正確な SETTINGS：

```
[0x04]        ← SETTINGS type
[0x04]        ← length = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

[`frame_encode_kat`](#references) および [`settings_codepoints`](#references) を参照してください。

## フレームの合法性（§7.2） {#frame-legality-7-2}

| フレーム | 制御ストリーム | リクエストストリーム | プッシュストリーム |
|----------|:---:|:---:|:---:|
| DATA | ✗ | ✓ | ✓ |
| HEADERS | ✗ | ✓ | ✓ |
| CANCEL_PUSH | ✓ | ✗ | ✗ |
| SETTINGS | 先頭のみ | ✗ | ✗ |
| PUSH_PROMISE | ✗ | ✓（クライアント → サーバー） | ✗ |
| GOAWAY | ✓ | ✗ | ✗ |
| MAX_PUSH_ID | ✓ | ✗ | ✗ |
| ReservedFrame | ✓ | ✓ | ✓ |

この直和型（ADT）は 2 つの述語メソッドでこの判定を持ちます。

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

誤ったストリーム上の不正なフレームは `H3Error.FRAME_UNEXPECTED` を引き起こします。

## 接続の確立 {#connection-establishment}

制御ストリームの最初のバイトはストリーム種別プレフィックス（制御用の varint `0x00`）でなければならず、直後に SETTINGS フレームが続きます。

```
[0x00]                                ← 制御ストリーム種別 (varint)
[0x04] [len] [settings entries...]    ← SETTINGS フレーム
[後続の制御フレーム...]
```

その他のサーバー開始単方向ストリーム：

- **QPACK エンコーダストリーム** — 種別 `0x02`
- **QPACK デコーダストリーム** — 種別 `0x03`

クライアント側も同じ役割で対称となるエンコーダ／デコーダストリームを送信します。[QPACK](./qpack) を参照してください。

## サーバープッシュの流れ {#server-push-flow}

クライアントは `MAX_PUSH_ID` を広告してプッシュを許可します。サーバーはリクエストストリーム上でプッシュ対象リソースの `push_id` を参照する PUSH_PROMISE を送信し、続いてレスポンスのヘッダーとボディを運ぶプッシュ単方向ストリームを開きます。

PUSH_PROMISE のワイヤ形式：

```
[0x05]                          ← type
[length]                        ← varint: push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← QPACK フィールドセクション
```

フロー制御：

- `CANCEL_PUSH(push_id)` — どちらの側も未完了のプッシュを拒否します。
- `MAX_PUSH_ID(id)` — クライアントがサーバーのプッシュ許容数を引き上げます。

[サーバープッシュ](./server-push) を参照してください。

## GOAWAY {#goaway}

制御ストリーム上のグレースフルシャットダウン信号です。ペイロードは単一の varint です。

- **サーバーからの場合：** サーバーが処理する最後の `stream_id`。
- **クライアントからの場合：** クライアントが受け入れる最後の `push_id`。

その ID を超える後続のストリームは `H3_REQUEST_CANCELLED` でリセットされなければなりません。

## 参考文献 {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
