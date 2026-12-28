---
sidebar_position: 8
title: Types de raffinement
description: "Construire un tampon circulaire borné vérifié et voir le solveur SMT décharger chaque invariant."
locale: "fr"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "5b3b737100e6341d"
slug: "/fr/docs/tutorials/refinement-types"
---

# Tutoriel : Types de raffinement {#tutorial-refinement-types}

Les types de raffinement attachent un **prédicat** à un type. Chaque valeur de
ce type doit satisfaire le prédicat — prouvé à la compilation par le
solveur SMT, à coût nul à l'exécution.

Dans ce tutoriel, nous allons construire un **tampon circulaire vérifié** d'`Int` —
une structure de données classique dont les invariants (bornes, indices
positifs ou nuls, capacité préservée) sont exactement le domaine où les types
de raffinement excellent. Vous allez :

- Écrire des raffinements.
- Voir le solveur SMT accepter les buts faciles et rejeter ceux qui sont impossibles.
- Écrire des clauses `requires` et `ensures`.
- Utiliser `invariant` / `decreases` sur une boucle.
- Promouvoir une fonction le long de l'échelle de vérification.

**Durée : 45 minutes.**

**Prérequis :** [Hello, World](/fr/docs/getting-started/hello-world),
un peu de familiarité avec `@verify`.

## Configuration du projet {#project-setup}

```bash
verum new ring-buffer --profile application
cd ring-buffer
```

Placez les définitions ci-dessous dans `src/main.vr`, puis exécutez `verum verify` pour vérifier les contrats et `verum run --interp src/main.vr` pour exécuter le programme principal.

## Étape 1 — Votre premier raffinement {#step-1-your-first-refinement}

```verum
type PositiveInt is Int { self > 0 };

fn divide(a: Int, b: PositiveInt) -> Int {
    a / b                                    // aucune division par zéro possible
}
```

`Int { self > 0 }` signifie « un `Int` pour lequel le prédicat `self > 0`
est vérifié ». Lorsque vous passez une valeur, le solveur SMT doit prouver le
prédicat ; passer `0` ou `-5` est une erreur de compilation.

```verum
fn main() {
    let n: PositiveInt = 42;                 // OK — 42 > 0 est prouvable
    let result = divide(100, n);             // OK
    print(f"{result}");

    // let bad: PositiveInt = -5;            // ERREUR DE COMPILATION
    // let zero: PositiveInt = 0;            // ERREUR DE COMPILATION
}
```

## Étape 2 — Concevoir le tampon circulaire {#step-2-design-the-ring-buffer}

Un tampon circulaire :

- Possède une **capacité** fixe (fixée à la création).
- Stocke jusqu'à `capacity` éléments dans un `List<Int>`.
- Possède des indices `head` et `tail` qui rebouclent.
- Possède `len` — le nombre actuel d'emplacements occupés.

Voici le type de base :

```verum
public type RingBuffer is {
    data:     List<Int>,           // préalloué, toujours data.len() == capacity
    capacity: Int { self > 0 },    // non nul
    head:     Int { 0 <= self && self < self },   // À FAIRE — corriger ci-dessous
    tail:     Int { 0 <= self && self < self },
    len:      Int { 0 <= self && self <= self },
};
```

Les `À FAIRE` signalent que les raffinements doivent faire référence à
**d'autres champs** — `head` doit être `< capacity`, `len` doit être
`<= capacity`. Verum gère cela avec un **raffinement sur l'enregistrement entier**.

## Étape 3 — Raffinements sur l'enregistrement entier {#step-3-whole-record-refinements}

```verum
public type RingBuffer is {
    data:     List<Int>,
    capacity: Int { self > 0 },
    head:     Int,
    tail:     Int,
    len:      Int,
}
where self.data.len() == self.capacity,
      0 <= self.head && self.head < self.capacity,
      0 <= self.tail && self.tail < self.capacity,
      0 <= self.len  && self.len  <= self.capacity,
      // l'identité de gestion des indices :
      (self.head + self.len) % self.capacity == self.tail;
```

Toute valeur `RingBuffer` satisfait chaque prédicat. Le solveur SMT
vérifiera cela à la construction et lors de chaque mutation.

## Étape 4 — Constructeur {#step-4-constructor}

```verum
implement RingBuffer {
    public fn new(capacity: Int { self > 0 }) -> Self {
        Self {
            data:     List.from_elem(0, capacity),
            capacity,
            head:     0,
            tail:     0,
            len:      0,
        }
    }
}
```

Le solveur SMT doit prouver **les cinq** invariants pour la valeur que nous
renvoyons :

