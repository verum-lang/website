---
sidebar_position: 24
title: search
description: "Niezależny od backendu protokół wyszukiwania pełnotekstowego i fasetowego (SearchIndex), typowana algebra zapytań i filtrów, bezpieczny wątkowo adapter pamięciowy MemorySearchIndex oraz adapter REST Meilisearch v1."
status: partial
status_detail: "Protokół SearchIndex, typowana algebra zapytań i filtrów, bezpieczny wątkowo MemorySearchIndex oraz testy pełnego cyklu offline adaptera REST Meilisearch v1 (atrapa HttpClient, wait_for_task, mapowanie błędów) mają częściowe pokrycie w interpreterze w core-tests/search/{types, memory, meilisearch/client}; integracja z działającym serwerem Meilisearch oraz parytet natywnego AOT są śledzone osobno."
locale: "pl"
canonicalId: "stdlib/search"
canonicalSha256: "5dcd016130fee92b"
slug: "/pl/docs/stdlib/search"
---

# `core.search` — Wyszukiwanie pełnotekstowe i fasetowe {#core-search-full-text-and-faceted-search}

`core.search` definiuje niezależną od backendu abstrakcję wyszukiwania w
**Pierścieniu 5 (domain)**. Kod aplikacji programuje wobec protokołu
`SearchIndex`, używając typowanych wartości `SearchQuery`, `SearchFilter` oraz
`SearchResults`, a w czasie konstrukcji wybiera konkretny adapter backendu —
bezsieciowy, bezpieczny wątkowo `MemorySearchIndex` (`core.search.memory`,
reeksportowany w katalogu głównym) albo `MeiliClient<C>` w
`core.search.meilisearch` nad dowolnym dostarczonym przez wywołującego klientem
`core.net.http.HttpClient`.

Montuj typy protokołu, konstruktory oraz `MemorySearchIndex` z katalogu głównego (`mount core.search.{SearchIndex, MemorySearchIndex, SearchQuery, SearchFilter, SortSpec, SortDirection, Document, IndexConfig, SearchError, search_query_match_all, index_config_default};`),
a adapter Meilisearch z `core.search.meilisearch`.

## Wybór API wyszukiwania {#choosing-a-search-api}

| Potrzeba | Użyj | Moduł |
| --- | --- | --- |
| Niezależne od backendu zapytania, wstawianie/aktualizacja dokumentów i ustawienia indeksu | Protokół `SearchIndex`, `SearchQuery`, `Document`, `IndexConfig` | `core.search.types` (reeksportowane w `core.search`) |
| Bezsieciowe, bezpieczne wątkowo wyszukiwanie pełnotekstowe i fasetowe wewnątrz procesu dla testów jednostkowych lub obciążeń wbudowanych | `MemorySearchIndex` | `core.search.memory` (reeksportowane w `core.search`) |
| Produkcyjny serwer Meilisearch v1 nad dowolnym `core.net.http.HttpClient` | `MeiliClient<C>`, `meili_config`, `meili_client`, `wait_for_task` | `core.search.meilisearch` |
| Komponowalne predykaty logiczne i porównania z natywną furtką ucieczki backendu | `SearchFilter` (`Eq`..`Lte`, `In`, `And`, `Or`, `Not`, `RawFilter`) | `core.search.types` |
| Wbudowane indeksy pełnotekstowe SQLite FTS5 obok tabel relacyjnych w jednym pliku | [`core.database`](/pl/docs/stdlib/database) (`core.database.sqlite.native.fts5`) | `core.database.sqlite.native` |

## Szybki start {#quick-start}

### Czysty konstruktor zapytań i ustawień indeksu (uruchamialny bez serwera) {#pure-query-builder}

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

### Łączenie `MeiliClient` przez `HttpClient` {#connecting-meiliclient}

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

    // Skonfiguruj atrybuty filtrowalne i sortowalne przed wykonaniem zapytań.
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];
    index.configure(&settings).await?;

    // Wstaw lub zaktualizuj dokument (pola muszą być obiektem JSON dla Meilisearch).
    let mut fields = JsonMap.new();
    fields.insert("name", json_string("verum-http"));
    fields.insert("language", json_string("verum"));
    fields.insert("stable", json_bool(true));
    let docs: List<Document> = [Document { id: "pkg-1", fields: json_object(fields) }];
    index.upsert_documents(&docs).await?;

    // Wykonaj zapytanie z filtrowaniem, sortowaniem i fasetami.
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

## Układ modułu {#module-layout}

