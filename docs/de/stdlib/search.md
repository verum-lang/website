---
sidebar_position: 24
title: search
description: "Backend-agnostisches Volltext- und Facettensuch-Protokoll (SearchIndex), typisierte Abfrage-/Filteralgebra, threadsicherer In-Memory-Adapter MemorySearchIndex und Meilisearch-v1-REST-Adapter."
status: partial
status_detail: "Das SearchIndex-Protokoll, die typisierte Abfrage-/Filteralgebra, der threadsichere MemorySearchIndex und Offline-Roundtrips des Meilisearch-v1-REST-Adapters (Mock-HttpClient, wait_for_task, Fehlerzuordnung) verfügen unter dem Interpreter über partielle Abdeckung in core-tests/search/{types, memory, meilisearch/client}; die Integration mit einem Live-Meilisearch-Server und native AOT-Parität werden separat verfolgt."
locale: "de"
canonicalId: "stdlib/search"
canonicalSha256: "5dcd016130fee92b"
slug: "/de/docs/stdlib/search"
---

# `core.search` — Volltext- und Facettensuche {#core-search-full-text-and-faceted-search}

`core.search` definiert eine backend-agnostische Suchabstraktion auf
**Ring 5 (domain)**. Anwendungscode programmiert gegen das `SearchIndex`-Protokoll
mit typisierten Werten `SearchQuery`, `SearchFilter` und `SearchResults` und
wählt bei der Konstruktion einen konkreten Backend-Adapter — entweder den
netzwerkfreien, threadsicheren `MemorySearchIndex` (`core.search.memory`, an
der Wurzel re-exportiert) oder `MeiliClient<C>` in `core.search.meilisearch`
über einen beliebigen vom Aufrufer bereitgestellten `core.net.http.HttpClient`.

Binden Sie Protokolltypen, Konstruktoren und `MemorySearchIndex` aus der Wurzel
ein (`mount core.search.{SearchIndex, MemorySearchIndex, SearchQuery, SearchFilter, SortSpec, SortDirection, Document, IndexConfig, SearchError, search_query_match_all, index_config_default};`)
und den Meilisearch-Adapter aus `core.search.meilisearch`.

## Eine Such-API wählen {#choosing-a-search-api}

| Bedarf | Verwenden | Modul |
| --- | --- | --- |
| Backend-agnostische Abfragen, Dokument-Upserts und Indexeinstellungen | `SearchIndex`-Protokoll, `SearchQuery`, `Document`, `IndexConfig` | `core.search.types` (re-exportiert in `core.search`) |
| Netzwerkfreie, threadsichere In-Process-Volltext- und Facettensuche für Unit-Tests oder eingebettete Arbeitslasten | `MemorySearchIndex` | `core.search.memory` (re-exportiert in `core.search`) |
| Produktiver Meilisearch-v1-Server über einen beliebigen `core.net.http.HttpClient` | `MeiliClient<C>`, `meili_config`, `meili_client`, `wait_for_task` | `core.search.meilisearch` |
| Komponierbare boolesche und Vergleichsprädikate mit backend-nativer Escape-Hatch | `SearchFilter` (`Eq`..`Lte`, `In`, `And`, `Or`, `Not`, `RawFilter`) | `core.search.types` |
| Eingebettete SQLite-FTS5-Volltextindizes neben relationalen Tabellen in einer einzigen Datei | [`core.database`](/de/docs/stdlib/database) (`core.database.sqlite.native.fts5`) | `core.database.sqlite.native` |

## Schnellstart {#quick-start}

### Reiner Abfrage- und Indexeinstellungs-Builder (ohne Server ausführbar) {#pure-query-builder}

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

### `MeiliClient` über einen `HttpClient` verbinden {#connecting-meiliclient}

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

    // Filterbare und sortierbare Attribute vor der Abfrage konfigurieren.
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];
    index.configure(&settings).await?;

    // Ein Dokument einfügen/aktualisieren (fields muss für Meilisearch ein JSON-Objekt sein).
    let mut fields = JsonMap.new();
    fields.insert("name", json_string("verum-http"));
    fields.insert("language", json_string("verum"));
    fields.insert("stable", json_bool(true));
    let docs: List<Document> = [Document { id: "pkg-1", fields: json_object(fields) }];
    index.upsert_documents(&docs).await?;

    // Gefilterte, sortierte, facettierte Abfrage ausführen.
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

## Modulaufbau {#module-layout}

