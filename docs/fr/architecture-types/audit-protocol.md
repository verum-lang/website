---
sidebar_position: 13
title: "Protocole d’audit — exécuter les portes"
description: "Comment exécuter, interpréter et archiver les portes d’audit architectural. L’agrégateur de lot, la sémantique par porte et la surface à double verdict."
slug: "/fr/docs/architecture-types/audit-protocol"
locale: "fr"
canonicalId: "architecture-types/audit-protocol"
canonicalSha256: "6085fd8e062775f6"
---

# Protocole d’audit — exécuter les portes {#audit-protocol-running-the-gates}

La machinerie à la compilation d’ATS-V émet des diagnostics ; le **protocole
d’audit** est le flux de travail à l’exécution qui convertit ces diagnostics
en rapports archivables aptes à la validation. Le protocole s’articule
autour d’une unique surface CLI (`verum audit ...`) avec un petit ensemble de
portes qui se composent dans un **agrégateur de lot** de plus haut niveau.

Cette page documente :

1. Le catalogue des portes d’audit et ce que chacune vérifie.
2. L’agrégateur de lot et la portée de ses preuves.
3. Comment lire les sorties JSON, les archiver et les intégrer
   dans la CI.
4. La surface à double verdict (résumé pour le développeur + détail
   pour l’auditeur).

## 0. Terminaison par l’objectif déclaré (`Purpose`) {#purpose-termination}

