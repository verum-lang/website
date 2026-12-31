---
sidebar_position: 22
title: redis
description: "Cliente Redis multipropósito en Ring 5 — códec RESP2/RESP3, cliente TCP con pool y constructores fluidos RedisConfig, 46 comandos tipados, Streams, publicación Pub/Sub, transacciones MULTI/EXEC y scripting Lua."
status: partial
status_detail: "La codificación y decodificación en cable RESP2/RESP3 en las 16 variantes de RespValue, junto con los tipos PubSubMessage, StreamEntry y TxResult, están cubiertas bajo el intérprete en core-tests/redis/{protocol,codec,pubsub,stream,transaction}; la integración con servidor TCP en vivo y la paridad AOT nativa siguen en seguimiento."
locale: "es"
canonicalId: "stdlib/redis"
canonicalSha256: "2fd21eed29dcb8e6"
slug: "/es/docs/stdlib/redis"
---

# `core.redis` — Cliente Redis multipropósito {#core-redis-multi-purpose-redis-client}

`core.redis` es un cliente Redis multipropósito en **Ring 5 (domain)** que habla RESP3 (con respaldo automático a RESP2) sobre TCP (`core.net.tcp`). Combina un grupo de conexiones acotado por semáforo con envoltorios tipados para cadenas, claves/TTL, listas, hashes, conjuntos, conjuntos ordenados, flujos (*streams*), publicación pub/sub, transacciones `MULTI`/`EXEC` en tubería (*pipelined*) y scripting Lua del lado del servidor.

## Cómo elegir una API de Redis {#choosing-a-redis-api}

| Necesidad | Usar | Módulo |
| --- | --- | --- |
| Caché clave/valor agnóstica del backend con TTL y contadores | [`core.cache`](/es/docs/stdlib/cache) (`RedisCacheAdapter`) | `core.cache` |
| Configuración TCP con pool, `HELLO 3` / respaldo a RESP2, `exec` / `exec_bytes` sin procesar y lotes en tubería (*pipelined*) | `RedisConfig`, `connect` / `connect_url`, `exec_pipeline` | `core.redis.client` |
| Cadenas tipadas, claves/TTL, listas, hashes, conjuntos, conjuntos ordenados y administración del servidor (46 envoltorios) | `get_text`, `set_ex`, `incr`, `hset`, `zadd`, `scan`, etc. | `core.redis.commands` |
| Registros de eventos de solo adición (*append-only*), grupos de consumidores y acuses de recibo | `StreamEntry`, `xadd`, `xread`, `xreadgroup`, `xack`, `xgroup_create` | `core.redis.stream` |
| Bloques atómicos `MULTI`/`EXEC`, publicación Pub/Sub o scripts Lua del lado del servidor | `transaction_run`, `publish`, `script_load`, `eval`, `evalsha` | `core.redis.transaction` / `pubsub` / `script` |
| Entramado y decodificación de cable RESP2/RESP3 directamente sin un socket activo | `RespValue`, `encode`, `encode_command`, `Cursor`, `decode` | `core.redis.protocol` |

## Inicio rápido {#quick-start}

### Configuración pura de cliente y codificador RESP3 (ejecutable sin un servidor) {#pure-redis-config-and-resp3}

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

### Contador asíncrono y pipeline sobre un servidor Redis en vivo {#async-counter-and-pipeline}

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

    // Enviar múltiples comandos en un solo viaje de ida y vuelta sobre una conexión del pool.
    let batch: List<List<Text>> = [
        ["INCRBY", "quota:1", "5"],
        ["TTL", "session:1"],
    ];
    let _replies = exec_pipeline(&client, &batch).await?;
    cmd.incr(&client, &"quota:1").await
}
```

## Estructura de módulos {#module-layout}

| Módulo | Contenido |
| --- | --- |
| `core.redis` | Reexportaciones raíz: `RedisClient`, `RedisConfig`, `RedisError`, `redis_config_default`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`, `RespValue`, `RespError`, `PubSubMessage`, `publish`, `TxResult`, `transaction_run`, `StreamEntry`, `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`, `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |
| `core.redis.protocol` | Códec de cable RESP2/RESP3: `RespValue`, `RespError`, `encode`, `encode_command`, `encode_command_text`, `Cursor`, `cursor_new`, `decode`. |
| `core.redis.client` | Cliente TCP con pool, `RedisConfig` + constructores fluidos, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`. |
| `core.redis.commands` | 46 envoltorios de comandos `async` tipados para cadenas, claves/TTL, listas, hashes, conjuntos, conjuntos ordenados y administración del servidor. |
| `core.redis.stream` | `StreamEntry` (con accesores `id()` / `fields()`), `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`. |
| `core.redis.pubsub` | ADT `PubSubMessage` y `publish`. |
| `core.redis.transaction` | `TxResult` y `run_simple` (reexportado en la raíz como `transaction_run`). |
| `core.redis.script` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |

## Configuración del cliente y grupo de conexiones {#client-configuration-and-connection-pool}

`RedisConfig` almacena todos los campos de forma privada y deriva `Clone` y `Debug`. Parte de `redis_config_default()` (que conecta a `127.0.0.1:6379`, base de datos `0`, `pool_size = 16`, `command_timeout_ms = 5_000`, `connect_timeout_ms = 5_000`, `tls = false`, `cluster_mode = false`, `max_redirects = 6`) y encadena los constructores fluidos `with_*`:

| Constructor / Método | Signatura | Notas |
| --- | --- | --- |
| `redis_config_default` | `fn redis_config_default() -> RedisConfig` | Configuración canónica predeterminada de un solo nodo. |
| `with_address` | `fn with_address(mut self, address: Text) -> RedisConfig` | Establece el punto final `"host:port"`. |
| `with_username` | `fn with_username(mut self, username: Text) -> RedisConfig` | Nombre de usuario ACL opcional para Redis 6+. |
| `with_password` | `fn with_password(mut self, password: Text) -> RedisConfig` | Contraseña `AUTH` opcional. |
| `with_db` | `fn with_db(mut self, db: Int { >= 0, <= 15 }) -> RedisConfig` | Base de datos lógica seleccionada mediante `SELECT` tras el saludo. |
| `with_pool_size` | `fn with_pool_size(mut self, pool_size: Int { >= 1, <= 1024 }) -> RedisConfig` | Máximo de comandos/tuberías concurrentes (permisos del semáforo). |
| `with_command_timeout_ms` | `fn with_command_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Tiempo de espera de lectura y escritura por socket en milisegundos. |
| `with_connect_timeout_ms` | `fn with_connect_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Presupuesto de tiempo de espera de conexión TCP en milisegundos. |
| `with_tls` | `fn with_tls(mut self, enabled: Bool) -> RedisConfig` | Actualmente se rechaza con `RedisError.Network` antes de abrir un socket (el transporte TLS aún no está conectado). |
| `with_cluster_mode` | `fn with_cluster_mode(mut self, enabled: Bool) -> RedisConfig` | Expone las respuestas `MOVED` / `ASK` como `RedisError.Backend` para que las maneje el invocador. |
| `with_client_name` | `fn with_client_name(mut self, name: Text) -> RedisConfig` | Nombre de cliente enviado con `HELLO 3 ... SETNAME`. |
| `address` | `fn address(&self) -> &Text` | Toma prestada la cadena `"host:port"` configurada. |

### Conexión y ejecución de bajo nivel {#connecting-and-low-level-execution}

| Función | Signatura | Comportamiento |
| --- | --- | --- |
| `connect` | `async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>` | Abre una conexión TCP inicial, negocia `HELLO 3` (recurriendo a `AUTH` de RESP2 si `HELLO` es desconocido), selecciona `db` si no es cero e inicializa el pool LIFO. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>` | Analiza `redis://[user[:pass]@]host:port[/db]` (`db` en `0..=15`). `rediss://` activa `tls = true` y falla con `RedisError.Network` antes de conectar. |
| `exec` | `async fn exec(client: &RedisClient, args: &[Text]) -> Result<RespValue, RedisError>` | Ejecuta un comando con argumentos de texto sobre una conexión del pool. |
| `exec_bytes` | `async fn exec_bytes(client: &RedisClient, args: &List<List<Byte>>) -> Result<RespValue, RedisError>` | Ejecución de un solo comando segura para datos binarios. |
| `exec_pipeline` | `async fn exec_pipeline(client: &RedisClient, commands: &List<List<Text>>) -> Result<List<RespValue>, RedisError>` | Escribe todos los `commands` y lee todas las respuestas en orden sobre una conexión del pool. |

