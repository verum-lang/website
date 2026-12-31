---
sidebar_position: 32
title: verify
description: "Niveaux de vérification graduelle, aiguillage des politiques de tentative de preuve, inspection d’enveloppe de certificat, certificats de cohérence AC/OC et inventaires de correction du noyau."
status: partial
status_detail: "Les tests de conformité de l’interpréteur réussissent sur core-tests/verify/{level, attempt, certificate, coherence}, core-tests/verify/kernel_soundness/{judgment, model, rules, theorem, theorems} et core-tests/verify/kernel_v0/{context, core_term, judgment, soundness, rules/*, lemmas/*}, couvrant les douze variantes de VerificationLevel, l’aiguillage de politique de ProofAttempt, la validation de CertificateSummary, les certificats de cohérence AC/OC, le schéma abstrait de correction du noyau ainsi que les termes, dérivations, règles de typage et auxiliaires de lemmes de décharge d’amorçage de kernel_v0. Les modules d’axiomes de décharge du noyau et la parité AOT native sont suivis séparément."
locale: "fr"
canonicalId: "stdlib/verify"
canonicalSha256: "02c8947f3f10c25f"
slug: "/fr/docs/stdlib/verify"
---

# `core.verify` — Politique de vérification, certificats et inventaires de correction {#core-verify-verification-policy-certificates-and-soundness-inventories}

`core.verify` est le compagnon de la bibliothèque standard à l’Anneau 4 (`language-services` dans `core/rings.toml`) du pipeline de vérification détenu par le compilateur Verum. Il se divise clairement en deux surfaces :

1. **Surface de politique et de certificats destinée à l’utilisateur** — réexportée à la racine chapeau `core.verify.*` :
   - `core.verify.level` : l’échelle de vérification graduelle à 12 niveaux, la projection ordinale et les prédicats de capacité.
   - `core.verify.attempt` : l’aiguillage de politique `ProofAttempt` et `VerificationOutcome` correspondant à la table d’élision des vérifications du compilateur.
   - `core.verify.certificate` : l’inspection en lecture seule de l’enveloppe `CertificateSummary` et la validation de schéma.
   - `core.verify.coherence` : certificats de cohérence opérationnelle α-cert ⟺ ε-cert (`CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert`).
2. **Surface méta-théorique et d’attestation de correction** — importée explicitement par chemin qualifié afin que l’espace de noms utilisateur reste épuré :
   - `core.verify.kernel_soundness` : inventaire du schéma abstrait du noyau à 38 règles.
   - `core.verify.kernel_v0` : modèle d’amorçage du Calcul des Constructions (CoC) et registre d’audit à 10 règles.
   - `core.verify.kernel_self_soundness` : axiomes de décharge de la tour de réflexion prédicative.
   - `core.verify.codegen_soundness` : six axiomes de décharge de simulation des passes du compilateur.
   - `core.verify.separation_soundness` : axiome de décharge d’alignement de la surface de logique de séparation.

## Choisir un module de vérification {#choosing-a-verification-module}

