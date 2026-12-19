---
sidebar_position: 3
title: Gestionnaire et extracteurs FromRequest
description: Convertissez des fonctions asynchrones Verum en Services via des extracteurs typés. PathParam<T>, QueryParam<T>, Json<T>, BodyText, BodyBytes — analyse à types de raffinement dans les signatures de gestionnaires.
locale: "fr"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "fe1f7a90440b6d27"
slug: "/fr/docs/stdlib/net/weft/handler"
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

La couche de gestionnaire adapte des fonctions asynchrones au traitement des requêtes via
des extracteurs typés.

Sources : `core/net/weft/handler.vr`,
`core/net/weft/json_extractor.vr`.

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

Les sept champs sont des données applicatives publiques destinées aux adaptateurs et aux middlewares.
Les appelants peuvent construire une requête et mettre à jour ses champs. La construction d’une requête,
y compris avec un `peer_addr` fourni, n’établit aucune garantie d’authentification.
Le routeur remplit `path_params` après une correspondance réussie ; l’écouteur
remplit `peer_addr` avant d’invoquer le gestionnaire.

### Accesseurs pratiques {#convenience-accessors}

```verum
implement WeftRequest {
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // décodé en pourcentage
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 avec remplacement
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> HttpRequest    // pour le mandatement proxy
}
```

Choisissez l’accesseur selon l’entrée dont votre gestionnaire a besoin :

- `header` renvoie la première correspondance insensible à la casse. Utilisez
  `headers.get_all` lorsque la validation nécessite toutes les occurrences d’un en-tête.
- `query_param` renvoie la première valeur correspondante, décodée en pourcentage avec `+`
  converti en espace. `raw_query` préserve la requête encodée ainsi que la
  distinction entre une requête absente et une requête vide.
- `body_text` remplace les séquences UTF-8 invalides. Le champ `body` et `body_bytes`
  conservent les octets bruts, y compris les données binaires.

`to_http_request(url)` utilise l’URL de destination fournie et copie la
méthode, tous les en-têtes dans l’ordre d’insertion, ainsi que tout corps binaire non vide.
Un corps Weft vide produit une requête HTTP sans corps.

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
Un middleware peut renvoyer immédiatement une réponse ou transmettre la requête à
`next.call(req).await`. Cette seconde option consomme la continuation. Un deuxième appel
sur la même valeur constitue une erreur de type.

- `Next.new` accepte une fonction asynchrone de `WeftRequest` vers `Response`.
  Les valeurs capturées voyagent avec la continuation.
- `Next.from_handler(handler)` préserve une réponse réussie et convertit
  une erreur de gestionnaire à l’aide de `into_response()`.
- `catch_panic` attend une fonction asynchrone sans argument qui renvoie une
  `Response`. Son résultat est `Result<Response, Text>`. Une panique interceptée transporte
  le message de panique. L’appelant choisit le statut HTTP et le corps de la réponse.

## `FromRequest` — protocole d’extracteur typé {#fromrequest-typed-extractor-protocol}

```verum
public type FromRequest is protocol {
    type Rejection;
    async fn from_request(req: &mut WeftRequest) -> Result<Self, Self.Rejection>;
};
```

Chaque type d’extracteur implémente `FromRequest`. Le protocole est
asynchrone — un extracteur lisant le corps peut utiliser `await` en attendant que le tampon du corps
se remplisse, et un extracteur de contexte qui interroge un service peut
effectuer des appels d’E/S.

Le type associé `Rejection` doit implémenter `IntoResponse`. C’est
ainsi que les requêtes mal formées sont converties en réponses HTTP sans
nécessiter de code répétitif de la part de l’auteur du gestionnaire — le framework court-circuite automatiquement
sur `Err(rejection)`.

## Extracteurs intégrés {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn into_inner(self) -> T { self.value }
}
```

Utilisé comme type d’argument de gestionnaire. Actuellement, la monomorphisation par type `T`
(`path_text` / `path_int`) est la forme canonique ; les arguments de type explicites
au site d’appel (`PathParam.parse<T>(...)`) attendent une
amélioration du compilateur.

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

Même forme, version chaîne de requête :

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

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

Renommé depuis un ancien nom plus court afin d’éviter toute collision avec
l’alias de la bibliothèque standard pour `List<Byte>`. La table des variantes de génération de code est indexée
par nom de type simple, si bien que deux types de la bibliothèque standard portant un nom identique se
masqueraient mutuellement.

### `BodyText` — corps UTF-8 {#bodytext-utf-8-body}

```verum
public type BodyText is { inner: Text };

