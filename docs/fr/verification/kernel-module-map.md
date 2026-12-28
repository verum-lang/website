---
sidebar_position: 5
title: "Carte des modules du noyau — inventaire de l’infrastructure de confiance"
description: "Chaque module de la crate verum_kernel, son rôle, la confiance qu’il porte et la manière dont les portes d’audit le consomment."
slug: "/fr/docs/verification/kernel-module-map"
locale: "fr"
canonicalId: "verification/kernel-module-map"
canonicalSha256: "e347bf6cf6b98c1a"
---

# Carte des modules du noyau {#kernel-module-map}

La crate `verum_kernel` contient des vérificateurs de preuves, des mécanismes d’inférence,
des registres de métadonnées et des audits de diagnostic. L’appartenance à cette crate
ne confère pas une autorité de preuve à chaque module. Cette carte distingue leurs rôles ;
une revue de confiance doit suivre le chemin d’admission particulier emprunté par un certificat.

Pour une vue d’ensemble de l’architecture en couches, voir
[Noyau de confiance](./trusted-kernel.md). Pour les portes d’audit qui
consomment ces modules, voir
[Protocole d’audit](../architecture-types/audit-protocol.md).

---

## Démarrage rapide {#quick-start}

Classez la frontière de confiance en couches de Verum entre le cœur irréductible du noyau et la couche d’audit différentiel :

```verum
/// Model Verum's layered trust boundary: minimal core kernel vs differential audit layer.
type TrustLayer is CoreKernel | DifferentialAudit;

fn layer_name(layer: &TrustLayer) -> Text {
    match layer {
        TrustLayer.CoreKernel => "Layer A (irreducible core)",
        TrustLayer.DifferentialAudit => "Layer B (differential audit)",
    }
}

fn main() {
    let a = TrustLayer.CoreKernel;
    assert_eq(layer_name(&a), "Layer A (irreducible core)");
    print(f"kernel-module-map: {layer_name(&a)}");
}
```

## Inspecter un contexte de typage en Verum {#inspecting-a-typing-context-in-verum}

Dans la bibliothèque standard, `core.verify.kernel_soundness.judgment.Context` détient une séquence ordonnée de liaisons de noms et de types. Créez un contexte vide avec `Context.new()` et étendez-le avec `bind`. Lorsque deux liaisons partagent un même nom, `context_lookup` emprunte le type le plus récent. Un nom absent renvoie `Maybe.None`. `context_length` compte chaque liaison, y compris celles qui sont masquées. Utilisez `core_term_head` pour inspecter la forme externe d’un terme emprunté pendant que le contexte conserve sa charge utile.

## 1. Couche de confiance A — le cœur irréductible {#1-trust-layer-a-the-irreducible-core}

Le minimum auquel il faut faire confiance pour la sûreté :

