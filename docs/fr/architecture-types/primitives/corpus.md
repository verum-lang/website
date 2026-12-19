---
sidebar_position: 10
title: "Corpus — primitives inter-cogs"
description: "Le versant corpus d'ATS-V : variantes de CorpusInvariant, déclarations @arch_corpus / @framework, parcours transitif des pairs (AP-019 / AP-024), citations de framework bridge_corpus + bridge_tier. La primitive architecturale située un niveau au-dessus de Shape par cog."
slug: "/fr/docs/architecture-types/primitives/corpus"
locale: "fr"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "b31e69b2e5a6a3b0"
---

# Corpus — primitives inter-cogs {#corpus-cross-cog-primitives}

Les huit primitives par cog ([Capability](./capability.md),
[Boundary](./boundary.md), [Composition](./composition.md),
[Lifecycle](./lifecycle.md), [Foundation](./foundation.md),
[Tier](./tier.md), [Stratum](./stratum.md), [Shape](./shape.md))
décrivent l'intention architecturale d'un *cog unique*. Certains
défauts architecturaux ne relèvent pas d'un seul cog : ils ne se
manifestent que lorsque deux cogs ou plus se composent. Les
**primitives de corpus** constituent la machinerie dédiée à ces
vérifications inter-cogs.

Cette page complète le catalogue des primitives. Là où les primitives
par cog répondent à « à quoi ressemble *ce* cog ? », les primitives de
corpus répondent à « à quoi ressemble l'*ensemble du graphe des cogs*
pris collectivement ? »

## 1. Pourquoi une primitive distincte {#1-why-a-separate-primitive}

Les vérifications `@arch_module(...)` par cog se déclenchent lors de
la compilation propre du cog — discipline des capacités, intégrité du
cycle de vie, catalogue à 40 motifs des défauts d'un seul cog. Mais un
cog ne peut pas, à lui seul, savoir :

- si sa chaîne `composes_with` forme un cycle ;
- si la fondation qu'il revendique est *cohérente* avec chaque cog
  qu'il atteint transitivement ;
- si les privilèges qu'il déclare dans `requires` peuvent être
  *produits* par quelque autre cog du corpus ;
- si quelque cog situé à trois sauts de distance régresse en cycle de
  vie en dessous du rang revendiqué par ce cog.

Chacun de ces points est une propriété émergente de l'ensemble du
graphe de composition. ATS-V les traite au moyen d'une annotation
distincte, `@arch_corpus(...)`, attachée au fichier `mod.vr` racine du
binaire ou de la bibliothèque de plus haut niveau. La surface côté
Verum réside dans
[`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr) ;
l'implémentation côté noyau réside dans
[`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs).

## 2. Les quatre invariants canoniques du corpus {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

La taille du répertoire est fixée exactement à **4**. En ajouter un
cinquième exige le RFC ATS-V-008 + une incrémentation de
l'énumération côté noyau + une mise à jour des tests de broches
(voir [broches croisées](../cross-side-pin.md)).

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

La clôture transitive des arêtes `composes_with` forme un DAG. Cette
propriété porte sur le corpus plutôt que sur un cog car la détection de
cycles exige le graphe complet : la déclaration locale du cog A
indiquant qu'il se compose avec B ne contient aucune information
quant à savoir si B (ou la clôture transitive de B) atteint A.

Le noyau calcule les CFC (composantes fortement connexes) du graphe de
composition et rapporte une `CorpusViolation` pour chaque CFC de
taille ≥ 2. Chaque violation énumère le cycle complet dans
`affected_cogs`.

**Note** : le défaut par cog AP-003 `DependencyCycle` se déclenche
lorsque les pairs *directs* d'un seul cog forment un cycle (a → b → a,
les deux arêtes étant visibles depuis la déclaration de a). Cet
invariant de corpus intercepte le cas multi-sauts (a → b → c → a) où
aucune déclaration d'un cog pris isolément ne voit l'anneau complet.

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

Pour toute paire de cogs `(A, B)` reliée par une arête
`composes_with` :

- si `A.foundation == B.foundation`, la paire est trivialement
  cohérente ;
- si `A.foundation ≠ B.foundation`, la paire doit disposer quelque part
  dans le corpus d'une déclaration explicite
  `@framework(bridge_corpus, "A → B", ...)` qui nomme un foncteur
  préservant les valeurs de vérité des prédicats de raffinement.

