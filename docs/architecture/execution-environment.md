---
sidebar_position: 15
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

## Quick start {#quick-start}

Provision an explicit context value and read it across a call boundary to see Verum's execution-environment dependency model in action:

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

`detect_optimal_tier()` in `core/runtime/env.vr` chooses the environment
setting for the current build: `Tier0_Full` under `@cfg(debug_assertions)`,
`Tier3_Unchecked` under `@cfg(runtime = "embedded")`, and `Tier1_Epoch`
otherwise.

The per-reference tier the compiler actually assigns is the
three-variant `CbgrTier` in `crates/verum_cbgr`; see
[runtime tiers](/docs/architecture/runtime-tiers) for why the two do not
line up. The four variants below are this field's own enum:

| Variant           | Design budget per deref | Guarantee                                    |
|-------------------|-------------------------|----------------------------------------------|
| `Tier0_Full`      | < 15 ns target          | Full CBGR: generation + epoch + bounds       |
| `Tier1_Epoch`     | ~8 ns budget            | Generation + epoch only                      |
| `Tier2_Gen`       | ~3 ns budget            | Generation only                              |
| `Tier3_Unchecked` | 0 ns                    | No runtime checks (requires `unsafe`)        |

For individual references, the compiler selects the minimum `CbgrTier` it can
prove sound. See [CBGR internals](/docs/architecture/cbgr-internals) for the
escape analysis that drives that selection.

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
Native compilation of this checked lookup stops at the runtime type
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

### `EnvInlineCircuitBreaker` — 64 bytes {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type EnvInlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // up to 24 UTF-8 bytes inline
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

Each environment owns eight compact `EnvInlineCircuitBreaker` slots and an
overflow table (`EnvCircuitBreakers.overflow: Maybe<Map<Text, CircuitBreaker>>`).
A compact slot holds a service name of up to 24 UTF-8 bytes, 16-bit failure
(`<= 65535`) and trial (`<= 65535`) counts, and a 32-bit cooldown in
milliseconds (`<= 4294967295`). Wider policies, longer names, and additional
entries spill to the overflow map; re-registering an inline service with
parameters outside the compact bounds removes its inline slot and migrates it
into `overflow`. Services are registered with `register_circuit_breaker` and
queried with `get_circuit_breaker`, which returns `Maybe.None` for an
unregistered name.

### `EnvInlineRetryPolicy` / `InlineRetryPolicy` — 32 bytes {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type EnvInlineRetryPolicy is {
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

Four slots hold inline retry policies (`EnvInlineRetryPolicy` inside
`RecoveryContext` in `core/runtime/env.vr`, using the layout above with
`backoff_strategy`, `jitter_factor`, and `_padding: [Byte; 12]`;
`core/runtime/recovery.vr` defines a separate 32-byte `InlineRetryPolicy` with
`backoff_type`, `jitter_type`, `jitter_value`, and `_padding: [Byte; 11]`).
The optional `retry_policies_overflow` map belongs to the environment.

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
The detached submission API returns the future to the caller for
settings that its scheduler cannot apply.

## Runtime profiles

