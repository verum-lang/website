---
sidebar_position: 1
title: Architekturübersicht
description: Die geschichtete Architektur des Verum-Compilers — VBC-first, fähigkeitsgeroutetes SMT und die klare Trennung der beiden Bedeutungen von „Stufe“.
locale: "de"
canonicalId: "architecture/overview"
canonicalSha256: "ab425ce41984bd90"
slug: "/de/docs/architecture/overview"
---

# Architekturübersicht {#architecture-overview}

Verum ist ein **VBC-first**-Compiler: Jedes Programm wird auf Verum Bytecode
(VBC) herabgesenkt, und VBC läuft über **zwei produktive Ausführungsstufen** —
den **Stufe-0-VBC-Interpreter** oder **Stufe-1-LLVM-AOT-Maschinencode**. Ein
begleitender **MLIR-AOT**-Pfad kompiliert `@device(gpu)`-Kernel vorab (Ahead of
Time) in GPU-Binärdateien, die in die endgültige ausführbare Datei eingebettet
werden. Experimentelle JIT-Einstiegspunkte (`execute_llvm_jit` und
`run_mlir_jit` in `verum_compiler::pipeline`, geschaltet über
`CompilationMode::Jit` und `CompilationMode::MlirJit`) existieren für
interaktive Entwicklung und Hot-Reload, doch JIT ist keine produktive
Ausführungsstufe.

**„Stufe“ (Tier) hat in dieser Codebasis zwei verschiedene Bedeutungen, und
ihre Verwechslung ist das häufigste Missverständnis auf dieser Seite.**
Ausführungsstufen sind Stufe 0 (VBC-Interpreter) und Stufe 1 (nativer
LLVM-AOT-Compiler). CBGR-Stufen sind die drei Referenzarten — `&T` (zur Laufzeit
geprüft), `&checked T` und `&unsafe T` (null Dereferenzierungsprüfungs-Overhead
unter AOT) — und genau diese benennt `CbgrTier::Tier0/1/2` in `verum_vbc`. Der
Compiler ist ein Rust-Workspace mit 43 Mitgliedern, der in fünf Schichten
gegliedert ist, zuzüglich einer schlanken Schicht 1.5 gemeinsamer
Protokolltyp-Definitionen, um eine andernfalls zirkuläre Abhängigkeit zwischen
Typsystem und SMT-Backend aufzubrechen.

## Schnellstart {#quick-start}

Führen Sie ein kurzes, eigenständiges Programm aus, das den gesamten Compiler-Stack durchläuft — Lexer, Parser, Verfeinerungstypprüfung, CBGR-Borrow-Prüfung und VBC-Ausführung:

```verum
/// Compact end-to-end sample exercising parser, type checker, refinement, CBGR borrow, and VBC interpreter.
type Score is Int{>= 0 && <= 100};

fn average_score(scores: &List<Score>) -> Int {
    if scores.is_empty() { return 0; }
    let mut sum = 0;
    for s in scores {
        sum = sum + *s;
    }
    sum / scores.len()
}

fn main() {
    let scores: List<Score> = [80, 90, 100];
    let avg = average_score(&scores);
    assert_eq(avg, 90);
    print(f"pipeline overview avg={avg}");
}
```

## Lesepfade {#reading-paths}

Je nachdem, weshalb Sie hier sind:

- **Sie möchten Verum einfach verwenden?** Überspringen Sie diesen Abschnitt.
  Gehen Sie zu [language/overview](/de/docs/language/overview).
- **Neugierig auf die Interna?** Lesen Sie diese Seite, dann
  [Kompilierungspipeline](/de/docs/architecture/compilation-pipeline),
  dann [VBC Bytecode](/de/docs/architecture/vbc-bytecode).
- **Sie möchten zum Compiler beitragen?** Lesen Sie diese Seite, dann die
  [Crate-Übersicht](/de/docs/architecture/crate-map),
  und anschließend das Crate des Bereichs, den Sie bearbeiten.
- **Sie debuggen ein Compiler-Problem?** Suchen Sie das wahrscheinliche Crate
  in der [Crate-Übersicht](/de/docs/architecture/crate-map) und folgen Sie
  seiner Spalte `Schlüsseldateien` (`Key files`).
