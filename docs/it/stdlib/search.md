---
sidebar_position: 24
title: search
description: Protocollo di ricerca full-text e a faccette indipendente dal backend (SearchIndex), algebra tipizzata di query/filtri, adattatore in memoria thread-safe MemorySearchIndex e adattatore REST Meilisearch v1.
status: partial
status_detail: "Il protocollo SearchIndex, l'algebra tipizzata di query/filtri, MemorySearchIndex thread-safe e i round-trip offline dell'adattatore REST Meilisearch v1 (HttpClient mock, wait_for_task, mappatura degli errori) dispongono di copertura parziale sotto l'interprete in core-tests/search/{types, memory, meilisearch/client}; l'integrazione con un server Meilisearch attivo e la parità nativa AOT sono tracciate separatamente."
locale: "it"
canonicalId: "stdlib/search"
canonicalSha256: "5dcd016130fee92b"
slug: "/it/docs/stdlib/search"
---

# `core.search` — Ricerca full-text e a faccette {#core-search-full-text-and-faceted-search}

`core.search` definisce un'astrazione di ricerca indipendente dal backend
nell'**Anello 5 (domain)**. Il codice applicativo programma contro il protocollo
`SearchIndex` utilizzando valori tipizzati `SearchQuery`, `SearchFilter` e
`SearchResults`, e seleziona in fase di costruzione un adattatore di backend
concreto — l'adattatore thread-safe senza rete `MemorySearchIndex`
(`core.search.memory`, riesportato alla radice) oppure `MeiliClient<C>` in
`core.search.meilisearch` su qualsiasi `core.net.http.HttpClient` fornito dal
chiamante.

Importa i tipi del protocollo, i costruttori e `MemorySearchIndex` dalla radice
(`mount core.search.{SearchIndex, MemorySearchIndex, SearchQuery, SearchFilter, SortSpec, SortDirection, Document, IndexConfig, SearchError, search_query_match_all, index_config_default};`)
e l'adattatore Meilisearch da `core.search.meilisearch`.

## Scegliere un'API di ricerca {#choosing-a-search-api}

| Esigenza | Usa | Modulo |
| --- | --- | --- |
| Query indipendenti dal backend, upsert di documenti e impostazioni dell'indice | Protocollo `SearchIndex`, `SearchQuery`, `Document`, `IndexConfig` | `core.search.types` (riesportato in `core.search`) |
| Ricerca full-text e a faccette in-process, thread-safe e senza rete per test unitari o carichi embedded | `MemorySearchIndex` | `core.search.memory` (riesportato in `core.search`) |
| Server Meilisearch v1 in produzione su qualsiasi `core.net.http.HttpClient` | `MeiliClient<C>`, `meili_config`, `meili_client`, `wait_for_task` | `core.search.meilisearch` |
| Predicati booleani e di confronto componibili con valvola di sfogo nativa del backend | `SearchFilter` (`Eq`..`Lte`, `In`, `And`, `Or`, `Not`, `RawFilter`) | `core.search.types` |
| Indici full-text SQLite FTS5 embedded affiancati a tabelle relazionali in un unico file | [`core.database`](/it/docs/stdlib/database) (`core.database.sqlite.native.fts5`) | `core.database.sqlite.native` |

## Avvio rapido {#quick-start}

### Builder puro per query e impostazioni dell'indice (eseguibile senza un server) {#pure-query-builder}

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

### Connessione di `MeiliClient` su un `HttpClient` {#connecting-meiliclient}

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

    // Configura gli attributi filtrabili e ordinabili prima di interrogare.
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];
    index.configure(&settings).await?;

    // Inserisce o aggiorna un documento (per Meilisearch i campi devono essere un oggetto JSON).
    let mut fields = JsonMap.new();
    fields.insert("name", json_string("verum-http"));
    fields.insert("language", json_string("verum"));
    fields.insert("stable", json_bool(true));
    let docs: List<Document> = [Document { id: "pkg-1", fields: json_object(fields) }];
    index.upsert_documents(&docs).await?;

    // Esegue una query filtrata, ordinata e con faccette.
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

## Struttura dei moduli {#module-layout}

