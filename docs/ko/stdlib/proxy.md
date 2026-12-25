---
title: "core.net.proxy — L7 리버스 프록시 툴킷"
description: "업스트림 연결 풀, 능동 헬스 체크, 로드 밸런서(라운드 로빈, 랜덤, 가중 최소 연결), Hystrix 스타일 서킷 브레이커, 예산 기반 재시도 계층, 토큰/리키/슬라이딩 윈도우 속도 제한기. API 게이트웨이와 서비스 메시 데이터 플레인을 위한 구성 요소."
status: partial
locale: "ko"
canonicalId: "stdlib/proxy"
canonicalSha256: "122d11e494cfe518"
slug: "/ko/docs/stdlib/proxy"
---

# `core.net.proxy` — 리버스 프록시 툴킷 {#core-net-proxy-reverse-proxy-toolkit}

`core.net.proxy`는 Verum 리버스 프록시 스택에서 *합성 가능한 미들웨어*를
담당하는 절반입니다. `core.net.weft`가 완전한 서버 측 프레임워크(라우팅,
미들웨어 파이프라인, 요청/응답 타입, 아레나 관리)를 제공하는 반면,
`core.net.proxy`는 모든 프로덕션 프록시에 등장하는 개별 복원력(resilience)
프리미티브인 업스트림 풀, 헬스 체크, 로드 밸런서, 서킷 브레이커, 재시도
계층, 속도 제한기를 제공합니다.

각 모듈은 단독으로도 사용할 수 있어 서킷 브레이커로 데이터베이스 드라이버를
감싸거나 속도 제한기의 키로 인증된 사용자를 지정할 수 있지만, 동시에
공유 `Layer` / `Handler` 프로토콜을 통해 Weft 미들웨어 파이프라인 내부에서도
깔끔하게 합성됩니다.

## 설계 근거 {#design-rationale}

6개의 구성 요소로 나눈 구조(속도 제한, 재시도, 타임아웃, 업스트림 풀,
헬스 체크, 서킷 브레이커)는 모든 프로덕션 L7 프록시가 결국 도달하는
수렴 형태입니다. Envoy, HAProxy, Pingora 모두 이름은 다르지만 동일한 세트를
노출합니다. 이 어휘(상태, 임계값, 예산)를 공유함으로써 Verum 프록시
컴포넌트는 운영 수준에서 드롭인 호환성을 갖습니다. Envoy 런북을 읽을 줄
아는 운영자라면 개념을 새로 배우지 않고도 Verum 스택을 다룰 수 있습니다.

## 모듈 구성 {#module-layout}

| 하위 모듈 | 용도 |
|-----------|---------|
| `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — 오리진별 TCP 재사용 |
| `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthProbe`, `ActiveHealthChecker` — 프로브 결과 및 상태 전이 |
| `core.net.proxy.loadbalancer` | `LoadBalancer` (RoundRobin / Random / WeightedLeastConn), `UpstreamEntry` |
| `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer` — Hystrix 스타일 3상태 FSM |
| `core.net.proxy.retry` | `RetryLayer`, `RetryBudget` — 전역 예산을 갖춘 지수 백오프 |
| `core.net.proxy.rate_limit` | `RateLimiter` 프로토콜 + `TokenBucket` / `LeakyBucket` / `SlidingWindow` |

## `Upstream`과 풀 {#upstream-pool}

`Upstream`은 스킴, 호스트, 포트로 오리진을 식별합니다. 레이블과 가중치는
연결 풀 키를 변경하지 않고도 달라질 수 있습니다. `UpstreamPool.acquire`는
TCP 스트림을 새로 열거나 해당 오리진의 사용 가능한 유휴 스트림을 대여합니다.
반환된 `ConnectionLease`는 해제될 때까지 스트림을 배타적으로 소유합니다.

```verum
mount core.net.http.HttpPoolConfig;
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

