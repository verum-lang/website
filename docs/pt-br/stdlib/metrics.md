---
sidebar_position: 45
title: core.metrics — Instrumentação compatível com Prometheus e OTel
description: "Primitivas sem bloqueios Counter, UpDownCounter, Gauge e Histogram, instantâneos de Registry com cardinalidade limitada, AtomicF64, codificação no formato de texto Prometheus (0.0.4), protocolo plugável MetricsExporter e medidores de taxa EWMA no estilo Dropwizard."
status: partial
status_detail: "Os testes de conformidade no interpretador passam em todos os 8 submódulos: core.metrics.ewma é stable, enquanto instrument, prometheus, histogram, value, label, registry e exporter possuem cobertura partial; a paridade nativa AOT requer validação separada."
locale: "pt-br"
canonicalId: "stdlib/metrics"
canonicalSha256: "763897461b2be2c8"
slug: "/pt-br/docs/stdlib/metrics"
---

# `core.metrics` — registro de métricas {#core-metrics-metrics-registry}

**Camada:** Ring 3 (`runtime`) · **Mount:** `mount core.metrics.*;` (e `mount core.metrics.ewma.*;` / `mount core.metrics.value.AtomicF64;` para primitivas especializadas)

`core.metrics` fornece instrumentação agregada sem bloqueios, compatível com OpenTelemetry e nativa para Prometheus. Um `Registry` agrupa instrumentos escalares (`Counter`, `UpDownCounter`, `Gauge`) e distribuições cumulativas `Histogram` em famílias nomeadas indexadas por tuplas ordenadas `LabelSet`, impõe um limite de cardinalidade por família (`MAX_LABEL_CARDINALITY_PER_FAMILY`) e renderiza instantâneos por meio do codificador de texto Prometheus 0.0.4 ou de implementações personalizadas de `MetricsExporter`.

Escolha `core.metrics` para contadores agregados, medidores (*gauges*), histogramas de latência e médias móveis ponderadas exponencialmente. Escolha [`core.tracing`](./tracing.md) para spans distribuídos por requisição e propagação do W3C Trace Context.

## Início rápido {#quick-start}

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

fn main() {
    let body = scrape();
    assert(body.contains(&"# TYPE http_requests_total counter"));
    assert(body.contains(&"http_requests_total{method=\"GET\"} 3"));
}
```

Saída codificada:

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

## Escolhendo um instrumento de métricas {#choosing-a-metric-instrument}

| Necessidade | Primitiva | Semântica |
| --- | --- | --- |
| Totais monotônicos (requisições atendidas, bytes enviados, erros) | `Counter` | `AtomicF64` não decrescente (`inc`, `add`); entra em pânico com deltas negativos |
| Valores ajustados por incrementos e decrementos relativos (requisições em voo, conexões ativas) | `UpDownCounter` | `AtomicF64` bidirecional (`inc`, `dec`, `add`, `sub`); exportado como `gauge` do Prometheus |
| Medições instantâneas em um instante específico (profundidade de fila, bytes de memória, temperatura) | `Gauge` | `set` arbitrário mais ajustes relativos (`inc`, `dec`, `add`, `sub`) |
| Latência, tamanho de payload e distribuições de quantis | `Histogram` | `HistogramBuckets` cumulativos sem bloqueios (`DEFAULT_BUCKETS`), contagem total e soma |
| Médias móveis ponderadas exponencialmente e taxas de vazão | `Ewma` / `TimeDecayingEwma` / `RateMeter` (`core.metrics.ewma`) | Estimadores de carga e taxa de chegada de 1/5/15 minutos no estilo Dropwizard |
| Spans distribuídos por requisição e propagação do W3C Trace Context | [`core.tracing`](./tracing.md) | Árvores causais de spans e injeção/extração do cabeçalho `traceparent` |

## Estrutura de módulos {#module-layout}

`mount core.metrics.*;` reexporta `LabelSet`, `LabelValue`, `Counter`, `UpDownCounter`, `Gauge`, `Histogram`, `HistogramBuckets`, `DEFAULT_BUCKETS`, `Registry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `MetricFamily`, `MetricEntry`, `MetricSample`, `MetricKind`, `MetricsExporter`, `ExportResult`, `encode` e `encode_into`.

