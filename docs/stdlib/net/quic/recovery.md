---
sidebar_position: 6
title: QUIC recovery (RFC 9002)
description: Loss detection, RTT estimation, PTO back-off, and the NewReno / CUBIC / BBR congestion controllers.
---

# QUIC recovery — RFC 9002

`core.net.quic.recovery` implements QUIC's loss-detection and
congestion-control discipline. It splits into three concerns:

- **Loss detection** — deciding which sent packets are lost.
- **RTT estimation** — smoothed RTT + variance + min RTT.
- **Congestion control** — bytes-available budget and pacing.

The module structure mirrors the spec:

| File | Spec | Role |
|------|------|------|
| `recovery/pn_space.vr` | §2-§3 | Per-space `PnSpace` state, sent/ACK tracking |
| `recovery/rtt.vr` | §5.3 | Exponential weighted RTT estimator |
| `recovery/loss_detection.vr` | §6 | PTO timer + lost-packet detection |
| `recovery/cc/mod.vr` | §7 | `CongestionCtrl` protocol + window constants |
| `recovery/cc/new_reno.vr` | §7 | RFC 9002 mandatory algorithm |
| `recovery/cc/cubic.vr` | RFC 9438 | Optional controller |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | Optional controller |

## Packet-number space

Each PN space (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`,
`PnSpaceKind.Application`) runs independent packet-number and ACK tracking in
`PnSpace` (`core.net.quic.recovery.pn_space`):

```verum
public type PnSpaceKind is Initial | Handshake | Application;

public type PnSpace is {
    kind:                   PnSpaceKind,
    next_pn:                UInt64,
    largest_acked_received: Maybe<UInt64>,
    ack_ranges:             AckRanges,
    ecn_ect0:               UInt64,
    ecn_ect1:               UInt64,
    ecn_ce:                 UInt64,
    largest_acked_sent:     Maybe<UInt64>,
    sent_packets:           List<SentPacketInfo>,
    discarded:              Bool,
};
```

`PnSpace.next_packet_number()` allocates strictly increasing packet numbers
and checks `pn_monotonic_ok()` (`next_pn > largest_acked_sent`). The V4
theorem ([`v4_pn_monotonic_theorem`](#references)) verifies that incrementing
`next_pn` preserves strict monotonicity per space.

When a handshake stage completes (Initial → Handshake, Handshake →
Application), `LossDetection.on_keys_discarded(kind)` invokes
`PnSpace.discard()` — setting `discarded = true`, clearing `sent_packets`,
resetting `ack_ranges` to `AckRanges.empty()`, and clearing the space's timer
state — while the connection state machine drops the corresponding packet
protection keys.

## RTT estimator (§5.3)

```verum
public type RttEstimator is {
    latest_us:   UInt64,
    smoothed_us: UInt64,
    rttvar_us:   UInt64,
    min_rtt_us:  UInt64,
    has_sample:  Bool,
};
```

Initial state (`RttEstimator.new()`): `smoothed_us = 333_000` (333 ms) and
`rttvar_us = 166_500` (166.5 ms). The first `on_rtt_sample(latest_us,
ack_delay_us)` call sets `smoothed_us = latest_us`, `rttvar_us = latest_us >>
1`, and `min_rtt_us = latest_us`. Subsequent samples update `min_rtt_us` and
apply the standard EWMA:

```
adjusted = if latest >= min_rtt + ack_delay then latest - ack_delay else latest
rttvar   = 3/4 * rttvar   + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

Getters `smoothed()`, `rttvar()`, `min_rtt()`, and `latest()` convert the
microsecond fields to `Duration`; `has_first_sample()` reports whether a
sample has been recorded. See [`rtt_ewma_progression`](#references).

## Loss detection (§6)

Two signals mark an unacknowledged packet with `packet_number <= largest_acked`
as lost:

1. **Packet threshold:** `largest_acked - packet.packet_number >=
   K_PACKET_THRESHOLD` (`K_PACKET_THRESHOLD = 3`).
2. **Time threshold:** elapsed time since `packet.time_sent` is at least
   `max((max(smoothed_rtt, latest_rtt) * K_TIME_THRESHOLD_NUM) /
   K_TIME_THRESHOLD_DEN, K_GRANULARITY_US)` with `K_TIME_THRESHOLD_NUM = 9`,
   `K_TIME_THRESHOLD_DEN = 8`, and `K_GRANULARITY_US = 1_000` (1 ms).

PTO (Probe Timeout) fires when no ACK has arrived within the expected RTT
window:

```
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

On timer expiry, `on_timer` increments `pto_count` (capped at
`MAX_PTO_BACKOFF = 8`), notifies the congestion controller via `cc.on_pto(now)`,
re-arms the timer, and returns `Maybe.Some(kind)` for the space that should
emit probe packets (such as a `PING` frame). Any ACK that newly acknowledges
an ack-eliciting packet resets `pto_count = 0`.

API (external callers build ACK range lists via `AckRanges.empty().insert_pn(...)`
and pass `ranges.as_list()` to `on_ack_received`; `SentPacketInfo` fields are
private to `core.net.quic.recovery.pn_space`, and `on_packet_sent` is driven
by `core.net.quic` via `SentPacketInfo.from_sent_frames`):

```verum
mount core.time.instant.{Instant};
mount core.net.quic.ack_ranges.{AckRanges};
mount core.net.quic.recovery.loss_detection.{LossDetection};
mount core.net.quic.recovery.pn_space.{PnSpaceKind};
mount core.net.quic.recovery.cc.new_reno.{NewReno};

let mut ld = LossDetection.new();
let mut cc = NewReno.new();
let now = Instant.now();

let ranges = AckRanges.empty().insert_pn(1_u64);
let retransmit = ld.on_ack_received(
    PnSpaceKind.Application,
    1_u64,
    ranges.as_list(),
    0_u64,
    now.clone(),
    &mut cc,
);
if let Maybe.Some(space) = ld.on_timer(now, &mut cc) {
    // send probe packet(s) in `space`
}
```

See [`loss_detection_surface`](#references) and
[`loss_detection_pto`](#references).

## Congestion control protocol

All three implementations satisfy the `CongestionCtrl` protocol in
`core.net.quic.recovery.cc`:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32,
                       rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;          // bytes-available budget
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;     // bytes/sec; 0 = unlimited
};
```

`core.net.quic.connection_sm` instantiates `NewReno` by default. `NewReno.new()`,
`Cubic.new()`, and `Bbr.new()` all implement `CongestionCtrl` and can be
supplied directly as `&mut dyn CongestionCtrl` to `LossDetection` and
`AssemblyBudget.from_caps`.

### NewReno (§7)

Constants in `core.net.quic.recovery.cc`:

```
MAX_DATAGRAM_SIZE         = 1200
INITIAL_WINDOW_BYTES      = 10 * MAX_DATAGRAM_SIZE = 12000
MIN_WINDOW_BYTES          = 2 * MAX_DATAGRAM_SIZE  = 2400
LOSS_REDUCTION_FACTOR_NUM = 1
LOSS_REDUCTION_FACTOR_DEN = 2
```

States: **slow start** grows `cwnd += acked_bytes` per ACK while
`cwnd < ssthresh`. Packet loss halves `cwnd` with a floor of
`MIN_WINDOW_BYTES`, sets `ssthresh = cwnd`, and enters **recovery** (ignoring
repeated loss cuts until the outer recovery loop calls
`exit_recovery_if_appropriate(acked_time_sent)`). Once out of recovery,
**congestion avoidance** increments `cwnd` by
`max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)` per ACK. `on_pto` does not
alter `cwnd`; persistent congestion flows through `on_packets_lost`.

`NewReno.window_min_ok()` checks `cwnd >= MIN_WINDOW_BYTES`. The V5 theorem
([`v5_newreno_window_theorem`](#references)) verifies that `cwnd >=
MIN_WINDOW_BYTES` holds across construction and halving. The tracer KATs
([`new_reno_state_machine`](#references),
[`rfc9002_newreno_traces`](#references)) exercise the RFC 9002 Appendix A
scenarios.

### CUBIC (RFC 9438)

`Cubic` (`core.net.quic.recovery.cc.cubic`) implements the cubic growth
function with `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7`, and fast-convergence factor
`CUBIC_FAST_CONV_FACTOR = 0.85`: `W_cubic(t) = C*(t-K)^3 + W_max` where
`K = cbrt(W_max * (1 - β) / C)`. See [`cubic_surface`](#references),
[`cubic_typecheck`](#references), and [`rfc9438_cubic_traces`](#references).

### BBRv2 (draft-ietf-ccwg-bbr)

`Bbr` (`core.net.quic.recovery.cc.bbr`) implements a `Startup` / `Drain` /
`ProbeBw(ProbeBwPhase)` / `ProbeRtt` state machine driven by windowed
delivery-rate (`BandwidthFilter`) and min-RTT (`RttFilter`) estimates, plus
RTT-epoch loss accounting (`LOSS_THRESH_NUM / LOSS_THRESH_DEN = 2%`) that caps
`inflight_hi`. See [`bbr_state_machine`](#references),
[`bbr_surface`](#references), and [`bbr_typecheck`](#references).

`Bbr.phase()` returns an owned `BbrPhase` snapshot; `estimated_bandwidth()`
and `estimated_min_rtt()` expose the current filter values. During `ProbeBw`,
the 8-step gain cycle visits six `Cruise(0..=5)` positions, one `Up` position,
and one `Down` position. When bandwidth probing enters `ProbeRtt`, the
controller holds that phase for at least 200 milliseconds
(`PROBE_RTT_DURATION`). An acknowledgement at or after that interval returns
it to `ProbeBw(ProbeBwPhase.Cruise(0))`.

A separate `PmtuTracker` in `core.net.quic.path_mtu` implements RFC 8899
DPLPMTUD (`BASE_PLPMTU = 1200`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`).
It keeps the proposed datagram size across two probe losses and transitions to
`PmtuState.ErrorDown` on the third loss; acknowledging the probe before that
limit raises the confirmed `plpmtu()`. `PmtuTracker` is a standalone state
machine and is not yet wired directly into the connection send pump.

## Pacer (§7.7)

`core.net.quic.pacer` (re-exported by `core.net.quic`) provides a token-bucket
rate limiter that decouples "cwnd allows" from "send right now" to prevent
burst-driven queueing at the bottleneck.

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // burst ceiling and initial tokens
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

Methods (note argument order — bytes first, then `Instant`; `check` does not
consume tokens, and `on_packet_sent` drains them):

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer       // starts full, rate 0 (unbounded)
Pacer.with_mss(mss_bytes: UInt64) -> Pacer       // capacity = 2 * mss_bytes
pacer.set_rate(rate_bps: UInt64)
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
pacer.on_packet_sent(bytes_sent: UInt64, now: Instant)
pacer.tokens() -> UInt64
pacer.rate_bps() -> UInt64
```

See [`pacer_surface`](#references) and
[`pacer_refill_progression`](#references).

## ACK ranges (§19.3.1)

`core.net.quic.ack_ranges` provides `AckRanges`. `AckRanges.empty()` creates
an empty packet-number set. The consuming operation `insert_pn(pn)` keeps
ranges in descending order and merges adjacent entries. Inserting a duplicate
preserves the set. For example, inserting 9, 5, 6, 4 and 5 produces the closed
intervals `[9, 9]` and `[4, 6]`.

`contains(pn)` tests membership, `largest()` returns `Maybe<UInt64>`, and
`is_valid()` checks endpoint order, strictly descending interval order, and
the gap of at least 2 between neighbors. `PnSpace.build_ack_frame(delay)`
takes a snapshot of the received intervals for transmission; an empty set
yields `Maybe.None`.
[RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

## References

- `vcs/specs/L2-standard/net/quic/recovery_typecheck.vr`
- `vcs/specs/L2-standard/net/quic/rtt_ewma_progression.vr`
- `vcs/specs/L2-standard/net/quic/loss_detection_surface.vr`
- `vcs/specs/L2-standard/net/quic/loss_detection_pto.vr`
- `vcs/specs/L2-standard/net/quic/pn_space_monotonic.vr`
- `vcs/specs/L2-standard/net/quic/pn_space_ack_path.vr`
- `vcs/specs/L2-standard/net/quic/pn_space_discard.vr`
- `vcs/specs/L2-standard/net/quic/new_reno_state_machine.vr`
- `vcs/specs/L2-standard/net/quic/new_reno_window_min.vr`
- `vcs/specs/L2-standard/net/quic/rfc9002_newreno_traces.vr`
- `vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr`
- `vcs/specs/L2-standard/net/quic/cubic_surface.vr`
- `vcs/specs/L2-standard/net/quic/cubic_typecheck.vr`
- `vcs/specs/L2-standard/net/quic/rfc9438_cubic_traces.vr`
- `vcs/specs/L2-standard/net/quic/bbr_state_machine.vr`
- `vcs/specs/L2-standard/net/quic/bbr_surface.vr`
- `vcs/specs/L2-standard/net/quic/bbr_typecheck.vr`
- `vcs/specs/L2-standard/net/quic/pacer_surface.vr`
- `vcs/specs/L2-standard/net/quic/pacer_refill_progression.vr`
- `vcs/specs/L2-standard/net/quic/pacer_typecheck.vr`
- `vcs/specs/L2-standard/net/quic/ack_ranges_invariant.vr`
- `vcs/specs/L2-standard/net/quic/ack_ranges_insert_invariant.vr`
- `vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr`
- `vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr`
