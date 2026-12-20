---
title: HTTP サーバー
description: ルーティング、コンテキスト DI、グレースフルシャットダウン、ミドルウェア、TLS を備えた最小限の型付き HTTP サーバー。
locale: "ja"
canonicalId: "cookbook/http-server"
canonicalSha256: "012f72b190edea47"
slug: "/ja/docs/cookbook/http-server"
---

# HTTP サーバー {#http-server}

コンパクトでありながら実用的な HTTP サーバーの例です。型付きルート、コンテキストによる依存性注入、グレースフルシャットダウン、JSON レスポンス、そしてミドルウェアや TLS 向けのフックを備えています。基盤には [`stdlib/net`](/ja/docs/stdlib/net) を使用しています。

:::caution{title="バックエンドの対応状況"}

共有アトミックドレインフラグは、インタープリタおよびネイティブの受信側チェックによってカバーされています。ただし、これによってサーバーのライフサイクル全体が保証されるわけではありません。リクエスト処理、タイムアウト、キャンセル、リソースクリーンアップについては選択したバックエンドを通じて検証する必要があり、ネイティブガードのクリーンアップはまだ不完全です。[Listener](/ja/docs/stdlib/net/weft/listener) および [非同期バックエンドの対応状況](/ja/docs/stdlib/async) を参照してください。

:::


## 最小限の動作例 {#minimum-working-example}

```verum
mount core.net.tcp.*;
mount core.net.http.*;
mount core.io.*;
mount core.async.*;

async fn serve() using [Database, Logger, Network] {
    let listener = TcpListener.bind("0.0.0.0:8080").await?;
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            spawn handle(stream, peer);
        }
    }
    Result.Ok(())
}

async fn handle(mut stream: TcpStream, peer: SocketAddr)
    -> Result<(), Error>
    using [Database, Logger]
{
    let req = read_request(&mut stream).await?;
    Logger.info(f"{peer} {req.method} {req.path}");
    let resp = route(req).await.unwrap_or_else(error_response);
    write_response(&mut stream, &resp).await?;
    Result.Ok(())
}

fn error_response(e: Error) -> Response {
    // 500 のコンストラクタは `internal_server_error`、ボディビルダーは
    // `.with_body(..)` ではなく `.body(..)` です。
    Response.new(StatusCode.internal_server_error())
        .body(f"error: {e}".into_bytes())
}
```

`nursery` で accept ループを囲むことで、spawn されたすべてのハンドラが完了してから `serve` が戻るようになります。[cookbook/nursery](/ja/docs/cookbook/nursery) を参照してください。

## ルーティング {#routing}

