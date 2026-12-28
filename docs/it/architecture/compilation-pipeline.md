---
sidebar_position: 2
title: Pipeline di compilazione
description: "Fasi end-to-end del compilatore VBC-first di Verum: parsing diretto su AST, registrazione meta, verifica, analisi semantica, lowering a VBC, monomorfizzazione, esecuzione e linking."
locale: "it"
canonicalId: "architecture/compilation-pipeline"
canonicalSha256: "7c64b6fb07dd72ae"
slug: "/it/docs/architecture/compilation-pipeline"
---

# Pipeline di compilazione {#compilation-pipeline}

Il compilatore adotta un'**architettura VBC-first**: ogni programma
esegue il lowering verso il bytecode VBC, e il VBC viene interpretato
(Livello 0) oppure compilato in codice nativo tramite LLVM (Livello 1).
L'orchestrazione risiede in `verum_compiler::pipeline::CompilationPipeline`.

## Avvio rapido {#quick-start}

Compila ed esegui un modulo a file singolo con un tipo di raffinamento in modo che ogni fase della pipeline — parsing, risoluzione, type-checking, verifica, lowering VBC ed esecuzione — venga eseguita end-to-end:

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

## Debug per fase {#debugging-by-phase}

| Sintomo dell'errore | Fase della pipeline | Crate proprietario | Comando / flag diagnostico |
|---|---|---|---|
| Errore di sintassi / token inatteso / parola riservata (`E071`) | Fase 1 (Lex & Parse) | `verum_lexer`, `verum_fast_parser` | `verum check --parse-only` |
| `@macro` sconosciuta, valutazione meta o letterale taggato | Fasi 2–3 (Meta) | `verum_compiler::meta` | `verum check` + `CompileDiag` |
| Fallimento di raffinamento / `requires` / `ensures` (`E500`) | Fase 3a (Verifica) | `verum_verification`, `verum_smt` | `verum verify --dump-smt <DIR>` / `--profile-obligation` |
| Mancata corrispondenza di tipo (`E400`), protocollo (`E405`) o borrow (`E312`) | Fase 4 (Semantica) | `verum_types`, `verum_cbgr` | `verum check` / `verum explain E####` |
| Errore di escape `&checked T` (`E310`) o controllo CBGR inatteso | Fase 4 (Escape CBGR) | `verum_cbgr` | `verum analyze --escape` |
| Contesto non definito (`E605`) o rifiuto `Send`/`Sync` | Fasi 4b–4c | `verum_types` | `verum check` |
| Lowering VBC / trap dell'interprete o codegen AOT LLVM | Fasi 5–7 (Backend) | `verum_vbc`, `verum_codegen` | `verum run --interp` vs `verum build --timings` |

## Struttura ad alto livello {#high-level-shape}

```mermaid
flowchart TD
    SRC[["Sorgente (.vr)"]]

    subgraph FE["FRONTEND · fasi 0–4"]
        direction TB
        F0["0 · preparazione della stdlib<br/><i>VBC incorporato, memorizzato nella cache tra le build</i>"]
        F1["1 · analisi lessicale → parsing<br/><i>verum_fast_parser</i>"]
        F2["2 · registro meta + registrazione dell'AST"]
        F29["2.9 · safety gate<br/><i>[safety] unsafe/ffi/capability</i>"]
        F3["3 · espansione macro + elaborazione letterali"]
        F3A["3a · verifica dei contratti (SMT)"]
        F3B["3b · ri-controllo safety gate"]
        F4["4 · analisi semantica<br/><i>inferenza di tipo · CBGR</i>"]
        F4A["4a · compilazione autodiff"]
        F4B["4b · validazione sistema di contesti"]
        F4C["4c · validazione Send/Sync"]
        F4D["4d · analisi delle dipendenze"]
        F4E["4e · validazione confine FFI"]
        F0 --> F1 --> F2 --> F29 --> F3 --> F3A --> F3B --> F4 --> F4A --> F4B --> F4C --> F4D --> F4E
    end

    subgraph BE["BACKEND VBC · fasi 5–7"]
        direction TB
        B5["5 · generazione codice VBC<br/><i>verum_vbc::codegen</i>"]
        B6["6 · monomorfizzazione VBC"]
        B7{{"7 · esecuzione (due modalità)"}}
        B7A["Interprete<br/><i>verum_vbc::interpreter</i>"]
        B7B["AOT<br/><i>VBC → LLVM IR → nativo<br/>VBC → MLIR → GPU</i>"]
        B75["7.5 · linking finale (solo AOT)"]
        B5 --> B6 --> B7
        B7 --> B7A
        B7 --> B7B
        B7B --> B75
    end

    OUT[["Eseguibile (AOT) / risultato interpretato"]]

    SRC --> FE
    FE -- "TypedAST" --> BE
    BE --> OUT
```

