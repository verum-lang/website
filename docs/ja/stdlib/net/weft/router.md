---
sidebar_position: 4
title: "ルータ — 基数木ディスパッチャ"
description: "基数木による O(k) パスマッチング。静的 / パラメータ / ワイルドカードセグメント。プレフィックス除去を伴うサブルータのネスト。メソッド対応ディスパッチ。SMT によって検証された篩型パラメータの単調性。"
locale: "ja"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "866282ccd5c454aa"
slug: "/ja/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

ルータは HTTP メソッドとパスセグメントによって各リクエストをマッチングします。ルータ自身が `Handler` を実装しているため、`.nest()` を介して別のルータの内部に合成したり、`.layer()` でラップしたり、ルートの `WeftApp` ハンドラとして機能させたりできます。

ソース: `core/net/weft/router.vr`。

## パスパターン {#path-patterns}

3種類のセグメントがあります。

| 形式 | 一致対象 | 格納形式 |
|---|---|---|
| `/literal` | `"literal"` への完全一致 | `Segment.Static(Text)` |
| `/:name` | 任意の単一セグメント | `Segment.Param(Text)` |
| `/*name` | 末尾（1つ以上のセグメント） | `Segment.Wildcard(Text)` |

ワイルドカードはパターンの**最後の**セグメントでなければなりません。途中にワイルドカードを配置すると、コンパイル時の `Router.route` パニックになります。

静的セグメントは `:param` より優先され、`:param` は `*wildcard` より優先されます。静的セグメント内では最長の完全一致が優先されます。これが標準的な基数木による曖昧性解消です。

```verum
let app = Router.new()
    .route("/users",          Method.Get, list_users)        // 完全一致
    .route("/users/:id",      Method.Get, get_user)          // パラメータ
    .route("/users/admin",    Method.Get, get_admin_user)    // 完全一致が優先
    .route("/static/*path",   Method.Get, serve_static);     // ワイルドカード
```

`/users/admin` は `get_user(/users/:id)` ではなく `get_admin_user` に一致します。

## メソッド対応ディスパッチ {#method-aware-dispatch}

```verum
implement Router {
    public fn route<H: Handler + 'static>(
        mut self, pattern: Text, method: Method, handler: H,
    ) -> Router

    public fn get<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn post<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn put<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn delete<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn patch<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
}
```

5つのメソッドショートカットは `.route(pattern, Method.X, handler)` の糖衣構文です。条件付き `PUT` や `OPTIONS` を処理するには、`.route` を直接使用してください。

既存のメソッドとパスに対してハンドラを登録すると、そのエントリが置き換えられます。一致するメソッドのエントリがないリクエストは、ネストされたルータおよび設定されたフォールバックへと進みます。一致もフォールバックもない場合、ディスパッチは `WeftError.RouteNotFound` を返します。

ハンドラは `IntoResponse` を実装する独自のエラー型を返すことができます。デフォルトでは、ルータはその実装によって生成されたレスポンス（ステータスおよびボディを含む）を返します。`WeftError.Timeout` を返すハンドラは、ディスパッチ呼び出し元のためにそのエラーを保持します。macOS では、そのようなハンドラを複数登録してディスパッチするネイティブプログラムがセグメンテーション違反で終了する場合があります。インタプリタは個別のレスポンスを返します。

## ネスト — `.nest()` {#nesting-nest}

```verum
let api_v1 = Router.new()
    .get("/users",      list_users_v1)
    .post("/users",     create_user_v1);

let api_v2 = Router.new()
    .get("/users",      list_users_v2)
    .post("/users",     create_user_v2);

let app = Router.new()
    .nest("/api/v1", api_v1)
    .nest("/api/v2", api_v2)
    .fallback(static_fallback);
```

パスプレフィックスは内部ルータがリクエストを受け取る前に**除去**されます。したがって `list_users_v1` にはパスが `/users` として見え、内部パターンと一致します。

ネストの登録順序は重要です。一致した**最初の**ネストプレフィックスが優先されます。最初にメインツリーがチェックされ、ネストされたルータはメインで不一致の場合にのみ実行されます。最後にどのツリーにも一致しない場合、`.fallback` が実行されます。

ネストされたプレフィックスは次の条件を満たす必要があります。

- `/` で始まること、
- `/` で終わらないこと（特別なケースであるルート `/` を除く）。

`/api/v1/` は登録時に `/api/v1` に正規化されます。

## フォールバック — `.fallback()` {#fallback-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router
```

どのルートにも一致しない場合のキャッチオールです。典型的な使用例は次のとおりです。

```verum
let app = Router.new()
    .get("/", index)
    .nest("/api", api_router)
    .fallback(serve_static);  // 最終手段: 静的ファイルの配信を試みる
```

`.fallback` がない場合、一致しないリクエストは `WeftError.RouteNotFound` を受け取り、404 Not Found としてレンダリングされます。

## レイヤーのアタッチ {#layer-attachment}

Router 自体が `Handler` であるため、次のように合成できます。

```verum
// `layer` は `Router` ではなく `ServiceBuilder` に属します — ルータが
// 最内部のサービスであり、ビルダーがそれをラップします。`core/net/weft/service.vr`
// (`ServiceBuilder.new / layer / build`) および `core/net/weft/timeout.vr` の
// 動作例で確認済みです。
let router = Router.new()
    .get("/", index);

