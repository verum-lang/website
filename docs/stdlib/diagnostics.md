---
sidebar_position: 3
title: core.diagnostics
description: Read-only runtime introspection umbrella — PanicReport, CBGR allocation views, capability audit ring, call frames, and async task snapshots.
status: partial
status_detail: "core-tests/diagnostics carries partial interpreter coverage over PanicReport, Location composition, and panic-context formatting; async TaskInfo and MemHeaderView runtime builders remain tracked."
---

# `core.diagnostics`

`core.diagnostics` is Verum's user-facing observability umbrella (Ring 4, `language-services`, defined in `core/diagnostics.vr`). It composes read-only introspection surfaces from three lower layers into one stable import target and adds `PanicReport` for assembling multi-layer panic dumps:

| Source module | Ring | Surface re-exported by `core.diagnostics` |
| --- | --- | --- |
| `core.base.panic` | 0 (`primitive`) | `PanicInfo`, `Location` |
| `core.mem.diagnostics` | 1 (`platform`) | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count`, `CallFrame`, `current_call_stack` |
| `core.mem.cap_audit` / `core.mem.cap_audit_ring` | 1 (`platform`) | `CapEvent`, `CapEventKind`, `CAP_AUDIT_RING_CAPACITY`, `record_*` helpers, ring commit/query/toggle functions |
| `core.async.diagnostics` | 3 (`runtime`) | `TaskInfo`, `TaskLifecycleState` |

Mount from `core.diagnostics` rather than reaching into the layer-local modules so application and panic-hook code remains insulated from internal layout changes.

## Design guarantees

- **Read-only snapshots.** Every diagnostic type is a by-value metadata snapshot. None exposes mutable runtime state, raw task continuations, futures, or `&unsafe T` payload pointers that could bypass CBGR or async cancellation.
- **Cross-thread safe.** Snapshot values contain no borrowed references into a panicked stack or live executor frame, so reports can cross thread boundaries and serialize into logs safely.
- **Opt-in runtime cost.** Re-exports cost nothing when unreferenced, and the capability-audit ring starts disabled behind an atomic gate (`enable_cap_audit` / `disable_cap_audit`) so the CBGR hot path keeps its sub-15 ns validation budget.

## Choosing a diagnostic primitive {#choosing-a-diagnostic-primitive}

| Need | Primitive | Notes |
| --- | --- | --- |
| Assemble a panic-site dump combining thread, task, and CBGR context | `PanicReport` (`PanicReport.from_info`, `format_panic_context`) | Compact single-line `Display` for OOM paths; multi-section dump for crash logs |
| Inspect CBGR allocation headers or live allocation counts | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count` | Read-only by-value snapshots without exposing `&unsafe` payload pointers |
| Audit CBGR capability checks on demand | `CapEvent`, `CapEventKind`, `enable_cap_audit` / `disable_cap_audit` | Disabled by default behind an atomic gate to keep the sub-15 ns hot path unaffected |
| Capture innermost-first call frames | `CallFrame`, `current_call_stack(skip)` | Pass `1` to skip the panic-hook frame or `0` to start at the capture site |
| Snapshot async executor task metadata | `TaskInfo`, `TaskLifecycleState` | Cross-thread safe metadata snapshot without borrowing live continuations |
| Continuous production counters, histograms, or distributed spans | [`core.metrics`](/docs/stdlib/metrics) / [`core.tracing`](/docs/stdlib/tracing) | Use operational telemetry crates rather than crash-time diagnostic snapshots |

## Quick start {#quick-start}

Construct a `PanicReport` from a `PanicInfo`, layer on whatever thread, task, CBGR, or call-stack context is available, and format it either as a compact single-line log entry (`Display`) or a multi-section dump (`format_panic_context`):

```verum
mount core.diagnostics.{PanicReport, PanicInfo, Location};

fn main() {
    let info = PanicInfo {
        message: "index out of bounds".clone(),
        location: Maybe.Some(Location.new("src/buffer.vr".clone(), 42, 13)),
    };

    let report = PanicReport.from_info(info)
        .with_thread_name("worker-3".clone());

    // Single-line summary via Display:
    // [FATAL] panic[msg=index out of bounds,thread=worker-3]
    print(f"[FATAL] {report}");

    // Multi-section indented dump:
    print(report.format_panic_context());
}
```

## `PanicReport`

`PanicReport` is the umbrella's composing record for panic-site dumps. Only `info` is mandatory; every other field reflects context that may or may not exist at the panic site (synchronous code vs. executor task vs. CBGR pointer violation).

