---
sidebar_position: 15
title: "Auto-application — ATS-V annoté par ATS-V"
description: "ATS-V se type lui-même. Chaque primitive du système de types architecturaux est déclarée dans un cog Verum dont la propre ModuleShape est vérifiée par ce même vérificateur de types architecturaux."
slug: "/fr/docs/architecture-types/self-application"
locale: "fr"
canonicalId: "architecture-types/self-application"
canonicalSha256: "a4b641d7a7935b9e"
---

# Auto-application — ATS-V annoté par ATS-V {#self-application-ats-v-annotated-by-ats-v}

Une revendication de correction dans un système qui en classe d'autres est
plus forte lorsque *le système survit à sa propre classification*. Un système
de types architecturaux incapable d'annoter ses propres primitives est plus
faible que les artefacts qu'il prétend régir.

ATS-V est **auto-applicable**. Chaque primitive du système de types
architecturaux — `Capability`, `Boundary`, `Composition`, `Lifecycle`,
`Foundation`, `Tier`, `MsfsStratum` et `CveClosure`, agrégées dans
`ModuleShape` (miroir de `verum_kernel::arch::Shape` côté noyau) — est
déclarée dans des modules Verum dont les propres formes `@arch_module(...)`
sont vérifiées par ce même vérificateur de types architecturaux.

Cette page documente l'auto-application : quel cog déclare les types d'ATS-V,
ce que sa forme revendique, comment la récursion est ancrée sans circularité
et ce que `verum audit --arch-corpus` consigne.

## 1. Le cog qui déclare ATS-V {#1-the-cog-that-declares-ats-v}

Les primitives d'ATS-V résident dans `core.architecture.types`. Sa véritable
déclaration `@arch_module(...)` et ses montages dans `core/architecture/types.vr`
sont les suivants :

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;

mount core.prelude.{Maybe, List, Text};
mount core.io.{File};

public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);

public type Boundary is {
    messages_in: List<MessageType>,
    messages_out: List<MessageType>,
    capability_handoff: List<Capability>,
    invariants: List<BoundaryInvariant>,
    wire_encoding: WireEncoding,
    physical_layer: BoundaryPhysicalLayer,
};

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

`core.architecture.types` — comme les modules frères sous `core/architecture/`
(`mod`, `types`, `capability_ontology`, `mtac`, `counterfactual`,
`adjunction`, `yoneda`, `composition`, `corpus`, `phase`, `parse`) —
se déclare en `Lifecycle.Definition`, `Foundation.ZfcTwoInacc` et
`MsfsStratum.LFnd` (`anti_patterns` écrit `@arch_module(lifecycle = Lifecycle.Definition)`
et hérite des valeurs par défaut `Foundation.ZfcTwoInacc` et `MsfsStratum.LFnd`
de `Shape::default_for_unannotated()`). Cette discipline
d'auto-attestation s'étend à toute la bibliothèque standard : **100 %** des
fichiers `.vr` portant un module sous `core/` comportent des déclarations
`@arch_module(...)`, imposées structurellement par
`pin_universal_arch_module_coverage_in_core` dans
`crates/verum_kernel/tests/k_arch_v_alignment.rs`. Le compilateur vérifie ces
revendications par rapport à chaque module exactement comme il vérifie tout
autre cog annoté.

## 2. La discipline — aucune échappatoire privilégiée {#2-the-discipline-no-privileged-escape}

Il n'existe **aucune issue de secours privilégiée**. Le vérificateur de types
architecturaux qui valide le code applicatif valide également
`core.architecture.types` et les modules voisins `core.architecture.*`. Toute
violation de forme dans les modules ATS-V de la bibliothèque standard remonte
par le même pipeline de diagnostic que le code utilisateur.

Trois conséquences concrètes :

1. **Honnêteté de cycle de vie au niveau Definition.** Parce que
   `core.architecture.types` définit des types et des fonctions auxiliaires sur
   données pures plutôt que de revendiquer un théorème autonome appuyé sur un
   corps de preuve externe, il déclare `Lifecycle.Definition` (`[D]`) — en
   accord avec la taxonomie CVE où les définitions sont constructibles et
   exécutables avec une vérification triviale.
