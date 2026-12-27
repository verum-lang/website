---
sidebar_position: 4
title: Livelli di runtime e profili
description: "Modalità di esecuzione (interprete vs AOT), livelli di sicurezza CBGR e i sei profili di runtime attorno a cui è organizzata la stdlib — con indicazione di ciò che è implementato su ciascun asse."
locale: "it"
canonicalId: "architecture/runtime-tiers"
canonicalSha256: "397d176ebe752b50"
slug: "/it/docs/architecture/runtime-tiers"
---

# Livelli di runtime e profili {#runtime-tiers-and-profiles}

Tre assi indipendenti determinano il modo in cui viene eseguito un programma
Verum. Spesso vengono confusi; questa pagina li mantiene separati.

| Asse                       | Cosa seleziona                                                   | Dove risiede                            |
|----------------------------|------------------------------------------------------------------|-----------------------------------------|
| **Modalità di esecuzione** | VBC interpretato vs nativo compilato ahead-of-time               | `--interp` / `--aot`, `[codegen].tier` |
| **Livello di sicurezza CBGR** | quanta verifica di sicurezza della memoria a runtime viene emessa | Sintassi dei riferimenti e analisi del compilatore |
| **Profilo di runtime**     | quale sottoinsieme del runtime il tuo target può supportare       | `@cfg(runtime = "...")` in fase di build |

Il resto della pagina tratta ciascun asse singolarmente e poi descrive come si
combinano.

## Avvio rapido {#quick-start}

Esegui lo stesso nucleo numerico deterministico sul Livello 0 (`verum run --interp`) e sul Livello 1 (`verum run --aot`) per confermare risultati bit-identici tra i livelli di runtime:

```verum
/// Deterministic workload that produces identical results on Tier 0 (`--interp`) and Tier 1 (`--aot`).
fn dot_product(xs: &List<Int>, ys: &List<Int>) -> Int {
    let mut acc = 0;
    let mut i = 0;
    while i < xs.len() && i < ys.len() {
        acc = acc + xs[i] * ys[i];
        i = i + 1;
    }
    acc
}

fn main() {
    let a = [1, 2, 3, 4];
    let b = [10, 20, 30, 40];
    let dp = dot_product(&a, &b);
    assert_eq(dp, 300);
    print(f"runtime-tiers dot_product = {dp}");
}
```

## Asse 1 — Modalità di esecuzione {#axis-1-execution-mode}

Verum offre l'interpretazione VBC e la compilazione nativa ahead-of-time.
`verum check` controlla il sorgente senza eseguirlo; non è un terzo livello di
esecuzione.

| Modalità | Comando | Risultato |
|---|---|---|
| Interprete | `verum run --interp app.vr` | Compila in VBC e lo esegue nell'interprete. |
| AOT | `verum run --aot app.vr` | Compila un eseguibile nativo tramite LLVM e lo esegue. |
| Solo controllo | `verum check app.vr` | Segnala la diagnostica del sorgente senza eseguire il programma. |

Per l'esecuzione di progetto, una modalità CLI esplicita ha la precedenza su
`[codegen].tier`. Il valore predefinito di progetto è `"aot"`, anche quando la
sezione o la relativa chiave `tier` vengono omesse. Imposta `tier = "interpret"`
oppure passa `--interp` per eseguire un progetto tramite l'interprete.
`--release` seleziona le impostazioni di build; non sovrascrive la modalità di
esecuzione configurata.

Un'invocazione esplicita su file come `verum run app.vr` usa per impostazione
predefinita l'interprete. Usa flag espliciti quando confronti i backend.

**Limitazione nota:** il comportamento dell'interprete e quello nativo non sono
completamente intercambiabili. Catene generiche di chiamabili, informazioni di
tipo importate, gestione dei panic e pulizia delle risorse possedute presentano
ancora casi di fallimento. Un'esecuzione riuscita nell'interprete non valida il
programma nativo. Modifiche al compilatore in corso non costituiscono una
garanzia di parità rilasciata.

### Interprete — VBC {#interpreter-vbc}

L'interprete VBC esegue il bytecode senza alcun passaggio di compilazione LLVM.
È utile per lo sviluppo interattivo, il REPL e i controlli a livello di
sorgente. Il costo di avvio e di esecuzione dipende dal programma e dalla
quantità di codice della libreria standard che carica.

