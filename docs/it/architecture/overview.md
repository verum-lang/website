---
sidebar_position: 1
title: Panoramica dell'architettura
description: "L'architettura a strati del compilatore Verum — VBC-first, SMT instradato per capability e i due significati distinti di «livello»."
locale: "it"
canonicalId: "architecture/overview"
canonicalSha256: "ab425ce41984bd90"
slug: "/it/docs/architecture/overview"
---

# Panoramica dell'architettura {#architecture-overview}

Verum è un compilatore **VBC-first**: ogni programma viene abbassato a Verum
Bytecode (VBC) e il VBC viene eseguito attraverso **due livelli di esecuzione
di produzione**: l'**interprete VBC di Livello 0** oppure il **codice nativo LLVM
AOT di Livello 1**. Un percorso complementare **MLIR AOT** compila in anticipo i
kernel `@device(gpu)` in binari GPU incorporati nell'eseguibile finale. Esistono
punti di ingresso JIT sperimentali (`execute_llvm_jit` e `run_mlir_jit` in
`verum_compiler::pipeline`, abilitati tramite `CompilationMode::Jit` e
`CompilationMode::MlirJit`) per lo sviluppo interattivo e l'hot-reload, ma il
JIT non è un livello di esecuzione di produzione.

**«Livello» (*tier*) indica due concetti distinti in questo codebase, e
confonderli è l'errore di lettura più comune di questa pagina.** I livelli di
esecuzione sono Livello 0 (interprete VBC) e Livello 1 (compilatore nativo LLVM
AOT). I livelli CBGR (riferimenti generazionali basati su capability) sono i tre
tipi di riferimento — `&T` (controllato a runtime), `&checked T` e `&unsafe T`
(zero overhead di controllo alla dereferenziazione in AOT) — ed è a questi che
fa riferimento `CbgrTier::Tier0/1/2` in `verum_vbc`.
Il compilatore è un workspace Rust composto da 43 membri organizzato in cinque
strati, più un sottile Strato 1.5 di definizioni condivise di tipi di protocollo
per interrompere quella che altrimenti sarebbe una dipendenza circolare tra il
sistema di tipi e il backend SMT.

## Avvio rapido {#quick-start}

Esegui un breve programma autonomo che attraversa l'intero stack del compilatore — lexer, parser, type checker di raffinamento, controllo dei borrow CBGR ed esecuzione VBC:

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

## Percorsi di lettura {#reading-paths}

A seconda del motivo per cui sei qui:

- **Vuoi solo usare Verum?** Salta questa sezione. Vai a
  [language/overview](/it/docs/language/overview).
- **Sei curioso di conoscere i dettagli interni?** Leggi questa pagina, poi
  [pipeline di compilazione](/it/docs/architecture/compilation-pipeline),
  quindi [bytecode VBC](/it/docs/architecture/vbc-bytecode).
- **Vuoi contribuire al compilatore?** Leggi questa pagina, poi la
  [mappa dei crate](/it/docs/architecture/crate-map),
  quindi il crate relativo all'area su cui stai lavorando.
- **Stai effettuando il debug di un problema del compilatore?** Individua il
  crate probabile nella [mappa dei crate](/it/docs/architecture/crate-map) e
  segui la colonna `Key files`.
- **Stai scrivendo uno strumento (fuzzer, linter, traduttore)?** Leggi
  [bytecode VBC](/it/docs/architecture/vbc-bytecode) — il VBC è la
  rappresentazione intermedia stabile.

## Il quadro generale {#the-big-picture}