| Moduł | Eksporty |
| --- | --- |
| `core.search` | Główne reeksporty wszystkich typów i funkcji pomocniczych z `core.search.types` oraz `MemorySearchIndex`. |
| `core.search.types` | Protokół `SearchIndex`, `Document`, `SearchFilter`, `SortDirection`, `SortSpec`, `SearchQuery`, `SearchHit`, `FacetDistribution`, `SearchResults`, `IndexConfig`, `SearchError`, `search_query_match_all`, `index_config_default`. |
| `core.search.memory` | `MemorySearchIndex` — bezpieczny wątkowo (`Mutex`, `Send`, `Sync`) wewnątrzprocesowy adapter `SearchIndex` do wyszukiwania pełnotekstowego i fasetowego. |
| `core.search.meilisearch` | Reeksportuje `MeiliConfig`, `MeiliClient`, `meili_config`, `meili_client`, `wait_for_task`. |
| `core.search.meilisearch.client` | Implementacja HTTP Meilisearch v1 protokołu `SearchIndex`. |

## Model dokumentu i zapytania {#document-and-query-model}

### `Document` {#document}

`Document` wyprowadza `PartialEq`, `Clone` i `Debug` oraz udostępnia dwa
publiczne pola:

| Pole | Typ | Rola |
| --- | --- | --- |
| `id` | `Text` | Stabilny identyfikator dokumentu używany przy wstawianiu/aktualizacji i usuwaniu. |
| `fields` | `JsonValue` | Indeksowany ładunek dokumentu (atrybuty pełnotekstowe, fasetowe i sortujące). Dla Meilisearch przekaż `JsonValue.JsonObject`. |

### `SearchFilter` {#searchfilter}

`SearchFilter` wyprowadza `Clone` i `Debug` oraz modeluje typowaną algebrę
filtrów z jawną furtką dla wyrażeń specyficznych dla backendu:

| Wariant | Ładunek | Semantyka |
| --- | --- | --- |
| `Eq` | `{ public field: Text, public value: JsonValue }` | `field = value` |
| `Gt` | `{ public field: Text, public value: JsonValue }` | `field > value` |
| `Gte` | `{ public field: Text, public value: JsonValue }` | `field >= value` |
| `Lt` | `{ public field: Text, public value: JsonValue }` | `field < value` |
| `Lte` | `{ public field: Text, public value: JsonValue }` | `field <= value` |
| `In` | `{ public field: Text, public values: List<JsonValue> }` | `field IN [values...]` |
| `And` | `(List<SearchFilter>)` | Koniunkcja wszystkich predykatów podrzędnych |
| `Or` | `(List<SearchFilter>)` | Alternatywa wszystkich predykatów podrzędnych |
| `Not` | `(Heap<SearchFilter>)` | Negacja opakowanego predykatu |
| `RawFilter` | `(Text)` | Wyrażenie filtru natywne dla backendu przekazywane dosłownie (np. filtry geograficzne lub wektorowe) |

### `SortDirection` i `SortSpec` {#sortdirection-and-sortspec}

- `SortDirection` (`Asc` lub `Desc`) wyprowadza `Eq`, `Clone` i `Debug` oraz
  udostępnia `reverse(&self) -> SortDirection` (`Asc.reverse() == Desc`,
  `Desc.reverse() == Asc`).
- `SortSpec` (`{ public field: Text, public direction: SortDirection }`)
  implementuje `PartialEq`, `Eq`, `Clone` oraz `Debug`.

### `SearchQuery` {#searchquery}

`SearchQuery` wyprowadza `Clone` i `Debug`. Typy uściślone (refinement types)
egzekwują granice stronicowania statycznie oraz na granicach czasu wykonania:

| Pole | Typ | Znaczenie |
| --- | --- | --- |
| `q` | `Text` | Napis wyszukiwania pełnotekstowego; pusty napis dopasowuje wszystkie dokumenty. |
| `filter` | `Maybe<SearchFilter>` | Opcjonalny predykat filtru ograniczający dopasowane dokumenty. |
| `sort` | `List<SortSpec>` | Uporządkowane klucze sortowania; pierwszy wpis to sortowanie główne. |
| `facets` | `List<Text>` | Atrybuty, dla których mają zostać obliczone liczniki wartości faset. |
| `limit` | `Int { >= 1, <= 1000 }` | Maksymalna liczba trafień zwracana na tej stronie (`1..=1000` włącznie). |
| `offset` | `Int { >= 0 }` | Nieujemne przesunięcie stronicowania. |
| `fields` | `List<Text>` | Projekcja atrybutów do zwrócenia (pusta = wszystkie pola). Przy jawnych projekcjach w Meilisearch dołącz `"id"`, aby dekodowanie trafień mogło odczytać identyfikator. |
| `highlight` | `List<Text>` | Atrybuty do wyróżnienia; zwracane dla każdego trafienia w `SearchHit.formatted`. |

