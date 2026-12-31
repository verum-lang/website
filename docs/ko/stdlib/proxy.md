---
sidebar_position: 39
title: "core.net.proxy — L7 리버스 프록시 툴킷"
description: "업스트림 연결 풀, 능동 헬스 체크, 로드 밸런서(라운드 로빈, 랜덤, 가중 최소 연결), Hystrix 스타일 서킷 브레이커, 예산 기반 재시도 계층 및 토큰/리키/슬라이딩 윈도우 속도 제한기입니다."
status: partial
status_detail: "core-tests/net/proxy의 7개 스위트 중 6개(우산 모듈, upstream_pool, loadbalancer, circuit_breaker, health_check 및 retry)에서 인터프리터 적합성 테스트가 통과합니다. rate_limit은 회귀 스위트를 통과했으나, 단위 테스트 스위트는 KeyedRateLimiter.from_fn의 제네릭 Hash 제약으로 인해 계속 차단되어 있습니다. 실시간 시계/업스트림 전송 픽스처 및 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/proxy"
canonicalSha256: "7b4bde549aa0d262"
slug: "/ko/docs/stdlib/proxy"
---

# `core.net.proxy` — L7 리버스 프록시 툴킷 {#core-net-proxy-l7-reverse-proxy-toolkit}

`core.net.proxy`는 Verum 리버스 프록시 스택(`core/rings.toml`의 **Ring 5 — domain**)에서 합성 가능한 복원력(resilience)을 담당하는 절반입니다. [`core.net.weft`](/ko/docs/stdlib/net/weft/overview)가 HTTP 서버 프레임워크(라우팅, 미들웨어 파이프라인, 요청/응답 타입, 연결 관리)를 제공하는 반면, `core.net.proxy`는 API 게이트웨이와 서비스 메시 데이터 플레인이 요구하는 복원력 구성 요소인 업스트림 풀, 능동 헬스 체크, 로드 밸런서, 서킷 브레이커, 예산 기반 재시도 계층 및 독립형 속도 제한기를 제공합니다.

각 프리미티브는 단독으로도 사용할 수 있어 예를 들어 백엔드 클라이언트를 `CircuitBreakerLayer`로 감싸거나 `TokenBucket`으로 호출자별 할당량을 강제할 수 있으며, 계층 타입들은 `core.net.weft.service.{Layer, ServiceBuilder}`를 통해 Weft 미들웨어 스택 내부에서도 직접 합성됩니다.

## 프록시 프리미티브 선택하기 {#choosing-a-proxy-primitive}

| 필요한 기능 | 사용할 항목 | 모듈 |
| --- | --- | --- |
| 유계 리스(lease) 및 TTL 축출을 통한 오리진별 유휴 TCP 스트림 재사용 | `Upstream`, `UpstreamPool`, `ConnectionLease` | `core.net.proxy.upstream_pool` |
| 주기적인 백그라운드 프로브 및 공유 원자적 헬스 상태 | `ActiveHealthChecker`, `HealthCheck`, `HealthProbe`, `ProxyHealthStatus` | `core.net.proxy.health_check` |
| 정상 업스트림 전반으로 요청 분산(라운드 로빈, 랜덤, 가중 최소 연결) | `LoadBalancer`, `LbPool`, `UpstreamEntry` | `core.net.proxy.loadbalancer` |
| 3상태(열림/반열림/닫힘) 서킷 브레이커로 장애 백엔드 격리 | `CircuitBreakerLayer`, `CircuitBreakerHandler` | `core.net.proxy.circuit_breaker` |
| 공유 예산 및 멱등성 정책 하에서 일시적 장애 재시도 | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` | `core.net.proxy.retry` |
| 요청별 또는 키별 허용 할당량 강제(토큰, 리키, 슬라이딩 윈도우) | `RateLimiter`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter` | `core.net.proxy.rate_limit` |
| 전체 HTTP 서버 라우팅, 추출기 및 미들웨어 파이프라인 | [`core.net.weft`](/ko/docs/stdlib/net/weft/overview) (`Layer`, `ServiceBuilder`) | `core.net.weft` |

