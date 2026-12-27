---
sidebar_position: 9
title: "Confini di fiducia del kernel"
description: "Il doppio verificatore autonomo verum_proof (verum-native/1), il confine fuori processo verum_source_proof, l'infrastruttura più ampia CoreTerm di verum_kernel e le garanzie esatte del replay dei certificati, delle attestazioni dei solver e dei registri di audit."
locale: "it"
canonicalId: "architecture/trusted-kernel"
canonicalSha256: "80e9415ff37a8e94"
slug: "/it/docs/architecture/trusted-kernel"
---

# Confini di fiducia del kernel {#kernel-trust-boundaries}

Verum separa la costruzione delle prove dalla verifica delle prove. Il confine è
un contratto eseguibile: un determinato verificatore accetta un determinato termine
a un determinato tipo. Tre crate distinti formano lo stack di verifica —
`verum_proof`, `verum_source_proof` e `verum_kernel` — e nominare un
crate da solo non identifica quale contratto di fiducia sia stato esercitato.

L'obiettivo architetturale è un linguaggio di sistema in cui prove, programmi
eseguibili e assunzioni esplicite restino collegati. Un collegamento affidabile
richiede di distinguere le seguenti superfici.

| Superficie | Crate | Input e autorità | Che cosa stabilisce l'accettazione |
|---|---|---|---|
| `admission::replay` (`verum-native/1`) | `verum_proof` | `Judgment` JSON rigoroso (`profile`, `statement`, `certificate`), verificato da **entrambi** `proof_checker` (sostituzione + WHNF) e `proof_checker_nbe` (NbE) | Entrambi gli algoritmi accettano il `Term` chiuso a `statement == claimed_type` sotto il fondamento selezionato (`Intensional` o `FunctionExtensionality` opt-in) |
| `process::worker_with_limits` (`verum-proof`) | `verum_proof` | Lo stesso giudizio `verum-native/1` in un processo figlio isolato con tetti `setrlimit` del sistema operativo e supervisione wall-clock | Lo stesso verdetto del doppio verificatore, più un `WorkerReceipt` verificato che isola gli input non fidati dal processo host |
| `replay` / `SourceReport::decode_for` | `verum_source_proof` | `SourceRequest` rigoroso (`verum-source-pi-id/1` o `verum-source-finite/1`), analizzato tramite `verum_fast_parser` ed elaborato in un giudizio `verum-native/1` in un worker isolato | I byte sorgente UTF-8 esatti e gli span corrispondono ai vincoli SHA-256, la decodifica limitata impone la busta JSON e i budget `AdmissionLimits`, e il giudizio elaborato supera `verum_proof`; **non** certifica il lowering del compilatore né l'esecuzione nativa |
| `proof_checker::Certificate::verify` e `proof_checker_nbe::verify_certificate` | `verum_proof` (riesportato da `verum_kernel`) | `Term` chiuso e `claimed_type` | Verifica diretta a singolo algoritmo su funzioni dipendenti, coppie, tipi identità, tipi di dati del primo ordine/indicizzati e definizioni locali |
| `infer` / `verify_full` / `verify_with_inductives` | `verum_kernel` | `CoreTerm` con nomi più ampio, contesto e registri di assiomi/induttivi | Accettazione secondo le regole di tale API e le assunzioni registrate |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | `verum_kernel` | Busta `SmtCertificate` e hash dell'obbligo atteso | Controlli della busta e associazione al goal, seguiti da un rifiuto esplicito (`KernelError::UnsupportedSmtCertificate`) finché non sarà disponibile la ricostruzione verificata regola per regola |
| Registri di audit e `VerificationVerdict::StructuralOnly` | `verum_kernel` | Manifest delle regole, citazioni e requisiti dichiarati | Ispezione strutturale e record di provenienza (`StructuralOnly`), distinti dal replay dei teoremi `Discharged` |

