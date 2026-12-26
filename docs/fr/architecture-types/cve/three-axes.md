---
sidebar_position: 2
title: "CVE — trois axes (C / V / E)"
description: "Constructif, Vérifiable et Exécutable : les trois dimensions indépendantes dont les combinaisons engendrent la taxonomie canonique à sept symboles de CVE."
slug: "/fr/docs/architecture-types/cve/three-axes"
locale: "fr"
canonicalId: "architecture-types/cve/three-axes"
canonicalSha256: "511a058c73c26184"
---

# CVE — trois axes (C / V / E) {#cve-three-axes-c-v-e}

## Auto-application CVE du document {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "axis-by-axis specification of C, V, E with independence demonstration",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle` : `[D]` Définition (définit les trois axes ; il ne s’agit pas
d’un théorème à démontrer). La démonstration d’indépendance au §4 est `[T]`
Théorème (un témoin existe pour chaque cellule de la table de vérité).

Le cadre Constructif / Vérifiable / Exécutable repose entièrement
sur l’**indépendance** de ses trois axes. Si l’un quelconque des axes pouvait
être dérivé d’un autre, le cadre s’effondrerait en une grille
bidimensionnelle ; les sept statuts canoniques se réduiraient
corrélativement à quatre. L’indépendance n’est donc pas une question
esthétique — c’est la propriété structurelle qui rend le cadre porteur.

Cette page documente précisément chaque axe, donne des exemples sur
toute l’étendue présent / partiel / absent, et démontre l’indépendance
en exhibant des artefacts pour chaque combinaison significative.

## 1. Axe 1 — Constructif (C) {#1-axis-1-constructive-c}

Une affirmation est **constructive** lorsqu’il existe une procédure qui produit
un témoin — une valeur, un terme de preuve, un objet computationnel — que le
langage peut manipuler comme une entité de première classe.

### 1.1 Étendue de la constructivité {#1-1-range-of-constructiveness}

| Mode | Signification | Surface Verum |
|------|---------------|---------------|
| **Présent** | Constructeur réalisé ; témoin calculable. | `fn id<T>(x: T) -> T { x }` — l’identité polymorphe est un constructeur. |
| **Partiel** | Constructeur formulé ; le type du témoin existe mais aucun habitant n’est exhibé. | `type Halts is (Program);` (sans constructeur) |
| **Absent** | Aucun constructeur, même partiel ; l’affirmation est purement descriptive. | « Ce problème est difficile. » |

### 1.2 Pourquoi la constructivité importe {#1-2-why-constructiveness-matters}

Un théorème démontré par raisonnement par l’absurde classique sans exhiber de témoin
est *vrai* mais *non constructif*. Dans un contexte de vérification, cette
distinction a des conséquences concrètes :

- Une preuve constructive de `∃ x. P(x)` permet au programme d’*utiliser* le
  témoin — l’extraire, le livrer, l’exécuter.
- Une preuve non constructive indique au programme que le témoin existe,
  mais n’offre aucun moyen de l’obtenir.

La conception de `verum extract` et de l’extraction de programmes de Verum repose sur
la constructivité (`verum extract` émet actuellement des squelettes sources par cible
— `.vr`, `.ml`, `.lean`, `.v` — à partir des attributs `@extract` /
`@extract_witness` / `@extract_contract` plutôt que d’effectuer une extraction
complète de termes de preuve élaborés). Un `[T]` Théorème dont le contenu de
preuve est purement classique reste métathéorique plutôt que de se réduire en
code exécutable.

### 1.3 Constructivité et pertinence des preuves {#1-3-constructiveness-vs-proof-relevance}

La constructivité n’est *pas* identique à la discipline des propositions
comme types relative à la pertinence des preuves (*proof relevance*). Une
preuve propositionnellement pertinente peut rester classique (en utilisant
le tiers exclu en interne) ; une preuve constructive peut être
propositionnellement non pertinente (construite dans `Prop` plutôt que
dans `Set`/`Type`).

Verum maintient ces deux distinctions de manière indépendante :

- La constructivité vit sur l’axe C.
- La pertinence des preuves vit dans la discipline des niveaux d’univers
  (`Type` vs `Prop`).

