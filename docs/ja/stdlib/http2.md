---
sidebar_position: 37
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "純粋 Verum による HTTP/2 ワイヤプロトコル（フレーム層、SETTINGS、ストリーム FSM）および HPACK ヘッダ圧縮（静的/動的テーブル、Huffman、リテラル形式）。あらゆる HTTP/2 クライアント、サーバー、またはプロキシの基盤となります。"
status: partial
status_detail: "core-tests/net/http2 の全 8 サブモジュールでインタプリタ適合性テストが通過しています：error、hpack、static_table、および stream は stable、アンブレラ、frame、settings、および huffman の各スイートは partial カバレッジを持ち、ネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/http2"
canonicalSha256: "d1b7a0953f3b7fb7"
slug: "/ja/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

HTTP/2（RFC 7540 / RFC 9113）およびその対となるヘッダ圧縮形式 HPACK（RFC 7541）の純粋 Verum 実装であり、`core/rings.toml` では **Ring 5 — domain** に配置されています。`core.net.http2` はワイヤレベルのプリミティブ（フレームのエンコード/デコード、HPACK エンコーダ/デコーダ、SETTINGS 検証、およびストリーム単位の有限状態機械）を提供し、これらから HTTP/2 クライアント、サーバー、または透過プロキシが組み立てられます。

## HTTP/2 コンポーネントの選択 {#choosing-an-http2-component}

| 用途 | 使用するもの | モジュール |
| --- | --- | --- |
| 9 バイトヘッダおよび型付きフレーム（`DATA`、`HEADERS`、`SETTINGS`、`PING`、`GOAWAY`、`WINDOW_UPDATE`、`RST_STREAM`、`CONTINUATION`）のパースまたはシリアライズ | `FrameHeader`, `Http2Frame`, `FrameType`, `FrameFlags` | `core.net.http2.frame` |
| 接続上限のネゴシエーションおよび RFC §6.5.2 境界の検証 | `Settings`, `SettingId`, `apply` | `core.net.http2.settings` |
| 静的／動的テーブルを用いたヘッダブロックの圧縮および展開 | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable` | `core.net.http2.hpack` |
| RFC §5.1 ストリームライフサイクル遷移の追跡およびストリーム ID の割り当て | `StreamFsm`, `StreamState`, `StreamEvent` | `core.net.http2.stream` |
| 共有 Huffman コーデックまたは 61 エントリの静的ヘッダテーブル（QPACK でも再利用） | `huffman`, `static_table` | `core.net.http2.huffman` / `core.net.http2.static_table` |
| より高レベルのネットワーク処理、QUIC/HTTP/3 トランスポート、またはサービスメッシュ制御プレーン | [`core.net`](./net)、[`core.net.quic` / HTTP/3](./quic-http3)、または [`core.mesh`](./mesh) | 関連するネットワーク／メッシュモジュール |

## 仕様への準拠 {#spec-alignment}

| 仕様 | タイトル | カバー範囲 |
| --- | --- | --- |
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | フレーム層、SETTINGS、ストリーム FSM、GOAWAY、エラーコード |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | 静的テーブル（§A）、動的テーブル、Huffman（§B）、整数コーデック（§5.1）、リテラル形式（§6.1–§6.3） |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2（7540 を廃止） | 明確化事項を継承。非推奨のストリーム優先度ツリーは未実装 |

## モジュール構成 {#module-layout}

| サブモジュール | 目的 |
| --- | --- |
| `core.net.http2` (`mod`) | `PREFACE`（24 バイトのマジック値）およびコアのフレーミング、SETTINGS、HPACK エンコーダ/デコーダ、ストリーム FSM、およびエラー型の再エクスポート（`StreamEvent`、`PriorityData`、設定定数、`Http2DynamicTable`、`huffman`、および `static_table` にはサブモジュールを直接マウントしてください） |
| `core.net.http2.error` | スコープタグ付きバリアント `Http2Error`、全 14 種の RFC §7 定数を持つ `ErrorCode`、`connection_error`、`stream_error` |
| `core.net.http2.frame` | `FrameHeader`、`Http2Frame` 型付き直和型（ADT）、`FrameType`、`FrameFlags`、`PriorityData`、`encode` / `decode_payload` |
| `core.net.http2.settings` | `Settings`、`SettingId`、RFC §6.5.2 デフォルト値、境界チェック付き `apply` |
| `core.net.http2.huffman` | HPACK と QPACK で共有される RFC 7541 付録 B の Huffman エンコーディングと有界デコーディング |
| `core.net.http2.static_table` | 61 エントリの HPACK 静的テーブル（RFC 7541 §A） |
| `core.net.http2.hpack` | `HpackEncoder`、`HpackDecoder`、`HeaderField`、`Http2DynamicTable`、`HpackError` |
| `core.net.http2.stream` | `StreamFsm`、`StreamState`、`StreamEvent`、`StreamTransitionError`、ストリーム ID アロケータ |

## クイックスタート {#quick-start}

HTTP/2 HPACK ヘッダブロックをエンコードおよびデコードし、クライアントストリームの状態機械を `Idle` から `Closed` へ遷移させます。

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder};
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

fn main() {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new(":method", "GET"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);

    let mut dec = HpackDecoder.new();
    let decoded = dec.decode(block.as_slice()).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].name(), ":method");
    assert_eq(*decoded[0].value(), "GET");

    let mut fsm = StreamFsm.new(1);
    fsm.step(&StreamEvent.SendHeaders { end_stream: true }).unwrap();
    fsm.step(&StreamEvent.RecvHeaders { end_stream: true }).unwrap();
    assert_eq(fsm.state(), StreamState.Closed);
}
```

