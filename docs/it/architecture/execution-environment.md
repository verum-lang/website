---
sidebar_position: 15
title: "Ambiente di esecuzione (θ+)"
description: "Come memoria, capability, ripristino dagli errori e concorrenza si unificano in un'unica struttura di runtime: i dettagli interni del runtime di Verum, documentati rispetto all'implementazione."
locale: "it"
canonicalId: "architecture/execution-environment"
canonicalSha256: "11a398be6479468f"
slug: "/it/docs/architecture/execution-environment"
---

# Ambiente di esecuzione unificato (θ+) {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv` contiene le impostazioni di memoria, i
binding delle capability, lo stato di ripristino e l'identità del task di un
ambiente di esecuzione creato esplicitamente. `ExecutionEnv.new()` crea una
radice autonoma. `core.runtime.run` fornisce una radice nuova a una callback
sincrona come `&mut ExecutionEnv`. Il prestito va mantenuto all'interno della
callback. `fork()` crea un figlio con la propria identità e un collegamento
all'ID del genitore.

## Avvio rapido {#quick-start}

Fornisci un valore di contesto esplicito e leggilo attraverso un confine di chiamata per osservare in azione il modello di dipendenza dell'ambiente di esecuzione di Verum:

```verum
/// Explicit context provisioning mirroring the execution environment pillars.
context EnvConfig {
    fn max_retries(&self) -> Int;
}

type DefaultEnv is { retries: Int };

implement DefaultEnv {
    fn max_retries(&self) -> Int { self.retries }
}

fn retry_budget() -> Int using [EnvConfig] {
    EnvConfig.max_retries()
}

fn main() {
    provide EnvConfig = DefaultEnv { retries: 3 };
    let budget = retry_budget();
    assert_eq(budget, 3);
    print(f"execution-environment retry_budget = {budget}");
}
```

## Campi dell'ambiente {#environment-fields}

| Sezione | Contenuto |
| --- | --- |
| Header | ID ambiente, tempo di creazione, ID genitore, flag |
| `MemoryContext` | Livello CBGR, allocatore, tracciatore di generazioni, stato send-boundary |
| `CapabilityContext` | Slot dei contesti e binding dinamici |
| `RecoveryContext` | Supervisore, circuit breaker, policy di retry, handler differiti |
| `ConcurrencyContext` | Scheduler, driver I/O, isolamento, parallelismo e identità del task |

## Pilastro 1 — `MemoryContext` {#pillar-1-memorycontext}

```verum
public type MemoryContext is {
    cbgr_tier: ExecutionTier,
    allocator: Maybe<&dyn Alloc>,
    gen_tracker: GenTracker,
    send_boundary: Bool,
    send_boundary_count: Int,
};
```

Una radice autonoma non ha alcun allocatore collegato. Un ambiente
configurato prende in prestito l'allocatore dal proprio profilo proprietario.

### Livelli di sicurezza a runtime (CBGR) {#runtime-safety-tiers-cbgr}

`detect_optimal_tier()` in `core/runtime/env.vr` sceglie l'impostazione
dell'ambiente per la build corrente: `Tier0_Full` sotto
`@cfg(debug_assertions)`, `Tier3_Unchecked` sotto `@cfg(runtime = "embedded")`,
e `Tier1_Epoch` negli altri casi.

Il livello per singolo riferimento effettivamente assegnato dal compilatore è
l'enum a tre varianti `CbgrTier` in `crates/verum_cbgr`; vedi
[livelli di runtime](/it/docs/architecture/runtime-tiers) per il motivo per
cui i due non coincidono. Le quattro varianti seguenti costituiscono l'enum
proprio di questo campo:

| Variante          | Budget di progetto per deref | Garanzia                                     |
|-------------------|------------------------------|----------------------------------------------|
| `Tier0_Full`      | obiettivo < 15 ns            | CBGR completo: generazione + epoca + limiti  |
| `Tier1_Epoch`     | budget ~8 ns                 | Solo generazione + epoca                     |
| `Tier2_Gen`       | budget ~3 ns                 | Solo generazione                             |
| `Tier3_Unchecked` | 0 ns                         | Nessun controllo a runtime (richiede `unsafe`) |

