---
sidebar_position: 28
title: Capability-Typen
description: "Typsichere Capability-Abschwächung mit T with [Read, Write, ...]."
locale: "de"
canonicalId: "language/capability-types"
canonicalSha256: "52d226786bd59cd2"
slug: "/de/docs/language/capability-types"
---

# Capability-Typen {#capability-types}

Verum bietet zwei komplementäre Mechanismen zur Abhängigkeitsinjektion:

- **Kontexte** (`using [Database, Logger]`) — *welche* Ressourcen eine Funktion benötigt.
- **Capabilities** (`Database with [Read]`) — *was* eine Funktion mit einer bereits vorhandenen Ressource tun darf.

Capability-Typen schränken die effektive API eines Typs bereits auf Typebene ein, noch vor jeder Aufrufstelle. Ein `Database with [Read]` **kann** `.write(...)` nicht aufrufen — nicht wegen einer Laufzeitprüfung, sondern weil die Methodenauflösung das Symbol gar nicht erst findet.

## Schnellstart {#quick-start}

Drücken Sie bereits heute eine explizite Capability-Grenze mit `context`, `using [...]` und `provide` aus:

```verum
/// Explicit context capability boundary using `context`, `using [...]`, and `provide`.
context ReadStore {
    fn get_flag(&self, key: &Text) -> Bool;
}

type StaticFlags is { enabled: Bool };

implement StaticFlags {
    fn get_flag(&self, _key: &Text) -> Bool { self.enabled }
}

fn is_feature_on(name: &Text) -> Bool using [ReadStore] {
    ReadStore.get_flag(name)
}

fn main() {
    provide ReadStore = StaticFlags { enabled: true };
    let key = "fast_path";
    assert(is_feature_on(&key));
    print("capability-types explicit context check: enabled");
}
```

## Drei Capability-Ebenen im Vergleich {#three-capability-layers-compared}

| Mechanismus | Syntax / Modul | Durchsetzung | Was er steuert |
|---|---|---|---|
| **Kontextsystem (DI)** | `using [Database, Logger]` + `provide` | Kompilierzeit-Verdrahtung + Task-lokaler Lookup | *Welche* Dienstabhängigkeiten eine Funktion erreichen kann |
| **Capability-Typen** | `Database with [Read]` | Methodenauflösung zur Kompilierzeit (0 ns) | *Welche Operationen* auf einem bereits im Gültigkeitsbereich liegenden Handle sichtbar sind (nur Abschwächung) |
| **CBGR `epoch_caps` & `PermissionRouter`** | `ThinRef`-Capability-Bits / `core.security.permission` | Laufzeitprüfung an Speicher-/OS-Grenzen | Lese-/Schreib-/Delegationsrechte auf Zeigern und Host-OS-Ressourcenrichtlinien |

## Syntax {#syntax}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

Beispiel:

```verum
fn stats(db: Database with [Read]) -> Stats {
    // db.query(...) funktioniert (die Capability Read stellt .query bereit)
    // db.write(...) wird bei der Typprüfung zurückgewiesen
}
```

## Das eingebaute Capability-Vokabular {#the-built-in-capability-vocabulary}

Aus der Grammatik:

```
Read | Write | ReadWrite | Admin | Transaction
Network | FileSystem | Query | Execute
Logging | Metrics | Config | Cache | Auth
```

Jeder `identifier` kann als benutzerdefinierte Capability dienen; Benutzercode ist also nicht auf die eingebaute Liste beschränkt — die eingebauten Capabilities sind lediglich die dem Compiler bekannten Konventionen, die die Standardbibliothek verwendet.

## Subtyping {#subtyping}

Ein Capability-Typ mit einer **Obermenge** an Capabilities ist ein Subtyp eines Typs mit weniger Capabilities:

```
T with [A, B, C]  <:  T with [A, B]  <:  T with [A]
```

Capability-Listen müssen mindestens eine Capability enthalten — ein leeres `T with []` wird vom Parser mit `error<E076>` abgewiesen (verwenden Sie schlicht `T`, wenn kein Capability-Qualifikator benötigt wird).

Das bildet die Grundlage der **automatischen Abschwächung** (Attenuation) an Aufrufstellen. Sie schreiben niemals eine explizite Konvertierung — der Compiler prüft, ob alle von der aufgerufenen Funktion geforderten Capabilities eine Teilmenge der vom Aufrufer bereitgestellten Capabilities sind.

```verum
fn audit(db: Database with [Read, Write, Admin])
    using [AuditLog]
{
    log_stats(db);      // ruft fn log_stats(db: Database with [Read]) auf
    migrate(db);        // ruft fn migrate(db: Database with [Read, Write]) auf
    purge_deleted(db);  // ruft fn purge(db: Database with [Admin]) auf
}
```

