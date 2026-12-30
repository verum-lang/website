---
sidebar_position: 2
title: TLS 1.3 handshake (RFC 8446 §4)
description: Typed-state client and server handshake state machines, message layouts, transcript folding, and session-ticket verification.
status: partial
status_detail: "core-tests/net/tls13/handshake/{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay} and the umbrella tls13 suite pass under the interpreter; core-tests/net/tls13/handshake/client_sm remains unverified, and native AOT parity is tracked separately."
---

# TLS 1.3 handshake — RFC 8446 §4

`core.net.tls13.handshake` defines the messages, codecs, transcript hash, and client/server state machines of a TLS 1.3 handshake. The client consumes each decoded handshake message through `ClientSm.on_handshake` and returns the next state together with a `StepOutput` (or a `TlsError`).

## Quick start {#quick-start}

Construct and validate a TLS 1.3 pre-shared key (PSK) identity entry for session resumption:

```verum
mount core.net.tls13.handshake.psk.{PskIdentity};

fn main() {
    let id = PskIdentity.new(b"ticket-v1".to_list(), 120_u32).unwrap();
    let _p = id;
    print("tls13 handshake psk ok\n");
}
```

## Typed state machine

Each `ClientSm` arm holds the exact state required for the next legal handshake message:

```verum
// Every arm carries an `Sm` suffix so the sum variants do not collide
// with the underlying state record types.
public type ClientSm is
      StartSm { config: Tls13ClientConfig }
    | WaitServerHelloSm(WaitServerHello)
    | WaitEncryptedExtensionsSm(WaitEncryptedExtensions)
    | WaitCertOrCrSm(WaitCertOrCr)
    | WaitCertSm(WaitCert)
    | WaitCertVerifySm(WaitCertVerify)
    | WaitFinishedSm(WaitFinished)
    | ConnectedSm(Connected)
    | ClosedSm;
```

- `ClientSm.start()` obtains ephemeral keypairs from `LocalDhePool`. Applications providing custom key generation pass a `&mut dyn DhePool` to `start_with_key_pool`. `DheKeyPair.from_x25519_secret` derives the public half from a fresh caller-supplied private key.
- `ServerConfig.new` accepts a leaf-first DER certificate chain, a `Heap<dyn CertSigner>`, a `Heap<dyn DhePool>`, accepted `NamedGroup` values, ALPN preferences, and `CipherSuite` values. Each handshake draws a fresh `ServerHello.random` and requests its own ephemeral keypair from the configured pool.
- `ServerSm` consumes a `ClientHello`, emits the server flight (`ServerHello`, `EncryptedExtensions`, `Certificate`, `CertificateVerify`, `Finished`), and verifies the client's `Finished` before transitioning to a connected session.

:::note{title="Interpreter note for dynamic CertSigner handles"}
The interpreter currently reports an error when releasing the last owned handle to a dynamically implemented `CertSigner`.
:::

## Handshake message table

| Type code | Message | Module | RFC 8446 section |
| :---: | --- | --- | --- |
| `1` | `ClientHello` | `handshake.messages` | §4.1.2 |
| `2` | `ServerHello` / `HelloRetryRequest` | `handshake.messages` | §4.1.3 |
| `4` | `NewSessionTicket` | `handshake.messages` | §4.6.1 |
| `5` | `EndOfEarlyData` | `handshake.messages` | §4.5 |
| `8` | `EncryptedExtensions` | `handshake.messages` | §4.3.1 |
| `11` | `Certificate` | `handshake.messages` | §4.4.2 |
| `13` | `CertificateRequest` | `handshake.messages` | §4.3.2 |
| `15` | `CertificateVerify` | `handshake.messages` | §4.4.3 |
| `20` | `Finished` | `handshake.messages` | §4.4.4 |
| `24` | `KeyUpdate` | `handshake.messages` | §4.6.3 |
| `254` | `message_hash` (synthetic HRR digest) | `handshake.transcript` | §4.4.1 |

Every handshake message uses the common 4-byte wrapper:

```text
[msg_type u8] [length u24] [body ...]
```

The length-prefixed helpers (`vec_u8`, `vec_u16`, `vec_u24` in `handshake.codec`) reserve prefix space in the output buffer and backfill the length after the synchronous writer closure returns; a body exceeding the prefix width returns `CodecError.Overflow`, and a failing writer leaves already-written bytes in the buffer.

### PSK offers and SNI resolution

- **PSK offers (`handshake.psk`)**: construct each identity via `PskIdentity.new(identity, age)` (1–65,535 bytes) and assemble offers with `OfferedPsks.new(identities, binders)`. `encode_binders` emits 1-byte lengths for each 32–255-byte binder. Empty offers, binders shorter than 32 bytes, or mismatched counts fail with `CodecError.InvalidValue`.
- **SNI resolution (`handshake.sni_resolver`)**: configure `ExactMatchResolver` with `with_exact(host, identity)`, `with_wildcard(pattern, identity)` (pattern must begin with `*.`), and `with_default(identity)`, pairing leaf-first chains with a signer via `ServerIdentity.new(chain, signer)`. Exact hostnames take precedence over single-label wildcards, which take precedence over the default; unmatched or absent names yield `SniResolveError.NoMatch` or `SniResolveError.NoSniProvided`.

## `ClientHello`

