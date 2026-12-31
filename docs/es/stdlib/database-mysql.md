---
sidebar_position: 43
title: "core.database.mysql — controlador MySQL 8 en Verum puro"
description: "Implementación en Verum puro del protocolo binario de MySQL 8 — sin libmysqlclient, sin capa FFI. Transacciones afines, sentencias preparadas COM_STMT_PREPARE/EXECUTE, autenticación caching_sha2_password, álgebra de conjuntos GTID y streaming CDC de binlog."
status: partial
status_detail: "Anillo 5 (dominio). La cobertura en el intérprete en core-tests/database/mysql incluye auth/caching_sha2, adapter, async_binlog, async_binlog_consumer, async_connection, async_pool, async_prepared_session, async_typed_database, binlog, binlog_rows, config, connection, decimal_codec, error, gtid, json_binary, load_data_csv, pool, prepared, stmt_cache, transaction, typed_database, typed_prepared, typed_row, wkb_decoder y wire/{backend, frame, frontend, types}; la transmisión asíncrona en vivo de binlog y las rutas de red requieren validación por separado."
locale: "es"
canonicalId: "stdlib/database-mysql"
canonicalSha256: "9431cf65d8caeddf"
slug: "/es/docs/stdlib/database-mysql"
---

# `core.database.mysql` — controlador MySQL 8 en Verum puro {#core-database-mysql-pure-verum-mysql-8-driver}

**Anillo 5 (`domain`) — Controlador en Verum puro para el protocolo binario de MySQL 8.0**

`core.database.mysql` — nombre en clave **spindle (backend mysql)** — es una
implementación en Verum puro del protocolo binario de MySQL 8.0. Su codificador
y decodificador no utilizan una capa FFI de `libmysqlclient`. Esto no elimina
las dependencias del [tiempo de ejecución de red](./net.md) subyacente.

