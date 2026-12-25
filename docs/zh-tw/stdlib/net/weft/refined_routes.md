---
sidebar_position: 7
title: 驗證路徑參數
description: 檢查 Weft 請求中的整數與文字路徑參數，並在數值驗證失敗時回傳 HTTP 400 回應。
locale: "zh-tw"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "c2b2a858cfc1b3e9"
slug: "/zh-tw/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

處理器可使用 `refined_path_int` 或 `refined_path_text` 驗證所擷取的 URL 區段。這兩個函式都會從 `WeftRequest` 讀取具名參數並回傳 `Result<T, ExtractRejection>`。路由器會在比對請求路徑時填入這些參數。

`core.net.weft.refined_routes` 中的所有公開項目亦由 `core.net.weft` 傘狀模組重新匯出。

## 整數與文字規則 {#integer-and-text-rules}

| 工廠函式 | 簽章 | 接受的值 |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | 介於 `min` 與 `max` 之間（含兩端點）的有號十進位整數。 |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | 與所提供 `List<Text>` 完全相符的項目，包含 Unicode 文字。 |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | 1 至 64 個 ASCII 字母、數字或連字號（`[0-9a-zA-Z-]`）。 |

請使用 `refined_path_int(&req, &rule)` 取得 `Int`。請使用 `refined_path_text(&req, &rule)` 取得擁有所有權的 `Text`。每個提取器皆透過共享參考讀取請求。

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

對於名為 `id` 的擷取參數，`02` 會回傳 `Result.Ok(2)`。缺少的擷取參數會回傳 `ExtractRejection.MissingParam(name)`。無效的整數語法以及未通過述詞的值會回傳 `ExtractRejection.InvalidParam { name, value, expected }`。這兩種拒絕結果皆實作了 `IntoResponse` 並產生 HTTP 狀態碼 400。錯誤訊息會保留原始區段拼寫，因此 `0005` 會在 `public_message()` 回傳的訊息中顯示為 `0005`。

## 自訂述詞 {#custom-predicates}

`PathRefinement.new(name: Text, expected: Text, check: fn(T) -> Bool)` 會儲存一個型別為 `fn(T) -> Bool` 的述詞。提取器會將擁有所有權的值交給述詞。文字述詞可保留該文字，而成功提取時會回傳原始拼寫。請提供簡短的 `expected` 描述作為公開錯誤訊息之用。

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

路徑比對請參閱[路由器](./router)，一般路徑與查詢提取器請參閱[處理器參考](./handler)。
