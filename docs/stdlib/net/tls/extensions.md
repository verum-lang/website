---
sidebar_position: 3
title: TLS 1.3 extensions (RFC 8446 §4.2)
description: Complete extension catalogue with wire layout, carrier rules, and byte-exact KATs.
---

# TLS 1.3 extensions — RFC 8446 §4.2

`core.net.tls13.handshake.extension` exposes the `Extension` sum type and
context-aware codec used by the TLS 1.3 handshake layer.
`decode_extensions_block(reader, ctx)` dispatches on the carrier
`ExtensionContext` (`ClientHelloCtx` / `ServerHelloCtx` /
`HelloRetryRequestCtx` / `EncryptedExtensionsCtx` / `CertificateCtx` /
`CertificateRequestCtx` / `NewSessionTicketCtx`) so context-dependent
extensions (`supported_versions`, `key_share`, and `early_data`) decode into
the exact carrier variant.

Every extension wraps its body in a `u16` length prefix:

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## Extension catalogue

| ID | Name | Carriers | Codec | KAT |
|---:|------|----------|-------|-----|
| 0 | `server_name` | CH, EE | `Extension.ServerNameExt` | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` | indirect via [`certificate_request_encode`](#references) |
| 16 | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | constant + `Extension.Unknown` | — (CT v1.1) |
| 27 | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` | [`cert_compress_rfc8879`](#references) |
| 28 | `record_size_limit` | CH, EE | `Extension.RecordSizeLimitExt` | [`quic_tp_record_size_ext_kat`](#references) |
| 41 | `pre_shared_key` | CH (last), SH | `core.net.tls13.handshake.psk` | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `Server` | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | `Extension.CookieExt` | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | `KeyShareClient` / `Server` / `HelloRetryRequest` | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` | [`quic_tp_record_size_ext_kat`](#references) |

`decode_extension` preserves `compress_certificate` (27), `pre_shared_key`
(41), and `signed_certificate_timestamp` (18) as `Extension.Unknown` payloads
while dedicated codecs in `core.net.tls13.cert_compress` and
`core.net.tls13.handshake.psk` encode and decode the RFC 8879 and RFC 8446
§4.2.11 bodies directly.

`core.net.tls13.handshake.grease.grease_extension(entropy)` selects one of
the 16 GREASE identifiers using the low four bits of its `UInt64` input.
For example, input `2` encodes as `2a 2a 00 00`, an identifier followed by
a zero-length body. The extension decoder preserves the identifier and body
of an unknown extension on re-encoding. A truncated body returns
`CodecError.Truncated`.

## Key share (§4.2.8) — three carriers

The `key_share` extension has three structurally distinct wire forms depending
on the carrier:

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← repeated per offered group

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← single selected share

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← no key material
```

ADT variants (fields have `public(in core.net.tls13.handshake)` visibility):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) defines
codepoints for `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1`
(`0x0018`), `Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`),
`Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`), and `Unknown(UInt16)`.
`NamedGroup.is_supported()` returns `true` for the actively negotiated groups:
`X25519`, `Secp256r1`, and `Secp384r1`. See
[`named_group_codepoints`](#references).

## Signature algorithms vs signature_algorithms_cert (§4.2.3)

Two extensions with *identical wire layout* but different IDs:

- `signature_algorithms` (13) — peer's acceptance list for the other
  side's `CertificateVerify` signature.
- `signature_algorithms_cert` (50) — peer's acceptance list for
  signatures on the *certificate chain* itself. If absent, the other
  extension's list applies.

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`, §4.2.3 / §4.4.3) defines
variants including `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`,
`RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme`, and certificate-only
variants such as `RsaPkcs1Sha256`. A scheme is legal for `CertificateVerify`
iff it is post-TLS-1.2 (no SHA-1, no RSA PKCS#1 v1.5, and not `Unknown`);
`SignatureScheme.is_valid_for_certificate_verify()` enforces this filter.

## Supported versions (§4.2.1) — two carriers

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 is `0x0304` (`TLS_1_3`); `ClientHello.legacy_version` is always
`0x0303` (`LEGACY_VERSION_TLS_1_2` sentinel). The negotiated version lives in
this extension. Downgrade sentinels in `core.net.tls13.version` (§4.1.3)
complement the check: `DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) and
`DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) sit in the last 8 bytes of
`ServerHello.random` and trigger an abort when detected by a TLS 1.3 client.

## Pre-shared key (§4.2.11)

`core.net.tls13.handshake.psk` carries the resumption structures (`PskIdentity`,
`OfferedPsks`, `encode_identities`, `encode_binders`, `encode_offered_psks`,
`derive_binder_key`, `compute_binder`, `verify_binder`,
`obfuscated_ticket_age`):

```
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   ← one per identity, HMAC-Hash output
    }
}
```

Binder computation (§4.2.11.2):

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)` is everything up to and excluding the binders block itself.
Use `BinderFlavor.ResumptionBinder` for tickets from `NewSessionTicket`, and
`BinderFlavor.ExternalBinder` for externally provisioned PSKs.

