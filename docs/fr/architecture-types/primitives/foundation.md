---
sidebar_position: 6
title: "Foundation — profil métathéorique"
description: "La primitive Foundation : ZfcTwoInacc, Hott, Cubical, Cic, Mltt, Eff et CustomFoundation — chaque cog déclare le profil fondationnel sur lequel repose son corpus de preuves."
slug: "/fr/docs/architecture-types/primitives/foundation"
locale: "fr"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "aef57ac7ef4c4b2b"
---

# Foundation — profil métathéorique {#foundation-meta-theoretic-profile}

Une **fondation** (`Foundation`) dans ATS-V est le profil métathéorique sur
lequel repose le corpus de preuves d’un cog. La machinerie de vérification de
Verum admet plusieurs fondations, et toutes les paires ne sont pas
automatiquement compatibles — composer deux cogs dont les fondations se
contredisent sans foncteur-pont explicite déclenche
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005).

La primitive Foundation répond à la question *« sous quel univers
mathématique vit le corpus de preuves de ce cog ? »*. Les citations
inter-fondations et les profils de fondations sont auditables via
`verum audit --framework-axioms`, `verum audit --foundation-profiles`,
`verum audit --framework-conflicts` et `verum audit --arch-corpus`.

## 1. La variante Foundation {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (name, framework_corpus)
```

Six profils canoniques plus une soupape de sortie personnalisée (reflétée
côté noyau sous la forme `verum_kernel::arch::Foundation::Custom { name,
framework_corpus }`) :

| Fondation | Étiquette (`foundation_tag`) | Lecture | Usage typique |
|-----------|------------------------------|---------|---------------|
| **`ZfcTwoInacc`** | `"zfc_two_inacc"` | Théorie des ensembles de Zermelo-Fraenkel + 2 cardinaux fortement inaccessibles | Valeur par défaut. Les règles du noyau de Verum sont sûres sous ce profil. |
| **`Hott`** | `"hott"` | Théorie des types homotopiques (fondations univalentes) | Types inductifs supérieurs, équivalences comme égalité. |
| **`Cubical`** | `"cubical"` | Théorie des types cubiques | Interprétation computationnelle des types de chemins de HoTT. |
| **`Cic`** | `"cic"` | Calcul des constructions inductives | Théorie des types inductifs dépendants à la Coq/Rocq. |
| **`Mltt`** | `"mltt"` | Théorie des types de Martin-Löf | Le noyau intuitionniste de la théorie des types dépendants. |
| **`Eff`** | `"eff"` | Topos effectif | Topos de réalisabilité de Hyland (sémantique de réalisabilité constructive). |
| **`CustomFoundation(name, framework_corpus)`** | `"custom"` | Spécifique au projet | Fondation définie par l’utilisateur citant un corpus de cadre enregistré. |

## 2. La valeur par défaut — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

Lorsque `@arch_module(...)` ne spécifie pas de fondation, le compilateur
utilise par défaut `Foundation.ZfcTwoInacc`. C’est la fondation sous
laquelle :

- les règles du noyau de Verum sont prouvées sûres ;
- la hiérarchie d’univers du noyau de confiance est interprétable ;
- les diagnostics de réflexion finie de la tour de réflexion se déchargent.

### Convention d’usage des étiquettes {#tag-usage-convention}

Le type de variante `Foundation` comporte sept constructeurs, tandis que
`ZfcTwoInacc` est l’étiquette standard dans tout `core/` — y compris dans
`core/math/hott.vr` et `core/math/cubical.vr`. Ces modules *exposent* des
primitives HoTT et cubiques, mais leur code source `.vr` est lui-même
implémenté dans la métathéorie ZFC standard de Verum.

Les variantes canoniques non-ZFC (`Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`)
sont réservées aux cogs dont la propre sémantique `.vr` requiert les
axiomes de cette fondation pour sa sûreté. Dans
`verum_kernel::arch_anti_pattern`, revendiquer une fondation qui contredit
les axiomes cités correspond à
[`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023)
(actuellement exercé dans les tests/sondes du noyau ; `foundation_forgeries`
n’est pas encore renseigné par `phase_ats_v` ni par
`verum audit --arch-corpus`).

