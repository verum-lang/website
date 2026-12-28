---
sidebar_position: 14
title: Pipeline di verifica
description: "Il sottosistema di verifica SMT — VCGen, routing, portfolio, estrazione delle prove e confine di replay, caching e API di controllo del kernel fidato."
locale: "it"
canonicalId: "architecture/verification-pipeline"
canonicalSha256: "0f0cdf1f6012a593"
slug: "/it/docs/architecture/verification-pipeline"
---

# Pipeline di verifica {#verification-pipeline}

Questa pagina documenta l'architettura interna del **sottosistema di
verifica SMT** di Verum per gli sviluppatori del compilatore. Il
sottosistema ha due punti di invocazione nella pipeline di compilazione:

:::note{title="La scelta del solver è un dettaglio implementativo"}
Lo strato del linguaggio comunica con un backend SMT astratto tramite il
trait adattatore `SmtBackend`. Il compilatore instrada gli obblighi verso
uno o più adattatori di solver attraverso il router delle capacità; le
selezioni specifiche degli adattatori sono un dettaglio implementativo
interno, non fanno parte del contratto del linguaggio Verum.
:::

- **Fase 3a — verifica dei contratti** — assolve i letterali
  `contract#"..."` prima che il type checker esamini la funzione
  annotata.
- **Fase 4 — verifica di raffinamento / dipendente** — viene eseguita
  come sotto-fase dell'analisi semantica (il `DependentVerifier`),
  raccogliendo gli obblighi dei tipi di raffinamento, le clausole
  `ensures` / `requires` e gli invarianti di ciclo.

I risultati di entrambe fluiscono nella generazione di codice VBC (bytecode Verum) della
Fase 5 come suggerimenti per la promozione di livello e per
l'eliminazione dei controlli sui limiti. Per il modello rivolto
all'utente, vedere **[Verifica graduale](/it/docs/verification/gradual-verification)**;
per la politica di selezione del solver, vedere **[Routing SMT](/it/docs/verification/smt-routing)**.

## Avvio rapido {#quick-start}

Esegui un singolo modulo che esercita end-to-end la raccolta degli obblighi, la codifica SMT e lo scarico dei teoremi:

```verum
/// Single-file target exercising obligation collection, SMT encoding, and proof checking.
fn safe_sub_clamped(a: Int, b: Int) -> Int
    requires a >= 0 && b >= 0 && a <= 1_000_000 && b <= 1_000_000
    ensures result >= 0 && result <= a
{
    if a >= b { a - b } else { 0 }
}

theorem sub_clamped_zero_right(a: Int)
    requires a >= 0 && a <= 1_000_000
    ensures a - 0 == a
{
    proof by auto
}

fn main() {
    assert_eq(safe_sub_clamped(10, 3), 7);
    assert_eq(safe_sub_clamped(3, 10), 0);
    print(f"verification-pipeline safe_sub_clamped(10, 3) = {safe_sub_clamped(10, 3)}");
}
```

## Panoramica delle sotto-fasi {#sub-phase-overview}

La numerazione interna (5.1–5.7) seguente corrisponde agli stadi interni
propri del sottosistema — il lavoro del solver, non le fasi pubbliche
della pipeline.

| Sotto-fase | Stadio                                      | Riepilogo                                                                               |
|------------|---------------------------------------------|-----------------------------------------------------------------------------------------|
| **5.1**    | Raccolta degli obblighi                     | tipi di raffinamento, `requires` / `ensures`, invarianti di ciclo, suggerimenti CBGR    |
| **5.2**    | Codifica SMT                                | `verum_smt::expr_to_smtlib` + iniezione delle definizioni riflesse                      |
| **5.3**    | Router delle capacità                       | classificazione delle teorie → adattatore / portfolio                                   |
| **5.4**    | Esecutore                                   | sincrono / portfolio / validazione incrociata, timeout per singolo obbligo              |
| **5.5**    | Estrazione delle prove e confine di replay  | estrazione diagnostica dei log del solver; il kernel rifiuta tracce SMT opache (`UnsupportedSmtCertificate`) |
| **5.6**    | Caching                                     | impronta SMT-LIB → risultato, `target/smt-cache/`                                       |
| **5.7**    | Elim. limiti e suggerimenti CBGR            | informa la generazione di codice VBC della Fase 5 e la monomorfizzazione della Fase 6 sugli accessi agli array dimostrabilmente sicuri e sui livelli dei riferimenti |

```mermaid
flowchart TD
    IN[["TypedAST<br/>(dalla Fase 4)"]]
    S1["5.1 · Raccolta degli obblighi<br/><i>raffinamenti, ensures/requires,<br/>invarianti di ciclo, suggerimenti CBGR</i>"]
    S2["5.2 · Codifica SMT<br/><i>expr_to_smtlib + definizioni riflesse</i>"]
    S3["5.3 · Router delle capacità<br/><i>classificazione delle teorie →<br/>adattatore / portfolio</i>"]
    S4["5.4 · Esecutore<br/><i>sincrono · portfolio ·<br/>validazione incrociata · timeout</i>"]
    S5["5.5 · Estrazione delle prove e confine di replay<br/><i>estrazione log solver · confine esplicito del kernel</i>"]
    S6["5.6 · Caching<br/><i>impronta SMT-LIB → risultato</i>"]
    S7["5.7 · Eliminazione dei limiti e suggerimenti CBGR<br/><i>accessi sicuri agli array · livelli</i>"]
    OUT[["TypedAST annotato + evidenze di verifica"]]

    IN --> S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7 --> OUT
```

## 5.1 — Raccolta degli obblighi {#5-1-obligation-collection}

Attraversa il `TypedAST` (e il MIR del percorso di verifica dove abbassato) ed emette un `VerificationObligation` per
ciascuna asserzione logica che deve valere:

Ogni `VerificationObligation` trasporta un identificatore, un tipo (`kind`),
i binding visibili nello scope che ne formano il contesto, un predicato
obiettivo, lo span sorgente da cui è stato emesso e una modalità di
verifica (`runtime` / `static` / `smt` / `portfolio` / `certified`).

Due enumerazioni `ObligationKind` modellano gli obblighi trasportati attraverso
`verum_verification`:

- **`verum_verification::context::ObligationKind`**: `RefinementConstraint`,
  `MemorySafety`, `DataRaceFreedom`, `Precondition`, `Postcondition`,
  `LoopInvariant`, `Termination` e `Custom`.
- **`verum_verification::proof_validator::ObligationKind`** (forme canoniche
  di telemetria/diagnostica): `Precondition`, `Postcondition`,
  `InvariantEstablishment`, `InvariantPreservation`, `Termination`,
  `Assertion`, `Refinement`, `MemorySafety` e `UserGoal`.

| Kind | Origine |
|---|---|
| `RefinementConstraint` / `Refinement` | Un tipo di raffinamento come `Int { self > 0 }` o un confine di restringimento. |
| `Precondition` | Una clausola `where requires`. |
| `Postcondition` | Una clausola `where ensures`. |
| `LoopInvariant` / `InvariantEstablishment` / `InvariantPreservation` | Una clausola `invariant` su un ciclo. |
| `Termination` | Una misura di terminazione `decreases`. |
| `MemorySafety` | Un controllo di sicurezza CBGR / dei riferimenti. |
| `DataRaceFreedom` | Un controllo di sicurezza sulla concorrenza. |
| `Assertion` / `UserGoal` / `Custom` | Asserzioni esplicite e obiettivi di prova forniti dall'utente. |

Sorgenti: `verum_verification::context`, `verum_verification::proof_validator`
e gli hook in `verum_compiler::phases::verification_phase` e
`verum_types::infer` che emettono obblighi durante l'analisi del flusso.

## 5.2 — Codifica SMT {#5-2-smt-encoding}

`verum_smt::expr_to_smtlib` traduce le espressioni Verum in SMT-LIB
2.6. Il traduttore gestisce:

- Tipi primitivi → sort SMT (`Int`, `Real`, `Bool`, `Bitvector N`).
- Tipi di dati algebrici → `declare-datatypes` SMT.
- Predicati riflessi → `declare-fun` più un assioma definitorio
  quantificato universalmente (nessuna codifica ricorsiva).
- Istanziazioni generiche → sort SMT monomorfizzati.
- Tipi cubici / path → proiettati sul loro contenuto computazionale.

Iniezione delle definizioni riflesse: il sottoinsieme delle funzioni
riflesse raggiungibili dall'obbligo corrente viene raccolto (tramite
chiusura transitiva) e i relativi corpi vengono emessi come
`(define-fun-rec …)` prima dell'`(assert (not goal))` dell'obbligo.

## 5.3 — Router delle capacità {#5-3-capability-router}

`verum_smt::capability_router` classifica ogni obbligo in base all'uso
delle teorie. Il classificatore attraversa l'AST obiettivo e lo etichetta
con le teorie che tocca; il router mappa quindi l'insieme di teorie su una
scelta di adattatore.

| Forma AST incontrata                | Tag di teoria aggiunto |
|-------------------------------------|------------------------|
| Add / Sub / Mul                     | LIA                    |
| Mul di due non-costanti             | NIA (non lineare)      |
| Bit-and / Bit-or / Shift            | BV                     |
| Index / Length                      | Array                  |
| Concat / Matches                    | String                 |
| Forall / Exists                     | Quantifier             |

La mappatura dall'insieme di tag risultante alla scelta dell'adattatore
segue le regole seguenti. Il router non nomina alcun solver specifico —
sceglie l'adattatore con ranking più alto le cui capacità dichiarate
coprono l'insieme di tag. Quando è attiva la modalità portfolio, più
adattatori gareggiano tra loro.

| Insieme di tag                                   | Scelta dell'adattatore |
|--------------------------------------------------|------------------------|
| Sottoinsieme di `LIA ∪ BV ∪ Array ∪ Quantifier`  | L'adattatore più forte sull'aritmetica lineare. |
| Contiene `String` o `NIA`                        | L'adattatore più forte su tali teorie. |
| Contiene `FiniteModelFinding`                    | L'adattatore che dichiara il supporto al finite-model finding. |
| Altrimenti (e modalità portfolio attiva)         | Mette in gara gli adattatori disponibili in parallelo. |
| Altrimenti                                       | L'adattatore predefinito per ranking. |

## 5.4 — Esecutore {#5-4-executor}

Tre strategie di esecuzione:

| Modalità | Comportamento | Trigger |
|---|---|---|
| **Singola** | Invia all'adattatore di solver scelto dal router; attende il risultato | `@verify(formal)` |
| **Portfolio** | Entrambi i solver più ricerca di prova in parallelo; vince la prima risposta | `@verify(thorough)` / `@verify(reliable)` |
| **Validazione incrociata** | Portfolio più una tecnica ortogonale; richiede concordanza; errore in caso di disaccordo | `@verify(certified)` |

Timeout: predefinito 10 s (`10_000` ms) per obbligo, configurabile tramite
`verum.toml [verify] solver_timeout_ms`. Al timeout, la strategia di
fallback (`other-solver` per impostazione predefinita) ritenta con il
solver non preferito.

## 5.5 — Estrazione delle prove e certificazione {#5-5-proof-extraction-certification}

Quando l'estrazione delle prove è abilitata, `verum_smt::proof_extraction`
può richiedere oggetti di prova e core insoddisfacibili minimali da una
risposta `unsat` del solver e normalizzarli in alberi di prova diagnostici
strutturati per ispezione, caching ed esportazione.

:::caution{title="Confine di replay dei certificati SMT"}
I log di prova del solver sono **evidenze diagnostiche**, non certificati
di prova rieseguiti in replay dal kernel. In `verum_kernel`, `replay_smt_cert` e
`replay_smt_cert_with_obligation` validano la busta `SmtCertificate`
(versione dello schema, tag del backend riconosciuto, traccia non vuota,
tag della regola e hash dell'obbligo fornito dal chiamante) e poi
**rifiutano esplicitamente le tracce opache del solver con
`KernelError::UnsupportedSmtCertificate`**.

L'ispezione strutturale dei metadati del solver o delle citazioni di audit
senza una prova rieseguita indipendentemente della proposizione enunciata
produce `VerificationVerdict::StructuralOnly`, non l'assolvimento del
teorema. L'accettazione verificata automaticamente al di fuori del confine
di fiducia del solver utilizza termini di prova nativi chiusi controllati
da `verum_proof` (controllori duali a sostituzione e a normalizzazione per
valutazione `verum-native/1`); vedere
**[Confini di fiducia del kernel](/it/docs/architecture/trusted-kernel)**.
:::

**Cancellazione delle prove** (predefinita, controllata da `[codegen] proof_erasure = true`):
le dichiarazioni di prova e il contenuto di prova ghost vengono cancellati
prima della generazione di codice VBC della Fase 5, in modo che l'eseguibile
compilato non sostenga alcun costo di controllo delle prove a runtime.

## 5.6 — Caching {#5-6-caching}

**Chiave**: SHA-256 del testo della query SMT-LIB canonicalizzato più la
tupla di versione del solver e l'hash di configurazione.

**Archiviazione**: `.verum/verify-cache`, indicizzata per impronta
dell'obbligo, che memorizza l'esito della verifica
(`sat` / `unsat` / `unknown` / `timeout`) e i metadati associati.

**Invalidazione**:
- Modifica al testo dell'obbligo → nuovo hash, cache miss.
- Aggiornamento del solver o modifica della configurazione → mancata
  corrispondenza della tupla di versione / hash di configurazione, invalidazione.
- Manuale: eliminare `.verum/verify-cache` oppure eseguire `verum clean --all`.

L'accettazione da cache riutilizza i verdetti di verifica memorizzati per
obblighi invariati; non promuove un verdetto del solver SMT a una prova
nativa controllata dal kernel.

## 5.7 — Eliminazione dei controlli sui limiti e suggerimenti CBGR {#5-7-bounds-elimination-cbgr-hints}

I risultati del verificatore alimentano la generazione di codice VBC della
Fase 5 e la monomorfizzazione della Fase 6:

- **Eliminazione dei controlli sui limiti degli array**: se il solver
  dimostra `i < xs.len()` per ogni sito di chiamata, il controllo sui
  limiti viene rimosso prima della generazione di codice.
- **Promozione di livello dei riferimenti**: se l'analisi di escape + i
  risultati di raffinamento dimostrano che un riferimento `&T` non viene
  mai memorizzato oltre il proprio scope, viene promosso a `&checked T` —
  la generazione di codice emette `RefChecked` invece di `Ref`, a costo zero.
- **Elisione delle capability**: un `Database with [Read]` che non
  raggiunge mai un metodo che richiede `Write` omette il controllo delle
  capability.

L'output del sottosistema trasporta `VerificationPhaseResults`
(`BoundsEliminationResults`, `CBGROptimizationResults` e
`SmtVerificationResults`), consumato dalla generazione di codice VBC e dai
successivi passaggi consapevoli dei raffinamenti (`passes/cbgr_integration.rs`).

## Prestazioni {#performance}

La latenza di verifica varia notevolmente in base al frammento di teoria
e alla dimensione dell'obbligo:

| Frammento di teoria | Profilo di routing e costi |
|---|---|
| Solo `LIA` / `LIA + BV` | Frammenti decidibili lineari e a vettori di bit inviati all'adattatore primario per l'aritmetica lineare; tipicamente veloci entro i timeout predefiniti per query. |
| `LIA + String` | Instradato agli adattatori con supporto alle stringhe; il costo di ricerca cresce con i vincoli sulle stringhe e le interazioni di lunghezza. |
| Non lineare (`NIA`) | Instradato agli adattatori con supporto non lineare o a gare portfolio; sostanzialmente più costoso e sensibile ai budget di timeout. |
| Cubico / path | Decomposto dalla tattica cubica prima di consegnare i sotto-obblighi decidibili allo strato SMT. |

Misurare la distribuzione e i tempi effettivi per una specifica codebase
con `verum build --smt-stats`, `verum smt-stats`, oppure
`[verify].enable_telemetry` / `[verify].persist_stats`.

## Telemetria {#telemetry}

L'esecuzione di `verum build --smt-stats` (o l'abilitazione di
`[verify].persist_stats = true` in `verum.toml`) salva le statistiche
aggregate di routing e i tempi dei solver in `.verum/state/smt-stats.json`,
ispezionabile o azzerabile con `verum smt-stats [--json] [--reset]`.

Utilizzato per tarare il router delle capacità e rilevare regressioni
tra aggiornamenti del solver.

## Kernel fidato {#trusted-kernel}

La verifica dispone di percorsi di controllo distinti. Il calcolo nominato
`CoreTerm` è controllato da `verum_kernel`; i certificati chiusi
portatili utilizzano il più piccolo crate `verum_proof` (controllori duali
a sostituzione e a normalizzazione per valutazione `verum-native/1`, con
un confine di worker fuori processo), e l'elaborazione opt-in su sorgente
esatto utilizza `verum_source_proof`. Il replay indipendente in Lean copre
forme selezionate di certificati portatili. Un controllo riuscito in una
rappresentazione non stabilisce la copertura delle altre.

### API di controllo {#checking-apis}

