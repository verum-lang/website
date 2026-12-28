---
sidebar_position: 15
title: "Ausführungsumgebung (θ+)"
description: "Wie Speicher, Capabilities, Fehlerbehebung und Nebenläufigkeit in einer Laufzeitstruktur zusammenwirken — die Interna der Verum-Laufzeit, dokumentiert anhand der Implementierung."
locale: "de"
canonicalId: "architecture/execution-environment"
canonicalSha256: "11a398be6479468f"
slug: "/de/docs/architecture/execution-environment"
---

# Vereinheitlichte Ausführungsumgebung (θ+) {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv` hält die Speichereinstellungen, Capability-Bindungen,
den Wiederherstellungszustand und die Task-Identität einer explizit erstellten Ausführungsumgebung.
`ExecutionEnv.new()` erzeugt eine eigenständige Wurzel (Root). `core.runtime.run` stellt einem
synchronen Callback eine frische Wurzel als `&mut ExecutionEnv` bereit. Halten Sie die Ausleihe (Borrow)
innerhalb des Callbacks. `fork()` erzeugt ein Kind mit eigener Identität und einer Verknüpfung
zur Eltern-ID.

## Schnellstart {#quick-start}

Stellen Sie einen expliziten Kontextwert bereit und lesen Sie ihn über eine Aufrufgrenze hinweg, um Verums Abhängigkeitsmodell der Ausführungsumgebung in Aktion zu sehen:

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

## Umgebungsfelder {#environment-fields}

| Abschnitt | Inhalt |
| --- | --- |
| Header | Umgebungs-ID, Erstellungszeit, Eltern-ID, Flags |
| `MemoryContext` | CBGR-Stufe, Allokator, Generationen-Tracker, Send-Boundary-Zustand |
| `CapabilityContext` | Kontext-Slots und dynamische Bindungen |
| `RecoveryContext` | Supervisor, Circuit Breaker, Wiederholungsrichtlinien, verzögerte Handler |
| `ConcurrencyContext` | Scheduler, I/O-Treiber, Isolation, Parallelität und Task-Identität |

## Säule 1 — `MemoryContext` {#pillar-1-memorycontext}

```verum
public type MemoryContext is {
    cbgr_tier: ExecutionTier,
    allocator: Maybe<&dyn Alloc>,
    gen_tracker: GenTracker,
    send_boundary: Bool,
    send_boundary_count: Int,
};
```

Eine eigenständige Wurzel hat keinen angehängten Allokator. Eine konfigurierte Umgebung leiht sich den Allokator von ihrem besitzenden Profil.

### Laufzeit-Sicherheitsstufen (CBGR) {#runtime-safety-tiers-cbgr}

`detect_optimal_tier()` in `core/runtime/env.vr` wählt die Umgebungseinstellung
für den aktuellen Build: `Tier0_Full` unter `@cfg(debug_assertions)`,
`Tier3_Unchecked` unter `@cfg(runtime = "embedded")` und sonst `Tier1_Epoch`.

Die pro Referenz vom Compiler tatsächlich zugewiesene Stufe ist das
dreiwertige `CbgrTier` in `crates/verum_cbgr`; siehe
[Laufzeitstufen](/de/docs/architecture/runtime-tiers), warum die beiden nicht
übereinstimmen. Die folgenden vier Varianten sind der eigene Enum dieses Feldes:

| Variante          | Design-Budget pro Deref | Garantie                                         |
|-------------------|-------------------------|--------------------------------------------------|
| `Tier0_Full`      | < 15 ns Ziel            | Vollständiges CBGR: Generation + Epoche + Grenzen |
| `Tier1_Epoch`     | ~8 ns Budget            | Nur Generation + Epoche                          |
| `Tier2_Gen`       | ~3 ns Budget            | Nur Generation                                   |
| `Tier3_Unchecked` | 0 ns                    | Keine Laufzeitprüfungen (erfordert `unsafe`)     |

Für einzelne Referenzen wählt der Compiler das minimale `CbgrTier`, das er als
sicher beweisen kann. Siehe [CBGR-Interna](/de/docs/architecture/cbgr-internals)
für die Escape-Analyse, die diese Auswahl steuert.

### Fork-Semantik (Kind-Tasks) {#fork-semantics-child-tasks}

