---
sidebar_position: 3
title: core.diagnostics
description: "Schreibgeschützte Laufzeit-Introspektions-Fassade — PanicReport, CBGR-Allokationsansichten, Capability-Audit-Ring, Aufruf-Frames und Async-Task-Snapshots."
status: partial
status_detail: "core-tests/diagnostics verfügt über partielle Interpreter-Abdeckung für PanicReport, Location-Komposition und Panic-Kontext-Formatierung; asynchrone TaskInfo- und MemHeaderView-Laufzeit-Builder bleiben nachverfolgt."
locale: "de"
canonicalId: "stdlib/diagnostics"
canonicalSha256: "4d9a0e270849fc1a"
slug: "/de/docs/stdlib/diagnostics"
---

# `core.diagnostics` {#core-diagnostics}

`core.diagnostics` ist Verums benutzerseitige Observability-Fassade (Ring 4, `language-services`, definiert in `core/diagnostics.vr`). Sie bündelt schreibgeschützte Introspektions-Schnittstellen aus drei unteren Schichten zu einem stabilen Importziel und ergänzt `PanicReport` zum Zusammenstellen mehrschichtiger Panic-Dumps:

| Quellmodul | Ring | Durch `core.diagnostics` re-exportierte Schnittstelle |
| --- | --- | --- |
| `core.base.panic` | 0 (`primitive`) | `PanicInfo`, `Location` |
| `core.mem.diagnostics` | 1 (`platform`) | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count`, `CallFrame`, `current_call_stack` |
| `core.mem.cap_audit` / `core.mem.cap_audit_ring` | 1 (`platform`) | `CapEvent`, `CapEventKind`, `CAP_AUDIT_RING_CAPACITY`, `record_*`-Hilfsfunktionen, Ring-Commit-/Abfrage-/Umschaltfunktionen |
| `core.async.diagnostics` | 3 (`runtime`) | `TaskInfo`, `TaskLifecycleState` |

Importieren Sie über `mount` aus `core.diagnostics`, statt direkt auf die schichtlokalen Module zuzugreifen, damit Anwendungs- und Panic-Hook-Code gegenüber internen Layout-Änderungen abgeschirmt bleibt.

## Designgarantien {#design-guarantees}

- **Schreibgeschützte Snapshots.** Jeder Diagnosetyp ist ein By-Value-Metadaten-Snapshot. Keiner legt veränderlichen Laufzeitzustand, rohe Task-Continuations, Futures oder `&unsafe T`-Nutzlastzeiger offen, die CBGR oder asynchrone Abbrüche umgehen könnten.
- **Thread-übergreifend sicher.** Snapshot-Werte enthalten keine ausgeliehenen Referenzen auf einen abgestürzten Stack oder einen aktiven Executor-Frame, sodass Berichte sicher Thread-Grenzen überschreiten und in Logs serialisiert werden können.
- **Optionale Laufzeitkosten.** Re-Exports kosten nichts, wenn sie nicht referenziert werden, und der Capability-Audit-Ring startet deaktiviert hinter einem atomaren Gate (`enable_cap_audit` / `disable_cap_audit`), sodass der CBGR-Hot-Path sein Validierungsbudget von unter 15 ns einhält.

## Ein Diagnose-Primitiv wählen {#choosing-a-diagnostic-primitive}

| Bedarf | Primitiv | Hinweise |
| --- | --- | --- |
| Panic-Site-Dump mit kombiniertem Thread-, Task- und CBGR-Kontext zusammenstellen | `PanicReport` (`PanicReport.from_info`, `format_panic_context`) | Kompaktes einzeiliges `Display` für OOM-Pfade; mehrteiliger Dump für Absturzlogs |
| CBGR-Allokationsheader oder Anzahl aktiver Allokationen inspizieren | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count` | Schreibgeschützte By-Value-Snapshots ohne Offenlegung von `&unsafe`-Nutzlastzeigern |
| CBGR-Capability-Prüfungen bei Bedarf auditieren | `CapEvent`, `CapEventKind`, `enable_cap_audit` / `disable_cap_audit` | Standardmäßig hinter einem atomaren Gate deaktiviert, um den Hot-Path unter 15 ns nicht zu beeinträchtigen |
| Aufruf-Frames vom innersten zum äußersten erfassen | `CallFrame`, `current_call_stack(skip)` | Übergeben Sie `1`, um den Panic-Hook-Frame zu überspringen, oder `0`, um an der Erfassungsstelle zu beginnen |
| Metadaten asynchroner Executor-Tasks als Snapshot festhalten | `TaskInfo`, `TaskLifecycleState` | Thread-übergreifend sicherer Metadaten-Snapshot ohne Ausleihen aktiver Continuations |
| Kontinuierliche Produktionszähler, Histogramme oder verteilte Spans | [`core.metrics`](/de/docs/stdlib/metrics) / [`core.tracing`](/de/docs/stdlib/tracing) | Nutzen Sie operative Telemetrie-Module statt absturzbezogener Diagnose-Snapshots |

