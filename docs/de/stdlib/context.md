---
sidebar_position: 1
title: context
description: "Scopes, Provider, Layer, 10 Standardkontexte, asynchrone Propagierung — die Laufzeitseite von using / provide."
status: partial
status_detail: "Interpreter-Konformität deckt core.context.{scope,error,provider,random,standard,mod} ab (wobei ausgewählte provider- und mod-Fälle zweistufig verifiziert sind); Layer-Komposition wird vom Compiler abgesenkt und in der Sprachkonformitätssuite getestet."
locale: "de"
canonicalId: "stdlib/context"
canonicalSha256: "7549254c3448610e"
slug: "/de/docs/stdlib/context"
---

# `core.context` — Primitive für Dependency Injection {#core-context-dependency-injection-primitives}

Die Laufzeitseite des sprachintegrierten Kontextsystems. Benutzer interagieren
über `using [...]` und `provide ... = ... in { ... }`; die hier definierten
Typen sind das Ziel, in das der Compiler diese Konstrukte absenkt, ergänzt um
eine typisierte API zum Aufbau von Providern, Layern und Scopes.

Das Dachmodul (`core.context`, Ring 3) re-exportiert Scopes, Provider,
Kontextfehler und die Standardkontext-Typen. Die Layer-Komposition übernimmt
der Compiler.

### Ring-Schichtung: Ring 0.5 vs. Ring 3 {#ring-layering-ring-0-5-vs-ring-3}

Die Standardbibliothek trennt den abhängigkeitsfreien `Random`-Vertrag von den
übrigen Standardkontexten, damit Module in niedrigeren Ringen Zufallszahlen
anfordern können, ohne eine Aufwärtsabhängigkeit zu erzeugen:

| Modul | Ring | Abhängigkeiten | Inhalt |
|---|---|---|---|
| `core.context.random` | **Ring 0.5 (`contract`)** | Nur Basistypen (`Int`, `Float`, `Bool`, `List<Byte>`) | `Random`-Kontextvertrag. Ermöglicht Ring-2-Modulen (wie `core.math`), `using [Random]` zu deklarieren. |
| `core.context` / `core.context.standard` | **Ring 3 (`runtime`)** | `core.time`, `core.io`, `core.tracing`, `core.sys` | `Scope`, `ContextScope`, `ContextError`, `Provider<T>`, `LazyProvider<T>`, `ScopedProvider<T>`, die 9 plattformbewussten Standardkontexte sowie ein Re-Export von `Random` aus `core.context.random`. |

Siehe **[Sprache → Kontextsystem](/de/docs/language/context-system)** für
den Benutzerleitfaden. Für Meta-Kontexte zur Kompilierzeit siehe
**[Stdlib → Meta](/de/docs/stdlib/meta)**.

## Modulstatus {#module-status}

Die Kontextunterstützung ist unvollständig. Ein bereichsgebundener Callback
läuft synchron. Der Compiler kann einen Callback ablehnen, wenn er nicht
nachweisen kann, dass jeder Aufruf und jede Bereinigung in seinem Rumpf ohne
Aussetzung abschließt. Dies schließt einige Fehlerberichtspfade ein.

Ein Provider kann ebenfalls abgelehnt werden, wenn der Compiler nach einem
Schreibzugriff die Lebensdauer gespeicherter Referenzen nicht nachweisen kann.
Halten Sie Lesezugriffe über `get_ref()` innerhalb der Lebensdauer des aktuell
zwischengespeicherten Werts.

## Schnellstart {#quick-start}

