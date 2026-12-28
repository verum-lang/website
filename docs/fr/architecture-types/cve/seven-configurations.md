---
sidebar_position: 3
title: "CVE — sept configurations"
description: "La table de vérité sur les axes C/V/E qui produit exactement les sept symboles CVE canoniques. Pourquoi aucune autre cellule ne correspond à des statuts stables."
slug: "/fr/docs/architecture-types/cve/seven-configurations"
locale: "fr"
canonicalId: "architecture-types/cve/seven-configurations"
canonicalSha256: "d031fc76c6d717e2"
---

# CVE — sept configurations {#cve-seven-configurations}

## Auto-application CVE du document {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "C/V/E truth-table specification + deciding rule + universal-removal predicate",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle` : `[T]` Théorème de clôture à sept cellules — l’espace
de configurations à 27 cellules $\mathcal{M}^3$ où
$\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ se réduit
sous l’application de migration aux configurations productives du §1
(six glyphes productifs, plus le méta-état `[✗]` Rétracté hors de
$\mathcal{M}^3$). Témoin constructif : le §9 ci-dessous énumère les 27
cellules avec leurs cibles de migration explicites. Vérifieur :
l’épingle inter-côtés `pin_seven_configurations_closure_exhaustive` dans
`crates/verum_kernel/tests/k_arch_v_alignment.rs` ré-exécute l’analyse
par cas lors des tests. Exécutable : la fonction témoin
`seven_configurations_closure_witness(c, v, e)` dans
`core/architecture/types.vr` (reflétée dans
`crates/verum_kernel/src/arch.rs`) renvoie le glyphe productif canonique
pour toute cellule d’entrée.

Les trois axes C / V / E prennent chacun trois valeurs (présent /
partiel-ou-conditionnel / absent), ce qui produit un espace à
27 cellules. Sur ces 27 cellules, seules **sept sont productives**
en pratique — les autres sont soit incohérentes (une assertion
vérifiable sans constructeur est dégénérée), soit instables (une
assertion exécutable qui n’a pas de constructeur est
opérationnellement une ébauche).

Les sept cellules productives sont les sept configurations CVE
canoniques. Cette page expose la sémantique de la table de vérité,
montre pourquoi les cellules non productives sont filtrées, et donne
un exemple détaillé pour chaque cellule productive.

## 1. Les sept configurations productives {#1-the-seven-productive-configurations}

| # | C | V | E | Glyphe | Statut |
|---|---|---|---|---|---|
| 1 | présent | présent | présent | `[T]` | Théorème |
| 2 | présent | trivial | présent | `[D]` | Définition |
| 3 | conditionnel | conditionnel | conditionnel | `[C]` | Conditionnel |
| 4 | présent | externe | présent | `[P]` | Postulat |
| 5 | partiel | absent | absent | `[H]` | Hypothèse |
| 6 | absent | absent | absent | `[I]` | Interprétation |
| 7 | n/a | n/a | n/a | `[✗]` | Rétracté |

Chaque cellule productive répond à une *question d’ingénierie*
distincte.

## 2. Cellule 1 — C∧V∧E = `[T]` Théorème {#2-cell-1-c-v-e-t-theorem}

**Question :** *cet artefact est-il porteur ?*

Un `[T]` Théorème est le statut le plus fort possible. Les trois
axes sont positifs : un constructeur existe, une vérification existe,
et l’artefact se réduit à du code exécutable. Les artefacts de classe
Théorème peuvent être cités depuis n’importe quel contexte et peuvent
être extraits vers n’importe quelle cible.

**Exemple détaillé :** une implémentation `@verify(certified)` de
l’inversion sur place ou fonctionnelle de `List<T>` (telle que
`List.reverse` accompagnée de contrats `ensures` prouvant la
préservation de la longueur et l’inversion de l’ordre des éléments) qui
se compile en un binaire AOT exécutable satisfaisant les deux propriétés.

## 3. Cellule 2 — C∧trivial(V)∧E = `[D]` Définition {#3-cell-2-c-trivial-v-e-d-definition}

