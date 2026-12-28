---
sidebar_position: 5
title: "CVE — sept couches (L0 .. L6)"
description: "Les mêmes trois questions CVE produisent des réponses différentes aux couches objet, preuve, méthode, fondation, forme, communication et cadre. La stratification en sept couches organise les portes d’audit de Verum."
slug: "/fr/docs/architecture-types/cve/seven-layers"
locale: "fr"
canonicalId: "architecture-types/cve/seven-layers"
canonicalSha256: "d907d5cf43c9d317"
---

# CVE — sept couches (L0 .. L6) {#cve-seven-layers-l0-l6}

## Auto-application CVE du document {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "stratification of CVE application into seven layers + Verum-to-spec mapping",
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

`Lifecycle` : `[D]` Définition de la stratification en sept couches
(les couches sont définies ici ; toute révision passe par la
[chronique des révisions architecturales](./architectural-revisions.md)).

Le cadre CVE pose trois questions : *constructif ? vérifiable ?
exécutable ?* Poser ces questions sur *le même artefact* à
différentes couches d’abstraction produit des réponses différentes —
et les couches doivent être maintenues distinctes afin d’éviter les
erreurs de catégorie.

La stratification a un sens opérationnel : une vérification de clôture
CVE à une couche utilise un jeu d’outils donné, à une autre un jeu
différent. **Mélanger les couches** est une source typique de défauts
insaisissables qui se dissimulent dans l’imprécision du *niveau* auquel
vit une assertion. L’ensemble à sept couches est un **ensemble de
travail** qui offre une séparation nette entre les types d’artefacts
auxquels chaque outil opérationnel s’adresse ; des stratifications plus
grossières mélangent des classes d’outils au sein d’une même couche, des
stratifications plus fines génèrent des doublons inter-couches. Le choix
est opérationnel, non dogmatique ; une révision du nombre de couches est
consignée dans la
[chronique des révisions architecturales](./architectural-revisions.md)
lorsque des observations systématiques montrent que la stratification
actuelle engendre des fuites inter-couches ou une duplication d’outils.

Verum stratifie l’application de CVE en **sept couches**, de L0 à L6.
Chaque porte d’audit vise une couche spécifique ; `verum audit --bundle`
orchestre les portes configurées et enregistre les diagnostics
d’exécution par porte sans confondre les obligations propres à chaque
couche (voir §9 ci-dessous).

Cette page présente les sept couches, ce que chaque couche demande, et
quelle porte d’audit opère à chaque couche.

## 1. Les sept couches en un coup d’œil {#1-the-seven-layers-at-a-glance}

| Couche | Sujet de la question CVE | Exemple de questionneur |
|---|---|---|
| **L0** | L’objet lui-même — code, valeur, énoncé de théorème | « `add(2, 3) = 5` est-il C-V-E ? » |
| **L1** | La preuve — le terme de preuve ou le certificat | « La *preuve* de `add(2, 3) = 5` est-elle C-V-E ? » |
| **L2** | La méthode de preuve — la tactique / stratégie de vérification | « La *tactique* utilisée est-elle C-V-E ? » |
| **L3** | La fondation de la méthode de preuve — la métathéorie | « ZFC + 2-inacc est-il C-V-E ? » |
| **L4** | La forme architecturale (`Shape`) qui porte la preuve | « La `Shape` du cog est-elle C-V-E ? » |
| **L5** | La communication de la preuve à un lecteur | « Le rapport d’audit est-il C-V-E ? » |
| **L6** | Le cadre lui-même — CVE appliqué à CVE | « CVE est-il C-V-E ? » |

Chaque porte d’audit possède une couche. Combiner le verdict d’une
porte avec des portes situées à d’autres couches sans normalisation
constitue une erreur de catégorie.

## 2. L0 — l’objet {#2-l0-the-object}

**Sujet :** l’artefact dont la correction est en jeu — un corps de
fonction, une valeur, un énoncé de théorème, une constante de
configuration.

**Question C :** l’artefact possède-t-il un constructeur — existe-t-il
une procédure qui le produit ?

**Question V :** l’artefact possède-t-il une vérification — existe-t-il
une procédure qui le vérifie ?

**Question E :** l’artefact se réduit-il à du code exécutable ?

**Porte d’audit à cette couche :** `verum check` et `verum verify`
opèrent sur L0. Le vérificateur de types confirme C ; le moteur de
vérification formelle vérifie V ; le compilateur AOT confirme E.

