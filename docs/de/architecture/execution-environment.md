---
sidebar_position: 9
title: "Ausführungsumgebung (θ+)"
description: "Wie Speicher, Capabilities, Fehlerbehebung und Nebenläufigkeit in einer Laufzeitstruktur vereinheitlicht werden – die Interna der Verum-Laufzeit, dokumentiert anhand der Implementierung."
locale: "de"
canonicalId: "architecture/execution-environment"
canonicalSha256: "ea6c06aade91374f"
slug: "/de/docs/architecture/execution-environment"
---

# Vereinheitlichte Ausführungsumgebung (θ+) {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv` hält die Speichereinstellungen,
Capability-Bindungen, den Wiederherstellungszustand und die Task-Identität einer
explizit erzeugten Ausführungsumgebung. `ExecutionEnv.new()` erzeugt eine
eigenständige Wurzel (Root). `core.runtime.run` übergibt einem synchronen
Callback eine frische Wurzel als `&mut ExecutionEnv`. Behalten Sie die Ausleihe
(Borrow) innerhalb des Callbacks. `fork()` erzeugt ein Kind mit eigener
Identität und einer Verknüpfung zur Eltern-ID.

## Umgebungsfelder {#environment-fields}

| Abschnitt | Inhalt |
| --- | --- |
| Header | Umgebungs-ID, Erstellungszeitpunkt, Eltern-ID, Flags |
| `MemoryContext` | CBGR-Stufe, Allokator, Generationen-Tracker, Send-Boundary-Zustand |
| `CapabilityContext` | Kontext-Slots und dynamische Bindungen |
| `RecoveryContext` | Supervisor, Circuit-Breaker, Retry-Richtlinien, verzögerte Handler |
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

Eine eigenständige Wurzel besitzt keinen angehängten Allokator. Eine
konfigurierte Umgebung leiht den Allokator von ihrem besitzenden Profil.

### Laufzeit-Sicherheitsstufen (CBGR) {#runtime-safety-tiers-cbgr}

`detect_optimal_tier()` wählt die Umgebungseinstellung für den aktuellen Build.

Die pro Referenz tatsächlich vom Compiler zugewiesene Stufe ist das
dreiwertige `CbgrTier` in `crates/verum_cbgr`; siehe
[Laufzeitstufen](/de/docs/architecture/runtime-tiers), warum die beiden nicht
deckungsgleich sind. Die vier folgenden Varianten bilden das eigene Enum dieses
Felds:

| Variante          | Overhead pro Dereferenzierung                   | Garantie                                           |
|-------------------|-------------------------------------------------|----------------------------------------------------|
| `Tier0_Full`      | ≤ 15 ns Ziel (1,2–1,7 ns für Gen+Epoch)         | Vollständiges CBGR: Generation + Epoch + Bounds    |
| `Tier1_Epoch`     | 1,2–1,7 ns                                      | Nur Generation + Epoch                             |
| `Tier2_Gen`       | < Tier1_Epoch                                   | Nur Generation                                     |
| `Tier3_Unchecked` | 0 ns                                            | Keine Laufzeitprüfungen (erfordert `unsafe`)       |

Der Compiler wählt pro Referenz die kleinste Stufe, deren Korrektheit er
beweisen kann. Siehe [CBGR-Interna](/de/docs/architecture/cbgr-internals) für
die Escape-Analyse, die diese Auswahl steuert.

### Fork-Semantik (Kind-Tasks) {#fork-semantics-child-tasks}

```verum
@inline
public fn fork(&self) -> MemoryContext {
    Self {
        cbgr_tier:           self.cbgr_tier,
        allocator:           self.allocator,
        gen_tracker:         GenTracker.new(),   // frische Generation
        send_boundary:       true,                // markiert Task-Übergang
        send_boundary_count: 0,
    }
}
```

Ein Kind erbt den Allokator und startet mit seinem eigenen Generationen-Tracker.
Der Fork setzt sein `send_boundary`-Flag.

Jede `Shared<T>`-Allokation trägt ihre eigenen Strong- und Weak-Zähler. Ein
neuer Eigentümer beginnt mit einem Strong-Zähler von eins. Das Klonen des
Eigentümers erhöht diesen Zähler auf zwei. Verlässt der geklonte Eigentümer
seinen Block, kehrt der Zähler auf eins zurück.

## Säule 2 — `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Bereitstellen und Abrufen eines Werts {#providing-and-retrieving-a-value}

Erzeugen Sie ein `CapabilityLoan<T>` aus einem vorhandenen Wert und übergeben
Sie eine Referenz auf diesen Halter an `provide`. Eine Bindung hält den Halter
ausgeliehen. Sowohl der Halter als auch sein Wert müssen über die letzte
Verwendung der Umgebung hinaus leben. `get<T>()` liefert `Maybe<&T>` zurück und
prüft den angeforderten Typ gegen den vom Halter registrierten Typ. Ein
anderer Record mit identischen Feldern ist ein anderer Typ. Die native
Kompilierung dieses geprüften Nachschlagens endet derzeit beim
Laufzeit-Typtest. Der Interpreter unterstützt es in aus dem Quelltext
kompiliertem sowie in gespeichertem Bytecode.

