---
sidebar_position: 43
title: "core.database.mysql — driver MySQL 8 in puro Verum"
description: "Implementazione in puro Verum del protocollo binario MySQL 8 — nessuna libmysqlclient, nessuno shim FFI. Transazioni affini, prepared statement COM_STMT_PREPARE/EXECUTE, autenticazione caching_sha2_password, algebra degli insiemi GTID e streaming CDC del binlog."
status: partial
status_detail: "Ring 5 (domain). La copertura nell'interprete in core-tests/database/mysql include auth/caching_sha2, adapter, async_binlog, async_binlog_consumer, async_connection, async_pool, async_prepared_session, async_typed_database, binlog, binlog_rows, config, connection, decimal_codec, error, gtid, json_binary, load_data_csv, pool, prepared, stmt_cache, transaction, typed_database, typed_prepared, typed_row, wkb_decoder e wire/{backend, frame, frontend, types}; lo streaming asincrono live del binlog e i percorsi di rete richiedono una validazione separata."
locale: "it"
canonicalId: "stdlib/database-mysql"
canonicalSha256: "9431cf65d8caeddf"
slug: "/it/docs/stdlib/database-mysql"
---

# `core.database.mysql` — driver MySQL 8 in puro Verum {#core-database-mysql-pure-verum-mysql-8-driver}

**Ring 5 (`domain`) — Driver in puro Verum per il protocollo binario MySQL 8.0**

`core.database.mysql` — nome in codice **spindle (backend mysql)** — è
un'implementazione in puro Verum del protocollo binario MySQL 8.0. Il suo
codificatore e decodificatore non utilizzano alcuno shim FFI basato su
`libmysqlclient`. Ciò non rimuove le dipendenze del
[runtime di rete](./net.md) sottostante.

