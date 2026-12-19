---
title: "core.database — SQLite nativo (nombre en clave «loom»)"
description: "Reimplementación en Verum puro de SQLite 3.x: pila de almacenamiento de 8 capas (L0 VFS hasta L7 API) con paginador basado en actores, caché de páginas en arena CBGR, WAL y diario de reversión, e invariantes de árbol B y WAL verificados por SMT."
status: undocumented
locale: "es"
canonicalId: "stdlib/database"
canonicalSha256: "3061fd3d8b56bceb"
slug: "/es/docs/stdlib/database"
---

# `core.database` — SQLite nativo («loom») {#core-database-native-sqlite-loom}

`core.database.sqlite.native` —nombre en clave **loom**— es una reimplementación
en Verum puro de SQLite 3.x. No incluye código C; cada capa, desde el sistema
de archivos virtual hasta el intérprete VDBE, está escrita en Verum y utiliza el
asignador de arena, el entorno de ejecución asíncrono y el árbol de supervisión
de la biblioteca estándar para su orquestación.

loom existe porque la implementación en C de SQLite asume un mundo de un único
proceso de estilo POSIX; integrarlo dentro del entorno de ejecución de Verum
nos proporciona:

- **Concurrencia estructurada.** El paginador es un actor supervisado por el
  árbol de supervisores de la biblioteca estándar; las tareas del punto de
  control (checkpointer), el escritor del WAL y los cursores se ejecutan bajo
  la misma maquinaria de tiempo de vida que cualquier otro subsistema de Verum.
- **Caché de páginas respaldada por arena.** Las páginas residen en una arena
  CBGR (referencias generacionales basadas en capacidades) con etiquetas de época
  generacionales, de modo que un cursor extraviado tras un reinicio del paginador
  falla de forma segura en lugar de devolver bytes obsoletos.
- **Invariantes verificados por máquina.** El equilibrio del árbol B, las sumas
  de comprobación de la cabecera del WAL y la coherencia de las ranuras de
  página llevan contratos `@verify` que la capa SMT descarga en tiempo de
  compilación.
- **Capacidad de prueba.** Un `MockVfs` con inyección de fallos se apoya en el
  mismo `VfsProtocol` que el `PosixVfs` de producción, por lo que las pruebas de
  simulación determinista (DST) frente a SQLite real son un modo de prueba de
  primera clase.

## Arquitectura {#architecture}

La base de código está estratificada de arriba abajo en ocho capas (de L0 — VFS
a L7 — API pública) con una sola regla: cada capa depende únicamente de las
capas situadas por debajo de ella. El análisis detallado en
[`Loom — Análisis profundo del motor SQLite`](./database-sqlite-architecture)
recorre las capas una por una; el diagrama siguiente ofrece la vista general.

