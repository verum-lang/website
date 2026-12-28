---
title: OWL 2 reasoning — classification, consistency, subsumption
description: A small Pizza-style ontology in Verum. Classify the hierarchy, check consistency, query subsumption — all from the same source the trusted kernel re-checks.
---

# OWL 2 reasoning — Pizza ontology end-to-end

This recipe shows the full OWL 2 stack against a small concrete
ontology — Verum's analogue of the Manchester Pizza Ontology that
Protégé / Pellet / HermiT users know from training material. The
ontology fits in one file, runs through `verum audit
--owl2-classify` to produce a class hierarchy, and is consumed by
`@verify(formal)` for downstream reasoning.

For the underlying framework see
**[Verification → OWL 2 integration](/docs/verification/owl2)**;
for the full attribute family see
**[stdlib → theory interop](/docs/stdlib/theory-interop)**.

## Quick Start {#quick-start}

Declare OWL 2 annotated domain classes (`@owl2_class`, `@owl2_subclass_of`) and
run a domain predicate over concrete instances in `fn main()`:

```verum
@owl2_class
type FoodItem is { name: Text };

@owl2_class
@owl2_subclass_of(FoodItem)
type PizzaItem is { base: Text, toppings: List<Text> };

@owl2_class
type ToppingItem is { name: Text };

fn has_topping(p: &PizzaItem, t: &ToppingItem) -> Bool {
    p.toppings.contains(&t.name)
}

fn main() {
    let margherita = PizzaItem {
        base: "thin",
        toppings: List.from(["tomato", "mozzarella", "basil"]),
    };
    let basil = ToppingItem { name: "basil" };
    let anchovy = ToppingItem { name: "anchovy" };
    assert(has_topping(&margherita, &basil));
    assert(!has_topping(&margherita, &anchovy));
    print(f"owl2 ok: base={margherita.base}");
}
```

## OWL 2 attribute summary {#owl2-attribute-summary}

| Attribute | Target | Meaning |
|---|---|---|
| `@owl2_class` | `type` declaration | Declares an OWL 2 named class in the ontology |
| `@owl2_subclass_of(Parent)` | `type` declaration | Asserts class subsumption (`SubClassOf(Child, Parent)`) |
| `@owl2_disjoint_with([Other, ...])` | `type` declaration | Asserts mutual disjointness (`DisjointClasses`) |
| `@owl2_property(domain = D, range = R, characteristic = [...])` | `fn` declaration | Declares an object/data property with domain, range, and algebraic characteristics (`Functional`, `InverseFunctional`, `Transitive`, `Symmetric`, …) |
| `@owl2_has_key([...])` | `type` declaration | Declares an OWL 2 key axiom identifying instances by property values |

## 1. The ontology

```verum
mount core.math.frameworks.owl2_fs.*;

// =================================================================
// Class hierarchy
// =================================================================

@owl2_class
public type Food is { name: Text };

@owl2_class
@owl2_subclass_of(Food)
public type Pizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(Pizza)
public type VegetarianPizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(Pizza)
public type CheesyPizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_subclass_of(CheesyPizza)
public type Margherita is { base: Text, toppings: List<Text> };

// =================================================================
// Disjointness
// =================================================================

@owl2_class
@owl2_subclass_of(Pizza)
@owl2_disjoint_with([VegetarianPizza])
public type MeatPizza is { base: Text, toppings: List<Text> };

// =================================================================
// Properties
// =================================================================

@owl2_property(domain = Pizza, range = Topping,
               characteristic = [InverseFunctional])
public fn has_topping(p: Pizza, t: Topping) -> Bool {
    p.toppings.contains(&t.name)
}

@owl2_class
public type Topping is { name: Text };

@owl2_class
@owl2_subclass_of(Topping)
public type VegetarianTopping is { name: Text };

@owl2_class
@owl2_subclass_of(Topping)
@owl2_disjoint_with([VegetarianTopping])
public type MeatTopping is { name: Text };

// =================================================================
// Identification key
// =================================================================

@owl2_class
@owl2_has_key(name)
public type NamedThing is { name: Text };
```

## 2. Run the classifier

```bash
verum audit --owl2-classify
```

```text
OWL 2 classification hierarchy
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 10 class(es) and 1 property(ies).

  ▸ Classes (with full ancestor closure)
    · CheesyPizza  ⊑ Food, Pizza  — src/pizza.vr
    · Food  — src/pizza.vr
    · Margherita  ⊑ CheesyPizza, Food, Pizza, VegetarianPizza  — src/pizza.vr
    · MeatPizza  ⊑ Food, Pizza  — src/pizza.vr
    · MeatTopping  ⊑ Topping  — src/pizza.vr
    · NamedThing  HasKey=(name)  — src/pizza.vr
    · Pizza  ⊑ Food  — src/pizza.vr
    · Topping  — src/pizza.vr
    · VegetarianPizza  ⊑ Food, Pizza  — src/pizza.vr
    · VegetarianTopping  ⊑ Topping  — src/pizza.vr

  ▸ Properties
    · has_topping: Pizza → Topping  [InverseFunctional]  — src/pizza.vr
```