## コネクションプリフェイス {#connection-preface}

すべての HTTP/2 接続は、ALPN ネゴシエートされた TLS（`h2`）の完了直後に、クライアントがまさに次の 24 バイト（RFC 9113 §3.4）を送信することで開始されます。

```verum
mount core.net.http2.{PREFACE, Http2Error};
mount core.net.tcp.TcpStream;

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
// TcpStream では write_all_bytes(&PREFACE).await を使用します（TlsStream は async write_all を公開しています）。
// ヘルパー read_exact_24 はトランスポートから 24 バイトを読み取り、I/O エラーを Http2Error.IoFailure にマップします。
async fn exchange_preface(stream: &mut TcpStream) -> Result<(), Http2Error> {
    stream.write_all_bytes(&PREFACE[..]).await
        .map_err(|e| Http2Error.IoFailure(f"{e}"))?;
    let got: [Byte; 24] = read_exact_24(stream).await?;
    if got != PREFACE {
        return Result.Err(Http2Error.BadClientPreface);
    }
    Result.Ok(())
}
```

プリフェイスの後、各ピアは `SETTINGS` フレームを送信します。`SETTINGS` フレームは必須であり、他のどのフレーム型よりも前に現れます。

## フレームパイプライン {#frame-pipeline}

```mermaid
flowchart LR
    R[9バイトのヘッダを読み込む] --> D[FrameHeader.decode]
    D --> B{"length <= MAX_FRAME_SIZE?"}
    B -->|no| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|yes| P[ペイロードを読み込む]
    P --> F[Http2Frame.decode_payload]
    F --> M[バリアントごとにディスパッチ]
```

最小限のフレームループは次のとおりです（`read_exact_9`、`read_exact_owned`、および `send_settings_ack` は I/O エラーを `Http2Error.IoFailure` にマップするトランスポートヘルパーです）：

```verum
mount core.net.tcp.{TcpStream};
mount core.net.http2.{
    FrameHeader, Http2Frame, Settings, Http2Error, ErrorCode, connection_error,
};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let hdr_buf: [Byte; 9] = read_exact_9(&mut stream).await?;
        let header = FrameHeader.decode(&hdr_buf[..])?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Result.Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR,
                &"over-limit",
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Http2Frame.decode_payload(&header, payload.as_slice())?;

        match frame {
            Http2Frame.SettingsFrame { ack, params } => {
                if !ack {
                    let mut i: Int = 0;
                    while i < params.len() {
                        let (id, value) = params[i];
                        settings.apply(id, value)?;
                        i = i + 1;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            },
            Http2Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // HPACK デコード + StreamFsm ステップ + アプリケーションディスパッチ。
            },
            Http2Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // フロー制御の計上 + ボディの組み立て。
            },
            Http2Frame.GoAwayFrame { .. } => {
                return Result.Ok(());
            },
            _ => {
                // PING, WINDOW_UPDATE, RST_STREAM, PRIORITY, CONTINUATION, UnknownFrame
            },
        }
    }
}
```

