---
sidebar_position: 7
title: "cache"
description: "Sous-système de cache abstrait — protocole CacheBackend, modèles de valeurs et d'erreurs, fonctions d'aide typées et adaptateur Redis."
status: regression-only
locale: "fr"
canonicalId: "stdlib/cache"
canonicalSha256: "e0dadf8c3aa8f95e"
slug: "/fr/docs/stdlib/cache"
---

# `core.cache` — Sous-système de cache abstrait {#core-cache-abstract-cache-subsystem}

`core.cache` fournit une interface de cache indépendante du backend. Les
consommateurs programment contre le protocole `CacheBackend` et choisissent un
adaptateur concret (actuellement `RedisCacheAdapter` au-dessus de `core.redis`)
au moment de la construction.

Cette séparation distingue *ce que* vous mettez en cache (la surface du
protocole) de *l'endroit où* cela réside (l'implémentation du backend), ce qui
permet au code appelant de rester indépendant d'un moteur de stockage donné.

## Organisation {#layout}

| Fichier | Contenu |
|---|---|
| `mod.vr` | Réexports publics (`CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, fonctions d'aide typées) |
| `types.vr` | Protocole `CacheBackend`, modèles de valeurs/TTL/erreurs et fonctions d'aide génériques |
| `adapters/mod.vr` | Module chapeau des adaptateurs |
| `adapters/redis.vr` | `RedisCacheAdapter` au-dessus de `core.redis` |

Discipline de composition : les adaptateurs ne réimplémentent pas les aspects de
niveau protocole. Ils délèguent au sous-système polyvalent sous-jacent (tel que
`core.redis` pour Redis) et n'exposent que la surface conforme à `CacheBackend`.
Les backends supplémentaires trouvent leur place sous
`core/cache/adapters/<name>.vr` sans imposer de modifications aux appelants.

## Modèle de valeurs {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // charge utile d'octets bruts
    | TextValue(Text)                // chaîne UTF-8 (typiquement JSON)
    | Counter(Int)                   // compteur monotone — INCR/DECR atomique
    | StringSet(List<Text>);         // ensemble de chaînes (étiquetage / groupes d'invalidation)

@derive(Eq, Debug)
public type CacheTtl is
    | Persistent                     // sans expiration
    | Seconds(Int { >= 1 })          // expire après N secondes
    | Millis(Int { >= 1 });          // précision inférieure à la seconde

implement Clone for CacheTtl {
    fn clone(&self) -> Self { *self }
}
```

`core.cache` exporte également trois fonctions d'inspection de valeurs et de
TTL :

- `cache_value_kind(&CacheValue) -> Text` — retourne `"Bytes"`, `"TextValue"`,
  `"Counter"` ou `"StringSet"`.
- `ttl_to_seconds(&CacheTtl) -> Maybe<Int>` — retourne `Maybe.None` pour
  `Persistent`, et arrondit `Millis` à la seconde supérieure via
  `(ms + 999) / 1000`.
- `ttl_to_millis(&CacheTtl) -> Maybe<Int>` — retourne `Maybe.None` pour
  `Persistent` ou la durée en millisecondes sinon.

Remarque sur la fidélité des backends : dans `RedisCacheAdapter`, `set` encode
`Bytes`, `TextValue` (UTF-8) et `Counter` (texte décimal) en valeurs chaîne
Redis, et `get` / `mget` retournent les valeurs stockées en tant que
`CacheValue.Bytes`. Passer `CacheValue.StringSet` à `RedisCacheAdapter.set` ou
`set_if_absent` retourne `CacheError.Encoding` ; utilisez directement
`core.redis.commands.sadd` pour les ensembles Redis.

## Modèle d'erreurs {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // clé absente ou expirée
    | Network(Text)                                          // accessibilité du backend
    | Encoding(Text)                                         // sérialisation / désérialisation
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // valeur dépassant la limite du backend
    | InvalidKey(Text)                                       // clé enfreignant les contraintes du backend
    | Backend(Text);                                         // échec générique propre au backend
```

Un backend indique les types demandé et stocké dans les champs publics
`expected` et `found` de `CacheError.TypeMismatch`. `RedisCacheAdapter` convertit
`RedisError.TypeMismatch` en préservant les deux champs, traduit directement
`NotFound` et `Network`, et enveloppe les échecs `Auth`, `InvalidReply`,
`RedirectLoop` et `Backend` dans `CacheError.Backend`.

`Display` et `Debug` formatent chaque variante pour la journalisation.

## Protocole CacheBackend {#cachebackend-protocol}

Chaque backend concret implémente ces huit primitives `async` :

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

| Primitive | Rôle |
|---|---|
| `get(&self, key)` | Récupère une valeur par clé ; `Maybe.None` si absente ou expirée |
| `set(&self, key, value, ttl)` | Stocke une valeur avec TTL ; remplace l'entrée existante |
| `set_if_absent(&self, key, value, ttl)` | Stocke uniquement si la clé est absente ; retourne `true` si stockée |
| `delete(&self, key)` | Supprime la clé ; retourne le nombre de clés retirées (`0` ou `1`) |
| `mget(&self, keys)` | Récupère plusieurs clés ; retourne une entrée par clé dans l'ordre demandé |
| `incr_by(&self, key, delta)` | Incrément atomique de compteur ; initialise à `0` si absente |
| `expire(&self, key, ttl)` | Met à jour la TTL (`Persistent` retire l'expiration) ; `false` si la clé est absente |
| `ping(&self)` | Aller-retour de vérification de disponibilité |

Des opérations de plus haut niveau sont fournies sous forme de fonctions `async`
génériques autonomes dans `core.cache` (plutôt que comme méthodes par défaut du
protocole) :

- `get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>`
- `get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>`
- `set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>`
- `set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>`
- `get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` (effectue `get` suivi de `delete` si présent)

Construisez `RedisCacheAdapter` (`core.cache.adapters.redis`) avec
`from_client(client: RedisClient)` ou
`connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError> using [Logger]`.
Notez que `RedisCacheAdapter.set_if_absent` appelle `set_nx` suivi de `pexpire`
lorsqu'une TTL finie est demandée (deux commandes Redis plutôt qu'un unique
`SET ... NX PX`).

## Statut {#status}

| Fichier | Statut | Notes |
|---|---|---|
| `mod.vr` | **non documenté** | Réexports uniquement |
| `types.vr` | **régression uniquement** | Protocole, modèle de valeurs/erreurs et fonctions d'aide — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **non documenté** | Délègue à `core.redis` |

## Contrat d'adaptateur pour de nouveaux backends {#adapter-contract-for-new-backends}

Pour ajouter un backend `XYZ` :

1. Ajoutez `core/cache/adapters/xyz.vr`.
2. Implémentez `CacheBackend` pour `XyzAdapter`.
3. Déléguez à `core.xyz` (le sous-système polyvalent) les préoccupations de
   niveau protocole — gestion du pool de connexions, réessais, masquage de
   données sensibles.
4. N'exposez que les méthodes conformes à `CacheBackend`.
5. Ajoutez un test de régression sous `core-tests/cache/xyz/` qui exerce
   l'ensemble complet des primitives contre un bouchon de backend.

Le protocole `CacheBackend` constitue la frontière : les appelants restent
découplés de l'adaptateur choisi, et chaque adaptateur se concentre sur la
traduction des appels `CacheBackend` vers son client sous-jacent.
