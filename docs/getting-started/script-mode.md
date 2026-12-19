---
sidebar_position: 5
title: Script mode
description: Single-file Verum scripts via a shebang, with top-level statements, exit-code propagation, and interpreter or native execution.
---

# Script mode

Verum scripts are single `.vr` files with top-level statements.
They use the language's type system, memory model, and standard library
without a `verum.toml` or an explicit `fn main()`.

This page is the source-of-truth for what script mode does, how
to write a Verum script today, and the precise contract the
parser, CLI, and runtime enforce.

---

## Source form and execution backend {#two-execution-roles-three-invocation-modes}

Verum draws a strict line between two **roles** a `.vr` source can
play. The role is determined by what's in the file:

- A **Verum application** declares `fn main()`. It can be executed
  by the interpreter or compiled to a native binary by AOT — both
  paths use the same `main` entry. No shebang.

- A **Verum script** starts with a `#!` shebang at byte 0 and has
  **no `fn main()`** — top-level statements are the program. A
  `fn main` written inside a script is a regular function, not the
  entry point. The synthesised wrapper around the top-level
  statements is always the entry.

The source form selects the entry point. The execution backend selects
whether that entry runs in the interpreter or in a native binary:

| Backend | Source form | Invocation | Required source signal |
|---|---|---|---|
| **Interpreter** | Application | `verum run file.vr [-- args…]` | `fn main()` (sync or async) |
| **AOT** | Application | `verum run --aot file.vr` | `fn main()` |
| **Interpreter** | Script | `verum file.vr [args…]` *or* `./file.vr` | `#!` shebang at byte 0 |
| **Interpreter** | Script | `verum run --interp file.vr [-- args…]` | `#!` shebang at byte 0 |
| **AOT** | Script | `verum run --aot file.vr [-- args…]` | `#!` shebang at byte 0 |

The shebang line is **the** signal that distinguishes a script
from a library/binary source. A `.vr` file without a shebang must
be invoked through `verum run`; trying the bare shorthand on it
surfaces a precise advisory:

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

The advisory fires before any subcommand dispatch, so a
mistyped invocation gets a one-line fix instead of a confusing
"unknown subcommand" error.

---

## Your first script

Save this as `hello.vr` and make it executable:

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr            # via OS shebang exec
verum hello.vr        # bare invocation
verum run hello.vr    # explicit form, also works
```

All three forms produce identical output. The kernel-level
shebang exec on Unix and the bare `verum hello.vr` shorthand both
end at the same script entry inside the compiler.

### What happens behind the scenes

When the source begins with `#!` (BOM-tolerant — editors that
prepend a UTF-8 BOM are accepted), the compiler accepts top-level
statements alongside the usual declarations and wraps them in an
implicit entry function. Every later phase — type checking,
refinement verification, memory analysis, codegen — treats the
script identically to a regular `fn main()` program. Script mode
is a single signal at the top of the file; everything downstream
runs through the same compiler that builds your binaries.

---

## Top-level statements

Inside script mode, statements that would be parse errors at the
module level of a library are accepted. The full set:

```verum
#!/usr/bin/env verum

// 1. let-bindings — Python-style locals scoped to the wrapper.
let greeting = "hello";
let target = "world";

// 2. Expression statements — call any function, print, etc.
print(f"{greeting}, {target}!");

// 3. defer / errdefer — RAII cleanup at script end.
defer print("(cleanup ran)");

// 4. Mixed with top-level decls — declared here, called below.
fn shout(s: Text) -> Text {
    return s.to_uppercase();
}

print(shout("done"));
```

Source order is preserved verbatim: items appear before the
wrapper in the AST, but the wrapper's body holds statements in
the exact order you wrote them, so a `let x = …` references the
`fn` declared above it without any extra ceremony.

A non-script `.vr` file (no shebang) does **not** accept these
top-level forms — `let user = "x"` would parse as the
library-mode constant shorthand, and `print(user); defer
cleanup()` would fail because they are not declarations. The
strict shebang requirement keeps the two grammars unambiguous so
the same file never silently flips between modes.

