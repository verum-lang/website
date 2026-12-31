---
sidebar_position: 22
title: redis
description: "Client Redis polyvalent à l’anneau 5 — codec RESP2/RESP3, client TCP en pool avec constructeurs fluides RedisConfig, 46 commandes typées, Streams, publication Pub/Sub, transactions MULTI/EXEC et scripts Lua."
status: partial
status_detail: "L'encodage et le décodage filaires RESP2/RESP3 sur les 16 variantes de RespValue ainsi que les types PubSubMessage, StreamEntry et TxResult sont couverts sous l'interpréteur dans core-tests/redis/{protocol,codec,pubsub,stream,transaction} ; l'intégration avec un serveur TCP réel et la parité AOT native restent suivies."
locale: "fr"
canonicalId: "stdlib/redis"
canonicalSha256: "2fd21eed29dcb8e6"
slug: "/fr/docs/stdlib/redis"
---

# `core.redis` — Client Redis polyvalent {#core-redis-multi-purpose-redis-client}

`core.redis` est un client Redis polyvalent à l’**Anneau 5 (domaine)** parlant RESP3 (avec repli automatique sur RESP2) sur TCP (`core.net.tcp`). Il associe un pool de connexions borné par sémaphore à des enveloppes typées pour les chaînes, les clés/TTL, les listes, les tables de hachage, les ensembles, les ensembles triés, les flux (Streams), la publication Pub/Sub, les transactions `MULTI`/`EXEC` en pipeline et l’exécution de scripts Lua côté serveur.

## Choisir une API Redis {#choosing-a-redis-api}

| Besoin | Utiliser | Module |
| --- | --- | --- |
| Cache clé-valeur indépendant du backend avec TTL et compteurs | [`core.cache`](/fr/docs/stdlib/cache) (`RedisCacheAdapter`) | `core.cache` |
| Configuration TCP en pool, `HELLO 3` / repli RESP2, `exec` / `exec_bytes` bruts et lots en pipeline | `RedisConfig`, `connect` / `connect_url`, `exec_pipeline` | `core.redis.client` |
| Chaînes typées, clés/TTL, listes, tables de hachage, ensembles, ensembles triés et administration serveur (46 enveloppes) | `get_text`, `set_ex`, `incr`, `hset`, `zadd`, `scan`, etc. | `core.redis.commands` |
| Journaux d’événements en ajout seul, groupes de consommateurs et accusés de réception | `StreamEntry`, `xadd`, `xread`, `xreadgroup`, `xack`, `xgroup_create` | `core.redis.stream` |
| Blocs atomiques `MULTI`/`EXEC`, publication Pub/Sub ou scripts Lua côté serveur | `transaction_run`, `publish`, `script_load`, `eval`, `evalsha` | `core.redis.transaction` / `pubsub` / `script` |
| Encadrement et décodage filaires directs RESP2/RESP3 sans socket active | `RespValue`, `encode`, `encode_command`, `Cursor`, `decode` | `core.redis.protocol` |

## Prise en main rapide {#quick-start}

### Configuration client pure et encodeur RESP3 (exécutables sans serveur) {#pure-redis-config-and-resp3}

```verum
mount core.redis.{redis_config_default};
mount core.redis.protocol.{RespValue, encode};

fn main() {
    let cfg = redis_config_default()
        .with_address("127.0.0.1:6379")
        .with_db(2)
        .with_pool_size(16)
        .with_client_name("orders-worker");
    assert_eq(*cfg.address(), "127.0.0.1:6379");

    let wire = encode(&RespValue.SimpleString("PONG"));
    assert_eq(wire.len(), 7);
    print(f"redis ok: addr={cfg.address()}, pong={wire.len()}B\n");
}
```

### Compteur asynchrone et pipeline sur un serveur Redis actif {#async-counter-and-pipeline}

