---
sidebar_position: 2
title: "Service / Layer / ServiceBuilder"
description: "Weft 서비스의 준비 상태를 폴링하고, 아핀 Permit으로 요청을 디스패치하며, 참조 대여 미들웨어 레이어를 합성하고, 요청별 타임아웃을 적용합니다."
status: partial
status_detail: "core-tests/net/weft/service가 인터프리터에서 통과하며 ServiceBuilder, Identity, Layer.wrap 및 TimeoutLayer 생성을 포괄합니다. 제네릭 ServiceBuilder.layer 연관 타입 디스패치와 네이티브 AOT 동등성은 별도의 검증이 필요합니다."
locale: "ko"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "88e30493c896063f"
slug: "/ko/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` & `core.net.weft.timeout` {#core-net-weft-service-core-net-weft-timeout}

`core.net.weft.service`는 Weft의 조합 가능한 요청 처리 프로토콜(`Service<Req, Resp>`
및 `Layer<Inner>`), 아핀 준비 상태 토큰(`Permit`), 그리고 플루언트 미들웨어
합성기(`ServiceBuilder<S>`)를 정의합니다. `core.net.weft.timeout`은 `Layer`
위에 요청별 마감 시한 강제(`TimeoutLayer`)를 구축합니다.

## 빠른 시작 {#quick-start}

`Identity`, 요청별 `TimeoutLayer`, 그리고 `ServiceBuilder`를 생성합니다:

```verum
mount core.net.weft.service.{Identity, ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};

fn main() {
    let _id = Identity.new();
    let _timeout = TimeoutLayer.ms(5_000);
    let built = ServiceBuilder.new(42).build();
    assert_eq(built, 42);
    print(f"weft service ok: {built}");
}
```

## `Service<Req, Resp>` 및 아핀 `Permit` {#service-and-affine-permit}

`Service<Req, Resp>`는 역압력 폴링(`poll_ready`)과 요청 실행(`call`)을 분리합니다:

```verum
public type Service<Req, Resp> is protocol {
    type Error;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Self.Error>>;
    async fn call(&mut self, req: Req) -> Result<Resp, Self.Error>;
};
```

애플리케이션 코드는 `poll_ready`와 `call`을 수동으로 호출하는 대신
`ready(&mut service).await?`를 통해 아핀 `Permit<S, Req, Resp>`를 획득해야
합니다. 아핀 타입 규칙은 각 준비 상태 허가가 최대 한 번의 `permit.dispatch(req).await`만
승인하도록 정적으로 보장합니다.

| `poll_ready`의 반환값 | `ready(&mut svc)`의 동작 |
| --- | --- |
| `Poll.Pending` | 등록된 웨이크업(waker)이 알릴 때까지 일시 중단하고 다시 폴링합니다 |
| `Poll.Ready(Result.Ok(()))` | 한 번의 `dispatch`를 승인하는 `Result.Ok(permit)`로 완료됩니다 |
| `Poll.Ready(Result.Err(error))` | `Result.Err(error)`로 완료됩니다 |

```verum
mount core.net.weft.service.{Service, Permit, ready};
mount core.async.poll.{Poll};
mount core.async.waker.{Context};

type Counter is { polls: Int, total: Int };

implement Service<Int, Int> for Counter {
    type Error = Int;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Int>> {
        self.polls = self.polls + 1;
        if self.polls == 1 {
            cx.waker().wake_by_ref();
            return Poll.Pending;
        }
        Poll.Ready(Result.Ok(()))
    }

    async fn call(&mut self, amount: Int) -> Result<Int, Int> {
        self.total = self.total + amount;
        Result.Ok(self.total)
    }
}

async fn add(counter: &mut Counter, amount: Int) -> Result<Int, Int> {
    let permit: Permit<Counter, Int, Int> = ready<Counter, Int, Int>(counter).await?;
    permit.dispatch(amount).await
}
```

- `Permit`과 `PollReadyFuture`는 `affine`입니다. `dispatch`에서 `permit`을
  소비하면 `&mut S` 대여가 해제되므로 이후 새로운 퍼밋을 요청할 수 있습니다.
- 이미 `Poll.Ready`를 반환한 `PollReadyFuture`를 다시 폴링하면 패닉합니다.

## `Layer<Inner>`, `ServiceBuilder<S>` 및 `Identity` {#layer-servicebuilder-and-identity}

```verum
public type Layer<Inner> is protocol {
    type Wrapped;
    fn wrap(&self, inner: Inner) -> Self.Wrapped;
};

public type ServiceBuilder<S> is {
    inner: S,
};

implement<S> ServiceBuilder<S> {
    public fn new(svc: S) -> ServiceBuilder<S>;
    public fn layer<L: Layer<S>>(self, layer: &L) -> ServiceBuilder<L.Wrapped>;
    public fn build(self) -> S;
}
```