El adaptador implementa los protocolos multi-proveedor definidos en
`core.database.common.protocol` (`Adapter`, `Connection`, `Transaction` afín,
`Pool`, `Row`, `Params`), de modo que el código de los manejadores sea portable
entre los backends SQLite / Postgres / MySQL — véase
[la tabla de capacidades entre proveedores](./database#postgres-mysql-parity-surface).

## Cómo elegir una superficie del controlador MySQL {#choosing-a-mysql-driver-surface}

| Necesidad | Usar | Superficie principal |
| --- | --- | --- |
| Consultas síncronas, autenticación `caching_sha2_password` y agrupación explícita en pool | `core.database.mysql.{connection, pool}` | `MysqlConfig`, `connect`, `MysqlConnection`, `MysqlPool`, `MySimpleQueryResult` |
| Conexiones asíncronas no bloqueantes, pools, sesiones preparadas en caché y manejadores tipados | `core.database.mysql.{async_connection, async_pool, async_prepared_session, async_typed_database}` | `AsyncMysqlConnection`, `AsyncMysqlPool`, `AsyncMysqlPreparedSession`, `async_mysql_database_from_pool` |
| Transacciones explícitas o acotadas a una retrollamada, niveles de aislamiento y puntos de guardado | `core.database.mysql.transaction` | `with_transaction`, `MysqlTransaction`, `MyTxOpts`, `AsyncMysqlTxScope`, `savepoint` |
| Sentencias preparadas parametrizadas del protocolo binario (`COM_STMT_PREPARE` / `EXECUTE`) | `core.database.mysql.{prepared, stmt_cache, typed_prepared}` | `StmtParam`, `prepare`, `execute_prepared`, `typed_prepared_rows`, `MysqlStmtCache` |
| Carga masiva `LOAD DATA LOCAL INFILE`, transmisión CDC de binlog y puntos de control GTID | `core.database.mysql.{load_data_csv, binlog, binlog_rows, gtid}` | `load_data_local_async`, `AsyncMysqlBinlogStream`, `attach_table_map_cache`, `GtidSet`, `parse_gtid_set`, `BinlogConfig` |
| `DECIMAL` binario de MySQL y decodificación espacial WKB/EWKB → GeoJSON | `core.database.mysql.{decimal_codec, wkb_decoder, typed_row}` | `encode_mysql_decimal`, `decode_mysql_decimal_to_bigdecimal`, `decode_wkb`, `decode_geometry_with_srid`, `MysqlTypedRow` |
| Código independiente del proveedor portable entre SQLite, PostgreSQL y MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Inicio rápido {#quick-start}

### Constructor de configuración puro (ejecutable sin servidor de base de datos) {#pure-mysql-config}

```verum
mount core.database.mysql.{MysqlConfig};

fn main() {
    let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
        .with_connect_timeout_ms(5000)
        .with_character_set(255);
    let dev = MysqlConfig.local_dev();
    let label = cfg.target_label();
    assert(label.contains("localhost"));
    assert(!dev.target_label().is_empty());
    print(f"mysql config ok: {label}\n");
}
```

### Conexión y ejecución de una consulta {#connecting-and-querying}

```verum
mount core.database.common.error.DbError;
mount core.database.mysql.{MysqlConfig, connect};

fn ping_mysql() -> Result<(), DbError> {
    let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
        .with_connect_timeout_ms(5000)
        .with_character_set(255);
    let mut conn = connect(&cfg)?;
    let _ = conn.simple_query(&"SELECT 1")?;
    Result.Ok(())
}
```

## Capas de arquitectura {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  API PÚBLICA          MysqlConnection, MysqlTransaction  │
├─────────────────────────────────────────────────────────────┤
│ L6  SESIÓN               sentencias preparadas (prot. bin.) │
├─────────────────────────────────────────────────────────────┤
│ L5  COMANDOS             COM_QUERY / COM_STMT_PREPARE /     │
│                          EXECUTE / CLOSE / RESET / PING     │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTENTICACIÓN        caching_sha2_password (predet.)    │
├─────────────────────────────────────────────────────────────┤
│ L3  TRAMAS DE RED        MysqlPacket (prefijo de longitud)  │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  mediante core.net.tls              │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  mediante core.net.tcp.TcpStream    │
└─────────────────────────────────────────────────────────────┘
```

## Apertura de una conexión {#opening-a-connection}

```verum
mount core.database.mysql.{MysqlConfig, MysqlConnection, connect};

// `new` recibe posicionalmente los cinco campos de conexión.
let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
    .with_connect_timeout_ms(5000);

// `with_character_set` recibe el identificador NUMÉRICO de colación, no un nombre —
// el valor predeterminado es 255 (utf8mb4_0900_ai_ci).
let cfg = cfg.with_character_set(255);

// O bien, para una instancia local desechable:
let cfg = MysqlConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Un `MysqlConfig` en propiedad implementa `Send` y puede moverse al hilo que abre la conexión.

`core.database.mysql.async_connection.connect(&cfg, capacity).await` devuelve un manejador tras la autenticación. Sus clones comparten el ID de conexión del saludo del servidor. El trabajador preserva el recuento de filas afectadas del servidor. `cancel_running_query().await` abre una segunda conexión usando las credenciales originales y envía `KILL QUERY` con ese ID. `close().await` envía `COM_QUIT` en la sesión primaria.

`with_connect_timeout_ms` establece el presupuesto de conexión TCP en milisegundos. El
valor predeterminado es 10 000. Un intento de conexión expirado devuelve `DbError.TimedOut`
con fase `TpConnect`. Una conexión rechazada devuelve `DbError.ConnectionFailed`
con causa `CekConnectRefused`.

`AsyncMysqlPool.launch` acepta un máximo positivo y un mínimo entre cero y ese máximo.
Un mínimo de cero inicia un grupo (pool) vacío y pospone la primera conexión hasta la
extracción (checkout). Un tamaño inválido devuelve el error de adaptador `ASYNC_POOL`
antes de abrir una conexión.

Las extracciones síncronas de `MysqlPool` requieren una liberación explícita como saludable
o de descarte. `AsyncMysqlPoolGuard` utiliza una ruta de retorno diferente basada en canales;
la propiedad afín no establece una limpieza automática. Véase
[grupos de conexiones y liberación](./database#connection-pools-and-release).

`async_mysql_database_from_pool(pool)` devuelve un `Database<AsyncMysqlPool, DbReadWriteTx>`.
Monte `AsyncMysqlTransactions` desde `core.database.mysql` para llamar a `begin().await`
o `begin_with_opts(&opts).await`. Ambos devuelven un `AsyncMysqlTxScope`. Ejecute sentencias
sobre `tx.conn_ref()` y finalice el ámbito con `tx.commit().await` o `tx.rollback().await`.

Monte `AsyncMysqlReadDatabase` para `query_simple` y `AsyncMysqlWriteDatabase` para
`execute_simple`. Un manejador `DbRead` puede consultar filas. Iniciar una transacción
requiere `CanTx`, y ejecutar una escritura requiere `CanWrite`.

Ejecutar una consulta simple devuelve `MySimpleQueryResult`. Llame a `result.rows()` para
tomar prestadas las filas en el orden del servidor. Una consulta sin filas coincidentes
devuelve una lista vacía.

## `MysqlTransaction` afín {#affine-mysqltransaction}

`MysqlTransaction` se declara `affine`, sin requisito `@must_consume`: permite como
máximo un uso consumidor. Quienes llaman deben finalizar explícitamente las
transacciones manuales mediante `commit_tx` o `rollback_tx` y manejar el error
devuelto. El modificador no rechaza toda llamada terminal olvidada ni establece
una limpieza al salir del ámbito. Véase
[propiedad de transacciones y límites de limpieza](./database#affine-transaction).

`with_transaction` intenta confirmar (commit) ante un resultado normal `Ok` de la
retrollamada y realiza una reversión (rollback) de mejor esfuerzo ante `Err`, conservando
el error original del cuerpo si la reversión también falla. No instala una guarda contra
pánicos ni cancelaciones. Las llamadas terminales consumen el token incluso en caso de
error; recupere o descarte la conexión antes de reutilizarla. A continuación se muestran
las opciones específicas de MySQL:

```verum
mount core.database.mysql.{
    MysqlTransaction, MyTxOpts,
    MyTkSerializable, MyAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`MyTxOpts` mantiene privados sus campos y selecciona el nivel de aislamiento y el modo de acceso mediante `my_tx_opts_default()`, `.with_isolation(...)` y `.with_mode(...)`:

| Opción | Valores |
|---|---|
| `isolation: MyTxKind` | `MyTkRepeatableRead` (predeterminado del controlador), `MyTkReadCommitted`, `MyTkReadUncommitted`, `MyTkSerializable` |
| `mode: MyAccessMode` | `MyAmReadWrite` (predeterminado), `MyAmReadOnly` |

`MyTxOpts.begin_statements()` devuelve los dos comandos en orden de ejecución.
Por ejemplo, las opciones de solo lectura serializables producen
`SET TRANSACTION ISOLATION LEVEL SERIALIZABLE` seguido de
`START TRANSACTION READ ONLY`. El controlador síncrono espera la primera respuesta
antes de enviar el segundo comando en la misma conexión. El controlador asíncrono
realiza ambos pasos en una sola solicitud al actor. Ambos devuelven un manejador de
transacción solo después de que el servidor acepte ambos comandos. El ajuste de
aislamiento se aplica únicamente a la siguiente transacción. [Características de transacciones en MySQL](https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html)

## Sentencias preparadas (protocolo binario) {#prepared-statements-binary-protocol}

Entre 3 y 5 veces más rápido que el protocolo de texto `COM_QUERY` en consultas repetidas
Y la única superficie segura para valores parametrizados (la concatenación en el
protocolo de texto invita a la inyección SQL).

```verum
mount core.database.mysql.{
    typed_prepared_rows, StmtParam, param_null, param_int, param_text, param_blob, param_double,
};

let stmt = conn.prepare(&"SELECT id, name FROM users WHERE age > ? AND active = ?")?;

let mut params: List<StmtParam> = List.new();
params.push(param_int(18 as Int64));
params.push(StmtParam.SpTinyInt(1));       // BOOL → MY_TYPE_TINY (param_int emite SpLongLong / MY_TYPE_LONGLONG)

let result = conn.execute_prepared(&stmt, &params)?;
let rows = typed_prepared_rows(&result, &stmt)?;

conn.close_prepared(&stmt)?;
```

`MysqlStmtCache.lookup(&sql)` e `invalidate(&sql)` comparan el texto SQL original.
Los espacios en blanco dentro de un valor entrecomillado son significativos. `insert(statement)`
utiliza el SQL registrado por la sentencia preparada y devuelve cualquier manejador del servidor
desplazado para que quien llama lo cierre.

`AsyncMysqlPreparedSession.query_cached` mantiene sentencias preparadas para una
conexión física. Los clones de esa conexión pueden usar la misma sesión.
Si MySQL devuelve `ER_UNKNOWN_STMT_HANDLER` (1243), la sesión prepara el SQL de nuevo
y lo ejecuta una vez con los valores de parámetros originales. Un segundo 1243 o
cualquier otro error de ejecución llega a quien llama.

`StmtParam` cubre el conjunto de tipos del protocolo binario:

```verum
public type StmtParam is
      SpNull
    | SpTinyInt(Int)         // i8
    | SpShort(Int)           // i16 LE
    | SpLong(Int)            // i32 LE
    | SpLongLong(Int64)      // i64 LE
    | SpDouble(Float64)      // ieee754 double LE
    | SpFloat(Float)         // ieee754 single LE
    | SpString(Text)         // UTF-8 con longitud codificada
    | SpBlob(List<Byte>);    // bytes sin procesar con longitud codificada
```

Las constantes `MY_TYPE_*` (`MY_TYPE_TINY=0x01`, `MY_TYPE_LONGLONG=0x08`,
`MY_TYPE_VAR_STRING=0xFD`, `MY_TYPE_BLOB=0xFC`, …) cubren los bytes de tipo de
campo en la red.

`typed_prepared_rows(&result, &stmt)` convierte cada fila usando los tipos de columna
registrados cuando se preparó la sentencia. Un resultado vacío produce una lista vacía.
Para decodificar una única fila sin procesar devuelta por `parse_binary_row`, utilice
`typed_prepared_row(&row, &column_types)`.

El lector de paquetes consume el prefijo de longitud de cada campo de ancho variable.
El decodificador tipado preserva las posiciones NULL, lee campos enteros con signo y de
punto flotante IEEE, y devuelve el contenido de los BLOB como bytes. Un campo de cadena
devuelve texto para UTF-8 válido y bytes para cualquier otra entrada. Una fila con un
número distinto de valores y tipos de columna devuelve `PREPARED_ROW_ARITY`. Una celda
numérica con tamaño incorrecto devuelve `PREPARED_CELL`.

Una llamada a `execute_prepared` con un número erróneo de parámetros devuelve
`DbError.Adapter` con código `PARAM_COUNT_MISMATCH`.

Compatible con `CAP_DEPRECATE_EOF`: MySQL 8+ omite paquetes EOF intermedios
entre `ColumnDefinition`s, de modo que el controlador solo llama condicionalmente
a `recv_packet` para un EOF cuando la capacidad NO se ha negociado.

## Decodificación de filas binlog tipadas {#decoding-typed-binlog-rows}

`core.database.mysql.typed_row.MysqlTypedRow` lee una porción compartida de valores de
columna binlog. Pase `row.as_slice()` a `T.from_mysql_row` cuando disponga de una
`DecodedRow`. Para decodificar una columna, llame a `decode_field<T>(row.as_slice(), index)`.
Los índices comienzan en cero. El decodificador recibe una vista de una columna de la fila
original. Un índice menor que cero o más allá de la última columna devuelve `DbError.Adapter`
con código `MYSQL_TYPED_ROW_DECODE`.

## Decodificación de geometría espacial (WKB / EWKB → GeoJSON) {#spatial-geometry-decoding-wkb-ewkb-geojson}

`core.database.mysql.wkb_decoder` decodifica valores binarios de geometría transportados en columnas `GEOMETRY` de MySQL y en eventos de fila de binlog en objetos `JsonValue` de GeoJSON según RFC 7946 (`Point`, `LineString`, `Polygon`, `MultiPoint`, `MultiLineString`, `MultiPolygon` y `GeometryCollection`):

- `decode_wkb(bytes)` y `decode_ewkb(bytes)` gestionan encabezados de orden de bytes tanto little-endian (`1`) como big-endian (`0`) (incluidas geometrías anidadas de orden mixto), indicadores de bits altos de tipo PostGIS EWKB (`EWKB_FLAG_Z`, `EWKB_FLAG_M`, `EWKB_FLAG_SRID`) y desplazamientos ISO WKB Z/M/ZM (`+1000`, `+2000`, `+3000`).
- `decode_geometry_with_srid(bytes)` analiza el prefijo SRID little-endian de 4 bytes de MySQL antes del cuerpo WKB y adjunta un miembro `crs` EPSG cuando el SRID es distinto de cero (preservando cualquier SRID interno de EWKB si ya está presente).
- Los búferes truncados, los marcadores de orden de bytes inválidos y los códigos de tipo de geometría desconocidos devuelven `DbError.Adapter` con código `WKB_DECODE`.

## Campos decimales binarios {#binary-decimal-fields}

`core.database.mysql.decimal_codec` escribe valores `Decimal` y `BigDecimal` con signo en un campo `DECIMAL(precision, scale)` de MySQL mediante `encode_mysql_decimal` y `encode_mysql_decimal_from_bigdecimal`. Ambos devuelven un `Bool`. Truncarán los dígitos fraccionarios excedentes hacia cero y devolverán `false` si la parte entera supera el ancho de la columna.

`mysql_decimal_byte_length` devuelve el tamaño del campo en bytes, o cero para una declaración inválida. La precisión varía de 1 a 65 y la escala varía de 0 a 30, hasta el valor de la precisión. `decode_mysql_decimal_to_bigdecimal` preserva el coeficiente con signo y la escala declarada. Un campo truncado, una declaración inválida o un grupo de dígitos demasiado grande para su ancho devuelve un `DbError`. Los eventos de fila binlog usan el mismo decodificador de campo. [Formato de almacenamiento DECIMAL de MySQL](https://dev.mysql.com/doc/refman/8.4/en/precision-math-decimal-characteristics.html)

## Autenticación `caching_sha2_password` {#cachingsha2password-authentication}

`core.database.mysql.auth.caching_sha2` — complemento predeterminado de MySQL 8.
Ruta:

1. El servidor envía un desafío mezclado (scrambled challenge) en el saludo inicial (Handshake).
2. El cliente calcula `SHA256(password) XOR SHA256(SHA256(SHA256(password)) ‖ scramble)`.
3. Un servidor con un verificador de contraseña en caché puede devolver `AuthMoreData(0x03)`
   seguido de un paquete OK. `AuthMoreData(0x04)` solicita autenticación completa.
   El controlador envía la contraseña dentro de TLS o solicita la clave pública RSA
   del servidor en una conexión en texto plano.

El saludo inicial expone el complemento de autenticación anunciado por el servidor.
El decodificador X.509 extrae el módulo y el exponente sin signo de una clave pública
RSA codificada en DER. El controlador de conexión también requiere el adaptador de flujo
MySQL para completar la autenticación.

## Superficie del protocolo de red {#wire-protocol-surface}

Los constructores y analizadores de tramas residen bajo `core.database.mysql.wire`:

| Módulo | Superficie |
|---|---|
| `wire.frame` | `try_parse_packet` devuelve `None` mientras una trama está incompleta. Para una trama completa, `outcome.into_parts()` devuelve el paquete y el número de bytes que deben consumirse de la entrada. `MysqlPacket.sequence()` y `payload()` exponen el byte de secuencia y la carga útil. |
| `wire.frontend` | `handshake_response`, `com_query`, `com_ping`, `com_quit`, `com_init_db`, `com_reset_connection`, `com_stmt_prepare`, `com_stmt_execute`, `com_stmt_close`, `com_stmt_reset`, `auth_switch_response`, bytes de tipo de campo `MY_TYPE_*` y codificadores de parámetros para el protocolo binario `EXECUTE` |
| `wire.backend` | `parse_initial_handshake`, `parse_ok`, `parse_err`, `parse_auth_switch`, `parse_auth_more`, `parse_column_def`, `parse_stmt_prepare_ok`, `parse_binary_row`, `classify(payload, capabilities) -> ServerPacketKind` |
| `wire.types` | Indicadores de capacidad (`CAP_*`), indicadores de estado (`STATUS_*`), códigos de operación `COM_*`, `SPINDLE_CLIENT_FLAGS` |

Un decodificador de paquetes verifica la longitud mínima de cabecera antes de leer su etiqueta (`MyFrameError` implementa `Display`, `Debug`, `PartialEq` y `Eq`). Haga coincidir `MyFrameError.FeShort { wanted, available }` para una cabecera truncada. Cuando la etiqueta pertenece a otro tipo de paquete, `MyFrameError.FeUnexpectedHeader { expected, actual }` transporta ambos bytes de red.

El conjunto de capacidades `SPINDLE_CLIENT_FLAGS` negocia los 11 indicadores:
`CAP_PROTOCOL_41 | CAP_SECURE_CONNECTION | CAP_PLUGIN_AUTH
| CAP_PLUGIN_AUTH_LENENC | CAP_CONNECT_WITH_DB |
CAP_TRANSACTIONS | CAP_LONG_FLAG | CAP_DEPRECATE_EOF |
CAP_MULTI_RESULTS | CAP_MULTI_STATEMENTS | CAP_LOCAL_FILES`.

## Transmisión por flujo de un `LOCAL INFILE` {#streaming-a-local-infile}

`load_data_local_async(&conn, &sql, chunk_capacity).await` envía el SQL suministrado al actor de conexión y espera su confirmación antes de devolver un escritor. Llamar a `writer.cancel(&reason).await` entrega ese motivo al actor y espera una respuesta de cancelación separada. Si el buzón de solicitudes o su canal de respuesta se cierra durante la apertura, la llamada devuelve `DbError.Adapter` con código `ACTOR_CLOSED`.

## Consumo de eventos binlog asíncronos {#consuming-asynchronous-binlog-events}

`attach_table_map_cache(stream)` envuelve un flujo existente. Su `next_change().await` devuelve `BcTableMap` cuando llega un esquema. Para un evento de fila devuelve `BcRowsRaw` hasta que el ID de tabla coincidente tenga un esquema, y luego `BcRowsDecoded` con las filas y su instantánea de esquema. Un mapa de tabla posterior para el mismo ID rige las filas subsiguientes. Un cambio decodificado anteriormente conserva su instantánea original. Un error de decodificación de fila devuelve `BcTerminated`, y los eventos no relacionados conservan su carga útil original en `BcOther`.

## Apagado del binlog asíncrono {#asynchronous-binlog-shutdown}

Un `AsyncMysqlBinlogStream` y sus clones consumen un único flujo de eventos. Llamar a `close().await` solicita el apagado, interrumpe una lectura de socket pendiente y drena los eventos no leídos. Cada clon recibe el mismo resultado terminal. Un error del servidor o de decodificación ya notificado por `next_event_message()` también está disponible desde `close()`. Soltar el último manejador solicita el apagado e interrumpe la lectura.

Cuando la cola de eventos binlog está llena, el trabajador cede el paso hasta que un lector hace espacio. Los eventos conservan su orden en la red. En el intérprete, leer de un socket de servidor inactivo aún puede ocupar el hilo que realizó el envío.

## Álgebra de conjuntos GTID y replicación con reanudación desde desplazamiento {#gtid-set-algebra-and-resume-from-offset-replication}

`core.database.mysql.gtid` (reexportado desde `core.database.mysql`)
implementa análisis canónico de conjuntos GTID de MySQL, formateo, álgebra de
conjuntos y serialización binaria en red para `COM_BINLOG_DUMP_GTID` y eventos
`ET_PREVIOUS_GTIDS`.

```verum
mount core.database.mysql.{
    GtidSet, GnoInterval, GnoIntervalSet,
    parse_gtid_set, format_gtid_set,
    encode_gtid_wire, decode_gtid_wire,
    BinlogConfig, BinlogStartFrom, BfGtidSet,
};

fn resume_binlog_from_gtid(server_id: Int, executed: &Text) -> Result<BinlogConfig, DbError> {
    // Análisis estricto: devuelve DbError ante UUID o intervalos mal formados
    let gtid_set: GtidSet = parse_gtid_set(executed)?;
    Result.Ok(BinlogConfig.from_gtid_set(server_id, gtid_set))
}
```

| Elemento | Firma / Métodos | Notas |
|---|---|---|
| `GnoInterval` | `new(start, end)`, `singleton(gno)`, `contains(&self, gno)`, `count(&self)` | Intervalo inclusivo en memoria `[start, end]` (`end >= start`); traducido a semiabierto `[start, end + 1)` en el formato binario de red |
| `GnoIntervalSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(gno)`, `add(iv)`, `clone()` | Intervalos ordenados, disjuntos y fusionados al máximo por cada UUID de origen |
| `GtidSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(&uuid, gno)`, `add_gtid(uuid, gno)`, `add_interval(uuid, iv)`, `union(&other)`, `intersect(&other)`, `subtract(&other)`, `clone()` | Conjunto canónico ordenado por UUID con álgebra de conjuntos completa |
| `parse_gtid_set` / `format_gtid_set` | `fn(&Text) -> Result<GtidSet, DbError>` / `fn(&GtidSet) -> Text` | Ida y vuelta de la forma textual `uuid:1-100:200` de MySQL; expone `GTID_PARSE_BAD_UUID`, `GTID_PARSE_BAD_INTERVAL`, `GTID_PARSE_EMPTY_INTERVAL` y `GTID_PARSE_MISSING_COLON` |
| `encode_wire` / `decode_wire` | `fn(&GtidSet) -> List<Byte>` / `fn(&[Byte]) -> Result<GtidSet, DbError>` | Reexportados como `encode_gtid_wire` / `decode_gtid_wire` para cargas útiles binarias `COM_BINLOG_DUMP_GTID` (`GTID_DECODE_TRUNCATED`, `GTID_DECODE_BAD_INTERVAL`) |
| `BinlogStartFrom.BfGtidSet` | `BfGtidSet { gtid_set: GtidSet }` | Posición inicial estructurada consumida por `BinlogConfig.from_gtid_set`, `BinlogConfig.try_from_gtid_text` y `BinlogConfig.from_gtid` |

Prefiera `BinlogConfig.try_from_gtid_text(server_id, text)` o
`BinlogConfig.from_gtid_set(server_id, set)` al cargar puntos de control
desde almacenamiento duradero; `BinlogConfig.from_gtid` recurre en silencio
a un `GtidSet` vacío ante un error de análisis.

## Limitaciones actuales {#current-limitations}

* Con `MtmDisable`, el flujo lee y escribe TCP directamente. Una actualización
  a TLS consume la conexión. Las conexiones cifradas requieren un proveedor en
  tiempo de ejecución para el saludo inicial (handshake) y las operaciones de registro.
* La detección de topología de replicación en grupo y el enrutamiento de lectura
  primario/secundario no están implementados.

Véase también: [stdlib → database](./database.md) para la superficie
multi-proveedor, y [stdlib → database (postgres)](./database-postgres.md)
para la implementación hermana.