| Modul | Exporte |
| --- | --- |
| `core.search` | Wurzel-Re-Exporte aller Typen und Hilfsfunktionen aus `core.search.types` sowie `MemorySearchIndex`. |
| `core.search.types` | `SearchIndex`-Protokoll, `Document`, `SearchFilter`, `SortDirection`, `SortSpec`, `SearchQuery`, `SearchHit`, `FacetDistribution`, `SearchResults`, `IndexConfig`, `SearchError`, `search_query_match_all`, `index_config_default`. |
| `core.search.memory` | `MemorySearchIndex` — threadsicherer (`Mutex`, `Send`, `Sync`) In-Process-`SearchIndex`-Adapter für Volltext- und Facettensuche. |
| `core.search.meilisearch` | Re-exportiert `MeiliConfig`, `MeiliClient`, `meili_config`, `meili_client`, `wait_for_task`. |
| `core.search.meilisearch.client` | Meilisearch-v1-HTTP-Implementierung von `SearchIndex`. |

## Dokument- und Abfragemodell {#document-and-query-model}

### `Document` {#document}

`Document` leitet `PartialEq`, `Clone` und `Debug` ab und stellt zwei
öffentliche Felder bereit:

| Feld | Typ | Rolle |
| --- | --- | --- |
| `id` | `Text` | Stabile Dokumentkennung für Upsert und Löschung. |
| `fields` | `JsonValue` | Indexierte Dokument-Nutzdaten (Volltext-, Facetten- und Sortierattribute). Übergeben Sie ein `JsonValue.JsonObject`, wenn Sie Meilisearch ansprechen. |

### `SearchFilter` {#searchfilter}

`SearchFilter` leitet `Clone` und `Debug` ab und modelliert eine typisierte
Filteralgebra mit expliziter Backend-Ausstiegsluke:

| Variante | Nutzlast | Semantik |
| --- | --- | --- |
| `Eq` | `{ public field: Text, public value: JsonValue }` | `field = value` |
| `Gt` | `{ public field: Text, public value: JsonValue }` | `field > value` |
| `Gte` | `{ public field: Text, public value: JsonValue }` | `field >= value` |
| `Lt` | `{ public field: Text, public value: JsonValue }` | `field < value` |
| `Lte` | `{ public field: Text, public value: JsonValue }` | `field <= value` |
| `In` | `{ public field: Text, public values: List<JsonValue> }` | `field IN [values...]` |
| `And` | `(List<SearchFilter>)` | Konjunktion aller Kindprädikate |
| `Or` | `(List<SearchFilter>)` | Disjunktion aller Kindprädikate |
| `Not` | `(Heap<SearchFilter>)` | Negation des umschlossenen Prädikats |
| `RawFilter` | `(Text)` | Backend-nativer Filterausdruck, unverändert durchgereicht (z. B. Geo- oder Vektorfilter) |

### `SortDirection` und `SortSpec` {#sortdirection-and-sortspec}

- `SortDirection` (`Asc` oder `Desc`) leitet `Eq`, `Clone` und `Debug` ab und
  stellt `reverse(&self) -> SortDirection` bereit (`Asc.reverse() == Desc`,
  `Desc.reverse() == Asc`).
- `SortSpec` (`{ public field: Text, public direction: SortDirection }`) implementiert
  `PartialEq`, `Eq`, `Clone` und `Debug`.

### `SearchQuery` {#searchquery}

`SearchQuery` leitet `Clone` und `Debug` ab. Verfeinerungstypen setzen
Paginierungsgrenzen statisch und an Laufzeitgrenzen durch:

| Feld | Typ | Bedeutung |
| --- | --- | --- |
| `q` | `Text` | Freitext-Suchbegriff; ein leerer String trifft alle Dokumente. |
| `filter` | `Maybe<SearchFilter>` | Optionales Filterprädikat zur Eingrenzung passender Dokumente. |
| `sort` | `List<SortSpec>` | Geordnete Sortierschlüssel; der erste Eintrag ist die primäre Sortierung. |
| `facets` | `List<Text>` | Attribute, für die Facettenwert-Anzahlen berechnet werden sollen. |
| `limit` | `Int { >= 1, <= 1000 }` | Maximale Treffer auf dieser Seite (`1..=1000` inklusive). |
| `offset` | `Int { >= 0 }` | Nicht-negativer Paginierungs-Offset. |
| `fields` | `List<Text>` | Projektion zurückzugebender Attribute (leer = alle Felder). Schließen Sie `"id"` ein, wenn Sie bei Meilisearch explizite Projektionen verwenden, damit die Trefferdekodierung die Kennung lesen kann. |
| `highlight` | `List<Text>` | Hervorzuhebende Attribute; werden pro Treffer in `SearchHit.formatted` zurückgegeben. |