```verum
mount core.context.scope.{Scope, ContextScope};
mount core.context.error.ContextError;
mount core.context.provider.Provider;
mount core.context.standard.ContextLogLevel;

fn main() {
    assert(Scope.Request.can_depend_on(Scope.Singleton));
    assert(!Scope.Singleton.can_depend_on(Scope.Request));

    let root = ContextScope.root();
    assert_eq(root.current_depth(), 0);
    let nested = root.enter();
    assert_eq(nested.current_depth(), 1);

    let mut provider = Provider.of(42);
    assert_eq(provider.get(), 42);
    assert_eq(ContextLogLevel.from_severity(ContextLogLevel.Warn.severity()), Maybe.Some(ContextLogLevel.Warn));

    let err = ContextError.NotFound { context_name: "Database" };
    assert(err is ContextError.NotFound { .. });
    print("context quick start ok\n");
}
```

## Zwei Ebenen der DI {#two-levels-of-di}

| Ebene | Auflösung | Overhead | Anwendungsfall |
|---|---|---|---|
| **Statisch** (`@injectable` / `inject`) | Kompilierzeit | 0 ns | Singletons, fest bekannte Backends |
| **Dynamisch** (`context Name` / `provide` / `using`) | Task-lokale Slots | ~2–30 ns | Anfrage-gebunden, spät gebunden, in Tests mockbar |

### Statische vs. dynamische DI wählen {#choosing-di-mode}

- Greifen Sie zu **dynamischem `context` + `using [...]` + `provide`**, wann immer Tests Fakes/Mocks einsetzen, Zustand pro Anfrage oder Task begrenzt ist oder Bibliothekscode von konkreten Implementierungen entkoppelt bleiben soll.
- Greifen Sie zu **statischem `@injectable` + `inject`** für prozessweite Singletons (Verbindungspools, Konfigurations-Snapshots, Metrik-Registries), bei denen Auflösung zur Kompilierzeit und 0 ns Overhead wichtiger sind als ein Austausch pro Anfrage.
- Zur Thread-lokalen bzw. Task-Slot-Mechanik unterhalb von `using [...]` siehe [`core.runtime.ctx_bridge`](./runtime.md).

### Statisch — `@injectable` / `inject` {#static-injectable-inject}

```verum
@injectable(Scope.Singleton)
type ConnectionPool is { ... };

fn process(req: Request) {
    let pool: &ConnectionPool = inject ConnectionPool;  // 0 ns — zur Kompilierzeit aufgelöst
}
```

### Dynamisch — `provide` / `using` {#dynamic-provide-using}

```verum
context protocol AppLogger {
    fn info(&self, msg: Text);
}

context protocol AppDatabase {
    fn query(&self, sql: Text) -> Result<Text, Text>;
}

type ConsoleLogger is {};
implement AppLogger for ConsoleLogger {
    fn info(&self, msg: Text) { print(f"[info] {msg}"); }
}

type MemoryDb is {};
implement AppDatabase for MemoryDb {
    fn query(&self, sql: Text) -> Result<Text, Text> { Result.Ok(sql) }
}

type Request is { path: Text };

fn handle(req: Request) -> Result<Text, Text> using [AppLogger, AppDatabase] {
    AppLogger.info(f"handling {req.path}");
    AppDatabase.query("SELECT 1")
}

fn main() {
    provide AppLogger = ConsoleLogger {},
            AppDatabase = MemoryDb {} {
        let res = handle(Request { path: "/health" });
        assert(res is Result.Ok(_));
    }
}
```

---

## Scopes (`scope.vr`) {#scopes-scope-vr}

```verum
public type Scope is
    | Singleton     // eine Instanz pro Programm
    | Request       // eine Instanz pro Task-Baum
    | Transient;    // neue Instanz pro Injektionsstelle
```

### Regeln der Scope-Hierarchie {#scope-hierarchy-rules}

```mermaid
flowchart TD
    S["<b>Singleton</b><br/><i>langlebigster · einer pro Programm</i>"]
    R["<b>Request</b><br/><i>einer pro Task-Baum</i>"]
    T["<b>Transient</b><br/><i>neu pro Injektionsstelle</i>"]
    S --> R --> T
```

Ein Scope darf nur von Scopes gleicher oder längerer Lebensdauer abhängen:

| Abhängiger Scope | Darf abhängen von |
|-----------------|---------------|
| `Singleton` | nur `Singleton` |
| `Request` | `Singleton`, `Request` |
| `Transient` | jedem |

Ein Verstoß dagegen ist ein Kompilierzeitfehler. `ScopeViolation` oben ist eine
Laufzeitvariante von `ContextError`, getrennt von den Diagnosecodes des Compilers.

```verum
implement Scope {
    fn can_depend_on(&self, dependency: Scope) -> Bool;
    fn name(&self) -> Text;       // "Singleton" / "Request" / "Transient"
    fn rank(&self) -> Int;        // Singleton=0, Request=1, Transient=2
}

// Laufzeit-Record zur Tiefenverfolgung für lexikalische Verschachtelung mit
// `provide ... in { ... }`. `root()` hat Tiefe 0; `enter()` liefert einen NEUEN
// Scope mit depth+1 zurück (der Empfänger wird nicht mutiert).
public type ContextScope is { depth: Int, parent_depth: Int };
implement ContextScope {
    fn root() -> Self;            // Tiefe 0, Eltern-Tiefe 0
    fn enter(&self) -> Self;      // Tiefe+1, parent = self.depth
    fn current_depth(&self) -> Int;
    fn parent(&self) -> Int;      // Eltern-Tiefe (für LIFO-Bereinigung)
}
```

---

## Fehlertyp (`error.vr`) {#error-type-error-vr}

Die fünf Varianten besitzen öffentliche Felder. Rufen Sie `message()` auf, um eine
Beschreibung eines Fehlers zu erhalten. `ContextError` implementiert `Display`,
`Debug`, `PartialEq` und `Eq`.

```verum
public type ContextError is
    NotFound { public context_name: Text }
    | NotProvided { public context_name: Text, public function_name: Text }
    | TypeMismatch { public context_name: Text, public expected: Text, public found: Text }
    | CircularDependency { public chain: List<Text> }
    | ScopeViolation { public dependent: Text, public dependency: Text, public dependent_scope: Text, public dependency_scope: Text };
```

`ContextError` ist der **Laufzeit**-Fehlertyp (wird zurückgegeben/propagiert,
wenn ein Kontext nicht aufgelöst oder bereitgestellt werden kann):

| Variante | Wann |
|---|---|
| `NotFound` | Kontext ist in der aktuellen Umgebung nicht vorhanden |
| `NotProvided` | `using [X]` deklariert, aber kein `provide X` hat diesen Aufruf erreicht |
| `TypeMismatch` | der Typ des bereitgestellten Werts stimmt nicht mit dem deklarierten Kontexttyp überein |
| `CircularDependency` | der Abhängigkeitsgraph zwischen Providern enthält einen Zyklus |
| `ScopeViolation` | ein längerlebiger Scope hängt von einem kürzerlebigen ab |

Diese unterscheiden sich von den **Kompilierzeit**-Diagnosecodes, die der
Typprüfer für die statische Analyse von `@injectable` / `using` ausgibt (in
`crates/verum_types`): **E611** (direkte) und **E609** (transitive)
*Negativkontext*-Verletzungen `!Ctx`, **E608** (ein ausgeschlossener Kontext wird
verwendet) und **E808** (doppeltes `provide` für denselben Kontext in einem
Scope). Die maßgeblichen Codes stehen in `crates/verum_error/src/registry.rs`.
Zwischen den Laufzeitvarianten von `ContextError` und diesen Kompilierzeit-Codes
besteht keine 1:1-Zuordnung — sie liegen auf unterschiedlichen Schichten.

---

## Provider (`provider.vr`) {#providers-provider-vr}

### `Provider<T>` — verzögerte Factory mit Caching {#provider-lazy-factory-with-caching}

