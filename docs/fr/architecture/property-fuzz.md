---
sidebar_position: 13
title: "Fuzzing par propriétés"
description: "Fuzzing par propriétés génératif et par mutation sur la liste de graines de la batterie canonique. Chaque itération choisit une graine, échantillonne une chaîne de mutations de 1 à 3 éléments, l’applique et exécute le mutant via le registre de noyaux par défaut (emplacement A / B / C). Les désaccords sont automatiquement réduits à un cas minimal en échec ; les biais d’échantillonnage sont observables grâce à une instrumentation de couverture par mutation, par graine et sur la distribution des longueurs de chaîne."
locale: "fr"
canonicalId: "architecture/property-fuzz"
canonicalSha256: "2cc10259523cf037"
slug: "/fr/docs/architecture/property-fuzz"
---

# Fuzzing par propriétés {#property-fuzz}

> Statut : porte CI critique. 500 itérations de fuzzing à chaque
> version. Les désaccords sont automatiquement réduits à un cas minimal
> en échec pour le triage ; l’instrumentation de couverture met en évidence
> les biais d’échantillonnage lorsque la porte réussit.

## Démarrage rapide {#quick-start}

Exécutez une propriété algébrique déterministe d’involution (`reverse(reverse(xs)) == xs`) représentative des invariants de tests par propriétés et de fuzzing de Verum :

```verum
/// Deterministic property invariant: reversing a list twice restores the original sequence.
fn reverse_ints(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i = i - 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    let orig: List<Int> = [3, 1, 4, 1, 5];
    let rev = reverse_ints(&orig);
    let twice = reverse_ints(&rev);
    assert_eq(twice, orig);
    print(f"property-fuzz involution ok: len={twice.len()}");
}
```

## 1. Pourquoi cette porte existe {#1-why-this-gate-exists}

La batterie canonique de 24 certificats exerce la surface sélectionnée —
les formes auxquelles l’auteur du noyau a pensé pour ses tests. Mais un
noyau peut concorder sur chaque certificat sélectionné tout en divergeant
sur un cas limite que le concepteur n’avait pas envisagé. Deux noyaux
algorithmiquement distincts partageant un chemin de rejet rapide forment
l’angle mort classique : tous deux rejettent tôt la même famille de termes
mal formés et semblent identiques, tout en différant subtilement sur des
formes presque bien typées.

Le **fuzzing par propriétés** est le complément sur la longue traîne : il
prend les certificats du chemin d’acceptation de la batterie canonique comme
**graines**, applique des mutations structurelles (1 à 3 par itération) et
exécute chaque mutant sur chaque noyau enregistré. L’invariant de propriété
est le suivant :

> *Pour chaque mutant, chaque noyau enregistré parvient au même
> verdict (accepter ou rejeter).*

Un désaccord constitue le signal d’échec de l’audit — un bogue
d’implémentation d’un noyau correspond exactement à ce cas. Les 500
itérations s’exécutent entièrement en processus sans aucune dépendance
externe, ce qui garde la porte légère en CI.

Cette porte complète
[`--differential-kernel`](./three-kernel-differential.md) (qui exécute la
batterie canonique *sélectionnée* via le même registre) et
[`--differential-lean-checker`](./differential-lean-checker.md) (qui
exécute la batterie canonique entre langages Rust↔Lean).

## 2. Architecture {#2-architecture}

```
        seed_certificates() (15 certificats canoniques d’acceptation +
                             1 graine plus profonde construite à la main pour le combinateur K = 16 graines)
                       ↓
     [itération N — seed[N % seeds.len()]]
                       ↓
     sample_mutation_chain(rng, MAX_MUTATION_CHAIN_LEN=3)
                       ↓
        chain = [m₁, m₂, m₃]    ← 1–3 mutations tirées de la grammaire de 11
                       ↓
     apply_mutation_chain(seed, chain)
                       ↓
     mutant : Certificate
                       ↓
     KernelRegistry::default().verify_all(&mutant)
                       ↓
        MultiVerdict { agreement: Incomplete|Unanimous|UnanimousReject|Disagreement }
                       ↓
     ┌── Unanimous → couverture++  ────────────────────────┐
     ├── UnanimousReject → couverture++  ──────────────────┤
     └── Disagreement → RÉDUCTION ────────────────────────►│
                       ↓                                   │
            shrink_disagreement(registry, seed, chain)     │
                       ↓                                   │
            ShrinkReport { minimal_chain, steps_taken }    │
                       ↓                                   │
                       └───────────────────────────────────┘
                       ↓
     FuzzCampaignReport (verdicts + rapports de réduction + couverture)
```

## 3. Liste des graines {#3-seed-roster}

L’ensemble de graines provient des **certificats du chemin d’acceptation de
la batterie canonique** — les 15 certificats que chaque noyau enregistré
accepte. La liste de graines est ainsi partagée avec `--differential-kernel` :
une régression dans l’une ou l’autre porte exerce la même surface de termes.

