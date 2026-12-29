---
sidebar_position: 12
title: labels — runtime classification tags
description: Label values, explicit flow comparisons, and the Labeled wrapper API.
status: partial
status_detail: "Ring 5 (domain). core-tests/security/labels passes under the interpreter covering Label variants, Labeled construction, flows_to ordering, and join; native AOT parity is tracked separately."
---

# `core.security.labels` — runtime classification tags

**Ring 5 (`domain`) — Runtime information-flow classification tags**

`core.security.labels` pairs values with classification tags and provides
functions for comparing and combining those tags. A label is a runtime
value: `Labeled<Text>` carrying `Secret` and `Labeled<Text>` carrying
`Public` have the same type. The wrapper does not automatically prevent
information from reaching a log, response, or other output.

## Quick start {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
}
```

### API summary {#api-summary}

| Symbol | Signature | Role |
|---|---|---|
| `labeled` | `fn<T>(label: Label, value: T) -> Labeled<T>` | Attach a runtime classification tag (`public label`, `public value`) |
| `flows_to` | `fn(lo: Label, hi: Label) -> Bool` | Check canonical ordering (`Public <= Internal <= Secret <= TopSecret`) or identical `Custom { name }` |
| `join` | `fn(a: Label, b: Label) -> Label` | Least upper bound on canonical labels (incomparable custom labels fall back to `TopSecret`) |
| `combine` | `fn<T, U>(a: Labeled<T>, b: Labeled<U>, op: fn(T, U) -> T) -> Labeled<T>` | Apply `op` to payloads and tag the result with `join(a.label, b.label)` |

## Labels and ordering

```verum
mount core.security.labels.{
    Label, Labeled, labeled, flows_to, join, combine,
};

public type Label is
    | Public
    | Internal
    | Secret
    | TopSecret
    | Custom { public name: Text };
```

`Label` implements `PartialEq`, `Eq`, `Clone`, `Display`, and `Debug`.
`flows_to(lo, hi)` returns a `Bool` according to this canonical ordering:

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

The function compares tags; the caller decides how to use its answer.
For example, the comparison from `Secret` to `Public` returns `false`,
while the reverse comparison returns `true`.

A custom label flows only to a custom label with the same name. It does
not flow to or from any canonical label, including `Public` and `TopSecret`.
The module has no API for declaring additional ordering relationships.
If your application needs a different ordering, it must implement and
apply that policy separately.

## The `Labeled<T>` wrapper

`Labeled<T>` exposes two public fields: `public label: Label` and
`public value: T` (and `Label.Custom` exposes `public name: Text`).
Use the `labeled` factory to construct tagged values and `combine` to
propagate labels across binary operations; external code can inspect
`x.label` and `x.value` directly where appropriate:

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` attaches the supplied tag without validating how the value was
obtained. `combine` calls `op` with the two raw values, then returns its
result with the tags combined by `join`. The callback returns `T`, so
`combine` is not a general conversion from `Labeled<T>` to `Labeled<U>`.

The callback is an ordinary function. Label propagation does not
restrict its side effects or prevent it from exposing its arguments.
Review callback behavior and output operations wherever confidentiality
matters; runtime labels carry explicit classification metadata rather
than compile-time information-flow confinement.

## Comparing and combining tags

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| Inputs | `join` result |
|---|---|
| Two canonical labels | The higher label in the canonical ordering |
| Custom labels with the same name | That custom label |
| Different custom labels, or a custom and a canonical label | `TopSecret` |

For canonical labels, `join` computes the least upper bound. The
`TopSecret` fallback for incomparable custom labels is only a return
value: `flows_to` still rejects a flow from a custom label to
`TopSecret`. Do not treat this fallback as proof that both inputs may
flow to the result under a custom policy.

## Using labels in an application

Use `Label` and `flows_to` for explicit classification decisions where
your application has the relevant tags. Check the result before the
operation whose policy you want to enforce; the module does not ship
built-in checked logging or serialization adapters, so policy enforcement
remains explicit at the call site.

```verum
mount core.security.labels.{Label, Labeled, labeled, flows_to, join, combine};

fn main() {
    assert(flows_to(Label.Public, Label.Secret));
    assert(!flows_to(Label.Secret, Label.Public));

    let a: Labeled<Int> = labeled(Label.Internal, 10);
    let b: Labeled<Int> = labeled(Label.Secret, 20);
    let _sum: Labeled<Int> = combine(a, b, |x, y| x + y);

    let combined_tag = join(Label.Internal, Label.Secret);
    assert(flows_to(combined_tag, Label.TopSecret));
    print("labels: ok");
}
```

Keep secrets out of logs and public responses through the application
code that produces those outputs. Creating a `Labeled<T>` does not make
the logger track its tag, and an ordinary `Text` does not become a
statically restricted type because it passed through this wrapper.

The module provides no `declassify(Labeled<T>)` operation, automatic
label-downgrade audit, or `verum analyze --label-lattice` command.
Compiler classification annotations are a separate mechanism; a
runtime `Label` field does not configure them. See
[capability limitations](/docs/stdlib/security/capabilities) before
relying on annotations to authorize an operation.

## Source and related guidance

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — declarations and implementations of the functions above.
- [Security guide](/docs/guides/security) — application security practices.
- [Regions](/docs/stdlib/security/regions) — memory-region APIs and limitations.
