---
sidebar_position: 1
title: "Catalogo degli anti-pattern — panoramica"
description: "Quarantasei difetti architetturali canonici rilevati da ATS-V in cinque fasce: core, ontologia, MTAC, igiene di articolazione CVE e onestà delle prove."
slug: "/it/docs/architecture-types/anti-patterns"
locale: "it"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "99c69018e900d95e"
---

# Catalogo degli anti-pattern — panoramica {#anti-pattern-catalog-overview}

L'Architectural Type System for Verum (ATS-V) mantiene un **catalogo
canonico di 46 difetti architetturali**, ciascuno registrato come predicato
verificato in `crates/verum_kernel/src/arch_anti_pattern.rs` e rispecchiato in
`core/architecture/anti_patterns.vr`. Questa pagina indicizza il catalogo,
documenta la fascia di onestà delle prove (`AP-041` .. `AP-046`) e rimanda alle
pagine di riferimento specifiche per ciascuna fascia.

L'enumerazione chiusa `AntiPatternCode` è l'unica fonte di verità; la
documentazione segue direttamente il catalogo. Il catalogo è *enumerabile*
tramite `verum audit --arch-discharges` ed è *append-only*: le versioni future
possono aggiungere nuovi codici in coda, mentre i codici esistenti non
vengono mai rinumerati né riutilizzati.

## Diagnosticare e risolvere una violazione `AP-001` {#diagnose-and-fix-ap-001}

