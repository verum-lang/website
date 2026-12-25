---
sidebar_position: 7
title: Walidacja parametrów ścieżki
description: Sprawdzanie całkowitoliczbowych i tekstowych parametrów ścieżki w żądaniach Weft oraz zwracanie odpowiedzi HTTP 400, gdy wartość nie przejdzie walidacji.
locale: "pl"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "c2b2a858cfc1b3e9"
slug: "/pl/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

Handler może walidować przechwycony segment URL za pomocą `refined_path_int` lub `refined_path_text`. Obie funkcje odczytują nazwany parametr z `WeftRequest` i zwracają `Result<T, ExtractRejection>`. Router wypełnia te parametry podczas dopasowywania ścieżki żądania.

Wszystkie publiczne elementy z `core.net.weft.refined_routes` są również reeksportowane przez moduł parasolowy `core.net.weft`.

## Reguły całkowitoliczbowe i tekstowe {#integer-and-text-rules}

| Fabryka | Sygnatura | Akceptowane wartości |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Liczby całkowite dziesiętne ze znakiem pomiędzy `min` a `max`, włącznie z oboma krańcami. |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Dokładne dopasowania z podanej listy `List<Text>`, włącznie z tekstem Unicode. |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | Od jednej do 64 liter ASCII, cyfr lub dywizów (`[0-9a-zA-Z-]`). |

Użyj `refined_path_int(&req, &rule)`, aby uzyskać `Int`. Użyj `refined_path_text(&req, &rule)`, aby uzyskać `Text` na własność. Każdy ekstraktor odczytuje żądanie poprzez referencję współdzieloną.

```verum
mount core.net.weft.error.{ExtractRejection};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.refined_routes.{int_between, refined_path_int, slug, refined_path_text};

fn user_id(req: &WeftRequest) -> Result<Int, ExtractRejection> {
    let rule = int_between("id", 2, 4);
    refined_path_int(req, &rule)
}

fn article_slug(req: &WeftRequest) -> Result<Text, ExtractRejection> {
    let rule = slug("slug");
    refined_path_text(req, &rule)
}
```

Dla przechwycenia o nazwie `id` wartość `02` zwraca `Result.Ok(2)`. Brakujące przechwycenie zwraca `ExtractRejection.MissingParam(name)`. Niepoprawna składnia liczby całkowitej oraz wartości niespełniające predykatu zwracają `ExtractRejection.InvalidParam { name, value, expected }`. Obie odmowy implementują `IntoResponse` i dają w wyniku status HTTP 400. Błąd zachowuje oryginalną pisownię segmentu, więc `0005` pojawia się jako `0005` w komunikacie zwracanym przez `public_message()`.

## Własne predykaty {#custom-predicates}

`PathRefinement.new(name: Text, expected: Text, check: fn(T) -> Bool)` przechowuje predykat typu `fn(T) -> Bool`. Ekstraktor przekazuje predykatowi wartość na własność. Predykat tekstowy może zachować ten tekst, a udana ekstrakcja zwraca oryginalną pisownię. Podaj krótki opis `expected` dla publicznego komunikatu błędu.

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

Zobacz [router](./router), aby poznać zasady dopasowywania ścieżek, oraz [dokumentację handlera](./handler), aby zapoznać się ze zwykłymi ekstraktorami ścieżek i zapytań.
