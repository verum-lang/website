---
sidebar_position: 11
title: "Идентичность рабочих нагрузок SPIFFE"
description: "Настройка общего источника доверенных наборов сертификатов Weft и интерпретация HTTP-отказов по учётным данным."
locale: "ru"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "312d4a5c64c36d97"
slug: "/ru/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)` и `SpiffeAuthLayer.mtls(provider)` оборачивают обработчик Weft. Оба конструктора принимают во владение один `TrustBundleProvider` внутри `Shared<P>`. Обработчики, созданные из одного и того же слоя через `Layer.wrap`, разделяют этот провайдер, благодаря чему его кэш доверенных наборов можно обновлять на месте. Провайдер должен реализовывать `TrustBundleProvider + Send + Sync + 'static`.

Все публичные элементы `core.net.weft.spiffe` также реэкспортируются из зонтичного модуля `core.net.weft`.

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

## Обработка запросов {#request-handling}

Слой JWT читает заголовок `authorization` и требует префикс `Bearer `. Слой mTLS читает текст сертификата, переданный в `x-weft-client-cert`; относитесь к этому тексту как к непроверенным входным данным.

В обоих режимах текущие функции проверки Weft (`runtime_validate_jwt_svid` и `runtime_validate_x509_svid` в `core/net/weft/spiffe.vr`) отказывают по умолчанию (fail closed) и возвращают `AuthRejection.InvalidCredential` всякий раз, когда присутствует доверенный набор. Поэтому каждый запрос получает отказ, а внутреннее приложение не получает аутентифицированного принципала. При успешной проверке `SpiffeAuthHandler` проставляет заголовок `x-weft-spiffe-id` значением `principal.spiffe_id().to_uri()` перед вызовом внутреннего обработчика.

| Входные данные | Вариант отказа | Статус HTTP | Тело ответа |
|---|---|---|---|
| Требуемые учётные данные отсутствуют | `MissingCredential` | 401 | `missing credential` |
| В заголовке JWT отсутствует префикс `Bearer ` | `InvalidCredential` | 401 | `invalid credential` |
| Учётные данные есть, соответствующий доверенный набор отсутствует | `UntrustedSource` | 403 | `untrusted issuer` |
| Присутствуют учётные данные и набор соответствующего вида | `InvalidCredential` | 401 | `invalid credential` |

`AuthRejection.Expired` отображается в HTTP-статус 401 с телом `credential expired`. `AuthRejection` предоставляет методы `http_status(&self) -> Int` и `public_message(&self) -> Text`, а также реализует `IntoResponse`.

Отказ представляет собой завершённый HTTP-ответ. `SpiffeAuthHandler<P, H>` реализует `Handler`, и его ассоциированный тип ошибки `Error` остаётся равным `H.Error` внутреннего обработчика.

## Доверенные наборы (Trust bundles) {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

Слой запрашивает у провайдера соответствующий набор для каждого запроса, содержащего учётные данные в ожидаемой форме. Провайдер владеет своим кэшем, политикой обновления и любой фоновой работой по обновлению. `JwtBundle` и `X509Bundle` объявлены в `core.security.spiffe.svid`.

## Данные принципала {#principal-data}

`Principal` — это запись, представляющая проверенную идентичность SPIFFE со следующими методами доступа:

```text
Principal.spiffe_id(&self) -> &SpiffeId
Principal.expires_at(&self) -> Instant
Principal.claims(&self) -> &Map<Text, Text>
Principal.matches(&self, pattern: &Text) -> Bool
```

`Principal.matches(pattern)` сравнивает URI из `spiffe_id.to_uri()` посегментно с разделителем `/`. Символ `*` соответствует одному полному сегменту и не пересекает `/`. Шлюз запросов не может сформировать `Principal`, пока проверка учётных данных не завершится успешно.

См. [контракт обработчика Weft](./handler) и [композицию слоёв](./service).
