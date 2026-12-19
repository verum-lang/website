---
sidebar_position: 1
title: Architekturübersicht
description: "Die geschichtete Architektur des Verum-Compilers — VBC-first, fähigkeitsgesteuertes SMT und die Trennung der beiden Bedeutungen von „Stufe“."
locale: "de"
canonicalId: "architecture/overview"
canonicalSha256: "c847fcc92a982bea"
slug: "/de/docs/architecture/overview"
---

# Architekturübersicht {#architecture-overview}

Verum ist ein **VBC-first**-Compiler: Jedes Programm wird nach Verum Bytecode
abgesenkt, und VBC (Verum Bytecode) wird entweder interpretiert oder über LLVM in
nativen Code kompiliert. Ein separater MLIR-Pfad erzeugt GPU-Binaries für Code
mit `@device(gpu)`, und sowohl LLVM als auch MLIR besitzen zusätzlich einen
JIT-Einstiegspunkt (`execute_llvm_jit`, `run_mlir_jit` in
`verum_compiler::pipeline`).

**„Stufe“ (Tier) bedeutet in dieser Codebasis zwei verschiedene Dinge, und ihre
Verwechslung ist das häufigste Missverständnis auf dieser Seite.**
AUSFÜHRUNGS-Stufen sind der Interpreter und der AOT-Compiler. CBGR-Stufen sind
die drei Referenzarten — `&T` (zur Laufzeit geprüft), `&checked T` und
`&unsafe T` (beide kostenfrei) — und genau sie benennt `CbgrTier::Tier0/1/2` in
`verum_vbc`. Der Compiler ist ein Rust-Workspace, der in fünf Schichten
gegliedert ist, ergänzt durch eine dünne Schicht 1.5 gemeinsamer
Protokoll-Typdefinitionen, um eine ansonsten zirkuläre Abhängigkeit zwischen dem
Typsystem und dem SMT-Backend aufzubrechen.

## Lesepfade {#reading-paths}

Je nachdem, warum Sie hier sind:

- **Sie möchten Verum einfach nutzen?** Überspringen Sie diesen Abschnitt.
  Gehen Sie zu [Sprache/Übersicht](/de/docs/language/overview).
- **Neugierig auf die Interna?** Lesen Sie diese Seite, dann die
  [Kompilierungspipeline](/de/docs/architecture/compilation-pipeline),
  dann [VBC-Bytecode](/de/docs/architecture/vbc-bytecode).
- **Sie möchten zum Compiler beitragen?** Lesen Sie diese Seite, dann die
  [Crate-Karte](/de/docs/architecture/crate-map),
  dann das Crate, dessen Bereich Sie bearbeiten.
- **Sie debuggen ein Compiler-Problem?** Finden Sie das wahrscheinliche Crate in der
  [Crate-Karte](/de/docs/architecture/crate-map) und folgen Sie der Spalte
  `Key files`.
- **Sie schreiben ein Werkzeug (Fuzzer, Linter, Übersetzer)?** Lesen Sie
  [VBC-Bytecode](/de/docs/architecture/vbc-bytecode) — VBC ist die stabile
  Zwischenrepräsentation.

## Das Gesamtbild {#the-big-picture}

