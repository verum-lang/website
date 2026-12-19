---
sidebar_position: 9
title: "CVE — primitives Constructif / Vérifiable / Exécutable"
description: "Le versant CVE d'ATS-V : déclarations Purpose avec seuils K/V/E, porteur ShapeDeclarations, classificateurs CognitiveSubstrate / FormalAnchoring / ExecutabilitySense, SelfReferenceWitness avec FixpointClass. Chaque valeur qu'un cog peut placer sous `declarations: ShapeDeclarations { ... }`."
slug: "/fr/docs/architecture-types/primitives/cve"
locale: "fr"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "df0aba5500f1e070"
---

# CVE — primitives Constructif / Vérifiable / Exécutable {#cve-constructive-verifiable-executable-primitives}

Les huit primitives par cog d'ATS-V ([Capability](./capability.md) …
[Shape](./shape.md)) décrivent **ce que fait un cog**. Les
**primitives CVE** décrites sur cette page décrivent **comment le cog
atteste de sa décharge** — ce qu'il revendique comme constructivement
*présent*, ce qu'il revendique comme vérifiablement *contrôlé* et ce
qu'il revendique comme exécutablement *démontrable*.

La machinerie CVE est ce qui transforme l'intention architecturale en
obligation auditable. Un cog déclarant `lifecycle: Theorem("v1.0")`
émet une revendication ; son `Purpose` accompagné de ses
`ShapeDeclarations` consignent exactement quel seuil de décharge
K / V / E cautionne cette revendication.

Cette page constitue le **point d'entrée des primitives** pour CVE —
chaque variante, chaque constructeur intelligent, chaque échelle de
seuils. Pour la philosophie plus approfondie (la taxonomie `Lifecycle`
à sept symboles, le protocole d'audit à sept couches, la clôture CVE à
trois axes), consulter le sous-répertoire [`cve/`](../cve/overview.md).

## 1. Le porteur — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

Chaque déclaration `@arch_module(...)` peut inclure un champ de
premier niveau `declarations: ShapeDeclarations { ... }`.
L'enregistrement porteur :

```verum
public type ShapeDeclarations is {
    purpose:        Maybe<Purpose>,
    substrate:      Maybe<CognitiveSubstrate>,
    anchoring:      Maybe<FormalAnchoring>,
    e_sense:        Maybe<ExecutabilitySense>,
    self_reference: Maybe<SelfReferenceWitness>,
};
```

Les cinq champs sont de type `Maybe<...>` — toute déclaration CVE est
**facultative**. Les cogs aux premiers stades de `Lifecycle`
(`Hypothesis`, `Postulate`) peuvent n'en déclarer aucun ; les cogs au
stade `Theorem` déclarent typiquement au moins `purpose` et
`substrate`. La barrière d'audit traite les déclarations manquantes
comme un signal de déclassement sur l'axe K (absence de `purpose` →
l'axe K prend par défaut la valeur `ReferenceImplBounded`).

Cinq champs, cinq préoccupations distinctes :

| Champ | Question à laquelle il répond |
|---|---|
| `purpose`        | Quel est le rôle de ce cog, et à quels seuils K/V/E minimaux s'engage-t-il ? |
| `substrate`      | Quel style cognitif d'explication le cog adopte-t-il — analytique / relationnel / centré sur l'action / transmettant une tradition ? |
| `anchoring`      | Quel appareil mathématique formel sous-tend les preuves — Curry-Howard ? Automates ? Théorie du contrôle ? Protocoles distribués ? |
| `e_sense`        | Quel sens d'« exécutable » s'applique — structurellement prêt, en cours d'exécution ou consigné a posteriori ? |
| `self_reference` | Si le cog est autoréférentiel, quel opérateur de point fixe nomme la clôture et quel théorème canonique de point fixe (Banach / Tarski / Adámek) la décharge ? |

## 2. `Purpose` — rôle + seuils K/V/E {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

