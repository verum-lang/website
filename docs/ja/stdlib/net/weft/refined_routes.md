---
sidebar_position: 7
title: "パスパラメータの検証"
description: "PathRefinement<T>、組み込みルールファクトリ、および自動 HTTP 400 拒否を備えた、述語検査付きの整数・テキストパスパラメータ抽出。"
status: unverified
status_detail: "PathRefinement<T>、ルールファクトリ、および refined_path_int/refined_path_text は core.net.weft.refined_routes に実装されています。INVENTORY.md にはサブモジュール別の専用適合性行がありません。"
locale: "ja"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "410390ccd4816bc9"
slug: "/ja/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

`core.net.weft.refined_routes` は、ドメインコードが実行される前に `WeftRequest` からキャプチャされた URL パスセグメントを型付き述語に対して検証します。すべての公開項目は `core.net.weft` アンブレラから再エクスポートされます。

## クイックスタート {#quick-start}

`PathRefinement<T>` を用いて、再利用可能な整数・許可リスト・スラグ・カスタム述語のパスルールを構築します：

```verum
mount core.net.weft.refined_routes.{PathRefinement, int_between, slug, text_one_of};

fn is_even_positive(n: Int) -> Bool {
    n > 0 && (n % 2 == 0)
}

fn main() {
    let version_rule = int_between("version", 1, 5);
    let env_rule = text_one_of("env", ["dev", "staging", "prod"]);
    let slug_rule = slug("post");
    let bucket_rule = PathRefinement.new("bucket", "positive even integer", is_even_positive);
    let _ = (version_rule, env_rule, slug_rule, bucket_rule);
    print("weft refined_routes rules ok\n");
}
```

## 組み込みルールファクトリ {#built-in-rule-factories}

| ファクトリ | シグネチャ | 受け入れる値 |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | 両端を含む符号付き 10 進整数 `min <= n <= max` |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | `allowed` の完全一致メンバー（Unicode テキストを含む） |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | 1〜64 文字の ASCII 英字、数字、またはハイフン（`[0-9a-zA-Z-]`） |

## 抽出関数 {#extraction-functions}

```verum
public fn refined_path_int(
    req: &WeftRequest,
    rule: &PathRefinement<Int>,
) -> Result<Int, ExtractRejection>;

public fn refined_path_text(
    req: &WeftRequest,
    rule: &PathRefinement<Text>,
) -> Result<Text, ExtractRejection>;
```

どちらのエクストラクタも `&WeftRequest` および `&PathRefinement<T>` を借用します：

- `02` のような整数キャプチャに対して、`refined_path_int` は 10 進テキストをパースして述語を検査し、`Result.Ok(2)` を返します。
- キャプチャが欠落している場合は `ExtractRejection.MissingParam(name)` を返します。
- 非整数構文または述語失敗の場合は、元の URL セグメント表記（たとえば `public_message()` における `0005`）を保持した `ExtractRejection.InvalidParam { name, value, expected }` を返します。
- `ExtractRejection` は `IntoResponse` を実装しており、どちらの失敗バリアントも HTTP `400 Bad Request` としてレンダリングします。

## カスタム述語 {#custom-predicates}

`PathRefinement.new(name, expected, check)` を用いてドメイン固有のパスルールを定義します：

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn is_even_positive(n: Int) -> Bool {
    n > 0 && (n % 2 == 0)
}

fn even_bucket_rule() -> PathRefinement<Int> {
    PathRefinement.new("bucket", "positive even integer", is_even_positive)
}
```

エクストラクタは所有権付きの `T` を `check: fn(T) -> Bool` に渡し、受理されたテキストキャプチャについては元の表記を返します。`expected` は `ExtractRejection.public_message()` に現れるため、簡潔かつクライアントに公開して問題ない内容にしてください。

## 動作するサーバー例 {#worked-server-example}

この完全な例では、`Router` にパラメータ付きルートを登録し、`Handler` 内で `:version` と `:slug` の両方を検証し、あらゆる `ExtractRejection` を HTTP 400 レスポンスへ変換して、`WeftApp` でサーバーをバインドします：

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{IntoResponse, WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.refined_routes.{
    int_between, text_one_of, slug,
    refined_path_int, refined_path_text,
};
mount core.net.weft.response_ext.{resp_json};
mount core.net.weft.router.{Router};

type ArticleHandler is ();

implement Handler for ArticleHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let ver_rule = text_one_of("version", ["v1", "v2"]);
        let id_rule = int_between("org_id", 1, 1_000_000);
        let slug_rule = slug("slug");

        let version = match refined_path_text(&req, &ver_rule) {
            Result.Ok(v)    => v,
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let org_id = match refined_path_int(&req, &id_rule) {
            Result.Ok(id)   => id,
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let article_slug = match refined_path_text(&req, &slug_rule) {
            Result.Ok(s)    => s,
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };

        let body = f"{{\"version\":\"{version}\",\"org\":{org_id},\"slug\":\"{article_slug}\"}}";
        Result.Ok(resp_json(body))
    }
}

async fn run_article_server() -> Result<(), Text> {
    let router = Router.new()
        .route("/api/:version/orgs/:org_id/articles/:slug", Method.Get, ArticleHandler);

    let server = WeftApp.new(router).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## 関連項目 {#see-also}

- [Router](/ja/docs/stdlib/net/weft/router) — パスパターン構文（`:param`、`*wildcard`）およびマッチング優先順位。
- [Handler と FromRequest エクストラクタ](/ja/docs/stdlib/net/weft/handler) — `path_text`、`path_int`、`query_*`、および `Json<T>`。
- [エラーモデル](/ja/docs/stdlib/net/weft/error) — `ExtractRejection` および `IntoResponse`。