## 빠른 시작 {#quick-start}

업스트림 백엔드를 정의하고 토큰 버킷 속도 제한기를 통해 요청을 허용합니다:

```verum
mount core.net.proxy.upstream_pool.Upstream;
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket, CHEAP_COST};
mount core.time.instant.Instant;

fn main() {
    let backend = Upstream.new("http", "127.0.0.1", 8080)
        .with_name("api-primary")
        .with_weight(2);
    let _ = backend;

    let mut bucket = TokenBucket.new(10_u64, 5_u64);
    assert(bucket.try_admit(CHEAP_COST, Instant.now()) is RateDecision.Admit);
}
```

## 모듈 레이아웃 {#module-layout}

| 하위 모듈 | 마운트 경로 | 주요 타입 및 역할 |
| --- | --- | --- |
| 업스트림 풀 | `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — 오리진별 유휴 TCP 재사용 |
| 헬스 체크 | `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthCheck`, `HealthProbe`, `ActiveHealthChecker`, `HealthCheckError` |
| 로드 밸런서 | `core.net.proxy.loadbalancer` | `LoadBalancer` (`RoundRobin`, `Random`, `WeightedLeastConn`), `UpstreamEntry`, `LbPool` |
| 서킷 브레이커 | `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer`, `CircuitBreakerHandler` — 3상태 장애 차단기 |
| 재시도 | `core.net.proxy.retry` | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` |
| 속도 제한 | `core.net.proxy.rate_limit` | `RateLimiter`, `RateDecision`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter`, `LimiterFactory`, `DEFAULT_MAX_KEYS` |

## 업스트림 연결 풀 (`upstream_pool`) {#upstream-connection-pool-upstreampool}

`Upstream`은 선택적인 사람 친화적 `name` 및 스케줄링 `weight`(기본값 `1`)와 함께 `(scheme, host, port)`로 오리진을 식별합니다. `PartialEq`는 `(scheme, host, port)`를 비교하므로 `name`이나 `weight`를 변경해도 풀 키는 바뀌지 않습니다.

`UpstreamPool.acquire(&upstream)`은 해당 오리진의 사용 가능한 유휴 TCP 스트림을 체크아웃하거나, 풀 뮤텍스를 해제한 상태에서 비동기적으로 새 `TcpStream`을 연결(dial)합니다. 반환되는 아핀 `ConnectionLease`는 드롭되거나 명시적으로 닫힐 때까지 스트림을 배타적으로 소유합니다.

```verum
mount core.net.http.{HttpPoolConfig};
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

