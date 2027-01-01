---
sidebar_position: 24
title: search
description: "与后端无关的全文与分面搜索协议（SearchIndex）、类型化查询/过滤代数、线程安全的内存适配器 MemorySearchIndex 以及 Meilisearch v1 REST 适配器。"
status: partial
status_detail: "SearchIndex 协议、类型化查询/过滤代数、线程安全的 MemorySearchIndex，以及离线 Meilisearch v1 REST 适配器往返（模拟 HttpClient、wait_for_task、错误映射）在 core-tests/search/{types, memory, meilisearch/client} 中具备解释器 partial 覆盖；实时 Meilisearch 服务器集成与原生 AOT 对等性将单独跟踪。"
locale: "zh"
canonicalId: "stdlib/search"
canonicalSha256: "5dcd016130fee92b"
slug: "/zh/docs/stdlib/search"
---

# `core.search` — 全文与分面搜索 {#core-search-full-text-and-faceted-search}

`core.search` 在 **Ring 5（domain）** 定义了一套与后端无关的搜索抽象。应用代码使用类型化的 `SearchQuery`、`SearchFilter` 与 `SearchResults` 值针对 `SearchIndex` 协议编写逻辑，并在构造时选择具体的后端适配器——既可以是零网络、线程安全的 `MemorySearchIndex`（`core.search.memory`，并在根模块重导出），也可以是 `core.search.meilisearch` 中基于调用方所提供任意 `core.net.http.HttpClient` 的 `MeiliClient<C>`。

从根模块挂载协议类型、构造器与 `MemorySearchIndex`（`mount core.search.{SearchIndex, MemorySearchIndex, SearchQuery, SearchFilter, SortSpec, SortDirection, Document, IndexConfig, SearchError, search_query_match_all, index_config_default};`），并从 `core.search.meilisearch` 挂载 Meilisearch 适配器。

## 选择搜索 API {#choosing-a-search-api}

| 需求 | 使用 | 模块 |
| --- | --- | --- |
| 与后端无关的查询、文档更新插入（upsert）与索引设置 | `SearchIndex` 协议、`SearchQuery`、`Document`、`IndexConfig` | `core.search.types`（在 `core.search` 重导出） |
| 面向单元测试或嵌入式工作负载的零网络、线程安全进程内全文与分面搜索 | `MemorySearchIndex` | `core.search.memory`（在 `core.search` 重导出） |
| 基于任意 `core.net.http.HttpClient` 的生产环境 Meilisearch v1 服务器 | `MeiliClient<C>`、`meili_config`、`meili_client`、`wait_for_task` | `core.search.meilisearch` |
| 带后端原生逃生舱的可组合布尔与比较谓词 | `SearchFilter`（`Eq`..`Lte`、`In`、`And`、`Or`、`Not`、`RawFilter`） | `core.search.types` |
| 在单个文件中与关系表共存的嵌入式 SQLite FTS5 全文索引 | [`core.database`](/zh/docs/stdlib/database)（`core.database.sqlite.native.fts5`） | `core.database.sqlite.native` |

## 快速开始 {#quick-start}

### 纯查询与索引设置构建器（无需服务器即可运行） {#pure-query-builder}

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

### 通过 `HttpClient` 连接 `MeiliClient` {#connecting-meiliclient}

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

    // 在查询前配置可过滤与可排序属性。
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];
    index.configure(&settings).await?;

    // 插入或更新文档（针对 Meilisearch 时 fields 必须为 JSON 对象）。
    let mut fields = JsonMap.new();
    fields.insert("name", json_string("verum-http"));
    fields.insert("language", json_string("verum"));
    fields.insert("stable", json_bool(true));
    let docs: List<Document> = [Document { id: "pkg-1", fields: json_object(fields) }];
    index.upsert_documents(&docs).await?;

    // 执行带过滤、排序与分面的查询。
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

## 模块布局 {#module-layout}