- **Sie schreiben ein Werkzeug (Fuzzer, Linter, Übersetzer)?** Lesen Sie
  [VBC Bytecode](/de/docs/architecture/vbc-bytecode) — VBC ist die stabile
  Zwischendarstellung.

## Das Gesamtbild {#the-big-picture}

```mermaid
flowchart TD
    SRC[["Quelltext (.vr)"]]

    subgraph L0["Schicht 0 — Fundament"]
        L0A["verum_common · verum_error"]
    end

    subgraph L1["Schicht 1 — Parsing"]
        L1A["Kompilierungspfad: verum_lexer (nativer Scanner) → verum_fast_parser → verum_ast"]
        L1B["IDE-Pfad: verum_parser · verum_syntax (verlustfreier Red-Green-Baum)"]
    end

    subgraph L15["Schicht 1.5 — Gemeinsame Protokolltypen"]
        L15A["verum_protocol_types<br/>gemeinsame Typdefinitionen (keine Logik)"]
    end

    subgraph L2["Schicht 2 — Typsystem + Verifikation"]
        L2A["verum_types<br/>infer · unify · refinement · cubical"]
        L2B["verum_cbgr<br/>Referenzanalyse-Suite (Escape · NLL · Polonius · …)"]
        L2C["verum_smt<br/>fähigkeitsgeroutete SMT-Schicht"]
        L2D["verum_verification<br/>VCGen · Hoare · Taktiken"]
        L2E["verum_modules<br/>Resolver · Kohärenz · paralleler Loader"]
        L2F["verum_proof · verum_kernel · verum_source_proof<br/>portable verum-native/1-Prüfer · vertrauenswürdiger LCF-Kern"]
        L2G["verum_core<br/>typisierte Pipeline-IR"]
    end

    subgraph L3["Schicht 3 — Ausführung (VBC-first)"]
        L3A["verum_vbc<br/>Bytecode · Stufe-0-Interpreter · Codegen"]
        L3B["verum_codegen<br/>Stufe 1 LLVM-AOT (CPU) · MLIR-AOT (GPU)"]
    end

    subgraph L4["Schicht 4 — Orchestrierung & Werkzeuge"]
        L4A["verum_compiler<br/>Pipeline · Derives · Hygiene"]
        L4B["verum_cli · verum_lsp · verum_dap"]
        L4C["verum_workbench<br/>Studio-Arbeitsbereich · Agent-Werkzeuge"]
        L4D["verum_stdlib_precompiler<br/>Stdlib-Archiv zur Build-Zeit"]
    end

    OUT[["Ausführbare Datei / interpretiertes Ergebnis"]]

    SRC --> L0 --> L1A --> L15 --> L2
    SRC -.-> L1B -.-> L4B
    L2 -- "typisierte IR" --> L3
    L3 --> L4 --> OUT
```

## Wichtige Crates auf einen Blick {#key-crates-at-a-glance}

