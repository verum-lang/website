---
sidebar_position: 32
title: verify
description: "API di verifica di prima classe per il codice utente — integra la verifica interna del compilatore nei programmi Verum come tipi ergonomici, macro e query."
status: regression-only
locale: "it"
canonicalId: "stdlib/verify"
canonicalSha256: "ba29310b6e06fe1d"
slug: "/it/docs/stdlib/verify"
---

# `core.verify` — API di integrazione della verifica {#core-verify-verification-embedding-api}

`core.verify` è il punto di ingresso rivolto all'utente per integrare
la verifica nei programmi Verum. È il complemento nella libreria standard
della pipeline di verifica interna del compilatore (dispatch SMT,
estrazione delle prove, replay del kernel, esportazione dei certificati).

## Filosofia di progettazione {#design-philosophy}

Il compilatore gestisce la pipeline di verifica; questo modulo espone
un'API snella ed ergonomica sopra di essa in modo che il codice utente possa:

1. **Invocare la verifica a livello di valore** — `assert_verified!(x > 0)`
   esegue il controllo a tempo di compilazione secondo la semantica di `@verify(proof)`.
2. **Trasportare testimoni dello stato di verifica nei tipi** — le annotazioni
   `Verified<T>` / `Proven<P>` codificano «è stato dimostrato che questo
   valore soddisfa P».
3. **Interrogare il livello o la strategia di verifica correnti** — il codice
   di libreria che deve comportarsi diversamente a livello di prova rispetto
   al livello di esecuzione può effettuare diramazioni su di esso.
4. **Associare direttive di verifica in posizione di valore** —
   `@verify(strategy)` / `@trigger(pattern)` / attributi componibili
   dal codice utente.

## Struttura {#layout}

| File | Contenuto |
|---|---|
| `mod.vr` | riesportazioni + superficie rivolta all'utente |
| `level.vr` | enumerazione `VerificationLevel` + predicati consapevoli del livello |
| `attempt.vr` | `ProofAttempt` / `VerificationOutcome` + dispatch delle policy e predicati di esito |
| `certificate.vr` | certificati di prova (`Certificate`, `SerializedCertificate`) |
| `coherence.vr` | controlli di coerenza delle implementazioni (sovrapposizione, regola degli orfani) |
| `kernel_v0/` | dichiarazioni delle regole di bootstrap e costruttori di derivazioni verificati |
| `kernel_soundness/` | registro dei metateoremi — prove di correttezza delle regole del kernel stesso |
| `codegen_soundness/` | registro dei metateoremi — prove di correttezza dei passaggi di codegen |
| `separation_soundness/` | registro dei metateoremi — correttezza della logica di separazione |
| `kernel_self_soundness/` | registro dei metateoremi — autocorrettezza del kernel |
| `proof_term_examples/` | corpus di termini di prova canonici |

## Livelli di verifica {#verification-levels}

```verum
// Dodici livelli su un'unica scala ordinale, non quattro. Non esiste `Off`:
// `Runtime` (ν = 0) è il livello minimo, ed esegue comunque controlli dinamici.
public type VerificationLevel is
    | Runtime          // ν = 0     — controllo dinamico
    | Static           // ν = 1     — analisi dataflow / CBGR / constant folding
    | Fast             // ν = 2     — SMT limitato a singolo risolutore
    | Formal           // ν = ω     — portfolio SMT completo
    | Proof            // ν = ω+1   — prova tattica + ricontrollo del kernel
    | Thorough         // ν = ω·2   — formale + obblighi di invariante
    | Reliable         // ν = ω·2+1 — approfondito + accordo tra risolutori
    | Certified        // ν = ω·2+2 — affidabile + esportazione del certificato
    | CoherentStatic   // ν = ω·2+3 — α-cert + asserzione ε simbolica
    | CoherentRuntime  // ν = ω·2+4 — α-cert + monitor ε a runtime
    | Coherent         // ν = ω·2+5 — controllo bidirezionale α/ε
    | Synthesize;      // ν ≤ ω·3+1 — ricerca inversa su 𝔐
```

`Refinement` e `Termination` non sono livelli — il controllo dei tipi di
raffinamento avviene da `Static` in su, mentre gli obblighi di
terminazione intervengono con `Thorough`.

Il livello viene impostato nello strato del manifest (`[verification].level = "proof"`).
Non esiste una funzione `current_level()` per rileggerlo dal codice utente;
ciò che `core.verify.level` offre invece è un insieme di predicati su un
valore di livello PASSATO a una libreria:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(a: VerificationLevel, b: VerificationLevel) -> Bool;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;   // l'ordinale,
public fn nu_finite_offset(level: VerificationLevel) -> Int; // come ω·c + k
public fn nu_render(level: VerificationLevel) -> Text;
```

`allows_runtime_fallback(level)` restituisce `true` per `Runtime` e
`Static`. `Fast`, `Formal`, `Proof` e tutte le altre strategie di prova
o coerenti richiedono una prova riuscita. `is_stricter_than` confronta
i ranghi ordinali; utilizzare `evaluate_attempt` per decidere che cosa
consente un particolare risultato di prova.

## Testimoni a livello di tipo {#type-level-witnesses}

### `Verified<T, P>` {#verified}

```verum
public type Verified<T, P: Predicate<T>> is { value: T };

