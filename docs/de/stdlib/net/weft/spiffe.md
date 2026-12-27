---
sidebar_position: 11
title: "SPIFFE-Workload-Identität"
description: "Wefts TrustBundleProvider, SpiffeAuthLayer, reine Verum-JWT-SVID- und X.509-SVID-Validatoren, HTTP-Abweisungen von Zugangsdaten und Principal-Abgleichsemantik konfigurieren."
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal, AuthRejection sowie reine Verum-JWT-SVID- und X.509-SVID-Kryptographie-Validatoren (validate_jwt_svid, validate_jwt_svid_at, validate_x509_svid, validate_x509_svid_at) sind in core.net.weft.spiffe implementiert; in INVENTORY.md existiert keine eigene Konformitätszeile."
locale: "de"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "871982a9bcd8774c"
slug: "/de/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` integriert SPIFFE-Workload-Identität über
`SpiffeAuthLayer<P>` und `TrustBundleProvider` in eine Weft-Middleware-Pipeline,
gestützt durch reine Verum-Ring-5-Kryptographie-Validatoren sowohl für
JWT-SVID- (`validate_jwt_svid` / `validate_jwt_svid_at`) als auch für
X.509-SVID-Zugangsdaten (`validate_x509_svid` / `validate_x509_svid_at`). Alle
öffentlichen Elemente werden vom Dachmodul `core.net.weft` re-exportiert.

## Schnellstart {#quick-start}

Parsen Sie einen SPIFFE-Workload-Identifikator und prüfen Sie `AuthMode`- und `AuthRejection`-Varianten:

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

## Kerntypen {#core-types}

```verum
// Implementiert `Copy` und `Clone`.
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

- `SpiffeAuthLayer.jwt(provider)` und `SpiffeAuthLayer.mtls(provider)` erfordern
  `P: TrustBundleProvider + Send + Sync + 'static`, übernehmen den Besitz genau
  eines Providers innerhalb eines `Shared<P>` und verpacken Handler in
  `SpiffeAuthHandler<P, H>`. Das Einwickeln von Handlern über
  `ServiceBuilder.layer(&auth)` teilt sich dasselbe Provider-Handle, sodass
  Trust-Bundles direkt vor Ort aktualisiert werden können.
- `JwtBundle` und `X509Bundle` stammen aus `core.security.spiffe.svid`.

## Kryptografische SVID-Validatoren {#cryptographic-svid-validators}

Beide Middleware-Modi delegieren an reine Verum-Ring-5-Validatoren, die auch
direkt in Anwendungscode oder deterministischen Unit-Tests aufgerufen werden
können:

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

`validate_jwt_svid` und `validate_x509_svid` werten den Ablauf gegen die
aktuelle Wanduhr-Epochenzeit (`core.time.system_time.epoch_seconds()`) aus.
Ihre `*_at`-Gegenstücke akzeptieren einen expliziten Unix-Zeitstempel
(`now_unix: Int`) für eine deterministische Verifikation ohne Uhrabhängigkeit.

### JWT-SVID-Validierung (`validate_jwt_svid` / `validate_jwt_svid_at`) {#jwt-svid-validation-validatejwtsvid-validatejwtsvidat}

1. **Header- und Algorithmusdurchsetzung**: Dekodiert den geschützten JWS-Header über `core.security.jwt.decode_header_only`, weist `alg=none` (`JwtError.AlgNone`), symmetrisches HMAC und alle Nicht-EdDSA-Algorithmen ab und akzeptiert ausschließlich `JwtAlgorithm.EdDSA`.
2. **RFC-7517-Ed25519-JWKS-Parsing**: Parst `bundle.jwks()` mit strenger JSON-Dekodierung (`core.encoding.json.decode_bytes_strict`, begrenzt auf 1 MiB) und extrahiert öffentliche `"kty": "OKP"`- / `"crv": "Ed25519"`-Schlüssel (unter Berücksichtigung optionaler `"alg": "EdDSA"` und `"use": "sig"`, Validierung von kanonischem 43-stelligem, ungepolstertem Base64url-32-Byte-`"x"`-Schlüsselmaterial und Abweisung doppelter `"kid"`-Einträge sowie jedes JWK mit privatem Schlüsselfeld `"d"`). Die Schlüsselauswahl gleicht das `kid` des Headers ab oder fällt in einem Einzelschlüssel-Bundle auf den einzigen Schlüssel zurück; fehlerhafte Bundles, unbekanntes `kid` oder mehrdeutige Mehrschlüssel-Abfragen geben `AuthRejection.UntrustedSource` zurück.
3. **EdDSA-Signatur- und Zeitverifikation**: Verifiziert das kompakte JWS kryptografisch über `core.security.jwt.verify_compact` mit `VerifyOptions.new([JwtAlgorithm.EdDSA], now_unix, 60)` (60 Sekunden Uhrzeit-Toleranzspielraum auf `exp` und `nbf`).
4. **Verpflichtende SPIFFE-Claims und Trust-Domain-Bindung**: Erfordert einen numerischen `exp`-Claim (abgelaufene Token werden mit `AuthRejection.Expired` abgewiesen) und einen String-`sub`-Claim, der sich über `SpiffeId.parse` parsen lässt. Prüft `spiffe_id.is_member_of(bundle.trust_domain())` und liefert bei abweichender Trust-Domain `AuthRejection.UntrustedSource`.
5. **Konstruktion von `Principal`**: Kopiert String-, Integer- und Boolean-Top-Level-JWT-Claims in `Principal.claims` (`Map<Text, Text>`, erster gesehener Schlüssel gewinnt) und setzt `Principal.expires_at` auf die verbleibende Lebensdauer bis `exp`.

