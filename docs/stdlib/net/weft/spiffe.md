---
sidebar_position: 11
title: SPIFFE workload identity
description: Configure Weft's TrustBundleProvider and SpiffeAuthLayer, interpret HTTP credential rejections, and inspect Principal matching semantics.
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal, and AuthRejection are implemented in core.net.weft.spiffe; SVID cryptographic verification currently fails closed pending verifier integration, and no dedicated conformance row exists in INVENTORY.md."
---

# `core.net.weft.spiffe`

`core.net.weft.spiffe` integrates SPIFFE workload identity into a Weft middleware pipeline via `SpiffeAuthLayer<P>` and `TrustBundleProvider`. All public items are re-exported from the `core.net.weft` umbrella.

:::warning{title="Current fail-closed SVID validation limitation"}
Both runtime validation entry points (`runtime_validate_jwt_svid` and `runtime_validate_x509_svid` in `core/net/weft/spiffe.vr`) currently **fail closed** and return `AuthRejection.InvalidCredential` whenever a matching trust bundle is present. As a result, `SpiffeAuthLayer` currently rejects every request with HTTP 401 (or 403 when no trust bundle is loaded), and no authenticated `Principal` reaches the inner handler until cryptographic SVID verification is wired in.
:::

## Core types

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

- `SpiffeAuthLayer.jwt(provider)` and `SpiffeAuthLayer.mtls(provider)` take ownership of one `TrustBundleProvider` inside `Shared<P>`. Wrapping handlers via `ServiceBuilder.layer(&auth)` shares the same provider handle so trust bundles can be refreshed in place.
- `JwtBundle` and `X509Bundle` come from `core.security.spiffe.svid`.

## Request handling and HTTP rejection mapping

- **`AuthMode.Jwt`**: reads the `authorization` header and requires the `Bearer ` prefix.
- **`AuthMode.Mtls`**: reads peer certificate text from `x-weft-client-cert` (treat this header as unverified input unless stripped and populated exclusively by a trusted TLS terminator).
- On successful validation, `SpiffeAuthHandler` stamps `x-weft-spiffe-id` with `principal.spiffe_id().to_uri()` before invoking the inner handler.
- On refusal, `SpiffeAuthHandler<P, H>` returns a completed HTTP `Response` (keeping `Handler.Error = H.Error`):

| Request condition | `AuthRejection` variant | HTTP status | Response body |
| --- | --- | :---: | --- |
| Required header missing | `MissingCredential` | `401` | `missing credential` |
| JWT header lacks `Bearer ` prefix | `InvalidCredential` | `401` | `invalid credential` |
| Credential present, matching trust bundle absent | `UntrustedSource` | `403` | `untrusted issuer` |
| Credential and matching trust bundle present (current fail-closed path) | `InvalidCredential` | `401` | `invalid credential` |
| Expired SVID | `Expired` | `401` | `credential expired` |

`AuthRejection` exposes `http_status(&self) -> Int`, `public_message(&self) -> Text`, and implements `IntoResponse`.

## `Principal` inspection

`Principal` represents a validated SPIFFE identity and exposes:

| Method | Signature | Semantics |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Borrows the parsed SPIFFE ID |
| `expires_at` | `expires_at(&self) -> Instant` | Returns credential expiration timestamp |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Borrows verified JWT/SVID claims |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | Compares `spiffe_id.to_uri()` segment-by-segment (`/`-delimited); `*` matches one full segment without crossing `/` |

## Worked server example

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

## See also

- [Handler & FromRequest extractors](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Error model](./error)
