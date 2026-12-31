---
sidebar_position: 32
title: verify
description: Livelli di verifica graduale, dispatch delle politiche per i tentativi di prova, ispezione degli envelope dei certificati, certificati di coerenza AC/OC e inventari di solidità del kernel.
status: partial
status_detail: "I test di conformità dell'interprete superano core-tests/verify/{level, attempt, certificate, coherence}, core-tests/verify/kernel_soundness/{judgment, model, rules, theorem, theorems} e core-tests/verify/kernel_v0/{context, core_term, judgment, soundness, rules/*, lemmas/*}, coprendo tutte le dodici varianti di VerificationLevel, il dispatch delle politiche ProofAttempt, la validazione di CertificateSummary, i certificati di coerenza AC/OC, lo schema astratto di solidità del kernel e i termini, le derivazioni, le regole di tipizzazione e gli helper per i lemmi di discharge del bootstrap kernel_v0. I moduli di assiomi kernel-discharge e la parità AOT nativa sono tracciati separatamente."
locale: "it"
canonicalId: "stdlib/verify"
canonicalSha256: "02c8947f3f10c25f"
slug: "/it/docs/stdlib/verify"
---

# `core.verify` — Politiche di verifica, certificati e inventari di solidità {#core-verify-verification-policy-certificates-and-soundness-inventories}

`core.verify` è il complemento nella libreria standard dell'Anello 4
(`language-services` in `core/rings.toml`) alla pipeline di verifica gestita
dal compilatore Verum. Si divide nettamente in due superfici:

1. **Superficie di politica e certificati rivolta all'utente** — riesportata
   alla radice ombrello `core.verify.*`:
   - `core.verify.level`: la scala di verifica graduale a 12 livelli, la
     proiezione ordinale e i predicati di capability.
   - `core.verify.attempt`: dispatch delle politiche `ProofAttempt` e
     `VerificationOutcome` corrispondente alla tabella di elisione dei controlli
     del compilatore.
   - `core.verify.certificate`: ispezione in sola lettura dell'envelope
     `CertificateSummary` e validazione dello schema.
   - `core.verify.coherence`: certificati operazionali di coerenza
     α-cert ⟺ ε-cert (`CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`,
     `IdentityCoherenceCert`).
2. **Superficie metateorica e di attestazione di solidità** — importata
   esplicitamente tramite percorso qualificato affinché lo spazio dei nomi
   rivolto all'utente resti essenziale:
   - `core.verify.kernel_soundness`: inventario dello schema astratto del
     kernel a 38 regole.
   - `core.verify.kernel_v0`: modello bootstrap del Calcolo delle Costruzioni
     (CoC) e registro di audit a 10 regole.
   - `core.verify.kernel_self_soundness`: assiomi di scarico predicativo della
     torre di riflessione.
   - `core.verify.codegen_soundness`: sei assiomi di scarico per simulazione
     dei passaggi del compilatore.
   - `core.verify.separation_soundness`: assioma di scarico per l'allineamento
     superficiale della logica di separazione.

## Scegliere un modulo di verifica {#choosing-a-verification-module}

