---
sidebar_position: 6
title: "Modèle d'erreurs — IntoResponse, WeftError, ExtractRejection"
description: "Erreurs typées produisant systématiquement une réponse via IntoResponse, accompagnées d'une classification WeftErrorCategory à cinq axes pilotant les middlewares de nouvelle tentative, de disjoncteur et de délestage."
status: partial
status_detail: "core-tests/net/weft/error et la suite chapeau core-tests/net/weft réussissent sous l'interpréteur en couvrant WeftError, WeftErrorCategory, ExtractRejection et IntoResponse ; la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c1ab3baec1838ade"
slug: "/fr/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Le modèle d’erreurs de Weft fait de « toute erreur produit une réponse HTTP »
un contrat typé vérifié à la compilation via `IntoResponse`, associé à
`WeftErrorCategory` afin que les couches de résilience classent les
défaillances de manière cohérente.

## Démarrage rapide {#quick-start}

Classez les variantes de `WeftError` selon leur catégorie de politique, leur statut HTTP, leur capacité à être réessayées et leur message public expurgé :

```verum
mount core.net.weft.error.{WeftError, WeftErrorCategory};

fn main() {
    let timeout = WeftError.Timeout;
    assert_eq(timeout.category(), WeftErrorCategory.ErrTransient);
    assert(timeout.category().is_retryable());
    assert_eq(timeout.status().code(), 504);

    let internal = WeftError.Internal("db password leak");
    assert_eq(internal.category(), WeftErrorCategory.ErrPermanent);
    assert(!internal.category().is_retryable());
    assert(!internal.public_message().contains("password"));
    print(f"weft error ok: timeout={timeout.status().code()}, internal={internal.status().code()}\n");
}
```

## `IntoResponse` — toute erreur produit une réponse {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

Chaque type associé `Handler.Error` doit implémenter `IntoResponse`. À la
frontière du routeur, l’implémentation par défaut `into_route_result` convertit
une erreur applicative en `Result.Ok(response)`. `WeftError` redéfinit
`into_route_result` pour se préserver sous la forme `Result.Err(self)` afin que
les middlewares externes (tels que `TimeoutLayer`, `RetryLayer` ou
`CircuitBreakerLayer`) puissent distinguer une expiration ou une surcharge du
framework d’une réponse applicative `409` ou `422`.

Les implémentations intégrées d’`IntoResponse` couvrent les types de retour
courants :

| Type | Réponse produite |
| --- | --- |
| `Response` | Transmise inchangée |
| `StatusCode` | Réponse vide avec ce statut (`resp_status(code)`) |
| `Text` | Réponse texte UTF-8 `200 OK` (`resp_text(text)`) |
| `()` | Réponse vide `200 OK` (`resp_ok()`) |
| `WeftError` | `self.status()` + `self.public_message()` (préservée comme `Result.Err` à travers les frontières de route) |
| `ExtractRejection` | `413` pour `PayloadTooLarge`, `400` pour les autres variantes + `self.public_message()` |

## `WeftErrorCategory` — taxonomie de politique à cinq axes {#wefterrorcategory-five-axis-policy-taxonomy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;

implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode;
    public fn is_retryable(&self) -> Bool;
}
```

| Variante | `Display` | `Debug` | Statut par défaut | Réessayable | Quand |
| --- | --- | --- | --- | :---: | --- |
| `ErrTransient` | `"transient"` | `"ErrTransient"` | `503 Service Unavailable` | Oui | Épuisement de capacité, expiration de délai, microcoupure réseau transitoire |
| `ErrPermanent` | `"permanent"` | `"ErrPermanent"` | `500 Internal Server Error` | Non | Violation d’invariant interne, état non géré |
| `ErrSecurity` | `"security"` | `"ErrSecurity"` | `403 Forbidden` | Non | Échec d’authentification ou d’autorisation — ne jamais renvoyer de détails internes |
| `ErrClient` | `"client"` | `"ErrClient"` | `400 Bad Request` | Non | Entrée client mal formée ou échec de validation |
| `ErrUpstream` | `"upstream"` | `"ErrUpstream"` | `502 Bad Gateway` | Oui | Erreur d’un service en aval ou défaillance de transport amont |

`WeftErrorCategory` implémente `Display`, `Debug`, `PartialEq`, `Eq`, `Copy` et
`Clone`, afin que les catégories puissent être formatées dans les
journaux/métriques et comparées directement avec `==` / `!=`.

Les couches middleware de `core.net.proxy.{retry, circuit_breaker}` inspectent `category()` directement :

- `RetryLayer` (`core.net.proxy.retry`) réessaie les erreurs dont `category().is_retryable()` vaut `true` (`ErrTransient`, `ErrUpstream`) ainsi que les réponses HTTP `502`/`503`/`504` sur les requêtes idempotentes ou dotées d’une clé d’idempotence, évitant des tentatives inutiles sur des erreurs client `400`.
- `CircuitBreakerLayer` (`core.net.proxy.circuit_breaker`) ne comptabilise que les erreurs réessayables (`ErrTransient`, `ErrUpstream`) et les réponses HTTP `502`/`503`/`504` pour déclencher le disjoncteur.

## `WeftError` — erreurs du framework {#wefterror-framework-errors}

```verum
public type WeftError is
    | BadRequest(Text)
    | RouteNotFound
    | MethodNotAllowed
    | ExtractionRejected(Text)
    | Timeout
    | Overloaded
    | UpstreamIo(Text)
    | Internal(Text);