| Besoin | Utiliser | Module |
| --- | --- | --- |
| Analyser, comparer et restituer les 12 niveaux de vérification graduelle (`Runtime`..`Synthesize`) | `VerificationLevel`, `parse_level`, `nu_render`, `is_stricter_than` | `core.verify.level` (réexporté depuis `core.verify`) |
| Évaluer la politique d’élision des vérifications pour un `ProofAttempt` par rapport à un niveau cible | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt`, `requires_runtime_check` | `core.verify.attempt` (réexporté depuis `core.verify`) |
| Inspecter et valider le schéma des enveloppes de certificats de preuve émises | `CertificateSummary`, `validate_schema`, `CERTIFICATE_SCHEMA_VERSION_MAX` | `core.verify.certificate` (réexporté depuis `core.verify`) |
| Vérifier les témoins de cohérence opérationnelle α-cert ⟺ ε-cert | `CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` | `core.verify.coherence` (réexporté depuis `core.verify`) |
| Auditer les registres de règles du noyau, les termes d’amorçage CoC ou les axiomes de décharge | `kernel_soundness`, `kernel_v0`, `kernel_self_soundness`, `codegen_soundness`, `separation_soundness` | Sous-modules qualifiés `core.verify.*` |
| Rédiger directement des théorèmes formels, des termes de preuve ou des combinateurs logiques | [`core.proof`](./proof) ou [`core.logic`](./logic) | Modules connexes de méthodes formelles |

## Correspondance entre niveaux, attributs et modes CLI {#level-attribute-mapping}

| Annotation `@verify(...)` | `core.verify.level.VerificationLevel` | `verum verify --mode` | Garantie |
|---|---|---|---|
| `@verify(runtime)` | `Runtime` | `runtime` | Vérifications d'assertions à l'exécution uniquement |
| `@verify(static)` | `Static` | `proof` | Décharge syntaxique / par flux de données rapide sans SMT lourd |
| `@verify(fast)` / `@verify(formal)` | `Fast` / `Formal` | `proof` (par défaut) | Vérification SMT standard des raffinements et contrats |
| `@verify(proof)` / `@verify(thorough)` | `Proof` / `Thorough` | `proof` / `thorough` | Délai étendu, course en portefeuille, terminaison et invariants |
| `@verify(reliable)` / `@verify(certified)` | `Reliable` / `Certified` | `certified` | Obligations contre-vérifiées + certificats de preuve revérifiés par le noyau |
| `@verify(coherent_static)` / `@verify(coherent_runtime)` / `@verify(coherent)` | `CoherentStatic` / `CoherentRuntime` / `Coherent` | `proof` | Cohérence opérationnelle AC/OC (α-cert ⟺ ε-cert symbolique / à l’exécution / bidirectionnelle) |
| `@verify(synthesize)` | `Synthesize` | `proof` | Synthèse de témoins (borne supérieure modalement orthogonale) |

:::note{title="Surface de politique et d’attestation, pas un solveur à l’exécution"}
Le compilateur possède la résolution SMT, l’extraction de preuves, le rejeu dans le noyau et la signature des certificats. Les fonctions de `core.verify` opèrent sur des valeurs pures de politique et de métadonnées transmises au code de bibliothèque : appeler `evaluate_attempt`, `validate_schema` ou `verify_alpha_epsilon_correspondence` n’invoque pas un solveur SMT et ne forge pas de trace de preuve vérifiée par le noyau.
:::

## Prise en main rapide {#quick-start}

```verum
mount core.verify.{
    VerificationLevel, ProofAttempt, VerificationOutcome,
    CertificateSummary,
    parse_level, nu_render, is_stricter_than,
    evaluate_attempt, requires_runtime_check,
    validate_schema,
};
mount core.verify.certificate.CERTIFICATE_SCHEMA_VERSION_MAX;

fn main() {
    let level = parse_level("certified").unwrap();
    assert_eq(nu_render(level), "ω·2+2");
    assert(is_stricter_than(level, VerificationLevel.Formal));

    let outcome = evaluate_attempt(level, ProofAttempt.Proven);
    assert(outcome is VerificationOutcome.ElideCheck);
    assert(!requires_runtime_check(outcome));

    let failed = evaluate_attempt(
        VerificationLevel.Static,
        ProofAttempt.Failed("solver timeout"),
    );
    assert(requires_runtime_check(failed));

    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-1",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "certified"), ("timeout_ms", "30000")],
    };
    assert(validate_schema(cert));
    print(f"verify ok: {nu_render(level)}\n");
}
```

## Carte des modules {#module-map}

| Sous-module | Réexporté dans `core.verify` ? | Rôle |
|---|---|---|
| `core.verify.level` | Oui | `VerificationLevel` à 12 variantes, projection ordinale, analyse et prédicats de capacité |
| `core.verify.attempt` | Oui | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt` et prédicats de résultat |
| `core.verify.certificate` | Oui | `CERTIFICATE_SCHEMA_VERSION_MAX`, `CertificateSummary`, `validate_schema`, recherche de métadonnées |
| `core.verify.coherence` | Oui | Protocole de cohérence α-cert ⟺ ε-cert, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | Non (import qualifié) | Inventaire à 38 règles `KernelRule`, classification `LemmaStatus` et requêtes de recensement |
| `core.verify.kernel_v0` | Non (import qualifié) | Modèle CoC d’amorçage à 5 constructeurs (`CoreTerm`, `Context`, `Derivation`, `DefinitionalEquality`) et `soundness_roster()` |
| `core.verify.kernel_self_soundness` | Non (import qualifié) | Axiomes `@kernel_discharge` de la tour de réflexion prédicative |
| `core.verify.codegen_soundness` | Non (import qualifié) | Six axiomes `@kernel_discharge` de simulation des passes de génération de code |
| `core.verify.separation_soundness` | Non (import qualifié) | Axiome `@kernel_discharge` d’alignement de la surface `.vr` ↔ noyau en logique de séparation |