## Mappa delle fasi {#phase-map}

| # | Fase | Parallela? | File principali |
|---|---|---|---|
| 0   | Preparazione della stdlib                | una volta per build    | `phases/phase0_stdlib.rs` |
| 1   | Analisi lessicale e parsing              | per file               | `verum_lexer`, `verum_fast_parser` |
| 2   | Registro meta e registrazione dell'AST   | sequenziale            | `phases/meta_registry_phase.rs` |
| 2.9 | Safety gate                              | per modulo             | `phases/safety_gate.rs` — rifiuta `unsafe` / `@ffi` in base alla configurazione `[safety]` |
| 3   | Espansione macro e gestione letterali    | sequenziale            | `phases/macro_expansion.rs` |
| 3a  | Verifica dei contratti (SMT)             | per obbligo            | `phases/contract_verification.rs` (+ `contract_verification_diagnostics.rs`) |
| 3b  | Ri-controllo safety gate                 | per modulo             | Stesso gate della 2.9, rieseguito dentro `phase_type_check` per difesa in profondità |
| 4   | Analisi semantica (tipi + CBGR)          | per modulo             | `verum_types::infer`, `phases/semantic_analysis.rs` |
| 4 (ATS-V) | Controllo dei tipi architetturali  | per modulo             | `pipeline/ats_v_phase.rs` (`CompilationPipeline::phase_ats_v`) — verifica le dichiarazioni `@arch_module(...)` tramite `verum_kernel::arch_phase` |
| 4a  | Compilazione autodiff                    | per `@differentiable`  | `phases/autodiff_compilation.rs` |
| 4b  | Validazione del sistema di contesti      | per funzione           | `phases/context_validation.rs` — controllata da `[context].enabled` |
| 4c  | Validazione Send/Sync                    | per modulo             | `phases/send_sync_validation.rs` |
| 4d  | Analisi delle dipendenze                 | per modulo             | `phases/dependency_analysis.rs` — applicazione del profilo target (`no_std` / `no_alloc`) |
| 4e  | Validazione del confine FFI              | per modulo             | `phases/ffi_boundary.rs` — controllata da `[safety].ffi` |
| 4f  | Rilevamento del punto di ingresso        | una volta per build    | `phases/entry_detection.rs` — sceglie `fn main` o il wrapper per script |
| 4g  | Registrazione contratti verificati       | una volta per build    | `phases/verified_contract.rs` (+ `phases/proof_verification.rs` / `proof_erasure.rs` per la parte di prova) |
| 4h  | Controllo di scarico bridge              | per bridge             | `phases/bridge_discharge_check.rs` — scarica gli assiomi IOU di Diakrisis |
| 5   | Generazione del codice VBC               | per funzione           | `phases/vbc_codegen.rs`, `verum_vbc::codegen` |
| 5a  | Costruzione del CFG                      | per funzione           | `phases/cfg_constructor.rs` (solo percorso di verifica) |
| 5b  | Espansione dei delegati                  | per funzione           | `phases/delegate_expansion.rs` (percorso di compilazione) |
| 6   | Monomorfizzazione del VBC                | per specializzazione   | `phases/vbc_mono.rs` |
| 6a  | Ottimizzazione (percorso di verifica)    | per funzione           | `phases/optimization.rs` su MIR `phases/mir_lowering.rs` — qui risiedono bounds-elim / CBGR-elim / obblighi SMT-VC, NON sul percorso principale |
| 6b  | Fase di verifica                         | per obbligo            | `phases/verification_phase.rs` — guida il gradiente di verifica graduale + il dispatch del capability router |
| 7   | Esecuzione — Livello 0 (interprete)      | per target             | `CompilationPipeline::phase_interpret` (`pipeline/interpreter.rs`) |
| 7   | Esecuzione — Livello 1 (AOT)             | per target             | `CompilationPipeline::run_native_compilation` (`pipeline/interpreter.rs`), `phases/codegen_tiers.rs` |
| 7.5 | Linking finale                           | sequenziale            | `phases/linking.rs` + LLD incorporato |