Sans ce pont, le corpus n'est *pas* un univers de preuves cohérent —
des raffinements valides dans la fondation de `A` peuvent s'évaluer de
façon absurde dans celle de `B`. L'anti-motif par cog AP-005
`FoundationDrift` intercepte les arêtes directes ; l'invariant de
corpus intercepte le cas transitif via le parcours de pairs (§5).

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

Aucun cog du corpus ne peut déclarer `stratum = LAbs`. `LAbs` est la
frontière absolue de l'espace des modules de la Fondation
Modulaire-Stratifiée (*Modular-Stratified Foundation*) — une strate
réservée à la frontière AFN-T α elle-même, jamais revendicable par un
cog productif. Le défaut par cog AP-011 `AbsoluteBoundaryAttempt`
intercepte la déclaration locale ; cet invariant de corpus en est le
filet de sécurité miroir à la barrière du corpus, garantissant qu'aucun
remaniement futur ne puisse en introduire un sans déclencher les deux
alarmes.

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

Pour tout cog `A` du corpus, chaque entrée de `A.requires` doit
satisfaire au moins l'une des conditions suivantes :

- un autre cog `B` expose la capacité correspondante (`B.exposes` la
  contient) ;
- la capacité est enregistrée avec `transfers_privilege: true` dans
  [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr)
  (le registre de clôture AT-1 — actuellement 7 entrées canoniques :
  `logger`, `metrics`, `tracing`, `config_read`, `config_admin`,
  `supervisor_spawn`, `kernel_intrinsic`).

Sans clôture, le corpus présente des *exigences non satisfaites* : un
cog demande quelque chose que personne ne lui fournit, ce qui signifie
qu'aucune exécution ne satisfera réellement les préconditions de `A` à
l'exécution. La vérification de clôture AT-1 par cog ne voit que les
propres exigences `requires` de A ; l'invariant de corpus vérifie le
côté producteur inter-cogs.

## 3. Les types de diagnostic structurés {#3-the-structured-diagnostic-types}

```verum
public type CorpusViolation is {
    kind:           CorpusInvariant,
    summary:        Text,
    human_message:  Text,
    affected_cogs:  List<Text>,
};

public type CorpusReport is {
    total_cogs: Int,
    violations: List<CorpusViolation>,
};
```

`CorpusReport` est le résultat agrégé. Une liste `violations` vide
signifie que le corpus a satisfait tous les invariants ; la barrière
d'audit considère `corpus_report_is_load_bearing(r) == true` comme le
feu vert pour la promotion d'une version livrable.

L'unique auxiliaire :

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

est ce que `verum audit --gate` vérifie avant d'autoriser un
déploiement en production.

## 4. L'annotation — `@arch_corpus(...)` {#4-the-annotation-archcorpus}

Là où `@arch_module(...)` annote un seul cog, `@arch_corpus(...)`
annote la *racine* d'un binaire ou d'une bibliothèque multi-cogs.
L'annotation se place sur la déclaration de point d'entrée
`module ...;` au sommet du `mod.vr` racine du cog :

```verum
@arch_corpus(
    bridge_tier:   [],                   // liste BridgeTier — voir §6
    bridge_corpus: ["app → external_oidc"],   // ponts de fondation
    invariants:    [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

Lorsqu'elle est omise, le noyau applique la liste canonique complète
des 4 invariants à chaque cog du corpus — c'est la valeur par défaut
recommandée. Énumérer explicitement les invariants n'a de sens que
lorsque le corpus *se dispense* délibérément de l'un d'eux (par exemple
un corpus en phase d'exploration précoce qui n'a pas encore convergé
vers la cohérence de fondation) ; le bundle d'audit consigne cette
dispense et la remonte sous forme d'avertissement explicite.

## 5. Parcours transitif des pairs (AP-019 / AP-024) {#5-transitive-peer-walker-ap-019-ap-024}

Deux des 40 anti-motifs exigent une analyse de corpus **multi-sauts** —
ils ne se déclenchent que lorsqu'une chaîne de longueur ≥ 2 atteint un
cog qui viole le prédicat, et non sur des pairs directs (ceux-ci sont
couverts par les anti-motifs à un saut AP-005 / AP-009).

| Anti-motif | Prédicat (profondeur ≥ 2) | Résolveur |
|---|---|---|
| AP-019 `FoundationDowngrade` | `self.foundation > terminal.foundation` le long de la chaîne | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | `self.lifecycle.rank > terminal.lifecycle.rank` le long de la chaîne | `resolve_transitive_lifecycle_regressions` |

La primitive partagée de théorie des graphes réside dans
[`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs)
sous la forme d'un parcours en profondeur :

Le parcours expose un unique point d'entrée
`for_each_transitive_peer`. Entrées :

