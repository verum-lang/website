---
title: core.metrics — Instrumentação compatível com Prometheus e OTel
description: Primitivas sem bloqueios Counter / UpDownCounter / Gauge / Histogram, registro com cardinalidade limitada, codificador no formato de texto Prometheus (0.0.4), protocolo de exportação plugável e medidores EWMA no estilo Dropwizard.
status: regression-only
locale: "pt-br"
canonicalId: "stdlib/metrics"
canonicalSha256: "4e6fbc4e795daab6"
slug: "/pt-br/docs/stdlib/metrics"
---

# `core.metrics` — registro de métricas {#core-metrics-metrics-registry}

O registro agrupa contadores, medidores (*gauges*) e histogramas por nome da métrica e valores de rótulo. O codificador Prometheus escreve suas observações em um buffer de texto. Instrumentos escalares usam operações atômicas. Observações de histograma atualizam cada bucket cumulativo correspondente, a soma e a contagem total.

## Estrutura de módulos {#module-layout}

| Submódulo | Finalidade |
|-----------|------------|
| `core.metrics` (mod) | Reexportações planas da superfície pública principal |
| `core.metrics.label` | `LabelSet`, `LabelValue` — lista ordenada indexada pelos rótulos da família |
| `core.metrics.value` | `AtomicF64` — ponto flutuante duplo IEEE-754 via padrão de bits `AtomicU64` |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `*Config`, `*Handle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | Protocolo `MetricsExporter`, `ExportResult` |
| `core.metrics.prometheus` | Codificador de formato de texto 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1/5/15` — estimadores de taxa suavizados |

## Taxonomia de instrumentos {#instrument-taxonomy}

| Instrumento | Semântica | `# TYPE` do Prometheus | Instrumento OTel |
|-------------|-----------|-----------------------|------------------|
| `Counter` | Monotônico; `inc()`, `add(v)` (entra em pânico se `v < 0.0`; ignora `NaN`/infinito), `value()` | `counter` | `Counter` |
| `UpDownCounter` | Bidirecional; `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (ignora `NaN`/infinito) | `gauge` | `UpDownCounter` |
| `Gauge` | Arbitrário `set(v)`, `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (ignora `NaN`/infinito) | `gauge` | `ObservableGauge` |
| `Histogram` | Limites fixos de buckets cumulativos + soma + contagem; `observe(v)`, `snapshot()` | `histogram` | `Histogram` |

Todos os instrumentos escalares são respaldados por `AtomicF64` (envolvendo um `AtomicU64` cujo padrão de bits representa um double IEEE-754). As contagens dos buckets de histograma usam `AtomicU64` por bucket; a soma é um `AtomicF64` e a contagem total é um `AtomicU64`. Todas as operações atômicas usam `MemoryOrdering.Relaxed` — a semântica de coleta (*scrape*) tolera leve defasagem de leitura.

## Registro {#registration}

Use um registro de configuração (`CounterConfig`, `UpDownCounterConfig`, `GaugeConfig` ou `HistogramConfig`) para registrar cada família de métricas. `labels` fornece os nomes dos rótulos em ordem. Registrar novamente um nome existente com o mesmo `MetricKind` retorna a família existente; registrá-lo novamente com um tipo diferente entra em pânico. Chame `with` com os valores dos rótulos na mesma ordem, ou `unlabeled()` para uma família sem rótulos. O `Shared<Instrument>` retornado detém uma referência ao instrumento compartilhado; chame `get()` para registrar um valor.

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

O texto resultante é

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

Resolver novamente a mesma família e os mesmos valores de rótulo retorna o mesmo instrumento. Manter o handle resolvido evita uma varredura pelas entradas da família em cada observação.

`LabelSet` também fornece `LabelSet.new()`, `LabelSet.from_slice(&[&Text])`, `LabelSet.from_list(List<LabelValue>)`, `push`, `values`, `len`, `is_empty`, `equals` e `clone`.

