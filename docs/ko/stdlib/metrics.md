---
sidebar_position: 45
title: "core.metrics — Prometheus 및 OTel 호환 계측"
description: "잠금 없는(lock-free) Counter, UpDownCounter, Gauge, Histogram 프리미티브, 제한된 카디널리티의 Registry 스냅샷, AtomicF64, Prometheus 텍스트 형식(0.0.4) 인코딩, 플러그형 MetricsExporter 프로토콜 및 Dropwizard 스타일 EWMA 비율 미터."
status: partial
status_detail: "인터프리터 적합성 테스트는 8개 하위 모듈 전체에서 통과하며, core.metrics.ewma는 stable이고 instrument, prometheus, histogram, value, label, registry 및 exporter는 partial 커버리지를 가집니다. 네이티브 AOT 동등성은 별도 검증이 필요합니다."
locale: "ko"
canonicalId: "stdlib/metrics"
canonicalSha256: "763897461b2be2c8"
slug: "/ko/docs/stdlib/metrics"
---

# `core.metrics` — 메트릭 레지스트리 {#core-metrics-metrics-registry}

**계층:** Ring 3 (`runtime`) · **마운트:** `mount core.metrics.*;` (특수 프리미티브의 경우 `mount core.metrics.ewma.*;` / `mount core.metrics.value.AtomicF64;`)

`core.metrics`는 잠금 없는(lock-free) OpenTelemetry 호환 및 Prometheus 네이티브
집계 계측을 제공합니다. `Registry`는 스칼라 계측기(`Counter`, `UpDownCounter`,
`Gauge`)와 누적 `Histogram` 분포를 순서가 있는 `LabelSet` 튜플로 키가 지정된
이름 붙은 패밀리로 묶고, 패밀리당 카디널리티 상한(`MAX_LABEL_CARDINALITY_PER_FAMILY`)을
강제하며, Prometheus 0.0.4 텍스트 인코더 또는 사용자 지정 `MetricsExporter`
구현을 통해 스냅샷을 렌더링합니다.

집계 카운터, 게이지, 지연 시간 히스토그램 및 지수 가중 이동 평균에는
`core.metrics`를 선택하십시오. 요청별 분산 스팬과 W3C Trace Context 전파에는
[`core.tracing`](./tracing.md)을 선택하십시오.

## 빠른 시작 {#quick-start}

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

인코딩된 출력:

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

## 메트릭 계측기 선택하기 {#choosing-a-metric-instrument}

| 요구 사항 | 프리미티브 | 의미론 |
| --- | --- | --- |
| 단조 증가 합계(처리된 요청 수, 전송 바이트, 오류 수) | `Counter` | 비감소 `AtomicF64`(`inc`, `add`); 음수 델타 입력 시 패닉 |
| 상대적 증가 및 감소로 조정되는 값(진행 중인 요청, 활성 연결) | `UpDownCounter` | 양방향 `AtomicF64`(`inc`, `dec`, `add`, `sub`); Prometheus `gauge`로 내보냄 |
| 특정 시점의 순간 측정값(대기열 깊이, 메모리 바이트, 온도) | `Gauge` | 임의 `set` 및 상대적 조정(`inc`, `dec`, `add`, `sub`) |
| 지연 시간, 페이로드 크기 및 분위수 분포 | `Histogram` | 잠금 없는 누적 `HistogramBuckets`(`DEFAULT_BUCKETS`), 총 횟수 및 합계 |
| 지수 가중 이동 평균 및 처리량 비율 | `Ewma` / `TimeDecayingEwma` / `RateMeter` (`core.metrics.ewma`) | Dropwizard 스타일 1/5/15분 부하 및 도착률 추정기 |
| 요청별 분산 스팬 및 W3C Trace Context 전파 | [`core.tracing`](./tracing.md) | 인과 스팬 트리 및 `traceparent` 헤더 주입/추출 |

## 모듈 구조 {#module-layout}