**Question :** *s’agit-il d’une frontière ou d’un théorème ?*

Une `[D]` Définition établit une frontière par décret. Il n’y a aucun
théorème à prouver (l’axe V est *trivial* — l’artefact est sa propre
vérification). Le constructeur est présent (la définition elle-même).
L’axe E est présent au sens trivial (les définitions se réduisent à
elles-mêmes).

**Exemple détaillé :** `type Probability is Float { 0.0 <= self &&
self <= 1.0 };`. Le raffinement établit la frontière ; aucun théorème
n’est affirmé à cette couche.

La cellule « triviale » sur l’axe V est ce qui distingue les
définitions des théorèmes. Le vérifieur d’une définition est « la
définition correspond à sa forme déclarée » — une tautologie. Le
vérifieur d’un théorème est une procédure de décision non triviale.

## 4. Cellule 3 — cond(C)∧cond(V)∧cond(E) = `[C]` Conditionnel {#4-cell-3-cond-c-cond-v-cond-e-c-conditional}

**Question :** *sous quelles hypothèses l’artefact tient-il ?*

Un `[C]` Conditionnel est de classe `[T]` *relativement aux
hypothèses énumérées*. En dehors de ces hypothèses, l’artefact est
indéfini. À l’intérieur, il se lit comme un `[T]` Théorème.

**Exemple détaillé :** `fn realpath(path: &Text) -> Result<Text,
Error>` est un artefact de classe Théorème *conditionnel au fait* que
le système d’exploitation hôte satisfait la sémantique POSIX
`realpath(3)`. En dehors de POSIX, l’artefact est indéfini.

La chronique d’audit consigne les conditions mot pour mot, de sorte
qu’un auditeur vérifiant les conditions en externe puisse élever le
verdict du cog de `[C]` à `[T]` pour la portée spécifique de cet
audit.

## 5. Cellule 4 — C∧externe(V)∧E = `[P]` Postulat {#5-cell-4-c-external-v-e-p-postulate}

**Question :** *est-ce prouvé en interne ou cité en externe ?*

Un `[P]` Postulat a les axes C et E positifs (un constructeur existe,
l’artefact s’exécute), mais l’axe V est *externe* — la vérification
est déléguée à une base externe de confiance via une citation.

**Exemple détaillé :** la règle du noyau de base de confiance
`K-Universe-Ascent` est un `[P]` Postulat cité sous
`@framework(verum_internal_meta, "K-Universe-Ascent")`. La
vérification est *externe* au sens où la validité de la règle est
admise depuis la métathéorie plutôt que re-dérivée en interne.

La distinction entre V externe et V interne est réelle. Une assertion
vérifiée *en interne* par rejeu de certificat de preuve est `[T]` ; une
assertion vérifiée *en externe* par citation est `[P]`. Les deux
reçoivent des traitements différents dans la chronique d’audit.

## 6. Cellule 5 — partiel(C)∧absent(V)∧absent(E) = `[H]` Hypothèse {#6-cell-5-partial-c-absent-v-absent-e-h-hypothesis}

**Question :** *s’agit-il de spéculation, d’un brouillon ou de production ?*

Une `[H]` Hypothèse n’a qu’un C *partiel* — l’artefact est *formulé*
mais pas réalisé. Les axes V et E sont absents. Une Hypothèse est
conçue pour porter un plan de maturation
([`@plan(...)`](../primitives/lifecycle.md#4-6-hypothesis-confidence-confidencelevel-h)),
contrôlé par
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).
(Dans la passe actuelle du compilateur, `@plan(...)` n’est pas encore
analysé vers `DiagnosticContext.has_plan_attribute`, de sorte qu’`AP-034`
se déclenche actuellement sur chaque cog `Lifecycle.Hypothesis`, qu’un
attribut `@plan(...)` lui soit attaché ou non.)

**Exemple détaillé :** un cog de recherche
`my_app.experimental.zk_proof` formule une future fonctionnalité de
preuve à divulgation nulle de connaissance, mais ne possède ni
implémentation, ni tests, ni preuve. Le cog est `[H]`
`Lifecycle.Hypothesis(ConfidenceLevel.High)` accompagné de son plan de
maturation (`@plan(target: "v0.5", ...)`).

## 7. Cellule 6 — absent(C)∧absent(V)∧absent(E) = `[I]` Interprétation {#7-cell-6-absent-c-absent-v-absent-e-i-interpretation}

**Question :** *est-ce autre chose que de la prose ?*

Une `[I]` Interprétation a *les trois axes absents*. Elle n’est que
de la prose descriptive — couchée par écrit, mais ni réalisée, ni
vérifiée, ni extraite.

Les `[I]` Interprétations sont **uniquement transitoires**. Les corpus
matures contiennent zéro entrée `[I]` ; en mode `strict: true` ou au
sein d’un corpus mature, déclarer un cog `[I]` déclenche
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).

