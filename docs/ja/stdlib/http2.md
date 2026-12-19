---
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "純粋 Verum による HTTP/2 ワイヤプロトコル（フレーム層、SETTINGS、ストリーム FSM）および HPACK ヘッダ圧縮（静的/動的テーブル、Huffman、リテラル形式）。あらゆる HTTP/2 クライアント、サーバー、またはプロキシの基盤となります。"
status: undocumented
locale: "ja"
canonicalId: "stdlib/http2"
canonicalSha256: "b1d3c713bcadc0cb"
slug: "/ja/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

HTTP/2（RFC 7540）およびその対となるヘッダ圧縮形式 HPACK（RFC 7541）の純粋 Verum 実装です。`core.net.http2` は、クライアント、サーバー、または透過プロキシを組み立てるためのワイヤレベルのプリミティブ（フレームのエンコード/デコード、HPACK エンコーダ/デコーダ、ストリーム状態機械）を提供します。

## 仕様への準拠 {#spec-alignment}

| 仕様 | タイトル | カバー範囲 |
|------|-------|----------|
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | フレーム層、SETTINGS、ストリーム FSM、GOAWAY、エラーコード |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | 静的テーブル（§A）、動的テーブル、Huffman（§B）、整数コーデック（§5.1）、リテラル形式（§6.1–§6.3） |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2（7540 を廃止） | すべての明確化事項を継承。ストリーム優先度ツリーは非推奨であり未実装 |

## モジュール構成 {#module-layout}

| サブモジュール | 目的 |
|-----------|---------|
| `core.net.http2` (mod) | `PREFACE`（24 バイトのマジック値）、以下の公開インターフェースのフラットな再エクスポート |
| `core.net.http2.error` | スコープタグ付きバリアント `Http2Error`、全 14 種の RFC §7 定数を持つ `ErrorCode` |
| `core.net.http2.frame` | `FrameHeader`、`Frame` 型付き直和型（ADT）、`FrameType`、`FrameFlags`、エンコード / `decode_payload` |
| `core.net.http2.settings` | `Settings`、`SettingId`、RFC §6.5.2 デフォルト値、境界チェック付き `apply` |
| `core.net.http2.huffman` | RFC 7541 Appendix B の Huffman エンコードおよび HPACK と QPACK で共有されるテーブルを用いた境界付きデコード |
| `core.net.http2.static_table` | 61 エントリの HPACK 静的テーブル（RFC 7541 §A） |
| `core.net.http2.hpack` | `HpackEncoder`、`HpackDecoder`、`HeaderField`、`Http2DynamicTable`、`HpackError` |
| `core.net.http2.stream` | `StreamFsm`、`StreamState`、`StreamEvent`、`StreamTransitionError` |

## 接続プリフェイス {#connection-preface}

すべての HTTP/2 接続は、ALPN ネゴシエーション付き TLS の完了直後に、クライアントが次の正確な 24 バイト（RFC 7540 §3.5）を送信することで開始されます。

```verum
mount core.net.http2.{PREFACE};

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
stream.write_all(&PREFACE).await?;

let mut got: [Byte; 24] = [0; 24];
read_exact(&mut stream, &mut got).await?;
if got != PREFACE {
    return Err(Http2Error.BadClientPreface);
}
```

プリフェイスの後、各ピアは `SETTINGS` フレームを送信します。`SETTINGS` は必須であり、他のどのフレームタイプよりも前に現れます。

## フレームパイプライン {#frame-pipeline}

```mermaid
flowchart LR
    R["9 バイトのヘッダを読み取る"] --> D["FrameHeader.decode"]
    D --> B{"length ≤ MAX_FRAME_SIZE?"}
    B -->|no| G["GOAWAY + FRAME_SIZE_ERROR"]
    B -->|yes| P["ペイロードを読み取る"]
    P --> F["Frame.decode_payload"]
    F --> M["バリアントごとにディスパッチ"]
```

最小限のループは次のようになります。

