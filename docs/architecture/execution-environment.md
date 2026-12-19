---
sidebar_position: 9
title: Execution Environment (θ+)
description: How memory, capabilities, error recovery, and concurrency unify in one runtime structure — the internals of Verum's runtime, documented against the implementation.
---

# Unified Execution Environment (θ+)

`core.runtime.env.ExecutionEnv` holds the memory settings, capability bindings,
recovery state and task identity of an explicitly created execution environment.
`ExecutionEnv.new()` creates a standalone root. `core.runtime.run` supplies a
fresh root to a synchronous callback as `&mut ExecutionEnv`. Keep the borrow
inside the callback. `fork()` creates a child with its own identity and a link
to the parent ID.

## Environment fields

| Section | Contents |
| --- | --- |
| Header | Environment ID, creation time, parent ID, flags |
| `MemoryContext` | CBGR tier, allocator, generation tracker, send-boundary state |
| `CapabilityContext` | Context slots and dynamic bindings |
| `RecoveryContext` | Supervisor, circuit breakers, retry policies, deferred handlers |
| `ConcurrencyContext` | Scheduler, I/O driver, isolation, parallelism and task identity |

## Pillar 1 — `MemoryContext`

```verum
public type MemoryContext is {
    cbgr_tier: ExecutionTier,
    allocator: Maybe<&dyn Alloc>,
    gen_tracker: GenTracker,
    send_boundary: Bool,
    send_boundary_count: Int,
};
```

A standalone root has no attached allocator. A configured environment borrows the allocator from its owning profile.

### Runtime safety tiers (CBGR)

`detect_optimal_tier()` chooses the environment setting for the current build.

The per-reference tier the compiler actually assigns is the
three-variant `CbgrTier` in `crates/verum_cbgr`; see
[runtime tiers](/docs/architecture/runtime-tiers) for why the two do not
line up. The four variants below are this field's own enum:

| Variant           | Overhead per deref                              | Guarantee                                    |
|-------------------|-------------------------------------------------|----------------------------------------------|
| `Tier0_Full`      | ≤ 15 ns target (1.2–1.7 ns for gen+epoch) | Full CBGR: generation + epoch + bounds       |
| `Tier1_Epoch`     | 1.2–1.7 ns                                        | Generation + epoch only                      |
| `Tier2_Gen`       | < Tier1_Epoch                                   | Generation only                              |
| `Tier3_Unchecked` | 0 ns                                            | No runtime checks (requires `unsafe`)        |

The compiler picks the minimum tier it can prove correct per
reference. See [CBGR internals](/docs/architecture/cbgr-internals)
for the escape analysis that drives the selection.

### Fork semantics (child tasks)

```verum
@inline
public fn fork(&self) -> MemoryContext {
    Self {
        cbgr_tier:           self.cbgr_tier,
        allocator:           self.allocator,
        gen_tracker:         GenTracker.new(),   // fresh generation
        send_boundary:       true,                // marks cross-task
        send_boundary_count: 0,
    }
}
```

A child inherits the allocator and starts with its own generation tracker.
The fork sets its `send_boundary` flag.

Each `Shared<T>` allocation carries its own strong and weak counts. A new
owner starts with a strong count of one. Cloning the owner raises that count
to two. When the cloned owner leaves its block, the count returns to one.

## Pillar 2 — `CapabilityContext`

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Providing and retrieving a value

Create a `CapabilityLoan<T>` from an existing value and pass a reference to
that holder to `provide`. A binding keeps the holder borrowed. Both the holder
and its value must live through the last use of the environment. `get<T>()`
returns `Maybe<&T>` and checks the requested type against the one registered
by the holder. A different record with identical fields is a different type.
Native compilation of this checked lookup currently stops at the runtime type
test. The interpreter supports it in source-compiled and saved bytecode.

### Numbered slots

`set_slot` installs a typed holder at an explicit index. `get_slot<T>` checks
the slot bounds and the recorded type. Numbered entries and dynamic entries
have separate maps. A lookup can return `Maybe.None` without accessing a value.

### Forking bindings

`fork()` copies both binding tables. Parent and child may read the same
provided value. Replacing a child's binding leaves the parent table intact.
The original holder must remain alive while either table refers to it.

## Pillar 3 — `RecoveryContext`

Fault tolerance, integrated with the supervision tree. The key
detail is that the common cases store **inline**, not on the heap:
the hot path pays zero allocations.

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

### `InlineCircuitBreaker` — 64 bytes

```verum
@repr(C) @size(64)
public type InlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // up to 24-char inline name
    state: UInt8,                          // 0=Closed, 1=Open, 2=HalfOpen
    failure_count:       UInt16,
    success_count:       UInt16,           // for half-open trial
    failure_threshold:   UInt16,
    required_successes:  UInt16,
    timeout_ms:          UInt32,
    last_transition_ms:  UInt32,
    _padding:            [Byte; 18],
};
```

Each environment owns eight compact breaker slots and an overflow table. A
compact slot can hold a name of up to 24 UTF-8 bytes, 16-bit failure and
trial counts, and a 32-bit cooldown in milliseconds. Wider policies, longer
names and additional entries use the table. Looking up an unregistered name
returns `Maybe.None`.