| Modulo | Esportazioni |
| --- | --- |
| `core.search` | Riesportazioni alla radice di tutti i tipi e delle funzioni helper da `core.search.types` più `MemorySearchIndex`. |
| `core.search.types` | Protocollo `SearchIndex`, `Document`, `SearchFilter`, `SortDirection`, `SortSpec`, `SearchQuery`, `SearchHit`, `FacetDistribution`, `SearchResults`, `IndexConfig`, `SearchError`, `search_query_match_all`, `index_config_default`. |
| `core.search.memory` | `MemorySearchIndex` — adattatore `SearchIndex` in-process full-text e a faccette thread-safe (`Mutex`, `Send`, `Sync`). |
| `core.search.meilisearch` | Riesporta `MeiliConfig`, `MeiliClient`, `meili_config`, `meili_client`, `wait_for_task`. |
| `core.search.meilisearch.client` | Implementazione HTTP Meilisearch v1 di `SearchIndex`. |

## Modello di documento e query {#document-and-query-model}

### `Document` {#document}

`Document` deriva `PartialEq`, `Clone` e `Debug`, ed espone due campi pubblici:

| Campo | Tipo | Ruolo |
| --- | --- | --- |
| `id` | `Text` | Identificatore stabile del documento usato per upsert ed eliminazione. |
| `fields` | `JsonValue` | Payload indicizzato del documento (attributi full-text, faccetta e ordinamento). Fornire un `JsonValue.JsonObject` quando ci si rivolge a Meilisearch. |

### `SearchFilter` {#searchfilter}

`SearchFilter` deriva `Clone` e `Debug` e modella un'algebra tipizzata di
filtri con una via di fuga esplicita verso il backend:

| Variante | Payload | Semantica |
| --- | --- | --- |
| `Eq` | `{ public field: Text, public value: JsonValue }` | `field = value` |
| `Gt` | `{ public field: Text, public value: JsonValue }` | `field > value` |
| `Gte` | `{ public field: Text, public value: JsonValue }` | `field >= value` |
| `Lt` | `{ public field: Text, public value: JsonValue }` | `field < value` |
| `Lte` | `{ public field: Text, public value: JsonValue }` | `field <= value` |
| `In` | `{ public field: Text, public values: List<JsonValue> }` | `field IN [values...]` |
| `And` | `(List<SearchFilter>)` | Congiunzione di tutti i predicati figli |
| `Or` | `(List<SearchFilter>)` | Disgiunzione di tutti i predicati figli |
| `Not` | `(Heap<SearchFilter>)` | Negazione del predicato avvolto |
| `RawFilter` | `(Text)` | Espressione di filtro nativa del backend passata testualmente (ad esempio filtri geo o vettoriali) |

### `SortDirection` e `SortSpec` {#sortdirection-and-sortspec}

- `SortDirection` (`Asc` oppure `Desc`) deriva `Eq`, `Clone` e `Debug`, e fornisce `reverse(&self) -> SortDirection` (`Asc.reverse() == Desc`, `Desc.reverse() == Asc`).
- `SortSpec` (`{ public field: Text, public direction: SortDirection }`) implementa `PartialEq`, `Eq`, `Clone` e `Debug`.

### `SearchQuery` {#searchquery}

`SearchQuery` deriva `Clone` e `Debug`. I tipi di raffinamento applicano i
limiti di paginazione staticamente e ai confini di runtime:

| Campo | Tipo | Significato |
| --- | --- | --- |
| `q` | `Text` | Stringa di ricerca testuale libera; la stringa vuota corrisponde a tutti i documenti. |
| `filter` | `Maybe<SearchFilter>` | Predicato di filtro opzionale che vincola i documenti trovati. |
| `sort` | `List<SortSpec>` | Chiavi di ordinamento ordinate; la prima voce è l'ordinamento primario. |
| `facets` | `List<Text>` | Attributi per i quali calcolare i conteggi dei valori di faccetta. |
| `limit` | `Int { >= 1, <= 1000 }` | Numero massimo di risultati restituiti in questa pagina (`1..=1000` inclusi). |
| `offset` | `Int { >= 0 }` | Offset di paginazione non negativo. |
| `fields` | `List<Text>` | Proiezione degli attributi da restituire (vuoto = tutti i campi). Includere `"id"` quando si usano proiezioni esplicite con Meilisearch così la decodifica dei risultati può leggere l'identificatore. |
| `highlight` | `List<Text>` | Attributi da evidenziare; restituiti per ciascun risultato dentro `SearchHit.formatted`. |

