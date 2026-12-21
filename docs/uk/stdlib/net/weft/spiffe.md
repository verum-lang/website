---
sidebar_position: 11
title: "Ідентичність робочих навантажень SPIFFE"
description: "Налаштуйте спільне джерело пакетів довіри Weft та інтерпретуйте HTTP-відмови в облікових даних."
locale: "uk"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "312d4a5c64c36d97"
slug: "/uk/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)` та `SpiffeAuthLayer.mtls(provider)` обгортають обробник Weft. Обидва конструктори беруть у володіння один `TrustBundleProvider` усередині `Shared<P>`. Обробники, створені з того самого шару через `Layer.wrap`, спільно використовують цього провайдера, тож його кеш пакетів довіри можна оновлювати на місці. Провайдер має реалізовувати `TrustBundleProvider + Send + Sync + 'static`.

Усі публічні елементи `core.net.weft.spiffe` також реекспортуються з парасолькового модуля `core.net.weft`.

```verum
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;
```

## Обробка запитів {#request-handling}

Шар JWT зчитує заголовок `authorization` і вимагає префікс `Bearer `. Шар mTLS зчитує текст сертифіката, переданий у `x-weft-client-cert`; вважайте цей текст неперевіреними вхідними даними.

В обох режимах поточні функції верифікації Weft (`runtime_validate_jwt_svid` та `runtime_validate_x509_svid` у `core/net/weft/spiffe.vr`) завершуються відмовою за замовчуванням (fail closed) і повертають `AuthRejection.InvalidCredential`, щойно присутній пакет довіри. Відповідно, кожен запит отримує відмову, а внутрішній застосунок не отримує жодного автентифікованого принципала. У разі успішної перевірки `SpiffeAuthHandler` додає заголовок `x-weft-spiffe-id` зі значенням `principal.spiffe_id().to_uri()` перед викликом внутрішнього обробника.

| Вхідні дані | Варіант відмови | Статус HTTP | Тіло відповіді |
|---|---|---|---|
| Потрібні облікові дані відсутні | `MissingCredential` | 401 | `missing credential` |
| Заголовок JWT не має префікса `Bearer ` | `InvalidCredential` | 401 | `invalid credential` |
| Облікові дані присутні, відповідний пакет довіри відсутній | `UntrustedSource` | 403 | `untrusted issuer` |
| Присутні облікові дані та пакет довіри відповідного виду | `InvalidCredential` | 401 | `invalid credential` |

`AuthRejection.Expired` відповідає статусу HTTP 401 із тілом `credential expired`. `AuthRejection` надає методи `http_status(&self) -> Int` та `public_message(&self) -> Text` і реалізує `IntoResponse`.

Відмова є завершеною HTTP-відповіддю. `SpiffeAuthHandler<P, H>` реалізує `Handler`, а його асоційований тип помилки `Error` залишається `H.Error` внутрішнього обробника.

## Пакети довіри {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

Шар запитує у провайдера відповідний пакет для кожного запиту, що надає облікові дані в очікуваному вигляді. Провайдер володіє своїм кешем, політикою оновлення та будь-якою фоновою роботою з оновлення. `JwtBundle` та `X509Bundle` оголошені в `core.security.spiffe.svid`.

## Дані принципала {#principal-data}

`Principal` — це запис, що представляє перевірену ідентичність SPIFFE з такими методами доступу:

```text
Principal.spiffe_id(&self) -> &SpiffeId
Principal.expires_at(&self) -> Instant
Principal.claims(&self) -> &Map<Text, Text>
Principal.matches(&self, pattern: &Text) -> Bool
```

`Principal.matches(pattern)` порівнює URI з `spiffe_id.to_uri()` по одному розділеному `/` сегменту за раз. `*` збігається з одним повним сегментом і не перетинає `/`. Затвор запиту не може створити `Principal`, доки верифікація облікових даних не пройде успішно.

Дивіться [контракт обробника Weft](./handler) та [композицію шарів](./service).