Elle est enrichie d’une graine supplémentaire construite à la main — le
**combinateur K** (`λA. λB. λa. λ_. a` au type `ΠA. ΠB. Πa. Π_. A`) — qui
présente une imbrication de 4 lieurs, plus profonde que tout ce qui figure
dans la batterie canonique. Cela donne aux chaînes de mutations l’espace
nécessaire pour atteindre des formes inédites que les graines canoniques peu
profondes n’auraient pas pu produire à elles seules.

Total : 16 graines. Ajouter un nouveau certificat d’acceptation à la batterie
canonique l’ajoute automatiquement à la liste de graines du fuzzing.

## 4. Grammaire des mutations {#4-mutation-grammar}

11 mutations couvrent les arêtes critiques du noyau :

| Mutation | Ce qu’elle fait | Effet typique |
|----------|-----------------|---------------|
| `LiftAllUniverses { delta }` | Ajoute `delta` à chaque `Universe(level)` dans le terme ET le type, en parcourant les termes `Concrete` de `Level::Succ`/`Max` | Préserve généralement la typabilité (test de cumulativité) |
| `LiftTermUniversesOnly { delta }` | Relève uniquement les univers côté terme | Casse généralement — les deux noyaux DOIVENT rejeter à l’identique |
| `LiftClaimedTypeUniversesOnly { delta }` | Relève uniquement les univers côté type | Casse généralement — idem |
| `ReplaceTermWithUniverseZero` | Remplace le terme par `Universe(Concrete(0))` | Casse généralement |
| `ReplaceClaimedTypeWithUniverseZero` | Remplace le type par `Universe(Concrete(0))` | Casse généralement |
| `ReplaceTermWithFreeVariable { idx }` | Remplace le terme par `Var(idx)` (libre en contexte vide) | DOIT rejeter en `UnboundVariable` |
| `AppToNonFunction` | Enveloppe le terme dans `App(term, Universe(0))` | DOIT rejeter (`App` sur une non-fonction) |
| `WrapTermInExtraLam { domain }` | Enveloppe le terme dans une couche lambda supplémentaire | Casse généralement (le type du terme change) |
| `SwapTermAndType` | Échange les champs `term` et `claimed_type` | Casse généralement |
| `PiDomainToUniverseZero` | Remplace le domaine du lieur Pi supérieur par `Universe(0)` | Casse souvent la compatibilité du corps |
| `LamDomainToUniverseZero` | Remplace le domaine du lieur Lam supérieur par `Universe(0)` | Casse souvent |

Une **chaîne de mutations** consiste en 1 à 3 mutations appliquées en
séquence. Les chaînes de longueur > 3 saturent (les mutations cessent de
produire des formes inédites) et gaspillent le budget CI.
`MAX_MUTATION_CHAIN_LEN = 3` en est la constante.

## 5. Déterminisme + reproductibilité {#5-determinism-reproducibility}

Le PRNG est un xorshift64* initialisé par la constante `base_seed` de la
campagne (`0xA174_F022_5EE7_DEAD`). Aucune dépendance à la crate `rand` —
le noyau garde sa surface de dépendances minimale.

**Même graine → même séquence de mutants.** Un désaccord détecté en CI est
bissectable en relançant localement avec la graine enregistrée ; le triplet
exact `(iteration, seed_index, chain_tags)` dans le rapport d’audit
identifie de manière unique le mutant défaillant.

## 6. Réduction (shrinking) {#6-shrinking}

Lorsqu’un désaccord est découvert, le harnais **réduit automatiquement**
la chaîne vers un cas minimal en échec.

Algorithme : suppression gloutonne d’un élément, répétée jusqu’au point fixe.
À chaque étape, essayer de retirer une mutation de la chaîne (à chaque
position) et réexécuter via le registre. La première suppression qui
*préserve* le désaccord devient la nouvelle chaîne ; itérer. L’algorithme
termine lorsqu’aucune suppression d’un seul élément ne préserve le désaccord.

Pour `MAX_MUTATION_CHAIN_LEN = 3`, cela prend au plus 6 appels au registre
par réduction — coût négligeable face au budget d’exécution en CI.

Une chaîne réduite à vide constitue la classe de bogues la plus prioritaire :
la graine seule provoque déjà un désaccord, ce qui signifie que la dérive
d’implémentation entre noyaux existe sur la surface sélectionnée *non mutée*.
Ce cas est signalé distinctement dans la sortie d’audit.

## 7. Instrumentation de couverture {#7-coverage-instrumentation}

Trois axes de couverture sont enregistrés pour chaque campagne :

* **`per_mutation_hits`** — décompte par étiquette de mutation. Une
  mutation à zéro occurrence sur 500 itérations est suspecte (probablement
  un bogue de `sample_mutation` ou un renommage d’étiquette).