```verum
@inline
public fn fork(&self) -> MemoryContext {
    Self {
        cbgr_tier:           self.cbgr_tier,
        allocator:           self.allocator,
        gen_tracker:         GenTracker.new(),   // frische Generation
        send_boundary:       true,                // markiert Task-übergreifend
        send_boundary_count: 0,
    }
}
```

Ein Kind erbt den Allokator und startet mit seinem eigenen Generationen-Tracker.
Der Fork setzt sein `send_boundary`-Flag.

Jede `Shared<T>`-Allokation trägt ihre eigenen Strong- und Weak-Referenzzähler. Ein neuer
Besitzer beginnt mit einem Strong-Zähler von eins. Das Klonen des Besitzers erhöht diesen Zähler
auf zwei. Verlässt der geklonte Besitzer seinen Block, kehrt der Zähler auf eins zurück.

## Säule 2 — `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Bereitstellen und Abrufen eines Werts {#providing-and-retrieving-a-value}

Erzeugen Sie ein `CapabilityLoan<T>` aus einem bestehenden Wert und übergeben Sie eine Referenz auf
diesen Halter an `provide`. Eine Bindung hält den Halter ausgeliehen. Sowohl der Halter
als auch sein Wert müssen bis zur letzten Verwendung der Umgebung leben. `get<T>()`
gibt `Maybe<&T>` zurück und prüft den angeforderten Typ gegen den vom Halter
registrierten Typ. Ein anderer Record mit identischen Feldern ist ein anderer Typ.
Die native Kompilierung dieses geprüften Lookups stoppt beim Laufzeit-Typtest.
Der Interpreter unterstützt ihn in quellkompiliertem sowie in gespeichertem Bytecode.

### Nummerierte Slots {#numbered-slots}

`set_slot` installiert einen typisierten Halter an einem expliziten Index. `get_slot<T>` prüft
die Slot-Grenzen und den aufgezeichneten Typ. Nummerierte Einträge und dynamische Einträge
haben getrennte Maps. Ein Lookup kann `Maybe.None` zurückgeben, ohne auf einen Wert zuzugreifen.

### Forken von Bindungen {#forking-bindings}

`fork()` kopiert beide Bindungstabellen. Eltern- und Kind-Umgebung können denselben
bereitgestellten Wert lesen. Das Ersetzen einer Bindung im Kind lässt die Tabelle des Elternteils intakt.
Der ursprüngliche Halter muss am Leben bleiben, solange eine der beiden Tabellen auf ihn verweist.

## Säule 3 — `RecoveryContext` {#pillar-3-recoverycontext}

Fehlertoleranz, integriert in den Supervisionsbaum. Das entscheidende
Detail ist, dass die häufigen Fälle **inline** gespeichert werden, nicht auf dem Heap:
Der Hot-Path verursacht null Allokationen.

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

### `EnvInlineCircuitBreaker` — 64 Bytes {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type EnvInlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // bis zu 24 UTF-8-Bytes inline
    state: UInt8,                          // 0=Closed, 1=Open, 2=HalfOpen
    failure_count:       UInt16,
    success_count:       UInt16,           // für Half-Open-Testlauf
    failure_threshold:   UInt16,
    required_successes:  UInt16,
    timeout_ms:          UInt32,
    last_transition_ms:  UInt32,
    _padding:            [Byte; 18],
};
```

Jede Umgebung besitzt acht kompakte `EnvInlineCircuitBreaker`-Slots und eine
Überlauftabelle (`EnvCircuitBreakers.overflow: Maybe<Map<Text, CircuitBreaker>>`).
Ein kompakter Slot speichert einen Dienstnamen von bis zu 24 UTF-8-Bytes,
16-Bit-Fehler- (`<= 65535`) und Versuchszähler (`<= 65535`) sowie eine
32-Bit-Abklingzeit in Millisekunden (`<= 4294967295`). Größere Richtlinien,
längere Namen und zusätzliche Einträge laufen in die Überlauf-Map über; die
erneute Registrierung eines Inline-Dienstes mit Parametern außerhalb der
kompakten Grenzen entfernt seinen Inline-Slot und migriert ihn in `overflow`.
Dienste werden über `register_circuit_breaker` registriert und über
`get_circuit_breaker` abgefragt, das für unregistrierte Namen `Maybe.None`
zurückgibt.

### `EnvInlineRetryPolicy` / `InlineRetryPolicy` — 32 Bytes {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type EnvInlineRetryPolicy is {
    type_id_hash:       UInt64,   // verwendet für Lookup pro Fehlertyp
    max_attempts:       UInt16,
    current_attempt:    UInt16,
    backoff_strategy:   UInt8,    // 0=Fixed, 1=Linear, 2=Exponential
    backoff_base_ms:    UInt16,
    backoff_max_ms:     UInt16,
    jitter_factor:      UInt8,    // 0-255 = 0%-100%
    _padding:           [Byte; 12],
};
```

