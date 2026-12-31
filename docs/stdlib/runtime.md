---
sidebar_position: 3
title: runtime
description: core.runtime — the Verum runtime (ExecutionEnv, executor, supervision, thread pool, recovery, timers, TLS) documented against the implementation in core/runtime.
status: partial
status_detail: "Interpreter supervisor access works; native use of borrowed results through lazy-initialization accessors can fail. Mutex guard lifetime and general native resource cleanup remain incomplete. Consult the API and submodule limitations below."
status_defects:
  - area: "native threads in the interpreter"
    summary: "pthread creation, join and detach refuse explicitly. The interpreter does not provide isolated concurrent execution of native thread callbacks."
  - area: "thread pool"
    summary: "Submitting work and joining integer results via PoolTaskHandle.join run under the interpreter; generic typed return values still pass results through a channel."
  - area: "context bridge"
    summary: "Context slots read and write correctly from one task. Two tasks writing the same slot in parallel is not coherent; confine a context to the task that provided it."
  - area: "stack allocation"
    summary: "The allocators are self-contained and available, but a method on an implement block parameterised by a const generic does not resolve, which is most of the ergonomic surface. Call the free functions directly."
  - area: "text"
    summary: "One Unicode case-category pair is classified wrongly. Everything else in the runtime text surface is correct."
  - area: "async operations"
    summary: "Measuring elapsed time across a sleep is unreliable under the interpreter. Read the clock directly on both sides instead."
---

# `core.runtime`