| 模块 | 导出内容 |
| --- | --- |
| `core.search` | 根模块重导出 `core.search.types` 中的全部类型与辅助函数，以及 `MemorySearchIndex`。 |
| `core.search.types` | `SearchIndex` 协议、`Document`、`SearchFilter`、`SortDirection`、`SortSpec`、`SearchQuery`、`SearchHit`、`FacetDistribution`、`SearchResults`、`IndexConfig`、`SearchError`、`search_query_match_all`、`index_config_default`。 |
| `core.search.memory` | `MemorySearchIndex` —— 线程安全（`Mutex`、`Send`、`Sync`）的进程内全文与分面 `SearchIndex` 适配器。 |
| `core.search.meilisearch` | 重导出 `MeiliConfig`、`MeiliClient`、`meili_config`、`meili_client`、`wait_for_task`。 |
| `core.search.meilisearch.client` | `SearchIndex` 的 Meilisearch v1 HTTP 实现。 |

## 文档与查询模型 {#document-and-query-model}

### `Document` {#document}

`Document` 派生了 `PartialEq`、`Clone` 与 `Debug`，并暴露两个公开字段：

| 字段 | 类型 | 职责 |
| --- | --- | --- |
| `id` | `Text` | 用于更新插入（upsert）与删除的稳定文档标识符。 |
| `fields` | `JsonValue` | 被索引的文档载荷（全文、分面与排序属性）。针对 Meilisearch 时请传入 `JsonValue.JsonObject`。 |

### `SearchFilter` {#searchfilter}

`SearchFilter` 派生了 `Clone` 与 `Debug`，建模了一套带显式后端逃生舱的类型化过滤代数：

| 变体 | 载荷 | 语义 |
| --- | --- | --- |
| `Eq` | `{ public field: Text, public value: JsonValue }` | `field = value` |
| `Gt` | `{ public field: Text, public value: JsonValue }` | `field > value` |
| `Gte` | `{ public field: Text, public value: JsonValue }` | `field >= value` |
| `Lt` | `{ public field: Text, public value: JsonValue }` | `field < value` |
| `Lte` | `{ public field: Text, public value: JsonValue }` | `field <= value` |
| `In` | `{ public field: Text, public values: List<JsonValue> }` | `field IN [values...]` |
| `And` | `(List<SearchFilter>)` | 所有子谓词的合取（与） |
| `Or` | `(List<SearchFilter>)` | 所有子谓词的析取（或） |
| `Not` | `(Heap<SearchFilter>)` | 被包装谓词的否定（非） |
| `RawFilter` | `(Text)` | 原样透传的后端原生过滤表达式（例如地理或向量过滤） |

### `SortDirection` 与 `SortSpec` {#sortdirection-and-sortspec}

- `SortDirection`（`Asc` 或 `Desc`）派生了 `Eq`、`Clone` 与 `Debug`，并提供 `reverse(&self) -> SortDirection`（`Asc.reverse() == Desc`、`Desc.reverse() == Asc`）。
- `SortSpec`（`{ public field: Text, public direction: SortDirection }`）实现了 `PartialEq`、`Eq`、`Clone` 与 `Debug`。

### `SearchQuery` {#searchquery}

`SearchQuery` 派生了 `Clone` 与 `Debug`。精化类型在静态与运行时边界处强制限制分页边界：

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `q` | `Text` | 全文搜索字符串；空字符串匹配所有文档。 |
| `filter` | `Maybe<SearchFilter>` | 约束匹配文档的可选过滤谓词。 |
| `sort` | `List<SortSpec>` | 有序排序键；首项为主排序键。 |
| `facets` | `List<Text>` | 需要计算分面值计数的属性列表。 |
| `limit` | `Int { >= 1, <= 1000 }` | 本页返回的最大命中数（闭区间 `1..=1000`）。 |
| `offset` | `Int { >= 0 }` | 非负分页偏移量。 |
| `fields` | `List<Text>` | 要返回的属性投影（为空表示返回全部字段）。在 Meilisearch 中使用显式投影时请包含 `"id"`，以便命中解码能够读取标识符。 |
| `highlight` | `List<Text>` | 要高亮显示的属性；每条命中结果的高亮内容位于 `SearchHit.formatted`。 |