Użyj `search_query_match_all(limit: Int { >= 1, <= 1000 }, offset: Int { >= 0 }) -> SearchQuery`,
aby skonstruować stronę dopasowującą wszystkie dokumenty z pustym `q`,
`filter: Maybe.None` oraz pustymi listami `sort`, `facets`, `fields` i
`highlight`.

## Wyniki i konfiguracja indeksu {#results-and-index-configuration}

### `SearchHit`, `FacetDistribution` i `SearchResults` {#searchhit-facetdistribution-and-searchresults}

Wszystkie trzy typy wyników wyprowadzają `Clone` i `Debug` z publicznymi polami:

| Typ | Pola |
| --- | --- |
| `SearchHit` | `id: Text`, `document: JsonValue`, `score: Maybe<Float>`, `formatted: Maybe<JsonValue>` |
| `FacetDistribution` | `field: Text`, `values: List<(Text, Int)>` |
| `SearchResults` | `hits: List<SearchHit>`, `estimated_total_hits: Int { >= 0 }`, `offset: Int { >= 0 }`, `facets: List<FacetDistribution>`, `processing_ms: Int { >= 0 }` |

### `IndexConfig` {#indexconfig}

`IndexConfig` wyprowadza `Clone` i `Debug` z ośmioma publicznymi polami:
`primary_key: Text`, `searchable_attributes: List<Text>`,
`filterable_attributes: List<Text>`, `sortable_attributes: List<Text>`,
`stop_words: List<Text>`, `synonyms: List<(Text, List<Text>)>`,
`distinct_attribute: Maybe<Text>` oraz `ranking_rules: List<Text>`.

`index_config_default(primary_key: Text) -> IndexConfig` inicjalizuje puste
listy atrybutów/stop-słów/synonimów, `distinct_attribute: Maybe.None` oraz
domyślne reguły rankingu `["words", "typo", "proximity", "attribute", "sort", "exactness"]`.

## Protokół `SearchIndex` {#searchindex-protocol}

Każdy konkretny adapter wyszukiwania implementuje poniższe sześć metod `async`:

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

| Metoda | Kontrakt sukcesu |
| --- | --- |
| `search` | Wykonuje typowane zapytanie i zwraca zwalidowaną stronę `SearchResults`. |
| `upsert_documents` | Przesyła partię dokumentów; dokumenty pasujące do istniejącego klucza głównego są zastępowane. |
| `delete_document` | Przesyła usunięcie pojedynczego dokumentu według klucza głównego `id`. |
| `delete_by_filter` | Usuwa dokumenty pasujące do `filter` i zwraca liczbę (zob. uwaga asynchroniczna dla Meilisearch poniżej). |
| `configure` | Stosuje ustawienia indeksu; nieobsługiwane ustawienia są ignorowane zgodnie z regułami adaptera. |
| `health` | Sprawdza dostępność backendu za pomocą lekkiego żądania. |

## Taksonomia błędów {#error-taxonomy}

`SearchError` implementuje `Display`, `Debug`, `Clone`, `PartialEq` oraz `Eq`:

| Wariant | Ładunek | Znaczenie |
| --- | --- | --- |
| `Network` | `(Text)` | Błąd transportu lub klienta HTTP podczas łączenia z usługą wyszukiwania. |
| `InvalidQuery` | `(Text)` | Zniekształcone lub nieobsługiwane przez backend zapytanie albo filtr. |
| `IndexNotFound` | `(Text)` | Docelowy indeks nie istnieje (mapowane z HTTP 404 przez Meilisearch). |
| `DocumentNotFound` | `(Text)` | Żądany identyfikator dokumentu nie istnieje. |
| `SchemaConflict` | `(Text)` | Konflikt schematu indeksu lub klucza głównego. |
| `TooManyDocuments` | `{ public count: Int, public limit: Int }` | Operacja zbiorcza upsert przekroczyła limit liczby dokumentów backendu. |
| `Backend` | `(Text)` | Odpowiedź backendu spoza zakresu 2xx, niepoprawny JSON, ujemne liczniki w odpowiedzi, brakujący ID trafienia albo niepowodzenie/przekroczenie czasu zadania. |

## Adapter pamięciowy (`core.search.memory`) {#in-memory-adapter-core-search-memory}

