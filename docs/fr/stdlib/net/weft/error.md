---
sidebar_position: 6
title: Modèle d'erreurs — IntoResponse, WeftError, ExtractRejection
description: Des erreurs typées qui produisent toujours une réponse. Une classification selon cinq axes (Transient / Permanent / Security / Client / Upstream) pilote automatiquement les politiques de réessai, de coupe-circuit et de délestage.
locale: "fr"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c4fa57b2eb21f0b6"
slug: "/fr/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Le modèle d'erreurs de Verum fait de « toute erreur doit produire une réponse »
un contrat typé, et non un vœu pieux à l'exécution.

Source : `core/net/weft/error.vr`.

## `IntoResponse` — toute erreur produit une réponse {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

L'erreur associée à chaque gestionnaire implémente `IntoResponse`. À la frontière
de la route, l'implémentation par défaut `into_route_result` retourne sa réponse rendue.
`WeftError` redéfinit cette méthode afin de retourner l'erreur classifiée d'origine.
Un appelant peut ainsi distinguer un dépassement de délai du gestionnaire d'une réponse
applicative portant le statut 409 ou 422.

Les implémentations intégrées couvrent les cas courants :

```verum
implement IntoResponse for Response {
    fn into_response(self) -> Response { self }
}

implement IntoResponse for StatusCode {
    fn into_response(self) -> Response { resp_status(self) }
}

implement IntoResponse for Text {
    fn into_response(self) -> Response { resp_text(self) }
}

implement IntoResponse for () {
    fn into_response(self) -> Response { resp_ok() }
}
```

Ainsi, retourner `Ok("hello")` depuis un gestionnaire suffit — `Text`
implémente `IntoResponse`. Retourner `Ok(())` renvoie 200 avec un
corps vide. Retourner `Err(StatusCode.new(404))` renvoie 404 avec
un corps vide.

## `WeftErrorCategory` — une taxonomie qui pilote les politiques {#wefterrorcategory-taxonomy-that-drives-policy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;
```

Cinq axes, chacun doté d'un statut HTTP par défaut et d'un indicateur de réessai :

| Variante | Statut par défaut | Réessayable | Quand |
|---|---|---|---|
| `ErrTransient` | 503 Service Unavailable | oui | Saturation de capacité, régulation de débit, coupure réseau transitoire. |
| `ErrPermanent` | 500 Internal Server Error | non | Violation d'invariant interne, état non géré. |
| `ErrSecurity` | 403 Forbidden | non | Échec d'authentification, inadéquation de capacité — ne jamais renvoyer au client. |
| `ErrClient` | 400 Bad Request | non | Entrée mal formée, échec de validation. |
| `ErrUpstream` | 502 Bad Gateway | oui | Erreur d'un service en aval, dépassement de délai en amont. |

Accesseurs :

```verum
implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode
    public fn is_retryable(&self) -> Bool
}
```

Cette taxonomie pilote directement le comportement des middlewares :

- `RetryLayer` lit `category()` sur l'erreur du service interne.
  Seules `Transient` et `Upstream` sont réessayées — réessayer une
  erreur `Client` (400) constitue un gaspillage inutile de capacité.
- `CircuitBreakerLayer` ne comptabilise que `Transient` et `Upstream`
  dans le taux d'échec du coupe-circuit. Un gestionnaire qui lève
  `Client` 1 000 fois de suite ne déclenche pas le coupe-circuit.
- `TracingLayer` et `MetricsLayer` peuvent atténuer la verbosité des
  erreurs `Client` (attendues) et amplifier les erreurs `Permanent`
  (toujours dignes d'intérêt).

## `WeftError` — erreur de base pour les défaillances internes du framework {#wefterror-base-error-for-framework-internal-failures}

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
```

Chaque variante possède :

- Une méthode `category()` associée à l'une des cinq valeurs de `WeftErrorCategory`
  (par exemple `Timeout` correspond à `ErrTransient`, `Internal` à `ErrPermanent`).
- Une méthode `status()` retournant un `StatusCode` spécifique (par exemple `Timeout` vaut
  504, `Overloaded` vaut 503).
- Une méthode `public_message()` — le message sûr à exposer dans le corps
  de la réponse. Les erreurs internes omettent délibérément d'inclure la
  raison destinée aux développeurs dans le message public.
