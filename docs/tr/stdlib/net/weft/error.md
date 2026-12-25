---
sidebar_position: 6
title: "Hata modeli — IntoResponse, WeftError, ExtractRejection"
description: "Her zaman yanıta dönüştürülen türlendirilmiş hatalar. Beş eksenli sınıflandırma (Transient / Permanent / Security / Client / Upstream) yeniden deneme, devre kesici ve yük atma ilkesini otomatik olarak yönlendirir."
locale: "tr"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "7dc7be8ddb77d1c2"
slug: "/tr/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Verum'un hata modeli "her hata bir yanıta dönüştürülmelidir" ilkesini bir
çalışma zamanı umudu değil, türlendirilmiş bir sözleşme hâline getirir.

Kaynak: `core/net/weft/error.vr`.

## `IntoResponse` — her hata yanıta dönüşür {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

Her işleyicinin ilişkili hatası `IntoResponse` protokolünü gerçekleştirir.
Rota sınırında varsayılan `into_route_result` oluşturduğu yanıtı döndürür.
`WeftError`, özgün sınıflandırılmış hatayı döndürmek için bu yöntemi geçersiz
kılar. Bu sayede çağıran, bir işleyici zaman aşımını 409 veya 422 durum
kodlu bir uygulama yanıtından ayırt edebilir.

Yerleşik gerçekleştirimler yaygın durumları kapsar:

```verum
implement IntoResponse for Response {
    fn into_response(self) -> Response { self }
}

implement IntoResponse for StatusCode {
    fn into_response(self) -> Response { resp_status(self) }
}

implement IntoResponse for Text {
    fn into_response(self) -> Response { resp_text(self) }
}

implement IntoResponse for () {
    fn into_response(self) -> Response { resp_ok() }
}
```

Dolayısıyla bir işleyiciden `Ok("hello")` döndürmek yeterlidir — `Text`,
`IntoResponse` protokolünü gerçekleştirir. `Ok(())` döndürmek boş gövdeyle
200 döndürür. `Err(StatusCode.new(404))` döndürmek boş gövdeyle 404 döndürür.

## `WeftErrorCategory` — ilkeyi yönlendiren sınıflandırma {#wefterrorcategory-taxonomy-that-drives-policy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;
```

Her biri varsayılan bir HTTP durumuna ve yeniden denenebilirlik bitine sahip
beş eksen:

| Varyant | Varsayılan durum | Yeniden denenebilir | Ne zaman |
|---|---|---|---|
| `ErrTransient` | 503 Service Unavailable | evet | Kapasite tükenmesi, hız ayarlama (pacing), geçici ağ aksaklığı. |
| `ErrPermanent` | 500 Internal Server Error | hayır | İç değişmez ihlali, işlenmemiş durum. |
| `ErrSecurity` | 403 Forbidden | hayır | Kimlik doğrulama hatası, yetki uyuşmazlığı — istemciye asla yansıtmayın. |
| `ErrClient` | 400 Bad Request | hayır | Hatalı biçimlendirilmiş girdi, doğrulama hatası. |
| `ErrUpstream` | 502 Bad Gateway | evet | Aşağı akış servis hatası, yukarı akış zaman aşımı. |

Erişimciler:

```verum
implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode
    public fn is_retryable(&self) -> Bool
}
```

Bu sınıflandırma doğrudan ara katman davranışını yönlendirir:

- `RetryLayer`, iç servisin hatası üzerinde `category()` değerini okur.
  Yalnızca `Transient` ve `Upstream` yeniden denenir — bir `Client` hatasını
  (400) yeniden denemek anlamsız bir kapasite israfıdır.
- `CircuitBreakerLayer`, kesicinin hata oranına yalnızca `Transient` ve `Upstream`
  hatalarını sayar. Arka arkaya 1000 kez `Client` hatası yükselten bir
  işleyici kesiciyi tetiklemez.
- `TracingLayer` ve `MetricsLayer`, `Client` hatalarının (beklenen) ayrıntı
  düzeyini azaltabilir ve `Permanent` hatalarını (her zaman ilgi çekici)
  vurgulayabilir.

## `WeftError` — çerçeve içi arızalar için temel hata {#wefterror-base-error-for-framework-internal-failures}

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
```

Her varyant şunlara sahiptir:

- Beş `WeftErrorCategory` değerinden birine eşlenen bir `category()` (ör. `Timeout`
  için `ErrTransient`, `Internal` için `ErrPermanent`).
- Belirli bir `StatusCode` döndüren bir `status()` (ör. `Timeout` için 504,
  `Overloaded` için 503).