The standard library is organised around **six runtime profiles** tagged with
`@cfg(runtime = "...")` across `core/runtime/` and `core/sys/`. The taxonomy
matches **[Runtime tiers and profiles](/docs/architecture/runtime-tiers#axis-3-runtime-profiles)**:

:::caution{title="Runtime profile selection"}
These six profiles define the standard library's intended taxonomy, and
modules carry `@cfg(runtime = "...")` attributes accordingly. There is no CLI
flag or `[build] runtime` manifest key to select a profile, and build-time
rejection of unsupported features (such as refusing to link `Heap<T>` under
`no_heap`) is unimplemented. The stdlib precompiler excludes the `embedded`
and `none` profiles via `DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` in
`verum_compiler::module_utils`, while the other four remain compiled in.
:::

| Profile | Executor | Heap | Threads | I/O driver | Use case |
|---|---|---|---|---|---|
| `full` | Work-stealing | System allocator | OS threads | `io_uring` / `kqueue` / IOCP | Servers, CLIs, desktop apps |
| `single_thread` | Cooperative | System allocator | Current only | Single-threaded reactor | WASM, browser, embedded single-core |
| `no_async` | — | System allocator | OS threads | Blocking POSIX / Windows | Batch tools, CLIs without futures |
| `no_heap` | Cooperative | Stack only | Current only | Polling only | Real-time, safety-critical |
| `embedded` | — | Stack only | Current only | MMIO / registers only | Microcontrollers, freestanding |
| `no_runtime` (`@cfg(runtime = "none")`) | — | Stack only | Current only | None | No runtime at all — `core/sys/no_runtime.vr` |

In `core/runtime/config.vr`, `FullRuntime`, `SingleThreadRuntime`, and
`SyncRuntime` implement `RuntimeIoDriver` via `PlatformIOEngine` (bounded
blocking transfers during `submit` with owned, single-delivery queued
completions), while `@cfg(any(runtime = "no_heap", runtime = "embedded"))`
maps both `no_heap` and `embedded` to `EmbeddedRuntime` (`StackAllocator<4096>`,
`NoopExecutor`, `NoopDriver`).

## Scope and task lifecycle

`core.runtime.is_initialized()` tests `ctx_has(RUNTIME_SCOPE_SLOT)` (slot
`12_u8`) to report whether the calling thread is inside an active runtime
scope. `run`, `run_operation` (over `RuntimeOperation`), and
`with_runtime<R, F>` enter an affine `RuntimeFrame` that pushes a thread-local
context frame and installs its token in `RUNTIME_SCOPE_SLOT`, returning
`Result<(), RuntimeScopeError>` (`Initialization(RuntimeInitError) | Context(SysContextError)`).
`with_runtime` also wraps the initialized profile in an affine
`RuntimeOwner<R>` whose `Drop` runs `profile.shutdown()` after the callback and
environment exit. Nested scopes push independent frames and receive distinct
environments; on return or unwind the interpreter restores the preceding
thread-local context slots. A native unwind can fail before reaching the
callback.

The environment is passed directly to the scoped callback as `&mut ExecutionEnv`
rather than exposed through an ambient global lookup or separate enter/exit
functions. `ExecutionEnv` exposes `id()`, `parent_id()`, `age_nanos()`,
`memory()` / `memory_mut()`, `capabilities()` / `capabilities_mut()`,
`error_recovery()` / `error_recovery_mut()`, `concurrency()` /
`concurrency_mut()`, and `cleanup()` (also invoked automatically by `Drop`).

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

The runtime models OS operations through **VBC intrinsics and system opcodes**
defined in `crates/verum_vbc/src/instruction.rs`. The tables below describe
the bytecode boundary; they do not by themselves establish how an interpreter
handler or a native lowering reaches the OS.

### Direct system opcodes (`0xE0–0xEA`)

| Opcode | Name | Role |
|---:|---|---|
| `0xE0` | `SyscallLinux` | Raw Linux syscall: `dst = syscall(num, a1..a6)` |
| `0xE1` | `Mmap` | Memory map region (`sys.mmap`) |
| `0xE2` | `Munmap` | Unmap memory region (`sys.munmap`) |
| `0xE3` | `AtomicLoad` | Atomic load (`sys.atomic_load`) |
| `0xE4` | `AtomicStore` | Atomic store (`sys.atomic_store`) |
| `0xE5` | `AtomicCas` | Atomic compare-and-swap (`sys.atomic_cas`) |
| `0xE6` | `AtomicFence` | Memory fence (`sys.atomic_fence`) |
| `0xE7` | `IoSubmit` | Submit I/O operations to the active I/O engine (`io_uring`, `kqueue`, IOCP) |
| `0xE8` | `IoPoll` | Poll the active I/O engine for completions |
| `0xE9` | `TlsGet` | Read thread-local storage slot |
| `0xEA` | `TlsSet` | Write thread-local storage slot |

### Extended system family gateways (`0xF0–0xF3`)

Extended system families use enveloped encoding
`[opcode][sub_op:u8][len:varint][operands...]`:

| Opcode | Gateway | Sub-opcode enum | Operations covered |
|---:|---|---|---|
| `0xF0` | `TimeExtended` | `TimeSubOpcode` | Monotonic/realtime/CPU clocks (`clock_gettime`), `nanosleep`, millisecond sleep, x86_64 `rdtscp` |
| `0xF1` | `SysExtended` | `SysSubOpcode` | `getpid` / `gettid`, `mmap` / `munmap` / `madvise`, `getentropy`, environment/argv, context-slot ops, I/O readiness waits, tier introspection, backtraces |
| `0xF2` | `MachExtended` | `MachSubOpcode` | Apple/Mach operations: `vm_allocate` / `vm_deallocate` / `vm_protect`, Mach semaphores, `mach_wait_until` |
| `0xF3` | `SyncExtended` | `SyncSubOpcode` | Cross-platform `futex` / `__ulock_wait`, spinlocks, thread park/unpark, waitgroups, atomic RMW, thread/compiler fences, TLS slot ops |

A cog's bytecode and declared capabilities can be validated offline.
That validation does not prove the dependencies of the interpreter or
generated executable. Host interpreter handlers may use baseline OS
libraries; generated AOT code must satisfy the strict target no-libc
boundary, and no tier may use project-authored C/C++ interlayers for
Verum operations. Both tiers must implement the same declared operation
semantics. See the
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
  APIs (`run`, `with_runtime`, `ExecutionEnv`, `Supervisor`, `Runtime`).
