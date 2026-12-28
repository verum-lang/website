---
sidebar_position: 10
title: "Corpus — primitives inter-cogs"
description: "Le versant corpus d’ATS-V : variantes CorpusInvariant, déclarations @arch_corpus, parcours transitif des pairs (AP-019 / AP-024) et ponts inter-fondations. La primitive architecturale située un niveau au-dessus de Shape par cog."
slug: "/fr/docs/architecture-types/primitives/corpus"
locale: "fr"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "9cfd290d8d8a4f87"
---

# Corpus — primitives inter-cogs {#corpus-cross-cog-primitives}

Les huit primitives par cog ([Capability](./capability.md),
[Boundary](./boundary.md), [Composition](./composition.md),
[Lifecycle](./lifecycle.md), [Foundation](./foundation.md),
[Tier](./tier.md), [Stratum](./stratum.md), [Shape](./shape.md))
décrivent l’intention architecturale d’un *cog unique*. Certains défauts
architecturaux ne relèvent pas d’un seul cog : ils ne se manifestent que
lorsque deux cogs ou plus se composent. Les **primitives de corpus**
constituent la machinerie dédiée à ces vérifications inter-cogs.

Cette page complète le catalogue des primitives. Là où les primitives par
cog répondent à « à quoi ressemble *ce* cog ? », les primitives de corpus
répondent à « à quoi ressemble l’*ensemble du graphe des cogs* pris
collectivement ? »

## 1. Pourquoi une primitive distincte {#1-why-a-separate-primitive}

Les vérifications `@arch_module(...)` par cog se déclenchent lors de la
compilation propre du cog — discipline des capacités, intégrité du cycle de
vie et catalogue à 46 motifs (`AP-001`..`AP-046`) des défauts
architecturaux. Mais un cog ne peut pas, à lui seul, savoir :

- si sa chaîne `composes_with` forme un cycle multi-sauts ;
- si la fondation qu’il revendique est *cohérente* avec chaque cog qu’il
  atteint transitivement ;
- si les capacités qu’il déclare dans `requires` sont *exposées* par un
  autre cog du corpus (ou enregistrées comme externes) ;
- si un cog situé à deux sauts ou plus régresse en cycle de vie en dessous
  du rang revendiqué par ce cog.

Chacun de ces points est une propriété émergente de l’ensemble du graphe de
composition. ATS-V les modélise au moyen du schéma d’attribut
`@arch_corpus(...)` et de `verum_kernel::arch_corpus::verify_corpus`
(exercés par les tests du noyau et par `verum audit --arch-discharges` via
`arch_probe`), aux côtés du parcours CLI sur l’ensemble du corpus
`verum audit --arch-corpus`. (Aujourd’hui, `parse_arch_corpus` n’a pas
encore d’appelants dans le compilateur ni dans la CLI, et
`verum audit --arch-corpus` exécute le moteur d’anti-patrons par cog sur
les modules annotés plutôt que d’invoquer directement `verify_corpus`.) La
surface côté Verum réside dans
[`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr) ;
l’implémentation côté noyau réside dans
[`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs).

## 2. Les quatre invariants canoniques du corpus {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

La taille du répertoire est verrouillée à exactement **4** (imposée par
`corpus_invariant_roster_size_invariant()` côté Verum et par
`architectural_pin_4_invariants_in_canonical_list` côté noyau ; voir
[verrouillage inter-côtés](../cross-side-pin.md)).

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

La clôture transitive des arêtes `composes_with` est un DAG. Cette propriété
relève du corpus plutôt que du cog individuel, car la détection de cycles
exige le graphe complet : la déclaration locale du cog `A` indiquant qu’il
se compose avec `B` ne porte aucune information sur le fait que `B` (ou la
clôture transitive de `B`) atteigne `A`.

