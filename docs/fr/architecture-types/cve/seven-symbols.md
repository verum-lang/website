---
sidebar_position: 4
title: "CVE — Sept symboles canoniques"
description: "La taxonomie à sept glyphes qui classifie chaque artefact Verum : [T] [D] [C] [P] [H] [I] [✗]."
slug: "/fr/docs/architecture-types/cve/seven-symbols"
locale: "fr"
canonicalId: "architecture-types/cve/seven-symbols"
canonicalSha256: "138b2024c505d090"
---

# CVE — Sept symboles canoniques {#cve-seven-canonical-symbols}

## Auto-application CVE du document {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Some(Purpose {
        role: "canonical glyph-by-glyph specification of the seven-symbol status taxonomy",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Some(ExecutabilitySense.StructuralReadiness),
    self_reference: None,
}
```

`Lifecycle` : `[D]` Définition (les sept glyphes sont définis ici ;
les sites en aval utilisent ces définitions). Épinglage inter-côtés :
`pin_lifecycle_seven_glyphs_canonical` dans.

Chaque artefact Verum porte exactement l’un des sept statuts CVE
canoniques, restitué sous forme d’un glyphe d’un seul caractère.
Ces glyphes sont porteurs dans les rapports d’audit, dans la
primitive ATS-V [`Lifecycle`](../primitives/lifecycle.md), ainsi que
dans les diagnostics émis par le linter et le LSP.

Les sept symboles couvrent *toute* cellule productive de la
[table de vérité CVE](./seven-configurations.md). Les configurations
qui ne figurent pas dans la table ne sont pas omises — elles sont
inaccessibles en pratique (une assertion « vérifiable mais non
constructive » n’est pas stable).

## 1. La taxonomie en un coup d’œil {#1-the-taxonomy-at-a-glance}

| Glyphe | Nom de variante | C | V | E | Résumé en une ligne |
|--------|-----------------|---|---|---|---------------------|
| `[T]` | Théorème (`Theorem`) | ✓ | ✓ | ✓ | Clôture complète — prouvé, exécutable, l’assertion la plus forte. |
| `[D]` | Définition (`Definition`) | ✓ | trivial | ✓ | Frontière fixée par décret ; rien à prouver. |
| `[C]` | Conditionnel (`Conditional`) | cond. | cond. | cond. | Prouvé sous les hypothèses énumérées. |
| `[P]` | Postulat (`Postulate`) | ✓ | externe | ✓ | Accepté via une citation externe. |
| `[H]` | Hypothèse (`Hypothesis`) | partiel | absent | absent | Spéculatif, muni d’un plan de maturation. |
| `[I]` | Interprétation (`Interpretation`) | absent | absent | absent | Purement descriptif ; statut transitoire. |
| `[✗]` | Rétracté (`Retracted`) | n/a | n/a | n/a | Retiré ; enregistrement conservé comme exemple négatif. |

Un huitième statut distinct — `Obsolete` (rendu `[O]` dans le
code) — est l’ancienne variante ATS-V pour « déprécié, prévu pour
suppression ». Il est *moins* strict que `[✗]` Rétracté :
l’artefact fonctionne encore mais est destiné à être remplacé. Le
nouveau code devrait privilégier `[✗]` pour les retraits délibérés.

### 1.1. Les trois sens de E (exécutabilité) {#three-senses-of-e}

L’axe CVE-E désambiguïse trois sens opérationnellement distincts
d’« exécutable » — voir
[trois axes §3.0](./three-axes.md#three-senses) pour la
désambiguïsation canonique :

| Sens | Signification | Canonique pour E ? |
|------|---------------|--------------------|
| **Préparation structurelle (`StructuralReadiness`)** | L’artefact admet une représentation fonctionnelle déployable dans un environnement approprié | ✓ — CECI EST l’axe E |
| **Exécution courante** | L’artefact est actuellement en cours d’exécution en production | plus fort — caractérise la maturité L0, PAS l’axe E |
| **Chronique post-factum** | Historique accumulé d’exécutions passées | matériau pour la chronique d’antifragilité §15, PAS l’axe E |

Côté Verum, l’énumération `ExecutabilitySense`
(`core/architecture/types.vr:532`) expose les trois ; l’épinglage
de validité `executability_sense_canonical_unique`
(`core/architecture/types.vr:1364`) impose qu’exactement un seul
(`StructuralReadiness`) ancre CVE-E. Confondre les sens constitue
une collision de registres et produit des défauts silencieux dans
la chronique d’audit (l’audit lit « exécutable » alors que
l’artefact n’est pas déployable, ou inversement).

La taxonomie à sept symboles traite E au **sens de la préparation
structurelle** : un `[T]` Théorème exige que l’artefact soit
déployable, et non simplement qu’il « tourne aujourd’hui » ou « ait
tourné hier ».

## 2. L’ensemble partiellement ordonné `Lifecycle` {#2-the-lifecycle-poset}

Les sept symboles forment un ordre partiel selon le « rang ».
L’anti-patron
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
utilise cet ordre pour rejeter les citations allant d’un artefact
de rang élevé vers un artefact cité de rang strictement inférieur.

```text
  rang 6  [T] Théorème ──────────────────────────────────────────────┐
                                                                     │
  rang 5  [D] Définition ── [C] Conditionnel ── (pairs)              │
                                                                     │
  rang 4  [P] Postulat                                               │
                                                                     │
  rang 3  Plan (héritage ATS-V — engagé mais non construit)          │
                                                                     │
  rang 2  [H] Hypothèse                                              │
                                                                     │
  rang 1  [I] Interprétation                                         │
                                                                     │
  rang 0  [✗] Rétracté ── [O] Obsolète ── (pairs)                    │
                                                                     │
   ↑ un artefact de rang élevé PEUT citer un artefact de rang élevé ┘
   ↓ un artefact de rang élevé NE DOIT PAS citer un artefact de rang bas