implement FromRequest for BodyText {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyText, ExtractRejection> {
        match Text.from_utf8(&req.body) {
            Ok(t)  => Ok(BodyText { inner: t }),
            Err(_) => Err(ExtractRejection.InvalidBody("non-UTF8 body")),
        }
    }
}
```

Valide l’encodage UTF-8 à la frontière du framework. Les gestionnaires reçoivent un `Text`
garanti décodé.

### `Json<T>` — corps JSON typé {#json-typed-json-body}

Weft vérifie chaque requête dans cet ordre.

1. **Vérification du Content-Type** — la configuration par défaut accepte `application/json` et
   `application/*+json`, y compris un type de média avec un paramètre `charset`.
   Un en-tête manquant produit `MissingContentType`. Les autres types de média produisent
   `WrongContentType`.
2. **Plafond de taille du corps** — configuré par l’appelant (1 Mio par défaut). Un dépassement
   renvoie `Err(PayloadTooLarge { len, cap })`.
3. **Validation UTF-8** — les séquences invalides renvoient
   `Err(InvalidUtf8 { offset })`.
4. **Analyse syntaxique** — `core.encoding.json.parse`. Les erreurs produisent
   `Err(ParseError { json_err })`.
5. **Matérialisation dirigée par les types** — `T.from_json(value, path)`
   via le protocole `JsonDeserialize<T>`. Les violations de types de raffinement
   remontent sous forme de `Err(RefinementViolation { reason, path })`.

Pour une requête comportant un en-tête `application/json` et le corps `73`, attendre
`Json<Int>.from_request` produit une valeur dont `into_inner()` renvoie `73`.
Avec un en-tête `text/plain`, le même corps produit `WrongContentType`.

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
        Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig` {#jsonextractorconfig}

La configuration par défaut accepte `application/json` et `application/*+json`, exige un
en-tête Content-Type et limite le corps à 1 Mio. Utilisez `with_max_body_bytes`
pour définir une limite différente. Utilisez `relaxed_content_type()` lorsqu’un en-tête manquant
doit être accepté. Passez la configuration par valeur à `extract_json`. Ses
trois paramètres peuvent être copiés et réutilisés d’une requête à l’autre.

```verum
mount core.net.weft.json_extractor.JsonExtractorConfig;

fn json_config() -> JsonExtractorConfig {
    JsonExtractorConfig.default().with_max_body_bytes(65536)
}
```

#### Implémentation de `JsonDeserialize<T>` {#implementing-jsondeserialize}

Weft fournit des implémentations pour `Int`, `Float`, `Bool`, `Text`,
`List<T>` et `Maybe<T>`. Implémentez le protocole pour un type applicatif
afin de décrire sa représentation JSON. L’implémentation possède l’arbre d’entrée
et le chemin utilisé pour signaler les erreurs. Les éléments de tableau reçoivent des chemins
tels que `$[2]`.

Ce type utilise le décodeur de texte intégré. Une chaîne JSON transfère son texte
dans l’étiquette. Une forme JSON différente renvoie une erreur au chemin de l’appelant.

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

```verum
public type JsonExtractError is
    | MissingContentType
    | WrongContentType { actual: Text }
    | PayloadTooLarge { len: Int, cap: Int }
    | InvalidUtf8 { offset: Int }
    | ParseError { json_err: JsonError }
    | ShapeMismatch { reason: Text, path: Text }
    | RefinementViolation { reason: Text, path: Text };
```

Chaque variante possède un statut HTTP par défaut :

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity** (la requête
  a été analysée structurellement mais n’a pas satisfait un prédicat de raffinement)

La distinction entre 400 et 422 est importante : les clients peuvent réessayer une erreur 400 avec une
structure corrigée, mais **pas** une erreur 422 avec les mêmes données.

## Écriture d’un gestionnaire — forme typique {#handler-authoring-typical-shape}

```verum
async fn create_user(
    Json(input): Json<CreateUserInput>,    // extracteur de corps
    Ctx(db): Ctx<Database>,                // extracteur DI (lorsqu'il est câblé)
) -> Result<Json<User>, ApiError>
    using [Database]                       // exigence de contexte
{
    input.validate().map_err(ApiError.Validation)?;
    let id = db.save(input.into_user()).await
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    Ok(Json { inner: User { id, ..input.into_user() } })
}
```

Le compilateur se charge du gros du travail :

- `Json<CreateUserInput>` — `from_request` exécute les cinq vérifications.
- `Ctx<Database>` — recherche de contexte dans la chaîne `provide` active.
- `using [Database]` — la capacité `Database` circule à travers l’appel.
- `Result<Json<User>, ApiError>` — le succès est sérialisé en JSON, l’erreur
  passe par `IntoResponse for ApiError`.

Si vous oubliez `using [Database]` et tentez d’appeler `db.save(...)`,
le compilateur le rejette. Si `ApiError` n’implémente pas
`IntoResponse`, le framework ne peut pas construire la réponse — ce qui provoque également
une erreur de compilation.

## `ClosureHandler<F>` — fermetures ponctuelles en tant que gestionnaires {#closurehandler-ad-hoc-closures-as-handlers}

```verum
public type ClosureHandler<F> is { f: F };

implement<F> Handler for ClosureHandler<F>
    where F: fn(WeftRequest) -> Result<Response, WeftError>
{
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        (self.f)(req)
    }
}
```

Utile pour les tests et les prototypes rapides. En production, les gestionnaires doivent
être des fonctions nommées afin de garantir la traçabilité.

## Comparaison avec les frameworks courants {#comparison-with-mainstream-frameworks}

| Aspect | Style axum courant | Weft |
|---|---|---|
| Mécanisme d’extracteur | Trait `FromRequest` avec magie de macros | Protocole `FromRequest` plus `meta fn` |
| Paramètres à types de raffinement | Newtype à l’exécution | Clause `where` vérifiée par SMT |
| Erreurs typées de `Json<T>` | Une seule variante `JsonRejection` | Sept variantes, 400 / 413 / 415 / 422 distincts |
| 422 pour violation de raffinement | Manuel | Automatique |
| Dérivation de Service depuis la signature | Macro procédurale | `meta fn Weft.handler(...)` |
| Gestionnaire à effets typés | Aucun | `using [Database]` plus propriétés |

## Documentation connexe {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Routeur](./router)
- [Routes à types de raffinement](./refined_routes)
- [Modèle d’erreurs](./error)
