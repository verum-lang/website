---
sidebar_position: 4
title: "Projektstruktur"
description: "Aufbau eines Verum-Projekts — Dateien, Module, Sichtbarkeit und Workspaces."
locale: "de"
canonicalId: "getting-started/project-structure"
canonicalSha256: "1d8e98cf1df28025"
slug: "/de/docs/getting-started/project-structure"
---

# Projektstruktur {#project-structure}

Ein Verum-Projekt heißt **Cog**. Diese Seite behandelt das Verzeichnislayout, das
Manifest, das Modulsystem und wie all das zusammenspielt.

## Aufbau eines Cogs {#anatomy-of-a-cog}

Nach `verum new my-project --profile application`:

```
my-project/
├── verum.toml            # Paketmanifest (akzeptiert auch Verum.toml)
├── README.md             # automatisch erzeugt
├── .gitignore            # automatisch erzeugt
├── src/
│   └── main.vr           # Einstiegspunkt
├── tests/
│   └── main_test.vr      # Integrationstests
├── benches/              # Benchmarks im Criterion-Stil
└── examples/             # ausführbare Beispiele
```

Wenn das Projekt wächst, gliedern Sie `src/` in Module — `.vr`-Dateien
und `mod.vr`-Verzeichnisse:

```
my-project/src/
├── main.vr
├── lib.vr                # optionaler Bibliotheks-Einstiegspunkt
├── config.vr             # Modul: my_project.config
├── handlers/             # Verzeichnismodul: my_project.handlers
│   ├── mod.vr            #   Wurzel des Moduls
│   ├── user.vr           #   Untermodul: my_project.handlers.user
│   └── order.vr          #   Untermodul: my_project.handlers.order
└── protocols.vr          # Modul: my_project.protocols
```

Optionale Teilbäume auf Projektebene, die das Build-System automatisch erkennt:

| Verzeichnis   | Zweck                                               |
|---------------|-----------------------------------------------------|
| `tests/`      | Integrationstests — eine Datei pro Binärprogramm    |
| `benches/`    | Benchmarks im Criterion-Stil                        |
| `examples/`   | Ausführbare Beispiele, startbar mit `verum run --example <name>` |
| `proofs/`     | Exportierte `.verum-cert`-Bundles (erzeugt durch `@verify(certified)`) |
| `target/`     | Build-Artefakte (in `.gitignore`). `debug/`, `release/` sowie `target/smt-cache/` — inhaltsadressierter SMT-Ergebniscache. |
| `verum.lock`  | Abhängigkeits-Lockfile                              |

Nur drei Dinge sind erforderlich: `verum.toml`, `src/` sowie entweder
`main.vr` oder `lib.vr` innerhalb von `src/`.

## `verum.toml` — das Manifest {#verum-toml-the-manifest}

Das Manifest beschreibt Identität und Abhängigkeiten des Cogs. Der kanonische
Dateiname lautet `verum.toml` (kleingeschrieben — so erzeugt es `verum new`); der
Compiler akzeptiert aus Gründen der Abwärtskompatibilität auch die historische
Schreibweise `Verum.toml`, neue Projekte sollten jedoch bei Kleinschreibung bleiben.

