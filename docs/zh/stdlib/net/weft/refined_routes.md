---
sidebar_position: 7
title: 验证路径参数
description: 检查 Weft 请求中的整数与文本路径参数，并在值未通过验证时返回 HTTP 400 响应。
locale: "zh"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "ba5939185d1fb818"
slug: "/zh/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

处理器可以使用 `refined_path_int` 或 `refined_path_text` 验证捕获的 URL 片段。这两个函数都会从 `WeftRequest` 中读取具名参数并返回一个 `Result`。路由器在匹配请求路径时会填充这些参数。

## 整数与文本规则 {#integer-and-text-rules}

| 工厂函数 | 接受的值 |
| --- | --- |
| `int_between(name, min, max)` | 介于 `min` 与 `max` 之间的有符号十进制整数（包含两个端点）。 |
| `text_one_of(name, allowed)` | 与所提供 `List<Text>` 中的项精确匹配的值，包括 Unicode 文本。 |
| `slug(name)` | 1 至 64 个 ASCII 字母、数字或连字符。 |

使用 `refined_path_int(&req, &rule)` 获取 `Int`。使用 `refined_path_text(&req, &rule)` 获取拥有所有权的 `Text`。每个提取器都通过共享引用读取请求。

```verum
mount core.net.weft.error.{ExtractRejection};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.refined_routes.{int_between, refined_path_int};

fn user_id(req: &WeftRequest) -> Result<Int, ExtractRejection> {
    let rule = int_between("id", 2, 4);
    refined_path_int(req, &rule)
}
```

对于名为 `id` 的捕获参数，`02` 会返回 `Result.Ok(2)`。缺失的捕获参数会返回 `ExtractRejection.MissingParam`。无效语法以及超出范围的值会返回 `ExtractRejection.InvalidParam`。这两种拒绝都会生成 HTTP 状态码 400。错误会保留原始片段，因此 `0005` 会以 `0005` 出现在 `public_message()` 返回的消息中。

## 自定义谓词 {#custom-predicates}

`PathRefinement.new(name, expected, check)` 存储一个类型为 `fn(T) -> Bool` 的谓词。提取器会将拥有所有权的值传递给该谓词。文本谓词可以保留该文本，并且成功提取时会返回原始拼写。请提供一个简短的 `expected` 描述用于公共错误消息。

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

路径匹配请参阅[路由器](./router)，常规路径和查询参数提取器请参阅[处理器参考](./handler)。