implement WeftError {
    public fn category(&self) -> WeftErrorCategory;
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

- `Timeout` correspond à `ErrTransient` / HTTP `504`.
- `Overloaded` correspond à `ErrTransient` / HTTP `503`.
- `Internal(detail)` correspond à `ErrPermanent` / HTTP `500` et omet
  délibérément `detail` de `public_message()` afin que les diagnostics internes
  ne fuitent pas vers les clients.
- `WeftError` implémente `Display`, `Debug`, `PartialEq`, `Eq` et `IntoResponse`.

## `ExtractRejection` — échecs typés d’extracteurs {#extractrejection-typed-extractor-failures}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);

implement ExtractRejection {
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

`ExtractRejection` implémente `IntoResponse` et `Debug`. `status()` associe `PayloadTooLarge` au statut HTTP `413` et toutes les autres variantes au statut HTTP `400`, en formatant des détails structurés via `public_message()`. Notez que les champs nommés d’`InvalidParam` (`name`, `value`, `expected`) sont privés en dehors de `core.net.weft` ; les appelants externes filtrent avec `InvalidParam { .. }` et inspectent les diagnostics via `public_message()`.

## Motif d’erreurs applicatives {#application-error-pattern}

Définissez des erreurs de domaine implémentant `IntoResponse` à l’aide des
constructeurs de `core.net.weft.response_ext` (`resp_not_found`,
`resp_bad_request`, `resp_internal_error`, `resp_status`,
`resp_with_body_text`) :

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.error.{IntoResponse};
mount core.net.weft.response_ext.{
    resp_not_found, resp_bad_request, resp_internal_error,
    resp_status, resp_with_body_text,
};

type ApiError is
    | NotFound(Text)
    | ValidationError(Text)
    | InternalError(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound(what) =>
                resp_with_body_text(resp_not_found(), f"{what} not found"),
            ApiError.ValidationError(reason) =>
                resp_with_body_text(resp_bad_request(), reason),
            ApiError.InternalError(_detail) =>
                // Journalisez `_detail` en interne ; renvoyez un corps générique au client.
                resp_with_body_text(resp_internal_error(), "internal error"),
            ApiError.Unauthorized =>
                resp_status(StatusCode.unauthorized()),
        }
    }
}
```

Consultez [échéances de requête](./service#set-a-request-deadline) pour voir
comment `TimeoutLayer` préserve les variantes `WeftError` tout en rendant les
erreurs `IntoResponse` personnalisées.

## `errdefer` pour le nettoyage sur chemin d’erreur {#errdefer-for-error-path-cleanup}

Utilisez `errdefer` de Verum pour exécuter le nettoyage de ressources
uniquement lorsqu’une fonction sort avec `Result.Err(...)` :

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, PoolError> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }
    let data = conn.query().await?;
    pool.release(conn);
    Result.Ok(data)
}
```

## Voir aussi {#see-also}

- [Service / Layer / ServiceBuilder](./service) — propagation d’erreurs à travers les couches et `TimeoutLayer`.
- [Extracteurs Handler et FromRequest](./handler) — `ExtractRejection` et `JsonExtractError`.
- [Contre-pression et délestage](./backpressure) — `WeftError.Overloaded` et `category().is_retryable()`.
