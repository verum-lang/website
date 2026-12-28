---
title: "Raisonnement OWL 2 — classification, cohérence, subsomption"
description: "Une petite ontologie de style Pizza en Verum. Classifiez la hiérarchie, vérifiez la cohérence, interrogez la subsomption — le tout depuis la même source que le noyau de confiance revérifie."
locale: "fr"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "0278f80774409dc2"
slug: "/fr/docs/cookbook/owl2-reasoning"
---

# Raisonnement OWL 2 — ontologie Pizza de bout en bout {#owl-2-reasoning-pizza-ontology-end-to-end}

Cette recette présente la pile OWL 2 complète sur une petite ontologie
concrète — l’équivalent Verum de l’ontologie Pizza de Manchester que les
utilisateurs de Protégé / Pellet / HermiT connaissent des supports de formation.
L’ontologie tient dans un seul fichier, passe par `verum audit --owl2-classify`
pour produire une hiérarchie de classes, et est consommée par `@verify(formal)`
pour le raisonnement en aval.

Pour le cadre sous-jacent, consultez
**[Vérification → Intégration OWL 2](/fr/docs/verification/owl2)** ;
pour la famille complète d’attributs, consultez
**[stdlib → interopérabilité théorique](/fr/docs/stdlib/theory-interop)**.

## Démarrage rapide {#quick-start}

Déclarez des classes de domaine annotées OWL 2 (`@owl2_class`, `@owl2_subclass_of`)
et exécutez un prédicat de domaine sur des instances concrètes dans `fn main()` :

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

## Résumé des attributs OWL 2 {#owl2-attribute-summary}

| Attribut | Cible | Signification |
|---|---|---|
| `@owl2_class` | Déclaration `type` | Déclare une classe nommée OWL 2 dans l’ontologie |
| `@owl2_subclass_of(Parent)` | Déclaration `type` | Affirme une subsomption de classe (`SubClassOf(Child, Parent)`) |
| `@owl2_disjoint_with([Other, ...])` | Déclaration `type` | Affirme une disjonction mutuelle (`DisjointClasses`) |
| `@owl2_property(domain = D, range = R, characteristic = [...])` | Déclaration `fn` | Déclare une propriété d’objet/de données avec domaine, image et caractéristiques algébriques (`Functional`, `InverseFunctional`, `Transitive`, `Symmetric`, …) |
| `@owl2_has_key([...])` | Déclaration `type` | Déclare un axiome de clé OWL 2 identifiant les instances par valeurs de propriété |

## 1. L’ontologie {#1-the-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// =================================================================
// Hiérarchie des classes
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
// Disjonction
// =================================================================

@owl2_class
@owl2_subclass_of(Pizza)
@owl2_disjoint_with([VegetarianPizza])
public type MeatPizza is { base: Text, toppings: List<Text> };

// =================================================================
// Propriétés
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
// Clé d'identification
// =================================================================

@owl2_class
@owl2_has_key(name)
public type NamedThing is { name: Text };
```

## 2. Exécuter le classifieur {#2-run-the-classifier}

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

La fermeture des ancêtres de `Margherita` inclut `VegetarianPizza` *et*
`CheesyPizza` parce que les deux ont été déclarés comme parents directs — le
classifieur parcourt la fermeture transitive de manière déterministe (ordre
`BTreeMap` / `BTreeSet` pour des diffs adaptés à la CI). Passez `--format json`
pour une sortie lisible par machine.

## 3. Vérification de cohérence {#3-consistency-check}

Une violation disjonction/sous-classe ou un cycle de sous-classes fait échouer
directement `verum audit --owl2-classify`. Par exemple, si une classe se déclare
à la fois sous-classe de `VegetarianPizza` et disjointe de celle-ci :

```verum
@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_disjoint_with([VegetarianPizza])
public type ContradictoryPizza is { base: Text, toppings: List<Text> };
```

… le classifieur signale l’incohérence et quitte avec un code non nul :

```text
warning: 1 disjoint/subclass violation(s) — the ontology is inconsistent:
    · ContradictoryPizza disjoint from VegetarianPizza but ContradictoryPizza ⊑* VegetarianPizza

