---
sidebar_position: 2
title: Build System
description: "Verum documentation: Build System."
---

# Build System

`verum build` runs the full compilation pipeline (see
[architecture](/docs/architecture/compilation-pipeline)) with incremental
and parallel execution.

## Quick Start {#quick-start}

Verify a minimal standalone module with compile-time constants (`const`) and
source metadata (`@file()`) under either `verum run --interp` or `verum build`:

```verum
const PROFILE_TIER: Int = 1;

fn main() {
    assert_eq(PROFILE_TIER, 1);
    assert(@file().len() > 0);
    print(f"build-system ok: tier={PROFILE_TIER}");
}
```

## Profiles

Three built-in profiles:

- **`dev`** (default) — fast compile, debug info, CBGR on, `@verify(runtime)`.
- **`release`** — LLVM `-O3` (default), optional LTO (`--lto` / `[linker].lto`), escape-promoted CBGR (`--cbgr` / `[cbgr]`).
- **`bench`** — release optimisations with debug symbols kept for profiling.

### Profile comparison {#profile-comparison}

| Profile | Invocation | Optimisations | Debug info | CBGR & verification default |
|---|---|---|---|---|
| `dev` | `verum build` | Fast compile (`opt_level = 0`) | Enabled | Full CBGR checks, `@verify(runtime)` |
| `release` | `verum build --release` | `-O3` (default) + `--lto` / `[linker].lto` | Disabled | Escape-promoted CBGR |
| `bench` | `verum bench` | `-O3` | Enabled (for profilers) | Release optimisations with symbol tables |

Even with `opt_level = 0`, `verum build --release` uses `[profile.release.linker]` and writes the executable to `target/release/`. The `dev` profile uses `[profile.dev.linker]` and `target/debug/`.

For the complete manifest schema (`[profile.*]`, `[linker]`, `[runtime]`, `[verify]`), see the **[`verum.toml` reference](/docs/reference/verum-toml)**.

Customise in `verum.toml` (`[profile.<name>]` fields from `Profile`):

```toml
[profile.release]
opt_level     = 3              # 0 | 1 | 2 | 3
debug         = false
incremental   = false          # force clean build per change

[profile.release.linker]
lto           = "thin"         # none | thin | fat (active LTO control)

[verify]
default_strategy  = "formal"
solver_timeout_ms = 10_000
```

`[profile.<name>]` also parses `lto`, `codegen_units`, and `cbgr_checks` for
manifest compatibility, though those three profile-level keys are not yet wired
into `NewCompilerOptions` — configure LTO with `--lto` or `[linker].lto` /
`[profile.release.linker].lto`, and CBGR mode with `--cbgr` or `[cbgr]`.

## Incremental compilation

Compilation caches live across dedicated directories under `target/` and
`.verum/`:

- `target/.verum-cache/core/` — precompiled stdlib core archive cache.
- `target/.verum-check-cache/v1.bin` — incremental check cache keyed on
  source and dependency digests.
- `target/aot-object-cache/` — cached AOT object files.
- `.verum/verify-cache` — cached SMT verification verdicts.

See **[Architecture → incremental compilation](/docs/architecture/incremental-compilation)**
for the exact invalidation rules.

## Parallelism

- **Inference**: per-module parallel via `rayon`.
- **VBC & LLVM codegen**: parallel lowering and LLVM backend passes across
  modules/functions.
- **SMT verification**: per-obligation parallel, shared cache.

`verum build -j 16` sets the parallelism level explicitly.

## Cross-compilation

`--target <triple>` selects the code generation target and overrides `[llvm].target_triple` in `Verum.toml`. The default is the host. Setting `[linker].target` alone cannot retarget the compiler. Linking an executable also requires a compatible linker. To inspect the output or use a board vendor’s linker, stop before linking.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target thumbv7em-none-eabi --target-cpu cortex-m4 --emit-obj -o target/board.o
verum build --target riscv32-unknown-elf --target-cpu generic-rv32 \
  --target-features=+m,+c --emit-asm --output target/rv32.s
```

To link a static ELF firmware image with `verum build --target thumbv7em-none-eabi`, supply both board files in `Verum.toml`. Relative paths start at the manifest directory.

```toml
[linker]
use_lld = true
linker_script = "board.ld"
startup_object = "startup.o"
entry_point = "Reset_Handler"
```

`board.ld` describes the memory layout. The relocatable `startup.o` must match the target, export the reset handler and reference `verum_main` from executable code. Set `entry_point` to that handler or specify `ENTRY(Reset_Handler)` in the script. Thumb entry addresses require bit 0 set.

Use the built-in ELF LLD and unset `VERUM_USE_SYSTEM_LINKER`. Omit libraries, search paths, exports, `extra_flags`, linker LTO and `--strip`. A successful link checks the ELF structure. Test startup and memory initialization on the board.

[Installation → Cross-compiling Verum programs](/docs/getting-started/installation#cross-compiling-verum-programs)

## Build scripts — there are none, on purpose

Verum has no `build.vr` and no build-script phase. A build script
is a second program the type checker cannot see, communicating with
the build through stdout conventions; the two things it is normally
used for are first-class language constructs here instead.

**Native libraries** are declared where they are used, and the link
line follows from the declaration:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Compile-time asset reading and code generation** are `meta`
functions, which run during compilation and are type-checked like
any other function. `BuildAssets` is read-only and confined to the
project directory; `CompileDiag` turns a missing input into a real
diagnostic instead of a failed process:

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

See [meta/staging](/docs/language/meta/staging) for when a `meta`
function runs, and [meta/token-api](/docs/language/meta/token-api)
for generating code rather than reading data.

## Features

Cargo-style feature flags:

```toml
[features]
default = ["std", "tls"]
std = []
tls = ["openssl"]
gpu = ["opencl"]
```

```bash
verum build --features gpu
verum build --no-default-features
verum build --all-features
```

## Linking

CLI flags handle the common cases; the `[linker]` manifest section
covers per-platform overrides.

**Fast toggles** (map 1-to-1 to CLI flags):

```bash
verum build --lto thin            # link-time optimisation
verum build --lto full            # max wins, longer link
verum build --static-link         # request static linking; inspect the output
verum build --strip               # strip all symbols
verum build --strip-debug         # strip only debug info, keep names
```

**Manifest section**:

```toml
[linker]
# Global defaults
extra_flags = ["-Wl,--as-needed"]
libraries   = ["m", "pthread"]

