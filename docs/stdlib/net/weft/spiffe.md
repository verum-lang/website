---
sidebar_position: 11
title: SPIFFE workload identity
description: Configure Weft's shared trust bundle source and interpret HTTP credential refusals.
---

# `core.net.weft.spiffe`

`SpiffeAuthLayer.jwt(provider)` and `SpiffeAuthLayer.mtls(provider)` wrap a Weft handler. Both constructors take ownership of one `TrustBundleProvider`. Handlers built from the same layer share that provider, so its trust bundle cache can be refreshed in place. The provider must implement `Send` and `Sync` and satisfy `'static`.

## Request handling

The JWT layer reads the `authorization` header. The mTLS layer reads the certificate text supplied in `x-weft-client-cert`. Treat that text as unverified input. In both modes the Weft verification functions return `InvalidCredential` whenever a bundle is present. Every request therefore receives a refusal, and the inner application receives no authenticated principal. The two verification functions are defined in `core/net/weft/spiffe.vr`.

| Input | HTTP status | Response body |
|---|---|---|
| Required credential absent | 401 | `missing credential` |
| JWT header lacks the `Bearer ` prefix | 401 | `invalid credential` |
| Credential present, corresponding trust bundle absent | 403 | `untrusted issuer` |
| Credential and matching kind of bundle present | 401 | `invalid credential` |

A refusal is a completed HTTP response. The wrapped handler’s `Error` type remains the inner handler’s associated error type.

## Trust bundles

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

The layer asks the provider for the corresponding bundle on each request that supplies a credential in the expected form. The provider owns its cache, refresh policy and any background work. `JwtBundle` and `X509Bundle` are declared in `core.security.spiffe.svid`.

## Principal data

`Principal` is a record with accessors for the SPIFFE identifier, expiry instant and claim map. `Principal.matches(pattern)` compares the URI a segment at a time. A `*` matches one complete segment. The request gate cannot produce this record until credential verification succeeds.

See the [Weft handler contract](./handler) and [layer composition](./service).