Un `Purpose` constitue le **contrat déclaratif** du cog avec la
barrière d'audit. Le champ `role` est en prose humaine (« client OCSP
de bout en bout : encodage de requête + récupération HTTP +
vérification de signature + contrôle de fraîcheur »), et les trois
champs de seuil indiquent « la barrière d'audit peut considérer que ce
cog honore au moins ces niveaux K/V/E ».

### 2.1 L'axe K — Constructif {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // artefact de preuve constructif explicite
    | TypedSchema            // surface typée mais preuve externalisée
    | ReferenceImplBounded;  // l'implémentation de référence sert de témoin
```

Lecture : dans quelle mesure l'artefact est-il *constructivement
présent* ?

| Seuil K | Lecture | Usage typique |
|---|---|---|
| `FullWitness`            | Une preuve constructive complète ou un témoin exécutable accompagne le cog. | Cogs de niveau Theorem dotés de preuves formelles |
| `TypedSchema`            | L'interface est entièrement typée, mais la preuve constructive réside hors du cog (p. ex. dans un artefact frère sous `verification/`). | La plupart des cogs de stdlib en production |
| `ReferenceImplBounded`   | Une implémentation de référence (éventuellement partielle) sert de témoin ; des implémentations divergentes peuvent exister. | Cogs en phase précoce, travaux exploratoires |

### 2.2 L'axe V — Vérifiable {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

Lecture : par quel moyen le cog est-il *vérifiable* ?

| Seuil V | Lecture | Usage typique |
|---|---|---|
| `FullFormalProof`     | Un artefact de preuve vérifié par machine (Lean / Coq / Isabelle) décharge les assertions du cog. | Primitives cryptographiques, sûreté du noyau |
| `TypecheckPlusTests`  | Le vérificateur de types de Verum accompagné de la suite de tests font autorité pour la vérification. | La plupart des cogs de la stdlib |
| `NamedCertification`  | Un organisme de certification externe a audité le cog (FIPS, Critères Communs). | Primitives de conformité réglementaire |

### 2.3 L'axe E — Exécutable {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

Lecture : en quel sens le cog est-il *exécutable* ?

| Seuil E | Lecture | Usage typique |
|---|---|---|
| `StructurallyReady`  | Le cog compile proprement et ses types se résolvent, mais il n'a pas encore été déployé en production. | Nouveaux cogs, code de bibliothèque |
| `DeployedInOneEnv`   | Le cog a été déployé dans au moins un environnement de production. | Code de production éprouvé |
| `FunctorialOnly`     | Le cog n'existe qu'en tant que foncteur catégorique ; aucune sémantique d'exécution n'est revendiquée. | Cogs purement théoriques dans `verification/` |

### 2.4 Composer les trois seuils {#2-4-composing-the-three-thresholds}

Les trois seuils forment ensemble un **triplet (K, V, E)** que la
barrière d'audit compare à l'état effectif de décharge du cog. Un cog
déclarant
`Purpose { k_min: FullWitness, v_min: FullFormalProof, e_min: DeployedInOneEnv }`
s'est engagé sur la décharge la plus forte — la barrière d'audit le
signale si la décharge effective tombe en dessous d'un seul de ces
seuils.

Compositions usuelles :

| Genre de cog | (K, V, E) typique |
|---|---|
| Cog de stdlib en production | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| Cog de stdlib éprouvé | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| Primitive cryptographique | `(FullWitness, FullFormalProof, DeployedInOneEnv)` |
| Cog purement théorique | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| Cog exploratoire | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate` — style d'explication {#3-cognitivesubstrate-explanation-style}

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

Quatre substrats canoniques. Il ne s'agit pas de philosophie
subjective — c'est un *indice de lecture* pour le bundle d'audit et
l'IDE : un cog déclarant `substrate: ActionCentric` demande à
l'auditeur de se concentrer sur son comportement observable plutôt que
sur son ontologie interne ; un cog déclarant
`substrate: AnalyticDecompositional` demande une revue structurelle de
ses parties.