## Schnellstart {#quick-start}

Erstellen Sie einen `PanicReport` aus einer `PanicInfo`, ergänzen Sie verfügbaren Thread-, Task-, CBGR- oder Aufruf-Stack-Kontext und formatieren Sie ihn entweder als kompakten einzeiligen Log-Eintrag (`Display`) oder als mehrteiligen Dump (`format_panic_context`):

```verum
mount core.diagnostics.{PanicReport, PanicInfo, Location};

fn main() {
    let info = PanicInfo {
        message: "index out of bounds".clone(),
        location: Maybe.Some(Location.new("src/buffer.vr".clone(), 42, 13)),
    };

    let report = PanicReport.from_info(info)
        .with_thread_name("worker-3".clone());

    // Einzeilige Zusammenfassung über Display:
    // [FATAL] panic[msg=index out of bounds,thread=worker-3]
    print(f"[FATAL] {report}");

    // Mehrteiliger eingerückter Dump:
    print(report.format_panic_context());
}
```

## `PanicReport` {#panicreport}

`PanicReport` ist der zusammensetzende Record-Typ der Fassade für Panic-Site-Dumps. Nur `info` ist verpflichtend; jedes andere Feld bildet Kontext ab, der an der Panic-Stelle vorhanden sein kann oder nicht (synchroner Code vs. Executor-Task vs. CBGR-Zeigerverletzung).

```verum
public type PanicReport is {
    public info: PanicInfo,
    public task: Maybe<TaskInfo>,
    public header: Maybe<MemHeaderView>,
    public call_stack: List<CallFrame>,
    public thread_name: Text,
};
```

| Feld | Bedeutung |
| --- | --- |
| `info` | Immer vorhanden. Panic-Nachricht und optionale Quellposition (`Location`). |
| `task` | Async-Task-Snapshot, wenn die Panic innerhalb eines Executor-gesteuerten Tasks mit verfügbarer Task-Diagnose aufgetreten ist. |
| `header` | CBGR-Allokations-Snapshot, wenn eine Zeigeroperation (Use-after-Free, Capability-Verletzung) die Panic ausgelöst hat und Zugriff auf den `AllocationHeader` hatte. |
| `call_stack` | Aufruf-Frames in Reihenfolge vom innersten zum äußersten (passend zu `current_call_stack`). Leer, wenn das Frame-Walking nicht verfügbar ist oder übersprungen wurde. |
| `thread_name` | OS-Thread-Bezeichnung, sofern gesetzt. Ein leerer `Text` wird als unbenannt behandelt. |

### Konstruktoren, Builder und Prädikate {#constructors-builders-and-predicates}

```verum
implement PanicReport {
    public fn from_info(info: PanicInfo) -> PanicReport;

    public fn with_task(mut self, task: TaskInfo) -> PanicReport;
    public fn with_header(mut self, header: MemHeaderView) -> PanicReport;
    public fn with_call_stack(mut self, frames: List<CallFrame>) -> PanicReport;
    public fn with_thread_name(mut self, name: Text) -> PanicReport;

    public fn has_task(&self) -> Bool;
    public fn has_header(&self) -> Bool;
    public fn has_thread_name(&self) -> Bool;
    public fn has_call_stack(&self) -> Bool;

    public fn format_panic_context(&self) -> Text;
}
```

- `from_info(info)` erzeugt einen minimalen Bericht, bei dem `task` und `header` `Maybe.None` sind, `call_stack` leer ist und `thread_name` leer ist (`has_*()` geben alle `false` zurück).
- `with_thread_name("")` belässt den Rückgabewert von `has_thread_name()` bei `false`.
- `with_call_stack(current_call_stack(1))` überspringt den Panic-Hook-Frame selbst; übergeben Sie `0`, um beim Erfassungsaufruf zu beginnen.

### Formatierungsprotokolle {#formatting-protocols}

