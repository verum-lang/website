---
sidebar_position: 24
title: search
description: Construct typed search queries, consume results and connect an index to the Meilisearch HTTP adapter.
status: regression-only
---

# `core.search`

A `SearchIndex` represents one index. Application code supplies a `SearchQuery` and receives `SearchResults`. An adapter implements the same protocol over a search service. The standard library provides a Meilisearch adapter backed by a caller-supplied `HttpClient`.

## Document model

A `Document` has two public fields. Its `id: Text` identifies the document during upsert and deletion. Its `fields: JsonValue` holds the payload. Use a JSON object for a Meilisearch document.

## Query model

The following functions build a query and read the first result. Applications and adapters can construct the query, match filter payloads and read results across module boundaries.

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

An empty query string matches all documents. `search_query_match_all(limit, offset)` constructs that query with empty filter, sort and projection settings. The page size ranges from 1 to 1000 inclusive. The offset is a nonnegative integer. The adapter encodes both as JSON integers.

| Query field | Use |
| --- | --- |
| `filter` | Compare fields with `Eq`, `Gt`, `Gte`, `Lt` or `Lte`. Use `In` for membership, `And` and `Or` for groups, and `Not(Heap.new(filter))` for negation. `RawFilter` passes a backend expression through verbatim. |
| `sort` | Ordered list of field names and directions. The first entry is the primary sort. |
| `facets` | Attributes for which to request matching value counts. |
| `fields` | Attributes to retrieve. Include `id` in an explicit projection when consuming identified hits from Meilisearch. |
| `highlight` | Attributes to highlight. The formatted result accompanies each hit when the backend supplies it. |

## Hit + Results

`SearchHit.id` identifies the document. `document` retains the returned JSON, `score` is an optional floating-point ranking score and `formatted` is optional JSON. Meilisearch accepts integer document identifiers as well as text identifiers. Its adapter exposes both as text in the typed hit and preserves the original JSON in `document`. [Meilisearch search API](https://www.meilisearch.com/docs/reference/api/search/search-with-post)

`SearchResults` carries the hits, estimated total, page offset, processing time in milliseconds and facet distributions. Each `FacetDistribution` names an attribute and holds a list of value/count pairs. Invalid response counts and hits without a usable identifier produce `SearchError.Backend`.

## IndexConfig

`index_config_default(primary_key)` creates an index configuration with the default ranking rules. Its public fields specify the primary key, searchable, filterable and sortable attributes, stop words, synonyms, the optional distinct attribute and the ranking rules. Synonyms are pairs of a term and a list of alternatives.

## SearchIndex protocol

| Operation | Result on success |
| --- | --- |
| `search` | The typed search page. |
| `upsert_documents` | Submission of a batch of documents. |
| `delete_document` | Submission of a deletion by document ID. |
| `delete_by_filter` | An integer. The Meilisearch adapter currently returns zero on task submission. The deletion count becomes available separately in task details. |
| `configure` | Submission of settings for the index. |
| `health` | Completion of the backend health request. |

Meilisearch processes index changes asynchronously. A successful submission can precede visibility in search. When you have a task UID, `wait_for_task` polls until completion, failure, cancellation or timeout.

## Error surface

Every protocol operation returns a `Result` with `SearchError`. The variants distinguish network and backend failures, invalid queries, missing indexes or documents, schema conflicts and oversized batches. `TooManyDocuments` exposes the submitted count and limit.

## Adapter contract for new backends

Implement `SearchIndex` for a type bound to an index. Translate query filters, order, projection and pagination into the backend request. Report unsupported filters as `SearchError.InvalidQuery` and preserve backend errors. Exercise result decoding with both valid replies and malformed data.
