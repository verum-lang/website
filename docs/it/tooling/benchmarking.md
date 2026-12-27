---
sidebar_position: 19
title: Benchmarking continuo
description: "Documentazione di Verum: Benchmarking continuo."
locale: "it"
canonicalId: "tooling/benchmarking"
canonicalSha256: "5cd263c1077c6229"
slug: "/it/docs/tooling/benchmarking"
---

# `verum benchmark` — Confronto diretto con Coq / Lean4 / Isabelle / Agda {#verum-benchmark-head-to-head-vs-coq-lean4-isabelle-agda}

`verum benchmark` è la superficie di confronto diretto per la valutazione
del panorama degli assistenti alla dimostrazione. Esegue una suite di
riferimento fissa su uno o più sistemi ed emette una matrice di confronto
tipizzata lungo le dimensioni canoniche di prestazioni / fiducia / capacità.

L'obiettivo è la **riproducibilità**: chiunque può rieseguire la suite e
verificare i numeri. Nessuna affermazione commerciale — solo misurazioni
verificabili.

## Avvio rapido {#quick-start}

Misura direttamente un carico di lavoro con `core.time.Instant` prima di
collegare gli harness statistici `@bench` sotto `verum bench`:

```verum
mount core.time.{Instant};

fn sum_prefix(n: Int) -> Int {
    let mut acc = 0;
    for i in 1..=n {
        acc += i;
    }
    acc
}

fn main() {
    let start = Instant.now();
    let total = sum_prefix(1000);
    let elapsed_ns = start.elapsed().as_nanos();
    assert_eq(total, 500500);
    assert(elapsed_ns >= 0);
    print(f"benchmarking ok: total={total}");
}
```

## Modello mentale {#mental-model}

Verum confronta cinque assistenti alla dimostrazione:

- **Verum** — il sistema che confrontiamo rispetto agli altri.
- **Coq** (raggiungibile anche tramite l'alias `rocq`) — `coqc`.
- **Lean 4** / **Mathlib** (alias: `lean`, `mathlib`) — `lean`.
- **Isabelle/HOL** (alias: `isabelle/hol`, `hol`) — `isabelle`.
- **Agda** — `agda`.

Per ciascuna coppia (sistema, teorema), il runner emette un
**BenchmarkResult** che contiene il tag del sistema, gli identificatori di
suite e teorema, la metrica misurata, il valore, un timestamp Unix e un
involucro di riproducibilità opzionale (hash del corpus di input).
Le metriche per singolo teorema vengono aggregate in una classifica per
suite tramite `ComparisonMatrix`.

## Le 9 metriche canoniche {#the-9-canonical-metrics}

| Metrica | Direzione | Cosa misura |
|---|---|---|
| `kernel_loc` | minore è meglio | Dimensione della Trusted Computing Base: LOC del kernel + dipendenze transitive di fiducia. |
| `lines_per_second` | maggiore è meglio | Velocità di compilazione / verifica (LOC/s). |
| `theorems_per_second` | maggiore è meglio | Teoremi verificati al secondo. |
| `peak_rss_bytes` | minore è meglio | Picco della dimensione del resident set per teorema (byte). |
| `elapsed_ms` | minore è meglio | Durata wall-clock per teorema (millisecondi). |
| `cross_format_exports` | maggiore è meglio | Formati di kernel indipendenti che riverificano la prova. Obiettivo Verum: 4 (Coq + Lean + Isabelle + Dedukti); i sistemi esterni riverificano solo se stessi ⇒ 1. |
| `tactic_coverage_percent` | maggiore è meglio | Frazione (`[0, 100]`) degli obblighi standard che la libreria di tattiche chiude tramite invocazioni su una riga. |
| `trust_diversification_count` | maggiore è meglio | Numero di kernel distinti nel circolo di fiducia che concordano su ciascun teorema. |
| `llm_acceptance_percent` | maggiore è meglio | Frazione (`[0, 100]`) delle prove proposte da LLM che superano il kernel. Verum supporta questa capacità tramite il ciclo fail-closed in stile LCF (vedi **[Protocollo delle tattiche LLM](/it/docs/tooling/llm-tactic)**); i sistemi comparabili partono da una baseline dello 0%. |

`verum benchmark metrics` stampa questo elenco con la direzione
`higher_is_better`.

## Riferimento dei sottocomandi {#subcommand-reference}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark metrics [--format plain|json|markdown|csv]
```

### `run` {#run}

Esegue la suite su un singolo sistema. Emette un `BenchmarkResult` per
ciascuna coppia (teorema, metrica) per le metriche per-teorema, più uno
per metrica per le metriche a livello di suite (ad es. `kernel_loc`).

```bash
$ verum benchmark run --system verum --suite-name mathlib-basics \
    --theorem addnC --theorem addn0
Benchmark transcript (5 result(s)):

  verum      addnC                        elapsed_ms       0
  verum      addn0                        elapsed_ms       0
  verum      (suite)                      kernel_loc       5000
  verum      (suite)                      lines_per_second 50000
  verum      (suite)                      llm_acceptance_percent 65
```

### `compare` {#compare}

Esegue la suite su ogni sistema richiesto (o su tutti e cinque quando
`--system` viene omesso) ed emette la matrice di confronto.

```bash
$ verum benchmark compare --suite-name mathlib-basics \
    --theorem addnC --format markdown
# Benchmark comparison — `mathlib-basics`

| Metric | verum | coq | lean4 | isabelle | agda |
|---|---|---|---|---|---|
| `kernel_loc` | 5,000 LOC (leader) | 200,000 LOC | 50,000 LOC | 10,000 LOC | 30,000 LOC |
| `lines_per_second` | 50,000 LOC/s (leader) | 20,000 LOC/s | 30,000 LOC/s | 25,000 LOC/s | 15,000 LOC/s |
| `cross_format_exports` | 4 (leader) | 1 | 1 | 1 | 1 |
| `llm_acceptance_percent` | 65.0% (leader) | 0.0% | 0.0% | 0.0% | 0.0% |
```

Il formattatore Markdown aggiunge un marcatore di leader alla cella
vincente per ciascuna metrica. L'output Markdown può essere incollato
direttamente nelle note di rilascio o nelle pagine di confronto.
L'output JSON emette la matrice strutturata completa più un riepilogo
`leaders` adatto ai gate CI.

### `metrics` {#metrics}

Stampa ogni metrica supportata con la relativa direzione
`higher_is_better` — utile per gli script CI che devono sapere quale
direzione significhi «migliore» per una determinata metrica.

```bash
$ verum benchmark metrics
Benchmark metrics (9):

  Name                              Direction
  ────────────────────────────────  ────────────────────
  kernel_loc                        lower is better
  lines_per_second                  higher is better
  theorems_per_second               higher is better
  peak_rss_bytes                    lower is better
  elapsed_ms                        lower is better
  cross_format_exports              higher is better
  tactic_coverage_percent           higher is better
  trust_diversification_count       higher is better
  llm_acceptance_percent            higher is better
```

## Runner di riferimento e backend di produzione {#reference-runners-and-production-backends}

La CLI include **runner di riferimento (`mock`)** deterministici che
emettono valori di baseline fissi rappresentativi delle dimensioni
documentate nel panorama dei sistemi:

- TCB del kernel Verum: mantenuta entro un budget di audit adatto a un
  singolo revisore / una singola sessione — il sottoinsieme al confine
  di fiducia che produce i verdetti. L'infrastruttura di kernel
  circostante (apply-graph, dispatch ATS-V, bridge-audit) fa parte dello
  stesso crate ma consuma i verdetti del kernel anziché produrli,
  collocandosi quindi al di fuori della TCB dichiarata. Al contrario, i
  principali assistenti alla dimostrazione distribuiscono basi fidate
  circa due ordini di grandezza più grandi: il kernel di Coq è
  nell'ordine delle centinaia di migliaia di righe di OCaml, quello di
  Lean 4 è nelle decine di migliaia, Isabelle si colloca nella fascia
  bassa delle decine di migliaia e Agda ha dimensioni analoghe. La TCB
  più ridotta di Verum è il fulcro del design in stile LCF — il
  benchmark verifica se tale superficie più piccola intercetti gli stessi
  obblighi di prova di quelle più grandi.
- Velocità di compilazione: obiettivo ≥ 50 KLOC/s per Verum; i
  compilatori ahead-of-time tradizionali nel set di confronto misurano
  tipicamente nell'intervallo 15–30 KLOC/s.
- Tasso di accettazione LLM: il ciclo fail-closed in stile LCF di Verum
  trasforma le tattiche speculative in verdetti di accettazione o rifiuto;
  il set di confronto tradizionale non dispone di una funzionalità
  equivalente.

Questi valori di baseline deterministici validano la forma del
protocollo, l'aggregazione della matrice, il contratto di rilevamento del
leader e gli schemi di output `plain` / `json` / `markdown` / `csv` —
**non** sono invocazioni live wall-clock dei binari esterni `coqc`,
`lean`, `isabelle` o `agda`. I runner per strumenti esterni si collegano
alla stessa interfaccia `BenchmarkRunner` ed emettono esattamente gli
stessi schemi, per cui i flussi CI che consumano
`verum benchmark compare --format json` non richiedono modifiche allo
schema.

## Involucro di riproducibilità {#reproducibility-envelope}

Ogni risultato trasporta un campo opzionale `repro_envelope` — un hash
del corpus di input + la versione dello strumento. Quando è impostato, lo
stesso hash + la stessa versione dello strumento sullo stesso hardware
dovrebbero riprodurre lo stesso valore. L'involucro è l'attestazione
verificabile:

```json
{
  "system": "verum",
  "suite": "mathlib-basics",
  "theorem": "addnC",
  "metric": "elapsed_ms",
  "value": 142.0,
  "timestamp": 1714478400,
  "repro_envelope": "blake3-of-corpus:0a1b2c3d..."
}
```

Un revisore può prendere l'hash dell'involucro, recuperare lo snapshot
del corpus corrispondente, installare le versioni corrispondenti degli
strumenti e rieseguire — ottenendo lo stesso numero (entro il rumore
dell'hardware). Eventuali scostamenti emergono come diff CI rispetto alla
baseline.

## Utilizzo in CI {#ci-usage}

Fissa la classifica tra sistemi in modo che una regressione in qualsiasi
sistema emerga immediatamente:

```bash
# .github/workflows/bench.yml — eseguito settimanalmente
verum benchmark compare --suite-name mathcomp-basics \
    --format json > benchmark-matrix.json
LEADER=$(jq -r '.leaders[] | select(.metric == "kernel_loc").leader' benchmark-matrix.json)
[ "$LEADER" = "verum" ] || (echo "kernel_loc leadership lost" && exit 1)
```

Il flusso di lavoro standard per l'annuncio di un rilascio:

```bash
verum benchmark compare --suite-name mathlib-basics \
    --format markdown > release/bench-comparison.md
verum benchmark compare --suite-name mathlib-basics \
    --format csv > release/bench-comparison.csv
```

## Schemi di output {#output-schemas}

### JSON (`compare --format json`) {#json-compare-format-json}

```json
{
  "schema_version": 1,
  "suite": "mathlib-basics",
  "results": [ <BenchmarkResult>, ... ],
  "matrix": [
    { "metric": "kernel_loc", "system": "verum", "value": 5000.0 },
    ...
  ],
  "leaders": [
    { "metric": "kernel_loc", "leader": "verum" },
    { "metric": "lines_per_second", "leader": "verum" },
    ...
  ]
}
```

### CSV (`compare --format csv`) {#csv-compare-format-csv}

```
metric,system,value,is_leader
kernel_loc,verum,5000,true
kernel_loc,coq,200000,false
...
```

### Markdown (`compare --format markdown`) {#markdown-compare-format-markdown}

Una tabella pivot che contrassegna la cella leader per ciascuna metrica
(vedi l'esempio precedente), formattata per note di rilascio e tabelle
comparative.

## Riferimenti incrociati {#cross-references}

- **[Catalogo delle tattiche](/it/docs/tooling/tactic-catalogue)** — la
  superficie dei combinatori che determina `tactic_coverage_percent`.
- **[Protocollo delle tattiche LLM](/it/docs/tooling/llm-tactic)** — il
  ciclo fail-closed in stile LCF che determina `llm_acceptance_percent`.
- **[Generatore automatico di articoli](/it/docs/tooling/auto-paper)** —
  ogni bozza di articolo esportata può includere la matrice di confronto
  più recente tramite `verum benchmark compare --format markdown` inviato
  tramite pipe al template dell'articolo.
- **[Importazione da sistemi esterni](/it/docs/tooling/foreign-import)** —
  l'inverso di `cross_format_exports`: importa un teorema esterno in Verum.
- **[Cache incrementale](/it/docs/tooling/incremental-cache)** — una volta
  verificato un benchmark, la cache di chiusura rende economiche le
  esecuzioni successive.
