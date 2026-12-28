---
sidebar_position: 12
title: Lint rules
description: "Verum documentation: Lint rules."
---

# Lint rules catalogue

The lint rules grouped here fall into four categories — **safety**,
**verification**, **performance**, and **style** — each with a
distinct meaning when you pick a preset:

- The `strict` preset promotes every **safety** and **verification**
  warning to an *error*. CI gates that want a hard "no slipping" line
  use this.
- The `relaxed` preset demotes warnings to *info* and infos to
  *hint*. IDE-friendly suggestion mode that never breaks a build.
- The `recommended` preset (default) keeps each rule at its built-in
  severity. The middle ground.

Every rule has a stable kebab-case name. That name is what you pass
to `[lint.severity]`, to `@allow / @deny / @warn` attributes, and to
the `--severity` filter — the linter never asks you to spell the
same thing two different ways.

To inspect or print rules from the binary itself, without leaving
the terminal:

```bash
verum lint --list-rules                # alphabetised dump with categories
verum lint --explain unused-import     # one rule's full doc + example
```

For configuration, see **[Reference → Lint configuration](/docs/reference/lint-configuration)**.
For CLI usage, see **[Reference → CLI commands → `verum lint`](/docs/reference/cli-commands#verum-lint)**.

:::tip{title="Rule-doc template"}
Every rule entry below follows the same shape:

- `` ### `<rule-name>` — *<level>* [— <category>] `` heading.
- One-line summary describing the bug shape the rule catches.
- A **fires-on** example — the smallest snippet that triggers the rule.
- A **silent-on** example showing the corrected form.
- Configuration knobs (when the rule has any) under `[lint.<section>]`.
- Cross-references to related rules.

When you author a custom rule, follow the same template — the
generated docs page reads like the rest of the catalogue.
:::

## Verification

Verum-unique. These rules cover refinement-types, formal-verification,
and proof-correctness gaps that no other linter can express because
no other language has this layer.

### `unchecked-refinement` — *warn*

Function with refinement-typed parameters or return value lacks a
`@verify` annotation. Refinement types describe an obligation; a
function that never proves it is asking the runtime to do the work.

```verum
// fires
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}

// silences the lint — the obligation is now formally checked.
@verify(formal)
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}
```

### `redundant-refinement` — *hint* — AST-driven

A refinement predicate that always evaluates to `true` adds nothing
over the unrefined base type — drop the `{ … }` to simplify.

```verum
// fires (predicate is always true)
type Always is Int{ true };

// silenced — the bound is meaningful
type Pos is Int{ it > 0 };
```

### `empty-refinement-bound` — *error* — AST-driven

A refinement bound with **no inhabitants** — the type can never have
a value. Almost always a copy-paste error. The diagnostic prints the
empty range:

```verum
type Empty is Int{ it > 100 && it < 50 };
//   ^^^^^ refinement predicate has no inhabitants:
//         bound `101..=49` is empty
```

### `unrefined-public-int` — *warn*

Public function takes or returns a raw `Int` / `Text` parameter
without a refinement. The type system can't express usage
constraints, so every caller is allowed to pass anything; bugs are
only caught at runtime. Off by default; enable with:

```toml
[lint.refinement_policy]
public_api_must_refine_int  = true
public_api_must_refine_text = false
```

```verum
// fires (raw Int parameters)
public fn add(a: Int, b: Int) -> Int { a + b }

// silenced — usage is type-level explicit
public fn add(a: Int{ it > 0 }, b: Int{ it > 0 }) -> Int { a + b }
```

### `verify-implied-by-refinement` — *warn*

A function uses refinement types in any signature position but lacks
`@verify(...)`. The type-level obligation is then checked only at
runtime, defeating the static-verification value of refinements.
Enable with:

```toml
[lint.refinement_policy]
require_verify_on_refined_fn = true
```

```verum
// fires
public fn pos_only(x: Int{ it > 0 }) -> Int { x }

// silenced — has @verify (any strategy)
@verify(formal)
public fn pos_only(x: Int{ it > 0 }) -> Int { x }
```

### `public-must-have-verify` — *hint*

Every public function should declare its verification strategy —
`runtime`, `static`, `formal`, etc. The default is `hint` because not
every project wants every public fn formally verified. Enable with:

```toml
[lint.verification_policy]
public_must_have_verify = true
```

For security-critical codebases this turns "you forgot @verify" into
a build error.

## Safety

### `parse-error` — *error*

Meta-rule. Surfaces parser failures as a structured diagnostic so
the user knows the AST half of the lint pipeline was skipped for
that file. The text-scan rules above still ran; the AST-driven
passes (refinement / capability / context / linearity / cross-
file) did NOT, because they need a parsed `Module`.

One issue per parser error (the parser may report a small list
when it can recover). The diagnostic carries the parser's own
span and message; the `suggestion` field, when present, is the
parser's recovery hint.

```text
// fires — unbalanced brace
fn main() { let x = 1;
            ^                   // parser error: expected `}` before EOF

// silenced — well-formed
fn main() { let x = 1; }
```

