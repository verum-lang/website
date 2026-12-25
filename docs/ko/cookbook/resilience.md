---
title: 타임아웃, 재시도, 서킷 브레이커, 벌크헤드
description: 불안정한 원격 서비스에 맞서 우아하게 실패를 처리하기 위한 패턴.
locale: "ko"
canonicalId: "cookbook/resilience"
canonicalSha256: "b90cf00b25183310"
slug: "/ko/docs/cookbook/resilience"
---

# 회복탄력성 {#resilience}

견고한 클라이언트를 위해 다섯 가지 기본 요소가 조합됩니다:

- **타임아웃(Timeout)** — 일정 시간이 지나면 포기합니다.
- **재시도(Retry)** — 백오프 후 다시 시도합니다.
- **서킷 브레이커(Circuit breaker)** — 비정상적인 서비스에 요청을 쏟아붓는 것을 중단합니다.
- **벌크헤드(Bulkhead)** — 실패하는 하위 시스템을 정상 하위 시스템으로부터 격리합니다.
- **속도 제한기(Rate limiter)** — 발신 요청 빈도를 제한합니다.

이 페이지에서는 각 요소를 개별적으로 살펴본 뒤, 이를 함께 쌓아 조합하는 방법을 보여줍니다.

## 1. 타임아웃 {#1-timeouts}

```verum
mount core.async.{timeout};
mount core.net.http.{HttpError, Response};
mount core.net.url.{Url};

async fn call_with_budget(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    match timeout(5.secs(), Http.get(url)).await {
        Result.Ok(Result.Ok(resp)) => resp.body().await.map_err(Error.from),
        Result.Ok(Result.Err(e))   => Result.Err(Error.from(e)),
        Result.Err(_)              => Result.Err(Error.Timeout),
    }
}
```

`timeout(duration, future)`는 `duration` 내에 내부 퓨처가 완료되지 않으면 취소하고 `Result<F.Output, TimeoutError>`를 반환합니다. 취소는 협력적(cooperative)으로 동작하며, 내부 퓨처의 `.await` 지점에서 취소가 실행됩니다.

### 데드라인 전파 {#deadline-propagation}

**데드라인(deadline)**은 호출마다 새로 부여하는 타임아웃이 아니라, 전체 호출 체인이 완료되어야 하는 절대 시각을 의미합니다. RPC 체인에서 유용합니다:

```verum
mount core.async.{timeout};
mount core.context.standard.{Clock, Database};
mount core.time.{Duration, Instant};

context Deadline {
    fn get() -> Instant;
}

async fn handle(req: Request) -> Result<Response, Error>
    using [Database, Clock]
{
    let budget = parse_timeout_header(&req.headers).unwrap_or(3.secs());
    let deadline = Clock.now() + budget;

    provide Deadline = deadline in {
        let user = lookup_user(req.id).await?;      // 데드라인을 확인함
        let orders = fetch_orders(user.id).await?;  // 데드라인을 확인함
        Result.Ok(compose(user, orders))
    }
}

async fn fetch_orders(uid: UserId) -> Result<List<Order>, Error>
    using [Database, Clock, Deadline]
{
    let remaining = Deadline.get() - Clock.now();
    if remaining <= Duration.zero() {
        return Result.Err(Error.Deadline);
    }
    match timeout(remaining, query_orders(uid)).await {
        Result.Ok(res) => res,
        Result.Err(_)  => Result.Err(Error.Deadline),
    }
}
```

`Deadline` 컨텍스트는 단일 예산을 중첩된 호출 전반에 분배합니다. 가장 바깥쪽 호출이 이를 설정하고, 모든 내부 호출이 이를 준수합니다.

## 2. 지수 백오프 재시도 {#2-retry-with-exponential-backoff}

비동기 연산에는 `core.async.backoff.Backoff`를 `core.async.timer.sleep`과 함께 사용하십시오:

