---
sidebar_position: 13
title: "Protocollo di audit — esecuzione dei gate"
description: "Come eseguire, interpretare e archiviare i gate di audit architetturale. L'aggregatore bundle, la semantica per singolo gate e la doppia superficie di verdetto."
slug: "/it/docs/architecture-types/audit-protocol"
locale: "it"
canonicalId: "architecture-types/audit-protocol"
canonicalSha256: "86cd2fc7fb9e2bee"
---

# Protocollo di audit — esecuzione dei gate {#audit-protocol-running-the-gates}

I meccanismi a tempo di compilazione di ATS-V emettono diagnostiche; il
**protocollo di audit** è il flusso di lavoro a runtime che converte tali
diagnostiche in report archiviabili idonei all'approvazione finale. Il
protocollo ruota attorno a un'unica superficie CLI (`verum audit ...`) con un
insieme ristretto di gate che si compongono in un **aggregatore bundle** di
livello superiore.

Questa pagina documenta:

1. Il catalogo dei gate di audit e ciò che ciascuno verifica.
2. L'aggregatore bundle e l'ambito delle sue evidenze.
3. Come leggere gli output JSON, archiviarli e integrarli in CI.
4. La doppia superficie di verdetto (riepilogo per lo sviluppatore + dettaglio
   per il revisore).

## 0. Terminazione tramite Purpose dichiarato {#purpose-termination}