```mermaid
flowchart TD
    SRC[["Quellcode (.vr)"]]

    subgraph L0["Schicht 0 — Fundament"]
        L0A[verum_common · verum_error]
    end

    subgraph L1["Schicht 1 — Parsing"]
        L1A["verum_lexer (logos) → verum_fast_parser"]
        L1B["verum_ast · verum_syntax<br/>verlustfreier Red-Green-Baum"]
    end

    subgraph L15["Schicht 1.5 — Gemeinsame Protokolltypen"]
        L15A["verum_protocol_types<br/>gemeinsame Typdefinitionen (ohne Logik)"]
    end

    subgraph L2["Schicht 2 — Typsystem + Verifikation"]
        L2A["verum_types<br/>Inferenz · Unifikation · Verfeinerung · kubisch"]
        L2B["verum_cbgr<br/>Referenzanalyse-Suite (Escape · NLL · Polonius · …)"]
        L2C["verum_smt<br/>fähigkeitsgesteuerte SMT-Schicht"]
        L2D["verum_verification<br/>VCGen · Hoare · Taktiken"]
        L2E["verum_modules<br/>Resolver · Kohärenz · paralleler Loader"]
        L2F["verum_kernel<br/>LCF-artiger vertrauenswürdiger Checker"]
        L2G["verum_core<br/>typisierte Pipeline-IR"]
    end

    subgraph L3["Schicht 3 — Ausführung (VBC-first)"]
        L3A["verum_vbc<br/>Bytecode · Interpreter · Codegen"]
        L3B["verum_codegen<br/>LLVM (CPU) · MLIR (GPU)"]
    end

    subgraph L4["Schicht 4 — Orchestrierung & Werkzeuge"]
        L4A["verum_compiler<br/>Pipeline · Derives · Hygiene"]
        L4B["verum_cli · verum_lsp · verum_dap"]
        L4C["verum_workbench<br/>Studio-Arbeitsbereich · Agentenwerkzeuge"]
        L4D["verum_stdlib_precompiler<br/>Stdlib-Archiv zur Build-Zeit"]
    end

    OUT[["Ausführbares Programm / interpretiertes Ergebnis"]]

    SRC --> L0 --> L1 --> L15 --> L2
    L2 -- "typisierte IR" --> L3
    L3 --> L4 --> OUT
```

## Die wichtigsten Crates im Überblick {#key-crates-at-a-glance}

| Crate | Rolle |
|-------|-------|
| `verum_common`         | Semantische Typ-Primitive (`List`, `Text`, `Map`, …) und gemeinsame Layout-Konstanten. |
| `verum_fast_parser`    | Primärer Recursive-Descent-Parser — direkt in den AST. |
| `verum_ast`            | AST-Knotendefinitionen. |
| `verum_syntax`         | Verlustfreier Red-Green-Baum für Formatierer und IDE. |
| `verum_protocol_types` | Gemeinsame Protokoll- / GAT- / CBGR-Prädikat-Typdefinitionen (ohne Logik). |
| `verum_types`          | Inferenz, Unifikation, Verfeinerung, kubische Typen, abhängige Typen, Vollständigkeit. |
| `verum_cbgr`           | Referenzstufen-Analysesuite (Escape, NLL, Polonius, Points-to, SMT-Alias, …). |
| `verum_smt`            | Fähigkeitsgesteuerte SMT-Schicht — Portfolio-Executor mit Kreuzvalidierung zwischen Solver-Adaptern. |
| `verum_verification`   | Hoare-Logik, VCGen, Taktik-Evaluator, abhängiger Verifizierer, Zertifikats-Replay. |
| `verum_kernel`         | LCF-artiger vertrauenswürdiger Kernel — einziges Mitglied der TCB. |
| `verum_core`           | Typisierte Pipeline-IR — der stabile Vertrag zwischen AST und Kernel. |
| `verum_modules`        | Modulauflösung, Kohärenz, paralleler Loader, Cog-Resolver. |
| `verum_vbc`            | Bytecode, Interpreter (Stufe 0), VBC-Codegen, Monomorphisierung, Archivformat. |
| `verum_codegen`        | Backends für LLVM (CPU) + MLIR (GPU). |
| `verum_compiler`       | Phasenorchestrierung, Derives, Hygiene, eingebettete Stdlib, inkrementeller Compiler. |
| `verum_lsp`            | LSP-3.17-Server. |
| `verum_dap`            | Debug-Adapter-Protocol-Server. |
| `verum_workbench`      | Studio-Host, gemeinsame Projektanalyse und geprüfte Agentenoperationen. |
| `verum_cli`            | Kommandozeilen-Frontend (Binary `verum`). |

Die Tabelle hebt die Hauptkomponenten hervor. Zu den unterstützenden Crates gehören:

- `verum_lexer` (im obigen Diagramm enthalten, nicht in der Tabelle) und
  `verum_stdlib_precompiler` (ebenso);
- `verum_error` und `verum_diagnostics` — Fehler- und Diagnosetypen;
- `verum_parser` — der IDE-Parser, verlustfrei und inkrementell. Er liegt
  **nicht** auf dem Kompilierpfad, der über `verum_fast_parser` läuft;
  `verum_lsp` ist sein Konsument;
