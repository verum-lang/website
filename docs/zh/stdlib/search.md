---
sidebar_position: 24
title: search
description: 构建类型化搜索查询、消费搜索结果，并将索引连接到 Meilisearch HTTP 适配器。
status: regression-only
locale: "zh"
canonicalId: "stdlib/search"
canonicalSha256: "d2ba94d9f2ca569e"
slug: "/zh/docs/stdlib/search"
---

# `core.search` {#core-search}

`SearchIndex` 表示一个索引。应用程序代码提供 `SearchQuery` 并接收 `SearchResults`。适配器在搜索服务之上实现同一协议。标准库提供了一个基于调用方所提供 `HttpClient` 的 Meilisearch 适配器。

## 文档模型 {#document-model}

`Document` 有两个公开字段。其 `id: Text` 在插入更新（upsert）和删除操作期间标识文档。其 `fields: JsonValue` 保存载荷数据。对于 Meilisearch 文档，请使用 JSON 对象。

## 查询模型 {#query-model}

以下函数用于构建查询并读取第一条结果。应用程序和适配器可以跨模块边界构建查询、匹配过滤载荷并读取结果。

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

空查询字符串匹配所有文档。`search_query_match_all(limit, offset)` 使用空的过滤、排序和投影设置构造此类查询。分页大小范围为 1 到 1000（含边界）。偏移量为非负整数。适配器将两者都编码为 JSON 整数。

| 查询字段 | 用途 |
| --- | --- |
| `filter` | 使用 `Eq`、`Gt`、`Gte`、`Lt` 或 `Lte` 比较字段。使用 `In` 表示成员关系，`And` 和 `Or` 表示分组，以及 `Not(Heap.new(filter))` 表示取反。`RawFilter` 将后端表达式原样透传。 |
| `sort` | 字段名与排序方向的有序列表。第一项为主排序键。 |
| `facets` | 需要请求匹配值计数的属性。 |
| `fields` | 需要检索的属性。从 Meilisearch 消费带标识的命中项时，请在显式投影中包含 `id`。 |
| `highlight` | 需要高亮的属性。当后端提供时，格式化后的结果会随每条命中项一同返回。 |

## 命中项与结果 {#hit-results}

`SearchHit.id` 标识文档。`document` 保留返回的 JSON，`score` 为可选的浮点排序分数，`formatted` 为可选 JSON。Meilisearch 同时接受整数文档标识符和文本标识符。其适配器在类型化命中项中将两者都公开为文本，并在 `document` 中保留原始 JSON。[Meilisearch 搜索 API](https://www.meilisearch.com/docs/reference/api/search/search-with-post)

`SearchResults` 携带命中项列表、预估总数、分页偏移量、处理耗时（毫秒）以及分面分布（facet distributions）。每个 `FacetDistribution` 指定一个属性名称并保存一组值/计数对。无效的响应计数以及缺少可用标识符的命中项会产生 `SearchError.Backend`。

## IndexConfig {#indexconfig}

`index_config_default(primary_key)` 使用默认排序规则创建索引配置。其公开字段指定主键、可搜索属性、可过滤属性与可排序属性、停用词、同义词、可选的去重属性（distinct attribute）以及排序规则。同义词由一个词项和一组备选词列表组成。

## SearchIndex 协议 {#searchindex-protocol}

| 操作 | 成功时的结果 |
| --- | --- |
| `search` | 类型化的搜索结果页。 |
| `upsert_documents` | 批量文档的提交确认。 |
| `delete_document` | 按文档 ID 删除的提交确认。 |
| `delete_by_filter` | 一个整数。Meilisearch 适配器目前在任务提交时返回零；删除数量可在任务详情中单独获取。 |
| `configure` | 索引设置的提交确认。 |
| `health` | 后端健康检查请求的完成状态。 |

Meilisearch 以异步方式处理索引变更。提交成功可能先于变更在搜索中可见。获得任务 UID 后，可使用 `wait_for_task` 轮询直至完成、失败、取消或超时。

## 错误界面 {#error-surface}

协议中的每个操作都会返回带有 `SearchError` 的 `Result`。其变体区分网络与后端失败、无效查询、缺失索引或文档、模式冲突以及超大批量提交。`TooManyDocuments` 会公开已提交数量与上限。

## 新后端适配器契约 {#adapter-contract-for-new-backends}

请为绑定到索引的类型实现 `SearchIndex`。将查询过滤器、排序、投影和分页转换为后端请求。对于不支持的过滤器，应报告 `SearchError.InvalidQuery` 并保留后端错误信息。请同时使用合法响应和畸形数据验证结果解码逻辑。
