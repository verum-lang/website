---
sidebar_position: 1
title: "core.net.h3 — HTTP/3 + QPACK"
description: "純粋 Verum 実装の HTTP/3（RFC 9114）+ QPACK（RFC 9204）+ 拡張優先度（RFC 9218）— core.net.quic トランスポート上のクライアントおよびサーバーファサードです。"
locale: "ja"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "81a44d8a5e5e26ed"
slug: "/ja/docs/stdlib/net/http3"
---

# `core.net.h3` — HTTP/3 + QPACK {#core-net-h3-http-3-qpack}

HTTP/3、QPACK ヘッダー圧縮、および拡張優先度スキームの純粋 Verum 実装です。

| 仕様 | タイトル | スコープ |
|------|----------|----------|
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | フレーム層、SETTINGS、ストリーム、リクエスト、レスポンス |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | 静的＋動的テーブル、エンコーダおよびデコーダ状態 |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | `priority` ヘッダー / `PRIORITY_UPDATE` フレーム |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | ハフマンテーブル | QPACK 文字列エンコーディングで再利用 |

`core.net.h3` は [`core.net.quic`](/ja/docs/stdlib/net/quic/) の上で、RFC 9114 フレームコーデック、RFC 9204 QPACK コーデック、RFC 9218 優先度、およびプロトコル状態機械を提供します。これと並行して、`core.net.http3` は `core.net.quic.{QuicConnection, QuicListener, QuicStream}` の上に直接構築された純粋 Verum のライブランタイム `Http3Client` および `Http3Server` をエクスポートし、ヘッダー圧縮には `core.net.h3.qpack` を再利用します。QUIC 層がストリームを提供し、その内部を HTTP/3 フレームが流れ、QPACK は RFC の規定どおり各方向ごとに一対の予約済み単方向ストリームを使用します。

## モジュールマップ {#module-map}

