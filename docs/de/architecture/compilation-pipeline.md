---
sidebar_position: 2
title: Kompilierungspipeline
description: "Durchgängige Phasen des VBC-first-Compilers von Verum — Direkt-zu-AST-Parsing, Meta-Registrierung, Verifikation, semantische Analyse, VBC-Lowering, Monomorphisierung, Ausführung und Linking."
locale: "de"
canonicalId: "architecture/compilation-pipeline"
canonicalSha256: "7c64b6fb07dd72ae"
slug: "/de/docs/architecture/compilation-pipeline"
---

# Kompilierungspipeline {#compilation-pipeline}

Der Compiler besitzt eine **VBC-first-Architektur**: Jedes Programm wird
auf VBC-Bytecode abgesenkt, und VBC wird entweder interpretiert (Stufe 0)
oder über LLVM zu nativem Code kompiliert (Stufe 1). Die Orchestrierung
befindet sich in `verum_compiler::pipeline::CompilationPipeline`.

## Schnellstart {#quick-start}

Kompilieren und führen Sie ein Einzeldatei-Modul mit einem Verfeinerungstyp aus, sodass jede Pipeline-Phase — Parsen, Auflösen, Typprüfung, Verifikation, VBC-Lowering und Ausführung — durchgängig ausgeführt wird:

```verum
/// Single-file target exercising all compiler phases: lex, parse, resolve, typecheck, verify, lower, execute.
type NonZero is Int{!= 0};

fn checked_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let q = checked_div(84, 2);
    assert_eq(q, 42);
    print(f"compilation-pipeline ok: 84 / 2 = {q}");
}
```

## Fehlersuche nach Phase {#debugging-by-phase}

| Fehlersymptom | Pipeline-Phase | Zuständiges Crate | Diagnosebefehl / Flag |
|---|---|---|---|
| Syntax / unerwartetes Token / reserviertes Wort (`E071`) | Phase 1 (Lex & Parse) | `verum_lexer`, `verum_fast_parser` | `verum check --parse-only` |
| Unbekanntes `@macro`, Meta-Auswertung oder getaggtes Literal | Phasen 2–3 (Meta) | `verum_compiler::meta` | `verum check` + `CompileDiag` |
| Verfeinerungs- / `requires`- / `ensures`-Fehlschlag (`E500`) | Phase 3a (Verifikation) | `verum_verification`, `verum_smt` | `verum verify --dump-smt <DIR>` / `--profile-obligation` |
| Typfehler (`E400`), Protokoll (`E405`) oder Borrow (`E312`) | Phase 4 (Semantik) | `verum_types`, `verum_cbgr` | `verum check` / `verum explain E####` |
| `&checked T`-Escape-Fehler (`E310`) oder unerwartete CBGR-Prüfung | Phase 4 (CBGR-Escape) | `verum_cbgr` | `verum analyze --escape` |
| Undefinierter Kontext (`E605`) oder `Send`/`Sync`-Zurückweisung | Phasen 4b–4c | `verum_types` | `verum check` |
| VBC-Lowering / Interpreter-Trap oder AOT-LLVM-Codegen | Phasen 5–7 (Backend) | `verum_vbc`, `verum_codegen` | `verum run --interp` vs. `verum build --timings` |

## Grober Aufbau {#high-level-shape}

