---
title: Déboguer un échec SMT
description: "Lorsque le solveur ne parvient pas à prouver votre obligation — un guide de diagnostic."
locale: "fr"
canonicalId: "cookbook/smt-debug"
canonicalSha256: "e33e37ca7dfff4a0"
slug: "/fr/docs/cookbook/smt-debug"
---

# Déboguer les échecs SMT {#debugging-smt-failures}

Vous avez ajouté `@verify(formal)` à une fonction, le compilateur indique que le
solveur ne parvient pas à prouver la postcondition, et vous ne savez pas pourquoi. Cette
page est votre guide d'intervention.

## Démarrage rapide {#quick-start}

Comparez un contre-exemple en échec à une postcondition `@verify(formal)` corrigée
(`result >= 0`) qui se décharge proprement sous SMT :

```verum
@verify(formal)
fn safe_abs(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { -x } else { x }
}

fn main() {
    assert_eq(safe_abs(-17), 17);
    assert_eq(safe_abs(0), 0);
    assert_eq(safe_abs(9), 9);
    print(f"smt-debug ok: {safe_abs(-17)}");
}
```

### Les quatre états {#the-four-states}

| Le solveur répond | Signification | Votre action |
|---|---|---|
| `unsat` | l'obligation est vraie | rien — la compilation continue |
| `sat` + contre-exemple | **fausse** — l'obligation peut être violée | corrigez le code ou affaiblissez le contrat |
| `unknown` | ne peut pas décider à temps / trop difficile | simplifiez l'obligation |
| timeout | n'a pas terminé dans `solver_timeout_ms` | simplifiez ou augmentez le budget |

### Lire le contre-exemple {#read-the-counter-example}

`verum verify` affiche un rapport par fonction plutôt qu'un diagnostic ancré
sur les sources. Par exemple, vérifier
`fn abs_maybe(x: Int) -> Int where ensures result > 0 { x }` produit :

```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

Il n'y a ni numéro de ligne ni curseur — le contre-exemple est une liste plate
de liaisons sous `Counterexample:`, et c'est l'entrée fautive *la plus faible*
que le solveur ait trouvée en vérifiant la fonction symboliquement, pas
nécessairement une valeur liée à un site d'appel spécifique. Pour une obligation
de type `push`, vous liriez la même forme, avec les champs de `self` et la
valeur empilée à la place de `result`/`x`.

Souvent, le contre-exemple révèle un cas limite auquel vous n'aviez pas
pensé (dépassement d'entier, collection vide, NaN).

### Drapeaux de diagnostic {#diagnostic-flags}

Demandez au prouveur de raconter ce qu'il a fait :

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/stack.vr
```

Chaque ligne nomme la tactique, le but qu'elle traitait et le résultat ; un
`apply` signale en plus comment le lemme a été instancié et, en cas
d'échec, les deux côtés de l'unification. Cela distingue les deux
échecs qui paraissent identiques de l'extérieur : un but *difficile*,
et un but *non contraint* parce que son prédicat n'a jamais été
réfléchi.

Utilisez `verum verify --dump-smt <DIR>` pour enregistrer les requêtes SMT-LIB générées afin de les inspecter hors ligne, et `--check-smt-formula <FILE>` pour rejouer une requête individuelle.

Mesurez le temps de chaque obligation :

```bash
$ verum analyze --refinement
 obligation                          routed      ms   result
 stack.push/postcond#1              formal                8   unsat
 stack.push/postcond#2              formal              340   unsat   ← lent
 stack.merge/postcond#3             formal               72   unsat
 stack.balance/postcond#1           portfolio  800   unknown  ← problème
```

### Guide — « le solveur ne peut pas prouver une obligation vraie » {#playbook-solver-can-t-prove-a-true-obligation}

#### 1. Est-elle réellement vraie ? {#1-is-it-actually-true}

Évident mais essentiel. Tracez à la main ; écrivez un test par propriétés :

```verum
@property
fn push_grows_len(s: Stack<Int>, x: Int) {
    let before = s.len();
    let after = s.push(x).len();
    assert_eq(after, before + 1);
}
```

Si le test par propriétés trouve un contre-exemple, l'affirmation est fausse.

#### 2. Invariant manquant {#2-missing-invariant}

Pour les boucles : les clauses `invariant` doivent impliquer la postcondition
lorsqu'elles sont combinées avec la condition de sortie. Omissions fréquentes :

- Bornes de la variable de boucle (`0 <= i && i <= n`).
- Invariants d'accumulateur (`sum == i * (i+1) / 2`).
- Invariants structurels (`xs.iter().take(i).all(|x| pred(x))`).

Écrivez l'état post-boucle comme une conjonction ; chaque terme a besoin d'un
appui explicite provenant d'un invariant.

#### 3. Clause `decreases` manquante {#3-missing-decreases}

La terminaison des boucles n'est pas prouvée automatiquement pour les boucles complexes.
Fournissez une clause explicite `decreases measure;`.

#### 4. Problème de quantificateur {#4-quantifier-trouble}

`forall x: Int. P(x)` — non borné — force le solveur à synthétiser des
instanciations. Bornez-le :

```verum
forall i in 0..n. P(i)               // possède des bornes
forall x: Int where 0 <= x && x <= max. P(x)
```

#### 5. Arithmétique non linéaire {#5-nonlinear-arithmetic}

Les différents adaptateurs de solveurs varient en puissance sur le non linéaire. Le routeur
de capacités achemine déjà les buts non linéaires vers l'adaptateur disponible le plus puissant,
mais si cela ne suffit toujours pas, passez au niveau supérieur :

```verum
@verify(thorough) fn nonlinear_fn(...) -> ... { ... }
```

