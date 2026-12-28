---
sidebar_position: 22
title: "Types quantitatifs (Atkey QTT)"
description: "Documentation Verum : Types quantitatifs (Atkey QTT)."
locale: "fr"
canonicalId: "verification/quantitative-types"
canonicalSha256: "1d5cce058c71187d"
slug: "/fr/docs/verification/quantitative-types"
---

# Types quantitatifs — Atkey QTT dans Verum {#quantitative-types-atkey-qtt-in-verum}

> Chaque lieur en Verum peut déclarer une **quantité** `q ∈ {0, 1, ω}`
> contrôlant le nombre de fois que son corps peut utiliser la variable liée.
> Les trois niveaux — *effacé* (0), *linéaire* (1), *non restreint* (ω) —
> offrent un système de types unique qui subsume les indices fantômes, le
> suivi de capacités, la linéarité des descripteurs de fichiers et l’état
> fantôme à coût nul.


---

## Démarrage rapide {#quick-start}

Modélisez la possession de ressource à consommation unique en déplaçant une valeur dans une fonction consommatrice qui renvoie un nouveau reçu :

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

## 1. Les trois quantités {#1-the-three-quantities}

La théorie quantitative des types d’Atkey 2018 / McBride 2016 partitionne les
lieurs en trois **classes de ressources** :

| Quantité | Surface | Nombre d’utilisations | Présence à l’exécution | Cas d’usage |
|---|:-:|:-:|:-:|---|
| `Zero` | `@quantity(0)` | exactement 0 | effacée | indices fantômes, état fantôme, paramètres uniquement de spécification |
| `One` | `@quantity(1)` | exactement 1 | présente à l’exécution | descripteurs de fichiers, mutex, capacités, transactions |
| `Many` | `@quantity(omega)` | quelconque (≥0) | présente à l’exécution | valeur par défaut standard de programmation fonctionnelle |

La valeur par défaut du noyau Verum est `Many` — sans annotation de quantité
explicite, un lieur est non restreint, de sorte que tout code existant continue
de fonctionner. La quantité est *opt-in* ; les utilisateurs qui n’ont pas
besoin de linéarité ne paient aucun coût ergonomique.

---

## 2. Formes de surface {#2-surface-forms}

### 2.1 Attribut typé `@quantity(...)` {#2-1-quantity-typed-attribute}

La forme canonique est l’attribut `@quantity(...)`, attaché avant un paramètre :

```verum
public fn consume_handle(@quantity(1) handle: FileHandle) -> Result<Bytes, IoError>;
public fn fixed_width(@quantity(0) width: Int, value: Int) -> List<Int>;
public fn read_freely(@quantity(omega) x: Int) -> Int;
```

Trois formes de surface acceptées par l’analyseur de l’attribut `@quantity` :

| Forme | Exemple | Abaissement |
|---|---|---|
| Littéral entier | `@quantity(0)` / `@quantity(1)` | `Quantity.Zero` / `Quantity.One` |
| Identifiant de chemin | `@quantity(omega)`, `@quantity(linear)`, `@quantity(erased)` | analysé via `Quantity.parse` |
| Littéral chaîne | `@quantity("omega")` | analysé via `Quantity.parse` |

Alias reconnus par `Quantity.parse` :

| Orthographe | Se résout vers |
|---|---|
| `0`, `Zero`, `zero`, `erased` | `Quantity.Zero` |
| `1`, `One`, `one`, `linear` | `Quantity.One` |
| `omega`, `ω`, `Many`, `many`, `unrestricted` | `Quantity.Many` |

Les orthographes inconnues (`@quantity(2)`, `@quantity(affine)`,
`@quantity(infinity)`) sont **rejetées** par `QuantityAttr::from_attribute`
(qui renvoie `Maybe.None`) plutôt que d’être converties silencieusement vers
une autre quantité.

### 2.2 Chemins de rejet {#2-2-reject-paths}

