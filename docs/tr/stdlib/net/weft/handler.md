---
sidebar_position: 3
title: "Handler ve FromRequest çıkarıcıları"
description: "WeftRequest, Handler, Middleware, Next, catch_panic, FromRequest ve PathParam<T>, QueryParam<T>, BodyBytes, BodyText ile Json<T> dahil yerleşik çıkarıcılar."
locale: "tr"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "e77f3b36162f003e"
slug: "/tr/docs/stdlib/net/weft/handler"
status: unverified
status_detail: "WeftRequest, Handler, Middleware, affine Next, catch_panic, FromRequest ve Json<T> çıkarıcıları core.net.weft.{handler, json_extractor} içinde uygulanmıştır; INVENTORY.md'de alt modül başına özel bir uyumluluk satırı bulunmamaktadır."
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

İşleyici katmanı; sunucu tarafı istek kaydını, `Handler` ve `Middleware`
protokollerini ve türlendirilmiş istek çıkarıcılarını tanımlar.

Kaynaklar: `core/net/weft/handler.vr`,
`core/net/weft/json_extractor.vr`.

## Hızlı başlangıç {#quick-start}

Bellekte bir `WeftRequest` oluşturun ve yüzde kodlaması çözülmüş sorgu parametreleri ile UTF-8 gövde yardımcılarını inceleyin:

```verum
mount core.net.http.{Headers, Method};
mount core.net.weft.handler.{WeftRequest};

fn main() {
    let headers = Headers.new();
    let body: List<Byte> = b"hello weft".to_list();
    let req = WeftRequest.new(
        Method.Post,
        "/items",
        Maybe.Some("page=2&q=hello+world"),
        headers,
        body,
    );
    assert_eq(req.query_param(&"page"), Maybe.Some("2"));
    assert_eq(req.query_param(&"q"), Maybe.Some("hello world"));
    assert_eq(req.body_text(), "hello weft");
    assert_eq(req.body_bytes().len(), 10);
    print(f"weft handler ok: path={req.path}, body={req.body_text()}\n");
}
```

## `WeftRequest` — sunucu tarafında zenginleştirilmiş istek {#weftrequest-server-side-enriched-request}

```verum
public type WeftRequest is {
    public method: Method,
    public path: Text,
    public raw_query: Maybe<Text>,
    public headers: Headers,
    public body: List<Byte>,
    public path_params: Map<Text, Text>,    // populated by router on match
    public peer_addr: Maybe<SocketAddr>,
};
```

Yedi alanın tamamı bağdaştırıcılar ve ara katmanlar için herkese açık
uygulama verisidir. Çağıranlar bir istek oluşturabilir ve alanlarını
güncelleyebilir. Sağlanan bir `peer_addr` dahil olmak üzere istek oluşturma
hiçbir kimlik doğrulama garantisi tesis etmez. Yönlendirici başarılı bir
eşleşmeden sonra `path_params` alanını doldurur; dinleyici ise işleyiciyi
çağırmadan önce `peer_addr` alanını doldurur.

### Kullanışlı erişimciler {#convenience-accessors}

```verum
implement WeftRequest {
    public fn new(
        method: Method,
        path: Text,
        raw_query: Maybe<Text>,
        headers: Headers,
        body: List<Byte>,
    ) -> WeftRequest
    public fn with_peer(self, addr: SocketAddr) -> WeftRequest
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // percent-decoded
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 lossy
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> core.net.http.Request // for proxying
}
```

İşleyicinizin gereksinim duyduğu girdiye göre erişimciyi seçin:

- `header`, büyük/küçük harfe duyarsız ilk eşleşmeyi döndürür. Doğrulama bir
  başlığın tüm geçişlerine gereksinim duyduğunda `headers.get_all` kullanın.
- `query_param`, yüzde kodlaması çözülmüş ve `+` karakteri boşluğa dönüştürülmüş
  ilk eşleşen değeri döndürür. `raw_query` kodlanmış sorguyu ve mevcut olmayan
  bir sorgu ile boş bir sorgu arasındaki ayrımı korur.
- `body_text` geçersiz UTF-8 dizilerini değiştirir. `body` alanı ve `body_bytes`
  ikili veriler dahil tüm baytları korur.

`to_http_request(url)`, sağlanan hedef URL'yi kullanır ve yöntemi, ekleme
sırasıyla tüm başlıkları ve boş olmayan herhangi bir ikili gövdeyi kopyalar.
Boş bir Weft gövdesi, gövdesi olmayan bir HTTP isteği üretir.

## `Handler` ve ara katman {#handler-and-middleware}

Bir işleyici isteği değer olarak alır. İlişkili hata türü `IntoResponse`
protokolünü gerçekleştirmelidir ve varsayılan olarak `WeftError` türündedir.