```toml
[cog]
name        = "my-project"
version     = "0.1.0"
description = "Verum URL shortener"
license     = "Apache-2.0 OR MIT"
authors     = ["Alice Smith <alice@example.com>"]
keywords    = []
categories  = []

[language]
profile     = "application"     # application | systems | research

[dependencies]
stdlib       = "0.1"
serde        = "1.4"
http         = { version = "0.8", features = ["tls"] }
my-utils     = { path = "../utils" }
security     = { git = "https://github.com/verum-lang/security-ext", tag = "v0.3" }
optional-dep = { version = "2.0", optional = true }

[dev_dependencies]
test-helpers = { path = "../test-helpers" }
proptest     = "1.0"

[features]
default      = ["tls"]
tls          = []
metrics      = ["dep:optional-dep"]

[verify]
default_strategy       = "formal"   # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms      = 10000
enable_telemetry       = true
persist_stats          = true
fail_on_divergence     = true
profile_slow_functions = true

[build]
target       = ""              # "" = Host
opt_level    = 0               # 0..3
incremental  = false
lto          = false
panic        = "unwind"        # unwind | abort

[profile.release]
tier            = "1"
verification    = "runtime"
opt_level       = 3
debug           = false
overflow_checks = false
lto             = true

[runtime]
cbgr_mode            = "mixed"   # all | mixed | optimized
async_scheduler      = "work_stealing"
async_worker_threads = 0         # 0 = CPU-Anzahl
futures              = true
nurseries            = true

[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

Dies entspricht einer repräsentativen `verum.toml` nach `verum new --profile
application`, gekürzt zur besseren Lesbarkeit. Das vollständige Schema umfasst
zusätzliche Abschnitte für `[codegen]`, `[meta]`, `[protocols]`, `[context]`,
`[safety]`, `[test]`, `[debug]`, `[lsp]`, `[registry]` und `[verify.modules]`.

Alle neun Namen für `verify_strategy` — `runtime`, `static`, `formal`,
`proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize` — werden in
`default_strategy` akzeptiert. Siehe
[Graduelle Verifikation](/de/docs/verification/gradual-verification) für die
Bedeutung jeder einzelnen Strategie.

Unter [reference/verum-toml](/de/docs/reference/verum-toml) finden Sie das
vollständige Schema sowie jedes konfigurierbare Feld.

### Profile {#profiles}

`[cog].profile` wählt die standardmäßigen Verifikations- und Build-Einstellungen
für das Projekt:

| Profil         | Standardstrategie | Build-Optimierung | Typischer Einsatz            |
|----------------|-------------------|-------------------|------------------------------|
| `application`  | `static`          | `balanced`        | Dienste, CLIs.               |
| `systems`      | `formal`          | `aggressive`      | Systemcode (OS, Netzwerk).   |
| `research`     | `thorough`        | `balanced`        | Beweisintensive Exploration. |

Überschreiben Sie beliebige Einzeleinstellungen in den Abschnitten `[verify]` / `[build]`.

## Das Modulsystem {#the-module-system}

### Moduldateien {#module-files}

Der Cog-Name im Manifest bestimmt den ersten Teil jedes Modulpfads. Für ein Cog
namens `my-project` registriert der Compiler `src/main.vr` als `my_project.main`
und `src/model.vr` als `my_project.model`. Ein Umbenennen des Checkout-Verzeichnisses
lässt beide Pfade unverändert. Eine verschachtelte Datei fügt für jedes Verzeichnis ein
Segment hinzu. Beispielsweise besitzt `src/handlers/mod.vr` den Pfad
`my_project.handlers`.

Ein verschachteltes Cog hat seinen eigenen Quellbaum. Wenn Sie ein Projekt bauen
oder ausführen, startet der Compiler bei der aufgelösten Einstiegsdatei und beendet das
Einsammeln von Geschwistermodulen, sobald er ein Verzeichnis mit eigener `verum.toml`
oder `Verum.toml` erreicht. Sie können dort ein zweites Projekt ablegen, ohne dessen
Funktionen oder dessen `main` zum übergeordneten Cog hinzuzufügen.

### Module einbinden (`mount`) {#mounting-modules}

Beginnen Sie mit diesem Manifest in einem leeren Verzeichnis.

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

Geben Sie anderen Modulen in diesem Cog in `src/model.vr` Zugriff auf den Wert des Messwerts.

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

Binden Sie in `src/main.vr` die Funktion per `mount` ein. Der Typ von `reading`
ergibt sich aus der Rückgabesignatur, sodass der Aufrufer das Feld verwenden kann,
ohne `Reading` separat einzubinden.

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

Führen Sie aus dem Verzeichnis mit dem Manifest `verum check` und dann
`verum run --tier interpret` aus. Das Programm gibt `42` aus. Entfernen Sie
`public(cog)` aus der Felddeklaration und prüfen Sie erneut. Der Compiler meldet
`E202` beim Feldzugriff, weil `value` nun privat zu `my_project.model` ist.

### Pfade {#paths}

| Wurzel  | Bedeutung |
|---------|-----------|
| `cog`   | Das Wurzelmodul des aktuellen Cogs |
| `self`  | Das aktuelle Modul |
| `super` | Das übergeordnete Modul |

:::note{title="`crate` wird derzeit ebenfalls geparst"}
`crate` wird beim Lexen auf dasselbe Token abgebildet wie `cog`, sodass
`crate.types.User` und `public(crate)` akzeptiert werden. `cog` ist der
kanonische Name: So heißt die Einheit, so geben Diagnosen sie aus und so
legt es die Grammatik fest. Schreiben Sie `cog`.
:::

### Sichtbarkeit {#visibility}

Sichtbarkeit gehört zu jeder Deklaration. `public` und `pub` sind gleichwertig;
eine unmarkierte Deklaration ist privat.

Die Modul-Zugriffsprüfung verwendet diese Regeln, wenn ein Element sie erreicht:

| Modifikator | Zugreifbar aus |
|-------------|----------------|
| `pub` | Jedem Modul. |
| `pub(cog)` oder `pub(crate)` | Modulen im selben Cog. |
| `pub(super)` | Nur dem unmittelbar übergeordneten Modul. |
| `pub(in net)` | Dem benannten Modul und seinem Teilbaum. |
| `private` oder kein Modifikator | Nur dem definierenden Modul. |
| `internal` oder `protected` | In der aktuellen Prüfung nur dem definierenden Modul. |

`internal` unterscheidet sich von `pub(cog)`. `protected` gewährt über diese Prüfung
keinen Zugriff für implementierende Typen oder Untermodule. Die Export-Extraktion aus
dem Quellcode kann eingeschränkte Deklarationen bereits vor der Bereichsprüfung
ablehnen; Projektladen und qualifizierter Zugriff unterliegen ebenfalls Einschränkungen.
Siehe [Module → Sichtbarkeit](/de/docs/language/modules#visibility), bevor Sie sich
auf einen Modifikator zur Festlegung einer Importgrenze verlassen.

## Einstiegspunkte {#entry-points}

Wenn Sie eine Quelldatei an `verum run --tier interpret` übergeben, sucht der
Interpreter nach `main` im Modul dieser Datei. Eine Geschwisterdatei kann
Deklarationen für das Programm bereitstellen, ohne als Einstiegspunkt zu dienen.
Bei einem regulären Modul ohne `main` meldet der Befehl einen Fehler. Ausführbare
Skripte können weiterhin Top-Level-Anweisungen verwenden.

- **Anwendungen** (`profile = "application"`): kompilieren `src/main.vr`
  zu einem Executable. Einstiegspunkt ist `fn main()`, die `async` sein darf.
- **Bibliotheken** (`profile = "systems"` oder `"research"`): kompilieren
  `src/lib.vr` zu einem verteilbaren Cog.
- **Beides**: Ein Projekt kann beide Dateien enthalten — `verum build` erzeugt
  beide Artefakte.

Eine minimale `main.vr`:

```verum
fn main() {
    print("Hello, World!");
}
```

Eine minimale `lib.vr`:

```verum
pub type UserId is (Int) { self > 0 };

