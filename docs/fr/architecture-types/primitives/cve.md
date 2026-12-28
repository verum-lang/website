---
sidebar_position: 9
title: "CVE — primitives Constructif / Vérifiable / Exécutable"
description: "Le versant CVE d’ATS-V : déclarations Purpose avec seuils K/V/E, porteur ShapeDeclarations, classificateurs CognitiveSubstrate / FormalAnchoring / ExecutabilitySense, SelfReferenceWitness avec FixpointClass. Chaque valeur qu’un cog peut placer sous declarations: ShapeDeclarations { ... }."
slug: "/fr/docs/architecture-types/primitives/cve"
locale: "fr"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "8369a7fe0fb48889"
---

# CVE — primitives Constructif / Vérifiable / Exécutable {#cve-constructive-verifiable-executable-primitives}

Les huit primitives par cog d’ATS-V ([Capability](./capability.md) …
[Shape](./shape.md)) décrivent **ce que fait un cog**. Les **primitives
CVE** décrites sur cette page décrivent **comment le cog atteste de sa
décharge** — ce qu’il revendique comme constructivement *présent*, ce qu’il
revendique comme vérifiablement *contrôlé* et ce qu’il revendique comme
exécutablement *prêt*.

La machinerie CVE est ce qui transforme l’intention architecturale en
obligation auditable. Un cog déclarant `lifecycle: Lifecycle.Theorem("v1.0")`
émet une revendication ; son `CveClosure` accompagné de ses
`ShapeDeclarations` consignent les citations de décharge ainsi que les
seuils K / V / E qui bornent l’audit de cette revendication.

Cette page constitue le **point d’entrée des primitives** pour CVE — chaque
variante, chaque constructeur intelligent et chaque échelle de seuils dans
`core.architecture.types` (reflétés dans `verum_kernel::arch`). Pour le
cadre conceptuel (la taxonomie `Lifecycle` à sept symboles, le protocole
d’audit à sept couches et la clôture CVE à trois axes), consulter le
sous-répertoire [`cve/`](../cve/overview.md).

## 1. Le porteur — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

Chaque déclaration `@arch_module(...)` peut inclure un champ de premier
niveau `declarations: ShapeDeclarations { ... }`. L’enregistrement porteur :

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
**facultative** en mode souple (`shape_declarations_empty()` remplit chaque
emplacement avec `Maybe.None`). Les cogs aux premiers stades de `Lifecycle`
(`Hypothesis`, `Postulate`) peuvent omettre `declarations` ; en mode
`strict: true`, omettre `purpose` déclenche
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037) et, pour
un cog `Theorem` `[T]` en mode strict, omettre `substrate` déclenche
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

Cinq champs, cinq préoccupations distinctes :

| Champ | Question à laquelle il répond |
|---|---|
| `purpose`        | Quel est le rôle de ce cog, et quels seuils K/V/E minimaux mettent fin à son audit ? |
| `substrate`      | Quel mode cognitif d’articulation le cog adopte-t-il — analytique-décompositionnel, holistique-relationnel, centré-action ou transmetteur de tradition ? |
| `anchoring`      | Quelle tradition formelle cautionne la clôture tri-axiale — Curry-Howard-Lawvere, théorie des automates, théorie du contrôle, protocoles distribués, systèmes fonctionnels ou conception institutionnelle ? |
| `e_sense`        | Quel sens d’« exécutable » s’applique — disponibilité structurelle (canonique pour CVE-E), exécution en cours ou chronique post-factum ? |
| `self_reference` | Si le cog présente une forme autoréférentielle, quel opérateur `T_X`, quel point fixe `Fix(T_X)` et quel théorème de point fixe (`Banach` / `Tarski` / `Adamek` / `Custom`) la déchargent ? |

## 2. `Purpose` — rôle + seuils K/V/E {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

Un `Purpose` est le **contrat de terminaison d’audit** du cog. Le champ
`role` est une étiquette concise lisible par l’humain décrivant le rôle du
cog, et les trois champs de seuils énoncent les niveaux minimaux K / V / E
suffisants pour clore l’audit pour ce rôle. Lorsqu’il est omis en mode
souple, `purpose_default()` fournit `role: "unspecified"` avec les seuils
`(FullWitness, TypecheckPlusTests, StructurallyReady)`.

### 2.1 L’axe K — Constructif {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // témoin explicite, calculable, de première classe
    | TypedSchema            // un schéma typé paramétré suffit
    | ReferenceImplBounded;  // une implémentation de référence bornée suffit