`mount core.metrics.*;`는 `LabelSet`, `LabelValue`, `Counter`, `UpDownCounter`,
`Gauge`, `Histogram`, `HistogramBuckets`, `DEFAULT_BUCKETS`, `Registry`,
`CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`,
`MetricFamily`, `MetricEntry`, `MetricSample`, `MetricKind`, `MetricsExporter`,
`ExportResult`, `encode` 및 `encode_into`를 재내보내기합니다.

| 하위 모듈 | 공개 표면 |
| --- | --- |
| `core.metrics.label` | `LabelSet`, `LabelValue` (`Text`) — 시계열당 삽입 순서가 유지되는 레이블 값 |
| `core.metrics.value` | `AtomicF64` — `AtomicU64` 비트 패턴 기반 잠금 없는 IEEE-754 배정밀도 부동소수점 |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `Histogram`, `HistogramBuckets`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, `HistogramConfig`, `CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | `MetricsExporter` 프로토콜, `ExportResult` |
| `core.metrics.prometheus` | Prometheus 텍스트 노출 형식 0.0.4 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1`, `LOAD_AVG_5`, `LOAD_AVG_15` |

## 계측기 분류 체계 {#instrument-taxonomy}

| 계측기 | 메서드 | 의미론 | Prometheus `# TYPE` | OTel 계측기 |
| --- | --- | --- | --- | --- |
| `Counter` | `new()`, `inc()`, `add(v: Float)`, `value() -> Float` | 단조 증가; `v < 0.0`이면 패닉; `NaN` 및 무한 입력은 조용히 무시 | `counter` | `Counter` |
| `UpDownCounter` | `new()`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | 양방향; `NaN` 및 무한 입력은 조용히 무시 | `gauge` | `UpDownCounter` |
| `Gauge` | `new()`, `set(v: Float)`, `inc()`, `dec()`, `add(v: Float)`, `sub(v: Float)`, `value() -> Float` | 임의 값; `NaN` 및 무한 입력은 조용히 무시 | `gauge` | `ObservableGauge` |
| `Histogram` | `new(buckets)`, `observe(value: Float)`, `snapshot() -> HistogramSnapshot` | 버킷별 누적 `AtomicU64` 횟수, `AtomicU64` 총 횟수, `AtomicF64` 합계 | `histogram` | `Histogram` |

모든 스칼라 계측기(`Counter`, `UpDownCounter`, `Gauge`), `AtomicF64`, `Histogram`,
`MetricFamily`, `Registry` 및 네 가지 등록 핸들 모두는 `Send`와 `Sync`를
구현합니다(또한 스칼라 계측기는 `Default`와 `Debug`를, `Registry`는 `Default`를,
`AtomicF64`와 `Histogram`은 `Debug`를 구현합니다). 모든 스칼라 계측기는
`MemoryOrdering.Relaxed`를 사용해 `AtomicF64`에 값을 저장합니다. 히스토그램
버킷 갱신 역시 관측이 잠금 없이 유지되도록 `MemoryOrdering.Relaxed`를 사용하므로,
동시 스크랩(scrape) 시 버킷, 총 횟수 및 합계 사이에 약간의 읽기 편차가
관측될 수 있습니다. 스칼라 계측기와 달리 `Histogram.observe`는 `NaN`이나 무한
입력을 필터링하지 않습니다.

### `Gauge` 및 `UpDownCounter` 예제 {#gauge-and-updowncounter-example}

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

### `Histogram`, `HistogramBuckets` 및 `HistogramSnapshot` {#histogram-histogrambuckets-and-histogramsnapshot}

| 타입 | API | 비고 |
| --- | --- | --- |
| `HistogramBuckets` | `defaults()`, `custom(bounds: &[Float])`, `linear(start: Float, width: Float, count: Int)`, `exponential(start: Float, factor: Float, count: Int)`, `bounds(&self) -> &List<Float>`, `len(&self) -> Int`, `clone(&self)` | `custom`은 오름차순으로 정렬하고 중복을 제거합니다. `DEFAULT_BUCKETS`는 11개 경계(`0.005`부터 `10.0`)를 가집니다. |
| `Histogram` | `new(buckets: HistogramBuckets)`, `observe(&self, value: Float)`, `snapshot(&self) -> HistogramSnapshot` | `value <= bound`인 모든 버킷과 `count`, `sum`을 증가시킵니다. |
| `HistogramSnapshot` | `bounds(&self) -> &List<Float>`, `counts(&self) -> &List<UInt64>`, `count(&self) -> UInt64`, `sum(&self) -> Float` | 읽기 전용 소유 스냅샷 (`core.metrics.histogram.HistogramSnapshot`). |