pub fn create_user(name: Text) -> User { ... }
```

## Tests {#tests}

Tests liegen in `tests/`. Drei Stile, alle automatisch erkannt:

```verum
// tests/arith.vr

// Einfacher Unit-Test — besteht genau dann, wenn kein Panic auftritt.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// Property-basierter Test — der Harness wählt 100 zufällige (Int, Int)-Paare
// und schrumpft jeden Fehlschlag auf ein minimales Gegenbeispiel.
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// Parametrisierter, tabellengesteuerter Test — expandiert zu add[0]..add[2].
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Jede Datei wird als eigenständiges Top-Level-Programm kompiliert; sie teilen sich
die Abhängigkeiten des Projekts, laufen aber unabhängig voneinander. Eine Datei mit
`fn main()` ohne Attribute wird als ein einziger Ganzdatei-Test behandelt
(Exit-Code 0 bedeutet bestanden).

Siehe **[Tooling → Testing](/de/docs/tooling/testing)** für den vollständigen
Leitfaden oder **[Tooling → Property-Testing](/de/docs/tooling/property-testing)**
für eine tiefgehende Beschreibung des `@property`-Harness.

Tests ausführen:

```bash
verum test
verum test --filter "addition"             # nach Namen
verum test --tier integration              # nur integration/
verum test --tier aot                      # die Suite auf Stufe 1 ausführen
```

## Benchmarks {#benchmarks}

Benchmarks liegen in `benches/`:

```verum
@bench
fn sort_1000_random() using [Benchmark] {
    // Der Kontext ist `Benchmark`; `Bencher` ist das Objekt, das Sie erhalten.
    let xs = random_ints(1000);
    let mut b = Benchmark.new("sort_1000_random");
    b.iter(|| xs.clone().sort());
}
```

Ausführen:

```bash
verum bench
verum bench --filter "sort"
verum bench --baseline baseline
```

## Beispiele {#examples}

Ausführbare Beispiele liegen in `examples/`:

```
examples/
├── quickstart.vr       # verum run --example quickstart
└── http_server.vr      # verum run --example http_server
```

Jedes Beispiel ist ein vollständiges Verum-Programm (besitzt eine eigene `fn main`).

## Workspaces {#workspaces}

Workspaces mit mehreren Cogs teilen sich ein Lockfile und ein Build-Zielverzeichnis:

```
my-workspace/
├── verum.toml                 # Workspace-Wurzel
├── Verum.lock                 # gemeinsames Lockfile
├── target/                    # gemeinsames Build-Zielverzeichnis
├── core/
│   ├── verum.toml
│   └── src/lib.vr
├── api/
│   ├── verum.toml
│   └── src/main.vr
└── cli/
    ├── verum.toml
    └── src/main.vr
```

