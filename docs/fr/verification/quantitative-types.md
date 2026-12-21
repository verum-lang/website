---
sidebar_position: 22
title: "Types quantitatifs (Atkey QTT)"
description: "Documentation Verum : Types quantitatifs (Atkey QTT)."
locale: "fr"
canonicalId: "verification/quantitative-types"
canonicalSha256: "a7c364a6b345e8b0"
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
public fn consume_handle(@quantity(1) handle: FileHandle) -> Result<Bytes>;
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
`@quantity(infinity)`) sont **rejetées** à l’analyse syntaxique — l’acceptation
silencieuse d’une faute de frappe constituerait une faille de sûreté.

### 2.2 Chemins de rejet {#2-2-reject-paths}

| Entrée | Résultat |
|---|---|
| `@quantity(2)` | rejeté — `2` n’est pas dans `{0, 1, omega}` |
| `@quantity(affine)` | rejeté — `affine` est un modificateur *au niveau du type* (voir §6), mais pas une quantité de lieur dans Atkey QTT |
| `@quantity` (sans arguments) | rejeté — argument requis manquant |
| `@quantity(0, 1)` | rejeté — exactement un argument requis |
| `@inline(0)` | inerte — `from_attribute` retourne `None` car le nom de l’attribut n’est pas `quantity` |

Chaque chemin de rejet ci-dessus est couvert par des jeux de tests de
l’analyseur dans la suite de tests de gestion des attributs du compilateur, de
sorte que l’ajout d’un nouvel alias (ou l’acceptation d’une nouvelle forme)
exige à la fois une modification du code et un test compagnon.

---

## 3. Exemples détaillés {#3-worked-examples}

### 3.1 Linéarité des descripteurs de fichiers (q=1) {#3-1-file-handle-linearity-q-1}

```verum
@quantity(1)
public fn consume_file(@quantity(1) f: FileHandle) -> Bytes {
    let bytes = read_all(f);   // f utilisé exactement une fois — VALIDE
    bytes
}

// REJETÉ par l'application V2 :
public fn double_use(@quantity(1) f: FileHandle) -> (Bytes, Bytes) {
    let a = read_all(f.clone());
    let b = read_all(f);          // E_LINEAR_DOUBLE_USE — f utilisé deux fois
    (a, b)
}

// REJETÉ par l'application V2 :
public fn never_use(@quantity(1) f: FileHandle) -> Int {
    42                            // E_LINEAR_NEVER_USED — f jamais référencé
}
```

### 3.2 Largeur fantôme (q=0) {#3-2-phantom-width-q-0}