Supponiamo che `src/fetcher.vr` apra una connessione TCP in uscita senza dichiarare `Capability.Network` nella lista `requires` del proprio `@arch_module`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    requires:   [],
)
module app.fetcher;
```

1. **Controlla il modulo:** esegui `verum arch query --at src/fetcher.vr --json` per confrontare la superficie di capability inferita dal corpo rispetto al vincolo `@arch_module(...)` fissato dall'autore, oppure esegui `verum check` / `verum build` (`phase_ats_v`) per emettere diagnostiche `ATS-V-AP-NNN` in fase di compilazione (`verum arch check src/fetcher.vr` verifica soltanto la coerenza degli attributi `@arch_module(...)`, senza inferenza delle capability del corpo).
2. **Leggi la diagnostica:** ATS-V segnala **`AP-001` (`CapabilityEscalation`)** perché il corpo inferito usa `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`, che è assente da `requires`.
3. **Risolvi in uno di due modi:**
   - **Autorizza la capability** aggiungendo `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` a `requires: [...]` (e `BoundaryInvariant.AuthenticatedFirst` a `preserves: [...]` se si attraversa un confine di rete, evitando `AP-014`).
   - **Rimuovi la chiamata indesiderata** (ad esempio iniettando un contesto mock in sola lettura nei test) in modo che il corpo corrisponda a `requires: []`.
4. **Riesegui** `verum arch query --at src/fetcher.vr --json` e `verum check` (oltre a `verum audit --arch-discharges` per l'auto-verifica del catalogo e degli intrinseci) per confermare l'assenza di violazioni.

## 1. Le cinque fasce {#1-the-four-bands}

I 46 pattern si ripartiscono in cinque fasce corrispondenti a
`verum_kernel::arch_anti_pattern::AntiPatternBand`:

| Fascia | Intervallo | Ambito | Pagina |
|---|---|---|---|
| **Nucleo capability / composizione** (`Core`) | AP-001 .. AP-010 | Disciplina delle capability, algebra di composizione, ordinamento del ciclo di vita, deriva di fondazione, commistione di registri, attraversamento di transazioni / risorse, completezza della chiusura CVE | [classical](./classical.md) |
| **Ontologia di confine / ciclo di vita / capability** (`Base`) | AP-011 .. AP-026 | Ammissibilità dello strato, invarianti di confine, dichiarazioni di messaggi, autenticazione, disciplina `@deterministic`, varianti di capability lineari / affini / rilevanti, contratti di persistenza e vincoli temporali, ciclo di vita transitivo, deriva tra dichiarazione e corpo, allineamento fondazione-contenuto | [ontology](./articulation.md) |
| **Calcolo architetturale modale-temporale** (`Mtac`) | AP-027 .. AP-032 | Stabilità temporale, fragilità controfattuale, aggiunzioni di refactoring, unicità per proprietà universale, soddisfacibilità dei trigger evolutivi, invarianza dei funtori osservatori di Yoneda | [mtac](./mtac.md) |
| **Igiene di articolazione CVE** (`CveAh`) | AP-033 .. AP-040 | Rende operative le primitive [CVE-architecture](../cve/overview.md): uso di citazioni ritrattate, ipotesi senza piano di maturazione, interpretazione in corpus maturo, impersonazione dell'osservatore, audit senza limiti, substrato implicito, sovraestensione dell'ancoraggio, autoreferenzialità senza operatore+punto fisso | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |
| **Onestà delle prove e anti-reward-hacking** (`ProofHonesty`) | AP-041 .. AP-046 | Rende operativi gli invarianti di onestà delle prove: contratti vacui, fughe silenziose di `admit`/`sorry`, campi testimone `Bool` nudi, testimoni di non-vacuità mancanti, builtin/assiomi non certificati, controlli negativi semantici mancanti | [proof-honesty](#proof-honesty-band-ap-041--ap-046) |

Le fasce `Core` e `Base` coprono i difetti di architettura statica
decidibili a partire dalle shape dei singoli cog e dai grafi tra cog pari.
La fascia `Mtac` copre la superficie modale-temporale (reticolo temporale non
lineare, coppie controfattuali, aggiunzioni di refactoring, osservatori di
Yoneda). La fascia `CveAh` impone le regole di divulgazione e articolazione
CVE (`Purpose`, `CognitiveSubstrate`, `FormalAnchoring`,
`SelfReferenceWitness` dichiarati e igiene del ciclo di vita
`[I]` / `[H]` / `[✗]`). La fascia `ProofHonesty` protegge contro specifiche
vacue, ammissioni non tracciate e asserzioni di verifica non falsificabili.

## 2. Il catalogo a colpo d'occhio {#2-the-catalog-at-a-glance}

| Codice | Nome | Fascia | Attivato da |
|---|---|---|---|
| AP-001 | CapabilityEscalation | core | il corpo usa una capability non dichiarata nel `requires` scritto dall'autore |
| AP-002 | CapabilityLeak | core | capability lineare / affine passata oltre l'ambito dichiarato |
| AP-003 | DependencyCycle | core | il grafo `composes_with` contiene un ciclo |
| AP-004 | TierMixing | core | un cog di livello N chiama un cog di livello M incompatibile senza un ponte |
| AP-005 | FoundationDrift | core | composizione di cog con fondazioni incompatibili e nessun ponte |
| AP-006 | RegisterMixing | core | prova / scarico cita un registro vietato |
| AP-007 | TxStraddling | core | transazione affine attiva attraverso un confine `await` senza ambito |
| AP-008 | ResourceStraddling | core | risorsa lineare (handle di file, connessione db) sopravvive al proprio ambito |
| AP-009 | LifecycleRegression | core | una citazione diretta regredisce a un rango di ciclo di vita strettamente inferiore |
| AP-010 | CveIncomplete | core | cog in modalità strict o `Lifecycle.Theorem` privo di un asse della chiusura CVE |
| AP-011 | AbsoluteBoundaryAttempt | ontology | il cog dichiara `MsfsStratum.LAbs` (violazione AFN-T α) |
| AP-012 | InvariantViolation | ontology | il `BoundaryInvariant` dichiarato in `preserves` non è rispettato |
| AP-013 | DanglingMessageType | ontology | tipo di messaggio inter-modulo non dichiarato in `messages_in` / `messages_out` |
| AP-014 | UnauthenticatedCrossing | ontology | confine di rete privo di `BoundaryInvariant.AuthenticatedFirst` |
| AP-015 | DeterministicViolation | ontology | una funzione `@deterministic` invoca primitive non deterministiche |
| AP-016 | CapabilityDuplication | ontology | capability lineare (`@quantity(1)`) consumata più di una volta |
| AP-017 | OrphanCapability | ontology | capability rilevante dichiarata in `requires` ma mai esercitata |
| AP-018 | MissingHandoff | ontology | un pari in `composes_with` richiede una capability non presente in `exposes` |
| AP-019 | FoundationDowngrade | ontology | fondazione forte degradata a una più debole senza un ponte |
| AP-020 | TimeBoundLeakage | ontology | `Capability.TimeBound` usata oltre il proprio TTL dichiarato |
| AP-021 | PersistenceMismatch | ontology | `Capability.Persist` dichiarata per un'operazione non durevole |
| AP-022 | CapabilityLaundering | ontology | catena di escalation di privilegi multi-salto (`chain_length >= 2`) |
| AP-023 | FoundationForgery | ontology | la fondazione dichiarata contraddice il corpus `@framework` citato |
| AP-024 | TransitiveLifecycleRegression | ontology | una citazione transitiva multi-salto raggiunge un rango di ciclo di vita inferiore |
| AP-025 | DeclarationDrift | ontology | la shape `@arch_module` dichiarata diverge dalla shape inferita (o `consumes` malformato) |
| AP-026 | FoundationContentMismatch | ontology | il corpo del codice usa costrutti di una fondazione estranea senza un ponte |
| AP-027 | TemporalInconsistency | mtac | la fondazione subisce deriva tra i punti temporali campionati |
| AP-028 | CounterfactualBrittleness | mtac | `CounterfactualPair` omette `stability_invariants` |
| AP-029 | MissedAdjoint | mtac | refactoring dichiarato senza la propria controparte aggiunta inversa |
| AP-030 | UniversalPropertyViolation | mtac | asserzione di unicità per proprietà universale priva di `uniqueness_witness` |
| AP-031 | PhantomEvolution | mtac | `ArchEvolution` dichiarata ha un trigger vuoto o `"never"` |
| AP-032 | YonedaInequivalentRefactor | mtac | il refactoring modifica una proiezione di osservatore canonico o omette osservatori canonici |
| AP-033 | RetractedCitationUse | cve-ah | un cog attivo cita un artefatto `[✗]` `Lifecycle.Retracted` |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | cog `[H]` `Lifecycle.Hypothesis` senza `@plan(...)` |
| AP-035 | InterpretationInMatureCorpus | cve-ah | `[I]` `Lifecycle.Interpretation` in modalità strict o in un corpus maturo |
| AP-036 | ObserverImpersonation | cve-ah | il ruolo dell'osservatore non corrisponde al registro delle asserzioni nella prosa della cronaca |
| AP-037 | BoundlessAudit | cve-ah | cog in modalità strict senza un criterio di terminazione `Purpose` dichiarato |
| AP-038 | ImplicitSubstrate | cve-ah | cog strict `[T]` `Lifecycle.Theorem` senza `CognitiveSubstrate` dichiarato |
| AP-039 | AnchoringOverextension | cve-ah | cog `[T]` sotto una fondazione non-CHL senza `FormalAnchoring` dichiarato |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | `Shape` autoreferenziale senza un `SelfReferenceWitness` dichiarato |
| AP-041 | VacuousContract | proof-honesty | contratto, teorema o assioma vacuo (`ensures true`), che ripete le premesse (`requires == ensures`) o con premesse insoddisfacibili |
| AP-042 | SilentAdmitLeak | proof-honesty | obiettivo di prova chiuso tramite `admit` / `sorry` senza registrare l'incompletezza della prova |
| AP-043 | BareBoolWitnessField | proof-honesty | campo testimone `Bool` nudo usato al posto di un termine di prova verificato dal kernel |
| AP-044 | MissingNonVacuityWitness | proof-honesty | specifica o gate di verifica privo di un testimone di soddisfacibilità di non-vacuità |
| AP-045 | UncertifiedBuiltinOrAxiom | proof-honesty | builtin, intrinseco o assioma non certificato invocato come autorità di prova senza replay del kernel |
| AP-046 | MissingNegativeControl | proof-honesty | asserzione di verifica o suite di test priva di un controllo negativo semantico che dimostri la falsificabilità |

## Fascia onestà delle prove e anti-reward-hacking (AP-041 .. AP-046) {#proof-honesty-band-ap-041--ap-046}

I pattern `AP-041` .. `AP-046` impongono l'onestà della verifica
automatica su specifiche, termini di prova e gate di verifica. Tutti e sei
si attivano con gravità `Error` durante l'analisi `arch-check` / `ats_v_phase`
(si veda anche [Audit di onestà delle prove](../../verification/proof-honesty.md)).

### AP-041 — VacuousContract {#ap-041}

**Gravità:** error · **Fase:** arch-check · **Fascia:** proof-honesty

**Predicato.** `DiagnosticContext.vacuous_contracts.is_empty()`. Segnala
contratti, teoremi o assiomi la cui postcondizione è banalmente vera
(`ensures true`, `x == x`, `x - x == 0`), ripete la propria precondizione
(`requires == ensures`) oppure assume una precondizione insoddisfacibile
(`requires false`, `P && !P`).

**Rimedio.** Sostituire le clausole vacue con una specifica sostanziale che
metta in relazione input, pre-stato e output, e verificare la soddisfacibilità
della precondizione.

### AP-042 — SilentAdmitLeak {#ap-042}

**Gravità:** error · **Fase:** arch-check · **Fascia:** proof-honesty

**Predicato.** `DiagnosticContext.silent_admit_leaks.is_empty()`. Segnala
obblighi di prova scaricati tramite `admit` o `sorry` senza registrare
l'incompletezza della prova nel risultato di verifica o nella superficie di
audit.

**Rimedio.** Completare il corpo della prova senza `admit`/`sorry`, oppure
assicurarsi che il valutatore venga eseguito con `allow_admits = false` e
registri esplicitamente gli obiettivi incompleti.

### AP-043 — BareBoolWitnessField {#ap-043}

**Gravità:** error · **Fase:** arch-check · **Fascia:** proof-honesty

**Predicato.** `DiagnosticContext.bare_bool_witness_fields.is_empty()`.
Segnala struct di prova o di testimone categoriale che trasportano flag
`Bool` non verificati (come `has_universal_property: Bool`) al posto di
termini di prova verificati dal kernel.

**Rimedio.** Sostituire i campi testimone booleani nudi con un termine di prova
tipizzato verificabile dal kernel, oppure classificare esplicitamente il modulo
come `verum_kernel::mechanisation_roadmap::MechanisationStatus::SkeletonOnly`.

### AP-044 — MissingNonVacuityWitness {#ap-044}

**Gravità:** error · **Fase:** arch-check · **Fascia:** proof-honesty

**Predicato.** `DiagnosticContext.missing_non_vacuity_witnesses.is_empty()`.
Segnala specifiche, precondizioni o gate di verifica privi di un testimone di
non-vacuità che dimostri che le loro premesse sono congiuntamente
soddisfacibili.

**Rimedio.** Fornire un modello concreto o un testimone di soddisfacibilità
che mostri che le precondizioni dichiarate ammettono almeno un abitante valido.

### AP-045 — UncertifiedBuiltinOrAxiom {#ap-045}

**Gravità:** error · **Fase:** arch-check · **Fascia:** proof-honesty

**Predicato.** `DiagnosticContext.uncertified_builtins_or_axioms.is_empty()`.
Segnala builtin, intrinseci del kernel o assiomi di framework invocati come
autorità di prova senza verifica nel kernel vincolata all'enunciato o replay.

**Rimedio.** Eseguire il replay del termine di prova tramite
`verum_kernel::verify_full`, oppure registrare esplicitamente la dipendenza
come citazione non verificata anziché
`verum_kernel::intrinsic_dispatch::Evidence::Computed`.

### AP-046 — MissingNegativeControl {#ap-046}

**Gravità:** error · **Fase:** arch-check · **Fascia:** proof-honesty

**Predicato.** `DiagnosticContext.missing_negative_controls.is_empty()`.
Segnala asserzioni di verifica, verificatori di anti-pattern o suite di test
privi di un controllo negativo semantico che dimostri che gli input non validi
o vacui vengono rifiutati.

**Rimedio.** Affiancare ai controlli positivi un test con controesempio
falsificante che asserisca che il verificatore rifiuti un input non valido o
vacuo.

## 3. L'anatomia di un anti-pattern {#3-the-anatomy-of-an-anti-pattern}

Ogni voce del catalogo è strutturata in modo identico. Ogni pattern è un
predicato a livello di raffinamento e ogni diagnostica è un controesempio
strutturato.

```text
┌─ AP-NNN — nome ──────────────────────────────────────────────────┐
│                                                                   │
│  Severity:    error / warning / hint                              │
│  Band:        core | ontology | mtac | cve-ah | proof-honesty     │
│  Phase:       arch-check | post-arch | bundle                     │
│  Stable:      yes (bloccato da RFC)                               │
│                                                                   │
│  Predicate:   forall Shape s, DiagnosticContext ctx.              │
│               P(s, ctx) → difetto                                 │
│                                                                   │
│  Diagnostic:  [summary + human_message + auto_fix_suggestion]     │
│                                                                   │
│  Remediation: [ricetta di correzione canonica]                    │
│                                                                   │
│  Probe:       controesempio sintetico minimo Shape + ctx          │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
```

Tre proprietà sono portanti:

1. **Il codice RFC è stabile.** `ATS-V-AP-001` identifica sempre
   `CapabilityEscalation`. Gli strumenti che consumano i report di audit
   possono fare affidamento sul codice come identificatore permanente.
2. **Il predicato è pubblico.** Ogni controllo invocato da
   `check_all_anti_patterns` corrisponde a una voce registrata in
   `verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`.
3. **Ogni pattern ha una sonda eseguibile.** `verum_kernel::arch_probe`
   abbina ciascun codice sia a un controesempio violante (controllo positivo)
   sia alla baseline pulita predefinita (controllo negativo), impedendo la
   rimozione silenziosa di un verificatore o attivazioni indiscriminate.

## 4. Livelli di gravità {#4-severity-levels}

`Severity` definisce tre livelli diagnostici:

- **Error** — violazione grave segnalata come errore del compilatore o di
  audit.
- **Warning** — diagnostica non bloccante emessa dal compilatore e da
  `verum audit`. Usata per le escalation in modalità soft (`AP-001`, `AP-034`,
  `AP-039`, `AP-040` quando `strict: false`) e per i controlli consultivi
  (`AP-017`, `AP-021`, `AP-025`, `AP-028`, `AP-029`, `AP-031`).
- **Hint** — definito in `Severity` per suggerimenti a bassa priorità
  (`Error | Warning | Hint`).

La selezione della gravità è codificata per ciascuna funzione `check_*` in
`verum_kernel::arch_anti_pattern`. Quattro controlli (`AP-001`, `AP-034`,
`AP-039`, `AP-040`) passano da `Warning` a `Error` quando è impostato
`@arch_module(strict: true)`. `AP-010` (`CveIncomplete`) è inoltre
classificato come obbligo non soddisfatto tramite
`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`:
la compilazione ordinaria lo segnala come avviso con lo stesso codice stabile
affinché il debito di prova dovuto non si propaghi a cascata tra i moduli
dipendenti, mentre `verum arch check --strict` e `verum audit` lo trattano
come un errore bloccante.

## 5. Fasi {#5-phases}

I pattern si attivano in tre fasi di verifica architetturale:

- **arch-check** — durante `phase_ats_v`
  (`verum_compiler::pipeline::ats_v_phase`, invocata una volta che ogni modulo
  viene analizzato tramite `on_module_parsed` e prima della generazione di
  codice / esecuzione), cog per cog. Qui si attivano i controlli core su
  capability/CVE, i controlli ontologici, i controlli CVE-AH locali e i
  controlli di onestà delle prove.
- **post-arch** — attraversando il registro dei pari inter-cog e il grafo
  transitivo delle dipendenze (`AP-003`, `AP-005`, `AP-009`, `AP-012`,
  `AP-018`, `AP-019`, `AP-022`, `AP-023`, `AP-024`, `AP-033`, `AP-036`).
- **bundle** — in fase di audit, quando `verum audit --bundle` esercita gli
  input modali-temporali a livello di progetto (`AP-027` .. `AP-032` tramite
  i campi di `verum_kernel::arch_anti_pattern::DiagnosticContext`
  `temporal_samples`, `counterfactual_pairs`,
  `refactorings_without_adjoint`, `claimed_universal_property`,
  `declared_evolutions` e `yoneda_observer_diff`).

## 6. Ponti e testimoni espliciti (nessuna soppressione silenziosa) {#6-suppressions-and-exceptions}

ATS-V non dispone di alcun flag di soppressione globale né di scappatoie
`@allow(...)`; i difetti architetturali restano osservabili nell'output del
compilatore e dell'audit. Quando un attraversamento o uno schema strutturale
è intenzionale, l'autore dichiara il corrispondente ponte o testimone
tipizzato anziché silenziare la diagnostica:

- **Composizione tra fondazioni** (`AP-005`, `AP-019`, `AP-023`, `AP-026`)
  — dichiarare un ponte tramite `@framework(bridge_corpus, ...)` oppure
  `@arch_corpus(foundation_bridges: [...])`.
- **Chiamate tra livelli** (`AP-004`) — dichiarare
  `@bridge_tier(from: Tier.X, to: Tier.Y)` oppure elencare i livelli consentiti
  in `at_tier: Tier.MultiTier([...])`.
- **Autoreferenzialità intenzionale** (`AP-040`) — fornire un
  `SelfReferenceWitness` all'interno di
  `@arch_module(declarations: ShapeDeclarations { ... })`.
- **Adozione graduale** — omettere `strict: true` mentre si porta un cog alla
  conformità, in modo che i controlli soggetti a escalation in modalità strict
  (`AP-001`, `AP-034`, `AP-039`, `AP-040`) emettano avvisi anziché errori.

## 7. Crescita del catalogo {#7-catalog-growth}

Il catalogo è append-only:

- I nuovi pattern vengono aggiunti in coda al successivo codice RFC
  inutilizzato (`ATS-V-AP-NNN`).
- I codici esistenti non vengono mai riutilizzati; la rimozione o la
  deprecazione di un pattern richiede un ciclo di deprecazione di almeno due
  release minori.
- L'aggiunta di un codice richiede l'aggiornamento contestuale di
  `verum_kernel::arch_anti_pattern::AntiPatternCode`, della sua funzione
  `check_*`, della sua sonda in `verum_kernel::arch_probe`, di
  `core/architecture/anti_patterns.vr` e del test di allineamento incrociato
  `crates/verum_kernel/tests/k_arch_v_alignment.rs` nella stessa modifica.

## 8. Il gate di audit {#8-the-audit-gate}

`verum audit --arch-discharges` smista gli intrinseci di scarico del kernel
ATS-V, enumera
`verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()` e scrive
`target/audit-reports/arch-discharges.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_architectural_type_system",
  "spec": "ats-v spec",
  "load_bearing": true,
  "intrinsics": [
    {
      "intrinsic": "kernel_arch_capability_discipline",
      "description": "Capability discipline (AP-001 + AP-002)",
      "holds": true,
      "reason": "..."
    }
  ],
  "anti_pattern_catalog": {
    "patterns": [
      {
        "code": "ATS-V-AP-001",
        "name": "CapabilityEscalation",
        "docs_url": "https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001",
        "is_mtac": false,
        "stability": "v1.0"
      }
    ]
  }
}
```

Passare `--format json` per stampare il report JSON direttamente su stdout. Il
comando termina con codice diverso da zero se qualsiasi intrinseco del kernel
elencato non riesce a essere smistato.

## 9. Gravità predefinita a colpo d'occhio {#9-default-severity-at-a-glance}

In modalità `strict: true`, le 46 funzioni `check_*` in
`crates/verum_kernel/src/arch_anti_pattern.rs` si suddividono come segue:

| Gravità | Conteggio | Pattern |
|---|---|---|
| Error | 40 | `AP-001`..`AP-010` (core), `AP-011`..`AP-016`, `AP-018`..`AP-020`, `AP-022`..`AP-024`, `AP-026` (ontology), `AP-027`, `AP-030`, `AP-032` (mtac), `AP-033`..`AP-040` (cve-ah), `AP-041`..`AP-046` (proof-honesty) |
| Warning | 6 | `AP-017` (`OrphanCapability`), `AP-021` (`PersistenceMismatch`), `AP-025` (`DeclarationDrift`, eccetto `consumes` malformato AT-5 che emette `Error`), `AP-028` (`CounterfactualBrittleness`), `AP-029` (`MissedAdjoint`), `AP-031` (`PhantomEvolution`) |
| Hint | 0 | `Severity.Hint` è definito nell'enum; nessuno dei 46 controlli predefiniti emette `Hint` |

Quando `strict: false`, quattro errori della modalità strict (`AP-001`,
`AP-034`, `AP-039`, `AP-040`) si attenuano a `Warning` e `AP-010`
(`CveIncomplete`) si attiva solo quando `lifecycle` è `Lifecycle.Theorem(...)`
(tramite il controllo di chiusura AT-2).

## 10. Superficie lato Verum {#10-verum-side-surface}

Il catalogo da 46 pattern è esposto lato Verum come tipo somma di prima classe
in `core.architecture.anti_patterns`:

```verum
public type AntiPatternCode is
    | CapabilityEscalation       // AP-001
    | CapabilityLeak             // AP-002
    // ... altre 43 varianti
    | MissingNegativeControl;    // AP-046

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text;      // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text;          // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>;    // tutti e 46
public fn anti_pattern_roster_size_invariant() -> Bool;           // vincolo: == 46
public fn anti_pattern_is_proof_honesty(c: AntiPatternCode) -> Bool;
```

I cog Verum possono iterare `anti_pattern_full_roster()` per costruire
attraversamenti a runtime. La dimensione dell'elenco è fissata da
`crates/verum_kernel/tests/k_arch_v_alignment.rs`
(`pin_anti_pattern_code_count_canonical`) e da sonde eseguibili in
`verum_kernel::arch_probe` (`every_roster_code_has_a_probe` rifiuta qualsiasi
voce dell'elenco che non possa essere falsificata).

Tipi di supporto:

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

public fn diagnostic_context_default() -> DiagnosticContext;
```

