---
sidebar_position: 12
title: "Adjonctions architecturales"
description: "Quatre adjonctions canoniques reconnues par l'analyseur dans les refactorisations architecturales : Inline ⊣ Extract, Specialise ⊣ Generalise, Decompose ⊣ Compose, Strengthen ⊣ Weaken."
slug: "/fr/docs/architecture-types/adjunctions"
locale: "fr"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "a9f5b79e7fc47b6a"
---

# Adjonctions architecturales {#architectural-adjunctions}

Une **adjonction** au sens architectural est une paire de foncteurs de
refactorisation `(F, G)` tels que `F: Old → New` ⊣ `G: New → Old` — une
transformation aller appariée à sa contrepartie inverse et accompagnée d'un
témoin explicite des propositions préservées et gagnées. L'analyseur
d'adjonctions d'ATS-V reconnaît quatre paires canoniques à partir des formes de
module avant/après (ainsi que des adjonctions personnalisées déclarées par
l'utilisateur) et vérifie les affirmations de préservation et de gain par
rapport aux deux formes.

L'analyseur est implémenté côté noyau dans
`crates/verum_kernel/src/arch_adjunction.rs` avec un miroir de données côté
Verum dans `core/architecture/adjunction.vr`, et il est exercé par la porte
d'audit `verum audit --adjunctions`.

## 1. Les quatre adjonctions canoniques {#1-the-four-canonical-adjunctions}

| Adjoint gauche (`Forward`) | Adjoint droit (`Backward`) | Reconnaisseur de delta de forme (dans le sens `Forward`) |
|---|---|---|
| **Inline** | **Extract** | `after.composes_with.len() < before.composes_with.len()` |
| **Specialise** | **Generalise** | `after.exposes.len() <= before.exposes.len()` avec `foundation` et `stratum` inchangés |
| **Decompose** | **Compose** | `after.composes_with.len() > before.composes_with.len()` |
| **Strengthen** | **Weaken** | `after.preserves.len() > before.preserves.len()` |

Lorsque `direction` vaut `RefactoringDirection.Backward`, le classificateur
échange `(before_shape, after_shape)` avant d'exécuter les reconnaisseurs afin
que les deux sens d'une paire adjointe correspondent à la même variante
`CanonicalAdjunction`. Les reconnaisseurs sont testés par ordre de priorité :
`StrengthenWeaken`, `DecomposeCompose`, `InlineExtract`,
`SpecialiseGeneralise`, et enfin `CustomAdjunction(name)` lorsqu'aucun des
quatre deltas canoniques ne correspond.

```verum
public type CanonicalAdjunction is
    | InlineExtract
    | SpecialiseGeneralise
    | DecomposeCompose
    | StrengthenWeaken
    | CustomAdjunction(Text);

public type RefactoringDirection is
    | Forward
    | Backward;
```

## 2. Couverture de préservation et de gain {#2-preservation-and-gain-coverage}

Chaque `Refactoring` associe des valeurs `ModuleShape` avant/après à un
`AdjunctionWitness` (issu de `core.architecture.mtac`) :

```verum
public type Refactoring is {
    name: Text,
    direction: RefactoringDirection,
    before_shape: ModuleShape,
    after_shape: ModuleShape,
    witness: AdjunctionWitness,
};

public type AdjunctionVerdict is
    | Accepted
    | BrokenAdjointPair
    | PreservationFailure
    | GainClaimFailure;
```

Pour chaque refactorisation, `analyze_refactoring` exécute quatre
vérifications :

1. **Classification** — inspecte le delta de forme avant/après pour sélectionner
   une variante `CanonicalAdjunction` (ou une étiquette personnalisée).
2. **Vérification de la paire adjointe** — vérifie l'égalité structurelle en
   miroir de `(forward_name, backward_name)` sous `is_adjoint_of`
   (`a.forward_name == b.backward_name && a.backward_name == b.forward_name`).
   Un échec produit `AdjunctionVerdict.BrokenAdjointPair`.
3. **Couverture de préservation (`PreservedCoverage`)** — vérifie chaque
   `ArchProposition` de `witness.preserved` par rapport à `before_shape` et
   `after_shape` :
   - `FoundationStable` exige `before.foundation == after.foundation`.
   - `PublicApiUnchanged` exige `before.exposes == after.exposes`.
   - `HasCapability` et les propositions personnalisées exigent que la
     proposition tienne dans les deux formes (`held_before && held_after`).
   Si l'une des propositions déclarées préservées échoue, le verdict est
   `AdjunctionVerdict.PreservationFailure`.
4. **Couverture de gain (`GainedCoverage`)** — vérifie chaque `ArchProposition`
   de `witness.gained`, en exigeant `!held_before && held_after`. Si un gain
   revendiqué était déjà vrai avant ou ne tient pas après, le verdict est
   `AdjunctionVerdict.GainClaimFailure`.

Lorsque toutes les vérifications réussissent, le verdict est
`AdjunctionVerdict.Accepted` avec une liste `diagnostics` vide.

```verum
public type PreservedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    preserved_actual: Bool,
};

public type GainedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    gained_actual: Bool,
};

public type AdjunctionAnalysis is {
    schema_version: Int,
    refactoring_name: Text,
    canonical: CanonicalAdjunction,
    direction: RefactoringDirection,
    adjoint_pair_present: Bool,
    preserved_coverage: List<PreservedCoverage>,
    gained_coverage: List<GainedCoverage>,
    verdict: AdjunctionVerdict,
    diagnostics: List<Text>,
};
```

## 3. Inline ⊣ Extract {#3-inline-extract}

L'adjonction Inline / Extract suit la réduction du degré de composition :

- **Inline** (`Forward`) — absorbe des cogs auxiliaires dans l'appelant de sorte
  que `after.composes_with` rétrécit
  (`after.composes_with.len() < before.composes_with.len()`).
- **Extract** (`Backward`) — extrait la logique vers des cogs auxiliaires de
  sorte que `composes_with` retrouve la liste des partenaires extraits.

**Témoin typique** : `forward_name: "inline"`, `backward_name: "extract"`, avec
`preserved: [ArchProposition.FoundationStable, ArchProposition.PublicApiUnchanged]`.

**Exemple concret** :

```verum
// AVANT — l'appelant compose avec my_app.format.user
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: ["my_app.format.user"],
)
module my_app.dashboard;

// APRÈS — auxiliaire inliné dans my_app.dashboard
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: [],
)
module my_app.dashboard;
```

Parce que `composes_with` est passé d'un partenaire à zéro tandis que
`foundation` et `exposes` sont restés identiques, l'analyseur classe le
mouvement comme `InlineExtract` (`inline_extract`) et renvoie `Accepted` :

```text
refactoring_name: inline_format_user
canonical:        inline_extract
direction:        forward
adjoint_pair:     true
preserved:        [foundation_stable: true, public_api_unchanged: true]
gained:           []
verdict:          accepted
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

L'adjonction Specialise / Generalise suit le rétrécissement d'interface sous une
fondation et une strate stables :

- **Specialise** (`Forward`) — conserve ou réduit `exposes`
  (`after.exposes.len() <= before.exposes.len()`) tandis que `foundation` et
  `stratum` restent inchangés (et que les comptes de `preserves` /
  `composes_with` ne déclenchent pas un reconnaisseur de priorité supérieure).
- **Generalise** (`Backward`) — élargit de nouveau `exposes` vers la surface de
  capacités plus générale sous les mêmes `foundation` et `stratum`.

Parce que `SpecialiseGeneralise` se situe après `StrengthenWeaken`,
`DecomposeCompose` et `InlineExtract` dans l'ordre de priorité du
classificateur, un mouvement qui modifie également `preserves` ou
`composes_with` est classé sous le delta structurel le plus spécifique.

## 5. Decompose ⊣ Compose {#5-decompose-compose}

L'adjonction Decompose / Compose suit le découpage et la fusion de modules :

- **Decompose** (`Forward`) — scinde un cog en sous-cogs de sorte que
  `after.composes_with.len() > before.composes_with.len()`.
- **Compose** (`Backward`) — refusionne les sous-cogs ensemble, inversant
  l'augmentation du degré de composition.

Lors de l'exécution du sens `Backward` (Compose), le classificateur échange
`(before_shape, after_shape)` avant de tester le delta de forme, de sorte que le
découpage comme sa fusion inverse sont tous deux classés `DecomposeCompose`
(`decompose_compose`).

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

L'adjonction Strengthen / Weaken suit les invariants de frontière déclarés dans
`ModuleShape.preserves` :

- **Strengthen** (`Forward`) — ajoute une ou plusieurs entrées
  `BoundaryInvariant` à `preserves`
  (`after.preserves.len() > before.preserves.len()`, par exemple l'ajout de
  `BoundaryInvariant.AllOrNothing` ou `BoundaryInvariant.AuthenticatedFirst`).
- **Weaken** (`Backward`) — retire des invariants déclarés de `preserves`.

`StrengthenWeaken` possède la priorité la plus élevée dans
`classify_refactoring`. Comme les trois autres paires canoniques, il est évalué
selon le même `AdjunctionVerdict` à quatre branches (`Accepted`,
`BrokenAdjointPair`, `PreservationFailure`, `GainClaimFailure`) : affaiblir une
forme tout en affirmant une proposition non préservée dans `witness.preserved`
produit `PreservationFailure`.

## 7. La sortie de la porte d'audit {#7-the-audit-gate-output}

`verum audit --adjunctions` exécute une batterie de vérification à six entrées
couvrant chacun des quatre reconnaisseurs canoniques (`inline_extract`,
`specialise_generalise`, `decompose_compose`, `strengthen_weaken`), un contrôle
négatif (`preservation_failure_pin`, où `foundation` dérive de `ZfcTwoInacc`
vers `Hott` sous `FoundationStable` et DOIT produire `preservation_failure`), et
une épingle de composition de chaîne en deux étapes (`chain_composition`). La
commande écrit `target/audit-reports/adjunctions.json` :

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_adjunction_analyzer",
  "spec": "ats-v spec §20.6",
  "load_bearing": true,
  "canonical_adjunction_count": 4,
  "battery_size": 6,
  "entries": [
    {
      "entry": "inline_extract",
      "expected_canonical": "inline_extract",
      "expected_verdict": "accepted",
      "observed_canonical": "inline_extract",
      "observed_verdict": "accepted",
      "pin_ok": true,
      "analysis": {
        "schema_version": 1,
        "refactoring_name": "inline_two_helpers",
        "canonical": "InlineExtract",
        "direction": "Forward",
        "adjoint_pair_present": true,
        "preserved_coverage": [],
        "gained_coverage": [],
        "verdict": "Accepted",
        "diagnostics": []
      }
    }
  ]
}
```

La commande réussit (`load_bearing: true`) si et seulement si chaque épingle de
la batterie correspond à sa classification canonique ou à son verdict attendu, y
compris le contrôle négatif `preservation_failure_pin`. Si une épingle échoue,
la commande se termine avec un code de sortie non nul.

## 8. Chaînes d'adjonctions {#8-adjunction-chains}

Les adjonctions se composent séquentiellement : si `F ⊣ G` et `F' ⊣ G'`, alors
`(F ∘ F') ⊣ (G' ∘ G)`. Une séquence en plusieurs étapes est représentée par
`RefactoringChain` et analysée par `analyze_chain` :

```verum
public type RefactoringChain is {
    steps: List<Refactoring>,
};

public type ChainAnalysis is {
    schema_version: Int,
    step_analyses: List<AdjunctionAnalysis>,
    chain_accepted: Bool,
};
```

```text
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

`chain_accepted` vaut `true` si et seulement si `step_analyses` est **non vide**
et que le verdict de chaque étape est `AdjunctionVerdict.Accepted`. Les chaînes
vides sont rejetées (`empty_chain_rejected_pin`) afin que l'absence d'étapes ne
puisse pas passer pour une chaîne valide.

## 9. Pourquoi c'est important {#9-why-this-matters}

Faire des refactorisations des transformations typées explicites transforme les
changements architecturaux en artefacts vérifiables :

1. **Les affirmations de préservation sont testées sur les formes.** Une
   refactorisation qui revendique `FoundationStable` ou `PublicApiUnchanged`
   tout en faisant dériver la `foundation` ou la surface `exposes` du module
   échoue avec `PreservationFailure`.
2. **Les affirmations de gain ne peuvent pas être vacueuses.** Une
   refactorisation qui revendique le gain d'une capacité (`HasCapability`) ne
   réussit que si la capacité était absente avant et présente après ; sinon elle
   échoue avec `GainClaimFailure`.
3. **Les changements à sens unique sont signalés.** Les refactorisations
   déclarées sans contrepartie adjointe correspondante remontent sous forme de
   [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029).

## 10. Références croisées {#10-cross-references}

- [Raisonnement contrefactuel](./counterfactual.md) — évaluation non destructive
  des propositions architecturales à travers des formes alternatives.
- [MTAC](./mtac.md) — `AdjunctionWitness`, `ArchProposition` et les primitives
  modales-temporelles partagées avec l'analyseur d'adjonctions.
- [Protocole d'audit](./audit-protocol.md) — le lanceur de la porte
  `--adjunctions`.
- [Vue d'ensemble des anti-patrons](./anti-patterns/overview.md) — le catalogue
  de 46 patrons incluant `AP-029 MissedAdjoint`.