```

L’ordre partiel n’est pas un ordre total — `[D]` et `[C]` sont
pairs (rang 5), et `[✗]` et `[O]` sont pairs (rang 0). L’ordre
partiel est préservé à travers les importations, les `mount` et les
arêtes `composes_with`. Un cog `[T]` citant un cog `[H]` produit un
diagnostic à la compilation `LifecycleRegression` indiquant le nom
du cog citant, le nom du cog cité et la différence de rang.

## 3. Spécification glyphe par glyphe {#3-glyph-by-glyph-specification}

### 3.1 `[T]` Théorème — clôture CVE complète {#3-1-t-theorem-full-cve-closure}

**Variante :** `Lifecycle.Theorem(since)`

**CVE :** C ∧ V ∧ E — les trois axes positifs.

**Constructeur :** explicite, calculable, de première classe.
**Vérification :** algorithmique, bornée, vérifiable par le noyau.
**Exécutable :** s’extrait en code exécutable sans repli sur une
vérification à l’exécution.

**Quand l’utiliser :** l’artefact est entièrement prouvé, la preuve
est revérifiée par le noyau de confiance, et le comportement à
l’exécution correspond à la spécification. L’assertion la plus forte
que Verum puisse formuler. Un cog `Theorem` *peut* être cité depuis
n’importe quel autre cycle de vie, peut être extrait vers n’importe
quelle cible, et est le seul cycle de vie adapté à l’étiquetage
« critique pour la sûreté » (*safety-critical*).

**Exemple détaillé :**

```verum
@arch_module(lifecycle: Lifecycle.Theorem("v1.0"))
@verify(certified)
module my_app.crypto.aead;

public fn encrypt(key: Key32, nonce: Nonce, plaintext: &Bytes)
    -> Bytes
    where ensures (decrypt(key, nonce, result) == Some(plaintext))
{ … }
```

La décoration `@verify(certified)` décharge la post-condition avec
deux adaptateurs de solveurs en accord, exporte un certificat de
preuve et le revérifie via le noyau. L’annotation
`Lifecycle.Theorem("v1.0")` épingle ce fait à la couche
architecturale.

### 3.2 `[D]` Définition — frontière par décret {#3-2-d-definition-boundary-by-fiat}

**Variante :** `Lifecycle.Definition`

**CVE :** C ∧ trivial ∧ E — constructeur présent, vérification
triviale (les définitions n’ont pas de contenu à vérifier),
exécutable au sens trivial (les définitions se réduisent à
elles-mêmes).

**Quand l’utiliser :** l’artefact établit une *frontière* — une
déclaration de type, une entrée d’ontologie de capacités, une
constante fondamentale. Il n’y a pas de théorème à prouver ; la
définition *est* le contenu.

**Exemple détaillé :**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
```

`DatabaseUrl` définit ce que signifie être une URL de base de
données dans cette base de code. Il n’y a aucun théorème à prouver
sur la définition elle-même ; le code en aval qui produit une
`DatabaseUrl` doit satisfaire le raffinement, mais le statut CVE de
la définition est `[D]`.

### 3.3 `[C]` Conditionnel — prouvé sous hypothèses {#3-3-c-conditional-proven-under-hypotheses}

**Variante :** `Lifecycle.Conditional(conditions: List<Text>)`

**CVE :** C ∧ V ∧ E — *relativement aux conditions énumérées*. En
dehors des conditions, l’artefact est indéfini ; à l’intérieur, il
se lit comme un `[T]` Théorème.