Usa `search_query_match_all(limit: Int { >= 1, <= 1000 }, offset: Int { >= 0 }) -> SearchQuery`
per costruire una pagina match-all con `q` vuoto, `filter: Maybe.None` e liste
`sort`, `facets`, `fields` e `highlight` vuote.

## Risultati e configurazione dell'indice {#results-and-index-configuration}

### `SearchHit`, `FacetDistribution` e `SearchResults` {#searchhit-facetdistribution-and-searchresults}

Tutti e tre i tipi di risultato derivano `Clone` e `Debug` con campi pubblici:

| Tipo | Campi |
| --- | --- |
| `SearchHit` | `id: Text`, `document: JsonValue`, `score: Maybe<Float>`, `formatted: Maybe<JsonValue>` |
| `FacetDistribution` | `field: Text`, `values: List<(Text, Int)>` |
| `SearchResults` | `hits: List<SearchHit>`, `estimated_total_hits: Int { >= 0 }`, `offset: Int { >= 0 }`, `facets: List<FacetDistribution>`, `processing_ms: Int { >= 0 }` |

### `IndexConfig` {#indexconfig}

`IndexConfig` deriva `Clone` e `Debug` con otto campi pubblici:
`primary_key: Text`, `searchable_attributes: List<Text>`,
`filterable_attributes: List<Text>`, `sortable_attributes: List<Text>`,
`stop_words: List<Text>`, `synonyms: List<(Text, List<Text>)>`,
`distinct_attribute: Maybe<Text>` e `ranking_rules: List<Text>`.

`index_config_default(primary_key: Text) -> IndexConfig` inizializza liste
vuote di attributi/stop-word/sinonimi, `distinct_attribute: Maybe.None` e le
regole di ranking predefinite
`["words", "typo", "proximity", "attribute", "sort", "exactness"]`.

## Protocollo `SearchIndex` {#searchindex-protocol}

Ogni adattatore di ricerca concreto implementa questi sei metodi `async`:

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

| Metodo | Contratto di successo |
| --- | --- |
| `search` | Esegue la query tipizzata e restituisce una pagina `SearchResults` validata. |
| `upsert_documents` | Invia un batch di documenti; i documenti che corrispondono a una chiave primaria esistente vengono sostituiti. |
| `delete_document` | Invia l'eliminazione di un singolo documento per chiave primaria `id`. |
| `delete_by_filter` | Elimina i documenti che soddisfano `filter` e restituisce un conteggio (si veda la nota asincrona di Meilisearch più avanti). |
| `configure` | Applica le impostazioni dell'indice; le impostazioni non supportate vengono ignorate secondo le regole dell'adattatore. |
| `health` | Verifica la disponibilità del backend con un round-trip leggero. |

## Tassonomia degli errori {#error-taxonomy}

`SearchError` implementa `Display`, `Debug`, `Clone`, `PartialEq` ed `Eq`:

| Variante | Payload | Significato |
| --- | --- | --- |
| `Network` | `(Text)` | Errore di trasporto o del client HTTP nel raggiungere il servizio di ricerca. |
| `InvalidQuery` | `(Text)` | Query o filtro malformato o non supportato dal backend. |
| `IndexNotFound` | `(Text)` | L'indice target non esiste (mappato da HTTP 404 da Meilisearch). |
| `DocumentNotFound` | `(Text)` | L'identificatore del documento richiesto non esiste. |
| `SchemaConflict` | `(Text)` | Conflitto dello schema dell'indice o della chiave primaria. |
| `TooManyDocuments` | `{ public count: Int, public limit: Int }` | L'upsert in batch ha superato il tetto massimo di documenti del backend. |
| `Backend` | `(Text)` | Risposta non-2xx del backend, JSON malformato, conteggi negativi nella risposta, ID mancante nel risultato oppure fallimento/timeout del task. |

## Adattatore in memoria (`core.search.memory`) {#in-memory-adapter-core-search-memory}

