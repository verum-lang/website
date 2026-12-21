---
sidebar_position: 12
title: "Calcul architectural modal-temporel (MTAC)"
description: "Raisonner sur QUAND les décisions architecturales sont prises, QUI les observe et sous QUELLE modalité elles tiennent. Six opérateurs MAL, cinq observateurs canoniques, six anti-patrons."
slug: "/fr/docs/architecture-types/mtac"
locale: "fr"
canonicalId: "architecture-types/mtac"
canonicalSha256: "af567a88650a1e97"
---

# Calcul architectural modal-temporel (MTAC) {#modal-temporal-architectural-calculus-mtac}

Le typage architectural statique répond à *ce qui est permis à l’instant présent*.
Les systèmes réels nécessitent aussi des réponses à *quand cela a-t-il été décidé ?*,
*qui l’observe ?*, et *sous quelle modalité cela tient-il ?*. Le
**Calcul architectural modal-temporel (MTAC)** est l’extension d’ATS-V vers le
temps ramifié, les décisions architecturales, les observateurs de Yoneda et la
qualification modale/temporelle.

Les notations statiques classiques traitent l’architecture comme un point unique
dans l’espace des formes. MTAC traite l’architecture comme un foncteur :

```text
arch_type<C>: TimeCategory × DecisionCategory × ObserverCategory → ShapeCategory
```

MTAC ajoute des primitives dans `core.architecture.mtac` (reflétant
`crates/verum_kernel/src/arch_mtac.rs`) qui imposent une classe dédiée
d’anti-patrons — des défauts qui mettent en jeu *quand*, *sous quelle branche
de décision* et *pour quel observateur* plutôt que *quoi*. Les six anti-patrons
MTAC (`AP-027` .. `AP-032`) résident dans cette couche.

Cette page couvre les primitives, les cinq observateurs canoniques, les six
opérateurs de logique architecturale modale (MAL) et la manière dont les portes
d’audit les consomment.

## 1. Pourquoi une couche temporelle et modale ? {#1-why-a-temporal-modal-layer}

Trois classes de bogues concrètes que le typage statique pur ne peut pas détecter :

### 1.1 Incohérence temporelle {#1-1-temporal-inconsistency}

Les propriétés architecturales d’un cog échouent à rester stables entre des
instants échantillonnés. Ce qui tenait à `t₀` dérive à `t₁`.

Exemple : les `temporal_samples` d’un cog enregistrent `Foundation.Hott` à
`TimePoint.Now` et `Foundation.Cubical` à `TimePoint.Future(...)` sans pont de
fondation explicite — l’invariant `Always(FoundationStable)` échoue le long de
la trajectoire.

C’est [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027).

### 1.2 Fragilité contrefactuelle {#1-2-counterfactual-brittleness}

Une paire de décisions contrefactuelle est déclarée sans invariants de stabilité
explicites (`stability_invariants: []`), ou un invariant de stabilité ne tient
que dans une seule branche de l’échange (`HoldsBaseOnly` / `HoldsAltOnly`).

Exemple : évaluer un échange entre deux choix de transport ou de fondation sans
déclarer quels `ArchProposition` (tels que `PublicApiUnchanged` ou
`FoundationStable`) doivent survivre à l’échange revient à revendiquer la
stabilité par absence de preuve.

