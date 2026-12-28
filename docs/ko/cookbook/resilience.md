---
title: "타임아웃, 재시도, 서킷 브레이커, 벌크헤드"
description: "불안정한 원격 서비스에 맞서 우아하게 실패를 처리하기 위한 패턴 — 타임아웃, 지수 백오프, 서킷 브레이커, 벌크헤드, 유계 키별 속도 제한기."
locale: "ko"
canonicalId: "cookbook/resilience"
canonicalSha256: "ab736159ac2d06cd"
slug: "/ko/docs/cookbook/resilience"
---

# 회복탄력성 {#resilience}

견고한 클라이언트와 서비스를 구축하기 위해 다섯 가지 기본 요소가 조합됩니다:

- **타임아웃(Timeout)** — 일정 시간이 지나면 포기합니다.
- **재시도(Retry)** — 지터(jitter)를 포함한 백오프 후 다시 시도합니다.
- **서킷 브레이커(Circuit breaker)** — 비정상적인 업스트림에 요청을 쏟아붓는 것을 중단합니다.
- **벌크헤드(Bulkhead)** — 실패하는 하위 시스템을 정상 하위 시스템으로부터 격리합니다.
- **속도 제한기(Rate limiter)** — 발신 요청 또는 클라이언트별 요청 빈도에 상한을 둡니다.

이 페이지에서는 각 기본 요소를 개별적으로 살펴본 뒤, 이를 함께 쌓아 조합하는 방법을 보여줍니다.

## 빠른 시작 {#quick-start}

외부 네트워크 의존성 없이 Verum의 내장 배압(backpressure) 및 적응형 동시성 계층을 직접 실행해 봅니다:

```verum
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};
mount core.net.weft.backpressure.{LoadShedLayer, RateLimitLayer};

fn main() {
    let limiter = RateLimitLayer.new(50, 2);
    assert(limiter.try_consume());
    assert(limiter.try_consume());
    assert(!limiter.try_consume());

    let shed = LoadShedLayer.with_retry_after(5);
    assert_eq(shed.retry_after_seconds, 5);

    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 64);
    assert_eq(vegas.current_limit(), 16);
    print(f"resilience ok: limit={vegas.current_limit()}, retry_after={shed.retry_after_seconds}");
}
```

## 공유 HTTP 경계(seam)와 오류 타입 {#shared-http-seam-and-error-type}

`core.context.standard`는 전역 `Http` 컨텍스트를 기본으로 제공하지 않습니다. 애플리케이션은 보통 도메인 오류 합 타입과 함께, 프로덕션에서는 `core.net.Http1Client`를, 테스트에서는 인메모리 스텁을 사용하는 얇은 `context Http`를 선언합니다:

```verum
mount core.collections.list.{List};
mount core.net.http.{HttpError, Request, Response};

context Http {
    async fn send(req: Request) -> Result<Response, HttpError>;
}

type ServiceError is
    | Timeout
    | Deadline
    | CircuitOpen
    | Overloaded
    | Http(HttpError)
    | Status(Int)
    | Database(Text);
```

## 1. 타임아웃 {#1-timeouts}

`core.net.http.Response`는 반환되기 전에 본문을 버퍼링하므로, 페이로드 읽기(`resp.into_body()` 또는 `resp.body_bytes()`)는 동기적으로 동작합니다. 비동기 HTTP 호출 자체를 `core.async.timeout`으로 감싸십시오:

```verum
mount core.async.{timeout};
mount core.collections.list.{List};
mount core.net.http.{Request};

async fn call_with_budget(url: Text) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    match timeout(5.secs(), Http.send(Request.get(url))).await {
        Result.Ok(Result.Ok(resp)) => {
            if resp.is_success() {
                Result.Ok(resp.into_body())
            } else {
                Result.Err(ServiceError.Status(resp.status_code().code()))
            }
        }
        Result.Ok(Result.Err(e)) => Result.Err(ServiceError.Http(e)),
        Result.Err(_)            => Result.Err(ServiceError.Timeout),
    }
}
```

`timeout(duration, future)`는 `duration` 내에 내부 퓨처가 완료되지 않으면 취소하고 `Result<F.Output, TimeoutError>`를 반환합니다. 취소는 협력적(cooperative)으로 동작하며, 내부 퓨처의 `.await` 지점에서 실행됩니다.

### 데드라인 전파 {#deadline-propagation}