| Crate | Rolle |
|-------|-------|
| `verum_common`         | Semantische Typprimitive (`List`, `Text`, `Map`, …) und gemeinsame Layout-Konstanten. |
| `verum_fast_parser`    | Haupt-Recursive-Descent-Parser — direkt in den AST auf dem Kompilierungspfad. |
| `verum_ast`            | AST-Knotendefinitionen und Meta-Funktionsregister. |
| `verum_syntax`         | Verlustfreier Red-Green-Baum für Formatierer und IDE (nicht auf dem Kompilierungspfad). |
| `verum_protocol_types` | Gemeinsame Protokoll- / GAT- / CBGR-Prädikat-Typdefinitionen (keine Logik). |
| `verum_types`          | Inferenz, Unifikation, Verfeinerung, kubische Typen, abhängige Typen, Erschöpfungsprüfung, Berechnungseigenschaften. |
| `verum_cbgr`           | Referenzstufen-Analysesuite (Escape, NLL, Polonius, Points-to, SMT-Alias, …). |
| `verum_smt`            | Fähigkeitsgeroutete SMT-Schicht — Portfolio-Executor mit Kreuzvalidierung zwischen Solver-Adaptern. |
| `verum_verification`   | Hoare-Logik, VCGen, Taktik-Evaluator, abhängiger Verifizierer, Zertifikat-Replay. |
| `verum_proof`          | Eigenständige `#![forbid(unsafe_code)]` portable `verum-native/1`-Zertifikatprüfer mit dualer Substitution + NbE. |
| `verum_kernel`         | Vertrauenswürdiger Beweiskernel-Kern im LCF-Stil, der `verum_proof` sowie Meta-Prüfer, Axiome und Beweiser-Exporter umschließt. |
| `verum_source_proof`   | Prozessübergreifende Quellbeweis-Elaboration und begrenzter Replay-Worker (`verum-source-replay`). |
| `verum_core`           | Typisierte Pipeline-IR — der stabile Vertrag zwischen AST und Kernel. |
| `verum_modules`        | Modulauflösung, Kohärenz, paralleler Loader, Cog-Resolver. |
| `verum_vbc`            | Bytecode, Interpreter (Stufe 0), VBC-Codegen, Monomorphisierung, Archivformat. |
| `verum_codegen`        | LLVM-AOT- (CPU, Stufe 1) + MLIR-AOT- (GPU) Backends. |
| `verum_compiler`       | Phasenorchestrierung, Derives, Hygiene, eingebettete Stdlib, inkrementeller Compiler. |
| `verum_lsp`            | LSP-3.17-Server. |
| `verum_dap`            | Debug-Adapter-Protocol-Server. |
| `verum_workbench`      | Verum Studio-Host, gemeinsame Projektanalyse und geprüfte Agent-Operationen. |
| `verum_cli`            | Kommandozeilen-Frontend (Binärdatei `verum`). |

Die Tabelle hebt die Hauptkomponenten hervor. Unterstützende Crates umfassen:

- `verum_lexer`, `verum_ast_derive` und `verum_stdlib_precompiler`;
- `verum_error` und `verum_diagnostics` — Fehler- und Diagnosetypen;
- `verum_parser` — der verlustfreie, inkrementelle IDE-Parser, der von
  `verum_lsp`, `vtest` und Integrationstests verwendet wird (nicht auf dem
  Kompilierungspfad, der direkt über `verum_fast_parser` läuft);
- `verum_test_support`, `verum_integration_tests`;
- die sieben bauminternen LLVM-/MLIR-Binding-Crates unter `crates/llvm/`
  (`verum_llvm{,_sys,_derive}`, `verum_mlir{,_sys,_macro}`,
  `verum_tblgen`) — das Projekt verwendet weder `inkwell` noch `melior`;
- zwei interne SMT-Solver-Binding-Crates (`cvc5-sys`, `z3-src`) hinter
  `verum_smt`;
- die fünf Runner-Crates unter `vcs/`: `vtest`, `vbench`, `verum_vfuzz`
  (`vfuzz`), `isabelle_graph_import`, `meta_engines`.

Siehe **[Crate-Übersicht](/de/docs/architecture/crate-map)** für die vollständige
Workspace-Crate-Übersicht mit Schlüsseldateien und Einstiegspunkten.

## Pipeline-Zusammenfassung {#pipeline-summary}

```mermaid
flowchart TD
    P0["0 · Stdlib"]
    P1["1 · Parse (verum_fast_parser)"]
    P2["2 · Meta-Register"]
    P3["3 · Expansion"]
    P3A["3a · Verträge (SMT)"]
    P4["4 · Semantik + CBGR"]
    P4A["4a · Autodiff"]
    P4B["4b · Kontext"]
    P5["5 · VBC-Codegen"]
    P6["6 · Monomorphisierung"]
    P7["7 · Ausführung<br/>Stufe-0-Interp · Stufe-1-AOT"]
    P75["7.5 · Linken (nur AOT)"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A --> P4B --> P5 --> P6 --> P7 --> P75
```

MIR ist **nicht** Teil der Hauptpipeline — sie existiert ausschließlich für den
SMT-Verifizierer und fortgeschrittene Optimierungspässe. Vollständige
Phasendetails: **[Kompilierungspipeline](/de/docs/architecture/compilation-pipeline)**.

## Reifegrad der Fähigkeiten {#capability-maturity}

### Produktion {#production}