## フレーム種別（`Http2Frame`、RFC 9113 §6） {#frame-types-http2frame-rfc-9113-6}

| `Http2Frame` バリアント | `FrameType` ワイヤバイト | 目的 | 有効なストリーム ID |
| --- | --- | --- | --- |
| `DataFrame` | `0x0` | アプリケーションペイロード（フロー制御対象） | stream ≠ 0 |
| `HeadersFrame` | `0x1` | リクエスト / レスポンスのヘッダブロック断片 | stream ≠ 0 |
| `PriorityFrame` | `0x2` | 助言的優先度（RFC 9113 で非推奨） | stream ≠ 0 |
| `RstStreamFrame` | `0x3` | 単一ストリームの終了 | stream ≠ 0 |
| `SettingsFrame` | `0x4` | 接続パラメータまたは ACK | stream = 0 |
| `PushPromiseFrame` | `0x5` | サーバープッシュ予約 | stream ≠ 0 |
| `PingFrame` | `0x6` | キープアライブ / RTT プローブ（8 バイトの不透明データ） | stream = 0 |
| `GoAwayFrame` | `0x7` | 接続のグレースフルシャットダウン | stream = 0 |
| `WindowUpdateFrame` | `0x8` | フロー制御クレジットの増分 | 0 またはストリーム ID |
| `ContinuationFrame` | `0x9` | `HEADERS` / `PUSH_PROMISE` 継続断片 | stream ≠ 0 |
| `UnknownFrame` | `> 0x9` | 生のまま保持される未認識の拡張フレーム | 任意の有効な 31 ビット ID |

誤ったストリーム ID に到着したフレームは、`ErrorCode.PROTOCOL_ERROR` を伴う `Http2Error.ConnectionError` として表面化します — RFC 9113 §5.1 により、`stream 0` は接続スコープのフレーム用に予約されており、リクエストやレスポンスのデータを運ぶことはできません。`Http2Frame.encode(&self, out: &mut List<Byte>) -> Result<(), Http2Error>` は、`out` にバイトを追記する前にストリーム ID、ペイロード境界、および優先度依存関係を検証します。

## `SettingId` と `Settings` {#settingid-and-settings}

```verum
public type SettingId is {
    value: UInt16,
};

implement SettingId {
    public const HEADER_TABLE_SIZE: UInt16      = 0x1;
    public const ENABLE_PUSH: UInt16            = 0x2;
    public const MAX_CONCURRENT_STREAMS: UInt16 = 0x3;
    public const INITIAL_WINDOW_SIZE: UInt16    = 0x4;
    public const MAX_FRAME_SIZE: UInt16         = 0x5;
    public const MAX_HEADER_LIST_SIZE: UInt16   = 0x6;
}
```

### デフォルト値と境界 {#default-values-and-bounds}

| パラメータ | RFC デフォルト | `Settings.apply` が強制する境界 |
| --- | --- | --- |
| `HEADER_TABLE_SIZE` | `4096` | 符号なし 32 ビット、厳密な上限なし |
| `ENABLE_PUSH` | `1` (`true`) | `0` または `1` — それ以外の値は `PROTOCOL_ERROR` を返す |
| `MAX_CONCURRENT_STREAMS` | `0xFFFFFFFF`（無制限） | `0` は新規ストリームを無効化（合法） |
| `INITIAL_WINDOW_SIZE` | `65535` | `<= 2³¹ − 1` (`0x7FFFFFFF`)；オーバーフローは `FLOW_CONTROL_ERROR` を返す |
| `MAX_FRAME_SIZE` | `16384` | `16384` (`2¹⁴`) から `16777215` (`2²⁴ − 1`)；範囲外は `PROTOCOL_ERROR` を返す |
| `MAX_HEADER_LIST_SIZE` | `0xFFFFFFFF`（無制限） | 助言的 — ピアはより大きなリストを送信し得る |