:::note{title="MIR *non* fa parte della pipeline principale"}
Il compilatore contiene un'infrastruttura MIR, ma questa viene utilizzata
esclusivamente dai sottosistemi di **verifica** e **ottimizzazione avanzata**
(generazione degli obblighi SMT, eliminazione dei controlli di limite
consapevole dei raffinamenti). Il percorso di compilazione principale procede
lungo **TypedAST → VBC → esecuzione**, senza mai passare attraverso MIR.
:::

## Fase 0 — Preparazione della stdlib {#phase-0-stdlib-preparation}

La compilazione normale utilizza i metadati incorporati della libreria
standard per il controllo dei tipi e un archivio VBC precompilato per la
generazione del codice. I registri dei moduli completi basati su archivio
possono essere riutilizzati all'interno del processo del compilatore; un
registro ristretto a una singola chiusura di importazione non viene
memorizzato nella cache come registro completo.

Un albero dei sorgenti della libreria standard selezionato esplicitamente
viene analizzato e registrato nella sessione di compilazione corrente,
preservando le identità dei relativi file sorgente. `verum check` carica
le dichiarazioni della libreria standard e controlla i tipi senza generare
o eseguire VBC.

## Fase 1 — Analisi lessicale e parsing {#phase-1-lexical-parsing}

- Tokenizzazione tramite `verum_lexer` (scanner nativo scritto a mano a zero dipendenze con frame di stack limitati a O(1)).
- Parsing predittivo a discesa ricorsiva tramite `verum_fast_parser`
  direttamente nell'AST del compilatore (`verum_ast::Module`).
- Rilevamento dei punti di ingresso (`main`, `@test`, `@bench`).

Il parsing a livello di file è parallelizzato sui core.

:::note{title="AST del percorso di compilazione vs albero sintattico lossless dell'IDE"}
`verum_fast_parser` esegue il parsing direttamente verso l'AST del
compilatore e **non** costruisce un albero sintattico red-green lossless.
Gli alberi red-green incrementali e lossless (`verum_parser` / `verum_syntax`,
tramite `LosslessParser` e `IncrementalDocument`) sono destinati solo
all'IDE/LSP (`verum_lsp`) e non fanno parte della pipeline di compilazione.
:::

## Fase 2 — Registro meta e registrazione dell'AST {#phase-2-meta-registry-ast-registration}

Registra ogni `@derive`, gestore di letterali con tag, attributo `@verify`
e `meta fn` definita dall'utente in un `MetaRegistry` globale. Questo rende
la Fase 3 indipendente dall'ordine: una macro può fare riferimento a un tipo
definito più avanti nello stesso file.

Le meta-funzioni integrate `@name(...)` in posizione di espressione vengono
validate rispetto all'unico registro autorevole `verum_ast::meta_fn`, che
registra l'arità di ciascun nome, i requisiti degli argomenti per posizione
e lo stato di implementazione. Il parser (`verum_fast_parser`), il type
checker (`verum_types`) e il generatore di codice VBC (`verum_vbc`)
consultano tutti questa stessa tabella; gli attributi di dichiarazione vengono
validati separatamente. Una meta-funzione riservata il cui stato è
`Unimplemented` viene rifiutata nel sito di chiamata anziché essere tipizzata
o abbassata silenziosamente.

## Fase 3 — Espansione delle macro ed elaborazione dei letterali {#phase-3-macro-expansion-literal-processing}

- Macro procedurali (`@derive`, `meta fn` / `meta name(...)`,
  `@derive_macro`, `@tagged_literal` e `@interpolation_handler`).
- Parsing dei letterali con tag (`json#`, `sh#`, `sql#`, `rx#`, `url#`, …). Nella
  pipeline CLI predefinita, `json#` e `sh#` ricevono controlli strutturali al
  momento del parsing e `sh#` viene abbassato con escaping automatico degli
  argomenti shell; gli altri tag richiedono gestori espliciti a tempo di
  compilazione o parser a livello di libreria anziché un rifiuto automatico
  nella pipeline (vedi **[letterali con tag](/it/docs/language/tagged-literals)**).
