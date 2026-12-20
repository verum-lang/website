---
sidebar_position: 22
title: redis
description: "Sous-système Redis polyvalent — client RESP3 + commandes + pub/sub + flux + transactions + scripts."
status: regression-only
locale: "fr"
canonicalId: "stdlib/redis"
canonicalSha256: "e24d01a0244f8c76"
slug: "/fr/docs/stdlib/redis"
---

# `core.redis` — Sous-système Redis polyvalent {#core-redis-multi-purpose-redis-subsystem}

Le client Redis envoie des commandes RESP2 et RESP3 sur TCP. La bibliothèque
standard fournit des assistants de commandes pour les caches, pub/sub, les flux, les transactions
et les scripts.

## Composition architecturale {#architectural-composition}

Le module de protocole encode les commandes et décode les réponses. Le client utilise
un sémaphore pour limiter les requêtes concurrentes et un pool de connexions TCP inactives.
Chaque commande ou pipeline détient un permis jusqu’à sa réponse finale. Une défaillance de lecture,
d’écriture ou de décodage sur la socket écarte la connexion et libère son permis.
La requête suivante peut ouvrir une nouvelle connexion.

**Se compose avec** les sous-systèmes inférieurs de la stdlib :

| Dépendance | Ce qu’elle fournit |
|---|---|
| `core.net.tcp` | Transport |
| `core.async` | Concurrence |
| `core.sync.{rwlock, semaphore}` | Primitives de pool |

Zéro nouvelle primitive bas niveau — chaque aspect protocolaire délègue
au sous-système canonique.

## Organisation {#layout}

| Fichier | Contenu |
|---|---|
| `protocol.vr` | Cadrage RESP2 / RESP3 (`RespValue`, `RespError`, `encode`, `decode`) |
| `client.vr` | `RedisClient`, `RedisConfig`, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline` |
| `commands.vr` | Enveloppes typées pour l’ensemble de commandes courant |
| `pubsub.vr` | `PubSubMessage`, `publish` + boucles d’abonnement |
| `transaction.vr` | `TxResult`, scripts MULTI/EXEC |
| `stream.vr` | `StreamEntry`, `xadd` / `xrange` / `xread` / `xreadgroup` / `xack` / `xgroup_create` |
| `script.vr` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush` |

## Modèle du protocole RESP {#resp-protocol-model}

```verum
// RESP3, pas RESP2 : seize branches, et la nullité est sa propre variante
// plutôt qu’un `Maybe` à l’intérieur de la charge utile.
public type RespValue is
    | SimpleString(Text)                  // "+OK"
    | Error_(Text)                        // "-ERR msg"  (_ final)
    | Integer(Int)                        // ":42"
    | BulkString(List<Byte>)              // "$N\r\n..."
    | NullBulk                            // "$-1"
    | NullArray                           // "*-1"
    | Array(List<RespValue>)              // "*N\r\n..."
    | Boolean(Bool)                       // "#t" / "#f"
    | Double(Float)                       // ","
    | BigNumber(Text)                     // "("
    | BulkError { code: Text, message: Text }
    | VerbatimString { format: Text, content: Text }
    | MapValue(List<(RespValue, RespValue)>)
    | SetValue(List<RespValue>)
    | Push(List<RespValue>)               // hors bande, pub/sub
    | Nil_;

public type RespError is
    | UnexpectedEof
    | InvalidPrefix(Byte)                 // transporte l’octet fautif
    | InvalidUtf8(Text)
    | InvalidInteger(Text)
    | InvalidBulkLength(Int)
    | InvalidArrayLength(Int)
    | TooDeep  { depth: Int, limit: Int }
    | TooLarge { size: Int, limit: Int };
```

`RespValue` implémente `PartialEq`. Deux réponses sont égales lorsque leurs variantes correspondent et que leurs charges utiles sont égales. Les tableaux, ensembles et tables comparent leurs entrées stockées dans l’ordre. Un `Double` contenant NaN est différent de lui-même, y compris à l’intérieur de réponses imbriquées.

Deux noms portent un souligné final — `Error_` et `Nil_` — parce que
les formes nues entrent en collision avec le prélude.

