---
sidebar_position: 4
title: "ルータ — 基数木ディスパッチャ"
description: "静的・パラメータ付き・ワイルドカードセグメント、プレフィックス除去を伴うサブルータのネスト、フォールバックハンドラ、およびミドルウェアラッピングを備えた基数木 HTTP ルーティング。"
status: partial
status_detail: "core-tests/net/weft/router はインタプリタ下で通過し、静的ルート、:param および *wildcard キャプチャ、HTTP メソッドの判別、ネスト、およびフォールバックをカバーしています。ネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "de30b8963b056c93"
slug: "/ja/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

`Router` は基数木（radix tree）上で HTTP メソッドとパスセグメントによって着信 HTTP リクエストをマッチングします。`Router` は `Handler` を実装しているため、ルートの `WeftApp` ハンドラとして機能したり、`.nest()` を介して親ルータに合成したり、`ServiceBuilder` を介してミドルウェアでラップしたりできます。

## クイックスタート {#quick-start}

ルートの `Router` を組み立て、パスプレフィックスの下にバージョニングされたサブルータをネストします：

```verum
mount core.net.weft.router.{Router};

fn main() {
    let api_v1 = Router.new();
    let app = Router.new().nest("/api/v1", api_v1);
    let _r = app;
    print("weft router ok\n");
}
```

## パスパターンと優先順位 {#path-patterns-and-precedence}

| セグメント構文 | 一致対象 | 内部表現（プライベート `Segment`） |
| --- | --- | --- |
| `/literal` | リテラルセグメント `"literal"` との完全一致 | `Segment.Static(Text)` |
| `/:name` | 任意の単一の非空セグメント、`req.path_params["name"]` に格納 | `Segment.Param(Text)` |
| `/*name` | 末尾のパス部分（1 つ以上のセグメント） | `Segment.Wildcard(Text)` |

- ワイルドカードセグメント（`*name`）はパターンの**最後の**セグメントでなければなりません。途中にワイルドカードを配置すると、ルート登録時にパニックします。
- 静的セグメントは `:param` セグメントより優先され、`:param` は `*wildcard` セグメントより優先されます。

`Router.route` は `Handler`（`core.net.weft.handler.Handler`）を実装する任意の型を受け入れます：

```verum
mount core.net.http.{Method};
mount core.net.weft.router.{Router};

fn build_routes() -> Router {
    Router.new()
        .route("/users",        Method.Get, ListUsersHandler {})    // 完全一致
        .route("/users/:id",    Method.Get, GetUserHandler {})      // パラメータ
        .route("/users/admin",  Method.Get, GetAdminHandler {})     // 完全一致は :id に勝つ
        .route("/static/*path", Method.Get, ServeStaticHandler {})  // ワイルドカード末尾
}
```

`/users/admin` は `GetUserHandler` ではなく `GetAdminHandler` にディスパッチされます。

## メソッド対応ディスパッチ {#method-aware-dispatch}

```verum
implement Router {
    public fn new() -> Router;

    public fn route<H: Handler + 'static>(
        mut self, pattern: Text, method: Method, handler: H,
    ) -> Router;

    public fn get<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn post<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn put<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn delete<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn patch<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;

    public async fn dispatch(&self, mut req: WeftRequest) -> Result<Response, WeftError>;
}
```

- 5 つの短縮メソッドは `.route(pattern, Method.<X>, handler)` に直接転送します。`Head`、`Options`、`Trace`、または `Connect` には `.route(...)` を使用してください。
- 同じ `(pattern, method)` に対して 2 つ目のハンドラを登録すると、以前のエントリが置き換わります。
- パスがその HTTP メソッドに対するどのハンドラとも一致しないリクエストは、ネストされたルータへ、さらに `.fallback(...)` へとフォールスルーします。一致もフォールバックもない場合、ディスパッチは `WeftError.RouteNotFound`（HTTP 404）を返します。
- `IntoResponse` を実装するカスタムエラーを返すハンドラは `into_route_result` 経由でルータ境界にてレスポンスを描画する一方、`WeftError` バリアント（`WeftError.Timeout` など）は外側のミドルウェアが分類できるよう `Result.Err(WeftError)` として伝播します。

:::note{title="macOS ネイティブディスパッチに関する注記"}
macOS 上では、カスタム `IntoResponse` エラーを返す複数の異なるハンドラを登録してディスパッチするネイティブ AOT バイナリが現在セグメンテーションフォールトに遭遇する場合があります。インタプリタはこれらのディスパッチを問題なく実行します。
:::

