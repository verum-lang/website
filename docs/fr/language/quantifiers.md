---
sidebar_position: 32
title: Quantificateurs
description: "forall et exists — expressions quantifiées universellement et existentiellement."
locale: "fr"
canonicalId: "language/quantifiers"
canonicalSha256: "7e7194128ff50d6a"
slug: "/fr/docs/language/quantifiers"
---

# Quantificateurs {#quantifiers}

Verum dispose d'**expressions quantifiées de première classe** — `forall` et
`exists` — utilisables partout où une expression est attendue : à l'intérieur des
types de raffinement, des clauses `ensures` / `requires`, des vérifications `@verify`
et des énoncés de théorèmes. Ce ne sont **pas** des primitives d'exécution ; le
compilateur les abaisse en termes SMT pour le vérificateur.

## Les trois formes de liaison {#the-three-binding-forms}

```ebnf
forall_expr =
    'forall' , quantifier_bindings , '.' , expression ;

exists_expr =
    'exists' , quantifier_bindings , '.' , expression ;

quantifier_bindings =
    quantifier_binding , { ',' , quantifier_binding }
    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ]
    , [ 'where' , expression ] ;
```

La grammaire unifie trois styles :

### Basée sur le type — *l'ensemble est le type* {#type-based-the-set-is-the-type}

```text
forall x: Int. x + 0 == x
exists y: Float. y * y == 2.0
```

Se lit : « pour tout entier `x`, `x + 0 == x` », « il existe un flottant `y`
tel que `y² = 2` ».

### Basée sur une collection — *l'ensemble est une valeur* {#collection-based-the-set-is-a-value}

```text
forall x in xs. x > 0
exists u in users. u.is_admin()
```

Se lit : « chaque élément de `xs` est positif », « il y a un administrateur dans
`users` ».

L'expression de collection doit implémenter `IntoIterator` et le type de ses
éléments est inféré.

### Combinée — *type explicite, domaine explicite* {#combined-explicit-type-explicit-domain}

```verum
forall x: Int in 0..100. x * 2 < 200
```

Utile lorsque le type du domaine est ambigu (génériques, littéraux,
intervalles de tranches).

## Gardes — `where Q(x)` {#guards-where-q-x}

Une clause optionnelle `where` filtre le domaine :

```text
forall x in items where x.is_valid(). x.score > 0
exists n: Int in 0..1000 where n % 7 == 0. n > 500
```

Sémantiquement, `forall x in S where Q(x). P(x)` équivaut à `∀ x∈S. Q(x) ⇒ P(x)` ;
`exists x in S where Q(x). P(x)` équivaut à `∃ x∈S. Q(x) ∧ P(x)`.

## Lieurs multiples {#multiple-binders}

Les quantificateurs acceptent une liste de liaisons séparées par des virgules :

```text
forall x: Int, y: Int. x + y == y + x

exists i in 0..xs.len(), j in 0..xs.len()
    where i != j. xs[i] == xs[j]     // la liste contient un doublon
```

Les lieurs ultérieurs peuvent faire référence aux précédents — ils sont imbriqués
de gauche à droite :

```verum
forall i in 0..n, j in 0..i. a[i] >= a[j]    // tableau trié
```

Équivalent à l'imbrication explicite `forall i. forall j. ...`.

## Où ils sont autorisés {#where-they-are-allowed}

### Dans les raffinements {#in-refinements}

Les quantificateurs sur le raffinement d'un champ contraignent chaque valeur :

```verum
type SortedList is List<Int>
    where forall i in 0..self.len()-1. (self)[i] <= (self)[i+1];

type UniqueIds is List<Id>
    where forall i in 0..self.len(), j in 0..self.len()
           where i != j. (self)[i] != (self)[j];
```

:::note{title="Pourquoi ces parenthèses, et pourquoi sur une seule ligne"}

`self[i]` à l'intérieur du corps d'un quantificateur est rejeté — `unexpected operator
'=='` — tandis que `self[0] == 1` dans un raffinement sans quantificateur, et
`xs[i]` pour un paramètre à l'intérieur d'un quantificateur, sont tous deux analysés. `(self)[i]` et
`self.get(i)` sont les deux syntaxes qui fonctionnent aujourd'hui. De plus, la liste de lieurs doit rester sur une
seule ligne : `forall i in …,` avec `j in …` sur la ligne suivante est refusé.

:::

:::caution{title="Un raffinement quantifié sur un TYPE n'est pas encore analysé syntaxiquement"}
Le quantificateur fonctionne et le `where` fonctionne —
c'est la combinaison des deux, en position de type, que l'analyseur syntaxique n'accepte pas encore :

    type C is Int where value > 0;                        analysé
    fn f(..) where ensures (forall i in 0..3. xs[i] > 0)  analysé
    type D is List<Int> where forall i in 0..3. self[i] > 0;
      -> error<E018>: Parse error: unexpected operator `>`,
                      expected operator `=>`