# Per-platform overrides — merged with the global defaults on the
# matching target.
[linker.macos]
extra_flags = ["-framework", "CoreFoundation"]

[linker.linux]
libraries   = ["dl", "rt"]

[linker.windows]
libraries   = ["kernel32", "user32"]
```

Explicitly requested foreign libraries remain dependencies of the program.
Neither `--static-link` nor static inclusion of a foreign library proves
[no-libc conformance](/docs/architecture/no-libc-architecture).

Profile-scoped overrides (production wins take hold only in `release`):

```toml
[profile.release.linker]
lto   = "full"
strip = true
```

Precedence for a given build: `CLI flag > [profile.<active>.linker] >
[linker.<os>] > [linker] > default`.

## Emitting intermediate artefacts

When you need to inspect the compiler's output step by step:

```bash
verum build --emit-obj -o target/program.o
verum build --emit-asm --output target/program.s
verum build --emit-llvm     # → *.ll    (LLVM IR, human-readable)
verum build --emit-bc       # → *.bc    (LLVM bitcode, for external LTO)
verum build --emit-types    # → source-adjacent *.vtyp (restricted type snapshot)
verum build --emit-vbc      # → *.vbc.txt (VBC disassembly)
verum build --keep-temps    # don't delete scratch files after build
```

Without `-o` or `--output`, a single file produces a sibling `.o` or `.s`. For projects, `--emit-obj` writes `target/debug/<cog>.o` or `target/release/<cog>.o` and `--emit-asm` writes `src.s` beside the `src/` directory.

`--emit-obj` and `--emit-asm` each stop before linking. Run `--emit-obj` separately from `--emit-asm`, `--emit-llvm`, `--emit-bc` and `--emit-vbc`. `--emit-llvm` and `--emit-bc` can continue to the link step.

`--emit-types` exports an optional `.vtyp` snapshot beside the input source.
Its source extractor supports a restricted set of explicit type annotations.
It reports an error for contracts it cannot preserve, including generic or
context-dependent declarations, inferred return types, and imported declaration
identities. The implicit prelude is also an import, so ordinary modules using
it are not yet supported by this exporter. An export error must not be treated
as a successful snapshot. Standard-library VBC archives and their typechecking
metadata use separate formats.

## Degradation is a build error

When the compiler cannot do a job properly it stops, rather than
producing something that links and then behaves oddly. Two examples:
monomorphisation that fails leaves generic call sites resolving to the
erased body, and a signature collision leaves a function declared
without its body — the binary links, the call finds garbage. Both fail
the build, and the message names the site.

If you need the older permissive behaviour — bisecting an upstream
change, or shipping a build where one degraded corner is understood
and acceptable — ask for it explicitly:

```bash
verum build --lenient          # degraded sites warn instead of failing
```

The flag is process-wide and deliberate: prefer fixing the reported
site, and keep `--lenient` for the case where you have decided the
degradation is acceptable this once.

## Output

```
target/
├── debug/
│   ├── myprog                     # executable
│   └── deps/                      # dependency artefacts
├── release/
│   └── myprog                     # optimised native binary
├── bench/drivers/                 # `verum bench --aot` synthesised drivers
├── test/
│   └── pbt-regressions.json       # PBT regression database
├── aot-object-cache/              # AOT object-file cache
├── .verum-cache/core/             # precompiled stdlib core cache
└── .verum-check-cache/v1.bin      # incremental check cache
```

`verum test --coverage` collects branch and line counters in memory via
`__verum_coverage_counters` rather than emitting LLVM `.profraw` / `.profdata`
files under `target/test/coverage/`.

## `cargo`-like workspace

```toml
# verum.toml at workspace root
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["scratch/*"]
```

`WorkspaceConfig` (`verum workspace`) currently reads `members` and `exclude`.
Keys such as `default-members` and `[workspace.dependencies]` are not yet wired
into `Config::load`. Workspace members share a lockfile.

## See also

- **[Cog packages](/docs/tooling/cog-packages)** — distribution.
- **[verum.toml reference](/docs/reference/verum-toml)** — manifest
  schema.
- **[Architecture → compilation pipeline](/docs/architecture/compilation-pipeline)**
  — what `verum build` actually does.
