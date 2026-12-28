---
sidebar_position: 8
title: Integrazione SMT
description: "Come verum_smt traduce gli obblighi in SMT-LIB, instrada le teorie tra gli adattatori di solver, esegue portfolio, memorizza i risultati in cache e applica il confine di fiducia tra solver e kernel."
locale: "it"
canonicalId: "architecture/smt-integration"
canonicalSha256: "357fe33febb3c9a9"
slug: "/it/docs/architecture/smt-integration"
---

# Integrazione SMT {#smt-integration}

`verum_smt` è il ponte tra il type checker e il sottosistema SMT.
Viene eseguito durante la **Fase 3a** (verifica dei contratti)
e il sottopassaggio di raffinamento / verificatore dipendente della **Fase 4**
(analisi semantica) — vedi la
**[pipeline di verifica](/it/docs/architecture/verification-pipeline)**
per gli stadi interni del sottosistema (5.1–5.7 di seguito rappresentano la
numerazione propria del sottosistema SMT, non fasi pubbliche della
compilazione).

:::note{title="Sulla scelta del solver"}
Lo strato di verifica di Verum è **agnostico rispetto al backend** a livello
di linguaggio. Il compilatore smista gli obblighi agli adattatori di solver
dietro un router per capability attraverso il trait di adattatore `SmtBackend`.
Ciò che è portante è il contratto dell'adattatore verso il resto del
compilatore, non un singolo solver esterno.
:::

## Avvio rapido {#quick-start}

Esegui un teorema aritmetico instradato attraverso il traduttore SMT di Verum e verificato automaticamente insieme al codice eseguibile:

```verum
/// Arithmetic obligation routed through Verum's SMT translator and verified automatically.
theorem max_ge_both(a: Int, b: Int)
    ensures (if a >= b { a } else { b }) >= a && (if a >= b { a } else { b }) >= b
{
    proof by auto
}

fn max_int(a: Int, b: Int) -> Int {
    if a >= b { a } else { b }
}

fn main() {
    let m = max_int(17, 42);
    assert_eq(m, 42);
    print(f"smt-integration max_int(17, 42) = {m}");
}
```

## Architettura {#architecture}

```mermaid
flowchart TD
    IN[["Obbligo (IR tipata)"]]
    ES["expr_to_smtlib<br/><i>IR tipata → SMT-LIB</i>"]
    RR["refinement_reflection<br/><i>inietta definizioni riflesse</i>"]
    CR["capability_router<br/><i>classifica teoria → scegli adattatore</i>"]
    A1[["Adattatore A"]]
    A2[["Adattatore B"]]
    PF["portfolio_executor"]
    CACHE[["cache + telemetria"]]

    IN --> ES --> RR --> CR
    CR --> A1
    CR --> A2
    CR --> PF
    A1 --> CACHE
    A2 --> CACHE
    PF --> CACHE
```

Ogni blocco a monte di `CACHE` risiede in `verum_smt`. Il confine con il resto
del compilatore è il trait di adattatore `SmtBackend` (`backend_trait.rs` +
`solver.rs`), con `PortfolioSolver` in `solver_adapters.rs` e i metadati delle
capability in `solver_capability.rs`; gli adattatori concreti risiedono dietro
feature flag
in modo che la stessa pipeline di compilazione possa essere collegata a un
diverso insieme di solver senza toccare il verificatore.

## Traduzione {#translation}

`expr_to_smtlib.rs` percorre un'espressione di raffinamento / contratto ed
emette SMT-LIB:

```text
Verum: x > 0 && x < 100
SMT:   (and (> x 0) (< x 100))

Verum: forall i in 0..xs.len(). xs[i] < key
SMT:   (forall ((i Int))
         (=> (and (>= i 0) (< i (List.len xs)))
             (< (List.get xs i) key)))
```

Tipi di dato, generici e tipi di raffinamento vengono codificati nel sistema
nativo di datatype / sort del solver attraverso l'API astratta dell'adattatore
— il verificatore non incorpora mai sintassi specifica di un adattatore nel
proprio codice.

## Riflessione dei raffinamenti {#refinement-reflection}

Una funzione riflessa diventa una dichiarazione più un assioma definitorio:

```text
(define-fun-rec is_sorted ((xs (List Int))) Bool
  (match xs
    ((nil) true)
    ((cons x rest)
      (match rest
        ((nil) true)
        ((cons y _) (and (<= x y) (is_sorted rest)))))))
```

Ciò significa che le definizioni riflesse sono entità di prima classe nel
linguaggio degli obblighi — i predicati di raffinamento possono chiamarle e
l'adattatore SMT vede la stessa struttura ricorsiva vista dal verificatore.

## Instradamento per capability {#capability-routing}

`capability_router.rs` classifica ogni obbligo in base alle teorie che tocca
(aritmetica lineare / non lineare, bitvector, array, stringhe, modello finito,
tipi di dato ricorsivi, alternanza di quantificatori, …). La classificazione è
meccanica: il router percorre l'albero SMT-LIB, etichetta ogni nodo con il suo
contributo teorico, unisce le etichette fino a ottenere la firma dell'obbligo e
cerca la firma in una tabella delle capability che conosce quali adattatori
sanno dimostrare cosa.

L'output del router è un elenco ordinato di adattatori per ciascun obbligo, non
una singola scelta — l'esecutore (sotto) decide se eseguire da solo il primo
adattatore, mettere in gara due adattatori o eseguire un portfolio.

## Selettore di backend {#backend-switcher}

`backend_switcher.rs` implementa quattro strategie di esecuzione sopra la
classifica del router:

- **Manual** — un adattatore fisso, ignorando la classifica.
- **Auto** — l'adattatore in cima alla classifica; l'impostazione predefinita
  per obblighi economici.
- **Fallback** — prova l'adattatore principale; in caso di timeout / risultato
  `unknown`, ripiega scorrendo la classifica.
- **Portfolio** — mette in gara più adattatori in parallelo.

## Portfolio {#portfolio}

`portfolio_executor.rs`:

1. Avvia ogni adattatore disponibile sullo stesso obbligo.
2. Attende il primo risultato conclusivo oppure il timeout.
3. Esegue la validazione incrociata:
   - tutti gli adattatori restituiscono `unsat` → accettato.
   - tutti restituiscono `sat` (controesempio) → rifiutato, all'utente viene
     mostrato un controesempio.
   - gli adattatori sono in disaccordo (uno `unsat`, un altro `sat`) →
     la **discordanza** viene segnalata come errore bloccante, mai risolta
     silenziosamente.
   - i timeout vengono gestiti secondo la policy (vedi *Configurazione* più avanti).

Utilizzato per `@verify(thorough)` e `@verify(certified)`. Una discordanza è
trattata come un bug dello strato SMT, non come un verdetto di verifica —
l'obbligo non avanza.

## Caching {#caching}

Ogni obbligo ha un'impronta canonizzata SMT-LIB (SHA-256). I risultati delle
prove vengono memorizzati nella cache per progetto sotto `.verum/verify-cache`.
Regole di invalidazione:

- **Cache hit**: ri-valida il risultato salvato rispetto all'impronta corrente
  dell'obbligo; se corrisponde, l'obbligo viene cortocircuitato e il risultato
  riutilizzato.
- **Aggiornamento di un adattatore**: le impronte includono la versione
  dell'adattatore, quindi un aggiornamento di adattatore invalida le voci
  parziali mantenendo qualsiasi obbligo il cui adattatore non sia cambiato.
- **Aggiornamento del compilatore**: `config_hash` partecipa all'impronta,
  quindi un avanzamento di versione del compilatore ripulisce la cache come
  effetto collaterale.

## Telemetria e statistiche di instradamento {#telemetry-routing-statistics}

Ogni chiamata `check()` dell'adattatore registra la scelta di instradamento,
l'esito (SAT / UNSAT / unknown), il tempo trascorso e la classe teorica in un
`Arc<RoutingStats>` condiviso sulla `Session`. La CLI espone questi dati:

```bash
verum build --smt-stats      # salva le statistiche in .verum/state/smt-stats.json
verum smt-stats              # stampa un report leggibile
verum smt-stats --json       # JSON leggibile dalle macchine
verum smt-stats --reset      # azzera dopo la stampa
```

Il `Context` della sessione (`verum_smt/context.rs`) registra automaticamente
a ogni chiamata `check()` quando è installato un collettore di statistiche di
instradamento tramite `context.with_routing_stats(arc)`. Sia la fase di
verifica dei contratti sia il verificatore dei raffinamenti collegano
automaticamente il collettore della sessione.