| 関心事 | モジュール | 主要な型 |
|--------|------------|----------|
| フレーム層（DATA / HEADERS / SETTINGS / CANCEL_PUSH / …） | `core.net.h3.frame` | `H3Frame`, `H3FrameError` |
| 設定 | `core.net.h3.settings` | `H3Settings`, `H3SettingsId` |
| リクエスト / レスポンス | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method` |
| クライアントファサード | `core.net.h3.client` | `H3Client`, `ClientOptions`, `H3ClientError` |
| サーバーファサード | `core.net.h3.server` | `H3Server`, `ServerOptions`, `H3Handler`, `H3ServerError` |
| 接続ドライバ | `core.net.h3.connection` | `H3Connection`, `new_client`, `new_server`, `on_bidi_stream` |
| 優先度（RFC 9218） | `core.net.h3.priority` | `Priority`, `Urgency`, `Incremental` |
| QPACK エンコーダ | `core.net.h3.qpack.encoder` | `encode_field_section` |
| QPACK デコーダ | `core.net.h3.qpack.decoder` | `decode_field_section`, `QpackHeaderField` |
| QPACK 静的テーブル（99 エントリ） | `core.net.h3.qpack.static_table` | `STATIC_TABLE_SIZE`, `get`, `find` |
| QPACK 動的テーブル | `core.net.h3.qpack.dynamic_table` | `DynamicTable`, 容量 + 追い出し |
| ハフマン符号（RFC 7541 App B） | `core.net.h3.qpack.huffman` | `encode`, `decode`, 正規テーブル |
| エラー | `core.net.h3.error` | `H3Error`, `H3ErrorCode` |
| ライブ QUIC ランタイムクライアント | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| ライブ QUIC ランタイムサーバー | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| ランタイム HTTP/3 フレーミング & QPACK | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `QpackEncoder`, `QpackDecoder`, `Http3Error` |

## リクエストとレスポンスのデータ {#request-and-response-data}

`H3Request.get(authority, path)` および `H3Request.post(authority, path, body)` はリクエストを構築します。フィールドを追加するには `with_header(name, value)` を呼び出します。返される `H3Response` は、ステータス、順序付きヘッダー、ボディのバイト列、およびトレーラーを公開します。各 `QpackHeaderField` は公開フィールド `name` と `value` を持ちます。同じ名前が繰り返された場合も挿入順序が保持されます。

`H3Request.body_bytes()` はペイロードを借用します。`into_parts()` でリクエストを消費すると、メソッド、スキーム、authority、リクエストターゲット、通常フィールド、ボディがこの順序で得られます。Weft はターゲットを最初の `?` で分割します。ターゲット `/cogs` と `/cogs?` はそれぞれ、クエリなしと空のクエリを生成します。HTTP/3 の authority が `host` 値を提供します。その他の重複ヘッダーフィールドも順序を保ちます。拡張メソッド `TRACE` は `Method.Trace` にマップされ、未サポートのメソッドは `WeftError.MethodNotAllowed` を返します。

レスポンスで重複フィールドを指定するには、各値を `Headers` に追加して `Response.with_headers(headers)` へ渡します。Weft の変換はステータス、順序付きフィールド、およびボディを保持します。macOS では、ネイティブコンパイラは制御フローをまたいでパック済み配列を読み取る変換を拒否しますが、インタプリタでは同じ変換が実行できます。

```verum
mount core.net.h3.request.H3Response;
mount core.net.h3.qpack.QpackHeaderField;

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}
```

`H3Connection.send_response(stream_id, &response)` は、先頭に `:status` を含む HEADERS フレーム、ボディが空でない場合は DATA フレーム、トレーラーが空でない場合は 2 つ目の HEADERS フレームをキューに入れます。キューに入れられた書き込みには FIN が付随します。エンコード済みのストリームバイト列を取り出すには `drain_outbound()` を呼び出します。

各送信側 `StreamWrite` に対して `into_parts()` を呼び出すと、ストリーム ID、バイト列、FIN フラグを取得できます。ピアはフレームを 1 バイトずつ受信できます。`take_request()` と `take_response(stream_id)` は、FIN 後に完了したメッセージを 1 度だけ引き渡します。情報レスポンス（1xx）は最終レスポンスのためにストリームを開いたままにします。レスポンスのトレーラーフィールドは初期ヘッダーとは別に保持されます。初期ヘッダーより前の DATA、および不完全なフレーム途中での FIN はエラーとなります。これらの送受信パスはインタプリタで実行されますが、macOS ではネイティブコンパイルがハフマンデコーダの固定サイズ作業配列の箇所で停止します。

## 接続設定とトランスポート {#connection-settings-and-transport}

`H3Settings.defaults()` はフィールドセクションサイズの制限を未指定のままにします。ゼロを含む有限の上限を広告するには、`with_field_section_limit(maximum)` を使用してください。得られた設定を `ClientOptions.with_settings` または `ServerOptions.with_settings` へ渡します。接続は制御ストリームの最初のフレームにこれらを書き込みます。[HTTP/3 フレーム](/ja/docs/stdlib/net/http3/frames) を参照してください。

HTTP/3 接続ドライバは QUIC ストリームのバイト列を受け付け、送信書き込みをキューに積みます。高レベルクライアントはピアを名前解決して HTTP/3 状態を構築します。しかしそのトランスポート読み取りは空のバッチを返し、書き込みはバッチを破棄するため、このファサード経由のリクエストはネットワーク応答を受信しません。`H3Server.bind` は UDP エンドポイントを開き、無効なアドレスや使用中のポートに対してはバインドエラーを返します。利用可能なポートを要求するにはポート 0 を渡し、`local_addr()` でバインドされたアドレスを読み取り、`close().await` で解放します。完了した各リクエストにつきハンドラが 1 回呼び出されます。サーバーは認証済み QUIC ストリームからボディを読み取り、同じストリーム上でレスポンスのヘッダーとボディを送信します。リスナーは、それを所有するタスクがキャンセルされるとソケットを解放します。

どちらのクライアントコンストラクタもホストを含む HTTPS URL を要求します。authority でポートが省略された場合はポート 443 を使用し、明示的なポートは HTTP authority 内に保持します。角括弧付き IPv6 リテラルはローカルでパースされます。ユーザー情報とリクエストパスは authority から除外されます。再開（resumed）コンストラクタは、ピアを名前解決する前にチケットの許容量を超えるアーリーデータを拒否します。

高レベルクライアントは `get(path)`、`post(path, content_type, body)`、および `send(&request)` を公開します。サーバーは `run(handler)` でクロージャを受け取るか、`run_with(handler)` で `H3Handler.serve(&self, req)` の実装を受け取ります。

## QPACK {#qpack}

[QPACK](./qpack.md) は 99 エントリの静的テーブル、リテラル文字列、およびオプションの動的テーブルを用いて HTTP ヘッダーフィールドをエンコードします。エンコーダはテーブル変更を別のストリームで送信します。フィールドセクションは、それが必要とするエントリより先に到着することがあります。

### 双方向を単一セッションで扱う {#one-session-both-directions}

両方の制御ストリームを管理する場合は `core.net.h3.qpack.QpackSession` を使用してください。`new` の第 1 引数はエンコーダテーブルの上限、第 2 引数はデコーダテーブルの上限を指定します。両方の容量を 0 に設定すると、`encode_field_section` と `decode_field_section` は制御ストリームのトラフィックなしで動作します。

動的参照を用いる場合は、エンコーダ容量を設定し、ストリーム ID とブロック済みストリーム上限を指定して `encode_stream` と `decode_stream` を呼び出してください。エンコーダ更新とデコーダフィードバックを順序どおりにやり取りします。デコードが `QpackProgress.Blocked` を返した場合は、元のブロックを保持したままエンコーダ更新を処理した後にリトライしてください。リトライとキャンセルのスケジューリングは呼び出し元が行います。

### 既知解テストのカバレッジ {#known-answer-test-coverage}

| テスト | ファイル |
|--------|----------|
| 静的テーブル — 99 エントリ + 範囲外拒否 | `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr` |
| ハフマン往復（RFC 7541 §C.4 + 256 バイトストレステスト） | `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr` |
| エンコーダ／デコーダ往復（4 種類の表現バリアント） | `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr` |

## 優先度 {#priorities}

`core.net.h3.priority` は `priority` ヘッダー（RFC 9218 §4）および `PRIORITY_UPDATE` フレーム（§6）をパースします。優先度は 2 つのパラメータを持ちます。

- `u` — **緊急度（urgency）**、0〜7 の整数（0 が最高優先）、デフォルトは 3。
- `i` — **増分性（incremental）**、真偽値、デフォルトは `false`。`true` の場合、サーバーは同じ緊急度を持つ複数の同時リクエストからの DATA チャンクをインターリーブできます。

```verum
// 型は `H3Priority` であり、`urgency` / `incremental` はアクセサメソッドではなく
// フィールドです。`Urgency` 型は存在せず、urgency は RFC 9218 §4.1 に準拠した
// 0..7（0 = 最高、デフォルト 3）の `UInt8` です。
mount core.net.h3.priority.{H3Priority, parse_header};

