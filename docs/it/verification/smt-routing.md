---
sidebar_position: 3
title: "Instradamento SMT"
description: "Documentazione Verum: Instradamento SMT."
locale: "it"
canonicalId: "verification/smt-routing"
canonicalSha256: "0bf38a8e3dedd8c4"
slug: "/it/docs/verification/smt-routing"
---

# Instradamento SMT {#smt-routing}

Il livello di verifica di Verum invia ciascuna obbligazione attraverso un
**router delle capability** che classifica l'obbligazione per teoria e
sceglie un backend adeguato. Questa pagina documenta la politica di
instradamento.

:::note{title="Dettaglio implementativo vs contratto del linguaggio"}
Il linguaggio in sé non assume **alcun impegno verso uno specifico
backend di verifica**. La versione attuale include più backend SMT
dietro il router perché tale combinazione copre le teorie richieste dal
livello di verifica di Verum. Ovunque qui sotto venga nominato uno
specifico profilo di backend, consideralo come una nota
sull'implementazione attuale — ciò che è portante è il contratto del
router. Una revisione futura potrà sostituire interamente i solver
sottostanti con un verificatore nativo di Verum; il contratto al di sopra
di questa pagina non cambia.
:::

## Avvio rapido {#quick-start}

Dimostra un calcolo del punto medio sicuro rispetto all'overflow
(`bounded_mid`) sotto `@verify(formal)` usando l'aritmetica intera
lineare instradata automaticamente al backend SMT:

```verum
@verify(formal)
fn bounded_mid(lo: Int, hi: Int { self >= lo }) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    assert_eq(bounded_mid(10, 20), 15);
    assert_eq(bounded_mid(5, 5), 5);
    print(f"smt-routing ok: mid={bounded_mid(10, 20)}");
}
```

## Perché più di un backend {#why-more-than-one-backend}

Nessuna singola procedura decisionale è la migliore su ogni teoria.
Empiricamente, le teorie si raggruppano in profili di capability, e il
router classifica le obbligazioni in uno di questi profili prima di
effettuare l'invio:

| Teoria                                    | Profilo di capability |
|-------------------------------------------|-----------------------|
| Aritmetica intera lineare (LIA)           | `arith-core` |
| Vettori di bit                            | `bv` |
| Array                                     | `array` |
| Quantificatori (generali, stile MBQI)     | `quantifier-mbqi` |
| Stringhe                                  | `strings` |
| Aritmetica reale non lineare              | `nlra` |
| Ricerca di modelli finiti                 | `fmf` |
| Sintesi (SyGuS)                           | `synthesis` |
| Ragionamento abduttivo                    | `abduction` |
| Ottimizzazione (MaxSMT)                   | `optimisation` |
| Interpolazione                            | `interpolation` |

Il **router delle capability** di Verum classifica ogni obbligazione in
base alle teorie che usa e la invia a un backend il cui profilo le
copre.

## Come richiedere l'instradamento {#how-you-request-routing}

Non selezioni i backend direttamente. Il router delle capability sceglie
il backend in base alla combinazione di teorie dell'obbligazione; tu
scegli la *strategia* (quanto sforzo dedicare). Le strategie che toccano
il livello SMT sono:

### `@verify(formal)` — singolo backend tramite il router (predefinito) {#verify-formal-single-backend-via-the-router-default}

Il router ispeziona ciascuna obbligazione. Le obbligazioni che mescolano
teorie classiche (LIA + vettori di bit + array) seguono il percorso
`arith-core`; le obbligazioni che coinvolgono stringhe, aritmetica non
lineare o ricerca di modelli finiti seguono i percorsi
`strings`/`nlra`/`fmf`. Le obbligazioni miste vanno al profilo che copre
tutte le teorie coinvolte.

### `@verify(fast)` — singolo backend, timeout ristretto {#verify-fast-single-backend-tight-timeout}

Stessa decisione del router, ma il backend riceve il 30% del timeout di
base e le tecniche costose (portafoglio, estrazione delle prove) vengono
saltate. Le obbligazioni che non si risolvono rapidamente tornano come
`unknown` e ricadono su un controllo a runtime.

### `@verify(thorough)` / `@verify(reliable)` — portafoglio {#verify-thorough-verify-reliable-portfolio}

Ciascuna obbligazione viene inviata a **più backend** insieme alla
ricerca di prove basata su tattiche, tutto in parallelo. Vince il primo
`unsat`:

- Entrambi `unsat`: accettata.
- Entrambi `sat` con controesempi concordanti: rifiutata con il
  controesempio.
- `unsat` da uno, `sat` dall'altro: **disaccordo tra backend** — il goal
  viene segnalato e richiede revisione manuale (molto raro).
- Timeout: gestiti secondo la politica `[verify]`.

