---
sidebar_position: 10
title: "백프레셔 및 부하 차단"
description: "3계층 백프레셔(poll_ready / 유계 채널 / 흐름 제어). ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer(Vegas), CoDelLayer(체류 시간 수락 제어), 테넌트 인식 WFQ."
locale: "ko"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "ed5dcd6d83f60e56"
slug: "/ko/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` {#core-net-weft-backpressure}

숨길 수 없으며 모두 타입이 지정되고 명시적인 3계층 백프레셔(backpressure)입니다.

소스 파일:

- `core/net/weft/backpressure.vr` — 고정 제한 계층 및
  CoDel 체류 시간(sojourn-time) 수락 제어.
- `core/net/weft/adaptive.vr` — Vegas 적응형
  동시성 제어.

## 3축 모델 {#three-axis-model}

| 축 | 위치 | 메커니즘 |
|---|---|---|
| 1. `Service.poll_ready` | 서비스 프로토콜 수준 | `Pending`(용량 대기) 또는 `Err(Overloaded)`(거부)를 반환합니다. |
| 2. 유계 너서리(nursery) 채널 | 태스크 간 통신 | 다운스트림 큐가 가득 차면 생산자(producer)가 블록됩니다. |
| 3. 전송 계층 흐름 제어 | 와이어 수준 | HTTP/2 `WINDOW_UPDATE`, HTTP/3 스트림 크레딧, TCP 수신 윈도우. |

숨겨진 큐(무계(unbounded) `mpsc`, 즉시 스폰 후 방치)는 구조적으로
도입이 **불가능**합니다 — Verum에서는 유계(bounded) 채널이 기본값이며
무계 변형은 공개 표준 라이브러리에 존재하지 않습니다.

## 계층 1: `ConcurrencyLimitLayer` {#layer-1-concurrencylimitlayer}

가용 요청 수를 고정된 정수로 제한합니다.

```verum
// 저장된 상한값이 아니라 활성 세마포어(live semaphore)입니다: 계층이
// 퍼밋(permits)을 보유하므로 실행 중(in-flight) 요청 수는 세마포어의 값과
// 일치하며, 별도로 동기화를 맞출 필요가 없습니다.
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> };

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

동작 방식:

- 현재 가용 개수를 추적합니다.
- 상한에 도달하면 `poll_ready`가 `Pending`을 반환합니다.
- `call`은 전달 전에 증가시키고 완료 후에 감소시킵니다.

사용 사례: 알려진 동시성 제한이 있는 다운스트림 서비스(예: 작은 연결 풀을 가진 데이터베이스)를 보호합니다.

## 계층 1: `RateLimitLayer` {#layer-1-ratelimitlayer}

토큰 버킷(token-bucket) 속도 제한기입니다.

```verum
// `RateConfig`는 없습니다. 두 숫자는 생성자 인자이며 계층이
// 유지하는 것은 실행 중인 버킷입니다.
public type RateLimitLayer is { state: Shared<TokenBucket> };

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
}
```

동작 방식:

- 초당 `rps` 속도로 토큰을 보충합니다.
- 버킷의 상한을 `burst`로 제한합니다.
- 토큰이 가용해질 때까지 `poll_ready`가 `Pending`을 반환합니다.
- `call`은 토큰 하나를 소비합니다.

`Pending` 의미론은 백프레셔를 인식하는 클라이언트(또는 업스트림 계층)가 이 제한을
거부가 아니라 큐 대기로 보게 됨을 뜻합니다. 대신 거부하도록 하려면 내부 서비스를
`LoadShedLayer`로 감싸십시오.

## 계층 1: `LoadShedLayer` {#layer-1-loadshedlayer}

내부 서비스의 `Pending`을 즉각적인 `Err(Overloaded)`로 변환합니다.

```verum
// 제네릭이 아니며 내부 서비스를 감싸지도 않습니다 — 스택이 참조하는
// 단순 정책 값으로, 부하를 차단할 때 알릴 Retry-After 값을
// 함께 전달합니다.
public type LoadShedLayer is { retry_after_seconds: Int };

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // 1초
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

내부 서비스의 `poll_ready == Pending`은 즉시 `call(req) -> Err(Overloaded)`로
변환됩니다. 프레임워크의 응답은 `retry_after_seconds`를 `Retry-After` 헤더로
담은 503 Service Unavailable입니다.

사용 사례: 무한정 대기열에 쌓는 것보다 빠른 실패(fast-fail)를 선호하는 엣지 서버.
클라이언트는 권장된 지연 시간 이후에 재시도하여, 서버가 깊은 큐를 유지하지 않도록 해방시킵니다.

## 계층 1: `AdaptiveConcurrencyLayer` (Vegas) {#layer-1-adaptiveconcurrencylayer-vegas}

Netflix 동시성 제한 알고리즘(Vegas)을 이식한 구현입니다.

```verum
public type AdaptiveConcurrencyLayer is { /* 불투명 타입 */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas() -> AdaptiveConcurrencyLayer;
}
```

동작 방식:

- 최소 RTT(`alpha`)와 현재 RTT를 지속적으로 측정합니다.
- 현재 RTT가 `alpha` 대비 상승하고 있다면 — 다운스트림에서 큐가 쌓이고 있음을 시사하므로 — 동시성 제한을 축소합니다.
- 현재 RTT가 `alpha` 이하라면 — 용량이 병목이 아니므로 — 제한을 확장합니다.
- 제한은 감쇠된(damped) 단계 크기로 상한까지 증가하고 하한까지 감소합니다.

