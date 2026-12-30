---
sidebar_position: 6
title: "QUIC 복구 (RFC 9002)"
description: "손실 탐지, RTT 추정, PTO 백오프, NewReno/CUBIC/BBR 혼잡 제어기, 토큰 버킷 페이싱, ACK 범위 및 DPLPMTUD."
status: partial
status_detail: "손실 탐지, PN 공간 추적, RTT 추정, ACK 범위, NewReno/CUBIC/BBR 혼잡 제어기, 페이싱 및 PmtuTracker는 core-tests/net/quic/{ack_ranges, recovery, recovery/rtt, recovery/cc/new_reno, pacer, path_mtu} 전반에서 부분적인 인터프리터 적합성 커버리지를 갖추고 있습니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "4a02fd84d261d4de"
slug: "/ko/docs/stdlib/net/quic/recovery"
---

# QUIC 복구 — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery`는 QUIC 손실 탐지, RTT 추정, PTO 스케줄링 및 플러그형
혼잡 제어를 구현하며, `core.net.quic.pacer`(RFC 9002 §7.7),
`core.net.quic.ack_ranges` 및 `core.net.quic.path_mtu`(RFC 8899 DPLPMTUD)가
이를 보완합니다.

| 하위 모듈 | 명세 | 역할 |
| --- | --- | --- |
| `core.net.quic.recovery.pn_space` | RFC 9002 §2–§3 | 공간별 `PnSpace` 송신/ACK 추적 및 단조 PN 할당 |
| `core.net.quic.recovery.rtt` | RFC 9002 §5.3 | 지수 가중 `RttEstimator` |
| `core.net.quic.recovery.loss_detection` | RFC 9002 §6 | `LossDetection` 임계치 및 PTO 타이머 |
| `core.net.quic.recovery.cc` | RFC 9002 §7 | `CongestionCtrl` 프로토콜 및 윈도우 상수 |
| `core.net.quic.recovery.cc.new_reno` | RFC 9002 §7 | `NewReno` 참조 제어기 |
| `core.net.quic.recovery.cc.cubic` | RFC 9438 | `Cubic` 혼잡 제어기 |
| `core.net.quic.recovery.cc.bbr` | draft-ietf-ccwg-bbr | `Bbr` 혼잡 제어기 |
| `core.net.quic.pacer` | RFC 9002 §7.7 | 토큰 버킷 `Pacer` |
| `core.net.quic.path_mtu` | RFC 8899 | 독립형 `PmtuTracker` DPLPMTUD 상태 머신 |

## 빠른 시작 {#quick-start}

RFC 9002 `RttEstimator`에 RTT 표본을 입력하고 평활화 RTT(smoothed RTT) 및 최소 RTT를 확인합니다:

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

## 패킷 번호 공간 (`pn_space`) {#packet-number-spaces-pnspace}

각 암호화 공간(`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`, `PnSpaceKind.Application`)은
송신된 패킷, 수신된 ACK 범위, ECN 카운터 및 단조 증가 패킷 번호를 독립적으로
추적합니다:

```verum
public type PnSpaceKind is Initial | Handshake | Application;

// 모든 필드는 비공개(private)이며 `PnSpace` 메서드를 통해 접근합니다.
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

`PnSpace.next_packet_number()`는 엄격히 증가하는 패킷 번호를 할당합니다
(`pn_monotonic_ok()`는 `next_pn > largest_acked_sent`를 검증합니다). Initial
또는 Handshake 키가 폐기되면 `LossDetection.on_keys_discarded(kind)`가
`PnSpace.discard()`를 호출하여 `sent_packets`를 비우고, `ack_ranges`를 초기화하며,
해당 공간의 복구 타이머를 해제합니다.

## RTT 추정기 (§5.3) {#rtt-estimator-5-3}

`RttEstimator.new()`는 `smoothed_us = 333_000`(333 ms)과
`rttvar_us = 166_500`(166.5 ms)으로 초기화합니다. 첫 번째
`on_rtt_sample(latest_us, ack_delay_us)` 호출은 `smoothed_us = latest_us`,
`rttvar_us = latest_us >> 1` 및 `min_rtt_us = latest_us`를 설정합니다. 후속
표본은 `min_rtt_us`를 갱신하고 RFC 9002 §5.3 EWMA를 적용합니다:

```text
adjusted = if latest >= min_rtt + ack_delay { latest - ack_delay } else { latest }
rttvar   = (3 * rttvar + |smoothed - adjusted|) / 4
smoothed = (7 * smoothed + adjusted) / 8
```

접근자 `smoothed()`, `rttvar()`, `min_rtt()` 및 `latest()`는 `Duration`을
반환하며, `has_first_sample()`은 표본이 기록되었는지 여부를 보고합니다.

## 손실 탐지 및 PTO (§6) {#loss-detection-and-pto-6}

`packet_number <= largest_acked`인 미확인(unacknowledged) 패킷은 다음 두
임계치 중 하나가 성립할 때 손실된 것으로 선언됩니다:

1. **패킷 임계치**: `largest_acked - packet.packet_number >= K_PACKET_THRESHOLD` (`3`).
2. **시간 임계치**: `time_sent` 이후 경과 시간이 최소 `max((max(smoothed_rtt, latest_rtt) * 9) / 8, K_GRANULARITY_US)` 이상 (`K_GRANULARITY_US = 1_000` µs).

프로브 타임아웃(PTO, Probe Timeout):

```text
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

