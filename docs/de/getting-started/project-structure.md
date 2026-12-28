---
sidebar_position: 6
title: Projektstruktur
description: Anatomie eines Verum-Projekts – Dateien, Module, Sichtbarkeit und Workspaces.
locale: "de"
canonicalId: "getting-started/project-structure"
canonicalSha256: "ac9ca3dfc4318729"
slug: "/de/docs/getting-started/project-structure"
---

# Projektstruktur {#project-structure}

Ein Verum-Projekt wird als **Cog** bezeichnet. Diese Seite behandelt den Aufbau, das
Manifest, das Modulsystem und wie all das zusammenspielt.

## Anatomie eines Cogs {#anatomy-of-a-cog}

Nach `verum new my-project --profile application`:

```
my-project/
├── verum.toml            # Paket-Manifest (akzeptiert auch Verum.toml)
├── README.md             # automatisch erzeugt
├── .gitignore            # automatisch erzeugt
├── src/
│   └── main.vr           # Einstiegspunkt
├── tests/
│   └── main_test.vr      # Integrationstests
├── benches/              # integrierte Benchmarks (verum bench)
└── examples/             # ausführbare Beispiele
```

Wenn das Projekt wächst, organisieren Sie `src/` in Module – `.vr`-Dateien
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

Optionale Unterbäume auf Projektebene, die vom Build-System erfasst werden:

| Verzeichnis   | Zweck                                               |
|---------------|-----------------------------------------------------|
| `tests/`      | Integrationstests – eine Datei pro Binary           |
| `benches/`    | Integrierte statistische Benchmarks, ausführbar mit `verum bench` |
| `examples/`   | Ausführbare Beispiele, ausführbar mit `verum run examples/<name>.vr` |
| `proofs/`     | Optionales Verzeichnis für Theorem-Zertifikate (`verum elaborate-proof` schreibt standardmäßig in `<source-dir>/elaborated/*.vproof`; überschreibbar mit `--output-dir`; allgemeiner Export für Fremdprojekte ist nicht verfügbar) |
| `target/`     | Build-Artefakte (in `.gitignore`): `debug/`, `release/`, `doc/`, plus `target/.verum_cache/closure-hashes/`, wenn `--closure-cache` verwendet wird. Der Standard-Verifikations-Cache liegt unter `.verum/verify-cache` (konfigurierbar über `[verify].cache_dir`). |
| `verum.lock`  | Abhängigkeits-Lock-Datei (großgeschriebenes `Verum.lock` wird ebenfalls erkannt) |

Nur drei Dinge sind erforderlich: `verum.toml`, `src/` und entweder
`main.vr` oder `lib.vr` innerhalb von `src/`.

## `verum.toml` – das Manifest {#verum-toml-the-manifest}

Das Manifest beschreibt die Identität und die Abhängigkeiten des Cogs. Die CLI
prüft zuerst auf `Verum.toml` und fällt auf `verum.toml` zurück (das
`verum new` derzeit erzeugt). Führen Sie genau ein Manifest pro Projekt.

