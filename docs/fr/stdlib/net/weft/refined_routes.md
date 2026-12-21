---
sidebar_position: 7
title: Validation des paramètres de chemin
description: Vérifiez les paramètres de chemin entiers et textuels dans les requêtes Weft et renvoyez une réponse HTTP 400 lorsqu’une valeur échoue à la validation.
locale: "fr"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "c2b2a858cfc1b3e9"
slug: "/fr/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

Un gestionnaire peut valider un segment d’URL capturé avec `refined_path_int` ou `refined_path_text`. Les deux fonctions lisent un paramètre nommé depuis `WeftRequest` et renvoient un `Result<T, ExtractRejection>`. Le routeur renseigne ces paramètres lorsqu’il fait correspondre le chemin de la requête.

Tous les éléments publics de `core.net.weft.refined_routes` sont également réexportés depuis le module chapeau `core.net.weft`.

## Règles sur les entiers et le texte {#integer-and-text-rules}

| Fabrique | Signature | Valeurs acceptées |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Entiers décimaux signés compris entre `min` et `max`, bornes incluses. |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Correspondances exactes dans la `List<Text>` fournie, y compris le texte Unicode. |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | De 1 à 64 lettres ASCII, chiffres ou tirets (`[0-9a-zA-Z-]`). |

Utilisez `refined_path_int(&req, &rule)` pour obtenir un `Int`. Utilisez `refined_path_text(&req, &rule)` pour obtenir un `Text` possédé. Chaque extracteur lit la requête via une référence partagée.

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

Pour une capture nommée `id`, `02` renvoie `Result.Ok(2)`. Une capture absente renvoie `ExtractRejection.MissingParam(name)`. Une syntaxe entière invalide ou une valeur qui échoue au prédicat renvoie `ExtractRejection.InvalidParam { name, value, expected }`. Les deux rejets implémentent `IntoResponse` et produisent un statut HTTP 400. L’erreur conserve l’orthographe d’origine du segment, de sorte que `0005` apparaît tel quel (`0005`) dans le message retourné par `public_message()`.

## Prédicats personnalisés {#custom-predicates}

`PathRefinement.new(name: Text, expected: Text, check: fn(T) -> Bool)` stocke un prédicat de type `fn(T) -> Bool`. L’extracteur transmet au prédicat une valeur possédée. Un prédicat textuel peut conserver ce texte, et une extraction réussie renvoie l’orthographe d’origine. Fournissez une courte description `expected` pour le message d’erreur public.

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

Consultez le [routeur](./router) pour la correspondance des chemins et la [référence des gestionnaires](./handler) pour les extracteurs ordinaires de chemin et de requête.