```verum
implement<T: Clone> Provider<T> {
    fn new(factory: fn() -> T) -> Self;   // aus Factory erzeugen
    fn of(value: T) -> Self;              // aus vorberechnetem Wert erzeugen
    fn get(@noescape &mut self) -> T;     // auflösen (verzögert; cacht Ergebnis)
    fn get_ref(&mut self) -> &T;          // auflösen + ohne Klonen ausleihen
    fn is_resolved(&self) -> Bool;
    fn reset(@noescape &mut self);

    // Funktor- / Monadenkomposition (eager: erst self auflösen, dann f anwenden).
    fn map<U: Clone, F: fn(T) -> U>(@noescape &mut self, f: F) -> Provider<U>;
    fn flat_map<U: Clone, F: fn(T) -> Provider<U>>(@noescape &mut self, f: F) -> Provider<U>;
}
```

### `LazyProvider<T>` — Kompatibilitätsalias {#lazyprovider-compatibility-alias}

```verum
public type LazyProvider<T> is Provider<T>;
```

`LazyProvider<T>` ist ein öffentlicher Typalias für `Provider<T>`, der sowohl aus `core.context.provider` als auch aus dem Dachmodul `core.context` re-exportiert wird. Er stellt exakt dieselbe Factory-, Caching- und Reset-API wie `Provider<T>` bereit.

`reset()` markiert den Provider als unaufgelöst. Bei `Provider.new(factory)`
gibt dies den zwischengespeicherten Wert frei, und der nächste Lesezugriff ruft
die Factory erneut auf. Bei `Provider.of(value)` bleibt der übergebene Wert
erhalten, und der nächste Lesezugriff markiert ihn wieder als aufgelöst. `get()`
gibt einen eigenen Klon zurück. Ein über `get_ref()` ausgeliehener Wert muss
fertig verwendet sein, bevor der Provider zurückgesetzt werden kann.

`map` / `flat_map` sind **eager**: Sie lösen `self` auf (führen also dessen
Factory aus) und wenden `f` sofort an, wodurch ein bereits aufgelöster
`Provider<U>` zurückgegeben wird. Eine verzögerte Variante, die `f` bis zum
ersten Zugriff auf den abgeleiteten Provider aufschiebt, erfordert
umgebungserfassende Closures und steht nicht zur Verfügung.

### `ScopedProvider<T>` — stellt in einem Scope bereit und räumt auf {#scopedprovider-provides-and-cleans-up-in-a-scope}

```verum
public type ScopedProvider<T> is { public slot_id: Int, public value: T };

implement ScopedProvider<T> {
    fn new(slot_id: Int, value: T) -> Self;
    fn run<R>(&self, body: fn() -> R) -> R;  // installiert Wert für die Dauer von body
    // Fehlgeschlagener Rumpf: der Slot wird VOR Rückgabe des Result geleert,
    // sodass die Bereinigung sowohl bei Ok als auch bei Err greift (sicher für `?`-Weitergabe).
    fn try_run<R, E>(&self, body: fn() -> Result<R, E>) -> Result<R, E>;
}
```

Verwenden Sie `ScopedProvider.new`, um eine Bindung zu konstruieren.
Verschachtelte Ausführungen überdecken vorübergehend den äußeren Wert im selben
Slot. Der übergeordnete Wert wird wieder sichtbar, sobald der Callback
zurückkehrt, einen Fehler liefert oder abwickelt (unwinds). Die Slot-Brücke
transportiert ein Maschinenwort. Verwenden Sie ganzzahlige Nutzdaten und rufen
Sie jeden Wert mit demselben Typ ab, mit dem er bereitgestellt wurde. Eine
allgemeine Eigentumsübertragung von Objekten über diese Schnittstelle wird nicht
unterstützt.

### Laufzeit-Zugriffsfunktionen {#runtime-accessors}

Dies ist das Ziel, das der Compiler für Aufrufe wie `Logger.info(...)`
innerhalb von `using [Logger]` erzeugt:

```verum
get_context<T>(slot_id: Int) -> Maybe<T>       // O(1)-Slot-Lesezugriff, ~2 ns
has_context(slot_id: Int) -> Bool
```

Die Kontextbrücke der Sprache nutzt Laufzeit-Slots. Anwendungen, die explizit
einen `core.runtime.env.CapabilityContext` konstruieren, besitzen eine eigene
Bindungstabelle.

---

## `Layer` — deklarative Verdrahtung (`layer.vr`) {#layer-declarative-wiring-layer-vr}

Layer bündeln mehrere `provide`-Bindungen für einen modularen
Anwendungsaufbau. Der Compiler löst Abhängigkeiten zwischen Layern auf und
erzeugt eine optimale Initialisierungsreihenfolge.

```verum
layer DatabaseLayer {
    provide ConnectionPool = ConnectionPool.new(
        Config.get_or("database.url", "postgres://localhost/app"));
    provide QueryExecutor = QueryExecutor.new(ConnectionPool);
    provide Migrations = Migrations.new(ConnectionPool);
}

layer LoggingLayer {
    provide Logger = ConsoleLogger.new(Config.get_or("log.level", "info"));
    provide Metrics = PrometheusMetrics.new();
}
```

:::note{title="Die Layer-Namen stammen von der Anwendung, die Kontexte aus der Bibliothek"}
`core/context/standard.vr` deklariert neun Kontexte — `Logger`, `Database`,
`Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem` — und
`layer` ist echte Syntax (`grammar/verum.ebnf`, `layer_def`). Was das Beispiel
DAREIN bindet, stammt von Ihnen: `QueryExecutor`, `Migrations`,
`PrometheusMetrics` und `ConsoleLogger` sind nicht in `core/` enthalten, und
ein Layer ist genau der richtige Ort, um Ihre eigenen Typen zu benennen.

```verum
// Von der Anwendung deklariert, nicht von core.
type QueryExecutor is {};
type Migrations is {};
type PrometheusMetrics is {};
```
:::

Komposition mit `+` (von links nach rechts; der Compiler löst die
Abhängigkeitsreihenfolge auf und erkennt Zyklen zur Kompilierzeit):

```verum
layer AppLayer = DatabaseLayer + LoggingLayer;

fn main() {
    provide AppLayer;   // expandiert jedes `provide` in Abhängigkeitsreihenfolge
    run_server();
}
```