1. `self.data.len() == self.capacity` → `List.from_elem(0, capacity)` alloue une liste de longueur `capacity`.
2. `0 <= 0 && 0 < self.capacity` → puisque `self.capacity > 0`.
3. De même pour `tail`.
4. `0 <= 0 && 0 <= self.capacity` → trivial.
5. `(0 + 0) % self.capacity == 0` → trivial.

Les cinq buts relèvent de l'arithmétique linéaire entière et se déchargent automatiquement.

## Étape 5 — `push` avec `requires` / `ensures` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures  self.len == old(self.len) + 1
        ensures  self.capacity == old(self.capacity)
    {
        self.data[self.tail] = value;
        self.tail = (self.tail + 1) % self.capacity;
        self.len += 1;
    }
}
```

- **`requires`** — l'appelant doit prouver la précondition. Appeler
  `push` sur un tampon plein est une **erreur de compilation** (sauf si l'appelant
  prouve d'abord qu'il n'est pas plein).
- **`ensures`** — l'appelé doit prouver la postcondition.
  `old(self.len)` désigne la valeur **avant** l'appel.
- Le solveur SMT vérifie que l'invariant de chaque champ reste vrai après
  la mutation :
  - `data.len() == capacity` — inchangé.
  - `head`, `tail` — `(self.tail + 1) % self.capacity` reste
    `< self.capacity`.
  - `len` — était `< capacity`, maintenant `+1`, donc toujours `<= capacity`.
  - Identité de gestion — inchangée par arithmétique modulo.

## Étape 6 — Appeler `push` en toute sécurité {#step-6-call-push-safely}

```verum
fn stuff(buf: &mut RingBuffer) {
    buf.push(1);
    // buf.push(2);       // ERREUR : impossible de prouver `self.len < self.capacity`
}
```

Pour appeler `push`, nous devons prouver la précondition. Nous pouvons le faire avec
une vérification :

```verum
fn stuff(buf: &mut RingBuffer) {
    if buf.len < buf.capacity {
        buf.push(1);                         // OK — preuve dans la portée
    }
}
```

Ou en renvoyant un booléen :

```verum
fn push_if_space(buf: &mut RingBuffer, value: Int) -> Bool {
    if buf.len < buf.capacity {
        buf.push(value);
        true
    } else {
        false
    }
}
```

## Étape 7 — `pop` et postconditions conditionnelles {#step-7-pop-and-conditional-postconditions}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures result.is_some() implies self.len == old(self.len) - 1
        ensures result.is_none() implies self.len == old(self.len)
    {
        if self.len == 0 {
            return Maybe.None;
        }
        let value = self.data[self.head];
        self.head = (self.head + 1) % self.capacity;
        self.len -= 1;
        Maybe.Some(value)
    }
}
```

Les clauses `ensures` utilisent l'opérateur d'implication de spécification
`implies` : « si le résultat est `Some`, alors `len` a diminué de 1 ; si
`None`, `len` est inchangé. » Le solveur SMT vérifie chaque branche.

## Étape 8 — Ajouter un invariant de boucle {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    /// Somme logique des `count` premiers éléments dans l'ordre circulaire.
    pure fn sum_prefix(&self, count: Int { 0 <= self && self <= self.len }) -> Int
        decreases count
    {
        if count == 0 {
            0
        } else {
            self.sum_prefix(count - 1)
                + self.data[(self.head + count - 1) % self.capacity]
        }
    }

    public fn sum(&self) -> Int
        ensures result == self.sum_prefix(self.len)
    {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.sum_prefix(i)
            decreases self.len - i
        {
            total += self.data[(self.head + i) % self.capacity];
            i += 1;
        }
        total
    }
}
```

- **`invariant`** — un prédicat que le solveur doit prouver **avant la
  boucle**, **préservé par chaque itération**, et **à la sortie**.
- **`decreases`** — un témoin de terminaison. `self.len - i` est toujours
  positif ou nul et décroît strictement ; le solveur l'utilise pour
  prouver que la boucle termine.

Les invariants et `decreases` ferment ensemble la boucle sur la correction
totale — la fonction est prouvée **terminer** et produire
le résultat spécifié.

## Étape 9 — Promouvoir vers `@verify(formal)` {#step-9-promote-to-verify-formal}

Par défaut, `verum check` effectue la vérification de types et se replie sur des
contrôles à l'exécution pour les obligations qui ne peuvent pas être déchargées
statiquement. Pour forcer toutes les obligations à passer par le solveur SMT,
annotez chaque méthode (ou le type `RingBuffer` lui-même — `@verify(formal)`
s'attache aux fonctions, méthodes et types plutôt qu'aux blocs `implement`) et
exécutez `verum verify` :

```verum
implement RingBuffer {
    @verify(formal)
    public fn new(capacity: Int { self > 0 }) -> Self {
        // ... corps de l'étape 4
    }

    @verify(formal)
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures  self.len == old(self.len) + 1
        ensures  self.capacity == old(self.capacity)
    {
        // ... corps de l'étape 5
    }

    // Annotez `pop` et `sum` avec `@verify(formal)` de la même façon.
}
```

```bash
$ verum verify