| Module | Rôle |
|--------|------|
| `proof_checker` | Vérificateur Π/Σ/Id, inductif indexé du premier ordre et `Let` transparent par substitution (17 règles) : `infer` / `check` bidirectionnel, gestion des univers, `whnf` borné en carburant et substitution évitant la capture. |
| `proof_checker_nbe` | Vérificateur par normalisation par évaluation utilisant des fermetures et une citation indexée par niveau. Voir [test différentiel](./two-kernel-architecture.md) pour les contrôles de concordance sur les jugements fournis. |
| `proof_checker_meta` | Opérations de relèvement d’univers, y compris `shift_universes` et `shift_universes_in_context`. Une transformation de terme n’établit pas un théorème d’auto-cohérence. |
| `support` | Famille partagée de normaliseurs de `CoreTerm` (`normalize` / `normalize_full` / `normalize_with_axioms` / `normalize_with_inductives` sur un pilote borné par `NORMALIZE_STEP_LIMIT`), `substitute` évitant la capture, `definitional_eq` / `definitional_eq_with_axioms`, et les validateurs d’enveloppe à échec fermé `replay_smt_cert` / `replay_smt_cert_with_obligation` (qui valident le schéma et le condensat d’enveloppe et renvoient `Err(KernelError::UnsupportedSmtCertificate)`). Les opérations sur les cofibrations et les intervalles résident séparément dans `cofibration.rs` et `interval.rs`. |
| `term` | Le type de données `CoreTerm` — représentation des termes de preuve. 32 constructeurs couvrant `Var` / `Constructor` / `Universe` / Π / Σ + cubique (`PathTy` / `Refl` / `PathOver` / `HComp` / `Transport` / `Glue`) + raffinement + quotient (`Quotient` / `QuotIntro` / `QuotElim`) + inductif (`Inductive` / `Elim`) + enveloppe SMT (`SmtProof`) + axiome de cadre + Diakrisis (`EpsilonOf` / `AlphaOf` / `ModalBox` / `ModalDiamond` / `ModalBigAnd` / `Shape` / `Flat` / `Sharp`). |
| `ctx` | Contexte de typage (`Context`) + attribution d’axiomes de cadre (`FrameworkId`). Surface : `extend` / `lookup` / `depth` ; chaque axiome enregistré porte un `FrameworkId` afin que `verum audit --framework-axioms` puisse énumérer l’ensemble complet de confiance externe. |
| `errors` | `CheckError` / `KernelError` — la surface d’erreurs du noyau. |
| `verdict` | `VerificationVerdict` canonique, incluant `StructuralOnly`. L’agrégation préserve les obligations structurelles ; elles ne peuvent pas devenir des preuves déchargées par combinaison avec des jugements acceptés sans lien. |
| `canonical_battery` | La batterie canonique de 24 certificats — source unique de vérité partagée par `verum audit --differential-kernel` (N-noyaux en processus) et `--differential-lean-checker` (Rust ↔ Lean). Chaque `CanonicalCert` porte son propre `expected_outcome` (aucune table de correspondance parallèle). |
| `equivalence` | Alpha-équivalence de la syntaxe nommée `CoreTerm`, comparant les noms liés par position de lieur, y compris le masquage lexical, tout en préservant l’identité des noms libres. |
| `antichain` | Canonicalisation partagée (`minimal`) pour les formes normales de treillis distributifs finis utilisées par les algèbres d’intervalles et de cofibrations. |
| `record_telescope` | Opérations sur enregistrements nommés élaborées vers les règles Σ ordinaires du noyau via substitution ordonnée et plans d’écriture partielle. |

Le chemin d’admission natif portable dans `verum_proof` utilise les vérificateurs
par substitution et par normalisation pour un jugement exact. La certification de source
ajoute l’analyseur syntaxique et l’élaborateur à portée à ce chemin. Les autres règles `CoreTerm`,
adaptateurs de solveurs et manifestes d’amorçage ont des obligations de confiance distinctes ;
citer un vérificateur natif n’établit pas la correction de ces adaptateurs.

---

## 2. Couche de confiance B — la couche différentielle et de registre {#2-trust-layer-b-the-differential-and-registry-layer}

| Module | Rôle |
|--------|------|
| `differential` | Harnais de test différentiel des noyaux — exécute chaque certificat sur chaque noyau enregistré. |
| `differential_fuzz` | Fuzzer par mutation basé sur les propriétés sur le registre de noyaux (grammaire de mutation à 11 variantes). |
| `kernel_registry` | Trait de registre N-noyaux `KernelChecker` (`name` + `description` + `verify`) + `KernelV0Kernel` (Algorithme C) + agrégateur `verify_all` produisant un `AgreementVerdict`. |

Ces modules font ressortir la confiance dans *l’implémentation du noyau* au moment de l’audit
(`verum audit --differential-kernel{,-fuzz}`).

---

## 3. Couche de confiance C — registre d’audit et méta-sûreté {#3-trust-layer-c-the-audit-registry-meta-soundness}

| Module | Rôle |
|--------|------|
| `zfc_self_recognition` | Le registre d’audit à 7 règles `KernelRuleId` + décomposition par règle en ZFC + inaccessible. |
| `reflection_tower` | Empreintes déclarées et diagnostics de réflexion finis ; `StructuralOnly`, aucune décharge de preuve ([tour de réflexion](./reflection-tower.md)). |
| `reflection` | Primitives de réflexion au méta-niveau (codage de Gödel, réflexion de termes). |
| `godel_coding` | Numérotation de Gödel pour la manipulation de preuves au méta-niveau. |

Ces modules organisent la métathéorie visée et ses diagnostics. Un échantillon
fini, une empreinte cardinale déclarée ou une entrée bibliographique n’est pas une
preuve du théorème mathématique nommé. En particulier, ce registre n’établit
aucun contournement des théorèmes d’incomplétude de Gödel.

---

