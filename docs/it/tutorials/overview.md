---
sidebar_position: 1
title: Tutorial
description: Percorsi guidati in più passaggi. Parti da zero e arriva a un programma funzionante.
slug: "/it/docs/tutorials"
locale: "it"
canonicalId: "tutorials/overview"
canonicalSha256: "fb4b3bc4e23f1bdc"
---

# Tutorial {#tutorials}

Percorsi più articolati e guidati passo dopo passo. Ogni tutorial
produce un programma eseguibile e insegna una sezione coerente del
linguaggio. Sono pensati per essere letti **in qualsiasi ordine**:
ciascuno indica i propri prerequisiti e approfondisce bene un singolo
aspetto concettuale.

**Prerequisiti per tutti i tutorial**:
[Installazione](/it/docs/getting-started/installation) e
[Tour del linguaggio](/it/docs/getting-started/tour).

Cerchi brevi frammenti pratici orientati a singoli compiti?
Consulta il **[Cookbook](/it/docs/cookbook)**.

## Avvio rapido {#quick-start}

Verifica la tua toolchain con un programma di 15 righe prima di iniziare qualsiasi percorso qui sotto:

```verum
/// First 15-line Verum program uniting a record type, a helper function, and an assertion.
type Step is { name: Text, minutes: Int };

fn total_minutes(steps: &List<Step>) -> Int {
    let mut sum = 0;
    let mut i = 0;
    while i < steps.len() {
        sum = sum + steps[i].minutes;
        i = i + 1;
    }
    sum
}

fn main() {
    let track: List<Step> = [
        Step { name: "setup", minutes: 5 },
        Step { name: "types", minutes: 15 },
        Step { name: "verify", minutes: 10 },
    ];
    let total = total_minutes(&track);
    assert_eq(total, 30);
    print(f"tutorials-overview track duration = {total} min");
}
```

## Scegliere un percorso {#picking-a-track}

| Se vuoi imparare…                                                       | Inizia da                                                                |
|-------------------------------------------------------------------------|--------------------------------------------------------------------------|
| Il linguaggio end-to-end tramite un piccolo progetto                    | **[Strumento CLI tipizzato](/it/docs/tutorials/cli-tool)**               |
| Test unitari, `@test_case`, property testing e benchmark                | **[Guida pratica ai test](/it/docs/tutorials/testing-walkthrough)**      |
| Tipi di raffinamento e verifica formale                                 | **[Tipi di raffinamento](/it/docs/tutorials/refinement-types)**          |
| Pattern matching, `match`, pattern attivi                               | **[Pattern matching](/it/docs/tutorials/pattern-matching)**              |
| Protocolli e programmazione generica simile ai trait                    | **[Protocolli](/it/docs/tutorials/protocols)**                           |
| Iniezione di contesti (DI)                                              | **[Sistema di contesti](/it/docs/tutorials/context-system)**             |
| Runtime asincrono, nursery, select                                      | **[Pipeline asincrona](/it/docs/tutorials/async-pipeline)**              |
| Modello di memoria e sistema di riferimenti a tre livelli               | **[Sicurezza della memoria](/it/docs/tutorials/memory-safety)**          |
| Costruire un programma non banale (parser, ML)                          | **[Parser](/it/docs/tutorials/parser)** / **[Piccola rete neurale](/it/docs/tutorials/small-nn)** |

## Per principianti {#for-beginners}

### [Creare uno strumento CLI tipizzato](/it/docs/tutorials/cli-tool) — 30 min {#build-a-typed-cli-tool-30-min}

Crea `wordcount`, un contatore da riga di comando per righe, parole e
byte con flag, formati di output testo/JSON/CSV, test unitari e un
benchmark.

- **Insegna**: `Result`, propagazione degli errori con `?`, argomenti
  da riga di comando (`core.base.env`), I/O su file (`core.io.fs`, `Path`),
  stringhe di formato, test unitari in `tests/` e `@bench`.
- **Prerequisiti**: nessuno.
- **Vedi anche**: [cookbook/cli-tool](/it/docs/cookbook/cli-tool),
  [cookbook/file-io](/it/docs/cookbook/file-io),
  [language/error-handling](/it/docs/language/error-handling).

### [Guida pratica ai test](/it/docs/tutorials/testing-walkthrough) — 30 min {#testing-walkthrough-30-min}

Costruisci una piccola libreria di utilità per il testo ed espandi la
sua suite da un singolo `@test` fino alle tabelle `@test_case`, allo
shrinking e al blocco delle regressioni con `@property`, ai formati CI
e alle baseline `@bench`.

