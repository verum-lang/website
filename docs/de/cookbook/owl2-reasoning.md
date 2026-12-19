---
title: "OWL-2-Reasoning – Klassifikation, Konsistenz, Subsumtion"
description: "Eine kleine Pizza-Ontologie in Verum. Hierarchie klassifizieren, Konsistenz prüfen, Subsumtion abfragen – alles aus derselben Quelle, die der vertrauenswürdige Kernel erneut prüft."
locale: "de"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "257f3de6b609f8f5"
slug: "/de/docs/cookbook/owl2-reasoning"
---

# OWL-2-Reasoning — Pizza-Ontologie End-to-End {#owl-2-reasoning-pizza-ontology-end-to-end}

Dieses Rezept zeigt den vollständigen OWL-2-Stack anhand einer kleinen,
konkreten Ontologie — Verums Gegenstück zur Manchester Pizza Ontology,
die Nutzer von Protégé / Pellet / HermiT aus Schulungsmaterial kennen.
Die Ontologie passt in eine einzige Datei, durchläuft `verum audit
--owl2-classify`, um eine Klassenhierarchie zu erzeugen, und wird von
`@verify(formal)` für nachgelagerte Schlussfolgerungen genutzt.

Für das zugrunde liegende Framework siehe
**[Verifikation → OWL-2-Integration](/de/docs/verification/owl2)**;
für die vollständige Attributfamilie siehe
**[stdlib → Theorie-Interop](/de/docs/stdlib/theory-interop)**.

## 1. Die Ontologie {#1-the-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// =================================================================
// Klassenhierarchie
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
// Disjunktheit
// =================================================================

@owl2_class
@owl2_subclass_of(Pizza)
@owl2_disjoint_with([VegetarianPizza])
public type MeatPizza is { base: Text, toppings: List<Text> };

// =================================================================
// Eigenschaften (Properties)
// =================================================================

@owl2_property(domain = Pizza, range = Topping,
               characteristic = [InverseFunctional])
public fn has_topping(p: Pizza, t: Topping) -> Bool { ... }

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
// Identifikationsschlüssel
// =================================================================

@owl2_class
@owl2_has_key(name)
public type NamedThing is { name: Text };
```

## 2. Klassifikator ausführen {#2-run-the-classifier}

```bash
$ verum audit --owl2-classify
        --> Computing OWL 2 classification hierarchy

  ▸ Classes (with full ancestor closure)
    · Food
    · Pizza            ⊑ Food
    · VegetarianPizza  ⊑ Pizza, Food
    · CheesyPizza      ⊑ Pizza, Food
    · Margherita       ⊑ VegetarianPizza, CheesyPizza, Pizza, Food
    · MeatPizza        ⊑ Pizza, Food
    · Topping
    · VegetarianTopping ⊑ Topping
    · MeatTopping      ⊑ Topping
    · NamedThing       (key: [name])

  ▸ Disjointness pairs
    · MeatPizza        ⊥ VegetarianPizza
    · MeatTopping      ⊥ VegetarianTopping

  ▸ Object properties
    · has_topping  Pizza → Topping  [InverseFunctional]

  10 classes  ·  1 property  ·  2 disjointness pairs
  graph audit: load-bearing
```

Der Vorfahren-Abschluss von `Margherita` umfasst sowohl
`VegetarianPizza` *als auch* `CheesyPizza`, da beide als direkte
Oberklassen deklariert wurden — der Klassifikator durchläuft den
transitiven Abschluss deterministisch (BTreeSet-Sortierung für
CI-freundliche Diffs).

## 3. Konsistenzprüfung {#3-consistency-check}

Eine Konsistenzverletzung tritt bereits zur Kompilierzeit zutage. Fügen
wir Folgendes hinzu:

```verum
@owl2_class
@owl2_subclass_of(MeatPizza)
@owl2_subclass_of(VegetarianPizza)
public type Paradox is { ... };
```

… dann meldet das Audit:

```text
error[ATS-V-AP-023]: framework-axiom collision
  --> Paradox.vr:1
   |
   | Paradox is declared as subclass of both MeatPizza and
   | VegetarianPizza, which are explicitly Disjoint.
   | The class extension would be empty under any model that
   | satisfies the disjointness assertion, contradicting the
   | implicit non-emptiness of any declared class.
   |
help: drop one of the parent declarations or remove the
      DisjointClasses assertion if both pizza kinds are
      meant to overlap.