let app = ServiceBuilder.new(router)
    .layer(TracingLayer.new())     // 最も外側が先; ルータ全体をラップ
    .layer(TimeoutLayer.ms(5000))
    .layer(RateLimitLayer.new(1000, 100))    // rps, burst
    .build();
```

**個別のサブルータに対して**レイヤーを適用することもできます。

```verum
let admin_router = Router.new()
    .get("/dashboard", admin_dashboard);

let admin = ServiceBuilder.new(admin_router)
    // `jwt` または `mtls` を使用; `admin_only` は存在しません —
    // スコープの限定はレイヤーではなく下の `nest` で行います。
    .layer(SpiffeAuthLayer.jwt(admin_secret()))
    .build();

let routes = Router.new()
    .nest("/admin", admin)        // 認証は /admin/* にのみ適用
    .nest("/api", public_api);

let app = ServiceBuilder.new(routes)
    .layer(TracingLayer.new())    // トレーシングはすべてに適用
    .build();
```

## `match_request` — 直接マッチング API {#matchrequest-direct-matching-api}

```verum
public fn match_request(&self, req: &mut WeftRequest)
    -> Maybe<&RouteHandler>
```

マッチングに成功すると `req.path_params` が設定され、ルータに登録された `RouteHandler` を借用します。その `Handler.handle` メソッドは `Result<Response, WeftError>` を返します。

## 篩型ルート {#refinement-typed-routes}

目玉となる機能です。ルートはそのパラメータに型レベルの制約を宣言でき、コンパイラは型チェック時にハンドラシグネチャが URL パターンと互換性があることを証明します。

```verum
type ValidApiVersion is Text where |s| {
    s == "v1" || s == "v2" || s == "v3"
};

type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // SMT はすでに以下を証明済みです: version は v1/v2/v3 のいずれか、
    // id は [1, 10^9] の範囲内。防御的チェックは証明可能に不要です。
}

let app = Router.new()
    .route("/api/:version/users/:id", Method.Get, get_user);
```

`ValidApiVersion` を更新して `"v4"` を追加し忘れた場合、ルート `/api/v4/users/42` は 400（篩違反）を返します。`/api/:version/users/:id` に対して `PathParam<DifferentRefinement>` を期待するハンドラを登録すると、コンパイラは SMT によって導出された反例とともに登録を拒否します。

これが**単調篩合成（monotonic refinement composition）**ルールです。

1. **狭小化（Narrowing）**: ハンドラパラメータ `P` は、`Q ⊆ P`（SMT が含意を証明）である場合にのみエクストラクタ値 `Q` を受け入れます。
2. **広域化（Widening）**: 明示的な `refinement_cast` なしでは禁止されています（レガシー相互運用向けのまれなケース）。
3. **チェーン**: エクストラクタ → ミドルウェアによる狭小化 → ハンドラパラメータ — SMT がチェーンを走査します。
4. **SMT バジェット**: 各証明義務には `@verify` タイムアウトがあります（デフォルトは `static` モードで 200 ms、`fast` モードで 20 ms、`thorough` モードで 5 s）。
5. **キャッシュ**: 結果はメモ化されるため、繰り返しビルドでは証明が再利用されます。

言語の篩システムとルータの橋渡しについては [refined_routes](./refined_routes) を参照してください。

## コンパイル時決定木 {#compile-time-decision-tree}

将来の拡張として、ルータのパターンセットは `meta fn` を介してコンパイル時に静的決定木へと変換されます。その結果はジャンプテーブルへとコンパイルされる定数 `dispatch` 関数となり、実行時のハッシュマップ検索もリクエストごとのアロケーションもゼロになります。

```verum
@const
fn build_router(routes: List<RouteSpec>) -> CompiledRouter {
    // 曖昧性について SMT チェック済み。出力は静的ディスパッチ木。
}

meta fn expand_router_macro(input: tt) -> TokenStream
    using [AstAccess, TypeInfo, CompileDiag]
{
    let routes = parse_route_list(input)?;
    verify_no_ambiguities(&routes)?;       // SMT: 重複するパターンがあるか？
    verify_handler_signatures(&routes)?;   // SMT: エクストラクタがルート篩の上位集合か？
    let static_table = build_router(routes);
    quote {
        const COMPILED_ROUTER: CompiledRouter = ${lift(static_table)};
        fn dispatch(req: Request) -> Response { COMPILED_ROUTER.dispatch(req) }
    }
}
```

コンパイル時のルートコンパイルは現在実装されておらず、実行時のルーティングには上記の基数木が使用されます。

## ステータス {#status}

- **実装**: 完了（基数木、ネスト、フォールバック、レイヤー）。
- **適合性**: `router_basic` および `router_nest` テストが合格。
- **コンパイル時ディスパッチ**: コンパイル済みディスパッチ木は未実装です。
- **パフォーマンス**: ルックアップは基数木に従い、一致したパスセグメントに依存します。この API リファレンスでは、移植可能なレイテンシ上限は定められていません。

## 関連ドキュメント {#related-documentation}

- [ハンドラとエクストラクタ](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [篩型ルート](./refined_routes)
- [リスナー](./listener)
