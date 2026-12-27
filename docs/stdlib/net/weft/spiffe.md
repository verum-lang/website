---
sidebar_position: 11
title: SPIFFE workload identity
description: Configure Weft's TrustBundleProvider, SpiffeAuthLayer, pure-Verum JWT-SVID and X.509-SVID validators, HTTP credential rejections, and Principal matching semantics.
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal, AuthRejection, and pure-Verum JWT-SVID and X.509-SVID cryptographic validators (validate_jwt_svid, validate_jwt_svid_at, validate_x509_svid, validate_x509_svid_at) are implemented in core.net.weft.spiffe; no dedicated conformance row exists in INVENTORY.md."
---

# `core.net.weft.spiffe`

`core.net.weft.spiffe` integrates SPIFFE workload identity into a Weft middleware pipeline via `SpiffeAuthLayer<P>` and `TrustBundleProvider`, backed by Ring-5 pure-Verum cryptographic validators for both JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) and X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`) credentials. All public items are re-exported from the `core.net.weft` umbrella.

## Quick start {#quick-start}

Parse a SPIFFE workload identifier and inspect `AuthMode` and `AuthRejection` variants:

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

## Core types

```verum
// Implements `Copy` and `Clone`.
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

- `SpiffeAuthLayer.jwt(provider)` and `SpiffeAuthLayer.mtls(provider)` require `P: TrustBundleProvider + Send + Sync + 'static`, taking ownership of one provider inside `Shared<P>` and wrapping handlers into `SpiffeAuthHandler<P, H>`. Wrapping handlers via `ServiceBuilder.layer(&auth)` shares the same provider handle so trust bundles can be refreshed in place.
- `JwtBundle` and `X509Bundle` come from `core.security.spiffe.svid`.

## Cryptographic SVID validators

Both middleware modes delegate to pure-Verum Ring-5 validators that can also be called directly in application code or deterministic unit tests:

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

`validate_jwt_svid` and `validate_x509_svid` evaluate expiry against the current wall-clock epoch time (`core.time.system_time.epoch_seconds()`). Their `*_at` counterparts accept an explicit Unix timestamp (`now_unix: Int`) for deterministic verification without clock dependence.

### JWT-SVID validation (`validate_jwt_svid` / `validate_jwt_svid_at`)

1. **Header & algorithm enforcement**: decodes the JWS protected header via `core.security.jwt.decode_header_only`, rejects `alg=none` (`JwtError.AlgNone`), symmetric HMAC, and all non-EdDSA algorithms, accepting only `JwtAlgorithm.EdDSA`.
2. **RFC 7517 Ed25519 JWKS parsing**: parses `bundle.jwks()` with strict JSON decoding (`core.encoding.json.decode_bytes_strict`, capped at 1 MiB) and extracts public `"kty": "OKP"` / `"crv": "Ed25519"` keys (honoring optional `"alg": "EdDSA"` and `"use": "sig"`, validating canonical 43-character unpadded base64url 32-byte `"x"` public key material, and rejecting duplicate `"kid"` entries or any JWK containing private key field `"d"`). Key selection matches the header's `kid` or falls back to the sole key in a single-key bundle; malformed bundles, unknown `kid`, or ambiguous multi-key lookups return `AuthRejection.UntrustedSource`.
3. **EdDSA signature & time verification**: verifies the compact JWS cryptographically via `core.security.jwt.verify_compact` with `VerifyOptions.new([JwtAlgorithm.EdDSA], now_unix, 60)` (60-second clock-skew leeway on `exp` and `nbf`).
4. **Mandatory SPIFFE claims & trust-domain binding**: requires a numeric `exp` claim (rejecting expired tokens with `AuthRejection.Expired`) and a string `sub` claim parseable via `SpiffeId.parse`. Verifies `spiffe_id.is_member_of(bundle.trust_domain())`, returning `AuthRejection.UntrustedSource` on trust-domain mismatch.
5. **Principal construction**: copies string, integer, and boolean top-level JWT claims into `Principal.claims` (`Map<Text, Text>`, first-seen key wins) and sets `Principal.expires_at` from the remaining lifetime until `exp`.

### X.509-SVID validation (`validate_x509_svid` / `validate_x509_svid_at`)