```mermaid
flowchart TD
    L7["L7 API: Database, PreparedStatement, DbError"]
    L6["L6 Sesión: Connection, SchemaCache, TxMode"]
    L5["L5 SQL: analizador léxico, analizador sintáctico, resolutor, planificador, generador de código"]
    L4["L4 VDBE: máquina virtual de bytecode SSA por registros, 89 códigos de operación"]
    L3["L3 Árbol B: cursores, disposición de páginas, equilibrio"]
    L2["L2 Registros: varint, afinidad de tipos, intercalación"]
    L1["L1 Paginador: actor, caché de páginas, WAL + diario de reversión"]
    L0["L0 VFS: VfsProtocol, MemDbVfs, PosixVfs, MockVfs"]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

Ejes ortogonales:

| Eje | Responsabilidad |
|-----|-----------------|
| **S** — Supervisión | Árbol de supervisores sobre paginador + checkpointer; propagación de fallos mediante `core.runtime.supervisor` |
| **O** — Observabilidad | Tramos (spans) de `core.tracing` alrededor de cada capa; contadores / histogramas de `core.metrics` |
| **V** — Verificación | Refinamientos `@verify` + invariantes de árbol B / WAL descargados por SMT |
| **T** — Pruebas | DST, fuzzing (`vcs/fuzz/sqlite/`), pruebas diferenciales frente a C-SQLite |

## Reutilización de la biblioteca estándar {#stdlib-reuse}

loom no es explícitamente un silo autocontenido. Utiliza:

| Primitiva de la stdlib | Dónde |
|------------------------|-------|
| `core.encoding.varint` | Codificación varint de SQLite (cabeceras de registro, rowids) |
| `core.collections.{btree, map}` | Mapas ordenados en memoria (tablas temporales, ordenador) |
| `core.collections.list`, `core.collections.map` | Búferes de página en propiedad y búsqueda por número de página en la caché del paginador |
| `core.async.{nursery, channel}` | Buzón del actor paginador + trabajador checkpointer |
| `core.runtime.supervisor` | Supervisión del paginador + checkpointer |
| `core.tracing`, `core.metrics` | Observabilidad |
| `core.sys.locking`, `core.sys.durability` | E/S de plataforma, bloqueos POSIX, `fsync` / `fdatasync` |

## Apertura de una base de datos {#opening-a-database}

`Database.from_connection(connection)` toma posesión de una `SqliteNativeConnection` abierta, preservando su modo de acceso y cualquier transacción activa.

```verum
mount core.database.sqlite.native.l7_api.{Database, DbError,
    open_memory_db, open_readwrite};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // Tres niveles de capacidad: solo lectura / lectura-escritura / administración (DDL).
    let mut db: Database = open_readwrite()?;

    db.execute(&"CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL)".into())?;
    db.execute(&"INSERT INTO users (id, name) VALUES (1, 'alice'), (2, 'bob')".into())?;

    let rows = db.query_all(&"SELECT id, name FROM users ORDER BY id".into())?;
    for row in rows.iter() {
        let _id = row[0].as_int();
        let _name = row[1].as_text();
    }
    Ok(())
}
```

### Niveles de capacidad {#capability-levels}

| Modo | Puede SELECT | Puede INSERT / UPDATE / DELETE | Puede CREATE / DROP / ALTER |
|------|--------------|--------------------------------|-----------------------------|
| `ConnectionMode.CmRead` | ✓ | — | — |
| `ConnectionMode.CmWrite` | ✓ | ✓ | — |
| `ConnectionMode.CmAdmin` | ✓ | ✓ | ✓ |

Intentar una operación por encima de su nivel de capacidad falla de inmediato
con `DbError.DbReadonly` o `DbError.DbAuthDenied`, reportado *antes* de que la
sentencia llegue a la VDBE, de modo que ningún efecto parcial pueda filtrarse.

## L7 — API pública {#l7-public-api}

```verum
public type Database is { conn: Connection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // Manejador de transacción afín — véase la sección Transaction más abajo.
    public fn begin_tx(&mut self)           -> Result<SqliteTransaction, SqliteApiDbError>;
    public fn begin_tx_immediate(&mut self) -> Result<SqliteTransaction, SqliteApiDbError>;
    public fn begin_tx_exclusive(&mut self) -> Result<SqliteTransaction, SqliteApiDbError>;
    public fn commit_tx(&mut self, tx: SqliteTransaction)   -> Result<(), SqliteApiDbError>;
    public fn rollback_tx(&mut self, tx: SqliteTransaction) -> Result<(), SqliteApiDbError>;
    public fn with_transaction<W: SqliteTransactionWork>(
        self, work: W,
    ) -> (Database, Result<W.Output, SqliteApiDbError>);
    public fn with_transaction_immediate<W: SqliteTransactionWork>(
        self, work: W,
    ) -> (Database, Result<W.Output, SqliteApiDbError>);

    public fn close(self);                                        // consumo afín
}
```

### `Transaction` afín {#affine-transaction}

`Transaction` se declara `affine`: permite **como máximo un uso consumidor**.
La declaración no exige el consumo antes de salir del ámbito. `linear` o
`@must_consume` expresan la obligación de consumo local más estricta; estos
manejadores de transacción no tienen ninguna de las dos. Véase
[linealidad](/es/docs/language/linearity).

Los llamadores deben finalizar explícitamente una transacción abierta
manualmente con `commit_tx` o `rollback_tx` y gestionar el error devuelto. Se
trata de un requisito de uso de la API, no de una garantía inferida de
`affine`. Un retorno temprano, un pánico o una cancelación pueden omitir la
llamada terminal. La reversión automática y la limpieza de recursos en esas
rutas no están establecidas para ambos backends de ejecución. Consumir un
token tampoco demuestra que la operación de base de datos haya tenido éxito:
una llamada terminal puede devolver un error después de tomar posesión.

```verum
public type affine Transaction is {
    started_at_depth: Int,    // instantánea de profundidad de tx para comprobación de cordura
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

Defensa en profundidad: `commit_tx` comprueba la profundidad de transacción de
la conexión (impulsada por cada equivalente en servidor de `ReadyForQuery`) y
se niega a ejecutarse si queda un punto de guardado (savepoint) colgante,
devolviendo `DbMisuse(...)` en lugar de corromper el estado de la transacción.

### Transacciones con ámbito {#scoped-transactions}

`Database.with_transaction(work)` toma posesión de una conexión abierta y la devuelve junto con el resultado. Inicia una transacción diferida (`deferred`). `with_transaction_immediate(work)` inicia una transacción inmediata (`immediate`). Si ya hay una transacción abierta, el llamador recibe la misma conexión y un error `DbMisuse`. La transacción abierta previamente permanece activa.

Implemente `SqliteTransactionWork`, declare su tipo asociado `Output` e implemente `run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`. El resultado puede transportar datos en propiedad o una referencia proporcionada por el llamador que sobreviva a la transacción.

Durante `run`, `session.execute(&sql)` ejecuta SQL en la conexión original. `session.query_all(&sql)` lee filas en propiedad y `session.inspect(observer)` presta la base de datos a un observador síncrono que devuelve `Result<(), SqliteApiDbError>`. La operación envolvente posee el control de la transacción. Emitir `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT` o `RELEASE` a través de `session.execute` devuelve `DbMisuse`.

Una sesión de transacción se cierra antes de devolver la conexión. Una sesión retenida devuelve `DbMisuse` en un uso posterior. Un resultado `Ok` confirma las filas modificadas. Un error de confirmación se devuelve al llamador. Un resultado `Err` revierte los cambios de filas y preserva el error de la operación. Los cambios de esquema como `CREATE TABLE` sobreviven a una reversión en el catálogo en memoria de la conexión nativa.

Esta retrollamada crea una tabla y escribe un pago. El llamador utiliza la conexión devuelta para leer el importe confirmado de `41`.

```verum
mount core.base.result.Result;
mount core.database.sqlite.native.l4_vdbe.register.Register;
mount core.database.sqlite.native.l7_api.{
    SqliteApiDbError, SqliteTransactionSession, SqliteTransactionWork, open_admin,
};

const CREATE_PAYMENT: Text = "CREATE TABLE payment (amount INTEGER)";
const READ_PAYMENT: Text = "SELECT amount FROM payment";

type AddPayment is {};
implement SqliteTransactionWork for AddPayment {
    type Output = ();
    fn run(self, session: SqliteTransactionSession) -> Result<(), SqliteApiDbError> {
        session.execute(&CREATE_PAYMENT)?;
        session.execute(&"INSERT INTO payment VALUES (41)")
    }
}

fn payment_total() -> Result<Int, SqliteApiDbError> {
    let db = open_admin()?;
    let (mut committed, result) = db.with_transaction(AddPayment {});
    result?;
    let rows = committed.query_all(&READ_PAYMENT)?;
    if rows.len() == 1 && rows[0].len() == 1 {
        match rows[0][0] { Register.RInt(n) => Result.Ok(n), _ => Result.Ok(0) }
    } else { Result.Ok(0) }
}
```

### Copia de seguridad en línea {#online-backup}

`backup_to_path_in_one_go` copia las páginas SQLite confirmadas, cierra el
destino y vuelve a abrir el archivo completado. Devuelve una instancia `Database`
abierta o un error procedente de la copia, la finalización, el cierre o la
reapertura.

```verum
mount core.base.result.Result;
mount core.database.sqlite.native.l7_api.backup.backup_to_path_in_one_go;
mount core.database.sqlite.native.l7_api.database.{Database, SqliteApiDbError};

fn snapshot_to(source: &Database, path: &Text) -> Result<(), SqliteApiDbError> {
    let snapshot = backup_to_path_in_one_go(source, path)?;
    snapshot.close();
    Result.Ok(())
}
```

Para una copia acotada, `backup_init_to_path(&source, path)` abre el destino.
`backup_init_into(&source, destination)` acepta una base de datos escribible
existente. La instancia afín `BackupSession` devuelta posee ese destino. Pase
la misma conexión de origen a cada `backup_step`. Use `from_n_pages(n)` para
solicitar un lote. Cero no solicita trabajo y un valor negativo solicita todas
las páginas restantes. `session.page_count()` y `session.remaining()` informan
del progreso en páginas.

Un paso final exitoso escribe las páginas preparadas, redimensiona el destino
al tamaño del origen, comprueba su tamaño físico y aplica la política de
sincronización configurada para el destino. Devuelve `BoDone` tras esas
operaciones. Un fallo de E/S devuelve `BoFailed`. Tanto `backup_finish` como
`backup_abandon` transfieren al llamador el destino en propiedad. Una sesión
interrumpida puede contener páginas parciales. Su archivo permanece bloqueado
en exclusiva hasta que el destino devuelto se cierre. `Database.close()` vacía
a disco las páginas pendientes y libera el manejador subyacente. Devuelve unit.
Un fallo de E/S durante la finalización puede dejar el destino parcialmente
escrito.

Los ayudantes de apertura de archivos usan páginas de 4096 bytes. El origen
debe usar diario de reversión y el tamaño de página de su cabecera debe
coincidir con el del paginador. Utilice la misma ruta de archivo que SQLite usa
para cada base de datos y sus diarios. Un lote mantiene un bloqueo SQLite
compartido sobre el origen. Entre lotes, un cambio en el recuento de páginas o
en el contador de cambios de la cabecera SQLite reinicia la copia, incluida una
confirmación que mantenga el archivo con el mismo tamaño. El destino mantiene un
bloqueo SQLite exclusivo desde la inicialización hasta la sincronización final.
Un bloqueo en conflicto, una transacción de origen activa o un paginador sucio
devuelven `DbBusy` en la inicialización.

La operación rechaza un origen o destino con un archivo `-journal` o `-wal`
adyacente, incluidos los diarios retenidos tras un fallo inesperado. Complete
la recuperación con SQLite antes de copiar. Un origen WAL y los cambios SQL
mantenidos en el catálogo o almacén de filas en memoria de la conexión también
devuelven `DbUnsupported`. Una copia cuyo origen y destino sean el mismo archivo
devuelve `DbMisuse`.

### Hooks a nivel de conexión {#connection-level-hooks}

Ocho superficies de observación (`commit` / `rollback` / `update` /
`pre_update` / `authorizer` / `busy` / `progress` / `trace`) se conectan
mediante `Database.set_*_hook`. Prevalece el último suscriptor.

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` se dispara *antes* de que la conexión finalice el COMMIT;
`CdAbort(msg)` lo convierte en un ROLLBACK forzado. El hook de actualización
(`update_hook`) se dispara desde los códigos de operación Insert / Update /
Delete de la VDBE de L4: el registro de mutaciones se captura por cada ejecución
de programa y se reproduce mediante el puente de reescritura de L6 para que los
suscriptores vean tuplas (op, schema, table, rowid) por cada mutación de fila
confirmada.

### Superficie PRAGMA tipada {#typed-pragma-surface}

`db.execute("PRAGMA cache_size = 1000")` sin procesar funciona, pero pierde la
seguridad de tipos: los nombres mal escritos (`cach_size`) no hacen nada en
silencio en SQLite en C. La superficie tipada utiliza la enumeración `PragmaKind`
para que los errores tipográficos sean *errores de compilación*:

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

La superficie genérica (`pragma_get` / `pragma_set`) devuelve / acepta
`PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }`
para llamadores que necesiten mantener el valor de forma abstracta (controlador
CLI, REPL, reproducción del registro de auditoría).

`pragmas.dispatch.execute` también acepta un `PragmaConfig` en memoria.
Resuelve los nombres sin distinguir mayúsculas de minúsculas y acepta un
registro asignado o un argumento entre paréntesis. Leer `pragma_list` devuelve
los nombres del mismo catálogo utilizado para la búsqueda. Los valores no
válidos devuelven `PrError` y conservan la configuración anterior. Por ejemplo,
`page_size` acepta potencias de dos desde 512 hasta 65536. Las operaciones que
necesitan datos de página o esquema, incluida `integrity_check`, devuelven
`PrError` en este punto de entrada.

### E/S incremental de BLOB {#incremental-blob-i-o}

Abra un manejador sobre una celda BLOB o TEXT en una tabla con rowid. Las lecturas copian el rango de bytes solicitado. Las escrituras preservan el tipo de almacenamiento y la longitud en bytes original. Una escritura TEXT que produciría UTF-8 no válido devuelve `DbDataTypeMismatch` y deja la celda intacta.

```verum
mount core.database.sqlite.native.l7_api.database.{Database, SqliteApiDbError};
mount core.database.sqlite.native.l7_api.blob.{blob_open, blob_write, blob_close};