```verum
mount core.net.http2.{FrameHeader, Http2Frame, Settings, SettingId,
                      Http2Error, ErrorCode, connection_error};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let mut hdr_buf: [Byte; 9] = [0; 9];
        read_exact(&mut stream, &mut hdr_buf).await?;
        let header = FrameHeader.decode(&hdr_buf)?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR, &"over-limit".into(),
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Frame.decode_payload(&header, &payload)?;

        match frame {
            Frame.SettingsFrame { ack, params } => {
                if !ack {
                    for (id, value) in params.iter() {
                        settings.apply(*id, *value)?;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            }
            Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // HPACK デコード + ストリーム FSM ステップ + アプリケーションディスパッチ。
            }
            Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // フロー制御アカウンティング + ボディ組み立て。
            }
            Frame.GoAwayFrame { .. } => { return Ok(()); }
            _ => { /* PING、WINDOW_UPDATE、RST_STREAM は接続ドライバが処理 */ }
        }
    }
}
```

## フレームタイプ（RFC 7540 §6） {#frame-types-rfc-7540-6}

| タイプ | 16 進数 | 目的 | 有効なストリーム ID |
|------|-----|---------|-----------------|
| `DataFrame` | 0x0 | アプリケーションデータ。フロー制御対象 | stream ≠ 0 |
| `HeadersFrame` | 0x1 | リクエスト / レスポンスヘッダブロック | stream ≠ 0 |
| `PriorityFrame` | 0x2 | 助言的な優先度（9113 で非推奨） | stream ≠ 0 |
| `RstStreamFrame` | 0x3 | 単一ストリームの終了 | stream ≠ 0 |
| `SettingsFrame` | 0x4 | 接続パラメータ / ACK | stream = 0 |
| `PushPromiseFrame` | 0x5 | サーバープッシュ予約 | stream ≠ 0 |
| `PingFrame` | 0x6 | キープアライブ / RTT プローブ | stream = 0 |
| `GoAwayFrame` | 0x7 | グレースフルな接続シャットダウン | stream = 0 |
| `WindowUpdateFrame` | 0x8 | フロー制御クレジット | 0 またはストリーム ID |
| `ContinuationFrame` | 0x9 | HEADERS / PUSH_PROMISE の後続部 | stream ≠ 0 |

誤ったストリーム ID のフレームは、`ErrorCode.PROTOCOL_ERROR` を伴う `Http2Error.ConnectionError` として表面化します — `stream 0` は接続スコープのフレーム用に予約されており、リクエストやレスポンスのデータを運ぶことはできません。

## `SettingId` と `Settings` {#settingid-and-settings}

