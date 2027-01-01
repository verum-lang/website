---
sidebar_position: 24
title: search
description: Backend-agnostic full-text and faceted search protocol (SearchIndex), typed query/filter algebra, thread-safe in-memory MemorySearchIndex adapter, and Meilisearch v1 REST adapter.
status: partial
status_detail: "SearchIndex protocol, typed query/filter algebra, thread-safe MemorySearchIndex, and offline Meilisearch v1 REST adapter round-trips (mock HttpClient, wait_for_task, error mapping) carry partial interpreter coverage across core-tests/search/{types, memory, meilisearch/client}; live Meilisearch server integration and native AOT parity are tracked separately."
---

# `core.search` — Full-text and faceted search

`core.search` defines a backend-agnostic search abstraction at **Ring 5 (domain)**. Application code programs against the `SearchIndex` protocol using typed `SearchQuery`, `SearchFilter`, and `SearchResults` values, and selects a concrete backend adapter at construction time — either the zero-network thread-safe `MemorySearchIndex` (`core.search.memory`, re-exported at the root) or `MeiliClient<C>` in `core.search.meilisearch` over any caller-supplied `core.net.http.HttpClient`.

Mount protocol types, constructors, and `MemorySearchIndex` from the root (`mount core.search.{SearchIndex, MemorySearchIndex, SearchQuery, SearchFilter, SortSpec, SortDirection, Document, IndexConfig, SearchError, search_query_match_all, index_config_default};`) and the Meilisearch adapter from `core.search.meilisearch`.

## Choosing a search API {#choosing-a-search-api}

| Need | Use | Module |
| --- | --- | --- |
| Backend-agnostic queries, document upserts, and index settings | `SearchIndex` protocol, `SearchQuery`, `Document`, `IndexConfig` | `core.search.types` (re-exported at `core.search`) |
| Zero-network, thread-safe in-process full-text & faceted search for unit tests or embedded workloads | `MemorySearchIndex` | `core.search.memory` (re-exported at `core.search`) |
| Production Meilisearch v1 server over any `core.net.http.HttpClient` | `MeiliClient<C>`, `meili_config`, `meili_client`, `wait_for_task` | `core.search.meilisearch` |
| Composable boolean & comparison predicates with a backend-native escape hatch | `SearchFilter` (`Eq`..`Lte`, `In`, `And`, `Or`, `Not`, `RawFilter`) | `core.search.types` |
| Embedded SQLite FTS5 full-text indexes alongside relational tables in one file | [`core.database`](/docs/stdlib/database) (`core.database.sqlite.native.fts5`) | `core.database.sqlite.native` |

## Quick start {#quick-start}

### Pure query and index-settings builder (runnable without a server) {#pure-query-builder}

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

### Connecting `MeiliClient` over an `HttpClient` {#connecting-meiliclient}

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

    // Configure filterable and sortable attributes before querying.
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];
    index.configure(&settings).await?;

    // Upsert a document (fields must be a JSON object for Meilisearch).
    let mut fields = JsonMap.new();
    fields.insert("name", json_string("verum-http"));
    fields.insert("language", json_string("verum"));
    fields.insert("stable", json_bool(true));
    let docs: List<Document> = [Document { id: "pkg-1", fields: json_object(fields) }];
    index.upsert_documents(&docs).await?;

    // Run a filtered, sorted, faceted query.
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

## Module layout

| Module | Exports |
| --- | --- |
| `core.search` | Root re-exports of all types and helper functions from `core.search.types` plus `MemorySearchIndex`. |
| `core.search.types` | `SearchIndex` protocol, `Document`, `SearchFilter`, `SortDirection`, `SortSpec`, `SearchQuery`, `SearchHit`, `FacetDistribution`, `SearchResults`, `IndexConfig`, `SearchError`, `search_query_match_all`, `index_config_default`. |
| `core.search.memory` | `MemorySearchIndex` — thread-safe (`Mutex`, `Send`, `Sync`) in-process full-text and faceted `SearchIndex` adapter. |
| `core.search.meilisearch` | Re-exports `MeiliConfig`, `MeiliClient`, `meili_config`, `meili_client`, `wait_for_task`. |
| `core.search.meilisearch.client` | Meilisearch v1 HTTP implementation of `SearchIndex`. |

## Document and query model

### `Document`

`Document` derives `PartialEq`, `Clone`, and `Debug`, and exposes two public fields:

| Field | Type | Role |
| --- | --- | --- |
| `id` | `Text` | Stable document identifier used for upsert and deletion. |
| `fields` | `JsonValue` | Indexed document payload (full-text, facet, and sort attributes). Supply a `JsonValue.JsonObject` when targeting Meilisearch. |

### `SearchFilter`

`SearchFilter` derives `Clone` and `Debug` and models a typed filter algebra with an explicit backend escape hatch:

| Variant | Payload | Semantics |
| --- | --- | --- |
| `Eq` | `{ public field: Text, public value: JsonValue }` | `field = value` |
| `Gt` | `{ public field: Text, public value: JsonValue }` | `field > value` |
| `Gte` | `{ public field: Text, public value: JsonValue }` | `field >= value` |
| `Lt` | `{ public field: Text, public value: JsonValue }` | `field < value` |
| `Lte` | `{ public field: Text, public value: JsonValue }` | `field <= value` |
| `In` | `{ public field: Text, public values: List<JsonValue> }` | `field IN [values...]` |
| `And` | `(List<SearchFilter>)` | Conjunction of all child predicates |
| `Or` | `(List<SearchFilter>)` | Disjunction of all child predicates |
| `Not` | `(Heap<SearchFilter>)` | Negation of the wrapped predicate |
| `RawFilter` | `(Text)` | Backend-native filter expression passed through verbatim (for example, geo or vector filters) |

### `SortDirection` and `SortSpec`

- `SortDirection` (`Asc` or `Desc`) derives `Eq`, `Clone`, and `Debug`, and provides `reverse(&self) -> SortDirection` (`Asc.reverse() == Desc`, `Desc.reverse() == Asc`).
- `SortSpec` (`{ public field: Text, public direction: SortDirection }`) implements `PartialEq`, `Eq`, `Clone`, and `Debug`.

### `SearchQuery`

`SearchQuery` derives `Clone` and `Debug`. Refinement types enforce pagination bounds statically and at runtime boundaries:

| Field | Type | Meaning |
| --- | --- | --- |
| `q` | `Text` | Free-text search string; empty string matches all documents. |
| `filter` | `Maybe<SearchFilter>` | Optional filter predicate constraining matched documents. |
| `sort` | `List<SortSpec>` | Ordered sort keys; the first entry is the primary sort. |
| `facets` | `List<Text>` | Attributes for which to compute facet value counts. |
| `limit` | `Int { >= 1, <= 1000 }` | Maximum hits returned on this page (`1..=1000` inclusive). |
| `offset` | `Int { >= 0 }` | Nonnegative pagination offset. |
| `fields` | `List<Text>` | Projection of attributes to return (empty = all fields). Include `"id"` when using explicit projections with Meilisearch so hit decoding can read the identifier. |
| `highlight` | `List<Text>` | Attributes to highlight; returned per hit inside `SearchHit.formatted`. |

Use `search_query_match_all(limit: Int { >= 1, <= 1000 }, offset: Int { >= 0 }) -> SearchQuery` to construct a match-all page with empty `q`, `filter: Maybe.None`, and empty `sort`, `facets`, `fields`, and `highlight` lists.

## Results and index configuration

### `SearchHit`, `FacetDistribution`, and `SearchResults`

All three result types derive `Clone` and `Debug` with public fields:

| Type | Fields |
| --- | --- |
| `SearchHit` | `id: Text`, `document: JsonValue`, `score: Maybe<Float>`, `formatted: Maybe<JsonValue>` |
| `FacetDistribution` | `field: Text`, `values: List<(Text, Int)>` |
| `SearchResults` | `hits: List<SearchHit>`, `estimated_total_hits: Int { >= 0 }`, `offset: Int { >= 0 }`, `facets: List<FacetDistribution>`, `processing_ms: Int { >= 0 }` |

### `IndexConfig`

`IndexConfig` derives `Clone` and `Debug` with eight public fields: `primary_key: Text`, `searchable_attributes: List<Text>`, `filterable_attributes: List<Text>`, `sortable_attributes: List<Text>`, `stop_words: List<Text>`, `synonyms: List<(Text, List<Text>)>`, `distinct_attribute: Maybe<Text>`, and `ranking_rules: List<Text>`.

