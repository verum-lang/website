---
sidebar_position: 1
title: "core.net.h3 & core.net.http3 — HTTP/3 + QPACK"
description: "QUIC 上の純粋 Verum 実装の HTTP/3（RFC 9114）、QPACK（RFC 9204）、拡張優先度（RFC 9218）、サーバープッシュ、ストリーミング、および WebTransport。"
status: partial
status_detail: "インタプリタ適合性テストはすべての HTTP/3 および QPACK スイートで合格しています：core.net.h3.error と core.net.http3.qpack は stable であり、アンブレラの net/h3 および net/http3 スイートに加えて h3/{frame, settings, request, connection, client, server, streaming, webtransport, priority, push, qpack.*} および http3/{client, error, frame, server} は部分的なカバレッジを備えています。ネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "82e50a29179bf2a3"
slug: "/ja/docs/stdlib/net/http3"
---

# `core.net.h3` & `core.net.http3` — HTTP/3 + QPACK {#core-net-h3-core-net-http3-http-3-qpack}

Verum の純粋 Verum 製 HTTP/3 スタック（`core/rings.toml` における **Ring 5 — domain**）は、[`core.net.quic`](/ja/docs/stdlib/net/quic/) 上に HTTP/3、QPACK ヘッダー圧縮、拡張優先度、サーバープッシュ、ストリーミングレスポンスライター、および WebTransport を実装します。

## HTTP/3 レイヤーの選択 {#choosing-an-http3-layer}

| 用途 | 名前空間 | 主な型とエントリポイント |
| --- | --- | --- |
| QUIC/UDP ソケット上のライブ HTTP/3 クライアントまたはサーバー | `core.net.http3` | `Http3Client`, `Http3Server`, `Http3Request`, `Http3Response`, `ALPN` |
| Sans-I/O の RFC 9114 状態機械、カスタムトランスポート、または決定論的テスト | `core.net.h3` | `H3Connection`, `H3Frame`, `H3Settings`, `H3Request`, `H3Response`, `H3Server` |
| ステートレスまたは動的な QPACK ヘッダー圧縮（RFC 9204） | `core.net.h3.qpack` / `core.net.http3.qpack` | `QpackSession`, `encode_field_section`, `decode_field_section`, `QpackEncoder`, `QpackDecoder` |
| 拡張 HTTP 優先度（RFC 9218）および Weft スケジューリング | `core.net.h3.priority` / `core.net.weft.h3_priority` | `H3Priority`, `PriorityUpdate`, `parse_header`, `PrioritySlot` |
| サーバープッシュ、バックプレッシャー付きストリーミングボディ、または WebTransport | `core.net.h3.{push, streaming, webtransport}` | `PushEmitter`, `H3StreamingResponse`, `WtSession`, `WebTransportHandler` |

## クイックスタート {#quick-start}

UDP ソケットを開かずに、重複ヘッダー、トレイラー、および明示的な `H3Settings` フィールドセクション上限を備えた `H3Response` を構築します：

```verum
mount core.net.h3.request.{H3Response};
mount core.net.h3.qpack.{QpackHeaderField};
mount core.net.h3.settings.{H3Settings};

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}

fn main() {
    let response = example_response();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(response.status, 404_u16);
    assert_eq(response.trailers.len(), 1);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"h3 ok: status={response.status}, body={response.body.len()}B\n");
}
```

## 仕様との整合性 {#specification-alignment}

| 仕様 | タイトル | スコープ |
| --- | --- | --- |
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | フレームコーデック、`SETTINGS`、単方向制御／プッシュストリーム、リクエスト、レスポンス、サーバープッシュ |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | 99 エントリ静的テーブル、動的テーブル、プレフィックス付き整数、エンコーダ／デコーダストリーム、フィールドセクション |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | `priority` ヘッダ、`PRIORITY_UPDATE` フレーム、`H3Priority` 順序付け |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Huffman table | HPACK と QPACK で共有される正規ハフマンコーデック |

## `core.net.h3` と `core.net.http3` {#core-net-h3-vs-core-net-http3}

HTTP/3 スタックは、単一のワイヤ定数・エラーコードの情報源を共有する協調的な 2 つの名前空間に分かれています：