Cada llamada a `exec`, `exec_bytes` o `exec_pipeline` adquiere un permiso del semáforo durante todo su viaje de ida y vuelta; ante un fallo de E/S de socket o decodificación, la conexión se descarta en lugar de devolverse al pool y se libera su permiso.

### `RedisError` {#rediserror}

`RedisError` implementa `Display`, `Debug`, `Clone`, `PartialEq` y `Eq`: `NotFound(Text)`, `Network(Text)`, `Auth(Text)`, `InvalidReply(Text)`, `TypeMismatch { public expected: Text, public found: Text }`, `RedirectLoop { public hops: Int }` y `Backend(Text)`.

## Comandos tipados (`core.redis.commands`) {#typed-commands-core-redis-commands}

Las 46 funciones de comandos en `core.redis.commands` son `pub async fn` que reciben `client: &RedisClient` como primer parámetro y devuelven `Result<T, RedisError>`. Las mutaciones seguras para datos binarios reciben `&[Byte]`, `&[List<Byte>]` o `&[(Text, List<Byte>)]` (para `mset`) y se enrutan a través de `exec_bytes`.

### Cadenas (16 funciones) {#strings-16-functions}

| Función | Parámetros (después de `client`) | Retorno `T` |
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

### Claves y TTL (9 funciones) {#keys-and-ttl-9-functions}

| Función | Parámetros (después de `client`) | Retorno `T` |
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

### Listas (6 funciones) {#lists-6-functions}

| Función | Parámetros (después de `client`) | Retorno `T` |
| --- | --- | --- |
| `lpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `rpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `lpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `rpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `lrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `llen` | `key: &Text` | `Int` |

### Hashes (5 funciones) {#hashes-5-functions}

| Función | Parámetros (después de `client`) | Retorno `T` |
| --- | --- | --- |
| `hset` | `key: &Text, field: &Text, value: &[Byte]` | `Int` |
| `hget` | `key: &Text, field: &Text` | `Maybe<List<Byte>>` |
| `hdel` | `key: &Text, fields: &[Text]` | `Int` |
| `hgetall` | `key: &Text` | `Map<Text, List<Byte>>` |
| `hincr_by` | `key: &Text, field: &Text, delta: Int` | `Int` |

### Conjuntos (4 funciones) {#sets-4-functions}

| Función | Parámetros (después de `client`) | Retorno `T` |
| --- | --- | --- |
| `sadd` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `srem` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `smembers` | `key: &Text` | `List<List<Byte>>` |
| `sismember` | `key: &Text, member: &[Byte]` | `Bool` |

### Conjuntos ordenados (3 funciones) {#sorted-sets-3-functions}

| Función | Parámetros (después de `client`) | Retorno `T` |
| --- | --- | --- |
| `zadd` | `key: &Text, member: &[Byte], score: Float` | `Int` |
| `zrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `zscore` | `key: &Text, member: &[Byte]` | `Maybe<Float>` |

### Servidor y administración (3 funciones) {#server-and-admin-3-functions}

| Función | Parámetros (después de `client`) | Retorno `T` |
| --- | --- | --- |
| `ping` | *(ninguno)* | `()` |
| `flushdb` | *(ninguno)* | `()` |
| `dbsize` | *(ninguno)* | `Int` |

## Redis Streams (`core.redis.stream`) {#redis-streams-core-redis-stream}

`StreamEntry` deriva `Eq`, `Clone` y `Debug`, declara campos públicos `id: Text` y `fields: List<(Text, List<Byte>)>`, y también expone accesores de solo lectura:

- `entry.id(&self) -> &Text` — ID de flujo asignado por el servidor (por ejemplo `"1700000000000-0"`).
- `entry.fields(&self) -> &List<(Text, List<Byte>)>` — pares campo/valor en orden de inserción.