```mermaid
flowchart TD
    SRC[["Quelltext (.vr)"]]

    subgraph FE["FRONTEND · Phasen 0–4"]
        direction TB
        F0["0 · Stdlib-Vorbereitung<br/><i>eingebetteter VBC, über Builds hinweg zwischengespeichert</i>"]
        F1["1 · Lexikalische Analyse → Parsing<br/><i>verum_fast_parser</i>"]
        F2["2 · Meta-Registry + AST-Registrierung"]
        F29["2.9 · Safety Gate<br/><i>[safety] unsafe/ffi/capability</i>"]
        F3["3 · Makroexpansion + Literalverarbeitung"]
        F3A["3a · Vertragsverifikation (SMT)"]
        F3B["3b · Erneute Safety-Gate-Prüfung"]
        F4["4 · Semantische Analyse<br/><i>Typinferenz · CBGR</i>"]
        F4A["4a · Autodiff-Kompilierung"]
        F4B["4b · Validierung des Kontextsystems"]
        F4C["4c · Send/Sync-Validierung"]
        F4D["4d · Abhängigkeitsanalyse"]
        F4E["4e · Validierung der FFI-Grenze"]
        F0 --> F1 --> F2 --> F29 --> F3 --> F3A --> F3B --> F4 --> F4A --> F4B --> F4C --> F4D --> F4E
    end

    subgraph BE["VBC-BACKEND · Phasen 5–7"]
        direction TB
        B5["5 · VBC-Codegenerierung<br/><i>verum_vbc::codegen</i>"]
        B6["6 · VBC-Monomorphisierung"]
        B7{{"7 · Ausführung (zwei Modi)"}}
        B7A["Interpreter<br/><i>verum_vbc::interpreter</i>"]
        B7B["AOT<br/><i>VBC → LLVM IR → nativ<br/>VBC → MLIR → GPU</i>"]
        B75["7.5 · Finales Linking (nur AOT)"]
        B5 --> B6 --> B7
        B7 --> B7A
        B7 --> B7B
        B7B --> B75
    end

    OUT[["Ausführbare Datei (AOT) / interpretiertes Ergebnis"]]

    SRC --> FE
    FE -- "TypedAST" --> BE
    BE --> OUT
```

## Phasenübersicht {#phase-map}

| # | Phase | Parallel? | Wichtige Dateien |
|---|---|---|---|
| 0   | Stdlib-Vorbereitung                    | einmal pro Build       | `phases/phase0_stdlib.rs` |
| 1   | Lexikalische Analyse & Parsing         | pro Datei              | `verum_lexer`, `verum_fast_parser` |
| 2   | Meta-Registry & AST-Registrierung      | sequenziell            | `phases/meta_registry_phase.rs` |
| 2.9 | Safety Gate                            | pro Modul              | `phases/safety_gate.rs` — lehnt `unsafe` / `@ffi` anhand der `[safety]`-Konfiguration ab |
| 3   | Makroexpansion & Literalverarbeitung   | sequenziell            | `phases/macro_expansion.rs` |
| 3a  | Vertragsverifikation (SMT)             | pro Verpflichtung      | `phases/contract_verification.rs` (+ `contract_verification_diagnostics.rs`) |
| 3b  | Erneute Safety-Gate-Prüfung            | pro Modul              | Dasselbe Gate wie 2.9, erneut ausgeführt in `phase_type_check` für Defense-in-Depth |
| 4   | Semantische Analyse (Typen + CBGR)     | pro Modul              | `verum_types::infer`, `phases/semantic_analysis.rs` |
| 4 (ATS-V) | Architektonische Typprüfung      | pro Modul              | `pipeline/ats_v_phase.rs` (`CompilationPipeline::phase_ats_v`) — prüft `@arch_module(...)`-Deklarationen über `verum_kernel::arch_phase` |
| 4a  | Autodiff-Kompilierung                  | pro `@differentiable`  | `phases/autodiff_compilation.rs` |
| 4b  | Validierung des Kontextsystems         | pro Funktion           | `phases/context_validation.rs` — gesteuert durch `[context].enabled` |
| 4c  | Send/Sync-Validierung                  | pro Modul              | `phases/send_sync_validation.rs` |
| 4d  | Abhängigkeitsanalyse                   | pro Modul              | `phases/dependency_analysis.rs` — Durchsetzung des Zielprofils (`no_std` / `no_alloc`) |
| 4e  | Validierung der FFI-Grenze             | pro Modul              | `phases/ffi_boundary.rs` — gesteuert durch `[safety].ffi` |
| 4f  | Einstiegspunkt-Erkennung               | einmal pro Build       | `phases/entry_detection.rs` — wählt `fn main` oder den Skript-Wrapper |
| 4g  | Registrierung verifizierter Verträge   | einmal pro Build       | `phases/verified_contract.rs` (+ `phases/proof_verification.rs` / `proof_erasure.rs` für die Beweisseite) |
| 4h  | Bridge-Discharge-Prüfung               | pro Bridge             | `phases/bridge_discharge_check.rs` — löst Diakrisis-IOU-Axiome ein |
| 5   | VBC-Codegenerierung                    | pro Funktion           | `phases/vbc_codegen.rs`, `verum_vbc::codegen` |
| 5a  | CFG-Konstruktion                       | pro Funktion           | `phases/cfg_constructor.rs` (nur Verifikationspfad) |
| 5b  | Delegate-Expansion                     | pro Funktion           | `phases/delegate_expansion.rs` (Kompilierungspfad) |
| 6   | VBC-Monomorphisierung                  | pro Spezialisierung    | `phases/vbc_mono.rs` |
| 6a  | Optimierung (Verifikationspfad)        | pro Funktion           | `phases/optimization.rs` über `phases/mir_lowering.rs`-MIR — Bounds-Elim / CBGR-Elim / SMT-VC-Verpflichtungen liegen hier, NICHT auf dem Hauptpfad |
| 6b  | Verifikationsphase                     | pro Verpflichtung      | `phases/verification_phase.rs` — steuert den Verlauf der graduellen Verifikation + Capability-Router-Dispatch |
| 7   | Ausführung — Stufe 0 (Interpretation)  | pro Ziel               | `CompilationPipeline::phase_interpret` (`pipeline/interpreter.rs`) |
| 7   | Ausführung — Stufe 1 (AOT)             | pro Ziel               | `CompilationPipeline::run_native_compilation` (`pipeline/interpreter.rs`), `phases/codegen_tiers.rs` |
| 7.5 | Finales Linking                        | sequenziell            | `phases/linking.rs` + eingebettetes LLD |

