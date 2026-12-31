---
sidebar_position: 42
title: "core.database.postgres — PostgreSQL-Treiber in reinem Verum"
description: "Implementierung des PostgreSQL-v3-Wire-Protokolls in reinem Verum — ohne libpq, ohne FFI-Shim. Affine Transaktionen, Abfrageabbruch, LISTEN/NOTIFY, COPY-Streaming, SCRAM-SHA-256-Authentifizierung, Extended Protocol mit Prepared-Statement-Cache."
status: partial
status_detail: "Ring 5 (domain). Die Interpreter-Abdeckung in core-tests/database/postgres umfasst auth/scram, adapter, base_backup, composite_registry, config, connection, copy, error, extended, migrations, notify, pg_prepared_session, pg_stmt_cache, pgoutput, pipeline, pool, async_pool, replication, replication_tracker, row, stmt_cache, transaction, typed_database, typed_row, wire/* und async_{base_backup, connection, copy, listener, pgoutput, pgoutput_buffered, pgoutput_typed, replication, typed_database}; Live-Netzwerk-E/A und native AOT-Parität erfordern eine separate Validierung."
locale: "de"
canonicalId: "stdlib/database-postgres"
canonicalSha256: "faa7ffa88eddb21f"
slug: "/de/docs/stdlib/database-postgres"
---

# `core.database.postgres` — PostgreSQL-Treiber in reinem Verum {#core-database-postgres-pure-verum-postgresql-driver}

**Ring 5 (`domain`) — PostgreSQL-v3-Wire-Protokoll-Treiber in reinem Verum**

`core.database.postgres` — Codename **spindle (Postgres-Backend)** — ist
eine Implementierung des v3-Wire-Protokolls von PostgreSQL in reinem
Verum. Protokoll-Encoder und -Decoder sind in Verum geschrieben, ohne
einen `libpq`-FFI-Shim. Dies entfernt nicht die Abhängigkeiten der
zugrundeliegenden [Netzwerk-Laufzeit](./net.md).

