---
sidebar_position: 7
title: cache
description: "Sous-système de cache abstrait — protocole CacheBackend + adaptateurs concrets (Redis, futurs LRU/Memcached)."
status: regression-only
locale: "fr"
canonicalId: "stdlib/cache"
canonicalSha256: "f38d7c00767db2f2"
slug: "/fr/docs/stdlib/cache"
---

# `core.cache` — Sous-système de cache abstrait {#core-cache-abstract-cache-subsystem}

`core.cache` fournit une interface de cache indépendante du backend. Les consommateurs
programment contre le protocole `CacheBackend` et choisissent un adaptateur
concret (Redis aujourd’hui ; LRU en mémoire, Memcached, etc. au fur et à mesure
qu’ils arrivent) au moment de la construction.

Cela sépare *ce que* vous mettez en cache (la surface du protocole) de *l’endroit où*
cela réside (l’implémentation du backend). Le même code appelant s’exécute
sans modification sur tous les backends.

## Organisation {#layout}

| Fichier | Contenu |
|---|---|
| `mod.vr` | réexports |
| `types.vr` | protocole `CacheBackend` + modèle de valeurs/erreurs |
| `adapters/redis.vr` | adaptateur au-dessus de `core.redis` |

Discipline de composition : les adaptateurs ne réimplémentent JAMAIS les préoccupations
de niveau protocole. Ils délèguent au sous-système polyvalent sous-jacent
(par ex. `core.redis` pour Redis) et n’exposent que la surface propre à
`CacheBackend`. Les nouveaux backends prennent place dans `core/cache/adapters/<name>.vr`
sans nécessiter aucune modification du code en amont.

## Modèle de valeurs {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // charge utile binaire brute
    | TextValue(Text)                // chaîne UTF-8 (typiquement JSON)
    | Counter(Int)                   // compteur monotone — INCR/DECR atomique
    | StringSet(List<Text>);         // ensemble de chaînes (étiquetage / groupes d’invalidation)

@derive(Eq, Clone, Debug)
public type CacheTtl is
    | Persistent                     // aucune expiration
    | Seconds(Int { >= 1 })          // expire après N secondes
    | Millis(Int { >= 1 });          // précision inférieure à la seconde
```

La discrimination des variantes constitue le contrat : un backend qui stocke un
`Counter` expose INCR/DECR atomiques ; un backend qui stocke un
`StringSet` expose des opérations d’appartenance à un ensemble ; les backends DOIVENT conserver
l’étiquette de variante lors d’un aller-retour.

## Modèle d’erreurs {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // clé absente ou expirée
    | Network(Text)                                          // accessibilité du backend
    | Encoding(Text)                                         // sérialisation / désérialisation
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // valeur dépassant la limite du backend
    | InvalidKey(Text)                                       // clé violant les contraintes du backend
    | Backend(Text);                                         // échec générique propre au backend
```

Un backend signale le type demandé et le type stocké dans les champs publics `expected` et
`found` de `CacheError.TypeMismatch`. L’adaptateur de cache Redis préserve
les deux noms lors de la conversion d’un `RedisError.TypeMismatch`.

`Display` et `Debug` mettent en forme chaque variante pour la journalisation.

## Protocole CacheBackend {#cachebackend-protocol}

Chaque backend concret implémente ces primitives. Des aides de plus haut niveau
(get/set typés, aller-retour JSON, espaces de noms bornés) sont
fournies comme méthodes par défaut qui se composent par-dessus les primitives :

| Primitive | Rôle |
|---|---|
| `async get(&self, key)` | Récupère la valeur par clé ; `None` si absente / expirée |
| `async set(&self, key, value, ttl)` | Stocke une valeur avec TTL ; remplace l’existante |
| `async set_if_absent(&self, key, value, ttl)` | Écriture atomique si absente ; `true` en cas de stockage |
| `async delete(&self, key)` | Supprime ; renvoie le nombre de clés retirées (0 ou 1) |
| `async mget(&self, keys)` | Lecture multiple atomique ; une entrée par clé demandée, dans l’ordre |
| `async incr_by(&self, key, delta)` | Incrément atomique de compteur ; crée à 0 si absent |
| `async expire(&self, key, ttl)` | Définit le TTL sur une clé existante ; `false` si absente |
| `async ping(&self)` | Aller-retour de vérification d’état |

Toutes les opérations sont des `async fn` — la répartition vers le backend est non bloquante. Les erreurs
remontent via `Result<T, CacheError>` afin que les appelants puissent effectuer du filtrage par motif sur
le mode d’échec.

## Statut {#status}

| Fichier | Statut | Notes |
|---|---|---|
| `mod.vr` | **non documenté** | réexports uniquement — pas encore de suite de conformité |
| `types.vr` | **régression uniquement** | protocole + modèle de valeurs/erreurs — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **non documenté** | s’appuie sur `core.redis` ; dépend de la stabilité de ce module — pas encore de suite de conformité |

## Contrat d’adaptateur pour de nouveaux backends {#adapter-contract-for-new-backends}

Pour ajouter un backend `XYZ` :

1. Ajoutez `core/cache/adapters/xyz.vr`.
2. Implémentez `CacheBackend` pour `XyzAdapter`.
3. Déléguez à `core.xyz` (le sous-système polyvalent) pour les préoccupations de
   niveau protocole — mise en commun de connexions, réessais, caviardage.
4. N’exposez que les méthodes propres à `CacheBackend`.
5. Ajoutez un test de régression sous `core-tests/cache/xyz/` qui exerce
   l’ensemble complet des primitives contre un bouchon de backend.

Le protocole `CacheBackend` joue le rôle de pare-feu : les appelants ne se soucient pas de savoir quel
adaptateur est chargé ; `XyzAdapter` ne se soucie pas de savoir quels appelants le
consomment. C’est le motif canonique de composition de sous-systèmes dans la bibliothèque standard.
