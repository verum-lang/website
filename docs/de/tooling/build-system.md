---
sidebar_position: 2
title: "Build-System"
description: "Verum-Dokumentation: Build-System."
locale: "de"
canonicalId: "tooling/build-system"
canonicalSha256: "124e260b014778c0"
slug: "/de/docs/tooling/build-system"
---

# Build-System {#build-system}

`verum build` führt die vollständige Kompilierungspipeline (siehe
[Architektur](/de/docs/architecture/compilation-pipeline)) mit inkrementeller
und paralleler Ausführung aus.

## Schnellstart {#quick-start}

Prüfen Sie ein minimales eigenständiges Modul mit Compile-Zeit-Konstanten (`const`)
und Quellcode-Metadaten (`@file()`) entweder unter `verum run --interp` oder `verum build`:

```verum
const PROFILE_TIER: Int = 1;

fn main() {
    assert_eq(PROFILE_TIER, 1);
    assert(@file().len() > 0);
    print(f"build-system ok: tier={PROFILE_TIER}");
}
```

## Profile {#profiles}

Drei integrierte Profile:

- **`dev`** (Standard) — schnelle Kompilierung, Debug-Informationen, CBGR aktiv, `@verify(runtime)`.
- **`release`** — LLVM `-O3` (Standard), optionales LTO (`--lto` / `[linker].lto`), Escape-hochgestuftes CBGR (`--cbgr` / `[cbgr]`).
- **`bench`** — Release-Optimierungen mit beibehaltenen Debug-Symbolen für das Profiling.

### Profilvergleich {#profile-comparison}

| Profil | Aufruf | Optimierungen | Debug-Informationen | CBGR- & Verifikationsstandard |
|---|---|---|---|---|
| `dev` | `verum build` | Schnelle Kompilierung (`opt_level = 0`) | Aktiviert | Vollständige CBGR-Prüfungen, `@verify(runtime)` |
| `release` | `verum build --release` | `-O3` (Standard) + `--lto` / `[linker].lto` | Deaktiviert | Escape-hochgestuftes CBGR |
| `bench` | `verum bench` | `-O3` | Aktiviert (für Profiler) | Release-Optimierungen mit Symboltabellen |

Auch mit `opt_level = 0` verwendet `verum build --release` die Einstellungen aus `[profile.release.linker]` und schreibt die ausführbare Datei nach `target/release/`. Das Profil `dev` verwendet `[profile.dev.linker]` und `target/debug/`.

Das vollständige Manifest-Schema (`[profile.*]`, `[linker]`, `[runtime]`, `[verify]`) finden Sie in der **[`verum.toml`-Referenz](/de/docs/reference/verum-toml)**.

Anpassung in `verum.toml` (`[profile.<name>]`-Felder aus `Profile`):

```toml
[profile.release]
opt_level     = 3              # 0 | 1 | 2 | 3
debug         = false
incremental   = false          # sauberen Build bei jeder Änderung erzwingen

[profile.release.linker]
lto           = "thin"         # none | thin | fat (aktive LTO-Steuerung)

[verify]
default_strategy  = "formal"
solver_timeout_ms = 10_000
```

`[profile.<name>]` parst aus Gründen der Manifest-Kompatibilität auch `lto`,
`codegen_units` und `cbgr_checks`, diese drei Profile-Schlüssel sind jedoch noch
nicht mit `NewCompilerOptions` verdrahtet — konfigurieren Sie LTO über `--lto`
oder `[linker].lto` / `[profile.release.linker].lto` und den CBGR-Modus über
`--cbgr` oder `[cbgr]`.

## Inkrementelle Kompilierung {#incremental-compilation}

Kompilierungs-Caches verteilen sich auf dedizierte Verzeichnisse unter
`target/` und `.verum/`:

- `target/.verum-cache/core/` — Cache für das vorkompilierte Stdlib-Core-Archiv.
- `target/.verum-check-cache/v1.bin` — inkrementeller Prüf-Cache, geschlüsselt
  nach Quellcode- und Abhängigkeits-Digests.
- `target/aot-object-cache/` — zwischengespeicherte AOT-Objektdateien.
- `.verum/verify-cache` — zwischengespeicherte SMT-Verifikationsurteile.

Siehe **[Architektur → Inkrementelle Kompilierung](/de/docs/architecture/incremental-compilation)**
für die genauen Invalidierungsregeln.

## Parallelität {#parallelism}

- **Inferenz**: modulweise parallel über `rayon`.
- **VBC- & LLVM-Codegen**: paralleles Lowering und LLVM-Backend-Passes über
  Module/Funktionen hinweg.
- **SMT-Verifikation**: pro Verifikationsverpflichtung parallel, gemeinsamer Cache.

`verum build -j 16` legt den Parallelitätsgrad explizit fest.

## Cross-Kompilierung {#cross-compilation}

`--target <triple>` wählt das Ziel für die Codegenerierung und hat Vorrang vor `[llvm].target_triple` in `Verum.toml`. `[linker].target` allein ändert das Ziel der Codegenerierung nicht. Standard ist die Hostplattform. Für eine ausführbare Datei muss auch der Linker das Ziel unterstützen. Um den Code zu untersuchen oder den Linker des Boardherstellers zu verwenden, beenden Sie den Build vor dem Linken.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target thumbv7em-none-eabi --target-cpu cortex-m4 --emit-obj -o target/board.o
verum build --target riscv32-unknown-elf --target-cpu generic-rv32 \
  --target-features=+m,+c --emit-asm --output target/rv32.s
```

Für ein statisches ELF-Firmwareabbild mit `verum build --target thumbv7em-none-eabi` geben Sie beide Boarddateien in `Verum.toml` an. Relative Pfade beziehen sich auf das Manifestverzeichnis.

```toml
[linker]
use_lld = true
linker_script = "board.ld"
startup_object = "startup.o"
entry_point = "Reset_Handler"
```

`board.ld` beschreibt die Speicheraufteilung. Die verschiebbare Objektdatei `startup.o` muss zum Ziel passen, den Reset-Handler exportieren und aus einem ausführbaren Abschnitt auf `verum_main` verweisen. Geben Sie den Handler in `entry_point` oder mit `ENTRY(Reset_Handler)` im Skript an. Bei Thumb muss Bit 0 der Einsprungadresse gesetzt sein.

Verwenden Sie den integrierten ELF-Linker LLD und entfernen Sie die Umgebungsvariable `VERUM_USE_SYSTEM_LINKER`. Lassen Sie Bibliotheken, Suchpfade, Exporte, `extra_flags`, Linker-LTO und `--strip` weg. Beim Linken wird die ELF-Struktur geprüft. Testen Sie Start und Speicherinitialisierung auf dem Board.

[Installation → Verum-Programme cross-kompilieren](/de/docs/getting-started/installation#cross-compiling-verum-programs)

## Build-Skripte — absichtlich nicht vorhanden {#build-scripts-there-are-none-on-purpose}

Verum hat kein `build.vr` und keine Build-Skript-Phase. Ein Build-Skript
ist ein zweites Programm, das der Typprüfer nicht sehen kann und das über
stdout-Konventionen mit dem Build kommuniziert; die beiden Anwendungsfälle,
für die es normalerweise eingesetzt wird, sind hier stattdessen erstklassige
Sprachkonstrukte.

**Native Bibliotheken** werden dort deklariert, wo sie verwendet werden, und die
Linker-Zeile ergibt sich direkt aus der Deklaration:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Einlesen von Assets zur Kompilierzeit und Codegenerierung** sind `meta`-Funktionen,
die während der Kompilierung laufen und wie jede andere Funktion typgeprüft werden.
`BuildAssets` ist schreibgeschützt und auf das Projektverzeichnis beschränkt;
`CompileDiag` verwandelt eine fehlende Eingabe in eine echte Diagnosemeldung
statt in einen fehlgeschlagenen Prozess:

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

Siehe [meta/staging](/de/docs/language/meta/staging) dafür, wann eine
`meta`-Funktion ausgeführt wird, und [meta/token-api](/de/docs/language/meta/token-api)
für das Generieren von Code statt des Einlesens von Daten.

## Features {#features}

Feature-Flags im Cargo-Stil:

```toml
[features]
default = ["std", "tls"]
std = []
tls = ["openssl"]
gpu = ["opencl"]
```

```bash
verum build --features gpu
verum build --no-default-features
verum build --all-features
```

## Linken {#linking}

CLI-Flags decken die gängigen Fälle ab; der Manifest-Abschnitt `[linker]`
übernimmt plattformspezifische Überschreibungen.

**Schnellschalter** (1-zu-1-Entsprechung zu CLI-Flags):

```bash
verum build --lto thin            # Link-Time-Optimierung
verum build --lto full            # maximale Gewinne, längeres Linken
verum build --static-link         # statisches Linken anfordern; Ausgabe prüfen
verum build --strip               # alle Symbole entfernen
verum build --strip-debug         # nur Debug-Informationen entfernen, Namen behalten
```

**Manifest-Abschnitt**:

```toml
[linker]
# Globale Standardwerte
extra_flags = ["-Wl,--as-needed"]
libraries   = ["m", "pthread"]