---

## Niveaux de vérification {#verification-levels}

`core.verify.level` définit douze stratégies de décharge ordonnées strictement le long d’une échelle ordinale dénombrable $\nu = \omega \cdot c + k$. Il n’existe pas de niveau `Off` : `Runtime` ($\nu = 0$) constitue le plancher et conserve les vérifications dynamiques. `Refinement` et `Termination` ne sont pas des niveaux distincts — les vérifications de raffinement commencent à `Static`, et les obligations de terminaison et d’invariant entrent à `Thorough`.

```verum
public type VerificationLevel is
    | Runtime          // ν = 0     — vérification dynamique
    | Static           // ν = 1     — flot de données / CBGR / repliement de constantes
    | Fast             // ν = 2     — SMT borné à solveur unique
    | Formal           // ν = ω     — portefeuille SMT complet
    | Proof            // ν = ω+1   — preuve tactique + revérification par le noyau
    | Thorough         // ν = ω·2   — formel + obligations d’invariant
    | Reliable         // ν = ω·2+1 — rigoureux + accord inter-solveurs
    | Certified        // ν = ω·2+2 — fiable + export de certificat
    | CoherentStatic   // ν = ω·2+3 — α-cert + ε-revendication symbolique
    | CoherentRuntime  // ν = ω·2+4 — α-cert + moniteur ε à l’exécution
    | Coherent         // ν = ω·2+5 — contrôle bidirectionnel α/ε
    | Synthesize;      // ν ≤ ω·3+1 — recherche inverse dans l’espace de synthèse
```

`VerificationLevel` implémente `PartialEq`, `Eq`, `Clone`, `Copy`, `Display` (affiche la chaîne d’annotation canonique) et `Debug` (affiche le nom de la variante).

### Échelle ordinale et matrice de capacités {#ordinal-ladder-and-capability-matrix}

| Variante | `to_annotation` | `nu_omega_coeff` | `nu_finite_offset` | `nu_render` | `requires_smt` | `allows_runtime_fallback` | `emits_certificate` | `requires_coherence_checker` |
|---|---|---:|---:|---|---|---|---|---|
| `Runtime` | `"runtime"` | 0 | 0 | `"0"` | `false` | `true` | `false` | `false` |
| `Static` | `"static"` | 0 | 1 | `"1"` | `true` | `true` | `false` | `false` |
| `Fast` | `"fast"` | 0 | 2 | `"2"` | `true` | `false` | `false` | `false` |
| `Formal` | `"formal"` | 1 | 0 | `"ω"` | `true` | `false` | `false` | `false` |
| `Proof` | `"proof"` | 1 | 1 | `"ω+1"` | `true` | `false` | `true` | `false` |
| `Thorough` | `"thorough"` | 2 | 0 | `"ω·2"` | `true` | `false` | `false` | `false` |
| `Reliable` | `"reliable"` | 2 | 1 | `"ω·2+1"` | `true` | `false` | `true` | `false` |
| `Certified` | `"certified"` | 2 | 2 | `"ω·2+2"` | `true` | `false` | `true` | `false` |
| `CoherentStatic` | `"coherent_static"` | 2 | 3 | `"ω·2+3"` | `true` | `false` | `false` | `true` |
| `CoherentRuntime` | `"coherent_runtime"` | 2 | 4 | `"ω·2+4"` | `true` | `false` | `false` | `true` |
| `Coherent` | `"coherent"` | 2 | 5 | `"ω·2+5"` | `true` | `false` | `true` | `true` |
| `Synthesize` | `"synthesize"` | 3 | 1 | `"ω·3+1"` | `true` | `false` | `true` | `false` |

### Fonctions d’interrogation des niveaux {#level-query-functions}

