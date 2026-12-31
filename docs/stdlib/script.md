---
sidebar_position: 33
title: script
description: Embedded scripting — a host Verum program compiles and runs Verum scripts at runtime, in-process, on the same VBC interpreter, with typed value marshaling, host callbacks, compile-once sessions, and shared worlds.
status: partial
status_detail: "Interpreter conformance tests in core-tests/script/engine cover Engine.{eval, call, load, stdout, last_error_kind}, Session.call, World.eval, and ErrorKind classification, alongside regressions for captured and generic host callbacks, host identity, and Engine handle lifetime; complete sandboxing and native AOT parity remain tracked separately."
---

# `core.script` — Verum as its own scripting language

**Layer:** Ring 4 (`language-services`) · **Mount:** `mount core.script.{Engine, Session, World, ScriptValue, ScriptResult, ErrorKind};`

`core.script` lets a host Verum program compile and execute Verum scripts dynamically at runtime, in-process, on the same VBC interpreter the host runs on—with no secondary VM runtime. Scalars (`Nil`, `Bool`, `Int`, `Float`), `Text`, `List`, and `Map` marshal recursively to arbitrary nesting depth across the host/script boundary.

Choose `core.script` when embedding user-supplied plugins, rule engines, or game/workflow scripts inside a Verum host process. For standalone command-line `.vr` scripts run directly from the shell, see [Script mode](../getting-started/script-mode.md) and [`core.shell.script`](./shell.md#script).

## Choosing a scripting API {#choosing-a-scripting-api}

| Need | Reach for | Primary surface |
| --- | --- | --- |
| One-shot dynamic evaluation with host globals and callbacks | `Engine.new()` | `eval`, `call`, `call_args`, `set_*`, `register`, `stdout` |
| Resource-bounded evaluation with memory, fuel, and wall-clock caps | `Engine.sandboxed(...)` | `Engine.sandboxed(mem, fuel, ms)`, `last_error_kind`, `ErrorKind` |
| Compile once (single or multi-module) and invoke repeatedly on one shared heap | `Session` | `Engine.load`, `Engine.link`, `Engine.link2`, `Session.call` |
| Stateful REPL or notebook carrying shared globals and heap across whole-script runs | `World` | `World.new`, `World.eval`, `script_set_*`, `script_global_*` |
| Standalone CLI `.vr` scripts run directly from the shell (no host embedding) | [Script mode](../getting-started/script-mode.md), [`core.shell.script`](./shell.md#script) | Shebang/frontmatter runner, `args`, `arg`, `bootstrap`, `script_main` |

## Quick start {#quick-start}

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 7 * 6 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert_eq(value, 42),
        ScriptResult.Err(msg) => panic(f"script failed: {msg}"),
        _ => panic("unexpected script return value"),
    }
}
```

## Public API surface (`core.script.engine`)

`core.script` re-exports six primary types from `core.script.engine`:

| Type | Role |
| --- | --- |
| `Engine` | `affine` compile-and-run host surface (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`; freed on `Drop`) |
| `Session` | `affine` compile-once handle over one or more linked scripts sharing one heap (`call(fn_name)`; freed on `Drop`) |
| `World` | `affine` persistent evaluation environment whose shared table and heap carry across whole-script evaluations (`new`, `eval(source)`; freed on `Drop`) |
| `ScriptValue` | Marshaled boundary value: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown` |
| `ScriptResult` | Evaluation outcome: `Ok(ScriptValue)` or `Err(Text)` |
| `ErrorKind` | Failure category returned by `Engine.last_error_kind()`: `NoError` (0), `Compile` (1), `Runtime` (2), `NotFound` (3), `Unavailable` (4), `Internal` (5) |

### `Engine` vs `Session` vs `World` {#engine-vs-session-vs-world}

| Handle | Compilation model | State & heap lifetime | Host globals / callbacks | Best for |
|---|---|---|---|---|
| `Engine` | Compiles on every `eval` / `call` / `call_args` | Fresh heap per call; limits set via `Engine.sandboxed(...)` | Supports `set_*` globals and `register` callbacks | One-shot rule evaluation, untrusted snippets, and creating `Session` handles |
| `Session` | Compile once via `Engine.load` / `link` / `link2`, invoke many times with `call(fn_name)` | Shared heap across all `call` invocations in the session | Inherits engine globals & callbacks from creation time | Hot-loop plugins, multi-module scripts, and repeated callback invocations |
| `World` | Compiles each `eval(source)` dynamically against an existing world | Persistent heap and shared table carried across whole-script evaluations | Self-contained persistent evaluation state | Interactive REPLs, stateful notebooks, and incremental script workspaces |

### `Engine`, `Session`, and `World` methods

| Receiver | Method | Signature | Behavior |
| --- | --- | --- | --- |
| `Engine` | `new` | `fn() -> Engine` | Creates an engine with default (permissive) limits |
| `Engine` | `sandboxed` | `fn(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64) -> Engine` | Creates a resource-bounded engine (`0` leaves an individual limit unbounded) |
| `Engine` | `set_int` | `fn(&self, name: Text, value: Int)` | Seeds an `Int` host global readable via `script_global_int` |
| `Engine` | `set_text` | `fn(&self, name: Text, value: Text)` | Seeds a `Text` host global readable via `script_global_text` |
| `Engine` | `set_bool` | `fn(&self, name: Text, value: Bool)` | Seeds a `Bool` host global readable via `script_global_bool` |
| `Engine` | `set_float` | `fn(&self, name: Text, value: Float)` | Seeds a `Float` host global readable via `script_global_float` |
| `Engine` | `set_list<T>` | `fn(&self, name: Text, value: List<T>)` | Marshals a `List` global readable via `script_global_list` |
| `Engine` | `set_map<K: Hash + Eq, V>` | `fn(&self, name: Text, value: Map<K, V>)` | Marshals a `Map` global readable via `script_global_map` |
| `Engine` | `register` | `fn(&self, name: Text, f: fn(Int) -> Int)` | Registers a host callback callable via `script_host_call_int` |
| `Engine` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Compiles and runs `main` in `source` |
| `Engine` | `call` | `fn(&self, source: Text, fn_name: Text) -> ScriptResult` | Compiles `source` and invokes named entry `fn_name` |
| `Engine` | `call_args<T>` | `fn(&self, source: Text, fn_name: Text, args: List<T>) -> ScriptResult` | Compiles `source` and invokes `fn_name` with positional scalar arguments |
| `Engine` | `load` | `fn(&self, source: Text) -> Session` | Compiles one script once into a reusable `Session` |
| `Engine` | `link2` | `fn(&self, source_a: Text, source_b: Text) -> Session` | Links two scripts into a single shared-heap `Session` |
| `Engine` | `link` | `fn(&self, sources: List<Text>) -> Session` | Links a list of scripts into a single shared-heap `Session` |
| `Engine` | `stdout` | `fn(&self) -> Text` | Captured stdout from the engine's most recent `eval` or `call` |
| `Engine` | `last_error` | `fn(&self) -> Text` | Compile/link diagnostic from the most recent failed `link` / `link2` |
| `Engine` | `last_error_kind` | `fn(&self) -> ErrorKind` | Structured category of the engine's most recent failure |
| `Session` | `call` | `fn(&self, fn_name: Text) -> ScriptResult` | Invokes `fn_name` without recompiling, sharing state across calls |
| `World` | `new` | `fn() -> World` | Creates an empty persistent evaluation world |
| `World` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Compiles and runs `main` against the world's persistent heap and shared table |

## Worked examples

### Sandboxed execution and structured error inspection

```verum
mount core.script.{Engine, ErrorKind, ScriptResult};

