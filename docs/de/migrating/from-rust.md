---
sidebar_position: 1
title: Von Rust
description: "Konzept-für-Konzept-Zuordnung für Rust-Entwickler, die zu Verum wechseln."
locale: "de"
canonicalId: "migrating/from-rust"
canonicalSha256: "454af4de3c83c604"
slug: "/de/docs/migrating/from-rust"
---

# Migration von Rust {#migrating-from-rust}

Rust-Entwicklern wird Verum vertraut vorkommen. Die folgende
Gesamtübersicht hilft Ihnen, schnell Code zu schreiben; Feinheiten sind
mit **Unterschiede** gekennzeichnet.

:::tip{title="Die ersten 5 Compilerfehler, auf die Rust-Entwickler stoßen"}
1. **String-Literal zu `&Text` (`E400`):** `"hello"` hat den besessenen Typ `Text`; übergeben Sie `&"hello"`, wo eine Funktion `&Text` erwartet.
2. **Rust-Makros mit `!`:** Es gibt keine `!`-Makrosyntax — schreiben Sie `print(...)`, `assert(...)`, `assert_eq(a, b)`, `panic(...)`, `f"x={x}"` und `@derive(...)`.
3. **Reservierte / nicht bindbare kurze Wörter (`E071`):** `view`, `checked`, `match`, `is`, `ref`, `move` können nicht als Variablennamen verwendet werden.
4. **Pfade verwenden `.` statt `::`:** Schreiben Sie `Maybe.Some(x)`, `Result.Ok(v)`, `mount core.base.env;` (niemals `::` in Verum-Quelltext).
5. **Verträge schlagen unter `verum check` nicht fehl:** `verum check` prüft nur Typen; führen Sie `verum verify` aus, um den SMT-Solver für `requires`/`ensures`/Verfeinerungen aufzurufen.
:::

## Schnellstart {#quick-start}

Führen Sie dieses kompakte Beispiel aus, um Verums direkte Entsprechungen zu Rusts `struct`, `impl`, `Vec`, `String` und `Option` kennenzulernen:

```verum
/// Idiomatic Verum side-by-side with Rust habits: `type ... is`, `List`, `Text`, `Maybe`, `implement`.
type Metric is {
    name: Text,
    samples: List<Int>,
};

implement Metric {
    fn total(&self) -> Int {
        let mut acc = 0;
        for v in &self.samples {
            acc = acc + *v;
        }
        acc
    }

    fn first(&self) -> Maybe<Int> {
        if self.samples.is_empty() { Maybe.None } else { Maybe.Some(self.samples[0]) }
    }
}

fn main() {
    let m = Metric { name: "latency_ms", samples: [12, 18, 15] };
    assert_eq(m.total(), 45);
    assert_eq(m.first(), Maybe.Some(12));
    print(f"{m.name}: total={m.total()}");
}
```

## Kurzreferenz {#quick-reference}