- Applicazione dell'igiene per `quote` / splice / `lift` (vedi
  **[metaprogrammazione](/it/docs/language/meta/quote-and-hygiene)**).

I letterali di contratto (`contract#"..."`) vengono analizzati qui e
verificati nella Fase 3a.

## Fase 3a — Verifica dei contratti {#phase-3a-contract-verification}

```
contract#"""ensures result >= 0"""  →  obbligo SMT-LIB  →  solver  →  verificato
```

- Raccoglie gli obblighi di contratto dai letterali `contract#`.
- Traduce in SMT-LIB tramite `verum_smt::expr_to_smtlib`.
- Invia a un singolo solver o all'esecutore a portafoglio in base alla
  modalità `@verify(...)` della funzione.
- Fa fallire la build con un controesempio in caso di violazione.

Questa fase viene eseguita tra la Fase 3 e la Fase 4 perché la prova di un
contratto può fare riferimento a predicati riflessi registrati nella Fase 2,
ma deve essere scaricata prima che il type checker esamini la funzione
annotata.

## Fase 4 — Analisi semantica {#phase-4-semantic-analysis}

L'ammissione della libreria standard e l'API comune del compilatore
condividono un runner di worker ordinato per il controllo dei sorgenti.
L'intero grafo delle dichiarazioni viene registrato prima dell'inizio del
controllo. Ciascun proprietario dei sorgenti riceve il proprio stato di
inferenza e del solver; i worker condividono il grafo delle dichiarazioni,
non i binding inferiti. I fallimenti indipendenti dei moduli vengono raccolti
nell'ordine dei sorgenti, anche quando il controllo usa più worker.

I chiamanti che incorporano il compilatore configurano
`CommonPipelineConfig.source_threads` con un limite di worker diverso da zero.
Il valore predefinito è uno, consentendo all'applicazione host di coordinare
richieste di compilazione concorrenti. La produzione della libreria standard
usa `verum stdlib precompile --threads N`. Questi controlli parallelizzano la
verifica dei sorgenti; il lowering a VBC e la pubblicazione dell'archivio
restano sequenziali. Le tracce dei worker mantengono il subscriber di
tracing del chiamante e indicano il nome del modulo sorgente.

- **Inferenza bidirezionale** (`verum_types::infer`).
- **Tipi di raffinamento** — ristretti dall'analisi del flusso dove
  possibile; i predicati irrisolti diventano obblighi SMT in questa fase. Il
  `DependentVerifier` viene eseguito qui, come sottopasso dell'analisi
  semantica e non come fase successiva autonoma.
- **Clausole di contesto** — `using [...]` risolte; subtyping delle
  capability verificato.