La nullité est une variante, pas un `Maybe` dans la charge utile : `NullBulk` et
`NullArray` sont distincts d’un `BulkString` ou d’un `Array` vide, une
distinction que fait Redis et qu’un `Maybe<List<Byte>>` aplatirait.

Chaque erreur d’analyse nomme ce qu’elle a observé. `InvalidPrefix` transporte l’octet,
`TooDeep` et `TooLarge` transportent à la fois la valeur et la limite — ainsi un
appelant signale la défaillance sans relire la trame. Il n’y a pas de
variante fourre-tout `InvalidFrame` ni de `IntegerOverflow`.

Le décodeur est sûr pour les données binaires : `BulkString` détient `List<Byte>` et
préserve les charges utiles non UTF-8 octet pour octet. La conversion UTF-8 intervient à
la frontière de commande de la couche supérieure.

## `RedisClient` {#redisclient}

```verum
public type RedisConfig is {
    address:            Text,               // "host:port", un seul champ
    username:           Maybe<Text>,
    password:           Maybe<Text>,
    db:                 Int { >= 0, <= 15 },
    pool_size:          Int { >= 1, <= 1024 },
    command_timeout_ms: Int { >= 1 },
    connect_timeout_ms: Int { >= 1 },
    tls:                Bool,
    cluster_mode:       Bool,
    max_redirects:      Int { >= 1, <= 32 },
    client_name:        Maybe<Text>,
};

public async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError> using [Logger];
public async fn connect_url(url: &Text) -> Result<RedisClient, RedisError> using [Logger];
public fn redis_config_default() -> RedisConfig;
```

`connect_timeout_ms` fournit un unique budget de connexion sur l’ensemble des points de terminaison
résolus. `command_timeout_ms` définit individuellement les délais d’expiration en lecture et en écriture
de la socket bloquante. Un pipeline peut s’étendre sur plusieurs lectures.

Utilisez `redis://` pour le transport TCP. Une URL `rediss://` ou `tls = true`
renvoie une erreur réseau avant que le client n’ouvre de socket ou ne transmette
d’identifiants. Le client négocie RESP3 avec `HELLO 3`. Un serveur signalant
que `HELLO` est une commande inconnue déclenche l’authentification RESP2. Un
refus d’authentification est renvoyé à l’appelant.

Lorsque `cluster_mode` est activé, `exec` signale une réponse `MOVED` ou `ASK` du serveur
sous la forme `RedisError.Backend`. L’appelant décide s’il doit la suivre.
Un `RedisError.RedirectLoop` transporte le compteur public `hops`. Un
`RedisError.TypeMismatch` transporte les noms de types publics `expected` et `found`.
La configuration par défaut se connecte à `127.0.0.1:6379`, sélectionne la base de données
0 et autorise 16 commandes concurrentes. Les deux paramètres de délai d’expiration valent par défaut
5000 millisecondes.

## Surface d’exécution des commandes {#command-execution-surface}

| Fonction | Rôle |
|---|---|
| `exec(client, args)` | Arguments textuels et une réponse `RespValue` décodée |
| `exec_bytes(client, args)` | Arguments binaires sous forme de `List<List<Byte>>` et une réponse `RespValue` décodée |
| `exec_pipeline(client, batches)` | Réponses `List<RespValue>` ordonnées sur une même connexion du pool |

Les enveloppes typées de `commands.vr` constituent le point d’entrée
recommandé — elles encapsulent le formatage des arguments et l’analyse des réponses pour
l’ensemble de commandes courant (`GET`, `SET`, `INCR`, `LPUSH`, `ZADD`,
etc.). Ne descendez vers `exec` brut que lorsque vous avez besoin d’une commande pas
encore enveloppée ou d’une forme de réponse non standard.

## Flux (file d’événements) {#streams-event-queue}

```verum
public type StreamEntry is { id: Text, fields: List<(Text, List<Byte>)> };
```