Les niveaux de vérification d’un projet sont configurés dans `Verum.toml` ou via des attributs `@verify(<strategy>)` plutôt que lus depuis un état global ambiant ; `core.verify.level` expose des fonctions pures sur un `VerificationLevel` fourni :

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;
public fn nu_finite_offset(level: VerificationLevel) -> Int;
public fn nu_render(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(level: VerificationLevel, other: VerificationLevel) -> Bool;
```

- `parse_level` est sensible à la casse et renvoie `Maybe.None` pour les chaînes non reconnues.
- `is_stricter_than(a, b)` compare les paires ordinales lexicographiquement sur `(nu_omega_coeff, nu_finite_offset)`.
- `allows_runtime_fallback` renvoie `true` uniquement pour `Runtime` et `Static` ; `Fast` et tous les niveaux plus stricts exigent une preuve réussie.

---

## Aiguillage des tentatives de preuve (`core.verify.attempt`) {#proof-attempt-dispatch-core-verify-attempt}

`core.verify.attempt` reflète `verum_verification::level` afin que l’outillage et les bibliothèques utilisateur puissent appliquer exactement la même politique d’élision des vérifications et d’échec que le compilateur.

```verum
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

public type VerificationOutcome is
    | ElideCheck
    | EmitRuntimeCheck
    | FallbackWithWarning(Text)
    | HardFail(Text);

public fn evaluate_attempt(
    level: VerificationLevel,
    attempt: ProofAttempt,
) -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

### Table de décision de politique {#policy-decision-table}

| `level` | `ProofAttempt.Proven` | `ProofAttempt.Failed(reason)` | `ProofAttempt.Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning("SMT not attempted (e.g. --no-smt)")` |
| De `Fast` à `Synthesize` (stratégies cohérentes incluses) | `ElideCheck` | `HardFail(reason)` | `HardFail("Proof-level obligation requires SMT; none was attempted (is the solver disabled?)")` |

- `requires_runtime_check` renvoie `true` pour `EmitRuntimeCheck` et `FallbackWithWarning(_)`, et `false` pour `ElideCheck` et `HardFail(_)`.
- `is_hard_failure` renvoie `true` uniquement pour `HardFail(_)`.
- `is_warning` renvoie `true` uniquement pour `FallbackWithWarning(_)`.
- `ProofAttempt` et `VerificationOutcome` implémentent tous deux `PartialEq`, `Eq`, `Clone` et `Debug`.

---

## Résumé d’enveloppe de certificat (`core.verify.certificate`) {#certificate-envelope-summary-core-verify-certificate}

`core.verify.certificate` expose une vue minimale en lecture seule de l’enveloppe de certificat SMT du noyau (`verum_kernel::SmtCertificate`). La construction d’un certificat complet rejouable accompagné des octets de trace de preuve est restreinte au noyau afin que le code utilisateur ne puisse pas forger de traces.

```verum
public const CERTIFICATE_SCHEMA_VERSION_MAX: Int = 1;

public type CertificateSummary is {
    public schema_version: Int,
    public backend: Text,
    public backend_version: Text,
    public obligation_hash: Text,
    public verum_version: Text,
    public created_at: Text,
    public metadata: List<(Text, Text)>,
};

public fn validate_schema(cert: CertificateSummary) -> Bool;
public fn get_metadata(cert: CertificateSummary, key: Text) -> Maybe<Text>;
public fn metadata_count(cert: CertificateSummary) -> Int;
public fn has_metadata(cert: &CertificateSummary, key: &Text) -> Bool;
```

- `validate_schema` renvoie `true` ssi `0 <= cert.schema_version && cert.schema_version <= CERTIFICATE_SCHEMA_VERSION_MAX` (la version `0` est acceptée pour les anciennes enveloppes pré-versionnées).
- `get_metadata` parcourt `cert.metadata` dans l’ordre d’insertion ; si une clé apparaît plusieurs fois, la première valeur correspondante l’emporte.
- `metadata_count` renvoie `cert.metadata.len()`.
- `has_metadata` vérifie la présence d’une clé par référence sans consommer `cert`.
- `CertificateSummary` implémente `PartialEq`, `Eq`, `Clone` et `Debug`.
- Pour le stockage en lots adressé par le contenu d’objets de preuve au sein des archives VBC, voir [`core.proof.pcc`](/fr/docs/stdlib/proof#proof-carrying-code-pcc-vr).

```verum
mount core.verify.certificate.{
    CertificateSummary, CERTIFICATE_SCHEMA_VERSION_MAX,
    get_metadata,
};

fn read_strategy_tag() {
    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-2",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "reliable"), ("timeout_ms", "15000")],
    };
    assert_eq(get_metadata(cert, "strategy"), Maybe.Some("reliable"));
}
```

---

## Cohérence opérationnelle (`core.verify.coherence`) {#operational-coherence-core-verify-coherence}

`core.verify.coherence` définit la surface de témoins de la bibliothèque standard pour la **cohérence opérationnelle AC/OC** — vérifiant la correspondance entre un certificat d’articulation ($\alpha$-cert, via `core.action.articulation.Articulation`) et un certificat d’actualisation ($\varepsilon$-cert, via `core.action.enactments.Enactment`) sous les stratégies `@verify(coherent)`.

```verum
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn round_trip_witness(&self) -> Maybe<RoundTripWitness>;
    pure fn is_round_trip_id(&self) -> Bool {
        self.round_trip_witness() is Maybe.Some(_)
    }
    pure fn verdict(&self) -> CoherenceVerdict;
};
```

### Fonctions et instance de référence {#functions-and-reference-instance}

| Symbole | Signature / rôle |
|---|---|
| `coherence_verdict_is_decidable` | `pure fn(v: CoherenceVerdict) -> Bool` — `true` uniquement pour `CoherenceVerdict.Decidable` |
| `coherence_verdict_tag` | `pure fn(v: CoherenceVerdict) -> Text` — renvoie `"Decidable"`, `"SemiDecidable"` ou `"Undecidable"` |
| `verify_alpha_epsilon_correspondence` | `pure fn<C: CoherenceCert>(cert: &C) -> CoherenceVerdict` — lit le verdict de décidabilité du certificat |
| `cert_is_production_ready` | `pure fn<C: CoherenceCert>(cert: &C) -> Bool` — `true` ssi `cert.is_round_trip_id()` et `coherence_verdict_is_decidable(cert.verdict())` |
| `IdentityCoherenceCert` | Implémentation concrète `@derive(Clone)` de `CoherenceCert` pour les théorèmes trivialement cohérents dont l’$\alpha$-cert et l’$\varepsilon$-cert coïncident (`round_trip_witness` renvoie `Maybe.Some(RoundTripWitness.Identity)`, `verdict` renvoie `CoherenceVerdict.Decidable`) |
| `identity_coherence_cert` | `fn(theorem_identifier: Text, articulation: Articulation, enactment: Enactment) -> IdentityCoherenceCert` |

`CoherenceVerdict` implémente `PartialEq`, `Eq`, `Display` (`"decidable"`, `"semi-decidable (<bound>)"`, `"undecidable: <reason>"`) et `Debug`.

```verum
mount core.verify.coherence.{
    CoherenceCert,
    coherence_verdict_is_decidable, coherence_verdict_tag,
    verify_alpha_epsilon_correspondence, cert_is_production_ready,
};

fn check_coherence<C: CoherenceCert>(cert: &C) -> Bool {
    let verdict = verify_alpha_epsilon_correspondence(cert);
    let tag = coherence_verdict_tag(verdict);
    if !coherence_verdict_is_decidable(verdict) {
        print(f"{cert.theorem_identifier()} requires review: {tag}");
        return false;
    }
    cert_is_production_ready(cert)
}
```

---

## Surface méta-théorique et d’attestation de correction {#meta-theoretic-and-soundness-attestation-surface}

Les cinq modules ci-dessous ne sont **pas** exportés en bloc depuis `core.verify`. Importez-les par chemin qualifié lors de l’écriture de parcours d’audit, d’inspections méta-théoriques ou de corpus de preuves citant les frontières de décharge du noyau.

### Inventaire de correction des règles du noyau (`core.verify.kernel_soundness`) {#kernel-rule-soundness-inventory-core-verify-kernelsoundness}

`core.verify.kernel_soundness` reflète les 38 identifiants de règles partagés avec `crates/verum_kernel/` (`KERNEL_RULE_COUNT = 38`) à travers sept fragments `RuleCategory` (`CatStructural`, `CatCubical`, `CatRefinement`, `CatQuotient`, `CatInductive`, `CatSmtAxiom`, `CatDiakrisis`).

```verum
public type LemmaStatus is
    | Proved
    | Unsupported { public reason: Text }
    | ModelUnavailable { public reason: Text }
    | Admitted { public reason: Text }
    | UnverifiedFrameworkReference {
        public lemma_path: Text,
        public framework: Text,
        public citation: Text,
    };
```

#### Classification honnête par règle {#honest-per-rule-classification}

L’inventaire distingue délibérément la classification abstraite de schéma, les jugements de modèle manquants, les refus exécutables et les citations de cadres externes :

| Classification | Nombre | Règles | Signification |
|---|---:|---|---|
| `Proved` | 21 | `KVar`, `KUniv`, `KQuotElim`, `KUniverseAscent`, `KRefine`, `KEpsilonOf`, `KAlphaOf`, `KModalBigAnd`, `KModalBox`, `KModalDiamond`, `KShape`, `KFlat`, `KSharp`, `KPathTyForm`, `KPathOverForm`, `KTransp`, `KReflIntro`, `KRefineErase`, `KRefineIntro`, `KQuotForm`, `KQuotIntro` | Classées comme prouvées dans le **schéma de règles abstrait** ; une preuve de correspondance reste requise pour relier les décisions du vérificateur exécutable au modèle |
| `ModelUnavailable` | 5 | `KRefineOmega`, `KInductive`, `KPos`, `KElim`, `KFwAx` | Vérifications exécutables du noyau dont le jugement (inégalité de profondeur modale, registre de déclarations, positivité stricte, typage des branches, consultation d’axiome faisant autorité) ne peut pas être exprimé dans l’export abstrait |
| `Unsupported` | 5 | `KHComp`, `KGlue`, `KSmt`, `KEpsMu`, `KRoundTrip` | Explicitement **refusées** par le noyau exécutable (distinctes des hypothèses admises) |
| `UnverifiedFrameworkReference` | 7 | `KPiForm`, `KLamIntro`, `KAppElim`, `KSigmaForm`, `KPairIntro`, `KFstElim`, `KSndElim` | Conservent des références `mathlib4` ou `zfc` non vérifiées acheminées via `core.verify.kernel_v0.lemmas.*` |
| `Admitted` | 0 | (aucune) | Zéro admission explicite dans l’inventaire |

#### API publique {#public-api}

| Module / réexportation | Symboles |
|---|---|
| `core.verify.kernel_soundness.model` | `UniverseLevel` (`Concrete`, `Variable`, `Succ`, `Max`, `Prop`), `universe_is_prop`, `universe_concrete_level`, `FrameworkId`, `SmtCertificateRef`, `CoreTerm`, `CoreType`, `core_term_head`, `CORE_TERM_VARIANT_COUNT` (`31`), `CORE_TYPE_VARIANT_COUNT` (`8`) *(les champs d’enregistrement et de variante sont privés)* |
| `core.verify.kernel_soundness.judgment` | `Context` (`new`, `bind`), `context_lookup`, `context_length`, `Judgment`, `SideCondition`, `Derivation`, `KernelRule`, `kernel_rule_name`, `KERNEL_RULE_COUNT` *(les champs d’enregistrement et de variante sont privés)* |
| `core.verify.kernel_soundness.rules` | `RuleCategory`, `rule_category(r: KernelRule) -> RuleCategory` |
| `core.verify.kernel_soundness.theorems` | `LemmaStatus`, `lemma_status`, `lemma_is_proved`, `lemma_admit_reason`, `lemma_unsupported_reason`, `lemma_framework_reference`, `lemma_model_unavailable_reason`, `lemma_name` |
| `core.verify.kernel_soundness.theorem` | `Tuple2<A, B>`, `CorpusRow`, `corpus_row`, `corpus_rows`, `proved_rule_count`, `admitted_rule_count`, `admitted_lemma_iou_list`, `unverified_framework_rule_count`, `unsupported_rule_count`, `unsupported_lemma_list`, `model_unavailable_rule_count`, `corpus_has_only_structural_lemmas`, `corpus_admit_count` |

### Modèle CoC d’amorçage (`core.verify.kernel_v0`) {#bootstrap-coc-model-core-verify-kernelv0}

`core.verify.kernel_v0` définit un langage minimal de termes du Calcul des Constructions en indices de de Bruijn à 5 constructeurs et un modèle de dérivation à 10 règles. Notez que les fichiers parapluie `mod.vr` sous `kernel_v0`, `kernel_v0/lemmas`, `kernel_self_soundness`, `codegen_soundness` et `separation_soundness` ne réexportent pas publiquement leurs sous-modules ; montez directement les sous-modules feuilles (par exemple `core.verify.kernel_v0.soundness.soundness_roster`). Les champs de `RuleSoundnessRecord` et `LemmaStatus` dans `kernel_v0.soundness` sont publics pour l’inspection d’audit, tandis que les champs de termes, contextes et dérivations de plus bas niveau restent privés au module (utilisez les constructeurs et accesseurs fournis) :

- **`CoreTerm`** (`core.verify.kernel_v0.core_term`) : `Var`, `Universe`, `Pi`, `Lam`, `App`, avec les constructeurs `variable`, `universe`, `type_universe`, `product`, `abstraction`, `application`, ainsi que `same_term`, `substitute`, `is_strictly_positive` et `occurs_in`.
- **`Context` et `Judgment`** (`core.verify.kernel_v0.{context, judgment}`) : pile de types de de Bruijn (`empty`, `depth`, `extend_context`, `lookup`, `lookup_shifted`), `ForwardAxiomWitness` et jugement de typage `Judgment`.
- **`Derivation` et `DefinitionalEquality`** : `Derivation` à 10 cas (`Var`, `Univ`, `FwAx`, `Pos`, `PiForm`, `LamIntro`, `AppElim`, `BetaConv`, `EtaConv`, `Sub`), `DefinitionalEquality` (`Refl`, `Beta`, `Eta`, `Trans`, avec les constructeurs `reflexivity`, `beta_step`, `eta_step`, `then_step`), `term_of`, `type_of`, et les constructeurs de règles sous `core.verify.kernel_v0.rules.*`.
- **Registre d’audit (`core.verify.kernel_v0.soundness.soundness_roster()`)** : renvoie 10 entrées `RuleSoundnessRecord` avec `LemmaStatus.{Proved, Admitted, DischargedByFramework}` — 4 règles (`T-Var`, `T-Univ`, `T-FwAx`, `T-Pos`) sont marquées `Proved`, et 6 règles (`T-Pi-Form`, `T-Lam-Intro`, `T-App-Elim`, `T-Beta`, `T-Eta`, `T-Sub`) pointent vers cinq déclarations de lemmes `@framework` dans des fichiers feuilles sous `core.verify.kernel_v0.lemmas.*` (`subst_preserves_typing`, `cartesian_closure_for_pi`, `church_rosser_confluence`, `function_extensionality`, `cumulative_universe_inclusion`).

:::warning{title="Modèle d’amorçage vs noyau natif de production"}
`core.verify.kernel_v0` est un modèle d’amorçage côté Verum et est **distinct du vérificateur natif de production** dans `crates/verum_kernel/`. Les cinq déclarations dans `core.verify.kernel_v0.lemmas/` sont des axiomes `@framework` citant la littérature externe (`mathlib4` / `zfc`), et non des preuves Verum autonomes vérifiées mécaniquement. Ne traitez pas `kernel_v0` comme une preuve indépendante de correction du vérificateur exécutable.
:::

### Modules d’attestation de correction (axiomes `@kernel_discharge`) {#soundness-attestation-modules-kerneldischarge-axioms}

Trois sous-modules spécialisés déclarent des axiomes `@kernel_discharge(...)` associés à des citations `@framework(...)` afin que les corpus de preuves et les sous-commandes d’audit puissent référencer explicitement les frontières méta-théoriques et celles du compilateur :

| Module | Axiomes `@kernel_discharge` déclarés | Portée et note de confiance |
|---|---|---|
| `core.verify.kernel_self_soundness` (`predicative_reflection`) | `kernel_reflection_tower_base`, `kernel_reflection_tower_stable`, `kernel_reflection_tower_omega_bounded`, `kernel_reflection_tower_absolute_boundary` | Consigne la frontière méta-théorique de la tour de réflexion sous `ZFC + 2-inacc` (reconnaissant explicitement l’incomplétude de Gödel plutôt que de prétendre à une auto-cohérence interne) |
| `core.verify.codegen_soundness` | `kernel_vbc_lowering_preserves_semantics`, `kernel_ssa_construction_preserves_semantics`, `kernel_register_allocation_preserves_semantics`, `kernel_linear_scan_regalloc_preserves_semantics`, `kernel_llvm_emission_preserves_semantics`, `kernel_machine_code_emission_preserves_semantics` | Reflète les six passes de compilation suivies par `verum audit --codegen-attestation` ; actuellement admis avec des citations de diagrammes de simulation publiés plutôt que des preuves de simulation mécanisées en Verum |
| `core.verify.separation_soundness` | `kernel_separation_logic_alignment_is_sound` | Atteste l’alignement structurel entre `core.logic.separation` (`HeapPredicate`, `HoareTriple`, `Capability`) et `crates/verum_kernel/` |

---

## Statut de conformité {#conformance-status}

| Sous-module | Statut | Suite de conformité et notes |
|---|---|---|
| `core.verify` (`mod.vr`) | **partial** | Réexportations chapeau des sous-modules vérifiés de politique et de certificats |
| `core.verify.level` | **partial** | [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) — 12 niveaux, analyse, projections ordinales, prédicats de capacité |
| `core.verify.attempt` | **partial** | [core-tests/verify/attempt](https://github.com/verum-lang/verum/tree/main/core-tests/verify/attempt) — aiguillage de politique (`evaluate_attempt`), prédicats de résultat et `Clone`/`Eq`/`Debug` |
| `core.verify.certificate` | **partial** | [core-tests/verify/certificate](https://github.com/verum-lang/verum/tree/main/core-tests/verify/certificate) — `CertificateSummary`, `validate_schema`, recherche de métadonnées, `has_metadata` et `Clone`/`Eq`/`Debug` |
| `core.verify.coherence` | **partial** | [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) — protocole de cohérence α/ε et `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | **partial** | [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) — schéma abstrait de jugements, niveaux de modèle d’univers, catégories de règles, inventaire du corpus de théorèmes et classification `LemmaStatus` (`judgment`, `model`, `rules`, `theorem`, `theorems`) |
| `core.verify.kernel_v0` | **partial** | [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) — syntaxe/substitution `CoreTerm`, `Context` de de Bruijn, `Derivation`/`DefinitionalEquality`, règles de typage exécutables (`k_var`, `k_univ`, `k_pi_form`, `k_lam_intro`, `k_app_elim`, `k_beta`, `k_eta`, `k_sub`, `k_pos`), auxiliaires de lemmes de décharge (`beta`, `cartesian`, `eta`, `sub`, `subst`) et `soundness_roster()` à 10 règles |
| `core.verify.kernel_self_soundness` | **undocumented** | Axiomes `@kernel_discharge` de la tour de réflexion |
| `core.verify.codegen_soundness` | **undocumented** | Axiomes `@kernel_discharge` de simulation des passes de génération de code |
| `core.verify.separation_soundness` | **undocumented** | Axiome `@kernel_discharge` d’alignement de la logique de séparation |

## Implémentation côté compilateur {#compiler-side-implementation}

Le pipeline de vérification du compilateur qui soutient ces déclarations réside dans :

- `crates/verum_smt/` — aiguillage de vérification formelle agnostique au solveur
- `crates/verum_kernel/` — vérificateur de preuves de confiance et vérification de certificats
- `crates/verum_verification/` — génération de conditions de vérification et projection de niveaux
- `crates/verum_compiler/src/phases/verification_phase.rs` — intégration dans le pipeline du compilateur

## Voir aussi {#see-also}

- **[Vérification → vérification graduelle](/fr/docs/verification/gradual-verification)** — comment les niveaux `@verify(...)` pilotent la compilation.
- **[Vérification → cohérence](/fr/docs/verification/coherence)** — sémantique de cohérence opérationnelle α/ε.
- **[Vérification → noyau de confiance](/fr/docs/verification/trusted-kernel)** — architecture du vérificateur de preuves natif.
- **[Vérification → noyau v0](/fr/docs/verification/kernel-v0)** — spécification CoC d’amorçage.
- **[Vérification → attestation de génération de code](/fr/docs/verification/codegen-attestation)** — attestation de simulation des passes du compilateur.
- **[Vérification → tour de réflexion](/fr/docs/verification/reflection-tower)** — frontière de réflexion prédicative.
- **[Stdlib → proof](/fr/docs/stdlib/proof)** — paquets de preuves, réflexion de raffinement, contrats, tactiques et ponts vers le noyau.
- **[Stdlib → logic](/fr/docs/stdlib/logic)** — algèbres des logiques modale de Kripke, linéaire et de séparation.
