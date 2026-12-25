---
sidebar_position: 24
title: search
description: Costruire query di ricerca tipizzate, consumare i risultati e collegare un indice all'adattatore HTTP Meilisearch.
status: unverified
locale: "it"
canonicalId: "stdlib/search"
canonicalSha256: "6b8bd9e7a66b3623"
slug: "/it/docs/stdlib/search"
---

# `core.search` {#core-search}

Un `SearchIndex` rappresenta un singolo indice. Il codice applicativo fornisce una `SearchQuery` e riceve `SearchResults`. Un adattatore implementa lo stesso protocollo su un servizio di ricerca. La libreria standard fornisce un adattatore Meilisearch supportato da un `HttpClient` fornito dal chiamante.

## Modello del documento {#document-model}

Un `Document` ha due campi pubblici. Il campo `id: Text` identifica il documento durante l'upsert e l'eliminazione. Il campo `fields: JsonValue` contiene il payload. Usa un oggetto JSON per un documento Meilisearch.

## Modello della query {#query-model}

Le seguenti funzioni costruiscono una query e leggono il primo risultato. Applicazioni e adattatori possono costruire la query, associare i payload dei filtri e leggere i risultati attraverso i confini dei moduli.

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

Una stringa di query vuota corrisponde a tutti i documenti. `search_query_match_all(limit, offset)` costruisce tale query con impostazioni vuote per filtro, ordinamento e proiezione. La dimensione della pagina varia da 1 a 1000 inclusi. L'offset è un intero non negativo. L'adattatore codifica entrambi come interi JSON.

| Campo della query | Utilizzo |
| --- | --- |
| `filter` | Confronta i campi con `Eq`, `Gt`, `Gte`, `Lt` o `Lte`. Usa `In` per l'appartenenza, `And` e `Or` per i gruppi, e `Not(Heap.new(filter))` per la negazione. `RawFilter` passa un'espressione di backend così com'è. |
| `sort` | Elenco ordinato di nomi di campi e direzioni. La prima voce è l'ordinamento primario. |
| `facets` | Attributi per i quali richiedere il conteggio dei valori corrispondenti. |
| `fields` | Attributi da recuperare. Includi `id` in una proiezione esplicita quando consumi hit identificati da Meilisearch. |
| `highlight` | Attributi da evidenziare. Il risultato formattato accompagna ogni hit quando il backend lo fornisce. |

## Hit e risultati {#hit-results}

`SearchHit.id` identifica il documento. `document` conserva il JSON restituito, `score` è un punteggio di ranking in virgola mobile opzionale e `formatted` è un JSON opzionale. Meilisearch accetta sia identificatori di documento interi sia testuali. Il relativo adattatore espone entrambi come testo nell'hit tipizzato e preserva il JSON originale in `document`. [API di ricerca Meilisearch](https://www.meilisearch.com/docs/reference/api/search/search-with-post)

`SearchResults` trasporta gli hit, il totale stimato, l'offset di pagina, il tempo di elaborazione in millisecondi e le distribuzioni dei facet. Ogni `FacetDistribution` nomina un attributo e contiene una lista di coppie valore/conteggio. Conteggi di risposta non validi e hit privi di un identificatore utilizzabile producono `SearchError.Backend`.

## IndexConfig {#indexconfig}

`index_config_default(primary_key)` crea una configurazione dell'indice con le regole di ranking predefinite. I suoi campi pubblici specificano la chiave primaria, gli attributi cercabili, filtrabili e ordinabili, le stop word, i sinonimi, l'attributo distinct opzionale e le regole di ranking. I sinonimi sono coppie formate da un termine e da una lista di alternative.

## Protocollo SearchIndex {#searchindex-protocol}

| Operazione | Risultato in caso di successo |
| --- | --- |
| `search` | La pagina di ricerca tipizzata. |
| `upsert_documents` | Invio di un batch di documenti. |
| `delete_document` | Invio di un'eliminazione tramite ID documento. |
| `delete_by_filter` | Un intero. L'adattatore Meilisearch restituisce attualmente zero all'invio del task. Il conteggio delle eliminazioni diventa disponibile separatamente nei dettagli del task. |
| `configure` | Invio delle impostazioni per l'indice. |
| `health` | Completamento della richiesta di stato del backend. |

Meilisearch elabora le modifiche all'indice in modo asincrono. Un invio riuscito può precedere la visibilità nella ricerca. Quando disponi di un UID del task, `wait_for_task` esegue il polling fino al completamento, al fallimento, all'annullamento o al timeout.

## Superficie degli errori {#error-surface}

Ogni operazione del protocollo restituisce un `Result` con `SearchError`. Le varianti distinguono fallimenti di rete e di backend, query non valide, indici o documenti mancanti, conflitti di schema e batch troppo grandi. `TooManyDocuments` espone il conteggio inviato e il limite.

## Contratto dell'adattatore per nuovi backend {#adapter-contract-for-new-backends}

Implementa `SearchIndex` per un tipo associato a un indice. Traduci i filtri della query, l'ordinamento, la proiezione e la paginazione nella richiesta del backend. Segnala i filtri non supportati come `SearchError.InvalidQuery` e preserva gli errori del backend. Verifica la decodifica dei risultati sia con risposte valide sia con dati malformati.
