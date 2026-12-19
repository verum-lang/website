---
sidebar_position: 8
title: Eingebaute Funktionen
description: "Das vollständige Verzeichnis der vom Compiler bereitgestellten Funktionen — `print`, `assert`, `panic`, `join` und weitere."
locale: "de"
canonicalId: "reference/builtins"
canonicalSha256: "847a9c509f72cf90"
slug: "/de/docs/reference/builtins"
---

# Eingebaute Funktionen {#built-in-functions}

Eine kleine Menge von Funktionen wird **vom Compiler bereitgestellt**
und nicht von der Standardbibliothek. Sie werden wie gewöhnliche
Funktionsaufrufe geschrieben — Verum kennt keine Makros mit `!`-Suffix
wie Rust —, ihre Implementierung ist jedoch fest verdrahtet.

Diese Seite ist das maßgebliche Verzeichnis, gegliedert nach Kategorien.

Grammatikreferenz:

```ebnf
builtin_call = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io            = 'print' | 'eprint' ;
builtin_assertion     = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow  = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async         = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
```

## Ein-/Ausgabe (I/O) {#i-o}

### `print` {#print}

```verum
fn print(args: ...Display);
```

Schreibt seine Argumente getrennt durch Leerzeichen in die Standardausgabe,
gefolgt von einem Zeilenumbruch. Akzeptiert eine beliebige Anzahl von Werten,
die `Display` implementieren.

```verum
print("hello");                     // hello
print("x =", x, "y =", y);          // x = 3 y = 4
print(f"value: {x}");               // value: 3   (Formatzeichenkette)
```

`print` ist eine **eingebaute Funktion** — Funktionen, die sie aufrufen,
benötigen **keine** `using [...]`-Klausel. Die Standardausgabe gehört zu
einer kleinen Menge eingebauter Wirkungen (`print`, `eprint`, `println`,
`assert`, `panic`, `unreachable`, `todo`, `unimplemented`), die den
Benutzer-Kontextmechanismus umgehen. Vom Benutzer deklarierte Kontexte
(Logger, Database, Clock, ...) erfordern weiterhin ihre explizite
`using [...]`-Deklaration.

### `eprint` {#eprint}

```verum
fn eprint(args: ...Display);
```

Identisch zu `print`, schreibt jedoch in die Standardfehlerausgabe.

```verum
eprint(f"Error: could not open {path}");
```

## Zusicherungen (Assertions) {#assertions}

Zusicherungen sind Laufzeitprüfungen, die im Fehlerfall `panic` aufrufen.
Unter `@verify(static)` oder `@verify(formal)` prüft die SMT-Engine sie
zudem zur Compile-Zeit — eine fehlschlagende Zusicherung mit einem
beweisbaren Gegenbeispiel ist ein Kompilierungsfehler.

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, message: Text);
```

Löst eine Panik aus, sofern `condition` nicht `true` ist.

```verum
assert(x > 0);
assert(list.len() > 0, "list must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T);
fn assert_ne<T: Eq + Debug>(left: T, right: T);
```

Beide Zusicherungen werten zuerst den linken Operanden und dann den rechten
Operanden jeweils genau einmal aus. Sie verwenden dieselbe Gleichheitsoperation
wie `left == right`. `assert_eq` schlägt fehl, wenn die Operanden
unterschiedlich sind. `assert_ne` schlägt fehl, wenn sie gleich sind.
Übergeben Sie ein String-Literal als drittes Argument, um die fehlgeschlagene
Erwartung zu benennen. Bei zwei Argumenten lautet die Fehlermeldung
entsprechend `assertion failed: left != right` bzw.
`assertion failed: left == right`.

```verum
assert_eq(result, expected);
assert_ne(connection_id, 0);
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, message: Text);
```

Identisch zu `assert`, wird jedoch **in Release-Builds weggelassen**
(`verum build --release`). Für teure Invarianten in heißen Pfaden verwenden.

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

## Kontrollfluss {#control-flow}

Diese Funktionen geben den **Never-Typ** (`!`) zurück. Der Compiler
behandelt ihre Aufrufer als divergierend — nachfolgender Code im
Gültigkeitsbereich ist nicht mehr erreichbar.

### `panic` {#panic}

```verum
fn panic(message: Text) -> !;
fn panic(args: ...Display) -> !;
```

Beendet den aktuellen Task oder Prozess mit einer Fehlermeldung. In einem
Thread wird (sofern Unwinding aktiviert ist) aufgerollt und an die Nursery
weitergeleitet; in `#[no_std]` wird abgebrochen.