**Quand l’utiliser :** la preuve repose sur des hypothèses que
l’artefact ne décharge pas lui-même — typiquement des restrictions
de capacité, des invariants d’environnement ou des assertions de
validité externes. Les conditions sont énumérées mot pour mot afin
que les auditeurs en aval puissent les vérifier au site d’appel.

**Exemple détaillé :**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
    ]),
)
@verify(formal)
module my_app.fs.canonical;

public fn canonicalise(path: &Text) -> Result<Text, Error>
    where ensures (result is Ok(c) => is_absolute(c) && no_dotdot(c))
{ … }
```

La correction de la fonction est conditionnée au fait que
`fs.realpath` renvoie un chemin canonique — une propriété que le
système d’exploitation environnant doit garantir au programme. Les
auditeurs vérifient les conditions en externe ; l’artefact
lui-même est `[C]`.

### 3.4 `[P]` Postulat — accepté via citation {#3-4-p-postulate-accepted-via-citation}

**Variante :** `Lifecycle.Postulate(citation: Text)`

**CVE :** C ∧ externe ∧ E — constructeur présent, vérification
déléguée à une base externe de confiance, exécutable.

**Quand l’utiliser :** l’artefact est accepté *sans* preuve
interne, sur la foi d’une citation externe : un article évalué par
les pairs, un corpus de preuves publié, un axiome de décharge du
noyau. La citation est obligatoire et lisible par machine.

**Exemple détaillé :**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "verum_internal · core/proof/kernel_bridge · K-Univ-Ascent"
    ),
)
@framework(verum_internal_meta, "K-Universe-Ascent (kernel rule)")
module my_app.universe.bridge;
```

Le cog déclare que son contenu repose sur la règle
`K-Universe-Ascent` du noyau, qui est elle-même acceptée par la base
de confiance. Les audits énumèrent chaque `[P]` et confirment que
la citation figure dans l’inventaire des axiomes du cadre.

### 3.5 `[H]` Hypothèse — spéculatif avec un plan {#3-5-h-hypothesis-speculative-with-a-plan}

**Variante :** `Lifecycle.Hypothesis(confidence: ConfidenceLevel)`

**CVE :** C-partiel ∧ V-absent ∧ E-absent — la formulation peut être
présente, mais aucune vérification et aucune forme exécutable.

**Quand l’utiliser :** l’artefact est un *pari* que fait l’équipe —
formulé, gradué par niveau de confiance (`Low` / `Medium` / `High`),
mais ni prouvé ni implémenté. Un artefact `[H]` DOIT porter un plan
de maturation ; une hypothèse sans plan est candidate à
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).

**Exemple détaillé :**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(target: "v0.5", milestones: ["spec drafted", "POC built", "verified"])
module my_app.experimental.zk_proof;
```

Le cog est en phase de conception active. Le code de production NE
DOIT PAS le citer ; appeler `[T]` depuis `[H]` relève de
`AP-009 LifecycleRegression`.

### 3.6 `[I]` Interprétation — purement descriptif {#3-6-i-interpretation-descriptive-only}

**Variante :** `Lifecycle.Interpretation(reason: Text)`

**CVE :** C-absent ∧ V-absent ∧ E-absent — aucun des trois axes
n’est présent. L’artefact n’existe *que* sous forme de prose
descriptive.

**Quand l’utiliser :** *transitoire* — l’artefact a été couché par
écrit mais n’a pas encore été réarticulé dans l’un des statuts
supérieurs. Les corpus matures DOIVENT contenir zéro entrée `[I]`.
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
signale toute annotation `[I]` sur un cog déclaré en mode
`strict: true` ; le diagnostic contraint l’auteur soit à promouvoir
l’artefact (`[H]` avec un plan, ou `[C]` avec des conditions, ou
plus élevé), soit à retirer l’annotation.

**Pourquoi ce statut existe tout de même :** lors de l’exploration
architecturale initiale, certains artefacts sont consignés par
écrit avant que quoi que ce soit de la machinerie C/V/E ne soit
réalisé. Nommer ce statut `[I]` plutôt que « todo » force l’équipe
soit à le faire mûrir explicitement, soit à le rétracter
explicitement — il n’existe aucun chemin silencieux allant de `[I]`
vers « en production ».

### 3.7 `[✗]` Rétracté — retiré {#37-retracted--withdrawn}

**Variante :** `Lifecycle.Retracted(reason: Text, replacement: Maybe<Text>)`

**CVE :** sans objet — l’artefact a été retiré.

**Quand l’utiliser :** un artefact précédemment déclaré a été
réfuté, déprécié ou remplacé. L’enregistrement est conservé comme
*exemple négatif* dans la chronique d’audit, mais aucun nouveau code
ne peut citer un `[✗]`.

Une annotation `[✗]` DOIT porter :

1. Une `reason` — pourquoi a-t-il été rétracté ? (réfuté, remplacé,
   retiré du périmètre, etc.)
2. Un `replacement` optionnel — le nom canonique de l’artefact qui
   le remplace, le cas échéant.

Citer un cog `[✗]` produit une erreur à la compilation
([`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)).

