---
sidebar_position: 8
title: "Connection — HTTP/1.1 パイプライン"
description: "チャンク入力のデコード、フェーズデッドライン、ペイロードサイズ上限、ドレイン対応の connection-close ネゴシエーション、およびすべての読み取りにおけるキャンセルを備えた、接続単位の HTTP/1.1 keep-alive ループ。"
locale: "ja"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "858215eb25ad2d8e"
slug: "/ja/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

接続単位の HTTP/1.1 パイプラインです。1 つのスポーンされたタスクが、リクエストの到着中は単一の `WeftTransport` ストリーム（プレーン TCP、TLS でラップされた TCP、またはカスタムトランスポート）を keep-alive ループで駆動し、クライアントのクローズ、リスナーのドレイン、デッドラインの経過、またはキャンセルトークンの発火によって終了します。

ソース: `core/net/weft/connection.vr`。

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    max_request_size: Int,                  // デフォルト 1 MiB
    read_buffer_capacity: Int,              // デフォルト 16 KiB
    keep_alive: Bool,                       // デフォルト true
    header_deadline_ms: Int,                // デフォルト 5_000（0 で無効）
    body_deadline_ms: Int,                  // デフォルト 30_000（0 で無効）
    idle_deadline_ms: Int,                  // デフォルト 60_000（0 で無効）
    pool: Maybe<Shared<BufferPool>>,        // デフォルト Maybe.None
    arena_pool: Maybe<Shared<ArenaPool>>,   // デフォルト Maybe.None
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
            header_deadline_ms: 5_000,
            body_deadline_ms: 30_000,
            idle_deadline_ms: 60_000,
            pool: Maybe.None,
            arena_pool: Maybe.None,
        }
    }

    public fn with_pool(self, pool: Shared<BufferPool>) -> ConnectionConfig;
    public fn with_arena_pool(self, arena_pool: Shared<ArenaPool>) -> ConnectionConfig;
}
```

リスナーレベルの上書き設定は `ListenerConfig.connection` を通じて渡されます。`with_pool` を選択するとメッセージごとに `BufferHandle` スロットを 1 つリースして受信読み取りをそのスラブへミラーリングします。`with_arena_pool` を選択すると、ドロップ時にアリーナがリセットされるリクエスト単位の `ArenaLease` をリースします。

## `serve_http1` — パイプラインのエントリポイント {#servehttp1-the-pipeline-entry-point}

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    mut config: ConnectionConfig,
) -> Result<(), ConnError>;
```

ランナーは接続の継続期間中ハンドラを所有します。HTTP/1.1 ループは各リクエストにわたってそのハンドラを借用します。

動作:

1. ループの各反復の先頭での**トークンチェック**。キャンセルされている場合は `Result.Err(ConnError.Cancelled)` を返します。
2. **ドレインチェック** — リスナーレベルの `draining` フラグが設定されている場合、次のメッセージに対して keep-alive が無効化され、レスポンスに `Connection: close` が付与されて書き込み後にループを終了します。
3. **リクエストの読み取り** — アクティブなフェーズデッドライン（最初のリクエストでは `header_deadline_ms`、後続の keep-alive リクエストの最初のバイト受信前では `idle_deadline_ms` とし、最初のバイト受信時に `header_deadline_ms` へ切り替え）を伴う `read_until` でバイト列を蓄積し、`HttpParser` に供給して `ParseProgress.Done { consumed, body_len, body_start }` または `ParseProgress.Error` を得ます。`max_request_size` を超過すると `413`（`ConnError.TooLarge`）を返し、デッドラインを超過すると `408`（`ConnError.ReadTimeout`）を返します。
4. **滞在時間スタンプ** — 下流の CoDel アドミッションレイヤーがキュー時間を計算できるように、`x-weft-submitted-at`（ミリ秒）を記録します。クライアントから送信された値はインジェクションの試みを検出するため `x-weft-submitted-at-client` として保持されます。
5. **ボディの読み取り** — `body_deadline_ms` の下で content-length またはチャンク形式を読み取ります。ハード上限は `max_request_size` です。上限超過のボディには `413`（`ConnError.TooLarge`）、不正なチャンクには `400`（`ConnError.Parse`）、ボディタイムアウトには `408`（`ConnError.ReadTimeout`）を返します。
6. `try ... recover` パニックフェンス内での `app.handle(request)` への**ディスパッチ**。ハンドラのエラーは `IntoResponse` を通じてレンダリングされ、ハンドラのパニックはパニックペイロードを出力せずに `Connection: close` 付きの汎用 `500 Internal Server Error` を返します。
7. HTTP バージョン、リクエストの `Connection` ヘッダ、サーバー設定、パニックリカバリ、およびドレイン状態に基づき、レスポンスに `Connection: keep-alive` または `Connection: close` を**付与**します。
8. **レスポンスの書き込み** — レスポンスフレームを `List<Byte>` へシリアライズし、`stream.write_frame(out).await` で送信します。I/O エラー時は `Result.Err(ConnError.IoFailed(e))` を返します。
9. **ループまたはリターン** — `KeepAlive.Continue` は接続を維持し、`KeepAlive.Close` は `Result.Ok(())` で正常終了します。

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

