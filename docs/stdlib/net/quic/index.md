---
sidebar_position: 1
title: core.net.quic — QUIC v1 transport
description: Pure-Verum implementation of RFC 9000 / 9001 / 9002 with refinement-typed invariants and structured-concurrency pump architecture.
---

# `core.net.quic` — QUIC v1 transport

A pure-Verum implementation of QUIC version 1 covering the transport,
cryptographic, and recovery specifications:

| Spec | Title | Scope |
|------|-------|-------|
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Packet framing, streams, flow control, path validation, CID rotation |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Initial / Handshake / 1-RTT packet protection, key update |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | ACK-eliciting packet accounting, PTO, NewReno, CUBIC, BBR |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Consumed by `core.net.h3.priority` |
| [RFC 8999 §15](https://datatracker.ietf.org/doc/html/rfc8999) | Version-Independent Properties of QUIC | `version.vr` constants and GREASE handling |

The stack is self-contained: no C dependency, no intrinsic escape
hatches. `core.net.quic.transport` abstracts over a UDP socket, and
`core.net.quic.connection_sm` drives the per-connection state machine
through `nursery`-scoped actors so that TX, RX, and the loss-detection
timer cannot outlive the connection (Verum's structured-concurrency
rule, spec §4.4).

## Module map

The module is organised by RFC-section boundary. Each module has an
[invariant budget](#refinement-contracts): when the type system can
express a safety property, it does so via refinement — these columns
are the compiled `verum verify` discharge pointers.

| Concern | Module | Key types |
|---------|--------|-----------|
| Versioning | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `is_supported`, `is_greased` |
| Connection IDs | `core.net.quic.connection_id` | `ConnectionId { bytes: [Byte; ≤ 20] }`, `CidError` |
| CID pool | `core.net.quic.cid_pool` | `CidPool`, `CidIssuer`, NEW/RETIRE plumbing |
| Packet layer | `core.net.quic.packet` | `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Frame codec | `core.net.quic.frame` | `Frame` (27 variants), `decode_frame`, `encode_frame` |
| ACK ranges | `core.net.quic.ack_ranges` | `AckRanges{ranges: List<Range> refined}` — non-overlapping, descending |
| Transport parameters | `core.net.quic.transport_params` | `TransportParams` (RFC §18), `encode`, `decode` |
| Crypto | `core.net.quic.crypto` | Initial/Handshake/1-RTT AEAD, header protection, Retry integrity tag |
| Path validation | `core.net.quic.path` | `PathManager`, PATH_CHALLENGE / PATH_RESPONSE, anti-amplification |
| Path scheduling | `core.net.quic.multipath` | `PathSet`, `PathId`, `WeightedScheduler` |
| Stream state machine | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Connection SM | `core.net.quic.connection_sm` | Typed phases (`Initial → Handshake → OneRtt → Closing`) |
| Stateless reset | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet` |
| Loss & recovery | `core.net.quic.recovery` | `LossDetector`, RTT sampling, PTO scheduling |
| Congestion control | `core.net.quic.recovery.cc.{new_reno,cubic,bbr}` | `CongestionCtrl` protocol + three concrete algorithms |
| Key update (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, confidentiality/integrity limits |
| Pacer (RFC 9002 §7.7) | `core.net.quic.pacer` | Token-bucket `Pacer`, `PacerDecision` |
| Idle timer (§10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker` |
| Address tokens (§8.1.3) | `core.net.quic.address_token` | Opaque `Token`, AES-GCM sealed |
| Transport / UDP pump | `core.net.quic.transport` | `UdpTransport`, `SimNetwork`, `ConnectionPump` |
| High-level facade | `core.net.quic.api` | `QuicClient`, `QuicServer`, user-facing builders |
| Observability | `core.net.quic.stats`, `core.net.quic.stats_prometheus` | Counters, exposition format |

`WeightedScheduler.next_path(&paths)` returns a `Maybe<PathId>`. It chooses
the eligible path with the lowest ratio of previous selections to weight.
Ties follow path order. A shared scheduler counts each selection before the
next call chooses a path. Retired paths and paths with zero weight are
skipped. An empty set of eligible paths returns `Maybe.None`.

## Architecture

Per connection, QUIC runs three concurrent concerns. The pure-Verum
pump models them as cooperative actors inside a single `nursery`
scope — nothing else can legally outlive the connection, which is
what makes the structured-concurrency proof go through.

```text
┌──────────────────────── QuicConnection<Established> ───────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ loss-detection timer │◀─── PTO / OnAck callbacks       │
│                    └──────────┬───────────┘                                 │
│                               │                                              │
│                               ▼                                              │
│    app writes ──▶ ┌─────────────────┐   pacing   ┌───────────────┐          │
│                   │  TX: pump        │──────────▶│ UdpTransport   │          │
│                   │  ┌─ coalesce ────│            │ .send(dgram)   │          │
│                   │  ├─ header prot. │            └───────────────┘          │
│                   │  ├─ AEAD seal    │                                       │
│                   │  └─ build_packet │            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport   │          │
│                                                   │ .recv()        │          │
│                                                   └───────┬────────┘          │
│                                                           │                    │
│                    ┌─────────────────┐                   │                    │
│    app reads ◀── ──│  RX: pump        │◀─── datagram ────┘                    │
│                   │  ┌─ header open  │                                       │
│                   │  ├─ AEAD open    │                                       │
│                   │  ├─ frame decode │                                       │
│                   │  └─ SM dispatch  │                                       │
│                   └────────┬─────────┘                                       │
│                            │                                                  │
│                            ▼                                                  │
│          Connection SM (typed)  ──▶ stream FC ──▶ {MAX_DATA, MAX_STREAM_DATA}│
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

Three design commitments shape every layer:

1. **Refinement-typed invariants** wherever machine-checkable (§4.6
   ACK ranges, §8.1.3 anti-amplification, §5.1.1 active CID cap,
   RFC 9002 §7.2 cwnd floor). Violations fail at the constructor,
   not at the peer.
2. **Typed phase transitions** (`Initial → Handshake → OneRtt →
   Closing`) encoded as the connection state machine's type
   parameter — the compiler forbids sending 1-RTT frames before the
   handshake completes.
3. **No shared mutable state outside a single `nursery`**. The TX
   queue, RX dispatcher, and loss-detection timer are siblings in the
   connection's scope; cancellation of the connection cancels all
   three atomically.

### Receiving streams and rotating connection IDs

`RecvStream.read()` returns the contiguous prefix starting at the next
unread byte and a flag indicating that it reached the final size. A gap
leaves later bytes buffered. Overlapping and repeated fragments deliver
each byte once, including when a new fragment joins two buffered runs.

`CidPool.on_new_connection_id(...)` checks the active limit after
accounting for the proposed retirements. A successful admission returns
the sequences to retire. A rejected admission preserves the active IDs
and the retirement watermark.

## Refinement contracts

Ten invariants (V1–V10) drive the QUIC protocol-correctness
guarantee — version mutual exclusion, connection-ID length bound,
ACK-range monotonicity, packet-number monotonicity, NewReno window
floor, active-CID cap, anti-amplification ratio, transport-parameter
peer-address validity and bounds, and X.509 chain validation. Each
one is encoded in the types and discharged by `verum verify`:

| # | Invariant | Module | Theorem file |
|---|-----------|--------|--------------|
| V1 | Version constants mutually exclusive | `version` | `v1_version_theorem.vr` |
| V2 | `ConnectionId.bytes.len() ∈ [0, 20]` | `connection_id` | `v2_cid_len_theorem.vr` |
| V3 | `AckRanges` non-overlapping, strictly descending, gap ≥ 2 | `ack_ranges` | `v3_ackranges_theorem.vr` |
| V4 | `next_pn > largest_acked_sent` (PN monotonicity) | `recovery.pn_space` | `v4_pn_monotonic_theorem.vr` |
| V5 | `cwnd ≥ 2·MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `recovery.cc.new_reno` | `v5_newreno_window_theorem.vr` |
| V6 | `active_cid_count ≤ active_connection_id_limit` | `cid_pool` | `v6_cid_cap_theorem.vr` |
| V7 | `sent ≤ 3 · received` before path validated | `path` | `v7_anti_amp_theorem.vr` |
| V8 | Transport-param peer_addr valid (IPv4/IPv6) | `transport_params` | `v8_peer_addr_theorem.vr` |
| V9 | Transport-param bounds (§18.2) | `transport_params` | `v9_transport_params_theorem.vr` |
| V10 | Idle-timer monotonic | `idle_timeout` | `v10_idle_monotonic_theorem.vr` |

Run `verum audit --framework-axioms` on a project that transitively
imports `core.net.quic` to see the full trusted boundary of these
proofs; every theorem's external citations (RFC numbers, theorem
provers consulted) surface in that audit.

## Using the high-level facade

`core.net.quic.api` exports the endpoint option builders and the stream
handle types `QuicApiStream`, `QuicSendStream` and `QuicRecvStream`.
`QuicApiStream.into_halves()` preserves the stream ID on both halves.

Both option builders expose `transport_params()`, a read-only view of the
receive limits the local endpoint advertises. A client advertises a 1 MiB
connection window and a server advertises 10 MiB. The peer's authenticated
parameters establish the sender's initial credit.

The client facade reports `QuicClientError.Handshake` after successful name
resolution. The server facade reports `QuicServerError.Bind`. For encoding
the local advertisement, see
[QUIC transport parameters](/docs/stdlib/net/quic/transport-params).

At the UDP layer, `RealUdpTransport.bind` binds a socket address and
`local_addr()` returns the assigned port, including when the caller requested
port zero. Each successful `recv()` returns one complete datagram. Use
`bytes()`, `peer_address()`, and `ecn()` on the result. A datagram above
`max_datagram_size()` produces `TransportError.TooLarge`. Calling
`close()` consumes the endpoint and releases its port.

`ServerListener.bind` shares one bound UDP endpoint among its connections.
Call `receive_one().await` to process one datagram. An authenticated client
Initial creates a connection when capacity is available. Its ACK comes from
the listener's bound port. Retransmitted Initials from the same peer can
address either its original destination ID or the server's ID while the
handshake is in progress. `accept().await` waits for TLS to verify Finished.
Releasing the last session can report a destruction error for a boxed TLS
credential after the UDP port has been released.

## Dropping down to the connection SM

The typed state machine in `core.net.quic.connection_sm` is the entry point
when a custom transport (such as a non-UDP datagram layer or the in-memory
`SimNetwork`) sits beneath QUIC. `QuicConnectionSm<S>` encodes the handshake
phase in its type parameter — starting at `QuicConnectionSm<Initial>` and
consuming the previous state on transition through `promote_to_handshake`
(`QuicConnectionSm<Handshake>`), `promote_to_app` (`QuicConnectionSm<OneRtt>`),
`close` (`QuicConnectionSm<Closing>`), and `recv_peer_close`
(`QuicConnectionSm<Draining>`). Because each transition returns a distinct
type, the compiler enforces handshake progression statically rather than
checking a mutable boolean flag in a loop.

An event loop that borrows a `HandshakeDriver` feeds received TLS bytes with
`driver.receive_crypto_chunk(chunk)`, constructing each fragment via
`CryptoChunk.new(space, offset, bytes)` from
`core.net.quic.connection_sm.dispatch`. Each packet-number space maintains
independent byte offsets; the driver buffers incomplete TLS messages, expects
the peer's `Finished` message in the `Handshake` space, and exposes the
verified result through `driver.completion()` while the driver remains alive.

| Event-loop step | Entry point |
|---|---|
| Parse an inbound packet | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Drain outbound frames | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Check handshake completion | `HandshakeDriver.handshake_complete() -> Bool`, then `promote_to_app` |
| Advance path timers | `path_control.on_timer(pm, now) -> TimerOutcome` |

`SimNetwork` provides a deterministic, in-memory packet-loss injector
for unit-testing the SM under arbitrary loss patterns
(`vcs/specs/L2-standard/net/quic/` — every RFC compliance point has a
SimNetwork-driven scenario).

## Congestion control

Three algorithms ship against the same `CongestionCtrl` protocol:

```verum
type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32, rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;
};
```

- **NewReno** (`core.net.quic.recovery.cc.new_reno`) — the RFC 9002
  reference controller. Default choice for conformance testing.
  Invariant V5 (`cwnd ≥ 2·MAX_DATAGRAM_SIZE`) is machine-checked at
  every window update.
- **CUBIC** (`core.net.quic.recovery.cc.cubic`) — RFC 9438
  implementation, matches the BSD/Linux deployed algorithm. The
  cubic-growth window function is refined so the tangent line is
  evaluated in fixed-point arithmetic only.
- **BBR** (`core.net.quic.recovery.cc.bbr`) — BBRv1 phases (Startup,
  Drain, ProbeBw, ProbeRtt) with bandwidth / min-RTT filters.

Swap controllers by constructing the connection SM with a different
`CongestionCtrl` implementation — the SM is generic over it.

## Observability

Applications populate `QuicStats` with the measurements they collect.
Use `set_counter` for cumulative totals and `set_gauge` for samples such as
the smoothed RTT. Both operations take a typed metric name from
`core.net.quic.stats`. A new snapshot starts at zero.

`EndpointStats.merge_connection` sums the counters of the snapshots supplied
to it. For each gauge it keeps the most recent nonzero reading. Merging the
same cumulative snapshot twice therefore counts its totals twice. Endpoint
counters and the active-connection gauge are recorded separately.

```verum
mount core.net.quic.stats.EndpointStats;
mount core.net.quic.stats_prometheus.render_endpoint;

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

The endpoint samples have no connection label. The aggregate connection
samples use `conn="aggregate"`.

## Testing scaffolding

- `core.net.quic.transport.SimNetwork` — deterministic in-memory UDP
  replacement with configurable loss rate, reorder window, and delay
  distribution.
- RFC 9001 §A.1–§A.5 known-answer tests (Initial secrets, Retry
  integrity tag, header-protection masks for AES-128 and ChaCha20)
  all live in `vcs/specs/L2-standard/net/quic/rfc9001_*_kat.vr`.
- RFC 9000 §A.1 variable-length integer encoding round-trip — see
  `vcs/specs/L2-standard/encoding/run_quic_varint.vr`.

## See also

- [`core.net.h3`](/docs/stdlib/net/http3/) — HTTP/3 + QPACK sits on top of this.
- [`core.net.tls13`](/docs/stdlib/net/tls/) — TLS 1.3 handshake driver that
  `connection_sm` consumes via the CRYPTO frame path.
- [`core.net.weft`](/docs/stdlib/net/weft/overview) — connection pools, health
  checks, and circuit breakers sit on top of this (transport-agnostic).

## Deep-dive pages

The map above gives the surface; the dedicated pages below cover
each sub-system with the byte-exact wire layout, refinement
contracts, and KAT file references:

- [Frames (RFC 9000 §19)](/docs/stdlib/net/quic/frames) — all 20 frame types + DATAGRAM,
  varint size classes, ack-eliciting vs probing classification.
- [Packets (RFC 9000 §17)](/docs/stdlib/net/quic/packets) — Long-header Initial / Handshake
  / 0-RTT / Retry, Short-header 1-RTT, Version Negotiation.
- [Cryptography (RFC 9001)](/docs/stdlib/net/quic/crypto) — Initial secrets, header
  protection (AES-ECB + ChaCha20), Retry integrity tag.
- [Transport parameters (RFC 9000 §18)](/docs/stdlib/net/quic/transport-params) — the 19
  wire parameters, V9 bounds theorem, encode/decode discipline.
- [Recovery (RFC 9002)](/docs/stdlib/net/quic/recovery) — loss detection, RTT estimator,
  PTO back-off, NewReno / CUBIC / BBR.

## Status

All modules listed in the map have pure-Verum implementations, while
conformance coverage varies by submodule (`stable`, `partial`,
`regression-only`, or `unverified` in the conformance inventory). An
`unverified` row has no recorded conformance result and is neither a pass
nor a failure. Inspect the module rows directly in `core-tests/INVENTORY.md`:

```bash
grep -E '^\| `net/quic' core-tests/INVENTORY.md
```

Refinement theorem files for obligations V1–V10 live across three
conformance directories under `vcs/specs/L2-standard/`:

- `net/quic/` — `v3`, `v4`, `v5`, `v6`, `v7`, `v9`
- `net/tls13/` — `v1`, `v2`, `v8`
- `security/x509/` — `v10`

`SimNetwork` provides deterministic replay for integration tests, and
`core.net.quic.transport.batch_io` exposes `recvmmsg` and `sendmmsg` on
Linux. CUBIC and BBR follow RFC 9438 and draft-ietf-ccwg-bbr.
