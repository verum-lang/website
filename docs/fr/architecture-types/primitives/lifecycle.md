---
sidebar_position: 5
title: "Lifecycle — taxonomie CVE à 7 symboles"
description: "Comment Verum code la maturité de chaque artefact architectural : neuf variantes projetées sur les sept glyphes canoniques CVE."
slug: "/fr/docs/architecture-types/primitives/lifecycle"
locale: "fr"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "c7cc88da55b2c27d"
---

# Lifecycle — taxonomie CVE à 7 symboles {#lifecycle-cve-7-symbol-taxonomy}

Chaque cog Verum déclare son `Shape.lifecycle` — la position de
l'artefact dans la
[taxonomie CVE à sept symboles](../cve/seven-symbols.md). La
déclaration est lue par la machinerie d'audit, par le linter, par le
catalogue d'anti-motifs du compilateur et par la surface à double
auditoire qui restitue aussi bien les vues destinées aux développeurs
que celles destinées aux auditeurs.

Cette page constitue la référence opérationnelle. Pour l'histoire
conceptuelle derrière les sept symboles, lire
[CVE — Constructif / Vérifiable / Exécutable](../cve/overview.md) ;
pour la table des glyphes canoniques, lire
[CVE — sept symboles canoniques](../cve/seven-symbols.md). Cette page
présuppose la lecture des deux.

## 1. La variante Lifecycle {#1-the-lifecycle-variant}

```verum
public type ConfidenceLevel is
    | Low | Medium | High;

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

Neuf variantes — sept d'entre elles sont les glyphes canoniques CVE ;
deux (`Plan` et `Obsolete`) sont des variantes héritées d'ATS-V
conservées pour la rétrocompatibilité.

| Variante | Glyphe CVE | Rang | Admissible dans un corpus mature ? |
|----------|------------|------|------------------------------------|
| `Theorem(since)` | `[T]` | 6 | oui |
| `Definition` | `[D]` | 5 | oui |
| `Conditional(conditions)` | `[C]` | 5 | oui |
| `Postulate(citation)` | `[P]` | 4 | oui |
| `Plan(target_completion)` | (hérité) | 3 | déconseillé |
| `Hypothesis(confidence)` | `[H]` | 2 | uniquement avec `@plan(...)` |
| `Interpretation(reason)` | `[I]` | 1 | non — signalé en mode strict |
| `Retracted(reason, repl)` | `[✗]` | 0 | non — toute citation produit une erreur |
| `Obsolete(reason, repl)` | (hérité) | 0 | non — remplacer avant suppression |

## 2. Sites de déclaration {#2-declaration-sites}

Un cog déclare `Lifecycle` exactement une fois, dans l'attribut
`@arch_module(...)` posé sur son instruction `module …;` :

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Theorem("v1.0"),
)
module my_app.checkout;
```

Deux corollaires :

