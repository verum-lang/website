---
sidebar_position: 11
title: "Ідентичність робочих навантажень SPIFFE"
description: "Налаштуйте TrustBundleProvider і SpiffeAuthLayer у Weft, чисті Verum-валідатори JWT-SVID і X.509-SVID, HTTP-відмови в облікових даних та семантику зіставлення Principal."
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal, AuthRejection і чисті Verum-криптографічні валідатори JWT-SVID та X.509-SVID (validate_jwt_svid, validate_jwt_svid_at, validate_x509_svid, validate_x509_svid_at) реалізовані в core.net.weft.spiffe; окремого рядка відповідності в INVENTORY.md немає."
locale: "uk"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "871982a9bcd8774c"
slug: "/uk/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` інтегрує ідентичність робочих навантажень SPIFFE у
конвеєр посередницького ПЗ Weft через `SpiffeAuthLayer<P>` і
`TrustBundleProvider` на основі чистих Verum-криптографічних валідаторів
Кільця 5 як для облікових даних JWT-SVID (`validate_jwt_svid` /
`validate_jwt_svid_at`), так і для X.509-SVID (`validate_x509_svid` /
`validate_x509_svid_at`). Усі публічні елементи реекспортуються з
парасолькового модуля `core.net.weft`.

## Швидкий старт {#quick-start}

Розберіть ідентифікатор робочого навантаження SPIFFE та перевірте варіанти `AuthMode` і `AuthRejection`:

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

## Базові типи {#core-types}

```verum
// Реалізує `Copy` і `Clone`.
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

- `SpiffeAuthLayer.jwt(provider)` та `SpiffeAuthLayer.mtls(provider)` вимагають `P: TrustBundleProvider + Send + Sync + 'static`, беруть у володіння один провайдер усередині `Shared<P>` і обгортають обробники в `SpiffeAuthHandler<P, H>`. Обгортання обробників через `ServiceBuilder.layer(&auth)` спільно використовує той самий дескриптор провайдера, тож пакети довіри можна оновлювати на місці.
- `JwtBundle` і `X509Bundle` походять із `core.security.spiffe.svid`.

## Криптографічні валідатори SVID {#cryptographic-svid-validators}

Обидва режими посередницького ПЗ делегують до чистих Verum-валідаторів
Кільця 5, які також можна викликати безпосередньо в коді застосунку або
детермінованих модульних тестах:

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

`validate_jwt_svid` та `validate_x509_svid` перевіряють термін дії відносно
поточного часу епохи (`core.time.system_time.epoch_seconds()`). Їхні
відповідники `*_at` приймають явну мітку часу Unix (`now_unix: Int`) для
детермінованої верифікації без залежності від годинника.

### Валідація JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) {#jwt-svid-validation-validatejwtsvid-validatejwtsvidat}