`MemorySearchIndex` dostarcza bezpieczny wątkowo (`Mutex`, `Send`, `Sync`), bezsieciowy adapter `SearchIndex` do lokalnego wyszukiwania pełnotekstowego, prac programistycznych oraz deterministycznego testowania offline kodu generycznego względem `S: SearchIndex`.

- **Silnik zapytań:** niewrażliwe na wielkość liter, koniunkcyjne dopasowywanie pełnotekstowe w `searchable_attributes` (lub wszystkich polach napisowych, gdy lista jest pusta), z poszanowaniem `stop_words` oraz dwukierunkowych synonimów (`synonyms`).
- **Typowane filtry:** ewaluuje `Eq` (w tym przynależność do tablicy), `Gt`, `Gte`, `Lt`, `Lte`, `In`, `And`, `Or` oraz `Not`; odrzuca specyficzne dla backendu `RawFilter` z błędem `SearchError.InvalidQuery`.
- **Sortowanie, deduplikacja, fasety i projekcja:** stabilne wielokluczowe sortowanie `SortSpec` (brakujące wartości na końcu, remisy rozstrzygane według oceny trafności i `id` dokumentu), deduplikacja `distinct_attribute`, pełna agregacja `FacetDistribution` obliczana przed stronicowaniem, wycinanie `offset`/`limit` z dokładnym `estimated_total_hits`, projekcja pól (`query.fields`) oraz wyróżnianie terminów `<em>...</em>` w `SearchHit.formatted`.
- **Pomocniki cyklu życia:** `MemorySearchIndex.new()` (`Default`), `MemorySearchIndex.with_config(config)`, `len(&self)`, `is_empty(&self)`, `clear(&self)`, `config(&self)` oraz `Debug`. `delete_by_filter` zwraca dokładną liczbę usuniętych dokumentów.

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

## Adapter Meilisearch v1 (`core.search.meilisearch`) {#meilisearch-v1-adapter-core-search-meilisearch}