1. **Un seul `Lifecycle` par cog.** `Lifecycle` n'est pas un attribut
   par fonction. La granularité au niveau des fonctions s'exprime via
   `@verify(strategy)` (l'échelle de vérification) et via les macros
   `@plan(...)` / `@retracted(...)` qui encadrent des déclarations au
   sein d'un cog par ailleurs mature.
2. **`Lifecycle` est obligatoire dans les cogs `strict: true`.** Un
   cog qui définit `strict: true` *doit* déclarer un `Lifecycle`. Par
   défaut (lorsque `strict` est omis ou vaut `false`), un `Lifecycle`
   manquant est traité comme `Lifecycle.Plan("unspecified")` — une
   valeur par défaut permissive adaptée au développement en cours.

## 3. Ordre sur `Lifecycle` et discipline de citation {#3-lifecycle-ordering-and-citation-discipline}

L'ensemble partiellement ordonné (*poset*) sur `Lifecycle` est
*structurant* dans le système de types. L'anti-motif
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
applique une règle unique :

> Un cog doté d'un `Lifecycle` de rang R ne peut citer que des cogs
> dotés d'un `Lifecycle` de rang ≥ R.

Autrement dit : un cog `[T]` Theorem peut citer des cogs `[T]`, `[D]`,
`[C]`, `[P]` — mais *pas* des cogs `[H]`, `[I]`, `[✗]`. Cette
discipline garantit que « les artefacts matures dépendent d'artefacts
matures » ; un cog `[T]` qui cite un cog `[H]` Hypothesis n'est en
réalité aussi solide qu'un `[H]`, alors que le développeur affirme
qu'il est `[T]` — le vérificateur de types rejette cette incohérence.

Un piège courant : la régression de cycle de vie *transitive*. Un cog
`[T]` importe un cog `[D]` Definition qui importe lui-même un cog
`[H]` Hypothesis. La relation directe est valide (`[T] → [D]`, tous
deux de rang ≥ 5), mais la chaîne transitive révèle que le `[T]`
repose en définitive sur un `[H]`. L'anti-motif
[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)
parcourt le graphe d'importation et signale la chaîne.

## 4. Guide opérationnel variante par variante {#4-variant-by-variant-operational-guide}

Chaque variante dispose d'une discipline recommandée précisant *quand
l'utiliser*, *quels attributs additionnels ajouter* et *comment la
faire mûrir*.

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**Quand :** le cog est entièrement prouvé, chaque fonction publique
porte `@verify(certified)` (ou plus fort) et le corpus de preuves a
été revérifié par le noyau de confiance.

**Attributs compagnons :** `@verify(certified)` sur chaque fonction
publique ; facultativement des marqueurs `@framework(...)` pour les
axiomes cités. En **mode strict**, le cog DOIT également déclarer :

- `declarations.purpose: Some(Purpose { ... })` — seuils déclarés
  bornant l'audit
  ([`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)) ;
- `declarations.substrate: Some(CognitiveSubstrate.AnalyticDecompositional)` —
  divulgation du substrat cognitif
  ([`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)) ;
- `declarations.anchoring: Some(FormalAnchoring.CurryHowardLawvere)` —
  requis uniquement lorsque `Foundation` est **hors** du domaine CHL
  `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`
  ([`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)).

**L'acception de l'axe E.** Un `[T]` Theorem exige E au sens de
**`StructuralReadiness`**, selon
[la spécification cve-architecture §2.3.0](../cve/three-axes.md#three-senses).
« S'exécute actuellement en production » et « s'est exécuté par le
passé » sont des concepts colocalisés mais distincts ; les confondre
constitue une collision de registres.

**Application.** Déclarer `Theorem(…)` sans un triplet CVE entièrement
fermé constitue une **erreur de compilation quel que soit le drapeau
`strict`** — [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010)
se déclenche au niveau Erreur parce que `[T]` est un engagement CVE⁺
inconditionnel. C'est pourquoi les propres en-têtes de la bibliothèque
standard utilisent `Definition` par défaut : un module qui définit sa
surface et ne revendique aucune preuve le déclare ainsi, et ne passe à
`Postulate` / `Conditional` / `Theorem` qu'avec les preuves que le
statut désigne.

**Chemin de maturation :** aucun — `[T]` est le statut terminal. Pour
*rétracter* un `[T]`, effectuer la transition vers
`Retracted("reason", Some(replacement))`.

**Exemple :**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    strict: true,
    declarations: ShapeDeclarations {
        purpose: Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true)
{ … }
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**Quand :** le cog établit une *frontière* — types, entrées
d'ontologie de capacités, constantes de configuration. Il n'y a pas de
théorème à prouver ; les définitions SONT le contenu.

**Attributs compagnons :** `@derive(...)` pour les dérivations de
protocoles/traits, `@repr(C)` pour les enregistrements pertinents en
FFI.

**Chemin de maturation :** aucun — `Definition` est terminal. Si la
frontière nécessite une preuve (p. ex. satisfiabilité de raffinements),
le cog passe à `Theorem` une fois les preuves ajoutées.

**Exemple :**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**Quand :** le cog est entièrement prouvé *sous les hypothèses
énumérées*. En dehors de ces hypothèses, le cog est indéfini. Utile
lorsque la preuve repose sur des invariants externes (garanties du
système d'exploitation, comportements matériels, standards
cryptographiques).

**Attributs compagnons :** `@verify(formal)` est typique ; des
marqueurs `@condition(...)` peuvent épingler des conditions
individuelles aux sites d'appel.

**Chemin de maturation :** décharger les conditions (passer à `[T]`) ou
rétrograder vers `[H]` si les conditions ne peuvent pas être
satisfaites.

**Exemple :**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
        "process has CWD permissions on the target tree",
    ]),
)
module my_app.fs.canonical;
```

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**Quand :** le cog est accepté *sans* preuve interne, sur la foi d'une
citation externe : un article évalué par les pairs, un corpus de
preuves publié ou un axiome de décharge noyau.

**Attributs compagnons :** `@framework(name, "citation")` ou
`@kernel_discharge` sont obligatoires ; la barrière d'audit les
énumère.

**Chemin de maturation :** typiquement terminal. Pour « internaliser »
un postulat (remplacer la confiance externe par une preuve interne),
passer à `[C]` ou `[T]` et retirer la citation de cadre.

**Exemple :**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
module my_app.crypto.security_arguments;
```

### 4.5 `Plan(target_completion: Text)` — *(hérité)* {#4-5-plan-targetcompletion-text-legacy}

**Quand :** travail engagé, pas encore implémenté. Distinct de `[P]`
Postulate (qui s'appuie sur une citation).

**Pourquoi conservé.** Des cogs dans le corpus existant citent déjà
des entrées de cycle de vie `Plan(...)` ; supprimer la variante
casserait ces citations. Conservée comme forme héritée en attendant un
futur RFC qui fusionnera `Plan` dans `Hypothesis(...)` accompagné de
l'attribut `@plan(...)`.

**Recommandation de remplacement.** Le nouveau code DEVRAIT préférer
`Hypothesis(ConfidenceLevel.X)` accompagné de `@plan(target: "...",
milestones: [...])` — la même intention (« engagé mais non implémenté »)
exprimée au moyen de la paire de maturation canonique.

**Traitement à l'audit.** Avertissement de lint, pas d'erreur. La
barrière d'audit signale les déclarations `Plan(...)` comme « legacy »
dans la sortie du bundle d'audit mais ne bloque pas la publication. Une
dispense par cog `@suppress("legacy_lifecycle")` existe pour les cogs
disposant d'un plan de migration documenté.

**Attributs compagnons :** `@plan(target: "...", milestones: [...])`.

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**Quand :** spéculation. Le cog est en cours de conception active, sans
implémentation, sans preuve, sans tests. DOIT porter un plan de
maturation ; une hypothèse sans attribut `@plan(...)` déclenche
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).

**Attributs compagnons :** `@plan(target: ..., milestones: [...])`.

**Chemin de maturation :** à mesure que le cog mûrit, effectuer la
transition vers :

- `Conditional(...)` dès que la preuve existe sous hypothèses ; ou
- `Theorem(...)` dès que la preuve existe inconditionnellement ; ou
- `Retracted(...)` si le pari ne porte pas ses fruits.

**Exemple :**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(
    target:     "v0.5",
    milestones: ["spec drafted", "POC built", "verified", "shipped"],
)
module my_app.experimental.zk_proof;
```

### 4.7 `Interpretation(reason: Text)` — `[I]` {#4-7-interpretation-reason-text-i}

**Quand :** le cog a été mis par écrit mais n'a été ni réalisé, ni
vérifié, ni extrait. *Uniquement transitoire*. Un corpus mature
contient zéro entrée `[I]` — toute `Interpretation` doit soit mûrir
vers un statut supérieur, soit être supprimée avant que le corpus ne
soit livré.

En mode `strict: true`, une annotation `Interpretation` déclenche
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).

**Chemin de maturation :** effectuer la transition dès que l'artefact
acquiert un contenu C, V ou E.

**Pourquoi cela existe :** lors de l'exploration, certains artefacts
sont rédigés avant qu'aucun des axes C/V/E ne soit réalisé. Nommer le
statut `[I]` plutôt que « todo » ou « brouillon » force une transition
explicite plutôt qu'une dégradation silencieuse.

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**Quand :** l'artefact a été délibérément retiré — réfuté, déprécié,
exclu du périmètre. L'enregistrement est préservé comme *exemple
négatif* dans la chronique d'audit.

Citer un cog `[✗]` produit une erreur à la compilation
([`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)).

**Attributs compagnons :** `@retracted_as_of(date: "YYYY-MM-DD")`
épingle facultativement la date de rétractation pour la chronologie
d'audit.

**Exemple :**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Some("my_app.crypto.aes256_gcm"),
    ),
)
@retracted_as_of(date: "2024-03-15")
module my_app.crypto.des_legacy;
```

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(hérité)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**Quand :** programmé pour suppression. *Moins* strict que `[✗]`
Retracted : l'artefact fonctionne encore mais est appelé à être
remplacé.

**Pourquoi conservé.** Un stade de cycle de vie de suppression
progressive est véritablement utile — `Retracted` signifie « ne pas
citer », `Obsolete` signifie « encore appelable, mais citez le
remplacement à l'avenir ». Des cogs existants utilisent `Obsolete`
pour des chemins de migration progressifs lorsque casser les appelants
en une seule version serait impraticable. Conservé en attendant un
futur RFC qui fusionnera `Obsolete` dans `Retracted` avec une
annotation `@migration_window(release: "...")`.

**Recommandation de remplacement.** Le nouveau code DEVRAIT préférer
`Retracted(reason, Some(replacement))` pour les retraits explicites.
Pour les chemins de migration où l'artefact doit rester appelable
pendant un ou plusieurs cycles de version avant sa suppression finale,
documentez explicitement la fenêtre dans le champ `reason` et
utilisez `Retracted(...)` avec le pointeur de remplacement — la
plupart des consommateurs liront `reason` et migreront.

**Traitement à l'audit.** Avertissement de lint, pas d'erreur. Les cogs
déclarant `Obsolete(...)` sont répertoriés dans la section
`legacy_status` du bundle d'audit ; la barrière d'audit émet un
avertissement mais ne bloque pas la publication. Citer un cog
`Obsolete(...)` est autorisé à la compilation (contrairement à
`Retracted` qui produit AP-033).

## 5. Synthèse des vérifications à la compilation {#5-compile-time-checks-summary}

Le compilateur Verum applique les vérifications suivantes liées à
`Lifecycle` :

| Vérification | Anti-motif | Moment du déclenchement |
|--------------|------------|-------------------------|
| Le cog citant a un rang inférieur au cog cité | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) | citation directe |
| Une chaîne de citations expose un maillon de rang faible | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) | parcours transitif |
| Citation d'un cog `[✗]` | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) | citation directe |
| `[H]` Hypothesis sans `@plan` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) | site de déclaration |
| `[I]` Interpretation avec `strict: true` | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) | site de déclaration |
| `Lifecycle` manquant sur un cog `strict: true` | `ATS-V-LIFECYCLE-MISSING` (erreur de déclaration) | site de déclaration |
| Cog `Lifecycle.Theorem` dont le corps manque de `@verify(...)` | `ATS-V-LIFECYCLE-UNDERSPECIFIED` | site de déclaration |