## 4. Système de types architecturaux (ATS-V) {#4-architectural-type-system-ats-v}

| Module | Rôle |
|--------|------|
| `arch` | Six primitives architecturales de haut niveau — `Capability` / `Boundary` / `Lifecycle` / `Foundation` / `Tier` / `Shape` (les relations de composition résident dans `arch_composition`, la classification par strate MSFS dans `MsfsStratum`). |
| `arch_parse` | Analyseur d’arguments nommés `@arch_module(...)` → `Shape`. |
| `arch_phase` | La phase de vérification de types architecturaux — la phase de vérification de types architecturaux câblée dans le pipeline du compilateur. |
| `arch_anti_pattern` | Le catalogue de 46 anti-patrons (`ATS-V-AP-001`..`ATS-V-AP-046`) avec des codes d’erreur stables couvrant l’architecture structurelle, MTAC, l’hygiène d’articulation et l’honnêteté des preuves. |
| `arch_composition` | Algèbre de composition `Shape ⊗ Shape`. |
| `arch_corpus` | Invariants de corpus inter-cog (détection de cycles, régression transitive du cycle de vie). |
| `arch_mtac` | Primitives du calcul architectural modal-temporel (Decision / Observer / ModalAssertion / TimePoint / ArchProposition). |
| `arch_probe` | Sondes de contre-exemples exécutables — une sonde falsifiable `Shape` + `DiagnosticContext` par code du catalogue d’anti-patrons. |
| `arch_rows` | Algèbre de lignes de capacités pilotée par l’inférence (treillis sans sommet `⊤`, produit de provenance, composition `carry(T)` et contrôles de flot de domaine). |
| `arch_counterfactual` | Moteur de raisonnement contrefactuel + extraction de métriques. |
| `arch_adjunction` | Analyseur d’adjonctions pour la refactorisation (4 adjonctions canoniques). |
| `arch_yoneda` | Vérificateur d’équivalence de Yoneda selon la spécification ATS-V §20.7. |
| `arch_capability_inference` | Ontologie de capacités — résolveur appel de primitive → `Capability` alimentant `PhaseInputs.inferred_used_capabilities` (AP-001 CapabilityEscalation). |
| `arch_transitive` | Parcours transitif du graphe de pairs pour les contrôles ATS-V multi-sauts (AP-019 FoundationDowngrade, etc.). |

Pour la documentation de surface, voir
[Architecture-as-Types](../architecture-types/index.md).

---

## 5. Objectifs de vérification et répartiteurs {#5-verification-goals-dispatchers}

| Module | Rôle |
|--------|------|
| `verification_goal` | Type unifié `VerificationGoal` — la surface de vérification unique couvrant les contrats de fonctions, les propositions de théorèmes et les prédicats de types de raffinement. |
| `separation_logic` | Primitives de logique de séparation sensibles au tas — la surface de vérification pour les programmes avec état ([logique de séparation](./separation-logic.md)). |
| `cert` | Enveloppe de solveur non fiable `SmtCertificate` (versionnée par schéma, transportant des octets de trace opaques et un condensat d’obligation). `replay_smt_cert` valide les métadonnées d’enveloppe et rejette toutes les enveloppes reconnues avec `KernelError::UnsupportedSmtCertificate` car les traces opaques de solveurs sont dépourvues de reconstruction de preuve vérifiée ; les solveurs automatisés ne sont pas retirés de la TCB par cette enveloppe. |
| `intrinsic_dispatch` | Répartition de diagnostics intrinsèques. Les drapeaux calculés et les citations produisent des indices structurels ; ils ne prouvent pas le théorème nommé par une annotation. |
| `inductive` | Enregistrement des types inductifs + parcours de positivité stricte (`K-Pos`). |
| `infer` | Mécanique d’inférence de types pour la surface élargie du noyau. |

---

## 6. Infrastructure catégorique et cubique {#6-categorical-and-cubical-infrastructure}

Une part substantielle du noyau embarque des primitives ∞-catégoriques et
cubiques utilisées par les corpus de preuves. Chaque module correspond à une
structure mathématique nommée :