error: OWL 2 classification graph is inconsistent — 0 cycle(s), 1 disjoint/subclass violation(s).
```

La même passe de graphe vérifie les chaînes transitives de sous-classes (par
exemple `A ⊑ B ⊑ C` où `A` est disjointe de `C`) ainsi que les cycles de
sous-classes (`A ⊑* A`). Aucune vérification à l’exécution n’est générée.

## 4. Requête de subsomption {#4-subsumption-query}

Parce que `x is Ident` en Verum est un filtrage par motif (un identifiant non
qualifié sur un type enregistrement lie donc une variable plutôt que de tester
l’appartenance nominale à une classe OWL 2), exprimez les vérifications de classe
OWL 2 à l’aide de prédicats explicites ou de variantes de type somme :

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

La décharge `@verify(formal)` consulte les axiomes du cadre OWL 2
(l’encodage SMT `subClassOf` / `disjointClasses`) ainsi que le vérificateur
de types au niveau des valeurs de Verum.

## 5. count_o sur un domaine fini {#5-counto-on-a-finite-domain}

Lorsque l’univers est petit et explicite, `count_o` s’exécute au moment de
la vérification :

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
requiert le témoin de domaine fini (`pizzas`) sur le site d’appel — la
sémantique directe d’OWL 2 fonctionne en monde ouvert conformément au §5.6
du W3C, de sorte que Verum ne ferme pas implicitement l’univers pour
effectuer un raisonnement de cardinalité. Utilisez `assert_finite_domain`
du même module lorsqu’un témoin manquant doit échouer bruyamment avec
`E_OWL2_UNBOUNDED_COUNT`.

Pour les requêtes non bornées, `count_o_unbounded` retourne `Maybe.None`
avec `E_OWL2_UNBOUNDED_COUNT` comme diagnostic — *à moins* que le type de
raffinement environnant ne porte une borne de cardinalité explicite (par ex.
`{x : Int | x ≤ K ∧ x = count_o(_, P)}`), auquel cas le vérificateur délègue
à la recherche de modèle fini SMT (Finite Model Finding) et récupère le compte à
partir du modèle fini découvert. Voir
[Vérification → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)
pour le contrat du répartiteur et le résultat à quatre variantes
(`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`).

## 6. Aller-retour avec Protégé / HermiT / Pellet {#6-round-trip-with-protégé-hermit-pellet}

Les déclarations `@owl2_*` du projet s’exportent vers la syntaxe
fonctionnelle OWL 2 (Functional-Style Syntax ; chemin de sortie par défaut
`certificates/owl2-fs/export.ofn` ; passez `-o` pour choisir un chemin) :

```bash
verum export --to owl2-fs -o pizza.ofn
```

Le fichier `pizza.ofn` émis est exploitable par Protégé, HermiT, Pellet,
ELK, FaCT++, Konclude — tout raisonneur prenant en charge OWL 2 FS.
L’import en sens inverse est symétrique (par défaut `<input>.vr`, ou passez
`-o`) :

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

Après réimportation, exécutez `verum audit --owl2-classify` (éventuellement
avec `--format json`) pour vérifier que la hiérarchie de classification et
les contrôles de cohérence correspondent, ainsi que `verum audit
--framework-axioms` pour énumérer l’empreinte de dépendances
`@framework(owl2_fs, ...)` du projet.

## 7. Références croisées {#7-cross-references}

- **[Vérification → Intégration OWL 2](/fr/docs/verification/owl2)** —
  le paquet complet d’axiomes de cadre + la traduction DS2HOL-1.
- **[Vérification → axiomes de cadre](/fr/docs/verification/framework-axioms)**
  — l’inventaire d’axiomes de cadre de la bibliothèque standard dans
  `core/math/frameworks/` auquel `owl2_fs` participe.
- **[stdlib → interopérabilité théorique](/fr/docs/stdlib/theory-interop)** —
  la traduction inter-cadres `bridges/owl2_to_htt.vr`.
- **[Livre de recettes → Outil CLI](/fr/docs/cookbook/cli-tool)** — empaqueter une
  application Verum dans un binaire CLI.
