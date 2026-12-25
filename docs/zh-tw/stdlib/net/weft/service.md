---
sidebar_position: 2
title: "Service / Layer / ServiceBuilder"
description: 輪詢 Weft 服務的就緒狀態、透過許可分派請求，並組合借用層。
locale: "zh-tw"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "b74fd39e15df6c38"
slug: "/zh-tw/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` {#core-net-weft-service}

`Service<Req, Resp>` 負責處理型別為 `Req` 的請求並回傳 `Result<Resp, Self.Error>`。實作者需提供 `poll_ready` 與 `call`。應用程式碼可使用 `ready` 與 `Permit.dispatch` 在每次呼叫前等待容量可用。

## 等待就緒並分派 {#wait-for-readiness-and-dispatch}

| `poll_ready` 的回傳結果 | `ready` 的行為 |
| --- | --- |
| `Poll.Pending` | 等待喚醒器（waker）並再次輪詢該服務。 |
| `Poll.Ready(Result.Ok(()))` | 回傳單次請求的許可（permit）。 |
| `Poll.Ready(Result.Err(error))` | 回傳該錯誤並完成 future。 |

回傳 `Poll.Pending` 的服務會安排在下次輪詢能推進進度時進行喚醒。此範例在第一次輪詢時排程立即重試。由佇列支援的服務則可保留喚醒器，直到有空間可用為止。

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

`Permit` 與 `PollReadyFuture` 是 `affine` 型別，而 `dispatch` 會消耗其許可。請在使用完該許可後，再向同一個服務請求下一個許可。編譯器會拒絕透過已移動之許可進行的第二次分派。呼叫端也必須在跨越獨立 `await` 運算式時維持獨佔存取權。再次輪詢已完成的就緒 future 會引發 panic。

## 使用層包裹服務 {#wrap-a-service-with-a-layer}

`ServiceBuilder.new(inner)` 會取得內部值的所有權。其 `layer` 方法接收 `self` 與型別為 `&L` 的層級參數，其中 `L: Layer<S>`。它會呼叫 `layer.wrap(inner)` 並回傳 `ServiceBuilder<L.Wrapped>`。每次後續呼叫都會包裹前一次的結果。`build()` 則會回傳最終值。

層級可回傳指向自身狀態的參考。呼叫端必須在結果使用期間保持該層級存活。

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

`Identity.new()` 提供一個 `wrap` 直接原封不動回傳內部值的層級。

## 設定請求期限 {#set-a-request-deadline}

可將來自 `core.net.weft.timeout` 的 `TimeoutLayer.ms(limit)`、`TimeoutLayer.secs(seconds)` 或 `TimeoutLayer.new(duration)` 搭配 `Handler` 使用。將該層以參考方式傳遞給 `ServiceBuilder.layer` 並呼叫 `build()`，即可取得 `TimeoutHandler`（其將內部處理器包裹於 `Shared<H>` 中）。每個請求都會獲得一個新的期限。非正數的時間預算會在分派前即回傳 `WeftError.Timeout`。必要時，正數期間會無條件進位至下一個整數毫秒。

成功的處理器回應會保留其狀態碼與主體。回傳 `WeftError.BadRequest` 的處理器會保留其訊息，因為 `WeftError` 的 `IntoResponse.into_route_result` 會將框架錯誤保留為 `Result.Err`。自訂錯誤會使用其 `IntoResponse` 實作，因此狀態碼為 422 的回應會保留該狀態碼。逾時的請求會回傳 `WeftError.Timeout`，其對應至 HTTP 504。

直譯器會等待請求任務及其子任務完成。暫停點可中斷待處理的處理器。阻塞式程式碼，或捕捉中斷訊號的處理器，可能會延長等待時間。目前尚未支援泛型請求任務的原生降階（native lowering）。

## 相關文件 {#related-documentation}

- Weft 請求處理與提取器。[Handler](./handler)
- 路由比對與分派。[Router](./router)