C’est [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

### 1.3 Violation de propriété universelle {#1-3-universal-property-violation}

Une affirmation d’unicité liée à une propriété universelle est formulée sans
témoin d’unicité (`claimed_universal_property` renseigné avec
`uniqueness_witness: None`). Sans exhiber le témoin, le cog ne peut servir de
modèle canonique au sens de Yoneda.

Exemple : un cog revendique une garantie d’unicité par propriété universelle
pour une factorisation sans fournir l’identifiant `uniqueness_witness` qui
décharge cette unicité.

C’est [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030).

## 2. L’ensemble des primitives MTAC {#2-the-mtac-primitive-set}

Le module `core.architecture.mtac` de Verum (reflétant
`verum_kernel::arch_mtac`) définit les types MTAC canoniques :

```verum
public type TimePoint is
    | Past(Int)              // secondes depuis l'époque Unix (passé concret)
    | Now                    // instant présent
    | Future(Int)            // horodatage projeté
    | Counterfactual(Text);  // étiquette de branche d'histoire alternative

public type DecisionOption is {
    name: Text,
    description: Text,
};

public type Decision is {
    name: Text,
    options: List<DecisionOption>,
    chosen: Maybe<DecisionOption>,
    depends_on: List<Text>,
};

public type Observer is
    | EndUser(Text)          // sorte
    | PeerCog(Text)          // chemin de module
    | Stakeholder(Text)      // rôle
    | Auditor(Text)          // type d'audit
    | Adversary(Text);       // modèle de menaces

public type ArchProposition is
    | HasCapability(Text)    // étiquette de capacité
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);

public type ModalAssertion is
    | Necessity(ArchProposition)                             // □ A
    | Possibility(ArchProposition)                           // ◇ A
    | Eventually(ArchProposition)                            // ◇F A
    | Always(ArchProposition)                                // □G A
    | Until(ArchProposition, ArchProposition)                // A U B
    | CounterfactualImpl(ArchProposition, ArchProposition);  // A ⇨ B

public type ComplexityClass is
    | Trivial
    | Linear
    | Quadratic
    | ArchitecturalRedesign
    | Rewrite;

public type Reversibility is
    | AdjointReversible
    | Irreversible
    | BoundedReversible(Int);  // fenêtre en secondes

public type ArchEvolution is {
    trigger: Text,
    expected_time: TimePoint,
    cost_class: ComplexityClass,
    reversibility: Reversibility,
};

public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};

public type AdjunctionWitness is {
    forward_name: Text,
    backward_name: Text,
    preserved: List<ArchProposition>,
    gained: List<ArchProposition>,
};
```

`TimePoint` forme un ordre partiel non linéaire (et non un ordre total strict) :
`time_point_precedes` ordonne `Past(a) <= Past(b) < Now < Future(c) <= Future(d)`,
tandis que deux étiquettes `Counterfactual(branch)` distinctes sont incomparables
(`time_counterfactual_branches_isolated()`).

Côté noyau (`verum_kernel::arch_mtac`), `ModalAssertion::Counterfactual` et
`ArchProposition::Custom` utilisent des champs nommés correspondant aux mêmes
étiquettes (`"counterfactual"` et `"custom"`), épinglés des deux côtés par
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 3. L’ensemble des cinq observateurs canoniques {#3-the-five-roster-observer-set}

Les cinq sortes canoniques d’observateurs de MTAC sont exhaustives et renvoyées
par `observer_full_canonical_roster()` (taille épinglée à 5 par
`observer_roster_size_invariant()`). Par le lemme de Yoneda algorithmique
appliqué à l’architecture, la `ModuleShape` d’un cog est uniquement caractérisée
par ses projections sur l’ensemble des cinq observateurs (voir
`core.architecture.yoneda.ShapeObservation`) :

| Observateur | Étiquette | Surface de projection |
|-------------|-----------|-----------------------|
| **`EndUser(kind)`** | `end_user` | Interface publique : `exposes` + `lifecycle`. |
| **`PeerCog(module_path)`** | `peer_cog` | Appartenance à la composition + capacités de frontière (`requires`, `exposes`). |
| **`Stakeholder(role)`** | `stakeholder` | Profil de déploiement : `at_tier`, `foundation`, `lifecycle`, capacités de persistance. |
| **`Auditor(audit_kind)`** | `auditor` | Projection complète de `ModuleShape` (l’observateur le plus strict). |
| **`Adversary(threat_model)`** | `adversary` | Surface d’attaque : `exposes` + capacités réseau sortantes / d’exécution. |

Les observateurs ne sont *pas* un système de permissions à l’exécution — ce
sont les projections de foncteurs représentables utilisées pour l’équivalence
de Yoneda et l’attribution d’audit. Une refactorisation n’est équivalente au
sens de Yoneda que lorsque chaque observateur du répertoire complet des 5
s’accorde (la fermeture `AT-3` `kernel_arch_yoneda_canonical_roster_complete`
rejette les sous-ensembles sélectionnés).

Les discordances de registre d’observateur dans la prose de la chronique d’audit
sont interceptées par
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036) de la
bande CVE-AH, qui se déclenche lorsqu’un rôle d’observateur affirme dans un
registre conflictuel (par exemple, une observation `EndUser` formulant une
affirmation dans un registre d’auditeur ou de loi architecturale). Cela se
distingue de [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029), qui se
déclenche sur les refactorisations architecturales déclarées sans leur adjoint
inverse.

## 4. Les six opérateurs modaux {#4-the-six-modal-operators}

Les six opérateurs `ModalAssertion` forment la **logique architecturale modale
(MAL)** — combinant deux opérateurs modaux S4/S5, trois opérateurs temporels
LTL et un conditionnel contrefactuel :

| Opérateur | Notation | Classification | Signification opérationnelle |
|-----------|----------|----------------|------------------------------|
| `Necessity(A)` | `□ A` | Modal (`modal_is_modal`) | `A` doit tenir dans chaque futur possible / branche de décision. |
| `Possibility(A)` | `◇ A` | Modal (`modal_is_modal`) | `A` tient dans au moins un futur possible / une branche de décision. |
| `Eventually(A)` | `◇F A` | Temporel (`modal_is_temporal`) | `A` tient à un certain `TimePoint` futur. |
| `Always(A)` | `□G A` | Temporel (`modal_is_temporal`) | `A` tient à tout `TimePoint` futur. |
| `Until(A, B)` | `A U B` | Temporel (`modal_is_temporal`) | `A` tient jusqu’à ce que `B` tienne. |
| `CounterfactualImpl(A, B)` | `A ⇨ B` | Contrefactuel (ni modal ni temporel) | Si `A` tenait sous une décision alternative, `B` tiendrait ; fait le pont avec le [moteur contrefactuel](./counterfactual.md). |

L’épingle de sûreté `modal_temporal_disjoint()` impose que `modal_is_modal` et
`modal_is_temporal` soient strictement disjoints sur les six variantes,
`CounterfactualImpl` occupant sa propre branche.

## 5. Le contexte de diagnostic {#5-the-diagnostic-context}

`verum_kernel::arch_anti_pattern::DiagnosticContext` côté noyau porte les
emplacements d’entrée MTAC consommés par les vérificateurs de phase de bundle :

| Champ dans `DiagnosticContext` | Type (noyau) | Ce qu’il suit |
|--------------------------------|--------------|---------------|
| `temporal_samples` | `Vec<(TimePoint, Shape)>` | Formes échantillonnées sur des instants pour la stabilité temporelle. |
| `counterfactual_pairs` | `Vec<CounterfactualPair>` | Échanges de décisions et leurs `stability_invariants` déclarés. |
| `refactorings_without_adjoint` | `Vec<String>` | Refactorisations revendiquées sans témoin d’adjoint inverse. |
| `claimed_universal_property` | `Option<String>` | Affirmation d’unicité par propriété universelle attachée au cog. |
| `uniqueness_witness` | `Option<String>` | Terme témoin déchargeant `claimed_universal_property`. |
| `declared_evolutions` | `Vec<ArchEvolution>` | Évolutions futures déclarées et leurs chaînes de déclenchement. |
| `yoneda_observer_diff` | `Vec<(Observer, bool)>` | Indicateurs d’accord par observateur pour une refactorisation revendiquée équivalente au sens de Yoneda. |

Chaque anti-patron MTAC consomme son ou ses emplacements dédiés, tandis
qu’`AP-036` dans la bande CVE-AH consomme `observer_role_register_mismatches` :

| Anti-patron | Champs consommés |
|-------------|------------------|
| AP-027 TemporalInconsistency | `temporal_samples` |
| AP-028 CounterfactualBrittleness | `counterfactual_pairs` |
| AP-029 MissedAdjoint | `refactorings_without_adjoint` |
| AP-030 UniversalPropertyViolation | `claimed_universal_property`, `uniqueness_witness` |
| AP-031 PhantomEvolution | `declared_evolutions` |
| AP-032 YonedaInequivalentRefactor | `yoneda_observer_diff` |
| AP-036 ObserverImpersonation (CVE-AH) | `observer_role_register_mismatches` |

## 6. Adjonctions — la refactorisation comme transformation typée {#6-adjunctions-refactoring-as-typed-transformation}

`AdjunctionWitness` est le point d’entrée vers
l’[analyseur d’adjonctions](./adjunctions.md), qui reconnaît **quatre
adjonctions architecturales canoniques** (plus `CustomAdjunction(Text)`) et
rapporte leurs manifestes de préservation/gain :

- **Inline ⊣ Extract** (`InlineExtract`) — déplier un module ou un assistant en
  ligne (adjoint à gauche) vs l’extraire dans son propre cog (adjoint à droite).
- **Specialise ⊣ Generalise** (`SpecialiseGeneralise`) — rendre concrète une
  interface générique (gauche) vs élever une interface concrète au rang
  générique (droite).
- **Decompose ⊣ Compose** (`DecomposeCompose`) — scinder un cog en sous-cogs
  (gauche) vs fusionner des sous-cogs en un seul (droite).
- **Strengthen ⊣ Weaken** (`StrengthenWeaken`) — resserrer les invariants de
  frontière dans `preserves` (gauche) vs les relâcher (droite).

Pour chaque paire reconnue, l’analyseur vérifie la symétrie miroir
(`adjunction_witness_is_adjoint_of(f, g)`) et émet un **manifeste de
préservation/gain** (`PreservedCoverage` et `GainedCoverage`). Les chroniques
d’audit archivent ces manifestes afin que l’historique d’évolution
architecturale du projet soit lui-même auditable.

## 7. La bande d’anti-patrons MTAC {#7-the-mtac-anti-pattern-band}

Les six anti-patrons MTAC (`AP-027` .. `AP-032`) se déclenchent tous à la
**phase de bundle** — ils nécessitent des échantillons temporels multi-points,
des paires de décisions, des témoins de refactorisation ou des projections
d’observateurs fournis à l’échelle du graphe du projet plutôt que sur l’AST
d’un module statique isolé.

En résumé :

- **AP-027 TemporalInconsistency** — la fondation dérive entre au moins deux
  instants échantillonnés dans `temporal_samples` (erreur).
- **AP-028 CounterfactualBrittleness** — un `CounterfactualPair` déclare une
  liste `stability_invariants` vide (avertissement).
- **AP-029 MissedAdjoint** — une refactorisation est déclarée sans sa paire
  adjointe inverse (avertissement).
- **AP-030 UniversalPropertyViolation** — une affirmation d’unicité liée à une
  propriété universelle est formulée avec `uniqueness_witness: None` (erreur).
- **AP-031 PhantomEvolution** — une `ArchEvolution` déclarée possède un
  déclencheur vide ou valant `"never"` (avertissement).
- **AP-032 YonedaInequivalentRefactor** — une refactorisation revendiquée
  équivalente au sens de Yoneda modifie au moins une projection d’observateur
  dans `yoneda_observer_diff` (erreur).

Les discordances de registre de rôle d’observateur dans la prose de la chronique
d’audit sont interceptées par
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036) de la
bande CVE-AH, et non par un anti-patron MTAC.

