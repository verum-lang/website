---
sidebar_position: 5
title: "Lifecycle — taxonomie CVE à 7 symboles"
description: "Comment Verum code la maturité de chaque artefact architectural : neuf variantes projetées sur les sept glyphes canoniques CVE."
slug: "/fr/docs/architecture-types/primitives/lifecycle"
locale: "fr"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "0c6d6c7dab331a46"
---

# Lifecycle — taxonomie CVE à 7 symboles {#lifecycle-cve-7-symbol-taxonomy}

Chaque cog Verum déclare son `ModuleShape.lifecycle` (`Shape.lifecycle` côté
noyau) — la position de l’artefact dans la
[taxonomie CVE à sept symboles](../cve/seven-symbols.md). La déclaration est
lue par la machinerie d’audit, par le linter, par le catalogue
d’anti-patrons du compilateur et par la surface à double auditoire qui
restitue aussi bien les vues destinées aux développeurs que celles destinées
aux auditeurs.

Cette page constitue la référence opérationnelle. Pour l’histoire
conceptuelle derrière les sept symboles, lire
[CVE — Constructif / Vérifiable / Exécutable](../cve/overview.md) ; pour la
table des glyphes canoniques, lire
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

Neuf variantes — sept d’entre elles correspondent aux glyphes canoniques
CVE ; deux (`Plan` et `Obsolete`) sont des variantes héritées d’ATS-V
conservées pour la rétrocompatibilité.

| Variante | Glyphe CVE (`lifecycle_cve_glyph`) | Étiquette (`lifecycle_tag`) | Rang (`lifecycle_rank`) | Admissible dans un corpus mature ? |
|----------|------------------------------------|-----------------------------|-------------------------|------------------------------------|
| `Theorem(since)` | `[T]` (`"T"`) | `"theorem"` | 6 | oui (requiert une clôture CVE complète) |
| `Definition` | `[D]` (`"D"`) | `"definition"` | 5 | oui |
| `Conditional(conditions)` | `[C]` (`"C"`) | `"conditional"` | 5 | oui |
| `Postulate(citation)` | `[P]` (`"P"`) | `"postulate"` | 4 | oui |
| `Plan(target_completion)` | `"Plan"` (hérité) | `"plan"` | 3 | valeur par défaut héritée en l’absence d’annotation |
| `Hypothesis(confidence)` | `[H]` (`"H"`) | `"hypothesis"` | 2 | le noyau exige `@plan(...)` (`AP-034`, se déclenche actuellement sans condition dans le compilateur/CLI) |
| `Interpretation(reason)` | `[I]` (`"I"`) | `"interpretation"` | 1 | non — interdit en mode `strict: true` (`AP-035` ; indicateur de corpus non câblé) |
| `Retracted(reason, repl)` | `[✗]` (`"✗"`) | `"retracted"` | 0 | non — toute citation produit `AP-033` |
| `Obsolete(reason, repl)` | `[O]` (`"O"`, hérité) | `"obsolete"` | 0 | non — remplacer avant suppression |

## 2. Sites de déclaration {#2-declaration-sites}

Un cog déclare `Lifecycle` une seule fois, dans l’attribut
`@arch_module(...)` posé sur son instruction `module …;` :

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.checkout;
```

Deux corollaires :

1. **Un seul Lifecycle par cog.** `Lifecycle` est une affirmation au niveau
   du module, et non un attribut par fonction. La granularité de
   vérification par fonction s’exprime via `@verify(strategy)` (l’échelle de
   vérification).
   (Dans `verum_kernel::arch_parse::parse_lifecycle`, `Hypothesis(...)`
   normalise actuellement vers `ConfidenceLevel.Medium`, `Conditional(...)`
   normalise sa liste de conditions à vide, et `Retracted(...)` normalise
   `replacement` à `Maybe.None` ; `@plan(...)` n’est pas encore analysé dans
   `DiagnosticContext.has_plan_attribute`.)
2. **Valeurs par défaut et mode strict.** Lorsque `lifecycle` est omis dans
   `@arch_module(...)`, `shape_default_for_unannotated()` lui attribue par
   défaut `Lifecycle.Plan("unspecified")`. Lorsque `strict: true` est
   activé, l’analyseur syntaxique exige une clôture CVE complète
   (`cve_closure` ou les trois champs plats `cve_closure_*`), `AP-035`
   rejette `Lifecycle.Interpretation`, `AP-037` exige `declarations.purpose`
   et, pour `Lifecycle.Theorem(...)`, `AP-038` exige
   `declarations.substrate`.

## 3. Ordre de cycle de vie et discipline des citations {#3-lifecycle-ordering-and-citation-discipline}

L’ensemble partiellement ordonné (*poset*) sur `Lifecycle` est *porteur*
dans le vérificateur architectural.
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) impose
une unique inégalité de rang stricte sur chaque citation directe :

> Un cog doté d’un `Lifecycle` de rang `R` ne peut citer que des cogs dont
> le `Lifecycle` a un rang `≥ R` (une violation se déclenche dès lors que
> `citing.lifecycle.rank() > cited.lifecycle.rank()`).

L’ordre des rangs est :

```text
Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3)
  > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)
