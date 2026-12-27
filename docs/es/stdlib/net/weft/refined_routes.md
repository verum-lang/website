---
sidebar_position: 7
title: Validación de parámetros de ruta
description: Extracción de parámetros de ruta enteros y de texto comprobados por predicados con PathRefinement<T>, factorías de reglas integradas y rechazos HTTP 400 automáticos.
status: unverified
status_detail: "PathRefinement<T>, las factorías de reglas y refined_path_int/refined_path_text están implementados en core.net.weft.refined_routes; no existe una fila dedicada por submódulo en INVENTORY.md."
locale: "es"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "410390ccd4816bc9"
slug: "/es/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

`core.net.weft.refined_routes` valida segmentos capturados de la ruta URL procedentes de `WeftRequest` frente a predicados tipados antes de que se ejecute el código de dominio. Todos los elementos públicos se reexportan desde el módulo paraguas `core.net.weft`.

## Inicio rápido {#quick-start}

Construya reglas de ruta reutilizables de enteros, listas de permitidos, slugs y predicados personalizados con `PathRefinement<T>`:

```verum
mount core.net.weft.refined_routes.{PathRefinement, int_between, slug, text_one_of};

fn is_even_positive(n: Int) -> Bool {
    n > 0 && (n % 2 == 0)
}

fn main() {
    let version_rule = int_between("version", 1, 5);
    let env_rule = text_one_of("env", ["dev", "staging", "prod"]);
    let slug_rule = slug("post");
    let bucket_rule = PathRefinement.new("bucket", "positive even integer", is_even_positive);
    let _ = (version_rule, env_rule, slug_rule, bucket_rule);
    print("weft refined_routes rules ok\n");
}
```

## Factorías de reglas integradas {#built-in-rule-factories}

| Factoría | Firma | Valores aceptados |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Enteros decimales con signo `min <= n <= max` (inclusive) |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Miembro exacto de `allowed` (incluido texto Unicode) |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | De 1 a 64 letras ASCII, dígitos o guiones (`[0-9a-zA-Z-]`) |

## Funciones de extracción {#extraction-functions}

```verum
public fn refined_path_int(
    req: &WeftRequest,
    rule: &PathRefinement<Int>,
) -> Result<Int, ExtractRejection>;

public fn refined_path_text(
    req: &WeftRequest,
    rule: &PathRefinement<Text>,
) -> Result<Text, ExtractRejection>;
```

Ambos extractores toman prestados `&WeftRequest` y `&PathRefinement<T>`:

- Para una captura entera como `02`, `refined_path_int` analiza el texto decimal y comprueba el predicado, devolviendo `Result.Ok(2)`.
- Una captura ausente devuelve `ExtractRejection.MissingParam(name)`.
- Una sintaxis no entera o un predicado fallido devuelve `ExtractRejection.InvalidParam { name, value, expected }`, preservando la grafía original del segmento de URL (por ejemplo, `0005` en `public_message()`).
- `ExtractRejection` implementa `IntoResponse` y renderiza ambas variantes de fallo como HTTP `400 Bad Request`.

## Predicados personalizados {#custom-predicates}

Defina reglas de ruta específicas de dominio con `PathRefinement.new(name, expected, check)`:

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn is_even_positive(n: Int) -> Bool {
    n > 0 && (n % 2 == 0)
}

fn even_bucket_rule() -> PathRefinement<Int> {
    PathRefinement.new("bucket", "positive even integer", is_even_positive)
}
```

El extractor pasa un `T` en propiedad a `check: fn(T) -> Bool` y devuelve la grafía original para capturas de texto aceptadas. Mantenga `expected` conciso y seguro para el cliente porque aparece en `ExtractRejection.public_message()`.

## Ejemplo completo de servidor {#worked-server-example}

Este ejemplo completo registra una ruta parametrizada en `Router`, valida tanto `:version` como `:slug` dentro de un `Handler`, convierte cualquier `ExtractRejection` en una respuesta HTTP 400 y enlaza el servidor con `WeftApp`:

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{IntoResponse, WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.refined_routes.{
    int_between, text_one_of, slug,
    refined_path_int, refined_path_text,
};
mount core.net.weft.response_ext.{resp_json};
mount core.net.weft.router.{Router};

type ArticleHandler is ();

implement Handler for ArticleHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let ver_rule = text_one_of("version", ["v1", "v2"]);
        let id_rule = int_between("org_id", 1, 1_000_000);
        let slug_rule = slug("slug");

        let version = match refined_path_text(&req, &ver_rule) {
            Result.Ok(v)    => v,
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let org_id = match refined_path_int(&req, &id_rule) {
            Result.Ok(id)   => id,
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let article_slug = match refined_path_text(&req, &slug_rule) {
            Result.Ok(s)    => s,
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };

        let body = f"{{\"version\":\"{version}\",\"org\":{org_id},\"slug\":\"{article_slug}\"}}";
        Result.Ok(resp_json(body))
    }
}

async fn run_article_server() -> Result<(), Text> {
    let router = Router.new()
        .route("/api/:version/orgs/:org_id/articles/:slug", Method.Get, ArticleHandler);

    let server = WeftApp.new(router).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## Véase también {#see-also}

- [Enrutador](/es/docs/stdlib/net/weft/router) — sintaxis de patrones de ruta (`:param`, `*wildcard`) y precedencia de coincidencia.
- [Manejadores y extractores FromRequest](/es/docs/stdlib/net/weft/handler) — `path_text`, `path_int`, `query_*` y `Json<T>`.
- [Modelo de errores](/es/docs/stdlib/net/weft/error) — `ExtractRejection` e `IntoResponse`.
