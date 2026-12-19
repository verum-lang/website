---
title: core.database — natives SQLite (Codename „loom“)
description: Reimplementierung von SQLite 3.x in reinem Verum — ein 8-schichtiger Speicher-Stack (L0 VFS bis L7 API) mit akteurbasiertem Pager, CBGR-Arena-Seitencache, WAL + Rollback-Journal sowie SMT-verifizierten B-Baum- und WAL-Invarianten.
status: undocumented
locale: "de"
canonicalId: "stdlib/database"
canonicalSha256: "3061fd3d8b56bceb"
slug: "/de/docs/stdlib/database"
---

# `core.database` — natives SQLite („loom“) {#core-database-native-sqlite-loom}

`core.database.sqlite.native` — Codename **loom** — ist eine Reimplementierung
von SQLite 3.x in reinem Verum. Sie enthält keinerlei C-Code; jede Schicht vom
virtuellen Dateisystem bis zum VDBE-Interpreter ist in Verum geschrieben und
nutzt zur Orchestrierung den Arena-Allokator, die asynchrone Laufzeitumgebung
sowie den Supervisor-Baum der Standardbibliothek.

loom existiert, weil die C-Implementierung von SQLite von einer POSIX-nahen
Einprozess-Welt ausgeht — die Einbettung in die Verum-Laufzeitumgebung bietet
uns folgende Vorteile:

- **Strukturierte Nebenläufigkeit.** Der Pager ist ein Akteur, der vom
  Supervisor-Baum der Standardbibliothek überwacht wird; Checkpointer-,
  WAL-Writer- und Cursor-Tasks laufen unter demselben Lebenszyklus-Mechanismus
  wie jedes andere Verum-Subsystem.
- **Arena-gestützter Seitencache.** Seiten liegen in einer CBGR-Arena
  (Capability-basierte Generationenreferenzen) mit Generationen-Epochen-Tags,
  sodass ein verirrter Cursor nach einem Pager-Neustart sicher fehlschlägt,
  anstatt veraltete Bytes zurückzugeben.
- **Maschinengeprüfte Invarianten.** B-Baum-Balancierung, WAL-Header-Prüfsummen
  und Seiten-Slot-Konsistenz tragen `@verify`-Verträge, die die SMT-Schicht zur
  Build-Zeit entlädt.
- **Testbarkeit.** Ein `MockVfs` mit Fehlerinjektion sitzt auf demselben
  `VfsProtocol` wie das produktive `PosixVfs`, sodass deterministisches
  Simulationstesten (DST) gegen echtes SQLite ein erstklassiger Testmodus ist.

## Architektur {#architecture}

Die Codebasis ist von oben nach unten in acht Schichten (L0 — VFS bis L7 —
öffentliche API) gegliedert, mit einer einzigen Regel: Jede Schicht hängt nur
von den darunterliegenden Schichten ab. Der vertiefende Leitfaden unter
[`Loom — SQLite-Engine im Detail`](./database-sqlite-architecture) behandelt die
Schichten einzeln; das folgende Diagramm zeigt die Gesamtübersicht.

```mermaid
flowchart TD
    L7[L7 API: Database, PreparedStatement, DbError]
    L6[L6 Session: Connection, SchemaCache, TxMode]
    L5[L5 SQL: Lexer, Parser, Resolver, Planner, Codegen]
    L4[L4 VDBE: Register-SSA-Bytecode-VM, 89 Opcodes]
    L3[L3 B-Baum: Cursor, Seitenlayout, Balancierung]
    L2[L2 Record: Varint, Typ-Affinität, Sortierfolge]
    L1[L1 Pager: Akteur, Seitencache, WAL + Rollback-Journal]
    L0[L0 VFS: VfsProtocol, MemDbVfs, PosixVfs, MockVfs]
    L7 --> L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

Orthogonale Achsen:

| Achse | Zuständigkeit |
|-------|---------------|
| **S** — Supervision | Supervisor-Baum über Pager + Checkpointer; Fehlerpropagierung über `core.runtime.supervisor` |
| **O** — Observability | `core.tracing`-Spans um jede Schicht; `core.metrics`-Zähler / Histogramme |
| **V** — Verifikation | `@verify`-Verfeinerungen + SMT-entladene B-Baum- / WAL-Invarianten |
| **T** — Testen | DST, Fuzzing (`vcs/fuzz/sqlite/`), Differenzialtests gegen C-SQLite |

## Wiederverwendung der Standardbibliothek {#stdlib-reuse}

loom ist ausdrücklich *kein* abgeschottetes Silo. Es nutzt:

| Standardbibliotheks-Primitiv | Einsatzort |
|------------------------------|------------|
| `core.encoding.varint` | SQLite-Varint-Kodierung (Record-Header, Rowids) |
| `core.collections.{btree, map}` | Geordnete In-Memory-Maps (temporäre Tabellen, Sorter) |
| `core.collections.list`, `core.collections.map` | Besessene Seitenpuffer und Seitennummern-Lookup im Pager-Cache |
| `core.async.{nursery, channel}` | Mailbox des Pager-Akteurs + Checkpointer-Worker |
| `core.runtime.supervisor` | Überwachung von Pager + Checkpointer |
| `core.tracing`, `core.metrics` | Observability |
| `core.sys.locking`, `core.sys.durability` | Plattform-E/A, POSIX-Sperren, `fsync` / `fdatasync` |

## Datenbank öffnen {#opening-a-database}

`Database.from_connection(connection)` übernimmt den Besitz einer offenen
`SqliteNativeConnection` und bewahrt dabei deren Zugriffsmodus sowie jede
aktive Transaktion.

```verum
mount core.database.sqlite.native.l7_api.{Database, DbError,
    open_memory_db, open_readwrite};
mount core.database.sqlite.native.l6_session.{ConnectionMode};

