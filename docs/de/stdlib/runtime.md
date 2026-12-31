---
sidebar_position: 3
title: runtime
description: "core.runtime — die Verum-Laufzeitumgebung (ExecutionEnv, Executor, Supervision, Thread-Pool, Recovery, Timer, TLS), dokumentiert anhand der Implementierung in core/runtime."
status: partial
status_detail: "Der Supervisor-Zugriff im Interpreter funktioniert; die native Verwendung entliehener Ergebnisse über Lazy-Initialization-Accessoren kann fehlschlagen. Die Lebensdauer von Mutex-Guards und die allgemeine native Ressourcenbereinigung sind weiterhin unvollständig. Konsultieren Sie die API- und Submodul-Einschränkungen unten."
status_defects:
  - area: "Native Threads im Interpreter"
    summary: "pthread-Erstellung, join und detach lehnen explizit ab. Der Interpreter bietet keine isolierte nebenläufige Ausführung nativer Thread-Callbacks."
  - area: "Thread-Pool"
    summary: "Das Einreichen von Arbeit und das Abwarten (join) von Ganzzahlergebnissen über PoolTaskHandle.join laufen unter dem Interpreter; generische typisierte Rückgabewerte übergeben Ergebnisse weiterhin über einen Channel."
  - area: "Kontext-Brücke"
    summary: "Kontext-Slots lesen und schreiben aus einem einzelnen Task heraus korrekt. Das parallele Schreiben zweier Tasks in denselben Slot ist nicht kohärent; beschränken Sie einen Kontext auf den Task, der ihn bereitgestellt hat."
  - area: "Stack-Allokation"
    summary: "Die Allokatoren sind eigenständig und verfügbar, aber eine Methode auf einem durch ein Const-Generic parametrisierten implement-Block wird nicht aufgelöst, was den Großteil der ergonomischen Oberfläche betrifft. Rufen Sie die freien Funktionen direkt auf."
  - area: "Text"
    summary: "Ein Unicode-Groß-/Kleinschreibungs-Kategorienpaar wird falsch klassifiziert. Alles Übrige in der Laufzeit-Textoberfläche ist korrekt."
  - area: "Asynchrone Operationen"
    summary: "Das Messen der verstrichenen Zeit über ein sleep hinweg ist unter dem Interpreter unzuverlässig. Lesen Sie stattdessen die Uhr auf beiden Seiten direkt aus."
locale: "de"
canonicalId: "stdlib/runtime"
canonicalSha256: "899124d6f7685b80"
slug: "/de/docs/stdlib/runtime"
---

# `core.runtime` {#core-runtime}

