---
sidebar_position: 7
title: "Tier — placement d'exécution"
description: "La primitive Tier : où le code d'un cog s'exécute (Interp, Aot, Gpu, Check, MultiTier). Les incompatibilités de niveau sans pont explicite déclenchent AP-004."
slug: "/fr/docs/architecture-types/primitives/tier"
locale: "fr"
canonicalId: "architecture-types/primitives/tier"
canonicalSha256: "9feb6f6d317f5531"
---

# Tier — placement d'exécution {#tier-execution-placement}

Un **niveau d'exécution** (*tier*) dans ATS-V désigne l'emplacement
d'exécution du code d'un cog : où le moteur d'exécution fait-il réellement
tourner le bytecode ? Le modèle d'exécution de Verum comporte plusieurs
niveaux qui partagent le bytecode VBC comme représentation intermédiaire
canonique tout en différant par leur compilation et leur distribution :

```verum
public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);
```

Cinq variantes :

- **Interp** — Interpréteur de Niveau 0. Démarrage instantané, sans
  compilation.
- **Aot** — Binaire natif compilé à l'avance (AOT) de Niveau 1 via LLVM.
- **Gpu** — Compilation ciblant le GPU via le backend d'abaissement GPU.
- **Check** — Vérification de types et analyse statique uniquement ; aucun
  code exécutable émis.
- **MultiTier(...)** — Code qui cible simultanément plusieurs niveaux listés.

