---
sidebar_position: 43
title: core.database.mysql — MySQL-8-Treiber in reinem Verum
description: "Implementierung des MySQL-8-Binärprotokolls in reinem Verum — kein libmysqlclient, kein FFI-Shim. Affine Transaktionen, vorbereitete Anweisungen über COM_STMT_PREPARE/EXECUTE, caching_sha2_password-Authentifizierung, GTID-Mengenalgebra und Binlog-CDC-Streaming."
status: partial
status_detail: "Ring 5 (Domain). Die Interpreter-Abdeckung in core-tests/database/mysql umfasst auth/caching_sha2, adapter, async_binlog, async_binlog_consumer, async_connection, async_pool, async_prepared_session, async_typed_database, binlog, binlog_rows, config, connection, decimal_codec, error, gtid, json_binary, load_data_csv, pool, prepared, stmt_cache, transaction, typed_database, typed_prepared, typed_row, wkb_decoder und wire/{backend, frame, frontend, types}; asynchrones Live-Binlog-Streaming und Netzwerkpfade erfordern eine separate Validierung."
locale: "de"
canonicalId: "stdlib/database-mysql"
canonicalSha256: "9431cf65d8caeddf"
slug: "/de/docs/stdlib/database-mysql"
---

# `core.database.mysql` — MySQL-8-Treiber in reinem Verum {#core-database-mysql-pure-verum-mysql-8-driver}

**Ring 5 (`domain`) — MySQL-8.0-Binärprotokoll-Treiber in reinem Verum**

`core.database.mysql` — Codename **spindle (mysql backend)** — ist eine
Implementierung des MySQL-8.0-Binärprotokolls in reinem Verum. Sein Encoder
und Decoder verwenden keinen `libmysqlclient`-FFI-Shim. Die Abhängigkeiten der
zugrunde liegenden [Netzwerk-Laufzeit](./net.md) bleiben davon unberührt.

