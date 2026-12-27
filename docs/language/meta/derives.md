---
sidebar_position: 7
title: Derived protocol implementations
description: Generate checked Clone, equality, hashing, ordering, default, and typed database row implementations from the fields of a Verum type.
---

# Derived protocol implementations

Use `@derive` when the behaviour of a type follows directly from its stored
fields. The compiler generates ordinary `implement` blocks that pass through
the regular type checker, so generic callers can require those protocol bounds
in their signatures.

| Attribute | Target | Behaviour |
| --- | --- | --- |
| `@derive(Clone)` | Nominal record or sum type | Reconstructs the record or active variant from its fields. |
| `@clone(copy)` | Named field of a type deriving `Clone` | Copies the stored value directly. Requires `Copy` on its carrier and preserves the field's declared refinement. |
| `@derive(PartialEq)` | Nominal record or sum type | Compares corresponding fields through their declared equality operation. Different variants compare unequal. |
| `@derive(Eq)` | Nominal record or sum type | Generates structural comparison and requires reflexive equality (`Eq`) for its components. |
| `@derive(Hash)` | Nominal record or sum type | Hashes fields in declaration order. A sum type also hashes the discriminator of its active variant. |
| `@derive(Ord)` | Non-empty project record | Generates lexicographic comparison in declaration order. The standard library supplies `PartialOrd` via its blanket implementation for `Ord`. |
| `@derive(Default)` | Non-empty project record | Constructs the record by calling each field type's `Default.default()`. |
| `@derive(TypedRow)` / `@derive(MysqlTypedRow)` | Database row record | Generates typed SQL row decoding implementations for PostgreSQL/SQLite or MySQL result rows. |

## Quick Start {#quick-start}

Derive `Clone`, `PartialEq`, and `Eq` on a generic record, combine `@clone(copy)`
with a refined field, and pass the record to a generic caller constrained by
`T: Clone`:

```verum
@derive(Clone, PartialEq, Eq)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}

fn main() {
    let original = Sample { sequence: 1, value: "ready" };
    let copied = copy_sample(&original);
    assert(original == copied);
    assert_eq(copied.sequence, 1);
    print(f"derives ok: seq={copied.sequence}");
}
```

## Clone {#clone}

The generated method borrows the source. For each ordinary field it calls the
`Clone` implementation of the exact stored type. A custom implementation can
allocate, share storage, or compute a new value; the container inherits those
choices. A sum type preserves its discriminator and visits only the payload of
the selected variant.

A named field can explicitly request an exact value copy with `@clone(copy)`.
The field's carrier must implement `Copy`. For a refined field the compiler
reads the original value at its full declared type, preserving its predicate.
Calling an arbitrary carrier's `clone` would give no such guarantee.

In `Sample<T>` above, `sequence` is copied unchanged and `value` uses its own
`Clone` implementation. A caller with `Sample<T>` must supply evidence for
`T: Clone`. Giving a type an inherent method named `clone` supplies only that
method; protocol bounds require a protocol implementation.

Use a manual `implement Clone for T` when copying depends on an invariant
across fields, or when a field requires a domain-specific operation to preserve
its invariant. The implementation must construct a complete value. See the
[value-copy contract](/docs/language/memory-model#copy-depth) for assignment
and owned-storage semantics.

## Equality and hashing {#equality-and-hashing}

Use `PartialEq` for a relation that admits non-reflexive values (such as
floating-point `NaN`). Choose `Eq` only when every stored component supports
reflexive equality.

```verum
@derive(PartialEq, Eq, Hash)
type EndpointKey is {
    host: Text,
    port: Int,
};
```

When defining equality or hashing manually for a key, ensure that equal keys
feed identical data to the hasher (`a == b` implies identical hash inputs). For
a derived sum type, the active variant discriminant contributes to both equality
and hashing, so distinct variants never collide by accident.

## Ordering and defaults {#ordering-and-defaults}

In project builds, the compiler generates `Ord` and `Default` for non-empty
records:

- Derived `Ord` chains `self.<field>.cmp(&other.<field>)` with `Ordering.then`
  in declaration order. Because field order defines the sort priority, place the
  most significant comparison key first. The standard library supplies
  `PartialOrd` via its blanket implementation `implement<T: Ord> PartialOrd for T`.
- Derived `Default` constructs the record by calling `<FieldType>.default()`
  for each field.

```verum
@derive(PartialEq, Eq, Ord, Default)
type PriorityItem is {
    rank: Int,
    label: Text,
};
```

## Choosing between derived and manual implementations {#choosing-derived-vs-manual}

| Situation | Recommended approach |
| --- | --- |
| Every field participates equally in cloning, equality, hashing, or ordering | Use `@derive(...)` to avoid boilerplate and stay in sync as fields change. |
| A type caches derived metadata (such as a precomputed hash or timestamp) that should not affect equality | Write manual `implement PartialEq`, `Eq`, and `Hash` so cached fields are excluded consistently. |
| A record has a cross-field refinement or custom canonical default (such as a non-zero capacity or port) | Write manual `implement Default` so the default satisfies every invariant. |
| A type needs human-readable or diagnostic formatting (`Display`, `Debug`) or wire serialization | Write explicit `implement Display` / `implement Debug` blocks rather than relying on `@derive`. |

## Unsupported derives {#unsupported-derives}

An unapplied `@derive(...)` request in project source produces warning `W0507`.
This includes user-defined derive names and protocols without an ordinary
source generator (such as `Copy`, `Debug`, `Display`, `Serialize`,
`Deserialize`, or `Builder`). Supply an explicit `implement Proto for T` block
for those protocols. See the
[attribute registry](/docs/reference/attribute-registry#derive) for the
complete derive table.

## See also {#see-also}

- [Protocols](/docs/language/protocols) — writing manual protocol implementations and blanket impls.
- [Memory model and copy depth](/docs/language/memory-model#copy-depth) — assignment and owned-storage value-copy rules.
- [Attribute registry](/docs/reference/attribute-registry#derive) — full compiler reference for `@derive` and `@clone(copy)`.