Le noyau exécute une détection de cycles en profondeur
(`check_no_circular_dependencies`) sur le graphe `composes_with` à partir de
chaque cog et signale une `CorpusViolation` listant dans `affected_cogs`
chaque cog participant à un cycle (couvrant aussi bien les boucles directes
sur soi-même que les anneaux multi-sauts).

**Note** : le défaut par cog
[`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003) contrôle la
participation aux cycles d’un cog individuel vis-à-vis du `composes_graph`
fourni ; `NoCircularDependencies` agrège tous les cogs cycliques du corpus
en un unique rapport au niveau du corpus.

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

Chaque paire de cogs `(A, B)` dans le corpus doit habiter des fondations
compatibles :

- Si `A.foundation == B.foundation`, la paire est trivialement cohérente.
- Si `A.foundation` est directement subsumée par `B.foundation` (ou
  inversement) selon les inclusions canoniques `Mltt → Cic` et
  `Hott → Cubical`, la paire est cohérente sans pont.
- Sinon, `check_foundation_consistency` signale une `CorpusViolation`
  (elle vérifie l’égalité et la subsomption directe à travers les formes du
  corpus sans consulter `foundation_bridges` ni les marqueurs
  `@framework(...)` ; les ponts explicites documentent la frontière pour
  les audits humains et les audits d’axiomes de cadres).

Sans pont, des raffinements valides dans la fondation de `A` peuvent
s’évaluer de manière incompatible dans celle de `B`. Les divergences entre
pairs directs déclenchent
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) ; les
chaînes multi-sauts déclenchent
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) via
le parcours transitif des pairs (§5).

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

Aucun cog du corpus ne peut déclarer `stratum: MsfsStratum.LAbs`. `LAbs`
est la frontière absolue vide exclue par AFN-T α (MSFS Théorème 5.1) —
jamais revendicable par un cog productif. Le défaut par cog
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
intercepte la déclaration locale ; `NoLAbsClaim` est son filet de sécurité
miroir au niveau de la porte du corpus sur chaque cog du registre.

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

Pour chaque cog `A` du corpus, chaque entrée de `A.requires` doit satisfaire
au moins l’une des conditions suivantes :

- Un cog `B` du corpus expose la capacité correspondante (`B.exposes` la
  contient).
- La capacité est une capacité personnalisée dont l’étiquette figure dans
  l’ontologie canonique de référence des capacités
  [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr)
  (`ATS_V_CANONICAL_CAPABILITIES`, 7 entrées de base : `logger`, `metrics`,
  `tracing`, `config_read`, `config_admin`, `supervisor_spawn`,
  `kernel_intrinsic`, parmi lesquelles `config_admin` et `kernel_intrinsic`
  définissent `transfers_privilege: true`).

Sans clôture, le corpus présente des *exigences non satisfaites* — un cog
demande une capacité qu’aucun cog pair n’expose et que l’ontologie de base
n’enregistre pas comme externe.

## 3. Les types de diagnostics structurés {#3-the-structured-diagnostic-types}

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

Côté noyau Rust (`verum_kernel::arch_corpus::CorpusViolation`), le premier
champ est nommé `invariant: CorpusInvariant`. `CorpusReport` est le résultat
agrégé. Une liste `violations` vide signifie que le corpus a passé les
quatre invariants :

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

Les auxiliaires purement données compagnons dans `core.architecture.corpus`
incluent `corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant` et
`corpus_report_empty`. En ligne de commande, `verum audit --arch-corpus`
exécute l’analyse inter-cogs de l’ensemble du corpus et sort avec un code
non nul lorsque des violations sont détectées.

## 4. L’annotation — `@arch_corpus(...)` {#4-the-annotation-archcorpus}

Là où `@arch_module(...)` annote un cog unique, `@arch_corpus(...)` est le
schéma d’attribut au niveau racine pour un binaire ou une bibliothèque
multi-cogs. L’analyseur syntaxique côté noyau
(`verum_kernel::arch_parse::parse_arch_corpus` — actuellement exercé par
les tests unitaires du noyau et pas encore câblé dans le compilateur ni
dans le pilote CLI) lit deux champs nommés facultatifs dans
`verum_kernel::arch::ArchCorpusAttr` :

- **`invariants`** — `List<CorpusInvariant>` sélectionnant les invariants à
  vérifier (l’omettre ou passer `[]` sélectionne par défaut les quatre
  invariants de base).
- **`foundation_bridges`** — liste de couples à deux éléments
  `(peer_cog, framework_corpus_label)` autorisant la composition
  inter-fondations pour le pair nommé.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.external_oidc", "zfc_to_cic_bridge"),
    ],
)
module my_app.root;
```

Passer des noms de champs non reconnus à `@arch_corpus(...)` produit
`ArchParseError.UnknownField`. Lorsque `invariants` est omis, le répertoire
canonique complet de 4 invariants s’applique par défaut.

## 5. Parcours transitif des pairs (AP-019 / AP-024) {#5-transitive-peer-walker-ap-019-ap-024}

Deux anti-patrons du catalogue à 46 motifs effectuent une analyse de corpus
**multi-sauts** — ils se déclenchent lorsqu’une chaîne `composes_with` de
longueur `≥ 2` atteint un cog qui viole le prédicat, en complément des
vérifications à un seul saut `AP-005` et `AP-009` :

| Anti-patron | Prédicat (profondeur ≥ 2) | Résolveur |
|---|---|---|
| AP-019 `FoundationDowngrade` | `start.foundation ≠ peer.foundation` et aucun ne subsume directement l’autre | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | `peer.lifecycle.rank() < start.lifecycle.rank()` le long de la chaîne | `resolve_transitive_lifecycle_regressions` |

La primitive partagée de théorie des graphes réside dans
[`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs)
sous la forme d’un parcours en profondeur exposant
`for_each_transitive_peer` :

| Paramètre | Rôle |
|-----------|------|
| `start`    | Le nom du cog de départ (`&str`). |
| `registry` | Le registre des formes de cogs (`&BTreeMap<String, Shape>`), indexé par nom. |
| `visit`    | Un rappel invoqué une fois par pair atteignable, renvoyant `ControlFlow<()>`. |

Le parcours émet `PeerVisit { path, shape }` pour chaque cog atteignable à
une profondeur `≥ 1` (`start` lui-même n’est pas émis), `path` enregistrant
la chaîne de `start` au cog visité inclus. Les résolveurs propres à chaque
anti-patron filtrent sur `visit.depth() >= 2` (équivalent à
`path.len() >= 3`, puisque la profondeur 1 est déjà couverte par `AP-005` et
`AP-009`).

### 5.1 Pourquoi un parcours partagé {#5-1-why-a-shared-walker}

Consolider le parcours en profondeur (DFS), la déduplication de cycles et la
borne de profondeur dans un seul module du noyau empêche toute dérive entre
les vérifications multi-sauts :

- **Sémantique de cycles cohérente** — chaque vérificateur transitif partage
  la même déduplication par ensemble de nœuds visités.
- **Borne de profondeur partagée** — une seule constante
  `MAX_TRANSITIVE_DEPTH` borne tous les parcours transitifs.
- **Point de réutilisation unique** — les vérifications multi-sauts
  supplémentaires (telles que l’analyse multi-sauts de
  `AP-022 CapabilityLaundering`) s’appuient sur `for_each_transitive_peer`
  au lieu de dupliquer la logique DFS.

### 5.2 Prévention des cycles {#5-2-cycle-prevention}

Les graphes `composes_with` doivent être acycliques (`AP-003` et
`NoCircularDependencies` imposent l’acyclicité). Le parcours se protège tout
de même contre les cycles lorsque `AP-003` ne s’est pas encore déclenché ou
que le registre est partiellement peuplé : chaque nom de cog visité est
consigné dans un `BTreeSet<String>`, et revisiter un cog déjà vu
court-circuite la descente.

### 5.3 Borne de profondeur {#5-3-depth-bound}

`MAX_TRANSITIVE_DEPTH = 32` plafonne la profondeur de récursion sur les
graphes adversariaux ou dégénérés. Lorsque
`path.len() >= MAX_TRANSITIVE_DEPTH`, le parcours cesse de descendre plus
loin sur cette branche et poursuit le reste de l’exploration sans émettre de
visites plus profondes.

## 6. Ponts inter-fondations — `@framework(...)` {#6-cross-foundation-bridges-framework}

Lorsqu’un corpus mélange des fondations qui ne se trouvent pas dans une
relation de subsomption canonique (par exemple `Foundation.ZfcTwoInacc` et
`Foundation.Cic`), la citation du pont est consignée sur la déclaration de
pont au moyen de `@framework(bridge_corpus, "...")`, tandis que les
transitions inter-niveaux utilisent l’attribut dédié
`@bridge_tier(from: ..., to: ...)` :

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic via Curry-Howard interpretation")
public axiom bridge_zfc_to_cic() -> Bool;

@framework(ats_v, "ATS-V kernel discharge citation for corpus verification")
@kernel_discharge("kernel_arch_corpus_verify")
public axiom kernel_arch_corpus_verify() -> Bool;

@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn inspect_in_interpreter() -> ();
```

| Attribut / variante | Décharge / marque | Notes |
|---|---|---|
| `@framework(bridge_corpus, "...")` | Citation de pont de fondation | Énuméré par `verum audit --framework-axioms` ; nomme le foncteur d’interprétation cité sans le reprouver dans le noyau (ne supprime pas `AP-005` / `FoundationConsistency`) |
| `@arch_corpus(foundation_bridges: [...])` | Liste de ponts `(peer_cog, corpus_label)` au niveau du corpus | Analysé par `verum_kernel::arch_parse::parse_arch_corpus` (testé unitairement dans le noyau ; pas encore câblé dans les vérifications du compilateur/CLI) |
| `@bridge_tier(from: Tier.X, to: Tier.Y)` | Annotation d’appel inter-niveaux | Analysé par `verum_kernel::arch_parse::parse_bridge_tier` (pas encore consulté par `check_tier_mixing`) |
| `@framework(ats_v, "...")` | Citation de décharge noyau ATS-V | Documente le contrat de décharge côté noyau |

Les marqueurs `@framework(...)` consignent la frontière de confiance en
toute transparence afin que les auditeurs (ou des artefacts de preuve
externes sous
[`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/))
puissent examiner chaque engagement inter-fondations via
`verum audit --framework-axioms` et `verum audit --foundation-profiles`.

## 7. Discipline par cog qui referme le corpus {#7-per-cog-discipline-that-closes-the-corpus}

Plusieurs annotations ATS-V par cog sont porteuses pour les vérifications du
corpus bien qu’elles déclarent des faits locaux au cog :

| Déclaration par cog | Clôture de corpus qui la consomme |
|---|---|
| `composes_with: [...]` | Arête de graphe `NoCircularDependencies` + parcours transitif des pairs |
| `foundation: F` | Vérification par paires `FoundationConsistency` + `AP-019` |
| `stratum: S` | Filtre `NoLAbsClaim` (rejette `LAbs`) |
| `requires: [...]` / `exposes: [...]` | Appariement producteur/consommateur `CapabilityClosure` |
| `lifecycle: L` | Analyse de chaîne `AP-024` de régression transitive du cycle de vie |

C’est là le levier d’ATS-V : chaque affirmation par cog alimente directement
les invariants au niveau du corpus. Les cogs individuels ne déclarent que
leur `ModuleShape` local ; le vérificateur de corpus dérive les propriétés
inter-cogs depuis le registre.

## 8. Composition avec @arch_module {#8-composition-with-archmodule}

Chaque cog d’un corpus multi-cogs déclare son intention par cog via
`@arch_module(...)` ; la racine du corpus déclare la discipline inter-cogs
via `@arch_corpus(...)`. Les deux se composent *par agrégation* :

```verum
// par cog (chaque cog du corpus en possède un)
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// racine du corpus (une par binaire/bibliothèque)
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

Durant la compilation, la phase ATS-V exécute
`verum_kernel::arch_phase::run_arch_phase_one_with(...)` par module,
produisant des diagnostics `AntiPatternViolation` porteurs de codes stables
`ATS-V-AP-NNN`. Au niveau noyau-corpus,
`verum_kernel::arch_corpus::verify_corpus(...)` (exercé par `arch_probe`
sous `verum audit --arch-discharges` et les tests unitaires du noyau)
évalue les quatre vérifications `CorpusInvariant` sur un registre de formes
et émet des enregistrements structurés `CorpusViolation` portant
l’étiquette d’invariant (`"no_circular_dependencies"`,
`"foundation_consistency"`, `"no_l_abs_claim"` ou `"capability_closure"`).

## 9. Intégration au faisceau d’audit {#9-audit-bundle-integration}

Les vérifications par cog comme inter-cogs remontent par `verum audit` :

- **`verum audit --arch-corpus`** parcourt chaque fichier `.vr` annoté,
  agrège les arêtes `mount` résolues dans `composes_graph`, exécute le
  vérificateur d’anti-patrons avec les pairs montés, les niveaux d’exécution
  / fondations / cycles de vie des pairs et la résolution transitive des
  pairs (il n’invoque pas `verify_corpus` et ne renseigne pas les champs
  de parcours de corps non câblés), et écrit
  `target/audit-reports/arch-corpus.json`.
- **`verum audit --arch-discharges`** répartit les 20 intrinsèques de
  décharge noyau ATS-V (y compris `kernel_arch_corpus_verify`, qui exécute
  `verify_corpus` via `arch_probe`) et écrit
  `target/audit-reports/arch-discharges.json`.
- **`verum audit --bundle`** exécute la suite de portes d’audit et enregistre
  les diagnostics liés à l’exécution dans `target/audit-reports/bundle.json`.

Un `CorpusReport` propre (`corpus_report_is_load_bearing(r) == true`) et
zéro violation dans `verum audit --arch-corpus` établissent les propriétés
architecturales inter-cogs vérifiées.

## 10. Auto-application — le corpus se type lui-même {#10-self-application-the-corpus-types-itself}

Le cog `core.architecture.corpus` *lui-même* déclare
`@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)`. Le corpus qui inclut le
vérificateur de corpus est vérifié par le vérificateur de corpus. C’est la
discipline d’[auto-application](../self-application.md) : ATS-V type sa
propre implémentation avec la même machinerie qu’il offre au code
utilisateur. Les quatre invariants canoniques s’appliquent à
`core.architecture.corpus` autant qu’à n’importe quel cog utilisateur :

- **`NoCircularDependencies`** — `core.architecture.corpus` ne se compose
  avec rien qui le réimporte transitivement.
- **`FoundationConsistency`** — chaque pair transitif de
  `core.architecture.corpus` utilise `ZfcTwoInacc`.
- **`NoLAbsClaim`** — `core.architecture.corpus` déclare `LFnd`, pas `LAbs`.
- **`CapabilityClosure`** — `core.architecture.corpus` ne requiert aucune
  capacité non produite.

## 11. Références croisées {#11-cross-reference}

- [Vue d’ensemble du catalogue d’anti-patrons](../anti-patterns/overview.md)
- [Primitive Capability — ontologie AT-1](./capability.md)
- [Tests de verrouillage inter-côtés](../cross-side-pin.md)
- [Surface d’opérationnalisation](../operationalisation.md)
- [Auto-application](../self-application.md)
- [Modélisation adversariale des menaces](../red-team.md)
