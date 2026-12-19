---
sidebar_position: 24
title: search
description: "Typisierte Suchanfragen erstellen, Ergebnisse verarbeiten und einen Index an den Meilisearch-HTTP-Adapter anbinden."
status: unverified
locale: "de"
canonicalId: "stdlib/search"
canonicalSha256: "6b8bd9e7a66b3623"
slug: "/de/docs/stdlib/search"
---

# `core.search` {#core-search}

Ein `SearchIndex` repräsentiert genau einen Index. Anwendungscode übergibt eine `SearchQuery` und erhält `SearchResults`. Ein Adapter implementiert dasselbe Protokoll über einen Suchdienst. Die Standardbibliothek stellt einen Meilisearch-Adapter bereit, der auf einem vom Aufrufer bereitgestellten `HttpClient` aufbaut.

## Dokumentmodell {#document-model}

Ein `Document` besitzt zwei öffentliche Felder. Sein `id: Text` identifiziert das Dokument beim Einfügen, Aktualisieren und Löschen. Sein `fields: JsonValue` enthält die Nutzdaten. Verwenden Sie für ein Meilisearch-Dokument ein JSON-Objekt.

## Abfragemodell {#query-model}

Die folgenden Funktionen erstellen eine Abfrage und lesen das erste Ergebnis. Anwendungen und Adapter können die Abfrage konstruieren, Filter-Payloads abgleichen und Ergebnisse über Modulgrenzen hinweg auslesen.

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

Ein leerer Suchstring trifft auf alle Dokumente zu. `search_query_match_all(limit, offset)` erstellt diese Abfrage mit leeren Filter-, Sortier- und Projektionseinstellungen. Die Seitengröße liegt zwischen 1 und einschließlich 1000. Der Offset ist eine nicht-negative Ganzzahl. Der Adapter kodiert beide als JSON-Ganzzahlen.

| Abfragefeld | Verwendung |
| --- | --- |
| `filter` | Vergleicht Felder mit `Eq`, `Gt`, `Gte`, `Lt` oder `Lte`. Verwenden Sie `In` für Mengenzugehörigkeit, `And` und `Or` für Gruppen sowie `Not(Heap.new(filter))` für Negation. `RawFilter` reicht einen Backend-Ausdruck unverändert durch. |
| `sort` | Geordnete Liste von Feldnamen und Sortierrichtungen. Der erste Eintrag ist die primäre Sortierung. |
| `facets` | Attribute, für die Verteilungsanzahlen passender Werte angefordert werden. |
| `fields` | Abzurufende Attribute. Nehmen Sie `id` in eine explizite Projektion auf, wenn Sie identifizierte Treffer von Meilisearch verarbeiten. |
| `highlight` | Hervorzuhebende Attribute. Das formatierte Ergebnis begleitet jeden Treffer, sofern das Backend es liefert. |

## Treffer + Ergebnisse {#hit-results}

`SearchHit.id` identifiziert das Dokument. `document` bewahrt das zurückgegebene JSON auf, `score` ist ein optionaler Gleitkomma-Ranking-Score und `formatted` ist optionales JSON. Meilisearch akzeptiert sowohl ganzzahlige Dokument-IDs als auch Text-IDs. Sein Adapter stellt beide im typisierten Treffer als Text bereit und behält das ursprüngliche JSON in `document` bei. [Meilisearch Search API](https://www.meilisearch.com/docs/reference/api/search/search-with-post)

`SearchResults` enthält die Treffer, die geschätzte Gesamtanzahl, den Seiten-Offset, die Verarbeitungszeit in Millisekunden und Facettenverteilungen. Jede `FacetDistribution` benennt ein Attribut und enthält eine Liste von Wert/Anzahl-Paaren. Ungültige Antwortanzahlen und Treffer ohne verwertbare ID erzeugen `SearchError.Backend`.

## IndexConfig {#indexconfig}

`index_config_default(primary_key)` erstellt eine Indexkonfiguration mit den Standard-Ranking-Regeln. Ihre öffentlichen Felder legen den Primärschlüssel, durchsuchbare, filterbare und sortierbare Attribute, Stoppwörter, Synonyme, das optionale Distinct-Attribut und die Ranking-Regeln fest. Synonyme sind Paare aus einem Begriff und einer Liste von Alternativen.

## Das Protokoll SearchIndex {#searchindex-protocol}

| Operation | Ergebnis bei Erfolg |
| --- | --- |
| `search` | Die typisierte Suchergebnisseite. |
| `upsert_documents` | Einreichung eines Dokumenten-Batches. |
| `delete_document` | Einreichung einer Löschung per Dokument-ID. |
| `delete_by_filter` | Eine Ganzzahl. Der Meilisearch-Adapter gibt derzeit bei der Task-Einreichung null zurück. Die Anzahl der Löschungen wird separat in den Task-Details verfügbar. |
| `configure` | Einreichung von Einstellungen für den Index. |
| `health` | Abschluss der Backend-Health-Anfrage. |

Meilisearch verarbeitet Indexänderungen asynchron. Eine erfolgreiche Einreichung kann der Sichtbarkeit in der Suche vorausgehen. Sobald Sie eine Task-UID haben, fragt `wait_for_task` per Polling bis zum Abschluss, Fehlschlag, Abbruch oder Timeout ab.

## Fehleroberfläche {#error-surface}

Jede Protokolloperation gibt ein `Result` mit `SearchError` zurück. Die Varianten unterscheiden Netzwerk- und Backend-Fehler, ungültige Abfragen, fehlende Indizes oder Dokumente, Schemakonflikte und zu große Batches. `TooManyDocuments` stellt die eingereichte Anzahl und das Limit bereit.

## Adaptervertrag für neue Backends {#adapter-contract-for-new-backends}

Implementieren Sie `SearchIndex` für einen an einen Index gebundenen Typ. Übersetzen Sie Abfragefilter, Sortierung, Projektion und Paginierung in die Backend-Anfrage. Melden Sie nicht unterstützte Filter als `SearchError.InvalidQuery` und bewahren Sie Backend-Fehler. Testen Sie die Dekodierung der Ergebnisse sowohl mit gültigen Antworten als auch mit fehlerhaften Daten.
