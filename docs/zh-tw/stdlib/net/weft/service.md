---
sidebar_position: 2
title: "Service / Layer / ServiceBuilder"
description: "輪詢 Weft 服務的就緒狀態、透過仿射 Permit 分派請求、組合借用中介軟體層，以及套用逐請求逾時限制。"
status: partial
status_detail: "core-tests/net/weft/service 已於直譯器下通過，涵蓋 ServiceBuilder、Identity、Layer.wrap 與 TimeoutLayer 建構；泛型 ServiceBuilder.layer 關聯型別分派與原生 AOT 一致性需另行驗證。"
locale: "zh-tw"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "88e30493c896063f"
slug: "/zh-tw/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` & `core.net.weft.timeout` {#core-net-weft-service-core-net-weft-timeout}

`core.net.weft.service` 定義了 Weft 可組合的請求處理協定（`Service<Req, Resp>` 與 `Layer<Inner>`）、仿射就緒權杖（`Permit`）以及流暢的中介軟體組合器（`ServiceBuilder<S>`）。`core.net.weft.timeout` 則在 `Layer` 之上建構了逐請求的期限強制機制（`TimeoutLayer`）。

## 快速入門 {#quick-start}

建構 `Identity`、逐請求 `TimeoutLayer` 與 `ServiceBuilder`：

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

## `Service<Req, Resp>` 與仿射 `Permit` {#service-and-affine-permit}

`Service<Req, Resp>` 將背壓輪詢（`poll_ready`）與請求執行（`call`）分離：

```verum
public type Service<Req, Resp> is protocol {
    type Error;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Self.Error>>;
    async fn call(&mut self, req: Req) -> Result<Resp, Self.Error>;
};
```

應用程式碼應透過 `ready(&mut service).await?` 取得仿射的 `Permit<S, Req, Resp>`，而非手動呼叫 `poll_ready` 與 `call`。仿射型別規則在靜態時期保證每次就緒授權最多只能授權一次 `permit.dispatch(req).await`。

| `poll_ready` 的回傳結果 | `ready(&mut svc)` 的行為 |
| --- | --- |
| `Poll.Pending` | 暫停直到已註冊的喚醒器（waker）通知並再次輪詢 |
| `Poll.Ready(Result.Ok(()))` | 解析為授權單次 `dispatch` 的 `Result.Ok(permit)` |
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

- `Permit` 與 `PollReadyFuture` 皆為 `affine`；在 `dispatch` 中消耗 `permit` 會釋放 `&mut S` 借用，使之後可以請求新的許可。
- 在 `PollReadyFuture` 已回傳 `Poll.Ready` 後再次輪詢它會觸發 panic。

## `Layer<Inner>`、`ServiceBuilder<S>` 與 `Identity` {#layer-servicebuilder-and-identity}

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

關鍵組合規則：

- **`ServiceBuilder.layer` 借用 `&L`**：請傳入 `&layer` 而非以傳值方式移轉 `layer`。若自訂 `Layer` 回傳一個借用 `&self` 的包裝器，呼叫端必須在所建構服務的整個生命週期內保持該層存活。標準層會產生具備所有權且為 `'static` 的包裝器：有狀態層（`RateLimitLayer`、`ConcurrencyLimitLayer`、`SpiffeAuthLayer`，以及位於 `core.net.proxy` 中的 `CircuitBreakerLayer` 與 `RetryLayer`）會複製內部的 `Shared<...>` 控制代碼（其中 `RetryLayer` 會在有組態時複製其可選的重試預算），而 `TimeoutLayer` 則會複製其 `Duration` 並在 `wrap` 內部將 `inner` 包裝於 `Shared.new(inner)` 中。
- **由內而外包裝**：`.layer(&a).layer(&b)` 會先以 `a` 包裝 `inner`，再以 `b` 包裝該結果，因此對於連入請求而言 `b` 會最先執行，而 `a` 則在最接近內部處理器的位置執行。
- **`Identity.new()`**：原封不動地傳遞內部服務，適合用於條件式中介軟體堆疊。

### 借用層範例 {#borrowing-layer-example}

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

## 完整伺服器範例：使用 `TimeoutLayer` 組合中介軟體 {#worked-server-example-composing-middleware-with-timeoutlayer}

此範例將一個 `Router` 包裝於 `RateLimitLayer`、`TimeoutLayer` 與 `LoadShedLayer` 中，接著以 `WeftApp` 繫結啟動：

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

    // 連入順序：load_shed -> timeout -> rate_limit -> router。
    let app = ServiceBuilder.new(router)
        .layer(&rate_limit)
        .layer(&timeout)
        .layer(&load_shed)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## 逐請求期限（`core.net.weft.timeout`） {#set-a-request-deadline}

`TimeoutLayer.ms(millis)`、`TimeoutLayer.secs(seconds)` 與 `TimeoutLayer.new(duration)` 會將任何 `Handler` 包裝於 `TimeoutHandler<H>` 中（將內部處理器儲存於 `Shared<H>`）。

- 每個請求都會獲得全新的期限；非正數的持續時間會在分派前立即回傳 `WeftError.Timeout`。正數持續時間在必要時會無條件進位至下一個整數毫秒。
- 回傳 `WeftError`（例如 `WeftError.BadRequest`）的處理器會透過 `IntoResponse.into_route_result` 保留其錯誤。自訂錯誤會透過其實作的 `IntoResponse` 轉譯（例如保留 HTTP 422）。逾期的期限會回傳 `WeftError.Timeout`（HTTP 504）。
- 在直譯器下，逾時層會等待請求任務及其子任務完成；暫停點會觀察中斷訊號，而不讓出執行權的阻塞程式碼則可能延長等待時間。泛型逾時任務的原生降階目前尚未提供。

## 另請參閱 {#see-also}

- [Handler 與 FromRequest 提取器](./handler)
- [Router](./router)
- [背壓控制與負載卸載](./backpressure)
- [錯誤模型](./error)