使用 `search_query_match_all(limit: Int { >= 1, <= 1000 }, offset: Int { >= 0 }) -> SearchQuery` 构造一个空 `q`、`filter: Maybe.None` 且 `sort`、`facets`、`fields`、`highlight` 均为空列表的全匹配查询页。

## 结果与索引配置 {#results-and-index-configuration}

### `SearchHit`、`FacetDistribution` 与 `SearchResults` {#searchhit-facetdistribution-and-searchresults}

这三种结果类型均派生了 `Clone` 与 `Debug` 且带有公开字段：

| 类型 | 字段 |
| --- | --- |
| `SearchHit` | `id: Text`、`document: JsonValue`、`score: Maybe<Float>`、`formatted: Maybe<JsonValue>` |
| `FacetDistribution` | `field: Text`、`values: List<(Text, Int)>` |
| `SearchResults` | `hits: List<SearchHit>`、`estimated_total_hits: Int { >= 0 }`、`offset: Int { >= 0 }`、`facets: List<FacetDistribution>`、`processing_ms: Int { >= 0 }` |

### `IndexConfig` {#indexconfig}

`IndexConfig` 派生了 `Clone` 与 `Debug`，包含八个公开字段：`primary_key: Text`、`searchable_attributes: List<Text>`、`filterable_attributes: List<Text>`、`sortable_attributes: List<Text>`、`stop_words: List<Text>`、`synonyms: List<(Text, List<Text>)>`、`distinct_attribute: Maybe<Text>` 以及 `ranking_rules: List<Text>`。

`index_config_default(primary_key: Text) -> IndexConfig` 初始化空的属性/停用词/同义词列表、`distinct_attribute: Maybe.None`，以及默认排序规则 `["words", "typo", "proximity", "attribute", "sort", "exactness"]`。

## `SearchIndex` 协议 {#searchindex-protocol}

每个具体的搜索适配器都实现以下六个 `async` 方法：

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

| 方法 | 成功契约 |
| --- | --- |
| `search` | 执行类型化查询并返回经过校验的 `SearchResults` 分页。 |
| `upsert_documents` | 提交一批文档；匹配现有主键的文档将被替换。 |
| `delete_document` | 按主键 `id` 提交单篇文档删除请求。 |
| `delete_by_filter` | 删除匹配 `filter` 的文档并返回数量（详见下文 Meilisearch 异步说明）。 |
| `configure` | 应用索引设置；不受支持的设置按适配器规则予以忽略。 |
| `health` | 通过轻量级往返探测后端可用性。 |

## 错误分类 {#error-taxonomy}

`SearchError` 实现了 `Display`、`Debug`、`Clone`、`PartialEq` 与 `Eq`：

| 变体 | 载荷 | 含义 |
| --- | --- | --- |
| `Network` | `(Text)` | 连接搜索服务时的传输或 HTTP 客户端故障。 |
| `InvalidQuery` | `(Text)` | 格式错误或后端不支持的查询或过滤器。 |
| `IndexNotFound` | `(Text)` | 目标索引不存在（由 Meilisearch 的 HTTP 404 映射而来）。 |
| `DocumentNotFound` | `(Text)` | 请求的文档标识符不存在。 |
| `SchemaConflict` | `(Text)` | 索引模式或主键冲突。 |
| `TooManyDocuments` | `{ public count: Int, public limit: Int }` | 批量更新插入超出了后端文档数上限。 |
| `Backend` | `(Text)` | 非 2xx 后端响应、畸形 JSON、负响应计数、缺少命中 ID 或任务失败/超时。 |

## 内存适配器（`core.search.memory`） {#in-memory-adapter-core-search-memory}

`MemorySearchIndex` 提供线程安全（`Mutex`、`Send`、`Sync`）且零网络的 `SearchIndex` 适配器，适用于本地全文搜索、本地开发以及对泛型于 `S: SearchIndex` 的代码进行确定性离线测试。

