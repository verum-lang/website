---
sidebar_position: 24
title: search
description: "Typisierte Suchanfragen erstellen, Ergebnisse verarbeiten und einen Index mit dem Meilisearch-HTTP-Adapter verbinden."
status: regression-only
locale: "de"
canonicalId: "stdlib/search"
canonicalSha256: "d2ba94d9f2ca569e"
slug: "/de/docs/stdlib/search"
---

# `core.search` {#core-search}

Ein `SearchIndex` repräsentiert einen einzelnen Index. Anwendungscode liefert
eine `SearchQuery` und erhält `SearchResults`. Ein Adapter implementiert
dasselbe Protokoll über einem Suchdienst. Die Standardbibliothek stellt einen
Meilisearch-Adapter bereit, der auf einem vom Aufrufer bereitgestellten
`HttpClient` basiert.

## Dokumentmodell {#document-model}

Ein `Document` besitzt zwei öffentliche Felder. Sein Feld `id: Text`
identifiziert das Dokument bei Upsert und Löschung. Sein Feld `fields: JsonValue`
enthält die Nutzdaten. Verwenden Sie für ein Meilisearch-Dokument ein
JSON-Objekt.

## Abfragemodell {#query-model}

Die folgenden Funktionen erstellen eine Abfrage und lesen das erste Ergebnis
aus. Anwendungen und Adapter können die Abfrage konstruieren, Filter-Payloads
abgleichen und Ergebnisse über Modulgrenzen hinweg auslesen.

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

Eine leere Abfragezeichenkette findet alle Dokumente.
`search_query_match_all(limit, offset)` konstruiert diese Abfrage mit leeren
Filter-, Sortier- und Projektionseinstellungen. Die Seitengröße liegt im Bereich
von 1 bis einschließlich 1000. Der Offset ist eine nichtnegative Ganzzahl. Der
Adapter kodiert beide Werte als JSON-Ganzzahlen.

| Abfragefeld | Verwendung |
| --- | --- |
| `filter` | Vergleicht Felder mit `Eq`, `Gt`, `Gte`, `Lt` oder `Lte`. Verwenden Sie `In` für Zugehörigkeit, `And` und `Or` für Gruppen sowie `Not(Heap.new(filter))` für Negation. `RawFilter` leitet einen Backend-Ausdruck unverändert durch. |
| `sort` | Geordnete Liste von Feldnamen und Sortierrichtungen. Der erste Eintrag ist die primäre Sortierung. |
| `facets` | Attribute, für die Häufigkeitszählungen passender Werte angefordert werden. |
| `fields` | Abzurufende Attribute. Nehmen Sie `id` in eine explizite Projektion auf, wenn Sie identifizierte Treffer von Meilisearch verarbeiten. |
| `highlight` | Hervorzuhebende Attribute. Das formatierte Ergebnis begleitet jeden Treffer, sofern das Backend es bereitstellt. |

## Treffer und Ergebnisse {#hit-results}

`SearchHit.id` identifiziert das Dokument. `document` behält das zurückgegebene
JSON bei, `score` ist ein optionaler Gleitkomma-Rankingwert und `formatted` ist
optionales JSON. Meilisearch akzeptiert sowohl ganzzahlige Dokumentbezeichner als
auch Textbezeichner. Sein Adapter stellt beide im typisierten Treffer als Text
bereit und bewahrt das ursprüngliche JSON in `document`.
[Meilisearch Search API](https://www.meilisearch.com/docs/reference/api/search/search-with-post)

`SearchResults` enthält die Treffer, die geschätzte Gesamtanzahl, den
Seiten-Offset, die Verarbeitungszeit in Millisekunden sowie die
Facettenverteilungen. Jede `FacetDistribution` benennt ein Attribut und enthält
eine Liste von Wert/Anzahl-Paaren. Ungültige Antwortzählungen und Treffer ohne
brauchbaren Bezeichner erzeugen `SearchError.Backend`.

## IndexConfig {#indexconfig}

`index_config_default(primary_key)` erstellt eine Indexkonfiguration mit den
Standard-Rankingregeln. Ihre öffentlichen Felder legen den Primärschlüssel,
durchsuchbare, filterbare und sortierbare Attribute, Stoppwörter, Synonyme, das
optionale Distinct-Attribut und die Rankingregeln fest. Synonyme sind Paare aus
einem Begriff und einer Liste von Alternativen.

## Das SearchIndex-Protokoll {#searchindex-protocol}

| Operation | Ergebnis bei Erfolg |
| --- | --- |
| `search` | Die typisierte Ergebnisseite. |
| `upsert_documents` | Einreichung eines Stapels von Dokumenten. |
| `delete_document` | Einreichung einer Löschung anhand der Dokument-ID. |
| `delete_by_filter` | Eine Ganzzahl. Der Meilisearch-Adapter gibt derzeit bei der Task-Einreichung null zurück. Die Anzahl der Löschungen steht separat in den Task-Details zur Verfügung. |
| `configure` | Einreichung von Einstellungen für den Index. |
| `health` | Abschluss der Backend-Statusabfrage (`health`). |

Meilisearch verarbeitet Indexänderungen asynchron. Eine erfolgreiche
Einreichung kann der Sichtbarkeit in der Suche vorausgehen. Wenn Sie über eine
Task-UID verfügen, fragt `wait_for_task` per Polling ab, bis Abschluss,
Fehlschlag, Abbruch oder Zeitüberschreitung eintritt.

## Fehleroberfläche {#error-surface}

Jede Protokolloperation gibt ein `Result` mit `SearchError` zurück. Die
Varianten unterscheiden Netzwerk- und Backend-Fehler, ungültige Abfragen,
fehlende Indizes oder Dokumente, Schemakonflikte sowie zu große Stapel.
`TooManyDocuments` stellt die eingereichte Anzahl und das Limit bereit.

## Adapter-Vertrag für neue Backends {#adapter-contract-for-new-backends}

Implementieren Sie `SearchIndex` für einen an einen Index gebundenen Typ.
Übersetzen Sie Abfragefilter, Sortierreihenfolge, Projektion und Paginierung
in die Backend-Anfrage. Melden Sie nicht unterstützte Filter als
`SearchError.InvalidQuery` und bewahren Sie Backend-Fehler. Testen Sie die
Ergebnisdekodierung sowohl mit gültigen Antworten als auch mit fehlerhaften
Daten.
