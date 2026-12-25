---
sidebar_position: 11
title: "Идентичность рабочих нагрузок SPIFFE"
description: "Настройка TrustBundleProvider и SpiffeAuthLayer в Weft, интерпретация HTTP-отказов по учётным данным и инспекция семантики сопоставления Principal."
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal и AuthRejection реализованы в core.net.weft.spiffe; криптографическая верификация SVID в настоящее время завершается отказом (fail closed) до интеграции верификатора, а отдельная строка соответствия в INVENTORY.md отсутствует."
locale: "ru"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "4b8f98e2ecf6ac7a"
slug: "/ru/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` интегрирует идентичность рабочих нагрузок SPIFFE в
конвейер middleware Weft через `SpiffeAuthLayer<P>` и `TrustBundleProvider`.
Все публичные элементы реэкспортируются из зонтичного модуля `core.net.weft`.

:::warning{title="Текущее ограничение валидации SVID в режиме fail-closed"}
Обе точки входа валидации во время выполнения (`runtime_validate_jwt_svid` и
`runtime_validate_x509_svid` в `core/net/weft/spiffe.vr`) в настоящее время
работают в режиме **fail-closed** и возвращают `AuthRejection.InvalidCredential`
всякий раз, когда присутствует подходящий доверенный набор. В результате
`SpiffeAuthLayer` сейчас отклоняет каждый запрос с HTTP 401 (или 403, если
доверенный набор не загружен), и ни один аутентифицированный `Principal` не
достигает внутреннего обработчика до подключения криптографической верификации SVID.
:::

## Базовые типы {#core-types}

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

- `SpiffeAuthLayer.jwt(provider)` и `SpiffeAuthLayer.mtls(provider)` принимают во владение один `TrustBundleProvider` внутри `Shared<P>`. Оборачивание обработчиков через `ServiceBuilder.layer(&auth)` разделяет тот же дескриптор провайдера, благодаря чему доверенные наборы можно обновлять на месте.
- `JwtBundle` и `X509Bundle` поступают из `core.security.spiffe.svid`.

## Обработка запросов и отображение HTTP-отказов {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: читает заголовок `authorization` и требует префикс `Bearer `.
- **`AuthMode.Mtls`**: читает текст сертификата пира из заголовка `x-weft-client-cert` (относитесь к этому заголовку как к недоверенному вводу, если только он не очищается и не заполняется исключительно доверенным терминатором TLS).
- При успешной валидации `SpiffeAuthHandler` записывает заголовок `x-weft-spiffe-id` со значением `principal.spiffe_id().to_uri()` перед вызовом внутреннего обработчика.
- При отказе `SpiffeAuthHandler<P, H>` возвращает завершённый HTTP `Response` (сохраняя `Handler.Error = H.Error`):

| Условие запроса | Вариант `AuthRejection` | Статус HTTP | Тело ответа |
| --- | --- | :---: | --- |
| Отсутствует обязательный заголовок | `MissingCredential` | `401` | `missing credential` |
| В заголовке JWT отсутствует префикс `Bearer ` | `InvalidCredential` | `401` | `invalid credential` |
| Учётные данные присутствуют, подходящий доверенный набор отсутствует | `UntrustedSource` | `403` | `untrusted issuer` |
| Учётные данные и подходящий доверенный набор присутствуют (текущий путь fail-closed) | `InvalidCredential` | `401` | `invalid credential` |
| Просроченный SVID | `Expired` | `401` | `credential expired` |

`AuthRejection` предоставляет методы `http_status(&self) -> Int`,
`public_message(&self) -> Text` и реализует `IntoResponse`.

## Инспекция `Principal` {#principal-inspection}

`Principal` представляет проверенную идентичность SPIFFE и предоставляет:

| Метод | Сигнатура | Семантика |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Заимствует разобранный SPIFFE ID |
| `expires_at` | `expires_at(&self) -> Instant` | Возвращает отметку времени истечения срока действия учётных данных |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Заимствует проверенные утверждения (claims) JWT/SVID |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | Сравнивает `spiffe_id.to_uri()` по сегментам (разделитель `/`); `*` совпадает с одним полным сегментом, не пересекая `/` |

## Рабочий пример сервера {#worked-server-example}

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

## См. также {#see-also}

- [Обработчики и экстракторы FromRequest](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Модель ошибок](./error)