Per i singoli riferimenti, il compilatore seleziona il `CbgrTier` minimo di
cui può dimostrare la correttezza. Vedi [dettagli interni di CBGR](/it/docs/architecture/cbgr-internals)
per l'analisi di escape che guida tale selezione.

### Semantica di fork (task figli) {#fork-semantics-child-tasks}

```verum
@inline
public fn fork(&self) -> MemoryContext {
    Self {
        cbgr_tier:           self.cbgr_tier,
        allocator:           self.allocator,
        gen_tracker:         GenTracker.new(),   // generazione nuova
        send_boundary:       true,                // marca l'attraversamento tra task
        send_boundary_count: 0,
    }
}
```

Un figlio eredita l'allocatore e inizia con il proprio tracciatore di
generazioni. Il fork imposta il proprio flag `send_boundary`.

Ogni allocazione `Shared<T>` porta i propri conteggi strong e weak. Un nuovo
proprietario inizia con un conteggio strong pari a uno. La clonazione del
proprietario porta tale conteggio a due. Quando il proprietario clonato esce
dal proprio blocco, il conteggio torna a uno.

## Pilastro 2 — `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Fornire e recuperare un valore {#providing-and-retrieving-a-value}

Creare un `CapabilityLoan<T>` a partire da un valore esistente e passare un
riferimento a tale contenitore a `provide`. Un binding mantiene il
contenitore in prestito. Sia il contenitore sia il suo valore devono rimanere
in vita oltre l'ultimo utilizzo dell'ambiente. `get<T>()` restituisce
`Maybe<&T>` e verifica il tipo richiesto rispetto a quello registrato dal
contenitore. Un record diverso con campi identici è un tipo diverso. La
compilazione nativa di questa ricerca verificata si ferma al test di tipo a
runtime. L'interprete la supporta sia nel bytecode compilato dai sorgenti sia
in quello salvato.

### Slot numerati {#numbered-slots}

`set_slot` installa un contenitore tipizzato a un indice esplicito.
`get_slot<T>` controlla i limiti dello slot e il tipo registrato. Le voci
numerate e le voci dinamiche hanno mappe separate. Una ricerca può
restituire `Maybe.None` senza accedere a un valore.

### Forking dei binding {#forking-bindings}

`fork()` copia entrambe le tabelle di binding. Genitore e figlio possono
leggere lo stesso valore fornito. La sostituzione del binding di un figlio
lascia intatta la tabella del genitore. Il contenitore originale deve rimanere
in vita finché una delle due tabelle vi fa riferimento.

## Pilastro 3 — `RecoveryContext` {#pillar-3-recoverycontext}

Tolleranza ai guasti, integrata con l'albero di supervisione. Il dettaglio
fondamentale è che i casi comuni vengono memorizzati **inline**, non
sull'heap: il percorso critico paga zero allocazioni.

```verum
public type RecoveryContext is {
    supervision: Maybe<&SupervisorHandle>,
    strategy: Maybe<RuntimeRecoveryStrategy>,
    circuit_breakers: EnvCircuitBreakers,
    retry_policies_inline: [EnvInlineRetryPolicy; 4],
    retry_policy_count: UInt8,
    retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>,
    defer_stack: List<DeferHandler>,
};
```

### `EnvInlineCircuitBreaker` — 64 byte {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type EnvInlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // fino a 24 byte UTF-8 inline
    state: UInt8,                          // 0=Closed, 1=Open, 2=HalfOpen
    failure_count:       UInt16,
    success_count:       UInt16,           // per il tentativo half-open
    failure_threshold:   UInt16,
    required_successes:  UInt16,
    timeout_ms:          UInt32,
    last_transition_ms:  UInt32,
    _padding:            [Byte; 18],
};
```

Ogni ambiente possiede otto slot `EnvInlineCircuitBreaker` compatti e una
tabella di overflow (`EnvCircuitBreakers.overflow: Maybe<Map<Text, CircuitBreaker>>`).
Uno slot compatto contiene un nome di servizio fino a 24 byte UTF-8,
conteggi di fallimenti (`<= 65535`) e tentativi (`<= 65535`) a 16 bit e un
cooldown a 32 bit in millisecondi (`<= 4294967295`). Policy più ampie, nomi
più lunghi e voci aggiuntive traboccano nella mappa di overflow;
ri-registrare un servizio inline con parametri al di fuori dei limiti
compatti rimuove il suo slot inline e lo migra in `overflow`. I servizi
vengono registrati con `register_circuit_breaker` e interrogati con
`get_circuit_breaker`, che restituisce `Maybe.None` per un nome non
registrato.

### `EnvInlineRetryPolicy` / `InlineRetryPolicy` — 32 byte {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type EnvInlineRetryPolicy is {
    type_id_hash:       UInt64,   // usato per la ricerca per tipo di errore
    max_attempts:       UInt16,
    current_attempt:    UInt16,
    backoff_strategy:   UInt8,    // 0=Fixed, 1=Linear, 2=Exponential
    backoff_base_ms:    UInt16,
    backoff_max_ms:     UInt16,
    jitter_factor:      UInt8,    // 0-255 = 0%-100%
    _padding:           [Byte; 12],
};
```

