---
title: "Ajouter `@verify(formal)` à une fonction existante"
description: "Faire monter une fonction ordinaire le long de l'échelle de vérification."
locale: "fr"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "5294c8969cfbc4c4"
slug: "/fr/docs/cookbook/adding-verification"
---

# Ajouter `@verify(formal)` {#adding-verify-formal}

Le code existant bénéficie déjà de `@verify(static)` — analyse de flux de données + CBGR +
types de raffinement de base. Voici comment faire passer une fonction au niveau SMT.

### Point de départ {#starting-point}

```verum
fn clamp(lo: Int, hi: Int, x: Int) -> Int {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Étape 1 — énoncer l'invariant inter-paramètres {#step-1-state-the-cross-parameter-invariant}

`hi >= lo` est nécessaire pour que `clamp` ait un sens. Encodez-le :

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { ... }
```

Les appelants qui ne peuvent pas prouver `hi >= lo` reçoivent désormais une erreur de compilation.

### Étape 2 — ajouter une postcondition {#step-2-add-postcondition}

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Étape 3 — activer le SMT {#step-3-turn-on-smt}

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

Compilez :

```
[verify] clamp   ✓ (formal/smt-backend, 6 ms)
```

Terminé — le routeur de capacités a acheminé vers la couche SMT et la postcondition
est prouvée pour chaque branche.

### Faire monter une boucle — ajouter des invariants {#graduating-a-loop-add-invariants}

```verum
@verify(formal)
fn sum_to(n: Int { self >= 0 }) -> Int
    where ensures result == n * (n + 1) / 2
{
    let mut sum = 0;
    let mut i = 0;
    while i < n
        invariant 0 <= i && i <= n
        invariant sum == i * (i + 1) / 2
        decreases n - i
    {
        i += 1;
        sum += i;
    }
    sum
}
```

Trois ingrédients :

- **`invariant`** est vérifié à l'entrée de la boucle et après chaque itération.
- **`decreases`** décroît strictement à chaque itération — prouve la terminaison.
- L'invariant + la condition de sortie de boucle `!(i < n)` impliquent la postcondition.

### Passer au portefeuille de solveurs {#graduating-to-portfolio}

Pour le 1 % critique de votre code :

```verum
@verify(thorough)
fn critical_security_function(...) -> ... { ... }
```

Exécute plusieurs adaptateurs de solveurs en parallèle et confirme qu'ils concordent. Coût de
compilation ~2× sur cette seule fonction. Désaccord → échec en CI avec diagnostics
détaillés.

### En cas d'échec SMT {#when-smt-fails}

Modes d'échec courants et correctifs :

**« Timed out after 5000 ms »** : quantificateur non borné, forte
non-linéarité ou prédicat que le solveur ne parvient pas à décomposer.

- Ajoutez une assertion intermédiaire : `assert(helper_lemma());` — découpe
  la preuve.
- Déplacez un prédicat complexe dans une fonction nommée et réfléchie que le solveur
  puisse réutiliser.
- Passez à `@verify(thorough)` — met en concurrence les adaptateurs de solveurs disponibles
  et la recherche de preuves par tactiques en parallèle ; différents adaptateurs gèrent
  l'arithmétique non linéaire et les chaînes avec des forces différentes, de sorte que la
  mise en concurrence débloque souvent les buts difficiles.
- Bornez les quantificateurs : `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**« Counter-example: … »** : le solveur a trouvé une entrée qui viole
le contrat.

- Lisez attentivement le contre-exemple — parfois c'est le contrat qui est
  erroné, pas le code.
- Ou bien le code est erroné pour un cas que vous n'aviez pas envisagé.

**« Cannot prove termination »** : `decreases` manquant ou incorrect.

- Toute mesure bien fondée convient : `n - i`, `xs.len()`, ordre lexicographique
  sur paire `(xs.len(), ys.len())`.
- Pour une récursion inhabituelle, fournissez `decreases measure_fn(&inputs)`.

### Conseil de workflow {#workflow-tip}

Commencez strict, relâchez si nécessaire :

```
@verify(runtime)      →   prototype ; assertions uniquement
@verify(static)       →   par défaut ; gratuit
@verify(formal)       →   annotez les invariants ; la couche SMT prouve
@verify(thorough)     →   critique pour la sûreté ; plusieurs adaptateurs
@verify(certified)    →   niveau noyau ; terme de preuve requis
```

Et continuez à faire descendre les éléments dans la liste à mesure que le code mûrit.

### Voir aussi {#see-also}

- **[Vérification graduelle](/fr/docs/verification/gradual-verification)**
- **[Routage SMT](/fr/docs/verification/smt-routing)** — comment les adaptateurs de solveurs sont choisis.
- **[Tutoriel sur les structures de données vérifiées](/fr/docs/tutorials/verified-data-structure)**
  — parcours complet avec invariants de boucle.
