---
sidebar_position: 7
title: "Tier — placement d'exécution"
description: "La primitive Tier : où le code d'un cog s'exécute (Interp, Aot, Gpu, Check, MultiTier). Les incompatibilités de niveau sans pont explicite déclenchent AP-004."
slug: "/fr/docs/architecture-types/primitives/tier"
locale: "fr"
canonicalId: "architecture-types/primitives/tier"
canonicalSha256: "2ec516298c0110b1"
---

# Tier — placement d'exécution {#tier-execution-placement}

Un **niveau d'exécution** (*tier*) dans ATS-V désigne l'emplacement
d'exécution du code d'un cog : où le moteur d'exécution fait-il réellement
tourner le bytecode ? Le modèle d'exécution de Verum comporte plusieurs
niveaux qui partagent le même bytecode VBC (Verum Bytecode), mais diffèrent
par leur compilation et leur distribution :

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
- **Gpu** — Code ciblant le GPU via abaissement MLIR.
- **Check** — Interprétation abstraite uniquement ; aucun code émis.
- **MultiTier(...)** — Code qui cible plusieurs niveaux simultanément.

Un cog déclare son niveau via `@arch_module(at_tier: Tier.Aot)`. Les
incompatibilités sans pont explicite déclenchent
[`AP-004 TierMixing`](../anti-patterns/classical.md#ap-004).

:::note{title="Verrouillage de renommage"}
Des versions antérieures nommaient `TierCheck` la variante limitée à la
vérification de types. Le nom canonique est désormais `Check` — aligné sur
`verum_kernel::arch::Tier::Check` côté noyau et sur ce qu'accepte
l'analyseur syntaxique dans `arch_parse::parse_tier`. Tout code source
existant déclarant `Tier.TierCheck` échouera avec `UnknownVariant{kind:"Tier",
value:"TierCheck"}` et doit être renommé. Voir le
[test d'alignement inter-côtés](../cross-side-pin.md) pour la discipline
d'alignement.
:::

## 1. Le paysage des niveaux d'exécution {#1-the-execution-tier-landscape}

L'environnement d'exécution de Verum dispose de trois voies principales
d'exécution, partageant toutes le même bytecode VBC :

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
 Interp   Aot       Gpu        Check
 (tier 0) (tier 1)  (tier 1g)   (no exec)
```

Le bytecode est identique ; la distribution diffère. La correction est
identique sur toutes les voies — une fonction qui renvoie `42` renvoie
`42` quel que soit le niveau — mais les performances, le temps de
démarrage et les caractéristiques mémoire varient sensiblement.

## 2. `Tier.Interp` — l'interpréteur {#2-tier-interp-the-interpreter}

L'interpréteur de Niveau 0 exécute directement le bytecode VBC :

- **Démarrage :** instantané — aucune étape de compilation.
- **Vitesse en régime établi :** ~10 à 30 % du natif (typique d'un
  interpréteur).
- **Cas d'usage :** itération de développement, REPL, scripts,
  rechargement à chaud.

Les cogs déclarés `Tier.Interp` sont *censés* être exercés via
l'interpréteur. Ils peuvent tout de même être compilés en AOT (le bytecode
est le même), mais l'intention architecturale du cog est une exécution
interprétée.

## 3. `Tier.Aot` — le compilateur AOT {#3-tier-aot-the-aot-compiler}

La voie de Niveau 1 abaisse le bytecode VBC vers LLVM IR et produit un
binaire natif :

- **Démarrage :** temps de compilation LLVM (de quelques secondes à
  plusieurs minutes pour les grands projets) ; la compilation
  incrémentale amortit ce coût.
- **Vitesse en régime établi :** parité avec le C natif (la barre 1×).
- **Cas d'usage :** binaires de production, services longue durée, code
  sensible aux performances.

Les cogs déclarés `Tier.Aot` constituent la valeur par défaut pour le code
de production. L'environnement d'exécution AOT doit respecter le
[contrat sans libc](/fr/docs/architecture/no-libc-architecture) : appels
système directs sous Linux/FreeBSD, libSystem sous macOS, kernel32/ntdll
sous Windows et primitives bare-metal sur cibles embarquées. Sélectionner
`Tier.Aot` ne prouve pas la conformité : des écarts subsistent au niveau
du runtime et de l'éditeur de liens, et l'artefact produit doit être
inspecté.

## 4. `Tier.Gpu` — abaissement GPU {#4-tier-gpu-gpu-lowering}

Le niveau GPU abaisse un sous-ensemble du bytecode VBC vers MLIR pour une
exécution sur GPU :

- **Démarrage :** temps de compilation MLIR.
- **Régime établi :** parallèle, vectorisé, natif GPU.
- **Cas d'usage :** opérations tensorielles, simulations parallèles,
  primitives cryptographiques tirant parti du parallélisme.

Le niveau GPU prend en charge un *sous-ensemble* des opcodes VBC. Les cogs
déclarés `Tier.Gpu` ne doivent utiliser que le sous-ensemble pris en
charge ; les opérations non prises en charge sont diagnostiquées lors de
l'abaissement GPU.

## 5. `Tier.Check` — interprétation abstraite uniquement {#5-tier-check-abstract-interpretation-only}

Le niveau `Check` fait passer le cog par l'interprétation abstraite sans
émettre de code. Utilisé pour :

- Les cogs de spécification dont l'unique rôle est de documenter une
  interface.
- Les cogs bouchons en attente d'implémentation.
- Les échafaudages de test dont le comportement est vérifié
  statiquement.

Un cog `Tier.Check` est admissible lors de l'audit mais ne produit aucun
artefact d'exécution. Le composer avec un cog `Tier.Aot` sans pont
déclenche `AP-004`.

## 6. `Tier.MultiTier([...])` — cibles multi-niveaux {#6-tier-multitier-multi-tier-targets}

Un cog qui cible légitimement plusieurs niveaux — par exemple une
bibliothèque mathématique utilisée à la fois au Niveau 0 (pour
l'évaluation en REPL) et au Niveau 1 (en production) — déclare
`MultiTier([Tier.Interp, Tier.Aot])`. Le compilateur vérifie que le corps
du cog est admissible sous chacun des niveaux listés.

Un cog portant `MultiTier(...)` peut se composer avec des cogs situés à
n'importe lequel de ses niveaux listés sans attribut de pont.

## 7. Le contrôle de mélange de niveaux {#7-the-tier-mixing-check}

`AP-004 TierMixing` se déclenche lorsqu'un cog de niveau T1 appelle un cog
de niveau T2 (différent) sans attribut `@bridge_tier(...)` explicite :

```verum
@arch_module(at_tier: Tier.Aot)
module my_app.production;

@arch_module(at_tier: Tier.Interp)
module my_app.repl_helpers;

// Dans production.vr :
mount my_app.repl_helpers;
fn process(tx: Tx) -> ... {
    repl_helpers.dump(tx)              // <-- AP-004 ici
}
```

Le diagnostic identifie le site d'appel inter-niveaux et propose l'une
des actions suivantes :

1. Supprimer l'appel (le code de production ne doit pas dépendre
   d'assistants REPL).
2. Ajouter un attribut `@bridge_tier(from: Tier.Aot, to: Tier.Interp)` à
   la fonction appelée.
3. Promouvoir le cog appelé vers `Tier.MultiTier([Tier.Interp,
   Tier.Aot])`.

## 8. L'attribut `@bridge_tier(...)` {#8-the-bridgetier-attribute}

Lorsqu'un appel inter-niveaux est intentionnel, l'attribut de pont le rend
explicite et vérifiable :

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump(tx: Tx) -> ()
```

Le pont :

- Lève l'interdiction architecturale pour *cette fonction précise*.
- Insère une transition de niveau à l'exécution au site d'appel
  (l'appelant AOT invoque l'interpréteur pour la fonction appelée).
- Ajoute un coût de frontière de performance à la chronique d'audit.

La chronique d'audit consigne chaque pont de niveau pour examen.

## 9. Interaction entre Tier et Lifecycle CVE {#9-tier-and-cve-lifecycle-interaction}

Un cog `Tier.Check` ne peut pas déclarer `Lifecycle.Theorem(...)` — sans
émission de code, l'axe E est absent, alors qu'un `Theorem` exige un
axe E positif. Un tel cog doit être `Lifecycle.Definition` ou
`Lifecycle.Postulate(...)`.

Le contrôle L4 de `verum audit --bundle` applique cette règle :

```text
warning[ATS-V-LIFECYCLE-TIER-MISMATCH]: lifecycle exceeds tier strength
  --> src/spec_only.vr:1:1
   |
 1 | @arch_module(
 2 |     at_tier:  Tier.Check,
 3 |     lifecycle: Lifecycle.Theorem("v1.0"),
 4 | )
   |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ Theorem requires
   |                                          executable code,
   |                                          but tier is Check.
   |
help: change lifecycle to Definition or Postulate, or
      change tier to Interp / Aot / Gpu.
```

## 10. Orthogonalité entre Tier et Foundation {#10-tier-and-foundation-orthogonality}

`Tier` et [`Foundation`](./foundation.md) sont orthogonaux — toute
combinaison est admissible :

| Foundation | Tier | Usage typique |
|------------|------|---------------|
| ZfcTwoInacc | Aot | Code de production |
| ZfcTwoInacc | Interp | Scripts de développement |
| Hott | Check | Recherche uniquement théorématique |
| Cic | Aot | Code de production vérifié façon Coq |
| Cubical | Interp | REPL d'évaluateur cubique |

Les tableaux de compatibilité de `Foundation` et de `Tier` sont
indépendants. Un cog en `(Foundation.Hott, Tier.Aot)` reste soumis aux
restrictions d'extraction AOT de HoTT (le fragment constructif prend en
charge l'extraction). Le contrat sans libc de l'environnement d'exécution
AOT généré constitue une exigence supplémentaire d'implémentation et
d'artefact ; la vérification de types à elle seule ne prouve pas que la
sortie liée le respecte.

## 11. Références croisées {#11-cross-references}

- [Primitive Stratum](./stratum.md) — la strate d'admissibilité logique
  qui intervient dans `AP-006 RegisterMixing`.
- [Primitive Lifecycle](./lifecycle.md) — la taxonomie CVE à 7 symboles
  qui interagit avec `Tier`.
- [Primitive Foundation](./foundation.md) — le profil métathéorique
  orthogonal à `Tier`.
- [Anti-patron AP-004 TierMixing](../anti-patterns/classical.md#ap-004).
- [Architecture → niveaux d'exécution](../../architecture/runtime-tiers.md)
  — détails d'implémentation de chaque niveau.
- [Architecture → bytecode VBC](../../architecture/vbc-bytecode.md)
  — la représentation intermédiaire partagée.
