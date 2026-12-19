---
sidebar_position: 24
title: search
description: "Construire des requêtes de recherche typées, consommer les résultats et connecter un index à l’adaptateur HTTP Meilisearch."
status: regression-only
locale: "fr"
canonicalId: "stdlib/search"
canonicalSha256: "d2ba94d9f2ca569e"
slug: "/fr/docs/stdlib/search"
---

# `core.search` {#core-search}

Un `SearchIndex` représente un index. Le code applicatif fournit une `SearchQuery` et reçoit `SearchResults`. Un adaptateur implémente le même protocole au-dessus d’un service de recherche. La bibliothèque standard fournit un adaptateur Meilisearch adossé à un `HttpClient` fourni par l’appelant.

## Modèle de document {#document-model}

Un `Document` possède deux champs publics. Son champ `id: Text` identifie le document lors de l’insertion/mise à jour (`upsert`) et de la suppression. Son champ `fields: JsonValue` contient la charge utile. Utilisez un objet JSON pour un document Meilisearch.

## Modèle de requête {#query-model}

Les fonctions suivantes construisent une requête et lisent le premier résultat. Les applications et les adaptateurs peuvent construire la requête, faire correspondre les charges utiles de filtres et lire les résultats d’un module à l’autre.

```verum
mount core.encoding.json.JsonValue;
mount core.search.types.{SearchFilter, SearchQuery, SearchResults, SortDirection, SortSpec};

fn release_query() -> SearchQuery {
    SearchQuery {
        q: "compiler",
        filter: Maybe.Some(SearchFilter.Eq { field: "stable", value: JsonValue.JsonBool(true) }),
        sort: [SortSpec { field: "downloads", direction: SortDirection.Desc }],
        facets: ["language"],
        limit: 25,
        offset: 0,
        fields: ["id", "name"],
        highlight: ["name"],
    }
}

fn first_hit_id(results: &SearchResults) -> Maybe<Text> {
    if results.hits.is_empty() { return Maybe.None; }
    Maybe.Some(results.hits[0].id.clone())
}
```

Une chaîne de requête vide correspond à tous les documents. `search_query_match_all(limit, offset)` construit cette requête avec des paramètres de filtre, de tri et de projection vides. La taille de page est comprise entre 1 et 1000 inclus. Le décalage (`offset`) est un entier positif ou nul. L’adaptateur encode les deux sous forme d’entiers JSON.

| Champ de requête | Usage |
| --- | --- |
| `filter` | Compare les champs avec `Eq`, `Gt`, `Gte`, `Lt` ou `Lte`. Utilisez `In` pour l’appartenance, `And` et `Or` pour les groupes, et `Not(Heap.new(filter))` pour la négation. `RawFilter` transmet littéralement une expression du backend. |
| `sort` | Liste ordonnée de noms de champs et de directions. La première entrée constitue le tri principal. |
| `facets` | Attributs pour lesquels demander les décomptes de valeurs correspondantes. |
| `fields` | Attributs à récupérer. Incluez `id` dans une projection explicite lorsque vous consommez des résultats identifiés depuis Meilisearch. |
| `highlight` | Attributs à mettre en surbrillance. Le résultat formaté accompagne chaque occurrence lorsque le backend le fournit. |

## Résultats et occurrences {#hit-results}

`SearchHit.id` identifie le document. `document` conserve le JSON renvoyé, `score` est un score de classement en virgule flottante optionnel et `formatted` est un JSON optionnel. Meilisearch accepte aussi bien les identifiants de document entiers que textuels. Son adaptateur expose les deux sous forme de texte dans l’occurrence typée et préserve le JSON d’origine dans `document`. [API de recherche Meilisearch](https://www.meilisearch.com/docs/reference/api/search/search-with-post)

`SearchResults` transporte les occurrences, le total estimé, le décalage de page, le temps de traitement en millisecondes et les distributions de facettes. Chaque `FacetDistribution` nomme un attribut et contient une liste de paires valeur/décompte. Les décomptes de réponse invalides et les occurrences sans identifiant exploitable produisent `SearchError.Backend`.

## IndexConfig {#indexconfig}

`index_config_default(primary_key)` crée une configuration d’index avec les règles de classement par défaut. Ses champs publics spécifient la clé primaire, les attributs interrogeables, filtrables et triables, les mots vides (`stop words`), les synonymes, l’attribut distinct optionnel et les règles de classement. Les synonymes sont des paires composées d’un terme et d’une liste d’alternatives.

## Protocole SearchIndex {#searchindex-protocol}

| Opération | Résultat en cas de succès |
| --- | --- |
| `search` | La page de recherche typée. |
| `upsert_documents` | Soumission d’un lot de documents. |
| `delete_document` | Soumission d’une suppression par identifiant de document. |
| `delete_by_filter` | Un entier. L’adaptateur Meilisearch renvoie actuellement zéro lors de la soumission de la tâche. Le nombre de suppressions devient disponible séparément dans les détails de la tâche. |
| `configure` | Soumission des paramètres pour l’index. |
| `health` | Achèvement de la requête de santé du backend. |

Meilisearch traite les modifications d’index de manière asynchrone. Une soumission réussie peut précéder la visibilité dans la recherche. Lorsque vous disposez d’un UID de tâche, `wait_for_task` interroge périodiquement jusqu’à l’achèvement, l’échec, l’annulation ou l’expiration du délai.

## Surface d’erreur {#error-surface}

Chaque opération du protocole renvoie un `Result` avec `SearchError`. Les variantes distinguent les défaillances réseau et backend, les requêtes invalides, les index ou documents manquants, les conflits de schéma et les lots surdimensionnés. `TooManyDocuments` expose le nombre soumis et la limite.

## Contrat d’adaptateur pour de nouveaux backends {#adapter-contract-for-new-backends}

Implémentez `SearchIndex` pour un type lié à un index. Traduisez les filtres de requête, l’ordre, la projection et la pagination dans la requête du backend. Signalez les filtres non pris en charge par `SearchError.InvalidQuery` et préservez les erreurs du backend. Testez le décodage des résultats aussi bien avec des réponses valides qu’avec des données malformées.
