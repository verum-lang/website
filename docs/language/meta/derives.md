---
sidebar_position: 7
title: Derived protocol implementations
description: Generate checked Clone, equality, and hashing implementations from the fields of a Verum type.
---

# Derived protocol implementations

Use `@derive` when the behaviour of a type follows from its stored fields. The compiler generates ordinary protocol implementations. A generic caller can require those implementations in its signature.

| Attribute | Behaviour |
| --- | --- |
| `@derive(Clone)` | Reconstructs the record or active variant from its fields. |
| `@derive(PartialEq)` | Compares corresponding fields through their declared equality operation. Different variants compare unequal. |
| `@derive(Eq)` | Generates the structural comparison and requires reflexive equality for its components. |
| `@derive(Hash)` | Hashes fields in declaration order. A sum type also hashes the discriminator of its active variant. |

## Clone

The generated method borrows the source. For each ordinary field it calls the `Clone` implementation of the exact stored type. A custom implementation can allocate, share storage, or compute a new value. The container inherits those choices. A sum type preserves its discriminator and visits only the payload of the selected variant.

A named field can explicitly request an exact value copy with `@clone(copy)`. The field's carrier must implement `Copy`. For a refined field the compiler reads the original value at its full declared type, preserving its predicate. Calling an arbitrary carrier's `clone` would give no such guarantee.

```verum
@derive(Clone)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}
```

Here the sequence is copied unchanged and the payload uses its own `Clone` implementation. A caller with `Sample<T>` must supply evidence for `T: Clone`. Giving a type an inherent method named `clone` supplies only that method. Protocol bounds require a protocol implementation.

Use a manual `implement Clone` when copying depends on a relationship between fields, or a field needs a domain-specific operation to preserve its invariant. The implementation must construct a complete value. The [value-copy contract](/docs/language/memory-model#copy-depth) describes assignment and the treatment of owned storage and references.

## Equality and hashing

Use `PartialEq` for a relation that admits non-reflexive values. Choose `Eq` only when every stored component supports reflexive equality. A record containing a floating-point field, for example, cannot acquire a proof of reflexivity from its record shape.

When defining equality or hashing manually for a key, ensure that two equal keys feed equivalent data to the hasher. For a derived sum, the active variant contributes to both equality and hashing.

## Ordering and defaults

The project compiler can generate `Ord` and `Default` for non-empty records. Derived ordering compares fields lexicographically in declaration order. Derived defaults call each field type's default constructor. The standard library supplies `PartialOrd` for types that implement `Ord`.

## Unsupported derives

An unapplied project derive produces `W0507`. This includes requests for user-defined derives and for generated serialization, display or builders. Supply the required protocol implementation explicitly. The [attribute reference](/docs/reference/attribute-registry#derive) lists the available forms.
