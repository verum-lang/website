---
sidebar_position: 7
title: Validation des paramètres de chemin
description: Validez les paramètres de chemin entiers et textuels dans les requêtes Weft et renvoyez une réponse HTTP 400 lorsqu’une valeur échoue à la validation.
locale: "fr"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "ba5939185d1fb818"
slug: "/fr/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

Un gestionnaire peut valider un segment d’URL capturé avec `refined_path_int` ou `refined_path_text`. Les deux fonctions lisent un paramètre nommé depuis `WeftRequest` et renvoient un `Result`. Le routeur renseigne ces paramètres lorsqu’il met en correspondance le chemin de la requête.

## Règles pour les entiers et le texte {#integer-and-text-rules}

| Fabrique | Valeurs acceptées |
| --- | --- |
| `int_between(name, min, max)` | Entiers décimaux signés compris entre `min` et `max`, bornes incluses. |
| `text_one_of(name, allowed)` | Correspondances exactes dans la `List<Text>` fournie, y compris du texte Unicode. |
| `slug(name)` | De 1 à 64 lettres ASCII, chiffres ou traits d’union. |

Utilisez `refined_path_int(&req, &rule)` pour obtenir un `Int`. Utilisez `refined_path_text(&req, &rule)` pour obtenir un `Text` détenu en propriété. Chaque extracteur lit la requête via une référence partagée.

```verum
mount core.net.weft.error.{ExtractRejection};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.refined_routes.{int_between, refined_path_int};

fn user_id(req: &WeftRequest) -> Result<Int, ExtractRejection> {
    let rule = int_between("id", 2, 4);
    refined_path_int(req, &rule)
}
```

Pour une capture nommée `id`, `02` renvoie `Result.Ok(2)`. Une capture manquante renvoie `ExtractRejection.MissingParam`. Une syntaxe invalide ou une valeur hors plage renvoient `ExtractRejection.InvalidParam`. Les deux rejets produisent le statut HTTP 400. L’erreur préserve le segment d’origine, de sorte que `0005` apparaît comme `0005` dans le message renvoyé par `public_message()`.

## Prédicats personnalisés {#custom-predicates}

`PathRefinement.new(name, expected, check)` stocke un prédicat de type `fn(T) -> Bool`. L’extracteur transmet au prédicat une valeur détenue en propriété. Un prédicat textuel peut conserver ce texte, et une extraction réussie renvoie l’orthographe d’origine. Fournissez une courte description `expected` pour le message d’erreur public.

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

Consultez le [routeur](./router) pour la mise en correspondance des chemins et la [référence des gestionnaires](./handler) pour les extracteurs ordinaires de chemin et de requête.
