---
sidebar_position: 6
title: logic
description: Modal logic (Kripke), linear logic, and separation logic — the metatheory behind session types, capabilities, affine modifiers, and heap-shape reasoning.
status: partial
status_detail: "core-tests/logic/linear is stable under the interpreter; core-tests/logic/kripke and core-tests/logic/separation carry partial interpreter coverage; native AOT parity is tracked separately."
---

# `core.logic` — Modal, linear, and separation logic {#core-logic-modal-and-linear-logic}

Term algebras for three logical systems used as Verum's metatheory:

- **Kripke modal logic** (`kripke.vr`) — worlds, accessibility,
  `□ / ◇` modalities. Used for reasoning about state-dependent
  properties and by the security/capability verifier.
- **Linear logic** (`linear.vr`) — multiplicative / additive /
  exponential connectives. Used for linearity analyses, session
  types, and affine / linear modifiers.
- **Separation logic** (`separation.vr`) — heap-shaped propositions,
  separating conjunction, Hoare triples, and heap capability tiers for
  stateful verification.

Most user code never imports this module directly. The modules exist
so the *specifications* Verum's compiler relies on are themselves
expressed in Verum, provable by the compiler, and available to
proof-heavy user code that wants to reason about these systems.

| File            | What's in it                                                                                      |
|-----------------|---------------------------------------------------------------------------------------------------|
| `kripke.vr`     | `World`, `KripkeEdge`, `KripkeFrame`, `ModalForm`, `WorldFact`, `Valuation`, `evaluate`, frame predicates, graph-view helpers |
| `linear.vr`     | `LinForm`, smart constructors, structural predicates, NNF normalizer, structural utilities        |
| `separation.vr` | `HeapPredicate`, `HoareTriple`, `Capability`, smart constructors, classification predicates       |

### Choosing a logic submodule {#choosing-a-logic}

| Submodule | Connectives / Core objects | Primary use in Verum |
|---|---|---|
| `core.logic.kripke` | `World`, `KripkeFrame`, `□` (`modal_box`), `◇` (`modal_diamond`) | State-dependent properties, capability accessibility, modal frame axioms |
| `core.logic.linear` | `LinForm` (`⊗`, `⅋`, `&`, `⊕`, `!`, `?`, linear negation) | Resource consumption, `affine`/`linear` reasoning, session types |
| `core.logic.separation` | `HeapPredicate` (`emp`, `↦`, `∗`), `HoareTriple`, `Capability` | Disjoint heap footprints, pointer ownership, stateful verification |

## Quick start {#quick-start}

```verum
mount core.logic.kripke.{
    world, edge, frame, world_fact, valuation,
    modal_atom, modal_box, modal_diamond, evaluate,
};

fn main() {
    let w0 = world("w0");
    let w1 = world("w1");
    let f = frame([w0.clone(), w1.clone()], [edge(w0.clone(), w1.clone())]);
    let v = valuation([world_fact(&w1, "p", true)]);

    assert(evaluate(&modal_diamond(modal_atom("p")), &f, &v, &w0));
    assert(evaluate(&modal_box(modal_atom("p")), &f, &v, &w0));
}
```

---

## Kripke semantics — `kripke.vr`

### Frames

```verum
public type World       is { public id: Text };
public type KripkeEdge  is { public from: World, public to: World };
public type KripkeFrame is { public worlds: List<World>, public edges: List<KripkeEdge> };

// Smart constructors
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

A **Kripke frame** is a set of worlds plus a binary accessibility
relation. `World`, `KripkeEdge`, and `KripkeFrame` all implement
`Clone`. Modal formulas are evaluated **at a world**. The module also
provides graph-view conversion helpers (`kripke_edge_to_graph`,
`kripke_edges_as_graph`, and `kripke_out_edges`) that project Kripke
edges to `core.collections.graph.Edge<World, ()>`.

### Valuations

```verum
public type WorldFact  is { public world_id: Text, public atom: Text, public truth: Bool };
public type Valuation  is { public facts: List<WorldFact> };

