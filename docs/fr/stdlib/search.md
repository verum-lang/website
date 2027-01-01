---
sidebar_position: 24
title: search
description: "Protocole de recherche plein texte et à facettes indépendant du backend (SearchIndex), algèbre typée de requêtes et de filtres, adaptateur en mémoire thread-safe MemorySearchIndex et adaptateur REST Meilisearch v1."
status: partial
status_detail: "Le protocole SearchIndex, l’algèbre typée de requêtes/filtres, l’adaptateur thread-safe MemorySearchIndex et les allers-retours hors ligne de l’adaptateur REST Meilisearch v1 (HttpClient simulé, wait_for_task, correspondance des erreurs) disposent d’une couverture partielle sous l’interpréteur dans core-tests/search/{types, memory, meilisearch/client} ; l’intégration avec un serveur Meilisearch en direct et la parité AOT native sont suivies séparément."
locale: "fr"
canonicalId: "stdlib/search"
canonicalSha256: "5dcd016130fee92b"
slug: "/fr/docs/stdlib/search"
---

# `core.search` — Recherche plein texte et à facettes {#core-search-full-text-and-faceted-search}

`core.search` définit une abstraction de recherche indépendante du backend à l’**Anneau 5 (domaine)**. Le code applicatif s’écrit vis-à-vis du protocole `SearchIndex` à l’aide de valeurs typées `SearchQuery`, `SearchFilter` et `SearchResults`, et sélectionne un adaptateur concret lors de la construction — soit `MemorySearchIndex`, thread-safe et sans réseau (`core.search.memory`, réexporté à la racine), soit `MeiliClient<C>` dans `core.search.meilisearch` au-dessus de tout `core.net.http.HttpClient` fourni par l’appelant.

Importez les types, constructeurs du protocole et `MemorySearchIndex` depuis la racine (`mount core.search.{SearchIndex, MemorySearchIndex, SearchQuery, SearchFilter, SortSpec, SortDirection, Document, IndexConfig, SearchError, search_query_match_all, index_config_default};`) et l’adaptateur Meilisearch depuis `core.search.meilisearch`.

## Choisir une API de recherche {#choosing-a-search-api}

| Besoin | Utiliser | Module |
| --- | --- | --- |
| Requêtes indépendantes du backend, insertions/mises à jour de documents et paramètres d’index | Protocole `SearchIndex`, `SearchQuery`, `Document`, `IndexConfig` | `core.search.types` (réexporté dans `core.search`) |
| Recherche plein texte et à facettes en processus, sans réseau et thread-safe pour les tests unitaires ou les charges embarquées | `MemorySearchIndex` | `core.search.memory` (réexporté dans `core.search`) |
| Serveur Meilisearch v1 de production au-dessus de tout `core.net.http.HttpClient` | `MeiliClient<C>`, `meili_config`, `meili_client`, `wait_for_task` | `core.search.meilisearch` |
| Prédicats booléens et de comparaison composables avec porte de sortie native vers le backend | `SearchFilter` (`Eq`..`Lte`, `In`, `And`, `Or`, `Not`, `RawFilter`) | `core.search.types` |
| Index plein texte SQLite FTS5 embarqués aux côtés de tables relationnelles dans un seul fichier | [`core.database`](/fr/docs/stdlib/database) (`core.database.sqlite.native.fts5`) | `core.database.sqlite.native` |

## Prise en main rapide {#quick-start}

### Constructeur pur de requêtes et de paramètres d’index (exécutable sans serveur) {#pure-query-builder}

```verum
mount core.encoding.json.{JsonValue};
mount core.search.{
    SearchFilter, SearchQuery, SortDirection, SortSpec, index_config_default,
};

fn main() {
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];

    let query = SearchQuery {
        q: "http",
        filter: Maybe.Some(SearchFilter.Eq { field: "stable", value: JsonValue.JsonBool(true) }),
        sort: [SortSpec { field: "downloads", direction: SortDirection.Desc }],
        facets: ["language"],
        limit: 25,
        offset: 0,
        fields: ["id", "name"],
        highlight: ["name"],
    };
    assert_eq(query.limit, 25);
    assert_eq(settings.filterable_attributes.len(), 2);
    print(f"search query ok: q={query.q}, limit={query.limit}\n");
}
```