:::note{title="MIR befindet sich *nicht* in der Hauptpipeline"}
Der Compiler enthält zwar MIR-Infrastruktur, diese wird jedoch ausschließlich
von den Subsystemen für **Verifikation** und **erweiterte Optimierung**
verwendet (Erzeugung von SMT-Verpflichtungen, verfeinerungsbewusste
Grenzwert-Eliminierung). Der Hauptkompilierungspfad verläuft über
**TypedAST → VBC → Ausführung**, niemals über MIR.
:::

## Phase 0 — Stdlib-Vorbereitung {#phase-0-stdlib-preparation}

Die normale Kompilierung verwendet eingebettete Metadaten der
Standardbibliothek für die Typprüfung und ein vorkompiliertes VBC-Archiv
für die Codegenerierung. Vollständige archivbasierte Modul-Registries
können innerhalb des Compilerprozesses wiederverwendet werden; eine auf
einen einzelnen Import-Abschluss beschränkte Registry wird nicht als
vollständige zwischengespeichert.

Ein explizit ausgewählter Quellbaum der Standardbibliothek wird in der
aktuellen Kompilierungssitzung geparst und registriert, wobei seine
Quelldatei-Identitäten erhalten bleiben. `verum check` lädt die
Deklarationen der Standardbibliothek und prüft Typen, ohne VBC zu
erzeugen oder auszuführen.

## Phase 1 — Lexikalische Analyse & Parsing {#phase-1-lexical-parsing}

- Tokenisierung über `verum_lexer` (nativer, handgeschriebener Scanner ohne externe Abhängigkeiten mit O(1)-begrenzten Stack-Frames).
- Prädiktives Recursive-Descent-Parsing über `verum_fast_parser` direkt in
  den Compiler-AST (`verum_ast::Module`).
- Erkennung von Einstiegspunkten (`main`, `@test`, `@bench`).

Das Parsing auf Dateiebene wird über mehrere Kerne parallelisiert.

:::note{title="AST des Kompilierungspfads vs. verlustfreier Syntaxbaum der IDE"}
`verum_fast_parser` parst direkt in den Compiler-AST und erstellt
**keinen** verlustfreien Red-Green-Syntaxbaum. Verlustfreie, inkrementelle
Red-Green-Bäume (`verum_parser` / `verum_syntax`, über `LosslessParser` und
`IncrementalDocument`) sind ausschließlich für IDE/LSP (`verum_lsp`)
gedacht und nicht Teil der Kompilierungspipeline.
:::

## Phase 2 — Meta-Registry & AST-Registrierung {#phase-2-meta-registry-ast-registration}

Registriert jedes `@derive`, jeden Tagged-Literal-Handler, jedes
`@verify`-Attribut und jede benutzerdefinierte `meta fn` in einer globalen
`MetaRegistry`. Dadurch wird Phase 3 reihenfolgeunabhängig — ein Makro
kann auf einen Typ verweisen, der erst weiter unten in derselben Datei
definiert ist.

