---
sidebar_position: 3
title: runtime
description: "core.runtime — il runtime di Verum (ExecutionEnv, executor, supervisione, pool di thread, ripristino, timer, TLS) documentato rispetto all'implementazione in core/runtime."
status: partial
status_detail: "L'accesso al supervisor nell'interprete funziona; l'uso nativo di risultati presi in prestito tramite accessor con inizializzazione lazy può fallire. La durata di vita del guard del mutex e la pulizia generale delle risorse native restano incomplete. Consultare le limitazioni delle API e dei sottomoduli riportate di seguito."
status_defects:
  - area: "thread nativi nell'interprete"
    summary: "La creazione, il join e il detach tramite pthread vengono rifiutati esplicitamente. L'interprete non fornisce esecuzione concorrente isolata per callback di thread nativi."
  - area: "pool di thread"
    summary: "L'invio del lavoro e il join dei risultati interi tramite PoolTaskHandle.join vengono eseguiti nell'interprete; i valori di ritorno con tipi generici continuano a passare i risultati attraverso un canale."
  - area: "bridge di contesto"
    summary: "Gli slot di contesto vengono letti e scritti correttamente da un singolo task. La scrittura parallela nello stesso slot da parte di due task non è coerente; confinare un contesto al task che lo ha fornito."
  - area: "allocazione sullo stack"
    summary: "Gli allocatori sono autonomi e disponibili, ma un metodo su un blocco implement parametrizzato da un generico const non viene risolto, il che riguarda la maggior parte della superficie ergonomica. Chiamare direttamente le funzioni libere."
  - area: "testo"
    summary: "Una coppia di categorie di maiuscole/minuscole Unicode viene classificata in modo errato. Tutto il resto della superficie testuale del runtime è corretto."
  - area: "operazioni asincrone"
    summary: "La misurazione del tempo trascorso attraverso una sleep non è affidabile nell'interprete. Leggere invece direttamente l'orologio su entrambi i lati."
locale: "it"
canonicalId: "stdlib/runtime"
canonicalSha256: "899124d6f7685b80"
slug: "/it/docs/stdlib/runtime"
---

# `core.runtime` {#core-runtime}