| Module | Structure mathématique |
|--------|------------------------|
| `adjoint_functor` | Théorème du foncteur adjoint (HTT 5.5.2.9 / Special AFT) — règle de noyau algorithmique V0 construisant des paires adjointes L ⊣ R à partir de conditions d’ensemble solution. |
| `cartesian_fibration` | Fibrations cartésiennes / cocartésiennes (HTT 3.1) + redressement / déredressement (HTT 3.2.0.1) — règles de noyau algorithmiques. |
| `cofibration` | Calcul de cofibrations cubiques — subsomption d’intervalle et algèbre de formules de faces. |
| `factorisation` | Systèmes de factorisation sur les (∞,1)-catégories — règle de noyau algorithmique V0 (HTT 5.2.8). |
| `grothendieck` | Construction de ∞-Grothendieck (HTT 5.1.4) — règle de noyau algorithmique. |
| `infinity_category` | Infrastructure native de noyau (∞,n)-catégorique. |
| `infinity_topos` | Infrastructure de (∞,1)-topos — règle de noyau algorithmique (Lurie HTT 6.1). |
| `interval` | Algèbre libre d’intervalles de De Morgan (`IntervalLiteral` / `IntervalExpr`), distincte des cofibrations d’extrémités et des termes d’univers fibrants. |
| `limits_colimits` | Limites et colimites dans les (∞,1)-catégories — règle de noyau algorithmique (HTT 1.2.13 + HTT 5.5.3 + HTT 4.4). |
| `pronk_fractions` | Bicatégorie de fractions de Pronk (Pronk 1996, *Compositio Mathematica* 102.3). |
| `reflective_subcategory` | Sous-catégories réflexives (HTT 5.2.7) — règle de noyau algorithmique. |
| `total_glue` (`total_glue.rs` + `total_glue/equivalence.rs`, `total_glue/partial.rs`, `total_glue/partial/substitution.rs`) | Règles `Glue` strictes dérivées sur une face totale ou un recouvrement partiel fini (`GlueCover`), y compris la projection de champ spécialisée `Equiv<T, A>` et la substitution d’intervalle sur une seule coordonnée. |
| `truncation` | n-troncature τ_{≤n} pour les (∞,1)-catégories — règle de noyau algorithmique V0 (HTT 5.5.6). |
| `universe_ascent` | Règle de noyau de cohérence catégorique `K-Universe-Ascent` + `UniverseTier` — vérifie que les applications du méta-classificateur `M_stack(α)` gravissent la hiérarchie d’univers de manière sûre. |
| `whitehead` | Critère de Whitehead pour la (∞,n)-équivalence — règle de noyau algorithmique V0 (HTT 1.2.4.3 généralisé). |
| `yoneda` | Plongement de Yoneda + extensions de ∞-Kan — règles de noyau algorithmiques. |

Ces modules citent la littérature mathématique publiée ; leur contenu
est admis sous des marqueurs `@framework(...)` visibles par
l’[audit des axiomes de cadre](./framework-axioms.md).

---

## 7. Adaptateurs de sûreté {#7-soundness-adapters}

| Module | Rôle |
|--------|------|
| `axiom` | Constructeur `CoreTerm::Axiom` — le seul chemin d’une citation externe vers un terme vérifiable par le noyau. |
| `framework_citation` | `@framework(name, "...")` → couche de données `FrameworkCitation` + collecteur de manifestes. |
| `accessibility` | Adámek-Rosický 1.26 — fermeture algorithmique par colimites λ-filtrées de catégories κ-accessibles (le deuxième pivot porteur de MSFS après la construction de Grothendieck HTT 5.1.4 ; débloque MSFS §6.1 β-part Étape 4 et la construction du Lemme 10.3 (ι, r) basée sur AR-AFT). |
| `foundation_profile` | L’énumération `FoundationProfile` — 10 variantes couvrant la famille ZFC (`Zfc`, `ZfcOneInaccessible`, `ZfcTwoInaccessibles`, `ZfcThreeInaccessibles`), la famille MLTT (`Mltt`, `MlttUip`, `PredicativeMltt`), `Hott`, `Cubical` et `Cic`. Pilote la classification des fondations par corpus + le filtrage d’audit. |
| `foreign_system` | L’énumération `ForeignSystem` — source unique de vérité pour les 7 systèmes de preuve externes vers lesquels Verum exporte / re-vérifie (`Coq`, `Lean4`, `Mizar`, `Isabelle`, `Agda`, `Dedukti`, `Metamath`). |
| `diakrisis_bridge` | Enregistre les résultats de pont explicitement supposés dans un `BridgeAudit` pour les consommateurs des assistants d’aller-retour et de cohérence. |
| `eps_mu` | Vérifie les conditions sur les termes d’articulation et d’énaction fournis. Le témoin τ général reste une hypothèse de pont. L’inventaire des schémas omet donc la règle de typage générale `K_Eps_Mu`. |
| `depth` | Témoins de profondeur de M-itération pour la famille de raffinement — à la fois `m_depth` (à valeurs finies, Diakrisis T-2f*, utilisé par `K-Refine` de base) et `m_depth_omega` (à valeurs ordinales via préfixe en forme normale de Cantor sous ε₀, Théorème 136.T stratification transfinie, utilisé par `K-Refine-omega`). |

