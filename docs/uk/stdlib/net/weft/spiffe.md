---
sidebar_position: 11
title: "Ідентичність робочих навантажень SPIFFE"
description: "Налаштуйте TrustBundleProvider і SpiffeAuthLayer у Weft, інтерпретуйте HTTP-відмови в облікових даних та інспектуйте семантику зіставлення Principal."
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal і AuthRejection реалізовані в core.net.weft.spiffe; криптографічна перевірка SVID наразі завершується закритою відмовою (fail-closed) до інтеграції верифікатора, а окремого рядка відповідності в INVENTORY.md немає."
locale: "uk"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "4b8f98e2ecf6ac7a"
slug: "/uk/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` інтегрує ідентичність робочих навантажень SPIFFE у
конвеєр посередницького ПЗ Weft через `SpiffeAuthLayer<P>` і `TrustBundleProvider`.
Усі публічні елементи реекспортуються з парасолькового модуля `core.net.weft`.

:::warning{title="Поточне обмеження fail-closed валідації SVID"}
Обидві точки входу валідації часу виконання (`runtime_validate_jwt_svid` і `runtime_validate_x509_svid` у `core/net/weft/spiffe.vr`) наразі **завершуються закритою відмовою (fail closed)** і повертають `AuthRejection.InvalidCredential`, щойно наявний відповідний пакет довіри. Унаслідок цього `SpiffeAuthLayer` наразі відхиляє кожен запит із кодом HTTP 401 (або 403, коли не завантажено жодного пакета довіри), і жоден автентифікований `Principal` не доходить до внутрішнього обробника, доки не буде підключено криптографічну верифікацію SVID.
:::

## Базові типи {#core-types}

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

- `SpiffeAuthLayer.jwt(provider)` та `SpiffeAuthLayer.mtls(provider)` беруть у володіння один `TrustBundleProvider` усередині `Shared<P>`. Обгортання обробників через `ServiceBuilder.layer(&auth)` спільно використовує той самий дескриптор провайдера, тож пакети довіри можна оновлювати на місці.
- `JwtBundle` і `X509Bundle` походять із `core.security.spiffe.svid`.

## Обробка запитів і відображення HTTP-відмов {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: читає заголовок `authorization` і вимагає префікса `Bearer `.
- **`AuthMode.Mtls`**: читає текст сертифіката клієнта з `x-weft-client-cert` (ставтеся до цього заголовка як до недовіреного вводу, якщо його не очищає та не заповнює виключно довірений термінатор TLS).
- У разі успішної валідації `SpiffeAuthHandler` проставляє `x-weft-spiffe-id` значенням `principal.spiffe_id().to_uri()` перед викликом внутрішнього обробника.
- У разі відмови `SpiffeAuthHandler<P, H>` повертає сформовану відповідь HTTP `Response` (зберігаючи `Handler.Error = H.Error`):

| Умова запиту | Варіант `AuthRejection` | Статус HTTP | Тіло відповіді |
| --- | --- | :---: | --- |
| Обов'язковий заголовок відсутній | `MissingCredential` | `401` | `missing credential` |
| Заголовок JWT не містить префікса `Bearer ` | `InvalidCredential` | `401` | `invalid credential` |
| Облікові дані наявні, відповідний пакет довіри відсутній | `UntrustedSource` | `403` | `untrusted issuer` |
| Облікові дані та відповідний пакет довіри наявні (поточний шлях fail-closed) | `InvalidCredential` | `401` | `invalid credential` |
| Термін дії SVID вичерпано | `Expired` | `401` | `credential expired` |

`AuthRejection` надає `http_status(&self) -> Int`, `public_message(&self) -> Text` і реалізує `IntoResponse`.

## Інспекція `Principal` {#principal-inspection}

`Principal` представляє перевірену ідентичність SPIFFE й надає:

| Метод | Сигнатура | Семантика |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Позичає розібраний SPIFFE ID |
| `expires_at` | `expires_at(&self) -> Instant` | Повертає мітку часу завершення терміну дії облікових даних |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Позичає перевірені твердження (claims) JWT/SVID |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | Порівнює `spiffe_id.to_uri()` посегментно (роздільник `/`); `*` відповідає одному повному сегменту без перетину `/` |

## Робочий приклад сервера {#worked-server-example}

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

## Див. також {#see-also}

- [Обробник та екстрактори FromRequest](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Модель помилок](./error)