`index_config_default(primary_key: Text) -> IndexConfig` initializes empty attribute/stop-word/synonym lists, `distinct_attribute: Maybe.None`, and the default ranking rules `["words", "typo", "proximity", "attribute", "sort", "exactness"]`.

## `SearchIndex` protocol

Every concrete search adapter implements these six `async` methods:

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

| Method | Success contract |
| --- | --- |
| `search` | Executes the typed query and returns a validated `SearchResults` page. |
| `upsert_documents` | Submits a document batch; documents matching an existing primary key are replaced. |
| `delete_document` | Submits deletion of a single document by primary key `id`. |
| `delete_by_filter` | Deletes documents matching `filter` and returns a count (see Meilisearch async note below). |
| `configure` | Applies index settings; unsupported settings are ignored per adapter rules. |
| `health` | Probes backend availability with a lightweight round-trip. |

## Error taxonomy

`SearchError` implements `Display`, `Debug`, `Clone`, `PartialEq`, and `Eq`:

| Variant | Payload | Meaning |
| --- | --- | --- |
| `Network` | `(Text)` | Transport or HTTP client failure reaching the search service. |
| `InvalidQuery` | `(Text)` | Malformed or backend-unsupported query or filter. |
| `IndexNotFound` | `(Text)` | Target index does not exist (mapped from HTTP 404 by Meilisearch). |
| `DocumentNotFound` | `(Text)` | Requested document identifier does not exist. |
| `SchemaConflict` | `(Text)` | Index schema or primary-key conflict. |
| `TooManyDocuments` | `{ public count: Int, public limit: Int }` | Batch upsert exceeded backend document count cap. |
| `Backend` | `(Text)` | Non-2xx backend response, malformed JSON, negative response counts, missing hit ID, or task failure/timeout. |

## In-memory adapter (`core.search.memory`)

`MemorySearchIndex` provides a thread-safe (`Mutex`, `Send`, `Sync`), zero-network `SearchIndex` adapter for local full-text search, development, and deterministic offline testing of code generic over `S: SearchIndex`.

- **Query engine:** case-insensitive conjunctive full-text matching across `searchable_attributes` (or all string fields when empty), honoring `stop_words` and bidirectional `synonyms`.
- **Typed filters:** evaluates `Eq` (including array membership), `Gt`, `Gte`, `Lt`, `Lte`, `In`, `And`, `Or`, and `Not`; rejects backend-specific `RawFilter` with `SearchError.InvalidQuery`.
- **Sorting, distinct, facets & projection:** stable multi-key `SortSpec` sorting (missing values sorted last, ties broken by relevance score and document `id`), `distinct_attribute` deduplication, full `FacetDistribution` aggregation computed before pagination, `offset`/`limit` slicing with accurate `estimated_total_hits`, field projection (`query.fields`), and `<em>...</em>` term highlighting in `SearchHit.formatted`.
- **Lifecycle helpers:** `MemorySearchIndex.new()` (`Default`), `MemorySearchIndex.with_config(config)`, `len(&self)`, `is_empty(&self)`, `clear(&self)`, `config(&self)`, and `Debug`. `delete_by_filter` returns the exact number of removed documents.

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

## Meilisearch v1 adapter (`core.search.meilisearch`)