### 7a. Le sous-module `soundness/` {#7a-the-soundness-submodule}

Le sous-module `soundness/` contient des émetteurs de modèles de règles pour les assistants
de preuve externes. Ceux-ci sont distincts de la certification native de source. Un modèle généré
peut supposer ses propres règles de typage, postuler un résultat ou prouver une affirmation
sur une représentation simplifiée ; l’acceptation par un prouveur externe seul
n’établit pas la sûreté de l’implémentation Verum ni la correspondance
avec un théorème du corpus d’origine. Les modules comprennent :

| Module | Rôle |
|--------|------|
| `soundness::mod` | Détient l’inventaire canonique des statuts de règles, les hypothèses IOU enregistrées et les contrôles de dérive. Enregistre séparément les refus natifs et les jugements de modèle manquants. |
| `soundness::lean` | Émet les schémas abstraits `Typing` pris en charge et leurs preuves de constructeurs en Lean. |
| `soundness::coq` | Émet les schémas abstraits `Typing` pris en charge et leurs preuves de constructeurs en Coq. |
| `soundness::isabelle` | Émet une preuve pour le fragment structurel couvrant variables, univers, fonctions dépendantes et paires dépendantes. |
| `soundness::agda` | Émet un inventaire de règles en Cubical Agda. L’artefact enregistre les citations et omissions et ne fournit aucune preuve de typage. |
| `soundness::discharge_status` | Définit le `DischargeStatus` distinct utilisé par les manifestes d’amorçage et d’attestation de génération de code. |
| `soundness::kernel_v0_manifest` | La table de vérification du manifeste `kernel_v0` (10 règles d’amorçage : K-Var/K-Univ/K-Pi-Form/…). |
| `soundness::apply_graph` | Parcours de résolution de dépendances. Rapporte `dependencies_resolved` séparément de `proof_status` et `unverified_theorems` ; il ne vérifie pas le typage des applications de preuves. |
| `soundness::corpus_export` | Sérialiseur de corpus par fondation. |
| `soundness::expr_translate` + `soundness::proof_body_translate` | Traducteurs AST → expression / script de tactiques par fondation. |