入力のチャンクデコードは `core.net.http_parser` の `ChunkedDecoder` を経由します。デコーダには蓄積されたバッファのスライスが供給され、次の `ChunkProgress` バリアントを出力します。

- 各チャンクのペイロードに対して `ChunkOutput { consumed, data_start, data_len }`（接続は `data_len` バイトをボディ出力バッファに追記します）。
- 長さゼロのチャンクとトレーラ終端文字の後に `ChunkEnd { consumed }`。このカウントには最後の空行が含まれます。
- さらにバイトが必要な場合は `ChunkNeedMore`（接続はストリームから追加で読み取り、再供給します）。
- プロトコル違反時は `ChunkErr(error)` — 接続は 400 レスポンスを書き込み、`ConnError.Parse(error)` を返します。

デコードされたボディの総サイズに対するハード上限は `max_request_size` です。悪意あるクライアントやバグのあるクライアントがチャンクを無期限にストリーミングしてメモリを枯渇させることはできません。

サーバー側レスポンスは固定 content-length フレーミングを使用します。チャンク形式のレスポンスストリーミングは利用できません。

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

すべてのヘッダおよびボディの読み取りは、接続の `CancellationToken` とアクティブなフェーズデッドラインを指定して `read_until` を使用します。フローは以下の通りです。

1. `accept_loop` はリスナーレベルのトークンをスポーンされたタスクにクローンします。
2. `serve_http1` はループの各反復の先頭で `token.is_cancelled()` を確認します。
3. `read_until` の内部では、各ポーリングで `poll_transport_read` を呼び出す前に `token.throw_if_cancelled()` とフェーズデッドラインを確認します。
4. ハンドラの `await` ポイントでも、`provide CancellationToken = ...` を通じて伝播された同じトークンを観測できます。

シャットダウンが要求されると、アイドル中または読み取り中のすべての接続は次回のポーリング時、あるいは `idle_deadline_ms` / `header_deadline_ms` 以内にキャンセルを観測します。一方、アクティブな `write_frame` は、トランスポートが失敗するかハーフクローズされない限りレスポンスの送信を完了します。

## ステータス {#status}

- **実装**: keep-alive、チャンク入力のデコード、ヘッダ / ボディ / アイドルのデッドライン、ドレイン対応のクローズネゴシエーション、408 / 413 / 400 / 500 レスポンス、オプションの `BufferPool` および `ArenaPool` 配線、読み取り単位のキャンセル。
- **適合性**: `hello_world`、`slow_loris_pool_exhaustion`、および `graceful_shutdown` スイートでカバーされています。
- **制限事項**: チャンクレスポンス出力（サーバー側ストリーミング）、HTTP/1.1 パイプライン処理（単一接続上での複数リクエストのインフライト）、および HTTP アップグレードのサイドバンド処理（WebSocket アップグレードは独立した `WsRunner` で処理されます）。

## 関連ドキュメント {#related-documentation}

- [Listener](./listener)
- [Transport](./transport)
- [TLS](../tls/)
