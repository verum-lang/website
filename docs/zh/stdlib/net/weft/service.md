---
sidebar_position: 2
title: Service / Layer / ServiceBuilder
description: 轮询 Weft 服务的就绪状态、使用许可派发请求，并组合借用层。
locale: "zh"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "b74fd39e15df6c38"
slug: "/zh/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` {#core-net-weft-service}

`Service<Req, Resp>` 处理类型为 `Req` 的请求并返回 `Result<Resp, Self.Error>`。实现者提供 `poll_ready` 和 `call`。应用代码可以使用 `ready` 和 `Permit.dispatch` 在每次调用前等待容量就绪。

## 等待就绪并派发 {#wait-for-readiness-and-dispatch}

| `poll_ready` 的结果 | `ready` 的行为 |
| --- | --- |
| `Poll.Pending` | 等待唤醒器并再次轮询服务。 |
| `Poll.Ready(Result.Ok(()))` | 返回一个用于单个请求的许可。 |
| `Poll.Ready(Result.Err(error))` | 返回该错误并完成该 future。 |

返回 `Poll.Pending` 的服务会安排在后续轮询能够推进时进行唤醒。本示例在第一次轮询时调度立即重试。由队列支持的服务可以保留唤醒器，直到有可用空间为止。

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

`Permit` 和 `PollReadyFuture` 均为仿射（`affine`）类型，`dispatch` 会消耗其许可。在向同一服务请求另一个许可之前，请先用完当前许可。编译器会拒绝通过已移动的许可进行第二次派发。调用方还必须在跨越多个独立的 `await` 表达式时保持独占访问权。再次轮询已完成的就绪 future 会触发 panic。

## 使用层包装服务 {#wrap-a-service-with-a-layer}

`ServiceBuilder.new(inner)` 获取内部值的所有权。其 `layer` 方法接收 `self` 和一个类型为 `&L` 的层参数，其中 `L: Layer<S>`。它会调用 `layer.wrap(inner)` 并返回 `ServiceBuilder<L.Wrapped>`。每次连续调用都会包装前一次的结果。`build()` 返回最终值。

层可以返回对其自身状态的引用。调用方必须在使用结果期间保持该层存活。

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

`Identity.new()` 提供一个其 `wrap` 原封不动返回内部值的层。

## 设置请求截止时间 {#set-a-request-deadline}

将来自 `core.net.weft.timeout` 的 `TimeoutLayer.ms(limit)`、`TimeoutLayer.secs(seconds)` 或 `TimeoutLayer.new(duration)` 与 `Handler` 配合使用。按引用将该层传递给 `ServiceBuilder.layer`，然后调用 `build()` 以获取 `TimeoutHandler`（它将内部处理器包装在 `Shared<H>` 中）。每个请求都会获得一个新的截止时间。非正数预算会在派发前直接返回 `WeftError.Timeout`。必要时，正数持续时间会向上取整到下一个整毫秒。

成功的处理器响应会保留其状态码和响应体。返回 `WeftError.BadRequest` 的处理器会保留其消息，因为 `WeftError` 的 `IntoResponse.into_route_result` 会将框架错误保留为 `Result.Err`。自定义错误使用其 `IntoResponse` 实现，因此状态码为 422 的响应会保留该状态码。超时过期的请求会返回 `WeftError.Timeout`，并映射为 HTTP 504。

解释器会等待请求任务及其子任务完成。挂起点可以中断处于挂起状态的处理器。阻塞代码或捕获中断的处理器可能会延长等待时间。泛型请求任务的原生降级目前不可用。

## 相关文档 {#related-documentation}

- Weft 请求处理与提取器。[处理器](./handler)
- 路由匹配与派发。[路由器](./router)