This rule is always on. It cannot be suppressed via
`[lint.severity]` or `@allow` because losing AST coverage is
never a user choice — it always reflects a broken file. Fix the
parse error to silence it.

### `missing-context-decl` — *error*

Function uses a context (e.g. `Logger.info(...)`) without a
matching `using [Logger]` declaration in scope. The runtime would
fail with a missing-context panic; this catches it at lint time.

```verum
// fires — Database not declared
fn save(user: &User) {
    Database.execute("INSERT …", List.new());
}

// silenced
fn save(user: &User) using [Database] {
    Database.execute("INSERT …", List.new());
}
```

### `mutable-capture-in-spawn` — *error*

A `mut` variable is captured by a `spawn` closure. This is a data-race
risk — the parent and the spawned task can both write the same memory.

```verum
let mut counter: Int = 0;
spawn { counter = counter + 1 };   // fires
```

### `missing-error-context` — *warn*

Error propagation without context — `?` rethrows the inner error
without saying *what was being attempted*. Add `.context("…")` so
the resulting message is actionable.

```verum
let bytes = fs.read("config.json")?;            // fires
let bytes = fs.read("config.json").context("loading project config")?;
```

### `unused-result` — *warn*

The result of a function returning `Result<T, E>` (or any `@must_use`
type) is dropped without inspection. Errors silently disappear.

```verum
// fires — error is discarded
write_to_disk(&buf);

// silenced — explicit handling
let _ = write_to_disk(&buf);          // intentional drop
write_to_disk(&buf)?;                 // propagate
```

### `missing-cleanup` — *warn*

A type that defines manual resource-release methods (`close()` or
`free()`) lacks an automatic destructor implementation. Relying on
callers to remember an explicit `close()` call leaks resources on early
returns or error paths.

Verum's standard library destructor protocol in `core.base.protocols`
is `Drop` (`fn drop(&mut self)`), invoked automatically by the runtime
when an owned value goes out of scope:

```verum
// fires — manual close() with no destructor protocol
type FileHandle is { fd: Int };

implement FileHandle {
    public fn close(&mut self) { close_fd(self.fd); }
}

// idiomatic RAII cleanup using core.base.protocols.Drop
type FileHandle is { fd: Int };

implement Drop for FileHandle {
    fn drop(&mut self) { close_fd(self.fd); }
}
```

:::note{title="Current text-scan check"}
The `missing-cleanup` text-scan pass currently checks for an
`implement Cleanup for <Type>` header rather than `implement Drop for <Type>`.
If a resource type implements `Drop` and still triggers `missing-cleanup`,
suppress it on the declaration with
`@allow("missing-cleanup", reason = "implements Drop")`.
:::

### `missing-timeout` — *warn*

A blocking call (`recv`, `await`, `join`) with no timeout. A wedged
peer can hang the caller forever; specify a deadline.

```verum
let v = rx.recv();                              // fires — blocks forever
let v = timeout(5.secs(), rx.recv_fut()).await; // silenced
```