```verum
public type SettingId is { value: UInt16 };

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

| パラメータ | RFC デフォルト | 境界 |
|-----------|-------------|--------|
| HEADER_TABLE_SIZE | 4096 | 符号なし 32 ビット、厳密な上限なし |
| ENABLE_PUSH | 1 (true) | 0 または 1 — それ以外の値は `PROTOCOL_ERROR` |
| MAX_CONCURRENT_STREAMS | 無制限 | 0 は新規ストリームを無効化（仕様上正当） |
| INITIAL_WINDOW_SIZE | 65535 | ≤ 2³¹ − 1。オーバーフローは `FLOW_CONTROL_ERROR` |
| MAX_FRAME_SIZE | 16384 | 2¹⁴ … 2²⁴ − 1。範囲外は `PROTOCOL_ERROR` |
| MAX_HEADER_LIST_SIZE | 無制限 | 助言的 — ピアはこれを超過する場合がある |

`Settings.apply(id, value)` はこれらの境界チェックを実行し、違反時には `Http2Error.ConnectionError` を返すため、不正な動作をするピアが接続状態を暗黙のうちに破壊することはできません。未知の `SettingId` は無視されます（§6.5.2、MUST）。

## HPACK {#hpack}

HPACK は一連のヘッダフィールドを**表現形式（representation）**としてエンコードします。

| 形式 | プレフィックス | § | 用途 |
|------|--------|------|-----|
| インデックス付きヘッダフィールド | `0b1xxxxxxx` | 6.1 | 静的/動的テーブルエントリを参照 |
| インクリメンタルインデックス付きリテラル | `0b01xxxxxx` | 6.2.1 | 出力 + 動的テーブルへ挿入 |
| インデックスなしリテラル | `0b0000xxxx` | 6.2.2 | 挿入せずに出力 |
| ネバーインデックスリテラル | `0b0001xxxx` | 6.2.3 | 出力。プロキシは never-indexed のまま転送必須 |
| 動的テーブルサイズ更新 | `0b001xxxxx` | 6.3 | デコーダの動的テーブルを縮小 / 拡大 |

### エンコーダ / デコーダペア {#encoder-decoder-pair}

接続の各方向に対してエンコーダとデコーダを 1 組保持します。ここでは、最初のリテラルが動的テーブルに登録され、2 番目のリテラルはネバーインデックス表現を使用します。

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

デコーダはワイヤ上の順序でフィールドを返します。各フィールドの `name()` と `value()` はそのテキストを借用します。不正なインデックスは `HpackError.InvalidIndex` を生成します。

### 動的テーブルのサイズ調整 {#dynamic-table-sizing}

動的テーブルは `DEFAULT_HEADER_TABLE_SIZE = 4096` バイトで開始します。ピアの SETTINGS が異なる `HEADER_TABLE_SIZE` を通知すると、デコーダは直ちにリサイズします（§6.3）。エンコーダは `schedule_resize(new_max)` でリサイズをスケジュールでき、次の `encode` 呼び出し時にヘッダブロックの先頭に §6.3 更新表現を出力します。

各エントリのコストは、名前と値のバイト長に 32 バイトを加えた値です。最大サイズを超える挿入を行うと動的テーブルはクリアされますが、サイズ超過のフィールド自体はデコード済みヘッダリストに現れます。

## 静的テーブル（RFC 7541 §A） {#static-table-rfc-7541-a}

`core.net.http2.static_table.entry(index)` は `Maybe<HpackStaticEntry>` を返します。インデックス 1 から 61 は `:authority` から `www-authenticate` までのエントリを選択します。それ以外のインデックスは `Maybe.None` を返します。`name()` と `value()` はどちらも静的テキストを借用します。`Http2DynamicTable.lookup` と組み合わせたルックアップでは、インデックス 62 が最新の動的エントリを選択します。

## ストリーム状態機械（RFC 7540 §5.1） {#stream-state-machine-rfc-7540-5-1}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: send PUSH_PROMISE
    Idle --> ReservedRemote: recv PUSH_PROMISE
    Idle --> Open: send/recv HEADERS (no END_STREAM)
    Idle --> HalfClosedLocal: send HEADERS + END_STREAM
    Idle --> HalfClosedRemote: recv HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: send HEADERS
    ReservedRemote --> HalfClosedLocal: recv HEADERS
    Open --> HalfClosedLocal: send END_STREAM
    Open --> HalfClosedRemote: recv END_STREAM
    HalfClosedLocal --> Closed: recv END_STREAM or RST_STREAM
    HalfClosedRemote --> Closed: send END_STREAM or RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

let mut fsm = StreamFsm.new(3);  // クライアントストリームは奇数
fsm.step(&StreamEvent.SendHeaders { end_stream: false })?;  // Idle → Open
fsm.step(&StreamEvent.SendData { end_stream: true })?;       // Open → HalfClosedLocal
fsm.step(&StreamEvent.RecvHeaders { end_stream: true })?;    // HalfClosedLocal → Closed
assert_eq(fsm.state(), StreamState.Closed);
```

不正な遷移は `StreamTransitionError.InvalidTransition { state, event }` として表面化します。接続ドライバは、重要度に応じてこれらをストリームレベルの `PROTOCOL_ERROR` 付き `RST_STREAM`、または接続レベルの `GOAWAY` に変換します（§5.4.1 と §5.4.2）。

### ストリーム ID の割り当て {#stream-id-allocation}