```

Die Verletzung wird von [`AP-023
FoundationForgery`](/de/docs/architecture-types/anti-patterns/articulation#ap-023)
abgefangen; es wird keine Laufzeitprüfung erzeugt.

## 4. Subsumtionsabfrage {#4-subsumption-query}

```verum
@verify(formal)
public fn is_vegetarian(p: Pizza) -> Bool
    where ensures (result == true => p is VegetarianPizza)
{
    p is VegetarianPizza
}
```

Die Entladung von `@verify(formal)` zieht die OWL-2-Framework-Axiome
(die SMT-Kodierung von `subClassOf` / `disjointClasses`) sowie Verums
Typprüfung auf Wertebene heran. Die Nachbedingung `result == true => p
is VegetarianPizza` wird von der SMT-Schicht akzeptiert, weil
`VegetarianPizza ⊏ Pizza` im Paket der Framework-Axiome enthalten ist —
der Beweis besteht aus zwei Zeilen Klassenhierarchie-Nachschlagen.

## 5. `count_o` über einer endlichen Domäne {#5-counto-on-a-finite-domain}

Wenn das Universum klein und explizit ist, läuft `count_o` zur
Verifikationszeit:

```verum
mount core.math.frameworks.owl2_fs.count;

let pizzas: List<Pizza> = [margherita, four_cheese, pepperoni];

let veg_count: Int = count_o(pizzas, |p| p is VegetarianPizza);
// → 2 (margherita + four_cheese)
```

Der Zeuge (`pizzas`) ist an der Aufrufstelle erforderlich — die OWL-2
Direct Semantics folgt gemäß W3C §5.6 einer offenen Welt (Open-World),
sodass Verum das Universum für Kardinalitätsargumentation nicht
implizit abschließt.

Bei unbeschränkten Abfragen liefert `count_o_unbounded` `Maybe.None` mit
`E_OWL2_UNBOUNDED_COUNT` als Diagnose — *es sei denn*, der umgebende
Verfeinerungstyp trägt eine explizite Kardinalitätsschranke (z. B.
`{x : Int | x ≤ K ∧ x = count_o(_, P)}`); in diesem Fall delegiert der
Verifizierer an SMT Finite Model Finding und gewinnt die Anzahl aus dem
gefundenen endlichen Modell. Siehe
[Verifikation → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)
für den Dispatcher-Vertrag und die vier Varianten des Ergebnisses
(`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`).

## 6. Round-Trip mit Protégé / HermiT / Pellet {#6-round-trip-with-protégé-hermit-pellet}

Dieselbe Quelle exportiert in die OWL 2 Functional-Style Syntax:

```bash
$ verum export --to owl2-fs pizza.vr
exported → pizza.ofn
```

Die ausgegebene Datei `pizza.ofn` ist für Protégé, HermiT, Pellet, ELK,
FaCT++ und Konclude lesbar — für jeden Reasoner, der OWL 2 FS
beherrscht. Der Rückimport ist symmetrisch:

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

Die Round-Trip-Identität wird zur Audit-Zeit über `verum audit
--round-trip --by-lineage owl2_fs` geprüft. Ein treuer Round-Trip ist
die Korrektheitsvoraussetzung für übereinstimmende Inferenzen über
Werkzeuggrenzen hinweg; die Audit-Chronik hält das Urteil je Ontologie
fest.

## 7. Querverweise {#7-cross-references}

- **[Verifikation → OWL-2-Integration](/de/docs/verification/owl2)** —
  das vollständige Framework-Axiom-Paket + DS2HOL-1-Übersetzung.
- **[Verifikation → Framework-Axiome](/de/docs/verification/framework-axioms)**
  — der Bestand aus 11 Paketen / 71 Axiomen, an dem `owl2_fs` teilnimmt.
- **[stdlib → Theorie-Interop](/de/docs/stdlib/theory-interop)** —
  die frameworkübergreifende Übersetzung `bridges/owl2_to_htt.vr`.
- **[ATS-V → AP-023 FoundationForgery](/de/docs/architecture-types/anti-patterns/articulation#ap-023)**
  — die Konsistenzverletzung, die dieses Rezept demonstriert.
- **[Kochbuch → CLI-Werkzeug](/de/docs/cookbook/cli-tool)** — eine
  Verum-Anwendung als CLI-Binary verpacken.