1. **PEM chain & DER decoding**: decodes the leaf and optional intermediate certificates from PEM via `Certificate.from_pem_chain(cert_pem)` and parses each certificate with `core.security.x509.certificate.parse_certificate`.
2. **SPIFFE leaf checks**: rejects any leaf certificate with `BasicConstraints cA=TRUE` (`leaf.is_ca()`), requires `leaf.allows_client_auth()` (EKU absent or permitting `clientAuth` / `anyExtendedKeyUsage`), and requires `leaf.uri_sans()` to contain **exactly one** URI SAN parseable as a `SpiffeId` belonging to `bundle.trust_domain()` (returning `AuthRejection.UntrustedSource` for a mismatched trust domain).
3. **RFC 5280 §6.1 path building & validation**: loads `bundle.cas()` into `core.security.x509.trust_store.TrustStore`, builds candidate chains with `core.security.x509.path_building.build_paths(&leaf, &intermediates, &trust)`, and runs `core.security.x509.path_validation.validate_path` (`input_default(chain, now_unix)`) to verify signatures, validity intervals, issuer/subject DN chaining, CA/keyCertSign/pathLen limits, name constraints, and critical extensions. If no candidate path validates, any `PathError.Expired` maps to `AuthRejection.Expired` and other validation errors map to `AuthRejection.InvalidCredential`.
4. **Principal construction**: derives `expires_at` from `leaf.validity_unix_bounds()` (`notAfter`) and populates `Principal.claims` with `"spiffe.trust_domain"` and `"spiffe.path"`.

## Request handling and HTTP rejection mapping

- **`AuthMode.Jwt`**: reads the `authorization` header, requires the `Bearer ` prefix, and calls `validate_jwt_svid` against `provider.jwt_bundle()`.
- **`AuthMode.Mtls`**: reads the PEM certificate chain from `x-weft-client-cert` and calls `validate_x509_svid` against `provider.x509_bundle()` (treat this header as unverified input unless stripped and populated exclusively by a trusted TLS terminator).
- On successful validation, `SpiffeAuthHandler` stamps `x-weft-spiffe-id` with `principal.spiffe_id().to_uri()` before invoking the inner handler.
- On refusal, `SpiffeAuthHandler<P, H>` returns a completed HTTP `Response` (keeping `Handler.Error = H.Error`):

| Request condition | `AuthRejection` variant | HTTP status | Response body |
| --- | --- | :---: | --- |
| Required header missing | `MissingCredential` | `401` | `missing credential` |
| JWT header lacks `Bearer ` prefix, uses `alg=none` or unsupported algorithm, fails EdDSA verification, or misses/malforms `exp`/`sub` | `InvalidCredential` | `401` | `invalid credential` |
| X.509 PEM/DER malformed, leaf has `cA=TRUE`, EKU disallows `clientAuth`, URI SAN count is not 1 or invalid SPIFFE ID, or RFC 5280 §6.1 path validation fails | `InvalidCredential` | `401` | `invalid credential` |
| Expired JWT-SVID (`exp` beyond 60 s leeway) or expired X.509-SVID certificate chain | `Expired` | `401` | `credential expired` |
| Trust bundle absent/malformed, JWK `kid` unknown/ambiguous, no X.509 path to a bundle CA, or SPIFFE ID outside `bundle.trust_domain()` | `UntrustedSource` | `403` | `untrusted issuer` |

`AuthRejection` exposes `http_status(&self) -> Int`, `public_message(&self) -> Text`, and implements `IntoResponse`.

## `Principal` inspection

`Principal` represents a validated SPIFFE identity and exposes:

| Method | Signature | Semantics |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Borrows the parsed SPIFFE ID |
| `expires_at` | `expires_at(&self) -> Instant` | Returns credential expiration timestamp |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Borrows verified JWT/SVID claims |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | Compares `spiffe_id.to_uri()` segment-by-segment (`/`-delimited); `*` matches one full segment without crossing `/` |

## Worked middleware example {#worked-server-example}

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

## See also

- [`core.security.spiffe`](/docs/stdlib/security/spiffe) — `SpiffeId`, `X509Svid`, `JwtSvid`, trust bundles, and `X509Certificate.{allows_client_auth, uri_sans}` helpers.
- [Handler & FromRequest extractors](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Error model](./error)
