---
sidebar_position: 7
title: Validación de parámetros de ruta
description: Valida parámetros de ruta enteros y de texto en peticiones Weft y devuelve una respuesta HTTP 400 cuando un valor falla la validación.
locale: "es"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "c2b2a858cfc1b3e9"
slug: "/es/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

Un manejador puede validar un segmento de URL capturado con `refined_path_int` o `refined_path_text`. Ambas funciones leen un parámetro con nombre desde `WeftRequest` y devuelven un `Result<T, ExtractRejection>`. El enrutador rellena esos parámetros cuando coincide con la ruta de la petición.

Todos los elementos públicos de `core.net.weft.refined_routes` también se reexportan desde el módulo paraguas `core.net.weft`.

## Reglas de enteros y texto {#integer-and-text-rules}

| Factoría | Firma | Valores que acepta |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Enteros decimales con signo entre `min` y `max`, incluidos ambos extremos. |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Coincidencias exactas en la `List<Text>` proporcionada, incluido texto Unicode. |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | De 1 a 64 letras ASCII, dígitos o guiones (`[0-9a-zA-Z-]`). |

Usa `refined_path_int(&req, &rule)` para obtener un `Int`. Usa `refined_path_text(&req, &rule)` para obtener un `Text` con propiedad. Cada extractor lee la petición a través de una referencia compartida.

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

Para una captura llamada `id`, `02` devuelve `Result.Ok(2)`. Una captura ausente devuelve `ExtractRejection.MissingParam(name)`. La sintaxis entera no válida y los valores que no cumplen el predicado devuelven `ExtractRejection.InvalidParam { name, value, expected }`. Ambos rechazos implementan `IntoResponse` y producen el estado HTTP 400. El error conserva la escritura original del segmento, por lo que `0005` aparece como `0005` en el mensaje devuelto por `public_message()`.

## Predicados personalizados {#custom-predicates}

`PathRefinement.new(name: Text, expected: Text, check: fn(T) -> Bool)` almacena un predicado de tipo `fn(T) -> Bool`. El extractor entrega al predicado un valor con propiedad. Un predicado de texto puede retener ese texto, y una extracción exitosa devuelve la escritura original. Proporciona una descripción corta en `expected` para el mensaje de error público.

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

Consulta el [enrutador](./router) para la coincidencia de rutas y la [referencia de manejadores](./handler) para los extractores ordinarios de ruta y consulta.