Verwenden Sie `search_query_match_all(limit: Int { >= 1, <= 1000 }, offset: Int { >= 0 }) -> SearchQuery`,
um eine Match-All-Seite mit leerem `q`, `filter: Maybe.None` sowie leeren
`sort`-, `facets`-, `fields`- und `highlight`-Listen zu erzeugen.

## Ergebnisse und Indexkonfiguration {#results-and-index-configuration}

### `SearchHit`, `FacetDistribution` und `SearchResults` {#searchhit-facetdistribution-and-searchresults}

Alle drei Ergebnistypen leiten `Clone` und `Debug` ab und besitzen öffentliche
Felder:

| Typ | Felder |
| --- | --- |
| `SearchHit` | `id: Text`, `document: JsonValue`, `score: Maybe<Float>`, `formatted: Maybe<JsonValue>` |
| `FacetDistribution` | `field: Text`, `values: List<(Text, Int)>` |
| `SearchResults` | `hits: List<SearchHit>`, `estimated_total_hits: Int { >= 0 }`, `offset: Int { >= 0 }`, `facets: List<FacetDistribution>`, `processing_ms: Int { >= 0 }` |

### `IndexConfig` {#indexconfig}

`IndexConfig` leitet `Clone` und `Debug` ab und besitzt acht öffentliche Felder:
`primary_key: Text`, `searchable_attributes: List<Text>`,
`filterable_attributes: List<Text>`, `sortable_attributes: List<Text>`,
`stop_words: List<Text>`, `synonyms: List<(Text, List<Text>)>`,
`distinct_attribute: Maybe<Text>` und `ranking_rules: List<Text>`.

`index_config_default(primary_key: Text) -> IndexConfig` initialisiert leere
Attribut-/Stoppwort-/Synonymlisten, `distinct_attribute: Maybe.None` und die
Standard-Rankingregeln
`["words", "typo", "proximity", "attribute", "sort", "exactness"]`.

## `SearchIndex`-Protokoll {#searchindex-protocol}

Jeder konkrete Suchadapter implementiert diese sechs `async`-Methoden:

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

| Methode | Erfolgsvertrag |
| --- | --- |
| `search` | Führt die typisierte Abfrage aus und gibt eine validierte `SearchResults`-Seite zurück. |
| `upsert_documents` | Reicht einen Dokument-Stapel ein; Dokumente mit passendem Primärschlüssel werden ersetzt. |
| `delete_document` | Reicht die Löschung eines einzelnen Dokuments über Primärschlüssel `id` ein. |
| `delete_by_filter` | Löscht Dokumente, die `filter` erfüllen, und gibt eine Anzahl zurück (siehe Hinweis zu asynchronem Meilisearch unten). |
| `configure` | Wendet Indexeinstellungen an; nicht unterstützte Einstellungen werden gemäß Adapterregeln ignoriert. |
| `health` | Prüft die Verfügbarkeit des Backends mit einem leichtgewichtigen Roundtrip. |

## Fehlertaxonomie {#error-taxonomy}

`SearchError` implementiert `Display`, `Debug`, `Clone`, `PartialEq` und `Eq`:

| Variante | Nutzlast | Bedeutung |
| --- | --- | --- |
| `Network` | `(Text)` | Transport- oder HTTP-Client-Fehler beim Erreichen des Suchdienstes. |
| `InvalidQuery` | `(Text)` | Fehlerhafte oder vom Backend nicht unterstützte Abfrage bzw. Filter. |
| `IndexNotFound` | `(Text)` | Zielindex existiert nicht (von Meilisearch aus HTTP 404 abgebildet). |
| `DocumentNotFound` | `(Text)` | Angeforderte Dokumentkennung existiert nicht. |
| `SchemaConflict` | `(Text)` | Konflikt im Indexschema oder Primärschlüssel. |
| `TooManyDocuments` | `{ public count: Int, public limit: Int }` | Batch-Upsert überschritt das Dokumentanzahl-Limit des Backends. |
| `Backend` | `(Text)` | Nicht-2xx-Backend-Antwort, fehlerhaftes JSON, negative Antwortzähler, fehlende Treffer-ID oder Task-Fehlschlag/-Timeout. |

## In-Memory-Adapter (`core.search.memory`) {#in-memory-adapter-core-search-memory}

`MemorySearchIndex` stellt einen threadsicheren (`Mutex`, `Send`, `Sync`),
netzwerkfreien `SearchIndex`-Adapter für lokale Volltextsuche, Entwicklung und
deterministisches Offline-Testen von Code bereit, der generisch über
`S: SearchIndex` ist.