Der Adapter implementiert die herstellerübergreifenden Protokolle aus
`core.database.common.protocol` (`Adapter`, `Connection`, affine
`Transaction`, `Pool`, `Row`, `Params`), sodass Handler-Code über die
Backends SQLite / Postgres / MySQL hinweg portabel ist — siehe
[die herstellerübergreifende Fähigkeitstabelle](./database#postgres-mysql-parity-surface).

## Eine MySQL-Treiber-Oberfläche wählen {#choosing-a-mysql-driver-surface}

| Bedarf | Verwenden | Primäre Oberfläche |
| --- | --- | --- |
| Synchrone Abfragen, `caching_sha2_password`-Authentifizierung und explizites Pooling | `core.database.mysql.{connection, pool}` | `MysqlConfig`, `connect`, `MysqlConnection`, `MysqlPool`, `MySimpleQueryResult` |
| Nicht-blockierende asynchrone Verbindungen, Pools, zwischengespeicherte vorbereitete Sitzungen und typisierte Handles | `core.database.mysql.{async_connection, async_pool, async_prepared_session, async_typed_database}` | `AsyncMysqlConnection`, `AsyncMysqlPool`, `AsyncMysqlPreparedSession`, `async_mysql_database_from_pool` |
| Explizite oder Callback-begrenzte Transaktionen, Isolationsstufen und Savepoints | `core.database.mysql.transaction` | `with_transaction`, `MysqlTransaction`, `MyTxOpts`, `AsyncMysqlTxScope`, `savepoint` |
| Parametrisierte vorbereitete Anweisungen im Binärprotokoll (`COM_STMT_PREPARE` / `EXECUTE`) | `core.database.mysql.{prepared, stmt_cache, typed_prepared}` | `StmtParam`, `prepare`, `execute_prepared`, `typed_prepared_rows`, `MysqlStmtCache` |
| Massen-`LOAD DATA LOCAL INFILE`, Binlog-CDC-Streaming und GTID-Checkpointing | `core.database.mysql.{load_data_csv, binlog, binlog_rows, gtid}` | `load_data_local_async`, `AsyncMysqlBinlogStream`, `attach_table_map_cache`, `GtidSet`, `parse_gtid_set`, `BinlogConfig` |
| MySQL-Binär-`DECIMAL` und räumliche WKB/EWKB → GeoJSON-Dekodierung | `core.database.mysql.{decimal_codec, wkb_decoder, typed_row}` | `encode_mysql_decimal`, `decode_mysql_decimal_to_bigdecimal`, `decode_wkb`, `decode_geometry_with_srid`, `MysqlTypedRow` |
| Herstellerneutraler Code, portabel über SQLite, PostgreSQL und MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Schnellstart {#quick-start}

### Reiner Konfigurations-Builder (ohne Datenbankserver ausführbar) {#pure-mysql-config}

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

### Verbinden und eine Abfrage ausführen {#connecting-and-querying}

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

## Architekturschichten {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  ÖFFENTLICHE API      MysqlConnection, MysqlTransaction  │
├─────────────────────────────────────────────────────────────┤
│ L6  SITZUNG              vorbereitete Anweisungen (Binär)   │
├─────────────────────────────────────────────────────────────┤
│ L5  BEFEHLE              COM_QUERY / COM_STMT_PREPARE /     │
│                          EXECUTE / CLOSE / RESET / PING     │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTHENTIFIZIERUNG    caching_sha2_password (Standard)   │
├─────────────────────────────────────────────────────────────┤
│ L3  WIRE-FRAMES          MysqlPacket (längenpräfigiert)     │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  über core.net.tls                  │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  über core.net.tcp.TcpStream        │
└─────────────────────────────────────────────────────────────┘
```

## Eine Verbindung öffnen {#opening-a-connection}

```verum
mount core.database.mysql.{MysqlConfig, MysqlConnection, connect};

// `new` nimmt die fünf Verbindungsfelder positionell entgegen.
let cfg = MysqlConfig.new("localhost", 3306, "alice", "secret", "prod")
    .with_connect_timeout_ms(5000);

// `with_character_set` nimmt die NUMERISCHE Collation-ID, keinen Namen —
// Standard ist 255 (utf8mb4_0900_ai_ci).
let cfg = cfg.with_character_set(255);

// Oder für eine lokale Wegwerf-Instanz:
let cfg = MysqlConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Ein besessenes `MysqlConfig` implementiert `Send` und kann in den Thread
verschoben werden, der die Verbindung öffnet.

`core.database.mysql.async_connection.connect(&cfg, capacity).await` gibt nach
der Authentifizierung ein Handle zurück. Seine Klone teilen sich die
Verbindungs-ID aus der Server-Begrüßung. Der Worker bewahrt die vom Server
gemeldete Anzahl betroffener Zeilen. `cancel_running_query().await` öffnet eine
zweite Verbindung mit den ursprünglichen Anmeldedaten und sendet `KILL QUERY`
mit dieser ID. `close().await` sendet `COM_QUIT` auf der primären Sitzung.

`with_connect_timeout_ms` setzt das TCP-Verbindungsbudget in Millisekunden. Der
Standard ist 10.000. Ein abgelaufener Verbindungsversuch liefert
`DbError.TimedOut` mit der Phase `TpConnect`. Eine abgelehnte Verbindung
liefert `DbError.ConnectionFailed` mit der Ursache `CekConnectRefused`.

`AsyncMysqlPool.launch` akzeptiert ein positives Maximum und ein Minimum
zwischen null und diesem Maximum. Ein Minimum von null startet einen leeren
Pool und verschiebt die erste Verbindung bis zum Checkout. Eine ungültige Größe
liefert den Adapterfehler `ASYNC_POOL`, noch bevor eine Verbindung geöffnet wird.

Synchrone `MysqlPool`-Checkouts erfordern eine explizite Freigabe als gesund
oder verworfen. `AsyncMysqlPoolGuard` nutzt einen anderen, Channel-basierten
Rückgabepfad; affiner Besitz begründet keine automatische Bereinigung. Siehe
[Verbindungspools und Freigabe](./database#connection-pools-and-release).

`async_mysql_database_from_pool(pool)` gibt ein
`Database<AsyncMysqlPool, DbReadWriteTx>` zurück. Binden Sie
`AsyncMysqlTransactions` aus `core.database.mysql` ein, um `begin().await` oder
`begin_with_opts(&opts).await` aufzurufen. Beide geben einen `AsyncMysqlTxScope`
zurück. Führen Sie Anweisungen auf `tx.conn_ref()` aus und beenden Sie den
Scope mit `tx.commit().await` oder `tx.rollback().await`.

Binden Sie `AsyncMysqlReadDatabase` für `query_simple` und
`AsyncMysqlWriteDatabase` für `execute_simple` ein. Ein `DbRead`-Handle kann
Zeilen abfragen. Das Starten einer Transaktion erfordert `CanTx`, und das
Ausführen eines Schreibzugriffs erfordert `CanWrite`.

Die Ausführung einer einfachen Abfrage liefert `MySimpleQueryResult`. Rufen Sie
`result.rows()` auf, um die Zeilen in Server-Reihenfolge auszuleihen. Eine
Abfrage ohne Treffer gibt eine leere Liste zurück.

## Affine `MysqlTransaction` {#affine-mysqltransaction}

`MysqlTransaction` ist als `affine` deklariert, ohne `@must_consume`-Anforderung:
es erlaubt höchstens eine konsumierende Verwendung. Aufrufer müssen manuelle
Transaktionen explizit über `commit_tx` oder `rollback_tx` beenden und den
zurückgegebenen Fehler behandeln. Der Modifikator lehnt nicht jeden vergessenen
abschließenden Aufruf ab und richtet keine Bereinigung beim Verlassen des
Scopes ein. Siehe
[Grenzen von Transaktionsbesitz und Bereinigung](./database#affine-transaction).

`with_transaction` versucht bei einem gewöhnlichen `Ok`-Ergebnis des Callbacks
ein Commit und bei `Err` ein Best-Effort-Rollback, wobei der ursprüngliche
Rumpf-Fehler erhalten bleibt, falls auch das Rollback fehlschlägt. Es installiert
keinen Panic- oder Abbruch-Schutz. Abschließende Aufrufe konsumieren das Token
auch im Fehlerfall; stellen Sie die Verbindung vor der Wiederverwendung wieder
her oder verwerfen Sie sie. Es folgen MySQL-spezifische Optionen:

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

`MyTxOpts` hält seine Felder privat und wählt Isolationsstufe und Zugriffsmodus über `my_tx_opts_default()`, `.with_isolation(...)` und `.with_mode(...)`.

| Option | Werte |
|---|---|
| `isolation: MyTxKind` | `MyTkRepeatableRead` (Treiberstandard), `MyTkReadCommitted`, `MyTkReadUncommitted`, `MyTkSerializable` |
| `mode: MyAccessMode` | `MyAmReadWrite` (Standard), `MyAmReadOnly` |

`MyTxOpts.begin_statements()` gibt die beiden Befehle in Ausführungsreihenfolge
zurück. Beispielsweise erzeugen serialisierbare Nur-Lese-Optionen
`SET TRANSACTION ISOLATION LEVEL SERIALIZABLE` gefolgt von
`START TRANSACTION READ ONLY`. Der synchrone Treiber wartet auf die erste
Antwort, bevor er den zweiten Befehl auf derselben Verbindung sendet. Der
asynchrone Treiber führt beide Schritte in einer Aktor-Anfrage aus. Beide geben
erst dann ein Transaktions-Handle zurück, wenn der Server beide Befehle
akzeptiert. Die Isolationseinstellung gilt nur für die nächste Transaktion.
[MySQL-Transaktionseigenschaften](https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html)

## Vorbereitete Anweisungen (Binärprotokoll) {#prepared-statements-binary-protocol}

3–5× schneller als das Textprotokoll `COM_QUERY` bei wiederholten Abfragen
UND die einzige sichere Oberfläche für parametrisierte Werte (Konkatenation im
Textprotokoll lädt zu SQL-Injection ein).

```verum
mount core.database.mysql.{
    typed_prepared_rows, StmtParam, param_null, param_int, param_text, param_blob, param_double,
};

let stmt = conn.prepare(&"SELECT id, name FROM users WHERE age > ? AND active = ?")?;

let mut params: List<StmtParam> = List.new();
params.push(param_int(18 as Int64));
params.push(StmtParam.SpTinyInt(1));       // BOOL → MY_TYPE_TINY (param_int erzeugt SpLongLong / MY_TYPE_LONGLONG)

let result = conn.execute_prepared(&stmt, &params)?;
let rows = typed_prepared_rows(&result, &stmt)?;

conn.close_prepared(&stmt)?;
```

`MysqlStmtCache.lookup(&sql)` und `invalidate(&sql)` vergleichen den
ursprünglichen SQL-Text. Leerzeichen innerhalb eines in Anführungszeichen
gesetzten Werts sind signifikant. `insert(statement)` verwendet das von der
vorbereiteten Anweisung aufgezeichnete SQL und gibt ein eventuell verdrängtes
Server-Handle zurück, damit der Aufrufer es schließen kann.

`AsyncMysqlPreparedSession.query_cached` hält vorbereitete Anweisungen für eine
physische Verbindung vor. Klone dieser Verbindung können dieselbe Sitzung
nutzen. Wenn MySQL `ER_UNKNOWN_STMT_HANDLER` (1243) zurückgibt, bereitet die
Sitzung das SQL erneut vor und führt es einmal mit den ursprünglichen
Parameterwerten aus. Ein zweiter Fehler 1243 oder jeder andere Ausführungsfehler
erreicht den Aufrufer.

`StmtParam` deckt die Typmenge des Binärprotokolls ab:

```verum
public type StmtParam is
      SpNull
    | SpTinyInt(Int)         // i8
    | SpShort(Int)           // i16 LE
    | SpLong(Int)            // i32 LE
    | SpLongLong(Int64)      // i64 LE
    | SpDouble(Float64)      // ieee754 double LE
    | SpFloat(Float)         // ieee754 single LE
    | SpString(Text)         // längenkodiertes UTF-8
    | SpBlob(List<Byte>);    // längenkodierte Rohbytes
```

Die Konstanten `MY_TYPE_*` (`MY_TYPE_TINY=0x01`, `MY_TYPE_LONGLONG=0x08`,
`MY_TYPE_VAR_STRING=0xFD`, `MY_TYPE_BLOB=0xFC`, …) decken die Wire-Bytes der
Feldtypen ab.

`typed_prepared_rows(&result, &stmt)` konvertiert jede Zeile anhand der beim
Vorbereiten der Anweisung aufgezeichneten Spaltentypen. Ein leeres Ergebnis
ergibt eine leere Liste. Um eine einzelne von `parse_binary_row` zurückgegebene
Rohzeile zu dekodieren, verwenden Sie `typed_prepared_row(&row, &column_types)`.

Der Paketleser konsumiert das Längenpräfix für jedes Feld variabler Breite.
Der typisierte Decoder bewahrt NULL-Positionen, liest vorzeichenbehaftete
Ganzzahl- und IEEE-Gleitkommafelder und gibt BLOB-Inhalte als Bytes zurück. Ein
Zeichenkettenfeld liefert Text für gültiges UTF-8 und Bytes für andere Eingaben.
Eine Zeile mit einer abweichenden Anzahl von Werten und Spaltentypen liefert
`PREPARED_ROW_ARITY`. Eine numerische Zelle mit falscher Größe liefert
`PREPARED_CELL`.

Ein Aufruf von `execute_prepared` mit falscher Parameteranzahl liefert
`DbError.Adapter` mit Code `PARAM_COUNT_MISMATCH`.

Unterstützt `CAP_DEPRECATE_EOF`: MySQL 8+ lässt zwischenzeitliche EOF-Pakete
zwischen `ColumnDefinitions` aus, sodass der Treiber bedingt ein EOF nur dann
mit `recv_packet` liest, wenn diese Fähigkeit NICHT ausgehandelt wurde.

## Dekodierung typisierter Binlog-Zeilen {#decoding-typed-binlog-rows}

`core.database.mysql.typed_row.MysqlTypedRow` liest einen geteilten Slice von
Binlog-Spaltenwerten. Übergeben Sie `row.as_slice()` an `T.from_mysql_row`,
wenn ein `DecodedRow` vorliegt. Um eine einzelne Spalte zu dekodieren, rufen Sie
`decode_field<T>(row.as_slice(), index)` auf. Indizes beginnen bei null. Der
Decoder erhält eine Ein-Spalten-Ansicht der ursprünglichen Zeile. Ein Index
unter null oder jenseits der letzten Spalte liefert `DbError.Adapter` mit Code
`MYSQL_TYPED_ROW_DECODE`.

## Dekodierung räumlicher Geometrien (WKB / EWKB → GeoJSON) {#spatial-geometry-decoding-wkb-ewkb-geojson}

`core.database.mysql.wkb_decoder` dekodiert binäre Geometriewerte aus MySQL-`GEOMETRY`-Spalten und Binlog-Zeilenereignissen in RFC-7946-GeoJSON-`JsonValue`-Objekte (`Point`, `LineString`, `Polygon`, `MultiPoint`, `MultiLineString`, `MultiPolygon` und `GeometryCollection`):

- `decode_wkb(bytes)` und `decode_ewkb(bytes)` verarbeiten sowohl Little-Endian- (`1`) als auch Big-Endian-Byte-Order-Header (`0`) (einschließlich verschachtelter Geometrien mit gemischter Byte-Reihenfolge), PostGIS-EWKB-High-Bit-Typflags (`EWKB_FLAG_Z`, `EWKB_FLAG_M`, `EWKB_FLAG_SRID`) sowie ISO-WKB-Z/M/ZM-Offsets (`+1000`, `+2000`, `+3000`).
- `decode_geometry_with_srid(bytes)` parst das 4-Byte-Little-Endian-SRID-Präfix von MySQL vor dem WKB-Körper und fügt bei einem SRID ungleich null ein EPSG-Mitglied `crs` an (wobei eine bereits vorhandene innere EWKB-SRID erhalten bleibt).
- Abgeschnittene Puffer, ungültige Byte-Order-Markierungen und unbekannte Geometrietyp-Codes liefern `DbError.Adapter` mit Code `WKB_DECODE`.

## Binäre Dezimalfelder {#binary-decimal-fields}

`core.database.mysql.decimal_codec` schreibt vorzeichenbehaftete Werte vom Typ
`Decimal` und `BigDecimal` über `encode_mysql_decimal` und
`encode_mysql_decimal_from_bigdecimal` in ein MySQL-Feld
`DECIMAL(precision, scale)`. Beide geben ein `Bool` zurück. Sie schneiden
überzählige Nachkommastellen in Richtung null ab und geben `false` zurück, wenn
der ganzzahlige Teil die Spaltenbreite überschreitet.

`mysql_decimal_byte_length` gibt die Feldgröße in Bytes zurück, oder null bei
einer ungültigen Deklaration. `precision` reicht von 1 bis 65 und `scale` von 0
bis 30, höchstens jedoch bis `precision`. `decode_mysql_decimal_to_bigdecimal`
bewahrt den vorzeichenbehafteten Koeffizienten und die deklarierte Skala. Ein
abgeschnittenes Feld, eine ungültige Deklaration oder eine für ihre Breite zu
große Zifferngruppe liefert ein `DbError`. Binlog-Zeilenereignisse verwenden
denselben Felddecoder.
[MySQL DECIMAL-Speicherformat](https://dev.mysql.com/doc/refman/8.4/en/precision-math-decimal-characteristics.html)

## `caching_sha2_password`-Authentifizierung {#cachingsha2password-authentication}

`core.database.mysql.auth.caching_sha2` — Standard-Plugin von MySQL 8.
Ablauf:

1. Der Server sendet eine verwürfelte Challenge im initialen Handshake.
2. Der Client berechnet `SHA256(password) XOR SHA256(SHA256(SHA256(password)) ‖ scramble)`.
3. Ein Server mit einem zwischengespeicherten Passwort-Prüfer kann
   `AuthMoreData(0x03)` gefolgt von einem OK-Paket zurückgeben.
   `AuthMoreData(0x04)` fordert die vollständige Authentifizierung an. Der
   Treiber sendet das Passwort innerhalb von TLS oder fordert bei einer
   Klartextverbindung den öffentlichen RSA-Schlüssel des Servers an.

Der initiale Handshake legt das vom Server angekündigte Authentifizierungs-Plugin
offen. Der X.509-Decoder extrahiert den vorzeichenlosen Modulus und Exponenten
aus einem DER-kodierten öffentlichen RSA-Schlüssel. Der Verbindungstreiber
benötigt zum Abschluss der Authentifizierung ebenfalls den MySQL-Stream-Adapter.

## Wire-Protokoll-Oberfläche {#wire-protocol-surface}

Frame-Builder + Parser liegen unter `core.database.mysql.wire`:

| Modul | Oberfläche |
|---|---|
| `wire.frame` | `try_parse_packet` gibt `None` zurück, solange ein Frame unvollständig ist. Bei einem vollständigen Frame gibt `outcome.into_parts()` das Paket und die Anzahl der aus der Eingabe zu konsumierenden Bytes zurück. `MysqlPacket.sequence()` und `payload()` legen Sequenzbyte und Nutzdaten offen. |
| `wire.frontend` | `handshake_response`, `com_query`, `com_ping`, `com_quit`, `com_init_db`, `com_reset_connection`, `com_stmt_prepare`, `com_stmt_execute`, `com_stmt_close`, `com_stmt_reset`, `auth_switch_response`, `MY_TYPE_*`-Feldtyp-Bytes sowie Parameter-Encoder für das binäre EXECUTE-Protokoll |
| `wire.backend` | `parse_initial_handshake`, `parse_ok`, `parse_err`, `parse_auth_switch`, `parse_auth_more`, `parse_column_def`, `parse_stmt_prepare_ok`, `parse_binary_row`, `classify(payload, capabilities) -> ServerPacketKind` |
| `wire.types` | Fähigkeits-Flags (`CAP_*`), Status-Flags (`STATUS_*`), `COM_*`-Opcodes, `SPINDLE_CLIENT_FLAGS` |

Ein Paketdecoder prüft vor dem Lesen seines Tags die minimale Header-Länge
(`MyFrameError` implementiert `Display`, `Debug`, `PartialEq` und `Eq`).
Prüfen Sie auf `MyFrameError.FeShort { wanted, available }` für einen
abgeschnittenen Header. Wenn das Tag zu einem anderen Pakettyp gehört, trägt
`MyFrameError.FeUnexpectedHeader { expected, actual }` beide Wire-Bytes.

Die Fähigkeitsmenge `SPINDLE_CLIENT_FLAGS` handelt alle 11 Flags aus:
`CAP_PROTOCOL_41 | CAP_SECURE_CONNECTION | CAP_PLUGIN_AUTH
| CAP_PLUGIN_AUTH_LENENC | CAP_CONNECT_WITH_DB |
CAP_TRANSACTIONS | CAP_LONG_FLAG | CAP_DEPRECATE_EOF |
CAP_MULTI_RESULTS | CAP_MULTI_STATEMENTS | CAP_LOCAL_FILES`.

## Streaming eines lokalen Infile {#streaming-a-local-infile}

`load_data_local_async(&conn, &sql, chunk_capacity).await` sendet das
übergebene SQL an den Verbindungs-Aktor und wartet auf dessen Bestätigung, bevor
ein Schreiber zurückgegeben wird. Der Aufruf von `writer.cancel(&reason).await`
übermittelt diesen Grund an den Aktor und wartet auf eine separate
Abbruch-Antwort. Falls das Anfrage-Postfach oder dessen Antwort-Channel während
des Öffnens geschlossen wird, gibt der Aufruf `DbError.Adapter` mit Code
`ACTOR_CLOSED` zurück.

## Konsumieren asynchroner Binlog-Ereignisse {#consuming-asynchronous-binlog-events}

`attach_table_map_cache(stream)` umschließt einen bestehenden Stream. Sein
`next_change().await` gibt `BcTableMap` zurück, wenn ein Schema eintrifft. Bei
einem Zeilenereignis gibt es `BcRowsRaw` zurück, bis die passende Tabellen-ID ein
Schema besitzt, danach `BcRowsDecoded` mit den Zeilen und deren Schema-Schnappschuss.
Eine spätere Table-Map für dieselbe ID gilt für nachfolgende Zeilen. Eine früher
dekodierte Änderung behält ihren ursprünglichen Schnappschuss. Ein Fehler bei
der Zeilendekodierung gibt `BcTerminated` zurück, und nicht zugehörige Ereignisse
behalten ihre ursprünglichen Nutzdaten in `BcOther`.

## Asynchrones Binlog-Herunterfahren {#asynchronous-binlog-shutdown}

Ein `AsyncMysqlBinlogStream` und seine Klone konsumieren einen einzigen
Ereignis-Stream. Der Aufruf von `close().await` fordert das Herunterfahren an,
unterbricht einen ausstehenden Socket-Lesevorgang und leert ungelesene
Ereignisse. Jeder Klon erhält dasselbe abschließende Ergebnis. Ein bereits von
`next_event_message()` gemeldeter Server- oder Dekodierungsfehler ist auch über
`close()` abrufbar. Das Verwerfen (Drop) des letzten Handles fordert das
Herunterfahren an und unterbricht den Lesevorgang.

Wenn die Binlog-Ereigniswarteschlange voll ist, gibt der Worker die Kontrolle ab
(yield), bis ein Leser Platz schafft. Ereignisse behalten ihre Wire-Reihenfolge.
Im Interpreter kann das Lesen von einem untätigen Server-Socket weiterhin den
einreichenden Thread belegen.

## GTID-Mengenalgebra und Replikation mit Wiederaufnahme ab Offset {#gtid-set-algebra-and-resume-from-offset-replication}

`core.database.mysql.gtid` (re-exportiert aus `core.database.mysql`)
implementiert kanonisches MySQL-GTID-Set-Parsing, -Formatierung, Mengenalgebra
sowie binäre Wire-Serialisierung für `COM_BINLOG_DUMP_GTID` und
`ET_PREVIOUS_GTIDS`-Ereignisse.

```verum
mount core.database.mysql.{
    GtidSet, GnoInterval, GnoIntervalSet,
    parse_gtid_set, format_gtid_set,
    encode_gtid_wire, decode_gtid_wire,
    BinlogConfig, BinlogStartFrom, BfGtidSet,
};

fn resume_binlog_from_gtid(server_id: Int, executed: &Text) -> Result<BinlogConfig, DbError> {
    // Striktes Parsen: gibt DbError bei fehlerhaften UUIDs oder Intervallen zurück
    let gtid_set: GtidSet = parse_gtid_set(executed)?;
    Result.Ok(BinlogConfig.from_gtid_set(server_id, gtid_set))
}
```

| Element | Signatur / Methoden | Hinweise |
|---|---|---|
| `GnoInterval` | `new(start, end)`, `singleton(gno)`, `contains(&self, gno)`, `count(&self)` | Inklusives `[start, end]`-Intervall im Speicher (`end >= start`); auf der binären Leitung auf halboffenes `[start, end + 1)` übersetzt |
| `GnoIntervalSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(gno)`, `add(iv)`, `clone()` | Sortierte, nicht überlappende, maximal zusammengeführte Intervalle pro Quell-UUID |
| `GtidSet` | `new()`, `is_empty()`, `arity()`, `count()`, `contains(&uuid, gno)`, `add_gtid(uuid, gno)`, `add_interval(uuid, iv)`, `union(&other)`, `intersect(&other)`, `subtract(&other)`, `clone()` | Kanonische UUID-sortierte Menge mit vollständiger Mengenalgebra |
| `parse_gtid_set` / `format_gtid_set` | `fn(&Text) -> Result<GtidSet, DbError>` / `fn(&GtidSet) -> Text` | Roundtrip der MySQL-Textform `uuid:1-100:200`; meldet `GTID_PARSE_BAD_UUID`, `GTID_PARSE_BAD_INTERVAL`, `GTID_PARSE_EMPTY_INTERVAL` und `GTID_PARSE_MISSING_COLON` |
| `encode_wire` / `decode_wire` | `fn(&GtidSet) -> List<Byte>` / `fn(&[Byte]) -> Result<GtidSet, DbError>` | Re-exportiert als `encode_gtid_wire` / `decode_gtid_wire` für binäre `COM_BINLOG_DUMP_GTID`-Payloads (`GTID_DECODE_TRUNCATED`, `GTID_DECODE_BAD_INTERVAL`) |
| `BinlogStartFrom.BfGtidSet` | `BfGtidSet { gtid_set: GtidSet }` | Strukturierte Startposition, konsumiert durch `BinlogConfig.from_gtid_set`, `BinlogConfig.try_from_gtid_text` und `BinlogConfig.from_gtid` |

Bevorzugen Sie `BinlogConfig.try_from_gtid_text(server_id, text)` oder
`BinlogConfig.from_gtid_set(server_id, set)`, wenn Prüfpunkte aus dauerhaftem
Speicher geladen werden; `BinlogConfig.from_gtid` fällt bei einem Parse-Fehler
stillschweigend auf ein leeres `GtidSet` zurück.

## Aktuelle Einschränkungen {#current-limitations}

* Mit `MtmDisable` liest und schreibt der Stream direkt über TCP. Ein
  TLS-Upgrade konsumiert die Verbindung. Verschlüsselte Verbindungen erfordern
  einen Laufzeit-Provider für den Handshake und die Record-Operationen.
* Erkennung der Group-Replication-Topologie und Primary/Secondary-Lese-Routing
  sind nicht implementiert.

Siehe auch: [Stdlib → Datenbank](./database.md) für die herstellerübergreifende
Oberfläche und [Stdlib → Datenbank (Postgres)](./database-postgres.md) für die
Schwesterimplementierung.
