---
sidebar_position: 1
title: "Catalogue des anti-modèles — aperçu"
description: "Quarante défauts architecturaux canoniques qu’ATS-V détecte à la compilation, organisés en quatre bandes correspondant au catalogue canonique des anti-modèles."
slug: "/fr/docs/architecture-types/anti-patterns"
locale: "fr"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "5c6143074519cdf3"
---

# Catalogue des anti-modèles — aperçu {#anti-pattern-catalog-overview}

Le système de types architecturaux pour Verum maintient un **catalogue
canonique de défauts architecturaux**, chacun enregistré comme un
prédicat au niveau des types de raffinement que le compilateur vérifie. Cette
page indexe le catalogue et explique sa structure. Chaque anti-modèle
dispose d’une fiche détaillée dans l’une des quatre pages par bande.

Le catalogue lui-même — l’énumération fermée des anti-modèles
canoniques — est la source canonique. Le site web reflète
exactement le catalogue ; l’ajout d’un nouveau modèle est le seul moyen
d’étendre la surface, et la documentation suit le catalogue, jamais
l’inverse.

Le catalogue est *énumérable* — `verum audit --arch-discharges`
affiche chaque entrée avec son verdict actuel pour le projet en
cours. Le catalogue est également *en ajout seul* : une future version de
Verum peut ajouter des modèles ; les modèles existants ne sont jamais
renumérotés ni supprimés.

## 1. Les quatre bandes {#1-the-four-bands}

Les quarante modèles se répartissent en quatre bandes selon *le type de
préoccupation architecturale qu’ils traitent*. Les bandes sont des catégories
documentaires — elles partagent toutes la même infrastructure de diagnostic,
le même format de code RFC (`ATS-V-AP-NNN`) et le même pipeline
d’audit.

| Bande | Plage | Préoccupation | Page |
|-------|-------|---------------|------|
| **Noyau capacités / composition** | AP-001 .. AP-010 | Discipline des capacités, algèbre de composition, ordre du cycle de vie, dérive de fondation, mélange de registres, chevauchement de transaction / ressource, complétude de clôture CVE | [classical](./classical.md) |
| **Ontologie frontière / cycle de vie / capacité** | AP-011 .. AP-026 | Admissibilité de strate, invariants de frontière, encodage sur le fil, authentification, discipline de test déterministe, saveurs de capacité linéaire / affine / pertinente, contrats de persistance et bornés dans le temps, cycle de vie transitif, dérive déclaration vs corps, alignement fondation-contenu | [ontology](./articulation.md) |
| **Calcul architectural modal-temporel** | AP-027 .. AP-032 | Stabilité temporelle, fragilité contrefactuelle, adjonctions de refactorisation, unicité de propriété universelle, satisfiabilité de déclencheur d’évolution, invariance de foncteur-observateur de Yoneda | [mtac](./mtac.md) |
| **Hygiène d’articulation CVE** | AP-033 .. AP-040 | Opérationnalise les primitives de [l’architecture CVE](../cve/overview.md) : utilisation de citation rétractée, hypothèse sans plan de maturation, interprétation dans un corpus mature, usurpation d’observateur, audit sans bornes, substrat implicite, surextension d’ancrage, autoréférence sans opérateur+point fixe | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |

Les bandes `classical` et `ontology` couvrent ensemble ce que la
spécification ATS-V appelle les *défauts d’architecture statique* —
des violations que le compilateur peut décider sans simuler le temps ni
les contrefactuels. La bande MTAC gère la surface modale-temporelle
(selon les §20–§23 de la spécification) : le temps comme treillis non linéaire,
les contrefactuels comme échanges de décisions appariés, les refactorisations comme
adjonctions, les observateurs comme foncteurs de Yoneda. La bande CVE-AH
opérationnalise les concepts porteurs de la spécification `cve-architecture`
que la version canonique à 32 modèles avait omis : les trois sens de E
(§2.3.0), l’objectif déclaré pour la terminaison d’audit (§14.6), la
divulgation du substrat cognitif (§1.5), la frontière d’ancrage formel
(§4.5) et la discipline des violations CVE de `[I] / [H] / [✗]` (§3.5).