1. **Перевірка заголовка та алгоритму**: декодує захищений заголовок JWS через `core.security.jwt.decode_header_only`, відхиляє `alg=none` (`JwtError.AlgNone`), симетричний HMAC та всі не-EdDSA алгоритми, приймаючи лише `JwtAlgorithm.EdDSA`.
2. **Розбір JWKS Ed25519 за RFC 7517**: розбирає `bundle.jwks()` за допомогою суворого декодування JSON (`core.encoding.json.decode_bytes_strict`, обмежено 1 МіБ) і витягує публічні ключі `"kty": "OKP"` / `"crv": "Ed25519"` (враховуючи необов'язкові `"alg": "EdDSA"` і `"use": "sig"`, валідуючи канонічний 43-символьний невирівняний base64url 32-байтовий матеріал відкритого ключа `"x"` та відхиляючи дублікати `"kid"` або будь-який JWK, що містить поле закритого ключа `"d"`). Вибір ключа збігається із заголовковим `kid` або бере єдиний ключ в одноключовому пакеті; пошкоджені пакети, невідомий `kid` або неоднозначний пошук у багатоключовому пакеті повертають `AuthRejection.UntrustedSource`.
3. **Перевірка підпису EdDSA та часу**: криптографічно верифікує компактний JWS через `core.security.jwt.verify_compact` із `VerifyOptions.new([JwtAlgorithm.EdDSA], now_unix, 60)` (допуск на розбіжність годинників у 60 секунд для `exp` і `nbf`).
4. **Обов'язкові твердження SPIFFE та прив'язка до домену довіри**: вимагає числове твердження `exp` (відхиляючи прострочені токени через `AuthRejection.Expired`) і рядкове твердження `sub`, що розбирається через `SpiffeId.parse`. Перевіряє `spiffe_id.is_member_of(bundle.trust_domain())`, повертаючи `AuthRejection.UntrustedSource` у разі невідповідності домену довіри.
5. **Побудова `Principal`**: копіює рядкові, цілочисельні та булеві твердження JWT верхнього рівня до `Principal.claims` (`Map<Text, Text>`, перемагає перший побачений ключ) та встановлює `Principal.expires_at` із залишку часу життя до `exp`.

### Валідація X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`) {#x-509-svid-validation-validatex509svid-validatex509svidat}

1. **Ланцюжок PEM і декодування DER**: декодує кінцевий та необов'язкові проміжні сертифікати з PEM через `Certificate.from_pem_chain(cert_pem)` і розбирає кожен сертифікат через `core.security.x509.certificate.parse_certificate`.
2. **Перевірки кінцевого сертифіката SPIFFE**: відхиляє будь-який кінцевий сертифікат із `BasicConstraints cA=TRUE` (`leaf.is_ca()`), вимагає `leaf.allows_client_auth()` (EKU відсутнє або дозволяє `clientAuth` / `anyExtendedKeyUsage`) і вимагає, щоб `leaf.uri_sans()` містив **рівно один** URI SAN, який розбирається як `SpiffeId`, що належить `bundle.trust_domain()` (повертаючи `AuthRejection.UntrustedSource` для невідповідного домену довіри).
3. **Побудова та валідація шляху за RFC 5280 §6.1**: завантажує `bundle.cas()` у `core.security.x509.trust_store.TrustStore`, будує кандидати ланцюжків через `core.security.x509.path_building.build_paths(&leaf, &intermediates, &trust)` і запускає `core.security.x509.path_validation.validate_path` (`input_default(chain, now_unix)`) для перевірки підписів, інтервалів дії, ланцюгування DN видавця/суб'єкта, обмежень CA/`keyCertSign`/`pathLen`, обмежень імен і критичних розширень. Якщо жоден шлях-кандидат не проходить валідацію, будь-яка `PathError.Expired` відображається в `AuthRejection.Expired`, а інші помилки валідації — в `AuthRejection.InvalidCredential`.
4. **Побудова `Principal`**: визначає `expires_at` із `leaf.validity_unix_bounds()` (`notAfter`) та заповнює `Principal.claims` ключами `"spiffe.trust_domain"` і `"spiffe.path"`.

## Обробка запитів і відображення HTTP-відмов {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: читає заголовок `authorization`, вимагає префікса `Bearer ` і викликає `validate_jwt_svid` із `provider.jwt_bundle()`.
- **`AuthMode.Mtls`**: читає ланцюжок сертифікатів PEM з `x-weft-client-cert` і викликає `validate_x509_svid` із `provider.x509_bundle()` (ставтеся до цього заголовка як до недовіреного вводу, якщо його не очищає та не заповнює виключно довірений термінатор TLS).
- У разі успішної валідації `SpiffeAuthHandler` проставляє `x-weft-spiffe-id` значенням `principal.spiffe_id().to_uri()` перед викликом внутрішнього обробника.
- У разі відмови `SpiffeAuthHandler<P, H>` повертає сформовану відповідь HTTP `Response` (зберігаючи `Handler.Error = H.Error`):

| Умова запиту | Варіант `AuthRejection` | Статус HTTP | Тіло відповіді |
| --- | --- | :---: | --- |
| Обов'язковий заголовок відсутній | `MissingCredential` | `401` | `missing credential` |
| Заголовок JWT не містить префікса `Bearer `, використовує `alg=none` або непідтримуваний алгоритм, провалює перевірку EdDSA або не має / має пошкоджені `exp`/`sub` | `InvalidCredential` | `401` | `invalid credential` |
| Пошкоджений X.509 PEM/DER, кінцевий сертифікат має `cA=TRUE`, EKU забороняє `clientAuth`, кількість URI SAN не дорівнює 1 або некоректний SPIFFE ID, чи провалена валідація шляху RFC 5280 §6.1 | `InvalidCredential` | `401` | `invalid credential` |
| Прострочений JWT-SVID (`exp` поза 60-секундним допуском) або прострочений ланцюжок сертифікатів X.509-SVID | `Expired` | `401` | `credential expired` |
| Пакет довіри відсутній або пошкоджений, JWK `kid` невідомий/неоднозначний, немає шляху X.509 до CA пакета або SPIFFE ID поза `bundle.trust_domain()` | `UntrustedSource` | `403` | `untrusted issuer` |

`AuthRejection` надає `http_status(&self) -> Int`, `public_message(&self) -> Text` і реалізує `IntoResponse`.

## Інспекція `Principal` {#principal-inspection}

`Principal` представляє перевірену ідентичність SPIFFE й надає:

| Метод | Сигнатура | Семантика |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Позичає розібраний SPIFFE ID |
| `expires_at` | `expires_at(&self) -> Instant` | Повертає мітку часу завершення терміну дії облікових даних |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Позичає перевірені твердження (claims) JWT/SVID |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | Порівнює `spiffe_id.to_uri()` посегментно (роздільник `/`); `*` відповідає одному повному сегменту без перетину `/` |

## Робочий приклад посередницького ПЗ {#worked-server-example}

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

## Див. також {#see-also}

- [`core.security.spiffe`](/uk/docs/stdlib/security/spiffe) — `SpiffeId`, `X509Svid`, `JwtSvid`, пакети довіри та допоміжні методи `X509Certificate.{allows_client_auth, uri_sans}`.
- [Обробник та екстрактори FromRequest](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Модель помилок](./error)
