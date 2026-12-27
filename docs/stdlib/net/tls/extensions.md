---
sidebar_position: 3
title: TLS 1.3 extensions (RFC 8446 §4.2)
description: Complete TLS 1.3 extension catalogue with wire layout, carrier rules, GREASE, PSK, early data, and QUIC transport parameters.
status: unverified
status_detail: "Extension codecs and GREASE helpers are implemented in core.net.tls13.handshake.{extension, grease, psk} and core.net.tls13.cert_compress; named_group, sig_scheme, and version codepoint suites are stable while extension suites remain unverified."
---

# TLS 1.3 extensions — RFC 8446 §4.2

`core.net.tls13.handshake.extension` exposes the `Extension` sum type and context-aware codec used across TLS 1.3 handshake messages. `decode_extensions_block(reader, ctx)` dispatches on `ExtensionContext` (`ClientHelloCtx`, `ServerHelloCtx`, `HelloRetryRequestCtx`, `EncryptedExtensionsCtx`, `CertificateCtx`, `CertificateRequestCtx`, `NewSessionTicketCtx`) so context-sensitive extensions (`supported_versions`, `key_share`, `early_data`) decode into their exact carrier variant.

Every extension wraps its body in a 16-bit big-endian type ID and 16-bit byte length:

```text
[ExtensionType u16] [outer_len u16] [body ...]
```

## Quick start {#quick-start}

Generate an RFC 8701 GREASE extension and validate supported TLS 1.3 named groups and signature schemes without opening a socket:

```verum
mount core.net.tls13.handshake.grease.{grease_extension};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};

fn main() {
    let ext = grease_extension(2_u64);
    assert(NamedGroup.X25519.is_supported());
    assert(NamedGroup.Secp256r1.is_supported());
    assert(SignatureScheme.Ed25519Scheme.is_valid_for_certificate_verify());
    assert(!SignatureScheme.RsaPkcs1Sha256.is_valid_for_certificate_verify());
    let _e = ext;
    print("tls13 extensions ok\n");
}
```

## Extension catalogue

| ID | Name | Carriers | Codec / representation |
| ---: | --- | --- | --- |
| `0` | `server_name` | CH, EE | `Extension.ServerNameExt` |
| `5` | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` |
| `10` | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` |
| `13` | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` |
| `16` | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` |
| `18` | `signed_certificate_timestamp` | CH, CR, Cert | Preserved as `Extension.Unknown` |
| `27` | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` |
| `28` | `record_size_limit` (RFC 8449) | CH, EE | `Extension.RecordSizeLimitExt` |
| `41` | `pre_shared_key` | CH (last), SH | `core.net.tls13.handshake.psk` |
| `42` | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` |
| `43` | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `SupportedVersionsServer` |
| `44` | `cookie` | CH, HRR | `Extension.CookieExt` |
| `45` | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` |
| `49` | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` |
| `50` | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` |
| `51` | `key_share` | CH, SH, HRR | `KeyShareClient` / `KeyShareServer` / `KeyShareHelloRetryRequest` |
| `57` | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` |

`decode_extension` preserves `compress_certificate` (`27`), `pre_shared_key` (`41`), and `signed_certificate_timestamp` (`18`) as `Extension.Unknown` payloads while dedicated codecs in `core.net.tls13.cert_compress` and `core.net.tls13.handshake.psk` encode and decode their RFC 8879 and RFC 8446 §4.2.11 bodies directly.

`core.net.tls13.handshake.grease.grease_extension(entropy)` selects one of the 16 RFC 8701 GREASE identifiers from the low four bits of its `UInt64` input (for example, `2` encodes as `2a 2a 00 00`). Unknown extensions preserve their identifier and raw body across decode/re-encode; truncated bodies return `CodecError.Truncated`.

## Key share (§4.2.8) — three carriers

`key_share` has three distinct wire layouts depending on the carrier message:

```text
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   // repeated per offered group

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   // single selected share

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                  // no key material
```

