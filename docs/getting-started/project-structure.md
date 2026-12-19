---
sidebar_position: 4
title: Project Structure
description: Anatomy of a Verum project — files, modules, visibility, and workspaces.
---

# Project Structure

A Verum project is called a **cog**. This page covers the layout, the
manifest, the module system, and how all of that plays together.

## Anatomy of a cog

After `verum new my-project --profile application`:

```
my-project/
├── verum.toml            # package manifest (also accepts Verum.toml)
├── README.md             # scaffolded
├── .gitignore            # scaffolded
├── src/
│   └── main.vr           # entry point
├── tests/
│   └── main_test.vr      # integration tests
├── benches/              # criterion-style benchmarks
└── examples/             # executable examples
```

As the project grows you organise `src/` into modules — `.vr` files
and `mod.vr`-directories:

```
my-project/src/
├── main.vr
├── lib.vr                # optional library root
├── config.vr             # module: my_project.config
├── handlers/             # directory module: my_project.handlers
│   ├── mod.vr            #   the module's root
│   ├── user.vr           #   submodule: my_project.handlers.user
│   └── order.vr          #   submodule: my_project.handlers.order
└── protocols.vr          # module: my_project.protocols
```

Optional project-level subtrees picked up by the build system:

| Directory     | Purpose                                             |
|---------------|-----------------------------------------------------|
| `tests/`      | Integration tests — one file per binary             |
| `benches/`    | Criterion-style benchmarks                          |
| `examples/`   | Executable examples runnable with `verum run --example <name>` |
| `proofs/`     | Exported `.verum-cert` bundles (produced by `@verify(certified)`) |
| `target/`     | Build artefacts (gitignored). `debug/`, `release/`, plus `target/smt-cache/` — content-addressed SMT result cache. |
| `verum.lock`  | Dependency lock file                                |

Only three things are required: `verum.toml`, `src/`, and either
`main.vr` or `lib.vr` inside `src/`.

## `verum.toml` — the manifest

The manifest describes the cog's identity and dependencies. The
canonical filename is `verum.toml` (lowercase — what `verum new`
generates); the compiler also accepts the historical `Verum.toml`
spelling for back-compat, but new projects should stick with
lowercase.