`core.search.meilisearch` implementuje `SearchIndex` nad
[REST API Meilisearch v1](https://www.meilisearch.com/docs/reference/api/search/search-with-post)
przy użyciu dowolnego `C: HttpClient`. Żądania uwierzytelniają się przez
`Authorization: Bearer <api_key>`, ustawiają `Accept: application/json` oraz
przesyłają `User-Agent: verum-meilisearch/0.1`.

| Element | Sygnatura | Opis |
| --- | --- | --- |
| `MeiliConfig` | *(pola prywatne; `@derive(Clone, Debug)`)* | Punkt końcowy `base_url`, `api_key`, `index_uid` oraz `timeout_ms: Int { >= 1 }`. |
| `meili_config` | `fn meili_config(base_url: Text, api_key: Text, index_uid: Text) -> MeiliConfig` | Tworzy konfigurację z domyślnym `timeout_ms = 10_000`. |
| `MeiliClient<C>` | `<C: HttpClient>` (`@derive(Clone, Debug)`) | Konkretny adapter `SearchIndex` opakowujący `MeiliConfig` i `HttpClient`. |
| `meili_client` | `fn meili_client<C: HttpClient>(config: MeiliConfig, http: C) -> MeiliClient<C>` | Tworzy instancję `MeiliClient`. |
| `wait_for_task` | `async fn wait_for_task<C: HttpClient>(client: &MeiliClient<C>, task_uid: Int, timeout_s: Int) -> Result<(), SearchError>` | Odpytuje `GET /tasks/{task_uid}` co sekundę aż do statusu `"succeeded"`, zwracając `SearchError.Backend` przy `"failed"`, `"canceled"`, nieznanym statusie lub przekroczeniu czasu. |

### Zachowanie w sieci i walidacja odpowiedzi {#wire-behavior-and-response-validation}

- `search` wysyła `POST /indexes/{uid}/search`, kodując `limit` i `offset` jako
  liczby całkowite JSON, wpisy `sort` jako `"field:asc"` / `"field:desc"`,
  `fields` jako `attributesToRetrieve` oraz `highlight` jako
  `attributesToHighlight`. Akceptowane są zarówno napisowe, jak i całkowite
  pola `id` trafienia, udostępniane jako `Text` przy jednoczesnym zachowaniu
  surowego JSON-a trafienia w `SearchHit.document`. `_rankingScore` mapuje się
  na `score`, a `_formatted` na `formatted`. Ujemne liczniki
  (`estimatedTotalHits`/`totalHits`, `offset`, `processingTimeMs` lub liczniki
  faset) oraz trafienia bez napisowego lub całkowitego `id` zwracają
  `SearchError.Backend`.
- `upsert_documents` wysyła `POST /indexes/{uid}/documents` (pusta lista `docs`
  kończy się sukcesem lokalnie bez wywołania HTTP). Gdy `Document.fields` jest
  typu `JsonValue.JsonObject`, adapter wstawia `"id"` z `Document.id`.
- `delete_document` wysyła `DELETE /indexes/{uid}/documents/{id}`;
  `delete_by_filter` wysyła `POST /indexes/{uid}/documents/delete`; `configure`
  wysyła `PATCH /indexes/{uid}/settings` dla niepustych pól ustawień; `health`
  wysyła `GET /health`.

:::warning{title="Obecne ograniczenia adaptera Meilisearch"}
- **Asynchroniczne identyfikatory zadań nie są zwracane przez metody `SearchIndex`:** Meilisearch wykonuje mutacje indeksowania asynchronicznie i zwraca `{ "taskUid": ... }`. `upsert_documents`, `delete_document`, `delete_by_filter` oraz `configure` obecnie odrzucają treść tej odpowiedzi (`delete_by_filter` zawsze zwraca `Result.Ok(0)`). Aby zaczekać na widoczność indeksowania za pomocą `wait_for_task`, pobierz `task_uid` osobno poprzez punkt końcowy `/tasks` w Meilisearch.
- **`MeiliConfig.timeout_ms` nie jest podpięte do transportu HTTP:** `MeiliClient` przekazuje żądania do `HttpClient` wywołującego bez dołączania limitu czasu dla pojedynczego żądania z `MeiliConfig.timeout_ms`. Skonfiguruj limity czasu żądań w instancji `HttpClient` przekazywanej do `meili_client`.
- **Wyłącznie dokumenty obiektowe:** `upsert_documents` wstrzykuje `Document.id` tylko wtedy, gdy `Document.fields` jest typu `JsonValue.JsonObject`; wartości niebędące obiektami są przekazywane bez zmian i zostaną odrzucone przez Meilisearch.
:::

## Implementowanie nowego adaptera backendu {#implementing-a-new-backend-adapter}

Aby dodać adapter kolejnej wyszukiwarki, zaimplementuj `SearchIndex` dla typu
powiązanego z jednym indeksem: przetłumacz `SearchFilter`, `SortSpec`, projekcję
pól i stronicowanie na żądania backendu; zgłaszaj nieobsługiwane filtry przez
`SearchError.InvalidQuery`; zachowuj status backendu i treści błędów w
`SearchError.Backend`; oraz waliduj zarówno poprawne, jak i zniekształcone
ładunki odpowiedzi.

## Status {#status}

| Plik | Status | Uwagi |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Główne reeksporty modułu `types` oraz `MemorySearchIndex`. |
| `types.vr` | **partial** | [core-tests/search/types](https://github.com/verum-lang/verum/tree/main/core-tests/search/types) — definicje typowanych zapytań, filtrów, wyników, konfiguracji i błędów pokryte w interpreterze. |
| `memory.vr` | **partial** | [core-tests/search/memory](https://github.com/verum-lang/verum/tree/main/core-tests/search/memory) — bezpieczny wątkowo adapter pamięciowy `SearchIndex` pokryty w interpreterze w zakresie wyszukiwania pełnotekstowego, filtrów, sortowania, faset, deduplikacji distinct, stronicowania, projekcji, wyróżniania i usuwania. |
| `meilisearch/client.vr` | **partial** | [core-tests/search/meilisearch/client](https://github.com/verum-lang/verum/tree/main/core-tests/search/meilisearch/client) — adapter REST Meilisearch v1 pokryty w interpreterze z użyciem atrapy `HttpClient` w trybie offline (wartości domyślne konfiguracji, `search`, `upsert_documents`, `delete_document`, `delete_by_filter`, `configure`, `health`, `wait_for_task` oraz mapowanie błędów 404/500); integracja z działającym serwerem i parytet natywnego AOT są śledzone osobno. |

## Zobacz także {#see-also}

- [`core.encoding`](/pl/docs/stdlib/encoding) — `JsonValue`, `JsonMap`, `encode` oraz `decode`.
- [`core.net`](/pl/docs/stdlib/net) — `HttpClient`, `Request`, `Response` oraz `Method`.
- [`core.storage`](/pl/docs/stdlib/storage) — protokół pamięci obiektowej według tego samego wzorca adaptera.
- [`core.cache`](/pl/docs/stdlib/cache) — protokół pamięci podręcznej według tego samego wzorca adaptera.
