---
sidebar_position: 7
title: "验证路径参数"
description: "使用 PathRefinement<T>、内置规则工厂与自动 HTTP 400 拒绝执行谓词检查的整数和文本路径参数提取。"
status: unverified
status_detail: "PathRefinement<T>、规则工厂以及 refined_path_int/refined_path_text 已在 core.net.weft.refined_routes 中实现；INVENTORY.md 中尚未为该子模块设立独立一致性行。"
locale: "zh"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "410390ccd4816bc9"
slug: "/zh/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

`core.net.weft.refined_routes` 在领域代码运行之前，对照类型化谓词校验从 `WeftRequest` 捕获到的 URL 路径片段。所有公开项均从 `core.net.weft` 伞形模块重导出。

## 快速开始 {#quick-start}

使用 `PathRefinement<T>` 构造可复用的整数范围、白名单、slug 及自定义谓词路径规则：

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

## 内置规则工厂 {#built-in-rule-factories}

| 工厂函数 | 签名 | 接受的值 |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | 满足 `min <= n <= max`（含两端）的有符号十进制整数 |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | `allowed` 中的精确成员（包括 Unicode 文本） |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | 1 到 64 个 ASCII 字母、数字或连字符（`[0-9a-zA-Z-]`） |

## 提取函数 {#extraction-functions}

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

两个提取器均借用 `&WeftRequest` 与 `&PathRefinement<T>`：

- 对于例如 `02` 的整数捕获值，`refined_path_int` 解析十进制文本并检查谓词，返回 `Result.Ok(2)`。
- 缺失捕获值返回 `ExtractRejection.MissingParam(name)`。
- 非整数语法或未通过谓词返回 `ExtractRejection.InvalidParam { name, value, expected }`，并在 `public_message()` 中保留原始 URL 片段拼写（例如 `0005`）。
- `ExtractRejection` 实现了 `IntoResponse`，并将两种失败变体均渲染为 HTTP `400 Bad Request`。

## 自定义谓词 {#custom-predicates}

使用 `PathRefinement.new(name, expected, check)` 定义特定于领域的路径规则：

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn is_even_positive(n: Int) -> Bool {
    n > 0 && (n % 2 == 0)
}

fn even_bucket_rule() -> PathRefinement<Int> {
    PathRefinement.new("bucket", "positive even integer", is_even_positive)
}
```

提取器将拥有所有权的 `T` 传给 `check: fn(T) -> Bool`，并在文本捕获通过校验时返回原始拼写。请保持 `expected` 简洁且对客户端安全，因为它会出现在 `ExtractRejection.public_message()` 中。

## 完整服务器示例 {#worked-server-example}

下面这个完整示例在 `Router` 上注册一条参数化路由，在 `Handler` 内同时校验 `:version` 与 `:slug`，将任意 `ExtractRejection` 转换为 HTTP 400 响应，并使用 `WeftApp` 绑定服务器：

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

## 另请参阅 {#see-also}

- [Router](/zh/docs/stdlib/net/weft/router) — 路径模式语法（`:param`、`*wildcard`）与匹配优先级。
- [Handler 与 FromRequest 提取器](/zh/docs/stdlib/net/weft/handler) — `path_text`、`path_int`、`query_*` 与 `Json<T>`。
- [错误模型](/zh/docs/stdlib/net/weft/error) — `ExtractRejection` 与 `IntoResponse`。