```text
uint16 legacy_version = 0x0303;        // middlebox compatibility (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Middlebox-compatibility requirements populated by `ClientSm` and validated on `ServerHello` (`encode_client_hello` writes the fields as supplied):

- `legacy_version` is always `0x0303`; TLS 1.3 (`0x0304`) is negotiated in the `supported_versions` extension.
- `legacy_compression_methods` is always `[0x00]`.
- `legacy_session_id` is echoed by the server in `legacy_session_id_echo`.

## `ServerHello`, `HelloRetryRequest`, and downgrade sentinels

`ServerHello` and `HelloRetryRequest` share the same wire layout. A server signals a retry by setting `ServerHello.random` to the fixed 32-byte SHA-256 digest of `"HelloRetryRequest"` (RFC 8446 §4.1.3):

```text
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Use `is_hello_retry_request(&server_hello)` to distinguish an HRR from a normal `ServerHello`.

Per RFC 8446 §4.1.3, a TLS 1.3-capable server negotiating TLS 1.2 or 1.1 places an 8-byte sentinel at the end of `ServerHello.random`:

```text
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

`ClientSm` detects either sentinel and aborts with `TlsError.ProtocolVersion`.

## Transcript hash (§4.4.1)

`Transcript` accumulates every handshake message byte from `ClientHello1` onward. `Transcript.snapshot()` returns an owned `List<Byte>` of 32 bytes for `HashKind.Sha256` or 48 bytes for `HashKind.Sha384` without mutating the running hasher. On `HelloRetryRequest`, `Transcript.reseed_for_hrr()` replaces the running hasher with a fresh instance seeded with the synthetic `message_hash` framing:

```text
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

## `Finished` MAC (§4.4.4)

```text
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` is the writer's handshake traffic secret (`client_handshake_traffic_secret` or `server_handshake_traffic_secret`). Both state machines verify exact digest length and compare `verify_data` in constant time. After verifying the client's `Finished`, `ServerSm` shares the negotiated session with its completion output so application traffic secrets remain available after the state machine is released.

## `Certificate` and `CertificateVerify` (§4.4.2–§4.4.3)

After processing a server `Certificate` message, `WaitCertVerify.received_certificate()` borrows the parsed leaf certificate and `received_chain_der()` borrows the raw DER entries in wire order. Peer authentication is not complete until `CertificateVerify`, trust-chain/hostname validation, and `Finished` succeed; `StepOutput.is_connected()` reports when the handshake has completed.

To encode a server chain, pass leaf-first DER entries to `CertificateMessage.server_chain`, which emits an empty request context and empty per-entry extensions.

`CertificateVerify` signs:

```text
64 * 0x20 (ASCII space)
|| context_string
|| 0x00
|| Transcript-Hash(up to and including Certificate)
```

Context strings are `"TLS 1.3, server CertificateVerify"` (server to client) and `"TLS 1.3, client CertificateVerify"` (client to server). Per RFC 8446 §4.4.3, SHA-1 and RSA PKCS#1 v1.5 are forbidden in `CertificateVerify`; `SignatureScheme.is_valid_for_certificate_verify()` enforces this rule.

## Full 1-RTT flight

```text
-> ClientHello
     supported_versions, supported_groups, signature_algorithms,
     key_share, server_name, alpn, [grease extensions]

<- ServerHello (supported_versions = TLS 1.3, key_share)
<- EncryptedExtensions (server_name, alpn, ...)
<- Certificate
<- CertificateVerify
<- Finished

-> [optional ChangeCipherSpec middlebox compatibility]
-> Finished
-> (application data)

<- NewSessionTicket * N
```

## Post-handshake messages and ticket resumption

- **`KeyUpdate` (§4.6.3)**: rotates application traffic keys via `HKDF-Expand-Label(current, "traffic upd", "", Hash.len)`.
- **`NewSessionTicket` (§4.6.1)**: `core.net.tls13.handshake.ticket_issuer.{issue_post_handshake_ticket, issue_post_handshake_tickets}` take an unsigned Unix timestamp (seconds) as their final argument, authenticate lifetime, age mask, issue time, and early-data limit inside the encrypted ticket using fresh OS entropy (failing closed on entropy failure), and reject `lifetime_seconds > 604_800` (7 days) with `IssueError.Ticket(TicketError.MalformedTicket)` (lifetime `0` disables resumption).
- **Client resumption state (`handshake.resumption`)**: `client_session_from_nst` builds a `ClientSession` recording local monotonic receipt time; `offer_identity(now)` computes the opaque identity and obfuscated ticket age.
- **Server PSK verification (`handshake.resume_verify`)**: `verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` returns `Result<ResumedSession, ResumeVerifyError>`, exposing `selected_identity()` (0-based index) and `early_data_limit()`. Age skew beyond 10 seconds permits 1-RTT resumption with a zero early-data limit; only identity index `0` may receive early data, and servers must still enforce replay protection (`core.net.tls13.handshake.zero_rtt_antireplay`). Binder mismatches fail with `ResumeVerifyError.BinderMismatch`, and expired, future-dated, or legacy unauthenticated tickets are skipped.

## See also

- [`core.net.tls13` overview](/docs/stdlib/net/tls/) — module map and conformance table.
- [Extensions (RFC 8446 §4.2)](/docs/stdlib/net/tls/extensions) — carrier contexts and wire formats.
- [Key schedule (RFC 8446 §7)](/docs/stdlib/net/tls/keyschedule) — secret derivation chain.
- [Record layer (RFC 8446 §5)](/docs/stdlib/net/tls/record-layer) — AEAD framing and `HandshakeReassembler`.
