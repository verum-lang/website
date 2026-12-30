---
sidebar_position: 8
title: "Connection — HTTP/1.1 パイプライン"
description: "チャンク入力のデコード、フェーズデッドライン、ペイロードサイズ上限、ドレイン対応の connection-close ネゴシエーション、およびすべての読み取りにおけるキャンセルを備えた、接続単位の HTTP/1.1 keep-alive ループ。"
status: partial
status_detail: "core-tests/net/weft/connection はインタプリタ下で通過し、ConnectionConfig のデフォルト値／クローンおよび ConnError バリアントをカバーしています。エンドツーエンドの HTTP/1.1 サービングおよびネイティブ AOT パリティには個別の検証が必要です。"
locale: "ja"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "c5329aaaa3d7f25d"
slug: "/ja/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

接続単位の HTTP/1.1 パイプラインです。1 つのスポーンされたタスクが、リクエストの到着中は単一の `WeftTransport` ストリーム（プレーン TCP、TLS でラップされた TCP、またはカスタムトランスポート）を keep-alive ループで駆動し、クライアントのクローズ、リスナーのドレイン、デッドラインの経過、またはキャンセルトークンの発火によって終了します。

ソース: `core/net/weft/connection.vr`。

## クイックスタート {#quick-start}

標準の上限とフェーズデッドラインを使用して、接続単位の HTTP/1.1 設定を作成します：

```verum
mount core.net.weft.connection.{ConnectionConfig};

fn main() {
    let mut cfg = ConnectionConfig.default();
    assert_eq(cfg.max_request_size, 1_048_576);
    assert_eq(cfg.header_deadline_ms, 5_000);
    cfg.header_deadline_ms = 2_500;
    assert_eq(cfg.header_deadline_ms, 2_500);
    print(f"weft connection config ok: header_deadline_ms={cfg.header_deadline_ms}\n");
}
```

## API サマリー {#api-summary}

| シンボル | 役割 | 主な振る舞い |
|---|---|---|
| `ConnectionConfig` | 接続単位の上限とデッドライン | `default()` は最大リクエスト 1 MiB、読み取りバッファ 16 KiB、keep-alive 有効、ヘッダ 5 秒 / ボディ 30 秒 / アイドル 60 秒デッドラインを設定し、`with_pool` と `with_arena_pool` でプール済みスラブ／アリーナを選択できます。 |
| `serve_http1<T, S>(...)` | HTTP/1.1 keep-alive パイプラインループ | 各ターンで `CancellationToken` とリスナーの `draining` フラグを確認し、フェーズデッドラインを強制し、`x-weft-submitted-at` を付与して `Handler` を呼び出します。 |
| `ConnError` | 型付き接続エラー ADT | `Cancelled`、`ReadTimeout`（`408`）、`TooLarge`（`413`）、不正なワイヤ構文（`Parse`）、およびトランスポート I/O エラーを区別し、`Display`、`Debug`、`PartialEq`、`Eq` を実装します。 |

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    public max_request_size: Int,           // デフォルト 1 MiB
    public read_buffer_capacity: Int,       // デフォルト 16 KiB
    public keep_alive: Bool,                // デフォルト true
    public header_deadline_ms: Int,         // デフォルト 5_000（0 で無効）
    public body_deadline_ms: Int,           // デフォルト 30_000（0 で無効）
    public idle_deadline_ms: Int,           // デフォルト 60_000（0 で無効）
    pool: Maybe<Shared<BufferPool>>,        // プライベート; デフォルト Maybe.None
    arena_pool: Maybe<Shared<ArenaPool>>,   // プライベート; デフォルト Maybe.None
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

