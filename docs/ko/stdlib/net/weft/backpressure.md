---
sidebar_position: 10
title: "백프레셔 및 부하 차단"
description: "ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer(Vegas), CoDelLayer(체류 시간 수락 제어) 및 테넌트 공정 WfqLayer."
status: unverified
status_detail: "ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, CoDelLayer, WfqLayer 및 AdaptiveConcurrencyLayer가 core.net.weft.{backpressure, adaptive}에 구현되어 있으며, INVENTORY.md에 하위 모듈별 전용 적합성 행은 아직 없습니다."
locale: "ko"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "ee57b7fb2ebf74f8"
slug: "/ko/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` & `core.net.weft.adaptive` {#core-net-weft-backpressure-core-net-weft-adaptive}

Weft는 세 가지 축 전반에 걸쳐 명시적이고 타입이 지정된 백프레셔(backpressure)를 적용합니다:

| 축 | 계층 | 메커니즘 |
| --- | --- | --- |
| 1. 수락 제어 미들웨어 | `core.net.weft.{backpressure, adaptive}` | 세마포어, CAS 토큰 버킷, Vegas 제한, CoDel 체류 게이트 또는 테넌트 WFQ를 통한 빠른 실패 `WeftError.Overloaded` (HTTP 503) |
| 2. 서비스 준비 상태 및 유계 큐 | `core.net.weft.service`, `core.async` | `Service.poll_ready` / 아핀 `Permit` 및 유계 채널 |
| 3. 전송 흐름 제어 | `core.net.{tcp, http2, quic}` | TCP 수신 윈도우, HTTP/2 `WINDOW_UPDATE`, QUIC 스트림/연결 크레딧 |

`ConcurrencyLimitLayer`, `RateLimitLayer`, `CoDelLayer`, `WfqLayer` 및 `AdaptiveConcurrencyLayer`는 `H.Error: From<WeftError>`인 `H: Handler`에 대해 `Layer<H>`를 구현하며, 초과 트래픽을 `WeftError.Overloaded`(`WeftErrorCategory.ErrTransient`, HTTP `503 Service Unavailable`)로 거부합니다. `LoadShedLayer`는 모든 `H: Handler`(`From<WeftError>` 바운드 없음)에 대해 `Layer<H>`를 구현하며, 직접 `WeftError.Overloaded`를 방출하지 않고 `Result.Ok` `503` 응답에 `retry-after` 헤더를 기록합니다. 각 계층은 `H`를 대응하는 공개 핸들러 타입(`ConcurrencyLimitHandler<H>`, `RateLimitHandler<H>`, `LoadShedHandler<H>`, `AdaptiveConcurrencyHandler<H>`, `CoDelHandler<H>`, `WfqHandler<H>`)으로 감쌉니다.

## 빠른 시작 {#quick-start}

메모리에서 직접 `RateLimitLayer`, `LoadShedLayer`, 그리고 Vegas `AdaptiveConcurrencyLayer` 수락 제어를 실행합니다:

```verum
mount core.net.weft.backpressure.{LoadShedLayer, RateLimitLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};

fn main() {
    let limiter = RateLimitLayer.new(100, 2);
    assert(limiter.try_consume());
    assert(limiter.try_consume());
    assert(!limiter.try_consume());

    let shed = LoadShedLayer.with_retry_after(5);
    assert_eq(shed.retry_after_seconds, 5);
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 64);
    assert_eq(vegas.current_limit(), 16);
    assert_eq(vegas.current_inflight(), 0);
    print(f"weft backpressure ok: limit={vegas.current_limit()}, inflight={vegas.current_inflight()}\n");
}
```

## `ConcurrencyLimitLayer` {#concurrencylimitlayer}

`core.sync.Semaphore`를 사용하여 동시 진행 중인 `handle` 호출 수에 엄격한 상한을 적용합니다:

```verum
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> }; // 비공개 필드

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

`ConcurrencyLimitHandler.handle`은 논블로킹 `permits.try_acquire_guard()`를 호출합니다.
퍼밋이 소진되면 무기한 대기하는 대신 `WeftError.Overloaded`로 즉시 실패합니다.
세마포어 가드는 내부 핸들러가 완료되면 자동으로 해제됩니다.

## `RateLimitLayer` {#ratelimitlayer}

동시 요청 간에 공유되는 잠금 없는(lock-free) 원자적 토큰 버킷 속도 제한기입니다:

```verum
public type RateLimitLayer is { state: Shared<TokenBucket> }; // 비공개 필드 (`TokenBucket`은 내부 타입)

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
    public fn try_consume(&self) -> Bool;
}
```

- 하위 토큰 예비량(`tokens * 1000`)을 저장하고 `MemoryOrdering.AcqRel` / `Acquire`를 사용하는 CAS 루프로 리필하므로 리필 중 동시 인출이 절대 손실되지 않습니다.
- `try_consume()`가 `false`를 반환하면 `RateLimitHandler`는 `WeftError.Overloaded`로 즉시 실패합니다.
- 핸들러 태스크 전반에서 제한기를 공유할 때는(단일 소유자 `&mut self`인 `core.net.proxy.rate_limit.TokenBucket` 대신) 항상 `RateLimitLayer`를 우선 사용하십시오.

## `LoadShedLayer` {#loadshedlayer}

다운스트림 핸들러가 방출한 `Result.Ok` HTTP `503` 응답에 `retry-after` 응답 헤더(초 단위)를 기록합니다(`Result.Err` 값은 변경 없이 통과합니다):

```verum
public type LoadShedLayer is {
    public retry_after_seconds: Int,
};

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // 고유 생성자 (1초)
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

## `AdaptiveConcurrencyLayer` (Vegas) {#adaptiveconcurrencylayer-vegas}

