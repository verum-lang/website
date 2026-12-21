---
sidebar_position: 4
title: Router — répartiteur par arbre radix
description: Correspondance de chemins en O(k) sur un arbre radix. Segments statiques / paramétrés / génériques. Imbrication de sous-routeurs avec suppression de préfixe. Répartition sensible à la méthode. Monotonie des paramètres à types de raffinement vérifiée par SMT.
locale: "fr"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "866282ccd5c454aa"
slug: "/fr/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

Le routeur fait correspondre chaque requête selon sa méthode HTTP et ses segments de chemin. Il implémente lui-même `Handler`, de sorte qu’un `Router` peut être composé à l’intérieur d’un autre `Router` via `.nest()`, être enveloppé par `.layer()` et servir de gestionnaire racine à `WeftApp`.

Source : `core/net/weft/router.vr`.

## Motifs de chemin {#path-patterns}

Trois types de segments :

| Forme | Correspondance | Stockage |
|---|---|---|
| `/literal` | `"literal"` exactement | `Segment.Static(Text)` |
| `/:name` | n’importe quel segment unique | `Segment.Param(Text)` |
| `/*name` | suffixe (un ou plusieurs segments) | `Segment.Wildcard(Text)` |

Le segment générique doit être le **dernier** segment du motif. Un segment générique placé au milieu provoque une panique de `Router.route` dès la compilation.

Les segments statiques ont la priorité sur `:param`, qui a lui-même la priorité sur `*wildcard`. Parmi les segments statiques, la correspondance exacte la plus longue l’emporte — c’est la désambiguïsation standard d’un arbre radix.

```verum
let app = Router.new()
    .route("/users",          Method.Get, list_users)        // exact
    .route("/users/:id",      Method.Get, get_user)          // param
    .route("/users/admin",    Method.Get, get_admin_user)    // exact l'emporte
    .route("/static/*path",   Method.Get, serve_static);     // générique
```

`/users/admin` correspond à `get_admin_user`, et non à `get_user(/users/:id)`.

## Répartition sensible à la méthode {#method-aware-dispatch}

```verum
implement Router {
    public fn route<H: Handler + 'static>(
        mut self, pattern: Text, method: Method, handler: H,
    ) -> Router

    public fn get<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn post<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn put<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn delete<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn patch<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
}
```

Les cinq raccourcis de méthode sont du sucre syntaxique pour `.route(pattern, Method.X, handler)`. Pour gérer un `PUT` conditionnel ou `OPTIONS`, utilisez directement `.route`.

L’enregistrement d’un gestionnaire pour une méthode et un chemin déjà présents remplace cette entrée. Une requête dont la méthode n’a pas d’entrée poursuit vers les routeurs imbriqués et vers le gestionnaire de repli configuré. Sans correspondance ni repli, la répartition renvoie `WeftError.RouteNotFound`.

Un gestionnaire peut renvoyer son propre type d’erreur implémentant `IntoResponse`. Par défaut, le routeur renvoie la réponse produite par cette implémentation, y compris son statut et son corps. Un gestionnaire qui renvoie `WeftError.Timeout` préserve l’erreur pour l’appelant de la répartition. Sous macOS, un programme natif qui enregistre et répartit plusieurs gestionnaires de ce type peut se terminer par une erreur de segmentation. L’interpréteur renvoie les réponses individuelles.

## Imbrication — `.nest()` {#nesting-nest}

```verum
let api_v1 = Router.new()
    .get("/users",      list_users_v1)
    .post("/users",     create_user_v1);

let api_v2 = Router.new()
    .get("/users",      list_users_v2)
    .post("/users",     create_user_v2);

let app = Router.new()
    .nest("/api/v1", api_v1)
    .nest("/api/v2", api_v2)
    .fallback(static_fallback);
```

Le préfixe de chemin est **retiré** avant que le routeur interne ne voie la requête — `list_users_v1` voit son chemin comme `/users`, ce qui correspond au motif interne.

L’ordre d’enregistrement des imbrications compte : le **premier** préfixe imbriqué qui correspond l’emporte. L’arbre principal est vérifié en premier ; les routeurs imbriqués ne s’exécutent qu’en cas d’échec sur l’arbre principal ; enfin `.fallback` s’exécute lorsqu’aucun arbre ne correspond.

Un préfixe imbriqué doit :

- commencer par `/`,
- ne pas se terminer par `/` (sauf pour la racine `/`, qui est un cas particulier).

`/api/v1/` est normalisé en `/api/v1` lors de l’enregistrement.

## Repli — `.fallback()` {#fallback-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router
```

Gestionnaire attrape-tout lorsqu’aucune route ne correspond. Utilisation typique :

```verum
let app = Router.new()
    .get("/", index)
    .nest("/api", api_router)
    .fallback(serve_static);  // dernier recours : tenter de servir un fichier statique
```

Sans `.fallback`, une requête sans correspondance reçoit `WeftError.RouteNotFound`, qui est rendu en `404 Not Found`.

## Attachement de couches {#layer-attachment}

Le routeur étant lui-même un `Handler`, on peut écrire :

```verum
// `layer` appartient à `ServiceBuilder`, pas à `Router` — le routeur est
// le service le plus interne et le constructeur l'enveloppe. Vérifié d'après
// `core/net/weft/service.vr` (`ServiceBuilder.new / layer / build`) et
// l'exemple complet dans `core/net/weft/timeout.vr`.
let router = Router.new()
    .get("/", index);

