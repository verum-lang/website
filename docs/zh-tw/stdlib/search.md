---
sidebar_position: 24
title: "search（搜尋）"
description: "與後端無關的全文檢索與分面搜尋協定（SearchIndex）、具型別查詢／篩選代數、執行緒安全記憶體內 MemorySearchIndex 配接器，以及 Meilisearch v1 REST 配接器。"
status: partial
status_detail: "SearchIndex 協定、具型別查詢／篩選代數、執行緒安全的 MemorySearchIndex，以及離線 Meilisearch v1 REST 配接器往返（模擬 HttpClient、wait_for_task、錯誤對應）在 core-tests/search/{types, memory, meilisearch/client} 中具備直譯器 partial 涵蓋率；即時 Meilisearch 伺服器整合與原生 AOT 一致性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/search"
canonicalSha256: "5dcd016130fee92b"
slug: "/zh-tw/docs/stdlib/search"
---

# `core.search` — 全文檢索與分面搜尋 {#core-search-full-text-and-faceted-search}

`core.search` 在 **Ring 5（領域層）** 定義了與後端無關的搜尋抽象層。應用程式碼使用具型別的 `SearchQuery`、`SearchFilter` 與 `SearchResults` 值針對 `SearchIndex` 協定進行程式設計，並在建構時期選取具體的後端配接器——既可選擇零網路且執行緒安全的 `MemorySearchIndex`（位於 `core.search.memory`，並於根目錄重新匯出），也可選擇位於 `core.search.meilisearch`、運作於任何呼叫端提供之 `core.net.http.HttpClient` 上的 `MeiliClient<C>`。

請從根目錄掛載協定型別、建構函式與 `MemorySearchIndex`（`mount core.search.{SearchIndex, MemorySearchIndex, SearchQuery, SearchFilter, SortSpec, SortDirection, Document, IndexConfig, SearchError, search_query_match_all, index_config_default};`），並從 `core.search.meilisearch` 掛載 Meilisearch 配接器。

## 選擇搜尋 API {#choosing-a-search-api}

| 需求 | 使用項目 | 模組 |
| --- | --- | --- |
| 與後端無關的查詢、文件新增更新（upsert）與索引設定 | `SearchIndex` 協定、`SearchQuery`、`Document`、`IndexConfig` | `core.search.types`（於 `core.search` 重新匯出） |
| 適用於單元測試或內嵌式工作負載的零網路、執行緒安全行程內全文檢索與分面搜尋 | `MemorySearchIndex` | `core.search.memory`（於 `core.search` 重新匯出） |
| 運作於任何 `core.net.http.HttpClient` 上的正式環境 Meilisearch v1 伺服器 | `MeiliClient<C>`、`meili_config`、`meili_client`、`wait_for_task` | `core.search.meilisearch` |
| 具備後端原生逃生口的可組合布林與比較述詞 | `SearchFilter`（`Eq`..`Lte`、`In`、`And`、`Or`、`Not`、`RawFilter`） | `core.search.types` |
| 在單一檔案中與關聯式資料表並存的內嵌式 SQLite FTS5 全文檢索索引 | [`core.database`](/zh-tw/docs/stdlib/database)（`core.database.sqlite.native.fts5`） | `core.database.sqlite.native` |

## 快速開始 {#quick-start}

### 純粹的查詢與索引設定建構器（無須伺服器即可執行） {#pure-query-builder}

```verum
mount core.encoding.json.{JsonValue};
mount core.search.{
    SearchFilter, SearchQuery, SortDirection, SortSpec, index_config_default,
};

fn main() {
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];

    let query = SearchQuery {
        q: "http",
        filter: Maybe.Some(SearchFilter.Eq { field: "stable", value: JsonValue.JsonBool(true) }),
        sort: [SortSpec { field: "downloads", direction: SortDirection.Desc }],
        facets: ["language"],
        limit: 25,
        offset: 0,
        fields: ["id", "name"],
        highlight: ["name"],
    };
    assert_eq(query.limit, 25);
    assert_eq(settings.filterable_attributes.len(), 2);
    print(f"search query ok: q={query.q}, limit={query.limit}\n");
}
```