```mermaid
flowchart TD
    SRC[["Sorgente (.vr)"]]

    subgraph L0["Strato 0 — Fondamenta"]
        L0A["verum_common · verum_error"]
    end

    subgraph L1["Strato 1 — Parsing"]
        L1A["Percorso di compilazione: verum_lexer (scanner nativo) → verum_fast_parser → verum_ast"]
        L1B["Percorso IDE: verum_parser · verum_syntax (albero rosso-verde senza perdite)"]
    end

    subgraph L15["Strato 1.5 — Tipi di protocollo condivisi"]
        L15A["verum_protocol_types<br/>definizioni di tipi condivise (senza logica)"]
    end

    subgraph L2["Strato 2 — Sistema di tipi + verifica"]
        L2A["verum_types<br/>infer · unify · refinement · cubical"]
        L2B["verum_cbgr<br/>suite di analisi dei riferimenti (escape · NLL · Polonius · …)"]
        L2C["verum_smt<br/>strato SMT instradato per capability"]
        L2D["verum_verification<br/>VCGen · Hoare · tattiche"]
        L2E["verum_modules<br/>resolver · coerenza · loader parallelo"]
        L2F["verum_proof · verum_kernel · verum_source_proof<br/>checker portabili verum-native/1 · core fidato LCF"]
        L2G["verum_core<br/>IR tipata della pipeline"]
    end

    subgraph L3["Strato 3 — Esecuzione (VBC-first)"]
        L3A["verum_vbc<br/>bytecode · interprete Livello 0 · codegen"]
        L3B["verum_codegen<br/>Livello 1 LLVM AOT (CPU) · MLIR AOT (GPU)"]
    end

    subgraph L4["Strato 4 — Orchestrazione e strumenti"]
        L4A["verum_compiler<br/>pipeline · derive · igiene"]
        L4B["verum_cli · verum_lsp · verum_dap"]
        L4C["verum_workbench<br/>workspace Studio · strumenti agente"]
        L4D["verum_stdlib_precompiler<br/>archivio stdlib in fase di build"]
    end

    OUT[["Eseguibile / risultato interpretato"]]

    SRC --> L0 --> L1A --> L15 --> L2
    SRC -.-> L1B -.-> L4B
    L2 -- "IR tipata" --> L3
    L3 --> L4 --> OUT
```

## I crate principali in sintesi {#key-crates-at-a-glance}

| Crate | Ruolo |
|-------|-------|
| `verum_common`         | Primitive per tipi semantici (`List`, `Text`, `Map`, …) e costanti di layout condivise. |
| `verum_fast_parser`    | Parser principale a discesa ricorsiva — diretto verso l'AST sul percorso di compilazione. |
| `verum_ast`            | Definizioni dei nodi AST e registro delle meta-funzioni. |
| `verum_syntax`         | Albero rosso-verde senza perdite per formattatore e IDE (non sul percorso di compilazione). |
| `verum_protocol_types` | Definizioni condivise di tipi per protocolli / GAT / predicati CBGR (senza logica). |
| `verum_types`          | Inferenza, unificazione, raffinamento, tipi cubici, tipi dipendenti, esaustività, proprietà computazionali. |
| `verum_cbgr`           | Suite di analisi dei livelli di riferimento (escape, NLL, Polonius, points-to, SMT-alias, …). |
| `verum_smt`            | Strato SMT instradato per capability — esecutore portfolio con validazione incrociata tra adattatori di solver. |
| `verum_verification`   | Logica di Hoare, VCGen, valutatore di tattiche, verificatore dipendente, replay dei certificati. |
| `verum_proof`          | Checker di certificati portabili `verum-native/1` autonomi `#![forbid(unsafe_code)]` con sostituzione duale + NbE. |
| `verum_kernel`         | Core del kernel di prova fidato in stile LCF che racchiude `verum_proof` oltre a meta-checker, assiomi ed esportatori verso prover. |
| `verum_source_proof`   | Elaborazione out-of-process di prove sorgente e worker di replay limitato (`verum-source-replay`). |
| `verum_core`           | IR tipata della pipeline — il contratto stabile tra AST e kernel. |
| `verum_modules`        | Risoluzione dei moduli, coerenza, caricatore parallelo, resolver dei cog. |
| `verum_vbc`            | Bytecode, interprete (Livello 0), generazione di codice VBC, monomorfizzazione, formato d'archivio. |
| `verum_codegen`        | Backend LLVM AOT (CPU, Livello 1) + MLIR AOT (GPU). |
| `verum_compiler`       | Orchestrazione delle fasi, derive, igiene, stdlib incorporata, compilatore incrementale. |
| `verum_lsp`            | Server LSP 3.17. |
| `verum_dap`            | Server Debug Adapter Protocol. |
| `verum_workbench`      | Host Studio, analisi di progetto condivisa e operazioni agente revisionate. |
| `verum_cli`            | Frontend da riga di comando (binario `verum`). |