```verum
panic(f"unexpected state {state}");
panic("not implemented for tagged variant");
```

### `unreachable` {#unreachable}

```verum
fn unreachable() -> !;
fn unreachable(message: Text) -> !;
```

Löst eine Panik mit der Meldung „unreachable code reached“ aus. Zu verwenden
in `match`-Zweigen, die die Eingabe erschöpfend abdecken, dem Compiler gegenüber
aber nicht als erschöpfend bewiesen werden können, oder an Stellen, deren
Nichtausführung durch Invarianten garantiert ist.

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented() -> !;
fn unimplemented(reason: Text) -> !;
```

Löst eine Panik mit „not yet implemented“ aus. Semantisch äquivalent zu
`todo()`; verwenden Sie `unimplemented`, wenn Sie beabsichtigen, den Rumpf
unimplementiert zu lassen (z. B. ein Schnittstellen-Stub, den der Benutzer
ausfüllen muss).

### `todo` {#todo}

```verum
fn todo() -> !;
fn todo(note: Text) -> !;
```

Löst eine Panik mit „todo“ aus. Während der Entwicklung verwenden, um
Platzhalter zu hinterlassen. Das Werkzeug `verum lint` meldet `todo()`-Aufrufe
als Warnungen.

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

## Asynchrone Primitive {#async-primitives}

Alle asynchronen eingebauten Funktionen erfordern einen asynchronen
Laufzeitkontext; siehe [Asynchrone Nebenläufigkeit](/de/docs/language/async-concurrency).

### `join` {#join}

```verum
async fn join<A, B>(a: Future<A>, b: Future<B>) -> (A, B);
async fn join<A, B, C>(a: Future<A>, b: Future<B>, c: Future<C>) -> (A, B, C);
// … bis zu 8-stellig
```

Führt alle Futures nebenläufig aus. Gibt deren Ergebnisse als Tupel zurück,
sobald alle abgeschlossen sind. Wenn ein Future eine Panik auslöst, werden
die übrigen abgebrochen und die Panik erneut ausgelöst.

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(fetch_header(), fetch_body(), fetch_footer()).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E>(
    a: Future<Result<A, E>>,
    b: Future<Result<B, E>>,
) -> Result<(A, B), E>;
// … bis zu 8-stellig
```

Wie `join`, bricht jedoch beim ersten `Err` kurzschließend ab. Alle
Tupelelemente müssen denselben Fehlertyp besitzen.

```verum
let (rows, meta) = try_join(db.rows(), db.meta()).await?;
```

### `join_all` {#joinall}

```verum
async fn join_all<T>(futures: List<Future<T>>) -> List<T>;
```

Führt eine variable Anzahl von Futures mit identischem Ergebnistyp aus.
Gibt alle Ergebnisse als `List<T>` zurück. Jede Panik wird weitergereicht.

### `select_any` {#selectany}

```verum
async fn select_any<T>(futures: List<Future<T>>) -> (T, Int, List<Future<T>>);
```

Wird abgeschlossen, sobald das **erste** Future abgeschlossen ist. Gibt
das Ergebnis, den Index des siegreichen Futures sowie die verbleibenden
(nicht gepollten) Futures zurück.