`AntiPatternViolation` trasporta il payload per il doppio destinatario — sia
spiegazione leggibile dall'uomo sia codice RFC leggibile dalle macchine —
esposto dalla fase ATS-V come diagnostica strutturata del compilatore.

## 11. Stato dell'implementazione {#11-implementation-status}

Ogni codice dell'elenco canonico a 46 pattern dispone di una corrispondente
implementazione `pub fn check_*` in
`crates/verum_kernel/src/arch_anti_pattern.rs`:

| Codice AP | Funzione di verifica | Fascia |
|---|---|---|
| AP-001 | `check_capability_escalation` | core |
| AP-002 | `check_capability_leak` | core |
| AP-003 | `check_dependency_cycle` | core |
| AP-004 | `check_tier_mixing` | core |
| AP-005 | `check_foundation_drift` | core |
| AP-006 | `check_register_mixing` | core |
| AP-007 | `check_tx_straddling` | core |
| AP-008 | `check_resource_straddling` | core |
| AP-009 | `check_lifecycle_regression` | core |
| AP-010 | `check_cve_incomplete` | core |
| AP-011 | `check_stratum_admissible` | ontology |
| AP-012 | `check_invariant_violation` | ontology |
| AP-013 | `check_dangling_message_type` | ontology |
| AP-014 | `check_unauthenticated_crossing` | ontology |
| AP-015 | `check_deterministic_violation` | ontology |
| AP-016 | `check_capability_duplication` | ontology |
| AP-017 | `check_orphan_capability` | ontology |
| AP-018 | `check_missing_handoff` | ontology |
| AP-019 | `check_foundation_downgrade` | ontology |
| AP-020 | `check_time_bound_leakage` | ontology |
| AP-021 | `check_persistence_mismatch` | ontology |
| AP-022 | `check_capability_laundering` | ontology |
| AP-023 | `check_foundation_forgery` | ontology |
| AP-024 | `check_transitive_lifecycle_regression` | ontology |
| AP-025 | `check_declaration_drift` | ontology |
| AP-026 | `check_foundation_content_mismatch` | ontology |
| AP-027 | `check_temporal_inconsistency` | mtac |
| AP-028 | `check_counterfactual_brittleness` | mtac |
| AP-029 | `check_missed_adjoint` | mtac |
| AP-030 | `check_universal_property_violation` | mtac |
| AP-031 | `check_phantom_evolution` | mtac |
| AP-032 | `check_yoneda_inequivalent_refactor` | mtac |
| AP-033 | `check_retracted_citation_use` | cve-ah |
| AP-034 | `check_hypothesis_without_maturation_plan` | cve-ah |
| AP-035 | `check_interpretation_in_mature_corpus` | cve-ah |
| AP-036 | `check_observer_impersonation` | cve-ah |
| AP-037 | `check_boundless_audit` | cve-ah |
| AP-038 | `check_implicit_substrate` | cve-ah |
| AP-039 | `check_anchoring_overextension` | cve-ah |
| AP-040 | `check_self_reference_without_operator` | cve-ah |
| AP-041 | `check_vacuous_contract` | proof-honesty |
| AP-042 | `check_silent_admit_leak` | proof-honesty |
| AP-043 | `check_bare_bool_witness_field` | proof-honesty |
| AP-044 | `check_missing_non_vacuity_witness` | proof-honesty |
| AP-045 | `check_uncertified_builtin_or_axiom` | proof-honesty |
| AP-046 | `check_missing_negative_control` | proof-honesty |