La tabella evidenzia i componenti principali. I crate di supporto includono:

- `verum_lexer`, `verum_ast_derive` e `verum_stdlib_precompiler`;
- `verum_error` e `verum_diagnostics` — tipi di errore e diagnostica;
- `verum_parser` — il parser IDE incrementale e senza perdite consumato da
  `verum_lsp`, `vtest` e dai test di integrazione (non sul percorso di
  compilazione, che passa direttamente da `verum_fast_parser`);
- `verum_test_support`, `verum_integration_tests`;
- i sette crate di binding LLVM / MLIR inclusi nell'albero sotto `crates/llvm/`
  (`verum_llvm{,_sys,_derive}`, `verum_mlir{,_sys,_macro}`,
  `verum_tblgen`) — il progetto non usa `inkwell` né `melior`;
- due crate interni di binding per i risolutori SMT (`cvc5-sys`, `z3-src`)
  dietro `verum_smt`;
- i cinque crate runner sotto `vcs/`: `vtest`, `vbench`, `verum_vfuzz`
  (`vfuzz`), `isabelle_graph_import`, `meta_engines`.

Consulta **[mappa dei crate](/it/docs/architecture/crate-map)** per la mappa
completa dei crate del workspace con i file chiave e i punti di ingresso.

## Riepilogo della pipeline {#pipeline-summary}

```mermaid
flowchart TD
    P0["0 · stdlib"]
    P1["1 · parsing (verum_fast_parser)"]
    P2["2 · registro meta"]
    P3["3 · espansione"]
    P3A["3a · contratti (SMT)"]
    P4["4 · semantica + CBGR"]
    P4A["4a · autodiff"]
    P4B["4b · contesti"]
    P5["5 · codegen VBC"]
    P6["6 · monomorfizzazione"]
    P7["7 · esecuzione<br/>Livello 0 interp · Livello 1 AOT"]
    P75["7.5 · link (solo AOT)"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A --> P4B --> P5 --> P6 --> P7 --> P75
```

La MIR **non** è nella pipeline principale — esiste esclusivamente per servire
il verificatore SMT e i passaggi di ottimizzazione avanzati. Dettagli completi
delle fasi: **[pipeline di compilazione](/it/docs/architecture/compilation-pipeline)**.

## Maturità delle capacità {#capability-maturity}

### Produzione {#production}

- Inferenza di tipo bidirezionale con restringimento sensibile al flusso di dati.
- Tipi di raffinamento con scarico SMT. `@verify(...)` accetta 27 forme
  che si proiettano su tre livelli — `runtime`, `static` e `proof`.
  `formal`, `thorough`, `certified`, `fast`, `synthesize`,
  `complexity_typed` e le tre varianti `coherent_*` collassano tutte su
  `proof`; la strategia più fine che nominano viene smistata a valle da
  `VerifyStrategy`, non dal livello (`verum_verification::level`,
  `VerificationLevel::from_annotation`).
- Tipi dipendenti — Π, Σ, tipi cammino, univalenza computazionale.
- Normalizzatore cubico con primitive HoTT e HIT.
- Strato SMT instradato per capability che classifica gli obblighi per firma
  teorica e seleziona il miglior adattatore di solver; gli obblighi marcati ad
  alta affidabilità possono essere validati in modo incrociato eseguendo più
  adattatori in parallelo.
- Bytecode VBC con un interprete di Livello 0 basato su tabella di dispatch.
- Generazione di codice LLVM AOT di Livello 1 con abbassamento CBGR
  consapevole del livello (`Ref` / `RefChecked` / `RefUnsafe`) e moduli
  intrinseci diretti LLVM IR / `.ll` con zero shim C/C++ scritti nel progetto.
- Sicurezza della memoria CBGR — una suite di analisi multi-modulo (escape,
  NLL, Polonius, points-to, SMT-alias, ownership, lifetime, concorrenza, …)
  che alimenta le decisioni di livello per singolo riferimento.
- Sistema di moduli: sette visibilità — `public`, `public(cog)`,
  `public(super)`, `public(in path)`, `internal`, `protected` e privato per
  impostazione predefinita (`verum_ast::decl::Visibility`) — oltre a coerenza
  (orphan + overlap + specializzazione), ordinamento delle strategie di
  rottura dei cicli e caricamento parallelo.