:::info{title="Core-Standardbibliothek vs. externe Abhängigkeiten"}
`core` (Verums Standardbibliothek) ist vorkompiliert und in der `verum`-Toolchain gebündelt — Sie können `mount core.*` verwenden, ohne externe Pakete herunterzuladen. Vorlagen wie `verum new` verzeichnen möglicherweise weiterhin `stdlib = "0.1"` als Kompatibilitätsmarkierung in `[dependencies]`, während Cogs von Drittanbietern über Registry-Versionen, lokale `path`-Einträge oder `git`-Koordinaten aufgelöst werden.
:::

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
# `strict_codegen` und `windows_subsystem` sind in der Codegenerierung aktiv;
# `target`, `opt_level`, `incremental`, `lto`, `codegen_units` und `panic`
# sind zukunftsgerichtet (aktive Steuerungen: [llvm].target_triple / --target,
# [profile.*] und [linker].lto).
target       = "native"        # "native" = Host
opt_level    = 2               # 0..3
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
cbgr_mode            = "mixed"   # managed | checked | mixed | unsafe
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
application`, gekürzt für bessere Lesbarkeit. Das vollständige Schema umfasst
zusätzliche Abschnitte für `[codegen]`, `[meta]`, `[protocols]`,
`[context]`, `[safety]`, `[test]`, `[debug]`, `[lsp]`, `[registry]`
und `[verify.modules]`.

`[verify].default_strategy` akzeptiert die neun Werte `runtime`, `static`,
`formal`, `proof`, `fast`, `thorough`, `reliable`, `certified` und
`synthesize` (jeder andere Wert lässt die Manifest-Validierung fehlschlagen).
`[profile.*].verification` akzeptiert `none`, dieselben neun Strategien
sowie die kleingeschriebenen Schreibweisen ohne Unterstrich `complexitytyped`,
`coherentstatic`, `coherentruntime` und `coherent` (es gibt keine Profilstufe
`assume`). Alle dreizehn Strategien – einschließlich der Schreibweisen mit
Unterstrich `complexity_typed`, `coherent_static`, `coherent_runtime` und
`coherent` – sowie der audit-verfolgte `assume`-Notausgang stehen auf
quellseitigen `@verify(...)`- / `@assume(...)`-Attributen zur Verfügung.
(Für die CBGR-Richtlinie akzeptiert `[runtime].cbgr_mode` die Werte `managed`,
`checked`, `mixed` oder `unsafe`, während `[profile.*].cbgr_checks` die Werte
`all`, `optimized`, `proven` oder `audit-points` akzeptiert.) Siehe
[graduelle Verifikation](/de/docs/verification/gradual-verification), um zu erfahren,
was jede Strategie bewirkt.

Siehe [reference/verum-toml](/de/docs/reference/verum-toml) für das vollständige
Schema und jedes konfigurierbare Feld.

### Profile {#profiles}

`[language].profile` wählt die standardmäßigen Sprachfähigkeiten und
Verifikationseinstellungen für das Projekt aus:

| Profil | `unsafe`-Blöcke | Standardverifikation (`dev` / `release`) | Typischer Einsatz |
|--------|-----------------|------------------------------------------|-------------------|
| `application` (Standard) | Nicht erlaubt | `runtime` / `runtime` | Dienste, CLIs, Web-APIs (standardmäßig sicher). |
| `systems` | Erlaubt | `runtime` / `runtime` | Allokatoren, Treiber, FFI, OS- und systemnaher Code. |
| `research` | Nicht erlaubt | `formal` / `certified` | Abhängige Typen, formale Beweise, SMT-intensive Arbeit. |

Überschreiben Sie jede einzelne Einstellung in `[verify]`, `[safety]`, `[llvm]`,
`[linker]` oder `[profile.*]`.

## Das Modulsystem {#the-module-system}

### Moduldateien {#module-files}

Der Cog-Name im Manifest bestimmt den ersten Teil jedes Modulpfads.
Bei einem Cog namens `my-project` registriert der Compiler `src/main.vr` als
`my_project.main` und `src/model.vr` als `my_project.model`. Das Umbenennen des
Checkout-Verzeichnisses lässt beide Pfade unverändert. Eine verschachtelte Datei fügt
für jedes Verzeichnis ein Segment hinzu. Beispielsweise gehört `my_project.handlers` zu `src/handlers/mod.vr`.

Ein verschachteltes Cog hat einen eigenen Quellbaum. Wenn Sie ein Projekt bauen oder
ausführen, beginnt der Compiler bei der aufgelösten Einstiegsdatei und beendet das
Sammeln von Geschwistermodulen, sobald er ein Verzeichnis mit einer eigenen `verum.toml` oder
`Verum.toml` erreicht. Sie können dort ein zweites Projekt ablegen, ohne dessen
Funktionen oder dessen `main` zum übergeordneten Cog hinzuzufügen.

### Module einbinden {#mounting-modules}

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

Binden Sie die Funktion in `src/main.vr` ein. Der Typ von `reading` ergibt sich aus seiner
Rückgabesignatur, sodass der Aufrufer das Feld verwenden kann, ohne `Reading`
separat einzubinden.

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

Führen Sie aus dem Verzeichnis, das das Manifest enthält, `verum check` und anschließend
`verum run --tier interpret` aus. Das Programm gibt `42` aus. Entfernen Sie `public(cog)`
aus der Felddeklaration und prüfen Sie erneut. Der Compiler meldet `E202` beim
Feldzugriff, da `value` nun privat für `my_project.model` ist.

### Pfade {#paths}

| Wurzel | Bedeutung |
|--------|-----------|
| `cog` | Das Wurzelmodul des aktuellen Cogs |
| `self` | Das aktuelle Modul |
| `super` | Das übergeordnete Modul |

:::note{title="crate wird derzeit ebenfalls geparst"}
`crate` wird zum selben Token wie `cog` gelext, sodass `crate.types.User` und
`public(crate)` akzeptiert werden. `cog` ist der kanonische Name: So wird
die Einheit genannt, das geben Diagnosen aus und das spezifiziert
die Grammatik. Schreiben Sie `cog`.
:::

### Sichtbarkeit {#visibility}

Sichtbarkeit gehört zu jeder Deklaration. `public` ist das kanonische
Schlüsselwort (`pub` wird als Synonym akzeptiert); eine nicht markierte Deklaration ist
privat.

Der Modulzugriffsprüfer wendet diese Regeln an, wenn ihn ein Element erreicht:

| Modifikator | Zugänglich von |
|-------------|----------------|
| `public` | Jedem Modul. |
| `public(cog)` | Modulen im selben Cog. |
| `public(super)` | Nur dem unmittelbar übergeordneten Modul. |
| `public(in net)` | Dem benannten Modul und seinem Unterbaum. |
| `private` oder kein Modifikator | Nur dem definierenden Modul. |
| `internal` oder `protected` | Im aktuellen Prüfer nur dem definierenden Modul. |

`internal` unterscheidet sich von `public(cog)`. `protected` gewährt über diese Prüfung
keinen Zugriff für implementierende Typen oder Untermodule. Die Quellexport-Extraktion
kann eingeschränkte Deklarationen ablehnen, bevor deren Geltungsbereich geprüft wird; das Laden von Projekten
und qualifizierter Zugriff unterliegen ebenfalls Einschränkungen. Siehe
[Module → Sichtbarkeit](/de/docs/language/modules#visibility), bevor Sie sich auf einen
Modifikator verlassen, um eine Importgrenze zu ziehen.

## Einstiegspunkte {#entry-points}

Wenn Sie eine Quelldatei an `verum run --tier interpret` übergeben, sucht der
Interpreter im Modul dieser Datei nach `main`. Eine Geschwisterdatei kann
Deklarationen für das Programm bereitstellen, ohne als Einstiegspunkt zu
übernehmen. Bei einem regulären Modul ohne `main` meldet der Befehl einen
Fehler. Ausführbare Skripte können weiterhin Top-Level-Anweisungen verwenden.

- **Binaries** (`verum new my-app`, Standard `--template binary`):
  kompilieren `src/main.vr` zu einer ausführbaren Datei. Der Einstiegspunkt ist `fn main()`,
  das auch `async` sein kann.
- **Bibliotheken** (`verum new my-lib --lib` oder `--template library`):
  kompilieren `src/lib.vr` zu einem wiederverwendbaren Cog.
- **Beides**: Ein Cog kann sowohl `src/main.vr` als auch `src/lib.vr` enthalten.
- **Sprachprofil** (`[language].profile`: `application`, `systems`
  oder `research`) ist orthogonal zum Binary- bzw. Bibliotheks-Layout.

Eine minimale `main.vr`:

```verum
fn main() {
    print("Hello, World!");
}
```

Eine minimale `lib.vr`:

```verum
public type UserId is (Int) { self > 0 };

