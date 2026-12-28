---
sidebar_position: 22
title: Quantitative Types (Atkey QTT)
description: "Verum documentation: Quantitative Types (Atkey QTT)."
---

# Quantitative Types — Atkey QTT in Verum

> Every binder in Verum can declare a **quantity** `q ∈ {0, 1, ω}`
> controlling how many times its body may use the bound variable.
> The three levels — *erased* (0), *linear* (1), *unrestricted* (ω) —
> give one type system that subsumes phantom indices, capability
> tracking, file-handle linearity, and zero-cost ghost state.


---

## Quick start {#quick-start}

Model single-consumption resource ownership by moving a value into a consuming function that returns a fresh receipt:

```verum
/// Linear-style single-consumption token: consuming `Ticket` yields a receipt once.
type Ticket is { id: Int };
type Receipt is { ticket_id: Int };

fn redeem(ticket: Ticket) -> Receipt {
    Receipt { ticket_id: ticket.id }
}

fn main() {
    let t = Ticket { id: 701 };
    let r = redeem(t);
    assert_eq(r.ticket_id, 701);
    print(f"quantitative token redeemed: receipt #{r.ticket_id}");
}
```

## 1. The three quantities

Atkey 2018 / McBride 2016 Quantitative Type Theory partitions
binders into three **resource classes**:

| Quantity | Surface | Use count | Runtime presence | Use case |
|---|:-:|:-:|:-:|---|
| `Zero` | `@quantity(0)` | exactly 0 | erased | phantom indices, ghost state, spec-only parameters |
| `One` | `@quantity(1)` | exactly 1 | runtime-present | file handles, mutexes, capabilities, transactions |
| `Many` | `@quantity(omega)` | any (≥0) | runtime-present | standard functional-programming default |

Verum's kernel default is `Many` — without an explicit quantity
annotation a binder is unrestricted, so all existing code keeps
working. Quantity is *opt-in*; users who don't need linearity pay
zero ergonomic tax.

---

## 2. Surface forms

### 2.1 `@quantity(...)` typed attribute

The canonical form is the `@quantity(...)` attribute, attached
before a parameter:

```verum
public fn consume_handle(@quantity(1) handle: FileHandle) -> Result<Bytes, IoError>;
public fn fixed_width(@quantity(0) width: Int, value: Int) -> List<Int>;
public fn read_freely(@quantity(omega) x: Int) -> Int;
```

Three surface shapes accepted by the `@quantity` attribute parser:

| Form | Example | Lowering |
|---|---|---|
| Integer literal | `@quantity(0)` / `@quantity(1)` | `Quantity.Zero` / `Quantity.One` |
| Path identifier | `@quantity(omega)`, `@quantity(linear)`, `@quantity(erased)` | parsed via `Quantity.parse` |
| String literal | `@quantity("omega")` | parsed via `Quantity.parse` |

Aliases recognised by `Quantity.parse`:

| Spelling | Resolves to |
|---|---|
| `0`, `Zero`, `zero`, `erased` | `Quantity.Zero` |
| `1`, `One`, `one`, `linear` | `Quantity.One` |
| `omega`, `ω`, `Many`, `many`, `unrestricted` | `Quantity.Many` |

Unknown spellings (`@quantity(2)`, `@quantity(affine)`,
`@quantity(infinity)`) are **rejected** by `QuantityAttr::from_attribute`
(returning `Maybe.None`) rather than silently coerced to another quantity.

### 2.2 Reject paths

| Input | Outcome |
|---|---|
| `@quantity(2)` | rejected — `2` not in `{0, 1, omega}` |
| `@quantity(affine)` | rejected — `affine` is a *type-level* modifier (see §6) but not a binder quantity in Atkey QTT |
| `@quantity` (no args) | rejected — missing required argument |
| `@quantity(0, 1)` | rejected — exactly one argument required |
| `@inline(0)` | inert — `from_attribute` returns `Maybe.None` because the attribute name is not `quantity` |

Every rejection path above is covered by parser-test fixtures in the
compiler's attribute-handling test suite, so adding a new alias
(or accepting a new shape) requires both a code change and a
companion test.

---

## 3. Worked examples

### 3.1 File-handle linearity (q=1)

