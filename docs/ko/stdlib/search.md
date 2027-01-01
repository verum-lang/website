---
sidebar_position: 24
title: "검색 (search)"
description: "백엔드 비의존 전문 검색 및 패싯 검색 프로토콜(SearchIndex), 타입 지정 쿼리/필터 대수, 스레드 안전 인메모리 MemorySearchIndex 어댑터 및 Meilisearch v1 REST 어댑터입니다."
status: partial
status_detail: "SearchIndex 프로토콜, 타입 지정 쿼리/필터 대수, 스레드 안전 MemorySearchIndex 및 오프라인 Meilisearch v1 REST 어댑터 왕복(모의 HttpClient, wait_for_task, 오류 매핑)은 core-tests/search/{types, memory, meilisearch/client} 전반에서 인터프리터 partial 커버리지를 갖추고 있으며, 라이브 Meilisearch 서버 통합과 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/search"
canonicalSha256: "5dcd016130fee92b"
slug: "/ko/docs/stdlib/search"
---

# `core.search` — 전문 검색 및 패싯 검색 {#core-search-full-text-and-faceted-search}

`core.search`는 **Ring 5 (domain)**에서 백엔드 비의존적 검색 추상화를 정의합니다. 애플리케이션 코드는 타입이 지정된 `SearchQuery`, `SearchFilter` 및 `SearchResults` 값을 사용하여 `SearchIndex` 프로토콜에 맞춰 작성하고, 생성 시점에 구체적인 백엔드 어댑터를 선택합니다 — 네트워크가 필요 없고 스레드 안전한 `MemorySearchIndex`(`core.search.memory`, 루트에서도 재내보냄) 또는 호출자가 제공한 임의의 `core.net.http.HttpClient` 위에서 동작하는 `core.search.meilisearch`의 `MeiliClient<C>` 중 하나를 선택할 수 있습니다.

프로토콜 타입, 생성자 및 `MemorySearchIndex`는 루트(`mount core.search.{SearchIndex, MemorySearchIndex, SearchQuery, SearchFilter, SortSpec, SortDirection, Document, IndexConfig, SearchError, search_query_match_all, index_config_default};`)에서 마운트하고, Meilisearch 어댑터는 `core.search.meilisearch`에서 마운트하십시오.

## 검색 API 선택하기 {#choosing-a-search-api}

| 필요한 기능 | 사용할 항목 | 모듈 |
| --- | --- | --- |
| 백엔드 비의존적 쿼리, 문서 업서트(upsert) 및 인덱스 설정 | `SearchIndex` 프로토콜, `SearchQuery`, `Document`, `IndexConfig` | `core.search.types`(`core.search`에서 재내보냄) |
| 단위 테스트나 임베디드 워크로드를 위한 무네트워크·스레드 안전 인프로세스 전문 검색 및 패싯 검색 | `MemorySearchIndex` | `core.search.memory`(`core.search`에서 재내보냄) |
| 임의의 `core.net.http.HttpClient` 위에서 동작하는 프로덕션 Meilisearch v1 서버 | `MeiliClient<C>`, `meili_config`, `meili_client`, `wait_for_task` | `core.search.meilisearch` |
| 백엔드 네이티브 탈출구(escape hatch)를 갖춘 조합 가능한 불리언 및 비교 술어 | `SearchFilter`(`Eq`..`Lte`, `In`, `And`, `Or`, `Not`, `RawFilter`) | `core.search.types` |
| 단일 파일 내 관계형 테이블과 함께 사용하는 임베디드 SQLite FTS5 전문 인덱스 | [`core.database`](/ko/docs/stdlib/database)(`core.database.sqlite.native.fts5`) | `core.database.sqlite.native` |

## 빠른 시작 {#quick-start}

### 순수 쿼리 및 인덱스 설정 빌더 (서버 없이 실행 가능) {#pure-query-builder}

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

