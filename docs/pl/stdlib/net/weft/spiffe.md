---
sidebar_position: 11
title: Tożsamość obciążenia SPIFFE
description: "Konfiguracja TrustBundleProvider i SpiffeAuthLayer w Weft, interpretacja odrzuceń poświadczeń HTTP oraz badanie semantyki dopasowywania Principal."
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal oraz AuthRejection są zaimplementowane w core.net.weft.spiffe; weryfikacja kryptograficzna SVID obecnie zawodzi bezpiecznie (fail-closed) do czasu podpięcia weryfikatora, a w INVENTORY.md nie ma dedykowanego wiersza zgodności."
locale: "pl"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "4b8f98e2ecf6ac7a"
slug: "/pl/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` integruje tożsamość obciążenia SPIFFE z potokiem middleware Weft poprzez `SpiffeAuthLayer<P>` oraz `TrustBundleProvider`. Wszystkie publiczne elementy są reeksportowane z parasola `core.net.weft`.

:::warning{title="Bieżące ograniczenie walidacji SVID z bezpiecznym zamykaniem (fail-closed)"}
Oba punkty wejścia walidacji w czasie wykonania (`runtime_validate_jwt_svid` oraz `runtime_validate_x509_svid` w `core/net/weft/spiffe.vr`) obecnie **zamykają dostęp bezpiecznie (fail-closed)** i zwracają `AuthRejection.InvalidCredential`, ilekroć obecny jest pasujący pakiet zaufania. W rezultacie `SpiffeAuthLayer` obecnie odrzuca każde żądanie kodem HTTP 401 (lub 403, gdy nie wczytano pakietu zaufania), a do wewnętrznego handlera nie dociera żaden uwierzytelniony `Principal` do czasu podpięcia kryptograficznej weryfikacji SVID.
:::

## Typy podstawowe {#core-types}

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

- `SpiffeAuthLayer.jwt(provider)` oraz `SpiffeAuthLayer.mtls(provider)` przejmują na własność jednego dostawcę `TrustBundleProvider` wewnątrz `Shared<P>`. Opakowywanie handlerów przez `ServiceBuilder.layer(&auth)` współdzieli ten sam uchwyt dostawcy, dzięki czemu pakiety zaufania można odświeżać w miejscu.
- `JwtBundle` i `X509Bundle` pochodzą z `core.security.spiffe.svid`.

## Obsługa żądań i mapowanie odrzuceń HTTP {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: odczytuje nagłówek `authorization` i wymaga prefiksu `Bearer `.
- **`AuthMode.Mtls`**: odczytuje tekst certyfikatu partnera z `x-weft-client-cert` (traktuj ten nagłówek jako niezaufane dane wejściowe, chyba że jest usuwany i wypełniany wyłącznie przez zaufany terminator TLS).
- Po udanej walidacji `SpiffeAuthHandler` zapisuje w `x-weft-spiffe-id` wartość `principal.spiffe_id().to_uri()` przed wywołaniem wewnętrznego handlera.
- Przy odmowie `SpiffeAuthHandler<P, H>` zwraca gotową odpowiedź HTTP `Response` (zachowując `Handler.Error = H.Error`):

| Warunek żądania | Wariant `AuthRejection` | Status HTTP | Treść odpowiedzi |
| --- | --- | :---: | --- |
| Brak wymaganego nagłówka | `MissingCredential` | `401` | `missing credential` |
| Nagłówek JWT nie ma prefiksu `Bearer ` | `InvalidCredential` | `401` | `invalid credential` |
| Poświadczenie obecne, brak pasującego pakietu zaufania | `UntrustedSource` | `403` | `untrusted issuer` |
| Obecne poświadczenie i pasujący pakiet zaufania (bieżąca ścieżka fail-closed) | `InvalidCredential` | `401` | `invalid credential` |
| Wygasły SVID | `Expired` | `401` | `credential expired` |

`AuthRejection` udostępnia `http_status(&self) -> Int`, `public_message(&self) -> Text` oraz implementuje `IntoResponse`.

## Inspekcja `Principal` {#principal-inspection}

`Principal` reprezentuje zweryfikowaną tożsamość SPIFFE i udostępnia:

| Metoda | Sygnatura | Semantyka |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Pożycza sparsowany SPIFFE ID |
| `expires_at` | `expires_at(&self) -> Instant` | Zwraca znacznik czasu wygaśnięcia poświadczenia |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Pożycza zweryfikowane roszczenia JWT/SVID |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | Porównuje `spiffe_id.to_uri()` segment po segmencie (rozdzielone `/`); `*` dopasowuje jeden pełny segment bez przekraczania `/` |

## Kompletny przykład serwera {#worked-server-example}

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

## Zobacz też {#see-also}

- [Ekstraktory Handler i FromRequest](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Model błędów](./error)
