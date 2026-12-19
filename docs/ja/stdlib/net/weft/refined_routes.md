---
sidebar_position: 7
title: "パスパラメータの検証"
description: "Weft リクエスト内の整数およびテキストのパスパラメータを検証し、検証に失敗した場合は HTTP 400 レスポンスを返します。"
locale: "ja"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "ba5939185d1fb818"
slug: "/ja/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

ハンドラは `refined_path_int` または `refined_path_text` を使ってキャプチャされた URL セグメントを検証できます。どちらの関数も `WeftRequest` から名前付きパラメータを読み取り、`Result` を返します。ルータはリクエストパスに一致した際にこれらのパラメータを設定します。

## 整数およびテキストのルール {#integer-and-text-rules}

| ファクトリ | 受け付ける値 |
| --- | --- |
| `int_between(name, min, max)` | `min` 以上 `max` 以下（両端を含む）の符号付き10進整数。 |
| `text_one_of(name, allowed)` | 指定された `List<Text>` に含まれる完全一致（Unicode テキストを含む）。 |
| `slug(name)` | 1文字以上64文字以下の ASCII 英字、数字、またはハイフン。 |

`Int` を取得するには `refined_path_int(&req, &rule)` を使用します。所有権を持つ `Text` を取得するには `refined_path_text(&req, &rule)` を使用します。各エクストラクタは共有参照を通じてリクエストを読み取ります。

```verum
mount core.net.weft.error.{ExtractRejection};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.refined_routes.{int_between, refined_path_int};

fn user_id(req: &WeftRequest) -> Result<Int, ExtractRejection> {
    let rule = int_between("id", 2, 4);
    refined_path_int(req, &rule)
}
```

`id` という名前のキャプチャに対して、`02` は `Result.Ok(2)` を返します。キャプチャが欠落している場合は `ExtractRejection.MissingParam` を返します。構文が不正な場合や範囲外の値である場合は `ExtractRejection.InvalidParam` を返します。どちらの拒否も HTTP ステータス 400 を生成します。エラーは元のセグメント表記を保持するため、`0005` は `public_message()` が返すメッセージ内に `0005` としてそのまま現れます。

## カスタム述語 {#custom-predicates}

`PathRefinement.new(name, expected, check)` は `fn(T) -> Bool` 型の述語を保持します。エクストラクタは述語に所有権を持つ値を渡します。テキスト述語はそのテキストを保持でき、抽出に成功した場合は元の表記を返します。公開エラーメッセージ用に短い `expected` の説明を指定してください。

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

パスマッチングについては[ルータ](./router)を、通常のパスおよびクエリエクストラクタについては[ハンドラリファレンス](./handler)を参照してください。
