---
sidebar_position: 2
title: Kompilierungs-Pipeline
description: "Verum-Dokumentation: Kompilierungs-Pipeline."
locale: "de"
canonicalId: "architecture/compilation-pipeline"
canonicalSha256: "c4024abc35d269df"
slug: "/de/docs/architecture/compilation-pipeline"
---

# Kompilierungs-Pipeline {#compilation-pipeline}

Der Compiler besitzt eine **VBC-first-Architektur**: Jedes Programm wird zu
VBC-Bytecode (Verum Bytecode) abgesenkt, und VBC wird entweder interpretiert
(Stufe 0) oder über LLVM in nativen Code kompiliert (Stufe 1). Die Orchestrierung
befindet sich in `verum_compiler::pipeline::Pipeline`.

## Grundstruktur {#high-level-shape}

```mermaid
flowchart TD
    SRC[["Quelltext (.vr)"]]

    subgraph FE["FRONTEND · Phasen 0–4"]
        direction TB
        F0["0 · Stdlib-Vorbereitung<br/><i>eingebettetes VBC, über Builds hinweg gecacht</i>"]
        F1["1 · Lexen → Parsen<br/><i>verum_fast_parser</i>"]
        F2["2 · Meta-Registry + AST-Registrierung"]
        F29["2.9 · Sicherheits-Gate<br/><i>[safety] unsafe/ffi/capability</i>"]
        F3["3 · Makro-Expansion + Literalverarbeitung"]
        F3A["3a · Vertragsverifikation (SMT)"]
        F3B["3b · Erneute Sicherheits-Gate-Prüfung"]
        F4["4 · Semantische Analyse<br/><i>Typinferenz · CBGR</i>"]
        F4A["4a · Autodiff-Kompilierung"]
        F4B["4b · Kontextsystem-Validierung"]
        F4C["4c · Send/Sync-Validierung"]
        F4D["4d · Abhängigkeitsanalyse"]
        F4E["4e · FFI-Grenzvalidierung"]
        F0 --> F1 --> F2 --> F29 --> F3 --> F3A --> F3B --> F4 --> F4A --> F4B --> F4C --> F4D --> F4E
    end

    subgraph BE["VBC-BACKEND · Phasen 5–7"]
        direction TB
        B5["5 · VBC-Codegenerierung<br/><i>verum_vbc::codegen</i>"]
        B6["6 · VBC-Monomorphisierung"]
        B7{{"7 · Ausführung (zwei Modi)"}}
        B7A["Interpreter<br/><i>verum_vbc::interpreter</i>"]
        B7B["AOT<br/><i>VBC → LLVM IR → nativ<br/>VBC → MLIR → GPU</i>"]
        B75["7.5 · Abschließendes Linken (nur AOT)"]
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
| 1   | Lexikalische Analyse & Parsen          | pro Datei              | `verum_lexer`, `verum_fast_parser` |
| 2   | Meta-Registry & AST-Registrierung      | sequenziell            | `phases/meta_registry_phase.rs` |
| 2.9 | Sicherheits-Gate                       | pro Modul              | `phases/safety_gate.rs` — lehnt `unsafe` / `@ffi` basierend auf der `[safety]`-Konfiguration ab |
| 3   | Makro-Expansion & Literalverarbeitung  | sequenziell            | `phases/macro_expansion.rs` |
| 3a  | Vertragsverifikation (SMT)             | pro Verpflichtung      | `phases/contract_verification.rs` (+ `contract_verification_diagnostics.rs`) |
| 3b  | Erneute Sicherheits-Gate-Prüfung       | pro Modul              | Dasselbe Gate wie 2.9, innerhalb von `phase_type_check` zur gestaffelten Absicherung erneut ausgeführt |
| 4   | Semantische Analyse (Typen + CBGR)     | pro Modul              | `verum_types::infer`, `phases/semantic_analysis.rs` |
| 4a  | Autodiff-Kompilierung                  | pro `@differentiable`  | `phases/autodiff_compilation.rs` |
| 4b  | Kontextsystem-Validierung              | pro Funktion           | `phases/context_validation.rs` — gesteuert durch `[context].enabled` |
| 4c  | Send/Sync-Validierung                  | pro Modul              | `phases/send_sync_validation.rs` |
| 4d  | Abhängigkeitsanalyse                   | pro Modul              | `phases/dependency_analysis.rs` — Durchsetzung des Zielprofils (`no_std` / `no_alloc`) |
| 4e  | FFI-Grenzvalidierung                   | pro Modul              | `phases/ffi_boundary.rs` — gesteuert durch `[safety].ffi` |
| 4f  | Einstiegspunkterkennung                | einmal pro Build       | `phases/entry_detection.rs` — wählt `fn main` oder den Skript-Wrapper |
| 4g  | Registrierung verifizierter Verträge   | einmal pro Build       | `phases/verified_contract.rs` (+ `phases/proof_verification.rs` / `proof_erasure.rs` für die Beweisseite) |
| 4h  | Bridge-Discharge-Prüfung               | pro Bridge             | `phases/bridge_discharge_check.rs` — entlastet Diakrisis-IOU-Axiome |
| 5   | VBC-Codegenerierung                    | pro Funktion           | `phases/vbc_codegen.rs`, `verum_vbc::codegen` |
| 5a  | CFG-Konstruktion                       | pro Funktion           | `phases/cfg_constructor.rs` (nur Verifikationspfad) |
| 5b  | Delegate-Expansion                     | pro Funktion           | `phases/delegate_expansion.rs` (Kompilierungspfad) |
| 6   | VBC-Monomorphisierung                  | pro Spezialisierung    | `phases/vbc_mono.rs` |
| 6a  | Optimierung (Verifikationspfad)        | pro Funktion           | `phases/optimization.rs` über `phases/mir_lowering.rs` MIR — Grenzen-Eliminierung / CBGR-Eliminierung / SMT-VC-Verpflichtungen liegen hier, NICHT auf dem Hauptpfad |
| 6b  | Verifikationsphase                     | pro Verpflichtung      | `phases/verification_phase.rs` — steuert den Gradienten der graduellen Verifikation + Capability-Router-Dispatch |
| 7   | Ausführung — Stufe 0 (Interpretation)  | pro Target             | `pipeline::phase_interpret` |
| 7   | Ausführung — Stufe 1 (AOT)             | pro Target             | `pipeline::run_native_compilation`, `phases/codegen_tiers.rs` |
| 7.5 | Abschließendes Linken                  | sequenziell            | `phases/linking.rs` + eingebettetes LLD |

:::note{title="MIR gehört *nicht* zur Haupt-Pipeline"}
Der Compiler enthält zwar MIR-Infrastruktur, diese wird jedoch ausschließlich von
den Subsystemen für **Verifikation** und **fortgeschrittene Optimierung** genutzt
(Erzeugung von SMT-Verpflichtungen, verfeinerungsbewusste Grenzen-Eliminierung).
Der Hauptkompilierungspfad verläuft **TypedAST → VBC → Ausführung**, niemals über
MIR.
:::

## Phase 0 — Stdlib-Vorbereitung {#phase-0-stdlib-preparation}

Die normale Kompilierung verwendet eingebettete Standardbibliotheks-Metadaten für die
Typprüfung und ein vorkompiliertes VBC-Archiv für die Codegenerierung. Vollständige
archivbasierte Modul-Registries können innerhalb des Compiler-Prozesses wiederverwendet
werden; eine auf einen einzelnen Import-Abschluss beschränkte Registry wird nicht als
vollständige gecacht.

Ein explizit ausgewählter Standardbibliotheks-Quellbaum wird in der aktuellen
Kompilierungssitzung geparst und registriert, wobei die Identitäten seiner Quelldateien
erhalten bleiben. `verum check` lädt Standardbibliotheks-Deklarationen und prüft Typen,
ohne VBC zu generieren oder auszuführen.

## Phase 1 — Lexikalische Analyse & Parsen {#phase-1-lexical-parsing}

- Tokenisierung über `verum_lexer` (logos-generierter DFA).
- Recursive-Descent-Parsing über `verum_fast_parser` → ein verlustfreier
  Green-Tree-AST, der Kommentare und Leerraum bewahrt.
- Erkennung von Einstiegspunkten (`main`, `@test`, `@bench`).

Das Parsen auf Dateiebene parallelisiert über Prozessorkerne hinweg.

## Phase 2 — Meta-Registry & AST-Registrierung {#phase-2-meta-registry-ast-registration}

Registriert jedes `@derive`, jeden Tagged-Literal-Handler, jedes `@verify`-Attribut
und jede benutzerdefinierte `meta fn` in einer globalen `MetaRegistry`.
Dadurch wird Phase 3 reihenfolgeunabhängig — ein Makro kann sich auf einen Typ
beziehen, der erst weiter unten in derselben Datei definiert ist.

## Phase 3 — Makro-Expansion & Literalverarbeitung {#phase-3-macro-expansion-literal-processing}

- Prozedurale Makros (`@derive`, `@meta_macro`-registrierte Funktionen).
- Parsen von Tagged-Literalen (`json#`, `sql#`, `rx#`, `url#`, …). Jeder
  Tag validiert seinen Inhalt zur Kompilierzeit; ungültiger Inhalt ist ein
  **Kompilierfehler**, kein Laufzeitfehler.