Les deux axes interagissent au moment de l’extraction : les preuves
constructives + pertinentes s’extraient proprement ; les preuves non
constructives + non pertinentes ne s’extraient pas du tout. Consultez
[vérification → extraction de programmes](../../verification/program-extraction.md)
pour la matrice d’extraction complète.

## 2. Axe 2 — Vérifiable (V) {#2-axis-2-verifiable-v}

Une affirmation est **vérifiable** lorsqu’il existe une procédure effective — un
vérificateur de types, un noyau, un rejeu de certificat de preuve, une procédure
de décision — qui, étant donné un témoin candidat, décide s’il satisfait l’affirmation.

### 2.1 Étendue de la vérifiabilité {#2-1-range-of-verifiability}

| Mode | Signification | Surface Verum |
|------|---------------|---------------|
| **Présent** | Vérification algorithmique en temps borné. | `Int { self > 0 }` — le moteur de vérification automatisée décide des instances. |
| **Conditionnel** | Effective uniquement sous des hypothèses déclarées. | « Terminaison sur des entrées qui terminent » — vérification conditionnelle. |
| **Externe** | Vérification déléguée à une base externe de confiance. | `[P]` Postulat citant un théorème publié. |
| **Absent** | Aucune vérification, même partielle. | Une affirmation avancée sans procédure. |

### 2.2 La vérifiabilité est le substrat d’audit {#2-2-verifiability-is-the-audit-substrate}

La vérifiabilité importe parce que l’*audit* d’une affirmation dépend de la
capacité à réexécuter le vérificateur. Une affirmation constructive mais non
vérifiable est *utile* (le témoin existe) mais *non auditable* —
aucun tiers ne peut la confirmer sans redériver le témoin.

C’est pourquoi le statut `[T]` Théorème de Verum exige à la fois C et V :
le théorème doit être démontrable constructivement *et* la preuve doit
pouvoir être revérifiée par une procédure — typiquement le noyau de confiance
rejouant un certificat de preuve.

### 2.3 La hiérarchie des vérificateurs {#2-3-the-verifier-hierarchy}

L’échelle `VerifyStrategy` de Verum dans `core.architecture.types` (neuf
stratégies strictement ordonnées ; voir
[vérification → gradual-verification](../../verification/gradual-verification.md)
pour l’échelle complète de la grammaire `@verify(...)`) est précisément une
hiérarchie de V :

- `runtime` — la vérifiabilité signifie « l’assertion s’exécute à l’exécution » ;
  le V le plus faible.
- `static` — vérifications au niveau du flux de données ; niveau des types uniquement.
- `fast` — décharge automatisée bornée.
- `formal` — décharge automatisée complète ; le V typique pour le code livré.
- `proof` — preuve par tactiques vérifiée par le noyau.
- `thorough` / `reliable` / `certified` / `synthesize` —
  des V progressivement plus forts (`certified` ajoutant la matérialisation
  du certificat et sa revérification par le noyau).

Le *V le plus fort* d’une affirmation est la stratégie la plus forte qui l’admet.
Verum rapporte la stratégie la plus forte enregistrée pour chaque artefact —
une affirmation qui admet `formal` est enregistrée comme telle, et non
silencieusement rétrogradée vers `runtime`.

## 3. Axe 3 — Exécutable (E) {#3-axis-3-executable-e}

Une affirmation est **exécutable** lorsque le constructeur se réduit en code
machine exécutable — bytecode, natif, noyau GPU — sans perdre la
propriété que l’affirmation énonce.

### 3.0 Les trois sens de l’exécutabilité {#three-senses}

Dans l’usage courant, le terme « exécutable » recouvre plusieurs sens
opérationnellement distincts. Les confondre est une source fréquente de
jugements flous qui masquent l’état réel d’un artefact. L’axe CVE-E repose
sur **un seul** de ces sens et doit le distinguer de ses voisins. L’énumération
`ExecutabilitySense` de Verum
(`core.architecture.types.ExecutabilitySense`)
expose les trois ; l’épingle de sûreté
`executability_sense_canonical_unique`
(`core/architecture/types.vr`)
impose qu’exactement l’un d’entre eux (`StructuralReadiness`)
ancre CVE-E.