### Nummerierte Slots {#numbered-slots}

`set_slot` installiert einen typisierten Halter an einem expliziten Index.
`get_slot<T>` prüft die Slot-Grenzen und den aufgezeichneten Typ. Nummerierte
Einträge und dynamische Einträge besitzen getrennte Maps. Ein Nachschlagen kann
`Maybe.None` zurückgeben, ohne auf einen Wert zuzugreifen.

### Forking von Bindungen {#forking-bindings}

`fork()` kopiert beide Bindungstabellen. Eltern- und Kind-Umgebung können
denselben bereitgestellten Wert lesen. Das Ersetzen einer Bindung des Kindes
lässt die Tabelle des Elternteils unverändert. Der ursprüngliche Halter muss
lebendig bleiben, solange eine der beiden Tabellen auf ihn verweist.

## Säule 3 — `RecoveryContext` {#pillar-3-recoverycontext}

Fehlertoleranz, integriert in den Supervisionsbaum. Das entscheidende Detail
ist, dass die häufigen Fälle **inline** gespeichert werden, nicht auf dem Heap:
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

### `InlineCircuitBreaker` — 64 Bytes {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type InlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // bis zu 24 Zeichen Inline-Name
    state: UInt8,                          // 0=Closed, 1=Open, 2=HalfOpen
    failure_count:       UInt16,
    success_count:       UInt16,           // für Half-Open-Testphase
    failure_threshold:   UInt16,
    required_successes:  UInt16,
    timeout_ms:          UInt32,
    last_transition_ms:  UInt32,
    _padding:            [Byte; 18],
};
```

Jede Umgebung besitzt acht kompakte Breaker-Slots und eine Überlauftabelle.
Ein kompakter Slot kann einen Namen mit bis zu 24 UTF-8-Bytes, 16-Bit-Fehler-
und Versuchszähler sowie eine 32-Bit-Abkühlzeit in Millisekunden aufnehmen.
Umfangreichere Richtlinien, längere Namen und zusätzliche Einträge verwenden die
Tabelle. Das Nachschlagen eines nicht registrierten Namens liefert
`Maybe.None`.

### `InlineRetryPolicy` — 32 Bytes {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type InlineRetryPolicy is {
    type_id_hash:       UInt64,   // verwendet für Nachschlagen pro Fehlertyp
    max_attempts:       UInt16,
    current_attempt:    UInt16,
    backoff_strategy:   UInt8,    // 0=Fixed, 1=Linear, 2=Exponential
    backoff_base_ms:    UInt16,
    backoff_max_ms:     UInt16,
    jitter_factor:      UInt8,    // 0-255 = 0%-100%
    _padding:           [Byte; 12],
};
```

Vier Slots halten Inline-Retry-Richtlinien. Die optionale Überlauf-Map gehört
zur Umgebung.

### Vererbungsregeln {#inheritance-rules}

Ein Kind erbt den Supervisor und die Retry-Einstellungen. Es beginnt mit einer
leeren Breaker-Tabelle und einem leeren Defer-Stack. Das Elternteil behält
seine eigenen Tabellen.

### Verzögerte Handler {#deferred-handlers}

`push_defer` registriert ein `fn()` auf dieser Umgebung. `run_defers()` entfernt
Handler in umgekehrter Registrierungsreihenfolge und ruft jeden genau einmal
auf. Dieser explizite Stack kann unabhängig vom lexikalischen `defer` der
Sprache genutzt werden.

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

Eine neu erzeugte Umgebung besitzt ihre eigene Task-ID. Ein Fork zeichnet die
Elternidentität auf, erbt konfigurierte Dienste und startet mit eigenem
Task-lokalem Speicher. Eine eigenständige Wurzel lässt Executor und I/O-Treiber
leer.

## Isolationsmodelle {#isolation-models}

`Shared`, `SendOnly` und `Full` sind Umgebungseinstellungen. Das Setzen einer
Isolations- oder Prioritätsüberschreibung in einer `SupervisorSpawnConfig`
beschreibt ein bereichsgebundenes Kind. Die abgelöste Einreichungs-API gibt das
Future derzeit für Einstellungen an den Aufrufer zurück, die ihr Scheduler nicht
anwenden kann.

## Laufzeitprofile {#runtime-profiles}

`core/runtime/mod.vr` stellt **fünf Laufzeitprofile** bereit, die über
`@cfg(runtime = "…")` ausgewählt werden. Jedes Profil tauscht die
Executor-Implementierung aus, aber unter jedem Profil arbeitet ein θ+.