`obfuscated_ticket_age(elapsed_ms, ticket_age_add)` computes
`(elapsed_ms as UInt32).wrapping_add(ticket_age_add)` to obscure wall-clock
ticket age from passive observers.

See [`psk_extension_encode_kat`](#references) and
[`binder_flavor_label`](#references).

## Early data (§4.2.10) — three forms

One extension ID (42) appears across three carrier messages with two wire
shapes:

- **ClientHello + EncryptedExtensions:** empty body (0 bytes), decoded as
  `EarlyDataIndication.EarlyDataClient`.
- **NewSessionTicket:** 4-byte `max_early_data_size` (`UInt32` big-endian)
  advertising the 0-RTT byte limit for the next resumption.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

See [`nst_early_data_ext_kat`](#references) and
[`early_data_budget`](#references).

## QUIC transport parameters (RFC 9001 §8.2)

Extension ID 57 (`EXT_QUIC_TRANSPORT_PARAMETERS`) wraps an opaque byte string
carrying the QUIC transport-parameters wire produced by
`core.net.quic.transport_params.encode`:

```
[0x00 0x39] [outer_len u16] [body bytes]
```

The TLS layer passes the bytes through verbatim; QUIC parses and validates
them during handshake processing. See [`quic_tp_record_size_ext_kat`](#references).

## Record size limit (RFC 8449)

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

Advertises the maximum record-plaintext size the sender is willing to
receive (`Extension.RecordSizeLimitExt { limit }`). The TLS 1.3 inner
plaintext cap is 16384 (2¹⁴); `limit` MUST be at least 64 to avoid alert-size
fragility. See [`quic_tp_record_size_ext_kat`](#references).

## Unknown extension passthrough

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` preserves any
extension type that `core.net.tls13.handshake.extension` does not structurally
decode, supporting GREASE values and forward compatibility with unrecognized
peer extensions. Its fields are private to `core.net.tls13.handshake.extension`;
callers construct GREASE passthrough extensions via `grease_extension` or
receive `Extension.Unknown` values from `decode_extension` and pass them
through to `encode_extension`:

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};

let ext = grease_extension(2_u64);
let mut out: List<Byte> = [];
encode_extension(&ext, &mut out)?; // [0x2A, 0x2A, 0x00, 0x00]
```

## References

- `vcs/specs/L2-standard/net/tls13/extension_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/extension_id_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/sni_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/alpn_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/supported_groups_versions_kat.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_request_encode.vr`
- `vcs/specs/L2-standard/net/tls13/encrypted_extensions_encode.vr`
- `vcs/specs/L2-standard/net/tls13/signature_algorithms_cert_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/key_share_extension_kat.vr`
- `vcs/specs/L2-standard/net/tls13/psk_extension_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/psk_cookie_status_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/psk_ke_mode.vr`
- `vcs/specs/L2-standard/net/tls13/nst_early_data_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/early_data_budget.vr`
- `vcs/specs/L2-standard/net/tls13/post_handshake_auth_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/quic_tp_record_size_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/cert_compress_rfc8879.vr`
- `vcs/specs/L2-standard/net/tls13/grease_rfc8701.vr`
- `vcs/specs/L2-standard/net/tls13/named_group_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/signature_scheme_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/binder_flavor_label.vr`
- `vcs/specs/L2-standard/net/tls13/version_codepoints.vr`