### 透過 `HttpClient` 連線 `MeiliClient` {#connecting-meiliclient}

```verum
mount core.encoding.json.{JsonMap, JsonValue, json_object, json_string, json_bool};
mount core.search.{
    Document, SearchError, SearchFilter, SearchIndex, SearchQuery,
    SearchResults, SortDirection, SortSpec, index_config_default,
};
mount core.search.meilisearch.{MeiliClient, meili_client, meili_config};
mount core.net.http.HttpClient;

async fn setup_and_query<C: HttpClient>(http: C) -> Result<SearchResults, SearchError> {
    let cfg = meili_config("http://127.0.0.1:7700", "master-key", "packages");
    let index: MeiliClient<C> = meili_client(cfg, http);

    // 在查詢前先設定可篩選與可排序的屬性。
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];
    index.configure(&settings).await?;

    // 更新或插入文件（針對 Meilisearch，fields 必須為 JSON 物件）。
    let mut fields = JsonMap.new();
    fields.insert("name", json_string("verum-http"));
    fields.insert("language", json_string("verum"));
    fields.insert("stable", json_bool(true));
    let docs: List<Document> = [Document { id: "pkg-1", fields: json_object(fields) }];
    index.upsert_documents(&docs).await?;

    // 執行具篩選、排序與分面統計的查詢。
    let query = SearchQuery {
        q: "http",
        filter: Maybe.Some(SearchFilter.Eq { field: "stable", value: JsonValue.JsonBool(true) }),
        sort: [SortSpec { field: "downloads", direction: SortDirection.Desc }],
        facets: ["language"],
        limit: 25,
        offset: 0,
        fields: ["id", "name"],
        highlight: ["name"],
    };
    index.search(&query).await
}
```

## 模組配置 {#module-layout}

| 模組 | 匯出內容 |
| --- | --- |
| `core.search` | 根目錄重新匯出 `core.search.types` 的所有型別與輔助函式，以及 `MemorySearchIndex`。 |
| `core.search.types` | `SearchIndex` 協定、`Document`、`SearchFilter`、`SortDirection`、`SortSpec`、`SearchQuery`、`SearchHit`、`FacetDistribution`、`SearchResults`、`IndexConfig`、`SearchError`、`search_query_match_all`、`index_config_default`。 |
| `core.search.memory` | `MemorySearchIndex` — 執行緒安全（`Mutex`、`Send`、`Sync`）的行程內全文檢索與分面 `SearchIndex` 配接器。 |
| `core.search.meilisearch` | 重新匯出 `MeiliConfig`、`MeiliClient`、`meili_config`、`meili_client`、`wait_for_task`。 |
| `core.search.meilisearch.client` | `SearchIndex` 的 Meilisearch v1 HTTP 實作。 |

## 文件與查詢模型 {#document-and-query-model}

### `Document` {#document}

`Document` 衍生了 `PartialEq`、`Clone` 與 `Debug`，並公開兩個欄位：

| 欄位 | 型別 | 角色 |
| --- | --- | --- |
| `id` | `Text` | 用於新增更新（upsert）與刪除的穩定文件識別碼。 |
| `fields` | `JsonValue` | 建立索引的文件載荷（全文、分面與排序屬性）。以 Meilisearch 為目標時請提供 `JsonValue.JsonObject`。 |

### `SearchFilter` {#searchfilter}

`SearchFilter` 衍生了 `Clone` 與 `Debug`，並以明確的後端逃生口（escape hatch）塑模出強型別篩選代數：

