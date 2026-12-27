---
sidebar_position: 3
title: Gestionnaire et extracteurs FromRequest
description: WeftRequest, Handler, Middleware, Next, catch_panic, FromRequest et extracteurs intégrés, dont PathParam<T>, QueryParam<T>, BodyBytes, BodyText et Json<T>.
locale: "fr"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "e77f3b36162f003e"
slug: "/fr/docs/stdlib/net/weft/handler"
status: unverified
status_detail: "WeftRequest, Handler, Middleware, Next affine, catch_panic, FromRequest et les extracteurs Json<T> sont implémentés dans core.net.weft.{handler, json_extractor} ; aucune ligne de conformité dédiée par sous-module n'existe dans INVENTORY.md."
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

La couche de gestionnaire définit l’enregistrement de requête côté serveur, les
protocoles `Handler` et `Middleware`, ainsi que des extracteurs de requêtes
typés.

Sources : `core/net/weft/handler.vr`,
`core/net/weft/json_extractor.vr`.

## Démarrage rapide {#quick-start}

Construisez une `WeftRequest` en mémoire et inspectez ses paramètres de requête décodés en pourcentage ainsi que ses accesseurs de corps UTF-8 :

```verum
mount core.net.http.{Headers, Method};
mount core.net.weft.handler.{WeftRequest};

fn main() {
    let headers = Headers.new();
    let body: List<Byte> = b"hello weft".to_list();
    let req = WeftRequest.new(
        Method.Post,
        "/items",
        Maybe.Some("page=2&q=hello+world"),
        headers,
        body,
    );
    assert_eq(req.query_param(&"page"), Maybe.Some("2"));
    assert_eq(req.query_param(&"q"), Maybe.Some("hello world"));
    assert_eq(req.body_text(), "hello weft");
    assert_eq(req.body_bytes().len(), 10);
    print(f"weft handler ok: path={req.path}, body={req.body_text()}\n");
}
```

## `WeftRequest` — requête enrichie côté serveur {#weftrequest-server-side-enriched-request}

```verum
public type WeftRequest is {
    public method: Method,
    public path: Text,
    public raw_query: Maybe<Text>,
    public headers: Headers,
    public body: List<Byte>,
    public path_params: Map<Text, Text>,    // rempli par le routeur lors de la correspondance
    public peer_addr: Maybe<SocketAddr>,
};
```

Les sept champs sont des données applicatives publiques destinées aux
adaptateurs et aux middlewares. Les appelants peuvent construire une requête et
mettre à jour ses champs. La construction d’une requête, y compris avec un
`peer_addr` fourni, n’établit aucune garantie d’authentification. Le routeur
remplit `path_params` après une correspondance réussie ; l’écouteur remplit
`peer_addr` avant d’invoquer le gestionnaire.

### Accesseurs pratiques {#convenience-accessors}

```verum
implement WeftRequest {
    public fn new(
        method: Method,
        path: Text,
        raw_query: Maybe<Text>,
        headers: Headers,
        body: List<Byte>,
    ) -> WeftRequest
    public fn with_peer(self, addr: SocketAddr) -> WeftRequest
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // décodé en pourcentage
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 avec remplacement
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> core.net.http.Request // pour le mandatement proxy
}
```

Choisissez l’accesseur selon l’entrée dont votre gestionnaire a besoin :

- `header` renvoie la première correspondance insensible à la casse. Utilisez
  `headers.get_all` lorsque la validation nécessite toutes les occurrences d’un
  en-tête.
- `query_param` renvoie la première valeur correspondante, décodée en
  pourcentage avec `+` converti en espace. `raw_query` préserve la requête
  encodée ainsi que la distinction entre une requête absente et une requête
  vide.
- `body_text` remplace les séquences UTF-8 invalides. Le champ `body` et
  `body_bytes` conservent les octets bruts, y compris les données binaires.

`to_http_request(url)` utilise l’URL de destination fournie et copie la méthode,
tous les en-têtes dans l’ordre d’insertion, ainsi que tout corps binaire non
vide. Un corps Weft vide produit une requête HTTP sans corps.

## `Handler` et middleware {#handler-and-middleware}

Un gestionnaire reçoit la requête par valeur. Son type d’erreur associé doit
implémenter `IntoResponse` et vaut `WeftError` par défaut.

```verum
public type Handler is protocol {
    type Error: IntoResponse = WeftError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, Self.Error>;
};

public type Middleware is protocol {
    async fn call(&self, req: WeftRequest, next: Next) -> Response;
};
```