### `HttpClient`를 통한 `MeiliClient` 연결 {#connecting-meiliclient}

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

    // 쿼리하기 전에 필터링 및 정렬 가능한 속성을 구성합니다.
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];
    index.configure(&settings).await?;

    // 문서를 업서트합니다 (Meilisearch의 경우 fields는 JSON 객체여야 합니다).
    let mut fields = JsonMap.new();
    fields.insert("name", json_string("verum-http"));
    fields.insert("language", json_string("verum"));
    fields.insert("stable", json_bool(true));
    let docs: List<Document> = [Document { id: "pkg-1", fields: json_object(fields) }];
    index.upsert_documents(&docs).await?;

    // 필터링, 정렬, 패싯이 적용된 쿼리를 실행합니다.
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

## 모듈 레이아웃 {#module-layout}

| 모듈 | 내보내기 항목 |
| --- | --- |
| `core.search` | `core.search.types`의 모든 타입과 헬퍼 함수 및 `MemorySearchIndex`의 루트 재내보내기. |
| `core.search.types` | `SearchIndex` 프로토콜, `Document`, `SearchFilter`, `SortDirection`, `SortSpec`, `SearchQuery`, `SearchHit`, `FacetDistribution`, `SearchResults`, `IndexConfig`, `SearchError`, `search_query_match_all`, `index_config_default`. |
| `core.search.memory` | `MemorySearchIndex` — 스레드 안전(`Mutex`, `Send`, `Sync`) 인프로세스 전문 검색 및 패싯 `SearchIndex` 어댑터. |
| `core.search.meilisearch` | `MeiliConfig`, `MeiliClient`, `meili_config`, `meili_client`, `wait_for_task` 재내보내기. |
| `core.search.meilisearch.client` | `SearchIndex`의 Meilisearch v1 HTTP 구현. |

## 문서 및 쿼리 모델 {#document-and-query-model}

### `Document` {#document}

`Document`는 `PartialEq`, `Clone` 및 `Debug`를 파생하며 두 개의 공개 필드를 노출합니다:

| 필드 | 타입 | 역할 |
| --- | --- | --- |
| `id` | `Text` | 업서트(upsert) 및 삭제에 사용되는 안정적인 문서 식별자. |
| `fields` | `JsonValue` | 색인된 문서 페이로드(전문, 패싯 및 정렬 속성). Meilisearch를 대상으로 할 때는 `JsonValue.JsonObject`를 제공하십시오. |

### `SearchFilter` {#searchfilter}

`SearchFilter`는 `Clone`과 `Debug`를 파생하며 명시적 백엔드 탈출구(escape hatch)를 갖춘 타입 지정 필터 대수를 모델링합니다:

| 배리언트 | 페이로드 | 의미론 |
| --- | --- | --- |
| `Eq` | `{ public field: Text, public value: JsonValue }` | `field = value` |
| `Gt` | `{ public field: Text, public value: JsonValue }` | `field > value` |
| `Gte` | `{ public field: Text, public value: JsonValue }` | `field >= value` |
| `Lt` | `{ public field: Text, public value: JsonValue }` | `field < value` |
| `Lte` | `{ public field: Text, public value: JsonValue }` | `field <= value` |
| `In` | `{ public field: Text, public values: List<JsonValue> }` | `field IN [values...]` |
| `And` | `(List<SearchFilter>)` | 모든 자식 술어의 논리곱(AND) |
| `Or` | `(List<SearchFilter>)` | 모든 자식 술어의 논리합(OR) |
| `Not` | `(Heap<SearchFilter>)` | 감싸진 술어의 부정(NOT) |
| `RawFilter` | `(Text)` | 그대로 전달되는 백엔드 네이티브 필터 표현식(예: 지리 또는 벡터 필터) |

### `SortDirection` 및 `SortSpec` {#sortdirection-and-sortspec}