fn run_untrusted(source: Text) {
    // Cap memory at 4 MiB, fuel at 50_000 instructions, wall-clock at 250 ms.
    let engine = Engine.sandboxed(4 * 1024 * 1024, 50_000, 250);

    match engine.eval(source) {
        ScriptResult.Ok(val) => print(f"ok\n"),
        ScriptResult.Err(msg) => {
            match engine.last_error_kind() {
                ErrorKind.Compile     => print(f"compile error: {msg}\n"),
                ErrorKind.Runtime     => print(f"runtime/limit error: {msg}\n"),
                ErrorKind.NotFound    => print(f"missing entry point: {msg}\n"),
                ErrorKind.Unavailable => print(f"compiler hook unavailable: {msg}\n"),
                ErrorKind.Internal    => print(f"internal error: {msg}\n"),
                ErrorKind.NoError     => {},
            }
        }
    }
}
```

### Passing typed host globals and capturing `stdout()`

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn evaluate_pricing() {
    let engine = Engine.new();
    engine.set_int("qty", 4);
    engine.set_float("unit_price", 12.5);
    engine.set_bool("member", true);
    engine.set_text("currency", "USD");

    let script = """
        mount core.intrinsics.runtime.scripting.{
            script_global_int, script_global_float,
            script_global_bool, script_global_text,
        };
        fn main() -> Float {
            let qty = script_global_int("qty") as Float;
            let unit = script_global_float("unit_price");
            let discount = if script_global_bool("member") { 0.9 } else { 1.0 };
            let total = qty * unit * discount;
            let cur = script_global_text("currency");
            print(f"computed {total} {cur}");
            total
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Float(total)) => {
            assert(total > 44.9 && total < 45.1);
            let output: Text = engine.stdout();
            assert(output.contains("USD"));
        }
        _ => panic("pricing script failed"),
    }
}

fn main() {
    evaluate_pricing();
}
```