`grammar/verum.ebnf` l'autorise — `value_where_clause = 'where',
['value'], refinement_expr` et `refinement_expr = expression`, et un
quantificateur est une expression. La grammaire et cette page sont donc d'accord, et
c'est l'analyseur syntaxique qui accuse un retard.

En attendant qu'il rattrape ce retard, écrivez la forme quantifiée dans `requires` /
`ensures` sur les fonctions qui construisent ou consomment la valeur — la
section ci-dessous — ce qui est bien analysé et vérifié.
:::

### Dans `requires` / `ensures` {#in-requires-ensures}

Préconditions et postconditions de fonction :

```verum
fn dedup<T: Eq>(xs: &List<T>) -> List<T>
    where ensures forall x in result.
                    (xs.contains(x)) &&
                    count(result, x) == 1
{
    ...
}
```

### Dans `@verify` {#in-verify}

Vérifications de spécification appuyées sur SMT :

```verum
@verify(formal)
fn all_positive(xs: &List<Int>) -> Bool
    where ensures result == (forall x in xs. x > 0)
{
    xs.iter().all(|x| **x > 0)
}
```

### Dans les théorèmes et les lemmes {#in-theorems-and-lemmas}

Le DSL de preuve les utilise couramment — voir
[proof-dsl](/fr/docs/language/proof-dsl) :

```verum
theorem sum_nonneg(xs: &List<Int>)
    requires forall x in xs. x >= 0
    ensures  xs.sum() >= 0
{
    proof by induction xs
}
```

## Motifs comme lieurs {#patterns-as-binders}

Le lieur est un **motif**, et pas seulement un identificateur, ce qui permet de
déstructurer :

```text
forall (k, v) in map. v > 0
forall Entry { id, priority } in queue. priority >= 0
```

Cela fonctionne parce que la clause de liaison du quantificateur utilise la
production `pattern` de la grammaire.

## Le séparateur `.` {#the-separator}

Le corps d'un quantificateur est introduit par `.` (un point littéral). Il est
toujours obligatoire — il rend l'analyse syntaxique non ambiguë entre la liste des
lieurs et le corps :

```verum
forall x: Int. x * 2 == x + x        // ok
forall x: Int x * 2 == x + x         // erreur d'analyse — `.` requis
```

## Sémantique et terminaison {#semantics-and-termination}

Les quantificateurs sont de la **logique pure** : ils n'ont pas de modèle d'exécution.
Verum ne cherche pas à les évaluer — il les vérifie.

- Sur une collection **finie** (la forme `in`), un solveur SMT déplie
  généralement le quantificateur en une conjonction ou une disjonction.
- Sur un type **infini** (par ex. `Int`), le vérificateur s'appuie sur la
  théorie SMT (`QF_LIA`, `QF_NIA`, `QF_LRA`, tableaux, etc.) pour décharger
  le but.

Si le routeur SMT abandonne, envisagez de passer à `@verify(thorough)`
(portefeuille parallèle) ou d'écrire une preuve explicite via
[proof-dsl](/fr/docs/language/proof-dsl).

## Écrire des quantificateurs que le solveur SMT peut résoudre {#writing-quantifiers-that-the-smt-solver-can-solve}

Quelques règles pratiques :

1. **Privilégiez les domaines bornés.** `forall i in 0..n. ...` est presque toujours
   plus facile que `forall i: Int. (0 <= i && i < n) => ...`.
2. **Dépliez les quantificateurs imbriqués.** `forall i. exists j. P` est plus difficile
   que `exists j. forall i. P` lorsque le choix est indépendant de `i`.
   Réordonnez si les mathématiques le permettent.
3. **Utilisez les types de raffinement pour élider les quantificateurs.** Un type tel que
   `List<Int> { forall x in self. x > 0 }` repousse le quantificateur à la
   frontière du type, permettant à chaque site d'appel d'omettre la précondition.
4. **Évitez `exists` dans les postconditions.** Un `ensures` avec `exists` entraîne
   une **skolémisation** — le solveur doit produire un témoin. Fournissez-en
   un lorsque c'est possible.

## Aide-mémoire de notation {#notation-cheatsheet}

| Forme ∀ / ∃                    | Syntaxe Verum                            |
|--------------------------------|------------------------------------------|
| `∀x: T. P(x)`                  | `forall x: T. P(x)`                      |
| `∃x: T. P(x)`                  | `exists x: T. P(x)`                      |
| `∀x ∈ S. P(x)`                 | `forall x in S. P(x)`                    |
| `∃x ∈ S. P(x)`                 | `exists x in S. P(x)`                    |
| `∀x ∈ S. Q(x) ⇒ P(x)`          | `forall x in S where Q(x). P(x)`         |
| `∃x ∈ S. Q(x) ∧ P(x)`          | `exists x in S where Q(x). P(x)`         |
| `∀x y. P(x, y)`                | `forall x, y. P(x, y)`                   |
| `∀i. ∀j. 0 ≤ j < i < n ⇒ …`    | `forall i in 0..n, j in 0..i. ...`       |

## Voir aussi {#see-also}

- **[Types de raffinement](/fr/docs/language/refinement-types)**.
- **[DSL de preuve](/fr/docs/language/proof-dsl)** — théorèmes, tactiques.
- **[Types dépendants](/fr/docs/language/dependent-types)** — Π/Σ.
- **[verification/smt-routing](/fr/docs/verification/smt-routing)**.