let origin = Upstream.new("http", "127.0.0.1", 8080);
let pool = UpstreamPool.new(HttpPoolConfig.new().with_max_idle(20).with_max_per_host(4));
```

### 스트림 반환 {#releasing-a-stream}

리스(lease)를 드롭하면 해당 스트림을 다시 사용할 수 있게 됩니다. 애플리케이션
또는 프로토콜 오류가 발생한 후에는 `lease.close()`를 호출하여 스트림을
폐기하십시오. `lease.stream_mut()`는 리스가 살아 있는 동안 TCP 스트림을
가변 대여합니다. 오리진이 암호화된 연결을 요구하는 경우에는 TLS를 별도로
적용하십시오.

기본 풀은 모든 오리진에 걸쳐 최대 100개, 오리진당 최대 10개의 유휴
스트림을 유지합니다. 용량이 0이면 보관이 비활성화됩니다. 한 오리진이 가득
차면 풀은 해당 오리진에서 가장 오래된 유휴 스트림을 교체합니다. 전체 상한이
가득 찬 상태에서 상한 미만인 오리진으로 스트림이 반환되면 들어오는 스트림을
닫습니다. `idle_count(&origin)`은 저장된 항목 수를 보고합니다. 체크아웃 시
유휴 경과 시간이 `idle_timeout_ms`에 도달했거나 열린 이후 경과 시간이
설정된 최대 수명에 도달한 항목은 폐기됩니다. 두 경과 시간 모두 단조 시간(monotonic
time)을 사용합니다. 기본 유휴 타임아웃은 90초이며, 최대 수명이 0이면 수명
제한이 없습니다.

## 헬스 체크 {#health-checks}

`ActiveHealthChecker`는 `Upstream` 및 공유 `ProxyHealthStatus`를
`HealthCheck` 정책과 짝짓습니다. 전송 계층은 비동기
`HealthProbe.probe(&self, upstream, path, timeout_ms)`를 구현하여
`Result<Bool, HealthCheckError>`를 반환합니다. 성공한 프로브는 `Ok(true)`,
실패한 응답은 `Ok(false)`, 전송 실패는 `Err`를 반환합니다.

`tick`은 시도 횟수를 집계하고 응답을 기록하며, 전송 오류는 호출자에게 그대로
반환합니다. 주기적 `run` 루프는 그러한 각 오류를 1회의 프로브 실패로
기록하고 설정된 간격 이후 계속 진행합니다.
`HealthCheck.active(period_ms, path)`는 1,000 ms 타임아웃을 사용하며,
연속 3회 실패 시 업스트림을 비정상(unhealthy)으로 표시하고 연속 2회
성공 시 복구합니다. `stop()`은 루프 종료를 요청합니다. 비활성화 정책과
수동(passive) 정책은 `run`에서 즉시 반환됩니다.

## 로드 밸런서 {#load-balancers}

```verum
public type LoadBalancer is
    | RoundRobin
    | Random
    | WeightedLeastConn;

public type UpstreamEntry is {
    upstream: Upstream,
    health: ProxyHealthStatus,
    in_flight: Shared<AtomicInt>,
};
```

| 정책 | 사용 시점 |
|--------|-------------|
| `RoundRobin` | 균일한 부하, 동질적인 업스트림 — 가장 단순한 옵션 |
| `Random` | 편향된 부하; 조율 비용과 "next" 카운터에서의 thundering-herd 방지 |
| `WeightedLeastConn` | 혼합된 용량; `argmin(in_flight / weight)` 선택 — Envoy / HAProxy 기본값 |

`LbPool.pick(request_salt)`는 선택된 항목 인덱스를 `Maybe<Int>`로
반환합니다. 풀이 비어 있거나 정상(healthy) 항목이 없으면 `Maybe.None`을
반환합니다. `entry(index)`는 해당 항목을 대여하며 음수 또는 범위 밖의
인덱스에 대해서는 `Maybe.None`을 반환합니다. 요청을 할당할 때
`mark_acquire()`를 호출하고 완료되면 `mark_release()`를 호출하십시오.
가중 최소 연결(weighted least connections)은 1 미만의 가중치를 1로
취급합니다. 인터프리터에서는 항목을 마킹하면 다음 선택이 갱신됩니다.
네이티브 macOS용으로 이 풀을 빌드할 때는 생성자의 공유 원자적 카운터를
특수화하는 과정에서 실패할 수 있습니다.

## 서킷 브레이커(RFC 스타일 3상태) {#circuit-breaker-rfc-shaped-three-state}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures ≥ failure_threshold
    Open --> HalfOpen: now - opened_at ≥ reset_timeout
    HalfOpen --> Closed: consecutive_successes ≥ success_threshold
    HalfOpen --> Open: any failure
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    /* failure_threshold   */ 5,
    /* reset_timeout_ms    */ 10_000,
    /* success_threshold   */ 3,
);
```

### 실패 분류 {#failure-classification}

브레이커는 **다음 중 하나**에 해당할 때만 호출을 *실패*로 집계합니다.