L'adattatore implementa i protocolli multi-vendor definiti in
`core.database.common.protocol` (`Adapter`, `Connection`, `Transaction`
affine, `Pool`, `Row`, `Params`), in modo che il codice degli handler sia
portabile tra i backend SQLite / Postgres / MySQL — vedere
[la tabella delle funzionalità multi-vendor](./database#postgres-mysql-parity-surface).

## Scegliere una superficie del driver MySQL {#choosing-a-mysql-driver-surface}

| Esigenza | Usa | Superficie principale |
| --- | --- | --- |
| Query sincrone, autenticazione `caching_sha2_password` e pooling esplicito | `core.database.mysql.{connection, pool}` | `MysqlConfig`, `connect`, `MysqlConnection`, `MysqlPool`, `MySimpleQueryResult` |
| Connessioni asincrone non bloccanti, pool, sessioni preparate in cache e handle tipizzati | `core.database.mysql.{async_connection, async_pool, async_prepared_session, async_typed_database}` | `AsyncMysqlConnection`, `AsyncMysqlPool`, `AsyncMysqlPreparedSession`, `async_mysql_database_from_pool` |
| Transazioni esplicite o con ambito di callback, livelli di isolamento e savepoint | `core.database.mysql.transaction` | `with_transaction`, `MysqlTransaction`, `MyTxOpts`, `AsyncMysqlTxScope`, `savepoint` |
| Prepared statement parametrizzati del protocollo binario (`COM_STMT_PREPARE` / `EXECUTE`) | `core.database.mysql.{prepared, stmt_cache, typed_prepared}` | `StmtParam`, `prepare`, `execute_prepared`, `typed_prepared_rows`, `MysqlStmtCache` |
| `LOAD DATA LOCAL INFILE` in blocco, streaming CDC del binlog e checkpointing GTID | `core.database.mysql.{load_data_csv, binlog, binlog_rows, gtid}` | `load_data_local_async`, `AsyncMysqlBinlogStream`, `attach_table_map_cache`, `GtidSet`, `parse_gtid_set`, `BinlogConfig` |
| Decodifica di `DECIMAL` binario MySQL e geometrie spaziali WKB/EWKB → GeoJSON | `core.database.mysql.{decimal_codec, wkb_decoder, typed_row}` | `encode_mysql_decimal`, `decode_mysql_decimal_to_bigdecimal`, `decode_wkb`, `decode_geometry_with_srid`, `MysqlTypedRow` |
| Codice indipendente dal fornitore portabile tra SQLite, PostgreSQL e MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Avvio rapido {#quick-start}

### Builder di configurazione puro (eseguibile senza un server di database) {#pure-mysql-config}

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

### Connessione ed esecuzione di una query {#connecting-and-querying}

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

## Livelli architetturali {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  API PUBBLICA         MysqlConnection, MysqlTransaction  │
├─────────────────────────────────────────────────────────────┤
│ L6  SESSIONE             prepared statement (prot. binario) │
├─────────────────────────────────────────────────────────────┤
│ L5  COMANDI              COM_QUERY / COM_STMT_PREPARE /     │
│                          EXECUTE / CLOSE / RESET / PING     │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTH                 caching_sha2_password (predefinito)│
├─────────────────────────────────────────────────────────────┤
│ L3  FRAME DI RETE        MysqlPacket (prefisso lunghezza)   │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  tramite core.net.tls               │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  tramite core.net.tcp.TcpStream     │
└─────────────────────────────────────────────────────────────┘
```

## Apertura di una connessione {#opening-a-connection}

```verum
mount core.database.mysql.{MysqlConfig, MysqlConnection, connect};

// `new` accetta i cinque campi di connessione in modo posizionale.
let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
    .with_connect_timeout_ms(5000);

// `with_character_set` accetta l'id NUMERICO di collation, non un nome —
// il valore predefinito è 255 (utf8mb4_0900_ai_ci).
let cfg = cfg.with_character_set(255);

// Oppure, per un'istanza locale temporanea:
let cfg = MysqlConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Una `MysqlConfig` posseduta implementa `Send` e può essere spostata sul thread che apre la connessione.

`core.database.mysql.async_connection.connect(&cfg, capacity).await` restituisce un handle dopo l'autenticazione. I suoi cloni condividono l'ID di connessione ricevuto nel saluto del server. Il worker preserva il conteggio delle righe interessate restituito dal server. `cancel_running_query().await` apre una seconda connessione utilizzando le credenziali originali e invia `KILL QUERY` con tale ID. `close().await` invia `COM_QUIT` sulla sessione primaria.

`with_connect_timeout_ms` imposta il budget di connessione TCP in millisecondi. Il
valore predefinito è 10.000. Un tentativo di connessione scaduto restituisce `DbError.TimedOut`
con fase `TpConnect`. Una connessione rifiutata restituisce `DbError.ConnectionFailed`
con causa `CekConnectRefused`.

`AsyncMysqlPool.launch` accetta un massimo positivo e un minimo compreso tra
zero e tale massimo. Un minimo pari a zero avvia un pool vuoto e rinvia la prima
connessione fino al checkout. Una dimensione non valida restituisce l'errore dell'adattatore
`ASYNC_POOL` prima di aprire una connessione.

I checkout sincroni di `MysqlPool` richiedono un rilascio esplicito come sano o
da scartare. `AsyncMysqlPoolGuard` utilizza un percorso di restituzione distinto basato su canali;
la proprietà affine non stabilisce una pulizia automatica. Vedere
[pool di connessioni e rilascio](./database#connection-pools-and-release).

`async_mysql_database_from_pool(pool)` restituisce un `Database<AsyncMysqlPool, DbReadWriteTx>`.
Importare `AsyncMysqlTransactions` da `core.database.mysql` per chiamare `begin().await`
o `begin_with_opts(&opts).await`. Entrambi restituiscono un `AsyncMysqlTxScope`. Eseguire gli statement
su `tx.conn_ref()` e chiudere lo scope con `tx.commit().await` o `tx.rollback().await`.

Importare `AsyncMysqlReadDatabase` per `query_simple` e `AsyncMysqlWriteDatabase` per
`execute_simple`. Un handle `DbRead` può interrogare righe. Avviare una transazione richiede
`CanTx`, ed eseguire una scrittura richiede `CanWrite`.

L'esecuzione di una query semplice restituisce `MySimpleQueryResult`. Chiamare `result.rows()` per prendere in prestito
le righe nell'ordine del server. Una query senza righe corrispondenti restituisce una lista vuota.

## `MysqlTransaction` affine {#affine-mysqltransaction}

`MysqlTransaction` è dichiarato `affine`, senza alcun requisito `@must_consume`:
consente al massimo un utilizzo consumante. I chiamanti devono terminare esplicitamente
le transazioni manuali tramite `commit_tx` o `rollback_tx` e gestire
l'errore restituito. Il modificatore non rifiuta ogni chiamata terminale dimenticata
né stabilisce una pulizia all'uscita dallo scope. Vedere
[proprietà delle transazioni e limiti di pulizia](./database#affine-transaction).

`with_transaction` tenta il commit in caso di risultato ordinario `Ok` della callback
e un rollback best-effort in caso di `Err`, conservando l'errore originale del corpo se anche il rollback
fallisce. Non installa una guardia contro panic o cancellazione. Le chiamate terminali
consumano il token anche in caso di errore; recuperare o scartare la connessione
prima di riutilizzarla. Di seguito le opzioni specifiche per MySQL:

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

`MyTxOpts` mantiene privati i propri campi e seleziona il livello di isolamento e la modalità di accesso tramite `my_tx_opts_default()`, `.with_isolation(...)` e `.with_mode(...)`:

| Opzione | Valori |
|---|---|
| `isolation: MyTxKind` | `MyTkRepeatableRead` (predefinito del driver), `MyTkReadCommitted`, `MyTkReadUncommitted`, `MyTkSerializable` |
| `mode: MyAccessMode` | `MyAmReadWrite` (predefinito), `MyAmReadOnly` |

`MyTxOpts.begin_statements()` restituisce i due comandi nell'ordine di esecuzione.
Ad esempio, le opzioni serializzabili in sola lettura producono
`SET TRANSACTION ISOLATION LEVEL SERIALIZABLE` seguito da
`START TRANSACTION READ ONLY`. Il driver sincrono attende la prima
risposta prima di inviare il secondo comando sulla stessa connessione. Il driver asincrono
esegue entrambi i passaggi in un'unica richiesta all'attore. Entrambi restituiscono un handle
di transazione solo dopo che il server ha accettato entrambi i comandi. L'impostazione di isolamento
si applica solo alla transazione successiva. [Caratteristiche delle transazioni MySQL](https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html)

## Prepared statement (protocollo binario) {#prepared-statements-binary-protocol}

3–5× più veloci rispetto al protocollo testuale `COM_QUERY` sulle query ripetute
E l'unica superficie sicura per valori parametrizzati (la concatenazione
nel protocollo testuale espone a SQL injection).

```verum
mount core.database.mysql.{
    typed_prepared_rows, StmtParam, param_null, param_int, param_text, param_blob, param_double,
};

let stmt = conn.prepare(&"SELECT id, name FROM users WHERE age > ? AND active = ?")?;

let mut params: List<StmtParam> = List.new();
params.push(param_int(18 as Int64));
params.push(StmtParam.SpTinyInt(1));       // BOOL → MY_TYPE_TINY (param_int emette SpLongLong / MY_TYPE_LONGLONG)

let result = conn.execute_prepared(&stmt, &params)?;
let rows = typed_prepared_rows(&result, &stmt)?;

conn.close_prepared(&stmt)?;
```

`MysqlStmtCache.lookup(&sql)` e `invalidate(&sql)` confrontano il testo SQL
originale. Gli spazi bianchi all'interno di un valore tra apici sono significativi. `insert(statement)`
utilizza l'SQL registrato dal prepared statement e restituisce qualsiasi handle del server
sostituito affinché il chiamante lo chiuda.

`AsyncMysqlPreparedSession.query_cached` mantiene i prepared statement per una
connessione fisica. I cloni di tale connessione possono usare la stessa sessione.
Se MySQL restituisce `ER_UNKNOWN_STMT_HANDLER` (1243), la sessione prepara nuovamente
l'SQL e lo esegue una volta con i valori originali dei parametri. Un secondo
1243 o qualsiasi altro errore di esecuzione raggiunge il chiamante.

`StmtParam` copre l'insieme di tipi del protocollo binario:

```verum
public type StmtParam is
      SpNull
    | SpTinyInt(Int)         // i8
    | SpShort(Int)           // i16 LE
    | SpLong(Int)            // i32 LE
    | SpLongLong(Int64)      // i64 LE
    | SpDouble(Float64)      // ieee754 double LE
    | SpFloat(Float)         // ieee754 single LE
    | SpString(Text)         // UTF-8 con prefisso di lunghezza
    | SpBlob(List<Byte>);    // byte grezzi con prefisso di lunghezza
```

Le costanti `MY_TYPE_*` (`MY_TYPE_TINY=0x01`, `MY_TYPE_LONGLONG=0x08`,
`MY_TYPE_VAR_STRING=0xFD`, `MY_TYPE_BLOB=0xFC`, …) coprono i byte sul filo
relativi al tipo di campo.

`typed_prepared_rows(&result, &stmt)` converte ogni riga usando i tipi
di colonna registrati al momento della preparazione dello statement. Un risultato vuoto produce una
lista vuota. Per decodificare una singola riga grezza restituita da `parse_binary_row`, usare
`typed_prepared_row(&row, &column_types)`.

Il lettore di pacchetti consuma il prefisso di lunghezza per ciascun campo a larghezza variabile.
Il decodificatore tipizzato preserva le posizioni NULL, legge campi interi con segno e in virgola
mobile IEEE, e restituisce i contenuti BLOB come byte. Un campo stringa
restituisce testo per UTF-8 valido e byte per altri input. Una riga con un numero
diverso di valori e tipi di colonna restituisce `PREPARED_ROW_ARITY`. Una cella numerica
dimensionata in modo errato restituisce `PREPARED_CELL`.

Una chiamata a `execute_prepared` con il numero errato di parametri restituisce
`DbError.Adapter` con codice `PARAM_COUNT_MISMATCH`.

Consapevole di `CAP_DEPRECATE_EOF`: MySQL 8+ omette i pacchetti EOF intermedi
tra le `ColumnDefinitions`, quindi il driver chiama condizionalmente `recv_packet`
per un EOF solo quando la capability NON è negoziata.

## Decodifica di righe binlog tipizzate {#decoding-typed-binlog-rows}

`core.database.mysql.typed_row.MysqlTypedRow` legge una slice condivisa di valori
di colonna binlog. Passare `row.as_slice()` a `T.from_mysql_row` quando si dispone di una
`DecodedRow`. Per decodificare una singola colonna, chiamare `decode_field<T>(row.as_slice(), index)`.
Gli indici partono da zero. Il decodificatore riceve una vista a colonna singola della riga
originale. Un indice inferiore a zero o oltre l'ultima colonna restituisce `DbError.Adapter`
con codice `MYSQL_TYPED_ROW_DECODE`.

## Decodifica di geometrie spaziali (WKB / EWKB → GeoJSON) {#spatial-geometry-decoding-wkb-ewkb-geojson}

`core.database.mysql.wkb_decoder` decodifica i valori geometrici binari trasportati nelle colonne `GEOMETRY` di MySQL e negli eventi di riga binlog in oggetti `JsonValue` GeoJSON RFC 7946 (`Point`, `LineString`, `Polygon`, `MultiPoint`, `MultiLineString`, `MultiPolygon` e `GeometryCollection`):

- `decode_wkb(bytes)` e `decode_ewkb(bytes)` gestiscono intestazioni di ordine dei byte sia little-endian (`1`) sia big-endian (`0`) (comprese geometrie annidate con endianness mista), i flag di tipo ad alti bit di PostGIS EWKB (`EWKB_FLAG_Z`, `EWKB_FLAG_M`, `EWKB_FLAG_SRID`) e gli offset ISO WKB Z/M/ZM (`+1000`, `+2000`, `+3000`).
- `decode_geometry_with_srid(bytes)` analizza il prefisso SRID little-endian a 4 byte di MySQL prima del corpo WKB e allega un membro EPSG `crs` quando lo SRID è diverso da zero (preservando qualsiasi SRID EWKB interno se già presente).
- Buffer troncati, marcatori di ordine dei byte non validi e codici di tipo di geometria sconosciuti restituiscono `DbError.Adapter` con codice `WKB_DECODE`.

## Campi decimali binari {#binary-decimal-fields}

`core.database.mysql.decimal_codec` scrive valori `Decimal` e `BigDecimal` con segno in un campo MySQL `DECIMAL(precision, scale)` tramite `encode_mysql_decimal` e `encode_mysql_decimal_from_bigdecimal`. Entrambi restituiscono un `Bool`. Troncano le cifre frazionarie in eccesso verso zero e restituiscono `false` se la parte intera supera la larghezza della colonna.

`mysql_decimal_byte_length` restituisce la dimensione del campo in byte, oppure zero per una dichiarazione non valida. La precisione varia da 1 a 65 e la scala varia da 0 a 30, fino alla precisione. `decode_mysql_decimal_to_bigdecimal` preserva il coefficiente con segno e la scala dichiarata. Un campo troncato, una dichiarazione non valida o un gruppo di cifre troppo grande per la sua larghezza restituisce un `DbError`. Gli eventi di riga binlog utilizzano lo stesso decodificatore di campi. [Formato di archiviazione MySQL DECIMAL](https://dev.mysql.com/doc/refman/8.4/en/precision-math-decimal-characteristics.html)

## Autenticazione `caching_sha2_password` {#cachingsha2password-authentication}

`core.database.mysql.auth.caching_sha2` — plugin predefinito di MySQL 8.
Percorso:

1. Il server invia una challenge offuscata nell'Handshake iniziale.
2. Il client calcola `SHA256(password) XOR SHA256(SHA256(SHA256(password)) ‖ scramble)`.
3. Un server con un verificatore di password in cache può restituire `AuthMoreData(0x03)`
   seguito da un pacchetto OK. `AuthMoreData(0x04)` richiede l'autenticazione completa.
   Il driver invia la password all'interno di TLS oppure richiede la chiave pubblica
   RSA del server su una connessione in chiaro.

L'handshake iniziale espone il plugin di autenticazione annunciato dal
server. Il decodificatore X.509 estrae il modulo e l'esponente senza segno da una
chiave pubblica RSA codificata in DER. Il driver di connessione richiede inoltre
l'adattatore di stream MySQL per completare l'autenticazione.

## Superficie del protocollo di rete {#wire-protocol-surface}

I costruttori di frame + parser si trovano sotto `core.database.mysql.wire`:

| Modulo | Superficie |
|---|---|
| `wire.frame` | `try_parse_packet` restituisce `None` mentre un frame è incompleto. Per un frame completo, `outcome.into_parts()` restituisce il pacchetto e il numero di byte da consumare dall'input. `MysqlPacket.sequence()` e `payload()` espongono il byte di sequenza e il payload. |
| `wire.frontend` | `handshake_response`, `com_query`, `com_ping`, `com_quit`, `com_init_db`, `com_reset_connection`, `com_stmt_prepare`, `com_stmt_execute`, `com_stmt_close`, `com_stmt_reset`, `auth_switch_response`, byte di tipo campo `MY_TYPE_*` e codificatori dei parametri per il protocollo binario EXECUTE |
| `wire.backend` | `parse_initial_handshake`, `parse_ok`, `parse_err`, `parse_auth_switch`, `parse_auth_more`, `parse_column_def`, `parse_stmt_prepare_ok`, `parse_binary_row`, `classify(payload, capabilities) -> ServerPacketKind` |
| `wire.types` | Flag di capability (`CAP_*`), flag di stato (`STATUS_*`), opcode `COM_*`, `SPINDLE_CLIENT_FLAGS` |

Un decodificatore di pacchetti verifica la lunghezza minima dell'intestazione prima di leggerne il tag (`MyFrameError` implementa `Display`, `Debug`, `PartialEq` ed `Eq`). Confrontare `MyFrameError.FeShort { wanted, available }` per un'intestazione troncata. Quando il tag appartiene a un altro tipo di pacchetto, `MyFrameError.FeUnexpectedHeader { expected, actual }` trasporta entrambi i byte sul filo.

L'insieme di capability `SPINDLE_CLIENT_FLAGS` negozia tutti gli 11 flag:
`CAP_PROTOCOL_41 | CAP_SECURE_CONNECTION | CAP_PLUGIN_AUTH
| CAP_PLUGIN_AUTH_LENENC | CAP_CONNECT_WITH_DB |
CAP_TRANSACTIONS | CAP_LONG_FLAG | CAP_DEPRECATE_EOF |
CAP_MULTI_RESULTS | CAP_MULTI_STATEMENTS | CAP_LOCAL_FILES`.

## Streaming di un infile locale {#streaming-a-local-infile}

`load_data_local_async(&conn, &sql, chunk_capacity).await` invia l'SQL fornito all'attore di connessione e attende la sua conferma prima di restituire un writer. Chiamare `writer.cancel(&reason).await` consegna tale motivo all'attore e attende una risposta separata di cancellazione. Se la mailbox delle richieste o il suo canale di risposta si chiude durante l'apertura, la chiamata restituisce `DbError.Adapter` con codice `ACTOR_CLOSED`.

## Consumo di eventi binlog asincroni {#consuming-asynchronous-binlog-events}

`attach_table_map_cache(stream)` avvolge uno stream esistente. Il suo `next_change().await` restituisce `BcTableMap` quando arriva uno schema. Per un evento di riga restituisce `BcRowsRaw` finché l'ID della tabella corrispondente non ha uno schema, poi `BcRowsDecoded` con le righe e la relativa istantanea di schema. Una table map successiva per lo stesso ID governa le righe successive. Una modifica già decodificata conserva la sua istantanea originale. Un errore di decodifica di riga restituisce `BcTerminated`, mentre gli eventi non correlati mantengono il loro payload originale in `BcOther`.

## Arresto del binlog asincrono {#asynchronous-binlog-shutdown}

Un `AsyncMysqlBinlogStream` e i suoi cloni consumano un unico stream di eventi. Chiamare `close().await` richiede l'arresto, interrompe una lettura su socket pendente e svuota gli eventi non letti. Ciascun clone riceve lo stesso risultato terminale. Un errore del server o di decodifica già segnalato da `next_event_message()` è disponibile anche da `close()`. Il drop dell'ultimo handle richiede l'arresto e interrompe la lettura.

Quando la coda degli eventi binlog è piena, il worker cede il passo finché un lettore non libera spazio. Gli eventi mantengono il loro ordine sul filo. Nell'interprete, la lettura da un socket server inattivo può comunque occupare il thread che effettua l'invio.

## Algebra degli insiemi GTID e replica con ripresa da offset {#gtid-set-algebra-and-resume-from-offset-replication}

`core.database.mysql.gtid` (riesportato da `core.database.mysql`) implementa il
parsing canonico degli insiemi GTID di MySQL, la formattazione, l'algebra degli
insiemi e la serializzazione binaria su filo per gli eventi
`COM_BINLOG_DUMP_GTID` ed `ET_PREVIOUS_GTIDS`.

```verum
mount core.database.mysql.{
    GtidSet, GnoInterval, GnoIntervalSet,
    parse_gtid_set, format_gtid_set,
    encode_gtid_wire, decode_gtid_wire,
    BinlogConfig, BinlogStartFrom, BfGtidSet,
};

fn resume_binlog_from_gtid(server_id: Int, executed: &Text) -> Result<BinlogConfig, DbError> {
    // Parsing rigoroso: restituisce DbError su UUID o intervalli malformati
    let gtid_set: GtidSet = parse_gtid_set(executed)?;
    Result.Ok(BinlogConfig.from_gtid_set(server_id, gtid_set))
}
```

| Elemento | Firma / Metodi | Note |
|---|---|---|
| `GnoInterval` | `new(start, end)`, `singleton(gno)`, `contains(&self, gno)`, `count(&self)` | Intervallo inclusivo in memoria `[start, end]` (`end >= start`); tradotto in intervallo semiaperto `[start, end + 1)` sul filo binario |
| `GnoIntervalSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(gno)`, `add(iv)`, `clone()` | Intervalli ordinati, disgiunti e fusi al massimo per ciascun UUID sorgente |
| `GtidSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(&uuid, gno)`, `add_gtid(uuid, gno)`, `add_interval(uuid, iv)`, `union(&other)`, `intersect(&other)`, `subtract(&other)`, `clone()` | Insieme canonico ordinato per UUID con algebra completa degli insiemi |
| `parse_gtid_set` / `format_gtid_set` | `fn(&Text) -> Result<GtidSet, DbError>` / `fn(&GtidSet) -> Text` | Round-trip della forma testuale `uuid:1-100:200` di MySQL; segnala `GTID_PARSE_BAD_UUID`, `GTID_PARSE_BAD_INTERVAL`, `GTID_PARSE_EMPTY_INTERVAL` e `GTID_PARSE_MISSING_COLON` |
| `encode_wire` / `decode_wire` | `fn(&GtidSet) -> List<Byte>` / `fn(&[Byte]) -> Result<GtidSet, DbError>` | Riesportate come `encode_gtid_wire` / `decode_gtid_wire` per payload binari `COM_BINLOG_DUMP_GTID` (`GTID_DECODE_TRUNCATED`, `GTID_DECODE_BAD_INTERVAL`) |
| `BinlogStartFrom.BfGtidSet` | `BfGtidSet { gtid_set: GtidSet }` | Posizione iniziale strutturata consumata da `BinlogConfig.from_gtid_set`, `BinlogConfig.try_from_gtid_text` e `BinlogConfig.from_gtid` |

Preferire `BinlogConfig.try_from_gtid_text(server_id, text)` o
`BinlogConfig.from_gtid_set(server_id, set)` quando si caricano checkpoint da
archiviazione persistente; `BinlogConfig.from_gtid` ripiega silenziosamente su un
`GtidSet` vuoto in caso di errore di parsing.

## Limitazioni attuali {#current-limitations}

* Con `MtmDisable`, lo stream legge e scrive direttamente su TCP. Un upgrade
  TLS consuma la connessione. Le connessioni cifrate richiedono un provider
  di runtime per l'handshake e le operazioni sui record.
* Il rilevamento della topologia di group replication e l'instradamento di
  lettura primario/secondario non sono implementati.

Vedere anche: [stdlib → database](./database.md) per la
superficie multi-vendor, e
[stdlib → database (postgres)](./database-postgres.md) per
l'implementazione gemella.