Alle drei inneren Aufrufe erhalten jeweils einen Subtyp dessen, was sie verlangen.

## Komposition durch Vereinigung {#composition-via-union}

Ein einzelner Capability-Eintrag kann eine **Vereinigung** mit `|` sein, was bedeutet, dass „eine beliebige dieser Capabilities genügt“:

```verum
fn log_access(resource: Resource with [Read | Execute]) { ... }
```

`Read | Execute` ist ein einzelner Capability-Slot, der durch eine der beiden Capabilities erfüllt wird. Eine Vereinigung in einer Capability-Liste unterscheidet sich vom Auflisten zweier getrennter Capabilities:

```verum
[Read | Execute]       // ein Slot, eine der beiden ist erforderlich
[Read, Execute]        // zwei Slots, beide sind erforderlich
```

:::caution{title="Die Vereinigungsform kompiliert noch nicht"}

Die Komma-Form ist implementiert; die Vereinigungsform noch nicht. `Resource with [Read, Execute]` wird geparst, `Resource with [Read | Execute]` meldet `unclosed delimiter ']'` — der Parser liest einen Bezeichner pro Capability-Slot und hält am `|` an. Die Alternative ist in der Grammatik (`capability_or_expr`) vorhanden, es handelt sich also um eine Lücke im Parser und nicht um eine Entscheidung gegen das Feature.
Schreiben Sie die Anforderung als Kommaliste oder als zwei Überladungen, bis die Unterstützung vorliegt.

:::

## Verfeinerte Typen deklarieren {#declaring-refined-types}

Verwenden Sie `type`, um einer bestimmten Abschwächung einen Namen zu geben:

```verum
type DatabaseFull     is Database with [Read, Write, Admin];
type DatabaseReadOnly is Database with [Read];
type DatabaseTxScope  is Database with [Read, Write, Transaction];
```

:::note{title="Die Abschwächung wird durchgesetzt, und der Name ist ein einfacher Bezeichner"}
`with [...]` ist real und wird DURCHGESETZT — ein Aufruf einer Methode, die durch die Abschwächung wegfällt, wird abgewiesen:

    fn f(x: FileRead) -> Unit { x.write_all("x") }
      -> error<E306>: capability violation: method `write_all` on
                     `File` requires `WriteOnly` capability

Ein gruppierter, punktgetrennter Deklarationsname — `type File.Read is ...` — steht nicht zur Verfügung: `type_def` erwartet einen einfachen `identifier`, keinen Pfad (`grammar/verum.ebnf`), und der Parser bestätigt dies mit `error<E044>: expected `is` keyword in type definition`. Setzen Sie statt der Gruppierung ein Präfix — `FileRead`, `DatabaseReadOnly`, `DbAdmin` — so wie es `core/` und `core-tests/` bereits tun.
:::

Das Präfix ist nur eine Namenskonvention; es hat keine Laufzeitbedeutung. Was die Bedeutung trägt, ist die Capability-Liste.

Eine Funktionsgrenze kann dann mit dem eingeschränkten Namen arbeiten:

```verum
public fn rates(db: DatabaseReadOnly) -> List<Rate> {
    db.query("SELECT ...").rows()
}

public fn migrate(db: &mut DatabaseFull)
    using [MigrationLog]
{
    with_transaction(db, |c| {
        c.execute(&"ALTER TABLE ...")?;
        Result.Ok(())
    })?;
}
```

## Zusammenspiel mit dem Kontextsystem {#interaction-with-the-context-system}

Kontexte (`using [...]`) und capability-abgeschwächte Typen (`T with [...]`) lassen sich orthogonal kombinieren: Fordern Sie den Kontext in `using [...]` an (optional transformiert über eine Kontextmethode wie `Database.readonly()`), und übergeben Sie capability-qualifizierte Werte über typisierte Parameter:

```verum
fn page(
    req: Request,
    db: Database with [Read],
) -> Response
    using [Logger, Analytics if cfg.feature_flag]
{
    // Logger und bedingtes Analytics werden über `using` injiziert (DI)
    // `db` wird auf Typebene über `with [Read]` eingeschränkt
}
```

Beachten Sie, dass `with [...]` ein Typausdrucks-Qualifikator ist und nicht direkt innerhalb einer `using [...]`-Klausel geparst wird; schränken Sie injizierte Kontexte entweder über eine transformierte Kontextmethode ein (z. B. `using [Database.readonly()]`) oder indem Sie einen capability-qualifizierten Typparameter übergeben.