## 4. Les variantes historiques `Plan` et `Obsolete` {#4-the-legacy-plan-and-obsolete-variants}

Deux autres variantes de `Lifecycle` existent pour des raisons de
rétrocompatibilité :

- **`Plan(target_completion: Text)`** — l’ancienne variante ATS-V pour
  « engagé mais pas encore implémenté ». Distincte de `[P]` Postulat.
  Le nouveau code DEVRAIT privilégier `[H]` Hypothèse avec un
  attribut `@plan(...)`, ou `[D]` Définition avec des implémentations
  d’ébauche (*stubs*).
- **`Obsolete(reason: Text, replacement: Maybe<Text>)`** —
  l’ancienne variante pour « déprécié, prévu pour suppression ».
  Distincte de `[✗]` Rétracté : l’artefact fonctionne encore mais est
  destiné à être remplacé. Les artefacts historiques conservent cette
  variante ; les nouvelles dépréciations devraient privilégier `[✗]`.

Les sept glyphes canoniques constituent la taxonomie *principale* ;
les variantes historiques existent uniquement pour la migration et
seront progressivement ramenées aux sept glyphes.

## 5. Rendu des glyphes sur les différentes surfaces {#5-glyph-rendering-across-surfaces}

| Surface | Rendu de `[T]` Théorème |
|---------|-------------------------|
| Code source (Verum) | `Lifecycle.Theorem("v1.0")` |
| Message de diagnostic | `[T]` (lettre ASCII unique) |
| Sortie JSON d’audit | `"lifecycle_glyph": "T", "lifecycle_tag": "theorem"` |
| Survol LSP | `[T] theorem · since v1.0` |
| Citation de règle du noyau | `K-Theorem(v1.0)` |
| Export Coq | `Theorem … : … . Proof. … Qed.` |
| Export Lean | `theorem …` |

Les rendus sont stables d’une version à l’autre. Le glyphe lui-même
est un jeton porteur — chaque entrée du catalogue utilise la forme
canonique ASCII à une lettre (`T` / `D` / `C` / `P` / `H` / `I` /
`O` / `✗`), de sorte que les pipelines d’audit préservent le glyphe
mot pour mot.

## 6. Accès programmatique au glyphe CVE d’un cog {#6-programmatic-access-to-a-cog-s-cve-glyph}

`verum_kernel.arch::Lifecycle` de Verum expose une méthode
`cve_glyph()` renvoyant le glyphe canonique sous forme de `&str`
statique. L’outillage qui consomme les rapports d’audit — IDE, bots
de revue de code, tableaux de bord — devrait utiliser cette méthode
plutôt que de re-dériver le glyphe depuis l’étiquette de variante.

```verum
let lifecycle = shape.lifecycle;
print(f"status: {lifecycle.cve_glyph()} ({lifecycle.tag()})");
// status: T (theorem)
```

Le miroir de surface côté Verum est le type
[`core.architecture.types.Lifecycle`](../primitives/lifecycle.md) ;
l’accesseur `cve_glyph` est exposé via le même contrat d’attribut.

## 7. Références croisées {#7-cross-references}

Marqueurs de relation selon la convention introduite dans
[trois axes §5](./three-axes.md#5-cross-references) :

- *cadre :* [Trois axes](./three-axes.md) — axes orthogonaux C/V/E
  dont les configurations produisent ces sept glyphes.
- *cadre :* [Sept configurations](./seven-configurations.md) —
  sémantique de table de vérité sous-jacente à chaque glyphe.
- *raffinement :* [Sept couches](./seven-layers.md) — application
  stratifiée du cadre CVE à travers objet / preuve / méthode /
  fondation / forme / communication / cadre.
- *raffinement :* [Hygiène d’articulation](./articulation-hygiene.md)
  — interdictions de registre en CVE-L6 lors de l’auto-application.
- *opérationnalisation :* [primitives/lifecycle](../primitives/lifecycle.md)
  — la primitive ATS-V `Lifecycle` qui porte ces glyphes.
- *opérationnalisation :*
  [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
  et
  [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
  — anti-patrons qui consomment l’ordre du cycle de vie.