---

## Exit codes

The unique payoff of script mode meeting Verum's type system is
that **a script's value is its exit code**. Three rules cover
every case:

### Rule 1 — tail expression becomes the exit code

If the last top-level statement is an expression *without* a
trailing semicolon, the parser lifts it into the wrapper's
tail-position and returns its value. An `Int` value is the
process exit status:

```verum
#!/usr/bin/env verum
print("doing work");
42
```

```bash
$ ./script.vr; echo "exit=$?"
doing work
exit=42
```

Standard Verum block-as-expression semantics — the same rule
that makes `fn f() -> Int { print("x"); 7 }` return 7 — applied
to the implicit script wrapper. No new syntax, no `return`
gymnastics, no special-cased "last value" heuristic.

### Rule 2 — `Bool` follows Unix convention

A `Bool` tail value maps to Unix exit-code convention: `true` →
0 (success), `false` → 1 (failure):

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok    // exit 0 if check_thing() returned true, 1 otherwise
```

### Rule 3 — anything else is success

`Unit` (`()`), `Nil`, `Float`, `Text`, objects, pointers — none
have exit-code semantics. The script exits 0 unless something
panicked or returned a non-zero `Int`/`false`. So a script that
just prints things finishes successfully:

```verum
#!/usr/bin/env verum
print("done");        // exit 0
```

### Tier-parity with `fn main()`

The same propagation kicks in when an explicit `fn main() -> Int`
runs under the interpreter — its return value becomes the exit
code, matching what AOT compilation produces (where the C
runtime takes `main`'s return value as `_exit`'s argument). So:

```verum
fn main() -> Int {
    print("checking…");
    if check_failed() { return 2; }
    return 0;
}
```

```bash
$ verum run main.vr; echo "exit=$?"
checking…
exit=2
```

The interpreter and AOT paths produce identical exit codes —
divergence between Tier 0 and Tier 1 is a hard contract
violation.

---

## Arguments

A script reads command-line arguments via the standard library —
`core.base.env.args()` returns them as a `List<Text>` with the
program name at index 0:

```verum
#!/usr/bin/env verum
mount core.base.env;

let args = env.args();
if args.len() < 2 {
    print("usage: greet.vr <name>");
    2
} else {
    print(f"hello, {args[1]}!");
    0
}
```

```bash
$ ./greet.vr Alice
hello, Alice!
$ ./greet.vr; echo "exit=$?"
usage: greet.vr <name>
exit=2
```

A script must not declare `fn main`. If you find yourself reaching
for `fn main`, your file isn't a script — it's an application;
remove the shebang and run it via `verum run file.vr`.

---

## Why scripts in a verified language

Most "scripting" languages are dynamic for a reason: they
prioritise iteration speed over correctness. Verum's bet is that
those two are not actually in tension if the type system is
inferred enough, the cold-start latency is small enough, and the
compiler is incremental enough.

Concretely, a Verum script gets:

- **Refinement types.** `let port: Int { self >= 1024 && self <= 65535 } = …`
  is checked at script load. A wrong literal fails before the process
  does any I/O.
- **Memory safety.** Three-tier CBGR (**Capability-Based Generational
  References**). Default `&T` carries a `< 15 ns` target check budget
  per dereference; `&checked T` is compile-time-proven safe at `0 ns`
  overhead. A shell-replacement script gets the same `O(1)` memory
  safety model as a long-lived service.
- **Computational properties and explicit contexts.** The compiler
  infers computational properties (`Pure`, `IO`, `Async`, `Fallible`,
  `Mutates`) at compile time, while runtime dependencies cross explicit
  `using [...]` context boundaries. A script that violates a purity
  constraint or crosses an undeclared context boundary fails at compile
  time, not three minutes into a deploy.
- **The full standard library.** HTTP clients, SQLite, JSON,
  concurrency nurseries — the primitives that make a binary
  worth shipping are also what make a 30-line script worth
  keeping.
- **The same SMT solver.** Add `@verify(formal)` to a function
  inside a script and the same SMT routing that audits a
  protocol library checks the script's contracts.

The cost of script mode for users who don't use it is **zero**.
A `.vr` file without a shebang compiles exactly as it would
have before script mode existed, and a script-mode source
containing only declarations produces no wrapper.

---

## Sandboxing scripts with permissions

The CLI accepts explicit permission grants and applies them at supported runtime
and native permission gates. This is a partial enforcement mechanism, not complete
isolation for untrusted code. A source with no permission declarations or runner
flags retains the legacy unrestricted mode. Explicit `permissions = []`,
`default-permissions = []` or `--deny-all` installs a policy with no grants;
an empty policy never selects unrestricted execution.

### Declaring grants

Permissions live in the script's frontmatter, the inline
metadata block delimited by `// /// script` lines. Frontmatter
sits immediately after the shebang:

```verum
#!/usr/bin/env verum
// /// script
// permissions = []
// ///
print("sandboxed script");
0
```

Each grant has a **kind** and an optional **target**:

| Kind         | Meaning                                         | Targetable               |
|--------------|-------------------------------------------------|--------------------------|
| `fs:read`    | Read files                                      | Yes (`fs:read=./data`)  |
| `fs:write`   | Write/create/unlink files                       | Yes                      |
| `net`        | TCP/UDP/HTTP outbound + listen                  | Yes (`net=host:port`)    |
| `run`        | Spawn subprocesses, signal, exit non-zero       | Yes (program path)       |
| `ffi`        | Raw FFI / inline assembly                       | Yes (symbol name)        |
| `time`       | Wall-clock / monotonic clock reads              | No                       |
| `random`     | Host CSPRNG seeding                             | No                       |
| `env`        | Read/write process environment                  | No                       |

A bare kind grants the **wildcard** for that scope:
`permissions = ["net"]` allows every host:port combination,
while `permissions = ["net=internal.svc:5432"]` declares the
listed target. Actual target enforcement depends on the gate carrying that
target identity; see the limitations below. Multiple targets in one declaration combine
additively (`["net=a:80", "net=b:80"]` permits both).

### CLI overrides

You can also select permissions from the command line:

```bash
$ verum run --allow=fs:read=./logs script.vr  # add a filesystem grant
$ verum run --deny-all script.vr            # deny every grant
$ verum run --allow-all script.vr           # grant every scope
$ verum script.vr                          # use frontmatter policy
```

CLI flags **augment** frontmatter grants: a frontmatter
declaring `["net"]` plus `--allow=fs:read=./tmp` ends up with
both. `--deny-all` is the empty set; `--allow-all` is the
universal set. These two flags are mutually exclusive and override
individual `--allow` grants. Either flag installs a permission policy
even if the source has no frontmatter, including ordinary `.vr` files.

Use `verum run` for runner options. Bare `verum script.vr ...` forwards
arguments after the file to the script, including arguments that look
like permission flags.

Permission mode and runner grants contribute to both VBC and AOT cache
identities alongside the source, compiler and other execution flags. A restricted
request cannot reuse a binary cached under unrestricted execution.

### Enforcement: same gate, both tiers

Both policy builders use the same resolved CLI grants and scope mapping.
This aligns decisions at matching gates; it does not establish that every
operation in both execution tiers reaches a gate. The mechanism:

* **Interpreter (Tier 0).** A runtime `PermissionRouter` lives
  inside the dispatch loop. Every gated FFI call (`open`,
  `connect`, `socket`, `_exit`, `mmap`, …) and every raw
  syscall gate checks the router. A denied call panics with
  `permission denied: <scope>(<target>)` and exits 143
  (SIGTERM-style, distinct from logic-panic exit 1).