Der Adapter implementiert die in `core.database.common.protocol`
definierten anbieterübergreifenden Protokolle (`Adapter`, `Connection`,
affines `Transaction`, `Pool`, `Row`, `Params`), sodass Handler-Code über
die Backends SQLite / Postgres / MySQL portierbar ist — siehe
[die anbieterübergreifende Fähigkeitstabelle](./database#postgres-mysql-parity-surface).

## Eine PostgreSQL-Treiber-Oberfläche wählen {#choosing-a-postgres-driver-surface}

| Bedarf | Verwenden | Primäre Oberfläche |
| --- | --- | --- |
| Synchrone Einzelverbindungs-Abfragen, SCRAM-Authentifizierung und explizites Pooling | `core.database.postgres.{connection, pool}` | `PgConfig`, `connect`, `PgConnection`, `PgPool`, `PgRow` (`Row`), `cancel_running_query` |
| Nicht-blockierende asynchrone Abfragen, Verbindungspools und typisierte Datenbank-Handles | `core.database.postgres.{async_connection, async_pool, async_typed_database}` | `AsyncPgConnection`, `AsyncPgPool`, `AsyncPgPoolGuard`, `async_database_from_pool`, `AsyncPgPreparedSession` |
| Explizite oder Callback-begrenzte ACID-Transaktionen und Savepoints | `core.database.postgres.transaction` | `with_transaction`, `PgTransaction`, `PgTxOpts`, `AsyncPgTxScope`, `savepoint` |
| Durchsatzstarke vorbereitete Anweisungen, clientseitiges Pipelining und Massen-`COPY` | `core.database.postgres.{extended, pipeline, copy}` | `PgStmtCache`, `PgPipeline`, `PipelineHandle`, `copy_in`, `copy_out` |
| Echtzeit-Pub/Sub-Benachrichtigungen (`LISTEN`/`NOTIFY`), Basis-Backups und logisches CDC | `core.database.postgres.{notify, async_listener, async_base_backup, replication, pgoutput}` | `NotifyDispatcher`, `AsyncPgListener`, `AsyncBaseBackupSession`, `AsyncPgReplicationConnection`, `decode_pgoutput`, `LsnTracker` |
| Herstellerneutraler Code, portabel über SQLite, PostgreSQL und MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Schnellstart {#quick-start}

### Reiner Konfigurations-Builder (ohne Datenbankserver ausführbar) {#pure-pg-config}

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

### Verbinden und eine Abfrage ausführen {#connecting-and-querying}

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

## Architekturschichten {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  ÖFFENTLICHE API      PgConnection, PgTransaction        │
├─────────────────────────────────────────────────────────────┤
│ L6  SITZUNG              cancel, listen/notify, copy        │
├─────────────────────────────────────────────────────────────┤
│ L5  EXTENDED PROTOCOL    Parse / Bind / Execute / Sync;     │
│                          Prepared-Cache pro Verbindung      │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTHENTIFIZIERUNG    SCRAM-SHA-256-PLUS, Channel Bind   │
├─────────────────────────────────────────────────────────────┤
│ L3  WIRE-FRAMES          Frontend / Backend / Nachrichtentypen │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  über core.net.tls                  │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  über core.net.tcp.TcpStream        │
└─────────────────────────────────────────────────────────────┘
```

## Eine Verbindung öffnen {#opening-a-connection}

Klartext-Interpreter-Verbindungen unterstützen SCRAM-Authentifizierung,
vorbereitete Abfragen (Prepared Queries), binäre und textuelle Parameter,
Fehlerbehebung nach SQL-Fehlern sowie explizites Schließen. Abgelehnte
Authentifizierung und TLS-Ablehnung geben ebenfalls ihre TCP-Sockets frei.

Die Interpreter-Validierung deckt den PostgreSQL-Speicherpfad der
Registry ab: Schreib- und Lesevorgänge über frische Prozesse hinweg,
exakte gespeicherte Bytes, identische Wiederholungen, widersprüchliche
Datensätze und konkurrierende Schreiber unter einer eingeschränkten
Publisher-Rolle. Damit ist das getestete Speicherverhalten belegt;
vollständiges HTTP-Publishing, Crash-Recovery und dauerhafte
Wiederverwendung gepoolter Sitzungen erfordern weiterhin eine
Anwendungsvalidierung. PostgreSQL-gestütztes Registry-Publishing ist
nicht produktionsreif. Native Kompilierung lehnt Lesevorgänge auf
gepackten Arrays über Kontrollfluss hinweg weiterhin ab. TLS-Verbindungen
erfordern eine separate Ende-zu-Ende-Validierung.

```verum
mount core.database.postgres.{PgConfig, PgConnection, connect};

// `new` übernimmt die fünf Verbindungsfelder positionell.
let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
    .with_application_name("reports")
    .with_connect_timeout_ms(5000);

// Oder für eine lokale Wegwerf-Instanz:
let cfg = PgConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Eine besessene `PgConfig` implementiert `Send` und kann in den Thread
verschoben werden, der die Verbindung öffnet.

`AsyncPgPool.launch` akzeptiert ein positives Maximum und ein Minimum
zwischen null und diesem Maximum. Ein Minimum von null startet einen
leeren Pool und verschiebt die erste Verbindung bis zum Checkout. Eine
ungültige Größe gibt vor dem Öffnen einer Verbindung den Adapterfehler
`ASYNC_POOL` zurück.

Synchrone `PgPool`-Checkouts erfordern eine explizite Freigabe als
gesund oder verworfen. Asynchrone Guards verfügen über separate
kanalbasierte Rückgabepfade; eine automatische Bereinigung wird durch
ihre affine Deklaration nicht gewährleistet. Siehe
[Verbindungspools und Freigabe](./database#connection-pools-and-release).

`async_database_from_pool(pool)` gibt ein
`Database<AsyncPgPool, DbReadWriteTx>` zurück. Binden Sie
`AsyncPgTransactions` aus `core.database.postgres` ein, um `begin().await`
oder `begin_with_opts(&opts).await` aufzurufen. Beide geben einen
`AsyncPgTxScope` zurück. Führen Sie Anweisungen auf `tx.conn_ref()` aus
und beenden Sie den Gültigkeitsbereich mit `tx.commit().await` oder
`tx.rollback().await`.

Binden Sie `AsyncPgReadDatabase` für `query_simple` und
`AsyncPgWriteDatabase` für `execute_simple` ein. Ein `DbRead`-Handle kann
Zeilen abfragen. Das Starten einer Transaktion erfordert `CanTx`, und das
Ausführen eines Schreibvorgangs erfordert `CanWrite`.

## Affine `PgTransaction` {#affine-pgtransaction}

`PgTransaction` folgt derselben deklarierten affinen Disziplin wie das
SQLite-Handle: höchstens eine verbrauchende Verwendung, ohne
`@must_consume`-Anforderung. Aufrufer müssen manuelle Transaktionen über
`commit_tx` oder `rollback_tx` abschließen und Fehler behandeln; ein
unbenutztes Handle wird nicht allein deshalb abgelehnt, weil es affin ist.
Siehe [Transaktionseigentümerschaft und Bereinigungsgrenzen](./database#affine-transaction).

`with_transaction` versucht ein Commit, nachdem der Callback `Ok`
zurückgibt, oder ein Best-Effort-Rollback nach `Err`. Ein Rollback-Fehler
ersetzt nicht den ursprünglichen Rumpffehler. Panic- und
Abbruchbereinigung werden weder durch diesen Helfer noch durch die affine
Deklaration gewährleistet.

Die asynchrone Transaktions-API gibt ein `AsyncPgTransaction` zurück,
nachdem der Verbindungs-Actor `BEGIN` bestätigt hat. Commit und Rollback
verbrauchen dieses Token. Die Transaktions- und Savepoint-Helfer geben
einen Adapterfehler mit dem Code `ACTOR_CLOSED` zurück, wenn die Mailbox
eine Anfrage ablehnt oder der Antwortkanal schließt. Geht eine Antwort
nach dem Absenden verloren, kann der Aufrufer aus diesem Fehler nicht
auf das Datenbankergebnis schließen.

`core.database.postgres.async_connection.connect(&cfg, capacity).await`
gibt das Handle zurück, nachdem der Server `ReadyForQuery` erreicht hat.
Klone übermitteln Anfragen an dieselbe primäre Sitzung.
`execute(&sql).await` gibt das Command-Tag des Servers zurück.
`cancel_running_query().await` öffnet einen separaten Socket und sendet
die Prozess-ID und das Geheimnis aus `BackendKeyData`. Hat der Server den
Schlüssel weggelassen, gibt der Abbruch `CANCEL_NO_KEY` zurück.

```verum
mount core.database.postgres.{
    PgTransaction, PgTxOpts,
    PgTkSerializable, PgAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

// Empfohlen — Callback-Kombinator.
with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`PgTxOpts` hält seine Felder privat und erstellt Transaktionsoptionen über `pg_tx_opts_default()`, `.with_isolation(...)`, `.with_mode(...)` und `.with_deferrable(...)`:

| Option | Werte |
|---|---|
| `isolation: PgTxKind` | `PgTkReadCommitted` (Standard), `PgTkRepeatableRead`, `PgTkSerializable` |
| `mode: PgAccessMode` | `PgAmReadWrite` (Standard), `PgAmReadOnly` |
| `deferrable: PgDeferrable` | `PgDfNone` (Standard), `PgDfDeferrable`, `PgDfNotDeferrable` |

Tiefenverteidigung (Defence-in-depth): `commit_tx` prüft
`conn.tx_status()` (gesteuert durch jedes serverseitige `ReadyForQuery`)
und verweigert das Absenden, wenn sich die Verbindung in
`TxFailedTransaction` (Postgres erfordert nach einem Fehler ein ROLLBACK)
oder `TxIdle` (keine laufende Transaktion) befindet — es meldet
`DbMisuse(...)`, statt die stille Warnung NOTICE auszugeben.

`rollback_tx` gibt für `TxIdle`, wo der Server die Transaktion bereits
beendet hat, sofort `Ok` zurück. Andernfalls sendet es `ROLLBACK`, was
fehlschlagen kann. Beide Abschlussfunktionen verbrauchen das Handle auch
dann, wenn sie einen Fehler zurückgeben; stellen Sie die Verbindung vor
einer erneuten Verwendung wieder her oder verwerfen Sie sie, statt zu
versuchen, dieses Token wiederzuverwenden. Behandeln Sie in manuellem Code
Abfragefehler vor der Rückkehr, damit ein frühes `?` den Rollback-Versuch
nicht überspringt.

## Abfrageabbruch {#query-cancellation}

PostgreSQL-Protokoll §6.1.7: Der Abbruch muss über eine *separate*
TCP-Verbindung erfolgen (der ursprüngliche Socket ist durch die
aktive Abfrage belegt). Der Treiber erfasst `(process_id, secret_key)`
aus dem Startup-Frame `BackendKeyData` und bietet zwei Einstiegspunkte:

```verum
// Komfort — nutzt den gespeicherten backend_key der Verbindung.
conn.cancel_running_query(&"localhost", 5432)?;

// Eigenständig — für Aufrufer, die das Tupel außerhalb einer PgConnection halten
// (Pool-Reservierungen, Supervisor-Watchdogs, Audit-Log-Replay).
mount core.database.postgres.cancel_running_query_at;
cancel_running_query_at(&"localhost", 5432, pid, secret_key, Maybe.None)?;
```

Übergeben Sie `Maybe.Some(local_addr)`, um den Abbruch-Socket an einen
lokalen Endpunkt zu binden. Bei `Maybe.None` wählt das Betriebssystem die
Quelladresse. Beide Formen lösen Hostname und Port gemeinsam auf,
einschließlich IPv6-Literalen. Eine erfolgreiche Rückkehr bedeutet, dass
der Treiber die vollständige Anfrage geschrieben hat. PostgreSQL sendet
keine Antwort und hat die Abfrage möglicherweise bereits abgeschlossen.

`PgConnection.cancel_running_query` verwendet die lokale IP und den
IPv6-Schnittstellenbereich der primären Verbindung, sofern verfügbar. Das
Betriebssystem weist dem Abbruch-Socket einen separaten lokalen Port zu,
sodass die primäre Sitzung verbunden bleiben kann.

## LISTEN / NOTIFY {#listen-notify}

```verum
// Abonnieren.
conn.listen(&"orders_channel")?;

// Veröffentlichen (maskiert einfache Anführungszeichen der Nutzlast nach SQL-Standard).
conn.notify(&"orders_channel", &"order_id=42")?;

// Alle ausstehenden Wire-Level-NotificationResponse-Einträge abholen.
let pending = conn.take_notifications();
let _pending_count = pending.len();

// Blockieren, bis mindestens eine Benachrichtigung auf der Verbindung eintrifft.
let batch = conn.wait_for_notification()?;
```

`NotificationResponse` ist der interne Wire-Frame (seine Felder sind privat und seine Zugriffsmethoden auf `core.database.postgres` beschränkt). Für Pub/Sub auf Anwendungsebene mit öffentlichen Feldern `channel`, `payload` und `sender_pid` auf `Notification` verwenden Sie `core.database.postgres.notify.NotifyDispatcher` / `NotificationStream` (synchron) oder `connect_listener_async` / `AsyncPgListener` (asynchron, siehe [Asynchrone Listener und Base-Backups](#asynchronous-listeners-and-base-backups)).

Implementierung: `read_message` demultiplext `BmNotification(...)`-Frames
automatisch in `conn.notifications`, wann immer der Server eine zwischen
Abfragerunden sendet. Aufrufer auf höherer Ebene sehen nur synchrone
Antwortströme; Benachrichtigungen sammeln sich transparent an.

## COPY FROM / TO — Massen-Streaming {#copy-from-to-bulk-streaming}

5–10× schneller als selbst gepipelinetes `INSERT` für den Masseneinzug,
da der Server die Parse+Bind-Roundtrips pro Zeile überspringt:

```verum
mount core.database.postgres.copy.{copy_in, copy_out};

// Masseneinzug — eine Zeile pro List<Text>-Eintrag, tabulatorgetrennt.
let n_rows = copy_in(&"events")
    .with_columns(["ts", "user_id", "kind"])
    .run(&mut conn, &rows)?;

// Massenexport.
let chunks = copy_out(&"users")
    .with_columns(["id", "email"])
    .run(&mut conn)?;
```

Treibermethoden auf `PgConnection` (niedrigere Ebene):

* `copy_in_bytes(sql, rows: &List<List<Byte>>) -> Result<Int, DbError>`
* `copy_in_text_lines(sql, rows: &List<Text>) -> Result<Int, DbError>` — automatischer Zeilenumbruchabschluss
* `copy_fail_in(reason: &Text) -> Result<(), DbError>` — mitten im Stream abbrechen
* `copy_out_bytes(sql) -> Result<List<List<Byte>>, DbError>`

## SCRAM-SHA-256-PLUS-Authentifizierung {#scram-sha-256-plus-authentication}

`core.database.postgres.auth.scram` implementiert SCRAM-SHA-256 und
verifiziert die Serversignatur, bevor die Authentifizierung erfolgreich
abschließt. Wenn TLS aktiv ist und der Server `SCRAM-SHA-256-PLUS`
anbietet, nutzt der Treiber den Serverzertifikat-Hash für Channel
Binding; ein fehlender Zertifikat-Hash lässt die Authentifizierung
fehlschlagen.

Der Client erfordert geordnete Nonce-, Salt- und Iterationsattribute,
lehnt nicht unterstützte zwingende Erweiterungen und doppelte
Authentifizierungsattribute ab und verlangt, dass die Server-Nonce die
Client-Nonce erweitert. Fehlerhafte Challenges belassen den Client in
seinem Fehlerzustand. Unabhängige kryptographische Testvektoren decken
einfache sowie kanalgebundene Nachweise und die Serververifikation ab.

Klartext-Passwort- und MD5-Challenges werden zur Laufzeit abgelehnt. Ein
Server mit `trust` kann eine erfolgreiche Authentifizierung ohne
Passwort-Challenge senden; konfigurieren Sie den Server so, dass er
SCRAM erfordert. Es gibt kein `@allow_legacy_auth`-Opt-in.

`PgConfig.with_connect_timeout_ms(ms)` setzt die TCP-Verbindungsfrist
über aufgelöste Adressen hinweg. Null wählt blockierende
TCP-Verbindungsversuche. TLS-Aushandlung und SCRAM-Authentifizierung
nutzen blockierende Lese- und Schreibvorgänge auf dem verbundenen Stream.

`PtmDisable` verwendet Klartext. Andere Modi senden zunächst einen
`SSLRequest` über die TCP-Verbindung. `PtmAllow` akzeptiert eine
Klartext-Ablehnung durch den Server. Die übrigen Modi melden
`TLS_REJECTED_BY_SERVER`, wenn der Server TLS ablehnt. Wenn der Server
akzeptiert und der TLS-Anbieter fehlschlägt, meldet der Treiber
`TLS_HANDSHAKE_FAILED`. Sowohl `PtmVerifyCa` als auch `PtmVerifyFull`
fordern eine vollständige Zertifikatsprüfung einschließlich des
Hostnamens an.

## Extended Protocol {#extended-protocol}

`core.database.postgres.extended` deckt Parse / Bind / Describe /
Execute / Sync ab. Die LRU-Liste pro Verbindung in
`core.database.postgres.pg_stmt_cache` fasst standardmäßig 128
vorbereitete Anweisungen. Ein Cache-Treffer überspringt Parse.

`PgStmtCache.lookup(&sql)` und `invalidate(&sql)` vergleichen den
ursprünglichen SQL-Text. Leerzeichen innerhalb eines angeführten Werts
sind signifikant. `insert(statement)` verwendet das von der
vorbereiteten Anweisung aufgezeichnete SQL und gibt jedes verdrängte
Server-Handle zum Schließen an den Aufrufer zurück.

Verwenden Sie eine `AsyncPgPreparedSession` mit genau einer physischen
Verbindung, einschließlich Klonen ihres asynchronen Handles. Meldet eine
Ausführung SQLSTATE `26000` (`invalid_sql_statement_name`), bereitet
`query_cached` das SQL erneut vor und führt es einmalig mit den
ursprünglichen typisierten Parametern aus. Ein zweites `26000` oder jeder
andere Ausführungsfehler erreicht den Aufrufer.

### Pipeline-Stapel {#pipeline-batches}

`PgPipeline.submit` nimmt die kodierte Anfrage entgegen und gibt ein
affines `PipelineHandle` zurück. Der Verbindungstreiber schreibt einen
Stapel mit einem abschließenden Sync und leitet Antworten in
Einreichungsreihenfolge an ihre Handles weiter. Nach dem Pumpen der
Verbindung rufen Sie `handle.wait()` einmalig auf, um das Ergebnis
entgegenzunehmen. Handles dürfen in einer anderen Reihenfolge als der
Einreichung eingesammelt werden.

Auf Wire-Ebene gibt `flush_into` null zurück, solange eine Sync-Runde
aussteht. Eine `ErrorResponse` erreicht die fehlgeschlagene Anweisung.
Bei `ReadyForQuery` erhalten spätere Anweisungen aus demselben Stapel
`PIPELINE_ABORTED`. Nach dem Flush eingereihte Anweisungen bleiben für
den nächsten Stapel verfügbar. Ein vorzeitiges `ReadyForQuery` mit
fehlender Abschlussantwort erzeugt `PIPELINE_INCOMPLETE` für die
betroffenen Anweisungen. Das Schließen oder Verwerfen der Pipeline weckt
ausstehende Handles.


## Wire-Protokoll-Oberfläche {#wire-protocol-surface}

Frame-Builder + -Parser liegen unter `core.database.postgres.wire`:

| Modul | Oberfläche |
|---|---|
| `wire.frame` | `try_parse_tagged(bytes)` liest einen längenpräfigierten Frame. `into_frame()` gibt den dekodierten `PgFrame` zurück. `into_parts()` gibt den Frame und die Anzahl der verbrauchten Eingabe-Bytes einschließlich Tag und Längenfeld zurück. |
| `wire.frontend` | `startup`, `simple_query`, `parse`, `bind`, `execute`, `sync`, `flush`, `terminate`, `cancel_request`, `copy_data`, `copy_done`, `copy_fail`, SCRAM-Helfer |
| `wire.backend` | `parse_backend(frame, formats)` → `BackendMessage`; `BmAuth` / `BmReadyForQuery` / `BmRowDescription` / `BmDataRow` / `BmCommandComplete` / `BmError` / `BmNotice` / `BmNotification` / `BmCopyInResponse` / `BmCopyOutResponse` / `BmCopyData` / `BmCopyDone` / `BmParseComplete` / `BmBindComplete` / `BmCloseComplete` / usw. |
| `wire.types` | `BE_*` / `FE_*` Byte-Konstanten, `TX_*` Status-Bytes, `AUTH_*` SASL-Subcodes |

In einer `DataRow` bezeichnet eine Spaltenlänge von `-1` SQL NULL und
eine Länge von null einen vorhandenen leeren Wert. Beide Zeilen-Decoder
lehnen abgeschnittene Spalten, andere negative Längen und überzählige
Bytes nach den deklarierten Spalten ab. `parse_data_row_arena(payload, formats, arena)`
dekodiert jede Nicht-NULL-Spalte als `ArenaSlice`, verpackt in einer
`ArenaWireRow`, in die `SpindleArena` der Verbindung und läuft innerhalb
eines zeilenweisen `ArenaScope`, sodass eine fehlgeschlagene Zeile ihre
Teilallokationen zurückrollt.

Lesen Sie Arena-gestützte Zeilen mit derselben `SpindleArena`, die sie
erzeugt hat. Da `SpindleArena` an das gepinnte Chunk-Wachstum von
`GenerationalArena` delegiert, alloziert das Wachsen der Arena einen
neuen Chunk und pinnt vorherige Chunks an Ort und Stelle, statt
bisherigen Speicher zu verschieben oder freizugeben; dekodierte
`ArenaSlice`-Werte und `ArenaWireRow`-Ergebnisse bleiben daher sowohl bei
Wachstum innerhalb einer Zeile als auch über mehrere Zeilen hinweg an
ihren ursprünglichen Speicheradressen gültig. Das Verwerfen eines
Abfrage-Scopes (`ArenaScope.discard` / `with_query_scope`) spult den
Snapshot über alle innerhalb dieses Scopes hinzugefügten Chunks zurück
und lässt die darin vorgenommenen Allokationen verfallen (einschließlich
vorhandener leerer Felder), während Allokationen aus früheren Scopes
lesbar bleiben. Das Zurücksetzen (`SpindleArena.reset()`, ausgeführt,
wenn eine gepoolte Verbindung gesund freigegeben wird) gibt ausgemusterte
Chunks frei, verwendet den aktiven Puffer wieder und erhöht die gemeinsame
Generation, sodass jedes vor dem Reset erzeugte `ArenaSlice` und jede
`ArenaWireRow` ungültig wird; `destroy()` gibt alle Chunks frei und
invalidiert sämtliche Slices. Um Spalten-Bytes über ein Scope-Zurückspulen
oder ein Arena-Reset hinaus zu behalten, rufen Sie `slice.to_owned(&arena)`
auf, solange der Slice gültig ist.

## Binäre Typ-Codecs {#binary-type-codecs}

`core.database.postgres.wire.codec` enthält den binären Wire-Codec für
eingebaute skalare PostgreSQL-Typen, Arrays, Ranges und Composites. Der
Codec trennt den Kodier- und Dekodierpfad, sodass sich Parameterbindung
(Verum-Wert → PG-Bytes) und Zeilendekodierung (PG-Bytes → Verum-Wert)
pro Typ unabhängig entwickeln können.

Die Dispatch-Tabelle `supports_binary` gibt für jeden Typ `true` zurück,
den der binäre Pfad tragen kann; Typen außerhalb der Tabelle fallen auf
die textuelle `FmtText`-Darstellung zurück, sodass die Verbindung bei
einer exotischen OID niemals steckenbleibt.

### Abdeckungsmatrix {#coverage-matrix}

| PG-Typ            | Dekodieren | Kodieren | Hinweise |
|--------------------|--------|--------|-------|
| `BOOL` / `BYTEA`   | ✓      | ✓      | Direktdurchlauf (Pass-through). |
| `INT2` / `INT4` / `INT8` | ✓ | ✓ | Netzwerk-Byte-Reihenfolge. |
| `FLOAT4` / `FLOAT8`| ✓      | ✓      | IEEE 754. |
| `TEXT` / `VARCHAR` | ✓      | ✓      | UTF-8. |
| `UUID`             | ✓      | ✓      | 16 Bytes. |
| `DATE` / `TIME` / `TIMESTAMP[TZ]` | ✓ | ✓ | µs-Präzision, Postgres-Epoche. |
| `INTERVAL`         | ✓      | ✓      | Tripel (Monate, Tage, µs). |
| `JSON` / `JSONB`   | ✓      | ✓      | JSONB-Versionsbyte erhalten. |
| `INET` / `CIDR`    | ✓      | ✓      | Familienbyte + Präfix. |
| **`NUMERIC`**      | ✓      | ✓      | Ganzzahl-Schnellpfad sowie binäre `Decimal`- / `BigDecimal`- / Text-Encoder. |
| **`tsvector`**     | ✓      | —      | Binäre Dekodierung; Kodierung serverseitig über `to_tsvector`. |
| **`composite` / `record`** | ✓ | ✓  | `(type_oid, ArenaSlice)` pro Feld über `decode_composite` / `encode_composite`. |
| **`array<T>`** für jedes obige `T` | ✓ | ✓ | Header + Element-für-Element-Dispatch. |
| `range<T>`         | ✓      | ✓      | `(lower, upper, flags)`. |

Die Wire-Codecs decken eingebaute skalare, Array- und Composite-Typen
von PostgreSQL ab, einschließlich `NUMERIC` und `tsvector`. Die
Parameterbindung nutzt diese Codecs für eingebaute Typen ohne Rückfall
auf `FmtText`.

### Numerische Parameter {#numeric-parameters}

Verwenden Sie `encode_numeric_from_int` für ganze Zahlen. Die Dezimal-
und Text-Encoder akzeptieren denselben Ausgabepuffer und dieselbe
veränderliche Verbindungs-Arena. Jeder gibt einen booleschen Wert zurück,
der anzeigt, ob der Parameter geschrieben wurde. Der binäre Decoder nimmt
den Eingabe-Slice und seine Arena entgegen.

```verum
mount core.database.common.arena.SpindleArena;
mount core.database.common.types.ArenaWireBuf;
mount core.database.postgres.wire.codec.encode_numeric_from_int;

fn write_amount(buf: &mut ArenaWireBuf, arena: &mut SpindleArena, amount: Int) -> Bool {
    encode_numeric_from_int(buf, arena, amount)
}
```

### Einen Textsuchvektor lesen {#reading-a-text-search-vector}

Rufen Sie `decode_tsvector(&slice, &arena)` auf und verwenden Sie
`lexemes()` auf dem zurückgegebenen Vektor. Jedes Lexem stellt seinen
Text als Arena-Slice und seine Positionen als geliehene Sequenz bereit.
Ein gestripptes Lexem hat eine leere Sequenz. PostgreSQL-Positionen
zählen Wörter ab eins. Die Gewichte D, C, B und A haben die Werte 0, 1,
2 bzw. 3.

```verum
mount core.database.postgres.wire.codec.PgTsPosition;

fn is_title_match(hit: &PgTsPosition) -> Bool {
    hit.position() == 1 && hit.weight() == 3
}
```

### Zusammengesetzte Felder (Composites) {#composite-fields}

Rufen Sie `decode_composite(&slice, &arena)` auf, um einen binären
Datensatz zu lesen. Der dekodierte Wert stellt `field_count()` und
`into_fields()` bereit. Jedes Feld liefert seine PostgreSQL-Typ-OID über
`type_oid()`. Sein verbrauchendes `into_parts()` gibt die OID und einen
optionalen Arena-Slice zurück. Ein fehlender Slice bedeutet SQL NULL.
Verwenden Sie beim Lesen eines vorhandenen Felds dieselbe Arena.

`encode_composite(buf, arena, fields)` schreibt eine Folge von Feldern
über eine veränderliche `SpindleArena` in einen `ArenaWireBuf`.

Für typisierten Zugriff gibt `decode_composite_at` ein
`Result<TypedValue, DbError>` zurück, das `TypedValue.TvComposite(TypedComposite)`
umhüllt. Die Methoden `arity()` und `field_at(index)` des inneren
`TypedComposite` legen Felder in PostgreSQL-Deklarationsreihenfolge offen.
Jedes Feld behält seine Wire-Typ-OID bei, selbst wenn sein Wert SQL NULL ist.

Verwenden Sie `populate_from_pg_type` mit einer Verbindung und einer
`CompositeRegistry`, um Felder nach Namen nachzuschlagen. Die asynchrone
Verbindung nutzt `populate_from_pg_type_async`. Ein unqualifizierter
Typname folgt dem Suchpfad der Verbindung. Schema-qualifizierte und
angeführte Bezeichner folgen PostgreSQLs Typnamenssyntax. Eine einzige
Katalogabfrage liest den sichtbaren Typ und seine geordneten Felder,
einschließlich des leeren Layouts eines Composite mit null Attributen.
Der Treiber registriert den Snapshot nach dem Dekodieren jeder Zeile.

`field_by_name` leiht das ausgewählte Feld aus, wenn der Name existiert,
die Stelligkeiten übereinstimmen und die OID dieses Felds zum Schema
passt. Ein vorhandenes SQL NULL hat ein Feld, dessen `value()` gleich
`Maybe.None` ist. Ein fehlender Name, eine veraltete Stelligkeit oder
eine nicht übereinstimmende OID lässt das Nachschlagen selbst `Maybe.None`
zurückgeben.

## Fehlermodell {#error-model}

Backend-Payload-Decoder geben für fehlerhafte Antworten
`BackendDecodeError` zurück. Der Treiber übersetzt `ErrorResponse`-Nachrichten
des Servers über `dberr_from_pg`. SQLSTATE-Klasse `08` erzeugt
`DbError.ConnectionFailed` und Klasse `28` erzeugt `DbError.AuthFailed`.
Andere Klassen erzeugen `DbError.QueryFailed` mit dem SQLSTATE, der
Servermeldung und einer optionalen numerischen Anweisungsposition. Ein
fehlender oder ungültiger SQLSTATE verwendet `XX000`.

Der Migrations-Runner gibt den ursprünglichen `DbError` zurück, wenn ein
Schritt fehlschlägt und die Bereinigung gelingt. Schlägt auch das
Aufzeichnen des Fehlers, das Zurückrollen eines früheren Schritts oder
das Freigeben der Sperre fehl, gibt der Runner einen Adapterfehler mit
dem Code `migration_cleanup_failed` zurück. Seine Meldung bewahrt beide
Ursachen und benennt die Bereinigungsphase. Der kombinierte Fehler gibt
bei `is_retryable()` `false` zurück.

## Typisierte Wire-Zeilen dekodieren {#decoding-typed-wire-rows}

`core.database.postgres.typed_row.TypedRow` liest einen geteilten Slice
aus `TypedValue` und eine optionale Zeilenbeschreibung. Um eine Spalte
zu dekodieren, rufen Sie `decode_field<T>(cells, index, desc)` auf.
Indizes beginnen bei null. Der Decoder erhält eine einspaltige Ansicht
der ursprünglichen Zeile sowie die übergebene Beschreibung. Ein Index
unter null oder jenseits der letzten Spalte gibt `DbError.Adapter` mit
dem Code `TYPED_ROW_DECODE` zurück.

## Typisierte Zeilen-Fassade — `PgRow` (re-exportiert als `core.database.postgres.Row`) {#typed-row-façade-pgrow-re-exported-as-core-database-postgres-row}

`PgRow` (definiert in `core.database.postgres.row` und aus dem Dachmodul als
`core.database.postgres.Row` re-exportiert) ist eine nach Spaltennamen indizierte
Ansicht über das Wire-Level-Paar `(RowDescription, List<WireValue>)`, das von
`PgConnection.simple_query` und `execute_prepared_typed` zurückgegeben wird.
Elf typisierte Getter decken die registrierten skalaren und Text-Array-Familien
von PostgreSQL mit Pro-OID-Prüfungen, strikter NULL-Disziplin sowie TEXT- +
BINARY-Wire-Format-Abdeckung auf jedem Pfad ab.

```verum
mount core.database.postgres.{Row};
// Äquivalenter Definitionspfad: mount core.database.postgres.row.PgRow;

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
let verified:   Maybe<Bool>       = row.get_bool_opt("verified")?;    // nullbares BOOL
let nickname:   Maybe<Text>       = row.get_text_opt("nickname")?;    // nullbares TEXT
let payload:    Maybe<List<Byte>> = row.get_bytes_opt("payload")?;    // nullbares BYTEA
let created_at: Rfc3339Time       = row.get_timestamp("created_at")?;
```

Alle elf typisierten Getter:

| Methode | Rückgabetyp | OID-Familie | Wire-Formate | NULL-Behandlung |
|---|---|---|---|---|
| `get_text` | `Result<Text, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY laufen zusammen) | `DbError.DecodeFailed` |
| `get_text_opt` | `Result<Maybe<Text>, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY laufen zusammen) | `Result.Ok(Maybe.None)` |
| `get_bool` | `Result<Bool, DbError>` | `BOOL` | `t`/`f` (TEXT) oder `0x00`/`0x01` (BINARY) | `DbError.DecodeFailed` |
| `get_bool_opt` | `Result<Maybe<Bool>, DbError>` | `BOOL` | `t`/`f` (TEXT) oder `0x00`/`0x01` (BINARY) | `Result.Ok(Maybe.None)` |
| `get_int` | `Result<Int, DbError>` | `INT2`, `INT4`, `INT8` | Dezimaltext (TEXT) oder vorzeichenerweiterndes Big-Endian (BINARY) | `DbError.DecodeFailed` |
| `get_int_opt` | `Result<Maybe<Int>, DbError>` | `INT2`, `INT4`, `INT8` | Dezimaltext (TEXT) oder vorzeichenerweiterndes Big-Endian (BINARY) | `Result.Ok(Maybe.None)` |
| `get_bytes` | `Result<List<Byte>, DbError>` | `BYTEA` | `\x<hex>` gemäß `bytea_output=hex` (TEXT) oder Rohbytes (BINARY) | `DbError.DecodeFailed` |
| `get_bytes_opt` | `Result<Maybe<List<Byte>>, DbError>` | `BYTEA` | `\x<hex>` gemäß `bytea_output=hex` (TEXT) oder Rohbytes (BINARY) | `Result.Ok(Maybe.None)` |
| `get_timestamp` | `Result<Rfc3339Time, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Normalisierter PostgreSQL-Text oder int64-µs seit PG-Epoche (BINARY) | `DbError.DecodeFailed` |
| `get_timestamp_opt` | `Result<Maybe<Rfc3339Time>, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Normalisierter PostgreSQL-Text oder int64-µs seit PG-Epoche (BINARY) | `Result.Ok(Maybe.None)` |
| `get_text_array` | `Result<List<Text>, DbError>` | `_text` (1009), `_varchar` (1015), `_bpchar` (1014) | `{a,b,"c"}`-Literal (TEXT) oder eindimensionales binäres Array (leeres Array darf 0 Dimensionen haben) | `DbError.DecodeFailed` bei Spalten-NULL; NULL-Elemente werden zu `""`, während angeführtes `"NULL"` seinen Text behält |

Dazu Introspektion: `column_count()`, `column_index(name) -> Maybe<Int>`,
`is_null(name) -> Bool`, `PgRow.new(description, values)` für die
Adapter-Verdrahtung (`PgRow` leitet `Clone` und `Debug` ab). Fehler über
`DbError.DecodeFailed { fault: DecodeFault {
column_index, column_name, expected_type, found_oid, detail } }` für
Typfamilien-Abweichungen sowie `DbError.Adapter(AdapterSpecific)` mit dem
Adapter-Code `PG_ROW_COL_NOT_FOUND` für unbekannte Spaltennamen.

**NULL-Disziplin.** `get_X` liefert einen Fehler, wenn die Spalte
SQL-NULL ist; `get_X_opt` gibt `Result.Ok(Maybe.None)` zurück. Aufrufer, die nullbare
Spalten abfragen, MÜSSEN die `_opt`-Form verwenden — der Aufruf von
`get_text` auf einer NULL-Spalte ist ein Programmierfehler.

## Parametrisierte Abfrage-API — `AsyncPgPoolGuard` {#parameterised-query-api-asyncpgpoolguard}

Vier Methoden auf `AsyncPgPoolGuard` bereiten eine Anweisung vor, führen
sie aus und versuchen anschließend `close_prepared` sowohl nach einem
Ausführungsergebnis als auch nach einem Ausführungsfehler. Jede `PgRow`
behält die binären Werte und SQL-Nulls ihrer Spalten. Der
Zeitstempel-Getter gibt Nanosekunden für Mikrosekunden vor und nach der
PostgreSQL-Epoche zurück und meldet bei unendlichen Zeitstempeln einen
Dekodierfehler. Behalten Sie den Guard, bis die Operation abgeschlossen
ist, fangen Sie das Ergebnis auf und versuchen Sie explizit die Freigabe,
bevor Sie einen gewöhnlichen Abfragefehler weiterleiten. `release().await`
gibt keine Zustellbestätigung und kein Gesundheitsurteil zurück; Panic-
und Abbruchbereinigung unterliegen weiterhin den
[Pool-Einschränkungen](./database#connection-pools-and-release).

```verum
let pool: AsyncPgPool = ...;
let conn = pool.acquire().await?;

// Ergebnis auffangen, damit ein gewöhnlicher Abfragefehler die Freigabe nicht überspringt.
let query_result = conn.query(
    &"SELECT * FROM users WHERE active = $1",
    [Maybe.Some(TvBool(true))],
).await;
conn.release().await;
let rows: List<PgRow> = query_result?;
```

| Methode | Erfolgreiches Ergebnis |
|---|---|
| `query` | Alle Zeilen als `List<PgRow>`. |
| `query_one` | Die erste `PgRow`; meldet SQLSTATE `02000`, wenn keine Zeile verfügbar ist. |
| `query_one_opt` | Die erste Zeile als `Maybe<PgRow>`, mit `Maybe.None` bei leerem Ergebnis. Ohne Beschreibung gelieferte Zeilen erzeugen einen Adapterfehler. |
| `execute_with_params` | Das Command-Tag als `Text`, etwa `UPDATE 3`. |

Zusätzlich vier parameterlose Delegationen an die innere
`AsyncPgConnection`: `execute(sql)`, `simple_query(sql)`, `ping()`,
`prepare(sql)`.

**Parameterkodierung.** Der Aufrufer übergibt eine
`List<Maybe<TypedValue>>` — typischerweise über die `Tv*`-Konstruktoren
aus `core.database.postgres.wire.typed` erstellt. `Maybe.None` kodiert als
SQL NULL; `Maybe.Some(value)` durchläuft den Pro-OID-Binärencoder und landet im
Parameterabschnitt des Bind-Frames.

**Ergebnisprojektion.** Jede Zelle aus der `List<List<TypedValue>>` von
`execute_prepared_typed` wird über
`core.database.postgres.wire.typed.encode_result_cells` in einen `WireValue`
im Binärformat (`WireFormat.FmtBinary`) kodiert, wobei SQL-NULLs erhalten
bleiben, sodass `PgRow` sowohl Simple-Query-TEXT-Ergebnisse als auch binäre
Prepared-Statement-Ergebnisse über seine einheitlichen OID-geprüften Getter
verarbeitet.

## Asynchrone Listener und Base-Backups {#asynchronous-listeners-and-base-backups}

`connect_listener_async(config).await` gibt das Handle zurück, nachdem der
Worker sich authentifiziert und den Socket konfiguriert hat. Rufen Sie
`subscribe(channel, capacity).await` auf, um einen lokalen Empfänger zu
erzeugen, und danach `listen(channel).await`, um den Kanal bei PostgreSQL
zu registrieren. Lesen Sie `channel`, `payload` und `sender_pid` aus
jeder Benachrichtigung.

`AsyncPgListener` liefert Benachrichtigungen, die während der Bestätigung
eines `LISTEN`- oder `UNLISTEN`-Befehls eingehen, noch vor dem Lesen des
nächsten Frames aus. Jeder passende Abonnent mit Platz in seiner
Warteschlange erhält eine Kopie. Eine volle Warteschlange verwirft die
Kopie dieses Abonnenten. Wenn alle Befehlssender die Verbindung trennen,
sendet der Listener eine `Terminate`-Nachricht an PostgreSQL und schließt
den Socket.

Jeder Tablespace-Eintrag meldet seine PostgreSQL-OID (`oid`), seinen
Quellpfad (`location`) und seine geschätzte Größe in 1024-Byte-Blöcken
(`size_kb`). Ein Tablespace-Chunk trägt seinen nullbasierten Index und
seine Bytes in `BseTsChunk { ts_idx, bytes }`.

Geklonte `AsyncBaseBackupSession`-Handles konsumieren einen gemeinsamen
Ereignisstrom. Der Aufruf von `close().await` leert ungelesene
Ereignisse und gibt das Endergebnis des Workers zurück. Jedes Handle kann
den ursprünglichen Datenbankfehler abrufen, selbst nachdem ein Leser
`BseFailed` konsumiert hat. Das Verwerfen des letzten Handles unterbricht
einen ausstehenden Socket-Lesevorgang.

Im Interpreter gibt der Listener zwischen Socket-Lesevorgängen die
Kontrolle ab (yield), sodass Aufrufer auf derselben Verbindung abonnieren,
Befehle absetzen und Benachrichtigungen empfangen können. Ist die
Backup-Ereignis-Warteschlange voll, gibt der Worker die Kontrolle ab, bis
ein Leser Platz schafft. Tablespace-Chunks, Manifest-Chunks und das
abschließende Ereignis behalten ihre Protokollreihenfolge. Im Interpreter
kann ein ausstehender Lesevorgang vom Backup-Socket den einreichenden
Thread weiterhin belegen.

## Streaming-Replikation {#streaming-replication}

Eine Replikationsverbindung wechselt in den Streaming-Modus, sobald
PostgreSQL `CopyBothResponse` sendet. Der erste WAL-Frame bleibt für den
Leser verfügbar. Klone einer asynchronen Verbindung teilen sich den
Socket. Lesevorgänge ziehen Frames bei Bedarf. Handshake und Befehle
verwenden synchronen Transport, und unbeschäftigte Streaming-Lesevorgänge
geben die Sitzungssperre zwischen zeitgesteuerten Versuchen frei.

`AsyncPgReplicationConnection.attach_cancellation_token` und
`LsnTracker.attach_cancellation_token` akzeptieren `&CancellationToken`.
Der Aufrufer kann `source.token()` übergeben und die Kontrolle über
`source.cancel()` behalten. Die Verbindung akzeptiert auch ein bereits
abgebrochenes Token. Das Schließen der Verbindung zieht ihre ausstehenden
Registrierungen zurück.

Das Schließen einer aktiven Replikationssitzung sendet einen
PostgreSQL-`Terminate`-Frame und gibt den Socket frei. Schlägt das
Schreiben des Frames fehl, gibt `close().await` den Transportfehler
zurück. Ein nachfolgender Lesevorgang meldet den Endfehler einmalig und
gibt danach `Maybe.None` zurück. Ein zweites Schließen auf der geteilten
Sitzung gelingt.

Bei logischer Replikation mit `pgoutput` trägt jede Zeilenänderung die
Relationsbeschreibung, die beim Dekodieren der Änderung gültig war.
`PgoRelationCache.record` speichert einen Deskriptor nach Relations-ID
und gibt ein `Shared<RelationMessage>` zurück. Ein Nachschlagen teilt
denselben Deskriptor. Eine spätere Schema-Ankündigung ersetzt den
Cache-Eintrag. Bereits ausgelieferte Ereignisse behalten ihre bisherigen
Spaltennamen und Typ-OIDs bei, auch nachdem der Cache freigegeben wurde.

`decode_pgoutput` liest jeweils eine Nutzlast. Ein Stream-Start
unterscheidet das erste Segment von einer Fortsetzung. Ein Stream-Abbruch
trägt die Transaktions-ID der obersten Ebene und die abgebrochene
Untertransaktions-ID. Sein optionales `position` enthält sowohl die
WAL-Position als auch den Abbruchzeitstempel. PostgreSQL sendet dieses
Paar, wenn paralleles Streaming ab Protokollversion 4 aktiviert ist. Der
Decoder lehnt fehlerhafte Flags, unvollständige Paare und überzählige
Bytes bei erkannten Nachrichten ab. Er bewahrt die Nutzlast unbekannter
Nachrichten-Tags.
[PostgreSQL-Nachrichtenformate für logische Replikation](https://www.postgresql.org/docs/current/protocol-logicalrep-message-formats.html).

Rufen Sie `update_received` auf, wenn ein Konsument WAL empfängt,
`confirm_flush` nach dauerhafter Speicherung und `confirm_apply` nach
nachgelagerter Anwendung. Der Tracker meldet das angewandte Präfix bis
zur bestätigten Flush-Position. Sein Herunterfahren wartet, bis
periodisches Feedback stoppt, und kehrt zurück, wenn der letzte
Status-Frame auf den Socket geschrieben wurde. PostgreSQL legt die
gemeldeten Positionen als `write_lsn`, `flush_lsn` und `replay_lsn` in
`pg_stat_replication` offen.

## Aktuelle Einschränkungen {#whats-not-in-this-module-yet}

* Resilienzmuster für Verbindungspools (Auto-Reconnect + Retry).
* Typisierter `pgvector`-Codec.

Siehe auch: [stdlib → Datenbank](./database.md) für die
anbieterübergreifende Oberfläche und
[stdlib → Datenbank (MySQL)](./database-mysql.md) für die
Schwesterimplementierung.