| Submódulo | Superfície pública |
| --- | --- |
| `core.metrics.label` | `LabelSet`, `LabelValue` (`Text`) — valores de rótulo ordenados por inserção para cada série temporal |
| `core.metrics.value` | `AtomicF64` — ponto flutuante duplo IEEE-754 sem bloqueios sobre padrões de bits `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `Histogram`, `HistogramBuckets`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | Protocolo `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Formato de exposição de texto Prometheus 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1`, `LOAD_AVG_5`, `LOAD_AVG_15` |

## Taxonomia de instrumentos {#instrument-taxonomy}

| Instrumento | Métodos | Semântica | `# TYPE` Prometheus | Instrumento OTel |
| --- | --- | --- | --- | --- |
| `Counter` | `new()`, `inc()`, `add(v: Float)`, `value() -> Float` | Monotônico; entra em pânico se `v < 0.0`; descarta silenciosamente entradas `NaN` e infinitas | `counter` | `Counter` |
| `UpDownCounter` | `new()`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Bidirecional; descarta silenciosamente entradas `NaN` e infinitas | `gauge` | `UpDownCounter` |
| `Gauge` | `new()`, `set(v: Float)`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | Valor arbitrário; descarta silenciosamente entradas `NaN` e infinitas | `gauge` | `ObservableGauge` |
| `Histogram` | `new(buckets)`, `observe(value: Float)`, `snapshot() -> HistogramSnapshot` | Contagens `AtomicU64` cumulativas por bucket, contagem total `AtomicU64` e soma `AtomicF64` | `histogram` | `Histogram` |

Todos os instrumentos escalares (`Counter`, `UpDownCounter`, `Gauge`), `AtomicF64`, `Histogram`, `MetricFamily`, `Registry` e todos os quatro manipuladores de registro implementam `Send` e `Sync` (além de `Default` e `Debug` nos instrumentos escalares, `Default` em `Registry` e `Debug` em `AtomicF64` e `Histogram`). Todos os instrumentos escalares armazenam valores em `AtomicF64` usando `MemoryOrdering.Relaxed`. As atualizações de buckets do histograma também usam `MemoryOrdering.Relaxed` para que as observações permaneçam sem bloqueios; coletas concorrentes podem observar uma leve defasagem de leitura entre os buckets, a contagem e a soma. Diferentemente dos instrumentos escalares, `Histogram.observe` não filtra entradas `NaN` ou infinitas.

### Exemplo de `Gauge` e `UpDownCounter` {#gauge-and-updowncounter-example}

```verum
mount core.metrics.{Registry, GaugeConfig, UpDownCounterConfig};

fn track_pool_state(registry: &Registry) {
    let active_conns = registry.up_down_counter(UpDownCounterConfig {
        name: "db_connections_active",
        help: "Active pooled database connections",
        labels: ["pool"],
    });
    let queue_depth = registry.gauge(GaugeConfig {
        name: "worker_queue_depth",
        help: "Current queued jobs",
        labels: [],
    });

    let primary: Text = "primary";
    let conn_metric = active_conns.with(&[&primary]);
    conn_metric.get().inc();
    conn_metric.get().add(3.0);
    conn_metric.get().dec();
    assert_eq(conn_metric.get().value(), 3.0);

    let depth = queue_depth.unlabeled();
    depth.get().set(42.0);
    depth.get().sub(2.0);
    assert_eq(depth.get().value(), 40.0);
}
```

### `Histogram`, `HistogramBuckets` e `HistogramSnapshot` {#histogram-histogrambuckets-and-histogramsnapshot}

| Tipo | API | Observações |
| --- | --- | --- |
| `HistogramBuckets` | `defaults()`, `custom(bounds: &[Float])`, `linear(start: Float, width: Float, count: Int)`, `exponential(start: Float, factor: Float, count: Int)`, `bounds(&self) -> &List<Float>`, `len(&self) -> Int`, `clone(&self)` | `custom` ordena em ordem crescente e remove duplicatas; `DEFAULT_BUCKETS` possui 11 limites (`0.005` a `10.0`) |
| `Histogram` | `new(buckets: HistogramBuckets)`, `observe(&self, value: Float)`, `snapshot(&self) -> HistogramSnapshot` | Incrementa todo bucket em que `value <= bound`, além de `count` e `sum` |
| `HistogramSnapshot` | `bounds(&self) -> &List<Float>`, `counts(&self) -> &List<UInt64>`, `count(&self) -> UInt64`, `sum(&self) -> Float` | Instantâneo somente leitura de posse própria (`core.metrics.histogram.HistogramSnapshot`) |

