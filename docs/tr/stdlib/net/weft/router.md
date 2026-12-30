---
sidebar_position: 4
title: "Router — radix ağacı dağıtıcısı"
description: "Statik, parametreli ve joker kesimlerle radix ağacı HTTP yönlendirmesi, ön ek soyma ile alt yönlendirici yuvalama, geri dönüş işleyicileri ve ara katman sarmalama."
status: partial
status_detail: "core-tests/net/weft/router yorumlayıcı altında geçer ve statik rotaları, :param ve *wildcard yakalamalarını, HTTP yöntem ayrımını, yuvalamayı ve geri dönüşleri kapsar; yerel AOT denkliği ayrı olarak izlenir."
locale: "tr"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "de30b8963b056c93"
slug: "/tr/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

`Router`, gelen HTTP isteklerini bir radix ağacı üzerinde yönteme ve yol
kesimlerine göre eşler. `Router`, `Handler` uyguladığı için bir yönlendirici
kök `WeftApp` işleyicisi olarak hizmet verebilir, `.nest()` aracılığıyla üst
yönlendiricilere bileştirilebilir veya `ServiceBuilder` üzerinden ara katmanla
sarmalanabilir.

## Hızlı başlangıç {#quick-start}

Bir kök `Router` oluşturun ve sürümlendirilmiş bir alt yönlendiriciyi bir yol ön ekinin altına yuvalayın:

```verum
mount core.net.weft.router.{Router};

fn main() {
    let api_v1 = Router.new();
    let app = Router.new().nest("/api/v1", api_v1);
    let _r = app;
    print("weft router ok\n");
}
```

## Yol kalıpları ve öncelik sırası {#path-patterns-and-precedence}

| Kesim sözdizimi | Eşleştiği | İç temsil (özel `Segment`) |
| --- | --- | --- |
| `/literal` | Tam düz kesim `"literal"` | `Segment.Static(Text)` |
| `/:name` | Boş olmayan herhangi bir tek kesim, `req.path_params["name"]` içinde saklanır | `Segment.Param(Text)` |
| `/*name` | Sondaki yol kuyruğu (bir veya daha fazla kesim) | `Segment.Wildcard(Text)` |

- Joker kesimi (`*name`) kalıbın **son** kesimi olmalıdır; ortaya bir joker koymak yolu kaydederken panikler.
- Statik kesimler `:param` kesimlerinden, `:param` kesimleri de `*wildcard` kesimlerinden önceliklidir.

`Router.route`, `Handler` (`core.net.weft.handler.Handler`) uygulayan herhangi bir türü kabul eder:

```verum
mount core.net.http.{Method};
mount core.net.weft.router.{Router};

fn build_routes() -> Router {
    Router.new()
        .route("/users",        Method.Get, ListUsersHandler {})    // tam eşleşme
        .route("/users/:id",    Method.Get, GetUserHandler {})      // param
        .route("/users/admin",  Method.Get, GetAdminHandler {})     // tam eşleşme :id'yi yener
        .route("/static/*path", Method.Get, ServeStaticHandler {})  // joker kuyruğu
}
```

`/users/admin` yolu `GetUserHandler` yerine `GetAdminHandler` işleyicisine dağıtılır.

## Yöntem duyarlı dağıtım {#method-aware-dispatch}

```verum
implement Router {
    public fn new() -> Router;

    public fn route<H: Handler + 'static>(
        mut self, pattern: Text, method: Method, handler: H,
    ) -> Router;

    public fn get<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn post<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn put<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn delete<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn patch<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;

    public async fn dispatch(&self, mut req: WeftRequest) -> Result<Response, WeftError>;
}
```

- Beş kısayol yöntemi doğrudan `.route(pattern, Method.<X>, handler)` çağrısına yönlendirir. `Head`, `Options`, `Trace` veya `Connect` için `.route(...)` kullanın.
- Aynı `(pattern, method)` için ikinci bir işleyici kaydetmek önceki girdinin yerini alır.
- Yolu kendi HTTP yöntemi için hiçbir işleyiciyle eşleşmeyen bir istek yuvalanmış yönlendiricilere ve ardından `.fallback(...)` içine düşer. Eşleşme veya geri dönüş yoksa dağıtım `WeftError.RouteNotFound` (HTTP 404) döndürür.
- `IntoResponse` uygulayan özel bir hata döndüren işleyiciler yanıtlarını yönlendirici sınırında `into_route_result` aracılığıyla işlerken, `WeftError` varyantları (`WeftError.Timeout` gibi) dış ara katmanların onları sınıflandırabilmesi için `Result.Err(WeftError)` olarak yayılır.

:::note{title="macOS yerel dağıtım notu"}
macOS üzerinde, özel `IntoResponse` hataları döndüren birden çok farklı
işleyiciyi kaydeden ve dağıtan bir yerel AOT ikili dosyası şu anda parçalama
hatasıyla (segmentation fault) karşılaşabilir; yorumlayıcı bu dağıtımları temiz
biçimde yürütür.
:::