| Sens | Signification opérationnelle | Canonique pour CVE-E ? |
|------|------------------------------|------------------------|
| **`StructuralReadiness`** | L’artefact admet une représentation fonctionnelle déployable dans tout environnement de la classe déclarée. La disponibilité comme **propriété de l’artefact**, et non le fait d’une exécution présente. | Oui — C’EST LÀ le contenu de l’axe E. |
| **`CurrentExecution`** | L’artefact est, à cet instant précis, en cours d’exécution en production : le programme tourne en production, la loi s’applique au tribunal, le modèle sert des requêtes. | Plus fort ; caractérise la pleine maturité L0 (`[T]` Théorème au sens des [sept symboles](./seven-symbols.md)), mais n’est PAS l’axe E. |
| **`PostFactumChronicle`** | Historique accumulé des exécutions passées : journaux d’exécution, trace historique de l’artefact. | Matériau pour la chronique d’antifragilité (voir [aperçu §1.2 érosions](./overview.md#three-erosions) et [chronique des révisions architecturales](./architectural-revisions.md)), PAS l’axe E. |

**Confusions typiques.** *« L’artefact est exécutable parce qu’il
s’est exécuté autrefois »* (le troisième sens usurpe le premier) ; *« l’artefact
est exécutable parce qu’il tourne en ce moment même »* (le deuxième usurpe
le premier, bien qu’un fonctionnement actuel n’implique pas nécessairement une
disponibilité structurelle pour un nouveau déploiement) ; *« l’artefact est
exécutable parce qu’en principe il pourrait s’exécuter »* — sans confirmation
de la disponibilité structurelle — est une rhétorique vide de contenu.

L’audit CVE de l’axe E vérifie toujours le **premier** sens : à partir de
la description de l’artefact, il est possible de construire ou de
déployer une représentation fonctionnelle dans un environnement adapté
sans recourir à des ressources externes invérifiables. C’est là le sens de
« représentation fonctionnelle » dans la formulation canonique.

Cette canonicité est porteuse : un `[T]` Théorème requiert la
**disponibilité structurelle**, non « tourne actuellement » ni « a tourné
par le passé ». Citer une exécution passée comme preuve de E est le
point d’entrée typique de la collision de registres
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
— un audit qui affiche « exécutable » alors que l’artefact n’est pas redéployable.

L’assistant Verum `executability_sense_is_canonical_e` (reflétant la
méthode côté noyau `verum_kernel::arch::ExecutabilitySense::is_canonical_e`) confirme que,
parmi ses trois constructeurs, seul `StructuralReadiness` est canonique
pour E :

| Constructeur             | `is_canonical_e()` |
|--------------------------|:-----------------:|
| `StructuralReadiness`    | `true`            |
| `CurrentExecution`       | `false`           |
| `PostFactumChronicle`    | `false`           |

```verum
// Côté Verum — déclarer explicitement le sens lorsque cela importe
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.cog.build",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum build",
    declarations: ShapeDeclarations {
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.cog;
```

### 3.1 Étendue de l’exécutabilité {#3-1-range-of-executability}

| Mode | Signification | Surface Verum |
|------|---------------|---------------|
| **Présent** | Le constructeur s’extrait vers un artefact exécutable tournant à vitesse native (le seuil de parité). | Une fonction `@verify(formal)` avec `@extract(verum)`. |
| **Trivial** | L’exécutabilité n’est pas en jeu ; l’affirmation est une définition ou une frontière. | Déclaration `type X is …;`. |
| **Absent** | Le constructeur existe dans la métathéorie mais ne se réduit pas en code exécutable. | Nombreux théorèmes de mathématiques classiques dont les preuves utilisent l’axiome du choix (AC). |

### 3.2 L’exécutabilité ancre la vérification en production {#3-2-executability-lands-verification}

L’exécutabilité est ce qui fait *atterrir la vérification en production*. Un
certificat de preuve qui ne se réduit pas en code exécutable vit à jamais
dans le corpus de preuves mais n’affecte jamais le programme en cours
d’exécution. Verum privilégie activement les preuves positives sur C, V et E,
car ce sont celles qui sont livrées.

C’est aussi la raison pour laquelle le [pipeline d’extraction de
programmes](../../verification/program-extraction.md) de Verum est un
sous-système de première classe plutôt qu’une fonctionnalité annexe : l’extraction
est conçue pour rendre l’axe E opérationnel (`verum extract` émettant actuellement
des squelettes sources `.vr`, `.ml`, `.lean` et `.v` par cible à partir des attributs
`@extract`, tandis que l’abaissement complet des termes de preuve élaborés reste séparé).

### 3.3 Exécutabilité et efficacité {#3-3-executability-vs-efficiency}

L’exécutabilité est binaire (le programme s’exécute-t-il ? oui/non). L’efficacité
est orthogonale — un programme lent reste positif sur E. Verum suit
les performances comme une préoccupation distincte via les portes
[vérification → performances](../../verification/performance.md).

## 4. Démontrer l’indépendance {#4-demonstrating-the-independence}

L’indépendance des trois axes est démontrable en exhibant des
artefacts pour chaque combinaison pertinente.

| C | V | E | Glyphe | Exemple concret |
|---|---|---|--------|-----------------|
| présent | présent | présent | `[T]` Théorème | Une fonction `@verify(certified)` avec extraction. |
| présent | trivial | présent | `[D]` Définition | `type DatabaseUrl is Text { … };`. |
| cond. | cond. | cond. | `[C]` Conditionnel | Un résultat du noyau qui ne vaut que sur des hôtes POSIX. |
| présent | externe | présent | `[P]` Postulat | Borne inférieure de Joux 2009, citée mais non internalisée. |
| partiel | absent | absent | `[H]` Hypothèse | Une idée de conception non prouvée avec un attribut `@plan(...)`. |
| absent | absent | absent | `[I]` Interprétation | Ébauche en prose pure en attente de réalisation. |
| présent | présent | absent | (rare) | Preuve papier-crayon exposée dans le corpus sans extraction. |
| absent | présent | présent | (rare) | Une vérification calculable sans témoin — p. ex. une assertion à l’exécution. |
| présent | absent | présent | (rare) | Code qui s’exécute mais n’a pas de spécification — le classique « TODO : prouver plus tard ». |

Les lignes « (rare) » sont réelles mais peu fréquentes. Les sept glyphes
canoniques couvrent les combinaisons productives *courantes* ; des
combinaisons rares existent dans la nature mais migrent typiquement vers l’un
des sept statuts canoniques au cours de la vie du projet.

Le test simple d’indépendance : *exhiber deux artefacts qui
s’accordent sur deux axes et diffèrent sur le troisième.* Les trois axes
l’admettent, donc tous trois sont indépendants.

## 5. Références croisées {#5-cross-references}

Chaque référence croisée porte un **marqueur de relation** en italique :
*cadre* (l’énoncé canonique que cette page spécialise),
*spécialisation* (un cas plus spécifique du contenu de cette page),
*raffinement* (ajoute des détails sans changer la portée),
*instanciation* (application concrète du contenu de cette page),
*opérationnalisation* (mécanise le contenu de cette page), ou
*épingle* (test d’invariant inter-côtés).

- *cadre :* [Aperçu CVE](./overview.md) — la loi architecturale
  universelle CVE, incluant la
  [déclaration du substrat cognitif](./overview.md#substrate-disclosure)
  et la [limite d’ancrage formel](./overview.md#anchoring-disclosure).
- *spécialisation :* [Sept configurations](./seven-configurations.md)
  — table de vérité sur C/V/E produisant sept cellules productives.
- *spécialisation :* [Sept symboles canoniques](./seven-symbols.md)
  — taxonomie des glyphes issue des axes C/V/E.
- *raffinement :* [Sept couches](./seven-layers.md) — l’application
  en couches des mêmes trois axes.
- *raffinement :* [Hygiène d’articulation](./articulation-hygiene.md)
  — auto-application CVE-L6 + anti-patrons de la bande CVE-AH.
- *cadre :* [Chronique des révisions architecturales](./architectural-revisions.md)
  — chronique L4 qui gouverne l’évolution des axes eux-mêmes.
- *opérationnalisation :* [Primitive Lifecycle](../primitives/lifecycle.md)
  — la primitive ATS-V qui porte les sept glyphes.
- *opérationnalisation :* [Protocole d’audit](../audit-protocol.md)
  — terminaison via le `Purpose` déclaré
  (voir [aperçu §4.3](./overview.md#purpose-disclosure)).