- **Abfrage-Engine:** Groß-/Kleinschreibungs-unabhängiger konjunktiver
  Volltextabgleich über `searchable_attributes` (oder alle String-Felder, wenn
  leer) unter Berücksichtigung von `stop_words` und bidirektionalen `synonyms`.
- **Typisierte Filter:** wertet `Eq` (einschließlich Array-Zugehörigkeit), `Gt`,
  `Gte`, `Lt`, `Lte`, `In`, `And`, `Or` und `Not` aus; lehnt backend-spezifisches
  `RawFilter` mit `SearchError.InvalidQuery` ab.
- **Sortierung, Distinct, Facetten & Projektion:** stabile
  Mehrschlüssel-Sortierung nach `SortSpec` (fehlende Werte werden zuletzt
  sortiert, Gleichstände über Relevanz-Score und Dokument-`id` aufgelöst),
  Deduplizierung über `distinct_attribute`, vollständige
  `FacetDistribution`-Aggregation vor der Paginierung, `offset`/`limit`-Slicing
  mit exaktem `estimated_total_hits`, Feldprojektion (`query.fields`) und
  `<em>...</em>`-Begriffshervorhebung in `SearchHit.formatted`.
- **Lebenszyklus-Helfer:** `MemorySearchIndex.new()` (`Default`),
  `MemorySearchIndex.with_config(config)`, `len(&self)`, `is_empty(&self)`,
  `clear(&self)`, `config(&self)` und `Debug`. `delete_by_filter` liefert die
  exakte Anzahl entfernter Dokumente zurück.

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

## Meilisearch-v1-Adapter (`core.search.meilisearch`) {#meilisearch-v1-adapter-core-search-meilisearch}

