---
title: When to use &checked T vs &T vs &unsafe T
description: Three reference tiers, one decision.
---

# Reference tiers — a decision flowchart

**In order, ask yourself:**

### 1. Do I care about the 1.2–1.7 ns per deref?

- **No** → use `&T`. Default for 90%+ of code.
- **Yes** → continue.

### 2. Can the compiler prove the reference never outlives its target?

- **Yes, automatically** — escape analysis promotes `&T` to `&checked T`.
  Cost: 0 ns. You don't have to do anything.
- **Yes, but I want to guarantee it** — ask for `&checked T`
  explicitly. If escape analysis cannot prove non-escape, the compiler
  refuses promotion instead of silently falling back to a runtime check.
- **No, and I'm willing to prove it myself** → `&unsafe T`.

### 3. Otherwise

`&T`. At **1.2–1.7 ns** (well within the 15 ns target), the check is
invisible in almost all code.

## Quick Start {#quick-start}

Use default `&T` references for ordinary APIs and explicit `&checked T` where
you want zero-overhead compile-time escape verification:

```verum
type Rect2D is { width: Float, height: Float };

fn area(r: &Rect2D) -> Float {
    r.width * r.height
}

fn dot3(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn main() {
    let rect = Rect2D { width: 4.0, height: 5.0 };
    assert_eq(area(&rect), 20.0);

    let u = [1.0, 2.0, 3.0];
    let v = [4.0, 5.0, 6.0];
    assert_eq(dot3(&checked u, &checked v), 32.0);
    print(f"references ok: area={area(&rect)}");
}
```

## Three-tier comparison {#three-tier-comparison}

| Tier | Syntax | Per-deref cost | Safety authority | Typical triggers / use cases |
|---|---|---|---|---|
| **Tier 0** | `&T` / `&mut T` | ~1.2–1.7 ns (target &lt; 15 ns) | Runtime CBGR generation + epoch check | Default for 90%+ of code; references stored in collections, returned, or crossing opaque boundaries |
| **Tier 1** | `&checked T` / `&checked mut T` | 0 ns | Compile-time escape analysis | Hot inner loops and numeric kernels where you want a compile error if a borrow accidentally escapes |
| **Tier 2** | `&unsafe T` / `&unsafe mut T` | 0 ns | Caller-documented `// SAFETY:` proof | FFI boundaries, custom allocators in `core.mem`, and verified lock-free data structures |

---

## Default case

```verum
fn area(r: &Rectangle) -> Float {
    r.width * r.height                // CBGR-checked deref
}
```

95% of the time this is what you want. Escape analysis typically
eliminates the check during AOT.

---

## Explicit `&checked T`

```verum
fn dot_product(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
```

Use `&checked T` when:

- The function is on a performance-critical path (profile confirms).
- You want the compiler to refuse code that would require runtime checks.
- The caller naturally holds a reference for the duration of the call
  (stack-local, no storage in between).

When escape analysis cannot establish that a `&checked T` reference
stays within its target's lifetime — for example, if it is stored into a
mutable field, escapes scope, or crosses an opaque boundary — the
compiler refuses promotion. Keep `&T` for those sites, restructure the
code to avoid escaping the borrow, or use `&unsafe T` with an explicit
safety argument. See [tooling → LSP](/docs/tooling/lsp#diagnostics) for
how compiler diagnostics are presented.

---

## `&unsafe T`

```verum
unsafe fn memcpy_like(dst: &unsafe mut [Byte], src: &unsafe [Byte]) {
    // SAFETY: callers guarantee dst.len() >= src.len() and the
    // regions do not overlap.
    for i in 0..src.len() {
        unsafe { dst[i] = src[i]; }
    }
}
```

Use `&unsafe T` when:

- Writing FFI wrappers — pointers come from C code.
- Implementing primitives in `core.mem`.
- You need zero cost AND the compiler cannot prove safety AND you can
  articulate why it's safe in a comment.

Every `&unsafe T` use must be justified. Convention:

```verum
// SAFETY: <the invariant you rely on, and how it's ensured>.
let out: &unsafe T = ...;
```

---

## Promotion inspection

```bash
verum analyze --escape
```

```text
  -> Promotion Opportunities:

  -> process (main.vr)
    39 of 42 refs promoted to &checked T (0ns)
    Promotion rate: 92.9%

  ! References Kept at Tier 0 (~1.5ns CBGR):

  ! vec_sum (main.vr)
    44 ref(s) at Tier 0
      - Escapes scope: 12
      - Stored to mutable field: 32

  Summary:
    Functions analyzed: 3
    Total references:   114
    Tier 1 (0ns):       65 (57.0%)
    Tier 0 (~1.5ns):    47
    Tier 2 (unsafe):    2
```

- **Tier 0** = `&T` with a runtime CBGR check.
- **Tier 1** = `&checked T` (explicit or automatically promoted).
- **Tier 2** = `&unsafe T`.

A low promotion rate on a hot function means the compiler had to keep
the check. Investigate — common reasons reported by `--escape` include:

- The reference escapes scope or is stored to a mutable field.
- It crosses an async/await or exception-handling boundary.
- It is passed to an external function or opaque boundary (closures,
  protocol objects).
- Allocation does not dominate all uses or confidence falls below the
  promotion threshold.

---

## Idioms

### Short-lived borrow in a loop

```verum
for item in &items {       // &item is &Item, promoted
    process(item);
}
```

Almost always a zero-cost `&checked`.

### Stored reference → own it instead

```verum
// Parses, but the `'a` is discarded — it promises nothing
type Cache<'a> is { data: &'a Map<Key, Value> };

// Say what you mean: the record owns a counted handle
type Cache is { data: Shared<Map<Key, Value>> };
```

`Shared<T>` stores a reference-counted heap handle; `&T` carries a
16-byte `ThinRef` (pointer + generation + epoch/caps) or 32-byte
`FatRef`. For long-lived records, owning a `Shared<T>` expresses the
ownership boundary cleanly and avoids keeping references at Tier 0.

### Chained methods

```verum
user.address.city.name       // each `.` deref is 1.2–1.7 ns unless promoted
```

The optimiser typically collapses adjacent CBGR checks into one
validation at the head of the chain.

---

## See also

- **[Language → CBGR](/docs/language/cbgr)** — how the check works.
- **[Architecture → CBGR internals](/docs/architecture/cbgr-internals)**
  — data structures, escape analysis, promotion algorithm.
- **[Performance](/docs/guides/performance)** — when even 1.2–1.7 ns matters.