```verum
async fn route(req: Request) -> Result<Response, Error>
    using [Database]
{
    match (req.method, req.path) {
        // 静的ルート。レスポンスビルダーは `Response` のメソッドではなく、
        // `core/net/weft/response_ext.vr` にある自由関数です。
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        // 動的ルート
        (Method.Get, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_get_user(id).await
        }

        (Method.Post, "/users") => handle_create_user(req).await,

        (Method.Delete, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_delete_user(id).await
        }

        _ => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

単純なルーティング以上の機能が必要な場合は、パスパラメータ、ミドルウェア、正規表現ルートをサポートするルーターライブラリ（例：`http_router` cog）を使用してください。

## タグ付きリテラルを使った JSON レスポンス {#json-responses-with-tagged-literals}

`find_user` はユーザー自身が用意するヘルパーです。`Database` コンテキストは意図的に小さく保たれており（`query`、`execute`、`begin`、`commit`、`rollback`、`is_connected`）、ドメイン固有のクエリはその上位層に実装します：

```verum
fn find_user(id: Int) -> Result<Maybe<User>, Text> using [Database] {
    let rows = Database.query("SELECT id, name, email FROM users WHERE id = $1",
                              [f"{id}"])?;
    Result.Ok(rows.first().map(User.from_row))
}
```

```verum
async fn handle_get_user(id: Int) -> Result<Response, Error>
    using [Database]
{
    match find_user(id)? {
        Maybe.Some(u) => {
            let body = json#"""
                {
                    "id":    ${u.id},
                    "name":  ${u.name},
                    "email": ${u.email}
                }
            """.into_bytes();
            Result.Ok(Response.new(StatusCode.ok())
                .header("content-type", "application/json")
                .body(body))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

`json#"""..."""` はインジェクション安全な展開によって `${…}` を埋め込みます。JSON バリデータは値の位置とキーの位置を区別して認識します。[language/tagged-literals](/ja/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals) を参照してください。

## リクエストのパース {#request-parsing}

### クエリパラメータ {#query-parameters}

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int())
    .unwrap_or(100);
```

### JSON ボディ {#json-body}

```verum
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_text, resp_json, resp_bad_request};
mount core.encoding.json;

async fn handle_create_user(req: WeftRequest) -> Result<Response, Error>
    using [Database]
{
    // サーバーリクエストはボディをフィールドとして保持します。`read_body()` や
    // `read_body_limited(n)` はないため、長さを自分で確認してください。
    let body = req.body_bytes();
    if body.len() > 1024 * 64 {
        return Result.Ok(resp_bad_request());
    }
    // `json.parse` は TEXT を受け取ります。バイト列用のエントリポイントは `json.decode_bytes` です。
    // どちらも `JsonValue` を返します — レスポンス側に 1 回の呼び出しで済む型付きエンコードが
    // ないのと同様に、このパスでも 1 回の呼び出しによる型付きデコードはないため、
    // 値から必要なフィールドを読み取ってください。
    let doc = json.decode_bytes(body)?;
    let payload = CreateUserRequest.from_json(&doc)?;   // ユーザー定義のヘルパー
    let user = create_user(&payload)?;      // Database.execute を使うユーザー定義のヘルパー
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
@derive(Deserialize)
type CreateUserRequest is {
    name:  Text { !self.is_empty() && self.len() <= 128 },
    email: EmailAddr,
};
```

:::note{title="このページにあった 4 つの名前は実在せず、特に JSON に関する変更はコードに影響します"}
すべて `core/` と照合して修正済みです：

* **`Response.json(value)` は存在せず、レコードを自動的にシリアライズする仕組みもありません。** `resp_json(body: Text)` はすでに構築された JSON **テキスト**を受け取り、Content-Type を設定するだけの関数です。`JsonValue` を構築して `json.stringify` を呼び出してください（`core/encoding/json.vr`）。レスポンスパスに `@derive(Serialize)` の自動変換はありません。これが記述するコードを最も大きく変える修正点です。
* `Response.with_body(..)` はメソッドではありません。ビルダーは自由関数として提供されています：`resp_status`、`resp_ok`、`resp_text`、`resp_json`、`resp_not_found`、`resp_bad_request`、`resp_internal_error`、`resp_with_header`、`resp_with_body_text`、`resp_with_body_bytes`。
* `.into_ok()` はどこにも存在しません。`Result.Ok(..)` と記述してください。
* `req.read_body_limited(n)` は存在しません。ボディを読み取って長さを自分で確認してください。

各例では以下の API 綴りを使用しています：

* **`req.uri` は存在しません。** サーバーハンドラが受け取るのは `WeftRequest` であり、そのフィールドは `method`、`path`、`raw_query`、`headers`、`body`、`path_params`、`peer_addr` です。そのため `req.uri.path()` は `req.path` となり、`req.uri.query_param(..)` はリクエスト自身のメソッドである `req.query_param(&..)` となります。
* **`req.read_body()` も存在しません。** ボディはフィールドであり、`req.body_bytes()` と `req.body_text()` で読み取ります。
* **`StatusCode.internal_error()` は `internal_server_error()` です。** 名前付きコンストラクタは `ok`、`created`、`no_content`、`bad_request`、`unauthorized`、`forbidden`、`not_found`、`internal_server_error` です。
* **`Response` のビルダーメソッドは `.header(name, value)` と `.body(bytes)` です。** `with_` プレフィックスは、レスポンスを第 1 引数に取る自由関数 `resp_with_*` の方に付きます。

`StatusCode.ok()`、`Method.Get`、`json.parse`、および `@derive(Deserialize)` は実在し、変更はありません。
:::

:::danger{title="レスポンスの 2 つ目のヘッダは Tier 0 で維持されません"}
実測済みで、境界は明確です。1 つ目のヘッダまでは動作します：

```verum
Response.new(StatusCode.ok()).header("a", "1")              // 問題なし
Response.new(StatusCode.ok()).header("a", "1").header("b", "2")
// Null pointer dereference: op=opcode 0x63 at Headers.set (pc=24)
```

`Headers.set` は push の前に `self.entries.retain(…)` で既存エントリを削除しますが、空でないリストに対する `List.retain` がそのオペコードで異常終了します（標準ライブラリの型を含まない 12 行のユーザーレコードに `List` フィールドを持たせるだけで再現します）。空のリストに対してはループ本体が一度も実行されないため、1 つ目のヘッダだけは通ります。

これは自由関数ビルダーにも影響します。`resp_with_header`、`resp_with_body_text`、`resp_with_body_bytes` はいずれも `set` に到達し、ボディ系の関数は `content-length` も書き込むため、それ自体が 2 回目の書き込みとなります。`Headers.append`（push のみを行う）は動作し、`headers.get` / `get_all` による読み取りも動作します。

`Response.header` 自体は修正済みです。以前は存在しない `Headers.insert` を呼び出して、マップの候補一覧を伴うパニックを起こしていました。
:::

`name` の篩型はデシリアライズ時に検証されるため、空の名前や長すぎる名前を含むボディはハンドラに到達する前に拒否されます。

### ヘッダの読み取り {#header-reading}

```verum
let ua = req.headers.get("user-agent").unwrap_or("unknown");
let auth = req.headers.get("authorization")
    .and_then(|h| h.strip_prefix("Bearer "))
    .ok_or(Error.Unauthorized)?;
```

## グレースフルシャットダウン {#graceful-shutdown}

Linux と macOS では、accept ループの実行中にサーバーが SIGINT または SIGTERM を待機できます。SIGHUP に「設定の再読み込み」という意味を持たせ続けたい場合は、これら 2 つのシグナルを明示的に選択してください。

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

accept ループと並行して `server_stop_signal()` を実行します。`Ok(signal)` を受け取ったら、サーバーの `GracefulShutdown` コントローラ上で `shutdown.initiate()` を呼び出し、新しい接続の受け入れを停止します。`Err(error)` はシグナル監視の失敗として処理してください。各接続の `shutdown.track()` ガードをハンドラが終了するまで生存させ、その後戻る前に `shutdown.wait_drained(timeout)` を await します。[シグナル購読リファレンス](../stdlib/signal.md)を参照してください。

## バックプレッシャー {#backpressure}

`Semaphore` を用いて同時接続数に上限を設けます：

```verum
let sem = Semaphore.new(1000);

nursery {
    loop {
        let (stream, peer) = listener.accept_async().await?;
        let permit = sem.acquire().await;      // 満杯のときはブロック
        spawn async move {
            handle(stream, peer).await
                .unwrap_or_else(log_error);
            drop(permit);
        };
    }
}
```

スロット数を 1000 にすると、1001 番目のリクエストはセマフォがパーミットを解放するまで TCP の `SYN` バックログで待機します。

## ミドルウェア {#middleware}

シンプルなミドルウェアチェーンのパターン：

```verum
type Middleware is fn(Request, Next) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

type Next is fn(Request) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

async fn with_logging(req: Request, next: Next) -> Result<Response, Error>
    using [Logger]
{
    let start = Clock.now();
    let resp = next(req.clone()).await;
    let elapsed = Clock.now() - start;

    match &resp {
        Result.Ok(r)  => Logger.info(f"{req.method} {req.path} {r.status} {elapsed}"),
        Result.Err(e) => Logger.error(f"{req.method} {req.path} error: {e}"),
    }
    resp
}

async fn with_auth(req: Request, next: Next) -> Result<Response, Error> {
    let auth = req.headers.get("authorization")
        .ok_or(Error.Unauthorized)?;
    if !validate_token(auth) {
        return Result.Ok(Response.new(StatusCode.unauthorized()));
    }
    next(req).await
}
```

ミドルウェアのリストをコアハンドラの周囲に畳み込んで（fold）合成します：

```verum
let middlewares = List.from([with_logging, with_auth]);
let handler = middlewares.iter().rfold(
    route as Next,
    |inner, mw| Next.from(move |req| mw(req, inner.clone())),
);
```

Verum では（Rust の `Vec<T>` ではなく）`List<T>` を使用し、`vec!` マクロではなく `List.from([...])` や `[a, b, c]` リテラルでリストを構築します。

## TLS {#tls}

`TlsListener` や `TlsConfig.new()` は存在しません。サーバー側の設定には `TlsConfig.server()`、ソケット側には `TlsAcceptor` を使用し、アイデンティティはパスではなくパース済みの値として渡します：

```verum
mount core.net.tls.{TlsConfig, TlsAcceptor};
mount core.security.x509.credential.{Certificate, PrivateKey};

let cert = Certificate.from_pem(&fs.read_text("/etc/tls/cert.pem").await?)?;
let key  = PrivateKey.from_pem(&fs.read_text("/etc/tls/key.pem").await?)?;

let tls_config = TlsConfig.server()
    .with_identity(cert, key)
    .with_alpn(["h2", "http/1.1"]);

let acceptor = TlsAcceptor.from_config(tls_config);
```

`with_cert_file` / `with_key_file` / `with_alpn_protocols` は存在しません。実際のメソッド名は `with_identity` と `with_alpn` であり、設定にはさらに `with_min_version` / `with_max_version` / `with_verify_mode` も備わっています。

ループの残りの部分は同じです。`acceptor.accept(stream)` は同じ読み書きインターフェースを実装した `TlsStream` を返します。

## テスト {#tests}

```verum
@test
async fn test_health_endpoint() {
    let mock_db = MockDatabase.empty();
    let mock_log = NullLogger.new();

    provide Database = mock_db,
            Logger = mock_log {
        let req = Request.new(Method.Get, "/health");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
        assert_eq(resp.body, b"OK\n");
    }
}

@test
async fn test_user_not_found() {
    let mock_db = MockDatabase.empty();
    provide Database = mock_db,
            Logger = NullLogger.new() {
        let req = Request.new(Method.Get, "/users/999");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 404);
    }
}
```

## 本番運用チェックリスト {#production-checklist}

| 関心事                       | 対応方法                                           |
|------------------------------|----------------------------------------------------|
| **バックプレッシャー**       | `Semaphore.new(max_connections)`。                 |
| **読み取り制限**             | ハンドラ内で `req.body_bytes().len()` を確認する — `read_body_limited` は存在しません。 |
| **タイムアウト**             | IO を `timeout(30.secs(), req.parse())` で囲む。   |
| **グレースフルシャットダウン** | SIGINT → accept 停止 → nursery をドレイン。       |
| **TLS**                      | `TlsAcceptor.from_config(TlsConfig.server()…)`。   |
| **CORS**                     | `Access-Control-*` ヘッダを設定するミドルウェア。   |
| **メトリクス**               | すべてのハンドラをラップし `Metrics.observe(...)` を発行。 |
| **ロギング**                 | 構造化ログ — リクエスト ID 付きの `Logger.info(f"...")`。 |
| **認証**                     | ミドルウェア — ルーティング前に検証。               |
| **レート制限**               | [cookbook/resilience](/ja/docs/cookbook/resilience) の `RateLimiter`。 |

## 関連項目 {#see-also}

- **[`stdlib/net`](/ja/docs/stdlib/net)** — `Request`、`Response`、`TcpStream`、`TlsAcceptor`、`TlsStream`。
- **[Nursery](/ja/docs/cookbook/nursery)** — 構造化されたシャットダウン。
- **[レジリエンス](/ja/docs/cookbook/resilience)** — リトライ、サーキットブレーカ、レートリミッタ。
- **[TCP](/ja/docs/cookbook/tcp)** — 下位のソケット層。
- **[タグ付きリテラル](/ja/docs/language/tagged-literals)** — `json#`、`url#`、`d#`。
- **[HTTP クライアント](/ja/docs/cookbook/http-client)** — クライアント側の実装。
- **[tutorials/http-service](/ja/docs/tutorials/http-service)** — 実用サービスのステップバイステップ構築ガイド。