Quattro slot ospitano policy di retry inline (`EnvInlineRetryPolicy` dentro
`RecoveryContext` in `core/runtime/env.vr`, utilizzando il layout precedente
con `backoff_strategy`, `jitter_factor` e `_padding: [Byte; 12]`;
`core/runtime/recovery.vr` definisce un `InlineRetryPolicy` separato da 32
byte con `backoff_type`, `jitter_type`, `jitter_value` e `_padding: [Byte; 11]`).
La mappa opzionale `retry_policies_overflow` appartiene all'ambiente.

### Regole di ereditarietà {#inheritance-rules}

Un figlio eredita il supervisore e le impostazioni di retry. Inizia con una
tabella dei breaker e uno stack `defer` vuoti. Il genitore mantiene le
proprie tabelle.

### Handler differiti {#deferred-handlers}

`push_defer` registra una `fn()` su questo ambiente. `run_defers()` rimuove
gli handler in ordine inverso rispetto alla registrazione e chiama ciascuno
una volta. Questo stack esplicito può essere esercitato indipendentemente
dal costrutto lessicale `defer` del linguaggio.

## Pilastro 4 — `ConcurrencyContext` {#pillar-4-concurrencycontext}

```verum
public type ConcurrencyContext is {
    executor: Maybe<&dyn RuntimeExecutor>,
    io_driver: Maybe<&dyn RuntimeIoDriver>,
    isolation: EnvIsolationLevel,
    parallelism: ParallelismConfig,
    task_id: EnvTaskId,
    restart_policy: Maybe<RuntimeRestartPolicy>,
    task_locals: TaskLocalStorage,
};
```

Un ambiente appena creato ha il proprio ID task. Un fork registra l'identità
del genitore, eredita i servizi configurati e inizia con la propria memoria
locale al task. Una radice autonoma lascia vuoti l'esecutore e il driver I/O.

## Modelli di isolamento {#isolation-models}

`Shared`, `SendOnly` e `Full` sono impostazioni dell'ambiente. Impostare una
sovrascrittura di isolamento o priorità in un `SupervisorSpawnConfig`
descrive un figlio con ambito delimitato. L'API di sottomissione distaccata
restituisce il future al chiamante per le impostazioni che il suo scheduler
non può applicare.

## Profili di runtime {#runtime-profiles}