L'interprete dichiara la propria assunzione di fiducia alla costruzione. Un
caricamento **permissivo** (*lenient*) è destinato al bytecode appena uscito
dal compilatore in questo stesso processo; un caricamento **validato** esegue
il validatore di bytecode per singola istruzione oltre alla verifica degli hash
di contenuto e di dipendenza sul bytecode proveniente da disco, rete o da un
archivio cog condiviso. Vedi **[Bytecode VBC → Confine di fiducia al
caricamento dei moduli](/it/docs/architecture/vbc-bytecode#module-load-trust-boundary)**.

#### Strato di intercettazione nativa {#native-intercept-layer}

L'interprete risolve nativamente determinate chiamate alla stdlib prima di
eseguirne i corpi in bytecode. Due classi di superfici attraversano questo
strato:

  - *Superfici a forma di syscall* — I/O su file, operazioni su variabili
    d'ambiente, stdin / stdout, avvio di processi shell, rete. L'interprete
    serve queste chiamate tramite gestori di runtime lato host. Alcuni usano
    Rust `std` e libc, inclusa la rete. Ciò è consentito per l'interprete host,
    subordinatamente alla compatibilità CLI su target puliti e alla medesima
    semantica API dell'AOT. L'intercettazione nativa non significa una syscall
    diretta; vedi i [contratti separati per host e AOT](/it/docs/architecture/no-libc-architecture).
  - *Factory canoniche della stdlib* — costruttori ben noti il cui contratto è
    fisso (`Path.new`, `Text.new`, `Text.with_capacity`, `Text.from_str`,
    `Text.from_char`, …). L'interprete restituisce il valore canonico senza
    ripercorrere il corpo della stdlib.

Superfici gestite dallo strato di intercettazione nativa:

| Superficie        | Esempi                                                 |
|-------------------|--------------------------------------------------------|
| Shell             | `sh#"..."`, `sh_check`, `sh`                           |
| File system       | funzioni libere `core.io.fs.*`                         |
| Ambiente          | `core.env.var`, `set_var`, `remove_var`                |
| Stdin             | `read_line`, `read_int`, `read_to_end`                 |
| Path / PathBuf    | `Path.new`, `PathBuf.from`, metodi intrinseci di path  |
| Factory Text      | `Text.new`, `Text.with_capacity`, `Text.from_str`, …   |
| Processi          | `Process.spawn`, `Command.*`                           |

Queste intercettazioni intendono implementare gli stessi contratti API dei corpi
in bytecode. Un risultato dell'interprete può nondimeno esercitare
un'implementazione diversa rispetto al codice nativo; valida entrambi quando la
distinzione è rilevante.

:::note{title="Insieme di fallback dell'interprete"}

Per scelta progettuale, l'interprete restituisce `NotImplemented` per tre
famiglie di funzionalità che richiedono toolchain native:

- **Dispatch GPU** — lancio effettivo di kernel `@device(GPU)`. Usa
  `verum run --aot --gpu` oppure `verum build` con il backend GPU appropriato
  (`metal`, `cuda`, `rocm`, `vulkan`).
- **Risoluzione FFI dinamica** — ricerca dei simboli in stile
  `dlopen`/`LoadLibrary`. Le dichiarazioni statiche `extern "C"` risolte in
  fase di link funzionano in AOT.
- **ML `vmap` / `pmap`** — JIT per kernel vettorizzati/mappati in parallelo.
  Usa AOT con il percorso di compilazione delle operazioni su tensori.

Anche altre funzionalità richiedono una validazione specifica per backend. In
particolare, vedi l'attuale [contratto di valutazione asincrona](/it/docs/language/async-concurrency#async-functions).

:::

### AOT — LLVM {#aot-llvm}

Il percorso nativo abbassa il VBC tramite LLVM e collega un eseguibile. Usalo
per valutare il deployment nativo, la generazione di codice e il comportamento
delle risorse. L'ottimizzazione LLVM, il supporto ai target e la configurazione
del link sono descritti in [codegen](/it/docs/architecture/codegen).

**Comportamento verificato:** quando l'esecuzione AOT viene richiesta
esplicitamente, un fallimento di compilazione restituisce un errore anziché
eseguire il sorgente tramite l'interprete. Per l'accettazione nativa, controlla
lo stato di uscita e la diagnostica, e conferma che sia stato eseguito un
eseguibile appena compilato. L'output proveniente da un fallback
dell'interprete in una build precedente non valida il percorso nativo.

## Compilazione a doppio percorso (CPU vs GPU) {#dual-path-compilation-cpu-vs-gpu}

MLIR non è un livello. È utilizzato **solo per il percorso GPU**. Il codice
CPU viene abbassato direttamente tramite LLVM:

```mermaid
flowchart TD
    VBC[["Bytecode VBC"]]
    CPU["Percorso CPU<br/>VBC → LLVM IR → nativo x86_64 / aarch64"]
    GPU["Percorso GPU<br/>VBC → MLIR (verum.tensor → linalg → gpu → …)<br/>→ PTX / HSACO / SPIR-V / Metal"]
    CPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_native_compilation<br/>verum_codegen::llvm::VbcToLlvmLowering"/]
    GPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_mlir_aot<br/>verum_codegen::mlir::VbcToMlirGpuLowering<br/><b>trigger:</b> @device(GPU) o soglia tensor-op"/]

    VBC --> CPU --> CPUIMPL
    VBC --> GPU --> GPUIMPL
```

Vedi **[codegen](/it/docs/architecture/codegen)** per lo stack dei dialetti
MLIR e le dimensioni dei tile per singolo target.

## Perché due modalità di esecuzione {#why-two-execution-modes}

L'interpretazione fornisce un percorso di sviluppo privo di compilazione
nativa; l'AOT produce un eseguibile per la piattaforma target. Queste sono le
scelte di esecuzione supportate dalla CLI. La loro disponibilità non implica
che ogni funzionalità del linguaggio abbia una copertura identica tra i
backend.

Un JIT MLIR sperimentale è mantenuto per lo sviluppo interno. Non è una terza
scelta `--tier`. Vedi [codegen](/it/docs/architecture/codegen) per i percorsi
del compilatore e i backend target.

## Asse 2 — Livelli di sicurezza CBGR {#axis-2-cbgr-safety-tiers}

La sicurezza dei riferimenti è indipendente dall'esecuzione interprete rispetto
a quella nativa. `ReferenceTier` e `CbgrTier` del compilatore usano tre
varianti:

| Riferimento | Livello compilatore | Obbligo di sicurezza |
|---|---|---|
| `&T`, `&mut T` | Livello 0 | Validazione CBGR a runtime laddove l'analisi statica non possa eliminarla. |
| `&checked T`, `&checked mut T` | Livello 1 | Lifetime e validità d'accesso dimostrate dal compilatore. |
| `&unsafe T`, `&unsafe mut T` | Livello 2 | Il programmatore fornisce l'argomento di sicurezza. |

Un livello di esecuzione chiamato «Livello 1» (*Tier 1*) indica quindi la
compilazione nativa, mentre un livello di riferimento chiamato «Livello 1»
indica un riferimento dimostrato dal compilatore. Selezionare AOT non trasforma
tutti i riferimenti in riferimenti controllati.

La libreria standard dispone inoltre di un enum di policy a livello di build in
`core/runtime/env.vr`, esposto tramite `MemoryContext.cbgr_tier`. I suoi
quattro nomi (`Tier0_Full`, `Tier1_Epoch`, `Tier2_Gen` e `Tier3_Unchecked`)
appartengono a quella struttura di runtime. Non sono le scelte per singolo
riferimento del compilatore e non devono essere usati per interpretare
`&checked T` o `&unsafe T`.

### Selezione del livello nel compilatore {#tier-selection-in-the-compiler}

L'analisi CBGR considera fatti di escape, lifetime, aliasing e flusso di
controllo. Un riferimento gestito può essere promosso quando tali fatti ne
dimostrano la sicurezza d'uso. Un'analisi non conclusiva mantiene il controllo
a runtime.

`&checked T` esprime un requisito di prova; `&unsafe T` trasferisce l'obbligo
al programmatore. Nessuna delle due annotazioni costituisce una garanzia di
ownership o di pulizia delle risorse. Vedi
[riferimenti](/it/docs/language/references) per la sintassi e le attuali
limitazioni sulle lifetime.

## Asse 3 — Profili di runtime {#axis-3-runtime-profiles}

Il terzo asse indica **quale sottoinsieme del runtime** un frammento di codice
è destinato a utilizzare. La libreria standard contrassegna questi gruppi con
attributi `@cfg(runtime = "…")`.

:::caution{title="Selezione del profilo di runtime"}

**Limitazione nota:** la libreria standard annota i moduli con attributi
`@cfg(runtime = "...")`, ma `verum_cli` non espone un selettore di profilo.
`TargetConfig::matches` valuta `target_os`, `target_arch`, `target_family`,
`target_pointer_width`, `target_endian`, `target_env`, `target_vendor` e
`feature`, e delega tutte le altre chiavi a una mappa `custom` popolata solo
tramite `CompilerOptions::with_cfg_custom`. `verum_cli` non dispone di un flag
`--cfg`, e `[build]` in `Verum.toml` non ha un campo `runtime` (i suoi campi
sono `target`, `opt_level`, `incremental`, `lto`, `codegen_units`, `panic`,
`windows_subsystem` e `strict_codegen`).

Durante la precompilazione della libreria standard, `DEFAULT_EXCLUDED_RUNTIMES =
["embedded", "none"]` in `verum_compiler::module_utils` esclude i file che
portano quei due tag di profilo per valore di attributo, mentre i restanti
quattro profili restano compilati nell'archivio.
:::

| Profilo          | Esecutore               | Heap                 | Thread        | Driver I/O               | Caso d'uso                           |
|------------------|-------------------------|----------------------|---------------|--------------------------|--------------------------------------|
| `full`           | Work-stealing           | Allocatore di sistema | Thread OS     | `io_uring` / `kqueue` / IOCP | Server, CLI, app desktop            |
| `single_thread`  | Cooperativo             | Allocatore di sistema | Solo corrente | Reactor single-threaded  | WASM, browser, embedded single-core  |
| `no_async`       | —                       | Allocatore di sistema | Thread OS     | POSIX / Windows bloccante | Tool batch, CLI senza future        |
| `no_heap`        | Cooperativo             | Solo stack           | Solo corrente | Solo polling             | Real-time, critico per la sicurezza  |
| `embedded`       | —                       | Solo stack           | Solo corrente | Solo MMIO / registri     | Microcontrollori, freestanding       |
| `none`           | —                       | Solo stack           | Solo corrente | Nessuno                  | Nessun runtime — `core/sys/no_runtime.vr` |

L'applicazione del profilo in fase di build — come il rifiuto di collegare
un'allocazione transitiva `Heap<T>` sotto `no_heap` — non viene eseguita da
`verum build`. Scrivere `runtime = "..."` sotto `[build]` in `verum.toml` non
ha alcun effetto, e `core/collections` viene compilato su tutti i profili non
esclusi anziché essere sostituito da un modulo separato `core/stack`.

## Scheduler asincrono {#async-scheduler}

Il runtime usa un esecutore work-stealing:

- **Thread worker per core**: numero = `num_cpus()` per impostazione predefinita
  (`async_worker_threads = 0` in `[runtime]`).
- Ciascun worker estrae il proprio task più recente. Un ladro (*thief*) preleva
  il task più vecchio. Una rimozione riuscita trasferisce la proprietà del task
  al chiamante, che può conservarlo dopo la distruzione dello slot del worker.
  Quando la coda locale è piena, un push restituisce il task inviato al
  chiamante.
- **Coda globale**: per task avviati dall'esterno dell'esecutore.
- **Reactor IO**: un thread che pilota `io_uring` (Linux) / `kqueue`
  (macOS/BSD) / `IOCP` (Windows).

Il runtime dei task trasporta il contesto di esecuzione oltre i confini dei
task. Mantieni questo concetto distinto dalla valutazione diretta di `async fn`:
una chiamata eager non diventa un task sospendibile solo perché compare accanto
a `.await`. Vedi [asincronia e concorrenza](/it/docs/language/async-concurrency).

## Memoria: arena CBGR unificata {#memory-unified-cbgr-arena}

Il modello di gestione della memoria utilizza i metadati CBGR per tracciare le
allocazioni e la validità dei riferimenti. Condividere tale modello non rende
arbitrariamente compatibili a livello ABI i valori dell'interprete e quelli
nativi. Usa il confine di embedding o FFI dichiarato quando attraversi i
runtime. Vedi [dettagli interni
dell'allocazione](/it/docs/language/memory-model#allocation-internals).

## Selezione della modalità di esecuzione {#selecting-the-execution-mode}

### Per invocazione {#per-invocation}

```bash
verum run --interp app.vr
verum run --aot app.vr
verum run --tier interpret app.vr
verum run --tier aot app.vr
verum check app.vr
verum build --release             # compila il progetto corrente
```

`--interp`, `--aot` e `--tier` sono selettori alternativi. I nomi `--tier`
accettati sono `interpret` (anche `interpreter`) e `aot`. `--tier check` viene
rifiutato: usa il comando `check`.

### Per progetto (`verum.toml`) {#per-project-verum-toml}

```toml
[codegen]
tier = "aot"                     # interpret | aot per verum run
```

Un selettore CLI esplicito sovrascrive questo valore. Omettere la sezione o la
chiave `tier` seleziona comunque il valore predefinito `"aot"`. Le impostazioni
più vecchie `[profile.dev].tier` e `[profile.release].tier` vengono consultate
solo quando il valore codegen effettivo non è riconosciuto; omettere la chiave
non attiva quel fallback. `[build].tier` non è l'impostazione della modalità di
esecuzione.

Sebbene il modello di configurazione riconosca anche `"check"`, `verum run`
rifiuta `[codegen].tier = "check"` perché non può eseguire una build di solo
controllo.

## Costo di un controllo CBGR, per modalità di esecuzione {#cost-of-a-cbgr-check-by-execution-mode}

Un controllo di riferimento, il dispatch del bytecode e il lavoro svolto dal
programma sono costi distinti. Misura l'intero carico di lavoro nel backend
selezionato prima di decidere se l'eliminazione dei controlli sui riferimenti
sia rilevante.

### Interprete {#interpreter}

L'interprete esegue il dispatch delle istruzioni e la contabilità a runtime.
Un microbenchmark nativo del percorso rapido CBGR non predice il costo di un
accesso a campo o di una chiamata a metodo interpretati.

### AOT {#aot}

L'abbassamento consapevole del livello può omettere la validazione a runtime
per i riferimenti dimostrati sicuri. I controlli residui sui riferimenti gestiti
continuano a eseguire la validazione. La quantità di lavoro eliminato dipende
da ciò che l'analisi dimostra per quel programma; non è una percentuale fissa
selezionata dal profilo debug o release.

### Transizioni tra livelli {#cross-tier-transitions}

Le API di embedding possono attraversare un confine interprete/nativo. Le loro
convenzioni di chiamata, i layout dei valori e le regole di lifetime dei
riferimenti devono concordare; non dedurre una transizione a costo zero dal
fatto che entrambi i backend consumino VBC.

## Costi di memoria tra i livelli {#memory-costs-across-tiers}

Entrambi i backend usano il modello di gestione della memoria di Verum, ma
l'abbassamento e la rappresentazione a runtime influenzano i costi di
allocazione e accesso. Esegui benchmark sulla piattaforma target e sul carico
di lavoro effettivo invece di trattare una singola tempistica di allocazione o
dereferenziazione come una garanzia del linguaggio.

### Stato condiviso vs per livello {#shared-vs-per-tier-state}

Le cache di codice e lo stato di specializzazione dipendono dal backend di
esecuzione. L'API scelta determina quali risorse di runtime siano condivise.
Vedi [ambiente di esecuzione](/it/docs/architecture/execution-environment) per
le strutture di runtime e [modello di memoria](/it/docs/language/memory-model)
per ownership e allocazione.

## Vedi anche {#see-also}

- **[Bytecode VBC](/it/docs/architecture/vbc-bytecode)** — l'IR condivisa da
  entrambi i livelli.
- **[Codegen](/it/docs/architecture/codegen)** — pipeline AOT LLVM più doppio
  percorso GPU MLIR.
- **[Dettagli interni CBGR](/it/docs/architecture/cbgr-internals)** —
  riferimenti tra i livelli, la riga di opcode 0x70–0x77.
- **[Stdlib → runtime](/it/docs/stdlib/runtime)** — configurazione del runtime.
- **[Riferimento → verum.toml](/it/docs/reference/verum-toml)** —
  `[codegen] tier`, `[profile.*] tier`, `[runtime]`.