- Concorrenza strutturata: `async`, `await`, `spawn`, `nursery`,
  esecutore work-stealing.
- Tipi di risorsa conteggiati dal compilatore: `type affine T` (al massimo una
  volta) e `type linear T` (esattamente una volta). L'obbligo di consumo esatto
  viene controllato a ogni `return` oltre che alla fine di un corpo; i parametri
  propri di una funzione sono esenti, poiché un parametro entra per spostamento
  e la fine del suo ambito è il punto in cui viene distrutto.
- Attenuazione delle capability come tipi: `T with [Read, Write]` può essere
  passato dove è richiesto `T with [Read]`, e non il viceversa (`error<E411>`).
  Un `T` senza restrizioni soddisfa qualsiasi restrizione — non dichiara
  alcuna restrizione, quindi passarlo è di per sé un'attenuazione. Nota che la
  parola «capability» qui è distinta da «SMT instradato per capability», che
  si riferisce all'instradamento per teoria degli adattatori di solver SMT.
- Server LSP 3.17, server di debug DAP, workspace Studio, REPL.
- Una CLI che copre l'intero ciclo di vita del progetto (build, run, test,
  check, lint, fmt, audit, bench, doc, doctor, publish, …).

### Validato {#validated}

- Percorso MLIR GPU AOT (`verum.tensor` → `linalg` → `gpu` → PTX / HSACO /
  SPIR-V / Metal) attivato da `@device(gpu)`.
- Archivi VBC con prova incorporata dotati di replay `verum-native/1` con
  sostituzione duale + NbE (`verum_proof`). `verum export` supporta
  `typed-ir` e `owl2-fs` e rifiuta in modo fail-closed l'esportazione di
  teoremi verso proof assistant esterni (codice di uscita `106`), mentre
  `verum audit --kernel-soundness` e `--external-prover-replay` esportano il
  catalogo astratto a 38 regole dello schema di correttezza del kernel per
  Lean, Coq, Isabelle (frammento strutturale) e Agda (inventario).
- Generazione di autodiff (VJP) per funzioni `@differentiable`.
- Tipi coinduttivi con analisi di produttività.

### Sperimentale {#experimental}

- Modalità di esecuzione JIT sperimentali (`CompilationMode::Jit` tramite LLVM
  `ExecutionEngine` e `CompilationMode::MlirJit` tramite MLIR
  `ExecutionEngine`) per flussi di lavoro interattivi di hot-reload — non sono
  livelli di esecuzione di produzione.
- Percorso CPU attraverso MLIR (LLVM rimane il backend CPU di produzione).
- Riflessione avanzata dei raffinamenti con suggerimenti di istanziazione dei
  quantificatori.
- Estensioni di logica di separazione in `verum_verification`.

## Invarianti del sistema {#invariants-of-the-system}

Queste invarianti valgono su ogni percorso di codice e in ogni fase. Se trovi
un'eccezione, è quasi certamente un bug:

### 1. Il VBC è l'unica rappresentazione intermedia {#1-vbc-is-the-single-intermediate}

Ogni programma sorgente compila verso VBC. Né l'interprete di Livello 0 né il
backend LLVM AOT di Livello 1 consumano direttamente l'AST grezzo per eseguire
un programma. Aggirare il VBC frammenterebbe la semantica tra i livelli ed è
una direzione progettuale vietata.

### 2. La verifica è monotona lungo la scala {#2-verification-is-monotone-up-the-ladder}

Se una funzione supera `@verify(proof)`, supera ogni livello più permissivo
(`static`, `runtime`). Promuovere un livello non rende mai una funzione
improvvisamente valida — solo invalida — così i chiamanti possono fare
affidamento sulle garanzie più stringenti delle funzioni chiamate.

Questa è una proprietà di progetto, non una ri-verifica a runtime.
`VerificationLevel` (`Runtime`, `Static`, `Proof`) non deriva `Ord`, e nulla
nella pipeline riesegue una funzione a un livello inferiore per confermare
l'implicazione. Vale perché i livelli sono annidati per costruzione — le analisi
più permissive rappresentano obblighi strettamente più deboli sulle stesse
condizioni di verifica — e ogni passaggio di verifica preserva tale monotonicità.