La libreria standard è organizzata attorno a **sei profili di runtime**
contrassegnati con `@cfg(runtime = "...")` tra `core/runtime/` e `core/sys/`.
La tassonomia corrisponde a **[Livelli e profili di runtime](/it/docs/architecture/runtime-tiers#axis-3-runtime-profiles)**:

:::caution{title="Selezione del profilo di runtime"}
Questi sei profili definiscono la tassonomia prevista per la libreria
standard, e i moduli recano di conseguenza gli attributi
`@cfg(runtime = "...")`. Non esiste alcun flag CLI né chiave `[build] runtime`
nel manifest per selezionare un profilo, e il rifiuto a tempo di
compilazione delle funzionalità non supportate (come rifiutare il linking di
`Heap<T>` sotto `no_heap`) non è implementato. Il precompilatore della stdlib
esclude i profili `embedded` e `none` tramite
`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` in
`verum_compiler::module_utils`, mentre gli altri quattro restano compilati
all'interno.
:::

| Profilo | Esecutore | Heap | Thread | Driver I/O | Caso d'uso |
|---|---|---|---|---|---|
| `full` | Work-stealing | Allocatore di sistema | Thread del SO | `io_uring` / `kqueue` / IOCP | Server, CLI, app desktop |
| `single_thread` | Cooperativo | Allocatore di sistema | Solo corrente | Reactor single-threaded | WASM, browser, embedded single-core |
| `no_async` | — | Allocatore di sistema | Thread del SO | POSIX / Windows bloccante | Strumenti batch, CLI senza future |
| `no_heap` | Cooperativo | Solo stack | Solo corrente | Solo polling | Real-time, safety-critical |
| `embedded` | — | Solo stack | Solo corrente | Solo MMIO / registri | Microcontrollori, freestanding |
| `no_runtime` (`@cfg(runtime = "none")`) | — | Solo stack | Solo corrente | Nessuno | Nessun runtime — `core/sys/no_runtime.vr` |

In `core/runtime/config.vr`, `FullRuntime`, `SingleThreadRuntime` e
`SyncRuntime` implementano `RuntimeIoDriver` tramite `PlatformIOEngine`
(trasferimenti bloccanti delimitati durante `submit` con completamenti in
coda di proprietà a singola consegna), mentre
`@cfg(any(runtime = "no_heap", runtime = "embedded"))` mappa sia `no_heap`
sia `embedded` su `EmbeddedRuntime` (`StackAllocator<4096>`,
`NoopExecutor`, `NoopDriver`).

## Ambito e ciclo di vita dei task {#scope-and-task-lifecycle}

`core.runtime.is_initialized()` verifica `ctx_has(RUNTIME_SCOPE_SLOT)` (slot
`12_u8`) per segnalare se il thread chiamante si trova all'interno di un
ambito di runtime attivo. `run`, `run_operation` (su `RuntimeOperation`) e
`with_runtime<R, F>` entrano in un `RuntimeFrame` affine che inserisce uno
stack frame di contesto locale al thread e installa il proprio token in
`RUNTIME_SCOPE_SLOT`, restituendo `Result<(), RuntimeScopeError>`
(`Initialization(RuntimeInitError) | Context(SysContextError)`).
`with_runtime` avvolge inoltre il profilo inizializzato in un
`RuntimeOwner<R>` affine il cui `Drop` esegue `profile.shutdown()` dopo
l'uscita della callback e dell'ambiente. Gli ambiti annidati inseriscono
frame indipendenti e ricevono ambienti distinti; al ritorno o durante
l'unwinding l'interprete ripristina gli slot di contesto locali al thread
precedenti. Un unwinding nativo può fallire prima di raggiungere la callback.

L'ambiente viene passato direttamente alla callback con ambito delimitato come
`&mut ExecutionEnv` anziché essere esposto tramite una ricerca globale
ambiente o funzioni separate di ingresso/uscita. `ExecutionEnv` espone
`id()`, `parent_id()`, `age_nanos()`, `memory()` / `memory_mut()`,
`capabilities()` / `capabilities_mut()`, `error_recovery()` /
`error_recovery_mut()`, `concurrency()` / `concurrency_mut()` e `cleanup()`
(invocato automaticamente anche da `Drop`).

`SupervisorSpawnConfig.apply_to_env(parent.fork())` applica binding tipizzati
e impostazioni dell'ambiente supportate a un figlio con ambito delimitato.
L'ambiente restituito conserva i prestiti del proprio provider e rimane nel
loro ambito. La sottomissione distaccata utilizza l'`AsyncRuntime` attivo e
un `JoinHandle` tipizzato. Una sottomissione rifiutata restituisce il
proprio future originale tramite `ConfiguredSpawnError`. Vedi il
[riferimento al runtime nella libreria standard](/it/docs/stdlib/runtime#execution-environment-runtime-env).

L'iniezione delle dipendenze a livello di linguaggio e il polling asincrono
dispongono di proprie API. Un'applicazione può utilizzare binding espliciti
delle capability indipendentemente da `provide` e `using`.

## Bytecode e confine con il sistema operativo {#zero-ffi-execution-path}

Il runtime modella le operazioni del sistema operativo tramite **intrinsic VBC
e opcode di sistema** definiti in `crates/verum_vbc/src/instruction.rs`. Le
tabelle seguenti descrivono il confine del bytecode; non stabiliscono di per
sé il modo in cui un handler dell'interprete o un lowering nativo raggiunge
il sistema operativo.

### Opcode di sistema diretti (`0xE0–0xEA`) {#direct-system-opcodes-0xe0-0xea}

| Opcode | Nome | Ruolo |
|---:|---|---|
| `0xE0` | `SyscallLinux` | Syscall Linux grezza: `dst = syscall(num, a1..a6)` |
| `0xE1` | `Mmap` | Mappa regione di memoria (`sys.mmap`) |
| `0xE2` | `Munmap` | Rimuove mappatura regione di memoria (`sys.munmap`) |
| `0xE3` | `AtomicLoad` | Caricamento atomico (`sys.atomic_load`) |
| `0xE4` | `AtomicStore` | Scrittura atomica (`sys.atomic_store`) |
| `0xE5` | `AtomicCas` | Compare-and-swap atomico (`sys.atomic_cas`) |
| `0xE6` | `AtomicFence` | Barriera di memoria (`sys.atomic_fence`) |
| `0xE7` | `IoSubmit` | Invia operazioni di I/O al motore di I/O attivo (`io_uring`, `kqueue`, IOCP) |
| `0xE8` | `IoPoll` | Esegue il polling dei completamenti sul motore di I/O attivo |
| `0xE9` | `TlsGet` | Legge uno slot di memoria locale al thread |
| `0xEA` | `TlsSet` | Scrive uno slot di memoria locale al thread |

### Gateway della famiglia di sistema estesa (`0xF0–0xF3`) {#extended-system-family-gateways-0xf0-0xf3}

Le famiglie di sistema estese utilizzano una codifica incapsulata
`[opcode][sub_op:u8][len:varint][operands...]`:

| Opcode | Gateway | Enum dei sub-opcode | Operazioni coperte |
|---:|---|---|---|
| `0xF0` | `TimeExtended` | `TimeSubOpcode` | Orologi monotoni/realtime/CPU (`clock_gettime`), `nanosleep`, attesa in millisecondi, `rdtscp` su x86_64 |
| `0xF1` | `SysExtended` | `SysSubOpcode` | `getpid` / `gettid`, `mmap` / `munmap` / `madvise`, `getentropy`, ambiente/argv, operazioni sugli slot di contesto, attese di disponibilità I/O, introspezione dei livelli, backtrace |
| `0xF2` | `MachExtended` | `MachSubOpcode` | Operazioni Apple/Mach: `vm_allocate` / `vm_deallocate` / `vm_protect`, semafori Mach, `mach_wait_until` |
| `0xF3` | `SyncExtended` | `SyncSubOpcode` | `futex` / `__ulock_wait` multipiattaforma, spinlock, park/unpark dei thread, waitgroup, RMW atomico, barriere di thread/compilatore, operazioni sugli slot TLS |

Il bytecode e le capability dichiarate di un cog possono essere validati
offline. Tale validazione non dimostra le dipendenze dell'interprete né
dell'eseguibile generato. Gli handler dell'interprete host possono
utilizzare le librerie di base del sistema operativo; il codice AOT generato
deve soddisfare lo stretto confine senza libc del target, e nessun livello
può utilizzare interlayer in C/C++ scritti dal progetto per operazioni Verum.
Entrambi i livelli devono implementare la stessa semantica delle operazioni
dichiarate. Vedi i
[controlli separati per gli artefatti host e AOT](/it/docs/architecture/no-libc-architecture).

## Vedi anche {#see-also}

- **[Livelli di runtime](/it/docs/architecture/runtime-tiers)** — la
  scelta tra interprete/AOT e come θ+ interagisce con ciascuno.
- **[Asincronia e concorrenza](/it/docs/language/async-concurrency)** —
  scheduling e join a livello di linguaggio.
- **[Dettagli interni di CBGR](/it/docs/architecture/cbgr-internals)** —
  semantica di `MemoryContext`.
- **[Sistema di contesti](/it/docs/language/context-system)** —
  semantica di `CapabilityContext`.
- **[Gestione degli errori](/it/docs/language/error-handling)** —
  semantica di `RecoveryContext` e albero di supervisione.
- **[stdlib → runtime](/it/docs/stdlib/runtime)** — le API rivolte
  all'utente (`run`, `with_runtime`, `ExecutionEnv`, `Supervisor`, `Runtime`).