- **Insegna**: `@test`, `@test_case`, `@property`, shrinking integrato,
  `pbt-regressions.json`, `--interp` rispetto a `--aot`, output JUnit /
  SARIF / TAP e baseline `verum bench`.
- **Prerequisiti**: nessuno.
- **Vedi anche**: [tooling/testing](/it/docs/tooling/testing),
  [tooling/property-testing](/it/docs/tooling/property-testing),
  [guides/testing-best-practices](/it/docs/guides/testing-best-practices).

### [Pattern matching](/it/docs/tutorials/pattern-matching) — 30 min {#pattern-matching-30-min}

Esplora ogni forma di pattern matching scrivendo un minuscolo
interprete Scheme: analisi lessicale, parsing, valutazione.

- **Insegna**: `match`, pattern di record, destrutturazione di varianti,
  guardie (`if` / `where`), pattern `or` e `and`, test di tipo con `is`.
- **Prerequisiti**: nessuno.
- **Vedi anche**: [language/patterns](/it/docs/language/patterns),
  [language/active-patterns](/it/docs/language/active-patterns),
  [language/destructuring](/it/docs/language/destructuring).

## Per la teoria dei tipi {#for-type-theory}

### [Tipi di raffinamento](/it/docs/tutorials/refinement-types) — 45 min {#refinement-types-45-min}

Implementa un ring buffer i cui invarianti — non vuoto, limitato,
ordinato — sono verificati dal risolutore SMT a tempo di compilazione,
non a runtime.

- **Insegna**: `Int { self > 0 }`, `ensures`, `old(x)`, `@verify(formal)`,
  `invariant` / `decreases` sui cicli.
- **Prerequisiti**: familiarità di base con `match`.
- **Vedi anche**: [language/refinement-types](/it/docs/language/refinement-types),
  [verification/smt-routing](/it/docs/verification/smt-routing),
  [cookbook/refinements](/it/docs/cookbook/refinements).

### [Protocolli](/it/docs/tutorials/protocols) — 45 min {#protocols-45-min}

Costruisci un piccolo framework di serializzazione: definisci un
protocollo `Serialize`, implementalo per i tipi core e derivalo per
i tipi utente.

- **Insegna**: `type X is protocol { ... }`, `implement ... for ...`,
  tipi associati, vincoli generici, estensione di protocolli tramite
  `extends`, `@derive`.
- **Prerequisiti**: generici.
- **Vedi anche**: [language/protocols](/it/docs/language/protocols),
  [language/generics](/it/docs/language/generics),
  [cookbook/write-a-derive](/it/docs/cookbook/write-a-derive).

## Per applicazioni {#for-applications}

### [Creare un servizio HTTP verificato](/it/docs/tutorials/http-service) — 60 min {#build-a-verified-http-service-60-min}

Un piccolo accorciatore di URL con rotte tipizzate tramite
raffinamenti, storage iniettato via contesti e concorrenza strutturata.

- **Insegna**: routing, raffinamenti, `nursery`, worker limitati da
  `Semaphore`, test con mock forniti tramite `provide`, `@verify(formal)`
  con invarianti di ciclo.
- **Prerequisiti**: tutorial CLI (per la struttura del progetto).
- **Vedi anche**: [cookbook/http-server](/it/docs/cookbook/http-server),
  [language/async-concurrency](/it/docs/language/async-concurrency).

### [Creare un servizio HTTP/3 verificato](/it/docs/tutorials/h3-service) — 75 min {#build-a-verified-http-3-service-75-min}

Costruisci `tickr`, un servizio HTTP/3 per lo streaming di eventi su QUIC
e TLS 1.3 con topic tipizzati tramite raffinamenti e fanout limitato da
`nursery`.

- **Insegna**: configurazione dei certificati TLS 1.3, `H3Server`,
  listener QUIC, topic di sottoscrizione tipizzati tramite raffinamenti,
  streaming Server-Sent Events e osservabilità.
- **Prerequisiti**: tutorial sul servizio HTTP o ricetta per server HTTP/3.
- **Vedi anche**: [cookbook/h3-server](/it/docs/cookbook/h3-server),
  [cookbook/refinements](/it/docs/cookbook/refinements).

### [Sistema di contesti](/it/docs/tutorials/context-system) — 30 min {#context-system-30-min}

Prendi una funzione esistente e rifattorizzala progressivamente da
stato globale implicito a `using [...]` completamente esplicito.

- **Insegna**: `context`, `provide`, contesti condizionali
  (`if cfg.feature`), contesti con nome o alias, contesti negativi per
  prove di purezza.