- Bidirektionale Typinferenz mit datenflusssensitiver Einschränkung (Narrowing).
- Verfeinerungstypen mit SMT-Entladung. `@verify(...)` akzeptiert 27
  Schreibweisen, die auf drei Stufen abgebildet werden — `runtime`, `static`
  und `proof`. `formal`, `thorough`, `certified`, `fast`, `synthesize`,
  `complexity_typed` sowie die drei `coherent_*`-Varianten fallen alle auf
  `proof` zusammen; die feinere Strategie, die sie benennen, wird nachgelagert
  über `VerifyStrategy` und nicht über die Stufe verteilt
  (`verum_verification::level`, `VerificationLevel::from_annotation`).
- Abhängige Typen — Π, Σ, Pfadtypen, berechenbare Univalenz.
- Kubischer Normalisierer mit HoTT-Primitiven und HITs.
- Fähigkeitsgeroutete SMT-Schicht, die Verifikationsbedingungen nach
  Theoriesignatur klassifiziert und den besten Solver-Adapter auswählt;
  Verpflichtungen mit hoher Zusicherung können durch paralleles Ausführen
  mehrerer Adapter kreuzvalidiert werden.
- VBC-Bytecode mit einem Dispatch-Table-Stufe-0-Interpreter.
- Stufe-1-LLVM-AOT-Codegen mit stufenbewusstem CBGR-Lowering
  (`Ref` / `RefChecked` / `RefUnsafe`) und direkten LLVM-IR-/`.ll`-Intrinsic-Modulen
  ohne projektseitig verfasste C/C++-Shims.
- CBGR-Speichersicherheit — eine mehrmodulige Analysesuite (Escape, NLL,
  Polonius, Points-to, SMT-Alias, Ownership, Lebensdauer, Nebenläufigkeit, …),
  die Stufenentscheidungen pro Referenz speist.
- Modulsystem: sieben Sichtbarkeiten — `public`, `public(cog)`,
  `public(super)`, `public(in path)`, `internal`, `protected` und standardmäßig
  privat (`verum_ast::decl::Visibility`) — sowie Kohärenz (Orphan + Overlap +
  Spezialisierung), Ranking von Zyklusbruch-Strategien und paralleles Laden.
- Strukturierte Nebenläufigkeit: `async`, `await`, `spawn`, `nursery`,
  Work-Stealing-Executor.
- Ressourcentypen, die der Compiler zählt: `type affine T` (höchstens einmal)
  und `type linear T` (genau einmal). Die Genau-einmal-Verpflichtung wird bei
  jedem `return` ebenso wie am Ende eines Rumpfes geprüft; eigene Parameter
  einer Funktion sind ausgenommen, da ein Parameter durch Verschieben (Move)
  eintritt und sein Gültigkeitsende der Ort seiner Zerstörung ist.
- Fähigkeitsabschwächung als Typen: `T with [Read, Write]` darf übergeben werden,
  wo `T with [Read]` verlangt wird, nicht jedoch umgekehrt (`error<E411>`). Ein
  uneingeschränktes `T` erfüllt jede Einschränkung — es gibt keine
  Einschränkung an, sodass seine Übergabe selbst eine Abschwächung darstellt.
  Beachten Sie, dass sich der Begriff „Fähigkeit“ (Capability) hier von
  „fähigkeitsgeroutetem SMT“ unterscheidet, das sich auf das Theorie-Routing
  von SMT-Solvern bezieht.
- LSP-3.17-Server, DAP-Debug-Server, Verum Studio-Arbeitsbereich, REPL.
- Eine CLI, die den gesamten Projektlebenszyklus abdeckt (`build`, `run`,
  `test`, `check`, `lint`, `fmt`, `audit`, `bench`, `doc`, `doctor`, `publish`, …).

### Validiert {#validated}

- MLIR-GPU-AOT-Pfad (`verum.tensor` → `linalg` → `gpu` → PTX / HSACO /
  SPIR-V / Metal), ausgelöst durch `@device(gpu)`.
- Beweistragende VBC-Archive mit `verum-native/1`-Replay über duale Substitution +
  NbE (`verum_proof`). `verum export` unterstützt `typed-ir` und `owl2-fs` und
  lehnt den Export von Theoremen für externe Beweisassistenten fail-closed ab
  (Exit-Code `106`), während `verum audit --kernel-soundness` und
  `--external-prover-replay` den abstrakten 38-Regeln-Kernel-Korrektheitsschema-Katalog
  für Lean, Coq, Isabelle (strukturelles Fragment) und Agda (Inventar)
  exportieren.
