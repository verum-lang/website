---
sidebar_position: 7
title: "CVE — chronique des révisions architecturales"
description: "La chronique d’auto-application §20.4 — comment la spécification de l’architecture CVE évolue sous la critique, comment les défauts sont enregistrés et comment les révisions atterrissent en L4 ou L2 selon leur portée."
slug: "/fr/docs/architecture-types/cve/architectural-revisions"
locale: "fr"
canonicalId: "architecture-types/cve/architectural-revisions"
canonicalSha256: "8ee9a5f4f29d49f0"
---

# CVE — chronique des révisions architecturales {#cve-architectural-revisions-chronicle}

## Auto-application CVE du document {#document-cve-declarations}

Cette page est L4-auto-applicative par construction : elle documente la
procédure par laquelle la loi architecturale CVE-L4 évolue, et cette
procédure opère sur ce document même.

```verum
ShapeDeclarations {
    purpose: Some(Purpose {
        role: "L4 chronicle of architectural revisions — record format + first/second entries + open invariants",
        k_min: CveThresholdK.FullWitness,        // chaque enregistrement de défaut porte le schéma §3
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Some(SelfReferenceWitness {
        operator:       "verum_kernel::arch::ArchitecturalDefect application",
        fixed_point:    "the CVE-L4 architectural law surviving repeated chronicle entries",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §20 self-application — the law's stable core under the revision operator"
        ),
    }),
}
```

`Lifecycle` : `[T]` Théorème (le §1 de la chronique prouve lui-même la
fermeture CVE de l’artefact chronique — voir §1 ci-dessous). La
déclaration `self_reference` est non-`None` parce que ce document **est**
le point fixe de l’opérateur sous lui-même.

Une loi architecturale CVE-L4 dépourvue de mécanisme de révision
explicite devient un dogme au rythme auquel évolue le système de
connaissances qui l’héberge. Pour prévenir toute ossification,
l’architecture CVE comporte une **procédure de révision explicite** en
CVE-L4, symétrique à la chronique d’audit en CVE-L5 (selon
[seven-layers](./seven-layers.md)) mais opérant sur la loi
architecturale elle-même.
Les défauts sont enregistrés contre l’architecture, classés par nature
et résolus à la strate appropriée :

- **Révision L4** — modifier la loi architecturale elle-même (réécrire
  une section, ajouter une primitive de clarification, reformuler les
  axes).
- **Raffinement L2** — affiner la couche méthodologique d’application
  sans toucher à la loi architecturale (ajouter un contrôle
  d’anti-motif, une décharge du noyau, une épingle inter-côtés, affiner
  les critères propres au domaine pour un axe).

