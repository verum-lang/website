---
sidebar_position: 42
title: "core.database.postgres — controlador PostgreSQL en Verum puro"
description: "Implementación en Verum puro del protocolo de cable v3 de PostgreSQL: sin libpq ni capa intermedia FFI. Transacciones afines, cancelación de consultas, LISTEN/NOTIFY, transmisión COPY, autenticación SCRAM-SHA-256 y protocolo extendido con caché de sentencias preparadas."
status: partial
status_detail: "Ring 5 (domain). La cobertura en el intérprete en core-tests/database/postgres incluye auth/scram, adapter, base_backup, composite_registry, config, connection, copy, error, extended, migrations, notify, pg_prepared_session, pg_stmt_cache, pgoutput, pipeline, pool, async_pool, replication, replication_tracker, row, stmt_cache, transaction, typed_database, typed_row, wire/* y async_{base_backup, connection, copy, listener, pgoutput, pgoutput_buffered, pgoutput_typed, replication, typed_database}; la E/S de red en vivo y la paridad AOT nativa requieren validación por separado."
locale: "es"
canonicalId: "stdlib/database-postgres"
canonicalSha256: "faa7ffa88eddb21f"
slug: "/es/docs/stdlib/database-postgres"
---

# `core.database.postgres` — controlador PostgreSQL en Verum puro {#core-database-postgres-pure-verum-postgresql-driver}

**Ring 5 (`domain`) — Controlador PostgreSQL del protocolo de cable v3 en Verum puro**

`core.database.postgres` — nombre en clave **spindle (backend postgres)** —
es una implementación en Verum puro del protocolo de cable v3 de PostgreSQL.
El codificador y el decodificador del protocolo están escritos en Verum, sin una capa
intermedia FFI hacia `libpq`. Esto no elimina las dependencias del
[entorno de ejecución de red](./net.md) subyacente.