> **Status legend.** See [stdlib status badge system](/docs/stdlib/overview#stdlib-status-badge-system).

The runtime module is the single place where the language meets the
operating system. Everything with a `sys.*` call underneath —
scheduling, futures, threads, timers, memory arenas, TLS, retry
loops — lives here. `core/runtime/` defines five runtime profiles
(`full`, `single_thread`, `no_async`, `no_heap`, `embedded`), alongside
the bare `none` profile (`core/sys/no_runtime.vr`) in the six-profile
taxonomy; each profile swaps in a compatible implementation of the interfaces
below. See [runtime tiers → profiles](/docs/architecture/runtime-tiers#axis-3-runtime-profiles)
for when to pick which profile.

Everything documented here matches the `.vr` sources in
`core/runtime/`. Items marked *(protocol)* are typed interfaces that
multiple profiles implement; items marked *(record)* are concrete
types.

## Choosing a runtime surface {#choosing-a-runtime-surface}

| Goal | Submodule | Key types & entry points |
|---|---|---|
| Carry memory, capability, recovery, and concurrency pillars per task | `core.runtime.env` | `ExecutionEnv.new()`, `root.fork()`, `MemoryContext`, `CapabilityContext` |
| Pick a target runtime profile (`full`, `single_thread`, `no_async`, `embedded`) | `core.runtime.config` | `RuntimeConfig`, `RuntimeInitError`, `RuntimeIoDriver`, `IoOp` |
| Supervise restartable child tasks & trees | `core.runtime.supervisor` | `Supervisor`, `SupervisorHandle`, `ChildSpec`, `RestartStrategy` |
| Retry transient failures or break cascading errors | `core.runtime.recovery` | `RecoveryRetryPolicy`, `RecoveryBackoffStrategy`, `RecoveryCircuitBreaker` |
| Offload blocking work to bounded worker threads | `core.runtime.pool`, `core.runtime.task_queue` | `ThreadPool`, `PoolTaskHandle`, `WorkDeque`, `BoundedQueue` |
| Spawn or inspect OS threads directly | `core.runtime.thread` | `Thread`, `ThreadBuilder`, `ThreadId`, `StackTrace` |
| Fixed-buffer / no-heap allocation arenas | `core.runtime.stack_alloc` | `StackAllocator`, `ArenaAllocator`, `PoolAllocator` |

## Quick start {#quick-start}

Inspect CBGR execution-tier contracts and root task identity through `core.runtime.env`:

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

## Submodule status overview

The table below summarizes per-submodule conformance status across
`core-tests/runtime/` (Ring 3, with `runtime.thread` and `runtime.pool`
providing the underlying OS thread and worker-pool primitives for `core.async`):

| Module | Status | Conformance suite & notes |
|---|---|---|
| `runtime.env` | `partial` | [`core-tests/runtime/env`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/env) — `ExecutionEnv`, `CapabilityContext`, `RecoveryContext` |
| `runtime.cbgr` | `partial` | [`core-tests/runtime/cbgr`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/cbgr) — canonical re-export of the CBGR runtime surface |
| `runtime.sync` | `partial` | [`core-tests/runtime/sync`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/sync) — thin re-export of `spin_loop_hint` (from `core.intrinsics.runtime.sync`) |
| `runtime.syscall` | `partial` | [`core-tests/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/syscall) — thin canonical re-export of raw syscall intrinsics |
| `runtime.time` | `partial` | [`core-tests/runtime/time`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/time) — thin re-export of `core.intrinsics.runtime.time` |
| `runtime.tls` | `partial` | [`core-tests/runtime/tls`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/tls) — thread-local slot re-exports |
| `runtime.text` | `partial` | [`core-tests/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/text) — text parsing, formatting, UTF-8 encoding, and character classification intrinsics |
| `runtime.async_ops` | `partial` | [`core-tests/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/async_ops) — elapsed time measured across a sleep is unreliable under the interpreter |
| `runtime.ctx_bridge` | `partial` | [`core-tests/runtime/ctx_bridge`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/ctx_bridge) — active interpreter and native tests pass; parallel writes to one context slot remain tracked |
| `runtime.pool` | `partial` | [`core-tests/runtime/pool`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/pool) — submit and join run; `ThreadPool` accepts `fn(Int) -> Int` / `fn(Int)` callbacks |
| `runtime.thread` | `partial` | [`core-tests/runtime/thread`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/thread) — scoped to `@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`; native macOS threads support spawn/join/detach while the interpreter refuses native thread creation |
| `runtime.config` | `partial` | [`core-tests/runtime/config`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/config) — profile configuration (`RuntimeConfig`, `IoOp`); two display paths incomplete |
| `runtime.stack_alloc` | `unverified` | [`core-tests/runtime/stack_alloc`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/stack_alloc) — stack, arena and pool allocators run in source-compiled and saved VBC; archive lookup for const-generic methods has a separate limitation |
| `runtime.recovery` | `partial` | [`core-tests/runtime/recovery`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/recovery) — retry policies and circuit breakers; foreign `Drop` on a scope guard is not run |
| `runtime.spawn` | `partial` | [`core-tests/runtime/spawn`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/spawn) — configured detached tasks require scheduler support for their options |
| `runtime.task_queue` | `partial` | [`core-tests/runtime/task_queue`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/task_queue) — generic queues use a mutex per ring; native concurrency needs separate validation |
| `runtime.supervisor` | `partial` | [`core-tests/runtime/supervisor`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/supervisor) — interpreter root-supervisor access passes; native borrowed root-supervisor access can fail |
| `runtime.mod` | `partial` | [`core-tests/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/mod) — synchronous scopes restore thread-local state in the interpreter; native callback entry has an ownership limitation |

Backend coverage must be validated separately. Successful interpreter
checks do not establish native returned-reference or resource-lifetime
correctness.

**Known limitations:** repeated root-supervisor
access works under the interpreter. In native execution, lazy
initialization produces the expected value once, but using the borrowed
result through the accessor chain used by `root_supervisor()` can fail. Successful initialization alone does not establish
safe access to the returned reference.

Mutex guard lifetime also remains incomplete: an interpreter check can
report the mutex unlocked while the guard is still in scope. General
native owned-resource destruction and lock-guard cleanup remain
incomplete. See [mutex limitations](./sync.md#mutex) and
[resource lifetime](/docs/language/references#resource-lifetime).

## Module map

| Submodule         | Contents                                                          |
|-------------------|-------------------------------------------------------------------|
| `runtime.env`     | **`ExecutionEnv` (θ+)** — memory / capabilities / recovery / concurrency. |
| `runtime.config`  | `RuntimeConfig` protocol and profile-specific implementations.    |
| `runtime.executor` | `RuntimeExecutor` protocol and `NoopExecutor`.                   |
| `runtime.supervisor` | Supervision tree — `Supervisor`, `SupervisorHandle`, `ChildSpec`, restart strategies. |
| `runtime.recovery` | Retry policies, circuit breakers, backoff and jitter.             |
| `runtime.pool`    | Blocking jobs, bounded worker queues and result handles (`ThreadPool`, `PoolTaskHandle`). |
| `runtime.thread`  | OS threads (`Thread`, `ThreadBuilder`, `ThreadJoinHandle<T>`, `StackTrace`). |
| `runtime.time`    | Re-exports `monotonic_nanos`, `realtime_secs`, `realtime_nanos`, `num_cpus`, `sleep_ms`, `sleep_ns`. |
| `runtime.tls`     | Thread-local storage primitive.                                    |
| `runtime.stack_alloc` | Fixed-buffer `StackAllocator`, `ArenaAllocator`, and `PoolAllocator`. |
| `runtime.task_queue` | Work-stealing and bounded queues (`WorkDeque`, `Stealer`, `StealResult`, `WorkStealingPool`, `BoundedQueue`). |
| `runtime.syscall` | Platform `sys.*` intrinsic imports.                                |
| `runtime.sync`    | Thin re-export of `spin_loop_hint` only (from `core.intrinsics.runtime.sync`). |
| `runtime.cbgr`    | CBGR-runtime glue: generation / epoch trackers.                    |
| `runtime.ctx_bridge` | Bridges between slot-based context access and the language's `using [...]` clause. |
| `runtime.text`    | Re-exports runtime text intrinsics.                                |
| `runtime.async_ops` | Implementation of `await` / `select` at the op-code level.       |
| `runtime.spawn`   | Scoped environment options and typed submission to the active async executor. |

## Execution environment — `runtime.env`

`ExecutionEnv.new()` creates a standalone root with no attached allocator,
executor, or I/O driver; `root.fork()` creates a child with a fresh ID,
generation tracker, circuit-breaker table, and defer stack while inheriting
capability bindings, retry policies, and configured runtime services.
Its four pillars are `MemoryContext` (carrying `ExecutionTier`),
`CapabilityContext`, `RecoveryContext`, and `ConcurrencyContext`
(carrying `EnvIsolationLevel` and `RuntimeRestartPolicy`).
`ExecutionEnv` exposes `id()`, `parent_id()`, `age_nanos()`,
`memory()` / `memory_mut()`, `capabilities()` / `capabilities_mut()`,
`error_recovery()` / `error_recovery_mut()`, `concurrency()` /
`concurrency_mut()`, and `cleanup()` (invoked automatically by `Drop`).

To scope an environment to a synchronous operation, call
`core.runtime.run(operation: fn(&mut ExecutionEnv)) -> Result<(), RuntimeScopeError>`,
or implement the `RuntimeOperation` protocol (`fn apply(self, env: &mut ExecutionEnv)`)
and pass the value to `run_operation`. Scoped entry pushes a thread-local
context frame and records its frame token in `RUNTIME_SCOPE_SLOT` (slot
`12_u8`), so `core.runtime.is_initialized()` reports whether the calling
thread is inside an active runtime scope; the environment itself is passed
explicitly as `&mut ExecutionEnv` to the callback rather than retrieved through
an ambient global accessor. Nested calls push independent frames
and receive distinct environments; dropping the internal affine `RuntimeFrame`
guard pops the frame on both normal return and unwind in the interpreter.
Initialization and context-frame failures return `RuntimeScopeError`
(`Initialization(RuntimeInitError) | Context(SysContextError)`). Native
callback entry can fail during an owned-value copy.

A `CapabilityLoan<T>` (`CapabilityLoan.new(&value)`) holds a typed borrow that
`CapabilityBinding.from(&loan)` stores in `CapabilityContext`'s numbered
`slots` or dynamic `dynamic_ctx` tables. Keep both the value and the loan
holder alive for every environment that borrows them. This example overrides a
quota in a child and reads both quotas back. The checked lookup runs in the
interpreter; native compilation stops at the dynamic type test.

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

`RecoveryContext` embeds task-local fault-tolerance state inline to avoid
heap allocation on the hot path:

- **Circuit breakers (`EnvCircuitBreakers`):** eight inline 64-byte
  `EnvInlineCircuitBreaker` slots store services whose names fit in 24 UTF-8
  bytes and whose policy bounds fit `failures_to_open <= 65535`,
  `trial_limit <= 65535`, and `cooldown_ms <= 4294967295`. Wider policies,
  longer names, and entries beyond eight spill into an owned heap map
  (`overflow: Maybe<Map<Text, CircuitBreaker>>`); re-registering an inline
  service with parameters outside the compact limits removes its inline slot
  and moves it into `overflow`. Register and query services through
  `register_circuit_breaker(name, config)` and `get_circuit_breaker(&name)`.
- **Retry policies and defers:** four inline 32-byte `EnvInlineRetryPolicy`
  slots with an optional `retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>`,
  plus a LIFO `defer_stack` driven by `push_defer` / `run_defers` (executed
  automatically by `ExecutionEnv.cleanup` on `Drop`).

`SupervisorSpawnConfig.with_context(&holder)` (also buildable via
`SpawnConfigBuilder` with a task `PriorityLevel`) supplies the same kind of
binding to `apply_to_env(parent.fork())`. Detached `spawn_with` accepts a
`Send` future with a `Send` output and returns a `Result`. Its success value
is the active executor's typed join handle. Each error owns the input future.
`NoActiveExecutor` reports a missing executor, `ScopedEnvironment` an explicitly
active borrowed environment, and `UnsupportedConfiguration` an override the
executor cannot retain across polls. See [environment fields and fork semantics](/docs/architecture/execution-environment).

## Runtime configuration

`with_runtime<R, F>(operation)` initializes profile `R: RuntimeConfig`, enters
a `RUNTIME_SCOPE_SLOT` frame, builds an `ExecutionEnv` configured with borrowed
handles to the profile's allocator (plus executor and I/O driver when the
`async` / `io` features are active), and lends `(&R, &mut ExecutionEnv)` to the
synchronous callback. An internal affine `RuntimeOwner<R>` guard guarantees
`profile.shutdown()` runs once after the callback and its environment finish,
on both normal return and unwind in the interpreter. `run` and `run_operation`
create a scope without initializing a custom profile.

Host profiles (`FullRuntime`, `SingleThreadRuntime`, `SyncRuntime`) back their
`RuntimeAllocator` with `TieredAllocator` or `SimpleAllocator` (pairing with
`ProfileTls` thread-local lease tracking on macOS); `EmbeddedRuntime` uses an
inline `StackAllocator<4096>` with `NoopExecutor` and `NoopDriver`.

`core.runtime.config.RuntimeConfig` associates each profile with an allocator,
an executor and an I/O driver. Every executor has a lifecycle. Code generic over
`RuntimeExecutor` can inspect its task count and shut it down. For example, the
synchronous profile has no scheduled asynchronous work.

A profile lends its own services through `allocator_ref()`, `executor_handle()`
and `io_driver_ref()`. Mount `RuntimeConfig` to call them. These methods are
part of the protocol in every profile, even when the application enables
no package features. Custom profiles implement all three accessors.
Synchronous profiles can return `NoopExecutor` and embedded profiles can
return `NoopDriver`. The concrete service determines which operations work.

To prepare a request, mount `IoOp` from `core.runtime.config` (drivers
implement `RuntimeIoDriver`, yield `IoCompletion`, and report failures via
`RuntimeIoError`).
Each variant exposes the fields needed to construct it. `Read` and `Write`
take a descriptor, a borrowed buffer and an offset. `Connect` takes a
descriptor and a borrowed socket address. `Accept` and `Close` take a
descriptor. Constructing a request does not perform I/O.

The full profile's driver performs the operation during `submit` and can
block the caller. A successful submission returns an opaque `IoHandle`.
Pass it to `wait` on the same driver to consume the result once. An
operation can fail even when submission succeeded.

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

### Choosing a runtime profile

The default configuration for macOS and Linux on x86-64 or ARM64, and
Windows on x86-64, enables `runtime = "full"`. An explicit runtime setting
replaces that default. The profile used to prepare a library determines
which declarations its archive contains. A reduced archive cannot supply
`FullRuntime` to an application that requests it.

The `full` and `single_thread` profiles expose `core.runtime.task_queue`.
A `WorkDeque` owner pops the newest task. A stealer takes the oldest.
A busy ring gives `StealResult.Retry` to `steal()`. Operations that wait
for the ring mutex include `push`, `pop`, `try_pop` and `steal_retry`.
The executor uses a separate queue for scheduled tasks.

The platform I/O driver in `full`, `single_thread` and `no_async` performs
the operation during `submit`. Submission can block. The driver queues
the result and releases the caller's borrowed buffer before returning.
Reads and writes can complete partially, with at most 4096 bytes per
submission. Consume each result once with `wait(handle)` or `poll`.
A missing handle gives `WouldBlock` while the driver is open.

`FullRuntime` and `SingleThreadRuntime` use `ProfileExecutor`. Its
`AsyncExecutor` contract adds two operations. `block_on(future)` returns the
concrete future's associated `Output`. `spawn(future)` returns a
`JoinHandle<F.Output>` and requires both the future and its output to satisfy
`Send`. Code that needs either operation can declare an `AsyncExecutor` bound.

## Configuring asynchronous workers

`AsyncRuntimeConfig.worker_threads(count)` overrides the profile's worker
count. Zero keeps polling on the calling thread. A positive value requests
that many workers. A negative value returns an error.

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

Pass the validated configuration to `AsyncRuntime.with_config`. The full
profile requests the host's logical CPU count. The single-thread profile
sets the count to zero and disables work stealing.

## Runtime metrics and benchmarking — `runtime.mod`

`core.runtime` also defines the lightweight `Runtime` metrics facade and the
built-in benchmarking harness used by `@bench` functions:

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

The `Runtime` facade methods are placeholder accessors that report `0`
(`current_epoch`, `memory_usage`, `allocation_count`) or perform no-op calls
(`advance_epoch`, `validate_all`).

For iteration-based timing, `core.runtime` provides `Bencher` (`new`, `iter`,
`ns_per_iter`, `elapsed`, `with_iterations`), the `benchmark(name, f) -> BenchmarkResult`
helper, `BenchmarkResult` (`name`, `ns_per_iter`, `iterations`, `total_ns`),
and the `Benchmark` context (`new`, `run`, `report`).

`core.runtime` also re-exports low-level runtime intrinsics from
`core.intrinsics` for executor and supervisor wiring: `global_allocator`,
`default_executor`, `default_io_driver`, `middleware_chain_empty`,
`single_thread_block_on`, `exec_with_recovery`, `spawn_supervised`,
`supervisor_log_escalation`, and `supervisor_set_parent`.

## Supervision — `runtime.supervisor`

Erlang/OTP-style supervision over async tasks. A supervisor owns a
set of children; each child has a `ChildSpec` that declares how the
supervisor reacts when the child fails.

### Key types

```verum
public type SupervisorId is (UInt64);
public type ChildId      is (UInt64);

public type SupervisionStrategy is
    | OneForOne          // restart only the failing child
    | OneForAll          // restart every child on any failure
    | RestForOne;        // restart the failing child and its successors

// NOT `RestartStrategy` — that name belongs to a different type in
// `runtime.env`. The supervisor's is prefixed.
public type SupervisorRestartStrategy is
    | Permanent          // always restart
    | Transient          // restart on abnormal exit only
    | Temporary;         // never restart

public type FailureReason is
    | NormalExit
    | ErrorExit(Text)
    | Panic(Text)
    | Timeout
    | Cancelled
    | Manual             // operator-initiated restart
    | SupervisorShutdown;

public type ChildStatus is
    | Running | Starting | Restarting | Terminated | Failed | Stopped;

// A tracker, not a pair of settings: the counters are atomic and live
// in the type, so a supervisor reads the window without a lock.
public type RestartIntensity is {
    max_restarts:    UInt16,
    window_ms:       UInt64,
    restart_count:   AtomicU16,
    window_start_ms: AtomicU64,
    last_restart_ms: AtomicU64,
};

// No `start` factory, no `modules` list, no `ty`, no `significant` —
// a child is named and scheduled, and the work is handed to
// `SupervisorHandle.supervise` rather than stored in the spec.
public type ChildSpec is {
    name:                Text,
    restart:             SupervisorRestartStrategy,
    shutdown_timeout_ms: UInt32,
    max_restarts:        UInt16,
    restart_window_secs: UInt32,
    priority:            UInt8,        // higher starts earlier, stops later
};

public type ShutdownStrategy is
    | Graceful { public timeout_ms: UInt32 }   // cancel, wait, then force
    | Brutal   { public timeout_ms: UInt32 }   // force after a minimal timeout
    | Infinite;                                // wait forever
```

`ChildSpec.new(name)` gives Transient / 5000 ms / 10 restarts per 60 s /
priority 100; `ChildSpec.permanent(name)` differs only in the restart
strategy. `ShutdownStrategy.graceful()` is 5000 ms and
`ShutdownStrategy.brutal()` is 100 ms.

`ChildSpec` and `SupervisorRestartStrategy` implement `Clone`. Cloning a child specification preserves its name, restart policy, limits, timeout and priority. A configuration can also hold and clone an optional child specification.

### Creating a supervisor

```verum
// The window lives here as two plain numbers; `RestartIntensity` is the
// runtime tracker the supervisor builds from them. There is no
// `AutoShutdownStrategy`, and the name is a `Text`, not a `Maybe<Text>`.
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
    public fn one_for_one(name: Text) -> Self;      // and the other two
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

Pass a factory to `supervise` so each restart creates a fresh future. Use
`status()` to inspect the registered and running child counts. During
`shutdown()`, the supervisor closes registration and stops its children in
priority order.

`set_parent(&parent)` keeps a weak link. Keep a handle to the parent for
as long as it should receive escalations. Attempting to link a supervisor
to itself or to one of its descendants returns `SupervisorError.InvalidSpec`
and preserves its existing parent.

### Built-in shortcuts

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

### Escalation

When a supervisor exceeds `RestartIntensity`, it escalates to its
parent supervisor according to `EscalationPolicy`:

```verum
public type EscalationPolicy is
    | RestartSubtree         // restart every child of this supervisor
    | EscalateToParent       // the @default arm
    | Terminate              // stop the whole tree
    | LogAndIgnore;          // for non-critical children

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

`EscalateToParent` follows live parent links until it reaches a supervisor
with another policy. If the last supervisor in the chain also uses
`EscalateToParent`, it logs the failure and shuts down its children.
The escalation message includes the originating failure and the IDs of
the supervisors that forwarded it.

## Recovery — `runtime.recovery`

Retry loops, circuit breakers, backoff and jitter. Available on
every profile (including `no_async` — the synchronous form uses the
same types).

### Retry

Every name in this module carries a `Recovery` prefix — `BackoffStrategy`
and `RetryPolicy` unprefixed are not declared. Delays are milliseconds,
not `Duration`, and there is no Fibonacci arm.

```verum
public type RecoveryBackoffStrategy is
    | Fixed       { public delay_ms: UInt64 }
    | Linear      { public base_ms: UInt64, public increment_ms: UInt64, public max_ms: UInt64 }
    | Exponential { public base_ms: UInt64, public max_ms: UInt64, public multiplier: Int }
    | None;                                       // immediate retry

implement RecoveryBackoffStrategy {
    public fn calculate_delay_ms(&self, attempt: Int) -> UInt64;
    public fn exponential(base_ms: UInt64, max_ms: UInt64) -> Self;   // multiplier 2
}

// A sum type, not a function type.
public type RetryPredicate is
    | AllErrors
    | TransientOnly                    // timeouts, connection reset
    | Custom(fn(&Text) -> Bool);

public type JitterConfig is
    | None
    | Proportional(UInt8)              // percentage 0-100 of the delay
    | Fixed(UInt64)                    // plus or minus this many ms
    | Full;                            // 0 .. delay

implement JitterConfig {
    public fn apply(&self, delay_ms: UInt64) -> UInt64;
}

// The config and the policy are two types: the policy carries the
// running state.
public type RuntimeRetryConfig is {
    public max_attempts: Int,
    public backoff:      RecoveryBackoffStrategy,
    public jitter:       JitterConfig,
    public retry_on:     RetryPredicate,
};

public type RecoveryRetryPolicy is {
    public config:          RuntimeRetryConfig,
    public current_attempt: Int,               // retries recorded; starts at zero
    public total_retries:   Int,
    public last_error:      Maybe<Text>,
};
```

The retry policy takes ownership of the message passed to `record_retry(message)`.
The latest message is available in `last_error`. Calling `reset()` clears it and
resets `current_attempt`. The lifetime counter `total_retries` is preserved.

### Circuit breaker

```verum
// Three bare variants — the deadline and the trial count are state on
// the breaker, not payload on the state.
public type RecoveryCircuitState is
    | Closed                 // normal
    | Open                   // rejecting
    | HalfOpen;              // testing recovery

public type RecoveryCircuitBreakerConfig is {
    public failure_threshold:  UInt16,
    public required_successes: UInt16,
    public timeout_ms:         UInt32,        // Open -> HalfOpen after this
    public error_predicate:    ErrorPredicate,
};

public type RecoveryCircuitBreaker is { /* atomic state */ };
public type CircuitBreakerStats is { /* counters */ };
public type CircuitBreakerError<E> is
    | Open                     // the breaker rejected the call; no inner error
    | Failed(E);               // the call ran and failed, carrying E
```

`execute_with_retry` takes a mutable policy and a zero-argument function. Each
attempt calls that function to create a fresh future with `Output = Result<T, E>`.
`execute_with_circuit_breaker` takes a shared breaker and the same kind of
function. An open breaker returns `CircuitBreakerError.Open` before invoking
the function. A failed call returns `CircuitBreakerError.Failed(error)`, even
when the configured predicate excludes that error from the failure counter.

Both helpers can return a reference that the factory already holds. The
referent must outlive the returned result. A future can suspend and then
return that reference. Returning a reference to a field owned by the
temporary future would leave the caller with a dangling reference, so the
compiler rejects that implementation.

### The inline variants

`InlineCircuitBreaker` and `InlineRetryPolicy` are stored by value to
avoid a heap allocation on the hot path; `RecoveryCircuitBreaker` and
`RecoveryRetryPolicy` above are for long-lived state shared across
tasks. `RuntimeRecoveryStrategy` selects between them.

## Threads — `runtime.thread`

OS-level threads. Available only on profiles that have threading
(`full`, `no_async`). Suspended on `single_thread`, `no_heap`,
`embedded`. The module declares
`@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`
as its supported platform boundary; FreeBSD is excluded at the module
boundary rather than falling back to a host implementation.

On macOS, `ThreadId.current()` and `Thread.current_id()` return the Darwin
kernel identifier for the calling thread. Yielding preserves that identity.
`Thread.available_parallelism()` reports the number of processors available
to the process. `Thread.sleep_ms(n)` and `Thread.sleep(duration)` suspend the
calling thread. A zero or negative duration returns immediately. Scheduling
may cause a positive sleep to last longer than requested.

On native macOS, `Thread.builder().name("sum").spawn(calculate)` starts a
joinable thread. If `calculate` returns `19 * 4 - 3`, joining the handle
returns `Result.Ok(73)`. The callback must be synchronous and capture no
values. A closure with a captured local or a rejected stack size gives
`ThreadError.SpawnFailed` before the callback runs. Use `ThreadBuilder.spawn`
to handle startup failure. The convenience `Thread.spawn` panics on failure.
The high-level builder returns `SpawnFailed` on native Linux and Windows.

A handle can be joined once. Its identifier becomes available when the worker
starts. Joining waits for the worker and moves its result to the caller.
A panic in the callback produces `ThreadError.Panicked`. A failed native join
produces `ThreadError.JoinFailed`. Dropping an unjoined handle detaches the
worker. Its result is released once the worker is finished.

The interpreter reports an unsupported operation for `pthread_create`,
`pthread_join` and `pthread_detach`, including declarations with an explicit
foreign link name. It also rejects raw Linux `clone` and `clone3` syscalls.

```verum
public type ThreadId is { public id: UInt64 };  // PartialEq, Eq, Hash, Clone, Copy, Debug, Display
public type Thread   is ();

public type affine ThreadJoinHandle<T> is { /* private fields */ };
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

`StackTrace.capture()` records up to 64 active frames on the calling thread,
starting with the innermost call. The interpreter supplies function names and
available source locations. Its frames have a zero instruction pointer.
Native macOS frames contain return addresses. Their symbol and source fields
are empty. Other native targets can return an empty trace.

Use `trace.len()` or `trace.is_empty()` before indexing `trace.frames()`.
For example, `trace.frames()[0].ip` reads the innermost return address on
native macOS. `StackTrace.empty()` constructs an empty trace on every tier.

## Blocking worker pools

Use `ThreadPool` for blocking work with an integer argument.
Use a free function or a closure with no captured values. Submission checks
the callable even when it arrives through another function. A callback that
captures a value or reference is refused before the job enters the queue.

A local pool reuses its workers. The process-wide pool starts on its first
submission. `pool.submit(func, arg)` is an instance method while
`ThreadPool.global_submit(func, arg)` is a **static** method on `ThreadPool`;
both accept `fn(Int) -> Int` and return a `PoolTaskHandle`, so jobs can be
collected in any order.

| Method | Kind | Signature |
|---|---|---|
| `ThreadPool.new` | Static | `fn new(num_workers: Int) -> ThreadPool` (defaults to `4` when `<= 0`) |
| `ThreadPool.submit` | Instance | `fn submit(&self, func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.global_submit` | Static | `fn global_submit(func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.dispatch` | Instance | `fn dispatch(&self, func: fn(Int), arg: Int)` |
| `ThreadPool.global_dispatch` | Static | `fn global_dispatch(func: fn(Int), arg: Int)` |
| `PoolTaskHandle.join` | Instance | `fn join(&mut self) -> Int` (idempotent; subsequent calls return `0`) |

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

The interpreter executes jobs submitted with `submit` and `global_submit` on the calling thread. On Darwin, native workers
execute the callback on operating-system threads. Other native targets do not
provide this pool. A positive worker count selects the size of a local
pool. Passing zero or a negative count selects four workers.

For a job that publishes its own completion, use `pool.dispatch(callback, arg)`
or `ThreadPool.global_dispatch(callback, arg)`. Both take a `fn(Int)` and
return `Unit`. The public pool callbacks must complete without suspending.
On Darwin, dispatch returns when the queue accepts the job. A full queue
waits for capacity. The interpreter runs a local callback during submission
and queues nested global callbacks for the next scheduler turn. Closing a
local pool drains its accepted jobs.

Asynchronous database workers and filesystem watchers enter through a
separate scheduler operation. The interpreter queues the worker before
running its first instruction and preserves its local values across a yield.

Dropping the local pool joins its workers. A completion handle can outlive that
pool. Its first `join()` returns the callback result, and subsequent calls
return zero. Dropping an uncollected handle waits for completion and discards
the result.

## Time — `runtime.time`

`runtime.time` is a thin re-export of the canonical, wired
declarations in `core.intrinsics.runtime.time` — one source of truth
for both tiers, maintaining a single canonical definition rather than duplicating runtime trees. `Instant`,
`Duration`, and calendar types live in [`core.time`](/docs/stdlib/time), not here.

```verum
public mount core.intrinsics.runtime.time.{
    monotonic_nanos,   // fn() -> UInt64 — monotone nanoseconds
    realtime_secs,     // fn() -> Int64  — Unix seconds
    realtime_nanos,    // fn() -> UInt64 — Unix nanoseconds
    num_cpus,          // fn() -> Int    — logical CPU count
    sleep_ms,          // fn(ms: UInt64)
    sleep_ns,          // fn(ns: UInt64)
};
```

Consumer mounts preserve the qualified target of each re-export.
`core-tests/runtime/time/` checks `monotonic_nanos` and `num_cpus` through
this shim so they reach their intended runtime implementations.

## Thread-local storage — `runtime.tls`

`runtime.tls` is a thin re-export of `core.intrinsics.runtime.tls` —
the raw slot API over a dedicated `user_tls_slots` store (VBC opcodes
`TlsGet` `0xE9` / `TlsSet` `0xEA`, `SyncExtended` `0xF3` `TlsSlot*`
sub-opcodes `0x50–0x54`, and `PushContext` / `PopContext` `0xB3` / `0xB4`;
the context system populates separate high slots and cannot collide).

```verum
public mount core.intrinsics.runtime.tls.{
    tls_get_base,      // fn() -> *mut Byte
    tls_slot_get,      // fn(UInt8) -> *const Byte
    tls_slot_set,      // fn(UInt8, *const Byte)
    tls_slot_clear,    // fn(UInt8)
    tls_slot_has,      // fn(UInt8) -> Bool
    tls_frame_push,    // fn() -> *const Byte   — balanced pair:
    tls_frame_pop,     // fn()                  — pops the TOP frame
    tls_read_ptr, tls_write_ptr,      // <T> raw offset access
    tls_read_i32, tls_write_i32,
    tls_read_usize, tls_write_usize,
};
```

Note the frame discipline: `tls_frame_pop()` takes NO argument — it is
a balanced-stack pop, not a token-addressed restore.

## Stack / arena / pool allocators — `runtime.stack_alloc`

Deterministic-latency allocators over fixed `[Byte; SIZE]` buffers.
PRIMARY use is the `no_heap` / `embedded` profiles (EmbeddedRuntime's
allocator). The module is not cfg-gated; its self-contained
implementations are also available on the full
runtime (request arenas, connection pools).  The real API surface:

```verum
public type StackAllocator<const SIZE: Int> is { /* buffer + bump top + watermark */ };
public type StackSavepoint is { public top: Int, public alloc_count: Int };
public type ArenaAllocator<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> is { /* chunked */ };
public type PoolAllocator<const BLOCK_SIZE: Int, const BLOCK_COUNT: Int> is { /* freelist */ };
// Presets: TinyStackAllocator (1 KiB) / Small (4) / Medium (16) / Large (64)

implement<const SIZE: Int> StackAllocator<SIZE> {
    public fn new() -> Self;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn dealloc(&mut self, ptr: *mut Byte, layout: Layout);   // LIFO only
    public fn save(&self) -> StackSavepoint;
    public fn restore(&mut self, savepoint: StackSavepoint);
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining(&self) -> Int;
    public fn watermark(&self) -> Int;
    public fn alloc_count(&self) -> Int;
    public fn reset(&mut self);       // keeps the lifetime watermark
    public fn reset_all(&mut self);   // clears the watermark too
}
```

The three allocators implement `core.mem.allocator.Alloc`. Stack allocations align the returned address within the backing buffer. An arena moves to a later chunk when the requested size and alignment cannot fit in the current one. A pool tracks its free blocks separately from their contents, including blocks smaller than a machine word. An oversized or exhausted request preserves live allocations. Reallocation preserves the initialized prefix that fits the new size.

This pool has room for one block. The second allocation reports exhaustion, and the byte in the first block stays readable until it is freed.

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

The concrete types and calls through `Alloc` work in source-compiled and saved VBC. Loading a const-generic method through the standard-library archive has a separate method-lookup limitation.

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

`ScopedStack<SIZE>` and `ScopedArena<CHUNK_SIZE, MAX_CHUNKS>` wrap a mutable
borrow of a `StackAllocator` or `ArenaAllocator` and automatically restore its
savepoint on `Drop`. Convenience aliases include `SmallArena` (4 KiB × 16),
`MediumArena` (16 KiB × 32), and `ConnectionPool` (`PoolAllocator<1024, 128>`).

Build-time profile enforcement — such as rejecting `Heap.new(v)` under
`no_heap` — is unimplemented; see
[runtime tiers → profiles](/docs/architecture/runtime-tiers#axis-3-runtime-profiles).

## Context bridge — `runtime.ctx_bridge`

`core.runtime.ctx_bridge` bridges AOT-emitted `CtxGet`, `CtxProvide`,
`CtxEnd`, and spawn trampolines to the canonical slot store in
`core.sys.common` (platform TLS slots under AOT; the interpreter's
`ContextStack` under Tier 0).

| Function | Signature | Behaviour |
|---|---|---|
| `env_ctx_get` | `fn env_ctx_get(slot_id: Int) -> Int` | Reads raw slot word for `slot_id`, or `0` if unset or out of range. |
| `env_ctx_set` | `fn env_ctx_set(slot_id: Int, value: Int)` | Installs `value` into slot `slot_id`; panics if `slot_id` is outside `0..CONTEXT_SLOT_COUNT`. |
| `env_ctx_end` | `fn env_ctx_end(slot_id: Int)` | Clears slot `slot_id` at scope exit; panics if `slot_id` is outside `0..CONTEXT_SLOT_COUNT`. |
| `env_active_slot_count` | `fn env_active_slot_count() -> Int` | Counts currently populated context slots in `0..CONTEXT_SLOT_COUNT`. |
| `env_install_parent_contexts` | `fn env_install_parent_contexts(slots_ptr: Int, count: Int)` | Copies `count` packed 16-byte `(slot_id: Int64, value: Int64)` entries from a parent spawn buffer into the child thread's TLS slots with null, negative-count, and overflow guards. |

## Work-stealing and bounded queues — `runtime.task_queue`

`core.runtime.task_queue` provides mutex-guarded generic work-stealing
deques and a bounded MPMC FIFO queue (distinct from the executor's
internal fixed-size `ChaseLevDeque`). Owners pop their newest task
(`pop_back`) while stealers claim the oldest task (`pop_front`).

| Type | Key methods | Semantics |
|---|---|---|
| `StealResult<T>` | `Success(T) \| Empty \| Retry`; `is_success()`, `is_empty()`, `into_option() -> Maybe<T>` | Outcome of a non-blocking steal attempt (`Retry` when the victim queue's lock is contended). |
| `WorkDeque<T: Send>` | `new()`, `with_capacity(cap)`, `stealer() -> Stealer<T>`, `push(value)`, `pop() -> Maybe<T>`, `try_pop()`, `len()`, `is_empty()`, `capacity()` | Owner-side deque (`DEFAULT_CAPACITY = 256`, `MIN_CAPACITY = 16`, `MAX_CAPACITY = 1 << 24`). Implements `Send` + `Sync` when `T: Send`. |
| `Stealer<T: Send>` | `steal() -> StealResult<T>`, `steal_retry() -> Maybe<T>`, `steal_batch(&mut List<T>, max: Int) -> Int`, `len()`, `is_empty()`, `Clone` | Cloneable stealer handle. `steal()` skips busy rings with `Retry`; `steal_retry()` and `steal_batch()` wait for the lock. |
| `WorkStealingPool<T: Send>` | `new(worker_count)`, `deque(worker_id) -> &WorkDeque<T>`, `stealers_for(worker_id) -> &List<Stealer<T>>`, `try_steal(worker_id, start_index: &mut Int) -> Maybe<T>`, `total_tasks() -> Int` | Collection of per-worker deques with round-robin peer stealing that advances `start_index` on success. |
| `BoundedQueue<T: Send>` | `new(capacity)`, `try_push(value) -> Result<(), T>`, `try_pop() -> Maybe<T>`, `len()`, `is_empty()`, `is_full()`, `capacity()` | Bounded MPMC FIFO (capacity rounded up to a power of two, minimum 2). A full queue returns `Result.Err(value)` without dropping the item. |

## Typed concurrency — `core.concurrency`

For higher-level typed concurrency models beyond `core.async` and
`core.sync`, see **[`core.concurrency`](/docs/stdlib/concurrency)**:

- `core.concurrency.process` — Hoare-CSP and π-calculus process algebra
  where concurrent processes compose over typed channels.
- `core.concurrency.session` — Honda-Vasconcelos-Kubo session-typed
  channel protocols (`Send`, `Recv`, `End`) checked at compile time to
  prevent protocol mismatches and deadlocks.

For OS child-process execution (`Command`, `Child`, `ExitStatus`,
`Stdio`), see **[`core.io`](/docs/stdlib/io)** (`core.io.process`).
For terminal and TTY control, see **[`core.term`](/docs/stdlib/term)**.

## See also

- **[architecture → execution environment](/docs/architecture/execution-environment)**
  — the full θ+ layout and lifecycle.
- **[architecture → runtime tiers](/docs/architecture/runtime-tiers)**
  — execution mode, CBGR safety tiers, and the six runtime profiles.
- **[stdlib → async](/docs/stdlib/async)** — `Future`, `Task`,
  `nursery`, `spawn_with`, channels, streams.
- **[stdlib → concurrency](/docs/stdlib/concurrency)** — π-calculus
  process algebra and session-typed protocols.
- **[stdlib → io](/docs/stdlib/io)** — files, streams, and child processes (`core.io.process`).
- **[stdlib → sync](/docs/stdlib/sync)** — mutexes, rwlocks,
  atomics, barriers.
- **[stdlib → term](/docs/stdlib/term)** — terminal styling, layout, and TTY primitives.
- **[language → async & concurrency](/docs/language/async-concurrency)**
  — the user-facing language constructs.
- **[language → error handling](/docs/language/error-handling)** —
  `throws`, `try`, `recover`, `defer`, `errdefer`.