Importez `Next`, `Middleware` et `catch_panic` depuis `core.net.weft.handler`.
`Next` est déclaré `public type affine Next`, de sorte qu’un middleware peut
renvoyer immédiatement une réponse ou transmettre la requête à
`next.call(req).await`. Appeler `next.call(req).await` consomme la
continuation ; un deuxième appel sur la même valeur constitue une erreur de
type.

- `Next.new` accepte une fonction asynchrone de `WeftRequest` vers `Response`.
  Les valeurs capturées voyagent avec la continuation.
- `Next.from_handler(handler)` préserve une réponse réussie et convertit une
  erreur de gestionnaire à l’aide de `into_response()`.
- `catch_panic` attend une fonction asynchrone sans argument qui renvoie une
  `Response`. Son résultat est `Result<Response, Text>`. Une panique interceptée
  transporte le message de panique. L’appelant choisit le statut HTTP et le
  corps de la réponse.

## `FromRequest` — protocole d’extracteur typé {#fromrequest-typed-extractor-protocol}

```verum
public type FromRequest is protocol {
    type Rejection;
    async fn from_request(req: &mut WeftRequest) -> Result<Self, Self.Rejection>;
};
```

Les extracteurs de corps (`BodyBytes`, `BodyText`, `Json<T>`) implémentent
`FromRequest`. Le protocole est asynchrone afin que les extracteurs puissent
attendre un traitement asynchrone du corps ou des interrogations de services.

Les types de rejet intégrés se traduisent directement en réponses HTTP :
`ExtractRejection` implémente `IntoResponse`, et `JsonExtractError` fournit
`into_response(self) -> Response`. Les gestionnaires appellent `from_request`
(ou une fonction utilitaire nommée) sur la requête et convertissent
`Result.Err(rej)` à l’aide de `rej.into_response()`.

