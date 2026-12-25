---
title: "core.metrics — Strumentazione compatibile con Prometheus e OTel"
description: "Primitive lock-free Counter / UpDownCounter / Gauge / Histogram, un registro a cardinalità limitata, un codificatore in formato testuale Prometheus (0.0.4), un protocollo esportatore estensibile e misuratori EWMA in stile Dropwizard."
status: regression-only
locale: "it"
canonicalId: "stdlib/metrics"
canonicalSha256: "4e6fbc4e795daab6"
slug: "/it/docs/stdlib/metrics"
---

# `core.metrics` — registro delle metriche {#core-metrics-metrics-registry}

Il registro raggruppa contatori, gauge e istogrammi per nome di metrica e valori di etichetta. Il codificatore Prometheus scrive le loro osservazioni in un buffer di testo. Gli strumenti scalari utilizzano operazioni atomiche. Le osservazioni degli istogrammi aggiornano ciascun bucket cumulativo corrispondente, la somma e il conteggio totale.

## Struttura dei moduli {#module-layout}

| Sottomodulo | Scopo |
|-------------|-------|
| `core.metrics` (mod) | Riesportazione piatta della superficie pubblica principale |
| `core.metrics.label` | `LabelSet`, `LabelValue` — lista ordinata associata alle etichette della famiglia |
| `core.metrics.value` | `AtomicF64` — double IEEE-754 tramite pattern di bit `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `*Config`, `*Handle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | Protocollo `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Codificatore in formato testuale 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1/5/15` — stimatori smussati del tasso |

## Tassonomia degli strumenti {#instrument-taxonomy}

| Strumento | Semantica | `# TYPE` Prometheus | Strumento OTel |
|-----------|-----------|---------------------|----------------|
| `Counter` | Monotono; `inc()`, `add(v)` (va in panic se `v < 0.0`; ignora `NaN`/infinito), `value()` | `counter` | `Counter` |
| `UpDownCounter` | Bidirezionale; `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (ignora `NaN`/infinito) | `gauge` | `UpDownCounter` |
| `Gauge` | Arbitrario: `set(v)`, `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (ignora `NaN`/infinito) | `gauge` | `ObservableGauge` |
| `Histogram` | Limiti di bucket cumulativi fissi + somma + conteggio; `observe(v)`, `snapshot()` | `histogram` | `Histogram` |

Tutti gli strumenti scalari si basano su `AtomicF64` (che incapsula un `AtomicU64` il cui pattern di bit rappresenta un double IEEE-754). I conteggi dei bucket dell'istogramma utilizzano `AtomicU64` per singolo bucket; la somma è un `AtomicF64` e il conteggio totale è un `AtomicU64`. Tutte le operazioni atomiche usano `MemoryOrdering.Relaxed` — la semantica di scraping tollera un leggero disallineamento in lettura.

## Registrazione {#registration}

Usa un record di configurazione (`CounterConfig`, `UpDownCounterConfig`, `GaugeConfig` o `HistogramConfig`) per registrare ogni famiglia di metriche. `labels` specifica i nomi delle etichette in ordine. Registrare nuovamente un nome esistente con lo stesso `MetricKind` restituisce la famiglia esistente; registrarlo nuovamente con un tipo diverso provoca un panic. Chiama `with` con i valori delle etichette nello stesso ordine, oppure `unlabeled()` per una famiglia priva di etichette. Il valore `Shared<Instrument>` restituito possiede un riferimento allo strumento condiviso; chiama `get()` per registrare un valore.

```verum
mount core.metrics.{Registry, CounterConfig, encode};

fn scrape() -> Text {
    let registry = Registry.new();
    let requests = registry.counter(CounterConfig {
        name: "http_requests_total",
        help: "Completed requests",
        labels: ["method"],
    });
    let method: Text = "GET";
    let counter = requests.with(&[&method]);
    counter.get().inc();
    counter.get().add(2.0);
    encode(&registry)
}
```

Il testo risultante è

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

Risolvere nuovamente la stessa famiglia e gli stessi valori di etichetta restituisce lo stesso strumento. Conservare l'handle risolto evita una scansione tra le voci della famiglia ad ogni osservazione.