## Buckets de histograma {#histogram-buckets}

```text
HistogramBuckets.defaults() -> HistogramBuckets                   // 11 limites superiores de 5 ms a 10 s
HistogramBuckets.custom(bounds: &[Float]) -> HistogramBuckets     // ordenados e deduplicados na construção
HistogramBuckets.linear(start: Float, width: Float, count: Int) -> HistogramBuckets
HistogramBuckets.exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets
HistogramBuckets.bounds(&self) -> &List<Float>
HistogramBuckets.len(&self) -> Int
HistogramBuckets.clone(&self) -> HistogramBuckets
```

O conjunto padrão (`DEFAULT_BUCKETS`) é o padrão do `client_golang` do Prometheus: `[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`. Cada bucket finito inclui todas as observações menores ou iguais ao seu limite superior. O bucket `+Inf` contém a contagem total de observações.

| Receita de bucket | Quando usar |
|-------------------|-------------|
| `defaults()` | Latência HTTP/RPC, qualquer fenômeno que varie de alguns milissegundos a alguns segundos |
| `exponential(start, factor, count)` | Ampla faixa dinâmica (profundidade de fila, tamanhos de arquivo) |
| `linear(start, width, count)` | Faixa uniforme estreita (buckets de taxa de erro de 0–100%) |
| `custom(&bounds)` | Alinhamento de buckets para SLO (0.2 / 0.5 / 1.0 / … para painéis P95/P99) |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` retorna um `List<Shared<MetricFamily>>`. Para cada família, `family.get().snapshot_entries()` lê a série e retorna um `List<MetricEntry>` próprio. Cada entrada mantém seus valores de rótulo ordenados e a observação obtida naquela leitura. Registros posteriores deixam o valor dessa entrada inalterado. Cada contador do histograma é lido separadamente, portanto uma observação concorrente pode se sobrepor à coleta.

## Formato de texto Prometheus {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` retorna o texto completo. `encode_into` acrescenta-o ao buffer fornecido. O codificador usa cada nome registrado literalmente. Ele escapa barras invertidas e quebras de linha no texto de ajuda e também escapa aspas nos valores de rótulo. Caracteres UTF-8 são preservados.

Histogramas emitem uma linha `_bucket` cumulativa para cada limite superior, um bucket `+Inf`, `_sum` e `_count`. Contadores bidirecionais (`UpDownCounter`) usam o tipo `gauge` do Prometheus.

## Protocolo de exportação {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

O módulo `core.metrics.prometheus` fornece a codificação em texto. Uma aplicação servidora pode colocar esse texto em uma resposta HTTP. Outros exportadores podem implementar este protocolo para o seu transporte.

## `core.metrics.ewma` — estimadores de taxa suavizados {#core-metrics-ewma-smoothed-rate-estimators}

Três primitivas em camadas para grandezas com peso maior no passado recente que precisam de memória constante em vez de um histograma completo. Usadas por médias de carga do Unix, pelo estimador de SRTT do TCP (RFC 6298 α = 0.125), pelo rastreamento de tempo de resposta de balanceadores de carga e por monitores de amplificação de escrita em armazenamento.

### `Ewma` com α fixo {#fixed-α-ewma}

$$S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // TCP SRTT conforme RFC 6298
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

`Ewma.new(alpha)` restringe `alpha <= 0.0` para `0.001` e `alpha > 1.0` para `1.0`. Predefinições se alinham às médias de carga do `uptime` do Unix usando `LOAD_AVG_1` (`0.9200`), `LOAD_AVG_5` (`0.9835`) e `LOAD_AVG_15` (`0.9945`): `Ewma.one_minute()`, `Ewma.five_minute()` e `Ewma.fifteen_minute()`. O primeiro `update` semeia sem misturar; `is_seeded()` e `reset()` expõem e limpam o estado semeado.

### `TimeDecayingEwma` (estilo Dropwizard) {#timedecayingewma-dropwizard-style}