Cette page documente la structure de la chronique, l’enregistrement
`ArchitecturalDefect` côté Verum qui l’opérationnalise,
l’auto-application lors de la première révision (sept défauts de
l’architecture antérieure, tous résolus en L4 — voir §4 ci-dessous) et
la seconde révision (opérationnalisation de l’hygiène d’articulation §16
en tant que propriété déclarée typée, clôturant
[l’invariant ouvert 4](#open-invariant-4) — voir §7 ci-dessous).

## 1. La chronique comme artefact fermé sous CVE {#1-the-chronicle-as-a-cve-closed-artefact}

La chronique des révisions architecturales est elle-même soumise à la
fermeture CVE :

- **K (Constructif)** — le format d’enregistrement est entièrement
  spécifié (voir §3 ci-dessous) et reflété dans l’enregistrement
  `ArchitecturalDefect` côté Verum.
- **V (Vérifiable)** — chaque révision enregistrée est validée selon
  trois critères porteurs de l’auto-audit de la loi architecturale :
  1. **Productivité.** L’application du principe produit-elle des
     artefacts qui passent l’audit CVE ? Si des corpus construits selon
     CVE fournissent systématiquement des artefacts de maturité `[T]`,
     le principe démontre sa productivité. Si des systèmes revendiquant
     leur fidélité à CVE se remplissent de contrevenants `[I]`, le
     principe n’est pas réellement appliqué ou est mal spécifié.
  2. **Antifragilité sous la critique.** Une série d’audits indépendants
     et de tentatives de réfutation, consignés dans cette chronique,
     doit laisser l’architecture soit inchangée, soit affinée sans
     destruction du noyau porteur. Si chaque critique en détruit une
     part substantielle, le principe est instable.
  3. **Minimalité de la stratification.** Sept couches et trois axes
     doivent assurer une séparation nette des artefacts sans fuites
     inter-couches. Si les défauts échouent systématiquement à se
     localiser sur une seule couche, le principe comporte des
     catégories redondantes ou manquantes.
- **E (Exécutable)** — la procédure de résolution est exécutable via la
  répartition méta-méthodologique L3 : les défauts classés révision L4
  modifient la loi architecturale ; les défauts classés raffinement L2
  modifient la couche méthodologique sans toucher à L4. Le
  [répertoire `AntiPatternCode`](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  côté Verum (`core/architecture/anti_patterns.vr:133`) +
  [l’enregistrement `ArchitecturalDefect`](#defect-record)
  (`core/architecture/types.vr:836`) rendent la procédure traitable par
  machine.

Cela ferme la récursion de la loi architecturale : son évolution est
gouvernée par elle-même, sans appel à une autorité externe.

La vérification de la loi architecturale appartient à une autre strate
que la vérification des théorèmes au niveau objet. Les assertions au
niveau objet (théorèmes, programmes, statuts) sont soumises à la
fermeture CVE⁺ complète. Les lois architecturales — les lois **par
rapport auxquelles** la fermeture des autres artefacts est mesurée —
sont soumises à une **vérification opérationnelle**, et non à une
vérification formelle : les critères 1 à 3 ci-dessus. Il ne s’agit ni
d’une exemption ni d’une échappatoire ; c’est une **auto-localisation**
correcte de l’architecture sur sa propre couche (L4). À l’intérieur de
L4 s’appliquent d’autres critères de maturité : productivité
opérationnelle, invariance aux outils, capacité à engendrer des systèmes
matures. L’architecture CVE satisfait ces critères.

Une telle vérification opérationnelle est typique des lois
architecturales (par exemple, ISO/IEC/IEEE 15288 est vérifiée par la
pratique industrielle, non par un théorème). Une formalisation future de
CVE comme théorème L0 dans une méta-catégorie suffisamment riche est
envisageable (un énoncé de théorie des catégories sur des morphismes
entre catégories d’artefacts de connaissance). Une telle formalisation
élèverait CVE de L4 à L0 dans un système plus riche sans révoquer son
rôle L4 dans le système d’origine. C’est le motif habituel : les
méta-assertions d’un système deviennent des objets dans un système plus
riche.

## 2. Classification des types de défauts {#defect-kinds}

Chaque défaut enregistré porte l’une des quatre natures canoniques :

| Nature | Variante | Sémantique |
|---|---|---|
| **Faux rejet** | `DefectKind::FalseRejection` | Le principe rejette systématiquement des artefacts que la pratique a montrés matures et durables. Indice que les prédicats du principe sont trop stricts. |
| **Fausse acceptation** | `DefectKind::FalseAcceptance` | Le principe admet systématiquement au statut mature des artefacts qui se sont révélés instables par la suite. Indice que les prédicats du principe sont trop lâches. |
| **Fuite inter-couches** | `DefectKind::InterLayerLeak` | Défaut impossible à localiser sur une seule couche de la stratification en sept couches — indice que la stratification actuelle est trop grossière, trop fine ou mal partitionnée. |
| **Autre** | `DefectKind::OtherDefect(reason)` | Défauts extérieurs aux trois natures canoniques ; porte une description libre pour le triage. |

La nature détermine le chemin de résolution. Les défauts de faux rejet
et de fausse acceptation se résolvent typiquement en L4 (le prédicat est
erroné) ; les défauts de fuite inter-couches se résolvent typiquement en
L2 (la lecture des frontières de couches par la couche méthodologique est
erronée) mais peuvent escalader en L4 si la stratification elle-même
doit être révisée.

## 3. L’enregistrement `ArchitecturalDefect` {#defect-record}

```verum
type ArchitecturalDefect is {
    short_name: Text,            // identifiant bref
    arch_version: Text,          // version de l’architecture visée
    submitted_on: Text,          // date absolue (format ISO)
    submitter: Text,             // identifiant du déclarant
    kind: DefectKind,            // FalseRejection | FalseAcceptance |
                                 // InterLayerLeak | OtherDefect(Text)
    witness_artefact: Text,      // pointeur vers un artefact concret
                                 // démontrant le défaut
    application_context: Text,   // domaine et tâche dans lesquels le
                                 // défaut s’est manifesté
    observed_result: Text,       // ce qui s’est produit
    expected_result: Text,       // ce qui aurait été correct
    proposed_resolution: Resolution, // L4Revision | L2Refinement |
                                     // OtherResolution(Text)
};
```

Le miroir côté Rust est `verum_kernel::arch::ArchitecturalDefect`,
épinglé par le test inter-côtés `pin_architectural_defect_format`.

## 4. La première entrée de chronique — auto-application {#first-entry}

La procédure de révision propre à l’architecture a d’abord été appliquée
à l’architecture elle-même. Sept défauts ont été enregistrés contre la
révision précédente (v0.3) et résolus via cette chronique, produisant la
v0.4. Le premier défaut est présenté sous forme d’enregistrement complet
pour illustrer la discipline ; les six autres sont présentés sous forme
abrégée (les champs complets de l’enregistrement selon le §3 ci-dessus
sont récupérables à partir du récit abrégé dans chaque cas).

### Défaut 1 — Flou sémantique sur l’axe E {#defect-1-semantic-blur-on-the-e-axis}

**Enregistrement (CVE-L4).**

| Champ | Valeur |
|---|---|
| **Nom abrégé** | Flou sémantique sur l’axe E |
| **Version d’architecture** | v0.3 |
| **Nature** | `OtherDefect("conflation across three senses of executability")` |
| **Artefact témoin** | §2.3 de la révision précédente ; l’expression nue « représentation fonctionnelle » sans désambiguïser les sens |
| **Contexte d’application** | Audit CVE de programmes ayant un historique d’exécution mais aucune aptitude structurelle actuelle au redéploiement |
| **Résultat observé** | L’artefact obtenait le statut « E-fermé » en vertu d’une exécution passée, alors que sous sa forme actuelle il n’était pas déployable — l’axe E formel ne reflétait pas l’état opérationnel réel |
| **Résultat attendu** | L’axe E exige une **aptitude structurelle au déploiement**, distincte du fait de l’exécution présente et de la chronique d’usage passé |
| **Résolution proposée** | `L4Revision` — introduire une désambiguïsation explicite à trois sens, fixer `StructuralReadiness` comme lecture canonique de E |
| **Résolution intégrée** | Nouvelle section désambiguïsant `StructuralReadiness` / `CurrentExecution` / `PostFactumChronicle` ; propagation dans l’énoncé du principe, la règle de décision, le format du rapport d’audit et le résultat principal ; nouveau type `ExecutabilitySense` des deux côtés ; épingle de robustesse `executability_sense_canonical_unique` imposant l’unique lecture canonique ; garantit que les trois sens ne peuvent être confondus silencieusement lors de l’audit |

**Opérationnalisation (CVE-L0).**

- énumération [`ExecutabilitySense`](./three-axes.md#three-senses) à
  trois variantes — `core/architecture/types.vr:532` ;
- épingle de robustesse `executability_sense_canonical_unique` —
  `core/architecture/types.vr:1364` ;
- champ `ShapeDeclarations.e_sense: Maybe<ExecutabilitySense>` —
  `core/architecture/types.vr:945` ;
- le format de rapport d’audit porte explicitement `e_sense`.

### Défaut 2 — Absence de terminaison d’audit {#defect-2-audit-termination-missing}

**Enregistrement (CVE-L4).**

**Nature.** `OtherDefect("no halting criterion for the audit procedure")`
— un élément opérationnel manquant.

**Témoin.** La règle de décision du §3.3 de la révision précédente
fixait les actions à mener sur un artefact défectueux (compléter,
rétrograder, supprimer), mais aucun critère pour clore la procédure
d’audit elle-même.

**Observé.** L’audit CVE dérivait vers un polissage perpétuel sans point
d’arrêt — l’anti-motif *audit sans borne*.

**Résolution.** `L4Revision` — introduire un
[critère explicite de terminaison d’audit via la finalité déclarée](./overview.md#purpose-disclosure) :
l’audit se clôt lorsque la configuration de l’artefact atteint les
seuils déclarés dans son `Purpose`. Le format du rapport d’audit a gagné
les champs `Purpose` et `audit_complete?` ; la règle de décision précise
qu’aucune des trois actions ne s’applique lorsque la finalité est
satisfaite (la [quatrième résolution](./seven-configurations.md#deciding-rule) :
préservation sans modification).

**Opérationnalisation (CVE-L0).**

- nouveaux types
  `Purpose` (`core/architecture/types.vr:768`),
  `CveThresholdK` (`types.vr:698`),
  `CveThresholdV` (`types.vr:712`),
  `CveThresholdE` (`types.vr:727`)
  des deux côtés ;
- champ `ShapeDeclarations.purpose: Maybe<Purpose>` —
  `core/architecture/types.vr:945` ;
- [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037) se
  déclenche sur un cog `[T]` en mode strict sans finalité déclarée —
  prédicat `check_boundless_audit` ;
- la fonction de terminaison du répartiteur d’audit consulte les seuils
  déclarés avant d’émettre un `verdict`.

### Défaut 3 — Universalisme cognitivo-méthodologique implicite {#defect-3-implicit-cognitive-methodological-universalism}

**Enregistrement (CVE-L4).**

**Nature.** `FalseRejection` — le principe rejetait systématiquement des
artefacts matures dans des zones au-delà de l’articulabilité analytique
(l’expérience vivante d’un maître, le style idiosyncrasique, les
pratiques holistico-relationnelles).

**Témoin.** Le §1 de la révision précédente ne déclarait pas son propre
substrat ; il se présentait comme l’appareil universel-neutre sans zone
bornée.

**Observé.** Des artefacts appartenant à des zones de maîtrise non
articulables étaient formellement classés comme contrevenants `[I]`,
bien qu’ils soient matures dans leur propre substrat (un autre mode de
jugement de maturité que le mode analytico-décompositionnel de CVE).

**Résolution.** `L4Revision` — déclarer explicitement le
[substrat analytico-décompositionnel](./overview.md#substrate-disclosure) ;
affirmer la co-égalité des substrats alternatifs ; borner la zone CVE au
*contour articulable* de chaque artefact ; rendre explicite la frontière
[zone CVE vs hors-zone CVE](./overview.md#cve-zone).

**Opérationnalisation (CVE-L0).**

- nouveau type `CognitiveSubstrate` à quatre variantes
  (`AnalyticDecompositional`, `HolisticRelational`,
  `ActionCentric`, `TraditionTransmitting`) —
  `core/architecture/types.vr:589` ;
- champ `ShapeDeclarations.substrate: Maybe<CognitiveSubstrate>` —
  `core/architecture/types.vr:945` ;
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  se déclenche sur un cog `[T]` en mode strict sans substrat déclaré —
  prédicat `check_implicit_substrate`.

### Défaut 4 — Sur-extrapolation de Curry-Howard-Lawvere {#defect-4-curry-howard-lawvere-over-extrapolation}

**Enregistrement (CVE-L4).**

**Nature.** `OtherDefect("the eponymous formal anchoring extrapolated beyond its current state of development")`.

**Témoin.** Le §4 de la révision précédente s’intitulait « Base formelle »
(et non « ancrage ») ; il laissait entendre que CHL est l’ancrage
universel de CVE plutôt que le plus développé parmi plusieurs ancrages
parallèles.

**Observé.** Des domaines dépourvus de formalisation CHL (théorie du
contrôle, protocoles distribués, conception institutionnelle) héritaient
silencieusement d’une sémantique CHL qu’ils ne satisfaisaient pas ; leurs
ancrages propres à chaque domaine restaient non reconnus.

**Résolution.** `L4Revision` — renommer le §4 en « Ancrage formel » ;
ajouter le §4.5 avec des ancrages de domaine parallèles (théorie des
automates, théorie du contrôle, protocoles distribués, systèmes
fonctionnels, conception institutionnelle) ; distinguer le *CVE
méthodologique* (avant ancrage formel) du *CVE formel ancré* (après).

**Opérationnalisation (CVE-L0).**

- nouveau type `FormalAnchoring` à sept variantes des deux côtés —
  `core/architecture/types.vr:652` ;
- champ `ShapeDeclarations.anchoring: Maybe<FormalAnchoring>` —
  `core/architecture/types.vr:945` ;
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  se déclenche sur un cog `[T]` en mode strict sous une fondation non-CHL
  sans ancrage déclaré — prédicat `check_anchoring_overextension`.

### Défaut 5 — Lignée culturellement particulière {#defect-5-culturally-particular-lineage}

**Enregistrement (CVE-L4).**

**Nature.** `FalseRejection` — non-citation de traditions parallèles
matures de travail rigoureux sur la connaissance.

**Témoin.** Le §19 de la révision précédente énumérait cinq lignées
fondationnelles occidentales sans déclarer sa localisation culturelle.

**Observé.** Des traditions parallèles (Nyāya indien classique,
kalām / uṣūl al-fiqh islamique médiéval, codification chinoise du droit,
analyse conceptuelle bouddhiste via Mādhyamika / Dignāga–Dharmakīrti,
syllogistique hellénistique) étaient silencieusement omises de la lignée
comme si elles étaient absentes ou moindres.

**Résolution.** `L4Revision` — fixer le choix comme un constat
d’*aptitude formelle actuelle* (la lignée mathématico-ingénierique
occidentale dans laquelle CHL s’est cristallisé), non comme une
préférence ; enregistrer les
[traditions parallèles](./overview.md#lineage-boundary) comme une
direction de recherche ouverte ; ne **pas** revendiquer d’unicité
occidentale ; accueillir les ancrages parallèles à mesure que leur
formalisation mûrit.

**Opérationnalisation (CVE-L0).**

- la [section sur la frontière de lignée](./overview.md#lineage-boundary)
  documente le choix et les directions ouvertes ;
- la variante `FormalAnchoring::CustomAnchoring(name)`
  (`core/architecture/types.vr:652`) prend en charge les ancrages
  enregistrés par l’utilisateur issus de toute tradition.

### Défaut 6 — Dogme de stratification {#defect-6-stratification-dogma}

**Enregistrement (CVE-L4).**

**Nature.** `OtherDefect("operational choice presented as necessity")`.

**Témoin.** Le §6 de la révision précédente qualifiait les sept couches
d’« ensemble minimal », suggérant qu’il s’agissait de l’unique
stratification correcte.

**Observé.** Des stratifications plus grossières ou plus fines étaient
rejetées sans examen ; réviser le nombre de couches n’était pas jugé
admissible.

**Résolution.** `L4Revision` — reformuler les sept couches comme un
**ensemble de travail** avec possibilité explicite de révision via
cette chronique même lorsque des observations systématiques montrent des
fuites inter-couches ou une duplication d’outils. Rendre explicite que
ce choix est opérationnel, et non dogmatique.

**Opérationnalisation (CVE-L0).**

- [l’introduction aux sept couches](./seven-layers.md) présente la
  stratification comme un ensemble de travail ;
- la chronique est le mécanisme canonique pour réviser le nombre de
  couches lorsque cela se justifie.

### Défaut 7 — Sur-investissement prédictif dans la spécification des pratiques futures {#defect-7-predictive-over-investment-in-future-practices-specification}

**Enregistrement (CVE-L4).**

**Nature.** `OtherDefect("scenario-bound validity claim — methodological L3 specification confused with prediction of future practices")`.

**Témoin.** Le §21 de la révision précédente utilisait le mode indicatif
(« l’AGI X exigera la fermeture CVE Y »), ce qui liait la validité de
CVE à la réalisation de scénarios spécifiques.

**Observé.** L’examen de pratiques futures se lisait comme une
prédiction ; si un scénario ne se matérialisait pas, l’applicabilité de
CVE semblait fragilisée.

**Résolution.** `L4Revision` — réécrire le §21 au **mode conditionnel** :
« si un domaine X émerge, sa fermeture CVE exige Y ». La spécification
vaut comme un énoncé méthodologique L3 sur ce qui *serait requis* pour
une discipline qui n’existe pas encore, et non comme une prédiction que
cette discipline existera.

**Opérationnalisation (CVE-L0).** Aucune au niveau du système de types —
la discipline du mode conditionnel est une convention rédactionnelle pour
la spécification, non un prédicat vérifiable sur du code utilisateur.
Suivi en tant qu’[invariant ouvert 6](#finding-r6) au §7 ci-dessous.

### Verdict synthétique de la première révision {#summary-verdict-of-the-first-revision}

Les sept défauts ont tous été résolus en **L4 (révision
architecturale)** — ils concernaient la loi architecturale elle-même, et
non la méthodologie de son application dans un domaine particulier. Le
**noyau porteur** — la triple fermeture K/V/E, la stratification en sept
couches, le protocole d’audit, la taxonomie des statuts — a été préservé
sans modification. La révision a **élargi la conscience réflexive
explicite** du document :

- son propre substrat cognitif (analytico-décompositionnel) ;
- la frontière de l’ancrage formel (CHL éponyme, ancrages parallèles
  reconnus) ;
- la localisation culturelle de la lignée (lignée
  mathématico-ingénierique occidentale comme constat, non comme
  préférence) ;
- le caractère opérationnel de la stratification (sept couches comme
  ensemble de travail) ;
- le critère de terminaison de l’audit (finalité déclarée) ;
- le statut au mode conditionnel des spécifications anticipatrices.

Le noyau n’a pas été réassemblé. Il s’agit de la **première
démonstration publique** de la chronique des révisions architecturales
en fonctionnement sur le matériau propre à l’architecture — le passage
de l’auto-application L4 comme description à l’auto-application L4 comme
action observable.

L’opérationnalisation côté Verum des correctifs de ces sept défauts a
atterri dans deux couches :

- **Couche système de types** — nouveaux types dans
  `core/architecture/types.vr` :
  `ExecutabilitySense` (`types.vr:532`),
  `CognitiveSubstrate` (`types.vr:589`),
  `FormalAnchoring` (`types.vr:652`),
  `Purpose` (`types.vr:768`),
  `ArchitecturalDefect` (`types.vr:836`),
  `DefectKind` (`types.vr:795`),
  `Resolution` (`types.vr:805`).
- **Couche anti-motifs** — entrées 037, 038, 039 du répertoire canonique
  AP pour la divulgation de la finalité, du substrat et de l’ancrage
  (AP-033..AP-036 existaient déjà pour l’hygiène de citation /
  hypothèse / interprétation / usurpation d’observateur). AP-040 a été
  ajouté dans la **seconde** entrée de chronique — voir §7 ci-dessous.

## 5. Comment un nouveau défaut est enregistré {#5-how-a-new-defect-gets-registered}

La procédure reflète le §20.4 de la spécification :

1. **Observer.** Un relecteur ou un chercheur externe démontre un cas où
   le principe de l’architecture (a) rejette systématiquement un
   artefact que la pratique a montré mature, (b) admet au statut mature
   un artefact qui s’est révélé instable par la suite, ou (c) engendre
   une fuite inter-couches non résolue par la stratification actuelle.
2. **Documenter.** Remplir l’enregistrement `ArchitecturalDefect` avec
   l’artefact témoin, le contexte d’application, les résultats observés et
   attendus.
3. **Trier.** La revue méta-méthodologique L3 classe le défaut :
   réside-t-il dans la loi architecturale elle-même (révision L4
   requise) ou dans la méthodologie de son application (raffinement L2
   suffisant) ? Le champ `proposed_resolution` consigne le verdict.
4. **Résoudre.** Les révisions L4 atterrissent dans une nouvelle version
   publique du document d’architecture. Les raffinements L2 atterrissent
   dans la couche méthodologique (la documentation
   `architecture-types/*.md` de ce site, les prédicats `check_*` de
   `verum_kernel`, etc.) sans toucher au texte de la spécification.
5. **Épingler.** Chaque résolution est épinglée par un test
   d’épinglage inter-côtés (noyau ↔ Verum) qui empêche toute dérive
   silencieuse entre le texte de l’architecture et l’implémentation
   opérationnelle.

## 6. Auto-application — la chronique de la chronique {#6-self-application-the-chronicle-s-chronicle}

La chronique des révisions architecturales est elle-même un artefact
architectural sujet à évolution. Le test inter-côtés
[`pin_architectural_defect_format`](../cross-side-pin.md) vérifie que le
format canonique reste stable d’une version à l’autre ; le format
lui-même est révisable en L4, mais uniquement via une entrée documentée
dans la chronique.

Cela ferme la récursion : le mécanisme d’évolution de l’architecture
évolue à travers lui-même, selon une procédure documentée, sans autorité
externe. La propriété émergente est l’**antifragilité sous la critique**
— chaque audit publié, chaque analyse d’attaque antagoniste, chaque
revue externe revient alimenter la chronique et renforce l’architecture
au lieu de la supplanter.

## 7. Invariants ouverts et limitations reconnues {#7-open-invariants}

La procédure de révision architecturale opère sur un ensemble non vide
d’**invariants ouverts** — des limitations explicites de la formulation
actuelle, enregistrées pour résolution future. Chaque invariant a émergé
lors de la révision L4 qui a intégré les sept correctifs des défauts 1 à
7 (§4 ci-dessus) ; chacun est candidat à de futures révisions, mais est
jugé acceptable dans la formulation actuelle, avec une résolution
explicite.

### Invariant ouvert 1 — Formulation de l’axe V du postulat `[P]` {#open-invariant-1}

Le §3.5 de la spécification décrit `[P]` comme « C accepté, V absent, E
accepté », mais la lecture opérationnelle (reflétée dans notre
`Lifecycle::Postulate(citation)` et restituée dans
[seven-symbols.md](./seven-symbols.md#3-4-p-postulate-accepted-via-citation))
traite l’axe V comme **délégué à une base de confiance externe**, et non
absent. Les deux lectures concordent opérationnellement — la citation
EST le V externe — mais le texte de la spécification dit « absent »
tandis que l’implémentation dit « externe ». **Résolution :** la
documentation du site utilise systématiquement « V externe » ; une
révision future de la spécification POURRA clarifier la formulation.
Aucun défaut déposé ; la sémantique opérationnelle est sans ambiguïté.

### Invariant ouvert 2 — Axe E d’une définition « trivialement exécutable » {#open-invariant-2}

Le §3.5 de la spécification décrit `[D]` comme « E есть » ; notre
`seven-symbols.md` le restitue par « E.trivial — les définitions se
réduisent à elles-mêmes ». Les deux sont équivalents : le témoin E
d’une définition est le type lui-même au sens foncteur de `Set`.
**Résolution :** cohérent entre la spécification et l’implémentation ;
aucun défaut.

### Invariant ouvert 3 — Formulation d’assertion universelle vs zone bornée au substrat {#open-invariant-3}

Le §22 de la spécification déclare CVE « la loi architecturale
universelle de l’ingénierie de la connaissance » ; le §1.5 de la
spécification borne la zone CVE au substrat analytico-décompositionnel.
**Résolution :** « universelle » au §22 de la spécification se lit comme
« applicable à tout artefact admettant une articulation explicite » ; la
maîtrise non articulable se situe hors de la zone CVE par construction.
La frontière est opérationnalisée par
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) et
divulguée via la
[divulgation du substrat](./overview.md#substrate-disclosure). Aucun
défaut ; le bornage est explicite.

### Invariant ouvert 4 — Discipline d’auto-référence de l’hygiène d’articulation (FERMÉ en v0.4) {#open-invariant-4}

**Statut initial (v0.3) :** le §16 de la spécification formalise « jamais
auto-X, toujours opérateur + point fixe » comme protocole méthodologique
L2. Le catalogue canonique des anti-motifs comportait déjà
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
(collisions de registres) et
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
(inadéquations rôle/registre), qui interceptent tous deux des violations
opérationnelles du principe §16, mais aucun AP ne se déclenchait
spécifiquement sur « auto-X sans opérateur + point fixe ». Le défaut
avait été différé au motif que le §16 vit en L2 (protocole
méthodologique) et que les deux AP existants couvrent les
manifestations opérationnelles.

**Résolution (v0.4).** L’invariant ouvert 4 est clôturé par
l’introduction de deux nouveaux types de première classe et d’un nouvel
anti-motif :

1. **`FixpointClass`** — classificateur par propriété universelle d’un
   théorème de point fixe, l’enregistrement
   $(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$
   avec trois énumérations composantes (`FixpointCategory`,
   `EndomorphismClass`, `FixpointTheorem`) et quatre constructeurs
   intelligents (`fixpoint_class_banach`, `fixpoint_class_tarski`,
   `fixpoint_class_adamek`, `fixpoint_class_custom_fixpoint`). Voir
   [articulation-hygiene §8.1.fixpoint-class-universal](./articulation-hygiene.md#fixpoint-class-universal).
2. **`SelfReferenceWitness`** — enregistrement `{operator, fixed_point,
   fixpoint_class}` empaquetant la paire opérateur + point fixe comme
   propriété déclarée de première classe.
3. **`ShapeDeclarations.self_reference: Maybe<SelfReferenceWitness>`** —
   empaquette le témoin aux côtés de `purpose` / `substrate` /
   `anchoring` / `e_sense`.
4. **AP-040 `SelfReferenceWithoutOperator`** — se déclenche lorsque le
   `Shape` du cog présente un motif d’auto-X (`self` dans
   `composes_with`, capacité ciblant le propre chemin du cog, étiquette
   personnalisée mentionnant `self`) alors que
   `declarations.self_reference` vaut `None`.
5. **`@kernel_discharge("kernel_arch_self_reference_check")`** — pont de
   décharge du noyau dans `core/architecture/anti_patterns.vr`.

La clôture opérationnalise le §16 en L4 (loi architecturale) plutôt
qu’uniquement en L2 : l’auto-référence légitime est une **propriété
déclarée typée**, et non seulement un protocole méthodologique ;
l’assertion auto-X nue est rejetée au moment du déploiement, et pas
seulement signalée par la discipline des relecteurs. Voir :

- l’[entrée `AP-040`](../anti-patterns/articulation.md#ap-040) pour le
  prédicat, la portée de détection et la recette de remédiation ;
- [Hygiène d’articulation §8](./articulation-hygiene.md#self-reference-spec)
  pour la discipline opérateur + point fixe et les exemples traités ;
- côté noyau : `verum_kernel::arch::{FixpointClass,
  SelfReferenceWitness}` et
  `verum_kernel::arch_anti_pattern::check_self_reference_without_operator` ;
- épingle inter-côtés : `pin_fixpoint_class_four_canonical` et
  `pin_self_reference_witness_format`.

La promotion du §16 de « différé en L2 » à « de première classe en L4 »
est consignée comme la **seconde** entrée de la chronique des
révisions architecturales (après que les sept défauts §20.5 de v0.3 →
v0.4 ont été intégrés dans la première entrée de chronique).

### Invariant ouvert 5 — Régénérabilité L5 sans prédicat explicite {#open-invariant-5}

Le §6.6 de la spécification mentionne la « régénérabilité » (corpus
restaurable à partir des primitives + règles d’inférence) comme une
propriété L5 porteuse. Notre porte d’audit `--bundle` agrège les
verdicts par cog, mais ne porte pas de prédicat sur la **régénérabilité
de l’ensemble du corpus**. **Résolution :** différée. La régénérabilité
est actuellement une aspiration documentaire dans la stdlib canonique de
Verum ; la convertir en prédicat exige de spécifier sans ambiguïté
l’ensemble des primitives + les règles d’inférence. Déposé sous la forme
`ArchitecturalDefect { kind: OtherDefect("regenerability predicate not yet operational"), proposed_resolution: L2Refinement }`
pour le prochain cycle de révision.

### Invariant ouvert 6 — Convention des scénarios au mode conditionnel {#finding-r6}

Le §21 de la spécification a été réécrit au mode conditionnel selon le
défaut 7 du §20.5 (« si un domaine X émerge, sa fermeture CVE exige Y »).
Notre implémentation n’impose pas ce registre sur la documentation côté
utilisateur ; un développeur rédigeant en prose « l’AGI X exigera la
fermeture CVE Y » enfreint la règle du mode conditionnel mais ne
déclenche aucun AP. **Résolution :** délibérée. La discipline du mode
conditionnel du §21 est une convention rédactionnelle pour la
spécification elle-même, non un prédicat architectural sur le code
utilisateur. L’opérationnaliser exigerait une analyse en langue
naturelle, ce que le pipeline d’audit ne fournit pas.

Ces six constats forment ensemble la **surface des invariants ouverts**
de l’architecture après révision. L’architecture est robuste pour la
finalité déclarée ; les constats documentent le travail résiduel que de
futures révisions pourront absorber. C’est la discipline de
l’**antifragilité sous la critique** : chaque audit, chaque analyse
d’attaque antagoniste, chaque revue externe vient alimenter la chronique
et renforce l’architecture au lieu de la supplanter. Un système de
connaissances mature maintient une chronique des attaques et des
réponses (codes versionnés pour les corpus juridiques, études de
réplication en science, post-mortems en génie logiciel, registres de
régression comportementale dans les modèles entraînés) — uniformément
une instance du même principe : **fixer l’historique des attaques
contre l’artefact et les réponses qui y ont été apportées**.

## 8. Références croisées {#8-cross-references}

Marqueurs de relation selon la convention introduite dans
[three-axes §5](./three-axes.md#5-cross-references) :

- *cadre :* [Vue d’ensemble de CVE](./overview.md) — loi architecturale
  CVE universelle (cette page en chronique l’évolution).
- *raffinement :* [Hygiène d’articulation](./articulation-hygiene.md) —
  discipline L6 de prohibition de registre qu’opérationnalise la bande
  CVE-AH.
- *opérationnalisation :* [Catalogue des anti-motifs — bande d’hygiène d’articulation CVE](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  — huit anti-motifs concrets implémentant les primitives porteuses de
  l’architecture (hygiène de citation, maturation d’hypothèse,
  interprétation dans un corpus mature, usurpation d’observateur, audit
  sans borne, substrat implicite, sur-extension d’ancrage,
  auto-référence sans opérateur+point fixe).
- *opérationnalisation :* [Modélisation antagoniste des menaces — AT-6..AT-10](../red-team.md#attack-vector-at-6-retracted-citation-laundering)
  — fermetures de vecteurs d’attaque contre les primitives CVE-AH.
- *épingle :* [Discipline d’épinglage inter-côtés](../cross-side-pin.md)
  — invariant qui maintient alignés la spécification, la surface Verum
  et l’implémentation du noyau.