| Receita de buckets | Mais indicada para |
| --- | --- |
| `HistogramBuckets.defaults()` | Latência HTTP/RPC variando de milissegundos a segundos |
| `HistogramBuckets.exponential(start, factor, count)` | Faixas dinâmicas amplas, como tamanhos de payload ou profundidades de fila |
| `HistogramBuckets.linear(start, width, count)` | Faixas uniformes, como razões percentuais |
| `HistogramBuckets.custom(&bounds)` | Limiares explícitos de SLO para alertas P95/P99 |

```verum
mount core.metrics.{Registry, HistogramConfig, HistogramBuckets};
mount core.metrics.histogram.HistogramSnapshot;

fn record_latency(registry: &Registry) -> HistogramSnapshot {
    let latency = registry.histogram(HistogramConfig {
        name: "http_request_duration_seconds",
        help: "Request duration in seconds",
        labels: ["route"],
        buckets: HistogramBuckets.custom(&[0.01, 0.05, 0.25, 1.0]),
    });

    let route: Text = "/orders";
    let hist = latency.with(&[&route]);
    hist.get().observe(0.032);
    hist.get().observe(0.180);

    let snap: HistogramSnapshot = hist.get().snapshot();
    assert_eq(snap.count(), 2_u64);
    assert(snap.sum() > 0.21);
    snap
}
```

## Registro, `LabelSet` e instantâneos (`core.metrics.registry`, `core.metrics.label`) {#registration-labelset-and-snapshots-core-metrics-registry-core-metrics-label}

### Registro e manipuladores {#registration-and-handles}

Registre famílias com `registry.counter(CounterConfig)`, `registry.up_down_counter(UpDownCounterConfig)`, `registry.gauge(GaugeConfig)` e `registry.histogram(HistogramConfig)`. Registrar novamente um nome de métrica existente retorna a família existente quando `MetricKind`, a lista ordenada `label_names` e (para histogramas) os limites de `HistogramBuckets` correspondem integralmente; qualquer divergência de tipo, esquema de rótulos ou limites de buckets entra em pânico.

Cada registro retorna um manipulador (`CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`) com `.with(&[&Text]) -> Shared<Instrument>` e `.unlabeled() -> Shared<Instrument>`. Ambos validam se a quantidade de valores de rótulo fornecida corresponde a `label_names.len()` declarada pela família antes de armazenar ou resolver uma série (entrando em pânico se houver valores ausentes ou excedentes). Resolver os mesmos valores de rótulo retorna o mesmo instrumento compartilhado; armazene o manipulador `Shared<Instrument>` em cache nos caminhos críticos para evitar repetir a varredura linear protegida por mutex.

### API de `LabelSet` (`core.metrics.label`) {#labelset-api-core-metrics-label}

`LabelSet` armazena valores ordenados `List<LabelValue>` (correspondentes à ordem de `label_names` da família) e implementa `PartialEq`, `Eq`, `Clone`, `Default` e `Debug`: `LabelSet.new()`, `LabelSet.from_slice(values: &[&Text])`, `LabelSet.from_list(values: List<LabelValue>)`, `push(&mut self, value: LabelValue)`, `values(&self) -> &List<LabelValue>`, `len(&self) -> Int`, `is_empty(&self) -> Bool`, `equals(&self, other: &LabelSet) -> Bool` (sensível à ordem) e `clone(&self) -> LabelSet`.

`MetricKind` implementa `PartialEq`, `Eq`, `Clone`, `Copy`, `Display` e `Debug`. `HistogramBuckets` implementa `PartialEq`, `Eq`, `Clone`, `Default` e `Debug`, e `HistogramSnapshot` implementa `PartialEq`, `Eq`, `Clone` e `Debug`.

### `Registry.snapshot()` e `MetricFamily` {#registry-snapshot-and-metricfamily}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;
public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`MetricFamily` expõe `name(&self) -> &Text`, `help(&self) -> &Text`, `kind(&self) -> MetricKind`, `label_names(&self) -> &List<Text>`, `buckets(&self) -> &HistogramBuckets` e `snapshot_entries(&self) -> List<MetricEntry>`.