| Rust | Verum |
|---|---|
| `struct Foo { x: i32 }` | `type Foo is { x: Int };` |
| `enum Foo { A, B(i32) }` | `type Foo is A \| B(Int);` |
| `trait Foo { ... }` | `type Foo is protocol { ... };` |
| `impl Foo for Bar { ... }` | `implement Foo for Bar { ... }` |
| `impl Bar { fn new() -> Self { ... } }` | `implement Bar { fn new() -> Bar { ... } }` |
| `fn foo() -> Option<i32>` | `fn foo() -> Maybe<Int>` |
| `Option<T>::Some(x)`, `None` | `Maybe.Some(x)`, `Maybe.None` |
| `Result<T, E>` | `Result<T, E>` (identisch) |
| `Box<T>` | `Heap<T>` |
| `Arc<T>` | `Shared<T>` |
| `Rc<T>` | `Shared<T>` (atomar referenzgezählt; kein separates nicht-atomares `Rc`) |
| `Vec<T>` | `List<T>` |
| `String`, `&str` | `Text`, `&Text` |
| `HashMap<K, V>` | `Map<K, V>` |
| `HashSet<T>` | `Set<T>` |
| `BTreeMap<K, V>` | `BTreeMap<K, V>` |
| `VecDeque<T>` | `Deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>` |
| `#[derive(Clone)]` | `@derive(Clone)` |
| `#[cfg(feature = "x")]` | `@cfg(feature = "x")` |
| `#[inline]`, `#[cold]` | `@inline`, `@cold` |
| `println!("{x}")` | `print(f"{x}")` — Funktion + Formatliteral |
| `format!("x = {}", x)` | `f"x = {x}"` — Literal, kein Makro |
| `panic!("msg")` | `panic("msg")` |
| `assert!(cond)` | `assert(cond)` |
| `assert_eq!(a, b)` | `assert_eq(a, b)` |
| `matches!(x, P)` | `x is P` — Operator, kein Makro |
| `vec![1, 2, 3]` | `[1, 2, 3]` |
| `let _ = expr;` | `let _ = expr;` (identisch) |
| `?`-Operator | `?`-Operator (identisch) |
| `async fn f() -> T` | `async fn f() -> T` (identisch) |
| `.await` | `.await` (identisch) |
| `use std::collections::*;` | `mount core.collections.*;` |
| `mod foo;` | `module foo;` (Untermodul; gepunktetes `module a.b;` deklariert den Modulpfad der aktuellen Datei) |
| `pub`, `pub(crate)`, `pub(super)` | `public` (`pub` ist ein akzeptiertes Synonym), `public(cog)`, `public(super)` |
| (kein Äquivalent) | `public(in path)` — auf einen benannten Teilbaum einschränken |
| (kein Äquivalent) | `protected` — durch die Zugriffsprüfung auf das definierende Modul beschränkt |
| `unsafe { ... }` | `unsafe { ... }` (identisch) |
| `&T` | `&T` (aber CBGR-geprüft) |
| `&'a T` | `&T` — CBGR prüft die Dereferenzierung; `'a` wird geparst, aber verworfen |
| (kein Äquivalent) | `&checked T` — nachweislich sichere Referenz ohne Laufzeitkosten |
| (kein Äquivalent) | `&unsafe T` — ungeprüfte Referenz ohne Laufzeitkosten |
| `*const T`, `*mut T` | `*const T`, `*mut T` (identisch) |