### 3. Le retrocessioni CBGR sono esplicite {#3-cbgr-demotions-are-explicit}

Il compilatore può **promuovere** silenziosamente `&T` a `&checked T` quando
l'analisi di escape ha successo. Non può mai **retrocedere** silenziosamente —
un `&unsafe T` di Livello 2 richiede sempre un blocco `unsafe` a livello di
sorgente.

Compilare `fn read(r: &unsafe Cell) -> Int { r.n }` e chiamarla come
`read(&unsafe c)` al di fuori di un blocco `unsafe` viene rifiutato:

```text
error: unsafe reference requires unsafe block: `unsafe { &unsafe expr }`
```

### 4. I contesti si propagano; non sono mai ambientali {#4-contexts-propagate-they-are-never-ambient}

La clausola `using [...]` di una funzione è autorevole. Una funzione chiamata
non può acquisire un contesto che il chiamante non abbia fornito. Un task
avviato eredita per impostazione predefinita lo stack di contesti del genitore,
mentre l'inoltro esplicito (`spawn using [...]`) scarta tutto il resto.

### 5. Nessuna allocazione nascosta {#5-no-hidden-allocation}

Usa `Heap.new(value)` per un proprietario univoco e `Shared.new(value)` per un
proprietario con conteggio dei riferimenti. Le collezioni possono riservare
spazio con `with_capacity(n)`. I pool di arena espongono la propria API di
allocazione.

### 6. L'esaustività viene controllata dove è decidibile {#6-exhaustiveness-is-checked-where-it-can-be-decided}

Un `match` su un tipo variante o su un `Bool`, privo di guardie su qualsiasi
ramo, deve coprire ogni caso; un caso mancante produce `error<E0601>`, non un
panic a runtime. I pattern attivi sono opachi — un ramo catch-all `_ => …` è
obbligatorio quando sono le uniche alternative.

Ciò che deliberatamente non viene controllato per esaustività:

```verum
type Shade is Red | Green | Blue;

fn pick(c: Shade, n: Int) -> Int {
    match c {
        Shade.Red   if n > 0 => 1,
        Shade.Green          => 2,
    }                        // accettato — un ramo porta una guardia,
}                            // e Shade.Blue non è affatto coperto

fn small(n: Int) -> Int {
    match n {
        0 => 1,
        1 => 2,
    }                        // accettato — Int non ha un insieme finito
}                            // di costruttori su cui essere esaustivi
```

Una guardia rende imprecisa la copertura statica (il checker non può decidere
in generale se `Red if n > 0` copra `Red`), mentre `Int`, `Float` e `Text` non
hanno un insieme finito di costruttori da enumerare. Il controllo di
esaustività si applica specificamente ai `match` senza guardie su tipi somma
finiti e `Bool`.

### 7. Proprietà computazionali e contesti sono visibili nel tipo {#7-computational-properties-and-contexts-are-visible-in-the-type}

Verum separa due meccanismi ortogonali ed espone entrambi in ogni firma di
funzione:

- **Sistema di contesti (dependency injection a runtime)** — dichiarato con
  `context`, installato con `provide`, e richiesto tramite
  `using [Logger, Database, ...]`. I contesti della libreria standard in
  `core/context/standard.vr` (`Logger`, `Database`, `Auth`, `Config`,
  `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem`, oltre a `Random`
  riesportato da `core/context/random.vr`) e i contesti definiti dall'utente
  non sono mai ambientali; un sito di chiamata vede ogni dipendenza runtime
  richiesta nella firma.
- **Proprietà computazionali (tracciamento degli effetti collaterali a tempo di compilazione)** —
  `Pure`, `IO`, `Async`, `Fallible` e `Mutates` vengono tracciate a tempo di
  compilazione con zero overhead a runtime (`verum_types/src/computational_properties.rs`)
  ed emergono nelle firme come `async fn` e `throws(E)`.

Primitive integrate come `print`, `assert` e `panic` non richiedono una
clausola `using [...]`, mentre i contesti definiti dall'utente e quelli della
libreria standard la richiedono sempre.

### 8. Un obbligo di risorsa è conteggiato, non suggerito {#8-a-resource-obligation-is-counted-not-suggested}