- `SortDirection`(`Asc` 또는 `Desc`)은 `Eq`, `Clone` 및 `Debug`를 파생하며 `reverse(&self) -> SortDirection`(`Asc.reverse() == Desc`, `Desc.reverse() == Asc`)을 제공합니다.
- `SortSpec`(`{ public field: Text, public direction: SortDirection }`)은 `PartialEq`, `Eq`, `Clone` 및 `Debug`를 구현합니다.

### `SearchQuery` {#searchquery}

`SearchQuery`는 `Clone`과 `Debug`를 파생합니다. 정제 타입(refinement type)이 정적으로 그리고 런타임 경계에서 페이지네이션 범위를 강제합니다:

| 필드 | 타입 | 의미 |
| --- | --- | --- |
| `q` | `Text` | 자유 텍스트 검색 문자열; 빈 문자열은 모든 문서와 일치합니다. |
| `filter` | `Maybe<SearchFilter>` | 일치하는 문서를 제한하는 선택적 필터 술어. |
| `sort` | `List<SortSpec>` | 정렬된 정렬 키; 첫 번째 항목이 기본 정렬입니다. |
| `facets` | `List<Text>` | 패싯 값 개수를 계산할 속성 목록. |
| `limit` | `Int { >= 1, <= 1000 }` | 이 페이지에서 반환되는 최대 결과 수(`1..=1000` 포함). |
| `offset` | `Int { >= 0 }` | 음이 아닌 페이지네이션 오프셋. |
| `fields` | `List<Text>` | 반환할 속성의 투영(비어 있으면 모든 필드). Meilisearch에서 명시적 투영을 사용할 때는 결과 디코딩이 식별자를 읽을 수 있도록 `"id"`를 포함하십시오. |
| `highlight` | `List<Text>` | 강조 표시할 속성; 각 결과의 `SearchHit.formatted` 내부에 반환됩니다. |

빈 `q`, `filter: Maybe.None`, 그리고 빈 `sort`, `facets`, `fields`, `highlight` 리스트를 가진 전체 일치 페이지를 구성하려면 `search_query_match_all(limit: Int { >= 1, <= 1000 }, offset: Int { >= 0 }) -> SearchQuery`를 사용하십시오.

## 결과 및 인덱스 구성 {#results-and-index-configuration}

### `SearchHit`, `FacetDistribution` 및 `SearchResults` {#searchhit-facetdistribution-and-searchresults}

세 결과 타입 모두 공개 필드와 함께 `Clone`과 `Debug`를 파생합니다:

| 타입 | 필드 |
| --- | --- |
| `SearchHit` | `id: Text`, `document: JsonValue`, `score: Maybe<Float>`, `formatted: Maybe<JsonValue>` |
| `FacetDistribution` | `field: Text`, `values: List<(Text, Int)>` |
| `SearchResults` | `hits: List<SearchHit>`, `estimated_total_hits: Int { >= 0 }`, `offset: Int { >= 0 }`, `facets: List<FacetDistribution>`, `processing_ms: Int { >= 0 }` |

### `IndexConfig` {#indexconfig}

`IndexConfig`는 여덟 개의 공개 필드(`primary_key: Text`, `searchable_attributes: List<Text>`, `filterable_attributes: List<Text>`, `sortable_attributes: List<Text>`, `stop_words: List<Text>`, `synonyms: List<(Text, List<Text>)>`, `distinct_attribute: Maybe<Text>`, `ranking_rules: List<Text>`)와 함께 `Clone`과 `Debug`를 파생합니다.

`index_config_default(primary_key: Text) -> IndexConfig`는 빈 속성/불용어/동의어 리스트, `distinct_attribute: Maybe.None`, 그리고 기본 순위 규칙 `["words", "typo", "proximity", "attribute", "sort", "exactness"]`로 초기화합니다.

## `SearchIndex` 프로토콜 {#searchindex-protocol}