## 2. Le catalogue en un coup d’œil {#2-the-catalog-at-a-glance}

| Code | Nom | Bande | Déclenché par |
|------|-----|-------|---------------|
| AP-001 | CapabilityEscalation | core | le corps utilise une capacité non déclarée dans `requires` |
| AP-002 | CapabilityLeak | core | capacité linéaire / affine passée au-delà de sa portée déclarée |
| AP-003 | DependencyCycle | core | le graphe `composes_with` contient un cycle |
| AP-004 | TierMixing | core | un cog de niveau N appelle dans un niveau M sans pont |
| AP-005 | FoundationDrift | core | composition de cogs avec des fondations incompatibles et sans pont |
| AP-006 | RegisterMixing | core | une preuve / décharge mélange des registres MSFS incompatibles |
| AP-007 | TxStraddling | core | une transaction traverse une frontière `await` sans portée |
| AP-008 | ResourceStraddling | core | une ressource linéaire (descripteur de fichier, connexion BD) survit à sa portée |
| AP-009 | LifecycleRegression | core | la chaîne de citation régresse vers un rang de cycle de vie strictement inférieur |
| AP-010 | CveIncomplete | core | cog en mode strict auquel il manque au moins un axe de clôture CVE |
| AP-011 | AbsoluteBoundaryAttempt | ontology | le cog déclare `MsfsStratum::LAbs` (violation AFN-T α) |
| AP-012 | InvariantViolation | ontology | le `BoundaryInvariant` déclaré n’est pas préservé par le trafic de la frontière |
| AP-013 | DanglingMessageType | ontology | type de message déclaré sans encodage sur le fil |
| AP-014 | UnauthenticatedCrossing | ontology | frontière `Network` sans `BoundaryInvariant::AuthenticatedFirst` |
| AP-015 | DeterministicViolation | ontology | un test DST / rejeu dépend de primitives non déterministes |
| AP-016 | CapabilityDuplication | ontology | capacité `Linear` utilisée deux fois (violation de multiplicité) |
| AP-017 | OrphanCapability | ontology | capacité `Relevant` déclarée mais jamais exercée |
| AP-018 | MissingHandoff | ontology | capacité de composition non listée dans `composes_with` |
| AP-019 | FoundationDowngrade | ontology | fondation forte passée à travers une fondation plus faible sans pont |
| AP-020 | TimeBoundLeakage | ontology | capacité `TimeBound` qui survit à son TTL déclaré |
| AP-021 | PersistenceMismatch | ontology | capacité `Persist` pour une opération qui n’est pas réellement durable |
| AP-022 | CapabilityLaundering | ontology | élévation de privilèges multi-sauts à travers une frontière non marquée |
| AP-023 | FoundationForgery | ontology | la fondation déclarée contredit le corpus d’axiomes cité |
| AP-024 | TransitiveLifecycleRegression | ontology | chaîne de citation transitive `[T] → … → [H]` |
| AP-025 | DeclarationDrift | ontology | la Shape `@arch_module(...)` déclarée diverge de la Shape inférée |
| AP-026 | FoundationContentMismatch | ontology | le corps du code utilise des constructions d’une fondation étrangère |
| AP-027 | TemporalInconsistency | mtac | l’invariant échoue à tenir sur deux instants échantillonnés |
| AP-028 | CounterfactualBrittleness | mtac | le verdict est fragile sous un échange de décision contrefactuel |
| AP-029 | MissedAdjoint | mtac | refactorisation revendiquée sans sa paire adjointe inverse |
| AP-030 | UniversalPropertyViolation | mtac | revendication d’unicité par propriété universelle sans témoin |
| AP-031 | PhantomEvolution | mtac | le chemin d’évolution déclaré passe par un déclencheur insatisfiable |
| AP-032 | YonedaInequivalentRefactor | mtac | la refactorisation modifie le foncteur-observateur (inéquivalent au sens de Yoneda) |
| AP-033 | RetractedCitationUse | cve-ah | citation d’un artefact rétracté `[✗]` (spéc. cve-architecture §3.5) |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | hypothèse `[H]` sans `@plan(...)` (spéc. cve-architecture §3.5) |
| AP-035 | InterpretationInMatureCorpus | cve-ah | interprétation `[I]` en mode strict / corpus mature (spéc. cve-architecture §3.4) |
| AP-036 | ObserverImpersonation | cve-ah | le rôle d’observateur ne correspond pas au registre d’assertion (spéc. cve-architecture §6.7 L6) |
| AP-037 | BoundlessAudit | cve-ah | audit en mode strict contre une Shape sans `Purpose` déclaré (spéc. cve-architecture §14.6) |
| AP-038 | ImplicitSubstrate | cve-ah | cog `[T]` strict sans `CognitiveSubstrate` déclaré (spéc. cve-architecture §1.5) |
| AP-039 | AnchoringOverextension | cve-ah | cog `[T]` sous une fondation non-CHL sans `FormalAnchoring` déclaré (spéc. cve-architecture §4.5) |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | motif `Shape` autoréférentiel (`self ∈ composes_with` / cible de capacité) sans `SelfReferenceWitness` déclaré (spéc. cve-architecture §16 ; ferme l’invariant de révision architecturale R4) |