```verum
mount core.redis.{
    RedisConfig, RedisError, connect, exec_pipeline, redis_config_default,
};
mount core.redis.commands as cmd;

async fn counter_and_pipeline() -> Result<Int, RedisError> {
    let cfg: RedisConfig = redis_config_default()
        .with_address("127.0.0.1:6379")
        .with_db(0)
        .with_pool_size(16)
        .with_client_name("orders-worker");

    let client = connect(cfg).await?;
    cmd.ping(&client).await?;

    cmd.set_ex(&client, &"session:1", "ready".as_bytes(), 60).await?;
    let val = cmd.get_text(&client, &"session:1").await?;
    assert_eq(val, Maybe.Some("ready"));

    // Envoi de plusieurs commandes en un seul aller-retour sur une connexion du pool.
    let batch: List<List<Text>> = [
        ["INCRBY", "quota:1", "5"],
        ["TTL", "session:1"],
    ];
    let _replies = exec_pipeline(&client, &batch).await?;
    cmd.incr(&client, &"quota:1").await
}
```

## Organisation des modules {#module-layout}

| Module | Contenu |
| --- | --- |
| `core.redis` | Réexportations racine : `RedisClient`, `RedisConfig`, `RedisError`, `redis_config_default`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`, `RespValue`, `RespError`, `PubSubMessage`, `publish`, `TxResult`, `transaction_run`, `StreamEntry`, `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`, `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |
| `core.redis.protocol` | Codec filaire RESP2/RESP3 : `RespValue`, `RespError`, `encode`, `encode_command`, `encode_command_text`, `Cursor`, `cursor_new`, `decode`. |
| `core.redis.client` | Client TCP en pool, `RedisConfig` + constructeurs fluides, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`. |
| `core.redis.commands` | 46 enveloppes de commandes `async` typées couvrant chaînes, clés/TTL, listes, tables de hachage, ensembles, ensembles triés et administration serveur. |
| `core.redis.stream` | `StreamEntry` (avec accesseurs `id()` / `fields()`), `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`. |
| `core.redis.pubsub` | Type algébrique `PubSubMessage` et `publish`. |
| `core.redis.transaction` | `TxResult` et `run_simple` (réexporté à la racine sous `transaction_run`). |
| `core.redis.script` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |

## Configuration du client et pool de connexions {#client-configuration-and-connection-pool}

`RedisConfig` stocke tous ses champs de manière privée et dérive `Clone` et `Debug`. Partez de `redis_config_default()` (connexion à `127.0.0.1:6379`, base de données `0`, `pool_size = 16`, `command_timeout_ms = 5_000`, `connect_timeout_ms = 5_000`, `tls = false`, `cluster_mode = false`, `max_redirects = 6`) et chaînez les constructeurs fluides `with_*` :

| Constructeur / Méthode | Signature | Notes |
| --- | --- | --- |
| `redis_config_default` | `fn redis_config_default() -> RedisConfig` | Configuration canonique par défaut sur nœud unique. |
| `with_address` | `fn with_address(mut self, address: Text) -> RedisConfig` | Définit le point de terminaison `"host:port"`. |
| `with_username` | `fn with_username(mut self, username: Text) -> RedisConfig` | Nom d’utilisateur ACL Redis 6+ optionnel. |
| `with_password` | `fn with_password(mut self, password: Text) -> RedisConfig` | Mot de passe `AUTH` optionnel. |
| `with_db` | `fn with_db(mut self, db: Int { >= 0, <= 15 }) -> RedisConfig` | Base logique sélectionnée via `SELECT` après la poignée de main. |
| `with_pool_size` | `fn with_pool_size(mut self, pool_size: Int { >= 1, <= 1024 }) -> RedisConfig` | Nombre maximal de commandes/pipelines concurrents (permis du sémaphore). |
| `with_command_timeout_ms` | `fn with_command_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Délai d’attente par socket en lecture et écriture en millisecondes. |
| `with_connect_timeout_ms` | `fn with_connect_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Budget de délai de connexion TCP en millisecondes. |
| `with_tls` | `fn with_tls(mut self, enabled: Bool) -> RedisConfig` | Actuellement rejeté avec `RedisError.Network` avant d’ouvrir une socket (le transport TLS n’est pas encore câblé). |
| `with_cluster_mode` | `fn with_cluster_mode(mut self, enabled: Bool) -> RedisConfig` | Remonte les réponses `MOVED` / `ASK` sous forme de `RedisError.Backend` pour gestion par l’appelant. |
| `with_client_name` | `fn with_client_name(mut self, name: Text) -> RedisConfig` | Nom de client envoyé avec `HELLO 3 ... SETNAME`. |
| `address` | `fn address(&self) -> &Text` | Emprunte la chaîne `"host:port"` configurée. |

### Connexion et exécution bas niveau {#connecting-and-low-level-execution}

| Fonction | Signature | Comportement |
| --- | --- | --- |
| `connect` | `async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>` | Ouvre une connexion TCP initiale, négocie `HELLO 3` (se repliant sur `AUTH` RESP2 si `HELLO` est inconnu), sélectionne une base `db` non nulle et initialise le pool LIFO. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>` | Analyse `redis://[user[:pass]@]host:port[/db]` (`db` dans `0..=15`). `rediss://` active `tls = true` et échoue avec `RedisError.Network` avant la connexion. |
| `exec` | `async fn exec(client: &RedisClient, args: &[Text]) -> Result<RespValue, RedisError>` | Exécute une commande à arguments textuels sur une connexion du pool. |
| `exec_bytes` | `async fn exec_bytes(client: &RedisClient, args: &List<List<Byte>>) -> Result<RespValue, RedisError>` | Exécution binaire sûre d’une commande unique. |
| `exec_pipeline` | `async fn exec_pipeline(client: &RedisClient, commands: &List<List<Text>>) -> Result<List<RespValue>, RedisError>` | Écrit toutes les `commands` et lit toutes les réponses dans l’ordre sur une seule connexion du pool. |