There is no `recv_with_timeout`. A `Receiver` offers the synchronous
`recv` / `try_recv` and the awaitable `recv_fut()`; the deadline comes
from the generic `timeout(duration, future)` combinator in
`core.async.timer`. (`send_timeout` does exist and is the asymmetric
half — its own doc-comment names a `recv_timeout` that was never
written.)

### `unsafe-ref-in-public` — *warn*

A public function exposes `&unsafe T` in its API. The unsafe tier is
zero-overhead but requires manual safety proof at every call site;
keeping it out of public surfaces forces the proof to live in the
implementer's code, not every consumer's.

```verum
// fires
public fn raw_buffer(buf: &unsafe [Byte]) -> Int { /* ... */ }

// silenced — wrap the unsafe interior behind a checked surface
public fn raw_buffer(buf: &checked [Byte]) -> Int {
    // The tier is part of the REFERENCE, not a cast method: `&unsafe x`,
    // never `x.as_unsafe()` — which is declared nowhere and is not in
    // the grammar either.
    let n = unsafe { raw_len(&unsafe buf) };
    /* ... */
}
```

### `unsafe-without-capability` — *warn*

Function declares `unsafe { ... }` blocks but doesn't carry a
`@cap(...)` attribute. Verum's capability system makes every
safety-relaxation explicit at the type level; this rule turns that
convention into a static check. (Note: `@cap(...)` is currently unregistered
in the compiler's attribute validator and emits `W0400`; see the
[attribute registry](/docs/reference/attribute-registry).)

```toml
[lint.capability_policy]
require_cap_for_unsafe = true
```

```verum
fn raw_unsafe() -> Int { unsafe { 42 } }            // fires

@cap(name = "memory.unsafe", domain = "low_level")
fn declared_unsafe() -> Int { unsafe { 42 } }       // silenced
```

### `ffi-without-capability` — *warn*

Same idea for FFI declarations. Items annotated `@ffi(...)` or
`@extern(...)` should also declare `@cap(...)` so the foreign-
boundary capability stays walkable.

```toml
[lint.capability_policy]
require_cap_for_ffi = true
```

```verum
@ffi("libc")
fn raw_ffi() -> Int { 0 }                           // fires

@cap(name = "ffi.libc", domain = "ffi")
@ffi("libc")
fn declared_ffi() -> Int { 0 }                      // silenced
```

### `forbidden-context` — *error*

Function uses a context (`using [X]`) that the project's
`[lint.context_policy.modules]` forbids in its module path. Off by
default; opt in by declaring rules:

```toml
[lint.context_policy.modules]
"core.*"        = { forbid     = ["Database", "Logger"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow      = ["Database", "Logger"] }
```

Most-specific match wins (`"core.math.*"` beats `"core.*"`).
Diagnostic names the module path, the offending context, the matched
glob, and the reason:

```text
error: module `core.math.linalg` may not use context `Database`
       (matched pattern `core.math.*`, forbid_all = true)
       [forbidden-context]
```

## Performance

### `large-copy` — *warn*

A record ≥ 256 bytes (default) is passed by value rather than by
reference, copying many bytes per call.

```verum
fn render(scene: Scene) { … }         // fires (Scene is large)
fn render(scene: &Scene) { … }        // silenced
```

### `cbgr-hotspot` — *info*

A tight loop with many CBGR-managed reference dereferences. Each
deref pays a `< 15 ns` target overhead; promoting to `&checked`
(compiler-proven safe) collapses it to 0 ns.

```verum
let n = vec.len();
for i in 0..n {
    process(&data[i]);   // fires — &data is managed
}
// after promotion:
let data: &checked List<Item> = make_checked(&data);
```

### `unbounded-channel` — *warn*

`unbounded_channel()` without a capacity limit can grow until OOM under
unfair production. Specify a bound explicitly.

```verum
let (tx, rx) = unbounded_channel();              // fires
let (tx, rx) = bounded(1024);       // silenced
```

### `redundant-clone` — *warn*

`.clone()` on a value that is not used after this point — moving
would have been free. Common when refactoring borrows out.

```verum
// fires — `name` is consumed at last use, no clone needed
fn greet(name: Text) {
    print(f"hello, {name.clone()}");
}

// silenced — the move version is one character shorter and faster
fn greet(name: Text) {
    print(f"hello, {name}");
}
```