## Alt yönlendiricileri yuvalama (`.nest()`) {#nesting-sub-routers-nest}

```verum
public fn nest(mut self, prefix: Text, inner: Router) -> Router;
```

`.nest(prefix, inner)`, `inner` içine dağıtmadan önce `req.path` başından
`prefix` kısmını soyarak `prefix` altına başka bir **`Router`** yerleştirir:

```verum
mount core.net.weft.router.{Router};

fn build_versioned_api() -> Router {
    let api_v1 = Router.new()
        .get("/users",  list_users_v1)
        .post("/users", create_user_v1);

    let api_v2 = Router.new()
        .get("/users",  list_users_v2)
        .post("/users", create_user_v2);

    Router.new()
        .nest("/api/v1", api_v1)
        .nest("/api/v2", api_v2)
        .fallback(static_fallback)
}
```

- `prefix` `/` ile başlamalıdır; `/api/v1/` gibi sondaki eğik çizgiler kayıt sırasında `/api/v1` olarak normalleştirilir.
- Dağıtım sırası şöyledir: önce ana radix ağacı, ardından kayıt sırasıyla yuvalanmış yönlendiriciler (ilk eşleşen ön ek kazanır), sonra `.fallback(...)`.

## Geri dönüş işleyicileri (`.fallback()`) {#fallback-handlers-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router;
```

Ne ana ağaç ne de herhangi bir yuvalanmış yönlendirici eşleştiğinde
çağrılan yakalayıcı işleyiciyi kaydeder. Geri dönüş olmadan, eşleşmeyen
istekler `WeftError.RouteNotFound` döndürür.

## Ara katman katmanları ekleme {#attaching-middleware-layers}

Ara katman katmanları hiçbir zaman `Router` üzerindeki bir yöntemle değil,
`ServiceBuilder` aracılığıyla (her katmanı referans `&L` ile geçirerek) eklenir:

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.tracing.{TracingLayer};
mount core.net.weft.timeout.{TimeoutLayer};
mount core.net.weft.backpressure.{RateLimitLayer};

fn build_app() {
    let router = Router.new()
        .get("/", index);

    let tracing = TracingLayer.new();
    let timeout = TimeoutLayer.ms(5_000);
    let rate_limit = RateLimitLayer.new(1_000, 100);

    let _app = ServiceBuilder.new(router)
        .layer(&tracing)
        .layer(&timeout)
        .layer(&rate_limit)
        .build();
}
```

### Ara katmanı bir alt ağaca kapsamlama {#scoping-middleware-to-a-sub-tree}

`Router.nest(prefix, inner)` keyfi sarmalanmış bir `Handler` değil
`inner: Router` gerektirdiğinden, yola kapsamlı ara katmanı ya tekil
işleyicileri alt yönlendiriciye kaydetmeden önce sarmalayarak ya da katmanı
tüm yönlendiriciye uygulayıp bir ara katman katmanı içinde yolu denetleyerek
ekleyin:

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer};
mount core.net.weft.tracing.{TracingLayer};

fn build_scoped_app<P: core.net.weft.spiffe.TrustBundleProvider + Send + Sync + 'static>(bundles: P) {
    let auth = SpiffeAuthLayer.jwt(bundles);

    // Yönetici işleyicisini doğrudan sarın, ardından bir admin Router içine yerleştirin.
    let protected_dashboard = ServiceBuilder.new(AdminDashboardHandler)
        .layer(&auth)
        .build();

    let admin_router = Router.new()
        .get("/dashboard", protected_dashboard);

    let routes = Router.new()
        .nest("/admin", admin_router)
        .nest("/api", public_api_router());

    let tracing = TracingLayer.new();
    let _app = ServiceBuilder.new(routes)
        .layer(&tracing)
        .build();
}
```

## Doğrudan eşleme (`match_request`) {#direct-matching-matchrequest}

```verum
public fn match_request(&self, req: &mut WeftRequest) -> Maybe<&RouteHandler>;
```

Bir eşleşmede `req.path_params` alanını doldurur ve kayıtlı `RouteHandler`
(`Handler.handle` yöntemi `Result<Response, WeftError>` döndürür) değerini
ödünç alır.

## Yakalanan yol parametrelerini doğrulama {#validating-captured-path-parameters}

İşleyiciler `req: WeftRequest` alır ve yol yakalamalarını açıkça
`req.path_param(...)` / `core.net.weft.handler.{path_text, path_int}` veya
[`core.net.weft.refined_routes`](./refined_routes) içindeki yüklem denetimli
çıkarıcılar `refined_path_int` ve `refined_path_text` ile doğrular. Geçersiz
parametreler HTTP `400 Bad Request` olarak işlenen `ExtractRejection` döndürür.

## Ayrıca bkz. {#see-also}

- [İşleyici ve FromRequest çıkarıcıları](./handler)
- [Yol parametrelerini doğrulama (`refined_routes`)](./refined_routes)
- [Service / Layer / ServiceBuilder](./service)
- [Dinleyici](./listener)