Chaque appel à `exec`, `exec_bytes` ou `exec_pipeline` acquiert un permis du sémaphore pour tout son aller-retour ; en cas d’erreur d’E/S sur socket ou de décodage, la connexion est écartée au lieu d’être remise dans le pool et son permis est libéré.

### `RedisError` {#rediserror}

`RedisError` implémente `Display`, `Debug`, `Clone`, `PartialEq` et `Eq` : `NotFound(Text)`, `Network(Text)`, `Auth(Text)`, `InvalidReply(Text)`, `TypeMismatch { public expected: Text, public found: Text }`, `RedirectLoop { public hops: Int }` et `Backend(Text)`.

## Commandes typées (`core.redis.commands`) {#typed-commands-core-redis-commands}

Les 46 fonctions de commande de `core.redis.commands` sont des `pub async fn` prenant `client: &RedisClient` comme premier paramètre et renvoyant `Result<T, RedisError>`. Les mutations sûres en binaire prennent `&[Byte]`, `&[List<Byte>]` ou `&[(Text, List<Byte>)]` (pour `mset`) et passent par `exec_bytes`.

### Chaînes (16 fonctions) {#strings-16-functions}

| Fonction | Paramètres (après `client`) | Type de retour `T` |
| --- | --- | --- |
| `get` | `key: &Text` | `Maybe<List<Byte>>` |
| `get_text` | `key: &Text` | `Maybe<Text>` |
| `set` | `key: &Text, value: &[Byte]` | `()` |
| `set_ex` | `key: &Text, value: &[Byte], ttl_seconds: Int` | `()` |
| `set_px` | `key: &Text, value: &[Byte], ttl_ms: Int` | `()` |
| `set_nx` | `key: &Text, value: &[Byte]` | `Bool` |
| `del` | `keys: &[Text]` | `Int` |
| `exists` | `keys: &[Text]` | `Int` |
| `incr` | `key: &Text` | `Int` |
| `incr_by` | `key: &Text, delta: Int` | `Int` |
| `decr` | `key: &Text` | `Int` |
| `append` | `key: &Text, value: &[Byte]` | `Int` |
| `strlen` | `key: &Text` | `Int` |
| `mget` | `keys: &[Text]` | `List<Maybe<List<Byte>>>` |
| `mset` | `pairs: &[(Text, List<Byte>)]` | `()` |
| `getdel` | `key: &Text` | `Maybe<List<Byte>>` |

### Clés et TTL (9 fonctions) {#keys-and-ttl-9-functions}

| Fonction | Paramètres (après `client`) | Type de retour `T` |
| --- | --- | --- |
| `expire` | `key: &Text, seconds: Int` | `Bool` |
| `pexpire` | `key: &Text, millis: Int` | `Bool` |
| `persist` | `key: &Text` | `Bool` |
| `ttl` | `key: &Text` | `Int` |
| `pttl` | `key: &Text` | `Int` |
| `type_of` | `key: &Text` | `Text` |
| `rename` | `src: &Text, dst: &Text` | `()` |
| `unlink` | `keys: &[Text]` | `Int` |
| `scan` | `cursor: Int, match_pattern: Maybe<&Text>, count: Maybe<Int>` | `(Int, List<Text>)` |