fn replace_first_byte(db: &mut Database, rowid: Int64, value: Byte) -> Result<(), SqliteApiDbError> {
    let handle = blob_open(db, &"main", &"docs", &"body", rowid, true)?;
    let written = blob_write(db, handle, 0, &[value]);
    blob_close(db, handle)?;
    written
}
```

`blob_bytes` devuelve el tamaño registrado al abrir. Una operación vacía sigue comprobando el manejador, el desplazamiento y el permiso de escritura. Un `blob_reopen` fallido invalida el manejador. El almacén de filas nativo actualmente identifica las filas por posición, así que cierre los manejadores antes de eliminar o reordenar filas en la tabla.

### Almacenamiento en caché de ID de sentencias compiladas {#caching-compiled-statement-ids}

El módulo `core.database.sqlite.native.stmt_cache.cache` proporciona
`StatementCache<P>` para llamadores que asignan ID enteros a sentencias
compiladas. Cree uno con `cache_new(capacity, lru())`, `lfu()` o `fifo()`
del módulo hermano `policy`. La caché posee la política suministrada. Para
elegir una política en tiempo de ejecución, pase `borrow_policy(policy)` con
un `&dyn EvictionPolicy` vivo.

`insert` y `lookup` reciben texto SQL y una marca de tiempo monótona en
nanosegundos. Un acierto actualiza la marca de tiempo y el contador de
reutilización de la entrada. Insertar una clave equivalente reemplaza su ID
de programa y registra una reutilización. LRU desaloja la marca de tiempo más
antigua. LFU desaloja la entrada menos usada y desempata por marca de tiempo.
FIFO selecciona por orden de inserción. Una política personalizada puede
inspeccionar `evictable()`, `use_count()` y `last_used_ns()` en cada candidato.
Una caché llena devuelve `CeNoSpace` si la política rechaza desalojar o
selecciona una entrada fijada o fuera de rango.

`pin` protege una entrada frente a desalojos y frente a `clear_unpinned()`.
`stats_snapshot()` informa de aciertos, fallos, desalojos, recuento de
fijadas y capacidad. `CacheKey.positional_parameter_count()` y
`named_parameter_count()` informan de las apariciones de marcadores de posición
anónimos y de los parámetros con nombre distintos.

### Lectura de registros FTS5 {#reading-fts5-postings}

El módulo `core.database.sqlite.native.fts5.index` acepta apariciones a través
de `InvertedIndex.add_posting(term, posting(rowid, column, position))`.
`flush()` mueve el diccionario de términos actual a un segmento L0. Una
llamada posterior a `lookup(&term)` fusiona las apariciones coincidentes de
cada segmento y del búfer vivo en orden ascendente por ID de fila, columna y
posición del token. `PostingList.get(index)` devuelve una aparición opcional con
esas tres coordenadas. `term_frequency()` cuenta apariciones y
`unique_rowids()` cuenta ID de fila con signo distintos.

### Fachada adaptadora Spindle {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` adapta los manejadores explícitos de transacción, la copia de seguridad, los hooks, las PRAGMA y las operaciones sobre blobs a `core.database.common.error.DbError`. Use `begin_tx`, `commit_tx` y `rollback_tx` en el adaptador. Use `core.database.sqlite.native.l7_api.Database` para trabajo de transacción con ámbito.

### Pools de conexiones y liberación {#connection-pools-and-release}

`SqlitePool`, `PgPool` y `MysqlPool` poseen sus configuraciones de adaptador.
`launch` valida los límites y abre el número mínimo configurado de conexiones.
Un mínimo de cero pospone el primer intento de conexión hasta `acquire`. Cuando
un adaptador devuelve un error de apertura, el pool lo reenvía al llamador. Un
`ConnectionPool<C>` personalizado toma una factoría síncrona.

Un `acquire` exitoso devuelve una instancia afín `PooledConnection<C>` con un
nuevo ID de préstamo (checkout). Su conexión y su arena viajan juntas. Devolver
un préstamo sano hace que la misma conexión vuelva a estar disponible para su
reutilización, incluidos los cambios realizados a través de `conn_mut()`.

Ambos métodos de liberación consumen el préstamo. Elija su disposición en cada
ruta de retorno, incluidos los errores.