| fonction | paramètres | retour |
|---|---|---|
| `xadd` | `client, key, entry` | `Result<Text, RedisError>` |
| `xrange` | `client, key, start, end` | `Result<List<StreamEntry>, RedisError>` |
| `xread` | `client, keys, last_ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xreadgroup` | `client, group, consumer, keys, ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xack` | `client, key, group, ids` | `Result<Int, RedisError>` |
| `xgroup_create` | `client, key, group, start_id, mkstream` | `Result<(), RedisError>` |


La sémantique des flux correspond à Redis 5+ : journal en ajout seul indexé par flux,
acquittement par groupe de consommateurs, option `MKSTREAM` lors de la première
création de groupe. Les appels typés `xread` / `xreadgroup` bloquent sur la
socket sous-jacente jusqu’à une réponse ou expiration du délai de socket. Les appelants attendent le résultat avec `await`.

## Pub/Sub {#pub-sub}

```verum
// Un type somme, pas un enregistrement : le flux transporte les acquittements
// d’abonnement/désabonnement aux côtés des charges utiles, et un consommateur doit
// filtrer par correspondance sur ce qu’il a reçu.
public type PubSubMessage is
    | Message  { channel: Text, payload: List<Byte> }
    | PMessage { pattern: Text, channel: Text, payload: List<Byte> }
    | Subscribed    { channel: Text, total_subscriptions: Int }
    | Unsubscribed  { channel: Text, total_subscriptions: Int }
    | PSubscribed   { pattern: Text, total_subscriptions: Int }
    | PUnsubscribed { pattern: Text, total_subscriptions: Int };

public async fn publish(
    client:  &RedisClient,
    channel: &Text,
    payload: &[Byte],
) -> Result<Int, RedisError>;
```

L’abonnement consomme depuis `RedisClient` via une connexion dédiée
(séparée du pool de commandes — la sémantique pub/sub de Redis exige que
la connexion reste en mode abonnement jusqu’à UNSUBSCRIBE).

## Transactions {#transactions}

`MULTI` / `EXEC` via `transaction.run_simple`, réexporté depuis
`core.redis` sous le nom **`transaction_run`** — cet alias est ce que voit un
`mount core.redis.{...}`. Il renvoie un `TxResult`. Pour la concurrence
optimiste (CAS basé sur WATCH), descendez vers `exec` brut et orchestrez
manuellement — aucune enveloppe typée n’existe.

## Scripts (Lua) {#scripting-lua}

```verum
// Les cinq fonctions sont `async`.
public async fn script_load(client, source) -> Result<Text, RedisError>;
public async fn eval(client, source, keys, args) -> Result<RespValue, RedisError>;
public async fn evalsha(client, sha1, keys, args) -> Result<RespValue, RedisError>;
public async fn script_exists(client, sha: &Text) -> Result<Bool, RedisError>;
public async fn script_flush(client) -> Result<(), RedisError>;
```

Aller-retour standard SCRIPT LOAD / EVALSHA ; le SHA du script est
renvoyé par `script_load` et consommé par `evalsha` pour le
chemin rapide optimisé.

## Statut {#status}

| Fichier | Statut |
|---|---|
| `protocol.vr` | **regression-only** — cadrage RESP2 + RESP3 complet — [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) |
| `client.vr` | Transport TCP, commandes en pool et pipelines |
| `commands.vr` | **undocumented** — commandes courantes enveloppées ; cas rares à venir — pas encore de suite de conformité |
| `pubsub.vr` | **unverified** — publication + boucles d’abonnement — [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) |
| `transaction.vr` | **unverified** — MULTI/EXEC enveloppés ; CAS basé sur WATCH à venir — [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) |
| `stream.vr` | **unverified** — surface complète XADD/XREAD/XREADGROUP/XACK — [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) |
| `script.vr` | **undocumented** — surface complète SCRIPT LOAD/EVAL/EVALSHA — pas encore de suite de conformité |

## Intégration avec `core.cache` {#integration-with-core-cache}

`core.cache.adapters.redis` est l’adaptateur de cache abstrait qui
réexpose un sous-ensemble de `core.redis` via le protocole
`CacheBackend`. Même discipline de composition que pour tout autre adaptateur —
délègue à `core.redis` pour les aspects de niveau protocole, et n’expose
vers le haut que des méthodes conformes à `CacheBackend`.
