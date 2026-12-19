---
sidebar_position: 2
title: "Hallo, Welt"
description: "Ihr erstes Verum-Programm — das klassische print, ein Verfeinerungstyp und SMT im Einsatz."
locale: "de"
canonicalId: "getting-started/hello-world"
canonicalSha256: "c3433ac50fb8608c"
slug: "/de/docs/getting-started/hello-world"
---

# Hallo, Welt {#hello-world}

Dies ist eine fünfminütige Übung. Am Ende haben Sie:

- Ein Projekt erstellt.
- Ein Verum-Programm ausgeführt.
- Verfeinerungstypen und den SMT-Solver im Einsatz gesehen.
- Den Aufbau einer typischen Verum-Datei verstanden.

**Voraussetzung:** [Installation](/de/docs/getting-started/installation) —
`verum --version` muss funktionieren.

## Projekt erstellen {#create-a-project}

`verum new` fragt nach dem gewünschten Sprachprofil — Verum besitzt drei Profile
(`application`, `systems`, `research`), die unterschiedliche Standardwerte für
Verifikation und Sicherheit wählen. Übergeben Sie `--profile`, um diese Auswahl
direkt anzugeben:

```bash
$ verum new hello --profile application
         --> Creating binary project: hello (Application)
         --> Initializing git repository

    Finished Created hello project

Project configuration:
  Language profile: Application
  Profile details:  No unsafe, refinements + runtime checks (80% users)
  Template:         binary

Next steps:
  cd hello
  verum build
  verum run

$ cd hello
$ ls
benches  examples  README.md  src  tests  verum.toml
```

Das Gerüst liefert Ihnen:

- **`verum.toml`** — das Paketmanifest (auch als `Verum.toml` akzeptiert).
  Cog-Name, Version, Abhängigkeiten, Verifikations-Standards, Build-Profile,
  Laufzeiteinstellungen.
- **`src/main.vr`** — der Einstiegspunkt (für Binärprogramme) oder
  `src/lib.vr` (für Bibliotheken).
- **`tests/`**, **`benches/`**, **`examples/`** — Standard-Unterverzeichnisse,
  die das Build-System automatisch erkennt.

Wählen Sie das Profil, das zu Ihrem Projekt passt:

| Profil         | Standardwerte                                         |
|----------------|-------------------------------------------------------|
| `application`  | kein `@unsafe`, Verfeinerungen + Laufzeitprüfungen, standardmäßig sicher (empfohlen) |
| `systems`      | `@unsafe` erlaubt, manuelle Speicherkontrolle, FFI aktiviert |
| `research`     | abhängige Typen + formale Beweise + SMT-Verifikation  |

Unter [Projektstruktur](/de/docs/getting-started/project-structure) finden Sie
das vollständige Manifest-Schema.

## Das Standardprogramm {#the-default-program}

`src/main.vr` (erzeugt durch das Profil `application`):

```verum
// hello — Verum-Anwendung
// Profil: application (standardmäßig sicher, kein @unsafe)

mount core.base.{List, Text, Maybe};

fn main() {
    let greeting: Text = "Hello from hello!";
    print(greeting);

    // Semantische Typen: List (nicht Vec), Text (nicht String), Maybe (nicht Option)
    let items: List<Int> = [1, 2, 3, 4, 5];
    let sum = items.fold(0, |acc, x| acc + x);
    print(f"Sum: {sum}");
}
```

Zwei Dinge sind bemerkenswert:

1. **`print` ist eine Funktion**, kein Makro. Kein `!`, kein `println!`.
   Die Standardausgabe gehört zu einer kleinen Menge eingebauter Operationen, die
   keinen expliziten Kontext benötigen — siehe
   [reference/builtins](/de/docs/reference/builtins) für die vollständige Liste.
2. **Kontextabhängigkeiten sind explizit.** Wenn Ihre Funktion eine Datenbank, einen
   Logger, eine Uhr oder etwas anderes über die Built-ins hinaus benötigt,
   deklarieren Sie dies: `fn handle(...) using [Database, Logger, Clock]`.
   Keine globalen Zustände, kein `@Autowired`. Das Kapitel zum
   [Kontextsystem](/de/docs/language/context-system) behandelt alle
   Propagationsregeln im Detail.

## Bauen und ausführen {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

