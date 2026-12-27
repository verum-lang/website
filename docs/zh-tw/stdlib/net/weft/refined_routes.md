---
sidebar_position: 7
title: "驗證路徑參數"
description: "透過 PathRefinement<T> 進行述詞檢查的整數與文字路徑參數擷取、內建規則工廠函式，以及自動產生的 HTTP 400 拒絕回應。"
status: unverified
status_detail: "PathRefinement<T>、規則工廠函式與 refined_path_int/refined_path_text 已實作於 core.net.weft.refined_routes；INVENTORY.md 中尚未設有個別子模組的一致性列。"
locale: "zh-tw"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "410390ccd4816bc9"
slug: "/zh-tw/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

`core.net.weft.refined_routes` 會在領域程式碼執行前，依據具型別述詞驗證從 `WeftRequest` 擷取的 URL 路徑區段。所有公開項目皆由 `core.net.weft` 傘狀模組重新匯出。

## 快速開始 {#quick-start}

使用 `PathRefinement<T>` 建構可重複使用的整數、允許清單、slug 與自訂述詞路徑規則：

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

## 內建規則工廠函式 {#built-in-rule-factories}

| 工廠函式 | 簽章 | 接受的值 |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | 滿足 `min <= n <= max`（含兩端點）的有號十進位整數 |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | `allowed` 中的精確成員（包含 Unicode 文字） |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | 1 至 64 個 ASCII 字母、數字或連字號（`[0-9a-zA-Z-]`） |

## 擷取函式 {#extraction-functions}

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

兩個提取器皆借用 `&WeftRequest` 與 `&PathRefinement<T>`：

- 對於諸如 `02` 的整數擷取，`refined_path_int` 會剖析十進位文字並檢查述詞，回傳 `Result.Ok(2)`。
- 遺失的擷取參數會回傳 `ExtractRejection.MissingParam(name)`。
- 非整數語法或述詞失敗會回傳 `ExtractRejection.InvalidParam { name, value, expected }`，並保留原始 URL 區段拼寫（例如在 `public_message()` 中保留 `0005`）。
- `ExtractRejection` 實作 `IntoResponse`，並將兩種失敗變體皆轉譯為 HTTP `400 Bad Request`。

## 自訂述詞 {#custom-predicates}

使用 `PathRefinement.new(name, expected, check)` 定義領域專屬的路徑規則：

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn is_even_positive(n: Int) -> Bool {
    n > 0 && (n % 2 == 0)
}

fn even_bucket_rule() -> PathRefinement<Int> {
    PathRefinement.new("bucket", "positive even integer", is_even_positive)
}
```

提取器會將擁有所有權的 `T` 傳遞給 `check: fn(T) -> Bool`，並在文字擷取通過驗證時回傳原始拼寫。請保持 `expected` 簡潔且對用戶端安全，因為它會出現在 `ExtractRejection.public_message()` 中。

## 完整伺服器範例 {#worked-server-example}

這個完整範例在 `Router` 上註冊了一個參數化路由、在 `Handler` 內部驗證 `:version` 與 `:slug`、將任何 `ExtractRejection` 轉換為 HTTP 400 回應，並透過 `WeftApp` 繫結伺服器：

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

## 另請參閱 {#see-also}

- [Router](./router) — 路徑模式語法（`:param`、`*wildcard`）與比對優先序。
- [Handler 與 FromRequest 提取器](./handler) — `path_text`、`path_int`、`query_*` 與 `Json<T>`。
- [錯誤模型](./error) — `ExtractRejection` 與 `IntoResponse`。
