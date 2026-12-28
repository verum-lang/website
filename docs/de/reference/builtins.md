---
sidebar_position: 8
title: Eingebaute Funktionen
description: Autoritatives Verzeichnis der vom Compiler bereitgestellten eingebauten Funktionen, primitiven Typen und makrolosen Sprachkonstrukte von Verum.
locale: "de"
canonicalId: "reference/builtins"
canonicalSha256: "93fdbcac0826f541"
slug: "/de/docs/reference/builtins"
---

# Eingebaute Funktionen {#built-in-functions}

Verum kennt **keine Makros mit `!`-Suffix**. Alltägliche Operationen wie `print`,
`assert`, `panic` und `join` werden mit gewöhnlicher Funktionsaufruf-Syntax
verwendet, String-Interpolation nutzt `f"..."`-Literale, Mustertests verwenden
den `is`-Operator und Compile-Zeit-Metaprogrammierung verwendet das `@`-Präfix
(`@cfg`, `@const`, `@derive`, `@stringify`, `@concat`).

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}");
    assert(version > 0, "version must be positive");
    assert_eq(version + 1, 2);
}
```

Grammatikreferenz (`grammar/verum.ebnf`, §2.20):

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

---

## E/A {#i-o}

### `print` {#print}

```verum
fn print<T: Display>(value: T);
```

Formatiert `value` und schreibt es gefolgt von einem Zeilenumbruch in die
Standardausgabe. Verwenden Sie ein `f"..."`-Formatliteral, wenn Sie mehrere
Werte oder formatierte Felder ausgeben möchten:

```verum
print("hello");                     // hello
print(42);                          // 42
print(f"x = {x}, y = {y}");         // x = 3, y = 4
```

`print` ist eine eingebaute Compilerfunktion mit der Compile-Zeit-**Berechnungseigenschaft**
`IO` (sodass ein Aufruf innerhalb einer `pure fn` zur Compile-Zeit abgelehnt
wird). Sie erfordert **keine** `using [...]`-Laufzeitkontextklausel —
benutzerdefinierte Laufzeitkontexte (`Logger`, `Database`, `Clock`, …) bleiben
explizit über `using [...]` und `provide`.

### `eprint` {#eprint}

```verum
fn eprint<T: Display>(value: T);
```

Schreibt `value` in die Standardfehlerausgabe. Wie `print` trägt es die
Berechnungseigenschaft `IO` und erfordert keine `using [...]`-Kontextklausel.

```verum
eprint(f"Error: could not open {path}");
```

Für Stream-Handles auf niedrigerer Ebene (`stdout()`, `stderr()`, `stdin()`,
`read_line()`) binden Sie `core.io.stdio` mit `mount` ein.

### `dbg` {#dbg}

```verum
public fn dbg<T: Debug>(value: T) -> T;
```

Formatiert `value` mithilfe seiner `Debug`-Implementierung, schreibt es gefolgt
von einem Zeilenumbruch in die Standardfehlerausgabe und gibt `value`
unverändert zurück, sodass der Aufruf direkt in einen Ausdruck eingefügt werden
kann. Exportiert aus `core.base.panic` und in `core.prelude` enthalten.

```verum
let total = dbg(a + b) * 2;
```

---

## Zusicherungen {#assertions}

Zusicherungen (Assertions) prüfen Invarianten zur Laufzeit und rufen bei einem
Fehlschlag `panic` auf. Unter `@verify(static)` oder `@verify(formal)` prüft
der Verifizierer sie außerdem statisch, sodass ein beweisbares Gegenbeispiel
bereits zur Compile-Zeit abgefangen wird.

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, msg: Text = "assertion failed");
```

Löst eine Panic aus, sofern `condition` nicht `true` ist.

```verum
assert(x > 0);
assert(items.len() > 0, "items must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left != right");
fn assert_ne<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left == right");
```

Beide Zusicherungen werten zuerst `left` und dann `right` jeweils einmal aus
und verwenden denselben Gleichheitsvergleich wie `left == right`. `assert_eq`
löst eine Panic aus, wenn sich beide unterscheiden; `assert_ne` löst eine Panic
aus, wenn sie als gleich verglichen werden. Übergeben Sie ein drittes
`Text`-Argument, um die Standardfehlermeldung zu überschreiben.

```verum
assert_eq(total, expected);
assert_ne(connection_id, 0, "connection ID must be non-zero");
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, msg: Text = "debug assertion failed");
```

