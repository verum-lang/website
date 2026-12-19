---
sidebar_position: 24
title: search
description: 构造类型化搜索查询、消费查询结果，并将索引连接到 Meilisearch HTTP 适配器。
status: unverified
locale: "zh"
canonicalId: "stdlib/search"
canonicalSha256: "6b8bd9e7a66b3623"
slug: "/zh/docs/stdlib/search"
---

# `core.search` {#core-search}

一个 `SearchIndex` 代表一个索引。应用代码提供 `SearchQuery` 并接收 `SearchResults`。适配器在搜索服务之上实现同一协议。标准库提供了一个基于调用方所提供 `HttpClient` 的 Meilisearch 适配器。

## 文档模型 {#document-model}

`Document` 包含两个公开字段。`id: Text` 在更新插入（upsert）与删除时标识文档；`fields: JsonValue` 保存载荷数据。对于 Meilisearch 文档，请使用 JSON 对象。

## 查询模型 {#query-model}

以下函数用于构造查询并读取第一条结果。应用程序和适配器可以跨模块边界构造查询、匹配过滤载荷并读取结果。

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

空查询字符串匹配所有文档。`search_query_match_all(limit, offset)` 用于构造过滤、排序和投影均为空的该类查询。分页大小范围为 1 到 1000（含边界）。偏移量为非负整数。适配器会将两者编码为 JSON 整数。

| 查询字段 | 用途 |
| --- | --- |
| `filter` | 使用 `Eq`、`Gt`、`Gte`、`Lt` 或 `Lte` 比较字段；使用 `In` 进行成员判断；使用 `And` 和 `Or` 分组；使用 `Not(Heap.new(filter))` 取反；`RawFilter` 将后端表达式原样透传。 |
| `sort` | 字段名与排序方向的有序列表。第一项为主排序规则。 |
| `facets` | 需要请求匹配值计数分布的属性列表。 |
| `fields` | 需要检索的属性列表。从 Meilisearch 消费带标识的命中结果时，应在显式投影中包含 `id`。 |
| `highlight` | 需要高亮的属性列表。当后端提供时，格式化后的结果会随每条命中一起返回。 |

## 命中条目与结果 {#hit-results}

`SearchHit.id` 标识文档。`document` 保留返回的 JSON，`score` 为可选的浮点排序分值，`formatted` 为可选的 JSON。Meilisearch 同时支持整数型和文本型文档标识符；其适配器在类型化命中条目中统一以文本形式暴露两者，并在 `document` 中保留原始 JSON。[Meilisearch 搜索 API](https://www.meilisearch.com/docs/reference/api/search/search-with-post)

`SearchResults` 携带命中条目、估算总数、页偏移量、处理耗时（毫秒）以及分面分布（facet distributions）。每个 `FacetDistribution` 命名一个属性并保存值/计数对列表。无效的响应计数以及缺少可用标识符的命中条目将产生 `SearchError.Backend`。

## IndexConfig {#indexconfig}

`index_config_default(primary_key)` 使用默认排序规则创建索引配置。其公开字段指定主键，可搜索、可过滤和可排序的属性，停用词，同义词，可选的去重属性（distinct attribute）以及排序规则。同义词由“词项 + 替代词列表”的二元组构成。

## SearchIndex 协议 {#searchindex-protocol}

| 操作 | 成功时返回的结果 |
| --- | --- |
| `search` | 类型化的搜索结果页。 |
| `upsert_documents` | 提交一批文档。 |
| `delete_document` | 按文档 ID 提交删除任务。 |
| `delete_by_filter` | 一个整数。Meilisearch 适配器当前在任务提交时返回 0，实际删除计数随后在任务详情中提供。 |
| `configure` | 提交索引设置。 |
| `health` | 完成后端健康检查请求。 |

Meilisearch 会异步处理索引变更。提交成功可能早于变更在搜索中可见。当你持有任务 UID 时，可通过 `wait_for_task` 轮询直至完成、失败、取消或超时。

## 错误面 {#error-surface}

协议中的每个操作都会返回以 `SearchError` 为错误类型的 `Result`。其变体区分网络与后端故障、无效查询、缺失的索引或文档、模式冲突以及超大批量请求。`TooManyDocuments` 会暴露提交数量和上限。

## 新后端的适配器契约 {#adapter-contract-for-new-backends}

为绑定到索引的类型实现 `SearchIndex`。将查询过滤条件、排序、投影和分页翻译为后端请求。将不受支持的过滤条件报告为 `SearchError.InvalidQuery`，并保留后端错误。使用有效响应和畸形数据共同测试结果解码逻辑。
