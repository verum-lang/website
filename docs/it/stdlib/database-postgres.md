---
sidebar_position: 42
title: "core.database.postgres — driver PostgreSQL in puro Verum"
description: "Implementazione in puro Verum del protocollo di rete PostgreSQL v3 — nessuna libpq, nessuno shim FFI. Transazioni affini, cancellazione delle query, LISTEN/NOTIFY, streaming COPY, autenticazione SCRAM-SHA-256, protocollo esteso con cache dei prepared statement."
status: partial
status_detail: "Anello 5 (domain). La copertura nell'interprete in core-tests/database/postgres include auth/scram, adapter, base_backup, composite_registry, config, connection, copy, error, extended, migrations, notify, pg_prepared_session, pg_stmt_cache, pgoutput, pipeline, pool, async_pool, replication, replication_tracker, row, stmt_cache, transaction, typed_database, typed_row, wire/* e async_{base_backup, connection, copy, listener, pgoutput, pgoutput_buffered, pgoutput_typed, replication, typed_database}; l'I/O di rete live e la parità AOT nativa richiedono una validazione separata."
locale: "it"
canonicalId: "stdlib/database-postgres"
canonicalSha256: "faa7ffa88eddb21f"
slug: "/it/docs/stdlib/database-postgres"
---

# `core.database.postgres` — driver PostgreSQL in puro Verum {#core-database-postgres-pure-verum-postgresql-driver}

**Anello 5 (`domain`) — Driver in puro Verum per il protocollo di rete PostgreSQL v3**

`core.database.postgres` — nome in codice **spindle (backend postgres)** —
è un'implementazione in puro Verum del protocollo di rete v3 di PostgreSQL.
Il codificatore e il decodificatore del protocollo sono scritti in Verum, senza
uno shim FFI basato su `libpq`. Ciò non rimuove le dipendenze del
[runtime di rete](./net.md) sottostante.

