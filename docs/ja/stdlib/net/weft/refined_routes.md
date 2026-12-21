---
sidebar_position: 7
title: "パスパラメータの検証"
description: "Weft リクエストの整数およびテキストのパスパラメータを検証し、検証に失敗した場合は HTTP 400 レスポンスを返します。"
locale: "ja"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "c2b2a858cfc1b3e9"
slug: "/ja/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

ハンドラは `refined_path_int` または `refined_path_text` を使ってキャプチャされた URL セグメントを検証できます。どちらの関数も `WeftRequest` から名前付きパラメータを読み取り、`Result<T, ExtractRejection>` を返します。ルーターはリクエストパスにマッチした際にこれらのパラメータを設定します。

`core.net.weft.refined_routes` のすべての公開項目は、アンブレラモジュール `core.net.weft` からも再エクスポートされています。

## 整数ルールとテキストルール {#integer-and-text-rules}

| ファクトリ | シグネチャ | 受け入れる値 |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | 両端を含む `min` から `max` までの符号付き 10 進整数。 |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | 指定された `List<Text>` 内の完全一致（Unicode テキストを含む）。 |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | 1〜64 文字の ASCII 英数字またはハイフン（`[0-9a-zA-Z-]`）。 |

`Int` を取得するには `refined_path_int(&req, &rule)` を、所有された `Text` を取得するには `refined_path_text(&req, &rule)` を使用します。各エクストラクタは共有参照経由でリクエストを読み取ります。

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

`id` という名前のキャプチャに対して `02` は `Result.Ok(2)` を返します。キャプチャが存在しない場合は `ExtractRejection.MissingParam(name)` を返します。不正な整数構文や述語を満たさない値は `ExtractRejection.InvalidParam { name, value, expected }` を返します。どちらの拒否も `IntoResponse` を実装しており、HTTP ステータス 400 を生成します。エラーは元のセグメント表記を保持するため、`public_message()` が返すメッセージには `0005` がそのまま `0005` として含まれます。

## カスタム述語 {#custom-predicates}

`PathRefinement.new(name: Text, expected: Text, check: fn(T) -> Bool)` は `fn(T) -> Bool` 型の述語を保持します。エクストラクタは述語に所有値を渡します。テキスト述語はそのテキストを保持でき、抽出が成功した場合は元の表記が返されます。公開エラーメッセージ用に短い `expected` の説明を指定してください。

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

パスマッチングについては[ルーター](./router)を、通常のパスおよびクエリエクストラクタについては[ハンドラリファレンス](./handler)を参照してください。
