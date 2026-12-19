---
sidebar_position: 8
title: "Connection — HTTP/1.1 パイプライン"
description: "チャンク転送エンコーディング、ペイロードサイズ上限、ドレイン対応の connection-close ネゴシエーション、およびすべての読み取りにおけるキャンセル伝播を備えた、接続単位の HTTP/1.1 keep-alive ループ。"
locale: "ja"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "14d8be6c8f9b0bba"
slug: "/ja/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

接続単位の HTTP/1.1 パイプラインです。1 つのスポーンされたタスクが、クライアントがクローズするか、リスナーがドレインするか、またはキャンセルトークンが発火するまで、keep-alive ループを通じて単一の TCP / TLS / vsock / UDS ストリームを駆動します。

ソース: `core/net/weft/connection.vr`。

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    max_request_size: Int,           // デフォルト 1 MiB
    read_buffer_capacity: Int,       // デフォルト 16 KiB
    keep_alive: Bool,                // デフォルト true
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
        }
    }
}
```

リスナーレベルの上書き設定は `ListenerConfig.connection` を通じて渡されます。

## `serve_http1` — パイプラインのエントリポイント {#servehttp1-the-pipeline-entry-point}

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    config: ConnectionConfig,
) -> Result<(), ConnError>;
```

ランナーは接続の継続期間中ハンドラを所有します。HTTP/1.1 ループは各リクエストにわたってそのハンドラを借用します。

動作:

1. ループの各反復の先頭での**トークンチェック**。キャンセルされている場合は `Err(Cancelled)` を返します。
2. **ドレインチェック** — リスナーレベルの `draining` フラグが設定されている場合、次のレスポンスには `Connection: close` が付与され、メッセージ処理後にループを終了します。
3. **リクエストの読み取り** — パーサが `Done { consumed, body_len, body_start }` または `Error` を宣言するまでバイト列を蓄積します。
4. **滞在時間スタンプ** — 下流の CoDel アドミッションレイヤーがキュー時間を計算できるように、`x-weft-submitted-at`（ミリ秒）を記録します。クライアントから送信された値はインジェクションの試みを検出するため `x-weft-submitted-at-client` として保持されます。
5. **ボディの読み取り** — content-length またはチャンク形式。ハード上限は `max_request_size` です。切り詰められた場合は 413 を返します。
6. `app.handle(request)` への**ディスパッチ**。成功、または `IntoResponse` でレンダリングされたエラーになります。
7. HTTP バージョン、リクエストの `Connection` ヘッダ、サーバー設定、およびドレイン状態に基づき、レスポンスに `Connection: keep-alive` または `Connection: close` を**付与**します。
8. **レスポンスの書き込み** — 部分書き込みに対応しており、バッファが完全に吐き出されるまでリトライします。I/O エラー時は `Err(Io)` を返します。
9. **ループまたはリターン** — `KeepAlive.Continue` は接続を維持し、`KeepAlive.Close` は終了します。

## `ConnError` — 型付き接続ループエラー {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // Text ではなく型付きエラー
    | Parse(ParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // slowloris 対策
    | HandlerError(WeftError);
```

これらがワイヤバイトとしてクライアントに送られることはありません — ロギングおよびメトリクスのための内部的な分類です。エラーが表面化する時点では、ワイヤレスポンスはすでに書き込まれているか（あるいは書き込み不能であったか）のいずれかです。

## 滞在時間スタンピング {#sojourn-time-stamping}

このスタンプは、リスナーがリクエストの読み取りを開始した瞬間に取得されるミリ秒単位のタイムスタンプです。CoDel レイヤーはこれを読み取り、`now - stamp` を計算してキュー時間を求めます。p95 滞在時間が 5 秒連続で `target`（デフォルト 100 ms）を超えると、レイヤーは並行性上限を狭めます — アプリケーション層の FQ-CoDel です。

また、このスタンプはトレーシングにも有用です。accept からハンドラ開始までの経過時間により、間のすべてのレイヤーを計装することなくキューの深さを把握できます。

## チャンク転送エンコーディング {#chunked-transfer-encoding}

入力のチャンクデコードは `core.net.http_parser` の `ChunkedDecoder` を経由します。デコーダには蓄積されたバッファのスライスが供給され、以下を出力します。

- 各チャンクのペイロードに対して `ChunkOutput { consumed, data_start, data_len }`（接続は `data_len` バイトをボディ出力バッファに追記します）。
- 長さゼロのチャンクとトレーラ終端文字の後に `ChunkEnd { consumed }`。このカウントには最後の空行が含まれます。
- さらにバイトが必要な場合は `ChunkNeedMore`（接続はストリームから追加で読み取り、再供給します）。
- プロトコル違反時は `ChunkErr(error)` — 接続は 400 レスポンスを書き込み、エラーを返します。

デコードされたボディの総サイズに対するハード上限は `max_request_size` です。悪意あるクライアントやバグのあるクライアントがチャンクを無期限にストリーミングしてメモリを枯渇させることはできません。

出力チャンキング（サーバー側レスポンスのストリーミング）は現在固定 content-length フローとなっており、チャンク出力は Phase 2 のフォローアップ事項です。

## Keep-alive の決定 {#keep-alive-decision}

```verum
fn decide_keep_alive(
    version: &Version,
    headers: &Headers,
    server_allows: Bool,
) -> Bool;
```

規則:

- サーバー設定で keep-alive が無効化されているか、リスナーがドレイン中の場合は `false` を返します。
- HTTP/1.1 の場合: クライアントが `Connection: close` を送信**しない限り** keep-alive します。
- HTTP/1.0 の場合: クライアントが `Connection: keep-alive` を送信した場合**にのみ** keep-alive します。
- その他のバージョンの場合: keep-alive しません（HTTP/2 / HTTP/3 は独自の多重化を使用するため、このパスには到達しないはずです）。

比較は借用された値に対する ASCII 高速な `eq_ignore_case` で行われ、リクエストごとに新たな `Text` アロケーションは発生しません。

## キャンセルの伝播 {#cancellation-propagation}

すべての `read_cancellable` および `write_response` はキャンセルトークンをチェックします。フローは以下の通りです。

1. `accept_loop` はリスナーレベルのトークンをスポーンされたタスクにクローンします。
2. `serve_http1` はループの各反復の先頭でトークンをポーリングします。
3. `read_cancellable` の内部で、ランタイムは利用可能なカーネル `recv` システムコールをキャンセルするキャンセルハンドラを登録します。
4. ハンドラの `await` ポイントでも、`provide CancellationToken = ...` を通じて伝播された同じトークンを参照できます。

結果として、シャットダウンが要求されると、利用可能なすべての接続は次回の読み取りの `idle_timeout` 以内に、あるいは書き込みが進行中であればさらに早くキャンセルを検知します。低速なクライアントがシャットダウンを過ぎて接続を生かし続けられる期限は存在しません。

## ステータス {#status}

- **実装**: 完了（keep-alive、チャンク入力、ドレイン対応、413 強制、全体を通じたキャンセル対応）。
- **適合性**: `hello_world`、`slow_loris_pool_exhaustion`、および `graceful_shutdown` テストでカバーされています。
- **フェーズ**: Phase 1 + 2 完了。
- **現行リリースの範囲外**: チャンク出力（サーバー側ストリーミング）、HTTP/1.1 パイプライン処理（単一接続上での複数リクエストのインフライト）、HTTP アップグレードのサイドバンド機構（例：WebSocket アップグレードは独立した `WsRunner` で処理されます）。

## 関連ドキュメント {#related-documentation}

- [Listener](./listener)
- [Transport](./transport)
- [TLS](../tls/)