> **Statuslegende.** Siehe [Status-Badge-System der Standardbibliothek](/de/docs/stdlib/overview#stdlib-status-badge-system).

Das Runtime-Modul ist der einzige Ort, an dem die Sprache auf das
Betriebssystem trifft. Alles, worunter ein `sys.*`-Aufruf liegt — Scheduling,
Futures, Threads, Timer, Speicher-Arenas, TLS, Retry-Schleifen — lebt hier.
`core/runtime/` definiert fünf Laufzeitprofile (`full`, `single_thread`,
`no_async`, `no_heap`, `embedded`) neben dem minimalen Profil `none`
(`core/sys/no_runtime.vr`) in der Sechs-Profil-Taxonomie; jedes Profil setzt
eine kompatible Implementierung der unten stehenden Schnittstellen ein. Siehe
[Laufzeitstufen → Profile](/de/docs/architecture/runtime-tiers#axis-3-runtime-profiles),
um das passende Profil auszuwählen.

Alles hier Dokumentierte entspricht den `.vr`-Quellen in `core/runtime/`.
Einträge mit *(Protokoll)* sind typisierte Schnittstellen, die von mehreren
Profilen implementiert werden; Einträge mit *(Record)* sind konkrete Typen.

## Eine Runtime-Oberfläche wählen {#choosing-a-runtime-surface}

| Ziel | Submodul | Wichtige Typen & Einstiegspunkte |
|---|---|---|
| Speicher-, Capability-, Recovery- und Nebenläufigkeitssäulen pro Task mitführen | `core.runtime.env` | `ExecutionEnv.new()`, `root.fork()`, `MemoryContext`, `CapabilityContext` |
| Ein Ziel-Laufzeitprofil auswählen (`full`, `single_thread`, `no_async`, `embedded`) | `core.runtime.config` | `RuntimeConfig`, `RuntimeInitError`, `RuntimeIoDriver`, `IoOp` |
| Neustartfähige Kind-Tasks & Bäume überwachen | `core.runtime.supervisor` | `Supervisor`, `SupervisorHandle`, `ChildSpec`, `RestartStrategy` |
| Vorübergehende Fehler wiederholen oder kaskadierende Fehler unterbrechen | `core.runtime.recovery` | `RecoveryRetryPolicy`, `RecoveryBackoffStrategy`, `RecoveryCircuitBreaker` |
| Blockierende Arbeit an begrenzte Worker-Threads auslagern | `core.runtime.pool`, `core.runtime.task_queue` | `ThreadPool`, `PoolTaskHandle`, `WorkDeque`, `BoundedQueue` |
| OS-Threads direkt starten oder inspizieren | `core.runtime.thread` | `Thread`, `ThreadBuilder`, `ThreadId`, `StackTrace` |
| Festpuffer- / Heap-freie Allokationsarenen | `core.runtime.stack_alloc` | `StackAllocator`, `ArenaAllocator`, `PoolAllocator` |

## Schnellstart {#quick-start}

Prüfen Sie CBGR-Ausführungsstufen-Verträge und die Identität des Root-Tasks über `core.runtime.env`:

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

## Submodul-Statusübersicht {#submodule-status-overview}

Die folgende Tabelle fasst den Konformitätsstatus der Submodule unter
`core-tests/runtime/` zusammen (Ring 3, wobei `runtime.thread` und `runtime.pool`
die zugrunde liegenden OS-Thread- und Worker-Pool-Primitive für `core.async` bereitstellen):

| Modul | Status | Konformitätssuite & Hinweise |
|---|---|---|
| `runtime.env` | `partial` | [`core-tests/runtime/env`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/env) — `ExecutionEnv`, `CapabilityContext`, `RecoveryContext` |
| `runtime.cbgr` | `partial` | [`core-tests/runtime/cbgr`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/cbgr) — kanonischer Re-Export der CBGR-Laufzeitoberfläche |
| `runtime.sync` | `partial` | [`core-tests/runtime/sync`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/sync) — schlanker Re-Export von `spin_loop_hint` (aus `core.intrinsics.runtime.sync`) |
| `runtime.syscall` | `partial` | [`core-tests/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/syscall) — schlanker kanonischer Re-Export roher Syscall-Intrinsics |
| `runtime.time` | `partial` | [`core-tests/runtime/time`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/time) — schlanker Re-Export von `core.intrinsics.runtime.time` |
| `runtime.tls` | `partial` | [`core-tests/runtime/tls`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/tls) — Re-Exporte thread-lokaler Slots |
| `runtime.text` | `partial` | [`core-tests/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/text) — Intrinsics für Text-Parsing, Formatierung, UTF-8-Kodierung und Zeichenklassifizierung |
| `runtime.async_ops` | `partial` | [`core-tests/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/async_ops) — verstrichene Zeit über ein Sleep ist unter dem Interpreter unzuverlässig |
| `runtime.ctx_bridge` | `partial` | [`core-tests/runtime/ctx_bridge`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/ctx_bridge) — aktive Interpreter- und native Tests bestehen; parallele Schreibzugriffe auf denselben Kontext-Slot werden weiterhin verfolgt |
| `runtime.pool` | `partial` | [`core-tests/runtime/pool`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/pool) — Submit und Join laufen; `ThreadPool` akzeptiert `fn(Int) -> Int`- / `fn(Int)`-Callbacks |
| `runtime.thread` | `partial` | [`core-tests/runtime/thread`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/thread) — begrenzt auf `@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`; native macOS-Threads unterstützen Spawn/Join/Detach, während der Interpreter native Thread-Erstellung ablehnt |
| `runtime.config` | `partial` | [`core-tests/runtime/config`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/config) — Profilkonfiguration (`RuntimeConfig`, `IoOp`); zwei Display-Pfade unvollständig |
| `runtime.stack_alloc` | `unverified` | [`core-tests/runtime/stack_alloc`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/stack_alloc) — Stack-, Arena- und Pool-Allokatoren laufen in quellkompiliertem und gespeichertem VBC (Verum Bytecode); die Archivsuche für Const-Generic-Methoden hat eine separate Einschränkung |
| `runtime.recovery` | `partial` | [`core-tests/runtime/recovery`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/recovery) — Retry-Richtlinien und Circuit Breaker; fremde `Drop`-Implementierung auf einem Scope-Guard wird nicht ausgeführt |
| `runtime.spawn` | `partial` | [`core-tests/runtime/spawn`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/spawn) — konfigurierte losgelöste Tasks erfordern Scheduler-Unterstützung für ihre Optionen |
| `runtime.task_queue` | `partial` | [`core-tests/runtime/task_queue`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/task_queue) — generische Queues verwenden einen Mutex pro Ring; native Nebenläufigkeit bedarf separater Validierung |
| `runtime.supervisor` | `partial` | [`core-tests/runtime/supervisor`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/supervisor) — Interpreter-Zugriff auf den Root-Supervisor besteht; nativer entliehener Root-Supervisor-Zugriff kann fehlschlagen |
| `runtime.mod` | `partial` | [`core-tests/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/mod) — synchrone Scopes stellen den Thread-Local-Zustand im Interpreter wieder her; nativer Callback-Eintritt hat eine Eigentümerschafts-Einschränkung |

Die Backend-Abdeckung muss separat validiert werden. Erfolgreiche
Interpreter-Prüfungen begründen noch keine Korrektheit bei nativ
zurückgegebenen Referenzen oder Ressourcen-Lebensdauern.

**Bekannte Einschränkungen:** Wiederholter Zugriff auf den Root-Supervisor
funktioniert unter dem Interpreter. Bei nativer Ausführung erzeugt die
Lazy-Initialisierung den erwarteten Wert einmal, aber die Verwendung des
entliehenen Ergebnisses über die von `root_supervisor()` genutzte
Accessor-Kette kann fehlschlagen. Eine erfolgreiche Initialisierung allein
garantiert noch keinen sicheren Zugriff auf die zurückgegebene Referenz.

Die Lebensdauer von Mutex-Guards bleibt ebenfalls unvollständig: Eine
Interpreter-Prüfung kann den Mutex als entsperrt melden, während der Guard noch
im Gültigkeitsbereich ist. Allgemeine native Destruktion besessener Ressourcen
und Lock-Guard-Bereinigung bleiben unvollständig. Siehe
[Mutex-Einschränkungen](./sync.md#mutex) und
[Ressourcen-Lebensdauer](/de/docs/language/references#resource-lifetime).

## Modulübersicht {#module-map}

| Submodul | Inhalt |
|---|---|
| `runtime.env` | **`ExecutionEnv` (θ+)** — Speicher / Capabilities / Recovery / Nebenläufigkeit. |
| `runtime.config` | `RuntimeConfig`-Protokoll und profilspezifische Implementierungen. |
| `runtime.executor` | `RuntimeExecutor`-Protokoll und `NoopExecutor`. |
| `runtime.supervisor` | Supervision-Baum — `Supervisor`, `SupervisorHandle`, `ChildSpec`, Neustartstrategien. |
| `runtime.recovery` | Retry-Schleifen, Circuit Breaker, Backoff und Jitter. |
| `runtime.pool` | Blockierende Jobs, begrenzte Worker-Queues und Ergebnis-Handles (`ThreadPool`, `PoolTaskHandle`). |
| `runtime.thread` | Betriebssystem-Threads (`Thread`, `ThreadBuilder`, `ThreadJoinHandle<T>`, `StackTrace`). |
| `runtime.time` | Re-exportiert `monotonic_nanos`, `realtime_secs`, `realtime_nanos`, `num_cpus`, `sleep_ms`, `sleep_ns`. |
| `runtime.tls` | Primitiv für Thread-Local-Storage. |
| `runtime.stack_alloc` | Festpuffer-Allokatoren `StackAllocator`, `ArenaAllocator` und `PoolAllocator`. |
| `runtime.task_queue` | Work-Stealing- und begrenzte Warteschlangen (`WorkDeque`, `Stealer`, `StealResult`, `WorkStealingPool`, `BoundedQueue`). |
| `runtime.syscall` | Plattform-`sys.*`-Intrinsic-Importe. |
| `runtime.sync` | Schlanker Re-Export ausschließlich von `spin_loop_hint` (aus `core.intrinsics.runtime.sync`). |
| `runtime.cbgr` | CBGR-Laufzeit-Anbindung (Capability-basierte Generationenreferenzen): Generationen-/Epochen-Tracker. |
| `runtime.ctx_bridge` | Brücke zwischen Slot-basiertem Kontextzugriff und der `using [...]`-Klausel der Sprache. |
| `runtime.text` | Re-exportiert Laufzeit-Text-Intrinsics. |
| `runtime.async_ops` | Implementierung von `await` / `select` auf Opcode-Ebene. |
| `runtime.spawn` | Scoped-Umgebungsoptionen und typisierte Übergabe an den aktiven Async-Executor. |

## Ausführungsumgebung — `runtime.env` {#execution-environment-runtime-env}

`ExecutionEnv.new()` erstellt eine eigenständige Wurzel ohne angehängten
Allokator, Executor oder I/O-Treiber; `root.fork()` erzeugt ein Kind mit neuer
ID, eigenem Generationen-Tracker, eigener Circuit-Breaker-Tabelle und neuem
Defer-Stack, während Capability-Bindungen, Retry-Richtlinien und konfigurierte
Laufzeitdienste geerbt werden. Seine vier Säulen sind `MemoryContext` (mit `ExecutionTier`),
`CapabilityContext`, `RecoveryContext` und `ConcurrencyContext`
(mit `EnvIsolationLevel` und `RuntimeRestartPolicy`). `ExecutionEnv` bietet `id()`, `parent_id()`,
`age_nanos()`, `memory()` / `memory_mut()`, `capabilities()` /
`capabilities_mut()`, `error_recovery()` / `error_recovery_mut()`,
`concurrency()` / `concurrency_mut()` sowie `cleanup()` (automatisch aufgerufen
durch `Drop`).

Um eine Umgebung auf eine synchrone Operation einzugrenzen, rufen Sie
`core.runtime.run(operation: fn(&mut ExecutionEnv)) -> Result<(), RuntimeScopeError>`
auf oder implementieren Sie das Protokoll `RuntimeOperation`
(`fn apply(self, env: &mut ExecutionEnv)`) und übergeben Sie den Wert an
`run_operation`. Der Eintritt in den Scope legt einen thread-lokalen
Kontext-Frame auf den Stack und speichert dessen Token in `RUNTIME_SCOPE_SLOT`
(Slot `12_u8`), sodass `core.runtime.is_initialized()` meldet, ob sich der
aufrufende Thread in einem aktiven Laufzeit-Scope befindet; die Umgebung selbst
wird explizit als `&mut ExecutionEnv` an den Callback übergeben und nicht über
einen globalen Umgebungszugriff abgerufen. Verschachtelte
Aufrufe legen unabhängige Frames an und erhalten eigene Umgebungen; das
Verwerfen des internen affinen `RuntimeFrame`-Guards entfernt den Frame im
Interpreter sowohl bei normaler Rückkehr als auch beim Unwind. Initialisierungs-
und Kontext-Frame-Fehler geben `RuntimeScopeError` zurück
(`Initialization(RuntimeInitError) | Context(SysContextError)`). Ein nativer
Callback-Eintritt kann beim Kopieren eines besessenen Wertes fehlschlagen.

Ein `CapabilityLoan<T>` (`CapabilityLoan.new(&value)`) hält eine typisierte
Ausleihe, die `CapabilityBinding.from(&loan)` in den nummerierten `slots`- oder
dynamischen `dynamic_ctx`-Tabellen von `CapabilityContext` ablegt. Halten Sie
sowohl den Wert als auch den Loan-Holder für jede Umgebung am Leben, die sie
ausleiht. Dieses Beispiel überschreibt eine Quote in einem Kind und liest beide
Quoten zurück. Die geprüfte Suche läuft im Interpreter; die native Kompilierung
stoppt beim dynamischen Typtest.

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

`RecoveryContext` bettet Task-lokalen Fehlertoleranz-Zustand inline ein, um
Heap-Allokationen auf dem Hot-Path zu vermeiden:

- **Circuit Breaker (`EnvCircuitBreakers`):** acht 64-Byte-Inline-Slots
  `EnvInlineCircuitBreaker` speichern Dienste mit Namen bis zu 24 UTF-8-Bytes
  und Richtliniengrenzen `failures_to_open <= 65535`, `trial_limit <= 65535`
  sowie `cooldown_ms <= 4294967295`. Größere Richtlinien, längere Namen und
  weitere Einträge ab dem neunten laufen in eine besessene Heap-Map über
  (`overflow: Maybe<Map<Text, CircuitBreaker>>`); die erneute Registrierung
  eines Inline-Dienstes mit Parametern außerhalb der kompakten Grenzen entfernt
  seinen Inline-Slot und migriert ihn nach `overflow`. Dienste werden über
  `register_circuit_breaker(name, config)` registriert und über
  `get_circuit_breaker(&name)` abgefragt.
- **Retry-Richtlinien und Defers:** vier 32-Byte-Inline-Slots
  `EnvInlineRetryPolicy` mit optionalem
  `retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>` sowie ein
  LIFO-`defer_stack`, der über `push_defer` / `run_defers` gesteuert wird
  (automatisch ausgeführt durch `ExecutionEnv.cleanup` beim `Drop`).

`SupervisorSpawnConfig.with_context(&holder)` (ebenfalls über
`SpawnConfigBuilder` mit einem Task-`PriorityLevel` konstruierbar) liefert dieselbe Art von Bindung
an `apply_to_env(parent.fork())`. Losgelöstes `spawn_with` akzeptiert ein
`Send`-Future mit einem `Send`-Ausgabetyp und gibt ein `Result` zurück. Sein
Erfolgswert ist das typisierte Join-Handle des aktiven Executors. Jeder Fehler
besitzt das Eingabe-Future. `NoActiveExecutor` meldet einen fehlenden Executor,
`ScopedEnvironment` eine explizit aktive entliehene Umgebung und
`UnsupportedConfiguration` eine Überschreibung, die der Executor nicht über
Polls hinweg beibehalten kann. Siehe
[Umgebungsfelder und Fork-Semantik](/de/docs/architecture/execution-environment).

## Laufzeitkonfiguration {#runtime-configuration}

`with_runtime<R, F>(operation)` initialisiert das Profil `R: RuntimeConfig`,
betritt einen `RUNTIME_SCOPE_SLOT`-Frame, erstellt ein `ExecutionEnv` mit
entliehenen Handles auf den Allokator des Profils (sowie Executor und
I/O-Treiber bei aktiven `async`- / `io`-Features) und verleiht
`(&R, &mut ExecutionEnv)` an den synchronen Callback. Ein interner affiner
`RuntimeOwner<R>`-Guard stellt sicher, dass `profile.shutdown()` im Interpreter
nach Abschluss des Callbacks und der Umgebung genau einmal läuft, sowohl bei
normaler Rückkehr als auch beim Unwind. `run` und `run_operation` erstellen
einen Scope ohne Initialisierung eines benutzerdefinierten Profils.

Host-Profile (`FullRuntime`, `SingleThreadRuntime`, `SyncRuntime`) hinterlegen
ihren `RuntimeAllocator` mit `TieredAllocator` oder `SimpleAllocator` (unter
macOS kombiniert mit thread-lokalem `ProfileTls`-Lease-Tracking);
`EmbeddedRuntime` verwendet einen Inline-`StackAllocator<4096>` mit
`NoopExecutor` und `NoopDriver`.

`core.runtime.config.RuntimeConfig` ordnet jedem Profil einen Allokator, einen
Executor und einen I/O-Treiber zu. Jeder Executor besitzt einen Lebenszyklus.
Code, der über `RuntimeExecutor` generisch ist, kann dessen Task-Anzahl
abfragen und ihn herunterfahren. Beispielsweise hat das synchrone Profil keine
geplante asynchrone Arbeit.

Ein Profil verleiht seine eigenen Dienste über `allocator_ref()`,
`executor_handle()` und `io_driver_ref()`. Binden Sie `RuntimeConfig` über
`mount` ein, um sie aufzurufen. Diese Methoden sind in jedem Profil Teil des
Protokolls, selbst wenn die Anwendung keine Paket-Features aktiviert.
Benutzerdefinierte Profile implementieren alle drei Accessoren. Synchrone
Profile können `NoopExecutor` zurückgeben und Embedded-Profile können
`NoopDriver` zurückgeben. Der konkrete Dienst bestimmt, welche Operationen
funktionieren.

Um eine Anfrage vorzubereiten, binden Sie `IoOp` aus `core.runtime.config` ein (Treiber
implementieren `RuntimeIoDriver`, liefern `IoCompletion` und melden Fehler über
`RuntimeIoError`).
Jede Variante legt die zu ihrer Konstruktion benötigten Felder offen. `Read`
und `Write` nehmen einen Deskriptor, einen entliehenen Puffer und einen Offset.
`Connect` nimmt einen Deskriptor und eine entliehene Socket-Adresse. `Accept`
und `Close` nehmen einen Deskriptor. Das Konstruieren einer Anfrage führt
noch keine I/O aus.

Der Treiber des `full`-Profils führt die Operation während `submit` aus und
kann den Aufrufer blockieren. Eine erfolgreiche Einreichung gibt ein opakes
`IoHandle` zurück. Übergeben Sie es an `wait` auf demselben Treiber, um das
Ergebnis einmalig zu konsumieren. Eine Operation kann fehlschlagen, selbst wenn
die Einreichung erfolgreich war.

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

### Auswahl eines Laufzeitprofils {#choosing-a-runtime-profile}

Die Standardkonfiguration für macOS und Linux auf x86-64 oder ARM64 sowie
Windows auf x86-64 aktiviert `runtime = "full"`. Eine explizite
Laufzeiteinstellung ersetzt diesen Standard. Das zur Vorbereitung einer
Bibliothek verwendete Profil bestimmt, welche Deklarationen ihr Archiv enthält.
Ein reduziertes Archiv kann `FullRuntime` nicht für eine Anwendung
bereitstellen, die es anfordert.

Die Profile `full` und `single_thread` stellen `core.runtime.task_queue` bereit.
Ein `WorkDeque`-Eigentümer entnimmt den neuesten Task. Ein Stealer nimmt den
ältesten. Ein belegter Ring liefert `StealResult.Retry` an `steal()`.
Operationen, die auf den Ring-Mutex warten, umfassen `push`, `pop`, `try_pop`
und `steal_retry`. Der Executor verwendet eine separate Queue für geplante
Tasks.

Der Plattform-I/O-Treiber in `full`, `single_thread` und `no_async` führt die
Operation während `submit` aus. Die Einreichung kann blockieren. Der Treiber
reiht das Ergebnis in die Warteschlange ein und gibt den entliehenen Puffer des
Aufrufers vor der Rückkehr frei. Lese- und Schreibvorgänge können teilweise
abgeschlossen werden, mit höchstens 4096 Bytes pro Einreichung. Konsumieren Sie
jedes Ergebnis einmalig mit `wait(handle)` oder `poll`. Ein fehlendes Handle
liefert `WouldBlock`, solange der Treiber geöffnet ist.

`FullRuntime` und `SingleThreadRuntime` verwenden `ProfileExecutor`. Dessen
`AsyncExecutor`-Vertrag fügt zwei Operationen hinzu. `block_on(future)` gibt
den assoziierten `Output` des konkreten Futures zurück. `spawn(future)` gibt ein
`JoinHandle<F.Output>` zurück und erfordert, dass sowohl das Future als auch
sein Ausgabetyp `Send` erfüllen. Code, der eine der beiden Operationen benötigt,
kann eine `AsyncExecutor`-Schranke deklarieren.

## Konfiguration asynchroner Worker {#configuring-asynchronous-workers}

`AsyncRuntimeConfig.worker_threads(count)` überschreibt die Worker-Anzahl des
Profils. Null belässt das Polling auf dem aufrufenden Thread. Ein positiver
Wert fordert entsprechend viele Worker an. Ein negativer Wert gibt einen Fehler
zurück.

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

Übergeben Sie die validierte Konfiguration an `AsyncRuntime.with_config`. Das
`full`-Profil fordert die Anzahl logischer CPUs des Hosts an. Das
`single_thread`-Profil setzt die Anzahl auf null und deaktiviert Work Stealing.

## Laufzeitmetriken und Benchmarking — `runtime.mod` {#runtime-metrics-and-benchmarking-runtime-mod}

`core.runtime` definiert außerdem die leichtgewichtige Metrikfassade `Runtime`
sowie das eingebaute Benchmark-Harness für `@bench`-Funktionen:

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

Die Methoden der `Runtime`-Fassade sind Platzhalterzugriffe, die `0` melden
(`current_epoch`, `memory_usage`, `allocation_count`) oder ohne Wirkung
zurückkehren (`advance_epoch`, `validate_all`).

Für iterationsbasierte Zeitmessungen stellt `core.runtime` den Typ `Bencher`
(`new`, `iter`, `ns_per_iter`, `elapsed`, `with_iterations`), den Helfer
`benchmark(name, f) -> BenchmarkResult`, `BenchmarkResult` (`name`,
`ns_per_iter`, `iterations`, `total_ns`) sowie den Kontext `Benchmark` (`new`,
`run`, `report`) bereit.

`core.runtime` re-exportiert außerdem Low-Level-Laufzeit-Intrinsics aus
`core.intrinsics` für die Executor- und Supervisor-Verdrahtung: `global_allocator`,
`default_executor`, `default_io_driver`, `middleware_chain_empty`,
`single_thread_block_on`, `exec_with_recovery`, `spawn_supervised`,
`supervisor_log_escalation` und `supervisor_set_parent`.

## Supervision — `runtime.supervisor` {#supervision-runtime-supervisor}

Supervision im Erlang/OTP-Stil über asynchrone Tasks. Ein Supervisor besitzt
eine Menge von Kindern; jedes Kind hat eine `ChildSpec`, die festlegt, wie
der Supervisor reagiert, wenn das Kind fehlschlägt.

### Zentrale Typen {#key-types}

```verum
public type SupervisorId is (UInt64);
public type ChildId      is (UInt64);

public type SupervisionStrategy is
    | OneForOne          // nur das fehlgeschlagene Kind neu starten
    | OneForAll          // bei jedem Fehlschlag alle Kinder neu starten
    | RestForOne;        // das fehlgeschlagene Kind und seine Nachfolger neu starten

// NICHT `RestartStrategy` — dieser Name gehört zu einem anderen Typ in
// `runtime.env`. Der des Supervisors trägt das Präfix.
public type SupervisorRestartStrategy is
    | Permanent          // immer neu starten
    | Transient          // nur bei abnormalem Beenden neu starten
    | Temporary;         // niemals neu starten

public type FailureReason is
    | NormalExit
    | ErrorExit(Text)
    | Panic(Text)
    | Timeout
    | Cancelled
    | Manual             // vom Operator ausgelöster Neustart
    | SupervisorShutdown;

public type ChildStatus is
    | Running | Starting | Restarting | Terminated | Failed | Stopped;

// Ein Tracker, kein Einstellungspaar: die Zähler sind atomar und leben
// im Typ, sodass ein Supervisor das Zeitfenster ohne Lock liest.
public type RestartIntensity is {
    max_restarts:    UInt16,
    window_ms:       UInt64,
    restart_count:   AtomicU16,
    window_start_ms: AtomicU64,
    last_restart_ms: AtomicU64,
};

// Keine `start`-Factory, keine `modules`-Liste, kein `ty`, kein `significant` —
// ein Kind wird benannt und eingeplant, und die Arbeit wird an
// `SupervisorHandle.supervise` übergeben, statt in der Spec gespeichert zu werden.
public type ChildSpec is {
    name:                Text,
    restart:             SupervisorRestartStrategy,
    shutdown_timeout_ms: UInt32,
    max_restarts:        UInt16,
    restart_window_secs: UInt32,
    priority:            UInt8,        // höher startet früher, stoppt später
};

public type ShutdownStrategy is
    | Graceful { public timeout_ms: UInt32 }   // abbrechen, warten, dann erzwingen
    | Brutal   { public timeout_ms: UInt32 }   // nach minimalem Timeout erzwingen
    | Infinite;                                // unbegrenzt warten
```

`ChildSpec.new(name)` ergibt Transient / 5000 ms / 10 Neustarts pro 60 s /
Priorität 100; `ChildSpec.permanent(name)` unterscheidet sich nur in der
Neustartstrategie. `ShutdownStrategy.graceful()` beträgt 5000 ms und
`ShutdownStrategy.brutal()` 100 ms.

`ChildSpec` und `SupervisorRestartStrategy` implementieren `Clone`. Das
Klonen einer Kind-Spezifikation bewahrt Name, Neustartrichtlinie, Limits,
Timeout und Priorität. Eine Konfiguration kann außerdem eine optionale
Kind-Spezifikation halten und klonen.

### Einen Supervisor erstellen {#creating-a-supervisor}

```verum
// Das Zeitfenster steht hier als zwei einfache Zahlen; `RestartIntensity` ist
// der Laufzeit-Tracker, den der Supervisor daraus aufbaut. Es gibt keine
// `AutoShutdownStrategy`, und der Name ist ein `Text`, kein `Maybe<Text>`.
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
    public fn one_for_one(name: Text) -> Self;      // sowie die anderen beiden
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

Übergeben Sie eine Factory an `supervise`, damit jeder Neustart ein frisches
Future erzeugt. Verwenden Sie `status()`, um die Anzahl registrierter und
laufender Kinder abzufragen. Während `shutdown()` schließt der Supervisor die
Registrierung und stoppt seine Kinder in Prioritätsreihenfolge.

`set_parent(&parent)` hält eine schwache Verknüpfung (Weak Link). Halten Sie
ein Handle auf den Eltern-Supervisor so lange am Leben, wie er Eskalationen
empfangen soll. Der Versuch, einen Supervisor mit sich selbst oder einem
seiner Nachkommen zu verknüpfen, gibt `SupervisorError.InvalidSpec` zurück
und behält den bestehenden Eltern-Supervisor bei.

### Eingebaute Kurzformen {#built-in-shortcuts}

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

### Eskalation {#escalation}

Überschreitet ein Supervisor `RestartIntensity`, eskaliert er gemäß
`EscalationPolicy` an seinen Eltern-Supervisor:

```verum
public type EscalationPolicy is
    | RestartSubtree         // jedes Kind dieses Supervisors neu starten
    | EscalateToParent       // der @default-Zweig
    | Terminate              // den gesamten Baum anhalten
    | LogAndIgnore;          // für nicht-kritische Kinder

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

`EscalateToParent` folgt aktiven Eltern-Verknüpfungen, bis ein Supervisor mit
einer anderen Richtlinie erreicht wird. Verwendet auch der letzte Supervisor in
der Kette `EscalateToParent`, protokolliert er den Fehler und fährt seine Kinder
herunter. Die Eskalationsnachricht enthält den ursprünglichen Fehlschlag sowie
die IDs der Supervisoren, die sie weitergeleitet haben.

## Recovery — `runtime.recovery` {#recovery-runtime-recovery}

Retry-Schleifen, Circuit Breaker, Backoff und Jitter. Auf jedem Profil
verfügbar (einschließlich `no_async` — die synchrone Form verwendet dieselben
Typen).

### Retry {#retry}

Jeder Name in diesem Modul trägt das Präfix `Recovery` — `BackoffStrategy` und
`RetryPolicy` ohne Präfix sind nicht deklariert. Verzögerungen sind
Millisekunden, keine `Duration`, und es gibt keine Fibonacci-Variante.

```verum
public type RecoveryBackoffStrategy is
    | Fixed       { public delay_ms: UInt64 }
    | Linear      { public base_ms: UInt64, public increment_ms: UInt64, public max_ms: UInt64 }
    | Exponential { public base_ms: UInt64, public max_ms: UInt64, public multiplier: Int }
    | None;                                       // sofortiger Neuversuch

implement RecoveryBackoffStrategy {
    public fn calculate_delay_ms(&self, attempt: Int) -> UInt64;
    public fn exponential(base_ms: UInt64, max_ms: UInt64) -> Self;   // Multiplikator 2
}

// Ein Summentyp, kein Funktionstyp.
public type RetryPredicate is
    | AllErrors
    | TransientOnly                    // Timeouts, Verbindungsabbruch
    | Custom(fn(&Text) -> Bool);

public type JitterConfig is
    | None
    | Proportional(UInt8)              // Prozentsatz 0-100 der Verzögerung
    | Fixed(UInt64)                    // plus oder minus so viele ms
    | Full;                            // 0 .. delay

implement JitterConfig {
    public fn apply(&self, delay_ms: UInt64) -> UInt64;
}

// Die Konfiguration und die Policy sind zwei Typen: die Policy trägt den
// laufenden Zustand.
public type RuntimeRetryConfig is {
    public max_attempts: Int,
    public backoff:      RecoveryBackoffStrategy,
    public jitter:       JitterConfig,
    public retry_on:     RetryPredicate,
};

public type RecoveryRetryPolicy is {
    public config:          RuntimeRetryConfig,
    public current_attempt: Int,               // erfasste Neuversuche; beginnt bei null
    public total_retries:   Int,
    public last_error:      Maybe<Text>,
};
```

Die Retry-Policy übernimmt das Eigentum an der an `record_retry(message)`
übergebenen Nachricht. Die neueste Nachricht ist in `last_error` verfügbar.
Ein Aufruf von `reset()` löscht sie und setzt `current_attempt` zurück. Der
Lebenszeit-Zähler `total_retries` bleibt erhalten.

### Circuit Breaker {#circuit-breaker}

```verum
// Drei bloße Varianten — Frist und Versuchszähler sind Zustand auf dem
// Breaker, keine Nutzlast auf dem Zustand.
public type RecoveryCircuitState is
    | Closed                 // normal
    | Open                   // ablehnend
    | HalfOpen;              // Erholung wird getestet

public type RecoveryCircuitBreakerConfig is {
    public failure_threshold:  UInt16,
    public required_successes: UInt16,
    public timeout_ms:         UInt32,        // Open -> HalfOpen nach dieser Zeit
    public error_predicate:    ErrorPredicate,
};

public type RecoveryCircuitBreaker is { /* atomarer Zustand */ };
public type CircuitBreakerStats is { /* Zähler */ };
public type CircuitBreakerError<E> is
    | Open                     // der Breaker lehnte den Aufruf ab; kein innerer Fehler
    | Failed(E);               // der Aufruf lief und schlug mit E fehl
```

`execute_with_retry` nimmt eine veränderliche Policy und eine nullstellige
Funktion entgegen. Jeder Versuch ruft diese Funktion auf, um ein frisches Future
mit `Output = Result<T, E>` zu erzeugen. `execute_with_circuit_breaker` nimmt
einen geteilten Breaker und dieselbe Art von Funktion entgegen. Ein geöffneter
Breaker gibt `CircuitBreakerError.Open` zurück, bevor die Funktion aufgerufen
wird. Ein fehlgeschlagener Aufruf gibt `CircuitBreakerError.Failed(error)`
zurück, selbst wenn das konfigurierte Prädikat diesen Fehler vom Fehlerzähler
ausschließt.

Beide Hilfsfunktionen können eine Referenz zurückgeben, die die Factory bereits
hält. Der Referent muss das zurückgegebene Ergebnis überleben. Ein Future kann
aussetzen und diese Referenz anschließend zurückgeben. Das Zurückgeben einer
Referenz auf ein Feld im Eigentum des temporären Futures würde dem Aufrufer
eine baumelnde Referenz hinterlassen, sodass der Compiler diese Implementierung
ablehnt.

### Die Inline-Varianten {#the-inline-variants}

`InlineCircuitBreaker` und `InlineRetryPolicy` werden per Wert gespeichert, um
eine Heap-Allokation auf dem heißen Pfad zu vermeiden; `RecoveryCircuitBreaker`
und `RecoveryRetryPolicy` oben sind für langlebigen, über Tasks hinweg
geteilten Zustand gedacht. `RuntimeRecoveryStrategy` wählt zwischen beiden.

## Threads — `runtime.thread` {#threads-runtime-thread}

Betriebssystem-Threads. Nur auf Profilen verfügbar, die Threading
unterstützen (`full`, `no_async`). Ausgesetzt auf `single_thread`, `no_heap`,
`embedded`. Das Modul deklariert
`@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`
als unterstützte Plattformgrenze; FreeBSD wird an der Modulgrenze
ausgeschlossen, statt auf eine Host-Implementierung zurückzufallen.

Unter macOS geben `ThreadId.current()` und `Thread.current_id()` die
Darwin-Kernel-Kennung für den aufrufenden Thread zurück. Ein Yielding bewahrt
diese Identität. `Thread.available_parallelism()` meldet die Anzahl der dem
Prozess zur Verfügung stehenden Prozessoren. `Thread.sleep_ms(n)` und
`Thread.sleep(duration)` legen den aufrufenden Thread schlafen. Eine Dauer
von null oder darunter kehrt sofort zurück. Durch Scheduling kann ein positiver
Schlaf länger dauern als angefordert.

Auf nativem macOS startet `Thread.builder().name("sum").spawn(calculate)` einen
joinbaren Thread. Wenn `calculate` `19 * 4 - 3` zurückgibt, liefert das Joinen
des Handles `Result.Ok(73)`. Der Callback muss synchron sein und darf keine
Werte erfassen. Eine Closure mit einer erfassten lokalen Variable oder einer
abgelehnten Stack-Größe liefert `ThreadError.SpawnFailed`, bevor der Callback
ausgeführt wird. Verwenden Sie `ThreadBuilder.spawn`, um Startfehler zu
behandeln. Die Komfortmethode `Thread.spawn` löst bei Fehlschlag eine Panic
aus. Auf nativem Linux und Windows gibt der High-Level-Builder `SpawnFailed`
zurück.

Ein Handle kann einmal gejoint werden. Seine Kennung wird verfügbar, sobald der
Worker startet. Das Joinen wartet auf den Worker und verschiebt sein Ergebnis
zum Aufrufer. Eine Panic im Callback erzeugt `ThreadError.Panicked`. Ein
fehlgeschlagener nativer Join erzeugt `ThreadError.JoinFailed`. Das Verwerfen
(Drop) eines nicht gejointen Handles löst den Worker ab (Detach). Sein
Ergebnis wird freigegeben, sobald der Worker beendet ist.

Der Interpreter meldet für `pthread_create`, `pthread_join` und `pthread_detach`
eine nicht unterstützte Operation, einschließlich Deklarationen mit explizitem
fremdem Link-Namen. Er lehnt ebenfalls rohe Linux-Syscalls `clone` und `clone3`
ab.

```verum
public type ThreadId is { public id: UInt64 };  // PartialEq, Eq, Hash, Clone, Copy, Debug, Display
public type Thread   is ();

public type affine ThreadJoinHandle<T> is { /* private Felder */ };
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

`StackTrace.capture()` erfasst bis zu 64 aktive Frames auf dem aufrufenden
Thread, beginnend mit dem innersten Aufruf. Der Interpreter liefert
Funktionsnamen und verfügbare Quellorte. Seine Frames haben einen
Instruction-Pointer von null. Native macOS-Frames enthalten Rücksprungadressen.
Ihre Symbol- und Quellfelder sind leer. Andere native Ziele können einen leeren
Trace zurückgeben.

Verwenden Sie `trace.len()` oder `trace.is_empty()`, bevor Sie
`trace.frames()` indizieren. Beispielsweise liest `trace.frames()[0].ip` auf
nativem macOS die innerste Rücksprungadresse. `StackTrace.empty()` konstruiert
auf jeder Stufe einen leeren Trace.

## Blockierende Worker-Pools {#blocking-worker-pools}

Verwenden Sie `ThreadPool` für blockierende Arbeit mit einem ganzzahligen
Argument. Verwenden Sie eine freie Funktion oder eine Closure ohne erfasste
Werte. Die Einreichung prüft das Callable selbst dann, wenn es über eine andere
Funktion eintrifft. Ein Callback, der einen Wert oder eine Referenz erfasst,
wird abgewiesen, bevor der Job in die Queue gelangt.

Ein lokaler Pool verwendet seine Worker wieder. Der prozessweite Pool startet
bei seiner ersten Einreichung. `pool.submit(func, arg)` ist eine Instanzmethode,
während `ThreadPool.global_submit(func, arg)` eine **statische** Methode auf
`ThreadPool` ist; beide akzeptieren `fn(Int) -> Int` und geben ein
`PoolTaskHandle` zurück, sodass Jobs in beliebiger Reihenfolge eingesammelt werden
können.

| Methode | Art | Signatur |
|---|---|---|
| `ThreadPool.new` | Statisch | `fn new(num_workers: Int) -> ThreadPool` (Standard `4` bei `<= 0`) |
| `ThreadPool.submit` | Instanz | `fn submit(&self, func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.global_submit` | Statisch | `fn global_submit(func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.dispatch` | Instanz | `fn dispatch(&self, func: fn(Int), arg: Int)` |
| `ThreadPool.global_dispatch` | Statisch | `fn global_dispatch(func: fn(Int), arg: Int)` |
| `PoolTaskHandle.join` | Instanz | `fn join(&mut self) -> Int` (idempotent; nachfolgende Aufrufe liefern `0`) |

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

Der Interpreter führt Jobs, die mit `submit` und `global_submit` eingereicht
wurden, auf dem aufrufenden Thread aus. Unter Darwin führen native Worker den
Callback auf Betriebssystem-Threads aus. Andere native Ziele stellen diesen
Pool nicht bereit. Eine positive Worker-Anzahl wählt die Größe eines
lokalen Pools. Die Übergabe von null oder einer negativen Anzahl wählt vier
Worker.

Für einen Job, der seinen eigenen Abschluss veröffentlicht, verwenden Sie
`pool.dispatch(callback, arg)` oder `ThreadPool.global_dispatch(callback, arg)`.
Beide nehmen ein `fn(Int)` entgegen und geben `Unit` zurück. Die öffentlichen
Pool-Callbacks müssen ohne Aussetzen abschließen. Unter Darwin kehrt `dispatch`
zurück, sobald die Queue den Job annimmt. Eine volle Queue wartet auf
Kapazität. Der Interpreter führt einen lokalen Callback während der
Einreichung aus und reiht verschachtelte globale Callbacks für den nächsten
Scheduler-Durchlauf ein. Das Schließen eines lokalen Pools arbeitet seine
angenommenen Jobs ab.

Asynchrone Datenbank-Worker und Dateisystem-Watcher treten über eine separate
Scheduler-Operation ein. Der Interpreter reiht den Worker in die Warteschlange
ein, bevor er seine erste Instruktion ausführt, und bewahrt seine lokalen
Werte über ein Yield hinweg.

Das Verwerfen (Drop) des lokalen Pools joint seine Worker. Ein
Abschluss-Handle kann diesen Pool überleben. Sein erster `join()`-Aufruf gibt
das Callback-Ergebnis zurück, und nachfolgende Aufrufe liefern null. Das
Verwerfen eines nicht eingesammelten Handles wartet auf den Abschluss und
verwirft das Ergebnis.

## Zeit — `runtime.time` {#time-runtime-time}

`runtime.time` ist ein schlanker Re-Export der kanonischen, verdrahteten
Deklarationen in `core.intrinsics.runtime.time` — eine einzige Wahrheitsquelle
für beide Stufen, sodass eine einzige kanonische Definition erhalten bleibt, statt Laufzeitbäume zu duplizieren. `Instant`,
`Duration` und Kalendertypen leben in [`core.time`](/de/docs/stdlib/time), nicht
hier.

```verum
public mount core.intrinsics.runtime.time.{
    monotonic_nanos,   // fn() -> UInt64 — monotone Nanosekunden
    realtime_secs,     // fn() -> Int64  — Unix-Sekunden
    realtime_nanos,    // fn() -> UInt64 — Unix-Nanosekunden
    num_cpus,          // fn() -> Int    — Anzahl logischer CPUs
    sleep_ms,          // fn(ms: UInt64)
    sleep_ns,          // fn(ns: UInt64)
};
```

Verbrauchende Mounts bewahren das qualifizierte Ziel jedes Re-Exports.
`core-tests/runtime/time/` prüft `monotonic_nanos` und `num_cpus` über diesen
Shim, sodass sie ihre vorgesehenen Laufzeitimplementierungen erreichen.

## Thread-Local-Storage — `runtime.tls` {#thread-local-storage-runtime-tls}

`runtime.tls` ist ein schlanker Re-Export von `core.intrinsics.runtime.tls` —
der rohen Slot-API über einen dedizierten `user_tls_slots`-Speicher
(VBC-Opcodes `TlsGet` `0xE9` / `TlsSet` `0xEA`, `SyncExtended` `0xF3`
`TlsSlot*`-Unteropcodes `0x50–0x54` sowie `PushContext` / `PopContext`
`0xB3` / `0xB4`; das Kontextsystem belegt separate hohe Slots und kann nicht
kollidieren).

```verum
public mount core.intrinsics.runtime.tls.{
    tls_get_base,      // fn() -> *mut Byte
    tls_slot_get,      // fn(UInt8) -> *const Byte
    tls_slot_set,      // fn(UInt8, *const Byte)
    tls_slot_clear,    // fn(UInt8)
    tls_slot_has,      // fn(UInt8) -> Bool
    tls_frame_push,    // fn() -> *const Byte   — balanciertes Paar:
    tls_frame_pop,     // fn()                  — entfernt den OBERSTEN Frame
    tls_read_ptr, tls_write_ptr,      // <T> roher Offset-Zugriff
    tls_read_i32, tls_write_i32,
    tls_read_usize, tls_write_usize,
};
```

Beachten Sie die Frame-Disziplin: `tls_frame_pop()` nimmt KEIN Argument
entgegen — es ist ein balanciertes Stack-Pop und keine token-adressierte
Wiederherstellung.

## Stack- / Arena- / Pool-Allokatoren — `runtime.stack_alloc` {#stack-arena-pool-allocators-runtime-stackalloc}

Allokatoren mit deterministischer Latenz über festen `[Byte; SIZE]`-Puffern.
PRIMÄRE Verwendung sind die Profile `no_heap` / `embedded` (der Allokator von
EmbeddedRuntime). Das Modul ist nicht cfg-geschützt; seine eigenständigen
Implementierungen stehen auch in der vollständigen Laufzeitumgebung zur
Verfügung (Request-Arenas, Verbindungs-Pools). Die tatsächliche
API-Oberfläche:

```verum
public type StackAllocator<const SIZE: Int> is { /* Puffer + Bump-Top + Watermark */ };
public type StackSavepoint is { public top: Int, public alloc_count: Int };
public type ArenaAllocator<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> is { /* in Chunks unterteilt */ };
public type PoolAllocator<const BLOCK_SIZE: Int, const BLOCK_COUNT: Int> is { /* Freelist */ };
// Voreinstellungen: TinyStackAllocator (1 KiB) / Small (4) / Medium (16) / Large (64)

implement<const SIZE: Int> StackAllocator<SIZE> {
    public fn new() -> Self;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn dealloc(&mut self, ptr: *mut Byte, layout: Layout);   // nur LIFO
    public fn save(&self) -> StackSavepoint;
    public fn restore(&mut self, savepoint: StackSavepoint);
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining(&self) -> Int;
    public fn watermark(&self) -> Int;
    public fn alloc_count(&self) -> Int;
    public fn reset(&mut self);       // behält das Lebenszeit-Watermark bei
    public fn reset_all(&mut self);   // löscht auch das Watermark
}
```

Die drei Allokatoren implementieren `core.mem.allocator.Alloc`.
Stack-Allokationen richten die zurückgegebene Adresse innerhalb des
zugrunde liegenden Puffers aus. Eine Arena wechselt zu einem späteren Chunk,
wenn die angeforderte Größe und Ausrichtung nicht mehr in den aktuellen passt.
Ein Pool verfolgt seine freien Blöcke getrennt von deren Inhalten,
einschließlich Blöcken, die kleiner als ein Maschinenwort sind. Eine zu große
oder erschöpfende Anfrage bewahrt aktive Allokationen. Eine Reallokation
bewahrt das initialisierte Präfix, das in die neue Größe passt.

Dieser Pool bietet Platz für einen Block. Die zweite Allokation meldet
Erschöpfung, und das Byte im ersten Block bleibt lesbar, bis es freigegeben
wird.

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

Die konkreten Typen und Aufrufe über `Alloc` funktionieren in quellkompiliertem
und gespeichertem VBC (Verum Bytecode). Das Laden einer Const-Generic-Methode
über das Standardbibliotheks-Archiv hat eine separate
Methodensuch-Einschränkung.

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

`ScopedStack<SIZE>` und `ScopedArena<CHUNK_SIZE, MAX_CHUNKS>` umschließen eine
veränderliche Ausleihe eines `StackAllocator` bzw. `ArenaAllocator` und stellen
deren Sicherungspunkt bei `Drop` automatisch wieder her. Bequemlichkeits-Aliase
umfassen `SmallArena` (4 KiB × 16), `MediumArena` (16 KiB × 32) und
`ConnectionPool` (`PoolAllocator<1024, 128>`).

Eine Durchsetzung des Profils zur Build-Zeit — etwa das Ablehnen von
`Heap.new(v)` unter `no_heap` — ist nicht implementiert; siehe
[Laufzeitstufen → Profile](/de/docs/architecture/runtime-tiers#axis-3-runtime-profiles).

## Kontext-Brücke — `runtime.ctx_bridge` {#context-bridge-runtime-ctxbridge}

`core.runtime.ctx_bridge` verbindet AOT-emittierte `CtxGet`, `CtxProvide`,
`CtxEnd` und Spawn-Trampoline mit dem kanonischen Slot-Speicher in
`core.sys.common` (Plattform-TLS-Slots unter AOT; der `ContextStack` des
Interpreters unter Stufe 0).

| Funktion | Signatur | Verhalten |
|---|---|---|
| `env_ctx_get` | `fn env_ctx_get(slot_id: Int) -> Int` | Liest das rohe Slot-Wort für `slot_id`, oder `0`, falls ungesetzt oder außerhalb des Bereichs. |
| `env_ctx_set` | `fn env_ctx_set(slot_id: Int, value: Int)` | Installiert `value` in Slot `slot_id`; gerät in Panic, wenn `slot_id` außerhalb von `0..CONTEXT_SLOT_COUNT` liegt. |
| `env_ctx_end` | `fn env_ctx_end(slot_id: Int)` | Leert Slot `slot_id` beim Verlassen des Scopes; gerät in Panic, wenn `slot_id` außerhalb von `0..CONTEXT_SLOT_COUNT` liegt. |
| `env_active_slot_count` | `fn env_active_slot_count() -> Int` | Zählt aktuell belegte Kontext-Slots in `0..CONTEXT_SLOT_COUNT`. |
| `env_install_parent_contexts` | `fn env_install_parent_contexts(slots_ptr: Int, count: Int)` | Kopiert `count` gepackte 16-Byte-Einträge `(slot_id: Int64, value: Int64)` aus einem Eltern-Spawn-Puffer in die TLS-Slots des Kind-Threads mit Null-, Negativanzahl- und Überlaufprüfungen. |

## Work-Stealing- und begrenzte Warteschlangen — `runtime.task_queue` {#work-stealing-and-bounded-queues-runtime-taskqueue}

`core.runtime.task_queue` stellt mutex-geschützte generische Work-Stealing-Deques
sowie eine begrenzte MPMC-FIFO-Warteschlange bereit (getrennt von der internen
`ChaseLevDeque` fester Größe des Executors). Eigentümer entnehmen ihren neuesten
Task (`pop_back`), während Stealer den ältesten Task beanspruchen (`pop_front`).

| Typ | Wichtige Methoden | Semantik |
|---|---|---|
| `StealResult<T>` | `Success(T) \| Empty \| Retry`; `is_success()`, `is_empty()`, `into_option() -> Maybe<T>` | Ergebnis eines nicht-blockierenden Steal-Versuchs (`Retry`, wenn der Lock der Ziel-Queue umkämpft ist). |
| `WorkDeque<T: Send>` | `new()`, `with_capacity(cap)`, `stealer() -> Stealer<T>`, `push(value)`, `pop() -> Maybe<T>`, `try_pop()`, `len()`, `is_empty()`, `capacity()` | Eigentümerseitige Deque (`DEFAULT_CAPACITY = 256`, `MIN_CAPACITY = 16`, `MAX_CAPACITY = 1 << 24`). Implementiert `Send` + `Sync`, wenn `T: Send`. |
| `Stealer<T: Send>` | `steal() -> StealResult<T>`, `steal_retry() -> Maybe<T>`, `steal_batch(&mut List<T>, max: Int) -> Int`, `len()`, `is_empty()`, `Clone` | Klonbares Stealer-Handle. `steal()` überspringt belegte Ringe mit `Retry`; `steal_retry()` und `steal_batch()` warten auf den Lock. |
| `WorkStealingPool<T: Send>` | `new(worker_count)`, `deque(worker_id) -> &WorkDeque<T>`, `stealers_for(worker_id) -> &List<Stealer<T>>`, `try_steal(worker_id, start_index: &mut Int) -> Maybe<T>`, `total_tasks() -> Int` | Sammlung von Pro-Worker-Deques mit Round-Robin-Peer-Stealing, das `start_index` bei Erfolg weiterschaltet. |
| `BoundedQueue<T: Send>` | `new(capacity)`, `try_push(value) -> Result<(), T>`, `try_pop() -> Maybe<T>`, `len()`, `is_empty()`, `is_full()`, `capacity()` | Begrenzte MPMC-FIFO (Kapazität auf Zweierpotenz aufgerundet, Minimum 2). Eine volle Warteschlange gibt `Result.Err(value)` zurück, ohne das Element zu verwerfen. |

## Typisierte Nebenläufigkeit — `core.concurrency` {#typed-concurrency-core-concurrency}

Für höherstufige typisierte Nebenläufigkeitsmodelle jenseits von `core.async` und
`core.sync` siehe **[`core.concurrency`](/de/docs/stdlib/concurrency)**:

- `core.concurrency.process` — Hoare-CSP- und π-Kalkül-Prozessalgebra, bei der
  nebenläufige Prozesse über typisierte Channels komponiert werden.
- `core.concurrency.session` — Honda-Vasconcelos-Kubo-Session-typisierte
  Channel-Protokolle (`Send`, `Recv`, `End`), die zur Kompilierzeit geprüft
  werden, um Protokollabweichungen und Deadlocks zu verhindern.

Für Betriebssystem-Kindprozessausführung (`Command`, `Child`, `ExitStatus`,
`Stdio`) siehe **[`core.io`](/de/docs/stdlib/io)** (`core.io.process`).
Für Terminal- und TTY-Steuerung siehe **[`core.term`](/de/docs/stdlib/term)**.

## Siehe auch {#see-also}

- **[Architektur → Ausführungsumgebung](/de/docs/architecture/execution-environment)**
  — das vollständige θ+-Layout und der Lebenszyklus.
- **[Architektur → Laufzeitstufen](/de/docs/architecture/runtime-tiers)**
  — Ausführungsmodus, CBGR-Sicherheitsstufen (Capability-basierte Generationenreferenzen) und die sechs Laufzeitprofile.
- **[stdlib → async](/de/docs/stdlib/async)** — `Future`, `Task`,
  `nursery`, `spawn_with`, Channels, Streams.
- **[stdlib → concurrency](/de/docs/stdlib/concurrency)** — π-Kalkül-Prozessalgebra
  und Session-typisierte Protokolle.
- **[stdlib → io](/de/docs/stdlib/io)** — Dateien, Streams und Kindprozesse (`core.io.process`).
- **[stdlib → sync](/de/docs/stdlib/sync)** — Mutexe, RwLocks,
  Atomics, Barrieren.
- **[stdlib → term](/de/docs/stdlib/term)** — Terminal-Styling, Layout und TTY-Primitive.
- **[Sprache → Async & Nebenläufigkeit](/de/docs/language/async-concurrency)**
  — die benutzerseitigen Sprachkonstrukte.
- **[Sprache → Fehlerbehandlung](/de/docs/language/error-handling)** —
  `throws`, `try`, `recover`, `defer`, `errdefer`.