Ogni verifica restituisce `Option<AntiPatternViolation>`: `None` indica che
il predicato è soddisfatto (nessuna violazione), mentre `Some(v)` trasporta la
diagnostica strutturata. `check_all_anti_patterns` esegue tutti e 46 i
verificatori più i quattro controlli di chiusura avversaria e aggrega le
violazioni. Il test di allineamento
`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function`
verifica che ogni variante in `AntiPatternCode` disponga della propria
implementazione `pub fn check_*` corrispondente.

## 12. Come viene scaricato un pattern {#12-how-a-pattern-is-discharged}

Una citazione `@kernel_discharge("kernel_arch_…")` invoca la sonda del kernel
per quel pattern in `verum_kernel::arch_probe`. Il kernel esegue il
controesempio canonico del pattern contro il driver attivo
`check_all_anti_patterns` con entrambi i controlli:

- il controesempio violante deve essere segnalato con il codice di quel
  pattern, in modo che un controllo eliminato, scollegato o vacuo fallisca
  (`CheckerSilent`);
- la baseline pulita
  (`verum_kernel::arch::Shape::default_for_unannotated()` con un
  `verum_kernel::arch_anti_pattern::DiagnosticContext` vuoto) deve rimanere
  silenziosa, in modo che un controllo indiscriminato fallisca
  (`CheckerIndiscriminate`).