| Llamada | Comportamiento tras adquirir el bloqueo del pool | Límites |
|---|---|---|
| `release_healthy()` | Reinicia la arena de la conexión, vuelve a encolar la conexión y la arena, decrementa el recuento de préstamos y luego notifica a un hilo en espera. | El llamador proporciona el veredicto de estado sano; esta llamada no realiza una comprobación de salud. |
| `release_discard(reason)` | Destruye la arena, renuncia al valor de la conexión, decrementa el recuento de préstamos y luego notifica a un hilo en espera. | No hay una llamada explícita de cierre del proveedor; descartar el valor no demuestra que sus recursos subyacentes se hayan cerrado. |

Ambos métodos devuelven `()`. Un bloqueo envenenado impide que se actualicen la
cola y los contadores. La salida de ámbito, un pánico y la cancelación pueden
dejar un préstamo pendiente. Detenga las nuevas adquisiciones antes de llamar a
`drain`. Espera a los préstamos pendientes hasta la fecha límite y destruye las
arenas de las conexiones inactivas. La limpieza de la conexión del proveedor
depende del tipo de conexión.

`pool.stats()` devuelve un `PoolStatsSnapshot`. Su campo `idle` cuenta las
conexiones aparcadas. `in_use` cuenta las conexiones prestadas y las reservas
cuya factoría todavía está abriendo una conexión. `total` es su suma.
`total_acquired` cuenta los préstamos exitosos, `total_timeouts` cuenta los
tiempos de espera de adquisición agotados y `total_errors` cuenta las llamadas
fallidas a la factoría. Cada liberación sana incrementa `total_arena_resets`.
Un bloqueo de pool envenenado produce una instantánea con los siete campos
puestos a cero. [Pool de conexiones](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` es una representación de protocolo
afín independiente. Proporciona un constructor y descriptores de acceso, pero
ninguna implementación de `release`, `with_connection` ni `Drop`. No es el
manejador concreto devuelto por estos pools síncronos.

Los pools asíncronos de PostgreSQL y MySQL utilizan guardas afines diferentes:
`AsyncPgPoolGuard` y `AsyncMysqlPoolGuard`. Su `release().await` explícito
intenta un envío por canal; sus cuerpos `Drop` declarados intentan un `try_send`
no bloqueante. Ambos descartan el resultado del envío y ninguno acepta un
veredicto de salud o descarte. Estas implementaciones no establecen un retorno
exitoso ni una temporización correcta del destructor entre la ejecución
interpretada y la nativa, particularmente ante pánico o cancelación. Véanse las
rutas de liberación en `core/database/common/pool_impl.vr`,
`core/database/postgres/async_pool.vr` y `core/database/mysql/async_pool.vr`
para conocer el comportamiento a nivel de código fuente.

### Observación de transferencias COPY {#observing-copy-transfers}

Los escritores de COPY de PostgreSQL y de transferencia masiva de MySQL exponen un `CopyMetricsSnapshot`. Sus métodos `chunks_sent()` y `bytes_sent()` cuentan las escrituras exitosas. `cancellations()` informa de los eventos de cancelación. `last_write_us()` devuelve la hora de la última escritura en microsegundos desde la época Unix, con cero en la inicialización.

`CopyMetrics.clone()` comparte los contadores en vivo. Una instantánea conserva los números copiados y mantiene sus valores mientras continúa la transferencia. Cada contador se muestrea de forma independiente durante las escrituras concurrentes. `microseconds_since_last_write()` devuelve `-1` antes de la primera escritura y fija el tiempo transcurrido a cero si el reloj del sistema retrocedió.

### Reintento de una operación de base de datos {#retrying-a-database-operation}

Use `run_with_retry_sync(policy, body)` para una operación que pueda volver a ejecutarse de forma segura. El cuerpo devuelve `Result<R, DbError>`. El ejecutor devuelve el primer éxito o el error original cuando `DbError.is_retryable()` es falso o se agota el presupuesto de intentos. `RetryPolicy.default()` permite cinco intentos incluido el primero, `aggressive()` permite diez y `disabled()` ejecuta el cuerpo una sola vez. [Política de reintentos](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

Cada reintento extrae un retardo entre cero y el techo exponencial actual. `policy.with_seed(seed)` reproduce los mismos retardos en cada ejecución. Una semilla cero selecciona la secuencia predeterminada. El ejecutor síncrono espera antes del siguiente intento. El ejecutor asíncrono `run_with_retry` acepta el mismo cuerpo y espera al temporizador (`await`). Las variantes `run_with_retry_inspect_sync` y `run_with_retry_inspect` llaman a un observador antes de cada reintento con el número de intento fallido (empezando por uno), el mensaje de error y el retardo seleccionado en milisegundos. [Ejecutores de reintentos](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### Dimensionamiento adaptativo de pools {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` comienza con una conexión por CPU, con un mínimo de una. El techo predeterminado es el doble del tamaño inicial, con un máximo de `Int.MAX`. Suministre las latencias de adquisición en milisegundos a `record_acquire_latency`. Tras observar una latencia positiva, `tick()` compara la latencia suavizada con la latencia mínima registrada. Una diferencia inferior a 3 ms aumenta la recomendación en uno y una diferencia superior a 6 ms la reduce en uno. Los valores entre 3 y 6 ms mantienen el tamaño actual. `resize_count()` cuenta los cambios en el tamaño recomendado. [Configuración de dimensionamiento](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [Supervisor de pool](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### Manejadores de pool tipados por capacidad {#capability-typed-pool-handles}

`Database<P, C>` conserva un pool compartido de tipo `P`. Su marcador `C` selecciona los métodos del adaptador que un manejador puede invocar. El adaptador toma prestado el pool subyacente para el préstamo. Las aplicaciones pueden inspeccionar el marcador mediante `capability_name()` y los indicadores en tiempo de ejecución mediante `capabilities().has(flag)`.

Use `SqliteConnection.query_all(&sql)` para leer cada fila en el orden del resultado. `query_first(&sql)` se detiene tras la primera fila y devuelve una lista vacía cuando la consulta no produce ninguna. Ambos métodos aceptan una referencia compartida a la conexión. Leen resultados de SELECT y PRAGMA de catálogo. Una escritura enviada a través de cualquiera de los dos métodos de consulta devuelve SQLSTATE `25006`. Use `SqliteConnection.execute` para realizar cambios.


Monte los protocolos de operación desde `core.database.sqlite` cuando utilice
un `Database<SqlitePool, C>`. El marcador `C` determina qué operaciones puede
invocar el manejador.

| Protocolo | Capacidad requerida | Operaciones |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`, `query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`, `begin_immediate`, `begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

Una consulta exitosa con cero filas devuelve una lista vacía en `query_rows` y
`Maybe.None` en `query_first`. Cada transacción mantiene un préstamo del pool
hasta que `commit()` o `rollback()` consumen su `SqliteTxScope<SqlitePool>`.
Una base de datos SQLite anónima en memoria pertenece a una única conexión. Un
pool con un máximo de uno preserva sus tablas entre liberaciones sanas.
Descartar esa conexión hace que el siguiente préstamo abra una base de datos
nueva.
[Conexión SQLite](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [Operaciones SQLite en pool](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

Un manejador de administración puede restringirse a acceso de
lectura/escritura/transacción o solo lectura. También puede delegar
explícitamente COPY. El manejador `DbCopy` resultante lleva READ, WRITE y COPY.
Puede restringirse a `DbRead`. Un manejador de notificación de PostgreSQL lleva
READ y NOTIFY. Cree uno a partir de un pool mediante
`notify_database_from_pool`. El servidor de base de datos aplica los privilegios
del rol autenticado para el texto SQL enviado por un método. [Manejador de base de datos](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [Marcadores de capacidad](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### Instantáneas de catálogo {#catalog-snapshots}

PostgreSQL y MySQL exponen `introspect_schema(conn, schema)` en el módulo
`introspect` de cada adaptador. El resultado es un
`core.database.common.schema.SchemaSnapshot`. Use `snapshot.table("", name)`
para buscar una tabla en el esquema predeterminado capturado o pase
explícitamente un nombre de esquema. `schema_diff.diff(before, after)` devuelve
una lista ordenada de cambios y mantiene ambas instantáneas de entrada
disponibles para el llamador.

Las claves foráneas compuestas mantienen cada columna local emparejada con su
columna referenciada correspondiente. El adaptador de PostgreSQL lee esos pares
en orden de restricción, incluso cuando la clave foránea nombra las columnas
referenciadas en un orden distinto al del índice único.

SQLite expone `introspect(&mut conn)` en `core.database.sqlite.introspect`.
Lee la versión del motor desde `sqlite_version()` y comprueba la clase de
almacenamiento y la posición de los campos del catálogo. Una versión ausente,
una fila mal formada o una tabla conocida sin metadatos de columnas devuelven
un error de base de datos. El motor SQL nativo todavía carece de generación de
filas para las PRAGMA de catálogo, por lo que sigue sin haber disponible una
instantánea completa del esquema de SQLite en vivo.

### Entradas del diario de migración {#migration-journal-entries}

El protocolo independiente del proveedor `MigrationStore` en
`core.database.common.migrations.store` toma posesión de la instancia
`JournalEntry` pasada a `upsert_entry(entry)` y `execute_step(sql, entry)`.
Un adaptador puede conservar la fila en su diario una vez completada la llamada.
La sentencia pasada a `execute_step` es un `&Text` compartido. El ejecutor la
toma prestada del plan de migración tanto para los pasos de avance como para
los de reversión.

El adaptador nativo de SQLite informa `migration_atomicity_unavailable` antes de
ejecutar un paso transaccional porque los cambios de esquema sobreviven a la
reversión. Con `transactional` establecido en `false`, ejecuta el SQL y luego
escribe la entrada del diario. Un fallo de SQL lleva el código `migration_sql` y
el diagnóstico subyacente de SQLite.

### Superficie de paridad con Postgres y MySQL {#postgres-mysql-parity-surface}

Los mismos patrones arquitectónicos se extienden a los demás backends:

| Capacidad | SQLite | Postgres | MySQL |
|---|---|---|---|
| Transacción afín | ✓ `Transaction` | ✓ `PgTransaction` | ✓ `MysqlTransaction` |
| Cancelación de consultas | (sqlite3_interrupt) | ✓ `cancel_running_query` | (KILL — pendiente) |
| Pub/sub LISTEN/NOTIFY | (sin equiv.) | ✓ `listen` / `notify` / `take_notifications` | (binlog — pendiente) |
| Ingesta masiva COPY | (lote de transacción) | ✓ `copy_in_text_lines` / `copy_out_bytes` | (LOAD DATA — pendiente) |
| Sentencias preparadas | ✓ `prepare` | ✓ protocolo extendido | ✓ `prepare` / `execute_prepared` |
| Copia de seguridad en línea | ✓ `backup_*` | (pg_basebackup — lado del servidor) | (mysqldump — lado del servidor) |
| Hooks | ✓ commit/rollback/update | (replicación lógica — servidor) | (binlog — servidor) |
| Pragma tipado | ✓ `pragma_*` | (sin equiv.) | (sin equiv.) |
| E/S de BLOB | ✓ `blob_*` | (objetos grandes — pendiente) | (BLOB en servidor) |

### `SqliteApiDbError` — tipo suma etiquetado al estilo SQLSTATE {#sqliteapidberror-sqlstate-style-tagged-sum}

Dos tipos de error distintos viven bajo este módulo y la diferencia importa en
un `match`. Este pertenece a loom, en `core.database.sqlite.native.l7_api`, y
se llama **`SqliteApiDbError`**. El `DbError` ENTRE ADAPTADORES
(`core/database/common/error.vr`) es un tipo suma completamente distinto —
`ConnectionFailed`, `QueryFailed`, `DecodeFailed`, `EncodeFailed`,
`TimedOut`, `Cancelled`, `RefinementViolated`, `PoolFailure`,
`AuthFailed`, `Adapter`— y es el que lanza un adaptador de Postgres o MySQL.

Los adaptadores pueden construir un `DbError.QueryFailed` con un `SqlState` a
partir de `SqlState.parse`, que acepta cinco letras ASCII en mayúsculas o
dígitos. `state.code()` toma prestado el texto validado. Para un error
específico del proveedor, `AdapterSpecific.new(adapter, code, message, retryable)`
registra el código y el mensaje de diagnóstico propios del adaptador. Sus
descriptores de acceso `code()` y `message()` toman prestados esos valores. Los
mensajes del proveedor pueden contener detalles del servidor.

El adaptador de SQLite conserva el mensaje nativo para `IOERR` y `CANTOPEN`.
Ambos producen un `DbError.Adapter` no reintentable. La contención de bloqueos
(`BUSY` o `LOCKED`) permite reintentar. Una sentencia interrumpida produce
`DbError.Cancelled`, y un fallo de restricción lleva SQLSTATE `23000`.

Los servicios pueden usar `DbError.is_retryable()` para tomar decisiones de
reintento y `as_constraint_violation()` para fallos de restricción
estructurados. La violación devuelta expone `kind()` y `detected_at()`, además
de `column()` y `predicate()` opcionales. Un refinamiento del lado del cliente
proporciona su columna y predicado. Una violación del lado del servidor deriva
su tipo a partir de SQLSTATE y puede proporcionar un nombre de restricción entre
comillas en `predicate()`.

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // contención de bloqueo; reintentar
    | DbLocked                     // bloqueo mantenido por otra transacción
    | DbOutOfMemory
    | DbReadonly                   // intento de escritura en conexión de solo lectura
    | DbInterrupted                // cancelación del usuario
    | DbIoError(Text)              // fallo subyacente del VFS
    | DbCorrupt(Text)              // suma de comprobación de página / violación de formato
    | DbFull                       // disco lleno
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // violación del contrato de API (error del llamador)
    | DbAuthDenied
    | DbBindRange(Int)             // índice de parámetro fuera de rango
    | DbNotADatabase
    | DbCompileError(CompileError) // analizador sintáctico / resolutor / planificador
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // característica SQL aún no implementada
```

La correspondencia de los errores de L6 a `SqliteApiDbError` se realiza en
`db_error_from_conn`: `ConnectionError.NotWritable` de L6 se convierte en
`DbReadonly`, `NotAdmin` se convierte en `DbAuthDenied`, y así sucesivamente.
Los errores de ejecución de la VDBE de nivel inferior se envuelven bajo
`DbStmtError`.

## L0 — sistema de archivos virtual {#l0-virtual-filesystem}

El protocolo `VfsProtocol` abstrae el almacenamiento; el código de producción y
el de pruebas se comunican con esta superficie de manera uniforme.

```verum
public type VfsProtocol is protocol {
    type File;
    fn open(&self, path: &Text, flags: OpenFlags) -> Result<Self.File, VfsError>;
    fn delete(&self, path: &Text, sync_dir: Bool) -> Result<(), VfsError>;
    fn access(&self, path: &Text, kind: AccessKind) -> Result<Bool, VfsError>;
    fn full_pathname(&self, path: &Text) -> Result<Text, VfsError>;
    fn random_bytes(&self, len: Int) -> Result<List<Byte>, VfsError>;
    fn current_time(&self) -> Timestamp;
    fn get_last_error(&self) -> Maybe<VfsError>;
    fn sleep_us(&self, micros: Int);
};
```

Cada proveedor declara su tipo asociado `File`. Los registros compartidos
`OpenFlags`, `SyncFlags`, `DeviceFlags`, `Timestamp` y `ShmLockFlags` exponen
sus campos para que los proveedores puedan leer solicitudes e informar de
capacidades. `VfsError` expone `kind` y `message` para que los llamadores
gestionen fallos de almacenamiento. `flags_default`, `flags_rwc`, `flags_ro`,
`sync_default`, `sync_full` y `device_flags_default` proporcionan los valores
iniciales correspondientes.

| Backend | Propósito |
|---------|-----------|
| `MemDbVfs` | Puramente en memoria para bases de datos `:memory:` y ejecuciones DST |
| `MockVfs` | Inyección de fallos (`pwrite_returns_short`, `fsync_fails`, retardos programados) para pruebas de determinismo |
| `PosixVfs` | Backend de producción para Linux / macOS; `open` + `pread` + `pwrite` + `fsync` + bloqueo consultivo POSIX |
| `Win32Vfs` | Pendiente: manejadores de archivos Win32 + `LockFileEx` |

### Bloqueo de SQLite de cinco estados {#five-state-sqlite-locking}

La máquina de estados de bloqueo a nivel de archivo de SQLite está modelada en `core.database.sqlite.native.l0_vfs.locking`:

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (lectura)
    Shared --> Reserved: acquire_reserved (intención de escritura)
    Reserved --> Pending: acquire_pending (esperar exclusivo)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST` y `SHARED_SIZE` coinciden con
las constantes de desplazamiento en bytes de la especificación del formato de
archivo de SQLite, de modo que la disposición en disco es compatible en ida y
vuelta con C-SQLite.

## L1 — paginador (actor) {#l1-pager-actor}

El paginador posee la caché de páginas y el diario WAL / de reversión. Se
ejecuta como un actor supervisado —cada lectura / escritura / `begin_tx` /
`commit` pasa por un buzón tipado—, lo que significa que:

- Los lectores concurrentes comparten una instantánea mediante el WAL sin bloquearse.
- Una solicitud mal formada nunca provoca un pánico en el actor: las
  comprobaciones de invariantes se ejecutan antes de confirmar la mutación.
- La creación de puntos de control (checkpointing) se ejecuta en su propio
  actor hermano; la contrapresión viaja a través del tamaño del buzón del
  actor, no mediante un mutex global.

## L2 — capa de registros {#l2-record-layer}

Registros codificados con varint y las reglas de coerción de «afinidad de
tipos» de SQLite (`TEXT`, `NUMERIC`, `INTEGER`, `REAL`, `BLOB`). La
intercalación (collation) es conectable mediante el protocolo `Collation`;
`BINARY`, `NOCASE` y `RTRIM` vienen integradas en el árbol.

## L4 — VDBE {#l4-vdbe}

La VDBE es una máquina virtual de bytecode SSA por registros, la misma máquina
abstracta que utiliza la implementación en C de SQLite. Los programas compilados
por L5 se ejecutan en L4 mediante `PreparedStatement.step()`, que devuelve uno
de los siguientes valores:

```verum
public type StepResult is
    | Done                     // sentencia completada
    | Row(Int, Int)            // inicio de fila + número de columnas; llame a column(i) para leer
    | Yield                    // cesión de corrutina (CTE recursivo, disparadores)
    | ExecError(Int, Text);    // código de error extendido de SQLite + mensaje
```

La canalización SSA opcional eleva un programa de registros con
`lift_vdbe_to_ssa(&program)`. Devuelve `Result<SsaProgram, Text>`. Un programa
exitoso puede optimizarse o pasarse a `lower_ssa_to_vdbe`. En una bifurcación o
bucle, la lectura de un registro utiliza el valor de la arista que realmente
entró en el bloque. Una lectura de registro anterior a su primera escritura
utiliza su valor inicial de `VdbeState`. Los estados nuevos inicializan los
registros a SQL `NULL`, y `set_reg` puede suministrar una entrada explícita
antes de la ejecución. La elevación devuelve un error con la dirección de la
instrucción cuando encuentra una operación no soportada, como la vinculación de
un parámetro posicional.

## L5 — interfaz SQL {#l5-sql-frontend}

Canalización clásica: analizador léxico → analizador sintáctico → AST →
resolutor (vinculación de nombres + afinidad de tipos) → planificador (modelo
de costes en el espacio de búsqueda) → generador de código (bytecode VDBE).
Actualmente cubre:

| Categoría | Superficie |
|-----------|------------|
| DDL | `CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`, `DROP INDEX` |
| DML | `INSERT`, `UPDATE`, `DELETE`, `SELECT` (joins, subconsultas, CTE) |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`, `COMMIT`, `ROLLBACK` |
| Expresiones | aritmética, comparación, `IS NULL`, `IN (…)`, `CASE … WHEN`, funciones escalares integradas |

El analizador sintáctico SQL nativo acepta `ON CONFLICT … DO NOTHING` y
`ON CONFLICT … DO UPDATE SET …` en un `INSERT`. Conserva el orden de las
cláusulas de conflicto, sus predicados `WHERE` y expresiones como
`excluded.name`. Ejecutar cualquiera de las dos formas a través de la base de
datos nativa devuelve un error de planificación antes de que cambie ninguna fila.

Las características SQL extendidas (CTE recursivo, `WITHIN GROUP`, `OVER (…)`,
FTS, RTree) se exponen a través del catálogo `core.database.sqlite.native`: el
motor reconoce las formas de palabras clave y devuelve un diagnóstico
estructurado de *característica no soportada* para que los llamadores puedan
detectarlo y usar una alternativa en lugar de sufrir un fallo en mitad de la
consulta.

## L6 — sesión {#l6-session}

`Connection` contiene:

- el `SqliteFile` abierto (mediante L0)
- el manejador del paginador (referencia de actor)
- un `SchemaCache`: catálogo en memoria de tablas / índices / disparadores,
  actualizado por DDL
- máquina de estados de transacción (`TxState.Autocommit` / `Deferred` /
  `Immediate` / `Exclusive`)

`PreparedStatement.sql_text()` toma prestado el SQL original del programa
compilado. Preserva los espacios en blanco y los comentarios entre reinicios de
sentencia. SQLite resuelve cada nombre de tabla contra el catálogo de la
conexión cuando prepara una sentencia. Las lecturas, inserciones,
actualizaciones y eliminaciones se dirigen a las filas de esa tabla. Una
consulta compuesta puede leer varias tablas en la misma conexión. Cada
sentencia preparada lee una instantánea de las filas en memoria para las raíces
de sus tablas. Cerrar o volver a abrir un cursor conserva los cambios de la
sentencia. Después de que un escritor manual alcance `StepResult.Done`, pase la
sentencia a `Database.flush_statement`. Devuelve la sentencia si tiene éxito.
Una sentencia fallida deja intactas las filas de la conexión. Si otra sentencia
ha modificado la misma raíz, vuelva a preparar el escritor a partir de las
últimas filas.

La API de transacciones de la conexión restaura sus filas en memoria al
revertir y las conserva al confirmar. El cursor en memoria identifica una fila de
tabla por su posición. Eliminar una fila anterior puede cambiar el ROWID
notificado de la fila.

### Proveedores de tablas virtuales {#virtual-table-providers}

Un proveedor implementa `VirtualTable` de
`core.database.sqlite.native.vtabs.protocol`. Sus métodos `create` y `connect`
devuelven un `VtabSchema` que describe las columnas, sus afinidades y qué
columnas están ocultas. En `best_index`, el proveedor lee las restricciones y el
orden solicitado desde `IndexInfo`. Para cada restricción que acepta, establece
la entrada `constraint_usage` correspondiente. Un `arg_slot` positivo asigna un
argumento basado en uno al método `filter` del cursor. Cero deja la restricción
sin usar. Establezca `omit` únicamente cuando el cursor haga cumplir la
restricción por sí mismo.

## Observabilidad {#observability}

Cada capa emite tramos de seguimiento (tracing spans):

| Capa | Nombre del tramo |
|------|------------------|
| L7 | `db.prepare`, `db.execute`, `db.query` |
| L5 | `sql.compile`, `sql.plan` |
| L4 | `vdbe.run`, `vdbe.opcode.<NAME>` (condicional a SQLITE_DEBUG) |
| L1 | `pager.read`, `pager.write`, `pager.checkpoint`, `wal.append` |
| L0 | `vfs.read`, `vfs.write`, `vfs.fsync` |

Contadores de métricas:

- `db_query_total{kind="select|dml|ddl|tx"}`
- `db_query_duration_seconds` (histograma)
- `pager_cache_hits_total`, `pager_cache_misses_total`, `pager_wal_frames_total`
- `wal_checkpoint_duration_seconds`

## Inventario de catálogos {#catalogue-inventory}

Además de las ocho capas de ejecución, loom incluye ~360 módulos de *catálogo*:
definiciones puras de datos y predicados de la superficie de SQLite. Cada
catálogo codifica una característica bien conocida (una pragma, una C-API, una
función SQL integrada, una familia de códigos de operación) como tipos suma
tipados + clasificadores + ayudantes puros, de modo que las capas de
planificador / VDBE / API puedan citarlos textualmente y el conjunto de
pruebas de conformidad pueda fijar bytes / códigos / valores predeterminados
concretos.

Los catálogos están organizados de forma flexible por tema:

| Tema | Ejemplos | Cantidad |
|------|----------|----------|
| **Superficie C-API** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` | ~80 |
| **PRAGMAs** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` | ~30 |
| **Operadores SQL / funciones integradas** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` | ~25 |
| **Detalles de tablas virtuales (vtab)** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `fts5_offsets_fn_api`, `dbpage_writeguard_api` | ~25 |
| **Partes de planificador / VDBE** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` | ~30 |
| **Internos de paginador / WAL / árbol B** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `xshm_barrier_doc`, `lock_modes`, `iocap_flags` | ~30 |
| **Sesión / changeset / RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` | ~15 |
| **Extensiones JSON1 / FTS5 / RTree** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` | ~15 |
| **Codificación / valores / tipos** | `varint_encode_api`, `serial_type_api`, `record_*`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `expr_collation_carry`, `unicode_class_collations`, `utf16_codec` | ~20 |
| **Superficie DDL / DML** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api`, `pragma_*` | ~50 |
| **Diagnóstico / introspección** | `dbstatus_op_codes`, `db_status_api`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `cell_size_check_pragma`, `eqp_node_emitter`, `bytecode_vtab_row_shape`, `random_vtab_api`, `random_bytes_stream_api`, `dbsig_path_helper`, `print_format_api`, `printf_api`, `sqlite3_str_builder_api`, `bytecode_vtab_api`, `column_origin_name_api` | ~25 |
| **Varios / catálogos de las oleadas 1-30** | `sqlar_api`, `csv_vtab_api`, `dbpage_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `iocap_flags`, `shm_flags`, `access_flags`, `sync_flags`, `lock_modes`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `scanstatus_v2`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api`, `master_journal_api`, `transition_table_api` | ~40 |

El constructor de cadenas de SQLite cuenta bytes. Si una adición excediera su
límite, el constructor conserva el contenido anterior e informa `SQLITE_TOOBIG`.
Las adiciones posteriores preservan ese error hasta `reset`. Esto se aplica
tanto a las adiciones de texto como a los bytes individuales repetidos.

Use `finish_bytes` para tomar posesión de la lista de bytes, incluidos los
bytes NUL incrustados o UTF-8 no válido. Use `finish` para leer un resultado de
texto. Valida los bytes acumulados y devuelve `FErr(SQLITE_MISMATCH)` para
UTF-8 no válido.

## Inventario de archivos capa por capa {#layer-by-layer-file-inventory}

| Capa | Archivos | Aspectos destacados |
|------|----------|---------------------|
| **L0 VFS**       | 9   | `posix_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr` |
| **L1 Paginador** | 12  | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `journal/` |
| **L2 Registros** | 7   | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 Árbol B**   | 7   | `btree.vr`, `cursor.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `integrity.vr` |
| **L4 VDBE**      | 7   | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr` |
| **L5 SQL**       | 15  | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `codegen.vr`, `compile.vr` |
| **L6 Sesión**    | 5   | `connection.vr`, `statement.vr`, `schema_cache.vr`, `bridge.vr` |
| **L7 API**       | 2   | `database.vr` |

El motor suma aproximadamente 62 archivos; incluyendo catálogos y ayudantes, el
árbol completo compatible con SQLite ronda los ~1.400 archivos.

## Convenciones de nomenclatura {#naming-conventions}

Los autores de catálogos siguen una disciplina de nomenclatura pequeña pero
estricta que mantiene limpio el grafo de importaciones y evita el
ensombrecimiento accidental de los tipos de la biblioteca estándar:

1. **Nombres reservados — nunca reutilizar como tipo de catálogo.** `Result`,
   `Maybe`, `List`, `Map`, `Set`, `Bytes`, `Iterator`, además de los
   constructores de variantes `Ok`, `Err`, `Some`, `None`. Un
   `public type Result is | RNull | RText` dentro de un catálogo ensombrece en
   silencio `core.Result<T, E>` para cualquier hermano que importe ambos, y el
   mensaje de error posterior es `"Unknown variant constructor 'Ok'.
   Available variants: [RNull, RText]"`, fácil de pasar por alto. Use un nombre
   con prefijo del proyecto, como `JournalSizeResult`, `OctetLengthResult`,
   `CacheflushResult`.
2. **Nombres de módulos — singular, snake_case, ≤ 24 caracteres.** Prefiera
   `<domain>_<aspect>_api` (`prepare_v3_flags_api`,
   `db_release_memory_per_conn_api`) cuando el módulo refleje una superficie
   C-API, o `<feature>_<piece>` (`json_group_array_fn`, `wal_frame_layout`)
   cuando refleje una característica.
3. **Variantes — con prefijo de dominio.** Una enumeración `Mode` que pueda
   coexistir con otro `Mode` de un módulo hermano recibe variantes con prefijo:
   `LmNormal` / `LmExclusive` para `locking_mode_pragma.Mode`,
   `JmDelete` / `JmWal` para `journal_mode_pragma_api.JournalMode`.
4. **Nombre de submódulo `mod_`** cuando el nombre natural (`mod`, `module`,
   `iter`, `next`) colisiona con una palabra clave de Verum o un protocolo de
   la biblioteca estándar — véase `concat_ws_fn.fn_`, `format_fn.spec_`.

Una barrera de protección recorre el árbol de catálogos en cada ejecución de CI
y falla cuando se redefine cualquier nombre reservado.

## Compilación y cobertura {#build-coverage}

| Superficie | Cobertura |
|------------|-----------|
| Catálogos / superficie tipada | ~1.400 archivos `.vr`, ~368 módulos de catálogo a través de 8 capas del motor; 511 pruebas rápidas `@test: typecheck-pass` en verde |
| Pruebas de conformidad en tiempo de ejecución | 5 pruebas rápidas `@test: run-*`: `l0_vfs/memdb_open_write_read.vr`, `l1_pager/page_roundtrip.vr`, `l2_record/varint_roundtrip.vr`, `l2_record/crc32_vectors.vr`, `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| Corpus diferencial frente a C-SQLite | 4 casos de prueba SQL en `vcs/differential/sqlite/cross-impl/sql/` (`create+insert+select`, `transaction`, `join+aggregate`, `window+cte`); controlador en `vcs/differential/sqlite/compare.sh` |
| Pruebas de rendimiento | 1 caso de prueba macro en `vcs/benchmarks/macro/db_query.vr` |
| Verificación | `@verify` descarga los invariantes de equilibrio del árbol B + cabecera del WAL |

## Higiene de compilación {#build-hygiene}

Dos barreras de protección de CI hacen cumplir los invariantes más críticos:

1. **Higiene de nomenclatura.** Una barrera de protección de CI recorre
   `core/database/sqlite/native/` y falla cuando cualquier catálogo define
   `public type X is …` para cualquier nombre en
   `{Result, Maybe, List, Map, Set, Bytes, Iterator, Slot, Ok, Err,
   Some, None}`: todos viven en la biblioteca estándar y ensombrecen en
   silencio cuando se redefinen.

2. **Determinismo de la generación de código VBC.** Una barrera de protección de
   CI lanza dos procesos hijos `vtest` sobre un caso de prueba fijo y afirma
   firmas idénticas byte a byte de `(código de salida, stderr)`. El diseño de
   dos procesos es deliberado: cada hijo recibe una semilla de tabla hash
   nueva, de modo que cualquier iteración sin ordenar recién introducida en la
   canalización de generación de código hace fallar la prueba.

## Limitaciones conocidas {#known-limitations}

* **Ida y vuelta multipágina del paginador** — `memdb_pager_roundtrip.vr` está
  declarado como `@test: typecheck-pass` en lugar de `run-*`: la ida y vuelta
  multipágina no termina en el control registrado. La comprobación de tipos
  tardó menos de un segundo, pero la ejecución no produjo salida en tres
  minutos, incluido el primer `print` en `main`. La causa sigue sin
  identificarse; esto no establece un cuello de botella en el paginador ni en
  el crecimiento de colecciones.

  Un control independiente de 512.000 elementos `List<Byte>.push` finalizó en
  pocos segundos de un solo dígito. Reproduzca la comparación con:

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  Estos son controles registrados, no una garantía de rendimiento. El control
  de una sola página `page_roundtrip.vr` finalizó; no establece cobertura
  multipágina.

* **`PosixVfs`** — listo para producción: las rutas reales de BD pasan por
  `safe_open_raw` para sortear una recursión del intérprete de Nivel 0 en la
  coerción de parámetros `&[Byte]`. Las 5 primitivas críticas de L0
  (`random_bytes`, `current_time`, `file_size`, `truncate`, `access`) están
  conectadas a llamadas al sistema reales; la integración de `core.sys.locking`
  y `core.sys.durability` está implementada. La ruta shm (`MappedFileShm`)
  para el índice WAL entre procesos sigue pendiente.

* **Paridad de formato de archivo con C-SQLite** — un banco de diagnóstico
  local ignorado por Git abre archivos reales de SQLite 3.x de extremo a
  extremo a través de la ruta VFS de producción; la escalera completa
  `parse_header → schema_walker → SELECT` es el siguiente paso de diagnóstico
  (DIAG-3..6 en la cola de tareas).

* **Coerción de parámetros `&[T]` del intérprete VBC** — el intérprete de
  Nivel 0 recursiona hasta profundidad 16384 al pasar un slice como argumento de
  función. Solución temporal: proporcionar una entrada paralela `_raw` que
  tome `&Byte` en lugar de `&[Byte]`; `PosixVfs.open` pasa por `safe_open_raw`
  por este motivo. La solución real reside en la maquinaria de paso de
  argumentos slice de VBC (pendiente en RUNTIME-3-DEEPER).

* **Métodos de bloques `impl` entre módulos en la stdlib.** La función
  `compile_module_items_lenient` del generador de código VBC puede omitir en
  silencio métodos de bloques `impl` cuyos cuerpos referencian funciones de
  otros módulos que no están en ámbito en el sitio de llamada. Los métodos
  omitidos aparecen en tiempo de carga del módulo como advertencias de la
  forma

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  Solución temporal: añada el módulo faltante a la lista `mount` del
  consumidor (por ejemplo, `mount core.database.sqlite.native.l5_sql.{parse_one}`
  junto con `mount core.database.sqlite.native.l7_api.*`).

## Véase también {#see-also}

- [`Loom — Análisis profundo del motor SQLite`](./database-sqlite-architecture) —
  disección capa por capa de la pila de ocho estratos desde L0 (VFS) hasta L7
  (API pública), los contratos reales que transporta cada frontera ascendente
  y la superficie de catálogos que se sitúa junto al motor.
- [`core.database.postgres`](./database-postgres) — controlador PostgreSQL v3
  en Verum puro: SCRAM-SHA-256, protocolo extendido, `PgTransaction` afín,
  cancelación de consultas, LISTEN/NOTIFY, transmisión COPY.
- [`core.database.mysql`](./database-mysql) — controlador del protocolo binario
  MySQL 8.0 en Verum puro: `caching_sha2_password`, sentencias preparadas
  COM_STMT_PREPARE, `MysqlTransaction` afín.
- [`stdlib/encoding`](/es/docs/stdlib/encoding) — donde reside el códec varint.
- [`stdlib/runtime`](/es/docs/stdlib/runtime) — primitivas de árbol de
  supervisores utilizadas por el actor paginador.
- [`stdlib/mem`](/es/docs/stdlib/mem) — arena CBGR que respalda la caché de
  páginas.
