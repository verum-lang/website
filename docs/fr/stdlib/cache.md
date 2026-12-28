---
sidebar_position: 7
title: "cache"
description: "Sous-système de cache indépendant du backend — protocole CacheBackend, modèles CacheValue et CacheTtl, fonctions d'aide asynchrones typées, adaptateur mémoire LRU/TTL MemoryCache et RedisCacheAdapter au-dessus de core.redis."
status: partial
status_detail: "core-tests/cache/types couvre CacheValue, CacheTtl et CacheError, et core-tests/cache/memory exerce MemoryCache (les huit primitives de CacheBackend, l’éviction LRU, l’expiration TTL monotone et les fonctions d’aide asynchrones typées) dans l’interpréteur ; les allers-retours réseau en direct de RedisCacheAdapter nécessitent un serveur Redis externe."
locale: "fr"
canonicalId: "stdlib/cache"
canonicalSha256: "a203147ff03fd49e"
slug: "/fr/docs/stdlib/cache"
---

# `core.cache` — Sous-système de cache abstrait {#core-cache-abstract-cache-subsystem}

`core.cache` définit une interface de mise en cache indépendante du backend, répartie proprement sur deux anneaux :

- **`core.cache` et `core.cache.types`** siègent dans l’**Anneau 3 (`runtime`)** — fournissant le protocole `CacheBackend`, `CacheValue`, `CacheTtl`, `CacheError` et des fonctions d’aide asynchrones génériques sans dépendance envers aucun magasin réseau concret.
- **`core.cache.adapters`** siège dans l’**Anneau 5 (`domain`)** — reliant `CacheBackend` à des backends de stockage concrets : [`MemoryCache`](#in-memory-adapter-corecacheadaptersmemory) (cache mémoire thread-safe LRU + TTL monotone, également réexporté depuis `core.cache`) et `RedisCacheAdapter` au-dessus de [`core.redis`](/fr/docs/stdlib/redis).

Le code applicatif programme contre `C: CacheBackend`, en choisissant un adaptateur concret au démarrage. Les adaptateurs ne réimplémentent jamais le cadrage sur le fil ni le regroupement de connexions ; ils délèguent directement au sous-système sous-jacent.

## Démarrage rapide {#quick-start}

### Fonctions d’aide pures sur les valeurs et les TTL (exécutables sans serveur) {#pure-value-and-ttl-helpers}

```verum
mount core.cache.{CacheTtl, CacheValue, cache_value_kind, ttl_to_millis, ttl_to_seconds};

fn main() {
    let ttl = CacheTtl.Seconds(300);
    assert_eq(ttl_to_seconds(&ttl), Maybe.Some(300));
    assert_eq(ttl_to_millis(&ttl), Maybe.Some(300_000));

    let val = CacheValue.TextValue("active");
    let kind = cache_value_kind(&val);
    assert_eq(kind, "TextValue");
    print(f"kind={kind}, ttl_s=300\n");
}
```

### Fonction d’aide générique de cache parallèle (*cache-aside*) sur `CacheBackend` {#generic-cache-aside-helper-over-cachebackend}

```verum
mount core.cache.{
    CacheBackend, CacheError, CacheTtl, get_text, set_text,
};

async fn cached_profile<C: CacheBackend>(
    cache: &C,
    user_id: &Text,
) -> Result<Text, CacheError> {
    let key = f"profile:{user_id}";
    if let Maybe.Some(hit) = get_text(cache, &key).await? {
        return Result.Ok(hit);
    }

    // Calcule ou récupère depuis le stockage primaire, puis met en cache pendant 5 minutes.
    let fresh = f"{{\"id\":\"{user_id}\"}}";
    set_text(cache, &key, fresh.clone(), &CacheTtl.Seconds(300)).await?;
    Result.Ok(fresh)
}
```

### Cache en mémoire avec `MemoryCache` (exécutable sans serveur) {#in-memory-cache-quick-start}

```verum
mount core.cache.{
    CacheBackend, CacheTtl, CacheValue, MemoryCache,
    get_text, set_text,
};

async fn demo_memory_cache() {
    let cache = MemoryCache.with_capacity(256);
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await.unwrap();
    let state = get_text(&cache, &"session:42").await.unwrap();
    assert_eq(state, Maybe.Some("active"));

    let hits = cache.incr_by(&"session:42:hits", 1).await.unwrap();
    assert_eq(hits, 1);
    assert_eq(cache.len(), 2);
}
```

### Connecter `RedisCacheAdapter` et descendre vers `core.redis` {#connecting-rediscacheadapter-and-dropping-down-to-core-redis}

```verum
mount core.cache.{CacheBackend, CacheError, CacheTtl, get_text, set_text};
mount core.cache.adapters.redis.{RedisCacheAdapter, connect_url};
mount core.redis.commands as redis_cmd;

async fn session_flow() -> Result<(), CacheError> {
    let cache: RedisCacheAdapter = connect_url(&"redis://127.0.0.1:6379/0").await?;
    cache.ping().await?;

    // set_text écrit des octets UTF-8 ; get_text décode aussi bien TextValue que Bytes UTF-8.
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await?;
    let state = get_text(&cache, &"session:42").await?;
    assert_eq(state, Maybe.Some("active"));

    // Incrément de compteur atomique via CacheBackend.
    let hits = cache.incr_by(&"session:42:hits", 1).await?;
    assert_eq(hits, 1);

    // Emprunte le RedisClient sous-jacent pour les commandes propres à Redis telles que SADD.
    let members: List<List<Byte>> = ["tag:v1".as_bytes().to_list()];
    let _ = redis_cmd.sadd(cache.client(), &"session:42:tags", members.as_slice()).await;
    Result.Ok(())
}
```

## Choisir un modèle de mise en cache {#choosing-a-caching-pattern}

| Besoin | API | Remarques |
|---|---|---|
| Mettre en cache des chaînes UTF-8 ou des charges utiles JSON | `get_text` / `set_text` avec `CacheTtl` | Accepte aussi bien `TextValue` que `Bytes` UTF-8 à la lecture |
| Mettre en cache des données binaires brutes | `get_bytes` / `set_bytes` | Évite le surcoût de validation UTF-8 |
| Compteurs atomiques de limitation de débit ou d’accès | `cache.incr_by(&key, delta)` | Renvoie le compteur `Int` signé mis à jour |
| Lecture unique avec consommation et éviction | `get_and_delete` | Utile pour les jetons à usage unique ou les caches de nonces |
| Commandes Redis propres au backend (`SADD`, flux, pub/sub) | `cache.client()` + `core.redis.commands` | Permet de descendre proprement sans contourner la gestion des connexions |

## Organisation des modules {#module-layout}

| Module | Anneau | Exports |
| --- | --- | --- |
| `core.cache` | 3 | Réexportations racine de `CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, `MemoryCache`, `get_text`, `get_bytes`, `set_text`, `set_bytes`, `get_and_delete`, `cache_value_kind`, `ttl_to_seconds`, `ttl_to_millis`. |
| `core.cache.types` | 3 | Protocole, définitions de valeurs/TTL/erreurs et fonctions d’aide asynchrones génériques. |
| `core.cache.adapters` | 5 | Réexporte `MemoryCache`, `RedisCacheAdapter`, `from_client`, `connect_url`. |
| `core.cache.adapters.memory` | 5 | Implémentation `MemoryCache` de `CacheBackend` en mémoire, thread-safe, à éviction LRU et TTL monotone. |
| `core.cache.adapters.redis` | 5 | `RedisCacheAdapter` implémentant `CacheBackend` au-dessus de `core.redis.RedisClient`. |

## Modèle de valeurs et de TTL {#value-and-ttl-model}

### `CacheValue` {#cachevalue}

`CacheValue` dérive `Eq`, `Clone` et `Debug` :

| Variante | Charge utile | Usage typique |
| --- | --- | --- |
| `Bytes` | `(List<Byte>)` | Charge utile binaire brute ou octets filaires renvoyés par les magasins orientés octets. |
| `TextValue` | `(Text)` | Texte UTF-8 (par exemple du JSON sérialisé). |
| `Counter` | `(Int)` | Compteur entier signé couplé à l’opération atomique `incr_by`. |
| `StringSet` | `(List<Text>)` | Membres d’un groupe d’étiquetage ou d’invalidation. |

`cache_value_kind(v: &CacheValue) -> Text` renvoie `"Bytes"`, `"TextValue"`, `"Counter"` ou `"StringSet"`.

### `CacheTtl` {#cachettl}

`CacheTtl` dérive `Eq` et `Debug` et implémente `Clone`. Des charges utiles entières raffinées rejettent les durées d’expiration non positives :

| Variante | Charge utile | Signification |
| --- | --- | --- |
| `Persistent` | *(aucune)* | Aucune expiration ; persiste jusqu’à écrasement ou éviction. |
| `Seconds` | `(Int { >= 1 })` | Expire après au moins 1 seconde. |
| `Millis` | `(Int { >= 1 })` | Expire après au moins 1 milliseconde. |

| Fonction auxiliaire | Signature | Comportement |
| --- | --- | --- |
| `ttl_to_seconds` | `fn ttl_to_seconds(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` pour `Persistent` ; arrondit `Millis(ms)` par excès via `(ms + 999) / 1000`. |
| `ttl_to_millis` | `fn ttl_to_millis(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` pour `Persistent` ; multiplie `Seconds(s)` par `1000`. |

## Taxonomie des erreurs {#error-taxonomy}

`CacheError` implémente `Display`, `Debug`, `Clone`, `PartialEq` et `Eq` (égalité structurelle entre variantes et charges utiles) :

| Variante | Champs / Charge utile | Signification |
| --- | --- | --- |
| `NotFound` | `(Text)` | Clé absente ou expirée. |
| `Network` | `(Text)` | Backend injoignable ou défaillance de transport. |
| `Encoding` | `(Text)` | Valeur impossible à encoder pour le backend ou octets en cache non valides en UTF-8. |
| `TypeMismatch` | `{ public expected: Text, public found: Text }` | Le type de valeur stocké ne correspond pas à la fonction d’aide typée demandée ou au type de clé Redis. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | La valeur a dépassé le plafond de taille du backend. |
| `InvalidKey` | `(Text)` | La clé a enfreint les contraintes de nommage du backend. |
| `Backend` | `(Text)` | Erreur générique ou non mappée du backend (échec d’authentification, réponse mal formée, boucle de redirection). |

## Protocole `CacheBackend` {#cachebackend-protocol}

Chaque backend concret implémente huit primitives `async` :

```verum
public type CacheBackend is protocol {
    async fn get(&self, key: &Text) -> Result<Maybe<CacheValue>, CacheError>;
    async fn set(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<(), CacheError>;
    async fn set_if_absent(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn delete(&self, key: &Text) -> Result<Int, CacheError>;
    async fn mget(&self, keys: &List<Text>) -> Result<List<Maybe<CacheValue>>, CacheError>;
    async fn incr_by(&self, key: &Text, delta: Int) -> Result<Int, CacheError>;
    async fn expire(&self, key: &Text, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn ping(&self) -> Result<(), CacheError>;
};
```

| Primitive | Retour en cas de succès | Sémantique |
| --- | --- | --- |
| `get` | `Maybe<CacheValue>` | `Maybe.None` lorsque la clé est absente ou expirée. |
| `set` | `()` | Stocke ou écrase l’entrée avec `ttl`. |
| `set_if_absent` | `Bool` | Stocke uniquement si la clé est absente ; `true` ssi nouvellement stockée. |
| `delete` | `Int` | Nombre de clés supprimées (`0` ou `1`). |
| `mget` | `List<Maybe<CacheValue>>` | Une entrée par clé demandée dans l’ordre d’entrée. |
| `incr_by` | `Int` | Ajoute atomiquement `delta` (initialisant les clés absentes à `0`) ; renvoie le nouveau décompte. |
| `expire` | `Bool` | Met à jour le TTL (`Persistent` retire l’expiration) ; `false` si la clé n’existe pas. |
| `ping` | `()` | Aller-retour de vérification de santé du backend. |

## Fonctions d’aide asynchrones typées {#typed-async-helper-functions}

`core.cache` exporte cinq fonctions `async` autonomes génériques construites sur `CacheBackend` :

| Fonction | Signature | Comportement |
| --- | --- | --- |
| `get_text` | `async fn get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>` | Accepte à la fois `CacheValue.TextValue` et `CacheValue.Bytes` en UTF-8 valide (afin que les valeurs stockées via `RedisCacheAdapter` effectuent un aller-retour direct). Renvoie `CacheError.Encoding` sur de l’UTF-8 invalide et `CacheError.TypeMismatch` sur `Counter` ou `StringSet`. |
| `get_bytes` | `async fn get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>` | Renvoie la charge utile `CacheValue.Bytes` ou `CacheError.TypeMismatch` pour toute autre variante. |
| `set_text` | `async fn set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>` | Enveloppe `value` dans `CacheValue.TextValue` et délègue à `c.set`. |
| `set_bytes` | `async fn set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>` | Enveloppe `value` dans `CacheValue.Bytes` et délègue à `c.set`. |
| `get_and_delete` | `async fn get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` | Appelle `c.get(key).await?` suivi de `c.delete(key).await?` lorsqu’elle est présente (deux opérations, pas un `GETDEL` atomique côté serveur). |

## Adaptateur en mémoire (`core.cache.adapters.memory`) {#in-memory-adapter-corecacheadaptersmemory}

`MemoryCache` (également réexporté directement depuis `core.cache`) fournit un `CacheBackend` sans réseau et thread-safe (`Send` + `Sync`), adossé à un `Mutex` avec expiration TTL sur horloge monotone (`Instant`) et éviction LRU à capacité bornée optionnelle.

| Élément | Signature | Comportement |
| --- | --- | --- |
| `MemoryCache.new` | `fn new() -> MemoryCache` | Crée un cache en mémoire non borné (`Default` délègue ici). |
| `MemoryCache.with_capacity` | `fn with_capacity(max_entries: Int) -> MemoryCache` | Borne les entrées actives à `max_entries` (panique si `< 1`) ; purge d’abord les entrées expirées, puis évince l’entrée utilisée le moins récemment. |
| `len` / `is_empty` | `fn len(&self) -> Int` / `fn is_empty(&self) -> Bool` | Récupère les entrées expirées et renvoie le nombre courant d’entrées actives. |
| `capacity` | `fn capacity(&self) -> Maybe<Int>` | Renvoie `Maybe.Some(cap)` lorsqu’il est borné ou `Maybe.None` lorsqu’il ne l’est pas. |
| `purge_expired` | `fn purge_expired(&self) -> Int` | Supprime immédiatement toutes les entrées expirées et renvoie le nombre d’entrées libérées. |
| `clear` | `fn clear(&self)` | Supprime toutes les entrées stockées. |

`MemoryCache` préserve les variantes exactes de `CacheValue` (`Bytes`, `TextValue`, `Counter`, `StringSet`). L’appel à `incr_by` sur une entrée active qui n’est pas un `Counter` renvoie `CacheError.TypeMismatch { expected: "Counter", found }`, tandis que l’appel à `set_if_absent` sur une clé expirée la traite comme absente et réussit.

## Adaptateur Redis (`core.cache.adapters.redis`) {#redis-adapter-core-cache-adapters-redis}

| Élément | Signature | Description |
| --- | --- | --- |
| `RedisCacheAdapter` | `@derive(Debug)` *(champ privé `inner: RedisClient`)* | Implémentation de `CacheBackend` déléguant à `core.redis.commands`. |
| `from_client` | `fn from_client(client: RedisClient) -> RedisCacheAdapter` | Encapsule un `RedisClient` déjà connecté. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>` | Se connecte via `core.redis.connect_url(url).await` et encapsule dans `RedisCacheAdapter`. |
| `RedisCacheAdapter.client` | `fn client(&self) -> &RedisClient` | Emprunte le `RedisClient` sous-jacent pour les commandes hors `CacheBackend` (ensembles, tables de hachage, ensembles triés, flux, pub/sub, scripts Lua). |

### Fidélité des valeurs Redis et mises en garde {#redis-value-fidelity-and-caveats}

- **Encodage des valeurs :** `set` et `set_if_absent` stockent `Bytes`, `TextValue` (UTF-8) et `Counter` (texte décimal) comme valeurs de chaînes Redis. `get` et `mget` renvoient toujours `CacheValue.Bytes` ; utilisez `get_text` pour décoder les chaînes UTF-8 de manière transparente.
- **Rejet de `StringSet` :** passer `CacheValue.StringSet` à `RedisCacheAdapter.set` ou `set_if_absent` renvoie `CacheError.Encoding`. Utilisez `adapter.client()` avec `core.redis.commands.sadd` / `smembers` pour les ensembles Redis natifs.
- **TTL non atomique sur `set_if_absent` :** `RedisCacheAdapter.set_if_absent` émet `SET ... NX` suivi de `PEXPIRE` lorsque `ttl` est fini (deux commandes Redis plutôt qu’un unique `SET ... NX PX` atomique). Si la connexion tombe entre les commandes, la clé peut persister sans TTL.
- **Correspondance d’erreurs :** `RedisError.NotFound`, `Network` et `TypeMismatch { expected, found }` se projettent en 1-pour-1 ; `Auth`, `InvalidReply`, `RedirectLoop` et `Backend` se projettent vers `CacheError.Backend`.

### Acquisition de bail distribué et lectures par lot {#distributed-lease-acquisition-and-batch-lookups}

`set_if_absent` et `mget` prennent en charge l’acquisition simple de baux et les lectures par lot sur n’importe quel `CacheBackend` :

```verum
mount core.cache.{
    CacheBackend, CacheError, CacheTtl, CacheValue,
};

async fn try_acquire_and_inspect<C: CacheBackend>(
    cache: &C,
    owner: &Text,
) -> Result<Bool, CacheError> {
    let lock_val = CacheValue.TextValue(owner.clone());
    let acquired = cache
        .set_if_absent(&"lock:billing-sweep", &lock_val, &CacheTtl.Millis(5000))
        .await?;

    if acquired {
        let keys: List<Text> = ["job:last_run", "job:cursor"];
        let _snapshots = cache.mget(&keys).await?;
    }
    Result.Ok(acquired)
}
```

## Sémantique de concurrence et de mémoire {#concurrency-and-memory-semantics}

- **Accès partagé :** `RedisCacheAdapter` délègue à `RedisClient`, qui protège son pool de connexions TCP inactives derrière un `RwLock` et borne les requêtes concurrentes en vol avec un `Semaphore`. Toutes les méthodes de `CacheBackend` prennent `&self`, permettant une utilisation concurrente partagée entre tâches asynchrones.
- **Entrées empruntées :** les clés (`&Text`), valeurs (`&CacheValue`) et expirations (`&CacheTtl`) sont passées par référence vérifiée par CBGR afin que les appels en échec ou lectures seules évitent des transferts de propriété inutiles.

## Statut {#status}

| Fichier | Statut | Remarques |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Réexportations racine uniquement. |
| `types.vr` | **regression-only** | [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) — couverture de `CacheValue`, `CacheTtl`, `CacheError` et `Display`. |
| `adapters/memory.vr` | **partial** | [core-tests/cache/memory](https://github.com/verum-lang/verum/tree/main/core-tests/cache/memory) — couverture dans l’interpréteur des huit méthodes de `CacheBackend`, de l’éviction LRU, de l’expiration TTL, des fonctions d’aide asynchrones typées, de `Send`/`Sync` et de `CacheError: Clone`. |
| `adapters/redis.vr` | **undocumented** | Adaptateur mince déléguant à `core.redis`. |

## Contrat d’adaptateur pour de nouveaux backends {#adapter-contract-for-new-backends}

1. Ajoutez `core/cache/adapters/<name>.vr` et implémentez `CacheBackend`.
2. Déléguez le protocole filaire, le regroupement de connexions et les réessais au module de magasin sous-jacent plutôt que de dupliquer la logique de transport dans l’adaptateur.
3. Projetez les erreurs du magasin vers `CacheError` sans perdre les noms de champs de `TypeMismatch` ni masquer les échecs.
4. Ajoutez une suite de régression sous `core-tests/cache/<name>/` exerçant les huit méthodes du protocole contre un bouchon de backend.

## Voir aussi {#see-also}

- [`core.redis`](/fr/docs/stdlib/redis) — client Redis complet, commandes typées, flux, transactions et scripts Lua.
- [`core.storage`](/fr/docs/stdlib/storage) — protocole abstrait de stockage d’objets.
- [`core.search`](/fr/docs/stdlib/search) — protocole abstrait d’index de recherche.
- [`core.async`](/fr/docs/stdlib/async) — modèle d’exécution asynchrone utilisé par `CacheBackend`.