`type affine T` vale al massimo una volta e `type linear T` vale esattamente una
volta, ed entrambi sono imposti dal compilatore anziché da un lint. Lasciar
cadere un valore `linear` — raggiungere la fine di una funzione o un `return`
detenendone ancora uno — produce `error<E303>: linear value '...' must be
consumed exactly once`. I parametri propri di una funzione sono esenti: un
parametro è arrivato per spostamento e la fine del suo ambito è il luogo in cui
viene distrutto, consentendo consumatori canonici come `fn close(h: Handle) { }`.

Consumare un valore in ciascun ramo di un `match` è accettato perché viene
eseguito esattamente un ramo; consumarlo in un ramo e riutilizzarlo dopo il
`match` viene rifiutato.

### 9. Una capability può essere ceduta, mai acquisita {#9-a-capability-may-be-given-away-never-acquired}

`T with [Read, Write]` può essere passato dove è richiesto `T with [Read]`.
Il viceversa è `error<E411>`, che indica ciò che il valore porta con sé e ciò
che era richiesto. Un `T` senza restrizioni soddisfa qualsiasi restrizione —
non dichiara alcuna restrizione, ovvero diritti completi, quindi passarlo è di
per sé un'attenuazione.

Una capability limita ciò che si può fare con un valore; non cambia ciò che il
valore è, quindi un record con restrizioni rimane un record e i suoi campi
restano raggiungibili — `fn narrow(s: Store with [Read]) -> Int { s.n }`
compila, e i chiamanti che passano `Store with [Read, Write]` oppure uno
`Store` senza restrizioni la soddisfano senza errori.

## Flusso dei dati tra gli strati {#data-flow-across-layers}

```mermaid
flowchart TD
    SRC["sorgente .vr"]
    RG["Albero rosso-verde<br/>sintassi senza perdite (verum_parser · verum_syntax)"]
    AST["Albero sintattico astratto<br/>(verum_lexer · verum_fast_parser)"]
    NR["AST con nomi risolti"]
    TA[TypedAST]
    VA[VerifiedAST]
    EA["AST espanso"]
    VBC["Moduli VBC"]
    OUT["Eseguibile / archivio .cog"]
    LSP[["verum_lsp · rinomina · formatta ·<br/>modifiche strutturate"]]
    CBGR[["Analisi CBGR<br/>(parallela)"]]
    MONO[["monomorfizzazione<br/>(parallela)"]]
    T0[["Livello 0: interprete VBC"]]
    T1[["Livello 1 AOT: LLVM IR → nativo · MLIR → GPU"]]

    SRC -- "parsing diretto a AST (percorso di compilazione)" --> AST
    SRC -. "parsing incrementale senza perdite (percorso IDE)" .-> RG
    RG -.-> LSP
    AST -- "risoluzione + moduli" --> NR
    NR -- "inferenza di tipo" --> TA
    TA -.-> CBGR
    TA -- "raffinamento + SMT" --> VA
    VA -- "espansione macro<br/>+ igiene" --> EA
    EA -.-> MONO
    EA -- "abbassamento VBC" --> VBC
    VBC --> T0
    VBC --> T1
    T0 --> OUT
    T1 --> OUT
```

Il percorso di compilazione effettua il parsing del sorgente `.vr` direttamente
verso l'AST tramite `verum_lexer` e `verum_fast_parser` senza allocare un
albero rosso-verde. L'albero rosso-verde senza perdite (`verum_parser` /
`verum_syntax`) opera su un ramo IDE separato dedicato a `verum_lsp`, alla
formattazione e alle operazioni incrementali dell'editor. Le frecce tratteggiate
all'interno della pipeline di compilazione indicano passaggi paralleli che
alimentano l'abbassamento.

## Decisioni progettuali chiave (e perché) {#key-design-decisions-and-why}

### Perché il VBC come IR stabile? {#why-vbc-as-the-stable-ir}

Un bytecode stabile offre:
- Un **unico abbassamento** dal sorgente all'esecuzione; nessuna biforcazione tra
  percorso interpretato e compilato.
- Una **superficie per strumenti** per ispettori, disassemblatori, fuzzer e
  cache tra cog.
