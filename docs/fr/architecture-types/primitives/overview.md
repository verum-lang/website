---
sidebar_position: 1
title: "Les huit primitives architecturales"
description: "Capability, Boundary, Composition, Lifecycle, Foundation, Tier, Stratum, Shape — les huit primitives natives de Verum sur lesquelles repose ATS-V."
slug: "/fr/docs/architecture-types/primitives"
locale: "fr"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "c24da45f2987ce5d"
---

# Les primitives architecturales {#the-architectural-primitives}

Le système de types architecturaux pour Verum (ATS-V) n'importe aucun
concept étranger. Chaque affirmation architecturale — capacité, frontière,
cycle de vie, discipline de composition — s'exprime dans la *syntaxe
Verum existante* : variantes, enregistrements, attributs, protocoles. Les
primitives énumérées ci-dessous forment le vocabulaire canonique.

Les huit premières (primitives par cog) décrivent l'intention architecturale
d'un cog isolé. La neuvième (CVE) décrit comment un cog atteste de sa
propre décharge Constructible / Vérifiable / Exécutable. La dixième (Corpus)
couvre les propriétés inter-cogs dont aucun cog isolé ne peut attester seul.

Cette page sert de visite guidée. Chaque primitive dispose de sa propre
documentation approfondie accessible depuis le tableau ; les lecteurs qui
découvrent ATS-V ont intérêt à lire cette page dans l'ordre, puis à
consulter les études détaillées selon l'ordre dans lequel elles
interviennent dans leur propre travail.

## 1. Vue d'ensemble des primitives {#1-the-primitives-at-a-glance}

### Primitives par cog {#per-cog-primitives}