- **查询引擎：** 在 `searchable_attributes`（为空时覆盖全部字符串字段）上执行大小写不敏感的合取全文匹配，支持 `stop_words` 停用词与双向 `synonyms` 同义词。
- **类型化过滤器：** 支持求值 `Eq`（含数组成员匹配）、`Gt`、`Gte`、`Lt`、`Lte`、`In`、`And`、`Or` 与 `Not`；对于后端专用的 `RawFilter` 会返回 `SearchError.InvalidQuery` 予以拒绝。
- **排序、去重、分面与投影：** 支持稳定的多键 `SortSpec` 排序（缺失值排在最后，平局按相关性得分与文档 `id` 打破）、`distinct_attribute` 去重、在分页前计算的完整 `FacetDistribution` 聚合、带精确 `estimated_total_hits` 的 `offset`/`limit` 分页切片、字段投影（`query.fields`），以及在 `SearchHit.formatted` 中输出 `<em>...</em>` 词项高亮。
- **生命周期辅助方法：** `MemorySearchIndex.new()`（`Default`）、`MemorySearchIndex.with_config(config)`、`len(&self)`、`is_empty(&self)`、`clear(&self)`、`config(&self)` 以及 `Debug`。`delete_by_filter` 返回实际移除文档的精确数量。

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

## Meilisearch v1 适配器（`core.search.meilisearch`） {#meilisearch-v1-adapter-core-search-meilisearch}