| 變體 | 載荷 | 語意 |
| --- | --- | --- |
| `Eq` | `{ public field: Text, public value: JsonValue }` | `field = value` |
| `Gt` | `{ public field: Text, public value: JsonValue }` | `field > value` |
| `Gte` | `{ public field: Text, public value: JsonValue }` | `field >= value` |
| `Lt` | `{ public field: Text, public value: JsonValue }` | `field < value` |
| `Lte` | `{ public field: Text, public value: JsonValue }` | `field <= value` |
| `In` | `{ public field: Text, public values: List<JsonValue> }` | `field IN [values...]` |
| `And` | `(List<SearchFilter>)` | 所有子述詞的邏輯且（conjunction） |
| `Or` | `(List<SearchFilter>)` | 所有子述詞的邏輯或（disjunction） |
| `Not` | `(Heap<SearchFilter>)` | 包裝述詞的邏輯非（negation） |
| `RawFilter` | `(Text)` | 原封不動傳遞的後端原生篩選運算式（例如地理空間或向量篩選器） |

### `SortDirection` 與 `SortSpec` {#sortdirection-and-sortspec}

- `SortDirection`（`Asc` 或 `Desc`）衍生 `Eq`、`Clone` 與 `Debug`，並提供 `reverse(&self) -> SortDirection`（`Asc.reverse() == Desc`，`Desc.reverse() == Asc`）。
- `SortSpec`（`{ public field: Text, public direction: SortDirection }`）實作 `PartialEq`、`Eq`、`Clone` 與 `Debug`。

### `SearchQuery` {#searchquery}

`SearchQuery` 衍生 `Clone` 與 `Debug`。精化型別在靜態與執行期邊界同時強制執行分頁界限：

| 欄位 | 型別 | 意義 |
| --- | --- | --- |
| `q` | `Text` | 自由文字搜尋字串；空字串會比對所有文件。 |
| `filter` | `Maybe<SearchFilter>` | 限制符合文件集合的選用篩選述詞。 |
| `sort` | `List<SortSpec>` | 有序排序鍵；第一項為主要排序依據。 |
| `facets` | `List<Text>` | 欲計算分面值計數的屬性清單。 |
| `limit` | `Int { >= 1, <= 1000 }` | 此頁最多回傳的命中筆數（含端點 `1..=1000`）。 |
| `offset` | `Int { >= 0 }` | 非負分頁偏移量。 |
| `fields` | `List<Text>` | 要回傳的屬性投影（空串列代表所有欄位）。搭配 Meilisearch 使用明確投影時請包含 `"id"`，讓命中解碼能讀取識別碼。 |
| `highlight` | `List<Text>` | 欲標記醒目的屬性；每筆命中結果會在 `SearchHit.formatted` 內回傳。 |

請使用 `search_query_match_all(limit: Int { >= 1, <= 1000 }, offset: Int { >= 0 }) -> SearchQuery` 建構包含空 `q`、`filter: Maybe.None`，以及空 `sort`、`facets`、`fields` 與 `highlight` 串列的全匹配查詢頁。

## 結果與索引組態 {#results-and-index-configuration}

### `SearchHit`、`FacetDistribution` 與 `SearchResults` {#searchhit-facetdistribution-and-searchresults}

這三個結果型別皆衍生 `Clone` 與 `Debug`，並具有公開欄位：

| 型別 | 欄位 |
| --- | --- |
| `SearchHit` | `id: Text`、`document: JsonValue`、`score: Maybe<Float>`、`formatted: Maybe<JsonValue>` |
| `FacetDistribution` | `field: Text`、`values: List<(Text, Int)>` |
| `SearchResults` | `hits: List<SearchHit>`、`estimated_total_hits: Int { >= 0 }`、`offset: Int { >= 0 }`、`facets: List<FacetDistribution>`、`processing_ms: Int { >= 0 }` |

### `IndexConfig` {#indexconfig}

`IndexConfig` 衍生 `Clone` 與 `Debug`，具有八個公開欄位：`primary_key: Text`、`searchable_attributes: List<Text>`、`filterable_attributes: List<Text>`、`sortable_attributes: List<Text>`、`stop_words: List<Text>`、`synonyms: List<(Text, List<Text>)>`、`distinct_attribute: Maybe<Text>` 以及 `ranking_rules: List<Text>`。

`index_config_default(primary_key: Text) -> IndexConfig` 會初始化空的屬性／停用詞／同義詞串列、`distinct_attribute: Maybe.None`，以及預設排序規則 `["words", "typo", "proximity", "attribute", "sort", "exactness"]`。