| Entrée | Résultat |
|---|---|
| `@quantity(2)` | rejeté — `2` n’est pas dans `{0, 1, omega}` |
| `@quantity(affine)` | rejeté — `affine` est un modificateur *au niveau du type* (voir §6), mais pas une quantité de lieur dans Atkey QTT |
| `@quantity` (sans arguments) | rejeté — argument requis manquant |
| `@quantity(0, 1)` | rejeté — exactement un argument requis |
| `@inline(0)` | inerte — `from_attribute` retourne `Maybe.None` car le nom de l’attribut n’est pas `quantity` |

Chaque chemin de rejet ci-dessus est couvert par des jeux de tests de
l’analyseur dans la suite de tests de gestion des attributs du compilateur, de
sorte que l’ajout d’un nouvel alias (ou l’acceptation d’une nouvelle forme)
exige à la fois une modification du code et un test compagnon.

---

## 3. Exemples détaillés {#3-worked-examples}

### 3.1 Linéarité des descripteurs de fichiers (q=1) {#3-1-file-handle-linearity-q-1}

```verum
public fn consume_file(@quantity(1) f: FileHandle) -> Bytes {
    let bytes = read_all(f);   // f utilisé exactement une fois — VALIDE
    bytes
}

// Signalé par le vérificateur d'utilisation QTT (`ViolationKind::OverUse`) :
public fn double_use(@quantity(1) f: FileHandle) -> (Bytes, Bytes) {
    let a = read_all(f.clone());
    let b = read_all(f);          // OverUse — f utilisé deux fois
    (a, b)
}

// Signalé par le vérificateur d'utilisation QTT (`ViolationKind::UnderUse`) :
public fn never_use(@quantity(1) f: FileHandle) -> Int {
    42                            // UnderUse — f jamais référencé
}
```

### 3.2 Largeur fantôme (q=0) {#3-2-phantom-width-q-0}

```verum
public fn fixed_width<Width: meta Int>(buf: [Byte; Width]) -> Hash {
    // Width est un paramètre `meta` à la compilation (automatiquement Quantity::Zero) —
    // utilisé dans le type, entièrement effacé du code généré.
    sha256_of(buf)
}

// Signalé par le vérificateur d'utilisation QTT (`ViolationKind::ErasedUsedAtRuntime`) :
public fn leak_width<Width: meta Int>(buf: [Byte; Width]) -> Int {
    Width                          // ErasedUsedAtRuntime — Width a q=0
                                   // et ne peut pas apparaître en position
                                   // de valeur (computationnelle).
}
```

### 3.3 Par défaut (q=ω) {#3-3-default-q-ω}

```verum
// Non restreint — équivalent à l'absence d'annotation.
public fn add_self(@quantity(omega) x: Int) -> Int { x + x }

// Par défaut (sans annotation), c'est aussi q=ω. Les fonctions existantes restent légales :
public fn id<T>(x: T) -> T { x }    // x a q=ω implicite
```

### 3.4 Quantités mixtes {#3-4-mixed-quantities}

```verum
public fn protocol_step(
    @quantity(0) state_invariant: Int,        // effacé
    @quantity(1) capability:      Capability, // linéaire
    @quantity(omega) message:     Message,    // non restreint
) -> NewState {
    consume(capability);                       // linéaire : utilisé une fois
    log(message);                              // ω : nombre quelconque
    log(message);                              // (toujours légal)
    next(message)                              // (et encore)
}
```

---

## 4. Application et comportement du frontal {#4-enforcement-current-behavior-and-design}

:::warning{title="Enregistrement dans le frontal et vérification consultative d’utilisation"}

`@quantity` est enregistré dans la table des attributs connus de l’analyseur
syntaxique (`crates/verum_fast_parser/src/attr_validation.rs`), de sorte que
`@quantity(...)` ne déclenche pas d’avertissement d’attribut inconnu (`W0400`).
Les limites d’application sont les suivantes :

- **L’emplacement cible n’est pas restreint dans `attr_validation.rs`.**
  Placer `@quantity(...)` sur un élément autre qu’un paramètre n’est pas rejeté
  par la validation des attributs.