## サブルータのネスト（`.nest()`） {#nesting-sub-routers-nest}

```verum
public fn nest(mut self, prefix: Text, inner: Router) -> Router;
```

`.nest(prefix, inner)` は別の **`Router`** を `prefix` の下にマウントし、`inner` へディスパッチする前に `req.path` から `prefix` を取り除きます。

```verum
mount core.net.weft.router.{Router};

fn build_versioned_api() -> Router {
    let api_v1 = Router.new()
        .get("/users",  list_users_v1)
        .post("/users", create_user_v1);

    let api_v2 = Router.new()
        .get("/users",  list_users_v2)
        .post("/users", create_user_v2);

    Router.new()
        .nest("/api/v1", api_v1)
        .nest("/api/v2", api_v2)
        .fallback(static_fallback)
}
```

- `prefix` は `/` で始まる必要があります。`/api/v1/` のような末尾のスラッシュは登録時に `/api/v1` に正規化されます。
- ディスパッチ順序は、まずメインの基数木、次に登録順のネストされたルータ（最初に一致したプレフィックスが採用されます）、最後に `.fallback(...)` です。

## フォールバックハンドラ（`.fallback()`） {#fallback-handlers-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router;
```

メインツリーにもネストされたどのルータにも一致しなかった場合に呼び出されるキャッチオールハンドラを登録します。フォールバックがない場合、一致しないリクエストは `WeftError.RouteNotFound` を返します。

## ミドルウェアレイヤーの接続 {#attaching-middleware-layers}

ミドルウェアレイヤーは `Router` 上のメソッドではなく、`ServiceBuilder` を通じて（各レイヤーを参照 `&L` で渡して）接続します。

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.tracing.{TracingLayer};
mount core.net.weft.timeout.{TimeoutLayer};
mount core.net.weft.backpressure.{RateLimitLayer};

fn build_app() {
    let router = Router.new()
        .get("/", index);

    let tracing = TracingLayer.new();
    let timeout = TimeoutLayer.ms(5_000);
    let rate_limit = RateLimitLayer.new(1_000, 100);

    let _app = ServiceBuilder.new(router)
        .layer(&tracing)
        .layer(&timeout)
        .layer(&rate_limit)
        .build();
}
```

### サブツリーへのミドルウェアのスコープ限定 {#scoping-middleware-to-a-sub-tree}

`Router.nest(prefix, inner)` は（任意のラップ済み `Handler` ではなく）`inner: Router` を要求するため、ルートスコープのミドルウェアを接続するには、サブルータに登録する前に個別のハンドラをラップするか、ルータ全体にレイヤーを適用してミドルウェアレイヤー内でパスを確認してください。

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer};
mount core.net.weft.tracing.{TracingLayer};

fn build_scoped_app<P: core.net.weft.spiffe.TrustBundleProvider + Send + Sync + 'static>(bundles: P) {
    let auth = SpiffeAuthLayer.jwt(bundles);

    // 管理ハンドラを直接ラップし、管理用 Router 内にマウントする。
    let protected_dashboard = ServiceBuilder.new(AdminDashboardHandler)
        .layer(&auth)
        .build();

    let admin_router = Router.new()
        .get("/dashboard", protected_dashboard);

    let routes = Router.new()
        .nest("/admin", admin_router)
        .nest("/api", public_api_router());

    let tracing = TracingLayer.new();
    let _app = ServiceBuilder.new(routes)
        .layer(&tracing)
        .build();
}
```

## 直接マッチング（`match_request`） {#direct-matching-matchrequest}

```verum
public fn match_request(&self, req: &mut WeftRequest) -> Maybe<&RouteHandler>;
```

一致時に `req.path_params` を設定し、登録された `RouteHandler`（その `Handler.handle` は `Result<Response, WeftError>` を返す）を借用します。

## キャプチャされたパスパラメータの検証 {#validating-captured-path-parameters}

ハンドラは `req: WeftRequest` を受け取り、`req.path_param(...)` / `core.net.weft.handler.{path_text, path_int}` または [`core.net.weft.refined_routes`](./refined_routes) の述語検査付きエクストラクタ `refined_path_int` と `refined_path_text` を使用してパスキャプチャを明示的に検証します。無効なパラメータは `ExtractRejection` を返し、HTTP `400 Bad Request` として描画されます。

## 関連項目 {#see-also}

- [Handler と FromRequest エクストラクタ](./handler)
- [パスパラメータの検証（`refined_routes`）](./refined_routes)
- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