async fn checkout_upstream() -> Result<(), Text> {
    let origin = Upstream.new("http", "127.0.0.1", 8080)
        .with_name("backend-a")
        .with_weight(2);

    let cfg = HttpPoolConfig.new()
        .with_max_idle(20)
        .with_max_per_host(4);
    let pool = UpstreamPool.new(cfg);

    let mut lease = pool.acquire(&origin).await?;
    let _stream = lease.stream_mut();

    // `lease`를 드롭하면 스트림이 풀로 반환됩니다.
    // 프로토콜 오류 발생 후에는 반환하지 말고 폐기하십시오:
    lease.close();
    Result.Ok(())
}
```

### 풀 보존 의미론 {#pool-retention-semantics}

- `UpstreamPool.default()`는 전체 최대 100개, 오리진당 최대 10개의 유휴 스트림을 유지하며 90초 후 유휴 스트림을 만료시킵니다(`max_lifetime_ms <= 0`이면 최대 수명 무제한).
- 용량이 0(`max_idle <= 0`, `max_per_host <= 0`, 또는 `idle_timeout_ms <= 0`)이면 보존이 비활성화됩니다.
- 오리진이 호스트별 상한에 도달하면 연결을 반환할 때 해당 오리진의 가장 오래된 유휴 스트림을 축출합니다. 호스트별 상한 미만인 오리진에 대해 전역 상한이 가득 찬 경우 드롭 시 들어오는 스트림을 닫습니다.
- `acquire`는 유휴 경과 시간이 `idle_timeout_ms`에 도달했거나 열린 이후 경과 시간이 `max_lifetime_ms`에 도달한 항목을 폐기합니다(둘 다 단조 `Instant`로 측정).
- `idle_count(&origin)`은 해당 오리진에 현재 저장된 유휴 스트림 수를 보고합니다. 오리진이 암호화된 전송을 요구하는 경우 TLS는 별도로 적용하십시오.

## 헬스 체크 (`health_check`) {#health-checks-healthcheck}

`ActiveHealthChecker`는 `Upstream` 및 공유 `ProxyHealthStatus`(로드 밸런서가 동일한 원자적 상태를 관찰하도록 `status.clone_handle()`로 복제)를 `HealthCheck` 정책(`Disabled`, `Active { ... }`, 또는 `Passive { ... }`)과 짝짓습니다.

호출자는 `HealthProbe`를 구현하는 전송 계층을 제공합니다:

```verum
public type HealthProbe is protocol {
    async fn probe(
        &self,
        upstream: &Upstream,
        path: &Text,
        timeout_ms: Int,
    ) -> Result<Bool, HealthCheckError>;
};
```

- 정상적인 2xx 응답에는 `Result.Ok(true)`를, 비정상 HTTP 상태에는 `Result.Ok(false)`를, 전송 수준 실패에는 `Result.Err(HealthCheckError)`(`Connect(Text)`, `Timeout`, `InvalidResponse`)를 반환하십시오.
- `ActiveHealthChecker.tick(&probe)`는 `probes_attempted()`를 증가시키고, 프로브를 한 번 실행하며, `record_outcome`을 통해 결과를 기록하고, 전송 오류를 호출자에게 반환합니다.
- `ActiveHealthChecker.run(&probe)`는 `period_ms` 간격으로 루프를 돌며, 일시적 네트워크 장애가 루프를 중단시키지 않도록 전송 오류를 실패한 프로브로 처리합니다. `stop()`은 우아한 종료를 요청합니다. `Disabled` 및 `Passive` 정책은 `run`에서 즉시 반환합니다.
- `HealthCheck.active(period_ms, path)`는 `1000` ms 타임아웃을 사용하며, 연속 `3`회 실패 후 업스트림을 비정상으로 표시하고 연속 `2`회 성공 후 복구합니다.

## 로드 밸런싱 (`loadbalancer`) {#load-balancing-loadbalancer}

```verum
public type LoadBalancer is
    | RoundRobin
    | Random
    | WeightedLeastConn;

public type UpstreamEntry is {
    public upstream: Upstream,
    public health: ProxyHealthStatus,
    in_flight: Shared<AtomicInt>,
};
```

| 정책 | 선택 규칙 | 사용 시기 |
| --- | --- | --- |
| `RoundRobin` | 원자적 커서를 풀 크기로 나눈 나머지로 첫 번째 정상 항목 탐색 | 동질적인 업스트림 간의 균등 부하 분산 |
| `Random` | 호출자가 제공한 `req_salt`로부터 결정론적 오프셋을 구해 정상 항목 탐색 | 공유 커서 경합 없는 편향된 부하 |
| `WeightedLeastConn` | 정상 항목 전반에서 `(in_flight * 1000) / max(weight, 1)` 최소화 | 용량이 혼합된 플릿(fleet) 또는 가변 요청 지연 시간 |

`LbPool.pick(req_salt)`는 `entries`를 인덱싱하는 `Maybe<Int>`를 반환하거나, 풀이 비어 있거나 정상 항목이 없으면 `Maybe.None`을 반환합니다. `LbPool.entry(index)`는 `&UpstreamEntry`를 대여합니다(범위를 벗어난 인덱스에 대해서는 `Maybe.None` 반환). 요청을 디스패치할 때 `entry.mark_acquire()`를 호출하고 완료될 때 `entry.mark_release()`를 호출하십시오.

:::note{title="네이티브 특수화 참고 사항"}
인터프리터에서는 항목을 표시(mark)하면 이후 가중치 선택이 예상대로 갱신됩니다. `LbPool.new` 내부의 공유 원자적 카운터에 대한 네이티브 macOS AOT 특수화는 현재 코드 생성 제한 사항을 보입니다.
:::

## 서킷 브레이커 (`circuit_breaker`) {#circuit-breaker-circuitbreaker}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures >= failure_threshold
    Open --> HalfOpen: now - opened_at >= reset_timeout_ms
    HalfOpen --> Closed: probe succeeds
    HalfOpen --> Open: failure count reaches threshold
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    5,       // failure_threshold
    10_000,  // reset_timeout_ms
    3,       // success_threshold (저장됨; 현재 HalfOpen은 프로브 1회 성공 후 닫힘)
);
```

