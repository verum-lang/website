---
sidebar_position: 7
title: "Convalida dei parametri di percorso"
description: "Verifica i parametri di percorso interi e testuali nelle richieste Weft e restituisce una risposta HTTP 400 quando un valore non supera la convalida."
locale: "it"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "c2b2a858cfc1b3e9"
slug: "/it/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

Un handler può convalidare un segmento URL catturato tramite `refined_path_int` o `refined_path_text`. Entrambe le funzioni leggono un parametro con nome da `WeftRequest` e restituiscono un `Result<T, ExtractRejection>`. Il router popola tali parametri quando abbina il percorso della richiesta.

Tutti gli elementi pubblici in `core.net.weft.refined_routes` sono inoltre riesportati dal modulo ombrello `core.net.weft`.

## Regole per interi e testo {#integer-and-text-rules}

| Fabbrica | Firma | Valori accettati |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Interi decimali con segno compresi tra `min` e `max`, inclusi entrambi gli estremi. |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Corrispondenze esatte nella `List<Text>` fornita, incluso testo Unicode. |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | Da 1 a 64 lettere ASCII, cifre o trattini (`[0-9a-zA-Z-]`). |

Usa `refined_path_int(&req, &rule)` per ottenere un `Int`. Usa `refined_path_text(&req, &rule)` per ottenere un `Text` posseduto. Ciascun estrattore legge la richiesta tramite un riferimento condiviso.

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

Per una cattura chiamata `id`, `02` restituisce `Result.Ok(2)`. Una cattura mancante restituisce `ExtractRejection.MissingParam(name)`. Sintassi intera non valida e valori che non soddisfano il predicato restituiscono `ExtractRejection.InvalidParam { name, value, expected }`. Entrambi i rifiuti implementano `IntoResponse` e producono lo stato HTTP 400. L'errore conserva la grafia originale del segmento, quindi `0005` compare come `0005` nel messaggio restituito da `public_message()`.

## Predicati personalizzati {#custom-predicates}

`PathRefinement.new(name: Text, expected: Text, check: fn(T) -> Bool)` memorizza un predicato di tipo `fn(T) -> Bool`. L'estrattore passa al predicato un valore posseduto. Un predicato testuale può trattenere quel testo e un'estrazione riuscita restituisce la grafia originale. Fornisci una breve descrizione `expected` per il messaggio di errore pubblico.

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

Consulta il [router](./router) per la corrispondenza dei percorsi e il [riferimento dell'handler](./handler) per gli estrattori ordinari di percorso e query.