Verification Report:
============================================================
  ✓ method RingBuffer.new: Proved in 12.400ms
  ✓ method RingBuffer.push: Proved in 38.100ms
  ✓ method RingBuffer.pop: Proved in 24.700ms
  ✓ method RingBuffer.sum: Proved in 51.200ms

Summary: 4 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
```

`verum verify` rend compte de chaque élément vérifié et résume l'exécution.

## Étape 10 — Observer un rejet {#step-10-see-a-rejection}

Retirez le `requires` de `push` :

```verum
public fn push(&mut self, value: Int)
    // retiré : requires self.len < self.capacity
    ensures  self.len == old(self.len) + 1
{
    ...
}
```

Exécuter `verum verify` affiche un rapport par fonction accompagné d'un
contre-exemple concret lorsqu'une obligation échoue. Pour une fonction minimale
violant la spécification telle que `fn abs_maybe(x: Int) -> Int ensures result > 0 { x }`,
le rapport a cette forme :

```bash
$ verum verify

Verification Report:
============================================================
  ✗ abs_maybe: Failed in 10.000ms
      Counterexample:
        result = 0
        x = 0

      Violates: postcondition violation

Summary: 0 proved, 0 tactic-checked, 0 assumed, 0 admitted, 1 failed, 0 timeout, 0 skipped, 0 without obligations
```

Pour `push` sans sa précondition, le rapport affiche la même structure avec les
liaisons `self.len` et `self.capacity` montrant un tampon plein
(`self.len == self.capacity`) qui viole l'invariant sur l'enregistrement entier
`self.len <= self.capacity` après incrémentation de `self.len`. Le
contre-exemple énumère l'affectation violante la plus faible trouvée par le
solveur afin que vous puissiez voir immédiatement quelle précondition manque.

## Étape 11 — Littéraux étiquetés pour les entrées raffinées {#step-11-tagged-literals-for-refined-input}

Validez le texte non fiable à la frontière avant de construire une valeur raffinée :

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    // `Text.parse_int()` renvoie `Result<Int, ParseError>` ; `.ok()?`
    // le convertit en `Maybe<Int>`.
    let n = input.parse_int().ok()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// Les constantes à la compilation sont vérifiées directement par rapport au raffinement :
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // trivialement dans l'intervalle
```

## Ce que vous avez construit {#what-you-built}

Un tampon circulaire borné dont :

- La **capacité** est non nulle (raffinement).
- Les **indices** restent dans l'intervalle (raffinement sur l'enregistrement entier).
- La **longueur** est bornée (raffinement sur l'enregistrement entier).
- **`push`** possède une précondition (`requires`) et deux postconditions.
- **`pop`** possède des postconditions conditionnelles utilisant `implies`.
- **`sum`** possède un invariant de boucle et un témoin de terminaison.
- Chaque obligation est déchargée par le solveur SMT via `verum verify`.
- Le tout à coût nul à l'exécution — les prédicats sont effacés lors de la compilation.

## Pour aller plus loin {#where-to-go-next}

- **[language/refinement-types](/fr/docs/language/refinement-types)** —
  référence normative.
- **[language/quantifiers](/fr/docs/language/quantifiers)** — `forall` /
  `exists` dans les raffinements.
- **[language/dependent-types](/fr/docs/language/dependent-types)** —
  lorsque vous avez besoin d'une valeur *à l'intérieur* d'un type.
- **[verification/refinement-reflection](/fr/docs/verification/refinement-reflection)** —
  prédicats auxiliaires purs pour les propriétés non natives en SMT.
- **[cookbook/refinements](/fr/docs/cookbook/refinements)** — catalogue
  de types raffinés utiles.
- **[tutorials/verified-data-structure](/fr/docs/tutorials/verified-data-structure)** —
  une structure de données vérifiée plus grande (liste triée).
- **[verification/smt-routing](/fr/docs/verification/smt-routing)** —
  comment le compilateur choisit un adaptateur ou un portefeuille.