Fonti:
[`verum_proof/src/admission.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/admission.rs),
[`verum_proof/src/process.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/process.rs),
[`verum_proof/src/proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker.rs),
[`verum_proof/src/proof_checker_nbe.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker_nbe.rs),
[`verum_source_proof/src/lib.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/src/lib.rs),
[`verum_kernel/src/infer.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/infer.rs),
[`verum_kernel/src/support.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/support.rs).

## Avvio rapido {#quick-start}

Esegui un teorema aritmetico chiuso verificato senza assiomi esterni insieme al relativo `main` eseguibile:

```verum
/// Closed kernel-checked arithmetic claim verified without external axioms.
theorem zero_left_identity(n: Int)
    ensures 0 + n == n
{
    proof by auto
}

fn main() {
    let v = 0 + 99;
    assert_eq(v, 99);
    print(f"trusted-kernel zero_left_identity ok: {v}");
}
```

## Dove si colloca il kernel {#where-the-kernel-sits}

```mermaid
flowchart LR
    SRC["Dichiarazione sorgente Verum"] --> SP["verum_source_proof<br/>(worker isolato: pi-id/1 o finite/1)"]
    SP --> C["Giudizio chiuso verum-native/1"]
    P["Produttore diretto di certificati"] --> C
    C --> ADM["verum_proof::admission<br/>(decodifica rigorosa + limiti strutturali)"]
    ADM --> A["proof_checker (sostituzione + WHNF)"]
    ADM --> B["proof_checker_nbe (NbE)"]
    A --> V["ReplayOutcome::Accepted<br/>(entrambi devono concordare)"]
    B --> V
    S["Risultato risolutore SMT + SmtCertificate"] --> R["Busta verum_kernel + controlli hash"]
    R --> W["Rifiutato: UnsupportedSmtCertificate"]
    F["Dichiarazioni di framework e manifest"] --> T["VerificationVerdict::StructuralOnly"]
```

Per il percorso minimo dei certificati, non è necessario fidarsi della ricerca
di tattiche e dell'elaborazione affinché producano termini ben tipizzati: il risultato viene verificato di nuovo.
Tuttavia, verificare un termine non stabilisce che il suo tipo dichiarato sia
l'enunciato inteso dall'utente. Collegare enunciati sorgente, definizioni
importate e certificati è un obbligo separato del produttore e del consumatore.

Il ponte dall'AST al goal minimo rifiuta esplicitamente parametri di teorema e
clausole `requires`, contratti di funzione nel sorgente e tipi di raffinamento nel sorgente.
Questi percorsi restituiscono `UnsupportedExpression` prima di costruire un goal
del kernel. Gli input formali espliciti `VerificationGoal` restano un'API separata. Vedi il [confine da sorgente a goal](../verification/knowledge-systems.md#source-to-goal-boundary)
per il frammento accettato e gli esiti di rifiuto.

## `verum_proof` e il doppio verificatore `verum-native/1` {#verumproof-and-the-verum-native-1-dual-checker}

`crates/verum_proof` (`#![forbid(unsafe_code)]`) è il crate autonomo e portabile
per la verifica dei termini di prova; `verum_kernel::proof_checker` e
`verum_kernel::proof_checker_nbe` sono sottili riesportazioni dei suoi moduli.

Il punto di ingresso per l'ammissione `verum_proof::admission::replay` impone una pipeline
rigorosa a più fasi per il profilo **`verum-native/1`** (intensionale; il
verificatore può anche attivare esplicitamente `verum-native-funext/1` per l'estensionalità
delle funzioni, e gli artefatti inviati non possono rafforzare silenziosamente il
profilo selezionato):

1. **Decodifica rigorosa e limiti strutturali (`AdmissionLimits`)**: impone
   la dimensione massima in byte dell'input, la profondità iterativa di annidamento dei contenitori JSON, il conteggio dei nodi
   e la profondità dei termini senza overflow da deserializzazione ricorsiva; rifiuta campi JSON
   sconosciuti o duplicati.
2. **Legame di scope e di enunciato**: verifica che tutte le variabili di de Bruijn siano
   chiuse all'interno dei rispettivi binder e che `judgment.statement ==
   judgment.certificate.claimed_type`.
3. **Doppio controllo indipendente dei termini**: esegue **entrambi** il verificatore
   a sostituzione/WHNF (`Certificate::verify_with_foundation`) e il verificatore a
   normalizzazione per valutazione (`proof_checker_nbe::verify_certificate_with_foundation`). Entrambi
   devono avere successo per ottenere `ReplayOutcome::Accepted`.
4. **Esiti operativi tipizzati e identità del verificatore**: ogni fallimento viene mappato su
   un `ReplayOutcome` esplicito (`Accepted`, `Rejected`, `Unsupported`,
   `ResourceExhausted`, `Inconclusive`) in modo che il carburante di normalizzazione o i limiti
   strutturali non si travestano mai da rifiuto semantico. Ogni `Report` trasporta un
   digest BLAKE3 `checker_identity()` calcolato sulla politica di ammissione, sul profilo
   e sui sorgenti del verificatore.

Per gli input non fidati, `verum_proof::process` (e il binario `verum-proof`)
esegue il replay in un processo figlio isolato con tetti `setrlimit` del sistema operativo
(`RLIMIT_CPU`, `RLIMIT_STACK`, `RLIMIT_FSIZE`, `RLIMIT_CORE = 0` e
`RLIMIT_AS` su Unix non-macOS) più la supervisione wall-clock del padre, verificando
il `WorkerReceipt` restituito prima di accettare il verdetto.

## Confine sorgente fuori processo `verum_source_proof` {#verumsourceproof-out-of-process-source-boundary}

`crates/verum_source_proof` fornisce l'elaborazione opt-in su sorgente esatto al di sopra
del parser di produzione (`verum_fast_parser`) e di `verum_proof`:

- **Due profili espliciti**: `verum-source-pi-id/1` elabora una dichiarazione
  selezionata di primo livello `theorem`, `lemma` o `corollary` (inclusi prodotti
  dipendenti scritti con `forall` oppure ipotesi di legge dipendenti di rango 2 solo-meta
  `fn<i: meta X>() -> E(...)` istanziate tramite applicazione esplicita di termine
  `law(j)`, rifiutando le dichiarazioni con attributi che richiedono una semantica
  esplicita); `verum-source-finite/1` verifica i contratti di un frammento sorgente
  finito totale.
- **Legame esatto con il sorgente**: ogni `SourceReport` vincola il digest SHA-256 dei
  byte completi del sorgente, lo span UTF-8 esatto della dichiarazione, l'identità
  dell'elaboratore e i `Report` e `Judgment` `verum-native/1` incorporati
  (`SourceOutcome`: `Verified`, `Rejected`, `Unsupported`, `Inconclusive`,
  `Unavailable`).
- **Isolamento fuori processo e decodifica limitata del report**: le richieste sorgente
  non fidate vengono eseguite in un processo worker delimitato (`WORKER_LIMITS`,
  binario `verum-source-replay`) anziché in-process dentro un server o un IDE.
  I chiamanti decodificano e convalidano l'output del worker tramite `SourceReport::decode_for(&bytes, &request)`
  (o `SourceReport::decode_bounded` + `validate_for`), che esegue un controllo iterativo
  a stack `O(1)` sulla busta JSON (`REPORT_JSON_NESTING_LIMIT`) e
  impone i limiti strutturali `AdmissionLimits` — gestendo report di prova validi
  più profondi di 128 contenitori JSON su stack ordinari — prima di verificare profilo,
  dichiarazione, hash di sorgente/span, identità dell'elaboratore e coerenza del
  verificatore nativo.
- **Limite di ambito**: nessun profilo sorgente certifica il lowering del compilatore,
  l'esecuzione del bytecode o la generazione di codice nativo.

Per un grafo di dimostrazioni Pi/Id, `verum-source-replay --modules-review` propone un obiettivo da esaminare. Conserva l’obiettivo approvato separatamente dai dati in ingresso. `verum-source-replay --modules-replay approved.json` confronta con esso l’intero grafo delle importazioni e invia ogni giudizio chiuso a `verum-proof` nella stessa directory. La sola proposta non certifica il teorema.

## Il calcolo CoreTerm {#the-coreterm-calculus}

Due linguaggi di termini hanno ruoli distinti:

- **`proof_checker::Term`** utilizza indici di de Bruijn, espressioni di livello
  di universo, funzioni dipendenti e coppie, tipi identità, riflessività
  e un eliminatore di trasporto indicizzato sugli estremi. Trasporta inoltre dichiarazioni
  complete di tipi di dati del primo ordine con campi e indici dipendenti, costruttori
  propri, induzione indicizzata e definizioni locali verificate. Non possiede alcun costruttore
  arbitrario `Axiom`, SMT, di raffinamento o cubico.
- **`term::CoreTerm`** è la rappresentazione più ampia con binder nominati utilizzata
  dall'infrastruttura di elaborazione e verifica. Rappresenta anche
  raffinamenti, operazioni cubiche, quozienti, tipi induttivi, modalità e
  assiomi registrati. La presenza di un costruttore non dimostra che ogni
  uso nel linguaggio di superficie effettui il lowering verso il linguaggio minimale dei certificati.

Vedi il [riferimento alle regole dei termini di prova](../verification/trusted-kernel.md)
per il frammento accettato. I consumatori devono nominare quale calcolo utilizza un artefatto
memorizzato; i due non possono essere scambiati cambiando un'etichetta di formato.

## Regole di tipizzazione {#typing-rules}

Il verificatore minimale di certificati parte da un contesto vuoto. Convalida
il tipo dichiarato, inferisce il tipo del termine di prova, quindi verifica la conversione.
I livelli di universo e le sostituzioni dipendenti fanno parte di questo controllo.
Un giudizio accettato in contesto aperto è condizionato a tale contesto; non è
un teorema chiuso finché le sue assunzioni non vengono scaricate o astratte.

La funzione nominata `verify_full` riceve un registro di assiomi; `verify_with_inductives`
riceve anche un registro di tipi induttivi. I loro confini di fiducia includono le
dichiarazioni verificate e le assunzioni esplicite usate da tali percorsi. Un audit riuscito del registro non sostituisce la
verifica di una particolare prova rispetto al suo enunciato completo.

Per `CoreTerm::Refine` con nomi, la formazione richiede un tipo base in un universo
e un predicato aperto di tipo `Prop` nel contesto esteso dal binder di raffinamento.
Il verificatore normalizza il tipo inferito del predicato e impone indipendentemente
la restrizione di profondità. Un ordinario booleano, un valore di dato, un tipo o una prova
di un'altra proposizione non possono sostituire la proposizione stessa. Un predicato sorgente
booleano necessita di una riflessione verificata in una proposizione prima di questo confine.
La formazione stabilisce che il raffinamento è un tipo; non fornisce alcun abitante
e non dimostra alcuna istanza del suo predicato. Questa regola non estende il separato
calcolo portabile dei certificati con un costruttore di raffinamento.

## La funzione substitute {#the-substitute-function}

Il verificatore minimale implementa l'evitamento della cattura tramite shifting
e sostituzione di de Bruijn. L'implementazione più ampia `CoreTerm` usa
binder nominati e generazione di nomi freschi. Gli algoritmi operano su
portatori diversi e vengono testati separatamente.

Un test di sostituzione può rilevare un difetto concreto di implementazione. Un teorema
completo di preservazione metateorica metterebbe inoltre in relazione tutti gli input,
i contesti e le riduzioni ammissibili. Queste sono forme diverse di evidenza.

## Uguaglianza definizionale {#definitional-equality}

La conversione dipende dal verificatore scelto e dall'ambiente a sua
disposizione. Il normalizzatore più ampio può espandere definizioni trasparenti del registro
quando gli viene fornito il relativo registro; un assioma opaco rimane opaco. Pertanto,
l'aggiunta di un registro può abilitare uguaglianze che una chiamata priva di registro non può
stabilire. Condividere codice di normalizzazione non rende i punti di ingresso
intercambiabili.

Un verificatore limitato può non riuscire a completare una conversione. I consumatori devono conservare
tale esito di risorsa anziché dedurre che la proposizione sia falsa.
Il [profilo del sistema di conoscenza](../verification/knowledge-systems.md)
specifica come mantenere questa distinzione nelle evidenze di verifica memorizzate.

## `AxiomRegistry` {#axiomregistry}

Il registro memorizza dichiarazioni nominate, tipi dichiarati e attribuzione del
framework. Definizioni trasparenti e assunzioni opache hanno ruoli
diversi: una definizione ha un corpo da verificare; un postulato estende ciò che può essere
assunto. Un riferimento bibliografico descrive la provenienza di un'assunzione,
non un termine di prova che stabilisce tale assunzione.

La classificazione del profilo fondazionale può esporre incompatibilità
dichiarate e citazioni irrisolte. Non dimostra la consistenza relativa né
costruisce un'interpretazione fedele tra fondamenti arbitrari.

## Il certificato SMT {#the-smt-certificate}

`SmtCertificate` trasporta una versione della busta, l'identità del backend, i byte della traccia,
l'hash dell'obbligo e metadati diagnostici. Il kernel eseguibile valida la
busta prima di segnalare `UnsupportedSmtCertificate`: l'output opaco del solver
non dispone di alcuna ricostruzione verificata e non può produrre un testimone di assioma né una prova.
Le buste malformate conservano i propri errori di validazione specifici.

`replay_smt_cert_with_obligation` confronta inoltre l'hash atteso fornito
prima di rifiutare le evidenze non supportate. Ciò rileva una busta destinata a un
obbligo diverso; un hash corrispondente non è né una prova né il permesso di
ammettere il risultato del solver. L'hash atteso deve provenire dal goal consumatore,
non dal certificato stesso.

L'ammissione richiede una ricostruzione verificata regola per regola o una procedura di decisione
verificata applicata esattamente all'obbligo. La diagnostica e le tracce del solver restano
evidenze utili per l'indagine, ma non sono derivazioni `.vproof` minimali.
L'inventario astratto delle regole registra `K_Smt` come `Unsupported` e lo esclude
dalle regole di inferenza esportate e dagli aggregati di teoremi. In `verum_kernel::verdict`,
le ispezioni strutturali, gli audit dei manifest e i controlli delle citazioni riportano
`VerificationVerdict::StructuralOnly` — esplicitamente distinto da
`VerificationVerdict::Discharged` — affinché le osservazioni diagnostiche non conferiscano mai
autorità di scarico dei teoremi.

## Enumerazione della TCB {#tcb-enumeration}

Per un certificato minimale chiuso, il confine di esecuzione include il
verificatore scelto, il decodificatore dei certificati, la toolchain/runtime dell'host e la macchina.
Il confine di significato include inoltre la corrispondenza tra
`claimed_type` e l'enunciato inteso dall'utente.

Percorsi più ampi aggiungono le proprie assunzioni: registri, attestazioni dei solver,
assunzioni di prove esterne o semantica di compilazione. Mantieni queste dipendenze
allegate al risultato. L'auto-hosting cambia il linguaggio di implementazione;
di per sé non rimuove la fiducia nel compilatore né stabilisce la consistenza.

`KernelV0Kernel` invoca il verificatore diretto di certificati prima di ispezionare
il proprio manifest di bootstrap e i requisiti dichiarati di metateoria. Aggiunge quindi
controlli di policy, piuttosto che un terzo algoritmo indipendente di controllo dei termini.
Vedi [verifica differenziale](../verification/two-kernel-architecture.md).

## Copertura dei test {#test-coverage}

Eseguire da un checkout del linguaggio Verum:

```bash
cargo test -p verum_proof
cargo test -p verum_source_proof
cargo test -p verum_kernel --lib
verum audit --proof-term-library --format json
verum audit --differential-kernel --format json
```

I comandi di audit usano il binario `verum` sul percorso selezionato. Registra la sua
identità e conserva i controlli positivi e di rifiuto insieme al rapporto. Una suite superata
fornisce evidenza per i casi esercitati; un manifest pulito o la concordanza
tra verificatori non costituisce una dimostrazione della correttezza dell'intera implementazione.

## Vedi anche {#see-also}

- [Profilo di verifica del sistema di conoscenza](../verification/knowledge-systems.md)
  — controlli riproducibili e un contratto di integrazione Noesis.
- [Verificatore fidato di termini di prova](../verification/trusted-kernel.md)
  — regole, linguaggio dei certificati e limiti.
- [Verifica con dimostratori esterni](./external-prover-verification.md)
  — che cosa stabilisce l'accettazione da parte di strumenti esterni.
- [Pipeline di verifica](./verification-pipeline.md)
  — integrazione rivolta al compilatore.
