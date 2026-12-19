---
title: "Écrire une petite preuve avec `calc`"
description: "Des preuves équationnelles qui se lisent comme de l'algèbre — étape par étape."
locale: "fr"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "8cdd6a1e121817b9"
slug: "/fr/docs/cookbook/calc-proofs"
---

# Preuves `calc` {#calc-proofs}

Un bloc `calc` prouve une égalité en présentant une chaîne d'étapes, chacune
justifiée par une tactique ou un lemme. Cela se lit comme un exercice d'algèbre.

### La chaîne la plus simple {#the-simplest-chain}

```verum
theorem squaring(a: Int, b: Int): (a + b) * (a + b) == a*a + 2*a*b + b*b {
    calc {
        (a + b) * (a + b)
      == { by distributivity }   (a + b) * a + (a + b) * b
      == { by distributivity }   a*a + b*a + a*b + b*b
      == { by commutativity }    a*a + a*b + a*b + b*b
      == { by arithmetic }       a*a + 2*a*b + b*b
    }
}
```

Chaque `==` est une étape. `{ by … }` justifie la réécriture.

### Relations mixtes {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by refinement_bound } 10 + 1
      == { by arithmetic }       11
    }
}
```

Une chaîne peut mêler `==`, `<=`, `<`, `>=`, `>` (monotone dans une
direction). La relation finale est la **plus faible** de la chaîne.

### Avec un lemme nommé {#with-a-named-lemma}

```verum
lemma reverse_reverse<T>(xs: List<T>): xs.reversed().reversed() == xs {
    proof by induction xs {
        case []            => qed
        case [head, ..tail] => {
            calc {
                [head, ..tail].reversed().reversed()
              == { by unfold reversed }        (tail.reversed().concat([head])).reversed()
              == { by reverse_append_lemma} [head].concat(tail.reversed().reversed())
              == { by ih }                  [head].concat(tail)
              == { by unfold concat }          [head, ..tail]
            };
            qed
        }
    }
}
```

`by ih` fait référence à l'hypothèse d'induction — disponible à l'intérieur
d'`induction`.

### Preuve de la somme des n premiers entiers {#sum-of-first-n-proof}

```verum
lemma sum_first_n(n: Int { self >= 0 }): sum(0..=n) == n * (n + 1) / 2 {
    proof by induction n {
        case 0 => {
            calc {
                sum(0..=0)
              == { by unfold sum }    0
              == { by arithmetic } 0 * (0 + 1) / 2
            }
        }
        case k + 1 => {
            calc {
                sum(0..=k+1)
              == { by unfold sum }    sum(0..=k) + (k+1)
              == { by ih }         k*(k+1)/2 + (k+1)
              == { by ring }       (k+1)*(k+2)/2
              == { by arithmetic } (k+1) * ((k+1) + 1) / 2
            }
        }
    }
}
```

### Tactiques nommées {#named-tactics}

Tactiques `by` courantes :

| Tactique | Usage |
|---|---|
| `by auto` | essayer SMT + tout le reste |
| `by omega` | arithmétique entière linéaire |
| `by ring` | réécriture par axiomes d'anneau |
| `by simp [rules]` | réécriture par simplification |
| `by arithmetic` | alias de `omega + ring` |
| `by def NAME` | déplier la définition de `NAME` |
| `by distributivity`, `by commutativity`, `by associativity` | lois algébriques |
| `by ih` | hypothèse d'induction (dans `induction`) |
| `by <lemma_name>` | citer un lemme prouvé précédemment |

### Pourquoi `calc` ? {#why-calc}

Par rapport à un simple `by auto` :

- **Lisible** : chaque étape documente *pourquoi* — utile en revue de code.
- **Robuste** : si une étape échoue, vous savez exactement laquelle.
- **Compositionnel** : les lemmes nommés deviennent des briques réutilisables.
- **Rapide** : le SMT résout chaque étape séparément ; de petites étapes sont
  plus rapides qu'un seul grand but.

### Quand `calc` ne suffit pas {#when-calc-isn-t-enough}

- La preuve exige une disjonction de cas → utilisez `match` sur le scrutateur à l'intérieur
  du bloc de preuve.
- Exige une induction → enveloppez dans `by induction x { case ... => calc { ... } }`.
- Utilise l'extensionnalité fonctionnelle → `by ext; calc { ... }`.
- Exige un raisonnement d'ordre supérieur → rabattez-vous sur des termes de preuve
  explicites.

### Voir aussi {#see-also}

- **[Vérification → preuves](/fr/docs/verification/proofs)** — DSL complet de
  tactiques.
- **[Tutoriel sur les structures de données vérifiées](/fr/docs/tutorials/verified-data-structure)**
  — invariants de boucle + vérification SMT en pratique.