### Connecter `MeiliClient` sur un `HttpClient` {#connecting-meiliclient}

```verum
mount core.encoding.json.{JsonMap, JsonValue, json_object, json_string, json_bool};
mount core.search.{
    Document, SearchError, SearchFilter, SearchIndex, SearchQuery,
    SearchResults, SortDirection, SortSpec, index_config_default,
};
mount core.search.meilisearch.{MeiliClient, meili_client, meili_config};
mount core.net.http.HttpClient;

async fn setup_and_query<C: HttpClient>(http: C) -> Result<SearchResults, SearchError> {
    let cfg = meili_config("http://127.0.0.1:7700", "master-key", "packages");
    let index: MeiliClient<C> = meili_client(cfg, http);

    // Configurer les attributs filtrables et triables avant d'interroger.
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];
    index.configure(&settings).await?;

    // Insérer ou mettre à jour un document (fields doit être un objet JSON pour Meilisearch).
    let mut fields = JsonMap.new();
    fields.insert("name", json_string("verum-http"));
    fields.insert("language", json_string("verum"));
    fields.insert("stable", json_bool(true));
    let docs: List<Document> = [Document { id: "pkg-1", fields: json_object(fields) }];
    index.upsert_documents(&docs).await?;

    // Exécuter une requête filtrée, triée et à facettes.
    let query = SearchQuery {
        q: "http",
        filter: Maybe.Some(SearchFilter.Eq { field: "stable", value: JsonValue.JsonBool(true) }),
        sort: [SortSpec { field: "downloads", direction: SortDirection.Desc }],
        facets: ["language"],
        limit: 25,
        offset: 0,
        fields: ["id", "name"],
        highlight: ["name"],
    };
    index.search(&query).await
}
```

## Organisation des modules {#module-layout}

| Module | Exportations |
| --- | --- |
| `core.search` | Réexportations racine de tous les types et fonctions utilitaires depuis `core.search.types`, plus `MemorySearchIndex`. |
| `core.search.types` | Protocole `SearchIndex`, `Document`, `SearchFilter`, `SortDirection`, `SortSpec`, `SearchQuery`, `SearchHit`, `FacetDistribution`, `SearchResults`, `IndexConfig`, `SearchError`, `search_query_match_all`, `index_config_default`. |
| `core.search.memory` | `MemorySearchIndex` — adaptateur `SearchIndex` en processus, thread-safe (`Mutex`, `Send`, `Sync`), plein texte et à facettes. |
| `core.search.meilisearch` | Réexporte `MeiliConfig`, `MeiliClient`, `meili_config`, `meili_client`, `wait_for_task`. |
| `core.search.meilisearch.client` | Implémentation HTTP Meilisearch v1 de `SearchIndex`. |

## Modèle de document et de requête {#document-and-query-model}

### `Document` {#document}

`Document` dérive `PartialEq`, `Clone` et `Debug`, et expose deux champs publics :

| Champ | Type | Rôle |
| --- | --- | --- |
| `id` | `Text` | Identifiant stable du document utilisé pour la mise à jour et la suppression. |
| `fields` | `JsonValue` | Charge utile indexée du document (attributs plein texte, à facettes et de tri). Fournissez un `JsonValue.JsonObject` lorsque vous ciblez Meilisearch. |

### `SearchFilter` {#searchfilter}

`SearchFilter` dérive `Clone` et `Debug` et modélise une algèbre de filtres typée dotée d’une porte de sortie explicite vers le backend :