`core.search.meilisearch` 使用任意 `C: HttpClient` 在 [Meilisearch v1 REST API](https://www.meilisearch.com/docs/reference/api/search/search-with-post) 之上实现了 `SearchIndex`。请求使用 `Authorization: Bearer <api_key>` 进行认证，设置 `Accept: application/json`，并携带 `User-Agent: verum-meilisearch/0.1`。

| 项 | 签名 | 说明 |
| --- | --- | --- |
| `MeiliConfig` | *（私有字段；`@derive(Clone, Debug)`）* | 端点 `base_url`、`api_key`、`index_uid` 与 `timeout_ms: Int { >= 1 }`。 |
| `meili_config` | `fn meili_config(base_url: Text, api_key: Text, index_uid: Text) -> MeiliConfig` | 构造默认 `timeout_ms = 10_000` 的配置。 |
| `MeiliClient<C>` | `<C: HttpClient>`（`@derive(Clone, Debug)`） | 包装 `MeiliConfig` 与 `HttpClient` 的具体 `SearchIndex` 适配器。 |
| `meili_client` | `fn meili_client<C: HttpClient>(config: MeiliConfig, http: C) -> MeiliClient<C>` | 构造一个 `MeiliClient`。 |
| `wait_for_task` | `async fn wait_for_task<C: HttpClient>(client: &MeiliClient<C>, task_uid: Int, timeout_s: Int) -> Result<(), SearchError>` | 每秒轮询 `GET /tasks/{task_uid}` 直至状态为 `"succeeded"`；若状态为 `"failed"`、`"canceled"`、未知状态或超时则返回 `SearchError.Backend`。 |

### 线协议行为与响应校验 {#wire-behavior-and-response-validation}

- `search` 发送 `POST /indexes/{uid}/search`，将 `limit` 与 `offset` 编码为 JSON 整数，将 `sort` 条目编码为 `"field:asc"` / `"field:desc"`，将 `fields` 编码为 `attributesToRetrieve`，将 `highlight` 编码为 `attributesToHighlight`。命中条目中字符串型与整数型的 `id` 字段均会被接受并以 `Text` 暴露，同时在 `SearchHit.document` 中保留原始命中 JSON。`_rankingScore` 映射为 `score`，`_formatted` 映射为 `formatted`。负计数（`estimatedTotalHits`/`totalHits`、`offset`、`processingTimeMs` 或分面计数）以及缺少字符串或整数 `id` 的命中条目均会返回 `SearchError.Backend`。
- `upsert_documents` 发送 `POST /indexes/{uid}/documents`（空的 `docs` 列表会在本地直接成功而不发起 HTTP 调用）。当 `Document.fields` 为 `JsonValue.JsonObject` 时，适配器会插入来自 `Document.id` 的 `"id"`。
- `delete_document` 发送 `DELETE /indexes/{uid}/documents/{id}`；`delete_by_filter` 发送 `POST /indexes/{uid}/documents/delete`；`configure` 针对非空设置字段发送 `PATCH /indexes/{uid}/settings`；`health` 发送 `GET /health`。

:::warning{title="当前 Meilisearch 适配器限制"}
- **`SearchIndex` 方法不暴露异步任务 UID**：Meilisearch 异步执行索引变更并返回 `{ "taskUid": ... }`。`upsert_documents`、`delete_document`、`delete_by_filter` 与 `configure` 目前会丢弃该响应体（`delete_by_filter` 始终返回 `Result.Ok(0)`）。若要配合 `wait_for_task` 阻塞等待索引可见性，请通过 Meilisearch 的 `/tasks` 端点单独获取 `task_uid`。
- **`MeiliConfig.timeout_ms` 未接入 HTTP 传输层**：`MeiliClient` 将请求委托给调用方的 `HttpClient`，不会从 `MeiliConfig.timeout_ms` 附加单次请求超时。请在传入 `meili_client` 的 `HttpClient` 实例上配置请求超时。
- **仅限对象文档**：仅当 `Document.fields` 为 `JsonValue.JsonObject` 时，`upsert_documents` 才会注入 `Document.id`；非对象值会原样透传并被 Meilisearch 拒绝。
:::

## 实现新的后端适配器 {#implementing-a-new-backend-adapter}

若要添加其他搜索引擎适配器，请为绑定到单个索引的类型实现 `SearchIndex`：将 `SearchFilter`、`SortSpec`、字段投影与分页转换为后端请求；通过 `SearchError.InvalidQuery` 报告不支持的过滤器；在 `SearchError.Backend` 中保留后端状态码与错误正文；并对合法与畸形响应载荷同时进行校验。

## 状态 {#status}

| 文件 | 状态 | 备注 |
| --- | --- | --- |
| `mod.vr` | **undocumented** | 根模块重导出 `types` 与 `MemorySearchIndex`。 |
| `types.vr` | **partial** | [core-tests/search/types](https://github.com/verum-lang/verum/tree/main/core-tests/search/types) — 解释器下已覆盖类型化查询、过滤器、结果、配置与错误定义。 |
| `memory.vr` | **partial** | [core-tests/search/memory](https://github.com/verum-lang/verum/tree/main/core-tests/search/memory) — 线程安全的内存 `SearchIndex` 适配器，解释器下已覆盖全文搜索、过滤、排序、分面、去重、分页、投影、高亮与删除。 |
| `meilisearch/client.vr` | **partial** | [core-tests/search/meilisearch/client](https://github.com/verum-lang/verum/tree/main/core-tests/search/meilisearch/client) — 基于离线模拟 `HttpClient` 在解释器下覆盖的 Meilisearch v1 REST 适配器（配置默认值、`search`、`upsert_documents`、`delete_document`、`delete_by_filter`、`configure`、`health`、`wait_for_task` 以及 404/500 错误映射）；实时服务器集成与原生 AOT 对等性将单独跟踪。 |

## 另请参阅 {#see-also}

- [`core.encoding`](/zh/docs/stdlib/encoding) —— `JsonValue`、`JsonMap`、`encode` 与 `decode`。
- [`core.net`](/zh/docs/stdlib/net) —— `HttpClient`、`Request`、`Response` 与 `Method`。
- [`core.storage`](/zh/docs/stdlib/storage) —— 遵循同一适配器模式的对象存储协议。
- [`core.cache`](/zh/docs/stdlib/cache) —— 遵循同一适配器模式的缓存协议。
