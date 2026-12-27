---
sidebar_position: 3
title: "Mentales Modell & Rosetta Stone"
description: "Für Umsteiger von Rust, TypeScript, Go oder C++ — Syntax-Vergleichstabelle und die fünf zentralen Paradigmenwechsel in Verum."
locale: "de"
canonicalId: "getting-started/mental-model"
canonicalSha256: "832cc84ad849ebd6"
slug: "/de/docs/getting-started/mental-model"
---

# Mentales Modell & Rosetta Stone {#mental-model-rosetta-stone}

Wenn Sie bereits Rust, TypeScript, Go oder C++ schreiben, kennen Sie fast
den gesamten Kontrollfluss und die Datenmodellierung von Verum. Am
schnellsten werden Sie produktiv, indem Sie die Oberflächensyntax einmal
zuordnen und fünf Stellen verstehen, an denen Verum bewusst einen
anderen Entwurfskompromiss eingeht.

## Schnellstart {#quick-start}

Erleben Sie Verums einheitliche `type ... is`-Syntax (Newtype, Record, Summentyp),
semantische Collections (`List`, `Text`), den `is`-Mustertest und die `f"..."`-Interpolation
in einem einzigen ausführbaren Programm:

```verum
type UserId is (Int);

type Account is {
    id: UserId,
    name: Text,
    roles: List<Text>,
};

type Access is Granted | Denied(Text);

fn check_admin(a: &Account) -> Access {
    if a.roles.contains(&"admin") {
        Access.Granted
    } else {
        Access.Denied(f"{a.name} lacks admin role")
    }
}

fn main() {
    let acct = Account {
        id: UserId(101),
        name: "Ada",
        roles: List.from(["admin", "reviewer"]),
    };
    assert(check_admin(&acct) is Access.Granted);
    print(f"mental-model ok: id={acct.id.0}, name={acct.name}");
}
```

## Syntax-Rosetta-Stone im Direktvergleich {#side-by-side-syntax-rosetta-stone}

Verum verwendet **eine einheitliche `type ... is`-Form** für Records,
Summentypen, Newtypes, Verfeinerungen und Protokolle, **semantische Namen**
für Kern-Collections (`List`, `Map`, `Text`), **keine Makros mit `!`-Suffix**
und **Kompilierzeitkonstrukte mit `@`-Präfix**.

| Konzept | Rust | TypeScript | Go | Verum |
|---------|------|------------|----|-------|
| Record / Struct | `struct Point { x: f64, y: f64 }` | `type Point = { x: number; y: number }` | `type Point struct { X, Y float64 }` | `type Point is { x: Float, y: Float };` |
| Summentyp / Tagged Union | `enum Opt<T> { None, Some(T) }` | `type Opt<T> = { tag: "none" } \| { tag: "some"; v: T }` | Tagged Struct / Interface | `type Opt<T> is None \| Some(T);` |
| Protokoll / Trait / Interface | `trait Show { fn show(&self) -> String; }` | `interface Show { show(): string }` | `type Show interface { Show() string }` | `type Show is protocol { fn show(&self) -> Text; };` |
| Implementierungsblock | `impl Show for Point { ... }` | `class Point implements Show { ... }` | impliziter Receiver `func (p Point) Show() string` | `implement Show for Point { ... }` |
| Generics & Constraints | `fn dup<T: Clone>(x: &T) -> T` | `function dup<T extends Cloneable>(x: T): T` | `func Dup[T any](x T) T` | `fn dup<T: Clone>(x: &T) -> T` |
| Listen, Maps & Text | `Vec<T>`, `HashMap<K, V>`, `String` | `T[]`, `Map<K, V>`, `string` | `[]T`, `map[K]V`, `string` | `List<T>`, `Map<K, V>`, `Text` |
| Heap-Allokation | `Box::new(x)` | automatische GC | automatische GC / `&T{}` | `Heap.new(x)` |
| String-Interpolation | `format!("x={x}")` | `` `x=${x}` `` | `fmt.Sprintf("x=%v", x)` | `f"x={x}"` |
| Optionale & fehlbare Werte | `Option<T>`, `Result<T, E>` | `T \| null`, Exceptions | `(*T, bool)`, `(T, error)` | `Maybe<T>`, `Result<T, E>` |
| Importe & Paketwurzel | `use foo::bar::Baz;`, `crate::...` | `import { Baz } from "./foo/bar"` | `import "foo/bar"` | `mount foo.bar.Baz;`, `cog....` |
| Sichtbarkeit | `pub fn`, `pub(crate)` | `export function` | großgeschrieben `Exported` | `public fn`, `public(cog)` |
| Kompilierzeitattribute | `#[derive(Clone, Eq)]`, `#[cfg(...)]` | Decorators / Build-Plugins | Struct-Tags / `//go:build` | `@derive(Clone, Eq)`, `@cfg(...)` |
| Ausgabe & Assertions | `println!("{x}")`, `assert_eq!(a, b)` | `console.log(x)`, `assert.strictEqual(a, b)` | `fmt.Println(x)`, `t.Fatalf(...)` | `print(f"{x}")`, `assert_eq(a, b)` |