### Registering host callbacks (`register`)

`Engine.register(name, callback)` accepts `fn(Int) -> Int`. Registered closures retain their captured environment and lexical generic arguments (including nested closures); registration preserves the callable value rather than flattening it to a bare function identifier.

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn run_with_callback() {
    let engine = Engine.new();
    let multiplier = 10;
    engine.register("scale", |x: Int| -> Int { x * multiplier });

    let script = """
        mount core.intrinsics.runtime.scripting.script_host_call_int;
        fn main() -> Int {
            script_host_call_int("scale", 7)
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 70),
        _ => panic("callback script failed"),
    }
}

fn main() {
    run_with_callback();
}
```

A callback is tied to its originating host interpreter and module. A foreign host, expired host, or host reset invalidates that authority, and callback failures propagate back through script evaluation. Engine operations use checked interpreter-owned handles with an exclusive execution lease: stale handles and reentrant access to an active engine are refused.

### Calling named functions (`call` and `call_args`)

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn invoke_named_entries() {
    let engine = Engine.new();
    let source = """
        mount core.intrinsics.runtime.scripting.script_global_int;
        fn add_offset() -> Int { script_global_int("base") + 5 }
        fn add_pair(a: Int, b: Int) -> Int { a + b }
    """;

    // Pass data via host globals + call().
    engine.set_int("base", 37);
    match engine.call(source, "add_offset") {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call failed"),
    }

    // Pass positional scalar arguments via call_args().
    match engine.call_args(source, "add_pair", List.from([19, 23])) {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call_args failed"),
    }
}
```

### Compile-once and multi-script sessions (`load`, `link`, `link2`)

`Engine.eval`, `call`, and `call_args` compile source on every call. Use `load`, `link2`, or `link` to compile once into a `Session` whose functions share one heap across `Session.call` invocations. If linking fails, inspect `engine.last_error()` and `engine.last_error_kind()` for the compile/link diagnostic.

```verum
mount core.script.{Engine, ErrorKind, ScriptResult, ScriptValue};

fn run_session() {
    let engine = Engine.new();

    // Single script compiled once:
    let single = engine.load("fn ping() -> Int { 1 } fn pong() -> Int { 2 }");
    assert(engine.last_error_kind() is ErrorKind.NoError);
    match single.call("pong") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 2),
        _ => panic(f"session call failed: {engine.last_error()}"),
    }

    // Two scripts linked into one shared session:
    let mod_a = "fn base_rate() -> Int { 15 }";
    let mod_b = "fn doubled() -> Int { base_rate() * 2 }";
    let linked = engine.link2(mod_a, mod_b);
    match linked.call("doubled") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 30),
        _ => panic(f"link2 failed: {engine.last_error()}"),
    }

    // Arbitrary list of plugin scripts:
    let plugins = engine.link(List.from([
        "fn step_one() -> Int { 10 }",
        "fn step_two() -> Int { step_one() + 5 }",
    ]));
    match plugins.call("step_two") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 15),
        _ => panic(f"link failed: {engine.last_error()}"),
    }
}
```

### Persistent multi-eval environments (`World.new` and `World.eval`)

`World` preserves a shared key/value table and heap across separate `World.eval` calls. One script writes values via `script_set_int` / `script_set_text` (or `script_set_bool`, `script_set_float`, `script_set_list`, `script_set_map`), and subsequent scripts read them back via `script_global_*`:

```verum
mount core.script.{World, ScriptResult, ScriptValue};

fn run_shared_world() {
    let world = World.new();

    let producer = """
        mount core.intrinsics.runtime.scripting.{script_set_int, script_set_text};
        fn main() -> Int {
            script_set_int("counter", 99);
            script_set_text("label", "ready");
            1
        }
    """;

    let consumer = """
        mount core.intrinsics.runtime.scripting.{script_global_int, script_global_text};
        fn main() -> Text {
            let n = script_global_int("counter");
            let tag = script_global_text("label");
            f"{tag}:{n}"
        }
    """;

    let _ = world.eval(producer);
    match world.eval(consumer) {
        ScriptResult.Ok(ScriptValue.Text(s)) => assert_eq(s, "ready:99"),
        _ => panic("world consumer failed"),
    }
}

fn main() {
    run_shared_world();
}
```

## Script-side host intrinsics (`core.intrinsics.runtime.scripting`)

Scripts running inside an `Engine` or `World` communicate with the host or shared world through the script-side intrinsics declared in `core.intrinsics.runtime.scripting`:

| Intrinsic | Signature | Behavior |
| --- | --- | --- |
| `script_global_kind` | `fn(name: Text) -> Int` | Dynamic kind tag of a host/shared global (`0` Nil/absent, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` other) |
| `script_global_int` | `fn(name: Text) -> Int` | Reads an `Int` global (`0` if absent or wrong kind) |
| `script_global_text` | `fn(name: Text) -> Text` | Reads a `Text` global (`""` if absent) |
| `script_global_bool` | `fn(name: Text) -> Bool` | Reads a `Bool` global (`false` if absent or wrong kind) |
| `script_global_float` | `fn(name: Text) -> Float` | Reads a `Float` global (`0.0` if absent or wrong kind) |
| `script_global_list<T>` | `fn(name: Text) -> List<T>` | Reconstructs a host/world `List<T>` on the script heap |
| `script_global_map<K: Hash + Eq, V>` | `fn(name: Text) -> Map<K, V>` | Reconstructs a host/world `Map<K, V>` on the script heap |
| `script_set_int` | `fn(name: Text, value: Int)` | Writes an `Int` into the shared-global table |
| `script_set_text` | `fn(name: Text, value: Text)` | Writes a `Text` into the shared-global table |
| `script_set_bool` | `fn(name: Text, value: Bool)` | Writes a `Bool` into the shared-global table |
| `script_set_float` | `fn(name: Text, value: Float)` | Writes a `Float` into the shared-global table |
| `script_set_list<T>` | `fn(name: Text, value: List<T>)` | Shares a `List<T>` into the shared-global table |
| `script_set_map<K: Hash + Eq, V>` | `fn(name: Text, value: Map<K, V>)` | Shares a `Map<K, V>` into the shared-global table |
| `script_host_call_int` | `fn(name: Text, arg: Int) -> Int` | Invokes a host-registered `fn(Int) -> Int` callback (`0` if unregistered) |

## Compiler hook, native behavior, and value boundaries

### Compiler hook requirement

`Engine` compiles source strings through the host's installed compiler hook (present in the Verum CLI, REPL, and any host linking `verum_compiler`) and executes them in the VBC interpreter. Without that hook, source evaluation fails with `ErrorKind.Unavailable`.

In stripped native executables using the low-level `core.intrinsics.runtime.scripting` surface directly, `script_engine_eval` returns an outcome where `script_outcome_is_ok` is `false` and `script_engine_last_error_kind` returns `4` (`ErrorKind.Unavailable`). Failed outcomes remain readable after the engine is freed; release each outcome with `script_outcome_free` and each engine with `script_engine_free`. Passing an expired handle or the wrong handle kind triggers a runtime error.

### Affine handles and validation scope

`Engine`, `Session`, and `World` are declared `affine` so each uniquely owns its native handle and frees it deterministically on `Drop`. The checked handle registry currently covers `Engine`; `Session`, `World`, and raw outcome handles retain raw-pointer paths requiring disciplined lifetime handling.

### Value marshaling and capability limits

- Host callbacks run against their originating host interpreter state, while script evaluation runs in its own interpreter state; values crossing the boundary are marshaled rather than sharing raw pointers across unrelated interpreters.
- `Engine.call_args` supports self-contained scalar arguments. Pass `Text`, `List`, and `Map` values via `set_text`, `set_list`, and `set_map` (and read them on the script side with `script_global_*`).
- Capability enforcement depends on the entry point: the engine's outcome execution path installs its capability policy (`ScriptCaps`), whereas compiled sessions and nested worlds do not uniformly inherit that authority. Reusing the interpreter does not by itself establish sandbox isolation for untrusted code—see [script enforcement limits](../getting-started/script-mode.md#enforcement-limits).
- Interpreter regressions in [`crates/verum_vbc/tests/script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs) cover the `Engine` wrapper, captured and nested generic callbacks, host identity checks, callback failures, and stale handles. They do not establish full module conformance, untrusted-script isolation, or native parity.

## See also

- [Script mode](../getting-started/script-mode.md) — standalone `.vr` scripts with shebangs, `// /// script` frontmatter, and content-addressed caching.
- [`core.shell.script`](./shell.md#script) — `args`, `arg`, `exit`, `die`, `bootstrap`, and `script_main` for command-line shell scripts.
- [`core.cog`](./cog.md) — `.vbca` archive inspection and cog manifests.