```verum
public type Handler is protocol {
    type Error: IntoResponse = WeftError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, Self.Error>;
};

public type Middleware is protocol {
    async fn call(&self, req: WeftRequest, next: Next) -> Response;
};
```

`core.net.weft.handler` modülünden `Next`, `Middleware` ve `catch_panic`
öğelerini bağlayın. `Next` `public type affine Next` olarak bildirilmiştir;
böylece bir ara katman hemen bir yanıt döndürebilir veya isteği
`next.call(req).await` ile aktarabilir. `next.call(req).await` çağrısı
devamı tüketir; aynı değer üzerinde ikinci bir çağrı bir tür hatasıdır.

- `Next.new`, `WeftRequest` alıp `Response` döndüren bir eşzamansız işlev
  kabul eder. Yakalanan değerler devamla birlikte taşınır.
- `Next.from_handler(handler)`, başarılı bir yanıtı korur ve bir işleyici
  hatasını `into_response()` ile dönüştürür.
- `catch_panic`, `Response` döndüren sıfır argümanlı bir eşzamansız işlevi
  bekler. Sonucu `Result<Response, Text>` olur. Yakalanan bir panik, panik
  iletisini taşır. Çağıran, HTTP durumunu ve yanıt gövdesini seçer.

## `FromRequest` — türlendirilmiş çıkarıcı protokolü {#fromrequest-typed-extractor-protocol}

```verum
public type FromRequest is protocol {
    type Rejection;
    async fn from_request(req: &mut WeftRequest) -> Result<Self, Self.Rejection>;
};
```

Gövde çıkarıcıları (`BodyBytes`, `BodyText`, `Json<T>`), `FromRequest`
protokolünü gerçekleştirir. Çıkarıcıların eşzamansız gövde işlemeyi veya
servis aramalarını bekleyebilmesi için protokol eşzamansızdır.

Yerleşik reddetme türleri doğrudan HTTP yanıtlarına dönüşür:
`ExtractRejection`, `IntoResponse` protokolünü gerçekleştirir ve
`JsonExtractError`, `into_response(self) -> Response` sağlar. İşleyiciler
istek üzerinde `from_request` (veya adlandırılmış bir yardımcı işlev) çağırır
ve `Result.Err(rej)` durumunu `rej.into_response()` ile dönüştürür.