Moltiplicatore di timeout: 2× rispetto alla base. Consigliato per
codice critico per la sicurezza.

### `@verify(certified)` — portafoglio più convalida incrociata ortogonale {#verify-certified-portfolio-plus-orthogonal-cross-validation}

Esegue `thorough` e in aggiunta riverifica l'obbligazione risultante con una
tecnica ortogonale (`solve_cross_validate`). Il disaccordo è un errore di
compilazione bloccante. I termini di prova nativi chiusi vengono verificati
tramite `verum check-proof` (`.vproof` / `verum-native/1`). Si noti che
`verum export` supporta `typed-ir` e `owl2-fs` e rifiuta i formati di
proof assistant esterni (Lean, Coq, Agda, Dedukti, Metamath) con codice
di uscita `106` prima di scrivere qualsiasi output — vedi
[Esportazione delle prove](./proof-export.md). Moltiplicatore di timeout: 3×.

### `@verify(synthesize)` — sintesi {#verify-synthesize-synthesis}

Tratta l'obbligazione come un *problema di sintesi* — data una specifica,
il verificatore deve generare un termine che la soddisfi anziché
controllarne uno fornito. Il router invia l'obbligazione a un backend il
cui profilo di capability copre la superficie di sintesi. L'obbligazione
deve contenere una specifica esplicita del target di sintesi
`SyGuSProblem`; le richieste di sintesi prive di una firma della funzione
target vengono rifiutate con un errore chiaro anziché essere silenziosamente
instradate attraverso la soddisfacibilità. Usata per generazione di
invarianti, completamento di buchi (*hole filling*) e ricerca di tattiche.
Moltiplicatore di timeout: 5×.

## Classificazione {#classification}

Il router delle capability classifica ciascuna obbligazione percorrendone
l'AST:

1. Percorre l'AST dell'obbligazione.
2. Etichetta ogni nodo con la sua teoria:
   - aritmetica (LIA / NIA)
   - vettore di bit
   - array
   - stringa
   - sequenza
   - datatype
   - quantificatore
3. Calcola l'unione delle teorie.
4. Cerca `(insieme-teorie, preferenza) → profilo di backend` nella
   tabella delle capability.

Ispeziona le decisioni di instradamento aggregate e le statistiche per
teoria con `verum smt-stats` (oppure `verum smt-stats --json`):

```text
  Strategy dispatch
    Single-engine routing:     3783  ( 98.8%)
    Parallel (thorough):         47  (  1.2%)
    Cross-validated:              0  (  0.0%)

  Per-theory breakdown
    LIA        3281 goals,  100.0% solved,    12.00 ms avg
    String      502 goals,   98.4% solved,    34.00 ms avg
```

## Fallback {#fallback}

Verum tratta i backend secondari non come una «seconda scelta», ma come
un **portafoglio di procedure decisionali complementari**. Backend
diversi hanno punti di forza disgiunti: quando uno restituisce `unknown`
su un'obbligazione, un altro la decide frequentemente, e
viceversa. Il fallback è automatico e trasparente — gli utenti non
selezionano mai i backend manualmente.

### Due livelli di instradamento {#two-levels-of-routing}

**Livello 1 — router delle capability di primo livello.** Ispeziona la
combinazione di teorie dell'obbligazione e sceglie fin da subito il
profilo di backend *preferito*. È ciò che usa `@verify(formal)`: un
backend per obbligazione, deciso tramite classificazione per teorie
(vedi tabella sopra).

**Livello 2 — fallback di chiusura sul percorso di prova.** Scatta
all'interno della pipeline di dimostrazione dei teoremi (`proof by auto`,
`proof by smt`, invio SMT a livello di tattica). La pipeline sottopone il
goal prima al backend primario. Su `Unknown`, il fallback reinvia la
*stessa obbligazione* a un backend complementare dotato di una diversa
procedura decisionale. Esiti:

- `Unsat` da qualsiasi backend → il goal è valido; il record di prova
  annota quale profilo di backend lo ha deciso.
- `Sat` → controesempio, rifiuto.
- Tutti `Unknown` → `SmtTimeout`, passa alla tattica successiva oppure
  viene segnalato come non dimostrato.

La telemetria e i metadati dell'involucro conservano il tag del backend
decisore affinché i revisori sappiano quale procedura decisionale ha
scaricato un'obbligazione.

### Trigger di fallback {#fallback-triggers}

```
primary Unknown    →  complementary backend (same obligation, new context)
complementary Tmo  →  primary (symmetric — less common in practice)
```

Configurabile tramite `verum.toml` (`[verify.modules."..."]` viene analizzato nello schema del manifest come chiave futura per gli override per modulo):

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

## Caching {#caching}

Ogni obbligazione possiede un'impronta SMT-LIB. I risultati delle prove
(ignorando la provenienza) vengono memorizzati nella cache tra una
compilazione e l'altra. La cache:

- è per singolo progetto (`.verum/verify-cache`, configurabile via `[verify].cache_dir`);
- sopravvive agli aggiornamenti di backend se la forma SMT-LIB
  dell'obbligazione è identica;
- viene invalidata quando le versioni dei backend cambiano in modi che
  potrebbero alterarne la semantica (teorie corrette, nuove procedure
  decisionali).

Ispeziona le statistiche di instradamento o svuota i verdetti memorizzati nella cache:

```bash
$ verum smt-stats              # stampa le statistiche di instradamento aggregate
$ verum smt-stats --reset      # cancella la telemetria in .verum/state/smt-stats.json
$ rm -rf .verum/verify-cache   # svuota i verdetti SMT nella cache per forzare la riverifica
```

## Telemetria {#telemetry}

Abilita le statistiche di instradamento persistenti con `verum build --smt-stats`
oppure `[verify].enable_telemetry = true` / `[verify].persist_stats = true` in
`verum.toml`. I conteggi e i tempi aggregati vengono scritti in
`.verum/state/smt-stats.json` (o `$VERUM_STATE_DIR/smt-stats.json`) e
ispezionati tramite `verum smt-stats [--json] [--reset]`.

## Scrivere obbligazioni adatte al solver {#writing-solver-friendly-obligations}

- **Evita i quantificatori illimitati** quando possibile.
  `forall i: Int. P(i)` è l'ultima risorsa;
  `forall i in 0..n. P(i)` è di solito sufficiente.
- **Mantieni locale la non linearità**. `a * b * c` va bene;
  `(a * b * c) / (d * e * f)` provoca facilmente rallentamenti.
- **Preferisci predicati con nome** (tramite riflessione) rispetto a
  formule espanse inline — il verificatore può riutilizzare i frammenti
  di prova.

## Limitazioni {#limitations}

- Gli aggiornamenti di backend sono testati sull'intera suite di
  conformità VCS, ma il comportamento dei backend non è riproducibile
  bit-per-bit tra versioni diverse.
- Il router è calibrato su un insieme di benchmark; carichi di lavoro
  insoliti possono subire un instradamento subottimale. Aumenta il
  livello della strategia (`@verify(thorough)`) anziché forzare un
  backend — il router sceglie sempre correttamente se dispone di tempo
  sufficiente.

## Il router, il kernel e la TCB {#the-router-the-kernel-and-the-tcb}

Il router delle capability sceglie *a quale* backend inviare; non ammette
il risultato di un risolutore nel kernel minimale delle prove. Un
involucro `SmtCertificate` trasporta byte opachi della traccia del
risolutore, un tag del backend, un tag della regola e un hash
dell'obbligazione. All'interno di `verum_kernel`, `replay_smt_cert`
valida questi campi dell'involucro (versione dello schema, backend noto,
traccia non vuota, tag della regola e hash dell'obbligazione) e poi
restituisce incondizionatamente
`Err(KernelError.UnsupportedSmtCertificate)` — le tracce dei risolutori
SMT **non** vengono ricostruite né ritenute fidate in modo indipendente
dal kernel delle prove.

Di conseguenza, le obbligazioni scaricate via SMT mantengono la fiducia
nel backend del risolutore instradato e nel livello di traduzione
`verum_smt::translate` (la convalida incrociata sotto
`@verify(reliable)` / `@verify(certified)` mitiga i difetti del singolo
risolutore richiedendo un accordo indipendente, anziché rieseguire i
passi del risolutore nel kernel). L'ammissione indipendente nel kernel si
applica ai termini di prova nativi chiusi (`.vproof` /
`verum-native/1`) controllati da `verum check-proof` e `verum_proof`.
Vedi **[Architettura → kernel fidato](/it/docs/architecture/trusted-kernel)**
per il bilancio completo dei confini di fiducia.

## La superficie decisionale di `SolverChoice` {#the-solverchoice-decision-surface}

Internamente, `verum_smt::capability_router::SolverChoice` classifica
ogni esito dell'invio in quattro categorie di instradamento:

| Categoria | Quando il router la sceglie |
|---|---|
| Singolo backend primario (`confidence`, `reason`) | L'obbligazione corrisponde a un profilo gestito in modo efficiente dal backend primario (LIA, vettori di bit, array, MaxSMT, interpolazione). |
| Singolo backend complementare (`confidence`, `reason`) | Stringhe, sequenze, ricerca di modelli finiti, sintesi, ragionamento abduttivo o aritmetica non lineare con quantificatori dove è preferito il backend complementare. |
| `Portfolio { timeout_ms, tie_breaker }` | Entrambi i backend eseguono in parallelo e vince la prima risposta definitiva; `tie_breaker` (`TieBreaker`) ordina le risposte simultanee. |
| `CrossValidate { strictness, timeout_ms }` | `@verify(reliable)` e `@verify(certified)` — entrambi i backend devono concordare in modo indipendente secondo `CrossValidationStrictness` (`ResultOnly`, `WithModel` o `WithProof`). |