`Settings.apply(id, value)` はこれらの境界チェックを実行し、違反時には `Http2Error.ConnectionError` を返すため、不正なピアが接続状態を静かに汚染することはできません。未知の `SettingId` 値は RFC 9113 §6.5.2 に従って無視されます。

## HPACK（`core.net.http2.hpack`） {#hpack-core-net-http2-hpack}

HPACK はヘッダフィールドの列をワイヤ表現としてエンコードします。

| 形式 | プレフィックス | RFC 7541 節 | 用途 |
| --- | --- | --- | --- |
| インデックス付きヘッダフィールド | `0b1xxxxxxx` | §6.1 | 静的または動的テーブルエントリを参照 |
| インクリメンタルインデックス付きリテラル | `0b01xxxxxx` | §6.2.1 | 出力して動的テーブルに挿入 |
| インデックスなしリテラル | `0b0000xxxx` | §6.2.2 | 挿入せずに出力 |
| インデックス不可リテラル | `0b0001xxxx` | §6.2.3 | 出力。プロキシはインデックス不可エンコーディングを保持必須（機密情報用） |
| 動的テーブルサイズ更新 | `0b001xxxxx` | §6.3 | デコーダの動的テーブルを縮小または拡張 |

### エンコーダ / デコーダのペア {#encoder-decoder-pair}

接続の方向ごとに `HpackEncoder` と `HpackDecoder` を 1 つずつ保持します。以下の例では、最初のヘッダは動的テーブルに入り、2 番目のヘッダはインデックス不可表現を使用します。

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder, HpackError};