- **`format_panic_context(&self) -> Text`** erzeugt einen mehrteiligen Dump, beginnend mit `PanicReport at panic site:`, mit um zwei Leerzeichen eingerückten Abschnitten in der Reihenfolge: `panic`, `at` (wenn `info.location()` `Some` ist), `thread`, `task` (über `TaskInfo.format_panic_context`), `header` (über `MemHeaderView.format_panic_context`) und `call stack` (`#0`, `#1`, …). Da ein besitzender `Text` aufgebaut wird, sollten Panic-Handler im OOM-Pfad `Display` oder einzelne Komponenten-Formatter bevorzugen.
- **`Display`** gibt eine einzelne, log-freundliche Zeile aus: `panic[msg=<msg>,thread=<name>,task=<id>,alloc_gen=<gen>]`, wobei jedes fehlende optionale Segment weggelassen wird.
- **`Debug`** gibt einen mehrzeiligen strukturierten Dump aus, der an die `Debug`-Implementierung jeder vorhandenen Komponente delegiert.

## Panic-Identität (`PanicInfo` und `Location`) {#panic-identity-panicinfo-and-location}

Re-exportiert aus `core.base.panic`:

```verum
public type Location is {
    public file: Text,
    public line: Int,
    public column: Int,
};

public type PanicInfo is {
    public message: Text,
    public location: Maybe<Location>,
};
```

| Typ / Methode | Signatur / Verhalten |
| --- | --- |
| `Location.new` | `fn new(file: Text, line: Int, column: Int) -> Location` |
| `Location` (`Display`, `Debug`) | Formatiert als `file:line:column`. |
| `PanicInfo.new` | `fn new(message: Text, location: Maybe<Location>) -> PanicInfo` |
| `PanicInfo.message` | `fn message(&self) -> &Text` |
| `PanicInfo.location` | `fn location(&self) -> Maybe<&Location>` |
| `PanicInfo` (`Debug`) | Formatiert als `PanicInfo { message: ..., at file:line:column }` (lässt `at` weg, wenn `location` `Maybe.None` ist). |

## CBGR-Allokations-Introspektion (`MemHeaderView`) {#cbgr-allocation-introspection-memheaderview}

Re-exportiert aus `core.mem.diagnostics`, erfasst `MemHeaderView` einen konsistenten Acquire-geordneten Snapshot eines 32-Byte-CBGR-`AllocationHeader`, ohne einen Rohzeiger auf Benutzerdaten preiszugeben.

```verum
public type MemHeaderView is {
    public generation: UInt32,
    public epoch: UInt16,
    public capabilities: UInt16,
    public size: UInt32,
    public alignment: UInt32,
    public type_id: UInt32,
    public flags: UInt32,
    public ref_count: UInt32,
};
```

| Eintrag | Signatur / Verhalten |
| --- | --- |
| `MemHeaderView.from_header` | `fn from_header(header: &AllocationHeader) -> MemHeaderView` — lädt `generation`/`epoch` über den Acquire-Fast-Path und erstellt einen Snapshot von Capabilities, Layout-Feldern, Flags und Referenzzähler. |
| `MemHeaderView.from_user_ptr` | `unsafe fn from_user_ptr(ptr: &unsafe Byte) -> MemHeaderView` — geht um `HEADER_SIZE` (32 Bytes) von einem CBGR-verwalteten Benutzerzeiger zurück. |
| `header_view_of` | `unsafe fn header_view_of(ptr: &unsafe Byte) -> Maybe<MemHeaderView>` — gibt `Maybe.None` für einen Nullzeiger zurück; erstellt andernfalls einen Snapshot des Headers hinter `ptr`. Empfohlener Einstiegspunkt für Panic-Hooks. |
| `generation(&self)` / `flags(&self)` | Zugriffsfunktionen mit Rückgabetyp `UInt32`. |
| `can_read(&self)` / `can_write(&self)` / `can_mutate(&self)` / `can_revoke(&self)` | Capability-Bit-Prädikate (`CAP_READ`, `CAP_WRITE`, `CAP_MUTABLE`, `CAP_REVOKE`). |
| `total_bytes(&self)` | `HEADER_SIZE + self.size as Int` (Header- plus Nutzlast-Bytes). |
| `format_panic_context(&self)` | Um zwei Leerzeichen eingerückter CBGR-Header-Block für Panic-Dumps. |
| `Display` / `Debug` | Einzeiliges `alloc[gen=...,epoch=...,size=...,cap=0x...,refs=...]` (`Display`) und mehrzeilige Feldaufschlüsselung (`Debug`). |
| `live_allocations()` | `fn live_allocations() -> List<MemHeaderView>` — formatstabile Aufzählungsgrenze. |
| `live_allocation_count()` | `fn live_allocation_count() -> Int` — formatstabile Zählergrenze für aktive Allokationen. |