- **Les arguments non reconnus retombent sur `Quantity::Omega`.**
  `QuantityAttr::from_attribute` (`crates/verum_ast/src/attr/typed.rs`) renvoie
  `Maybe::None` pour les orthographes inconnues ou une arité erronée ; lorsque
  l’inférence de types appelle `extract_quantity_from_attrs`
  (`crates/verum_types/src/infer/helpers.rs`), un paramètre dépourvu d’un
  `@quantity(...)` analysé valide prend par défaut la valeur non restreinte
  (`Quantity::Omega`) sans interrompre la compilation.
- **Les formes numériques nues ne sont pas analysées.** `@0` et `@1` échouent
  dans l’analyseur syntaxique avec
  `error<E013>: invalid attribute: missing attribute name after @` ; utilisez la
  forme d’attribut `@quantity(...)`.
- **La vérification d’utilisation dans le corps émet des avertissements consultatifs.**
  Après l’inférence de types du corps de fonction
  (`crates/verum_types/src/infer/modules/function_scope.rs`), le compilateur enregistre les
  paramètres génériques `meta` comme `Quantity::Zero` et les paramètres
  ordinaires à partir de `@quantity(...)`, parcourt les instructions et les
  expressions terminales (`walk_stmt_for_qtt_usage` et `qtt_walker::walk_expr`),
  et valide l’utilisation via `verum_types::qtt_usage::check_usage`. Les
  violations (`OverUse`, `UnderUse`, `BranchDisagreement`,
  `ErasedUsedAtRuntime`) sont émises sous forme d’avertissements de trace
  consultatifs plutôt que d’erreurs bloquantes de compilation.
:::

En interne, `verum_types::ty::Quantity` représente `Zero`, `One`, `Omega`,
`AtMost(n)` et `Graded(n)` aux côtés de `Type::Quantified { inner, quantity }`.
Le traqueur d’utilisation autonome dans `crates/verum_types/src/qtt_usage.rs`
suit McBride 2016 : la composition séquentielle additionne les compteurs
d’exécution observés, la composition par branchement (`if` / `match`) prend le
maximum dans le pire cas sur les branches, et `assert_branches_agree` vérifie
que les liaisons linéaires (`One`) sont consommées avec le même compteur dans
chaque branche.

---

## 5. Interaction avec les autres fonctionnalités du système de types {#5-interaction-with-other-type-system-features}

### 5.1 Sous-types de raffinement {#5-1-refinement-subtypes}

La quantité se compose orthogonalement avec les sous-types de raffinement — la
quantité suit le *nombre d’utilisations* tandis que le raffinement suit le
*prédicat de valeur*. Les deux peuvent décorer le même lieur :

```verum
public fn read_bounded(@quantity(1) buf: List<Byte> { self.len() <= 4096 }) -> Bytes;
```

La vérification de raffinement (`K-Refine` dans `verum_kernel`) et le parcours
d’utilisation QTT (`verum_types::qtt_usage`) opèrent sur le même nœud AST sans
interaction.

### 5.2 Raffinement de la capacité linéaire {#5-2-refinement-of-the-linear-capability}

Une capacité `q=1` munie d’un raffinement restreint encore davantage le site
d’utilisation :

```verum
public fn debit_account(
    @quantity(1) tx: Transaction { self.state == TxState.Open },
    amount: Int,
) -> Transaction { self.state == TxState.Closed };
```

La discipline linéaire garantit que la transaction est consommée *exactement
une fois* (pas de double dépense) ; le raffinement garantit que l’état vaut
`TxState.Open` à l’entrée et `TxState.Closed` à la sortie. La combinaison offerte par Verum
réunit ce que F\* et Liquid Haskell font chacun séparément.

### 5.3 Sécurité mémoire CBGR {#5-3-cbgr-memory-safety}

Les types quantitatifs complètent CBGR (références générationnelles à capacités)
à une autre couche : CBGR impose la sécurité mémoire *temporelle* (aucun
accès après libération) ; la quantité impose une discipline de *ressources*
(utiliser exactement une fois). Une fonction peut prendre à la fois une
référence CBGR et une valeur linéaire :