2. **Cohérence de fondation par rapport aux montages.** Sa déclaration
   `Foundation.ZfcTwoInacc` est vérifiée par rapport à son pair monté
   (`core.io`), qui occupe également `ZfcTwoInacc`.
3. **Discipline du graphe inter-cogs.** Les modules en aval dans
   `core.architecture` — dont `anti_patterns`, `composition`, `corpus`,
   `phase`, `mtac`, `counterfactual`, `adjunction` et `yoneda` — montent
   proprement `core.architecture.types` sans cycles (`AP-003`) ni régressions
   de cycle de vie (`AP-009`).

## 3. Pourquoi l'auto-application dépasse l'esthétique {#3-why-self-application-is-more-than-aesthetics}

Une primitive dont ATS-V lui-même a besoin mais qu'il ne peut pas exprimer
dans sa propre surface signalerait un vocabulaire incomplet. L'auto-application
vérifie que les primitives canoniques suffisent pour décrire les propres
modules d'ATS-V.

Trois vérifications concrètes :

### 3.1 Test : ATS-V peut-il exprimer son propre caractère fondationnel ? {#3-1-test-can-ats-v-express-its-own-foundational-character}

`core.architecture.types` déclare `Foundation.ZfcTwoInacc` et
`MsfsStratum.LFnd`. Aucune variante spéciale de fondation ou de strate n'est
nécessaire pour typer les propres modules d'ATS-V.

### 3.2 Test : ATS-V peut-il exprimer sa propre discipline de capacités ? {#3-2-test-can-ats-v-express-its-own-capability-discipline}

`core.architecture.types` définit des types de données purs et des fonctions
auxiliaires totales (`tier_tag`, `tier_compatible_with`, `lifecycle_rank`,
`stratum_is_admissible`, `foundation_directly_subsumed_by` et des ancrages de
correction) sans exposer ni exiger de capacités ambiantes. Omettre `exposes` et
`requires` (qui prennent par défaut des listes vides avec des indicateurs de
présence non renseignés dans `CapabilityFieldPresence`) l'exprime directement.

### 3.3 Test : ATS-V peut-il exprimer ses propres règles de composition ? {#3-3-test-can-ats-v-express-its-own-composition-rules}

`core.architecture.types` monte `core.io` et est monté par les autres
sous-modules `core.architecture.*`. Le graphe de composition acyclique standard,
la compatibilité des fondations et les règles d'ordonnancement de cycle de vie
typent ces relations sans exemption.

## 4. Ancrer la récursion sans circularité {#4-the-recursion-grounded-by-lifecycle-theorem}

L'auto-application serait circulaire si la correction du vérificateur dépendait
de l'exécution des définitions Verum mêmes qu'il est en train de vérifier. La
récursion est ancrée par deux frontières structurelles :

1. **`Lifecycle.Definition` évite les revendications de preuve circulaires.**
   `core.architecture.types` déclare `[D]` Definition plutôt qu'un théorème
   `[T]` autoréférentiel non ancré. Ses ancrages de correction sur données
   pures (`lifecycle_rank_strict_order_holds`,
   `stratum_l_abs_unique_inadmissible`,
   `foundation_canonical_inclusions_hold`, `tier_check_runs_nothing`) sont des
   fonctions totales décidables sur ces définitions.
2. **La base de vérification de confiance est indépendante.** Les types de
   surface d'ATS-V résident en Verum (`core/architecture/*.vr`), tandis que
   l'analyseur architectural, l'algèbre de composition et le vérificateur
   d'anti-patrons sont implémentés en Rust dans
   `crates/verum_kernel/src/arch*.rs`. Le noyau Rust est auditable
   indépendamment, et les modules Verum reflètent ses types.

La récursion relève donc de l'*autodescription* (les modules de surface d'ATS-V
portent des annotations ATS-V valides vérifiées par le compilateur) plutôt que
d'un *auto-amorçage* circulaire (le noyau ne s'appuie pas sur le miroir Verum
pour se valider lui-même).

## 5. La perspective des sept couches CVE {#5-the-cve-seven-layer-perspective}