```

Conséquences du poset de rangs :

- Un cog `Theorem` `[T]` (rang 6) peut citer des cogs `[T]` (rang 6) ;
  citer tout cog de rang strictement inférieur (comme `[D]`/`[C]` au rang 5,
  `[P]` au rang 4 ou `[H]` au rang 2) déclenche `AP-009`.
- Un cog `Definition` `[D]` ou `Conditional` `[C]` (rang 5) peut citer
  `[T]` (6), `[D]` (5) ou `[C]` (5), mais pas `[P]` (4), `Plan` (3), `[H]`
  (2), `[I]` (1) ni `[✗]`/`[O]` (0).
- Un cog `Postulate` `[P]` (rang 4) peut citer des rangs `≥ 4`, et ainsi de
  suite en descendant le poset.

Un piège courant est la régression *transitive* de cycle de vie : un cog
`A` (rang 6) cite un cog `B` (rang 6), qui à son tour cite un cog `C` (rang
2 `[H]`). L’arête directe `A → B` satisfait `AP-009`, mais la chaîne à 2
sauts `A → B → C` déclenche
[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)
via
`verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`.

## 4. Guide opérationnel variante par variante {#4-variant-by-variant-operational-guide}

Chaque variante dispose d’une discipline recommandée indiquant *quand
l’utiliser*, *quels attributs complémentaires ajouter* et *comment la faire
mûrir*.

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**Quand :** le cog est intégralement prouvé, ses affirmations de
vérification se déchargent à la `VerifyStrategy` déclarée, et les trois axes
CVE (Constructif, Vérifiable, Exécutable) sont clos.

**Attributs compagnons :** `@verify(certified)` (ou une autre stratégie
forte) sur les fonctions publiques, une clôture `cve_closure` complète
(soit sous forme d’enregistrement `cve_closure: CveClosure { ... }`, soit
sous forme plate `cve_closure_C` / `cve_closure_V_strategy` /
`cve_closure_E`), et facultativement des marqueurs `@framework(...)` pour
les résultats externes cités. En **mode strict**, le cog doit également
déclarer :

- `declarations.purpose: Maybe.Some(Purpose { ... })` — seuils déclarés
  bornant l’audit
  ([`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)) ;
- `declarations.substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional)` —
  divulgation du substrat cognitif
  ([`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)) ;
- `declarations.anchoring: Maybe.Some(...)` — requis dès lors que
  `Foundation` se situe **hors** des six profils du domaine CHL
  `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`
  ([`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)).

**Le sens de l’axe E.** Un `Theorem` `[T]` exige E au sens
**`StructuralReadiness`**, conformément aux
[trois axes CVE §3.0](../cve/three-axes.md#three-senses). « En cours
d’exécution en production » (`CurrentExecution`) et « a tourné par le
passé » (`PostFactumChronicle`) sont des concepts distincts ; les confondre
avec la disponibilité structurelle constitue une collision de registres.

**Application.** Déclarer `Lifecycle.Theorem(...)` sans triplet CVE
entièrement clos déclenche
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) à la sévérité
`Error` dans `verum_kernel::arch_anti_pattern` **indépendamment de
l’indicateur `strict`** (clôture AT-2 `check_theorem_cve_required_v`). Comme
`CveIncomplete` est classé parmi les obligations non satisfaites
(`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`), la compilation ordinaire le
remonte sous forme d’avertissement portant `ATS-V-AP-010` afin que la dette
de preuve ne se propage pas en cascade aux dépendants, tandis que
`verum arch check --strict` et `verum audit` le traitent comme une erreur
bloquante (et `strict: true` exige les trois champs CVE dès l’analyse
syntaxique). C’est pourquoi les en-têtes de la bibliothèque standard
prennent par défaut `Lifecycle.Definition` : un module qui définit sa
surface sans revendiquer de théorème l’énonce honnêtement et monte vers
`Theorem` conjointement avec sa clôture CVE.