```verum
let (winner, idx, rest) = select_any([fast, medium, slow]).await;
print(f"task {idx} won with {winner}");
// `rest` ist noch aktiv — verwerfen oder erneut erwarten.
```

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> Future<T>;
```

Verpackt einen synchronen Wert in ein `Future<T>`, das sofort bereit ist.
Nützlich für Stubs und Kontrollfluss, der ein Future erwartet.

```verum
let fut: Future<Int> = ready(42);
let x = fut.await;      // 42
```

### `pin` {#pin}

```verum
fn pin<T>(value: T) -> Pin<T>;
```

Fixiert einen Wert an seiner aktuellen Speicheradresse, sodass
selbstreferenzielle Futures sicher gepollt werden können. Die meisten
Benutzer begegnen `pin` nur durch die `async`-Expansion — eine manuelle
Verwendung ist selten nötig.

## Zeit- und System-Intrinsics {#time-system-intrinsics}

Aus `core.intrinsics.runtime.time` — automatisch in jedem Cog eingebunden.
Dies sind direkte Wrapper über OS-Uhren; die Kosten betragen einen
Syscall oder einen einzelnen Aufruf von `mach_absolute_time` bzw.
`QueryPerformanceCounter` auf der jeweiligen Plattform.

### `monotonic_nanos` {#monotonicnanos}

```verum
fn monotonic_nanos() -> UInt64
```

Nanosekunden seit einem opaken, monoton steigenden Referenzpunkt
(Kernel-Boot unter Linux; `mach_absolute_time` unter macOS). Der
zurückgegebene Wert hat keine Unix-Epochen-Bedeutung — verwenden Sie ihn
ausschließlich für *Differenzen*.

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

Immun gegenüber Anpassungen der Systemuhrzeit (NTP-Sprünge, Sommerzeit,
manuelle Umstellung). Die einzig richtige Wahl für Benchmarking, Timeouts
und Ratenbegrenzung.

### `realtime_nanos` {#realtimenanos}

```verum
fn realtime_nanos() -> UInt64
```

Nanosekunden seit der Unix-Epoche (1970-01-01T00:00:00Z UTC). Für
Zeitstempel und Logs verwenden; **nicht** zur Intervallmessung — die
Uhr kann rückwärts springen.

### `realtime_secs` {#realtimesecs}

```verum
fn realtime_secs() -> Int64
```

Ganze Sekunden seit der Unix-Epoche. Es gelten dieselben Einschränkungen
wie bei `realtime_nanos`.

### `num_cpus` {#numcpus}

```verum
fn num_cpus() -> Int
```

Anzahl logischer CPUs aus Sicht des Kernels. Zur Dimensionierung von
Thread-Pools oder zur Aufteilung von Arbeitswarteschlangen verwenden.
Entspricht dem Wert, den der Async-Scheduler bei `async_worker_threads = 0`
automatisch wählt.

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
fn sleep_ms(ms: Int);
fn sleep_ns(ns: Int);
```

Blockiert den aktuellen Thread (oder Task beim Aufruf aus einer `async`-fn)
mindestens für die angegebene Dauer. Die Präzision ist OS-abhängig — unter
Linux wird `sleep_ns` auf `nanosleep` abgebildet; unter macOS auf
`mach_wait_until`.

In asynchronem Code sparsam einsetzen — bevorzugen Sie abbrechbare
Wartezeiten der Async-Laufzeit (`time.sleep(...).await`).

## Formatzeichenketten (`f"..."`) {#format-strings-f}

Keine Funktion, aber eng mit `print` verknüpft. `f"..."` ist ein Literal,
dessen `{expr}`-Ersetzungen typgeprüft werden. Siehe
[Tagged Literals](/de/docs/language/tagged-literals) für die Grammatik.

Formatspezifikationen verwenden den Doppelpunkt als Trennzeichen:

```verum
f"{value:04}"                 // mit Nullen auf Breite 4 auffüllen
f"{price:.2}"                 // 2 Nachkommastellen
f"{p:>10}"                    // rechtsbündig, Breite 10
f"{msg:^.20}"                 // zentrieren, auf 20 kürzen
f"{bytes:#x}"                 // hexadezimal mit 0x-Präfix
f"{value:?}"                  // Debug-Darstellung
```

Minisprache für Formatspezifikationen:

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

## Was *keine* eingebaute Funktion ist {#what-is-not-a-built-in}

Einige Dinge sehen wie eingebaute Funktionen aus, sind jedoch Konstrukte
der Standardbibliothek oder der Grammatik:

- `select { … }` — ein Ausdruck, kein Aufruf. Siehe
  [Asynchrone Nebenläufigkeit](/de/docs/language/async-concurrency).
- `nursery { … }` — ein Ausdruck mit Optionen und Handlern.
- `format` — keine solche Funktion; verwenden Sie `f"..."`.
- `matches!` — Verum verwendet den `is`-Operator: `value is Some(x)`.
- `vec!` / `list!` / `hashmap!` — verwenden Sie Literalsyntax
  (`[1, 2]`, `{k: v, ...}`) oder Konstruktoren (`Set.from(...)`,
  `Map.from(...)`).

## Siehe auch {#see-also}

- **[Metafunktionen](/de/docs/reference/meta-functions)** — die
  Compile-Zeit-Gegenstücke mit `@`-Präfix (`@const`, `@cfg`, `@stringify`).
- **[Asynchrone Nebenläufigkeit](/de/docs/language/async-concurrency)** — `select`,
  `nursery`, `spawn`.
- **[Tagged Literals](/de/docs/language/tagged-literals)** — `f"..."`.
