---
sidebar_position: 7
title: Script mode
description: Single-file Verum scripts with zero boilerplate, inline evaluation, demand-driven prelude, exit-code propagation, granular permissions, and interpreter or native AOT execution.
---

# Script mode

Verum scripts are single `.vr` files with top-level statements.
They use the language's full type system, memory model, and standard library
without a `verum.toml`, an explicit `fn main()`, or repetitive `mount` boilerplate.

This page documents what script mode supports, how to write and run Verum
scripts, and the contract enforced by the parser, CLI, and runtime.

---

## Quick Start {#quick-start}

Save this standalone file as `squares.vr` and run it directly with
`verum run squares.vr` — no `Verum.toml` manifest is required:

```verum
fn sum_squares(nums: &List<Int>) -> Int {
    let mut total = 0;
    for n in nums {
        total += n * n;
    }
    total
}

fn main() {
    let values = List.from([1, 2, 3, 4]);
    assert_eq(sum_squares(&values), 30);
    print(f"script-mode ok: sum_squares={sum_squares(&values)}");
}
```

## Source form and execution backend {#two-execution-roles-three-invocation-modes}

Verum distinguishes two **roles** a `.vr` source can play:

- A **Verum application** declares `fn main()` and has no script header. It runs
  in the interpreter (`verum run file.vr`) or compiles to a native binary
  (`verum run --aot file.vr` / `verum build file.vr`).

- A **Verum script** begins with a `#!` shebang at byte 0 (UTF-8 BOM-tolerant)
  or an inline PEP-723-style `// /// script` metadata block. Top-level
  statements execute in source order through a synthesised entry wrapper. A
  script may also declare `fn main()` with no top-level statements when a
  shebang executable prefers an explicit entry function.

The execution backend selects whether that entry runs in the VBC interpreter
(Tier 0) or as a compiled native binary (Tier 1 AOT):

| Backend | Source form | Invocation | Signal |
|---|---|---|---|
| **Interpreter** | Application | `verum run file.vr [-- args…]` | `fn main()` (sync or async) |
| **AOT** | Application | `verum run --aot file.vr` / `verum build file.vr` | `fn main()` |
| **Interpreter** | Script | `verum file.vr [args…]` *or* `./file.vr` | `#!` shebang at byte 0 |
| **Interpreter** | Script | `verum run [--interp] file.vr [-- args…]` | `#!` or `// /// script` |
| **AOT** | Script | `verum run --aot file.vr [-- args…]` | `#!` or `// /// script` |
| **Standalone binary** | Script | `verum build file.vr` | `#!` or `// /// script` |
| **Inline / Stdin** | Script | `verum -e '<code_or_expr>'` / `verum -` | Implicit script mode |
| **Watch** | Script | `verum watch file.vr [--aot] [--clear] [-- args…]` | Re-runs on save |

A `.vr` file without a shebang cannot use the bare `verum file.vr` shorthand;
invoking it bare prints a direct recovery advisory:

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

---

## Your first script

Save this as `hello.vr` and make it executable:

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr                  # OS shebang exec
verum hello.vr              # bare invocation (Tier 0, cached VBC)
verum run --aot hello.vr    # native binary (Tier 1, cached AOT with execve)
verum build hello.vr        # standalone native executable
```

(`-o <FILE>` on `verum build` is reserved for terminal emissions with
`--emit-obj` or `--emit-asm`; building a standalone native executable
writes to the default output path printed by `verum build`.)

Compiled bytecode is cached in `~/.verum/script-cache/` (LZ4-compressed with
automatic LRU eviction) and compiled native binaries are cached in
`~/.verum/script-aot-cache/`. Both caches hash the entry source, compiler
identity, execution flags, permission policy, language features, embedded
standard library digest, and every transitive local dependency.

---

## Inline evaluation and stdin {#inline-eval-and-stdin}

For quick one-liners and shell pipelines, pass code directly with `-e` / `--eval`
or pipe source via `-`:

```bash
verum -e '21 * 2'                        # pure expressions auto-print: 42
verum -e 'let x = 21; print(x * 2)'      # multi-statement scripts run verbatim
echo 'print(f"sum={6 * 7}");' | verum -  # read script from standard input
```

Inline `-e` and `-` invocations execute in memory without creating temporary
files or polluting the on-disk script cache, and report exact 1-based line
numbers under `<eval>` or `<stdin>` regardless of whether the current working
directory contains a `verum.toml`.

---

## Zero-boilerplate demand-driven script prelude {#script-prelude}

Scripts do not need boilerplate `mount` declarations for everyday scripting
tasks. When a script references any of the following unbound identifiers, the
compiler automatically injects only the exact selective `mount` declarations
used — with zero overhead for unused modules and zero pollution of library
`core.prelude`:

- **Process & environment**: `args`, `arg`, `args_count`, `env`, `env_var`,
  `var`, `var_opt`, `set_var`, `remove_var`, `exit`, `die`
- **Files & paths**: `read_file`, `read_to_string`, `write_file`, `read_bytes`,
  `write_bytes`, `File`, `Path`, `PathBuf`, `fs`
- **Data, text & shell**: `json`, `JsonValue`, `toml`, `Regex`, `sh`,
  `sh_check`, `ShellCommand`, `Escaper`, `glob`, `glob_files`, `glob_dirs`
- **Time & HTTP**: `Duration`, `Instant`, `Http1Client`

User declarations, explicit `mount` statements, and top-level `let` bindings
always take precedence and shadow prelude names cleanly.

```verum
#!/usr/bin/env verum
let path = args()[1];
let raw = read_file(&path)?;
let doc = json.parse(&raw)?;
print(f"loaded {raw.len()} bytes");
```

---

## Top-level statements, `?` propagation, and `sh#` literals {#top-level-statements}