`--interp` kompiliert in VBC-Bytecode (Verum Bytecode) und führt ihn aus, ohne ein
natives Executable zu linken. Die CLI gibt außerdem Laufzeiten aus, die von Ihrer
Maschine und Ihrem Programm abhängen.

Ohne expliziten Modus folgt die Projektausführung `[codegen].tier` im Manifest;
der Standardwert ist `"aot"`. Nutzen Sie `verum run --aot`, um ein natives Binärprogramm
zu kompilieren und auszuführen, oder bauen Sie es für eine spätere Ausführung:

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

Das Release-Profil aktiviert Optimierungen und deaktiviert Debug-Zusicherungen
standardmäßig. Um Symbole aus dem Executable zu entfernen, fordern Sie das Stripping
explizit an:

```bash
verum build --release --strip
```

Binärgröße und Ausführungszeit hängen von Ihrem Programm, der Zielplattform und der
Build-Konfiguration ab. Messen Sie die Workloads, die Sie ausliefern möchten.

## Mit Format-Strings experimentieren {#play-with-a-format-string}

Format-Strings verwenden `f"..."`:

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}!");
}
```

Ausgabe:

```
Hello, Verum v1!
```

Die Interpolation innerhalb von `f"..."` führt für jeden Ausdruck eine Typprüfung
durch; `{name}` und `{version}` werden beide inferiert und über ihre
`Display`-Implementierungen konvertiert. Siehe
[language/tagged-literals](/de/docs/language/tagged-literals) für die vollständige
Grammatik der Format-Literale einschließlich Formatangaben wie `{value:04}`.

## Einen Verfeinerungstyp hinzufügen {#adding-a-refinement-type}

Verfeinerungstypen hängen ein Prädikat an einen Typ. Jeder Wert muss es erfüllen —
geprüft zur Kompilierzeit.

Aktualisieren Sie `src/main.vr`:

```verum
type Greeting is Text { !self.is_empty() && self.len() < 100 };

fn greet(name: Text) -> Greeting {
    let msg = f"Hello, {name}!";
    print(msg);
    msg
}

fn main() {
    greet("World");
    greet("Verum");
}
```

`Greeting` ist ein `Text`, der durch ein Verfeinerungsprädikat eingeschränkt ist.
`greet` muss einen Wert vom Typ `Greeting` zurückgeben — der Compiler muss
beweisen, dass jeder Rückgabepfad
`!self.is_empty() && self.len() < 100` erfüllt.

Für diesen Fall — ein Literal `"Hello, "` verkettet mit einem kurzen Namen —
löst der SMT-Solver die Verpflichtung trivial, und
**es wird keine Laufzeitprüfung emittiert**.

## Sehen, wie der Compiler eine unmögliche Verfeinerung ablehnt {#seeing-the-compiler-reject-an-impossible-refinement}

Nutzen Sie `verum verify`, um Verfeinerungsverpflichtungen über das SMT-Backend zu
prüfen. Probieren Sie eine Verfeinerung aus, die der Compiler eindeutig widerlegen kann:

```verum
type Positive is Int { self > 0 };

fn return_zero() -> Positive {
    0            // KOMPILIERFEHLER: 0 erfüllt {self > 0} nicht
}

fn main() {
    let x: Positive = return_zero();
    print(f"x = {x}");
}
```

```bash
$ verum verify src/main.vr
         --> Verifying src/main.vr
error<E500>: refinement constraint failed: {… > 0}
  --> src/main.vr:4:5
  │
2 │ 
3 │ fn return_zero() -> Positive {
4 │     0
  │     ^
5 │ }
6 │ 
  │