### Listes (6 fonctions) {#lists-6-functions}

| Fonction | Paramètres (après `client`) | Type de retour `T` |
| --- | --- | --- |
| `lpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `rpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `lpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `rpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `lrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `llen` | `key: &Text` | `Int` |

### Tables de hachage (5 fonctions) {#hashes-5-functions}

| Fonction | Paramètres (après `client`) | Type de retour `T` |
| --- | --- | --- |
| `hset` | `key: &Text, field: &Text, value: &[Byte]` | `Int` |
| `hget` | `key: &Text, field: &Text` | `Maybe<List<Byte>>` |
| `hdel` | `key: &Text, fields: &[Text]` | `Int` |
| `hgetall` | `key: &Text` | `Map<Text, List<Byte>>` |
| `hincr_by` | `key: &Text, field: &Text, delta: Int` | `Int` |

### Ensembles (4 fonctions) {#sets-4-functions}

| Fonction | Paramètres (après `client`) | Type de retour `T` |
| --- | --- | --- |
| `sadd` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `srem` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `smembers` | `key: &Text` | `List<List<Byte>>` |
| `sismember` | `key: &Text, member: &[Byte]` | `Bool` |

### Ensembles triés (3 fonctions) {#sorted-sets-3-functions}

| Fonction | Paramètres (après `client`) | Type de retour `T` |
| --- | --- | --- |
| `zadd` | `key: &Text, member: &[Byte], score: Float` | `Int` |
| `zrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `zscore` | `key: &Text, member: &[Byte]` | `Maybe<Float>` |

### Serveur et administration (3 fonctions) {#server-and-admin-3-functions}

| Fonction | Paramètres (après `client`) | Type de retour `T` |
| --- | --- | --- |
| `ping` | *(aucun)* | `()` |
| `flushdb` | *(aucun)* | `()` |
| `dbsize` | *(aucun)* | `Int` |

## Flux Redis (`core.redis.stream`) {#redis-streams-core-redis-stream}

`StreamEntry` dérive `Eq`, `Clone` et `Debug`, déclare les champs publics `id: Text` et `fields: List<(Text, List<Byte>)>`, et expose également des accesseurs en lecture seule :

- `entry.id(&self) -> &Text` — identifiant de flux attribué par le serveur (par exemple `"1700000000000-0"`).
- `entry.fields(&self) -> &List<(Text, List<Byte>)>` — paires champ/valeur dans l’ordre d’insertion.