**데드라인(deadline)**은 호출마다 새로 부여하는 타임아웃이 아니라, 전체 호출 체인이 완료되어야 하는 절대 시각을 의미합니다. `Deadline` 컨텍스트를 선언하고, `provide` 문을 통해 구체적인 공급자를 바인딩한 다음, 하위 호출에서 남은 예산을 읽으십시오:

```verum
mount core.async.{timeout};
mount core.collections.list.{List};
mount core.context.standard.{Clock, Database};
mount core.net.http.{Response};
mount core.net.weft.handler.{WeftRequest};
mount core.time.{Duration, Instant};

context Deadline {
    fn get(&self) -> Instant;
}

type FixedDeadline is {
    at: Instant,
};

implement Deadline for FixedDeadline {
    fn get(&self) -> Instant { self.at }
}

async fn handle(req: WeftRequest) -> Result<Response, ServiceError>
    using [Database, Clock]
{
    let budget = parse_timeout_header(&req.headers).unwrap_or(3.secs());
    let deadline = Clock.now() + budget;

    provide Deadline = FixedDeadline { at: deadline };

    let user = lookup_user(&req).await?;        // Deadline 참조
    let orders = fetch_orders(user.id).await?;  // Deadline 참조
    Result.Ok(compose(user, orders))
}

async fn fetch_orders(uid: UserId) -> Result<List<Order>, ServiceError>
    using [Database, Clock, Deadline]
{
    let remaining = Deadline.get() - Clock.now();
    if remaining <= Duration.zero() {
        return Result.Err(ServiceError.Deadline);
    }
    match timeout(remaining, query_orders(uid)).await {
        Result.Ok(res) => res,
        Result.Err(_)  => Result.Err(ServiceError.Deadline),
    }
}
```

`Deadline` 컨텍스트는 단일 예산을 중첩된 호출 전반에 분배합니다. 가장 바깥쪽 핸들러가 `provide`로 이를 설정하고, 모든 하위 피호출자가 남은 예산을 준수합니다.

## 2. 지수 백오프 재시도 {#2-retry-with-exponential-backoff}

비동기 연산에는 `core.async.backoff.Backoff`를 `core.async.timer.sleep`과 함께 사용하십시오:

```verum
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.collections.list.{List};

async fn robust(url: &Text) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 10.secs())
        .with_max_attempts(5);

    loop {
        match call_with_budget(url.clone()).await {
            Result.Ok(bytes) => return Result.Ok(bytes),
            Result.Err(err) if !is_transient(&err) => return Result.Err(err),
            Result.Err(err) => match backoff.next_delay() {
                Maybe.Some(wait) => sleep(wait).await,
                Maybe.None       => return Result.Err(err),
            },
        }
    }
}
```

동기 연산을 위해 표준 라이브러리는 다음도 제공합니다:

- `core.base.retry`: `RetryOptions<E>`, `RetryBackoff`(`None`, `Immediate`, `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`), 그리고 `retry_with_strategy(operation, options)`(및 `retry`, `retry_jittered`, `retry_linear`, `retry_immediate`).
- `core.async`: 동기 `fn() -> Result<T, Text>` 클로저를 위한 `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`와 `execute_with_retry_config(op, config)`.

### 지터 {#jitter}

`Backoff.exponential_full_jitter` 또는 `Backoff.exponential_decorrelated`(동기 재시도에서는 `RetryBackoff.ExponentialJitter`)를 우선 사용하십시오. 지터가 없으면 같은 순간에 실패한 *N*개의 클라이언트가 모두 같은 박자로 재시도하여, 회복 중인 업스트림의 부하를 증폭시킵니다.

### 재시도 술어 {#retry-predicate}