* **`per_seed_hits`** — décompte par indice de graine. Dans une campagne
  de 500 itérations sur 16 graines, chaque graine doit compter ≈ 31
  occurrences (ordonnancement en tourniquet).
* **`chain_length_distribution`** — histogramme des longueurs de chaîne
  observées. L’indice `i` contient le nombre d’itérations dont la chaîne
  avait pour longueur `i+1`. La distribution doit être approximativement
  uniforme sur `1..=MAX_MUTATION_CHAIN_LEN`.

Ces métriques sont affichées dans la sortie au format texte brut lorsque la
porte **réussit** — détectant un biais d’échantillonnage avant qu’il ne
masque un bogue du noyau.

## 8. Défauts que cette porte est conçue pour détecter {#8-defects-this-gate-is-designed-to-catch}

Les classes de bogues que cette porte détecte et que `--differential-kernel`
(batterie sélectionnée) ne peut pas atteindre :

* **Décalage de de Bruijn erroné dans un noyau** — un décalage cohérent
  avec lui-même mais en désaccord avec un noyau basé sur des fermetures.
  Les chaînes de mutations qui relèvent profondément les univers sollicitent
  la cascade de décalages.
* **Erreur de décalage de un dans l’arithmétique des univers** — chaque
  chaîne amorcée par `LiftAllUniverses` sonde l’échelle des univers.
* **Dérive de l’η-équivalence** — `WrapTermInExtraLam` produit des formes
  de η-rédex ; un noyau dépourvu d’η-équivalence diverge.
* **Capture lors de la substitution sur des lieurs masqués** — des
  réécritures enchaînées de domaines (`PiDomainToUniverseZero` puis
  `WrapTermInExtraLam`) construisent le motif de masquage.

## 9. Exécution locale {#9-running-locally}

```bash
verum audit --differential-kernel-fuzz

# Sortie JSON (détails complets des désaccords + matrice de couverture).
verum audit --differential-kernel-fuzz --format json
```

Sortie (extrait — porte réussie) :

```
Differential-kernel fuzz — mutation-based property testing
──────────────────────────────────────────────────────────
Iterations:            500
Base seed:             0xa174f0225ee7dead
Registered kernels:    proof_checker, proof_checker_nbe, kernel_v0
Unanimous accept:      X
Unanimous reject:      Y
✓ Disagreements:       0

Mutation coverage:
  app_to_non_function                       ~45
  lam_domain_to_universe_zero               ~45
  lift_all_universes                        ~45
  lift_claimed_type_universes_only          ~45
  ... (11 mutations, all > 0)

Chain-length distribution: len=1 → 167  len=2 → 167  len=3 → 166
```

## 10. Câblage en CI {#10-wiring-in-ci}

Fait partie de `verum audit --bundle`. Aucune dépendance externe —
entièrement en Rust dans le même processus.

```yaml
- name: Property fuzz over kernel registry
  run: verum audit --differential-kernel-fuzz
```

## 11. Maintenance {#11-maintenance}

**Ajouter une graine** : ajouter un certificat d’acceptation à la batterie
canonique. La liste des graines du fuzzing l’intègre automatiquement.

**Ajouter une mutation** :

1. Ajouter une variante à l’énumération `Mutation` dans le module de
   fuzzing différentiel.
2. Implémenter sa branche dans `apply_mutation`.
3. Étendre l’étiquette de diagnostic stable de la variante.
4. Étendre `sample_mutation` pour pouvoir la tirer.
5. Exécuter `verum audit --differential-kernel-fuzz` ; la nouvelle étiquette
   doit apparaître dans la matrice de couverture avec un nombre d’occurrences
   non nul.

**Trier un désaccord** :

1. Lire les détails du désaccord et la chaîne minimale réduite dans le
   rapport d’audit.
2. Reconstruire le mutant en appliquant la chaîne minimale à
   `seed_certificates()[seed_index]`.
3. Exécuter pas à pas les noyaux en désaccord indépendamment — le noyau qui
   produit le mauvais verdict selon les règles de typage dans
   `crates/verum_kernel/src/proof_tree.rs` et
   `crates/verum_proof/src/proof_checker.rs` contient le bogue.
4. Ajouter un certificat de régression reproduisant le mutant minimal à la
   batterie canonique afin que le bogue ne réapparaisse jamais silencieusement.

## 12. Références croisées {#12-cross-references}

- [Noyau de confiance](./trusted-kernel.md) — emplacement A.
- [Différentiel à trois noyaux](./three-kernel-differential.md) — la porte
  sœur sur batterie sélectionnée (même registre, distribution d’entrées
  différente).
- [Vérifieur différentiel Lean](./differential-lean-checker.md) — complément
  inter-langages.
- [Surface CLI `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tableau complet des options d’audit.
