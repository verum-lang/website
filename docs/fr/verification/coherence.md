---
title: Cohérence opérationnelle (aperçu stdlib VVA-6)
sidebar_position: 20
description: "Documentation Verum : Cohérence opérationnelle (aperçu stdlib VVA-6)."
locale: "fr"
canonicalId: "verification/coherence"
canonicalSha256: "26eb6cd71c3339b1"
slug: "/fr/docs/verification/coherence"
---

# Cohérence opérationnelle (aperçu stdlib VVA-6, M4.E) {#operational-coherence-vva-6-stdlib-preview-m4-e}

Le chapitre **VVA-6** de la partie B de VVA requiert une règle du noyau
décidant la correspondance α-cert ⟺ ε-cert (la dualité AC/OC issue de
MSFS §10 + Diakrisis 18.T₁ / 18.T₂ / 18.T₃). La règle complète du noyau
est bloquée par la prépublication au niveau du noyau ; **M4.E** livre la
surface côté bibliothèque standard sur laquelle la règle du noyau viendra
s’enficher lorsqu’elle atterrira.

## Échelle de vérification à trois stratégies {#three-strategy-verify-ladder}

Les stratégies `@verify(...)` correspondantes sont déjà intégrées côté
Rust (`verum_ast::attr::VerificationMode`) et désormais reflétées dans
la bibliothèque standard Verum (`core/verify/level.vr::VerificationLevel`) :

| Stratégie | ν | Comportement |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + assertion ε symbolique. Temps polynomial ; budget CI ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + moniteur ε à l’exécution. Borné par la trace ; ≤ 5 min |
| `@verify(coherent)` | ω·2+5 | Vérification bidirectionnelle α/ε (stricte). Simple exponentielle ; ≤ 30 min |

Avant M4.E, `VerificationLevel` dans la bibliothèque standard ne
comportait que les 9 stratégies de base ; le triplet Coherent n’existait
que côté Rust, ce qui créait une dérive entre la bibliothèque standard et
Rust. Après M4.E, les deux côtés s’accordent sur 12 variantes (Runtime /
Static / Fast / Formal / Proof / Thorough / Reliable / Certified /
**CoherentStatic / CoherentRuntime / Coherent** / Synthesize).

Le nouveau prédicat `requires_coherence_checker(level)` renvoie `true`
ssi le niveau est l’une des trois variantes Coherent — utilisé par
l’embranchement de répartition SMT `verum_smt::coherence` pour acheminer
vers le vérificateur de cohérence opérationnelle au lieu du portefeuille
standard.

## `core/verify/coherence.vr` — surface de la bibliothèque standard {#core-verify-coherence-vr-stdlib-surface}

Le module fournit :