I campi `confidence` (`[0.0, 1.0]`) e `reason` sono registrati sullo
struct interno `SolverChoice` per la diagnostica e il logging
dell'instradamento. Da CLI, i conteggi aggregati di instradamento
(singolo motore, portafoglio parallelo, convalidato in modo incrociato) e
le statistiche per teoria vengono ispezionati con `verum smt-stats` e
`verum smt-stats --json` (e azzerati con `verum smt-stats --reset`).

## Backend specializzati oltre al pool generico {#specialised-backends-beyond-the-general-purpose-pool}

Sono registrati tre backend aggiuntivi:

| Backend | Scopo |
|---------|-------|
| `dependent_backend` | obbligazioni Π/Σ che il livello SMT generale non può chiudere direttamente |
| `exhaustiveness_backend` | prove di esaustività del pattern matching |
| `refinement_backend` | controlli di sussunzione dei tipi di raffinamento |

Il router classifica ogni obbligazione nel backend *più ristretto* in
grado di deciderla; i backend generici più ampi fungono da fallback
quando quelli specializzati rifiutano. Ciò mantiene veloci i percorsi
specializzati rapidi e confina il percorso generale lento ai soli casi in
cui è necessario.

## Dispatcher specifici di dominio {#domain-specific-dispatchers}

Oltre ai backend generici, Verum fornisce *dispatcher* mirati — uno
per ciascun concetto del linguaggio Verum dotato di una procedura
decisionale a livello di verifica. Ogni dispatcher riutilizza
l'infrastruttura esistente del router delle capability (nessuna nuova
superficie FFI) e produce un esito strutturato che il verificatore mappa
su un livello diagnostico.

| Dispatcher | Scopo |
|---|---|
| `count_o_dispatch` | OWL 2 `count_o_unbounded` → Ricerca di modelli finiti quando il tipo di raffinamento circostante porta un limite di cardinalità. Vedi [OWL 2 §5](./owl2.md#5-the-counto-quantifier-of-quantity). |
| `count_o_recognizer` | Passo preliminare che percorre l'AST invocato da `RefinementVerifier::verify_refinement`. Rileva la forma congiuntiva canonica `count_o_unbounded`, costruisce una `CountOQuery` e la instrada attraverso il dispatcher sopra — rendendo il framework esteso portante anziché autonomo. |

L'esempio di `count_o_dispatch` illustra bene lo schema:

1. Il controllo dei raffinamenti lato Verum incontra
   `count_o_unbounded(None, P)` in un contesto come
   `{x : Int | x ≤ K ∧ x = count_o(_, P)}`.
2. Il dispatcher costruisce una `CountOQuery` (corpo del predicato in
   SMT-LIB, nome del sort dell'individuo, limite di cardinalità).
3. Un flag del router delle capability indica «ricerca di modelli finiti
   richiesta», instradando la query a un backend il cui profilo copre
   FMF.
4. Il dispatcher emette una `FmfQuery` su un sort non interpretato con
   cardinalità ≤ K, invoca il backend FMF ed estrae il conteggio dal
   modello trovato.
5. La `CountOResult` a 4 varianti (`Decided` / `BoundExceeded` /
   `Unsupported` / `Timeout`) viene mappata su promozione a errore /
   fallback silenzioso / fail-soft in base al livello diagnostico.

In modalità stub (con il backend FMF non collegato) il dispatcher
restituisce `Unsupported` e viene eseguito il fallback V1 `Maybe.None`
del chiamante — mantenendo aperto il percorso di compilazione senza
dipendere rigidamente da uno specifico solver esterno.

## Vedi anche {#see-also}

- **[Verifica graduale](/it/docs/verification/gradual-verification)**
  — la superficie a 13 strategie e l'architettura di invio a due livelli.
- **[Riflessione dei raffinamenti](/it/docs/verification/refinement-reflection)**
  — come i predicati riflessi estendono il vocabolario del verificatore
  senza espandere la TCB.
- **[Assiomi di framework](/it/docs/verification/framework-axioms)** —
  postulati espliciti (Lurie HTT, Connes, Petz, ...) per risultati che
  nessun backend SMT può chiudere.
- **[Architettura → integrazione SMT](/it/docs/architecture/smt-integration)**
  — la gestione interna delle obbligazioni nel compilatore.
- **[Architettura → kernel fidato](/it/docs/architecture/trusted-kernel)**
  — confini di fiducia che separano il controllo dei termini di prova
  nativi dalla validazione degli involucri SMT
  (`Err(KernelError.UnsupportedSmtCertificate)`).