Identisch mit `assert` in Debug-Builds und **vollständig eliminiert in
Release-Builds** (`verum build --release`) — die Bedingung selbst wird nicht
ausgewertet, wenn Debug-Zusicherungen deaktiviert sind. Verwenden Sie diese
Funktion für aufwändige Invariantenprüfungen in heißen Ausführungspfaden.

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

Das Modul `core.base.panic` (re-exportiert in `core.prelude`) stellt außerdem
`debug_assert_eq`, `debug_assert_ne`, `assert_some`, `assert_none`,
`assert_ok`, `assert_err`, `assert_approx_eq`, `assert_between`,
`assert_is_sorted`, `assert_contains`, `assert_panics`, `catch_unwind`,
`catch_unwind_async`, `resume_unwind` und `unsafe fn unreachable_unchecked` bereit.

### `static_assert` {#staticassert}

```verum
fn static_assert(condition: Bool);
fn static_assert(condition: Bool, msg: Text);
```

Wertet `condition` zur Compile-Zeit aus (Falten von Literalen, Arithmetik,
Vergleichen, `offset_of(T, field)` und Typeigenschaften wie `T.size`,
`T.alignment` und `T.stride`). Erzeugt bei Erfolg keinen Laufzeitcode und
schlägt bei der Kompilierung fehl, wenn die Bedingung `false` ist oder zur
Compile-Zeit nicht gefaltet werden kann.

```verum
static_assert(Int.size == 8, "Int must be 64-bit");
```

---

## Kontrollfluss {#control-flow}

Eingebaute Kontrollflussfunktionen geben den **Never-Typ** (`!`) zurück und
tragen die Berechnungseigenschaft `Divergent`. Der Compiler behandelt jeden auf
einen solchen Aufruf folgenden Code als unerreichbar.

### `panic` {#panic}

```verum
fn panic(msg: Text) -> !;
```

Beendet die aktuelle Task oder den aktuellen Prozess mit einer Fehlermeldung
(bei Bedarf über `f"..."` formatiert). In einer gehosteten Laufzeitumgebung mit
aktiviertem Unwinding propagieren Panics bis zur umschließenden `nursery`- oder
`catch_unwind`-Grenze; in Bare-Metal-Konfigurationen (`@cfg(runtime = "embedded")`
oder `@cfg(runtime = "no_runtime")`) ruft `panic` den eingebetteten
Panic-Handler auf oder bricht die Ausführung ab.

```verum
panic(f"unexpected state: {state}");
panic("invariant violated");
```

### `unreachable` {#unreachable}

```verum
fn unreachable(msg: Text = "entered unreachable code") -> !;
```

Markiert einen Zweig, dessen Ausführung durch Programminvarianten ausgeschlossen
ist, und löst eine Panic aus, falls er zur Laufzeit doch erreicht wird.

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented(msg: Text = "not implemented") -> !;
```

Löst eine Panic mit `"not implemented"` (oder der angegebenen Meldung) aus.
Verwenden Sie dies für Protokoll- oder Schnittstellen-Stubs, die absichtlich
unimplementiert bleiben.

### `todo` {#todo}

```verum
fn todo(msg: Text = "not yet implemented") -> !;
```

Löst eine Panic mit der Standardmeldung `"not yet implemented"` (oder der
angegebenen Meldung) aus. Verwenden Sie dies als Platzhalter für einen
unfertigen Zweig während der Entwicklung; `verum lint` kennzeichnet
verbleibende `todo()`-Aufrufe.

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

---

## Asynchrone Primitive {#async-primitives}

Asynchrone Kombinatoren erfordern einen asynchronen Ausführungskontext; siehe
[Asynchronität & Nebenläufigkeit](/de/docs/language/async-concurrency). Die
Grammatik definiert sechs eingebaute asynchrone Namen (`join`, `try_join`,
`join_all`, `select_any`, `ready`, `pin`), die vom Compiler sowie von
`core.async` / `core.base.memory` bereitgestellt werden.

### `join` {#join}

```verum
async fn join<A, B, FA: Future<Output = A>, FB: Future<Output = B>>(
    fut_a: FA,
    fut_b: FB,
) -> (A, B);
// Eingebaute Compilerfunktion unterstützt 2+ Futures; core.async exportiert außerdem join3, join4, join_all (join5 befindet sich in core.async.select).
```

`join(...)` ist eine vom Compiler behandelte **variadische** eingebaute Funktion:
Sie akzeptiert zwei oder mehr Futures, pollt alle nebenläufig und löst sich zu
einem Tupel ihrer Ergebnisse mit passender Stelligkeit auf, sobald jedes Future
abgeschlossen ist (im Unterschied zu den Hilfsfunktionen fester Stelligkeit
`join3` und `join4`, die von `core.async` re-exportiert werden, sowie `join5` in
`core.async.select`).

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(
        fetch_header(),
        fetch_body(),
        fetch_footer(),
    ).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E,
    FA: Future<Output = Result<A, E>>,
    FB: Future<Output = Result<B, E>>>(
    fut_a: FA,
    fut_b: FB,
) -> Result<(A, B), E>;
```