public fn world_fact(w: &World, atom: Text, truth: Bool) -> WorldFact;
public fn valuation(facts: List<WorldFact>) -> Valuation;
public fn lookup(v: &Valuation, w: &World, atom: &Text) -> Bool;
```

Use `world_fact` to assign a truth value to an atom at a particular world.
An absent fact evaluates to `false`.

### Formulas

```verum
public type ModalForm is
    | True
    | False
    | Atom    { public name: Text }                               // propositional atom p
    | Not     { public inner: Heap<ModalForm> }                   // ¬φ
    | And     { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Or      { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Implies { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Box     { public inner: Heap<ModalForm> }                   // □φ — necessarily
    | Diamond { public inner: Heap<ModalForm> };                  // ◇φ — possibly

// Smart constructors — wrap children in Heap<ModalForm>
public fn modal_atom(name: Text) -> ModalForm;
public fn modal_not(inner: ModalForm) -> ModalForm;
public fn modal_and(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_or(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_implies(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_box(inner: ModalForm) -> ModalForm;
public fn modal_diamond(inner: ModalForm) -> ModalForm;
```

### Evaluation

```verum
public fn evaluate(
    formula: &ModalForm,
    f:       &KripkeFrame,
    v:       &Valuation,
    w:       &World,
) -> Bool;
```

- `□φ` is true at `w` iff φ is true at **every** world reachable from
  `w`.
- `◇φ` is true at `w` iff φ is true at **some** world reachable from
  `w`.

### Frame classes

| Class | Axiom          | Accessibility constraint                |
|-------|----------------|------------------------------------------|
| K     | (none)         | No constraint — base modal logic.       |
| D     | □p → ◇p        | Serial — every world sees at least one world. |
| T     | □p → p         | Reflexive — every world sees itself.    |
| B     | p → □◇p        | Symmetric.                              |
| 4     | □p → □□p       | Transitive. S4 = T + 4.                 |
| 5     | ◇p → □◇p       | Euclidean.                              |
| S5    | (T + B + 4)    | Equivalence relation — universal.       |

Verum's capability verifier uses **S4** for reasoning about
monotonically-growing evidence.

### Example

```verum
mount core.logic.kripke.{
    world, edge, frame, valuation, world_fact, modal_atom, modal_box, evaluate,
};

fn main() {
    let source = world("w0");
    let target = world("w1");
    let model = frame(
        [source.clone(), target.clone()],
        [edge(source.clone(), target.clone())],
    );
    let v = valuation([world_fact(&target, "p", true)]);
    let atom = modal_atom("p");
    let necessary = modal_box(modal_atom("p"));

    assert(evaluate(&necessary, &model, &v, &source));
    assert(!evaluate(&atom, &model, &v, &source));
    assert(evaluate(&atom, &model, &v, &target));
}
```

---

## Linear logic — `linear.vr`

### Connectives

```verum
public type LinForm is
    | Atom     { name: Text }                                          // propositional atom
    | MTensor  { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊗ B   — multiplicative conjunction ("MTensor" to avoid collision with `math.tensor.Tensor`)
    | Par      { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⅋ B   — multiplicative disjunction
    | With     { left: Heap<LinForm>, right: Heap<LinForm> }           // A & B   — additive conjunction ("choose one")
    | Plus     { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊕ B   — additive disjunction ("one of")
    | OfCourse { inner: Heap<LinForm> }                                // !A      — exponential (reusable)
    | WhyNot   { inner: Heap<LinForm> }                                // ?A      — exponential dual
    | One                                                               // 1       — multiplicative unit
    | Bottom                                                            // ⊥       — ⅋ unit
    | Top                                                               // ⊤       — & unit
    | Zero                                                              // 0       — ⊕ unit
    | Dual     { inner: Heap<LinForm> };                               // A^⊥     — involutive negation
```

---

## Smart constructors

```verum
public fn lin_atom(name: Text) -> LinForm;

public fn lin_tensor(a: LinForm, b: LinForm) -> LinForm;
public fn lin_par(a: LinForm, b: LinForm) -> LinForm;
public fn lin_with(a: LinForm, b: LinForm) -> LinForm;
public fn lin_plus(a: LinForm, b: LinForm) -> LinForm;

public fn lin_of_course(a: LinForm) -> LinForm;
public fn lin_why_not(a: LinForm) -> LinForm;

public fn lin_dual(a: LinForm) -> LinForm;

// Derived connective: A ⊸ B := A^⊥ ⅋ B (linear implication)
public fn lin_lolli(a: LinForm, b: LinForm) -> LinForm;
```

---

## Predicates

```verum
// True iff f is OfCourse (!A), WhyNot (?A), or Top (⊤) — admits
// both weakening and contraction in classical linear logic.
public fn is_unrestricted(f: LinForm) -> Bool;

// Delegates to is_unrestricted(f); classifies the same three forms.
public fn is_weakenable(f: LinForm) -> Bool;
```

A proposition is **linear** by default (must be used exactly once).
In `core.logic.linear`, both `is_unrestricted` and `is_weakenable`
return `true` for the same three forms:
- `!A` (`OfCourse`) — exponential modality admitting weakening and contraction.
- `?A` (`WhyNot`) — dual exponential modality admitting weakening and contraction.
- `⊤` (`Top`) — additive truth, which absorbs any surrounding context.

`One` (`1`), `Bottom` (`⊥`), `Zero` (`0`), bare atoms, and all other
connectives return `false`.

---

## De Morgan dualities

Linear logic has perfect duality via `(·)^⊥`:

```
(A ⊗ B)^⊥  =  A^⊥ ⅋ B^⊥
(A ⅋ B)^⊥  =  A^⊥ ⊗ B^⊥
(A & B)^⊥  =  A^⊥ ⊕ B^⊥
(A ⊕ B)^⊥  =  A^⊥ & B^⊥
(!A)^⊥     =  ?(A^⊥)
(?A)^⊥     =  !(A^⊥)
1^⊥        =  ⊥
⊥^⊥        =  1
⊤^⊥        =  0
0^⊥        =  ⊤
A^⊥⊥       =  A
```

## NNF normaliser + structural utilities

```verum
public fn lin_to_nnf(f: LinForm) -> LinForm;
public fn lin_is_nnf(f: LinForm) -> Bool;
public fn lin_eq(a: LinForm, b: LinForm) -> Bool;
public fn lin_size(f: LinForm) -> Int;
public fn lin_atom_count(f: LinForm) -> Int;
```

- `lin_to_nnf` rewrites every formula to **negation-normal form** —
  every `Dual` constructor wraps an `Atom` only; every other
  connective appears with positive (non-dualised) arguments. The
  function applies the de Morgan / involutivity rewrites above.
  Idempotent: `lin_to_nnf(lin_to_nnf(g))` ≡ `lin_to_nnf(g)`.
- `lin_is_nnf` is the postcondition predicate.
- `lin_eq` is **structural** equality on the constructor tree
  (LinForm has no binders). For semantic equivalence, normalise
  both sides with `lin_to_nnf` first.
- `lin_size` counts non-leaf connectives (each binary connective
  contributes 1; each unary modality contributes 1; atoms /
  units contribute 0). Use as a termination metric for proof
  search.
- `lin_atom_count` — number of `Atom` leaves.

```verum
mount core.logic.linear.{
    lin_atom, lin_tensor, lin_dual, lin_to_nnf, lin_is_nnf,
};

fn main() {
    let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
    let g = lin_to_nnf(f);
    // g equals lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))
    assert(lin_is_nnf(g));
}
```

## Frame validity + axiom-correspondence predicates (Kripke)

```verum
public fn valid_in_frame(
    f: &KripkeFrame, v: &Valuation, formula: &ModalForm
) -> Bool;
public fn semantically_equivalent(
    f: &KripkeFrame, v: &Valuation, a: &ModalForm, b: &ModalForm
) -> Bool;

public fn is_serial(f: KripkeFrame) -> Bool;       // axiom D
public fn is_reflexive(f: KripkeFrame) -> Bool;    // axiom T
public fn is_transitive(f: KripkeFrame) -> Bool;   // axiom 4
public fn is_symmetric(f: KripkeFrame) -> Bool;    // axiom B
public fn is_euclidean(f: KripkeFrame) -> Bool;    // axiom 5
public fn is_s5(f: KripkeFrame) -> Bool;           // T + 4 + B
```

`evaluate`, `valid_in_frame`, and `semantically_equivalent` borrow the
formula and model (`&KripkeFrame`, `&Valuation`, `&ModalForm`), so the
same formula can be checked across worlds and compared with other
formulas. Structural equality (`PartialEq` / `Eq` on `ModalForm`)
compares the operators, atoms, and ordered children. Semantic
equivalence checks truth values at every world in the supplied model.

`valid_in_frame` lifts the per-world `evaluate` to a frame-level
"holds at every world" judgement. The frame-property predicates
(`is_serial`, `is_reflexive`, `is_transitive`, `is_symmetric`,
`is_euclidean`, and `is_s5`) take `KripkeFrame` by value and
correspond to the modal axioms in the table above — checking
`is_s5(f)` (reflexive, transitive, and symmetric) identifies an S5
model.

---

## Separation logic — `separation.vr` {#separation-logic-separation-vr}

`core.logic.separation` exposes the propositional surface for
heap-shape reasoning: empty heap (`emp`), singleton points-to
(`addr ↦ value`), separating conjunction (`P ∗ Q`), heap-stable
conjunction (`P ∧ Q`), pure propositions, named predicates, Hoare
triples, and heap capability tiers.

```verum
public type HeapPredicate is
    | Emp
    | PointsTo { public addr: Text, public value: Text }
    | Sep { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | And { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | Pure { public prop: Text }
    | Named { public name: Text, public args: Text };

public type HoareTriple is {
    public pre: HeapPredicate,
    public command: Text,
    public post: HeapPredicate,
};

public type Capability is
    | Read
    | Write
    | Own
    | NoCap;

public fn emp() -> HeapPredicate;
public fn points_to(addr: Text, value: Text) -> HeapPredicate;
public fn sep_conj(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn heap_and(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn pure(prop: Text) -> HeapPredicate;
public fn named(name: Text, args: Text) -> HeapPredicate;

public fn is_emp(p: HeapPredicate) -> Bool;
public fn is_pure(p: HeapPredicate) -> Bool;
public fn is_separating_conjunction(p: HeapPredicate) -> Bool;

public fn hoare(pre: HeapPredicate, command: Text, post: HeapPredicate) -> HoareTriple;
public fn can_read(c: Capability) -> Bool;
public fn can_write(c: Capability) -> Bool;
public fn linear_to_separation(f: LinForm) -> Maybe<HeapPredicate>;
```

- `can_read` returns `true` for `Read`, `Write`, and `Own`, and `false`
  for `NoCap`. `can_write` returns `true` only for `Write` and `Own`.
- `is_pure` returns `true` for `HeapPredicate.Pure` and recursively for
  `HeapPredicate.And` when both conjuncts are pure.
- `linear_to_separation` is currently a stub that always returns
  `Maybe.None`.

```verum
mount core.logic.separation.{
    emp, points_to, sep_conj, hoare, is_emp, is_separating_conjunction,
};

fn main() {
    let pre = sep_conj(points_to("a", "av"), points_to("b", "bv"));
    let post = sep_conj(points_to("a", "bv"), points_to("b", "av"));
    let _spec = hoare(pre, "swap(a, b)", post);
    assert(is_emp(emp()));
    assert(is_separating_conjunction(sep_conj(points_to("a", "1"), points_to("b", "2"))));
}
```

---

## Connection to Verum's type system

- **Affine types** (`type affine T is …`) correspond to propositions
  without `!`/`?` modalities but with weakening (can be discarded).
- **Linear types** (`type linear T is …`) correspond to strict linear
  propositions (exactly once).
- **Session types** are encoded as linear-logic propositions — `Send`
  becomes `!`, `Recv` becomes `?`, `Offer` becomes `&`, `Select`
  becomes `⊕`.
- **Context capabilities** (`Database with [Read]`) use the subset
  ordering that linear logic's `&` induces.

---

## Example

```verum
mount core.logic.linear.{lin_atom, lin_with, lin_dual};

fn main() {
    // A resource that can be either read or written, but only once.
    let read_or_write = lin_with(
        lin_atom("ReadDB"),
        lin_atom("WriteDB"),
    );

    // Equivalent to Verum's:
    //   Database with [Read] & Database with [Write]

    // Its dual: ReadDB^⊥ ⊕ WriteDB^⊥
    // ("promise to honour either a read or a write request")
    let _req = lin_dual(read_or_write);
}
```

---

## See also

- **[concurrency → session types](/docs/stdlib/concurrency#session-types-session-vr)** — the linear-logic reading of channel protocols.
- **[Language → types → affine](/docs/language/types#affine-types)** — the user-level `affine` / `linear` modifiers.