Vier Slots nehmen Inline-Wiederholungsrichtlinien auf (`EnvInlineRetryPolicy`
in `RecoveryContext` in `core/runtime/env.vr`, mit dem obigen Layout aus
`backoff_strategy`, `jitter_factor` und `_padding: [Byte; 12]`;
`core/runtime/recovery.vr` definiert ein separates 32-Byte-`InlineRetryPolicy`
mit `backoff_type`, `jitter_type`, `jitter_value` und `_padding: [Byte; 11]`).
Die optionale `retry_policies_overflow`-Map gehört zur Umgebung.

### Vererbungsregeln {#inheritance-rules}

Ein Kind erbt den Supervisor und die Wiederholungseinstellungen. Es startet mit einer leeren
Breaker-Tabelle und einem leeren Defer-Stack. Das Elternteil behält seine eigenen Tabellen.

### Verzögerte Handler {#deferred-handlers}

`push_defer` registriert ein `fn()` in dieser Umgebung. `run_defers()` entfernt
Handler in umgekehrter Registrierungsreihenfolge und ruft jeden einmal auf. Dieser explizite
Stack lässt sich unabhängig vom lexikalischen `defer` der Sprache nutzen.

## Säule 4 — `ConcurrencyContext` {#pillar-4-concurrencycontext}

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

Eine neu erstellte Umgebung hat ihre eigene Task-ID. Ein Fork zeichnet die Eltern-Identität
auf, erbt konfigurierte Dienste und startet mit eigenem Task-lokalem
Speicher. Eine eigenständige Wurzel lässt Executor und I/O-Treiber leer.

## Isolationsmodelle {#isolation-models}

`Shared`, `SendOnly` und `Full` sind Umgebungseinstellungen. Das Setzen einer Isolations-
oder Prioritätsüberschreibung in einer `SupervisorSpawnConfig` beschreibt ein gescoptes Kind.
Die abgekoppelte Einreichungs-API (Detached Submission) gibt das Future an den Aufrufer zurück,
wenn der Scheduler Einstellungen nicht anwenden kann.

## Laufzeitprofile {#runtime-profiles}