**Exemple :** une fonction `@verify(formal)` dans un cog de traitement
des paiements. L0 demande : *cette fonction est-elle définie de façon
constructive, vérifiable formellement et compilable en AOT ?* Le
compilateur répond aux trois.

## 3. L1 — la preuve {#3-l1-the-proof}

**Sujet :** non pas l’artefact, mais sa preuve — le terme de preuve, le
certificat de preuve, le témoin de décharge du noyau.

**Question C :** la preuve possède-t-elle un terme de preuve
constructif ?

**Question V :** le terme de preuve est-il revérifiable ?

**Question E :** le terme de preuve se réduit-il à un artefact
computationnel (typiquement sans effet / *no-op*) ?

**Porte d’audit à cette couche :** `verum audit --kernel-recheck`
parcourt chaque élément revérifiable par le noyau dans l’ensemble des
modules du projet et revérifie son terme de preuve vis-à-vis de la base
de confiance.

**Pourquoi cette couche est distincte de L0 :** une fonction peut être
correcte (L0) sans qu’une preuve explicite soit fournie (L1). Une
fonction peut avoir une preuve (L1 C-positif) que le noyau ne revérifie
pas (L1 V-absent).

## 4. L2 — la méthode de preuve {#4-l2-the-proof-method}

**Sujet :** *comment* la preuve a été produite — la tactique, le moteur
de vérification ou la recherche par synthèse.

**Question C :** la tactique est-elle constructive ?

**Question V :** la sortie de la tactique est-elle revérifiable
indépendamment du moteur de recherche spécifique ?

**Question E :** la tactique s’exécute-t-elle ?

**Porte d’audit à cette couche :** `verum audit --kernel-soundness`
vérifie la dérive de la liste des règles et émet des fichiers abstraits
de modèle de règles pour **Coq** (`kernel_soundness.v`) et **Lean 4**
(`KernelSoundness.lean`) sous `target/audit-reports/kernel-soundness/`
(l’option distincte `--external-prover-replay` pilote des prouveurs
externes) ; `verum smt-stats` lit la télémétrie de routage de session
(`smt-stats.json`) persistée par `verum build` (les sous-commandes
`check` et `verify` n’appellent pas actuellement
`smt_stats::persist_stats`) et rapporte les décomptes d’objectifs,
les résultats, la répartition anonymisée des stratégies
(`Single-engine routing`, `Parallel (thorough)`, `Cross-validated`) et
les ventilations par théorie.

**Pourquoi cette couche est distincte de L1 :** un certificat de preuve
(L1) peut être revérifiable (L1 V-positif) indépendamment de la
disponibilité persistante du moteur de vérification d’origine (L2
E-positif). Si le moteur de recherche change, le verdict L1 n’est pas
affecté tandis que le verdict L2 change.

## 5. L3 — la métathéorie {#5-l3-the-meta-theory}

**Sujet :** la base métathéorique sous laquelle la méthode de preuve est
valide — ZFC, ZFC + N inaccessibles, HoTT, etc.

**Question C :** la métathéorie est-elle elle-même constructive (par
exemple CIC) ou classique (par exemple ZFC + LEM) ?

**Question V :** la cohérence de la métathéorie est-elle prouvable
depuis un système plus fort ?

**Question E :** la métathéorie admet-elle l’extraction de programmes ?

**Porte d’audit à cette couche :** `verum audit --reflection-tower`
inspecte les quatre étages de réflexion nommés (`Base`,
`StableUnderUniverseAscent`, `BoundedByOneInaccessible`,
`AbsoluteBoundaryEmpty`) et émet des diagnostics structurels
(`proof_status: "structural_only"`, `load_bearing: false`, zéro décharge
de preuve — les preuves de théorèmes requièrent un rejeu lié à
l’énoncé). `verum audit --framework-axioms` énumère chaque citation
`@framework(...)` vers des corpus externes.

**Pourquoi cette couche est distincte de L2 :** une tactique (L2) peut
utiliser LEM en interne ; la validité de LEM est une question L3 (la
métathéorie l’admet-elle ?), et non une question L2 (la tactique
s’exécute-t-elle ?).

## 6. L4 — la forme architecturale {#6-l4-the-architectural-shape}

**Sujet :** la `Shape` `@arch_module(...)` du cog — ses capacités, son
cycle de vie, sa fondation, son niveau, sa strate et ses déclarations
CVE.