Toutes ces vérifications sont émises à la *compilation*. Il n'y a
aucun coût à l'exécution.

## 6. Énumération lors de l'audit {#6-audit-time-enumeration}

`verum audit --arch-corpus` énumère chaque cog annoté avec son
glyphe CVE, son rang et son graphe de citations. La sortie convient à
l'archivage dans les chroniques d'audit :

```
$ verum audit --arch-corpus

corpus: 267 annotated cogs
  [T] Theorem        : 89   (33%)
  [D] Definition     : 121  (45%)
  [C] Conditional    : 31   (11%)
  [P] Postulate      : 17   (6%)
  Plan (legacy)      : 4    (1%)
  [H] Hypothesis     : 4    (1%)
  [I] Interpretation : 0    (0%)  ✓ mature corpus
  [✗] Retracted      : 1    (0%)
  Obsolete (legacy)  : 0    (0%)

regression edges: 0   (✓ Lifecycle poset honoured)
retracted citations: 0   (✓ no [✗] cited)

audit duration: 1.4s
```

Le badge « mature corpus » apparaît lorsque le nombre de `[I]` est
nul. Un décompte non nul de `[I]` en mode `strict` provoque un échec de
compilation ; en mode permissif, c'est un avertissement indicatif.

## 7. Accès programmatique {#7-programmatic-access}

