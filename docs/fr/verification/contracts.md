---
sidebar_position: 4
title: Contrats
description: "Documentation Verum : Contrats."
locale: "fr"
canonicalId: "verification/contracts"
canonicalSha256: "a36631c539087c01"
slug: "/fr/docs/verification/contracts"
---

# Contrats {#contracts}

Les contrats attachent des préconditions, des postconditions et des
invariants aux fonctions et aux boucles. Ils constituent le pont entre
« je pense que cela est vrai » et « le compilateur a prouvé que cela est
vrai ».

:::note{title="verum check n’exécute pas la passe d’obligations SMT"}
`verum check` effectue la vérification de types et, pour tout ce qu’il ne
peut pas décharger statiquement, se rabat sur une assertion à l’exécution —
il n’invoque pas le solveur et ne peut donc signaler aucune violation de
contrat. `verum verify` est le point d’entrée dédié qui décharge les
obligations `requires`/`ensures`/de raffinement via SMT et peut échouer
sur celles-ci. Si vous essayez d’observer une violation de contrat et que
`verum check` ne signale rien, c’est attendu — utilisez `verum verify`.
:::

## Choisir une forme de contrat {#choosing-a-contract-form}

| Forme | Attachée à | Idéale pour |
|---|---|---|
| Type de raffinement (`Int { self != 0 }`) | Définition de type ou paramètre | Invariants qui accompagnent la valeur partout où elle est transmise ou stockée |
| `requires` | Signature de fonction | Préconditions reliant plusieurs arguments (par ex. `lo <= hi`, `idx < xs.len()`) |
| `ensures` | Signature de fonction | Postconditions sur `result` et relations avec les entrées |
| `old(expr)` | À l’intérieur d’`ensures` | Relier l’état modifié après appel à l’état avant appel (par ex. `self.len == old(self.len) + 1`) |
| `invariant` / `decreases` | Boucles `while` / `for` et récursion | Propriétés inductives de boucle et mesures de terminaison bien fondées |

## Démarrage rapide — succès vs contre-exemple {#quick-start}

Écrivez une fonction dotée d’une précondition et d’une postcondition, puis
exécutez `verum verify` pour que le solveur SMT prouve (ou réfute) l’obligation :

```verum
@verify(formal)
fn clamp_nonneg(x: Int, hi: Int) -> Int
    requires hi >= 0
    ensures  result >= 0 && result <= hi
{
    if x < 0 { 0 } else if x > hi { hi } else { x }
}
```

L’exécution de `verum verify` décharge la postcondition pour toutes les entrées
satisfaisant `hi >= 0` :

```bash
$ verum verify src/clamp.vr
  ✓ clamp_nonneg — 1 obligation proved (formal, 4 ms)
```

Si vous cassez la branche `else if` (`if x < 0 { 0 } else { x }`), le solveur
produit un contre-exemple concret au lieu d’un bogue silencieux à l’exécution :

```bash
$ verum verify src/clamp.vr
  ✗ clamp_nonneg — postcondition `result <= hi` falsified
    counterexample: x = 1, hi = 0  →  result = 1
```

### Vérification de contrat exécutable {#runnable-contract-check}

Exécutez une fonction protégée par des clauses `requires` et `ensures` que le vérificateur contrôle avant l’exécution :

```verum
/// Function contracts with `requires`, `ensures`, and a verified integer bound.
fn withdraw(balance: Int, amount: Int) -> Int
    requires balance >= 0 && amount >= 0 && amount <= balance
    ensures result >= 0 && result == balance - amount
{
    balance - amount
}

fn main() {
    let left = withdraw(500, 125);
    assert_eq(left, 375);
    print(f"contract verified: remaining balance = {left}");
}
```

## Syntaxe des clauses en un coup d’œil {#clause-syntax-at-a-glance}

Verum accepte les clauses de contrat sous deux formes équivalentes.

**Forme nue** — chaque mot-clé de clause introduit un ou plusieurs prédicats
séparés par des virgules (`requires_clause` / `ensures_clause` dans
`grammar/verum.ebnf`). Répéter le mot-clé sur sa propre ligne est la convention
utilisée dans toute la bibliothèque standard et dans les spécifications de
conformité VCS sous `vcs/specs/L1-core/proof/contracts/` :

```verum
fn foo(...) -> T
    requires pre1
    requires pre2
    ensures  post1
    ensures  post2
{
    body
}
```

Les listes séparées par des virgules sur une même clause `requires` ou
`ensures` (par ex. `requires pre1, pre2` ou `ensures post1, post2`) sont
analysées par la même règle et mises en conjonction de façon identique.

**Forme `where`** — acceptée pour les postconditions (`where ensures expr`) :

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Notez que `where requires` ne passe pas l’analyse syntaxique — écrivez toujours
les préconditions avec le mot-clé nu `requires` dans la signature.

## `requires` — préconditions {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Préconditions multiples : vous pouvez soit répéter le mot-clé `requires`, soit
séparer les prédicats par des virgules sur une unique clause `requires` :

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

Sémantiquement, les clauses `requires` sont supposées comme hypothèses lors de
la vérification du corps de la fonction appelée et énoncent la précondition
attendue des appelants.