**Voie de maturation :** aucune — `[T]` est le statut terminal. Pour
*rétracter* un `[T]`, effectuer une transition vers
`Lifecycle.Retracted(reason, Maybe.Some(replacement))`.

**Exemple :**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    cve_closure: CveClosure {
        constructive:        Maybe.Some("my_app.crypto.poly1305.mac"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict: true,
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true);
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**Quand :** le cog établit une *frontière* — types, entrées d’ontologie de
capacités, constantes de configuration. Il n’y a pas de théorème à prouver ;
les définitions constituent le contenu.

**Attributs compagnons :** `@derive(...)` pour les dérivations de
protocoles, `@repr(C)` pour les enregistrements liés à la FFI.

**Voie de maturation :** aucune — `Definition` est terminal. Si la
frontière accueille des théorèmes nécessitant une décharge formelle, passer
à `Conditional` ou `Theorem` avec une clôture CVE complète.

**Exemple :**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**Quand :** le cog est prouvé *sous les hypothèses listées*. En dehors de
ces hypothèses, les affirmations du cog ne s’appliquent pas. Utile lorsque
les preuves reposent sur des invariants externes (garanties du système
d’exploitation, comportements matériels ou préconditions explicites de
protocole).

**Attributs compagnons :** `@verify(formal)` (ou plus fort) sur les
fonctions déchargeant les propriétés conditionnelles.

**Voie de maturation :** décharger les conditions (passer à `[T]`) ou
rétrograder vers `[H]` si les conditions ne peuvent être satisfaites.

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

*(Note : `parse_lifecycle` accepte actuellement `Lifecycle.Conditional(...)`
et stocke une liste de conditions vide dans la `Shape` analysée.)*

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**Quand :** le cog est accepté *sans* preuve interne, sur la foi d’une
citation externe : article relu par les pairs, corpus de preuves publié ou
axiome de décharge du noyau.

**Attributs compagnons :** `@framework(name, "citation")` ou
`@kernel_discharge("...")` sur les axiomes postulés afin que
`verum audit --framework-axioms` et `verum audit --arch-discharges` les
énumèrent.

**Voie de maturation :** généralement terminal. Pour internaliser un
postulat (remplacer la confiance externe par une preuve interne), promouvoir
vers `[C]` ou `[T]` et retirer la citation d’axiome de cadre.

**Exemple :**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
module my_app.crypto.security_arguments;

@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
public axiom generic_group_lower_bound() -> Bool;
```

### 4.5 `Plan(target_completion: Text)` — *(hérité)* {#4-5-plan-targetcompletion-text-legacy}

**Quand :** travail engagé, pas encore implémenté. Distinct de `Postulate`
`[P]` (qui s’appuie sur une citation externe). Sert également de valeur par
défaut pour `lifecycle` dans `shape_default_for_unannotated()`
(`Lifecycle.Plan("unspecified")`).

**Pourquoi conservé.** Les déclarations existantes
`@arch_module(lifecycle: Lifecycle.Plan(...))` restent prises en charge par
rétrocompatibilité.

**Recommandation de remplacement.** Le code nouveau doit préférer
`Lifecycle.Hypothesis(ConfidenceLevel.Medium)` associé à un plan de
maturation explicite (en notant que `@plan(...)` n’est pas encore câblé dans
`DiagnosticContext.has_plan_attribute`), `Postulate` pour les hypothèses
citées et `Conditional` pour les preuves conditionnelles.

**Traitement en audit.** `Plan` porte le rang `3` (au-dessus de
`Hypothesis` à 2 et en dessous de `Postulate` à 4) et l’étiquette `"plan"`
/ glyphe `"Plan"`. Il ne déclenche pas d’erreur par lui-même, mais les cogs
de rang supérieur (`Theorem`, `Definition`, `Conditional`, `Postulate`) ne
peuvent citer un cog `Plan` sans déclencher `AP-009 LifecycleRegression`.

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**Quand :** spéculation ou conception active sans preuve ni tests encore.
Dans le prédicat du noyau `check_hypothesis_without_maturation_plan`, un
cog `[H]` sans `ctx.has_plan_attribute` déclenche
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)
(`Error` en mode strict, `Warning` en mode souple). Dans la passe actuelle
du compilateur et du CLI, `@plan(...)` n’est pas encore analysé dans
`has_plan_attribute`, si bien que `AP-034` se déclenche sur chaque cog
`Lifecycle.Hypothesis` (et `parse_lifecycle` normalise le niveau de
confiance analysé à `ConfidenceLevel.Medium`).

**Attributs compagnons :** `@plan(target: "...", milestones: [...])`
(convention documentaire tant qu’il n’est pas câblé dans
`has_plan_attribute`).

**Voie de maturation :** à mesure que le cog mûrit, effectuer une
transition vers :

- `Conditional(...)` dès qu’une preuve existe sous hypothèses explicites ;
- `Theorem(...)` dès qu’une preuve existe sans condition avec une clôture
  CVE complète ; ou
- `Retracted(...)` si l’hypothèse est abandonnée ou réfutée.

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

**Quand :** le cog a été rédigé avec les trois axes CVE absents et sans
plan de maturation. *Transitoire uniquement*. Un corpus mature contient zéro
entrée `[I]` — chaque `Interpretation` doit soit mûrir vers un statut
supérieur, soit être supprimée avant livraison.

En mode `strict: true` (ou lorsque `ctx.in_mature_corpus` est activé dans
les vérifications du noyau — `phase_ats_v` et `verum audit --arch-corpus`
laissent actuellement `in_mature_corpus` à `false`, de sorte que seul
`strict: true` le déclenche sur la voie compilateur/CLI), déclarer
`Lifecycle.Interpretation(...)` déclenche
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
(`Error`), et `lifecycle_is_mature_corpus_forbidden` renvoie `true`
exclusivement pour `Interpretation`.

**Voie de maturation :** prouver (`→ [T]` / `[C]`), rétrograder avec un
plan (`→ [H]` + `@plan(...)`) ou supprimer.

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**Quand :** l’artefact a été délibérément retiré — réfuté, déprécié ou
retiré du périmètre. L’enregistrement est conservé comme *exemple négatif*
dans la chronique d’audit.

Citer un cog `[✗]` depuis n’importe quel cycle de vie non rétracté déclenche
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) à
la sévérité `Error`, quel que soit le rang du cog citant. (Un cog `[✗]`
citant un autre cog `[✗]` est autorisé pour le chaînage de chronique.)

**Exemple :**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Maybe.Some("my_app.crypto.aes256_gcm"),
    ),
)
module my_app.crypto.des_legacy;
```

*(Note : `parse_lifecycle` capture actuellement le premier argument chaîne
comme `reason` et fixe `replacement` à `Maybe.None`.)*

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(hérité)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**Quand :** déprécié et programmé pour suppression. Moins strict que
`Retracted` `[✗]` : l’artefact fonctionne encore pendant la migration des
appelants, et le citer ne déclenche pas `AP-033` (bien que les cogs de rang
supérieur citant un cog `Obsolete` de rang 0 déclenchent toujours
`AP-009 LifecycleRegression`).

**Recommandation de remplacement.** Le code nouveau doit préférer
`Lifecycle.Retracted(reason, Maybe.Some(replacement))` pour les retraits
explicites et `Lifecycle.Definition` pour les modules de frontière `[D]`.

## 5. Résumé des vérifications à la compilation {#5-compile-time-checks-summary}

Le vérificateur de types architecturaux applique les vérifications liées à
`Lifecycle` suivantes dans `verum_kernel::arch_anti_pattern` et
`verum_kernel::arch_parse` :

| Vérification | Code / Erreur | Moment de déclenchement |
|--------------|---------------|-------------------------|
| Le cog citant a un rang strictement supérieur à celui du cog cité | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) (`ATS-V-AP-009`) | citation directe |
| Une chaîne transitive (`depth ≥ 2`) atteint un cog de rang inférieur | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) (`ATS-V-AP-024`) | parcours transitif des pairs |
| `Lifecycle.Theorem(...)` sans clôture CVE complète (ou `strict: true` sans axes CVE) | [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) (`ATS-V-AP-010`) / `ArchParseError.MissingRequired` | déclaration / arch-check |
| Un cog actif cite un cog `Retracted` `[✗]` | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) (`ATS-V-AP-033`) | citation directe |
| `Hypothesis` `[H]` sans `has_plan_attribute` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) (`ATS-V-AP-034`) | site de déclaration (`@plan` non câblé, donc se déclenche actuellement sur tous les cogs `Hypothesis`) |
| `Interpretation` `[I]` en `strict: true` (ou `in_mature_corpus` côté noyau) | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) (`ATS-V-AP-035`) | site de déclaration (`strict: true` dans le compilateur/CLI) |
| `Theorem` `[T]` en mode strict sans `declarations.substrate` | [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) (`ATS-V-AP-038`) | site de déclaration |
| `Theorem` `[T]` sous une fondation hors CHL sans `declarations.anchoring` | [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) (`ATS-V-AP-039`) | site de déclaration |