**Pourquoi ce statut existe tout de même :** pendant l’exploration,
certains artefacts sont consignés par écrit avant que quoi que ce
soit de C/V/E ne soit réalisé. Nommer ce statut `[I]` plutôt que
« todo » ou « brouillon » force une transition explicite plutôt
qu’une dégradation silencieuse.

## 8. Cellule 7 — n/a = `[✗]` Rétracté {#8-cell-7-n-a-retracted}

**Question :** *qu’est-ce qui a été tenté et rejeté ?*

Un `[✗]` Rétracté n’est pas une configuration CVE ; c’est la
*négation* de l’espace de configurations. L’artefact a été
délibérément retiré — réfuté, déprécié ou sorti du périmètre.
L’enregistrement est conservé comme *exemple négatif* dans la
chronique d’audit.

Citer un cog `[✗]` constitue
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033).

**Exemple détaillé :** un cog implémentant l’ancien chiffrement DES
est rétracté avec la raison « primitive faible — dépréciée par NIST
SP 800-131A » et le remplacement `my_app.crypto.aes256_gcm`.

## 9. Théorème de clôture — analyse exhaustive par cas {#closure-theorem}

> **Théorème (clôture CVE à sept cellules).** Soit
> $\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ l’ensemble des
> modes par axe (`CveAxisMode.Positive`, `Partial`, `Absent`). L’espace
> de configurations $\mathcal{M}^3$ comporte 27 cellules. Chaque cellule
> migre de façon unique sous `seven_configurations_closure_witness` vers
> l’un des six glyphes productifs du §1 (`[T]`, `[D]`, `[C]`, `[P]`,
> `[H]`, `[I]`), tandis que le septième glyphe `[✗]` Rétracté se situe
> hors de $\mathcal{M}^3$ en tant que méta-état (retrait délibéré).

La preuve s’effectue par analyse exhaustive par cas sur
$\mathcal{M}^3$. Modes des cas :
- $\checkmark$ (`Positive`) — axe positif (constructeur présent,
  vérifieur présent, exécutable) ;
- $\blacklozenge$ (`Partial`) — axe partiel (témoin formulé,
  vérification conditionnelle, délégation externe ou trivialité par
  définition) ;
- $\times$ (`Absent`) — axe absent.