# Plattformspezifische Überschreibungen — werden beim passenden Target
# mit den globalen Standardwerten zusammengeführt.
[linker.macos]
extra_flags = ["-framework", "CoreFoundation"]

[linker.linux]
libraries   = ["dl", "rt"]

[linker.windows]
libraries   = ["kernel32", "user32"]
```

Explizit angeforderte Fremdbibliotheken bleiben Abhängigkeiten des Programms.
Weder `--static-link` noch die statische Einbindung einer Fremdbibliothek belegen
[Zero-libc-Konformität](/de/docs/architecture/no-libc-architecture).

Profilgebundene Überschreibungen (Produktionsoptimierungen greifen nur in `release`):

```toml
[profile.release.linker]
lto   = "full"
strip = true
```

Prioritätsreihenfolge für einen bestimmten Build: `CLI-Flag > [profile.<active>.linker] > [linker.<os>] > [linker] > Standard`.

## Zwischenartefakte ausgeben {#emitting-intermediate-artefacts}

Wenn Sie die Ausgabe des Compilers Schritt für Schritt inspizieren müssen:

```bash
verum build --emit-obj -o target/program.o
verum build --emit-asm --output target/program.s
verum build --emit-llvm     # → *.ll    (LLVM IR, menschenlesbar)
verum build --emit-bc       # → *.bc    (LLVM-Bitcode, für externes LTO)
verum build --emit-types    # → quellnahe *.vtyp (eingeschränkter Typ-Snapshot)
verum build --emit-vbc      # → *.vbc.txt (VBC-Disassemblierung)
verum build --keep-temps    # temporäre Dateien nach dem Build nicht löschen
```

Ohne `-o` oder `--output` steht die Datei `.o` oder `.s` neben der einzelnen Quelldatei. Bei Projekten schreibt `--emit-obj` nach `target/debug/<cog>.o` oder `target/release/<cog>.o`. `--emit-asm` erzeugt `src.s` neben dem Verzeichnis `src/`.

`--emit-obj` und `--emit-asm` beenden den Build vor dem Linken. Verwenden Sie `--emit-obj` getrennt von `--emit-asm`, `--emit-llvm`, `--emit-bc` und `--emit-vbc`. Mit `--emit-llvm` oder `--emit-bc` kann der Linkschritt weiterhin folgen.

`--emit-types` exportiert einen optionalen `.vtyp`-Snapshot neben der Eingabequelle.
Sein Quellextraktor unterstützt eine eingeschränkte Menge expliziter Typannotationen.
Er meldet einen Fehler für Verträge, die er nicht bewahren kann, einschließlich
generischer oder kontextabhängiger Deklarationen, inferierter Rückgabetypen und
importierter Deklarationsidentitäten. Auch das implizite Prelude ist ein Import,
sodass gewöhnliche Module, die es verwenden, von diesem Exporter noch nicht
unterstützt werden. Ein Exportfehler darf nicht als erfolgreicher Snapshot gewertet
werden. VBC-Archive der Standardbibliothek und deren Metadaten für die Typprüfung
verwenden getrennte Formate.

## Qualitätsverlust ist ein Build-Fehler {#degradation-is-a-build-error}

Wenn der Compiler eine Aufgabe nicht sauber erledigen kann, bricht er ab, statt
etwas zu erzeugen, das sich linken lässt und sich dann merkwürdig verhält. Zwei Beispiele:
Eine fehlschlagende Monomorphisierung lässt generische Aufrufstellen auf den
gelöschten Rumpf auflösen, und eine Signaturkollision hinterlässt eine Funktion, die
ohne ihren Rumpf deklariert ist — das Binärprogramm linkt, der Aufruf findet Datenmüll.
Beides lässt den Build fehlschlagen, und die Fehlermeldung nennt die betroffene Stelle.

Falls Sie das ältere, nachgiebigere Verhalten benötigen — etwa beim Eingrenzen
einer vorgelagerten Änderung oder beim Ausliefern eines Builds, bei dem eine
einzelne beeinträchtigte Stelle verstanden und akzeptabel ist — fordern Sie es
explizit an:

```bash
verum build --lenient          # beeinträchtigte Stellen warnen statt abzubrechen
```

Das Flag gilt prozessweit und ist bewusst explizit: Beheben Sie bevorzugt die
gemeldete Stelle und behalten Sie `--lenient` dem Fall vor, in dem Sie entschieden
haben, dass der Qualitätsverlust dieses eine Mal akzeptabel ist.

## Ausgabe {#output}

```
target/
├── debug/
│   ├── myprog                     # ausführbare Datei
│   └── deps/                      # Abhängigkeitsartefakte
├── release/
│   └── myprog                     # optimiertes natives Binary
├── bench/drivers/                 # durch `verum bench --aot` synthetisierte Treiber
├── test/
│   └── pbt-regressions.json       # PBT-Regressionsdatenbank
├── aot-object-cache/              # Cache für AOT-Objektdateien
├── .verum-cache/core/             # Cache für die vorkompilierte Stdlib-Core-Bibliothek
└── .verum-check-cache/v1.bin      # inkrementeller Prüf-Cache
```

`verum test --coverage` erfasst Verzweigungs- und Zeilenzähler im Speicher
über `__verum_coverage_counters`, statt LLVM-`.profraw`- / `.profdata`-Dateien
unter `target/test/coverage/` auszugeben.

## `cargo`-ähnlicher Workspace {#cargo-like-workspace}

```toml
# verum.toml im Workspace-Wurzelverzeichnis
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["scratch/*"]
```

`WorkspaceConfig` (`verum workspace`) liest derzeit `members` und `exclude`.
Schlüssel wie `default-members` und `[workspace.dependencies]` sind noch nicht in
`Config::load` verdrahtet. Workspace-Mitglieder teilen sich eine Lockfile.

## Siehe auch {#see-also}

- **[Cog-Pakete](/de/docs/tooling/cog-packages)** — Distribution.
- **[verum.toml-Referenz](/de/docs/reference/verum-toml)** — Manifest-Schema.
- **[Architektur → Kompilierungspipeline](/de/docs/architecture/compilation-pipeline)**
  — was `verum build` tatsächlich tut.