TCP Vegas 혼잡 제어 알고리즘을 기반으로 하는 `core.net.weft.adaptive`의 자동 조정 동시성 제한입니다:

```verum
public type AdaptiveConcurrencyLayer is { /* 불투명 타입 */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas(initial: Int, min_limit: Int, max_limit: Int) -> AdaptiveConcurrencyLayer;
    public fn default() -> AdaptiveConcurrencyLayer;
    public fn current_limit(&self) -> Int;
    public fn current_inflight(&self) -> Int;
}
```

현재 RTT 대비 관측된 최소 RTT를 추적합니다. 지연 시간이 상승하면(다운스트림 큐잉 발생 의미)
동시성 제한을 `min_limit` 쪽으로 좁히고, 지연 시간이 최솟값 부근에 머무르면 `max_limit` 쪽으로 넓힙니다.

## `CoDelLayer` — 체류 시간 수락 제어 (RFC 8289) {#codellayer-sojourn-time-admission-rfc-8289}

애플리케이션 계층 Controlled Delay 수락 제어입니다:

```verum
// 모든 필드는 비공개입니다 (`CoDelState`는 내부 타입).
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // 목표 5 ms, 간격 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
    public fn should_drop(&self, sojourn_ms: Int) -> Bool;
}
```

- `CoDelHandler`는 `x-weft-submitted-at`(`core.net.weft.connection.serve_http1` 및 `core.net.weft.http3`이 기록)을 읽어 밀리초 단위 체류 시간을 계산합니다.
- 각 슬라이딩 `interval_ms` 윈도우 동안 관측된 최소 체류 시간을 추적합니다. 윈도우 최솟값이 `target_ms`를 초과하면 CoDel은 드롭 모드로 진입하여 윈도우 최솟값이 `target_ms` 이하로 돌아올 때까지 준선형 제어 간격 `interval_ms / sqrt(drop_count)`로 `WeftError.Overloaded`를 반환하며 요청을 거부합니다.

## `WfqLayer` — 테넌트 공정 적자 라운드 로빈 {#wfqlayer-tenant-fair-deficit-round-robin}

`WfqLayer`는 테넌트 전반에 걸쳐 O(1) 적자 라운드 로빈(deficit round-robin) 수락 제어를 제공합니다:

```verum
implement WfqLayer {
    public fn new() -> WfqLayer;                             // 기본 퀀텀 1000 us
    public fn with_quantum_us(quantum: Int) -> WfqLayer;
    public fn register_tenant(&self, name: Text, weight: Int);
    public fn admit(&self, tenant: &Text, cost_us: Int) -> Bool;
}
```

- `register_tenant(name, weight)`는 소유된 `Text`를 받아 누적 적자 잔액을 유지하면서 테넌트의 양의 가중치를 추가하거나 갱신합니다.
- `admit(&tenant, cost_us)`는 `&Text`를 빌려 `quantum_us * weight`를 적립하고 잔액이 양의 `cost_us`를 충당하면 요청을 수락하며 단일 원자적 CAS 갱신으로 `cost_us`를 차감합니다. 양수가 아닌 비용은 거부됩니다.
- `WfqHandler`는 `x-weft-tenant`(기본값 `_default`; `_default` 슬롯이 등록되지 않은 경우 양의 비용을 가진 미등록 테넌트는 통과)와 `x-weft-cost-us`(기본값 `quantum_us`)를 읽고, 거부 시 `WeftError.Overloaded`를 반환합니다.

## 합성 예제 {#composition-example}

각 계층을 `ServiceBuilder.layer`에 **참조로**(`&layer`) 전달하십시오. `LoadShedLayer`는 `Result.Ok` `503` 응답에만 `retry-after`를 기록하며, `WfqLayer`, `CoDelLayer` 또는 `AdaptiveConcurrencyLayer`가 반환한 `Result.Err(WeftError.Overloaded)`는 먼저 `Response`로 렌더링하지 않으면 `LoadShedHandler`를 변경 없이 통과한다는 점에 유의하십시오:

```verum
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.backpressure.{WfqLayer, CoDelLayer, LoadShedLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};
mount core.net.weft.handler.{Handler};
mount core.net.weft.error.{WeftError};

fn wrap_edge<H: Handler<Error = WeftError>>(handler: H) {
    let wfq = WfqLayer.new();
    wfq.register_tenant("gold", 4);
    wfq.register_tenant("_default", 1);

    let codel = CoDelLayer.new();
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 256);
    let shed = LoadShedLayer.with_retry_after(2);

    // 인바운드 실행 순서: shed -> vegas -> codel -> wfq -> handler.
    let _svc = ServiceBuilder.new(handler)
        .layer(&wfq)
        .layer(&codel)
        .layer(&vegas)
        .layer(&shed)
        .build();
}
```

## 커스텀 핸들러 루프에서의 `select biased` {#select-biased-in-custom-handler-loops}

커스텀 우선순위 기반 이벤트 루프를 작성할 때 `select biased`는 선언 순서대로 분기(arm)를 폴링합니다(일반 `select`는 공정성을 위해 준비된 분기를 무작위화함):

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    _ = sleep_ms(100).await => continue,
}
```

## 알려진 제한 사항 {#known-limitations}

- 요청 헤더를 통한 우선순위 인식 부하 차단은 아직 `LoadShedLayer`에 구현되지 않았습니다(모든 요청을 동일하게 취급).
- 테넌트 간 SLA 선점은 `WfqLayer`에 구현되지 않았습니다.

## 함께 보기 {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [연결 — HTTP/1.1 파이프라인](./connection)
- [오류 모델](./error)
- [`core.net.proxy`](/ko/docs/stdlib/proxy) — 독립형 속도 제한기, 서킷 브레이커 및 재시도 예산.