## `SearchIndex` 協定 {#searchindex-protocol}

每個具體的搜尋配接器皆實作下列六個 `async` 方法：

```verum
public type SearchIndex is protocol {
    async fn search(&self, query: &SearchQuery) -> Result<SearchResults, SearchError>;
    async fn upsert_documents(&self, docs: &List<Document>) -> Result<(), SearchError>;
    async fn delete_document(&self, id: &Text) -> Result<(), SearchError>;
    async fn delete_by_filter(&self, filter: &SearchFilter) -> Result<Int, SearchError>;
    async fn configure(&self, config: &IndexConfig) -> Result<(), SearchError>;
    async fn health(&self) -> Result<(), SearchError>;
};
```

| 方法 | 成功合約 |
| --- | --- |
| `search` | 執行具型別查詢並回傳經驗證的 `SearchResults` 分頁。 |
| `upsert_documents` | 提交一批文件；主鍵與既有文件相符者會被替換。 |
| `delete_document` | 依主鍵 `id` 提交刪除單一文件。 |
| `delete_by_filter` | 刪除符合 `filter` 的文件並回傳數量（見下方 Meilisearch 非同步說明）。 |
| `configure` | 套用索引設定；不支援的設定會依配接器規則忽略。 |
| `health` | 以輕量級往返探測後端可用性。 |

## 錯誤分類 {#error-taxonomy}

`SearchError` 實作 `Display`、`Debug`、`Clone`、`PartialEq` 與 `Eq`：

| 變體 | 載荷 | 意義 |
| --- | --- | --- |
| `Network` | `(Text)` | 連線至搜尋服務時發生傳輸層或 HTTP 用戶端失敗。 |
| `InvalidQuery` | `(Text)` | 格式錯誤或後端不支援的查詢或篩選條件。 |
| `IndexNotFound` | `(Text)` | 目標索引不存在（由 Meilisearch 從 HTTP 404 對應而來）。 |
| `DocumentNotFound` | `(Text)` | 請求的文件識別碼不存在。 |
| `SchemaConflict` | `(Text)` | 索引結構描述或主鍵衝突。 |
| `TooManyDocuments` | `{ public count: Int, public limit: Int }` | 批次新增更新超過後端的文件數量上限。 |
| `Backend` | `(Text)` | 非 2xx 後端回應、格式錯誤的 JSON、負數回應計數、缺少命中 ID，或任務失敗／逾時。 |

## 記憶體內配接器（`core.search.memory`） {#in-memory-adapter-core-search-memory}

`MemorySearchIndex` 提供執行緒安全（`Mutex`、`Send`、`Sync`）且零網路的 `SearchIndex` 配接器，適用於本機全文檢索、開發環境，以及針對泛型於 `S: SearchIndex` 之程式碼的決定性離線測試。

- **查詢引擎：** 在 `searchable_attributes`（為空時涵蓋所有字串欄位）上進行不分大小寫的合取全文比對，並遵循 `stop_words` 停用詞與雙向 `synonyms` 同義詞設定。
- **具型別篩選器：** 求值 `Eq`（含陣列成員比對）、`Gt`、`Gte`、`Lt`、`Lte`、`In`、`And`、`Or` 與 `Not`；對於後端專屬的 `RawFilter` 則以 `SearchError.InvalidQuery` 拒絕。
- **排序、去重、分面與投影：** 穩定的多鍵 `SortSpec` 排序（缺失值排於最後，同分時依相關性分數與文件 `id` 決定順序）、`distinct_attribute` 去重、於分頁前計算的完整 `FacetDistribution` 彙總、具備精確 `estimated_total_hits` 的 `offset`/`limit` 分頁切片、欄位投影（`query.fields`），以及 `SearchHit.formatted` 中的 `<em>...</em>` 詞彙醒目標記。
- **生命週期輔助方法：** `MemorySearchIndex.new()`（`Default`）、`MemorySearchIndex.with_config(config)`、`len(&self)`、`is_empty(&self)`、`clear(&self)`、`config(&self)` 與 `Debug`。`delete_by_filter` 會回傳實際移除文件的精確數量。

