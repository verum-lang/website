---
title: "OWL-2-Reasoning – Klassifikation, Konsistenz, Subsumtion"
description: "Eine kleine Pizza-Ontologie in Verum. Hierarchie klassifizieren, Konsistenz prüfen, Subsumtion abfragen – alles aus derselben Quelle, die der vertrauenswürdige Kernel erneut prüft."
locale: "de"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "0278f80774409dc2"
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

## Schnellstart {#quick-start}

Deklarieren Sie mit OWL 2 annotierte Domänenklassen (`@owl2_class`,
`@owl2_subclass_of`) und führen Sie ein Domänenprädikat auf konkreten
Instanzen in `fn main()` aus:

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

## Überblick über OWL-2-Attribute {#owl2-attribute-summary}

| Attribut | Ziel | Bedeutung |
|---|---|---|
| `@owl2_class` | `type`-Deklaration | Deklariert eine benannte OWL-2-Klasse in der Ontologie |
| `@owl2_subclass_of(Parent)` | `type`-Deklaration | Sichert Klassensubsumtion zu (`SubClassOf(Child, Parent)`) |
| `@owl2_disjoint_with([Other, ...])` | `type`-Deklaration | Sichert gegenseitige Disjunktheit zu (`DisjointClasses`) |
| `@owl2_property(domain = D, range = R, characteristic = [...])` | `fn`-Deklaration | Deklariert eine Objekt-/Daten-Property mit Domain, Range und algebraischen Eigenschaften (`Functional`, `InverseFunctional`, `Transitive`, `Symmetric`, …) |
| `@owl2_has_key([...])` | `type`-Deklaration | Deklariert ein OWL-2-Schlüsselaxiom zur Identifikation von Instanzen über Property-Werte |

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
// Identifikationsschlüssel
// =================================================================

@owl2_class
@owl2_has_key(name)
public type NamedThing is { name: Text };
```

## 2. Klassifikator ausführen {#2-run-the-classifier}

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

Der Vorfahren-Abschluss von `Margherita` umfasst sowohl
`VegetarianPizza` *als auch* `CheesyPizza`, da beide als direkte
Oberklassen deklariert wurden — der Klassifikator durchläuft den
transitiven Abschluss deterministisch (`BTreeMap`- / `BTreeSet`-Sortierung
für CI-freundliche Diffs). Übergeben Sie `--format json` für
maschinenlesbare Ausgabe.

## 3. Konsistenzprüfung {#3-consistency-check}

Eine Disjunktheits-/Unterklassenverletzung oder ein Unterklassenzyklus
lässt `verum audit --owl2-classify` direkt fehlschlagen. Deklariert sich
eine Klasse beispielsweise sowohl als Unterklasse von `VegetarianPizza`
als auch als disjunkt dazu:

```verum
@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_disjoint_with([VegetarianPizza])
public type ContradictoryPizza is { base: Text, toppings: List<Text> };
```

… dann meldet der Klassifikator die Inkonsistenz und beendet sich mit
einem Fehlercode ungleich null:

```text
warning: 1 disjoint/subclass violation(s) — the ontology is inconsistent:
    · ContradictoryPizza disjoint from VegetarianPizza but ContradictoryPizza ⊑* VegetarianPizza

error: OWL 2 classification graph is inconsistent — 0 cycle(s), 1 disjoint/subclass violation(s).
```

Derselbe Graph-Durchlauf prüft sowohl transitive Unterklassenketten
(etwa `A ⊑ B ⊑ C`, wenn `A` disjunkt zu `C` ist) als auch
Unterklassenzyklen (`A ⊑* A`). Es wird keine Laufzeitprüfung erzeugt.

## 4. Subsumtionsabfrage {#4-subsumption-query}

Da `x is Ident` in Verum ein Musterabgleich ist (sodass ein unqualifizierter
Bezeichner auf einem Record-Typ eine Variable bindet, statt nominale
OWL-2-Klassenzugehörigkeit zu prüfen), drücken Sie OWL-2-Klassenprüfungen
über explizite Prädikate oder Summentyp-Varianten aus:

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

Die Entladung von `@verify(formal)` zieht die OWL-2-Framework-Axiome
(die SMT-Kodierung von `subClassOf` / `disjointClasses`) sowie Verums
Typprüfung auf Wertebene heran.

## 5. `count_o` über einer endlichen Domäne {#5-counto-on-a-finite-domain}

Wenn das Universum klein und explizit ist, läuft `count_o` zur
Verifikationszeit:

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
verlangt den Zeugen der endlichen Domäne (`pizzas`) an der Aufrufstelle —
die OWL-2 Direct Semantics folgt gemäß W3C §5.6 einer offenen Welt
(Open-World), sodass Verum das Universum für Kardinalitätsargumentation
nicht implizit abschließt. Verwenden Sie `assert_finite_domain` aus
demselben Modul, wenn ein fehlender Zeuge laut mit
`E_OWL2_UNBOUNDED_COUNT` abbrechen soll.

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

Die `@owl2_*`-Deklarationen des Projekts lassen sich in die OWL 2
Functional-Style Syntax exportieren (Standard-Ausgabepfad ist
`certificates/owl2-fs/export.ofn`; mit `-o` wählen Sie einen eigenen
Dateipfad):

```bash
verum export --to owl2-fs -o pizza.ofn
```

Die ausgegebene Datei `pizza.ofn` ist für Protégé, HermiT, Pellet, ELK,
FaCT++ und Konclude lesbar — für jeden Reasoner, der OWL 2 FS
beherrscht. Der Rückimport ist symmetrisch (Standard ist `<input>.vr`,
oder übergeben Sie `-o`):

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

Führen Sie nach dem Rückimport `verum audit --owl2-classify` (optional mit
`--format json`) aus, um Klassenhierarchie und Konsistenzprüfungen zu
verifizieren, sowie `verum audit --framework-axioms`, um den
`@framework(owl2_fs, ...)`-Abhängigkeitsumfang des Projekts aufzulisten.

## 7. Querverweise {#7-cross-references}

- **[Verifikation → OWL-2-Integration](/de/docs/verification/owl2)** —
  das vollständige Framework-Axiom-Paket + DS2HOL-1-Übersetzung.
- **[Verifikation → Framework-Axiome](/de/docs/verification/framework-axioms)**
  — der Standardbibliotheks-Bestand an Framework-Axiomen unter
  `core/math/frameworks/`, an dem `owl2_fs` teilnimmt.
- **[stdlib → Theorie-Interop](/de/docs/stdlib/theory-interop)** —
  die frameworkübergreifende Übersetzung `bridges/owl2_to_htt.vr`.
- **[Kochbuch → CLI-Werkzeug](/de/docs/cookbook/cli-tool)** — eine
  Verum-Anwendung als CLI-Binary verpacken.