```

Lecture : dans quelle mesure l’artefact doit-il être *constructivement
présent* pour son rôle ?

| Seuil K | Lecture | Usage typique |
|---|---|---|
| `FullWitness`            | Un témoin constructif explicite, calculable, de première classe, sans lacune. | Cogs de niveau théorème dotés de témoins formels |
| `TypedSchema`            | Un schéma doté de paramètres typés suffit (par exemple, une interface générique sous contraintes de types). | La plupart des cogs de production de la bibliothèque standard |
| `ReferenceImplBounded`   | Une implémentation de référence bornée à un domaine déclaré suffit. | Cogs préliminaires ou à domaine borné |

### 2.2 L’axe V — Vérifiable {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

Lecture : par quel seuil de vérification l’audit se clôt-il sur V ?

| Seuil V | Lecture | Usage typique |
|---|---|---|
| `FullFormalProof`     | Une preuve mécanisée contrôlée par le noyau dans la métathéorie choisie décharge les affirmations du cog. | Primitives cryptographiques, sûreté du noyau |
| `TypecheckPlusTests`  | Le vérificateur de types Verum plus une batterie de tests nommée à couverture déclarée. | La plupart des cogs de la bibliothèque standard |
| `NamedCertification`  | Réussite d’un audit externe nommé ou d’une suite de conformité (telle que FIPS ou Critères Communs). | Primitives de niveau conformité |

### 2.3 L’axe E — Exécutable {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

Lecture : dans quel sens d’exécutabilité (au sein du cadre canonique
`StructuralReadiness`) le cog doit-il se clore sur E ?

| Seuil E | Lecture | Usage typique |
|---|---|---|
| `StructurallyReady`  | Déployable dans tout environnement de la classe déclarée. | Bibliothèques portables et cogs de production |
| `DeployedInOneEnv`   | La déployabilité dans un environnement cible spécifique suffit. | Services et intégrations liés à un environnement |
| `FunctorialOnly`     | Un foncteur dans une catégorie suffit ; aucun déploiement autonome à l’exécution n’est requis. | Cogs purement mathématiques ou métathéoriques |

### 2.4 Composer les trois seuils {#2-4-composing-the-three-thresholds}

Les trois seuils forment ensemble un **triplet (K, V, E)** qui borne
l’audit. Un cog déclarant
`Purpose { role: "...", k_min: FullWitness, v_min: FullFormalProof, e_min: StructurallyReady }`
s’engage à la décharge portable la plus forte.

Compositions conventionnelles :

| Sorte de cog | (K, V, E) typique |
|---|---|
| Cog de production de la bibliothèque standard | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| Service lié à un environnement | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| Primitive cryptographique | `(FullWitness, FullFormalProof, StructurallyReady)` |
| Cog de théorie pure | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| Cog exploratoire | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate` — style d’explication {#3-cognitivesubstrate-explanation-style}

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

Quatre substrats canoniques. CVE lui-même opère sous
`AnalyticDecompositional` ; les substrats alternatifs sont co-égaux dans
leurs domaines de validité propres, et la divulgation explicite du substrat
fait partie de l’hygiène opérationnelle CVE :

| Substrat | Lecture | Axe d’audit |
|---|---|---|
| `AnalyticDecompositional` | Artefact décomposé en projections K / V / E distinctes dont les verdicts s’assemblent. | Structure de types, discipline de décomposition (défaut CVE) |
| `HolisticRelational`      | Artefact évalué comme un nœud non décomposable dans un réseau de relations. | Composition inter-cogs, accord des observateurs |
| `ActionCentric`           | L’action elle-même est l’objet premier (maîtrise artisanale, exécution). | Discipline des capacités, comportement observable à l’exécution |
| `TraditionTransmitting`   | Identité préservée par reproduction multigénérationnelle le long d’une lignée. | Discipline des citations, alignement de lignée |

L’auxiliaire par défaut :

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

En mode strict, un cog `Lifecycle.Theorem` `[T]` sans `substrate` déclaré
déclenche
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

## 4. `FormalAnchoring` — fondement en théorie de la démonstration {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | InstitutionalDesign
    | CustomAnchoring(Text);
```

Sept variantes (six traditions nommées plus une soupape de sortie ouverte).
Chacune nomme le tri-registre formel ancrant la clôture K / V / E du cog :

| Ancrage | Appareil tri-registre |
|---|---|
| `CurryHowardLawvere`   | Logique ↔ types ↔ catégories — l’ancrage canonique pour les artefacts mathématiques et de génie logiciel |
| `AutomataTheory`       | Grammaires ↔ automates ↔ langages — langages formels et analyseurs syntaxiques |
| `ControlTheory`        | Équations d’état ↔ fonctions de transfert ↔ réalisations — systèmes dynamiques |
| `DistributedProtocols` | Spécifications ↔ modèles d’exécution ↔ traces observables — systèmes distribués |
| `FunctionalSystems`    | Synthèse afférente ↔ programme d’action ↔ accepteur de résultat — systèmes comportementaux et de physiologie cognitive |
| `InstitutionalDesign`  | Structure normative ↔ procédure de décision ↔ pratiques stabilisées — institutions sociales et de gouvernance |
| `CustomAnchoring(name)`| Ancrage enregistré par l’utilisateur hors des six traditions nommées |

Valeur par défaut :

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

Lorsqu’un cog `Lifecycle.Theorem` `[T]` utilise une `Foundation` hors des
six profils du domaine CHL (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`, `Cubical`,
`Eff`) sans déclarer `anchoring`,
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) se
déclenche (`Error` en mode strict, `Warning` en mode souple). Noter que
`@arch_module(declarations: ShapeDeclarations { anchoring: ... })` analyse
directement les six variantes unitaires via la résolution de noms serde.