`LabelSet` fornisce inoltre `LabelSet.new()`, `LabelSet.from_slice(&[&Text])`, `LabelSet.from_list(List<LabelValue>)`, `push`, `values`, `len`, `is_empty`, `equals` e `clone`.

## Bucket dell'istogramma {#histogram-buckets}

```text
HistogramBuckets.defaults() -> HistogramBuckets                   // 11 limiti superiori da 5 ms a 10 s
HistogramBuckets.custom(bounds: &[Float]) -> HistogramBuckets     // ordinati e deduplicati alla costruzione
HistogramBuckets.linear(start: Float, width: Float, count: Int) -> HistogramBuckets
HistogramBuckets.exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets
HistogramBuckets.bounds(&self) -> &List<Float>
HistogramBuckets.len(&self) -> Int
HistogramBuckets.clone(&self) -> HistogramBuckets
```

L'insieme predefinito (`DEFAULT_BUCKETS`) coincide con quello predefinito di `client_golang` per Prometheus: `[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`. Ciascun bucket finito include tutte le osservazioni minori o uguali al proprio limite superiore. Il bucket `+Inf` contiene il conteggio totale delle osservazioni.

| Configurazione bucket | Quando usarla |
|-----------------------|---------------|
| `defaults()` | Latenza HTTP/RPC, qualsiasi fenomeno che varia da pochi millisecondi a pochi secondi |
| `exponential(start, factor, count)` | Ampia gamma dinamica (profondità delle code, dimensioni dei file) |
| `linear(start, width, count)` | Intervallo ristretto e uniforme (bucket del tasso di errore 0–100%) |
| `custom(&bounds)` | Allineamento dei bucket SLO (0.2 / 0.5 / 1.0 / … per dashboard P95/P99) |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` restituisce una `List<Shared<MetricFamily>>`. Per ogni famiglia, `family.get().snapshot_entries()` legge le serie e restituisce una `List<MetricEntry>` di proprietà. Ciascuna voce conserva i valori delle etichette ordinati e l'osservazione rilevata in quella lettura. Registrazioni successive lasciano invariato il valore di quella voce. Ogni contatore dell'istogramma viene letto separatamente, quindi un'osservazione concorrente può sovrapporsi allo scrape.

## Formato testuale Prometheus {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` restituisce il testo completo. `encode_into` lo accoda al buffer fornito. Il codificatore usa ogni nome registrato così com'è. Esegue l'escape di barre rovesciate e caratteri di nuova riga nel testo di aiuto e inoltre delle virgolette nei valori delle etichette. I caratteri UTF-8 vengono preservati.

Gli istogrammi emettono una riga cumulativa `_bucket` per ciascun limite superiore, un bucket `+Inf`, `_sum` e `_count`. I contatori bidirezionali (`UpDownCounter`) utilizzano il tipo `gauge` di Prometheus.

## Protocollo esportatore {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

Il modulo `core.metrics.prometheus` fornisce la codifica testuale. Un'applicazione server può inserire quel testo in una risposta HTTP. Altri esportatori possono implementare questo protocollo per il proprio trasporto.

## `core.metrics.ewma` — stimatori smussati del tasso {#core-metrics-ewma-smoothed-rate-estimators}

Tre primitive stratificate per grandezze che privilegiano i valori recenti e richiedono memoria costante anziché un istogramma completo. Usate per le medie di carico Unix, lo stimatore TCP SRTT (RFC 6298 α = 0.125), il tracciamento dei tempi di risposta nei load balancer e i monitor dell'amplificazione di scrittura sullo storage.

### `Ewma` con α fisso {#fixed-α-ewma}

$$S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // TCP SRTT secondo RFC 6298
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

`Ewma.new(alpha)` forza `alpha <= 0.0` a `0.001` e `alpha > 1.0` a `1.0`. I preset si allineano alle medie di carico di Unix `uptime` usando `LOAD_AVG_1` (`0.9200`), `LOAD_AVG_5` (`0.9835`) e `LOAD_AVG_15` (`0.9945`): `Ewma.one_minute()`, `Ewma.five_minute()` e `Ewma.fifteen_minute()`. La prima chiamata a `update` inizializza il valore senza mescolamento; `is_seeded()` e `reset()` espongono e azzerano lo stato inizializzato.

