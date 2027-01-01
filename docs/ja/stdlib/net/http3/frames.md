---
sidebar_position: 2
title: "HTTP/3 フレーム (RFC 9114 §7)"
description: "すべての HTTP/3 フレーム型のワイヤレイアウト、ストリームの正当性規則、SETTINGS 識別子、単方向ストリームプレフィックス、および GOAWAY セマンティクス。"
status: partial
status_detail: "HTTP/3 フレームコーデックおよびストリーム型ヘルパーは core.net.h3.{frame, settings} に実装されており、core-tests/net/h3/frame、core-tests/net/h3/settings、および core-tests/net/h3 で部分的なインタプリタ適合性カバレッジを備えています。ネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "9cb78422f01a5002"
slug: "/ja/docs/stdlib/net/http3/frames"
---

# HTTP/3 フレーム — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

すべての HTTP/3 フレームは RFC 9114 §7.1 のワイヤフォーマットを共有しています。

```text
HTTP/3 Frame Format {
    Type (i),              // QUIC 可変長整数
    Length (i),            // QUIC 可変長整数: ペイロードのバイト長
    Frame Payload (..),
}
```

フレームは 3 種類の QUIC ストリームカテゴリ上を流れます。

- **制御ストリーム (Control stream)** — ピアごとに 1 回だけ開かれる、ストリーム型プレフィックス `0x00` の単方向ストリーム。`SETTINGS`、`CANCEL_PUSH`、`GOAWAY`、および `MAX_PUSH_ID` を運びます。
- **リクエスト／レスポンスストリーム** — クライアント開始の双方向ストリーム（ID は `4 * N`）。`DATA`、`HEADERS`、および（サーバーからクライアントへ）`PUSH_PROMISE` を運びます。
- **プッシュストリーム (Push stream)** — サーバー開始の単方向ストリームで、ストリーム型プレフィックス `0x01` に続けて `push_id` が付きます。`HEADERS` と `DATA` を運びます。

リクエストストリームや制御ストリーム上の未知のフレーム型は `H3Frame.ReservedFrame` として保持され、RFC 9114 §7.2.8 に従って無視されます（GREASE 型 `0x1F * N + 0x21` を含む）。

## クイックスタート {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{
    H3Frame, UniStreamType,
    encode_frame, decode_frame, encode_stream_type, decode_stream_type,
    SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE,
};

