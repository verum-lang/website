---
sidebar_position: 2
title: "Service / Layer / ServiceBuilder"
description: "轮询 Weft 服务的就绪状态、使用仿射 Permit 派发请求、组合借用中间件层，以及设置单请求超时。"
status: partial
status_detail: "core-tests/net/weft/service 已在解释器下通过，涵盖 ServiceBuilder、Identity、Layer.wrap 与 TimeoutLayer 的构造；泛型 ServiceBuilder.layer 关联类型分派以及原生 AOT 对等性需要单独验证。"
locale: "zh"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "88e30493c896063f"
slug: "/zh/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` 与 `core.net.weft.timeout` {#core-net-weft-service-core-net-weft-timeout}

`core.net.weft.service` 定义了 Weft 的可组合请求处理协议（`Service<Req, Resp>` 与 `Layer<Inner>`）、仿射就绪令牌（`Permit`）以及流式中间件组合器（`ServiceBuilder<S>`）。`core.net.weft.timeout` 基于 `Layer` 构建了单请求截止时间强制执行器（`TimeoutLayer`）。

## 快速开始 {#quick-start}

构造 `Identity`、单请求 `TimeoutLayer` 与 `ServiceBuilder`：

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

## `Service<Req, Resp>` 与仿射 `Permit` {#service-and-affine-permit}

`Service<Req, Resp>` 将背压轮询（`poll_ready`）与请求执行（`call`）解耦：

```verum
public type Service<Req, Resp> is protocol {
    type Error;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Self.Error>>;
    async fn call(&mut self, req: Req) -> Result<Resp, Self.Error>;
};
```

应用代码应通过 `ready(&mut service).await?` 获取仿射 `Permit<S, Req, Resp>`，而不是手动调用 `poll_ready` 和 `call`。仿射类型规则在静态层面保证每次就绪授权至多只允许一次 `permit.dispatch(req).await`。

| `poll_ready` 的结果 | `ready(&mut svc)` 的行为 |
| --- | --- |
| `Poll.Pending` | 挂起，直到已注册的唤醒器通知并再次轮询 |
| `Poll.Ready(Result.Ok(()))` | 解析为 `Result.Ok(permit)`，授权一次 `dispatch` |
| `Poll.Ready(Result.Err(error))` | 以 `Result.Err(error)` 完成 |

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

- `Permit` 与 `PollReadyFuture` 均为 `affine`；在 `dispatch` 中消耗 `permit` 会释放 `&mut S` 借用，从而允许随后请求新的许可。
- 在 `PollReadyFuture` 返回 `Poll.Ready` 之后再次轮询它会触发 panic。

## `Layer<Inner>`、`ServiceBuilder<S>` 与 `Identity` {#layer-servicebuilder-and-identity}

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

核心组合规则：

- **`ServiceBuilder.layer` 借用 `&L`**：请传入 `&layer`，而不是按值移动 `layer`。若自定义 `Layer` 返回了借用 `&self` 的包装器，调用方必须确保该层在所构建服务的整个生命周期内保持存活。标准层会生成拥有所有权的 `'static` 包装器：有状态层（`RateLimitLayer`、`ConcurrencyLimitLayer`、`SpiffeAuthLayer`，以及 `core.net.proxy` 中的 `CircuitBreakerLayer` 和 `RetryLayer`）会克隆内部的 `Shared<...>` 句柄（其中 `RetryLayer` 在配置了重试预算时还会克隆其可选的重试预算），而 `TimeoutLayer` 则在 `wrap` 内部复制其 `Duration` 并将 `inner` 包装在 `Shared.new(inner)` 中。
- **由内向外包装**：`.layer(&a).layer(&b)` 先用 `a` 包装 `inner`，再用 `b` 包装所得结果，因此在入站请求上 `b` 最先执行，`a` 则更靠近最内层处理器运行。
- **`Identity.new()`**：原样透传内层服务，适用于条件化中间件栈。

### 借用层示例 {#borrowing-layer-example}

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

## 实战服务器示例：使用 `TimeoutLayer` 组合中间件 {#worked-server-example-composing-middleware-with-timeoutlayer}

本例使用 `RateLimitLayer`、`TimeoutLayer` 和 `LoadShedLayer` 包装一个 `Router`，再通过 `WeftApp` 绑定地址：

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

    // 入站顺序：load_shed -> timeout -> rate_limit -> router。
    let app = ServiceBuilder.new(router)
        .layer(&rate_limit)
        .layer(&timeout)
        .layer(&load_shed)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## 单请求截止时间（`core.net.weft.timeout`） {#set-a-request-deadline}

`TimeoutLayer.ms(millis)`、`TimeoutLayer.secs(seconds)` 和 `TimeoutLayer.new(duration)` 将任意 `Handler` 包装为 `TimeoutHandler<H>`（并将内层处理器存储在 `Shared<H>` 中）。

- 每个请求都会获得一个全新的截止时间；非正数时长会在分发前立即返回 `WeftError.Timeout`。必要时，正数时长会向上取整到下一个整毫秒。
- 返回 `WeftError`（例如 `WeftError.BadRequest`）的处理器通过 `IntoResponse.into_route_result` 保留其错误。自定义错误通过其 `IntoResponse` 实现渲染（例如保留 HTTP 422）。截止时间到期则返回 `WeftError.Timeout`（HTTP 504）。
- 在解释器下，超时层会等待请求任务及其子任务完成；挂起点会观测到中断信号，而不让步的阻塞代码可能会延长等待时间。泛型超时任务的原生降级当前不可用。

## 另请参阅 {#see-also}

- [处理器与 FromRequest 提取器](/zh/docs/stdlib/net/weft/handler)
- [路由器](/zh/docs/stdlib/net/weft/router)
- [背压与过载保护](/zh/docs/stdlib/net/weft/backpressure)
- [错误模型](/zh/docs/stdlib/net/weft/error)