- Durchsetzung der `quote`- / Splice- / `lift`-Hygiene (siehe
  **[Metaprogrammierung](/de/docs/language/meta/quote-and-hygiene)**).

Vertragsliterale (`contract#"..."`) werden hier geparst und in Phase 3a
verifiziert.

## Phase 3a — Vertragsverifikation {#phase-3a-contract-verification}

```
contract#"""ensures result >= 0"""  →  SMT-LIB-Verpflichtung  →  Solver  →  verifiziert
```

- Sammelt Vertragsverpflichtungen aus `contract#`-Literalen.
- Übersetzt nach SMT-LIB über `verum_smt::expr_to_smtlib`.
- Verteilt je nach `@verify(...)`-Modus der Funktion an einen einzelnen Solver
  oder den Portfolio-Executor.
- Lässt den Build bei Verletzung mit einem Gegenbeispiel fehlschlagen.

Dies läuft zwischen Phase 3 und Phase 4, da der Beweis eines Vertrags auf
reflektierte Prädikate verweisen kann, die in Phase 2 registriert wurden, aber
entlastet sein muss, bevor der Typprüfer die annotierte Funktion sieht.

## Phase 4 — Semantische Analyse {#phase-4-semantic-analysis}

Die Zulassung der Standardbibliothek und die gemeinsame Compiler-API teilen sich einen
geordneten Worker-Runner für die Quellprüfung. Der vollständige Deklarationsgraph wird
vor Beginn der Prüfung registriert. Jeder Quelleigentümer erhält seinen eigenen
Inferenz- und Solver-Zustand; Worker teilen sich den Deklarationsgraphen, nicht
inferierte Bindungen. Unabhängige Modulfehler werden in Quellreihenfolge gesammelt,
auch wenn die Prüfung mehrere Worker nutzt.