```verum
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};

async fn robust(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 10.secs())
        .with_max_attempts(5);

    loop {
        match fetch_body(url).await {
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

`Backoff.exponential_full_jitter` 또는 `Backoff.exponential_decorrelated`(동기 재시도에서는 `RetryBackoff.ExponentialJitter`)를 우선 사용하십시오. 지터가 없으면 같은 순간에 실패한 *N*개의 클라이언트가 모두 같은 순간에 재시도하여 서버에 부하가 집중됩니다. 지터를 적용하면 각 클라이언트가 시간 창 전체에 재시도를 분산시킵니다.

### 재시도 술어 {#retry-predicate}

재시도 횟수를 소진하지 않고 영구 실패에서 빠르게 실패하도록 오류를 필터링하십시오:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Http(HttpError.Timeout) => true,
        Error.Http(HttpError.ConnectionFailed(_)) => true,
        Error.Http(HttpError.IoFailure(_)) => true,
        Error.Status(429 | 502 | 503 | 504) => true,
        Error.Status(_) => false,     // 영구적인 4xx / 재시도 불가 상태 코드
        _ => false,
    }
}
```

(429를 제외한) 4xx 응답은 보통 호출자 측의 영구적 버그를 의미하므로 재시도하지 마십시오.

## 3. 서킷 브레이커 {#3-circuit-breaker}

`CircuitBreaker`(`core.async.spawn_with`에 정의되어 있으며 `core.async`에서 재내보내기됨)는 `is_call_allowed`, `record_success`, `record_failure` 호출 시 상태 머신을 변경합니다(세 메서드 모두 `&mut self`를 받습니다). 태스크 간에 공유할 때는 `Shared<Mutex<CircuitBreaker>>`로 감싸고 `.await` 전에 반드시 잠금을 해제하십시오:

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig};
mount core.sync.{Mutex};

let breaker = Shared.new(Mutex.new(CircuitBreaker.new(
    CircuitBreakerConfig.new(5, 30_000, 1),
)));