- **`core.net.h3`** は **sans-I/O プロトコルエンジン** です：RFC 9114 ワイヤフレーム（`H3Frame`）、`H3Settings`、`H3Connection` 状態機械、`H3Request`/`H3Response`、完全な QPACK コーデック（`static_table`、`dynamic_table`、`integer`、`huffman`、`instructions`、`encoder`、`decoder`、`session`）、RFC 9218 優先度（`H3Priority`）、サーバープッシュ（`PushEmitter`）、バックプレッシャー付きストリーミング（`H3DataSink`/`H3StreamingResponse`）、WebTransport セッションプリミティブ（`WtSession`）、および型付きプロトコルファサード（`H3Client`/`H3Server`）。
- **`core.net.http3`** は、`core.net.h3` および `core.net.quic.{QuicConnection, QuicListener, QuicStream}` の上に直接構築された**ライブ QUIC ランタイム層** です：そのアンブレラは `Http3Client`、`Http3Server`、`ALPN = "h3"`、`Http3Error`、`Http3ErrorCode`、`H3FrameType`、`Http3Frame`、および HTTP/2 の `HeaderField` 値を受け取る `QpackEncoder`/`QpackDecoder` アダプタを再エクスポートします（一方で `Http3Response` は `core.net.http3.client` に、`Http3Request`/`Http3RequestHandle` は `core.net.http3.server` に置かれています）。そのエラーコード型は `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;` として直接統合されており、`core.net.http3.frame` は RFC 9114 フレームタイプ定数（`FT_*`）および `SETTINGS` 定数（`SETTING_*`）を `core.net.h3.frame` から直接取得しています。

実際の QUIC ネットワーク接続を開く場合は `core.net.http3.{Http3Client, Http3Server}` を使用してください。カスタムトランスポートを駆動する場合、決定論的テストを行う場合、または `core.net.weft.h3`（`WeftH3Config`、`WeftH3Server<H>`、`WeftH3RequestHandler<H>`）および `core.net.weft.http3`（`WeftQuicConfig`、`Http3WeftServer<H>`）のようなプロキシやフレームワーク内に HTTP/3 と QPACK コーデックを組み込む場合は `core.net.h3.*` を直接使用してください。

## モジュールマップ {#module-map}