Wie `join`, bricht jedoch beim ersten `Result.Err` vorzeitig ab.
`core.async.select` stellt außerdem `try_join3` und `try_join_all` bereit.

```verum
type QueryHandle is protocol {
    async fn rows(&self) -> Result<Int, Text>;
    async fn meta(&self) -> Result<Text, Text>;
};

async fn load_summary(db: &QueryHandle) -> Result<(Int, Text), Text> {
    let (rows, meta) = try_join(db.rows(), db.meta()).await?;
    Result.Ok((rows, meta))
}
```

### `join_all` {#joinall}

```verum
async fn join_all<T, F: Future<Output = T>>(futures: List<F>) -> List<T>;
```

Führt eine dynamische Liste homogener Futures nebenläufig aus und gibt deren
Ergebnisse in Eingabereihenfolge als `List<T>` zurück.

### `select_any` / `select_all` {#selectany-selectall}

In der Grammatik reserviert `select_any` den Aufrufnamen für dynamische
Wettläufe (Races); in `core.async` wird das dynamische Warten auf das erste
abgeschlossene Future einer Liste durch `select_all` bereitgestellt (neben
`select_either` und `race` für zwei Futures sowie dem eingebauten
`select { ... }`-Ausdruck für heterogene Zweige):

```verum
mount core.async.select.{select_all, SelectAllResult, SelectError};

async fn first_response<T, F: Future<Output = T>>(
    futures: List<F>,
) -> Result<SelectAllResult<T, F>, SelectError> {
    select_all(futures).await
}
```

`SelectAllResult<T, F>` liefert `{ value, index, remaining }`, wobei
`remaining` die unvollendeten Futures enthält. Eine leere Liste
ergibt `Result.Err(SelectError.EmptyInput)`.

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> ReadyFuture<T>;
```

Verpackt einen synchronen Wert in ein `Future<Output = T>`, das sich beim
ersten Poll sofort auflöst (exportiert aus `core.async`).

```verum
mount core.async.ready;