> **Legenda degli stati.** Vedere [sistema di badge di stato della stdlib](/it/docs/stdlib/overview#stdlib-status-badge-system).

Il modulo runtime è l'unico punto in cui il linguaggio incontra il
sistema operativo. Tutto ciò che sotto ha una chiamata `sys.*` —
scheduling, future, thread, timer, arene di memoria, TLS, cicli di
retry — risiede qui. `core/runtime/` definisce cinque profili di runtime
(`full`, `single_thread`, `no_async`, `no_heap`, `embedded`), accanto
al profilo minimale `none` (`core/sys/no_runtime.vr`) nella tassonomia a sei
profili; ogni profilo sostituisce un'implementazione compatibile delle interfacce
riportate sotto. Vedere [livelli di runtime → profili](/it/docs/architecture/runtime-tiers#axis-3-runtime-profiles)
per sapere quando scegliere ciascun profilo.

Tutto ciò che è documentato qui corrisponde ai sorgenti `.vr` in
`core/runtime/`. Gli elementi contrassegnati con *(protocollo)* sono interfacce tipizzate che
più profili implementano; gli elementi contrassegnati con *(record)* sono tipi
concreti.

## Scegliere una superficie del runtime {#choosing-a-runtime-surface}

| Obiettivo | Sottomodulo | Tipi e punti di ingresso principali |
|---|---|---|
| Trasportare i pilastri memoria, capability, ripristino e concorrenza per singolo task | `core.runtime.env` | `ExecutionEnv.new()`, `root.fork()`, `MemoryContext`, `CapabilityContext` |
| Selezionare un profilo di runtime target (`full`, `single_thread`, `no_async`, `embedded`) | `core.runtime.config` | `RuntimeConfig`, `RuntimeInitError`, `RuntimeIoDriver`, `IoOp` |
| Supervisionare task figli riavviabili e alberi di supervisione | `core.runtime.supervisor` | `Supervisor`, `SupervisorHandle`, `ChildSpec`, `RestartStrategy` |
| Ritentare fallimenti transitori o interrompere errori a cascata | `core.runtime.recovery` | `RecoveryRetryPolicy`, `RecoveryBackoffStrategy`, `RecoveryCircuitBreaker` |
| Delegare lavoro bloccante a thread worker limitati | `core.runtime.pool`, `core.runtime.task_queue` | `ThreadPool`, `PoolTaskHandle`, `WorkDeque`, `BoundedQueue` |
| Avviare o ispezionare direttamente thread del sistema operativo | `core.runtime.thread` | `Thread`, `ThreadBuilder`, `ThreadId`, `StackTrace` |
| Arene di allocazione a buffer fisso / senza heap | `core.runtime.stack_alloc` | `StackAllocator`, `ArenaAllocator`, `PoolAllocator` |

## Avvio rapido {#quick-start}

Ispeziona i contratti dei livelli di esecuzione CBGR e l'identità del task radice tramite `core.runtime.env`:

```verum
mount core.runtime.env.{ExecutionTier, EnvTaskId};

fn main() {
    let full = ExecutionTier.Tier0_Full;
    let unchecked = ExecutionTier.Tier3_Unchecked;
    assert(full.requires_generation());
    assert(!unchecked.requires_generation());

    let root = EnvTaskId.main();
    assert(root.parent_id is Maybe.None);
}
```

## Panoramica dello stato dei sottomoduli {#submodule-status-overview}

La tabella seguente riassume lo stato di conformità per singolo sottomodulo in
`core-tests/runtime/` (Anello 3, con `runtime.thread` e `runtime.pool` che
forniscono i thread del sistema operativo e le primitive di pool di worker
sottostanti a `core.async`):

| Modulo | Stato | Suite di conformità e note |
|---|---|---|
| `runtime.env` | `partial` | [`core-tests/runtime/env`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/env) — `ExecutionEnv`, `CapabilityContext`, `RecoveryContext` |
| `runtime.cbgr` | `partial` | [`core-tests/runtime/cbgr`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/cbgr) — riesportazione canonica della superficie runtime CBGR |
| `runtime.sync` | `partial` | [`core-tests/runtime/sync`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/sync) — riesportazione sottile di `spin_loop_hint` (da `core.intrinsics.runtime.sync`) |
| `runtime.syscall` | `partial` | [`core-tests/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/syscall) — riesportazione canonica sottile degli intrinsic di syscall grezzi |
| `runtime.time` | `partial` | [`core-tests/runtime/time`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/time) — riesportazione sottile di `core.intrinsics.runtime.time` |
| `runtime.tls` | `partial` | [`core-tests/runtime/tls`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/tls) — riesportazioni degli slot thread-local |
| `runtime.text` | `partial` | [`core-tests/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/text) — intrinsic per parsing del testo, formattazione, codifica UTF-8 e classificazione dei caratteri |
| `runtime.async_ops` | `partial` | [`core-tests/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/async_ops) — il tempo trascorso misurato attraverso una sleep non è affidabile nell'interprete |
| `runtime.ctx_bridge` | `partial` | [`core-tests/runtime/ctx_bridge`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/ctx_bridge) — i test attivi nell'interprete e nativi passano; le scritture parallele su uno stesso slot di contesto restano tracciate |
| `runtime.pool` | `partial` | [`core-tests/runtime/pool`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/pool) — submit e join vengono eseguiti; `ThreadPool` accetta callback `fn(Int) -> Int` / `fn(Int)` |
| `runtime.thread` | `partial` | [`core-tests/runtime/thread`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/thread) — limitato a `@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`; i thread nativi su macOS supportano spawn/join/detach mentre l'interprete rifiuta la creazione di thread nativi |
| `runtime.config` | `partial` | [`core-tests/runtime/config`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/config) — configurazione dei profili (`RuntimeConfig`, `IoOp`); due percorsi di visualizzazione incompleti |
| `runtime.stack_alloc` | `unverified` | [`core-tests/runtime/stack_alloc`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/stack_alloc) — gli allocatori su stack, arena e pool vengono eseguiti nel VBC compilato da sorgente e salvato; la ricerca nell'archivio per i metodi con generici const presenta una limitazione separata |
| `runtime.recovery` | `partial` | [`core-tests/runtime/recovery`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/recovery) — politiche di retry e circuit breaker; un'implementazione esterna di `Drop` su un guard di scope non viene eseguita |
| `runtime.spawn` | `partial` | [`core-tests/runtime/spawn`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/spawn) — i task staccati configurati richiedono il supporto dello scheduler per le relative opzioni |
| `runtime.task_queue` | `partial` | [`core-tests/runtime/task_queue`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/task_queue) — le code generiche usano un mutex per ring; la concorrenza nativa necessita di una validazione separata |
| `runtime.supervisor` | `partial` | [`core-tests/runtime/supervisor`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/supervisor) — l'accesso al root-supervisor nell'interprete passa; l'accesso nativo al root-supervisor preso in prestito può fallire |
| `runtime.mod` | `partial` | [`core-tests/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/mod) — gli scope sincroni ripristinano lo stato thread-local nell'interprete; l'ingresso in callback native presenta una limitazione di ownership |

La copertura dei backend deve essere validata separatamente. Verifiche riuscite
nell'interprete non garantiscono la correttezza nativa dei riferimenti restituiti
o della durata di vita delle risorse.

**Limitazioni note:** l'accesso ripetuto al root-supervisor funziona
nell'interprete. In esecuzione nativa, l'inizializzazione lazy produce
una volta il valore atteso, ma l'uso del risultato preso in prestito attraverso
la catena di accessor usata da `root_supervisor()` può fallire. La sola
inizializzazione riuscita non garantisce un accesso sicuro al riferimento restituito.

Anche la durata di vita del guard del mutex resta incompleta: una verifica nell'interprete
può segnalare il mutex come sbloccato mentre il guard è ancora nello scope. La distruzione
generale delle risorse possedute native e la pulizia dei lock-guard restano
incomplete. Vedere [limitazioni del mutex](./sync.md#mutex) e
[durata di vita delle risorse](/it/docs/language/references#resource-lifetime).

## Mappa dei moduli {#module-map}

| Sottomodulo       | Contenuto                                                         |
|-------------------|-------------------------------------------------------------------|
| `runtime.env`     | **`ExecutionEnv` (θ+)** — memoria / capability / ripristino / concorrenza. |
| `runtime.config`  | Protocollo `RuntimeConfig` e implementazioni specifiche per profilo. |
| `runtime.executor` | Protocollo `RuntimeExecutor` e `NoopExecutor`.                   |
| `runtime.supervisor` | Albero di supervisione — `Supervisor`, `SupervisorHandle`, `ChildSpec`, strategie di riavvio. |
| `runtime.recovery` | Politiche di retry, circuit breaker, backoff e jitter.           |
| `runtime.pool`    | Lavori bloccanti, code di worker limitate e handle dei risultati (`ThreadPool`, `PoolTaskHandle`). |
| `runtime.thread`  | Thread del sistema operativo (`Thread`, `ThreadBuilder`, `ThreadJoinHandle<T>`, `StackTrace`). |
| `runtime.time`    | Riesporta `monotonic_nanos`, `realtime_secs`, `realtime_nanos`, `num_cpus`, `sleep_ms`, `sleep_ns`. |
| `runtime.tls`     | Primitiva per lo storage thread-local.                            |
| `runtime.stack_alloc` | `StackAllocator`, `ArenaAllocator` e `PoolAllocator` a buffer fisso. |
| `runtime.task_queue` | Code work-stealing e limitate (`WorkDeque`, `Stealer`, `StealResult`, `WorkStealingPool`, `BoundedQueue`). |
| `runtime.syscall` | Importazioni degli intrinsic `sys.*` della piattaforma.           |
| `runtime.sync`    | Riesportazione sottile della sola `spin_loop_hint` (da `core.intrinsics.runtime.sync`). |
| `runtime.cbgr`    | Collegamento CBGR-runtime: tracciatori di generazione / epoca.    |
| `runtime.ctx_bridge` | Ponte tra l'accesso ai contesti basato su slot e la clausola `using [...]` del linguaggio. |
| `runtime.text`    | Riesporta gli intrinsic testuali del runtime.                     |
| `runtime.async_ops` | Implementazione di `await` / `select` a livello di op-code.     |
| `runtime.spawn`   | Opzioni di ambiente con scope e invio tipizzato all'executor asincrono attivo. |

## Ambiente di esecuzione — `runtime.env` {#execution-environment-runtime-env}

`ExecutionEnv.new()` crea una radice autonoma senza allocatore,
executor o driver di I/O collegato; `root.fork()` crea un figlio con un nuovo ID,
tracciatore di generazione, tabella di circuit breaker e stack di defer, ereditando
al contempo i binding delle capability, le politiche di retry e i servizi di runtime configurati.
I suoi quattro pilastri sono `MemoryContext` (che trasporta `ExecutionTier`),
`CapabilityContext`, `RecoveryContext` e `ConcurrencyContext`
(che trasporta `EnvIsolationLevel` e `RuntimeRestartPolicy`).
`ExecutionEnv` espone `id()`, `parent_id()`, `age_nanos()`,
`memory()` / `memory_mut()`, `capabilities()` / `capabilities_mut()`,
`error_recovery()` / `error_recovery_mut()`, `concurrency()` /
`concurrency_mut()` e `cleanup()` (invocato automaticamente da `Drop`).

Per associare uno scope a un ambiente su un'operazione sincrona, chiamare
`core.runtime.run(operation: fn(&mut ExecutionEnv)) -> Result<(), RuntimeScopeError>`,
oppure implementare il protocollo `RuntimeOperation` (`fn apply(self, env: &mut ExecutionEnv)`)
e passare il valore a `run_operation`. L'ingresso con scope inserisce un frame di contesto
thread-local e registra il proprio token di frame in `RUNTIME_SCOPE_SLOT` (slot
`12_u8`), in modo che `core.runtime.is_initialized()` segnali se il thread chiamante
si trova dentro uno scope di runtime attivo; l'ambiente stesso viene passato
esplicitamente come `&mut ExecutionEnv` alla callback anziché essere recuperato tramite
un accessor globale ambientale. Chiamate annidate inseriscono frame indipendenti
e ricevono ambienti distinti; l'eliminazione del guard affine interno `RuntimeFrame`
estrae il frame sia in caso di ritorno normale sia di unwind nell'interprete.
I fallimenti di inizializzazione e di frame di contesto restituiscono `RuntimeScopeError`
(`Initialization(RuntimeInitError) | Context(SysContextError)`). L'ingresso
nella callback nativa può fallire durante la copia di un valore posseduto.

Un `CapabilityLoan<T>` (`CapabilityLoan.new(&value)`) contiene un prestito tipizzato che
`CapabilityBinding.from(&loan)` memorizza nelle tabelle numerate `slots` o dinamiche
`dynamic_ctx` di `CapabilityContext`. Mantenere in vita sia il valore sia il detentore
del prestito per ogni ambiente che li prende in prestito. Questo esempio sovrascrive una
quota in un figlio e rilegge entrambe le quote. La ricerca verificata viene eseguita
nell'interprete; la compilazione nativa si arresta al test di tipo dinamico.

```verum
mount core.runtime.env.{CapabilityContext, CapabilityLoan};
type Quota is { limit: Int };
type Audit is { limit: Int };
fn main() {
    let original = Quota { limit: 41 };
    let override_value = Quota { limit: 73 };
    let root_loan = CapabilityLoan.new(&original);
    let child_loan = CapabilityLoan.new(&override_value);
    let root = CapabilityContext.new().provide(&root_loan);
    let child = root.fork().provide(&child_loan);
    let parent_quota = root.get<Quota>().expect("parent quota");
    let child_quota = child.get<Quota>().expect("child quota");
    assert_eq(parent_quota.limit, 41);
    assert_eq(child_quota.limit, 73);
    assert(child.get<Audit>().is_none());
}
```

`RecoveryContext` incorpora inline lo stato di tolleranza ai guasti locale al task per evitare
allocazioni sull'heap nel percorso critico:

- **Circuit breaker (`EnvCircuitBreakers`):** otto slot inline da 64 byte
  `EnvInlineCircuitBreaker` memorizzano i servizi i cui nomi entrano in 24 byte
  UTF-8 e i cui limiti di politica rispettano `failures_to_open <= 65535`,
  `trial_limit <= 65535` e `cooldown_ms <= 4294967295`. Politiche più ampie,
  nomi più lunghi e voci oltre l'ottava traboccano in una mappa posseduta sull'heap
  (`overflow: Maybe<Map<Text, CircuitBreaker>>`); registrando nuovamente un servizio
  inline con parametri esterni ai limiti compatti se ne rimuove lo slot inline
  e lo si sposta in `overflow`. Registrare e interrogare i servizi tramite
  `register_circuit_breaker(name, config)` e `get_circuit_breaker(&name)`.
- **Politiche di retry e defer:** quattro slot inline da 32 byte `EnvInlineRetryPolicy`
  con una mappa opzionale `retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>`,
  più uno stack LIFO `defer_stack` gestito da `push_defer` / `run_defers` (eseguito
  automaticamente da `ExecutionEnv.cleanup` su `Drop`).

`SupervisorSpawnConfig.with_context(&holder)` (costruibile anche tramite
`SpawnConfigBuilder` con una `PriorityLevel` del task) fornisce lo stesso tipo di
binding a `apply_to_env(parent.fork())`. La funzione staccata `spawn_with` accetta una
future `Send` con un output `Send` e restituisce un `Result`. Il suo valore di successo
è il join handle tipizzato dell'executor attivo. Ciascun errore possiede la future in ingresso.
`NoActiveExecutor` segnala un executor mancante, `ScopedEnvironment` un ambiente preso in
prestito esplicitamente attivo e `UnsupportedConfiguration` un override che
l'executor non può trattenere tra un poll e l'altro. Vedere [campi dell'ambiente e semantica di fork](/it/docs/architecture/execution-environment).

## Configurazione del runtime {#runtime-configuration}

`with_runtime<R, F>(operation)` inizializza il profilo `R: RuntimeConfig`, entra
in un frame `RUNTIME_SCOPE_SLOT`, costruisce un `ExecutionEnv` configurato con handle
presi in prestito all'allocatore del profilo (oltre a executor e driver di I/O quando le
funzionalità `async` / `io` sono attive) e presta `(&R, &mut ExecutionEnv)` alla
callback sincrona. Un guard affine interno `RuntimeOwner<R>` garantisce che
`profile.shutdown()` venga eseguito una sola volta dopo che la callback e il relativo ambiente
terminano, sia in caso di ritorno normale sia di unwind nell'interprete. `run` e `run_operation`
creano uno scope senza inizializzare un profilo personalizzato.

I profili host (`FullRuntime`, `SingleThreadRuntime`, `SyncRuntime`) appoggiano il proprio
`RuntimeAllocator` su `TieredAllocator` o `SimpleAllocator` (abbinandolo al
tracciamento dei lease thread-local `ProfileTls` su macOS); `EmbeddedRuntime` usa un
`StackAllocator<4096>` inline con `NoopExecutor` e `NoopDriver`.

`core.runtime.config.RuntimeConfig` associa ciascun profilo a un allocatore,
un executor e un driver di I/O. Ogni executor ha un ciclo di vita. Il codice generico su
`RuntimeExecutor` può ispezionare il proprio conteggio di task e arrestarlo. Ad esempio, il
profilo sincrono non ha lavoro asincrono pianificato.

Un profilo presta i propri servizi tramite `allocator_ref()`, `executor_handle()`
e `io_driver_ref()`. Montare `RuntimeConfig` per chiamarli. Questi metodi fanno
parte del protocollo in ogni profilo, anche quando l'applicazione non abilita
alcuna funzionalità del pacchetto. I profili personalizzati implementano tutti e tre gli accessor.
I profili sincroni possono restituire `NoopExecutor` e i profili embedded possono
restituire `NoopDriver`. Il servizio concreto determina quali operazioni funzionano.

Per preparare una richiesta, montare `IoOp` da `core.runtime.config` (i driver
implementano `RuntimeIoDriver`, producono `IoCompletion` e segnalano i guasti
tramite `RuntimeIoError`).
Ciascuna variante espone i campi necessari per costruirla. `Read` e `Write`
prendono un descrittore, un buffer preso in prestito e un offset. `Connect` prende un
descrittore e un indirizzo socket preso in prestito. `Accept` e `Close` prendono un
descrittore. La costruzione di una richiesta non esegue I/O.

Il driver del profilo full esegue l'operazione durante `submit` e può
bloccare il chiamante. Un invio riuscito restituisce un `IoHandle` opaco.
Passarlo a `wait` sullo stesso driver per consumare il risultato una volta. Un'operazione
può fallire anche quando l'invio è riuscito.

```verum
mount core.runtime.executor.{NoopExecutor, RuntimeExecutor};

fn active_after_shutdown<E: RuntimeExecutor>(executor: &E) -> Int {
    executor.shutdown();
    executor.active_tasks()
}

fn main() {
    let executor = NoopExecutor;
    assert_eq(active_after_shutdown(&executor), 0);
}
```

### Scelta di un profilo di runtime {#choosing-a-runtime-profile}

La configurazione predefinita per macOS e Linux su x86-64 o ARM64, e
Windows su x86-64, abilita `runtime = "full"`. Un'impostazione di runtime esplicita
sostituisce tale valore predefinito. Il profilo usato per preparare una libreria determina
quali dichiarazioni contiene il suo archivio. Un archivio ridotto non può fornire
`FullRuntime` a un'applicazione che lo richiede.

I profili `full` e `single_thread` espongono `core.runtime.task_queue`.
Il proprietario di `WorkDeque` estrae il task più recente. Uno stealer prende il più vecchio.
Un ring occupato restituisce `StealResult.Retry` a `steal()`. Le operazioni che attendono
il mutex del ring includono `push`, `pop`, `try_pop` e `steal_retry`.
L'executor usa una coda separata per i task pianificati.

Il driver di I/O della piattaforma in `full`, `single_thread` e `no_async` esegue
l'operazione durante `submit`. L'invio può bloccare. Il driver accoda
il risultato e rilascia il buffer preso in prestito dal chiamante prima di restituire il controllo.
Letture e scritture possono completarsi parzialmente, con al massimo 4096 byte per
invio. Consumare ciascun risultato una sola volta con `wait(handle)` o `poll`.
Un handle mancante restituisce `WouldBlock` mentre il driver è aperto.

`FullRuntime` e `SingleThreadRuntime` usano `ProfileExecutor`. Il suo
contratto `AsyncExecutor` aggiunge due operazioni. `block_on(future)` restituisce il
tipo associato `Output` della future concreta. `spawn(future)` restituisce un
`JoinHandle<F.Output>` e richiede che sia la future sia il relativo output soddisfino
`Send`. Il codice che necessita di una delle due operazioni può dichiarare un vincolo `AsyncExecutor`.

## Configurazione dei worker asincroni {#configuring-asynchronous-workers}

`AsyncRuntimeConfig.worker_threads(count)` sovrascrive il conteggio dei worker del profilo.
Zero mantiene il polling sul thread chiamante. Un valore positivo richiede
quel numero di worker. Un valore negativo restituisce un errore.

```verum
mount core.async.executor.AsyncRuntimeConfig;

fn main() {
    let local = AsyncRuntimeConfig.default().worker_threads(0).unwrap();
    assert_eq(local.configured_worker_threads(), 0);
    let parallel = local.worker_threads(3).unwrap();
    assert_eq(parallel.configured_worker_threads(), 3);
    assert(parallel.worker_threads(-1).is_err());
}
```

Passare la configurazione validata ad `AsyncRuntime.with_config`. Il profilo
full richiede il numero di CPU logiche dell'host. Il profilo single-thread
imposta il conteggio a zero e disabilita il work stealing.

## Metriche di runtime e benchmarking — `runtime.mod` {#runtime-metrics-and-benchmarking-runtime-mod}

`core.runtime` definisce inoltre la facciata leggera di metriche `Runtime` e l'infrastruttura
di benchmarking integrata usata dalle funzioni `@bench`:

```verum
public type Runtime is ();

implement Runtime {
    public fn current_epoch() -> UInt32;
    public fn memory_usage() -> Int;
    public fn advance_epoch();
    public fn allocation_count() -> Int;
    public fn validate_all();
}
```

I metodi della facciata `Runtime` sono accessor segnaposto che segnalano `0`
(`current_epoch`, `memory_usage`, `allocation_count`) oppure eseguono chiamate no-op
(`advance_epoch`, `validate_all`).

Per la misurazione dei tempi basata su iterazioni, `core.runtime` fornisce `Bencher` (`new`, `iter`,
`ns_per_iter`, `elapsed`, `with_iterations`), l'helper `benchmark(name, f) -> BenchmarkResult`,
`BenchmarkResult` (`name`, `ns_per_iter`, `iterations`, `total_ns`)
e il contesto `Benchmark` (`new`, `run`, `report`).

`core.runtime` riesporta anche gli intrinsic di runtime a basso livello da
`core.intrinsics` per il collegamento di executor e supervisor: `global_allocator`,
`default_executor`, `default_io_driver`, `middleware_chain_empty`,
`single_thread_block_on`, `exec_with_recovery`, `spawn_supervised`,
`supervisor_log_escalation` e `supervisor_set_parent`.

## Supervisione — `runtime.supervisor` {#supervision-runtime-supervisor}

Supervisione in stile Erlang/OTP su task asincroni. Un supervisor possiede un
insieme di figli; ogni figlio ha una `ChildSpec` che dichiara come il
supervisor reagisce quando il figlio fallisce.

### Tipi principali {#key-types}

```verum
public type SupervisorId is (UInt64);
public type ChildId      is (UInt64);

public type SupervisionStrategy is
    | OneForOne          // riavvia solo il figlio fallito
    | OneForAll          // riavvia tutti i figli a qualsiasi fallimento
    | RestForOne;        // riavvia il figlio fallito e i suoi successori

// NON `RestartStrategy` — quel nome appartiene a un tipo diverso in
// `runtime.env`. Quello del supervisor ha il prefisso.
public type SupervisorRestartStrategy is
    | Permanent          // riavvia sempre
    | Transient          // riavvia solo su uscita anomala
    | Temporary;         // non riavviare mai

public type FailureReason is
    | NormalExit
    | ErrorExit(Text)
    | Panic(Text)
    | Timeout
    | Cancelled
    | Manual             // riavvio avviato dall'operatore
    | SupervisorShutdown;

public type ChildStatus is
    | Running | Starting | Restarting | Terminated | Failed | Stopped;

// Un tracciatore, non una coppia di impostazioni: i contatori sono atomici e vivono
// nel tipo, quindi un supervisor legge la finestra senza lock.
public type RestartIntensity is {
    max_restarts:    UInt16,
    window_ms:       UInt64,
    restart_count:   AtomicU16,
    window_start_ms: AtomicU64,
    last_restart_ms: AtomicU64,
};

// Nessuna factory `start`, nessuna lista `modules`, nessun `ty`, nessun `significant` —
// un figlio ha un nome e viene pianificato, e il lavoro viene affidato a
// `SupervisorHandle.supervise` anziché essere memorizzato nella specifica.
public type ChildSpec is {
    name:                Text,
    restart:             SupervisorRestartStrategy,
    shutdown_timeout_ms: UInt32,
    max_restarts:        UInt16,
    restart_window_secs: UInt32,
    priority:            UInt8,        // più alta avvia prima, arresta dopo
};

public type ShutdownStrategy is
    | Graceful { public timeout_ms: UInt32 }   // annulla, attendi, poi forza
    | Brutal   { public timeout_ms: UInt32 }   // forza dopo un timeout minimo
    | Infinite;                                // attendi per sempre
```

`ChildSpec.new(name)` fornisce Transient / 5000 ms / 10 riavvii per 60 s /
priorità 100; `ChildSpec.permanent(name)` differisce solo nella strategia di
riavvio. `ShutdownStrategy.graceful()` è 5000 ms e
`ShutdownStrategy.brutal()` è 100 ms.

`ChildSpec` e `SupervisorRestartStrategy` implementano `Clone`. La clonazione di una specifica
di figlio ne conserva nome, politica di riavvio, limiti, timeout e priorità. Una configurazione
può anche contenere e clonarne una specifica opzionale.

### Creazione di un supervisor {#creating-a-supervisor}

```verum
// La finestra risiede qui come due numeri semplici; `RestartIntensity` è il
// tracciatore di runtime che il supervisor costruisce a partire da essi. Non c'è
// `AutoShutdownStrategy`, e il nome è un `Text`, non un `Maybe<Text>`.
public type SupervisorConfig is {
    strategy:                  SupervisionStrategy,
    max_restarts:              UInt16,
    restart_window_secs:       UInt32,
    escalation:                EscalationPolicy,
    shutdown:                  ShutdownStrategy,
    enable_circuit_breaker:    Bool,
    circuit_breaker_threshold: UInt16,
    name:                      Text,
};

implement SupervisorConfig {
    public fn one_for_one(name: Text) -> Self;      // e le altre due
}

implement SupervisorHandle {
    public fn new(config: SupervisorConfig) -> Self;
    public fn root(config: SupervisorConfig) -> Self;
    public fn id(&self) -> SupervisorId;
    public fn name(&self) -> Text;
    public fn status(&self) -> SupervisorStatus;
    public fn set_parent(&self, parent: &SupervisorHandle) -> Result<(), SupervisorError>;

    public async fn supervise<F, T>(...) -> Result<ChildId, SupervisorError>;
    public async fn restart(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn terminate(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn shutdown(&self) -> Result<(), SupervisorError>;
}

public type SupervisorStatus is {
    id: SupervisorId, name: Text, strategy: SupervisionStrategy,
    child_count: Int, running_count: Int,
    total_restarts: UInt64, last_restart_ns: UInt64, is_running: Bool,
};

public type SupervisorError is
    | TooManyRestarts { public count: Int, public window_secs: UInt32 }
    | ChildNotFound(ChildId)
    | ShuttingDown
    | ShutdownTimedOut(ChildId)
    | SpawnFailed(Text)
    | ChannelClosed
    | InvalidSpec(Text)
    | NoParentSupervisor
    | Other(Text);
```

Passare una factory a `supervise` in modo che ogni riavvio crei una nuova future. Usare
`status()` per ispezionare il conteggio dei figli registrati e in esecuzione. Durante
`shutdown()`, il supervisor chiude la registrazione e arresta i propri figli in
ordine di priorità.

`set_parent(&parent)` mantiene un collegamento debole. Conservare un handle al padre per
tutto il tempo in cui deve ricevere le escalation. Il tentativo di collegare un supervisor
a se stesso o a uno dei propri discendenti restituisce `SupervisorError.InvalidSpec`
e preserva il padre esistente.

### Scorciatoie integrate {#built-in-shortcuts}

```verum
public fn root_supervisor() -> &SupervisorHandle;

public async fn spawn_supervised<F, T>(future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_permanent<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_temporary<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;
```

### Escalation {#escalation}

Quando un supervisor supera `RestartIntensity`, esegue l'escalation verso il proprio
supervisor padre secondo `EscalationPolicy`:

```verum
public type EscalationPolicy is
    | RestartSubtree         // riavvia ogni figlio di questo supervisor
    | EscalateToParent       // il ramo @default
    | Terminate              // arresta l'intero albero
    | LogAndIgnore;          // per i figli non critici

public type EscalationReason is
    | RestartLimitExceeded {
          child_id: ChildId, child_name: Text,
          max_restarts: UInt16, window_secs: UInt32,
          last_failure: FailureReason,
      }
    | SubSupervisorEscalation {
          supervisor_id: SupervisorId, reason: Heap<EscalationReason>,
      }
    | InternalFault { error: Text }
    | AllStrategiesExhausted;
```

`EscalateToParent` segue i collegamenti padre attivi finché non raggiunge un supervisor
con un'altra politica. Se anche l'ultimo supervisor nella catena usa
`EscalateToParent`, registra il fallimento e arresta i propri figli.
Il messaggio di escalation include il fallimento originario e gli ID dei
supervisor che lo hanno inoltrato.

## Ripristino — `runtime.recovery` {#recovery-runtime-recovery}

Cicli di retry, circuit breaker, backoff e jitter. Disponibile su
ogni profilo (incluso `no_async` — la forma sincrona usa gli
stessi tipi).

### Retry {#retry}

Ogni nome in questo modulo porta un prefisso `Recovery` — `BackoffStrategy`
e `RetryPolicy` senza prefisso non sono dichiarati. I ritardi sono in millisecondi,
non `Duration`, e non esiste alcun ramo Fibonacci.

```verum
public type RecoveryBackoffStrategy is
    | Fixed       { public delay_ms: UInt64 }
    | Linear      { public base_ms: UInt64, public increment_ms: UInt64, public max_ms: UInt64 }
    | Exponential { public base_ms: UInt64, public max_ms: UInt64, public multiplier: Int }
    | None;                                       // retry immediato

implement RecoveryBackoffStrategy {
    public fn calculate_delay_ms(&self, attempt: Int) -> UInt64;
    public fn exponential(base_ms: UInt64, max_ms: UInt64) -> Self;   // moltiplicatore 2
}

// Un tipo somma, non un tipo funzione.
public type RetryPredicate is
    | AllErrors
    | TransientOnly                    // timeout, connessione reimpostata
    | Custom(fn(&Text) -> Bool);

public type JitterConfig is
    | None
    | Proportional(UInt8)              // percentuale 0-100 del ritardo
    | Fixed(UInt64)                    // più o meno questo numero di ms
    | Full;                            // 0 .. ritardo

implement JitterConfig {
    public fn apply(&self, delay_ms: UInt64) -> UInt64;
}

// La configurazione e la politica sono due tipi distinti: la politica porta
// lo stato di esecuzione.
public type RuntimeRetryConfig is {
    public max_attempts: Int,
    public backoff:      RecoveryBackoffStrategy,
    public jitter:       JitterConfig,
    public retry_on:     RetryPredicate,
};

public type RecoveryRetryPolicy is {
    public config:          RuntimeRetryConfig,
    public current_attempt: Int,               // retry registrati; parte da zero
    public total_retries:   Int,
    public last_error:      Maybe<Text>,
};
```

La politica di retry assume l'ownership del messaggio passato a `record_retry(message)`.
Il messaggio più recente è disponibile in `last_error`. La chiamata a `reset()` lo cancella e
reimposta `current_attempt`. Il contatore cumulativo `total_retries` viene preservato.

### Circuit breaker {#circuit-breaker}

```verum
// Tre varianti nude — la scadenza e il conteggio dei tentativi sono stato sul
// breaker, non payload sulla variante di stato.
public type RecoveryCircuitState is
    | Closed                 // normale
    | Open                   // in rifiuto
    | HalfOpen;              // test di ripristino

public type RecoveryCircuitBreakerConfig is {
    public failure_threshold:  UInt16,
    public required_successes: UInt16,
    public timeout_ms:         UInt32,        // Open -> HalfOpen dopo questo intervallo
    public error_predicate:    ErrorPredicate,
};

public type RecoveryCircuitBreaker is { /* stato atomico */ };
public type CircuitBreakerStats is { /* contatori */ };
public type CircuitBreakerError<E> is
    | Open                     // il breaker ha rifiutato la chiamata; nessun errore interno
    | Failed(E);               // la chiamata è stata eseguita ed è fallita, portando E
```

`execute_with_retry` accetta una politica mutabile e una funzione senza argomenti. Ciascun
tentativo chiama tale funzione per creare una nuova future con `Output = Result<T, E>`.
`execute_with_circuit_breaker` accetta un breaker condiviso e lo stesso tipo di
funzione. Un breaker aperto restituisce `CircuitBreakerError.Open` prima di invocare
la funzione. Una chiamata fallita restituisce `CircuitBreakerError.Failed(error)`, anche
quando il predicato configurato esclude quell'errore dal contatore dei fallimenti.

Entrambi gli helper possono restituire un riferimento che la factory già detiene. Il
referente deve sopravvivere al risultato restituito. Una future può sospendersi e poi
restituire quel riferimento. Restituire un riferimento a un campo posseduto dalla
future temporanea lascerebbe il chiamante con un riferimento pendente, quindi il
compilatore rifiuta tale implementazione.

### Le varianti inline {#the-inline-variants}

`InlineCircuitBreaker` e `InlineRetryPolicy` sono memorizzati per valore per
evitare un'allocazione sull'heap nel percorso critico; `RecoveryCircuitBreaker` e
`RecoveryRetryPolicy` sopra descritti sono destinati allo stato a lunga durata condiviso tra
task. `RuntimeRecoveryStrategy` seleziona tra essi.

## Thread — `runtime.thread` {#threads-runtime-thread}

Thread a livello di sistema operativo. Disponibili solo sui profili dotati di threading
(`full`, `no_async`). Sospesi su `single_thread`, `no_heap`,
`embedded`. Il modulo dichiara
`@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`
come confine di piattaforma supportato; FreeBSD è escluso al confine del modulo
anziché ripiegare su un'implementazione host.

Su macOS, `ThreadId.current()` e `Thread.current_id()` restituiscono l'identificatore
del kernel Darwin per il thread chiamante. La cessione tramite yield preserva tale identità.
`Thread.available_parallelism()` segnala il numero di processori disponibili
per il processo. `Thread.sleep_ms(n)` e `Thread.sleep(duration)` sospendono il
thread chiamante. Una durata nulla o negativa ritorna immediatamente. Lo scheduling
può far sì che una sleep positiva duri più del richiesto.

Su macOS nativo, `Thread.builder().name("sum").spawn(calculate)` avvia un
thread joinabile. Se `calculate` restituisce `19 * 4 - 3`, il join dell'handle
restituisce `Result.Ok(73)`. La callback deve essere sincrona e non catturare alcun
valore. Una closure con una variabile locale catturata o una dimensione di stack rifiutata produce
`ThreadError.SpawnFailed` prima dell'esecuzione della callback. Usare `ThreadBuilder.spawn`
per gestire il fallimento di avvio. La funzione di comodità `Thread.spawn` va in panic in caso di fallimento.
Il builder ad alto livello restituisce `SpawnFailed` su Linux e Windows nativi.

Un handle può essere sottoposto a join una sola volta. Il suo identificatore diventa disponibile quando il worker
si avvia. Il join attende il worker e sposta il relativo risultato al chiamante.
Un panic nella callback produce `ThreadError.Panicked`. Un join nativo fallito
produce `ThreadError.JoinFailed`. L'eliminazione di un handle non sottoposto a join stacca il
worker. Il suo risultato viene rilasciato una volta terminato il worker.

L'interprete segnala un'operazione non supportata per `pthread_create`,
`pthread_join` e `pthread_detach`, incluse le dichiarazioni con un nome di collegamento
esterno esplicito. Rifiuta inoltre le syscall grezze Linux `clone` e `clone3`.

```verum
public type ThreadId is { public id: UInt64 };  // PartialEq, Eq, Hash, Clone, Copy, Debug, Display
public type Thread   is ();

public type affine ThreadJoinHandle<T> is { /* campi privati */ };
implement<T> ThreadJoinHandle<T> {
    public fn id(&self) -> ThreadId;
    public fn name(&self) -> Maybe<&Text>;
    public fn is_finished(&self) -> Bool;
    public fn join(mut self) -> Result<T, ThreadError>;
}

public type ThreadBuilder is {
    public name: Maybe<Text>,
    public stack_size: Maybe<Int>,
};

implement ThreadBuilder {
    public fn new() -> ThreadBuilder;
    public fn name(self, name: Text) -> ThreadBuilder;
    public fn stack_size(self, size: Int) -> ThreadBuilder;
    public fn spawn<T: Send>(self, f: fn() -> T)
        -> Result<ThreadJoinHandle<T>, ThreadError>;
}

implement Thread {
    public fn spawn<T: Send>(f: fn() -> T) -> ThreadJoinHandle<T>;
    public fn builder() -> ThreadBuilder;
    public fn current_id() -> ThreadId;
    public fn yield_now();
    public fn sleep(duration: Duration);
    public fn sleep_ms(ms: Int);
    public fn available_parallelism() -> Int;
    public fn park();
    public fn unpark(thread_id: ThreadId);
}

public type ThreadError is
    | SpawnFailed | JoinFailed | Panicked | InvalidName;

public type ThreadStackFrame is {
    public ip: UInt64,
    public symbol: Maybe<Text>,
    public file: Maybe<Text>,
    public line: Maybe<Int>,
    public column: Maybe<Int>,
};
```

`StackTrace.capture()` registra fino a 64 frame attivi sul thread chiamante,
partendo dalla chiamata più interna. L'interprete fornisce i nomi delle funzioni e le
posizioni sorgente disponibili. I suoi frame hanno un instruction pointer nullo.
I frame nativi su macOS contengono gli indirizzi di ritorno. I relativi campi simbolo e sorgente
sono vuoti. Altri target nativi possono restituire una traccia vuota.

Usare `trace.len()` o `trace.is_empty()` prima di indicizzare `trace.frames()`.
Ad esempio, `trace.frames()[0].ip` legge l'indirizzo di ritorno più interno su
macOS nativo. `StackTrace.empty()` costruisce una traccia vuota su ogni livello.

## Pool di worker bloccanti {#blocking-worker-pools}

Usare `ThreadPool` per lavoro bloccante con un argomento intero.
Usare una funzione libera o una closure senza valori catturati. L'invio verifica
il chiamabile anche quando arriva tramite un'altra funzione. Una callback che
cattura un valore o un riferimento viene rifiutata prima che il lavoro entri nella coda.

Un pool locale riutilizza i propri worker. Il pool a livello di processo si avvia al primo
invio. `pool.submit(func, arg)` è un metodo d'istanza mentre
`ThreadPool.global_submit(func, arg)` è un metodo **statico** su `ThreadPool`;
entrambi accettano `fn(Int) -> Int` e restituiscono un `PoolTaskHandle`, così i lavori possono essere
raccolti in qualsiasi ordine.

| Metodo | Specie | Firma |
|---|---|---|
| `ThreadPool.new` | Statico | `fn new(num_workers: Int) -> ThreadPool` (predefinito a `4` se `<= 0`) |
| `ThreadPool.submit` | Istanza | `fn submit(&self, func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.global_submit` | Statico | `fn global_submit(func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.dispatch` | Istanza | `fn dispatch(&self, func: fn(Int), arg: Int)` |
| `ThreadPool.global_dispatch` | Statico | `fn global_dispatch(func: fn(Int), arg: Int)` |
| `PoolTaskHandle.join` | Istanza | `fn join(&mut self) -> Int` (idempotente; le chiamate successive restituiscono `0`) |

```verum
mount core.runtime.pool.ThreadPool;

fn triple(x: Int) -> Int { x * 3 }

fn main() {
    let pool = ThreadPool.new(2);
    let mut first = pool.submit(triple, 15);
    let mut second = ThreadPool.global_submit(triple, 9);
    assert_eq(second.join(), 27);
    assert_eq(first.join(), 45);
}
```

L'interprete esegue i lavori inviati con `submit` e `global_submit` sul thread chiamante. Su Darwin, i worker nativi
eseguono la callback su thread del sistema operativo. Altri target nativi non
forniscono questo pool. Un conteggio positivo di worker seleziona la dimensione di un pool
locale. Passare zero o un conteggio negativo seleziona quattro worker.

Per un lavoro che pubblica il proprio completamento, usare `pool.dispatch(callback, arg)`
o `ThreadPool.global_dispatch(callback, arg)`. Entrambi accettano una `fn(Int)` e
restituiscono `Unit`. Le callback pubbliche del pool devono completarsi senza sospendersi.
Su Darwin, dispatch ritorna quando la coda accetta il lavoro. Una coda piena
attende capacità disponibile. L'interprete esegue una callback locale durante l'invio
e accoda le callback globali annidate per il turno successivo dello scheduler. La chiusura di un
pool locale ne drena i lavori accettati.

I worker asincroni dei database e i watcher del filesystem entrano attraverso
un'operazione separata dello scheduler. L'interprete accoda il worker prima di
eseguirne la prima istruzione e ne preserva i valori locali attraverso una yield.

L'eliminazione del pool locale esegue il join dei suoi worker. Un handle di completamento può sopravvivere a quel
pool. La sua prima chiamata a `join()` restituisce il risultato della callback, e le chiamate successive
restituiscono zero. L'eliminazione di un handle non raccolto attende il completamento e scarta
il risultato.

## Tempo — `runtime.time` {#time-runtime-time}

`runtime.time` è una riesportazione sottile delle dichiarazioni canoniche e collegate
in `core.intrinsics.runtime.time` — un'unica fonte di verità
per entrambi i livelli, mantenendo una sola definizione canonica anziché duplicare gli alberi di runtime. `Instant`,
`Duration` e i tipi di calendario risiedono in [`core.time`](/it/docs/stdlib/time), non qui.

```verum
public mount core.intrinsics.runtime.time.{
    monotonic_nanos,   // fn() -> UInt64 — nanosecondi monotoni
    realtime_secs,     // fn() -> Int64  — secondi Unix
    realtime_nanos,    // fn() -> UInt64 — nanosecondi Unix
    num_cpus,          // fn() -> Int    — conteggio delle CPU logiche
    sleep_ms,          // fn(ms: UInt64)
    sleep_ns,          // fn(ns: UInt64)
};
```

I mount dei consumatori preservano il target qualificato di ciascuna riesportazione.
`core-tests/runtime/time/` verifica `monotonic_nanos` e `num_cpus` attraverso
questo shim affinché raggiungano le implementazioni di runtime previste.

## Storage thread-local — `runtime.tls` {#thread-local-storage-runtime-tls}

`runtime.tls` è una riesportazione sottile di `core.intrinsics.runtime.tls` —
l'API grezza a slot su uno store dedicato `user_tls_slots` (opcode VBC
`TlsGet` `0xE9` / `TlsSet` `0xEA`, sotto-opcode `SyncExtended` `0xF3` `TlsSlot*`
`0x50–0x54`, e `PushContext` / `PopContext` `0xB3` / `0xB4`;
il sistema di contesti popola slot alti separati e non può entrare in collisione).

```verum
public mount core.intrinsics.runtime.tls.{
    tls_get_base,      // fn() -> *mut Byte
    tls_slot_get,      // fn(UInt8) -> *const Byte
    tls_slot_set,      // fn(UInt8, *const Byte)
    tls_slot_clear,    // fn(UInt8)
    tls_slot_has,      // fn(UInt8) -> Bool
    tls_frame_push,    // fn() -> *const Byte   — coppia bilanciata:
    tls_frame_pop,     // fn()                  — estrae il frame IN CIMA
    tls_read_ptr, tls_write_ptr,      // accesso grezzo tramite offset <T>
    tls_read_i32, tls_write_i32,
    tls_read_usize, tls_write_usize,
};
```

Si noti la disciplina dei frame: `tls_frame_pop()` non accetta ALCUN argomento — è
uno stack-pop bilanciato, non un ripristino indirizzato da token.

## Allocatori su stack / arena / pool — `runtime.stack_alloc` {#stack-arena-pool-allocators-runtime-stackalloc}

Allocatori a latenza deterministica su buffer fissi `[Byte; SIZE]`.
L'uso PRIMARIO è costituito dai profili `no_heap` / `embedded` (l'allocatore di
EmbeddedRuntime). Il modulo non è limitato da cfg; le sue implementazioni
autonome sono disponibili anche sul runtime
full (arene di richiesta, pool di connessioni). La superficie API effettiva:

```verum
public type StackAllocator<const SIZE: Int> is { /* buffer + bump top + watermark */ };
public type StackSavepoint is { public top: Int, public alloc_count: Int };
public type ArenaAllocator<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> is { /* a chunk */ };
public type PoolAllocator<const BLOCK_SIZE: Int, const BLOCK_COUNT: Int> is { /* freelist */ };
// Preset: TinyStackAllocator (1 KiB) / Small (4) / Medium (16) / Large (64)

implement<const SIZE: Int> StackAllocator<SIZE> {
    public fn new() -> Self;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn dealloc(&mut self, ptr: *mut Byte, layout: Layout);   // solo LIFO
    public fn save(&self) -> StackSavepoint;
    public fn restore(&mut self, savepoint: StackSavepoint);
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining(&self) -> Int;
    public fn watermark(&self) -> Int;
    public fn alloc_count(&self) -> Int;
    public fn reset(&mut self);       // conserva il watermark cumulativo
    public fn reset_all(&mut self);   // azzera anche il watermark
}
```

I tre allocatori implementano `core.mem.allocator.Alloc`. Le allocazioni su stack allineano l'indirizzo restituito all'interno del buffer di supporto. Un'arena passa a un chunk successivo quando la dimensione e l'allineamento richiesti non entrano in quello corrente. Un pool traccia i propri blocchi liberi separatamente dal loro contenuto, inclusi i blocchi più piccoli di una parola macchina. Una richiesta sovradimensionata o in condizioni di esaurimento preserva le allocazioni attive. La riallocazione preserva il prefisso inizializzato che rientra nella nuova dimensione.

Questo pool ha spazio per un solo blocco. La seconda allocazione segnala esaurimento, e il byte nel primo blocco resta leggibile finché non viene liberato.

```verum
mount core.runtime.stack_alloc.PoolAllocator;
mount core.mem.allocator.{Alloc, AllocError, Layout};

fn reserve_byte<A: Alloc>(store: &mut A) -> Result<*mut Byte, AllocError> {
    store.alloc(Layout.from_size_align(1, 1))
}

fn pooled_byte() -> Bool {
    let mut pool = PoolAllocator<4, 1>.new();
    let byte = match reserve_byte(&mut pool) {
        Result.Ok(ptr) => ptr,
        Result.Err(_) => return false,
    };
    unsafe { *byte = 37; }
    let full = pool.alloc_block() is Result.Err;
    let retained = unsafe { *byte } == 37;
    pool.free_block(byte);
    full && retained && pool.available() == 1
}
```

I tipi concreti e le chiamate attraverso `Alloc` funzionano nel VBC compilato da sorgente e salvato. Il caricamento di un metodo con generici const tramite l'archivio della libreria standard presenta una limitazione separata di ricerca dei metodi.

```verum
public type ArenaSavepoint is { chunk: Int, pos: Int, total: Int };

implement<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> ArenaAllocator<CHUNK_SIZE, MAX_CHUNKS> {
    public fn new() -> Self;
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining_in_chunk(&self) -> Int;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn reset(&mut self);
    public fn save(&self) -> ArenaSavepoint;
    public fn restore(&mut self, savepoint: ArenaSavepoint);
}
```

`ScopedStack<SIZE>` e `ScopedArena<CHUNK_SIZE, MAX_CHUNKS>` avvolgono un prestito
mutabile di uno `StackAllocator` o di un `ArenaAllocator` e ne ripristinano automaticamente
il savepoint su `Drop`. Gli alias di comodità includono `SmallArena` (4 KiB × 16),
`MediumArena` (16 KiB × 32) e `ConnectionPool` (`PoolAllocator<1024, 128>`).

L'applicazione dei profili in fase di compilazione — come il rifiuto di `Heap.new(v)` sotto
`no_heap` — non è implementata; vedere
[livelli di runtime → profili](/it/docs/architecture/runtime-tiers#axis-3-runtime-profiles).

## Bridge di contesto — `runtime.ctx_bridge` {#context-bridge-runtime-ctxbridge}

`core.runtime.ctx_bridge` collega `CtxGet`, `CtxProvide`, `CtxEnd` emessi da AOT
e i trampolini di spawn allo store canonico degli slot in `core.sys.common`
(slot TLS della piattaforma in AOT; `ContextStack` dell'interprete al Livello 0).

| Funzione | Firma | Comportamento |
|---|---|---|
| `env_ctx_get` | `fn env_ctx_get(slot_id: Int) -> Int` | Legge la parola grezza dello slot per `slot_id`, oppure `0` se non impostato o fuori intervallo. |
| `env_ctx_set` | `fn env_ctx_set(slot_id: Int, value: Int)` | Installa `value` nello slot `slot_id`; va in panic se `slot_id` è al di fuori di `0..CONTEXT_SLOT_COUNT`. |
| `env_ctx_end` | `fn env_ctx_end(slot_id: Int)` | Pulisce lo slot `slot_id` all'uscita dallo scope; va in panic se `slot_id` è al di fuori di `0..CONTEXT_SLOT_COUNT`. |
| `env_active_slot_count` | `fn env_active_slot_count() -> Int` | Conta gli slot di contesto attualmente popolati in `0..CONTEXT_SLOT_COUNT`. |
| `env_install_parent_contexts` | `fn env_install_parent_contexts(slots_ptr: Int, count: Int)` | Copia `count` voci impacchettate da 16 byte `(slot_id: Int64, value: Int64)` da un buffer di spawn del padre negli slot TLS del thread figlio, con guardie per null, conteggio negativo e overflow. |

## Code work-stealing e limitate — `runtime.task_queue` {#work-stealing-and-bounded-queues-runtime-taskqueue}

`core.runtime.task_queue` fornisce deque work-stealing generiche protette da
mutex e una coda FIFO MPMC limitata (distinta dalla `ChaseLevDeque` interna a
dimensione fissa dell'executor). I proprietari estraggono il proprio task più
recente (`pop_back`), mentre gli stealer reclamano il task più vecchio (`pop_front`).

| Tipo | Metodi chiave | Semantica |
|---|---|---|
| `StealResult<T>` | `Success(T) \| Empty \| Retry`; `is_success()`, `is_empty()`, `into_option() -> Maybe<T>` | Esito di un tentativo di steal non bloccante (`Retry` quando il lock della coda vittima è conteso). |
| `WorkDeque<T: Send>` | `new()`, `with_capacity(cap)`, `stealer() -> Stealer<T>`, `push(value)`, `pop() -> Maybe<T>`, `try_pop()`, `len()`, `is_empty()`, `capacity()` | Deque lato proprietario (`DEFAULT_CAPACITY = 256`, `MIN_CAPACITY = 16`, `MAX_CAPACITY = 1 << 24`). Implementa `Send` + `Sync` quando `T: Send`. |
| `Stealer<T: Send>` | `steal() -> StealResult<T>`, `steal_retry() -> Maybe<T>`, `steal_batch(&mut List<T>, max: Int) -> Int`, `len()`, `is_empty()`, `Clone` | Handle stealer clonabile. `steal()` salta i ring occupati con `Retry`; `steal_retry()` e `steal_batch()` attendono il lock. |
| `WorkStealingPool<T: Send>` | `new(worker_count)`, `deque(worker_id) -> &WorkDeque<T>`, `stealers_for(worker_id) -> &List<Stealer<T>>`, `try_steal(worker_id, start_index: &mut Int) -> Maybe<T>`, `total_tasks() -> Int` | Collezione di deque per worker con steal round-robin tra pari che fa avanzare `start_index` in caso di successo. |
| `BoundedQueue<T: Send>` | `new(capacity)`, `try_push(value) -> Result<(), T>`, `try_pop() -> Maybe<T>`, `len()`, `is_empty()`, `is_full()`, `capacity()` | Coda FIFO MPMC limitata (capacità arrotondata per eccesso a una potenza di due, minimo 2). Una coda piena restituisce `Result.Err(value)` senza scartare l'elemento. |

## Concorrenza tipizzata — `core.concurrency` {#typed-concurrency-core-concurrency}

Per modelli di concorrenza tipizzati di livello superiore oltre a `core.async` e
`core.sync`, vedere **[`core.concurrency`](/it/docs/stdlib/concurrency)**:

- `core.concurrency.process` — algebra dei processi Hoare-CSP e π-calcolo
  in cui i processi concorrenti si compongono su canali tipizzati.
- `core.concurrency.session` — protocolli di canale tipizzati a sessione di
  Honda-Vasconcelos-Kubo (`Send`, `Recv`, `End`) verificati a tempo di
  compilazione per prevenire errori di protocollo e deadlock.

Per l'esecuzione di processi figli del sistema operativo (`Command`, `Child`,
`ExitStatus`, `Stdio`), vedere **[`core.io`](/it/docs/stdlib/io)** (`core.io.process`).
Per il controllo del terminale e TTY, vedere **[`core.term`](/it/docs/stdlib/term)**.

## Vedere anche {#see-also}

- **[architettura → ambiente di esecuzione](/it/docs/architecture/execution-environment)**
  — il layout completo θ+ e il ciclo di vita.
- **[architettura → livelli di runtime](/it/docs/architecture/runtime-tiers)**
  — modalità di esecuzione, livelli di sicurezza CBGR e i sei profili di runtime.
- **[stdlib → async](/it/docs/stdlib/async)** — `Future`, `Task`,
  `nursery`, `spawn_with`, canali, stream.
- **[stdlib → concorrenza](/it/docs/stdlib/concurrency)** — algebra dei processi
  in π-calcolo e protocolli tipizzati a sessione.
- **[stdlib → io](/it/docs/stdlib/io)** — file, stream e processi figli (`core.io.process`).
- **[stdlib → sync](/it/docs/stdlib/sync)** — mutex, rwlock,
  atomici, barriere.
- **[stdlib → term](/it/docs/stdlib/term)** — stile del terminale, layout e primitive TTY.
- **[linguaggio → asincronia e concorrenza](/it/docs/language/async-concurrency)**
  — i costrutti del linguaggio rivolti all'utente.
- **[linguaggio → gestione degli errori](/it/docs/language/error-handling)** —
  `throws`, `try`, `recover`, `defer`, `errdefer`.