## Aufruf-Stacks (`CallFrame` und `current_call_stack`) {#call-stacks-callframe-and-currentcallstack}

Re-exportiert aus `core.mem.diagnostics`, repräsentiert `CallFrame` einen By-Value-Frame in einem Aufruf-Stack in der Reihenfolge vom innersten zum äußersten:

```verum
public type CallFrame is {
    public function: Text,
    public file: Text,
    public line: Int,
    public column: Int,
    public instruction_pointer: UInt64,
};
```

| Eintrag | Signatur / Verhalten |
| --- | --- |
| `CallFrame.from_ip` | `fn from_ip(ip: UInt64) -> CallFrame` — konstruiert einen nicht symbolisierten Frame aus einer rohen Rücksprungadresse oder einem VBC-Instruktions-Offset (`0` ist als Sentinel für „kein Frame“ reserviert). |
| `CallFrame.new` | `fn new(function: Text, file: Text, line: Int, column: Int, instruction_pointer: UInt64) -> CallFrame` — konstruiert einen symbolisierten Frame. |
| `is_symbolicated(&self)` | Gibt `true` zurück, wenn `function` nicht leer ist. |
| `Display` / `Debug` | `Display` formatiert `function (file:line:column)`, wenn symbolisiert, oder andernfalls `<unsymbolicated 0xIP>`. |
| `current_call_stack(skip)` | `fn current_call_stack(skip: Int) -> List<CallFrame>` — erfasst Frames in der Reihenfolge vom innersten zum äußersten und überspringt die obersten `skip` Frames. |

:::note{title="Grenzfunktionen in Erwartung von Laufzeit-Produzenten"}
`live_allocations()`, `live_allocation_count()` und `current_call_stack(skip)` sind formatstabile API-Grenzen, deren produzentenseitige Laufzeit-Hooks noch nicht verdrahtet sind. Bis der globale Allokationsindex-Sidecar sowie die Frame-Walker für Stufe 0 (VBC) / Stufe 1 (DWARF) implementiert sind, geben `live_allocations()` und `current_call_stack(_)` eine leere `List` zurück und `live_allocation_count()` gibt `0` zurück. Ein leeres Ergebnis bedeutet daher, dass der Produzent inaktiv ist, und nicht, dass null Allokationen oder Frames existieren.
:::

## CBGR-Capability-Audit-Ring (`CapEvent` und `CapEventKind`) {#cbgr-capability-audit-ring-capevent-and-capeventkind}

Während `MemHeaderView` den aktuellen Zustand einer Allokation als Snapshot festhält, zeichnet der Capability-Audit-Ring eine begrenzte Historie festgeschriebener CBGR-Zustandsübergänge zur forensischen Fehlersuche bei Use-after-Free-, Double-Revoke-, Capability-Narrowing- und Referenzzähler-Fehlern auf.

### `CapEventKind` {#capeventkind}

```verum
public type CapEventKind is
    | Revoke
    | Attenuate
    | RefIncr
    | RefDecr
    | GenBump
    | EpochAdvance;
```

Implementiert `Display` (Snake-Case-Namen: `revoke`, `attenuate`, `ref_incr`, `ref_decr`, `gen_bump`, `epoch_advance`), `Debug`, `PartialEq` und `Eq`.

| Variante | Aufgezeichneter Übergang |
| --- | --- |
| `Revoke` | Erfolgreiches `try_revoke`-CAS (Generation erhöht; fehlgeschlagene Races geben nichts aus). |
| `Attenuate` | Monotone Capability-Eingrenzung über `attenuate_capabilities`. |
| `RefIncr` | Slow-Path-Referenzzähler-Erhöhung (`&checked`-Borrows ändern `ref_count` nicht). |
| `RefDecr` | Verringerung des Referenzzählers. |
| `GenBump` | Explizites `increment_generation` bei Segment-Wiederverwendung. |
| `EpochAdvance` | Globaler Epochenfortschritt bei Generationsüberlauf (`ptr_id == 0`; Epochen-Delta wird in den Feldern `capabilities_before` / `capabilities_after` mitgeführt). |