```verum
public type PanicReport is {
    public info: PanicInfo,
    public task: Maybe<TaskInfo>,
    public header: Maybe<MemHeaderView>,
    public call_stack: List<CallFrame>,
    public thread_name: Text,
};
```

| Field | Meaning |
| --- | --- |
| `info` | Always present. Panic message and optional source `Location`. |
| `task` | Async task snapshot when the panic occurred inside an executor-driven task with task diagnostics available. |
| `header` | CBGR allocation snapshot when a pointer operation (use-after-free, capability violation) triggered the panic and had access to the `AllocationHeader`. |
| `call_stack` | Call frames in innermost-first order (matching `current_call_stack`). Empty when frame walking is unavailable or skipped. |
| `thread_name` | OS thread label when set. Empty `Text` is treated as unnamed. |

### Constructors, builders, and predicates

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

- `from_info(info)` creates a minimal report where `task` and `header` are `Maybe.None`, `call_stack` is empty, and `thread_name` is empty (`has_*()` all return `false`).
- `with_thread_name("")` leaves `has_thread_name()` returning `false`.
- `with_call_stack(current_call_stack(1))` skips the panic-hook frame itself; pass `0` to start at the capture call.

### Formatting protocols

- **`format_panic_context(&self) -> Text`** renders a multi-section dump starting with `PanicReport at panic site:`, with two-space indented sections in order: `panic`, `at` (when `info.location()` is `Some`), `thread`, `task` (via `TaskInfo.format_panic_context`), `header` (via `MemHeaderView.format_panic_context`), and `call stack` (`#0`, `#1`, …). Because it builds an owned `Text`, OOM-path panic handlers should prefer `Display` or individual component formatters.
- **`Display`** emits a single log-friendly line: `panic[msg=<msg>,thread=<name>,task=<id>,alloc_gen=<gen>]`, omitting any optional segment that is absent.
- **`Debug`** emits a multi-line structured dump delegating to each present component's `Debug` implementation.

## Panic identity (`PanicInfo` and `Location`)

Re-exported from `core.base.panic`:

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

| Type / Method | Signature / Behaviour |
| --- | --- |
| `Location.new` | `fn new(file: Text, line: Int, column: Int) -> Location` |
| `Location` (`Display`, `Debug`) | Formats as `file:line:column`. |
| `PanicInfo.new` | `fn new(message: Text, location: Maybe<Location>) -> PanicInfo` |
| `PanicInfo.message` | `fn message(&self) -> &Text` |
| `PanicInfo.location` | `fn location(&self) -> Maybe<&Location>` |
| `PanicInfo` (`Debug`) | Formats as `PanicInfo { message: ..., at file:line:column }` (omitting `at` when `location` is `Maybe.None`). |

## CBGR allocation introspection (`MemHeaderView`)

Re-exported from `core.mem.diagnostics`, `MemHeaderView` captures a consistent Acquire-ordered snapshot of a 32-byte CBGR `AllocationHeader` without exposing any raw pointer to user data.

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

| Item | Signature / Behaviour |
| --- | --- |
| `MemHeaderView.from_header` | `fn from_header(header: &AllocationHeader) -> MemHeaderView` — loads `generation`/`epoch` via Acquire fast-path and snapshots capabilities, layout fields, flags, and reference count. |
| `MemHeaderView.from_user_ptr` | `unsafe fn from_user_ptr(ptr: &unsafe Byte) -> MemHeaderView` — walks back `HEADER_SIZE` (32 bytes) from a CBGR-managed user pointer. |
| `header_view_of` | `unsafe fn header_view_of(ptr: &unsafe Byte) -> Maybe<MemHeaderView>` — returns `Maybe.None` for a null pointer; otherwise snapshots the header backing `ptr`. Recommended entry point for panic hooks. |
| `generation(&self)` / `flags(&self)` | Accessors returning `UInt32`. |
| `can_read(&self)` / `can_write(&self)` / `can_mutate(&self)` / `can_revoke(&self)` | Capability bit predicates (`CAP_READ`, `CAP_WRITE`, `CAP_MUTABLE`, `CAP_REVOKE`). |
| `total_bytes(&self)` | `HEADER_SIZE + self.size as Int` (header plus payload bytes). |
| `format_panic_context(&self)` | Two-space indented CBGR header block for panic dumps. |
| `Display` / `Debug` | Single-line `alloc[gen=...,epoch=...,size=...,cap=0x...,refs=...]` (`Display`) and multi-line field breakdown (`Debug`). |
| `live_allocations()` | `fn live_allocations() -> List<MemHeaderView>` — format-stable enumeration boundary. |
| `live_allocation_count()` | `fn live_allocation_count() -> Int` — format-stable live allocation counter boundary. |