- 내부 핸들러가 `Err(_)`를 반환했고, 해당 오류의 `ErrorCategory`가
  `Transient` 또는 `Upstream`인 경우(네트워크 프레임워크 명세 §5.6
  재시도 가능성 매트릭스 기준).
- 응답 상태 코드가 `502 / 503 / 504`인 경우.

4xx 응답은 **실패가 아닙니다**. 잘못 형성된 클라이언트 요청 하나 때문에
다른 모든 클라이언트에게 브레이커가 열려서는 안 됩니다. 이는 "400 Bad Request에
대한 맹목적 재시도" 버그 계열을 피하게 해 주는 핵심적인 명세 통찰입니다.

## 예산을 갖춘 재시도 계층 {#retry-layer-with-budgets}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};
mount core.time.duration.{Duration};

let budget = RetryBudget.new(/* 초당 상한 재시도 수 */ 100);
// `new`는 시도 상한(attempt cap)만 받으며, 백오프와 예산은
// 생성자 인수가 아닌 빌더 단계로 설정합니다.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1000)
    .with_budget(budget.clone());
```

지수 백오프: *i*번째 재시도는 `2^i × backoff_base_ms`만큼 대기하며
`backoff_max_ms`를 상한으로 합니다. 선택 사항인 `RetryBudget`은 공유
토큰 버킷으로, 모든 업스트림의 성능이 저하되었을 때 재시도가 장애를
증폭시키는 *재시도 폭풍(retry storm)*을 방지합니다. 일반적인 구성은
실시간 RPS의 10%를 여유분으로 두는 것이며, 예산은 타이머 태스크를 통해
주기적으로 `refill`됩니다.

### 재시도 가능성 {#retryability}

기본적으로 이 계층은 POST와 같은 비멱등(non-idempotent) 요청을 한 번만
전달하고 상태 코드와 본문을 포함한 업스트림 응답을 반환합니다.
GET과 같은 멱등 요청의 경우 HTTP 502, 503, 504 및 `Transient` 또는
`Upstream` 범주의 오류가 재시도 대상이 됩니다. 계층은 백오프 대기 전에
공유 예산을 확인합니다. 예산이 비어 있으면 마지막 업스트림 오류를 반환하며,
HTTP 503의 경우 그 오류는 `WeftError.UpstreamIo("upstream 503")`입니다.
재시도에 성공하면 새로운 업스트림 응답을 반환합니다.

## 속도 제한 {#rate-limiting}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);  // 429 응답을 위한 retry-after

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

모두 `RateLimiter`를 구현하는 세 가지 고전 알고리즘이 제공됩니다.

| 제한기 | 의미론 | 사용 사례 |
|---------|-----------|----------|
| `TokenBucket` | 용량 *C*, 충전 속도 *R* — 최대 *C*까지 버스트 허용, 장기 평균 속도 *R* | 버스트를 허용하는 공정한 제한 (API 키) |
| `LeakyBucket` | 용량 *C*의 큐를 통한 고정 속도 배출 — 출력을 정확히 *R* req/s로 평탄화 | 송신 트래픽 셰이핑, 아웃바운드 속도 정합 |
| `SlidingWindow` | 최근 *W*초 동안 *N*개 이벤트(부드러운 롤오버 적용) | 버스트 없는 엄격한 "분당 *N*회" 할당량 |

`cost` 매개변수를 통해 호출자는 균일하지 않은 연산에 가중치를 부여할 수
있습니다. 예를 들어 무거운 엔드포인트에 대해 `try_admit(cost = 10)`을
호출하면 하나의 요청이 같은 버킷에서 토큰 10개를 소비합니다.

### 키 기반 제한기 {#keyed-limiters}

```verum
public type KeyedRateLimiter<K> is { /* Map<K, Heap<RateLimiter>> */ };
```

IP별, 인증된 사용자별, API 토큰별 등 키마다 하나의 제한기를 분배합니다.
키 공간은 맵 용량과 LRU 축출(eviction) 정책으로 제한되므로 악의적인
호출자가 새로운 키를 계속 생성해 메모리를 고갈시킬 수 없습니다.

## Weft 파이프라인에서의 합성 {#composition-in-a-weft-pipeline}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.backpressure.{RateLimitLayer};
mount core.net.proxy.{circuit_breaker.CircuitBreakerLayer,
                      retry.{RetryLayer, RetryBudget},
                      upstream_pool.UpstreamPool};

fn build_proxy(pool: UpstreamPool) -> Service {
    // `Service`는 프로토콜(`core/net/weft/service.vr`)이므로 `builder`가
    // 없습니다. 계층을 합성하는 타입은 `ServiceBuilder`이며, 가장 안쪽
    // 서비스(여기서는 풀을 소유한 핸들러)를 감싼 뒤 `build()`를 호출합니다.
    ServiceBuilder.new(proxy_handler(pool))
        .layer(RateLimitLayer.new(1000, 1000))      // rate_per_sec, burst
        .layer(CircuitBreakerLayer.new(5, 10_000, 3))
        .layer(RetryLayer.new(3)
                   .with_backoff(25, 1000)
                   .with_budget(RetryBudget.new(100)))
        .build()
}
```

