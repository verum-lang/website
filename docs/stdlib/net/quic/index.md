---
sidebar_position: 1
title: core.net.quic — QUIC v1 transport
description: Pure-Verum implementation of RFC 9000, RFC 9001, and RFC 9002 with typed connection phases, cancellation-aware UDP pumps, and pluggable congestion control.
status: partial
status_detail: "Version, connection-ID, and error modules are stable under the interpreter; the umbrella QUIC suite plus ack_ranges, connection, frame, packet, stream, transport_params, recovery, recovery.{rtt, cc.{new_reno, cubic, bbr}}, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream}, and connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx} carry partial coverage, while connection_sm.aead remains unverified."
---

# `core.net.quic` — QUIC v1 transport

`core.net.quic` is Verum's pure-Verum QUIC version 1 transport stack (**Ring 5 — domain** in `core/rings.toml`), built without external C QUIC library dependencies. It pairs a high-level async runtime facade (`QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig`) with a modular sans-I/O protocol engine (`packet`, `frame`, `crypto`, `recovery`, `stream_sm`, `connection_sm`, `transport`).

## Choosing a QUIC layer {#choosing-a-quic-layer}

| Need | Module(s) | Primary types & entry points |
| --- | --- | --- |
| High-level async QUIC client/server connections and streams | `core.net.quic`, `core.net.quic.api` | `QuicConfig`, `QuicConnection`, `QuicListener`, `QuicStream`, `QuicClient`, `QuicServer` |
| Sans-I/O packet parsing, 24-variant frame codec, and transport params | `core.net.quic.{packet, frame, transport_params, version, connection_id}` | `Packet`, `QuicFrame`, `TransportParams`, `VERSION_1`, `ConnectionId` |
| Typed connection state machine, stream assembly, and UDP pump | `core.net.quic.{connection_sm, stream_sm, transport}` | `HandshakeDriver`, `SendStream`, `RecvStream`, `ConnectionPump`, `SimNetwork` |
| Loss detection, RTT estimation, pacing, and congestion control | `core.net.quic.{recovery, recovery.cc, pacer}` | `LossDetection`, `RttEstimator`, `NewReno`, `Cubic`, `Bbr`, `Pacer` |
| Packet protection, header protection, key updates, and Retry/address tokens | `core.net.quic.{crypto, key_update, address_token, stateless_reset}` | `KeyUpdateSm`, `AddressTokenKey`, `StatelessResetKey` |
| Path validation, DPLPMTUD, QUIC-LB CIDs, and multipath scheduling | `core.net.quic.{path, path_mtu, lb_cid, multipath}` | `PathManager`, `PmtuTracker`, `CidGenerator`, `WeightedScheduler` |

## Quick start {#quick-start}

Validate QUIC version negotiation constants and construct a wire-safe `ConnectionId` without opening a UDP socket:

```verum
mount core.net.quic.version.{VERSION_1, is_supported, is_greased};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    assert(is_supported(VERSION_1));
    assert(!is_greased(VERSION_1));
    let cid = ConnectionId.from_bytes(b"verum-cid").unwrap();
    assert_eq(cid.len(), 9);
    print(f"quic ok: v1={VERSION_1}, cid_len={cid.len()}\n");
}
```

## Specification alignment