Toutes ces vérifications s’exécutent statiquement à la compilation ou lors
de l’audit, sans aucun surcoût à l’exécution.

## 6. Énumération lors de l’audit {#6-audit-time-enumeration}

`verum audit --arch-corpus` parcourt chaque cog annoté, exécute les 46
vérifications d’anti-patrons sur le corpus, affiche un tableau par cog et
écrit `target/audit-reports/arch-corpus.json` (qui consigne pour chaque cog
`lifecycle_tag`, `foundation`, `stratum`, `mount_count` et `violations`) :

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  my_app.crypto.poly1305                    zfc_two_inacc   l_fnd     2        0
  my_app.config.types                       zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

Passer `--format json` pour émettre directement la charge utile JSON
structurée sur la sortie standard en vue d’un archivage en aval ou de
requêtes de distribution de cycles de vie.

## 7. Accès programmatique {#7-programmatic-access}

Les deux côtés exposent des accesseurs purement données alignés et
verrouillés par [`cross-side-pin`](../cross-side-pin.md) :

**Côté Verum (`core.architecture.types`) :**

- `lifecycle_tag(lc: Lifecycle) -> Text` — étiquette en un seul jeton
  (`"theorem"`, `"definition"`, `"conditional"`, `"postulate"`, `"plan"`,
  `"hypothesis"`, `"interpretation"`, `"retracted"`, `"obsolete"`).