async fn call_breaker(b: &Mutex<CircuitBreaker>, url: &Url)
    -> Result<Bytes, Error>
    using [Http]
{
    let allowed = {
        let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
        guard.is_call_allowed()
    };
    if !allowed {
        return Result.Err(Error.CircuitOpen);
    }

    match fetch_body(url).await {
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

SLO에 맞게 임곗값을 조정하십시오. `CircuitBreakerConfig.new(5, 30_000, 1)`은 5회 실패 후 차단하고, **HalfOpen**으로 전환하기 전까지 30초를 대기하며, 한 번에 하나의 시험 호출만 허용합니다.

## 4. 벌크헤드 — 격리 {#4-bulkhead-isolation}

벌크헤드는 하나의 하위 시스템이 모든 자원을 고갈시키는 것을 방지하는 동시성 상한선입니다. 비동기 코드에서는 `core.async.semaphore.AsyncSemaphore`를 사용하십시오(`core.sync.semaphore.Semaphore`는 스레드 블로킹 대응물입니다):

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, Error>;
}

let db_sem = AsyncSemaphore.new(20);    // 동시 실행 DB 호출 최대 20개
let ai_sem = AsyncSemaphore.new(2);     // AI 호출 최대 2개(고비용)

async fn handle_request(
    sql: Text,
    db_sem: &AsyncSemaphore,
    ai_sem: &AsyncSemaphore,
) -> Result<Response, Error>
    using [Database, Summarizer]
{
    let db_permit = db_sem.acquire().await.map_err(|_| Error.Overloaded)?;
    let rows = Database.query(sql, List.new()).map_err(Error.from)?;
    drop(db_permit);

    let ai_permit = ai_sem.acquire().await.map_err(|_| Error.Overloaded)?;
    let summary = Summarizer.summarise(&rows).await?;
    drop(ai_permit);

    Result.Ok(Response.new(summary))
}
```

`AsyncSemaphore`는 이미 내부적으로 공유 상태를 관리하며, drop 시 허가증을 반납하는 RAII `SemaphorePermit`을 발급합니다. `ai_sem`이 없으면 느린 요약 호출이 몰릴 때 데이터베이스 핸들러가 기아 상태에 빠질 수 있습니다. `ai_sem`을 두면 초과 호출은 허가증을 기다리는 동안 데이터베이스 측 응답성이 유지됩니다.

## 5. 속도 제한기 {#5-rate-limiter}

`RateLimiter`는 단일 동기 메서드를 가진 프로토콜이며, 표준 라이브러리는 `core.net.proxy.rate_limit`에서 구체적인 구현을 제공합니다:

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)`는 버스트 용량을 첫 번째 인자로, 보충 속도를 두 번째 인자로 받으므로 "버스트 10, 초당 100회"는 `TokenBucket.new(10_u64, 100_u64)`가 됩니다:

```verum
mount core.async.timer.{sleep};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.time.{Instant};

let mut limiter = TokenBucket.new(10_u64, 100_u64);

async fn outbound(req: &Request, limiter: &mut TokenBucket)
    -> Result<Response, Error>
    using [Http]
{
    match limiter.try_admit(1_u64, Instant.now()) {
        RateDecision.Admit        => Http.send(req).await,
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // 호출자가 속도 조절 정책을 선택함
            Http.send(req).await
        }
    }
}
```

`try_admit`은 순수한 판단 연산이므로 절대 블로킹하거나, 큐에 넣거나, 태스크를 대기(park)시키지 않습니다. 버킷이 비어 있으면 다음 토큰을 사용할 수 있을 때까지의 시간을 담은 `RateDecision.NotNow(Duration)`을 반환하므로, 대기할지, 부하를 버릴지(shed load), HTTP 429로 즉시 실패할지를 호출자가 결정합니다. 비동기 태스크 간에 공유할 때는 `Shared<Mutex<TokenBucket>>`로 보호하고 `sleep(wait).await` 전에 잠금을 해제하십시오.

`LeakyBucket.new(capacity, rate_per_s)`와 `SlidingWindow.new(limit, window_ms)`는 각각 출력 평활화(output smoothing)와 슬라이딩 윈도우 카운팅을 위해 동일한 프로토콜을 구현하며, `KeyedRateLimiter`는 키별로 제한기를 분산 관리합니다.

## 전체 스택 — 모든 요소 조합하기 {#the-full-stack-composing-everything}

```verum
mount core.async.{CircuitBreaker, timeout};
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.sync.{Mutex};
mount core.time.{Instant};

async fn resilient_call(
    url: &Url,
    breaker: &Mutex<CircuitBreaker>,
    limiter: &Mutex<TokenBucket>,
) -> Result<Bytes, Error>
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
            Result.Err(_)  => Result.Err(Error.Timeout),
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

안쪽에서 바깥쪽 순서: **서킷 브레이커 → 시도별 타임아웃 → 재시도 → 속도 제한**. 매 시도마다 속도 제한기를 확인하면 재시도 폭풍이 발생해도 발신 예산 범위 내에 머무릅니다. 각 시도 주위에 `timeout`을 두면 매 시도가 독립적인 예산을 갖게 되며, 종단 간 단일 데드라인이 필요한 경우에는 대신 `loop` 전체를 `timeout`으로 감싸십시오.

## 취소와의 원활한 협력 {#cancellation-plays-nicely}

다섯 가지 기본 요소는 모두 Verum의 구조적 취소(structured cancellation)와 협력합니다:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// 타임아웃 시: 두 호출 모두 취소되며, sleep, 타임아웃, 재시도는
// 다음 .await 지점에서 취소를 준수합니다.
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

`try_admit`이 `RateDecision.NotNow(_)`를 반환하거나 재시도가 발생할 때마다 카운터를 증가시키고(`Metrics.increment("upstream.rate_limited")`), `Metrics`를 대시보드 익스포터로 라우팅하십시오([`stdlib/context`](/ko/docs/stdlib/context) 참고).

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

종단 간 비동기 테스트에서는 `provide ... in { ... }`을 통해 `Clock`과 `Http`의 스텁 구현을 제공하여 실제 벽시계 대기(wall-clock sleep) 없이 데드라인과 실패 모드를 재현할 수 있습니다.

## 함께 보기 {#see-also}

- **[`stdlib/async`](/ko/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`, `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[HTTP 클라이언트](/ko/docs/cookbook/http-client)** — 실제 요청에서의 재시도.
- **[TCP](/ko/docs/cookbook/tcp)** — 저수준 소켓 회복탄력성.
- **[스케줄러](/ko/docs/cookbook/scheduler)** — 태스크 수준에서의 벌크헤드 조합.
- **[성능](/ko/docs/guides/performance)** — 회복탄력성 대 꼬리 지연 시간(tail latency).