| Paramètre | Rôle |
|-----------|------|
| `registry`| Le registre complet des cogs, indexé par nom. |
| `start`   | Le cog de départ. |
| `visit`   | Une fonction de rappel invoquée une fois par pair atteignable. |

Le parcours utilise une profondeur transitive maximale fixe de `32`,
correspondant à la borne de profondeur du corpus d'audit documentée
par ailleurs dans cette section.

Le parcours émet `PeerVisit { path, shape }` pour chaque cog
atteignable à profondeur `≥ 1`, `path` enregistrant la chaîne complète.
Les résolveurs propres à chaque anti-motif consomment le flux de
visites et appliquent leur propre prédicat, en filtrant par
`path.len() ≥ 3` (= profondeur ≥ 2 entre départ et terminal, puisque
`path` inclut les deux extrémités).

### 5.1 Pourquoi un parcours partagé {#5-1-why-a-shared-walker}

Avant le parcours partagé, chaque anti-motif transitif aurait
réimplémenté un DFS avec sa propre prévention des cycles et sa propre
borne de profondeur. Cela engendrait trois problèmes :

- **Coût quadratique** — N anti-motifs transitifs parcourent N fois le
  même graphe.
- **Risque de dérive** — des parcours distincts peuvent diverger sur
  la sémantique des cycles ou les limites de profondeur.
- **Failles de sûreté** — des réimplémentations peuvent manquer des cas
  limites que le parcours canonique gère.

Fournir la primitive une bonne fois pour toutes signifie que tout
futur anti-motif transitif (par exemple AP-018
`CompositionPathDeception`, prévu, profondeur ≥ 2) se compose avec
`for_each_transitive_peer` plutôt que de réinventer le sien.

### 5.2 Prévention des cycles {#5-2-cycle-prevention}

Les graphes `composes_with` DEVRAIENT être acycliques (AP-003 contrôle
les cycles directs, l'invariant de corpus `NoCircularDependencies`
contrôle les cycles transitifs). Mais le parcours se prémunit tout de
même contre les cycles dans le cas où AP-003 n'a pas encore frappé ou
si le registre est en cours de peuplement. Chaque nom de cog visité est
ajouté à un `BTreeSet<&str>` ; une revisite court-circuite.

### 5.3 Borne de profondeur {#5-3-depth-bound}

`MAX_TRANSITIVE_DEPTH = 32` — un graphe de cogs profond de 32 sauts est
soit pathologique, soit en cours de chargement. La borne empêche tout
débordement de pile sur une entrée adversariale ; les corpus légitimes
ont une profondeur `≪ 32` (typiquement : profondeur 4–8 pour les
bibliothèques moyennes, profondeur 1–3 pour les applications). Lorsque
le parcours tronque à la borne de profondeur, la troncature est
signalée dans le flux de visites afin que les appelants puissent la
marquer (typiquement par un avertissement).

## 6. Ponts inter-fondations — `@framework(...)` {#6-cross-foundation-bridges-framework}

Lorsqu'un corpus a véritablement besoin de mélanger des fondations
(par exemple une application écrite sous `Foundation.ZfcTwoInacc` qui
délègue une primitive cryptographique à un cog écrit sous
`Foundation.Cic`), le pont est déclaré via l'attribut
`@framework(...)`. Trois variantes :

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic via Curry-Howard")
@framework(bridge_tier,   "Aot → Interp via thin-wrapper FFI")
@framework(ats_v,         "<citation descriptive pour décharge AT>")
```

| Variante | Décharge | Notes |
|---|---|---|
| `bridge_corpus` | `FoundationConsistency` pour l'arête nommée | Nomme le foncteur ; le noyau ne vérifie pas la correction du foncteur — il vérifie uniquement que la citation existe |
| `bridge_tier`   | Composition inter-niveaux (Aot ↔ Interp ↔ Gpu) | Distinct du pont de fondation — même fondation, environnement d'exécution différent |
| `ats_v`         | L'axiome de décharge noyau AT-N propre au cog | Texte opaque — l'auditeur le lit |

Le noyau enregistre la citation mais ne vérifie pas le pont
mathématiquement — cette responsabilité revient à l'auditeur (ou à un
artefact de preuve dédié dans
[`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/)).
L'annotation est un *marqueur d'engagement* : l'auteur du corpus s'est
engagé sur un pont précis, et le bundle d'audit consigne quels ponts
ont été déclarés et quels foncteurs les déchargent.

## 7. Discipline par cog qui ferme le corpus {#7-per-cog-discipline-that-closes-the-corpus}