fn main() {
    // 制御ストリームの先頭に 0x00 を付け、続けて SETTINGS フレームをエンコードします。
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

    // 単方向ストリームプレフィックスをデコードし、続けて SETTINGS フレームをデコードします。
    let (stream_kind, prefix_len) = decode_stream_type(wire.as_slice()).unwrap();
    assert(stream_kind is UniStreamType.ControlStream);

    let (decoded, end_pos) = decode_frame(wire.as_slice(), prefix_len).unwrap();
    assert_eq(end_pos, wire.len());
    assert(decoded.is_control_stream_legal());
    print(f"h3 control stream + settings ok: {wire.len()}B\n");
}
```

## フレームカタログ {#frame-catalogue}

| 型 | 名前 | 制御 | リクエスト | セマンティクス |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `DATA` | — | はい | ボディのバイトストリーム |
| `0x01` | `HEADERS` | — | はい | QPACK エンコード済みフィールドセクション |
| `0x03` | `CANCEL_PUSH` | はい | — | サーバープッシュを拒否（`push_id` varint） |
| `0x04` | `SETTINGS` | はい | — | `(id, value)` varint ペアのパラメータリスト |
| `0x05` | `PUSH_PROMISE` | — | はい | サーバープッシュ予告（`push_id` + ヘッダ） |
| `0x07` | `GOAWAY` | はい | — | グレースフルシャットダウン（`stream_id` または `push_id`） |
| `0x0D` | `MAX_PUSH_ID` | はい | — | サーバープッシュ ID の上限を引き上げ |
| その他 | `ReservedFrame` | はい | はい | 無視される拡張フレームまたは GREASE フレーム（RFC 9114 §7.2.8） |

`core.net.h3.frame` は `H3Frame`（`DataFrame`、`HeadersFrame`、`CancelPushFrame`、`SettingsFrame`、`PushPromiseFrame`、`GoawayFrame`、`MaxPushIdFrame`、`ReservedFrame`）に対する `encode_frame(&H3Frame, &mut List<Byte>)` および `decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` を提供します。デコードエラーは `H3FrameError`（`Truncated`、`VarintFailure`、または `InvalidValue(Text)`）を報告します。

## `SETTINGS` フレーム (`0x04`, §7.2.4) {#settings-frame-0x04-7-2-4}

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

`core.net.h3.frame` の登録済み識別子（最初の 3 つは `core.net.h3` から再エクスポートされます）:

| ID | 定数 | 既定値 | RFC |
| ---: | --- | ---: | --- |
| `0x01` | `SETTING_QPACK_MAX_TABLE_CAPACITY` | `0` | RFC 9204 §5 |
| `0x06` | `SETTING_MAX_FIELD_SECTION_SIZE` | 未指定 | RFC 9114 §7.2.4.1 |
| `0x07` | `SETTING_QPACK_BLOCKED_STREAMS` | `0` | RFC 9204 §5 |
| `0x08` | `SETTING_ENABLE_CONNECT_PROTOCOL` | `0`（オフ） | RFC 9220 |
| `0x33` | `SETTING_H3_DATAGRAM` | `0`（オフ） | RFC 9297 |

`H3Settings.defaults()` は `0x06` を省略します。有限の非圧縮ヘッダサイズ上限（`0` を含む）を通知するには `with_field_section_limit(n)` を呼び出してください。`2⁶² − 1` を超える値は `H3Error.SettingOutOfRange` を返します。`field_section_limit()` は省略時に `Maybe.None` を、指定時に `Maybe.Some(n)` を返します。未知の識別子は `H3Settings` 内部に保持され（`extras` フィールドは非公開です）、`H3Settings.to_entries(&self)` を通じて検査できます。

`qpack_max_table_capacity = 4` および `max_field_section_size = 8` を指定した `SETTINGS` フレームの例:

```text
[0x04]        // SETTINGS 型
[0x04]        // 長さ = 4 バイト
[0x01 0x04]   // qpack_max_table_capacity = 4
[0x06 0x08]   // max_field_section_size = 8
```

## ストリームの正当性 (§7.2) {#stream-legality-7-2}

| フレーム | 制御ストリーム | リクエストストリーム | プッシュストリーム |
| --- | :---: | :---: | :---: |
| `DATA` | 不可 | 可 | 可 |
| `HEADERS` | 不可 | 可 | 可 |
| `CANCEL_PUSH` | 可 | 不可 | 不可 |
| `SETTINGS` | 先頭フレームのみ | 不可 | 不可 |
| `PUSH_PROMISE` | 不可 | 可（サーバー → クライアント） | 不可 |
| `GOAWAY` | 可 | 不可 | 不可 |
| `MAX_PUSH_ID` | 可 | 不可 | 不可 |
| `ReservedFrame` | 可 | 可 | 可 |

`H3Frame` は `is_control_stream_legal(&self) -> Bool` および `is_request_stream_legal(&self) -> Bool` を公開します。誤った場所に配置されたフレームは `H3Error.UnexpectedFrame { on_stream_kind, frame_type }` を生成し、重複した `SETTINGS` フレームは `H3Error.SettingsRepeat` を生成します。どちらもワイヤコード `H3ErrorCode.H3_FRAME_UNEXPECTED`（`0x0105`）にマッピングされます。

## 単方向ストリームプレフィックス (§6.2) {#unidirectional-stream-prefixes-6-2}

各ピアは varint プレフィックス `0x00` に続けて即座に `SETTINGS` を送ることで制御ストリームを開始します。

```text
[0x00]                                // ControlStream
[0x04] [len] [settings entries...]    // SETTINGS フレーム
[後続の制御フレーム...]
```

`UniStreamType`（`core.net.h3.frame` 内の `encode_stream_type` / `decode_stream_type`）は以下をカバーします。

- `0x00` — 制御ストリーム（`STREAM_TYPE_CONTROL`）
- `0x01` — プッシュストリーム（`STREAM_TYPE_PUSH`、直後に `push_id` varint が続く）
- `0x02` — QPACK エンコーダストリーム
- `0x03` — QPACK デコーダストリーム

## `GOAWAY` (`0x07`) {#goaway-0x07}

1 つの varint を運ぶ制御ストリーム上のグレースフルシャットダウンシグナルです。

- **サーバー → クライアント**: サーバーが処理する最後のクライアント開始リクエスト `stream_id`。
- **クライアント → サーバー**: クライアントが受理する最後の `push_id`。

そのしきい値を超えるストリームは `H3ErrorCode.H3_REQUEST_CANCELLED`（`0x010C`）で拒否されます。

## 関連項目 {#see-also}

- [`core.net.h3` の概要](/ja/docs/stdlib/net/http3/) — モジュールマップと適合性ステータス。
- [QPACK](/ja/docs/stdlib/net/http3/qpack) — `HEADERS` および `PUSH_PROMISE` 内部のフィールドセクションエンコーディング。
- [サーバープッシュ](/ja/docs/stdlib/net/http3/server-push) — `PUSH_PROMISE`、`MAX_PUSH_ID`、および `CANCEL_PUSH`。