## 3. L’anatomie d’un anti-modèle {#3-the-anatomy-of-an-anti-pattern}

Chaque entrée du catalogue est structurée de manière identique. Le catalogue
*est* une spécification au niveau des types de raffinement — chaque modèle est un
prédicat, chaque diagnostic est un contre-exemple.

```text
┌─ AP-NNN — name ──────────────────────────────────────────────┐
│                                                               │
│  Severity:    error / warning / hint                          │
│  Band:        core | ontology | mtac                          │
│  Phase:       arch-check | post-arch | bundle                 │
│  Stable:      yes (RFC-locked)                                │
│                                                               │
│  Predicate:   forall Shape s, DiagnosticContext ctx.          │
│               P(s, ctx) → defect                              │
│                                                               │
│  Diagnostic:  [error template with span pointers]             │
│                                                               │
│  Remediation: [canonical fix recipe]                          │
│                                                               │
│  Pin test:    smallest synthetic Shape that reproduces        │
│                                                               │
└───────────────────────────────────────────────────────────────┘
```

Trois propriétés sont structurantes :

1. **Le code RFC est stable.** `AP-001` signifie toujours
   `CapabilityEscalation`, même si l’explication en prose est
   réécrite. Les outils qui consomment les rapports d’audit peuvent s’appuyer
   sur le code comme identifiant permanent.
2. **Le prédicat est publié.** Chaque prédicat d’anti-modèle
   fait partie de la surface observable de l’extérieur du catalogue. Il n’y
   a aucun modèle caché qui se déclenche sans entrée dans cette
   table. Le prédicat du catalogue est la référence canonique ;
   la documentation le paraphrase.
3. **Le test épingle existe.** Chaque entrée du catalogue possède un
   exemple synthétique d’épingle de non-régression. La porte d’audit ferait
   remonter un *faux négatif* si le modèle cessait de se déclencher sur son
   épingle — l’épingle protège le catalogue contre une dégradation silencieuse.

## 4. Niveaux de sévérité {#4-severity-levels}

Les modèles se déclenchent à l’un des trois niveaux de sévérité suivants :

- **Error** — la compilation échoue. La plupart des modèles de base et d’ontologie
  sont des erreurs lorsque le cog est en mode `strict`. Le compilateur
  refuse d’émettre du code.