public fn verified_value<T, P: Predicate<T>>(v: &Verified<T, P>) -> &T;
public fn try_verify<T, P: Predicate<T>>(v: T) -> Maybe<Verified<T, P>>;
```

`Verified<Int, IsPositive>` codifica «un `Int` dimostrato `> 0`». Il
testimone viene costruito tramite `try_verify`, che esegue il dispatch
al backend SMT sotto `@verify(proof)`. I programmi che consumano
argomenti `Verified<...>` possono OMETTERE i controlli ridondanti a runtime
perché il tipo testimonia la proprietà.

### `Proven<P: Proposition>` {#proven}

```verum
public type Proven<P: Proposition> is { };

public fn proof_term<P: Proposition>(p: &Proven<P>) -> ProofTerm;
public fn replay<P: Proposition>(p: &Proven<P>) -> Result<(), KernelError>;
```

`Proven<P>` è un testimone fantasma del fatto che `P` dispone di una prova.
Il termine di prova sottostante è memorizzato nella cache dei certificati;
`proof_term` lo recupera per ulteriori composizioni; `replay` lo ricontrolla
rispetto al kernel fidato senza riattraversare il risolutore SMT.

## API per i tentativi di verifica {#verification-attempt-api}

```verum
// Ciò che il DIMOSTRATORE ha trovato:
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

// Ciò che il COMPILATORE dovrebbe fare al riguardo. Non è generico, né è un
// resoconto della prova — è la decisione.
public type VerificationOutcome is
    | ElideCheck                    // dimostrato; rimuovi il controllo a runtime
    | EmitRuntimeCheck              // non dimostrato; mantieni il controllo
    | FallbackWithWarning(Text)     // non dimostrato; mantienilo, e segnalalo
    | HardFail(Text);               // non dimostrato, e il livello lo vieta

public fn evaluate_attempt(level: VerificationLevel, attempt: ProofAttempt)
    -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

Questi tipi e funzioni sono disponibili tramite `core.verify` e
`core.verify.attempt`. `ProofAttempt` registra il risultato del
dimostratore; `evaluate_attempt` associa tale risultato e il livello
fornito a un esito.

| Livello | `Proven` | `Failed(reason)` | `Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning(…)` |
| Tutte le altre strategie, incluse `Fast` e le modalità coerenti | `ElideCheck` | `HardFail(reason)` | `HardFail(…)` |

Una prova fallita conserva il motivo fornito. Una prova non tentata riceve
una diagnostica che spiega che non è avvenuto alcun tentativo da parte del
risolutore. Questa funzione di policy non invoca un risolutore né verifica
una prova; sono i chiamanti a fornire il risultato del tentativo.

## Coerenza {#coherence}

```verum
public fn check_overlap(impl_a: ImplId, impl_b: ImplId)
    -> Result<(), CoherenceError>;
public fn check_orphan(impl_id: ImplId) -> Result<(), CoherenceError>;
```

Queste funzioni rispecchiano l'applicazione della coerenza del compilatore
e sono esposte per gli strumenti (regole di lint, integrazione IDE) che
devono consultare gli stessi registri.

## Cache dei certificati {#certificate-cache}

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

I certificati sono indirizzati per contenuto tramite l'hash del loro
termine di prova e serializzati per l'archiviazione / il replay tra
macchine diverse. `load_certificate + Proven::replay` è il modo
canonico per riverificare una prova al momento del deployment senza
eseguire nuovamente il risolutore SMT.

## Stato {#status}

| File | Stato | Note |
|---|---|---|
| `mod.vr` | **non documentato** | riesportazioni — nessuna suite di conformità ancora |
| `level.vr` | **solo regressione** | predicati consapevoli del livello — [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) |
| `attempt.vr` | **non documentato** | `attempt_verify` stabile; helper di ripetizione da definire — nessuna suite di conformità ancora |
| `certificate.vr` | **non documentato** | salvataggio/caricamento completo + indirizzamento per contenuto — nessuna suite di conformità ancora |
| `coherence.vr` | **non verificato** | controllo di sovrapposizione + orfani — [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) |
| `kernel_v0/` | **non verificato** | modello di regole di bootstrap con derivazioni opache — [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) |
| `kernel_soundness/` | **non verificato** | registro dei metateoremi (tutte le prove di correttezza registrate) — [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) |
| `codegen_soundness/` | **non documentato** | registro dei metateoremi — nessuna suite di conformità ancora |
| `separation_soundness/` | **non documentato** | registro dei metateoremi — nessuna suite di conformità ancora |
| `kernel_self_soundness/` | **non documentato** | prove di autocorrettezza — nessuna suite di conformità ancora |
| `proof_term_examples/` | **non documentato** | corpus canonico — nessuna suite di conformità ancora |

## Riferimento lato compilatore {#compiler-side-reference}

`core.verify` espone tipi ergonomici + macro sopra la pipeline di
verifica del compilatore. La pipeline stessa è implementata in:

  * `crates/verum_smt/` — dispatch per la verifica formale agnostico rispetto al risolutore
  * `crates/verum_kernel/` — kernel fidato minimale per il replay delle prove
  * `crates/verum_verification/` — generazione delle VC, orchestrazione del kernel
  * `crates/verum_compiler/src/phases/verification_phase.rs` — integrazione nella pipeline

Vedere `docs/verification/` per la specifica; `core.verify` è la proiezione
visibile a runtime e dalle librerie di quella pipeline.