```verum
mount core.encoding.json.{JsonMap, json_bool, json_int, json_object, json_string};
mount core.search.{
    Document, MemorySearchIndex, SearchFilter, SearchIndex,
    SearchQuery, SortDirection, SortSpec,
};

async fn local_search_example() {
    let idx = MemorySearchIndex.new();
    let mut fields = JsonMap.new();
    fields.insert("name".to_text(), json_string("verum-http".to_text()));
    fields.insert("stable".to_text(), json_bool(true));
    fields.insert("downloads".to_text(), json_int(1200));

    let docs: List<Document> = [Document { id: "pkg-1".to_text(), fields: json_object(fields) }];
    idx.upsert_documents(&docs).await.unwrap();

    let query = SearchQuery {
        q: "http".to_text(),
        filter: Maybe.Some(SearchFilter.Eq { field: "stable".to_text(), value: json_bool(true) }),
        sort: [SortSpec { field: "downloads".to_text(), direction: SortDirection.Desc }],
        facets: List.new(),
        limit: 10,
        offset: 0,
        fields: List.new(),
        highlight: ["name".to_text()],
    };
    let res = idx.search(&query).await.unwrap();
    assert_eq(res.estimated_total_hits, 1);
}
```

## Meilisearch v1 配接器（`core.search.meilisearch`） {#meilisearch-v1-adapter-core-search-meilisearch}

