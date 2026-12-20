---
sidebar_position: 22
title: redis
description: "Subsistema multiusos de Redis — cliente RESP3 + comandos + pub/sub + flujos + transacciones + scripting."
status: regression-only
locale: "es"
canonicalId: "stdlib/redis"
canonicalSha256: "e24d01a0244f8c76"
slug: "/es/docs/stdlib/redis"
---

# `core.redis` — Subsistema multiusos de Redis {#core-redis-multi-purpose-redis-subsystem}

El cliente Redis envía comandos RESP2 y RESP3 sobre TCP. La biblioteca
estándar proporciona ayudantes de comandos para cachés, pub/sub, flujos (*streams*), transacciones
y scripting.

## Composición arquitectónica {#architectural-composition}

El módulo de protocolo codifica comandos y decodifica respuestas. El cliente utiliza
un semáforo para limitar las solicitudes concurrentes y un grupo de conexiones TCP inactivas.
Cada comando o tubería (*pipeline*) retiene un permiso hasta su respuesta final. Un fallo
de lectura, escritura o decodificación en el socket descarta la conexión y libera su permiso.
La siguiente solicitud puede abrir una nueva conexión.

**Se compone sobre** subsistemas inferiores de la stdlib:

| Dependencia | Qué proporciona |
|---|---|
| `core.net.tcp` | Transporte |
| `core.async` | Concurrencia |
| `core.sync.{rwlock, semaphore}` | Primitivas de grupo |

Cero primitivas nuevas de bajo nivel — cada aspecto del protocolo delega
en el subsistema canónico.

## Estructura {#layout}

| Archivo | Qué contiene |
|---|---|
| `protocol.vr` | Entramado RESP2 / RESP3 (`RespValue`, `RespError`, `encode`, `decode`) |
| `client.vr` | `RedisClient`, `RedisConfig`, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline` |
| `commands.vr` | Envoltorios tipados sobre el conjunto común de comandos |
| `pubsub.vr` | `PubSubMessage`, `publish` + bucles de suscriptor |
| `transaction.vr` | `TxResult`, scripting MULTI/EXEC |
| `stream.vr` | `StreamEntry`, `xadd` / `xrange` / `xread` / `xreadgroup` / `xack` / `xgroup_create` |
| `script.vr` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush` |

## Modelo del protocolo RESP {#resp-protocol-model}

```verum
// RESP3, no RESP2: dieciséis ramas, y la nulidad es su propia variante
// en lugar de un `Maybe` dentro de la carga útil.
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
    | Push(List<RespValue>)               // fuera de banda, pub/sub
    | Nil_;

public type RespError is
    | UnexpectedEof
    | InvalidPrefix(Byte)                 // porta el byte infractor
    | InvalidUtf8(Text)
    | InvalidInteger(Text)
    | InvalidBulkLength(Int)
    | InvalidArrayLength(Int)
    | TooDeep  { depth: Int, limit: Int }
    | TooLarge { size: Int, limit: Int };
```

`RespValue` implementa `PartialEq`. Dos respuestas comparan igual cuando sus variantes coinciden y sus cargas útiles comparan igual. Los arreglos, conjuntos y mapas comparan sus entradas almacenadas en orden. Un `Double` con una carga útil NaN compara distinto consigo mismo, incluso dentro de respuestas anidadas.

Dos nombres llevan un guion bajo final — `Error_` y `Nil_` — porque
las formas simples colisionan con el preludio.

La nulidad es una variante, no un `Maybe` en la carga útil: `NullBulk` y
`NullArray` son distintos de un `BulkString` o `Array` vacío, lo cual es
una distinción que Redis hace y `Maybe<List<Byte>>` aplanaría.

Cada error de análisis nombra lo que vio. `InvalidPrefix` porta el byte,
`TooDeep` y `TooLarge` portan tanto el valor como el límite — de modo que un
llamador informa el fallo sin volver a leer la trama. No existe ningún
comodín `InvalidFrame` ni ningún `IntegerOverflow`.

El decodificador es seguro para datos binarios: `BulkString` contiene `List<Byte>` y
conserva cargas útiles no UTF-8 byte a byte. La conversión UTF-8 ocurre en
la frontera de comandos de la capa superior.

## RedisClient {#redisclient}

```verum
public type RedisConfig is {
    address:            Text,               // "host:port", un solo campo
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

`connect_timeout_ms` proporciona un único presupuesto de conexión entre los puntos finales
resueltos. `command_timeout_ms` establece individualmente los tiempos de espera de lectura
y escritura del socket bloqueante. Una tubería puede abarcar varias lecturas.

Usa `redis://` para el transporte TCP. Una URL `rediss://` o `tls = true`
devuelve un error de red antes de que el cliente abra un socket o transmita
credenciales. El cliente negocia RESP3 con `HELLO 3`. Un servidor que informe
que `HELLO` es un comando desconocido activa la autenticación RESP2. Un
rechazo de autenticación se devuelve al llamador.