let x = ready(42).await;      // 42
```

### `pin` / `Pin<T>` {#pin-pin}

```verum
// Prelude-Typ in core.base.memory:
public type affine Pin<T> is { storage: Heap<T> };
// Pin.new(value: T) -> Pin<T>
```

Fixiert einen Wert an einer stabilen Speicheradresse, sodass
selbstreferenzielle Futures und Generatoren sicher gepollt werden können.
`Pin<T>` befindet sich in `core.base.memory` (enthalten in `core.prelude`);
erstellen Sie einen fixierten Wert mit `Pin.new(value)`.

---


## Primitive Typen und Prelude {#primitive-types-and-prelude}

### Primitive Typen der Grammatik {#grammar-primitive-types}

Die Grammatik (`grammar/verum.ebnf`) und der Parser definieren die folgenden
eingebauten Typen direkt:

| Typ | Bedeutung |
|---|---|
| `Int` | Standardmäßige vorzeichenbehaftete 64-Bit-Ganzzahl (`Int64`). |
| `Float` | Standardmäßige 64-Bit-IEEE-754-Gleitkommazahl (`Float64`). |
| `Bool` | Wahrheitswert (`true` / `false`). |
| `Char` | Unicode-Skalarwert (`'a'`, `'λ'`). |
| `Text` | Besessener UTF-8-semantischer Texttyp. |
| `()` | Unit-Typ (einziger Wert `()`). |
| `!` | Never- / Bottom-Typ (divergierende Ausdrücke; Subtyp aller Typen). |
| `unknown` | Top-Typ (Supertyp aller Typen; erfordert Eingrenzung über `is` oder `match`). |
| `Interval` | Kubischer Intervalltyp mit den Endpunkten `i0` und `i1`. |
| `Prop` | Universum beweisirrelevanter Propositionen (`Prop : Type(1)`). |

### Numerische Typen fester Breite (`core.base.primitives`) {#fixed-width-numeric-types-core-base-primitives}

Zusätzlich zu `Int` und `Float` stellt `core.base.primitives` (enthalten in
`core.prelude`) Ganzzahl- und Gleitkommatypen mit expliziter Bitbreite bereit:

- **Vorzeichenbehaftete Ganzzahlen**: `Int8`, `Int16`, `Int32`, `Int64`, `Int128`, `ISize`
- **Vorzeichenlose Ganzzahlen**: `UInt8` (Alias `Byte`), `UInt16`, `UInt32`,
  `UInt64`, `UInt128`, `USize`
- **IEEE-754-Gleitkommazahlen**: `Float32`, `Float64`

### Kuratierte Prelude (`core.prelude` in `core/mod.vr`) {#curated-prelude-core-prelude-in-core-mod-vr}

Jedes Verum-Modul bindet automatisch `core.prelude` ein, das ausschließlich
Namen enthält, auf die die Sprache selbst angewiesen ist:

- **Kernträgertypen**: `Maybe<T>` (`Some`, `None`), `Result<T, E>` (`Ok`, `Err`),
  `Ordering` (`Less`, `Equal`, `Greater`), `Error`
- **Semantische Kollektionen & Text**: `Text`, `List<T>`, `Map<K, V>`, `Set<T>`
- **Speicher & Zellen**: `Heap<T>`, `Shared<T>`, `Pin<T>`, `Cell<T>`, `RefCell<T>`,
  `drop`
- **Kernprotokolle & Iteration**: `Eq`, `PartialEq`, `Ord`, `PartialOrd`,
  `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Hash`, `Send`, `Sync`,
  `Unpin`, `Iterator`, `IntoIterator`, `Range`, `RangeInclusive`, `range`,
  `range_inclusive`
- **Panic- & Zusicherungshelfer**: `panic`, `abort`, `exit`, `assert`,
  `assert_eq`, `assert_ne`, `debug_assert`, `debug_assert_eq`,
  `debug_assert_ne`, `unreachable`, `unimplemented`, `todo`, `dbg`

Alles Weitere — Dateisystem-E/A, Synchronisationsprimitive, Mathematik,
Netzwerk, Zeit und Standardkontexte — wird explizit über `mount` eingebunden.

---

## Zeit- & System-Intrinsics {#time-system-intrinsics}

Deklariert in `core.intrinsics.runtime.time` (und re-exportiert von
`core.intrinsics`). Binden Sie sie bei Bedarf explizit über `mount` ein:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos, realtime_nanos, realtime_secs,
    num_cpus, sleep_ms, sleep_ns,
};
```

Diese werden direkt auf Betriebssystem-Taktprimitive ohne libc-Abhängigkeiten
abgebildet: unter Linux (VDSO `clock_gettime`), macOS (`libSystem`
`mach_absolute_time` / `gettimeofday`) und Windows (`kernel32`
`QueryPerformanceCounter` / `GetSystemTimeAsFileTime`).

### `monotonic_nanos` {#monotonicnanos}

```verum
public fn monotonic_nanos() -> UInt64;
```

Nanosekunden einer opaken, monoton steigenden Uhr. Nur für
Zeitdifferenzmessungen verwenden — immun gegen Wanduhr-Anpassungen
(NTP-Sprünge, Sommerzeitumstellung):

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

### `realtime_nanos` {#realtimenanos}

```verum
public fn realtime_nanos() -> UInt64;
```

Nanosekunden seit der Unix-Epoche (`1970-01-01T00:00:00Z` UTC). Für
Zeitstempel und Protokolle verwenden; nicht zur Messung von Intervallen
einsetzen, da die Systemuhr rückwärts springen kann.

### `realtime_secs` {#realtimesecs}

```verum
public fn realtime_secs() -> Int64;
```

Ganze Sekunden seit der Unix-Epoche. Es gelten dieselben Einschränkungen wie
bei `realtime_nanos`.

### `num_cpus` {#numcpus}

```verum
public fn num_cpus() -> Int;
```