- **Analisi CBGR** — ogni `&T` riceve un'annotazione di livello
  (gestito / verificato / unsafe) tramite la suite di analisi dei riferimenti
  multi-modulo documentata in
  **[dettagli interni di CBGR](/it/docs/architecture/cbgr-internals#compile-time-analysis-suite)**.
- **Ponte cubico** — valori `Type.Eq` tradotti tramite
  `verum_types::cubical_bridge` in termini cubici prima dell'unificazione.

I risultati di verifica che alimentano le fasi successive vengono prodotti
qui come **sottopasso Fase 4 raffinamento / DependentVerifier**, che insieme al
sottopasso Fase 3a dei contratti copre tutto ciò che viene chiesto di
scaricare al livello SMT. Vedi la
**[pipeline di verifica](/it/docs/architecture/verification-pipeline)**
per i dettagli interni lato solver.

## Fase 4a — Compilazione dell'autodiff {#phase-4a-autodiff-compilation}

La [fase autodiff](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/autodiff_compilation.rs)
legge i moduli AST sorgenti, costruisce i grafi di computazione per le
funzioni `@differentiable` supportate ed emette le funzioni derivate come
dichiarazioni AST. Questa trasformazione del compilatore è separata dalla
registrazione a runtime dell'aritmetica scalare nell'interprete e dal
lowering MLIR per GPU.

Vedi la [differenziazione automatica](/it/docs/stdlib/math#layer-6-automatic-differentiation)
per l'API e i [gradienti scalari nell'interprete](/it/docs/stdlib/math#scalar-gradients-in-the-interpreter)
per il comportamento delle chiamate delimitate. Un risultato di gradiente
dell'interprete non valida le funzioni derivate generate né la
differenziazione nativa.

## Fase 4b — Validazione del sistema di contesti {#phase-4b-context-system-validation}

Valida che ogni clausola `using [...]` abbia un `provide` corrispondente su
ogni percorso di chiamata, applica l'attenuazione delle capability e rifiuta
i contesti di runtime vietati dichiarati tramite vincoli negativi `!Context`
(come `!Network` o `!Database`; la purezza a tempo di compilazione viene
verificata separatamente tramite le proprietà computazionali di `pure fn`).

Esegue inoltre l'applicazione di Send/Sync per i valori che attraversano
`spawn`.

I contratti `extern "C"` / `ffi { ... }` vengono validati qui: i contratti
di confine (`memory_effects`, `errors_via`, `@ownership`) devono essere
coerenti con la firma dichiarata.

Le fasi 4a e 4b vengono eseguite in parallelo dopo il type checking
principale della Fase 4.

## Fase 5 — Generazione del codice VBC {#phase-5-vbc-code-generation}

`phases/vbc_codegen.rs` esegue il lowering da TypedAST a bytecode VBC
funzione per funzione. Ogni funzione del programma — inclusa la stdlib —
termina come VBC.

- **Opcode**: il set di istruzioni VBC (vedi [bytecode VBC](/it/docs/architecture/vbc-bytecode)).
- **Opcode CBGR**: il lowering consapevole del livello emette `Ref` / `RefMut`
  per i riferimenti di Livello 0, `RefChecked` per il Livello 1 (dimostrati
  sicuri dal compilatore) e `RefUnsafe` per il Livello 2.
- **Cancellazione cubica**: i termini di percorso, trasporto e univalenza
  eseguono il lowering a identità / no-op (la cancellazione delle prove è
  abilitata per impostazione predefinita tramite
  `[codegen] proof_erasure = true`).

## Fase 6 — Monomorfizzazione del VBC {#phase-6-vbc-monomorphization}

Le funzioni generiche vengono specializzate per i tipi concreti degli
argomenti. Le istanziazioni duplicate vengono deduplicate tramite hashing
strutturale e la cache di monomorfizzazione
(`[codegen] monomorphization_cache = true`) riutilizza le specializzazioni
tra build incrementali.

## Fase 7 — Esecuzione (modello a due livelli) {#phase-7-execution-two-tier-model}

### Livello 0 — interpretazione {#tier-0-interpretation}

`phase_interpret` esegue direttamente il VBC con controlli di sicurezza
completi. Usato per singolo file `verum run app.vr`, `verum run --interp`,
`verum test --interp`, `verum bench --interp`, i test `@property` per
impostazione predefinita, l'esecuzione in Studio e la valutazione di
`meta fn` all'interno delle Fasi 2–4.

### Livello 1 — AOT {#tier-1-aot}

`run_native_compilation` esegue il lowering VBC → LLVM IR tramite
`verum_codegen::llvm::VbcToLlvmLowering`, esegue la pipeline di
ottimizzazione di LLVM, emette i file oggetto e passa alla **Fase 7.5 linking**
descritta di seguito. Viene attivato da `verum build`, `verum run --aot`,
dalle esecuzioni predefinite di `verum test` e `verum bench`, oppure da
`[codegen] tier = "aot"` in `Verum.toml` (impostazione predefinita
per l'esecuzione di progetti; impostare `[codegen] tier = "interpret"` o
passare `--interp` per eseguire un progetto tramite l'interprete; i flag
espliciti da riga di comando prevalgono sulle impostazioni del manifest).

:::note{title="Barriera dei worker prima di LLVM"}
LLVM inizializza il proprio registro dei passaggi di back-end in modo lazy
tramite variabili statiche locali alle funzioni. Per mantenere tale
inizializzazione priva di race condition nel pool delle fasi parallele, la
pipeline inizializza il target sul thread principale prima di avviare
qualsiasi worker, quindi inserisce una barriera fan-out / fan-in subito
prima della generazione del codice così che ogni worker abbia terminato la
propria fase precedente prima che LLVM venga toccato. Ciò mantiene
deterministiche le build AOT ripetute su ogni host supportato.
:::

### Doppio percorso: GPU tramite MLIR {#dual-path-gpu-via-mlir}

Le funzioni annotate con `@device(GPU)` (o selezionate automaticamente
quando le operazioni su tensori superano una soglia di costo) passano
invece attraverso `verum_codegen::mlir::VbcToMlirGpuLowering`: VBC →
`verum.tensor` → `linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal.
**MLIR viene utilizzato solo per la GPU** — il codice CPU passa sempre da
LLVM.

## Fase 7.5 — Linking finale (solo AOT) {#phase-7-5-final-linking-aot-only}

Verum include **LLD incorporato** e dispone anche di percorsi di linking
tramite driver del compilatore. Le dipendenze finali dipendono dal percorso
selezionato e dagli input del target.

- **Contratto AOT senza libc**: gli intrinsic di runtime emessi devono usare
  syscall dirette su Linux/FreeBSD, libSystem su macOS e kernel32/ntdll su
  Windows, senza glibc, musl né CRT di Windows. I percorsi correnti del
  runtime e del linker non soddisfano tutti questo requisito; verificare
  l'output effettivo. Vedi **[architettura senza libc](/it/docs/architecture/no-libc-architecture)**.
- **Varianti LLD**: ELF (Linux, FreeBSD), Mach-O (macOS), COFF (Windows).
- **LTO**: thin per impostazione predefinita (configurabile in `[linker]` / `[lto]`).
- **Target**: x86_64, aarch64, riscv64, wasm32, oltre a profili embedded
  come `thumbv7em` e `riscv32imac`.

## Strategia di parallelizzazione {#parallelisation-strategy}

| Fase   | Lavoro                       | Granularità                          |
|--------|------------------------------|--------------------------------------|
| 0      | stdlib                       | una volta per build                  |
| 1      | parsing                      | per file                             |
| 2      | registro meta                | sequenziale                          |
| 3      | espansione                   | sequenziale                          |
| 3a     | verifica dei contratti       | per obbligo (pool SMT)               |
| 4      | semantica + CBGR             | per modulo                           |
| 4a     | autodiff                     | per funzione `@differentiable`       |
| 4b     | contesti / ffi / Send-Sync   | per funzione                         |
| 5      | codegen VBC                  | per funzione                         |
| 6      | monomorfizzazione            | per specializzazione                 |
| 7      | esecuzione (interp o AOT)    | per target                           |
| 7.5    | linking                      | sequenziale (LTO richiede l'intero programma) |

```mermaid
flowchart TD
    P0["Fase 0 · stdlib<br/><i>una volta</i>"]
    P1["Fase 1 · parsing<br/><i>per file</i>"]
    P2["Fase 2 · registro meta<br/><i>sequenziale</i>"]
    P3["Fase 3 · espansione<br/><i>sequenziale</i>"]
    P3A["Fase 3a · verifica contratti<br/><i>per obbligo, pool SMT</i>"]
    P4["Fase 4 · semantica + CBGR<br/><i>per modulo</i>"]
    P4A["4a · autodiff"]
    P4B["4b · contesti / ffi / Send-Sync"]
    P5["Fase 5 · codegen VBC<br/><i>per funzione</i>"]
    P6["Fase 6 · monomorfizzazione<br/><i>per specializzazione</i>"]
    P7["Fase 7 · esecuzione<br/><i>per target</i>"]
    P75["Fase 7.5 · linking<br/><i>sequenziale, intero programma</i>"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A
    P4 --> P4B
    P4A --> P5
    P4B --> P5
    P5 --> P6 --> P7 --> P75
```

## Compilazione incrementale {#incremental-compilation}

Vedi **[compilazione incrementale](/it/docs/architecture/incremental-compilation)**
per i confini della cache, le chiavi di invalidazione e i comandi di
ispezione. Ogni fase utilizza la propria directory di cache e il proprio
controllo di validità anziché un'unica cache unificata:

- **Cache bytecode degli script** (`~/.verum/script-cache/`, gestita da
  `verum cache`): indicizzata per digest del contenuto del binario del
  compilatore, byte sorgente, chiusura delle dipendenze, flag di
  compilazione e schema del bytecode.
- **Cache oggetti AOT nativi** (`target/aot-object-cache/`): indicizzata per
  digest del contenuto del binario del compilatore, contenuto sorgente,
  input della libreria standard, target e configurazione di lowering;
  aggirata per progetti multi-modulo uniti, LTO o emissione IR dal vivo.
- **Cache di verifica SMT** (`.verum/verify-cache`, più
  `target/.verum_cache/closure-hashes/` per `--closure-cache`): indicizzata per
  impronta canonica SMT-LIB dell'obbligo e tupla di versione del solver.
- **Cache stdlib locale al progetto** (`target/.verum-cache/core/`):
  memorizza nella cache i metadati locali della libreria standard quando si
  compila rispetto agli input sorgente della stdlib; le build normali
  incorporano l'archivio precompilato.
- **Cache digest del linter** (`target/lint-cache/`): indicizzata per hash
  di `LintConfig` e versione del compilatore più percorso e byte sorgente
  per singolo file.

## Diagnostica della pipeline {#pipeline-diagnostics}

Formato illustrativo dell'output di `verum build --timings`:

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

### Avvio a freddo — la parte che non dipende dal programma {#cold-start-the-part-that-is-not-your-program}

I numeri per fase sopra riportati rappresentano il costo del *tuo codice*.
Separatamente da questi, ogni invocazione paga un costo fisso per rendere
disponibile la libreria standard: il compilatore distribuisce un archivio
bytecode precompilato con i relativi metadati di typecheck e l'indice del
grafo delle chiamate, che vengono caricati prima ancora di esaminare il
sorgente.

Questo costo minimo di base spiega perché un programma di quattro righe non
compila nel tempo proporzionale a quattro righe e perché una cifra di
throughput (LOC/secondo su un modulo grande) e il tempo reale di un
piccolo programma sono due misurazioni diverse. Cita entrambe e misurale
separatamente: il throughput su un input grande, l'avvio a freddo su un
`main` vuoto.

Ciò che sposta questo costo base, in ordine di importanza:

* **Ciò che il programma nomina.** Il loader percorre il grafo delle chiamate
  a partire dai nomi a cui il modulo fa riferimento e decodifica solo le
  voci dell'archivio che raggiunge. Un programma che non tocca nulla carica
  pochissime voci; uno che costruisce una `List` ne carica di più;
  `mount core.*` ne carica moltissime (vedi [moduli](/it/docs/language/modules)).
* **L'indice del grafo delle chiamate è precalcolato** a tempo di build e
  letto come byte, quindi non viene ricostruito a ogni invocazione.
* **I metadati di typecheck vengono decodificati al primo utilizzo**, non
  per ogni file.

Se stai diagnosticando una build lenta, separa i due aspetti prima di
ottimizzare: compila un `main` vuoto per vedere il costo di base, poi il tuo
modulo reale. Se il programma vuoto rappresenta la maggior parte del tempo,
la correzione non sta nel tuo codice.

### Breadcrumb in caso di errore {#breadcrumbs-on-failure}

Ogni fase inserisce un breadcrumb RAII (`verum_error::breadcrumb`) in modo
che, se la pipeline va in panic o si arresta con un segnale fatale, il
report emesso in `~/.verum/crashes/` indichi l'ultima fase in esecuzione e
il relativo contesto di fase (file in compilazione, nome del modulo, ecc.).
Vedi **[Strumenti → Diagnostica dei crash](/it/docs/tooling/diagnostics)**
per il formato del report e il flusso di lavoro di `verum diagnose`.

## Vedi anche {#see-also}

- **[Pipeline di verifica](/it/docs/architecture/verification-pipeline)**
  — i dettagli interni SMT della Fase 3a / Fase 4.
- **[Compilazione incrementale](/it/docs/architecture/incremental-compilation)**
  — fingerprinting, strategia di cache, prestazioni.
- **[Ambiente di esecuzione (θ+)](/it/docs/architecture/execution-environment)**
  — come memoria / capability / ripristino / concorrenza si unificano a runtime.
- **[Bytecode VBC](/it/docs/architecture/vbc-bytecode)** — output della Fase 5.
- **[Livelli di runtime](/it/docs/architecture/runtime-tiers)** — il modello
  Livello 0 / Livello 1 in cui esegue la Fase 7.
- **[Codegen](/it/docs/architecture/codegen)** — i dettagli LLVM / MLIR
  dietro la Fase 7 AOT.
