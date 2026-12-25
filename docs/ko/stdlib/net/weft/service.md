---
sidebar_position: 2
title: "Service / Layer / ServiceBuilder"
description: "Weft 서비스의 준비 상태를 폴링하고, 퍼밋(permit)으로 요청을 디스패치하며, 참조 기반 레이어를 합성합니다."
locale: "ko"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "b74fd39e15df6c38"
slug: "/ko/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` {#core-net-weft-service}

`Service<Req, Resp>`는 `Req` 타입의 요청을 처리하고 `Result<Resp, Self.Error>`를 반환합니다. 구현자는 `poll_ready`와 `call`을 제공합니다. 애플리케이션 코드는 `ready`와 `Permit.dispatch`를 사용하여 각 호출 전에 처리 용량이 준비될 때까지 대기할 수 있습니다.

## 준비 상태 대기 및 디스패치 {#wait-for-readiness-and-dispatch}

| `poll_ready`의 반환값 | `ready`의 동작 |
| --- | --- |
| `Poll.Pending` | 웨이크업(waker)을 기다렸다가 서비스를 다시 폴링합니다. |
| `Poll.Ready(Result.Ok(()))` | 단일 요청을 위한 퍼밋(permit)을 반환합니다. |
| `Poll.Ready(Result.Err(error))` | 해당 오류를 반환하고 퓨처(future)를 완료합니다. |

`Poll.Pending`을 반환하는 서비스는 다음 폴링에서 진행할 수 있을 때 웨이크업이 발생하도록 예약합니다. 아래 예제는 첫 번째 폴링에서 즉시 재시도를 예약합니다. 큐 기반 서비스는 공간이 생길 때까지 웨이크업 핸들(waker)을 보관할 수 있습니다.

```verum
mount core.net.weft.service.{Service, Permit, ready};
mount core.async.poll.Poll;
mount core.async.waker.Context;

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

`Permit`과 `PollReadyFuture`는 `affine` 타입이며 `dispatch`는 해당 퍼밋을 소비합니다. 동일한 서비스에서 새 퍼밋을 요청하기 전에 기존 퍼밋의 사용을 완료하십시오. 컴파일러는 이동(move)된 퍼밋을 통한 두 번째 디스패치를 거부합니다. 호출자는 또한 별도의 `await` 표현식들 사이에서도 배타적 접근(exclusive access)을 유지해야 합니다. 이미 완료된 준비 상태 퓨처를 다시 폴링하면 패닉이 발생합니다.

## 레이어로 서비스 감싸기 {#wrap-a-service-with-a-layer}

`ServiceBuilder.new(inner)`는 내부 값의 소유권을 가져갑니다. `layer` 메서드는 `self`와 `L: Layer<S>`인 `&L` 타입의 레이어 인수를 받습니다. 이 메서드는 `layer.wrap(inner)`를 호출하고 `ServiceBuilder<L.Wrapped>`를 반환합니다. 연달아 호출할 때마다 직전 결과를 감싸며, `build()`는 최종 값을 반환합니다.

레이어는 자신의 상태에 대한 참조를 반환할 수 있습니다. 호출자는 결과가 사용되는 동안 해당 레이어가 살아 있도록 유지해야 합니다.

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};

type Setting is { value: Int };

implement Layer<Int> for Setting {
    type Wrapped = &Int;
    fn wrap(&self, inner: Int) -> &Int { &self.value }
}

fn setting_value(layer: &Setting) -> &Int {
    let builder: ServiceBuilder<Int> = ServiceBuilder.new(7);
    builder.layer(layer).build()
}
```

`Identity.new()`는 `wrap`이 내부 값을 변경 없이 그대로 반환하는 레이어를 제공합니다.

## 요청 마감 시간 설정 {#set-a-request-deadline}

`Handler`와 함께 `core.net.weft.timeout`의 `TimeoutLayer.ms(limit)`, `TimeoutLayer.secs(seconds)` 또는 `TimeoutLayer.new(duration)`을 사용하십시오. 레이어를 참조로 `ServiceBuilder.layer`에 전달하고 `build()`를 호출하여 `TimeoutHandler`(내부 핸들러를 `Shared<H>`로 감쌈)를 얻습니다. 각 요청은 새로운 마감 시간을 부여받습니다. 양수가 아닌 예산은 디스패치 전에 `WeftError.Timeout`을 반환합니다. 양수 기간은 필요한 경우 다음 정수 밀리초로 올림됩니다.

성공한 핸들러 응답은 상태 코드와 본문을 유지합니다. `WeftError.BadRequest`를 반환하는 핸들러는 `WeftError`의 `IntoResponse.into_route_result`가 프레임워크 오류를 `Result.Err`로 보존하므로 메시지를 그대로 유지합니다. 사용자 정의 오류는 자체 `IntoResponse` 구현을 사용하므로 상태 코드 422를 가진 응답은 해당 상태를 유지합니다. 만료된 요청은 `WeftError.Timeout`을 반환하며, 이는 HTTP 504로 매핑됩니다.

인터프리터는 요청 태스크와 그 자식 태스크들이 종료될 때까지 기다립니다. 일시 중단 지점(suspension point)은 대기 중인 핸들러를 인터럽트할 수 있습니다. 블로킹 코드나 인터럽트를 포착(catch)하는 핸들러는 대기 시간을 연장할 수 있습니다. 제네릭 요청 태스크의 네이티브 로워링(lowering)은 지원되지 않습니다.

## 관련 문서 {#related-documentation}

- Weft 요청 처리 및 추출기. [핸들러](./handler)
- 라우트 매칭 및 디스패치. [라우터](./router)