재시도 횟수를 소진하지 않고 영구 실패에서 빠르게 실패하도록 오류를 필터링하십시오:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &ServiceError) -> Bool {
    match e {
        ServiceError.Timeout => true,
        ServiceError.Http(HttpError.Timeout) => true,
        ServiceError.Http(HttpError.ConnectionFailed(_)) => true,
        ServiceError.Http(HttpError.IoFailure(_)) => true,
        ServiceError.Status(429 | 502 | 503 | 504) => true,
        ServiceError.Status(_) => false,     // 영구적인 4xx / 재시도 불가 상태 코드
        _ => false,
    }
}
```

(`429`를 제외한) 4xx 응답은 보통 호출자 측의 영구적 오류를 의미하므로 재시도하지 마십시오.

## 3. 서킷 브레이커 {#3-circuit-breaker}

`CircuitBreaker`(`core.async.spawn_with`에 정의되어 있으며 `core.async`에서 재내보내기됨)는 `is_call_allowed`, `record_success`, `record_failure` 호출 시 상태 머신을 변경합니다(세 메서드 모두 `&mut self`를 받습니다). 태스크 간에 공유할 때는 `Shared<Mutex<CircuitBreaker>>`로 감싸고 `.await` 전에 반드시 잠금을 해제하십시오:

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig};
mount core.collections.list.{List};
mount core.sync.{Mutex};

let breaker = Shared.new(Mutex.new(CircuitBreaker.new(
    CircuitBreakerConfig.new(5, 30_000, 1),
)));

async fn call_breaker(b: &Mutex<CircuitBreaker>, url: &Text)
    -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let allowed = {
        let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
        guard.is_call_allowed()
    };
    if !allowed {
        return Result.Err(ServiceError.CircuitOpen);
    }

    match call_with_budget(url.clone()).await {
        Result.Ok(v) => {
            let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
            guard.record_success();
            Result.Ok(v)
        }
        Result.Err(e) => {
            let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
            guard.record_failure();
            Result.Err(e)
        }
    }
}
```

Weft HTTP 핸들러의 경우 `core.net.proxy.circuit_breaker.CircuitBreakerLayer`가 잠금 없는(lock-free) 원자적 미들웨어 래퍼(`CircuitBreakerLayer.new(5, 30_000, 2)` 또는 `CircuitBreakerLayer.default()`)를 제공합니다.

상태 머신:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N회 실패
    Open --> HalfOpen: 쿨다운 경과
    HalfOpen --> Closed: 성공
    HalfOpen --> Open: 실패
```

- **Closed**: 호출이 통과하며, 실패 시 `failure_count`가 증가합니다.
- **Open**: `reset_timeout_ms`가 경과할 때까지 호출이 즉시 실패(fail fast)합니다.
- **HalfOpen**: 최대 `half_open_max_calls`개의 시험 호출이 허용되며, 성공하면 **Closed**로 복귀하고 실패하면 다시 **Open**으로 전환됩니다.

`breaker.state()`와 `breaker.failure_count()`를 통해 언제든지 브레이커의 현재 `CircuitState`와 연속 실패 카운터를 확인하십시오(또는 `breaker.configuration()`을 통해 설정된 임계값을 확인하십시오).
`CircuitBreakerConfig.new(5, 30_000, 1)`은 5회 실패 후 차단하고, **HalfOpen**으로 전환하기 전까지 30초를 대기하며, 한 번에 하나의 시험 호출만 허용합니다.

## 4. 벌크헤드 — 격리 {#4-bulkhead-isolation}

벌크헤드는 느린 하위 시스템 하나가 정상 하위 시스템을 기아 상태에 빠뜨리는 것을 방지하는 동시성 상한선입니다. 비동기 코드에서는 `core.async.semaphore.AsyncSemaphore`를 사용하십시오(`core.sync.semaphore.Semaphore`는 스레드 블로킹 대응물입니다):

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database, QueryResult};
mount core.net.http.{Response};
mount core.net.weft.response_ext.{resp_json};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, ServiceError>;
}

async fn handle_request(
    sql: Text,
    db_sem: &AsyncSemaphore,
    ai_sem: &AsyncSemaphore,
) -> Result<Response, ServiceError>
    using [Database, Summarizer]
{
    let db_permit = db_sem.acquire().await.map_err(|_| ServiceError.Overloaded)?;
    let rows = Database.query(sql, List.new())
        .map_err(|msg| ServiceError.Database(msg))?;
    drop(db_permit);

    let ai_permit = ai_sem.acquire().await.map_err(|_| ServiceError.Overloaded)?;
    let summary = Summarizer.summarise(&rows).await?;
    drop(ai_permit);

    Result.Ok(resp_json(summary.to_json()))
}
```

`AsyncSemaphore`는 내부적으로 공유 상태를 관리하며, drop 시 허가증을 반납하는 RAII `SemaphorePermit`을 발급합니다. `db_sem`(예: 허가증 20개)과 `ai_sem`(예: 허가증 2개)을 격리하면 느린 요약 호출이 몰리더라도 데이터베이스 동시성이 고갈되지 않습니다.

## 5. 속도 제한기 {#5-rate-limiter}

`RateLimiter`(`core.net.proxy.rate_limit`)는 `RateDecision`을 반환하는 단일 동기 메서드를 가진 프로토콜입니다:

```verum
mount core.net.proxy.rate_limit.{RateDecision, RateLimiter, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

### 단일 키 토큰 버킷, 누수 버킷 및 슬라이딩 윈도우 {#single-key-token-bucket-leaky-bucket-and-sliding-window}

`TokenBucket.new(capacity, rate_per_s)`는 버스트 용량을 첫 번째 인자로, 보충 속도를 두 번째 인자로 받으므로 "버스트 10, 초당 100회"는 `TokenBucket.new(10_u64, 100_u64)`가 됩니다:

```verum
mount core.async.timer.{sleep};
mount core.net.http.{Request, Response};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.time.{Instant};

async fn outbound(req: Request, limiter: &mut TokenBucket)
    -> Result<Response, ServiceError>
    using [Http]
{
    match limiter.try_admit(1_u64, Instant.now()) {
        RateDecision.Admit        => Http.send(req).await.map_err(ServiceError.Http),
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // 호출자가 속도 조절 정책을 선택함
            Http.send(req).await.map_err(ServiceError.Http)
        }
    }
}
```

`try_admit`은 절대 태스크를 블로킹하거나 대기(park)시키지 않습니다. 버킷이 비어 있으면 `RateDecision.NotNow(Duration)`을 반환하여, 대기할지, 부하를 버릴지(shed load), HTTP `429`를 반환할지를 호출자가 결정하게 합니다. 비동기 태스크 간에 공유할 때는 `Shared<Mutex<TokenBucket>>`로 제한기를 보호하고 `sleep(wait).await` 전에 잠금을 해제하십시오.

`LeakyBucket.new(capacity, rate_per_s)`는 출력을 일정한 배출 속도로 평활화(smoothing)하며, `SlidingWindow.new(limit, window_ms)`는 `limit`을 초과하는 버스트 없이 엄격한 2-버킷 슬라이딩 윈도우 상한을 적용합니다.

### `KeyedRateLimiter`를 사용한 유계 키별 속도 제한 {#bounded-per-key-rate-limiting-with-keyedratelimiter}

IP별, 사용자별 또는 API 키별 할당량을 위해서는 `KeyedRateLimiter<K, L>`(`core.net.proxy.rate_limit`)가 키마다 제한기를 지연 인스턴스화하고 O(1) LRU 캐시(`DEFAULT_MAX_KEYS = 65_536`)로 메모리를 유계(bounded)로 유지합니다.

`KeyedRateLimiter.from_fn(builder, max_keys)`로 일반 빌더 함수를 전달하거나 `KeyedRateLimiter.new(factory)` / `KeyedRateLimiter.with_max_keys(factory, max_keys)`로 박싱된 `Heap<dyn LimiterFactory<L>>`를 전달하여 생성하십시오:

```verum
mount core.net.proxy.rate_limit.{
    CHEAP_COST, KeyedRateLimiter, RateDecision, TokenBucket,
};
mount core.time.{Instant};

fn build_tenant_limiter() -> KeyedRateLimiter<Text, TokenBucket> {
    KeyedRateLimiter.from_fn(
        || TokenBucket.new(20_u64, 100_u64),
        4_096,
    )
}

fn admit_tenant(
    limiters: &mut KeyedRateLimiter<Text, TokenBucket>,
    tenant_id: Text,
) -> RateDecision {
    limiters.try_admit(tenant_id, CHEAP_COST, Instant.now())
}
```

활성 키 테이블을 조회하고 관리하는 메서드는 다음과 같습니다:

| 메서드 | 용도 |
| --- | --- |
| `try_admit(key, cost, now)` | `key`를 허용하거나 거부하며, 제한기를 지연 생성하고 캐시가 가득 차면 가장 오래 사용되지 않은 키를 축출(evict)합니다. |
| `keys()` / `len()` | 현재 추적 중인 키의 수입니다. |
| `max_keys()` | 구성된 LRU 용량 상한입니다(`DEFAULT_MAX_KEYS`는 `65_536`). |
| `evictions()` | LRU 용량 압박으로 축출된 키의 누적 `UInt64` 횟수입니다. |
| `contains_key(&key)` | `key`가 현재 캐시되어 있는지 확인합니다. |
| `remove(&key)` / `clear()` | 특정 키를 명시적으로 제거하거나 캐시를 초기화합니다(`evictions()`는 보존됨). |

## 전체 스택 — 모든 요소 조합하기 {#the-full-stack-composing-everything}

```verum
mount core.async.{CircuitBreaker, timeout};
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.collections.list.{List};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.sync.{Mutex};
mount core.time.{Instant};