## 3. Table de compatibilité des fondations {#3-foundation-compatibility-table}

`foundation_directly_subsumed_by(src, target)` (reflétant
`verum_kernel::arch::Foundation::directly_subsumed_by`) ne reconnaît que
l’identité plus deux inclusions canoniques asymétriques sans pont
explicite :

| `src` | `target` | Justification |
|-------|----------|---------------|
| `F` | `F` (tout `F` canonique) | Identité (réflexivité) |
| `Mltt` | `Cic` | CIC subsume la théorie des types de Martin-Löf (MLTT + familles inductives) |
| `Hott` | `Cubical` | La théorie des types cubiques subsume le HoTT du livre (*Book HoTT*) |

`foundation_directly_subsumed_by` est délibérément **asymétrique** :
`foundation_directly_subsumed_by(Cic, Mltt)` vaut `false`, et
`foundation_directly_subsumed_by(Cubical, Hott)` vaut `false` (verrouillé
par `foundation_canonical_inclusions_hold()` dans `core.architecture.types`).

Lors de la composition de deux cogs `A` et `B`, `check_foundation_drift`
(`AP-005`), `compose(A, B)` et `CorpusInvariant.FoundationConsistency`
acceptent la paire si et seulement si `A.foundation == B.foundation` ou si
la subsomption directe tient dans un sens ou dans l’autre (`Mltt ↔ Cic`,
`Hott ↔ Cubical`). Toutes les paires inter-paradigmes — telles que
`ZfcTwoInacc ↔ Hott`, `ZfcTwoInacc ↔ Cic`, `ZfcTwoInacc ↔ Mltt`, ou toute
paire impliquant `CustomFoundation` — exigent un foncteur-pont explicite.

## 4. Ponter les fondations — `@framework(bridge_corpus, ...)` et `@arch_corpus` {#4-bridging-foundations-framework-bridgecorpus-and-archcorpus}

Lorsque deux cogs dans des fondations incompatibles doivent se composer,
ATS-V documente la couture inter-fondations au moyen de deux surfaces
d’attributs :

1. **Marqueur de citation sur l’axiome ou le théorème pont** via
   `@framework(bridge_corpus, "...")` :

```verum
@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model of UF (Hott → ZfcTwoInacc)")
public axiom lift_hott_to_zfc() -> Bool;
```

