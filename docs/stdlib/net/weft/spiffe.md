---
sidebar_position: 11
title: SPIFFE workload identity
description: Configure Weft's shared trust bundle source and interpret HTTP credential refusals.
---

# `core.net.weft.spiffe`

`SpiffeAuthLayer.jwt(provider)` and `SpiffeAuthLayer.mtls(provider)` wrap a Weft handler. Both constructors take ownership of one `TrustBundleProvider` inside a `Shared<P>`. Handlers built from the same layer via `Layer.wrap` share that provider, so its trust bundle cache can be refreshed in place. The provider must implement `TrustBundleProvider + Send + Sync + 'static`.

All public items in `core.net.weft.spiffe` are also re-exported from the `core.net.weft` umbrella module.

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

## Request handling

The JWT layer reads the `authorization` header and requires the `Bearer ` prefix. The mTLS layer reads the certificate text supplied in `x-weft-client-cert`; treat that text as unverified input.

In both modes the current Weft verification functions (`runtime_validate_jwt_svid` and `runtime_validate_x509_svid` in `core/net/weft/spiffe.vr`) fail closed and return `AuthRejection.InvalidCredential` whenever a bundle is present. Every request therefore receives a refusal, and the inner application receives no authenticated principal. When verification succeeds, `SpiffeAuthHandler` stamps `x-weft-spiffe-id` with `principal.spiffe_id().to_uri()` before invoking the inner handler.

| Input | Rejection variant | HTTP status | Response body |
|---|---|---|---|
| Required credential absent | `MissingCredential` | 401 | `missing credential` |
| JWT header lacks the `Bearer ` prefix | `InvalidCredential` | 401 | `invalid credential` |
| Credential present, corresponding trust bundle absent | `UntrustedSource` | 403 | `untrusted issuer` |
| Credential and matching kind of bundle present | `InvalidCredential` | 401 | `invalid credential` |

`AuthRejection.Expired` maps to HTTP status 401 with body `credential expired`. `AuthRejection` exposes `http_status(&self) -> Int`, `public_message(&self) -> Text`, and implements `IntoResponse`.

A refusal is a completed HTTP response. `SpiffeAuthHandler<P, H>` implements `Handler`, and its `Error` associated type remains the inner handler's `H.Error`.

## Trust bundles

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

The layer asks the provider for the corresponding bundle on each request that supplies a credential in the expected form. The provider owns its cache, refresh policy, and any background refresh work. `JwtBundle` and `X509Bundle` are declared in `core.security.spiffe.svid`.

## Principal data

`Principal` is a record representing a validated SPIFFE identity with the following accessors:

```text
Principal.spiffe_id(&self) -> &SpiffeId
Principal.expires_at(&self) -> Instant
Principal.claims(&self) -> &Map<Text, Text>
Principal.matches(&self, pattern: &Text) -> Bool
```

`Principal.matches(pattern)` compares the URI from `spiffe_id.to_uri()` a `/`-delimited segment at a time. A `*` matches one complete segment and does not cross `/`. The request gate cannot produce a `Principal` until credential verification succeeds.

See the [Weft handler contract](./handler) and [layer composition](./service).