- Autodiff-Erzeugung (VJP) für `@differentiable`-Funktionen.
- Koinduktive Typen mit Produktivitätsanalyse.

### Experimentell {#experimental}

- Experimentelle JIT-Ausführungsmodi (`CompilationMode::Jit` über LLVM
  `ExecutionEngine` und `CompilationMode::MlirJit` über MLIR
  `ExecutionEngine`) für interaktive Hot-Reload-Workflows — keine produktiven
  Ausführungsstufen.
- CPU-Pfad über MLIR (LLVM bleibt das produktive CPU-Backend).
- Erweiterte Verfeinerungsreflexion mit Hinweisen zur Quantoreninstanziierung.
- Erweiterungen für Separationslogik in `verum_verification`.

## Systeminvarianten {#invariants-of-the-system}

Diese Invarianten gelten über jeden Codepfad und jede Phase hinweg. Wenn Sie
eine Ausnahme finden, handelt es sich fast sicher um einen Fehler:

### 1. VBC ist die einzige Zwischendarstellung {#1-vbc-is-the-single-intermediate}

Jedes Quellprogramm kompiliert zu VBC. Weder der Stufe-0-Interpreter noch das
Stufe-1-LLVM-AOT-Backend konsumieren rohen AST direkt, um ein Programm
auszuführen. VBC zu umgehen würde die Semantik über die Stufen hinweg
fragmentieren und ist eine unzulässige Entwurfsrichtung.

### 2. Verifikation ist monoton die Leiter hinauf {#2-verification-is-monotone-up-the-ladder}

Besteht eine Funktion `@verify(proof)`, so besteht sie jede lockerere Stufe
(`static`, `runtime`). Das Hochstufen einer Stufe macht eine Funktion niemals
plötzlich gültig — nur ungültig —, sodass Aufrufer sich auf die strengeren
Garantien ihrer aufgerufenen Funktionen verlassen können.

Dies ist eine Entwurfseigenschaft, keine erneute Laufzeitprüfung.
`VerificationLevel` (`Runtime`, `Static`, `Proof`) leitet `Ord` nicht ab, und
nichts in der Pipeline führt eine Funktion auf einer lockereren Stufe erneut
aus, um die Implikation zu bestätigen. Sie gilt, weil die Stufen per
Konstruktion geschachtelt sind — die lockereren Analysen sind strikt schwächere
Verpflichtungen über denselben Verifikationsbedingungen —, und jeder
Verifikationspass wahrt diese Monotonie.

### 3. CBGR-Herabstufungen sind explizit {#3-cbgr-demotions-are-explicit}

Der Compiler darf `&T` stillschweigend zu `&checked T` **hochstufen**, wenn die
Escape-Analyse erfolgreich ist. Er darf niemals stillschweigend **herabstufen**
— ein Stufe-2-`&unsafe T` erfordert auf Quellebene immer einen `unsafe`-Block.

Das Kompilieren von `fn read(r: &unsafe Cell) -> Int { r.n }` und sein Aufruf
als `read(&unsafe c)` außerhalb eines `unsafe`-Blocks wird abgelehnt:

```text
error: unsafe reference requires unsafe block: `unsafe { &unsafe expr }`
```

### 4. Kontexte propagieren; sie sind niemals ambient {#4-contexts-propagate-they-are-never-ambient}

Die `using [...]`-Klausel einer Funktion ist maßgeblich. Eine aufgerufene
Funktion kann keinen Kontext erwerben, den der Aufrufer nicht bereitgestellt hat.
Ein gespawnter Task erbt standardmäßig den Kontextstack des Eltern-Tasks,
während explizites Weiterleiten (`spawn using [...]`) alles andere verwirft.

### 5. Keine versteckte Allokation {#5-no-hidden-allocation}

Verwenden Sie `Heap.new(value)` für einen eindeutigen Eigentümer und
`Shared.new(value)` für einen referenzgezählten Eigentümer. Kollektionen können
Speicher mit `with_capacity(n)` reservieren. Arena-Pools stellen ihre eigene
Allokations-API bereit.

