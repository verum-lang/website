---
sidebar_position: 4
title: "Hallo, Welt"
description: "Ihr erstes Verum-Programm — das klassische print, ein Verfeinerungstyp und SMT in Aktion."
locale: "de"
canonicalId: "getting-started/hello-world"
canonicalSha256: "4f2acd12efc3ca86"
slug: "/de/docs/getting-started/hello-world"
---

# Hallo, Welt {#hello-world}

Dies ist eine fünfminütige Übung. Am Ende haben Sie:

- Ein Projekt erstellt.
- Ein Verum-Programm ausgeführt.
- Verfeinerungstypen und den SMT-Solver in Aktion gesehen.
- Den Aufbau einer typischen Verum-Datei verstanden.

**Voraussetzung:** [Installation](/de/docs/getting-started/installation) —
`verum --version` muss funktionieren.

## Projekt erstellen {#create-a-project}

`verum new` fragt ab, welches Sprachprofil verwendet werden soll — Verum
bietet drei Profile (`application`, `systems`, `research`), die jeweils
unterschiedliche Standardeinstellungen für Verifikation und Sicherheit
wählen. Übergeben Sie `--profile`, um dies direkt anzugeben:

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

Das Grundgerüst stellt Ihnen bereit:

- **`verum.toml`** — das Paket-Manifest (auch als `Verum.toml`
  akzeptiert). Cog-Name, Version, Abhängigkeiten, Verifikationsvorgaben,
  Build-Profile und Laufzeiteinstellungen.
- **`src/main.vr`** — der Einstiegspunkt (für Binärprogramme) oder
  `src/lib.vr` (für Bibliotheken).
- **`tests/`**, **`benches/`**, **`examples/`** — Standard-Unterverzeichnisse,
  die das Build-System automatisch erkennt.

Wählen Sie das Profil, das zum Projekt passt:

| Profil         | Standardwerte                                                                  |
|----------------|--------------------------------------------------------------------------------|
| `application`  | keine `unsafe`-Blöcke, Verfeinerungen + Laufzeitprüfungen, standardmäßig sicher (empfohlen) |
| `systems`      | `unsafe`-Blöcke und `&unsafe T` erlaubt, manuelle Speicherkontrolle, FFI aktiviert |
| `research`     | abhängige Typen + formale Beweise + SMT-Verifikation                           |

Das vollständige Manifest-Schema finden Sie unter
[Projektstruktur](/de/docs/getting-started/project-structure).

## Das Standardprogramm {#the-default-program}

`src/main.vr` (wie vom Profil `application` erzeugt):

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

Zwei Dinge sind dabei bemerkenswert:

1. **`print` ist eine Funktion**, kein Makro. Kein `!`, kein `println!`.
   Die Standardausgabe gehört zu einer kleinen Menge eingebauter
   Operationen, die keinen expliziten Kontext benötigen — die vollständige
   Liste finden Sie unter [reference/builtins](/de/docs/reference/builtins).
2. **Kontextabhängigkeiten sind explizit.** Wenn Ihre Funktion eine
   Datenbank, einen Logger, eine Uhr oder etwas anderes über die
   Built-ins hinaus benötigt, deklarieren Sie dies explizit:
   `fn handle(...) using [Database, Logger, Clock]`. Keine globalen
   Variablen, kein `@Autowired`. Das Kapitel zum
   [Kontextsystem](/de/docs/language/context-system) behandelt die
   vollständigen Weitergaberegeln.

## Kompilieren und ausführen {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

`--interp` (Kurzform für `--tier interpret`) kompiliert in VBC-Bytecode und
führt diesen sofort ohne Linken einer nativen ausführbaren Datei aus. Obwohl
`verum new` als nächste Schritte `verum build` und `verum run` nennt,
überspringt der Start mit `--interp` die anfängliche LLVM-AOT-Kompilierung,
wenn Sie einfach schnelles Feedback möchten. Die CLI gibt zudem die Laufzeit
aus, die von Ihrem Rechner und Programm abhängt.

Ohne expliziten Modus richtet sich die Projektausführung nach
`[codegen].tier` im Manifest; der Standardwert ist `"aot"`. Verwenden
Sie `verum run --aot`, um ein natives Binärprogramm zu kompilieren und
auszuführen, oder erstellen Sie eines für die spätere Ausführung:

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