- Bir `public_message()` — yanıt gövdesi için dışarı yansıtılması güvenli mesaj.
  İç hatalar bilinçli olarak geliştirici tarafındaki nedeni herkese açık
  mesaja **dahil etmez**.
- İstemciye `status()` ile birlikte `public_message()` gönderen bir
  `IntoResponse` gerçekleştirimi.

```verum
implement WeftError {
    public fn category(&self) -> WeftErrorCategory;
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}

implement IntoResponse for WeftError {
    fn into_response(self) -> Response {
        let status = self.status();
        let msg = self.public_message();
        resp_with_body_text(resp_status(status), msg)
    }
}
```

## `ExtractRejection` — türlendirilmiş çıkarıcı hataları {#extractrejection-typed-extractor-errors}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);
```

Her çıkarıcının `Rejection` türü doğrudan `ExtractRejection` ya da `IntoResponse`
gerçekleştiren başka bir türdür. Varsayılan eşlemeler:

- `PayloadTooLarge` -> 413
- diğer her şey -> 400

`public_message()`, yapılandırılmış ayrıntıyı okunabilir bir mesaja dönüştürür:
`` parameter `id` = `abc` is not a valid integer ``.

## Uygulama hatası deseni {#application-error-pattern}

Tipik bir uygulama, çerçeve hatalarının üzerinde kendi sınıflandırmasını tanımlar:

```verum
type ApiError is
    | NotFound(Text)
    | ValidationError(List<FieldError>)
    | InternalError(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            NotFound(what) =>
                Response.not_found(f"{what} not found"),
            ValidationError(errors) =>
                Response.bad_request(Json { inner: errors }),
            InternalError(msg) => {
                // To the log: full detail.
                Logger.error(f"internal: {msg}");
                // To the client: minimum.
                Response.internal_server_error("internal error")
            },
            Unauthorized =>
                Response.unauthorized(),
        }
    }
}
```

İşleyiciler `Result<T, ApiError>` döndürür. Derleyici her yolun ya `Ok(T)`
(`T` üzerinden `IntoResponse` gerçekleştirir) ya da `Err(ApiError)` (yukarıdaki
gerçekleştirim üzerinden `IntoResponse` gerçekleştirir) döndürdüğünü denetler.
Yanıta dönüştürülmeyen hiçbir yol yoktur.

## Hata zincirleri ve kaynak {#error-chains-and-source}

Gelecekteki bir geliştirme, `Error` protokolünü birinci sınıf bir protokol olarak
ekleyecektir:

```verum
public type Error is protocol {
    fn message(&self) -> Text;
    fn source(&self) -> Maybe<&dyn Error>;
    fn backtrace(&self) -> Maybe<Backtrace>;
    fn category(&self) -> ErrorCategory;
};
```

`source()` zinciri sağlar — `HandlerError -> RepositoryError -> DbError -> IoError`.
Günlükleme ara katmanı tüm zinciri yapılandırılmış bir JSON kaydına açar;
istemci yalnızca en üst düzey `public_message()` iletisini görür.

İstek son süresi katmanı, bir işleyicinin `WeftError` varyantını ve yükünü
korur. Özel bir hata için `IntoResponse.into_route_result` işlevini çağırır.
Varsayılan gerçekleştirim, HTTP durumu dahil olmak üzere `into_response` tarafından
üretilen yanıtı döndürür. Süresi dolmuş bir istek `WeftError.Timeout` üretir.
[İstek son süreleri](./service#set-a-request-deadline)

## `errdefer` — hata yolu temizliği {#errdefer-error-path-cleanup}

Verum'un `errdefer` yapısı, yalnızca işlev `Err` döndürdüğünde çalışan bir
blok kaydeder:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, E> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }     // cleanup only on error
    let data = conn.query().await?;
    pool.release(conn);                   // normal path
    Ok(data)
}
```

Weft bunu sıcak yollarda kullanır (arabelleği edin -> errdefer bırak -> kullan ->
başarıda bırak). `try-finally` basmakalıp koduna gerek yoktur.

## Durum {#status}

- **Gerçekleştirim**: `WeftError` için tamamlanmıştır; `source()` ve
  `backtrace()` içeren birinci sınıf bir `Error` protokolü henüz
  gerçekleştirilmemiştir.
- **Uyumluluk**: `error_shape` testi geçmektedir.

## İlgili belgeler {#related-documentation}

- [Service / Layer / ServiceBuilder](./service) — hata, katman bileşimi boyunca akar.
- [Handler ve çıkarıcılar](./handler) — `ExtractRejection` türlendirilmiş çıkarıcı hatasıdır.
- [Geri basınç](./backpressure) — `category().is_retryable()` yöntemini kullanır.