### X.509-SVID-Validierung (`validate_x509_svid` / `validate_x509_svid_at`) {#x-509-svid-validation-validatex509svid-validatex509svidat}

1. **PEM-Kette und DER-Dekodierung**: Dekodiert das Blattzertifikat sowie optionale Zwischenzertifikate aus PEM über `Certificate.from_pem_chain(cert_pem)` und parst jedes Zertifikat mit `core.security.x509.certificate.parse_certificate`.
2. **SPIFFE-Blattprüfungen**: Weist jedes Blattzertifikat mit `BasicConstraints cA=TRUE` (`leaf.is_ca()`) ab, verlangt `leaf.allows_client_auth()` (EKU abwesend oder `clientAuth` / `anyExtendedKeyUsage` erlaubend) und verlangt, dass `leaf.uri_sans()` **genau einen** als `SpiffeId` zu `bundle.trust_domain()` gehörenden URI-SAN enthält (bei abweichender Trust-Domain wird `AuthRejection.UntrustedSource` zurückgegeben).
3. **Pfadaufbau und -validierung nach RFC 5280 §6.1**: Lädt `bundle.cas()` in `core.security.x509.trust_store.TrustStore`, baut Kandidatenketten mit `core.security.x509.path_building.build_paths(&leaf, &intermediates, &trust)` und führt `core.security.x509.path_validation.validate_path` (`input_default(chain, now_unix)`) aus, um Signaturen, Gültigkeitsintervalle, Aussteller-/Subjekt-DN-Verkettung, CA-/keyCertSign-/pathLen-Grenzen, Namensbeschränkungen und kritische Erweiterungen zu prüfen. Wenn kein Kandidatenpfad validiert, wird jedes `PathError.Expired` auf `AuthRejection.Expired` und andere Validierungsfehler auf `AuthRejection.InvalidCredential` abgebildet.
4. **Konstruktion von `Principal`**: Leitet `expires_at` aus `leaf.validity_unix_bounds()` (`notAfter`) ab und füllt `Principal.claims` mit `"spiffe.trust_domain"` und `"spiffe.path"`.

## Anfrageverarbeitung und HTTP-Abweisungsabbildung {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: Liest den Header `authorization`, verlangt das Präfix `Bearer ` und ruft `validate_jwt_svid` gegen `provider.jwt_bundle()` auf.
- **`AuthMode.Mtls`**: Liest die PEM-Zertifikatskette aus `x-weft-client-cert` und ruft `validate_x509_svid` gegen `provider.x509_bundle()` auf (behandeln Sie diesen Header als unverifizierte Eingabe, sofern er nicht ausschließlich durch einen vertrauenswürdigen TLS-Terminator entfernt und gesetzt wird).
- Bei erfolgreicher Validierung setzt `SpiffeAuthHandler` `x-weft-spiffe-id` auf `principal.spiffe_id().to_uri()`, bevor der innere Handler aufgerufen wird.
- Bei Ablehnung gibt `SpiffeAuthHandler<P, H>` eine vollständige HTTP-`Response` zurück (unter Beibehaltung von `Handler.Error = H.Error`):

| Anfragebedingung | `AuthRejection`-Variante | HTTP-Status | Antwort-Body |
| --- | --- | :---: | --- |
| Erforderlicher Header fehlt | `MissingCredential` | `401` | `missing credential` |
| JWT-Header hat kein `Bearer `-Präfix, nutzt `alg=none` oder nicht unterstützten Algorithmus, scheitert an der EdDSA-Verifikation oder `exp`/`sub` fehlt bzw. ist fehlerhaft | `InvalidCredential` | `401` | `invalid credential` |
| X.509 PEM/DER fehlerhaft, Blatt hat `cA=TRUE`, EKU verbietet `clientAuth`, Anzahl der URI-SANs ist nicht 1 oder ungültige SPIFFE-ID, oder Pfadvalidierung nach RFC 5280 §6.1 schlägt fehl | `InvalidCredential` | `401` | `invalid credential` |
| Abgelaufenes JWT-SVID (`exp` jenseits von 60 s Toleranz) oder abgelaufene X.509-SVID-Zertifikatskette | `Expired` | `401` | `credential expired` |
| Trust-Bundle fehlt/fehlerhaft, JWK-`kid` unbekannt/mehrdeutig, kein X.509-Pfad zu einer Bundle-CA oder SPIFFE-ID außerhalb von `bundle.trust_domain()` | `UntrustedSource` | `403` | `untrusted issuer` |

`AuthRejection` stellt `http_status(&self) -> Int` und
`public_message(&self) -> Text` bereit und implementiert `IntoResponse`.

## `Principal`-Inspektion {#principal-inspection}

`Principal` repräsentiert eine validierte SPIFFE-Identität und bietet:

| Methode | Signatur | Semantik |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Leiht die geparste SPIFFE-ID aus |
| `expires_at` | `expires_at(&self) -> Instant` | Gibt den Ablaufzeitstempel der Zugangsdaten zurück |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Leiht verifizierte JWT-/SVID-Claims aus |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | Vergleicht `spiffe_id.to_uri()` segmentweise (`/`-getrennt); `*` passt auf ein vollständiges Segment, ohne `/` zu überschreiten |

## Ausgearbeitetes Middleware-Beispiel {#worked-server-example}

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

## Siehe auch {#see-also}

- [`core.security.spiffe`](/de/docs/stdlib/security/spiffe) — `SpiffeId`, `X509Svid`, `JwtSvid`, Trust-Bundles sowie `X509Certificate.{allows_client_auth, uri_sans}`-Helfer.
- [Handler & FromRequest-Extraktoren](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Fehlermodell](./error)