| Substrat | Lecture | Axe d'audit |
|---|---|---|
| `AnalyticDecompositional` | « Comprendre ceci en le décomposant en parties. » | Structure de types, discipline de décomposition |
| `HolisticRelational`      | « Comprendre ceci en lisant les relations entre éléments. » | Composition inter-cogs, accord entre observateurs |
| `ActionCentric`           | « Comprendre ceci par ce que cela fait. » | Discipline des capacités, comportement à l'exécution |
| `TraditionTransmitting`   | « Comprendre ceci en lisant ce que cela cite. » | Discipline de citation, alignement avec le cadre |

L'auxiliaire par défaut :

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

…reflétant l'inclination de Verum vers une lecture de la surface
typée privilégiant d'abord la décomposition.

## 4. `FormalAnchoring` — fondement de théorie de la démonstration {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | ProcessAlgebra
    | CustomAnchoring(Text);
```

Sept ancrages canoniques. Chacun nomme l'appareil formel sur lequel
reposent les assertions de vérification du cog. L'auditeur s'en sert
pour choisir la bonne discipline de contrôle de preuve.

| Ancrage | Appareil |
|---|---|
| `CurryHowardLawvere`  | Correspondance de Curry-Howard + universaux de Lawvere — le substrat canonique de Verum |
| `AutomataTheory`      | Automates finis / à pile / machines de Turing |
| `ControlTheory`       | Stabilité, contrôlabilité, observabilité |
| `DistributedProtocols` | Quorum, consensus, ordre total, résilience byzantine |
| `FunctionalSystems`   | Lambda-calcul, théorie des types, théorie des monades |
| `ProcessAlgebra`      | π-calcul, CSP, CCS — priorité à la concurrence |
| `CustomAnchoring(...)`| Soupape de sortie avec citation |

Valeur par défaut :

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

## 5. `ExecutabilitySense` — ce que signifie « exécutable » {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

Trois acceptions. Il s'agit d'un compagnon plus fin du seuil E de
`Purpose` : le seuil indique « au moins `DeployedInOneEnv` » ;
l'`ExecutabilitySense` précise « et la façon dont ce cog *entend*
être exécutable est … ».

| Acception | Lecture |
|---|---|
| `StructuralReadiness`  | Le cog est *structurellement* prêt à s'exécuter — les types se résolvent, les dépendances sont satisfaites. La valeur par défaut canonique. |
| `CurrentExecution`     | Le cog *s'exécute actuellement* en production au moment de la déclaration. |
| `PostFactumChronicle`  | Le cog *a été exécuté* par le passé ; la déclaration actuelle est une chronique de cette exécution antérieure. |

L'auxiliaire `executability_sense_is_canonical_e(s) -> Bool` retourne
`true` uniquement pour `StructuralReadiness` — le noyau traite l'axe
E canonique comme une *disposition structurelle* plutôt que comme une
présence à l'exécution. Une revendication `CurrentExecution` n'est
que faiblement vérifiable (un instantané de `verum run` à un moment
donné), et `PostFactumChronicle` est purement descriptif.

## 6. `SelfReferenceWitness` — décharge de point fixe {#6-selfreferencewitness-fixed-point-discharge}

Lorsqu'un cog *fait référence à lui-même* dans son engagement
fonctionnel (le registre qui publie le registre, le bundle d'audit qui
audite le bundle d'audit), il doit déclarer l'opérateur de point fixe
et le théorème canonique qui décharge la récursion. Le témoin :

```verum
public type SelfReferenceWitness is {
    operator:       Text,
    fixed_point:    Text,
    fixpoint_class: FixpointClass,
};

public type FixpointClass is {
    category:           FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem:            FixpointTheorem,
};
```

Trois sous-classificateurs — le triplet de propriété universelle de
tout théorème de point fixe :

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);
```

### 6.1 Les trois théorèmes canoniques {#6-1-the-three-canonical-theorems}