`verum audit --trust-extension-report` classe les règles dans
`canonical_rules()` comme `Proved`, `UnverifiedFrameworkReference`,
`Admitted`, `Unsupported` ou `ModelUnavailable`. La classification `Proved`
concerne le schéma de règle abstrait. [Axiomes de cadre](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

---

## 8. Attestation de génération de code {#8-codegen-attestation}

| Module | Rôle |
|--------|------|
| `codegen_attestation` | Manifeste de décharge au noyau par passe de génération de code (théorèmes de simulation à la CompCert). |

La porte d’audit `verum audit --codegen-attestation` parcourt l’invariant
par passe de chaque passe de génération de code.

---

## 9. Infrastructure de tactiques + preuves {#9-tactic-proof-infrastructure}

| Module | Rôle |
|--------|------|
| `tactic_elaborator` | Élaboration tactique-vers-terme-de-preuve — relie les corps de preuves Verum (blocs `proof { ... }`) à des valeurs `Certificate` vérifiables par le noyau via `CoreTerm`. |
| `tactics_industrial` | Infrastructure de tactiques de qualité industrielle — tactiques de production (`lia` / `decide` / `induction` / `congruence` / `eauto` / …) qui ferment des sous-buts via des procédures de décision ou une récursion structurelle, **et non** par délégation SMT. |
| `proof_tree` | `KernelProofNode` + fondation de rejeu d’arbre de preuve pour la consommation des formats de preuve natif Verum, canonique et ALETHE. |
| `proof_view` | Explorateur interactif d’état de preuve — surface actuelle pour avancer pas à pas dans l’arbre d’inférence du noyau. |
| `mechanisation_roadmap` | Les manifestes de feuille de route de mécanisation HTT + Adámek-Rosický — règle de noyau algorithmique V0 fixant la trajectoire des admissions citées vers des décharges entièrement vérifiées par le noyau. |

---

## 10. Aller-retour + inter-format {#10-round-trip-cross-format}

| Module | Rôle |
|--------|------|
| `round_trip` | Compare les termes fournis via des opérations structurelles et de forme canonique. `check_round_trip_v2` enregistre les hypothèses de pont qu’il utilise. L’inventaire des schémas omet la règle de typage générale `K_Round_Trip`. |
| `cross_format_gate` | Porte stricte CI inter-formats — matrice de couverture suivant quelles preuves s’exportent vers quel prouveur, faisant remonter les lacunes vers le pipeline d’audit. |

Ces modules enregistrent des vérifications de traduction et de couverture. La frontière
publique d’admission de [l’export de preuves](./proof-export.md) reste distincte : l’export
avec perte de théorèmes étrangers est rejeté plutôt qu’émis sous forme de certificat.

---

## 11. Performance + mise en cache {#11-performance-caching}

| Module | Rôle |
|--------|------|
| `normalize_cache` | `NormalizeCache` — mémo DashMap pour `support::normalize` / `normalize_with_axioms` / `normalize_with_inductives` indexé par un condensat structurel stable ; le chemin rapide de `definitional_eq`. |
| `ordinal` | Arithmétique ordinale native pour le noyau — forme normale de Cantor avec extensions aux grands cardinaux ; consommée par la mécanique de profondeur modale (`depth::m_depth_omega`) et la tour de réflexion. |

---

## 12. Le point d’entrée de la bibliothèque {#12-the-library-entry-point}

| Module | Rôle |
|--------|------|
| `lib` | Le `lib.rs` de la crate — réexporte l’API publique ainsi que le code d’intégration (la constante `KERNEL_RULE_NAMES`, le réexport de l’API publique `KernelProofNode`, l’assistant `record_inference`, etc.). |

---

## 13. Résumé du décompte des modules {#13-module-count-summary}

```text
Couche A — cœur irréductible et syntaxe de base : 12 fichiers
Couche B — différentiel / registre               :  3 fichiers (incl. KernelV0Kernel dans kernel_registry.rs)
Couche C — méta-sûreté                           :  4 fichiers
ATS-V                                            : 14 fichiers (incl. arch_probe, arch_rows, arch_capability_inference, arch_transitive)
Objectifs de vérification / répartiteurs         :  6 fichiers
Infrastructure catégorique et cubique            : 19 fichiers (16 au premier niveau + 3 fichiers sous total_glue/)
Adaptateurs de sûreté                            : 20 fichiers (8 au premier niveau + 12 fichiers sous soundness/)
Attestation de génération de code                :  1 fichier
Tactiques / arbre de preuve                      :  5 fichiers
Aller-retour / inter-format                      :  2 fichiers
Performance / mise en cache                      :  2 fichiers
Point d’entrée de la bibliothèque                :  1 fichier (lib.rs)
                                                 ──────────
                                                   89 fichiers .rs au total
```

Le cœur irréductible de la couche A (`proof_checker.rs` + le pilote de support
`support.rs` que chaque règle du noyau consomme pour
la normalisation et l’égalité définitionnelle) constitue la base de confiance
lisible par un auditeur. Tout le reste soit cite la couche A, soit consomme
sa sortie. `cargo test -p verum_kernel --lib` épingle une suite étendue
de tests de bibliothèque ainsi que des tests d’intégration contre cette frontière.

---

## 14. Références croisées {#14-cross-references}

- [Noyau de confiance](./trusted-kernel.md) — l’architecture de règles
  en trois couches.
- [Architecture à trois noyaux](./two-kernel-architecture.md) — Couche B.
- [Tour de réflexion](./reflection-tower.md) — Couche C.
- [Logique de séparation](./separation-logic.md) — la surface utilisateur
  du module `separation_logic`.
- [Axiomes de cadre](./framework-axioms.md) — l’inventaire de citations
  consommant `framework_citation`.
- [Architecture-as-Types](../architecture-types/index.md) — les
  modules `arch_*`.
- [Protocole d’audit](../architecture-types/audit-protocol.md) —
  les portes qui consomment tout ce qui précède.
