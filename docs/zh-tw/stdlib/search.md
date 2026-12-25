---
sidebar_position: 24
title: "search（搜尋）"
description: "建構強型別搜尋查詢、讀取結果，並將索引連線至 Meilisearch HTTP 配接器。"
status: unverified
locale: "zh-tw"
canonicalId: "stdlib/search"
canonicalSha256: "6b8bd9e7a66b3623"
slug: "/zh-tw/docs/stdlib/search"
---

# `core.search` {#core-search}

一個 `SearchIndex` 代表一個索引。應用程式碼提供 `SearchQuery` 並接收 `SearchResults`。配接器則針對搜尋服務實作相同的協定。標準程式庫提供一個由呼叫端提供的 `HttpClient` 支援的 Meilisearch 配接器。

## 文件模型 {#document-model}

`Document` 有兩個公開欄位。其 `id: Text` 在新增更新（upsert）與刪除時識別該文件；其 `fields: JsonValue` 持有承載資料。Meilisearch 文件請使用 JSON 物件。

## 查詢模型 {#query-model}

以下函式會建立查詢並讀取第一筆結果。應用程式與配接器可以跨模組邊界建構查詢、比對篩選器承載資料並讀取結果。

```verum
mount core.encoding.json.JsonValue;
mount core.search.types.{SearchFilter, SearchQuery, SearchResults, SortDirection, SortSpec};

fn release_query() -> SearchQuery {
    SearchQuery {
        q: "compiler",
        filter: Maybe.Some(SearchFilter.Eq { field: "stable", value: JsonValue.JsonBool(true) }),
        sort: [SortSpec { field: "downloads", direction: SortDirection.Desc }],
        facets: ["language"],
        limit: 25,
        offset: 0,
        fields: ["id", "name"],
        highlight: ["name"],
    }
}

fn first_hit_id(results: &SearchResults) -> Maybe<Text> {
    if results.hits.is_empty() { return Maybe.None; }
    Maybe.Some(results.hits[0].id.clone())
}
```

空的查詢字串會比對所有文件。`search_query_match_all(limit, offset)` 會建構具有空篩選器、排序與投影設定的查詢。頁面大小範圍為 1 至 1000（含），偏移量為非負整數。配接器會將兩者編碼為 JSON 整數。

| 查詢欄位 | 用途 |
| --- | --- |
| `filter` | 使用 `Eq`、`Gt`、`Gte`、`Lt` 或 `Lte` 比較欄位。使用 `In` 進行成員資格比對，`And` 與 `Or` 組成群組，以及 `Not(Heap.new(filter))` 進行否定。`RawFilter` 則將後端運算式原樣傳遞。 |
| `sort` | 欄位名稱與排序方向的有序列表。第一個項目為主排序依據。 |
| `facets` | 要請求比對值計數的屬性。 |
| `fields` | 要擷取的屬性。從 Meilisearch 取用具識別碼的命中項目時，請在明確投影中包含 `id`。 |
| `highlight` | 要醒目提示的屬性。當後端提供時，格式化結果會隨附於每個命中項目。 |

## 命中項目與結果 {#hit-results}

`SearchHit.id` 用於識別文件。`document` 保留回傳的 JSON，`score` 為選用的浮點數排名分數，而 `formatted` 為選用的 JSON。Meilisearch 同時接受整數與文字文件識別碼；其配接器在強型別命中項目中皆以文字暴露，並在 `document` 中保留原始 JSON。[Meilisearch 搜尋 API](https://www.meilisearch.com/docs/reference/api/search/search-with-post)

`SearchResults` 攜帶命中項目、預估總數、頁面偏移量、處理時間（毫秒）以及分面分佈（facet distributions）。每個 `FacetDistribution` 指定一個屬性並持有值／計數配對列表。無效的回應計數與缺乏可用識別碼的命中項目會產生 `SearchError.Backend`。

## IndexConfig {#indexconfig}

`index_config_default(primary_key)` 會建立具有預設排名規則的索引組態。其公開欄位指定主鍵、可搜尋、可篩選與可排序的屬性、停用詞（stop words）、同義詞、選用的去重（distinct）屬性以及排名規則。同義詞由一個詞彙與一組替代詞列表成對構成。

## SearchIndex 協定 {#searchindex-protocol}

| 操作 | 成功時的結果 |
| --- | --- |
| `search` | 強型別搜尋結果分頁。 |
| `upsert_documents` | 送出一批文件進行新增更新。 |
| `delete_document` | 依文件 ID 送出刪除請求。 |
| `delete_by_filter` | 回傳一個整數。Meilisearch 配接器目前在送出任務時回傳零。實際刪除數量可另外於任務詳情中取得。 |
| `configure` | 送出索引的設定。 |
| `health` | 後端健康檢查請求完成。 |

Meilisearch 以非同步方式處理索引變更。成功送出可能早於搜尋結果中實際可見的時間。當您取得任務 UID 時，`wait_for_task` 會輪詢直到任務完成、失敗、取消或逾時。

## 錯誤介面 {#error-surface}

每個協定操作皆回傳帶有 `SearchError` 的 `Result`。其變體區分網路與後端失敗、無效查詢、遺失的索引或文件、結構描述衝突以及過大的批次。`TooManyDocuments` 會暴露送出的數量與上限。

## 新後端的配接器契約 {#adapter-contract-for-new-backends}

為繫結至特定索引的型別實作 `SearchIndex`。將查詢篩選器、排序、投影與分頁轉譯為後端請求。將不支援的篩選器回報為 `SearchError.InvalidQuery` 並保留後端錯誤。同時以有效回覆與格式錯誤的資料測試結果解碼邏輯。