| 버킷 레시피 | 가장 적합한 용도 |
| --- | --- |
| `HistogramBuckets.defaults()` | 밀리초에서 초 단위에 걸친 HTTP/RPC 지연 시간 |
| `HistogramBuckets.exponential(start, factor, count)` | 페이로드 크기나 큐 깊이처럼 동적 범위가 넓은 경우 |
| `HistogramBuckets.linear(start, width, count)` | 백분율 비율처럼 균일한 범위 |
| `HistogramBuckets.custom(&bounds)` | P95/P99 경보를 위한 명시적 SLO 임계치 |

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

## 등록, `LabelSet` 및 스냅샷 (`core.metrics.registry`, `core.metrics.label`) {#registration-labelset-and-snapshots-core-metrics-registry-core-metrics-label}

### 등록 및 핸들 {#registration-and-handles}

`registry.counter(CounterConfig)`, `registry.up_down_counter(UpDownCounterConfig)`,
`registry.gauge(GaugeConfig)` 및 `registry.histogram(HistogramConfig)`로 패밀리를
등록합니다. `MetricKind`, 정렬된 `label_names` 순서, 그리고(히스토그램의 경우)
`HistogramBuckets` 경계가 모두 일치할 때 기존 메트릭 이름을 다시 등록하면 기존
패밀리를 반환하며, 종류, 레이블 스키마 또는 버킷 경계 중 하나라도 불일치하면
패닉합니다.

각 등록은 `.with(&[&Text]) -> Shared<Instrument>` 및 `.unlabeled() -> Shared<Instrument>`를
가진 핸들(`CounterHandle`, `UpDownCounterHandle`, `GaugeHandle`, `HistogramHandle`)을
반환합니다. 두 메서드 모두 시계열을 저장하거나 해석하기 전에 전달된 레이블 값 개수가
패밀리에 선언된 `label_names.len()`과 일치하는지 검증합니다(누락되거나 초과된 값이
있으면 패닉 발생). 동일한 레이블 값을 해석하면 동일한 공유 계측기가 반환되므로, 핫 패스에서는
뮤텍스로 보호되는 선형 스캔을 반복하지 않도록 `Shared<Instrument>` 핸들을 캐시하십시오.

### `LabelSet` API (`core.metrics.label`) {#labelset-api-core-metrics-label}

`LabelSet`은 패밀리의 `label_names` 순서와 일치하는 정렬된 `List<LabelValue>` 값을
저장하고 `PartialEq`, `Eq`, `Clone`, `Default` 및 `Debug`를 구현합니다: `LabelSet.new()`,
`LabelSet.from_slice(values: &[&Text])`, `LabelSet.from_list(values: List<LabelValue>)`,
`push(&mut self, value: LabelValue)`, `values(&self) -> &List<LabelValue>`,
`len(&self) -> Int`, `is_empty(&self) -> Bool`, `equals(&self, other: &LabelSet) -> Bool`(순서 구분),
`clone(&self) -> LabelSet`.

`MetricKind`는 `PartialEq`, `Eq`, `Clone`, `Copy`, `Display` 및 `Debug`를 구현합니다.
`HistogramBuckets`는 `PartialEq`, `Eq`, `Clone`, `Default` 및 `Debug`를 구현하며,
`HistogramSnapshot`은 `PartialEq`, `Eq`, `Clone` 및 `Debug`를 구현합니다.

