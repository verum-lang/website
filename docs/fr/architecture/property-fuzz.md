---
sidebar_position: 13
title: "Fuzzing par propriétés"
description: "Fuzzing par propriétés génératif et par mutation sur la liste de graines de la batterie canonique. Chaque itération choisit une graine, échantillonne une chaîne de 1 à 3 mutations, l’applique et soumet le mutant au registre de noyaux par défaut (emplacement A / B / C). Les désaccords sont réduits automatiquement à un cas d’échec minimal ; le biais d’échantillonnage est observable via une instrumentation de couverture par mutation, par graine et sur la distribution de longueur des chaînes."
locale: "fr"
canonicalId: "architecture/property-fuzz"
canonicalSha256: "3a512a5c00f4e72e"
slug: "/fr/docs/architecture/property-fuzz"
---

# Fuzzing par propriétés {#property-fuzz}

> Statut : porte CI structurante. 500 itérations de fuzzing à chaque
> publication. Les désaccords sont réduits automatiquement au cas d’échec minimal
> pour le triage ; l’instrumentation de couverture met en évidence tout biais d’échantillonnage
> lorsque la porte passe.

## 1. Pourquoi cette porte existe {#1-why-this-gate-exists}

La batterie canonique de 24 certificats exerce la surface sélectionnée — les
formes que l’auteur du noyau a pensé à tester. Mais un noyau peut concorder
sur chaque certificat sélectionné tout en divergeant sur un cas limite auquel le
conservateur de la batterie n’a jamais songé. Deux noyaux algorithmiquement distincts
partageant un chemin de rejet rapide constituent l’angle mort classique : tous deux
rejettent tôt la même famille de termes malformés et paraissent
identiques, tout en différant subtilement sur des formes presque bien typées.

Le **fuzzing par propriétés** est le complément sur la longue traîne : il prend les
certificats canoniques du chemin d’acceptation comme **graines**, applique des mutations
structurelles (1 à 3 par itération) et soumet chaque mutant à chaque
noyau enregistré. L’invariant de propriété est le suivant :

> *Pour chaque mutant, chaque noyau enregistré parvient au même
> verdict (acceptation ou rejet).*

Un désaccord constitue le signal d’échec de l’audit — un bogue d’implémentation
de noyau correspond exactement à ce cas. 500 itérations s’exécutent en ~50 ms ; peu coûteux en CI
et dense en détection de bogues.

Cette porte complète
[`--differential-kernel`](./three-kernel-differential.md) (qui
exécute la batterie canonique *sélectionnée* sur le même registre)
et [`--differential-lean-checker`](./differential-lean-checker.md)
(qui exécute la batterie sélectionnée entre langages Rust↔Lean).

## 2. Architecture {#2-architecture}