| Punto di ingresso | Ruolo |
|---|---|
| `verum_proof::admission::replay` | Decodifica rigorosamente un `Judgment` `verum-native/1`, applica i limiti strutturali e richiede l'accettazione da parte di entrambi i controllori a sostituzione e NbE. |
| `verum_source_proof::replay` | Elabora una dichiarazione sorgente selezionata (`verum-source-pi-id/1` o `verum-source-finite/1`), delega a `verum_proof` e vincola hash SHA-256 e span del sorgente. |
| `infer` | Inferisce il tipo di un `CoreTerm` nominato dal relativo contesto e registro degli assiomi in `verum_kernel`. |
| `verify_full` | Controlla la formazione dell'obiettivo e confronta il tipo della prova con l'obiettivo nel frammento `CoreTerm` privo di induttivi. |
| `infer_with_inductives` | Inferisce con un registro esplicito di dichiarazioni induttive. |
| `verify_with_inductives` | Controlla la formazione dell'obiettivo e una prova rispetto a tale registro. |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | Valida una busta `SmtCertificate` e l'hash dell'obbligo fornito dal chiamante, quindi rifiuta le tracce opache del solver con `KernelError::UnsupportedSmtCertificate`. |

L'eliminazione induttiva ordinaria controlla la famiglia completa dei
rami, l'appartenenza dei costruttori, l'istanziazione dei parametri e le
ipotesi ricorsive. I costruttori portano con sé la dichiarazione di
appartenenza; una variabile locale con la stessa grafia non è un
costruttore. I campi ricorsivi provengono dalla dichiarazione prima della
sostituzione dei parametri. La ricorsione annidata richiede positività
stretta controllata dalla definizione del contenitore, anziché assunta dal
suo nome.

La conversione di tipo preserva il binding lessicale e distingue le
variabili libere da quelle legate. I parametri di tipo e i campi dei
costruttori devono rispettare l'universo della dichiarazione. Lo schema di
dichiarazione non fornisce un telescopio separato di parametri di universo
per ciascun parametro di tipo di dati.

Le dichiarazioni vengono controllate prima dell'ammissione. Le definizioni
trasparenti devono avere corpi chiusi e ben tipizzati rispetto ai loro tipi
dichiarati. Gli induttivi mutuamente dipendenti vengono ammessi
atomicamente dopo aver controllato i tipi dei campi, i limiti di universo,
lo scope dei parametri e la positività stretta rispetto a ciascun membro
del gruppo. I nomi di tipo sconosciuti sono errori. I registri mantengono
le identità delle dipendenze e rifiutano un ambiente successivo che
sostituisca una dipendenza con un'altra dichiarazione avente lo stesso nome.

L'eliminazione dei quozienti supporta mappe che rispettano la relazione
verso un tipo di risultato costante. `QuotElim` trasporta una prova
esplicita di `respect`: input in relazione devono produrre output uguali.
La formazione, l'introduzione, la funzione di caso e tale prova vengono
controllate nel kernel. Un motivo di quoziente genuinamente dipendente
viene rifiutato perché la coerenza del trasporto dipendente è al di fuori
delle regole supportate dal kernel. Il trasporto ordinario controlla che
il path metta in relazione i tipi e che il valore abiti il proprio tipo
sorgente.

### Base di calcolo fidata {#trusted-computing-base}

Un'asserzione di prova dipende dal controllore effettivamente invocato,
dalla sua implementazione e dal suo runtime, nonché da qualsiasi assunzione
fornita tramite il relativo contesto o registro degli assiomi. Il replay
indipendente aggiunge un controllo separato solo per l'esatto enunciato e
la rappresentazione di certificato che accetta. Il compilatore Rust, le
dipendenze collegate e l'ambiente di esecuzione restano parte del confine
di controllo nativo.

Tattiche, elaborazione e ricerca del solver sono intese a produrre
evidenze per il controllo. Il loro output, una voce di audit, una
diagnostica `VerificationVerdict::StructuralOnly` oppure un albero di prova
diagnostico ricostruito non costituiscono di per sé accettazione della
prova. Vedere [onestà delle prove](/it/docs/verification/proof-honesty)
per la distinzione tra evidenze e metadati di audit.

### Limitazioni attuali {#current-limitations}

L'eliminazione induttiva superiore è rifiutata perché l'API a termini
nominati non controlla l'evidenza di coerenza dei path richiesta. I dati
della relativa dichiarazione e firma non devono essere interpretati come
una prova induttiva superiore accettata.

Il calcolo portatile dei certificati supporta dichiarazioni induttive del
primo ordine, costruttori posseduti, induzione dipendente e definizioni
locali trasparenti. I suoi controllori a sostituzione e a normalizzazione
per valutazione e il controllore di riferimento indipendente in Lean
rieseguono in replay questo frammento. I campi ricorsivi diretti ricevono
ipotesi di induzione esplicite. I tipi dei campi di un costruttore possono
dipendere dai campi precedenti; la costruzione sostituisce i loro valori
effettivi e l'induzione preserva tali dipendenze inserendo ipotesi
ricorsive. I riferimenti a sé stessi e i riferimenti in avanti nei tipi
dei campi vengono rifiutati. Le famiglie indicizzate trasportano un
telescopio di indici controllato, indici risultato del costruttore e campi
ricorsivi diretti a indici espliciti. I loro motivi di induzione
quantificano sia sugli indici sia sui valori. I gruppi mutuamente
ricorsivi e la ricorsione annidata o a valori di funzione restano al di
fuori di questo frammento portatile. Le dichiarazioni nominate devono
essere tradotte e controllate; non diventano certificati portatili
automaticamente. L'eliminazione generale di record dipendenti e i controlli
su evidenze alterate vengono rieseguiti in replay da
`verification/certificates/check_dependent_constructors.py`. La conservazione
generale della lunghezza dei vettori indicizzati e i controlli su indici
malformati vengono rieseguiti in replay da
`verification/certificates/check_indexed_induction.py`.

L'introduzione di coppie dipendenti usa la famiglia attesa: per un
obiettivo `Σ(y : A). B(y)`, il controllore verifica il primo valore a `A`
e il secondo a `B(first)`. Questo tipo atteso si propaga attraverso
funzioni, argomenti, campi di costruttori, rami di induzione ed
eliminazione dell'identità. Un testimone accoppiato a un'evidenza su un
valore diverso viene rifiutato. Gli algoritmi portatili a sostituzione e a
normalizzazione per valutazione e il replay indipendente in Lean
controllano queste regole. Ciò non stabilisce la correttezza completa del
controllore né estende la grammatica supportata delle dichiarazioni
induttive.

Le famiglie attese raggiungono anche le introduzioni tramite definizioni
locali trasparenti, incluse catene di alias e usi al di sotto di binder
successivi. Ogni definizione viene controllata prima dell'uso, anche
quando inutilizzata. Ciò non raffina il tipo dichiarato del risultato di
una funzione arbitraria o di un'assunzione di contesto: questi mantengono
i propri tipi dichiarati. Normalizzare un'espressione non controllata
cancellerebbe obblighi rilevanti.

Il controllore di riferimento in Lean utilizza operazioni totali per
l'attraversamento dei binder, la sostituzione e la riduzione a testa debole
limitata dal carburante (fuel). Prove generali stabiliscono la composizione
dell'attraversamento, la cancellazione di lifting/lowering e la
sostituzione dopo l'inserimento di un binder fresco, inclusi i campi
annidati di tipi di dati. Queste prove riguardano le operazioni eseguibili
sui termini; la conservazione della tipizzazione, l'algoritmo di controllo
completo e la corrispondenza con l'implementazione Rust restano obblighi
separati. Il modulo di prova è `VerumExternalReplay.TermOperations`.

`VerumExternalReplay.TermScope` dimostra la conservazione dello scope sotto
estensione del contesto, lifting e sostituzione, e che ogni certificato
accettato dal verificatore di riferimento ha prova e obiettivo chiusi.
L'ammissione nativa e il replay indipendente controllano lo scope prima
della normalizzazione. Lo scope stabilisce che le variabili sono legate;
non stabilisce tipizzazione né correttezza logica.

`VerumExternalReplay.ReductionScope` dimostra che ogni riduzione a testa
debole limitata dal carburante conserva lo scope, incluse l'induzione
sui costruttori e le esecuzioni troncate.
`VerumExternalReplay.ReductionSemantics` collega ogni risultato
dell'evaluatore a una sequenza finita di passi espliciti beta, let, di
proiezione, di trasporto d'identità e di induzione. Le regole non
assumono la correttezza dell'evaluatore. L'esaurimento del carburante può
lasciare un termine riducibile, pertanto la raggiungibilità non implica la
normalità. Questi risultati non stabiliscono la conservazione della
tipizzazione né la corrispondenza con il controllore Rust.

I certificati della politica di esecuzione controllano inoltre l'identità
condizionale di azione e continuazione, la conservazione delle code
esterne, il rifiuto di credito dopo errore o unwind e la conservazione
della ricevuta attraverso l'interpretazione. Un'interpretazione fallita
resta inammissibile dopo trasformazioni successive. La conferma del
trasporto e l'idoneità al credito dell'esito sono fatti distinti. Queste
sono leggi generali del modello esplicito di politica, controllate insieme
a controlli di rifiuto su politiche alterate; la corrispondenza con il
codice applicativo, il consumo affine, la fedeltà dell'adattatore e la
consegna durevole restano obblighi separati. Il punto di ingresso
riproducibile è `verification/certificates/check_dispatch_contract.py`.

La località del supporto dei candidati è controllata come contratto
condizionale separato. Per un candidato valido fissato, preservare
l'appartenenza e i testimoni di supporto su un dominio ammesso non vuoto
preserva l'ammissione di quello stesso dominio. Il supporto temporale e
il supporto degli eventi possono avere testimoni differenti. La selezione
dall'insieme idoneo conserva l'appartenenza nell'universo completo delle
situazioni; il confronto di identità richiede lo stesso dominio e lo
stesso contesto di punteggio. Queste leggi a livello di predicato non
dimostrano soglie aritmetiche, confidenza statistica, completezza
dell'ottimizzatore o corrispondenza applicativa. L'espansione dell'universo
completo può cambiare il costo di selezione. Il punto di ingresso
riproducibile del controllore è
`verification/certificates/check_candidate_locality.py`.