- Une implémentation `IntoResponse` qui transmet `status()` ainsi que
  `public_message()` au client.

```verum
implement WeftError {
    public fn category(&self) -> WeftErrorCategory;
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}

implement IntoResponse for WeftError {
    fn into_response(self) -> Response {
        let status = self.status();
        let msg = self.public_message();
        resp_with_body_text(resp_status(status), msg)
    }
}
```

## `ExtractRejection` — erreurs typées d'extracteur {#extractrejection-typed-extractor-errors}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);
```

Le type `Rejection` de tout extracteur est soit `ExtractRejection` directement,
soit un autre type qui implémente `IntoResponse`. Correspondances par défaut :

- `PayloadTooLarge` -> 413
- tout le reste -> 400

`public_message()` formate le détail structuré en un message
lisible par un humain : `parameter \`id\` = \`abc\` is not a valid integer`.

## Modèle d'erreur applicative {#application-error-pattern}

Une application typique définit sa propre taxonomie au-dessus des erreurs
du framework :

```verum
type ApiError is
    | NotFound(Text)
    | ValidationError(List<FieldError>)
    | InternalError(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            NotFound(what) =>
                Response.not_found(f"{what} not found"),
            ValidationError(errors) =>
                Response.bad_request(Json { inner: errors }),
            InternalError(msg) => {
                // Pour les journaux : détail complet.
                Logger.error(f"internal: {msg}");
                // Pour le client : le strict minimum.
                Response.internal_server_error("internal error")
            },
            Unauthorized =>
                Response.unauthorized(),
        }
    }
}
```

Les gestionnaires retournent `Result<T, ApiError>`. Le compilateur vérifie que chaque chemin
retourne soit `Ok(T)` (qui implémente `IntoResponse` via `T`),
soit `Err(ApiError)` (qui l'implémente via l'implémentation ci-dessus).
Aucun chemin ne peut omettre de produire une réponse.

## Chaînes d'erreurs et source {#error-chains-and-source}

Une évolution future ajoute `Error` en tant que protocole de première classe :

```verum
public type Error is protocol {
    fn message(&self) -> Text;
    fn source(&self) -> Maybe<&dyn Error>;
    fn backtrace(&self) -> Maybe<Backtrace>;
    fn category(&self) -> ErrorCategory;
}
```

`source()` fournit la chaîne — `HandlerError -> RepositoryError ->
DbError -> IoError`. Le middleware de journalisation déroule toute la chaîne
dans un enregistrement JSON structuré ; le client ne voit que le
`public_message()` de plus haut niveau.

La couche de délai d'expiration de requête préserve la variante `WeftError` et la charge utile du gestionnaire. Pour une erreur personnalisée, elle appelle `IntoResponse.into_route_result`. L'implémentation par défaut retourne la réponse produite par `into_response`, y compris son statut HTTP. Une requête expirée produit `WeftError.Timeout`. [Délais d'expiration de requête](./service#set-a-request-deadline)

## `errdefer` — nettoyage sur chemin d'erreur {#errdefer-error-path-cleanup}

L'instruction `errdefer` de Verum enregistre un bloc qui ne s'exécute que si la fonction
retourne `Err` :

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, E> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }     // nettoyage uniquement en cas d'erreur
    let data = conn.query().await?;
    pool.release(conn);                   // chemin normal
    Ok(data)
}
```

Weft l'utilise sur les chemins critiques (acquisition de tampon -> libération via `errdefer` ->
utilisation -> libération en cas de succès). Aucun code standard `try-finally` n'est nécessaire.

## Statut {#status}

- **Implémentation** : complète.
- **Conformité** : test `error_shape` réussi.
- **Phase** : 1 clôturée ; le protocole `Error` de première classe avec `source()`
  / `backtrace()` fait l'objet d'un suivi en phase 6.

## Documentation connexe {#related-documentation}

- [Service / Layer / ServiceBuilder](./service) — les erreurs traversent la composition de couches.
- [Gestionnaire et extracteurs](./handler) — `ExtractRejection` est l'erreur typée d'extracteur.
- [Contre-pression](./backpressure) — utilise `category().is_retryable()`.
