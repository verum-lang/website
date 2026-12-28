---
sidebar_position: 6
title: "CVE — hygiène d’articulation (L6)"
description: "La discipline qui protège le cadre CVE contre les pièges antiphilosophiques : interdictions de registre, audit d’auto-application et couche L6 où le cadre est vérifié sur lui-même."
slug: "/fr/docs/architecture-types/cve/articulation-hygiene"
locale: "fr"
canonicalId: "architecture-types/cve/articulation-hygiene"
canonicalSha256: "98d532ff264ec4eb"
---

# CVE — hygiène d’articulation (L6) {#cve-articulation-hygiene-l6}

## Auto-application CVE du document {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "CVE-L6 articulation-hygiene discipline — register prohibitions + self-reference operator",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "the CVE-L6 hygiene check applied to this very page",
        fixed_point:    "this page surviving its own three register prohibitions",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §6.10 self-application — the framework survives its own articulation hygiene"
        ),
    }),
}
```

`Lifecycle` : `[T]` Théorème d’auto-survie L6 (le cadre
appliqué à lui-même satisfait les trois interdictions de registre —
voir §4 ci-dessous). Le champ `self_reference` est différent de `None`
parce que la page documente la vérification même qui l’audite.

Le cadre CVE est récursivement auto-applicable : il se pose *à
lui-même* les trois mêmes questions qu’il pose à tout autre
artefact. Cette application récursive est ce qui confère au cadre
son statut porteur — un cadre incapable de s’articuler lui-même
dans son propre vocabulaire est, par construction, plus faible que les
artefacts qu’il prétend classifier.

L’**hygiène d’articulation** est la discipline qui protège
l’auto-application contre une petite classe bien connue de pièges
philosophiques. Cette hygiène opère à la couche CVE **L6** — la couche
où le cadre est vérifié sur lui-même.

Cette page documente les interdictions de registre, l’audit
d’auto-application et la manière dont Verum signale les violations.

## 1. Pourquoi une discipline d’articulation ? {#1-why-an-articulation-discipline}

Le cadre CVE est une méta-discipline. Il s’applique :

- au code ordinaire (L0),
- aux termes de preuve (L1),
- aux méthodes de preuve (L2),
- aux métathéories (L3),
- aux formes architecturales (L4),
- aux rapports d’audit (L5),
- au cadre lui-même (L6).

En L6, le cadre est appliqué *au* cadre. Cette récursion
admet des anti-patrons bien connus issus de la philosophie du langage :

- **Auto-référence sans opérateur.** Affirmer « cette phrase
  est constructive » sans préciser *dans quel registre* vit
  l’assertion.
- **Collision de registres.** Mélanger du vocabulaire de niveau objet
  et de méta-niveau dans une même assertion.
- **Universalité sans fondement.** Affirmer « toute assertion est
  typée C » sans préciser la couche à laquelle s’applique l’universalité.

Ces pièges sont subtils. Ils n’apparaissent pas comme des erreurs
évidentes durant le développement ; ils apparaissent comme une
*incohérence logique dans la chronique d’audit*. L’hygiène
d’articulation les intercepte avant qu’ils ne s’y propagent.

## 2. La discipline des interdictions de registre {#2-the-register-prohibition-discipline}

L’hygiène d’articulation de Verum impose trois interdictions de registre
en L6 :

### 2.1 Interdiction 1 — pas d’auto-référence sans opérateur {#2-1-prohibition-1-no-self-reference-without-operator}

Chaque énoncé CVE figurant dans la chronique d’audit DOIT préciser la
couche à laquelle il s’applique. Un énoncé de la forme « cet artefact
est C-V-E » n’est admissible que lorsque la couche est explicite :

- Valide : « En CVE-L0, `add(2, 3) = 5` est C-V-E. »
- Valide : « En CVE-L4, la `Shape` de `payment.checkout` est C-V-E. »
- Invalide : « X est C-V-E. » (quelle couche ? objet ? preuve ? cadre ?)

Le mélange de registres et les inadéquations observateur/registre sont
interceptés au niveau du système de types par
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) et
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036),
tandis que les formes auto-référentielles dépourvues de témoin
d’opérateur explicite déclenchent
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040).

### 2.2 Interdiction 2 — pas de mélange entre niveau objet et méta-niveau {#2-2-prohibition-2-no-mixing-object-level-and-meta-level}

Au sein d’une même assertion, tous les termes doivent appartenir à la
même couche. Une phrase qui combine du vocabulaire L0 et du
vocabulaire L4 constitue une collision de registres :

- Valide : « La fonction `f` (L0) a le type de raffinement `Int { self > 0 }`. »
- Valide : « Le cog `payment.checkout` (L4) a le `Lifecycle` `Theorem`. »
- Invalide : « La fonction `f` a le `Lifecycle` `Theorem`. » — `f` relève de L0 ;
  `Lifecycle` relève de L4. L’énoncé est une collision de registres.

### 2.3 Interdiction 3 — pas d’universalité sans fondement {#2-3-prohibition-3-no-ungrounded-universality}

Les quantifications universelles (∀, « tout », « toujours ») doivent
préciser la couche sur laquelle elles portent :

- Valide : « Chaque cog annoté (L4) porte un `Lifecycle`. »
- Valide : « Chaque règle du noyau (L1/L2) est admissible à l’étage `BoundedByOneInaccessible` de la tour de réflexion MSFS (L3). »
- Invalide : « Toute assertion est typée C. » (sur quelle couche ? L0 seule ?
  toutes les couches ?)

L’universalité sans fondement est la plus subtile des trois : l’énoncé
non fondé *pourrait* être vrai à chaque couche, mais l’audit ne peut pas
le vérifier mécaniquement parce que le domaine de quantification n’est
pas défini.

## 3. La porte d’audit L6 {#3-the-l6-audit-gate}

Il s’agit de critères de revue pour les assertions d’audit. L’actuel
`verum audit --bundle` n’implémente pas de vérification universelle
d’auto-application L6 sur l’ensemble des diagnostics, citations et
champs de rapport. Il émet des diagnostics d’exécution avec
`l4_load_bearing: false` ; cela ne doit pas être présenté comme une
preuve que chaque règle d’articulation a été vérifiée. Voir le
[protocole d’audit](../audit-protocol.md).

Les prédicats structurés au niveau des types dans la bande d’hygiène
d’articulation CVE (`AP-033`..`AP-040`) sont implémentés dans
`crates/verum_kernel/src/arch_anti_pattern.rs`. Durant la phase ATS-V du
compilateur (`phase_ats_v`), `AP-033`, `AP-035` (via `strict: true`),
`AP-037` et `AP-038` sont directement branchés sur les formes
`@arch_module` analysées ; `has_plan_attribute` (`AP-034`),
`in_mature_corpus` (indicateur de corpus pour `AP-035`),
`observer_role_register_mismatches` (`AP-036`) et `self_module_path`
(`AP-040`) ne sont pas encore renseignés par `phase_ats_v` (et
`parse_foundation` n’accepte que les six fondations CHL, de sorte
qu’`AP-039` est actuellement exercé via des contextes programmatiques du
noyau et des tests unitaires ou de sonde).

## 4. Auto-application — le cadre survit-il ? {#4-self-application-does-the-frame-survive}

Le test décisif de l’hygiène d’articulation consiste à savoir si le
cadre CVE, lorsqu’il est appliqué à lui-même, *satisfait* les trois
interdictions de registre. La réponse est **oui** — par conception.

L’auto-application du cadre :

- *« Le cadre CVE est-il constructif ? »* — Oui, en CVE-L6. Le cadre
  est réalisé sous forme de types Verum et de répartiteurs d’audit.
- *« Le cadre CVE est-il vérifiable ? »* — Oui, en CVE-L6. Le
  manifeste associant les glyphes CVE aux règles est énumérable et
  audité.
- *« Le cadre CVE est-il exécutable ? »* — Oui, en CVE-L6. Chaque
  porte d’audit est une sous-commande exécutable.

Chaque réponse précise sa couche (CVE-L6). Le vocabulaire de chaque
réponse reste cantonné à L6. L’universalité est ancrée dans cette
couche spécifique.

Le cadre *survit* donc à sa propre hygiène d’articulation. C’est cette
propriété qui rend CVE apte à servir de fondation plutôt que de simple
convention.

## 5. Pourquoi les interdictions sont nécessaires {#5-why-the-prohibitions-are-necessary}

Un scepticisme naturel : *« si le cadre survit par une application
rigoureuse, pourquoi expliciter ces interdictions ? »*

La réponse : les interdictions ne protègent pas l’usage *prévu* du
cadre ; elles protègent son usage *involontaire*. Une base de code qui
adopte CVE peut produire des rapports d’audit dont la prose enfreint la
discipline d’hygiène. Sans critères de revue L6, les violations de
registre se propagent silencieusement dans la chronique d’audit.

Les interdictions constituent donc des *critères de qualité sur la
chronique d’audit* — analogues à la manière dont le vérificateur de
types est une porte de qualité sur le code source. Toutes deux
empêchent des artefacts silencieusement erronés d’atteindre la
production.

## 6. Déclencheurs courants d’interdiction de registre L6 {#6-common-l6-register-prohibition-triggers}

Trois motifs enfreignent le plus souvent les critères de revue L6 :

**Déclencheur 1.** Un message de diagnostic qui emploie du vocabulaire
de niveau objet pour décrire un concept architectural :

- Invalide : « Cette *fonction* a le `Lifecycle` `Theorem`. »
- Valide : « Ce *cog* a le `Lifecycle` `Theorem`. »

**Déclencheur 2.** Un résumé d’audit qui agrège à travers les couches
sans préciser la couche :

- Invalide : « Total des artefacts constructifs : 1024. »
- Valide : « Total des artefacts constructifs CVE-L0 : 1024.
  Total des artefacts constructifs CVE-L4 : 64. »

**Déclencheur 3.** Une citation de cadre qui transpose un résultat sans
documenter le transit de couche :

- Invalide : « Cité sous `@framework(joux_2009, "Theorem 4.2")`. »
- Valide : « Cité sous `@framework(joux_2009, "Theorem 4.2 — generic group lower bound")`. »
  (la citation précise *quel type* de théorème à *quelle couche*)

Les corrections pour chaque déclencheur sont mécaniques lors de la revue
de la chronique et de la rédaction des diagnostics.

## 7. La connexion L6 ↔ CVE-AH {#7-the-l6-cve-ah-connection}

L’hygiène d’articulation en L6 se relie à la bande d’hygiène
d’articulation CVE via quatre anti-patrons porteurs :

- [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — le rôle de l’observateur ne correspond pas au registre du contenu
  de l’assertion. Distinct de
  [`AP-029 MissedAdjoint`](../anti-patterns/mtac.md#ap-029) de MTAC :
  `AP-029` se déclenche sur les décisions architecturales (une
  refactorisation revendiquée sans son adjoint inverse) ; `AP-036` se
  déclenche sur la prose de la chronique d’audit lorsque le registre
  de l’observateur et le contenu de l’assertion divergent.
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — cog `[T]` en mode strict dépourvu de `CognitiveSubstrate` déclaré.
  L’auto-divulgation du substrat fait partie de l’hygiène L6 ; voir
  [vue d’ensemble §4.1 divulgation du substrat](./overview.md#substrate-disclosure).
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — cog `[T]` sous une fondation non-CHL (`CustomFoundation`) sans
  `FormalAnchoring` déclaré. La loi architecturale ne s’étend d’un
  domaine à l’autre que lorsque l’ancrage parallèle est explicitement
  nommé ; voir
  [vue d’ensemble §4.2 frontière d’ancrage formel](./overview.md#anchoring-disclosure).
- [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — motif de `Shape` auto-référentiel sans `SelfReferenceWitness`
  déclaré. Opérationnalise la
  [discipline d’auto-référence](#self-reference-spec) ci-dessous
  (« jamais auto-X, toujours opérateur + point fixe »). Clôt
  l’invariant ouvert de révision architecturale **R4**.

Ensemble, les règles de revue de chronique L6 couvrent les collisions de
registres au niveau de la prose, tandis que `AP-036`, `AP-038`, `AP-039`
et `AP-040` interceptent les collisions de registres au niveau du
système de types ainsi que les constructions auto-référentielles sans
témoin.

## 8. Auto-référence : opérateur + point fixe comme discipline au niveau des types {#self-reference-spec}

> **Déclarations de section.**
> `FormalAnchoring` : `CurryHowardLawvere` — Banach / Tarski / Adamek
> vivent tous dans l’ancrage CHL (théorèmes catégoriques de point
> fixe). `Substrate` : `AnalyticDecompositional`. `Lifecycle` : `[T]`
> Théorème de la loi architecturale (opérationnalisé via
> [`AP-040`](../anti-patterns/articulation.md#ap-040)).

Le principe d’hygiène d’articulation est une spécialisation de la
clôture CVE aux **constructions auto-référentielles**, énoncée en
CVE-L4 (loi architecturale) et opérationnalisée en CVE-L0 via
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040) :

> **Principe (CVE-L4).** Pour toute construction auto-référentielle
> $X$ admise en CVE-L0, l’identité de la construction n’est pas
> l’assertion nue « $X$ est $X$ », mais le point fixe
> $\mathrm{Fix}(\mathcal{T}_X)$ d’un opérateur explicitement nommé
> $\mathcal{T}_X$ sous un théorème de point fixe cité en CVE-L4.

La décomposition CVE :

| Axe | Réalisation |
|---|---|
| **C** | l’opérateur $\mathcal{T}_X$ est donné de manière **constructive** — une règle de transformation explicite sur l’argument |
| **V** | l’existence du point fixe est **prouvée** via un théorème de point fixe : Banach pour les opérateurs contractants, Tarski–Knaster pour les opérateurs monotones, Adamek pour les foncteurs continus sur des catégories cocomplètes |
| **E** | le point fixe est **calculé** — les itérations $x_{n+1} = \mathcal{T}_X(x_n)$, $x = \lim x_n$ constituent un programme |

Le principe s’applique dans tout domaine où l’auto-référence
apparaît :

| Domaine | La forme auto-X | Hygiène d’articulation |
|---|---|---|
| Mathématiques | « l’ensemble de tous les ensembles qui ne se contiennent pas eux-mêmes » | opérateur + point fixe dans une catégorie où un tel point existe et est unique |
| Génie logiciel | code auto-modifiant | environnement de métaprogrammation sûr du point de vue des types ; construire d’abord l’opérateur de transformation, puis trouver le point stable |
| Système juridique | une constitution régissant sa propre révision | une procédure formelle de révision (opérateur) + le point fixe comme constitution stable survivant aux itérations de révision |
| Architecture d’IA | un processus d’entraînement auto-modifiant | opérateur de méta-apprentissage + point fixe comme architecture stable survivant au méta-entraînement |
| Structure organisationnelle | une organisation qui se restructure elle-même | procédure formelle de restructuration (opérateur) + point fixe comme structure stable |

La technique d’hygiène d’articulation constitue le **contournement
constructif** de la famille des théorèmes d’impossibilité (*no-go
theorems* : Russell, Gödel, Tarski, Lawvere et leurs généralisations).
Ces théorèmes montrent que, dans un système complet, toute formulation
de type « auto-X » mène à un paradoxe. L’hygiène fournit un moyen
opérationnel de travailler avec des constructions auto-référentielles
**sans** tomber dans le paradoxe : au lieu d’« auto-X », un opérateur
et son point fixe dans une catégorie appropriée. Cela s’applique non
seulement aux mathématiques, mais à tout domaine où opèrent des
analogues de ces théorèmes d’impossibilité (systèmes logiciels via la
théorie de la calculabilité, systèmes juridiques via les théorèmes
d’impossibilité de l’auto-validation totale, etc.).

La lecture opérationnelle : **en CVE-L0 (niveau objet), une assertion
auto-référentielle n’est admissible que lorsqu’elle est réarticulée
comme le point fixe d’un opérateur explicitement nommé sous un théorème
de classe de point fixe en CVE-L4.** Toute déclaration `Shape`
auto-référentielle en CVE-L0 dépourvue d’un `SelfReferenceWitness`
explicite est opérationnellement indiscernable d’une construction à la
Russell ; l’assertion nue « X est X » (ou ses analogues en CVE-L0 — un
cog qui se cite lui-même dans `composes_with`, une capacité ciblant le
propre holon du cog, une constitution qui ratifie son propre processus
de révision) déclenche
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
(`Error` en mode strict, `Warning` sinon).

Verum opérationnalise cette discipline au moyen de deux types de
première classe et d’un anti-patron dédié.

### 8.1 Les deux types de première classe {#8-1-the-two-new-types}

#### Classificateur à propriété universelle {#fixpoint-class-universal}

Catégoriquement, un théorème de point fixe est l’assertion selon
laquelle, pour une catégorie choisie $\mathcal{C}$ et une classe
choisie d’endomorphismes $\mathcal{E} \subseteq \mathrm{End}(\mathcal{C})$,
tout $\mathcal{T} \in \mathcal{E}$ admet un point fixe
$\mathrm{Fix}(\mathcal{T})$ — et, le cas échéant, ce point fixe est
unique. Le type des témoins de point fixe est donc indexé par le
triplet $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ :

$$
\mathrm{FixpointClass} \;\cong\;
  \sum_{\mathcal{C} : \mathrm{Cat}}
    \sum_{\mathcal{E} : \mathrm{Sub}(\mathrm{End}(\mathcal{C}))}
      \mathrm{Theorem}\bigl(\forall\, \mathcal{T} \in \mathcal{E}.\;
        \exists\, \mathrm{Fix}(\mathcal{T})\bigr).
$$

Côté Verum, `FixpointClass`
(`core.architecture.types.FixpointClass`, reflété par
`verum_kernel::arch::FixpointClass`) habite directement ce
classificateur universel : c’est le type enregistrement
$(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$
où chaque composante est une énumération distincte :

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

public type FixpointClass is {
    category: FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem: FixpointTheorem,
};
```