- `verum_test_support`, `verum_integration_tests`, `cvc5-sys`;
- die sieben im Repository enthaltenen LLVM-/MLIR-Binding-Crates unter `crates/llvm/`
  (`verum_llvm{,_sys,_derive}`, `verum_mlir{,_sys,_macro}`,
  `verum_tblgen`) — das Projekt verwendet kein `inkwell`;
- die fünf Runner-Crates unter `vcs/`: `vtest`, `vbench`, `vfuzz`,
  `isabelle_graph_import`, `meta_engines`.

Siehe die **[Crate-Karte](/de/docs/architecture/crate-map)** für jedes Crate
mit den wichtigsten Dateien und Einstiegspunkten.

## Pipeline-Zusammenfassung {#pipeline-summary}

```mermaid
flowchart TD
    P0["0 · Stdlib"]
    P1["1 · Parsen"]
    P2["2 · Meta-Register"]
    P3["3 · Expandieren"]
    P3A["3a · Verträge (SMT)"]
    P4["4 · Semantik + CBGR"]
    P4A["4a · Autodiff"]
    P4B["4b · Kontext"]
    P5["5 · VBC-Codegen"]
    P6["6 · Monomorphisierung"]
    P7["7 · Ausführen<br/>Stufe 0 Interp · Stufe 1 AOT"]
    P75["7.5 · Linken (nur AOT)"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A --> P4B --> P5 --> P6 --> P7 --> P75
```

MIR gehört **nicht** zur Hauptpipeline — sie existiert ausschließlich für den
SMT-Verifizierer und fortgeschrittene Optimierungspässe. Vollständige Phasendetails:
**[Kompilierungspipeline](/de/docs/architecture/compilation-pipeline)**.

## Was heute implementiert ist {#what-s-implemented-today}

### Produktionsreif {#production-ready}

- Bidirektionale Typinferenz mit datenfluss-sensitiver Eingrenzung.
- Verfeinerungstypen mit SMT-Entladung. `@verify(...)` akzeptiert 27
  Schreibweisen, die auf DREI Stufen abgebildet werden — `runtime`, `static` und
  `proof`. `formal`, `thorough`, `certified`, `fast`, `synthesize`,
  `complexity_typed` und die drei `coherent_*`-Varianten fallen alle auf
  `proof` zusammen; die feinere Strategie, die sie benennen, wird nachgelagert
  durch `VerifyStrategy` gesteuert, nicht durch die Stufe. (`verum_verification::level`,
  `VerificationLevel::from_annotation`.)
- Abhängige Typen — Π, Σ, Pfadtypen, berechenbare Univalenz.
- Kubischer Normalisierer mit HoTT-Primitiven und HITs.
- Fähigkeitsgesteuerte SMT-Schicht, die Verpflichtungen nach Theoriesignatur
  klassifiziert und den besten Solver-Adapter auswählt; Verpflichtungen mit
  Markierung für hohe Vertrauenswürdigkeit können durch parallele Ausführung
  mehrerer Adapter kreuzvalidiert werden.
- VBC-Bytecode mit primären + erweiterten Opcode-Tabellen und einem
  Dispatch-Table-Interpreter.
- LLVM-AOT-Codegen mit stufenbewusstem CBGR-Lowering
  (`Ref` / `RefChecked` / `RefUnsafe`).
- CBGR-Speichersicherheit — eine mehrstufige Analysesuite (Escape, NLL,
  Polonius, Points-to, SMT-Alias, Eigentümerschaft, Lebensdauer, Nebenläufigkeit, …),
  die pro Referenz Stufenentscheidungen speist.
- Modulsystem: sieben Sichtbarkeiten — `public`, `public(cog)`,
  `public(super)`, `public(in path)`, `internal`, `protected` und
  standardmäßig privat (`verum_ast::decl::Visibility`) — sowie Kohärenz
  (Orphan + Overlap + Spezialisierung), Ranking von Zyklusbruchstrategien und
  paralleles Laden.