Das Release-Profil aktiviert Optimierungen und deaktiviert standardmäßig
Debug-Assertions. Um Symbole aus der ausführbaren Datei zu entfernen,
fordern Sie das Stripping explizit an:

```bash
verum build --release --strip
```

Binärgröße und Ausführungszeit hängen von Ihrem Programm, der
Zielplattform und der Build-Konfiguration ab. Messen Sie die Workloads,
die Sie ausliefern möchten.

## Mit einem Format-String experimentieren {#play-with-a-format-string}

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

Die Interpolation innerhalb von `f"..."` führt für jeden Ausdruck eine
Typprüfung durch; `{name}` und `{version}` werden beide inferiert und
über ihre `Display`-Implementierungen konvertiert. Siehe
[language/tagged-literals](/de/docs/language/tagged-literals) für die
vollständige Grammatik von Format-Literalen, einschließlich
Formatspezifikationen im Stil von `{value:04}`.

## Einen Verfeinerungstyp hinzufügen {#adding-a-refinement-type}

Verfeinerungstypen hängen ein Prädikat an einen Typ an. Jeder Wert muss
es erfüllen — geprüft zur Kompilierzeit.

Aktualisieren Sie `src/main.vr`:

```verum
type Greeting is Text { !self.is_empty() && self.len() < 100 };

fn greet(name: Text { self.len() <= 50 }) -> Greeting {
    let msg = f"Hello, {name}!";
    print(msg);
    msg
}

fn main() {
    greet("World");
    greet("Verum");
}
```

`Greeting` ist ein durch ein Verfeinerungsprädikat eingeschränkter
`Text`, und `name` ist auf `self.len() <= 50` begrenzt. Die Begrenzung
des Eingabeparameters macht den Rückgabevertrag überhaupt erst beweisbar:
Bei einem beliebig unbegrenzten `Text` könnte `"Hello, " + name + "!"`
100 Bytes überschreiten und kein Solver könnte `Greeting` beweisen. Mit
`name.len() <= 50` hat jeder Rückgabewert eine Länge zwischen 8 und 58,
sodass `!self.is_empty() && self.len() < 100` stets gilt.

Liegt eine Verfeinerung innerhalb des entscheidbaren Fragments des
Solvers, entlädt das SMT-Backend die Verifikationsverpflichtung statisch
und es wird **keine Laufzeitprüfung emittiert**. Im Profil `application`
fällt jede Prüfung, die der Solver nicht statisch entladen kann, auf eine
Laufzeit-Assertion zurück.

## Beobachten, wie der Compiler eine unmögliche Verfeinerung ablehnt {#seeing-the-compiler-reject-an-impossible-refinement}

Verwenden Sie `verum verify`, um Verfeinerungsverpflichtungen über das
SMT-Backend zu entladen. Probieren Sie eine Verfeinerung aus, die der
Compiler eindeutig widerlegen kann:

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

`verum build` im Profil `application` greift für Verfeinerungen, die die
statische Prüfung nicht erledigen kann, auf Laufzeitprüfungen zurück.
Der separate Einstiegspunkt `verum verify` führt die dedizierte
SMT-Pipeline aus — geroutet über `verum_smt::SmtBackendSwitcher`, der je
nach Theorienmix des Prädikats einen Adapter oder ein Portfolio wählt.
Verfeinerungen, die der Solver beweist, werden zur Laufzeit entfernt;
Verfeinerungen, die er nicht entladen kann, fallen unter `application`
auf Laufzeit-Assertions zurück.

Bei Verfeinerungen über unbegrenzte Eingaben (z. B. einer oberen
Längenbegrenzung eines f-Strings, der aus einem beliebigen `Text`-Parameter
gebildet wird) hängt die Leistungsfähigkeit von SMT davon ab, ob das
Prädikat in das entscheidbare Fragment des gewählten Solvers passt. Die
vollständige Entscheidungsmatrix finden Sie unter
[verification/gradual-verification](/de/docs/verification/gradual-verification).

## Einen Test hinzufügen {#adding-a-test}

