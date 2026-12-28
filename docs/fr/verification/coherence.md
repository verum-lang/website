---
title: Cohérence opérationnelle (surface stdlib VVA-6)
sidebar_position: 20
description: "Porteurs de la bibliothèque standard, verdicts de décidabilité trivalents et niveaux de vérification pour la cohérence opérationnelle alpha-cert / epsilon-cert."
locale: "fr"
canonicalId: "verification/coherence"
canonicalSha256: "907b665d379d99b5"
slug: "/fr/docs/verification/coherence"
---

# Cohérence opérationnelle (surface stdlib VVA-6) {#operational-coherence-vva-6-stdlib-surface}

Le chapitre **VVA-6** de la partie B de VVA spécifie une discipline de
cohérence opérationnelle reliant les α-certificats et les ε-certificats
(la dualité AC/OC issue de MSFS §10 et Diakrisis 18.T₁ / 18.T₂ / 18.T₃).
Tant que la règle de décision complète au niveau du noyau reste en
attente, la bibliothèque standard fournit le protocole porteur typé, la
représentation du témoin d’aller-retour, le verdict de décidabilité
trivalent et la surface des niveaux de vérification consommés aussi bien
par le code utilisateur que par le parcours d’audit.

## Démarrage rapide {#quick-start}

Prouvez une postcondition à clauses multiples (`result >= a`, `result >= b`,
`result >= 0`) sous `@verify(formal)` afin que le même contrat soit déchargé de
manière cohérente à travers les différentes stratégies de vérification :

```verum
@verify(formal)
fn max_non_neg(a: Int, b: Int) -> Int
    where ensures result >= a,
          ensures result >= b,
          ensures result >= 0
{
    let m = if a >= b { a } else { b };
    if m < 0 { 0 } else { m }
}

fn main() {
    assert_eq(max_non_neg(-5, -2), 0);
    assert_eq(max_non_neg(3, 9), 9);
    print(f"coherence ok: {max_non_neg(3, 9)}");
}
```

## Stratégies cohérentes sur l’échelle de vérification {#coherent-strategies-on-the-verification-ladder}

Les trois stratégies de cohérence opérationnelle sont partagées entre
l’AST du compilateur (`verum_ast::attr::VerificationMode`)
et dans la bibliothèque standard (`core.verify.level.VerificationLevel`) :

| Stratégie | ν | Comportement |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + assertion ε symbolique. Temps polynomial ; budget CI ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + moniteur ε à l’exécution. Borné par la trace ; ≤ 5 min |
| `@verify(coherent)` | ω·2+5 | Vérification bidirectionnelle α/ε (stricte). Simple exponentielle ; ≤ 30 min |

`core.verify.level.VerificationLevel` expose 12 variantes (`Runtime`, `Static`,
`Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`,
`CoherentStatic`, `CoherentRuntime`, `Coherent`, `Synthesize`), tandis que
l’AST du compilateur `verum_ast::attr::VerificationMode` définit 14 variantes
(les mêmes 12 plus `ComplexityTyped` pour `@verify(complexity_typed)` et
`Assume` pour `@verify(assume)`).

Le prédicat `requires_coherence_checker(level)` renvoie `true` ssi
`level` est l’une des trois variantes Coherent, permettant à la
répartition de vérification de distinguer les obligations de cohérence
opérationnelle du portefeuille SMT standard.

## `core/verify/coherence.vr` — surface de la bibliothèque standard {#core-verify-coherence-vr-stdlib-surface}

Le module `core.verify.coherence` exporte le témoin d’aller-retour, le
classificateur de verdict, le protocole porteur bidirectionnel, les
projections auxiliaires et l’instance de référence d’identité :

