---
title: "core.metrics — Prometheus 및 OTel 호환 계측"
description: "잠금 없는(lock-free) Counter / UpDownCounter / Gauge / Histogram 프리미티브, 제한된 카디널리티 레지스트리, Prometheus 텍스트 형식(0.0.4) 인코더, 플러그형 익스포터 프로토콜, Dropwizard 스타일 EWMA 미터."
status: regression-only
locale: "ko"
canonicalId: "stdlib/metrics"
canonicalSha256: "4e6fbc4e795daab6"
slug: "/ko/docs/stdlib/metrics"
---

# `core.metrics` — 메트릭 레지스트리 {#core-metrics-metrics-registry}

레지스트리는 카운터, 게이지, 히스토그램을 메트릭 이름과 레이블 값별로 그룹화합니다. Prometheus 인코더는 관측값을 텍스트 버퍼에 기록합니다. 스칼라 계측기는 원자적(atomic) 연산을 사용합니다. 히스토그램 관측은 일치하는 각 누적 버킷, 합계 및 총 횟수를 갱신합니다.

## 모듈 구성 {#module-layout}

| 하위 모듈 | 용도 |
|-----------|---------|
| `core.metrics` (mod) | 주요 공개 인터페이스의 평면 재내보내기(flat re-exports) |
| `core.metrics.label` | `LabelSet`, `LabelValue` — 패밀리 레이블로 키가 지정된 순서 있는 목록 |
| `core.metrics.value` | `AtomicF64` — `AtomicU64` 비트 패턴을 통한 IEEE-754 배정밀도 부동소수점 |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `*Config`, `*Handle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | `MetricsExporter` 프로토콜, `ExportResult` |
| `core.metrics.prometheus` | 텍스트 형식 0.0.4 인코더 (`encode`, `encode_into`) |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1/5/15` — 평활화된 비율 추정기 |

## 계측기 분류 {#instrument-taxonomy}