:::note{title="Frontière actuelle d’application côté appelant"}
`verum verify` suppose les clauses `requires` lors de la vérification du corps
de l’appelé, mais la décharge côté appelant des clauses `requires` à travers
des sites d’appel arbitraires n’est pas encore appliquée uniformément.
Lorsqu’un rejet immédiat au site d’appel est requis, attachez un type de
raffinement directement au paramètre (tel que `b: Int { self != 0 }`) ou
protégez l’appel explicitement.
:::

Les préconditions se composent naturellement avec les types de
raffinement. Ce qui précède est équivalent à :

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Préférez la forme par raffinement lorsque la précondition concerne un
seul paramètre ; préférez la clause `requires` lorsqu’elle porte sur
plusieurs paramètres ou référence un état externe :

```verum
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount,
             from != to
{ ... }
```

## `ensures` — postconditions {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Chaque clause `ensures` accepte une ou plusieurs expressions booléennes
séparées par des virgules ; répéter `ensures` met toutes les postconditions en
conjonction. `result` désigne la valeur de retour.

## `invariant` et `decreases` de boucle {#loop-invariant-and-decreases}

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    invariant forall i in 0..lo. xs[i] < key
    invariant forall i in hi..xs.len(). xs[i] > key
    decreases hi - lo
{
    ...
}
```

- **`invariant`** est vrai à l’entrée et après chaque itération.
- **`decreases`** est une mesure bien fondée qui décroît strictement à
  chaque itération — prouve la terminaison.

Sans `decreases` explicite, le compilateur tente d’en inférer un à partir
de la forme de la boucle (`while i < n` avec `i += 1`). Lorsque
l’inférence échoue, vous le fournissez.

## `throw` et le cadre d’erreur {#throw-and-the-error-frame}

Une fonction avec `throws(E)` s’engage sur un contrat pour ses cas
d’erreur :

```verum
fn parse_u32(s: Text) throws(ParseError) -> Int
    ensures result >= 0
    ensures result <= U32_MAX
{
    let n: Int = s.parse_int()?;
    if n < 0 || n > U32_MAX {
        throw ParseError.OutOfRange;
    }
    n
}
```

## `forall` / `exists` dans les contrats {#forall-exists-in-contracts}

Les quantificateurs bornés sont de première classe :

```verum
fn all_positive(xs: &List<Int>) -> Bool
    ensures result == (forall i in 0..xs.len(). xs[i] > 0)
{
    xs.iter().all(|x| *x > 0)
}
```

Les quantificateurs non bornés (`forall i: Int. ...`) sont autorisés mais
peuvent dégrader les performances de preuve ; le solveur aura souvent
besoin de déclencheurs (*triggers*).

## `old()` — référence à l’état antérieur {#old-referring-to-prior-state}

Dans les postconditions des méthodes qui mutent, `old(self.field)`
désigne la valeur du champ à l’entrée de l’appel :

```verum
fn push(&mut self, x: T)
    ensures self.len() == old(self.len()) + 1
    ensures self[old(self.len())] == x
{ ... }
```

## Héritage des contrats {#contract-inheritance}

Un protocole peut déclarer des contrats ; les implémentations doivent les
satisfaire :

```verum
type Stack<T> is protocol {
    fn push(&mut self, x: T)
        ensures self.len() == old(self.len()) + 1;

    fn pop(&mut self) -> Maybe<T>
        ensures match result {
            Maybe.Some(_) => self.len() == old(self.len()) - 1,
            Maybe.None    => self.len() == 0 && old(self.len()) == 0,
        };
};
```

Chaque `implement Stack<T> for X` est tenu de satisfaire les contrats ;
le compilateur émet une obligation par méthode et par implémentation.

## Les contrats comme documentation {#contracts-as-documentation}

Les contrats qui réussissent la vérification servent également de
documentation. L’outil docgen (`verum doc`) les extrait dans la référence
générée :

```verum
/// Transfère `amount` de `from` vers `to`, en supposant que les deux
/// comptes sont distincts et que `from` dispose d’un solde suffisant.
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    requires from != to
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

## Logique de séparation (cas sélectionnés) {#separation-logic-selected-cases}

Les assertions de séparation expriment la possession exclusive de
cellules du tas et la composition disjointe. L’API SMT explicite est
`verum_smt::separation_logic::SepLogicEncoder`. Elle vérifie des
implications entre assertions ; elle ne prouve pas par elle-même les
accès mémoire du corps d’une fonction et ne fournit pas de certificat
rejouable par le noyau. Les appels au source conservent leurs
significations déclarées ; un nom de fonction ne sélectionne pas une
sémantique spatiale.

Le noyau pris en charge couvre les tas vides, la possession de singleton,
la conjonction séparante et la logique scalaire à portée délimitée. Les
partitions générales de tableaux et les dispositions récursives ne sont
pas établies par cet encodeur. Voir [Logique de séparation](./separation-logic.md)
pour la sémantique exacte, les cas non pris en charge et la frontière
d’intégration au source.

## Voir aussi {#see-also}

- **[Vérification graduelle](/fr/docs/verification/gradual-verification)** —
  quand chaque contrat est vérifié.
- **[Réflexion de raffinement](/fr/docs/verification/refinement-reflection)**
  — étendre le vocabulaire des contrats avec des prédicats réfléchis.
- **[Preuves](/fr/docs/verification/proofs)** — lorsque les contrats
  nécessitent une décharge manuelle.