Eingebaute `@name(...)`-Meta-Funktionen in Ausdrucksposition werden gegen
die einzige maßgebliche `verum_ast::meta_fn`-Registry validiert, die für
jeden Namen die Stelligkeit, die Argument-Erwartung pro Position und den
Implementierungsstatus festhält. Der Parser (`verum_fast_parser`), der
Type-Checker (`verum_types`) und der VBC-Codegenerator (`verum_vbc`)
konsultieren allesamt dieselbe Tabelle; Deklarationsattribute werden
gesondert validiert. Eine reservierte Meta-Funktion mit dem Status
`Unimplemented` wird direkt an der Aufrufstelle abgewiesen, statt
getypt oder stillschweigend abgesenkt zu werden.

## Phase 3 — Makroexpansion & Literalverarbeitung {#phase-3-macro-expansion-literal-processing}

- Prozedurale Makros (`@derive`, `meta fn` / `meta name(...)`,
  `@derive_macro`, `@tagged_literal` und `@interpolation_handler`).
- Parsing von Tagged Literals (`json#`, `sh#`, `sql#`, `rx#`, `url#`, …). In der
  Standard-CLI-Pipeline erhalten `json#` und `sh#` strukturelle Prüfungen zur
  Parse-Zeit, und `sh#` wird mit automatischem Shell-Argument-Escaping
  abgesenkt; andere Tags erfordern explizite Kompilierzeit-Handler oder
  Parser auf Bibliotheksebene statt einer automatischen Ablehnung durch die
  Pipeline (siehe **[Tagged Literals](/de/docs/language/tagged-literals)**).
- Durchsetzung der Hygiene für `quote` / Splice / `lift` (siehe
  **[Metaprogrammierung](/de/docs/language/meta/quote-and-hygiene)**).

Vertragsliterale (`contract#"..."`) werden hier geparst und in Phase 3a
verifiziert.

## Phase 3a — Vertragsverifikation {#phase-3a-contract-verification}

```
contract#"""ensures result >= 0"""  →  SMT-LIB-Verpflichtung  →  Solver  →  verifiziert
```

- Sammelt Vertragsverpflichtungen aus `contract#`-Literalen.
- Übersetzt nach SMT-LIB über `verum_smt::expr_to_smtlib`.
- Leitet je nach `@verify(...)`-Modus der Funktion an einen einzelnen
  Solver oder den Portfolio-Executor weiter.
- Lässt den Build bei einer Verletzung mit einem Gegenbeispiel fehlschlagen.

Dies läuft zwischen Phase 3 und Phase 4, da der Beweis eines Vertrags auf
reflektierte Prädikate verweisen kann, die in Phase 2 registriert wurden,
jedoch eingelöst werden muss, bevor der Type-Checker die annotierte
Funktion zu sehen bekommt.

## Phase 4 — Semantische Analyse {#phase-4-semantic-analysis}

Die Zulassung der Standardbibliothek und die gemeinsame Compiler-API teilen
sich einen geordneten Worker-Runner zur Quellprüfung. Der vollständige
Deklarationsgraph wird vor Beginn der Prüfung registriert. Jeder
Quell-Eigentümer erhält seinen eigenen Inferenz- und Solver-Zustand; die
Worker teilen sich den Deklarationsgraphen, nicht die inferierten
Bindungen. Unabhängige Modulfehler werden in Quellreihenfolge gesammelt,
auch wenn die Prüfung mehrere Worker nutzt.

Einbettende Aufrufer konfigurieren `CommonPipelineConfig.source_threads` mit
einer von null verschiedenen Worker-Begrenzung. Der Standardwert ist eins,
sodass eine Host-Anwendung gleichzeitige Kompilierungsanfragen koordinieren
kann. Die Produktion der Standardbibliothek verwendet
`verum stdlib precompile --threads N`. Diese Einstellungen parallelisieren
die Quellprüfung; VBC-Lowering und Archivveröffentlichung bleiben
sequenziell. Worker-Traces behalten den Tracing-Subscriber des Aufrufers
bei und benennen das Quellmodul.

- **Bidirektionale Typinferenz** (`verum_types::infer`).
- **Verfeinerungstypen** — werden wo möglich durch Flussanalyse
  eingegrenzt; ungelöste Prädikate werden in dieser Phase zu
  SMT-Verpflichtungen. Der `DependentVerifier` läuft hier als Teilschritt
  der semantischen Analyse, nicht als eigene spätere Phase.