Anzahl der vom Betriebssystem gemeldeten logischen CPUs. Nützlich zur
Dimensionierung von Worker-Pools.

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
public fn sleep_ms(ms: UInt64);
public fn sleep_ns(ns: UInt64);
```

Blockiert den aktuellen OS-Thread mindestens für die angegebene Dauer.
Innerhalb von `async`-Funktionen sollten abbrechbare Timer aus
`core.async.timer` (`sleep_ms(...).await` / `sleep(...).await`) bevorzugt
werden, damit der Executor-Thread nicht blockiert wird.

---

## Format-Strings (`f"..."`) {#format-strings-f}

Verum bietet erstklassige Formatliterale `f"..."` (und mehrzeilige Rohliterale
`f"""..."""`), deren `{expr}`-Interpolationen direkt geparst und typgeprüft
werden. Die vollständige Literalsyntax finden Sie unter
[Getaggte Literale](/de/docs/language/tagged-literals).

Formatspezifikationen folgen auf einen Doppelpunkt innerhalb von `{...}`:

```verum
f"{value:04}"                 // mit Nullen auf Breite 4 auffüllen
f"{price:.2}"                 // 2 Nachkommastellen
f"{p:>10}"                    // rechtsbündig, Breite 10
f"{msg:^.20}"                 // zentriert, auf 20 Zeichen kürzen
f"{bytes:#x}"                 // hexadezimal mit 0x-Präfix
f"{value:?}"                  // Debug-Darstellung
```

Formatspezifikations-Minisprache:

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

---

## Makrolose Sprachkonstrukte {#macro-less-language-constructs}

Mehrere Konstrukte, die in anderen Sprachen Makros sind, sind in Verum
native Grammatikformen oder Kompilierzeit-Funktionen mit `@`-Präfix:

| Bedarf | Verum-Syntax | Art |
|---|---|---|
| Formatierter String | `f"x = {x}, y = {y}"` | Format-String-Literal |
| Musterprädikat | `value is Some(x)` | `is`-Vergleichsausdruck |
| Asynchrones Multiplexing | `select { a = f1.await => ..., b = f2.await => ... }` | `select`-Ausdruck |
| Strukturierte Nebenläufigkeit | `nursery { spawn task_a(); spawn task_b(); }` | `nursery`-Ausdruck |
| Array- / Kollektionsliterale | `[1, 2, 3]`, `[0; 100]`, `{k: v}`, `Set.from(...)`, `Map.from(...)` | Literale & Konstruktoren |
| Kompilierzeit-Metafunktionen | `@const(...)`, `@cfg(...)`, `@stringify(...)`, `@concat(...)`, `@file`, `@line` | `@`-Präfix-Metafunktionen (`verum_ast::meta_fn::REGISTRY`) |
| Kompilierzeit-Layout- & Identitätseigenschaften | `T.size`, `T.alignment`, `T.stride`, `T.bits`, `T.id`, `T.name`, `T.min`, `T.max` | Typeigenschaften |

`@name(...)`-Aufrufe in Ausdrucksposition werden gegen
`verum_ast::meta_fn::REGISTRY` (sowie den offenen Namensraum `@builtin_*`)
validiert. Reservierte Reflexionsnamen mit `Status::Unimplemented` (wie
`@type_name`, `@type_fields`, `@type_of` und `@size_of`) werden mit `E0442`
abgelehnt, statt stillschweigend `nil` zurückzugeben; verwenden Sie
stattdessen Typeigenschaften (`T.name`, `T.size`, `T.alignment`, `T.id`).

---

## Siehe auch {#see-also}

- **[Metafunktionen](/de/docs/reference/meta-functions)** — die
  Kompilierzeit-Gegenstücke mit `@`-Präfix (`@const`, `@cfg`, `@stringify`,
  `@concat`, `@file`, `@line`) sowie die vollständige Statustabelle aus
  `meta_fn::REGISTRY`.
- **[Asynchronität & Nebenläufigkeit](/de/docs/language/async-concurrency)** —
  `select`, `nursery`, `spawn` und `core.async`.
- **[Getaggte Literale](/de/docs/language/tagged-literals)** — `f"..."` und
  getaggte Literale (`json#"..."`, `sql#"..."`, `rx#"..."`).
- **[Grammatik (EBNF)](/de/docs/reference/grammar-ebnf)** — vollständige
  Syntaxspezifikation.
