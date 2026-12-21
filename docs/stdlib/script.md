---
sidebar_position: 33
title: script
description: Embedded scripting — a host Verum program compiles and runs Verum scripts at runtime, in-process, on the same VBC interpreter.
status: partial
status_detail: "Interpreter regressions cover captured and generic host callbacks, host identity and Engine handle lifetime. Session, Outcome and World retain legacy raw-handle paths; this does not establish complete sandboxing or native parity."
---

# `core.script` — Verum as its own scripting language

A host Verum program can compile and run Verum **scripts** at runtime,
in-process, on the same VBC interpreter the host itself runs on.

`Engine` compiles source through the host's installed compiler hook and runs
it in an interpreter. Without that hook, source evaluation reports
`CompilerUnavailable`; executing an already compiled module is a separate
operation. Native embedding requires its own compiler/runtime integration.

In native code, the low-level `core.intrinsics.runtime.scripting` engine
reports this failure directly. `script_engine_eval` produces an outcome for
which `script_outcome_is_ok` is false and `script_engine_last_error_kind`
on the engine returns `4` (`ErrorKind.Unavailable`). Each failed outcome
remains readable after the engine is freed. Release each outcome with
`script_outcome_free` and each engine with `script_engine_free`. Passing an
expired handle or the wrong kind of handle triggers a runtime error.

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 42 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert(value == 42),
        _ => panic("script failed"),
    }
}
```

## Public API surface

`core.script` re-exports six primary types from `core.script.engine`:

| Type | Role |
|---|---|
| `Engine` | Affine compile-and-run host surface (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`). |
| `Session` | Affine compile-once handle over one or more linked scripts sharing a heap (`Session.call(fn_name)`). |
| `World` | Affine persistent evaluation environment whose shared table and heap carry across `World.eval(source)` calls (`World.new`, `World.eval`). |
| `ScriptValue` | Marshaled host/script boundary value: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown`. |
| `ScriptResult` | Evaluation outcome: `Ok(ScriptValue)` or `Err(Text)`. |
| `ErrorKind` | Structured failure category returned by `Engine.last_error_kind()`: `NoError`, `Compile`, `Runtime`, `NotFound`, `Unavailable`, `Internal`. |

Create a resource-bounded engine with
`Engine.sandboxed(memory_limit, instruction_limit, time_limit_ms)` (passing `0`
leaves an individual limit unbounded). Pass host values into a script before
`eval` or `call` with `set_int`, `set_text`, `set_bool`, `set_float`,
`set_list`, and `set_map`, and inspect captured script output via
`engine.stdout()`.

## Host callbacks

`Engine.register(name, callback)` accepts `fn(Int) -> Int`. A callback keeps
its captured environment and the lexical generic arguments required by its
body, including nested closures. Registration preserves the callable value;
it does not turn a closure into a bare function identifier.

A callback is tied to its originating host interpreter and module. A foreign
host, an expired host or a host reset invalidates that authority. Callback
errors propagate back through script evaluation. Engine operations use
interpreter-owned handles and an exclusive execution lease: stale handles
and reentrant access to an active engine are refused.

## The three affine handles

`Engine`, `Session` and `World` are declared `affine`. `Engine` is the
compile-and-run surface. `Session`, obtained through `load`, `link` or
`link2`, retains compiled scripts and shared state across `Session.call`
invocations without recompiling. `World` provides a persistent shared
evaluation environment across whole-script `World.eval` calls.

These declarations do not by themselves establish runtime handle safety.
The checked handle registry covers `Engine`; the `Session`, `World` and
outcome interfaces use raw-handle paths requiring separate lifetime validation.

## Value boundaries and validation scope

Host callbacks run against their originating host state. Script evaluation
uses its own interpreter state; a shared execution model does not imply
that every value can cross heaps without conversion.

`Engine.call_args` supports self-contained scalar arguments. `Text`, `List`
and `Map` arguments require reconstruction on the script side (or passing via
the host global setters `set_text`, `set_list`, and `set_map`). Values visible
through a shared `World` use a distinct interface and do not establish support
for composite positional arguments in `call_args`.

Capability enforcement also depends on the entry point. The engine's outcome
execution path installs its capability policy (`ScriptCaps`); compiled sessions
and nested worlds do not uniformly inherit that authority. Reusing the
interpreter is not sufficient to establish sandbox isolation. See
[script enforcement limits](/docs/getting-started/script-mode#enforcement-limits).

The interpreter callback and handle regressions live in
[`script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs).
They cover the `Engine` wrapper, captured and nested generic callbacks, invalid
host ownership, callback failures and stale handles. They do not establish full
module conformance, isolation of untrusted scripts, or parity with native
embedding.

## Standalone scripts and shell helpers

`core.script` embeds script execution inside a running Verum host program.
For standalone command-line scripts — zero-boilerplate `.vr` files launched
with a `#!/usr/bin/env verum` shebang or `// /// script` TOML frontmatter,
executed in either the Tier-0 interpreter or Tier-1 AOT with content-addressed
`ScriptCache` caching (`~/.verum/script-cache/` and `~/.verum/script-aot-cache/`)
— see [Script mode](/docs/getting-started/script-mode).

For process arguments, exit helpers, and frontmatter permission bootstrapping
inside shell scripts (`args`, `arg`, `args_count`, `exit`, `exit_success`,
`exit_failure`, `die`, `bootstrap`, `bootstrap_from_file`, `script_main`), use
`core.shell.script` — documented in [core.shell](/docs/stdlib/shell).