```
        seed_certificates() (16 certificats canoniques d’acceptation +
                             1 graine plus profonde construite à la main : combinateur K)
                       ↓
     [itération N — seed[N % seeds.len()]]
                       ↓
     sample_mutation_chain(rng, MAX_MUTATION_CHAIN_LEN=3)
                       ↓
        chain = [m₁, m₂, m₃]    ← 1–3 mutations tirées d’une grammaire de 11
                       ↓
     apply_mutation_chain(seed, chain)
                       ↓
     mutant : Certificate
                       ↓
     KernelRegistry::default().verify_all(&mutant)
                       ↓
        MultiVerdict { agreement: Unanimous|UnanimousReject|Disagreement }
                       ↓
     ┌── Unanimous → coverage++  ─────────────────────────┐
     ├── UnanimousReject → coverage++  ───────────────────┤
     └── Disagreement → SHRINK ──────────────────────────►│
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

L’ensemble de graines provient des **certificats d’acceptation de la batterie
canonique** — les 15 certificats que chaque noyau enregistré accepte. Cela
partage la liste de graines avec `--differential-kernel` : une régression
dans l’une ou l’autre porte exerce la même surface de termes.

Elle est enrichie d’une graine supplémentaire construite à la main — le **combinateur K**
(`λA. λB. λa. λ_. a` de type `ΠA. ΠB. Πa. Π_. A`) — qui possède une
imbrication à 4 lieurs, plus profonde que tout ce que contient la batterie canonique.
Cela laisse aux chaînes de mutation la marge nécessaire pour atteindre de nouvelles formes que les
graines canoniques peu profondes ne pourraient pas produire seules.

Total : 16 graines. Ajouter un nouveau certificat d’acceptation à la batterie
canonique l’ajoute automatiquement à la liste des graines de fuzzing.

## 4. Grammaire de mutation {#4-mutation-grammar}

11 mutations couvrent les arêtes structurantes du noyau :

| Mutation | Ce qu’elle fait | Effet typique |
|----------|-----------------|---------------|
| `LiftAllUniverses { delta }` | Ajoute `delta` à chaque `Universe(level)` dans le terme ET le type, en parcourant les termes `Concrete` de `Level::Succ`/`Max` | Préserve généralement la typabilité (test de cumulativité) |
| `LiftTermUniversesOnly` | Élève uniquement les univers côté terme | Casse généralement — les deux noyaux DOIVENT rejeter à l’identique |
| `LiftClaimedTypeUniversesOnly` | Élève uniquement les univers côté type | Casse généralement — idem |
| `ReplaceTermWithUniverseZero` | Remplace le terme par `Universe(Concrete(0))` | Casse généralement |
| `ReplaceClaimedTypeWithUniverseZero` | Remplace le type par `Universe(Concrete(0))` | Casse généralement |
| `ReplaceTermWithFreeVariable { idx }` | Remplace le terme par `Var(idx)` (libre en contexte vide) | DOIT être rejeté comme `UnboundVariable` |
| `AppToNonFunction` | Enveloppe le terme dans `App(term, Universe(0))` | DOIT être rejeté (App sur une non-fonction) |
| `WrapTermInExtraLam { domain }` | Enveloppe le terme dans une couche lambda supplémentaire | Casse généralement (le type du terme change) |
| `SwapTermAndType` | Échange les champs `term` et `claimed_type` | Casse généralement |
| `PiDomainToUniverseZero` | Remplace le domaine du lieur Pi supérieur par `Universe(0)` | Casse souvent la compatibilité du corps |
| `LamDomainToUniverseZero` | Remplace le domaine du lieur Lam supérieur par `Universe(0)` | Casse souvent |

Une **chaîne de mutation** est une séquence de 1 à 3 mutations appliquées successivement.
Les chaînes > 3 saturent (les mutations cessent de produire des formes inédites) et
gaspillent du budget CI. `MAX_MUTATION_CHAIN_LEN = 3` en est la constante.

## 5. Déterminisme et reproductibilité {#5-determinism-reproducibility}

Le PRNG est xorshift64* initialisé par la constante `base_seed` de la
campagne (`0xA174_F022_5EE7_DEAD`). Aucune dépendance à la crate `rand` —
le noyau garde sa surface de dépendances minimale.

**Même graine → même séquence de mutants.** Un désaccord trouvé en CI
est bisectible en ré-exécutant localement avec la graine enregistrée ; le triplet
exact `(iteration, seed_index, chain_tags)` dans le rapport d’audit
identifie de manière unique le mutant défaillant.

## 6. Réduction (shrinking) {#6-shrinking}

Lorsqu’un désaccord est trouvé, le harnais **réduit automatiquement**
la chaîne vers un cas d’échec minimal.

Algorithme : suppression gloutonne d’un élément, répétée jusqu’au point fixe. À
chaque étape, essayer de retirer une mutation de la chaîne (à chaque
position) et ré-exécuter à travers le registre. La première suppression
qui *préserve* le désaccord devient la nouvelle chaîne ;
itérer. L’algorithme se termine lorsqu’aucune suppression d’un seul élément ne préserve
le désaccord.

Pour `MAX_MUTATION_CHAIN_LEN = 3`, cela prend au plus 6 appels au registre
par réduction — un coût négligeable face au budget d’exécution CI.

Une chaîne réduite à vide constitue la classe de bogue prioritaire : la
graine seule provoque un désaccord, ce qui signifie que la dérive d’implémentation entre noyaux
existe sur la surface sélectionnée *non mutée*. Ce cas est signalé
distinctement dans la sortie d’audit.

## 7. Instrumentation de couverture {#7-coverage-instrumentation}

Trois axes de couverture sont enregistrés pour chaque campagne :

* **`per_mutation_hits`** — compteur par étiquette de mutation. Une
  mutation à zéro occurrence sur 500 itérations est suspecte (probablement
  un bogue de `sample_mutation` ou un renommage d’étiquette).
* **`per_seed_hits`** — compteur par indice de graine. Dans une campagne
  de 500 itérations sur 16 graines, chaque graine devrait obtenir ≈ 31
  occurrences (ordonnancement tourniquet).
* **`chain_length_distribution`** — histogramme des longueurs de chaînes
  observées. L’indice `i` contient le nombre d’itérations dont la chaîne
  avait pour longueur `i+1`. La distribution doit être approximativement uniforme sur
  1..=`MAX_MUTATION_CHAIN_LEN`.

Affiché dans la sortie au format brut lorsque la porte **passe** —
détecte les biais d’échantillonnage avant qu’ils ne masquent un bogue de noyau.

## 8. Défauts que cette porte est conçue pour détecter {#8-defects-this-gate-is-designed-to-catch}

Les classes de bogues que cette porte détecte et que
`--differential-kernel` (batterie canonique) ne peut pas détecter :

* **Décalage de de Bruijn erroné dans un noyau** — un décalage qui
  s’accorde avec lui-même mais diverge d’un noyau fondé sur des
  fermetures. Les chaînes de mutation qui élèvent profondément les univers
  exercent la cascade de décalages.
* **Erreur d’une unité dans l’arithmétique des univers** — toute chaîne
  menée par `LiftAllUniverses` sonde l’échelle des univers.
* **Dérive d’η-équivalence** — `WrapTermInExtraLam` produit des formes
  de η-rédex ; un noyau auquel il manque l’η-équivalence diverge.
* **Capture lors de la substitution sur des lieurs masqués** — des réécritures
  enchaînées de domaines (`PiDomainToUniverseZero` puis
  `WrapTermInExtraLam`) construisent le motif de masquage.

## 9. Exécution en local {#9-running-locally}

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

## 10. Intégration en CI {#10-wiring-in-ci}

Fait partie de `verum audit --bundle`. Aucune dépendance externe — entièrement
en Rust dans le même processus.

```yaml
- name: Property fuzz over kernel registry
  run: verum audit --differential-kernel-fuzz