`core.search.meilisearch` 使用任何 `C: HttpClient` 在 [Meilisearch v1 REST API](https://www.meilisearch.com/docs/reference/api/search/search-with-post) 之上實作 `SearchIndex`。請求會透過 `Authorization: Bearer <api_key>` 進行驗證、設定 `Accept: application/json`，並攜帶 `User-Agent: verum-meilisearch/0.1`。

| 項目 | 簽章 | 說明 |
| --- | --- | --- |
| `MeiliConfig` | *（私有欄位；`@derive(Clone, Debug)`）* | 端點 `base_url`、`api_key`、`index_uid` 與 `timeout_ms: Int { >= 1 }`。 |
| `meili_config` | `fn meili_config(base_url: Text, api_key: Text, index_uid: Text) -> MeiliConfig` | 建構預設 `timeout_ms = 10_000` 的組態。 |
| `MeiliClient<C>` | `<C: HttpClient>`（`@derive(Clone, Debug)`） | 包裝 `MeiliConfig` 與 `HttpClient` 的具體 `SearchIndex` 配接器。 |
| `meili_client` | `fn meili_client<C: HttpClient>(config: MeiliConfig, http: C) -> MeiliClient<C>` | 建構 `MeiliClient`。 |
| `wait_for_task` | `async fn wait_for_task<C: HttpClient>(client: &MeiliClient<C>, task_uid: Int, timeout_s: Int) -> Result<(), SearchError>` | 每秒輪詢 `GET /tasks/{task_uid}` 直到狀態為 `"succeeded"`；若為 `"failed"`、`"canceled"`、未知狀態或逾時則回傳 `SearchError.Backend`。 |

### 線路行為與回應驗證 {#wire-behavior-and-response-validation}

- `search` 送出 `POST /indexes/{uid}/search`，將 `limit` 與 `offset` 編碼為 JSON 整數、`sort` 項目編碼為 `"field:asc"` / `"field:desc"`、`fields` 編碼為 `attributesToRetrieve`，並將 `highlight` 編碼為 `attributesToHighlight`。字串與整數型的命中 `id` 欄位皆會被接受並以 `Text` 呈現，同時在 `SearchHit.document` 中保留原始命中 JSON。`_rankingScore` 對應至 `score`，`_formatted` 對應至 `formatted`。負數計數（`estimatedTotalHits`/`totalHits`、`offset`、`processingTimeMs` 或分面計數）以及缺少字串或整數 `id` 的命中結果皆會回傳 `SearchError.Backend`。
- `upsert_documents` 送出 `POST /indexes/{uid}/documents`（空的 `docs` 串列會直接於本地成功返回，不發送 HTTP 呼叫）。當 `Document.fields` 為 `JsonValue.JsonObject` 時，配接器會從 `Document.id` 插入 `"id"`。
- `delete_document` 送出 `DELETE /indexes/{uid}/documents/{id}`；`delete_by_filter` 送出 `POST /indexes/{uid}/documents/delete`；`configure` 針對非空設定欄位送出 `PATCH /indexes/{uid}/settings`；`health` 送出 `GET /health`。

:::warning{title="目前 Meilisearch 配接器限制"}
- **`SearchIndex` 方法不會暴露非同步任務 UID：** Meilisearch 會非同步執行索引變更並回傳 `{ "taskUid": ... }`。`upsert_documents`、`delete_document`、`delete_by_filter` 與 `configure` 目前會捨棄該回應主體（`delete_by_filter` 一律回傳 `Result.Ok(0)`）。若要透過 `wait_for_task` 阻塞等待索引可見性，請另行從 Meilisearch 的 `/tasks` 端點取得 `task_uid`。
- **`MeiliConfig.timeout_ms` 尚未接線至 HTTP 傳輸層：** `MeiliClient` 會將請求委派給呼叫端的 `HttpClient`，而不會從 `MeiliConfig.timeout_ms` 附加逐請求逾時。請在傳給 `meili_client` 的 `HttpClient` 實例上設定請求逾時。
- **僅支援物件文件：** `upsert_documents` 僅在 `Document.fields` 為 `JsonValue.JsonObject` 時才會注入 `Document.id`；非物件值會原封不動傳遞，並將遭 Meilisearch 拒絕。
:::

## 實作新的後端配接器 {#implementing-a-new-backend-adapter}

若要新增另一個搜尋引擎配接器，請為繫結至單一索引的型別實作 `SearchIndex`：將 `SearchFilter`、`SortSpec`、欄位投影與分頁轉譯為後端請求；透過 `SearchError.InvalidQuery` 回報不支援的篩選器；在 `SearchError.Backend` 中保留後端狀態碼與錯誤主體；並同時驗證有效與格式錯誤的回應載荷。

## 狀態 {#status}

| 檔案 | 狀態 | 備註 |
| --- | --- | --- |
| `mod.vr` | **undocumented** | 根目錄重新匯出 `types` 與 `MemorySearchIndex`。 |
| `types.vr` | **partial** | [core-tests/search/types](https://github.com/verum-lang/verum/tree/main/core-tests/search/types) — 直譯器下已涵蓋具型別查詢、篩選、結果、組態與錯誤定義。 |
| `memory.vr` | **partial** | [core-tests/search/memory](https://github.com/verum-lang/verum/tree/main/core-tests/search/memory) — 執行緒安全的記憶體內 `SearchIndex` 配接器，直譯器下已涵蓋全文檢索、篩選、排序、分面、去重、分頁、投影、醒目標記與刪除。 |
| `meilisearch/client.vr` | **partial** | [core-tests/search/meilisearch/client](https://github.com/verum-lang/verum/tree/main/core-tests/search/meilisearch/client) — 在直譯器下透過離線模擬 `HttpClient` 涵蓋的 Meilisearch v1 REST 配接器（組態預設值、`search`、`upsert_documents`、`delete_document`、`delete_by_filter`、`configure`、`health`、`wait_for_task` 與 404/500 錯誤對應）；即時伺服器整合與原生 AOT 一致性另行追蹤。 |

## 延伸閱讀 {#see-also}

- [`core.encoding`](/zh-tw/docs/stdlib/encoding) — `JsonValue`、`JsonMap`、`encode` 與 `decode`。
- [`core.net`](/zh-tw/docs/stdlib/net) — `HttpClient`、`Request`、`Response` 與 `Method`。
- [`core.storage`](/zh-tw/docs/stdlib/storage) — 遵循相同配接器模式的物件儲存協定。
- [`core.cache`](/zh-tw/docs/stdlib/cache) — 遵循相同配接器模式的快取協定。
