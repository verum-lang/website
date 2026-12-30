---
sidebar_position: 6
title: "Hata modeli — IntoResponse, WeftError, ExtractRejection"
description: "Her zaman IntoResponse üzerinden işlenen türlendirilmiş hatalar; yeniden deneme, devre kesici ve yük atma ara yazılımlarını yönlendiren beş eksenli WeftErrorCategory sınıflandırması."
status: partial
status_detail: "core-tests/net/weft/error ve şemsiye core-tests/net/weft yorumlayıcı altında geçer ve WeftError, WeftErrorCategory, ExtractRejection ile IntoResponse türlerini kapsar; yerel AOT denkliği ayrı olarak izlenir."
locale: "tr"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c1ab3baec1838ade"
slug: "/tr/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Weft'in hata modeli, "her hata bir HTTP yanıtına dönüştürülür" ilkesini
`IntoResponse` üzerinden derleme zamanında zorlanan türlendirilmiş bir
sözleşme hâline getirir ve bunu dayanıklılık katmanlarının hataları tutarlı
biçimde sınıflandırması için `WeftErrorCategory` ile eşleştirir.

## Hızlı başlangıç {#quick-start}

`WeftError` varyantlarını ilke kategorisine, HTTP durumuna, yeniden denenebilirliğe ve sansürlenmiş genel iletiye göre sınıflandırın:

```verum
mount core.net.weft.error.{WeftError, WeftErrorCategory};

fn main() {
    let timeout = WeftError.Timeout;
    assert_eq(timeout.category(), WeftErrorCategory.ErrTransient);
    assert(timeout.category().is_retryable());
    assert_eq(timeout.status().code(), 504);

    let internal = WeftError.Internal("db password leak");
    assert_eq(internal.category(), WeftErrorCategory.ErrPermanent);
    assert(!internal.category().is_retryable());
    assert(!internal.public_message().contains("password"));
    print(f"weft error ok: timeout={timeout.status().code()}, internal={internal.status().code()}\n");
}
```

## `IntoResponse` — her hata yanıta dönüşür {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

Her `Handler.Error` ilişkili türü `IntoResponse` uygulamalıdır. Yönlendirici
sınırında varsayılan `into_route_result`, bir uygulama hatasını
`Result.Ok(response)` biçimine dönüştürür. `WeftError`, dış ara yazılımların
(`TimeoutLayer`, `RetryLayer` veya `CircuitBreakerLayer` gibi) bir çatı
zaman aşımını veya aşırı yüklenmeyi uygulama düzeyindeki bir `409` veya `422`
yanıtından ayırt edebilmesi için kendisini `Result.Err(self)` olarak korumak
üzere `into_route_result` yöntemini geçersiz kılar.

Yerleşik `IntoResponse` uygulamaları yaygın dönüş türlerini kapsar:

| Tür | İşlenen yanıt |
| --- | --- |
| `Response` | Değiştirilmeden geçirilir |
| `StatusCode` | O durum koduyla boş yanıt (`resp_status(code)`) |
| `Text` | `200 OK` UTF-8 metin yanıtı (`resp_text(text)`) |
| `()` | `200 OK` boş yanıt (`resp_ok()`) |
| `WeftError` | `self.status()` + `self.public_message()` (yol sınırları boyunca `Result.Err` olarak korunur) |
| `ExtractRejection` | `PayloadTooLarge` için `413`, diğer varyantlar için `400` + `self.public_message()` |

## `WeftErrorCategory` — beş eksenli ilke taksonomisi {#wefterrorcategory-five-axis-policy-taxonomy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;

implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode;
    public fn is_retryable(&self) -> Bool;
}
```

| Varyant | `Display` | `Debug` | Varsayılan durum | Yeniden denenebilir | Ne zaman |
| --- | --- | --- | --- | :---: | --- |
| `ErrTransient` | `"transient"` | `"ErrTransient"` | `503 Service Unavailable` | Evet | Kapasite tükenmesi, zaman aşımı, geçici ağ kesintisi |
| `ErrPermanent` | `"permanent"` | `"ErrPermanent"` | `500 Internal Server Error` | Hayır | İç değişmez ihlali, işlenmemiş durum |
| `ErrSecurity` | `"security"` | `"ErrSecurity"` | `403 Forbidden` | Hayır | Kimlik doğrulama veya yetkilendirme hatası — iç ayrıntıları asla yansıtmayın |
| `ErrClient` | `"client"` | `"ErrClient"` | `400 Bad Request` | Hayır | Bozuk istemci girdisi veya doğrulama hatası |
| `ErrUpstream` | `"upstream"` | `"ErrUpstream"` | `502 Bad Gateway` | Evet | Aşağı akış servis hatası veya yukarı akış aktarım hatası |

`WeftErrorCategory`; `Display`, `Debug`, `PartialEq`, `Eq`, `Copy` ve `Clone`
uygular; böylece kategoriler günlüklerde/metriklerde biçimlendirilebilir ve
doğrudan `==` / `!=` ile karşılaştırılabilir.

`core.net.proxy.{retry, circuit_breaker}` içindeki ara yazılım katmanları `category()` sonucunu doğrudan inceler:

- `RetryLayer` (`core.net.proxy.retry`), `400` istemci hatalarında boşa yeniden denemelerden kaçınarak `category().is_retryable()` değeri `true` olan hataları (`ErrTransient`, `ErrUpstream`) ve ayrıca eşgüçlü (idempotent) veya eşgüçlülük anahtarlı isteklerde HTTP `502`/`503`/`504` yanıtlarını yeniden dener.
- `CircuitBreakerLayer` (`core.net.proxy.circuit_breaker`), kesiciyi açmak için yalnızca yeniden denenebilir hataları (`ErrTransient`, `ErrUpstream`) ve HTTP `502`/`503`/`504` yanıtlarını sayar.

## `WeftError` — çatı hataları {#wefterror-framework-errors}

```verum
public type WeftError is
    | BadRequest(Text)
    | RouteNotFound
    | MethodNotAllowed
    | ExtractionRejected(Text)
    | Timeout
    | Overloaded
    | UpstreamIo(Text)
    | Internal(Text);

implement WeftError {
    public fn category(&self) -> WeftErrorCategory;
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

- `Timeout`, `ErrTransient` / HTTP `504` ile eşlenir.
- `Overloaded`, `ErrTransient` / HTTP `503` ile eşlenir.
- `Internal(detail)`, `ErrPermanent` / HTTP `500` ile eşlenir ve iç tanılamaların istemcilere sızmaması için `detail` metnini `public_message()` içinden bilerek dışarıda bırakır.
- `WeftError`; `Display`, `Debug`, `PartialEq`, `Eq` ve `IntoResponse` uygular.

## `ExtractRejection` — türlendirilmiş çıkarıcı hataları {#extractrejection-typed-extractor-failures}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);

implement ExtractRejection {
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

`ExtractRejection`, `IntoResponse` ve `Debug` uygular. `status()`, `PayloadTooLarge` varyantını HTTP `413` ile, diğer tüm varyantları HTTP `400` ile eşler ve yapılandırılmış ayrıntıları `public_message()` aracılığıyla biçimlendirir. `InvalidParam` varyantının adlandırılmış alanlarının (`name`, `value`, `expected`) `core.net.weft` dışında özel olduğunu unutmayın; dış çağıranlar `InvalidParam { .. }` ile eşleşir ve tanılamaları `public_message()` üzerinden inceler.

## Uygulama hatası örüntüsü {#application-error-pattern}

`core.net.weft.response_ext` oluşturucularını (`resp_not_found`,
`resp_bad_request`, `resp_internal_error`, `resp_status`,
`resp_with_body_text`) kullanarak `IntoResponse` uygulayan alan hataları
tanımlayın:

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.error.{IntoResponse};
mount core.net.weft.response_ext.{
    resp_not_found, resp_bad_request, resp_internal_error,
    resp_status, resp_with_body_text,
};

type ApiError is
    | NotFound(Text)
    | ValidationError(Text)
    | InternalError(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound(what) =>
                resp_with_body_text(resp_not_found(), f"{what} not found"),
            ApiError.ValidationError(reason) =>
                resp_with_body_text(resp_bad_request(), reason),
            ApiError.InternalError(_detail) =>
                // `_detail` değerini dahili olarak günlüğe yazın; istemciye genel bir gövde döndürün.
                resp_with_body_text(resp_internal_error(), "internal error"),
            ApiError.Unauthorized =>
                resp_status(StatusCode.unauthorized()),
        }
    }
}
```

`TimeoutLayer`'ın özel `IntoResponse` hatalarını işlerken `WeftError`
varyantlarını nasıl koruduğunu görmek için
[istek son tarihleri](./service#set-a-request-deadline) bölümüne bakın.

## Hata yolu temizliği için `errdefer` {#errdefer-for-error-path-cleanup}

Kaynak temizliğini yalnızca bir işlev `Result.Err(...)` ile çıktığında
çalıştırmak için Verum'un `errdefer` yapısını kullanın:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, PoolError> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }
    let data = conn.query().await?;
    pool.release(conn);
    Result.Ok(data)
}
```

## Ayrıca bkz. {#see-also}

- [Service / Layer / ServiceBuilder](./service) — katmanlar arası hata yayılımı ve `TimeoutLayer`.
- [Handler ve FromRequest çıkarıcıları](./handler) — `ExtractRejection` ve `JsonExtractError`.
- [Geri basınç ve yük atma](./backpressure) — `WeftError.Overloaded` ve `category().is_retryable()`.