```

## 11. Maintenance {#11-maintenance}

**Ajouter une graine** : ajoutez un certificat du chemin d’acceptation à la batterie
canonique. La liste des graines de fuzzing l’intègre automatiquement.

**Ajouter une mutation** :

1. Ajoutez une variante à l’enum `Mutation` dans le module de
   fuzzing différentiel.
2. Implémentez sa branche dans `apply_mutation`.
3. Étendez l’étiquette de diagnostic stable de la variante.
4. Étendez `sample_mutation` pour la tirer au sort.
5. Exécutez `verum audit --differential-kernel-fuzz` ; la nouvelle étiquette
   doit apparaître dans la matrice de couverture avec un nombre d’occurrences non nul.

**Trier un désaccord** :

1. Lisez les détails du désaccord + la chaîne minimale réduite dans
   le rapport d’audit.
2. Reconstruisez le mutant en appliquant la chaîne minimale à
   `seed_certificates()[seed_index]`.
3. Exécutez pas à pas les noyaux en désaccord indépendamment — le noyau
   produisant le mauvais verdict selon les règles de typage
   (`docs/research/proof-tree-formalization.md`) porte le bogue.
4. Ajoutez un certificat de régression reflétant le mutant minimal à la
   batterie canonique afin que le bogue ne réapparaisse jamais silencieusement.

## 12. Références croisées {#12-cross-references}

- [Noyau de confiance](./trusted-kernel.md) — Emplacement A.
- [Différentiel à trois noyaux](./three-kernel-differential.md) —
  la porte sœur sur batterie sélectionnée (même registre, distribution
  d’entrée différente).
- [Vérificateur différentiel Lean](./differential-lean-checker.md) —
  complément inter-langages.
- [Surface CLI `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tableau complet des options d’audit.