The corresponding `Extension` variants (fields have `public(in core.net.tls13.handshake)` visibility):

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) defines codepoints for `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1` (`0x0018`), `Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`), `Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`), and `Unknown(UInt16)`. `NamedGroup.is_supported()` returns `true` for `X25519`, `Secp256r1`, and `Secp384r1`; `LocalDhePool` and `compute_dhe` currently perform key exchange for `X25519` and `Secp256r1` (passing `Secp384r1` returns `TlsError.IllegalParameter`).

## `signature_algorithms` vs `signature_algorithms_cert` (§4.2.3)

Both extensions share the same wire layout under different IDs:

- `signature_algorithms` (`13`) — accepted schemes for the peer's `CertificateVerify` signature.
- `signature_algorithms_cert` (`50`) — accepted schemes for signatures on the certificate chain itself (defaults to `signature_algorithms` when absent).

```text
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] * N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`) includes `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`, `RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme`, and certificate-only schemes such as `RsaPkcs1Sha256`. `SignatureScheme.is_valid_for_certificate_verify()` rejects SHA-1, RSA PKCS#1 v1.5, and `Unknown`.

## `supported_versions` (§4.2.1) — two carriers

```text
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] * N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 is `0x0304` (`TLS_1_3`), while `ClientHello.legacy_version` remains `0x0303` (`LEGACY_VERSION_TLS_1_2`). `core.net.tls13.version` also defines `DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) and `DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) for RFC 8446 §4.1.3 downgrade detection.

## Pre-shared key (§4.2.11)

`core.net.tls13.handshake.psk` exposes `PskIdentity`, `OfferedPsks`, `BinderFlavor`, `encode_identities`, `encode_binders`, `encode_offered_psks`, `derive_binder_key`, `compute_binder`, `verify_binder`, and `obfuscated_ticket_age`:

```text
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   // one per identity, HMAC-Hash output
    }
}
```

Binder derivation (§4.2.11.2):

```text
binder_key    = Derive-Secret(early_secret, "res binder" or "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key, Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(ClientHello1)` covers everything up to and excluding the binders block. Select `BinderFlavor.ResumptionBinder` for session tickets and `BinderFlavor.ExternalBinder` for externally provisioned PSKs. `obfuscated_ticket_age(elapsed_ms, ticket_age_add)` computes `(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`.

## Early data (§4.2.10)

Extension ID `42` appears across three carriers with two wire shapes:

- **`ClientHello` and `EncryptedExtensions`**: empty body (0 bytes), represented as `EarlyDataIndication.EarlyDataClient`.
- **`NewSessionTicket`**: 4-byte big-endian `max_early_data_size` (`UInt32`), advertising the maximum 0-RTT byte budget for resumption.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

## QUIC transport parameters (RFC 9001 §8.2) and record size limit (RFC 8449)

- **`quic_transport_parameters` (`57`)**: wraps the opaque byte sequence produced by `core.net.quic.transport_params.encode` and passes it verbatim between the TLS 1.3 handshake and QUIC.
- **`record_size_limit` (`28`)**: carries a 16-bit limit (`Extension.RecordSizeLimitExt { limit }`), bounded above by `16384` (2¹⁴) and recommended to be at least `64` to avoid alert fragmentation.

## Unknown and GREASE extension passthrough

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` preserves unrecognized extensions for GREASE and forward compatibility. Its fields are private to `core.net.tls13.handshake.extension`; callers construct GREASE values with `grease_extension` or pass decoded `Extension.Unknown` values straight to `encode_extension`:

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};
mount core.net.tls13.handshake.codec.{CodecError};

fn encode_grease() -> Result<List<Byte>, CodecError> {
    let ext = grease_extension(2_u64);
    let mut out: List<Byte> = [];
    encode_extension(&ext, &mut out)?;  // [0x2A, 0x2A, 0x00, 0x00]
    Result.Ok(out)
}
```

## See also

- [`core.net.tls13` overview](/docs/stdlib/net/tls/) — module map and conformance status.
- [Handshake state machine](/docs/stdlib/net/tls/handshake) — how extensions drive `ClientSm` and `ServerSm`.
- [QUIC transport parameters](/docs/stdlib/net/quic/transport-params) — wire format carried inside extension `57`.