Para observações que chegam em cadência não uniforme, o fator de decaimento leva em conta o tempo real decorrido entre os timestamps `Instant` passados para `update(x, now)`:

$$\text{decay} = e^{-\Delta t / \tau}, \quad S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$$

Construa com `TimeDecayingEwma.new(tau: Duration)` ou `TimeDecayingEwma.one_minute()`. O módulo calcula `exp(-x)` internamente usando redução de faixa e um polinômio de Taylor de quinto grau (preciso até ~1e-6 para $x \in [0, 20]$) sem depender de uma intrínseca matemática externa.

### `RateMeter` — taxa de 1/5/15 minutos no estilo Dropwizard {#ratemeter-dropwizard-1-5-15-minute-rate}

```verum
mount core.metrics.ewma.{RateMeter};

let mut meter = RateMeter.new();
meter.mark(1_u64);
let one_min: Float = meter.one_minute_rate();
let five_min: Float = meter.five_minute_rate();
let fifteen_min: Float = meter.fifteen_minute_rate();
let total: UInt64 = meter.count();
```

`RateMeter` acompanha eventos por segundo em janelas de 1, 5 e 15 minutos com um período de tick padrão de 5 segundos. `mark(n)` atualiza `count()` imediatamente e dispara um tick da janela assim que o período de tick tiver decorrido; antes de o primeiro tick concluir, os três acessores de taxa retornam `0.0`.

## Notas de desempenho {#performance-notes}

| Operação | Perfil de custo | Comportamento de concorrência |
|----------|-----------------|-------------------------------|
| `Counter.inc()` / `add(v)` | Único loop CAS em `AtomicF64` (`MemoryOrdering.Relaxed`) | Sem bloqueios (*lock-free*); tenta novamente apenas em atualização concorrente |
| `Gauge.set(v)` | Única gravação `AtomicU64` (`MemoryOrdering.Relaxed`) | Livre de espera (*wait-free*) |
| `Histogram.observe(v)` | Varredura linear sobre os limites de buckets + soma em `AtomicU64` por bucket correspondente + atômicas de contagem e soma | Sem bloqueios (*lock-free*); sem mutex no caminho de observação |
| `family.with(&labels)` | Varredura linear `O(entries)` sobre as séries | Adquire o `Mutex` da família |
| `encode(&registry)` | Proporcional ao total de entradas `(família × conjunto de rótulos)` | Faz snapshot da lista de famílias e das entradas de série antes da formatação |

A varredura linear intencional na busca por rótulos evita a sobrecarga de hashing em famílias de métricas típicas de baixa cardinalidade (algumas dezenas de conjuntos de rótulos). Armazene em cache o handle `Shared<Instrument>` resolvido em caminhos críticos em vez de chamar `with` a cada evento, e mantenha a cardinalidade de rótulos limitada.

## Controle de cardinalidade de rótulos {#label-cardinality-control}

Cada família impõe `MAX_LABEL_CARDINALITY_PER_FAMILY` (4096 conjuntos de rótulos distintos). Quando a tabela fica cheia, as séries existentes permanecem disponíveis. Resolver um novo conjunto de rótulos retorna um instrumento não vinculado cujos valores permanecem locais ao handle e são omitidos da exportação. Escolha rótulos com um conjunto limitado de valores sempre que uma série precisar permanecer visível.

## Veja também {#see-also}

- [`stdlib/tracing`](/pt-br/docs/stdlib/tracing) — spans de rastreamento distribuído; complementar às métricas (por evento vs. por agregado).
- [`stdlib/sync`](/pt-br/docs/stdlib/sync) — `AtomicU64` e `MemoryOrdering` usados pelo caminho rápido atômico.
- [`stdlib/time`](/pt-br/docs/stdlib/time) — `Duration` e `Instant` usados pelo `shutdown(timeout)` do exportador e por `core.metrics.ewma`.