```verum
public fn write_through(
    @quantity(1) handle: FileHandle,
    buf: &checked [Byte],
) -> Result<(), IoError>;
```

### 5.4 Système de contextes {#5-4-context-system}

La quantité est **indépendante** du système de contextes `using [...]`. Un
lieur linéaire peut provenir d’un appel de fonction lié à un contexte :

```verum
public fn dispense(@quantity(1) cap: SerialCap) -> Bytes
    using [Logger]
{
    log("dispensing");
    consume(cap)
}
```

Le graphe des contextes à l’exécution est entièrement séparé du graphe de
linéarité des lieurs.

---

## 6. Différence avec les modificateurs au niveau du type `affine` / `linear` {#6-difference-from-affine-linear-type-level-modifiers}

Verum dispose de *deux* surfaces liées à la linéarité, faciles à confondre :

| Surface | Couche | Granularité | Ce qu’elle suit |
|---|---|---|---|
| `type affine Foo is { ... };` (ou `type linear`) | déclaration de type | par type | les valeurs du type `Foo` sont consommables au plus une fois / exactement une fois |
| `fn f(@quantity(1) x: T)` | par lieur | par paramètre | cette liaison spécifique de `x` est exactement-une-fois |

Le modificateur au niveau du type (`type affine Foo` ou `type linear Foo`)
contraint le *contrat de destruction du type* — chaque valeur d’un type affine
porte la même règle « au plus une fois » tout au long de sa durée de vie.

La quantité au niveau du lieur (`@quantity(N)` selon cette page) contraint *ce
site d’utilisation spécifique* — différents paramètres d’une même fonction
peuvent avoir des quantités différentes même si leurs types sont identiques.

Les deux surfaces sont **orthogonales** — une fonction peut prendre un
argument de type affine avec `q=ω` (la fonction utilise librement la valeur ;
l’*appelant* doit toujours satisfaire la règle d’au-plus-une-fois globalement)
ou un type non affine avec `q=1` (cette occurrence spécifique dans cette
fonction est linéaire ; les autres sites d’appel de valeurs de ce type ne sont
pas contraints).

---

## 7. Flux de travail CLI {#7-cli-workflow}

```bash
verum check                          # analyse @quantity(...) et exécute le parcours d'utilisation QTT post-inférence
verum verify                         # exécute la vérification formelle sur les contrats et raffinements dans le projet
verum verify src/main.vr             # vérifie un unique fichier .vr
verum audit --epsilon                # @enact (Actic) est indépendant de la quantité
```

`verum audit --kernel-rules` énumère les 38 règles d’inférence implémentées par
`verum_kernel` ; la vérification d’utilisation des quantités réside dans
`verum_types::qtt_usage` en tant que passe du vérificateur de types plutôt que
comme règle d’inférence distincte du noyau.

---

## 8. Bibliographie {#8-reading-list}

- Atkey, R. 2018. *Syntax and Semantics of Quantitative Type Theory.*
  LICS 2018. — le calcul QTT que suit la surface de Verum.
- McBride, C. 2016. *I Got Plenty o' Nuttin'.* — le traitement opérationnel de
  `q ∈ {0, 1, ω}` ainsi que les règles de liaison par motif utilisées par
  le contrôle de linéarité au niveau du corps.
- Atkey & Krishnaswami 2015. *Combining Linearity and Dependency.*
  — interaction avec les types dépendants.
- Mai, Y. 2017. *On Strict Linearity.* — la discipline de linéarité (`q=1`
  strictement, sans relâchement vers affine) que Verum adopte par défaut.

---

## 9. Lectures complémentaires sur Verum {#9-further-verum-reading}

- [Noyau de confiance](trusted-kernel.md) — la couche d’invariants au niveau du
  noyau qui s’intègre à la vérification de quantité au niveau du corps.
- [Réflexion des raffinements](refinement-reflection.md) — les sous-types de
  raffinement se combinent orthogonalement avec la quantité.
- [CBGR](../language/cbgr.md) — sécurité mémoire à l’exécution ; complète la
  quantité à une autre couche.
