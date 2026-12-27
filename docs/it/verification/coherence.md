---
title: "Coerenza operativa (superficie stdlib VVA-6)"
sidebar_position: 20
description: "Portatori nella libreria standard, verdetti di decidibilità a tre valori e livelli di verifica per la coerenza operativa tra alpha-cert ed epsilon-cert."
locale: "it"
canonicalId: "verification/coherence"
canonicalSha256: "7f0b2d102a49e4b1"
slug: "/it/docs/verification/coherence"
---

# Coerenza operativa (superficie stdlib VVA-6) {#operational-coherence-vva-6-stdlib-surface}

Il capitolo **VVA-6** della Parte B di VVA specifica una disciplina di coerenza
operativa che mette in relazione gli α-certificati e gli ε-certificati (la dualità
AC/OC da MSFS §10 e Diakrisis 18.T₁, 18.T₂, 18.T₃). Mentre la regola decisionale
completa a livello di kernel è ancora in sospeso, la libreria standard fornisce il
protocollo portatore tipizzato, la rappresentazione del testimone di andata e ritorno,
il verdetto di decidibilità a tre valori e la superficie dei livelli di verifica
consumati sia dal codice utente sia dall'attraversatore di audit.

## Avvio rapido {#quick-start}

Dimostra una postcondizione multiclausola (`result >= a`, `result >= b`,
`result >= 0`) sotto `@verify(formal)` affinché lo stesso contratto si risolva
in modo coerente tra le strategie di verifica:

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

## Strategie coerenti sulla scala di verifica {#coherent-strategies-on-the-verification-ladder}

Le tre strategie di coerenza operativa sono condivise tra l'AST
del compilatore (`verum_ast::attr::VerificationMode`) e nella libreria standard
(`core.verify.level.VerificationLevel`):

| Strategia | ν | Comportamento |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + asserzione simbolica ε. Tempo polinomiale; budget CI ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + monitoraggio ε a runtime. Limitato alla traccia; ≤ 5 min |
| `@verify(coherent)` | ω·2+5 | Controllo bidirezionale α/ε (stretto). Singolo-esponenziale; ≤ 30 min |

`core.verify.level.VerificationLevel` espone 12 varianti (`Runtime`, `Static`,
`Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`,
`CoherentStatic`, `CoherentRuntime`, `Coherent`, `Synthesize`), mentre l'AST
del compilatore `verum_ast::attr::VerificationMode` definisce 13 varianti (le
stesse 12 più `ComplexityTyped` per `@verify(complexity_typed)`).

Il predicato `requires_coherence_checker(level)` restituisce `true` se e solo se `level`
è una delle tre varianti Coherent, consentendo al dispatch della verifica
(`verum_smt::coherence`) di instradare le obbligazioni di coerenza operativa
separatamente dal portfolio SMT standard.

## `core/verify/coherence.vr` — superficie della libreria standard {#core-verify-coherence-vr-stdlib-surface}

Il modulo `core.verify.coherence` esporta il testimone di andata e ritorno,
il classificatore dei verdetti, il protocollo portatore bidirezionale, le proiezioni
ausiliarie e l'istanza di riferimento dell'identità:

```verum
mount core.verify.coherence;

// Constructive witness for the Diakrisis 108.T round-trip identity
// α → ε(α) → α(ε(α)) ≃ α and dual ε → α(ε) → ε(α(ε)) ≃ ε.
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

// Three-valued classifier for α-cert ⟺ ε-cert correspondence.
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

`CoherenceVerdict` implementa inoltre `PartialEq`, `Eq`, `Display` e `Debug`.

### Varianti di `RoundTripWitness` {#roundtripwitness-variants}

* **`RoundTripWitness.Identity`** — testimone costruttivo banale dell'identità
  quando α-cert ed ε-cert coincidono per costruzione (ad esempio, attuazioni
  `epsilon(α)` autoindotte).
* **`RoundTripWitness.Explicit { alpha_tag, epsilon_tag }`** — testimone esplicito
  che trasporta i tag accoppiati di articolazione e attuazione che stabiliscono
  l'equivalenza di andata e ritorno.

### Varianti di `CoherenceVerdict` {#coherenceverdict-variants}

* **`CoherenceVerdict.Decidable`** — teorema finitamente assiomatizzato; sia α sia ε
  terminano in tempo singolo-esponenziale secondo Diakrisis 18.T₂. Questo è il
  verdetto atteso per una riga di coerenza pronta per la produzione.
* **`CoherenceVerdict.SemiDecidable { bound }`** — esiste una procedura di
  semidecisione senza un limite uniforme di terminazione (ad esempio,
  assiomatizzazioni del framework che coprono un cardinale inaccessibile come Lurie HTT
  o Schreiber DCCT). `bound` trasporta un testo di citazione che descrive la forma
  della procedura di semidecisione.
* **`CoherenceVerdict.Undecidable { reason }`** — la corrispondenza α-cert / ε-cert
  è indecidibile in generale (ad esempio, teoremi MSFS consapevoli dello stack
  classificante dove il verificatore di equivalenza di gauge è co-RE).

`coherence_verdict_is_decidable` restituisce `true` soltanto per
`CoherenceVerdict.Decidable`. `coherence_verdict_tag` restituisce `"Decidable"`,
`"SemiDecidable"` oppure `"Undecidable"` per l'output strutturato di audit.

### Accessori di `CoherenceCert` {#coherencecert-accessors}

Ciascun accessorio prende in prestito il certificato; i riferimenti alla sua articolazione e
attuazione restano vincolati a quel prestito. Sia i certificati concreti sia i valori
`dyn CoherenceCert` presi in prestito supportano la classificazione. Le implementazioni
devono mantenere puri `round_trip_witness`, `is_round_trip_id` e `verdict`.

`verify_alpha_epsilon_correspondence` restituisce il verdetto dichiarato dal
certificato, mentre `cert_is_production_ready` richiede sia un testimone di andata e
ritorno presente (`is_round_trip_id()`) sia un verdetto `CoherenceVerdict.Decidable`.

| Accessorio | Restituisce | Cosa certifica |
|---|---|---|
| `theorem_identifier()` | `Text` | Identificatore stabile del teorema certificato (usato dagli attraversatori di audit per i riferimenti incrociati) |
| `articulation_witness()` | `&Articulation` | Proiezione α-cert lato AC (framework + citazione) |
| `enactment_witness()` | `&Enactment` | Proiezione ε-cert lato DC (α inferito + ε) |
| `round_trip_witness()` | `Maybe<RoundTripWitness>` | Testimone costruttivo per `α(ε(α)) ≃ α` e `ε(α(ε)) ≃ ε`; `Maybe.None` quando non è stabilito alcun testimone di andata e ritorno |
| `is_round_trip_id()` | `Bool` | Interrogazione derivata: `true` se e solo se `round_trip_witness()` è `Maybe.Some(_)` |
| `verdict()` | `CoherenceVerdict` | Classificazione di decidibilità a tre valori |

## Istanza concreta di riferimento {#concrete-reference-instance}

`IdentityCoherenceCert` è l'istanza pronta all'uso per il caso identità banalmente
coerente — teoremi il cui α-cert ed ε-cert coincidono (ad esempio,
teoremi il cui ε è l'`epsilon(α)` autoindotto
secondo VVA §11.3, dove `α(epsilon(α)) = α` è il percorso di andata e ritorno
autoindotto di Diakrisis 108.T):

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

`IdentityCoherenceCert` restituisce `Maybe.Some(RoundTripWitness.Identity)` da
`round_trip_witness()`, `true` da `is_round_trip_id()` e
`CoherenceVerdict.Decidable` da `verdict()`.

## Attraversatore di audit e confine della regola del kernel {#audit-walker-and-kernel-rule-boundary}

`verum audit --coherent` (e `--format json`) esamina le dichiarazioni del progetto
alla ricerca delle annotazioni `@verify(coherent)`, `@verify(coherent_static)` e
`@verify(coherent_runtime)`. Finché la regola di corrispondenza bidirezionale a
livello di kernel rimane in sospeso, l'attraversatore di audit elenca ogni
dichiarazione corrispondente con `"status": "Pending"`:

```bash
verum audit --coherent
verum audit --coherent --format json
```

Il codice utente può già costruire istanze concrete di `CoherenceCert` tramite
`core.verify.coherence`, e `verify_alpha_epsilon_correspondence` fornisce la firma
stabile nei siti di chiamata a cui si aggancia il controllo di corrispondenza
riverificato dal kernel.

## `core/verify/level.vr` — `VerificationLevel` {#core-verify-level-vr-verificationlevel}

`core.verify.level.VerificationLevel` espone tutte e 12 le strategie di verifica
in ordine monotonico sugli ordinali ν:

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

Tutti gli helper di proiezione in `core/verify/level.vr` (`parse_level`,
`to_annotation`, `nu_omega_coeff`, `nu_finite_offset`, `nu_render`,
`requires_smt`, `allows_runtime_fallback`, `emits_certificate`,
`requires_coherence_checker` e `is_stricter_than`) gestiscono tutte e 12 le varianti:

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

In `emits_certificate`:

* `VerificationLevel.Coherent` restituisce `true` (emette un testimone
  bidirezionale `CoherenceCert`).
* `VerificationLevel.CoherentStatic` e `VerificationLevel.CoherentRuntime`
  restituiscono `false` (solo verdetto SMT simbolico o monitoraggio a runtime
  limitato alla traccia).

## Superfici correlate {#related-surfaces}

* **[Verifica graduale](./gradual-verification.md)** — scala completa
  delle strategie di verifica incluse le varianti Coherent.
* **[Protocollo di audit](../architecture-types/audit-protocol.md)** — catalogo dei
  gate di `verum audit`, incluso `verum audit --coherent`.
* **[Strato duale AC/OC](./actic-dual.md)** — i portatori `core.action.*` Articulation
  / Enactment su cui poggia il testimone bidirezionale.
* **[Coordinata MSFS](./msfs-coord.md)** — proiezione `(Framework, ν, τ)`
  per i teoremi con livelli di verifica Coherent.
