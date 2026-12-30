---
sidebar_position: 6
title: QUIC recovery (RFC 9002)
description: Loss detection, RTT estimation, PTO backoff, NewReno, CUBIC, BBR congestion controllers, token-bucket pacing, ACK ranges, and DPLPMTUD.
status: partial
status_detail: "Loss detection, PN space tracking, RTT estimation, ACK ranges, NewReno/CUBIC/BBR congestion controllers, pacing, and PmtuTracker carry partial interpreter conformance coverage across core-tests/net/quic/{ack_ranges, recovery, recovery/rtt, recovery/cc/new_reno, pacer, path_mtu}; native AOT parity is tracked separately."
---

# QUIC recovery — RFC 9002

`core.net.quic.recovery` implements QUIC loss detection, RTT estimation, PTO scheduling, and pluggable congestion control, complemented by `core.net.quic.pacer` (RFC 9002 §7.7), `core.net.quic.ack_ranges`, and `core.net.quic.path_mtu` (RFC 8899 DPLPMTUD).

| Submodule | Specification | Role |
| --- | --- | --- |
| `core.net.quic.recovery.pn_space` | RFC 9002 §2–§3 | Per-space `PnSpace` sent/ACK tracking and monotonic PN allocation |
| `core.net.quic.recovery.rtt` | RFC 9002 §5.3 | Exponentially weighted `RttEstimator` |
| `core.net.quic.recovery.loss_detection` | RFC 9002 §6 | `LossDetection` thresholds and PTO timer |
| `core.net.quic.recovery.cc` | RFC 9002 §7 | `CongestionCtrl` protocol and window constants |
| `core.net.quic.recovery.cc.new_reno` | RFC 9002 §7 | `NewReno` reference controller |
| `core.net.quic.recovery.cc.cubic` | RFC 9438 | `Cubic` congestion controller |
| `core.net.quic.recovery.cc.bbr` | draft-ietf-ccwg-bbr | `Bbr` congestion controller |
| `core.net.quic.pacer` | RFC 9002 §7.7 | Token-bucket `Pacer` |
| `core.net.quic.path_mtu` | RFC 8899 | Standalone `PmtuTracker` DPLPMTUD state machine |

## Quick start {#quick-start}

Feed RTT samples into the RFC 9002 `RttEstimator` and inspect the smoothed and minimum RTT:

```verum
mount core.net.quic.recovery.rtt.{RttEstimator};

fn main() {
    let mut rtt = RttEstimator.new();
    assert(!rtt.has_first_sample());
    rtt.on_rtt_sample(20_000_u64, 0_u64);
    rtt.on_rtt_sample(25_000_u64, 2_000_u64);
    assert(rtt.has_first_sample());
    assert(rtt.min_rtt().as_micros() <= rtt.smoothed().as_micros());
    print(f"quic rtt ok: srtt={rtt.smoothed().as_micros()}us, min={rtt.min_rtt().as_micros()}us\n");
}
```

## Packet-number spaces (`pn_space`)

