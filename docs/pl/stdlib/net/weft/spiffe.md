---
sidebar_position: 11
title: Tożsamość obciążenia SPIFFE
description: Konfiguracja współdzielonego źródła pakietów zaufania Weft oraz interpretacja odmów poświadczeń HTTP.
locale: "pl"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "312d4a5c64c36d97"
slug: "/pl/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)` oraz `SpiffeAuthLayer.mtls(provider)` opakowują handler Weft. Oba konstruktory przejmują na własność jeden `TrustBundleProvider` wewnątrz `Shared<P>`. Handlery zbudowane z tej samej warstwy poprzez `Layer.wrap` współdzielą tego dostawcę, dzięki czemu jego pamięć podręczna pakietów zaufania może być odświeżana w miejscu. Dostawca musi implementować `TrustBundleProvider + Send + Sync + 'static`.

Wszystkie publiczne elementy z `core.net.weft.spiffe` są również reeksportowane przez moduł parasolowy `core.net.weft`.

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

## Obsługa żądań {#request-handling}

Warstwa JWT odczytuje nagłówek `authorization` i wymaga prefiksu `Bearer `. Warstwa mTLS odczytuje tekst certyfikatu przekazany w `x-weft-client-cert`; tekst ten należy traktować jako niezweryfikowane dane wejściowe.

W obu trybach bieżące funkcje weryfikujące Weft (`runtime_validate_jwt_svid` oraz `runtime_validate_x509_svid` w `core/net/weft/spiffe.vr`) zamykają dostęp w razie błędu (fail-closed) i zwracają `AuthRejection.InvalidCredential`, ilekroć pakiet jest obecny. Każde żądanie otrzymuje więc odmowę, a wewnętrzna aplikacja nie otrzymuje uwierzytelnionego podmiotu. Gdy weryfikacja zakończy się pomyślnie, `SpiffeAuthHandler` wpisuje do `x-weft-spiffe-id` wartość `principal.spiffe_id().to_uri()` przed wywołaniem wewnętrznego handlera.

| Dane wejściowe | Wariant odmowy | Status HTTP | Treść odpowiedzi |
|---|---|---|---|
| Brak wymaganego poświadczenia | `MissingCredential` | 401 | `missing credential` |
| Nagłówek JWT nie ma prefiksu `Bearer ` | `InvalidCredential` | 401 | `invalid credential` |
| Poświadczenie obecne, brak odpowiadającego pakietu zaufania | `UntrustedSource` | 403 | `untrusted issuer` |
| Obecne poświadczenie oraz pasujący rodzaj pakietu | `InvalidCredential` | 401 | `invalid credential` |

`AuthRejection.Expired` mapuje się na status HTTP 401 z treścią `credential expired`. `AuthRejection` udostępnia `http_status(&self) -> Int`, `public_message(&self) -> Text` oraz implementuje `IntoResponse`.

Odmowa jest gotową odpowiedzią HTTP. `SpiffeAuthHandler<P, H>` implementuje `Handler`, a jego typ powiązany `Error` pozostaje typem `H.Error` wewnętrznego handlera.

## Pakiety zaufania {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

Warstwa odpytuje dostawcę o odpowiedni pakiet przy każdym żądaniu dostarczającym poświadczenie w oczekiwanej postaci. Dostawca jest właścicielem swojej pamięci podręcznej, polityki odświeżania oraz ewentualnych prac odświeżających w tle. `JwtBundle` oraz `X509Bundle` są zadeklarowane w `core.security.spiffe.svid`.

## Dane podmiotu {#principal-data}

`Principal` jest rekordem reprezentującym zweryfikowaną tożsamość SPIFFE z następującymi metodami dostępowymi:

```text
Principal.spiffe_id(&self) -> &SpiffeId
Principal.expires_at(&self) -> Instant
Principal.claims(&self) -> &Map<Text, Text>
Principal.matches(&self, pattern: &Text) -> Bool
```

`Principal.matches(pattern)` porównuje URI z `spiffe_id.to_uri()` po jednym segmencie rozdzielonym znakiem `/` naraz. Znak `*` dopasowuje jeden pełny segment i nie przekracza `/`. Bramka żądań nie może wyprodukować wartości `Principal`, dopóki weryfikacja poświadczeń nie zakończy się pomyślnie.

Zobacz [kontrakt handlera Weft](./handler) oraz [kompozycję warstw](./service).
