---
sidebar_position: 2
title: Service / Layer / ServiceBuilder
description: Bir Weft servisini hazırlık için yoklayın, bir izinle istek gönderin ve ödünç alan katmanları birleştirin.
locale: "tr"
canonicalId: "stdlib/net/weft/service"
canonicalSha256: "b74fd39e15df6c38"
slug: "/tr/docs/stdlib/net/weft/service"
---

# `core.net.weft.service` {#core-net-weft-service}

Bir `Service<Req, Resp>`, `Req` türündeki istekleri işler ve `Result<Resp, Self.Error>` döndürür. Uygulayıcılar `poll_ready` ve `call` yöntemlerini sağlar. Uygulama kodu, her çağrıdan önce kapasite beklemek için `ready` ve `Permit.dispatch` kullanabilir.

## Hazırlık için bekleme ve dağıtım {#wait-for-readiness-and-dispatch}

| `poll_ready` sonucu | `ready` ne yapar |
| --- | --- |
| `Poll.Pending` | Uyandırıcıyı (waker) bekler ve servisi yeniden yoklar. |
| `Poll.Ready(Result.Ok(()))` | Tek bir istek için bir izin (permit) döndürür. |
| `Poll.Ready(Result.Err(error))` | Bu hatayı döndürür ve future'ı tamamlar. |

`Poll.Pending` döndüren bir servis, başka bir yoklama ilerleme kaydedebildiğinde bir uyandırma ayarlar. Bu örnek ilk yoklamasında anında yeniden deneme planlar. Kuyruk destekli bir servis, yer açılana kadar uyandırıcıyı tutabilir.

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

`Permit` ve `PollReadyFuture` doğrusal (`affine`) türlerdir ve `dispatch` iznini tüketir. Aynı servisten yeni bir izin istemeden önce elinizdeki izni kullanmayı bitirin. Derleyici, taşınmış bir izin üzerinden ikinci bir dağıtımı reddeder. Çağırıcılar ayrıca ayrı `await` ifadeleri boyunca özel erişimi korumalıdır. Tamamlanmış bir hazırlık future'ını yeniden yoklamak paniğe yol açar.

## Bir servisi katmanla sarmalama {#wrap-a-service-with-a-layer}

`ServiceBuilder.new(inner)` iç değerin sahipliğini alır. `layer` yöntemi `self` ve `L: Layer<S>` olmak üzere `&L` türünde bir katman argümanı alır. `layer.wrap(inner)` çağrısını yapar ve bir `ServiceBuilder<L.Wrapped>` döndürür. Ardışık her çağrı bir önceki sonucu sarmalar. `build()` son değeri döndürür.

Bir katman kendi durumuna bir referans döndürebilir. Çağırıcı, sonuç kullanımda olduğu sürece o katmanı canlı tutmalıdır.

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

`Identity.new()`, `wrap` yöntemi iç değeri değiştirmeden döndüren bir katman sağlar.

## Bir istek son süresi ayarlama {#set-a-request-deadline}

Bir `Handler` ile `core.net.weft.timeout` içindeki `TimeoutLayer.ms(limit)`, `TimeoutLayer.secs(seconds)` veya `TimeoutLayer.new(duration)` katmanını kullanın. Katmanı referansla `ServiceBuilder.layer`'a geçirin ve `TimeoutHandler` (iç işleyiciyi `Shared<H>` içinde sarmalar) elde etmek için `build()` çağrısı yapın. Her istek yeni bir son süre alır. Pozitif olmayan bir bütçe dağıtımdan önce `WeftError.Timeout` döndürür. Pozitif bir süre gerektiğinde bir sonraki tam milisaniyeye yukarı yuvarlanır.

Başarılı bir işleyici yanıtı durumunu ve gövdesini korur. `WeftError.BadRequest` döndüren bir işleyici iletisini korur çünkü `WeftError`'ın `IntoResponse.into_route_result` uygulaması çatı hatalarını `Result.Err` olarak saklar. Özel bir hata kendi `IntoResponse` uygulamasını kullanır; dolayısıyla 422 durum kodlu bir yanıt o durumu korur. Süresi dolan bir istek `WeftError.Timeout` döndürür ve bu da HTTP 504'e eşlenir.

Yorumlayıcı, istek görevinin ve alt görevlerinin bitmesini bekler. Askıya alma noktaları bekleyen bir işleyiciyi kesebilir. Engelleyici kod veya kesintiyi yakalayan bir işleyici beklemeyi uzatabilir. Genel istek görevinin yerel (native) indirmesi kullanılamaz.

## İlgili belgeler {#related-documentation}

- Weft istek işleme ve çıkarıcılar. [İşleyici](./handler)
- Rota eşleme ve dağıtım. [Yönlendirici](./router)