Sichtbarkeitsschreibweisen bedeuten keine identischen Rust-Zugriffsregeln.
`public(super)` (`pub(super)`) gewährt nur dem unmittelbar übergeordneten Modul Zugriff.
`internal` unterscheidet sich von `public(cog)` und bleibt auf das
definierende Modul beschränkt; `protected` gewährt durch die Zugriffsprüfung
keinen Zugriff für implementierende Typen oder Untermodule. Auch
die Import- und Projektladepfade für Quellcode unterscheiden sich darin,
wie sie eingeschränkte Deklarationen bewahren. Lesen Sie
[Module → Sichtbarkeit](/de/docs/language/modules#visibility), bevor Sie
sich auf diese Modifikatoren als Importgrenze verlassen.

---

## Ownership & Borrowing {#ownership-borrowing}

Gleiches Kernmodell. Unterschiede:

**Keine Lifetime-Annotationen in Signaturen.** Die Laufzeit-Generationenprüfung
von CBGR (Capability-basierte Generationenreferenzen) übernimmt das, was
Rusts Lifetime-Analyse statisch verfolgt hat. Die Syntax wird weiterhin
akzeptiert — `fn f<'a>(x: &'a T)` wird geparst —, aber eine
Lifetime-Annotation wird verworfen und schränkt nichts ein; sie ist
also kein Notausgang für einen Fall, den CBGR nicht ausdrücken kann.
Verwenden Sie `&checked T`, wenn der Compiler Code zurückweisen soll, der
eine Laufzeitprüfung benötigen würde.

**Drei Referenzstufen.** `&T` ist CBGR-geprüft (< 15 ns Entwurfsbudget,
typischerweise wenige einstellige Nanosekunden pro Dereferenzierung — ein
einziger Cacheline-lokaler Vergleich von Generation und Epoche). Die
Escape-Analyse stuft die meisten `&T` zur Kompilierzeit auf `&checked T`
(ohne Laufzeitkosten) hoch. Verwenden Sie `&checked T` **explizit**, wenn
der Compiler Code zurückweisen soll, der sonst eine Laufzeitprüfung
erzwingen würde. `&unsafe T` ist für FFI und Primitive gedacht.

**Kein „Kampf gegen den Borrow-Checker“.** Das meiste, was ein
Rust-Entwickler wegen Lifetimes umstrukturieren musste, akzeptiert Verum
direkt — zu einem geringen Laufzeitpreis, den die Escape-Analyse oft
vollständig eliminiert.

---

## Enums → Summentypen {#enums-sum-types}

```rust
// Rust
enum Shape {
    Circle { radius: f32 },
    Square { side: f32 },
    Triangle(f32, f32, f32),
}
```

```verum
// Verum
type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

Die Konstruktion lautet `Shape.Circle { radius: 1.0 }` (mit dem Punkt) —
Varianten-Konstruktoren liegen im Namensraum des Typs.

---

## Traits → Protokolle {#traits-protocols}

```rust
// Rust
trait Display {
    fn fmt(&self, f: &mut Formatter) -> fmt::Result;
}
```

```verum
// Verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> FmtResult;
};
```

`trait` → `type ... is protocol`. Assoziierte Typen sind `type Item;`
(identisch). Standardmethoden werden im Protokollrumpf bereitgestellt.

**Protokollerweiterung**:

```verum
type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;
};
```

**Kohärenz**: dieselbe „Orphan-Regel“ wie in Rust — mindestens entweder
das Protokoll oder der Typ sollte zu dem Cog gehören, das die
Implementierung bereitstellt. Überlappende Implementierungen ohne
`@specialize` sind unter der standardmäßigen `strict`-Kohärenz harte
Fehler (`error<E405>`), während nicht überlappende Orphan-Implementierungen
derzeit eine `[coherence]`-Warnung ausgeben, statt die Kompilierung
abzubrechen. Behandeln Sie diese Warnung als einen Fehler, den Sie beheben
sollten (verwenden Sie einen Newtype-Wrapper, wenn Sie fremde Typen und
Protokolle miteinander verbinden).

---

## Fehlerbehandlung {#error-handling}

- `Result<T, E>` — identische API (`map`, `map_err`, `and_then`,
  `or_else`, `unwrap`, `unwrap_or_else`, `?`).
- `Option<T>` → `Maybe<T>` — identische API.
- Fehler-Summentypen im Stil von `thiserror`: implementieren Sie `Display` (und `Debug`)
  explizit für Ihren Summentyp (auf dem regulären Kompilierungspfad expandieren
  eingebaute Derives `Clone`, `Hash`, `PartialEq`, `Eq` sowie `Ord`/`Default`
  für Records; `@derive(Debug, Display, Error)` gibt derzeit `W0507` aus).
- `anyhow::Error`: verwenden Sie `core.base.result.Error` (auch exportiert als
  `core.base.Error` — ein schlanker Catch-all mit `message: Text`)
  sowie Ihre eigenen typisierten Fehler, wo es darauf ankommt.

**`throws(E)`**: für Funktionen, die einen bestimmten Fehlertyp werfen
können — wie in Swift 6. `throw E` im Inneren, `?` zur Weiterleitung.

**`try { } recover { } finally { }`**: strukturierte Fehlerbehandlung.
Wie ein `match`-Block, aber auf Anweisungsebene, mit garantierter
Bereinigung.

---

## Iteratoren {#iterators}

Gleiches Denkmodell. Jede Collection besitzt `.iter()`, `.iter_mut()`,
`.into_iter()`. Alle Kombinatoren (`map`, `filter`, `fold` usw.) sind
vorhanden. Siehe [stdlib → base → Iterator](/de/docs/stdlib/base#iterator-and-adapters).

---

## Makros {#macros}

Kein `!`. Alles nutzt `@`:

```rust
// Rust
println!("hi {x}");
format!("hi {x}");
vec![1, 2, 3];
#[derive(Clone)]
struct Foo { ... }
```

```verum
// Verum
print(f"hi {x}");              // Funktionsaufruf + Formatliteral
let s = f"hi {x}";             // Text über Formatliteral
let xs = [1, 2, 3];            // Listenliteral, überhaupt kein Makro
@derive(Clone)
type Foo is { ... };            // Attribut
```

**Eigene prozedurale Makros schreiben**: `meta fn` + `quote { ... }`.
Siehe [Metaprogrammierung](/de/docs/language/meta/overview).

---

## Async {#async}

- `async fn`, `.await`, `Future<Output = T>` — identisch.
- `tokio::spawn` → `spawn`.
- `tokio::task::JoinHandle` → `JoinHandle<T>`.
- `futures::select!` → `select { ... }` — kein Makro, Schlüsselwort-Ausdruck.
- `tokio::sync::mpsc::channel` → `bounded<T>(capacity)` (oder `channel<T>()` für unbegrenzte Kanäle).
- `tokio::time::sleep` → `sleep(duration).await`.
- `async_scoped` / `tokio_scoped` → integriertes `nursery { ... }` —
  vollständig strukturierte Nebenläufigkeit.
- Kein `Pin<Box<Future>>`-Boxing für async-trait — Protokolle
  unterstützen `async`-Methoden nativ.

---

## No-std / Embedded {#no-std-embedded}

`Verum.toml` (akzeptiert auch `verum.toml`):

```toml
[language]
profile = "systems"          # erlaubt unsafe + Raw-Pointer