`Margherita`'s ancestor closure includes `VegetarianPizza` *and*
`CheesyPizza` because both were declared as direct parents — the
classifier walks the transitive closure deterministically (`BTreeMap` /
`BTreeSet` ordering for CI-friendly diffs). Pass `--format json` for
machine-readable output.

## 3. Consistency check

A disjoint/subclass violation or subclass cycle fails `verum audit
--owl2-classify` directly. For example, if a class declares itself
both a subclass of `VegetarianPizza` and disjoint from it:

```verum
@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_disjoint_with([VegetarianPizza])
public type ContradictoryPizza is { base: Text, toppings: List<Text> };
```

…the classifier flags the inconsistency and exits non-zero:

```text
warning: 1 disjoint/subclass violation(s) — the ontology is inconsistent:
    · ContradictoryPizza disjoint from VegetarianPizza but ContradictoryPizza ⊑* VegetarianPizza

error: OWL 2 classification graph is inconsistent — 0 cycle(s), 1 disjoint/subclass violation(s).
```

The same graph pass checks transitive subclass chains (for example,
`A ⊑ B ⊑ C` where `A` is disjoint from `C`) as well as subclass
cycles (`A ⊑* A`). No runtime check is generated.

## 4. Subsumption query

Because `x is Ident` in Verum is a pattern match (so an unqualified identifier
on a record type binds a variable rather than testing nominal OWL 2 class
membership), express OWL 2 class checks through explicit predicates or sum-type
variants:

```verum
pure fn has_only_veg_toppings(p: &Pizza) -> Bool {
    !p.toppings.iter().any(|t| *t == "pepperoni" || *t == "ham")
}

@verify(formal)
public fn is_vegetarian(p: Pizza) -> Bool
    where ensures (result == has_only_veg_toppings(&p))
{
    has_only_veg_toppings(&p)
}
```

The `@verify(formal)` discharge consults the OWL 2 framework
axioms (the `subClassOf` / `disjointClasses` SMT encoding) plus
Verum's value-level type checker.

## 5. count_o on a finite domain

When the universe is small and explicit, `count_o` runs at
verification time:

```verum
mount core.math.frameworks.owl2_fs.count.{count_o};
mount core.math.frameworks.owl2_fs.types.{Individual};

implement Individual for Pizza {
    fn is_named(self) -> Bool { true }
}

let pizzas: List<Pizza> = [margherita, four_cheese, pepperoni];

let veg_count: Int = count_o(pizzas, |p| has_only_veg_toppings(&p));
// → 2 (margherita + four_cheese)
```

`count_o<I: Individual>(domain: List<I>, pred: fn(I) -> Bool) -> Int`
requires the finite domain witness (`pizzas`) at the call site — OWL 2
Direct Semantics is open-world per W3C §5.6, so Verum does not
implicitly close the universe to perform cardinality reasoning. Use
`assert_finite_domain` from the same module when a missing witness
should fail loudly with `E_OWL2_UNBOUNDED_COUNT`.

For unbounded queries `count_o_unbounded` returns `Maybe.None`
with `E_OWL2_UNBOUNDED_COUNT` as the diagnostic — *unless* the
surrounding refinement type carries an explicit cardinality
bound (e.g. `{x : Int | x ≤ K ∧ x = count_o(_, P)}`), in which
case the verifier dispatches to SMT Finite Model Finding and
recovers the count from the discovered finite model. See
[Verification → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)
for the dispatcher contract and the four-variant outcome
(`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`).

## 6. Round-trip with Protégé / HermiT / Pellet

The project's `@owl2_*` declarations export to OWL 2 Functional-Style Syntax
(default output path `certificates/owl2-fs/export.ofn`; pass `-o` to choose a
file path):

```bash
verum export --to owl2-fs -o pizza.ofn
```

The emitted `pizza.ofn` is consumable by Protégé, HermiT, Pellet,
ELK, FaCT++, Konclude — every reasoner that speaks OWL 2 FS.
Importing back is symmetric (defaults to `<input>.vr`, or pass `-o`):

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

After re-importing, run `verum audit --owl2-classify` (optionally with
`--format json`) to verify that the classification hierarchy and
consistency checks match, and `verum audit --framework-axioms` to
enumerate the project's `@framework(owl2_fs, ...)` dependency footprint.

## 7. Cross-references

- **[Verification → OWL 2 integration](/docs/verification/owl2)** —
  the full framework-axiom package + DS2HOL-1 translation.
- **[Verification → framework axioms](/docs/verification/framework-axioms)**
  — the stdlib framework-axiom inventory under `core/math/frameworks/`
  that `owl2_fs` participates in.
- **[stdlib → theory interop](/docs/stdlib/theory-interop)** —
  the `bridges/owl2_to_htt.vr` cross-framework translation.
- **[Cookbook → CLI tool](/docs/cookbook/cli-tool)** — wrapping a
  Verum app in a CLI binary.
