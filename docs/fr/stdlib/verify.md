---
sidebar_position: 32
title: verify
description: "API de vérification de première classe pour le code utilisateur — intégrez la vérification interne du compilateur dans les programmes Verum sous forme de types ergonomiques, de macros et de requêtes."
status: regression-only
locale: "fr"
canonicalId: "stdlib/verify"
canonicalSha256: "ba29310b6e06fe1d"
slug: "/fr/docs/stdlib/verify"
---

# `core.verify` — API d’intégration de la vérification {#core-verify-verification-embedding-api}

`core.verify` est le point d’entrée destiné à l’utilisateur pour intégrer la
vérification dans les programmes Verum. Il constitue le complément de la
bibliothèque standard au pipeline interne de vérification du compilateur (envoi
SMT, extraction de preuves, rejeu dans le noyau, export de certificats).

## Philosophie de conception {#design-philosophy}

Le compilateur possède le pipeline de vérification ; ce module expose par-dessus
une API étroite et ergonomique afin que le code utilisateur puisse :

1. **Invoquer la vérification au niveau des valeurs** — `assert_verified!(x > 0)`
   vérifie à la compilation selon la sémantique de `@verify(proof)`.
2. **Transporter des témoins de statut de vérification dans les types** — les
   annotations `Verified<T>` / `Proven<P>` encodent « il a été prouvé que cette
   valeur satisfait P ».
3. **Interroger le niveau ou la stratégie de vérification courant** — le code
   de bibliothèque qui doit se comporter différemment au niveau preuve par
   rapport au niveau exécution peut effectuer un branchement dessus.
4. **Attacher des directives de vérification en position de valeur** —
   `@verify(strategy)` / `@trigger(pattern)` / attributs composables depuis le
   code utilisateur.

## Organisation {#layout}

| Fichier | Contenu |
|---|---|
| `mod.vr` | réexportations + surface destinée à l’utilisateur |
| `level.vr` | type somme `VerificationLevel` + prédicats tenant compte du niveau |
| `attempt.vr` | `ProofAttempt` / `VerificationOutcome` + distribution de politique et prédicats de résultat |
| `certificate.vr` | certificats de preuve (`Certificate`, `SerializedCertificate`) |
| `coherence.vr` | vérifications de cohérence d’implémentation (chevauchement, règle des orphelins) |
| `kernel_v0/` | déclarations de règles d’amorçage et constructeurs de dérivations vérifiées |
| `kernel_soundness/` | registre de méta-théorèmes — preuves de sûreté des règles du noyau elles-mêmes |
| `codegen_soundness/` | registre de méta-théorèmes — preuves de sûreté des passes de génération de code |
| `separation_soundness/` | registre de méta-théorèmes — sûreté de la logique de séparation |
| `kernel_self_soundness/` | registre de méta-théorèmes — auto-sûreté du noyau |
| `proof_term_examples/` | corpus de termes de preuve canoniques |

## Niveaux de vérification {#verification-levels}

```verum
// Douze niveaux sur une unique échelle ordinale, et non quatre. Il n'existe pas de `Off` :
// `Runtime` (ν = 0) est le plancher, et il vérifie encore — dynamiquement.
public type VerificationLevel is
    | Runtime          // ν = 0     — vérification dynamique
    | Static           // ν = 1     — flot de données / CBGR / repliement de constantes
    | Fast             // ν = 2     — SMT borné à solveur unique
    | Formal           // ν = ω     — portefeuille SMT complet
    | Proof            // ν = ω+1   — preuve par tactiques + re-vérification par le noyau
    | Thorough         // ν = ω·2   — formel + obligations d'invariants
    | Reliable         // ν = ω·2+1 — approfondi + accord inter-solveurs
    | Certified        // ν = ω·2+2 — fiable + export de certificat
    | CoherentStatic   // ν = ω·2+3 — certificat α + assertion ε symbolique
    | CoherentRuntime  // ν = ω·2+4 — certificat α + moniteur ε à l'exécution
    | Coherent         // ν = ω·2+5 — vérification bidirectionnelle α/ε
    | Synthesize;      // ν ≤ ω·3+1 — recherche inverse à travers 𝔐
```

`Refinement` et `Termination` ne sont pas des niveaux — la vérification des
types de raffinement s’effectue à partir de `Static` vers le haut, et les
obligations de terminaison arrivent avec `Thorough`.

Le niveau est défini dans la couche manifeste (`[verification].level = "proof"`).
Il n’existe pas de fonction `current_level()` pour le relire depuis le code
utilisateur ; ce que `core.verify.level` offre à la place est un ensemble de
prédicats sur une valeur de niveau TRANSMISE à une bibliothèque :

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(a: VerificationLevel, b: VerificationLevel) -> Bool;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;   // l'ordinal,
public fn nu_finite_offset(level: VerificationLevel) -> Int; // sous forme ω·c + k
public fn nu_render(level: VerificationLevel) -> Text;
```

`allows_runtime_fallback(level)` renvoie `true` pour `Runtime` et `Static`.
`Fast`, `Formal`, `Proof` et toutes les autres stratégies de preuve ou de
cohérence exigent une preuve réussie. `is_stricter_than` compare les rangs
ordinaux ; utilisez `evaluate_attempt` pour décider ce qu’autorise un résultat
de preuve particulier.

## Témoins au niveau des types {#type-level-witnesses}

### `Verified<T, P>` {#verified}

```verum
public type Verified<T, P: Predicate<T>> is { value: T };