- `lifecycle_cve_glyph(lc: Lifecycle) -> Text` — glyphe canonique
  (`"T"`, `"D"`, `"C"`, `"P"`, `"Plan"`, `"H"`, `"I"`, `"✗"`, `"O"`).
- `lifecycle_rank(lc: Lifecycle) -> Int` — rang entier `0..=6` utilisé par
  `AP-009` et `AP-024`.
- `lifecycle_is_mature_corpus_forbidden(lc: Lifecycle) -> Bool` — `true` si
  et seulement si `Interpretation(_)`.

**Côté noyau (`verum_kernel::arch::Lifecycle`) :**

- `lifecycle.meta() -> LifecycleMeta` — source unique de vérité renvoyant
  `{ tag, cve_glyph, rank }`.
- `lifecycle.tag()`, `lifecycle.cve_glyph()`, `lifecycle.rank()` et
  `lifecycle.is_mature_corpus_forbidden()` — projections sur `meta()`.

## 8. Références croisées {#8-cross-references}

- [Vue d’ensemble CVE](../cve/overview.md) — le cadre universel de
  correction.
- [CVE — sept symboles canoniques](../cve/seven-symbols.md) — la référence
  des glyphes.
- [CVE — sept couches](../cve/seven-layers.md) — où `Lifecycle` se situe
  dans l’application stratifiée de CVE.
- [Shape](./shape.md) — le porteur agrégé dont `Lifecycle` est l’un des
  champs.
- [Anti-patron AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [Anti-patron AP-010 CveIncomplete](../anti-patterns/classical.md#ap-010)
- [Anti-patron AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
- [Anti-patron AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [Anti-patron AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [Anti-patron AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
