---
sidebar_position: 7
title: Validación de parámetros de ruta
description: Valida parámetros de ruta enteros y de texto en peticiones Weft y devuelve una respuesta HTTP 400 cuando un valor no supera la validación.
locale: "es"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "ba5939185d1fb818"
slug: "/es/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

Un manejador puede validar un segmento de URL capturado con `refined_path_int` o `refined_path_text`. Ambas funciones leen un parámetro con nombre desde `WeftRequest` y devuelven un `Result`. El enrutador rellena esos parámetros cuando hace coincidir la ruta de la petición.

## Reglas para enteros y texto {#integer-and-text-rules}

| Factoría | Valores que acepta |
| --- | --- |
| `int_between(name, min, max)` | Enteros decimales con signo entre `min` y `max`, ambos extremos incluidos. |
| `text_one_of(name, allowed)` | Coincidencias exactas en el `List<Text>` suministrado, incluido texto Unicode. |
| `slug(name)` | De 1 a 64 letras ASCII, dígitos o guiones. |

Usa `refined_path_int(&req, &rule)` para obtener un `Int`. Usa `refined_path_text(&req, &rule)` para obtener un `Text` en propiedad. Cada extractor lee la petición a través de una referencia compartida.

```verum
mount core.net.weft.error.{ExtractRejection};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.refined_routes.{int_between, refined_path_int};

fn user_id(req: &WeftRequest) -> Result<Int, ExtractRejection> {
    let rule = int_between("id", 2, 4);
    refined_path_int(req, &rule)
}
```

Para una captura llamada `id`, `02` devuelve `Result.Ok(2)`. Una captura ausente devuelve `ExtractRejection.MissingParam`. Una sintaxis inválida o valores fuera del rango devuelven `ExtractRejection.InvalidParam`. Ambos rechazos producen el estado HTTP 400. El error conserva el segmento original, de modo que `0005` aparece como `0005` en el mensaje devuelto por `public_message()`.

## Predicados personalizados {#custom-predicates}

`PathRefinement.new(name, expected, check)` almacena un predicado de tipo `fn(T) -> Bool`. El extractor entrega al predicado un valor en propiedad. Un predicado de texto puede conservar ese texto, y una extracción exitosa devuelve la grafía original. Proporciona una descripción breve en `expected` para el mensaje de error público.

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

Consulta el [enrutador](./router) para la coincidencia de rutas y la [referencia de manejadores](./handler) para los extractores ordinarios de ruta y consulta.