Con `cluster_mode` activado, `exec` informa una respuesta `MOVED` o `ASK` del servidor
como `RedisError.Backend`. El llamador elige si seguirla.
Un `RedisError.RedirectLoop` porta el recuento público `hops`. Un
`RedisError.TypeMismatch` porta los nombres públicos de tipo `expected` y `found`.
La configuración predeterminada se conecta a `127.0.0.1:6379`, selecciona la base de datos
0 y permite 16 comandos concurrentes. Ambos ajustes de tiempo de espera son por defecto de
5000 milisegundos.

## Superficie de ejecución de comandos {#command-execution-surface}

| Función | Propósito |
|---|---|
| `exec(client, args)` | Argumentos de texto y una respuesta `RespValue` decodificada |
| `exec_bytes(client, args)` | Argumentos binarios como `List<List<Byte>>` y una respuesta `RespValue` decodificada |
| `exec_pipeline(client, batches)` | Respuestas `List<RespValue>` ordenadas en una única conexión del grupo |

Los envoltorios tipados en `commands.vr` son el punto de entrada recomendado:
encapsulan el formateo de argumentos y el análisis de respuestas para
el conjunto común de comandos (`GET`, `SET`, `INCR`, `LPUSH`, `ZADD`,
etc.). Desciende a `exec` sin procesar solo cuando necesites un comando aún
no envuelto o una forma de respuesta no estándar.

## Flujos (cola de eventos) {#streams-event-queue}

```verum
public type StreamEntry is { id: Text, fields: List<(Text, List<Byte>)> };
```

| función | parámetros | devuelve |
|---|---|---|
| `xadd` | `client, key, entry` | `Result<Text, RedisError>` |
| `xrange` | `client, key, start, end` | `Result<List<StreamEntry>, RedisError>` |
| `xread` | `client, keys, last_ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xreadgroup` | `client, group, consumer, keys, ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xack` | `client, key, group, ids` | `Result<Int, RedisError>` |
| `xgroup_create` | `client, key, group, start_id, mkstream` | `Result<(), RedisError>` |


La semántica de flujos coincide con Redis 5+: registro solo de adición con clave por flujo,
confirmación de grupo de consumidores, `MKSTREAM` opcional al crear el primer
grupo. Los métodos tipados `xread` / `xreadgroup` se bloquean en el
socket subyacente hasta una respuesta o tiempo de espera del socket. Los llamadores esperan (`await`) el resultado.

## Pub/Sub {#pub-sub}

```verum
// Una suma, no un registro: el flujo porta confirmaciones de suscripción/desuscripción
// junto con las cargas útiles, y un consumidor debe hacer coincidir
// lo que recibió.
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

La suscripción consume de `RedisClient` a través de una conexión dedicada
(separada del grupo de comandos — la semántica de pub/sub de Redis requiere
que la conexión permanezca en modo de suscripción hasta UNSUBSCRIBE).

## Transacciones {#transactions}

`MULTI` / `EXEC` mediante `transaction.run_simple`, reexportado desde
`core.redis` bajo el nombre **`transaction_run`** — ese alias es lo que ve un
`mount core.redis.{...}`. Devuelve un `TxResult`. Para concurrencia
optimista (CAS basado en WATCH), desciende a `exec` sin procesar y orquesta
manualmente — no existe ningún envoltorio tipado.

## Scripting (Lua) {#scripting-lua}

```verum
// Las cinco son `async`.
public async fn script_load(client, source) -> Result<Text, RedisError>;
public async fn eval(client, source, keys, args) -> Result<RespValue, RedisError>;
public async fn evalsha(client, sha1, keys, args) -> Result<RespValue, RedisError>;
public async fn script_exists(client, sha: &Text) -> Result<Bool, RedisError>;
public async fn script_flush(client) -> Result<(), RedisError>;
```

Ida y vuelta estándar de SCRIPT LOAD / EVALSHA; el SHA del script es
devuelto por `script_load` y consumido por `evalsha` para la
ruta rápida optimizada.

## Estado {#status}

| Archivo | Estado |
|---|---|
| `protocol.vr` | **`regression-only`** — entramado RESP2 + RESP3 completo — [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) |
| `client.vr` | Transporte TCP, comandos agrupados y tuberías |
| `commands.vr` | **`undocumented`** — comandos comunes envueltos; cola larga por definir — sin suite de conformidad todavía |
| `pubsub.vr` | **`unverified`** — publicación + bucles de suscriptor — [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) |
| `transaction.vr` | **`unverified`** — MULTI/EXEC envuelto; CAS basado en WATCH por definir — [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) |
| `stream.vr` | **`unverified`** — superficie completa de XADD/XREAD/XREADGROUP/XACK — [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) |
| `script.vr` | **`undocumented`** — superficie completa de SCRIPT LOAD/EVAL/EVALSHA — sin suite de conformidad todavía |

## Integración con `core.cache` {#integration-with-core-cache}

`core.cache.adapters.redis` es el adaptador de caché abstracta que
reexpone un subconjunto de `core.redis` a través del protocolo `CacheBackend`.
La misma disciplina de composición que cualquier otro adaptador:
delega en `core.redis` para los aspectos a nivel de protocolo y expone
hacia arriba únicamente métodos con forma de `CacheBackend`.
