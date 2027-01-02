---
sidebar_position: 13
title: "Flusso di lavoro CLI"
description: "Verificate i contratti Verum, diagnosticate le prove fallite e utilizzate in sicurezza i report JSON nella CI."
locale: "it"
canonicalId: "verification/cli-workflow"
canonicalSha256: "6bc2a89d98c5f460"
slug: "/it/docs/verification/cli-workflow"
---

# Flusso di lavoro CLI {#cli-workflow}

Iniziate con `verum check` per individuare gli errori di sintassi e di tipo. Usate `verum verify` per verificare il contratto stesso. L'[esempio pratico](#4-typical-invocations) segue una postcondizione valida, una violata e una divisione per zero attraverso la stessa CLI.

## Avvio rapido {#quick-start}

Salvate questo modulo autonomo per verificare in sequenza `verum check`, `verum verify` e `verum run --interp`:

```verum
/// End-to-end target for `verum check`, `verum verify`, and `verum run --interp`.
type Ratio is Int{>= 0 && <= 100};

fn complement(r: Ratio) -> Int
    ensures result >= 0 && result <= 100 && result + r == 100
{
    100 - r
}

fn main() {
    let c = complement(35);
    assert_eq(c, 65);
    print(f"cli-workflow verified complement(35) = {c}");
}
```

## 1. Panoramica dei comandi {#1-command-overview}

Usate `check` e `verify` durante la scrittura. Per una revisione più ampia, eseguite `analyze` sul progetto e `audit` sulle assunzioni di fiducia. `smt-info` descrive i risolutori disponibili e `smt-stats` legge la telemetria. Vedere [Comandi CLI](../tooling/cli.md) per la suite completa degli strumenti.

## 2. `verum check` — File e progetti {#2-verum-check-type-check-with-optional-refinement}

```text
verum check [PATH] [--parse-only] [--script]
verum check --workspace
```

### Flag {#flags}

Per un file, `--parse-only` si ferma dopo il parsing. Usate `--script` con un file che richiede la sintassi per script, oppure `--workspace` per un workspace. I due flag non possono essere combinati.

### Codici di uscita {#exit-codes}

Un controllo riuscito restituisce `0`. Un errore di compilazione durante il parsing o il controllo dei tipi di un file restituisce `101`. Trattate qualsiasi altro codice di uscita diverso da zero come un errore distinto e leggete la diagnostica.

## 3. `verum verify` — Contratti e teoremi {#3-verum-verify-flagship-verification}

```text
verum verify [FILE] [OPTIONS]
```

Con `FILE`, il verificatore analizza un singolo file. Usate `--function NAME` per selezionare una dichiarazione. Senza un percorso, eseguite il comando dalla radice del progetto. Per report separati, assegnate a ciascun file la propria invocazione e il proprio percorso di output.

### Modalità di verifica {#mode-flags-layer-1-verificationlevel}

Il valore predefinito è `--mode proof`. Usate `thorough` o `certified` per selezionare la strategia corrispondente. Per un file, anche `cubical` e `dependent` selezionano il percorso di prova. La modalità `runtime` del progetto esegue un controllo senza dimostrare i contratti.

### Scelta di una strategia {#strategy-flags-layer-2-verifystrategy}