Un audit ingenuo non possiede un criterio di terminazione incorporato: ogni
ispezione potrebbe rivelare un affinamento e il protocollo scivolerebbe in un
perfezionamento infinito. Secondo
[CVE — terminazione dell'audit tramite Purpose dichiarato](./cve/overview.md#purpose-disclosure),
l'audit si chiude rispetto allo **scopo dichiarato** (`Purpose`) di ciascun
artefatto: il ruolo per cui è costruito, con soglie esplicite sugli assi K/V/E.

Il campo lato Verum `Shape.declarations.purpose: Maybe<Purpose>` trasporta
questa dichiarazione:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "payment.checkout fan-out router",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.TypecheckPlusTests,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.payment.checkout;
```

L'audit è **completo** quando la configurazione di ogni artefatto soddisfa le
proprie soglie dichiarate. L'invocazione in modalità strict su una Shape priva
di `Purpose` dichiarato costituisce la collisione di registro canonica
[`AP-037 BoundlessAudit`](anti-patterns/articulation.md#ap-037): l'audit non
ha alcun criterio di terminazione e degenera in critica perenne.

**Quattro funzioni di ogni ciclo di audit** (secondo
[CVE — terminazione dell'audit tramite Purpose dichiarato](./cve/overview.md#purpose-disclosure)):

1. **Differenziante** — determina su quale asse l'artefatto è chiuso e su quale
   non lo è.
2. **Orientata all'obiettivo** — confronta la configurazione osservata con le
   soglie dichiarate.
3. **Traduttrice** — converte i difetti osservati in una delle tre azioni:
   reintegrare (Azione A), declassare (Azione B), eliminare (Azione C).
4. **Terminante** — emette il verdetto «audit completo» oppure «necessario un
   altro ciclo».

La quarta funzione è ciò che distingue l'audit dalla critica perenne. Senza una
funzione terminante esplicita, le prime tre girano a vuoto.

## 1. Il catalogo dei gate di audit — `verum audit` {#1-the-catalog-of-audit-gates}

`verum audit` espone ciascun gate sotto forma di flag. I flag dei gate
eseguono il dispatch tramite una catena `if / else if` mutuamente esclusiva (un
gate per invocazione; solo i flag modificatori come `--format`, `--backend`,
`--strict`, `--docker`, `--no-coord`, `--details` e `--direct-only` si combinano
con un gate). Il catalogo organizza i propri gate in otto fasce:

### 1.1 Fascia solidità del kernel {#1-1-kernel-soundness-band}

| Flag | Verifica | Output |
|------|----------|--------|
| `--kernel-rules` | L'elenco delle regole di inferenza della base fidata (una riga per regola con citazione) | stdout (`--format plain\|json`) |
| `--kernel-recheck` | Riverifica ogni teorema del progetto rispetto alla base fidata | stdout (`--format plain\|json`) |
| `--kernel-soundness` | Inventario astratto delle regole, copertura per backend e file di schema Lean / Coq | `kernel-soundness/` (multi-file) |
| `--trust-extension-report` | Istantanea per singola regola che classifica ogni regola del kernel per stato di scarico / citazione | `trust-extension/report.json` |
| `--external-prover-replay` | Esegue il catalogo degli schemi di solidità del kernel attraverso Lake (Lean 4), `coqc` (Coq/Rocq) e Isabelle; supporta `--backend` e `--strict` | `external-prover-replay.json` |
| `--differential-lean-checker` | Accordo certificato per certificato Rust ↔ Lean `ReferenceChecker` sulla batteria canonica | `differential-lean/{battery,agreement}.json` |
| `--kernel-v0-roster` | Il manifesto `kernel_v0` self-hosted in Verum rispetto al filesystem | `kernel-v0-roster.json` |
| `--kernel-intrinsics` | Registro degli intrinseci del kernel — ogni voce di smistamento `kernel_*` | stdout (`--format plain\|json`) |
| `--kernel-discharged-axioms` | Inventario delle evidenze sugli intrinseci; stato strutturale e zero scarichi di prova | `kernel-discharged-axioms.json` |
| `--differential-kernel` | Accordo del kernel a tre slot (`proof_checker`, `proof_checker_nbe`, `kernel_v0`) | `differential-kernel.json` |
| `--differential-kernel-fuzz` | Fuzzer a proprietà di mutazione sul registro del kernel | `differential-kernel-fuzz.json` |
| `--reflection-tower` | Impronte dichiarate e diagnostiche di riflessione finita, senza replay di teoremi | `reflection-tower.json` |
| `--codegen-attestation` | Stato dello scarico nel kernel per singolo passo di codegen (6 passi di codegen) | `codegen-attestation.json` |

### 1.2 Fascia ATS-V (tipi architetturali) {#1-2-ats-v-architectural-types-band}

| Flag | Verifica | Output |
|------|----------|--------|
| `--arch-discharges` | Il catalogo da 46 pattern di anti-pattern e 20 intrinseci del kernel ATS-V | `arch-discharges.json` |
| `--arch-coverage` | Densità delle annotazioni + report delle Shape mancanti | `arch-coverage.json` |
| `--arch-corpus` | Inventario per `Lifecycle` dei cog annotati | `arch-corpus.json` |
| `--counterfactual` | Batteria di scenari non distruttiva sulle Shape | `counterfactual.json` |
| `--adjunctions` | Rilevamento delle aggiunzioni architetturali (4 coppie canoniche) | `adjunctions.json` |
| `--yoneda` | Verificatore di equivalenza di Yoneda secondo la specifica §20.7 | `yoneda.json` |

### 1.3 Fascia assiomi di framework + citazioni {#1-3-framework-axiom-citation-band}

| Flag | Verifica | Output |
|------|----------|--------|
| `--framework-axioms` | Elenco delle citazioni — ogni marcatore `@framework(name, "...")` | stdout (`--format plain\|json`) |
| `--framework-conflicts` | Rileva coppie di citazioni le cui prove sono mutuamente inconsistenti | stdout (`--format plain\|json`) |
| `--framework-soundness` | Classificatore dei metadati di citazione lato corpus; i riferimenti non certificano le prove | stdout (`--format plain\|json`) |
| `--foundation-profiles` | Inventario delle fondazioni per cog (ZFC / HoTT / Cubical / Cic / MLTT / Eff / Custom) | `foundation-profiles.json` |
| `--accessibility` | Enumerazione dei marcatori `@accessibility(λ)` Diakrisis Axi-4 | stdout (`--format plain\|json`) |
| `--soundness-iou` | Regole non risolte per categoria, con conteggi distinti per ammissioni, riferimenti non verificati, operazioni non supportate e giudizi di modello mancanti | `soundness-iou.json` |
| `--dependent-theorems <axiom>` | Attraversamento del grafo di applicazione per l'impatto sui teoremi a valle | `dependent-theorems-<axiom>.json` |
| `--apply-graph` | Risoluzione delle dipendenze, obblighi di teorema non verificati riportati separatamente | `apply-graph.json` |
| `--bridge-discharge` | Replay dei siti di chiamata `apply kernel_*_strict(...)` nel corpo della prova tramite `verum_kernel::dispatch_intrinsic` | `bridge-discharge.json` |
| `--bridge-admits` | Ammissioni dei marcatori di ponte + relativi IOU di citazione | stdout (`--format plain\|json`) |

### 1.4 Fascia igiene + coerenza {#1-4-hygiene-coherence-band}

| Flag | Verifica | Output |
|------|----------|--------|
| `--hygiene` | Controllo di igiene di articolazione: ogni self-X fattorizza come `(Φ, κ, t)` | stdout (`--format plain\|json`) |
| `--hygiene-strict` | Esamina le funzioni libere di primo livello e rifiuta le occorrenze grezze non fattorizzate di `self` (`E_HYGIENE_UNFACTORED_SELF`) | stdout (`--format plain\|json`) |
| `--coord` | Enumerazione delle coordinate MSFS per cog (Foundation × Stratum) | stdout (`--format plain\|json`) |
| `--coord-consistency` | Coerenza delle coordinate MSFS tra cog (gate del supremo delle coordinate citate) | stdout (`--format plain\|json`) |
| `--no-coord` | Modificatore su `verum audit` senza flag che salta l'audit predefinito delle coordinate per singolo teorema | modificatore per `verum audit` senza flag |
| `--coherent` | Coerenza operativa: verdetti dei certificati bidirezionali α/ε | stdout (`--format plain\|json`) |
| `--epsilon` | Audit di attuazione lato ε (dualità Diakrisis 108.T) | stdout (`--format plain\|json`) |
| `--proof-honesty` | Classificazione sintattica del corpo della prova in 9 categorie (nessun replay della prova); si abbina a `verum_verification::contract_honesty` (`ARH-001..004`) | stdout (`--format plain\|json`) |

### 1.5 Fascia multi-formato + esportazione {#1-5-cross-format-export-band}

| Flag | Verifica | Output |
|------|----------|--------|
| `--round-trip` | Classificazione dello stato di round-trip della dualità 108.T AC/OC (`Decidable` / `SemiDecidable` / `Undecidable`) | stdout (`--format plain\|json`) |
| `--cross-format-roundtrip` | Emissione Coq (`.v`) e Lean 4 (`.lean`) per singolo teorema verificata da `coqc` / `lean` (supporta `--docker`) | `cross-format-roundtrip/cross-format-roundtrip.json` |
| `--cross-format` | Gate rigoroso CI multi-formato sui backend esterni richiesti (`Coq`, `Lean4`, `Dedukti`) | stdout (`--format plain\|json`) |
| `--owl2-classify` | Grafo di classificazione ontologica OWL 2 FS per il corpus | stdout (`--format plain\|json`) |

### 1.6 Fascia meccanizzazione e copertura {#16-roadmap-coverage-band}

| Flag | Verifica | Output |
|------|----------|--------|
| `--htt-roadmap` | Copertura della meccanizzazione di Higher Topos Theory di Lurie (`verum_kernel::mechanisation_roadmap`) | stdout (`--format plain\|json`) |
| `--ar-roadmap` | Copertura della meccanizzazione delle categorie localmente presentabili e accessibili di Adámek–Rosický (1994) | stdout (`--format plain\|json`) |
| `--manifest-coverage` | Stato di collegamento dei campi del manifesto `Verum.toml` (`load-bearing` / `partial` / `embedder-load-bearing` / `forward-looking`) | `manifest-coverage.json` |
| `--mls-coverage` | Topologia di classificazione Multi-Level Security (MLS) (funzioni/parametri classificati, confini `@declassify`, contesti sink) | `mls-coverage.json` |
| `--verify-ladder` | Enumerazione della scala delle strategie di verifica per cog | stdout (`--format plain\|json`) |
| `--ladder-monotonicity` | Il controllo di monotonicità dell'ordinale ν sulla scala di verifica | stdout (`--format plain\|json`) |

### 1.7 Fascia lato tooling {#1-7-tooling-side-band}

| Flag | Verifica | Output |
|------|----------|--------|
| `--proof-term-library` | Inventario degli esempi canonici di termini di prova | `proof-term-library.json` |
| `--signatures` | Audit delle firme di provenienza del round-trip multi-formato | `signatures.json` |
| `--attribute-registry` | Esportazione del registro degli attributi del compilatore (`name`, `category`, `doc`) | `attribute-registry.json` (con `--format json`) |
| `--stdlib-layers` | Classificazione degli strati della stdlib incorporata (`runtime` / `proof` / `meta`) | `stdlib-layers.{md,json}` |
| `--proof-archive` | Audit dell'integrità e delle ricevute dei teoremi nell'archivio di prove VBC incorporato | `proof-archive.{md,json}` |
| `--docker` | Modificatore del backend container per `--cross-format-roundtrip` (esegue `coqc` / `lean` in immagini canoniche) | modificatore per `--cross-format-roundtrip` |

### 1.8 Aggregatore {#1-8-aggregator}

| Flag | Verifica | Output |
|------|----------|--------|
| `--bundle` | Diagnostiche di esecuzione correnti dei gate con identità di esecuzione ed eseguibile; nessuna asserzione di prova aggregata | `bundle.json` |

Le ricevute vincolate all'esecuzione hanno identità di invocazione distinte
anche quando gli input sono invariati. Esiti semantici deterministici non
rendono due esecuzioni la stessa esecuzione.

## 2. L'aggregatore bundle {#2-the-bundle-aggregator}

`verum audit --bundle` orchestra i gate di audit configurati e ne registra gli
esiti di esecuzione sotto un nuovo ID di esecuzione e un nuovo hash
dell'eseguibile. Non importa file di report legacy, i cui input e la cui
invocazione non sono vincolati. `checks_passed` riporta l'esecuzione dei gate
configurati; `l4_load_bearing` è falso. Il bundle non costituisce un'evidenza
di prova né un replay implicito di ogni teorema di un repository. Si veda
[replay nativo](../tooling/native-proof-replay.md) per le ricevute di prova
relative a un'esecuzione esatta.

Il significato di successo è specifico per ciascun gate. La risoluzione delle
dipendenze, la coerenza dei metadati, i campioni diagnostici finiti e il
replay dei certificati rispondono a domande differenti. Un risultato positivo
in uno di essi non scarica un obbligo non verificato in un altro.
`verum_kernel::verdict::VerificationVerdict::StructuralOnly` mantiene tale distinzione durante
l'aggregazione dei verdetti.

Per un flusso di lavoro di ammissione delle prove, archiviare l'enunciato
sorgente esatto, le sue assunzioni esplicite, la ricevuta di elaborazione e il
risultato nativo del certificato. Un audit architetturale verde o la
compilazione esterna riuscita di uno scaffold generato non possono sostituire
tali artefatti.

## 3. Semantica gate per gate {#3-gate-by-gate-semantics}

### 3.1 `--arch-discharges` — il gate del catalogo {#3-1-arch-discharges-the-catalog-gate}

Esegue il dispatch dei 20 intrinseci di scarico del kernel ATS-V (8 di base, 4 di
superficie, 4 del motore operazionale e 4 di chiusura avversaria) ed enumera
tutte le 46 voci del [catalogo da 46 pattern](./anti-patterns/overview.md)
(`AP-001`..`AP-046`) con codici RFC stabili e URL di documentazione, scrivendo
`target/audit-reports/arch-discharges.json`. Il gate termina con codice diverso
da zero se uno qualsiasi degli intrinseci elencati non esegue il dispatch.

Il controllo degli anti-pattern per singolo cog viene eseguito in `phase_ats_v`
durante la compilazione e sull'intero corpus sotto `--arch-corpus`. ATS-V
**non** dispone di alcun attributo di soppressione né di alcuna sovrascrittura
globale di soppressione: gli attraversamenti intenzionali vengono dichiarati
tramite ponti tipizzati o testimoni (si veda
[Ponti e testimoni espliciti](./anti-patterns/overview.md#6-suppressions-and-exceptions)).

### 3.2 `--counterfactual` — batteria di scenari non distruttiva {#3-2-counterfactual-non-destructive-scenario-battery}

Il gate controfattuale esegue una batteria sintetica che copre il prodotto
incrociato di ogni [`ArchProposition`](./mtac.md) canonica con l'[insieme
baseline `ArchMetric` a 11 metriche](./counterfactual.md). Ciascuna voce della
batteria chiede:

> *Data questa Shape, se modifichiamo una primitiva, l'invariante continua a
> valere?*

Il gate CLI esegue una batteria fissa di pin a 5 voci che testa
intenzionalmente tutti e quattro gli esiti di `InvariantStatus` (`HoldsBoth`
alla voce 1, `HoldsNeither` alle voci 2 e 3, `HoldsAltOnly` alla voce 4 e
`HoldsBaseOnly` alla voce 5), superando il controllo (`load_bearing: true`)
se e solo se ogni voce corrisponde al proprio `expected_status`
(`pin_ok: true`).

Il JSON di output trasporta lo stato `InvariantStatus` osservato e atteso di
ciascuna voce della batteria (quattro rami: `HoldsBoth` / `HoldsBaseOnly` /
`HoldsAltOnly` / `HoldsNeither`) affinché i revisori possano confermare che
tutti e quattro i rami restino attivi senza rieseguire il gate.

### 3.3 `--differential-kernel` — accordo del kernel a tre slot {#3-3-differential-kernel-two-kernel-agreement}

Esegue la batteria canonica di certificati attraverso il registro a **3 slot**
`verum_kernel::kernel_registry::KernelRegistry::default()`:

1. **`proof_checker`** (Algoritmo A) — type-checking bidirezionale con
   sostituzione esplicita + WHNF (`verum_proof::proof_checker`, riesportato in
   `verum_kernel::proof_checker`), la base fidata in stile LCF.
2. **`proof_checker_nbe`** (Algoritmo B) — normalizzazione per valutazione
   indipendente con chiusure + quote indicizzato per livello
   (`verum_proof::proof_checker_nbe`, riesportato in
   `verum_kernel::proof_checker_nbe`).
3. **`kernel_v0`** (Slot C) — wrapper di coerenza dei metadati di bootstrap
   attorno all'Algoritmo A (`verum_kernel::kernel_registry::KernelV0Kernel`),
   che verifica l'accettazione del certificato oltre alla pulizia del manifesto,
   all'impronta fondazionale limitata e al dispatch degli intrinseci strict (non è
   un'implementazione indipendente di verifica dei termini).

Per ciascun certificato, il gate emette
`verum_kernel::kernel_registry::AgreementVerdict`:

- `Unanimous` (tag JSON `"unanimous_accept"`) — tutti i kernel registrati
  accettano il certificato.
- `UnanimousReject` (tag JSON `"unanimous_reject"`) — tutti i kernel registrati
  rifiutano (controllo negativo intenzionale).
- `Disagreement` (tag JSON `"disagreement"`) — i kernel discordano, elencando i
  nomi dei kernel `accepting` e `rejecting` (fa fallire il gate; indica un bug
  di divergenza tra verificatori).
- `Incomplete` (tag JSON `"incomplete"`) — un verificatore non è riuscito a
  completare operativamente oppure sono stati eseguiti meno di due kernel
  distinti.

L'accordo riguarda i certificati forniti. Non significa che ogni teorema
sorgente sia stato elaborato e verificato, né costituisce una prova della
solidità dei verificatori stessi. Un disaccordo fa fallire l'audit.

### 3.4 `--differential-kernel-fuzz` — fuzzing a proprietà di mutazione {#3-4-differential-kernel-fuzz-mutation-property-fuzzing}

Stratificato sopra `--differential-kernel`. Prende l'elenco canonico dei
certificati, applica una grammatica di mutazione a 11 varianti
(innalzamenti di universo, scambi di sottotermini, riscritture di binder,
iniezioni di applicazioni, ...) ed esegue ogni mutante attraverso ciascun
kernel. L'invariante della proprietà: ogni mutante produce un accordo
unanime tra i kernel. Qualsiasi disaccordo è un bug del kernel.

La campagna è delimitata (valore predefinito 500 iterazioni, seme
deterministico xorshift64*) in modo che i disaccordi siano riproducibili tra
le esecuzioni.

### 3.5 `--reflection-tower` — diagnostiche strutturali {#3-5-reflection-tower-structural-diagnostics}

Ispeziona i quattro stadi denominati del modello: `Base`,
`StableUnderUniverseAscent`, `BoundedByOneInaccessible` e
`AbsoluteBoundaryEmpty`. I relativi dati consistono in impronte di regole
dichiarate, campioni finiti di testimoni e citazioni.

Il report riporta `proof_status: "structural_only"` e `load_bearing: false`.
I conteggi positivi di stadi e campioni restano disponibili come diagnostiche;
entrambi i conteggi di scarico di prova sono zero. Il comando restituisce un
codice diverso da zero perché non è stato eseguito il replay di alcuna prova
degli obblighi matematici nominati.

Il confronto tra indici cardinali dichiarati non stabilisce un limite di
coerenza. Il controllo di un numero finito di indici di universo non
stabilisce la stabilizzazione universale. Si veda
[Torre di riflessione](../verification/reflection-tower.md) per il contratto
completo dei campi.

### 3.6 `--codegen-attestation` — stato dello scarico per singolo passo {#3-6-codegen-attestation-per-pass-discharge-status}

La pipeline di codegen di Verum è una catena di passi (abbassamento a VBC,
costruzione SSA, allocazione dei registri, allocazione dei registri a
scansione lineare, emissione LLVM, emissione di codice macchina). Ogni passo
ha un invariante di solidità pubblicato (ad es., «l'allocazione dei registri
preserva la semantica del programma»). Il gate di attestazione del codegen
riporta per ogni passo:

- `Discharged` — l'invariante possiede una prova pubblicata interna a Verum.
- `DischargedByFramework` — l'invariante è risolto da una prova a monte citata
  in un framework registrato `(lemma_path, framework, citation)`.
- `AdmittedWithIou` — l'invariante è ammesso con un IOU nominato ma non
  risolto che cita letteratura esterna pubblicata (CompCert, Vellvm,
  CompCertELF, ...) e una dichiarazione corrispondente
  `core/verify/codegen_soundness/<tag>.vr`.
- `NotYetAttested` — l'invariante è ritenuto valido soltanto tramite code
  review, senza alcuna attestazione registrata.

Tutti e sei i passi in `verum_kernel::codegen_attestation::manifest()` recano
`AdmittedWithIou` con citazioni bibliografiche e dichiarazioni `.vr`
corrispondenti; le singole voci avanzano a `DischargedByFramework` o
`Discharged` man mano che le rispettive prove di simulazione vengono
meccanizzate.

### 3.7 `--framework-axioms` — elenco delle citazioni {#3-7-framework-axioms-citation-roster}

Attraversa ogni marcatore `@framework(name, "citation")` su assiomi, teoremi e
lemmi; raggruppa per framework; emette l'inventario strutturato. Questo *è* il
confine di fiducia esterno del progetto.

I revisori che leggono l'inventario devono poter enumerare, per citazione,
esattamente da quali corpus esterni dipende la solidità delle prove del
progetto. Le mancate corrispondenze tra fondamento e citazione vengono
intercettate da
[`AP-023 FoundationForgery`](./anti-patterns/articulation.md#ap-023) (il
fondamento dichiarato contraddice il corpus `@framework` citato) e da
[`AP-026 FoundationContentMismatch`](./anti-patterns/articulation.md#ap-026)
(il corpo del codice utilizza costrutti di un fondamento estraneo senza un
ponte), mentre `--coord-consistency` segnala i teoremi verificati privi di
citazioni `@framework(...)`.

### 3.8 `--kernel-soundness` — modelli di regole esterni {#3-8-kernel-soundness-external-rule-models}

Emette i file dei modelli di regole sotto
`target/audit-reports/kernel-soundness/`. Questi modelli e le loro assunzioni
devono essere revisionati separatamente. Il fatto che un assistente esterno
accetti una definizione o un'assiomatizzazione generata non dimostra che essa
rappresenti fedelmente l'implementazione di Verum o un teorema sorgente. Questo
audit è distinto dal comando pubblico `verum export`, che rifiuta le
esportazioni di teoremi esterni non supportate. Si veda
[Esportazione delle prove](../verification/proof-export.md).

## 4. Schema JSON {#4-json-schema}

Le versioni dello schema appartengono ai singoli tipi di report. I consumer
devono smistare in base al tipo di report e alla relativa versione supportata,
non presumere che tutti i comandi di audit condividano un unico schema.

| Report | Versione | Campi di autorità della prova |
|---|---|---|
| `--proof-honesty` | `3` | Classificazione sintattica in nove categorie di corpo della prova (`crates/verum_cli/src/commands/audit/proof_honesty.rs`); nessun risultato di replay della prova. L'onestà della specifica (`ARH-001` proposizione `true` vuota o predefinita, `ARH-002` postcondizione/tautologia vacua, `ARH-003` ripetizione delle assunzioni `ensures ⊆ requires`, `ARH-004` precondizione contraddittoria) è applicata separatamente in `crates/verum_verification/src/contract_honesty.rs` con attraversamento limitato in profondità (`MAX_ANALYSIS_DEPTH = 256`). |
| `--kernel-discharged-axioms` | `3` | `proof_status`, `citation_count`, `discharge_count`, `evidence_breakdown`. |
| `--kernel-soundness` | `2` | `backend_models` conta le derivazioni astratte degli schemi di tipizzazione. `external_replay` è `not_run`. |
| `--external-prover-replay` | `2` | `execution_passes`, `schema_elaboration_complete`, `axiom_dependencies` e `implementation_correspondence`. |
| `--trust-extension-report` | `2` | Classificazioni delle regole, citazioni non risolte e motivazioni. |
| `--soundness-iou` | `3` | Totali e righe separati per ciascun tipo di regola non risolta. |
| `--reflection-tower` | `4` | `proof_status`, `load_bearing`, `structurally_consistent`, conteggi diagnostici positivi e conteggi separati di scarico pari a zero. |

Il report apply-graph espone `dependencies_resolved` per ciascun teorema
separatamente da `proof_status` e dal totale `unverified_theorems`. Schemi
sconosciuti richiedono un adattatore esplicito; non interpretare
silenziosamente uno stato di prova mancante come certificazione riuscita.

Per i report sugli intrinseci, `computed`, `cited` e `needs_structural_args`
descrivono l'origine dell'evidenza. Per i report sulla riflessione,
`diagnostic_holds` descrive un'osservazione e `discharges: false` ne dichiara
il limite probatorio. Preservare queste distinzioni nelle dashboard e negli
archivi.

## 5. Integrazione CI {#5-ci-integration}

Una pipeline CI tipica esegue `verum audit --bundle` su ogni PR e sulla
punta del ramo main:

```yaml
# .github/workflows/ats-v-audit.yml
name: ATS-V audit

on: [push, pull_request]

jobs:
  bundle:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Install Verum CLI (workspace crate verum_cli)
        run: cargo install --path crates/verum_cli
      - run: verum audit --bundle
      - uses: actions/upload-artifact@v4
        with:
          name: audit-reports
          path: target/audit-reports/
```

Due pratiche consigliate da adottare:

1. **Archiviare ogni `bundle.json` su main.** I file `bundle.json` formano la
   *cronaca di audit* del progetto — un registro ordinato cronologicamente del
   verdetto di ogni revisione. I revisori esaminano la cronaca, non soltanto
   l'ultima istantanea.
2. **Calcolare il diff dei verdetti per singolo gate tra le PR.** Una PR che
   fa passare `arch-discharges` da `ok` a `violations` è più informativa del
   conteggio assoluto delle violazioni. La CI dovrebbe mettere in evidenza le
   differenze.

## 6. La doppia superficie di verdetto {#6-the-dual-verdict-surface}

L'output testuale fornisce un riepilogo conciso per lo sviluppatore; il JSON
conserva le osservazioni dettagliate per la revisione e l'archiviazione.
Entrambi devono preservare l'ambito del risultato. Un'interfaccia utente non
deve trasformare `structural_only` in un badge di verifica riuscita solo
perché tutti i flag diagnostici sono positivi.

## 7. Che cosa significa «portante» (load-bearing) {#7-what-load-bearing-means}

Interpretare `load_bearing` secondo il contratto del report che lo ha
prodotto. Un controllo di coerenza architetturale non è una prova di ogni
teorema del progetto. Un replay nativo riuscito stabilisce un particolare
giudizio formale sotto le relative assunzioni dichiarate; la corrispondenza
con il sorgente è una parte separata della certificazione a livello di
sorgente.

Gli audit degli intrinseci, della riflessione e del grafo di applicazione non
trasportano i termini di prova necessari per i rispettivi obblighi matematici
nominati. Le loro osservazioni strutturali restano utili, ma non possono
acquisire autorità di prova tramite un riepilogo di bundle, una citazione o
il controllo riuscito di un enunciato differente.

## 8. Sonde di vitalità — l'audit dell'audit {#8-liveness-pins-the-audit-s-audit}

Una domanda naturale: *«come faccio a sapere che i gate di audit non stanno
passando silenziosamente?»* La risposta di Verum sono le **sonde di vitalità**
(*liveness pins*) — input sintetici progettati per far *fallire* il gate.
Ogni gate è corredato da almeno una sonda di vitalità:

- La suite di test unitari di `verum_kernel`
  (`crates/verum_kernel/src/kernel_registry.rs`) vincola un
  `AlwaysAcceptKernel` sintetico insieme ai kernel reali in modo che qualsiasi
  regressione di accettazione silenziosa in `KernelRegistry::verify_all`
  faccia fallire la CI (mentre il gate CLI `--differential-kernel` esegue
  `KernelRegistry::default()` con i tre slot reali: `proof_checker`,
  `proof_checker_nbe` e `kernel_v0`).

Questi controlli negativi rilevano l'accettazione silenziosa e le diagnostiche
difettose nei casi esercitati. Rafforzano l'evidenza di test, ma non
costituiscono una prova della solidità del verificatore né certificano le
dichiarazioni del corpus non testate.

## 9. Intrinseci diagnostici avversari {#9-adversarial-diagnostic-intrinsics}

Il registro degli intrinseci include controlli che affrontano pattern di
attacco sulla superficie dichiarativa di ATS-V. I relativi risultati sono
diagnostiche strutturali, non prove delle dichiarazioni di assioma annotate.
Si veda [modellazione avversaria delle minacce](./red-team.md) per il
catalogo degli attacchi:

| Intrinseco | Pattern | Scopo diagnostico |
|---|---|---|
| `kernel_arch_capability_ontology_check`            | AT-1   | Ogni `Capability.CustomCapability(tag)` deve avere il proprio `tag` registrato prima di superare la fase ATS-V. Blocca l'iniezione di false capability ad alto privilegio. |
| `kernel_arch_theorem_cve_required`                 | AT-2   | `Lifecycle.Theorem(...)` richiede la chiusura CVE completa indipendentemente dal flag `strict` — lo stato Theorem implica semanticamente CVE+. |
| `kernel_arch_yoneda_canonical_roster_complete`     | AT-3   | Un verdetto di equivalenza di Yoneda è vincolante solo quando l'elenco `agreements` copre l'intero elenco canonico a 5 elementi. Blocca la fabbricazione da un singolo osservatore. |
| `kernel_arch_consumes_format_check`                | AT-5   | Le voci del campo `consumes` devono corrispondere a `<resource>/<positive_int> <unit>`. Le violazioni di formato emergono come AP-025 DeclarationDrift. |

AT-4 (attraversamento di percorso di composizione nella risoluzione di
`composes_with`) è delegato al caricatore di moduli; documentato per
completezza in [modellazione avversaria delle minacce](./red-team.md).

Questi nomi dispongono di dichiarazioni Verum e dei corrispondenti rami
`dispatch_intrinsic`. I controlli di allineamento incrociato, incluso
`crates/verum_kernel/tests/k_arch_v_alignment.rs`, possono rilevare derive
tra tali registri. L'allineamento non fornisce una prova di un teorema
annotato: il suo enunciato, le sue premesse e il suo termine di prova
richiedono comunque una verifica effettiva.

## 10. Lo strato di risoluzione transitiva dei pari {#10-the-transitive-peer-resolution-layer}

La maggior parte dei controlli ATS-V è *locale*: ispeziona la shape
dichiarata di un singolo cog rispetto al proprio corpo. Due controlli operano
a livello *inter-cog*: AP-019 `FoundationDowngrade` e AP-024
`TransitiveLifecycleRegression`. Entrambi percorrono il grafo
`composes_with`, ma gli attraversamenti si comportano diversamente dai
controlli locali per due aspetti:

1. **Il grafo viene costruito incrementalmente.** La shape `@arch_module(...)`
   analizzata di ciascun cog viene registrata mano a mano che viene
   compilata, costruendo un registro dei pari con ambito di sessione. Un pari
   non registrato quando il risolutore viene eseguito viene saltato
   silenziosamente (nessun falso positivo). L'architettura a singolo passaggio
   è preservata.
2. **L'attraversamento è sensibile alla profondità.** La deriva diretta a un
   salto è già intercettata dal controllo standard di risoluzione dei pari. Lo
   strato transitivo si spinge *più in profondità* — solo profondità `≥ 2` —
   producendo così una classe diagnostica strettamente distinta.

### 10.1 L'attraversatore transitivo {#10-1-the-transitive-walker}

Un attraversatore depth-first itera il grafo dei pari a partire da un cog
iniziale, visitando ogni cog raggiungibile con prevenzione dei cicli e un
fusibile di profondità di **32** salti (sufficiente per ogni grafo reale
osservato). Ogni visita trasporta il `path` percorso, la `shape` del cog
visitato e la `depth` corrente; i chiamanti filtrano per `depth ≥ 2` per
isolare la classe transitiva.

Due adattatori di policy utilizzano l'attraversatore:

- `resolve_transitive_lifecycle_regressions` — segnala qualsiasi pari
  raggiungibile il cui `Lifecycle.rank()` sia strettamente **inferiore a**
  quello del cog iniziale (`Theorem(6) > ... > Retracted(0)`), esponendo la
  tupla `(intermediate, terminal, regressed_lifecycle)`.
- `resolve_transitive_foundation_downgrades` — segnala qualsiasi pari
  raggiungibile la cui `foundation` sia distinta e mutuamente non sussunta
  rispetto alla fondazione del cog iniziale, esponendo la tupla
  `(peer, peer_foundation, self_foundation)`.

Entrambi gli adattatori sono *funzioni pure* sullo snapshot del registro dei
pari — rieseguibili, deterministiche e idempotenti.

### 10.2 Collegamento nella pipeline di audit {#10-2-wiring-into-the-audit-pipeline}

La fase ATS-V di ciascun cog invoca i due adattatori rispetto al registro dei
pari della sessione, popolando due nuovi campi del contesto diagnostico. I
normali emettitori di AP-019 e AP-024 li consumano poi insieme ai risultati
sugli archi diretti, così che il report di audit di un singolo cog contenga
sia le violazioni immediate sia quelle transitive.

Il percorso rapido per attributo (usato quando non è disponibile alcun
registro dei pari) lascia questi campi vuoti: le asserzioni inter-cog sono
supportate solo nel punto di ingresso consapevole del registro che acquisisce
uno snapshot del grafo dei pari prima di risolvere.

### 10.3 Verifica dello strato {#10-3-verifying-the-layer}

La suite dei vincoli incrociati include quattro vincoli dedicati a questo
strato; si veda
[Test di vincolo incrociato §7](./cross-side-pin#7-transitive-peer-walker-pins)
per il contratto completo.

Si noti che `verum audit --arch-discharges` esegue il dispatch delle 20
`arch_intrinsics` statiche ed enumera `AntiPatternCode::full_list()` senza
attraversare i grafi per singolo cog; la risoluzione transitiva del ciclo di
vita e della fondazione viene eseguita tramite `verum_kernel::arch_transitive`
durante i passaggi di compilazione consapevoli della sessione (`phase_ats_v`),
mentre `verum audit --arch-corpus` riporta riepiloghi delle violazioni per
singolo cog (`{"code", "name", "summary"}`) sul corpus analizzato.

### 10.4 Riuso dell'attraversatore {#10-4-reusing-the-walker}

Gli anti-pattern inter-cog che richiedono un attraversamento sensibile alla
profondità possono condividere questo attraversatore affinché la prevenzione
dei cicli e il limite di profondità di 32 salti restino uniformi in tutto il
catalogo di audit:

- AP-018 `MissingHandoff` — ispeziona gli archi diretti alla ricerca delle
  capability dei pari richieste ma assenti da `exposes`; i passaggi transitivi di
  capability attraverso cog intermedi sono al di fuori del suo controllo sugli
  archi diretti.
- AP-022 `CapabilityLaundering` — esegue un proprio attraversamento
  multi-salto sulla catena dei privilegi anziché condividere l'attraversatore
  transitivo dei pari.

Gli adattatori che necessitano solo della *prima* violazione possono
cortocircuitare l'attraversamento — un'ottimizzazione utile per grafi dei
pari ad alto fan-out.

## 11. Riferimenti incrociati {#11-cross-references}

- [Panoramica degli anti-pattern](./anti-patterns/overview.md) — il catalogo
  da 46 pattern consumato dal gate `--arch-discharges`.
- [Modellazione avversaria delle minacce](./red-team.md) — esposizione
  dettagliata dei vettori di attacco AT-1..AT-10 e delle relative chiusure.
- [Test di vincolo incrociato](./cross-side-pin.md) — disciplina di
  allineamento kernel ↔ Verum che impedisce derive nel catalogo degli
  scarichi.
- [Superficie di operazionalizzazione](./operationalisation.md) — gli helper
  a dati puri citati dai report di audit.
- [Ragionamento controfattuale](./counterfactual.md) — il motore sottostante
  al gate `--counterfactual`.
- [Aggiunzioni](./adjunctions.md) — il riconoscitore per il gate
  `--adjunctions`.
- [Verifica → gate di solidità](../verification/soundness-gates.md) — la
  formalizzazione a livello di predicato di ciascun gate.
- [Verifica → kernel fidato](../verification/trusted-kernel.md) — la base
  fidata rispetto alla quale verificano i gate kernel-recheck e
  differential-kernel.
- [Tooling → CLI](../tooling/cli.md) — la superficie CLI completa di
  `verum audit`.