fn encode_and_read() -> Result<List<HeaderField>, HpackError> {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new("x-key", "second"));

    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);
    enc.encode_never_indexed(&HeaderField.new("x-another", "third"), &mut block);

    let mut dec = HpackDecoder.new();
    dec.decode(block.as_slice())
}
```

デコーダはワイヤ順でフィールドを返します。各フィールドの `name()` と `value()` はそのテキストを借用します。無効なインデックスは `HpackError.InvalidIndex` を生成します。

### 動的テーブルのサイズ調整 {#dynamic-table-sizing}

動的テーブルは `core.net.http2.settings.DEFAULT_HEADER_TABLE_SIZE = 4096` バイトで開始します。`decoder.set_max_table_size(size)` を呼び出すと許容上限が更新され、`size` が現在のテーブル上限より小さい場合は即座にテーブルが縮小されます。アクティブなテーブルサイズの拡張は、ピアがヘッダブロック内で §6.3 の動的テーブルサイズ更新命令を発行したときに行われます。エンコーダは `schedule_resize(new_max)` を通じてリサイズを予約し、次のエンコードされたヘッダブロックの前に §6.3 サイズ更新を出力します。

各エントリのコストは `name.len() + value.len() + 32` バイトです。現在の最大サイズより大きいエントリを挿入すると、デコードされたヘッダフィールドを出力しつつ動的テーブルがクリアされます。

### Huffman コーデック（`core.net.http2.huffman`） {#huffman-codec-core-net-http2-huffman}

`core.net.http2.huffman` は、RFC 7541 §5.2 / 付録 B の Huffman 文字列エンコーディングおよび有界デコーディングを公開します（`core.net.h3` の QPACK と共有）：

| 関数 / 型 | シグネチャ / バリアント | セマンティクス |
| --- | --- | --- |
| `encode` | `fn(input: &[Byte], out: &mut List<Byte>)` | EOS パディングされた 1 つの Huffman エンコード済み文字列を `out` に追記 |
| `encoded_length` | `fn(input: &[Byte]) -> Int` | 末尾の EOS プレフィックスパディングを含む正確なエンコード済みバイト長 |
| `decode` | `fn(input: &[Byte], max_output: Int, out: &mut List<Byte>) -> Result<Int, DecodeError>` | 最大 `max_output` バイトのデコード済みオクテットを追記して追記バイト数を返す；エラー時は `out` を変更しない |
| `DecodeError` | `Invalid` \| `OutputTooLarge { limit: Int }` | 非 EOS または `> 7` ビットのパディング、明示的な EOS シンボル、および `max_output` を超える出力を拒否（`Display`、`Debug`、`PartialEq`、`Eq`） |

## 静的テーブル（`core.net.http2.static_table`） {#static-table-core-net-http2-statictable}

`core.net.http2.static_table.entry(index)` は `Maybe<HpackStaticEntry>` を返します。インデックス `1` から `61` は `:authority` から `www-authenticate` までの RFC 7541 付録 A エントリを選択し、それ以外のインデックスは `Maybe.None` を返します。`name()` と `value()` はいずれも静的テキストを借用します。`Http2DynamicTable.lookup` との複合ルックアップでは、インデックス `62` が最新の動的エントリを選択します。

## ストリーム状態機械（`core.net.http2.stream`） {#stream-state-machine-core-net-http2-stream}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: PUSH_PROMISE 送信
    Idle --> ReservedRemote: PUSH_PROMISE 受信
    Idle --> Open: HEADERS 送受信 (END_STREAM なし)
    Idle --> HalfClosedLocal: HEADERS + END_STREAM 送信
    Idle --> HalfClosedRemote: HEADERS + END_STREAM 受信
    ReservedLocal --> HalfClosedRemote: HEADERS 送信
    ReservedRemote --> HalfClosedLocal: HEADERS 受信
    Open --> HalfClosedLocal: END_STREAM 送信
    Open --> HalfClosedRemote: END_STREAM 受信
    HalfClosedLocal --> Closed: END_STREAM または RST_STREAM 受信
    HalfClosedRemote --> Closed: END_STREAM または RST_STREAM 送信
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState, StreamTransitionError};

fn drive_client_stream() -> Result<(), StreamTransitionError> {
    let mut fsm = StreamFsm.new(3);  // クライアントストリームは奇数
    let send_hdrs = StreamEvent.SendHeaders { end_stream: false };
    let send_data = StreamEvent.SendData { end_stream: true };
    let recv_hdrs = StreamEvent.RecvHeaders { end_stream: true };

    fsm.step(&send_hdrs)?;  // Idle -> Open
    fsm.step(&send_data)?;  // Open -> HalfClosedLocal
    fsm.step(&recv_hdrs)?;  // HalfClosedLocal -> Closed
    assert_eq(fsm.state(), StreamState.Closed);
    Result.Ok(())
}
```

無効な遷移は `StreamTransitionError.InvalidTransition { state, event }` として表面化し、接続ドライバは重大度に応じてストリームレベルの `RST_STREAM`（`PROTOCOL_ERROR`）または接続レベルの `GOAWAY` に変換します（RFC 9113 §5.4）。

### ストリーム ID の割り当て {#stream-id-allocation}

| ロール | パリティ | ヘルパー |
| --- | --- | --- |
| クライアント開始 | 奇数 | `next_client_stream_id(current) -> Maybe<UInt32>` |
| サーバープッシュ | 偶数 | `next_server_stream_id(current) -> Maybe<UInt32>` |

どちらも 31 ビット ID 空間（`0x7FFFFFFF`）が枯渇すると `Maybe.None` を返します — ドライバはその後 `GOAWAY` を送信して接続を閉じなければなりません（RFC 9113 §5.1.1）。

## エラーモデル（`core.net.http2.error`） {#error-model-core-net-http2-error}

```verum
public type Http2Error is
    | ConnectionError { public code: ErrorCode, public reason: Text }
    | StreamError { public stream_id: UInt32, public code: ErrorCode, public reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { public size: Int, public limit: Int }
    | IoFailure(Text)
    | ExcessiveRstStream;
```

### `ErrorCode` 定数（RFC 9113 §7） {#errorcode-constants-rfc-9113-7}