La conservazione generale dell'esecuzione finita e dell'osservazione è
controllata usando questo frammento. L'enunciato richiede la commutazione
di passo a ogni azione ammissibile eseguita e preserva gli stati visitati,
la terminazione e i payload di rifiuto. Non stabilisce la selezione del
programma, l'apprendimento, gli effetti esterni effettivi o la
corrispondenza di un'implementazione arbitraria con tali premesse. Vedere
[certificati di traccia generali](/it/docs/architecture/differential-lean-checker#general-trace-certificates).

L'inizializzazione retrospettiva ha un criterio costruttivo: su ogni
fibra di storia raggiungibile occupata, lo stato interrogato ha un unico
valore compatibile se e solo se la query è costante su tale fibra. Nessun
valore è richiesto per una diagnostica irraggiungibile. Il raffinamento
trasporta l'intera famiglia degli stati compatibili conservando ciascun
testimone di storia; non seleziona un rappresentante arbitrario né
reimposta lo stato a un valore predefinito. Questi enunciati sono
dimostrati in `VerumExternalReplay.DiagnosticFactorization` e rieseguiti
nativamente tramite `verification/certificates/check_diagnostic_fibres.py`.
Il criterio di unicità non fornisce di per sé un algoritmo eseguibile di
ricostruzione.

Anche i trasporti esatti a un passo compongono: se ciascuna immersione
commuta con la propria esecuzione parziale tramite `Option.map`, allora
anche la loro composizione lo fa. La definitezza è conservata e
riflessa; l'iniettività della composizione richiede inoltre l'iniettività
di entrambe le immersioni. Queste leggi condizionali hanno dimostrazioni
dirette in Lean in `VerumExternalReplay.ExactTransports` e replay
portatile tramite `verification/certificates/check_exact_transports.py`.
Esse non verificano una grammatica di acquisizione, un learner,
un'implementazione o una generalizzazione empirica.

I programmi tipizzati finiti a registri hanno un teorema separato di
conservazione strutturale in `VerumExternalReplay.TypedPrograms`. I
riferimenti indicizzati dal contesto consentono input e registri
precedenti, inclusi risultati intermedi condivisi; liste di argomenti
eterogenee impongono la firma di ciascuna primitiva. La traduzione
espande ogni primitiva sorgente in un programma target finito, con
sostituzione che evita la cattura e concatenazione delle continuazioni.
Data la corrispondenza esatta di primitive e letterali, il teorema
preserva l'intero risultato di esecuzione `Option` su ogni input tradotto,
incluso il fallimento in un'istruzione il cui risultato è inutilizzato.

I sort sorgente e target possono differire, e più sort sorgente possono
mappare sullo stesso sort target. La rietichettatura dei registri
preserva le posizioni e i programmi espansi possono usare sort intermedi
esterni all'immagine di tale mappatura. La definitezza è conservata e
riflessa; la riflessione di un particolare risultato richiede inoltre una
traduzione dei valori iniettiva per quel sort risultato. Questi enunciati
coprono operazioni parziali deterministiche pure e programmi eager finiti.
Non stabiliscono effetti, esecuzione ricorsiva, costi di risorse o
corrispondenza tra compilatore e runtime. Il replay e i controlli su
prove alterate sono disponibili tramite
`verification/external/lean/check_typed_programs.py`.

`ProgramTotality` deriva condizioni esatte di successo da questa IR
tipizzata. Un certificato fornisce una precondizione di input e una
relazione di output; la sua precondizione più debole vale esattamente
quando l'evaluatore esistente restituisce un valore che soddisfa tale
relazione. Le prove sul dominio delle primitive compongono con i contratti
di continuazione e con la concatenazione dimostrata dei programmi. La
stessa condizione si applica attraverso il lowering a codice finito,
cosicché chiamate fallimentari inutilizzate, operandi non risolti e
chiamati assenti non possono scomparire da un argomento di totalità. Le
condizioni chiuse sono decidibili quando il predicato di output è
decidibile. Queste leggi coprono il codice eager finito; il completamento
nativo delle risorse, l'esecuzione ricorsiva e la corrispondenza
Branch/Fold richiedono prove separate.

Il calcolo portatile nativo controlla la stessa legge generale di
conservazione delle macro, inclusi i suoi corollari di definitezza e di
riflessione iniettiva dei risultati. Riferimenti indicizzati dal contesto,
ambienti eterogenei, sostituzione e concatenazione delle continuazioni
sono definizioni ordinarie controllate. Gli ambienti sono prodotti
dipendenti derivati; le prove usano l'induzione strutturale e il trasporto
d'identità senza assumere l'estensionalità delle funzioni. Sia gli
algoritmi nativi sia il controllore di replay indipendente in Lean
validano i certificati generati tramite
`verification/certificates/check_typed_programs.py`. Controlli su evidenze
modificate rifiutano le premesse di corrispondenza e iniettività omesse.
I controlli di esecuzione coprono sort sorgente fusi, sort intermedi solo
target, istruzioni fallimentari inutilizzate e cattura di registri.

Il certificato nativo quantifica su portatori di sort e di valori
nell'universo base; il teorema diretto in Lean consente livelli di
universo indipendenti. Questi sono risultati di conservazione del
modello. La corrispondenza con l'elaborazione del linguaggio sorgente e
con l'effettivo compilatore/runtime resta un obbligo separato. Un
produttore di certificati nominato non è l'elaboratore del linguaggio
sorgente Verum.

Gli osservatori parziali puri utilizzano uno stato iniziale,
un'operazione di aggiornamento e un'operazione di lettura separata. Il
replay concorda con il fold online su ogni storia finita ordinata di
eventi. La commutazione di stato iniziale, aggiornamento e lettura implica
la conservazione esatta dell'osservazione e la riflessione della
definitezza; questi trasporti compongono. I prodotti richiedono entrambi i
componenti: i loro domini di aggiornamento e lettura sono le intersezioni
dei rispettivi domini dei componenti. Una lettura indefinita non blocca
silenziosamente gli aggiornamenti di stato, e un prodotto in sospeso non
può restituire l'output di un solo componente.

Gli osservatori possono condividere l'esecuzione dell'aggiornamento quando
hanno stati iniziali uguali e aggiornamenti parziali deterministici puri
estensionalmente uguali sulla stessa storia ordinata.
`VerumExternalReplay/SharedUpdates.lean` dimostra che ciascuna lettura
separata riceve lo stesso stato risultante. Un aggiornamento fallito
conserva la posizione del primo fallimento, lo stato precedente, l'evento
di input e l'errore; l'accodamento di eventi non può cancellare o
sostituire tale rifiuto. Nomi, hash o output campionati uguali non
stabiliscono la premessa, e uno stato host mutabile nascosto la invalida.
Queste leggi giustificano la fattorizzazione del calcolo del modello;
l'ownership nativa, la pianificazione e i costi di risorse richiedono
comunque evidenze di corrispondenza indipendenti.

`VerumExternalReplay/SealedAppend.lean` vincola l'evidenza di accodamento
controllata alla sorgente, alle identità esatte della storia predecessore e
successore e alla lunghezza completa del prefisso. Contenuti uguali sotto
identità differenti non consentono il riutilizzo. L'evidenza mancante
seleziona la scansione esistente; l'evidenza discordante rifiuta il
confine. L'induzione su confini contigui accettati preserva la sorgente e
gli eventi originali. Continuare l'evaluatore di aggiornamento esistente
sul suffisso esatto ne preserva il risultato, incluso il primo rifiuto.
Queste leggi richiedono storie immutabili e un'uguaglianza degli eventi
legittima e stabile; un `Arc` non dimostra da solo nessuna delle due
premesse. La contabilizzazione del lavoro nativo e l'ownership trattenuta
restano controlli separati.

`VerumExternalReplay/PersistentEvents.lean` collega foreste immutabili di
chunk a liste ordinate di eventi. Ciascun ramo deve memorizzare in cache
il proprio conteggio esatto di eventi, e la lunghezza esterna di uno
snapshot deve uguagliare la somma sulle proprie radici. Sotto tali
invarianti, la consultazione di alberi e snapshot concorda con
l'indicizzazione di lista, incluso il confine finale. I merge con riporto
ordinati preservano il predecessore seguito dal nuovo suffisso; gli
accodamenti completati preservano i vecchi indici ed espongono gli indici
del suffisso all'offset corretto. Continuare l'evaluatore di aggiornamento
condiviso ne preserva pertanto il risultato e il primo rifiuto. Dimensioni
diverse dei chunk e fork trattenuti non modificano la sequenza di eventi.
Vincolare le identità degli eventi ai reali proprietari a runtime,
controllare le transizioni native e giustificare i limiti di bilanciamento
o di risorse sono obblighi separati. Queste leggi di rappresentazione non
sostituiscono il controllo pagato di uguaglianza del prefisso.

`check_persistent_history_export.py` controlla operazioni native congelate
di accodamento rispetto a questa rappresentazione, conservando le identità
esatte di snapshot, nodi e proprietari di input. Controlla i rifiuti per
lavoro, l'ordine di pubblicazione, l'indicizzazione e i conteggi dei
proprietari trattenuti; le capacità di archiviazione riportate sono
controllate solo come limiti inferiori. Campi del ciclo di vita mancanti
o schemi sconosciuti rifiutano il replay. Lo schema edge più ricco
controlla anche i proprietari restituiti dall'accodamento, il poisoning
dopo un unwind del contatore di lavoro, il comportamento di retry e i
confini misti di iteratori in avanti/indietro. Le etichette non fungono da
identità del proprietario; il tempo di vita del cursore segue le
operazioni registrate. Queste esportazioni finite usano origini astratte
e non stabiliscono l'ownership fisica a runtime, il comportamento di
panic arbitrario né la correttezza dell'intero motore.

`check_periodic_routing_export.py` controlla una proiezione separata di
routing automatico nativo: ogni azione fisica riceve al più il proprio
singolo lease di acquisizione, i confini periodici preservano il
proprietario in sospeso e un primo rifiuto di conservazione rimane
persistente (sticky). Le ricevute saldate devono conservare le concessioni
effettive e concordare con i totali del registro (ledger). Esecuzioni
native indipendenti coprono l'entitlement nullo, un materializzatore in
pausa e il rifiuto di capacità attraverso più finestre di conservazione.
Tali esecuzioni non hanno incumbent installati; non stabiliscono decisioni
di conservazione dell'incumbent o di danno, ownership nascosta della VM
né un teorema di raffinamento universale.

`VerumExternalReplay/ObservableLasso.lean` copre una traiettoria autonoma
a stati finiti che si chiude tornando a uno stato precedente. Per gli
stati `0..n-1` che si chiudono a `r`, la proiezione cronologica `i mod p`
preserva ogni transizione esattamente quando il periodo positivo `p`
divide `n-r`. Far corrispondere l'etichetta esatta di ciascuno stato
all'etichetta a `i mod p` preserva quindi tutte le osservazioni finite
attraverso il modello di esecuzione condiviso. È consentito un transitorio
interno invisibile: stati `0,1,2,1,2,…` con etichette `0,1,0` producono
il ciclo osservabile puro `0,1,0,1,…`.

Il minimo candidato valido è il minimo periodo positivo dell'intera
parola osservabile infinita. Viceversa, qualsiasi periodo osservabile
puro positivo implica che la lunghezza del ciclo grezzo è un candidato
valido, cosicché il rifiuto esaustivo della famiglia limitata di candidati
dimostra l'assenza di periodicità pura. La prova usa la periodicità sotto
resti e massimi comun divisori; non inferisce un periodo da un solo
campione finito. Un periodo osservabile arbitrario non minimale non deve
necessariamente dividere la lunghezza del ciclo concreto. L'uso nativo
richiede un portatore chiuso completo, etichette esatte immutabili e
corrispondenza con l'esecuzione effettiva di aggiornamento e lettura. Il
vincolo di revisione e l'ownership della pubblicazione corrente sono
obblighi aggiuntivi; questi risultati non stabiliscono il periodo di un
ambiente fisico né l'efficienza di acquisizione.

La costruzione dell'osservatore specializza il teorema dei programmi
tipizzati a righe eterogenee arbitrarie di input di eventi e query di
lettura. La sostituzione di registri rappresenta il binding esplicito degli
input, inclusi riferimenti ripetuti o riordinati. Sia i controllori nativi
sia il replay indipendente in Lean validano i certificati completi di
conservazione dell'osservatore su programma tipizzato e di definitezza
tramite `verification/certificates/check_partial_observers.py`. I teoremi
diretti in Lean e i controlli sulle prove causali vengono verificati
tramite `verification/external/lean/check_partial_observers.py`. Anche la
conservazione degli stati visitati riutilizza il modello di esecuzione a
raffinamento conservativo.

Ciascun teorema riguarda una storia ordinata dalla sua origine dichiarata.
Storie indipendenti non possono essere combinate sommando i loro stati
finali, e uno stato sufficiente per un osservatore non deve
necessariamente supportare un altro osservatore. Questi risultati assumono
la corrispondenza dichiarata di primitive pure e input. Non stabiliscono
un learner, un adattatore runtime concreto, la provenienza fisica degli
eventi o i costi di risorse. L'indefinitezza semantica e i budget di
controllo o di esecuzione esauriti sono distinti.

Il formato di esportazione dell'osservatore supportato può essere
controllato rispetto a questo modello con
`verification/external/lean/check_observer_export.py`. L'estrazione
preserva alberi di codice posseduti finiti, chiamate lessicali, arità
dichiarata degli operandi, ogni istruzione eager, output esplicito o
dell'ultimo registro e binding ordinati degli input. Il lowering utilizza
sostituzione controllata dei registri e concatenazione. Il modello
semantico concreto rappresenta aritmetica a 64 bit controllata,
impacchettamento troncante di byte e rifiuti esatti delle primitive. Le
classificazioni fornite di rifiuto delle primitive sono controllate
esplicitamente; un rifiuto di risorse non può essere sostituito
all'indefinitezza semantica.

Il modello operativo conserva le posizioni di arresto, i registri di
prefisso, i conteggi di dispatch e la contabilizzazione strutturale del
lavoro. L'ammissione dell'osservatore controlla l'interfaccia e la
larghezza dell'input, condivide la quota di dispatch tra letture e
aggiornamenti e addebita la selezione della radice separatamente
dall'esecuzione del corpo. Il teorema `execute_projection` in
`verification/external/lean/VerumExternalReplay/FiniteExecutionProjection.lean`
dimostra che ogni esecuzione finita che si completa o viene rifiutata
semanticamente ha lo stesso risultato parziale del lowering tipizzato. Uno
stop per esaurimento del budget non fornisce alcuna conclusione sulla
definitezza del calcolo puro.

Ogni uguaglianza esportata è controllata dal kernel Lean rispetto a uno
snapshot privato del modello. I report conservano le sorgenti delle prove,
identificano i byte di modello, esportazione e controllore e sottopongono
ad audit gli assiomi dei teoremi. Una riesecuzione fallita sostituisce un
verdetto precedente; solo un report completo con `status: verified`
stabilisce l'accettazione. Le osservazioni effettive possono pertanto
essere controllate per rifiuti esatti e lavoro cumulativo, inclusi i
fallimenti dopo che un corpo è stato completato. Questa contabilizzazione
modella il contatore limitato esportato e i contatori a 64 bit, con
binding validi e stati di budget raggiungibili. Non stabilisce
comportamento arbitrario del contatore, limiti fisici di tempo o memoria,
ownership esterna, comportamento di panic o provenienza degli eventi. La
conformità finita è distinta da una dimostrazione universale del runtime
esterno e dal replay di certificati nativi Verum.

Il modello del ciclo di vita in `VerumExternalReplay/ObserverOwnership.lean`
controlla l'identità dell'istanza prima dell'identità dello stato. Un
commit rifiutato conserva la preparazione originale e lascia invariata la
destinazione. Una nuova allocazione di stato invalida le preparazioni
precedenti anche quando il suo valore è invariato. Le letture conservano
il loro taglio immutabile; un fork ha un proprietario di istanza
indipendente. Collegare tali identità ad allocazioni attive e costruttori
privati è un obbligo esplicito dell'implementazione esterna; il modello non
stabilisce la sicurezza affine della memoria né il comportamento di panic.

`VerumExternalReplay/ObserverInstallation.lean` controlla il percorso di
installazione semantica: un prefisso ricevitore compatibile non contiene
lacune e viene rieseguito in replay dallo stato iniziale della
definizione. La storia trattenuta in conflitto sotto la stessa origine
viene rifiutata. I controlli strutturali di rifiuto preservano
l'ordinamento nativo: un taglio non valido precede i confronti di storia,
i confronti di training precedono quelli fresh e il primo conflitto
precede la prima lacuna. I tagli sono relativi alla nascita del linguaggio
di input nel journal; una posizione globale degli eventi non può sostituire
tale lunghezza relativa. L'ammissione, la fedeltà dell'origine e i rifiuti
di risorse a runtime restano obblighi separati.

`VerumExternalReplay/ExactNames.lean` dimostra che una tabella append-only
di chiavi esatte assegna nomi stabili e iniettivi all'interno di un unico
namespace condiviso. Una chiave può contenere sia l'input completo sia un
output strutturato arbitrario. I nomi esistenti restano disponibili al
raggiungimento della capacità; il rifiuto di una nuova chiave preserva la
tabella. I fork devono condividere il namespace affinché tali garanzie
si applichino tra i rami. Tabelle indipendenti possono assegnare lo stesso
numero a chiavi differenti, quindi etichette numeriche d'epoca uguali da
sole non stabiliscono una ownership comune. Queste sono leggi generali del
modello; le osservazioni congelate dell'implementazione sono controllate
separatamente.

`verification/external/lean/check_lifecycle_export.py` controlla
l'esportazione separata del ciclo di vita. Preserva valori strutturati
completi, identità sorgente tipizzate, storie ordinate e classi di identità
di allocazione trattenute. I proprietari ripetuti devono conservare le
proprie definizioni e i payload immutabili; nuovi fork e preparazioni
devono avere identità fresche. L'installazione viene rieseguita in replay
indipendentemente dal prefisso ricevitore. I controlli di denominazione
conservano la tabella condivisa tra le osservazioni e verificano gli
oneri di confronto e il comportamento di rifiuto.

Un'invocazione riprendibile può riportare `Suspended` con la sua fase di
osservatore, il motivo del rifiuto di lavoro o dispatch, il conteggio
cumulativo dei dispatch e la presenza esplicita dell'errore del contatore.
Il controllore del ciclo di vita preserva ciò come rifiuto di risorse
senza costruire un report di esecuzione. Controlla la monotonicità
osservabile del budget e limita il delta di dispatch della concessione
corrente mediante il conteggio cumulativo delle invocazioni. Questi
metadati non trasportano i frame, gli operandi o l'ownership trattenuti
necessari per riprendere. La correttezza della continuazione richiede
evidenze separate sulle transizioni di stato; il replay legacy
dell'esecuzione completata non la stabilisce.

`verification/external/lean/check_transfer_export.py` controlla il codice
trasferito rispetto alla scheda portatile originale e alla sua tripla
correlata dichiarata inizializzatore/aggiornamento/lettura. Il calcolatore
esatto dei punteggi preserva l'alfabeto completo congelato per ciascun
contesto, inclusi gli esiti non osservati, e raggruppa i figli in base ai
valori completi di lettura all'interno di ciascun contesto. Controlla il KT
figlio rispetto sia al KT genitore sia alla massima verosimiglianza
empirica del genitore, usando aritmetica esatta e soglie strette di
selezione e di rischio. La conferma confronta il punteggio congiunto con
il training e applica le soglie della famiglia originale; non richiede che
il punteggio solo fresh passi indipendentemente. Un ricevitore installato
deve aver acquistato il training e confermato la validazione congiunta;
ricalcolare correttamente una decisione negativa non stabilisce
l'ammissione.

Installazione e stato corrente sono confini di replay separati. Il
controllore esegue il fold del prefisso originale di installazione e della
storia corrente completa rispetto ai rispettivi tagli trattenuti, controlla
i prefissi immutabili e le evidenze successive e rifiuta uno snapshot
abbinato alla storia sbagliata. La pubblicazione effettua un fork
dell'osservatore installato, quindi il proprietario pubblicato differisce
dal proprietario di installazione trattenuto. Senza osservazioni delle
transizioni, questi controlli stabiliscono solo i valori ai punti estremi
e la separazione delle identità. Quando viene fornita la traccia nativa
originale, il controllore segue i commit di catch-up, il fork di
pubblicazione e le letture nel loro ordine effettivo. Ogni commit riuscito
deve consumare l'evento successivo della storia trattenuta. I suoi tagli
prima/dopo, i valori completi e il report di esecuzione del corpo esposto
devono concordare con il modello indipendente; transizioni mancanti,
identità riutilizzate e report modificati vengono rifiutati.

I report del corpo vengono rieseguiti in replay con lavoro sufficiente del
modello. Non ricostruiscono il budget di lavoro nativo né certificano i
costi di allocazione. L'adattatore inoltre non stabilisce la provenienza
fisica degli eventi, le transizioni rifiutate o non osservate, la validità
arbitraria del tempo di arresto né i limiti di ingresso sull'intero
alfabeto.

`VerumExternalReplay/RetainedExecution.lean` fornisce alla VM trattenuta
frame espliciti, scope lessicali, registri, prefissi di argomenti risolti
e fasi delle istruzioni. Un'unica vista sorgente immutabile fornisce il
dispatch, gli operandi e l'output selezionato di ciascuno scope.
L'adattatore posseduto a codice finito preserva queste osservazioni;
risolvere un'istruzione non copia la lista di istruzioni circostante.
L'esecuzione atomica, a fasi e senza contatore condividono le stesse
transizioni e la stessa interfaccia sorgente.
`RetainedExecutionTrace.lean` dimostra che i servizi completati a partire
dallo stesso stato e dalla stessa semantica fissata hanno stati finali e
risultati ordinati delle callback identici, indipendentemente dallo
slicing. Dimostra inoltre quote originali immutabili, utilizzo monotono e
contabilizzazione esatta attraverso le concessioni. I tentativi rifiutati
restano nella storia del servizio; le concessioni atomiche sottodimensionate
scartate non si sommano fino a un'istruzione ammessa. Queste sono leggi del
modello; la loro applicazione a un'implementazione richiede osservazioni
delle transizioni originali e un adattatore semantico esplicito.

`VerumExternalReplay/WorkDrain.lean` fornisce un contratto di terminazione
e composizione per un servizio che svuota una concessione di lavoro
esistente. Ogni callback che continua deve ridurre il lavoro rimanente
oppure abbassare un rango di fase trattenuto a lavoro invariato. I passi
pagati possono reimpostare il rango; i passaggi non pagati non possono
formare un ciclo. Una callback può invece cedere esplicitamente (yield),
preservando il proprio stato e restituendo il controllo senza dichiarare
il completamento. Concessioni nulle non invocano mai la callback, e gli
yield, i risultati completati e i rifiuti conservano esattamente il proprio
stato, il lavoro rimanente e gli effetti ordinati.

`GuardedDrain.lean` costruisce questo contratto di progresso a partire da
una guardia a runtime. Una callback in sospeso che aumenta il lavoro viene
rifiutata; una che non spende lavoro e non abbassa il proprio rango esegue
uno yield. La guardia conserva tutto lo stato, il lavoro e gli effetti
della callback e preserva i risultati già restituiti come ready/refused.
Non nasconde un contatore non valido tagliandone il valore. La
contabilizzazione del lavoro limitato richiede quindi comunque un
contatore monotono. Una codifica finita dimostrata del rango preserva il
confronto lessicografico di un ordinale limitato invertito, del livello del
ciclo di vita e della fase locale, senza aggiungere aritmetica
all'implementazione nativa. Invertire un ordinale illimitato non
fornirebbe lo stesso argomento di terminazione.

Il driver utilizza direttamente la callback fornita, senza un limite
arbitrario di iterazioni o un addebito extra per il ciclo esterno. Le
prove compongono invarianti delle callback, contabilizzazione e
corrispondenza delle transizioni, e rifiutano un'esecuzione troncata che
abbia ancora lavoro e progresso pendente. Applicare questo contratto a un
servizio nativo richiede evidenze per il suo rango di progresso e per ogni
callback effettiva, inclusi i rifiuti di risorse. Contatori finali uguali o
il replay del solo ciclo interno di punteggio non stabiliscono tale
corrispondenza. Il contratto inoltre non dimostra un limite di tempo reale
(wall-clock) né la terminazione all'interno di callback esterne.

`check_guarded_driver_export.py` controlla le osservazioni native congelate
del driver rispetto a `GuardedDrainTrace.lean`: ogni concessione di lavoro,
coppia lavoro/rango della callback e yield esplicito o esaurimento devono
seguire la guardia e preservare la continuità entro la propria concessione.
Una concessione nulla non può contenere una callback. Questi controlli
usano gli intervalli finiti di ordinale, livello e fase della
rappresentazione nativa esportata. La provenienza del sorgente e del
binario deve essere stabilita separatamente. I ritorni esterni ready e
refused seguono il ramo sorgente ispezionato; il pacchetto non osserva
separatamente tali valori di ritorno esterni. Le proiezioni di rango
omettono inoltre i payload delle transazioni trattenute, quindi questo
replay non stabilisce l'ownership completa del ricevitore o della VM.

`check_service_export.py` controlla le operazioni effettive dentro un
servizio trattenuto: completamento della validazione, gate di pubblicazione
pagato, preparazione del ricevitore e installazione. Ciascuna operazione
esportata deve raccordarsi con la proiezione completa dello snapshot del
suo predecessore. Il controllore esistente del driver verifica il consumo
di lavoro, il progresso di fase e l'arresto; i risultati esterni osservati
separatamente devono concordare con l'operazione finale. Le concessioni
nulle non contengono operazioni, e sia gli errori di pubblicazione sia i
ricevitori bloccati conservano i loro effettivi fatti di lavoro e
ownership.

L'adattatore controlla le identità di tentativo, definizione, pubblicazione,
ammissione della firma e livello installato all'interno di ciascuna
traccia. Discendenza fisica e ordinale restano fissi durante il servizio;
l'installazione fa avanzare l'epoca di output preservando il binding
sorgente originale. Le identità Arc sono etichette opache locali al
processo, pertanto esecuzioni indipendenti sono confrontate tramite una
ridenominazione biettiva all'interno di ciascuna traccia. L'esito di
pubblicazione supportato conserva una firma in attesa della propria
sorgente. Gli snapshot omettono payload della VM, stato di allocazione e
altre voci della coda; questi controlli stabiliscono la corrispondenza
esportata di controllo e ownership, non il raffinamento completo della VM,
la correttezza FIFO né la terminazione dentro una callback.

`check_preaction_export.py` controlla il confine di registrazione esposto.
Un predittore trattenuto deve concordare con le sue allocazioni di
query/evento, e la guardia nativa dello snapshot corrente deve concordare
con le identità di revisione e di punteggio appreso del predittore. I
proprietari sottoposti a fork restano distinti anche quando i loro valori
coincidono. `RetainedOwnership.lean` controlla ogni registrazione rispetto
al suo binding precedente: le allocazioni trattenute di campione, query,
evento e predittore non possono cambiare sotto la stessa chiave di
proprietario/invocazione. Una rimozione o sostituzione osservata ritira
tale binding, che non può riapparire in seguito. Queste proprietà
compongono lungo l'intera sequenza accettata di checkpoint, incluse le
osservazioni di proprietari non correlati. Le valutazioni registrate e
tardive vengono confrontate con registrazioni osservate in precedenza e
identità di invocazione completate. I checkpoint di invocazione forniti
devono seguire il modello di fase: l'annullamento e la consegna sconosciuta
non possono diventare completamento. Il modello fornisce un possibile
percorso di transizione tra i checkpoint; le fasi intermedie omesse non
vengono trattate come osservazioni.

L'adattatore controlla inoltre che i rifiuti esposti di invocazione e di
target preservino il runtime, la registrazione e la frontiera del
ricevitore. Il predicato nativo capture-match resta un'osservazione:
questo pacchetto non espone separatamente i suoi input di uguaglianza
degli slot e di presenza. Il costruttore privato della registrazione
collega il predittore al suo snapshot; controllare i campi esposti non
dimostra tale costruttore né l'allocatore. I payload delle transazioni in
sospeso, la pianificazione del roster, l'esecuzione della VM e l'aritmetica
dei punteggi richiedono evidenze proprie. Un'etichetta di fase da sola non
può stabilire l'ownership attraverso predizione, osservazione e
apprendimento.

`verification/external/lean/check_retained_execution_export.py` riesegue
in replay le osservazioni congelate della macchina nativa rispetto a
`RetainedNative.lean`. Controlla frame vincolati alla sorgente, operandi
risolti, ordine delle callback, guardie attive, ordine di ammissione,
addebiti di lavoro parziali e report di consumo. Le chiamate a primitive
interrotte conservano il proprio poisoning e il lavoro addebitato; nessun
valore di ritorno viene inventato per un unwind. Esecuzioni intere e a
fette devono condividere la sorgente effettiva, la semantica e l'autorità
di input prima che i loro stati finali e flussi di callback siano
confrontati.

`verification/external/lean/check_retained_invocation_export.py` estende
questo confine alla chiamata che lo racchiude. Controlla il taglio
trattenuto e l'ownership dell'input, i prefissi di binding pagati, la
quota originale immutabile, gli addebiti di dispatch per servizio, la
conservazione di un corpo completato attraverso lavoro di output negato e
la lettura selezionata o l'aggiornamento preparato. I valori di binding e
di output vengono rieseguiti in replay indipendentemente in Lean; le classi
di identità di allocazione e gli snapshot intermedi dei wrapper vengono
controllati dal protocollo di estrazione. Nessuno dei due controllori
autentica l'esportatore né dimostra la purezza arbitraria delle callback,
il successo dell'allocazione, il comportamento non osservato di
installazione e commit o la correttezza nativa universale.

`VerumExternalReplay/AffineService.lean` separa l'ownership trattenuta, un
risultato consumato e il poisoning. Le sue leggi generiche dimostrano che
i tentativi consumati preservano il risultato precedente e non possono
cambiare il payload o emettere effetti; il poisoning ha la precedenza sul
consumo. La classificazione degli errori è indipendente dall'ownership:
un fallimento terminale delle risorse consuma la chiamata, mentre la
sospensione a un limite originale immutabile conserva lo stato senza
promettere ulteriore progresso.

L'adattatore di invocazione preserva il difetto di stato terminale dello
schema originale e supporta esplicitamente lo schema corretto. I tentativi
terminali corretti conservano `AlreadyReturned`, `Undefined` o `Resource`
a seconda dei casi, senza lavoro, callback o pubblicazione ripetuti. Il
replay vincola i ritorni normali e le guardie di ingresso al modello del
ciclo di vita affine. Le osservazioni conservate esercitano i tentativi
attraverso la chiamata che li racchiude; non esercitano la guardia
consumata dell'invocazione diretta né ogni proiezione di classificazione e
riprendibilità. Tali rami necessitano di osservazioni native proprie. Il
superamento di questi replay finiti inoltre non sovrascrive eventuali
fallimenti nella più ampia esecuzione di integrazione del produttore.

`VerumExternalReplay/RetainedNames.lean` modella un confronto o
inserimento ammesso in una scansione esatta riprendibile di nomi. Il suo
invariante sul prefisso controllato sopravvive agli accodamenti sulla
tabella condivisa. Il lavoro negato preserva il cursore; la denominazione
riuscita proietta sull'interner esatto e preserva l'iniettività tra i rami.
Ciò richiede la stessa chiave completa e lo stesso proprietario del
namespace, aggiornamenti append-only serializzati, confronto esatto e
allocazione riuscita. Non stabilisce la corrispondenza con continuazioni
native senza le relative osservazioni di stato.

`verification/external/lean/check_retained_names_export.py` controlla
un'esportazione separata di cursori nativi di denominazione dopo la
valutazione del corpo. Concessioni di zero e di una unità sono controllate
rispetto alla transizione di scansione trattenuta. L'esportazione
trasporta le identità effettive di cursore e proprietario dell'input, la
query completa e il valore selezionato, il taglio nativo e il namespace
posseduto dal cursore. Accodamenti cronologici fratelli e concessioni di
capacità vengono controllati rispetto alla stessa tabella. Snapshot
mancanti, chiavi sostituite e progresso non osservato vengono rifiutati.
Questo confine copre la denominazione; non verifica la precedente
valutazione della VM né autentica le identità dei puntatori esportati. La
CI riesegue in replay le osservazioni congelate originali del cursore
nativo e rifiuta ownership di input, posizioni di scansione, risultati
fratelli, tabelle condivise e confini di capacità alterati. La query
trattenuta deve inoltre condividere il proprio proprietario nativo
effettivo dell'input e i contenuti completi con la chiamata che ha prodotto
il valore selezionato.

L'adattatore semantico dell'osservatore acquisito modella operazioni
controllate a 64 bit, tracce di eventi dalla più vecchia alla più recente,
query ed esiti strutturati. La capacità della traccia primitiva è un
rifiuto di risorse; i dati mancanti sono indefinitezza semantica. Controlli
sintetici positivi e di esportazione corrotta validano il controllore
stesso. L'accettazione di un'implementazione richiede che la sua
esportazione congelata effettiva e le identità registrate del produttore
superino il replay; quei controlli da soli non sono evidenze a runtime.
Il confine esclude fallimenti dell'allocatore, contatori arbitrari, target
a 32 bit, correttezza dell'apprendimento e iscrizione predefinita.

Le versioni dell'adattatore sono esplicite. `AcquiredV1` mantiene il
formato eventi legacy; `AcquiredV2` richiede un campo opzionale `pose` su
ogni evento e supporta `Unit`, `Zero`, `EmptyTrace`, `Identity`,
`EventPose` e `QueryPose`. Una posa storica assente produce un rifiuto per
dati mancanti, mentre uno zero presente è un valore. Versioni, primitive,
campi sconosciuti e combinazioni di versioni non supportate vengono
rifiutati; i nuovi campi non vengono mai inferiti dallo stato live
corrente.

`VerumExternalReplay/SensoryPort.lean` specifica gli snapshot sensoriali
immutabili come schema esatto e byte del corpo catturati con
l'osservazione. La presenza della porta fa parte dell'identità
dell'interfaccia; il contenuto del payload resta dato ordinario. Un payload
vuoto presente differisce da una porta assente. Le letture di eventi e
query espongono gli stessi byte catturati, e un flag di interfaccia
contraffatto non può fabbricare dati mancanti. Il modello supporta la
lunghezza in byte e l'accesso indicizzato senza interpretare lo schema né
recuperare contenuto da una chiave compatta.

Le prove preservano i valori catturati sotto futuri accodamenti di storia
e stabiliscono l'accordo tra aggiornamenti online e replay sugli eventi
completi. L'installazione rifiuta un payload o una presenza modificati
anche quando i campi scalari più vecchi coincidono.
`verification/external/lean/check_sensory_export.py` riesegue in replay
esportazioni congelate del ciclo di vita sensoriale nativo con una
definizione esplicita `AcquiredV3`. Il formato usa `sensory: true` per una
porta sorgente presente e un oggetto schema/body per un payload catturato;
porte e payload assenti omettono il campo. False espliciti, null, valori
non byte e campi sconosciuti vengono rifiutati. L'adattatore preserva i
metadati di interfaccia contraffatti in modo che il modello debba
riprodurre il rifiuto per dati mancanti riportato. Gli adattatori legacy
mantengono il loro vocabolario chiuso.

Le esportazioni congiunte selezionano lo stesso adattatore esplicito per
inizializzazione, grammatiche strutturali, programmi materializzati, stati
trattenuti e replay della storia. `AcquiredV3` supporta anche porte
ordinarie senza dati sensoriali e la primitiva controllata `Succ`;
dichiarare `AcquiredV2` non autorizza tale primitiva. La denominazione
strutturale e indicizzata può trasportare `declared_triples: null`, ma una
dichiarazione di famiglia correlata non nulla richiede il proprio
adattatore. I campi sconosciuti restano errori.

La sezione di replay fisico trasporta una definizione e si collega alla
prima installazione riuscita. La verifica controlla il prefisso completo
della storia installata, il fold del suffisso dallo stato installato, il
fold completo dall'inizializzatore e l'uguaglianza degli stati semantici
live e rieseguiti in replay riportati. I rifiuti per storia modificata
conservano la richiesta di installazione completa. Laddove l'esportazione
omette i tagli d'istanza prima/dopo, non fornisce evidenze di
conservazione del frame live. I valori di replay fisico non hanno
identificatori di proprietario separati; payload uguali non stabiliscono
identità nominale. L'ownership è controllata attraverso le operazioni del
ciclo di vita che forniscono effettivamente tali identificatori. Questi
controlli finiti e le leggi universali del modello non stabiliscono la
tempistica di cattura nativa del dispositivo, l'ownership dell'allocatore
né la corrispondenza per esecuzioni native arbitrarie.


`VerumExternalReplay/SignatureCatalogues.lean` separa la pubblicazione
immutabile delle firme dalla selezione specifica del consumatore delle
chiamate iniziale, di aggiornamento e di lettura. L'identità sorgente e
la semantica di esecuzione devono concordare prima che qualsiasi fase
venga inclusa. Una discrepanza di porta può escludere aggiornamento o
lettura pur conservando l'inizializzatore. Le leggi di proiezione
universale preservano l'ordine e le identità esatte di firma e corpo;
numeri di versione uguali o programmi stampati uguali non possono
sostituire i proprietari nominali.

`verification/external/lean/check_signature_catalogue_export.py` riesegue
in replay indipendentemente le transizioni di catalogo esportate.
Controlla l'attraversamento del genitore, gli indici di fase, l'identità
del corpo, l'arità, il lavoro pagato, il rifiuto di capacità e il passaggio
al costruttore. Una continuazione deve iniziare a uno stato trattenuto
osservato sotto la stessa sorgente, semantica e porte; la capacità può
aumentare al retry. Un passaggio riuscito richiede un catalogo completo e
non preso e modifica solo il proprio stato di presa. I fallimenti di
allocazione non sono modellati come rifiuti di capacità.

Il report di replay separa gli eventi di catalogo controllati dagli eventi
non controllati di pubblicazione, collegamento, accodamento, congelamento
ed esecuzione. La sua evidenza finita non stabilisce un'esecuzione
arbitraria della VM né l'ammissione empirica. L'esportazione conserva i
proprietari di firma e corpo ma non identifica ciascuna istanza mutabile di
libreria dopo il completamento dell'attraversamento. Di conseguenza,
valori di stato trattenuti corrispondenti non possono autenticare
l'ownership tra istanze distinte con contenuti identici.



`VerumExternalReplay/SourceCalibration.lean` modella la calibrazione
posseduta dalla sorgente, i controlli di preflight limitati e l'ownership
dei token preparati. La sua relazione di rappresentazione confronta
l'appartenenza al supporto preservando i metadati esatti di sorgente,
revisione e proprietario; mappe native ordinate non devono necessariamente
uguagliare liste ordinate per inserimento.

`verification/external/lean/check_source_calibration_export.py` controlla
le transizioni di profilo congelate, i rifiuti tipizzati di preflight, gli
snapshot immutabili delle dichiarazioni e lo stuttering del servizio. La
sua esportazione di calibrazione versionata aggiunge ordinali di
prenotazione prospettica e identità delle righe di apertura. Il modello di
prenotazione esistente controlla che la dichiarazione spenda l'ordinale
successivo prima dell'acquisizione in ingresso, che i tentativi trattenuti
lo preservino e che le osservazioni fisiche non allochino né rimborsino
uno sguardo (look). Le righe di apertura devono seguire il confine di
calibrazione congelato nell'ordine sorgente. Lo schema legacy rimane
stretto e non fornisce alcuna evidenza di questo tipo. Queste sono
proiezioni dei proprietari visibili della scoperta; non stabiliscono un
inventario globale dei rischi, l'identità effettiva di allocazione né la
fedeltà del payload delle righe. Gli stati iniziali sono confini forniti.
Il report identifica separatamente le proiezioni mancanti dello strato di
taglio, i token preparati e le spine del materializzatore: il solo accordo
sul profilo non può stabilire l'ownership o la causalità di tali
operazioni. La contabilizzazione logica del lavoro non dimostra
l'attraversamento esatto dello snapshot. Questi controlli stabiliscono la
corrispondenza finita per la proiezione dichiarata, senza dimostrare
l'agenda completa dell'osservatore né la validità statistica.


`VerumExternalReplay/ActionCapture.lean` separa l'osservazione dell'esito
di un'azione da una successiva osservazione di nascita ripresa. Ciascuna
ha una presenza opzionale indipendente; i dati terminali mancanti non
possono essere ricostruiti dallo stato corrente o ripreso. Un'azione
fallita può fornire un esito solo quando il suo terminale appartiene alla
stessa operazione d'azione e ha scope d'azione. Il fallimento originale,
incluso il dettaglio diagnostico, rimane un fallimento. I dati ripresi
richiedono un risultato terminale riuscito con ripresa; non trasformano un
riavvio fallito in successo.

Il target semantico completo conserva il genere di esito osservato e i
byte esatti di schema/body. Lo stato di ripresa è separato. Il successore
continuativo è l'esito per un passo o un rifiuto ordinario, la nascita
distinta per un riavvio riuscito, e assente dopo un fallimento o un
terminale arrestato. Una guardia del successore confronta esattamente due
osservazioni presenti. Il superamento con dati mancanti non stabilisce
alcuna uguaglianza e non fornisce alcun byte mancante.

Il modello conserva il taglio di dispatch e l'osservazione pre-azione
separatamente dal completamento. Rifiuta il collegamento per un'azione
differente e deriva la query solo dalla richiesta trattenuta. L'avvio di
un'invocazione azzera il precedente slot di cattura, anche quando il valore
dell'azione si ripete. La richiesta conserva il valore completo dell'azione;
una query sensoriale utilizza un codificatore di byte fornito
esplicitamente. Ciò non stabilisce la serializzazione iniettiva di tipi
d'azione arbitrari.

`VerumExternalReplay/ActionTargetWire.lean` codifica il genere di esito ed
entrambi i campi sensoriali delimitati da lunghezza. Il suo decodificatore
è un'inversa sinistra per i campi le cui lunghezze rientrano in interi
senza segno a 64 bit, dimostrando che codifiche uguali implicano target
semantici uguali. Ogni materializzazione riuscita decodifica al target
originale e rientra nella capacità esplicita totale in byte. È
supportato l'intero alfabeto di byte; i campi vuoti restano distinti dalle
osservazioni assenti. Il successo dell'allocazione nativa è un obbligo
separato.

`verification/external/lean/check_action_capture_export.py` riesegue in
replay osservazioni strutturate congelate di costruttori ed esecuzioni.
Controlla l'accettazione del costruttore o il rifiuto esatto, ogni campo
di cattura restituito, i byte del target o il rifiuto per dati mancanti,
l'azione a valori di byte inviata, la query sensoriale pre-azione
trattenuta e i byte effettivi in ingresso. Stadio, contesto e causa del
fallimento vengono preservati come dati. Il caricatore JSON condiviso
rifiuta chiavi duplicate e costanti numeriche non JSON come `NaN` e
`Infinity`, anche nei metadati al di fuori di una proiezione del modello.
Il decodificatore rifiuta campi sconosciuti, risultati ambigui e
osservazioni di capacità dell'allocatore per le quali questa esportazione
non fornisce alcuna evidenza.

Queste osservazioni finite non stabiliscono la tempistica della cattura
nativa, l'uguaglianza legittima per tipi d'azione arbitrari,
l'azzeramento effettivo dello slot, le chiamate alla guardia del
successore né la fedeltà fisica dell'adattatore. Le corrispondenti leggi
generali del modello restano subordinate a tali obblighi implementativi.
Né il formato wire né il replay stabiliscono una regola decisionale sulle
previsioni o la normalizzazione su un sottoinsieme ricordato di possibili
esiti.

`verification/external/lean/check_joint_export.py` accetta un'esportazione
separata congiunta del produttore. Ricalcola l'inizializzatore originale e
il report di esecuzione, lo stato del prefisso ricevitore, la transizione
di fork e il replay completo. Controlla la ricevuta nominale trattenuta
della definizione, la coerenza originale di famiglia/indice/sguardo e la
contabilità aritmetica esatta Uniform o Kraft, preservando l'autorità
dichiarata del candidato. I grandi interi nativi conservano la loro
rappresentazione decimale canonica; non vengono mai arrotondati a un rango
in virgola mobile o a dimensione di macchina. Le parole di codice
strutturali e i metadati del profilo di ammissione sono conservati
esplicitamente. Lo schema congiunto originale preserva tali parole senza
asserire una corrispondenza di programma. Lo schema a testimone
strutturale include gli effettivi cataloghi immutabili, gli indirizzi
posseduti, gli indirizzi nativi decodificati ed entrambi i programmi
materializzati. `VerumExternalReplay/StructuralNames.lean` ricalcola
indipendentemente la decodifica a lunghezza gamma e a larghezza fissa, la
codifica e la materializzazione. Il replay controlla i cataloghi completi,
gli scope degli operandi, le radici selezionate e le librerie catturate,
quindi vincola i risultati ai programmi acquisiti di inizializzazione,
aggiornamento e lettura. I nomi che superano la decodifica nello stesso
catalogo immutabile hanno indirizzi strutturali unici. Questi controlli
non dimostrano la corrispondenza degli indici di enumerazione, la
cardinalità della grammatica, la sommabilità Kraft, i costi esatti del
contatore di audit, l'ammissione statistica né la valutazione delle tariffe
in virgola mobile. Una nuova dichiarazione fidata è una nuova premessa del
produttore, non una prova di indipendenza da evidenze precedenti. La CI
riesegue inoltre in replay un'esportazione nativa congelata dall'acquisizione
automatica ordinaria, controllando il suo inizializzatore originale, la
ricevuta di autorità trattenuta, la storia del ricevitore e l'accordo tra
fork, esecuzione live e replay completo. Le storie lunghe compongono
uguaglianze di transizione controllate dal kernel senza ampliare i limiti
delle prove. Questa evidenza copre il produttore identificato e le
osservazioni esportate; i controlli sintetici da soli non stabiliscono la
corrispondenza nativa, e il comportamento congiunto di lettura non è qui
esportato.

`CompositionalFamily` dimostra un conteggio esatto per uno spazio finito
privo di duplicati di alternative di istruzione, scelte di operandi, nomi
di programmi figli e registri di output. Un ramo include entrambe le
famiglie figlie; un fold include la propria famiglia di corpi completa. I
conteggi usano prodotti e somme senza enumerare ogni nome. Le dipendenze
devono precedere la dichiarazione genitore, e i proprietari ripetuti, i
figli mancanti e le larghezze dei corpi incompatibili vengono rifiutati. La
condizione di ramo aggiunta deve rientrare nella larghezza nativa
dell'indice di input, anche quando una famiglia figlia è vuota. Prima di
proiettare le arità, un costruttore controllato generico verifica identità
di primitive uniche, valori letterali unici e un insieme non vuoto di
alternative di istruzione. La sua specifica dimostra sia le condizioni di
accettazione sia quelle di rifiuto. Primitive distinte possono condividere
un'arità; le chiamate catturate restano alternative distinte anche quando
i loro corpi sono uguali, in accordo con il contratto nativo di
dichiarazione. `check_compositional_census.py` controlla questo censimento
delle dichiarazioni e il denominatore dello sguardo pagato Uniform rispetto
a un'esportazione nativa congelata di acquisizione. Il suo codec sorgente
preserva le identità delle primitive del produttore e i valori completi
Bit/Sequence e valida la struttura dei programmi catturati. Altri
vocabolari di primitive e valori richiedono un proprio codec vincolato alla
sorgente. Questi controlli non stabiliscono che i programmi catturati siano
eseguiti con successo, né la mappatura dagli indici nativi di enumerazione
alle parole di codice, la correttezza del codec di parole, l'esecuzione
della VM Branch/Fold, i limiti di risorse né la qualità dell'acquisizione.
Questi richiedono evidenze di corrispondenza separate.

`DeclarationCoverage` dimostra la copertura di alberi di programmi
lessicali finiti su un alfabeto fissato e validato di primitive e
letterali. Calcola limiti separati per istruzioni per corpo, profondità di
annidamento e larghezza di input dei figli. Ogni albero ben formato
appartiene alla famiglia di dichiarazioni stratificata sotto qualsiasi
limite che soddisfi tali requisiti. Entrambi i corpi dei rami sono
selezionati indipendentemente dal loro catalogo condiviso dei figli; i
fold richiedono porte di accumulatore e di elemento. Il controllo di
appartenenza preserva gli scope degli operandi, i corpi non vuoti, gli
output selezionati e le larghezze esatte dei figli, e il suo teorema di
correttezza esclude gli alberi malformati. Questo teorema riguarda lo
schema matematico delle dichiarazioni. I controlli nativi di overflow del
costruttore, i limiti di conservazione e allocazione, la ridenominazione e
materializzazione degli indici di libreria, le transizioni del cursore e
il progresso dello scheduler richiedono prove di corrispondenza separate.
L'aumento dei limiti matematici non dimostra che una macchina finita possa
costruire o esplorare la dichiarazione risultante.

Le fixture native del ciclo di vita trattenute esercitano rifiuti di commit
esterni e obsoleti, commit riusciti, letture trattenute e correnti,
installazione e replay del ricevitore, fallimenti strutturali di
installazione e denominazione esatta attraverso i fork. Controllano inoltre
l'esaurimento canonico del budget e la capacità di traccia acquisita
attraverso il confine effettivo di rifiuto a runtime. La CI riesegue in
replay queste osservazioni rispetto al modello e rifiuta le mutazioni che
ripristinano classificazioni errate dei rifiuti. Questa accettazione
appartiene al produttore congelato identificato; modifiche successive del
sorgente richiedono nuove evidenze, e i fallimenti di regressione nativi
non correlati restano separati.

`verification/external/lean/check_physical_read_export.py` riesegue in
replay letture e commit nativi trattenuti ai confini fisici misurati.
Controlla il proprietario cronologico e il taglio, i risultati completi di
query/aggiornamento e i report di esecuzione, le porte di eventi
precedenti, le transizioni del namespace e il comportamento della tabella
terminale. Le query ipotetiche sono controllate come query; la
corrispondenza fisica richiede inoltre una lettura le cui porte complete e
il cui nome coincidano con lo stato precedente o successore misurato. La
chiave grezza `Next` del corpus e il nome acquisito della tabella di
transizione vengono controllati separatamente. Un esito `End` non deve
avere alcun successore nella tabella, anche se il runtime ha già ripreso
un altro episodio.

La CI conserva le osservazioni congelate complete di successore e
terminale in fixture compresse senza perdita di dati. La loro provenienza
registra l'esportazione originale, il JSON compatto, il binario del
produttore e gli hash del sorgente. I fatti di tracce lunghe sono
dimostrati a partire dalle liste complete di eventi, compilati una sola
volta in uno snapshot privato del modello e importati mediante batch
limitati di asserzioni; ogni teorema generato riceve lo stesso audit degli
assiomi.

Lo schema `synarc-physical-observer-read-v2` richiede metadati espliciti
del prefisso inferiore. Il controllore attuale accetta un primo livello
osservato privo di livelli inferiori o dizionario di livelli, controlla
che il livello esista e utilizzi l'epoca di input base, e dimostra che
ciascun input di query e aggiornamento uguaglia la propria osservazione
grezza. Prefissi non vuoti richiedono evidenze di proiezione aggiuntive e
vengono rifiutati. Lo schema legacy non accetta questi nuovi campi né ne
inferisce i valori. Qualsiasi correzione di schema applicata a
un'esportazione congelata registra sia l'hash originale sia quello derivato
e preserva ogni osservazione.

La ricerca dell'esito del produttore congelato identificato corrisponde
all'identità completa del campione, all'epoca, al tempo e all'evento, e
rifiuta più record corrispondenti. Questo è un audit del sorgente fissato
del produttore, separato dal replay nel kernel delle sue osservazioni
esportate. Il replay finito non stabilisce l'ammissione originale del
budget di lavoro, la fedeltà generale della proiezione del prefisso
inferiore, la fedeltà arbitraria del mondo né il ritiro. Modifiche
successive del produttore richiedono un nuovo replay congelato; il
superamento di queste osservazioni non implica il superamento delle
regressioni native non correlate.

`VerumExternalReplay/ObserverRetirement.lean` specifica il ritiro
condizionale di un osservatore acquisito parziale. Solo una ricevuta di
indefinitezza semantica posseduta dall'istanza e dal taglio correnti può
rimuovere l'osservatore fallito e il suo suffisso dipendente. Il
vocabolario e l'epoca precedenti vengono ripristinati mentre il prefisso
superstite conserva i propri stati correnti degli osservatori. Lo
stoccaggio delle ricevute è limitato e i tentativi ripetuti consumano
un'unica quota condivisa di lavoro strettamente decrescente.

Il ritiro preserva il record fisico completo fornitogli. Prima di
un'azione, ciò supporta il ritentativo di selezione e preparazione quando
il linguaggio precedente le ammette ancora entro il budget residuo. Dopo
un'azione, il record fornito deve già contenere l'azione e l'esito
impegnati. La continuazione crea un arco solo quando il taglio originale
proietta esattamente all'epoca ripristinata e il valore successivo è
definito dagli osservatori impegnati superstiti. L'esaurimento delle
risorse e il rifiuto da sorgente esterna non costituiscono controesempi
semantici. Queste sono leggi condizionali del modello: ricevute fedeli,
transizioni native atomiche, record fisici e contabilizzazione effettiva
del lavoro richiedono evidenze implementative congelate. I soli controlli
del modello non stabiliscono tale corrispondenza.

`check_retirement_export.py` controlla il contratto di confine
`synarc-observer-retirement-v1`. Il suo produttore deve catturare
indipendentemente uno snapshot all'ingresso del tentativo live, nel punto
immediatamente precedente la prima mutazione di rappresentazione e
all'uscita. Lo snapshot di precommit include pertanto eventuali
aggiornamenti precedenti agli osservatori inferiori superstiti. Sia le
ricevute riuscite sia i rifiuti di risorse vengono confrontati con tali
osservazioni; una ricevuta non può fornire la propria evidenza
prima/dopo. Il controllore riesegue in replay il risultato tipizzato
`Undefined`, confronta le identità effettive di istanza/stato e le porte
fisiche, preserva il prefisso corrente e l'esito impegnato e controlla il
journal completo append-only con addebiti di slot ponderati. Il lavoro
consumato prima di un rifiuto successivo resta consumato. Il modello usa
la lunghezza del journal come propria revisione logica; confronti separati
controllano l'identità del taglio nativo. La copertura nativa è riportata
separatamente per BeforeAct, AfterAct e prefissi superstiti non vuoti.
La CI conserva un'esportazione nativa congelata che copre entrambi i
confini di azione, i rifiuti di risorse e un osservatore inferiore
superstite avanzato. I suoi byte originali vengono rieseguiti in replay
rispetto al modello, inclusi i tagli di precommit indipendenti. Mutazioni
sintetiche controllano il comportamento di rifiuto. Questa evidenza finita
non stabilisce la correttezza per esecuzioni arbitrarie né sostituisce la
revisione degli hook di snapshot del produttore.

`VerumExternalReplay/CommonDescriptionCost.lean` dimostra la legge esatta
di classificazione per un corpus e un'interpretazione di codifica fissati:
minimizzare il costo completo di descrizione equivale a massimizzare il
guadagno di codifica comune meno la tariffa del nome proprio del candidato.
I costi di contesto non selezionati si cancellano solo quando invariati;
le tariffe di dominio e di nome restano dovute. La prova usa un gruppo
additivo ordinato esatto, non la riassociazione in virgola mobile. La
valutazione corretta del logaritmo, le identità condivise di corpus e
alfabeto, le evidenze di ammissione e la corrispondenza nativa dei
punteggi restano obblighi separati.

`VerumExternalReplay/EnumerableMass.lean` specifica l'allocazione esatta
per una famiglia enumerabile senza richiedere la sua cardinalità totale.
Un registro della massa residua limita ogni somma parziale finita; i pesi
degli sguardi pagati indipendentemente sono `1 / ((j + 1) * (j + 2))`.
Combinare massa del programma e dello sguardo preserva tale limite. Per un
nome prefisso di lunghezza `L`, la massa allocata è esattamente
`1 / (2^L * (j + 1) * (j + 2))`. Parole non valide o inutilizzate non
ridistribuiscono la loro massa, e misurazioni ripetute richiedono nomi
distinti di sguardi pagati.

Il modello aritmetico in `VerumExternalReplay/ExactMass.lean` usa
denominatori interi positivi e moltiplicazione incrociata esatta. La
composizione dei codec preserva sia i valori decodificati sia i suffissi
non letti. Un testimone di enumerazione separato fornisce un indice
stabile per ogni codice, una decodifica esatta e un lavoro cumulativo
finito per raggiungerlo al crescere del budget. La sola massa positiva non
dimostra una pianificazione equa. La legge del decodificatore a livello di
interfaccia è una premessa. Certificati di prova nativi concreti in
[`check_prefix_codes.py`](https://github.com/verum-lang/verum/blob/main/verification/certificates/check_prefix_codes.py)
derivano decodifica che preserva i suffissi e proprietà prefix-free per
alberi di parsing binari con rifiuto esplicito, inclusi campi a larghezza
fissa, buchi ordinali rifiutati, tagli gamma e alberi di continuazione
dipendenti dal valore. Derivano subprobabilità di Kraft, massa gamma non
spesa esatta, prezzi delle parole concatenate e la somma finita e la coda
degli sguardi pagati. Gli stessi termini di prova sono controllati
indipendentemente in Lean, con elenchi di assiomi vuoti. Questi sono
certificati portatili, non tattiche aggiuntive di prova sorgente in Verum
né una traduzione generale in Rust.

Per un'intestazione gamma/opcode emessa e un resto arbitrario, i
certificati dimostrano la lunghezza esatta
`1 + opcodeWidth + 2*high + restLength`. Il suo minimo obbligatorio produce
un limite ottimistico di prezzo diadico. L'intera parola emessa determina
comunque l'addebito del candidato; il limite dell'intestazione non può
sostituire tale addebito.

[`check_prefix_export.py`](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_prefix_export.py)
riesegue in replay cataloghi nativi congelati completi, parole di codice
e corpi materializzati rispetto a un parser strutturale indipendente.
Controlla l'ordine lessicale dei figli Branch/Fold, i campi ricorsivi di
antenato/membro/arità, suffissi arbitrari non letti e prezzi esatti. I
report distinguono controlli effettivi selezionati da voci di catalogo
inutilizzate, e ricevute di candidati congiunti da componenti enumerati
autonomi. La modifica di un proprietario, ordine dei figli, corpo, parola,
arco ricorsivo o prezzo viene rifiutata. Le osservazioni native di lavoro
sono controllate per coerenza aritmetica e di quota; questo non è un
teorema generale di costo né una prova di ownership fisica dei puntatori.

Le leggi universali dei codici e le osservazioni native finite hanno ambiti
differenti. La corrispondenza generale tra il codec Rust e il suo modello,
l'attraversamento esaustivo, l'esecuzione ricorsiva della VM,
l'integrazione nativa dei limiti di apertura e la calibrazione statistica
restano obblighi separati. Il protocollo a prefissi non reinterpreta i
nomi finito-uniformi trattenuti.

La [massa degli eventi classificati](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ClassifiedMass.lean)
limita la probabilità di un obiettivo a partire da insiemi disgiunti di
esiti completati correttamente classificati: l'estremo inferiore è la
massa nota soddisfare l'obiettivo; l'estremo superiore è uno meno la massa
nota non soddisfarlo. Lavoro sconosciuto, malformato, non visitato o non
terminante non giustifica la rinormalizzazione di tali masse. Il modello
razionale esatto ammette qualsiasi completamento dell'obiettivo esterno al
portatore che rientri nel budget di massa residuo. L'aggiunta di evidenze
di classificazione o di nuovi nomi unici con vecchi pesi invariati
restringe l'intervallo. Un estremo inferiore strettamente superiore
all'estremo superiore di un'altra azione stabilisce un ordinamento stretto
a un passo.

I [processi STOP/BIT parziali](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/PartialStop.lean)
forniscono pesi di eventi completati per kernel binari causali la cui
massa in uscita è al più uno. Una banca KT congelata con selettore
parziale è uno di tali kernel: le selezioni indefinite contribuiscono zero
senza condizionare i cammini restanti. Ogni taglio finito enumera blocchi
completi seguiti da uno STOP finale, ha nomi unici e massa totale al più
uno, e guadagna massa monotonicamente al crescere del taglio. Una
larghezza positiva fissa del blocco rende iniettivi i nomi appiattiti sul
wire. Questi pesi possono alimentare direttamente le leggi sugli eventi
classificati. Mappare il rifiuto nativo o la non terminazione su una
selezione indefinita, il parsing fedele e la purezza del selettore
richiedono comunque corrispondenza implementativa; il teorema non
stabilisce la terminazione quasi certa né una procedura decisionale
eseguibile per la divergenza.

Queste sono leggi del modello Lean riutilizzabili. I pesi degli eventi
completati, le callback di classificazione fedeli e pure e la
corrispondenza tra una previsione appresa e la dinamica fisica restano
premesse. I limiti della ricerca su prefissi non possono fornire massa di
eventi completati. La semantica a misura infinita e la corrispondenza con
l'implementazione nativa richiedono prove separate.

`VerumExternalReplay/CanonicalProduct.lean` dimostra quando un prodotto
razionale esatto può omettere un secondo passaggio di normalizzazione dopo
la semplificazione incrociata. Entrambi gli input devono già avere
numeratore e denominatore coprimi; la coppia risultante uguaglia quindi
esattamente il prodotto ordinario completamente normalizzato. I
numeratori nulli sono supportati, mentre la divisione richiede un
divisore positivo. Un testimone canonico trasportato da un accumulatore
preserva questo invariante attraverso i prodotti. Le frazioni grezze non
possono acquisire tale testimone senza normalizzazione o una prova. I
confronti stretti conservano il loro risultato esatto. Il modello dimostra
inoltre la terminazione e la correttezza della riduzione euclidea esatta
del resto, inclusi l'ordinamento iniziale degli operandi e il percorso
rapido unitario. L'applicazione di queste leggi a un helper aritmetico
nativo richiede comunque il controllo dei suoi costruttori, dei confini
di mutazione e del comportamento in caso di fallimento; il teorema
aritmetico da solo non fornisce alcun limite sul tempo di esecuzione.

`VerumExternalReplay/AdditiveTraversal.lean` dimostra la ricerca esaustiva
del prodotto per somma dei costi dei componenti. Ciascuno strato di costo
deve essere finito, privo di duplicati e descrivere esattamente la propria
appartenenza. Ogni tupla ammessa appartiene quindi a un unico bucket e
viene raggiunta in un prefisso finito, anche per supporti infiniti. I
supporti finiti possono avere dimensioni diverse o essere vuoti.
Un'istanza diadica mantiene da solo l'ordinale zero e raggruppa gli
ordinali positivi in `[2^(e-1), 2^e)`; il clipping preserva i valori
originali dei componenti. La posizione di attraversamento non sostituisce
un nome esistente o un'allocazione di probabilità. Queste sono garanzie di
enumerazione, non limiti sul tempo o sul lavoro di esecuzione nativi;
un'implementazione riprendibile deve preservare separatamente il proprio
cursore e la propria provenienza.

`VerumExternalReplay/RectangularNames.lean` preserva i nomi originali
quando un prodotto rettangolare finito cambia il proprio ordine di
servizio. La coordinata massima del componente seleziona un guscio;
dimensioni di scatola tagliate e un ordine esplicito dei pareggi
definiscono il rango originale. La decodifica con ricerca binaria e la
classificazione sono inverse sui rispettivi domini validi, e tuple
valide distinte hanno nomi distinti. Nomi fuori intervallo e prodotti
vuoti vengono rifiutati. Le prove usano numeri naturali illimitati; le
implementazioni a parola di macchina richiedono inoltre un'aritmetica
intermedia rappresentabile. Un contatore di servizio non può sostituire un
nome originale, e il nome successivo di un cursore non identifica un
materializzatore già trattenuto. L'ownership a runtime e la corrispondenza
di pausa richiedono evidenze separate.

`VerumExternalReplay/ExactCardinality.lean` dimostra la conservazione dei
conteggi strutturali finiti quando i risultati completati vengono
memoizzati per identità immutabile del proprietario. Un rango di
dipendenza decrescente costruisce il conteggio unico per un grafo aciclico
di dichiarazioni. Riferimenti ripetuti contribuiscono comunque con fattori
di scelta indipendenti: un ramo che usa due volte lo stesso figlio
contribuisce con il quadrato del suo conteggio. Conteggi uguali non
rendono intercambiabili proprietari distinti.

I pool di operandi includono input, letterali e registri precedenti. La
potatura di un'alternativa ad arità positiva richiede un pool di operandi
nullo in ogni posizione rappresentata; le alternative nullarie mantengono
la loro singola tupla di operandi vuota. I linguaggi figli vuoti
restituiscono zero senza una voce di memo. La pubblicazione espone solo un
conteggio completato, e l'induzione sulle pubblicazioni preserva
l'esattezza. La ricorrenza include la scelta del registro di output per
ogni corpo non vuoto. Queste sono leggi del modello a livello aritmetico e
di completamento. Test nativi congelati controllano il censimento
concreto, il riutilizzo e il comportamento di rifiuto; non stabiliscono
una biiezione universale di enumerazione nativa, una latenza limitata dei
bigint né il progresso di allocazione.

`check_dyadic_ownership_export.py` controlla la proiezione finita
esportata di ownership diadica rispetto ai modelli di nomi originali e
attraversamento additivo. Ogni selezione emessa ha un proprietario
trattenuto; un nome di enumerazione in sospeso è separato dal lavoro
emesso. I controlli preservano l'identità dell'inizializzatore mentre la
materializzazione è in pausa, richiedono lavoro valutato prima della
promozione e conservano il rifiuto riportato quando trasferiscono il lavoro
nell'insieme unknown. I passi a lavoro zero e l'estensione di capacità
preservano lo stato esportato. Il formato è esplicitamente versionato e
non ricade nell'interpretazione a famiglia correlata.

Il formato di ownership più ricco controlla inoltre l'identità
dell'inizializzatore attraverso la promozione, le identità esatte di
ricerca e sorgente durante la materializzazione e, insieme, l'autorità,
l'indice e il denominatore dello sguardo pagato. Motivi tipizzati di
arresto distinguono la scarsità di lavoro da un limite di dispatch
immutabile; la riprendibilità dipende inoltre dallo stato di esecuzione
trattenuto. Operazioni esplicite di retry negate preservano lo stato
trattenuto. Le estensioni di capacità prendono il massimo tra il limite
esistente e la concessione richiesta, quindi una concessione più piccola
è un no-op. Un proprietario parcheggiato e il rifiuto devono rimanere
intatti o trasferirsi insieme nell'insieme unknown; un candidato
completato non può tornare a un materializzatore precedente. Campi
obbligatori mancanti rifiutano il controllo anziché selezionare
un'interpretazione precedente. Il testo diagnostico opaco non viene
usato come semantica della VM.

Il formato con autorità di provenienza preserva inoltre l'esatto
proprietario della grammatica e la sua autorità sorgente attraverso
materializzazione, promozione del candidato e iscrizione del membro. Una
grammatica trattenuta mappa su un'unica autorità immutabile; grammatiche
differenti possono condividere un'autorità. Le autorità sorgente e di
provenienza usano un unico namespace di identità, mentre le identità di
grammatica, ricerca, inizializzatore e sguardo pagato restano separate.
La provenienza deve esistere prima dell'inizializzazione e non può
scomparire una volta trattenuta. Campi mancanti non selezionano un
formato precedente.

Questi binding riguardano identità di autorità. L'identità esatta
dell'oggetto di provenienza e il suo collegamento alla definizione
eseguibile, gli eventi di allocazione/pagamento dello sguardo e le
ricevute private di invocazione restano obblighi separati. Eseguire un
test nativo congelato e controllarne la proiezione esportata non
stabilisce la correttezza per ogni esecuzione a runtime.

`VerumExternalReplay/AcquisitionScheduling.lean` separa gli indirizzi di
dichiarazione, le aperture pagate e i turni di servizio. La sua
enumerazione diagonale raggiunge ogni profondità positiva finita e ogni
round di evidenza. Nella proiezione della coda su identità stabili di
tentativi posseduti, una voce con `k` predecessori viene selezionata entro
`k + 1` turni di servizio quando nuovi arrivi e tentativi incompiuti
entrano in coda. Solo l'apertura consuma uno sguardo pagato; una sorgente
non ancora aperta differita per risorse riceve lo sguardo corrente quando
alla fine si apre. Il rifiuto per risorse non fornisce alcuna valutazione
semantica negativa.

Un round sorgente fissato conserva le identità nominali dei proprietari
anche quando le loro posizioni di archiviazione cambiano. Con ogni
proprietario pianificato ancora disponibile, la selezione restituisce
esattamente il prefisso congelato del roster; i nuovi arrivati attendono
il round successivo. La perdita di un proprietario rifiuta la selezione
anziché sostituirlo o saltarlo.

La ricerca persistente alterna una frontiera ininterrotta con un cursore
di rivisitazione. Le revisioni di profilo sostituiscono il cursore di
rivisitazione senza reimpostare tale turno né la frontiera. Per un cursore
il cui successore riuscito aumenta il proprio rango di uno, `n`
dichiarazioni completate fanno avanzare il rango della frontiera di almeno
`floor(n / 2)`, anche con revisioni e sospensioni intercalate. Una
dichiarazione conta quando il suo indirizzo e il suo successore sono
trattenuti: l'apertura può successivamente esaurire il lavoro. Il
ritentativo di un indirizzo esistente, un successore rifiutato e un
normale poll di servizio non contano come nuove dichiarazioni.

Quando è disponibile un cursore di rivisitazione, il conteggio è esatto:
iniziare con un turno di frontiera produce `ceil(n / 2)` avanzamenti di
frontiera, mentre iniziare con un turno di rivisitazione produce
`floor(n / 2)`. Le revisioni preservano la fase; le sospensioni
preservano l'intero stato. La premessa di disponibilità conta: senza un
cursore di rivisitazione, il fallback può far avanzare la frontiera in
entrambi i turni. Questi sono conteggi di dichiarazioni completate, non
limiti su chiamate o tempi di esecuzione.

L'applicazione di questi limiti richiede ownership trattenuta, profili di
acquisizione compatibili, callback che ritornano, lavoro utilizzabile
dopo cattura e routing, e lavoro atomico sufficiente o effettive
continuazioni della VM. La proiezione di pianificazione non dimostra che
tali risorse diverranno disponibili o che i payload delle continuazioni
archiviate restino intatti. Completare l'acquisizione in ingresso di una
dichiarazione richiede anche effettive osservazioni in arrivo; la sola
equità della CPU non può completare la raccolta. Il limite non stabilisce
né la velocità di acquisizione, né la ritenzione infinita in memoria
fissa, né la conformità dello scheduler nativo.
`check_acquisition_scheduling.py` controlla le prove e rifiuta asserzioni
alterate su sostituzione di proprietari, azzeramenti di frontiera,
rifiuti di risorse, prezzi e archiviazione.

`VerumExternalReplay/FiniteDecoder.lean` dimostra un limite empirico per
una rappresentazione fissata su una coorte finita etichettata. Se `n[z,y]`
conta le osservazioni con valore di rappresentazione `z` ed etichetta
`y`, nessun decodificatore deterministico di tale rappresentazione può
etichettare correttamente più di `sum_z max_y n[z,y]` osservazioni.
Un'etichetta di maggioranza selezionata costruttivamente in ciascuna fibra
raggiunge il limite. Qualsiasi stato o storia del decodificatore usato
per distinguere le osservazioni deve essere incluso nella rappresentazione.
Le osservazioni ripetute mantengono la loro molteplicità; etichette in
conflitto in una fibra impediscono una decodifica perfetta anche quando
l'input grezzo stesso è stato trattenuto.

Se la rappresentazione grossolana fattorizza attraverso una più fine, ogni
decodificatore grossolano può essere sollevato alla rappresentazione più
fine, cosicché il suo miglior conteggio raggiungibile non può diminuire.
Questo descrive le distinzioni disponibili, non se un learner le acquisirà
o le sfrutterà. La prova richiede una codifica fedele delle effettive
classi di uguaglianza della coorte e del dominio finito delle etichette.
Non certifica un estrattore nativo né estrapola l'accuratezza di
addestramento a nuove osservazioni. `test_finite_decoder.py` controlla il
grafo di prova costruttivo e rifiuta limiti che scartano le ripetizioni,
invertono il raffinamento o trasferiscono un risultato specifico di una
coorte a dati non visti.

`VerumExternalReplay/CategoricalPrediction.lean` dimostra la predizione
esatta di Dirichlet a mezzi conteggi su alfabeto finito: un'etichetta con
conteggio `c` ha probabilità `(2*c + 1) / (2*total + K)`, dove `K` è la
dimensione fissata dell'alfabeto. Ogni osservazione viene valutata prima
che il suo conteggio venga incrementato. Le etichette sconosciute vengono
rifiutate. Le prove stabiliscono probabilità di cammino positive,
normalizzazione su ogni albero futuro finito, conteggi indipendenti per
ciascun contesto e normalizzazione quando il contesto successivo viene
scelto da osservazioni precedenti. Un suffisso hold-out inizia dai
conteggi di addestramento forniti; la composizione dei campioni preserva
ogni fattore e conteggio senza reimpostare il predittore.

`VerumExternalReplay/CommonWindow.lean` separa la rivalutazione
descrittiva dall'ammissione. Entro ciascun contesto comune, entrambe le
partizioni usano lo stesso alfabeto dichiarato, inclusi gli esiti assenti
dalla finestra osservata. I loro insiemi di celle, i conteggi trattenuti e
i selettori possono differire. La selezione del contesto usa il prefisso
precedente all'esito successivo. Il modello dimostra che entrambe le
partizioni accettano esattamente le stesse parole finite e che ciascuna
distribuzione somma a uno su quello spazio completo di parole. Etichette
sconosciute vengono rifiutate; il supporto non viene accresciuto dagli
esiti in corso di valutazione. Fissare la dichiarazione prima
dell'acquisizione resta un obbligo della sorgente.

Per probabilità figlie `q_old`, `q_new` e un riferimento positivo
condiviso `p`, il rapporto `(q_new / p) / (q_old / p)` uguaglia
`q_new / q_old`. Anche il vecchio figlio deve avere probabilità positiva.
Il confronto conserva le masse originali del nome e dello sguardo pagato:
il suo rapporto ponderato è `(q_new * mass_new) / (q_old * mass_old)`.
Frazioni equivalenti non ridotte vengono accettate. Il controllore di
obblighi del modello richiede la stessa identità trattenuta della
finestra, lo stesso supporto ordinato e lo stesso valore di riferimento;
righe uguali in finestre possedute separatamente non soddisfano tale
requisito di identità. L'uguaglianza nativa di puntatori dipende dalla
costruzione immutabile per stabilire le altre proprietà. Queste leggi non
rieseguono in replay un'implementazione esterna né stabiliscono una
garanzia statistica di ammissione. Un punteggio descrittivo di
sostituzione non può creare nuove evidenze o autorità di installazione.

`check_common_window_export.py` riesegue in replay le probabilità KT del
genitore e di entrambi i figli a partire da letture native esportate e dal
supporto comune dichiarato. Controlla i rapporti di compressione esportati
e la cancellazione del riferimento condiviso. Ciascun contesto conserva il
proprio alfabeto, incluse le etichette non osservate. I campi originali
di prezzo devono concordare con i fattori dichiarati di nome e sguardo;
un'allocazione monouso non inventa uno sguardo pagato.

Questo replay assume come input le letture e l'osservazione di
proprietario condiviso. Le descrizioni di debug del programma e i metadati
della query non dimostrano l'esecuzione della VM né l'accesso causale.
L'esportazione non espone lo stadio nativo di confronto ponderato per
prezzo, quindi la sua corrispondenza resta un obbligo separato. Punteggi
corrispondenti non stabiliscono che il supporto sia stato dichiarato prima
degli esiti né autorizzano l'ammissione statistica.

`VerumExternalReplay/CausalCoding.lean` fornisce un kernel predittivo
binario le cui probabilità dipendono dallo stato trattenuto prima che
ciascun bit sia osservato. Lo spazio completo delle parole finite è
normalizzato a partire da ogni stato iniziale. Il punteggio di
continuazione preserva lo stato addestrato e ogni fattore di probabilità.
Una maschera XOR residua fissata prima del corpo preserva la propria
lunghezza e permuta tale spazio, anche quando la maschera è più corta o
più lunga del corpo. Scegliere la maschera o lo stato iniziale dal corpo
in corso di valutazione non soddisfa questo contratto.

`VerumExternalReplay/BinaryPrediction.lean` istanzia tale kernel usando
il predittore categoriale a mezzi conteggi esistente. Il suo teorema di
corrispondenza identifica sia la verosimiglianza esatta del cammino sia i
conteggi finali trattenuti con la valutazione categoriale. Ogni corpo di
bit finito ha massa positiva. La libreria delle frazioni esatte dimostra
inoltre la cancellazione di un fattore positivo comune in un rapporto di
verosimiglianza, cosicché fattori di lunghezza identici possono essere
cancellati da entrambi i punteggi senza modificare il rapporto.

`VerumExternalReplay/KTMerge.lean` confronta due parole binarie
inizializzate separatamente con la loro concatenazione sotto lo stesso
predittore KT esatto. Per due parole di sedici zeri, il rapporto di
fusione è `315208830571481 / 62142696120150 > 3`; per sedici zeri seguiti
da sedici uni, è `1 / 601080390 < 1`. Un peso di denominazione fissato
di `1/3` permette quindi il primo acquisto e rifiuta il secondo.
L'uguaglianza al prezzo non produce alcun guadagno. Entrambe le coppie di
parole hanno probabilità positiva sotto la stessa sorgente IID equa, quindi
una legge di sorgente condivisa non forza conteggi campionari concordanti
né una fusione profittevole.

Queste sono probabilità di parole ordinate, non probabilità di eventi di
conteggio con fattori multinomiali. Le prove identificano le frazioni con
la valutazione sequenziale; non inferiscono un tempo universale di
acquisto, l'impossibilità di apprendimento binario, una garanzia di
selezione adattiva o un rimpianto finito indipendente dalla sorgente a
partire da un'approssimazione asintotica. L'audit degli assiomi Lean
consente solo le dipendenze ereditate di estensionalità proposizionale e
correttezza dei quozienti. Controllare le corrispondenti disuguaglianze
intere con le tattiche di teoremi di Verum è un controllo separato: i
metadati di assolvimento delle tattiche non sono un certificato di kernel
nativo rieseguibile in replay.

`VerumExternalReplay/PositionPrediction.lean` modella celle di contatori
indipendenti selezionate da chiavi esatte. Dimostra che valutare un corpo
rispetto a contatori congelati concorda con la valutazione incrementale
quando la pianificazione delle posizioni è iniettiva. Questa condizione
conta: riutilizzare una cella entro il corpo modifica le probabilità
successive. Il predittore residuo usa i byte completi di contesto e la
posizione del bit come chiave; il riferimento grezzo usa la sola posizione
del bit.

`VerumExternalReplay/ResidualPrediction.lean` riesegue in replay righe di
byte completate in ordine del bit meno significativo, preservando entrambi
i banchi di contatori e il rapporto esatto attraverso addestramento,
valutazione fresh e continuazione live. Il suo adattatore rigoroso di
esportazione nativa controlla ogni frontiera fornita, incluse tutte le
chiavi e i conteggi allocati, e consuma l'intero stream. I testimoni
intermedi di transizione sono suggerimenti di calcolo non fidati: Lean
dimostra ciascuna transizione prima di riutilizzarla nel teorema sullo
stream completo. Il controllore sottopone ad audit gli assiomi dei teoremi
e vincola le identità di esportazione, modello e produttore a uno snapshot
di replay immutabile.

Ciò stabilisce la corrispondenza per le evidenze fornite delle righe
completate. Non dimostra l'esecuzione nativa della VM, la causalità fisica
pre-osservazione, il comportamento delle transazioni parziali, i rifiuti
di overflow né le garanzie statistiche di arresto. Questi richiedono
evidenze implementative proprie e assunzioni esplicite.

`VerumExternalReplay/FiniteWire.lean` combina tale kernel con una legge
propria di lunghezza. La legge conserva la massa a ogni taglio finito e
dimostra che la massa rimanente diventa più piccola di ogni tolleranza
razionale positiva. La sola conservazione è insufficiente: una
distribuzione può lasciare massa positiva su corpi infiniti. La legge
geometrica concreta assegna alla lunghezza `n` massa `2^-(n+1)` e
dimostra che la sua coda svanisce. Una larghezza unitaria fissata supporta
lunghezze in bit o in byte; la valutazione deriva la lunghezza dal corpo
completo e rifiuta unità incomplete.

`VerumExternalReplay/AdaptiveLength.lean` estende questa legge propria con
un istogramma condiviso delle lunghezze completate in byte. Con conteggio
`C(n)` e totale `N = sum C(n)`, la lunghezza successiva ha probabilità
`(C(n) + 2^-(n+1)) / (N+1)`. Un prefisso di `m` byte usa la coda inclusiva
`(sum(n >= m) C(n) + 2^-m) / (N+1)`. Le prove stabiliscono conservazione
esatta, coda evanescente, supporto positivo per lunghezze non viste e un
incremento di conteggio per riga completata, incluse le righe vuote.
Condividere questo fattore positivo tra candidato e riferimento preserva
esattamente il loro rapporto di verosimiglianza; modifica comunque le loro
probabilità assolute.

`VerumExternalReplay/AdaptiveResidual.lean` compone il banco di lunghezze
appreso con i predittori posizionali trattenuti. La sua partizione di
prefisso include l'arresto alla lunghezza corrente in byte e tutti i 256
possibili byte successivi. Ciò richiede un kernel causale comune, uno
stato trattenuto e una maschera fissata attraverso le lunghezze finali; la
normalizzazione separata a ciascuna lunghezza non implica tale coerenza.
L'adattatore delle righe completate controlla l'istogramma appreso rispetto
a ogni frontiera fornita. Adattatori nativi separati di query e confine
controllano probabilità esatte di candidato e riferimento, previsioni
trattenute, banchi privati a riga parziale e risultati osservati di rifiuto
e pubblicazione rispetto a record congelati. Le storie ripetute
riutilizzano prove di transizione controllate dal kernel; ogni previsione
e query fornita mantiene comunque la propria asserzione controllata.
Questi replay finiti non dimostrano ogni esecuzione nativa, fallimento
dell'allocatore, percorso di overflow né evento fisico di campionamento.

`VerumExternalReplay/AtomicPublication.lean` modella una pubblicazione che
possiede sia una revisione dell'osservatore sia un banco appreso
immutabile. L'ammissione richiede il taglio esatto di lettura e le
identità del banco precedente. Un aggiornamento controllato dimostra anche
che la sua transizione preparata appartiene a tale lettura; questo
invariante del costruttore privato giustifica il commit sottostante
dell'osservatore. Rifiuti esterni e obsoleti conservano entrambi i
componenti pubblicati e restituiscono lo stesso aggiornamento. Un
trasferimento rifiutato verso un fratello preserva pertanto l'autorità
dell'aggiornamento presso il suo proprietario originale.

`VerumExternalReplay/PredictiveReplay.lean` compone letture pre-evento,
aggiornamenti della VM e apprendimento su target completo. Rieseguire in
replay una coda trattenuta a pezzi produce lo stesso risultato che
rieseguirla insieme. Ogni riga completata aggiunge un campione e
un'osservazione di lunghezza, incluso un target vuoto. Far avanzare solo
la VM non può pertanto produrre la frontiera appresa coerente per una
coda non vuota. `VerumExternalReplay/ResidualContinuation.lean` collega la
valutazione incrementale dei bit a questa operazione su riga completa. Un
passo separato di fine riga pubblica il campione, il totale dei bit e
l'osservazione di lunghezza; elaborare l'ultimo bit non è sufficiente. I
passi di valutazione atomici negati conservano l'intero cursore privato, e
pause arbitrarie preservano il risultato completato senza contare la riga
due volte.

`verification/external/lean/check_predictive_transactions.py` collega
queste leggi a uno stream nativo congelato completo di eventi. Controlla
le identità trattenute di taglio, input, punteggio e modello; valuta i
programmi esportati di lettura e aggiornamento; e confronta ogni stato
parziale osservato del valutatore con un prefisso controllato del modello
incrementale. L'ammissione del commit viene derivata dalle identità
effettive di taglio e punteggio. I rifiuti devono conservare entrambi i
componenti pubblicati e restituire lo stesso aggiornamento. Nuove identità
di revisione, punteggio e modello non possono riutilizzare allocazioni
trattenute in precedenza, anche quando i loro payload concordano. Le
previsioni congelate conservano i loro conteggi originali del modello
attraverso commit successivi. Le prove di prefisso condivise vengono
controllate prima del riutilizzo, e ciascuna osservazione fornita conserva
il proprio obbligo.

Frontiere iniziali di punteggio e codifiche di callback dichiarate
esplicitamente sono premesse di input per questo replay di transazione.
Una chiamata di preparazione della VM può ottenere progresso prima di un
rifiuto successivo di risorse; la legge del cursore invariato si applica
a un passo di valutazione atomico negato. Frame interni della VM e
classificazioni native di errore necessitano di evidenze di continuazione
separate. Queste osservazioni finite non stabiliscono il comportamento
nativo universale di overflow, allocatore, poisoning o causalità fisica.

L'espressività è un obbligo separato da ownership, normalizzazione e
replay riuscito. `AcquiredBytes` modella un linguaggio primitivo di
osservatore acquisito le cui operazioni preservano le foglie esistenti di
stringhe di byte. Un output riuscito può contenere solo stringhe di byte
provenienti dai suoi input, dalla storia trattenuta o da letterali finiti
del programma. Indicizzare byte produce un numero; accoppiamento,
selezione ed estrazione sensoriale non costruiscono una nuova stringa di
byte. La prova solleva questo invariante attraverso la semantica esistente
dei programmi tipizzati e il codice finito con chiamate annidate. Un
decodificatore esatto `(Bytes context, Bytes mask)` preserva la stessa
restrizione.

Il modello dimostra una trasformazione separante dipendente dall'input:
accodare un byte a un input non può essere implementato per ogni input
finito da alcun vecchio programma fissato. L'argomento generale tiene conto
dei suoi letterali finiti; il caso privo di letterali ha già un
controesempio a un byte. Il risultato su input illimitati non assume che
una macchina nativa disponga di risorse illimitate. Il sorgente Rust
fissato ha una corrispondenza revisionata con il modello primitivo; tale
revisione non è una traduzione verificata automaticamente della semantica
di Rust.

`ProgramProperties` fornisce un contratto generale di estensione: i vecchi
programmi immersi devono preservare la loro esatta semantica parziale,
mentre un'espressività aggiuntiva stretta richiede un comportamento che
nessun vecchio programma può realizzare. I costruttori generali di
sequenze istanziano questo contratto come esempio di modello. Questa non
è un'asserzione che quei soli costruttori forniscano universalità.
L'iterazione strutturale, le continuazioni trattenute, la simulazione
semantica di altre architetture, l'acquisizione e il costo computazionale
richiedono ulteriori prove. Callback esterne arbitrarie del decodificatore
e l'intera VM sono al di fuori del modello primitivo che preserva i byte.

`ConditionalExpressiveness` separa un modello probabilistico normalizzato
dalla classe di dipendenze che può esprimere. Fissati modello, contesto,
maschera e lunghezza, fattori posizionali indipendenti obbediscono a
`P(00) × P(11) = P(01) × P(10)`. Fattori comuni di lunghezza e bit
rimanenti preservano questa identità. La legge strettamente positiva con
probabilità diagonali `3/8` e probabilità fuori diagonale `1/8` la viola,
pur essendo normalizzata. Ciò isola un limite di indipendenza piuttosto
che un problema di smoothing a massa nulla.

Il modello esistente a kernel causale può trattenere il prefisso target e
realizza tale legge correlata. I modelli posizionali si immergono
esattamente, e un teorema generale di trasporto richiede sia l'accordo
sulle probabilità sia la conservazione delle transizioni di stato future.
Questi sono risultati di espressività semantica. Non dimostrano
l'acquisizione, l'efficienza computazionale o la corrispondenza con
l'implementazione nativa, e non impongono alcuna limitazione del genere su
misture o altre famiglie di modelli. Le prove native di normalizzazione e
di ownership del modello posizionale restano valide.

`check_expressiveness_export.py` controlla testimoni separanti nativi
congelati. Riesegue in replay righe complete di addestramento, previsioni,
masse puntuali esatte e l'evento condizionante dichiarato. Valuta inoltre
un programma legacy di aggiornamento pre-evento su ordini opposti di
esiti, confrontando i valori risultanti della VM, i banchi appresi completi,
i byte target restituiti e le identità nominali osservate. Il replay usa
l'immersione esatta nel contratto dipendente dall'esito. Le identità
registrate di sorgente, binario e log vincolano i dati forniti; controlli
rigorosi rifiutano programmi, ownership e probabilità alterati. Queste
sono osservazioni finite con un banco seme e una premessa di callback
espliciti, non un replay del più recente ciclo di vita causale né una
prova di esecuzione nativa arbitraria.

`FrozenTraining` separa i parametri trattenuti da una previsione dal suo
percorso causale in evoluzione e dal delta di addestramento in sospeso.
Il percorso può dipendere dai bit target precedenti; la valutazione legge
sempre il banco parametri originale. Visite ripetute alla stessa cella
statistica accumulano la loro piena molteplicità. La riga completa
pubblica quel delta una sola volta. Suddivisione in chunk e passi di
valutazione negati preservano il risultato finale, e una riga parziale non
può restituire un banco completato.

Questa distinzione conta quando le chiavi fanno aliasing. Partendo da una
cella KT binaria vuota, due bit zero hanno verosimiglianza congelata
`1/4`. Aggiornare invece tale cella tra i bit produce `3/8`: un contratto
di previsione differente. Il modello generico dimostra l'uguaglianza con
la previsione congelata dichiarata senza richiedere chiavi distinte, e
mantiene il teorema di normalizzazione sui corpi finiti.

`StoppedProcess` estende la predizione causale a blocchi completi con una
scelta STOP a ciascun confine. Una probabilità puntuale include il suo
STOP finale; un cilindro di prefisso lo omette. Ogni taglio finito di
continuazioni possibili, insieme alla sua coda residua, uguaglia quello
stesso cilindro. L'interfaccia di valutazione rifiuta blocchi parziali o
sovradimensionati. Un limite uniforme di continuazione fornisce una coda
geometrica e un taglio finito esplicito per ogni tolleranza d'errore
positiva, dimostrando che nessuna massa resta su output infiniti.
Probabilità di arresto positive a singoli prefissi da sole non forniscono
questa garanzia.

`ContextualStop` istanzia questo modello con celle KT separate per STOP e
BIT. Un selettore totale riceve il genere di decisione e i bit grezzi già
rivelati nell'ordine dal più recente al più vecchio. Sceglie un contesto e
un'inversione opzionale dell'esito; la valutazione legge un banco congelato
per tutta la riga. Gli esiti canonici di addestramento preservano
l'inversione e ogni visita ripetuta alla cella, incluso lo STOP finale.
Se ciascun conteggio STOP congelato è al più `C`, ciascuno dei due esiti
ha probabilità almeno `1 / (4*C + 2)`, uniformemente sui prefissi. Ciò
stabilisce la terminazione propria senza richiedere chiavi di contesto
distinte. Conteggi nativi a larghezza fissa richiedono un'aritmetica più
ampia prima che la loro somma venga raddoppiata.

Queste sono leggi esatte del modello. La corrispondenza richiede comunque
che il selettore effettivo, l'ordine dei bit sul wire, l'aritmetica dei
contatori, le pause trattenute e la pubblicazione a riga completa
concordino con esse. Un selettore indefinito è un rifiuto, e
l'esaurimento delle risorse conserva il lavoro in sospeso; nessuno dei due
può essere reinterpretato come un esito a probabilità zero. Il modello
posizionale nativo resta un contratto supportato separato.

L'adattatore contestuale congelato di esportazione controlla ogni
tentativo nativo fornito per la sua fixture dichiarata del selettore:
ordine dei prefissi grezzi, contesto selezionato e inversione, rifiuti
di lavoro, banchi congelati e di staging, probabilità puntuali e di
riferimento esatte e il passo separato di pubblicazione a riga completa.
Il confronto di banchi sparsi copre sia le chiavi fornite sia quelle
attese; un confronto controllato del supporto dimostra l'accordo sui
conteggi a ogni chiave. Visite ripetute conservano la loro piena
molteplicità. `verification/external/lean/check_contextual_rows_export.py`
vincola il replay alle identità congelate di sorgente e artefatto. Questo
controllo di proiezione finita non stabilisce la totalità arbitraria di
selettori acquisiti, il raffinamento nativo Branch/Fold, il comportamento
dell'allocatore né l'ownership dei puntatori.

`PartialPrediction` fornisce un contratto separato per selettori
parziali. Ciascuna decisione risolta ha una coppia normalizzata di pesi;
le selezioni rifiutate e in sospeso conservano esiti espliciti e la
propria massa in ingresso. Una traccia completa riuscita ha esattamente
il prodotto dei suoi fattori risolti. Ogni taglio finito conserva la massa
totale attraverso foglie complete, rifiutate e in sospeso, mentre la
porzione completata è al più uno. Ogni traccia finita riuscita appare in
tutti i tagli sufficientemente profondi, cosicché il limite non omette
successi difficili.

Un prodotto di prefisso definito limita pertanto la massa delle
continuazioni finite riuscite. L'uguaglianza richiede ulteriori prove di
totalità e coda evanescente. La selezione indefinita resta un rifiuto
tipizzato, le pause per risorse restano in sospeso e l'esaurimento
dell'orizzonte di prova preserva la massa non risolta. L'interfaccia
parziale STOP/BIT usa lo stesso protocollo a blocchi e ammette il modello
arrestato totale come caso speciale. La corrispondenza nativa e la totalità
del selettore richiedono comunque evidenze proprie.

`OutcomeTransitions` dà all'esecuzione live e al replay della storia un
unico contratto a riga completa. La predizione precede l'esito; lo stesso
esito catturato guida sia la transizione di stato sia l'apprendimento.
Una cattura proveniente da un dispatch trattenuto differente viene
rifiutata. I vecchi aggiornamenti si immergono ignorando l'esito, il che
dimostra la loro limitazione: storie pre-evento uguali danno risultati
della VM uguali indipendentemente dall'ordine degli esiti. Il modello
compone con l'addestramento a riga congelata e con la guardia nominale di
pubblicazione esistente. La decodifica di stato e banco resta una
premessa esplicita.

Un'implementazione deve conservare gli esiti completati effettivi
indipendentemente dalla selezione dei campioni di addestramento,
preservarne l'ordine e l'ownership del dispatch e usare la stessa
semantica di aggiornamento durante acquisizione, installazione ed
esecuzione live. Il solo confronto degli ancoraggi non stabilisce da dove
provenga una cattura fisica. Questi modelli specificano gli obblighi di
corrispondenza; non certificano ogni percorso nativo né sostituiscono il
replay vincolato alla sorgente.

`CausalJournal` separa un evento fisico completato dalla disponibilità dei
suoi byte target. Il binding controlla un journal completo e l'esatto
ancoraggio di revisione trattenuto. Il dispatch chiude tale journal fino
al completamento; un'azione esterna o una consegna non osservata
restituisce l'invocazione trattenuta. La pubblicazione riuscita preserva
la storia precedente, riempie lo slot riservato e conserva l'esito
effettivo. Un'azione nota senza byte del sensore può essere registrata,
mentre il suo target resta non disponibile. La conferma legacy non
trasporta alcun esito e non può essere trattata come replay causale
completo. La proiezione di cattura concorda con la semantica esistente
del target e ignora i byte di riavvio. L'identità nativa di ancoraggio
e slot, la fedeltà delle callback e il comportamento interno del cursore
richiedono evidenze di corrispondenza separate.

`check_physical_causal_export.py` controlla prenotazioni fisiche
congelate, fallimenti strutturati d'azione, byte target esatti e
osservazioni complete di pubblicazione del journal. Il replay controlla
ogni congiunto esportato della guardia di ownership, la freschezza dello
slot riservato, i rifiuti trattenuti, l'ordine indipendente di
completamento e la conservazione degli input legacy. I report distinguono
`captured_publications`, che conservano gli esiti completati, da
`legacy_publications`, che registrano eventi senza esiti. La preparazione
viene controllata per continuità dello stadio esterno, ownership
pubblicata invariata e limiti del budget di lavoro. I confronti tra
puntatori e radici native restano osservazioni di esecuzione fornite;
cursori interni dell'albero, comportamento dell'allocatore e verità
dell'adattatore fisico sono al di fuori di questa prova.

`CausalObservation` collega il contratto a riga completa a una callback
scalare nativa dichiarata: decodifica l'esatto esito little-endian a otto
byte, lo accoda agli input pre-evento trattenuti e preserva il loro
identificatore di interfaccia. Larghezze errate e byte fuori intervallo
vengono rifiutati. La lettura usa ancora la query pre-esito;
l'aggiornamento esegue il programma acquisito esportato sugli input
completati.

`AcquiredCausalObservation` estende tale contratto a eventi strutturati,
query, tracce e byte esatti di esito. Entrambi gli adattatori usano la
stessa legge di completamento degli input: accodare un valore decodificato
preservando l'interfaccia e l'intero prefisso degli input. Il
decodificatore di byte ha una verifica di andata e ritorno dimostrata e
non può fare aliasing su wire accettati distinti. L'ammissione di riga del
ricevitore confronta sorgente, query e contesto pre-evento completi,
inclusi dati sensoriali, posa e azione. Un controllo separato del journal
richiede lo stesso input pre-evento e il wire completo dell'esito. Queste
sono leggi del modello; l'adattatore nativo deve comunque fornire le righe
confrontate e le osservazioni di pubblicazione per stabilire la
corrispondenza implementativa.

`check_causal_snapshot.py` riesegue in replay storie esportate complete,
incluse le osservazioni precedenti a ciascuna lettura valutata, e
controlla l'installazione rispetto alla storia trattenuta. Banchi di
addestramento e di valutazione fresh, rami di ordine degli esiti, input
di aggiornamento completati, letture finali, previsioni e pubblicazione
nominale vengono controllati insieme. Controlli rigorosi rifiutano storia,
stato, input di esito, valori del banco contraffatti e revisioni
riutilizzate. Le identità di sorgente e di ricevuta nativa sono
conservate con l'esportazione congelata. Ciò stabilisce la corrispondenza
per gli snapshot esportati. Fedeltà della cattura nativa, autorità del
journal fisico, identità del puntatore di interfaccia, accettazione
dell'acquisizione e continuazioni interne della VM restano al di fuori di
tale evidenza; la semantica della callback scalare e l'associazione
esportazione-programma sono premesse esplicite.

La serializzazione tipizzata senza perdita è un obbligo separato. La
verifica di andata e ritorno del suo decodificatore dimostra
l'iniettività, e la ricodifica identifica l'immagine canonica, escludendo
alias accettati. Restringere le probabilità sul wire a tale immagine dà
massa totale al più uno. È normalizzata a una lunghezza scelta esattamente
quando la massa omessa è zero; lo XOR non rimuove questa condizione.
Questi modelli eseguibili stabiliscono la contabilizzazione di massa,
senza stabilire una rappresentazione appresa, la corrispondenza nativa
del valutatore, la dominanza del modello nullo o un limite statistico a
orizzonte infinito.

### Massimo KT a conteggio fisso {#fixed-count-kt-maximum}

I certificati di prova nativi stabiliscono il massimo KT esatto quando
l'intero istogramma per esito è fissato. Per dimensione dichiarata
dell'alfabeto `K > 0`, si definisca `R(a,n) = product(i < n, a + 2*i)`.
Una cella con conteggi `n_y` ha verosimiglianza
`product_y R(1,n_y) / R(K,sum_y n_y)`. Tra tutte le partizioni finite che
preservano ciascun conteggio di esito, il massimo è
`product_y (R(1,n_y) / R(K,n_y))`.

La prova costruisce una partizione che raggiunge questo valore: una cella
pura per esito, incluse le coordinate a conteggio zero. Deriva
positività, suddivisione, fusione, conservazione dell'intero istogramma,
eliminazione delle celle zero e divisione per la verosimiglianza empirica
fissata del genitore. Una legge separata sull'intervallo dei fattori mette
in relazione l'attraversamento raggruppato dei contatori a partire da zero
con lo stesso prodotto crescente. Conteggi totali uguali o il numero di
esiti osservati non possono sostituire l'intero istogramma o l'alfabeto
dichiarato.

I [certificati aritmetici costruttivi](https://github.com/verum-lang/verum/blob/main/verification/certificates/generate_fixed_kt.py)
usano induzione ed eliminazione dell'identità. Entrambi gli algoritmi di
controllo nativi verificano i rispettivi termini di prova; il replay
indipendente in Lean controlla i termini esatti con elenchi di assiomi
vuoti. Il produttore condivide lemmi controllati tramite applicazioni
ordinarie e prodotti bilanciati, evitando l'espansione ripetuta senza
ampliare il kernel fidato. Questi sono certificati portatili, non tattiche
aggiuntive del linguaggio sorgente.

Il [replay congelato del valutatore](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_fixed_kt_export.py)
ricostruisce i conteggi dalle coordinate ordinate di contesto, cella ed
esito, quindi controlla in Lean le frazioni esatte KT e di
verosimiglianza del genitore e l'inviluppo. I confronti tra frazioni
richiedono numeratori e denominatori positivi. Il replay vincola le
identità di esportazione, modello catturato, produttore e controllore e
richiede un roster di candidati fissato indipendentemente. Questa è
corrispondenza finita dell'esportazione; traduzione in Rust, leggi
generiche `Clone`/`Ord`, correttezza dell'implementazione di BigUint e
ownership fisica restano obblighi separati. Il limite è diagnostico: non
autorizza un predittore, l'ammissione, la potatura o il repricing.

### Capacità cieca rispetto all'esito {#outcome-blind-capacity}

`VerumExternalReplay/RefinementCapacity.lean` dimostra un limite
superiore finito stretto sulla verosimiglianza KT figlia divisa per la
massima verosimiglianza empirica del genitore. Per una dimensione fissata
positiva dell'alfabeto `K` e `n` osservazioni, siano `q = n / K` e
`r = n % K`, usando la divisione intera. Con il fattoriale crescente
`(a)_m` e `w(K,m) = (1/2)_m / ((K/2)_m * m^m)`, il limite è
`G(K,n) = n^n * w(K,q)^(K-r) * w(K,q+1)^r`, con `0^0 = 1`. La prova
copre ogni partizione di raffinamento finita di larghezza `K` e costruisce
una partizione che raggiunge l'uguaglianza: totali di etichette
bilanciati suddivisi in figli ad etichetta pura. Contesti vuoti
contribuiscono uno; i limiti si moltiplicano attraverso i contesti.

`VerumExternalReplay/CapacityRecurrence.lean` dimostra l'aggiornamento
esatto a un'osservazione, incluso il riporto del quoziente. Il limite non
è monotono nel conteggio dei campioni: ad esempio, `G(8,1) = 1/8` ma
`G(8,2) = 1/16`. Può escludere una soglia a un particolare prefisso; non
può giustificare lo scarto permanente di un candidato né l'accettazione di
uno senza il suo punteggio esatto. Un contesto singleton ha capacità
`1/K`, quindi raffinare contesti unici di stato esatto non può di per sé
fornire una generalizzazione predittiva condivisa attraverso stati non
visti.

Queste prove di aritmetica razionale usano gli assiomi standard di Lean
`propext`, `Classical.choice` e `Quot.sound`. Stabiliscono un massimo
algebrico finito, non un limite di errore statistico, l'esecuzione nativa
o la correttezza della contabilizzazione delle risorse. Il controllore di
replay nativo finito mantiene la propria politica di assiomi separata e
più restrittiva.

Per verosimiglianza positiva del genitore e `alpha*q` positivo, il
confronto esatto `Q / Pmax > 1 / (alpha*q)` è equivalente a
`alpha*q*Q > Pmax`. Qui `q` è la massa allocata di programma e sguardo. Il
confronto separato di preferenza di codice
`q*Qchild > QparentPredictive` non stabilisce un limite di falsi positivi
sotto ipotesi nulle arbitrarie.

`VerumExternalReplay/FiniteAdmission.lean` dimostra un limite di errore
finito condizionale su uno spazio comune di esiti i cui atomi sono
percorsi sperimentali completi. Se la massa predittiva somma al più a uno
e la massima verosimiglianza del genitore domina puntualmente la vera
probabilità nulla, la probabilità di rifiuto di un test è al più
`alpha*q`. L'unione su una famiglia finita pagata è al più `alpha*sum(q)`,
quindi al più `alpha` quando le allocazioni sommano al più a uno. Eventi
di rifiuto sovrapposti non richiedono alcuna assunzione di indipendenza.
Una selezione dipendente dai dati è coperta solo quando il suo rifiuto
implica che uno di quegli stessi test pagati rifiuti. Ogni ingresso
ripetuto viene addebitato; un nuovo nome o sguardo non è gratuito. Usare
`0 < alpha < 1` per un livello di errore non banale.

`VerumExternalReplay/FiniteRisk.lean` estende questa fondazione ai primi
attraversamenti a orizzonti finiti arbitrari. Una massa predittiva non
negativa fluisce da ciascuna storia al proprio insieme completo di possibili
esiti successivi senza aumentare. Le storie di primo attraversamento
formano un taglio: i discendenti di un attraversamento precedente non
vengono contati di nuovo. Il modello dimostra che la loro massa uguaglia
l'evento completo di percorso sotto un flusso nullo conservativo. Se la
massa nulla è limitata da un inviluppo `D`, allora l'attraversamento
`D <= alpha*q*Q` ha massa dell'evento al più `alpha*q`. Questo confronto
non usa alcuna divisione e resta definito su storie a massa nulla; il
rapporto stesso non deve necessariamente essere una supermartingala. Una
famiglia finita predichiarata con allocazione totale al più uno ha
rischio d'unione al più `alpha`, inclusi eventi sovrapposti.

La pubblicazione ritardata è coperta quando ciascun percorso pubblicato
conserva un attraversamento di soglia precedente autentico da quello stesso
esperimento. L'evento del percorso selezionato è quindi un sottoinsieme
dell'evento di attraversamento, cosicché la sua probabilità obbedisce allo
stesso limite. La selezione può dipendere dalla storia finita completa;
non deve necessariamente pubblicare l'attraversamento più precoce. Ciò non
autorizza un nuovo predittore, un confine sperimentale retrospettivo,
un'allocazione modificata o una ricevuta di attraversamento inventata.
Un'implementazione deve preservare l'ownership e il prefisso causale che
collegano la pubblicazione al suo attraversamento originale.

Il teorema richiede rami completi degli esiti, massa predittiva causale e
dominanza nulla puntuale. Non inferisce tali proprietà da una traccia
nativa riuscita. La semantica di probabilità a orizzonte infinito, le
dichiarazioni adattive, l'ownership trattenuta delle righe e il calcolo
esatto della verosimiglianza dell'implementazione richiedono prove di
corrispondenza proprie.

Queste sono garanzie condizionali esplicite. La prova non deriva la
dominanza della verosimiglianza nulla, la selezione causale del contesto
o un protocollo valido congelato di addestramento e valutazione dai
conteggi. Il predittore di ciascun test deve avere massa totale al più
uno sullo stesso spazio campionario completo; un punteggio marginale o di
prefisso da solo non fornisce tale premessa. Arresto a orizzonte infinito,
aggiornamenti nativi dei conteggi, identità degli alfabeti, calcolo della
verosimiglianza e decisioni effettive di ammissione richiedono comunque
evidenze separate.

La formazione di path dipendenti nominati controlla l'evidenza del path
base, il portatore della famiglia ed entrambe le fibre agli estremi. La
riduzione omogenea richiede un'effettiva evidenza di riflessività; soli
estremi di loop uguali non sono sufficienti. Vedere
[riduzioni cubiche](/it/docs/verification/cubical-hott#computational-univalence)
per i confini circostanti del controllore e dei dimostratori esterni.

Il trasporto ordinario su path controlla il valore sorgente rispetto al
tipo sinistro del path e restituisce il suo tipo destro. Solo l'evidenza
riflessiva computa al valore sorgente. Il trasporto cubico generalizzato
con una faccia di regolarità non è supportato da questo termine nominato.

I termini grezzi nominati `CoreTerm::HComp` e `CoreTerm::Glue` vengono
rifiutati (`UnsupportedCubical`) perché il binding generale di dimensione,
elementi parziali arbitrari ed equivalenze arbitrarie di incollamento
dipendente sono al di fuori del controllore nucleo nominato. La loro
sintassi grezza non può autorizzare riduzioni su facce. Separatamente,
`crates/verum_kernel/src/total_glue.rs` fornisce regole derivate di Glue
stretto (`GlueIndex`, `TotalGlue`, `GlueEquivalence`, `GlueCover`,
`PartialGlue`) per isomorfismi stretti sul frammento limitato
`Pi`/`Sigma`/`Path` su una faccia implicata o copertura parziale finita,
rieseguendo in replay proiezioni e sostituzioni d'intervallo o di termine
attraverso giudizi ordinari del kernel; queste regole derivate non
assegnano regole di tipizzazione o riduzione a `CoreTerm::Glue` arbitrari
né a equivalenze dipendenti generali. L'algebra canonica condivisa delle
facce (`cofibration.rs`) e il relativo lowering con scope del parser,
insieme all'algebra d'intervallo di De Morgan (`interval.rs`) e allo
scope esplicito di dimensione in `Context`, non sostituiscono la
composizione generale di Kan. L'eliminazione induttiva superiore viene
rifiutata perché l'evidenza di coerenza dei path non viene controllata.

La correttezza completa del calcolo nominato e la copertura end-to-end
completa delle prove superficiali non sono state stabilite. L'esportazione
esterna delle prove resta soggetta alle restrizioni descritte in
[esportazione delle prove](/it/docs/verification/proof-export).

## Vedi anche {#see-also}

- **[Integrazione SMT](/it/docs/architecture/smt-integration)** — il
  sottosistema SMT circostante (adattatori di solver, tattiche di ricerca
  delle prove).
- **[Verifica → verifica graduale](/it/docs/verification/gradual-verification)** — modello rivolto all'utente, attributo
  `@framework(...)`, audit del confine fidato.
- **[Verifica → routing SMT](/it/docs/verification/smt-routing)** —
  politica di selezione del solver.
- **[stdlib proof → PCC](/it/docs/stdlib/proof#proof-carrying-code-pcc-vr)** —
  formato dei certificati.