public fn verified_value<T, P: Predicate<T>>(v: &Verified<T, P>) -> &T;
public fn try_verify<T, P: Predicate<T>>(v: T) -> Maybe<Verified<T, P>>;
```

`Verified<Int, IsPositive>` encode « un `Int` prouvé `> 0` ». Le témoin est
construit via `try_verify`, qui délègue au backend SMT sous `@verify(proof)`.
Les programmes qui consomment des arguments `Verified<...>` peuvent OMETTRE les
vérifications redondantes à l’exécution parce que le type témoigne de la
propriété.

### `Proven<P: Proposition>` {#proven}

```verum
public type Proven<P: Proposition> is { };

public fn proof_term<P: Proposition>(p: &Proven<P>) -> ProofTerm;
public fn replay<P: Proposition>(p: &Proven<P>) -> Result<(), KernelError>;
```

`Proven<P>` est un témoin fantôme indiquant que `P` possède une preuve. Le terme
de preuve sous-jacent est stocké dans le cache de certificats ; `proof_term` le
récupère pour une composition ultérieure ; `replay` le revérifie auprès du noyau
de confiance sans retraverser le solveur SMT.

## API de tentative de vérification {#verification-attempt-api}

```verum
// Ce que le PROVEUR a trouvé :
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

// Ce que le COMPILATEUR doit en faire. Non générique, et ce n'est pas un rapport
// de la preuve — c'est la décision.
public type VerificationOutcome is
    | ElideCheck                    // prouvé ; supprimer la vérification à l'exécution
    | EmitRuntimeCheck              // non prouvé ; conserver la vérification
    | FallbackWithWarning(Text)     // non prouvé ; la conserver et le signaler
    | HardFail(Text);               // non prouvé, et le niveau l'interdit

public fn evaluate_attempt(level: VerificationLevel, attempt: ProofAttempt)
    -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

Ces types et fonctions sont accessibles via `core.verify` et
`core.verify.attempt`. `ProofAttempt` consigne le résultat du proveur ;
`evaluate_attempt` associe ce résultat et le niveau fourni à une issue.

| Niveau | `Proven` | `Failed(reason)` | `Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning(…)` |
| Toutes les autres stratégies, y compris `Fast` et les modes cohérents | `ElideCheck` | `HardFail(reason)` | `HardFail(…)` |

Une preuve échouée conserve la raison fournie. Une preuve non tentée reçoit un
diagnostic expliquant qu’aucune tentative par solveur n’a eu lieu. Cette fonction
de politique n’invoque pas de solveur et ne vérifie pas de preuve ; ce sont les
appelants qui fournissent le résultat de la tentative.

## Cohérence {#coherence}

```verum
public fn check_overlap(impl_a: ImplId, impl_b: ImplId)
    -> Result<(), CoherenceError>;
public fn check_orphan(impl_id: ImplId) -> Result<(), CoherenceError>;
```

Celles-ci reflètent l’application de la cohérence par le compilateur et sont
exposées pour l’outillage (règles de lint, intégration IDE) qui doit consulter
les mêmes registres.

## Cache de certificats {#certificate-cache}

```verum
public type Certificate is {
    proposition: Proposition,
    proof_term:  ProofTerm,
    strategy:    VerifyStrategy,
    metadata:    CertificateMetadata,
};

public fn save_certificate(c: &Certificate, path: &Text)
    -> Result<(), CertificateError>;
public fn load_certificate(path: &Text)
    -> Result<Certificate, CertificateError>;
```

Les certificats sont adressés par le contenu via le hachage de leur terme de
preuve et sérialisés pour l’archivage / le rejeu inter-machines.
`load_certificate + Proven::replay` est la manière canonique de revérifier une
preuve au moment du déploiement sans relancer le solveur SMT.

## Statut {#status}

| Fichier | Statut | Notes |
|---|---|---|
| `mod.vr` | **undocumented** | réexportations — aucune suite de conformité pour l’instant |
| `level.vr` | **regression-only** | prédicats tenant compte du niveau — [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) |
| `attempt.vr` | **undocumented** | `attempt_verify` stable ; assistants de nouvelle tentative à définir — aucune suite de conformité pour l’instant |
| `certificate.vr` | **undocumented** | sauvegarde/chargement complet + adressage par le contenu — aucune suite de conformité pour l’instant |
| `coherence.vr` | **unverified** | vérification de chevauchement + orphelin — [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) |
| `kernel_v0/` | **unverified** | modèle de règles d’amorçage avec dérivations opaques — [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) |
| `kernel_soundness/` | **unverified** | registre de méta-théorèmes (toutes les preuves de sûreté enregistrées) — [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) |
| `codegen_soundness/` | **undocumented** | registre de méta-théorèmes — aucune suite de conformité pour l’instant |
| `separation_soundness/` | **undocumented** | registre de méta-théorèmes — aucune suite de conformité pour l’instant |
| `kernel_self_soundness/` | **undocumented** | preuves d’auto-sûreté — aucune suite de conformité pour l’instant |
| `proof_term_examples/` | **undocumented** | corpus canonique — aucune suite de conformité pour l’instant |

## Référence côté compilateur {#compiler-side-reference}

`core.verify` expose des types ergonomiques + macros par-dessus le pipeline de
vérification du compilateur. Le pipeline lui-même est implémenté dans :

  * `crates/verum_smt/` — distribution de la vérification formelle indépendante du solveur
  * `crates/verum_kernel/` — noyau de confiance minimal pour le rejeu de preuves
  * `crates/verum_verification/` — génération de VC, orchestration du noyau
  * `crates/verum_compiler/src/phases/verification_phase.rs` — intégration au pipeline

Voir `docs/verification/` pour la spécification ; `core.verify` est la
projection visible à l’exécution / en bibliothèque de ce pipeline.
