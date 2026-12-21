---
sidebar_position: 7
title: 验证路径参数
description: 校验 Weft 请求中的整数和文本路径参数，并在值验证失败时返回 HTTP 400 响应。
locale: "zh"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "c2b2a858cfc1b3e9"
slug: "/zh/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

处理器可以使用 `refined_path_int` 或 `refined_path_text` 验证捕获到的 URL 片段。这两个函数都会从 `WeftRequest` 读取具名参数并返回 `Result<T, ExtractRejection>`。路由器在匹配请求路径时会填充这些参数。

`core.net.weft.refined_routes` 中的所有公开项也都会从伞形模块 `core.net.weft` 重新导出。

## 整数与文本规则 {#integer-and-text-rules}

| 工厂函数 | 签名 | 接受的值 |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | 位于 `min` 与 `max` 之间（包含两端点）的有符号十进制整数。 |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | 与所提供 `List<Text>` 中的条目精确匹配，支持 Unicode 文本。 |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | 1 到 64 个 ASCII 字母、数字或连字符（`[0-9a-zA-Z-]`）。 |

使用 `refined_path_int(&req, &rule)` 获取 `Int`。使用 `refined_path_text(&req, &rule)` 获取拥有所有权的 `Text`。每个提取器都通过共享引用读取请求。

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

对于名为 `id` 的捕获，`02` 返回 `Result.Ok(2)`。缺少捕获时返回 `ExtractRejection.MissingParam(name)`。无效的整数语法以及不满足谓词的值返回 `ExtractRejection.InvalidParam { name, value, expected }`。这两种拒绝都实现了 `IntoResponse` 并生成 HTTP 状态码 400。错误会保留原始片段拼写，因此 `0005` 在 `public_message()` 返回的消息中仍显示为 `0005`。

## 自定义谓词 {#custom-predicates}

`PathRefinement.new(name: Text, expected: Text, check: fn(T) -> Bool)` 存储类型为 `fn(T) -> Bool` 的谓词。提取器会向谓词传递拥有所有权的值。文本谓词可以保留该文本，而成功提取后会返回原始拼写。请提供简短的 `expected` 描述以用于公开错误消息。

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

请参阅[路由器](./router)了解路径匹配，并参阅[处理器参考](./handler)了解常规路径与查询提取器。
