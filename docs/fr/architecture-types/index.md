---
sidebar_position: 1
title: "L’architecture comme types (ATS-V)"
description: "Le système de types architecturaux de Verum — faire de l’architecture elle-même un artefact typé et vérifié par le compilateur. Huit primitives, quarante-six anti-patrons, surface à double audience."
slug: "/fr/docs/architecture-types"
locale: "fr"
canonicalId: "architecture-types/index"
canonicalSha256: "79839accb5f42ce9"
---

# L’architecture comme types (ATS-V) {#architecture-as-types-ats-v}

Le **système de types architecturaux de Verum (ATS-V)** est le cadre
qui promeut l’intention architecturale — *qui peut faire quoi, à travers quelle
frontière, sous quelle discipline* — de la prose vers le système de types.
Un diagramme est un instantané figé dans le temps ; une `Shape` ATS-V est une
obligation vérifiée par le compilateur qui voyage avec le code.

Cette page constitue le point d’entrée conceptuel. Elle présente les huit
primitives, leur discipline compositionnelle, le catalogue canonique des
46 anti-patrons ainsi que la surface à double audience (ergonomie côté
développeur + rigueur côté auditeur) exposée par ATS-V.

## Démarrage rapide {#quick-start}

Annotez un module avec `@arch_module(...)`, puis inspectez et vérifiez sa forme architecturale depuis la CLI :

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config"))],
    requires:   [Capability.Read(ResourceTag.Logger)],
    at_tier:    Tier.Aot,
)
module my_app.config_loader;
```

```bash
verum arch query --at src/config_loader.vr --json  # capacités inférées vs ancrage @arch_module
verum arch check src/config_loader.vr              # exécuter le catalogue des anti-patrons sur @arch_module
verum arch explain [COG]                           # résumé de Shape lisible par un humain (actuellement bouchon Shape par défaut)
verum arch catalog                                 # lister les codes canoniques ATS-V-AP-NNN
```

## 1. Le problème de la dérive {#1-the-drift-problem}

Tout système durable comporte deux artefacts architecturaux :

- Une **carte** — diagrammes (C4 / UML / ArchiMate), fichiers README en prose,
  schémas au tableau blanc.
- Un **territoire** — le code en exécution : signatures de fonctions, frontières
  de modules, capacités à l’exécution, binaires déployés.

Les deux dérivent l’un de l’autre dès que l’équipe livre du code. Les cartes prennent
du retard sur les refactorisations ; les refactorisations brisent des invariants que
les cartes avaient codifiés ; la base de code devient la seule source faisant autorité,
mais la base de code ne raconte pas *pourquoi* elle est structurée ainsi. Les relecteurs
doivent reconstituer l’intention à coups de `grep`, de `git blame` et de mémoire tribale.

ATS-V élimine cette dérive en **repliant la carte dans le territoire**.
L’intention architecturale est exprimée dans la même syntaxe de surface que les
types ordinaires — variantes, enregistrements, protocoles, attributs —
et est vérifiée par le même compilateur qui vérifie `Int + Int : Int`.
Il existe exactement une seule source de vérité, et c’est le code.

## 2. Les huit primitives architecturales {#2-the-eight-architectural-primitives}

Toute annotation ATS-V est construite à partir de huit primitives fondamentales
par cog (associées aux surfaces d’attestation CVE et de niveau corpus), chacune
exprimée via la syntaxe existante de Verum. Aucune n’introduit de nouvelle
production grammaticale : les variantes, les enregistrements, les attributs et les protocoles
déjà présents dans le langage portent toute la charge.

| Primitive | Support | Question à laquelle elle répond |
|-----------|---------|---------------------------------|
| **[Capability](./primitives/capability.md)** | `type Capability is …` (variante) | Que peut *faire* ce cog ? |
| **[Boundary](./primitives/boundary.md)** | `type Boundary is { … }` (enregistrement) | Qu’est-ce qui franchit le bord du cog, et sous quelle discipline ? |
| **[Composition](./primitives/composition.md)** | `composes_with: List<Text>` | Quels autres cogs peuvent légalement se composer avec celui-ci ? |
| **[Lifecycle](./primitives/lifecycle.md)** | `type Lifecycle is …` (variante) | À quel stade de maturation se trouve cet artefact ? |
| **[Foundation](./primitives/foundation.md)** | `type Foundation is …` (variante) | Quel profil métathéorique le corpus de preuves habite-t-il ? |
| **[Tier](./primitives/tier.md)** | `type Tier is …` (variante) | Où ce code s’exécute-t-il ? |
| **[Stratum](./primitives/stratum.md)** | `type MsfsStratum is …` (variante) | Quelle strate d’admissibilité logique (constructif → classique → +réflexion → absolu) occupe-t-il ? |
| **[Shape](./primitives/shape.md)** | `type ModuleShape is { … }` (`Shape` côté noyau) | Le support agrégé — une `Shape` *est* une empreinte architecturale typée. |

Un cog (l’unité de compilation) déclare sa `Shape` via l’attribut
`@arch_module(...)` sur son instruction `module …;`.

### Forme minimale {#minimal-form}

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config")),
                 Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:   [Capability.Read(ResourceTag.Logger)],
    preserves:  [BoundaryInvariant.AllOrNothing,
                 BoundaryInvariant.AuthenticatedFirst],
    at_tier:    Tier.Aot,
)
module my_app.fetcher;
```