### `Registry.snapshot()` 및 `MetricFamily` {#registry-snapshot-and-metricfamily}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;
public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`MetricFamily`는 `name(&self) -> &Text`, `help(&self) -> &Text`, `kind(&self) -> MetricKind`,
`label_names(&self) -> &List<Text>`, `buckets(&self) -> &HistogramBuckets` 및 `snapshot_entries(&self) -> List<MetricEntry>`를
노출합니다.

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

## Prometheus 텍스트 형식 및 `MetricsExporter` {#prometheus-text-format-and-metricsexporter}

### Prometheus 노출 (`core.metrics.prometheus`) {#prometheus-exposition-core-metrics-prometheus}

`encode(registry: &Registry) -> Text`는 버퍼를 할당하고 등록된 모든 패밀리를
인코딩합니다. `encode_into(registry: &Registry, out: &mut Text)`는 호출자가 제공한
버퍼에 직접 추가합니다. 레이블 값 개수는 조용히 잘리지 않고 패밀리의 `label_names`를
기준으로 검증됩니다. 도움말 문자열은 `\`와 `\n`을 이스케이프하며, 레이블 값은
`\`, `\n` 및 `"`를 이스케이프합니다. UTF-8 문자는 그대로 통과합니다. 히스토그램은
누적 `<name>_bucket{...,le="..."}` 줄, `+Inf` 버킷, `<name>_sum` 및 `<name>_count`를
방출합니다.

### 사용자 지정 익스포터 (`core.metrics.exporter`) {#custom-exporters-core-metrics-exporter}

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

`ExportResult`는 `Success`와 `Failure(Text)` 두 가지 배리언트를 가지며 `PartialEq`, `Eq`, `Clone`, `Display` 및 `Debug`를 구현합니다.

## 잠금 없는 `AtomicF64` (`core.metrics.value`) {#lock-free-atomicf64-core-metrics-value}

`AtomicF64`는 IEEE-754 `Float`를 `AtomicU64` 내부에 `UInt64` 비트 패턴으로 저장하여
모든 타겟에서 잠금 없는 원자적 부동소수점 연산을 제공합니다:

| 메서드 | 시그니처 | 동작 |
| --- | --- | --- |
| `new` | `fn(v: Float) -> AtomicF64` | 초기 부동소수점 비트 패턴을 인코딩합니다. |
| `load` | `fn(&self, ord: MemoryOrdering) -> Float` | `Float`로 디코딩된 원자적 비트 로드입니다. |
| `store` | `fn(&self, v: Float, ord: MemoryOrdering)` | 대기 없는(wait-free) 원자적 비트 저장입니다. |
| `fetch_add` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | CAS 재시도 루프이며 이전 `Float`를 반환합니다. |
| `fetch_sub` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | `fetch_add(-v, ord)`와 동일합니다. |

```verum
mount core.metrics.value.AtomicF64;
mount core.sync.atomic.MemoryOrdering;

let total = AtomicF64.new(10.0);
let prev = total.fetch_add(2.5, MemoryOrdering.Relaxed);
assert_eq(prev, 10.0);
assert_eq(total.load(MemoryOrdering.Relaxed), 12.5);
```

## 평활화 비율 추정기 (`core.metrics.ewma`) {#smoothed-rate-estimators-core-metrics-ewma}

최근 가중 평균 및 이벤트 비율을 위한 세 가지 상수 메모리 추정기입니다:

| 내보내기 | API | 의미론 |
| --- | --- | --- |
| `LOAD_AVG_1` / `LOAD_AVG_5` / `LOAD_AVG_15` | `0.9200`, `0.9835`, `0.9945` | 5초 샘플링 주기에 대한 Unix 1분, 5분 및 15분 감쇠 상수 |
| `Ewma` | `new(alpha: Float)`, `one_minute()`, `five_minute()`, `fifteen_minute()`, `update(&mut self, x: Float)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | 고정 $\alpha$ 평활화: $S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$. $\alpha \le 0$은 `0.001`로, $\alpha > 1$은 `1.0`으로 클램핑합니다. 첫 번째 `update`는 혼합 없이 직접 시드합니다. |
| `TimeDecayingEwma` | `new(tau: Duration)`, `one_minute()`, `update(&mut self, x: Float, now: Instant)`, `value(&self) -> Float`, `is_seeded(&self) -> Bool`, `reset(&mut self)` | 실제 시간 감쇠: $\text{decay} = e^{-\Delta t / \tau}$, $S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$. 내부적으로 범위 축소 및 5차 테일러 다항식을 통해 $e^{-x}$를 계산합니다($[0, 20]$에서 ~1e-6 정확도). |
| `RateMeter` | `new()`, `mark(&mut self, n: UInt64)`, `one_minute_rate(&self) -> Float`, `five_minute_rate(&self) -> Float`, `fifteen_minute_rate(&self) -> Float`, `count(&self) -> UInt64` | 5초 틱 주기로 1분, 5분 및 15분 윈도우에 걸친 Dropwizard 스타일 초당 이벤트 수입니다. `count()`는 즉시 갱신되며, 비율 접근자는 첫 번째 5초 틱이 경과할 때까지 `0.0`을 반환합니다. |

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

## 성능 및 레이블 카디널리티 제어 {#performance-and-label-cardinality-control}

| 연산 | 비용 프로필 | 동시성 동작 |
| --- | --- | --- |
| `Counter.inc()` / `add(v)` | 단일 `AtomicF64` CAS 루프 (`MemoryOrdering.Relaxed`) | 잠금 없음; 동시 쓰기 시에만 재시도 |
| `Gauge.set(v)` | 단일 `AtomicU64` 저장 (`MemoryOrdering.Relaxed`) | 대기 없음(wait-free) |
| `Histogram.observe(v)` | 버킷 경계 선형 스캔 + 버킷별 `AtomicU64` + count/sum 원자적 연산 | 잠금 없음; 관측 시 뮤텍스 미사용 |
| `family.with(&labels)` | 시계열에 대한 `O(entries)` 선형 스캔 | 패밀리 `Mutex` 획득 |
| `encode(&registry)` | 패밀리 전체의 총 시계열 수에 비례 | 포맷팅 전에 패밀리 목록과 시계열 스냅샷 생성 |

각 `MetricFamily`는 저장되는 시계열의 상한을 `MAX_LABEL_CARDINALITY_PER_FAMILY`(`4096`개의
고유 레이블 집합)로 제한합니다. 한도에 도달하면 기존 시계열은 활성 상태로 유지되며,
새로운 레이블 집합을 해석하면 해당 핸들에만 로컬로 증분이 유지되고 스냅샷과
내보내기에서는 제외되는 연결되지 않은 `Shared<Instrument>`가 반환되므로, 요청
경로에서 패닉하지 않고도 피어가 제어하는 레이블로 인한 무한 메모리 증가를 방지합니다.

## 상태 {#status}

| 하위 모듈 | 상태 | 적합성 스위트 |
| --- | --- | --- |
| `core.metrics.ewma` | **stable** | [core-tests/metrics/ewma](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/ewma) |
| `core.metrics.instrument` | **partial** | [core-tests/metrics/instrument](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/instrument) |
| `core.metrics.prometheus` | **partial** | [core-tests/metrics/prometheus](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/prometheus) |
| `core.metrics.histogram` | **partial** | [core-tests/metrics/histogram](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/histogram) |
| `core.metrics.value` | **partial** | [core-tests/metrics/value](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/value) |
| `core.metrics.label` | **partial** | [core-tests/metrics/label](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/label) |
| `core.metrics.exporter` | **partial** | [core-tests/metrics/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/exporter) |
| `core.metrics.registry` | **partial** | [core-tests/metrics/registry](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/registry) |

## 참고 항목 {#see-also}

- [`core.tracing`](./tracing.md) — 분산 추적 스팬; 집계 메트릭을 보완합니다.
- [`core.sync`](./sync.md) — 원자적 고속 경로를 뒷받침하는 `AtomicU64`, `Mutex` 및 `MemoryOrdering`.
- [`core.time`](./time.md) — 익스포터 `shutdown(timeout)` 및 `core.metrics.ewma`에서 사용하는 `Duration` 및 `Instant`.