| Spec | Title | Scope |
| --- | --- | --- |
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Packet framing, streams, flow control, path validation, CID rotation, idle timeout |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Initial / Handshake / 1-RTT packet protection, header protection, key update |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | ACK-eliciting packet accounting, RTT estimator, PTO, NewReno, pacer |
| [RFC 9221](https://datatracker.ietf.org/doc/html/rfc9221) | Unreliable Datagram Extension to QUIC | `DATAGRAM` frames (`0x30`/`0x31`) and `max_datagram_frame_size` |
| [RFC 9438](https://datatracker.ietf.org/doc/html/rfc9438) | CUBIC for Fast Long-Distance Networks | `Cubic` congestion controller |
| [RFC 8899](https://datatracker.ietf.org/doc/html/rfc8899) | Packetization Layer Path MTU Discovery | `PmtuTracker` DPLPMTUD state machine |
| [RFC 9000 §15](https://datatracker.ietf.org/doc/html/rfc9000#section-15) | Version constants & GREASE (plus RFC 9369 `VERSION_2`, RFC 8701) | `version` constants and GREASE handling |

## Module map

| Concern | Module | Key types & functions |
| --- | --- | --- |
| Runtime handles | `core.net.quic` & `core.net.quic.{connection, stream}` | `QuicConfig` (root), `QuicConnection`, `QuicListener`, `QuicStream`, `ConnectionEvent`, `StreamDirection` |
| Errors | `core.net.quic.error` | `QuicError`, `TransportErrorCode`, `ApplicationErrorCode` |
| Versioning | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `VERSION_NEGOTIATION`, `is_supported`, `is_greased` |
| Connection IDs | `core.net.quic.connection_id` | `ConnectionId`, `MAX_CID_LEN`, `CidError` |
| CID pool | `core.net.quic.cid_pool` | `CidPool`, `CidEntry`, `CidIssuer`, `CidPoolError` |
| Load-balancer CIDs | `core.net.quic.lb_cid` | `LbCidProfile`, `LbConfig`, `CidGenerator`, `CidDecoder`, `LbCidError` (QUIC-LB routing) |
| Packet layer | `core.net.quic.packet` | `Packet`, `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Frame codec | `core.net.quic.frame` | `QuicFrame` (24 variants), `decode_frame`, `encode_frame`, `decode_all_frames` |
| ACK ranges | `core.net.quic.ack_ranges` | `AckRanges` (non-overlapping, strictly descending, gap ≥ 2) |
| Transport parameters | `core.net.quic.transport_params` | `TransportParams`, `PreferredAddress`, `encode`, `decode`, `bounds_ok` |
| Cryptography | `core.net.quic.crypto` & `core.net.quic.connection_sm.{keys, aead}` | Initial secrets/keys, header protection, Retry tag (`crypto`); Handshake/1-RTT key derivation and `QuicSpaceKeys` AEAD (`connection_sm.{keys, aead}`) |
| Path validation | `core.net.quic.path` | `PathManager`, `PATH_CHALLENGE`/`PATH_RESPONSE`, anti-amplification |
| Path MTU discovery | `core.net.quic.path_mtu` | `PmtuTracker`, `PmtuState`, `BASE_PLPMTU`, `ETHERNET_PLPMTU`, `MAX_PLPMTU` |
| Multipath scheduling | `core.net.quic.multipath` | `PathSet`, `PathId`, `PerPathState`, `MultipathScheduler`, `WeightedScheduler`, `LowestRttScheduler` |
| Stream state machine | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Connection state machine | `core.net.quic.connection_sm` | Typed phases (`Initial` → `Handshake` → `OneRtt` → `Closing` / `Draining`), `handshake_driver.HandshakeDriver`, `dispatch.CryptoChunk`, `tx`, `rx`, `coalesce`, `retry` |
| Stateless reset | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet`, `build_stateless_reset`, `try_match_stateless_reset` |
| Loss & recovery | `core.net.quic.recovery` | `LossDetection`, `RttEstimator`, `PnSpace`, `PnSpaceKind` |
| Congestion control | `core.net.quic.recovery.cc` | `CongestionCtrl` protocol + re-exported `NewReno`, `Cubic`, `Bbr` (`cc.{new_reno, cubic, bbr}`) |
| Key update (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, `KeyUpdateError`, `confidentiality_limit`, `integrity_limit` |
| Pacer (RFC 9002 §7.7) | `core.net.quic.pacer` | Token-bucket `Pacer`, `PacerDecision` |
| Idle timer (RFC 9000 §10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker`, `TickResult`, `IdleTimeoutError` |
| Address tokens (RFC 9000 §8.1.3) | `core.net.quic.address_token` | `AddressTokenKey`, `QuicTokenKind`, `TokenPlaintext`, `issue`, `verify` |
| Transport / UDP pump | `core.net.quic.transport` | `UdpTransport`, `RealUdpTransport`, `SimNetwork`, `ConnectionPump`, `ServerListener`, `batch_io` |
| High-level facade | `core.net.quic.api` | `QuicClient`, `QuicServer`, `QuicClientOptions`, `QuicApiStream`, `QuicSendStream`, `QuicRecvStream` |
| Observability | `core.net.quic.{stats, stats_prometheus}` | `QuicStats`, `EndpointStats`, `render_connection`, `render_endpoint` |

`WeightedScheduler.next_path(&paths)` returns `Maybe<PathId>`, selecting the eligible path with the lowest ratio of prior selections to weight (ties follow path order). Retired paths and paths with zero weight are skipped; an empty eligible set returns `Maybe.None`.

## Architecture

Each connection drives TX packet assembly and pacing, RX packet decryption and frame dispatch, and loss-detection / PTO timers inside a single cancellation-aware `ConnectionPump.run` `loop` + `select` (multiplexing cancellation, `sleep_until`, and `UdpRecvFuture`) rather than detached tasks:

```text
┌─────────────────────── QuicConnectionSm<OneRtt> ───────────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ loss-detection timer │<─── PTO / OnAck callbacks       │
│                    └──────────┬──────────┘                                  │
│                               v                                             │
│    app writes ──> ┌─────────────────┐   pacing   ┌───────────────┐          │
│                   │  TX: pump       │──────────> │ UdpTransport  │          │
│                   │  - coalesce     │            │ .send(dgram)  │          │
│                   │  - header prot. │            └───────────────┘          │
│                   │  - AEAD seal    │                                       │
│                   │  - build_packet │            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport  │          │
│                                                  │ .recv()       │          │
│                    ┌─────────────────┐           └───────┬───────┘          │
│    app reads <───  │  RX: pump       │<─── datagram ─────┘                  │
│                    │  - header open  │                                      │
│                    │  - AEAD open    │                                      │
│                    │  - frame decode │                                      │
│                    │  - SM dispatch  │                                      │
│                    └────────┬────────┘                                      │
│                             v                                               │
│          Connection SM (typed) ──> stream FC ──> {MAX_DATA, MAX_STREAM_DATA}│
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

Three design commitments shape every layer:

1. **Checked protocol invariants** — constructors and state transitions enforce ACK-range disjointness (`AckRanges`), anti-amplification limits (`sent <= 3 * received` before path validation), active CID caps (`CidPool`), NewReno minimum congestion window (`2 * MAX_DATAGRAM_SIZE`), and RFC 9000 §18.2 transport-parameter bounds.
2. **Typed phase transitions** — `QuicConnectionSm<S>` advances through `Initial`, `Handshake`, `OneRtt`, `Closing`, and `Draining` by consuming the previous state so 1-RTT frames cannot be emitted before handshake completion.
3. **Single-loop cancellation** — `ConnectionPump.run` drives TX, RX, and recovery timers cooperatively in one `select` loop guarded by a `CancellationToken` so shutdown halts all three cleanly together.

### Stream reassembly and CID rotation

- `RecvStream.read()` returns the contiguous prefix starting at the next unread byte together with a flag indicating whether the stream reached its final size. Gaps leave later chunks buffered, and overlapping or repeated fragments deliver each byte once.
- `CidPool.on_new_connection_id(...)` validates the active CID limit after accounting for proposed retirements, returning sequences to retire on admission and leaving active IDs and retirement watermarks unchanged on rejection.

## Protocol invariants

Key RFC 9000 / 9001 / 9002 invariants enforced across the module tree:

| Invariant | Enforced in |
| --- | --- |
| `VERSION_1`, `VERSION_2`, and `VERSION_NEGOTIATION` are mutually distinct; GREASE versions match `0x?A?A?A?A` | `core.net.quic.version` |
| `ConnectionId` length is strictly within `0..=20` bytes | `core.net.quic.connection_id` |
| `AckRanges` stays non-overlapping, strictly descending, with gap ≥ 2 | `core.net.quic.ack_ranges` |
| Per-space packet number allocation is strictly monotonic (`next_pn > largest_acked_sent`) | `core.net.quic.recovery.pn_space` |
| NewReno congestion window stays at or above `2 * MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `core.net.quic.recovery.cc.new_reno` |
| Active peer CID count never exceeds `active_connection_id_limit` | `core.net.quic.cid_pool` |
| Pre-validation server output satisfies anti-amplification (`sent <= 3 * received`) | `core.net.quic.path` |
| Transport parameters satisfy all RFC 9000 §18.2 bounds (`TransportParams.bounds_ok()`) | `core.net.quic.transport_params` |
| Idle timeout deadline advances monotonically per RFC 9000 §10.1 | `core.net.quic.idle_timeout` |

## High-level client/server API and UDP transport

For application code, `core.net.quic` exports `QuicConfig`, `QuicConnection`, `QuicListener`, and `QuicStream`:

```verum
mount core.net.addr.{SocketAddr};
mount core.net.quic.{QuicConfig, QuicConnection, QuicError, ApplicationErrorCode};

async fn quic_echo(peer: &SocketAddr) -> Result<List<Byte>, QuicError> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["echo"])
        .with_initial_max_data(1_048_576_u64);

    let conn = QuicConnection.connect(peer, config).await?;
    let stream = conn.open_bidi_stream().await?;
    stream.write_all(b"ping").await?;
    stream.finish().await?;

    let mut buf: [Byte; 64] = [0; 64];
    let n = stream.read(&mut buf[..]).await?;
    conn.close(ApplicationErrorCode.new(0_u64), &"done").await?;
    Result.Ok(List.from_slice(&buf[..n]))
}
```

`core.net.quic.api` additionally provides endpoint option builders (`QuicClientOptions`, `QuicServerOptions`) and split stream halves (`QuicApiStream.into_halves()` -> `(QuicSendStream, QuicRecvStream)` preserving stream ID). Option builders expose `transport_params()` (1 MiB client connection window, 10 MiB server connection window); note that `QuicClient.connect` and `QuicServer.bind` in `core.net.quic.api` are currently unwired stubs returning `Result.Err(...)` (use `core.net.quic.{QuicConnection, QuicListener}` or `connection_sm` + `RealUdpTransport` / `ServerListener`).

At the transport layer:

- `RealUdpTransport.bind` binds a UDP address (`local_addr()` returns the assigned ephemeral port when bound to port `0`), yields complete datagrams (`bytes()`, `peer_address()`, `ecn()`), rejects datagrams exceeding `max_datagram_size()` with `TransportError.TooLarge`, and releases the port on `close()`. `core.net.quic.transport.batch_io` defines the batch UDP interface (`RealBatchUdp`, `BatchCapabilities`), though Linux `recvmmsg`/`sendmmsg` kernel hooks are currently unwired and fall back to single-datagram I/O.
- `ServerListener.bind` multiplexes one UDP socket across incoming connections via `receive_one().await` and `accept().await`, routing retransmitted client Initials addressed to either the original DCID or the server's chosen SCID.
- `SimNetwork` provides a deterministic in-memory datagram network with configurable packet loss for simulation tests (`with_reorder_rate_bp` is stored on `SimNetwork`, while reordering and latency simulation are not yet applied in `SimUdpTransport`).

:::note{title="Interpreter note for dynamic TLS credentials"}
Releasing the last server session on `ServerListener` can currently report a destruction error on a boxed TLS credential after the UDP port has been released.
:::

## Dropping down to `connection_sm`

Use `core.net.quic.connection_sm` when integrating QUIC with a custom datagram layer or `SimNetwork`. `QuicConnectionSm<S>` advances via consuming transitions (`promote_to_handshake`, `promote_to_app`, `close`, `recv_peer_close`). `core.net.quic.connection_sm.handshake_driver.HandshakeDriver` ingests TLS fragments via `receive_crypto_chunk(CryptoChunk.new(space, offset, bytes))` (`CryptoChunk` lives in `core.net.quic.connection_sm.dispatch`) and exposes the verified completion via `completion()`.

| Event-loop step | Entry point |
| --- | --- |
| Parse inbound packet | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Drain outbound frames | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Check handshake completion | `HandshakeDriver.handshake_complete() -> Bool`, then `promote_to_app` |
| Advance path timers | `path_control.on_timer(pm, now) -> TimerOutcome` |

## Congestion control

All three controllers implement `core.net.quic.recovery.cc.CongestionCtrl`:

```verum
public type CongestionCtrl is protocol {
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

- **`NewReno`** (`core.net.quic.recovery.cc.new_reno`) — RFC 9002 reference algorithm, default in `connection_sm`.
- **`Cubic`** (`core.net.quic.recovery.cc.cubic`) — RFC 9438 cubic growth controller.
- **`Bbr`** (`core.net.quic.recovery.cc.bbr`) — BBR state machine (`Startup`, `Drain`, `ProbeBw`, `ProbeRtt`) with windowed bandwidth and min-RTT filters.

## Observability

Populate `QuicStats` via `set_counter` (cumulative totals) and `set_gauge` (instantaneous readings such as smoothed RTT) using typed metric names from `core.net.quic.stats`. `EndpointStats.merge_connection` sums counters across snapshots (avoid merging the same cumulative snapshot twice) and keeps the latest nonzero gauge value.

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Endpoint samples carry no connection label; aggregated connection samples use `conn="aggregate"`.

## Deep-dive pages

- [Frames (RFC 9000 §19)](/docs/stdlib/net/quic/frames) — all 24 `QuicFrame` variants, varint encoding, ack-eliciting and probing rules.
- [Packets (RFC 9000 §17)](/docs/stdlib/net/quic/packets) — Long-header Initial / Handshake / 0-RTT / Retry, Short-header 1-RTT, Version Negotiation, coalescing.
- [Cryptography (RFC 9001)](/docs/stdlib/net/quic/crypto) — Initial secrets, AEAD seal/open, header protection, Retry integrity tag, key updates.
- [Transport parameters (RFC 9000 §18)](/docs/stdlib/net/quic/transport-params) — full parameter catalogue, bounds validation, wire layout.
- [Recovery (RFC 9002)](/docs/stdlib/net/quic/recovery) — loss detection, RTT estimator, PTO backoff, NewReno / CUBIC / BBR, pacing, PMTU discovery.

## Status

| Submodule | Status | Conformance suite |
| --- | --- | --- |
| `core.net.quic` (umbrella) | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.version` | **stable** | [core-tests/net/quic/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/version) |
| `core.net.quic.connection_id` | **stable** | [core-tests/net/quic/connection_id](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_id) |
| `core.net.quic.error` | **stable** | [core-tests/net/quic/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/error) |
| `core.net.quic.frame` | **partial** | [core-tests/net/quic/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/frame) |
| `core.net.quic.{ack_ranges, connection, packet, stream, transport_params, recovery, recovery.rtt, recovery.cc.new_reno, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream}}` & `connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx}` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.connection_sm.aead` | **unverified** | [core-tests/net/quic/connection_sm/aead](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_sm/aead) |

## See also

- [`core.net.h3` / `core.net.http3`](/docs/stdlib/net/http3/) — HTTP/3 and QPACK layered over QUIC.
- [`core.net.tls13`](/docs/stdlib/net/tls/) — TLS 1.3 handshake carried inside QUIC `CRYPTO` frames.
- [`core.net.weft`](/docs/stdlib/net/weft/overview) — HTTP server framework integrating QUIC/HTTP/3 endpoints.