public fn create_user(name: Text) -> User { ... }
```

## Tests {#tests}

Tests befinden sich in `tests/`. Drei Stile, alle automatisch erkannt:

```verum
// tests/arith.vr

// Einfacher Unit-Test — besteht genau dann, wenn kein Panic auftritt.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// Eigenschaftsbasierter Test — der Harness erzeugt standardmäßig 256 zufällige
// List<Int>-Eingaben und schrumpft jeden Fehlschlag auf ein minimales Gegenbeispiel.
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// Parametrisierter tabellengetriebener Test — expandiert zu add[0]..add[2].
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Jede Datei wird als eigenständiges Top-Level-Programm kompiliert; sie teilen die
Abhängigkeiten des Projekts, laufen aber unabhängig voneinander. Eine Datei mit `fn main()`
ohne Attribute wird als ein Ganzdatei-Test behandelt (Exit-Code 0 bedeutet bestanden).

Siehe **[Tooling → Tests](/de/docs/tooling/testing)** für die vollständige Anleitung
oder **[Tooling → Eigenschaftsbasiertes Testen](/de/docs/tooling/property-testing)**
für eine ausführliche Darstellung des `@property`-Harness.

Tests ausführen:

```bash
verum test
verum test --filter "addition"             # Teilstring-Abgleich nach Namen
verum test --interp                        # Stufe-0-Interpreter (--tier interpret)
verum test --aot                           # Stufe-1-Native-AOT (--tier aot, Standard)
```