Plusieurs annotations ATS-V par cog sont structurantes pour les
vérifications de corpus bien qu'elles déclarent des faits locaux à un
cog :

| Déclaration par cog | Clôture de corpus qui la consomme |
|---|---|
| `composes_with: [...]` | Arête de graphe `NoCircularDependencies` |
| `foundation: F` | Vérification par paire `FoundationConsistency` |
| `stratum: S` | Filtre `NoLAbsClaim` (doit rejeter `LAbs`) |
| `requires: [...]` / `exposes: [...]` | Appariement producteur/consommateur `CapabilityClosure` |
| `lifecycle: L` | Analyse de chaîne de régression transitive AP-024 |

C'est tout l'effet de levier d'ATS-V : chaque assertion par cog alimente
directement un invariant à l'échelle du corpus. Aucun cog n'a besoin de
connaître le corpus — le vérificateur de corpus dérive l'ensemble à
partir du registre des `Shape` par cog.

## 8. Composition avec `@arch_module` {#8-composition-with-archmodule}

Un cog qui participe à un corpus multi-cogs déclare son intention
locale via `@arch_module(...)` ; la racine du corpus déclare la
discipline inter-cogs via `@arch_corpus(...)`. Les deux se composent
*par agrégation*, et non par héritage :

```verum
// par cog (chaque cog du corpus en possède un)
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Theorem("v0.1"),
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// racine du corpus (exactement une par binaire/bibliothèque)
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

Lorsque le noyau exécute `arch_phase_one_with(...)`, il parcourt chaque
`@arch_module(...)` pour construire une `Shape` par cog, puis exécute
les invariants de corpus sur l'ensemble du registre. Un échec dans
l'une ou l'autre phase produit un `ArchitecturalDefect` structuré doté
d'un code RFC stable (par cog : `ATS-V-AP-NNN` ; corpus :
`ATS-V-CORPUS-<nom>`).

## 9. Intégration au bundle d'audit {#9-audit-bundle-integration}

Les vérifications par cog comme par corpus alimentent l'agrégateur
`verum audit --bundle`. Le JSON du bundle inclut :

- par cog : chaque `ArchitecturalDefect` produit par AP-001..AP-040 ;
- par corpus : chaque `CorpusViolation` issue des quatre invariants
  canoniques ;
- synthèses de répertoire : distribution des cycles de vie, fréquence
  des anti-motifs, graphe des citations de framework ;
- preuves de décharge : le verdict de chaque axiome `kernel_arch_*` par
  cog et globalement.

La partie au niveau corpus du bundle est celle qu'inspecte la barrière
d'audit lors de la promotion d'une version livrable. Une liste
`CorpusReport.violations` vide est le prédicat structurant — voir
l'auxiliaire du §3.

## 10. Auto-application — le corpus se type lui-même {#10-self-application-the-corpus-types-itself}

Le cog `core.architecture.corpus` *lui-même* déclare
`@arch_module(foundation: ZfcTwoInacc, stratum: LFnd,
lifecycle: Theorem("v0.1"))`. Le corpus qui inclut le vérificateur de
corpus est vérifié par le vérificateur de corpus. C'est la discipline
d'[auto-application](../self-application.md) : ATS-V type sa propre
implémentation par la même machinerie que celle qu'il offre au code
utilisateur. Les quatre invariants canoniques s'appliquent à
`core.architecture.corpus` tout autant qu'à n'importe quel cog
utilisateur :

- **NoCircularDependencies** — `core.architecture.corpus` ne se compose
  avec rien qui le réimporte transitivement.
- **FoundationConsistency** — chaque pair transitif de
  `core.architecture.corpus` est `ZfcTwoInacc`.
- **NoLAbsClaim** — `core.architecture.corpus` déclare `LFnd`, pas
  `LAbs`.
- **CapabilityClosure** — `core.architecture.corpus` ne requiert aucun
  privilège au-delà de l'intrinsèque standard de décharge noyau.

Cette clôture est ce qui rend digne de confiance le versant corpus
d'ATS-V : le vérificateur du vérificateur est le même que le
vérificateur.

## 11. Références croisées {#11-cross-reference}

- [Aperçu du catalogue des anti-motifs](../anti-patterns/overview.md)
- [Ontologie des capacités — clôture AT-1](../primitives/capability.md)
- [Tests de broches croisées](../cross-side-pin.md)
- [Surface d'opérationnalisation](../operationalisation.md)
- [Auto-application](../self-application.md)
- [Modélisation adversariale des menaces](../red-team.md)