| Fonction | Signature exacte | Description |
| --- | --- | --- |
| `xadd` | `async fn xadd(client: &RedisClient, stream: &Text, id: &Text, fields: &[(Text, List<Byte>)]) -> Result<Text, RedisError>` | Ajoute une entrée ; passez `id = &"*"` pour des identifiants générés par le serveur. |
| `xrange` | `async fn xrange(client: &RedisClient, stream: &Text, start: &Text, end: &Text, count: Maybe<Int>) -> Result<List<StreamEntry>, RedisError>` | Lit les entrées historiques entre `start` et `end` (par exemple `"-"` à `"+"`). |
| `xread` | `async fn xread(client: &RedisClient, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Lit une ou plusieurs paires `(stream_name, last_id)` ; renvoie une liste vide en cas d’expiration ou de réponse nulle. |
| `xgroup_create` | `async fn xgroup_create(client: &RedisClient, stream: &Text, group: &Text, start_id: &Text, mkstream: Bool) -> Result<(), RedisError>` | Crée un groupe de consommateurs, en créant optionnellement le flux (`MKSTREAM`). |
| `xreadgroup` | `async fn xreadgroup(client: &RedisClient, group: &Text, consumer: &Text, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Consomme des entrées `(stream_name, id_or_">")` en tant que `consumer` dans `group`. |
| `xack` | `async fn xack(client: &RedisClient, stream: &Text, group: &Text, ids: &[Text]) -> Result<Int, RedisError>` | Acquitte les identifiants d’entrées traitées ; renvoie le nombre acquitté. |

### Exemple de groupe de consommateurs sur Streams {#streams-consumer-group-example}

```verum
mount core.redis.{
    RedisClient, RedisError, xack, xadd, xgroup_create, xreadgroup,
};

async fn process_one_event(client: &RedisClient) -> Result<(), RedisError> {
    xgroup_create(client, &"events", &"workers", &"0", true).await?;

    let fields: List<(Text, List<Byte>)> = [
        ("kind", "order.created".as_bytes().to_list()),
        ("order_id", "42".as_bytes().to_list()),
    ];
    let _msg_id = xadd(client, &"events", &"*", fields.as_slice()).await?;

    let streams: List<(Text, Text)> = [("events", ">")];
    let batches = xreadgroup(
        client, &"workers", &"worker-1", streams.as_slice(),
        Maybe.Some(10), Maybe.Some(1000),
    ).await?;

    let mut ack_ids: List<Text> = List.new();
    for (_stream, entries) in batches.iter() {
        for entry in entries.iter() {
            assert(!entry.fields().is_empty());
            ack_ids.push(entry.id().clone());
        }
    }
    let _ = xack(client, &"events", &"workers", ack_ids.as_slice()).await?;
    Result.Ok(())
}
```

## Pub/Sub (`core.redis.pubsub`) {#pub-sub-core-redis-pubsub}

`core.redis.pubsub` définit le type somme `PubSubMessage` et la fonction `publish` :

```verum
@derive(Eq, Clone, Debug)
public type PubSubMessage is
    | Message { public channel: Text, public payload: List<Byte> }
    | PMessage { public pattern: Text, public channel: Text, public payload: List<Byte> }
    | Subscribed { public channel: Text, public total_subscriptions: Int }
    | Unsubscribed { public channel: Text, public total_subscriptions: Int }
    | PSubscribed { public pattern: Text, public total_subscriptions: Int }
    | PUnsubscribed { public pattern: Text, public total_subscriptions: Int };

pub async fn publish(
    client:  &RedisClient,
    channel: &Text,
    payload: &[Byte],
) -> Result<Int, RedisError>;
```

`publish` envoie une commande `PUBLISH` sûre en binaire et renvoie le nombre d’abonnés ayant reçu le message.

:::warning{title="Éditeur uniquement — aucune boucle d’abonné"}
`core.redis.pubsub` n’expose actuellement que `publish` et le type `PubSubMessage`. Une boucle dédiée `Subscriber` / `SUBSCRIBE` / `PSUBSCRIBE` sur connexion dédiée n’est pas implémentée, et le client en pool `RedisClient` ignore les trames hors bande `RespValue.Push(_)` lors des lectures normales requête/réponse.
:::

## Transactions (`core.redis.transaction`) {#transactions-core-redis-transaction}

`run_simple` — réexportée depuis `core.redis` sous le nom **`transaction_run`** — envoie un `WATCH` optionnel, `MULTI`, toutes les commandes mises en file et `EXEC` en un seul lot pipeliné sur une connexion du pool :

```verum
@derive(Clone, Debug)
public type TxResult is
    | Committed(List<RespValue>)
    | Aborted;

pub async fn run_simple(
    client:      &RedisClient,
    watch_keys:  &[Text],
    queued_cmds: &List<List<Text>>,
) -> Result<TxResult, RedisError>;
```

`TxResult` implémente `Clone`, `Debug`, `PartialEq` et `Eq`. Parce que `run_simple` envoie en pipeline `WATCH`, `MULTI`, les commandes et `EXEC`, il ne permet pas de lire des valeurs intermédiaires entre `WATCH` et `MULTI`. Pour les boucles interactives de type compare-and-swap, utilisez les scripts Lua (`eval` / `evalsha`) pour obtenir l’atomicité en un seul aller-retour.

## Scripts Lua (`core.redis.script`) {#lua-scripting-core-redis-script}

Les cinq utilitaires sont `async` et réexportés dans `core.redis` :

| Fonction | Signature exacte | Description |
| --- | --- | --- |
| `script_load` | `async fn script_load(client: &RedisClient, source: &Text) -> Result<Text, RedisError>` | Charge un script Lua dans le cache du serveur et renvoie son condensat hexadécimal SHA-1. |
| `eval` | `async fn eval(client: &RedisClient, source: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Évalue `source` côté serveur avec `KEYS` et des `ARGV` sûrs en binaire. |
| `evalsha` | `async fn evalsha(client: &RedisClient, sha: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Exécute un script préalablement chargé par son condensat SHA-1. |
| `script_exists` | `async fn script_exists(client: &RedisClient, sha: &Text) -> Result<Bool, RedisError>` | Vérifie si `sha` est présent dans le cache du serveur. |
| `script_flush` | `async fn script_flush(client: &RedisClient) -> Result<(), RedisError>` | Vide le cache de scripts côté serveur. |

## Codec filaire RESP2 / RESP3 (`core.redis.protocol`) {#resp2-resp3-wire-codec-core-redis-protocol}

`core.redis.protocol` modélise les 16 formes de trames RESP2/RESP3 via `RespValue` (`@derive(PartialEq, Clone, Debug)`) : `SimpleString(Text)`, `Error_(Text)`, `Integer(Int)`, `BulkString(List<Byte>)`, `NullBulk`, `NullArray`, `Array(List<RespValue>)`, `Boolean(Bool)`, `Double(Float)`, `BigNumber(Text)`, `BulkError { public code: Text, public message: Text }`, `VerbatimString { public format: Text, public content: Text }`, `MapValue(List<(RespValue, RespValue)>)`, `SetValue(List<RespValue>)`, `Push(List<RespValue>)` et `Nil_`.

`Error_` et `Nil_` portent un tiret bas final pour éviter les collisions avec le prélude. `NullBulk` (`$-1\r\n`), `NullArray` (`*-1\r\n`) et `Nil_` (`_\r\n`) restent distincts de `BulkString` / `Array` vides.

- **Encodage :** `encode(&RespValue) -> List<Byte>`, `encode_command(&List<List<Byte>>) -> List<Byte>`, `encode_command_text(&[Text]) -> List<Byte>`.
- **Décodage :** `cursor_new(bytes: List<Byte>) -> Cursor` (`Cursor` dérive `Clone` et `Debug`), `decode(&Cursor) -> Result<(RespValue, Cursor), RespError>`, et `Cursor.remaining_bytes(&self) -> List<Byte>`. Plafonne la profondeur d’imbrication à 64 et les chaînes en bloc à 512 Mio.
- **`RespError` (8 variantes, `Display`, `Debug`, `Clone`, `PartialEq`, `Eq`) :** `UnexpectedEof`, `InvalidPrefix(Byte)`, `InvalidUtf8(Text)`, `InvalidInteger(Text)`, `InvalidBulkLength(Int)`, `InvalidArrayLength(Int)`, `TooDeep { depth: Int, limit: Int }`, `TooLarge { size: Int, limit: Int }`.

## Statut {#status}

| Fichier | Statut | Notes |
| --- | --- | --- |
| `protocol.vr` | **partial** | [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) et [core-tests/redis/codec](https://github.com/verum-lang/verum/tree/main/core-tests/redis/codec) — allers-retours complets d'encodage/décodage des 16 variantes RESP2/RESP3, encodage de commandes, `Cursor` pipeliné et `RespError` couverts sous l'interpréteur. |
| `client.vr` | **undocumented** | Transport TCP, poignée de main RESP3/RESP2, pool de connexions LIFO borné par sémaphore et pipelinage. |
| `commands.vr` | **undocumented** | 46 enveloppes de commandes typées pour chaînes, clés, listes, tables de hachage, ensembles, ensembles triés et administration serveur. |
| `pubsub.vr` | **partial** | [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) — variantes de `PubSubMessage` et surface de `publish` couvertes sous l'interpréteur. |
| `transaction.vr` | **partial** | [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) — `TxResult` et surface de `run_simple` pipeliné (`transaction_run`) couverts sous l'interpréteur. |
| `stream.vr` | **partial** | [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) — accesseurs de `StreamEntry` et surface de commandes de flux couverts sous l'interpréteur. |
| `script.vr` | **undocumented** | `script_load`, `eval`, `evalsha`, `script_exists` et `script_flush`. |

## Voir aussi {#see-also}

- [`core.cache`](/fr/docs/stdlib/cache) — abstraction `CacheBackend` et `RedisCacheAdapter`.
- [`core.net`](/fr/docs/stdlib/net) — transport `TcpStream` sous-jacent à `RedisClient`.
- [`core.sync`](/fr/docs/stdlib/sync) — primitives `RwLock` et `Semaphore` soutenant le pool de connexions.
- [`core.async`](/fr/docs/stdlib/async) — modèle d’exécution asynchrone.