- **Warning** — la compilation se poursuit mais `verum audit` signale le
  modèle. Utilisé pour les modèles pouvant avoir des contournements
  légitimes en mode souple (p. ex., `AP-001 CapabilityEscalation`
  est un avertissement lorsque `strict = false`, une erreur en mode strict).
- **Hint** — purement informatif ; le modèle est un *candidat*,
  en attente de confirmation par un contexte supplémentaire. Utilisé pour les
  indices d’inférence (p. ex., « envisagez de déclarer cette capacité explicitement »).

La sévérité est par modèle × par cog : de nombreux modèles passent au niveau
erreur avec `strict: true` et restent des avertissements en mode souple.
L’escalade est encodée dans la sélection `Severity` de chaque fonction
`check_*`. `verum.toml` autorise des surcharges au niveau du projet via
`[ats_v.severity]` :

```toml
[ats_v.severity]
ap_005_foundation_drift = "warning"   # ← rétrograder depuis error
ap_019_foundation_downgrade = "error" # ← toujours error
```

Certains modèles *ne peuvent pas* être rétrogradés en dessous de « warning » —
ceux qui compromettraient la sûreté s’ils étaient réduits au silence (la plupart
des modèles d’ontologie touchant la base de confiance, tous les modèles MTAC).

## 5. Phases {#5-phases}

Les modèles se déclenchent au cours de trois phases de la compilation :

- **arch-check** — pendant la phase de vérification de types architecturale,
  cog par cog. La plupart des modèles de base se déclenchent ici.
- **post-arch** — après que chaque cog a été vérifié architecturalement,
  en parcourant le graphe inter-cogs. Les modèles transitifs
  (`AP-024 TransitiveLifecycleRegression`,
  `AP-022 CapabilityLaundering`) et les invariants au niveau du corpus
  se déclenchent ici.
- **bundle** — au moment de l’audit, lorsque `verum audit --bundle` parcourt
  l’ensemble du projet. Les modèles MTAC se déclenchent ici, car ils
  nécessitent le graphe complet du projet plus les échantillons temporels /
  contrefactuels / d’observateur en entrée
  (voir `DiagnosticContext::temporal_samples` /
  `counterfactual_pairs` / `yoneda_observer_diff`).

La phase d’un modèle est fixe ; le pipeline d’audit exécute les phases dans
l’ordre et agrège les verdicts.

## 6. Suppressions et exceptions {#6-suppressions-and-exceptions}

ATS-V fournit un unique mécanisme de suppression visible dans l’audit :

```verum
@arch_module(
    requires: [...],
    @suppress(AP_005_foundation_drift, "explicitly bridged via core.proof.bridges")
)
module my_app.cross_foundation_proof;
```

L’attribut `@suppress` :

- Nomme le code RFC spécifique (pas de jokers).
- Porte une *chaîne de justification obligatoire*. La justification est
  conservée dans la chronique d’audit.
- Ne *masque pas* le modèle à `verum audit` ; le rapport
  d’audit affiche les modèles supprimés séparément, avec leur
  justification.

Il n’existe aucun drapeau de suppression global. Il n’y a pas de `#[allow(...)]`.
Les défauts architecturaux sont toujours observables.

## 7. Croissance du catalogue {#7-catalog-growth}

Le catalogue est en ajout seul :

- De nouveaux modèles peuvent être ajoutés dans n’importe quelle version. Ils prennent le
  code RFC inutilisé suivant.
- Les modèles existants peuvent voir leur *prose* réécrite ou leur
  diagnostic amélioré.
- Les modèles existants peuvent être *scindés* en deux modèles plus précis
  (le code d’origine est conservé comme *alias déprécié*).
- Les modèles existants peuvent être *rétrogradés en sévérité* mais jamais
  supprimés.
- Les modèles existants ne peuvent être *promus d’avertissement à erreur* que
  dans des versions majeures, et uniquement avec un cycle de dépréciation.