주요 합성 규칙:

- **`ServiceBuilder.layer`는 `&L`을 대여합니다**: `layer`를 값으로 이동시키는
  대신 `&layer`를 전달하십시오. 사용자 정의 `Layer`가 `&self`를 대여하는 래퍼를
  반환한다면, 호출자는 빌드된 서비스의 수명 동안 해당 레이어를 살아 있는 상태로
  유지해야 합니다. 표준 레이어는 소유된 `'static` 래퍼를 생성합니다: 상태 저장
  레이어(`RateLimitLayer`, `ConcurrencyLimitLayer`, `SpiffeAuthLayer`, 그리고
  `core.net.proxy`의 `CircuitBreakerLayer` 및 `RetryLayer`)는 내부 `Shared<...>`
  핸들을 복제하며(`RetryLayer`는 선택적 재시도 예산이 구성된 경우 해당 예산도 복제),
  `TimeoutLayer`는 자신의 `Duration`을 복사하고 `wrap` 내부에서 `inner`를
  `Shared.new(inner)`로 감쌉니다.
- **안에서 밖으로 감싸기**: `.layer(&a).layer(&b)`는 `inner`를 먼저 `a`로
  감싸고 그 결과를 `b`로 감싸므로, 인바운드 요청에서는 `b`가 먼저 실행되고
  `a`가 가장 안쪽 핸들러에 더 가깝게 실행됩니다.
- **`Identity.new()`**: 내부 서비스를 변경 없이 그대로 통과시키며, 조건부
  미들웨어 스택을 구성할 때 유용합니다.

### 참조 대여 레이어 예제 {#borrowing-layer-example}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};

type Setting is { value: Int };

implement Layer<Int> for Setting {
    type Wrapped = &Int;
    fn wrap(&self, _inner: Int) -> &Int { &self.value }
}

fn setting_value(layer: &Setting) -> &Int {
    let builder: ServiceBuilder<Int> = ServiceBuilder.new(7);
    builder.layer(layer).build()
}
```

## 서버 종합 예제: `TimeoutLayer`로 미들웨어 합성하기 {#worked-server-example-composing-middleware-with-timeoutlayer}

이 예제는 `Router`를 `RateLimitLayer`, `TimeoutLayer`, `LoadShedLayer`로
감싼 다음 `WeftApp`으로 바인딩합니다:

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.backpressure.{RateLimitLayer, LoadShedLayer};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};

type PingHandler is ();

implement Handler for PingHandler {
    type Error = WeftError;

    async fn handle(&self, _req: WeftRequest) -> Result<Response, WeftError> {
        Result.Ok(resp_text("pong"))
    }
}

async fn run_server() -> Result<(), Text> {
    let router = Router.new()
        .route("/ping", Method.Get, PingHandler);

    let rate_limit = RateLimitLayer.new(500, 50);
    let timeout = TimeoutLayer.ms(2_000);
    let load_shed = LoadShedLayer.with_retry_after(2);

    // 인바운드 순서: load_shed -> timeout -> rate_limit -> router.
    let app = ServiceBuilder.new(router)
        .layer(&rate_limit)
        .layer(&timeout)
        .layer(&load_shed)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## 요청별 마감 시한 (`core.net.weft.timeout`) {#set-a-request-deadline}

`TimeoutLayer.ms(millis)`, `TimeoutLayer.secs(seconds)`, 및
`TimeoutLayer.new(duration)`은 모든 `Handler`를 `TimeoutHandler<H>`로
감쌉니다(내부 핸들러를 `Shared<H>`에 저장).

- 각 요청은 새로운 마감 시한을 받습니다. 양수가 아닌 기간(duration)은
  디스패치 전에 즉시 `WeftError.Timeout`을 반환합니다. 양수 기간은 필요시
  다음 정수 밀리초로 올림됩니다.
- `WeftError`(예: `WeftError.BadRequest`)를 반환하는 핸들러는
  `IntoResponse.into_route_result`를 통해 오류를 보존합니다. 사용자 정의
  오류는 자신의 `IntoResponse` 구현을 통해 렌더링됩니다(예: HTTP 422 유지).
  만료된 마감 시한은 `WeftError.Timeout`(HTTP 504)을 반환합니다.
- 인터프리터에서는 타임아웃 레이어가 요청 태스크와 그 자식 태스크들이
  완료될 때까지 기다립니다. 일시 중단 지점에서는 인터럽트를 관찰하지만,
  양보(yield)하지 않는 블로킹 코드는 대기 시간을 연장시킬 수 있습니다.
  제네릭 타임아웃 태스크의 네이티브 로어링은 현재 사용할 수 없습니다.

## 함께 보기 {#see-also}

- [핸들러 및 FromRequest 추출기](./handler)
- [라우터](./router)
- [역압력 제어 및 부하 차단](./backpressure)
- [오류 모델](./error)