## Ricerca delle prove {#proof-search}

`proof_search.rs` implementa le primitive di tattica:

- `auto` — chiamata all'adattatore con configurazione predefinita.
- `omega` — frammento intero lineare (Presburger).
- `ring` — riscrittura mediante assiomi di anello.
- `simp [rules]` — riscrittura di semplificazione.
- `induction` — induzione strutturale.
- `cases` — suddivisione per casi.

Le tattiche si compongono tramite il linguaggio combinatorio di `tactics.rs`;
gli utenti le scrivono attraverso l'attributo `@verify` e la superficie DSL
delle prove documentata in
**[Verifica → prove](/it/docs/verification/proofs)**.

## Estrazione delle prove e confine di replay {#proof-extraction-and-replay-boundary}

`verum_smt::proof_extraction` richiede al solver oggetti di prova e unsat core
a partire da una risposta `unsat`, li analizza in log diagnostici strutturati di
prova e supporta l'esportazione di tali strutture per ispezione e caching.

:::caution{title="Confine di replay dei certificati SMT"}
La ricostruzione completa regola per regola dei termini di prova SMT nel
kernel fidato **non** è implementata. In `verum_kernel`, `replay_smt_cert` e
`replay_smt_cert_with_obligation` validano l'involucro `SmtCertificate`
(versione dello schema, tag di backend riconosciuto, traccia non vuota, tag di
regola e hash dell'obbligo fornito dal chiamante) e poi **rifiutano
esplicitamente le tracce opache del solver con
`KernelError::UnsupportedSmtCertificate`**.

L'ispezione diagnostica o strutturale priva di una derivazione riprodotta in
modo indipendente nel kernel produce `VerificationVerdict::StructuralOnly` —
mai lo scarico del teorema. Di conseguenza, **i solver SMT restano all'interno
del confine di fiducia per gli obblighi scaricati tramite SMT**. La rimozione
dei solver dalla trusted computing base si applica solo alle prove
controllate direttamente come termini di prova nativi chiusi sotto
`verum_proof` (`verum-native/1`); vedi
**[Confini di fiducia del kernel](/it/docs/architecture/trusted-kernel)**.
:::

## Tattica cubica {#cubical-tactic}

`cubical_tactic.rs` gestisce gli obblighi cubici / HoTT che l'SMT ordinario non
può scaricare:

- Riduzione dei cammini.
- Coerenza degli HIT.
- Normalizzazione del trasporto.
- Semplificazione glue / unglue.
- Riscritture categoriali (associatività, leggi di identità, …).

Decompone gli obblighi in frammenti più piccoli, smista quelli decidibili allo
strato SMT e applica il sistema di riscrittura cubica per il resto.

## Caratteristiche prestazionali {#performance-characteristics}

La latenza di risoluzione dipende principalmente dalle teorie toccate da
ciascun obbligo e dai budget configurati di timeout e portfolio:

| Frammento teorico | Profilo tipico del solver |
|---|---|
| Aritmetica intera lineare (`LIA`) e bitvector a larghezza fissa (`BV`) | Frammenti decidibili gestiti rapidamente sul percorso predefinito a singolo adattatore. |
| Array + quantificatori | Sensibile all'istanziazione dei trigger e alla profondità delle definizioni riflesse; limitato dal timeout per singola query. |
| Stringhe e aritmetica non lineare (`NIA`) | Costo di ricerca sensibilmente più elevato; instradato verso adattatori specializzati o gare in portfolio. |
| Riscrittura cubica / dei cammini | Decomposta da `cubical_tactic.rs` prima di consegnare i sotto-obblighi decidibili all'SMT. |

Misura il mix effettivo degli obblighi e i tempi dei solver sul tuo progetto
con `verum build --smt-stats`, `verum smt-stats`, oppure `[verify].enable_telemetry` /
`[verify].persist_stats` in `verum.toml`, e riutilizza tra le build i verdetti
degli obblighi invariati tramite `.verum/verify-cache`.

## Parametri di configurazione {#configuration-knobs}

Il verificatore espone i propri parametri regolabili tramite struct di
configurazione tipizzate, ciascuna con un `Default` allineato ai valori
predefiniti di specifica. I campi descritti di seguito sono i parametri **a
livello di linguaggio** — descrivono comportamenti che l'autore di un progetto
Verum può ragionevolmente configurare, non parametri interni di un adattatore
specifico di solver. La messa a punto specifica dell'adattatore appartiene alla
superficie di configurazione propria dell'adattatore.

### `RefinementConfig` — verifica dei tipi di raffinamento {#refinementconfig-refinement-type-verification}

Utilizzata da `RefinementChecker::check_with_smt` e
`verify_refinement_with_assumptions` per interrogazioni di sottotipaggio con
raffinamento (`T{φ1} <: T{φ2} iff φ1 ⇒ φ2`).

| Campo            | Predefinito | Effetto |
|------------------|------------:|---------|
| `enable_smt`     | `true`      | Abilita il percorso SMT; quando `false`, ripiega sulla sussunzione puramente sintattica. |
| `timeout_ms`     |      `100`  | Budget per singola query. |
| `enable_cache`   | `true`      | Memorizza in cache le condizioni di verifica per impronta SHA-256. |
| `max_cache_size` |    `10 000` | Limite alla dimensione della mappa di cache; le voci più vecchie vengono espulse in caso di overflow. |

Il timeout raggiunge lo strato SMT tramite il setter tipizzato di timeout del
trait dell'adattatore, non scrivendo chiavi di parametri specifiche del solver
dal verificatore.

### `QEConfig` — eliminazione dei quantificatori {#qeconfig-quantifier-elimination}

Utilizzata da `QuantifierEliminator` per sintesi di invarianti, calcolo della
precondizione più debole e proiezione dei raffinamenti.

| Campo                  | Predefinito | Effetto |
|------------------------|------------:|---------|
| `timeout_ms`           | `5 000`     | Budget per singola query. |
| `use_qe_lite`          | `true`      | Percorso rapido per eliminazione dei quantificatori in aritmetica lineare. |
| `use_qe_sat`           | `true`      | Eliminazione dei quantificatori pre-elaborata con SAT per formule ricche di booleani. |
| `use_model_projection` | `true`      | Proiezione basata su modello per casi non lineari. |
| `use_skolemization`    | `true`      | Fallback tramite skolemizzazione. |
| `simplify_level`       |     `2`     | Catena di semplificazione crescente (`0` salta, `1` semplifica, `2` semplifica + propaga, `3+` aggiunge semplificazione contestuale). |

### `InterpolationConfig` — interpolazione di Craig {#interpolationconfig-craig-interpolation}

Utilizzata da `InterpolationEngine` per la verifica composizionale e la
sintesi di invarianti induttivi.

| Campo                    | Predefinito  | Effetto |
|--------------------------|--------------|---------|
| `algorithm`              | `MBI`        | `McMillan` / `Pudlak` / `Dual` / `Symmetric` / `MBI` / `PingPong` / `Pogo`. |
| `strength`               | `Balanced`   | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify`               | `true`       | Esegue un semplificatore di interpolanti sul risultato. |
| `timeout_ms`             | `5 000`      | Budget per singola query. |
| `quantifier_elimination` | `true`       | Quando `false`, la proiezione salta la QE — la metà `A ⇒ I` di McMillan resta valida; la metà `I ∧ B ⇒ ⊥` degrada in precisione. |
| `max_projection_vars`    | `100`        | Rifiuta la proiezione MBI quando l'insieme di eliminazione supera questa soglia — esponenziale nel numero di variabili per alcune teorie. |

### `StaticVerificationConfig` — verifica dei limiti / sicurezza {#staticverificationconfig-bounds-safety-verification}

Utilizzata da `StaticVerifier` per l'eliminazione a tempo di compilazione dei
controlli a runtime.

| Campo                   | Predefinito | Effetto |
|-------------------------|------------:|---------|
| `timeout_ms`            | `30 000`    | Tempo wall-clock globale per il verificatore. |
| `constraint_timeout_ms` |    `100`    | Budget per singolo vincolo. |
| `enable_proofs`         |  `true`     | Richiede la generazione delle prove. |
| `enable_unsat_cores`    |  `true`     | Estrae gli unsat core minimali. |
| `minimize_cores`        |  `true`     | Itera per trovare un core minimale. |
| `enable_caching`        |  `true`     | Ricerche nella cache delle prove. |
| `max_cache_size`        | `10 000`    | Limite alle voci della cache delle prove. |
| `auto_tactics`          |  `true`     | Usa la selezione automatica delle tattiche dell'adattatore. |
| `memory_limit_mb`       |  `4096`     | Limite massimo di memoria sull'intero processo. |

### `SubsumptionConfig` — sottotipaggio dei raffinamenti {#subsumptionconfig-refinement-subtyping}

Utilizzata internamente da `SubsumptionChecker`.

| Campo            | Predefinito | Effetto |
|------------------|------------:|---------|
| `cache_size`     | `10 000`    | Limite LRU sulla cache dei risultati di sussunzione. |
| Timeout query di sussunzione | `100` ms | Budget per singola query su `SubsumptionConfig`; aggiornato dinamicamente ogni volta che cambiano `[verify].solver_timeout_ms` o `RefinementConfig.timeout_ms`. |

### `BisimulationConfig` — bisimulazione coinduttiva {#bisimulationconfig-coinductive-bisimulation}

Utilizzata da `BisimulationChecker` per verifiche di osservazione finita. Un
limite di unfolding o una chiusura ricorsiva non risolta restituisce `Unknown`.
Gli schemi di tipo non stabiliscono dimostrazioni di massimo punto fisso o di
produttività. Per modelli tipizzati espliciti, vedi
[coinduzione a livello di modello](../verification/solver-tuning.md#coinduction-over-a-typed-model).

| Campo                       | Predefinito        | Effetto |
|-----------------------------|--------------------|---------|
| `max_depth`                 |              `100` | Limite rigido all'unfolding ricorsivo dei distruttori. |
| `timeout_ms`                |           `30 000` | Budget per singola query. |
| `generate_counterexamples`  |             `true` | Quando `false`, lascia vuoto lo slot del controesempio per risparmiare lavoro di formattazione. |
| `infinite_strategy`         | `BoundedUnfolding` | Uno tra `BoundedUnfolding` / `CoinductiveHypothesis` / `GreatestFixpoint` / `Hybrid`. |

### `SepLogicConfig` — logica di separazione {#seplogicconfig-separation-logic}

Utilizzata da `SepLogicEncoder` per la verifica della forma dell'heap.

| Campo                     | Predefinito | Effetto |
|---------------------------|------------:|---------|
| `entailment_timeout_ms`   | `5 000`     | Budget per singola implicazione (*entailment*). |
| `max_unfolding_depth`     |    `10`     | Limite all'unfolding dei predicati ricorsivi. |
| `enable_frame_inference`  | `true`      | Abilita `infer_frame`; quando `false`, restituisce un fallimento tipizzato così i chiamanti che necessitano solo della validità dell'entailment saltano il calcolo del residuo. |

### `UnsatCoreConfig` — estrazione degli unsat-core minimali {#unsatcoreconfig-minimal-unsat-core-extraction}

Utilizzata da `UnsatCoreExtractor`.

| Campo              | Predefinito | Effetto |
|--------------------|------------:|---------|
| `minimize`         |    `true`   | Itera per trovare un core minimale. |
| `quick_extraction` |   `false`   | Sacrifica la minimalità a favore della velocità. |
| `max_iterations`   |     `100`   | Limite al conteggio delle iterazioni di minimizzazione. |
| `timeout_ms`       |  `10 000`   | Budget per singola estrazione. |
| `proof_based`      |   `false`   | Usa l'API di prova dell'adattatore anziché il tracciamento delle assunzioni. |

### `ParallelConfig` — portfolio + cube-and-conquer {#parallelconfig-portfolio-cube-and-conquer}

Utilizzata da `ParallelSolver` per la risoluzione multi-strategia /
multi-thread.

| Campo                        | Predefinito            | Effetto |
|------------------------------|------------------------|---------|
| `num_workers`                | `cpus()`               | Numero di thread. |
| `strategies`                 | `default_strategies()` | Elenco di strategie per ciascun worker. |
| `timeout_ms`                 | `30 000`               | Timeout globale. |
| `enable_sharing`             | `true`                 | Abilitazione generale per qualsiasi scambio tra worker. |
| `enable_lemma_exchange`      | `true`                 | Abilitazione per singola funzionalità; efficace solo quando anche `enable_sharing` è true. |
| `race_mode`                  | `true`                 | Il primo worker conclusivo termina gli altri. |
| `lemma_exchange_interval_ms` |       `500`            | Con quale frequenza i worker si scambiano clausole apprese. |
| `max_lemmas_per_exchange`    |        `10`            | Limite alla dimensione del payload per turno di scambio. |
| `enable_cube_and_conquer`    |     `false`            | Partizionamento dello spazio di ricerca. |
| `cubes_per_worker`           |         `4`            | Obiettivo di partizionamento. |

### `OptimizerConfig` — ottimizzazione MaxSAT / Pareto {#optimizerconfig-maxsat-pareto-optimisation}

Utilizzata da `SmtOptimizer` per l'ottimizzazione con vincoli morbidi.

| Campo            | Predefinito     | Effetto |
|------------------|-----------------|---------|
| `incremental`    | `true`          | Abilita la manipolazione degli scope `push` / `pop`. Quando `false`, push / pop sono no-op (accoppiati in modo che lo stack resti bilanciato). |
| `max_solutions`  | `Some(100)`     | Tetto per l'enumerazione del fronte di Pareto — limitato, non illimitato. |
| `timeout_ms`     | `30 000`        | Budget per singola query. |
| `enable_cores`   | `true`          | Estrae unsat core per il debug dei vincoli morbidi. |
| `method`         | `Lexicographic` | Uno tra `Lexicographic` / `Pareto` / `Independent` / `Box`. |

### `CacheConfig` — cache dei risultati di verifica {#cacheconfig-verification-result-cache}

Utilizzata da `VerificationCache` per il riutilizzo dei risultati SMT tra
build diverse.

| Campo                    | Predefinito | Effetto |
|--------------------------|-------------|---------|
| `max_size`               | `2 000`     | Tetto di voci LRU. |
| `max_size_bytes`         | `500 MB`    | Tetto di memoria. |
| `ttl`                    | `30 days`   | Scadenza dei risultati. |
| `statistics_driven`      | `true`      | Quando `false`, memorizza tutto in cache; quando `true`, filtra gli inserimenti in base alle statistiche di lavoro per query (decisioni / conflitti / tempo trascorso) così le query banali non inquinano la cache. |
| `min_decisions_to_cache` | `1 000`     | Soglia per il filtro guidato dalle statistiche. |
| `min_conflicts_to_cache` | `100`       | Soglia per il filtro guidato dalle statistiche. |
| `min_solve_time_ms`      | `100`       | Soglia per il filtro guidato dalle statistiche. |

## Strati di cablaggio {#wiring-layers}

La stessa impostazione concettuale può dover essere collegata a più strati
perché i chiamanti possono disattivarla in modo indipendente. Il verificatore
segue questa gerarchia nel propagare un parametro configurabile:

```text
intento del chiamante (flag CLI / verum.toml / attributo @verify)
    ↓
Opzioni a livello di sessione (CompilerOptions)
    ↓
Configurazione di fase (es. VerificationPhaseConfig)
    ↓
Configurazione di sottosistema (es. RefinementConfig)
    ↓
Setter del trait di adattatore (tipizzati; mai chiavi di parametri grezze del solver)
```

Quando un parametro è documentato ma manca uno strato in questa catena, il
campo è **inerte** — appare configurabile ma gli strati inferiori ignorano la
modifica. La CI del verificatore vincola ogni campo di configurazione con
rami accoppiati di attivazione e disattivazione affinché un cablaggio
incompleto provochi un fallimento esplicito nei test, anziché un'opzione
ignorata silenziosamente.

## Vedi anche {#see-also}

- **[Verifica → Instradamento SMT](/it/docs/verification/smt-routing)** —
  policy di instradamento rivolta all'utente.
- **[Verifica → Riflessione dei raffinamenti](/it/docs/verification/refinement-reflection)**
  — quali funzioni vengono riflesse e in cosa si trasformano.
- **[Verifica → Prove](/it/docs/verification/proofs)** — il DSL delle
  tattiche.
- **[Riferimento → verum.toml](/it/docs/reference/verum-toml)** —
  come i campi del manifest si mappano su queste configurazioni.
