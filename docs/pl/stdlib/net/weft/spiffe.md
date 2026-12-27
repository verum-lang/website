---
sidebar_position: 11
title: Tożsamość obciążenia SPIFFE
description: "Konfiguracja TrustBundleProvider i SpiffeAuthLayer w Weft, kryptograficznych walidatorów JWT-SVID i X.509-SVID w czystym Verum, odrzuceń poświadczeń HTTP oraz semantyki dopasowywania Principal."
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal, AuthRejection oraz kryptograficzne walidatory JWT-SVID i X.509-SVID w czystym Verum (validate_jwt_svid, validate_jwt_svid_at, validate_x509_svid, validate_x509_svid_at) są zaimplementowane w core.net.weft.spiffe; w INVENTORY.md nie ma dedykowanego wiersza zgodności."
locale: "pl"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "871982a9bcd8774c"
slug: "/pl/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` integruje tożsamość obciążenia SPIFFE z potokiem middleware Weft poprzez `SpiffeAuthLayer<P>` oraz `TrustBundleProvider`, w oparciu o kryptograficzne walidatory Pierścienia 5 w czystym Verum zarówno dla poświadczeń JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`), jak i X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`). Wszystkie publiczne elementy są reeksportowane z parasola `core.net.weft`.

## Szybki start {#quick-start}

Sparsuj identyfikator obciążenia SPIFFE oraz sprawdź warianty `AuthMode` i `AuthRejection`:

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

## Typy podstawowe {#core-types}

```verum
// Implementuje `Copy` oraz `Clone`.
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

- `SpiffeAuthLayer.jwt(provider)` oraz `SpiffeAuthLayer.mtls(provider)` wymagają `P: TrustBundleProvider + Send + Sync + 'static`, przejmując na własność jednego dostawcę wewnątrz `Shared<P>` i opakowując handlery w `SpiffeAuthHandler<P, H>`. Opakowywanie handlerów przez `ServiceBuilder.layer(&auth)` współdzieli ten sam uchwyt dostawcy, dzięki czemu pakiety zaufania można odświeżać w miejscu.
- `JwtBundle` i `X509Bundle` pochodzą z `core.security.spiffe.svid`.

## Kryptograficzne walidatory SVID {#cryptographic-svid-validators}

Oba tryby middleware delegują do walidatorów Pierścienia 5 w czystym Verum, które można również wywoływać bezpośrednio w kodzie aplikacji lub deterministycznych testach jednostkowych:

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

`validate_jwt_svid` oraz `validate_x509_svid` oceniają wygaśnięcie względem bieżącego czasu epoki zegara ściennego (`core.time.system_time.epoch_seconds()`). Ich odpowiedniki `*_at` przyjmują jawny uniksowy znacznik czasu (`now_unix: Int`) w celu deterministycznej weryfikacji bez zależności od zegara.

### Walidacja JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) {#jwt-svid-validation-validatejwtsvid-validatejwtsvidat}

1. **Egzekwowanie nagłówka i algorytmu**: dekoduje chroniony nagłówek JWS przez `core.security.jwt.decode_header_only`, odrzuca `alg=none` (`JwtError.AlgNone`), symetryczne HMAC i wszystkie algorytmy inne niż EdDSA, akceptując wyłącznie `JwtAlgorithm.EdDSA`.
2. **Parsowanie JWKS Ed25519 wg RFC 7517**: parsuje `bundle.jwks()` z użyciem ścisłego dekodowania JSON (`core.encoding.json.decode_bytes_strict`, z limitem 1 MiB) i wyodrębnia publiczne klucze `"kty": "OKP"` / `"crv": "Ed25519"` (respektując opcjonalne `"alg": "EdDSA"` i `"use": "sig"`, walidując kanoniczny 43-znakowy niedopełniony base64url 32-bajtowy materiał klucza publicznego `"x"` oraz odrzucając zduplikowane wpisy `"kid"` lub dowolny JWK zawierający pole klucza prywatnego `"d"`). Wybór klucza dopasowuje `kid` z nagłówka albo wybiera jedyny klucz w pakiecie jednokluczowym; zniekształcone pakiety, nieznany `kid` lub niejednoznaczne wyszukiwania wielokluczowe zwracają `AuthRejection.UntrustedSource`.
3. **Weryfikacja podpisu EdDSA i czasu**: weryfikuje kryptograficznie zwarty JWS przez `core.security.jwt.verify_compact` z `VerifyOptions.new([JwtAlgorithm.EdDSA], now_unix, 60)` (60-sekundowy margines odchylenia zegara dla `exp` i `nbf`).
4. **Obowiązkowe roszczenia SPIFFE i powiązanie z domeną zaufania**: wymaga liczbowego roszczenia `exp` (odrzucając wygasłe tokeny przez `AuthRejection.Expired`) oraz napisowego roszczenia `sub` parsowalnego przez `SpiffeId.parse`. Weryfikuje `spiffe_id.is_member_of(bundle.trust_domain())`, zwracając `AuthRejection.UntrustedSource` przy niezgodności domeny zaufania.
5. **Konstrukcja `Principal`**: kopiuje napisowe, całkowitoliczbowe i logiczne roszczenia JWT najwyższego poziomu do `Principal.claims` (`Map<Text, Text>`, wygrywa pierwszy napotkany klucz) i ustawia `Principal.expires_at` na podstawie pozostałego czasu życia do `exp`.

### Walidacja X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`) {#x-509-svid-validation-validatex509svid-validatex509svidat}