### `CapEvent` {#capevent}

```verum
public type CapEvent is {
    public kind: CapEventKind,
    public seq: UInt64,
    public ptr_id: UInt64,
    public generation_before: UInt32,
    public generation_after: UInt32,
    public capabilities_before: UInt16,
    public capabilities_after: UInt16,
    public timestamp_ns: UInt64,
};
```

| Methode | Signatur / Verhalten |
| --- | --- |
| `CapEvent.new` | `fn new(kind, ptr_id, generation_before, generation_after, capabilities_before, capabilities_after, timestamp_ns) -> CapEvent` — konstruiert ein nicht festgeschriebenes Ereignis (`seq == 0`). |
| `sequence(&self)` | Gibt die vom Ring zugewiesene monotone Sequenznummer zurück (`0` vor dem Commit). |
| `is_committed(&self)` | Gibt `self.seq != 0` zurück. |
| `bumped_generation(&self)` | Gibt `true` für `CapEventKind.Revoke` und `CapEventKind.GenBump` zurück. |
| `modified_capabilities(&self)` | Gibt `true` für `CapEventKind.Revoke` und `CapEventKind.Attenuate` zurück. |
| `cleared_capabilities(&self)` | Gibt `self.capabilities_before & !self.capabilities_after` zurück. |
| `format_panic_context(&self)` | Um zwei Leerzeichen eingerückter Audit-Ereignisblock für Panic-Dumps. |
| `Display` / `Debug` | Einzeiliges `cap_event[seq=...,kind=...,ptr=0x...,gen=...->...,cap=0x...->0x...]` (`Display`) und mehrzeiliger Dump (`Debug`). |

### Ringpuffer-Steuerung, Recorder und Leser {#ring-buffer-controls-recorders-and-readers}

Unter stabilen Namen aus `core.mem.cap_audit_ring` re-exportiert:

| Eintrag | Signatur | Rolle |
| --- | --- | --- |
| `CAP_AUDIT_RING_CAPACITY` | `const CAP_AUDIT_RING_CAPACITY: Int = 256` | Feste Zweierpotenz-Slotkapazität des globalen Audit-Rings. |
| `enable_cap_audit` | `fn enable_cap_audit()` | Setzt das Laufzeit-Aufzeichnungsflag mittels Release-Store auf aktiviert (idempotent). |
| `disable_cap_audit` | `fn disable_cap_audit()` | Deaktiviert neue Commits; bereits festgeschriebene Ereignisse bleiben lesbar. |
| `cap_audit_is_enabled` | `fn cap_audit_is_enabled() -> Bool` | Relaxed-Hot-Path-Prüfung, ob die Aufzeichnung aktiv ist. |
| `commit_cap_event` | `fn commit_cap_event(event: CapEvent) -> UInt64` | Gibt `0` zurück, wenn deaktiviert; reserviert andernfalls eine monotone Sequenznummer, veröffentlicht in den lockfreien Slot-Ring und gibt die zugewiesene Sequenznummer zurück. |
| `recent_cap_events` | `fn recent_cap_events(n: Int) -> List<CapEvent>` | Erstellt einen Snapshot von bis zu `n` (begrenzt auf `CAP_AUDIT_RING_CAPACITY`) jüngsten festgeschriebenen Ereignissen in aufsteigender `seq`-Reihenfolge und überspringt dabei aktuell belegte oder überschriebene Slots. |
| `cap_event_count` | `fn cap_event_count() -> UInt64` | Gibt die höchste seit Prozessstart reservierte Sequenznummer zurück. |
| `record_revoke` | `fn record_revoke(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Zeichnet einen `CapEventKind.Revoke`-Übergang auf. |
| `record_attenuate` | `fn record_attenuate(ptr_id: UInt64, generation: UInt32, capabilities_before: UInt16, capabilities_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Zeichnet einen `CapEventKind.Attenuate`-Übergang auf. |
| `record_ref_incr` | `fn record_ref_incr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Zeichnet einen `CapEventKind.RefIncr`-Übergang auf. |
| `record_ref_decr` | `fn record_ref_decr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Zeichnet einen `CapEventKind.RefDecr`-Übergang auf. |
| `record_gen_bump` | `fn record_gen_bump(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Zeichnet einen `CapEventKind.GenBump`-Übergang auf. |
| `record_epoch_advance` | `fn record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Zeichnet einen globalen `CapEventKind.EpochAdvance`-Übergang auf. |

```verum
mount core.diagnostics.{
    enable_cap_audit, disable_cap_audit,
    record_attenuate, recent_cap_events,
};
mount core.mem.capability.{CAP_READ, CAP_WRITE};

fn inspect_recent_capability_events() {
    enable_cap_audit();

    let _seq = record_attenuate(
        0x1000,
        1,
        CAP_READ | CAP_WRITE,
        CAP_READ,
        0,
    );

    let events = recent_cap_events(16);
    for event in events {
        print(f"{event}");
    }

    disable_cap_audit();
}
```

## Introspektion asynchroner Tasks (`TaskInfo` und `TaskLifecycleState`) {#async-task-introspection-taskinfo-and-tasklifecyclestate}

Re-exportiert aus `core.async.diagnostics`, bieten diese Typen eine typgelöschte Projektion des Executor-Task-Zustands, die sich für heterogene Task-Tabellen und Panic-Berichte eignet.

### `TaskLifecycleState` {#tasklifecyclestate}

```verum
public type TaskLifecycleState is
    | Pending
    | Running
    | Parked
    | Completed
    | Cancelled
    | Failed;
```

Implementiert `Display` (Kleinschreibung: `pending`, `running`, `parked`, `completed`, `cancelled`, `failed`), `Debug`, `PartialEq` und `Eq`. `Completed`, `Cancelled` und `Failed` sind Endzustände.

### `TaskInfo` {#taskinfo}

Alle fünf Felder von `TaskInfo` sind privat; konstruieren Sie Werte über `TaskInfo.new` und lesen Sie Felder über die folgenden öffentlichen Getter:

```verum
public type TaskInfo is {
    id: TaskId,
    state: TaskLifecycleState,
    name: Text,
    poll_count: Int,
    last_error: Text,
};
```

| Methode | Signatur / Verhalten |
| --- | --- |
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` |
| `id(&self)` | Gibt `&TaskId` zurück (rufen Sie `.as_int()` für die numerische Task-ID auf). |
| `state(&self)` | Gibt `&TaskLifecycleState` zurück — der aktuelle Lebenszykluszustand des Tasks. |
| `name(&self)` | Gibt `&Text` zurück — der Diagnosename des Tasks (leer, wenn unbenannt). |
| `poll_count(&self)` | Gibt `Int` zurück — Gesamtzahl der bisher vom Task abgeschlossenen Polls. |
| `last_error(&self)` | Gibt `&Text` zurück — zuletzt aufgezeichnete Fehlerbeschreibung (leer, wenn keine vorhanden). |
| `is_terminal(&self)` | Gibt `true` für `Completed`, `Cancelled` oder `Failed` zurück; `false` für `Pending`, `Running` oder `Parked`. |
| `format_panic_context(&self)` | Um zwei Leerzeichen eingerückter Async-Task-Block (enthält `last_error`, wenn nicht leer). |
| `Display` / `Debug` | Einzeiliges `task[id=...,state=...,polls=...,name=...]` (`Display`) und mehrzeiliger strukturierter Dump (`Debug`). |

## Konformitätsstatus {#conformance-status}

| Modul | Status | Konformitätssuite |
| --- | --- | --- |
| `core/diagnostics.vr` | **partial** | [core-tests/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/diagnostics) — deckt `PanicReport.from_info`, `with_thread_name`, `has_*`-Prädikate, `format_panic_context`, `Display`/`Debug` und `Location`-Komposition im Interpreter ab. Integrationspfade für `with_task`, `with_header` und aktives `with_call_stack`, übergreifende Capability-Audit-Tests sowie native AOT-Parität bleiben offen. |

Siehe [Statuskonvention](/de/docs/stdlib/status-convention) für die Definitionen der Bezeichnungen.

## Verwandte Dokumentation {#related-documentation}

- [`core.mem`](/de/docs/stdlib/mem) — CBGR-Allokator, `AllocationHeader` und Capability-Masken.
- [`core.async`](/de/docs/stdlib/async) — Tasks, Executoren, Nurseries und Abbruch (Cancellation).
- [`core.tracing`](/de/docs/stdlib/tracing) — OpenTelemetry-kompatibles verteiltes Tracing.
- [`core.metrics`](/de/docs/stdlib/metrics) — Prometheus-kompatible Zähler, Gauges und Histogramme.
- [Absturzdiagnose](/de/docs/tooling/diagnostics) — Absturzberichte auf Toolchain-Ebene und `verum diagnose`.