## Yerleşik çıkarıcılar {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn new(v: T) -> PathParam<T> { PathParam { value: v } }
    public fn into_inner(self) -> T { self.value }
}
```

Türlendirilmiş `path_text` ve `path_int` yardımcı işlevlerini kullanarak
adlandırılmış yol yakalamalarını çıkarın. Yüklemle denetlenen yol
yakalamaları için bkz. [İyileştirme türü ile denetlenen rotalar](./refined_routes).

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

Sorgu dizesi parametreleri `QueryParam<T>` (`new` ve `into_inner` ile) ve
karşılık gelen yardımcı işlevleri kullanır:

```verum
public fn query_text(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Text>, ExtractRejection>;

public fn query_text_optional(req: &mut WeftRequest, name: &Text)
    -> Maybe<QueryParam<Text>>;

public fn query_int(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Int>, ExtractRejection>;
```

### `BodyBytes` — ham gövde {#bodybytes-raw-body}

```verum
public type BodyBytes is { inner: List<Byte> };

implement BodyBytes {
    public fn into_inner(self) -> List<Byte> { self.inner }
    public fn as_slice(&self) -> &[Byte] { self.inner.as_slice() }
    public fn len(&self) -> Int { self.inner.len() }
}

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Result.Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

Ham istek gövdesini UTF-8 doğrulaması olmadan kopyalar. Çıkarılan baytları
incelemek için `into_inner`, `as_slice` veya `len` kullanın.

### `BodyText` — UTF-8 gövde {#bodytext-utf-8-body}

```verum
public type BodyText is { inner: Text };

implement BodyText {
    public fn into_inner(self) -> Text { self.inner }
    public fn as_str(&self) -> &Text { &self.inner }
}

implement FromRequest for BodyText {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyText, ExtractRejection> {
        match Text.from_utf8(req.body_bytes()) {
            Result.Ok(t)  => Result.Ok(BodyText { inner: t }),
            Result.Err(_) => Result.Err(ExtractRejection.InvalidBody("non-UTF8 body")),
        }
    }
}
```

Çıkarma sınırında UTF-8 doğrular. İşleyiciler `into_inner()` veya `as_str()`
üzerinden erişilebilen geçerli `Text` alır.

### `Json<T>` — türlendirilmiş JSON gövdesi {#json-typed-json-body}

Weft her isteği şu sırayla denetler:

1. **Content-Type denetimi** — varsayılan ayar, `charset` parametreli bir ortam
   türü dahil olmak üzere `application/json` ve `application/*+json` türlerini
   kabul eder. Eksik bir başlık `MissingContentType` üretir. Diğer ortam türleri
   `WrongContentType` üretir.
2. **Gövde boyutu üst sınırı** — çağıran tarafından yapılandırılır (varsayılan
   1 MiB). Sınır aşımı `Result.Err(PayloadTooLarge { len, cap })` döndürür.
3. **UTF-8 doğrulaması** — geçersiz diziler `Result.Err(InvalidUtf8 { offset })`
   döndürür.
4. **Sözdizimi ayrıştırması** — `core.encoding.json.parse`. Hatalar
   `Result.Err(ParseError { json_err })` üretir.
5. **Tür güdümlü somutlaştırma** — `JsonDeserialize<T>` protokolü aracılığıyla
   `T.from_json(value, path)`. İyileştirme türü ihlalleri
   `Result.Err(RefinementViolation { reason, path })` olarak yukarı taşınır.

`application/json` başlığına ve `73` gövdesine sahip bir istekte
`Json<Int>.from_request` beklemek, `into_inner()` çağrısı `73` döndüren bir
değer üretir. `text/plain` başlığıyla aynı gövde `WrongContentType` üretir.

```verum
public type Json<T> is { inner: T };

implement<T> Json<T> {
    public fn into_inner(self) -> T { self.inner }
    public fn as_ref(&self) -> &T { &self.inner }
}

implement<T> FromRequest for Json<T>
    where T: JsonDeserialize<T>
{
    type Rejection = JsonExtractError;
    async fn from_request(req: &mut WeftRequest) -> Result<Json<T>, JsonExtractError> {
        let value = extract_json<T>(req, JsonExtractorConfig.default())?;
        Result.Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig` {#jsonextractorconfig}

Varsayılan ayar `application/json` ve `application/*+json` kabul eder, bir
content-type başlığı gerektirir ve gövdeyi 1 MiB ile sınırlar. Farklı bir sınır
belirlemek için `with_max_body_bytes` kullanın. Eksik bir başlığın kabul
edilmesi gerektiğinde `relaxed_content_type()` kullanın. Yapılandırmayı
`extract_json<T>(req: &WeftRequest, cfg: JsonExtractorConfig)` işlevine değer
olarak geçirin. `JsonExtractorConfig`, `Clone` ve `Copy` türettiği için
ayarları istekler arasında yeniden kullanılabilir.

```verum
mount core.net.weft.json_extractor.JsonExtractorConfig;

fn json_config() -> JsonExtractorConfig {
    JsonExtractorConfig.default().with_max_body_bytes(65536)
}
```

#### `JsonDeserialize<T>` gerçekleştirimi {#implementing-jsondeserialize}

Weft; `Int`, `Float`, `Bool`, `Text`, `List<T>` ve `Maybe<T>` için
gerçekleştirimler sunar. Bir uygulama türünün JSON gösterimini tanımlamak
için protokolü o tür için gerçekleştirin. Gerçekleştirim, girdi ağacının ve
hataları bildirmek için kullanılan yolun sahipliğini alır. Dizi öğeleri
`$[2]` gibi yollar alır.

Bu tür yerleşik metin kod çözücüyü kullanır. Bir JSON dizesi metnini etikete
aktarır. Farklı bir JSON biçimi çağıranın yolunda bir hata döndürür.

```verum
mount core.encoding.json.JsonValue;
mount core.net.weft.json_extractor.{JsonDeserialize, JsonExtractError};

type Label is (Text);

implement JsonDeserialize<Label> for Label {
    fn from_json(value: JsonValue, path: Text) -> Result<Label, JsonExtractError> {
        let text = Text.from_json(value, path)?;
        Result.Ok(Label(text))
    }
}
```

#### `JsonExtractError` — türlendirilmiş reddetme {#jsonextracterror-typed-rejection}

`JsonExtractError` varyantlarındaki tüm yük alanları `public` olarak tanımlıdır;
böylece dış çağıranlar doğrudan örüntü eşleme yapabilir ve tanılama
bilgilerini inceleyebilir. `JsonExtractError`, `Display`, `Debug`, `PartialEq`
ve `Eq` gerçekleştirir:

```verum
public type JsonExtractError is
    | MissingContentType
    | WrongContentType { public actual: Text }
    | PayloadTooLarge { public len: Int, public cap: Int }
    | InvalidUtf8 { public offset: Int }
    | ParseError { public json_err: JsonError }
    | ShapeMismatch { public reason: Text, public path: Text }
    | RefinementViolation { public reason: Text, public path: Text };
```

```verum
mount core.net.weft.handler.WeftRequest;
mount core.net.weft.json_extractor.{extract_json, JsonExtractError, JsonExtractorConfig};

fn describe_rejection(req: &WeftRequest) -> Text {
    match extract_json<Int>(req, JsonExtractorConfig.default()) {
        Result.Ok(v) => f"ok:{v}",
        Result.Err(JsonExtractError.WrongContentType { actual }) => f"wrong-type:{actual}",
        Result.Err(JsonExtractError.InvalidUtf8 { offset }) => f"bad-utf8:{offset}",
        Result.Err(JsonExtractError.ParseError { json_err }) => f"json:{json_err.line}:{json_err.column}",
        Result.Err(other) => f"{other}",
    }
}
```

`JsonExtractError.into_response(self) -> Response`, her varyantı varsayılan
HTTP durumuyla bir `text/plain; charset=utf-8` yanıtı olarak işler:

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity** (istek yapısal olarak
  ayrıştırıldı ancak bir iyileştirme yüklemini sağlamadı)

400 ile 422 ayrımı önemlidir: istemciler 400'ü düzeltilmiş bir yapıyla
yeniden denemelidir, ancak 422'yi aynı veriyle **denememelidir**.

## İşleyici yazımı — tipik biçim {#handler-authoring-typical-shape}

Bir işleyici türü üzerinde `Handler` gerçekleştirin, `handle` içinde
çıkarıcıları çalıştırın ve her reddetmeyi bir HTTP `Response` değerine
dönüştürün:

```verum
mount core.net.http.Response;
mount core.net.weft.error.{IntoResponse, WeftError};
mount core.net.weft.handler.{Handler, WeftRequest, path_int};
mount core.net.weft.json_extractor.{JsonExtractorConfig, extract_json};
mount core.net.weft.response_ext.resp_text;

type UpdateScoreHandler is ();

implement Handler for UpdateScoreHandler {
    type Error = WeftError;

    async fn handle(&self, mut req: WeftRequest) -> Result<Response, WeftError> {
        let user_id = match path_int(&mut req, &"id") {
            Result.Ok(p) => p.into_inner(),
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let score = match extract_json<Int>(&req, JsonExtractorConfig.default()) {
            Result.Ok(v) => v,
            Result.Err(err) => return Result.Ok(err.into_response()),
        };
        Result.Ok(resp_text(f"updated user {user_id} to {score}"))
    }
}
```

`Handler.Error`, `IntoResponse` kısıtına sahip olduğundan bir işleyici
varsayılan `WeftError` türünü kullanabilir ya da `IntoResponse` gerçekleştiren
bir alan hatası türü tanımlayabilir. Yönlendiriciler ve `Next.from_handler`,
döndürülen hataları HTTP sınırında `into_response()` aracılığıyla dönüştürür.

## `ClosureHandler<F>` — işleyici olarak amaca özel kapanışlar {#closurehandler-ad-hoc-closures-as-handlers}

```verum
public type ClosureHandler<F> is { f: F };

implement<F> ClosureHandler<F> {
    public fn new(f: F) -> ClosureHandler<F> {
        ClosureHandler { f: f }
    }
}

implement<F> Handler for ClosureHandler<F>
    where F: fn(WeftRequest) -> Result<Response, WeftError>
{
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        (self.f)(req)
    }
}
```

İşleyici gövdesi eşzamanlı olduğunda testler ve hızlı prototipler için
kullanışlıdır. Üretim işleyicileri; eşzamansız gövdeler, özel hata türleri
ve izlenebilirlik için doğrudan adlandırılmış türler üzerinde `Handler`
gerçekleştirmelidir.

## Ana akım çerçevelerle karşılaştırma {#comparison-with-mainstream-frameworks}

| Boyut | Ana akım axum tarzı | Weft |
|---|---|---|
| Çıkarıcı mekanizması | Tuple-handler gerçekleştirimleriyle `FromRequest` trait'i | `FromRequest` protokolü (`BodyBytes`, `BodyText`, `Json<T>`) ve adlandırılmış yardımcılar (`path_text`, `path_int`, `query_*`, `extract_json`) |
| İyileştirme türündeki parametreler | Özel newtype sarmalayıcıları | `PathRefinement<T>` (`refined_path_int`, `refined_path_text`) ve `JsonExtractError.RefinementViolation` |
| `Json<T>` türlendirilmiş hataları | Tek bir reddetme enum'ı | Farklı 400 / 413 / 415 / 422 durum eşlemelerine sahip yedi varyant |
| İyileştirme ihlali için 422 | Elle durum eşleme | `JsonExtractError.into_response()` içinde yerleşik |
| Ara katman devamı | İşlev sarmalayıcısı / `Next` yapısı | Tek tüketimi zorunlu kılan afin `Next` türü |
| Bağımlılık enjeksiyonu | Çıkarıcı sarmalayıcıları (`State<T>`, `Extension<T>`) | Verum işlevlerinde açık `using [...]` bağlam tümceleri |

## İlgili belgeler {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Router](./router)
- [İyileştirme türü ile denetlenen rotalar](./refined_routes)
- [Hata modeli](./error)