[codegen]
tier = "aot"

[runtime]
heap_policy = "adaptive"     # oder verwenden Sie @cfg(runtime = "embedded") im Code
```

Statt `#![no_std]` deklarieren Sie das Profil `systems` und schotten
Code, der einen Allokator benötigt, mit `@cfg(runtime = "embedded")` ab.
Verums Standardbibliothek ist unter `core` vereinheitlicht; wenn die
Embedded-Laufzeitkonfiguration aktiv ist, werden betriebssystemabhängige
Laufzeitschichten weggelassen und Embedded-Code zielt auf Stack- oder
benutzerdefinierten Allokatorspeicher ab.

---

## Unsafe {#unsafe}

`unsafe { ... }`-Blöcke, `unsafe fn`, `extern "C"`-Blöcke — gleiche
Form. Zusätzlich: `&unsafe T` als explizite Referenzstufe (Sie müssen sie
nicht in einen `unsafe`-Block einschließen, um eine zu halten; für die
Dereferenzierung benötigen Sie `unsafe`).

---

## Verifikation — der neue Teil {#verification-the-new-part}

Das ist Verums Daseinsberechtigung. In Rust gibt es dafür kein Äquivalent.

**Verfeinerungstypen**:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Das Typsystem weist Aufrufer zurück, die `b != 0` nicht beweisen können.
Die formale Verifikations-Engine beweist es, wo sie kann; die Flussanalyse engt
Typen über den Kontrollfluss hinweg ein; überall dort, wo der Compiler es nicht
beweisen kann, erhalten Sie eine detaillierte Fehlermeldung mit einem
Gegenbeispiel.

**Verträge (Contracts)**:

```verum
fn sqrt(x: Float { self >= 0.0 }) -> Float
    where ensures result * result == x    // statisch verifiziert
{ ... }
```

Stufenweise vorangehen:
1. Beginnen Sie mit `@verify(runtime)` — Verfeinerungen als Assertions.
2. Fügen Sie Verfeinerungstypen dort hinzu, wo die Invariante zählt.
3. Wechseln Sie zu `@verify(formal)` — die formale Verifikations-Engine beweist die
   Verifikationsverpflichtungen.
4. Eskalieren Sie auf `@verify(thorough)` für verpflichtende Invarianten-, Frame- und Terminierungsprüfungen, auf `@verify(reliable)` für unabhängige Dual-Engine-Kreuzvalidierung oder auf `@verify(certified)` für kernelgeprüfte, exportierbare Beweiszertifikate.

Siehe [Graduelle Verifikation](/de/docs/verification/gradual-verification).

---

## Tooling {#tooling}

| Rust | Verum |
|---|---|
| `cargo new` | `verum new` |
| `cargo build` | `verum build` |
| `cargo run` | `verum run` |
| `cargo test` | `verum test` (zu libtest kompatibler Flag-Satz; siehe unten) |
| `cargo bench` | `verum bench` (Zeitbudget-Sampling, Baselines) |
| `proptest!`-Makro | `@property fn(args)`-Attribut — integriert, kein Crate |
| `cargo-llvm-cov` | `verum test --coverage` (instrumentiert Funktionszähler; Export auf Platte / für `llvm-cov` noch nicht implementiert) |
| `cargo check` | `verum check` |
| `cargo doc` | `verum doc` |
| `cargo fmt` | `verum fmt` |
| `cargo clippy` | `verum lint` |
| `cargo publish` | `verum package publish` |
| `Cargo.toml` | `Verum.toml` (akzeptiert auch `verum.toml`) |
| `Cargo.lock` | `Verum.lock` (akzeptiert auch `verum.lock`) |
| `rustup` | nicht nötig — `verum` ist eine einzige eigenständige Binärdatei |

---

## Tests {#testing}

Verums Testoberfläche ist in die `verum`-Binärdatei integriert — keine
separaten Crates wie `proptest`, `criterion` oder `insta` müssen installiert
werden (`verum test --coverage` fügt zudem eine einfache
Funktionszähler-Instrumentierung hinzu, wobei der Export auf Platte / für
`llvm-cov` noch nicht implementiert ist). Das mentale Modell entspricht
im Wesentlichen libtest, mit nativem Property-Testing:

```rust
// Rust — separate Crates
#[test]
fn add_works() { assert_eq!(1 + 2, 3); }

#[test] #[ignore] fn slow_test() { /* … */ }

#[cfg(test)]
mod tests {
    use proptest::prelude::*;
    proptest! {
        #[test]
        fn add_commutes(a in 0i64.., b in 0i64..) {
            prop_assert_eq!(a + b, b + a);
        }
    }
}
```

```verum
// Verum — integriert
@test
fn add_works() { assert_eq(1 + 2, 3); }

@test
@ignore("slow on CI")
fn slow_test() { /* … */ }

@property
fn add_commutes(a: Int { self >= 0 }, b: Int { self >= 0 }) {
    assert_eq(a + b, b + a);
}
```

Wichtige Unterschiede:

- **Kein `#[cfg(test)]`** — Tests liegen unter `tests/`, niemals inline.
  Die dateibasierte Struktur ersetzt das `mod tests`-Boilerplate.
- **Kein `proptest!`-Block** — `@property` ist ein gewöhnliches Attribut
  an einer gewöhnlichen Funktion. Verfeinerungstypen speisen den
  Generator, wodurch der Großteil des `Strategy`-Boilerplates entfällt.
- **Integrierte Regressionsdatenbank** — fehlschlagende Seeds werden in
  `target/test/pbt-regressions.json` gespeichert und zuerst erneut
  abgespielt; committen Sie sie für dauerhafte CI-Abdeckung. Keine
  separate Datei wie `proptest-regressions/`.
- **Integrierte Baselines** — `verum bench --save-baseline main`,
  `--baseline main`, `--noise-threshold 5.0` werden mit der Binärdatei
  ausgeliefert. Ausgabeformate umfassen `table`, `json`, `csv` und
  `markdown`.
- **Ausgabeformate**: `--format pretty | terse | json | junit | tap | sarif`.
  Adapter wie `cargo2junit` oder `tap-junit` sind nicht nötig.

Die vollständige Referenz finden Sie unter **[Tooling → Tests](/de/docs/tooling/testing)**;
die Schritt-für-Schritt-Anleitung unter **[Tutorials → Test-Walkthrough](/de/docs/tutorials/testing-walkthrough)**
spiegelt den testgetriebenen Entwicklungszyklus wider, den ein
Rust-Entwickler erwartet.

---

## Häufige erste Stolpersteine {#common-first-pain-points}

1. **„Warum keine Lifetimes?“** — CBGR (Capability-basierte
   Generationenreferenzen) übernimmt die meisten Fälle zur Laufzeit.
   Verwenden Sie `&checked T`, wenn der Compiler Null-Overhead
   garantieren soll.
2. **„Warum verwendet der Konstruktor einen Punkt?“** — Varianten und
   assoziierte Funktionen liegen im Namensraum des Typs
   (`Shape.Circle { ... }`, `List.new()`). Einheitlich über Records,
   Summentypen und Protokolle hinweg.
3. **„Wo ist `cargo add`?“** — `verum deps add <dep>`. Die
   Abhängigkeitsbefehle liegen unter `deps` (`add` / `remove` / `update` /
   `list`) und die Registry-Befehle unter `package` (`publish` /
   `search` / `install`).
4. **„Wie schreibe ich `Box<dyn Trait>`?“** — `Heap<dyn Protocol>`.
5. **„Wo ist `mem::replace` / `mem::take`?“** — `core.base.memory.replace`
   (auch `core.intrinsics.memory.replace`) ersetzt einen Wert direkt an Ort und
   Stelle und gibt den vorherigen zurück; `core.base.memory.take` ersetzt einen
   `Default`-Wert durch `T.default()` und gibt den vorherigen zurück. `Maybe<T>`
   stellt ebenfalls `take(&mut self) -> Maybe<T>` bereit. (Beachten Sie, dass
   `List.take(n)` damit nichts zu tun hat — es gibt die ersten `n`
   Elemente zurück.)
6. **„Warum `f"{x}"` und nicht `format!("{x}")`?“** — Format-Strings
   sind Literale, keine Makros. Der Compiler validiert sie.

---

## Siehe auch {#see-also}

- **[Sprach-Tour](/de/docs/getting-started/tour)** — 10-minütiger Crashkurs.
- **[Ingenieurprinzipien](/de/docs/foundations/principles)** — warum Verum andere
  Designentscheidungen getroffen hat.
- **[Verifikationsspektrum](/de/docs/verification/gradual-verification)**
  — das Feature, das Rust nicht hat.
