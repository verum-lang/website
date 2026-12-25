---
sidebar_position: 11
title: "SPIFFE-Workload-Identität"
description: "Wefts TrustBundleProvider und SpiffeAuthLayer konfigurieren, HTTP-Abweisungen von Zugangsdaten interpretieren und Principal-Abgleichsemantik inspizieren."
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal und AuthRejection sind in core.net.weft.spiffe implementiert; die kryptografische SVID-Verifikation schlägt derzeit bis zur Integration des Verifizierers sicherheitsgerichtet fehl, und in INVENTORY.md existiert keine eigene Konformitätszeile."
locale: "de"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "4b8f98e2ecf6ac7a"
slug: "/de/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` integriert SPIFFE-Workload-Identität über
`SpiffeAuthLayer<P>` und `TrustBundleProvider` in eine Weft-Middleware-Pipeline.
Alle öffentlichen Elemente werden vom Dachmodul `core.net.weft` re-exportiert.

:::warning{title="Aktuelle Fail-Closed-Einschränkung bei der SVID-Validierung"}
Beide Laufzeit-Validierungseinstiegspunkte (`runtime_validate_jwt_svid` und
`runtime_validate_x509_svid` in `core/net/weft/spiffe.vr`) schlagen derzeit
**sicherheitsgerichtet fehl (fail closed)** und geben
`AuthRejection.InvalidCredential` zurück, sobald ein passendes Trust-Bundle
vorhanden ist. Infolgedessen weist `SpiffeAuthLayer` derzeit jede Anfrage mit
HTTP 401 (oder 403, wenn kein Trust-Bundle geladen ist) ab, und kein
authentifizierter `Principal` erreicht den inneren Handler, bis die
kryptografische SVID-Verifikation angebunden ist.
:::

## Kerntypen {#core-types}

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

- `SpiffeAuthLayer.jwt(provider)` und `SpiffeAuthLayer.mtls(provider)`
  übernehmen den Besitz genau eines `TrustBundleProvider` innerhalb eines
  `Shared<P>`. Das Einwickeln von Handlern über `ServiceBuilder.layer(&auth)`
  teilt sich dasselbe Provider-Handle, sodass Trust-Bundles direkt vor Ort
  aktualisiert werden können.
- `JwtBundle` und `X509Bundle` stammen aus `core.security.spiffe.svid`.

## Anfrageverarbeitung und HTTP-Abweisungsabbildung {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: Liest den Header `authorization` und verlangt das Präfix `Bearer `.
- **`AuthMode.Mtls`**: Liest den Peer-Zertifikatstext aus `x-weft-client-cert` (behandeln Sie diesen Header als unverifizierte Eingabe, sofern er nicht ausschließlich durch einen vertrauenswürdigen TLS-Terminator entfernt und gesetzt wird).
- Bei erfolgreicher Validierung setzt `SpiffeAuthHandler` `x-weft-spiffe-id` auf `principal.spiffe_id().to_uri()`, bevor der innere Handler aufgerufen wird.
- Bei Ablehnung gibt `SpiffeAuthHandler<P, H>` eine vollständige HTTP-`Response` zurück (unter Beibehaltung von `Handler.Error = H.Error`):

| Anfragebedingung | `AuthRejection`-Variante | HTTP-Status | Antwort-Body |
| --- | --- | :---: | --- |
| Erforderlicher Header fehlt | `MissingCredential` | `401` | `missing credential` |
| JWT-Header hat kein `Bearer `-Präfix | `InvalidCredential` | `401` | `invalid credential` |
| Zugangsdaten vorhanden, passendes Trust-Bundle fehlt | `UntrustedSource` | `403` | `untrusted issuer` |
| Zugangsdaten und passendes Trust-Bundle vorhanden (aktueller Fail-Closed-Pfad) | `InvalidCredential` | `401` | `invalid credential` |
| Abgelaufenes SVID | `Expired` | `401` | `credential expired` |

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

## Ausgearbeitetes Server-Beispiel {#worked-server-example}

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

## Siehe auch {#see-also}

- [Handler & FromRequest-Extraktoren](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Fehlermodell](./error)
