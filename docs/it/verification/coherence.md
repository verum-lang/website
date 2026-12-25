---
title: "Coerenza operativa (anteprima stdlib VVA-6)"
sidebar_position: 20
description: "Documentazione di Verum: coerenza operativa (anteprima stdlib VVA-6)."
locale: "it"
canonicalId: "verification/coherence"
canonicalSha256: "26eb6cd71c3339b1"
slug: "/it/docs/verification/coherence"
---

# Coerenza operativa (anteprima stdlib VVA-6, M4.E) {#operational-coherence-vva-6-stdlib-preview-m4-e}

Il capitolo **VVA-6** della Parte B di VVA richiede una regola del kernel che decida
la corrispondenza α-cert ⟺ ε-cert (la dualità AC/OC da MSFS §10 +
Diakrisis 18.T₁ / 18.T₂ / 18.T₃). La regola completa del kernel è bloccata dal preprint
a livello di kernel; **M4.E** fornisce la superficie lato libreria standard
su cui la regola del kernel si aggancerà quando sarà disponibile.

## Scala di verifica a tre strategie {#three-strategy-verify-ladder}

Le corrispondenti strategie `@verify(...)` sono già presenti sul
lato Rust (`verum_ast::attr::VerificationMode`) e ora rispecchiate nella
libreria standard di Verum (`core/verify/level.vr::VerificationLevel`):

| Strategia | ν | Comportamento |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + asserzione simbolica ε. Tempo polinomiale; budget CI ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + monitoraggio ε a runtime. Limitato alla traccia; ≤ 5 min |
| `@verify(coherent)` | ω·2+5 | Controllo bidirezionale α/ε (stretto). Singolo-esponenziale; ≤ 30 min |

Prima di M4.E il `VerificationLevel` della libreria standard aveva soltanto le 9 strategie di base;
la tripla Coherent esisteva solo sul lato Rust, creando un
disallineamento tra stdlib e Rust. Dopo M4.E entrambi i lati concordano su 12 varianti
(Runtime / Static / Fast / Formal / Proof / Thorough / Reliable /
Certified / **CoherentStatic / CoherentRuntime / Coherent** /
Synthesize).

Il nuovo predicato `requires_coherence_checker(level)` restituisce `true`
se e solo se il livello è una delle tre varianti Coherent — utilizzato dal ramo di
instradamento SMT `verum_smt::coherence` per indirizzare al verificatore di coerenza
operativa anziché al portfolio standard.

## `core/verify/coherence.vr` — superficie della libreria standard {#core-verify-coherence-vr-stdlib-surface}

Il modulo fornisce:

```verum
mount core.verify.coherence;

// Classificatore a tre valori per la corrispondenza α-cert ⟺ ε-cert.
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

### Varianti di `CoherenceVerdict` {#coherenceverdict-variants}

* **`Decidable`** — teorema finitamente assiomatizzato; sia α sia ε terminano
  in tempo singolo-esponenziale secondo Diakrisis 18.T₂. Questo è il
  verdetto che `audit-reports/round-trip.json` del corpus si attende per una
  riga «pronta per la produzione».
* **`SemiDecidable { bound }`** — esiste una procedura di semidecisione ma
  nessun limite uniforme di terminazione. Caso comune: l'assiomatizzazione del framework
  copre un cardinale inaccessibile (Lurie HTT, Schreiber DCCT).
  `bound` è un testo di citazione che descrive la forma della procedura di
  semidecisione.
* **`Undecidable { reason }`** — la corrispondenza α-cert / ε-cert è
  indecidibile in generale. Caso comune: teoremi MSFS consapevoli dello stack
  classificante dove il verificatore di equivalenza di gauge è co-RE.

### Accessori di `CoherenceCert` {#coherencecert-accessors}

Ciascun accessorio prende in prestito il certificato. I riferimenti alla sua articolazione e
attuazione restano vincolati a quel prestito. Sia un certificato concreto sia un
`dyn CoherenceCert` preso in prestito supportano la classificazione. Le implementazioni
devono mantenere puri `is_round_trip_id` e `verdict`. La prima funzione di verifica
restituisce il verdetto dichiarato dal certificato. Il controllo di prontezza
richiede sia un'identità di andata e ritorno sia un verdetto decidibile.

| Accessorio | Restituisce | Cosa certifica |
|---|---|---|
| `theorem_identifier()` | `Text` | Identificatore stabile del teorema certificato (usato dagli attraversatori di audit per i riferimenti incrociati) |
| `articulation_witness()` | `&Articulation` | Proiezione α-cert lato AC (framework + citazione) |
| `enactment_witness()` | `&Enactment` | Proiezione ε-cert lato DC (α inferito + ε) |
| `is_round_trip_id()` | `Bool` | `true` se e solo se `α(ε(α)) ≃ α` E `ε(α(ε)) ≃ ε` (Diakrisis 16.T₁₀ + 108.T) |
| `verdict()` | `CoherenceVerdict` | Classificazione di decidibilità a tre valori |

## Istanza concreta di riferimento {#concrete-reference-instance}

`IdentityCoherenceCert` è l'istanza pronta all'uso per il caso identità banalmente
coerente — teoremi il cui α-cert e ε-cert sono
identici (ad esempio, teoremi il cui ε è l'`epsilon(α)` autoindotto
secondo VVA §11.3, dove `α(epsilon(α)) = α` è il percorso di andata e ritorno
autoindotto di Diakrisis 108.T):

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

L'istanza segnala sempre `is_round_trip_id() == true` e
`verdict() == Decidable` — le attuazioni autoindotte sono finitamente
assiomatizzate per Diakrisis 18.T₂.

## Nota architetturale — aggancio della regola del kernel {#architectural-note-kernel-rule-docking}

Prima di M4.E i corrispondenti marcatori `@verify(coherent)` nel corpus MSFS /
Diakrisis venivano instradati attraverso `verum audit --coherent`, che
segnalava `Status::Pending` per ogni riga — la superficie di audit era stata distribuita
prima del portatore nella libreria standard. Dopo M4.E:

1. Il protocollo portatore è al suo posto.
2. Le istanze concrete possono essere costruite dal codice utente.
3. L'attraversatore di audit può classificare correttamente la decidibilità quando
   arriverà la regola del kernel.

Quando la regola completa del kernel di VVA-6 sarà disponibile (dipendenza dal preprint), la
funzione pura `verify_alpha_epsilon_correspondence` diventerà un giudizio
riverificato dal kernel. Prima della regola è la superficie nella forma di libreria standard su cui
l'attraversatore di audit instrada; dopo la regola rimane la stessa
funzione ma con riverifica del kernel su ogni sito di chiamata.

## `core/verify/level.vr` — `VerificationLevel` esteso {#core-verify-level-vr-extended-verificationlevel}

L'enum `VerificationLevel` della libreria standard di Verum è stato ampliato da 9 a 12
varianti in M4.E:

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
    | CoherentStatic   // ν = ω·2+3  (NUOVO M4.E)
    | CoherentRuntime  // ν = ω·2+4  (NUOVO M4.E)
    | Coherent         // ν = ω·2+5  (NUOVO M4.E)
    | Synthesize;      // ν ≤ ω·3+1
```

Tutti i blocchi `match` in `level.vr` sono stati riesauriti (`parse_level`,
`to_annotation`, `nu_omega_coeff`, `nu_finite_offset`,
`emits_certificate`). Il nuovo predicato `requires_coherence_checker`
restituisce `true` per le tre varianti Coherent:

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

Anche `emits_certificate` è stato aggiornato — `Coherent` ora segnala `true`
(emette un `CoherenceCert`); `CoherentStatic` / `CoherentRuntime`
segnalano `false` (solo verdetto SMT / limitato alla traccia).

## Superfici correlate {#related-surfaces}

* **[Verifica graduale](./gradual-verification.md)** — riferimento completo
  della scala a 9 strategie (ora estesa a 12 con le varianti
  Coherent).
* **[`verum audit --coherent`](./actic-dual)** — attraversatore di audit per
  la coerenza operativa (il consumatore di `CoherenceCert`).
* **[Strato duale AC/OC](./actic-dual)** — i portatori `core.action.*` Articulation
  / Enactment su cui poggia il testimone bidirezionale.
* **[Coordinata MSFS](./msfs-coord)** — proiezione `(Framework, ν, τ)`
  per i teoremi con livelli di verifica Coherent.
