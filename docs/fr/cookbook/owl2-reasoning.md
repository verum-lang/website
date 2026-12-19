---
title: "Raisonnement OWL 2 — classification, cohérence, subsomption"
description: "Une petite ontologie de style Pizza en Verum. Classifiez la hiérarchie, vérifiez la cohérence, interrogez la subsomption — le tout depuis la même source que le noyau de confiance revérifie."
locale: "fr"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "257f3de6b609f8f5"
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
// Clé d'identification
// =================================================================

@owl2_class
@owl2_has_key(name)
public type NamedThing is { name: Text };
```

## 2. Exécuter le classifieur {#2-run-the-classifier}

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

La fermeture des ancêtres de `Margherita` inclut `VegetarianPizza` *et*
`CheesyPizza` parce que les deux ont été déclarés comme parents directs — le
classifieur parcourt la fermeture transitive de manière déterministe (ordre
BTreeSet pour des diffs adaptés à la CI).

## 3. Vérification de cohérence {#3-consistency-check}

Une violation de cohérence apparaît dès la compilation. Si nous ajoutons :

```verum
@owl2_class
@owl2_subclass_of(MeatPizza)
@owl2_subclass_of(VegetarianPizza)
public type Paradox is { ... };
```

… l’audit signale :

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

La violation est interceptée par [`AP-023
FoundationForgery`](/fr/docs/architecture-types/anti-patterns/articulation#ap-023) ;
aucune vérification à l’exécution n’est générée.

## 4. Requête de subsomption {#4-subsumption-query}

```verum
@verify(formal)
public fn is_vegetarian(p: Pizza) -> Bool
    where ensures (result == true => p is VegetarianPizza)
{
    p is VegetarianPizza
}
```

La décharge `@verify(formal)` consulte les axiomes du cadre OWL 2
(l’encodage SMT `subClassOf` / `disjointClasses`) ainsi que le vérificateur
de types au niveau des valeurs de Verum. La post-condition `result ==
true => p is VegetarianPizza` est admise par la couche SMT parce que
`VegetarianPizza ⊏ Pizza` figure dans le paquet d’axiomes du cadre — la
preuve tient en deux lignes de consultation de la hiérarchie de classes.

## 5. count_o sur un domaine fini {#5-counto-on-a-finite-domain}

Lorsque l’univers est petit et explicite, `count_o` s’exécute au moment de
la vérification :

```verum
mount core.math.frameworks.owl2_fs.count;

let pizzas: List<Pizza> = [margherita, four_cheese, pepperoni];

let veg_count: Int = count_o(pizzas, |p| p is VegetarianPizza);
// → 2 (margherita + four_cheese)
```

Le témoin (`pizzas`) est requis sur le site d’appel — la sémantique directe
d’OWL 2 fonctionne en monde ouvert conformément au §5.6 du W3C, de sorte que Verum
ne ferme pas implicitement l’univers pour effectuer un raisonnement de cardinalité.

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

La même source s’exporte vers la syntaxe fonctionnelle OWL 2 (Functional-Style Syntax) :

```bash
$ verum export --to owl2-fs pizza.vr
exported → pizza.ofn
```

Le fichier `pizza.ofn` émis est exploitable par Protégé, HermiT, Pellet,
ELK, FaCT++, Konclude — tout raisonneur prenant en charge OWL 2 FS.
L’import en sens inverse est symétrique :

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

L’identité de l’aller-retour est vérifiée au moment de l’audit via
`verum audit --round-trip --by-lineage owl2_fs`. Un aller-retour fidèle est la
prémisse de correction pour l’accord d’inférence entre outils ; la chronique
d’audit enregistre le verdict pour chaque ontologie.

## 7. Références croisées {#7-cross-references}

- **[Vérification → Intégration OWL 2](/fr/docs/verification/owl2)** —
  le paquet complet d’axiomes de cadre + la traduction DS2HOL-1.
- **[Vérification → axiomes de cadre](/fr/docs/verification/framework-axioms)**
  — l’inventaire des 11 paquets / 71 axiomes auquel `owl2_fs` participe.
- **[stdlib → interopérabilité théorique](/fr/docs/stdlib/theory-interop)** —
  la traduction inter-cadres `bridges/owl2_to_htt.vr`.
- **[ATS-V → AP-023 FoundationForgery](/fr/docs/architecture-types/anti-patterns/articulation#ap-023)**
  — la violation de cohérence illustrée par cette recette.
- **[Livre de recettes → Outil CLI](/fr/docs/cookbook/cli-tool)** — empaqueter une
  application Verum dans un binaire CLI.