Les trois théorèmes nommés — Banach, Tarski–Knaster, Adamek — sont
produits par des **constructeurs intelligents** (*smart constructors*)
qui épinglent les triplets canoniques
$(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ :

| Constructeur intelligent | $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ | Unicité |
|---|---|---|
| `fixpoint_class_banach()` | (`CompleteMetricSpace`, `Contracting`, `Banach`) | unique |
| `fixpoint_class_tarski()` | (`CompleteLattice`, `Monotone`, `Tarski`) | existence garantie ; unicité conditionnelle |
| `fixpoint_class_adamek()` | (`CocompleteCategory`, `ContinuousFunctor`, `Adamek`) | unique à isomorphisme canonique près (algèbre initiale) |
| `fixpoint_class_custom_fixpoint(citation)` | (`CustomCategory(citation)`, `CustomEndomorphismClass(citation)`, `Custom(citation)`) | selon la citation |

Un témoin se construit ergonomiquement en appelant
`fixpoint_class_banach()` (correspondant à
`verum_kernel::arch::FixpointClass::banach()` côté noyau), tout en exposant la catégorie et la classe d’endomorphismes
comme des champs interrogeables de première classe plutôt que de les
dissimuler dans une étiquette plate.

Le triplet est **ouvert** : d’autres théorèmes nommés (variante en
treillis de Knaster–Tarski, point fixe de Kleene sur des dcpos,
Brouwer pour les auto-applications continues d’ensembles convexes
compacts, Lefschetz pour les applications topologiques algébriques, ...)
sont admis via `fixpoint_class_custom_fixpoint(citation)` portant une
citation `@framework(...)`, énumérables via
`verum audit --framework-axioms`. À mesure que de nouveaux théorèmes de
point fixe sont ajoutés au registre de cadres d’un projet, le
classificateur universel s’étend sans modification d’aucune
énumération.

Parité inter-côtés : chaque constructeur intelligent et chaque variante
d’énumération composante est testé par épinglage via
`pin_fixpoint_class_four_canonical` dans
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

**`SelfReferenceWitness`**
(`core.architecture.types.SelfReferenceWitness`) empaquette la paire
opérateur + point fixe ainsi que la classe de point fixe citée :

```verum
public type SelfReferenceWitness is {
    operator: Text,        // path to the cog implementing T_X
    fixed_point: Text,     // path to the cog implementing Fix(T_X)
    fixpoint_class: FixpointClass,
};
```

Le témoin vit dans `ShapeDeclarations.self_reference:
Maybe<SelfReferenceWitness>`
(`core.architecture.types.ShapeDeclarations`) aux côtés de
`purpose`, `substrate`, `anchoring` et `e_sense`. Le prédicat d’`AP-040`
`check_self_reference_without_operator` dans
`crates/verum_kernel/src/arch_anti_pattern.rs` garantit que tout cog
dont la `Shape` présente un motif auto-X porte un témoin différent de
`None`.

### 8.2 La règle de détection (AP-040) {#8-2-the-detection-rule-ap-040}

Dans `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`
(exercé par les tests unitaires du noyau et `arch_probe` ;
`ctx.self_module_path` n’est pas encore renseigné par `phase_ats_v` ni
par `verum audit --arch-corpus`), la `Shape` d’un cog présente un **motif
auto-X** lorsque `self_path` est non vide et qu’au moins une des
conditions suivantes est remplie :

1. Le propre chemin de module du cog (`self_path`) apparaît dans
   `composes_with` (la variante la plus courante).
2. Une entrée `Capability.Read` ou `Capability.Write` dans `exposes` ou
   `requires` cible une ressource dont la chaîne d’étiquette contient
   `self_path` (par exemple
   `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`
   depuis le cog `synarc.governance.constitution`).
3. Une `Capability.CustomCapability(tag)` dans `exposes` ou `requires`
   dont l’étiquette contient `self_path` (par exemple
   `synarc:holon/<self>`).

Lorsqu’un motif auto-X est présent, `AP-040` se déclenche (`Error` en
mode strict, `Warning` sinon) sauf si `Shape.declarations.self_reference`
porte un témoin explicite.

### 8.3 Exemple détaillé — un cog de révision constitutionnelle {#8-3-worked-example-a-constitution-amendment-cog}

**Sans témoin (déclenche AP-040 lorsque `self_module_path` est fourni) :**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    // declarations omitted: strict mode triggers AP-037/AP-038, and AP-040
    // rejects the unwitnessed self-reference when self_module_path is checked
)
module synarc.governance.constitution;
```

Le cog se cite lui-même dans `composes_with` (la forme du paradoxe de
Russell : « la constitution est composée de la constitution »). Sous
`check_self_reference_without_operator`, le mode strict rejette la
déclaration au niveau de sévérité `Error`.

**Avec témoin (admis par AP-037, AP-038 et AP-040) :**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF, witnessed
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Constitutional amendment ratification fixed point",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

Le témoin réarticule l’auto-X nu sous la forme : *la constitution est
l’unique point fixe de l’opérateur de révision selon le théorème de
Banach*. `AP-040` admet le cog parce que `self_reference` est présent ;
tout théorème de point fixe personnalisé fourni via
`fixpoint_class_custom_fixpoint(citation)` est apparié avec un marqueur
`@framework(...)` afin que `verum audit --framework-axioms` énumère la
base citée.

### 8.4 La discipline appliquée aux fonctionnalités de chaîne existantes {#8-4-the-discipline-applied-to-existing-chain-features}

Plusieurs concepts de niveau chaîne qui ressemblent à de
l’auto-référence sont articulés comme opérateur + point fixe. Les
chemins ci-dessous nomment des modules du projet **chain**, et non de
l’arborescence du compilateur ou de la stdlib Verum — aucun d’eux ne se
résout sous `core/` ou `crates/`, et il s’agit d’exemples externes
illustratifs :

| Concept | Opérateur | Point fixe | Classe |
|---|---|---|---|
| Rotation de l’ensemble de validateurs (§A2.6) | `synarc.consensus.rotation_operator` | ensemble de validateurs actif | `fixpoint_class_tarski()` (monotone sur un treillis pondéré par les enjeux) |
| Garde coinductive d’holon (§L6) | `synarc.cognition.holon_operator` | holon auto-similaire à la profondeur N | `fixpoint_class_adamek()` (foncteur continu sur une coalgèbre) |
| Articulation canonique Diakrisis (§A1.1) | `core.math.diakrisis.canonicalize` | forme canonique unique | `fixpoint_class_banach()` (contractant sur la métrique de Bures) |
| Auto-application du bundle d’audit (§L4) | `chain.audit.self_audit` | cog d’audit de statut `[T]` | `fixpoint_class_custom_fixpoint("CVE chronicle self-application")` |

Chacun d’eux est une auto-référence légitime parce que le cog déclare
explicitement l’opérateur et le point fixe. `AP-040` intercepte les cogs
qui présentent une auto-référence sans déclarer de témoin.

## 9. La discipline appliquée — un exemple de revue de chronique {#8-the-discipline-applied-a-real-example}

Un bref exemple détaillé de revue L6 sur la prose d’une chronique.
Supposons qu’une note de chronique d’audit contienne :

```text
gate: counterfactual
verdict: "every counterfactual scenario is HoldsBoth"
```

La revue au regard de l’Interdiction 3 signale une *universalité sans
fondement* — sur quels scénarios ? Tous les scénarios possibles, la
batterie par défaut à cinq entrées ou des paires personnalisées ?

Réécrit avec une portée explicite :

```text
gate: counterfactual
verdict: "the identity_holds_both entry in the five-entry default battery reports HoldsBoth"
```

L’énoncé borné nomme l’entrée exacte et la branche de verdict afin qu’un
auditeur puisse vérifier directement l’assertion dans
`target/audit-reports/counterfactual.json`.

## 10. Références croisées {#9-cross-references}

Marqueurs de relation selon la convention introduite dans
[trois axes §5](./three-axes.md#5-cross-references) :

- *cadre :* [Vue d’ensemble CVE](./overview.md) — loi architecturale
  CVE universelle (cette page opérationnalise L6).
- *cadre :* [Trois axes](./three-axes.md) — axes C/V/E dont cette page
  audite l’auto-application en L6.
- *cadre :* [Sept couches](./seven-layers.md) — place de L6 dans la
  stratification.
- *opérationnalisation :* [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
  et [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — pendants au niveau du système de types pour les collisions de
  registres.
- *opérationnalisation :* [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — auto-divulgation du substrat (voir
  [vue d’ensemble §4.1](./overview.md#substrate-disclosure)).
- *opérationnalisation :* [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — frontière d’ancrage formel (voir
  [vue d’ensemble §4.2](./overview.md#anchoring-disclosure)).
- *opérationnalisation :* [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — discipline d’auto-référence opérateur + point fixe (voir
  [§8 ci-dessus](#self-reference-spec)).
- *opérationnalisation :* [Protocole d’audit](../audit-protocol.md)
  — exécuteur de portes d’audit et portée des diagnostics `--bundle`.
