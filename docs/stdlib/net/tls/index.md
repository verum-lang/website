---
sidebar_position: 1
title: core.net.tls13 — TLS 1.3
description: Pure-Verum implementation of RFC 8446, RFC 8449, and RFC 8879 with typed handshake phases, linear HKDF key schedule, and pure-Verum X25519/Ed25519 primitives.
status: partial
status_detail: "Codepoint submodules (alert, cipher_suite, named_group, sig_scheme, version) are stable under the interpreter; umbrella tls13, cert_compress, error, handshake.{client_sm, codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}, keyschedule.{derive_secret, hkdf_label, schedule}, record.{aead, content_type, fragment, plaintext}, and session.state suites carry partial interpreter coverage; native AOT parity requires separate validation."
---

# `core.net.tls13` — TLS 1.3

`core.net.tls13` is Verum's pure-Verum TLS 1.3 protocol engine (**Ring 5 — domain** in `core/rings.toml`). It backs the high-level [`core.net.tls`](/docs/stdlib/net#tls-transport) stream facade (`TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, and `SystemCerts` with `SSL_CERT_FILE` and platform CA bundle loading) without requiring external C TLS libraries.

## Choosing a TLS 1.3 layer {#choosing-a-tls13-layer}

| Need | Module(s) | Primary types & entry points |
| --- | --- | --- |
| High-level TLS client/server sockets with system root CAs | [`core.net.tls`](/docs/stdlib/net#tls-transport) | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Typed sans-I/O client/server sessions (`Handshaking` → `Established` → `Closed`) | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress`, `ServerProgress` |
| Direct RFC 8446 handshake state machines, extensions, and SNI routing | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `Tls13ClientConfig`, `ServerConfig`, `ExactMatchResolver` |
| Linear HKDF key schedule and transcript hashing | `core.net.tls13.keyschedule` | `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Record protection, framing, and cipher/group/signature negotiation | `core.net.tls13.{record, cipher_suite, named_group, sig_scheme}` | `AeadState`, `TlsPlaintext`, `CipherSuite`, `NamedGroup`, `SignatureScheme` |
| 0-RTT early data, session tickets, and replay protection | `core.net.tls13.handshake.{early_data, psk, resumption, zero_rtt_antireplay}` | `EarlyKeys`, `ClientSession`, `ReplayCache`, `ReplayGuard` |

## Quick start {#quick-start}

Negotiate a TLS 1.3 cipher suite and validate Ed25519 signature capability without opening a network socket:

```verum
mount core.net.tls13.cipher_suite.{CipherSuite, select_server_suite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};

fn main() {
    let client_suites: List<CipherSuite> = [
        CipherSuite.TlsAes128GcmSha256,
        CipherSuite.TlsChaCha20Poly1305Sha256,
    ];
    let server_suites: List<CipherSuite> = [
        CipherSuite.TlsChaCha20Poly1305Sha256,
        CipherSuite.TlsAes128GcmSha256,
    ];
    let chosen = select_server_suite(&server_suites, &client_suites).unwrap();
    assert(chosen.is_supported());
    assert_eq(chosen.aead_kind().iv_len(), 12);
    assert(SignatureScheme.Ed25519Scheme.is_valid_for_certificate_verify());
    let _g = NamedGroup.X25519;
    print(f"tls13 ok: key={chosen.aead_kind().key_len()}B, tag={chosen.aead_kind().tag_len()}B\n");
}
```

## Specification alignment

| Spec | Title | Scope |
| --- | --- | --- |
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | Transport Layer Security (TLS) Protocol Version 1.3 | Record layer, handshake state machines, HKDF key schedule, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Wire-level trace alignment |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | `record_size_limit` extension |
| [RFC 8701](https://datatracker.ietf.org/doc/html/rfc8701) | GREASE | Extensibility greasing helpers |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | TLS Certificate Compression | `compress_certificate` extension and compressed certificate messages |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Key schedule derivation primitive |

TLS 1.3 in Verum emphasizes two structural properties:

1. **Typed session and handshake phases** — `TlsClient<Phase>` and `TlsServer<Phase>` carry their lifecycle phase (`Handshaking`, `Established`, `Closed`) at the type level, and `ClientSm` / `ServerSm` encode each RFC 8446 handshake step as an explicit state variant.
2. **Staged key schedule and monotonic transcript** — `EarlySecret`, `HandshakeSecret`, `MasterSecret`, and `TrafficSecret` are distinct types consuming snapshots of `Transcript`, preventing cross-stage secret misuse.

## Module map

| Concern | Module | Key types & functions |
| --- | --- | --- |
| Record layer | `core.net.tls13.record` | `AeadState`, `ContentType`, `TlsPlaintext`, `Tls13RecordError`, `HandshakeReassembler`, `seal_all` |
| Key schedule | `core.net.tls13.keyschedule` | `SecretBytes`, `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Handshake state machines | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `ClientConfig` (alias of `client_sm.Tls13ClientConfig`), `ServerConfig`, `Transcript`, `HandshakeMessage` |
| Typed sessions | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Handshaking`, `Established`, `Closed`, `Progress`, `ServerProgress` |
| Cipher suites | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind`, `select_server_suite` |
| Named groups | `core.net.tls13.named_group` | `NamedGroup` (`X25519`, `Secp256r1`, `Secp384r1`, `Secp521r1`, `X448`, `Ffdhe2048`…) |
| Signature schemes | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list`, `is_valid_for_certificate_verify` |
| Extensions | `core.net.tls13.handshake.extension` | `Extension`, `ExtensionContext`, SNI, ALPN, KeyShare, EarlyData, PostHandshakeAuthExt, QUIC TP |
| Alerts & errors | `core.net.tls13.{alert, error}` | `AlertRecord`, `AlertLevel`, `AlertDescription`, `TlsError` |
| 0-RTT & resumption | `core.net.tls13.handshake.{early_data, psk, resumption, ticket_issuer, resume_verify}` | `EarlyKeys`, `PskIdentity`, `OfferedPsks`, `ClientSession`, `ResumedSession`, `issue_post_handshake_ticket` |
| Anti-replay | `core.net.tls13.handshake.zero_rtt_antireplay` | `ReplayCache`, `ReplayConfig`, `ReplayStats`, `ReplayGuard`, `NoReplayGuard` |
| SNI routing | `core.net.tls13.handshake.sni_resolver` | `ServerNameResolver`, `ServerIdentity`, `ExactMatchResolver`, `SniResolveError` |
| Certificate compression | `core.net.tls13.cert_compress` | `CertCompressionAlgorithm`, `CompressCertificate`, `CompressedCertificate` |
| GREASE | `core.net.tls13.handshake.grease` | `grease_extension` and RFC 8701 codepoint helpers |

## Typed session flow

Build a client configuration with an application `TrustStore`, a fresh 32-byte CSPRNG value for `ClientHello.random`, and the offered named groups, cipher suites, signature schemes, and ALPN protocols:

```verum
mount core.net.tls13.handshake.client_sm.{Tls13ClientConfig};
mount core.net.tls13.cipher_suite.{CipherSuite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};
mount core.net.tls13.error.{TlsError};
mount core.security.x509.{TrustStore};

fn client_config(
    name: Text,
    trust: TrustStore,
    random: [Byte; 32],
) -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(
        name,
        trust,
        random,
        [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256],
        [SignatureScheme.Ed25519Scheme],
        [],
    )
}
```

`TlsClient.new(config)` starts the handshake and returns `Result<(TlsClient<Handshaking>, List<Byte>), TlsError>` carrying the outbound `ClientHello` handshake bytes. Feed each decoded peer handshake message to `progress(self, &inbound) -> Result<Progress, TlsError>` (consuming the current handle). Call `take_pending()` on the session returned inside either `Progress.Continue` or `Progress.Done` to drain queued outbound handshake bytes once; the final client flight carries `Finished`, which the record layer protects under the client handshake traffic key before sending application data ([RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)).

An established `TlsClient<Established>` or `TlsServer<Established>` exposes `write(&mut self, data: &[Byte])` and `recv(&mut self, wire: &[Byte])`. `TlsServer<Closed>.connected_summary()` borrows the negotiation summary for the lifetime of the closed server. Both X25519 key exchange and Ed25519 signing/verification (`core.security.ecc.ed25519`) run in pure Verum without external C cryptographic libraries.

## Key schedule (RFC 8446 §7.1)

The key schedule is a linear HKDF chain with distinct types for each stage so that cross-stage secret confusion is rejected at compile time:

```text
zero_salt                        PSK (or zero)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              EarlySecret
                 │
          ┌──────┼──────────┐
          │      │          │
     c e traffic │     e exp master
                 │
          Derive-Secret("derived")
                 │
              ECDHE(e, s)
                 │
        HKDF-Extract(., .)
                 │
           HandshakeSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c hs traffic │     s hs traffic
                 │
             zero_salt
                 │
        HKDF-Extract(., .)
                 │
            MasterSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c ap traffic │     exp / res master
            s ap traffic