`verum verify` rifiuta `--mode static` e non dispone di un'opzione `--strategy`. Per ispezionare le richieste `@verify(...)` per singola dichiarazione, usate l'[instradamento a scala](#ladder-dispatch-ladder).

### Selezione del risolutore {#solver-selection}

`--solver auto` è l'impostazione predefinita. Usate `--solver capability` per l'instradamento basato sulle capacità oppure `--solver portfolio` per richiedere più strategie. Annotate la scelta quando confrontate le esecuzioni.

### Timeout e budget {#timeout-and-budget}

`--timeout 60` imposta un timeout del risolutore in secondi. `--budget 5m` limita un'esecuzione di progetto e un'interrogazione già in corso può terminare in seguito. Con `FILE`, la CLI avvisa e ignora `--budget`.

### Controesempi {#counterexamples}

Un risultato `failed` può includere un modello testuale in `counterexample`. Verificate i valori rispetto alla condizione fallita. Un modello assente o un `timeout` non stabiliscono un [controesempio](./counterexamples.md).

### Profilazione {#profiling}

`--profile` separa i tempi di analisi, preparazione della prova e verifica. `--profile-obligation` elenca inoltre fino a dieci dei controlli più lenti. Sia `--profile-obligation` sia `--export PATH` abilitano la profilazione. Aggiungete `--show-cost` per ottenere suggerimenti.

### Esportazione {#export}

`verum verify FILE --export report.json` scrive un report di verifica. Usate un percorso nuovo per ogni esecuzione, separato dal file sorgente. Errori precoci possono lasciare intatto un report precedente.

Il rapporto del progetto indica l’esito di ogni file in `files[].status`. La strategia di dimostrazione si trova in `mode`. Quando `mode` vale `compare`, la strategia si trova in `comparison_strategy`. `budget_status` vale `exhausted` se il limite di tempo ha fatto saltare un file o un passaggio di confronto (`runtime_check`) con l’indicazione `skipped_budget`. Vale `exceeded` se tutto il lavoro si conclude oltre il termine senza saltare passaggi. Entrambi i casi restituiscono `105`.

`verum export` e il suo alias `verum export-proofs` supportano `typed-ir` e `owl2-fs`. Le richieste di certificati di prova per Lean, Coq, Agda, Dedukti o Metamath restituiscono `106` prima di scrivere l'output. Vedere [esportazione delle prove](./proof-export.md).

### Modalità di confronto e interattive {#comparison-and-interactive-modes}

Per un progetto, `--compare-modes` confronta la verifica con dimostrazione rispetto al solo controllo. `--interactive` e `--interactive-tactic` aprono la stessa sessione interattiva. Omettete `FILE` per queste opzioni.

### Instradamento a scala (`--ladder`) {#ladder-dispatch-ladder}

`verum verify --ladder --ladder-format json` esegue separatamente il dispatcher del progetto. Leggete `theorems[].verdict`. `open` e `timeout` fanno fallire l'esecuzione. `dispatch_pending` costituisce un fallimento per `thorough` e `certified` ed è informativo negli altri casi. Solo `closed` significa che il dispatcher ha chiuso l'obbligo.

Un teorema in sospeso conta una sola volta in `pending_strict` se almeno una delle strategie dichiarate è `thorough` o `certified`. In `totals`, `dispatch_pending` include `pending_strict`. Un valore positivo di `hard_failures` produce il codice di uscita `105`. `hard_failures = open + timeout + pending_strict`.

### Verifica incrementale con closure-cache (`--closure-cache`) {#closure-cache-incremental-verification-closure-cache}

In modalità progetto, `--closure-cache` richiede la memorizzazione in cache dei teoremi. `--closure-cache-root PATH` seleziona la directory e richiede anch'esso la cache. Confrontate le esecuzioni con gli stessi [input](../tooling/incremental-cache.md) e verificate gli hit effettivi della cache prima di attribuire un'accelerazione al riutilizzo.

### Flag di debug {#debug-flags}

`--dump-smt DIR` e `--solver-protocol` aiutano a ispezionare le interrogazioni al risolutore. `--check-smt-formula FILE` controlla separatamente una formula SMT grezza. `--smt-proof-preference` da solo non produce alcun certificato.

Una lista di file modificati da `--diff` non garantisce che vengano verificati solo quei file. Fornite al comando un percorso specifico quando l'isolamento è importante.

### Codici di uscita {#exit-codes-1}

Un'esecuzione normale di `verum verify FILE` restituisce `0` in caso di successo. Gli errori di verifica, inclusi gli obblighi falliti e i timeout, restituiscono `105`. La CLI può scrivere il JSON prima di restituire `105`. Altri errori, come argomenti non validi, possono avere codici diversi.

## 4. Leggere tre risultati di verifica {#4-typical-invocations}

Salvate questo file come `sample.vr` in una directory vuota. Tutte e tre le funzioni superano il controllo dei tipi. Solo la prima soddisfa ogni obbligo.

```verum
@no_implicit_prelude module test.sample;
fn unchanged(x: Int) -> Int ensures result == x { x }
fn broken(x: Int) -> Int ensures result > x { x }
fn quotient(a: Int, b: Int) -> Int { a / b }
```

### 4.1 Controllare l'input {#4-1-ci-fast-loop}

```bash
verum check sample.vr
```

Questo individua gli errori nei sorgenti prima che eseguiate il verificatore.

### 4.2 Verificare il valore invariato {#4-2-pre-commit-full-proof}

```bash
verum verify sample.vr --function unchanged --profile-obligation --export unchanged.json
```

Aspettatevi `0` e un risultato con `function` impostato a `unchanged` e `status` a `proved`. Il corpo restituisce esattamente il valore promesso.

### 4.3 Mettere alla prova la postcondizione {#4-3-release-grade-certification}

```bash
verum verify sample.vr --function broken --profile-obligation --export broken.json
```

Aspettatevi `105` e `failed` per `broken`. Il corpo continua a restituire `x`. Qualsiasi modello con `result = x` contraddice la disuguaglianza stretta. Verificate tale relazione per qualunque intero scelto dal risolutore.

### 4.4 Trovare un fallimento nel corpo {#4-4-targeted-debug}

```bash
verum verify sample.vr --function quotient --profile-obligation --export quotient.json
```

Aspettatevi `105` e `failed` per `quotient`. Anche senza una postcondizione esplicita la divisione deve essere sicura. Il modello fornisce `b = 0`. Decidete se richiedere un divisore diverso da zero o gestire lo zero nel corpo.

I seguenti campi provengono da `results[0]` in `quotient.json`. Il modello è testo e la sua formattazione può variare.

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

### 4.5 Verificare una modifica nella CI {#4-5-migration-audit}

Eseguite l'originale e una copia con una sola condizione modificata. Richiedete una baseline riuscita, il fallimento atteso sulla dichiarazione modificata e gli stessi esiti per le altre. Un errore di parsing, un timeout o un fallimento non correlato invalida questo test.

## 5. `verum analyze` — suite di analisi statica {#5-verum-analyze-static-analysis-suite}

Ispezionate l'escape dei riferimenti, l'uso dei contesti e la copertura dei raffinamenti con `--escape`, `--context` o `--refinement`. Usate `--all` per richiederli tutti e tre.

## 6. `verum smt-stats` — Statistiche del risolutore {#6-verum-smt-stats-telemetry}

`verum smt-stats --json` legge le statistiche registrate dal risolutore. Salvatele prima di `--reset`. Un riepilogo di sessione può includere più del singolo file su cui state indagando.

## 7. `verum smt-info` — diagnostica dei backend {#7-verum-smt-info-backend-diagnostics}

Confrontate `verum smt-info --json` localmente e nella CI quando lo stesso input produce risultati differenti.

## 8. `verum audit` — enumerazione del confine fidato {#8-verum-audit-trusted-boundary-enumeration}

Usate `verum audit --proof-honesty` per ispezionare la qualità delle prove e `--framework-axioms` per esaminare le assunzioni. Selezionate `--format json` per un output di audit leggibile dalle macchine.

## 9. Riferimento al file di configurazione {#9-configuration-file-reference}

Nel file `verum.toml` del progetto, impostate un budget predefinito e facoltativamente sovrascrivetelo in un profilo con nome.

```toml
[verify]
total_budget = "5m"

[verify.profiles.release]
total_budget = "30m"
```

Selezionate questo profilo di progetto con `verum verify --verify-profile release`. Un `--budget` esplicito ha la precedenza.

## 10. Interoperabilità {#10-interoperability}

### 10.1 Contratto sui codici di uscita {#10-1-exit-code-contract}

Nella CI, controllate il codice di uscita del processo, poi abbinate ciascuna dichiarazione attesa tramite `results[].function`. Verificate `status` e ispezionate `diagnostic` quando presente. Rifiutate i risultati mancanti o duplicati.

Contate `proved` e `tactic_checked` separatamente. `no_obligations` indica che non c'era nulla da dimostrare. `assumed`, `admitted`, `skipped` e `timeout` non possono dimostrare una prova completata.

Un teorema può comparire come `theorem workspace_window_fits` nel campo `function`. Conservate il prefisso quando abbinate il nome. Per un test negativo, verificate anche che `counterexample` contenga il testimone atteso.

Il totale `failed` comprende tre esiti. Controllate `results[].status` per ciascuna dichiarazione. Una riga `failed` può includere un controesempio. Un controllo `interrupted` si è fermato prematuramente, e un controllo `inconclusive` non ha potuto decidere l'asserzione. Entrambi la lasciano aperta.

### 10.2 Leggere il formato JSON corrispondente {#10-2-json-schema-stability}

`verify FILE --export PATH` produce `results` e conteggi aggregati. `verify --ladder --ladder-format json` produce `theorems` e `totals`. `audit --format json` ha il proprio formato. `verum verify` non ha un flag generale `--json`.

### 10.3 LSP e Studio {#10-3-lsp}

`--lsp-mode` o `VERUM_LSP_MODE` emette una diagnostica JSON per riga. Restano validi `--export` e i consueti codici di uscita. Quando si verifica un progetto con `--mode runtime` senza confronto, la CLI produce testo semplice e ignora `--budget` e `--export`.

[Verum Studio](../tooling/studio.md) usa `verum-source-replay` per i singoli controlli di prova. Registrate la dichiarazione e il profilo selezionati accanto a qualsiasi report CLI separato.

## 11. Tabella rapida per la risoluzione dei problemi {#11-troubleshooting-quick-table}

| Sintomo | Azione |
| --- | --- |
| Nessun report | Controllate la directory di destinazione, le diagnostiche sui sorgenti e la modalità LSP. |
| Successo inatteso | Controllate il nome della dichiarazione e cercate `no_obligations` o un insieme di risultati vuoto. |
| Verifica lenta | Usate `--profile-obligation` per separare il tempo del risolutore dall'analisi e dalla preparazione. |
| Certificato mancante | Controllate il formato richiesto e la diagnostica per `106`. |

## 12. Vedere anche {#12-see-also}

- [Verifica graduale](./gradual-verification.md)
- [Kernel fidato](./trusted-kernel.md)
- [Instradamento SMT](./smt-routing.md)
- [Controesempi](./counterexamples.md)
- [Strumenti → CLI](../tooling/cli.md)