`--fix` strips the trailing `.clone()` automatically; the bot's
fix.edits payload carries the precise byte range for LSP code
actions.

### `cbgr-budget-exceeded` — *warn*

Enforces per-module CBGR dereference-cost budgets declared under
`[lint.cbgr_budgets]`. A managed CBGR reference (`&` / `&mut`) inside a
module whose `max_check_ns` budget is below the effective per-deref cost
fires this rule; promote hot references to `&checked` (compiler-proven,
0 ns) or `&unsafe` (manual safety proof, 0 ns).

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"   # optional profile JSON

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }         # 0 = managed refs forbidden
```

Resolution picks the most-specific module pattern and falls back to
`default_check_ns`. When `measurements` points to a readable JSON
profile matching the schema below, the module's recorded `deref_ns_p99`
is compared against `max_check_ns` (firing when
`max_check_ns < deref_ns_p99`):

```json
{
  "schema_version": 1,
  "modules": {
    "app.handlers": { "deref_ns_p99": 25 }
  }
}
```

When `measurements` is omitted, missing, or unparseable, enforcement
uses the static 15 ns per-deref estimate (emitting a stderr warning if a
configured file fails to parse): any module whose budget is below 15 ns
flags every managed `&` / `&mut` reference statically.

## Style

### `unused-import` — *warn*

A `mount` statement whose imports are never used in the file. AST-
based when the file parses; falls back to text-scan otherwise.

### `deprecated-syntax` — *error*

Rust-isms or other deprecated syntax that does not compile to valid
Verum or that was once valid and removed. The diagnostic prints the
correct replacement:

| Rust-ism | Verum |
|---------|-------|
| `Box::new(x)` | `Heap.new(x)` |
| `Vec<T>` | `List<T>` |
| `String` | `Text` |
| `struct Name { … }` | `type Name is { … };` |
| `enum Name { A, B }` | `type Name is A \| B;` |
| `impl Trait for T` | `implement Trait for T` |
| `::` path separator | `.` |

For `Box::new(x)`, apply the suggested change by hand. Other findings,
such as `Vec<T>`, have edits that `verum lint --fix` can apply.

### `empty-match-arm` — *warn*

A `match` arm with an empty body or `()`-only body. Either remove
the arm (let the `_` catch-all handle it) or add a body.

### `todo-in-code` — *warn*

A `TODO` / `FIXME` / `HACK` comment in production code (i.e. not in
`tests/` / `benches/`). Configure severity or suppress per path via
`[lint.severity]` or `[lint.per_file_overrides]`.

### `single-variant-match` — *hint*

A `match` with a single non-`_` arm. An `if let` is shorter and
clearer.

```verum
// fires
match maybe_value {
    Some(v) => use_value(v),
    _ => {},
}
// preferred
if let Some(v) = maybe_value {
    use_value(v);
}
```

### `missing-type-annotation` — *hint*

A complex expression (chained method calls, generic call) without an
explicit type annotation. Annotations make the inferred type
visible to readers.

### `shadow-binding` — *info*

A `let` binding shadows a binding from an outer scope. Suppress
locally with `@allow("shadow-binding")` or adjust severity under
`[lint.severity]`.

```verum
let x = 1;
{
    let x = 2;     // fires
}
```

### `naming-convention` — *warn*

Identifier doesn't match the project's `[lint.naming]` convention.
Per-construct: `fn`, `type`, `const`, `variant`, `field`, `module`,
`generic`. Recognised values:

`snake_case | kebab-case | PascalCase | camelCase | SCREAMING_SNAKE_CASE | lowercase | UPPERCASE`.

```toml
[lint.naming]
fn       = "snake_case"
type     = "PascalCase"
const    = "SCREAMING_SNAKE_CASE"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]    # FFI / convention exceptions
type = ["I32", "F64"]
```

```verum
fn camelFn() { … }       // fires (fn must be snake_case)
type bad_type is Int;    // fires (type must be PascalCase)
```

### `max-line-length` — *hint*

Source line exceeds `[lint.style].max_line_length` characters.
Counts UTF-8 *characters*, not bytes. Default 100; set to 0 to disable.

```toml
[lint.style]
max_line_length = 100
```

### `max-fn-lines` — *hint*

Function body exceeds `[lint.style].max_fn_lines`. Length is computed
from the item's source span — `fn` keyword through closing brace.
Default 80.

```toml
[lint.style]
max_fn_lines = 80
```

### `max-fn-params` — *hint*

Function declares more parameters than `[lint.style].max_fn_params`.
Default 5.

```toml
[lint.style]
max_fn_params = 5
```

### `max-match-arms` — *hint*

A `match` expression has more arms than `[lint.style].max_match_arms`.
Walks the AST, so nested matches are checked independently. Default 12.

```toml
[lint.style]
max_match_arms = 12
```

### `public-must-have-doc` — *hint*

Public function or type lacks a `///` doc comment. Detection scans
the source lines immediately above the item, skipping blank lines
and `@`-attributes, until it sees `///` (silenced) or anything else
(fires).

