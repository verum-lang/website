---
sidebar_position: 15
title: "Auto-application — ATS-V annoté par ATS-V"
description: "ATS-V se type lui-même. Chaque primitive du système de types architecturaux est déclarée dans un cog Verum dont la propre Shape est vérifiée par ce même vérificateur de types architecturaux."
slug: "/fr/docs/architecture-types/self-application"
locale: "fr"
canonicalId: "architecture-types/self-application"
canonicalSha256: "12837c3db477460e"
---

# Auto-application — ATS-V annoté par ATS-V {#self-application-ats-v-annotated-by-ats-v}

Une revendication de correction dans un système qui en classe d'autres
n'est porteuse que lorsque *le système survit à sa propre classification*.
Un système de types incapable de se typer lui-même ; un cadre de
vérification incapable de vérifier sa propre correction ; un système de
types architecturaux incapable d'annoter ses propres primitives — chacun
est, par construction, plus faible que les artefacts qu'il prétend régir.

ATS-V est **auto-applicable**. Chaque primitive du système de types
architecturaux — `Capability`, `Boundary`, `Composition`, `Lifecycle`,
`Foundation`, `Tier`, `Stratum`, `Shape` — est déclarée dans un cog Verum
dont la propre `Shape` est vérifiée par ce même vérificateur de types
architecturaux.

Cette page documente l'auto-application : quel cog déclare les types
d'ATS-V, ce que sa `Shape` revendique et pourquoi l'auto-application
dépasse l'esthétique — elle constitue le *test* que les primitives d'ATS-V
sont suffisantes.

## 1. Le cog qui déclare ATS-V {#1-the-cog-that-declares-ats-v}

Les primitives d'ATS-V résident dans `core.architecture.types`. La propre
annotation `@arch_module(...)` du cog est la suivante :

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Theorem("v0.1"),
)
module core.architecture.types;

// `Bool`, `Int`, `Maybe`, `List` et `Text` sont intégrés — il n'y a
// aucun `core.prelude` depuis lequel les monter, et aucun `mount` n'est nécessaire.

// =====================================================================
// Les huit primitives architecturales — déclarées ici, vérifiées par ATS-V
// =====================================================================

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

public type Boundary is { ... };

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