| # | Primitive | Surface Verum | Question à laquelle elle répond | Étude détaillée |
|---|-----------|---------------|---------------------------------|-----------------|
| 1 | **Capability** | `type Capability is …` (variante) | Que peut *faire* ce cog ? | [détails](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }` (enregistrement) | Qu'est-ce qui franchit la frontière du cog, et comment ? | [détails](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | Quels autres cogs peuvent légalement se composer avec celui-ci ? | [détails](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …` (variante) | À quel stade CVE se trouve cet artefact ? | [détails](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …` (variante) | Quel profil métathéorique porte le corpus de preuves ? | [détails](./foundation.md) |
| 6 | **Tier** | `type Tier is …` (variante) | Où ce code s'exécute-t-il ? | [détails](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …` (variante) | Quel niveau de fondation modulaire stratifiée (MSFS) ? | [détails](./stratum.md) |
| 8 | **Shape** | `type Shape is { … }` (enregistrement) | Le porteur agrégé — une `Shape` *est* l'empreinte architecturale. | [détails](./shape.md) |

### Primitive d'attestation de décharge {#discharge-attestation-primitive}

| # | Primitive | Surface Verum | Question à laquelle elle répond | Étude détaillée |
|---|-----------|---------------|---------------------------------|-----------------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | Comment le cog atteste-t-il de sa décharge Constructible / Vérifiable / Exécutable ? | [détails](./cve.md) |

### Primitive inter-cogs {#cross-cog-primitive}

| # | Primitive | Surface Verum | Question à laquelle elle répond | Étude détaillée |
|---|-----------|---------------|---------------------------------|-----------------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | À quoi ressemble l'*ensemble du graphe des cogs* pris collectivement ? | [détails](./corpus.md) |

## 2. L'agrégat — `Shape` {#2-the-aggregate-shape}

Chaque cog déclare son intention architecturale via l'attribut
`@arch_module(...)`. Le compilateur lit cet attribut comme une valeur
`Shape` — un type enregistrement dont les champs regroupent sept des huit
primitives ainsi qu'un indicateur de mode strict et un triplet de clôture CVE :

```verum
public type Shape is {
    exposes:        List<Capability>,
    requires:       List<Capability>,
    preserves:      List<BoundaryInvariant>,
    consumes:       List<Text>,                  // liste d'étiquettes de ressources
    at_tier:        Tier,
    foundation:     Foundation,
    stratum:        MsfsStratum,
    cve_closure:    CveClosure,
    lifecycle:      Lifecycle,
    composes_with:  List<Text>,
    strict:         Bool,
};
```

La `Shape` constitue le type architectural du cog. Deux cogs ayant la même
`Shape` sont architecturalement interchangeables ; deux cogs ayant des
`Shape` différentes nécessitent un pont fonctoriel explicite pour se composer
(voir [composition](./composition.md)).

## 3. Comment `@arch_module` se projette sur `Shape` {#3-how-archmodule-reads-onto-shape}

L'annotation admet un ordre de champs flexible — chaque champ est
facultatif et prend par défaut une valeur neutre cohérente. Une
annotation minimale s'écrit :

```verum
@arch_module(lifecycle: Lifecycle.Theorem("v1.0"))
module my_app.checkout;
```

…ce qui se développe en une `Shape` avec `exposes` et `requires` vides,
`Tier.Aot`, `Foundation.ZfcTwoInacc` (valeur par défaut),
`MsfsStratum.LFnd` et `strict: false`. La forme longue complète est :

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Some("explicit_constructor"),
        verifiable_strategy: Some(VerifyStrategy.Certified),
        executable:          Some("verum extract --target=rust"),
    },
    strict:        true,
)
module my_app.fetcher;
```

Le compilateur valide chaque champ individuellement, puis valide la
*combinaison* par rapport au corps du cog. Déclarer
`Capability.Network(Tcp, Outbound)` alors que le corps ne l'exerce pas
effectivement est autorisé (la sur-déclaration est conservatrice) ;
l'inverse — le corps effectue un appel réseau alors qu'une liste `requires`
explicite l'omet — constitue une violation
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001).

## 4. La discipline « aucune nouvelle grammaire » {#4-the-discipline-of-no-new-grammar}

Chaque primitive emploie l'une des trois formes grammaticales préexistantes
de Verum :

- **Types somme (variantes)** (`type X is A | B(T) | …`) pour porter les
  énumérations : `Capability`, `Lifecycle`, `Foundation`, `Tier`,
  `MsfsStratum`, `BoundaryInvariant`, `WireEncoding`, etc.
- **Types enregistrement** (`type X is { … }`) pour porter les agrégats :
  `Boundary`, `Shape`, `CveClosure`.
- **Attributs** (`@arch_module(...)`, `@framework(...)`, `@verify(...)`)
  pour porter les annotations rattachées aux déclarations.

Il n'existe aucun mot-clé `architecture`. Il n'existe aucun mot-clé
`capability`. Il n'existe aucune forme spéciale de déclaration `module …`
pour les cogs architecturaux. La discipline est *stricte* : une extension
qui exigerait une nouvelle production grammaticale prouverait que la
primitive n'appartient pas à l'ensemble canonique.

Cette discipline procure trois avantages :

1. **Réutilisation de l'outillage.** Le serveur LSP, le formateur,
   l'analyseur syntaxique, le vérificateur de types et l'expanseur de macros
   fonctionnent sur le code ATS-V sans aucune logique spécifique.
2. **Ergonomie de migration.** Une base de code peut adopter ATS-V
   progressivement — en annotant un cog à la fois — sans bascule globale,
   sans scission de version d'analyseur syntaxique et sans mise à niveau
   du serveur de langage.
3. **Auto-application.** Le propre cog `core.architecture.types` d'ATS-V est
   annoté avec `@arch_module(...)`. Le vérificateur de types qui valide le
   code applicatif valide également les propres primitives d'ATS-V. Il
   n'existe aucune issue de secours privilégiée.

## 5. Lire les primitives sans contexte préalable {#5-reading-primitives-without-context}

La page détaillée de chaque primitive est autonome. Vous pouvez lire
[capability](./capability.md) sans avoir d'abord lu
[boundary](./boundary.md). Les renvois internes aux études détaillées
pointent tous vers d'autres documents de cette catégorie et vers les types
associés de la bibliothèque standard `core/` — jamais vers des
spécifications internes.

Un lecteur qui aborde le système sans exposition préalable au typage
architectural tirera le meilleur parti de l'ordre de lecture suivant :

1. **[Lifecycle](./lifecycle.md)** — la taxonomie CVE à 7 symboles.
   `Lifecycle` est la primitive la plus simple et celle que la plupart des
   revues de code mettent en avant.
2. **[Capability](./capability.md)** — le type « permission » de première
   classe. Les capacités constituent l'unité d'autorité architecturale et
   se conservent lors de la composition.
3. **[Shape](./shape.md)** — l'agrégat. Une fois `Lifecycle` et `Capability`
   familiers, le reste des champs de `Shape` se lit aisément.
4. **[Foundation](./foundation.md)** — le profil métathéorique.
   Particulièrement important pour les équipes qui combinent plusieurs
   corpus de preuves.
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** — placement
   d'exécution et positionnement MSFS. La plupart des cogs utilisent les
   valeurs par défaut (`Aot`, `LFnd`) ; ces primitives importent surtout
   pour la FFI inter-niveaux et pour la migration de corpus de preuves.
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** —
   la discipline des échanges inter-cogs. La plupart des cogs emploient les
   valeurs par défaut ; ces primitives deviennent déterminantes dans les
   projets multi-cogs.

## 6. La discipline par l'exemple {#6-the-discipline-by-example}

Un court exemple concret montre comment les huit primitives s'articulent.
Considérons un cog de traitement des paiements dont l'intention
architecturale est la suivante :

- Artefact de classe *Theorem* (essentiel, intégralement prouvé).
- Lit l'état du grand livre, écrit les enregistrements de règlement.
- Communique en gRPC sortant vers un détecteur de fraude.
- Se compose uniquement avec des cogs appartenant à la même frontière de
  sécurité.
- S'exécute au niveau AOT (Niveau 1) dans une fondation ZFC + 2-inacc,
  strate MSFS `LFnd`.

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
    ],
    requires:      [
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Clock),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    composes_with: ["payment.fraud", "payment.audit"],
    strict:        true,
)
module payment.settlement;
```

La phase ATS-V interprète cette déclaration comme huit obligations :