```toml
[lint.documentation]
public_must_have_doc = true
```

```verum
public fn no_doc() -> Int { 0 }    // fires

/// Returns zero.
public fn yes_doc() -> Int { 0 }   // silenced
```

### `architecture-violation` — *error*

A `mount` crosses a layer boundary (not in `allow_imports`) or
matches an explicit ban. Off by default; opt in by declaring layers
and/or bans:

```toml
[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.architecture.bans]
"core.crypto" = ["core.testing"]
"app.ui"      = ["app.persistence", "app.network"]
```

Layer resolution: most-specific top-segment-prefix match.
Ban resolution: a key like `"core.crypto"` covers `core.crypto` and
every nested path under it (`core.crypto.sign`, …); glob patterns
work too (`"core.*"`).

```text
error: module `core.util` (layer `core`) may not import `domain.users`
       — not in `allow_imports`
       [architecture-violation]
error: module `core.crypto.sign` may not import `core.testing`
       — explicit ban (matched `core.crypto`)
       [architecture-violation]
```

### `custom-ast-rule` — *warn*

A meta-rule covering every user-authored entry in `[[lint.custom]]`
that uses the `[lint.custom.ast_match]` block instead of a regex
`pattern`. Each user rule emits diagnostics under its own `name` and
participates in the standard severity flow (`[lint.severity]`,
per-file overrides, in-source `@allow(...)`, the `--severity` filter).

The AST matcher exposes four shapes — exhaustive coverage of the
patterns most teams want to express without writing a Rust pass:

| `kind` | Selectors | Fires on |
|--------|-----------|----------|
| `method_call` | `method = "<name>"` | `recv.method(args)` calls |
| `call` | `path = "<a.b.c>"` | dotted-path free calls (`a.b.c(args)`) |
| `attribute` | `name = "<attr>"` | items annotated with `@attr` |
| `unsafe_block` | (none) | every `unsafe { … }` block |

Worked example:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

```text
error: use `?` or `expect("why")` instead of unwrap() [no-unwrap-in-prod]
  --> src/main.vr:8:13
```