Tutti e 46 i pattern sono pertanto sonde diagnostiche separatamente
falsificabili. Il verdetto distingue i controlli diagnostici *calcolati*
dal replay formale delle prove — si veda
[onestà delle prove](/it/docs/verification/proof-honesty#evidence-not-just-a-count)
per il modo in cui i tipi di evidenza vengono registrati e sottoposti ad audit.

### Assiomi di chiusura avversaria {#adversarial-closure-axioms}

Oltre ai 46 pattern dichiarativi, `core.architecture.anti_patterns` dichiara
assiomi di scarico del kernel che chiudono vettori di attacco noti contro la
superficie dichiarativa:

- `kernel_arch_capability_ontology_check` (AT-1) — convalida del registro per
  `Capability.CustomCapability(Text)` (`core/architecture/types.vr`).
- `kernel_arch_theorem_cve_required` (AT-2) — `Lifecycle.Theorem(...)`
  richiede la chiusura CVE completa indipendentemente da `strict`.
- `kernel_arch_yoneda_canonical_roster_complete` (AT-3) — i verdetti di
  equivalenza di Yoneda devono coprire tutti e cinque gli osservatori canonici.
- `kernel_arch_consumes_format_check` (AT-5) — le voci di `consumes` devono
  corrispondere a `<resource>/<positive_int> <unit>`.

La fascia di igiene di articolazione CVE (`AP-033` .. `AP-040`) espone
singoli endpoint di scarico: `kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check` e
`kernel_arch_self_reference_check`.

Si veda [modellazione avversaria delle minacce](../red-team.md) per l'analisi
dei vettori di attacco.

## 13. Riferimenti incrociati {#13-cross-references}

- [Nucleo capability / composizione (AP-001 .. AP-010)](./classical.md)
- [Ontologia di confine / ciclo di vita / capability + igiene di articolazione CVE (AP-011 .. AP-026 + AP-033 .. AP-040)](./articulation.md)
- [Anti-pattern modali-temporali (AP-027 .. AP-032)](./mtac.md)
- [Indice completo dei pattern (AP-001 .. AP-046)](./coherence.md)
- [Audit di onestà delle prove](../../verification/proof-honesty.md) — audit
  sintattico dei corpi di prova e classificazione delle evidenze.
- [Protocollo di audit](../audit-protocol.md) — esecuzione dei gate.
- [Modellazione avversaria delle minacce](../red-team.md) — vettori di
  attacco e relativi assiomi di chiusura.
- [Superficie di operazionalizzazione](../operationalisation.md) — catalogo
  degli helper a dati puri, inclusa la superficie enumerabile degli
  anti-pattern.
- [Test di vincolo incrociato](../cross-side-pin.md) — disciplina di
  allineamento kernel ↔ Verum che fissa l'elenco da 46 pattern.
- [Tre assi ortogonali](../orthogonality.md) — perché `AP-001` intercetta una
  classe di difetti diversa dal sistema delle proprietà computazionali.