```

`EarlySecret`, `HandshakeSecret`, `MasterSecret`, and `TrafficSecret` live in `core.net.tls13.keyschedule.schedule` and support both `HashKind.Sha256` and `HashKind.Sha384`.

## Protocol invariants

The module architecture enforces these core RFC 8446 invariants across its types and codecs:

| Invariant | Enforced in |
| --- | --- |
| Per-direction AEAD sequence counter increases monotonically and fails closed at `UInt64` overflow | `core.net.tls13.record.aead` (`AeadState`) |
| Per-record AEAD nonce equals static 12-byte IV XOR big-endian 64-bit sequence counter (§5.3) | `core.net.tls13.record.aead` |
| `SignatureScheme.default_offer_list()` is distinct and non-empty; SHA-1 and RSA PKCS#1 v1.5 are rejected for `CertificateVerify` | `core.net.tls13.sig_scheme` |
| Each `CipherSuite` maps cleanly to its RFC 8446 `(AeadKind, HashKind)` pair | `core.net.tls13.cipher_suite` |
| `Transcript` extends monotonically and reseeds via synthetic `message_hash` on HelloRetryRequest (§4.4.1) | `core.net.tls13.handshake.transcript` |
| Downgrade sentinels (`DOWNGRADE_SENTINEL_TLS12` / `DOWNGRADE_SENTINEL_TLS11`) abort downgraded handshakes (§4.1.3) | `core.net.tls13.version` & `client_sm` |
| Rotating two-bucket Bloom-filter `ReplayCache` covers the full freshness window with grace overlap (§8.2) | `core.net.tls13.handshake.zero_rtt_antireplay` |
| Constant-time MAC verification for `Finished` and PSK binders | `core.net.tls13.handshake.{client_sm, server_sm, psk}` |

:::note{title="Secret buffer handling"}
`SecretBytes` wraps `List<Byte>` as a typed secret carrier; automatic zeroization on drop is not yet emitted by the compiler, so callers with strict memory-scrubbing requirements should overwrite sensitive buffers explicitly before dropping them.
:::

## 0-RTT and session resumption

After receiving the client's `Finished`, a server may issue one or more `NewSessionTicket` messages via `core.net.tls13.handshake.ticket_issuer`. On an established client, `recv` exposes the latest post-handshake event through `last_post_handshake()`. When that returns `Maybe.Some(PostHandshakeOutcome.NewSession(ticket))`, take ownership of the ticket before processing the next post-handshake message or calling `close()` (which transitions to `TlsClient<Closed>`, where `last_post_handshake()` is no longer exposed).

`TlsClient.new(config)` always starts a fresh 1-RTT handshake; a public resumed-client constructor that presents a saved ticket and sends early application data is not yet exposed on `TlsClient`. Server-side PSK verification (`core.net.tls13.handshake.resume_verify.verify_offered_psks`) and 0-RTT anti-replay (`ReplayCache` rotating Bloom filters and single-use ticket tracking) are available as sans-I/O components.

## Post-handshake authentication & kTLS offload

- **Post-handshake authentication (RFC 8446 §4.6.2)**: `core.net.tls13.handshake.extension` models the `Extension.PostHandshakeAuthExt` wire extension (ID 49) and `core.net.tls13.handshake.messages` encodes/decodes `CertificateRequest` (type 13). Automatic post-handshake client re-authentication is not wired into `TlsClient`/`TlsServer`.
- **Kernel TLS (kTLS) offload**: kTLS is exposed on the stream wrapper [`core.net.tls.TlsStream.enable_ktls(&mut self)`](/docs/stdlib/net#tls-transport) rather than inside `core.net.tls13.record`. Once the TLS 1.3 handshake completes on a Linux socket, `enable_ktls` installs the negotiated traffic keys onto the kernel socket so subsequent reads and writes offload AEAD to the kernel while keeping handshake, key-update, and alert logic in Verum.

## Deep-dive pages

- [Handshake state machine (RFC 8446 §4)](/docs/stdlib/net/tls/handshake) — `ClientSm` / `ServerSm` progression, handshake messages, transcript folding, HRR reseed, `Finished` MAC, `CertificateVerify`, and resumption ticket verification.
- [Extensions (RFC 8446 §4.2)](/docs/stdlib/net/tls/extensions) — extension catalogue with wire layout, carrier contexts, GREASE, PSK, early data, and QUIC transport parameters.
- [Key schedule (RFC 8446 §7)](/docs/stdlib/net/tls/keyschedule) — `HKDF-Expand-Label`, `Derive-Secret`, early/handshake/master derivation, traffic keys, and `KeyUpdate` rotation.
- [Record layer (RFC 8446 §5)](/docs/stdlib/net/tls/record-layer) — `TlsPlaintext`, inner plaintext padding, `AeadState` seal/open, nonce construction, and `HandshakeReassembler`.

## Status

| Submodule | Status | Conformance suite |
| --- | --- | --- |
| `core.net.tls13` (umbrella) | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| `core.net.tls13.alert` | **stable** | [core-tests/net/tls13/alert](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/alert) |
| `core.net.tls13.cipher_suite` | **stable** | [core-tests/net/tls13/cipher_suite](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cipher_suite) |
| `core.net.tls13.named_group` | **stable** | [core-tests/net/tls13/named_group](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/named_group) |
| `core.net.tls13.sig_scheme` | **stable** | [core-tests/net/tls13/sig_scheme](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/sig_scheme) |
| `core.net.tls13.version` | **stable** | [core-tests/net/tls13/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/version) |
| `core.net.tls13.cert_compress` | **partial** | [core-tests/net/tls13/cert_compress](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cert_compress) |
| `core.net.tls13.error` | **partial** | [core-tests/net/tls13/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/error) |
| `core.net.tls13.handshake.{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}` | **partial** | [core-tests/net/tls13/handshake](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake) |
| `core.net.tls13.handshake.client_sm` | **unverified** | [core-tests/net/tls13/handshake/client_sm](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake/client_sm) |
| `core.net.tls13.keyschedule` & `keyschedule.{derive_secret, hkdf_label, schedule}` | **partial** | [core-tests/net/tls13/keyschedule](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/keyschedule) |
| `core.net.tls13.record.{aead, content_type, fragment, plaintext}` | **partial** | [core-tests/net/tls13/record](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/record) |
| `core.net.tls13.session.state` | **partial** | [core-tests/net/tls13/session/state](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/session/state) |

## See also

- [`core.net.tls`](/docs/stdlib/net#tls-transport) — high-level `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, and `enable_ktls`.
- [`core.net.quic`](/docs/stdlib/net/quic/) — QUIC carries `core.net.tls13.handshake` inside `CRYPTO` frames.
- [`core.net.h3`](/docs/stdlib/net/http3/) — ALPN-negotiated HTTP/3 layered over QUIC.
- [`core.security`](/docs/stdlib/security/overview) — X.509 `TrustStore.verify`, AEADs, curves, and HKDF primitives.