| Función | Signatura exacta | Descripción |
| --- | --- | --- |
| `xadd` | `async fn xadd(client: &RedisClient, stream: &Text, id: &Text, fields: &[(Text, List<Byte>)]) -> Result<Text, RedisError>` | Añade una entrada; pasa `id = &"*"` para IDs asignados por el servidor. |
| `xrange` | `async fn xrange(client: &RedisClient, stream: &Text, start: &Text, end: &Text, count: Maybe<Int>) -> Result<List<StreamEntry>, RedisError>` | Lee entradas históricas entre `start` y `end` (por ejemplo de `"-"` a `"+"`). |
| `xread` | `async fn xread(client: &RedisClient, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Lee uno o más pares `(stream_name, last_id)`; devuelve una lista vacía en tiempo agotado o respuesta nula. |
| `xgroup_create` | `async fn xgroup_create(client: &RedisClient, stream: &Text, group: &Text, start_id: &Text, mkstream: Bool) -> Result<(), RedisError>` | Crea un grupo de consumidores, creando opcionalmente el flujo (`MKSTREAM`). |
| `xreadgroup` | `async fn xreadgroup(client: &RedisClient, group: &Text, consumer: &Text, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Consume entradas `(stream_name, id_or_">")` como `consumer` en `group`. |
| `xack` | `async fn xack(client: &RedisClient, stream: &Text, group: &Text, ids: &[Text]) -> Result<Int, RedisError>` | Confirma los IDs de entradas procesadas; devuelve el conteo confirmado. |

### Ejemplo de grupo de consumidores de Streams {#streams-consumer-group-example}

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

`core.redis.pubsub` define el tipo suma `PubSubMessage` y la función `publish`:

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

`publish` envía un comando `PUBLISH` seguro para datos binarios y devuelve el número de suscriptores que recibieron el mensaje.

:::warning{title="Solo publicador — sin bucle de suscriptor"}
`core.redis.pubsub` actualmente solo expone `publish` y el tipo `PubSubMessage`. No está implementado un bucle `Subscriber` / `SUBSCRIBE` / `PSUBSCRIBE` con conexión dedicada, y el `RedisClient` con pool omite las tramas `RespValue.Push(_)` fuera de banda durante las lecturas normales de petición/respuesta.
:::

## Transacciones (`core.redis.transaction`) {#transactions-core-redis-transaction}

`run_simple` — reexportado desde `core.redis` como **`transaction_run`** — envía `WATCH` opcional, `MULTI`, todos los comandos encolados y `EXEC` como un único lote en tubería sobre una conexión del pool:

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

`TxResult` implementa `Clone`, `Debug`, `PartialEq` y `Eq`. Dado que `run_simple` envía en tubería `WATCH`, `MULTI`, comandos y `EXEC` juntos, no permite leer valores intermedios entre `WATCH` y `MULTI`. Para bucles interactivos de comparación e intercambio (*compare-and-swap*), usa scripting Lua (`eval` / `evalsha`) para lograr atomicidad en un solo viaje de ida y vuelta.

## Scripting Lua (`core.redis.script`) {#lua-scripting-core-redis-script}

Los cinco auxiliares son `async` y se reexportan en `core.redis`:

| Función | Signatura exacta | Descripción |
| --- | --- | --- |
| `script_load` | `async fn script_load(client: &RedisClient, source: &Text) -> Result<Text, RedisError>` | Carga un script Lua en la caché del servidor y devuelve su resumen SHA-1 en hexadecimal. |
| `eval` | `async fn eval(client: &RedisClient, source: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Evalúa `source` en el servidor con `KEYS` y `ARGV` seguro para datos binarios. |
| `evalsha` | `async fn evalsha(client: &RedisClient, sha: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Ejecuta un script cargado previamente mediante su resumen SHA-1. |
| `script_exists` | `async fn script_exists(client: &RedisClient, sha: &Text) -> Result<Bool, RedisError>` | Comprueba si `sha` está almacenado en la caché del servidor. |
| `script_flush` | `async fn script_flush(client: &RedisClient) -> Result<(), RedisError>` | Limpia la caché de scripts del lado del servidor. |

## Códec de cable RESP2 / RESP3 (`core.redis.protocol`) {#resp2-resp3-wire-codec-core-redis-protocol}

`core.redis.protocol` modela las 16 formas de trama RESP2/RESP3 como `RespValue` (`@derive(PartialEq, Clone, Debug)`): `SimpleString(Text)`, `Error_(Text)`, `Integer(Int)`, `BulkString(List<Byte>)`, `NullBulk`, `NullArray`, `Array(List<RespValue>)`, `Boolean(Bool)`, `Double(Float)`, `BigNumber(Text)`, `BulkError { public code: Text, public message: Text }`, `VerbatimString { public format: Text, public content: Text }`, `MapValue(List<(RespValue, RespValue)>)`, `SetValue(List<RespValue>)`, `Push(List<RespValue>)` y `Nil_`.

`Error_` y `Nil_` llevan guiones bajos finales para evitar colisiones con el preludio. `NullBulk` (`$-1\r\n`), `NullArray` (`*-1\r\n`) y `Nil_` (`_\r\n`) permanecen distintos de `BulkString` / `Array` vacíos.

- **Codificación:** `encode(&RespValue) -> List<Byte>`, `encode_command(&List<List<Byte>>) -> List<Byte>`, `encode_command_text(&[Text]) -> List<Byte>`.
- **Decodificación:** `cursor_new(bytes: List<Byte>) -> Cursor` (`Cursor` deriva `Clone` y `Debug`), `decode(&Cursor) -> Result<(RespValue, Cursor), RespError>`, y `Cursor.remaining_bytes(&self) -> List<Byte>`. Limita la profundidad de anidamiento a 64 y las cadenas masivas (*bulk strings*) a 512 MiB.
- **`RespError` (8 variantes, `Display`, `Debug`, `Clone`, `PartialEq`, `Eq`):** `UnexpectedEof`, `InvalidPrefix(Byte)`, `InvalidUtf8(Text)`, `InvalidInteger(Text)`, `InvalidBulkLength(Int)`, `InvalidArrayLength(Int)`, `TooDeep { depth: Int, limit: Int }`, `TooLarge { size: Int, limit: Int }`.

## Estado {#status}

| Archivo | Estado | Notas |
| --- | --- | --- |
| `protocol.vr` | **partial** | [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) y [core-tests/redis/codec](https://github.com/verum-lang/verum/tree/main/core-tests/redis/codec) — viajes completos de ida y vuelta de codificación/decodificación de las 16 variantes RESP2/RESP3, codificación de comandos, `Cursor` en tubería y `RespError` cubiertos bajo el intérprete. |
| `client.vr` | **undocumented** | Transporte TCP, saludo RESP3/RESP2, grupo de conexiones LIFO acotado por semáforo y envío en tubería (*pipelining*). |
| `commands.vr` | **undocumented** | 46 envoltorios de comandos tipados para cadenas, claves, listas, hashes, conjuntos, conjuntos ordenados y administración del servidor. |
| `pubsub.vr` | **partial** | [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) — variantes de `PubSubMessage` y superficie de `publish` cubiertas bajo el intérprete. |
| `transaction.vr` | **partial** | [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) — `TxResult` y superficie de `run_simple` en tubería (`transaction_run`) cubiertas bajo el intérprete. |
| `stream.vr` | **partial** | [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) — accesores de `StreamEntry` y superficie de comandos de flujos cubiertos bajo el intérprete. |
| `script.vr` | **undocumented** | `script_load`, `eval`, `evalsha`, `script_exists` y `script_flush`. |

## Véase también {#see-also}

- [`core.cache`](/es/docs/stdlib/cache) — abstracción `CacheBackend` y `RedisCacheAdapter`.
- [`core.net`](/es/docs/stdlib/net) — transporte `TcpStream` subyacente a `RedisClient`.
- [`core.sync`](/es/docs/stdlib/sync) — primitivas `RwLock` y `Semaphore` que respaldan el grupo de conexiones.
- [`core.async`](/es/docs/stdlib/async) — modelo de tiempo de ejecución asíncrono.