| Esigenza | Usa | Modulo |
| --- | --- | --- |
| Analizzare, confrontare e renderizzare i 12 livelli di verifica graduale (`Runtime`..`Synthesize`) | `VerificationLevel`, `parse_level`, `nu_render`, `is_stricter_than` | `core.verify.level` (riesportato in `core.verify`) |
| Valutare la politica di elisione dei controlli per un `ProofAttempt` rispetto a un livello di destinazione | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt`, `requires_runtime_check` | `core.verify.attempt` (riesportato in `core.verify`) |
| Ispezionare e validare lo schema degli envelope dei certificati di prova emessi | `CertificateSummary`, `validate_schema`, `CERTIFICATE_SCHEMA_VERSION_MAX` | `core.verify.certificate` (riesportato in `core.verify`) |
| Verificare i testimoni operazionali di coerenza α-cert ⟺ ε-cert | `CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` | `core.verify.coherence` (riesportato in `core.verify`) |
| Esaminare i registri delle regole del kernel, i termini bootstrap CoC o gli assiomi di scarico | `kernel_soundness`, `kernel_v0`, `kernel_self_soundness`, `codegen_soundness`, `separation_soundness` | Sottomoduli qualificati `core.verify.*` |
| Scrivere direttamente teoremi formali, termini di prova o combinatori logici | [`core.proof`](./proof) o [`core.logic`](./logic) | Moduli fratelli per metodi formali |

## Mappatura dei livelli su attributi e modalità CLI {#level-attribute-mapping}

| Annotazione `@verify(...)` | `core.verify.level.VerificationLevel` | `verum verify --mode` | Garanzia |
|---|---|---|---|
| `@verify(runtime)` | `Runtime` | `runtime` | Solo controlli delle asserzioni a runtime |
| `@verify(static)` | `Static` | `proof` | Scarico sintattico / dataflow rapido senza SMT pesante |
| `@verify(fast)` / `@verify(formal)` | `Fast` / `Formal` | `proof` (predefinito) | Verifica SMT standard di raffinamenti e contratti |
| `@verify(proof)` / `@verify(thorough)` | `Proof` / `Thorough` | `proof` / `thorough` | Timeout esteso, esecuzione a portfolio, terminazione e invarianti |
| `@verify(reliable)` / `@verify(certified)` | `Reliable` / `Certified` | `certified` | Obblighi convalidati in modo incrociato + certificati di prova riverificati dal kernel |
| `@verify(coherent_static)` / `@verify(coherent_runtime)` / `@verify(coherent)` | `CoherentStatic` / `CoherentRuntime` / `Coherent` | `proof` | Coerenza operazionale AC/OC (α-cert ⟺ ε-cert simbolica/a runtime/bidirezionale) |
| `@verify(synthesize)` | `Synthesize` | `proof` | Sintesi di testimoni (limite superiore modalmente ortogonale) |

:::note{title="Superficie di politica e attestazione, non un solutore a runtime"}
Il compilatore detiene la risoluzione SMT, l'estrazione delle prove, il replay
del kernel e la firma dei certificati. Le funzioni in `core.verify` operano su
valori puri di politica e metadati consegnati al codice di libreria: chiamare
`evaluate_attempt`, `validate_schema` o `verify_alpha_epsilon_correspondence`
non invoca un solutore SMT né falsifica una traccia di prova verificata dal
kernel.
:::

## Avvio rapido {#quick-start}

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

## Mappa dei moduli {#module-map}

| Sottomodulo | Riesportato in `core.verify`? | Ruolo |
|---|---|---|
| `core.verify.level` | Sì | `VerificationLevel` a 12 varianti, proiezione ordinale, parsing e predicati di capability |
| `core.verify.attempt` | Sì | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt` e predicati di esito |
| `core.verify.certificate` | Sì | `CERTIFICATE_SCHEMA_VERSION_MAX`, `CertificateSummary`, `validate_schema`, ricerca nei metadati |
| `core.verify.coherence` | Sì | Protocollo di coerenza α-cert ⟺ ε-cert, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | No (mount qualificato) | Inventario `KernelRule` a 38 regole, classificazione `LemmaStatus` e interrogazioni di censimento |
| `core.verify.kernel_v0` | No (mount qualificato) | Modello bootstrap CoC a 5 costruttori (`CoreTerm`, `Context`, `Derivation`, `DefinitionalEquality`) e `soundness_roster()` |
| `core.verify.kernel_self_soundness` | No (mount qualificato) | Assiomi `@kernel_discharge` della torre di riflessione predicativa |
| `core.verify.codegen_soundness` | No (mount qualificato) | Sei assiomi `@kernel_discharge` di simulazione dei passaggi di codegen |
| `core.verify.separation_soundness` | No (mount qualificato) | Assioma `@kernel_discharge` di allineamento della superficie `.vr` ↔ kernel per la logica di separazione |

---

## Livelli di verifica {#verification-levels}

`core.verify.level` definisce dodici strategie di scarico ordinate
rigorosamente lungo una scala di ordinali numerabili $\nu = \omega \cdot c + k$.
Non esiste un livello `Off`: `Runtime` ($\nu = 0$) è il livello minimo e mantiene
i controlli dinamici. `Refinement` e `Termination` non sono livelli separati:
i controlli di raffinamento iniziano a `Static`, mentre gli obblighi di
terminazione e invariante entrano a `Thorough`.