let app = ServiceBuilder.new(router)
    .layer(TracingLayer.new())     // couche la plus externe en premier ; enveloppe tout le routeur
    .layer(TimeoutLayer.ms(5000))
    .layer(RateLimitLayer.new(1000, 100))    // req/s, rafale
    .build();
```

Vous pouvez également appliquer des couches **sur des sous-routeurs individuels** :

```verum
let admin_router = Router.new()
    .get("/dashboard", admin_dashboard);

let admin = ServiceBuilder.new(admin_router)
    // `jwt` ou `mtls` ; il n'existe pas d'`admin_only` — la portée est définie
    // par le `nest` ci-dessous, pas par la couche.
    .layer(SpiffeAuthLayer.jwt(admin_secret()))
    .build();

let routes = Router.new()
    .nest("/admin", admin)        // l'authentification s'applique uniquement à /admin/*
    .nest("/api", public_api);

let app = ServiceBuilder.new(routes)
    .layer(TracingLayer.new())    // le traçage s'applique à tout
    .build();
```

## `match_request` — API de correspondance directe {#matchrequest-direct-matching-api}

```verum
public fn match_request(&self, req: &mut WeftRequest)
    -> Maybe<&RouteHandler>
```

Une correspondance réussie renseigne `req.path_params` et emprunte le `RouteHandler` enregistré auprès du routeur. Sa méthode `Handler.handle` renvoie `Result<Response, WeftError>`.

## Routes à types de raffinement {#refinement-typed-routes}

La fonctionnalité phare. Une route peut déclarer des contraintes au niveau des types sur ses paramètres, et le compilateur prouve lors de la vérification de types que la signature du gestionnaire est compatible avec le motif d’URL.

```verum
type ValidApiVersion is Text where |s| {
    s == "v1" || s == "v2" || s == "v3"
};

type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // Le solveur SMT a déjà prouvé que version vaut v1, v2 ou v3,
    // et que id appartient à [1, 10^9]. Les vérifications défensives sont prouvées inutiles.
}

let app = Router.new()
    .route("/api/:version/users/:id", Method.Get, get_user);
```

Si vous oubliez de mettre à jour `ValidApiVersion` pour ajouter `"v4"`, la route `/api/v4/users/42` renvoie 400 (violation de raffinement). Si vous enregistrez pour `/api/:version/users/:id` un gestionnaire qui attend `PathParam<DifferentRefinement>`, le compilateur rejette l’enregistrement avec un contre-exemple produit par le solveur SMT.

C’est la règle de **composition monotone des raffinements** :

1. **Rétrécissement** : un paramètre de gestionnaire `P` n’accepte une valeur d’extracteur `Q` que si `Q ⊆ P` (le solveur SMT prouve l’implication).
2. **Élargissement** : interdit sans un `refinement_cast` explicite (rare, réservé à l’interopérabilité avec du code existant).
3. **Chaîne** : extracteur → rétrécissement par intergiciel → paramètre de gestionnaire — le solveur SMT parcourt toute la chaîne.
4. **Budget SMT** : chaque obligation dispose d’un délai d’expiration `@verify` (par défaut 200 ms en mode `static`, 20 ms en mode `fast`, 5 s en mode `thorough`).
5. **Mise en cache** : les résultats sont mémoïsés afin que les compilations répétées réutilisent les preuves.

Voir [refined_routes](./refined_routes) pour le pont entre le système de raffinement du langage et le routeur.

## Arbre de décision à la compilation {#compile-time-decision-tree}

Une amélioration future : l’ensemble des motifs du routeur est converti en un arbre de décision statique à la compilation via `meta fn`. Le résultat est une fonction `dispatch` constante qui se compile en table de sauts — aucune recherche dans une table de hachage à l’exécution, aucune allocation par requête.

```verum
@const
fn build_router(routes: List<RouteSpec>) -> CompiledRouter {
    // Vérifié par SMT pour l'absence d'ambiguïté. Produit un arbre de répartition statique.
}

meta fn expand_router_macro(input: tt) -> TokenStream
    using [AstAccess, TypeInfo, CompileDiag]
{
    let routes = parse_route_list(input)?;
    verify_no_ambiguities(&routes)?;       // SMT : des motifs se chevauchent-ils ?
    verify_handler_signatures(&routes)?;   // SMT : l'extracteur est-il un sur-ensemble du raffinement de la route ?
    let static_table = build_router(routes);
    quote {
        const COMPILED_ROUTER: CompiledRouter = ${lift(static_table)};
        fn dispatch(req: Request) -> Response { COMPILED_ROUTER.dispatch(req) }
    }
}
```

La compilation de routes à la compilation n’est pas implémentée actuellement ; le routage à l’exécution utilise l’arbre radix décrit ci-dessus.

## Statut {#status}

- **Implémentation** : complète (arbre radix, `nest`, `fallback`, `layer`).
- **Conformité** : tests `router_basic` et `router_nest` réussis.
- **Répartition à la compilation** : un arbre de répartition compilé n’est pas implémenté.
- **Performance** : la recherche suit l’arbre radix et dépend des segments de chemin correspondants. Aucune borne de latence portable n’est établie par cette référence d’API.

## Documentation associée {#related-documentation}

- [Gestionnaire et extracteurs](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Routes à types de raffinement](./refined_routes)
- [Écouteur](./listener)