L'adattatore implementa i protocolli multi-vendor definiti in
`core.database.common.protocol` (`Adapter`, `Connection`, `Transaction`
affine, `Pool`, `Row`, `Params`), in modo che il codice degli handler sia
portabile tra i backend SQLite / Postgres / MySQL — vedere
[la tabella delle funzionalità multi-vendor](./database#postgres-mysql-parity-surface).

## Scegliere una superficie del driver PostgreSQL {#choosing-a-postgres-driver-surface}

| Esigenza | Usa | Superficie principale |
| --- | --- | --- |
| Query sincrone su singola connessione, autenticazione SCRAM e pooling esplicito | `core.database.postgres.{connection, pool}` | `PgConfig`, `connect`, `PgConnection`, `PgPool`, `PgRow` (`Row`), `cancel_running_query` |
| Query asincrone non bloccanti, pool di connessioni e handle di database tipizzati | `core.database.postgres.{async_connection, async_pool, async_typed_database}` | `AsyncPgConnection`, `AsyncPgPool`, `AsyncPgPoolGuard`, `async_database_from_pool`, `AsyncPgPreparedSession` |
| Transazioni ACID esplicite o con ambito di callback e savepoint | `core.database.postgres.transaction` | `with_transaction`, `PgTransaction`, `PgTxOpts`, `AsyncPgTxScope`, `savepoint` |
| Prepared statement ad alto throughput, pipelining lato client e `COPY` in blocco | `core.database.postgres.{extended, pipeline, copy}` | `PgStmtCache`, `PgPipeline`, `PipelineHandle`, `copy_in`, `copy_out` |
| Notifiche pub/sub in tempo reale (`LISTEN`/`NOTIFY`), backup di base e CDC logico | `core.database.postgres.{notify, async_listener, async_base_backup, replication, pgoutput}` | `NotifyDispatcher`, `AsyncPgListener`, `AsyncBaseBackupSession`, `AsyncPgReplicationConnection`, `decode_pgoutput`, `LsnTracker` |
| Codice indipendente dal fornitore portabile tra SQLite, PostgreSQL e MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Avvio rapido {#quick-start}

### Builder di configurazione puro (eseguibile senza un server di database) {#pure-pg-config}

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

### Connessione ed esecuzione di una query {#connecting-and-querying}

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

## Livelli architetturali {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  API PUBBLICA         PgConnection, PgTransaction        │
├─────────────────────────────────────────────────────────────┤
│ L6  SESSIONE             cancel, listen/notify, copy        │
├─────────────────────────────────────────────────────────────┤
│ L5  PROTOCOLLO ESTESO    Parse / Bind / Execute / Sync;     │
│                          cache prepared per connessione     │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTH                 SCRAM-SHA-256-PLUS, channel bind   │
├─────────────────────────────────────────────────────────────┤
│ L3  FRAME DI RETE        frontend / backend / tipi messaggio│
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  tramite core.net.tls               │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  tramite core.net.tcp.TcpStream     │
└─────────────────────────────────────────────────────────────┘
```

## Apertura di una connessione {#opening-a-connection}

Le connessioni in chiaro nell'interprete supportano l'autenticazione SCRAM,
le query preparate, i parametri binari e testuali, il ripristino da errori SQL
e la chiusura esplicita. Anche l'autenticazione rifiutata e il rifiuto TLS
rilasciano i rispettivi socket TCP.

La validazione dell'interprete copre il percorso di archiviazione PostgreSQL
del registro: scritture e letture attraverso processi nuovi, byte archiviati esatti,
ripetizioni identiche, record in conflitto e scrittori concorrenti sotto un ruolo
di pubblicazione ristretto. Ciò stabilisce il comportamento di archiviazione testato;
la pubblicazione HTTP completa, il ripristino da crash e il riutilizzo prolungato
di sessioni in pool richiedono ancora la validazione applicativa.
La pubblicazione del registro supportata da PostgreSQL non è pronta per la produzione.
La compilazione nativa rifiuta ancora le letture di array compatti attraverso il flusso di controllo.
Le connessioni TLS richiedono una validazione end-to-end separata.

```verum
mount core.database.postgres.{PgConfig, PgConnection, connect};

// `new` accetta i cinque campi di connessione in modo posizionale.
let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
    .with_application_name("reports")
    .with_connect_timeout_ms(5000);

// Oppure, per un'istanza locale temporanea:
let cfg = PgConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Una `PgConfig` posseduta implementa `Send` e può essere spostata sul thread che apre la connessione.

`AsyncPgPool.launch` accetta un massimo positivo e un minimo compreso tra
zero e tale massimo. Un minimo pari a zero avvia un pool vuoto e rinvia la prima
connessione fino al checkout. Una dimensione non valida restituisce l'errore dell'adattatore
`ASYNC_POOL` prima di aprire una connessione.

I checkout sincroni di `PgPool` richiedono un rilascio esplicito come sano o
da scartare. Le guardie asincrone hanno percorsi di restituzione distinti basati su canali;
la pulizia automatica non è stabilita dalla loro dichiarazione affine. Vedere
[pool di connessioni e rilascio](./database#connection-pools-and-release).

`async_database_from_pool(pool)` restituisce un `Database<AsyncPgPool, DbReadWriteTx>`.
Importare `AsyncPgTransactions` da `core.database.postgres` per chiamare `begin().await`
o `begin_with_opts(&opts).await`. Entrambi restituiscono un `AsyncPgTxScope`. Eseguire gli statement
su `tx.conn_ref()` e chiudere lo scope con `tx.commit().await` o `tx.rollback().await`.

Importare `AsyncPgReadDatabase` per `query_simple` e `AsyncPgWriteDatabase` per
`execute_simple`. Un handle `DbRead` può interrogare righe. Avviare una transazione richiede
`CanTx`, ed eseguire una scrittura richiede `CanWrite`.

## `PgTransaction` affine {#affine-pgtransaction}

`PgTransaction` segue la stessa disciplina affine dichiarata per l'handle
SQLite: al massimo un utilizzo consumante, senza alcun requisito `@must_consume`.
I chiamanti devono terminare le transazioni manuali tramite `commit_tx` o `rollback_tx`
e gestire gli errori; un handle inutilizzato non viene rifiutato semplicemente perché
è affine. Vedere [proprietà delle transazioni e limiti di pulizia](./database#affine-transaction).

`with_transaction` tenta il commit dopo che la callback restituisce `Ok`, oppure
un rollback best-effort dopo `Err`. Un fallimento del rollback non sostituisce
l'errore originale del corpo. La pulizia in caso di panic e cancellazione non è stabilita
da questo helper né dalla dichiarazione affine.

L'API asincrona delle transazioni restituisce un `AsyncPgTransaction` dopo che l'attore
di connessione conferma `BEGIN`. Commit e rollback consumano tale token. Gli
helper di transazione e savepoint restituiscono un errore dell'adattatore con codice
`ACTOR_CLOSED` se la mailbox rifiuta una richiesta o il canale di risposta si chiude.
Se una risposta viene persa dopo l'invio, il chiamante non può dedurre l'esito del
database da tale errore.

`core.database.postgres.async_connection.connect(&cfg, capacity).await` restituisce l'handle dopo che il server raggiunge `ReadyForQuery`. I cloni inviano le richieste alla stessa sessione primaria. `execute(&sql).await` restituisce il tag di comando del server. `cancel_running_query().await` apre un socket separato e invia l'ID di processo e il segreto ricevuti da `BackendKeyData`. Se il server ha omesso la chiave, la cancellazione restituisce `CANCEL_NO_KEY`.

```verum
mount core.database.postgres.{
    PgTransaction, PgTxOpts,
    PgTkSerializable, PgAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

// Consigliato — combinatore a callback.
with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`PgTxOpts` mantiene privati i propri campi e costruisce le opzioni di transazione tramite `pg_tx_opts_default()`, `.with_isolation(...)`, `.with_mode(...)` e `.with_deferrable(...)`:

| Opzione | Valori |
|---|---|
| `isolation: PgTxKind` | `PgTkReadCommitted` (predefinito), `PgTkRepeatableRead`, `PgTkSerializable` |
| `mode: PgAccessMode` | `PgAmReadWrite` (predefinito), `PgAmReadOnly` |
| `deferrable: PgDeferrable` | `PgDfNone` (predefinito), `PgDfDeferrable`, `PgDfNotDeferrable` |

Difesa in profondità: `commit_tx` verifica `conn.tx_status()` (guidato da
ogni `ReadyForQuery` lato server) e rifiuta l'invio se la
connessione è in `TxFailedTransaction` (Postgres richiede `ROLLBACK`
dopo un errore) o in `TxIdle` (nessuna transazione in corso) — restituendo
`DbMisuse(...)` anziché emettere il NOTICE silenzioso di avvertimento.

`rollback_tx` restituisce `Ok` immediatamente per `TxIdle`, dove il server ha
già terminato la transazione. Altrimenti invia `ROLLBACK`, che può
fallire. Entrambe le funzioni terminali consumano l'handle anche quando restituiscono
un errore; recuperare o scartare la connessione prima di riutilizzarla anziché
tentare di riutilizzare tale token. Nel codice manuale, gestire gli errori delle query
prima di ritornare in modo che un `?` anticipato non salti il tentativo di rollback.

## Cancellazione delle query {#query-cancellation}

Protocollo Postgres §6.1.7: la cancellazione deve viaggiare su una connessione
TCP *separata* (il socket originale è occupato dalla query attiva). Il driver
cattura `(process_id, secret_key)` dal frame iniziale `BackendKeyData` e offre
due punti di ingresso:

```verum
// Di comodità — utilizza la backend_key memorizzata nella connessione.
conn.cancel_running_query(&"localhost", 5432)?;

// Standalone — per chiamanti che detengono la tupla fuori da una PgConnection
// (prenotazioni di pool, watchdog di supervisione, replay dei log di audit).
mount core.database.postgres.cancel_running_query_at;
cancel_running_query_at(&"localhost", 5432, pid, secret_key, Maybe.None)?;
```

Passare `Maybe.Some(local_addr)` per associare il socket di cancellazione a un endpoint locale.
Con `Maybe.None`, il sistema operativo sceglie l'indirizzo sorgente. Entrambe le forme
risolvono insieme il nome host e la porta, inclusi i letterali IPv6. Un ritorno con successo
significa che il driver ha scritto l'intera richiesta. PostgreSQL non invia alcuna risposta
e potrebbe aver già completato la query.

`PgConnection.cancel_running_query` utilizza l'IP locale della connessione primaria
e lo scope di interfaccia IPv6 quando disponibile. Il sistema operativo alloca una
porta locale separata per il socket di cancellazione in modo che la sessione primaria possa
rimanere connessa.

## LISTEN / NOTIFY {#listen-notify}

```verum
// Sottoscrizione.
conn.listen(&"orders_channel")?;

// Pubblicazione (esegue l'escape degli apici singoli sul payload secondo lo standard SQL).
conn.notify(&"orders_channel", &"order_id=42")?;

// Svuota tutte le voci NotificationResponse in sospeso a livello di rete.
let pending = conn.take_notifications();
let _pending_count = pending.len();

// Blocca finché non arriva almeno una notifica sulla connessione.
let batch = conn.wait_for_notification()?;
```

`NotificationResponse` è il frame interno di rete (i suoi campi sono privati e i suoi accessor hanno visibilità limitata a `core.database.postgres`). Per un pub/sub a livello applicativo con campi pubblici `channel`, `payload` e `sender_pid` su `Notification`, usare `core.database.postgres.notify.NotifyDispatcher` / `NotificationStream` (sincrono) oppure `connect_listener_async` / `AsyncPgListener` (asincrono, vedi [Listener asincroni e backup di base](#asynchronous-listeners-and-base-backups)).

Implementazione: `read_message` demuxa automaticamente i frame `BmNotification(...)`
in `conn.notifications` ogni volta che il server ne invia uno
tra un ciclo di query e l'altro. I chiamanti di livello superiore vedono solo
flussi di risposta sincroni; le notifiche si accumulano in modo trasparente.

## COPY FROM / TO — streaming massivo {#copy-from-to-bulk-streaming}

5–10× più veloce anche rispetto a `INSERT` in pipeline per l'acquisizione massiva
perché il server salta i round-trip Parse+Bind per ogni riga:

```verum
mount core.database.postgres.copy.{copy_in, copy_out};

// Acquisizione massiva — una riga per elemento di List<Text>, separata da tab.
let n_rows = copy_in(&"events")
    .with_columns(["ts", "user_id", "kind"])
    .run(&mut conn, &rows)?;

// Esportazione massiva.
let chunks = copy_out(&"users")
    .with_columns(["id", "email"])
    .run(&mut conn)?;
```

Metodi del driver su `PgConnection` (livello inferiore):

* `copy_in_bytes(sql, rows: &List<List<Byte>>) -> Result<Int, DbError>`
* `copy_in_text_lines(sql, rows: &List<Text>) -> Result<Int, DbError>` — aggiunge automaticamente il newline finale
* `copy_fail_in(reason: &Text) -> Result<(), DbError>` — interrompe a metà streaming
* `copy_out_bytes(sql) -> Result<List<List<Byte>>, DbError>`

## Autenticazione SCRAM-SHA-256-PLUS {#scram-sha-256-plus-authentication}

`core.database.postgres.auth.scram` implementa SCRAM-SHA-256 e verifica
la firma del server prima che l'autenticazione abbia successo. Quando TLS è attivo e
il server offre `SCRAM-SHA-256-PLUS`, il driver usa l'hash del certificato del server
per il channel binding; un hash del certificato mancante fa fallire l'autenticazione.

Il client richiede attributi nonce, salt e iterazioni ordinati, rifiuta
estensioni obbligatorie non supportate e attributi di autenticazione duplicati,
e richiede che il nonce del server estenda il nonce del client. Le challenge malformate
lasciano il client nel suo stato di errore. Vettori crittografici indipendenti coprono
le prove semplici e con channel binding nonché la verifica del server.

Le challenge con password in chiaro e MD5 vengono rifiutate a runtime. Un server che
usa `trust` può inviare un esito positivo di autenticazione senza una challenge con password;
configurare il server per richiedere SCRAM. Non esiste alcun opt-in `@allow_legacy_auth`.

`PgConfig.with_connect_timeout_ms(ms)` imposta la scadenza di connessione TCP
tra gli indirizzi risolti. Zero seleziona tentativi di connessione TCP bloccanti.
La negoziazione TLS e l'autenticazione SCRAM utilizzano le letture e scritture bloccanti
dello stream connesso.

`PtmDisable` usa il testo in chiaro. Le altre modalità inviano prima un `SSLRequest` sulla
connessione TCP. `PtmAllow` accetta il rifiuto in chiaro da parte del server. Le modalità
rimanenti segnalano `TLS_REJECTED_BY_SERVER` quando il server declina TLS. Se il
server accetta e il provider TLS fallisce, il driver segnala
`TLS_HANDSHAKE_FAILED`. Sia `PtmVerifyCa` sia `PtmVerifyFull` richiedono la verifica
completa del certificato, incluso il nome host.

## Protocollo esteso {#extended-protocol}

`core.database.postgres.extended` copre Parse / Bind / Describe /
Execute / Sync. La LRU per connessione in `core.database.postgres.pg_stmt_cache`
contiene per impostazione predefinita 128 prepared statement. Un hit in cache salta Parse.

`PgStmtCache.lookup(&sql)` e `invalidate(&sql)` confrontano il testo SQL
originale. Gli spazi bianchi all'interno di un valore tra apici sono significativi. `insert(statement)`
utilizza l'SQL registrato dal prepared statement e restituisce qualsiasi handle del server
sostituito affinché il chiamante lo chiuda.

Utilizzare un `AsyncPgPreparedSession` con una singola connessione fisica, inclusi i cloni
del relativo handle asincrono. Se un'esecuzione segnala SQLSTATE `26000`
(`invalid_sql_statement_name`), `query_cached` prepara nuovamente l'SQL e lo
esegue una volta con i parametri tipizzati originali. Un secondo `26000` o qualsiasi
altro errore di esecuzione raggiunge il chiamante.

### Batch in pipeline {#pipeline-batches}

`PgPipeline.submit` accetta la richiesta codificata e restituisce un `PipelineHandle` affine. Il driver di connessione scrive un batch con un unico `Sync` finale e instrada le risposte ai rispettivi handle nell'ordine di invio. Dopo aver pompato la connessione, chiamare `handle.wait()` una volta per prelevarne il risultato. Gli handle possono essere raccolti in un ordine diverso da quello di invio.

A livello di rete, `flush_into` restituisce zero mentre un turno `Sync` è pendente. Un `ErrorResponse` raggiunge lo statement che ha fallito. A `ReadyForQuery`, gli statement successivi inviati nello stesso batch ricevono `PIPELINE_ABORTED`. Gli statement accodati dopo il flush rimangono disponibili per il batch successivo. Un `ReadyForQuery` anticipato con una risposta terminale mancante produce `PIPELINE_INCOMPLETE` per gli statement interessati. La chiusura o il drop della pipeline risveglia gli handle pendenti.

## Superficie del protocollo di rete {#wire-protocol-surface}

I costruttori di frame + parser si trovano sotto `core.database.postgres.wire`:

| Modulo | Superficie |
|---|---|
| `wire.frame` | `try_parse_tagged(bytes)` legge un frame con prefisso di lunghezza. `into_frame()` restituisce il `PgFrame` decodificato. `into_parts()` restituisce il frame e il numero di byte di input consumati, inclusi il tag e il campo lunghezza. |
| `wire.frontend` | `startup`, `simple_query`, `parse`, `bind`, `execute`, `sync`, `flush`, `terminate`, `cancel_request`, `copy_data`, `copy_done`, `copy_fail`, helper SCRAM |
| `wire.backend` | `parse_backend(frame, formats)` → `BackendMessage`; `BmAuth` / `BmReadyForQuery` / `BmRowDescription` / `BmDataRow` / `BmCommandComplete` / `BmError` / `BmNotice` / `BmNotification` / `BmCopyInResponse` / `BmCopyOutResponse` / `BmCopyData` / `BmCopyDone` / `BmParseComplete` / `BmBindComplete` / `BmCloseComplete` / ecc. |
| `wire.types` | Costanti byte `BE_*` / `FE_*`, byte di stato `TX_*`, sottocodici SASL `AUTH_*` |

In un `DataRow`, una lunghezza di colonna pari a `-1` indica SQL NULL e una lunghezza pari a zero indica un valore vuoto presente. Entrambi i decodificatori di riga rifiutano colonne troncate, altre lunghezze negative e byte extra dopo le colonne dichiarate. `parse_data_row_arena(payload, formats, arena)` decodifica ciascuna colonna non NULL nella `SpindleArena` della connessione come un `ArenaSlice` avvolto in un `ArenaWireRow`, eseguendo all'interno di un `ArenaScope` per riga in modo che una riga fallita annulli le sue allocazioni parziali.

Leggere le righe supportate da arena con la stessa `SpindleArena` che le ha prodotte. Poiché `SpindleArena` delega alla crescita con blocco in chunk di `GenerationalArena`, l'espansione dell'arena alloca un nuovo chunk e fissa sul posto i chunk precedenti anziché rilocare o liberare la memoria pregressa; i valori `ArenaSlice` decodificati e i risultati `ArenaWireRow` restano vivi ai rispettivi indirizzi di backing sia durante la crescita intra-riga sia multi-riga dell'arena. Lo scarto di uno scope di query (`ArenaScope.discard` / `with_query_scope`) riavvolge lo snapshot attraverso qualsiasi chunk aggiunto all'interno di tale scope e fa scadere le allocazioni effettuate al suo interno (inclusi i campi vuoti presenti), lasciando leggibili le allocazioni dello scope precedente. Il ripristino (`SpindleArena.reset()`, eseguito quando una connessione in pool viene rilasciata sana) libera i chunk dismessi, riutilizza il buffer attivo e avanza la generazione condivisa in modo che ogni `ArenaSlice` e `ArenaWireRow` pre-reset diventi obsoleto; `destroy()` libera tutti i chunk e invalida tutte le slice. Per conservare i byte delle colonne oltre un riavvolgimento dello scope o un reset dell'arena, chiamare `slice.to_owned(&arena)` mentre la slice è viva.

## Codec dei tipi binari {#binary-type-codecs}

`core.database.postgres.wire.codec` contiene il codec binario a livello di rete
per i tipi scalari integrati, gli array, gli intervalli e i tipi
compositi di PostgreSQL. Il codec separa i percorsi di codifica e decodifica in modo che
il binding dei parametri (valore Verum → byte PG) e la decodifica delle righe
(byte PG → valore Verum) possano evolvere indipendentemente per ciascun tipo.

La tabella di dispatch `supports_binary` restituisce `true` per ogni tipo
che il percorso binario può trasportare; i tipi non presenti nella tabella
ricadono nella rappresentazione testuale `FmtText` in modo che la connessione
non resti mai bloccata su un OID esotico.

### Matrice di copertura {#coverage-matrix}

| Tipo PG            | Decodifica | Codifica | Note |
|--------------------|------------|----------|------|
| `BOOL` / `BYTEA`   | ✓          | ✓        | Pass-through. |
| `INT2` / `INT4` / `INT8` | ✓    | ✓        | Ordine dei byte di rete (network byte order). |
| `FLOAT4` / `FLOAT8`| ✓          | ✓        | IEEE 754. |
| `TEXT` / `VARCHAR` | ✓          | ✓        | UTF-8. |
| `UUID`             | ✓          | ✓        | 16 byte. |
| `DATE` / `TIME` / `TIMESTAMP[TZ]` | ✓ | ✓   | Epoca Postgres con precisione in µs. |
| `INTERVAL`         | ✓          | ✓        | Tripla (mesi, giorni, µs). |
| `JSON` / `JSONB`   | ✓          | ✓        | Byte di versione JSONB preservato. |
| `INET` / `CIDR`    | ✓          | ✓        | Byte di famiglia + prefisso. |
| **`NUMERIC`**      | ✓          | ✓        | Percorso rapido intero più codificatori binari `Decimal` / `BigDecimal` / testuali. |
| **`tsvector`**     | ✓          | —        | Decodifica binaria; codifica lato server tramite `to_tsvector`. |
| **`composite` / `record`** | ✓  | ✓        | `(type_oid, ArenaSlice)` per campo tramite `decode_composite` / `encode_composite`. |
| **`array<T>`** per ogni `T` sopra | ✓ | ✓   | Intestazione + dispatch per elemento. |
| `range<T>`         | ✓          | ✓        | `(lower, upper, flags)`. |

I codec di rete coprono i tipi scalari, array e compositi integrati di PostgreSQL,
inclusi `NUMERIC` e `tsvector`. Il binding dei parametri utilizza questi
codec senza ricadere in `FmtText` per i tipi integrati.

### Parametri numerici {#numeric-parameters}

Usare `encode_numeric_from_int` per i numeri interi. I codificatori decimale e testuale accettano lo stesso buffer di output e l'arena mutabile di connessione. Ciascuno restituisce un booleano che indica se il parametro è stato scritto. Il decodificatore binario accetta la slice di input e la relativa arena.

```verum
mount core.database.common.arena.SpindleArena;
mount core.database.common.types.ArenaWireBuf;
mount core.database.postgres.wire.codec.encode_numeric_from_int;

fn write_amount(buf: &mut ArenaWireBuf, arena: &mut SpindleArena, amount: Int) -> Bool {
    encode_numeric_from_int(buf, arena, amount)
}
```

### Lettura di un text search vector {#reading-a-text-search-vector}

Chiamare `decode_tsvector(&slice, &arena)` e usare `lexemes()` sul vettore restituito. Ciascun lessema espone il proprio testo come slice dell'arena e le proprie posizioni come sequenza presa in prestito. Un lessema spogliato ha una sequenza vuota. Le posizioni PostgreSQL contano le parole partendo da uno. I pesi D, C, B e A hanno rispettivamente i valori 0, 1, 2 e 3.

```verum
mount core.database.postgres.wire.codec.PgTsPosition;

fn is_title_match(hit: &PgTsPosition) -> Bool {
    hit.position() == 1 && hit.weight() == 3
}
```

### Campi compositi {#composite-fields}

Chiamare `decode_composite(&slice, &arena)` per leggere un record binario. Il valore decodificato espone `field_count()` e `into_fields()`. Ciascun campo fornisce il proprio OID di tipo PostgreSQL tramite `type_oid()`. Il suo metodo consumante `into_parts()` restituisce l'OID e una slice di arena opzionale. Una slice assente indica SQL NULL. Usare la stessa arena quando si legge un campo presente.

`encode_composite(buf, arena, fields)` scrive una sequenza di campi in un `ArenaWireBuf` attraverso una `SpindleArena` mutabile.

Per l'accesso tipizzato, `decode_composite_at` restituisce `Result<TypedValue, DbError>` che avvolge `TypedValue.TvComposite(TypedComposite)`. I metodi `arity()` e `field_at(index)` del `TypedComposite` interno espongono i campi nell'ordine di dichiarazione PostgreSQL. Ciascun campo conserva il proprio OID di tipo sul filo anche quando il suo valore è SQL NULL.

Usare `populate_from_pg_type` con una connessione e un `CompositeRegistry` per cercare i campi per nome. La connessione asincrona usa `populate_from_pg_type_async`. Un nome di tipo non qualificato segue il search path della connessione. Gli identificatori qualificati da schema e tra virgolette seguono la sintassi dei nomi di tipo di PostgreSQL. Una singola query al catalogo legge il tipo visibile e i relativi campi ordinati, incluso il layout vuoto di un tipo composito con zero attributi. Il driver registra lo snapshot dopo aver decodificato ogni riga.

`field_by_name` prende in prestito il campo selezionato quando il nome esiste, le arietà concordano e l'OID di tale campo corrisponde allo schema. Un SQL NULL presente ha un campo il cui `value()` è `Maybe.None`. Un nome mancante, un'arietà obsoleta o un OID non corrispondente fanno sì che la ricerca stessa restituisca `Maybe.None`.

## Modello degli errori {#error-model}

I decodificatori di payload backend restituiscono `BackendDecodeError` per risposte malformate. Il driver traduce i messaggi `ErrorResponse` del server tramite `dberr_from_pg`. La classe SQLSTATE `08` produce `DbError.ConnectionFailed`, e la classe `28` produce `DbError.AuthFailed`. Altre classi producono `DbError.QueryFailed` con SQLSTATE, messaggio del server e posizione numerica opzionale dello statement. Uno SQLSTATE mancante o non valido utilizza `XX000`.

Il runner delle migrazioni restituisce il `DbError` originale quando un passaggio fallisce e la pulizia ha successo. Se anche la registrazione del fallimento, il rollback di un passaggio precedente o il rilascio del lock falliscono, il runner restituisce un errore dell'adattatore con codice `migration_cleanup_failed`. Il suo messaggio preserva entrambe le cause e nomina la fase di pulizia. L'errore combinato restituisce `false` da `is_retryable()`.

## Decodifica di righe di rete tipizzate {#decoding-typed-wire-rows}

`core.database.postgres.typed_row.TypedRow` legge una slice condivisa di
`TypedValue` e una descrizione di riga opzionale. Per decodificare una colonna, chiamare
`decode_field<T>(cells, index, desc)`. Gli indici partono da zero. Il decodificatore
riceve una vista a colonna singola della riga originale e la descrizione fornita.
Un indice inferiore a zero o oltre l'ultima colonna restituisce `DbError.Adapter`
con codice `TYPED_ROW_DECODE`.

## Facciata per righe tipizzate — `PgRow` (riesportata come `core.database.postgres.Row`) {#typed-row-façade-pgrow-re-exported-as-core-database-postgres-row}

`PgRow` (definita in `core.database.postgres.row` e riesportata dal modulo
ombrello come `core.database.postgres.Row`) è una vista indicizzata per nome di
colonna sulla coppia a livello di rete `(RowDescription, List<WireValue>)`
restituita da `PgConnection.simple_query` e `execute_prepared_typed`. Undici
getter tipizzati coprono le famiglie scalari e array di testo di PostgreSQL
registrate con controlli per OID, rigorosa disciplina NULL e copertura dei
formati di rete TEXT + BINARY su ogni percorso.

```verum
mount core.database.postgres.{Row};
// Percorso di definizione equivalente: mount core.database.postgres.row.PgRow;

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
let verified:   Maybe<Bool>       = row.get_bool_opt("verified")?;    // BOOL nullable
let nickname:   Maybe<Text>       = row.get_text_opt("nickname")?;    // TEXT nullable
let payload:    Maybe<List<Byte>> = row.get_bytes_opt("payload")?;    // BYTEA nullable
let created_at: Rfc3339Time       = row.get_timestamp("created_at")?;
```

Tutti gli undici getter tipizzati:

| Metodo | Tipo di ritorno | Famiglia OID | Formati di rete | Gestione NULL |
|---|---|---|---|---|
| `get_text` | `Result<Text, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY convergono) | `DbError.DecodeFailed` |
| `get_text_opt` | `Result<Maybe<Text>, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY convergono) | `Result.Ok(Maybe.None)` |
| `get_bool` | `Result<Bool, DbError>` | `BOOL` | `t`/`f` (TEXT) o `0x00`/`0x01` (BINARY) | `DbError.DecodeFailed` |
| `get_bool_opt` | `Result<Maybe<Bool>, DbError>` | `BOOL` | `t`/`f` (TEXT) o `0x00`/`0x01` (BINARY) | `Result.Ok(Maybe.None)` |
| `get_int` | `Result<Int, DbError>` | `INT2`, `INT4`, `INT8` | Testo decimale (TEXT) o big-endian con estensione di segno (BINARY) | `DbError.DecodeFailed` |
| `get_int_opt` | `Result<Maybe<Int>, DbError>` | `INT2`, `INT4`, `INT8` | Testo decimale (TEXT) o big-endian con estensione di segno (BINARY) | `Result.Ok(Maybe.None)` |
| `get_bytes` | `Result<List<Byte>, DbError>` | `BYTEA` | `\x<hex>` secondo `bytea_output=hex` (TEXT) o byte grezzi (BINARY) | `DbError.DecodeFailed` |
| `get_bytes_opt` | `Result<Maybe<List<Byte>>, DbError>` | `BYTEA` | `\x<hex>` secondo `bytea_output=hex` (TEXT) o byte grezzi (BINARY) | `Result.Ok(Maybe.None)` |
| `get_timestamp` | `Result<Rfc3339Time, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Testo PostgreSQL normalizzato oppure int64 µs dall'epoca PG (BINARY) | `DbError.DecodeFailed` |
| `get_timestamp_opt` | `Result<Maybe<Rfc3339Time>, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Testo PostgreSQL normalizzato oppure int64 µs dall'epoca PG (BINARY) | `Result.Ok(Maybe.None)` |
| `get_text_array` | `Result<List<Text>, DbError>` | `_text` (1009), `_varchar` (1015), `_bpchar` (1014) | Letterale `{a,b,"c"}` (TEXT) o array binario 1-D (un array vuoto può avere 0 dimensioni) | `DbError.DecodeFailed` su colonna NULL; gli elementi NULL collassano in `""`, mentre `"NULL"` tra virgolette conserva il suo testo |

Inoltre introspezione: `column_count()`, `column_index(name) -> Maybe<Int>`,
`is_null(name) -> Bool`, `PgRow.new(description, values)` per il cablaggio
dell'adattatore (`PgRow` deriva `Clone` e `Debug`). Errori tramite `DbError.DecodeFailed { fault: DecodeFault {
column_index, column_name, expected_type, found_oid, detail } }` per
mancate corrispondenze di famiglia di tipi e `DbError.Adapter(AdapterSpecific)` con codice adattatore
`PG_ROW_COL_NOT_FOUND` per nomi di colonna sconosciuti.

**Disciplina NULL.** `get_X` genera errore quando la colonna è SQL-NULL;
`get_X_opt` restituisce `Result.Ok(Maybe.None)`. I chiamanti che interrogano colonne nullable
DEVONO usare la forma `_opt` — usare `get_text` su una colonna NULL è un
errore di programmazione.

## API di query parametrizzate — `AsyncPgPoolGuard` {#parameterised-query-api-asyncpgpoolguard}

Quattro metodi su `AsyncPgPoolGuard` preparano ed eseguono uno statement, quindi
tentano `close_prepared` sia dopo un risultato di esecuzione sia dopo un errore
di esecuzione. Ciascuna `PgRow` conserva i valori binari delle proprie colonne e gli SQL null. Il
getter timestamp restituisce nanosecondi per microsecondi prima e dopo
l'epoca PostgreSQL, e segnala un errore di decodifica per timestamp infiniti.
Mantenere la guardia fino al completamento
dell'operazione, catturarne il risultato, quindi tentare esplicitamente il rilascio prima
di propagare un ordinario errore di query. `release().await` non restituisce alcuna conferma
di consegna né verdetto di integrità; la pulizia in caso di panic e cancellazione resta
soggetta alle [limitazioni del pool](./database#connection-pools-and-release).

```verum
let pool: AsyncPgPool = ...;
let conn = pool.acquire().await?;

// Cattura il risultato in modo che un ordinario errore di query non salti il rilascio.
let query_result = conn.query(
    &"SELECT * FROM users WHERE active = $1",
    [Maybe.Some(TvBool(true))],
).await;
conn.release().await;
let rows: List<PgRow> = query_result?;
```

| Metodo | Risultato riuscito |
|---|---|
| `query` | Tutte le righe come `List<PgRow>`. |
| `query_one` | La prima `PgRow`; segnala SQLSTATE `02000` quando nessuna riga è disponibile. |
| `query_one_opt` | La prima riga come `Maybe<PgRow>`, con `Maybe.None` per un risultato vuoto. Le righe fornite senza descrizione producono un errore dell'adattatore. |
| `execute_with_params` | Il tag di comando come `Text`, ad esempio `UPDATE 3`. |

Inoltre quattro deleghe prive di parametri che inoltrano alla `AsyncPgConnection`
interna: `execute(sql)`, `simple_query(sql)`, `ping()`,
`prepare(sql)`.

**Codifica dei parametri.** Il chiamante passa una `List<Maybe<TypedValue>>` —
tipicamente costruita tramite i costruttori `Tv*` da
`core.database.postgres.wire.typed`. `Maybe.None` viene codificato come SQL NULL;
`Maybe.Some(value)` passa attraverso il codificatore binario per OID e finisce nella
sezione dei parametri del frame Bind.

**Proiezione dei risultati.** Ogni cella di `List<List<TypedValue>>` di `execute_prepared_typed`
viene codificata in un `WireValue` in formato binario
(`WireFormat.FmtBinary`) tramite `core.database.postgres.wire.typed.encode_result_cells`,
preservando gli SQL NULL affinché `PgRow` gestisca sia i risultati TEXT di simple-query sia
i risultati binari dei prepared statement attraverso i suoi getter unificati controllati per OID.

## Listener asincroni e backup di base {#asynchronous-listeners-and-base-backups}

`connect_listener_async(config).await` restituisce l'handle dopo che il worker ha eseguito l'autenticazione e configurato il socket. Chiamare `subscribe(channel, capacity).await` per creare un ricevitore locale, quindi `listen(channel).await` per registrare il canale su PostgreSQL. Leggere `channel`, `payload` e `sender_pid` da ciascuna notifica.

`AsyncPgListener` consegna le notifiche ricevute durante la conferma di un comando `LISTEN` o `UNLISTEN` prima di leggere il frame successivo. Ogni sottoscrittore corrispondente con spazio nella propria coda riceve una copia. Una coda piena scarta la copia di quel sottoscrittore. Quando tutti i mittenti di comandi si disconnettono, il listener invia a PostgreSQL un messaggio `Terminate` e chiude il socket.

Ciascuna voce di tablespace riporta il proprio OID PostgreSQL (`oid`), il proprio percorso sorgente (`location`) e la propria dimensione stimata in blocchi da 1024 byte (`size_kb`). Un chunk di tablespace trasporta il proprio indice a base zero e i propri byte in `BseTsChunk { ts_idx, bytes }`.

Gli handle `AsyncBaseBackupSession` clonati consumano un unico stream di eventi. Chiamare `close().await` svuota gli eventi non letti e restituisce il risultato terminale del worker. Ogni handle può recuperare l'errore di database originale anche dopo che un lettore ha consumato `BseFailed`. Il drop dell'ultimo handle interrompe una lettura su socket pendente.

Nell'interprete il listener cede il passo tra una lettura su socket e l'altra, così i chiamanti possono sottoscriversi, inviare comandi e ricevere notifiche sulla stessa connessione. Quando la coda degli eventi di backup è piena, il worker cede il passo finché un lettore non libera spazio. I chunk dei tablespace, i chunk del manifest e l'evento finale mantengono il loro ordine di protocollo. Nell'interprete, una lettura pendente dal socket di backup può comunque occupare il thread che effettua l'invio.

## Replica in streaming {#streaming-replication}

Una connessione di replica entra in modalità streaming quando PostgreSQL invia
`CopyBothResponse`. Il primo frame WAL rimane disponibile al lettore.
I cloni di una connessione asincrona condividono il socket. Le letture prelevano i frame su richiesta.
L'handshake e i comandi utilizzano il trasporto sincrono, e le letture in streaming
inattive rilasciano il lock di sessione tra tentativi temporizzati.

`AsyncPgReplicationConnection.attach_cancellation_token` e
`LsnTracker.attach_cancellation_token` accettano `&CancellationToken`. Il chiamante
può passare `source.token()` e mantenere il controllo tramite `source.cancel()`. La
connessione accetta un token già cancellato. La chiusura della connessione
ritira le registrazioni pendenti.

La chiusura di una sessione di replica attiva invia un frame `Terminate` di PostgreSQL
e rilascia il socket. Se la scrittura del frame fallisce, `close().await` restituisce
l'errore di trasporto. Una lettura successiva segnala l'errore terminale una sola volta,
quindi restituisce `Maybe.None`. Una seconda chiusura sulla sessione condivisa ha successo.

Per la replica logica con `pgoutput`, ogni modifica di riga trasporta la descrizione
della relazione in vigore al momento della decodifica della modifica. `PgoRelationCache.record`
memorizza un descrittore per ID di relazione e restituisce un `Shared<RelationMessage>`.
Una ricerca condivide quello stesso descrittore. Un annuncio di schema successivo sostituisce
la voce di cache. Gli eventi già consegnati conservano i nomi di colonna e gli OID di tipo
precedenti, anche dopo che la cache viene rilasciata.

`decode_pgoutput` legge un payload alla volta. Un avvio di stream distingue
il primo segmento da una continuazione. Un'interruzione di stream trasporta l'ID della
transazione di livello superiore e l'ID della sottotransazione interrotta. La sua `position`
opzionale contiene sia la posizione WAL sia il timestamp di interruzione. PostgreSQL invia questa
coppia quando lo streaming parallelo è abilitato dalla versione 4 del protocollo in poi.
Il decodificatore rifiuta flag malformati, coppie parziali e byte extra sui
messaggi riconosciuti. Preserva il payload dei tag di messaggio sconosciuti.
[Formati dei messaggi di replica logica di PostgreSQL](https://www.postgresql.org/docs/current/protocol-logicalrep-message-formats.html).

Chiamare `update_received` quando un consumatore riceve WAL, `confirm_flush` dopo
l'archiviazione durevole e `confirm_apply` dopo l'applicazione a valle. Il tracker
riporta il prefisso applicato fino alla posizione di flush confermata. Il suo arresto
attende che il feedback periodico si fermi e ritorna quando il frame di stato finale
è stato scritto sul socket. PostgreSQL espone le posizioni segnalate
come `write_lsn`, `flush_lsn` e `replay_lsn` in `pg_stat_replication`.

## Limitazioni attuali {#whats-not-in-this-module-yet}

* Pattern di resilienza del pool di connessioni (riconnessione automatica + retry).
* Codec tipizzato `pgvector`.

Vedere anche: [stdlib → database](./database.md) per la
superficie multi-vendor, e
[stdlib → database (mysql)](./database-mysql.md) per
l'implementazione gemella.
