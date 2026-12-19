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

## Clone

The generated method borrows the source. For each ordinary field it calls the
`Clone` implementation of the exact stored type. A custom implementation can
allocate, share storage, or compute a new value; the container inherits those
choices. A sum type preserves its discriminator and visits only the payload of
the selected variant.

A named field can explicitly request an exact value copy with `@clone(copy)`.
The field's carrier must implement `Copy`. For a refined field the compiler
reads the original value at its full declared type, preserving its predicate.
Calling an arbitrary carrier's `clone` would give no such guarantee.

```verum
@derive(Clone)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}
```

Here `sequence` is copied unchanged and `value` uses its own `Clone`
implementation. A caller with `Sample<T>` must supply evidence for `T: Clone`.
Giving a type an inherent method named `clone` supplies only that method;
protocol bounds require a protocol implementation.

Use a manual `implement Clone for T` when copying depends on an invariant
across fields, or when a field requires a domain-specific operation to preserve
its invariant. The implementation must construct a complete value. See the
[value-copy contract](/docs/language/memory-model#copy-depth) for assignment
and owned-storage semantics.

## Equality and hashing

Use `PartialEq` for a relation that admits non-reflexive values (such as
floating-point `NaN`). Choose `Eq` only when every stored component supports
reflexive equality.

When defining equality or hashing manually for a key, ensure that equal keys
feed identical data to the hasher. For a derived sum type, the active variant
discriminant contributes to both equality and hashing.

## Ordering and defaults

In project builds, the compiler generates `Ord` and `Default` for non-empty
records:

- Derived `Ord` chains `self.<field>.cmp(&other.<field>)` with `Ordering.then`
  in declaration order. The standard library supplies `PartialOrd` via its
  blanket implementation `implement<T: Ord> PartialOrd for T`.
- Derived `Default` constructs the record by calling `<FieldType>.default()`
  for each field.

## Unsupported derives

An unapplied `@derive(...)` request in project source produces warning `W0507`.
This includes user-defined derive names and protocols without an ordinary
source generator (such as `Copy`, `Debug`, `Display`, `Serialize`,
`Deserialize`, or `Builder`). Supply an explicit `implement Proto for T` block
for those protocols. See the
[attribute registry](/docs/reference/attribute-registry#derive) for the
complete derive table.