## Standardbibliotheks-Protokolle mit Capability-Unterstützung {#stdlib-protocols-that-respect-capabilities}

Protokolle in der Standardbibliothek sind über ihre Capability-Anforderung generisch. Das gängige Muster:

```verum
type Query is protocol {
    fn run<D: Database with [Read]>(&self, db: D) -> Rows;
};

type Mutation is protocol {
    fn apply<D: Database with [Write]>(&self, db: D) -> RowsAffected;
};
```

Eine `Mutation` kann kein `DatabaseReadOnly` akzeptieren — die Protokollbeschränkung verbietet dies.

## Capability-Prüfungen an Grenzen {#capability-assertion-at-call-sites}

Innerhalb von normalem Verum-Code ist die Capability-Prüfung rein statisch —
Funktionsparametertypen (`db: Database with [Read, Write]`) erzwingen die
Abschwächung zur Kompilierzeit ohne jegliches Laufzeitmakro oder Cast.

An untypisierten Grenzen (etwa FFI-Handles oder externen Deskriptoren)
kapseln Sie die Grenze in einem geprüften Konstruktor, der Berechtigungen
validiert und ein `Result` mit dem verfeinerten Capability-Typ zurückgibt:

```verum
type CapabilityError is
    | MissingPermission(Text);

type RawHandle is {
    can_read:  Bool,
    can_write: Bool,
};

fn from_ffi(raw: RawHandle) -> Result<Database with [Read, Write], CapabilityError> {
    if !raw.can_read || !raw.can_write {
        return Result.Err(CapabilityError.MissingPermission("Read, Write"));
    }
    Result.Ok(Database.from_raw(raw))
}
```

Einmal konstruiert, reicht die statische Subtyp-Relation die Capability-Menge
automatisch durch jeden nachgelagerten Aufruf weiter.

## Beziehung zu `&T`, `&mut T` und Stufen {#relationship-with-t-mut-t-and-tiers}

Capability-Abschwächung ist unabhängig von Referenzstufen. Sie können beide frei kombinieren:

```verum
fn read_rows(db: &(Database with [Read])) -> List<Row> { ... }
fn cb_tx(db: &checked mut (Database with [Read, Write, Transaction])) { ... }
```

Wenn die Capability-Liste auf dem Ziel einer Referenz liegt, klammern Sie sie ein: `&(T with [R])`. Die ungeklammerte Form `&T with [R]` wird als „Referenz auf T, dann erweitert um [R]“ geparst — zwei verschiedene syntaktische Positionen mit demselben Nettoeffekt, explizite Klammern sind jedoch vorzuziehen.

## Beispiele {#examples}

### Schreibgeschütztes Datei-Handle {#read-only-file-handle}

```verum
type FileRead is File with [Read];

fn count_lines(f: FileRead) -> Int {
    f.lines().count()
    // f.write(...) ist hier ein Typfehler.
}
```

### Migration nur für Administratoren {#admin-only-migration}

```verum
type DbAdmin is Database with [Read, Write, Admin];

public fn migrate_v3(db: DbAdmin) using [Logger] {
    db.write("CREATE TABLE ...");
    db.write("ALTER ROLE ...");
}
```

Ein Aufrufer ohne Admin-Rechte **kann den Parametertyp der Funktion nicht einmal benennen**, ohne `[Read, Write, Admin]` im Gültigkeitsbereich zu haben; Capability-Typen machen Berechtigungsfehler direkt an der Funktionsgrenze sichtbar.

### Minimaler Logger ohne Auth-Zugriff {#minimal-auth-safe-logger}

```verum
type LoggerNoAuth is Logger with [Logging];
// Logger wird als Typ angenommen, der potenziell [Logging, Metrics, Config, Auth] trägt

fn fire_and_forget(msg: Text, log: LoggerNoAuth) {
    log.info(msg);
    // log.auth_token() ist ein Typfehler
}
```

## Grammatik {#grammar}

```ebnf
capability_type     = path_type , 'with' , capability_list ;
capability_list     = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item     = capability_name | capability_or_expr ;
capability_or_expr  = capability_name , '|' , capability_name
                    , { '|' , capability_name } ;
capability_name     = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                    | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                    | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                    | identifier ;
```

## Siehe auch {#see-also}

- **[Kontextsystem](/de/docs/language/context-system)** — `using [...]`, DI.
- **[Referenzen](/de/docs/language/references)** — dreistufige Referenzen.
- **[Typen](/de/docs/language/types)** — wo Capability-Typen in die Typgrammatik passen.
- **[`stdlib/security`](/de/docs/stdlib/security)** — Capability-fähige Primitive.
