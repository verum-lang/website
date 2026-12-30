---
sidebar_position: 2
title: Service / Layer / ServiceBuilder
description: "Bir Weft servisini hazırlık için yoklayın, afin Permit ile istek gönderin, ödünç alan ara katman katmanlarını birleştirin ve istek başına zaman aşımları uygulayın."
status: partial
status_detail: "core-tests/net/weft/service yorumlayıcı altında geçer ve ServiceBuilder, Identity, Layer.wrap ile TimeoutLayer oluşturmasını kapsar; genel ServiceBuilder.layer ilişkili tür dağıtımı ve yerel AOT denkliği ayrı doğrulama gerektirir."
locale: "tr"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "88e30493c896063f"
slug: "/tr/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` ve `core.net.weft.timeout` {#core-net-weft-service-core-net-weft-timeout}

`core.net.weft.service`, Weft'in birleştirilebilir istek işleme protokollerini (`Service<Req, Resp>` ve `Layer<Inner>`), afin hazırlık belirtecini (`Permit`) ve akıcı ara katman oluşturucusunu (`ServiceBuilder<S>`) tanımlar. `core.net.weft.timeout` ise `Layer` üzerine istek başına son süre zorunluluğu (`TimeoutLayer`) inşa eder.

## Hızlı başlangıç {#quick-start}

`Identity`, istek başına bir `TimeoutLayer` ve bir `ServiceBuilder` oluşturun:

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

## `Service<Req, Resp>` ve afin `Permit` {#service-and-affine-permit}

`Service<Req, Resp>`, geri basınç yoklamasını (`poll_ready`) istek yürütümünden (`call`) ayırır:

```verum
public type Service<Req, Resp> is protocol {
    type Error;

    fn poll_ready(&mut self, cx: &mut Context) -> Poll<Result<(), Self.Error>>;
    async fn call(&mut self, req: Req) -> Result<Resp, Self.Error>;
};
```

Uygulama kodu `poll_ready` ve `call` yöntemlerini elle çağırmak yerine `ready(&mut service).await?` aracılığıyla afin bir `Permit<S, Req, Resp>` edinmelidir. Afin tür kuralları, her hazırlık izninin en fazla bir `permit.dispatch(req).await` çağrısına yetki vermesini statik olarak garanti eder.

| `poll_ready` sonucu | `ready(&mut svc)` davranışı |
| --- | --- |
| `Poll.Pending` | Kayıtlı uyandırıcı bildirimde bulunana dek askıya alır ve yeniden yoklar |
| `Poll.Ready(Result.Ok(()))` | Tek bir `dispatch` yetkisi veren `Result.Ok(permit)` olarak çözümlenir |
| `Poll.Ready(Result.Err(error))` | `Result.Err(error)` ile tamamlanır |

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

- `Permit` ve `PollReadyFuture` `affine` türlerdir; `dispatch` içinde `permit` tüketmek `&mut S` ödüncünü serbest bırakır, böylece sonrasında yeni bir izin istenebilir.
- Zaten `Poll.Ready` döndürmüş bir `PollReadyFuture` üzerinde yeniden yoklama yapmak paniğe yol açar.

## `Layer<Inner>`, `ServiceBuilder<S>` ve `Identity` {#layer-servicebuilder-and-identity}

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

Temel bileşim kuralları:

- **`ServiceBuilder.layer`, `&L` ödünç alır**: `layer` değerini taşımak yerine `&layer` geçirin. Özel bir `Layer`, `&self` ödünç alan bir sarmalayıcı döndürürse, çağıran o katmanı oluşturulan servisin ömrü boyunca canlı tutmalıdır. Standart katmanlar sahipli `'static` sarmalayıcılar üretir: durumlu katmanlar (`RateLimitLayer`, `ConcurrencyLimitLayer`, `SpiffeAuthLayer`, ayrıca `core.net.proxy` içindeki `CircuitBreakerLayer` ve `RetryLayer`) dahili `Shared<...>` tutamaçlarını klonlarken (`RetryLayer` yapılandırıldığında isteğe bağlı yeniden deneme bütçesini de klonlar), `TimeoutLayer` kendi `Duration` değerini kopyalar ve `wrap` içinde `inner` öğesini `Shared.new(inner)` ile sarmalar.
- **İçten dışa sarmalama**: `.layer(&a).layer(&b)`, `inner` değerini önce `a` ile, sonra o sonucu `b` ile sarmalar; böylece gelen isteklerde önce `b` çalışır ve `a` en içteki işleyiciye daha yakın koşar.
- **`Identity.new()`**: iç servisi değiştirmeden geçirir; koşullu ara katman yığınları için kullanışlıdır.

### Ödünç alan katman örneği {#borrowing-layer-example}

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

## Çözümlü sunucu örneği: `TimeoutLayer` ile ara katman bileşimi {#worked-server-example-composing-middleware-with-timeoutlayer}

Bu örnek bir `Router` yapısını `RateLimitLayer`, `TimeoutLayer` ve `LoadShedLayer` ile sarmalar, ardından `WeftApp` ile bağlar:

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

    // Gelen sıra: load_shed -> timeout -> rate_limit -> router.
    let app = ServiceBuilder.new(router)
        .layer(&rate_limit)
        .layer(&timeout)
        .layer(&load_shed)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## İstek başına son süreler (`core.net.weft.timeout`) {#set-a-request-deadline}

`TimeoutLayer.ms(millis)`, `TimeoutLayer.secs(seconds)` ve `TimeoutLayer.new(duration)`, herhangi bir `Handler` türünü `TimeoutHandler<H>` içinde sarmalar (iç işleyiciyi `Shared<H>` içinde saklar).

- Her istek yeni bir son süre alır; pozitif olmayan süreler dağıtımdan önce hemen `WeftError.Timeout` döndürür. Pozitif süreler gerektiğinde bir sonraki tam milisaniyeye yukarı yuvarlanır.
- `WeftError` döndüren bir işleyici (`WeftError.BadRequest` gibi) hatasını `IntoResponse.into_route_result` üzerinden korur. Özel bir hata kendi `IntoResponse` uygulaması aracılığıyla işlenir (örneğin HTTP 422 korunur). Süresi dolmuş bir son süre `WeftError.Timeout` (HTTP 504) döndürür.
- Yorumlayıcı altında zaman aşımı katmanı istek görevinin ve alt görevlerinin bitmesini bekler; askıya alma noktaları kesintiyi gözlemlerken verimsiz (non-yielding) engelleyici kod beklemeyi uzatabilir. Genel zaman aşımı görevinin yerel indirmesi şu anda kullanılamaz.

## Ayrıca bkz. {#see-also}

- [İşleyici ve FromRequest çıkarıcıları](./handler)
- [Yönlendirici](./router)
- [Geri basınç ve yük atma](./backpressure)
- [Hata modeli](./error)