Un audit naïf ne possède pas de critère de terminaison intégré : chaque
inspection peut révéler un raffinement, et le protocole dérive vers un
polissage infini. Selon
[CVE — terminaison d’audit via l’objectif déclaré](./cve/overview.md#purpose-disclosure),
l’audit se clôt relativement à l’**objectif déclaré** de chaque
artefact : le rôle pour lequel il est construit, avec des seuils explicites
sur les axes K/V/E.

Le champ `Shape.declarations.purpose: Maybe<Purpose>` côté Verum porte
cette déclaration :

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "payment.checkout fan-out router",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.TypecheckPlusTests,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.payment.checkout;
```

L’audit est **complet** lorsque la configuration de chaque artefact atteint
ses seuils déclarés. L’invocation en mode strict sur une Shape
sans `Purpose` déclaré constitue la collision de registre canonique
[`AP-037 BoundlessAudit`](anti-patterns/articulation.md#ap-037) :
l’audit n’a aucun critère de terminaison et dégénère en critique perpétuelle.

**Quatre fonctions de chaque cycle d’audit** (selon
[CVE — terminaison d’audit via l’objectif déclaré](./cve/overview.md#purpose-disclosure)) :

1. **Différencier** — détermine sur quel axe l’artefact est
   clos et sur lequel il ne l’est pas.
2. **Orienter vers l’objectif** — compare la configuration observée aux
   seuils déclarés.
3. **Traduire** — convertit les défauts observés en l’une des
   trois actions : réapprovisionner (Action A), rétrograder (Action B),
   supprimer (Action C).
4. **Terminer** — émet un verdict « audit complet » ou « un autre cycle
   est nécessaire ».

La quatrième fonction est ce qui distingue l’audit de la critique
perpétuelle. Sans fonction de terminaison explicite, les trois premières
tournent à vide.

## 1. Le catalogue des portes d’audit — `verum audit` {#1-the-catalog-of-audit-gates}

`verum audit` expose les portes sous forme de drapeaux. Chaque drapeau exécute
une porte ; les combinaisons sont explicites. Le catalogue organise ses portes
en huit bandes :

### 1.1 Bande sûreté du noyau {#1-1-kernel-soundness-band}

| Drapeau | Vérifie | Sortie |
|---------|---------|--------|
| `--kernel-rules` | La liste des règles d’inférence de la base de confiance (une ligne par règle avec citation) | `kernel-rules.json` |
| `--kernel-recheck` | Revérifie chaque théorème du projet par rapport à la base de confiance | `kernel-recheck.json` |
| `--kernel-soundness` | Inventaire abstrait des règles, couverture par backend et fichiers de schéma Lean / Coq | `kernel-soundness/` (multi-fichiers) |
| `--trust-extension-report` | Instantané par règle classifiant chaque règle du noyau selon son statut de décharge / citation | `trust-extension/report.json` |
| `--external-prover-replay` | Exécute le catalogue de schémas de sûreté du noyau via Lake (Lean 4) et `coqc` (Coq/Rocq) ; prend en charge `--backend` et `--strict` | `external-prover-replay.json` |
| `--differential-lean-checker` | Concordance certificat par certificat Rust ↔ Lean `ReferenceChecker` sur la batterie canonique | `differential-lean/{battery,agreement}.json` |
| `--kernel-v0-roster` | Le manifeste auto-hébergé Verum `kernel_v0` par rapport au système de fichiers | `kernel-v0-roster.json` |
| `--kernel-intrinsics` | Registre des intrinsèques du noyau — chaque entrée de répartition `kernel_*` | `kernel-intrinsics.json` |
| `--kernel-discharged-axioms` | Inventaire des preuves intrinsèques ; statut structurel et zéro décharge de preuve | `kernel-discharged-axioms.json` |
| `--differential-kernel` | Accord de noyau à trois emplacements (`proof_checker`, `proof_checker_nbe`, `kernel_v0`) | `differential-kernel.json` |
| `--differential-kernel-fuzz` | Fuzzer de propriétés par mutation sur le registre du noyau | `differential-kernel-fuzz.json` |
| `--reflection-tower` | Empreintes déclarées et diagnostics de réflexion finie, sans rejeu de théorèmes | `reflection-tower.json` |
| `--codegen-attestation` | Statut de décharge noyau par passe de génération de code (6 passes de codegen) | `codegen-attestation.json` |

### 1.2 Bande ATS-V (types architecturaux) {#1-2-ats-v-architectural-types-band}

| Drapeau | Vérifie | Sortie |
|---------|---------|--------|
| `--arch-discharges` | Le catalogue d’anti-modèles à 46 motifs et 20 intrinsèques du noyau ATS-V | `arch-discharges.json` |
| `--arch-coverage` | Densité d’annotations + rapport des Shapes manquantes | `arch-coverage.json` |
| `--arch-corpus` | Inventaire par Lifecycle des cogs annotés | `arch-corpus.json` |
| `--counterfactual` | Batterie de scénarios non destructifs sur les Shapes | `counterfactual.json` |
| `--adjunctions` | Détection d’adjonctions architecturales (4 paires canoniques) | `adjunctions.json` |
| `--yoneda` | Vérificateur d’équivalence de Yoneda selon §20.7 de la spéc. | `yoneda.json` |

### 1.3 Bande axiomes de cadre + citations {#1-3-framework-axiom-citation-band}

| Drapeau | Vérifie | Sortie |
|---------|---------|--------|
| `--framework-axioms` | Liste des citations — chaque marqueur `@framework(name, "...")` | `framework-axioms.json` |
| `--framework-conflicts` | Détecte les paires de citations dont les preuves sont mutuellement incohérentes | `framework-conflicts.json` |
| `--framework-soundness` | Classifieur de métadonnées de citation côté corpus ; les références ne certifient pas les preuves | `framework-soundness.json` |
| `--foundation-profiles` | Inventaire des fondations par cog (ZFC / HoTT / Cubical / Cic / MLTT / Eff / Custom) | `foundation-profiles.json` |
| `--accessibility` | Énumération des marqueurs `@accessibility(λ)` Diakrisis Axi-4 | `accessibility.json` |
| `--soundness-iou` | Règles non résolues par catégorie, avec décomptes distincts pour les admissions, références non vérifiées, opérations non prises en charge et jugements de modèle manquants | `soundness-iou.json` |
| `--dependent-theorems <axiom>` | Parcours du graphe d’application pour l’impact sur les théorèmes en aval | `dependent-theorems-<axiom>.json` |
| `--apply-graph` | Résolution des dépendances, obligations de théorèmes non vérifiées signalées séparément | `apply-graph.json` |
| `--bridge-discharge` | Rejeu des sites d’appel `apply kernel_*_strict(...)` dans le corps des preuves via `verum_kernel::dispatch_intrinsic` | `bridge-discharge.json` |
| `--bridge-admits` | Admissions de marqueurs de pont + leurs reconnaissances de dette de citation | `bridge-admits.json` |

### 1.4 Bande hygiène + cohérence {#1-4-hygiene-coherence-band}

| Drapeau | Vérifie | Sortie |
|---------|---------|--------|
| `--hygiene` | Vérification d’hygiène d’articulation : chaque self-X se factorise en `(Φ, κ, t)` | `hygiene.json` |
| `--hygiene-strict` | Hygiène en mode strict ; avertissements promus en erreurs | `hygiene-strict.json` |
| `--coord` | Énumération des coordonnées MSFS par cog (Foundation × Stratum) | `coord.json` |
| `--coord-consistency` | Cohérence des coordonnées MSFS inter-cogs (porte du supremum des coordonnées citées) | `coord-consistency.json` |
| `--no-coord` | Cogs dépourvus de déclarations de coordonnées MSFS | `no-coord.json` |
| `--coherent` | Cohérence opérationnelle : verdicts des certificats bidirectionnels α/ε | `coherent.json` |
| `--epsilon` | Audit de mise en acte côté ε (dualité Diakrisis 108.T) | `epsilon.json` |
| `--proof-honesty` | Classification syntaxique du corps des preuves en 9 catégories (aucun rejeu de preuve) ; s’associe à `verum_verification::contract_honesty` (`ARH-001..004`) | `proof-honesty.json` |

### 1.5 Bande inter-formats + export {#1-5-cross-format-export-band}

| Drapeau | Vérifie | Sortie |
|---------|---------|--------|
| `--round-trip` | Classification de statut d’aller-retour de dualité 108.T AC/OC (`Decidable` / `SemiDecidable` / `Undecidable`) | `round-trip.json` |
| `--cross-format-roundtrip` | Émission Coq (`.v`) et Lean 4 (`.lean`) par théorème vérifiée par `coqc` / `lean` (prend en charge `--docker`) | `cross-format-roundtrip/cross-format-roundtrip.json` |
| `--cross-format` | Porte bloquante CI inter-formats sur les backends externes requis (Coq, Lean 4, Isabelle, Dedukti) | stdout / JSON (`--format json`) |
| `--owl2-classify` | Graphe de classification ontologique OWL 2 FS pour le corpus | `owl2-classify.json` |

### 1.6 Bande mécanisation et couverture {#16-roadmap-coverage-band}

| Drapeau | Vérifie | Sortie |
|---------|---------|--------|
| `--htt-roadmap` | Couverture de mécanisation de la théorie des ∞-topos (Higher Topos Theory) de Lurie (`verum_kernel::mechanisation_roadmap`) | `htt-roadmap.json` |
| `--ar-roadmap` | Couverture de mécanisation des catégories localement présentables et accessibles d’Adámek–Rosický (1994) | `ar-roadmap.json` |
| `--manifest-coverage` | Couverture manifeste vs système de fichiers par manifeste de composant noyau | `manifest-coverage.json` |
| `--mls-coverage` | Classification de couverture du corpus MSFS | `mls-coverage.json` |
| `--verify-ladder` | Énumération de l’échelle de stratégie de vérification par cog | `verify-ladder.json` |
| `--ladder-monotonicity` | Vérification de monotonicité de l’ordinal ν sur l’échelle de vérification | `ladder-monotonicity.json` |

### 1.7 Bande outillage {#1-7-tooling-side-band}

| Drapeau | Vérifie | Sortie |
|---------|---------|--------|
| `--proof-term-library` | Inventaire des exemples canoniques de termes de preuve | `proof-term-library.json` |
| `--signatures` | Audit des signatures de provenance d’aller-retour inter-formats | `signatures.json` |
| `--attribute-registry` | Export du registre des attributs du compilateur (chaque attribut connu, cible et arité) | `attribute-registry.json` |
| `--stdlib-layers` | Classification des couches de la bibliothèque standard embarquée (`runtime` / `proof` / `meta`) | `stdlib-layers.{md,json}` |
| `--proof-archive` | Audit d’intégrité et de reçu des théorèmes de l’archive de preuves VBC embarquée | `proof-archive.{md,json}` |
| `--docker` | Modificateur de backend conteneur pour `--cross-format-roundtrip` (exécute `coqc` / `lean` dans des images canoniques) | modificateur pour `--cross-format-roundtrip` |

### 1.8 Agrégateur {#1-8-aggregator}

| Drapeau | Vérifie | Sortie |
|---------|---------|--------|
| `--bundle` | Diagnostics d’exécution des portes actuelles avec identité d’exécution et d’exécutable ; aucune revendication agrégée de preuve | `bundle.json` |

Les reçus liés à l’exécution ont des identités d’invocation distinctes même
lorsque les entrées sont inchangées. Des résultats sémantiques déterministes
ne font pas de deux exécutions une même exécution.

## 2. L’agrégateur de lot {#2-the-bundle-aggregator}

`verum audit --bundle` orchestre les portes d’audit configurées et enregistre
leurs résultats d’exécution sous un nouvel identifiant d’exécution et un hachage
d’exécutable. Il n’importe pas de fichiers de rapport hérités, dont les entrées
et l’invocation ne sont pas liées. `checks_passed` rapporte l’exécution des
portes configurées ; `l4_load_bearing` vaut `false`. Le lot n’est ni une preuve
ni un rejeu implicite de chaque théorème d’un dépôt. Voir
[rejeu natif](../tooling/native-proof-replay.md) pour les reçus de preuve
d’exécution exacte.

La signification du succès est spécifique à chaque porte. La résolution des
dépendances, la cohérence des métadonnées, les échantillons de diagnostic finis
et le rejeu de certificats répondent à des questions différentes. Un résultat
positif sur l’une ne décharge pas une obligation non vérifiée sur une autre.
`verum_kernel::verdict::VerificationVerdict::StructuralOnly` préserve cette distinction lors de
l’agrégation des verdicts.

Pour un flux d’admission de preuves, archivez l’énoncé source exact, ses
hypothèses explicites, le reçu d’élaboration et le résultat du certificat
natif. Un audit architectural vert ou une compilation externe réussie d’un
squelette généré ne sauraient remplacer ces artefacts.

## 3. Sémantique porte par porte {#3-gate-by-gate-semantics}

### 3.1 `--arch-discharges` — la porte du catalogue {#3-1-arch-discharges-the-catalog-gate}

Exécute la répartition des 20 intrinsèques de décharge noyau ATS-V
(8 intrinsèques de base, 4 de surface, 4 de moteur opérationnel et 4 de
clôture adversariale) et énumère l’ensemble des 46 entrées du
[catalogue à 46 motifs](./anti-patterns/overview.md) (`AP-001`..`AP-046`)
avec des codes RFC stables et des URL de documentation, en écrivant
`target/audit-reports/arch-discharges.json`. La porte se termine avec un
code de sortie non nul si l’un des intrinsèques listés échoue à être
réparti.

La vérification des anti-modèles par cog s’exécute dans `phase_ats_v`
pendant la compilation et sur l’ensemble du corpus avec `--arch-corpus`.
ATS-V ne comporte **aucun** attribut de suppression et aucune surcharge
globale de suppression : les franchissements intentionnels sont déclarés
au moyen de ponts typés ou de témoins (voir
[Ponts explicites et témoins](./anti-patterns/overview.md#6-suppressions-and-exceptions)).

### 3.2 `--counterfactual` — batterie de scénarios non destructifs {#3-2-counterfactual-non-destructive-scenario-battery}

La porte contrefactuelle exécute une batterie synthétique couvrant le produit
croisé de chaque
[`ArchProposition`](./mtac.md) canonique
avec l’[ensemble de référence `ArchMetric` à 11 métriques](./counterfactual.md).
Chaque entrée de la batterie pose la question :

> *Étant donné cette Shape, si nous modifions une primitive,
> l’invariant tient-il toujours ?*

Le verdict de la porte est `stable` lorsque chaque entrée de la batterie retourne
`HoldsBoth` (l’invariant tient à la fois dans le scénario de base et dans le
contrefactuel). Une entrée `HoldsBaseOnly` ou `HoldsAltOnly` indique un
invariant *fragile* — sa vérité dépend de la décision retenue. Une entrée
`HoldsNeither` indique que l’invariant échoue dans les deux branches — la
porte échoue.

Le JSON de sortie porte le champ `InvariantStatus` de chaque entrée de la batterie
(quatre branches : `HoldsBoth` / `HoldsBaseOnly` / `HoldsAltOnly` /
`HoldsNeither`) afin que les auditeurs puissent repérer les invariants fragiles
sans réexécuter la porte.

### 3.3 `--differential-kernel` — accord de noyau à trois emplacements {#3-3-differential-kernel-two-kernel-agreement}

Exécute la batterie de certificats canoniques à travers le registre à
**3 emplacements** `verum_kernel::kernel_registry::KernelRegistry::default()` :

1. **`proof_checker`** (Algorithme A) — vérification de types bidirectionnelle
   avec substitution explicite + WHNF (`verum_proof::proof_checker`,
   réexporté dans `verum_kernel::proof_checker`), la base de confiance de
   style LCF.
2. **`proof_checker_nbe`** (Algorithme B) — implémentation indépendante par
   normalisation par évaluation avec fermetures + citation indexée par niveau
   (`verum_proof::proof_checker_nbe`, réexporté dans
   `verum_kernel::proof_checker_nbe`).
3. **`kernel_v0`** (Emplacement C) — enveloppe de cohérence des métadonnées
   d’amorçage autour de l’Algorithme A (`verum_kernel::kernel_registry::KernelV0Kernel`),
   vérifiant l’acceptation du certificat ainsi que la propreté du manifeste,
   l’empreinte fondationnelle bornée et la répartition stricte des intrinsèques
   (il ne s’agit pas d’une implémentation indépendante de vérification des termes).

Par certificat, la porte émet `verum_kernel::kernel_registry::AgreementVerdict` :

- `Unanimous` (étiquette JSON `"unanimous_accept"`) — tous les noyaux
  enregistrés acceptent le certificat.
- `UnanimousReject` (étiquette JSON `"unanimous_reject"`) — tous les noyaux
  enregistrés rejettent (contrôle négatif intentionnel).
- `Disagreement` (étiquette JSON `"disagreement"`) — les noyaux sont en
  désaccord, avec la liste des noms de noyaux `accepting` et `rejecting`
  (fait échouer la porte ; indique un bogue de divergence entre vérificateurs).
- `Incomplete` (étiquette JSON `"incomplete"`) — un vérificateur n’a pas
  terminé opérationnellement ou moins de deux noyaux distincts ont été
  exécutés.

L’accord porte sur les certificats fournis. Il ne signifie pas que chaque
théorème source a été élaboré et vérifié, et ne constitue pas une preuve
de la sûreté intrinsèque des vérificateurs. Un désaccord fait échouer l’audit.

### 3.4 `--differential-kernel-fuzz` — fuzzing de propriétés par mutation {#3-4-differential-kernel-fuzz-mutation-property-fuzzing}

Empilé au-dessus de `--differential-kernel`. Prend la liste canonique de
certificats, applique une grammaire de mutation à 11 variantes
(élévations d’univers, échanges de sous-termes, réécritures de lieurs, injections
d’applications, ...), et passe chaque mutant dans chaque noyau.
L’invariant de propriété : chaque mutant produit un accord unanime
entre noyaux. Tout désaccord est un bogue du noyau.

La campagne est bornée (500 itérations par défaut, graine déterministe
xorshift64*) afin que les désaccords soient reproductibles d’une exécution à l’autre.

### 3.5 `--reflection-tower` — diagnostics structurels {#3-5-reflection-tower-structural-diagnostics}

Inspecte les quatre étapes nommées du modèle : `Base`,
`StableUnderUniverseAscent`, `BoundedByOneInaccessible` et
`AbsoluteBoundaryEmpty`. Leurs données consistent en empreintes de règles
déclarées, échantillons finis de témoins et citations.

Le rapport porte `proof_status: "structural_only"` et
`load_bearing: false`. Les décomptes positifs d’étapes et d’échantillons restent
disponibles en tant que diagnostics ; les deux décomptes de décharge de preuve
sont nuls. La commande retourne un code non nul car aucune preuve des obligations
mathématiques nommées n’a été rejouée.

Comparer des indices cardinaux déclarés n’établit pas une borne de cohérence.
Vérifier un nombre fini d’indices d’univers n’établit pas une stabilisation
universelle. Voir [Tour de réflexion](../verification/reflection-tower.md)
pour le contrat complet des champs.

### 3.6 `--codegen-attestation` — statut de décharge par passe {#3-6-codegen-attestation-per-pass-discharge-status}

Le pipeline de génération de code de Verum est une chaîne de passes (abaissement
VBC, construction SSA, allocation de registres, allocation de registres par balayage
linéaire, émission LLVM, émission de code machine). Chaque passe possède un
invariant de sûreté publié (p. ex., « l’allocation de registres préserve la
sémantique du programme »). La porte d’attestation de codegen rapporte par
passe :

- `Discharged` — l’invariant dispose d’une preuve publiée interne à
  Verum.
- `DischargedByFramework` — l’invariant est résolu par une preuve amont
  citée dans un cadre enregistré `(lemma_path, framework, citation)`.
- `AdmittedWithIou` — l’invariant est admis avec une IOU nommée mais non
  résolue citant la littérature externe publiée (CompCert, Vellvm,
  CompCertELF, ...) et une déclaration correspondante dans
  `core/verify/codegen_soundness/<tag>.vr`.
- `NotYetAttested` — l’invariant est approuvé par revue de code
  uniquement, sans attestation enregistrée.

Les six passes de `verum_kernel::codegen_attestation::manifest()` portent
`AdmittedWithIou` avec des citations bibliographiques et des déclarations
`.vr` correspondantes ; les entrées progressent individuellement vers
`DischargedByFramework` ou `Discharged` à mesure que leurs preuves de
simulation sont mécanisées.

### 3.7 `--framework-axioms` — liste des citations {#3-7-framework-axioms-citation-roster}

Parcourt chaque marqueur `@framework(name, "citation")` sur les axiomes,
théorèmes et lemmes ; regroupe par cadre ; émet l’inventaire structuré.
Cela *constitue* la frontière de confiance externe du projet.

Les auditeurs qui lisent l’inventaire doivent pouvoir énumérer, par
citation, exactement de quels corpus externes dépend la sûreté des preuves
du projet. Les incohérences de fondation et de citation sont détectées par
[`AP-023 FoundationForgery`](./anti-patterns/articulation.md#ap-023)
(la fondation déclarée contredit le corpus `@framework` cité) et
[`AP-026 FoundationContentMismatch`](./anti-patterns/articulation.md#ap-026)
(le corps du code utilise des constructions d’une fondation étrangère sans
pont), tandis que `--coord-consistency` signale les théorèmes vérifiés
dépourvus de citations `@framework(...)`.

### 3.8 `--kernel-soundness` — modèles de règles externes {#3-8-kernel-soundness-external-rule-models}

Émet les fichiers de modèles de règles sous `target/audit-reports/kernel-soundness/`.
Ces modèles et leurs hypothèses doivent être examinés séparément. Le fait
qu’un assistant externe accepte une définition ou une axiomatisation générée
ne prouve pas qu’elle représente fidèlement l’implémentation de Verum ni un
théorème source. Cet audit est distinct de la commande publique `verum export`,
qui rejette les exports de théorèmes étrangers non pris en charge. Voir
[Export de preuves](../verification/proof-export.md).

## 4. Schéma JSON {#4-json-schema}

Les versions de schéma appartiennent aux types de rapports individuels. Les
consommateurs doivent répartir selon le type de rapport et sa version prise
en charge, et ne pas supposer que toutes les commandes d’audit partagent un
schéma unique.

| Rapport | Version | Champs d’autorité de preuve |
|---|---|---|
| `--proof-honesty` | `1` | Classification syntaxique en neuf catégories de corps de preuve (`crates/verum_cli/src/commands/audit/proof_honesty.rs`) ; aucun résultat de rejeu de preuve. L’honnêteté des spécifications (`ARH-001` proposition vide ou valant `true` par défaut, `ARH-002` postcondition vide de contenu ou tautologique, `ARH-003` reprise d’hypothèse `ensures ⊆ requires`, `ARH-004` précondition contradictoire) est appliquée séparément dans `crates/verum_verification/src/contract_honesty.rs` avec un parcours à profondeur bornée (`MAX_ANALYSIS_DEPTH = 256`). |
| `--kernel-discharged-axioms` | `3` | `proof_status`, `citation_count`, `discharge_count`, `evidence_breakdown`. |
| `--kernel-soundness` | `2` | `backend_models` compte les dérivations abstraites de schémas de typage. `external_replay` vaut `not_run`. |
| `--external-prover-replay` | `2` | `execution_passes`, `schema_elaboration_complete`, `axiom_dependencies` et `implementation_correspondence`. |
| `--trust-extension-report` | `2` | Classifications de règles, citations non résolues et motifs. |
| `--soundness-iou` | `3` | Totaux et lignes séparés pour chaque type de règle non résolue. |
| `--reflection-tower` | `4` | `proof_status`, `load_bearing`, `structurally_consistent`, décomptes de diagnostics positifs et décomptes séparés de décharge nuls. |

Le rapport du graphe d’application expose `dependencies_resolved` pour chaque
théorème séparément de `proof_status` et du total `unverified_theorems`. Les
schémas inconnus requièrent un adaptateur explicite ; n’interprétez jamais
silencieusement un statut de preuve manquant comme une certification réussie.

Pour les rapports intrinsèques, `computed`, `cited` et `needs_structural_args`
décrivent l’origine des preuves. Pour les rapports de réflexion, `diagnostic_holds`
décrit une observation et `discharges: false` énonce sa limite de preuve.
Préservez ces distinctions dans les tableaux de bord et les archives.

## 5. Intégration CI {#5-ci-integration}

Un pipeline CI typique exécute `verum audit --bundle` sur chaque PR
et à la pointe de la branche principale :

```yaml
# .github/workflows/ats-v-audit.yml
name: ATS-V audit

on: [push, pull_request]

jobs:
  bundle:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Installer la CLI Verum (crate de l’espace de travail verum_cli)
        run: cargo install --path crates/verum_cli
      - run: verum audit --bundle
      - uses: actions/upload-artifact@v4
        with:
          name: audit-reports
          path: target/audit-reports/
```

Deux habitudes à instaurer :

1. **Archivez chaque `bundle.json` sur `main`.** Les fichiers `bundle.json`
   forment la *chronique d’audit* du projet — un enregistrement ordonné
   chronologiquement du verdict de chaque révision. Les auditeurs examinent
   la chronique, et pas uniquement le dernier instantané.
2. **Comparez les verdicts porte par porte d’une PR à l’autre.** Une PR qui
   bascule `arch-discharges` de `ok` à `violations` est plus instructive que le
   nombre absolu de violations. La CI devrait mettre en évidence les deltas.

## 6. La surface à double verdict {#6-the-dual-verdict-surface}

La sortie texte brute fournit un résumé concis pour le développeur ; le JSON
préserve les observations détaillées pour la revue et l’archivage. Les deux
doivent conserver la portée du résultat. Une interface utilisateur ne doit pas
transformer `structural_only` en badge vérifié simplement parce que tous les
drapeaux de diagnostic sont positifs.

## 7. Ce que signifie « load-bearing » {#7-what-load-bearing-means}

Interprétez `load_bearing` selon le contrat du rapport qui l’a produit.
Une vérification de cohérence architecturale n’est pas une preuve de chaque
théorème du projet. Un rejeu natif réussi établit un jugement formel particulier
sous ses hypothèses déclarées ; la correspondance avec la source constitue un
volet distinct de la certification au niveau source.

Les audits d’intrinsèques, de réflexion et de graphe d’application ne portent
pas les termes de preuve nécessaires à leurs obligations mathématiques nommées.
Leurs observations structurelles demeurent utiles, mais ne peuvent acquérir
d’autorité de preuve à travers un résumé de lot, une citation ou la vérification
réussie d’un autre énoncé.

## 8. Épingles de vivacité — l’audit de l’audit {#8-liveness-pins-the-audit-s-audit}

Une question naturelle : *« comment savoir que les portes d’audit ne
réussissent pas silencieusement ? »* La réponse de Verum réside dans les
**épingles de vivacité** — des entrées synthétiques conçues pour *faire échouer*
la porte. Chaque porte est livrée avec au moins une épingle de vivacité :

- La porte du noyau différentiel possède un noyau *synthétique qui accepte
  toujours* enregistré aux côtés des vrais noyaux. L’invariant de la porte
  est que le noyau synthétique doit *être en désaccord* avec les vrais noyaux
  sur les certificats rejetés ; si la porte rapporte un jour « aucun désaccord »
  avec le synthétique dans le registre, la porte elle-même contient un bogue.

Ces contrôles négatifs détectent l’acceptation silencieuse et les diagnostics
cassés dans les cas exercés. Ils renforcent la preuve de test mais ne
constituent pas une preuve de sûreté du vérificateur ni ne certifient des
déclarations du corpus non testées.

## 9. Intrinsèques de diagnostic adversarial {#9-adversarial-diagnostic-intrinsics}

Le registre d’intrinsèques inclut des vérifications ciblant des schémas
d’attaque sur la surface déclarative ATS-V. Leurs résultats sont des diagnostics
structurels, pas des preuves des déclarations d’axiomes annotées. Voir
[la modélisation adversariale des menaces](./red-team.md) pour le catalogue
des attaques :

| Intrinsèque | Motif | Objectif de diagnostic |
|---|---|---|
| `kernel_arch_capability_ontology_check`            | AT-1   | Chaque `Capability.CustomCapability(tag)` doit avoir son `tag` enregistré avant de passer la phase ATS-V. Bloque l’injection de fausses capacités à privilèges élevés. |
| `kernel_arch_theorem_cve_required`                 | AT-2   | `Lifecycle.Theorem(...)` exige une clôture CVE complète indépendamment du drapeau `strict` — le statut de théorème implique sémantiquement CVE+. |
| `kernel_arch_yoneda_canonical_roster_complete`     | AT-3   | Un verdict d’équivalence de Yoneda n’est contraignant que lorsque la liste `agreements` couvre toute la liste canonique à 5 éléments. Bloque la fabrication par observateur unique. |
| `kernel_arch_consumes_format_check`                | AT-5   | Les entrées du champ `consumes` doivent correspondre à `<resource>/<positive_int> <unit>`. Les violations de format remontent comme `AP-025 DeclarationDrift`. |

AT-4 (traversée de chemin de composition dans la résolution `composes_with`)
est délégué au chargeur de modules ; documenté pour exhaustivité dans
[la modélisation adversariale des menaces](./red-team.md).

Ces noms disposent de déclarations Verum et de branches `dispatch_intrinsic`
correspondantes. Les vérifications d’alignement croisé, y compris
`crates/verum_kernel/tests/k_arch_v_alignment.rs`, peuvent détecter une dérive
entre ces registres. L’alignement ne fournit pas de preuve d’un théorème annoté :
son énoncé, ses prémisses et son terme de preuve nécessitent toujours une
vérification effective.

## 10. La couche de résolution transitive des pairs {#10-the-transitive-peer-resolution-layer}

La plupart des vérifications ATS-V sont *locales* — elles inspectent la Shape
déclarée d’un unique cog face à son propre corps. Deux vérifications opèrent
au niveau *inter-cogs* : `AP-019 FoundationDowngrade` et `AP-024
TransitiveLifecycleRegression`. Toutes deux parcourent le graphe
`composes_with`, mais ces parcours diffèrent des vérifications locales sur
deux points :

1. **Le graphe est construit incrémentalement.** La Shape `@arch_module(...)`
   analysée de chaque cog est enregistrée au fur et à mesure de sa compilation,
   construisant un registre des pairs à portée de session. Un pair non
   enregistré lorsque le résolveur s’exécute est silencieusement ignoré (aucun
   faux positif). L’architecture en une passe est préservée.
2. **Le parcours tient compte de la profondeur.** La dérive directe à un saut
   est déjà interceptée par la vérification standard de résolution des pairs.
   La couche transitive parcourt *plus profondément* — profondeur `≥ 2`
   uniquement — afin de produire une classe de diagnostic strictement distincte.

### 10.1 Le parcours transitif {#10-1-the-transitive-walker}

Un parcours en profondeur itère sur le graphe des pairs depuis un cog de
départ, visitant chaque cog atteignable avec prévention des cycles et un
fusible de profondeur de **32** sauts (suffisant pour tout graphe observé en
pratique). Chaque visite transporte le chemin `path` traversé, la `shape`
du cog visité et la profondeur courante `depth` ; les appelants filtrent par
`depth ≥ 2` pour isoler la classe transitive.

Deux adaptateurs de politique utilisent ce parcours :

- `resolve_transitive_lifecycle_regressions` — signale tout pair atteignable
  dont `Lifecycle.rank()` dépasse celui du cog de départ, faisant remonter le
  tuple `(intermediate, terminal, regressed_lifecycle)`.
- `resolve_transitive_foundation_downgrades` — signale tout pair atteignable
  dont `foundation` n’est pas subsumée par la fondation du cog de départ,
  faisant remonter le tuple `(peer, peer_foundation, self_foundation)`.

Les deux adaptateurs sont des *fonctions pures* sur l’instantané du registre
des pairs — réexécutables, déterministes, idempotentes.

### 10.2 Câblage dans le pipeline d’audit {#10-2-wiring-into-the-audit-pipeline}

La phase ATS-V de chaque cog appelle les deux adaptateurs sur le registre des
pairs de session, peuplant deux nouveaux champs du contexte de diagnostic.
Les émetteurs habituels d’AP-019 et AP-024 consomment ensuite ces champs aux
côtés des constats d’arêtes directes, de sorte que le rapport d’audit d’un
unique cog contient à la fois les violations immédiates et transitives.

Le chemin rapide par attribut (utilisé lorsqu’aucun registre des pairs n’est
disponible) laisse ces champs vides : les revendications inter-cogs ne sont
prises en charge que dans le point d’entrée conscient du registre qui prend un
instantané du graphe des pairs avant la résolution.

### 10.3 Vérifier la couche {#10-3-verifying-the-layer}

La suite des épingles croisées inclut quatre épingles dédiées à cette
couche ; voir
[Tests épingles croisés §7](./cross-side-pin#7-transitive-peer-walker-pins)
pour le contrat complet.

La porte de lot `--arch-discharges` parcourt chaque violation signalée.
Les entrées transitives apparaissent dans le JSON avec une chaîne `via`
explicite afin que les auditeurs puissent lire le chemin :

```json
{
  "ap": "AP-024",
  "kind": "TransitiveLifecycleRegression",
  "module": "core.prove.zfc.choice",
  "via":    ["core.prove.zfc.lemma_a", "core.prove.zfc.hypothesis_b"],
  "regressed_to": "Hypothesis { confidence: Low }",
  "depth": 2
}
```

Cela rend le raisonnement multi-sauts *lisible par la machine* : un diff CI
peut signaler une PR qui introduit une nouvelle chaîne de régression transitive
même lorsqu’aucune arête individuelle ne régresse.

### 10.4 Réutiliser le parcours {#10-4-reusing-the-walker}

Les anti-modèles inter-cogs qui nécessitent un parcours sensible à la
profondeur peuvent partager ce parcours afin que la prévention des cycles et
la borne de profondeur de 32 sauts restent uniformes dans tout le catalogue
d’audit :

- AP-018 `MissingHandoff` — inspecte les arêtes directes à la recherche de
  capacités de pairs requises absentes de `exposes` ; les transferts transitifs
  de capacités à travers des cogs intermédiaires se situent hors de sa
  vérification d’arêtes directes.
- `AP-022 CapabilityLaundering` — effectue son propre parcours multi-sauts
  sur la chaîne de privilèges plutôt que de partager le parcours transitif
  des pairs.

Les adaptateurs qui n’ont besoin que de la *première* violation peuvent
court-circuiter la traversée — une optimisation utile pour les graphes de
pairs à fort facteur de branchement.

## 11. Références croisées {#11-cross-references}

- [Aperçu des anti-modèles](./anti-patterns/overview.md) —
  le catalogue à 46 motifs que consomme la porte `--arch-discharges`.
- [Modélisation adversariale des menaces](./red-team.md) — exposé détaillé
  des vecteurs d’attaque AT-1..AT-10 et de leurs clôtures.
- [Tests épingles croisés](./cross-side-pin.md) — discipline d’alignement
  noyau ↔ Verum qui empêche toute dérive dans le catalogue de décharges.
- [Surface d’opérationnalisation](./operationalisation.md) — les assistants
  de données pures que les rapports d’audit citent.
- [Raisonnement contrefactuel](./counterfactual.md) — le moteur sous-jacent
  de la porte `--counterfactual`.
- [Adjonctions](./adjunctions.md) — le module de reconnaissance pour la
  porte `--adjunctions`.
- [Vérification → portes de sûreté](../verification/soundness-gates.md)
  — la formalisation au niveau des prédicats de chaque porte.
- [Vérification → noyau de confiance](../verification/trusted-kernel.md)
  — la base de confiance contre laquelle vérifient les portes `kernel-recheck`
  et `differential-kernel`.
- [Outillage → CLI](../tooling/cli.md) — la surface CLI complète de
  `verum audit`.
