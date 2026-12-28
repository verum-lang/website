---
title: "Ajouter @verify(formal) à une fonction existante"
description: "Faire monter une fonction ordinaire le long de l'échelle de vérification."
locale: "fr"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "83a7342bb064095a"
slug: "/fr/docs/cookbook/adding-verification"
---

# Ajouter `@verify(formal)` {#adding-verify-formal}

Le code existant bénéficie déjà de `@verify(static)` — analyse de flux de données + CBGR +
types de raffinement de base. Voici comment faire passer une fonction au niveau SMT.

## Démarrage rapide {#quick-start}

Faites passer une fonction utilitaire `clamp` à `@verify(formal)` avec un raffinement de paramètre
(`hi: Int { self >= lo }`) et des clauses de postcondition (`where ensures ...`) :

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}

fn main() {
    assert_eq(clamp(0, 100, -5), 0);
    assert_eq(clamp(0, 100, 42), 42);
    assert_eq(clamp(0, 100, 250), 100);
    print(f"verify ok: {clamp(0, 100, 42)}");
}
```

## Niveaux de vérification et clauses de boucle {#verification-levels-summary}

| Annotation / clause | Ce qu’elle vérifie | Coût typique | Quand l’utiliser |
|---|---|---|---|
| `@verify(runtime)` | Émet uniquement des assertions à l’exécution (aucun appel SMT) | 0 ms à la compilation | Prototypage initial et frontières dynamiques |
| `@verify(static)` | Flux de données, CBGR et vérifications structurelles de types | &lt; 1 ms | Fonctions courantes (chemin rapide par défaut) |
| `@verify(fast)` | SMT routé par capacités avec délai court (les inconnus ne bloquent pas) | ~1–10 ms | Édition itérative rapide avec retour d’information |
| `@verify(formal)` | Preuve SMT complète de `requires`, `ensures` et des raffinements | ~5–100 ms | Invariants de production et logique métier |
| `@verify(thorough)` / `reliable` / `certified` | Compétition de portefeuille, accord inter-solveurs et certificats vérifiés par le noyau | 50 ms – quelques secondes | Parseurs critiques pour la sécurité, cryptographie et allocateurs |
| `invariant <pred>` / `decreases <expr>` | Invariant inductif de boucle + mesure de terminaison stricte | Prouvé conjointement avec `@verify(formal)`+ | Chaque boucle à l’intérieur d’une fonction vérifiée formellement |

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

Compilez et vérifiez :

```bash
$ verum verify
Verification Report:
============================================================
  ✓ clamp: Proved in 6.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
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

### Passer à la vérification approfondie et inter-solveurs {#graduating-to-thorough-and-cross-solver-verification}

Pour le 1 % critique de votre code, passez au-delà de `@verify(formal)` :

```verum
@verify(thorough)
fn invariant_heavy_function(...) -> ... { ... }

@verify(reliable)
fn critical_security_function(...) -> ... { ... }
```

- **`@verify(thorough)`** associe une vérification SMT complète à un contrôle
  plus approfondi des invariants de boucles et de types.
- **`@verify(reliable)`** vérifie l'obligation sur plusieurs adaptateurs de
  solveurs et exige qu'ils concordent ; tout désaccord fait échouer la
  vérification avec des diagnostics.

### En cas d'échec SMT {#when-smt-fails}

Modes d'échec courants et correctifs :

**« Timeout after 10000ms (limit 10000ms) »** (le délai par défaut est `10_000` ms) : quantificateur non borné, forte
non-linéarité ou prédicat que le solveur ne parvient pas à décomposer.

- Ajoutez une assertion intermédiaire : `assert(helper_lemma());` — découpe
  la preuve.
- Déplacez un prédicat complexe dans une fonction nommée et réfléchie que le solveur
  puisse réutiliser.
- Passez à `@verify(thorough)` (vérification formelle + vérification complète
  des invariants) ou à `@verify(reliable)` (accord inter-solveurs), ou
  fournissez des indications `lemma` explicites et des preuves par tactiques
  via `@verify(proof)`.
- Bornez les quantificateurs : `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**« Counter-example: … »** : le solveur a trouvé une entrée qui viole
le contrat.

- Lisez attentivement le contre-exemple — parfois c'est le contrat qui est
  erroné, pas le code.
- Ou bien le code est erroné pour un cas que vous n'aviez pas envisagé.

**« Cannot prove termination »** : `decreases` manquant ou incorrect.

- Toute mesure bien fondée convient : `n - i`, `xs.len()`, ou des mesures
  lexicographiques séparées par des virgules (`decreases xs.len(), ys.len()`).
- Pour une récursion inhabituelle, fournissez `decreases measure_fn(&inputs)`.

### Conseil de workflow {#workflow-tip}

Commencez strict, relâchez si nécessaire :

```
@verify(runtime)      →   prototype ; assertions à l'exécution uniquement
@verify(static)       →   par défaut ; analyse conservatrice de flux de données
@verify(fast)         →   SMT borné
@verify(formal)       →   portefeuille SMT complet
@verify(proof)        →   preuve utilisateur par tactiques
@verify(thorough)     →   formel + invariants complets
@verify(reliable)     →   accord inter-solveurs
@verify(certified)    →   certificat de preuve revérifié par le noyau
```

Et continuez à faire descendre les éléments dans la liste à mesure que le code mûrit.

### Voir aussi {#see-also}

- **[Vérification graduelle](/fr/docs/verification/gradual-verification)**
- **[Routage SMT](/fr/docs/verification/smt-routing)** — comment les adaptateurs de solveurs sont choisis.
- **[Tutoriel sur les structures de données vérifiées](/fr/docs/tutorials/verified-data-structure)**
  — parcours complet avec invariants de boucle.