### 6. Erschöpfungsprüfung erfolgt dort, wo sie entscheidbar ist {#6-exhaustiveness-is-checked-where-it-can-be-decided}

Ein `match` über einen Summentyp oder ein `Bool` ohne Guard in irgendeinem Zweig
muss jeden Fall abdecken; ein fehlender Fall erzeugt `error<E0601>`, keine
Laufzeit-Panik. Aktive Muster sind opak — ein Catch-all `_ => …` ist
erforderlich, wenn sie die einzigen Alternativen sind.

Was bewusst nicht auf Erschöpfung geprüft wird:

```verum
type Shade is Red | Green | Blue;

fn pick(c: Shade, n: Int) -> Int {
    match c {
        Shade.Red   if n > 0 => 1,
        Shade.Green          => 2,
    }                        // akzeptiert — ein Zweig trägt einen Guard,
}                            // und Shade.Blue wird überhaupt nicht abgedeckt

fn small(n: Int) -> Int {
    match n {
        0 => 1,
        1 => 2,
    }                        // akzeptiert — Int hat keine endliche
}                            // Konstruktormenge für Erschöpfungsprüfung
```

Ein Guard macht die statische Abdeckung ungenau (der Prüfer kann im Allgemeinen
nicht entscheiden, ob `Red if n > 0` `Red` abdeckt), und `Int`, `Float` sowie
`Text` besitzen keine endliche Menge von Konstruktoren zum Aufzählen. Die
Erschöpfungsprüfung gilt speziell für unbewachte `match`-Ausdrücke über
endliche Summentypen und `Bool`.

### 7. Berechnungseigenschaften und Kontexte sind im Typ sichtbar {#7-computational-properties-and-contexts-are-visible-in-the-type}

Verum trennt zwei orthogonale Mechanismen und legt beide in jeder
Funktionssignatur offen:

- **Kontextsystem (Laufzeit-Dependency-Injection)** — deklariert mit `context`,
  installiert mit `provide` und angefordert über `using [Logger, Database, ...]`.
  Standardbibliothekskontexte in `core/context/standard.vr` (`Logger`,
  `Database`, `Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`,
  `FileSystem` sowie das aus `core/context/random.vr` re-exportierte `Random`)
  sowie benutzerdefinierte Kontexte sind niemals ambient; eine Aufrufstelle
  sieht jede erforderliche Laufzeitabhängigkeit in der Signatur.
- **Berechnungseigenschaften (Seiteneffektverfolgung zur Kompilierzeit)** —
  `Pure`, `IO`, `Async`, `Fallible` und `Mutates` werden zur Kompilierzeit mit
  null Laufzeit-Overhead verfolgt (`verum_types/src/computational_properties.rs`)
  und in Signaturen wie `async fn` und `throws(E)` sichtbar gemacht.

Eingebaute Primitive wie `print`, `assert` und `panic` benötigen keine
`using [...]`-Klausel, während benutzerdefinierte und
Standardbibliothekskontexte dies immer tun.

### 8. Eine Ressourcenverpflichtung wird gezählt, nicht vorgeschlagen {#8-a-resource-obligation-is-counted-not-suggested}

`type affine T` bedeutet höchstens einmal und `type linear T` genau einmal, und
beide werden vom Compiler erzwungen und nicht bloß durch einen Lint angeregt.
Das Verwerfen eines `linear`-Werts — das Erreichen des Funktionsendes oder
eines `return`, während man noch einen hält — erzeugt `error<E303>: linear value '...' must be consumed exactly once`. Eigene Parameter einer Funktion sind
ausgenommen: Ein Parameter kam durch Verschieben (Move) herein, und sein
Gültigkeitsende ist der Ort seiner Zerstörung, was kanonische Konsumenten wie
`fn close(h: Handle) { }` ermöglicht.

Das Konsumieren eines Werts in jedem Zweig eines `match` wird akzeptiert, da
genau ein Zweig ausgeführt wird; das Konsumieren in einem Zweig und erneute
Verwenden nach dem `match` wird abgelehnt.

### 9. Eine Fähigkeit darf abgegeben, niemals erworben werden {#9-a-capability-may-be-given-away-never-acquired}

