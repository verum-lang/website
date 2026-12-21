---
sidebar_position: 1
title: "CVE — Constructif / Vérifiable / Exécutable"
description: "Le cadre universel de correction que Verum applique à toute proposition : types, théorèmes, formes architecturales et preuves."
slug: "/fr/docs/architecture-types/cve"
locale: "fr"
canonicalId: "architecture-types/cve/overview"
canonicalSha256: "17b08082fb368598"
---

# CVE — Constructif / Vérifiable / Exécutable {#cve-constructive-verifiable-executable}

## Auto-application CVE du document {#document-cve-declarations}

Cette page est elle-même un artefact CVE-L0 soumis à la discipline
qu’elle documente. Conformément à la [§4.3 terminaison de l’audit](#purpose-disclosure),
la page déclare explicitement sa finalité et ses seuils afin que son
propre audit se termine :

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical statement of the CVE architectural law",
        k_min: CveThresholdK.FullWitness,        // every concept defined explicitly
        v_min: CveThresholdV.NamedCertification, // passes the website build and validation gates
        e_min: CveThresholdE.StructurallyReady,  // page is read-deployable on the website
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle` : `[P]` Postulat de la loi architecturale CVE
(cette page **énonce** la loi ; la loi est **appliquée** par les
pages en aval et opérationnalisée par la
[bande CVE-AH](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)).

CVE — **C**onstructif / **V**érifiable / **E**xécutable — est
le cadre universel de correction que Verum applique à toute
proposition que le système peut porter. Ce n’est pas une fonctionnalité
propre à Verum ; c’est une *méta-discipline* que le langage importe,
s’applique à lui-même récursivement et utilise pour exprimer la frontière
de confiance de chaque artefact sous une forme unique et lisible par machine.

L’intuition directrice est la suivante : toute assertion qui vaut la
peine d’être formulée mérite que l’on se pose trois questions à son sujet.

1. **Existe-t-il un constructeur ?** — existe-t-il une procédure qui
   produit une instance de ce qui est affirmé (un témoin, un terme
   de preuve, une valeur) ?
2. **Existe-t-il une vérification ?** — existe-t-il une procédure effective
   qui, étant donné un candidat, décide s’il s’agit réellement d’une instance ?
3. **S’exécute-t-il ?** — le constructeur se réduit-il à du code machine
   exécutable, ou demeure-t-il un artefact sur papier ?

Les trois questions forment des axes orthogonaux. Différentes combinaisons
produisent des statuts qualitativement distincts, saisis par les
[sept symboles CVE canoniques](./seven-symbols.md).

## 1. Pourquoi un cadre universel ? {#1-why-a-universal-frame}

Les équipes d’ingénierie emploient couramment une terminologie informelle —
« c’est un brouillon », « nous le vérifierons plus tard », « cela fonctionne
mais ce n’est pas prouvé », « c’est un bouchon » — sans correspondance précise
entre la prose et un statut vérifiable par machine. Le coût de ce relâchement
s’accumule :

- Une fonction « brouillon » peut être citée depuis du code de production
  sans que personne ne remarque la chaîne de dépendance.
- Un théorème « bouchon » peut fonder une assertion d’audit sans que
  personne ne réalise que l’audit se réduit à une référence circulaire.
- Un type « déprécié » peut être référencé depuis une frontière « vérifiée »
  sans produire de diagnostic évident — le vérificateur voit le type,
  ne voit pas la dépréciation, et valide l’assertion.

CVE élimine ce flou en attribuant à chaque artefact un statut canonique
unique issu d’un vocabulaire fini et exhaustif. Il n’existe ni « à peu près
vérifié » ni « presque un théorème ». Chaque artefact se trouve dans
exactement une configuration CVE, matérialisée par exactement un glyphe CVE,
et ce glyphe fait partie de l’interface observable extérieurement de l’artefact.

### 1.1 L’ingénierie des connaissances comme objet {#knowledge-engineering}

CVE s’adresse à une classe d’artefacts plus vaste que n’importe quelle
discipline isolée : théories et théorèmes mathématiques, modèles physiques
et prédictions, systèmes logiciels et spécifications, réseaux de neurones
et leur entraînement, actes juridiques et leur application, normes et
protocoles, cours et programmes d’enseignement, structures organisationnelles,
et **tout autre artefact dans lequel la connaissance est exprimée en vue
d’un usage**. La classe est ouverte : à mesure qu’émergent de nouvelles
disciplines — droit programmable, science vérifiable par machine,
écosystèmes d’agents autonomes, infrastructures de durabilité
civilisationnelle — chacune requiert la même discipline architecturale.
CVE est la loi architecturale universelle applicable à toutes.

### 1.2 Les trois érosions auxquelles un système de connaissances doit survivre {#three-erosions}

Tout système de connaissances au niveau CVE-L5 (niveau du corpus) dont la
finalité déclarée inclut une durée de vie supérieure à une génération subit
trois classes d’érosion. Le cadre CVE au niveau CVE-L4 défend simultanément
contre toutes les trois lorsqu’il est appliqué de CVE-L0 à CVE-L6 :

1. **Érosion lexicale.** Les termes dérivent dans leur sens. Ce qui se lit
   avec précision au moment de la rédaction devient ambigu, multivalent ou
   inapplicable des décennies plus tard. Cela touche les théorèmes
   mathématiques (changements de convention métamathématique), les actes
   juridiques (évolution de la doctrine juridique), les interfaces logicielles
   (incompatibilités de version) et les modèles scientifiques (changement de
   paradigme).

2. **Érosion instrumentale.** Les systèmes de vérification, les modèles de
   calcul, les instruments de mesure et les langages de programmation se
   succèdent. Une preuve dans un système, lorsque la chaîne d’outils change,
   exige une nouvelle dérivation. Un programme compilé pour un format exige
   un portage ; une mesure prise avec un instrument exige un réétalonnage
   sur la génération suivante. Un système de connaissances lié à des
   implémentations spécifiques diverge de son environnement d’exécution.

3. **Érosion de registre.** Sans critère explicite, la frontière entre
   assertion formelle, principe méthodologique, observation descriptive et
   geste rhétorique s’estompe. Le système de connaissances se remplit
   d’assertions dont le statut devient indiscernable : qu’est-ce qui est
   vérifiable, qu’est-ce qui est admis sur parole, qu’est-ce qui est
   exécutable, qu’est-ce qui relève d’un simple accompagnement rhétorique ?

La clôture tri-axiale de CVE — témoin constructif (protège contre les
assertions sans fondement), contrôle vérifiable (protège contre les
assertions opaques), représentation exécutable (protège contre les
assertions purement verbales) — met en échec ces trois érosions
simultanément. Tout corpus CVE-L5 construit de manière CVE-close survit
à des générations de changements d’outillage ; tout corpus CVE-L5 qui n’est
pas CVE-clos se dissout par érosion à un rythme proportionnel aux axes
manquants.

### 1.3 Le principe en une phrase {#cve-principle}

Tout artefact de connaissance $A$ — théorème, modèle théorique, programme,
loi, protocole, architecture de réseau de neurones, simulation, spécification,
programme éducatif, structure organisationnelle — doit satisfaire
simultanément trois axes :

1. **Constructivité (C).** $A$ dispose d’un témoin constructif explicite :
   un objet concret réalisant $A$, ou une procédure formelle qui produit un
   tel objet.
2. **Vérifiabilité (V).** $A$ dispose d’une vérification formelle de ses
   propriétés déclarées, exécutable mécaniquement — qu’il s’agisse d’une
   preuve dans un système de vérification, d’une batterie de tests avec une
   couverture déclarée, d’une conformité formelle à un contrat ou du passage
   par un protocole de certification stipulé.
3. **Exécutabilité (E).** $A$ dispose d’une représentation opérationnelle au
   sens d’une **disponibilité structurelle pour l’exécution** : un programme
   déployable dans un environnement approprié ; un foncteur agissant entre
   catégories ; un protocole déployable entre parties ; une instruction pour
   un exécuteur ; une loi dotée d’une procédure d’application ; un modèle
   entraîné prêt à recevoir des entrées ; un scénario de simulation. La
   disponibilité comme propriété de l’artefact, distincte du fait de
   l’exécution présente et de la chronique rétrospective d’exécutions
   passées — voir les [trois sens de E](./three-axes.md#three-senses).

La violation de l’un quelconque des axes **par rapport à la finalité
déclarée de l’artefact** (voir [terminaison de l’audit](#purpose-disclosure))
qualifie $A$ de défectueux et déclenche l’une des trois actions suivantes :
complément du composant manquant, déclassement du statut, suppression.
CVE est **architectural**, et non spécifique à un domaine particulier : il
n’est pas dérivé de l’intérieur d’un seul domaine, il est **choisi** comme
loi de construction. La justification est opérationnelle — appliqué de façon
cohérente, CVE protège tout système de connaissances contre les trois
érosions du §1.2, garantit la compatibilité avec l’évolution des chaînes
d’outils et soutient la pérennité.

CVE est **une** loi architecturale possible de l’ingénierie des
connaissances, non la seule concevable. D’autres tri-partitions sont
imaginables et peuvent être rationnelles selon d’autres objectifs.
L’avantage de CVE réside dans sa clôture opérationnelle sur trois axes
choisis de manière à couvrir le cycle complet, depuis la construction de
l’artefact jusqu’à son usage exécutable en passant par sa vérification.
Adopter CVE consiste à l’adopter pour ces propriétés, non comme un dogme.
Déclarer le substrat cognitif (voir §4.1 ci-dessous) fait partie de cette
honnêteté opérationnelle.

## 2. Les trois axes en détail {#2-the-three-axes-in-detail}

### 2.1 Constructif (C) {#2-1-constructive-c}

Une assertion est **constructive** lorsqu’il existe une procédure qui produit
une instance — une valeur, un terme de preuve, un témoin — que le système
peut manipuler comme un objet de première classe.

| Mode | Signification | Exemple |
|---|---|---|
| **Présent** | Un constructeur est réalisé dans le langage ; le témoin est calculable. | `fn id<T>(x: T) -> T { x }` — un constructeur pour l’identité polymorphe. |
| **Partiel** | Un constructeur est *formulé* mais non réalisé ; le type témoin existe mais aucun habitant n’est exhibé. | `type Halts is (Program);` déclaré sans producteur de témoin constructif. |
| **Absent** | Aucun constructeur, même partiel ; l’assertion est purement descriptive. | « X est un problème difficile. » |

La constructivité n’est pas binaire ; c’est l’affirmation que vous pouvez
*remettre à quelqu’un* une instance. Un théorème prouvé par réduction à
l’absurde classique sans construction de témoin est *moins* constructif
qu’un théorème prouvé en exhibant le témoin — même si les deux sont
également vrais.

### 2.2 Vérifiable (V) {#2-2-verifiable-v}

Une assertion est **vérifiable** lorsqu’il existe une procédure effective
(procédure de décision, vérificateur de types, re-vérificateur de noyau ou
rejeu de certificat de preuve) qui, étant donné un témoin candidat, décide
s’il satisfait l’assertion.

| Mode | Signification | Exemple |
|---|---|---|
| **Présent** | Le système porte une vérification algorithmique qui s’exécute en temps borné. | Type de raffinement `Int { self > 0 }` — le moteur de vérification formelle décide des instances. |
| **Conditionnel** | La vérification n’est effective que sous des hypothèses énoncées. | « Terminaison sur les entrées qui terminent » — vérifiable uniquement si la terminaison est donnée. |
| **Absent** | Aucune vérification, même partielle ; l’assertion est posée sans procédure. | Un Postulat `[P]` cité depuis un corpus externe (V interne absent, délégué en externe). |

La vérifiabilité est le *substrat d’audit*. Une assertion qui est constructive
mais non vérifiable peut encore être utile (le témoin existe), mais aucun
tiers ne peut la confirmer sans re-dériver le témoin depuis le début.

### 2.3 Exécutable (E) {#2-3-executable-e}

Une assertion est **exécutable** lorsque le constructeur se réduit à du
code exécutable sur une machine cible — bytecode, natif, noyau GPU — sans
perdre la propriété que l’assertion affirme.

| Mode | Signification | Exemple |
|---|---|---|
| **Présent** | Le constructeur s’extrait en un programme exécutable ou un binaire à vitesse native (le seuil de parité). | Une fonction `@verify(formal)` avec `@extract(verum)`. |
| **Trivial** | L’exécutabilité n’est pas en jeu ; l’assertion est une définition ou un marqueur de frontière. | Une déclaration `type X is …;`. |
| **Absent** | Le constructeur existe dans la métathéorie mais ne se réduit pas à du code exécutable. | De nombreux théorèmes de mathématiques classiques dont les preuves utilisent l’axiome du choix (AC). |

L’exécutabilité est ce qui permet à la vérification d’*atterrir* en
production. Verum privilégie résolument les preuves positives en C, V et E
parce que ce sont elles qui livrent du code ; le raisonnement purement
classique est autorisé, mais signalé.

## 3. L’orthogonalité des trois axes {#3-the-orthogonality-of-the-three-axes}

Les trois axes sont *indépendants*. Chaque combinaison de présent / absent
sur les trois axes constitue un statut porteur de sens, et les
[sept symboles CVE canoniques](./seven-symbols.md) couvrent exactement les
combinaisons qui apparaissent en pratique. Quelques cases illustratives :

| C | V | E | Glyphe | Nom du statut |
|---|---|---|---|---|
| présent | présent | présent | `[T]` | **Theorem** — clôture complète ; l’assertion la plus forte que Verum puisse formuler. |
| présent | trivial | présent | `[D]` | **Definition** — une frontière posée par décret ; rien à prouver. |
| cond. | cond. | cond. | `[C]` | **Conditional** — prouvé sous les hypothèses listées. |
| présent | ext. | présent | `[P]` | **Postulate** — accepté via une citation externe. |
| partiel | absent | absent | `[H]` | **Hypothesis** — spéculatif, assorti d’un plan de maturation. |
| absent | absent | absent | `[I]` | **Interpretation** — purement descriptif ; statut transitoire. |
| n/a | n/a | n/a | `[✗]` | **Retracted** — retiré, conservé pour archive. |

Le tableau complet avec l’interprétation de chaque case se trouve dans
[Sept configurations](./seven-configurations.md).

## 4. CVE s’applique récursivement — à lui-même {#4-cve-applies-recursively-to-itself}

CVE est *auto-applicable*. Le cadre CVE est lui-même une proposition à
laquelle le cadre pose les trois mêmes questions :

- Le cadre est-il **constructif** ? Oui — les sept symboles sont réalisés
  comme variantes d’un type Verum `type Lifecycle is …` ; la table de
  configurations est réalisée par `seven_configurations_closure_witness`.
- Le cadre est-il **vérifiable** ? Oui — le manifeste côté noyau des
  symboles CVE et les tests d’épinglage inter-côtés vérifient la parité
  des variantes vis-à-vis de la surface source Verum.
- Le cadre est-il **exécutable** ? Oui — chaque porte d’audit qui consomme
  des statuts CVE est une sous-commande exécutable de `verum audit`.

Cette récursion n’est pas décorative. C’est la discipline d’**hygiène
d’articulation L6** : un cadre incapable de s’articuler lui-même dans son
propre vocabulaire est, par construction, plus faible que les artefacts
qu’il prétend classifier. CVE résiste à l’auto-application.

### 4.1 Déclaration du substrat cognitif {#substrate-disclosure}

CVE opère selon un mode cognitif spécifique — le substrat
**analytique-décompositionnel**. La décomposition CVE repose sur une façon
concrète de lire un artefact de connaissance : l’unité de $A$ est
décomposée en trois projections discernables (C, V, E), et sa maturité se
lit comme la satisfaction simultanée des trois. Les opérations consistent
à : différencier les projections, vérifier chacune séparément, assembler le
verdict. Tel est le substrat cognitif de travail du principe.

Le mode analytique-décompositionnel n’est **pas la seule** manière de
travailler avec des artefacts de connaissance. D’autres substrats existent :
les modes **holistiques-relationnels** évaluent un artefact comme un nœud
non décomposable dans un réseau de relations (par ex., vitalité d’un
ensemble artisanal, maturité d’un réseau professionnel, pérennité d’une
tradition par reproduction multigénérationnelle) ; les modes **centrés sur
l’action** traitent l’action elle-même comme l’artefact (maîtrise d’un art,
disciplines d’exécution) ; les modes **transmetteurs de tradition** situent
l’identité dans la reproduction multigénérationnelle.

L’hygiène opérationnelle exige que le cadre **connaisse son propre mode**
et ne se fasse pas passer pour un appareil universellement neutre. CVE
n’absorbe pas ces substrats ; il affirme seulement que sa décomposition est
opérationnellement féconde et applicable à **tout artefact admettant une
articulation explicite**. Les artefacts qui existent sur un mode de
non-articulabilité de principe (l’expérience vivante d’un maître, un style
idiosyncrasique, un sens aigu de la situation) ne sont pas couverts par
l’audit CVE — c’est une limite explicite d’applicabilité, la
[distinction zone CVE vs hors-zone CVE](#cve-zone).

Les substrats alternatifs restent compatibles avec CVE moyennant un bornage
explicite : là où leurs objets recoupent le contour articulable, CVE
s’applique ; au-delà, ce sont leurs propres critères de maturité qui
gouvernent. Compatibilité, et non concession.

| Substrat | Mode opérationnel | Quand la zone CVE s’applique |
|---|---|---|
| **`AnalyticDecompositional`** | L’artefact se décompose en projections K/V/E, chacune évaluée séparément, puis le verdict est assemblé. | Par défaut pour `@arch_module(...)` ; le substrat CVE canonique. |
| **`HolisticRelational`** | L’artefact est évalué comme un nœud non décomposable dans un réseau de relations. | Tradition vivante, maturité d’un réseau professionnel, ensemble historique — CVE ne saisit que le *contour articulable transmissible*. |
| **`ActionCentric`** | L’action EST l’artefact (maîtrise artisanale, disciplines d’interprétation). | CVE saisit le protocole + les marqueurs mesurables ; la maîtrise non articulable demeure hors de la zone CVE. |
| **`TraditionTransmitting`** | L’identité de l’artefact réside dans la reproduction multigénérationnelle. | CVE saisit les invariants articulables de la lignée de transmission. |

L’énumération `CognitiveSubstrate` côté Verum
(`core/architecture/types.vr::CognitiveSubstrate`) expose les quatre modes.
Dans les cogs `[T]` en mode strict, l’omission d’une déclaration explicite
de substrat déclenche
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) :
opérationnellement indiscernable d’une prétention vide à l’universalité.

#### Zone CVE vs hors-zone CVE {#cve-zone}

CVE saisit le **contour articulable transmissible** de chaque artefact —
la part qui survit au changement d’exécutant sans perte d’identité. Il existe
des aspects de la maîtrise qui ne sont pas transmissibles par instruction et
ne naissent que du travail individuel : l’esthétique d’un artisan, une
solution originale dans une situation inédite, une main reconnaissable. Ce
ne sont **ni** une enveloppe extérieure autour d’un noyau formalisable, **ni**
une essence extra-formelle de la pratique — ce sont un **objet distinct**
avec lequel CVE ne travaille pas par construction, tout comme avec n’importe
quel phénomène irrégulièrement individuel. Leur présence est légitime ; ils
ne relèvent simplement pas de la zone CVE du contour transmissible et ne
sont pas soumis à l’audit CVE. Une pratique mature **sait clairement** ce
qui en elle est transmis (zone CVE) et ce qui naît du travail individuel du
maître (hors-zone CVE), et ne confond pas les registres.

La critique CVE des modes *naïfs* centrés sur l’action ou sur la tradition
vise des violations de registre L6 non traitées : les appels à « l’intuition
individuelle du maître », à « l’expérience intransmissible », aux « qualités
accessibles aux seuls initiés » — ceux-ci violent l’axe C (aucune procédure
transmissible) et l’axe V (aucun critère vérifiable). Une pratique centrée
sur l’action arrivée à maturité élimine ces appels grâce à des protocoles
explicites, des marqueurs mesurables et des procédures de certification.
Cela ne rend pas la pratique moins « profonde » — cela la rend
**vérifiablement transmissible**.

### 4.2 Limite d’ancrage formel {#anchoring-disclosure}

> **Déclarations de section.** `FormalAnchoring` :
> `CurryHowardLawvere` — cette section EST la formulation canonique
> de l’ancrage CHL. `Substrate` :
> `AnalyticDecompositional`. `Lifecycle` : `[D]` Definition (l’ancrage CHL
> est défini ici ; ce n’est pas un théorème à prouver).

Dans la tradition des fondements mathématiques, la clôture tri-axiale CVE
possède un **ancrage formel** développé — la triade
**Curry-Howard-Lawvere** (CHL) :

| Axe CVE | Registre | Correspondance formelle |
|---|---|---|
| **C** — Constructivité | théorie des types | programmes comme termes (interprétation BHK : une proposition est un type, une preuve est un terme) |
| **V** — Vérifiabilité | logique formelle | propositions comme types (Curry-Howard) |
| **E** — Exécutabilité | théorie des catégories | foncteurs comme transformations (sémantique catégorielle de Lawvere) |

**Correspondance de Curry-Howard** (CVE-L4) : il existe une bijection
$\Phi : \mathrm{Proof}(P) \xrightarrow{\sim} \mathrm{Term}(P)$ entre les
preuves en déduction naturelle de la proposition $P$ et les termes de type
$P$ dans le lambda-calcul simplement typé, et de même pour des théories des
types plus riches. Dans les systèmes à types dépendants (Idris, Lean 4,
Agda, Coq), la correspondance est opérationnelle : la vérification de types
implémente la vérification formelle via cette bijection.

**Sémantique catégorielle de Lawvere** (CVE-L4) : pour chaque système logique
$\mathcal{L}$, il existe une catégorie $\mathsf{Syn}(\mathcal{L})$ dans
laquelle la dérivabilité $\Gamma \vdash \varphi$ correspond à l’existence
de morphismes $\Gamma \to \varphi$. Un foncteur
$F : \mathsf{Syn}(\mathcal{L}_1) \to \mathsf{Syn}(\mathcal{L}_2)$
transporte canoniquement les dérivations d’un système à l’autre.

**Fondements univalents (Voevodsky)** (CVE-L4) : en théorie des types
homotopique, l’axiome d’univalence $(A \simeq B) \simeq (A = B)$ identifie
les types équivalents aux types égaux. Sous cette identification,
propositions, preuves et programmes deviennent trois projections d’un même
objet ; la compatibilité structurelle des trois registres CVE est garantie
par l’univalence.

CHL est l’ancrage **éponyme et le plus développé**. Ce n’est **pas** le
seul valide. D’autres domaines possèdent leurs propres tri-registres à
divers stades de formalisation. L’énumération Verum `FormalAnchoring` le
rend explicite :

| Ancrage | Tri-registre | Stade de formalisation |
|---|---|---|
| **`CurryHowardLawvere`** | logique ↔ types ↔ catégories | Le plus développé ; canonique pour les mathématiques / le génie logiciel |
| **`AutomataTheory`** | grammaires ↔ automates ↔ langages | Mature, formalisable |
| **`ControlTheory`** | équations d’état ↔ fonctions de transfert ↔ réalisations | Mature dans les cadres classiques |
| **`DistributedProtocols`** | spécifications ↔ modèles d’exécution ↔ traces observables | Recherche active |
| **`FunctionalSystems`** | synthèse afférente ↔ programme d’action ↔ accepteur de résultat | Biologie comportementale, physiologie cognitive |
| **`InstitutionalDesign`** | structure normative ↔ procédure de décision ↔ pratiques stabilisées | Institutions sociales |
| **`CustomAnchoring(name)`** | enregistré par l’utilisateur | Catalogue ouvert |

CHL est l’éponyme, **pas** le seul ancrage valide. CVE s’applique selon
deux régimes : **CVE méthodologique** (avant l’ancrage formel dans un
domaine) et **CVE formellement ancré** (après). Un cog Theorem `[T]`
sous un fondement non-CHL (`CustomFoundation`) sans déclaration
`FormalAnchoring` (`core/architecture/types.vr::FormalAnchoring`)
déclenche [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
(`Error` en mode strict, `Warning` sinon ; prédicat
`check_anchoring_overextension` dans
`crates/verum_kernel/src/arch_anti_pattern.rs`) :
l’artefact hérite silencieusement d’une sémantique CHL qu’il ne satisfait pas.

L’ancrage formel n’affirme **pas** que CVE ne s’applique que là où CHL est
directement dérivable. Le principe CVE s’applique **avant** et **après**
l’établissement d’un ancrage formel complet dans un domaine. *Avant* —
comme discipline méthodologique dotée de critères C/V/E propres au domaine.
*Après* — comme théorème formel sur la clôture triple, avec des garanties
d’invariance vis-à-vis de la chaîne d’outils analogues à l’invariance de
Yoneda en mathématiques catégorielles. Distinguer les deux régimes est
essentiel : le paradigme CHL ne doit pas être extrapolé à des domaines dans
lesquels la formalisation correspondante n’a pas encore été construite.

### 4.3 Terminaison de l’audit via la finalité déclarée {#purpose-disclosure}

Un audit CVE naïf ne comporte pas de critère de terminaison intégré : chaque
inspection pourrait révéler un raffinement, et l’audit dérive vers un
polissage sans fin. La règle de décision (compléter / déclasser /
supprimer ; voir [seven-configurations §10](./seven-configurations.md#deciding-rule))
répond à la question *que faire d’un artefact défectueux*, mais pas à
*quand l’audit est-il terminé*. Sans critère de terminaison explicite,
l’audit boucle indéfiniment — chaque inspection trouve un raffinement,
l’artefact « s’améliore » sans jamais se clore comme mature, et les
ressources d’audit se consument en polissage perpétuel. C’est une forme de
dégénérescence silencieuse : l’audit semble fonctionner, mais il ne se
termine jamais.

L’audit se clôt relativement à la **finalité déclarée** de chaque
artefact : le rôle pour lequel il est construit, avec des seuils explicites
sur chacun des trois axes. La déclaration est fixée **avant** que le
travail ne commence :

- quel **niveau de l’axe C** suffit (témoin constructif complet / schéma
  de construction avec paramètres typés / implémentation de référence dans
  un domaine borné) ;
- quelle **profondeur de l’axe V** est requise (vérification formelle
  complète / vérification de types plus batterie de tests à couverture
  déclarée / obtention d’une certification nommée) ;
- quelle **forme de l’axe E** doit être atteinte (disponibilité structurelle
  pour le déploiement dans tout environnement de la classe déclarée /
  disponibilité dans un environnement spécifique / représentation
  fonctorielle dans une catégorie).

L’enregistrement `Purpose` et les énumérations de seuils côté Verum
(`CveThresholdK`, `CveThresholdV`, `CveThresholdE`) dans
`core/architecture/types.vr` (reflétés dans
`crates/verum_kernel/src/arch.rs`) énumèrent les niveaux par axe :

```verum
public type Purpose is {
    role: Text,
    k_min: CveThresholdK,  // FullWitness | TypedSchema | ReferenceImplBounded
    v_min: CveThresholdV,  // FullFormalProof | TypecheckPlusTests | NamedCertification
    e_min: CveThresholdE,  // StructurallyReady | DeployedInOneEnv | FunctorialOnly
};
```

Lorsque la configuration atteint les seuils, l’audit se clôt — **aucune
action supplémentaire n’est entreprise**, l’artefact est sain pour son rôle
déclaré. Sans finalité déclarée,
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
(prédicat `check_boundless_audit` dans
`crates/verum_kernel/src/arch_anti_pattern.rs`)
se déclenche au niveau de sévérité `Error` sur tout cog `strict: true` :
l’audit devient une critique perpétuelle plutôt qu’une procédure qui termine.

La terminaison par la finalité déclarée n’est pas un relâchement de la
rigueur — c’est la distinction porteuse entre un **audit orienté vers un
but** et un **polissage infini** qui, pour les systèmes Turing-complets, est
interdit par le théorème de Rice et, pour les modèles entraînés, est
interdit par l’opacité naturelle des poids en haute dimension.

#### Quatre fonctions de chaque cycle d’audit {#four-functions-of-every-audit-round}

Chaque cycle d’audit complet exécute quatre fonctions opérationnellement
distinctes :

1. **Différencier** — déterminer sur quel axe l’artefact est clos et sur
   lequel il ne l’est pas.
2. **Orienter vers l’objectif** — comparer la configuration observée aux
   seuils déclarés.
3. **Traduire** — convertir les défauts observés en l’une des trois actions
   de décision :
   [compléter, déclasser, supprimer](./seven-configurations.md#deciding-rule).
4. **Terminer** — émettre « audit terminé » ou « un autre cycle est
   nécessaire » d’après la comparaison.

Les trois premières opèrent à chaque cycle ; la quatrième détermine s’il
existe un cycle suivant. Sans fonction de terminaison explicite, les trois
premières tournent à vide. Un audit CVE qui n’aboutit pas à « terminé » ou
à « incomplet, l’action suivante est requise » n’est pas un audit, mais une
**critique perpétuelle**.

#### La quatrième résolution — préserver sans modification {#the-fourth-resolution-preserve-unchanged}

La règle de décision (reflétée dans
[seven-configurations](./seven-configurations.md#deciding-rule))
applique les trois actions lorsque la configuration **n’atteint pas** les
seuils déclarés. Lorsque la configuration **les atteint**, aucune des trois
actions ne s’applique : l’artefact est préservé dans sa forme actuelle, et
l’audit se clôt. Cette quatrième résolution — **préservation sans
modification** — est l’issue normale d’un audit réussi ; elle ne figure pas
comme action distincte car elle est la *non-application* des trois autres,
et non une quatrième alternative.

### 4.4 Stabilité face à l’évolution des outils {#tool-stability}

CVE survit à des générations de changements d’outillage grâce à trois
garde-fous qui se recouvrent :

1. **Invariance d’outil par axe.**
   - **L’axe C** n’est lié à aucun paradigme constructif particulier. BHK,
     la théorie des types de Martin-Löf, la théorie des types cubiques,
     tout paradigme constructif futur — tous satisfont l’exigence d’un
     témoin constructif explicite.
   - **L’axe V** n’est lié à aucun système de vérification particulier.
     Lean, Coq, Agda, Isabelle, les cadres de test, les procédures de
     certification ou leurs successeurs assurent tous une vérifiabilité
     mécanique.
   - **L’axe E** n’est lié à aucun modèle de calcul particulier. Machine de
     Turing, lambda-calcul, programmes structurés monadiquement, calcul
     homotopique, architectures neuronales, protocoles déployables, lois —
     chacun fournit une représentation exécutable dans son domaine.

   Lorsque la chaîne d’outils change, CVE **se ré-ancre** sur les nouveaux
   instruments. Le principe architectural n’est lié à aucune implémentation
   spécifique.

2. **Invariance de Yoneda des définitions universelles.** Les concepts
   définis par des propriétés universelles se transportent canoniquement
   entre catégories — c’est le deuxième garde-fou. Renommer l’appareil
   catégoriel ne fait pas perdre le sens des caractérisations universelles.

3. **Méta-assurance de stratification.** Au niveau CVE-L1 (méta-langage),
   tout espace de systèmes formels suffisamment riche pour coder
   l’arithmétique récursive primitive se stratifie par force de
   formalisation : systèmes effectifs, fondements de complétude
   suffisante, classifieurs, classifieurs maximaux, une classe absolue
   hypothétique. Les théorèmes d’impossibilité existants (Gödel, Tarski,
   Lawvere et leurs généralisations) montrent que la classe absolue
   supérieure est vide. Cette invariance de strate survit aux changements
   de formalismes concrets — seul le système à l’intérieur d’une strate
   change.

L’effet composite des trois garde-fous est qu’un corpus construit de
manière CVE-close survit à des générations d’évolution des chaînes d’outils
sans perte de contenu. Un corpus qui **n’est pas** construit de manière
CVE-close ne survit pas à l’évolution instrumentale ; un corpus construit
de manière CVE-close y survit. C’est la raison déterminante de choisir CVE
comme principe architectural.

## 5. CVE et les sept couches {#5-cve-and-the-seven-layers}

CVE est stratifié en couches. Les trois mêmes questions appellent des
réponses différentes lorsqu’elles sont posées au niveau *objet*, au niveau
*méta* ou au niveau *méta-méta*. Verum utilise une stratification à sept
couches :

| Couche | Sujet | Exemple de question |
|---|---|---|
| **L0** | L’objet — code, valeur, énoncé de théorème | « `add(2, 3) = 5` est-il C-V-E ? » |
| **L1** | La preuve — le terme de preuve ou le certificat | « La preuve de `add(2, 3) = 5` est-elle C-V-E ? » |
| **L2** | La méthode de preuve — la tactique / stratégie / moteur de vérification | « La *tactique* utilisée est-elle C-V-E ? » |
| **L3** | Le fondement de la méthode de preuve — la métathéorie | « ZFC + 2-inacc est-il C-V-E ? » |
| **L4** | La forme architecturale portant la preuve | « Le `Shape` du cog est-il C-V-E ? » |
| **L5** | La communication de la preuve à un lecteur | « Le rapport d’audit est-il C-V-E ? » |
| **L6** | Le cadre lui-même — CVE appliqué à CVE | « CVE est-il C-V-E ? » |

Chaque porte d’audit cible une couche spécifique, et
`verum audit --bundle` enregistre les résultats d’exécution courants des
portes sous un nouvel identifiant d’exécution (`l4_load_bearing: false`,
`proof_status: "no_bound_proof_evidence"`). Décharger une obligation à une
couche donnée exige les preuves exactes de cette couche plutôt que de les
inférer d’un résumé de bundle.

L’exposé complet se trouve dans [Sept couches](./seven-layers.md). Une
discussion complémentaire sur les **interdictions de registre L6** — les
pièges antiphilosophiques spécifiques que L6 proscrit — figure dans
[Hygiène d’articulation](./articulation-hygiene.md).

## 6. Pourquoi cela compte en revue de code {#6-why-this-matters-in-code-review}

Supposons que vous relisiez une PR. La PR ajoute une fonction qui appelle
un module marqué `Lifecycle.Hypothesis(ConfidenceLevel.High)`. Le relecteur
pose trois questions CVE :

- C : l’hypothèse dispose-t-elle d’un constructeur ? — en général non, c’est
  ce qui en fait une hypothèse.
- V : existe-t-il une vérification ? — en général non.
- E : s’exécute-t-elle ? — en général non.

La PR cite donc `[H]` depuis un contexte dont le type de fonction affirme
qu’il est au moins `[C]`. Le contrôle
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
d’ATS-V reconnaît ce motif statiquement et rejette la compilation. Le
relecteur n’a pas besoin de *se souvenir* que `Hypothesis` est inférieur à
`Conditional` dans l’ordre partiel du cycle de vie ; la phase architecturale
s’en charge automatiquement.

C’est le bénéfice pratique de CVE : toute question de revue de code qui
exigeait auparavant un savoir tribal devient un diagnostic RFC stable doté
d’un nom canonique unique.

## 7. CVE n’est pas spécifique à Verum {#7-cve-is-not-verum-specific}

Les trois axes C / V / E constituent une *méta-discipline*. Ils s’appliquent
à :

- **Mathématiques** — une preuve constructive d’un théorème classique est
  C-positive ; une preuve d’existence non constructive est C-absente.
- **Génie logiciel** — un commentaire « TODO » est C-absent / V-absent /
  E-absent (`[I]` canonique) ; un test par propriétés qui réussit sur
  1000 entrées aléatoires est C-partiel / V-partiel / E-positif.
- **Documentation** — un postulat accepté appuyé sur une citation externe
  est C-présent / V-externe / E-présent (`[P]` canonique).
- **Conception architecturale** — un diagramme dessiné à la main est
  C-partiel / V-absent / E-absent ; une annotation `Shape` d’ATS-V est
  C-positive / V-positive (le vérificateur architectural est la procédure de
  décision) / E-triviale (les définitions ne s’exécutent pas).

L’apport de Verum n’est pas le cadre — le cadre est plus ancien que
Verum — mais la *mécanisation* du cadre : le statut CVE de chaque artefact
est calculé par le compilateur, exposé par l’outillage et porteur dans
les vérifications architecturales.

### 7.1 Limite de lignée {#lineage-boundary}

Le CVE de Verum hérite de cinq lignées formelles issues de la **tradition
mathématico-ingénierique occidentale** des fondements et de la conception
de systèmes — la lignée dans laquelle CHL (voir §4.2 ci-dessus) est le plus
développé et où les disciplines d’ingénierie atteignent le niveau de normes
internationales dotées d’une conception contractuelle explicite.

| Lignée | Axe couvert | Contribution |
|---|---|---|
| **Programme de Hilbert** | V | exigeait la vérifiabilité complète des mathématiques par réduction à un ensemble fini de règles formelles ; mis en échec par l’incomplétude de Gödel, mais l’apport méthodologique — la vérification explicite — est devenu la norme de tout système formel mature |
| **Constructivisme de Brouwer–Bishop** | C | exigeait des témoins constructifs pour toute assertion existentielle ; CVE hérite de la primauté du témoin constructif sans l’exiger exclusivement (les étapes classiques sont admissibles sous marquage explicite du statut) |
| **Correspondance de Curry–Howard** | C ↔ V | premier exemple systématique de clôture bi-axiale ; fondement des systèmes à types dépendants (Idris, Lean 4, Agda) |
| **Sémantique catégorielle de Lawvere** | V ↔ E | deuxième pont : chaque système logique possède une sémantique catégorielle ; usage systématique de l’appareil catégoriel pour la représentation exécutable |
| **Fondements univalents (Voevodsky)** | C ↔ V ↔ E | première clôture tri-axiale systématique en théorie des types homotopique ; l’axiome d’univalence garantit la compatibilité structurelle des trois registres dans le contexte univalent |

CVE hérite également de programmes d’ingénierie : **Hoare** (sémantique
formelle des programmes, contrats, invariants — C et V dans le logiciel) ;
**le langage de motifs d’Alexander** (réalisation proto-formelle des trois
axes en architecture) ; **l’ingénierie système** (ISO/IEC/IEEE 15288, modèle
en V, conception par contrats — trois axes au niveau des grands systèmes) ;
**les preuves de sécurité cryptographique** (modèle d’adversaire, preuve
formelle, audit d’implémentation — trois axes en cryptographie). CVE est la
généralisation systématique de tous ces programmes — une loi héritant des
meilleures pratiques des disciplines formelles et d’ingénierie, non une
doctrine ni une posture philosophique.

Le choix de la lignée mathématico-ingénierique occidentale n’est **pas
neutre** : c’est la lignée dans laquelle CHL s’est cristallisé sous sa forme
moderne et où les disciplines d’ingénierie ont atteint le niveau de normes
internationales dotées d’une conception contractuelle explicite. Ce constat
de lignée est une *constatation de l’état actuel de maturité formelle*, et
non une préférence.

Des traditions parallèles de travail rigoureux sur la connaissance existent
dans d’autres contextes culturels et formels et demeurent des pistes
ouvertes :

- **Logique indienne classique (Nyāya)** — théorie formelle de l’inférence
  via une syllogistique à cinq membres, typologie systématique des erreurs
  de raisonnement, les *pramāṇas* (critères de connaissance valide).
- **Méthodologie islamique médiévale (kalām, uṣūl al-fiqh)** — travail
  systématique sur les fondements, hiérarchie des sources, procédure
  formalisée de conciliation des précédents ; taxonomie mature des statuts
  faisant écho au schéma à sept symboles.
- **Codification chinoise du droit** — codes systémiques Tang/Song/Ming/Qing
  dotés d’une procédure d’application explicite, d’une discipline des
  précédents et de protocoles méta-administratifs intégrés.
- **Analyse conceptuelle bouddhiste** — tétralemme mādhyamika comme
  procédure de réfutation formelle, taxonomie des dharmas de l’abhidharma,
  épistémologie de Dignāga–Dharmakīrti.
- **Syllogistique antique et hellénistique** — logique péripatéticienne /
  stoïcienne transmise par les commentateurs arabes et latins ; partiellement
  absorbée dans la lignée occidentale et partiellement préservée comme
  lignée parallèle.

Ces traditions ne sont **pas** citées comme ancrages fondationnels parce
que leurs correspondances formelles avec les axes K/V/E nécessitent un
travail systématique indépendant qui n’est pas encore achevé dans cette
documentation. Établir de telles correspondances constitue une direction de
recherche ouverte ; CVE ne revendique aucune unicité occidentale, et des
ancrages parallèles (conformément au §4.2) sont les bienvenus à mesure que
leur formalisation mûrit.

## 8. Comment lire une base de code classifiée CVE {#8-how-to-read-a-cve-classified-codebase}

Chaque cog Verum déclare son `Shape.lifecycle` comme l’un des
[sept glyphes canoniques](./seven-symbols.md). Un coup d’œil à
`@arch_module(lifecycle: …)` vous indique le statut CVE du cog à une seule
couche (L4 — la forme architecturale). Pour obtenir le tableau complet à
sept couches, inspectez chaque obligation et ses preuves. La commande
`verum audit --bundle` exécute les portes configurées et enregistre les
résultats d’exécution courants. Elle n’établit pas de preuve à sept
couches : `l4_load_bearing` vaut `false`, et les anciens fichiers par porte
ne sont pas importés comme preuves liées. Voir le
[protocole d’audit](../audit-protocol.md) et le
[rejeu natif](../../tooling/native-proof-replay.md).

## 9. CVE en trois phrases {#9-cve-in-three-sentences}

Si cette page est trop longue, voici l’essentiel :

> Une assertion est réelle dans la mesure où elle est **constructive**
> (quelqu’un peut produire un témoin), **vérifiable** (une procédure décide
> du témoin) et **exécutable** (le témoin se réduit à du code exécutable).
> Chaque artefact Verum porte l’un des sept statuts CVE canoniques, exposé
> sous forme de glyphe et imposé à travers les vérifications architecturales.
> Le cadre CVE s’applique récursivement à lui-même — il survit à sa propre
> classification, ce qui est la propriété qui le rend apte à servir de
> fondement plutôt que de simple convention.

Pour les mécanismes techniques, voir
[trois axes](./three-axes.md), [sept configurations](./seven-configurations.md),
[sept symboles](./seven-symbols.md), [sept couches](./seven-layers.md),
[hygiène d’articulation](./articulation-hygiene.md). Pour la façon dont CVE
s’articule avec la primitive `Lifecycle` d’ATS-V, voir
[primitives/lifecycle](../primitives/lifecycle.md).
