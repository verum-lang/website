---
sidebar_position: 24
title: "검색 (search)"
description: "타입 지정 검색 쿼리를 구성하고 결과를 소비하며 인덱스를 Meilisearch HTTP 어댑터에 연결합니다."
status: unverified
locale: "ko"
canonicalId: "stdlib/search"
canonicalSha256: "6b8bd9e7a66b3623"
slug: "/ko/docs/stdlib/search"
---

# `core.search` {#core-search}

`SearchIndex`는 하나의 인덱스를 나타냅니다. 애플리케이션 코드는 `SearchQuery`를 제공하고 `SearchResults`를 받습니다. 어댑터는 검색 서비스 위에서 동일한 프로토콜을 구현합니다. 표준 라이브러리는 호출자가 제공한 `HttpClient`로 구동되는 Meilisearch 어댑터를 제공합니다.

## 문서 모델 {#document-model}

`Document`는 두 개의 공개 필드를 가집니다. `id: Text`는 업서트(upsert) 및 삭제 시 문서를 식별합니다. `fields: JsonValue`는 페이로드를 보관합니다. Meilisearch 문서에는 JSON 객체를 사용하십시오.

## 쿼리 모델 {#query-model}

다음 함수들은 쿼리를 구성하고 첫 번째 결과를 읽습니다. 애플리케이션과 어댑터는 모듈 경계를 넘어 쿼리를 구성하고, 필터 페이로드를 매칭하며, 결과를 읽을 수 있습니다.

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

빈 쿼리 문자열은 모든 문서와 일치합니다. `search_query_match_all(limit, offset)`은 빈 필터, 정렬 및 프로젝션 설정으로 해당 쿼리를 생성합니다. 페이지 크기는 1 이상 1000 이하입니다. 오프셋은 음이 아닌 정수입니다. 어댑터는 두 값을 모두 JSON 정수로 인코딩합니다.

| 쿼리 필드 | 용도 |
| --- | --- |
| `filter` | `Eq`, `Gt`, `Gte`, `Lt` 또는 `Lte`로 필드를 비교합니다. 포함 여부는 `In`, 그룹화는 `And`와 `Or`, 부정은 `Not(Heap.new(filter))`를 사용합니다. `RawFilter`는 백엔드 표현식을 그대로 전달합니다. |
| `sort` | 필드 이름과 정렬 방향의 순서 있는 목록입니다. 첫 번째 항목이 기본 정렬 기준입니다. |
| `facets` | 일치하는 값의 개수를 요청할 속성들입니다. |
| `fields` | 조회할 속성들입니다. Meilisearch에서 식별된 검색 결과(hit)를 소비할 때는 명시적 프로젝션에 `id`를 포함하십시오. |
| `highlight` | 강조 표시할 속성들입니다. 백엔드가 제공할 경우 포맷팅된 결과가 각 검색 결과와 함께 제공됩니다. |

## 검색 결과 및 전체 결과 {#hit-results}

`SearchHit.id`는 문서를 식별합니다. `document`는 반환된 JSON을 유지하고, `score`는 선택적 부동 소수점 순위 점수이며, `formatted`는 선택적 JSON입니다. Meilisearch는 텍스트 식별자뿐만 아니라 정수 문서 식별자도 허용합니다. 어댑터는 두 가지 모두를 타입 지정 검색 결과에서 텍스트로 노출하며 원본 JSON은 `document`에 보존합니다. [Meilisearch 검색 API](https://www.meilisearch.com/docs/reference/api/search/search-with-post)

`SearchResults`는 검색 결과 목록, 추정 총개수, 페이지 오프셋, 밀리초 단위의 처리 시간 및 패싯 분포를 포함합니다. 각 `FacetDistribution`은 속성 이름을 지정하고 값/개수 쌍의 목록을 보관합니다. 유효하지 않은 응답 개수와 사용 가능한 식별자가 없는 검색 결과는 `SearchError.Backend`를 발생시킵니다.

## IndexConfig {#indexconfig}

`index_config_default(primary_key)`는 기본 순위 지정 규칙을 사용하여 인덱스 구성을 생성합니다. 공개 필드는 기본 키, 검색 가능/필터링 가능/정렬 가능 속성, 불용어(stop words), 동의어, 선택적 고유(distinct) 속성 및 순위 지정 규칙을 지정합니다. 동의어는 용어와 대안 목록의 쌍입니다.

## SearchIndex 프로토콜 {#searchindex-protocol}

| 연산 | 성공 시 결과 |
| --- | --- |
| `search` | 타입이 지정된 검색 결과 페이지. |
| `upsert_documents` | 문서 배치 제출 완료. |
| `delete_document` | 문서 ID를 통한 삭제 요청 제출 완료. |
| `delete_by_filter` | 정수. 현재 Meilisearch 어댑터는 작업 제출 시 0을 반환합니다. 삭제된 개수는 작업 상세 정보에서 별도로 확인할 수 있습니다. |
| `configure` | 인덱스 설정 제출 완료. |
| `health` | 백엔드 상태 확인 요청 완료. |

Meilisearch는 인덱스 변경 사항을 비동기적으로 처리합니다. 제출에 성공했더라도 검색 결과에 즉시 반영되지 않을 수 있습니다. 작업 UID가 있는 경우 `wait_for_task`는 완료, 실패, 취소 또는 타임아웃될 때까지 폴링합니다.

## 오류 표면 {#error-surface}

모든 프로토콜 연산은 `SearchError`를 포함한 `Result`를 반환합니다. 배리언트들은 네트워크 및 백엔드 실패, 유효하지 않은 쿼리, 누락된 인덱스 또는 문서, 스키마 충돌 및 과도한 크기의 배치를 구분합니다. `TooManyDocuments`는 제출된 개수와 제한치를 노출합니다.

## 새 백엔드를 위한 어댑터 계약 {#adapter-contract-for-new-backends}

인덱스에 바인딩된 타입에 대해 `SearchIndex`를 구현하십시오. 쿼리 필터, 정렬 순서, 프로젝션 및 페이지네이션을 백엔드 요청으로 변환하십시오. 지원되지 않는 필터는 `SearchError.InvalidQuery`로 보고하고 백엔드 오류를 보존하십시오. 유효한 응답과 잘못된 형식의 데이터 모두로 결과 디코딩을 검증하십시오.
