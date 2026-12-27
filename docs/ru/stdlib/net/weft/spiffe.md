---
sidebar_position: 11
title: "Идентичность рабочих нагрузок SPIFFE"
description: "Настройка TrustBundleProvider, SpiffeAuthLayer, криптографических валидаторов JWT-SVID и X.509-SVID на чистом Verum, HTTP-отказов по учётным данным и семантики сопоставления Principal в Weft."
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal, AuthRejection и криптографические валидаторы JWT-SVID и X.509-SVID на чистом Verum (validate_jwt_svid, validate_jwt_svid_at, validate_x509_svid, validate_x509_svid_at) реализованы в core.net.weft.spiffe; отдельная строка соответствия в INVENTORY.md отсутствует."
locale: "ru"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "871982a9bcd8774c"
slug: "/ru/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` интегрирует идентичность рабочих нагрузок SPIFFE в
конвейер middleware Weft через `SpiffeAuthLayer<P>` и `TrustBundleProvider` на
базе криптографических валидаторов Кольца 5 на чистом Verum как для
учётных данных JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`), так и
для X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`). Все публичные
элементы реэкспортируются из зонтичного модуля `core.net.weft`.

## Быстрый старт {#quick-start}

Разберите идентификатор рабочей нагрузки SPIFFE и проверьте варианты `AuthMode` и `AuthRejection`:

```verum
mount core.net.weft.spiffe.{AuthMode, AuthRejection};
mount core.security.spiffe.id.{SpiffeId};

fn main() {
    let mode = AuthMode.Jwt;
    let rej = AuthRejection.MissingCredential;
    let id = SpiffeId.parse(&"spiffe://prod.example.org/ns/api/sa/gateway").unwrap();
    assert(mode is AuthMode.Jwt);
    assert(rej is AuthRejection.MissingCredential);
    assert_eq(id.trust_domain().as_str(), "prod.example.org");
    print(f"weft spiffe ok: {id.to_uri()}\n");
}
```

## Базовые типы {#core-types}

```verum
// Реализует `Copy` и `Clone`.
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

implement<P: TrustBundleProvider + Send + Sync + 'static> SpiffeAuthLayer<P> {
    public fn jwt(provider: P) -> SpiffeAuthLayer<P>;
    public fn mtls(provider: P) -> SpiffeAuthLayer<P>;
}
```

- `SpiffeAuthLayer.jwt(provider)` и `SpiffeAuthLayer.mtls(provider)` требуют `P: TrustBundleProvider + Send + Sync + 'static`, принимая во владение один провайдер внутри `Shared<P>` и оборачивая обработчики в `SpiffeAuthHandler<P, H>`. Оборачивание обработчиков через `ServiceBuilder.layer(&auth)` разделяет тот же дескриптор провайдера, благодаря чему доверенные наборы можно обновлять на месте.
- `JwtBundle` и `X509Bundle` поступают из `core.security.spiffe.svid`.

## Криптографические валидаторы SVID {#cryptographic-svid-validators}

Оба режима middleware делегируют работу валидаторам Кольца 5 на чистом Verum,
которые также можно вызывать напрямую в коде приложения или детерминированных
модульных тестах:

```verum
public fn validate_jwt_svid(token: &Text, bundle: &JwtBundle)
    -> Result<Principal, AuthRejection>;

public fn validate_jwt_svid_at(token: &Text, bundle: &JwtBundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid(cert_pem: &Text, bundle: &X509Bundle)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid_at(cert_pem: &Text, bundle: &X509Bundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;
```

`validate_jwt_svid` и `validate_x509_svid` проверяют срок действия по текущему
эпохальному времени (`core.time.system_time.epoch_seconds()`). Их варианты `*_at`
принимают явную метку времени Unix (`now_unix: Int`) для детерминированной
верификации без зависимости от часов.

### Валидация JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) {#jwt-svid-validation-validatejwtsvid-validatejwtsvidat}

1. **Проверка заголовка и алгоритма**: декодирует защищённый заголовок JWS через `core.security.jwt.decode_header_only`, отклоняет `alg=none` (`JwtError.AlgNone`), симметричный HMAC и все алгоритмы, кроме EdDSA, принимая только `JwtAlgorithm.EdDSA`.
2. **Разбор JWKS Ed25519 по RFC 7517**: разбирает `bundle.jwks()` строгим декодером JSON (`core.encoding.json.decode_bytes_strict` с ограничением в 1 МиБ) и извлекает публичные ключи `"kty": "OKP"` / `"crv": "Ed25519"` (учитывая опциональные `"alg": "EdDSA"` и `"use": "sig"`, проверяя канонический 43-символьный 32-байтный публичный ключ `"x"` в base64url без заполнения и отклоняя дублирующиеся записи `"kid"` или любой JWK, содержащий поле закрытого ключа `"d"`). Выбор ключа сопоставляет `kid` из заголовка либо откатывается к единственному ключу в одноключевом наборе; некорректные наборы, неизвестный `kid` или неоднозначный поиск среди нескольких ключей возвращают `AuthRejection.UntrustedSource`.
3. **Проверка подписи EdDSA и времени**: криптографически проверяет компактный JWS через `core.security.jwt.verify_compact` с `VerifyOptions.new([JwtAlgorithm.EdDSA], now_unix, 60)` (допуск расхождения часов 60 секунд для `exp` и `nbf`).
4. **Обязательные утверждения SPIFFE и привязка к домену доверия**: требует числовое утверждение `exp` (отклоняя просроченные токены с `AuthRejection.Expired`) и строковое утверждение `sub`, разбираемое через `SpiffeId.parse`. Проверяет `spiffe_id.is_member_of(bundle.trust_domain())`, возвращая `AuthRejection.UntrustedSource` при несовпадении домена доверия.
5. **Построение `Principal`**: копирует строковые, целочисленные и булевы утверждения верхнего уровня JWT в `Principal.claims` (`Map<Text, Text>`, побеждает первый встреченный ключ) и задаёт `Principal.expires_at` по оставшемуся времени до `exp`.