- **Prerequisiti**: tutorial CLI.
- **Vedi anche**: [language/context-system](/it/docs/language/context-system),
  [`stdlib/context`](/it/docs/stdlib/context).

## Per librerie {#for-libraries}

### [Scrivere un parser da zero](/it/docs/tutorials/parser) — 45 min {#write-a-parser-from-scratch-45-min}

Parsing a combinatori per un piccolo DSL aritmetico.

- **Insegna**: tipi funzione, successo/fallimento basato su `Maybe`,
  composizione di combinatori, AST ricorsivo con `Heap<T>`, property
  testing.
- **Prerequisiti**: generici, pattern.
- **Vedi anche**: [cookbook/regex](/it/docs/cookbook/regex),
  [language/functions](/it/docs/language/functions).

## Per sistemi {#for-systems}

### [Una struttura dati verificata](/it/docs/tutorials/verified-data-structure) — 60 min {#a-verified-data-structure-60-min}

Implementa una lista ordinata e dimostra l'invariante di ordinamento
con `@verify(formal)`.

- **Insegna**: refinement reflection, invarianti, predicati riflessi,
  invarianti di ciclo, `decreases` per la terminazione.
- **Prerequisiti**: tutorial sui tipi di raffinamento.
- **Vedi anche**: [language/refinement-types](/it/docs/language/refinement-types),
  [language/proof-dsl](/it/docs/language/proof-dsl),
  [cookbook/calc-proofs](/it/docs/cookbook/calc-proofs).

### [Sicurezza della memoria](/it/docs/tutorials/memory-safety) — 45 min {#memory-safety-45-min}

Costruisci tre volte una struttura dati autoreferenziale (una lista
doppiamente concatenata): con `&T` (Livello 0 predefinito), con
`&checked T` dove l'analisi di escape lo consente, e con `&unsafe T`
dove scrivi tu stesso l'obbligo di prova.

- **Insegna**: il modello di riferimenti a tre livelli, CBGR, tag di
  generazione, `ThinRef` / `FatRef`, mutabilità interna sicura tramite
  `Cell` / `RefCell`, analisi di escape, quando il Livello 1 è automatico.
- **Prerequisiti**: nessuno (ma la parte sulla proprietà è densa).
- **Vedi anche**: [language/memory-model](/it/docs/language/memory-model),
  [language/references](/it/docs/language/references),
  [language/cbgr](/it/docs/language/cbgr),
  [cookbook/arenas](/it/docs/cookbook/arenas).

## Per la concorrenza {#for-concurrency}

### [Una pipeline asincrona con backpressure](/it/docs/tutorials/async-pipeline) — 55 min {#an-async-pipeline-with-backpressure-55-min}

Fan-out-fan-in con canali limitati, logica di retry e arresto ordinato
alla ricezione di un segnale di terminazione.

- **Insegna**: canali, `select`, `Semaphore`, pattern supervisor,
  gestione dei segnali, contratti di fase con tipi di raffinamento,
  cancellazione strutturata, gestori di timeout su `nursery`.
- **Prerequisiti**: tutorial sul sistema di contesti.
- **Vedi anche**: [language/async-concurrency](/it/docs/language/async-concurrency),
  [cookbook/channels](/it/docs/cookbook/channels),
  [cookbook/scheduler](/it/docs/cookbook/scheduler),
  [cookbook/resilience](/it/docs/cookbook/resilience).

## Per ML e calcolo numerico {#for-ml-numerics}

### [Addestrare una piccola rete neurale](/it/docs/tutorials/small-nn) — 45 min {#train-a-small-neural-net-45-min}

Classificatore MNIST con `math.nn` e autodiff.

- **Insegna**: tensori, forme statiche, `autodiff.value_and_grad`,
  `nn.Linear`, `AdamW`, ciclo di addestramento, verifica delle forme
  tramite tipi dipendenti.
- **Prerequisiti**: i tipi di raffinamento sono utili ma non richiesti.
- **Vedi anche**: [`stdlib/math`](/it/docs/stdlib/math),
  [cookbook/shape-safe](/it/docs/cookbook/shape-safe).

## Cosa leggere dopo i tutorial {#what-s-next-after-tutorials}

- **[Cookbook](/it/docs/cookbook)** — ricette brevi e mirate per i
  compiti più comuni.
- **[Riferimento del linguaggio](/it/docs/language/overview)** —
  descrizioni normative di ogni funzionalità.
- **[Libreria standard](/it/docs/stdlib/overview)** — il catalogo
  completo delle API.
- **[Architettura](/it/docs/architecture/overview)** — come si integrano
  il compilatore, il VBC, i livelli di runtime e i backend SMT.
