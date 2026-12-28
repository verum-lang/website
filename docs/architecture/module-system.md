---
sidebar_position: 17
title: Module system
description: How the loader, registry, ID allocators, keyword rules, and method resolution cooperate across Verum compilations.
---

# Module system

The module subsystem is the sole source of truth for resolving dotted
paths like `core.mesh.xds.resources` into (a) a concrete file on disk
and (b) a stable set of exported items visible to importers. Three
interlocking invariants must hold for this to be correct:

1. **One canonical key per module.** A given source file must be
   addressable by exactly one dotted path after canonicalisation,
   regardless of which import form reached it.
2. **One `ModuleId` per module.** Even if multiple subsystems
   independently ask to resolve the same module, they must all agree
   on the same numeric `ModuleId`.
3. **One `ModuleRegistry` per compilation.** There can be multiple
   *views* into the registry (through `Shared<RwLock<…>>` handles),
   but the state behind them must be a single authoritative record.

Violating any of the three produces the same class of symptom:
`Conflicting export: 'X' already exported from ModuleId(Y)` warnings
where the same name and the same source file appear twice under
different IDs.

## Quick start {#quick-start}

Mount `core.collections.map.Map` explicitly and run a self-contained word counter resolved through Verum's canonical module registry:

```verum
/// Explicit `mount` resolution against `core/` without hidden wildcard imports.
mount core.collections.map.Map;

fn count_words(words: &List<Text>) -> Map<Text, Int> {
    let mut counts: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < words.len() {
        let w = &words[i];
        let prev: Int = match counts.get(w) {
            Maybe.Some(n) => *n,
            Maybe.None => 0,
        };
        let next: Int = prev + 1;
        counts.insert(w.clone(), next);
        i = i + 1;
    }
    counts
}

fn main() {
    let words: List<Text> = ["cog", "mount", "cog"];
    let counts = count_words(&words);
    let key = "cog";
    assert_eq(*counts.get(&key).unwrap(), 2);
    print(f"module-system count(cog) = {*counts.get(&key).unwrap()}");
}
```

## The three subsystems

| Subsystem | Crate | Role |
|-----------|-------|------|
| `ModuleLoader` | `verum_modules` | Finds `.vr` files on disk, parses, caches ASTs |
| `ModuleRegistry` | `verum_modules` | Owns loaded `ModuleInfo` + ID allocation |
| `Session` | `verum_compiler` | Owns the authoritative registry + ID allocators |

Each compilation is anchored by a single `Session`. Every loader and
every downstream consumer (type inference, VBC codegen, verification)
reads through the session's handles.

## Canonicalisation — ensuring invariant #1

The same file can appear under two dotted paths:

- The *absolute* form declared in the source:
  `module core.mesh.xds.resources;`
- The *relative* form derived from the filesystem (the loader's root
  is `core/`, so the fs-derived key is `mesh.xds.resources`).

Both must resolve to the same key. Setting `cog_name` on
`ModuleLoader` and `ModuleRegistry` enforces this: any path whose
first segment matches the cog name is canonicalised by stripping
that segment. `CompilationPipeline::new_core` and
`CompilationPipeline::new` both pin
`cog_name = "core"` on the session-wide registry and on every loader
derived from the session, so every loader sees the same
canonicalisation rule.

## Unified ID allocation — ensuring invariants #2 and #3

`FileId` and `ModuleId` allocation is owned centrally by `Session`
so independent loaders never mint colliding IDs:

- `Session` owns:
  - `next_file_id: Shared<AtomicU32>` — the authoritative `FileId`
    allocator.
  - The authoritative `ModuleRegistry` handle, which owns
    `ModuleRegistry::next_id: Shared<AtomicU32>` for `ModuleId`
    allocation.
- `ModuleLoader` maintains separate `next_file_id` and
  `next_module_id` counters, and accepts shared allocators via
  `set_file_id_allocator` and `set_module_id_allocator`.
- `Session::create_module_loader` wires both shared allocators into
  every loader it creates.
