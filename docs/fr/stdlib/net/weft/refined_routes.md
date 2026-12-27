---
sidebar_position: 7
title: Validation des paramètres de chemin
description: "Extraction de paramètres de chemin entiers et textuels vérifiée par prédicat avec PathRefinement<T>, fabriques de règles intégrées et rejets HTTP 400 automatiques."
status: unverified
status_detail: "PathRefinement<T>, les fabriques de règles et refined_path_int/refined_path_text sont implémentés dans core.net.weft.refined_routes ; aucune ligne de conformité dédiée par sous-module n'existe dans INVENTORY.md."
locale: "fr"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "410390ccd4816bc9"
slug: "/fr/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

`core.net.weft.refined_routes` valide les segments de chemin d’URL capturés
depuis `WeftRequest` par rapport à des prédicats typés avant l’exécution du
code métier. Tous les éléments publics sont réexportés depuis le module chapeau
`core.net.weft`.

## Démarrage rapide {#quick-start}

Construisez des règles de chemin réutilisables pour des entiers, des listes autorisées, des slugs et des prédicats personnalisés avec `PathRefinement<T>` :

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

## Fabriques de règles intégrées {#built-in-rule-factories}

| Fabrique | Signature | Valeurs acceptées |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Entiers décimaux signés `min <= n <= max` (bornes incluses) |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Membre exact de `allowed` (y compris texte Unicode) |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | De 1 à 64 lettres ASCII, chiffres ou tirets (`[0-9a-zA-Z-]`) |

## Fonctions d’extraction {#extraction-functions}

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

Les deux extracteurs empruntent `&WeftRequest` et `&PathRefinement<T>` :

- Pour une capture entière telle que `02`, `refined_path_int` analyse le texte
  décimal et vérifie le prédicat, en retournant `Result.Ok(2)`.
- Une capture manquante retourne `ExtractRejection.MissingParam(name)`.
- Une syntaxe non entière ou un prédicat en échec retourne
  `ExtractRejection.InvalidParam { name, value, expected }`, en préservant
  l’orthographe d’origine du segment d’URL (par exemple `0005` dans
  `public_message()`).
- `ExtractRejection` implémente `IntoResponse` et rend les deux variantes
  d’échec en HTTP `400 Bad Request`.

## Prédicats personnalisés {#custom-predicates}

Définissez des règles de chemin spécifiques au domaine avec
`PathRefinement.new(name, expected, check)` :

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn is_even_positive(n: Int) -> Bool {
    n > 0 && (n % 2 == 0)
}

fn even_bucket_rule() -> PathRefinement<Int> {
    PathRefinement.new("bucket", "positive even integer", is_even_positive)
}
```

L’extracteur passe un `T` possédé à `check: fn(T) -> Bool` et retourne
l’orthographe d’origine pour les captures textuelles acceptées. Gardez
`expected` concis et sûr pour le client car il apparaît dans
`ExtractRejection.public_message()`.

## Exemple complet de serveur {#worked-server-example}

Cet exemple complet enregistre une route paramétrée sur `Router`, valide à la
fois `:version` et `:slug` à l’intérieur d’un `Handler`, convertit tout
`ExtractRejection` en une réponse HTTP 400 et lie le serveur avec `WeftApp` :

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

## Voir aussi {#see-also}

- [Router](./router) — syntaxe de motifs de chemin (`:param`, `*wildcard`) et précédence de correspondance.
- [Extracteurs Handler et FromRequest](./handler) — `path_text`, `path_int`, `query_*` et `Json<T>`.
- [Modèle d'erreurs](./error) — `ExtractRejection` et `IntoResponse`.