Cette discipline offre aux bases de code en aval une cible stable. Une
compilation qui passe `verum audit --arch-discharges` aujourd’hui continuera
à passer sous les versions futures, sous réserve des modèles opt-in
stricts.

## 8. La porte d’audit {#8-the-audit-gate}

`verum audit --arch-discharges` parcourt le catalogue et émet un
rapport JSON structuré :

```json
{
  "schema_version": 2,
  "verum_version": "0.x.y",
  "patterns": [
    {
      "code": "ATS-V-AP-001",
      "name": "CapabilityEscalation",
      "severity": "error",
      "verdict": "ok",
      "occurrences": []
    },
    {
      "code": "ATS-V-AP-009",
      "name": "LifecycleRegression",
      "severity": "error",
      "verdict": "violations",
      "occurrences": [
        {
          "citing": "my_app.checkout",
          "cited":  "my_app.experimental.zk_proof",
          "citing_lifecycle": "Theorem(\"v1.0\")",
          "cited_lifecycle":  "Hypothesis(Medium)",
          "rank_diff": 4
        }
      ]
    }
  ],
  "summary": {
    "total_patterns": 32,
    "ok": 31,
    "violations": 1,
    "suppressed": 0
  }
}
```

Le rapport convient à l’archivage dans les chroniques d’audit. La version
de schéma 2 est le schéma actuel ; les anciennes versions de schéma sont
conservées comme adaptateurs.

## 9. Sévérité par défaut en un coup d’œil {#9-default-severity-at-a-glance}

Une question fréquente : *« combien des quarante sont des erreurs par
défaut ? »* La valeur par défaut est encodée dans chaque fonction `check_*` ;
de nombreux modèles escaladent lorsque `Shape.strict == true`. Le résumé
ci-dessous donne la vue en *mode strict* :

| Sévérité | Nombre | Modèles |
|----------|--------|---------|
| Error | 24 | AP-001..AP-009 (core), AP-011, AP-012, AP-014, AP-015, AP-016, AP-018, AP-019, AP-022, AP-023, AP-024, AP-025, AP-027, AP-028, AP-029, AP-031 |
| Warning | 6 | AP-010 (CveIncomplete en mode souple), AP-013, AP-017, AP-020, AP-021, AP-026 |
| Hint | 2 | AP-030 (candidat UniversalPropertyViolation), AP-032 (candidat YonedaInequivalentRefactor) |

Une compilation propre en mode par défaut n’émet aucun avertissement ; une
compilation propre en mode strict n’a également aucun indice. De nombreuses bases
de code adoptent le mode strict progressivement par cog (via `@arch_module(strict: true)`).

## 10. Surface côté Verum {#10-verum-side-surface}

Le catalogue à 40 modèles est exposé côté Verum comme une
énumération de première classe dans `core.architecture.anti_patterns` :

```verum
public type AntiPatternCode is
    | CapabilityEscalation        // AP-001
    | CapabilityLeak              // AP-002
    // ... 30 variantes supplémentaires
    | YonedaInequivalentRefactor; // AP-032

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text       // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text           // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>     // les 32
public fn anti_pattern_roster_size_invariant() -> Bool            // épingle : == 32
```

Les cogs Verum peuvent itérer `anti_pattern_full_roster()` pour construire
des parcours à l’exécution (p. ex. un cog d’audit en processus qui enregistre
quels modèles sa base de code a validés). La taille de la liste est figée par
le test croisé dans
`crates/verum_kernel/tests/k_arch_v_alignment.rs`
(`pin_anti_pattern_code_count_canonical`) — l’ajout d’un code exige de
mettre à jour à la fois `AntiPatternCode::full_list()` côté noyau et la
liste côté Verum dans le même ensemble de modifications, et de doter le
nouveau modèle d’un contre-exemple exécutable dans `verum_kernel::arch_probe`
(`every_roster_code_has_a_probe` refuse une entrée de la liste qu’aucune
exécution ne peut falsifier).