| Catégorie | Endomorphisme | Théorème | Quand l'utiliser |
|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | La récursion est une contraction dans une certaine métrique (la plupart des récursions d'ingénierie : chaque itération converge) |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | La récursion est monotone pour un ordre de treillis (récursions de style logique : plus petit / plus grand point fixe) |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | La récursion est un foncteur continu sur une catégorie cocomplète (types de données algébriques comme algèbres initiales) |

Lorsqu'un cog fournit `self_reference: Some(witness)`, la barrière
d'audit vérifie que le théorème nommé s'applique effectivement à
l'opérateur nommé. Par exemple, la clôture d'autopublication du
registre (« `registry.publish(registry-cog)` reconstruit
`registry-cog` ») devrait déclarer
`FixpointClass { CompleteMetricSpace, Contracting, Banach }` parce que
la monotonie semver fait de chaque republication une contraction — les
versions ne croissent que vers l'avant.

### 6.2 Cogs non autoréférentiels {#6-2-non-self-referential-cogs}

Les cogs non autoréférentiels laissent `self_reference: None`. C'est le
cas courant. L'anti-motif AP-040 `SelfReferenceWithoutOperator` se
déclenche lorsqu'un cog se réfère *implicitement* à lui-même
(`composes_with` s'atteint lui-même transitivement ou capture sa propre
surface de publication) sans fournir le témoin.

## 7. `CveAxisMode` — indicateur de présence par axe {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

Utilisé dans la sortie du bundle d'audit pour résumer l'état de
décharge par cog : chacun des axes K / V / E est rapporté comme
positivement déchargé, partiellement déchargé ou absent. La barrière
d'audit lit trois valeurs `CveAxisMode` par cog et applique l'échelle
de seuils issue du `Purpose` déclaré du cog.

## 8. `CveClosure` — l'enregistrement sous forme duale {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

La forme de décharge pour les trois axes CVE. Chaque champ porte la
citation étayant l'axe correspondant :

| Champ | Contenu porté |
|---|---|
| `constructive`          | Citation du témoin constructif (p. ex. chemin de l'artefact de preuve) |
| `verifiable_strategy`   | Pointeur vers la branche de `VerifyStrategy` qui décharge V (l'une des neuf : `BasicTypecheck`, `RefinementTypecheck`, `SmtBacked`, `KernelDischarge`, `MetaProgrammatic`, `RuntimeContract`, `ExternalProver`, `ManualReview`, `NoProof`) |
| `executable`            | Citation de l'artefact d'exécution (URL de déploiement, empreinte de binaire, journal de rejeu) |

Le champ `verifiable_strategy: Maybe<VerifyStrategy>` constitue le
pont vers l'échelle de vérification à neuf stratégies existante de
Verum — voir [Protocole d'audit](../audit-protocol.md) §3.

## 9. Lire et écrire CVE — exemple complet {#9-reading-and-writing-cve-full-example}

Un cog gestionnaire de registre qui publie des paquets :

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    declarations:  ShapeDeclarations {
        purpose: Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway".to_text(),
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Some(ExecutabilitySense.CurrentExecution),
        self_reference: Some(SelfReferenceWitness {
            operator:    "registry.publish(registry-cog)".to_text(),
            fixed_point: "the registry republishing itself".to_text(),
            fixpoint_class: FixpointClass {
                category:           FixpointCategory.CompleteMetricSpace,
                endomorphism_class: EndomorphismClass.Contracting,
                theorem:            FixpointTheorem.Banach,
            },
        }),
    },
    exposes:       [...],
    requires:      [...],
)
module verum_registry.http.handlers.publish;
```

Lecture de la déclaration :

- Le rôle du cog est « gestionnaire du flux de publication du
  registre » ; il s'engage sur les seuils
  `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)`.
- Son substrat est `ActionCentric` — la revue se concentre sur ce
  qu'il fait, et non sur ses types internes.
- Son ancrage est `DistributedProtocols` — les preuves s'appuient sur
  les garanties des protocoles Sigstore / OIDC, et non sur Curry-Howard.
- Son acception E est `CurrentExecution` — le cog est en production au
  moment de la déclaration.
- Son témoin d'autoréférence est la clôture
  le-registre-publie-le-registre, déchargée par Banach parce que la
  monotonie semver rend l'opérateur contractant.

## 10. Étiquettes de diagnostic stables {#10-stable-diagnostic-tags}

Chaque primitive CVE fournit un auxiliaire `_tag` pour l'émission du
bundle d'audit :

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn cognitive_substrate_tag(s: CognitiveSubstrate)   -> Text;
public fn formal_anchoring_tag(a: FormalAnchoring)         -> Text;
public fn cve_threshold_k_tag(t: CveThresholdK)            -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV)            -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE)            -> Text;
public fn cve_axis_mode_tag(m: CveAxisMode)                -> Text;
public fn fixpoint_category_tag(f: FixpointCategory)       -> Text;
public fn endomorphism_class_tag(e: EndomorphismClass)     -> Text;
public fn fixpoint_theorem_tag(t: FixpointTheorem)         -> Text;
public fn fixpoint_class_tag(f: FixpointClass)             -> Text;
```

Chaque étiquette est stable d'une version de Verum à l'autre et testée
par broche via [`cross-side-pin`](../cross-side-pin.md). Le JSON du
bundle d'audit utilise directement ces étiquettes — l'ajout d'une
nouvelle variante impose de mettre à jour de concert la fonction
d'étiquette correspondante.

## 11. Valeurs par défaut — ce qui se passe lorsque CVE est omis {#11-defaults-what-happens-when-cve-is-omitted}

Un cog qui déclare `@arch_module(...)` sans aucun champ
`declarations:` reçoit :

| Champ | Valeur par défaut |
|---|---|
| `purpose`        | `None` (barrière d'audit : axe K = plancher `ReferenceImplBounded`) |
| `substrate`      | `None` (rendu comme `AnalyticDecompositional` par défaut à l'audit) |
| `anchoring`      | `None` (rendu comme `CurryHowardLawvere` par défaut à l'audit) |
| `e_sense`        | `None` (rendu comme `StructuralReadiness` par défaut à l'audit) |
| `self_reference` | `None` (barrière d'audit : AP-040 ne se déclenche que si une autoréférence implicite est détectée) |

Cela signifie qu'une déclaration minimale
`@arch_module(lifecycle: Theorem("v0.1"))` est auditable mais
conservatrice — chaque axe CVE retombe sur sa valeur par défaut la
plus faible. Les cogs souhaitant une décharge plus forte doivent
explicitement déclarer les champs correspondants.

## 12. Auto-application — la machinerie CVE se type elle-même {#12-self-application-the-cve-machinery-types-itself}

Comme toute primitive ATS-V, la machinerie CVE se type elle-même :
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
déclare
`@arch_module(foundation: ZfcTwoInacc, stratum: LFnd, lifecycle: Theorem("v0.1"))`
— le cog qui définit `Purpose` *possède* son propre `Purpose`, le cog
qui définit `CognitiveSubstrate` déclare son propre substrat. La
discipline du témoin est la même machinerie que celle utilisée pour le
vérifier.

Voir [auto-application](../self-application.md) pour le cadre à
opérateur récursif qui permet au vérificateur de se vérifier lui-même.

## 13. Références croisées {#13-cross-reference}

- [Taxonomie `Lifecycle` CVE à sept symboles](../cve/seven-symbols.md)
- [Protocole d'audit CVE à sept couches](../cve/seven-layers.md)
- [Sept configurations CVE](../cve/seven-configurations.md)
- [Clôture CVE à trois axes](../cve/three-axes.md)
- [Hygiène d'articulation — plongée dans `FixpointClass`](../cve/articulation-hygiene.md)
- [Chronique des révisions architecturales](../cve/architectural-revisions.md)
- [Protocole d'audit — échelle de vérification de l'axe V](../audit-protocol.md)
- [Auto-application](../self-application.md)
- [Tests de broches croisées](../cross-side-pin.md)