Chacun est entièrement spécifié dans
[Anti-patrons modaux-temporels](./anti-patterns/mtac.md).

## 8. Exemple travaillé — évolution et engagements modaux {#8-worked-example-evolution-and-modal-commitments}

Utilisation directe des types de données `core.architecture.mtac` en code Verum
pour déclarer une décision résolue de rotation de clés, un chemin d’évolution
réversible et une paire contrefactuelle de stabilité :

```verum
mount core.architecture.mtac.{
    ArchEvolution,
    ArchProposition,
    ComplexityClass,
    CounterfactualPair,
    Decision,
    DecisionOption,
    Reversibility,
    TimePoint,
};

public fn key_rotation_evolution() -> ArchEvolution {
    ArchEvolution {
        trigger:       "key_age_exceeds_90_days",
        expected_time: TimePoint.Future(90 * 86400),
        cost_class:    ComplexityClass.Linear,
        reversibility: Reversibility.BoundedReversible(3600),
    }
}

public fn rotation_counterfactual() -> CounterfactualPair {
    let opt_90d = DecisionOption {
        name:        "rotate_90d",
        description: "Rotate signing keys every 90 days",
    };
    let opt_30d = DecisionOption {
        name:        "rotate_30d",
        description: "Rotate signing keys every 30 days",
    };
    CounterfactualPair {
        name: "rotation_cadence",
        base: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_90d),
            depends_on: [],
        },
        alternative: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_30d),
            depends_on: [],
        },
        stability_invariants: [
            ArchProposition.FoundationStable,
            ArchProposition.PublicApiUnchanged,
        ],
    }
}
```