`verum new` hat bereits `tests/main_test.vr` mit zwei Starter-Tests
(`test_example`, `test_semantic_types`) angelegt — diese laufen zusammen
mit den Tests, die Sie jetzt hinzufügen; wundern Sie sich also nicht,
vier statt zwei Tests zu sehen. Erstellen Sie `tests/greet_test.vr`.
Eine Testdatei benötigt kein `mount` für das Cog, zu dem sie gehört;
`greet` ist im Gültigkeitsbereich, da der Test Teil desselben Cogs ist:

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

`verum test` baut und führt jeden Test als natives Binärprogramm aus —
das `tier=aot` in der Kopfzeile —, sodass der erste Lauf eine
AOT-Kompilierung pro Test kostet. Die Laufzeiten sind hier ausgelassen,
da sie von dieser Kompilierung und Ihrem Rechner dominiert werden.

:::note{title="Warum `let result: Text` im zweiten Test"}

`greet` gibt `Greeting` zurück, eine Verfeinerung von `Text`. Der Aufruf
von `.contains` auf diesem Wert läuft über AOT-Methoden-Dispatch, der
derzeit den Basistyp verliert und abbricht — `verum test` läuft
standardmäßig auf `tier=aot`, sodass der Test dort fehlschlagen würde,
während er im Interpreter besteht. Eine Bindung über den Basistyp
umgeht dies. `.len()` und `.is_empty()` auf demselben Wert sind davon
nicht betroffen, weshalb der erste Test keine Annotation benötigt.

:::

`@test` markiert eine Funktion als Test. Tests laufen standardmäßig
parallel; Optionen und Testfilterung finden Sie unter
[tooling/cli](/de/docs/tooling/cli).

## Was Sie gerade getan haben {#what-you-just-did}

Sie haben:

- Ein Projekt mit `verum new` erstellt.
- Das Compiler-Built-in `print` aufgerufen (das keine `using [...]`-Klausel
  benötigt) und gesehen, wie Laufzeitabhängigkeiten wie `FileSystem`,
  `Logger` oder ein eigener `IO`-Kontext explizit mit `using [...]`
  deklariert werden, wenn eine Funktion sie benötigt.
- Eine mit einem Verfeinerungstyp geprüfte Funktion mit begrenzter
  Eingabe geschrieben, sodass ihre Rückgabeinvariante beweisbar ist.
- Gesehen, wie `verum verify` eine unerfüllbare Verfeinerung mit einem
  Kompilierfehler ablehnt.
- Tests geschrieben und ausgeführt.

Das ist die Grundform des täglichen Arbeitens mit Verum. Jedes Programm:

1. Hält Built-ins wie `print` prägnant und deklariert externe
   Laufzeitabhängigkeiten explizit mit `using [...]`-Kontexten (getrennt
   von zur Kompilierzeit inferierten Berechnungseigenschaften wie `IO`
   oder `Pure`).
2. Hängt Invarianten an Typen (Verfeinerungen) und an Funktionen
   (`requires` / `ensures`).
3. Lässt den Compiler verifizieren, was die statische Prüfung beweisen
   kann; SMT entlädt den Rest.
4. Greift nur dort auf Laufzeit-Assertions zurück, wo noch keine Beweise
   geschrieben wurden.

## Nächste Schritte {#next}

- **[Mentales Modell & Rosetta Stone](/de/docs/getting-started/mental-model)** —
  Syntax-Vergleichstabelle für Rust, TypeScript, Go und C++ sowie die
  fünf zentralen Paradigmenwechsel.
- **[Sprachtour](/de/docs/getting-started/tour)** — der Rest der Sprache
  in zehn Minuten.
- **[Projektstruktur](/de/docs/getting-started/project-structure)** —
  `verum.toml`, Module, Cog-Pakete, Workspace-Aufbau.
- **[Tutorial: Typisiertes CLI-Werkzeug](/de/docs/tutorials/cli-tool)** —
  ein kleines, reales Programm von Grund auf erstellen (30 Min.).
- **[Ingenieurprinzipien](/de/docs/foundations/principles)** — die zehn
  Ingenieurprinzipien, die jede Entscheidung in Verum prägen.