- Strukturierte Nebenläufigkeit: `async`, `await`, `spawn`, `nursery`,
  Work-Stealing-Executor.
- Ressourcentypen, die der Compiler zählt: `type affine T` (höchstens einmal)
  und `type linear T` (genau einmal). Die Genau-einmal-Verpflichtung wird an
  jedem `return` sowie am Ende eines Rumpfes geprüft; die eigenen Parameter einer
  Funktion sind ausgenommen, weil ein Parameter durch Move hineingelangt und am
  Ende seines Gültigkeitsbereichs zerstört wird.
- Fähigkeitsabschwächung als Typen: `T with [Read, Write]` darf übergeben werden,
  wo `T with [Read]` verlangt ist, aber nicht umgekehrt
  (`error<E411>`). Ein uneingeschränktes `T` erfüllt jede Einschränkung — es
  gibt keine Einschränkung an, sodass seine Übergabe selbst bereits eine
  Abschwächung ist. HINWEIS: Das Wort ist auf dieser Seite überladen:
  „fähigkeitsgesteuertes SMT“ weiter unten betrifft die Solver-Auswahl und hat
  mit diesen Fähigkeiten nichts zu tun.
- LSP-3.17-Server, DAP-Debug-Server, Studio-Arbeitsbereich, REPL.
- Eine CLI, die den gesamten Projektlebenszyklus abdeckt (build, run, test,
  check, lint, fmt, audit, bench, doc, doctor, publish, …).

### Neuer, aber validiert {#newer-but-validated}

- MLIR-GPU-Pfad (verum.tensor → linalg → gpu → PTX / HSACO / SPIR-V /
  Metal), ausgelöst durch `@device(gpu)`.
- Beweistragende VBC-Archive mit Export nach Coq / Lean / Dedukti / Metamath.
- Autodiff-(VJP-)Erzeugung für `@differentiable`-Funktionen.
- Koinduktive Typen mit Produktivitätsanalyse.

### Experimentell {#experimental}

- CPU-Pfad über MLIR (LLVM bleibt der Standard für die CPU).
- Erweiterte Verfeinerungsreflexion mit Hinweisen zur Quantoreninstanziierung.
- Trennungslogik-Erweiterungen in `verum_verification`.

## Systeminvarianten {#invariants-of-the-system}

Diese Invarianten gelten über jeden Codepfad und jede Phase hinweg. Wenn Sie
eine Ausnahme finden, handelt es sich fast sicher um einen Fehler:

### 1. VBC ist die einzige Zwischenrepräsentation {#1-vbc-is-the-single-intermediate}

Jedes Quellprogramm kompiliert nach VBC. Nichts — weder der Interpreter noch
LLVM noch der Verifizierer — schaut direkt auf den AST, um Ausgabe zu erzeugen.
VBC zu umgehen würde die Semantik fragmentieren und ist eine strikt untersagte
Designrichtung.

### 2. Verifikation verläuft entlang der Leiter monoton {#2-verification-is-monotone-up-the-ladder}

Wenn eine Funktion `@verify(proof)` besteht, besteht sie auch jede lockerere Stufe
(`static`, `runtime`). Das Hochstufen eines Niveaus macht eine Funktion niemals
plötzlich gültig — nur ungültig —, sodass Aufrufer sich auf die strengeren
Garantien ihrer aufgerufenen Funktionen verlassen können.

DIES IST EINE DESIGNEIGENSCHAFT, keine geprüfte Eigenschaft. `VerificationLevel`
(`Runtime`, `Static`, `Proof`) leitet `Ord` nicht ab, und nichts in der Pipeline
führt eine Funktion auf einer lockereren Stufe erneut aus, um die Implikation zu
bestätigen. Sie gilt, weil die Stufen konstruktionsbedingt geschachtelt sind —
die lockereren Analysen sind strikt schwächere Verpflichtungen über denselben
Verifikationsbedingungen — und sie würde durch eine Analyse gebrochen, die dem
NAMEN nach lockerer ist, aber eine andere Frage stellt. Lesen Sie dies als eine
Invariante, die die Implementierungen einhalten müssen, nicht als eine, die der
Compiler für sie erzwingt.