Die Standardbibliothek ist um **sechs Laufzeitprofile** herum organisiert, die über `core/runtime/`
und `core/sys/` hinweg mit `@cfg(runtime = "...")` gekennzeichnet sind. Die Taxonomie
entspricht **[Laufzeitstufen und -profile](/de/docs/architecture/runtime-tiers#axis-3-runtime-profiles)**:

:::caution{title="Auswahl des Laufzeitprofils"}
Diese sechs Profile definieren die vorgesehene Taxonomie der Standardbibliothek, und
Module tragen entsprechend `@cfg(runtime = "...")`-Attribute. Ein CLI-Flag oder ein
`[build] runtime`-Manifestschlüssel zur Auswahl eines Profils existiert nicht, und
eine Zurückweisung nicht unterstützter Features zur Build-Zeit (wie die Weigerung,
`Heap<T>` unter `no_heap` zu linken) ist nicht implementiert. Der Stdlib-Precompiler
schließt die Profile `embedded` und `none` über
`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` in
`verum_compiler::module_utils` aus, während die übrigen vier einkompiliert bleiben.
:::

| Profil | Executor | Heap | Threads | I/O-Treiber | Anwendungsfall |
|---|---|---|---|---|---|
| `full` | Work-Stealing | Systemallokator | OS-Threads | `io_uring` / `kqueue` / IOCP | Server, CLIs, Desktop-Anwendungen |
| `single_thread` | Kooperativ | Systemallokator | Nur aktueller | Single-Threaded-Reaktor | WASM, Browser, Embedded Single-Core |
| `no_async` | — | Systemallokator | OS-Threads | Blockierendes POSIX / Windows | Batch-Tools, CLIs ohne Futures |
| `no_heap` | Kooperativ | Nur Stack | Nur aktueller | Nur Polling | Echtzeit, sicherheitskritisch |
| `embedded` | — | Nur Stack | Nur aktueller | Nur MMIO / Register | Mikrocontroller, Freestanding |
| `no_runtime` (`@cfg(runtime = "none")`) | — | Nur Stack | Nur aktueller | Keiner | Gar keine Laufzeit — `core/sys/no_runtime.vr` |

In `core/runtime/config.vr` implementieren `FullRuntime`, `SingleThreadRuntime`
und `SyncRuntime` das Protokoll `RuntimeIoDriver` über `PlatformIOEngine`
(begrenzte blockierende Transfers während `submit` mit eigenen, einfach
ausgelieferten eingereihten Abschlüssen), während
`@cfg(any(runtime = "no_heap", runtime = "embedded"))` sowohl `no_heap` als
auch `embedded` auf `EmbeddedRuntime` (`StackAllocator<4096>`, `NoopExecutor`,
`NoopDriver`) abbildet.

## Gültigkeitsbereich und Task-Lebenszyklus {#scope-and-task-lifecycle}

`core.runtime.is_initialized()` prüft `ctx_has(RUNTIME_SCOPE_SLOT)` (Slot `12_u8`),
um zu melden, ob sich der aufrufende Thread in einem aktiven Laufzeit-Scope befindet.
`run`, `run_operation` (über `RuntimeOperation`) und `with_runtime<R, F>` treten in
einen affinen `RuntimeFrame` ein, der einen thread-lokalen Kontext-Frame auf den
Stack legt und dessen Token in `RUNTIME_SCOPE_SLOT` einträgt; der Rückgabetyp ist
`Result<(), RuntimeScopeError>` (`Initialization(RuntimeInitError) | Context(SysContextError)`).
`with_runtime` kapselt das initialisierte Profil zusätzlich in einem affinen
`RuntimeOwner<R>`, dessen `Drop` nach Abschluss des Callbacks und der Umgebung
`profile.shutdown()` ausführt. Verschachtelte Scopes legen unabhängige Frames an und
erhalten eigene Umgebungen; bei Rückkehr oder Unwind stellt der Interpreter die
vorherigen thread-lokalen Kontext-Slots wieder her. Ein nativer Unwind kann
fehlschlagen, bevor der Callback erreicht wird.

Die Umgebung wird direkt als `&mut ExecutionEnv` an den bereichsgebundenen
Callback übergeben, statt über einen globalen Umgebungszugriff oder getrennte
Enter-/Exit-Funktionen bereitgestellt zu werden. `ExecutionEnv` bietet `id()`,
`parent_id()`, `age_nanos()`, `memory()` / `memory_mut()`, `capabilities()` /
`capabilities_mut()`, `error_recovery()` / `error_recovery_mut()`,
`concurrency()` / `concurrency_mut()` und `cleanup()` (auch automatisch über
`Drop` aufgerufen).

`SupervisorSpawnConfig.apply_to_env(parent.fork())` wendet typisierte Bindungen
und unterstützte Umgebungseinstellungen auf ein gescoptes Kind an. Die zurückgegebene Umgebung
behält ihre Provider-Ausleihen und verbleibt in deren Scope. Die abgekoppelte Einreichung
verwendet die aktive `AsyncRuntime` und ein typisiertes `JoinHandle`. Eine abgelehnte Einreichung
gibt ihr ursprüngliches Future über `ConfiguredSpawnError` zurück. Siehe die
[Referenz der Standardbibliotheks-Laufzeit](/de/docs/stdlib/runtime#execution-environment-runtime-env).

Dependency-Injection auf Sprachebene und asynchrones Polling verfügen über eigene
APIs. Eine Anwendung kann explizite Capability-Bindungen unabhängig von
`provide` und `using` verwenden.

## Bytecode und die OS-Grenze {#zero-ffi-execution-path}

Die Laufzeit modelliert OS-Operationen über **VBC-Intrinsics und System-Opcodes**,
die in `crates/verum_vbc/src/instruction.rs` definiert sind. Die folgenden Tabellen beschreiben
die Bytecode-Grenze; sie legen für sich genommen noch nicht fest, wie ein Interpreter-Handler
oder ein natives Lowering das Betriebssystem erreicht.

### Direkte System-Opcodes (`0xE0–0xEA`) {#direct-system-opcodes-0xe0-0xea}

| Opcode | Name | Rolle |
|---:|---|---|
| `0xE0` | `SyscallLinux` | Roher Linux-Syscall: `dst = syscall(num, a1..a6)` |
| `0xE1` | `Mmap` | Speicherbereich einblenden (`sys.mmap`) |
| `0xE2` | `Munmap` | Speicherbereich ausblenden (`sys.munmap`) |
| `0xE3` | `AtomicLoad` | Atomares Laden (`sys.atomic_load`) |
| `0xE4` | `AtomicStore` | Atomares Speichern (`sys.atomic_store`) |
| `0xE5` | `AtomicCas` | Atomares Compare-and-Swap (`sys.atomic_cas`) |
| `0xE6` | `AtomicFence` | Speicherbarriere (`sys.atomic_fence`) |
| `0xE7` | `IoSubmit` | I/O-Operationen an die aktive I/O-Engine übergeben (`io_uring`, `kqueue`, IOCP) |
| `0xE8` | `IoPoll` | Aktive I/O-Engine auf abgeschlossene Operationen abfragen |
| `0xE9` | `TlsGet` | Thread-lokalen Speicher-Slot lesen |
| `0xEA` | `TlsSet` | Thread-lokalen Speicher-Slot schreiben |

### Erweiterte Systemfamilien-Gateways (`0xF0–0xF3`) {#extended-system-family-gateways-0xf0-0xf3}

Erweiterte Systemfamilien verwenden die eingekapselte Kodierung
`[opcode][sub_op:u8][len:varint][operands...]`:

| Opcode | Gateway | Sub-Opcode-Enum | Abgedeckte Operationen |
|---:|---|---|---|
| `0xF0` | `TimeExtended` | `TimeSubOpcode` | Monotone/Echtzeit-/CPU-Uhren (`clock_gettime`), `nanosleep`, Millisekunden-Sleep, x86_64 `rdtscp` |
| `0xF1` | `SysExtended` | `SysSubOpcode` | `getpid` / `gettid`, `mmap` / `munmap` / `madvise`, `getentropy`, Umgebung/argv, Kontext-Slot-Operationen, I/O-Bereitschaftswarten, Stufen-Introspektion, Backtraces |
| `0xF2` | `MachExtended` | `MachSubOpcode` | Apple/Mach-Operationen: `vm_allocate` / `vm_deallocate` / `vm_protect`, Mach-Semaphore, `mach_wait_until` |
| `0xF3` | `SyncExtended` | `SyncSubOpcode` | Plattformübergreifendes `futex` / `__ulock_wait`, Spinlocks, Thread-Park/Unpark, Waitgroups, atomares RMW, Thread-/Compiler-Barrieren, TLS-Slot-Operationen |

Der Bytecode und die deklarierten Capabilities eines Cogs können offline validiert werden.
Diese Validierung beweist nicht die Abhängigkeiten des Interpreters oder der
erzeugten ausführbaren Datei. Host-Interpreter-Handler dürfen Basis-OS-Bibliotheken
verwenden; erzeugter AOT-Code muss die strikte zielseitige Grenze ohne libc
einhalten, und keine Stufe darf projektverfasste C/C++-Zwischenschichten für
Verum-Operationen verwenden. Beide Stufen müssen dieselbe deklarierte Operationssemantik
implementieren. Siehe die
[getrennten Host- und AOT-Artefaktprüfungen](/de/docs/architecture/no-libc-architecture).

## Siehe auch {#see-also}

- **[Laufzeitstufen](/de/docs/architecture/runtime-tiers)** — die
  Wahl zwischen Interpreter und AOT und wie θ+ mit beiden interagiert.
- **[Async & Nebenläufigkeit](/de/docs/language/async-concurrency)** —
  Scheduling und Joining auf Sprachebene.
- **[CBGR-Interna](/de/docs/architecture/cbgr-internals)** —
  Semantik von `MemoryContext`.
- **[Kontextsystem](/de/docs/language/context-system)** —
  Semantik von `CapabilityContext`.
- **[Fehlerbehandlung](/de/docs/language/error-handling)** —
  Semantik von `RecoveryContext` und der Supervisionsbaum.
- **[stdlib → runtime](/de/docs/stdlib/runtime)** — die benutzerseitigen
  APIs (`run`, `with_runtime`, `ExecutionEnv`, `Supervisor`, `Runtime`).