### 실패 분류 {#failure-classification}

`CircuitBreakerHandler`는 다음 두 경우 중 하나에 해당할 때만 호출을 실패로 취급합니다:

- 내부 핸들러가 `e.category().is_retryable()`이 `true`(`Transient` 또는 `Upstream`)인 `Result.Err(e)`를 반환한 경우, 또는
- 응답 상태가 `502`, `503`, 또는 `504`인 경우.

클라이언트 `4xx` 응답은 서킷 브레이커 실패로 집계되지 **않으므로**, 잘못된 형식의 클라이언트 요청이 다른 호출자를 위해 브레이커를 차단(trip)시키는 것을 방지합니다. 열림(open) 상태일 때 요청은 내부 핸들러를 거치지 않고 `WeftError.Overloaded`로 빠르게 실패합니다.

## 예산 기반 재시도 계층 (`retry`) {#retry-layer-with-budgets-retry}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};

let budget = RetryBudget.new(100);  // 리필 윈도우당 최대 재시도 횟수 상한
// RetryLayer.new는 max_attempts만 받으며, 백오프와 예산은 빌더 단계입니다.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1_000)
    .with_budget(budget);
```

- **지수 백오프**: 시도 *i*(첫 번째 재시도에 대해 `1`부터 시작)는 `2^i * backoff_base_ms`만큼 대기하며, `backoff_max_ms`로 상한이 제한됩니다(기본값: 기본 `50` ms, 최대 `5_000` ms).
- **재시도 예산**: `RetryBudget`은 전체 플릿 장애가 재시도 폭풍(retry storm)을 유발하지 않도록 공유 원자적 카운터(`try_consume` / `refill`)를 사용합니다. `budget.refill()`을 호출하도록 주기적인 타이머 태스크를 예약하십시오. 재시도 대기 전에 예산이 소진되면 계층은 마지막 업스트림 오류를 즉시 반환합니다(HTTP 503의 경우 `WeftError.UpstreamIo("upstream 503")`, 기록된 오류가 없으면 `WeftError.Overloaded`).
- **멱등성**: 기본적으로(`NonIdempotentPolicy.Disabled`) 멱등 HTTP 메서드(`Method.is_idempotent()`)만 재시도하며, `POST` 같은 비멱등 메서드는 한 번만 전달됩니다. `.with_idempotency_key_retry()`(`idempotency-key` 검사) 또는 `.with_idempotency_header(name)`으로 멱등성 키 기반 재시도를 활성화할 수 있습니다.

## 속도 제한 (`rate_limit`) {#rate-limiting-ratelimit}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

`core.net.proxy.rate_limit`은 정수 마이크로초 산술을 사용하는 세 가지 단일 소유자(`&mut self`) 속도 제한 알고리즘을 제공합니다:

| 제한기 | 생성자 | 의미론 | 사용 사례 |
| --- | --- | --- | --- |
| `TokenBucket` | `TokenBucket.new(capacity, rate_per_s)` | `capacity`까지 초당 `rate_per_s` 속도로 리필; `capacity`까지 버스트 허용 | 제한된 버스트를 허용하는 공정한 한도 (API 키) |
| `LeakyBucket` | `LeakyBucket.new(capacity, rate_per_s)` | 대기 중인 요청량을 고정된 `rate_per_s` 속도로 배출 | 송신 트래픽 셰이핑 및 아웃바운드 평활화 |
| `SlidingWindow` | `SlidingWindow.new(limit, window_ms)` | O(1) 공간 및 시간의 2-버킷 가중 롤오버 추정 | 버스트 스파이크 없는 엄격한 윈도우별 할당량 |

```verum
mount core.net.proxy.rate_limit.{
    RateLimiter, RateDecision, TokenBucket, CHEAP_COST, HEAVY_COST,
};
mount core.time.instant.{Instant};