```verum
public fn consume_file(@quantity(1) f: FileHandle) -> Bytes {
    let bytes = read_all(f);   // f used exactly once — VALID
    bytes
}

// Flagged by the QTT usage checker (`ViolationKind::OverUse`):
public fn double_use(@quantity(1) f: FileHandle) -> (Bytes, Bytes) {
    let a = read_all(f.clone());
    let b = read_all(f);          // OverUse — f used twice
    (a, b)
}

// Flagged by the QTT usage checker (`ViolationKind::UnderUse`):
public fn never_use(@quantity(1) f: FileHandle) -> Int {
    42                            // UnderUse — f never referenced
}
```

### 3.2 Phantom width (q=0)

```verum
public fn fixed_width<Width: meta Int>(buf: [Byte; Width]) -> Hash {
    // Width is a compile-time `meta` parameter (automatically Quantity::Zero) —
    // used in the type, erased entirely from generated code.
    sha256_of(buf)
}

// Flagged by the QTT usage checker (`ViolationKind::ErasedUsedAtRuntime`):
public fn leak_width<Width: meta Int>(buf: [Byte; Width]) -> Int {
    Width                          // ErasedUsedAtRuntime — Width has q=0
                                   // and cannot appear in a value-level
                                   // (computational) position.
}
```

### 3.3 Default (q=ω)

```verum
// Unrestricted — equivalent to no annotation at all.
public fn add_self(@quantity(omega) x: Int) -> Int { x + x }

// Default (no annotation) is also q=ω. Existing functions stay legal:
public fn id<T>(x: T) -> T { x }    // x has implicit q=ω
```

### 3.4 Mixed quantities

```verum
public fn protocol_step(
    @quantity(0) state_invariant: Int,        // erased
    @quantity(1) capability:      Capability, // linear
    @quantity(omega) message:     Message,    // unrestricted
) -> NewState {
    consume(capability);                       // linear: used once
    log(message);                              // ω: any count
    log(message);                              // (still legal)
    next(message)                              // (and again)
}
```

---

## 4. Enforcement and front-end behavior {#4-enforcement-current-behavior-and-design}

:::warning{title="Front-end registration and advisory usage checking"}

`@quantity` is registered in the parser's known-attribute table
(`crates/verum_fast_parser/src/attr_validation.rs`), so `@quantity(...)` does
not trigger an unknown-attribute warning (`W0400`). Enforcement boundaries are:

- **Target placement is unrestricted in `attr_validation.rs`.** Placing
  `@quantity(...)` on a non-parameter item is not rejected by attribute
  validation.
- **Unrecognized arguments fall back to `Quantity::Omega`.**
  `QuantityAttr::from_attribute` (`crates/verum_ast/src/attr/typed.rs`) returns
  `Maybe::None` for unknown spellings or wrong arity; when type inference calls
  `extract_quantity_from_attrs` (`crates/verum_types/src/infer/helpers.rs`),
  a parameter without a valid parsed `@quantity(...)` defaults to unrestricted
  (`Quantity::Omega`) without halting compilation.
- **Bare numeric forms do not parse.** `@0` and `@1` fail in the parser with
  `error<E013>: invalid attribute: missing attribute name after @`; use the
  `@quantity(...)` attribute form.
- **Body usage checking emits advisory warnings.** After function-body type
  inference (`crates/verum_types/src/infer/modules/function_scope.rs`), the compiler registers
  `meta` generic parameters as `Quantity::Zero` and regular parameters from
  `@quantity(...)`, walks statements and tail expressions
  (`walk_stmt_for_qtt_usage` and `qtt_walker::walk_expr`), and validates usage
  with `verum_types::qtt_usage::check_usage`. Violations (`OverUse`, `UnderUse`,
  `BranchDisagreement`, `ErasedUsedAtRuntime`) are emitted as advisory tracing
  warnings rather than hard compilation errors.
:::

Internally, `verum_types::ty::Quantity` represents `Zero`, `One`, `Omega`,
`AtMost(n)`, and `Graded(n)` alongside `Type::Quantified { inner, quantity }`.
The standalone usage tracker in `crates/verum_types/src/qtt_usage.rs` follows
McBride 2016: sequential composition sums observed runtime counts, branching
composition (`if` / `match`) takes the worst-case maximum across arms, and
`assert_branches_agree` checks that linear (`One`) bindings are consumed with
the same count on every branch.

---

## 5. Interaction with other type-system features

### 5.1 Refinement subtypes

