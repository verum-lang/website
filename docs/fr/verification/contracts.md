---
sidebar_position: 4
title: Contrats
description: "Documentation Verum : Contrats."
locale: "fr"
canonicalId: "verification/contracts"
canonicalSha256: "89babe4124cec2d7"
slug: "/fr/docs/verification/contracts"
---

# Contrats {#contracts}

Les contrats attachent des préconditions, des postconditions et des
invariants aux fonctions et aux boucles. Ils constituent le pont entre
« je pense que cela est vrai » et « le compilateur a prouvé que cela est
vrai ».

:::note{title="`verum check` n’exécute pas la passe d’obligations SMT"}
`verum check` effectue la vérification de types et, pour tout ce qu’il ne
peut pas décharger statiquement, se rabat sur une assertion à l’exécution —
il n’invoque pas le solveur et ne peut donc signaler aucune violation de
contrat. `verum verify` est le point d’entrée dédié qui décharge les
obligations `requires`/`ensures`/de raffinement via SMT et peut échouer
sur celles-ci. Si vous essayez d’observer une violation de contrat et que
`verum check` ne signale rien, c’est attendu — utilisez `verum verify`.
:::

## Syntaxe des clauses en un coup d’œil {#clause-syntax-at-a-glance}

Verum accepte les clauses de contrat sous deux formes équivalentes.

**Forme nue** — chaque mot-clé de clause figure seul sur sa propre ligne
de signature. Chaque précondition prend son propre `requires` ; chaque
postcondition prend son propre `ensures`. C’est la forme utilisée dans
toute la bibliothèque standard et dans les spécifications de conformité
VCS sous `vcs/specs/L1-core/proof/contracts/` :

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

**Forme `where`** — acceptée pour les signatures sur une seule ligne
comportant un seul `ensures` :

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Deux pièges que le compilateur impose aujourd’hui :

1. `where requires` ne passe pas l’analyse syntaxique — utilisez le
   mot-clé nu `requires` sur sa propre ligne de signature.
2. Chaque précondition / postcondition prend son propre mot-clé ; la
   jonction par virgule sur une même ligne (par ex. `requires a, b, c` ou
   `ensures x, y`) échoue à l’analyse syntaxique. Répétez le mot-clé pour
   chaque clause.

## `requires` — préconditions {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Préconditions multiples : répétez le mot-clé `requires` (pas de jonction
par virgule sur une seule ligne).

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

Chaque appelant doit établir la conjonction de toutes les clauses
`requires` — c’est l’affirmation que fait cette section, et elle ne se
vérifie pas actuellement telle qu’elle a été testée.
`fn divide(a: Int, b: Int) -> Int requires b != 0 { a / b }` appelée avec
un argument littéral `0` a été vérifiée directement avec `verum verify` :
`divide` et son appelant ont tous deux rapporté `Proved`, et non un
échec. **La transcription qui figurait ici a été supprimée plutôt que
corrigée** — elle n’a jamais correspondu dans sa forme à une véritable
sortie de `verum verify` (un rapport par fonction avec un contre-exemple
brut, et non un bloc `error[...]` ancré au source), et étant donné que
l’affirmation elle-même ne se reproduit pas, afficher une transcription
« corrigée » présenterait à tort une vérification réussie comme un échec.
La question de savoir si l’établissement des préconditions côté appelant
est appliqué ou non reste une question ouverte, et non une lacune de
documentation.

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

Chaque mot-clé `ensures` prend une expression booléenne ; plusieurs
clauses sont mises en conjonction en répétant le mot-clé. `result`
désigne la valeur de retour.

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
    let n: Int64 = s.parse_int()?;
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
            Some(_) => self.len() == old(self.len()) - 1,
            None    => self.len() == 0 && old(self.len()) == 0,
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