fn check_quota(bucket: &mut TokenBucket) -> Bool {
    let now = Instant.now();
    match bucket.try_admit(HEAVY_COST, now) {
        RateDecision.Admit => true,
        RateDecision.NotNow(_retry_after) => false,
    }
}
```

:::note{title="소유권 및 동시성"}
`TokenBucket`, `LeakyBucket`, `SlidingWindow`는 내부 원자적 연산이나 잠금이 없는 단일 소유자 `&mut self` 타입입니다. 하나의 제한기를 동시 태스크 간에 공유할 때는 `Shared<Mutex<TokenBucket>>`로 감싸거나, 잠금 없는(lock-free) 원자적 토큰 버킷 미들웨어 계층인 `core.net.weft.backpressure.RateLimitLayer`를 사용하십시오.
:::

### 키 기반 제한기 (`KeyedRateLimiter`) {#keyed-limiters-keyedratelimiter}

`KeyedRateLimiter<K: Hash + Eq, L>`는 첫 번째 허용 시도 시 키(예: 클라이언트 IP, 테넌트 또는 API 토큰)별로 독립적인 제한기를 지연 생성하며 [`core.collections.lru.LruCache<K, L>`](/ko/docs/stdlib/collections#caches)를 통해 O(1) 시간 복잡도로 키 기수(cardinality)를 제한합니다:

```verum
public const DEFAULT_MAX_KEYS: Int = 65_536;

public type LimiterFactory<L> is protocol {
    fn build(&self) -> L;
};

public type KeyedRateLimiter<K: Hash + Eq, L> is {
    limiters: LruCache<K, L>,
    factory:  KeyedFactory<L>,
};
```

| 메서드 | 시그니처 | 동작 |
| --- | --- | --- |
| `new` | `fn(factory: Heap<dyn LimiterFactory<L>>) -> KeyedRateLimiter<K, L>` | `DEFAULT_MAX_KEYS` (`65_536`) 용량을 가진 키 기반 제한기를 생성합니다 |
| `with_max_keys` | `fn(factory: Heap<dyn LimiterFactory<L>>, max_keys: Int) -> KeyedRateLimiter<K, L>` | 명시적인 LRU 상한을 가진 키 기반 제한기를 생성합니다(`max_keys < 1`이면 `1`로 클램핑됨) |
| `from_fn` | `fn(builder: fn() -> L, max_keys: Int) -> KeyedRateLimiter<K, L>` | `dyn LimiterFactory<L>` 박싱 없이 일반 빌더 함수로 키 기반 제한기를 생성합니다 |
| `try_admit` | `fn(&mut self, key: K, cost: UInt64, now: Instant) -> RateDecision` *(`K: Hash + Eq + Clone`, `L: RateLimiter` 필요)* | `LruCache.get_mut`를 통해 최근 사용 순서를 갱신하고 기존 제한기에 위임합니다. 처음 보는 키에는 새 제한기를 지연 생성하며, `max_keys`에 도달하면 가장 오래 전에 사용된 키를 축출합니다 |
| `len` / `keys` | `fn(&self) -> Int` | 현재 유지 중인 활성 키의 개수를 반환합니다 |
| `max_keys` | `fn(&self) -> Int` | 구성된 LRU 키 용량을 반환합니다 |
| `evictions` | `fn(&self) -> UInt64` | LRU 용량 초과로 축출된 키의 누적 횟수를 반환합니다 |
| `contains_key` | `fn(&self, key: &K) -> Bool` | 최근 사용 순서를 변경하지 않고 멤버십을 확인합니다 |
| `remove` | `fn(&mut self, key: &K) -> Bool` | `key`를 즉시 제거합니다. 존재했다면 `true`를 반환합니다 |
| `clear` | `fn(&mut self)` | `evictions()`는 보존한 채 추적 중인 모든 키를 비우고 LRU 순서를 초기화합니다 |

```verum
mount core.net.proxy.rate_limit.{
    KeyedRateLimiter, TokenBucket, RateDecision, CHEAP_COST,
};
mount core.time.instant.{Instant};