### 3. CBGR-Herabstufungen sind explizit {#3-cbgr-demotions-are-explicit}

Der Compiler darf `&T` stillschweigend zu `&checked T` **hochstufen** (wenn die
Escape-Analyse erfolgreich war). Er darf niemals stillschweigend **herabstufen** —
ein `&unsafe T` der Stufe 2 erfordert auf Quellebene stets einen `unsafe`-Block.

Verifiziert durch Kompilieren von `fn read(r: &unsafe Box) -> Int { r.n }` und
Aufruf als `read(&unsafe b)`, was abgelehnt wird:

```text
error: unsafe reference requires unsafe block: `unsafe { &unsafe expr }`
```

— eine Ablehnung, die wie oben ausgegeben keinen Fehlercode trägt, sodass ein
Gate, das nach `error<E…>` filtert, diese Invariante mit null bewertet.

### 4. Kontexte propagieren; sie sind niemals ambient {#4-contexts-propagate-they-are-never-ambient}

Die `using [...]`-Klausel einer Funktion ist maßgeblich. Eine aufgerufene Funktion
kann keinen Kontext erlangen, den der Aufrufer nicht bereitgestellt hat. Ein
gespawnter Task erbt standardmäßig den Kontext-Stack des Eltern-Tasks, aber eine
explizite Weiterleitung (`spawn using [...]`) verwirft alles Übrige.

### 5. Keine versteckte Allokation {#5-no-hidden-allocation}

Verwenden Sie `Heap.new(value)` für einen eindeutigen Eigentümer und
`Shared.new(value)` für einen referenzgezählten Eigentümer. Sammlungen können
Speicher mit `with_capacity(n)` reservieren. Arena-Pools stellen ihre eigene
Allokations-API bereit.

### 6. Vollständigkeit wird geprüft, wo sie entscheidbar ist {#6-exhaustiveness-is-checked-where-it-can-be-decided}

Ein `match` über einer VARIANTE oder einem `Bool`, ohne Guard an irgendeinem Arm,
muss jeden Fall abdecken; ein fehlender Fall ergibt `error<E0601>`, keine
Laufzeit-Panic. Aktive Muster sind opak — ein Auffangzweig `_ => …` ist
erforderlich, wenn sie die einzigen Alternativen sind.

WAS NICHT GEPRÜFT WIRD, und zwar absichtlich und nicht aus Versehen:

```verum
type Shade is Red | Green | Blue;

fn pick(c: Shade, n: Int) -> Int {
    match c {
        Shade.Red   if n > 0 => 1,
        Shade.Green          => 2,
    }                        // akzeptiert — ein Arm trägt einen Guard,
}                            // und Shade.Blue ist überhaupt nicht abgedeckt

fn small(n: Int) -> Int {
    match n {
        0 => 1,
        1 => 2,
    }                        // akzeptiert — Int besitzt keine endliche
}                            // Konstruktormenge für Vollständigkeit
```

Ein Guard macht die Analyse unpräzise (der Checker kann nicht entscheiden, ob
`Red if n > 0` ganz `Red` abdeckt), und `Int`, `Float` sowie `Text` besitzen
keine endliche Menge abzudeckender Konstruktoren. Beide Fälle fallen auf das
Laufzeitverhalten von `match` durch, wenn nichts passt; diese Invariante bezieht
sich also auf VARIANTEN, nicht auf jedes `match`. Verifiziert durch Kompilieren
der drei obigen Programme.

### 7. Effekte sind im Typ sichtbar {#7-effects-are-visible-in-the-type}

`async fn`, `throws(E)`, `using [Logger, Database, ...]` — alle Effekte erscheinen
im Funktionstyp. Eine Aufrufstelle erkennt exakt, was eine Funktion tut, ohne den
Rumpf zu öffnen. Das Typsystem weigert sich, sie zu verbergen. (Eingebaute Effekte
wie `print` / `assert` / `panic` benötigen keine `using`-Klausel; benutzerdefinierte
Kontexte aus `core/context/standard.vr` — Logger, Database, Clock, Metrics,
RateLimiter — hingegen schon.)

### 8. Eine Ressourcenpflicht wird gezählt, nicht nur vorgeschlagen {#8-a-resource-obligation-is-counted-not-suggested}

