---
title: "Écrire une petite preuve avec calc"
description: "Des preuves équationnelles qui se lisent comme de l'algèbre — étape par étape."
locale: "fr"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "d1c1c88f7c11a8f8"
slug: "/fr/docs/cookbook/calc-proofs"
---

# Preuves `calc` {#calc-proofs}

Un bloc `calc` prouve une égalité ou une relation d'ordre en présentant une
chaîne d'étapes, chacune justifiée par une tactique ou un lemme. Cela se lit
comme un exercice d'algèbre.

## Démarrage rapide {#quick-start}

Prouvez le développement binomial étape par étape dans un bloc de théorème `calc` et vérifiez
l'identité sur des entiers concrets dans `fn main()` :

```verum
theorem squaring(a: Int, b: Int): (a + b) * (a + b) == a * a + 2 * a * b + b * b {
    calc {
        (a + b) * (a + b)
      == { by distributivity } (a + b) * a + (a + b) * b
      == { by distributivity } a * a + b * a + a * b + b * b
      == { by commutativity }  a * a + a * b + a * b + b * b
      == { by arithmetic }     a * a + 2 * a * b + b * b
    }
}

fn main() {
    let a = 3;
    let b = 5;
    assert_eq((a + b) * (a + b), a * a + 2 * a * b + b * b);
    print(f"calc ok: {(a + b) * (a + b)}");
}
```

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

Chaque `==` est une étape. Le bloc `{ by ... }` justifie la réécriture (vous
pouvez aussi écrire la forme postfixe `== target by justification`).

### Relations mixtes {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by omega }      10 + 1
      == { by arithmetic } 11
    }
}
```

Une chaîne peut mêler `==`, `<=`, `<`, `>=`, `>` (monotone dans une
direction). La relation finale établie par la chaîne est la relation la
**plus faible** utilisée.

### Avec un lemme nommé {#with-a-named-lemma}

```verum
pure fn rev<T>(xs: List<T>) -> List<T> {
    match xs {
        [] => [],
        [head, ..tail] => rev(tail).concat([head]),
    }
}

lemma rev_involutive<T>(xs: List<T>): rev(rev(xs)) == xs {
    proof by induction xs {
        case [] => qed
        case [head, ..tail] => {
            calc {
                rev(rev([head, ..tail]))
              == { by unfold rev }           rev(rev(tail).concat([head]))
              == { by reverse_append_lemma } [head].concat(rev(rev(tail)))
              == { by IH }                   [head].concat(tail)
              == { by unfold concat }        [head, ..tail]
            };
            qed
        }
    }
}
```

`by IH` (ou `by induction_hypothesis`) fait référence à l'hypothèse d'induction
à l'intérieur d'une preuve par `induction`.

### Preuve de la somme des n premiers entiers {#sum-of-first-n-proof}

```verum
pure fn sum_to(n: Int { self >= 0 }) -> Int {
    if n == 0 { 0 } else { sum_to(n - 1) + n }
}

lemma sum_first_n(n: Int { self >= 0 }): sum_to(n) == n * (n + 1) / 2 {
    proof by induction n {
        case 0 => {
            calc {
                sum_to(0)
              == { by unfold sum_to } 0
              == { by arithmetic }    0 * (0 + 1) / 2
            }
        }
        case k + 1 => {
            calc {
                sum_to(k + 1)
              == { by unfold sum_to } sum_to(k) + (k + 1)
              == { by IH }            k * (k + 1) / 2 + (k + 1)
              == { by ring }          (k + 1) * (k + 2) / 2
              == { by arithmetic }    (k + 1) * ((k + 1) + 1) / 2
            }
        }
    }
}
```

### Tactiques nommées {#named-tactics}

Justifications `by` courantes dans les étapes `calc` :

| Tactique | Usage |
|---|---|
| `by auto` | exécuter toute la chaîne de vérification automatisée (décharge triviale, structurelle et formelle) |
| `by omega` | arithmétique entière linéaire |
| `by ring` | réécriture par axiomes d'anneau |
| `by field` | réécriture par axiomes de corps |
| `by simp [rules]` | réécriture par simplification avec liste optionnelle de lemmes |
| `by arithmetic` | décharge d'arithmétique entière via le prouveur automatisé |
| `by unfold NAME` | déplier la définition de `NAME` (ou `by definition` / `by def` seul sans argument) |
| `by distributivity`, `by commutativity`, `by associativity` | lois algébriques |
| `by precondition`, `by assumption` | clore une étape à partir des préconditions ou hypothèses dans la portée |
| `by IH` | hypothèse d'induction (dans `induction` ; alias : `by induction_hypothesis`) |
| `by <lemma_name>` | référencer un lemme prouvé précédemment (raccourci pour `by apply <lemma_name>`) |

### Pourquoi `calc` ? {#why-calc}

Par rapport à un simple `by auto` :

- **Lisible** : chaque étape documente *pourquoi* — utile en revue de code.
- **Robuste** : si une étape échoue, vous savez exactement laquelle a échoué.
- **Compositionnel** : les lemmes nommés deviennent des briques réutilisables.
- **Rapide** : le moteur de vérification formelle décharge chaque étape séparément ;
  de petites étapes locales se vérifient plus vite qu'un seul but monolithique.

### Quand `calc` ne suffit pas {#when-calc-isn-t-enough}

- La preuve exige une disjonction de cas → utilisez `proof by cases x { case ... => ... }`.
- Elle exige une induction → enveloppez dans `proof by induction x { case ... => calc { ... } }`.
- Elle exige des faits intermédiaires → introduisez-les avec `have h: P by ...;` avant
  le bloc `calc`.
- Elle exige une égalité de chemins ou un raisonnement d'ordre supérieur → combinez
  `by cubical`, des étapes de preuve structurées ou des termes de preuve explicites (`proof = ...`).

### Voir aussi {#see-also}

- **[Vérification → preuves](/fr/docs/verification/proofs)** — DSL complet de
  tactiques.
- **[Tutoriel sur les structures de données vérifiées](/fr/docs/tutorials/verified-data-structure)**
  — invariants de boucle et vérification formelle en pratique.