| Variante | Charge utile | Sémantique |
| --- | --- | --- |
| `Eq` | `{ public field: Text, public value: JsonValue }` | `field = value` |
| `Gt` | `{ public field: Text, public value: JsonValue }` | `field > value` |
| `Gte` | `{ public field: Text, public value: JsonValue }` | `field >= value` |
| `Lt` | `{ public field: Text, public value: JsonValue }` | `field < value` |
| `Lte` | `{ public field: Text, public value: JsonValue }` | `field <= value` |
| `In` | `{ public field: Text, public values: List<JsonValue> }` | `field IN [values...]` |
| `And` | `(List<SearchFilter>)` | Conjonction de tous les prédicats enfants |
| `Or` | `(List<SearchFilter>)` | Disjonction de tous les prédicats enfants |
| `Not` | `(Heap<SearchFilter>)` | Négation du prédicat encapsulé |
| `RawFilter` | `(Text)` | Expression de filtre native au backend transmise telle quelle (par exemple filtres géographiques ou vectoriels) |

### `SortDirection` et `SortSpec` {#sortdirection-and-sortspec}

- `SortDirection` (`Asc` ou `Desc`) dérive `Eq`, `Clone` et `Debug`, et fournit `reverse(&self) -> SortDirection` (`Asc.reverse() == Desc`, `Desc.reverse() == Asc`).
- `SortSpec` (`{ public field: Text, public direction: SortDirection }`) implémente `PartialEq`, `Eq`, `Clone` et `Debug`.

### `SearchQuery` {#searchquery}

`SearchQuery` dérive `Clone` et `Debug`. Des types raffinés appliquent les bornes de pagination statiquement et aux frontières d’exécution :

| Champ | Type | Signification |
| --- | --- | --- |
| `q` | `Text` | Chaîne de recherche plein texte ; une chaîne vide correspond à tous les documents. |
| `filter` | `Maybe<SearchFilter>` | Prédicat de filtre optionnel contraignant les documents retenus. |
| `sort` | `List<SortSpec>` | Clés de tri ordonnées ; la première entrée est le tri principal. |
| `facets` | `List<Text>` | Attributs pour lesquels calculer le décompte des valeurs de facettes. |
| `limit` | `Int { >= 1, <= 1000 }` | Nombre maximal de résultats renvoyés sur cette page (`1..=1000` inclus). |
| `offset` | `Int { >= 0 }` | Décalage de pagination positif ou nul. |
| `fields` | `List<Text>` | Projection d’attributs à renvoyer (vide = tous les champs). Incluez `"id"` lors de l’utilisation de projections explicites avec Meilisearch afin que le décodage des résultats puisse lire l’identifiant. |
| `highlight` | `List<Text>` | Attributs à surligner ; renvoyés par résultat dans `SearchHit.formatted`. |

Utilisez `search_query_match_all(limit: Int { >= 1, <= 1000 }, offset: Int { >= 0 }) -> SearchQuery` pour construire une page correspondant à tout avec `q` vide, `filter: Maybe.None` et des listes `sort`, `facets`, `fields` et `highlight` vides.

## Résultats et configuration d’index {#results-and-index-configuration}

### `SearchHit`, `FacetDistribution` et `SearchResults` {#searchhit-facetdistribution-and-searchresults}

Les trois types de résultats dérivent `Clone` et `Debug` avec des champs publics :

| Type | Champs |
| --- | --- |
| `SearchHit` | `id: Text`, `document: JsonValue`, `score: Maybe<Float>`, `formatted: Maybe<JsonValue>` |
| `FacetDistribution` | `field: Text`, `values: List<(Text, Int)>` |
| `SearchResults` | `hits: List<SearchHit>`, `estimated_total_hits: Int { >= 0 }`, `offset: Int { >= 0 }`, `facets: List<FacetDistribution>`, `processing_ms: Int { >= 0 }` |

### `IndexConfig` {#indexconfig}

`IndexConfig` dérive `Clone` et `Debug` avec huit champs publics : `primary_key: Text`, `searchable_attributes: List<Text>`, `filterable_attributes: List<Text>`, `sortable_attributes: List<Text>`, `stop_words: List<Text>`, `synonyms: List<(Text, List<Text>)>`, `distinct_attribute: Maybe<Text>` et `ranking_rules: List<Text>`.

`index_config_default(primary_key: Text) -> IndexConfig` initialise des listes vides d’attributs, de mots vides et de synonymes, `distinct_attribute: Maybe.None` et les règles de classement par défaut `["words", "typo", "proximity", "attribute", "sort", "exactness"]`.