`type affine T` bedeutet höchstens einmal und `type linear T` genau einmal, und
beides wird vom Compiler entschieden, nicht von einem Lint. Das Verwerfen eines
`linear`-Wertes — das Erreichen eines Funktionsendes oder eines `return`, während
man noch einen solchen Wert hält — ergibt `error<E303>`. Die eigenen Parameter
einer Funktion sind ausgenommen: Ein Parameter gelangt durch Move hinein und das
Ende seines Gültigkeitsbereichs ist der Ort seiner Zerstörung; zu verlangen, dass
er nochmals weitergereicht wird, würde `fn close(h: Handle) { }` — den kanonischen
Konsumenten — zu genau dem machen, was ein `type linear` nicht haben könnte.

Einen Wert in JEDEM Arm eines `match` zu konsumieren ist korrekt und wird
akzeptiert, weil genau ein Arm ausgeführt wird. Ihn in einem Arm zu konsumieren
und nach dem `match` zu verwenden wird abgelehnt, weil ein Ausführungspfad beide
erreicht.

Verifiziert durch Kompilieren dreier Programme: Eine verworfene lokale `linear`-Variable
ergibt `error<E303>: linear value 'h' must be consumed exactly once`; das
Commit-oder-Rollback-`match` über einem `affine`-Wert kompiliert sauber; und
Abschwächung plus ein uneingeschränktes Argument (unten) kompilieren sauber.

### 9. Eine Fähigkeit darf abgegeben, niemals erworben werden {#9-a-capability-may-be-given-away-never-acquired}

`T with [Read, Write]` darf übergeben werden, wo `T with [Read]` verlangt ist.
Die Umkehrung ergibt `error<E411>` und benennt, was der Wert trägt und was
gefordert war. Ein uneingeschränktes `T` erfüllt jede Einschränkung — es gibt
keine Einschränkung an, also volle Rechte, sodass seine Übergabe selbst bereits
eine Abschwächung ist.

Eine Fähigkeit schränkt ein, was mit einem Wert GETAN werden darf; sie ändert
nicht, was der Wert IST, sodass ein eingeschränkter Record weiterhin ein Record
bleibt und seine Felder zugänglich sind — `fn narrow(s: Store with [Read]) -> Int { s.n }`
kompiliert, und sowohl `wide` (Übergabe von `[Read, Write]`) als auch `plain`
(Übergabe eines uneingeschränkten `Store`) rufen es beanstandungsfrei auf.

## Datenfluss über Schichten hinweg {#data-flow-across-layers}