### Валидация X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`) {#x-509-svid-validation-validatex509svid-validatex509svidat}

1. **PEM-цепочка и декодирование DER**: декодирует конечный сертификат и опциональные промежуточные сертификаты из PEM через `Certificate.from_pem_chain(cert_pem)` и разбирает каждый сертификат с помощью `core.security.x509.certificate.parse_certificate`.
2. **Проверки конечного сертификата SPIFFE**: отклоняет любой конечный сертификат с `BasicConstraints cA=TRUE` (`leaf.is_ca()`), требует `leaf.allows_client_auth()` (EKU отсутствует или разрешает `clientAuth` / `anyExtendedKeyUsage`) и требует, чтобы `leaf.uri_sans()` содержал **ровно один** URI SAN, разбираемый как `SpiffeId` и принадлежащий `bundle.trust_domain()` (возвращая `AuthRejection.UntrustedSource` при несовпадении домена доверия).
3. **Построение и валидация пути по RFC 5280 §6.1**: загружает `bundle.cas()` в `core.security.x509.trust_store.TrustStore`, строит цепочки-кандидаты через `core.security.x509.path_building.build_paths(&leaf, &intermediates, &trust)` и запускает `core.security.x509.path_validation.validate_path` (`input_default(chain, now_unix)`) для проверки подписей, интервалов действия, цепочки DN издателя/субъекта, ограничений CA/keyCertSign/pathLen, ограничений имён и критических расширений. Если ни один путь-кандидат не прошёл валидацию, любой `PathError.Expired` отображается в `AuthRejection.Expired`, а остальные ошибки валидации — в `AuthRejection.InvalidCredential`.
4. **Построение `Principal`**: вычисляет `expires_at` из `leaf.validity_unix_bounds()` (`notAfter`) и заполняет `Principal.claims` ключами `"spiffe.trust_domain"` и `"spiffe.path"`.

## Обработка запросов и отображение HTTP-отказов {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: читает заголовок `authorization`, требует префикс `Bearer ` и вызывает `validate_jwt_svid` с `provider.jwt_bundle()`.
- **`AuthMode.Mtls`**: читает PEM-цепочку сертификатов из `x-weft-client-cert` и вызывает `validate_x509_svid` с `provider.x509_bundle()` (относитесь к этому заголовку как к недоверенному вводу, если только он не очищается и не заполняется исключительно доверенным терминатором TLS).
- При успешной валидации `SpiffeAuthHandler` записывает заголовок `x-weft-spiffe-id` со значением `principal.spiffe_id().to_uri()` перед вызовом внутреннего обработчика.
- При отказе `SpiffeAuthHandler<P, H>` возвращает завершённый HTTP `Response` (сохраняя `Handler.Error = H.Error`):

| Условие запроса | Вариант `AuthRejection` | Статус HTTP | Тело ответа |
| --- | --- | :---: | --- |
| Отсутствует обязательный заголовок | `MissingCredential` | `401` | `missing credential` |
| В заголовке JWT отсутствует префикс `Bearer `, используется `alg=none` или неподдерживаемый алгоритм, не проходит проверка EdDSA либо отсутствует/искажено поле `exp`/`sub` | `InvalidCredential` | `401` | `invalid credential` |
| Искажённый X.509 PEM/DER, у конечного сертификата `cA=TRUE`, EKU запрещает `clientAuth`, число URI SAN не равно 1 или недопустимый SPIFFE ID, либо не прошла валидация пути по RFC 5280 §6.1 | `InvalidCredential` | `401` | `invalid credential` |
| Просроченный JWT-SVID (`exp` за пределами допуска 60 с) или просроченная цепочка сертификатов X.509-SVID | `Expired` | `401` | `credential expired` |
| Отсутствует или искажён доверенный набор, неизвестный/неоднозначный JWK `kid`, нет пути X.509 к ЦС из набора или SPIFFE ID вне `bundle.trust_domain()` | `UntrustedSource` | `403` | `untrusted issuer` |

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

## Рабочий пример middleware {#worked-server-example}

```verum
mount core.base.protocols.{Send, Sync};
mount core.net.http.{Method, Response};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthHandler, SpiffeAuthLayer, TrustBundleProvider};
mount core.security.spiffe.svid.{JwtBundle, X509Bundle};

type StaticBundles is {
    trust_domain: Text,
    jwks_json: Text,
};

implement Send for StaticBundles {}
implement Sync for StaticBundles {}

implement TrustBundleProvider for StaticBundles {
    fn x509_bundle(&self) -> Maybe<X509Bundle> { Maybe.None }
    fn jwt_bundle(&self) -> Maybe<JwtBundle> {
        Maybe.Some(JwtBundle.new(self.trust_domain.clone(), self.jwks_json.clone()))
    }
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

fn build_spiffe_app(bundles: StaticBundles) -> SpiffeAuthHandler<StaticBundles, Router> {
    let router = Router.new()
        .route("/whoami", Method.Get, WhoAmIHandler);

    let auth = SpiffeAuthLayer.jwt(bundles);
    ServiceBuilder.new(router)
        .layer(&auth)
        .build()
}
```

## См. также {#see-also}

- [`core.security.spiffe`](/ru/docs/stdlib/security/spiffe) — `SpiffeId`, `X509Svid`, `JwtSvid`, доверенные наборы и вспомогательные функции `X509Certificate.{allows_client_auth, uri_sans}`.
- [Обработчики и экстракторы FromRequest](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Модель ошибок](./error)