fn make_bucket() -> TokenBucket {
    TokenBucket.new(10_u64, 5_u64)
}

fn admit_client(client_ip: Text) -> Bool {
    let mut limiter: KeyedRateLimiter<Text, TokenBucket> =
        KeyedRateLimiter.from_fn(make_bucket, 4_096);
    match limiter.try_admit(client_ip, CHEAP_COST, Instant.now()) {
        RateDecision.Admit => true,
        RateDecision.NotNow(_) => false,
    }
}
```

독립형 제한기와 마찬가지로 `KeyedRateLimiter`는 단일 소유자 `&mut self` 타입이므로, 동시 태스크 간에 공유할 때는 `Shared<Mutex<KeyedRateLimiter<K, L>>>`로 감싸십시오.

## Weft 파이프라인에서의 합성 {#composition-in-a-weft-pipeline}

`ServiceBuilder.layer`는 각 계층을 **참조로**(`&L`) 받아 안쪽에서 바깥쪽으로 핸들러를 감쌉니다:

```verum
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.handler.{Handler};
mount core.net.weft.backpressure.{RateLimitLayer, RateLimitHandler};
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer, CircuitBreakerHandler};
mount core.net.proxy.retry.{RetryLayer, RetryHandler, RetryBudget};

fn build_proxy<H: Handler<Error = core.net.weft.error.WeftError>>(
    inner: H,
) -> RetryHandler<CircuitBreakerHandler<RateLimitHandler<H>>> {
    let rate_limit = RateLimitLayer.new(1_000, 1_000);
    let breaker = CircuitBreakerLayer.new(5, 10_000, 3);
    let retry = RetryLayer.new(3)
        .with_backoff(25, 1_000)
        .with_budget(RetryBudget.new(100));

    ServiceBuilder.new(inner)
        .layer(&rate_limit)
        .layer(&breaker)
        .layer(&retry)
        .build()
}
```

계층을 합성할 때의 주요 아키텍처 경계:

- **속도 제한 계층 대 프로토콜**: `core.net.weft.backpressure.RateLimitLayer`(`RateLimitLayer.new(rate_per_sec, burst)`)가 원자적 Weft `Layer`입니다. `core.net.proxy.rate_limit.RateLimiter`는 `TokenBucket`, `LeakyBucket`, `SlidingWindow`가 구현하는 독립형 `&mut self` 프로토콜입니다.
- **`ServiceBuilder.layer`는 `&L`을 대여함**: `.layer(&layer)`에 전달하기 전에 각 계층을 변수에 바인딩하십시오.
- **`UpstreamPool`은 계층이 아님**: `UpstreamPool`은 가장 안쪽의 `Handler` 구현 내부에 보관하십시오. 미들웨어 계층은 풀을 감싸는 것이 아니라 핸들러를 감쌉니다.

## 동시성 및 비용 프로파일 {#concurrency-cost-profile}

| 구성 요소 | 동기화 모델 | 핫 패스 비용 |
| --- | --- | --- |
| `TokenBucket` / `LeakyBucket` / `SlidingWindow` | 단일 소유자 `&mut self` (원자적 연산 없음) | 정수 산술 + 호출자가 제공한 `Instant` |
| `KeyedRateLimiter.try_admit` | 단일 소유자 `&mut self` (공유 시 `Shared<Mutex<...>>`로 감쌈) | 평균 O(1) `LruCache.get_mut` 갱신 + 용량 초과 시 O(1) LRU 축출 |
| `RateLimitLayer` (`weft.backpressure`) | 잠금 없는 원자적 CAS 루프 (`AcqRel` / `Acquire`) | 서브 토큰 원자적 리필 + CAS 인출 |
| `CircuitBreakerLayer` | 공유 원자적 변수 (`Acquire` / `Release` / `AcqRel`) | `Closed`일 때 `SystemTime.now()` 읽기 + 원자적 상태 로드 |
| `RetryBudget.try_consume` | 공유 `AtomicInt` (`AcqRel` fetch-sub, 언더플로 시 복원) | 재시도 시도당 원자적 RMW 1회 |
| `UpstreamPool.acquire` (적중) | `Mutex<IdlePool>` + 스택 팝 | 잠금 획득/해제 + 단조 경과 시간 검사 |
| `UpstreamPool.acquire` (미스) | 연결(dial)은 뮤텍스 바깥에서 실행됨 | OS TCP 연결에 의해 제한됨 |
| `LbPool.pick` (`WeightedLeastConn`) | 항목별 `AtomicInt` (`Acquire`) | O(upstreams) 선형 스캔 |

## 알려진 제한 사항 {#deferred}

| 기능 | 현재 상태 |
| --- | --- |
| Maglev / 일관된 해싱 및 Power-of-Two-Choices | 미구현 |
| 업스트림 연결당 HTTP/2 멀티플렉싱 | 미구현 — `UpstreamPool`은 한 번에 하나의 TCP 스트림만 임대함 |
| `UpstreamPool` 내부의 TLS 업그레이드 | 평문 TCP 전용; 임대된 스트림을 `core.net.tls.TlsStream`으로 감싸십시오 |
| KTLS / `io_uring` 제로 카피 splice 핸드오프 | 미구현 |
| 관찰자 기반 수동(passive) 헬스 체크 | 데이터 구성은 존재(`HealthCheck.Passive`); 실시간 트래픽 관찰자 연결은 불완전함 |

## 상태 {#status}

| 하위 모듈 | 상태 | 적합성 스위트 |
| --- | --- | --- |
| `core.net.proxy` (우산 모듈) | **partial** | [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| `core.net.proxy.upstream_pool` | **partial** | [core-tests/net/proxy/upstream_pool](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/upstream_pool) |
| `core.net.proxy.loadbalancer` | **partial** | [core-tests/net/proxy/loadbalancer](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/loadbalancer) |
| `core.net.proxy.rate_limit` | **partial** | [core-tests/net/proxy/rate_limit](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/rate_limit) (회귀 스위트 통과; `KeyedRateLimiter.from_fn` 단위 테스트는 제네릭 `Hash` 추론으로 인해 차단 중) |
| `core.net.proxy.circuit_breaker` | **partial** | [core-tests/net/proxy/circuit_breaker](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/circuit_breaker) |
| `core.net.proxy.health_check` | **partial** | [core-tests/net/proxy/health_check](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/health_check) |
| `core.net.proxy.retry` | **partial** | [core-tests/net/proxy/retry](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/retry) |

## 함께 보기 {#see-also}

- [`core.net.weft`](/ko/docs/stdlib/net/weft/overview) — 타입 지정 HTTP 서버 및 미들웨어 프레임워크.
- [`core.net.weft.backpressure`](/ko/docs/stdlib/net/weft/backpressure) — `ConcurrencyLimitLayer`, 원자적 `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer` 및 `WfqLayer`.
- [`core.net`](/ko/docs/stdlib/net) — TCP, UDP, DNS, TLS 1.3 및 HTTP 기본 계층.
- [`core.metrics`](/ko/docs/stdlib/metrics) — 프록시 텔레메트리를 위한 카운터, 게이지 및 히스토그램.