Einbettende Aufrufer konfigurieren `CommonPipelineConfig.source_threads` mit einem
Worker-Limit ungleich null. Sein Standardwert ist eins, sodass eine Host-Anwendung
nebenläufige Kompilierungsanfragen koordinieren kann. Die Produktion der
Standardbibliothek verwendet `verum stdlib precompile --threads N`. Diese Schalter
parallelisieren die Quellprüfung; VBC-Lowering und Archiv-Veröffentlichung bleiben
sequenziell. Worker-Traces behalten den Tracing-Subscriber des Aufrufers bei und
benennen das Quellmodul.

- **Bidirektionale Inferenz** (`verum_types::infer`).
- **Verfeinerungstypen** — wo möglich durch Flussanalyse eingeengt;
  ungelöste Prädikate werden in dieser Phase zu SMT-Verpflichtungen. Der
  `DependentVerifier` läuft hier als Teilschritt der semantischen Analyse,
  nicht als eigene spätere Phase.
- **Kontextklauseln** — `using [...]` aufgelöst; Capability-Subtyping geprüft.
- **CBGR-Analyse** — jedes `&T` erhält eine Stufenannotation
  (managed / checked / unsafe) durch die modulübergreifende
  Referenz-Analysesuite, dokumentiert unter
  **[CBGR-Interna](/de/docs/architecture/cbgr-internals#compile-time-analysis-suite)**.
- **Kubische Brücke** — `Type.Eq`-Werte werden vor der Unifikation über
  `verum_types::cubical_bridge` in kubische Terme übersetzt.

Verifikationsergebnisse, die spätere Phasen speisen, werden hier als
**Teilschritt Phase 4 Verfeinerung / DependentVerifier** erzeugt, der
zusammen mit dem Vertragsteilschritt aus Phase 3a alles abdeckt,
was die SMT-Schicht entlasten soll. Siehe
**[Verifikations-Pipeline](/de/docs/architecture/verification-pipeline)**
für die Interna auf Solver-Seite.

## Phase 4a — Autodiff-Kompilierung {#phase-4a-autodiff-compilation}

Die [Autodiff-Phase](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/autodiff_compilation.rs)
liest Quell-AST-Module, baut Berechnungsgraphen für unterstützte
`@differentiable`-Funktionen auf und emittiert Ableitungsfunktionen als AST-Deklarationen.
Diese Compiler-Transformation ist getrennt von der Laufzeitaufzeichnung
skalarer Arithmetik im Interpreter und vom MLIR-GPU-Lowering.

Siehe [Automatische Differenzierung](/de/docs/stdlib/math#layer-6-automatic-differentiation)
für die API und [Skalare Interpreter-Gradienten](/de/docs/stdlib/math#scalar-gradients-in-the-interpreter)
für das begrenzte Aufrufverhalten. Ein Interpreter-Gradientenergebnis
validiert weder erzeugte Ableitungs-Begleitfunktionen noch native Differenzierung.

## Phase 4b — Kontextsystem-Validierung {#phase-4b-context-system-validation}

Validiert, dass jede `using [...]`-Klausel auf jedem Aufrufpfad ein passendes
`provide` besitzt, erzwingt Capability-Abschwächung und lehnt verbotene
Kontexte ab, die über negative Constraints im Stil von `!IO` deklariert sind.

Führt außerdem Send/Sync-Prüfungen für Werte aus, die `spawn` überqueren.

`extern "C"`- / `ffi { ... }`-Verträge werden hier validiert — Grenzverträge
(`memory_effects`, `errors_via`, `@ownership`) müssen mit der deklarierten
Signatur konsistent sein.

Die Phasen 4a und 4b laufen nach der zentralen Typprüfung in Phase 4 parallel.

## Phase 5 — VBC-Codegenerierung {#phase-5-vbc-code-generation}

`phases/vbc_codegen.rs` senkt TypedAST Funktion für Funktion zu VBC-Bytecode ab.
Jede Funktion im Programm — einschließlich der Standardbibliothek — endet als VBC.

- **Opcodes**: der VBC-Befehlssatz — 250 primäre Opcodes (1113 mit den
  erweiterten Sub-Op-Tabellen)
  (siehe [VBC-Bytecode](/de/docs/architecture/vbc-bytecode)).
- **CBGR-Opcodes**: Das stufenbewusste Lowering emittiert `Ref` / `RefMut` für
  Stufe-0-Referenzen, `RefChecked` für Stufe 1 (vom Compiler als sicher bewiesen)
  und `RefUnsafe` für Stufe 2.
- **Kubische Tilgung (Erasure)**: Pfad-, Transport- und Univalenzterme werden
  zu Identity / No-Op abgesenkt (Proof-Erasure ist standardmäßig über
  `[codegen] proof_erasure = true` aktiviert).

## Phase 6 — VBC-Monomorphisierung {#phase-6-vbc-monomorphization}

Generische Funktionen werden pro konkretem Argumenttyp spezialisiert. Doppelte
Instanziierungen werden über strukturelles Hashing dedupliziert, und der
Monomorphisierungs-Cache (`[codegen] monomorphization_cache = true`)
verwendet Spezialisierungen über inkrementelle Builds hinweg wieder.

## Phase 7 — Ausführung (Zwei-Stufen-Modell v2.1) {#phase-7-execution-two-tier-model-v2-1}

### Stufe 0 — Interpretation {#tier-0-interpretation}

`phase_interpret` führt das VBC direkt mit vollständigen Sicherheitsprüfungen aus.
Verwendet von `verum run` (Standard), `verum test`, `verum bench`, der
Studio-Ausführung und der `meta fn`-Auswertung in den Phasen 2–4.

### Stufe 1 — AOT {#tier-1-aot}

`run_native_compilation` senkt VBC → LLVM IR über
`verum_codegen::llvm::VbcToLlvmLowering` ab, führt LLVMs Optimierungspipeline
aus, emittiert Objektdateien und übergibt an **Phase 7.5 Linken**
unten. Ausgelöst durch `verum build`, `verum run --aot` oder
`[profile.release] tier = "1"`.

:::note{title="Worker-Barriere vor LLVM"}
LLVM initialisiert seine Backend-Pass-Registry verzögert über
funktionslokale Statics. Um diese Initialisierung über den parallelen
Phasen-Pool hinweg frei von Data Races zu halten, initialisiert die Pipeline
das Target auf dem Haupt-Thread, bevor irgendein Worker gestartet wird, und
setzt unmittelbar vor der Codegenerierung eine Fan-out-/Fan-in-Barriere,
sodass jeder Worker seine vorherige Phase abgeschlossen hat, wenn LLVM
berührt wird. Dies hält wiederholte AOT-Builds auf jedem unterstützten Host
deterministisch.
:::

### Dualer Pfad: GPU über MLIR {#dual-path-gpu-via-mlir}

Funktionen mit der Annotation `@device(GPU)` (oder automatisch ausgewählt, wenn
Tensor-Operationen einen Kostenschwellenwert überschreiten) durchlaufen stattdessen
`verum_codegen::mlir::VbcToMlirGpuLowering`: VBC →
`verum.tensor` → `linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal.
**MLIR wird nur für GPU verwendet** — CPU-Code läuft immer über LLVM.

## Phase 7.5 — Abschließendes Linken (nur AOT) {#phase-7-5-final-linking-aot-only}

Verum enthält **eingebettetes LLD** und verfügt außerdem über Compiler-Treiber-Linkpfade.
Die endgültigen Abhängigkeiten hängen vom gewählten Pfad und den Target-Eingaben ab.

- **AOT-Vertrag ohne libc**: emittierte Laufzeit-Intrinsics müssen direkte Syscalls
  unter Linux/FreeBSD, `libSystem` unter macOS und `kernel32`/`ntdll` unter Windows
  verwenden, ohne glibc, musl oder eine Windows CRT. Aktuelle Laufzeit- und Linker-Pfade
  erfüllen diese Anforderung nicht alle; prüfen Sie die tatsächliche Ausgabe.
  Siehe **[Zero-libc-Architektur](/de/docs/architecture/no-libc-architecture)**.
- **LLD-Varianten**: ELF (Linux, FreeBSD), Mach-O (macOS), COFF (Windows).
- **LTO**: standardmäßig `thin` (konfigurierbar in `[linker]` / `[lto]`).
- **Targets**: x86_64, aarch64, riscv64, wasm32 sowie Embedded-Profile
  wie `thumbv7em` und `riscv32imac`.

## Parallelisierungsstrategie {#parallelisation-strategy}

| Phase | Arbeit | Granularität |
|-------|--------|--------------|
| 0 | Stdlib | einmal pro Build |
| 1 | Parsen | pro Datei |
| 2 | Meta-Registry | sequenziell |
| 3 | Expansion | sequenziell |
| 3a | Vertragsverifikation | pro Verpflichtung (SMT-Pool) |
| 4 | Semantik + CBGR | pro Modul |
| 4a | Autodiff | pro `@differentiable`-Funktion |
| 4b | Kontext / FFI / Send-Sync | pro Funktion |
| 5 | VBC-Codegen | pro Funktion |
| 6 | Monomorphisierung | pro Spezialisierung |
| 7 | Ausführung (Interp oder AOT) | pro Target |
| 7.5 | Linken | sequenziell (LTO benötigt das gesamte Programm) |

```mermaid
flowchart TD
    P0["Phase 0 · Stdlib<br/><i>einmalig</i>"]
    P1["Phase 1 · Parsen<br/><i>pro Datei</i>"]
    P2["Phase 2 · Meta-Registry<br/><i>sequenziell</i>"]
    P3["Phase 3 · Expansion<br/><i>sequenziell</i>"]
    P3A["Phase 3a · Vertragsverifikation<br/><i>pro Verpflichtung, SMT-Pool</i>"]
    P4["Phase 4 · Semantik + CBGR<br/><i>pro Modul</i>"]
    P4A["4a · Autodiff"]
    P4B["4b · Kontext / FFI / Send-Sync"]
    P5["Phase 5 · VBC-Codegen<br/><i>pro Funktion</i>"]
    P6["Phase 6 · Monomorphisierung<br/><i>pro Spezialisierung</i>"]
    P7["Phase 7 · Ausführung<br/><i>pro Target</i>"]
    P75["Phase 7.5 · Linken<br/><i>sequenziell, gesamtes Programm</i>"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A
    P4 --> P4B
    P4A --> P5
    P4B --> P5
    P5 --> P6 --> P7 --> P75
```

## Inkrementelle Kompilierung {#incremental-compilation}

Siehe **[Inkrementelle Kompilierung](/de/docs/architecture/incremental-compilation)**
für die vollständige Strategie. Kernpunkte:

- **Fingerprinting**: Quell- + Typ- + Abhängigkeits- + Konfigurations-Hash pro Funktion.
- **Cache-Speicherort**: `target/.verum-cache/{functions,stdlib,smt}/`.
- **Trefferrate**: 10–15× schnellerer Rebuild nach Bearbeitung einer einzelnen Funktion
  bei Projekten mit 50 K-LOC.

## Pipeline-Diagnosen {#pipeline-diagnostics}

```bash
$ verum build --timings
phase 0   (stdlib)              0.20s  (cache hit)
phase 1   (parse)               0.25s
phase 2   (meta registry)       0.02s
phase 3   (expand)              0.14s
phase 3a  (contracts)           0.09s  (12 obligations, smt-backend)
phase 4   (semantic + cbgr)     0.61s
phase 4a  (autodiff)            0.04s
phase 4b  (context/ffi)         0.02s
phase 5   (vbc codegen)         0.53s
phase 6   (monomorphization)    0.18s
phase 7   (aot: vbc → llvm)     2.11s
phase 7.5 (link)                0.32s
total                           4.51s
```

### Kaltstart — der Teil, der nicht Ihr Programm ist {#cold-start-the-part-that-is-not-your-program}

Die oben genannten Zahlen pro Phase sind das, was *Ihr Code* kostet. Unabhängig davon
zahlt jeder Aufruf einen festen Betrag, um die Standardbibliothek bereitzustellen:
Der Compiler liefert ein vorkompiliertes Bytecode-Archiv samt seiner
Typprüfungs-Metadaten und seines Call-Graph-Index mit, und diese werden geladen,
bevor Ihr Quelltext betrachtet wird.

Dieser Sockelbetrag ist der Grund, warum ein vierzeiliges Programm nicht in der Zeit
von vier Zeilen kompiliert und warum eine Durchsatzzahl (LOC/Sekunde auf einem
großen Modul) und die Wall-Clock-Zeit eines kleinen Programms zwei verschiedene
Messwerte sind. Nennen Sie beide und messen Sie sie getrennt: Durchsatz auf einer
großen Eingabe, Kaltstart auf einem leeren `main`.

Was den Sockelbetrag bewegt, in der Reihenfolge der Wichtigkeit:

* **Was Ihr Programm benennt.** Der Loader durchläuft den Call-Graph ausgehend von den
  Namen, auf die Ihr Modul verweist, und dekodiert nur die Archiveinträge, die er
  erreicht. Ein Programm, das nichts anfasst, lädt eine Handvoll Einträge; eines, das
  eine `List` konstruiert, lädt mehr; `mount core.*` lädt sehr viel
  (siehe [Module](/de/docs/language/modules)).
* **Der Call-Graph-Index ist vorberechnet** zur Build-Zeit und wird als Bytes
  gelesen, sodass er nicht pro Aufruf neu erstellt wird.
* **Typprüfungs-Metadaten werden bei der ersten Verwendung dekodiert**, nicht pro Datei.

Wenn Sie einem langsamen Build nachgehen, trennen Sie beide vor der Optimierung:
Kompilieren Sie ein leeres `main`, um den Sockelbetrag zu sehen, und danach Ihr
echtes Modul. Wenn das leere Programm den Großteil der Zeit ausmacht, liegt die
Lösung nicht in Ihrem Code.

### Breadcrumbs bei Fehlschlägen {#breadcrumbs-on-failure}

Jede Phase legt einen RAII-Breadcrumb (`verum_error::breadcrumb`) ab, sodass
im Falle einer Panic oder eines Absturzes der Pipeline mit fatalem Signal der
unter `~/.verum/crashes/` erzeugte Bericht die zuletzt laufende Phase und ihren
phasenspezifischen Kontext (kompilierte Datei, Modulname usw.) benennt.
Siehe **[Tooling → Absturzdiagnosen](/de/docs/tooling/diagnostics)**
für das Berichts-Layout und den `verum diagnose`-Workflow.

## Siehe auch {#see-also}

- **[Verifikations-Pipeline](/de/docs/architecture/verification-pipeline)**
  — die SMT-Interna aus Phase 3a / Phase 4.
- **[Inkrementelle Kompilierung](/de/docs/architecture/incremental-compilation)**
  — Fingerprinting, Cache-Strategie, Leistung.
- **[Ausführungsumgebung (θ+)](/de/docs/architecture/execution-environment)**
  — wie Speicher / Capabilities / Recovery / Nebenläufigkeit zur Laufzeit zusammenspielen.
- **[VBC-Bytecode](/de/docs/architecture/vbc-bytecode)** — Ausgabe von Phase 5.
- **[Laufzeitstufen](/de/docs/architecture/runtime-tiers)** — das Modell aus
  Stufe 0 / Stufe 1, in das Phase 7 ausführt.
- **[Codegenerierung](/de/docs/architecture/codegen)** — die LLVM-/MLIR-Details
  hinter Phase 7 AOT.