:::tip{title="Für Umsteiger von C++"}
Übertragen Sie `struct` und `std::variant` auf `type ... is`, `std::vector` / `std::unordered_map` / `std::string` auf `List<T>` / `Map<K, V>` / `Text`, `std::unique_ptr<T>` auf `Heap<T>` sowie C++20-`concept`s auf `protocol`s. Aufräumarbeiten am Scope-Ende verwenden explizite `defer`- und `errdefer`-Anweisungen; sichere Referenzen sind standardmäßig generationsgeprüfte `&T`, während rohe Zeiger (`*const T`, `*mut T`) in `unsafe`-Blöcken unter dem Profil `systems` weiterhin verfügbar bleiben.
:::

## Die fünf Paradigmenwechsel {#the-five-paradigm-shifts}

### 1. Standardmäßiges Kopieren, opt-in `affine` und `linear` {#1-copy-by-default-opt-in-affine-and-linear}

Gewöhnliche Werte in Verum sind **uneingeschränkt (unrestricted)** — das
Herumreichen eines Records oder einer Zahl löst am ersten Tag keine
Kämpfe mit dem Borrow-Checker aus. Wenn ein Typ eine echte
Einmal-Ressource wie einen Dateideskriptor, ein Lock-Guard, einen Socket
oder eine Datenbanktransaktion modelliert, aktivieren Sie substrukturelle
Regeln direkt in der `type`-Deklaration:

```verum
type Point is { x: Float, y: Float };          // uneingeschränkt: frei kopieren/verwenden
type affine FileHandle is { fd: Int };         // höchstens einmal: Move-only, darf verworfen werden
type linear Transaction is { tx_id: Int };     // genau einmal: muss verbraucht werden
```

- **`affine`** verhindert versehentliche Duplizierung (wie Rusts
  Move-only-Typen), erlaubt aber weiterhin das Verwerfen eines Werts.
- **`linear`** geht noch einen Schritt weiter: Der Compiler lehnt jeden
  Kontrollpfad ab, der den Wert verwirft, ohne ihn an eine
  verbrauchende Funktion wie `commit(tx)` oder `rollback(tx)` zu
  übergeben.
- Linearität propagiert automatisch durch umschließende Records und
  Summentypen, und Ausleihen (`&handle`) verbraucht niemals den
  Eigentümer.

Siehe [Lineare & affine Typen](/de/docs/language/linearity) und
[Speichermodell](/de/docs/language/memory-model).

### 2. Dreistufige Referenzen (`&T` → `&checked T` → `&unsafe T`) {#2-three-tier-references-t-checked-t-unsafe-t}

Speichersicherheit in Verum basiert auf **CBGR (Capability-basierte
Generationenreferenzen)** statt verpflichtender Lifetime-Annotationen in
jeder Signatur. Sie wählen, wie viel Prüfung jede Referenz mitführt:

| Stufe | Syntax | Ziel-Overhead | Wie Sicherheit gewährleistet wird |
|-------|--------|---------------|-----------------------------------|
| Stufe 0 (Standard) | `&T`, `&mut T` | `< 15 ns` | Generationsprüfung bei Dereferenzierung; keine Lifetime-Annotationen erforderlich. |
| Stufe 1 | `&checked T` | `0 ns` | Die Escape-Analyse beweist statisch, dass der Referent die Referenz überlebt. |
| Stufe 2 | `&unsafe T` | `0 ns` | Manueller Sicherheitsnachweis innerhalb von `unsafe`-Code erforderlich (Profil `systems`). |

Schreiben Sie zuerst gewöhnliche `&T`. Wenn Profiling eine heiße innere
Schleife identifiziert, stufen Sie bewiesene Referenzen auf `&checked T`
hoch, ohne Ihre Datenstrukturen um Lifetime-Parameter herumbauen zu
müssen, und behalten Sie `&unsafe T` für systemnahe FFI- oder
Allocator-Grenzen vor.

Siehe [Referenzen & CBGR](/de/docs/language/references) und
[CBGR-Interna](/de/docs/architecture/cbgr-internals).

### 3. Kontexte (`using [...]`) vs. Berechnungseigenschaften {#3-contexts-using-vs-computational-properties}

Verum trennt **Laufzeit-Dependency-Injection** von **Kompilierzeit-Seiteneffekt-Tracking**
in zwei klar getrennte Mechanismen:

| Mechanismus | Syntax | Was verfolgt wird | Phase |
|-------------|--------|-------------------|-------|
| **Kontextsystem** | `context`, `provide`, `using [...]` | Austauschbare Laufzeitabhängigkeiten (`Database`, `Logger`, `Clock`, `FileSystem`, eigene Dienste) | Laufzeit (explizite DI) |
| **Berechnungseigenschaften** | Automatisch inferiert (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) | In einem Funktionsrumpf und seinen Aufrufzielen beobachtete Seiteneffekte | Kompilierzeit (`0 ns` Laufzeitkosten) |

```verum
context Logger {
    fn info(msg: Text);
}

fn process_order(id: Int) using [Logger] {
    Logger.info(f"processing order {id}");
}
```

Ein Aufrufer stellt die konkrete Implementierung über `provide` bereit
(zum Beispiel einen echten strukturierten Logger in der Produktion oder
einen In-Memory-Spy in einem Unit-Test). Compiler-Built-ins wie `print`,
`assert` und `panic` benötigen keine `using [...]`-Klausel.

:::info{title="Warum Verum keine algebraischen Effekte hat"}
Verum hat bewusst **keine** algebraischen Effekte oder fortsetzbare
abgegrenzte Continuations (resumable delimited continuations) und
bezeichnet Berechnungseigenschaften niemals als „Effekte“. Die Trennung
von expliziter Laufzeit-DI (`using [...]`) und inferierten
Berechnungseigenschaften hält Aufrufstapel für die native
AOT-Codegenerierung vorhersagbar, eliminiert versteckte nicht-lokale
Kontrollflussübergänge und gibt Teams ein klares mentales Modell:
`using [...]` listet auf, *welche Dienste bereitgestellt werden müssen*,
während Berechnungseigenschaften beschreiben, *was die Funktion tut*.
:::

Siehe [Kontextsystem](/de/docs/language/context-system).

### 4. Graduelle Verifikation (`check` → `verify` → `run --tier`) {#4-gradual-verification-check-verify-run-tier}

Verifikation in Verum ist pro Typ und pro Funktion optional aktivierbar.
Sie brauchen keine formalen Beweise, um Code auszuliefern:

1. **Schnelle Typprüfung (`verum check`)** — iterieren Sie mit gewöhnlichen
   Records, Summentypen und Protokollen.
2. **Verfeinerungen und Verträge hinzufügen (`verum verify`)** — schränken
   Sie Domäneninvarianten mit `{ self > 0 }`-Verfeinerungen oder
   `requires` / `ensures`-Klauseln ein und entladen Sie diese über Verums
   SMT-Pipeline, wo Korrektheit zählt.