`core.search.meilisearch` implementiert `SearchIndex` über die
[Meilisearch-v1-REST-API](https://www.meilisearch.com/docs/reference/api/search/search-with-post)
mithilfe eines beliebigen `C: HttpClient`. Anfragen authentifizieren mit
`Authorization: Bearer <api_key>`, setzen `Accept: application/json` und tragen
`User-Agent: verum-meilisearch/0.1`.

| Element | Signatur | Beschreibung |
| --- | --- | --- |
| `MeiliConfig` | *(private Felder; `@derive(Clone, Debug)`)* | Endpunkt `base_url`, `api_key`, `index_uid` und `timeout_ms: Int { >= 1 }`. |
| `meili_config` | `fn meili_config(base_url: Text, api_key: Text, index_uid: Text) -> MeiliConfig` | Erstellt eine Konfiguration mit Standard `timeout_ms = 10_000`. |
| `MeiliClient<C>` | `<C: HttpClient>` (`@derive(Clone, Debug)`) | Konkreter `SearchIndex`-Adapter, der `MeiliConfig` und einen `HttpClient` kapselt. |
| `meili_client` | `fn meili_client<C: HttpClient>(config: MeiliConfig, http: C) -> MeiliClient<C>` | Erstellt einen `MeiliClient`. |
| `wait_for_task` | `async fn wait_for_task<C: HttpClient>(client: &MeiliClient<C>, task_uid: Int, timeout_s: Int) -> Result<(), SearchError>` | Fragt `GET /tasks/{task_uid}` sekündlich ab, bis der Status `"succeeded"` lautet; liefert `SearchError.Backend` bei `"failed"`, `"canceled"`, unbekanntem Status oder Timeout. |

### Wire-Verhalten und Antwortvalidierung {#wire-behavior-and-response-validation}

- `search` sendet `POST /indexes/{uid}/search`, kodiert `limit` und `offset`
  als JSON-Ganzzahlen, `sort`-Einträge als `"field:asc"` / `"field:desc"`,
  `fields` als `attributesToRetrieve` und `highlight` als `attributesToHighlight`.
  Sowohl String- als auch Ganzzahl-`id`-Felder in Treffern werden akzeptiert
  und als `Text` bereitgestellt, während das rohe Treffer-JSON in
  `SearchHit.document` erhalten bleibt. `_rankingScore` wird auf `score` und
  `_formatted` auf `formatted` abgebildet. Negative Zähler
  (`estimatedTotalHits`/`totalHits`, `offset`, `processingTimeMs` oder
  Facettenzähler) sowie Treffer ohne String- oder Ganzzahl-`id` liefern
  `SearchError.Backend`.
- `upsert_documents` sendet `POST /indexes/{uid}/documents` (eine leere
  `docs`-Liste gelingt lokal ohne HTTP-Aufruf). Wenn `Document.fields` ein
  `JsonValue.JsonObject` ist, fügt der Adapter `"id"` aus `Document.id` ein.
- `delete_document` sendet `DELETE /indexes/{uid}/documents/{id}`;
  `delete_by_filter` sendet `POST /indexes/{uid}/documents/delete`;
  `configure` sendet `PATCH /indexes/{uid}/settings` für nicht-leere
  Einstellungsfelder; `health` sendet `GET /health`.

:::warning{title="Aktuelle Einschränkungen des Meilisearch-Adapters"}
- **Asynchrone Task-UIDs werden durch `SearchIndex`-Methoden nicht offengelegt:**
  Meilisearch führt Indexierungsmutationen asynchron aus und gibt
  `{ "taskUid": ... }` zurück. `upsert_documents`, `delete_document`,
  `delete_by_filter` und `configure` verwerfen diesen Antwortkörper derzeit
  (`delete_by_filter` liefert immer `Result.Ok(0)`). Um mit `wait_for_task`
  auf die Sichtbarkeit der Indexierung zu warten, beschaffen Sie sich die
  `task_uid` separat über den `/tasks`-Endpunkt von Meilisearch.
- **`MeiliConfig.timeout_ms` ist nicht mit dem HTTP-Transport verdrahtet:**
  `MeiliClient` delegiert Anfragen an den `HttpClient` des Aufrufers, ohne ein
  Anfrage-Timeout aus `MeiliConfig.timeout_ms` anzuhängen. Konfigurieren Sie
  Anfrage-Timeouts an der `HttpClient`-Instanz, die Sie an `meili_client` übergeben.
- **Nur Objekt-Dokumente:** `upsert_documents` injiziert `Document.id` nur,
  wenn `Document.fields` ein `JsonValue.JsonObject` ist; Nicht-Objekt-Werte
  werden unverändert weitergereicht und von Meilisearch abgelehnt.
:::

## Einen neuen Backend-Adapter implementieren {#implementing-a-new-backend-adapter}

Um einen weiteren Suchmaschinen-Adapter hinzuzufügen, implementieren Sie
`SearchIndex` für einen an einen Index gebundenen Typ: übersetzen Sie
`SearchFilter`, `SortSpec`, Feldprojektion und Paginierung in Backend-Anfragen;
melden Sie nicht unterstützte Filter über `SearchError.InvalidQuery`; bewahren
Sie Backend-Status und -Fehlerkörper in `SearchError.Backend`; und validieren
Sie sowohl gültige als auch fehlerhafte Antwort-Nutzdaten.

## Status {#status}

| Datei | Status | Hinweise |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Wurzel-Re-Exporte von `types` und `MemorySearchIndex`. |
| `types.vr` | **partial** | [core-tests/search/types](https://github.com/verum-lang/verum/tree/main/core-tests/search/types) — typisierte Abfrage-, Filter-, Ergebnis-, Konfigurations- und Fehlerdefinitionen unter dem Interpreter abgedeckt. |
| `memory.vr` | **partial** | [core-tests/search/memory](https://github.com/verum-lang/verum/tree/main/core-tests/search/memory) — threadsicherer In-Memory-`SearchIndex`-Adapter, abgedeckt für Volltext, Filter, Sortierung, Facetten, Distinct, Paginierung, Projektion, Hervorhebung und Löschung unter dem Interpreter. |
| `meilisearch/client.vr` | **partial** | [core-tests/search/meilisearch/client](https://github.com/verum-lang/verum/tree/main/core-tests/search/meilisearch/client) — Meilisearch-v1-REST-Adapter unter dem Interpreter über einen Offline-Mock-`HttpClient` abgedeckt (Konfigurationsstandards, `search`, `upsert_documents`, `delete_document`, `delete_by_filter`, `configure`, `health`, `wait_for_task` und 404/500-Fehlerzuordnung); Live-Server-Integration und native AOT-Parität werden separat verfolgt. |

## Siehe auch {#see-also}

- [`core.encoding`](/de/docs/stdlib/encoding) — `JsonValue`, `JsonMap`, `encode` und `decode`.
- [`core.net`](/de/docs/stdlib/net) — `HttpClient`, `Request`, `Response` und `Method`.
- [`core.storage`](/de/docs/stdlib/storage) — Objektspeicher-Protokoll nach demselben Adaptermuster.
- [`core.cache`](/de/docs/stdlib/cache) — Cache-Protokoll nach demselben Adaptermuster.