Types compagnons :

```verum
public type Severity is | Error | Warning | Hint;
public fn severity_tag(s: Severity) -> Text;

public type AntiPatternViolation is {
    code: AntiPatternCode,
    severity: Severity,
    summary: Text,
    human_message: Text,
    auto_fix_suggestion: Maybe<Text>,
};

public type DiagnosticContext is {
    cog_name: Text,
    parent_module: Maybe<Text>,
};
```

`AntiPatternViolation` transporte la charge utile à double audience — à la fois
texte lisible par l’humain et code RFC lisible par la machine — remontée par
la phase ATS-V sous la forme d’un diagnostic structuré du compilateur.

## 11. État d’implémentation {#11-implementation-status}

Chaque code de la liste canonique à 40 modèles possède une fonction
`check_*` correspondante côté noyau. La correspondance est la suivante :

| Code AP | Fonction de vérification | Emplacement |
|---|---|---|
| AP-001 | `check_capability_escalation` | `arch_anti_pattern.rs` |
| AP-002 | `check_capability_leak` | `arch_anti_pattern.rs` |
| AP-003 | `check_dependency_cycle` | `arch_anti_pattern.rs` |
| AP-004 | `check_tier_mixing` | `arch_anti_pattern.rs` |
| AP-005 | `check_foundation_drift` | `arch_anti_pattern.rs` |
| AP-006 | `check_register_mixing` | `arch_anti_pattern.rs` |
| AP-007 | `check_tx_straddling` | `arch_anti_pattern.rs` |
| AP-008 | `check_resource_straddling` | `arch_anti_pattern.rs` |
| AP-009 | `check_lifecycle_regression` | `arch_anti_pattern.rs` |
| AP-010 | `check_cve_incomplete` | `arch_anti_pattern.rs` |
| AP-011 | `check_stratum_admissible` | `arch_anti_pattern.rs` |
| AP-012 | `check_invariant_violation` | `arch_anti_pattern.rs` |
| AP-013 | `check_dangling_message_type` | `arch_anti_pattern.rs` |
| AP-014 | `check_unauthenticated_crossing` | `arch_anti_pattern.rs` |
| AP-015 | `check_deterministic_violation` | `arch_anti_pattern.rs` |
| AP-016 | `check_capability_duplication` | `arch_anti_pattern.rs` |
| AP-017 | `check_orphan_capability` | `arch_anti_pattern.rs` |
| AP-018 | `check_missing_handoff` | `arch_anti_pattern.rs` |
| AP-019 | `check_foundation_downgrade` | `arch_anti_pattern.rs` |
| AP-020 | `check_time_bound_leakage` | `arch_anti_pattern.rs` |
| AP-021 | `check_persistence_mismatch` | `arch_anti_pattern.rs` |
| AP-022 | `check_capability_laundering` | `arch_anti_pattern.rs` |
| AP-023 | `check_foundation_forgery` | `arch_anti_pattern.rs` |
| AP-024 | `check_transitive_lifecycle_regression` | `arch_anti_pattern.rs` |
| AP-025 | `check_declaration_drift` | `arch_anti_pattern.rs` |
| AP-026 | `check_foundation_content_mismatch` | `arch_anti_pattern.rs` |
| AP-027 | `check_temporal_inconsistency` | `arch_anti_pattern.rs` |
| AP-028 | `check_counterfactual_brittleness` | `arch_anti_pattern.rs` |
| AP-029 | `check_missed_adjoint` | `arch_anti_pattern.rs` |
| AP-030 | `check_universal_property_violation` | `arch_anti_pattern.rs` |
| AP-031 | `check_phantom_evolution` | `arch_anti_pattern.rs` |
| AP-032 | `check_yoneda_inequivalent_refactor` | `arch_anti_pattern.rs` |