Quantity composes with refinement subtypes orthogonally — the
quantity tracks *use count* while the refinement tracks *value
predicate*. Both can decorate the same binder:

```verum
public fn read_bounded(@quantity(1) buf: List<Byte> { self.len() <= 4096 }) -> Bytes;
```

The refinement check (`K-Refine` in `verum_kernel`) and the QTT usage walk
(`verum_types::qtt_usage`) operate on the same AST node without interaction.

### 5.2 Refinement of the linear capability

A `q=1` capability with a refinement narrows the use site even
further:

```verum
public fn debit_account(
    @quantity(1) tx: Transaction { self.state == TxState.Open },
    amount: Int,
) -> Transaction { self.state == TxState.Closed };
```

The linear discipline ensures the transaction is consumed *exactly
once* (no double-spend); the refinement ensures the state is `TxState.Open`
on entry and `TxState.Closed` on exit. Verum's combination delivers what
F\* / Liquid Haskell each do separately.

### 5.3 CBGR memory safety

Quantitative types complement CBGR at a different layer:
CBGR enforces *temporal* memory safety (no use-after-free); quantity
enforces *resource* discipline (use exactly once). A function can
take both a CBGR reference and a linear value:

```verum
public fn write_through(
    @quantity(1) handle: FileHandle,
    buf: &checked [Byte],
) -> Result<(), IoError>;
```

### 5.4 Context system

Quantity is **independent** of the `using [...]` context system.
A linear binder can come from a context-bound function call:

```verum
public fn dispense(@quantity(1) cap: SerialCap) -> Bytes
    using [Logger]
{
    log("dispensing");
    consume(cap)
}
```

The runtime context graph is entirely separate from the binder-
linearity graph.

---

## 6. Difference from `affine` / `linear` type-level modifiers

Verum has *two* linearity-related surfaces, easy to confuse:

| Surface | Layer | Granularity | What it tracks |
|---|---|---|---|
| `type affine Foo is { ... };` (or `type linear`) | type declaration | per-type | the values of type `Foo` are at-most-once / exactly-once consumable |
| `fn f(@quantity(1) x: T)` | per-binder | per-parameter | this specific binding of `x` is exactly-once |

The type-level modifier (`type affine Foo` or `type linear Foo`)
constrains the *type's destruction contract* — every value of an
affine type carries the same "at most once" rule across its
lifetime.

The binder-level quantity (`@quantity(N)` per this page) constrains
*this specific use site* — different parameters of the same
function can have different quantities even if their types are
identical.

The two surfaces are **orthogonal** — a function can take an affine-
typed argument with `q=ω` (the function uses the value freely; the
*caller* still has to satisfy the at-most-once-globally rule) or a
non-affine type with `q=1` (this specific occurrence in this
function is linear; other call sites of values of that type are not
constrained).

---

## 7. CLI workflow

```bash
verum check                          # parses @quantity(...) and runs post-inference QTT usage walk
verum verify                         # runs formal verification on contracts and refinements in the project
verum verify src/main.vr             # verifies a single .vr file
verum audit --epsilon                # @enact (Actic) is independent of quantity
```

`verum audit --kernel-rules` enumerates the 38 inference rules implemented by
`verum_kernel`; quantity usage checking lives in `verum_types::qtt_usage` as a
type-checker pass rather than a separate kernel inference rule.

---

## 8. Reading list

- Atkey, R. 2018. *Syntax and Semantics of Quantitative Type Theory.*
  LICS 2018. — the QTT calculus Verum's surface follows.
- McBride, C. 2016. *I Got Plenty o' Nuttin'.* — the operational
  treatment of `q ∈ {0, 1, ω}` plus pattern-binding rules used by
  body-level linearity enforcement.
- Atkey & Krishnaswami 2015. *Combining Linearity and Dependency.*
  — interaction with dependent types.
- Mai, Y. 2017. *On Strict Linearity.* — the linearity discipline
  (q=1 strictly, no relaxation to affine) Verum adopts by default.

---

## 9. Further Verum reading

- [Trusted kernel](trusted-kernel.md) — the kernel-level invariant
  layer that integrates with body-level quantity checking.
- [Refinement reflection](refinement-reflection.md) — refinement
  subtypes pair orthogonally with quantity.
- [CBGR](../language/cbgr.md) — runtime memory safety; complements
  quantity at a different layer.