L'auto-application est une question de niveau CVE-L6 : *le cadre satisfait-il
la discipline C-V-E lorsqu'il s'applique à lui-même ?* Voir
[CVE — hygiène d'articulation](./cve/articulation-hygiene.md)
pour les règles d'interdiction de registre L6.

Pour `core.architecture.types` au niveau `[D]` Definition :

- **C (Constructible) :** les primitives et les fonctions auxiliaires sur
  données pures sont réalisées directement en tant que types et fonctions Verum.
- **V (Vérifiable) :** le module est vérifié par ATS-V lors de la compilation
  et verrouillé face au noyau Rust par des tests d'alignement.
- **E (Exécutable) :** les types et les fonctions auxiliaires sur données pures
  se compilent et s'exécutent comme du code standard de la bibliothèque Verum.

## 6. L'enregistrement dans la chronique d'audit {#6-the-audit-chronicle-s-record}

`verum audit --arch-corpus` parcourt chaque fichier `.vr` annoté du projet et
de `core/`, construit le graphe global des montages inter-cogs, exécute
`check_all_anti_patterns` par cog et écrit
`target/audit-reports/arch-corpus.json`. Chaque entrée de cog dans `cogs` suit
le schéma émis par `audit_arch_corpus_with_format` :

```json
{
  "cog": "core.architecture.types",
  "foundation": "zfc_two_inacc",
  "stratum": "l_fnd",
  "lifecycle_tag": "definition",
  "mount_count": 2,
  "annotated_mount_count": 1,
  "violation_count": 0,
  "violations": []
}
```

Le rapport englobant consigne `schema_version`, `kernel_version`, `discipline`
(`"ats_v_arch_corpus"`), `load_bearing` (`true` ssi
`total_violation_count == 0`), `annotated_cog_count`, `total_violation_count`,
`violations_by_code` et `cogs`. Le rapport de corpus applique à
`core.architecture.types` exactement le même schéma et les mêmes contrôles de
violation qu'à tout autre cog annoté — il n'existe aucun drapeau d'exemption
spécial.

## 7. Le miroir côté noyau {#7-the-kernel-side-mirror}

Les modules `core.architecture.*` côté Verum reflètent les modules Rust situés
sous `crates/verum_kernel/src/arch*.rs` (`arch`, `arch_parse`,
`arch_anti_pattern`, `arch_composition`, `arch_corpus`, `arch_phase`,
`arch_mtac`, `arch_counterfactual`, `arch_adjunction`, `arch_yoneda`). La suite
d'alignement inter-côtés dans `crates/verum_kernel/tests/k_arch_v_alignment.rs`
vérifie les listes de variantes, les fonctions auxiliaires, les entrées de
l'ontologie des capacités et les noms d'axiomes de décharge du noyau sur les
deux côtés.

Le côté noyau est la *base de confiance* qui exécute la vérification
architecturale ; le côté Verum est la *surface d'auto-application* accessible
aux bibliothèques Verum et à l'outillage d'audit. Toute divergence entre les
deux se manifeste par un échec dans `k_arch_v_alignment`.

## 8. La clôture finale {#8-the-final-closure}

L'auto-application referme la discipline du cadre : chaque cog annoté déclare
sa `ModuleShape`, le noyau vérifie cette forme par rapport au catalogue des
anti-patrons, et les violations remontent sous forme de diagnostics codés RFC
(`ATS-V-AP-NNN`). ATS-V inclut ses propres modules de la bibliothèque standard
dans ce contrôle plutôt que de les en exempter.

## 9. Références croisées {#9-cross-references}

- [Aperçu de l'architecture comme types](./index.md) — le cadre appliqué au
  code utilisateur.
- [Les huit primitives architecturales](./primitives/overview.md) — l'ensemble
  canonique mis à l'épreuve par l'auto-application.
- [CVE — hygiène d'articulation](./cve/articulation-hygiene.md) — la discipline
  d'interdiction de registre L6 à laquelle satisfait l'auto-application.
- [Protocole d'audit](./audit-protocol.md) — le flux de travail d'audit et les
  rapports de corpus.