각 `Layer`는 동일한 프로토콜(`Handler`를 감싸 새 `Handler`를 생성)을
구현하므로 위의 적층 순서는 *안쪽에서 바깥쪽으로* 읽힙니다. 즉, 속도
제한을 먼저 적용하고, 그다음 서킷 브레이커, 그다음 재시도를 거친 뒤
최종적으로 업스트림 풀에 접속하는 핸들러에 도달합니다.

계층 API는 다음 선언을 따릅니다.

* 속도 제한 계층은 **`RateLimitLayer`**(`core/net/weft/backpressure.vr`)이며
  `new(rate_per_sec, burst)`로 생성합니다. `RateLimiter`는 `TokenBucket`
  등이 구현하는 *프로토콜*이므로 `token_bucket` 생성자가 없습니다.
* `RetryLayer.new`는 `max_attempts`라는 **단 하나의** 인수만 받습니다.
  백오프와 예산은 위치 매개변수가 아니라 `.with_backoff(base_ms, max_ms)` 및
  `.with_budget(..)` 빌더 메서드이며, 래퍼는 절대 단순 `Some`이 아니라
  `Maybe.Some`입니다.
* **`UpstreamPool`은 계층(layer)이 아닙니다.** `as_layer`가 없으며, 이를
  스택에 넣으면 아키텍처를 잘못 기술하게 됩니다. 풀은 가장 안쪽 핸들러가
  보유하는 리소스이지 핸들러를 감싸는 래퍼가 아닙니다. 계층은 `Handler`를
  감싸고, 풀은 감싸진 핸들러가 최종적으로 바이트를 전송하는 대상입니다.

## 성능 참고 사항 {#performance-notes}

| 연산 | 비용 |
|-----------|------|
| `TokenBucket.try_admit` | 원자적 fetch-sub 1회 + 시계 읽기 — ~15 ns |
| `CircuitBreaker` 통과 (Closed 상태) | 원자적 load 1회 — ~5 ns |
| `UpstreamPool.acquire` (적중) | Mutex 1회 + FIFO pop — ~80 ns |
| `UpstreamPool.acquire` (미스, 새 TCP 열기) | OS에 의해 제한 — 0.1 ms ~ 100 ms |
| `LoadBalancer.WeightedLeastConn.pick` | O(upstreams) — 항목당 원자적 load 1회 |

모든 원자적 연산은 소비 경로에 `MemoryOrdering.AcqRel`, 충전 경로에
`Release`를 사용하여 `SeqCst`로 핫 패스에 불이익을 주지 않으면서도
명령어 재배치를 방지하기에 충분합니다.

## 제한 사항 {#deferred}

| 기능 | 상태 |
|---------|--------|
| Maglev / 일관된 해싱(Consistent hashing) | 미구현 |
| Power-of-two-choices | 미구현 |
| 업스트림 연결당 HTTP/2 다중화 | 미구현 — TCP 연결당 요청 1개 |
| KTLS / `io_uring send-zc` 핸드오프 | 미구현 |
| 옵저버 기반 수동(passive) 헬스 체크 | 내부 훅은 연결됨; 공개 표면은 불안정 |

## 함께 보기 {#see-also}

- [`stdlib/net/weft`](/ko/docs/stdlib/net/weft/overview) — 이러한
  프리미티브들이 놓이는 더 넓은 범위의 리버스 프록시 프레임워크.
- [`stdlib/net`](/ko/docs/stdlib/net) — TCP, TLS, HTTP 기본 계층.
- [`stdlib/metrics`](/ko/docs/stdlib/metrics) — 여기 있는 모든 계층은
  관측 가능성을 위해 Prometheus 형식의 카운터/히스토그램을 노출합니다.
