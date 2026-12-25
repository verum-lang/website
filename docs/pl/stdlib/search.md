---
sidebar_position: 24
title: search
description: "Konstruowanie typowanych zapytań wyszukiwania, konsumowanie wyników oraz łączenie indeksu z adapterem HTTP Meilisearch."
status: unverified
locale: "pl"
canonicalId: "stdlib/search"
canonicalSha256: "6b8bd9e7a66b3623"
slug: "/pl/docs/stdlib/search"
---

# `core.search` {#core-search}

Typ `SearchIndex` reprezentuje pojedynczy indeks. Kod aplikacji dostarcza
`SearchQuery` i otrzymuje `SearchResults`. Adapter implementuje ten sam protokół
nad usługą wyszukiwania. Biblioteka standardowa udostępnia adapter Meilisearch
oparty na dostarczonym przez wywołującego kliencie `HttpClient`.

## Model dokumentu {#document-model}

Typ `Document` ma dwa publiczne pola. Jego pole `id: Text` identyfikuje dokument
podczas operacji wstawiania/aktualizacji (upsert) oraz usuwania. Pole `fields: JsonValue`
przechowuje ładunek. Dla dokumentu Meilisearch należy użyć obiektu JSON.

## Model zapytania {#query-model}

Poniższe funkcje budują zapytanie i odczytują pierwszy wynik. Aplikacje i adaptery
mogą konstruować zapytanie, dopasowywać ładunki filtrów oraz odczytywać wyniki ponad
granicami modułów.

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

Pusty ciąg zapytania dopasowuje wszystkie dokumenty. `search_query_match_all(limit, offset)`
konstruuje takie zapytanie z pustym filtrem, sortowaniem i ustawieniami projekcji.
Rozmiar strony mieści się w zakresie od 1 do 1000 włącznie. Przesunięcie (`offset`)
jest nieujemną liczbą całkowitą. Adapter koduje obie wartości jako liczby całkowite JSON.

| Pole zapytania | Zastosowanie |
| --- | --- |
| `filter` | Porównuj pola za pomocą `Eq`, `Gt`, `Gte`, `Lt` lub `Lte`. Użyj `In` do sprawdzenia przynależności, `And` oraz `Or` do grupowania, a `Not(Heap.new(filter))` do negacji. `RawFilter` przekazuje wyrażenie backendu dosłownie. |
| `sort` | Uporządkowana lista nazw pól i kierunków. Pierwszy wpis stanowi główne kryterium sortowania. |
| `facets` | Atrybuty, dla których należy zażądać zliczeń pasujących wartości. |
| `fields` | Atrybuty do pobrania. Uwzględnij `id` w jawnej projekcji podczas pobierania zidentyfikowanych trafień z Meilisearch. |
| `highlight` | Atrybuty do wyróżnienia (podświetlenia). Sformatowany wynik towarzyszy każdemu trafieniu, gdy backend go dostarcza. |

## Trafienie + Wyniki {#hit-results}

`SearchHit.id` identyfikuje dokument. `document` zachowuje zwrócony kod JSON,
`score` jest opcjonalną zmiennoprzecinkową punktacją rankingu, a `formatted` jest
opcjonalnym kodem JSON. Meilisearch akceptuje zarówno całkowitoliczbowe, jak i
tekstowe identyfikatory dokumentów. Jego adapter udostępnia oba jako tekst w
typowanym trafieniu i zachowuje oryginalny JSON w polu `document`. [API wyszukiwania Meilisearch](https://www.meilisearch.com/docs/reference/api/search/search-with-post)

`SearchResults` zawiera trafienia, szacowaną sumę wyników, przesunięcie strony,
czas przetwarzania w milisekundach oraz rozkłady faset. Każdy `FacetDistribution`
nazywa atrybut i przechowuje listę par wartość/liczność. Nieprawidłowe liczby w
odpowiedzi oraz trafienia bez użytecznego identyfikatora powodują błąd
`SearchError.Backend`.

## IndexConfig {#indexconfig}

`index_config_default(primary_key)` tworzy konfigurację indeksu z domyślnymi
regułami rankingu. Jej publiczne pola określają klucz główny, atrybuty przeszukiwalne,
filtrowalne i sortowalne, słowa pomijane (stop words), synonimy, opcjonalny atrybut
unikalności (`distinct`) oraz reguły rankingu. Synonimy to pary złożone z terminu i
listy alternatyw.

## Protokół SearchIndex {#searchindex-protocol}

| Operacja | Wynik po powodzeniu |
| --- | --- |
| `search` | Typowana strona wyników wyszukiwania. |
| `upsert_documents` | Przesłanie partii dokumentów. |
| `delete_document` | Przesłanie usunięcia według identyfikatora dokumentu. |
| `delete_by_filter` | Liczba całkowita. Adapter Meilisearch obecnie zwraca zero przy przesłaniu zadania. Liczba usuniętych dokumentów staje się dostępna osobno w szczegółach zadania. |
| `configure` | Przesłanie ustawień dla indeksu. |
| `health` | Zakończenie żądania stanu (health) backendu. |

Meilisearch przetwarza zmiany indeksu asynchronicznie. Pomyślne przesłanie zadania
może poprzedzać widoczność zmian w wynikach wyszukiwania. Gdy masz identyfikator UID
zadania, `wait_for_task` odpytuje je aż do ukończenia, niepowodzenia, anulowania lub
przekroczenia limitu czasu.

## Powierzchnia błędów {#error-surface}

Każda operacja protokołu zwraca `Result` z typem `SearchError`. Warianty rozróżniają
błędy sieci i backendu, nieprawidłowe zapytania, brakujące indeksy lub dokumenty,
konflikty schematu oraz zbyt duże partie. `TooManyDocuments` udostępnia przesłaną
liczbę oraz limit.

## Kontrakt adaptera dla nowych backendów {#adapter-contract-for-new-backends}

Zaimplementuj protokół `SearchIndex` dla typu powiązanego z indeksem. Przetłumacz
filtry zapytania, kolejność, projekcję oraz stronicowanie na żądanie backendu.
Zgłaszaj nieobsługiwane filtry jako `SearchError.InvalidQuery` i zachowuj błędy
backendu. Przetestuj dekodowanie wyników zarówno na prawidłowych odpowiedziach, jak
i zniekształconych danych.