```mermaid
flowchart TD
    SRC[".vr-Quellcode"]
    RG["Red-Green-Baum<br/>verlustfreie Syntax"]
    AST["Abstrakter Syntaxbaum"]
    NR["Namensaufgelöster AST"]
    TA[TypedAST]
    VA[VerifiedAST]
    EA["Expandierter AST"]
    VBC["VBC-Module"]
    OUT["Executable / .cog-Archiv"]
    LSP[["LSP · Umbenennen · Formatieren ·<br/>strukturierte Bearbeitungen"]]
    CBGR[["CBGR-Analyse<br/>(parallel)"]]
    MONO[["Monomorphisierung<br/>(parallel)"]]
    T0[["Interpreter: VBC-Interpretation"]]
    T1[["AOT: LLVM IR → nativ · MLIR → GPU"]]

    SRC -- "Lexen + Parsen (L1)" --> RG
    RG -- "AST-Extraktion" --> AST
    RG -.-> LSP
    AST -- "Auflösen + Module" --> NR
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

Jeder Pfeil steht für eine Compilerphase, die im entsprechenden Crate
implementiert ist. Die gestrichelten Pfeile sind **parallele Pässe**, die in
das Haupt-Lowering einfließen.

## Zentrale Designentscheidungen (und warum) {#key-design-decisions-and-why}

### Warum VBC als stabile IR? {#why-vbc-as-the-stable-ir}

Ein stabiler Bytecode bietet:
- Ein **einziges Lowering** vom Quellcode zur Ausführung; keine Gabelung zwischen
  interpretierten und kompilierten Pfaden.
- Eine **Werkzeugschnittstelle** für Inspektoren, Disassembler, Fuzzer und
  Cog-übergreifende Caches.
- **Beweistragende Auslieferung** — Cogs werden als `.cog`-Archive ausgeliefert,
  die VBC plus optionale Beweiszertifikate enthalten; Validatoren können erneut
  prüfen, ohne den Verum-Quellcode neu zu parsen.

### Warum fähigkeitsgesteuertes SMT? {#why-capability-routed-smt}

Verschiedene Solver-Implementierungen haben unterschiedliche Stärken — manche
sind stärker bei linearer Arithmetik und quantorenfreien Fragmenten, andere bei
Zeichenketten, Bitvektoren mit Interpretation, endlicher Modellsuche oder
bestimmten Theoriekombinationen. Der Fähigkeits-Router klassifiziert jede
Verpflichtung anhand ihrer Theoriesignatur und leitet sie an den am besten
geeigneten Adapter weiter. Der Portfolio-Executor kann bei Verpflichtungen mit
hoher Vertrauenswürdigkeit zudem mehrere Adapter parallel ausführen und
kreuzvalidieren. Die Schnittstelle ist solver-agnostisch, sodass Adapter
ausgetauscht werden können, ohne die Verifikationspipeline anzufassen.

### Warum drei CBGR-Stufen? {#why-three-cbgr-tiers}

Eine einzige Stufe erzwingt einen Kompromiss: Entweder zahlt man die Prüfung
pro Dereferenzierung (Lebensdauern im Rust-Stil + Laufzeitprüfungen) oder man
verlässt sich auf den Programmierer (rohe Zeiger). Drei Stufen lassen den
Compiler automatisch hochstufen, wo Sicherheit bewiesen ist, den Programmierer
fragen, wo er Sicherheit nicht beweisen kann, und Sicherheitsprüfungen nur dort
berechnen, wo sie tatsächlich benötigt werden.

### Warum ein einheitlicher Phasen-Orchestrator in `verum_compiler`? {#why-unified-verumcompiler-phase-orchestrator}

Phasen haben nichttriviale Abhängigkeiten — CBGR benötigt Typen, aber auch
eingegrenzte Typen aus Guards; Makroexpansion kann neue Typen erzeugen, die die
Inferenz neu anstoßen. Ein einziger Orchestrator mit einem deklarativen
Phasen-DAG lässt sich leichter durchdenken als auf einzelne Crates verstreute
Phasenimplementierungen.

## Dokumente in diesem Abschnitt {#documents-in-this-section}

- **[Kompilierungspipeline](/de/docs/architecture/compilation-pipeline)**
  — die Phasen 0 bis 7.5 im Detail.
- **[VBC-Bytecode](/de/docs/architecture/vbc-bytecode)** — Opcode-Tabelle,
  Modulformat, Interpreter.
- **[Laufzeitstufen](/de/docs/architecture/runtime-tiers)** — Stufe-0-Interpreter
  vs. Stufe-1-AOT, GPU-Dualpfad, Async-Scheduler.
- **[CBGR-Interna](/de/docs/architecture/cbgr-internals)** — Header-Layout,
  Capability-Bits, VBC-Stufen-Opcodes, MLIR-Dialekt.
- **[Codegen](/de/docs/architecture/codegen)** — Backends für LLVM (CPU) und MLIR
  (GPU).
- **[SMT-Integration](/de/docs/architecture/smt-integration)** — wie Solver-Adapter eingebunden sind.
- **[Verifikationspipeline](/de/docs/architecture/verification-pipeline)**
  — Solver-Interna von Phase 3a + Phase 4.
- **[Inkrementelle Kompilierung](/de/docs/architecture/incremental-compilation)**
  — Fingerprinting und Cache-Strategie.
- **[Ausführungsumgebung (θ+)](/de/docs/architecture/execution-environment)**
  — einheitlicher Speicher pro Task / Fähigkeiten / Wiederherstellung / Nebenläufigkeit.
- **[Crate-Karte](/de/docs/architecture/crate-map)** — jedes Crate mit einer
  einzeiligen Zusammenfassung.