`ConnectionConfig` は `Clone` を実装しています。アプリケーションレベルの上書き設定は `WeftApp.with_connection_config(cfg)` を通じて渡されます（`ListenerConfig.connection` はプライベートであり、`ListenerConfig.with_connection_config` は `public(in core.net.weft)` です）。`with_pool` を選択するとメッセージごとに `BufferHandle` スロットを 1 つリースして受信読み取りをそのスラブへミラーリングします。`with_arena_pool` を選択すると、ドロップ時にアリーナがリセットされるリクエスト単位の `ArenaLease` をリースします。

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
3. **リクエストの読み取り** — アクティブなフェーズデッドライン（最初のリクエストでは `header_deadline_ms`、後続の keep-alive リクエストの最初のバイト受信前では `idle_deadline_ms` とし、最初のバイト受信時に `header_deadline_ms` へ切り替え）を伴う `read_until` でバイト列を蓄積し、`HttpParser` に供給して `ParseProgress.Done { consumed, body_len, body_start }` または `ParseProgress.Error` を得ます（ヘッダパースエラーは `400` レスポンスを書き込まずに直接 `ConnError.Parse(e)` を返します）。`max_request_size` を超過すると `413`（`ConnError.TooLarge`）を返し、デッドラインを超過すると `408`（`ConnError.ReadTimeout`）を返します。
4. **滞在時間スタンプ** — 下流の CoDel アドミッションレイヤーがキュー時間を計算できるように、`x-weft-submitted-at`（ミリ秒）を記録します。クライアントから送信された値はインジェクションの試みを検出するため `x-weft-submitted-at-client` として保持されます。
5. **ボディの読み取り** — `body_deadline_ms` の下で content-length またはチャンク形式を読み取ります。ハード上限は `max_request_size` です。上限超過のボディには `413`（`ConnError.TooLarge`）、不正なチャンクには `400`（`ConnError.Parse`）、ボディタイムアウトには `408`（`ConnError.ReadTimeout`）を返します。
6. `try ... recover` パニックフェンス内での `app.handle(request)` への**ディスパッチ**。ハンドラのエラーは `IntoResponse` を通じてレンダリングされ、ハンドラのパニックはパニックペイロードを出力せずに `Connection: close` 付きの汎用 `500 Internal Server Error` を返します。
7. HTTP バージョン、リクエストの `Connection` ヘッダ、サーバー設定、パニックリカバリ、およびドレイン状態に基づき、レスポンスに `Connection: keep-alive` または `Connection: close` を**付与**します。
8. **レスポンスの書き込み** — レスポンスフレームを `List<Byte>` へシリアライズし、`stream.write_frame(out).await` で送信します。I/O エラー時は `Result.Err(ConnError.IoFailed(e))` を返します。
9. **ループまたはリターン** — 内部の keep-alive 判定により、次のリクエストへ継続するか、`Result.Ok(())` で正常終了します。

## `ConnError` — 型付き接続ループエラー {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // Text ではなく型付きエラー
    | Parse(core.net.http_parser.HttpParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // slowloris 対策
    | HandlerError(WeftError);
```

`ConnError` は `Display`、`Debug`、`PartialEq`、および `Eq` を実装しています。これらのバリアントがワイヤバイトとしてクライアントに送られることはありません — ロギングおよびメトリクスのための内部的な分類です。エラーが表面化する時点では、ワイヤレスポンスはすでに書き込まれているか（あるいは書き込み不能であったか）のいずれかです。

## 滞在時間スタンピング {#sojourn-time-stamping}

このスタンプは、接続がリクエストの読み取りを開始した瞬間に記録されるミリ秒単位のタイムスタンプです。`CoDelLayer`（`core.net.weft.backpressure`）が `x-weft-submitted-at` を読み取り、リクエストの滞在時間として `now - stamp` を計算します。スライディングウィンドウ `interval_ms`（デフォルト `100` ms）にわたって観測された最小滞在時間が `target_ms`（デフォルト `5` ms）を超えると、CoDel はドロップモードに移行し、超過リクエストを `WeftError.Overloaded` で拒否します。

また、このスタンプはトレーシングにも有用です。accept からハンドラ開始までの経過時間により、中間レイヤーを計装することなくキューの深さを把握できます。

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

## 既知の制限事項 {#known-limitations}

- サーバー側レスポンスは固定の `Content-Length` フレーミングを使用します。`serve_http1` にはチャンク形式のレスポンスストリーミングは実装されていません。
- HTTP/1.1 リクエストパイプライン処理（単一 TCP ストリーム上での複数リクエストの同時インフライト）はサポートされていません。
- HTTP プロトコルアップグレード（WebSocket など）は、`serve_http1` からインプレースでアップグレードするのではなく、`WsServer` によって個別に処理されます。

## 関連ドキュメント {#related-documentation}

- [Listener](./listener)
- [Transport](./transport)
- [TLS](../tls/)