Le compilateur lit ceci comme une obligation. Chaque affirmation rédigée —
*je requiers ces capacités, j’expose celles-ci pour la composition, je préserve
ces invariants de frontière, je m’exécute à ce niveau, mon corpus de preuves
repose sur cette fondation* — est vérifiée par rapport au corps réel du code
et par rapport au graphe environnant des cogs.

### Forme stricte de niveau production {#production-grade-strict-form}

Les cogs de production en mode strict fournissent une clôture CVE complète
accompagnée des [primitives CVE](./primitives/cve.md) sous `declarations:`, en
utilisant les constructeurs canoniques `Capability.<Variant>(...)` dans les
attributs `@arch_module(...)` :

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
    requires:      [],
    composes_with: [
        "core.architecture.types",
        "core.architecture.anti_patterns",
    ],
    cve_closure_C:          "verum_registry.http.handlers.publish.handle",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E:          "verum build",
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "registry.publish(registry-cog)",
            fixed_point:    "the registry republishing itself",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    strict: true,
)
module verum_registry.http.handlers.publish;
```

**Résumé des champs clés** (voir [primitives/overview](./primitives/overview.md) pour
les approfondissements) :

| Champ | Type | Où lire |
|---|---|---|
| `foundation` / `stratum` / `lifecycle` / `at_tier` | primitives par cog | [foundation](./primitives/foundation.md), [stratum](./primitives/stratum.md), [lifecycle](./primitives/lifecycle.md), [tier](./primitives/tier.md) |
| `exposes` / `requires` / `preserves` / `consumes` | listes de capacités + invariants de frontière | [capability](./primitives/capability.md), [boundary](./primitives/boundary.md) |
| `composes_with` | arêtes du graphe de composition | [composition](./primitives/composition.md) |
| `declarations: ShapeDeclarations` | surface d’attestation CVE | [cve](./primitives/cve.md) |
| `cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E` (ou enregistrement `cve_closure`) | citations de décharge par axe (requises en mode strict) | [cve](./primitives/cve.md), [audit-protocol](./audit-protocol.md) |
| `strict: Bool` | indique si le cog impose la présence complète de la clôture CVE et des déclarations CVE-AH | [audit-protocol](./audit-protocol.md) |

## 3. Vérification des types architecturaux — ce que fait le compilateur {#3-architectural-type-checking-what-the-compiler-does}

Un vérificateur de types ordinaire demande : *la valeur qui entre dans cet emplacement
a-t-elle le bon type ?* Le vérificateur de types architecturaux pose la même
question un niveau plus haut : *le cog qui entre dans cet emplacement de composition
a-t-il la bonne `Shape`, et le corps du cog reste-t-il dans les limites de sa
contrainte de capacités déclarée ?*

La vérification est structurelle, et non nominale :

- **Corps vs `requires`** — l’inférence transitive de capacités fondée sur les
  lignes extrait les capacités exercées par les appels reconnus dans le corps
  du cog et les confronte à une liste `requires` explicitement rédigée
  (`AP-001 CapabilityEscalation`). L’omission de `requires` n’impose aucune
  contrainte ; `requires: []` épingle le corps à zéro capacité requise.
- **Composition (`B.requires ⊆ A.exposes`)** — si `Shape.exposes` du cog A
  contient `Capability.Read(ResourceTag.Database("ledger"))` et que
  `Shape.requires` du cog B la liste, la vérification structurelle de
  composition admet la remise ; sinon, la composition la rejette avec un code
  RFC stable (`AP-018 MissingHandoff`, `AP-005 FoundationDrift`, …) désignant
  les deux cogs par leur nom.

Inspectez directement les surfaces inférées par rapport aux surfaces épinglées
avec `verum arch query --at FILE [--json]` ou vérifiez un fichier avec
`verum arch check FILE [--strict]` (voir
[Architecture ATS-V-2 centrée sur l’inférence](./ats-v2-direction.md)).

Les diagnostics architecturaux remontent via la même infrastructure de
diagnostics que les erreurs de types ordinaires — mêmes pointeurs d’emplacement, même
intégration LSP, même workflow `verum check`. L’architecture n’est plus
une passe de revue séparée ; elle fait partie du compilateur.

La phase ATS-V (`phase_ats_v`) s’exécute sur **chaque chemin qui analyse un
module** — `verum check`, `verum build`, `verum run`, mode fichier unique ou
mode projet — dès que les déclarations du module existent. Un
`@arch_module(...)` mal formé est lui-même une erreur de compilation, jamais
ignoré en silence : un champ inconnu (`UnknownField`, avec une suggestion
orthographique), une valeur d’énumération inconnue (`UnknownVariant` — p. ex.
une strate hors de `{LFnd, LCls, LClsTop, LAbs}`), ou un argument requis
manquant nomment chacun exactement ce que l’analyseur syntaxique n’a pas pu
accepter. Un module sans aucun `@arch_module(...)` passe de manière triviale —
l’annotation est optionnelle, le jugement de ce que vous annotez ne l’est pas.

## 4. Le catalogue des quarante-six anti-patrons {#4-the-forty-six-anti-pattern-catalog}

La vérification ci-dessus constitue le socle ; par-dessus, ATS-V superpose un
catalogue canonique de **quarante-six** défauts architecturaux, chacun
enregistré sous forme de prédicat dans `verum_kernel::arch_anti_pattern` et
reflété dans `core.architecture.anti_patterns`. Le catalogue se répartit en
cinq bandes :

- **Noyau capacité / composition (`AP-001` .. `AP-010`)** —
  escalade de capacité, fuite de capacité, cycle de dépendances, mélange
  de niveaux, dérive de fondation, mélange de registres, chevauchement de
  transaction / ressource, régression de cycle de vie, complétude de la
  clôture CVE. Voir
  [anti-patrons classiques](./anti-patterns/classical.md).

- **Ontologie frontière / cycle de vie / capacité (`AP-011` .. `AP-026`)** —
  admissibilité de strate, invariants de frontière, types de messages pendants,
  franchissements réseau non authentifiés, discipline `@deterministic`, saveurs
  linéaires / pertinentes des capacités, remises manquantes, déclassements de
  fondation, contrats de persistance et de borne temporelle, blanchiment de
  capacités, cycle de vie transitif, dérive entre déclaration et corps,
  alignement fondation-contenu. Voir
  [anti-patrons d’ontologie frontière / cycle de vie / capacité](./anti-patterns/articulation.md).

- **Modal-temporel (`AP-027` .. `AP-032`)** — incohérence temporelle,
  fragilité contrefactuelle, adjoint manqué, violation de propriété universelle,
  évolution fantôme, refactorisation non équivalente au sens de Yoneda. Voir
  [anti-patrons modaux-temporels](./anti-patterns/mtac.md) et
  l’[ensemble des primitives MTAC](./mtac.md).

- **Hygiène d’articulation CVE (`AP-033` .. `AP-040`)** — opérationnalise les
  concepts porteurs de l’[architecture CVE](./cve/overview.md) :
  usage de citation rétractée, hypothèse sans plan de maturation,
  interprétation dans un corpus mature, usurpation d’observateur,
  audit sans borne, substrat implicite, surextension d’ancrage,
  auto-référence sans opérateur + point fixe. Voir la
  [bande d’hygiène d’articulation CVE](./anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).

- **Honnêteté des preuves et lutte contre le contournement d’évaluation (`AP-041` .. `AP-046`)** —
  contrats vides (`ensures true`, `requires == ensures`, prémisses
  insatisfiables), fuites silencieuses d’`admit`/`sorry`, champs témoins `Bool`
  nus, témoins de non-vacuité manquants, primitives intégrées ou axiomes non
  certifiés, et contrôles négatifs sémantiques manquants. Voir la
  [bande d’honnêteté des preuves](./anti-patterns/overview.md#proof-honesty-band-ap-041--ap-046).

Chaque anti-patron publie :

1. **Un code RFC stable** (`ATS-V-AP-NNN`) — le code ne change jamais,
   même lorsque l’explication en prose est réécrite.
2. **Un prédicat de vérification** — la condition formelle sous laquelle le
   motif se déclenche.
3. **Une sonde exécutable** — le plus petit contre-exemple synthétique
   `Shape` + `DiagnosticContext` apparié à la référence saine dans
   `verum_kernel::arch_probe`.
4. **Une recette de remédiation** — la transformation de code concrète
   qui résout le défaut.

Le catalogue complet est énumérable via `verum audit --arch-discharges`
et `verum arch catalog`, et fait donc partie de l’interface externe du
corpus, et non d’un détail privé du compilateur.

## 5. L’alignement CVE — Constructif / Vérifiable / Exécutable {#5-the-cve-alignment-constructive-verifiable-executable}

La primitive `Lifecycle` d’ATS-V porte la **taxonomie canonique à sept
symboles CVE** :

| Glyphe | Variante | Constructif | Vérifiable | Exécutable |
|--------|----------|-------------|------------|------------|
| `[T]` | `Theorem(since)` | oui | oui | oui |
| `[D]` | `Definition` | oui | trivial | oui |
| `[C]` | `Conditional(conds)` | conditionnel | conditionnel | conditionnel |
| `[P]` | `Postulate(citation)` | oui | externe | oui |
| `[H]` | `Hypothesis(confidence)` | partiel | absent | absent |
| `[I]` | `Interpretation(reason)` | absent | absent | absent |
| `[✗]` | `Retracted(reason, repl)` | n/a (retiré) | — | — |

CVE est le *cadre universel de correction* que Verum applique à toute
proposition, et pas seulement à l’architecture. Un corps de fonction est typé CVE :
*porte-t-il un constructeur (C), admet-il une vérification (V), se réduit-il
en code exécutable (E) ?* Un énoncé de théorème est typé CVE.
Une `Shape` architecturale est typée CVE. Les sept symboles forment la
taxonomie transversale qui permet à l’auditeur d’énumérer, par glyphe,
exactement quels emplacements sont matures (`[T]`/`[D]`) et lesquels doivent encore
être déchargés (`[H]`/`[I]`).

Le cadre CVE complet — trois axes, sept configurations, sept
couches L0..L6 — est documenté dans :

- [CVE — trois axes](./cve/three-axes.md) — Constructif, Vérifiable,
  Exécutable en tant que dimensions orthogonales.
- [CVE — sept configurations](./cve/seven-configurations.md) — la
  sémantique par table de vérité sur les trois axes et ce que signifie chaque cellule.
- [CVE — sept symboles](./cve/seven-symbols.md) — la taxonomie
  canonique des glyphes utilisée dans `Lifecycle`, les rapports d’audit et la
  surface à double audience.
- [CVE — sept couches](./cve/seven-layers.md) — de L0 (objet) jusqu’à
  L6 (anti-philosophique), et pourquoi les sous-couches internes d’ATS-V
  L0..L7 n’habitent que CVE-L4.
- [Hygiène d’articulation](./cve/articulation-hygiene.md) — la
  discipline d’interdiction de registre CVE-L6.

## 6. Trois axes orthogonaux — Capacité, Propriété, Contexte {#6-three-orthogonal-axes-capability-property-context}

Verum porte trois dimensions indépendantes qui sont couramment
confondues. ATS-V rend cette orthogonalité explicite et vérifiable.

| Axe | Support | Phase | Coût | Ce qu’il suit |
|-----|---------|-------|------|---------------|
| **Capacité** | `@arch_module(requires: …, exposes: …)`, énumération `Capability` | architectural à la compilation | 0 ns | Ce que le cog est *autorisé* à faire |
| **Propriété** | `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | à la compilation sur les types de fonctions | 0 ns | Ce que le *corps* de la fonction fait réellement |
| **Contexte** | `using [Database, Logger, Clock]` | injection de dépendances à l’exécution | ~5–30 ns par recherche | De quels fournisseurs la fonction a besoin *maintenant* |