* **AOT (Tier 1).** The CLI hands the resolved policy to the
  LLVM lowerer, which **bakes the grants into the generated
  binary at compile time**. Each `PermissionAssert` opcode in
  the bytecode lowers to one of four shapes — chosen per call
  site at compile time, not at runtime:

  | Policy state for this scope               | Emitted IR                                       |
  |-------------------------------------------|--------------------------------------------------|
  | Unconditionally allowed (wildcard / always-allow) | **No code** (the assert is elided entirely; LLVM sees zero overhead) |
  | Fully denied (no grants of any shape)     | Unconditional `puts("permission denied …") + _exit(143) + unreachable` (LLVM removes the gated intrinsic body via DCE) |
  | Specific targets listed                   | `switch i64 %target_id { T1 => ok, T2 => ok, default => panic }` (LLVM compiles the switch to compact branch-on-equal sequences) |
  | No script-mode policy installed (trusted application path) | **No code** (every gate is elided; matches the interpreter's allow-all default) |

  The denial branch is emitted at each permission assertion site, allowing
  LLVM to merge equivalent branches. This does not provide operating-system
  isolation or protect operations that have no permission assertion.

* **Sealed at build time.** The AOT cache key includes the
  permission mode and grants, so a binary cached for one policy is
  never reused for another. A script's compiled `.bin` always
  reflects the policy that was active when it was built.

### Enforcement limits

The CLI currently maps filesystem read and write grants to one runtime scope.
Some FFI boundaries carry a placeholder target rather than a path or host, so
fine-grained target grants are not uniformly enforceable. Unclassified FFI
symbols bypass the current boundary table. Memory and cryptography remain
allowed independently of the declared grants.

Embedded `Engine`, compiled `Session` and nested `World` execution also have
different capability-inheritance paths. Do not treat a CLI policy or
`Engine.sandboxed()` as complete confinement of third-party code. The relevant
implementation boundaries are
[`file.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/file.rs),
[`ffi_extended.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs)
and [`script_engine.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/script_engine.rs).

### Wire-format contract

The interpreter and the AOT lowerer agree on a stable
**scope tag** mapping for the wire-encoded `PermissionAssert`
opcode (single byte, immediate after the opcode):

| Byte | Scope         |
|------|---------------|
| 0    | Syscall       |
| 1    | FileSystem    |
| 2    | Network       |
| 3    | Process       |
| 4    | Memory        |
| 5    | Cryptography  |
| 6    | Time          |

Unknown bytes collapse to **Syscall** — the most-restricted
scope — so a malformed or future-tagged call site errs on
stronger gating, never weaker.

### Diagnostics

A denied call surfaces a typed error. The interpreter prints:

```text
permission denied: Network(0xDEADBEEF)
```

The AOT binary, if compiled with the standard panic prologue,
prints:

```text
permission denied: script lacks `network` grant for this operation
```

and exits 143. Tooling (test runners, oncall dashboards) can
distinguish capability violations from logic panics by the exit
code: 143 = capability, 1 = logic.

---

## The contract

The invariants you can rely on:

1. **The `#!` shebang at byte 0 is the only script signal.**
   Not the `.vr` extension, not a directory layout convention.
   Either the first two bytes are `#!` (or `EF BB BF` BOM
   followed by `#!`) or the file is a regular library/binary
   source.

2. **Roles do not overlap.** An application has `fn main()` and no
   shebang; a script has a shebang and no `fn main()`. A `fn main`
   declared inside a script-tagged source is a regular function —
   it is not the program entry. To graduate a script to an
   application, remove the shebang and add `fn main()`; to demote
   an application to a script, do the inverse.

3. **Pure-library sources are unaffected.** A `.vr` file
   without a shebang and without top-level statements compiles
   exactly as it always has, with no extra wrapper or runtime
   cost.

4. **Missing entry is an error.** A `.vr` file without a
   shebang AND without `fn main()` produces a clear "No entry
   point found" diagnostic that lists both recovery paths
   (add a shebang, or define `fn main()`).

5. **Interpreter and AOT exit codes match.** Whether you run
   the script via the interpreter or compile it ahead of time
   (`verum run --aot script.vr`), the process exit code is
   the same: tail-int / fn-main return value reaches the OS
   identically through both tiers.