모든 구체적인 검색 어댑터는 다음 여섯 개의 `async` 메서드를 구현합니다:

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

| 메서드 | 성공 계약 |
| --- | --- |
| `search` | 타입 지정 쿼리를 실행하고 검증된 `SearchResults` 페이지를 반환합니다. |
| `upsert_documents` | 문서 배치를 제출합니다. 기존 기본 키와 일치하는 문서는 교체됩니다. |
| `delete_document` | 기본 키 `id`로 단일 문서 삭제를 제출합니다. |
| `delete_by_filter` | `filter`와 일치하는 문서를 삭제하고 개수를 반환합니다(아래 Meilisearch 비동기 참고 사항 참조). |
| `configure` | 인덱스 설정을 적용합니다. 지원되지 않는 설정은 어댑터 규칙에 따라 무시됩니다. |
| `health` | 가벼운 왕복 요청으로 백엔드 가용성을 점검합니다. |

## 오류 분류 {#error-taxonomy}

`SearchError`는 `Display`, `Debug`, `Clone`, `PartialEq` 및 `Eq`를 구현합니다:

| 배리언트 | 페이로드 | 의미 |
| --- | --- | --- |
| `Network` | `(Text)` | 검색 서비스에 도달하는 중 발생한 전송 또는 HTTP 클라이언트 실패. |
| `InvalidQuery` | `(Text)` | 잘못된 형식이거나 백엔드에서 지원하지 않는 쿼리 또는 필터. |
| `IndexNotFound` | `(Text)` | 대상 인덱스가 존재하지 않음(Meilisearch에서 HTTP 404로부터 매핑됨). |
| `DocumentNotFound` | `(Text)` | 요청된 문서 식별자가 존재하지 않음. |
| `SchemaConflict` | `(Text)` | 인덱스 스키마 또는 기본 키 충돌. |
| `TooManyDocuments` | `{ public count: Int, public limit: Int }` | 배치 업서트가 백엔드의 문서 수 상한을 초과함. |
| `Backend` | `(Text)` | 2xx가 아닌 백엔드 응답, 잘못된 JSON, 음수 응답 개수, 누락된 결과 ID, 또는 태스크 실패/타임아웃. |

## 인메모리 어댑터 (`core.search.memory`) {#in-memory-adapter-core-search-memory}

`MemorySearchIndex`는 로컬 전문 검색, 개발 및 `S: SearchIndex`에 제네릭한 코드의 결정적 오프라인 테스트를 위해 스레드 안전(`Mutex`, `Send`, `Sync`)하고 네트워크를 사용하지 않는 `SearchIndex` 어댑터를 제공합니다.

- **쿼리 엔진:** `searchable_attributes`(비어 있으면 모든 문자열 필드)에 대해 대소문자를 구분하지 않는 논리곱 전문 매칭을 수행하며, `stop_words`와 양방향 `synonyms`를 반영합니다.
- **타입 지정 필터:** `Eq`(배열 멤버십 포함), `Gt`, `Gte`, `Lt`, `Lte`, `In`, `And`, `Or` 및 `Not`을 평가하고, 백엔드 전용 `RawFilter`는 `SearchError.InvalidQuery`로 거부합니다.
- **정렬, 중복 제거, 패싯 및 투영:** 안정적인 다중 키 `SortSpec` 정렬(누락 값은 마지막에 배치하고 동률은 관련성 점수와 문서 `id`로 판별), `distinct_attribute` 중복 제거, 페이지네이션 이전에 계산되는 전체 `FacetDistribution` 집계, 정확한 `estimated_total_hits`를 갖춘 `offset`/`limit` 슬라이싱, 필드 투영(`query.fields`), 그리고 `SearchHit.formatted` 내의 `<em>...</em>` 용어 강조 표시를 지원합니다.
- **생명 주기 헬퍼:** `MemorySearchIndex.new()`(`Default`), `MemorySearchIndex.with_config(config)`, `len(&self)`, `is_empty(&self)`, `clear(&self)`, `config(&self)` 및 `Debug`. `delete_by_filter`는 제거된 문서의 정확한 개수를 반환합니다.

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