3. **Ausführungsstufe wählen (`verum run --tier`)** — führen Sie Code
   sofort auf dem VBC-Bytecode-Interpreter (Stufe 0) aus oder kompilieren
   Sie über LLVM AOT in nativen Maschinencode (Stufe 1):

```bash
verum check app.vr                     # schnelle Typprüfung
verum verify app.vr                    # Verfeinerungen & Verträge über SMT entladen
verum run --tier interpret app.vr      # Stufe 0: VBC-Interpreter (Kurzform: --interp)
verum run --tier aot app.vr            # Stufe 1: natives LLVM-Binärprogramm (Kurzform: --aot)
```

Beginnen Sie mit Laufzeitprüfungen im Profil `application`, stufen Sie
kritische Module auf `@verify(static)` oder `@verify(formal)` hoch und
eskalieren Sie auf `@verify(certified)` nur an den Grenzen, die
Beweiszertifikate rechtfertigen.

Siehe [Graduelle Verifikation](/de/docs/verification/gradual-verification)
und [Laufzeitstufen](/de/docs/architecture/runtime-tiers).

### 5. Die Stolperfalle der 54 nicht bindbaren Schlüsselwörter {#5-the-54-unbindable-keywords-gotcha}

Verums Sprachspezifikation reserviert nur **3 Kernschlüsselwörter**
(`let`, `fn`, `is`) und hält den Großteil des Grammatikvokabulars
kontextabhängig. In der Praxis lehnt der Parser derzeit jedoch **54**
Schlüsselwort-Tokens in Variablenbindungspositionen ab.

Das Binden alltäglicher englischer Wörter wie `view`, `checked`, `match`,
`in`, `as`, `async`, `move`, `with`, `type`, `try`, `defer`, `static`,
`const`, `unsafe`, `public`, `private`, `mount`, `extern`, `unknown`,
`typeof`, `affine`, `linear`, `tensor`, `throws`, `finally` oder von
Kontrollflusswörtern (`if`, `else`, `for`, `while`, `loop`, `break`,
`continue`, `return`) erzeugt `error<E071>`:

```verum
let view = get_slice();       // error<E071>: 'view' is a reserved keyword
let checked = validate(x);    // error<E071>: 'checked' is a reserved keyword

let slice_view = get_slice(); // OK
let is_checked = validate(x); // OK
```

Darüber hinaus können `mut`, `ref`, `self`, `Self`, `true` und `false`
nicht als Variablennamen verwendet werden. Wann immer Sie auf `E071`
stoßen, benennen Sie die Bindung in ein spezifischeres Substantiv um
oder hängen Sie einen Unterstrich an (`view_`).

Die vollständige Grammatikklassifizierung finden Sie in der
[Schlüsselwort-Referenz](/de/docs/reference/keywords) und Fehlererklärungen
unter [Diagnosen](/de/docs/reference/diagnostics).

## Wie es weitergeht {#where-to-go-next}

- **[Ihre erste Stunde](/de/docs/getting-started/first-hour)** — Studio
  öffnen, ein Programm und ein Skript ausführen und einen begrenzten
  Vertrag Ende-zu-Ende verifizieren.
- **[Hallo, Welt](/de/docs/getting-started/hello-world)** — ein Projekt
  mit `verum new` anlegen, einen Verfeinerungstyp beweisen und Tests
  ausführen.
- **[Sprachtour](/de/docs/getting-started/tour)** — Überblick über Typen,
  Protokolle, Kontexte, Nebenläufigkeit, Verifikation und
  Metaprogrammierung.
- **Sprach-Migrationsleitfäden:**
  - [Migration von Rust](/de/docs/migrating/from-rust)
  - [Migration von TypeScript](/de/docs/migrating/from-typescript)
  - [Migration von Go](/de/docs/migrating/from-go)
- **[Überblick über die Standardbibliothek](/de/docs/stdlib/overview)** —
  Collections, E/A, Netzwerk, Nebenläufigkeit und Verifikationsmodule
  erkunden.
