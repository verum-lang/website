---
sidebar_position: 11
title: SPIFFE iş yükü kimliği
description: "Weft'in TrustBundleProvider ve SpiffeAuthLayer bileşenlerini yapılandırın, HTTP kimlik bilgisi retlerini yorumlayın ve Principal eşleme semantiğini inceleyin."
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal ve AuthRejection core.net.weft.spiffe içinde uygulanmıştır; SVID kriptografik doğrulaması doğrulayıcı tümleşimi beklenirken şu anda kapalı (fail-closed) başarısız olur ve INVENTORY.md üzerinde ayrı bir uyumluluk satırı bulunmamaktadır."
locale: "tr"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "4b8f98e2ecf6ac7a"
slug: "/tr/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe`, SPIFFE iş yükü kimliğini `SpiffeAuthLayer<P>` ve
`TrustBundleProvider` aracılığıyla bir Weft ara katman hattına tümleştirir.
Tüm genel öğeler `core.net.weft` şemsiyesinden yeniden dışa aktarılır.

:::warning{title="Geçerli kapalı başarısız (fail-closed) SVID doğrulama sınırlaması"}
Her iki çalışma zamanı doğrulama giriş noktası (`core/net/weft/spiffe.vr`
içindeki `runtime_validate_jwt_svid` ve `runtime_validate_x509_svid`) eşleşen
bir güven paketi bulunduğunda şu anda **kapalı başarısız (fail closed)** olur
ve `AuthRejection.InvalidCredential` döndürür. Sonuç olarak, kriptografik
SVID doğrulaması bağlanana kadar `SpiffeAuthLayer` şu anda her isteği
HTTP 401 (veya hiçbir güven paketi yüklenmediğinde 403) ile reddeder ve iç
işleyiciye hiçbir doğrulanmış `Principal` ulaşmaz.
:::

## Temel türler {#core-types}

```verum
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;

public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

- `SpiffeAuthLayer.jwt(provider)` ve `SpiffeAuthLayer.mtls(provider)`, `Shared<P>` içinde tek bir `TrustBundleProvider` sahipliğini alır. İşleyicileri `ServiceBuilder.layer(&auth)` aracılığıyla sarmalamak aynı sağlayıcı tutamacını paylaşır; böylece güven paketleri yerinde yenilenebilir.
- `JwtBundle` ve `X509Bundle`, `core.security.spiffe.svid` içinden gelir.

## İstek işleme ve HTTP ret eşlemesi {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: `authorization` başlığını okur ve `Bearer ` ön ekini gerektirir.
- **`AuthMode.Mtls`**: `x-weft-client-cert` içinden eş sertifika metnini okur (yalnızca güvenilen bir TLS sonlandırıcı tarafından temizlenip doldurulmadıkça bu başlığı doğrulanmamış girdi olarak ele alın).
- Başarılı doğrulamada `SpiffeAuthHandler`, iç işleyiciyi çağırmadan önce `x-weft-spiffe-id` başlığını `principal.spiffe_id().to_uri()` ile damgalar.
- Reddetmede `SpiffeAuthHandler<P, H>` tamamlanmış bir HTTP `Response` döndürür (`Handler.Error = H.Error` korunur):

| İstek koşulu | `AuthRejection` varyantı | HTTP durumu | Yanıt gövdesi |
| --- | --- | :---: | --- |
| Gerekli başlık eksik | `MissingCredential` | `401` | `missing credential` |
| JWT başlığında `Bearer ` ön eki eksik | `InvalidCredential` | `401` | `invalid credential` |
| Kimlik bilgisi mevcut, eşleşen güven paketi yok | `UntrustedSource` | `403` | `untrusted issuer` |
| Kimlik bilgisi ve eşleşen güven paketi mevcut (geçerli kapalı başarısız yolu) | `InvalidCredential` | `401` | `invalid credential` |
| Süresi dolmuş SVID | `Expired` | `401` | `credential expired` |

`AuthRejection`, `http_status(&self) -> Int`, `public_message(&self) -> Text`
yöntemlerini sunar ve `IntoResponse` uygular.

## `Principal` incelemesi {#principal-inspection}

`Principal` doğrulanmış bir SPIFFE kimliğini temsil eder ve şunları sunar:

| Yöntem | İmza | Semantik |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Ayrıştırılmış SPIFFE kimliğini ödünç alır |
| `expires_at` | `expires_at(&self) -> Instant` | Kimlik bilgisi son kullanma zaman damgasını döndürür |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Doğrulanmış JWT/SVID hak taleplerini ödünç alır |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | `spiffe_id.to_uri()` değerini kesim kesim (`/` ayırmalı) karşılaştırır; `*`, `/` geçmeden tek bir tam kesimle eşleşir |

## Uygulamalı sunucu örneği {#worked-server-example}

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer, TrustBundleProvider};
mount core.security.spiffe.svid.{JwtBundle, X509Bundle};

type StaticBundles is {
    jwt: Maybe<JwtBundle>,
    x509: Maybe<X509Bundle>,
};

implement TrustBundleProvider for StaticBundles {
    fn x509_bundle(&self) -> Maybe<X509Bundle> { self.x509.clone() }
    fn jwt_bundle(&self) -> Maybe<JwtBundle> { self.jwt.clone() }
    fn reload(&self) -> Result<(), Text> { Result.Ok(()) }
}

type WhoAmIHandler is ();

implement Handler for WhoAmIHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let caller = match req.header(&"x-weft-spiffe-id") {
            Maybe.Some(id) => id.clone(),
            Maybe.None     => "unauthenticated",
        };
        Result.Ok(resp_text(f"caller={caller}"))
    }
}

async fn run_spiffe_server(bundles: StaticBundles) -> Result<(), Text> {
    let router = Router.new()
        .route("/whoami", Method.Get, WhoAmIHandler);

    let auth = SpiffeAuthLayer.jwt(bundles);
    let app = ServiceBuilder.new(router)
        .layer(&auth)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8443")?;
    server.serve().await
}
```

## Ayrıca bkz. {#see-also}

- [İşleyici ve FromRequest çıkarıcıları](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Hata modeli](./error)