```verum
mount core.verify.coherence;

// Témoin constructif de l’identité d’aller-retour Diakrisis 108.T
// α → ε(α) → α(ε(α)) ≃ α et dual ε → α(ε) → ε(α(ε)) ≃ ε.
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

// Classificateur trivalent pour la correspondance α-cert ⟺ ε-cert.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public pure fn coherence_verdict_is_decidable(v: CoherenceVerdict) -> Bool;
public pure fn coherence_verdict_tag(v: CoherenceVerdict) -> Text;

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

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

`CoherenceVerdict` implémente également `PartialEq`, `Eq`, `Display` et
`Debug`.

### Variantes de `RoundTripWitness` {#roundtripwitness-variants}

* **`RoundTripWitness.Identity`** — témoin d’identité constructif
  trivial lorsque l’α-cert et l’ε-cert coïncident par construction (par
  exemple, les mises en acte auto-induites `epsilon(α)`).
* **`RoundTripWitness.Explicit { alpha_tag, epsilon_tag }`** — témoin
  explicite portant la paire d’étiquettes d’articulation et de mise en
  acte établissant l’équivalence d’aller-retour.

### Variantes de `CoherenceVerdict` {#coherenceverdict-variants}

* **`CoherenceVerdict.Decidable`** — théorème finiment axiomatisé ; α/ε
  terminent tous deux en temps simplement exponentiel selon Diakrisis
  18.T₂. C’est le verdict attendu pour une ligne de cohérence prête
  pour la production.
* **`CoherenceVerdict.SemiDecidable { bound }`** — une procédure de
  semi-décision existe sans borne uniforme de terminaison (par exemple,
  des axiomatisations de cadre couvrant un cardinal inaccessible comme
  Lurie HTT ou Schreiber DCCT). `bound` porte un texte de citation
  décrivant la forme de la procédure de semi-décision.
* **`CoherenceVerdict.Undecidable { reason }`** — la correspondance
  α-cert / ε-cert est indécidable en général (par exemple, les
  théorèmes MSFS sensibles aux champs classifiants où la vérification
  d’équivalence de jauge est co-RE).

`coherence_verdict_is_decidable` renvoie `true` uniquement pour
`CoherenceVerdict.Decidable`. `coherence_verdict_tag` produit
`"Decidable"`, `"SemiDecidable"` ou `"Undecidable"` pour la sortie
d’audit structurée.

### Accesseurs de `CoherenceCert` {#coherencecert-accessors}

Chaque accesseur emprunte le certificat ; les références vers son
articulation et sa mise en acte restent liées à cet emprunt. Les
certificats concrets comme les valeurs empruntées `dyn CoherenceCert`
prennent tous deux en charge la classification. Les implémentations
doivent garder `round_trip_witness`, `is_round_trip_id` et `verdict`
pures.

`verify_alpha_epsilon_correspondence` renvoie le verdict déclaré par le
certificat, et `cert_is_production_ready` exige à la fois la présence
d’un témoin d’aller-retour (`is_round_trip_id()`) et un verdict
`CoherenceVerdict.Decidable`.

| Accesseur | Renvoie | Ce qu’il certifie |
|---|---|---|
| `theorem_identifier()` | `Text` | Identifiant stable du théorème certifié (utilisé par les parcours d’audit pour les renvois croisés) |
| `articulation_witness()` | `&Articulation` | Projection α-cert côté AC (cadre + citation) |
| `enactment_witness()` | `&Enactment` | Projection ε-cert côté DC (α inféré + ε) |
| `round_trip_witness()` | `Maybe<RoundTripWitness>` | Témoin constructif de `α(ε(α)) ≃ α` et `ε(α(ε)) ≃ ε` ; `Maybe.None` lorsqu’aucun témoin d’aller-retour n’est établi |
| `is_round_trip_id()` | `Bool` | Requête dérivée : `true` ssi `round_trip_witness()` vaut `Maybe.Some(_)` |
| `verdict()` | `CoherenceVerdict` | Classification trivalente de décidabilité |

## Instance de référence concrète {#concrete-reference-instance}

`IdentityCoherenceCert` est l’instance prête à l’emploi pour le cas
d’identité trivialement cohérent — les théorèmes dont l’α-cert et
l’ε-cert coïncident (par exemple, les théorèmes dont le ε est le
`epsilon(α)` auto-induit selon VVA §11.3, où `α(epsilon(α)) = α` est
l’aller-retour auto-induit de Diakrisis 108.T) :

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

`IdentityCoherenceCert` renvoie `Maybe.Some(RoundTripWitness.Identity)`
depuis `round_trip_witness()`, `true` depuis `is_round_trip_id()` et
`CoherenceVerdict.Decidable` depuis `verdict()`.

## Parcours d’audit et frontière de règle du noyau {#audit-walker-and-kernel-rule-boundary}

`verum audit --coherent` (et `--format json`) analyse les déclarations du
projet à la recherche d’annotations `@verify(coherent)`,
`@verify(coherent_static)` et `@verify(coherent_runtime)`. Tant que la
règle de correspondance bidirectionnelle au niveau du noyau reste en
attente, le parcours d’audit liste chaque déclaration correspondante avec
`"status": "Pending"` :

```bash
verum audit --coherent
verum audit --coherent --format json
```

Le code utilisateur peut déjà construire des instances concrètes de
`CoherenceCert` via `core.verify.coherence`, et
`verify_alpha_epsilon_correspondence` fournit la signature de site
d’appel stable sur laquelle viendra se raccorder la vérification de
correspondance revérifiée par le noyau.

## `core/verify/level.vr` — `VerificationLevel` {#core-verify-level-vr-verificationlevel}

`core.verify.level.VerificationLevel` expose les 12 stratégies de
vérification dans l’ordre monotone des ordinaux ν :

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
    | CoherentStatic   // ν = ω·2+3
    | CoherentRuntime  // ν = ω·2+4
    | Coherent         // ν = ω·2+5
    | Synthesize;      // ν ≤ ω·3+1
```

Toutes les fonctions de projection dans `core/verify/level.vr`
(`parse_level`, `to_annotation`, `nu_omega_coeff`, `nu_finite_offset`,
`nu_render`, `requires_smt`, `allows_runtime_fallback`,
`emits_certificate`, `requires_coherence_checker` et `is_stricter_than`)
prennent en charge l’ensemble des 12 variantes :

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

Dans `emits_certificate` :

* `VerificationLevel.Coherent` renvoie `true` (émet un témoin
  bidirectionnel `CoherenceCert`).
* `VerificationLevel.CoherentStatic` et
  `VerificationLevel.CoherentRuntime` renvoient `false` (verdict SMT
  symbolique ou surveillance à l’exécution bornée par la trace uniquement).

## Surfaces connexes {#related-surfaces}

* **[Vérification graduelle](./gradual-verification.md)** — échelle
  complète des stratégies de vérification incluant les variantes Coherent.
* **[Protocole d’audit](../architecture-types/audit-protocol.md)** —
  catalogue des portes `verum audit` incluant `verum audit --coherent`.
* **[Couche duale AC/OC](./actic-dual.md)** — porteurs `core.action.*`
  Articulation / Enactment sous-tendant le témoin bidirectionnel.
* **[Coordonnée MSFS](./msfs-coord.md)** — projection `(Framework, ν, τ)`
  pour les théorèmes portant des niveaux de vérification Coherent.
