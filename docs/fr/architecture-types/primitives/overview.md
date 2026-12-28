---
sidebar_position: 1
title: "Les huit primitives architecturales"
description: "Capability, Boundary, Composition, Lifecycle, Foundation, Tier, Stratum, Shape — les huit primitives natives de Verum sur lesquelles repose ATS-V."
slug: "/fr/docs/architecture-types/primitives"
locale: "fr"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "879facd600e53d30"
---

# Les primitives architecturales {#the-architectural-primitives}

Le système de types architecturaux pour Verum (ATS-V) n’importe aucun
concept étranger. Chaque affirmation architecturale — capacité, frontière,
cycle de vie, discipline de composition — s’exprime dans la *syntaxe
Verum existante* : variantes, enregistrements, attributs, protocoles. Les
primitives énumérées ci-dessous constituent le vocabulaire canonique.

Les huit premières (primitives par cog) décrivent l’intention architecturale
d’un cog isolé. La neuvième (CVE) définit comment un cog atteste de sa
propre décharge Constructif / Vérifiable / Exécutable. La dixième (Corpus)
couvre les propriétés inter-cogs dont aucun cog isolé ne peut attester seul.

Cette page sert de visite guidée. Chaque primitive dispose de sa propre
étude détaillée accessible depuis le tableau ; les lecteurs qui découvrent
ATS-V ont intérêt à lire cette page dans l’ordre, puis à consulter les
études détaillées selon l’ordre dans lequel elles interviennent dans leur
propre travail.

## 1. Vue d’ensemble des primitives {#1-the-primitives-at-a-glance}

### Primitives par cog {#per-cog-primitives}