## Meilisearch v1 어댑터 (`core.search.meilisearch`) {#meilisearch-v1-adapter-core-search-meilisearch}

`core.search.meilisearch`는 임의의 `C: HttpClient`를 사용하여 [Meilisearch v1 REST API](https://www.meilisearch.com/docs/reference/api/search/search-with-post) 위에서 `SearchIndex`를 구현합니다. 요청은 `Authorization: Bearer <api_key>`로 인증하고, `Accept: application/json`을 설정하며, `User-Agent: verum-meilisearch/0.1`을 전달합니다.

| 항목 | 시그니처 | 설명 |
| --- | --- | --- |
| `MeiliConfig` | *(비공개 필드; `@derive(Clone, Debug)`)* | 엔드포인트 `base_url`, `api_key`, `index_uid` 및 `timeout_ms: Int { >= 1 }`. |
| `meili_config` | `fn meili_config(base_url: Text, api_key: Text, index_uid: Text) -> MeiliConfig` | 기본 `timeout_ms = 10_000`으로 구성을 생성합니다. |
| `MeiliClient<C>` | `<C: HttpClient>` (`@derive(Clone, Debug)`) | `MeiliConfig`와 `HttpClient`를 감싸는 구체적인 `SearchIndex` 어댑터. |
| `meili_client` | `fn meili_client<C: HttpClient>(config: MeiliConfig, http: C) -> MeiliClient<C>` | `MeiliClient`를 생성합니다. |
| `wait_for_task` | `async fn wait_for_task<C: HttpClient>(client: &MeiliClient<C>, task_uid: Int, timeout_s: Int) -> Result<(), SearchError>` | 상태가 `"succeeded"`가 될 때까지 매초 `GET /tasks/{task_uid}`를 폴링하며, `"failed"`, `"canceled"`, 알 수 없는 상태 또는 타임아웃 시 `SearchError.Backend`를 반환합니다. |

### 와이어 동작 및 응답 검증 {#wire-behavior-and-response-validation}

- `search`는 `POST /indexes/{uid}/search`를 전송하여 `limit`와 `offset`을 JSON 정수로, `sort` 항목을 `"field:asc"` / `"field:desc"`로, `fields`를 `attributesToRetrieve`로, `highlight`를 `attributesToHighlight`로 인코딩합니다. 문자열 및 정수 결과 `id` 필드가 모두 허용되며, `SearchHit.document`에 원시 결과 JSON을 보존한 채 `Text`로 노출됩니다. `_rankingScore`는 `score`로, `_formatted`는 `formatted`로 매핑됩니다. 음수 개수(`estimatedTotalHits`/`totalHits`, `offset`, `processingTimeMs` 또는 패싯 개수)와 문자열 또는 정수 `id`가 없는 결과는 `SearchError.Backend`를 반환합니다.
- `upsert_documents`는 `POST /indexes/{uid}/documents`를 전송합니다(빈 `docs` 리스트는 HTTP 호출 없이 로컬에서 성공합니다). `Document.fields`가 `JsonValue.JsonObject`일 때 어댑터는 `Document.id`로부터 `"id"`를 삽입합니다.
- `delete_document`는 `DELETE /indexes/{uid}/documents/{id}`를, `delete_by_filter`는 `POST /indexes/{uid}/documents/delete`를, `configure`는 비어 있지 않은 설정 필드에 대해 `PATCH /indexes/{uid}/settings`를, `health`는 `GET /health`를 전송합니다.

:::warning{title="현재 Meilisearch 어댑터 제한 사항"}
- **`SearchIndex` 메서드는 비동기 태스크 UID를 노출하지 않습니다:** Meilisearch는 색인 변경을 비동기로 실행하고 `{ "taskUid": ... }`를 반환합니다. `upsert_documents`, `delete_document`, `delete_by_filter` 및 `configure`는 현재 해당 응답 본문을 폐기합니다(`delete_by_filter`는 항상 `Result.Ok(0)`을 반환함). `wait_for_task`로 색인 가시성을 대기하려면 Meilisearch의 `/tasks` 엔드포인트를 통해 `task_uid`를 별도로 획득하십시오.
- **`MeiliConfig.timeout_ms`는 HTTP 전송 계층에 연결되어 있지 않습니다:** `MeiliClient`는 `MeiliConfig.timeout_ms`로부터 요청별 타임아웃을 붙이지 않고 호출자의 `HttpClient`에 요청을 위임합니다. 요청 타임아웃은 `meili_client`에 전달하는 `HttpClient` 인스턴스에서 구성하십시오.
- **객체 문서 전용:** `upsert_documents`는 `Document.fields`가 `JsonValue.JsonObject`일 때만 `Document.id`를 주입합니다. 객체가 아닌 값은 수정 없이 그대로 전달되며 Meilisearch에서 거부됩니다.
:::

## 새 백엔드 어댑터 구현하기 {#implementing-a-new-backend-adapter}

다른 검색 엔진 어댑터를 추가하려면 하나의 인덱스에 바인딩된 타입에 대해 `SearchIndex`를 구현하십시오: `SearchFilter`, `SortSpec`, 필드 투영 및 페이지네이션을 백엔드 요청으로 변환하고, 지원되지 않는 필터는 `SearchError.InvalidQuery`로 보고하며, 백엔드 상태와 오류 본문을 `SearchError.Backend`에 보존하고, 유효한 응답 페이로드와 잘못된 형식의 응답 페이로드를 모두 검증하십시오.

## 상태 {#status}

| 파일 | 상태 | 비고 |
| --- | --- | --- |
| `mod.vr` | **undocumented** | `types` 및 `MemorySearchIndex`의 루트 재내보내기. |
| `types.vr` | **partial** | [core-tests/search/types](https://github.com/verum-lang/verum/tree/main/core-tests/search/types) — 인터프리터에서 다루어지는 타입 지정 쿼리, 필터, 결과, 구성 및 오류 정의. |
| `memory.vr` | **partial** | [core-tests/search/memory](https://github.com/verum-lang/verum/tree/main/core-tests/search/memory) — 인터프리터에서 전문 검색, 필터, 정렬, 패싯, 중복 제거, 페이지네이션, 투영, 강조 표시 및 삭제 전반이 다루어지는 스레드 안전 인메모리 `SearchIndex` 어댑터. |
| `meilisearch/client.vr` | **partial** | [core-tests/search/meilisearch/client](https://github.com/verum-lang/verum/tree/main/core-tests/search/meilisearch/client) — 오프라인 모의 `HttpClient` 위에서 인터프리터로 다루어지는 Meilisearch v1 REST 어댑터(구성 기본값, `search`, `upsert_documents`, `delete_document`, `delete_by_filter`, `configure`, `health`, `wait_for_task` 및 404/500 오류 매핑); 라이브 서버 통합과 네이티브 AOT 동등성은 별도로 추적됩니다. |

## 함께 보기 {#see-also}

- [`core.encoding`](/ko/docs/stdlib/encoding) — `JsonValue`, `JsonMap`, `encode` 및 `decode`.
- [`core.net`](/ko/docs/stdlib/net) — `HttpClient`, `Request`, `Response` 및 `Method`.
- [`core.storage`](/ko/docs/stdlib/storage) — 동일한 어댑터 패턴을 따르는 객체 스토리지 프로토콜.
- [`core.cache`](/ko/docs/stdlib/cache) — 동일한 어댑터 패턴을 따르는 캐시 프로토콜.
