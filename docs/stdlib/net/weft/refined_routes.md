---
sidebar_position: 7
title: Validating path parameters
description: Predicate-checked integer and text path parameter extraction with PathRefinement<T>, built-in rule factories, and automatic HTTP 400 rejections.
status: partial
status_detail: "core-tests/net/weft/refined_routes passes under the interpreter covering int_between, text_one_of, slug, refined_path_int, and refined_path_text extraction and rejections; native AOT parity is tracked separately."
---

# `core.net.weft.refined_routes`

`core.net.weft.refined_routes` validates captured URL path segments from `WeftRequest` against typed predicates before domain code runs. All public items are re-exported from the `core.net.weft` umbrella.

## Quick start {#quick-start}

Construct reusable integer, allow-list, slug, and custom predicate path rules with `PathRefinement<T>`:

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

## Built-in rule factories

| Factory | Signature | Accepted values |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Signed decimal integers `min <= n <= max` (inclusive) |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Exact member of `allowed` (including Unicode text) |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | 1 to 64 ASCII letters, digits, or hyphens (`[0-9a-zA-Z-]`) |

## Extraction functions

```verum
public fn refined_path_int(
    req: &WeftRequest,
    refinement: &PathRefinement<Int>,
) -> Result<Int, ExtractRejection>;

public fn refined_path_text(
    req: &WeftRequest,
    refinement: &PathRefinement<Text>,
) -> Result<Text, ExtractRejection>;
```

Both extractors borrow `&WeftRequest` and `&PathRefinement<T>`:

- For an integer capture such as `02`, `refined_path_int` parses the decimal text and checks the predicate, returning `Result.Ok(2)`.
- A missing capture returns `ExtractRejection.MissingParam(name)`.
- Non-integer syntax or a failed predicate returns `ExtractRejection.InvalidParam { .. }`, preserving the original URL segment spelling (for example, `0005`) in `public_message()` (the named payload fields on `InvalidParam` are private outside `core.net.weft`).
- `ExtractRejection` implements `IntoResponse` and renders both failure variants as HTTP `400 Bad Request`.

## Custom predicates

Define domain-specific path rules with `PathRefinement.new(name, expected, check)`:

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn is_even_positive(n: Int) -> Bool {
    n > 0 && (n % 2 == 0)
}

fn even_bucket_rule() -> PathRefinement<Int> {
    PathRefinement.new("bucket", "positive even integer", is_even_positive)
}
```

The extractor passes an owned `T` to `check: fn(T) -> Bool` and returns the original spelling for accepted text captures. Keep `expected` concise and client-safe because it appears in `ExtractRejection.public_message()`.

## Worked handler example {#worked-server-example}

This complete example registers a parameterized route on `Router`, validates all three path parameters (`:version`, `:org_id`, and `:slug`) inside a `Handler`, and converts any `ExtractRejection` into an HTTP 400 response:

```verum
mount core.net.http.{Method, Response};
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

fn build_article_router() -> Router {
    Router.new()
        .route("/api/:version/orgs/:org_id/articles/:slug", Method.Get, ArticleHandler)
}
```

## See also

- [Router](./router) — path pattern syntax (`:param`, `*wildcard`) and matching precedence.
- [Handler & FromRequest extractors](./handler) — `path_text`, `path_int`, `query_*`, and `Json<T>`.
- [Error model](./error) — `ExtractRejection` and `IntoResponse`.
