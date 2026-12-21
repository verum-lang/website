---
sidebar_position: 7
title: Validating path parameters
description: Check integer and text path parameters in Weft requests and return an HTTP 400 response when a value fails validation.
---

# `core.net.weft.refined_routes`

A handler can validate a captured URL segment with `refined_path_int` or `refined_path_text`. Both functions read a named parameter from `WeftRequest` and return a `Result<T, ExtractRejection>`. The router populates those parameters when it matches the request path.

All public items in `core.net.weft.refined_routes` are also re-exported from the `core.net.weft` umbrella module.

## Integer and text rules

| Factory | Signature | Values it accepts |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Signed decimal integers between `min` and `max`, including both endpoints. |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Exact matches in the supplied `List<Text>`, including Unicode text. |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | One to 64 ASCII letters, digits, or hyphens (`[0-9a-zA-Z-]`). |

Use `refined_path_int(&req, &rule)` to obtain an `Int`. Use `refined_path_text(&req, &rule)` to obtain an owned `Text`. Each extractor reads the request through a shared reference.

```verum
mount core.net.weft.error.{ExtractRejection};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.refined_routes.{int_between, refined_path_int, slug, refined_path_text};

fn user_id(req: &WeftRequest) -> Result<Int, ExtractRejection> {
    let rule = int_between("id", 2, 4);
    refined_path_int(req, &rule)
}

fn article_slug(req: &WeftRequest) -> Result<Text, ExtractRejection> {
    let rule = slug("slug");
    refined_path_text(req, &rule)
}
```

For a capture named `id`, `02` returns `Result.Ok(2)`. A missing capture returns `ExtractRejection.MissingParam(name)`. Invalid integer syntax and values that fail the predicate return `ExtractRejection.InvalidParam { name, value, expected }`. Both rejections implement `IntoResponse` and produce HTTP status 400. The error preserves the original segment spelling, so `0005` appears as `0005` in the message returned by `public_message()`.

## Custom predicates

`PathRefinement.new(name: Text, expected: Text, check: fn(T) -> Bool)` stores a predicate of type `fn(T) -> Bool`. The extractor gives the predicate an owned value. A text predicate can retain that text, and a successful extraction returns the original spelling. Supply a short `expected` description for the public error message.

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

See the [router](./router) for path matching and the [handler reference](./handler) for ordinary path and query extractors.