Les trois se composent librement. Une fonction peut simultanément :

- Appartenir à un cog contraint par
  `requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)]`
  (il est architecturalement autorisé à ouvrir des connexions TCP sortantes).
- Porter les propriétés computationnelles `{Async, Fallible, IO}` (son corps
  effectue réellement des E/S asynchrones susceptibles d’échouer).
- Requérir le contexte d’exécution `using [Logger, MetricsSink]` (l’appelant
  doit fournir ces dépendances via `provide`).

Chaque échec appartient à sa propre couche :

- Un corps exerçant une capacité reconnue en dehors de la liste `requires`
  rédigée de son cog déclenche
  [`AP-001 CapabilityEscalation`](./anti-patterns/classical.md#ap-001).
- Une fonction `pure fn` invoquant une opération `{IO}` ou `{Mutates}` échoue
  à la vérification des propriétés computationnelles (`E503`).
- Un site d’appel invoquant une fonction `using [...]` sans bloc `provide`
  englobant échoue à la vérification des contextes (`E600`).

Pour la discussion complète, voir [Trois axes orthogonaux](./orthogonality.md).

## 7. La surface à double audience {#7-the-dual-audience-surface}

ATS-V s’adresse simultanément à deux audiences, et chaque artefact qu’il produit
est restitué pour les deux :

**Surface développeur** — concise, ergonomique, optionnelle.

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

L’annotation se lit en quelques secondes. Le compilateur n’émet aucun diagnostic
lorsque le corps correspond ; il n’est pas demandé au développeur de répéter des
informations déjà inférables à partir du code.

**Surface auditeur** — exhaustive, lisible par machine, obligatoire.

```bash
$ verum arch query --at src/checkout.vr --json # lignes de capacités inférées vs épinglées
$ verum audit --arch-discharges                # 46 anti-patrons + intrinsèques architecturaux du noyau
$ verum audit --counterfactual                 # qu'est-ce qui change si l'on échange une décision ?
$ verum audit --adjunctions                    # Inline ⊣ Extract / Specialise ⊣ Generalise / …
$ verum audit --differential-kernel            # contrôle à 3 emplacements : substitution + NbE + enveloppe de politique kernel_v0
$ verum audit --reflection-tower               # diagnostics de réflexion structurelle (structural_only ; aucun rejeu de théorème)
$ verum audit --bundle                         # diagnostics d'exécution courants des portes ; aucune assertion de preuve agrégée
```

L’auditeur voit des codes RFC stables, des citations, des dépendances transitives
du graphe de preuves et des inventaires d’axiomes du cadre — sans que
le développeur n’ait eu à maintenir quoi que ce soit manuellement. La même source
produit les deux vues.

La disposition détaillée figure dans [Surface à double audience](./dual-audience.md) ;
les portes d’audit sont cataloguées dans [Protocole d’audit](./audit-protocol.md).

## 8. Au-delà des vérifications statiques — raisonnement modal et contrefactuel {#8-beyond-the-static-checks-modal-counterfactual-reasoning}

ATS-V n’est pas seulement un vérificateur de forme statique. Il embarque trois
moteurs de raisonnement qui opèrent sur le graphe architectural :

- **[Calcul architectural modal-temporel (MTAC)](./mtac.md)** —
  des primitives pour parler du *moment où* une décision architecturale
  a été prise (`TimePoint` : `Past`, `Now`, `Future`, `Counterfactual`),
  de *qui* l’observe, et *sous quelle modalité* elle tient. Six opérateurs de
  logique architecturale modale (`Necessity` □, `Possibility` ◇,
  `Eventually` ◇F, `Always` □G, `Until` U, `CounterfactualImpl` ⇨) se
  composent avec cinq observateurs canoniques de Yoneda (`EndUser`, `PeerCog`,
  `Stakeholder`, `Auditor`, `Adversary`).

- **[Moteur de raisonnement contrefactuel](./counterfactual.md)** — un
  évaluateur non destructif qui répond aux questions *et si ?* sur
  le graphe architectural. Échangez une décision, changez une `Foundation`,
  ou modifiez un ensemble de capacités — le moteur rapporte quels invariants
  tiennent dans les deux scénarios (`HoldsBoth` — stable), uniquement dans la base
  (`HoldsBaseOnly` — régression), uniquement dans l’alternative
  (`HoldsAltOnly` — amélioration), ou dans aucun (`HoldsNeither` — instable).
  Un rapport contrefactuel est un artefact de première classe ; il dispose
  d’une forme JSON versionnée par schéma et convient à l’archivage à long
  terme dans les chroniques d’audit.

- **[Analyseur d’adjonctions](./adjunctions.md)** — reconnaît quatre
  adjonctions canoniques dans le graphe de conception (`Inline ⊣ Extract`,
  `Specialise ⊣ Generalise`, `Decompose ⊣ Compose`,
  `Strengthen ⊣ Weaken`, plus `CustomAdjunction`). Chaque instance est
  accompagnée d’un manifeste de préservation/gain décrivant quels invariants
  sont conservés au fil du mouvement et quelles obligations sont acquises.

## 9. Auto-application — ATS-V se type lui-même {#9-self-application-ats-v-types-itself}

Conformément à la discipline *sans concepts étrangers* (*no-foreign-concepts*),
ATS-V est lui-même un cog Verum : `core.architecture.types` déclare sa propre
annotation `@arch_module(...)`. Les définitions de types pour `Capability`,
`Boundary`, `Lifecycle`, `ModuleShape`, etc. vivent dans des fichiers `.vr` que
ce même vérificateur de types valide. Il n’existe aucune trappe d’évacuation
privilégiée. Si le système de types ATS-V rejette une `Shape`, cela inclut les
`Shape` appartenant à sa propre implémentation.

C’est plus qu’une question d’esthétique. L’auto-application est le *test* prouvant que
les primitives d’ATS-V sont suffisantes. Une primitive dont ATS-V lui-même a
besoin mais qu’il ne peut pas exprimer dans sa propre surface est, par construction, une
primitive qui n’a pas sa place dans l’ensemble canonique.

Pour l’auto-attestation formelle, voir
[Auto-application](./self-application.md).

## 10. Ce que contient cette section {#10-what-this-section-contains}

Cette catégorie se déploie à partir de cet aperçu vers les documents
substantiels suivants. Chacun est autonome — vous pouvez commencer par
n’importe lequel d’entre eux et suivre les références croisées internes
vers les autres.

```text
architecture-types/
├── index.md                         (cette page)
│
├── primitives/
│   ├── overview.md                  · résumé des primitives
│   ├── capability.md                · possibilité de première classe
│   ├── boundary.md                  · discipline du trafic typé inter-cogs
│   ├── composition.md               · algèbre de composition des cogs
│   ├── lifecycle.md                 · taxonomie à 7 symboles CVE
│   ├── foundation.md                · profil métathéorique
│   ├── tier.md                      · placement d'exécution
│   ├── stratum.md                   · strate d'admissibilité logique
│   ├── shape.md                     · support agrégé
│   ├── cve.md                       · déclarations d'attestation CVE
│   └── corpus.md                    · invariants de corpus inter-cogs
│
├── cve/
│   ├── overview.md                  · le cadre universel de correction
│   ├── three-axes.md                · dimensions C / V / E
│   ├── seven-configurations.md      · sémantique par table de vérité
│   ├── seven-symbols.md             · taxonomie canonique des glyphes
│   ├── seven-layers.md              · stratification L0 .. L6
│   ├── articulation-hygiene.md      · discipline d'auto-application CVE-L6
│   └── architectural-revisions.md   · chronique des révisions L4
│
├── anti-patterns/
│   ├── overview.md                  · le catalogue des 46 motifs + AP-041 .. AP-046
│   ├── classical.md                 · AP-001 .. AP-010
│   ├── articulation.md              · AP-011 .. AP-026 + AP-033 .. AP-040
│   ├── coherence.md                 · index complet des motifs AP-001 .. AP-046
│   └── mtac.md                      · AP-027 .. AP-032
│
├── orthogonality.md                 · Capability / Property / Context — trois axes
├── mtac.md                          · calcul architectural modal-temporel
├── counterfactual.md                · moteur de raisonnement contrefactuel
├── adjunctions.md                   · adjonctions architecturales canoniques
├── audit-protocol.md                · workflow d'audit du corpus
├── dual-audience.md                 · surface développeur vs surface auditeur
├── self-application.md              · ATS-V annoté par ATS-V
├── operationalisation.md            · assistants sur données pures & épingles de sûreté
├── ats-v2-direction.md              · architecture centrée sur l'inférence & verum arch query
├── red-team.md                      · modélisation antagoniste des menaces — vecteurs d'attaque et fermetures
└── cross-side-pin.md                · discipline d'alignement noyau ↔ Verum
```

La bibliothèque côté Verum `core/architecture/` comporte onze fichiers de
sous-modules réexportés par `mod.vr` qui exposent la couche opérationnelle
d’ATS-V : `types.vr`, `capability_ontology.vr`, `anti_patterns.vr`, `mtac.vr`,
`counterfactual.vr`, `adjunction.vr`, `yoneda.vr`, `composition.vr`,
`corpus.vr`, `phase.vr` et `parse.vr`. Chacun fournit ses types, ses fonctions
d’assistance et ses ponts d’axiomes `@kernel_discharge(...)` vers son homologue
côté noyau dans `crates/verum_kernel/src/arch*.rs`. Voir
[opérationnalisation](./operationalisation.md) pour le catalogue complet
et [alignement inter-côtés](./cross-side-pin.md) pour la garantie
d’alignement qui maintient les deux côtés rigoureusement synchronisés.

Un lecteur découvrant le typage architectural devrait suivre le parcours
**[primitives/overview](./primitives/overview.md) →
[lifecycle](./primitives/lifecycle.md) →
[anti-patterns/overview](./anti-patterns/overview.md) →
[orthogonality](./orthogonality.md) → [audit-protocol](./audit-protocol.md)**.
Un lecteur issu de l’ingénierie de la vérification préférera peut-être
**[CVE/overview](./cve/overview.md) →
[primitives/foundation](./primitives/foundation.md) →
[mtac](./mtac.md) → [counterfactual](./counterfactual.md)**.

## 11. Place d’ATS-V dans le tableau d’ensemble de Verum {#11-where-ats-v-fits-in-the-wider-verum-picture}

ATS-V est l’une des trois dimensions sécantes du système de types que
porte Verum :

- Le **système de types de valeurs** — Hindley-Milner avec types de raffinement,
  types dépendants, linéarité et polymorphisme de rangées. Documenté sous
  [Langage → Types](/fr/docs/language/types).
- L’**échelle de vérification** — stratégies sémantiques ordonnées de
  `runtime` jusqu’à `certified` et `synthesize` (avec neuf niveaux
  `VerifyStrategy` ordonnés dans `core.architecture.types` et treize
  mots-clés grammaticaux `@verify(...)`). Documentée sous
  [Vérification](/fr/docs/category/verification).
- Le **système de types architecturaux** — ce que couvre *cette* catégorie.

Les trois dimensions partagent le même compilateur, la même infrastructure
de diagnostics et la même frontière de confiance. Un bogue dans la
machinerie de vérification ne peut pas rendre ATS-V incohérent ; un bogue dans le
vérificateur architectural ne peut pas injecter de faux théorèmes dans le corpus
de preuves. L’orthogonalité est structurelle, et pas seulement stylistique.

Pour la vision d’ensemble reliant les trois, voir
[Philosophie → Principes](/fr/docs/foundations/principles).