// `parse_header` はフリー関数であり、Text ではなく生のヘッダー値（バイト列）を
// 受け取ります — `H3Priority.parse` は存在しません。
let p = parse_header(&"u=1, i".as_bytes())
    .unwrap_or(H3Priority.default());
let _ = (p.urgency, p.incremental);        // UInt8, Bool
```

優先度はヒントであり、サーバー側のスケジューラは送信 DATA フレームの順序付けにこれらを使用しますが、従う義務はありません（§5 準拠）。

## 篩型契約 {#refinement-contracts}

H3 の不変条件（H3 の大部分はバイト単位の操作ですが、QPACK 動的テーブルには不変条件が 1 つあります）：

| 不変条件 | モジュール |
|----------|------------|
| 動的テーブルサイズ ≤ ネゴシエート済み容量 | `qpack.dynamic_table` |
| HEADERS フレームのハフマン木が整形式（RFC 7541 Appendix B） | `qpack.huffman` |
| 制御ストリーム ID < 4（予約済み） | `connection` |

## 詳細ページ {#deep-dive-pages}

- [フレーム（RFC 9114 §7）](/ja/docs/stdlib/net/http3/frames) — 全 7 種類のフレーム型のバイト単位レイアウト、制御対リクエストの合法性、SETTINGS 識別子。
- [QPACK（RFC 9204）](/ja/docs/stdlib/net/http3/qpack) — 静的＋動的テーブル、プレフィックス付き整数コーデック、ハフマン符号、エンコーダ／デコーダストリーム命令、フィールドセクション。
- [優先度（RFC 9218）](/ja/docs/stdlib/net/http3/priority) — H3Priority、PRIORITY_UPDATE フレーム、Structured-Header パース。
- [サーバープッシュ（§4.6 + §7.2.5）](/ja/docs/stdlib/net/http3/server-push) — PushEmitter、push_id ライフサイクル、MAX_PUSH_ID / CANCEL_PUSH。

## 実装状況 {#status}

`core.net.h3` および `core.net.http3` は、純粋 Verum による HTTP/3 フレームコーデック、静的および動的テーブル対応の QPACK プリミティブ、RFC 9218 優先度パース、サーバープッシュエミッタ、ならびにクライアントおよびサーバーファサードを提供します。`net/h3` と `net/http3` 全体での適合性カバレッジは部分的であり、フレーム、QPACK、優先度、およびプッシュの各スイートにおけるインタプリタカバレッジに加えて、限定的なネイティブ AOT 検査（フレーム型、varint、DATA、GOAWAY、SETTINGS、および制御ストリームプレフィックス）を備えています。動的テーブルを用いる QPACK セッションでは、ブロックされたストリームに対する呼び出し側での明示的なスケジューリングが必要であり、macOS 上のネイティブコンパイルは前述のパック済み配列およびハフマン作業配列のローワリング制限に当たります。サブモジュールごとの適合性行については `core-tests/INVENTORY.md` を参照してください。

## 関連項目 {#see-also}

- [`core.net.quic`](/ja/docs/stdlib/net/quic/) — HTTP/3 がその上で動作するトランスポート。
- [`core.net.tls13`](/ja/docs/stdlib/net/tls/) — QUIC が利用する TLS 1.3 ハンドシェイク。
- [`core.net.weft`](/ja/docs/stdlib/net/weft/overview) — サーバー側で H3 の上位に位置するミドルウェア（サーキットブレーカ、リトライ、レートリミッタ）。