자체 튜닝: 수동으로 `max`를 튜닝할 필요가 없습니다. 과부하 상태에서 큐잉보다 거부가
선호되는 엣지 사용 사례에는 `LoadShedLayer`와 함께 조합하십시오.

## 계층 1: `CoDelLayer` — 체류 시간 수락 제어 {#layer-1-codellayer-sojourn-time-admission}

애플리케이션 계층 FQ-CoDel입니다.

```verum
// `CoDelConfig`나 `min_concurrency` 하한은 없습니다. 두 개의 튜닝 가능한
// 파라미터가 실행 상태 옆에 계층 필드로 직접 배치됩니다.
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // 목표 5 ms, 간격 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
}
```

동작 방식:

- 요청별 체류 시간(sojourn time)을 계산하기 위해 리스너가 찍은 `x-weft-submitted-at` 헤더를 읽습니다.
- p95 체류 시간을 추적합니다.
- p95가 연속 `interval_ms`초 동안 `target_ms`를 초과하면 내부 동시성 제한을 25 % 축소합니다.
- `interval_ms` 동안 그 이하로 유지되면 내부가 허용하는 상한까지 25 % 확장합니다.

사용 사례: 커널 수준 큐 관리와 독립적으로 애플리케이션 계층의 버퍼블로트(bufferbloat)로부터
애플리케이션을 보호합니다.

## 테넌트 가중 수락 제어 {#tenant-weighted-admission}

`WfqLayer.with_quantum_us(quantum)`은 수락 제어기(admission controller)를 생성합니다.
`WfqLayer.new()`의 기본 퀀텀(quantum)은 1,000마이크로초입니다.
`register_tenant(name, weight)`로 양수 가중치를 등록하십시오. 가중치를 갱신해도
해당 테넌트의 누적 크레딧은 보존됩니다.

각 `admit(tenant, cost_us)` 호출은 해당 테넌트의 크레딧에 `quantum × weight`를 더합니다.
잔액이 양수 비용을 감당할 수 있으면 제어기가 비용을 차감하고 요청을 수락합니다.
그렇지 않으면 다음 시도를 위해 크레딧을 유지합니다. 양수가 아닌 비용은 거부됩니다.
등록되지 않은 테넌트는 기본값이 등록된 경우 `_default` 잔액을 공유합니다.
기본값이 없으면 양수 비용을 가진 미등록 테넌트의 요청은 수락됩니다.

핸들러는 `x-weft-tenant`와 `x-weft-cost-us`를 읽습니다. 테넌트가 누락되면
`_default`가 선택됩니다. 비용이 누락되었거나 파싱할 수 없으면 설정된 퀀텀이 선택됩니다.
거부 시 호출자에게 `WeftError.Overloaded`가 반환됩니다.

## 핸들러 이벤트 루프용 `select biased` {#select-biased-for-handler-event-loop}

연결 이벤트 루프를 작성하는 핸들러 작성자를 위한 구문입니다:

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    req = low_priority_queue.recv().await => {
        if admission_limit.try_acquire() {
            handle(req).await
        } else {
            respond(503, "Retry-After: 5")
        }
    },
    _ = timeout(100.millis()).await => continue,
}
```

`select biased`는 선언 순서대로 분기(arm)를 검사합니다. `biased`가 없으면
런타임은 기아(starvation)를 방지하기 위해 분기 순서를 무작위화합니다. 명시적인 우선순위 지정에는
`biased`를, 공정성에는 일반 `select`를 사용하십시오.

## 조합 순서 {#composition-order}

전형적인 엣지 서버 백프레셔 스택:

```verum
let svc = ServiceBuilder.new(handler)
    .layer(WfqLayer.new())                       // 또는 .with_quantum_us(n)
    .layer(CoDelLayer.new())                     // 5 ms 목표, 100 ms 간격
    .layer(AdaptiveConcurrencyLayer.vegas(16, 4, 256))   // 초기/최소/최대
    .layer(LoadShedLayer.default())              // Pending을 Err로 변환
    .build();
```

외부에서 내부 순서:

1. WFQ는 테넌트 간 스케줄링을 수행합니다 — 공정성 관문(fairness gate).
2. CoDel은 버퍼블로트 발생 시 내부 동시성을 축소합니다 — 건전성 관문(health gate).
3. Vegas는 동시성 제한을 적응적으로 조정합니다 — 용량 관문(capacity gate).
4. LoadShed는 남은 모든 `Pending`을 503으로 변환합니다 — 빠른 실패 관문(fast-fail gate).

## 부하 차단 정책 {#load-shedding-policy}

`poll_ready() == Err(Overloaded)`일 때 프레임워크의 응답은 다음과 같습니다:

- HTTP/1.1 / HTTP/2 / HTTP/3: `Retry-After` 헤더(초 단위)를 포함한 `503 Service Unavailable`.
- WebSocket: 코드 1013(Try Again Later)을 포함한 `Close` 프레임.
- Connect / gRPC: `RESOURCE_EXHAUSTED` 상태 및 이에 상응하는 재시도 힌트.

retry-after 값은 실패한 계층의 힌트에서 가져오거나 계층별 기본 상수를 사용합니다.

## 상태 {#status}

- **구현**: ConcurrencyLimit, RateLimit, LoadShed, Vegas 적응형, CoDel, WFQ가
  구현되어 있으며, 교차 테넌트(cross-tenant) SLA 우선순위 지정은 아직 구현되지 않았습니다.
- **적합성**: `backpressure_basic`, `adaptive_basic`,
  `codel_wfq_admission`, `slow_loris_pool_exhaustion` 테스트가 통과하고 있습니다.

## 관련 문서 {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [연결 — HTTP/1.1 파이프라인](./connection)
- [오류 모델](./error)
