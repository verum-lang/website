---
sidebar_position: 28
title: Capability Types
description: Type-safe capability attenuation with T with [Read, Write, ...].
---

# Capability Types

Verum has two complementary dependency-injection mechanisms:

- **Contexts** (`using [Database, Logger]`) — *which* resources a
  function needs.
- **Capabilities** (`Database with [Read]`) — *what* a function is
  allowed to do with a resource it already has.

Capability types narrow a type's effective API at the type level,
before any call site. A `Database with [Read]` **cannot** call
`.write(...)` — not because of a runtime check, but because the method
resolution refuses to find the symbol.

## Quick start {#quick-start}

Express an explicit capability boundary today using `context`, `using [...]`, and `provide`:

```verum
/// Explicit context capability boundary using `context`, `using [...]`, and `provide`.
context ReadStore {
    fn get_flag(&self, key: &Text) -> Bool;
}

type StaticFlags is { enabled: Bool };

implement StaticFlags {
    fn get_flag(&self, _key: &Text) -> Bool { self.enabled }
}

fn is_feature_on(name: &Text) -> Bool using [ReadStore] {
    ReadStore.get_flag(name)
}

fn main() {
    provide ReadStore = StaticFlags { enabled: true };
    let key = "fast_path";
    assert(is_feature_on(&key));
    print("capability-types explicit context check: enabled");
}
```

## Three capability layers compared {#three-capability-layers-compared}

| Mechanism | Syntax / Module | Enforced when | What it controls |
|---|---|---|---|
| **Context System (DI)** | `using [Database, Logger]` + `provide` | Compile-time wiring + task-local lookup | *Which* service dependencies a function can reach |
| **Capability types** | `Database with [Read]` | Compile-time method resolution (0 ns) | *Which operations* are visible on a handle already in scope (attenuation only) |
| **CBGR `epoch_caps` & `PermissionRouter`** | `ThinRef` capability bits / `core.security.permission` | Runtime memory/OS boundary check | Pointer read/write/delegate rights and host OS resource policy |

## Syntax

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

Example:

```verum
fn stats(db: Database with [Read]) -> Stats {
    // db.query(...) works (Read capability provides .query)
    // db.write(...) is rejected at type check
}
```

## The built-in capability vocabulary

From the grammar:

```
Read | Write | ReadWrite | Admin | Transaction
Network | FileSystem | Query | Execute
Logging | Metrics | Config | Cache | Auth
```

Any `identifier` can serve as a custom capability, so user code is not
restricted to the built-in list — the built-ins are merely the
compiler-known conventions that the standard library uses.

## Subtyping

A capability type with a **superset** of capabilities is a subtype of
one with fewer:

```
T with [A, B, C]  <:  T with [A, B]  <:  T with [A]
```

Capability lists must contain at least one capability — an empty `T with []` is rejected by the parser with `error<E076>` (use plain `T` when no capability qualifier is needed).

This is the basis of **automatic attenuation** at call sites. You never
write a conversion — the compiler checks that whatever capabilities the
callee demands are a subset of those the caller supplies.

```verum
fn audit(db: Database with [Read, Write, Admin])
    using [AuditLog]
{
    log_stats(db);      // calls fn log_stats(db: Database with [Read])
    migrate(db);        // calls fn migrate(db: Database with [Read, Write])
    purge_deleted(db);  // calls fn purge(db: Database with [Admin])
}
```

All three inner calls receive a subtype of what they demand.

## Composition via union

A single capability item can be a **union** with `|`, meaning "any of
these capabilities suffices":

```verum
fn log_access(resource: Resource with [Read | Execute]) { ... }
```

`Read | Execute` is a single capability slot satisfied by either. Union
in a capability list is distinct from listing two separate
capabilities:

```verum
[Read | Execute]       // one slot, one of the two required
[Read, Execute]        // two slots, both required
```

:::caution{title="The union form does not compile yet"}

The comma form is implemented; the union form is not. `Resource with
[Read, Execute]` parses, `Resource with [Read | Execute]` reports
`unclosed delimiter ']'` — the parser reads one identifier per
capability slot and stops at the `|`. The alternation is in the grammar
(`capability_or_expr`), so this is a gap in the parser, not a decision
against the feature.
Write the requirement as a comma list, or as two overloads, until it
lands.

:::

## Declaring refined types

Use `type` to name a particular attenuation:

```verum
type DatabaseFull     is Database with [Read, Write, Admin];
type DatabaseReadOnly is Database with [Read];
type DatabaseTxScope  is Database with [Read, Write, Transaction];
```

:::note{title="The attenuation is enforced, and the name is a plain identifier"}
`with [...]` is real and ENFORCED — a call to a
method the attenuation drops is refused:

    fn f(x: FileRead) -> Unit { x.write_all("x") }
      -> error<E306>: capability violation: method `write_all` on
                     `File` requires `WriteOnly` capability