```verum
public fn fixed_width<@quantity(0) Width: Int>(buf: [Byte; Width]) -> Hash {
    // Width est un indice à la compilation — utilisé dans le type, jamais à l'exécution.
    // Entièrement effacé du code généré.
    sha256_of(buf)
}

// REJETÉ par l'application V2 :
public fn leak_width<@quantity(0) Width: Int>(buf: [Byte; Width]) -> Int {
    Width                          // E_ERASED_AT_RUNTIME — Width a q=0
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

## 4. Application : ce qui se passe aujourd’hui et ce qui est visé {#4-enforcement-what-happens-today-and-what-is-intended}

:::warning{title="Ce que le compilateur fait aujourd’hui avec `@quantity`"}

Vérifié sur le compilateur livré. `@quantity` ne figure pas dans la table des
attributs de l’analyseur syntaxique, de sorte que chaque utilisation — légale
ou non — reçoit la même réponse et la vérification s’achève :

```verum
fn consume(@quantity(1) handle: Int) -> Int { handle }
// warning<W0400>: unknown attribute `@quantity`
// …et le programme s'exécute en affichant 3 pour consume(3).
```

- **L’emplacement n’est pas vérifié.** `@quantity(1)` sur une *fonction* — un
  emplacement illégal selon les propres règles de cette page — déclenche le
  même avertissement, et rien de plus.
- **L’argument n’est pas vérifié.** `@quantity(zzz_not_a_quantity)` est accepté
  à l’identique ; aucun diagnostic ne mentionne cette orthographe.
- **Les formes nues ne sont pas analysées.** `@1` donne
  `error<E013>: invalid attribute: missing attribute name after @`.
- **Aucun des trois diagnostics de décompte d’utilisations ne se déclenche.** Un
  paramètre `@quantity(1)` utilisé deux fois, un autre jamais utilisé et un
  paramètre `@quantity(0)` lu à l’exécution produisent chacun l’avertissement
  W0400 et rien d’autre. Cela est cohérent avec le déploiement par étapes
  décrit ci-dessous — indiqué ici afin qu’un lecteur ne le teste pas et n’en
  conclue pas que son annotation a été acceptée.

Le versant système de types est réel et distinct : `verum_types` comporte un
type `Quantity` et un parcours d’utilisation QTT, et l’inférence lit bien
l’attribut. Ce qui manque est l’enregistrement dans le frontal qui ferait de
`@quantity` une surface vérifiée. Tout ce qui suit décrit la discipline visée.
:::

La discipline visée est **consultative au niveau du lieur et imposée au niveau
de la surface** :

- La grammaire complète du §3 — formes nues `@0` / `@1` / `@ω`, forme longue
  `@quantity(...)` et chaque emplacement légal ou illégal — est analysée par
  le frontal, validée et remontée via des diagnostics sur les formes illégales.
- L’annotation est préservée jusqu’à l’IR, de sorte que l’information
  quantitative soit disponible pour les consommateurs en aval (noyau,
  génération de code) même lorsque le parcours de linéarité au niveau du corps
  ne s’exécute pas encore.
- `verum check src/` accepte toute annotation `@quantity(...)` légale sur les
  positions de paramètre et rejette les emplacements illégaux.

Les diagnostics de *décompte d’utilisations* au niveau du corps
(`E_LINEAR_DOUBLE_USE`, `E_LINEAR_NEVER_USED`, `E_ERASED_AT_RUNTIME`) sont
calculés par une passe de suivi de linéarité qui parcourt le corps de la
fonction après la vérification des types. Le parcours suit McBride 2016 §3 —
comptant les occurrences syntaxiques de chaque variable liée, sommant le long
des règles structurelles et exigeant que le filtrage par motif consomme le
lieur linéaire *exactement une fois le long de chaque chemin*. La passe est
échelonnée derrière la discipline de surface afin que les programmes annotés
avec `@quantity(...)` restent valides tout au long du déploiement.

---

## 5. Interaction avec les autres fonctionnalités du système de types {#5-interaction-with-other-type-system-features}

### 5.1 Sous-types de raffinement {#5-1-refinement-subtypes}

La quantité se compose orthogonalement avec les sous-types de raffinement — la
quantité suit le *nombre d’utilisations* tandis que le raffinement suit le
*prédicat de valeur*. Les deux peuvent décorer le même lieur :

```verum
public fn read_bounded(@quantity(1) buf: Vec<Byte>{len(it) <= 4096}) -> Bytes;
```

La règle `K-Refine` du noyau (§7.3) et la passe de suivi de linéarité (§4.2
ci-dessus) opèrent sur le même nœud AST sans interaction.

### 5.2 Raffinement de la capacité linéaire {#5-2-refinement-of-the-linear-capability}

Une capacité `q=1` munie d’un raffinement restreint encore davantage le site
d’utilisation :

```verum
public fn debit_account(
    @quantity(1) tx: Transaction{state == Open},
    amount: Int,
) -> Transaction{state == Closed};
```

La discipline linéaire garantit que la transaction est consommée *exactement
une fois* (pas de double dépense) ; le raffinement garantit que l’état vaut
`Open` à l’entrée et `Closed` à la sortie. La combinaison offerte par Verum
réunit ce que F\* et Liquid Haskell font chacun séparément.

### 5.3 Sécurité mémoire CBGR {#5-3-cbgr-memory-safety}

Les types quantitatifs complètent CBGR (références générationnelles à capacités,
§15.1) à une autre couche : CBGR impose la sécurité mémoire *temporelle* (aucun
accès après libération) ; la quantité impose une discipline de *ressources*
(utiliser exactement une fois). Une fonction peut prendre à la fois une
référence CBGR et une valeur linéaire :

```verum
public fn write_through(
    @quantity(1) handle: FileHandle,
    buf: &checked [u8],
) -> Result<()>;
```

### 5.4 Effets / système de contextes {#5-4-effect-context-system}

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
| `affine type Foo { ... }` (ou `linear`) | déclaration de type | par type | les valeurs du type Foo sont consommables au plus une fois / exactement une fois |
| `fn f(@quantity(1) x: T)` | par lieur | par paramètre | cette liaison spécifique de `x` est exactement-une-fois |

Le modificateur au niveau du type (`affine type Foo` ou `linear type Foo`)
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
verum check src/                     # analyse et valide chaque @quantity(...)
verum verify src/                    # diagnostics de linéarité au niveau du corps
verum audit --epsilon                # @enact (Actic) est indépendant de la quantité
```

`verum audit --kernel-rules` énumère les règles du noyau actuellement en
vigueur ; la règle de linéarité (`K-Quant`) rejoint cette liste une fois que
la passe au niveau du corps l’active pour un module.

---

## 8. Bibliographie {#8-reading-list}

- Atkey, R. 2018. *Syntax and Semantics of Quantitative Type Theory.*
  LICS 2018. — le calcul QTT que suit la surface de Verum.
- McBride, C. 2016. *I Got Plenty o' Nuttin'.* — le traitement opérationnel de
  `q ∈ {0, 1, ω}` ainsi que les règles de liaison par motif utilisées par
  l’application V2.
- Atkey & Krishnaswami 2015. *Combining Linearity and Dependency.*
  — interaction avec les types dépendants.
- Mai, Y. 2017. *On Strict Linearity.* — la discipline de linéarité (`q=1`
  strictement, sans relâchement vers affine) que Verum adopte par défaut.

---

## 9. Lectures complémentaires sur Verum {#9-further-verum-reading}

- [Noyau de confiance](trusted-kernel.md) — la couche d’invariants au niveau du
  noyau avec laquelle la vérification de quantité V2 s’intégrera.
- [Réflexion des raffinements](refinement-reflection.md) — les sous-types de
  raffinement se combinent orthogonalement avec la quantité.
- [CBGR](../language/cbgr.md) — sécurité mémoire à l’exécution ; complète la
  quantité à une autre couche.
- 
  — la source normative de cette page.