Each encryption space (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`, `PnSpaceKind.Application`) tracks sent packets, received ACK ranges, ECN counters, and monotonic packet numbers independently:

```verum
public type PnSpaceKind is Initial | Handshake | Application;

// All fields are private and accessed through `PnSpace` methods.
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

`PnSpace.next_packet_number()` allocates strictly increasing packet numbers (`pn_monotonic_ok()` verifies `next_pn > largest_acked_sent`). When Initial or Handshake keys are retired, `LossDetection.on_keys_discarded(kind)` calls `PnSpace.discard()`, clearing `sent_packets`, resetting `ack_ranges`, and dropping that space's recovery timers.

## RTT estimator (§5.3)

`RttEstimator.new()` initializes `smoothed_us = 333_000` (333 ms) and `rttvar_us = 166_500` (166.5 ms). The first `on_rtt_sample(latest_us, ack_delay_us)` sets `smoothed_us = latest_us`, `rttvar_us = latest_us >> 1`, and `min_rtt_us = latest_us`. Subsequent samples update `min_rtt_us` and apply RFC 9002 §5.3 EWMA:

```text
adjusted = if latest >= min_rtt + ack_delay { latest - ack_delay } else { latest }
rttvar   = (3 * rttvar + |smoothed - adjusted|) / 4
smoothed = (7 * smoothed + adjusted) / 8
```

Accessors `smoothed()`, `rttvar()`, `min_rtt()`, and `latest()` return `Duration`; `has_first_sample()` reports whether any sample has been recorded.

## Loss detection and PTO (§6)

An unacknowledged packet with `packet_number <= largest_acked` is declared lost when either threshold holds:

1. **Packet threshold**: `largest_acked - packet.packet_number >= K_PACKET_THRESHOLD` (`3`).
2. **Time threshold**: elapsed time since `time_sent` is at least `max((max(smoothed_rtt, latest_rtt) * 9) / 8, K_GRANULARITY_US)` (`K_GRANULARITY_US = 1_000` µs).

Probe Timeout (PTO):

```text
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

On timer expiry, `on_timer` increments `pto_count` (capped at `MAX_PTO_BACKOFF = 8`), calls `cc.on_pto(now)`, re-arms the timer, and returns `Maybe.Some(space)` to emit probe packets. Newly acknowledging an ack-eliciting packet resets `pto_count` to `0`.

```verum
mount core.time.instant.{Instant};
mount core.net.quic.ack_ranges.{AckRanges};
mount core.net.quic.recovery.loss_detection.{LossDetection};
mount core.net.quic.recovery.pn_space.{PnSpaceKind};
mount core.net.quic.recovery.cc.new_reno.{NewReno};

fn step_recovery() {
    let mut ld = LossDetection.new();
    let mut cc = NewReno.new();
    let now = Instant.now();

    let ranges = AckRanges.empty().insert_pn(1_u64);
    let _retransmit = ld.on_ack_received(
        PnSpaceKind.Application,
        1_u64,
        ranges.as_list(),
        0_u64,
        now.clone(),
        &mut cc,
    );
    if let Maybe.Some(_space) = ld.on_timer(now, &mut cc) {
        // Emit probe packets in the indicated packet-number space.
    }
}
```

## Congestion control (`CongestionCtrl`)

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

`NewReno.new()`, `Cubic.new()`, and `Bbr.new()` all implement `CongestionCtrl`; pass them as `&mut dyn CongestionCtrl` to `LossDetection` methods and as a shared `&dyn CongestionCtrl` to `AssemblyBudget.from_caps`.

### `NewReno` (§7)

Constants in `core.net.quic.recovery.cc`: `MAX_DATAGRAM_SIZE = 1200`, `INITIAL_WINDOW_BYTES = 12000` (`10 * MAX_DATAGRAM_SIZE`), `MIN_WINDOW_BYTES = 2400` (`2 * MAX_DATAGRAM_SIZE`), and loss halving factor `1/2`. Slow start adds `acked_bytes` while `cwnd < ssthresh`; loss halves `cwnd` down to the floor `MIN_WINDOW_BYTES`, sets `ssthresh = cwnd`, and enters recovery until `exit_recovery_if_appropriate(acked_time_sent)` leaves it; congestion avoidance grows `cwnd` by `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)`. `NewReno.window_min_ok()` checks the RFC 9002 §7.2 floor invariant.

### `Cubic` (RFC 9438) and `Bbr`

- **`Cubic`** implements RFC 9438 cubic growth with `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7`, and `CUBIC_FAST_CONV_FACTOR = 0.85`.
- **`Bbr`** implements `Startup`, `Drain`, `ProbeBw(ProbeBwPhase)` (8-step cycle: six `Cruise(0..=5)`, one `Up`, one `Down`), and `ProbeRtt` (held for at least `PROBE_RTT_DURATION = 200` ms) using windowed `BandwidthFilter`, `RttFilter`, and 2% RTT-epoch loss accounting. Query state via `phase()`, `estimated_bandwidth()`, and `estimated_min_rtt()`.

## Pacing (`core.net.quic.pacer`) and DPLPMTUD (`core.net.quic.path_mtu`)

`Pacer` decouples congestion-window eligibility from bursty packet transmission:

```verum
// All fields are private and accessed through `Pacer` methods.
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

- Construct with `Pacer.new(capacity_bytes)` or `Pacer.with_mss(mss_bytes)` (`capacity = 2 * mss_bytes`), configure rate via `set_rate(rate_bps)` (`0` = unbounded), test readiness without consuming via `check(bytes_requested, now)`, and debit sent bytes via `on_packet_sent(bytes_sent, now)`.
- `PmtuTracker` (`core.net.quic.path_mtu`) implements RFC 8899 DPLPMTUD (`BASE_PLPMTU = 1200`, `ETHERNET_PLPMTU = 1452`, `JUMBO_PLPMTU = 9000`, `MAX_PLPMTU = 65527`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`). It retains a proposed size across two lost probes, transitions to `PmtuState.ErrorDown` on the third consecutive loss, and raises `plpmtu()` when `on_probe_acked` succeeds. `PmtuTracker` is currently a standalone state machine not yet wired directly into the connection send pump.

## `AckRanges` (§19.3.1)

`core.net.quic.ack_ranges.AckRanges` tracks received packet numbers in strictly descending, merged closed intervals with gap ≥ 2. `AckRanges.empty().insert_pn(pn)` inserts and coalesces adjacent numbers (duplicates are idempotent); `contains(pn)`, `largest() -> Maybe<UInt64>`, and `is_valid() -> Bool` inspect the set, and `PnSpace.build_ack_frame(delay)` builds the wire frame (returning `Maybe.None` when empty).

## See also

- [`core.net.quic` overview](/docs/stdlib/net/quic/) — module map and conformance status.
- [QUIC frames](/docs/stdlib/net/quic/frames) — `ACK` frame wire layout and ack-eliciting predicates.
- [QUIC packets](/docs/stdlib/net/quic/packets) — packet-number truncation and recovery.