**Question C :** la `Shape` est-elle réalisée de façon constructive ?

**Question V :** le vérificateur de types architectural admet-il la
`Shape` vis-à-vis du corps ?

**Question E :** la `Shape` s’efface-t-elle proprement à la compilation
sans artefacts à l’exécution ?

**Portes d’audit à cette couche :**

- `verum audit --arch-discharges` répartit les 20 intrinsèques du noyau
  ATS-V dans `audit.rs` (correspondant à la liste `ARCH_CLAIMS` à 28
  entrées et au catalogue à 46 motifs `AP-001`..`AP-046`).
- `verum audit --arch-corpus` et la passe `phase_ats_v` du compilateur
  vérifient les cogs annotés du projet au regard du sous-ensemble
  branché du catalogue à 46 motifs (déclarations par cog, capacités
  inférées, cycles d’arêtes `mount`, vérifications fondation/cycle de vie
  des pairs et règles d’honnêteté des preuves ; les prédicats du noyau
  non branchés restent exercés via `arch_probe` et les tests du noyau).
- `verum audit --counterfactual` exécute la batterie de sûreté
  contrefactuelle à cinq entrées sur la ligne de base à 11 métriques.
- `verum audit --adjunctions` vérifie les quatre reconnaisseurs
  canoniques d’adjonctions de refactorisation.

**Pourquoi L4 est distincte :** L4 est le point de rencontre entre les
engagements architecturaux et le corps du cog. Réussir les contrôles
structurels L4 confirme que les formes déclarées et les prédicats
d’anti-patrons concordent — cela ne décharge pas les obligations de
preuve de théorèmes L0/L1, et `verum audit --bundle` positionne
explicitement `l4_load_bearing: false` (voir §9 ci-dessous).

## 7. L5 — la communication {#7-l5-the-communication}

**Sujet :** la manière dont le verdict est communiqué à un lecteur — la
sortie JSON d’audit, le texte de survol LSP, le message de diagnostic.

**Question C :** le rapport est-il constructivement productible ?

**Question V :** le rapport est-il auto-cohérent (valide vis-à-vis du
schéma, champs recoupés) ?

**Question E :** le rapport s’exécute-t-il, au sens où il est analysable
par l’outillage en aval ?

**Porte d’audit à cette couche :** chaque sous-commande d’audit émet un
rapport JSON versionné sous `target/audit-reports/` ; les consommateurs
en aval aiguillent leur traitement selon les champs explicites
`schema_version` et d’autorité de preuve de chaque rapport.

**Pourquoi cette couche importe :** un projet peut réussir ses contrôles
L4 tout en produisant un JSON d’audit incohérent (champs manquants,
qualificateurs de portée omis). L5 intercepte les erreurs de rapport et
de schéma plutôt que les erreurs de niveau objet.

## 8. L6 — le cadre lui-même {#9-l6--the-frame-itself}

**Sujet :** CVE appliqué à CVE. *Le cadre CVE est-il C-V-E ?*

**Question C :** le cadre peut-il être réalisé en code ? (Oui —
l’énumération `Lifecycle` de Verum, le répartiteur d’audit, l’exécuteur
de portes d’audit.)

**Question V :** le cadre admet-il une revérification ? (Oui — les tests
d’épinglage inter-côtés vérifient l’alignement des variantes, des
glyphes et des assistants entre `core/architecture/*.vr` et
`crates/verum_kernel/src/arch*.rs`.)

**Question E :** le cadre s’exécute-t-il ? (Oui — chaque porte d’audit
est une sous-commande exécutable.)