`MemorySearchIndex` fornisce un adattatore `SearchIndex` thread-safe (`Mutex`, `Send`, `Sync`) senza rete per la ricerca full-text locale, lo sviluppo e i test offline deterministici di codice generico su `S: SearchIndex`.

- **Motore di query:** corrispondenza full-text congiuntiva insensibile alle maiuscole/minuscole su `searchable_attributes` (o su tutti i campi stringa quando vuoto), rispettando `stop_words` e i sinonimi bidirezionali (`synonyms`).
- **Filtri tipizzati:** valuta `Eq` (inclusa l'appartenenza ad array), `Gt`, `Gte`, `Lt`, `Lte`, `In`, `And`, `Or` e `Not`; rifiuta `RawFilter` specifico del backend con `SearchError.InvalidQuery`.
- **Ordinamento, distinct, faccette e proiezione:** ordinamento stabile multi-chiave `SortSpec` (i valori mancanti vengono ordinati per ultimi, i pareggi risolti per punteggio di rilevanza e `id` del documento), deduplicazione `distinct_attribute`, aggregazione completa `FacetDistribution` calcolata prima della paginazione, slicing `offset`/`limit` con `estimated_total_hits` accurato, proiezione dei campi (`query.fields`) ed evidenziazione dei termini `<em>...</em>` in `SearchHit.formatted`.
- **Helper del ciclo di vita:** `MemorySearchIndex.new()` (`Default`), `MemorySearchIndex.with_config(config)`, `len(&self)`, `is_empty(&self)`, `clear(&self)`, `config(&self)` e `Debug`. `delete_by_filter` restituisce il numero esatto di documenti rimossi.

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

## Adattatore Meilisearch v1 (`core.search.meilisearch`) {#meilisearch-v1-adapter-core-search-meilisearch}

`core.search.meilisearch` implementa `SearchIndex` sulla
[Meilisearch v1 REST API](https://www.meilisearch.com/docs/reference/api/search/search-with-post)
utilizzando qualsiasi `C: HttpClient`. Le richieste si autenticano con
`Authorization: Bearer <api_key>`, impostano `Accept: application/json` e
includono `User-Agent: verum-meilisearch/0.1`.

| Elemento | Firma | Descrizione |
| --- | --- | --- |
| `MeiliConfig` | *(campi privati; `@derive(Clone, Debug)`)* | Endpoint `base_url`, `api_key`, `index_uid` e `timeout_ms: Int { >= 1 }`. |
| `meili_config` | `fn meili_config(base_url: Text, api_key: Text, index_uid: Text) -> MeiliConfig` | Costruisce una configurazione con valore predefinito `timeout_ms = 10_000`. |
| `MeiliClient<C>` | `<C: HttpClient>` (`@derive(Clone, Debug)`) | Adattatore concreto `SearchIndex` che avvolge `MeiliConfig` e un `HttpClient`. |
| `meili_client` | `fn meili_client<C: HttpClient>(config: MeiliConfig, http: C) -> MeiliClient<C>` | Costruisce un `MeiliClient`. |
| `wait_for_task` | `async fn wait_for_task<C: HttpClient>(client: &MeiliClient<C>, task_uid: Int, timeout_s: Int) -> Result<(), SearchError>` | Interroga `GET /tasks/{task_uid}` ogni secondo finché lo stato non è `"succeeded"`, restituendo `SearchError.Backend` in caso di `"failed"`, `"canceled"`, stato sconosciuto o timeout. |

### Comportamento su rete e validazione delle risposte {#wire-behavior-and-response-validation}

- `search` invia `POST /indexes/{uid}/search`, codificando `limit` e `offset` come interi JSON, le voci `sort` come `"field:asc"` / `"field:desc"`, `fields` come `attributesToRetrieve` e `highlight` come `attributesToHighlight`. Sia i campi `id` stringa sia quelli interi nei risultati sono accettati ed esposti come `Text`, preservando il JSON grezzo del risultato in `SearchHit.document`. `_rankingScore` mappa su `score` e `_formatted` mappa su `formatted`. Conteggi negativi (`estimatedTotalHits`/`totalHits`, `offset`, `processingTimeMs` o conteggi delle faccette) e risultati privi di un `id` stringa o intero restituiscono `SearchError.Backend`.
- `upsert_documents` invia `POST /indexes/{uid}/documents` (una lista `docs` vuota riesce localmente senza chiamata HTTP). Quando `Document.fields` è un `JsonValue.JsonObject`, l'adattatore inserisce `"id"` da `Document.id`.
- `delete_document` invia `DELETE /indexes/{uid}/documents/{id}`; `delete_by_filter` invia `POST /indexes/{uid}/documents/delete`; `configure` invia `PATCH /indexes/{uid}/settings` per i campi delle impostazioni non vuoti; `health` invia `GET /health`.

:::warning{title="Limitazioni attuali dell'adattatore Meilisearch"}
- **Gli UID dei task asincroni non sono esposti dai metodi `SearchIndex`:** Meilisearch esegue le mutazioni di indicizzazione in modo asincrono e restituisce `{ "taskUid": ... }`. `upsert_documents`, `delete_document`, `delete_by_filter` e `configure` attualmente scartano il corpo della risposta (`delete_by_filter` restituisce sempre `Result.Ok(0)`). Per bloccare sulla visibilità dell'indicizzazione con `wait_for_task`, ottieni `task_uid` separatamente tramite l'endpoint `/tasks` di Meilisearch.
- **`MeiliConfig.timeout_ms` non è collegato al trasporto HTTP:** `MeiliClient` delega le richieste all'`HttpClient` del chiamante senza allegare un timeout per singola richiesta da `MeiliConfig.timeout_ms`. Configura i timeout delle richieste sull'istanza di `HttpClient` passata a `meili_client`.
- **Solo documenti oggetto:** `upsert_documents` inietta `Document.id` solo quando `Document.fields` è un `JsonValue.JsonObject`; i valori non-oggetto vengono passati inalterati e verranno rifiutati da Meilisearch.
:::

## Implementazione di un nuovo adattatore di backend {#implementing-a-new-backend-adapter}

Per aggiungere un altro adattatore di motore di ricerca, implementa
`SearchIndex` per un tipo associato a un singolo indice: traduci
`SearchFilter`, `SortSpec`, la proiezione dei campi e la paginazione in
richieste al backend; segnala i filtri non supportati tramite
`SearchError.InvalidQuery`; preserva lo stato e i corpi di errore del
backend in `SearchError.Backend`; e valida sia i payload di risposta validi
sia quelli malformati.

## Stato {#status}

| File | Stato | Note |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Riesportazioni alla radice di `types` e `MemorySearchIndex`. |
| `types.vr` | **partial** | [core-tests/search/types](https://github.com/verum-lang/verum/tree/main/core-tests/search/types) — definizioni tipizzate di query, filtri, risultati, configurazione ed errori coperte sotto l'interprete. |
| `memory.vr` | **partial** | [core-tests/search/memory](https://github.com/verum-lang/verum/tree/main/core-tests/search/memory) — adattatore `SearchIndex` in memoria thread-safe coperto sotto l'interprete per full-text, filtri, ordinamento, faccette, distinct, paginazione, proiezione, evidenziazione ed eliminazione. |
| `meilisearch/client.vr` | **partial** | [core-tests/search/meilisearch/client](https://github.com/verum-lang/verum/tree/main/core-tests/search/meilisearch/client) — adattatore REST Meilisearch v1 coperto sotto l'interprete tramite un `HttpClient` mock offline (impostazioni predefinite di configurazione, `search`, `upsert_documents`, `delete_document`, `delete_by_filter`, `configure`, `health`, `wait_for_task` e mappatura degli errori 404/500); l'integrazione con un server attivo e la parità nativa AOT sono tracciate separatamente. |

## Vedi anche {#see-also}

- [`core.encoding`](/it/docs/stdlib/encoding) — `JsonValue`, `JsonMap`, `encode` e `decode`.
- [`core.net`](/it/docs/stdlib/net) — `HttpClient`, `Request`, `Response` e `Method`.
- [`core.storage`](/it/docs/stdlib/storage) — protocollo di archiviazione oggetti che segue lo stesso pattern di adattatore.
- [`core.cache`](/it/docs/stdlib/cache) — protocollo di cache che segue lo stesso pattern di adattatore.