`core.search.meilisearch` implements `SearchIndex` over the [Meilisearch v1 REST API](https://www.meilisearch.com/docs/reference/api/search/search-with-post) using any `C: HttpClient`. Requests authenticate with `Authorization: Bearer <api_key>`, set `Accept: application/json`, and carry `User-Agent: verum-meilisearch/0.1`.

| Item | Signature | Description |
| --- | --- | --- |
| `MeiliConfig` | *(private fields; `@derive(Clone, Debug)`)* | Endpoint `base_url`, `api_key`, `index_uid`, and `timeout_ms: Int { >= 1 }`. |
| `meili_config` | `fn meili_config(base_url: Text, api_key: Text, index_uid: Text) -> MeiliConfig` | Construct a configuration with default `timeout_ms = 10_000`. |
| `MeiliClient<C>` | `<C: HttpClient>` (`@derive(Clone, Debug)`) | Concrete `SearchIndex` adapter wrapping `MeiliConfig` and an `HttpClient`. |
| `meili_client` | `fn meili_client<C: HttpClient>(config: MeiliConfig, http: C) -> MeiliClient<C>` | Construct a `MeiliClient`. |
| `wait_for_task` | `async fn wait_for_task<C: HttpClient>(client: &MeiliClient<C>, task_uid: Int, timeout_s: Int) -> Result<(), SearchError>` | Poll `GET /tasks/{task_uid}` every second until status is `"succeeded"`, returning `SearchError.Backend` on `"failed"`, `"canceled"`, unknown status, or timeout. |

### Wire behavior and response validation

- `search` sends `POST /indexes/{uid}/search`, encoding `limit` and `offset` as JSON integers, `sort` entries as `"field:asc"` / `"field:desc"`, `fields` as `attributesToRetrieve`, and `highlight` as `attributesToHighlight`. Both string and integer hit `id` fields are accepted and exposed as `Text` while preserving the raw hit JSON in `SearchHit.document`. `_rankingScore` maps to `score` and `_formatted` maps to `formatted`. Negative counts (`estimatedTotalHits`/`totalHits`, `offset`, `processingTimeMs`, or facet counts) and hits lacking a string or integer `id` return `SearchError.Backend`.
- `upsert_documents` sends `POST /indexes/{uid}/documents` (an empty `docs` list succeeds locally without an HTTP call). When `Document.fields` is a `JsonValue.JsonObject`, the adapter inserts `"id"` from `Document.id`.
- `delete_document` sends `DELETE /indexes/{uid}/documents/{id}`; `delete_by_filter` sends `POST /indexes/{uid}/documents/delete`; `configure` sends `PATCH /indexes/{uid}/settings` for non-empty settings fields; `health` sends `GET /health`.

:::warning{title="Current Meilisearch adapter limitations"}
- **Async task UIDs are not surfaced by `SearchIndex` methods:** Meilisearch executes indexing mutations asynchronously and returns `{ "taskUid": ... }`. `upsert_documents`, `delete_document`, `delete_by_filter`, and `configure` currently discard that response body (`delete_by_filter` always returns `Result.Ok(0)`). To block on indexing visibility with `wait_for_task`, obtain the `task_uid` separately through Meilisearch's `/tasks` endpoint.
- **`MeiliConfig.timeout_ms` is not wired to the HTTP transport:** `MeiliClient` delegates requests to the caller's `HttpClient` without attaching a per-request timeout from `MeiliConfig.timeout_ms`. Configure request timeouts on the `HttpClient` instance you pass to `meili_client`.
- **Object documents only:** `upsert_documents` injects `Document.id` only when `Document.fields` is a `JsonValue.JsonObject`; non-object values are passed through unmodified and will be rejected by Meilisearch.
:::

## Implementing a new backend adapter

To add another search engine adapter, implement `SearchIndex` for a type bound to one index: translate `SearchFilter`, `SortSpec`, field projection, and pagination into backend requests; report unsupported filters via `SearchError.InvalidQuery`; preserve backend status and error bodies in `SearchError.Backend`; and validate both valid and malformed response payloads.

## Status

| File | Status | Notes |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Root re-exports of `types` and `MemorySearchIndex`. |
| `types.vr` | **partial** | [core-tests/search/types](https://github.com/verum-lang/verum/tree/main/core-tests/search/types) — typed query, filter, result, config, and error definitions covered under the interpreter. |
| `memory.vr` | **partial** | [core-tests/search/memory](https://github.com/verum-lang/verum/tree/main/core-tests/search/memory) — thread-safe in-memory `SearchIndex` adapter covered across full-text, filters, sorting, facets, distinct, pagination, projection, highlighting, and deletion under the interpreter. |
| `meilisearch/client.vr` | **partial** | [core-tests/search/meilisearch/client](https://github.com/verum-lang/verum/tree/main/core-tests/search/meilisearch/client) — Meilisearch v1 REST adapter covered under the interpreter over an offline mock `HttpClient` (config defaults, `search`, `upsert_documents`, `delete_document`, `delete_by_filter`, `configure`, `health`, `wait_for_task`, and 404/500 error mapping); live server integration and native AOT parity are tracked separately. |

## See also

- [`core.encoding`](/docs/stdlib/encoding) — `JsonValue`, `JsonMap`, `encode`, and `decode`.
- [`core.net`](/docs/stdlib/net) — `HttpClient`, `Request`, `Response`, and `Method`.
- [`core.storage`](/docs/stdlib/storage) — object-storage protocol following the same adapter pattern.
- [`core.cache`](/docs/stdlib/cache) — cache protocol following the same adapter pattern.
