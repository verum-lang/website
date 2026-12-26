---
sidebar_position: 13
title: Modules
description: "Verum documentation: Modules."
---

# Modules

By default, Verum's module paths follow the directory structure: each `.vr` file is a module;
each directory containing `mod.vr` is a module; imports are explicit
with `mount`.

## File = module

```
src/
├── main.vr           // module `my_cog.main` (application entry)
├── lib.vr            // module `my_cog.lib`
├── util.vr           // module `my_cog.util`
├── http/
│   ├── mod.vr        // module `my_cog.http`
│   ├── client.vr     // module `my_cog.http.client`
│   └── server.vr     // module `my_cog.http.server`
```

The manifest's cog name supplies the namespace prefix. Hyphens become
underscores. A file contributes its stem unless it is named `mod.vr`, in
which case the surrounding directory supplies the module path. The entry
function is checked in its own file's module, with the same visibility rules
as its siblings. [Work through a two-file example](/docs/getting-started/project-structure#mounting-modules).

Use either `src/http.vr` or `src/http/mod.vr` for `my_cog.http`. If both files define this module, `verum check` and `verum run` report `E_MODULE_PATH_COLLISION` and stop. Keep one definition or move the other to a distinct module path.

An explicit, fully qualified `module` declaration supplies the file's declared
namespace. The entry file uses this identity consistently for imports and
protocol coherence. It cannot replace a different loaded source under the
same declared module identity.

Source type checking uses the same rules for standard-library and project
code. Placing a file under `core/`, including a directory with `mod.vr`,
does not suppress type errors or accept unresolved methods and fields.
Dependencies must resolve to their declarations before their uses can be
checked. A successful check of one source file does not establish that an
entire library archive has been built and validated.

## `mount` — import

A named mount selects declarations from a module. In a cog named
`my-project`, `mount my_project.model.{read};` makes the model's `read`
function available to the caller. Mounting a function also preserves the
types in its signature. Those types resolve in the file that declares the
function, including through that file's own mounts. A same-named type in
the caller cannot substitute for the return type.

User modules receive a private implicit `mount core.prelude.*;`. This supplies
names such as `Result` in both the entry file and imported project modules
without re-exporting them. To disable the implicit mount for a file, place
`@no_implicit_prelude` directly on its module header:

```verum
@no_implicit_prelude
module example;

fn answer() -> Int { 42 }
```

Explicit mounts still apply in that module. For other library items, mount
the declaration from its owning module. A glob such as `mount core.*;`
requests the exports of the entire root and can substantially increase
compilation work.

The packaged checker can also resolve some public archive constants outside
the prelude. For example, `fn main() { print(WAL_MAGIC_LE); }` checks without
a mount. Use a named mount when a dependency must be explicit. Looking at a
file's mount list alone can miss these ambient names.

## Visibility

Source-defined associated constants retain their declaring type and visibility
through imports and renamed bindings. Importing a type does not expose its
private constants. A local value that shares a type name takes precedence;
member access then uses that value rather than the type constructor.

Each [record field](/docs/language/types#field-visibility) has its own visibility. A
type or module alias and a value returned by a factory retain the original field
permissions. The compiler resolves a relative path in `pub(in path)` from the
declaring module.

Visibility modifiers apply to individual declarations. `public` and `pub`
are equivalent spellings; an unmarked declaration is private. The grammar also
accepts restricted public forms, `internal`, `protected` and explicit `private`.

The current module access checker applies these rules when an exported item
reaches it:

| Modifier | Rule in the module access checker |
|----------|-----------------------------------|
| (none) or `private` | Defining module only. |
| `pub(super)` | Immediate parent module only; it does not grant access to siblings or more distant ancestors. |
| `pub(in path)` | The named module and its subtree. |
| `pub(cog)` | Modules in the same cog. |
| `public` or `pub` | Any module. |
| `internal` | Defining module only in the current implementation. |
| `protected` | Defining module only in the current implementation. |

**Implementation limitation:** `internal` is parsed as a distinct modifier,
not as an alias of `pub(cog)`. Although it expresses intended visibility within
the cog, the module checker does not give it the same access as `pub(cog)`.
Similarly,
`protected` does not grant access to submodules or implementing types through
this check. See the
[visibility parser](https://github.com/verum-lang/verum/blob/main/crates/verum_fast_parser/src/decl.rs),
[declaration model](https://github.com/verum-lang/verum/blob/main/crates/verum_ast/src/decl.rs)
and [`VisibilityChecker`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/visibility.rs).

:::caution{title="Import visibility is not uniform across compiler paths"}

Ordinary source export extraction preserves restricted declarations and their
access policies. Named imports and direct wildcard imports apply those policies
to the importing module: a `public(cog)` helper is available within its cog and
remains inaccessible from another cog. Importing one public function does not
bring its module's private functions into the caller's bare-name scope.

Compiled libraries also retain the declared scope of nominal types and type
aliases. A sibling under `core` can name a `public(in core)` type by its
qualified path or mount it under a local alias. A module outside `core`
receives a visibility or import error for either spelling.

The compiler uses this declaration-preserving extraction for source cog
dependencies and cross-file module registration. A separate project-file loading path places
otherwise non-public declarations in its export table as public. Consequently,
accepting an import through one path does not establish that private helpers
remain hidden through every compilation path. These are current implementation
limitations.

The relevant boundaries are
[`extract_exports_with_policy`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/exports.rs),
[dependency and project-file loading](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/loading.rs)
and [cross-file registration](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/cross_file.rs).

There is also a separate name-resolution fallback in the
[code generator](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/mod.rs):
a failed qualified lookup can bind a bare name instead. A `[mount-fallback]`
warning identifies that route. A successful call through it is not evidence
that the written module path or its visibility was respected.

:::

## Protocol coherence

For any `implement P for T`, at least one of `P` or `T` must be defined
in the cog providing the implementation. This is the **orphan rule**.
Without it, two cogs could both provide an `implement Display for
ThirdPartyType`, and downstream users would be ambiguous about which
instance to call.

Verum's `CoherenceChecker` checks four guarantees at compile time under
`[protocols].coherence` (`strict` by default, with `lenient` and
`unchecked` available):

1. **Orphan** — the `P`/`T` co-location rule above. Currently, a
   non-overlapping orphan implementation reports a `[coherence]` warning
   rather than failing compilation.
2. **Overlap detection** — two implement blocks that can apply to the same
   concrete type without `@specialize` are rejected with `error<E405>`
   under default `strict` mode (and downgraded to warnings under
   `lenient`).
3. **Specialisation checking** — an `implement<T: A> P for List<T>`
   and a more specific `implement<T: A + B> P for List<T>` form a
   well-founded hierarchy; diamonds are flagged.
4. **Cross-cog conflict detection** — when two dependency cogs both
   provide impls, the linker flags the conflict rather than silently
   picking one.

If you need to extend a foreign type with a foreign protocol, wrap the
type in a newtype:

```verum
mount third_party.some.Foreign;
mount third_party.other.Protocol;

type MyWrapper is (Foreign);

implement Protocol for MyWrapper {
    /* ... */
}
```

## Re-exports

```verum
public mount .self.internal.Tool;    // makes `Tool` part of this module's API
public mount .self.util.*;            // re-exports everything public from `util`
```

Re-exports let you build a flat public API from a deeper internal
structure.

A re-export keeps the original nominal type identity, including its generic
parameters. In VBC source compilation, a namespace mount or namespace alias
can qualify a type exposed through that public API. Renaming the import does
not change the type or make a private declaration public. A missing or
ambiguous exported type is rejected even if another module declares the same
short name. Library metadata preserves the canonical declaring module through
named imports, wildcard imports and re-export chains. Reloading a declaration
uses those bindings instead of resolving its type names in the caller. An
unresolved explicit re-export cannot be replaced by a same-named type from a
second wildcard import. The loader-specific visibility limitations above still
apply.

A glob — whether mounted or re-exported — carries the target's public
types, protocols, constants, and free functions:

* `mount core.prelude.*` then `range(0, 5)` — works;
* `mount core.base.iterator.*` then `range(0, 5)` — works;
* `mount core.text.format.*` then `println_empty()` — works.

The loader-specific visibility limitations documented above still apply.

## Using a name without mounting it

A fully-qualified path is an expression, so a name can be used once
without bringing it into scope at all:

```verum
print(core.hash.crypto.sha256.OUTPUT_SIZE);   // 32
```

This is the same resolution `mount` performs, run for that one
occurrence: the module is loaded and the item resolved exactly as a
mount would, but the short name is **not** left bound afterwards. Writing
`core.a.b.NAME` once does not make `NAME` visible on the next line — for
that, mount it.

Prefer a `mount` when a name is used more than once; the qualified form
earns its keep where a single reference would otherwise force an import
that reads as a dependency the file does not really have.

Both spellings load the same modules and compile in the same time, so
the choice is about readability alone.

```verum
mount core.base.iterator.*;

fn main() {
    let r = range(0, 5);      // a free function, in scope from the glob
    let e: Range<Int> = r;    // a type, likewise
}
```

Inherent methods (`List.push`) are not module-level names and are never
introduced by a mount — they are reached through their receiver.

## Module-level items

The following items are valid at module scope:

- `type T is ...` — type definitions.
- `fn ...` — functions.
- `const X: T = v;` — constants.
- `static X: T = v;` — statics (require `unsafe` for `mut`).
- `implement ...` — protocol implementations.
- `module M { ... }` — inline submodules.
- `extern "C" { ... }` — FFI declarations.
- `context ...` — context definitions.
- `mount ...` — imports.
- `public mount ...` — re-exports.

## Cyclic modules

Cyclic `mount` is allowed — the compiler resolves cycles via
declaration-order reasoning and delayed elaboration. The practical
limit is that cyclic **type** definitions require an indirection
(`Heap<T>` or `Shared<T>`) to break the infinite-size cycle:

```verum
type Tree is
    | Leaf
    | Node { left: Heap<Tree>, right: Heap<Tree>, value: Int };
```

When a cycle cannot be resolved, the diagnostic includes a ranked list
of **break strategies** drawn from the actual dependency graph:

| Strategy            | What the compiler suggests you do |
|---------------------|-----------------------------------|
| `ExtractInterface`  | Lift a shared protocol into a new module both sides depend on. |
| `InvertDependency`  | Pass a callback or provider in instead of importing directly. |
| `LazyInit`          | Defer initialisation to a first-use helper. |
| `MergeModules`      | Collapse two tightly-coupled modules into one. |
| `MoveItems`         | Relocate the offending items to break the edge. |
| `RuntimeDependency` | Accept the cycle with runtime dispatch (dyn / `@injectable`). |

Strategies are ranked 1–4 on refactor complexity (`MoveItems` is 1;
`LazyInit` and `MergeModules` are 2; `ExtractInterface` and
`InvertDependency` are 3; `RuntimeDependency` is 4) so you can pick the
cheapest option that fits.

## Conditional modules

Modules can be gated by `@cfg` attributes; the loader skips gated
modules whose predicate evaluates to false and does not parse them at
all, keeping the dependency graph minimal.

```verum
@cfg(feature = "gpu")
module gpu_backend;

@cfg(target_os = "linux")
module linux_specific;

@cfg(all(feature = "async", not(runtime = "embedded")))
module async_runtime;
```

Use this for optional backends, platform-specific code, and
runtime-tier-specific implementations without IFDEF-style noise.

## Language profiles

Every cog picks a **profile** that constrains which language features and
verification defaults apply. The profile is declared under `[language]`
in `Verum.toml` (also accepting legacy lowercase `verum.toml`) and
propagates to every module of the cog.

| Profile       | `unsafe` | Verification default | Typical target |
|---------------|----------|----------------------|----------------|
| `application` | disallowed by default | runtime checks + refinements | services, CLI tools, apps |
| `systems`     | allowed  | runtime checks + refinements | allocators, drivers, engines |
| `research`    | disallowed by default | formal verification enabled | dependent types, proof-heavy code (`cubical`, `hott`) |

Bare-metal and no-runtime targets are configured separately through
target/runtime settings and conditional compilation attributes such as
`@cfg(runtime = "embedded")`, rather than as a fourth `[language]`
profile value.

## Incremental and parallel loading

The module loader caches parsed sources; compiler analysis separately tracks
module dependencies and item hashes. Standard-library compilation can check
independent source modules with a bounded worker pool, selected by
`verum stdlib precompile --threads N`. Every selected source must pass before
archive emission, and final diagnostics retain source order.

These are distinct stages: parallel loading does not imply parallel execution
of every compiler pass or a fixed speedup. See
[incremental compilation](/docs/architecture/incremental-compilation) for cache
boundaries, worker controls and profiling.

## Privacy is by item, not by file

`public` marks a declaration's intended exported API. The module must also
resolve and the item must reach its export table. See the
[visibility limitations](#visibility) for the current differences between
source imports and project-file loading; a modifier alone does not establish
that every qualified access path enforces the same boundary.

## `cog` — the package

A cog is the unit of distribution. Cogs are described in `Verum.toml`
(also accepting legacy lowercase `verum.toml`); see
**[Cog Packages](/docs/tooling/cog-packages)** and
**[verum.toml reference](/docs/reference/verum-toml)**.

In a qualified path, `cog` starts at the root of the current package.
For example, `cog.api` names its `api` item. A bare `cog` in a value
expression reads the local binding of that name, so `&cog` borrows it.
The same distinction applies to a bare `super` and a path starting at the
parent module, such as `super.api`.

## Reserved module names

- `core` — the built-in standard library.
- `std` — an alias for `core` at compile time.
- `meta` — the compile-time standard library.
- `intrinsics` — compiler intrinsics.

These names cannot be shadowed.

## Shadowing and deprecation warnings

| Code | Meaning |
|------|---------|
| W001 | `PreludeShadowing` — a local declaration shadows a prelude item of the same name |
| W002 | `UnusedImport` — the import brings nothing into use |
| W003 | `GlobImportShadowing` — the same name arrives from two glob mounts |
| W004 | `DeprecatedItem` — the imported item is `@deprecated` |
| W005 | `SelfShadowing` — a definition shadows one of the same name in an outer scope |
| W006 | `ModuleNameCollision` — one module name is declared both by a file and inline |

Each code is individually suppressible with `@allow(W0NN)` on the
offending module or item.

## See also

- **[Tooling → cog packages](/docs/tooling/cog-packages)** — how
  modules map onto the distribution unit.
- **[Reference → verum.toml](/docs/reference/verum-toml)** — profile
  declaration, feature gates, dependency syntax.
- **[Architecture → incremental compilation](/docs/architecture/incremental-compilation)**
  — the cache and parallel-loading machinery.
- **[Cookbook → adding verification](/docs/cookbook/adding-verification)**
  — cross-module refinement contracts.