- `Session::module_id_allocator()` and `Session::file_id_allocator()`
  hand out the `Shared<AtomicU32>` handles to secondary loaders
  created elsewhere (such as `CompilationPipeline::new`'s `lazy_resolver`).

The practical rule: **every `ModuleLoader` created during a
compilation must be constructed via
`session.create_module_loader()` or must attach both allocators
explicitly via the setters**. Calling `ModuleLoader::new(path)` in
isolation creates private counters and violates invariant #2.

## One registry, not a clone — invariant #3

`TypeChecker::module_registry` has type
`Shared<parking_lot::RwLock<ModuleRegistry>>` — the same handle type
that `Session` owns. `TypeChecker::set_module_registry` clones the
shared handle (a reference-count bump) rather than cloning the
registry contents, so lazy-loaded modules registered through the
session are immediately visible to type checking without snapshot
drift.

## Export deduplication — the other half

With invariants #1–#3 holding, `ExportTable::add_export` can
dedupe correctly. Its rule:

- Same name + same kind + same `source_module` → no-op (re-export
  dedupe).
- Same name + one `Module`, one non-`Module` → non-module wins
  (e.g. `public module panic;` + `public mount .panic.panic;`).
- Same name + `Type` vs `Function` + **same** `source_module` →
  a *variant-vs-type namespace collision* inside one module.
  Emits a targeted diagnostic:

  > variant constructor `Cluster` clashes with the `type Cluster`
  > declared in the same module — variants flatten into the
  > parent module's namespace; rename the variant or the type

- Otherwise → **real** conflict. Different `source_module` with
  the same name and kind means two truly different modules both
  export the same name; importer scope cannot disambiguate. Emits:

  > conflicting export: `Cluster` already exported as type from
  > `ModuleId(N)`; both sides resolve to the same name in the
  > importing scope — rename one or scope one behind a non-public
  > re-export

:::caution{title="What this rule does not cover"}

Read the last clause literally: *both sides resolve to the same name in
the **importing scope***. The conflict is raised when an importer would
be ambiguous — not when two modules merely declare the same name.

Checked on a three-module stdlib where two modules each
declare `public type S` and a third uses the bare name without mounting
either: the bake emits **zero** conflicting-export diagnostics and
completes. Nothing at the declaration layer objects.

What happens instead is one layer down, in the type table, and it is
silent. That table keys identity on the pair *(simple name, kind)* — its
own consistency check states that two entries with the same name and
kind must share one id — so two same-named records are not a conflict
there but one type registered twice. Which declaration survives has been
decided by different rules for different halves of the type: the id by
the last claim, the field layout by the first registration. A module
could receive its own constructor emitting another module's field count.

To inspect repeated type names across standard-library modules:

```
python3 -c "
import re,pathlib,collections
D=re.compile(r'^\s*(?:public\s+)?type\s+(?:(?:affine|linear|unique|shared)\s+)*([A-Z]\w*)\s*(?:<[^>]*>)?\s+is\b',re.M)
n=collections.Counter(m.group(1) for f in pathlib.Path('core').rglob('*.vr') for m in D.finditer(f.read_text(errors='replace')))
d={k:v for k,v in n.items() if v>1}
print(len(d),'names,',sum(d.values()),'definitions')
"
```

The pattern skips optional type modifiers (`affine`, `linear`, `unique`,
`shared`) before the type name, requires `is` so protocol associated-type
declarations (`type Item;`) are excluded, and matches a capitalised type
identifier.

A collision whose two declarations share no field name fails loudly at
the emission site, where the compiler refuses to guess an unknown field
offset. A collision that shares a field name is the silent subset,
because the name *is* present in the surviving layout at the wrong index.

:::

## Privacy at AST-walk fallback

`find_type_declaration_in_module` enforces `Visibility::Public` when
walking a module AST on export-table fallback. Private declarations remain
invisible to importers, matching the explicit exports table and preventing
transitive references to private types from leaking into an importer's
scope.

## Invariant summary

| Failure mode prevented | Root cause | Enforcement mechanism |
|---|---|---|
| `Conflicting export: 'X' from ModuleId(N)` across distinct IDs | Parallel ID allocators | Unified `Session` counters |
| Same file registered twice | Uncanonicalised cog prefix | `cog_name` stripping |
| `type not found: Y` when resolving imported `type X { Y }` | Private type visibility leak | Public-only AST walk |
| Stale module set in type checker after lazy load | Cloned registry snapshots | Shared `RwLock<ModuleRegistry>` handle |

## Public type-name uniqueness — variant-table contract

The variant-constructor table that backs every sum-type pattern match
is keyed by **simple name**, not by qualified path.  Two
`public type Foo is …` declarations co-active in the same build
configuration register both their variants under the same `Foo` key;
the second registration silently shadows the first's variants,
surfacing later as runtime *"method `Foo.X` not found"* panics far
from the redeclaration site.

A stdlib-wide ratchet enforces uniqueness across all of `core/`.
The check is `@cfg`-aware — types behind mutually-exclusive
`@cfg(...)` attributes (`target_os`, `target_arch`, `runtime`) do
**not** collide and may share a simple name.  When parallel
implementations across cfg variants are genuinely needed, place each
behind its own `@cfg(...)` and reuse the same simple name.

Naming discipline used in `core/` when two implementations need
distinct types under the same conceptual name:

  * **Domain prefix** the implementation that is more local /
    less canonical; the broader-reach implementation keeps the
    bare name.  Example: the cross-vendor `core.database.common.error.DbError`
    keeps `DbError`; the SQLite-native one in
    `core.database.sqlite.native.l7_api.database` becomes
    `SqliteApiDbError`.

  * **Vendor prefix** for wire protocols: `Pg…` (Postgres),
    `My…` (MySQL).  Example: `PgFrame` / `MyFrameError` /
    `MySimpleQueryResult`.

  * **Layer prefix** for sqlite-native types:
    `Sqlite…` for high-level API surface (e.g. `SqliteValue` —
    the cell type), `SqliteApi…` for C-API surfaces
    (e.g. `SqliteApiValue`, `SqliteApiDbError`),
    `SqliteStat…` for `sqlite3_stmt_status` / counter kinds
    (e.g. `SqliteStatStmtKind`).

  * **Functional suffix** for marker types: `…Mode` for
    transaction-mode markers
    (`SessionMode`, `TransactionMode`, `StatementMode`).

  * **Canonical name** stays with the broader-reach type:
    `Frame` → `core.term.render.frame` (TUI rendering Frame, central
    to the terminal Layer 3); `core.database.postgres.wire.frame`
    becomes `PgFrame`.

## Reserved keywords and parameter names

In `grammar/verum.ebnf`, only **3 core keywords** are reserved unconditionally
across the grammar: `let`, `fn`, and `is`.

In **binding and parameter positions** (`let <name> = ...`, `fn f(<name>: T)`,
and pattern bindings), the parser (`verum_fast_parser::pattern`) refuses
**54 keyword tokens in total**: the **3 core reserved keywords** (`let`, `fn`,
`is`) plus **51 additional keywords**:

- **45 additional tokens refused by `is_reserved_keyword_token` with `E071`**:
  control-flow keywords (`if`, `else`, `match`, `for`, `while`, `loop`,
  `return`, `break`, `continue`), declaration and modifier keywords (`type`,
  `mount`, `where`, `async`, `const`, `static`, `public`, `private`, `pub`,
  `unsafe`, `extern`, `ffi`, `defer`, `errdefer`, `try`, `throw`, `throws`,
  `finally`, `affine`, `linear`, `tensor`, `decreases`), and lexer-reserved
  words (`as`, `in`, `checked`, `cofix`, `coinductive`, `inductive`,
  `inject`, `lift`, `move`, `quote`, `typeof`, `unknown`, `view`, `with`).
  Using any of these in a binding position emits a targeted diagnostic:

  > `'mount' is a reserved keyword and cannot be used as an identifier here — rename to \`mount_\` or similar`

- **6 tokens with fixed non-binding meaning in pattern position**:
  `mut`, `ref`, `true`, `false`, `self`, and `Self`.

The remaining contextual keywords (such as `module`, `protocol`, `implement`,
`meta`, `context`, `provide`, `using`, `spawn`, `select`, `await`, `stream`,
`set`, `gen`, `requires`, `ensures`, `invariant`, and proof-DSL keywords) are
accepted as binding and parameter identifiers where unambiguous. See
**[Reference → Keywords](/docs/reference/keywords)** for the full keyword
classification.

## Byte-string literals in patterns

`match buf { b"GET" => ..., b"POST" => ... }` is supported directly:
the lexer produces `TokenKind::ByteString` and the pattern parser handles it
in `parse_literal_pattern` and the literal-or-range dispatch.

## Smart-pointer auto-deref on assignment target

Field assignment through smart-pointer receivers (`g.val = 100` where
`g: MutexGuard<Inner>`) follows the same auto-deref rules as field reads.

`assignment_target_type`'s field branch (`crates/verum_types/src/infer/env.rs`)
walks the `Deref.Target` associated-type chain via
`protocol_checker.try_find_associated_type(ty, "Target")`
until a type with the requested field appears (or no further `Target` is
defined), bounded to 8 hops. The stdlib's `Deref`/`DerefMut` protocol
declarations are the single source of truth — no hardcoded list of smart
pointers. Chains compose naturally: `Shared<Mutex<T>>` → `Mutex<T>` → `T`.

## Protocol method-level type-param scoping

A protocol declaration like

```verum
type Iterator is protocol {
    fn map<B, F: fn(Self.Item) -> B>(self, f: F) -> MappedIter<Self, F>;
    ...
};
```

has two layers of generics in play when an impl registers:

- impl-level params (e.g. `implement<T, F: fn() -> T> Iterator for OnceWith<T, F>`)
- method-level params (`B`, `F` on `map`)

If the two layers share a spelling (`F` is a common example),
three guards must cooperate to keep them structurally distinct:

1. **At protocol-registration time**, each method-level generic is
   bound to a fresh `TypeVar` in a dedicated scope. Without this,
   `fn map<B, F>` lowers with `Type::Named("B")` / `Type::Named("F")`
   instead of `Type::Var(fresh)` — which then cannot be disambiguated
   from free-standing same-name references in impl scope.

2. **`ProtocolMethod.type_param_names`** records the list of
   method-level generic names. This is not used at the wire level
   of protocol definition itself, but it is read during any
   subsequent substitution on the method's signature.

3. **`lookup_all_protocol_methods`** prunes method-level names
   from the impl-level `subst_map` before calling
   `substitute_type_params`. This prevents a Named-keyed
   impl-level binding from capturing a Named-keyed method-level
   reference of the same spelling.

`generalize_ordered` was similarly hardened: a new
`generalize_with_vars` variant takes the ordered list of
`TypeVar`s directly, with no name-based lookup, for cases (like
`register_impl_block`) where the caller already owns both
impl-level and method-level `TypeVar`s and wants positional
alignment guarantees.

### Positional-alignment reordering

When an impl declares more type parameters than the `for_type`
mentions, the extras must be placed AFTER the positional-
alignment slots. Example:

```verum
implement<I: Iterator, B, F: fn(I.Item) -> B> Iterator for MappedIter<I, F>
```

- Declaration order: `[I, B, F]`.
- `for_type = MappedIter<I, F>` — only 2 slots.
- `receiver.args.len()` at any call site = 2.

If `scheme.vars` is stored in declaration order, `bind_limit = 2`
binds `receiver.args[0]` to `I` and `receiver.args[1]` to `B` —
exactly wrong: `F`'s slot is skipped and `B` is poisoned with
the closure type. `Maybe<B>` then surfaces as
`Maybe<fn(Int) -> Int>` at `.next()` calls, and user code
fails with misleading "expected Int, found fn(Int) -> Int".

Fix: at scheme-formation time, partition impl-level TypeVars
by whether they appear in `for_type.free_vars()`:

1. **First block** — impl TypeVars IN `for_type`, in declaration
   order. `receiver.args` positionally bind here.
2. **Second block** — impl TypeVars NOT in `for_type`. Left free;
   inferred from bounds / unification during the actual call.
3. **Third block** — method-level TypeVars (method's own `<U>`).

`impl_var_count` stores the size of the first block — so
`bind_limit = impl_var_count` aligns with `receiver.args.len()`.
Applied in both the Inherent and Protocol branches of
`register_impl_block_inner`.

Regression coverage:
`vcs/specs/L2-standard/iterator/impl_param_reorder.vr` — the
`once_with(|| 5).map(|x| x*10).next()` reproducer.

## Smart-pointer receivers calling protocol methods

### Auto-deref cascade at method-resolution entry

`infer_method_call_inner_impl` walks the receiver's
`Deref.Target` chain (bounded to 8 hops) before running method
lookup. The cascade stops as soon as the current level owns the
method — so `mutex.lock()` still binds to `Mutex`, not to the
inner `T`. When an unwrap produces a `Type::DynProtocol`
(inherently unsized), the receiver is wrapped in `&dyn ...`
because dyn-protocol must live behind a reference to serve as
a valid method receiver.

The helper `type_or_dyn_has_method` structurally answers "does
this type own the method here?" without special-casing any
smart-pointer type — it queries the inherent methods table, the
protocol-impl set, and (for dyn-protocol) the protocol
declarations. No hardcoded Heap/Shared/MutexGuard list: the
stdlib's `Deref.Target` associated-type declarations drive the
cascade entirely.

### Dyn-protocol method lookup

`ProtocolChecker::lookup_all_protocol_methods` now handles
`Type::DynProtocol { bounds }` as a first-class receiver: when
no concrete impl is registered (as is always the case for a
bare dyn), method signatures are served directly from each
bound protocol's `ProtocolDecl.methods`. This mirrors how
`(&dyn Protocol).method(...)` has always dispatched; the
dyn-protocol type is now a first-class citizen in the lookup
path.

### Diagnostic fallback

Direct `Heap<dyn P>.method()` dispatch is fully wired through
the cascade + post-cascade resolution (below). The residual
`MethodNotFound` hint remains as a safety net: when an upstream
condition prevents the cascade from propagating on a specific
call site, the user gets a pointer to the explicit-deref
workaround rather than a silent "no method named …":

```
error<E400>: no method named `start_span` found for type
             `Heap<dyn Tracer>`
  help: try `(&*receiver).start_span(...)` to call `start_span`
        on `dyn Tracer` directly — the auto-deref cascade should
        have reached it but did not on this call site
```

Under normal conditions this diagnostic no longer fires for
`Heap<dyn P>` / `Shared<dyn P>`; its presence in output
indicates a bug in the cascade and should be filed.

### Post-cascade dyn-protocol resolution

The cascade lands on `&dyn P` for `Heap<dyn P>` /
`Shared<dyn P>`, but the **early** DynProtocol branch (which
matches bare `DynProtocol` receivers) runs before the cascade,
so wrapped forms would otherwise miss it. A **post-cascade**
resolution mirrors the early branch:

1. Peel one reference layer (`&T`, `&checked T`, `&unsafe T`,
   `Ownership<T>`) off `recv_ty`.
2. If the peeled type is `Type::DynProtocol { bounds, .. }`,
   iterate `bounds` and serve the method from
   `protocol_checker.get_method_type(protocol_name, method)`.
3. Type-check arguments and return the protocol's method type.

Combined with the cascade, this closes the full chain:

```
Heap<dyn Tracer>       (receiver)
  ↓ Deref.Target       (stdlib protocol)
dyn Tracer             (unsized — cascade wraps)
  ↓ wrap in &
&dyn Tracer            (cascade exit)
  ↓ peel reference
dyn Tracer             (post-cascade)
  ↓ protocol_checker
Tracer.start_span      ✔ resolved
```

`type_or_dyn_has_method` likewise peels one reference layer so
the cascade's halt-condition agrees with the post-cascade
resolver: if `&dyn P` already owns the method, the cascade
stops rather than fruitlessly walking further targets.

Regression coverage:
`vcs/specs/L1-core/types/dynamic/heap_dyn_dispatch.vr` covers
all three forms — `Heap<dyn P>`, `Shared<dyn P>`, and direct
`&dyn P`.