Chaque vérification retourne `Option<AntiPatternViolation>` — `None` signifie
que le prédicat tient (aucune violation), `Some(v)` porte le diagnostic
structuré. `check_all_anti_patterns` parcourt chaque fonction et agrège les
violations. Le test épingle croisé dans
`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function`
vérifie que chaque entrée de cette table possède une `pub fn check_*`
correspondante dans la source, afin que l’énumération et la table évoluent de concert.

## 12. Comment un modèle est déchargé {#12-how-a-pattern-is-discharged}

Une citation `@kernel_discharge("kernel_arch_…")` demande au noyau
d’attester qu’un modèle est appliqué. Le noyau répond en **exécutant**
le contre-exemple canonique de ce modèle contre les vérificateurs actifs —
le même point d’entrée `check_all_anti_patterns` que la phase architecturale
appelle — et le verdict porte les deux contrôles :

* le contre-exemple doit être signalé avec le code de ce modèle, de sorte qu’une
  vérification supprimée, débranchée ou vacueuse fasse passer la décharge au rouge ;
* la ligne de base propre doit rester silencieuse, de sorte qu’une vérification qui
  se déclenche sans discernement ne puisse pas passer non plus.

Quarante affirmations qui partageaient autrefois un unique tampon infalsifiable
deviennent ainsi quarante faits falsifiables séparément. Le verdict indique
également qu’il a été *calculé* plutôt qu’accepté sur simple citation — voir
[l’honnêteté des preuves](/fr/docs/verification/proof-honesty#evidence-not-just-a-count)
pour la signification des deux types de preuve et la façon dont l’audit les compte.

### Axiomes de clôture adversariale {#adversarial-closure-axioms}

Au-delà des modèles déclaratifs, le cog côté Verum
`core.architecture.anti_patterns` déclare des axiomes de décharge noyau
qui ferment les vecteurs d’attaque connus contre la surface déclarative :

- `kernel_arch_capability_ontology_check` (ferme AT-1) —
  validation de registre pour `Capability.CustomCapability(Text)` — la
  variante porte une étiquette `Text`, et non un enregistrement `{ tag, schema }`
  (`core/architecture/types.vr:241`).
- `kernel_arch_theorem_cve_required` (ferme AT-2) —
  `Lifecycle.Theorem(...)` exige la clôture CVE indépendamment de
  `strict`.
- `kernel_arch_yoneda_canonical_roster_complete` (ferme AT-3) —
  les verdicts Yoneda exigent la liste canonique complète à 5 éléments.
- `kernel_arch_consumes_format_check` (ferme AT-5) — contrôle du format
  du champ `consumes`.

La bande d’hygiène d’articulation CVE (AP-033 .. AP-040) possède ses propres
points de terminaison — `kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check` et
`kernel_arch_self_reference_check`.

Voir [la modélisation adversariale des menaces](../red-team.md) pour l’analyse
complète des vecteurs d’attaque.

## 13. Références croisées {#13-cross-references}

- [Noyau capacités / composition (AP-001 .. AP-010)](./classical.md)
- [Ontologie frontière / cycle de vie / capacité (AP-011 .. AP-026)](./articulation.md)
- [Anti-modèles modaux-temporels (AP-027 .. AP-032)](./mtac.md)
- [Protocole d’audit](../audit-protocol.md) — exécution des portes.
- [Modélisation adversariale des menaces](../red-team.md) — dix vecteurs
  d’attaque et leurs axiomes de clôture.
- [Surface d’opérationnalisation](../operationalisation.md) — catalogue complet
  des assistants de données pures incluant la surface énumérable des
  anti-modèles.
- [Tests épingles croisés](../cross-side-pin.md) — discipline d’alignement
  noyau ↔ Verum figeant la taille de la liste à 32.
- [Trois axes orthogonaux](../orthogonality.md) — pourquoi `AP-001`
  capture une classe de défauts différente de celle du système de propriétés.