2. **Déclaration de pont au niveau du corpus** via
   `@arch_corpus(foundation_bridges: [...])` (analysé par
   `verum_kernel::arch_parse::parse_arch_corpus`, qui n’a actuellement
   aucun appelant dans le compilateur ni dans la CLI en dehors des tests
   unitaires du noyau) :

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.research.eq_proofs", "hott_to_zfc_simplicial_bridge"),
    ],
)
module my_app.root;
```

Note sur le câblage actuel du vérificateur :

- `@framework(bridge_corpus, "...")` remonte dans
  `verum audit --framework-axioms` et `verum audit --foundation-profiles` au
  sein de la frontière de confiance lisible par machine du projet, rendant
  le théorème d’interprétation explicite pour les auditeurs ;
- ni `check_foundation_drift` (`AP-005`) ni
  `check_foundation_consistency` (`CorpusInvariant.FoundationConsistency`)
  ne suppriment aujourd’hui les paires de fondations incompatibles sur la
  base de `foundation_bridges` ou de `@framework(bridge_corpus, ...)` ; la
  suppression automatique tenant compte des ponts n’est pas encore câblée
  dans le compilateur ni dans la CLI.

## 5. Pourquoi les fondations comptent — conséquences pour la sûreté {#5-why-foundations-matter-soundness-consequences}

Deux raisons expliquent qu’ATS-V suive explicitement les fondations au lieu
d’admettre des compositions inter-fondations arbitraires :

### 5.1 Des fondations différentes possèdent des axiomes incompatibles {#5-1-different-foundations-have-incompatible-axioms}

L’axiome d’univalence de Voevodsky vaut dans `Hott` et `Cubical`, mais est
incompatible avec UIP (*uniqueness of identity proofs*) dans des cadres
classiques `MlttUip` / `Cic`. Composer un cog dépendant de l’univalence
avec un cog dépendant d’UIP sans isolation ni pont explicite permet de
dériver une contradiction.

La primitive Foundation empêche les compositions inter-paradigmes
silencieuses, en interceptant les arêtes directes via
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) et les
chaînes multi-sauts (`depth ≥ 2`) via
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019).

### 5.2 Des fondations différentes possèdent des hiérarchies d’univers différentes {#5-2-different-foundations-have-different-universe-hierarchies}

`ZfcTwoInacc` modélise les univers au moyen de deux cardinaux fortement
inaccessibles (`κ₁ < κ₂`), tandis que `Cic`, `Mltt` et `Hott` portent des
disciplines distinctes de cumulativité et de polymorphisme d’univers.
Mélanger des hypothèses d’univers entre fondations sans interprétation
explicite produit des raisonnements d’univers non sûrs.

## 6. Auditer les fondations et les citations de cadres {#6-auditing-foundations-and-framework-citations}

Quatre options de `verum audit` inspectent la surface fondationnelle d’un
projet :

- **`verum audit --framework-axioms`** — énumère chaque marqueur
  `@framework(name, "citation")` attaché aux déclarations `axiom`,
  `theorem`, `lemma` et `corollary`, regroupés par nom de cadre :

```text
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).

  Found 4 marker(s) across 2 framework(s):

  ▸ bridge_corpus (1 marker)
    · axiom lift_hott_to_zfc  —  Voevodsky 2014 — simplicial set model of UF  (src/bridges/hott_to_zfc.vr)

  ▸ lurie_htt (3 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7  (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9  (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2    (src/category.vr)
```

- **`verum audit --foundation-profiles`** — classe chaque citation
  `@framework(...)` dans sa fondation logique sous-jacente
  (`FoundationProfile` dans `verum_kernel::foundation_profile`), affiche
  les décomptes par fondation et les noms de cadres non résolus, signale les
  paires incompatibles (comme UIP ⊥ univalence) et écrit
  `target/audit-reports/foundation-profiles.json`.
- **`verum audit --framework-conflicts`** — vérifie les noms de cadres cités
  distincts vis-à-vis de la matrice d’incompatibilités connue et sort avec
  un code non nul en cas de conflit.
- **`verum audit --arch-corpus`** — rapporte l’étiquette
  `@arch_module(foundation: ...)` déclarée de chaque cog annoté aux côtés
  des violations inter-cogs `AP-005` / `AP-019` dans
  `target/audit-reports/arch-corpus.json`.

## 7. Fondations personnalisées {#7-custom-foundations}

Les projets nécessitant une fondation en dehors des six profils canoniques
construisent `Foundation.CustomFoundation(name, framework_corpus)` côté
Verum (reflétant `verum_kernel::arch::Foundation::Custom { name,
framework_corpus }`) :

```verum
mount core.architecture.types.{Foundation, foundation_tag};

public fn lambda_pi_foundation() -> Foundation {
    Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — lambda-Pi calculus modulo",
    )
}
```

Les fondations personnalisées :

- portent à la fois un `name` lisible par l’humain et une citation
  `framework_corpus`, et rendent l’étiquette `"custom"` via
  `foundation_tag` ;
- sont **opaques** pour `foundation_directly_subsumed_by` — toute
  composition avec une autre fondation requiert un pont explicite ;
- déclenchent
  [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  lorsqu’elles sont associées à `Lifecycle.Theorem(...)` sans champ
  `declarations.anchoring` explicite (puisque les fondations personnalisées
  se situent hors des six profils du domaine CHL).

**Limitation de l’analyseur syntaxique :**
`verum_kernel::arch_parse::parse_foundation` accepte les six variantes
canoniques nues (`ZfcTwoInacc`, `Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`)
dans `@arch_module(foundation: ...)`. Les cogs opérant sous une fondation
personnalisée citent leur corpus externe via
`@framework(<corpus>, "<citation>")` aux côtés de la valeur programmatique
`Foundation.CustomFoundation(...)`.

## 8. Anti-patrons liés aux fondations {#8-foundation-anti-patterns}

Quatre anti-patrons imposent la discipline des fondations à travers les
déclarations, les corps et les graphes inter-cogs :

| Anti-patron | Portée | Déclencheur |
|-------------|--------|-------------|
| [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) | Composition directe | Composition de deux cogs dont les fondations ne sont ni égales ni directement subsumées (`Mltt → Cic`, `Hott → Cubical`) sans pont |
| [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) | Multi-sauts (`depth ≥ 2`) | Une chaîne transitive `composes_with` atteint une fondation incompatible sans pont |
| [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023) | Déclaration ↔ citation | La `Shape.foundation` déclarée contredit les axiomes de cadre cités (prédicat du noyau exercé par les tests/sondes ; `foundation_forgeries` pas encore câblé dans le compilateur/CLI) |
| [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) | Déclaration ↔ corps | Le corps cite des constructions issues d’une fondation étrangère non directement subsumée par `Shape.foundation` |

En outre,
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
exige de tout cog `Theorem` `[T]` situé hors des six fondations du domaine
CHL qu’il déclare explicitement `declarations.anchoring`.

## 9. Exemple commenté — projet multi-fondations {#9-worked-example-multi-foundation-project}

Un projet combinant un cog de production ancré en ZFC, un cog de recherche
ancré en HoTT et un pont de corpus explicite :

```verum
// Cog de production — ancré en ZFC
@arch_module(
    lifecycle:  Lifecycle.Definition,
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// Cog de recherche — ancré en HoTT
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// Cog pont — citation de cadre explicite
@arch_module(
    lifecycle:  Lifecycle.Postulate("Voevodsky 2014 · simplicial set model"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.bridges.hott_to_zfc;

@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model (Hott → ZfcTwoInacc)")
public axiom interpret_hott_in_zfc() -> Bool;
```

`verum audit --arch-corpus` énumère la fondation déclarée de chaque cog
(signalant les pairs inter-fondations non pontés via `AP-005` / `AP-019`),
tandis que `verum audit --framework-axioms` et
`verum audit --foundation-profiles` exposent la citation porteuse
`@framework(bridge_corpus, ...)`. (`@arch_corpus(foundation_bridges: ...)`
est analysé par `verum_kernel::arch_parse::parse_arch_corpus` dans les
tests du noyau et n’est pas encore câblé pour supprimer `AP-005` dans la
CLI.)

## 10. Références croisées {#10-cross-references}

- [Primitive Lifecycle](./lifecycle.md) — la taxonomie CVE à 7 symboles qui
  se compose aux côtés de `Foundation`.
- [Primitive Stratum](./stratum.md) — la strate d’admissibilité logique
  associée à `Foundation`.
- [Shape](./shape.md) — le porteur agrégé.
- [Anti-patron AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005).
- [Anti-patron AP-019 FoundationDowngrade](../anti-patterns/articulation.md#ap-019).
- [Anti-patron AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023).
- [Anti-patron AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026).
- [Vérification → axiomes de cadres](../../verification/framework-axioms.md)
  — la machinerie de citation et d’inventaire `@framework(...)`.
- [Vérification → tour de réflexion](../../verification/reflection-tower.md)
  — la hiérarchie métathéorique à laquelle participe `Foundation`.