| Profil           | Wann verwenden                                 | Einschränkungen                                  |
|------------------|------------------------------------------------|--------------------------------------------------|
| `full`           | Server, Multi-Core-Anwendungen                 | Work-Stealing-Executor, Threads, Heap            |
| `single_thread`  | WASM, Browser, Single-Thread-Bereitstellungen   | Single-Thread-Executor, Heap                     |
| `no_async`       | Batch-Werkzeuge, CLIs                          | Nur blockierende I/O, keine Futures              |
| `no_heap`        | Echtzeit, sicherheitskritisch                  | Nur Stack-Allokation, kein Heap                  |
| `embedded`       | Mikrocontroller, Freestanding                  | Minimale Intrinsics, keine Stdlib jenseits von Core |

Ein Programm, das mehr verlangt, als das gewählte Profil unterstützt, führt zu
einem **Kompilierfehler**, nicht zu einem Laufzeitfehler. `verum build`
verweigert das Linken gegen `runtime = "no_heap"`, wenn eine transitive
Abhängigkeit `Heap<T>` verwendet.

## Gültigkeitsbereich und Task-Lebenszyklus {#scope-and-task-lifecycle}

`core.runtime.is_initialized()` meldet, ob der aufrufende Thread in einen
expliziten Umgebungsbereich eingetreten ist. `run` und `run_operation` halten ein
Frame-Token, bis der synchrone Callback abgeschlossen ist. Verschachtelte
Bereiche betreten ihre eigenen Frames. Bei Rückkehr oder Unwind stellt der
Interpreter die vorhergehenden Thread-lokalen Kontext-Slots wieder her. Ein
nativer Unwind kann weiterhin fehlschlagen, bevor er den Callback erreicht.

`SupervisorSpawnConfig.apply_to_env(parent.fork())` wendet typisierte Bindungen
und unterstützte Umgebungseinstellungen auf ein bereichsgebundenes Kind an. Die
zurückgegebene Umgebung behält ihre Provider-Ausleihen und bleibt in deren
Gültigkeitsbereich. Die abgelöste Einreichung verwendet die aktive `AsyncRuntime`
und ein typisiertes `JoinHandle`. Eine abgelehnte Einreichung gibt ihr
ursprüngliches Future über `ConfiguredSpawnError` zurück. Siehe die
[Laufzeitreferenz der Standardbibliothek](/de/docs/stdlib/runtime#execution-environment-runtime-env).

Dependency-Injection auf Sprachebene und asynchrones Polling besitzen eigene
APIs. Eine Anwendung kann explizite Capability-Bindungen unabhängig von
`provide` und `using` nutzen.

## Bytecode und die Betriebssystemgrenze {#zero-ffi-execution-path}

Die Laufzeit modelliert Betriebssystemoperationen über **VBC-Intrinsics/-Opcodes**.
Die Tabelle beschreibt die Bytecode-Grenze; sie legt nicht fest, wie ein
Interpreter-Handler oder ein natives Lowering das Betriebssystem erreicht:

| Subsystem | Intrinsic                   | VBC-Opcode |
|-----------|-----------------------------|-----------:|
| Speicher  | `sys.mmap`, `sys.munmap`    | `0xF1`     |
| Synchr.   | `sys.futex`, `sys.atomic_*` | `0xF2`     |
| I/O       | `sys.io_uring_enter`, `sys.kqueue`, IOCP | `0xF4` |
| Zeit      | `sys.clock_gettime`         | `0xF5`     |

Der Bytecode eines Cog und seine deklarierten Capabilities können offline
validiert werden. Diese Validierung beweist nicht die Abhängigkeiten des
Interpreters oder der erzeugten ausführbaren Datei. Host-Interpreter-Handler
dürfen libc verwenden; erzeugter AOT-Code muss die strikte Zielgrenze einhalten.
Beide müssen dieselbe deklarierte Operationssemantik implementieren. Siehe die
[getrennten Host- und AOT-Artefaktprüfungen](/de/docs/architecture/no-libc-architecture).

## Siehe auch {#see-also}

- **[Laufzeitstufen](/de/docs/architecture/runtime-tiers)** – die Wahl zwischen
  Interpreter und AOT und wie θ+ mit beiden interagiert.
- **[Async & Nebenläufigkeit](/de/docs/language/async-concurrency)** –
  Scheduling und Joining auf Sprachebene.
- **[CBGR-Interna](/de/docs/architecture/cbgr-internals)** –
  Semantik von `MemoryContext`.
- **[Kontextsystem](/de/docs/language/context-system)** –
  Semantik von `CapabilityContext`.
- **[Fehlerbehandlung](/de/docs/language/error-handling)** –
  Semantik von `RecoveryContext` und der Supervisionsbaum.
- **[stdlib → runtime](/de/docs/stdlib/runtime)** – die benutzerseitigen APIs
  (`Runtime`, `Supervisor`, `block_on`).