La table de migration est opérationnelle : chaque cellule soit
*coïncide* avec une cellule productive, soit *migre* vers l’une
d’elles lorsque l’artefact arrive à maturation (selon la
[règle de décision §10](#deciding-rule)).

| # | C | V | E | Glyphe témoin | Raison |
|---|---|---|---|---|---|
| 1 | $\checkmark$ | $\checkmark$ | $\checkmark$ | `[T]` Théorème | clôture complète — coïncide avec la cellule 1 du §1 |
| 2 | $\checkmark$ | $\checkmark$ | $\blacklozenge$ | `[C]` Conditionnel | un E partiel s’élève en conditionnel sur E sous un environnement déclaré |
| 3 | $\checkmark$ | $\checkmark$ | $\times$ | `[C]` Conditionnel | preuve papier-crayon ; la condition consigne l’extracteur manquant |
| 4 | $\checkmark$ | $\blacklozenge$ | $\checkmark$ | `[C]` (par défaut ; se spécialise en `[D]` ou `[P]` selon la nature de V-partiel) | un V partiel est trié selon le type de partialité — voir la sous-classification V-partiel ci-dessous |
| 5 | $\checkmark$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Conditionnel | V et E tous deux partiels ; la conjonction se lit comme une clôture conditionnelle |
| 6 | $\checkmark$ | $\blacklozenge$ | $\times$ | `[C]` Conditionnel | clôture conditionnelle consignant l’état V-partiel et E-absent |
| 7 | $\checkmark$ | $\times$ | $\checkmark$ | `[H]` Hypothèse | code exécutable sans vérification — rétrogradé en `[H]` avec un plan de maturation jusqu’à ce qu’il soit prouvé |
| 8 | $\checkmark$ | $\times$ | $\blacklozenge$ | `[H]` Hypothèse | constructeur présent, pas de V, E partiel — implémentation spéculative sans spécification |
| 9 | $\checkmark$ | $\times$ | $\times$ | `[H]` Hypothèse | constructeur sans V ni E — formulation nue qui compile |
| 10 | $\blacklozenge$ | $\checkmark$ | $\checkmark$ | `[C]` Conditionnel | un C partiel se lit comme une construction conditionnelle (schéma typé ou implémentation de référence bornée) |
| 11 | $\blacklozenge$ | $\checkmark$ | $\blacklozenge$ | `[C]` Conditionnel | C et E partiels avec V présent — clôture conditionnelle |
| 12 | $\blacklozenge$ | $\checkmark$ | $\times$ | `[C]` Conditionnel | C partiel, V présent, E absent — preuve sans exécution |
| 13 | $\blacklozenge$ | $\blacklozenge$ | $\checkmark$ | `[C]` Conditionnel | C et V partiels, E présent — prototype exécutable sous hypothèses |
| 14 | $\blacklozenge$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Conditionnel | tout-partiel — coïncide avec la cellule 3 du §1 |
| 15 | $\blacklozenge$ | $\blacklozenge$ | $\times$ | `[H]` Hypothèse | C+V partiels, pas de E — pari exigeant un plan de maturation |
| 16 | $\blacklozenge$ | $\times$ | $\checkmark$ | `[H]` Hypothèse | C partiel, pas de V, E présent — prototype exécutable sans spécification, pari muni d’un plan |
| 17 | $\blacklozenge$ | $\times$ | $\blacklozenge$ | `[H]` Hypothèse | C partiel, pas de V, E partiel — état d’hypothèse |
| 18 | $\blacklozenge$ | $\times$ | $\times$ | `[H]` Hypothèse | C partiel seul — coïncide avec la cellule 5 du §1 |
| 19 | $\times$ | $\checkmark$ | $\checkmark$ | `[I]` Interprétation *(transitoire)* | V et E sans C constituent une vérification à l’exécution sans témoin constructif ; doit ajouter un témoin C ou être retiré |
| 20 | $\times$ | $\checkmark$ | $\blacklozenge$ | `[I]` *(transitoire)* | identique à la cellule 19 avec un E plus faible — doit mûrir ou être retirée |
| 21 | $\times$ | $\checkmark$ | $\times$ | `[I]` *(transitoire)* | V seul est opérationnellement vide ; transitoire |
| 22 | $\times$ | $\blacklozenge$ | $\checkmark$ | `[I]` *(transitoire)* | E sans C est un artefact boîte noire ; doit mûrir en `[H]` (avec plan sur C) ou être retiré |
| 23 | $\times$ | $\blacklozenge$ | $\blacklozenge$ | `[I]` *(transitoire)* | V et E partiels sans C — purement descriptif |
| 24 | $\times$ | $\blacklozenge$ | $\times$ | `[I]` *(transitoire)* | V partiel seul — descriptif |
| 25 | $\times$ | $\times$ | $\checkmark$ | `[I]` *(transitoire)* | code exécutable sans spécification ni témoin — doit mûrir en `[H]` avec un plan de maturation (`@plan(...)`) |
| 26 | $\times$ | $\times$ | $\blacklozenge$ | `[I]` *(transitoire)* | E partiel seul — descriptif |
| 27 | $\times$ | $\times$ | $\times$ | `[I]` Interprétation | cellule vide — coïncide avec la cellule 6 du §1 |
| $\bot$ | n/a | n/a | n/a | `[✗]` Rétracté | méta-état hors de $\mathcal{M}^3$ : retrait délibéré ; enregistrement conservé comme exemple négatif |

**Sous-classification V-partiel (utilisée dans la cellule 4) :**

| Mode V-partiel | Migre vers |
|---|---|
| `trivial` (définition par décret) | `[D]` Définition (cellule 2 du §1) |
| `external` (délégué à une citation de confiance) | `[P]` Postulat (cellule 4 du §1) |
| `conditional` (sous hypothèses déclarées) | `[C]` Conditionnel (cellule 3 du §1) |

**Clôture (fin de preuve).** Chaque cellule de $\mathcal{M}^3$ s’est
vu attribuer une cible de migration productive unique. Les représentants
directs dans $\mathcal{M}^3$ sont les cellules 1 (`[T]`), 4 (`[D]` /
`[P]` / `[C]` selon la nature de V-partiel), 14 (`[C]`), 18 (`[H]`) et
27 (`[I]`) ; toutes les autres cellules sont *transitoires* et la règle
de décision (§10) les conduit soit vers une cellule productive (via
l’Action A — complétion, ou l’Action B — rétrogradation), soit vers le
retrait ou la suppression (Action C). Avec le méta-état `[✗]` Rétracté,
les sept configurations du §1 constituent les **attracteurs stables** de
tout l’espace de configurations. ∎

Le témoin de clôture côté Verum est
`seven_configurations_closure_witness(c, v, e)` dans
`core/architecture/types.vr` (qui renvoie le glyphe productif le plus
général — `[C]` pour V-partiel — pour toute cellule d’entrée), reflété
dans `crates/verum_kernel/src/arch.rs::seven_configurations_closure_witness`,
et testé par épinglage via `pin_seven_configurations_closure_exhaustive`
dans `crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 10. La règle de décision — trois actions {#deciding-rule}

Lorsque la clôture CVE est **violée relativement au dessein déclaré
de l’artefact** (voir
[terminaison de l’audit](./overview.md#purpose-disclosure)), l’audit
applique l’une des trois actions de décision. Si le dessein déclaré
est satisfait et qu’il n’existe aucun défaut vis-à-vis de lui, aucune
action n’est appliquée — l’artefact est conservé tel quel et l’audit
se clôt (la [quatrième résolution](./overview.md#purpose-disclosure) :
préservation sans modification).

### Action A — Complétion de la composante manquante {#action-a-replenishment-of-the-missing-component}

Si la composante manquante peut être construite dans un délai
raisonnable, elle est construite.

- **Exemple en mathématiques.** *« Il existe un point fixe de
  l’opérateur $\mathcal{T}$ »* avec $\mathcal{T}$ contractant
  satisfait l’axe V (théorème de Banach) mais pas l’axe C (aucun
  témoin explicite). Compléter : énoncer la procédure itérative
  $x_{n+1} = \mathcal{T}(x_n)$ et prouver la convergence ; le point
  limite est le témoin constructif, et l’axe E suit automatiquement.
  Configuration V → CVE⁺.
- **Exemple en génie logiciel.** Une spécification affirme une API
  sans implémentation de référence : l’axe C est violé. Compléter :
  écrire une implémentation de référence, la valider par la batterie
  de tests. Configuration V → CVE⁺.
- **Exemple en système juridique.** Une loi déclare un droit sans
  procédure de réalisation : l’axe E est violé. Compléter : élaborer
  une procédure d’application, la ratifier par législation
  subordonnée. Configuration CV → CVE⁺.

### Action B — Rétrogradation de statut {#action-b-status-downgrade}

Si la complétion n’est pas possible dans un délai raisonnable, le
statut de l’artefact est rétrogradé vers un statut qui reflète la
configuration réelle. Une hypothèse sans preuve ni contre-exemple
passe au statut `[H]` (ou son analogue de domaine : un élément de
backlog, une question scientifique ouverte, un projet de loi en
attente).

### Action C — Suppression {#action-c-deletion}

Si ni la complétion ni la rétrogradation ne produisent un résultat
sensé, l’artefact est supprimé. Le cas canonique : une assertion
métaphysique *« X est Y »* sans préciser la catégorie dans laquelle
l’identification a lieu et sans foncteur formel entre les concepts ne
possède aucune configuration CVE. Supprimer.

### Élimination universelle des assertions à statut indéterminé {#universal-removal-of-unclear-status-assertions}

Tout corpus CVE-L5 revendiquant un statut agrégé mature `[T]` élimine
les assertions **dépourvues d’une configuration CVE-L0 définie**. Le
mécanisme se spécialise selon le domaine : en théorie mathématique,
les assertions CVE-L0 de statut `[I]` sont retirées avant l’édition
canonique ; en génie logiciel, les commentaires *« TODO: figure
out »* sont purgés avant la livraison ; dans les systèmes juridiques,
les normes dépourvues de procédure d’application définie sont écartées
lors de la codification ; dans les standards, les formulations vagues
sont retirées lors de la finalisation. Le prédicat de maturité CVE-L5
est le suivant : **chaque artefact CVE-L0 du corpus possède une
configuration CVE précisément déterminée, fixée par un statut
explicite issu de la
[taxonomie à sept symboles](./seven-symbols.md)**.

### Règle de résolution, sous forme tabulaire {#solving-rule-in-tabular-form}

Selon le [protocole d’audit](../audit-protocol.md#purpose-termination)
(où `C` correspond à `CveThresholdK` sur les types de seuils Verum et du
noyau) :

| Configuration des réponses C / V / E | Action |
|---|---|
| Les trois « oui » | Fermé-CVE, statut mature, conserver |
| Deux « oui » + un « non » ou « partiel » | Action A (compléter) ou Action B (rétrograder) |
| Un « oui » + deux « non » ou « partiel » | Action B (rétrograder en hypothèse) ou Action C (supprimer) |
| Les trois « non » | Action C (supprimer) |

La règle de décision est uniforme d’un domaine à l’autre ; seuls les
critères « oui » / « partiel » / « non » pour chaque axe varient
selon le domaine.

## 11. La table de vérité est *fermée* {#11-the-truth-table-is-closed}

Ajouter une nouvelle configuration productive exigerait soit une
nouvelle combinaison de modes C/V/E, soit un nouveau mode sur l’un
des axes (au-delà de présent / partiel / conditionnel / externe /
absent). La contrainte de conception de Verum est que les sept
configurations sont *fermées* : aucune nouvelle variante n’est admise
sans une extension correspondante des modes C/V/E.

Cette clôture est la *C-positivité du cadre en L6* — le cadre CVE,
interrogé sur lui-même, répond « les sept configurations canoniques
sont exactement les cellules productives de la table de vérité ».
Une nouvelle configuration réfuterait cette réponse.

## 12. Références croisées {#12-cross-references}

Marqueurs de relation selon la convention introduite dans
[trois axes §5](./three-axes.md#5-cross-references) :

- *cadre :* [Vue d’ensemble CVE](./overview.md) — le cadre universel.
- *cadre :* [Trois axes](./three-axes.md) — les dimensions C / V / E
  dont cette page énumère la table de vérité.
- *spécialisation :* [Sept symboles canoniques](./seven-symbols.md)
  — référence des glyphes pour les sept cellules.
- *raffinement :* [Sept couches](./seven-layers.md) — application
  stratifiée de CVE à travers les mêmes configurations.
- *raffinement :* [Hygiène d’articulation](./articulation-hygiene.md)
  — discipline des interdictions de registre en CVE-L6.
- *opérationnalisation :* [Primitive Lifecycle](../primitives/lifecycle.md)
  — la primitive ATS-V qui porte les sept glyphes.