Inside script mode, statements and declarations mix freely in source order:

```verum
#!/usr/bin/env verum

// 1. let-bindings and top-level `?` error propagation (Result or Maybe).
let raw = read_file(&"config.json")?;
let doc = json.parse(&raw)?;

// 2. Shell command literals with automatic POSIX escaping on ${expr}.
let user_input = "hello world";
let cmd = sh#"echo ${user_input}";
print(cmd.as_text());

// 3. Top-level defer / errdefer and unsafe blocks.
defer print("(cleanup ran)");

// 4. Helper declarations alongside statements.
fn shout(s: Text) -> Text {
    s.to_uppercase()
}

print(shout("done"));
```

- **Top-level `?`**: Works on both `Result<T, E>` and `Maybe<T>` in scripts
  without declaring a return type. On `Err(e)` or `None`, both Tier 0 and
  Tier 1 AOT print the error payload to `stderr` and terminate with a non-zero
  exit status.
- **Scoped `await` detection**: A script becomes asynchronous only when `await`
  appears at top level. `await` nested inside an `async { ... }` block, closure,
  or `async fn` declaration does not force the top-level script to be async.
- **Shell literals (`sh#"..."`)**: Every `${expr}` interpolation is
  automatically shell-escaped via `Escaper.posix` before constructing a
  `ShellCommand`. Use `$unsafe{expr}` only when intentionally splicing trusted
  shell syntax.

---

## Exit codes

A script's tail value controls the process exit status identically in Tier 0
and Tier 1 AOT:

### Rule 1 — tail `Int` becomes the exit code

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

### Rule 2 — tail `Bool` follows Unix convention

`true` exits `0` (success); `false` exits `1` (failure):

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok
```

### Rule 3 — anything else exits `0`

`Unit` (`()`), `Float`, `Text`, and structured values exit `0` unless the
script panics, propagates a failure via `?`, or calls `exit(code)`.

---

## Inline metadata (`// /// script`) and `[profile]` {#frontmatter}

Scripts can embed TOML metadata inside `// /// script` … `// ///` line comments
immediately after the optional shebang (or at the top of a file without a
shebang):

```verum
#!/usr/bin/env verum
// /// script
// verum = ">=0.1.0"
// dependencies = [
//   { name = "helpers", path = "./helpers" }
// ]
// permissions = ["fs:read=./data", "env=APP_MODE"]
//
// [profile]
// tier = 1
// opt-level = 2
// verify = "auto"
// ///

let mode = var(&"APP_MODE")?;
print(f"mode={mode}");
```

Recognised fields:

- `verum`: Minimum Verum toolchain version requirement (semver spec, checked before execution).
- `dependencies`: Inline cog dependencies in short form (`"json@1"`) or long-form
  tables (`{ name = "helpers", path = "./helpers", version = "...", git = "..." }`).
  Local `path` dependencies are also resolved automatically by `verum lsp` for
  hover, completions, diagnostics, and go-to-definition.
- `permissions`: Granular capability grants enforced by the runtime.
- `edition`: Language edition string (informational).
- `[profile]`: Per-script execution defaults (`tier = 0 | 1`, `opt-level = 0..=3`,
  `verify = "auto" | "runtime" | "proof" | "thorough" | "certified"`). Setting
  `tier = 1` automatically selects cached Tier-1 AOT execution without passing
  `--aot`.
- `[run]`: Run-time defaults, including `default-permissions = [...]`, merged
  alongside `permissions` and CLI `--allow` flags.

---

## Watch mode {#watch-mode}

Use `verum watch` to re-run a standalone script automatically whenever its file
or sibling `.vr` files change:

```bash
verum watch deploy.vr --clear               # Tier 0 interpreter
verum watch bench.vr --aot -- --iterations 5 # Tier 1 AOT with forwarded args
```

---

## Why scripts in a verified language

Verum scripts inherit the same guarantees as compiled applications:

- **Refinement types**: `let port: Int { self >= 1024 && self <= 65535 } = …`
  is checked before the script performs I/O.
- **Memory safety**: Three-tier CBGR (**Capability-Based Generational
  References**) protects default `&T` references with a `< 15 ns` check budget,
  while `&checked T` is statically verified safe at `0 ns` overhead.