Un cog déclare son niveau via `@arch_module(at_tier: Tier.Aot)`. Les
compositions de niveaux incompatibles et les appels inter-niveaux déclenchent
[`AP-004 TierMixing`](../anti-patterns/classical.md#ap-004).

:::note{title="Alignement inter-côtés"}
La variante limitée à la vérification s'écrit `Tier.Check` aussi bien dans
`core.architecture.types.Tier` que dans `verum_kernel::arch::Tier::Check`,
et est analysée par `verum_kernel::arch_parse::parse_tier`. Tout nom de variante non reconnu
fait échouer l'analyse avec `ArchParseError.UnknownVariant`. Voir le
[test d'alignement inter-côtés](../cross-side-pin.md) pour la discipline
d'alignement.
:::

## 1. Le paysage des niveaux d'exécution {#1-the-execution-tier-landscape}

Les voies d'exécution de Verum partagent le bytecode VBC comme représentation
intermédiaire canonique :

```text
   .vr source
        ↓
     parse → typecheck → ATS-V → verify
        ↓
     VBC bytecode (canonical IR)
        ↓
   ┌────┴────┬─────────┬──────────┐
   │         │         │          │
   ▼         ▼         ▼          ▼
 Interp    Aot       Gpu        Check
 (tier 0)  (tier 1)  (GPU)      (no exec)
```

La représentation en bytecode est partagée tandis que la distribution, la
latence de démarrage et les caractéristiques d'exécution varient selon le
backend. Voir [Niveaux d'exécution et profils](../../architecture/runtime-tiers.md)
pour les frontières d'exécution actuelles des backends et les écarts de parité
connus entre l'interpréteur et l'AOT.

## 2. `Tier.Interp` — l'interpréteur {#2-tier-interp-the-interpreter}

L'interpréteur de Niveau 0 exécute directement le bytecode VBC :

- **Démarrage :** immédiat, sans étape de compilation LLVM.
- **Vitesse en régime établi :** débit d'interpréteur, adapté au travail
  interactif.
- **Cas d'usage :** itération de développement, REPL, scripts et boucles de
  retour rapides.

Les cogs déclarés `Tier.Interp` communiquent une exécution interprétée comme
placement architectural.

## 3. `Tier.Aot` — le compilateur AOT {#3-tier-aot-the-aot-compiler}

La voie de Niveau 1 abaisse le bytecode VBC vers LLVM IR et produit un
binaire natif :

- **Démarrage :** compilation LLVM à l'avance, amortie par les compilations
  incrémentales.
- **Vitesse en régime établi :** objectif de parité avec le C natif (la barre
  1×).
- **Cas d'usage :** binaires de production, services longue durée et code
  sensible aux performances.

Les cogs non annotés utilisent par défaut `Tier.MultiTier([Tier.Interp, Tier.Aot])`
(ce qui correspond à `shape_default_for_unannotated()`), tandis que les modules
de production qui ne doivent jamais basculer sur une exécution interprétée
fixent explicitement `Tier.Aot`. L'environnement d'exécution AOT doit respecter
le [contrat sans libc](/fr/docs/architecture/no-libc-architecture) : appels
système directs sous Linux/FreeBSD, `libSystem` sous macOS, `kernel32`/`ntdll`
sous Windows et fonctionnalités bare-metal sur cibles embarquées. Sélectionner
`Tier.Aot` ne prouve pas la conformité à lui seul : des écarts subsistent au
niveau du runtime et de l'éditeur de liens, et l'artefact produit doit être
inspecté.

## 4. `Tier.Gpu` — abaissement GPU {#4-tier-gpu-gpu-lowering}

Le niveau GPU désigne la compilation et l'exécution ciblant le GPU :

- **Démarrage :** temps de compilation du backend GPU.
- **Régime établi :** exécution parallèle, vectorisée et native GPU.
- **Cas d'usage :** opérations tensorielles, simulations parallèles et charges
  de travail à parallélisme de données.

Le niveau GPU prend en charge un sous-ensemble des opérations VBC. Dans
l'interpréteur de Niveau 0, `GpuSubOpcode::Launch` et
`GpuSubOpcode::LaunchCooperative` agissent comme des bouchons de repli CPU
renvoyant `0`, `GpuSubOpcode::LaunchMultiDevice` exécute un simulateur sur
threads CPU, et les sous-opcodes GPU inconnus renvoient `NotImplemented` ;
les charges de travail GPU natives se compilent via la voie backend AOT/GPU
(`verum run --aot --gpu` ou `verum build`).

## 5. `Tier.Check` — interprétation abstraite uniquement {#5-tier-check-abstract-interpretation-only}

Le niveau `Check` vérifie le cog statiquement sans émettre de code exécutable.
Il est utilisé pour :

- Les cogs de spécification dont le rôle est de documenter une interface ou une
  théorie.
- Les cogs bouchons en attente d'implémentation à l'exécution.
- Les échafaudages de vérification statique qui ne s'exécutent jamais au
  runtime.

Un cog `Tier.Check` est admissible lors de la vérification et de l'audit mais
ne produit aucun artefact d'exécution. Comme `tier_compatible_with(Tier.Check,
other)` renvoie `false` pour chaque niveau exécutable (`Interp`, `Aot`, `Gpu`),
composer un cog `Tier.Check` avec un cog exécutable déclenche `AP-004`.

## 6. `Tier.MultiTier([...])` — cibles multi-niveaux {#6-tier-multitier-multi-tier-targets}

Un cog qui cible légitimement plusieurs niveaux — par exemple une bibliothèque
mathématique utilisée à la fois au Niveau 0 (pour l'évaluation en REPL) et au
Niveau 1 (en production) — déclare `Tier.MultiTier([Tier.Interp, Tier.Aot])`.

Selon `tier_compatible_with` (et `verum_kernel::arch::Tier::compatible_with` côté noyau), un cog
`MultiTier` se compose directement avec tout cog dont le niveau figure dans sa
liste autorisée sans déclencher `AP-004`. Lorsque deux formes `MultiTier` se
composent sous `A ⊗ B`, leurs listes de niveaux autorisés s'intersectent.

## 7. Le contrôle de mélange de niveaux {#7-the-tier-mixing-check}

`AP-004 TierMixing` (`ATS-V-AP-004`) se déclenche lorsqu'un cog de niveau `T1`
dépend d'un cog de niveau incompatible `T2` ou se compose avec lui (autrement
dit, `!tier_compatible_with(T1, T2)`) :

```verum
@arch_module(at_tier: Tier.Aot)
module my_app.production;

mount my_app.repl_helpers;

fn process(tx: Text) -> () {
    repl_helpers.dump(tx);    // déclenche AP-004 lorsque repl_helpers est Tier.Interp
}
```

Lorsque `AP-004` se déclenche, résolvez l'incompatibilité en effectuant l'une
des actions suivantes :

1. Supprimer la dépendance inter-niveaux (le code de production ne doit pas
   dépendre d'assistants réservés à l'interpréteur).
2. Promouvoir le cog appelé vers `Tier.MultiTier([Tier.Interp, Tier.Aot])`
   lorsque les deux niveaux sont réellement pris en charge.
3. Documenter une frontière de pont explicite avec `@bridge_tier(...)`
   (voir §8 ci-dessous concernant le câblage actuel du compilateur).

## 8. L'attribut `@bridge_tier(...)` {#8-the-bridgetier-attribute}

Lorsqu'une frontière inter-niveaux est intentionnelle, Verum reconnaît
l'attribut typé `@bridge_tier(from: ..., to: ...)` :

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump(tx: Text) -> () {
    print(tx);
}
```

L'analyseur d'attributs (`verum_kernel::arch_parse::parse_bridge_tier`) valide
les deux arguments nommés obligatoires (`from` et `to`) par rapport à `Tier`
et produit une valeur `verum_kernel::arch::BridgeTier` (actuellement testée
dans les tests unitaires du noyau sans aucun appelant côté compilateur ou
CLI pour le moment).

:::caution{title="Limitation actuelle"}
`parse_bridge_tier` n'est pas encore câblé dans le compilateur ou le pilote
CLI, le compilateur ne synthétise pas automatiquement de passerelle de
transition AOT-vers-interpréteur à l'exécution au site d'appel, et
`check_tier_mixing` vérifie `verum_kernel::arch::Tier::compatible_with` sur
les formes de modules déclarées et les `callee_tiers` résolus des pairs
sans consulter `@bridge_tier(...)`. Pour du code partagé entre
l'interpréteur et les compilations natives, privilégiez
`Tier.MultiTier([Tier.Interp, Tier.Aot])`.
:::

## 9. Interaction entre Tier et Lifecycle CVE {#9-tier-and-cve-lifecycle-interaction}

`Tier.Check` n'émet aucun code exécutable, tandis que `Lifecycle.Theorem(...)`
s'engage sur une clôture CVE+ complète sur les trois axes — Constructible
(`C`), Vérifiable (`V`) et Exécutable (`E`).

Deux contrôles indépendants font respecter cette frontière :

- **`AP-004 TierMixing` :** `Tier.Check` est incompatible avec `Tier.Interp`,
  `Tier.Aot` et `Tier.Gpu`, empêchant un module de spécification limité à la
  vérification d'entrer silencieusement dans une composition exécutable.
- **`AP-010 CveIncomplete` (`check_theorem_cve_required_v`) :** tout cog
  déclarant `Lifecycle.Theorem(...)` doit fournir les trois axes CVE
  (`constructive`, `verifiable_strategy` et `executable`), indépendamment de
  l'indicateur `strict`.

Un module de spécification limité à la vérification sans artefact exécutable
utilise donc `Lifecycle.Definition` ou `Lifecycle.Postulate(...)` :

```verum
@arch_module(
    at_tier:   Tier.Check,
    lifecycle: Lifecycle.Definition,
)
module my_app.spec_only;
```

## 10. Orthogonalité entre Tier et Foundation {#10-tier-and-foundation-orthogonality}

`Tier` et [`Foundation`](./foundation.md) sont orthogonaux — toute combinaison
est admissible :

| Foundation | Tier | Usage typique |
|------------|------|---------------|
| ZfcTwoInacc | Aot | Code de production |
| ZfcTwoInacc | Interp | Scripts de développement |
| Hott | Check | Recherche uniquement théorématique |
| Cic | Aot | Code de production vérifié |
| Cubical | Interp | REPL d'évaluateur cubique |

Les tableaux de compatibilité de `Foundation` et de `Tier` sont indépendants.
Un cog en `(Foundation.Hott, Tier.Aot)` reste soumis aux restrictions
d'extraction AOT de HoTT (le fragment constructif prend en charge
l'extraction). Le contrat sans libc de l'environnement d'exécution AOT généré
constitue une exigence supplémentaire d'implémentation et d'artefact ; la
vérification de types à elle seule ne prouve pas que la sortie liée le respecte.

## 11. Références croisées {#11-cross-references}

- [Primitive Stratum](./stratum.md) — la strate d'admissibilité logique
  appliquée par `AP-011 AbsoluteBoundaryAttempt` (et
  `CorpusInvariant.NoLAbsClaim`).
- [Primitive Lifecycle](./lifecycle.md) — la taxonomie CVE à 7 symboles qui
  interagit avec `Tier`.
- [Primitive Foundation](./foundation.md) — le profil métathéorique orthogonal
  à `Tier`.
- [Anti-patron AP-004 TierMixing](../anti-patterns/classical.md#ap-004).
- [Architecture → niveaux d'exécution](../../architecture/runtime-tiers.md)
  — détails d'implémentation de chaque niveau.
- [Architecture → bytecode VBC](../../architecture/vbc-bytecode.md)
  — la représentation intermédiaire partagée.