La variante `Lifecycle` expose ces méthodes utilisées par le pipeline
d'audit et par l'outillage :

- `lifecycle.tag()` — retourne une chaîne stable à un seul jeton
  (`"theorem"`, `"definition"`, `"conditional"`, `"postulate"`,
  `"plan"`, `"hypothesis"`, `"interpretation"`, `"retracted"`,
  `"obsolete"`).
- `lifecycle.cve_glyph()` — retourne le glyphe canonique sous forme de
  chaîne (`"T"`, `"D"`, `"C"`, `"P"`, `"Plan"`, `"H"`, `"I"`, `"✗"`,
  `"O"`).
- `lifecycle.rank()` — retourne le rang entier utilisé par
  `LifecycleRegression`.

Les outils qui consomment la sortie d'audit devraient privilégier ces
accesseurs plutôt que de redériver les valeurs à partir de l'étiquette
de variante.

## 8. Références croisées {#8-cross-references}

- [Aperçu CVE](../cve/overview.md) — le cadre universel de correction.
- [CVE — sept symboles canoniques](../cve/seven-symbols.md) — la
  référence des glyphes.
- [CVE — sept couches](../cve/seven-layers.md) — où se situe
  `Lifecycle` dans l'application en couches de CVE.
- [Shape](./shape.md) — le porteur agrégé dont `Lifecycle` est l'un
  des champs.
- [Anti-motif AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [Anti-motif AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [Anti-motif AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [Anti-motif AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
- [Anti-motif AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