AST-pattern rules are strictly more precise than regex rules — they
walk the parsed module via `verum_ast.Visitor`, so they will not
fire on text inside string literals or comments. The full schema is
documented in
[`[[lint.custom]]` · AST-pattern rules](/docs/reference/lint-configuration#ast-pattern-rules).

## Cross-file rules

These rules operate on the assembled corpus, not one file at a
time. They land in the post-aggregation phase after every per-file
pass has run, so they see the full mount graph + the full set of
public symbols + every file's source. Useful for rules that
require a project-wide view: cycle detection, dead-code search,
public-API consistency.

### `circular-import` — *error*

DFS over the mount graph; reports every cycle once at its entry
node, with the full chain in the message (`a → b → c → a`).
Fires only on cycles entirely within the corpus — `mount-cycle-via-stdlib`
catches the harder variant where the cycle is laundered through a
standard-library re-export.

```verum
// fires — src/a.vr ↔ src/b.vr
// src/a.vr
mount b;          // a depends on b
public fn from_a() { b.from_b(); }

// src/b.vr
mount a;          // and b depends on a — cycle
public fn from_b() { a.from_a(); }
```

Standard fix: extract the shared types into a third leaf module
that both can mount.

### `orphan-module` — *hint*

A `.vr` file under `src/` that no other file mounts. Skips
entry-point conventions (`main.vr` / `lib.vr` / `mod.vr`) and any
file whose dotted name has a prefix that's already mounted —
`mount foo` covers `foo.bar` implicitly.

### `dead-module` — *hint*

A file isn't reached from any entry point along the mount graph.
Differs from `orphan-module`: orphan-module is *"no one mounts it"*;
dead-module is *"no chain of mounts from an entry point reaches it"* —
a file can be mounted-and-unreachable when the chain itself is dead.

### `unused-public` — *hint* — opt-in

Public symbol whose name doesn't appear as a standalone identifier
in any other file. Heuristic — qualified renames and reflective
use are out of scope; off by default to avoid nuisance reports on
library projects whose consumers live outside the workspace. Opt
in via:

```toml
[lint.rules.unused-public]
enabled = true
```

### `unused-private` — *hint*

Non-public symbol with no callers in its own file. Complements
`unused-public`; together they cover dead code on both sides of
the visibility boundary. Skips `main` / `init` / `_start` —
runtime entry-points are referenced externally.

```verum
// fires — helper is private and never called
fn helper() -> Int { 0 }
fn main() {}
```

```verum
// silenced — main calls helper
fn helper() -> Int { 0 }
fn main() { let _ = helper(); }
```

Use `@allow("unused-private")` on the declaration when the symbol
is intentionally retained for future use; the rule keeps quiet
for that one item without disabling itself across the file.

### `inconsistent-public-doc` — *hint* — opt-in

A module exports K public symbols, M of them have `///` doc
comments. Fires when 0 < M < K — the inconsistency case. All-or-
nothing is left alone (some modules legitimately don't need docs;
that's the user's call). Opt in via:

```toml
[lint.rules.inconsistent-public-doc]
enabled = true
```

### `mount-cycle-via-stdlib` — *warn*

A user-corpus file mounts a standard-library path (`core.X`, or legacy
`stdlib.X`) whose first segment after the prefix overlaps with a
top-level user namespace. Catches the round-trip cycle that
`circular-import` misses because the standard library is a black box
from the linter's point of view. False positives are rare but possible —
suppress with `@allow("mount-cycle-via-stdlib")` when the path is a
legitimate forward of a different name.

### `pub-exports-unsafe` — *warn*

Public symbol's signature mentions `&unsafe` or `unsafe fn`.
Catches unintentional unsafe-surface leakage at the project's
public API boundary. The signature scan is text-level on the
declaration's source; the false-positive rate is low because
those tokens essentially never appear in safe code.

### `bool-eq-in-conjunction` — *warn*

An AST-driven verification pass (`BoolEqInConjunctionPass` in
`lint_engine.rs`) that flags boolean-equality checks inside logical
conjunctions (for example `flag == true && ...` or `a == false && ...`)
where a direct boolean predicate or negation is clearer and avoids
redundant SMT encoding.

## Severity / category cross-reference

| Rule | Cat. | Default | Implementation |
|------|------|---------|----------------|
| `missing-context-decl` | safety | error | text-scan |
| `deprecated-syntax` | style | error | text-scan + autofix |
| `mutable-capture-in-spawn` | safety | error | text-scan |
| `empty-refinement-bound` | verification | error | **AST** (lint_engine.rs) |
| `unchecked-refinement` | verification | warn | text-scan |
| `bool-eq-in-conjunction` | verification | warn | **AST** (lint_engine.rs) |
| `unused-import` | style | warn | text-scan |
| `missing-error-context` | safety | warn | text-scan |
| `large-copy` | performance | warn | text-scan |
| `unused-result` | safety | warn | text-scan |
| `missing-cleanup` | safety | warn | text-scan |
| `unbounded-channel` | performance | warn | text-scan |
| `missing-timeout` | safety | warn | text-scan |
| `redundant-clone` | performance | warn | text-scan |
| `empty-match-arm` | style | warn | text-scan |
| `todo-in-code` | style | warn | text-scan |
| `unsafe-ref-in-public` | safety | warn | text-scan |
| `cbgr-hotspot` | performance | info | text-scan |
| `single-variant-match` | style | hint | text-scan |
| `missing-type-annotation` | style | hint | text-scan |
| `redundant-refinement` | verification | hint | **AST** (lint_engine.rs) |
| `unrefined-public-int` | verification | warn | **AST**  |
| `verify-implied-by-refinement` | verification | warn | **AST**  |
| `public-must-have-verify` | verification | hint | **AST**  |
| `unsafe-without-capability` | safety | warn | **AST**  |
| `ffi-without-capability` | safety | warn | **AST**  |
| `forbidden-context` | safety | error | **AST**  |
| `architecture-violation` | style | error | **AST**  |
| `cbgr-budget-exceeded` | performance | warn | **AST**  |
| `naming-convention` | style | warn | **AST**  |
| `max-line-length` | style | hint | **AST**  |
| `max-fn-lines` | style | hint | **AST**  |
| `max-fn-params` | style | hint | **AST**  |
| `max-match-arms` | style | hint | **AST**  |
| `public-must-have-doc` | style | hint | **AST**  |
| `circular-import` | style | error | **AST** (corpus) |
| `orphan-module` | style | hint | **AST** (corpus) |
| `unused-public` | style | hint | **AST** (corpus, opt-in) |
| `unused-private` | style | hint | **AST** (corpus) |
| `dead-module` | style | hint | **AST** (corpus) |
| `inconsistent-public-doc` | style | hint | **AST** (corpus, opt-in) |
| `mount-cycle-via-stdlib` | style | warn | **AST** (corpus) |
| `pub-exports-unsafe` | safety | warn | text-scan |
| `parse-error` | safety | error | parser meta-rule |
| `custom-ast-rule` | style | warn | **AST** (user-authored) |
| `shadow-binding` | style | info | text-scan |

AST-driven rules (built on `verum_ast.Visitor`) are zero-false-positive
on their concern — `redundant-refinement` cannot be fooled by a
`{ true }` inside a string literal or a comment, the way a text-scan
rule would. The two engines complement each other: AST rules read
*structure*, text-scan rules read *strings*, and each is the right
tool for one shape of evidence.

## Compiler-internal lint families

The standalone `verum lint` rules above use **kebab-case** identifiers
and are enumerated by `verum lint --list-rules`. A separate set of
compiler-internal lints (defined in `verum_compiler::lint`) fires
during compilation (`verum build`) to catch drift in the intrinsic,
staged-meta, and standard-library subsystems. These use **snake_case**
identifiers and `Wxxxx` / `Exxxx` codes drawn from three ranges:

* `09xx` — intrinsic-call diagnostics (`W0900`–`W0903`, `E0900`–`E0906`).
* `10xx` — staged-meta evaluation diagnostics (`W1000`–`W1002`, `E1000`–`E1005`).
* `05xx` — stdlib-API hazards (`W0505` / `E0500`).

On `verum build`, `-D <name>`, `-W <name>`, `-A <name>`, and `-F <name>`
configure the build lints accepted by `verum_compiler::lint::LintConfig`
(all `intrinsic_*` / `missing_intrinsic` rules, `missing_docs`,
`missing_param_docs`, `doc_integrity`, and `warnings`). These
compiler-internal families are distinct from the `verum lint` catalog
and do not appear in `verum lint --list-rules`.

### `intrinsic_*` — intrinsic-call diagnostics

Fires when a function annotated `@intrinsic("name")` is referenced
in a way that doesn't match the registry shape.

| Rule                         | Default | Warn / Error code | Fires on                                                             |
|------------------------------|---------|-------------------|----------------------------------------------------------------------|
| `missing_intrinsic`          | warn    | `W0901` / `E0901` | Reference to an `@intrinsic("name")` whose registry entry is absent. |
| `intrinsic_arg_count`        | error   | `W0900` / `E0902` | Wrong number of arguments at a registered intrinsic call site.       |
| `intrinsic_arg_type`         | error   | `W0900` / `E0903` | Wrong argument type — intrinsic typecheck rejected the call shape.   |
| `intrinsic_protocol_bound`   | error   | `W0900` / `E0904` | Argument type fails the intrinsic's protocol bound (e.g. `Add` for `+`). |
| `intrinsic_platform`         | error   | `W0900` / `E0905` | Intrinsic is not available on the current target platform.           |
| `intrinsic_const_eval`       | error   | `W0900` / `E0906` | `@const`-evaluated intrinsic call diverged or produced a typed error. |
| `intrinsic_deprecated`       | warn    | `W0902` / `E0900` | Reference to a registered-but-deprecated intrinsic; suggest the replacement. |
| `intrinsic_unstable`         | warn    | `W0903` / `E0900` | Reference to an unstable intrinsic; promotion to allow flips off the warning. |

### Staged-meta diagnostics

Fires from the staged-meta evaluator (`meta fn` / `meta(N)` / `@const` /
`@derive` / `@cfg`-time evaluation passes) when stage discipline
is violated.

| Rule                    | Default | Warn / Error code | Fires on                                                                                     |
|-------------------------|---------|-------------------|----------------------------------------------------------------------------------------------|
| `stage_mismatch`        | error   | `W1000` / `E1001` | `quote { ... }` in a `meta` / `meta(N)` function generates code for the wrong stage (Stage N must generate Stage N−1). |
| `cross_stage_call`      | error   | `W1000` / `E1002` | Higher-stage `meta` function directly calls a lower-stage function instead of generating code that calls it. |
| `stage_overflow`        | error   | `W1000` / `E1003` | Function declares a stage exceeding `max_stage_level` configured in `Verum.toml`.            |
| `cyclic_stage`          | error   | `W1000` / `E1004` | Stage-call graph between `meta` functions contains a cycle (would non-terminate at compile time). |
| `invalid_stage_escape`  | error   | `W1000` / `E1005` | Stage escape `$(stage N){ expr }` (or `lift(expr)`) specifies an invalid or unbound stage.   |
| `unused_stage`          | warn    | `W1001` / `E1000` | A `meta(N)` function is defined but never invoked during compilation.                        |
| `stage_downgrade`       | warn    | `W1002` / `E1000` | A `meta(N)` function only generates code for Stage N−2 or lower and can be downgraded to a lower stage. |

### Stdlib-API hazards

| Rule              | Default | Warn / Error code | Fires on                                                                                        |
|-------------------|---------|-------------------|-------------------------------------------------------------------------------------------------|
| `map_get_hazard`  | warn    | `W0505` / `E0500` | `Map.get(key)` used where `Map.get_or(key, default)` or pattern-matching on the `Maybe` return is the recommended idiom. |

## How to control rule severity

Three ways, finest to coarsest:

```toml
# 1. Per-rule, by name (most precise)
[lint.severity]
deprecated-syntax = "off"
todo-in-code = "warn"

# 2. By preset
[lint]
extends = "strict"           # promotes safety/verification warnings to errors

# 3. By category — implicit through the preset table above.
```

Plus call-site control inside the source itself — kebab-case rule names
must be quoted as string literals (without quotes, `unused-import`
parses as subtraction). Most-specific source span wins on overlap, and
`@allow` suppresses matching diagnostics before configuration severity
lookup runs:

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("unused-result")
fn must_use_result() -> Result<Int, Error> { /* ... */ }

@warn("redundant-clone")
type LegacyShim is { /* opt this type back into stricter checking */ };
```

The rule name passed to `@allow` / `@deny` / `@warn` is the same
kebab-case identifier shown in `verum lint --list-rules`.

## See also

- **[Reference → Lint configuration](/docs/reference/lint-configuration)** — full schema.
- **[Reference → CLI commands → `verum lint`](/docs/reference/cli-commands#verum-lint)** — flags.
- **[Reference → Attribute registry](/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