### `TimeDecayingEwma` (in stile Dropwizard) {#timedecayingewma-dropwizard-style}

Per osservazioni che arrivano a cadenza non uniforme, il fattore di decadimento tiene conto del tempo effettivamente trascorso tra i timestamp `Instant` passati a `update(x, now)`:

$$\text{decay} = e^{-\Delta t / \tau}, \quad S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$$

Costruisci con `TimeDecayingEwma.new(tau: Duration)` oppure `TimeDecayingEwma.one_minute()`. Il modulo calcola internamente `exp(-x)` usando la riduzione dell'intervallo e un polinomio di Taylor di quinto grado (preciso fino a ~1e-6 per $x \in [0, 20]$) senza dipendere da un intrinsic matematico esterno.

### `RateMeter` — tasso a 1/5/15 minuti stile Dropwizard {#ratemeter-dropwizard-1-5-15-minute-rate}

```verum
mount core.metrics.ewma.{RateMeter};

let mut meter = RateMeter.new();
meter.mark(1_u64);
let one_min: Float = meter.one_minute_rate();
let five_min: Float = meter.five_minute_rate();
let fifteen_min: Float = meter.fifteen_minute_rate();
let total: UInt64 = meter.count();
```

`RateMeter` traccia gli eventi al secondo su finestre di 1, 5 e 15 minuti con un periodo di tick predefinito di 5 secondi. `mark(n)` aggiorna immediatamente `count()` e attiva un tick di finestra una volta trascorso il periodo di tick; prima che il primo tick sia completato, i tre accessori del tasso restituiscono `0.0`.

## Note sulle prestazioni {#performance-notes}

| Operazione | Profilo di costo | Comportamento in concorrenza |
|------------|------------------|------------------------------|
| `Counter.inc()` / `add(v)` | Singolo ciclo CAS su `AtomicF64` (`MemoryOrdering.Relaxed`) | Lock-free; riprova solo in caso di aggiornamento concorrente |
| `Gauge.set(v)` | Singola memorizzazione su `AtomicU64` (`MemoryOrdering.Relaxed`) | Wait-free |
| `Histogram.observe(v)` | Scansione lineare sui limiti dei bucket + add su `AtomicU64` per ogni bucket corrispondente + operazioni atomiche su conteggio e somma | Lock-free; nessun mutex sul percorso di osservazione |
| `family.with(&labels)` | Scansione lineare `O(entries)` sulle serie | Acquisisce il `Mutex` della famiglia |
| `encode(&registry)` | Proporzionale al numero totale di voci `(famiglia × insieme-di-etichette)` | Acquisisce uno snapshot della lista di famiglie e delle voci delle serie prima della formattazione |

La scansione lineare intenzionale nella ricerca delle etichette evita l'overhead dell'hashing per le tipiche famiglie di metriche a bassa cardinalità (qualche decina di insiemi di etichette). Memorizza nella cache l'handle `Shared<Instrument>` risolto sui percorsi critici invece di chiamare `with` a ogni evento e mantieni limitata la cardinalità delle etichette.

## Controllo della cardinalità delle etichette {#label-cardinality-control}

Ogni famiglia applica `MAX_LABEL_CARDINALITY_PER_FAMILY` (4096 insiemi distinti di etichette). Una volta riempita la tabella, le serie esistenti restano disponibili. La risoluzione di un nuovo insieme di etichette restituisce uno strumento scollegato i cui valori restano locali all'handle e vengono omessi dall'esportazione. Scegli etichette con un insieme limitato di valori ogni volta che una serie deve rimanere visibile.

## Vedi anche {#see-also}

- [`stdlib/tracing`](/it/docs/stdlib/tracing) — span di tracciamento distribuito; complementare alle metriche (per singolo evento vs per aggregato).
- [`stdlib/sync`](/it/docs/stdlib/sync) — `AtomicU64` e `MemoryOrdering` usati dal percorso veloce atomico.
- [`stdlib/time`](/it/docs/stdlib/time) — `Duration` e `Instant` usati da `shutdown(timeout)` dell'esportatore e da `core.metrics.ewma`.