A grouped, dotted declaration name — `type File.Read is ...` — is not
available: `type_def` takes a plain `identifier`, not a path
(`grammar/verum.ebnf`), and the parser agrees, reporting `error<E044>:
expected `is` keyword in type definition`. Prefix instead of grouping —
`FileRead`, `DatabaseReadOnly`, `DbAdmin` — which is what `core/` and
`core-tests/` already write.
:::

The prefix is a naming convention only; it has no runtime meaning. What
carries the meaning is the capability list.

A function boundary can then speak in the narrow name:

```verum
public fn rates(db: DatabaseReadOnly) -> List<Rate> {
    db.query("SELECT ...").rows()
}

public fn migrate(db: &mut DatabaseFull)
    using [MigrationLog]
{
    with_transaction(db, |c| {
        c.execute(&"ALTER TABLE ...")?;
        Result.Ok(())
    })?;
}
```

## Interaction with the context system

Contexts (`using [...]`) and capability-attenuated types (`T with [...]`) compose orthogonally: request the context in `using [...]` (optionally transforming it through a context method such as `Database.readonly()`), and pass capability-qualified values across typed parameters:

```verum
fn page(
    req: Request,
    db: Database with [Read],
) -> Response
    using [Logger, Analytics if cfg.feature_flag]
{
    // Logger and conditional Analytics injected via `using` (DI)
    // `db` is narrowed at the type level via `with [Read]`
}
```

Note that `with [...]` is a type-expression qualifier and does not parse directly inside a `using [...]` clause; narrow injected contexts either through a transformed context method (e.g. `using [Database.readonly()]`) or by passing a capability-qualified type parameter.

## Stdlib protocols that respect capabilities

Protocols in the standard library are generic over their capability
demand. The common pattern:

```verum
type Query is protocol {
    fn run<D: Database with [Read]>(&self, db: D) -> Rows;
};

type Mutation is protocol {
    fn apply<D: Database with [Write]>(&self, db: D) -> RowsAffected;
};
```

A `Mutation` cannot accept a `DatabaseReadOnly` — the protocol bound
forbids it.

## Capability checks at boundaries {#capability-assertion-at-call-sites}

Inside normal Verum code, capability checking is purely static — function
parameter types (`db: Database with [Read, Write]`) enforce attenuation at
compile time without any runtime macro or cast.

At untyped boundaries (such as FFI handles or external descriptors), wrap the
boundary in a checked constructor that validates permissions and returns a
`Result` carrying the narrowed capability type:

```verum
type CapabilityError is
    | MissingPermission(Text);

type RawHandle is {
    can_read:  Bool,
    can_write: Bool,
};

fn from_ffi(raw: RawHandle) -> Result<Database with [Read, Write], CapabilityError> {
    if !raw.can_read || !raw.can_write {
        return Result.Err(CapabilityError.MissingPermission("Read, Write"));
    }
    Result.Ok(Database.from_raw(raw))
}
```

Once constructed, the static subtype relation carries the capability set
through every downstream call automatically.

## Relationship with `&T`, `&mut T`, and tiers

Capability attenuation is independent of reference tiers. You can
freely combine them:

```verum
fn read_rows(db: &(Database with [Read])) -> List<Row> { ... }
fn cb_tx(db: &checked mut (Database with [Read, Write, Transaction])) { ... }
```

When the capability list is on a reference target, parenthesise:
`&(T with [R])`. The unparenthesised form `&T with [R]` parses as
"reference to T, then extend with [R]" — two different syntactic
positions, same net effect, but explicit parentheses are preferred.

## Examples

### Read-only file handle

```verum
type FileRead is File with [Read];

fn count_lines(f: FileRead) -> Int {
    f.lines().count()
    // f.write(...) is a type error here.
}
```

### Admin-only migration

```verum
type DbAdmin is Database with [Read, Write, Admin];

public fn migrate_v3(db: DbAdmin) using [Logger] {
    db.write("CREATE TABLE ...");
    db.write("ALTER ROLE ...");
}
```

A non-admin caller **cannot even name the function's argument type**
without having `[Read, Write, Admin]` in scope; capability types
surface privilege failures at the function boundary.

### Minimal auth-safe logger

```verum
type LoggerNoAuth is Logger with [Logging];
// Logger is presumed to potentially carry [Logging, Metrics, Config, Auth]

fn fire_and_forget(msg: Text, log: LoggerNoAuth) {
    log.info(msg);
    // log.auth_token() is a type error
}
```

## Grammar

```ebnf
capability_type     = path_type , 'with' , capability_list ;
capability_list     = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item     = capability_name | capability_or_expr ;
capability_or_expr  = capability_name , '|' , capability_name
                    , { '|' , capability_name } ;
capability_name     = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                    | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                    | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                    | identifier ;
```

## See also

- **[Context System](/docs/language/context-system)** — `using [...]`, DI.
- **[References](/docs/language/references)** — three-tier references.
- **[Types](/docs/language/types)** — where capability types fit in the type grammar.
- **[`stdlib/security`](/docs/stdlib/security)** — capability-aware primitives.