## Call stacks (`CallFrame` and `current_call_stack`)

Re-exported from `core.mem.diagnostics`, `CallFrame` represents one by-value frame in an innermost-first call stack:

```verum
public type CallFrame is {
    public function: Text,
    public file: Text,
    public line: Int,
    public column: Int,
    public instruction_pointer: UInt64,
};
```

| Item | Signature / Behaviour |
| --- | --- |
| `CallFrame.from_ip` | `fn from_ip(ip: UInt64) -> CallFrame` — constructs an unsymbolicated frame from a raw return address or VBC instruction offset (`0` is reserved as the no-frame sentinel). |
| `CallFrame.new` | `fn new(function: Text, file: Text, line: Int, column: Int, instruction_pointer: UInt64) -> CallFrame` — constructs a symbolicated frame. |
| `is_symbolicated(&self)` | Returns `true` when `function` is non-empty. |
| `Display` / `Debug` | `Display` formats `function (file:line:column)` when symbolicated, or `<unsymbolicated 0xIP>` otherwise. |
| `current_call_stack(skip)` | `fn current_call_stack(skip: Int) -> List<CallFrame>` — captures frames in innermost-first order, skipping the top `skip` frames. |

:::note{title="Boundary functions awaiting runtime producers"}
`live_allocations()`, `live_allocation_count()`, and `current_call_stack(skip)` are format-stable API boundaries whose producer-side runtime hooks are not yet wired. Until the global allocation index sidecar and Tier 0 VBC / Tier 1 DWARF frame walkers land, `live_allocations()` and `current_call_stack(_)` return an empty `List`, and `live_allocation_count()` returns `0`. An empty result therefore means the producer is inactive, not that zero allocations or frames exist.
:::

## CBGR capability audit ring (`CapEvent` and `CapEventKind`)

Where `MemHeaderView` snapshots an allocation's current state, the capability audit ring records a bounded history of committed CBGR state transitions for forensic debugging of use-after-free, double-revoke, capability narrowing, and reference-count bugs.

### `CapEventKind`

```verum
public type CapEventKind is
    | Revoke
    | Attenuate
    | RefIncr
    | RefDecr
    | GenBump
    | EpochAdvance;
```

Implements `Display` (snake-case names: `revoke`, `attenuate`, `ref_incr`, `ref_decr`, `gen_bump`, `epoch_advance`), `Debug`, `PartialEq`, and `Eq`.

| Variant | Recorded transition |
| --- | --- |
| `Revoke` | Successful `try_revoke` CAS (generation bumped; failed races emit nothing). |
| `Attenuate` | Monotonic capability narrowing via `attenuate_capabilities`. |
| `RefIncr` | Slow-path reference count increment (`&checked` borrows do not modify `ref_count`). |
| `RefDecr` | Reference count decrement. |
| `GenBump` | Explicit `increment_generation` on segment reuse. |
| `EpochAdvance` | Global epoch advance on generation wraparound (`ptr_id == 0`; epoch delta carried in the `capabilities_before` / `capabilities_after` fields). |

### `CapEvent`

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

| Method | Signature / Behaviour |
| --- | --- |
| `CapEvent.new` | `fn new(kind, ptr_id, generation_before, generation_after, capabilities_before, capabilities_after, timestamp_ns) -> CapEvent` — constructs an uncommitted event (`seq == 0`). |
| `sequence(&self)` | Returns the ring-assigned monotonic sequence number (`0` before commit). |
| `is_committed(&self)` | Returns `self.seq != 0`. |
| `bumped_generation(&self)` | Returns `true` for `CapEventKind.Revoke` and `CapEventKind.GenBump`. |
| `modified_capabilities(&self)` | Returns `true` for `CapEventKind.Revoke` and `CapEventKind.Attenuate`. |
| `cleared_capabilities(&self)` | Returns `self.capabilities_before & !self.capabilities_after`. |
| `format_panic_context(&self)` | Two-space indented audit event block for panic dumps. |
| `Display` / `Debug` | Single-line `cap_event[seq=...,kind=...,ptr=0x...,gen=...->...,cap=0x...->0x...]` (`Display`) and multi-line dump (`Debug`). |

### Ring buffer controls, recorders, and readers

Re-exported under stable names from `core.mem.cap_audit_ring`:

| Item | Signature | Role |
| --- | --- | --- |
| `CAP_AUDIT_RING_CAPACITY` | `const CAP_AUDIT_RING_CAPACITY: Int = 256` | Fixed power-of-two slot capacity of the global audit ring. |
| `enable_cap_audit` | `fn enable_cap_audit()` | Release-stores the runtime recording flag to enabled (idempotent). |
| `disable_cap_audit` | `fn disable_cap_audit()` | Disables new commits; already-committed events remain readable. |
| `cap_audit_is_enabled` | `fn cap_audit_is_enabled() -> Bool` | Relaxed hot-path check for whether recording is active. |
| `commit_cap_event` | `fn commit_cap_event(event: CapEvent) -> UInt64` | Returns `0` when disabled; otherwise reserves a monotonic sequence number, publishes into the lock-free slot ring, and returns the assigned sequence. |
| `recent_cap_events` | `fn recent_cap_events(n: Int) -> List<CapEvent>` | Snapshots up to `n` (clamped to `CAP_AUDIT_RING_CAPACITY`) most recent committed events in ascending `seq` order, skipping slots currently busy or overwritten. |
| `cap_event_count` | `fn cap_event_count() -> UInt64` | Returns the highest sequence number reserved since process start. |
| `record_revoke` | `fn record_revoke(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Records a `CapEventKind.Revoke` transition. |
| `record_attenuate` | `fn record_attenuate(ptr_id: UInt64, generation: UInt32, capabilities_before: UInt16, capabilities_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Records a `CapEventKind.Attenuate` transition. |
| `record_ref_incr` | `fn record_ref_incr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Records a `CapEventKind.RefIncr` transition. |
| `record_ref_decr` | `fn record_ref_decr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Records a `CapEventKind.RefDecr` transition. |
| `record_gen_bump` | `fn record_gen_bump(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Records a `CapEventKind.GenBump` transition. |
| `record_epoch_advance` | `fn record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Records a global `CapEventKind.EpochAdvance` transition. |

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

## Async task introspection (`TaskInfo` and `TaskLifecycleState`)

Re-exported from `core.async.diagnostics`, these types provide a type-erased projection of executor task state suitable for heterogeneous task tables and panic reports.

### `TaskLifecycleState`

```verum
public type TaskLifecycleState is
    | Pending
    | Running
    | Parked
    | Completed
    | Cancelled
    | Failed;
```

Implements `Display` (lowercase: `pending`, `running`, `parked`, `completed`, `cancelled`, `failed`), `Debug`, `PartialEq`, and `Eq`. `Completed`, `Cancelled`, and `Failed` are terminal states.

### `TaskInfo`

All five fields of `TaskInfo` are private; construct values via `TaskInfo.new` and read fields through the public getters below:

```verum
public type TaskInfo is {
    id: TaskId,
    state: TaskLifecycleState,
    name: Text,
    poll_count: Int,
    last_error: Text,
};
```

| Method | Signature / Behaviour |
| --- | --- |
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` |
| `id(&self)` | Returns `&TaskId` (call `.as_int()` for the numeric task identifier). |
| `state(&self)` | Returns `&TaskLifecycleState` — the task's current lifecycle state. |
| `name(&self)` | Returns `&Text` — the task's diagnostic name (empty when unnamed). |
| `poll_count(&self)` | Returns `Int` — total polls completed by the task so far. |
| `last_error(&self)` | Returns `&Text` — last recorded failure description (empty when none). |
| `is_terminal(&self)` | Returns `true` for `Completed`, `Cancelled`, or `Failed`; `false` for `Pending`, `Running`, or `Parked`. |
| `format_panic_context(&self)` | Two-space indented async task block (includes `last_error` when non-empty). |
| `Display` / `Debug` | Single-line `task[id=...,state=...,polls=...,name=...]` (`Display`) and multi-line structured dump (`Debug`). |

## Conformance status

| Module | Status | Conformance suite |
| --- | --- | --- |
| `core/diagnostics.vr` | **partial** | [core-tests/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/diagnostics) — covers `PanicReport.from_info`, `with_thread_name`, `has_*` predicates, `format_panic_context`, `Display`/`Debug`, and `Location` composition on the interpreter. `with_task`, `with_header`, and live `with_call_stack` integration paths, capability-audit umbrella tests, and native AOT parity remain open. |

See [status convention](/docs/stdlib/status-convention) for label definitions.

## Related documentation

- [`core.mem`](/docs/stdlib/mem) — CBGR allocator, `AllocationHeader`, and capability masks.
- [`core.async`](/docs/stdlib/async) — tasks, executors, nurseries, and cancellation.
- [`core.tracing`](/docs/stdlib/tracing) — OpenTelemetry-compatible distributed tracing.
- [`core.metrics`](/docs/stdlib/metrics) — Prometheus-compatible counters, gauges, and histograms.
- [Crash diagnostics](/docs/tooling/diagnostics) — toolchain-level crash reports and `verum diagnose`.