error: compilation failed with 1 error
```

`verum build` im Profil `application` fällt für Verfeinerungen, die die statische
Prüfung nicht auflösen kann, auf Laufzeitprüfungen zurück. Der separate Einstiegspunkt
`verum verify` führt die dedizierte SMT-Pipeline aus — geroutet über
`verum_smt.BackendSwitcher`, der je nach Theoriemix des Prädikats einen Adapter oder ein
Portfolio auswählt. Verfeinerungen, die der Solver beweist, entfallen zur Laufzeit;
Verfeinerungen, die er nicht auflösen kann, fallen unter `application` auf
Laufzeit-Assertions zurück.

Bei Verfeinerungen über unbegrenzte Eingaben (z. B. eine obere Schranke für die Länge
eines f-Strings aus einem beliebigen `Text`-Parameter) hängt die SMT-Fähigkeit davon ab,
ob das Prädikat in das entscheidbare Fragment des gewählten Solvers passt. Siehe
[verification/gradual-verification](/de/docs/verification/gradual-verification) für
die vollständige Entscheidungsmatrix.

## Einen Test hinzufügen {#adding-a-test}

`verum new` hat bereits `tests/main_test.vr` mit zwei Starter-Tests
(`test_example`, `test_semantic_types`) angelegt — diese laufen zusammen mit den
Tests, die Sie jetzt hinzufügen, wundern Sie sich also nicht über vier statt zwei
Tests. Erstellen Sie `tests/greet_test.vr`. Eine Testdatei benötigt kein `mount` für
das Cog, zu dem sie gehört; `greet` ist im Geltungsbereich, da der Test Teil
desselben Cogs ist:

```verum
@test
fn greet_returns_non_empty() {
    let result = greet("Verum");
    assert(!result.is_empty());
    assert(result.len() < 100);
}

@test
fn greet_includes_name() {
    let result: Text = greet("Alice");
    assert(result.contains("Alice"));
}
```

Tests ausführen:

```bash
$ verum test
     Testing hello v0.1.0 (aot)

running 4 tests (tier=aot, threads=2)
test greet_test::greet_returns_non_empty ... ok (…)
test greet_test::greet_includes_name ... ok (…)
test main_test::test_example ... ok (…)
test main_test::test_semantic_types ... ok (…)

test result: ok. 4 passed; 0 failed; 0 ignored; 4 total; finished in …
```

`verum test` baut und führt jeden Test als natives Binärprogramm aus — erkennbar am
`tier=aot` in der Kopfzeile —, sodass der erste Lauf pro Test eine AOT-Kompilierung
kostet. Die Laufzeiten sind hier ausgelassen, weil sie von dieser Kompilierung und Ihrer
Maschine dominiert werden.

:::note{title="Warum `let result: Text` im zweiten Test steht"}

`greet` gibt `Greeting` zurück, eine Verfeinerung von `Text`. Der Aufruf von `.contains`
auf diesem Wert geht über AOT-Methoden-Dispatch, der derzeit den Basistyp verliert und
abbricht — `verum test` läuft standardmäßig auf `tier=aot`, sodass der Test dort
fehlschlagen würde, während er im Interpreter besteht. Eine Bindung über den Basistyp
umgeht dies. `.len()` und `.is_empty()` auf demselben Wert sind nicht betroffen, weshalb
der erste Test keine Typannotation benötigt.

:::

`@test` markiert eine Funktion als Test. Tests laufen standardmäßig parallel; unter
[tooling/cli](/de/docs/tooling/cli) finden Sie Informationen zu Testfiltern und Optionen.

## Was Sie gerade getan haben {#what-you-just-did}

Sie haben:

- Ein Projekt mit `verum new` erstellt.
- Eine Funktion mit explizitem `IO`-Kontext aufgerufen.
- Eine mit einem Verfeinerungstyp geprüfte Funktion geschrieben.
- Gesehen, wie der SMT-Solver ein Gegenbeispiel findet.
- Tests geschrieben und ausgeführt.

Das ist das Grundmuster der täglichen Arbeit mit Verum. Jedes Programm:

1. Deklariert die benötigten Kontexte in den Funktionssignaturen.
2. Hängt Invarianten an Typen (Verfeinerungen) und an Funktionen
   (`requires` / `ensures`).
3. Lässt den Compiler verifizieren, was der statische Prüfer beweisen kann;
   SMT erledigt den Rest.
4. Greift nur dort auf Laufzeit-Assertions zurück, wo noch keine Beweise vorliegen.

## Weiter {#next}

- **[Sprachtour](/de/docs/getting-started/tour)** — der Rest der Sprache in zehn Minuten.
- **[Projektstruktur](/de/docs/getting-started/project-structure)** — `verum.toml`,
  Module, Cog-Pakete, Workspace-Aufbau.
- **[Tutorial: Typisiertes CLI-Tool](/de/docs/tutorials/cli-tool)** — ein kleines, reales
  Programm von Grund auf entwickeln (30 Min.).
- **[Philosophie](/de/docs/foundations/principles)** — die sechs Designprinzipien, die
  jede Entscheidung in Verum prägen.