- **Distribuzione con prova incorporata** — i cog vengono distribuiti come
  archivi `.cog` contenenti VBC oltre a certificati di prova opzionali; i
  validatori possono ricontrollarli senza ri-parsare il sorgente Verum.

### Perché un SMT instradato per capability? {#why-capability-routed-smt}

Diverse implementazioni di solver hanno punti di forza differenti — alcune sono
più forti sull'aritmetica lineare e sui frammenti privi di quantificatori,
altre sulle stringhe, sui bitvector con interpretazione, sulla ricerca di
modelli finiti o su specifiche combinazioni di teorie. Il router per
capability classifica ciascun obbligo in base alla sua firma teorica e lo
smista all'adattatore più adatto. L'esecutore portfolio può inoltre eseguire
una validazione incrociata lanciando più adattatori in parallelo per gli
obblighi ad alta affidabilità. L'interfaccia è agnostica rispetto al solver,
così gli adattatori possono essere sostituiti senza toccare la pipeline di
verifica.

### Perché tre livelli CBGR? {#why-three-cbgr-tiers}

Un unico livello impone un compromesso: pagare il controllo per ogni
dereferenziazione ovunque oppure scaricare la sicurezza manuale delle lifetime
sui puntatori grezzi. Tre livelli consentono al compilatore di promuovere
automaticamente laddove l'analisi di escape dimostra la sicurezza, mantenere i
controlli generazionali a runtime per impostazione predefinita dove i
riferimenti sfuggono e addebitare il costo della sicurezza solo dove serve.

### Perché un orchestratore unificato delle fasi `verum_compiler`? {#why-unified-verumcompiler-phase-orchestrator}

Le fasi presentano dipendenze non banali — CBGR necessita dei tipi ma anche
dei tipi ristretti dalle guardie; l'espansione delle macro può produrre nuovi
tipi che riavviano l'inferenza. Un singolo orchestratore con un DAG dichiarativo
delle fasi è più semplice da ragionare rispetto a implementazioni di fase per
singolo crate.

## Documenti in questa sezione {#documents-in-this-section}

- **[Pipeline di compilazione](/it/docs/architecture/compilation-pipeline)**
  — fasi dalla 0 alla 7.5 nel dettaglio.
- **[Bytecode VBC](/it/docs/architecture/vbc-bytecode)** — mappa degli opcode,
  formato dei moduli, interprete.
- **[Livelli di runtime](/it/docs/architecture/runtime-tiers)** — interprete di
  Livello 0 vs AOT di Livello 1, doppio percorso GPU, scheduler asincrono.
- **[Dettagli interni CBGR](/it/docs/architecture/cbgr-internals)** — layout
  dell'header, bit di capability, opcode VBC di livello, dialetto MLIR.
- **[Codegen](/it/docs/architecture/codegen)** — backend LLVM AOT (CPU) e MLIR
  AOT (GPU).
- **[Contratti intrinseci e ABI](/it/docs/architecture/intrinsic-and-abi-contracts)**
  — autorità di dispatch degli intrinseci VBC, abbassamento senza shim C,
  contratti di riferimento restituito e buffer di byte FFI.
- **[Architettura ad anelli della stdlib](/it/docs/architecture/stdlib-ring-architecture)**
  — anelli stratificati della libreria standard `core/` e confini di dipendenza.
- **[Architettura senza libc](/it/docs/architecture/no-libc-architecture)**
  — confini di sistema operativo AOT di Livello 1 e regole di audit del linking.
- **[Kernel fidato](/it/docs/architecture/trusted-kernel)** —
  `verum_proof`, `verum_kernel` e confini della TCB.
- **[Integrazione SMT](/it/docs/architecture/smt-integration)** — come vengono
  collegati gli adattatori dei solver.
- **[Pipeline di verifica](/it/docs/architecture/verification-pipeline)**
  — dettagli interni del solver nelle Fasi 3a + 4.
- **[Compilazione incrementale](/it/docs/architecture/incremental-compilation)**
  — fingerprinting e strategia di cache.
- **[Ambiente di esecuzione (θ+)](/it/docs/architecture/execution-environment)**
  — memoria unificata per task / capability / ripristino / concorrenza.
- **[Mappa dei crate](/it/docs/architecture/crate-map)** — tutti i 43 crate del
  workspace con file chiave e ordine di compilazione.