| 関心事 | モジュール | 主な型と関数 |
| --- | --- | --- |
| フレームコーデック | `core.net.h3.frame` | `H3Frame`, `H3FrameError`, `UniStreamType`, `encode_frame`, `decode_frame` |
| 設定 | `core.net.h3.settings` | `H3Settings`, `defaults`, `with_field_section_limit`, `from_entries`, `to_entries` |
| リクエスト／レスポンス | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method`, `parse_request_from_fields`, `parse_response_from_fields` |
| 接続状態機械 | `core.net.h3.connection` | `H3Connection`, `H3Role`, `H3Phase`, `StreamWrite`, `new_client`, `new_server`, `on_bidi_stream`, `on_uni_stream` |
| 優先度 (RFC 9218) | `core.net.h3.priority` | `H3Priority`, `PriorityUpdate`, `PriorityUpdateTarget`, `PriorityParseError`, `parse_header`, `encode_header` |
| サーバープッシュ (RFC 9114 §4.6) | `core.net.h3.push` | `PushEmitter`, `PushReservation`, `PushError`, `PUSH_STREAM_TYPE` |
| ストリーミングボディ | `core.net.h3.streaming` | `H3DataSink`, `H3DataDrain`, `H3StreamWriter`, `H3StreamingResponse`, `BytesWriter`, `CallbackWriter` |
| WebTransport | `core.net.h3.webtransport` | `SessionId`, `WtConnectRequest`, `WtSession`, `WtBidirectional`, `WtUnidirectional`, `WebTransportHandler` |
| QPACK エンコーダ／デコーダ | `core.net.h3.qpack.{encoder, decoder}` | `encode_field_section`, `decode_field_section`, `QpackHeaderField` |
| QPACK セッション | `core.net.h3.qpack.session` | `QpackSession`, `QpackProgress` |
| QPACK テーブル | `core.net.h3.qpack.{static_table, dynamic_table}` | `STATIC_TABLE_SIZE` (`99`), `get`, `find`, `DynamicTable`, `DynEntry` |
| QPACK ワイヤプリミティブ | `core.net.h3.qpack.{instructions, integer, huffman}` | エンコーダ／デコーダストリーム命令、RFC 9204 §4.1.1 プレフィックス付き整数、RFC 7541 §B ハフマン |
| プロトコルファサード | `core.net.h3.{client, server}` | `H3Client`, `ClientOptions`, `H3Server`, `ServerOptions`, `H3Handler` |
| エラー | `core.net.h3.error` | `H3Error`, `H3ErrorCode` (`H3_NO_ERROR` .. `H3_VERSION_FALLBACK`、QPACK コード `0x0200`–`0x0202`) |
| ライブ QUIC ランタイムクライアント | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| ライブ QUIC ランタイムサーバー | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| ランタイムアダプタ | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `H3_SETTINGS_*` (`core.net.h3.frame` から取得), `QpackEncoder`, `QpackDecoder`, `Http3Error`, `Http3ErrorCode` (`core.net.h3.error.H3ErrorCode` の再エクスポート) |

## リクエストおよびレスポンスデータ {#request-and-response-data}

`H3Request.get(authority, path)` と `H3Request.post(authority, path, body)` がリクエストを構築し、`.with_header(name, value)` が挿入順でフィールドを追記します。各 `QpackHeaderField` は公開フィールド `name` と `value` を公開しています。`H3Request.body_bytes()` はペイロードを借用し、`into_parts()` はリクエストを消費して `(method, scheme, authority, target, headers, body)` を返します。

`H3Connection.send_response(stream_id, &response)` は、`:status` で始まる `HEADERS` フレーム、非空ペイロード用の `DATA` フレーム、および非空トレイラー用の `FIN` 付き後続 `HEADERS` フレームをキューに入れます。`drain_outbound()` と `StreamWrite.into_parts()` を呼び出して `(stream_id, bytes, fin)` を取り出してください。ピアはバイト列をインクリメンタルに配信する場合があり、`take_request()` と `take_response(stream_id)` は `FIN` 後に完了済みメッセージを一度返します。情報提供 `1xx` レスポンスは最終レスポンスのためにストリームを開いたまま保持し、初期 `HEADERS` 前の `DATA` やフレーム途中の `FIN` はプロトコルエラーを返します。

Weft（`core.net.weft.h3_conversion`）へブリッジする際、ターゲットは最初の `?` で分割され（クエリなしの `/cogs` と空クエリの `/cogs?` を区別）、authority は `host` にマップされ、重複ヘッダは順序を保持し、`TRACE` は `Method.Trace` にマップされ、未認識のメソッドは `WeftError.MethodNotAllowed` を返します。

:::note{title="macOS ネイティブコンパイラの注意点"}
HTTP/3 レスポンス変換および QPACK ハフマンデコードパスはインタプリタで動作します。ネイティブ macOS AOT コンパイルでは現在、Weft 変換内の制御フローをまたいだパック配列読み取りとハフマンデコーダの固定サイズ作業配列が拒否されます。
:::

## 統一されたエラーコードとワイヤ定数 {#unified-error-codes-and-wire-constants}

`core.net.http3` はワイヤテーブルを複製するのではなく、`core.net.h3` のプロトコル定義を直接再利用します：

- **`core.net.http3.error`**: `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;` によってエラーコードを統一しているため、`Http3ErrorCode` と `H3ErrorCode` は同一の型であり、すべての RFC 9114 §8.1 定数（`0x0100`–`0x0110`）および RFC 9204 §6 定数（`0x0200`–`0x0202`）とともに `Display`、`Debug`、`PartialEq`、`Eq` を備えています。
- **`core.net.http3.frame`**: `H3FrameType.to_u64` 向けに `core.net.h3.frame` から RFC 9114 フレームタイプ定数（`FT_DATA`、`FT_HEADERS`、`FT_CANCEL_PUSH`、`FT_SETTINGS`、`FT_PUSH_PROMISE`、`FT_GOAWAY`、`FT_MAX_PUSH_ID`）をマウントし、`H3_SETTINGS_QPACK_MAX_TABLE_CAPACITY`、`H3_SETTINGS_MAX_FIELD_SECTION_SIZE`、および `H3_SETTINGS_QPACK_BLOCKED_STREAMS` を `core.net.h3.frame.{SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE, SETTING_QPACK_BLOCKED_STREAMS}` へ直接エイリアスしています。

## 接続設定とトランスポートファサード {#connection-settings-and-transport-facades}

- `H3Settings.defaults()` は `MAX_FIELD_SECTION_SIZE`（`0x06`）を省略します。明示的な上限（`0` を含む）を通知するには `with_field_section_limit(max)` を呼び出してください。設定は `ClientOptions.with_settings` または `ServerOptions.with_settings` に渡します。
- `core.net.h3` では、`H3Server.bind` が実際の UDP エンドポイントを開き（`port 0` はエフェメラルポートを割り当て、`local_addr()` で確認し、`close().await` で解放）、完了した各リクエストをクロージャ（`run`）または `H3Handler.serve`（`run_with`）にディスパッチします。Weft アプリケーション向けには、`core.net.weft.h3` が `H3Server` を `WeftH3Config`（`server`、`with_max_concurrent_requests`、`with_alpn`、`with_idle_timeout`）、`WeftH3Server<H>`（`bind`、`shutdown_token`、`shutdown`、`serve`）、および `WeftH3RequestHandler<H>`（`H3Handler` を実装）でラップしています。これに対し、`core.net.h3.client.H3Client` は現在スタブのトランスポート読み書きペアを配線しています — UDP 経由のライブ QUIC クライアント I/O には **`core.net.http3.Http3Client`** を使用してください。
- `H3Client.connect` および `H3Client.connect_resumed`（`core.net.h3.client`）はホストを含む HTTPS URL を検証し（デフォルトポート `443`、角括弧付き IPv6 リテラルを処理、`:authority` から userinfo とパスを除去）、`connect_resumed` はピア解決前にセッションチケットの許容量を超える再開早期データ（early data）を拒否します。`Http3Client.connect(peer: &SocketAddr, config: QuicConfig)` は解決済みの `SocketAddr` へ直接接続します。

## QPACK (`core.net.h3.qpack` & `core.net.http3.qpack`) {#qpack-core-net-h3-qpack-core-net-http3-qpack}

[QPACK](/ja/docs/stdlib/net/http3/qpack) は、99 エントリの静的テーブル、リテラル／ハフマン文字列、および専用の単方向エンコーダ／デコーダストリーム経由で同期されるオプションの動的テーブルを用いてヘッダを圧縮します。

- ステートレスな静的専用フレーミングには `encode_field_section` / `decode_field_section`（または `QpackSession.new(0, 0)`）を使用してください。
- 動的テーブル圧縮には `QpackSession.new(encoder_cap, decoder_cap)`（または `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`）を構築し、エンコーダ更新とデコーダ確認応答を順に交換してください。デコードが `QpackProgress.Blocked` を返した場合は、ヘッダブロックを保持し、追加のエンコーダストリームバイト列を適用した後にリトライしてください。

## 優先度 (`core.net.h3.priority`) {#priorities-core-net-h3-priority}

`H3Priority` は RFC 9218 の緊急度（`0..=7`、`0` が最高、デフォルト `3`）およびインクリメンタル配信（`Bool`、デフォルト `false`）をモデル化します。フィールドはプライベートであり、`urgency(&self) -> UInt8`、`is_incremental(&self) -> Bool` を通じて読み取り、`beats(&self, other: &H3Priority) -> Bool` で優先度順序を比較します：

```verum
mount core.net.h3.priority.{H3Priority, parse_header};