## Protocole `SearchIndex` {#searchindex-protocol}

Chaque adaptateur de recherche concret implémente ces six méthodes `async` :

```verum
public type SearchIndex is protocol {
    async fn search(&self, query: &SearchQuery) -> Result<SearchResults, SearchError>;
    async fn upsert_documents(&self, docs: &List<Document>) -> Result<(), SearchError>;
    async fn delete_document(&self, id: &Text) -> Result<(), SearchError>;
    async fn delete_by_filter(&self, filter: &SearchFilter) -> Result<Int, SearchError>;
    async fn configure(&self, config: &IndexConfig) -> Result<(), SearchError>;
    async fn health(&self) -> Result<(), SearchError>;
};
```

| Méthode | Contrat de succès |
| --- | --- |
| `search` | Exécute la requête typée et renvoie une page `SearchResults` validée. |
| `upsert_documents` | Soumet un lot de documents ; les documents correspondant à une clé primaire existante sont remplacés. |
| `delete_document` | Soumet la suppression d’un unique document par clé primaire `id`. |
| `delete_by_filter` | Supprime les documents correspondant à `filter` et renvoie un décompte (voir la note asynchrone Meilisearch ci-dessous). |
| `configure` | Applique les réglages d’index ; les réglages non pris en charge sont ignorés selon les règles de l’adaptateur. |
| `health` | Sonde la disponibilité du backend par un aller-retour léger. |

## Taxonomie des erreurs {#error-taxonomy}

`SearchError` implémente `Display`, `Debug`, `Clone`, `PartialEq` et `Eq` :

| Variante | Charge utile | Signification |
| --- | --- | --- |
| `Network` | `(Text)` | Échec du transport ou du client HTTP pour joindre le service de recherche. |
| `InvalidQuery` | `(Text)` | Requête ou filtre mal formé ou non pris en charge par le backend. |
| `IndexNotFound` | `(Text)` | L’index cible n’existe pas (associé depuis HTTP 404 par Meilisearch). |
| `DocumentNotFound` | `(Text)` | L’identifiant de document demandé n’existe pas. |
| `SchemaConflict` | `(Text)` | Conflit de schéma d’index ou de clé primaire. |
| `TooManyDocuments` | `{ public count: Int, public limit: Int }` | L’insertion en lot a dépassé le plafond de documents du backend. |
| `Backend` | `(Text)` | Réponse non-2xx du backend, JSON mal formé, compteurs de réponse négatifs, identifiant de résultat manquant ou échec/expiration d’une tâche. |

## Adaptateur en mémoire (`core.search.memory`) {#in-memory-adapter-core-search-memory}

`MemorySearchIndex` fournit un adaptateur `SearchIndex` thread-safe (`Mutex`, `Send`, `Sync`) et sans réseau pour la recherche plein texte locale, le développement et les tests hors ligne déterministes de code générique sur `S: SearchIndex`.

- **Moteur de requêtes :** correspondance plein texte conjonctive insensible à la casse sur `searchable_attributes` (ou tous les champs de type chaîne lorsqu’il est vide), prenant en compte `stop_words` et les `synonyms` bidirectionnels.
- **Filtres typés :** évalue `Eq` (y compris l’appartenance à un tableau), `Gt`, `Gte`, `Lt`, `Lte`, `In`, `And`, `Or` et `Not` ; rejette `RawFilter` spécifique au backend avec `SearchError.InvalidQuery`.
- **Tri, unicité, facettes et projection :** tri multi-clés stable par `SortSpec` (valeurs manquantes triées en dernier, ex æquo départagés par score de pertinence puis `id` du document), déduplication par `distinct_attribute`, agrégation complète `FacetDistribution` calculée avant pagination, découpage `offset`/`limit` avec `estimated_total_hits` exact, projection de champs (`query.fields`) et surlignage des termes par `<em>...</em>` dans `SearchHit.formatted`.
- **Assistants de cycle de vie :** `MemorySearchIndex.new()` (`Default`), `MemorySearchIndex.with_config(config)`, `len(&self)`, `is_empty(&self)`, `clear(&self)`, `config(&self)` et `Debug`. `delete_by_filter` renvoie le nombre exact de documents supprimés.