| 계측기 | 의미론 | Prometheus `# TYPE` | OTel 계측기 |
|------------|-----------|---------------------|-----------------|
| `Counter` | 단조 증가; `inc()`, `add(v)` (`v < 0.0`이면 패닉; `NaN`/무한대 무시), `value()` | `counter` | `Counter` |
| `UpDownCounter` | 양방향; `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (`NaN`/무한대 무시) | `gauge` | `UpDownCounter` |
| `Gauge` | 임의 값 `set(v)`, `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()` (`NaN`/무한대 무시) | `gauge` | `ObservableGauge` |
| `Histogram` | 고정 누적 버킷 경계 + 합계 + 횟수; `observe(v)`, `snapshot()` | `histogram` | `Histogram` |

모든 스칼라 계측기는 `AtomicF64`(비트 패턴이 IEEE-754 배정밀도 부동소수점을 나타내는 `AtomicU64`를 감싼 타입)로 뒷받침됩니다. 히스토그램 버킷 카운트는 버킷별 `AtomicU64`를 사용하며, 합계는 `AtomicF64`, 총 횟수는 `AtomicU64`입니다. 모든 원자적 연산은 `MemoryOrdering.Relaxed`를 사용합니다 — 스크랩(scrape) 의미론상 약간의 읽기 편차(read skew)를 허용합니다.

## 등록 {#registration}

각 메트릭 패밀리를 등록하려면 구성 레코드(`CounterConfig`, `UpDownCounterConfig`, `GaugeConfig`, 또는 `HistogramConfig`)를 사용하십시오. `labels`는 순서대로 레이블 이름을 지정합니다. 동일한 `MetricKind`로 기존 이름을 다시 등록하면 기존 패밀리를 반환하며, 다른 종류로 다시 등록하면 패닉이 발생합니다. 동일한 순서의 레이블 값과 함께 `with`를 호출하거나, 레이블이 없는 패밀리에는 `unlabeled()`를 호출하십시오. 반환된 `Shared<Instrument>`는 공유 계측기에 대한 참조를 소유하며, `get()`을 호출하여 값을 기록할 수 있습니다.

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

생성되는 텍스트는 다음과 같습니다.

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

동일한 패밀리와 레이블 값을 다시 해석(resolve)하면 동일한 계측기를 반환합니다. 해석된 핸들을 보관해 두면 매 관측마다 패밀리의 항목을 스캔하는 것을 피할 수 있습니다.

`LabelSet`은 `LabelSet.new()`, `LabelSet.from_slice(&[&Text])`, `LabelSet.from_list(List<LabelValue>)`, `push`, `values`, `len`, `is_empty`, `equals`, `clone`도 제공합니다.

## 히스토그램 버킷 {#histogram-buckets}

```text
HistogramBuckets.defaults() -> HistogramBuckets                   // 5 ms부터 10 s까지의 11개 상한
HistogramBuckets.custom(bounds: &[Float]) -> HistogramBuckets     // 생성 시 정렬 및 중복 제거됨
HistogramBuckets.linear(start: Float, width: Float, count: Int) -> HistogramBuckets
HistogramBuckets.exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets
HistogramBuckets.bounds(&self) -> &List<Float>
HistogramBuckets.len(&self) -> Int
HistogramBuckets.clone(&self) -> HistogramBuckets
```

기본 세트(`DEFAULT_BUCKETS`)는 Prometheus `client_golang`의 기본값인 `[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`입니다. 각 유한 버킷은 해당 상한 이하인 모든 관측값을 포함합니다. `+Inf` 버킷은 총 관측 횟수를 포함합니다.

| 버킷 생성 방식 | 사용 시점 |
|---------------|-------------|
| `defaults()` | HTTP/RPC 지연 시간 등 수 밀리초에서 수 초에 걸치는 모든 현상 |
| `exponential(start, factor, count)` | 넓은 동적 범위 (큐 깊이, 파일 크기) |
| `linear(start, width, count)` | 좁고 균일한 범위 (오류율 버킷 0–100%) |
| `custom(&bounds)` | SLO 버킷 정렬 (P95/P99 대시보드용 0.2 / 0.5 / 1.0 / …) |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()`은 `List<Shared<MetricFamily>>`를 반환합니다. 각 패밀리에 대해 `family.get().snapshot_entries()`는 시계열을 읽어 소유된 `List<MetricEntry>`를 반환합니다. 각 항목은 순서가 유지된 레이블 값과 해당 읽기 시점에 측정된 관측값을 유지합니다. 이후의 기록은 해당 항목의 값을 변경하지 않습니다. 각 히스토그램 카운터는 개별적으로 읽히므로 동시 관측이 스크랩과 겹칠 수 있습니다.

## Prometheus 텍스트 형식 {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode`는 전체 텍스트를 반환합니다. `encode_into`는 제공된 버퍼에 내용을 추가합니다. 인코더는 등록된 각 이름을 그대로 사용합니다. 도움말 텍스트의 백슬래시와 줄 바꿈을 이스케이프하며, 레이블 값의 따옴표도 이스케이프합니다. UTF-8 문자는 보존됩니다.

히스토그램은 모든 상한에 대한 누적 `_bucket` 줄, `+Inf` 버킷, `_sum`, `_count`를 출력합니다. 양방향 카운터(`UpDownCounter`)는 Prometheus `gauge` 타입을 사용합니다.

## 익스포터 프로토콜 {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

`core.metrics.prometheus` 모듈은 텍스트 인코딩을 제공합니다. 서빙 애플리케이션은 해당 텍스트를 HTTP 응답에 담을 수 있습니다. 다른 익스포터들은 각자의 전송 계층에 맞게 이 프로토콜을 구현할 수 있습니다.

## `core.metrics.ewma` — 평활화된 비율 추정기 {#core-metrics-ewma-smoothed-rate-estimators}

전체 히스토그램 대신 상수 메모리가 필요한 "최근 가중(recent-heavy)" 수치를 위한 세 가지 계층형 프리미티브입니다. Unix 부하 평균(load average), TCP SRTT 추정기(RFC 6298 α = 0.125), 로드 밸런서 응답 시간 추적, 스토리지 쓰기 증폭 모니터 등에 사용됩니다.

### 고정 α `Ewma` {#fixed-α-ewma}

$$S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // RFC 6298에 따른 TCP SRTT
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

`Ewma.new(alpha)`는 `alpha <= 0.0`을 `0.001`로, `alpha > 1.0`을 `1.0`으로 제한(clamp)합니다. 사전 설정은 `LOAD_AVG_1` (`0.9200`), `LOAD_AVG_5` (`0.9835`), `LOAD_AVG_15` (`0.9945`)를 사용하는 Unix `uptime` 부하 평균과 일치하며 `Ewma.one_minute()`, `Ewma.five_minute()`, `Ewma.fifteen_minute()`로 제공됩니다. 첫 번째 `update`는 혼합 없이 초기 시드(seed)로 설정되며, `is_seeded()`와 `reset()`으로 시드 상태를 확인하고 초기화할 수 있습니다.

### `TimeDecayingEwma` (Dropwizard 스타일) {#timedecayingewma-dropwizard-style}

불균일한 간격으로 도착하는 관측값의 경우, 감쇠 인자는 `update(x, now)`에 전달된 `Instant` 타임스탬프 사이의 실제 경과 시간을 반영합니다.

$$\text{decay} = e^{-\Delta t / \tau}, \quad S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$$

`TimeDecayingEwma.new(tau: Duration)` 또는 `TimeDecayingEwma.one_minute()`로 생성합니다. 이 모듈은 외부 수학 내장 함수(intrinsic)에 의존하지 않고 범위 축소(range reduction)와 5차 테일러 다항식을 사용하여 내부적으로 `exp(-x)`를 계산합니다($x \in [0, 20]$ 범위에서 약 ~1e-6 정확도).

### `RateMeter` — Dropwizard 1/5/15분 비율 {#ratemeter-dropwizard-1-5-15-minute-rate}

```verum
mount core.metrics.ewma.{RateMeter};

let mut meter = RateMeter.new();
meter.mark(1_u64);
let one_min: Float = meter.one_minute_rate();
let five_min: Float = meter.five_minute_rate();
let fifteen_min: Float = meter.fifteen_minute_rate();
let total: UInt64 = meter.count();
```

`RateMeter`는 기본 5초 틱(tick) 주기로 1분, 5분, 15분 윈도우에 걸친 초당 이벤트 수를 추적합니다. `mark(n)`은 `count()`를 즉시 갱신하고 틱 주기가 경과하면 윈도우 틱을 트리거합니다. 첫 번째 틱이 완료되기 전에는 세 가지 비율 접근자가 모두 `0.0`을 반환합니다.

## 성능 참고 사항 {#performance-notes}

| 연산 | 비용 프로필 | 동시성 동작 |
|-----------|--------------|----------------------|
| `Counter.inc()` / `add(v)` | 단일 `AtomicF64` CAS 루프 (`MemoryOrdering.Relaxed`) | 잠금 없음(lock-free); 동시 갱신 시에만 재시도 |
| `Gauge.set(v)` | 단일 `AtomicU64` 저장 (`MemoryOrdering.Relaxed`) | 대기 없음(wait-free) |
| `Histogram.observe(v)` | 버킷 경계 선형 스캔 + 일치 버킷별 `AtomicU64` add + 횟수 및 합계 원자적 연산 | 잠금 없음(lock-free); 관측 경로에 뮤텍스 없음 |
| `family.with(&labels)` | 시계열에 대한 `O(entries)` 선형 스캔 | 패밀리의 `Mutex` 획득 |
| `encode(&registry)` | 총 `(family × label-set)` 항목 수에 비례 | 포맷팅 전 패밀리 목록 및 시계열 항목 스냅샷 생성 |

레이블 조회에서의 의도적인 선형 스캔은 일반적인 저카디널리티 메트릭 패밀리(수십 개 수준의 레이블 세트)에서 해싱 오버헤드를 피하기 위한 것입니다. 핫 패스(hot path)에서는 매 이벤트마다 `with`를 호출하는 대신 해석된 `Shared<Instrument>` 핸들을 캐싱하고, 레이블 카디널리티를 제한된 수준으로 유지하십시오.

## 레이블 카디널리티 제어 {#label-cardinality-control}

각 패밀리는 `MAX_LABEL_CARDINALITY_PER_FAMILY`(고유 레이블 세트 4096개)를 강제합니다. 테이블이 가득 차도 기존 시계열은 계속 사용할 수 있습니다. 새로운 레이블 세트를 해석하면 연결되지 않은(unlinked) 계측기가 반환되며, 이 계측기의 값은 핸들 내부에만 유지되고 내보내기(export)에서는 생략됩니다. 시계열이 계속 노출되어야 하는 경우에는 항상 값의 집합이 제한된 레이블을 선택하십시오.

## 관련 항목 {#see-also}

- [`stdlib/tracing`](/ko/docs/stdlib/tracing) — 분산 추적 스팬; 메트릭과 상호 보완적(이벤트별 vs 집계별).
- [`stdlib/sync`](/ko/docs/stdlib/sync) — 원자적 고속 경로에서 사용되는 `AtomicU64` 및 `MemoryOrdering`.
- [`stdlib/time`](/ko/docs/stdlib/time) — 익스포터 `shutdown(timeout)` 및 `core.metrics.ewma`에서 사용되는 `Duration` 및 `Instant`.