### `InlineRetryPolicy` — 32 bytes

```verum
@repr(C) @size(32)
public type InlineRetryPolicy is {
    type_id_hash:       UInt64,   // used for per-error-type lookup
    max_attempts:       UInt16,
    current_attempt:    UInt16,
    backoff_strategy:   UInt8,    // 0=Fixed, 1=Linear, 2=Exponential
    backoff_base_ms:    UInt16,
    backoff_max_ms:     UInt16,
    jitter_factor:      UInt8,    // 0-255 = 0%-100%
    _padding:           [Byte; 12],
};
```

Four slots hold inline retry policies. The optional overflow map belongs to the environment.

### Inheritance rules

A child inherits the supervisor and retry settings. It starts with an empty
breaker table and defer stack. The parent keeps its own tables.

### Deferred handlers

`push_defer` registers a `fn()` on this environment. `run_defers()` removes
handlers in reverse registration order and calls each once. This explicit
stack can be exercised independently of the language's lexical `defer`.

## Pillar 4 — `ConcurrencyContext`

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

A newly created environment has its own task ID. A fork records the parent
identity, inherits configured services and starts with its own task-local
storage. A standalone root leaves the executor and I/O driver empty.

## Isolation models

`Shared`, `SendOnly` and `Full` are environment settings. Setting an isolation
or priority override in a `SupervisorSpawnConfig` describes a scoped child.
The detached submission API currently returns the future to the caller for
settings that its scheduler cannot apply.

## Runtime profiles

`core/runtime/mod.vr` exposes **five runtime profiles** selected via
`@cfg(runtime = "…")`. Each profile swaps in a different executor
implementation, but every profile is a θ+ underneath.

| Profile          | When to use                              | Constraints                                |
|------------------|------------------------------------------|--------------------------------------------|
| `full`           | Servers, multi-core applications         | Work-stealing executor, threads, heap      |
| `single_thread`  | WASM, browser, single-thread deployments | Single-threaded executor, heap             |
| `no_async`       | Batch tools, CLIs                        | Blocking I/O only, no futures              |
| `no_heap`        | Real-time, safety-critical               | Stack allocation only, no heap             |
| `embedded`       | Microcontrollers, freestanding           | Minimal intrinsics, no stdlib beyond core  |

A program requiring more than the selected profile supports is a
**compile error**, not a runtime failure. `verum build` refuses to
link against `runtime = "no_heap"` if a transitive dependency uses
`Heap<T>`.

## Scope and task lifecycle

`core.runtime.is_initialized()` reports whether the calling thread has entered
an explicit environment scope. `run` and `run_operation` hold a frame token
until the synchronous callback completes. Nested scopes enter their own
frames. On return or unwind the interpreter restores the preceding thread-local
context slots. A native unwind can still fail before reaching the callback.

`SupervisorSpawnConfig.apply_to_env(parent.fork())` applies typed bindings
and supported environment settings to a scoped child. The returned environment
retains its provider borrows and remains in their scope. Detached submission
uses the active `AsyncRuntime` and a typed `JoinHandle`. A rejected submission
returns its original future through `ConfiguredSpawnError`. See the
[standard library runtime reference](/docs/stdlib/runtime#execution-environment-runtime-env).

Language-level dependency injection and asynchronous polling have their own
APIs. An application can use explicit capability bindings independently of
`provide` and `using`.

## Bytecode and the OS boundary {#zero-ffi-execution-path}

The runtime models OS operations through **VBC intrinsics/opcodes**.
The table describes the bytecode boundary; it does not establish how
an interpreter handler or a native lowering reaches the OS:

| Subsystem | Intrinsic                  | VBC opcode |
|-----------|----------------------------|-----------:|
| Memory    | `sys.mmap`, `sys.munmap`   | `0xF1`     |
| Sync      | `sys.futex`, `sys.atomic_*`| `0xF2`     |
| I/O       | `sys.io_uring_enter`, `sys.kqueue`, IOCP | `0xF4` |
| Time      | `sys.clock_gettime`        | `0xF5`     |

A cog's bytecode and declared capabilities can be validated offline.
That validation does not prove the dependencies of the interpreter or
generated executable. Host interpreter handlers may use libc; generated
AOT code must satisfy the strict target boundary. Both must implement the
same declared operation semantics. See the
[separate host and AOT artifact checks](/docs/architecture/no-libc-architecture).

## See also

- **[Runtime tiers](/docs/architecture/runtime-tiers)** — the
  interpreter/AOT choice and how θ+ interacts with each.
- **[Async & concurrency](/docs/language/async-concurrency)** — the
  language-level scheduling and joining.
- **[CBGR internals](/docs/architecture/cbgr-internals)** —
  MemoryContext semantics.
- **[Context system](/docs/language/context-system)** —
  CapabilityContext semantics.
- **[Error handling](/docs/language/error-handling)** —
  RecoveryContext semantics and the supervision tree.
- **[stdlib → runtime](/docs/stdlib/runtime)** — the user-facing
  APIs (`Runtime`, `Supervisor`, `block_on`).