```verum
mount core.verify.coherence;

// Classificateur trivalent pour la correspondance α-cert ⟺ ε-cert.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn is_round_trip_id(&self) -> Bool;
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

### Variantes de `CoherenceVerdict` {#coherenceverdict-variants}

* **`Decidable`** — théorème finiment axiomatisé ; α/ε terminent tous
  deux en temps simplement exponentiel selon Diakrisis 18.T₂. C’est le
  verdict qu’attend `audit-reports/round-trip.json` du corpus pour une
  ligne « prête pour la production ».
* **`SemiDecidable { bound }`** — il existe une procédure de
  semi-décision, mais aucune borne uniforme de terminaison. Cas courant :
  l’axiomatisation du cadre couvre un cardinal inaccessible (Lurie HTT,
  Schreiber DCCT). `bound` est un texte de citation décrivant la forme
  de la procédure de semi-décision.
* **`Undecidable { reason }`** — la correspondance α-cert / ε-cert est
  indécidable en général. Cas courant : théorèmes MSFS sensibles aux
  champs classifiants où le vérificateur d’équivalence de jauge est
  co-RE.

### Accesseurs de `CoherenceCert` {#coherencecert-accessors}

Chaque accesseur emprunte le certificat. Les références vers son
articulation et sa mise en acte restent liées à cet emprunt. Un
certificat concret et un `dyn CoherenceCert` emprunté prennent tous deux
en charge la classification. Les implémentations doivent garder
`is_round_trip_id` et `verdict` pures. La première fonction de
vérification renvoie le verdict déclaré par le certificat. La
vérification de maturité exige à la fois une identité d’aller-retour et
un verdict décidable.

| Accesseur | Renvoie | Ce qu’il certifie |
|---|---|---|
| `theorem_identifier()` | `Text` | Identifiant stable du théorème certifié (utilisé par les parcours d’audit pour les renvois croisés) |
| `articulation_witness()` | `&Articulation` | Projection α-cert côté AC (cadre + citation) |
| `enactment_witness()` | `&Enactment` | Projection ε-cert côté DC (α inféré + ε) |
| `is_round_trip_id()` | `Bool` | `true` ssi `α(ε(α)) ≃ α` ET `ε(α(ε)) ≃ ε` (Diakrisis 16.T₁₀ + 108.T) |
| `verdict()` | `CoherenceVerdict` | Classification trivalente de décidabilité |

## Instance de référence concrète {#concrete-reference-instance}

`IdentityCoherenceCert` est l’instance prête à l’emploi pour le cas
d’identité trivialement cohérent — les théorèmes dont l’α-cert et
l’ε-cert sont identiques (par exemple, les théorèmes dont le ε est le
`epsilon(α)` auto-induit selon VVA §11.3, où `α(epsilon(α)) = α` est
l’aller-retour auto-induit de Diakrisis 108.T) :

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

L’instance signale toujours `is_round_trip_id() == true` et
`verdict() == Decidable` — les mises en acte auto-induites sont
finement axiomatisées selon Diakrisis 18.T₂.

## Note d’architecture — raccordement de la règle du noyau {#architectural-note-kernel-rule-docking}

Avant M4.E, les marqueurs `@verify(coherent)` correspondants dans le
corpus MSFS / Diakrisis passaient par `verum audit --coherent`, qui
rapportait `Status::Pending` pour chaque ligne — la surface d’audit a été
livrée avant le porteur de la bibliothèque standard. Après M4.E :

1. Le protocole porteur est en place.
2. Des instances concrètes peuvent être construites par le code
   utilisateur.
3. Le parcours d’audit pourra classer correctement la décidabilité dès
   que la règle du noyau atterrira.

Lorsque la règle complète du noyau de VVA-6 atterrira (dépendance de
prépublication), la fonction pure `verify_alpha_epsilon_correspondence`
deviendra un jugement revérifié par le noyau. Avant la règle, c’est la
surface de forme stdlib sur laquelle le parcours d’audit répartit ; après
la règle, elle reste la même fonction, mais avec une revérification par
le noyau à chaque site d’appel.

## `core/verify/level.vr` — `VerificationLevel` étendu {#core-verify-level-vr-extended-verificationlevel}

L’énumération `VerificationLevel` de la bibliothèque standard Verum a
été élargie de 9 à 12 variantes dans M4.E :

```verum
public type VerificationLevel is
    | Runtime          // ν = 0
    | Static           // ν = 1
    | Fast             // ν = 2
    | Formal           // ν = ω
    | Proof            // ν = ω+1
    | Thorough         // ν = ω·2
    | Reliable         // ν = ω·2+1
    | Certified        // ν = ω·2+2
    | CoherentStatic   // ν = ω·2+3  (NOUVEAU M4.E)
    | CoherentRuntime  // ν = ω·2+4  (NOUVEAU M4.E)
    | Coherent         // ν = ω·2+5  (NOUVEAU M4.E)
    | Synthesize;      // ν ≤ ω·3+1
```

Tous les blocs `match` de `level.vr` ont été complétés de manière
exhaustive (`parse_level`, `to_annotation`, `nu_omega_coeff`,
`nu_finite_offset`, `emits_certificate`). Le nouveau prédicat
`requires_coherence_checker` renvoie `true` pour les trois variantes
Coherent :

```verum
public fn requires_coherence_checker(level: VerificationLevel) -> Bool {
    match level {
        VerificationLevel.CoherentStatic  => true,
        VerificationLevel.CoherentRuntime => true,
        VerificationLevel.Coherent        => true,
        _                                 => false,
    }
}
```

`emits_certificate` a également été mis à jour — `Coherent` renvoie
désormais `true` (il émet un `CoherenceCert`) ; `CoherentStatic` /
`CoherentRuntime` renvoient `false` (verdict SMT / borné par la trace
uniquement).

## Surfaces connexes {#related-surfaces}

* **[Vérification graduelle](./gradual-verification.md)** — référence
  complète de l’échelle à 9 stratégies (désormais étendue à 12 avec les
  variantes Coherent).
* **[`verum audit --coherent`](./actic-dual)** — parcours d’audit de
  cohérence opérationnelle (le consommateur de `CoherenceCert`).
* **[Couche duale AC/OC](./actic-dual)** — porteurs `core.action.*`
  Articulation / Enactment sous-tendant le témoin bidirectionnel.
* **[Coordonnée MSFS](./msfs-coord)** — projection `(Framework, ν, τ)`
  pour les théorèmes portant des niveaux de vérification Coherent.