```verum
mount core.metrics.{Registry, MetricEntry, MetricSample};

fn inspect_registry(registry: &Registry) {
    for family_ref in registry.snapshot() {
        let family = family_ref.get();
        let entries: List<MetricEntry> = family.snapshot_entries();
        for entry in entries {
            match entry.sample {
                MetricSample.Scalar(v) => print(f"{family.name()} = {v}\n"),
                MetricSample.Distribution(h) => print(f"{family.name()} count={h.count()} sum={h.sum()}\n"),
            }
        }
    }
}
```

## Formato de texto Prometheus e `MetricsExporter` {#prometheus-text-format-and-metricsexporter}

### Exposição Prometheus (`core.metrics.prometheus`) {#prometheus-exposition-core-metrics-prometheus}

`encode(registry: &Registry) -> Text` aloca um buffer e codifica todas as famílias registradas; `encode_into(registry: &Registry, out: &mut Text)` anexa diretamente a um buffer fornecido pelo chamador. As contagens de valores de rótulo são verificadas em relação a `label_names` da família em vez de serem truncadas silenciosamente. Strings de ajuda escapam `\` e `\n`; valores de rótulo escapam `\`, `\n` e `"`. Caracteres UTF-8 passam literalmente. Histogramas emitem linhas cumulativas `<name>_bucket{...,le="..."}`, um bucket `+Inf`, `<name>_sum` e `<name>_count`.

### Exportadores personalizados (`core.metrics.exporter`) {#custom-exporters-core-metrics-exporter}

```verum
mount core.metrics.{Registry, MetricsExporter, ExportResult, encode};
mount core.time.duration.Duration;

type StdoutPrometheusExporter is {};

implement MetricsExporter for StdoutPrometheusExporter {
    fn export(&self, registry: &Registry) -> ExportResult {
        let payload = encode(registry);
        print(payload);
        ExportResult.Success
    }

    fn shutdown(&self, _timeout: Duration) -> ExportResult {
        ExportResult.Success
    }
}
```

`ExportResult` tem duas variantes — `Success` e `Failure(Text)` — e implementa `PartialEq`, `Eq`, `Clone`, `Display` e `Debug`.

## `AtomicF64` sem bloqueios (`core.metrics.value`) {#lock-free-atomicf64-core-metrics-value}

`AtomicF64` armazena um `Float` IEEE-754 como um padrão de bits `UInt64` dentro de `AtomicU64`, fornecendo operações atômicas de ponto flutuante sem bloqueios em todos os alvos:

| Método | Assinatura | Comportamento |
| --- | --- | --- |
| `new` | `fn(v: Float) -> AtomicF64` | Codifica o padrão de bits inicial do float |
| `load` | `fn(&self, ord: MemoryOrdering) -> Float` | Leitura atômica de bits decodificada para `Float` |
| `store` | `fn(&self, v: Float, ord: MemoryOrdering)` | Escrita atômica de bits sem espera |
| `fetch_add` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Laço de retentativa CAS; retorna o `Float` anterior |
| `fetch_sub` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | Equivalente a `fetch_add(-v, ord)` |

```verum
mount core.metrics.value.AtomicF64;
mount core.sync.atomic.MemoryOrdering;

let total = AtomicF64.new(10.0);
let prev = total.fetch_add(2.5, MemoryOrdering.Relaxed);
assert_eq(prev, 10.0);
assert_eq(total.load(MemoryOrdering.Relaxed), 12.5);
```

## Estimadores de taxa suavizados (`core.metrics.ewma`) {#smoothed-rate-estimators-core-metrics-ewma}

Três estimadores em memória constante para médias ponderadas recentes e taxas de eventos:

| Exportação | API | Semântica |
| --- | --- | --- |
| `LOAD_AVG_1` / `LOAD_AVG_5` / `LOAD_AVG_15` | `0.9200`, `0.9835`, `0.9945` | Constantes de decaimento Unix de 1, 5 e 15 minutos para um período de amostragem de 5 segundos |
| `Ewma` | `new(alpha: Float)`, `one_minute()`, `five_minute()`, `fifteen_minute()`, `update(&mut self, x: Float)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Suavização de $\alpha$ fixo: $S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$. Limita $\alpha \le 0$ para `0.001` e $\alpha > 1$ para `1.0`. O primeiro `update` semeia diretamente sem mistura. |
| `TimeDecayingEwma` | `new(tau: Duration)`, `one_minute()`, `update(&mut self, x: Float, now: Instant)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | Decaimento em tempo de relógio: $\text{decay} = e^{-\Delta t / \tau}$, $S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$. Calcula $e^{-x}$ internamente via redução de intervalo e polinômio de Taylor de quinto grau (precisão de ~1e-6 em $[0, 20]$). |
| `RateMeter` | `new()`, `mark(&mut self, n: UInt64)`, `one_minute_rate(&self) -> Float`, `five_minute_rate(&self) -> Float`, `fifteen_minute_rate(&self) -> Float`, `count(&self) -> UInt64` | Eventos/seg no estilo Dropwizard em janelas de 1, 5 e 15 minutos com período de tick de 5 segundos. `count()` atualiza imediatamente; os acessores de taxa retornam `0.0` até decorrer o primeiro tick de 5 segundos. |

```verum
mount core.metrics.ewma.{Ewma, TimeDecayingEwma, RateMeter};
mount core.time.duration.Duration;
mount core.time.instant.Instant;

fn sample_estimators(rtt_ms: Float) {
    let mut srtt = Ewma.new(0.125);  // RFC 6298 TCP SRTT
    srtt.update(rtt_ms);
    let _smoothed: Float = srtt.value();

    let mut latency_ema = TimeDecayingEwma.new(Duration.from_secs(30));
    latency_ema.update(rtt_ms, Instant.now());

    let mut meter = RateMeter.new();
    meter.mark(1_u64);
    let _total: UInt64 = meter.count();
    let _rate_1m: Float = meter.one_minute_rate();
}
```

## Desempenho e controle de cardinalidade de rótulos {#performance-and-label-cardinality-control}

| Operação | Perfil de custo | Comportamento de concorrência |
| --- | --- | --- |
| `Counter.inc()` / `add(v)` | Único laço CAS de `AtomicF64` (`MemoryOrdering.Relaxed`) | Sem bloqueios; tenta novamente apenas em escritas concorrentes |
| `Gauge.set(v)` | Única escrita `AtomicU64` (`MemoryOrdering.Relaxed`) | Sem espera |
| `Histogram.observe(v)` | Varredura linear sobre os limites de bucket + `AtomicU64` por bucket + atômicos de contagem/soma | Sem bloqueios; sem mutex na observação |
| `family.with(&labels)` | Varredura linear `O(entries)` sobre séries | Adquire o `Mutex` da família |
| `encode(&registry)` | Proporcional ao total de séries entre famílias | Captura instantâneo da lista de famílias e séries antes de formatar |

Cada `MetricFamily` limita as séries armazenadas em `MAX_LABEL_CARDINALITY_PER_FAMILY` (`4096` conjuntos distintos de rótulos). Quando cheia, as séries existentes permanecem ativas, enquanto resolver um novo conjunto de rótulos retorna um `Shared<Instrument>` não vinculado cujos incrementos permanecem locais àquele manipulador e são omitidos dos instantâneos e da exportação — evitando crescimento ilimitado de memória a partir de rótulos controlados pelo par sem entrar em pânico no caminho de requisição.

## Status {#status}

| Submódulo | Status | Suíte de conformidade |
| --- | --- | --- |
| `core.metrics.ewma` | **stable** | [core-tests/metrics/ewma](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/ewma) |
| `core.metrics.instrument` | **partial** | [core-tests/metrics/instrument](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/instrument) |
| `core.metrics.prometheus` | **partial** | [core-tests/metrics/prometheus](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/prometheus) |
| `core.metrics.histogram` | **partial** | [core-tests/metrics/histogram](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/histogram) |
| `core.metrics.value` | **partial** | [core-tests/metrics/value](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/value) |
| `core.metrics.label` | **partial** | [core-tests/metrics/label](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/label) |
| `core.metrics.exporter` | **partial** | [core-tests/metrics/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/exporter) |
| `core.metrics.registry` | **partial** | [core-tests/metrics/registry](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/registry) |

## Veja também {#see-also}

- [`core.tracing`](./tracing.md) — spans de rastreamento distribuído; complementar às métricas agregadas.
- [`core.sync`](./sync.md) — `AtomicU64`, `Mutex` e `MemoryOrdering` que dão suporte ao caminho rápido atômico.
- [`core.time`](./time.md) — `Duration` e `Instant` usados por `shutdown(timeout)` de exportadores e `core.metrics.ewma`.