| ロール | 偶奇 | ヘルパー |
|------|--------|--------|
| クライアント開始 | 奇数 | `next_client_stream_id(current) -> Maybe<UInt32>` |
| サーバープッシュ | 偶数 | `next_server_stream_id(current) -> Maybe<UInt32>` |

どちらも 31 ビット ID 空間（`0x7FFFFFFF`）が枯渇すると `None` を返します。その場合、ドライバは `GOAWAY` を送信して接続を閉じ**なければなりません**（RFC 7540 §5.1.1）。

## エラーモデル {#error-model}

```verum
public type Http2Error is
    | ConnectionError { code: ErrorCode, reason: Text }
    | StreamError { stream_id: UInt32, code: ErrorCode, reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { size: Int, limit: Int };
```

### `ErrorCode` 定数（RFC 7540 §7） {#errorcode-constants-rfc-7540-7}

| 16 進数 | 名前 | 意味 |
|-----|------|---------|
| 0x00 | `NO_ERROR` | 正常なシャットダウン |
| 0x01 | `PROTOCOL_ERROR` | 一般的な仕様違反 |
| 0x02 | `INTERNAL_ERROR` | ピア内部エラー |
| 0x03 | `FLOW_CONTROL_ERROR` | ウィンドウアカウンティングの不整合 |
| 0x04 | `SETTINGS_TIMEOUT` | SETTINGS ACK のタイムアウト |
| 0x05 | `STREAM_CLOSED` | クローズ済みストリームへのフレーム受信 |
| 0x06 | `FRAME_SIZE_ERROR` | フレームが MAX_FRAME_SIZE を超過 |
| 0x07 | `REFUSED_STREAM` | サーバーがストリーム処理を拒否 — リトライ可能 |
| 0x08 | `CANCEL` | リクエストが不要になった |
| 0x09 | `COMPRESSION_ERROR` | HPACK 状態の破損 — 接続致命的 |
| 0x0A | `CONNECT_ERROR` | CONNECT メソッドトンネルの失敗 |
| 0x0B | `ENHANCE_YOUR_CALM` | アドミッション制御 — バックオフ要求 |
| 0x0C | `INADEQUATE_SECURITY` | TLS パラメータが弱すぎる |
| 0x0D | `HTTP_1_1_REQUIRED` | ピアはこのリクエストで HTTP/2 を話せない |

`connection_error(code, reason)` と `stream_error(stream_id, code, reason)` が正規のコンストラクタであり、生の u32 コードを `ErrorCode.new` でラップし、理由テキストをクローンします。

## フロー制御 {#flow-control}

`INITIAL_WINDOW_SIZE`（デフォルト 65535）は、各ピアが `WINDOW_UPDATE` を受信する前に送信できる DATA 量を制限します。各 DATA フレームはストリームレベルと接続レベルの両方のウィンドウを減算し、ウィンドウが負になる場合は `FLOW_CONTROL_ERROR` となります。フレーム層は生のクレジット整数を追跡し、より上位のオーケストレーション（BDP 駆動の自動チューニング、ストリームごとの優先度制御）はこのモジュールの上位に位置し、通常は weft ミドルウェア層で実装されます。

## 今後の予定（Deferred） {#deferred}

- 完全な RFC 7540 §5.3 優先度ツリー（RFC 9113 で廃止され、HTTP/3 で使用される拡張可能な優先度スキームが採用されています）。
- 自動 BDP ベースウィンドウ自動チューニング（ワイヤ層ではなく接続ドライバに配置されます）。
- ALPN ネゴシエーション連携 — `core.net.tls` が選択された ALPN を公開します。

## 関連項目 {#see-also}

- [`stdlib/net/http3`](/ja/docs/stdlib/net/http3/) — HTTP/3 + QPACK。静的テーブルのレイアウト方針を共有しています。
- [`stdlib/net/tls`](/ja/docs/stdlib/net/tls/) — `h2` ALPN 識別子を運ぶ TLS 1.3 ハンドシェイク。
- [`stdlib/compress`](/ja/docs/stdlib/compress) — オプションの `permessage-deflate` スタイルのボディは HPACK の内側ではなく上位に位置します。