:::note{title="Nur-Dokumentations-Modul"}
`core/context/layer.vr` liefert **keine Verum-Typen** — `layer { … }` und
`layer A = B + C;` sind *Compiler*-Konstrukte (Grammatik `layer_def` /
`layer_expr`), die in `crates/verum_compiler` abgesenkt werden. Es gibt keinen
Laufzeit-Builder-Typ `Layer.new().with_singleton(...).run(...)` in der
Standardbibliothek; ein wertebasierter `Layer`-Builder wird derzeit nicht
bereitgestellt (siehe
[`core-tests/context/layer`](https://github.com/verum-lang/verum/tree/main/core-tests/context/layer)).
:::

---

## Die 10 Standardkontexte {#the-10-standard-contexts}

Alle zehn sind als rein injizierbare Kontexte deklariert
(`public context Name { ... }`, ohne `self`-Parameter — im Unterschied zu
dualen `context protocol`-Deklarationen). Jeder folgt demselben Muster: mit
`using [Name]` deklarieren, mit `provide Name = impl` bereitstellen.

Neun sind in `core/context/standard.vr` deklariert; `Random` befindet sich in
`core/context/random.vr`.

### `Logger` — strukturiertes Logging (9 Methoden) {#logger-structured-logging-9-methods}

```verum
context Logger {
    fn log(level: ContextLogLevel, message: Text);
    fn log_record(record: ContextLogRecord);
    fn is_enabled(level: ContextLogLevel) -> Bool;
    fn trace(message: Text);
    fn debug(message: Text);
    fn info(message: Text);
    fn warn(message: Text);
    fn error(message: Text);
    fn fatal(message: Text);
}
```

`ContextLogLevel` ist der Log-Schweregrad des Kontextsystems (`Trace | Debug |
Info | Warn | Error | Fatal` und implementiert `PartialEq`, `Eq`, `Ord`,
`Clone`, `Copy`, `Debug` und `Display`) — getrennt von `core.base.log.LogLevel`
(das kein `Fatal` besitzt). Die Dopplung ist beabsichtigt: unterschiedliche
Zielgruppen, unterschiedliche Variantenmengen.

```verum
implement ContextLogLevel {
    fn severity(&self) -> Int;                          // 0=Trace .. 5=Fatal
    fn name(&self) -> Text;                             // "TRACE" .. "FATAL"
    fn is_enabled(&self, min: ContextLogLevel) -> Bool; // severity >= min
    fn from_severity(n: Int) -> Maybe<ContextLogLevel>; // Umkehrung von severity()
}
```

`from_severity` bildet auf `0..=5` ein exaktes Hin- und Zurück mit `severity()`
(`from_severity(l.severity()) == Some(l)`) und gibt `Maybe.None` für jede
Ordnungszahl außerhalb des Bereichs zurück — praktisch, um einen Schweregrad als
Ordnungszahl zu serialisieren (z. B. als Prometheus-Label).

`ContextLogRecord` trägt strukturierte Metadaten für `Logger.log_record` und implementiert `Debug` und `Display`:

| Feld | Typ | Beschreibung |
|---|---|---|
| `level` | `public level: ContextLogLevel` | Schweregrad (`Trace`..`Fatal`). |
| `message` | `public message: Text` | Menschenlesbare Lognachricht. |
| `target` | `public target: Text` | Zielbezeichnung für Subsystem oder Modul. |
| `timestamp` | `public timestamp: SystemTime` | Echtzeit-Zeitstempel des Eintrags. |
| `fields` | `public fields: List<(Text, Text)>` | Geordnete Schlüssel-Wert-Paare am Logeintrag. |

### `Database` — relationaler Zugriff (6 Methoden) {#database-relational-access-6-methods}

```verum
context Database {
    fn query(sql: Text, params: List<Text>) -> Result<QueryResult, Text>;
    fn execute(sql: Text, params: List<Text>) -> Result<Int, Text>;
    fn begin() -> Result<(), Text>;
    fn commit() -> Result<(), Text>;
    fn rollback() -> Result<(), Text>;
    fn is_connected() -> Bool;
}
```

`QueryRow` und `QueryResult` transportieren tabellarische Abfrageergebnisse (beide implementieren `Debug` und `Display`):

| Typ | Mitglied | Signatur / Typ | Beschreibung |
|---|---|---|---|
| `QueryRow` | `columns` | `public columns: List<Text>` | Spaltennamen in Ergebnisreihenfolge. |
| `QueryRow` | `values` | `public values: List<Maybe<Text>>` | Zellenwerte (`Maybe.None` steht für SQL `NULL`). |
| `QueryRow` | `get` | `fn get(&self, column: &Text) -> Maybe<&Text>` | Leiht den Wert der ersten zu `column` passenden Spalte aus, oder `Maybe.None`, falls fehlend oder `NULL`. |
| `QueryRow` | `get_index` | `fn get_index(&self, index: Int) -> Maybe<&Text>` | Leiht den Wert an `index` aus, oder `Maybe.None`, falls außerhalb der Grenzen oder `NULL`. |
| `QueryResult` | `rows` | `public rows: List<QueryRow>` | Materialisierte Zeilen aus `Database.query`. |
| `QueryResult` | `rows_affected` | `public rows_affected: Int` | Anzahl der durch die Anweisung geänderten Zeilen. |

### `Auth` — Authentifizierung & Autorisierung (4 Methoden) {#auth-authentication-authorisation-4-methods}

```verum
context Auth {
    fn current_user() -> Maybe<AuthUser>;
    fn is_authenticated() -> Bool;
    fn has_permission(permission: Text) -> Bool;
    fn has_role(role: Text) -> Bool;
}
```

`AuthUser` beschreibt den authentifizierten Principal (implementiert `Debug` und `Display`):

| Mitglied | Signatur / Typ | Beschreibung |
|---|---|---|
| `id` | `public id: Text` | Stabile Principal-Kennung. |
| `name` | `public name: Text` | Anzeigename des authentifizierten Benutzers. |
| `roles` | `public roles: List<Text>` | Zugewiesene Autorisierungsrollen. |
| `has_role` | `fn has_role(&self, role: &Text) -> Bool` | Gibt `true` zurück, wenn `roles` `role` enthält. |

### `Config` — Anwendungskonfiguration (5 Methoden) {#config-application-configuration-5-methods}

```verum
context Config {
    fn get(key: Text) -> Maybe<Text>;
    fn get_int(key: Text) -> Maybe<Int>;
    fn get_bool(key: Text) -> Maybe<Bool>;
    fn get_or(key: Text, default: Text) -> Text;
    fn has(key: Text) -> Bool;
}
```

### `Cache` — Schlüssel-Wert-Caching (5 Methoden) {#cache-key-value-caching-5-methods}

```verum
context Cache {
    fn get(key: Text) -> Maybe<Text>;
    fn set(key: Text, value: Text, ttl: Maybe<Duration>);
    fn delete(key: Text) -> Bool;
    fn exists(key: Text) -> Bool;
    fn clear();
}
```

### `Metrics` — Zähler, Pegelstände, Histogramme (5 Methoden) {#metrics-counters-gauges-histograms-5-methods}

```verum
context Metrics {
    fn increment(name: Text);
    fn increment_by(name: Text, amount: Float);
    fn gauge(name: Text, value: Float);
    fn histogram(name: Text, value: Float);
    fn timing(name: Text, duration_ms: Int);
}
```

### `Tracer` — verteiltes Tracing (5 Methoden) {#tracer-distributed-tracing-5-methods}

```verum
context Tracer {
    fn start_span(name: Text) -> core.tracing.span.Span;
    fn end_span(span: core.tracing.span.Span);
    fn add_attribute(key: Text, value: Text);
    fn add_event(name: Text);
    fn current_trace_id() -> Maybe<Text>;
}
```

### `Clock` — testbare Zeit (3 Methoden) {#clock-testable-time-3-methods}

```verum
context Clock {
    fn now() -> Instant;
    fn system_time() -> SystemTime;
    fn sleep(duration: Duration);
}
```

Mockbar: in Tests `provide Clock = FakeClock.at(epoch())`.

### `Random` — testbare Zufallszahlen (5 Methoden, Ring 0.5) {#random-testable-randomness-5-methods-ring-0-5}

Definiert in `core.context.random` (Ring 0.5), damit numerische Bibliotheken niedrigerer Ringe von `Random` abhängen können, ohne `core.time` oder `core.io` einzubeziehen; re-exportiert durch `core.context.standard` und `core.context`.

```verum
context Random {
    fn int(max: Int) -> Int;
    fn int_range(min: Int, max: Int) -> Int;
    fn float() -> Float;
    fn bytes(count: Int) -> List<Byte>;
    fn bool() -> Bool;
}
```

### `FileSystem` — testbare Dateioperationen (8 Methoden) {#filesystem-testable-file-operations-8-methods}

```verum
context FileSystem {
    fn read_text(path: Text) -> Result<Text, Text>;
    fn read_bytes(path: Text) -> Result<List<Byte>, Text>;
    fn write_text(path: Text, content: Text) -> Result<(), Text>;
    fn write_bytes(path: Text, content: List<Byte>) -> Result<(), Text>;
    fn exists(path: Text) -> Bool;
    fn remove(path: Text) -> Result<(), Text>;
    fn list_dir(path: Text) -> Result<List<Text>, Text>;
    fn create_dir(path: Text) -> Result<(), Text>;
}
```

---

## Regeln zur asynchronen Propagierung {#async-propagation-rules}

Wenn ein Task erzeugt oder ausgesetzt wird, was geschieht mit seinem Kontext-Stack?

| Ereignis | Verhalten |
|---|---|
| `spawn task` | Kind klont den Kontext-Stack des Eltern-Tasks |
| `.await` | Kontext-Stack bleibt über die Aussetzung hinweg erhalten |
| Generator `yield` / Resume | Stack wird beim `yield` als Schnappschuss gesichert und beim Resume wiederhergestellt |
| Channel `send` / `recv` | **keine** Propagierung — Channels sind reine Datenleitungen |
| `nursery { spawn ... }` | jedes Kind erbt den Stack der Nursery |
| `provide X = v in { ... }` | `v` wird für den Block installiert und beim Verlassen wieder entbunden |

Implementiert in `runtime.ctx_bridge` über `env_ctx_get`, `env_ctx_set` und
`env_ctx_end`.

---

## Negative und transformierte Kontexte {#negative-and-transformed-contexts}

Erweiterte Formen von `using [...]`:

```verum
// Negativ — E/A in diesem Scope explizit verbieten
fn pure_compute() using [!IO] { ... }

// Transformiert — Fähigkeiten abschwächen
fn audit() using [Database.readonly()] { ... }

// Bedingt — nur angefordert, wenn ein cfg-Flag gesetzt ist
fn optionally_log() using [Logger if cfg.debug] { ... }

// Alias — mehrere Kontexte desselben Typs
fn forward(msg: Msg) using [Database as primary, Database as replica] { ... }
```

Negative Kontexte werden zur Kompilierzeit erzwungen: Eine Funktion, die
`using [!IO]` deklariert, darf transitiv keine Funktion aufrufen, deren
`using`-Klausel `IO` enthält. Verstöße erzeugen **E611** (direkt) oder
**E609** (transitiv).

---

## Interna von `CapabilityContext` {#capabilitycontext-internals}

`core.runtime.env.CapabilityContext` besitzt eine Tabelle für nummerierte Slots
sowie eine zweite Tabelle mit `TypeId` als Schlüssel. Jeder Eintrag leiht ein
typisiertes `CapabilityLoan` aus. Der Halter und sein ursprünglicher Wert müssen
über alle Lesezugriffe hinweg am Leben bleiben.

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Fork-Semantik {#fork-semantics}

`parent.fork()` kopiert beide Tabellen. Der Aufruf von `provide(&loan)` auf dem
Kind gibt ein Kind mit der neuen Bindung zurück. `get<T>()` liest einen
typisierten dynamischen Eintrag, und `get_slot<T>(slot)` liest einen mit
`set_slot` installierten Eintrag. Ein nicht passender angeforderter Typ liefert
`Maybe.None`. Der Elternkontext behält seine eigenen Bindungen. Ein
[ausgearbeitetes Beispiel](/de/docs/stdlib/runtime#execution-environment-runtime-env)
liest zwei unterschiedliche Kontingente über Elternkontext und Kind.

---

## Querverweise {#cross-references}

- **[Sprache → Kontextsystem](/de/docs/language/context-system)** — Benutzerebene.
- **[Sprache → Kontextsystem → Meta-Kontexte](/de/docs/language/context-system#meta-contexts-the-compile-time-mirror)** — Spiegel zur Kompilierzeit.
- **[Stdlib → Meta](/de/docs/stdlib/meta)** — die 14 Meta-Fähigkeitskontexte.
- **[Stdlib → Runtime](/de/docs/stdlib/runtime)** — `ExecutionEnv`, `ctx_bridge`.
- **[Architektur → Ausführungsumgebung](/de/docs/architecture/execution-environment)** — wie die vier Säulen zusammenwirken.