```verum
public type VerificationLevel is
    | Runtime          // ν = 0     — controllo dinamico
    | Static           // ν = 1     — dataflow / CBGR / constant folding
    | Fast             // ν = 2     — SMT a singolo solutore con limiti
    | Formal           // ν = ω     — portfolio SMT completo
    | Proof            // ν = ω+1   — prova tattica + ri-verifica del kernel
    | Thorough         // ν = ω·2   — formal + obblighi di invariante
    | Reliable         // ν = ω·2+1 — thorough + accordo cross-solutore
    | Certified        // ν = ω·2+2 — reliable + esportazione del certificato
    | CoherentStatic   // ν = ω·2+3 — α-cert + ε-claim simbolico
    | CoherentRuntime  // ν = ω·2+4 — α-cert + ε-monitor a runtime
    | Coherent         // ν = ω·2+5 — controllo bidirezionale α/ε
    | Synthesize;      // ν ≤ ω·3+1 — ricerca inversa nello spazio di sintesi
```

`VerificationLevel` implementa `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`
(produce la stringa di annotazione canonica) e `Debug` (produce il nome della
variante).

### Scala ordinale e matrice delle capability {#ordinal-ladder-and-capability-matrix}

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

### Funzioni di interrogazione del livello {#level-query-functions}

I livelli di verifica del progetto sono configurati in `Verum.toml` o tramite
attributi `@verify(<strategy>)` anziché letti da stato globale ambientale;
`core.verify.level` espone funzioni pure su un `VerificationLevel` fornito:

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

- `parse_level` distingue tra maiuscole e minuscole e restituisce `Maybe.None`
  per stringhe non riconosciute.
- `is_stricter_than(a, b)` confronta lessicograficamente le coppie ordinali
  `(nu_omega_coeff, nu_finite_offset)`.
- `allows_runtime_fallback` restituisce `true` solo per `Runtime` e `Static`;
  `Fast` e tutti i livelli più rigorosi richiedono una prova riuscita.

---

## Dispatch dei tentativi di prova (`core.verify.attempt`) {#proof-attempt-dispatch-core-verify-attempt}

`core.verify.attempt` rispecchia `verum_verification::level` in modo che gli
strumenti e le librerie utente possano applicare esattamente la stessa politica
di elisione dei controlli e di gestione dei fallimenti del compilatore.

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

### Tabella decisionale delle politiche {#policy-decision-table}

| `level` | `ProofAttempt.Proven` | `ProofAttempt.Failed(reason)` | `ProofAttempt.Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning("SMT not attempted (e.g. --no-smt)")` |
| Da `Fast` a `Synthesize` (incluse le strategie coerenti) | `ElideCheck` | `HardFail(reason)` | `HardFail("Proof-level obligation requires SMT; none was attempted (is the solver disabled?)")` |

- `requires_runtime_check` restituisce `true` per `EmitRuntimeCheck` e
  `FallbackWithWarning(_)`, e `false` per `ElideCheck` e `HardFail(_)`.
- `is_hard_failure` restituisce `true` solo per `HardFail(_)`.
- `is_warning` restituisce `true` solo per `FallbackWithWarning(_)`.
- Sia `ProofAttempt` sia `VerificationOutcome` implementano `PartialEq`, `Eq`,
  `Clone` e `Debug`.

---

## Riepilogo dell'envelope del certificato (`core.verify.certificate`) {#certificate-envelope-summary-core-verify-certificate}

`core.verify.certificate` espone una vista minimale orientata alla lettura
dell'envelope del certificato SMT del kernel (`verum_kernel::SmtCertificate`). La
costruzione di un certificato completo rieseguibile con i byte della traccia di
prova è riservata al kernel affinché il codice utente non possa falsificare
tracce.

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

- `validate_schema` restituisce `true` sse
  `0 <= cert.schema_version && cert.schema_version <= CERTIFICATE_SCHEMA_VERSION_MAX`
  (la versione `0` è accettata per envelope legacy pre-versionamento).
- `get_metadata` scansiona `cert.metadata` in ordine di inserimento; se una
  chiave compare più volte, prevale il primo valore corrispondente.