fn inspect_priority() {
    let p = parse_header("u=1, i".as_bytes())
        .unwrap_or(H3Priority.default());

    assert_eq(p.urgency(), 1_u8);
    assert(p.is_incremental());
    assert(p.beats(&H3Priority.default()));
}
```

`H3Priority` は助言的な値です。スケジューラおよび Weft の `core.net.weft.h3_priority.PrioritySlot` がこれを明示的に消費します。

## プロトコル不変条件 {#protocol-invariants}

| 不変条件 | モジュール |
| --- | --- |
| 動的テーブルのバイト占有量はネゴシエート済み容量を決して超えず、参照中エントリは退避されない | `core.net.h3.qpack.dynamic_table` |
| 正規 RFC 7541 Appendix B ハフマンデコーダは EOS シンボルおよび不正なパディングを拒否する | `core.net.h3.qpack.huffman` |
| 制御、プッシュ、および QPACK 単方向ストリームタイプはフレームディスパッチ前に検証される | `core.net.h3.{frame, connection}` |

## 詳細解説ページ {#deep-dive-pages}

- [フレーム (RFC 9114 §7)](/ja/docs/stdlib/net/http3/frames) — 全フレームバリアント、ストリームタイププレフィックス、正当性ルール、`SETTINGS` ID、`GOAWAY`。
- [QPACK (RFC 9204)](/ja/docs/stdlib/net/http3/qpack) — プレフィックス付き整数、静的／動的テーブル、エンコーダ／デコーダストリーム命令、ハフマンコーデック、セッション API。
- [優先度 (RFC 9218)](/ja/docs/stdlib/net/http3/priority) — `H3Priority`、`PriorityUpdate`、Structured-Header パース、および Weft `PrioritySlot`。
- [サーバープッシュ (RFC 9114 §4.6)](/ja/docs/stdlib/net/http3/server-push) — `PushEmitter`、`PushReservation`、`MAX_PUSH_ID`、および `CANCEL_PUSH`。

## ステータス {#status}

| サブモジュール | ステータス | 適合性スイート |
| --- | --- | --- |
| `core.net.h3`（アンブレラ） | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.h3.error` | **stable** | [core-tests/net/h3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3/error) |
| `core.net.http3`（アンブレラ） | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.h3.{frame, settings, request, connection, client, server, streaming, webtransport, priority, push}` & `core.net.h3.qpack.*` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3.error` | **partial** | [core-tests/net/http3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/error) |

## 関連項目 {#see-also}

- [`core.net.quic`](/ja/docs/stdlib/net/quic/) — HTTP/3 ストリームを運ぶ QUIC v1 トランスポート。
- [`core.net.tls13`](/ja/docs/stdlib/net/tls/) — ALPN `"h3"` をネゴシエートする TLS 1.3 ハンドシェイク。
- [`core.net.http2`](/ja/docs/stdlib/http2) — ハフマン符号表を共有する HTTP/2 + HPACK。
- [`core.net.weft`](/ja/docs/stdlib/net/weft/overview) — HTTP/3 ハンドラおよび優先度を統合する HTTP サーバーフレームワーク。