```verum
mount core.encoding.json.{JsonMap, json_bool, json_int, json_object, json_string};
mount core.search.{
    Document, MemorySearchIndex, SearchFilter, SearchIndex,
    SearchQuery, SortDirection, SortSpec,
};

async fn local_search_example() {
    let idx = MemorySearchIndex.new();
    let mut fields = JsonMap.new();
    fields.insert("name".to_text(), json_string("verum-http".to_text()));
    fields.insert("stable".to_text(), json_bool(true));
    fields.insert("downloads".to_text(), json_int(1200));

    let docs: List<Document> = [Document { id: "pkg-1".to_text(), fields: json_object(fields) }];
    idx.upsert_documents(&docs).await.unwrap();

    let query = SearchQuery {
        q: "http".to_text(),
        filter: Maybe.Some(SearchFilter.Eq { field: "stable".to_text(), value: json_bool(true) }),
        sort: [SortSpec { field: "downloads".to_text(), direction: SortDirection.Desc }],
        facets: List.new(),
        limit: 10,
        offset: 0,
        fields: List.new(),
        highlight: ["name".to_text()],
    };
    let res = idx.search(&query).await.unwrap();
    assert_eq(res.estimated_total_hits, 1);
}
```

## Adaptateur Meilisearch v1 (`core.search.meilisearch`) {#meilisearch-v1-adapter-core-search-meilisearch}