타이머 만료 시 `on_timer`는 `pto_count`를 증가시키고(`MAX_PTO_BACKOFF = 8`로
상한 제한), `cc.on_pto(now)`를 호출하며, 타이머를 다시 설정한 뒤 프로브 패킷을
방출할 `Maybe.Some(space)`를 반환합니다. ACK 유발(ack-eliciting) 패킷이 새로
확인되면 `pto_count`는 `0`으로 초기화됩니다.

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
        // 지정된 패킷 번호 공간에서 프로브 패킷을 방출합니다.
    }
}
```

## 혼잡 제어 (`CongestionCtrl`) {#congestion-control-congestionctrl}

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

`NewReno.new()`, `Cubic.new()` 및 `Bbr.new()`는 모두 `CongestionCtrl`을 구현합니다.
`LossDetection` 메서드에는 `&mut dyn CongestionCtrl`로 전달하고,
`AssemblyBudget.from_caps`에는 공유 `&dyn CongestionCtrl`로 전달하십시오.

### `NewReno` (§7) {#newreno-7}

`core.net.quic.recovery.cc`의 상수: `MAX_DATAGRAM_SIZE = 1200`,
`INITIAL_WINDOW_BYTES = 12000` (`10 * MAX_DATAGRAM_SIZE`),
`MIN_WINDOW_BYTES = 2400` (`2 * MAX_DATAGRAM_SIZE`), 그리고 손실 반감 계수 `1/2`.
느린 시작(slow start)은 `cwnd < ssthresh`인 동안 `acked_bytes`를 더하고, 손실이
발생하면 `cwnd`를 하한 `MIN_WINDOW_BYTES`까지 반감한 뒤 `ssthresh = cwnd`로
설정하고 `exit_recovery_if_appropriate(acked_time_sent)`가 복구를 종료할 때까지
복구 상태에 머뭅니다. 혼잡 회피는 `cwnd`를 `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)`만큼
증가시킵니다. `NewReno.window_min_ok()`는 RFC 9002 §7.2 하한 불변식을 검사합니다.

### `Cubic` (RFC 9438) 및 `Bbr` {#cubic-rfc-9438-and-bbr}

- **`Cubic`**은 `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` 및 `CUBIC_FAST_CONV_FACTOR = 0.85`로 RFC 9438 3차 증가(cubic growth)를 구현합니다.
- **`Bbr`**은 윈도우 기반 `BandwidthFilter`, `RttFilter` 및 2% RTT 에포크 손실 집계를 사용하여 `Startup`, `Drain`, `ProbeBw(ProbeBwPhase)`(8단계 주기: 여섯 번의 `Cruise(0..=5)`, 한 번의 `Up`, 한 번의 `Down`) 및 `ProbeRtt`(최소 `PROBE_RTT_DURATION = 200` ms 유지)를 구현합니다. `phase()`, `estimated_bandwidth()` 및 `estimated_min_rtt()`로 상태를 조회합니다.

## 페이싱 (`core.net.quic.pacer`) 및 DPLPMTUD (`core.net.quic.path_mtu`) {#pacing-core-net-quic-pacer-and-dplpmtud-core-net-quic-pathmtu}

`Pacer`는 혼잡 윈도우 적격성을 버스트 패킷 전송과 분리합니다:

```verum
// 모든 필드는 비공개(private)이며 `Pacer` 메서드를 통해 접근합니다.
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

- `Pacer.new(capacity_bytes)` 또는 `Pacer.with_mss(mss_bytes)`(`capacity = 2 * mss_bytes`)로 생성하고, `set_rate(rate_bps)`(`0` = 무제한)로 속도를 설정하며, 토큰을 소비하지 않고 `check(bytes_requested, now)`로 준비 여부를 검사하고, `on_packet_sent(bytes_sent, now)`로 전송된 바이트를 차감합니다.
- `PmtuTracker`(`core.net.quic.path_mtu`)는 RFC 8899 DPLPMTUD를 구현합니다(`BASE_PLPMTU = 1200`, `ETHERNET_PLPMTU = 1452`, `JUMBO_PLPMTU = 9000`, `MAX_PLPMTU = 65527`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`). 두 번의 프로브 손실까지는 제안된 크기를 유지하고 세 번째 연속 손실 시 `PmtuState.ErrorDown`으로 전이하며, `on_probe_acked`가 성공하면 `plpmtu()`를 상향합니다. `PmtuTracker`는 현재 연결 송신 펌프에 직접 연결되지 않은 독립형 상태 머신입니다.

## `AckRanges` (§19.3.1) {#ackranges-19-3-1}

`core.net.quic.ack_ranges.AckRanges`는 간격 ≥ 2인 엄격한 내림차순 병합 폐구간으로
수신된 패킷 번호를 추적합니다. `AckRanges.empty().insert_pn(pn)`은 인접 번호를
삽입 및 병합하며(중복은 멱등), `contains(pn)`, `largest() -> Maybe<UInt64>` 및
`is_valid() -> Bool`로 집합을 검사하고, `PnSpace.build_ack_frame(delay)`로 와이어
프레임을 생성합니다(비어 있으면 `Maybe.None` 반환).

## 참고 항목 {#see-also}

- [`core.net.quic` 개요](/ko/docs/stdlib/net/quic/) — 모듈 지도 및 적합성 상태.
- [QUIC 프레임](/ko/docs/stdlib/net/quic/frames) — `ACK` 프레임 와이어 레이아웃 및 ACK 유발 술어.
- [QUIC 패킷](/ko/docs/stdlib/net/quic/packets) — 패킷 번호 축약 및 복구.