1. **Lifecycle** — le corps est intégralement prouvé ; `@verify(certified)`
   est attendu sur chaque fonction publique.
2. **Foundation** — le corpus de preuves utilise ZFC + 2-inacc ; toute
   citation externe vers HoTT ou Cubical exige un pont fonctoriel.
3. **Stratum** — s'établit dans `LFnd` ; le cog *ne peut pas* mentionner
   d'objets typés `LAbs` sans contrôle d'admissibilité de strate.
4. **Tier** — le corps émet du code adapté à l'AOT ; les sites d'appel
   mélangeant les niveaux sont signalés.
5. **Capability exposes** — lit le grand livre, écrit le règlement,
   communique en gRPC sortant. *Tout autre comportement* dans le corps
   constitue une violation AP-001.
6. **Capability requires** — exige des fournisseurs `Logger` et `Clock` dans
   le contexte d'exécution.
7. **Boundary invariants** — chaque fonction publique doit préserver une
   sémantique tout-ou-rien, authentifier avant le premier octet et
   respecter les signaux de contre-pression.
8. **Composition** — seuls `payment.fraud` et `payment.audit` peuvent
   importer depuis ce cog. Les imports depuis d'autres cogs sont des
   erreurs architecturales *même si les types de valeurs correspondent*.

Ces huit obligations résident dans le système de types. Le vérificateur
de types émet des diagnostics stables codés RFC pour chaque violation. Il
n'existe aucune étape séparée de « revue architecturale ».

## 7. Où chaque primitive se raccorde au reste du système {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| Primitive | Se connecte à … |
|-----------|-----------------|
| **Capability** | le système de propriétés (`PropertySet`), le système de contextes (`using [...]`), et la documentation sur l'[orthogonalité](../orthogonality.md). |
| **Boundary** | l'encodage filaire (`stdlib/encoding`), la contre-pression (`stdlib/runtime`), l'authentification (`stdlib/security`). |
| **Composition** | le système de modules (montage via `mount`), le registre de paquets de cogs (`tooling/cog-packages`). |
| **Lifecycle** | CVE (les [sept symboles](../cve/seven-symbols.md)), les rapports d'audit, la migration de corpus de preuves. |
| **Foundation** | l'inventaire d'axiomes de cadre (`verum audit --framework-axioms`), l'export de preuves. |
| **Tier** | le pipeline VBC (Verum Bytecode) + LLVM AOT ; `verum run --interp` vs `--aot`. |
| **Stratum** | la discipline des [coordonnées MSFS](../../verification/msfs-coord.md). |
| **Shape** | le porteur agrégé — référencé par chaque porte d'audit. |

Chaque connexion est documentée dans l'étude détaillée correspondante.

## 8. Ce que l'annotation ATS-V n'est *pas* {#8-what-ats-v-annotation-is-not}

Quelques mises au point pour éviter les contresens courants.

- **`@arch_module(...)` n'est pas un système de permissions.** C'est un
  *type* — une description statique de ce que le cog affirme à son propre
  sujet. L'application des permissions à l'exécution relève du
  [système de contextes](../../language/context-system.md).
- **Une `Shape` n'est pas un objet d'exécution.** Le compilateur efface la
  `Shape` après la vérification architecturale des types. Les binaires de
  production ne transportent aucune métadonnée architecturale, sauf choix
  explicite via `@embed_shape(...)`.
- **Une capacité sur-déclarée n'est pas une erreur.** Le conservatisme est
  toujours permis ; c'est la *sous-déclaration* (le corps fait X mais la
  `Shape` ne liste pas X) qui est une erreur. Cette asymétrie reflète le
  fonctionnement d'`unsafe` et de la possession dans les références de
  Niveau 0.
- **`composes_with: []` n'équivaut pas à l'absence de `composes_with`.**
  Une liste vide explicite constitue la déclaration de composition la plus
  stricte possible : *aucun autre cog ne peut importer celui-ci*. L'omission
  de `composes_with` est la valeur par défaut *permissive* : les imports
  sont autorisés sous réserve des contrôles de capacité et de frontière.

## 9. Références croisées {#9-cross-references}

- [Capability — possibilité de première classe](./capability.md)
- [Boundary — trafic inter-cogs typé](./boundary.md)
- [Composition — l'algèbre de composition des cogs](./composition.md)
- [Lifecycle — taxonomie CVE à 7 symboles](./lifecycle.md)
- [Foundation — profil métathéorique](./foundation.md)
- [Tier — placement d'exécution](./tier.md)
- [Stratum — strate de modules MSFS](./stratum.md)
- [Shape — porteur agrégé](./shape.md)
- [Trois axes orthogonaux](../orthogonality.md) — capacité vs propriété
  computationnelle vs contexte.
- [Aperçu des anti-patrons](../anti-patterns/overview.md) — les quarante
  défauts canoniques détectés par ATS-V (32 de base + 8 de la bande
  d'hygiène d'articulation CVE).
- [Protocole d'audit](../audit-protocol.md) — comment exécuter les portes
  d'audit qui consomment les `Shape`.