El adaptador implementa los protocolos multi-proveedor definidos en
`core.database.common.protocol` (`Adapter`, `Connection`, `Transaction` afín,
`Pool`, `Row`, `Params`), de modo que el código de los manejadores sea portable entre
los backends de SQLite, Postgres y MySQL; véase la
[tabla de capacidades multi-proveedor](./database#postgres-mysql-parity-surface).

## Cómo elegir una superficie del controlador PostgreSQL {#choosing-a-postgres-driver-surface}

| Necesidad | Usar | Superficie principal |
| --- | --- | --- |
| Consultas síncronas en una sola conexión, autenticación SCRAM y agrupación explícita en pool | `core.database.postgres.{connection, pool}` | `PgConfig`, `connect`, `PgConnection`, `PgPool`, `PgRow` (`Row`), `cancel_running_query` |
| Consultas asíncronas no bloqueantes, pools de conexiones y manejadores tipados de base de datos | `core.database.postgres.{async_connection, async_pool, async_typed_database}` | `AsyncPgConnection`, `AsyncPgPool`, `AsyncPgPoolGuard`, `async_database_from_pool`, `AsyncPgPreparedSession` |
| Transacciones ACID explícitas o acotadas a una retrollamada y puntos de guardado | `core.database.postgres.transaction` | `with_transaction`, `PgTransaction`, `PgTxOpts`, `AsyncPgTxScope`, `savepoint` |
| Sentencias preparadas de alto rendimiento, pipelining en el cliente y `COPY` masivo | `core.database.postgres.{extended, pipeline, copy}` | `PgStmtCache`, `PgPipeline`, `PipelineHandle`, `copy_in`, `copy_out` |
| Notificaciones pub/sub en tiempo real (`LISTEN`/`NOTIFY`), copias de seguridad base y CDC lógico | `core.database.postgres.{notify, async_listener, async_base_backup, replication, pgoutput}` | `NotifyDispatcher`, `AsyncPgListener`, `AsyncBaseBackupSession`, `AsyncPgReplicationConnection`, `decode_pgoutput`, `LsnTracker` |
| Código independiente del proveedor portable entre SQLite, PostgreSQL y MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Inicio rápido {#quick-start}

### Constructor de configuración puro (ejecutable sin servidor de base de datos) {#pure-pg-config}

```verum
mount core.database.postgres.{PgConfig};

fn main() {
    let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
        .with_application_name("verum-app")
        .with_connect_timeout_ms(5000);
    let dev = PgConfig.local_dev();
    let label = cfg.target_label();
    assert(label.contains("localhost"));
    assert(!dev.target_label().is_empty());
    print(f"pg config ok: {label}\n");
}
```

### Conexión y ejecución de una consulta {#connecting-and-querying}

```verum
mount core.database.common.error.DbError;
mount core.database.postgres.{PgConfig, connect};

fn ping_postgres() -> Result<(), DbError> {
    let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
        .with_application_name("verum-app")
        .with_connect_timeout_ms(5000);
    let mut conn = connect(&cfg)?;
    let _ = conn.simple_query(&"SELECT 1")?;
    Result.Ok(())
}
```

## Capas arquitectónicas {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  API PÚBLICA          PgConnection, PgTransaction        │
├─────────────────────────────────────────────────────────────┤
│ L6  SESIÓN               cancel, listen/notify, copy        │
├─────────────────────────────────────────────────────────────┤
│ L5  PROTOCOLO EXTENDIDO  Parse / Bind / Execute / Sync;     │
│                          caché de preparadas por conexión   │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTENTICACIÓN        SCRAM-SHA-256-PLUS, enlace de canal│
├─────────────────────────────────────────────────────────────┤
│ L3  TRAMAS DE CABLE      frontend / backend / tipos de msj. │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  vía core.net.tls                   │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  vía core.net.tcp.TcpStream         │
└─────────────────────────────────────────────────────────────┘
```

## Abrir una conexión {#opening-a-connection}

Las conexiones en texto plano en el intérprete admiten autenticación SCRAM, consultas
preparadas, parámetros binarios y textuales, recuperación tras errores SQL y cierre
explícito. La autenticación rechazada y el rechazo de TLS también liberan sus *sockets* TCP.

La validación en el intérprete cubre la ruta de almacenamiento en PostgreSQL del registro:
escrituras y lecturas entre procesos nuevos, bytes almacenados exactos, reintentos
idénticos, registros en conflicto y escritores concurrentes bajo un rol de publicador
restringido. Esto establece el comportamiento probado del almacenamiento; la publicación
HTTP completa, la recuperación ante fallos y la reutilización sostenida de sesiones en
*pool* siguen requiriendo validación a nivel de aplicación. La publicación en el registro
respaldada por PostgreSQL no está lista para producción.
La compilación nativa aún rechaza lecturas de arreglos empaquetados a través de flujo de control.
Las conexiones TLS requieren una validación independiente de extremo a extremo.

```verum
mount core.database.postgres.{PgConfig, PgConnection, connect};

// `new` recibe posicionalmente los cinco campos de conexión.
let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
    .with_application_name("reports")
    .with_connect_timeout_ms(5000);

// O bien, para una instancia local efímera:
let cfg = PgConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Un `PgConfig` en propiedad implementa `Send` y puede moverse al hilo que abre la conexión.

`AsyncPgPool.launch` acepta un máximo positivo y un mínimo entre cero y dicho máximo.
Un mínimo de cero inicia un *pool* vacío y difiere la primera conexión hasta el primer
préstamo (*checkout*). Un tamaño inválido devuelve el error de adaptador `ASYNC_POOL` antes
de abrir una conexión.

Los préstamos síncronos de `PgPool` requieren una liberación explícita como saludable o
descartada. Las guardas asíncronas tienen rutas de retorno separadas basadas en canales;
su declaración afín no garantiza la limpieza automática. Véase
[pools de conexiones y liberación](./database#connection-pools-and-release).

`async_database_from_pool(pool)` devuelve un `Database<AsyncPgPool, DbReadWriteTx>`.
Monte `AsyncPgTransactions` desde `core.database.postgres` para llamar a `begin().await`
o `begin_with_opts(&opts).await`. Ambos devuelven un `AsyncPgTxScope`. Ejecute sentencias
sobre `tx.conn_ref()` y finalice el ámbito con `tx.commit().await` o `tx.rollback().await`.

Monte `AsyncPgReadDatabase` para `query_simple` y `AsyncPgWriteDatabase` para
`execute_simple`. Un manejador `DbRead` puede consultar filas. Iniciar una transacción
requiere `CanTx` y ejecutar una escritura requiere `CanWrite`.

## `PgTransaction` afín {#affine-pgtransaction}

`PgTransaction` sigue la misma disciplina afín declarada que el manejador de SQLite:
como máximo un uso consumidor, sin requisito de `@must_consume`. Los llamadores deben
finalizar las transacciones manuales mediante `commit_tx` o `rollback_tx` y gestionar
los errores; un manejador sin usar no se rechaza simplemente por ser afín. Véase
[propiedad de transacciones y límites de limpieza](./database#affine-transaction).

`with_transaction` intenta confirmar (*commit*) después de que el *callback* devuelva `Ok`,
o revertir (*rollback*) con mejor esfuerzo tras `Err`. Un fallo en el *rollback* no
sustituye al error original del cuerpo. Ni este auxiliar ni la declaración afín
establecen limpieza ante pánico o cancelación.

La API de transacciones asíncronas devuelve un `AsyncPgTransaction` después de que el
actor de conexión acuse recibo de `BEGIN`. `commit` y `rollback` consumen ese token.
Los auxiliares de transacción y punto de guardado devuelven un error de adaptador con
código `ACTOR_CLOSED` si el buzón rechaza una solicitud o si se cierra el canal de
respuesta. Si una respuesta se pierde tras el envío, el llamador no puede inferir el
resultado en la base de datos a partir de ese error.

`core.database.postgres.async_connection.connect(&cfg, capacity).await` devuelve el
manejador después de que el servidor alcance `ReadyForQuery`. Los clones envían
solicitudes a la misma sesión principal. `execute(&sql).await` devuelve la etiqueta de
comando del servidor. `cancel_running_query().await` abre un *socket* separado y envía el
ID de proceso y el secreto de `BackendKeyData`. Si el servidor omitió la clave, la
cancelación devuelve `CANCEL_NO_KEY`.

```verum
mount core.database.postgres.{
    PgTransaction, PgTxOpts,
    PgTkSerializable, PgAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

// Recomendado: combinador con callback.
with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`PgTxOpts` mantiene privados sus campos y construye las opciones de transacción mediante `pg_tx_opts_default()`, `.with_isolation(...)`, `.with_mode(...)` y `.with_deferrable(...)`:

| Opción | Valores |
|---|---|
| `isolation: PgTxKind` | `PgTkReadCommitted` (predeterminado), `PgTkRepeatableRead`, `PgTkSerializable` |
| `mode: PgAccessMode` | `PgAmReadWrite` (predeterminado), `PgAmReadOnly` |
| `deferrable: PgDeferrable` | `PgDfNone` (predeterminado), `PgDfDeferrable`, `PgDfNotDeferrable` |

Defensa en profundidad: `commit_tx` comprueba `conn.tx_status()` (actualizado por
cada `ReadyForQuery` del servidor) y rehúsa enviarse si la conexión está en
`TxFailedTransaction` (Postgres exige `ROLLBACK` tras un error) o en `TxIdle` (no hay
transacción en curso), exponiendo `DbMisuse(...)` en lugar de emitir el `NOTICE` de
advertencia silenciosa.

`rollback_tx` devuelve `Ok` de inmediato para `TxIdle`, donde el servidor ya ha terminado
la transacción. En caso contrario envía `ROLLBACK`, que puede fallar. Ambas funciones
terminales consumen el manejador incluso cuando devuelven un error; recupere o descarte
la conexión antes de reutilizarla en lugar de intentar reutilizar ese token. En código
manual, gestione los errores de consulta antes de retornar para que un `?` temprano no
omita el intento de *rollback*.

## Cancelación de consultas {#query-cancellation}

Protocolo de Postgres §6.1.7: la cancelación debe viajar por una conexión TCP *separada*
(el *socket* original está ocupado por la consulta en curso). El controlador captura
`(process_id, secret_key)` de la trama `BackendKeyData` de inicio y ofrece dos puntos
de entrada:

```verum
// Conveniencia: usa el backend_key almacenado en la conexión.
conn.cancel_running_query(&"localhost", 5432)?;

// Independiente: para llamadores que conservan la tupla fuera de PgConnection
// (reservas de pool, perros guardianes de supervisión, reproducción de registros de auditoría).
mount core.database.postgres.cancel_running_query_at;
cancel_running_query_at(&"localhost", 5432, pid, secret_key, Maybe.None)?;
```

Pase `Maybe.Some(local_addr)` para vincular el *socket* de cancelación a un punto final
local. Con `Maybe.None`, el sistema operativo elige la dirección de origen. Ambas formas
resuelven conjuntamente el nombre de *host* y el puerto, incluidos literales IPv6. Un
retorno exitoso significa que el controlador escribió la solicitud completa. PostgreSQL
no envía respuesta y puede haber completado ya la consulta.

`PgConnection.cancel_running_query` utiliza la IP local de la conexión principal y el
ámbito de interfaz IPv6 cuando están disponibles. El sistema operativo asigna un puerto
local distinto para el *socket* de cancelación de modo que la sesión principal pueda
permanecer conectada.

## LISTEN / NOTIFY {#listen-notify}

```verum
// Suscribirse.
conn.listen(&"orders_channel")?;

// Publicar (escapa comillas simples en la carga útil conforme al estándar SQL).
conn.notify(&"orders_channel", &"order_id=42")?;

// Vaciar todas las entradas NotificationResponse pendientes a nivel de cable.
let pending = conn.take_notifications();
let _pending_count = pending.len();

// Bloquear hasta que llegue al menos una notificación en la conexión.
let batch = conn.wait_for_notification()?;
```

`NotificationResponse` es la trama de cable interna (sus campos son privados y sus accesores tienen ámbito restringido a `core.database.postgres`). Para pub/sub a nivel de aplicación con campos públicos `channel`, `payload` y `sender_pid` en `Notification`, utilice `core.database.postgres.notify.NotifyDispatcher` / `NotificationStream` (síncrono) o `connect_listener_async` / `AsyncPgListener` (asíncrono; véase [Escuchadores asíncronos y copias de seguridad base](#asynchronous-listeners-and-base-backups)).

Implementación: `read_message` demultiplexa automáticamente las tramas `BmNotification(...)`
en `conn.notifications` cada vez que el servidor envía una entre rondas de consulta.
Los llamadores de más alto nivel ven únicamente flujos de respuesta síncronos; las
notificaciones se acumulan de forma transparente.

## COPY FROM / TO — transmisión masiva {#copy-from-to-bulk-streaming}

Entre 5 y 10× más rápido incluso que `INSERT` en tubería (*pipelined*) para ingestas
masivas, porque el servidor omite los viajes de ida y vuelta Parse+Bind por fila:

```verum
mount core.database.postgres.copy.{copy_in, copy_out};

// Ingesta masiva: una fila por cada entrada List<Text>, separada por tabuladores.
let n_rows = copy_in(&"events")
    .with_columns(["ts", "user_id", "kind"])
    .run(&mut conn, &rows)?;

// Exportación masiva.
let chunks = copy_out(&"users")
    .with_columns(["id", "email"])
    .run(&mut conn)?;
```

Métodos del controlador en `PgConnection` (de más bajo nivel):

* `copy_in_bytes(sql, rows: &List<List<Byte>>) -> Result<Int, DbError>`
* `copy_in_text_lines(sql, rows: &List<Text>) -> Result<Int, DbError>` — añade terminación de nueva línea automáticamente
* `copy_fail_in(reason: &Text) -> Result<(), DbError>` — aborta a mitad de flujo
* `copy_out_bytes(sql) -> Result<List<List<Byte>>, DbError>`

## Autenticación SCRAM-SHA-256-PLUS {#scram-sha-256-plus-authentication}

`core.database.postgres.auth.scram` implementa SCRAM-SHA-256 y verifica la firma del
servidor antes de que la autenticación tenga éxito. Cuando TLS está activo y el servidor
ofrece `SCRAM-SHA-256-PLUS`, el controlador utiliza el *hash* del certificado del servidor
para el enlace de canal (*channel binding*); si falta el *hash* del certificado, la
autenticación falla.

El cliente exige atributos ordenados de *nonce*, sal (*salt*) e iteraciones, rechaza
extensiones obligatorias no soportadas y atributos de autenticación duplicados, y exige
que el *nonce* del servidor extienda al *nonce* del cliente. Los desafíos mal formados
dejan al cliente en estado fallido. Vectores criptográficos independientes cubren las
pruebas simples y con enlace de canal, así como la verificación del servidor.

Los desafíos de contraseña en texto claro y MD5 se rechazan en tiempo de ejecución. Un
servidor que utiliza `trust` puede enviar éxito de autenticación sin un desafío de
contraseña; configure el servidor para exigir SCRAM. No existe ninguna opción
`@allow_legacy_auth`.

`PgConfig.with_connect_timeout_ms(ms)` establece el plazo límite de conexión TCP entre las
direcciones resueltas. Cero selecciona intentos de conexión TCP bloqueantes. La
negociación TLS y la autenticación SCRAM utilizan lecturas y escrituras bloqueantes del
flujo conectado.

`PtmDisable` utiliza texto claro. Los demás modos envían primero un `SSLRequest` sobre la
conexión TCP. `PtmAllow` acepta el rechazo en texto claro del servidor. Los modos
restantes informan `TLS_REJECTED_BY_SERVER` cuando el servidor rechaza TLS. Si el
servidor acepta y el proveedor TLS falla, el controlador informa `TLS_HANDSHAKE_FAILED`.
Tanto `PtmVerifyCa` como `PtmVerifyFull` solicitan verificación completa de certificados,
incluido el nombre de *host*.

## Protocolo extendido {#extended-protocol}

`core.database.postgres.extended` cubre Parse / Bind / Describe / Execute / Sync.
La LRU por conexión en `core.database.postgres.pg_stmt_cache` almacena 128 sentencias
preparadas por defecto. Un acierto de caché omite Parse.

`PgStmtCache.lookup(&sql)` e `invalidate(&sql)` comparan el texto SQL original. Los
espacios en blanco dentro de un valor entrecomillado son significativos. `insert(statement)`
usa el SQL registrado por la sentencia preparada y devuelve cualquier manejador de servidor
desplazado para que el llamador lo cierre.

Use una `AsyncPgPreparedSession` con una conexión física, incluidos los clones de su
manejador asíncrono. Si una ejecución informa SQLSTATE `26000` (`invalid_sql_statement_name`),
`query_cached` prepara de nuevo el SQL y lo ejecuta una vez con los parámetros tipados
originales. Un segundo `26000` o cualquier otro error de ejecución llega al llamador.

### Lotes en tubería (*pipeline*) {#pipeline-batches}

`PgPipeline.submit` acepta la solicitud codificada y devuelve un `PipelineHandle` afín.
El controlador de conexión escribe un lote con un `Sync` al final y enruta las respuestas
a sus manejadores en orden de envío. Tras bombear la conexión, llame a `handle.wait()`
una vez para obtener su resultado. Los manejadores pueden recogerse en un orden distinto
al de envío.

A nivel de cable, `flush_into` devuelve cero mientras haya una ronda `Sync` pendiente.
Un `ErrorResponse` llega a la sentencia que falló. En `ReadyForQuery`, las sentencias
posteriores enviadas en el mismo lote reciben `PIPELINE_ABORTED`. Las sentencias encoladas
después del vaciado (*flush*) siguen disponibles para el siguiente lote. Un `ReadyForQuery`
anticipado con una respuesta terminal ausente produce `PIPELINE_INCOMPLETE` para las
sentencias afectadas. Cerrar o soltar la tubería despierta a los manejadores pendientes.

## Superficie del protocolo de cable {#wire-protocol-surface}

Los constructores y analizadores de tramas viven en `core.database.postgres.wire`:

| Módulo | Superficie |
|---|---|
| `wire.frame` | `try_parse_tagged(bytes)` lee una trama con prefijo de longitud. `into_frame()` devuelve el `PgFrame` decodificado. `into_parts()` devuelve la trama y el número de bytes de entrada consumidos, incluidos la etiqueta y el campo de longitud. |
| `wire.frontend` | `startup`, `simple_query`, `parse`, `bind`, `execute`, `sync`, `flush`, `terminate`, `cancel_request`, `copy_data`, `copy_done`, `copy_fail`, auxiliares SCRAM |
| `wire.backend` | `parse_backend(frame, formats)` → `BackendMessage`; `BmAuth` / `BmReadyForQuery` / `BmRowDescription` / `BmDataRow` / `BmCommandComplete` / `BmError` / `BmNotice` / `BmNotification` / `BmCopyInResponse` / `BmCopyOutResponse` / `BmCopyData` / `BmCopyDone` / `BmParseComplete` / `BmBindComplete` / `BmCloseComplete` / etc. |
| `wire.types` | constantes de bytes `BE_*` / `FE_*`, bytes de estado `TX_*`, subcódigos SASL `AUTH_*` |

En un `DataRow`, una longitud de columna de `-1` denota SQL NULL y una longitud de cero
denota un valor vacío presente. Ambos decodificadores de filas rechazan columnas truncadas,
otras longitudes negativas y bytes adicionales tras las columnas declaradas.
`parse_data_row_arena(payload, formats, arena)` decodifica cada columna no NULL en la
`SpindleArena` de la conexión como un `ArenaSlice` envuelto en un `ArenaWireRow`,
ejecutándose dentro de un `ArenaScope` por fila para que una fila fallida revierta sus
asignaciones parciales.

Lea las filas respaldadas por arena con la misma `SpindleArena` que las produjo. Dado que
`SpindleArena` delega en el crecimiento por bloques fijos de `GenerationalArena`, al crecer
la arena se asigna un bloque nuevo y se fijan los bloques anteriores en su lugar en vez de
reubicar o liberar la memoria previa; los valores `ArenaSlice` decodificados y los resultados
`ArenaWireRow` permanecen vivos en sus direcciones de respaldo tanto durante el crecimiento
dentro de una misma fila como entre múltiples filas. Descartar un ámbito de consulta
(`ArenaScope.discard` / `with_query_scope`) rebobina la instantánea a través de cualquier
bloque añadido dentro de ese ámbito y caduca las asignaciones realizadas en su interior
(incluidos los campos vacíos presentes), dejando legibles las asignaciones de ámbitos
anteriores. Reiniciar (`SpindleArena.reset()`, ejecutado cuando una conexión en *pool* se
libera como saludable) libera los bloques retirados, reutiliza el búfer activo y avanza la
generación compartida, de modo que cada `ArenaSlice` y `ArenaWireRow` previo al reinicio
queda obsoleto; `destroy()` libera todos los bloques e invalida todos los segmentos. Para
conservar bytes de columna más allá de un rebobinado de ámbito o un reinicio de arena,
llame a `slice.to_owned(&arena)` mientras el segmento siga vivo.

## Códecs de tipos binarios {#binary-type-codecs}

`core.database.postgres.wire.codec` contiene el códec binario a nivel de cable
para los escalares integrados de PostgreSQL, arreglos, rangos y tipos
compuestos. El códec divide las rutas de codificación y decodificación para que
Verum → bytes PG) y la decodificación de filas (bytes PG → valor de Verum) puedan
evolucionar de forma independiente por tipo.

La tabla de despacho `supports_binary` devuelve `true` para todo tipo que la ruta binaria
pueda transportar; los tipos que no figuran en la tabla recurren a la representación textual
`FmtText` para que la conexión nunca quede bloqueada por un OID exótico.

### Matriz de cobertura {#coverage-matrix}

| Tipo PG            | Decodificar | Codificar | Notas |
|--------------------|-------------|-----------|-------|
| `BOOL` / `BYTEA`   | ✓           | ✓         | Paso directo (*pass-through*). |
| `INT2` / `INT4` / `INT8` | ✓     | ✓         | Orden de bytes de red. |
| `FLOAT4` / `FLOAT8`| ✓           | ✓         | IEEE 754. |
| `TEXT` / `VARCHAR` | ✓           | ✓         | UTF-8. |
| `UUID`             | ✓           | ✓         | 16 bytes. |
| `DATE` / `TIME` / `TIMESTAMP[TZ]` | ✓ | ✓    | Época Postgres con precisión de µs. |
| `INTERVAL`         | ✓           | ✓         | Tripleta `(months, days, µs)`. |
| `JSON` / `JSONB`   | ✓           | ✓         | Se preserva el byte de versión JSONB. |
| `INET` / `CIDR`    | ✓           | ✓         | Byte de familia + prefijo. |
| **`NUMERIC`**      | ✓           | ✓         | Ruta rápida para enteros más codificadores binarios para `Decimal`, `BigDecimal` y texto. |
| **`tsvector`**     | ✓           | —         | Decodificación binaria; codificación en el servidor mediante `to_tsvector`. |
| **`composite` / `record`** | ✓   | ✓         | `(type_oid, ArenaSlice)` por campo mediante `decode_composite` / `encode_composite`. |
| **`array<T>`** para cada `T` anterior | ✓ | ✓ | Cabecera + despacho por elemento. |
| `range<T>`         | ✓           | ✓         | `(lower, upper, flags)`. |

Los códecs de cable cubren los tipos escalares, de arreglo y compuestos integrados de
PostgreSQL, incluidos `NUMERIC` y `tsvector`. El enlace de parámetros utiliza estos
códecs sin recurrir a `FmtText` para los tipos integrados.

### Parámetros numéricos {#numeric-parameters}

Use `encode_numeric_from_int` para números enteros. Los codificadores decimal y de texto
aceptan el mismo búfer de salida y la arena mutable de conexión. Cada uno devuelve un
booleano que indica si el parámetro fue escrito. El decodificador binario recibe el segmento
de entrada y su arena.

```verum
mount core.database.common.arena.SpindleArena;
mount core.database.common.types.ArenaWireBuf;
mount core.database.postgres.wire.codec.encode_numeric_from_int;

fn write_amount(buf: &mut ArenaWireBuf, arena: &mut SpindleArena, amount: Int) -> Bool {
    encode_numeric_from_int(buf, arena, amount)
}
```

### Lectura de un vector de búsqueda de texto {#reading-a-text-search-vector}

Llame a `decode_tsvector(&slice, &arena)` y utilice `lexemes()` sobre el vector devuelto.
Cada lexema expone su texto como un segmento de arena y sus posiciones como una secuencia
prestada. Un lexema despojado (*stripped*) tiene una secuencia vacía. Las posiciones de
PostgreSQL cuentan palabras empezando por uno. Los pesos D, C, B y A tienen los valores
0, 1, 2 y 3 respectivamente.

```verum
mount core.database.postgres.wire.codec.PgTsPosition;

fn is_title_match(hit: &PgTsPosition) -> Bool {
    hit.position() == 1 && hit.weight() == 3
}
```

### Campos compuestos {#composite-fields}

Llame a `decode_composite(&slice, &arena)` para leer un registro binario. El valor
decodificado expone `field_count()` e `into_fields()`. Cada campo proporciona su OID de
tipo PostgreSQL mediante `type_oid()`. Su método consumidor `into_parts()` devuelve el OID
y un segmento de arena opcional. Un segmento ausente significa SQL NULL. Utilice la misma
arena al leer un campo presente.

`encode_composite(buf, arena, fields)` escribe una secuencia de campos en un
`ArenaWireBuf` a través de una `SpindleArena` mutable.

Para acceso tipado, `decode_composite_at` devuelve `Result<TypedValue, DbError>` envolviendo `TypedValue.TvComposite(TypedComposite)`. Los métodos `arity()` y `field_at(index)` del `TypedComposite` interno exponen los campos en el orden de declaración de PostgreSQL. Cada campo conserva su OID de tipo de cable incluso cuando su valor es SQL NULL.

Use `populate_from_pg_type` con una conexión y un `CompositeRegistry` para buscar campos
por nombre. La conexión asíncrona usa `populate_from_pg_type_async`. Un nombre de tipo sin
cualificar sigue la ruta de búsqueda (`search_path`) de la conexión. Los identificadores
cualificados por esquema y entrecomillados siguen la sintaxis de nombres de tipo de
PostgreSQL. Una única consulta al catálogo lee el tipo visible y sus campos ordenados,
incluida la disposición vacía de un compuesto con cero atributos. El controlador registra
la instantánea después de decodificar cada fila.

`field_by_name` toma prestado el campo seleccionado cuando el nombre existe, las aridades
coinciden y el OID de ese campo concuerda con el esquema. Un SQL NULL presente tiene un
campo cuyo `value()` es `Maybe.None`. Un nombre inexistente, una aridad obsoleta o un OID
discordante hacen que la propia búsqueda devuelva `Maybe.None`.

## Modelo de errores {#error-model}

Los decodificadores de carga útil del backend devuelven `BackendDecodeError` ante
respuestas mal formadas. El controlador traduce los mensajes `ErrorResponse` del servidor
mediante `dberr_from_pg`. La clase SQLSTATE `08` produce `DbError.ConnectionFailed`, y la
clase `28` produce `DbError.AuthFailed`. Las demás clases producen `DbError.QueryFailed`
con el SQLSTATE, el mensaje del servidor y la posición numérica opcional en la sentencia.
Un SQLSTATE ausente o inválido utiliza `XX000`.

El ejecutor de migraciones devuelve el `DbError` original cuando un paso falla y la
limpieza tiene éxito. Si también falla el registro del fallo, la reversión de un paso
anterior o la liberación del bloqueo, el ejecutor devuelve un error de adaptador con
código `migration_cleanup_failed`. Su mensaje conserva ambas causas y nombra la fase de
limpieza. El error combinado devuelve `false` en `is_retryable()`.

## Decodificación de filas de cable tipadas {#decoding-typed-wire-rows}

`core.database.postgres.typed_row.TypedRow` lee un segmento compartido de `TypedValue` y
una descripción de fila opcional. Para decodificar una columna, llame a
`decode_field<T>(cells, index, desc)`. Los índices empiezan en cero. El decodificador
recibe una vista de una columna de la fila original y la descripción suministrada. Un índice
menor que cero o más allá de la última columna devuelve `DbError.Adapter` con código
`TYPED_ROW_DECODE`.

## Fachada de fila tipada — `PgRow` (reexportada como `core.database.postgres.Row`) {#typed-row-façade-pgrow-re-exported-as-core-database-postgres-row}

`PgRow` (definida en `core.database.postgres.row` y reexportada desde el
módulo paraguas como `core.database.postgres.Row`) es una vista indexada por
nombre de columna sobre el par de nivel de cable `(RowDescription, List<WireValue>)`
devuelto por `PgConnection.simple_query` y `execute_prepared_typed`. Once
*getters* tipados cubren las familias registradas de escalares y arreglos de texto
de PostgreSQL con guardas por OID, disciplina estricta de NULL y cobertura de
formatos de cable TEXT + BINARY en cada ruta.

```verum
mount core.database.postgres.{Row};
// Ruta definitoria equivalente: mount core.database.postgres.row.PgRow;

let guard = pool.acquire().await?;
let row_result = guard.query_one(
    &"SELECT id, name, active, verified, payload, created_at FROM users WHERE id = $1",
    [Maybe.Some(TvInt4(42))],
).await;
guard.release().await;
let row: Row = row_result?;

let id:         Int               = row.get_int("id")?;
let name:       Text              = row.get_text("name")?;
let active:     Bool              = row.get_bool("active")?;
let verified:   Maybe<Bool>       = row.get_bool_opt("verified")?;    // BOOL que admite NULL
let nickname:   Maybe<Text>       = row.get_text_opt("nickname")?;    // TEXT que admite NULL
let payload:    Maybe<List<Byte>> = row.get_bytes_opt("payload")?;    // BYTEA que admite NULL
let created_at: Rfc3339Time       = row.get_timestamp("created_at")?;
```

Los once *getters* tipados:

| Método | Tipo de retorno | Familia OID | Formatos de cable | Manejo de NULL |
|---|---|---|---|---|
| `get_text` | `Result<Text, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY convergen) | `DbError.DecodeFailed` |
| `get_text_opt` | `Result<Maybe<Text>, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY convergen) | `Result.Ok(Maybe.None)` |
| `get_bool` | `Result<Bool, DbError>` | `BOOL` | `t`/`f` (TEXT) o `0x00`/`0x01` (BINARY) | `DbError.DecodeFailed` |
| `get_bool_opt` | `Result<Maybe<Bool>, DbError>` | `BOOL` | `t`/`f` (TEXT) o `0x00`/`0x01` (BINARY) | `Result.Ok(Maybe.None)` |
| `get_int` | `Result<Int, DbError>` | `INT2`, `INT4`, `INT8` | Texto decimal (TEXT) o *big-endian* con extensión de signo (BINARY) | `DbError.DecodeFailed` |
| `get_int_opt` | `Result<Maybe<Int>, DbError>` | `INT2`, `INT4`, `INT8` | Texto decimal (TEXT) o *big-endian* con extensión de signo (BINARY) | `Result.Ok(Maybe.None)` |
| `get_bytes` | `Result<List<Byte>, DbError>` | `BYTEA` | `\x<hex>` según `bytea_output=hex` (TEXT) o bytes en bruto (BINARY) | `DbError.DecodeFailed` |
| `get_bytes_opt` | `Result<Maybe<List<Byte>>, DbError>` | `BYTEA` | `\x<hex>` según `bytea_output=hex` (TEXT) o bytes en bruto (BINARY) | `Result.Ok(Maybe.None)` |
| `get_timestamp` | `Result<Rfc3339Time, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Texto de PostgreSQL normalizado o µs int64 desde la época PG (BINARY) | `DbError.DecodeFailed` |
| `get_timestamp_opt` | `Result<Maybe<Rfc3339Time>, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Texto de PostgreSQL normalizado o µs int64 desde la época PG (BINARY) | `Result.Ok(Maybe.None)` |
| `get_text_array` | `Result<List<Text>, DbError>` | `_text` (1009), `_varchar` (1015), `_bpchar` (1014) | literal `{a,b,"c"}` (TEXT) o arreglo binario 1-D (un arreglo vacío puede tener 0 dimensiones) | `DbError.DecodeFailed` en columna NULL; los elementos NULL se colapsan a `""`, mientras que `"NULL"` entrecomillado conserva su texto |

Además de introspección: `column_count()`, `column_index(name) -> Maybe<Int>`,
`is_null(name) -> Bool`, `PgRow.new(description, values)` para el cableado del adaptador
(`PgRow` deriva `Clone` y `Debug`). Los errores se notifican mediante `DbError.DecodeFailed { fault: DecodeFault {
column_index, column_name, expected_type, found_oid, detail } }` para incompatibilidades
de familia de tipos, y `DbError.Adapter(AdapterSpecific)` con el código de adaptador
`PG_ROW_COL_NOT_FOUND` para nombres de columna desconocidos.

**Disciplina NULL.** `get_X` falla cuando la columna es SQL-NULL; `get_X_opt` devuelve
`Result.Ok(Maybe.None)`. Los llamadores que consultan columnas que admiten nulos DEBEN usar la forma
`_opt`: usar `get_text` sobre una columna NULL es un error del programador.

## API de consultas parametrizadas: `AsyncPgPoolGuard` {#parameterised-query-api-asyncpgpoolguard}

Cuatro métodos en `AsyncPgPoolGuard` preparan y ejecutan una sentencia, y luego intentan
`close_prepared` tras un resultado o un error de ejecución. Cada `PgRow` conserva los
valores binarios y los nulos SQL de sus columnas. El *getter* de marca de tiempo devuelve
nanosegundos para microsegundos anteriores y posteriores a la época de PostgreSQL, e
informa un error de decodificación para marcas de tiempo infinitas.
Conserve la guarda hasta que la operación finalice, capture su resultado y luego intente
explícitamente liberarla antes de propagar un error ordinario de consulta. `release().await`
no devuelve confirmación de entrega ni veredicto de salud; la limpieza ante pánico y
cancelación sigue sujeta a las [limitaciones del pool](./database#connection-pools-and-release).

```verum
let pool: AsyncPgPool = ...;
let conn = pool.acquire().await?;

// Capture el resultado para que un error ordinario de consulta no omita release.
let query_result = conn.query(
    &"SELECT * FROM users WHERE active = $1",
    [Maybe.Some(TvBool(true))],
).await;
conn.release().await;
let rows: List<PgRow> = query_result?;
```

| Método | Resultado exitoso |
|---|---|
| `query` | Todas las filas como `List<PgRow>`. |
| `query_one` | La primera `PgRow`; informa SQLSTATE `02000` cuando no hay fila disponible. |
| `query_one_opt` | La primera fila como `Maybe<PgRow>`, con `Maybe.None` para un resultado vacío. Las filas suministradas sin descripción producen un error de adaptador. |
| `execute_with_params` | La etiqueta de comando como `Text`, por ejemplo `UPDATE 3`. |

Además de cuatro delegaciones sin parámetros que reenvían a la `AsyncPgConnection` interna:
`execute(sql)`, `simple_query(sql)`, `ping()`, `prepare(sql)`.

**Codificación de parámetros.** El llamador entrega un `List<Maybe<TypedValue>>`,
normalmente construido mediante los constructores `Tv*` de
`core.database.postgres.wire.typed`. `Maybe.None` se codifica como SQL NULL; `Maybe.Some(value)` pasa
por el codificador binario por OID y acaba en la sección de parámetros de la trama `Bind`.

**Proyección de resultados.** Cada celda de la `List<List<TypedValue>>` devuelta por
`execute_prepared_typed` se codifica en un `WireValue` en formato binario
(`WireFormat.FmtBinary`) mediante `core.database.postgres.wire.typed.encode_result_cells`,
preservando los nulos SQL para que `PgRow` gestione tanto los resultados TEXT de
consulta simple como los resultados binarios de sentencias preparadas mediante sus
*getters* unificados con comprobación de OID.

## Escuchadores asíncronos y copias de seguridad base {#asynchronous-listeners-and-base-backups}

`connect_listener_async(config).await` devuelve el manejador después de que el trabajador
autentique y configure el *socket*. Llame a `subscribe(channel, capacity).await` para
crear un receptor local y luego a `listen(channel).await` para registrar el canal en
PostgreSQL. Lea `channel`, `payload` y `sender_pid` de cada notificación.

`AsyncPgListener` entrega las notificaciones recibidas durante el acuse de recibo de un
comando `LISTEN` o `UNLISTEN` antes de leer la siguiente trama. Cada suscriptor coincidente
con espacio en su cola recibe una copia. Una cola llena descarta la copia de ese
suscriptor. Cuando todos los emisores de comandos se desconectan, el escuchador envía a
PostgreSQL un mensaje `Terminate` y cierra el *socket*.

Cada entrada de espacio de tablas (*tablespace*) informa su OID de PostgreSQL (`oid`), su
ruta de origen (`location`) y su tamaño estimado en bloques de 1024 bytes (`size_kb`). Un
fragmento de espacio de tablas transporta su índice basado en cero y sus bytes en
`BseTsChunk { ts_idx, bytes }`.

Los manejadores `AsyncBaseBackupSession` clonados consumen un único flujo de eventos.
Llamar a `close().await` vacía los eventos no leídos y devuelve el resultado terminal del
trabajador. Cada manejador puede recuperar el error original de base de datos incluso
después de que un lector haya consumido `BseFailed`. Soltar el último manejador interrumpe
una lectura pendiente en el *socket*.

En el intérprete, el escuchador cede el control (*yield*) entre lecturas del *socket*, de
modo que los llamadores pueden suscribirse, emitir comandos y recibir notificaciones sobre
la misma conexión. Cuando la cola de eventos de copia de seguridad está llena, el
trabajador cede el control hasta que un lector haga espacio. Los fragmentos de espacio de
tablas, los fragmentos de manifiesto y el evento final conservan su orden de protocolo.
En el intérprete, una lectura pendiente en el *socket* de copia de seguridad puede seguir
ocupando el hilo remitente.

## Replicación en flujo (*streaming*) {#streaming-replication}

Una conexión de replicación entra en modo de flujo cuando PostgreSQL envía `CopyBothResponse`.
La primera trama WAL permanece disponible para el lector. Los clones de una conexión
asíncrona comparten el *socket*. Las lecturas extraen tramas bajo demanda. El saludo
(*handshake*) y los comandos utilizan transporte síncrono, y las lecturas de flujo
inactivas liberan el bloqueo de sesión entre intentos temporizados.

`AsyncPgReplicationConnection.attach_cancellation_token` y
`LsnTracker.attach_cancellation_token` aceptan `&CancellationToken`. El llamador puede
pasar `source.token()` y conservar el control mediante `source.cancel()`. La conexión
acepta un token ya cancelado. Cerrar la conexión retira sus registros pendientes.

Cerrar una sesión de replicación activa envía una trama `Terminate` de PostgreSQL y libera
el *socket*. Si falla la escritura de la trama, `close().await` devuelve el error de
transporte. Una lectura posterior informa el error terminal una sola vez y luego devuelve
`Maybe.None`. Un segundo cierre sobre la sesión compartida tiene éxito.

Para la replicación lógica con `pgoutput`, cada cambio de fila transporta la descripción de
relación vigente cuando se decodificó el cambio. `PgoRelationCache.record` almacena un
descriptor por ID de relación y devuelve un `Shared<RelationMessage>`. Una búsqueda
comparte ese mismo descriptor. Un anuncio de esquema posterior reemplaza la entrada en la
caché. Los eventos ya entregados conservan sus nombres de columna y OID de tipo anteriores,
incluso después de liberar la caché.

`decode_pgoutput` lee una carga útil cada vez. Un inicio de flujo distingue el primer
segmento de una continuación. Una interrupción de flujo transporta el ID de transacción de
nivel superior y el ID de subtransacción abortada. Su `position` opcional contiene tanto
la posición WAL como la marca de tiempo de aborto. PostgreSQL envía este par cuando la
transmisión en paralelo está habilitada a partir de la versión 4 del protocolo. El
decodificador rechaza indicadores mal formados, pares parciales y bytes adicionales en
mensajes reconocidos. Conserva la carga útil de las etiquetas de mensajes desconocidas.
[Formatos de mensajes de replicación lógica de PostgreSQL](https://www.postgresql.org/docs/current/protocol-logicalrep-message-formats.html).

Llame a `update_received` cuando un consumidor reciba WAL, a `confirm_flush` tras el
almacenamiento duradero y a `confirm_apply` tras la aplicación aguas abajo. El rastreador
informa el prefijo aplicado hasta la posición de vaciado confirmada. Su apagado espera a
que se detenga la retroalimentación periódica y retorna cuando la trama de estado final se
ha escrito en el *socket*. PostgreSQL expone las posiciones notificadas como `write_lsn`,
`flush_lsn` y `replay_lsn` en `pg_stat_replication`.

## Limitaciones actuales {#whats-not-in-this-module-yet}

* Patrones de resiliencia del *pool* de conexiones (reconexión automática + reintento).
* Códec tipado para `pgvector`.

Véase también: [stdlib → database](./database.md) para la superficie multi-proveedor, y
[stdlib → database (mysql)](./database-mysql.md) para la implementación hermana.