| Hex | 定数 | 意味 |
| --- | --- | --- |
| `0x00` | `NO_ERROR` | 正常なシャットダウン |
| `0x01` | `PROTOCOL_ERROR` | 一般的なプロトコル違反 |
| `0x02` | `INTERNAL_ERROR` | ピア内部エラー |
| `0x03` | `FLOW_CONTROL_ERROR` | ウィンドウ管理の不整合 |
| `0x04` | `SETTINGS_TIMEOUT` | `SETTINGS` ACK のタイムアウト |
| `0x05` | `STREAM_CLOSED` | クローズ済みストリームでフレームを受信 |
| `0x06` | `FRAME_SIZE_ERROR` | フレームが `MAX_FRAME_SIZE` を超過 |
| `0x07` | `REFUSED_STREAM` | サーバーがストリーム処理を拒否 — 安全にリトライ可能 |
| `0x08` | `CANCEL` | リクエストが不要になった |
| `0x09` | `COMPRESSION_ERROR` | HPACK 状態が破損 — 接続致命的 |
| `0x0A` | `CONNECT_ERROR` | `CONNECT` トンネルの失敗 |
| `0x0B` | `ENHANCE_YOUR_CALM` | アドミッション制御 — バックオフ（`ExcessiveRstStream` とも対になる） |
| `0x0C` | `INADEQUATE_SECURITY` | TLS パラメータが弱すぎる |
| `0x0D` | `HTTP_1_1_REQUIRED` | ピアがこのリクエストで HTTP/2 を話せない |

`connection_error(code, reason)` と `stream_error(stream_id, code, reason)` は、生の `UInt32` コードを `ErrorCode.new` でラップし `reason` をクローンすることで `ConnectionError` と `StreamError` 値を構築します。

## フロー制御 {#flow-control}

`DEFAULT_INITIAL_WINDOW_SIZE`（`65535`）は、各ピアが `WINDOW_UPDATE` を受信するまでに送信できる `DATA` 量を制限します。各 `DATA` フレームはストリームレベルと接続レベルの両方のウィンドウを減算し、負のウィンドウは `FLOW_CONTROL_ERROR` となります。ワイヤ層はフレームプリミティブを追跡・検証し、BDP 駆動のウィンドウ自動調整およびストリームごとのスケジューリングは接続ドライバ層（`core.net.weft.http2` など）に属します。

## 既知の制限事項 {#known-limitations}

- RFC 7540 §5.3 の優先度依存ツリーは実装されていません（拡張可能な優先度方式を優先し RFC 9113 で非推奨化）。
- 自動 BDP ウィンドウ自動調整および完全な接続多重化はこのワイヤ層モジュールの上位に位置します。
- ALPN ネゴシエーション（`h2`）は `core.net.tls` によって処理され、HTTP/2 ドライバへ渡されます。

## ステータス {#status}

| サブモジュール | ステータス | 適合性スイート |
| --- | --- | --- |
| `core.net.http2` (アンブレラ) | **partial** | [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| `core.net.http2.error` | **stable** | [core-tests/net/http2/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/error) |
| `core.net.http2.hpack` | **stable** | [core-tests/net/http2/hpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/hpack) |
| `core.net.http2.static_table` | **stable** | [core-tests/net/http2/static_table](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/static_table) |
| `core.net.http2.stream` | **stable** | [core-tests/net/http2/stream](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/stream) |
| `core.net.http2.frame` | **partial** | [core-tests/net/http2/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/frame) |
| `core.net.http2.settings` | **partial** | [core-tests/net/http2/settings](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/settings) |
| `core.net.http2.huffman` | **partial** | [core-tests/net/http2/huffman](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/huffman) |

## 関連項目 {#see-also}

- [`core.net.http3` / `core.net.h3`](/ja/docs/stdlib/net/http3/) — Huffman テーブルと静的テーブルモデルを共有する HTTP/3 + QPACK。
- [`core.net.tls13`](/ja/docs/stdlib/net/tls/) — `h2` ALPN 識別子をネゴシエートする TLS 1.3 ハンドシェイク。
- [`core.net.weft`](/ja/docs/stdlib/net/weft/overview) — HTTP/2 接続を統合する HTTP サーバーフレームワーク。
- [`core.compress`](/ja/docs/stdlib/compress) — ペイロード圧縮は HPACK 内部ではなく HTTP/2 フレーミングの上位に位置します。