- **Computational properties and explicit contexts**: Compile-time properties
  (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) and explicit `using [...]`
  dependency contexts work identically in scripts and binaries.
- **Full standard library**: JSON, TOML, HTTP, SQLite, regex, glob, shell DSLs,
  and structured concurrency nurseries are available out of the box.
- **The same formal verifier**: Add `@verify(formal)` to a function inside a
  script and the same verification pipeline that audits a library verifies the
  script's contracts.

---

## Sandboxing scripts with permissions

The CLI enforces explicit permission grants across runtime and native gates.
A source with neither frontmatter `permissions` nor CLI permission flags retains
unrestricted execution. Explicit `permissions = []`, `default-permissions = []`,
or `--deny-all` installs a deny-all policy with zero grants.

### Declaring grants

Each grant has a **kind** and an optional comma-separated **target list**:

| Kind | Meaning | Targetable |
|---|---|---|
| `fs:read` | Read files and metadata | Yes (`fs:read=./data`) — path prefix with lexical `..` normalization |
| `fs:write` | Write, create, rename, or remove files | Yes (`fs:write=./out`) — separate from `fs:read` |
| `net` | TCP/UDP/HTTP outbound and listen | Yes (`net=api.example.com:443`, `net=*.example.com:443`, `net=:8080`) |
| `env` | Read, enumerate (`env.vars()`), and mutate environment variables | Yes (`env=PATH,APP_MODE`) |
| `run` | Spawn subprocesses and shell commands | Yes (`run=git`, `run=/usr/bin/env`) |
| `ffi` | Raw FFI / syscall boundaries | Yes (symbol name) |
| `time` | Privileged clock mutation | No (blanket only) |
| `random` | Host CSPRNG seeding | No (blanket only) |

Filesystem grants enforce strict read-vs-write separation and lexical path
normalization: granting `fs:read=./data` allows reading `./data/file.txt`,
denies writing `./data/file.txt`, and blocks traversal escapes such as
`./data/../secret.txt`. Environment grants filter `env.vars()` enumeration and
gate both reads (`var`, `var_opt`) and mutations (`set_var`, `remove_var`).

### CLI overrides

```bash
verum run --allow=fs:read=./logs script.vr    # add a read-only prefix grant
verum run --allow=env=APP_MODE script.vr      # grant a single environment key
verum run --deny-all script.vr                # deny every grant
verum run --allow-all script.vr               # grant every scope
verum script.vr                               # use frontmatter policy
```

CLI `--allow` flags augment frontmatter grants. `--deny-all` and `--allow-all`
are mutually exclusive overrides. Permission mode and grants are mixed into both
VBC and AOT cache keys so a restricted run never reuses an unrestricted cache
entry.

### Enforcement: same policy model across tiers

* **Interpreter (Tier 0)**: A `PermissionRouter` checks both hash-keyed
  (`PermissionAssert` / raw syscall) and structured string-target
  (`check_target`) policies behind a warm-path `(scope, target_id)` cache.
  Denied filesystem, network, and shell operations return typed `PermissionDenied`
  errors; denied environment or raw syscall checks raise a permission-denied
  panic.

* **AOT (Tier 1)**: The resolved policy is baked into the native binary at
  compile time. Unconditionally allowed `PermissionAssert` sites are elided
  entirely; denied sites lower to an unconditional error abort; specific target
  grants lower to compact target-id checks.

### Enforcement limits {#enforcement-limits}

Script permissions are a language-runtime capability layer, not an OS-level
container or kernel sandbox. Unclassified raw FFI symbols outside the runtime
boundary table bypass the FFI gate, and `Memory` and `Cryptography` scopes
remain open by default. Embedded `Engine`, compiled `Session`, and nested
`World` execution paths manage capability inheritance independently. For
untrusted code, combine Verum script permissions with OS-level isolation
(containers, seccomp, or macOS sandbox profiles).

### Wire-format contract

The interpreter and native backend share a stable byte tag mapping for
`PermissionAssert`:

| Byte | Scope |
|---|---|
| 0 | `Syscall` |
| 1 | `FileSystem` |
| 2 | `Network` |
| 3 | `Process` |
| 4 | `Memory` |
| 5 | `Cryptography` |
| 6 | `Time` |
| 7 | `FsRead` |
| 8 | `FsWrite` |
| 9 | `EnvRead` |
| 10 | `EnvWrite` |

Unknown bytes (`>= 11`) collapse to `Syscall` so malformed call sites fail
closed under stronger gating.

---

## The contract

1. **Explicit script signal**: Either a `#!` shebang at byte 0 (BOM-tolerant),
   an inline `// /// script` frontmatter block, or explicit inline/stdin mode
   (`verum -e` / `verum -`) activates script parsing.
2. **Clean separation from applications**: Library and application modules
   without a script header remain unaffected with zero wrapper overhead.
3. **Tier parity**: Interpreter (Tier 0) and native AOT (Tier 1) agree on entry
   resolution, exit codes, top-level `?` error handling, `sh#` escaping, and
   cache invalidation.