`@verify(thorough)` ajoute une synthèse d'invariants plus poussée par-dessus le
portefeuille SMT formel, et `@verify(reliable)` effectue une validation croisée
des verdicts de solveurs entre plusieurs adaptateurs. Sinon, fournissez des
lemmes qui linéarisent le raisonnement.

#### 6. L'auxiliaire n'a jamais été réfléchi {#6-the-helper-never-reflected}

Si le prédicat appelle une fonction auxiliaire, celle-ci doit remplir les critères de
réflexion (pure, expression unique, paramétrée). Sinon, le
solveur voit une fonction non interprétée qu'il ne peut pas déplier — et le but
est non contraint plutôt que difficile. Les avertissements de réflexion nomment la
feuille qui a échoué.

Voir [Fonctions logiques](/fr/docs/cookbook/logic-functions).

#### 7. Trop d'obligations dans une même fonction {#7-too-many-obligations-in-one-function}

Découpez la fonction. Chaque obligation est résolue indépendamment ; des buts
plus petits sont plus faciles.

### Guide — « le solveur dépasse le délai » {#playbook-solver-times-out}

1. **Augmentez le budget** (temporairement, pour voir s'il s'agit d'un problème de
   limite stricte) :

   ```toml
   [verify]
   solver_timeout_ms = 30_000
   ```

2. **Simplifiez le corps**. Extrayez les calculs intermédiaires dans des
   fonctions auxiliaires dotées de leurs propres contrats. Découpez les
   postconditions conjonctives.

3. **Passez à une stratégie supérieure** :

   ```verum
   @verify(thorough)    // portefeuille SMT formel + vérification complète des invariants
   @verify(reliable)    // accord inter-solveurs entre plusieurs adaptateurs
   @verify(certified)   // certificat de preuve revérifié par le noyau de preuve
   ```

   Le routeur de capacités achemine déjà les buts non linéaires, sur chaînes ou
   de recherche de modèles finis vers l'adaptateur le plus puissant disponible et
   les buts LIA / vecteurs de bits / tableaux vers le moins coûteux, vous n'avez donc pas
   besoin d'imposer un moteur — monter la stratégie est le bon levier.

4. **Fournissez des indications inductives** :

   ```verum
   // Prouvez un lemme séparément ; utilisez-le dans la preuve principale.
   lemma helper_monotonic(a: Int, b: Int)
       requires a <= b
       ensures f(a) <= f(b)
   { by induction a { ... } }
   ```

5. **N'utilisez `assume` qu'en dernier recours comme prémisse `unsafe`** (préférez
   un `lemma` prouvé ou un `assert(...)` vérifié chaque fois que possible — un
   `assume` faux provoque un comportement indéfini à l'exécution) :

   ```verum
   mount core.intrinsics.control.assume;

   if !likely_to_help { return result; }
   // SAFETY: l'invariant de l'appelant garantit `condition_that_holds` ici.
   unsafe { assume(condition_that_holds); }
   // ... reste de la fonction ...
   ```

### Guide — « le contre-exemple est étrange » {#playbook-counter-example-is-weird}

« Étrange » signifie généralement l'un des cas suivants :

- **Dépassement d'entier** : `Int` fait 64 bits ; le contre-exemple peut
  impliquer des valeurs proches de `Int.MAX`. Ajoutez des bornes explicites.
- **NaN / infini** : les flottants autorisent NaN qui est ≠ de tout.
  Utilisez un garde `is_finite()`.
- **Collection vide** : une taille nulle brise de nombreux invariants. Ajoutez un
  raffinement `self.len() > 0` ou traitez le cas vide.
- **Champ fantôme** : un champ dont la valeur n'est pas contrainte. Ajoutez un
  invariant le reliant à l'état observable.

### Guide — « désaccord entre solveurs » {#playbook-solver-disagreement}

Avec `@verify(reliable)`, plusieurs adaptateurs de solveurs vérifient la même
obligation et doivent s'accorder. Si deux renvoient des verdicts
contradictoires, il s'agit probablement d'un bogue de solveur plutôt que d'un
défaut dans votre code. Marches à suivre :

1. **Inspectez les requêtes brutes et la trace de protocole** avec
   `verum verify --dump-smt <DIR>` et `verum verify --solver-protocol`.
2. **Vérifiez les dépassements de délai** — parfois `unknown` sous contraintes
   de ressources remonte différemment d'un adaptateur à l'autre.
3. **Signalez le bogue** avec le reproducteur minimal — à la fois à Verum et
   au mainteneur du solveur en amont.

### Conseils généraux {#general-tips}

- **Commencez petit** : vérifiez complètement une courte fonction avant
  d'ajouter `@verify(formal)` à l'échelle du projet.
- **Preuve incrémentale** : prouvez les sous-affirmations sous forme de `lemma`s nommés que
  le théorème principal peut `apply`.
- **Attention au cache** : si vous ne modifiez que le corps et que le solveur
  se plaint soudainement, essayez `verum smt-stats --reset`.
- **Afficher les informations de débogage** : exécutez
  `VERUM_TRACE_PROOFS=1 verum verify <file>` pour les traces de recherche de
  tactiques, `verum verify --solver-protocol <file>` pour journaliser chaque
  commande et réponse du solveur (`[→]` / `[←]`) sur stderr, ou
  `verum verify --profile-obligation --function <name> <file>` pour mesurer le
  temps de chaque clause de contrat sur une fonction.

### Voir aussi {#see-also}

- **[Vérification → routage SMT](/fr/docs/verification/smt-routing)** —
  quel solveur traite quoi.
- **[Vérification → preuves](/fr/docs/verification/proofs)** — lorsque SMT
  ne suffit pas, écrivez une preuve.
- **[Architecture → pipeline de vérification](/fr/docs/architecture/verification-pipeline)**
  — architecture interne du sous-système de vérification SMT.