Ce que vérifient les contrôles MTAC sur ces données :

- `trigger` est non vide et différent de `"never"`
  (`"key_age_exceeds_90_days"`) — `AP-031 PhantomEvolution` ne se déclenche pas.
- `stability_invariants` est non vide (`FoundationStable`,
  `PublicApiUnchanged`) — `AP-028 CounterfactualBrittleness` ne se déclenche
  pas.
- Les deux valeurs `Decision` se résolvent vers des options déclarées
  (`decision_is_resolved` renvoie `true`).

Au niveau des attributs, `verum_kernel::arch_parse::parse_mtac_decision` analyse
également la forme auxiliaire `@mtac_decision(...)` utilisant des noms de
variantes sans paramètres (`TimePoint.Now`, l’un quelconque des cinq noms
`Observer`, `ArchProposition.FoundationStable` / `PublicApiUnchanged`, et l’une
quelconque des six modalités MAL) :

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Always,
)
public fn rotate_signing_keys() -> Result<(), Text>;
```

## 9. Pourquoi MTAC fait partie d’ATS-V, et non du système de propriétés {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

Une question naturelle : *pourquoi MTAC est-il architectural plutôt que par
fonction ?* Deux raisons :

1. **Granularité.** MTAC suit les décisions et les chemins d’évolution tout au
   long de la *durée de vie du projet* — une décision de fondation ou de
   composition prise en v1.0 peut encore être porteuse en v3.5. Des annotations
   modales par fonction multiplieraient la charge d’annotation sans ajouter de
   précision.
2. **Projections d’observateurs.** Le répertoire canonique des cinq observateurs
   (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`) projette la
   `ModuleShape` d’un cog (`exposes`, `requires`, `foundation`, `at_tier`,
   `lifecycle`, `composes_with`). Ces projections se situent intrinsèquement au
   niveau du cog et du corpus.

MTAC réside donc dans la surface architecturale, où les décisions, les
évolutions et les équivalences d’observateurs sont vérifiées sur les formes et
consignées dans la chronique d’audit.

## 10. Références croisées {#10-cross-references}

- [Anti-patrons MTAC (AP-027 .. AP-032)](./anti-patterns/mtac.md)
- [Raisonnement contrefactuel](./counterfactual.md) — le moteur
  qui évalue `CounterfactualPair` et `InvariantStatus`.
- [Adjonctions](./adjunctions.md) — les quatre adjonctions
  architecturales canoniques.
- [Protocole d’audit](./audit-protocol.md) — les portes
  (`--counterfactual`, `--adjunctions`, `--yoneda`, `--bundle`) qui consomment
  les primitives MTAC.
- [Opérationnalisation](./operationalisation.md) — assistants MTAC sur données
  pures et épingles de sûreté dans `core.architecture.mtac`.
- [Trois axes orthogonaux](./orthogonality.md) — pourquoi MTAC est
  architectural, et non par fonction.