## Extracteurs intégrés {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn new(v: T) -> PathParam<T> { PathParam { value: v } }
    public fn into_inner(self) -> T { self.value }
}
```

Extrayez des captures de chemin nommées à l’aide des fonctions utilitaires
typées `path_text` et `path_int`. Pour les captures de chemin vérifiées par
prédicat, voir [Routes à types de raffinement](./refined_routes).

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

Les paramètres de chaîne de requête utilisent `QueryParam<T>` (avec `new` et
`into_inner`) ainsi que les fonctions utilitaires correspondantes :

```verum
public fn query_text(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Text>, ExtractRejection>;

public fn query_text_optional(req: &mut WeftRequest, name: &Text)
    -> Maybe<QueryParam<Text>>;

public fn query_int(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Int>, ExtractRejection>;
```

### `BodyBytes` — corps brut {#bodybytes-raw-body}

```verum
public type BodyBytes is { inner: List<Byte> };

implement BodyBytes {
    public fn into_inner(self) -> List<Byte> { self.inner }
    public fn as_slice(&self) -> &[Byte] { self.inner.as_slice() }
    public fn len(&self) -> Int { self.inner.len() }
}

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Result.Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

Clone le corps brut de la requête sans validation UTF-8. Utilisez `into_inner`,
`as_slice` ou `len` pour inspecter les octets extraits.

### `BodyText` — corps UTF-8 {#bodytext-utf-8-body}

```verum
public type BodyText is { inner: Text };

implement BodyText {
    public fn into_inner(self) -> Text { self.inner }
    public fn as_str(&self) -> &Text { &self.inner }
}

implement FromRequest for BodyText {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyText, ExtractRejection> {
        match Text.from_utf8(req.body_bytes()) {
            Result.Ok(t)  => Result.Ok(BodyText { inner: t }),
            Result.Err(_) => Result.Err(ExtractRejection.InvalidBody("non-UTF8 body")),
        }
    }
}
```

Valide l’encodage UTF-8 à la frontière d’extraction. Les gestionnaires reçoivent
un `Text` valide, accessible via `into_inner()` ou `as_str()`.

### `Json<T>` — corps JSON typé {#json-typed-json-body}

Weft vérifie chaque requête dans cet ordre.

1. **Vérification du Content-Type** — la configuration par défaut accepte
   `application/json` et `application/*+json`, y compris un type de média avec
   un paramètre `charset`. Un en-tête manquant produit `MissingContentType`. Les
   autres types de média produisent `WrongContentType`.
2. **Plafond de taille du corps** — configuré par l’appelant (1 Mio par défaut).
   Un dépassement renvoie `Result.Err(PayloadTooLarge { len, cap })`.
3. **Validation UTF-8** — les séquences invalides renvoient
   `Result.Err(InvalidUtf8 { offset })`.
4. **Analyse syntaxique** — `core.encoding.json.parse`. Les erreurs produisent
   `Result.Err(ParseError { json_err })`.
5. **Matérialisation dirigée par les types** — `T.from_json(value, path)` via le
   protocole `JsonDeserialize<T>`. Les violations de types de raffinement
   remontent sous forme de `Result.Err(RefinementViolation { reason, path })`.

Pour une requête comportant un en-tête `application/json` et le corps `73`,
attendre `Json<Int>.from_request` produit une valeur dont `into_inner()` renvoie
`73`. Avec un en-tête `text/plain`, le même corps produit `WrongContentType`.

```verum
public type Json<T> is { inner: T };

implement<T> Json<T> {
    public fn into_inner(self) -> T { self.inner }
    public fn as_ref(&self) -> &T { &self.inner }
}

implement<T> FromRequest for Json<T>
    where T: JsonDeserialize<T>
{
    type Rejection = JsonExtractError;
    async fn from_request(req: &mut WeftRequest) -> Result<Json<T>, JsonExtractError> {
        let value = extract_json<T>(req, JsonExtractorConfig.default())?;
        Result.Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig` {#jsonextractorconfig}

La configuration par défaut accepte `application/json` et `application/*+json`,
exige un en-tête Content-Type et limite le corps à 1 Mio. Utilisez
`with_max_body_bytes` pour définir une limite différente. Utilisez
`relaxed_content_type()` lorsqu’un en-tête manquant doit être accepté. Passez la
configuration par valeur à
`extract_json<T>(req: &WeftRequest, cfg: JsonExtractorConfig)`. Parce que
`JsonExtractorConfig` dérive `Clone` et `Copy`, ses paramètres peuvent être
réutilisés d’une requête à l’autre.

```verum
mount core.net.weft.json_extractor.JsonExtractorConfig;

fn json_config() -> JsonExtractorConfig {
    JsonExtractorConfig.default().with_max_body_bytes(65536)
}
```

#### Implémentation de `JsonDeserialize<T>` {#implementing-jsondeserialize}

Weft fournit des implémentations pour `Int`, `Float`, `Bool`, `Text`, `List<T>`
et `Maybe<T>`. Implémentez le protocole pour un type applicatif afin de décrire
sa représentation JSON. L’implémentation possède l’arbre d’entrée et le chemin
utilisé pour signaler les erreurs. Les éléments de tableau reçoivent des chemins
tels que `$[2]`.

Ce type utilise le décodeur de texte intégré. Une chaîne JSON transfère son
texte dans l’étiquette. Une forme JSON différente renvoie une erreur au chemin
de l’appelant.

```verum
mount core.encoding.json.JsonValue;
mount core.net.weft.json_extractor.{JsonDeserialize, JsonExtractError};

type Label is (Text);

implement JsonDeserialize<Label> for Label {
    fn from_json(value: JsonValue, path: Text) -> Result<Label, JsonExtractError> {
        let text = Text.from_json(value, path)?;
        Result.Ok(Label(text))
    }
}
```

#### `JsonExtractError` — rejet typé {#jsonextracterror-typed-rejection}

Tous les champs de charge utile des variantes de `JsonExtractError` sont
`public`, de sorte que les appelants externes peuvent effectuer du filtrage
par motif et inspecter directement les diagnostics. `JsonExtractError`
implémente `Display`, `Debug`, `PartialEq` et `Eq` :

```verum
public type JsonExtractError is
    | MissingContentType
    | WrongContentType { public actual: Text }
    | PayloadTooLarge { public len: Int, public cap: Int }
    | InvalidUtf8 { public offset: Int }
    | ParseError { public json_err: JsonError }
    | ShapeMismatch { public reason: Text, public path: Text }
    | RefinementViolation { public reason: Text, public path: Text };
```

```verum
mount core.net.weft.handler.WeftRequest;
mount core.net.weft.json_extractor.{extract_json, JsonExtractError, JsonExtractorConfig};

fn describe_rejection(req: &WeftRequest) -> Text {
    match extract_json<Int>(req, JsonExtractorConfig.default()) {
        Result.Ok(v) => f"ok:{v}",
        Result.Err(JsonExtractError.WrongContentType { actual }) => f"wrong-type:{actual}",
        Result.Err(JsonExtractError.InvalidUtf8 { offset }) => f"bad-utf8:{offset}",
        Result.Err(JsonExtractError.ParseError { json_err }) => f"json:{json_err.line}:{json_err.column}",
        Result.Err(other) => f"{other}",
    }
}
```

`JsonExtractError.into_response(self) -> Response` produit pour chaque variante
une réponse `text/plain; charset=utf-8` avec son statut HTTP par défaut :

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity** (la requête a été
  analysée structurellement mais n’a pas satisfait un prédicat de raffinement)

La distinction entre 400 et 422 est importante : les clients peuvent réessayer
une erreur 400 avec une structure corrigée, mais **pas** une erreur 422 avec les
mêmes données.

## Écriture d’un gestionnaire — forme typique {#handler-authoring-typical-shape}

Implémentez `Handler` sur un type de gestionnaire, exécutez les extracteurs dans
`handle` et convertissez tout rejet en une `Response` HTTP :

```verum
mount core.net.http.Response;
mount core.net.weft.error.{IntoResponse, WeftError};
mount core.net.weft.handler.{Handler, WeftRequest, path_int};
mount core.net.weft.json_extractor.{JsonExtractorConfig, extract_json};
mount core.net.weft.response_ext.resp_text;

type UpdateScoreHandler is ();

implement Handler for UpdateScoreHandler {
    type Error = WeftError;

    async fn handle(&self, mut req: WeftRequest) -> Result<Response, WeftError> {
        let user_id = match path_int(&mut req, &"id") {
            Result.Ok(p) => p.into_inner(),
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let score = match extract_json<Int>(&req, JsonExtractorConfig.default()) {
            Result.Ok(v) => v,
            Result.Err(err) => return Result.Ok(err.into_response()),
        };
        Result.Ok(resp_text(f"updated user {user_id} to {score}"))
    }
}
```

Parce que `Handler.Error` impose la borne `IntoResponse`, un gestionnaire peut
soit utiliser le type `WeftError` par défaut, soit définir un type d’erreur
métier qui implémente `IntoResponse`. Les routeurs et `Next.from_handler`
convertissent les erreurs renvoyées à la frontière HTTP via `into_response()`.

## `ClosureHandler<F>` — fermetures ponctuelles en tant que gestionnaires {#closurehandler-ad-hoc-closures-as-handlers}

```verum
public type ClosureHandler<F> is { f: F };

implement<F> ClosureHandler<F> {
    public fn new(f: F) -> ClosureHandler<F> {
        ClosureHandler { f: f }
    }
}

implement<F> Handler for ClosureHandler<F>
    where F: fn(WeftRequest) -> Result<Response, WeftError>
{
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        (self.f)(req)
    }
}
```

Utile pour les tests et les prototypes rapides lorsque le corps du gestionnaire
est synchrone. Les gestionnaires de production doivent implémenter `Handler`
directement sur des types nommés pour bénéficier de corps asynchrones, de types
d’erreur personnalisés et de traçabilité.

## Comparaison avec les frameworks courants {#comparison-with-mainstream-frameworks}

| Aspect | Style axum courant | Weft |
|---|---|---|
| Mécanisme d’extracteur | Trait `FromRequest` avec implémentations de gestionnaires à tuples | Protocole `FromRequest` (`BodyBytes`, `BodyText`, `Json<T>`) plus fonctions utilitaires nommées (`path_text`, `path_int`, `query_*`, `extract_json`) |
| Paramètres à types de raffinement | Enveloppes newtype personnalisées | `PathRefinement<T>` (`refined_path_int`, `refined_path_text`) et `JsonExtractError.RefinementViolation` |
| Erreurs typées de `Json<T>` | Une seule énumération de rejet | Sept variantes avec correspondances de statuts 400 / 413 / 415 / 422 distinctes |
| 422 pour violation de raffinement | Correspondance manuelle des statuts | Intégré dans `JsonExtractError.into_response()` |
| Continuation de middleware | Enveloppe de fonction / structure `Next` | Type affine `Next` imposant une consommation unique |
| Injection de dépendances | Enveloppes d’extracteurs (`State<T>`, `Extension<T>`) | Clauses de contexte explicites `using [...]` sur les fonctions Verum |

## Documentation connexe {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Routeur](./router)
- [Routes à types de raffinement](./refined_routes)
- [Modèle d’erreurs](./error)