- **Kontextklauseln** — `using [...]` wird aufgelöst;
  Capability-Subtyping wird geprüft.
- **CBGR-Analyse** — jedes `&T` erhält eine Stufen-Annotation
  (managed / checked / unsafe) durch die modulübergreifende
  Referenzanalyse-Suite, die in
  **[CBGR-Interna](/de/docs/architecture/cbgr-internals#compile-time-analysis-suite)**
  dokumentiert ist.
- **Cubical-Brücke** — `Type.Eq`-Werte werden vor der Unifikation über
  `verum_types::cubical_bridge` in kubische Terme übersetzt.

Verifikationsergebnisse, die in spätere Phasen einfließen, entstehen hier
als **Phase-4-Teilschritt für Verfeinerungen / DependentVerifier**, der
zusammen mit dem Phase-3a-Vertragsteilschritt alles abdeckt, was die
SMT-Schicht einlösen soll. Siehe
**[Verifikationspipeline](/de/docs/architecture/verification-pipeline)** für
die Solver-seitigen Interna.

## Phase 4a — Autodiff-Kompilierung {#phase-4a-autodiff-compilation}

Die [Autodiff-Phase](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/autodiff_compilation.rs)
liest Quell-AST-Module, baut Berechnungsgraphen für unterstützte
`@differentiable`-Funktionen auf und gibt Ableitungsfunktionen als
AST-Deklarationen aus. Diese Compiler-Transformation ist getrennt von der
Laufzeitaufzeichnung skalarer Arithmetik im Interpreter und vom
MLIR-GPU-Lowering.

Siehe [Automatische Differentiation](/de/docs/stdlib/math#layer-6-automatic-differentiation)
für die API und [Skalare Gradienten im Interpreter](/de/docs/stdlib/math#scalar-gradients-in-the-interpreter)
für das begrenzte Aufrufverhalten. Ein Gradientenergebnis des Interpreters
validiert weder generierte Ableitungs-Begleitfunktionen noch native
Differentiation.

## Phase 4b — Validierung des Kontextsystems {#phase-4b-context-system-validation}

Validiert, dass jede `using [...]`-Klausel auf jedem Aufrufpfad ein
passendes `provide` besitzt, erzwingt Capability-Abschwächung und weist
verbotene Laufzeitkontexte ab, die über negative Beschränkungen mit
`!Context` deklariert wurden (wie `!Network` oder `!Database`; die
Reinheit zur Kompilierzeit wird gesondert über Berechnungseigenschaften
mit `pure fn` geprüft).

Führt außerdem die `Send`/`Sync`-Durchsetzung für Werte durch, die eine
`spawn`-Grenze überschreiten.

`extern "C"`- / `ffi { ... }`-Verträge werden hier validiert —
Grenzverträge (`memory_effects`, `errors_via`, `@ownership`) müssen mit der
deklarierten Signatur konsistent sein.

Die Phasen 4a und 4b laufen nach der Kern-Typprüfung von Phase 4 parallel.

## Phase 5 — VBC-Codegenerierung {#phase-5-vbc-code-generation}

`phases/vbc_codegen.rs` senkt TypedAST Funktion für Funktion auf
VBC-Bytecode ab. Jede Funktion im Programm — einschließlich der Stdlib —
endet als VBC.

- **Opcodes**: der VBC-Befehlssatz (siehe [VBC-Bytecode](/de/docs/architecture/vbc-bytecode)).
- **CBGR-Opcodes**: Das stufenbewusste Lowering emittiert `Ref` / `RefMut`
  für Referenzen der Stufe 0, `RefChecked` für Stufe 1 (vom Compiler als
  sicher bewiesen) und `RefUnsafe` für Stufe 2.
- **Kubische Löschung (Erasure)**: Pfad-, Transport- und Univalenz-Terme
  werden auf Identität / No-Op abgesenkt (Beweislöschung ist standardmäßig
  über `[codegen] proof_erasure = true` aktiviert).

## Phase 6 — VBC-Monomorphisierung {#phase-6-vbc-monomorphization}

Generische Funktionen werden pro konkreten Argumenttypen spezialisiert.
Doppelte Instanziierungen werden über strukturelles Hashing dedupliziert,
und der Monomorphisierungs-Cache (`[codegen] monomorphization_cache = true`)
verwendet Spezialisierungen über inkrementelle Builds hinweg wieder.

## Phase 7 — Ausführung (Zwei-Stufen-Modell) {#phase-7-execution-two-tier-model}

### Stufe 0 — Interpretation {#tier-0-interpretation}

`phase_interpret` führt das VBC direkt mit vollständigen
Sicherheitsprüfungen aus. Wird verwendet für Einzeldatei-Aufrufe wie
`verum run app.vr`, `verum run --interp`, `verum test --interp`,
`verum bench --interp`, standardmäßig für `@property`-Tests, die
Ausführung in Verum Studio sowie die Auswertung von `meta fn` innerhalb
der Phasen 2–4.

### Stufe 1 — AOT {#tier-1-aot}

`run_native_compilation` senkt VBC → LLVM IR über
`verum_codegen::llvm::VbcToLlvmLowering` ab, führt die
Optimierungspipeline von LLVM aus, emittiert Objektdateien und übergibt
unten an **Phase 7.5 Linking**. Ausgelöst durch `verum build`,
`verum run --aot`, standardmäßige `verum test`- und `verum bench`-Läufe
oder `[codegen] tier = "aot"` in `Verum.toml` (der Standard für die
Projektausführung; setzen Sie `[codegen] tier = "interpret"` oder
übergeben Sie `--interp`, um ein Projekt über den Interpreter
auszuführen; explizite CLI-Flags überschreiben Manifest-Einstellungen).

:::note{title="Worker-Zaun vor LLVM"}
LLVM initialisiert seine Backend-Pass-Registry verzögert über
funktionslokale statische Variablen. Um diese Initialisierung im
parallelen Phasen-Pool frei von Wettlaufbedingungen zu halten,
initialisiert die Pipeline das Ziel auf dem Haupt-Thread, bevor ein
Worker gestartet wird, und setzt unmittelbar vor der Codegenerierung eine
Fan-out-/Fan-in-Barriere, sodass jeder Worker seine vorherige Phase
abgeschlossen hat, bevor LLVM berührt wird. Dadurch bleiben wiederholte
AOT-Builds auf jedem unterstützten Host deterministisch.
:::

### Dual-Path: GPU über MLIR {#dual-path-gpu-via-mlir}

Funktionen mit der Annotation `@device(GPU)` (oder automatisch
ausgewählte Funktionen, wenn Tensor-Operationen einen Kostenschwellenwert
überschreiten) durchlaufen stattdessen
`verum_codegen::mlir::VbcToMlirGpuLowering`: VBC → `verum.tensor` →
`linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal. **MLIR wird
ausschließlich für GPU eingesetzt** — CPU-Code läuft immer über LLVM.

## Phase 7.5 — Finales Linking (nur AOT) {#phase-7-5-final-linking-aot-only}

Verum enthält **eingebettetes LLD** und verfügt zudem über Link-Pfade über
Compiler-Treiber. Die endgültigen Abhängigkeiten richten sich nach dem
gewählten Pfad und den Ziel-Eingaben.

- **AOT-Zero-libc-Vertrag**: Emittierte Laufzeit-Intrinsics müssen direkte
  Syscalls unter Linux/FreeBSD, `libSystem` unter macOS sowie
  `kernel32`/`ntdll` unter Windows verwenden — ohne glibc, musl oder eine
  Windows-CRT. Aktuelle Laufzeit- und Linker-Pfade erfüllen diese
  Anforderung noch nicht alle; prüfen Sie die tatsächliche Ausgabe. Siehe
  **[Zero-libc-Architektur](/de/docs/architecture/no-libc-architecture)**.
- **LLD-Varianten**: ELF (Linux, FreeBSD), Mach-O (macOS), COFF (Windows).
- **LTO**: Standardmäßig Thin-LTO (konfigurierbar in `[linker]` / `[lto]`).
- **Ziele**: `x86_64`, `aarch64`, `riscv64`, `wasm32` sowie Embedded-Profile
  wie `thumbv7em` und `riscv32imac`.

## Parallelisierungsstrategie {#parallelisation-strategy}

| Phase  | Arbeit                       | Granularität                                    |
|--------|------------------------------|-------------------------------------------------|
| 0      | Stdlib                       | einmal pro Build                                |
| 1      | Parsing                      | pro Datei                                       |
| 2      | Meta-Registry                | sequenziell                                     |
| 3      | Expansion                    | sequenziell                                     |
| 3a     | Vertragsverifikation         | pro Verpflichtung (SMT-Pool)                    |
| 4      | Semantik + CBGR              | pro Modul                                       |
| 4a     | Autodiff                     | pro `@differentiable`-Funktion                  |
| 4b     | Kontext / FFI / Send-Sync    | pro Funktion                                    |
| 5      | VBC-Codegenerierung          | pro Funktion                                    |
| 6      | Monomorphisierung            | pro Spezialisierung                             |
| 7      | Ausführung (Interp oder AOT) | pro Ziel                                        |
| 7.5    | Linking                      | sequenziell (LTO benötigt das gesamte Programm) |

```mermaid
flowchart TD
    P0["Phase 0 · Stdlib<br/><i>einmalig</i>"]
    P1["Phase 1 · Parsing<br/><i>pro Datei</i>"]
    P2["Phase 2 · Meta-Registry<br/><i>sequenziell</i>"]
    P3["Phase 3 · Expansion<br/><i>sequenziell</i>"]
    P3A["Phase 3a · Vertragsverifikation<br/><i>pro Verpflichtung, SMT-Pool</i>"]
    P4["Phase 4 · Semantik + CBGR<br/><i>pro Modul</i>"]
    P4A["4a · Autodiff"]
    P4B["4b · Kontext / FFI / Send-Sync"]
    P5["Phase 5 · VBC-Codegen<br/><i>pro Funktion</i>"]
    P6["Phase 6 · Monomorphisierung<br/><i>pro Spezialisierung</i>"]
    P7["Phase 7 · Ausführung<br/><i>pro Ziel</i>"]
    P75["Phase 7.5 · Linking<br/><i>sequenziell, Gesamtprogramm</i>"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A
    P4 --> P4B
    P4A --> P5
    P4B --> P5
    P5 --> P6 --> P7 --> P75
```

## Inkrementelle Kompilierung {#incremental-compilation}

Siehe **[Inkrementelle Kompilierung](/de/docs/architecture/incremental-compilation)**
für Cache-Grenzen, Invalidierungsschlüssel und Inspektionsbefehle. Jede
Stufe verwendet ein eigenes Cache-Verzeichnis und eine eigene
Gültigkeitsprüfung statt eines einzelnen einheitlichen Caches:

- **Skript-Bytecode-Cache** (`~/.verum/script-cache/`, verwaltet durch
  `verum cache`): geschlüsselt nach Inhalts-Digest der Compiler-Binärdatei,
  Quell-Bytes, Abhängigkeitsabschluss, Kompilierungsflags und
  Bytecode-Schema.
- **Nativer AOT-Objekt-Cache** (`target/aot-object-cache/`): geschlüsselt
  nach Inhalts-Digest der Compiler-Binärdatei, Quellinhalt,
  Standardbibliothekseingaben, Ziel und Lowering-Konfiguration; wird bei
  zusammengeführten Multimodul-Projekten, LTO oder direkter IR-Ausgabe
  umgangen.
- **SMT-Verifikations-Cache** (`.verum/verify-cache` sowie
  `target/.verum_cache/closure-hashes/` für `--closure-cache`): geschlüsselt
  nach kanonischem SMT-LIB-Verpflichtungs-Fingerabdruck und
  Solver-Versionstupel.
- **Projektlokaler Stdlib-Cache** (`target/.verum-cache/core/`): speichert
  lokale Standardbibliotheks-Metadaten beim Bau gegen einen
  Quellbaum der Stdlib; normale Builds betten das vorkompilierte Archiv ein.
- **Linter-Digest-Cache** (`target/lint-cache/`): geschlüsselt nach
  `LintConfig` und Compiler-Versionshash sowie Dateipfad und Bytes pro
  Quelldatei.

## Pipeline-Diagnose {#pipeline-diagnostics}

Beispielhaftes Ausgabeformat von `verum build --timings`:

```bash
$ verum build --timings
phase 0   (stdlib)              0.20s  (cache hit)
phase 1   (parse)               0.25s
phase 2   (meta registry)       0.02s
phase 3   (expand)              0.14s
phase 3a  (contracts)           0.09s  (12 obligations, formal)
phase 4   (semantic + cbgr)     0.61s
phase 4a  (autodiff)            0.04s
phase 4b  (context/ffi)         0.02s
phase 5   (vbc codegen)         0.53s
phase 6   (monomorphization)    0.18s
phase 7   (aot: vbc → llvm)     2.11s
phase 7.5 (link)                0.32s
total                           4.51s
```

### Kaltstart — der Anteil, der nicht Ihr Programm ist {#cold-start-the-part-that-is-not-your-program}

Die obigen Phasenwerte zeigen, was *Ihr Code* kostet. Unabhängig davon
fällt bei jedem Aufruf ein fester Aufwand an, um die Standardbibliothek
bereitzustellen: Der Compiler liefert ein vorkompiliertes Bytecode-Archiv
samt Typprüfungs-Metadaten und Aufrufgraph-Index aus, und diese werden
geladen, bevor Ihr Quelltext überhaupt betrachtet wird.

Dieser Sockelbetrag ist der Grund, warum ein vierzeiliges Programm nicht in
der Zeit von vier Zeilen kompiliert und warum eine Durchsatzkennzahl
(LOC/Sekunde auf einem großen Modul) und die Gesamtzeit eines kleinen
Programms zwei verschiedene Messgrößen sind. Nennen Sie beide und messen
Sie sie getrennt: Durchsatz auf einer großen Eingabe, Kaltstart auf einer
leeren `main`.

Was den Sockelbetrag beeinflusst, in der Reihenfolge der Relevanz:

* **Was Ihr Programm benennt.** Der Loader durchläuft den Aufrufgraphen
  ausgehend von den Namen, auf die Ihr Modul verweist, und dekodiert nur
  die erreichten Archiveinträge. Ein Programm, das nichts berührt, lädt
  eine Handvoll Einträge; eines, das eine `List` konstruiert, lädt mehr;
  `mount core.*` lädt sehr viel
  (siehe [Module](/de/docs/language/modules)).
* **Der Aufrufgraph-Index ist vorberechnet** zur Build-Zeit und wird als
  Bytes eingelesen, sodass er nicht bei jedem Aufruf neu aufgebaut wird.
* **Typprüfungs-Metadaten werden bei erster Nutzung dekodiert**, nicht pro
  Datei.

Wenn Sie einem langsamen Build auf den Grund gehen, trennen Sie beides vor
dem Optimieren: Kompilieren Sie eine leere `main`, um den Sockel zu sehen,
danach Ihr echtes Modul. Wenn die leere Variante den Großteil der Zeit
beansprucht, liegt die Ursache nicht in Ihrem Code.

### Breadcrumbs im Fehlerfall {#breadcrumbs-on-failure}

Jede Phase legt ein RAII-Breadcrumb (`verum_error::breadcrumb`) ab, sodass
bei einer Panic der Pipeline oder einem Absturz mit fatalem Signal der
unter `~/.verum/crashes/` erzeugte Bericht die zuletzt aktive Phase und
deren phasenspezifischen Kontext (kompilierte Datei, Modulname usw.)
nennt. Siehe **[Werkzeuge → Absturzdiagnose](/de/docs/tooling/diagnostics)**
für das Berichtsformat und den `verum diagnose`-Workflow.

## Siehe auch {#see-also}

- **[Verifikationspipeline](/de/docs/architecture/verification-pipeline)**
  — die SMT-Interna von Phase 3a / Phase 4.
- **[Inkrementelle Kompilierung](/de/docs/architecture/incremental-compilation)**
  — Fingerprinting, Cache-Strategie, Performance.
- **[Ausführungsumgebung (θ+)](/de/docs/architecture/execution-environment)**
  — wie Speicher / Capabilities / Wiederherstellung / Nebenläufigkeit zur
  Laufzeit zusammenwirken.
- **[VBC-Bytecode](/de/docs/architecture/vbc-bytecode)** — Ausgabe von Phase 5.
- **[Laufzeitstufen](/de/docs/architecture/runtime-tiers)** — das Modell
  aus Stufe 0 / Stufe 1, in dem Phase 7 ausgeführt wird.
- **[Codegenerierung](/de/docs/architecture/codegen)** — die LLVM-/MLIR-Details
  hinter Phase 7 AOT.