| # | Primitive | Surface Verum | Question à laquelle elle répond | Étude détaillée |
|---|-----------|---------------|---------------------------------|-----------------|
| 1 | **Capability** | `type Capability is …` (variante) | Que peut *faire* ce cog ? | [détails](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }` (enregistrement) | Qu’est-ce qui traverse le bord du cog, et comment ? | [détails](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | Avec quels cogs pairs ce cog se compose-t-il ? | [détails](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …` (variante) | À quel stade CVE se trouve cet artefact ? | [détails](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …` (variante) | Quel profil métathéorique porte le corpus de preuves ? | [détails](./foundation.md) |
| 6 | **Tier** | `type Tier is …` (variante) | Où ce code s’exécute-t-il ? | [détails](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …` (variante) | Quelle strate d’admissibilité logique occupe-t-il ? | [détails](./stratum.md) |
| 8 | **Shape** | `type ModuleShape is { … }` (`Shape` côté noyau) | Le porteur agrégé — un `ModuleShape` *est* l’empreinte architecturale. | [détails](./shape.md) |

### Primitive d’attestation de décharge {#discharge-attestation-primitive}

| # | Primitive | Surface Verum | Question à laquelle elle répond | Étude détaillée |
|---|-----------|---------------|---------------------------------|-----------------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | Comment le cog atteste-t-il de sa décharge Constructif / Vérifiable / Exécutable ? | [détails](./cve.md) |

### Primitive inter-cogs {#cross-cog-primitive}

| # | Primitive | Surface Verum | Question à laquelle elle répond | Étude détaillée |
|---|-----------|---------------|---------------------------------|-----------------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | À quoi ressemble l’*ensemble du graphe des cogs* pris collectivement ? | [détails](./corpus.md) |

## 2. L’agrégat — `Shape` {#2-the-aggregate-shape}

Chaque cog déclare son intention architecturale via l’attribut
`@arch_module(...)`. Le compilateur lit cet attribut dans le porteur côté
noyau `verum_kernel::arch::Shape`, reflété dans la bibliothèque standard par
`core.architecture.types.ModuleShape` — un enregistrement à 13 champs
réunissant les primitives par cog, les indicateurs de présence des champs de
capacité rédigés, le triplet de clôture CVE, les déclarations CVE
facultatives et un indicateur de mode strict :

```verum
public type CapabilityFieldPresence is {
    requires: Bool,
    exposes:  Bool,
};

public type ModuleShape is {
    exposes:           List<Capability>,
    requires:          List<Capability>,
    capability_fields: CapabilityFieldPresence,
    preserves:         List<BoundaryInvariant>,
    consumes:          List<Text>,
    at_tier:           Tier,
    foundation:        Foundation,
    stratum:           MsfsStratum,
    cve_closure:       CveClosure,
    lifecycle:         Lifecycle,
    composes_with:     List<Text>,
    strict:            Bool,
    declarations:      Maybe<ShapeDeclarations>,
};
```

`ModuleShape` est le type architectural du cog. Deux cogs aux formes
compatibles se composent directement sous `A ⊗ B` ; les cogs dont les
fondations ou les niveaux d’exécution divergent exigent un pont explicite
(voir [composition](./composition.md)).

## 3. Comment `@arch_module` se projette sur `Shape` {#3-how-archmodule-reads-onto-shape}

L’annotation accepte des arguments nommés dans n’importe quel ordre — chaque
champ est facultatif en mode souple et prend par défaut la valeur de
`shape_default_for_unannotated()`. Une annotation minimale s’écrit :

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

…ce qui produit une forme aux contraintes `exposes` / `requires` omises
(`capability_fields: CapabilityFieldPresence { requires: false, exposes: false }`),
`Tier.MultiTier([Tier.Interp, Tier.Aot])`, `Foundation.ZfcTwoInacc` (la
valeur par défaut), `MsfsStratum.LFnd`, `strict: false` et
`declarations: Maybe.None`.

Une déclaration complète `Theorem` en mode strict fournit la clôture CVE et
`ShapeDeclarations` :

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("my_app.fetcher.fetch"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Authenticated outbound configuration fetcher",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module my_app.fetcher;
```

Le compilateur valide individuellement chaque champ lors de l’analyse
syntaxique, puis contrôle la forme vis-à-vis du corps du cog et du registre
des pairs. Déclarer dans `requires` une capacité que le corps n’exerce pas
est conservateur (exposé sous forme de `dead_rights` par `verum arch query`
lorsque le graphe d’appels est clos, ou signalé par avertissement via
`AP-017 OrphanCapability` pour les capacités concernées) ; l’inverse — le
corps exerce une capacité reconnue en dehors d’une liste `requires` rédigée
— déclenche
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001).

## 4. La discipline du « zéro nouvelle grammaire » {#4-the-discipline-of-no-new-grammar}

Chaque primitive utilise l’une des trois formes grammaticales Verum
préexistantes :

- **Types de variantes** (`type X is A | B(T) | …`) portent les
  énumérations : `Capability`, `Lifecycle`, `Foundation`, `Tier`,
  `MsfsStratum`, `BoundaryInvariant`, `WireEncoding`, etc.
- **Types d’enregistrements** (`type X is { … }`) portent les agrégats :
  `Boundary`, `ModuleShape`, `CveClosure`, `ShapeDeclarations`, `Purpose`.
- **Attributs** (`@arch_module(...)`, `@arch_corpus(...)`,
  `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)`,
  `@framework(...)`, `@verify(...)`) portent les annotations attachées aux
  déclarations.

Il n’existe ni mot-clé `architecture`, ni mot-clé `capability`, ni forme
spéciale de déclaration `module …` réservée aux cogs architecturaux. La
discipline est *stricte* : une extension qui exigerait une nouvelle
production grammaticale serait le signe que cette primitive n’appartient pas
à l’ensemble canonique.

Cette discipline paie de trois manières :

1. **Réutilisation de l’outillage.** Le LSP, le formateur, l’analyseur
   syntaxique, le vérificateur de types et l’expanseur de macros fonctionnent
   tous sur le code ATS-V sans aucune règle grammaticale particulière.
2. **Ergonomie de migration.** Une base de code peut adopter ATS-V de façon
   incrémentale — en annotant un cog à la fois — sans journée de bascule,
   sans scission de version d’analyseur syntaxique et sans mise à niveau du
   serveur de langage.
3. **Auto-application.** Le cog `core.architecture.types` d’ATS-V lui-même
   est annoté avec `@arch_module(...)`. Le vérificateur de types qui valide
   le code applicatif valide aussi les propres primitives d’ATS-V. Il
   n’existe aucune échappatoire privilégiée.

## 5. Lire les primitives sans contexte préalable {#5-reading-primitives-without-context}

Chaque étude détaillée de primitive est autonome. Vous pouvez lire
[capability](./capability.md) sans avoir d’abord lu
[boundary](./boundary.md). Les références croisées à l’intérieur des études
détaillées pointent toutes vers d’autres documents de cette catégorie et
vers les types associés de la bibliothèque standard `core/` — jamais vers
des spécifications internes.

Un lecteur entrant dans le système sans exposition préalable au typage
architectural tirera le meilleur parti de l’ordre de lecture suivant :

1. **[Lifecycle](./lifecycle.md)** — la taxonomie CVE à 7 symboles.
   `Lifecycle` est la primitive la plus simple et celle qui apparaît le plus
   souvent en revue de code.
2. **[Capability](./capability.md)** — le type de « permission » de première
   classe. Les capacités sont l’unité d’autorité architecturale et sont
   conservées à travers la composition.
3. **[Shape](./shape.md)** — l’agrégat. Une fois `Lifecycle` et `Capability`
   familiers, le reste des champs de `ModuleShape` se lit aisément.
4. **[Foundation](./foundation.md)** — le profil métathéorique.
   Particulièrement important pour les équipes qui combinent plusieurs
   corpus de preuves.
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** — placement
   d’exécution et positionnement d’admissibilité logique. La plupart des
   cogs utilisent les valeurs par défaut (`MultiTier([Interp, Aot])` ou
   `Aot`, `LFnd`) ; ces primitives comptent surtout pour les ponts
   inter-niveaux et la stratification des corpus de preuves.
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** — la
   discipline du trafic inter-cogs. La plupart des cogs utilisent des
   valeurs par défaut raisonnables ; ces primitives deviennent structurantes
   dans les projets multi-cogs.

## 6. La discipline par l’exemple {#6-the-discipline-by-example}

Un court exemple commenté montre comment les primitives s’emboîtent.
Supposons un cog de règlement de paiement dont l’intention architecturale
est :

- Artefact de classe *Theorem* (porteur, doté d’une clôture CVE complète et
  d’un `Purpose` / `CognitiveSubstrate` déclaré).
- Requiert des lectures sur la base de données du grand livre, des écritures
  de règlement, du gRPC sortant vers un détecteur de fraude ainsi que des
  lectures du journal et de la configuration, tout en offrant la persistance
  de règlement aux appelants en amont.
- Se compose avec `payment.fraud` et `payment.audit`.
- S’exécute au niveau AOT 1 dans une fondation ZFC + 2-inacc, strate `LFnd`.

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Config("settlement")),
    ],
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

La phase ATS-V lit ceci comme huit obligations interdépendantes :

1. **Lifecycle** — déclare un `Theorem` `[T]` ; une clôture CVE complète est
   obligatoire (`AP-010`), et en mode strict `Purpose` (`AP-037`) et
   `CognitiveSubstrate` (`AP-038`) sont requis.
2. **Foundation** — le corpus de preuves utilise `ZfcTwoInacc` ; les
   citations étrangères vers HoTT ou Cubical exigent un foncteur-pont
   (`AP-005`, `AP-026`).
3. **Stratum** — se fixe à `LFnd` ; déclarer `LAbs` est rejeté sans
   condition (`AP-011 AbsoluteBoundaryAttempt`).
4. **Tier** — le corps cible le niveau AOT 1 ; les niveaux de pairs
   incompatibles déclenchent `AP-004 TierMixing` (l’analyseur de
   `@bridge_tier(...)` existe dans `verum_kernel::arch_parse`, bien que
   `check_tier_mixing` ne consulte pas encore `@bridge_tier` pour lever
   les discordances).
5. **Capability `requires`** — verrouille ce que le corps est autorisé à
   exercer (lectures du grand livre, écritures de règlement, gRPC sortant,
   journal, configuration). Toute capacité reconnue exercée par le corps en
   dehors de `requires` déclenche `AP-001 CapabilityEscalation`.
6. **Capability `exposes`** — déclare la surface offerte aux pairs en
   composition (`B.requires ⊆ A.exposes`, appliqué par
   `AP-018 MissingHandoff` dans `verum_kernel::arch_composition` et les
   sondes du noyau ; pas encore câblé dans `phase_ats_v`) ; elle
   n’élargit pas les propres permissions du corps.
7. **Invariants de frontière** — déclare une sémantique tout-ou-rien, un
   traitement authentifié d’abord et le respect de la contre-pression
   (`AP-012 InvariantViolation` et `AP-014 UnauthenticatedCrossing`
   résident dans `verum_kernel::arch_anti_pattern` et sont exercés par
   `arch_probe` et les tests unitaires plutôt qu’alimentés aujourd’hui par
   des parcours de corps dans `phase_ats_v`).
8. **Composition** — déclare les arêtes sortantes vers les pairs
   `payment.fraud` et `payment.audit` pour l’ordre de cycle de vie entre
   pairs (`AP-009` / `AP-024`) et la compatibilité de fondation entre pairs
   (`AP-005` / `AP-019`) ; la détection de cycles (`AP-003`) s’exécute
   dans `verum audit --arch-corpus` sur les arêtes `mount` résolues (pas
   encore câblée depuis `composes_with` dans `phase_ats_v`).

Ces obligations vivent dans le système de types. La phase ATS-V émet des
diagnostics stables `ATS-V-AP-NNN` pour chaque violation aux côtés des
erreurs de types ordinaires.

## 7. Comment chaque primitive s’articule avec le reste du système {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| Primitive | Se connecte à … |
|-----------|-----------------|
| **Capability** | le système de propriétés (`PropertySet`), le système de contextes (`using [...]`), l’inférence de capacités par lignes (`verum arch query`) et [Trois axes orthogonaux](../orthogonality.md). |
| **Boundary** | l’encodage filaire (`core.encoding`), la contre-pression (`core.runtime`) et l’authentification (`core.security`). |
| **Composition** | le système de modules (`mount`), `core.architecture.composition` et les dépendances de paquets de cogs (`verum package`). |
| **Lifecycle** | CVE (les [sept symboles](../cve/seven-symbols.md)), les rapports d’audit et la maturation du corpus de preuves. |
| **Foundation** | l’inventaire des axiomes de cadre (`verum audit --framework-axioms`), la classification des fondations (`verum audit --foundation-profiles`) et l’export de preuves. |
| **Tier** | le pipeline bytecode VBC + LLVM AOT + GPU ; `verum run --interp` vs `--aot`. |
| **Stratum** | l’admissibilité logique (`AP-011`) et la discipline de [Coordonnée MSFS](../../verification/msfs-coord.md). |
| **Shape** | le porteur agrégé — consommé par `verum arch check`, `verum arch query`, `verum inspect` et chaque porte d’audit ATS-V. |

Chaque connexion est documentée dans l’étude détaillée correspondante.

## 8. Ce que l’annotation ATS-V n’est *pas* {#8-what-ats-v-annotation-is-not}

Quelques clarifications qui évitent les lectures erronées courantes.

- **`@arch_module(...)` n’est pas un système de permissions à l’exécution.**
  C’est un *type* — une spécification architecturale statique vérifiée
  vis-à-vis du corps et du graphe des pairs. Le raccordement des dépendances
  à l’exécution est le rôle du
  [système de contextes](../../language/context-system.md).
- **Un `ModuleShape` n’a aucune représentation à l’exécution par appel.** Le
  compilateur vérifie `Shape` statiquement à la compilation avec un surcoût
  de répartition nul à l’exécution. Pour l’audit de chaîne
  d’approvisionnement sans code source, les binaires AOT intègrent un
  manifeste JSON en lecture seule `VERUM_SHAPE_MANIFEST_v1` lisible via
  `verum inspect <binary> [--json]`.
- **Sur-déclarer `requires` est conservateur, pas une erreur d’escalade.**
  La *sous-déclaration* (le corps utilise X en dehors d’une liste `requires`
  rédigée) déclenche `AP-001`. Les entrées sur-déclarées inutilisées
  apparaissent sous forme de `dead_rights` dans `verum arch query` une fois
  le graphe d’appels clos (et les capacités inutilisées pertinentes émettent
  un avertissement via `AP-017`).
- **`requires: []` n’est pas équivalent à l’omission de `requires`.** Une
  liste vide explicite contraint le corps à zéro capacité requise
  (`capability_fields.requires == true`) ; omettre `requires` laisse le
  corps non contraint (`capability_fields.requires == false`). En revanche,
  `composes_with: []` déclare simplement aucun pair de composition sortant.

## 9. Références croisées {#9-cross-references}

- [Capability — possibilité de première classe](./capability.md)
- [Boundary — trafic typé inter-cogs](./boundary.md)
- [Composition — algèbre de composition des cogs](./composition.md)
- [Lifecycle — taxonomie CVE à 7 symboles](./lifecycle.md)
- [Foundation — profil métathéorique](./foundation.md)
- [Tier — placement d’exécution](./tier.md)
- [Stratum — strate d’admissibilité logique](./stratum.md)
- [Shape — porteur agrégé](./shape.md)
- [CVE — primitives Constructif / Vérifiable / Exécutable](./cve.md)
- [Corpus — primitives inter-cogs](./corpus.md)
- [Trois axes orthogonaux](../orthogonality.md) — capacité vs propriété vs
  contexte.
- [Vue d’ensemble des anti-patrons](../anti-patterns/overview.md) — les
  quarante-six défauts canoniques détectés par ATS-V à travers cinq bandes
  (`AP-001`..`AP-046`).
- [Protocole d’audit](../audit-protocol.md) — comment exécuter les portes
  d’audit qui consomment les Shapes.