## 5. `ExecutabilitySense` — ce que signifie « exécutable » {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

Trois sens levant l’ambiguïté de l’axe CVE-E (voir
[trois axes CVE §3.0](../cve/three-axes.md#three-senses)) :

| Sens | Lecture |
|---|---|
| `StructuralReadiness`  | L’artefact admet une représentation opérationnelle déployable dans un environnement approprié. Le **seul sens canonique** de CVE-E. |
| `CurrentExecution`     | L’artefact tourne effectivement en production au moment de la déclaration. Plus fort que E, mais non équivalent à la redéployabilité structurelle. |
| `PostFactumChronicle`  | Historique accumulé d’exécutions passées (matière de la chronique d’antifragilité, et non preuve de CVE-E). |

L’auxiliaire `executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool`
(verrouillé par `executability_sense_canonical_unique()`) renvoie `true`
exclusivement pour `StructuralReadiness`.

## 6. `SelfReferenceWitness` — décharge par point fixe {#6-selfreferencewitness-fixed-point-discharge}

Lorsque le `ModuleShape` d’un cog présente un motif autoréférentiel — son
propre chemin de module apparaît dans `composes_with`, ou son propre chemin
apparaît dans une cible de capacité sur `exposes` ou `requires` — le cog
doit déclarer un `SelfReferenceWitness` nommant l’opérateur `T_X`, le point
fixe `Fix(T_X)` et la classe de théorème de point fixe qui déchargent la
récursion :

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

Trois sous-classificateurs encodent le triplet de propriété universelle
`(category, endomorphism_class, theorem)` :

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

`core.architecture.types` fournit quatre constructeurs intelligents reflétant
`verum_kernel::arch::FixpointClass` :

- `fixpoint_class_banach()` → `(CompleteMetricSpace, Contracting, Banach)`
- `fixpoint_class_tarski()` → `(CompleteLattice, Monotone, Tarski)`
- `fixpoint_class_adamek()` → `(CocompleteCategory, ContinuousFunctor, Adamek)`
- `fixpoint_class_custom_fixpoint(citation: Text)` → `(CustomCategory, CustomEndomorphismClass, Custom)`

Dans `@arch_module(declarations: ShapeDeclarations { self_reference: ... })`,
`verum_kernel::arch_parse::parse_fixpoint_class` accepte ces quatre appels
de constructeurs intelligents (par exemple
`fixpoint_class: fixpoint_class_banach()`).

### 6.1 Les trois théorèmes canoniques {#6-1-the-three-canonical-theorems}

| Catégorie | Endomorphisme | Théorème | Constructeur intelligent | Quand l’utiliser |
|---|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | `fixpoint_class_banach()` | Endomorphisme contractant dans un espace métrique (point fixe unique convergent) |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | `fixpoint_class_tarski()` | Opérateur monotone sur un treillis complet (plus petit / plus grand point fixe) |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | `fixpoint_class_adamek()` | Endofoncteur continu sur une catégorie cocomplète (point fixe d’algèbre initiale) |

Pour les théorèmes de point fixe personnalisés
(`fixpoint_class_custom_fixpoint("...")`), associez la citation à
`@framework(...)` afin que `verum audit --framework-axioms` énumère la
base citée. (Notez que `check_self_reference_without_operator` elle-même ne
vérifie que `d.self_reference.is_some()` lorsque `ctx.self_module_path`
est non vide — elle n’inspecte pas le cycle de vie du cog opérateur et ne
recoupe pas automatiquement `@framework(...)`.)

### 6.2 Cogs non autoréférentiels {#6-2-non-self-referential-cogs}

Les cogs non autoréférentiels laissent `self_reference: Maybe.None`. Dans
`verum_kernel::arch_anti_pattern`,
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
se déclenche (`Error` en mode strict, `Warning` en mode souple) dès lors que
`ctx.self_module_path` est non vide et figure dans `composes_with` ou dans
une cible de capacité `exposes` / `requires` alors que `self_reference`
vaut `Maybe.None`. (`ctx.self_module_path` est exercé par les tests du
noyau et `arch_probe` ; il n’est pas encore renseigné par `phase_ats_v`,
`verum arch check` ni `verum audit --arch-corpus`.)

## 7. `CveAxisMode` — indicateur de présence par axe {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

`CveAxisMode` modélise les trois valuations par axe à travers l’espace de
configurations de 3³ = 27 cellules `CveAxisMode³`. L’auxiliaire total à 27
branches `seven_configurations_closure_witness(c, v, e) -> Text` (verrouillé
par `seven_configurations_closure_exhaustive()`) associe chaque cellule à
son glyphe CVE productif canonique (`"[T]"`, `"[D]"`, `"[C]"`, `"[P]"`,
`"[H]"` ou `"[I]"` ; `"[✗]"` `Retracted` est un méta-état de retrait hors de
`CveAxisMode³`).

## 8. `CveClosure` — l’enregistrement à double forme {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Le triplet de décharge pour les trois axes CVE :

| Champ | Transporte |
|---|---|
| `constructive`          | Chemin de fonction ou de constructeur produisant le témoin constructif |
| `verifiable_strategy`   | Stratégie issue de l’échelle `VerifyStrategy` strictement ordonnée à neuf échelons : `Runtime` (0) < `Static` (1) < `Fast` (2) < `Formal` (3) < `Proof` (4) < `Thorough` (5) < `Reliable` (6) < `Certified` (7) < `Synthesize` (8) |
| `executable`            | Point d’entrée exécutable ou commande de construction/audit démontrant le témoin |

Dans `@arch_module(...)`, `verum_kernel::arch_parse::parse_arch_module`
accepte aussi bien l’écriture par enregistrement
`cve_closure: CveClosure { ... }` que les trois champs plats
`cve_closure_C`, `cve_closure_V_strategy` et `cve_closure_E`. Les
auxiliaires `cve_closure_degree(cve) -> Int` (0..=3) et
`cve_closure_is_fully_closed(cve) -> Bool` inspectent directement la
complétude de la clôture. Voir la
[vérification graduelle](../../verification/gradual-verification.md) pour la
sémantique de l’échelle de vérification.

## 9. Lire et écrire CVE — exemple complet {#9-reading-and-writing-cve-full-example}

Un cog gestionnaire de registre déclarant à la fois `cve_closure` et des
`ShapeDeclarations` complètes :

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("verum_registry.http.handlers.publish.handle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Formal),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "verum_registry.publish_operator",
            fixed_point:    "verum_registry.http.handlers.publish",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    requires: [
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    strict: true,
)
module verum_registry.http.handlers.publish;
```

Lecture de la déclaration :

- Le cog porte un `cve_closure` complet (`constructive`,
  `verifiable_strategy`, `executable`), satisfaisant `AP-010` et les
  exigences d’analyse en mode strict.
- Son `purpose` s’engage sur les seuils
  `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)`, satisfaisant
  `AP-037`.
- Son `substrate` est `ActionCentric`, satisfaisant `AP-038`.
- Son `anchoring` est `DistributedProtocols`, nommant la discipline de
  vérification par traces de protocole.
- Son `e_sense` est le sens canonique `StructuralReadiness`.
- Son témoin `self_reference` nomme le cog opérateur, le cog point fixe et
  `fixpoint_class_banach()`, satisfaisant `AP-040` (`d.self_reference.is_some()`).

## 10. Étiquettes de diagnostics stables et auxiliaires {#10-stable-diagnostic-tags-and-helpers}

Chaque primitive CVE fournit des auxiliaires purement données d’étiquetage
et de construction dans `core.architecture.types` (reflétés côté noyau dans
`verum_kernel::arch`) :

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool;
public fn cognitive_substrate_tag(s: CognitiveSubstrate) -> Text;
public fn cognitive_substrate_default() -> CognitiveSubstrate;
public fn formal_anchoring_tag(a: FormalAnchoring) -> Text;
public fn formal_anchoring_default() -> FormalAnchoring;
public fn cve_threshold_k_tag(t: CveThresholdK) -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV) -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE) -> Text;
public fn purpose_default() -> Purpose;
public fn cve_axis_mode_tag(m: CveAxisMode) -> Text;
public fn seven_configurations_closure_witness(c: CveAxisMode, v: CveAxisMode, e: CveAxisMode) -> Text;
public fn fixpoint_class_banach() -> FixpointClass;
public fn fixpoint_class_tarski() -> FixpointClass;
public fn fixpoint_class_adamek() -> FixpointClass;
public fn fixpoint_class_custom_fixpoint(citation: Text) -> FixpointClass;
public fn fixpoint_class_tag(f: FixpointClass) -> Text;
public fn fixpoint_class_is_canonical(f: FixpointClass) -> Bool;
public fn self_reference_witness_unspecified() -> SelfReferenceWitness;
public fn shape_declarations_empty() -> ShapeDeclarations;
public fn cve_closure_degree(cve: CveClosure) -> Int;
public fn cve_closure_is_fully_closed(cve: CveClosure) -> Bool;
public fn verify_strategy_tag(s: VerifyStrategy) -> Text;
public fn verify_strategy_rank(s: VerifyStrategy) -> Int;
public fn defect_kind_tag(k: DefectKind) -> Text;
public fn resolution_tag(r: Resolution) -> Text;
```

Chaque chaîne d’étiquette est vérifiée par test de verrouillage pour
l’alignement inter-côtés via [`cross-side-pin`](../cross-side-pin.md).

## 11. Valeurs par défaut — que se passe-t-il lorsque CVE est omis {#11-defaults-what-happens-when-cve-is-omitted}

Un cog déclarant `@arch_module(...)` sans champ `declarations:` reçoit
`declarations: Maybe.None`. Au moment de l’audit, les valeurs par défaut et
règles du mode strict sont :

| Champ | Valeur par défaut si omis | Comportement en mode strict / vérification |
|---|---|---|
| `purpose`        | `Maybe.None` (repli `purpose_default()` : `FullWitness` / `TypecheckPlusTests` / `StructurallyReady`) | `strict: true` sans `purpose` déclenche `AP-037 BoundlessAudit` (`Error`) |
| `substrate`      | `Maybe.None` (défaut `AnalyticDecompositional`) | `strict: true` + `Lifecycle.Theorem` sans `substrate` déclenche `AP-038 ImplicitSubstrate` (`Error`) |
| `anchoring`      | `Maybe.None` (défaut `CurryHowardLawvere`) | `Lifecycle.Theorem` sous une fondation hors CHL sans `anchoring` déclenche `AP-039 AnchoringOverextension` (`Error` en strict, `Warning` en souple) ; notez que `parse_foundation` n’accepte aujourd’hui que les 6 fondations CHL, donc `AP-039` est exercé par voie programmatique |
| `e_sense`        | `Maybe.None` (défaut canonique `StructuralReadiness`) | Les sens non canoniques sont distingués de CVE-E par `executability_sense_is_canonical_e` |
| `self_reference` | `Maybe.None` (non autoréférentiel) | Forme autoréférentielle sans témoin déclenche `AP-040 SelfReferenceWithoutOperator` (`Error` en strict, `Warning` en souple) lorsque `ctx.self_module_path` est fourni (pas encore câblé dans le compilateur/CLI) |

## 12. Auto-application — la machinerie CVE se type elle-même {#12-self-application-the-cve-machinery-types-itself}

Comme chaque primitive ATS-V, la machinerie CVE se type elle-même :
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
déclare `@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)` — le cog qui définit
`Purpose`, `CognitiveSubstrate`, `FormalAnchoring`, `ExecutabilitySense`,
`SelfReferenceWitness` et `ShapeDeclarations` est lui-même contrôlé par le
même vérificateur de types architecturaux.

Voir [auto-application](../self-application.md) pour la manière dont ATS-V
annote sa propre implémentation.

## 13. Références croisées {#13-cross-reference}

- [Taxonomie Lifecycle CVE à sept symboles](../cve/seven-symbols.md)
- [Protocole d’audit CVE à sept couches](../cve/seven-layers.md)
- [Sept configurations CVE](../cve/seven-configurations.md)
- [Clôture CVE à trois axes](../cve/three-axes.md)
- [Hygiène d’articulation — étude détaillée de `FixpointClass`](../cve/articulation-hygiene.md)
- [Chronique des révisions architecturales](../cve/architectural-revisions.md)
- [Protocole d’audit — terminaison et portes](../audit-protocol.md)
- [Auto-application](../self-application.md)
- [Tests de verrouillage inter-côtés](../cross-side-pin.md)