// ... les primitives restantes ...
```

Le cog se déclare comme un théorème `[T]`, fondation ZFC + 2-inacc,
strate `LFnd`. Le compilateur vérifie ces revendications par rapport au
corps, exactement comme il le ferait pour tout autre cog annoté.

## 2. La discipline — aucune échappatoire privilégiée {#2-the-discipline-no-privileged-escape}

La discipline cruciale : il n'existe **aucune issue de secours
privilégiée**. Le vérificateur de types architecturaux qui valide le code
applicatif *valide également* `core.architecture.types`. Si le système de
types architecturaux rejette une `Shape`, cela inclut les `Shape`
appartenant à sa propre implémentation.

Trois conséquences concrètes :

1. **Le `Lifecycle` `[T]` du cog exige que chaque fonction publique porte
   `@verify(...)`.** Et c'est le cas — les définitions de types sont des
   déclarations de classe `Definition` dont la décharge est triviale.
2. **La déclaration `Foundation.ZfcTwoInacc` du cog est vérifiée par
   rapport à ses imports.** Il ne monte que `core.prelude` (qui est
   lui-même fondé sur ZFC), de sorte que la discipline de fondation est
   respectée.
3. **La discipline `composes_with` du cog est vérifiée.** Le cog est
   monté par `core.architecture.checks` et par de nombreux autres cogs ;
   le graphe inter-cogs respecte l'ordonnancement de cycle de vie et la
   discipline des capacités.

## 3. Pourquoi l'auto-application dépasse l'esthétique {#3-why-self-application-is-more-than-aesthetics}

Une primitive dont ATS-V lui-même a besoin mais qu'il ne peut pas exprimer
dans sa propre surface est, par construction, une primitive qui
*n'appartient pas* à l'ensemble canonique. L'auto-application est le *test*
que les primitives sont suffisantes.

Trois exemples de tests :

### 3.1 Test : ATS-V peut-il exprimer son propre caractère fondationnel ? {#3-1-test-can-ats-v-express-its-own-foundational-character}

Le cog déclare `Foundation.ZfcTwoInacc` et `MsfsStratum.LFnd`. Ces
primitives suffisent — aucune extension des variantes de `Foundation` ou
de `Stratum` n'est nécessaire pour typer le cog. ✓

### 3.2 Test : ATS-V peut-il exprimer sa propre discipline de capacités ? {#3-2-test-can-ats-v-express-its-own-capability-discipline}

Le cog possède un `exposes` vide et un `requires` vide — il ne fournit que
des définitions de types et n'*effectue* rien. La valeur `[]` (liste
vide) de la primitive `Capability` suffit pour ce cas. ✓

### 3.3 Test : ATS-V peut-il exprimer ses propres règles de composition ? {#3-3-test-can-ats-v-express-its-own-composition-rules}

Le cog monte `core.prelude` et est monté par de nombreux cogs en aval.
La primitive `composes_with` (avec ses règles de conservation des
capacités et du cycle de vie) suffit pour typer le graphe d'imports du
cog. ✓

Si l'un quelconque de ces tests *échouait* — si le cog ne pouvait pas être
typé par ses propres primitives — cela signalerait une primitive
manquante. Les primitives de Verum ont évolué au fil du temps précisément
grâce à de tels tests ; les huit primitives actuelles constituent
l'*ensemble minimal suffisant*.

## 4. La récursion ancrée par Lifecycle.Theorem {#4-the-recursion-grounded-by-lifecycle-theorem}

Un anti-patron potentiel : une régression infinie où la correction du
système de types dépendrait de sa propre correction. Une auto-application
sans ancrage serait circulaire — la revendication `Lifecycle.Theorem` du
cog dépend de la correction du système de types architecturaux, qui est
précisément ce que définit le cog.

La récursion est *ancrée* par deux facteurs :

1. **Le `Lifecycle` est `Theorem("v0.1")`** — une version *précise*. Les
   versions futures pourront être `Theorem("v0.2")`, etc., mais la
   correction de la version actuelle ne dépend pas des versions futures.
2. **La base de confiance est indépendante.** Les primitives d'ATS-V sont
   définies en Verum, mais le *vérificateur* est implémenté en Rust dans
   `verum_kernel::arch`. L'implémentation Rust est auditable
   indépendamment ; les primitives côté Verum forment un *miroir* dont
   l'alignement est verrouillé par des tests côté noyau.

La récursion relève donc de l'*attestation* (le cog atteste de sa propre
`Shape`), et non de l'*auto-amorçage* (le vérificateur ne s'exécute pas
dans le code Verum même qu'il est en train de vérifier).

## 5. La perspective des sept couches CVE {#5-the-cve-seven-layer-perspective}

L'auto-application est une question de niveau CVE-L6 : *le cadre est-il
C-V-E lorsqu'il s'applique à lui-même ?* Voir
[CVE — hygiène d'articulation](./cve/articulation-hygiene.md)
pour la discipline d'interdiction de registre L6.

L'auto-application d'ATS-V répond positivement à L6 :

- **C :** les primitives sont réalisées comme des types Verum — ✓.
- **V :** le cog est vérifié par le système de types architecturaux — ✓.
- **E :** les définitions de types s'extraient trivialement — ✓.

Tous trois à L6. Le cadre survit à l'auto-application.

## 6. L'enregistrement dans la chronique d'audit {#6-the-audit-chronicle-s-record}

`verum audit --arch-corpus` inclut `core.architecture.types` dans son
inventaire. L'entrée du cog est la suivante :

```json
{
  "cog":         "core.architecture.types",
  "lifecycle":   { "variant": "Theorem", "since": "v0.1", "rank": 6 },
  "foundation":  "ZfcTwoInacc",
  "stratum":     "LFnd",
  "at_tier":     "Aot",
  "exposes":     [],
  "requires":    [],
  "composes_with": [],   // valeur par défaut permissive
  "self_attesting": true
}
```

Le champ `self_attesting: true` est informatif — il signale les cogs qui
contribuent à la propre implémentation d'ATS-V. Les auditeurs inspectent
ces cogs avec une attention particulière parce que leurs `Shape` sont
porteuses pour le reste de l'audit.

## 7. Le miroir côté noyau {#7-the-kernel-side-mirror}

Le module `core.architecture.types` côté Verum dispose d'un miroir côté
noyau dans le module `arch` du noyau de confiance. Les deux sont maintenus
synchronisés par la suite de tests du noyau — chaque variante ajoutée d'un
côté possède une variante correspondante de l'autre.

Ce miroir constitue lui-même un artefact architectural. Le côté noyau
représente la *base de confiance* (le noyau qui exécute les contrôles) ;
le côté Verum représente la *surface d'auto-application* (les définitions
de types que le noyau examine). Toute dérive entre les deux se manifeste
par un échec de test dans la suite de tests du noyau.

Cette discipline a été maintenue sans dérive à travers de multiples
révisions. Les nouvelles primitives — lorsque ATS-V est passé de six à
huit primitives — ont été ajoutées des deux côtés de manière synchrone, la
suite de tests garantissant la parité.

## 8. La clôture finale {#8-the-final-closure}

L'auto-application referme le cadre. ATS-V affirme : *chaque cog déclare
sa Shape ; la Shape est vérifiée ; les défauts remontent sous forme de
diagnostics codés RFC*. Le cadre s'inclut lui-même dans « chaque cog » —
et il survit à la vérification.

Cette clôture est ce qui rend ATS-V apte à servir de fondation plutôt que
de simple convention. Un cadre exempté de sa propre discipline est, par
construction, plus faible que sa propre discipline. ATS-V n'en est pas
exempté.

## 9. Références croisées {#9-cross-references}

- [Aperçu de l'architecture comme types](./index.md) — le cadre appliqué
  au code utilisateur.
- [Les huit primitives architecturales](./primitives/overview.md) —
  l'ensemble canonique mis à l'épreuve par l'auto-application.
- [CVE — hygiène d'articulation](./cve/articulation-hygiene.md) — la
  discipline d'interdiction de registre L6 à laquelle satisfait
  l'auto-application.
- [Protocole d'audit](./audit-protocol.md) — la chronique d'audit qui
  consigne l'auto-attestation.