fn example() -> Result<(), SqliteApiDbError> {
    // Drei Capability-Stufen — schreibgeschützt / Lesen-Schreiben / Admin (DDL).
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

### Capability-Stufen {#capability-levels}

| Modus | Darf SELECT | Darf INSERT / UPDATE / DELETE | Darf CREATE / DROP / ALTER |
|-------|-------------|-------------------------------|----------------------------|
| `ConnectionMode.CmRead` | ✓ | — | — |
| `ConnectionMode.CmWrite` | ✓ | ✓ | — |
| `ConnectionMode.CmAdmin` | ✓ | ✓ | ✓ |

Der Versuch einer Operation oberhalb der eigenen Capability schlägt sofort mit
`DbError.DbReadonly` oder `DbError.DbAuthDenied` fehl — noch *bevor* die
Anweisung die VDBE erreicht, sodass keine Teilwirkung entstehen kann.

## L7 — öffentliche API {#l7-public-api}

```verum
public type Database is { conn: Connection };

implement Database {
    public fn prepare(&self, sql: &Text) -> Result<PreparedStatement, SqliteApiDbError>;
    public fn execute(&mut self, sql: &Text) -> Result<(), SqliteApiDbError>;
    public fn query_first_row(&mut self, sql: &Text) -> Result<List<Register>, SqliteApiDbError>;
    public fn query_all(&mut self, sql: &Text) -> Result<List<List<Register>>, SqliteApiDbError>;

    // Affines Transaktions-Handle — siehe Abschnitt Transaction unten.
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

    public fn close(self);                                        // affiner Verbrauch
}
```

### Affine `Transaction` {#affine-transaction}

`Transaction` ist als `affine` deklariert: Sie erlaubt **höchstens eine
verbrauchende Verwendung**. Die Deklaration erfordert keinen Verbrauch vor dem
Verlassen des Gültigkeitsbereichs. `linear` oder `@must_consume` drückt die
stärkere lokale Verbrauchspflicht aus; diese Transaktions-Handles haben keine
davon. Siehe [Linearität](/de/docs/language/linearity).

Aufrufer müssen eine manuell eröffnete Transaktion explizit mit `commit_tx`
oder `rollback_tx` abschließen und den zurückgegebenen Fehler behandeln. Dies
ist eine Anforderung an die API-Nutzung, keine aus `affine` abgeleitete
Garantie. Ein vorzeitiger Rücksprung, ein Panic oder ein Abbruch kann den
abschließenden Aufruf umgehen. Automatisches Rollback und Ressourcenbereinigung
auf diesen Pfaden sind nicht für beide Ausführungs-Backends nachgewiesen. Der
Verbrauch eines Tokens beweist ebenfalls nicht, dass die Datenbankoperation
erfolgreich war: Ein abschließender Aufruf kann nach der Besitzübernahme einen
Fehler zurückgeben.

```verum
public type affine Transaction is {
    started_at_depth: Int,    // tx-Tiefen-Snapshot zur Plausibilitätsprüfung
    kind: TxKind,             // Deferred / Immediate / Exclusive
};

public type TxKind is TkDeferred | TkImmediate | TkExclusive;
```

Tiefenverteidigung (Defence-in-depth): `commit_tx` prüft die tx-Tiefe der
Verbindung (gesteuert durch jedes serverseitige `ReadyForQuery`-Äquivalent)
und verweigert die Ausführung, falls ein Savepoint offen geblieben ist —
statt den Transaktionszustand zu beschädigen, wird `DbMisuse(...)` ausgegeben.

### Bereichsgebundene Transaktionen (Scoped Transactions) {#scoped-transactions}

`Database.with_transaction(work)` übernimmt den Besitz einer offenen Verbindung
und gibt sie zusammen mit dem Ergebnis zurück. Es startet eine verzögerte
(`Deferred`) Transaktion. `with_transaction_immediate(work)` startet eine
sofortige (`Immediate`) Transaktion. Ist bereits eine Transaktion offen, erhält
der Aufrufer dieselbe Verbindung und einen `DbMisuse`-Fehler zurück. Die zuvor
offene Transaktion bleibt aktiv.

Implementieren Sie `SqliteTransactionWork`, deklarieren Sie das zugehörige
`Output` und implementieren Sie `run(self, session: SqliteTransactionSession) -> Result<Self.Output, SqliteApiDbError>`. Das Ergebnis kann besessene Daten oder eine vom Aufrufer bereitgestellte Referenz enthalten, die die Transaktion überdauert.

Während `run` führt `session.execute(&sql)` SQL auf der ursprünglichen
Verbindung aus. `session.query_all(&sql)` liest besessene Zeilen und
`session.inspect(observer)` leiht die Datenbank an einen synchronen Beobachter
aus, der `Result<(), SqliteApiDbError>` zurückgibt. Die umschließende Operation
besitzt die Transaktionssteuerung. Das Absetzen von `BEGIN`, `COMMIT`,
`ROLLBACK`, `SAVEPOINT` oder `RELEASE` über `session.execute` gibt `DbMisuse`
zurück.

Eine Transaktionssitzung wird geschlossen, bevor die Verbindung zurückgegeben
wird. Eine zurückbehaltene Sitzung gibt bei späterer Verwendung `DbMisuse`
zurück. Ein `Ok`-Ergebnis committet geänderte Zeilen. Ein Commit-Fehler wird an
den Aufrufer zurückgegeben. Ein `Err`-Ergebnis macht Zeilenänderungen rückgängig
und bewahrt den Fehler der Operation. Schemaänderungen wie `CREATE TABLE`
überdauern ein Rollback im In-Memory-Katalog der nativen Verbindung.

Dieser Callback legt eine Tabelle an und schreibt eine Zahlung. Der Aufrufer
verwendet die zurückgegebene Verbindung, um den committeten Betrag `41` zu
lesen.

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

### Online-Backup {#online-backup}

`backup_to_path_in_one_go` kopiert die committeten SQLite-Seiten, schließt
das Ziel und öffnet die fertige Datei erneut. Es gibt eine geöffnete `Database`
oder einen Fehler aus dem Kopier-, Finalisierungs-, Schließ- oder
Wiederöffnungsvorgang zurück.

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

Für ein begrenztes Kopieren öffnet `backup_init_to_path(&source, path)` das Ziel.
`backup_init_into(&source, destination)` akzeptiert eine bestehende beschreibbare
Datenbank. Die zurückgegebene affine `BackupSession` besitzt dieses Ziel.
Übergeben Sie bei jedem `backup_step` dieselbe Quellverbindung. Verwenden Sie
`from_n_pages(n)`, um einen Stapel (Batch) anzufordern. Null fordert keine
Arbeit an und ein negativer Wert fordert alle verbleibenden Seiten an.
`session.page_count()` und `session.remaining()` melden den Fortschritt in Seiten.

Ein erfolgreicher letzter Schritt schreibt die bereitgestellten Seiten, passt
die Größe des Ziels an den Umfang der Quelle an, prüft dessen physische Größe
und wendet die konfigurierte Synchronisationsrichtlinie des Ziels an. Danach
gibt er `BoDone` zurück. Ein E/A-Fehler gibt `BoFailed` zurück. Sowohl
`backup_finish` als auch `backup_abandon` übertragen das besessene Ziel an den
Aufrufer. Eine unterbrochene Sitzung kann unvollständige Seiten enthalten. Ihre
Datei bleibt exklusiv gesperrt, bis das zurückgegebene Ziel geschlossen wird.
`Database.close()` schreibt ausstehende Seiten heraus und gibt das
zugrundeliegende Handle frei. Es gibt Unit zurück. Ein E/A-Fehler während der
Finalisierung kann das Ziel teilweise beschrieben zurücklassen.

Die Dateiöffnungs-Hilfsfunktionen verwenden 4096-Byte-Seiten. Die Quelle muss
Rollback-Journaling verwenden und die Seitengröße in ihrem Header muss mit dem
Pager übereinstimmen. Verwenden Sie für jede Datenbank und ihre Journale
denselben Pfadnamen, den SQLite verwendet. Ein Batch hält eine gemeinsame
SQLite-Sperre (Shared Lock) auf der Quelle. Zwischen Batches startet eine
geänderte Seitenanzahl oder ein geänderter SQLite-Header-Änderungszähler den
Kopiervorgang neu, einschließlich eines Commits, bei dem die Dateigröße gleich
bleibt. Das Ziel hält von der Initialisierung bis zur abschließenden
Synchronisation eine exklusive SQLite-Sperre. Eine widersprechende Sperre, eine
aktive Quelltransaktion oder ein schmutziger (dirty) Pager gibt bei der
Initialisierung `DbBusy` zurück.

Die Operation weist eine Quelle oder ein Ziel mit einem benachbarten
`-journal` oder `-wal` zurück, einschließlich Journalen, die nach einem Absturz
zurückgeblieben sind. Führen Sie vor dem Kopieren die Wiederherstellung mit
SQLite vollständig durch. Eine WAL-Quelle sowie SQL-Änderungen, die im
In-Memory-Katalog oder Zeilenspeicher der Verbindung gehalten werden, geben
ebenfalls `DbUnsupported` zurück. Ein Kopiervorgang, bei dem Quelle und Ziel
dieselbe Datei sind, gibt `DbMisuse` zurück.

### Hooks auf Verbindungsebene {#connection-level-hooks}

Acht Beobachtungsschnittstellen (`commit` / `rollback` / `update` /
`pre_update` / `authorizer` / `busy` / `progress` / `trace`) lassen sich über
`Database.set_*_hook` einhängen. Der zuletzt registrierte Abonnent gewinnt.

```verum
mount core.database.sqlite.native.ext.hooks.{CommitHook, CommitDecision, CdAllow};
mount core.database.sqlite.native.l7_api.set_commit_hook;

implement CommitHook for MyAuditLog {
    fn on_commit(&mut self) -> CommitDecision { /* ... */ CdAllow }
}

set_commit_hook(&mut db, Heap.new(MyAuditLog.default()));
```

`commit_hook` wird ausgelöst, *bevor* die Verbindung das COMMIT abschließt;
`CdAbort(msg)` wandelt es in ein erzwungenes ROLLBACK um. Der Update-Hook wird
von den L4-VDBE-Opcodes Insert / Update / Delete ausgelöst — das
Mutationsprotokoll wird pro Programmlauf erfasst und von der
L6-Writeback-Brücke wiedergegeben, sodass Abonnenten für jede committete
Zeilenmutation Tupel der Form `(op, schema, table, rowid)` sehen.

### Typisierte PRAGMA-Oberfläche {#typed-pragma-surface}

Rohes `db.execute("PRAGMA cache_size = 1000")` funktioniert, verliert aber die
Typsicherheit — falsch geschriebene Namen (`cach_size`) führen in C-SQLite
stillschweigend zu einem No-Op. Die typisierte Oberfläche verwendet den
`PragmaKind`-Summentyp, sodass Tippfehler zu *Kompilierfehlern* werden:

```verum
mount core.database.sqlite.native.l7_api.{pragma_get_int, pragma_set_int};
mount core.database.sqlite.native.pragmas.registry.{PCacheSize, PJournalMode};

let n = pragma_get_int(&mut db, PCacheSize)?;        // -> Int64
pragma_set_int(&mut db, PCacheSize, 4000)?;
```

Die generische Oberfläche (`pragma_get` / `pragma_set`) liefert bzw. akzeptiert
`PragmaValue { PvNull | PvInt(Int64) | PvText(Text) | PvBool(Bool) }` für
Aufrufer, die den Wert abstrakt halten müssen (CLI-Treiber, REPL,
Audit-Log-Replay).

`pragmas.dispatch.execute` akzeptiert außerdem eine In-Memory-`PragmaConfig`.
Es löst Namen unabhängig von Groß- und Kleinschreibung auf und akzeptiert
entweder ein zugewiesenes Register oder ein geklammertes Argument. Das Lesen
von `pragma_list` gibt die Namen in demselben Katalog zurück, der für das Lookup
verwendet wird. Ungültige Werte geben `PrError` zurück und bewahren die
vorherige Einstellung. Beispielsweise akzeptiert `page_size` Zweierpotenzen von
512 bis 65536. Operationen, die Seiten- oder Schemadaten benötigen,
einschließlich `integrity_check`, geben an diesem Einstiegspunkt `PrError`
zurück.

### Inkrementelle BLOB-E/A {#incremental-blob-i-o}

Öffnen Sie ein Handle auf einer BLOB- oder TEXT-Zelle in einer Rowid-Tabelle.
Lesevorgänge kopieren den angeforderten Bytebereich. Schreibvorgänge bewahren
den Speichertyp und die ursprüngliche Bytelänge. Ein TEXT-Schreibvorgang, der
ungültiges UTF-8 erzeugen würde, gibt `DbDataTypeMismatch` zurück und lässt die
Zelle unverändert.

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

`blob_bytes` gibt die beim Öffnen erfasste Größe zurück. Auch eine leere
Operation prüft das Handle, den Offset und die Schreibberechtigung. Ein
fehlgeschlagenes `blob_reopen` macht das Handle ungültig. Der native
Zeilenspeicher identifiziert Zeilen derzeit anhand ihrer Position; schließen Sie
Handles daher, bevor Sie Zeilen in der Tabelle löschen oder neu anordnen.

### Caching kompilierter Statement-IDs {#caching-compiled-statement-ids}

Das Modul `core.database.sqlite.native.stmt_cache.cache` stellt
`StatementCache<P>` für Aufrufer bereit, die kompilierten Statements ganzzahlige
IDs zuweisen. Erstellen Sie einen Cache mit `cache_new(capacity, lru())`,
`lfu()` oder `fifo()` aus dem Geschwistermodul `policy`. Der Cache besitzt die
übergebene Richtlinie. Um eine Richtlinie zur Laufzeit zu wählen, übergeben Sie
`borrow_policy(policy)` mit einer aktiven `&dyn EvictionPolicy`.

`insert` und `lookup` nehmen SQL-Text und einen monotonen Zeitstempel in
Nanosekunden entgegen. Ein Treffer aktualisiert den Zeitstempel und den
Wiederverwendungszähler des Eintrags. Das Einfügen eines äquivalenten
Schlüssels ersetzt dessen Programm-ID und verzeichnet eine Wiederverwendung. LRU
verdrängt den ältesten Zeitstempel. LFU verdrängt den am wenigsten genutzten
Eintrag und entscheidet Gleichstände anhand des Zeitstempels. FIFO wählt nach
Einfügereihenfolge aus. Eine benutzerdefinierte Richtlinie kann auf jedem
Kandidaten `evictable()`, `use_count()` und `last_used_ns()` prüfen. Ein voller
Cache gibt `CeNoSpace` zurück, wenn die Richtlinie eine Verdrängung ablehnt
oder einen angepinnten bzw. außerhalb des Bereichs liegenden Eintrag auswählt.

`pin` schützt einen Eintrag vor Verdrängungen und `clear_unpinned()`.
`stats_snapshot()` meldet Treffer, Fehlversuche, Verdrängungen, die Anzahl
angepinnter Einträge und die Kapazität. `CacheKey.positional_parameter_count()`
und `named_parameter_count()` melden Vorkommen anonymer Platzhalter sowie
verschiedene benannte Parameter.

### Lesen von FTS5-Postings {#reading-fts5-postings}

Das Modul `core.database.sqlite.native.fts5.index` nimmt Vorkommen über
`InvertedIndex.add_posting(term, posting(rowid, column, position))` entgegen.
`flush()` verschiebt das aktuelle Term-Wörterbuch in ein L0-Segment. Ein
nachfolgendes `lookup(&term)` führt passende Vorkommen aus jedem Segment und
dem Live-Puffer in aufsteigender Reihenfolge von Zeilen-ID, Spalte und
Token-Position zusammen. `PostingList.get(index)` gibt ein optionales Vorkommen
mit diesen drei Koordinaten zurück. `term_frequency()` zählt Vorkommen und
`unique_rowids()` zählt verschiedene vorzeichenbehaftete Zeilen-IDs.

### Spindle-Adapter-Fassade {#spindle-adapter-façade}

`core.database.sqlite.SqliteConnection` passt explizite Transaktions-Handles,
Backup, Hooks, PRAGMAs und BLOB-Operationen an `core.database.common.error.DbError`
an. Verwenden Sie `begin_tx`, `commit_tx` und `rollback_tx` auf dem Adapter.
Verwenden Sie `core.database.sqlite.native.l7_api.Database` für bereichsgebundene
Transaktionsarbeit.

### Verbindungspools und Freigabe {#connection-pools-and-release}

`SqlitePool`, `PgPool` und `MysqlPool` besitzen ihre Adapter-Konfigurationen.
`launch` validiert die Grenzwerte und öffnet die konfigurierte Mindestanzahl an
Verbindungen. Ein Minimum von null verschiebt den ersten Verbindungsversuch bis
`acquire`. Wenn ein Adapter einen Öffnungsfehler zurückgibt, leitet der Pool ihn
an den Aufrufer weiter. Ein benutzerdefinierter `ConnectionPool<C>` nimmt eine
synchrone Factory entgegen.

Ein erfolgreiches `acquire` gibt ein affines `PooledConnection<C>` mit einer
frischen Checkout-ID zurück. Seine Verbindung und Arena reisen gemeinsam. Die
Rückgabe eines gesunden Checkouts macht dieselbe Verbindung zur Wiederverwendung
verfügbar, einschließlich Änderungen, die über `conn_mut()` vorgenommen wurden.

Beide Freigabemethoden verbrauchen den Checkout. Wählen Sie dessen Disposition
auf jedem Rückkehrpfad, einschließlich Fehlern.

| Aufruf | Verhalten nach Erwerb der Pool-Sperre | Grenzen |
|---|---|---|
| `release_healthy()` | Setzt die Verbindungs-Arena zurück, reiht Verbindung und Arena wieder ein, verringert den Checkout-Zähler und benachrichtigt dann einen Wartenden. | Der Aufrufer liefert die Einschätzung „gesund“; dieser Aufruf führt keine Gesundheitsprüfung durch. |
| `release_discard(reason)` | Zerstört die Arena, gibt den Verbindungswert auf, verringert den Checkout-Zähler und benachrichtigt dann einen Wartenden. | Es gibt keinen expliziten Vendor-Close-Aufruf; das Verwerfen des Werts beweist nicht, dass die zugrundeliegenden Ressourcen geschlossen wurden. |

Beide Methoden geben `()` zurück. Eine vergiftete (poisoned) Sperre verhindert,
dass Warteschlange und Zähler aktualisiert werden. Verlassen des
Gültigkeitsbereichs, Panic und Abbruch können einen Checkout offen
zurücklassen. Stoppen Sie neue Erwerbsversuche, bevor Sie `drain` aufrufen. Es
wartet bis zur Frist auf offene Checkouts und zerstört die Arenen inaktiver
Verbindungen. Die Bereinigung von Vendor-Verbindungen hängt vom Verbindungstyp
ab.

`pool.stats()` gibt einen `PoolStatsSnapshot` zurück. Sein Feld `idle` zählt
geparkte Verbindungen. `in_use` zählt ausgecheckte Verbindungen sowie
Reservierungen, deren Factory noch eine Verbindung öffnet. `total` ist deren
Summe. `total_acquired` zählt erfolgreiche Checkouts, `total_timeouts` zählt
Zeitüberschreitungen beim Erwerb und `total_errors` zählt fehlgeschlagene
Factory-Aufrufe. Jede gesunde Freigabe erhöht `total_arena_resets`. Eine
vergiftete Pool-Sperre erzeugt einen Snapshot, bei dem alle sieben Felder auf
null gesetzt sind. [Verbindungspool](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_impl.vr)

`core.database.common.pool.PoolHandle<C>` ist eine separate, affine
Protokoll-Repräsentation. Sie stellt einen Konstruktor und Zugriffsmethoden
bereit, jedoch keine `release`-, `with_connection`- oder `Drop`-Implementierung.
Sie ist nicht das konkrete Handle, das von diesen synchronen Pools
zurückgegeben wird.

Die asynchronen PostgreSQL- und MySQL-Pools verwenden andere affine Guards:
`AsyncPgPoolGuard` und `AsyncMysqlPoolGuard`. Ihr explizites `release().await`
versucht einen Channel-Send; ihre deklarierten `Drop`-Bodies versuchen ein
nicht-blockierendes `try_send`. Beide verwerfen das Sendeergebnis, und keiner
akzeptiert ein Gesundheits- oder Verwerfungsurteil. Diese Implementierungen
belegen weder eine erfolgreiche Rückgabe noch ein korrektes Destruktor-Timing
über Interpreter- und native Ausführung hinweg, insbesondere bei Panic oder
Abbruch. Siehe die Freigabepfade in `core/database/common/pool_impl.vr`,
`core/database/postgres/async_pool.vr` und `core/database/mysql/async_pool.vr`
für das Verhalten auf Quellcode-Ebene.

### Beobachten von COPY-Übertragungen {#observing-copy-transfers}

PostgreSQL-COPY- und MySQL-Bulk-Transfer-Writer stellen einen
`CopyMetricsSnapshot` bereit. Seine Methoden `chunks_sent()` und `bytes_sent()`
zählen erfolgreiche Schreibvorgänge. `cancellations()` meldet Abbruchereignisse.
`last_write_us()` gibt die letzte Schreibzeit in Mikrosekunden seit der
Unix-Epoche zurück, mit null bei der Initialisierung.

`CopyMetrics.clone()` teilt die Live-Zähler. Ein Snapshot hält kopierte Zahlen
und behält seine Werte, während die Übertragung fortgesetzt wird. Jeder Zähler
wird bei nebenläufigen Schreibvorgängen unabhängig abgetastet.
`microseconds_since_last_write()` gibt vor dem ersten Schreibvorgang `-1` zurück
und begrenzt die verstrichene Zeit auf null, falls die Systemuhr rückwärts
gelaufen ist.

### Wiederholungsversuche für Datenbankoperationen {#retrying-a-database-operation}

Verwenden Sie `run_with_retry_sync(policy, body)` für eine Operation, die
sicher erneut ausgeführt werden kann. Der Rumpf gibt `Result<R, DbError>` zurück.
Der Runner gibt den ersten Erfolg zurück oder den ursprünglichen Fehler, wenn
`DbError.is_retryable()` falsch ist oder das Versuchsbudget erschöpft wurde.
`RetryPolicy.default()` erlaubt fünf Versuche einschließlich des ersten,
`aggressive()` erlaubt zehn und `disabled()` führt den Rumpf einmal aus. [Wiederholungsrichtlinie](https://github.com/verum-lang/verum/blob/main/core/database/common/retry.vr)

Jeder Wiederholungsversuch zieht eine Verzögerung zwischen null und der
aktuellen exponentiellen Obergrenze. `policy.with_seed(seed)` reproduziert bei
jedem Lauf dieselben Verzögerungen. Ein Seed von null wählt die Standardsequenz.
Der synchrone Runner wartet vor dem nächsten Versuch. Das asynchrone
`run_with_retry` akzeptiert denselben Rumpf und erwartet den Timer. Die
Varianten `run_with_retry_inspect_sync` und `run_with_retry_inspect` rufen vor
jedem Wiederholungsversuch einen Beobachter mit der Nummer des fehlgeschlagenen
Versuchs (beginnend bei eins), der Fehlermeldung und der gewählten Verzögerung
in Millisekunden auf. [Wiederholungs-Runner](https://github.com/verum-lang/verum/blob/main/core/database/common/retry_run.vr)

### Adaptive Pool-Dimensionierung {#adaptive-pool-sizing}

`VegasSizerState.new(AdaptiveSizerConfig.default(cpu_count))` startet bei einer
Verbindung pro CPU, mindestens jedoch einer. Die Standardobergrenze beträgt das
Doppelte der Anfangsgröße, gedeckelt bei `Int.MAX`. Übergeben Sie
Erwerbslatenzen in Millisekunden an `record_acquire_latency`. Nach Beobachtung
einer positiven Latenz vergleicht `tick()` die geglättete Latenz mit der minimal
aufgezeichneten Latenz. Eine Differenz unter 3 ms erhöht die Empfehlung um eins
und eine Differenz über 6 ms verringert sie um eins. Werte von 3 bis
einschließlich 6 ms halten die aktuelle Größe. `resize_count()` zählt
Änderungen an der empfohlenen Größe. [Dimensionierungskonfiguration](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr) · [Pool-Supervisor](https://github.com/verum-lang/verum/blob/main/core/database/common/pool_supervisor.vr)

### Capability-typisierte Pool-Handles {#capability-typed-pool-handles}

`Database<P, C>` hält einen gemeinsamen Pool vom Typ `P`. Sein Marker `C` wählt
die Adapter-Methoden aus, die ein Handler aufrufen kann. Der Adapter leiht den
zugrundeliegenden Pool für den Checkout aus. Anwendungen können den Marker über
`capability_name()` und die Laufzeit-Flags über `capabilities().has(flag)`
inspizieren.

Verwenden Sie `SqliteConnection.query_all(&sql)`, um jede Zeile in
Ergebnisreihenfolge zu lesen. `query_first(&sql)` stoppt nach der ersten Zeile
und gibt eine leere Liste zurück, wenn die Abfrage keine liefert. Beide Methoden
akzeptieren eine gemeinsame Verbindungsreferenz. Sie lesen SELECT-Ergebnisse und
Katalog-PRAGMAs. Ein Schreibvorgang, der über eine der beiden Abfragemethoden
eingereicht wird, gibt SQLSTATE `25006` zurück. Verwenden Sie
`SqliteConnection.execute` für Änderungen.

Mounten Sie die Operationsprotokolle aus `core.database.sqlite`, wenn Sie ein
`Database<SqlitePool, C>` verwenden. Der Marker `C` bestimmt, welche
Operationen das Handle aufrufen darf.

| Protokoll | Erforderliche Capability | Operationen |
| --- | --- | --- |
| `SqliteReadDatabase` | `CanRead` | `query_rows`, `query_first` |
| `SqliteWriteDatabase` | `CanWrite` | `execute_simple` |
| `SqliteSchemaDatabase` | `CanDdl` | `execute_ddl` |
| `SqliteTransactions` | `CanTx` | `begin`, `begin_immediate`, `begin_exclusive` |
| `SqliteRawDatabase` | `CanUnsafe` | `execute_raw_unsafe` |
| `SqlitePoolMetrics` | `Capability` | `pool_stats` |

Eine erfolgreiche Abfrage mit null Zeilen gibt eine leere Liste von `query_rows`
und `Maybe.None` von `query_first` zurück. Jede Transaktion hält einen
Pool-Checkout, bis `commit()` oder `rollback()` seinen `SqliteTxScope<SqlitePool>`
verbraucht. Eine anonyme In-Memory-SQLite-Datenbank gehört zu einer Verbindung.
Ein Pool mit einem Maximum von eins bewahrt deren Tabellen über gesunde
Freigaben hinweg. Das Verwerfen dieser Verbindung bewirkt, dass der nächste
Checkout eine frische Datenbank öffnet.
[SQLite-Verbindung](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/connection.vr) · [Gepoolte SQLite-Operationen](https://github.com/verum-lang/verum/blob/main/core/database/sqlite/typed_database.vr)

Ein Admin-Handle kann auf Lese-/Schreib-/Transaktionszugriff oder reinen
Lesezugriff eingeschränkt werden. Es kann außerdem explizit COPY delegieren.
Das resultierende Handle `DbCopy` trägt READ, WRITE und COPY. Es kann auf
`DbRead` eingeschränkt werden. Ein PostgreSQL-Benachrichtigungs-Handle trägt
READ und NOTIFY. Erstellen Sie eines aus einem Pool mit
`notify_database_from_pool`. Der Datenbankserver erzwingt die Berechtigungen der
authentifizierten Rolle für den von einer Methode gesendeten SQL-Text. [Datenbank-Handle](https://github.com/verum-lang/verum/blob/main/core/database/common/db_handle.vr) · [Capability-Marker](https://github.com/verum-lang/verum/blob/main/core/database/common/capability.vr)

### Katalog-Snapshots {#catalog-snapshots}

PostgreSQL und MySQL stellen `introspect_schema(conn, schema)` im jeweiligen
`introspect`-Modul des Adapters bereit. Das Ergebnis ist ein
`core.database.common.schema.SchemaSnapshot`. Verwenden Sie
`snapshot.table("", name)`, um eine Tabelle im erfassten Standardschema
nachzuschlagen, oder übergeben Sie explizit einen Schemanamen.
`schema_diff.diff(before, after)` gibt eine geordnete Liste von Änderungen
zurück und belässt beide Eingabe-Snapshots beim Aufrufer.

Zusammengesetzte Fremdschlüssel behalten jede lokale Spalte mit ihrer
entsprechenden referenzierten Spalte gepaart. Der PostgreSQL-Adapter liest diese
Paare in Constraint-Reihenfolge, auch wenn der Fremdschlüssel die
referenzierten Spalten in einer anderen Reihenfolge als der eindeutige Index
nennt.

SQLite stellt `introspect(&mut conn)` in `core.database.sqlite.introspect`
bereit. Es liest die Engine-Version aus `sqlite_version()` und prüft die
Speicherklasse sowie die Position der Katalogfelder. Eine fehlende Version, eine
fehlerhafte Zeile oder eine bekannte Tabelle ohne Spaltenmetadaten gibt einen
Datenbankfehler zurück. Der nativen SQL-Engine fehlt weiterhin die
Zeilengenerierung für Katalog-PRAGMAs, sodass ein vollständiger
Live-SQLite-Schema-Snapshot derzeit nicht verfügbar ist.

### Migrationsjournal-Einträge {#migration-journal-entries}

Das herstellerneutrale Protokoll `MigrationStore` in
`core.database.common.migrations.store` übernimmt den Besitz des an
`upsert_entry(entry)` und `execute_step(sql, entry)` übergebenen `JournalEntry`.
Ein Adapter kann die Zeile nach Abschluss des Aufrufs in seinem Journal
behalten. Die an `execute_step` übergebene Anweisung ist ein gemeinsames
`&Text`. Der Runner leiht sie sowohl für Vorwärts- als auch für Rollback-Schritte
aus dem Migrationsplan aus.

Der native SQLite-Adapter meldet `migration_atomicity_unavailable` vor der
Ausführung eines transaktionalen Schritts, da Schemaänderungen ein Rollback
überdauern. Ist `transactional` auf `false` gesetzt, führt er das SQL aus und
schreibt anschließend den Journaleintrag. Ein SQL-Fehler trägt den Code
`migration_sql` sowie die zugrundeliegende SQLite-Diagnose.

### Paritätsoberfläche für Postgres + MySQL {#postgres-mysql-parity-surface}

Dieselben Architekturmuster erstrecken sich auf die anderen Backends:

| Capability | SQLite | Postgres | MySQL |
|---|---|---|---|
| Affine Transaktion | ✓ `Transaction` | ✓ `PgTransaction` | ✓ `MysqlTransaction` |
| Abfrageabbruch | (sqlite3_interrupt) | ✓ `cancel_running_query` | (KILL — ausstehend) |
| LISTEN/NOTIFY Pub/Sub | (keine Entsprechung) | ✓ `listen` / `notify` / `take_notifications` | (binlog — ausstehend) |
| COPY-Masseneinfügung | (Transaktions-Batch) | ✓ `copy_in_text_lines` / `copy_out_bytes` | (LOAD DATA — ausstehend) |
| Vorbereitete Anweisungen | ✓ `prepare` | ✓ erweitertes Protokoll | ✓ `prepare` / `execute_prepared` |
| Online-Backup | ✓ `backup_*` | (pg_basebackup — serverseitig) | (mysqldump — serverseitig) |
| Hooks | ✓ commit/rollback/update | (logische Replikation — Server) | (binlog — Server) |
| Typisiertes Pragma | ✓ `pragma_*` | (keine Entsprechung) | (keine Entsprechung) |
| BLOB-E/A | ✓ `blob_*` | (Large Objects — ausstehend) | (Server-BLOB) |

### `SqliteApiDbError` — getaggter Summentyp im SQLSTATE-Stil {#sqliteapidberror-sqlstate-style-tagged-sum}

Unter diesem Modul leben zwei verschiedene Fehlertypen, und der Unterschied
ist bei einem `match` entscheidend. Dieser hier stammt von loom, liegt in
`core.database.sqlite.native.l7_api` und heißt **`SqliteApiDbError`**. Der
ADAPTERÜBERGREIFENDE `DbError` (`core/database/common/error.vr`) ist ein völlig
anderer Summentyp — `ConnectionFailed`, `QueryFailed`, `DecodeFailed`,
`EncodeFailed`, `TimedOut`, `Cancelled`, `RefinementViolated`, `PoolFailure`,
`AuthFailed`, `Adapter` — und wird von einem Postgres- oder MySQL-Adapter
ausgelöst.

Adapter können einen `DbError.QueryFailed` mit einem `SqlState` aus
`SqlState.parse` konstruieren, der fünf großgeschriebene ASCII-Buchstaben oder
Ziffern akzeptiert. `state.code()` leiht den validierten Text aus. Für einen
herstellerspezifischen Fehler zeichnet
`AdapterSpecific.new(adapter, code, message, retryable)` den eigenen Code und
die Diagnosemeldung des Adapters auf. Seine Zugriffsmethoden `code()` und
`message()` leihen diese Werte aus. Herstellermeldungen können Serverdetails
enthalten.

Der SQLite-Adapter bewahrt die native Meldung für `IOERR` und `CANTOPEN`. Beide
liefern ein nicht wiederholbares `DbError.Adapter`. Sperrkonflikte (`BUSY` oder
`LOCKED`) erlauben einen Wiederholungsversuch. Eine unterbrochene Anweisung
liefert `DbError.Cancelled`, und eine Constraint-Verletzung trägt SQLSTATE
`23000`.

Dienste können `DbError.is_retryable()` für Wiederholungsentscheidungen und
`as_constraint_violation()` für strukturierte Constraint-Fehler verwenden. Die
zurückgegebene Verletzung stellt `kind()` und `detected_at()` sowie optional
`column()` und `predicate()` bereit. Eine clientseitige Verfeinerung liefert
ihre Spalte und ihr Prädikat. Eine serverseitige Verletzung leitet ihre Art aus
SQLSTATE ab und kann einen in Anführungszeichen gesetzten Constraint-Namen in
`predicate()` liefern.

```verum
public type SqliteApiDbError is
      DbOk
    | DbGeneric(Text)
    | DbBusy                       // Sperrkonflikt; wiederholen
    | DbLocked                     // Sperre von anderer Transaktion gehalten
    | DbOutOfMemory
    | DbReadonly                   // Schreibversuch auf schreibgeschützter Verbindung
    | DbInterrupted                // Benutzerabbruch
    | DbIoError(Text)              // zugrundeliegender VFS-Fehler
    | DbCorrupt(Text)              // Seitenprüfsummen- / Formatverletzung
    | DbFull                       // Datenträger voll
    | DbCannotOpen(Text)
    | DbConstraint(Text)           // PK, UNIQUE, CHECK, FK
    | DbDataTypeMismatch
    | DbMisuse(Text)               // API-Vertragsverletzung (Aufruferfehler)
    | DbAuthDenied
    | DbBindRange(Int)             // Parameterindex außerhalb des Bereichs
    | DbNotADatabase
    | DbCompileError(CompileError) // Parser / Resolver / Planner
    | DbConnectionError(ConnectionError)
    | DbStmtError(StmtError)
    | DbUnsupported(Text);         // SQL-Funktion noch nicht implementiert
```

Die Abbildung von L6-Fehlern auf `SqliteApiDbError` erfolgt in
`db_error_from_conn` — L6-`ConnectionError.NotWritable` wird zu `DbReadonly`,
`NotAdmin` wird zu `DbAuthDenied` und so weiter. Tiefere
VDBE-Ausführungsfehler werden unter `DbStmtError` gekapselt.

## L0 — virtuelles Dateisystem {#l0-virtual-filesystem}

Das Protokoll `VfsProtocol` abstrahiert die Speicherung; Produktiv- und
Testcode sprechen einheitlich mit dieser Schnittstelle.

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

Jeder Anbieter deklariert seinen zugehörigen `File`-Typ. Die gemeinsamen Records
`OpenFlags`, `SyncFlags`, `DeviceFlags`, `Timestamp` und `ShmLockFlags` legen
ihre Felder offen, sodass Anbieter Anfragen lesen und Fähigkeiten melden
können. `VfsError` stellt `kind` und `message` bereit, damit Aufrufer
Speicherfehler behandeln können. `flags_default`, `flags_rwc`, `flags_ro`,
`sync_default`, `sync_full` und `device_flags_default` liefern die jeweiligen
Anfangswerte.

| Backend | Zweck |
|---------|-------|
| `MemDbVfs` | Rein speicherbasiert für `:memory:`-Datenbanken und DST-Läufe |
| `MockVfs` | Fehlerinjektion — `pwrite_returns_short`, `fsync_fails`, geplante Verzögerungen — für Determinismus-Tests |
| `PosixVfs` | Produktives Linux- / macOS-Backend; `open` + `pread` + `pwrite` + `fsync` + POSIX-Advisory-Locking |
| `Win32Vfs` | Ausstehend — Win32-Datei-Handles + `LockFileEx` |

### Fünf-Zustands-Sperrmodell von SQLite {#five-state-sqlite-locking}

Der dateibasierte Sperrzustandsautomat von SQLite ist unter
`core.database.sqlite.native.l0_vfs.locking` modelliert:

```mermaid
stateDiagram-v2
    [*] --> Unlocked
    Unlocked --> Shared: acquire_shared (Lesen)
    Shared --> Reserved: acquire_reserved (Schreibabsicht)
    Reserved --> Pending: acquire_pending (Warten auf Exklusivität)
    Pending --> Exclusive: acquire_exclusive
    Shared --> [*]: release_all
    Reserved --> [*]: release_all
    Pending --> [*]: release_all
    Exclusive --> [*]: release_all
```

`PENDING_BYTE`, `RESERVED_BYTE`, `SHARED_FIRST` und `SHARED_SIZE` entsprechen
den Byte-Offset-Konstanten in der SQLite-Dateiformat-Spezifikation, sodass das
On-Disk-Layout verlustfrei mit C-SQLite zusammenspielt.

## L1 — Pager (Akteur) {#l1-pager-actor}

Der Pager besitzt den Seitencache und das WAL- / Rollback-Journal. Er läuft als
überwachter Akteur — jeder Lese- / Schreib- / `begin_tx`- / `commit`-Vorgang
läuft über eine typisierte Mailbox, was bedeutet:

- Nebenläufige Leser teilen sich über das WAL einen Snapshot ohne zu blockieren.
- Eine fehlerhafte Anfrage bringt den Akteur niemals zum Panic —
  Invariantenprüfungen laufen vor dem Commit der Mutation.
- Checkpointing läuft auf einem eigenen Geschwister-Akteur; Gegendruck
  (Backpressure) wird über die Mailbox-Größe des Akteurs weitergegeben, nicht
  über einen globalen Mutex.

## L2 — Record-Schicht {#l2-record-layer}

Varint-kodierte Records mit den „Type-Affinity“-Koerzionsregeln von SQLite
(`TEXT`, `NUMERIC`, `INTEGER`, `REAL`, `BLOB`). Sortierfolgen (Collation) sind
über das Protokoll `Collation` erweiterbar; `BINARY`, `NOCASE` und `RTRIM`
werden direkt mitgeliefert.

## L4 — VDBE {#l4-vdbe}

Die VDBE ist eine virtuelle Register-SSA-Bytecode-Maschine — dieselbe abstrakte
Maschine, die auch die C-Implementierung von SQLite verwendet. Von L5
kompilierte Programme laufen auf L4 über `PreparedStatement.step()`, das eines
der folgenden Ergebnisse zurückgibt:

```verum
public type StepResult is
    | Done                     // Anweisung abgeschlossen
    | Row(Int, Int)            // Zeilenstart + Spaltenanzahl; column(i) zum Lesen aufrufen
    | Yield                    // Coroutine-Yield (rekursive CTE, Trigger)
    | ExecError(Int, Text);    // erweiterter SQLite-Fehlercode + Meldung
```

Die optionale SSA-Pipeline hebt ein Registerprogramm mit
`lift_vdbe_to_ssa(&program)` an. Sie gibt `Result<SsaProgram, Text>` zurück. Ein
erfolgreiches Programm kann optimiert oder an `lower_ssa_to_vdbe` übergeben
werden. Bei einer Verzweigung oder Schleife verwendet ein Register-Lesevorgang
den Wert aus der Kante, über die der Block tatsächlich betreten wurde. Ein
Register-Lesevorgang vor dem ersten Schreibvorgang verwendet seinen Anfangswert
aus `VdbeState`. Frische Zustände initialisieren Register mit SQL `NULL`, und
`set_reg` kann vor der Ausführung eine explizite Eingabe bereitstellen. Das
Anheben gibt einen Fehler mit der Instruktionsadresse zurück, wenn es auf eine
nicht unterstützte Operation stößt, wie etwa eine positionale Parameterbindung.

## L5 — SQL-Frontend {#l5-sql-frontend}

Klassische Pipeline: Lexer → Parser → AST → Resolver (Namensbindung +
Typ-Affinität) → Planner (Suchraum-Kostenmodell) → Codegen (VDBE-Bytecode).
Derzeit abgedeckt:

| Kategorie | Oberfläche |
|-----------|------------|
| DDL | `CREATE TABLE`, `DROP TABLE`, `CREATE INDEX`, `DROP INDEX` |
| DML | `INSERT`, `UPDATE`, `DELETE`, `SELECT` (Joins, Subqueries, CTE) |
| TX | `BEGIN [DEFERRED \| IMMEDIATE]`, `COMMIT`, `ROLLBACK` |
| Ausdrücke | Arithmetik, Vergleiche, `IS NULL`, `IN (…)`, `CASE … WHEN`, eingebaute Skalarfunktionen |

Der native SQL-Parser akzeptiert `ON CONFLICT … DO NOTHING` und
`ON CONFLICT … DO UPDATE SET …` in einem `INSERT`. Er bewahrt die Reihenfolge
der Konfliktklauseln, ihre `WHERE`-Prädikate sowie Ausdrücke wie
`excluded.name`. Die Ausführung einer der beiden Formen über die native
Datenbank gibt einen Planungsfehler zurück, bevor Zeilen geändert werden.

Erweiterte SQL-Funktionen (rekursive CTE, `WITHIN GROUP`, `OVER (…)`, FTS,
RTree) werden über den `core.database.sqlite.native`-Katalog abgebildet — die
Engine erkennt die Schlüsselwortformen und gibt eine strukturierte Diagnose
*nicht unterstützte Funktion* zurück, damit Aufrufer dies erkennen und auf ein
Fallback ausweichen können, statt mitten in der Abfrage abzustürzen.

## L6 — Sitzung (Session) {#l6-session}

`Connection` hält:

- das offene `SqliteFile` (über L0)
- das Pager-Handle (Akteur-Referenz)
- einen `SchemaCache` — In-Memory-Katalog von Tabellen / Indizes / Triggern,
  aktualisiert durch DDL
- Transaktions-Zustandsautomat (`TxState.Autocommit` / `Deferred` /
  `Immediate` / `Exclusive`)

`PreparedStatement.sql_text()` leiht das ursprüngliche SQL aus dem kompilierten
Programm aus. Es bewahrt Leerzeichen und Kommentare über Statement-Resets
hinweg. SQLite löst beim Vorbereiten einer Anweisung jeden Tabellennamen gegen
den Katalog der Verbindung auf. Lesevorgänge, Einfügungen, Aktualisierungen und
Löschungen adressieren die Zeilen dieser Tabelle. Eine zusammengesetzte Abfrage
kann mehrere Tabellen auf derselben Verbindung lesen. Jede vorbereitete
Anweisung liest einen Snapshot der In-Memory-Zeilen für ihre Tabellenwurzeln.
Das Schließen oder erneute Öffnen eines Cursors bewahrt die Änderungen der
Anweisung. Nachdem ein manueller Writer `StepResult.Done` erreicht hat,
übergeben Sie die Anweisung an `Database.flush_statement`. Es gibt die
Anweisung bei Erfolg zurück. Eine fehlgeschlagene Anweisung lässt die Zeilen
der Verbindung unverändert. Falls eine andere Anweisung dieselbe Wurzel
geändert hat, bereiten Sie den Writer erneut aus den neuesten Zeilen vor.

Die Transaktions-API der Verbindung stellt ihre In-Memory-Zeilen beim Rollback
wieder her und behält sie beim Commit bei. Der In-Memory-Cursor identifiziert
eine Tabellenzeile anhand ihrer Position. Das Löschen einer vorangehenden
Zeile kann die gemeldete ROWID der Zeile verändern.

### Anbieter virtueller Tabellen {#virtual-table-providers}

Ein Anbieter implementiert `VirtualTable` aus
`core.database.sqlite.native.vtabs.protocol`. Seine Methoden `create` und
`connect` geben ein `VtabSchema` zurück, das die Spalten, ihre Affinitäten und
die verborgenen Spalten beschreibt. In `best_index` liest der Anbieter die
Constraints und die angeforderte Sortierung aus `IndexInfo`. Für jeden
akzeptierten Constraint setzt er den entsprechenden `constraint_usage`-Eintrag.
Ein positiver `arg_slot` weist der `filter`-Methode des Cursors ein
einsbasiertes Argument zu. Null lässt den Constraint ungenutzt. Setzen Sie
`omit` nur, wenn der Cursor den Constraint selbst durchsetzt.

## Observability {#observability}

Jede Schicht emittiert Tracing-Spans:

| Schicht | Span-Name |
|---------|-----------|
| L7 | `db.prepare`, `db.execute`, `db.query` |
| L5 | `sql.compile`, `sql.plan` |
| L4 | `vdbe.run`, `vdbe.opcode.<NAME>` (bedingt durch SQLITE_DEBUG) |
| L1 | `pager.read`, `pager.write`, `pager.checkpoint`, `wal.append` |
| L0 | `vfs.read`, `vfs.write`, `vfs.fsync` |

Metrikzähler:

- `db_query_total{kind="select|dml|ddl|tx"}`
- `db_query_duration_seconds` (Histogramm)
- `pager_cache_hits_total`, `pager_cache_misses_total`, `pager_wal_frames_total`
- `wal_checkpoint_duration_seconds`

## Kataloginventar {#catalogue-inventory}

Zusätzlich zu den acht Ausführungsschichten liefert loom ~360 *Katalog*-Module —
reine Daten- + Prädikatdefinitionen der Oberfläche von SQLite. Jeder Katalog
kodiert eine bekannte Funktion (ein Pragma, eine C-API, eine eingebaute
SQL-Funktion, eine Opcode-Familie) als typisierte Summentypen + Klassifikatoren
+ reine Hilfsfunktionen, sodass die Planner- / VDBE- / API-Schichten sie
wörtlich zitieren und die Konformitäts-Suite konkrete Bytes / Codes /
Standardwerte festnageln kann.

Die Kataloge sind lose nach Themen geordnet:

| Thema | Beispiele | Anzahl |
|-------|-----------|--------|
| **C-API-Oberfläche** | `prepare_v3_flags_api`, `bind_pointer_destructor_api`, `value_pointer_type_api`, `db_filename_api`, `db_readonly_api`, `expanded_sql_api`, `stmt_busy_api`, `stmt_isexplain_api`, `txn_state_api`, `error_offset_api`, `error_str_api`, `system_errno_api`, `total_changes64_api`, `keyword_check_api`, `progress_handler_api`, `db_cacheflush_api`, `value_frombind_api`, `result_subtype_api`, `bind_*_api`, `column_*_api`, `vfs_*_api` | ~80 |
| **PRAGMAs** | `temp_store_pragma`, `synchronous_pragma`, `secure_delete_pragma`, `cache_size_pragma`, `mmap_size_pragma`, `automatic_index_pragma`, `foreign_keys_pragma`, `defer_foreign_keys_pragma`, `query_only_pragma`, `cell_size_check_pragma`, `legacy_alter_table_pragma`, `legacy_file_format_pragma`, `application_id_pragma`, `user_version_pragma`, `freelist_count_pragma`, `page_count_pragma`, `data_version_pragma`, `auto_vacuum_pragma`, `journal_mode_pragma_api`, `locking_mode_pragma`, `read_uncommitted_pragma`, `compile_options_pragma`, `wal_autocheckpoint_pragma`, `recursive_trigger_pragma`, `case_sensitive_like_pragma` | ~30 |
| **SQL-Operatoren / eingebaute Funktionen** | `glob_pattern_api`, `regexp_fn_api`, `between_op_api`, `null_op_api`, `null_safe_compare_op_api`, `unixepoch_fn`, `iif_three_arg_fn`, `format_fn`, `octet_length_fn`, `concat_ws_fn`, `string_agg_fn`, `json_group_array_fn`, `json_group_object_fn`, `json_tree_vtab_api` | ~25 |
| **vtab-Sonderfälle** | `carray_vtab_api`, `generate_series_vtab`, `vtab_savepoint_methods`, `vtab_in_first_next_api`, `vtab_nochange_api`, `vtab_distinct_api`, `vtab_collation`, `vtab_overload_function_api`, `vtab_rename_api`, `vtab_update_api`, `fts5_offsets_fn_api`, `dbpage_writeguard_api` | ~25 |
| **Planner- / VDBE-Teile** | `subquery_materialization_api`, `union_all_flatten_api`, `aggregate_window_fn_api`, `expr_in_subquery_api`, `expr_collation_carry`, `expr_decorrelation`, `expr_const_folding`, `expr_affinity_resolver`, `where_clause_term_api`, `where_loop_cost_model`, `index_scan_hint_api`, `index_key_sort_api`, `bitvec_api`, `sorter_config_api`, `vdbe_register_model`, `vdbe_subprogram_api`, `prefix_like_opt`, `query_invariant_hoist`, `pushdown_filter_api`, `keyword_conflict_table` | ~30 |
| **Pager- / WAL- / B-Baum-Interna** | `pager_state_machine`, `mmap_region_api`, `checkpoint_frame_range`, `wal_index`, `wal_frame_layout`, `wal2_mode_api`, `walblock`, `journal_header_api`, `journal_size_limit_api`, `subjournal_api`, `hot_journal_detector`, `lookaside_allocator_api`, `lookaside_two_size_api`, `freelist_api`, `overflow_page_api`, `master_btree_meta`, `btree_balance_invariant`, `btree_cell_parse_api`, `btree_seek_op_codes`, `btree_balance_strategy`, `vfs_xshm_methods`, `xshm_barrier_doc`, `xfilecontrol_opcodes`, `xfilter_argv_api`, `xshm_barrier_doc`, `lock_modes`, `iocap_flags` | ~30 |
| **Session / Changeset / RBU** | `session_api`, `changeset_iter`, `changegroup`, `rebaser`, `rbu`, `recover`, `changeset_op_codes`, `changeset_apply_policy`, `snapshot_api`, `snapshot_get_open_api`, `snapshot_isolation_api`, `dbpage_vtab_api` | ~15 |
| **JSON1- / FTS5- / RTree-Erweiterungen** | `json_path_api`, `json_each_api`, `json1_fn_taxonomy`, `jsonb_binary_format`, `json_patch_merge_api`, `json_subtype`, `fts5_api`, `fts5_auxiliary_api`, `fts5_ranking_api`, `fts5_offsets_fn_api`, `tokenizer_interface_api`, `rtree_index_info`, `rtree_geom`, `bloom_filter_api` | ~15 |
| **Kodierung / Werte / Typen** | `varint_encode_api`, `serial_type_api`, `record_*`, `text_encoding`, `utf8_validator`, `affinity_matrix_api`, `numeric_affinity_coerce_api`, `text_to_int_strict_api`, `numeric_literal_parser_api`, `nocase_icu_compat_api`, `nocase_ascii_fold`, `collation_policy_api`, `expr_collation_carry`, `unicode_class_collations`, `utf16_codec` | ~20 |
| **DDL- / DML-Oberfläche** | `alter_table_api`, `compound_select_api`, `insert_on_conflict_api`, `update_from_api`, `vacuum_into_api`, `vacuum_truncate_api`, `incremental_vacuum_api`, `truncate_optimization`, `default_value_api`, `unique_constraint_api`, `partial_index_api`, `expr_index_api`, `generated_col_api`, `virtual_column_api`, `cte_api`, `recursive_cte_queue`, `upsert_api`, `returning_clause_api`, `returning_clause_shape`, `case_when_api`, `view_variants_api`, `drop_view_api`, `drop_modules_keepset_api`, `trigger_action_api`, `deferred_fk_api`, `fk_trigger_interaction`, `fkey_check_api`, `check_tri_valued_api`, `having_clause_api`, `nullif_coalesce_api`, `row_value_api`, `limit_clause_validator`, `order_by_term_api`, `window_frame_api`, `window_partition_api`, `full_outer_join_api`, `pragma_*` | ~50 |
| **Diagnose / Introspektion** | `dbstatus_op_codes`, `db_status_api`, `db_release_memory_per_conn_api`, `stmt_status_op_codes`, `set_authorizer_codes`, `mutex_class_api`, `scanstatus_v2_op_codes`, `scanstatus_v2`, `integrity_walker_api`, `cell_size_check_pragma`, `eqp_node_emitter`, `bytecode_vtab_row_shape`, `random_vtab_api`, `random_bytes_stream_api`, `dbsig_path_helper`, `print_format_api`, `printf_api`, `sqlite3_str_builder_api`, `bytecode_vtab_api`, `column_origin_name_api` | ~25 |
| **Sonstiges / Kataloge aus den Wellen 1–30** | `sqlar_api`, `csv_vtab_api`, `dbpage_vtab_api`, `client_data`, `keyword_api`, `extended_codes`, `iocap_flags`, `shm_flags`, `access_flags`, `sync_flags`, `lock_modes`, `pragma_op_list`, `autovacuum_pages_api`, `cksm_file`, `interrupt_deadline`, `result_codes`, `limits_api`, `scanstatus_v2`, `pcache_methods`, `mem_methods`, `bind_pointer`, `value_api`, `context_api`, `hooks_api`, `master_journal_api`, `transition_table_api` | ~40 |

Der SQLite-String-Builder zählt Bytes. Würde ein Anhängen sein Limit
überschreiten, behält der Builder den bisherigen Inhalt und meldet
`SQLITE_TOOBIG`. Weitere Anhängeoperationen bewahren diesen Fehler bis zu
`reset`. Dies gilt sowohl für Textanhänge als auch für wiederholte einzelne
Bytes.

Verwenden Sie `finish_bytes`, um den Besitz der Byteliste zu übernehmen,
einschließlich eingebetteter NULs oder ungültigem UTF-8. Verwenden Sie `finish`,
um ein Textergebnis zu lesen. Es validiert die angesammelten Bytes und gibt bei
ungültigem UTF-8 `FErr(SQLITE_MISMATCH)` zurück.

## Dateiinventar nach Schichten {#layer-by-layer-file-inventory}

| Schicht | Dateien | Schwerpunkte |
|---------|---------|--------------|
| **L0 VFS**       | 9   | `posix_vfs.vr`, `memdb_vfs.vr`, `mock_vfs.vr`, `locking.vr`, `shm.vr`, `clock.vr`, `registry.vr` |
| **L1 Pager**     | 12  | `pager.vr`, `actor.vr`, `page_cache.vr`, `db_header.vr`, `recovery.vr`, `checkpointer.vr`, `journal/` |
| **L2 Record**    | 7   | `record.vr`, `varint.vr`, `affinity.vr`, `collation.vr`, `type_coercion.vr`, `strict.vr` |
| **L3 B-Baum**    | 7   | `btree.vr`, `cursor.vr`, `balance.vr`, `overflow.vr`, `page_layout.vr`, `integrity.vr` |
| **L4 VDBE**      | 7   | `interpreter.vr`, `opcode.vr`, `program.vr`, `register.vr`, `optimizer.vr`, `cursor_table.vr` |
| **L5 SQL**       | 15  | `lexer.vr`, `parser/`, `ast.vr`, `resolver.vr`, `planner.vr`, `codegen.vr`, `compile.vr` |
| **L6 Session**   | 5   | `connection.vr`, `statement.vr`, `schema_cache.vr`, `bridge.vr` |
| **L7 API**       | 2   | `database.vr` |

Die Engine umfasst insgesamt rund 62 Dateien; einschließlich der Kataloge und
Hilfsmodule beläuft sich der gesamte SQLite-kompatible Verzeichnisbaum auf
~1.400 Dateien.

## Benennungskonventionen {#naming-conventions}

Katalogautoren folgen einer kleinen, aber strengen Benennungsdisziplin, die den
Importgraphen sauber hält und eine versehentliche Verschattung von
Standardbibliothekstypen verhindert:

1. **Reservierte Namen — niemals als Katalogtyp wiederverwenden.** `Result`,
   `Maybe`, `List`, `Map`, `Set`, `Bytes`, `Iterator` sowie die
   Varianten-Konstruktoren `Ok`, `Err`, `Some`, `None`. Ein `public type Result
   is | RNull | RText` innerhalb eines Katalogs verschattet stillschweigend
   `core.Result<T, E>` für jedes Geschwistermodul, das beide importiert, und die
   nachgelagerte Fehlermeldung lautet „Unknown variant constructor 'Ok'.
   Available variants: [RNull, RText]“ — leicht zu übersehen. Verwenden Sie einen
   projektpräfigierten Namen wie `JournalSizeResult`, `OctetLengthResult`,
   `CacheflushResult`.
2. **Modulnamen — Singular, snake_case, ≤ 24 Zeichen.** Bevorzugen Sie
   `<domain>_<aspect>_api` (`prepare_v3_flags_api`,
   `db_release_memory_per_conn_api`), wenn das Modul eine C-API-Oberfläche
   abbildet, oder `<feature>_<piece>` (`json_group_array_fn`,
   `wal_frame_layout`), wenn es eine Funktion abbildet.
3. **Varianten — domänenpräfigiert.** Ein `Mode`-Summentyp, der neben einem
   anderen `Mode` aus einem Geschwistermodul koexistieren kann, erhält
   präfigierte Varianten: `LmNormal` / `LmExclusive` für
   `locking_mode_pragma.Mode`, `JmDelete` / `JmWal` für
   `journal_mode_pragma_api.JournalMode`.
4. **Untermodulname `mod_`**, wenn der natürliche Name (`mod`, `module`, `iter`,
   `next`) mit einem Verum-Schlüsselwort oder einem Standardbibliotheks-Protokoll
   kollidiert — siehe `concat_ws_fn.fn_`, `format_fn.spec_`.

Eine Schutzprüfung (Guardrail) durchläuft bei jedem CI-Lauf den Katalogbaum und
schlägt fehl, sobald ein reservierter Name neu definiert wird.

## Build & Testabdeckung {#build-coverage}

| Bereich | Abdeckung |
|---------|-----------|
| Kataloge / typisierte Oberfläche | ~1.400 `.vr`-Dateien, ~368 Katalogmodule über 8 Engine-Schichten; 511 `@test: typecheck-pass`-Smoke-Tests grün |
| Laufzeit-Konformitätstests | 5 `@test: run-*`-Smoke-Tests: `l0_vfs/memdb_open_write_read.vr`, `l1_pager/page_roundtrip.vr`, `l2_record/varint_roundtrip.vr`, `l2_record/crc32_vectors.vr`, `_codegen_regressions/result_match_stdlib_l6_open_memory.vr` |
| Differenzialkorpus vs. C-SQLite | 4 SQL-Fixtures in `vcs/differential/sqlite/cross-impl/sql/` (`create+insert+select`, `transaction`, `join+aggregate`, `window+cte`); Treiber in `vcs/differential/sqlite/compare.sh` |
| Performance-Benchmarks | 1 Makro-Fixture in `vcs/benchmarks/macro/db_query.vr` |
| Verifikation | `@verify` entlädt B-Baum-Balancierungs- + WAL-Header-Invarianten |

## Build-Hygiene {#build-hygiene}

Zwei CI-Schutzprüfungen erzwingen die tragendsten Invarianten:

1. **Namenshygiene.** Eine CI-Schutzprüfung durchläuft
   `core/database/sqlite/native/` und schlägt fehl, wenn ein Katalog
   `public type X is …` für irgendeinen Namen aus `{Result, Maybe, List, Map,
   Set, Bytes, Iterator, Slot, Ok, Err, Some, None}` definiert — diese leben alle
   in der Standardbibliothek und verschatten stillschweigend, wenn sie neu
   definiert werden.

2. **VBC-Codegen-Determinismus.** Eine CI-Schutzprüfung startet zwei
   Kind-`vtest`-Prozesse auf einer festen Fixture und prüft auf byte-identische
   Signaturen (Exit-Code, stderr). Das Zwei-Prozess-Design ist beabsichtigt —
   jedes Kind erhält einen frischen Hash-Tabellen-Seed, sodass jede neu
   eingeführte unsortierte Iteration in der Codegen-Pipeline den Test auslöst.

## Bekannte Einschränkungen {#known-limitations}

* **Mehrseitiger Pager-Round-Trip** — `memdb_pager_roundtrip.vr` ist als
  `@test: typecheck-pass` statt `run-*` deklariert: Der mehrseitige Round-Trip
  wird in der aufgezeichneten Kontrolle nicht abgeschlossen. Die Typprüfung
  dauerte unter einer Sekunde, die Ausführung lieferte jedoch innerhalb von drei
  Minuten keine Ausgabe, einschließlich des ersten `print` in `main`. Die
  Ursache ist weiterhin ungeklärt; dies belegt keinen Engpass bei Pager oder
  Collection-Wachstum.

  Eine separate Kontrolle mit 512.000 `List<Byte>.push`-Elementen wurde in
  einstelligen Sekunden abgeschlossen. Reproduzieren Sie den Vergleich mit:

  ```bash
  verum run push_512k.vr
  verum run empty_loop_512k.vr
  ```

  Dies sind aufgezeichnete Kontrollen, keine Performance-Garantie. Die
  einseitige Kontrolle `page_roundtrip.vr` wurde abgeschlossen; sie belegt
  keine mehrseitige Abdeckung.

* **`PosixVfs`** — produktionsreif: Echte DB-Pfade laufen über
  `safe_open_raw`, um eine Rekursion des Stufe-0-Interpreters bei der
  Parameterkoerzion von `&[Byte]` zu umgehen. Alle 5 kritischen L0-Primitive
  (`random_bytes`, `current_time`, `file_size`, `truncate`, `access`) sind an
  echte Syscalls angebunden; die Integration von `core.sys.locking` und
  `core.sys.durability` ist vorhanden. Der Shm-Pfad (`MappedFileShm`) für den
  prozessübergreifenden WAL-Index steht noch aus.

* **Dateiformat-Parität mit C-SQLite** — eine lokale, per Git ignorierte
  Diagnose-Harness öffnet echte SQLite-3.x-Dateien Ende-zu-Ende über den
  produktiven VFS-Pfad; die vollständige Leiter
  `parse_header → schema_walker → SELECT` ist der nächste Diagnoseschritt
  (DIAG-3..6 in der Aufgabenwarteschlange).

* **Parameterkoerzion `&[T]` im VBC-Interpreter** — der Stufe-0-Interpreter
  rekursiert bis zur Tiefe 16384, wenn ein Slice als Funktionsargument übergeben
  wird. Workaround: Bereitstellung eines parallelen `_raw`-Einstiegs, der
  `&Byte` statt `&[Byte]` entgegennimmt; `PosixVfs.open` läuft aus diesem Grund
  über `safe_open_raw`. Die eigentliche Behebung liegt in der
  VBC-Slice-Argumentübergabe-Maschinerie — ausstehend unter RUNTIME-3-DEEPER.

* **Modulübergreifende `implement`-Block-Methoden der Standardbibliothek.** Die
  Funktion `compile_module_items_lenient` des VBC-Codegens kann
  `implement`-Block-Methoden stillschweigend verwerfen, deren Rümpfe auf
  modulübergreifende Funktionen verweisen, die am Aufrufort nicht im
  Gültigkeitsbereich liegen. Verworfene Methoden treten zur Modulladezeit als
  Warnungen der folgenden Form zutage:

  ```text
  WARN [lenient] SKIP Database.execute: undefined function:
       parse_one (in function Database.execute) — runtime calls to
       this method will panic 'method 'Database.execute' not found
       on value'.  Add the missing dependency to the caller's mount
       list or fix the cross-module reference in Database stdlib.
  ```

  Workaround: Fügen Sie das fehlende Modul zur `mount`-Liste des Verbrauchers
  hinzu (z. B. `mount core.database.sqlite.native.l5_sql.{parse_one}` neben
  `mount core.database.sqlite.native.l7_api.*`).

## Siehe auch {#see-also}

- [`Loom — SQLite-Engine im Detail`](./database-sqlite-architecture) —
  schichtweise Zerlegung des achtstufigen Stacks von L0 (VFS) bis L7
  (öffentliche API), der tatsächlichen Verträge jeder Aufwärtsgrenze sowie der
  Katalogoberfläche neben der Engine.
- [`core.database.postgres`](./database-postgres) — PostgreSQL-v3-Treiber in
  reinem Verum: SCRAM-SHA-256, erweitertes Protokoll, affines `PgTransaction`,
  Abfrageabbruch, LISTEN/NOTIFY, COPY-Streaming.
- [`core.database.mysql`](./database-mysql) — MySQL-8.0-Binärprotokolltreiber
  in reinem Verum: `caching_sha2_password`, vorbereitete Anweisungen über
  COM_STMT_PREPARE, affines `MysqlTransaction`.
- [`stdlib/encoding`](/de/docs/stdlib/encoding) — wo der Varint-Codec liegt.
- [`stdlib/runtime`](/de/docs/stdlib/runtime) — Supervisor-Baum-Primitive, die
  vom Pager-Akteur genutzt werden.
- [`stdlib/mem`](/de/docs/stdlib/mem) — CBGR-Arena, die den Seitencache trägt.