`T with [Read, Write]` darf übergeben werden, wo `T with [Read]` verlangt wird.
Die Umkehrung ist `error<E411>` und benennt, was der Wert trägt und was
verlangt wurde. Ein uneingeschränktes `T` erfüllt jede Einschränkung — es gibt
keine Einschränkung an, d. h. volle Rechte, sodass seine Übergabe selbst eine
Abschwächung ist.

Eine Fähigkeit schränkt ein, was mit einem Wert getan werden darf; sie ändert
nicht, was der Wert ist, sodass ein eingeschränkter Record weiterhin ein Record
ist und seine Felder erreichbar bleiben — `fn narrow(s: Store with [Read]) -> Int { s.n }`
kompiliert, und Aufrufer, die entweder `Store with [Read, Write]` oder einen
uneingeschränkten `Store` übergeben, erfüllen es sauber.

## Datenfluss über Schichten hinweg {#data-flow-across-layers}

```mermaid
flowchart TD
    SRC[".vr-Quelltext"]
    RG["Red-Green-Baum<br/>verlustfreie Syntax (verum_parser · verum_syntax)"]
    AST["Abstrakter Syntaxbaum<br/>(verum_lexer · verum_fast_parser)"]
    NR["Namensaufgelöster AST"]
    TA[TypedAST]
    VA[VerifiedAST]
    EA["Expandierter AST"]
    VBC["VBC-Module"]
    OUT["Ausführbare Datei / .cog-Archiv"]
    LSP[["verum_lsp · Umbenennen · Formatieren ·<br/>strukturierte Bearbeitungen"]]
    CBGR[["CBGR-Analyse<br/>(parallel)"]]
    MONO[["Monomorphisierung<br/>(parallel)"]]
    T0[["Stufe 0: VBC-Interpreter"]]
    T1[["Stufe 1 AOT: LLVM IR → nativ · MLIR → GPU"]]

    SRC -- "Direct-to-AST-Parse (Kompilierungspfad)" --> AST
    SRC -. "verlustfreies inkrementelles Parsing (IDE-Pfad)" .-> RG
    RG -.-> LSP
    AST -- "Auflösung + Module" --> NR
    NR -- "Typinferenz" --> TA
    TA -.-> CBGR
    TA -- "Verfeinerung + SMT" --> VA
    VA -- "Makroexpansion<br/>+ Hygiene" --> EA
    EA -.-> MONO
    EA -- "VBC-Lowering" --> VBC
    VBC --> T0
    VBC --> T1
    T0 --> OUT
    T1 --> OUT
```

Der Kompilierungspfad parst `.vr`-Quelltext über `verum_lexer` und
`verum_fast_parser` direkt in den AST, ohne Red-Green-Baum-Allokation. Der
verlustfreie Red-Green-Baum (`verum_parser` / `verum_syntax`) läuft auf einem
separaten IDE-Zweig für `verum_lsp`, Formatierung und inkrementelle
Editor-Operationen. Gestrichelte Pfeile innerhalb der Kompilierungspipeline
markieren parallele Pässe, die in das Lowering einfließen.

## Wichtige Entwurfsentscheidungen (und warum) {#key-design-decisions-and-why}

### Warum VBC als stabile IR? {#why-vbc-as-the-stable-ir}

Ein stabiler Bytecode liefert:
- Ein **einziges Lowering** vom Quelltext zur Ausführung; keine Aufspaltung
  zwischen interpretiertem und kompiliertem Pfad.
- Eine **Werkzeugoberfläche** für Inspektoren, Disassembler, Fuzzer und
  Cog-übergreifende Caches.
- **Beweistragende Distribution** — Cogs werden als `.cog`-Archive ausgeliefert,
  die VBC plus optionale Beweiszertifikate enthalten; Validatoren können erneut
  prüfen, ohne Verum-Quelltext neu zu parsen.

### Warum fähigkeitsgeroutetes SMT? {#why-capability-routed-smt}