async fn resilient_call(
    url: &Text,
    breaker: &Mutex<CircuitBreaker>,
    limiter: &Mutex<TokenBucket>,
) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 5.secs())
        .with_max_attempts(3);

    loop {
        // 재시도를 포함한 각 시도에 대해 속도 제한 적용
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // 서킷 브레이커로 보호된 호출을 감싸는 시도별 타임아웃
        let attempt = match timeout(10.secs(), call_breaker(breaker, url)).await {
            Result.Ok(res) => res,
            Result.Err(_)  => Result.Err(ServiceError.Timeout),
        };

        match attempt {
            Result.Ok(bytes) => return Result.Ok(bytes),
            Result.Err(err) if !is_transient(&err) => return Result.Err(err),
            Result.Err(err) => match backoff.next_delay() {
                Maybe.Some(wait) => sleep(wait).await,
                Maybe.None       => return Result.Err(err),
            },
        }
    }
}
```

안쪽에서 바깥쪽 순서: **서킷 브레이커 → 시도별 타임아웃 → 재시도 → 속도 제한**. 매 시도마다 속도 제한기를 확인하면 재시도 폭풍이 발생해도 발신 예산 범위 내에 머무릅니다. 각 시도 주위에 `timeout`을 두면 매 시도가 독립적인 예산을 갖게 되며, 종단 간 단일 데드라인이 필요한 경우에는 `loop` 전체를 `timeout`으로 감싸십시오.

## 취소와의 원활한 협력 {#cancellation-plays-nicely}

다섯 가지 기본 요소는 모두 구조적 취소(structured cancellation)와 협력합니다:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// 타임아웃 시: 두 호출 모두 다음 .await 지점에서 깔끔하게 취소됩니다.
```

## 관측 가능성 {#observability}

표준 `Metrics` 컨텍스트(`core.context.standard.Metrics`)를 통해 회복탄력성 텔레메트리를 방출하십시오:

```verum
mount core.async.{CircuitBreaker, CircuitState};
mount core.context.standard.{Metrics};

fn report_breaker(breaker: &CircuitBreaker)
    using [Metrics]
{
    let state_code = match breaker.state {
        CircuitState.Closed   => 0.0,
        CircuitState.Open     => 1.0,
        CircuitState.HalfOpen => 2.0,
    };
    Metrics.gauge("upstream.breaker.state", state_code);
    Metrics.gauge("upstream.breaker.failures", breaker.failure_count as Float);
}
```

`try_admit`이 `RateDecision.NotNow(_)`를 반환하거나 재시도가 발생할 때마다 카운터를 증가시키고(`Metrics.increment("upstream.rate_limited")`), 카디널리티 포화를 조기에 포착하기 위해 `KeyedRateLimiter`의 `limiters.evictions()`를 모니터링하십시오. [`stdlib/context`](/ko/docs/stdlib/context)를 참고하십시오.

## 회복탄력성 코드 테스트 {#testing-resilience-code}

단위 테스트에서 실제 네트워크 트래픽 없이 브레이커 전이를 결정론적으로 검증하십시오:

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig, CircuitState};

@test
fn breaker_trips_after_five_failures() {
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(5, 30_000, 1));

    for _ in 0..5 {
        assert(breaker.is_call_allowed());
        breaker.record_failure();
    }

    assert(breaker.state is CircuitState.Open);
    assert(!breaker.is_call_allowed());
}
```

종단 간 비동기 테스트에서는 `provide Clock = mock_clock, Http = mock_http { ... }`(문 블록 형태)로 `Clock`과 `Http`의 스텁 구현을 설치하여, 실제 벽시계 대기(wall-clock sleep) 없이 데드라인과 실패 모드가 결정론적으로 동작하도록 하십시오.

## 함께 보기 {#see-also}

- **[`stdlib/async`](/ko/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`, `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[HTTP 클라이언트](/ko/docs/cookbook/http-client)** — 실제 요청에서의 재시도.
- **[HTTP 서버](/ko/docs/cookbook/http-server)** — 서버 측 배압(backpressure) 및 미들웨어 계층.
- **[TCP](/ko/docs/cookbook/tcp)** — 저수준 소켓 회복탄력성.
- **[스케줄러](/ko/docs/cookbook/scheduler)** — 태스크 수준에서의 벌크헤드 조합.
- **[성능](/ko/docs/guides/performance)** — 회복탄력성 대 꼬리 지연 시간(tail latency).