**Gouvernance à cette couche :** les interdictions de registre L6
servent de critères de revue d’articulation sur les assertions et
chroniques d’audit, complétés au niveau du système de types par la bande
d’hygiène d’articulation CVE (`AP-033`..`AP-040`).
`verum audit --bundle` exécute les diagnostics d’exécution configurés
(`l4_load_bearing: false`) et n’implémente pas de preuve automatisée
universelle d’auto-application L6 (voir
[Hygiène d’articulation §3](./articulation-hygiene.md#3-the-l6-audit-gate)).

## 9. L’assertion porteuse en L4 {#9-the-l4-load-bearing-claim}

Les sept couches décrivent des obligations distinctes ; une sortie de
processus réussie ne les décharge pas. `verum audit --bundle` émet des
diagnostics d’exécution liés à une exécution donnée et positionne
`l4_load_bearing` à `false`. Il n’importe pas d’artefacts historiques
comme preuves actuelles et ne prouve pas non plus une assertion
universelle sur toutes les couches du corpus. L’admission d’une preuve
exige l’énoncé exact, les hypothèses et le témoin vérifié pour chaque
obligation. Voir [rejeu natif](../../tooling/native-proof-replay.md).

## 10. Pourquoi une stratification ? {#10-why-a-stratification-at-all}

Une objection naturelle : *« si chaque couche pose les mêmes trois
questions, pourquoi ne pas tout aplatir ? »* Voici les raisons :

1. **Verdicts différents selon les couches.** Une fonction peut être
   valide en L0 (le corps est correct) tout en étant dépourvue d’un
   certificat de preuve revérifié en L1. Aplatir ferait perdre cette
   distinction.
2. **Portes d’audit différentes selon les couches.** L’entrée et la
   sortie de chaque porte sont spécifiques à une couche. Un cadre aplati
   ne saurait pas comment combiner `--kernel-recheck` (L1) avec
   `--arch-discharges` (L4).
3. **Responsabilités différentes selon les couches.** L0 relève de la
   responsabilité du développeur ; L1 de celle du vérifieur ; L3 de
   celle de la métathéorie ; L6 de celle du concepteur du cadre. Aplatir
   confondrait les responsabilités.

Comme indiqué dans l’introduction et consigné dans le
[Défaut 6 de la chronique des révisions architecturales](./architectural-revisions.md#first-entry),
la stratification en sept couches est un **ensemble de travail**
opérationnel plutôt qu’un dogme : elle maintient nettement séparées ces
classes d’outils et ces responsabilités, et le nombre de couches reste
révisable via la chronique si des fuites inter-couches systématiques ou
des duplications d’outils sont observées.

## 11. Correspondance avec la stratification universelle de l’architecture CVE {#11-mapping-to-the-universal-cve-architecture-stratification}

> **Déclarations de section.** `FormalAnchoring` :
> `CurryHowardLawvere` — la stratification universelle est formulée en
> termes catégoriques CHL. `Substrate` : `AnalyticDecompositional`.
> `Lifecycle` : `[D]` Définition (définit la correspondance ; pas un
> théorème).

Les sept couches de Verum ci-dessus constituent un **raffinement
opérationnel** de la stratification universelle en sept couches de
l’architecture CVE. La stratification universelle, applicable à tout
système de connaissances (théories mathématiques, corpus scientifiques,
systèmes juridiques, architectures neuronales), distingue sept classes
d’objets par niveau d’abstraction :

| Couche CVE universelle | Classe d’objets | Ce qui y réside |
|---|---|---|
| **CVE-L0 — Objet** | assertions concrètes à contenu thématique | théorèmes, définitions, programmes exécutables munis de spécifications vérifiées, modèles physiques à prédictions énoncées, lois en vigueur, modèles entraînés à poids fixes |
| **CVE-L1 — Métalangage** | assertions SUR les objets L0 | métathéorèmes (Gödel, Tarski, Lawvere), classifications de systèmes formels, théorèmes d’impossibilité (*no-go*), théorèmes sur les limites de l’apprentissage algorithmique |
| **CVE-L2 — Méthodologique** | protocoles de production de L0/L1 | la [taxonomie de statuts à sept symboles](./seven-symbols.md), l’hygiène d’articulation, la discipline du dessein déclaré, les protocoles de revue de code, les standards d’évaluation par les pairs |
| **CVE-L3 — Méta-méthodologique** | discipline de construction de L2 | procédure de révision architecturale, chronique des révisions, spécifications anticipatrices pour des disciplines qui n’existent pas encore |
| **CVE-L4 — Architecturale** | l’ancrage formel de CVE lui-même | [Curry-Howard-Lawvere](./overview.md#anchoring-disclosure), invariance de Yoneda, ancrages de domaine parallèles (théorie des automates, théorie du contrôle, protocoles distribués, systèmes fonctionnels, conception institutionnelle) |
| **CVE-L5 — Structurelle** | invariants au niveau du corpus | régénérabilité, antifragilité, minimalité, accès stratifié, la chronique d’audit comme propriété de corpus |
| **CVE-L6 — Antiphilosophique** | interdictions de registre structurelles | onto-déclarations, appels traditionnels en guise de justifications, appels phénoménologiques, appels d’autorité, gestes interprétatifs (voir [hygiène d’articulation](./articulation-hygiene.md)) |

Les deux stratifications sont des **raffinements compatibles** de la
même loi architecturale :

| Couche Verum | Couche CVE universelle dans laquelle elle opère | Relation |
|---|---|---|
| Verum L0 (l’objet — code, valeur, énoncé de théorème) | CVE-L0 | raffinement d’assertion concrète |
| Verum L1 (le terme de preuve / certificat) | CVE-L0 | raffinement d’assertion concrète (la preuve est aussi un objet) |
| Verum L2 (la méthode de preuve — tactique / stratégie de vérification) | CVE-L2 (méthodologique) | la tactique de Verum EST un protocole méthodologique |
| Verum L3 (la métathéorie) | CVE-L4 (architecturale) | la métathéorie fait partie de l’ancrage formel |
| Verum L4 (la forme architecturale) | CVE-L4 (architecturale) | correspondance de nom : la forme de Verum est la loi architecturale opérationnalisée |
| Verum L5 (le rapport d’audit) | CVE-L5 (structurelle) | le rapport EST un artefact structurel au niveau du corpus |
| Verum L6 (le cadre lui-même) | CVE-L6 (antiphilosophique) | correspondance de nom : auto-application de CVE à lui-même |

Les deux stratifications s’alignent en L4 en tant que couche de *forme
architecturale* ; les diagnostics architecturaux par porte rapportent
les vérifications de forme L4 séparément du rejeu de preuves L0/L1, et
`verum audit --bundle` conserve `l4_load_bearing: false` afin que les
résumés de diagnostics ne soient jamais confondus avec des preuves
formelles. Les écarts ailleurs relèvent de conventions de présentation,
non d’un désaccord architectural.

Pour la plupart des travaux d’ingénierie Verum, la stratification locale
constitue le vocabulaire opérationnel ; pour les travaux d’architecture
CVE inter-domaines (par exemple, appliquer CVE à un système de
connaissances hors Verum), la correspondance universelle est canonique.

## 12. Les propres sous-couches L0..L7 d’ATS-V — clarification {#12-ats-v-s-own-l0-l7-sub-layers-clarification}

ATS-V utilise des *sous-couches internes* L0..L7 (par exemple, L0
primitives architecturales, L1 annotations au niveau du cog, L2
vérifications inter-cogs, L3 motifs du catalogue, ...) pour organiser sa
propre implémentation. Ces sous-couches vivent *entièrement à
l’intérieur* de CVE-L4 — elles représentent une granularité au niveau de
l’implémentation pour la couche de forme architecturale.

La collision de nommage est levée par préfixe :

- Lorsqu’on traite du cadre CVE universel, préfixer par `CVE-Ln` :
  CVE-L0, CVE-L4, CVE-L6.
- Lorsqu’on traite de la pile de vérification de Verum (la
  stratification principale de cette page), préfixer par `Verum-Ln` :
  Verum-L0, Verum-L4 (correspond à CVE-L4 par son nom).
- Lorsqu’on traite de l’organisation interne d’ATS-V (sous-couches à
  l’intérieur de Verum-L4 = CVE-L4), préfixer par `ATS-V-Ln` :
  ATS-V-L0, ATS-V-L4.

Une documentation qui mélange ces conventions sans préfixe est candidate
à la vérification d’hygiène d’articulation L6 —
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
dans la bande d’hygiène d’articulation CVE (`CveAh`).

## 13. Références croisées {#13-cross-references}

Marqueurs de relation selon la convention introduite dans
[trois axes §5](./three-axes.md#5-cross-references) :

- *cadre :* [Vue d’ensemble CVE](./overview.md) — loi architecturale CVE
  universelle.
- *cadre :* [Trois axes](./three-axes.md) — axes C/V/E que cette
  stratification organise.
- *raffinement :* [Sept configurations](./seven-configurations.md) —
  table de vérité spécialisant les mêmes axes.
- *raffinement :* [Sept symboles canoniques](./seven-symbols.md) —
  taxonomie de glyphes spécialisant les mêmes axes.
- *spécialisation :* [Hygiène d’articulation](./articulation-hygiene.md)
  — discipline des interdictions de registre en CVE-L6 à la couche la
  plus haute.
- *opérationnalisation :* [Protocole d’audit](../audit-protocol.md) —
  exécuteur de portes d’audit combinant les diagnostics à travers les
  couches.