1. **Łańcuch PEM i dekodowanie DER**: dekoduje certyfikat liścia oraz opcjonalne certyfikaty pośrednie z PEM przez `Certificate.from_pem_chain(cert_pem)` i parsuje każdy certyfikat za pomocą `core.security.x509.certificate.parse_certificate`.
2. **Sprawdzenia liścia SPIFFE**: odrzuca każdy certyfikat liścia z `BasicConstraints cA=TRUE` (`leaf.is_ca()`), wymaga `leaf.allows_client_auth()` (brak EKU albo zezwolenie na `clientAuth` / `anyExtendedKeyUsage`) oraz wymaga, aby `leaf.uri_sans()` zawierało **dokładnie jeden** URI SAN parsowalny jako `SpiffeId` należący do `bundle.trust_domain()` (zwracając `AuthRejection.UntrustedSource` dla niezgodnej domeny zaufania).
3. **Budowanie i walidacja ścieżki wg RFC 5280 §6.1**: wczytuje `bundle.cas()` do `core.security.x509.trust_store.TrustStore`, buduje kandydujące łańcuchy przez `core.security.x509.path_building.build_paths(&leaf, &intermediates, &trust)` i uruchamia `core.security.x509.path_validation.validate_path` (`input_default(chain, now_unix)`), aby zweryfikować podpisy, przedziały ważności, łańcuchy DN wystawcy/podmiotu, limity CA/`keyCertSign`/`pathLen`, ograniczenia nazw oraz rozszerzenia krytyczne. Jeśli żadna kandydująca ścieżka nie przejdzie walidacji, dowolny błąd `PathError.Expired` mapuje się na `AuthRejection.Expired`, a pozostałe błędy walidacji mapują się na `AuthRejection.InvalidCredential`.
4. **Konstrukcja `Principal`**: wyznacza `expires_at` z `leaf.validity_unix_bounds()` (`notAfter`) i wypełnia `Principal.claims` kluczami `"spiffe.trust_domain"` oraz `"spiffe.path"`.

## Obsługa żądań i mapowanie odrzuceń HTTP {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: odczytuje nagłówek `authorization`, wymaga prefiksu `Bearer ` i wywołuje `validate_jwt_svid` względem `provider.jwt_bundle()`.
- **`AuthMode.Mtls`**: odczytuje łańcuch certyfikatów PEM z `x-weft-client-cert` i wywołuje `validate_x509_svid` względem `provider.x509_bundle()` (traktuj ten nagłówek jako niezaufane dane wejściowe, chyba że jest usuwany i wypełniany wyłącznie przez zaufany terminator TLS).
- Po udanej walidacji `SpiffeAuthHandler` zapisuje w `x-weft-spiffe-id` wartość `principal.spiffe_id().to_uri()` przed wywołaniem wewnętrznego handlera.
- Przy odmowie `SpiffeAuthHandler<P, H>` zwraca gotową odpowiedź HTTP `Response` (zachowując `Handler.Error = H.Error`):

| Warunek żądania | Wariant `AuthRejection` | Status HTTP | Treść odpowiedzi |
| --- | --- | :---: | --- |
| Brak wymaganego nagłówka | `MissingCredential` | `401` | `missing credential` |
| Nagłówek JWT nie ma prefiksu `Bearer `, używa `alg=none` lub nieobsługiwanego algorytmu, nie przechodzi weryfikacji EdDSA albo brakuje mu lub ma zniekształcone `exp`/`sub` | `InvalidCredential` | `401` | `invalid credential` |
| Zniekształcony PEM/DER X.509, liść ma `cA=TRUE`, EKU zabrania `clientAuth`, liczba URI SAN jest różna od 1 lub zawiera niepoprawny SPIFFE ID, albo walidacja ścieżki wg RFC 5280 §6.1 kończy się niepowodzeniem | `InvalidCredential` | `401` | `invalid credential` |
| Wygasły JWT-SVID (`exp` poza 60 s marginesem) lub wygasły łańcuch certyfikatów X.509-SVID | `Expired` | `401` | `credential expired` |
| Brak lub zniekształcony pakiet zaufania, nieznany/niejednoznaczny JWK `kid`, brak ścieżki X.509 do CA z pakietu lub SPIFFE ID poza `bundle.trust_domain()` | `UntrustedSource` | `403` | `untrusted issuer` |

`AuthRejection` udostępnia `http_status(&self) -> Int`, `public_message(&self) -> Text` oraz implementuje `IntoResponse`.

## Inspekcja `Principal` {#principal-inspection}

`Principal` reprezentuje zweryfikowaną tożsamość SPIFFE i udostępnia:

| Metoda | Sygnatura | Semantyka |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Pożycza sparsowany SPIFFE ID |
| `expires_at` | `expires_at(&self) -> Instant` | Zwraca znacznik czasu wygaśnięcia poświadczenia |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Pożycza zweryfikowane roszczenia JWT/SVID |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | Porównuje `spiffe_id.to_uri()` segment po segmencie (rozdzielone `/`); `*` dopasowuje jeden pełny segment bez przekraczania `/` |

## Kompletny przykład middleware {#worked-server-example}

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

## Zobacz też {#see-also}

- [`core.security.spiffe`](/pl/docs/stdlib/security/spiffe) — `SpiffeId`, `X509Svid`, `JwtSvid`, pakiety zaufania oraz funkcje pomocnicze `X509Certificate.{allows_client_auth, uri_sans}`.
- [Ekstraktory Handler i FromRequest](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Model błędów](./error)