- `metadata_count` restituisce `cert.metadata.len()`.
- `has_metadata` verifica l'appartenenza di una chiave per riferimento senza
  consumare `cert`.
- `CertificateSummary` implementa `PartialEq`, `Eq`, `Clone` e `Debug`.
- Per l'archiviazione in bundle indirizzata per contenuto degli oggetti di
  prova negli archivi VBC, si veda
  [`core.proof.pcc`](/it/docs/stdlib/proof#proof-carrying-code-pcc-vr).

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

## Coerenza operazionale (`core.verify.coherence`) {#operational-coherence-core-verify-coherence}

`core.verify.coherence` definisce la superficie dei testimoni nella libreria
standard per la **coerenza operazionale AC/OC** — verificando la corrispondenza
tra un certificato di articolazione ($\alpha$-cert, tramite
`core.action.articulation.Articulation`) e un certificato di attuazione
($\varepsilon$-cert, tramite `core.action.enactments.Enactment`) sotto
strategie `@verify(coherent)`.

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

### Funzioni e istanza di riferimento {#functions-and-reference-instance}

| Simbolo | Firma / ruolo |
|---|---|
| `coherence_verdict_is_decidable` | `pure fn(v: CoherenceVerdict) -> Bool` — `true` solo per `CoherenceVerdict.Decidable` |
| `coherence_verdict_tag` | `pure fn(v: CoherenceVerdict) -> Text` — restituisce `"Decidable"`, `"SemiDecidable"` oppure `"Undecidable"` |
| `verify_alpha_epsilon_correspondence` | `pure fn<C: CoherenceCert>(cert: &C) -> CoherenceVerdict` — legge il verdetto di decidibilità del certificato |
| `cert_is_production_ready` | `pure fn<C: CoherenceCert>(cert: &C) -> Bool` — `true` sse `cert.is_round_trip_id()` e `coherence_verdict_is_decidable(cert.verdict())` |
| `IdentityCoherenceCert` | Implementazione concreta `@derive(Clone)` di `CoherenceCert` per teoremi banalmente coerenti i cui $\alpha$-cert ed $\varepsilon$-cert coincidono (`round_trip_witness` restituisce `Maybe.Some(RoundTripWitness.Identity)`, `verdict` restituisce `CoherenceVerdict.Decidable`) |
| `identity_coherence_cert` | `fn(theorem_identifier: Text, articulation: Articulation, enactment: Enactment) -> IdentityCoherenceCert` |

`CoherenceVerdict` implementa `PartialEq`, `Eq`, `Display` (`"decidable"`,
`"semi-decidable (<bound>)"`, `"undecidable: <reason>"`) e `Debug`.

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

## Superficie metateorica e di attestazione di solidità {#meta-theoretic-and-soundness-attestation-surface}

I cinque moduli seguenti **non** sono riesportati direttamente da `core.verify`.
Importali tramite percorso qualificato quando scrivi analizzatori di audit,
ispezioni metateoriche o corpora di prove che citano confini di scarico del
kernel.

### Inventario di solidità delle regole del kernel (`core.verify.kernel_soundness`) {#kernel-rule-soundness-inventory-core-verify-kernelsoundness}

`core.verify.kernel_soundness` rispecchia i 38 identificatori di regole
condivisi con `crates/verum_kernel/` (`KERNEL_RULE_COUNT = 38`) attraverso sette
frammenti `RuleCategory` (`CatStructural`, `CatCubical`, `CatRefinement`,
`CatQuotient`, `CatInductive`, `CatSmtAxiom`, `CatDiakrisis`).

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

#### Classificazione onesta per singola regola {#honest-per-rule-classification}

L'inventario distingue intenzionalmente classificazione astratta nello schema,
giudizi mancanti nel modello, rifiuti eseguibili e citazioni di framework
esterni:

| Classificazione | Conteggio | Regole | Significato |
|---|---:|---|---|
| `Proved` | 21 | `KVar`, `KUniv`, `KQuotElim`, `KUniverseAscent`, `KRefine`, `KEpsilonOf`, `KAlphaOf`, `KModalBigAnd`, `KModalBox`, `KModalDiamond`, `KShape`, `KFlat`, `KSharp`, `KPathTyForm`, `KPathOverForm`, `KTransp`, `KReflIntro`, `KRefineErase`, `KRefineIntro`, `KQuotForm`, `KQuotIntro` | Classificate come dimostrate nello **schema astratto delle regole**; è tuttora necessaria una prova di corrispondenza per collegare le decisioni del verificatore eseguibile al modello |
| `ModelUnavailable` | 5 | `KRefineOmega`, `KInductive`, `KPos`, `KElim`, `KFwAx` | Controlli eseguibili del kernel il cui giudizio (disuguaglianza di profondità modale, registro delle dichiarazioni, positività rigorosa, tipizzazione dei rami, ricerca autorevole di assiomi) non può essere espresso nell'esportazione astratta |
| `Unsupported` | 5 | `KHComp`, `KGlue`, `KSmt`, `KEpsMu`, `KRoundTrip` | Esplicitamente **rifiutate** dal kernel eseguibile (distinte dalle assunzioni ammesse) |
| `UnverifiedFrameworkReference` | 7 | `KPiForm`, `KLamIntro`, `KAppElim`, `KSigmaForm`, `KPairIntro`, `KFstElim`, `KSndElim` | Conservano riferimenti a monte non verificati a `mathlib4` o `zfc` instradati attraverso `core.verify.kernel_v0.lemmas.*` |
| `Admitted` | 0 | (nessuna) | Zero ammissioni esplicite nell'inventario |

#### API pubblica {#public-api}

| Modulo / riesportazione | Simboli |
|---|---|
| `core.verify.kernel_soundness.model` | `UniverseLevel` (`Concrete`, `Variable`, `Succ`, `Max`, `Prop`), `universe_is_prop`, `universe_concrete_level`, `FrameworkId`, `SmtCertificateRef`, `CoreTerm`, `CoreType`, `core_term_head`, `CORE_TERM_VARIANT_COUNT` (`31`), `CORE_TYPE_VARIANT_COUNT` (`8`) *(i campi di record/varianti sono privati)* |
| `core.verify.kernel_soundness.judgment` | `Context` (`new`, `bind`), `context_lookup`, `context_length`, `Judgment`, `SideCondition`, `Derivation`, `KernelRule`, `kernel_rule_name`, `KERNEL_RULE_COUNT` *(i campi di record/varianti sono privati)* |
| `core.verify.kernel_soundness.rules` | `RuleCategory`, `rule_category(r: KernelRule) -> RuleCategory` |
| `core.verify.kernel_soundness.theorems` | `LemmaStatus`, `lemma_status`, `lemma_is_proved`, `lemma_admit_reason`, `lemma_unsupported_reason`, `lemma_framework_reference`, `lemma_model_unavailable_reason`, `lemma_name` |
| `core.verify.kernel_soundness.theorem` | `Tuple2<A, B>`, `CorpusRow`, `corpus_row`, `corpus_rows`, `proved_rule_count`, `admitted_rule_count`, `admitted_lemma_iou_list`, `unverified_framework_rule_count`, `unsupported_rule_count`, `unsupported_lemma_list`, `model_unavailable_rule_count`, `corpus_has_only_structural_lemmas`, `corpus_admit_count` |

### Modello bootstrap CoC (`core.verify.kernel_v0`) {#bootstrap-coc-model-core-verify-kernelv0}

`core.verify.kernel_v0` definisce un linguaggio minimale a 5 costruttori di
termini del Calcolo delle Costruzioni in notazione de Bruijn e un modello di
derivazione a 10 regole. Si noti che i file ombrello `mod.vr` sotto
`kernel_v0`, `kernel_v0/lemmas`, `kernel_self_soundness`,
`codegen_soundness` e `separation_soundness` non riesportano pubblicamente i
rispettivi sottomoduli; importa direttamente i sottomoduli foglia (ad esempio
`core.verify.kernel_v0.soundness.soundness_roster`). I campi di
`RuleSoundnessRecord` e `LemmaStatus` in `kernel_v0.soundness` sono pubblici per
l'ispezione di audit, mentre i campi di livello inferiore di termini, contesti e
derivazioni restano privati al modulo (usa i costruttori e gli accessor
forniti):

- **`CoreTerm`** (`core.verify.kernel_v0.core_term`): `Var`, `Universe`, `Pi`,
  `Lam`, `App`, con i costruttori `variable`, `universe`, `type_universe`,
  `product`, `abstraction`, `application`, oltre a `same_term`, `substitute`,
  `is_strictly_positive` e `occurs_in`.
- **`Context` e `Judgment`** (`core.verify.kernel_v0.{context, judgment}`):
  stack dei tipi in notazione de Bruijn (`empty`, `depth`, `extend_context`,
  `lookup`, `lookup_shifted`), `ForwardAxiomWitness` e giudizio di tipizzazione
  `Judgment`.
- **`Derivation` e `DefinitionalEquality`**: `Derivation` a 10 casi (`Var`,
  `Univ`, `FwAx`, `Pos`, `PiForm`, `LamIntro`, `AppElim`, `BetaConv`,
  `EtaConv`, `Sub`), `DefinitionalEquality` (`Refl`, `Beta`, `Eta`, `Trans`,
  con i costruttori `reflexivity`, `beta_step`, `eta_step`, `then_step`),
  `term_of`, `type_of` e i costruttori delle regole sotto
  `core.verify.kernel_v0.rules.*`.
- **Registro di audit (`core.verify.kernel_v0.soundness.soundness_roster()`)**:
  restituisce 10 voci `RuleSoundnessRecord` con
  `LemmaStatus.{Proved, Admitted, DischargedByFramework}` — 4 regole
  (`T-Var`, `T-Univ`, `T-FwAx`, `T-Pos`) sono marcate `Proved`, e 6 regole
  (`T-Pi-Form`, `T-Lam-Intro`, `T-App-Elim`, `T-Beta`, `T-Eta`, `T-Sub`) puntano
  a cinque dichiarazioni di lemmi `@framework` nei file foglia sotto
  `core.verify.kernel_v0.lemmas.*` (`subst_preserves_typing`,
  `cartesian_closure_for_pi`, `church_rosser_confluence`,
  `function_extensionality`, `cumulative_universe_inclusion`).

:::warning{title="Modello bootstrap rispetto al kernel nativo di produzione"}
`core.verify.kernel_v0` è un modello bootstrap lato Verum ed è **distinto dal
verificatore nativo di produzione** in `crates/verum_kernel/`. Le cinque
dichiarazioni in `core.verify.kernel_v0.lemmas/` sono assiomi `@framework` che
citano letteratura esterna (`mathlib4` / `zfc`), non prove Verum autonome
verificate meccanicamente. Non trattare `kernel_v0` come una prova
indipendente di solidità del verificatore eseguibile.
:::

### Moduli di attestazione di solidità (assiomi `@kernel_discharge`) {#soundness-attestation-modules-kerneldischarge-axioms}

Tre sottomoduli specializzati dichiarano assiomi `@kernel_discharge(...)`
abbinati a citazioni `@framework(...)` in modo che i corpora di prove e i
sottocomandi di audit possano fare riferimento esplicito ai confini metateorici
e del compilatore:

| Modulo | Assiomi `@kernel_discharge` dichiarati | Ambito e nota di fiducia |
|---|---|---|
| `core.verify.kernel_self_soundness` (`predicative_reflection`) | `kernel_reflection_tower_base`, `kernel_reflection_tower_stable`, `kernel_reflection_tower_omega_bounded`, `kernel_reflection_tower_absolute_boundary` | Registra il confine metateorico della torre di riflessione sotto `ZFC + 2-inacc` (riconoscendo esplicitamente l'incompletezza di Gödel anziché rivendicare l'autoconsistenza interna) |
| `core.verify.codegen_soundness` | `kernel_vbc_lowering_preserves_semantics`, `kernel_ssa_construction_preserves_semantics`, `kernel_register_allocation_preserves_semantics`, `kernel_linear_scan_regalloc_preserves_semantics`, `kernel_llvm_emission_preserves_semantics`, `kernel_machine_code_emission_preserves_semantics` | Rispecchia i sei passaggi del compilatore tracciati da `verum audit --codegen-attestation`; attualmente ammessi con citazioni di diagrammi di simulazione pubblicati anziché prove di simulazione meccanizzate in Verum |
| `core.verify.separation_soundness` | `kernel_separation_logic_alignment_is_sound` | Attesta l'allineamento strutturale tra `core.logic.separation` (`HeapPredicate`, `HoareTriple`, `Capability`) e `crates/verum_kernel/` |

---

## Stato di conformità {#conformance-status}

| Sottomodulo | Stato | Suite di conformità e note |
|---|---|---|
| `core.verify` (`mod.vr`) | **partial** | Riesportazioni ombrello dei sottomoduli verificati di politica e certificati |
| `core.verify.level` | **partial** | [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) — 12 livelli, parsing, proiezioni ordinali, predicati di capability |
| `core.verify.attempt` | **partial** | [core-tests/verify/attempt](https://github.com/verum-lang/verum/tree/main/core-tests/verify/attempt) — dispatch delle politiche (`evaluate_attempt`), predicati di esito e `Clone`/`Eq`/`Debug` |
| `core.verify.certificate` | **partial** | [core-tests/verify/certificate](https://github.com/verum-lang/verum/tree/main/core-tests/verify/certificate) — `CertificateSummary`, `validate_schema`, ricerca nei metadati, `has_metadata` e `Clone`/`Eq`/`Debug` |
| `core.verify.coherence` | **partial** | [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) — protocollo di coerenza α/ε e `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | **partial** | [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) — schema astratto dei giudizi, livelli del modello di universi, categorie di regole, inventario del corpus di teoremi e classificazione `LemmaStatus` (`judgment`, `model`, `rules`, `theorem`, `theorems`) |
| `core.verify.kernel_v0` | **partial** | [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) — sintassi/sostituzione di `CoreTerm`, `Context` di de Bruijn, `Derivation`/`DefinitionalEquality`, regole di tipizzazione eseguibili (`k_var`, `k_univ`, `k_pi_form`, `k_lam_intro`, `k_app_elim`, `k_beta`, `k_eta`, `k_sub`, `k_pos`), helper per i lemmi di discharge (`beta`, `cartesian`, `eta`, `sub`, `subst`) e il registro `soundness_roster()` a 10 regole |
| `core.verify.kernel_self_soundness` | **undocumented** | Assiomi `@kernel_discharge` della torre di riflessione |
| `core.verify.codegen_soundness` | **undocumented** | Assiomi `@kernel_discharge` di simulazione dei passaggi di codegen |
| `core.verify.separation_soundness` | **undocumented** | Assioma `@kernel_discharge` di allineamento della logica di separazione |

## Implementazione lato compilatore {#compiler-side-implementation}

La pipeline di verifica del compilatore che sostiene queste dichiarazioni risiede in:

- `crates/verum_smt/` — dispatch della verifica formale indipendente dal solutore
- `crates/verum_kernel/` — verificatore di prove fidato e verifica dei certificati
- `crates/verum_verification/` — generazione delle condizioni di verifica e proiezione dei livelli
- `crates/verum_compiler/src/phases/verification_phase.rs` — integrazione nella pipeline del compilatore

## Vedi anche {#see-also}

- **[Verifica → verifica graduale](/it/docs/verification/gradual-verification)** — come gli attributi `@verify(...)` guidano la compilazione.
- **[Verifica → coerenza](/it/docs/verification/coherence)** — semantica operazionale di coerenza α/ε.
- **[Verifica → kernel fidato](/it/docs/verification/trusted-kernel)** — architettura del verificatore di prove nativo.
- **[Verifica → kernel v0](/it/docs/verification/kernel-v0)** — specifica bootstrap del CoC.
- **[Verifica → attestazione codegen](/it/docs/verification/codegen-attestation)** — attestazione di simulazione dei passaggi del compilatore.
- **[Verifica → torre di riflessione](/it/docs/verification/reflection-tower)** — confine di riflessione predicativa.
- **[Stdlib → proof](/it/docs/stdlib/proof)** — bundle di prove, riflessione dei raffinamenti, contratti, tattiche e ponti verso il kernel.
- **[Stdlib → logic](/it/docs/stdlib/logic)** — algebre di logica modale di Kripke, lineare e di separazione.