Verschiedene Solver-Implementierungen haben unterschiedliche Stärken — manche
sind stärker bei linearer Arithmetik und quantorenfreien Fragmenten, andere bei
Zeichenketten, Bitvektoren mit Interpretation, der Suche nach endlichen
Modellen oder bestimmten Theoriekombinationen. Der Fähigkeits-Router
klassifiziert jede Verpflichtung anhand ihrer Theoriesignatur und leitet sie an
den am besten geeigneten Adapter weiter. Der Portfolio-Executor kann zudem bei
Verpflichtungen mit hoher Zusicherung mehrere Adapter parallel laufen lassen
und kreuzvalidieren. Die Schnittstelle ist solver-agnostisch, sodass Adapter
ausgetauscht werden können, ohne die Verifikationspipeline zu berühren.

### Warum drei CBGR-Stufen? {#why-three-cbgr-tiers}

Eine einzige Stufe erzwingt einen Kompromiss: Entweder zahlt man die Prüfung
bei jeder Dereferenzierung überall, oder man bürdet manuelle
Lebensdauersicherheit rohen Zeigern auf. Drei Stufen erlauben es dem Compiler,
automatisch hochzustufen, wo die Escape-Analyse Sicherheit beweist,
standardmäßig Generationenprüfungen zur Laufzeit beizubehalten, wo Referenzen
entweichen, und Kosten für Sicherheit nur dort zu erheben, wo sie benötigt
werden.

### Warum ein einheitlicher `verum_compiler`-Phasenorchestrator? {#why-unified-verumcompiler-phase-orchestrator}

Phasen haben nicht-triviale Abhängigkeiten — CBGR benötigt Typen, aber auch
eingeschränkte Typen aus Guards; Makroexpansion kann neue Typen erzeugen, die die
Inferenz neu starten. Ein einzelner Orchestrator mit einem deklarativen
Phasen-DAG ist leichter nachvollziehbar als phasenweise Implementierungen pro
Crate.

## Dokumente in diesem Abschnitt {#documents-in-this-section}

- **[Kompilierungspipeline](/de/docs/architecture/compilation-pipeline)**
  — Phasen 0 bis 7.5 im Detail.
- **[VBC Bytecode](/de/docs/architecture/vbc-bytecode)** — Opcode-Übersicht,
  Modulformat, Interpreter.
- **[Laufzeitstufen](/de/docs/architecture/runtime-tiers)** — Stufe-0-Interpreter
  vs. Stufe-1-AOT, GPU-Dualpfad, Async-Scheduler.
- **[CBGR-Interna](/de/docs/architecture/cbgr-internals)** — Header-Layout,
  Capability-Bits, VBC-Stufen-Opcodes, MLIR-Dialekt.
- **[Codegen](/de/docs/architecture/codegen)** — LLVM-AOT- (CPU) und
  MLIR-AOT- (GPU) Backends.
- **[Intrinsic- und ABI-Verträge](/de/docs/architecture/intrinsic-and-abi-contracts)**
  — VBC-Intrinsic-Dispatch-Autorität, Lowering ohne C-Shims,
  Rückgabereferenz- und FFI-Bytepuffer-Verträge.
- **[Stdlib-Ring-Architektur](/de/docs/architecture/stdlib-ring-architecture)**
  — geschichtete `core/`-Standardbibliotheksringe und Abhängigkeitsgrenzen.
- **[No-libc-Architektur](/de/docs/architecture/no-libc-architecture)**
  — Stufe-1-AOT-Betriebssystemgrenzen und Link-Audit-Regeln.
- **[Vertrauenswürdiger Kernel](/de/docs/architecture/trusted-kernel)** —
  `verum_proof`, `verum_kernel` und TCB-Grenzen.
- **[SMT-Integration](/de/docs/architecture/smt-integration)** — wie
  Solver-Adapter eingebunden sind.
- **[Verifikationspipeline](/de/docs/architecture/verification-pipeline)**
  — Phase-3a- und Phase-4-Solver-Interna.
- **[Inkrementelle Kompilierung](/de/docs/architecture/incremental-compilation)**
  — Fingerprinting und Cache-Strategie.
- **[Ausführungsumgebung (θ+)](/de/docs/architecture/execution-environment)**
  — einheitlicher Speicher / Fähigkeiten / Wiederherstellung / Nebenläufigkeit pro Task.
- **[Crate-Übersicht](/de/docs/architecture/crate-map)** — alle 43
  Workspace-Crates mit Schlüsseldateien und Build-Reihenfolge.