## Benchmarks {#benchmarks}

Verum enthält einen integrierten statistischen Benchmark-Harness (`verum bench`)
mit Aufwärmbudgets, adaptivem Sampling, Ausreißermeldungen und gespeicherten
Baselines. Benchmarks liegen in `benches/`:

```verum
@bench
fn sort_1000_random() {
    let mut xs = random_ints(1000);
    xs.sort();
}
```

`verum bench` erkennt nullstellige `@bench`-Funktionen automatisch und misst ihre
Laufzeit direkt (In-Process auf Stufe 0 mit `--interp`, oder standardmäßig über ein
synthetisiertes Treiber-Binary auf Stufe 1 AOT).

Ausführen:

```bash
verum bench
verum bench --filter "sort"
verum bench --save-baseline main
verum bench --baseline main
verum bench --interp                       # Stufe 0 In-Process (--tier interpret)
```

## Beispiele {#examples}

Ausführbare Beispiele liegen in `examples/`:

```
examples/
├── quickstart.vr       # verum run examples/quickstart.vr
└── http_server.vr      # verum run examples/http_server.vr
```

Jedes Beispiel ist ein vollständiges Verum-Programm (hat ein eigenes `fn main`).

## Workspaces {#workspaces}

Multi-Cog-Workspaces teilen sich eine Lock-Datei und ein Build-Target:

```
my-workspace/
├── verum.toml                 # Workspace-Wurzel
├── verum.lock                 # gemeinsame Lock-Datei (Verum.lock wird auch erkannt)
├── target/                    # gemeinsames Build-Target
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
```