`core.search.meilisearch` implémente `SearchIndex` sur l’[API REST Meilisearch v1](https://www.meilisearch.com/docs/reference/api/search/search-with-post) à l’aide de tout `C: HttpClient`. Les requêtes s’authentifient avec `Authorization: Bearer <api_key>`, positionnent `Accept: application/json` et portent `User-Agent: verum-meilisearch/0.1`.

| Élément | Signature | Description |
| --- | --- | --- |
| `MeiliConfig` | *(champs privés ; `@derive(Clone, Debug)`)* | Point de terminaison `base_url`, `api_key`, `index_uid` et `timeout_ms: Int { >= 1 }`. |
| `meili_config` | `fn meili_config(base_url: Text, api_key: Text, index_uid: Text) -> MeiliConfig` | Construit une configuration avec `timeout_ms = 10_000` par défaut. |
| `MeiliClient<C>` | `<C: HttpClient>` (`@derive(Clone, Debug)`) | Adaptateur `SearchIndex` concret encapsulant `MeiliConfig` et un `HttpClient`. |
| `meili_client` | `fn meili_client<C: HttpClient>(config: MeiliConfig, http: C) -> MeiliClient<C>` | Construit un `MeiliClient`. |
| `wait_for_task` | `async fn wait_for_task<C: HttpClient>(client: &MeiliClient<C>, task_uid: Int, timeout_s: Int) -> Result<(), SearchError>` | Interroge `GET /tasks/{task_uid}` toutes les secondes jusqu’à ce que le statut soit `"succeeded"`, renvoyant `SearchError.Backend` sur `"failed"`, `"canceled"`, un statut inconnu ou l’expiration du délai. |

### Comportement réseau et validation des réponses {#wire-behavior-and-response-validation}

- `search` envoie `POST /indexes/{uid}/search`, en encodant `limit` et `offset` sous forme d’entiers JSON, les entrées `sort` sous forme `"field:asc"` / `"field:desc"`, `fields` comme `attributesToRetrieve` et `highlight` comme `attributesToHighlight`. Les champs `id` de résultat sous forme de chaîne comme d’entier sont acceptés et exposés en `Text` tout en préservant le JSON brut du résultat dans `SearchHit.document`. `_rankingScore` correspond à `score` et `_formatted` à `formatted`. Les décomptes négatifs (`estimatedTotalHits`/`totalHits`, `offset`, `processingTimeMs` ou décomptes de facettes) ainsi que les résultats dépourvus d’un `id` chaîne ou entier renvoient `SearchError.Backend`.
- `upsert_documents` envoie `POST /indexes/{uid}/documents` (une liste `docs` vide réussit localement sans appel HTTP). Lorsque `Document.fields` est un `JsonValue.JsonObject`, l’adaptateur insère `"id"` depuis `Document.id`.
- `delete_document` envoie `DELETE /indexes/{uid}/documents/{id}` ; `delete_by_filter` envoie `POST /indexes/{uid}/documents/delete` ; `configure` envoie `PATCH /indexes/{uid}/settings` pour les champs de réglages non vides ; `health` envoie `GET /health`.

:::warning{title="Limitations actuelles de l’adaptateur Meilisearch"}
- **Les UID de tâches asynchrones ne sont pas remontés par les méthodes `SearchIndex` :** Meilisearch exécute les mutations d’indexation de manière asynchrone et renvoie `{ "taskUid": ... }`. `upsert_documents`, `delete_document`, `delete_by_filter` et `configure` écartent actuellement ce corps de réponse (`delete_by_filter` renvoie toujours `Result.Ok(0)`). Pour bloquer jusqu’à la visibilité de l’indexation avec `wait_for_task`, obtenez le `task_uid` séparément via le point de terminaison `/tasks` de Meilisearch.
- **`MeiliConfig.timeout_ms` n’est pas câblé au transport HTTP :** `MeiliClient` délègue les requêtes au `HttpClient` de l’appelant sans attacher de délai d’attente par requête issu de `MeiliConfig.timeout_ms`. Configurez les délais d’attente des requêtes sur l’instance `HttpClient` passée à `meili_client`.
- **Documents objets uniquement :** `upsert_documents` n’injecte `Document.id` que lorsque `Document.fields` est un `JsonValue.JsonObject` ; les valeurs non-objets sont transmises sans modification et seront rejetées par Meilisearch.
:::

## Implémenter un nouvel adaptateur backend {#implementing-a-new-backend-adapter}

Pour ajouter un autre adaptateur de moteur de recherche, implémentez `SearchIndex` pour un type lié à un index : traduisez `SearchFilter`, `SortSpec`, la projection de champs et la pagination en requêtes backend ; signalez les filtres non pris en charge via `SearchError.InvalidQuery` ; préservez le statut et les corps d’erreur du backend dans `SearchError.Backend` ; et validez à la fois les charges utiles de réponse valides et mal formées.

## Statut {#status}

| Fichier | Statut | Notes |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Réexportations racine de `types` et `MemorySearchIndex`. |
| `types.vr` | **partial** | [core-tests/search/types](https://github.com/verum-lang/verum/tree/main/core-tests/search/types) — définitions typées des requêtes, filtres, résultats, configuration et erreurs couvertes sous l’interpréteur. |
| `memory.vr` | **partial** | [core-tests/search/memory](https://github.com/verum-lang/verum/tree/main/core-tests/search/memory) — adaptateur `SearchIndex` en mémoire thread-safe couvert pour le plein texte, les filtres, le tri, les facettes, l’unicité, la pagination, la projection, le surlignage et la suppression sous l’interpréteur. |
| `meilisearch/client.vr` | **partial** | [core-tests/search/meilisearch/client](https://github.com/verum-lang/verum/tree/main/core-tests/search/meilisearch/client) — adaptateur REST Meilisearch v1 couvert sous l’interpréteur sur un `HttpClient` simulé hors ligne (valeurs de configuration par défaut, `search`, `upsert_documents`, `delete_document`, `delete_by_filter`, `configure`, `health`, `wait_for_task` et correspondance des erreurs 404/500) ; l’intégration avec un serveur en direct et la parité AOT native sont suivies séparément. |

## Voir aussi {#see-also}

- [`core.encoding`](/fr/docs/stdlib/encoding) — `JsonValue`, `JsonMap`, `encode` et `decode`.
- [`core.net`](/fr/docs/stdlib/net) — `HttpClient`, `Request`, `Response` et `Method`.
- [`core.storage`](/fr/docs/stdlib/storage) — protocole de stockage d’objets suivant le même schéma d’adaptateur.
- [`core.cache`](/fr/docs/stdlib/cache) — protocole de cache suivant le même schéma d’adaptateur.