```toml
[cog]
name        = "my-project"
version     = "0.1.0"
description = "Verum URL shortener"
license     = "Apache-2.0 OR MIT"
authors     = ["Alice Smith <alice@example.com>"]
keywords    = []
categories  = []

[language]
profile     = "application"     # application | systems | research

[dependencies]
stdlib       = "0.1"
serde        = "1.4"
http         = { version = "0.8", features = ["tls"] }
my-utils     = { path = "../utils" }
security     = { git = "https://github.com/verum-lang/security-ext", tag = "v0.3" }
optional-dep = { version = "2.0", optional = true }

[dev_dependencies]
test-helpers = { path = "../test-helpers" }
proptest     = "1.0"

[features]
default      = ["tls"]
tls          = []
metrics      = ["dep:optional-dep"]

[verify]
default_strategy       = "formal"   # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms      = 10000
enable_telemetry       = true
persist_stats          = true
fail_on_divergence     = true
profile_slow_functions = true

[build]
target       = ""              # "" = host
opt_level    = 0               # 0..3
incremental  = false
lto          = false
panic        = "unwind"        # unwind | abort

[profile.release]
tier            = "1"
verification    = "runtime"
opt_level       = 3
debug           = false
overflow_checks = false
lto             = true

[runtime]
cbgr_mode            = "mixed"   # all | mixed | optimized
async_scheduler      = "work_stealing"
async_worker_threads = 0         # 0 = CPU count
futures              = true
nurseries            = true

[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

This mirrors a representative `verum.toml` after `verum new --profile
application`, trimmed for readability. The full schema covers
additional sections for `[codegen]`, `[meta]`, `[protocols]`,
`[context]`, `[safety]`, `[test]`, `[debug]`, `[lsp]`, `[registry]`,
and `[verify.modules]`.

All nine `verify_strategy` names — `runtime`, `static`, `formal`,
`proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize` —
are accepted in `default_strategy`. See
[gradual verification](/docs/verification/gradual-verification) for
what each one does.

See [reference/verum-toml](/docs/reference/verum-toml) for the full
schema and every configurable field.

### Profiles

`[cog].profile` picks the default verification and build settings for
the project:

| Profile        | Default strategy | Build optimisation | Typical use                  |
|----------------|------------------|--------------------|------------------------------|
| `application`  | `static`         | `balanced`         | Services, CLIs.              |
| `systems`      | `formal`         | `aggressive`       | Systems code (OS, network).  |
| `research`     | `thorough`       | `balanced`         | Proof-heavy exploration.     |

Override any individual setting in the `[verify]` / `[build]`
sections.

## The module system

### Module files

The cog name in the manifest determines the first part of each module path.
For a cog named `my-project`, the compiler registers `src/main.vr` as
`my_project.main` and `src/model.vr` as `my_project.model`. Renaming the
checkout directory leaves both paths intact. A nested file adds a segment for
each directory. For example, `src/handlers/mod.vr` owns `my_project.handlers`.

A nested cog has its own source tree. When you build or run a project,
the compiler starts from the resolved entry file and stops collecting
sibling modules when it reaches a directory with its own `verum.toml` or
`Verum.toml`. You can keep a second project there without adding its
functions or its `main` to the parent cog.

### Mounting modules

Start with this manifest in an empty directory.

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

In `src/model.vr`, give other modules in this cog access to the reading's value.

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

In `src/main.vr`, mount the function. The type of `reading` comes from its
return signature, so the caller can use the field without mounting `Reading`
separately.

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

From the directory containing the manifest, run `verum check`, then
`verum run --tier interpret`. The program prints `42`. Remove `public(cog)`
from the field declaration and check again. The compiler reports `E202` at
the field access because `value` is now private to `my_project.model`.

### Paths

| Root | Meaning |
|------|---------|
| `cog` | The current cog's root module |
| `self` | The current module |
| `super` | The parent module |

:::note{title="`crate` currently parses too"}
`crate` lexes to the same token as `cog`, so `crate.types.User` and
`public(crate)` are accepted. `cog` is the canonical name: it is what
the unit is called, what diagnostics print, and what the grammar
specifies. Write `cog`.
:::

### Visibility

Visibility belongs to each declaration. `public` and `pub` are equivalent;
an unmarked declaration is private.

The module access checker uses these rules when an item reaches it:

| Modifier | Accessible from |
|----------|-----------------|
| `pub` | Any module. |
| `pub(cog)` or `pub(crate)` | Modules in the same cog. |
| `pub(super)` | The immediate parent module only. |
| `pub(in net)` | The named module and its subtree. |
| `private` or no modifier | The defining module only. |
| `internal` or `protected` | The defining module only in the current checker. |

`internal` is distinct from `pub(cog)`. `protected` does not grant access to
implementing types or submodules through this check. Source export extraction
can reject restricted declarations before checking their scope; project loading
and qualified access also have limitations. See
[Modules → visibility](/docs/language/modules#visibility) before relying on a
modifier to establish an import boundary.

## Entry points

When you pass a source file to `verum run --tier interpret`, the
interpreter looks for `main` in that file's module. A sibling can
provide declarations for the program without taking over as its
entry point. For a regular module with no `main`, the command reports
an error. Executable scripts can still use top-level statements.

- **Applications** (`profile = "application"`): compile `src/main.vr`
  to an executable. Entry point is `fn main()`, which may be `async`.
- **Libraries** (`profile = "systems"` or `"research"`): compile
  `src/lib.vr` to a distributable cog.
- **Both**: a project can have both files — `verum build` produces
  both artefacts.

A minimal `main.vr`:

```verum
fn main() {
    print("Hello, World!");
}
```

A minimal `lib.vr`:

```verum
pub type UserId is (Int) { self > 0 };

pub fn create_user(name: Text) -> User { ... }
```

## Tests

Tests live in `tests/`. Three styles, all discovered automatically:

```verum
// tests/arith.vr

// Plain unit test — passes iff no panic.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// Property-based test — harness picks 100 random (Int, Int) pairs and
// shrinks any failure to a minimal counterexample.
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// Parametrised table-driven test — expands into add[0]..add[2].
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Each file is compiled as a separate top-level program; they share the
project's dependencies but run independently. A file with `fn main()`
and no attributes is treated as one whole-file test (exit-0 means pass).

See **[Tooling → Testing](/docs/tooling/testing)** for the full guide,
or **[Tooling → Property testing](/docs/tooling/property-testing)**
for the `@property` harness in depth.

Run tests:

```bash
verum test
verum test --filter "addition"             # by name
verum test --tier integration              # only integration/
verum test --tier aot                      # run the suite at tier 1
```

## Benchmarks

Benchmarks live in `benches/`:

```verum
@bench
fn sort_1000_random() using [Benchmark] {
    // The context is `Benchmark`; `Bencher` is what it hands you.
    let xs = random_ints(1000);
    let mut b = Benchmark.new("sort_1000_random");
    b.iter(|| xs.clone().sort());
}
```

Run:

```bash
verum bench
verum bench --filter "sort"
verum bench --baseline baseline
```

## Examples

Runnable examples live in `examples/`:

```
examples/
├── quickstart.vr       # verum run --example quickstart
└── http_server.vr      # verum run --example http_server
```

Each example is a full Verum program (has its own `fn main`).

## Workspaces

Multi-cog workspaces share a lock file and a build target:

```
my-workspace/
├── verum.toml                 # workspace root
├── Verum.lock                 # shared lock
├── target/                    # shared build target
├── core/
│   ├── verum.toml
│   └── src/lib.vr
├── api/
│   ├── verum.toml
│   └── src/main.vr
└── cli/
    ├── verum.toml
    └── src/main.vr
```

Workspace manifest:

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]

[workspace.dependencies]
# Shared dependency versions
serde = "1.4"
http  = "0.8"
```

Individual member manifests can inherit:

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[dependencies]
core  = { path = "../core" }
serde = { workspace = true }       # inherit from workspace
http  = { workspace = true }
```

See [tooling/build-system](/docs/tooling/build-system) for workspace
build semantics and [tooling/cog-packages](/docs/tooling/cog-packages)
for publishing.

## Compile-time work — there is no build script

Verum has **no `build.vr`**, and the two jobs a build script
usually does are handled in ordinary source instead. This is a
deliberate difference from Cargo: a build script is a second
program, in a second language-of-conventions, whose output the
type checker cannot see. Both replacements below are checked by
the same compiler that checks the rest of the cog.

**Linking a native library** is declarative — `@ffi` names the
library, `extern` declares its symbols, and the linker line is
derived from what the module actually uses:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Reading an asset at compile time** is a `meta` function. It runs
during compilation with the `BuildAssets` context, which is
read-only — `load`, `load_text`, `exists`, `list_dir`, `metadata`,
`project_root`, `asset_dirs` — and it reports through `CompileDiag`,
so a missing asset is a compile error at a span rather than a
message on stderr:

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{Span};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", Span.call_site());
            ""
        }
    }
}
```

`BuildAssets` cannot write, and it cannot read outside the project
boundary: paths containing `..` are refused. A `meta` function that
needs to emit code returns a `TokenStream` — see
[meta/overview](/docs/language/meta/overview).

## The `target/` directory

`target/` holds all build artefacts. The layout:

```
target/
├── debug/              # `verum build` output
│   ├── my-project      # binary (or my-project.cog for libraries)
│   └── deps/           # per-cog object files
├── release/            # `verum build --release` output
├── doc/                # `verum doc` output (HTML docs)
├── proof-cache/        # SMT solver memos (speed up re-verification)
└── expand/             # `verum expand` outputs (macro expansions)
```

`target/` is safe to delete; it regenerates from scratch.
`proof-cache/` is worth keeping — it holds cached SMT results that
speed up subsequent verifications.

## Ignore patterns

A minimum `.gitignore`:

```
target/
Verum.lock              # applications: commit  |  libraries: don't commit
```

Commit `Verum.lock` for applications (reproducible builds); leave it
out for libraries (callers pick their own dependency versions).

## verum.toml minimum

The absolute minimum is four lines:

```toml
[cog]
name = "hello"
version = "0.1.0"
edition = "2026"
```

No `src/main.vr`? `verum new hello` generates both.

## Next

- **[Hello, World](/docs/getting-started/hello-world)** — build a
  running program.
- **[Language Tour](/docs/getting-started/tour)** — walk through the
  language features in 10 minutes.
- **[tooling/build-system](/docs/tooling/build-system)** — how
  `verum build` works, profiles, targets.
- **[tooling/cog-packages](/docs/tooling/cog-packages)** — publishing
  and consuming cogs.
- **[reference/verum-toml](/docs/reference/verum-toml)** — every
  manifest field.
- **[language/modules](/docs/language/modules)** — the full module
  and visibility story.