Workspace-Manifest:

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]

[workspace.dependencies]
# Gemeinsame Abhängigkeitsversionen
serde = "1.4"
http  = "0.8"
```

Einzelne Mitgliedsmanifeste können erben:

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[dependencies]
core  = { path = "../core" }
serde = { workspace = true }       # vom Workspace erben
http  = { workspace = true }
```

Siehe [tooling/build-system](/de/docs/tooling/build-system) für die
Workspace-Build-Semantik und [tooling/cog-packages](/de/docs/tooling/cog-packages)
für das Veröffentlichen.

## Arbeit zur Kompilierzeit — es gibt kein Build-Skript {#compile-time-work-there-is-no-build-script}

Verum hat **kein `build.vr`**, und die beiden Aufgaben, die ein Build-Skript
üblicherweise übernimmt, werden stattdessen in gewöhnlichem Quellcode gelöst. Das
ist ein bewusster Unterschied zu Cargo: Ein Build-Skript ist ein zweites Programm
in einer zweiten Konventionssprache, dessen Ausgabe der Type-Checker nicht sehen
kann. Beide unten gezeigten Alternativen werden von demselben Compiler geprüft, der
auch den Rest des Cogs prüft.

**Das Linken einer nativen Bibliothek** ist deklarativ — `@ffi` benennt die
Bibliothek, `extern` deklariert ihre Symbole, und die Linker-Zeile wird aus dem
abgeleitet, was das Modul tatsächlich verwendet:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Das Lesen eines Assets zur Kompilierzeit** ist eine `meta`-Funktion. Sie läuft
während der Kompilierung mit dem `BuildAssets`-Kontext, der schreibgeschützt ist
— `load`, `load_text`, `exists`, `list_dir`, `metadata`, `project_root`,
`asset_dirs` — und meldet über `CompileDiag`, sodass ein fehlendes Asset ein
Kompilierfehler an einem Quellcode-Span statt einer Meldung auf stderr ist:

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{Span};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", Span.call_site());
            ""
        }
    }
}
```

`BuildAssets` kann nicht schreiben und nicht außerhalb der Projektgrenze lesen:
Pfade mit `..` werden abgewiesen. Eine `meta`-Funktion, die Code erzeugen muss,
gibt einen `TokenStream` zurück — siehe
[meta/overview](/de/docs/language/meta/overview).

## Das `target/`-Verzeichnis {#the-target-directory}

`target/` enthält alle Build-Artefakte. Das Layout:

```
target/
├── debug/              # Ausgabe von `verum build`
│   ├── my-project      # Binärdatei (oder my-project.cog für Bibliotheken)
│   └── deps/           # Objektdateien pro Cog
├── release/            # Ausgabe von `verum build --release`
├── doc/                # Ausgabe von `verum doc` (HTML-Dokumentation)
├── proof-cache/        # SMT-Solver-Memos (beschleunigen erneute Verifikation)
└── expand/             # Ausgaben von `verum expand` (Makro-Expansionen)
```

`target/` kann bedenkenlos gelöscht werden; es wird von Grund auf neu erzeugt.
`proof-cache/` lohnt sich aufzubewahren — darin liegen zwischengespeicherte
SMT-Ergebnisse, die nachfolgende Verifikationen beschleunigen.

## Ignore-Muster {#ignore-patterns}

Eine minimale `.gitignore`:

```
target/
Verum.lock              # Anwendungen: einchecken  |  Bibliotheken: nicht einchecken
```

Checken Sie `Verum.lock` bei Anwendungen ein (reproduzierbare Builds); lassen Sie es
bei Bibliotheken weg (Aufrufer wählen ihre eigenen Abhängigkeitsversionen).

## Minimale `verum.toml` {#verum-toml-minimum}

Das absolute Minimum sind vier Zeilen:

```toml
[cog]
name = "hello"
version = "0.1.0"
edition = "2026"
```

Keine `src/main.vr`? `verum new hello` erzeugt beides.

## Weiter {#next}

- **[Hallo, Welt](/de/docs/getting-started/hello-world)** — ein laufendes
  Programm bauen.
- **[Sprachtour](/de/docs/getting-started/tour)** — in 10 Minuten durch die
  Sprachfeatures.
- **[tooling/build-system](/de/docs/tooling/build-system)** — wie `verum build`
  funktioniert, Profile, Targets.
- **[tooling/cog-packages](/de/docs/tooling/cog-packages)** — Cogs
  veröffentlichen und verwenden.
- **[reference/verum-toml](/de/docs/reference/verum-toml)** — jedes
  Manifest-Feld.
- **[language/modules](/de/docs/language/modules)** — das vollständige Bild
  zu Modulen und Sichtbarkeit.