Einzelne Mitglieds-Manifeste referenzieren lokale Geschwister-Cogs über `path` und
deklarieren externe Versionen explizit:

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
core  = { path = "../core" }
serde = "1.4"
http  = "0.8"
```

Siehe [tooling/build-system](/de/docs/tooling/build-system) für die
Workspace-Build-Semantik und [tooling/cog-packages](/de/docs/tooling/cog-packages)
für das Veröffentlichen.

## Arbeit zur Kompilierzeit – es gibt kein Build-Skript {#compile-time-work-there-is-no-build-script}

Verum hat **kein `build.vr`**, und die beiden Aufgaben, die ein Build-Skript
üblicherweise übernimmt, werden stattdessen in gewöhnlichem Quellcode erledigt. Dies ist ein
bewusster Unterschied zu Cargo: Ein Build-Skript ist ein zweites
Programm in einer zweiten Konventionssprache, dessen Ausgabe der
Typprüfer nicht sehen kann. Beide nachstehenden Alternativen werden von
demselben Compiler geprüft, der auch den Rest des Cogs prüft.

**Das Linken einer nativen Bibliothek** erfolgt deklarativ – `@ffi` benennt die
Bibliothek, `extern` deklariert ihre Symbole, und die Linker-Zeile wird
aus dem abgeleitet, was das Modul tatsächlich verwendet:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Das Lesen eines Assets zur Kompilierzeit** ist eine `meta`-Funktion. Sie läuft
während der Kompilierung mit dem Kontext `BuildAssets`, der
schreibgeschützt ist – `load`, `load_text`, `exists`, `list_dir`, `metadata`,
`project_root`, `asset_dirs` – und meldet Fehler über `CompileDiag`,
sodass ein fehlendes Asset ein Kompilierfehler an einem Span ist und keine
Meldung auf stderr:

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

`BuildAssets` kann nicht schreiben und nicht außerhalb der Projektgrenzen
lesen: Pfade, die `..` enthalten, werden abgewiesen. Eine `meta`-Funktion, die
Code erzeugen muss, gibt einen `TokenStream` zurück – siehe
[meta/overview](/de/docs/language/meta/overview).

## Das Verzeichnis `target/` {#the-target-directory}

`target/` enthält alle Build-Artefakte. Der Aufbau:

```
target/
├── debug/                      # Ausgabe von `verum build`
│   ├── my-project              # kompilierte Binärdatei (`target/<debug|release>/<cog.name>`)
│   └── deps/                   # Objektdateien pro Cog
├── release/                    # Ausgabe von `verum build --release`
├── cog-vbca/                   # Archive von `verum cog precompile` (`.vbca`)
├── doc/                        # Ausgabe von `verum doc` (HTML-Dokumentation)
└── .verum_cache/
    └── closure-hashes/         # inkrementeller Cache für `verum verify --closure-cache`
```

`target/` kann bedenkenlos gelöscht werden; es wird von Grund auf neu erzeugt.
Der standardmäßige festplattenbasierte Verifikations-Cache liegt außerhalb von `target/`
unter `.verum/verify-cache` (konfigurierbar über `[verify].cache_dir`) – ihn zu behalten,
beschleunigt nachfolgende Verifikationen.

## Ignoriermuster {#ignore-patterns}

Eine minimale `.gitignore`:

```
target/
verum.lock              # Anwendungen: committen  |  Bibliotheken: nicht committen
```

Committen Sie `verum.lock` (oder `Verum.lock`) für Anwendungen, um Builds
reproduzierbar zu halten; lassen Sie die Datei bei Bibliotheken weg, damit Konsumenten ihre eigenen
Abhängigkeitsversionen auflösen. Die CLI prüft zuerst auf `Verum.lock` und fällt auf
`verum.lock` zurück.

## Minimale verum.toml {#verum-toml-minimum}

Das minimale Projekt-Manifest deklariert die Identität des Cogs und das
Sprachprofil:

```toml
[cog]
name = "hello"
version = "0.1.0"

[language]
profile = "application"
```

Keine `src/main.vr`? `verum new hello` erzeugt beides.

## Weiterführende Themen {#next}

- **[Hallo, Welt](/de/docs/getting-started/hello-world)** – ein lauffähiges
  Programm erstellen.
- **[Sprachtour](/de/docs/getting-started/tour)** – die Sprachfeatures
  in 10 Minuten durchgehen.
- **[tooling/build-system](/de/docs/tooling/build-system)** – wie
  `verum build` funktioniert, Profile, Targets.
- **[tooling/cog-packages](/de/docs/tooling/cog-packages)** – Cogs
  veröffentlichen und verwenden.
- **[reference/verum-toml](/de/docs/reference/verum-toml)** – jedes
  Manifest-Feld.
- **[language/modules](/de/docs/language/modules)** – die vollständige
  Modul- und Sichtbarkeitsdarstellung.
