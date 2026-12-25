---
sidebar_position: 6
title: "QUIC 복구 (RFC 9002)"
description: "손실 탐지, RTT 추정, PTO 백오프 및 NewReno / CUBIC / BBR 혼잡 제어기."
locale: "ko"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "562b54aa64236d7d"
slug: "/ko/docs/stdlib/net/quic/recovery"
---

# QUIC 복구 — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery`는 QUIC의 손실 탐지 및 혼잡 제어 규칙을 구현합니다. 이 모듈은 다음 세 가지 관심사로 나뉩니다:

- **손실 탐지** — 송신된 패킷 중 어떤 패킷이 손실되었는지 판단합니다.
- **RTT 추정** — 평활화된 RTT + 분산 + 최소 RTT를 계산합니다.
- **혼잡 제어** — 사용 가능한 바이트 예산과 페이싱(pacing)을 관리합니다.

모듈 구조는 명세를 그대로 반영합니다:

| 파일 | 명세 | 역할 |
|------|------|------|
| `recovery/pn_space.vr` | §2-§3 | 공간별 `PnSpace` 상태, 송신/ACK 추적 |
| `recovery/rtt.vr` | §5.3 | 지수 가중 RTT 추정기 |
| `recovery/loss_detection.vr` | §6 | PTO 타이머 + 손실 패킷 탐지 |
| `recovery/cc/mod.vr` | §7 | `CongestionCtrl` 프로토콜 + 윈도우 상수 |
| `recovery/cc/new_reno.vr` | §7 | RFC 9002 필수 알고리즘 |
| `recovery/cc/cubic.vr` | RFC 9438 | 선택적 제어기 |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | 선택적 제어기 |

## 패킷 번호 공간 {#packet-number-space}

각 PN 공간(`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`,
`PnSpaceKind.Application`)은 `PnSpace`(`core.net.quic.recovery.pn_space`)에서
독립적인 패킷 번호 및 ACK 추적을 실행합니다:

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

`PnSpace.next_packet_number()`는 순증가하는 패킷 번호를 할당하고
`pn_monotonic_ok()`(`next_pn > largest_acked_sent`)를 검사합니다. V4
정리([`v4_pn_monotonic_theorem`](#references))는 `next_pn`을 증가시키는 연산이
공간별로 순단조 증가성(strict monotonicity)을 보존함을 검증합니다.

핸드셰이크 단계가 완료되면(Initial → Handshake, Handshake → Application)
`LossDetection.on_keys_discarded(kind)`가 `PnSpace.discard()`를 호출하여
`discarded = true`를 설정하고 `sent_packets`를 비우며 `ack_ranges`를
`AckRanges.empty()`로 초기화하고 해당 공간의 타이머 상태를 지웁니다. 동시에 연결
상태 머신은 해당하는 패킷 보호 키를 폐기합니다.

## RTT 추정기 (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:   UInt64,
    smoothed_us: UInt64,
    rttvar_us:   UInt64,
    min_rtt_us:  UInt64,
    has_sample:  Bool,
};
```

초기 상태(`RttEstimator.new()`)는 `smoothed_us = 333_000`(333 ms) 및
`rttvar_us = 166_500`(166.5 ms)입니다. 첫 번째 `on_rtt_sample(latest_us,
ack_delay_us)` 호출은 `smoothed_us = latest_us`, `rttvar_us = latest_us >>
1`, `min_rtt_us = latest_us`로 설정합니다. 이후 샘플은 `min_rtt_us`를
갱신하고 표준 EWMA를 적용합니다:

```
adjusted = if latest >= min_rtt + ack_delay then latest - ack_delay else latest
rttvar   = 3/4 * rttvar   + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

게터 `smoothed()`, `rttvar()`, `min_rtt()`, `latest()`는 마이크로초 필드를
`Duration`으로 변환하며, `has_first_sample()`은 샘플이 기록되었는지 여부를
반환합니다. [`rtt_ewma_progression`](#references)을 참고하십시오.

## 손실 탐지 (§6) {#loss-detection-6}

`packet_number <= largest_acked`인 미확인(unacknowledged) 패킷은 다음 두 가지
신호 중 하나에 의해 손실로 표시됩니다:

1. **패킷 임계값:** `largest_acked - packet.packet_number >=
   K_PACKET_THRESHOLD`(`K_PACKET_THRESHOLD = 3`).
2. **시간 임계값:** `packet.time_sent` 이후 경과 시간이 최소
   `max((max(smoothed_rtt, latest_rtt) * K_TIME_THRESHOLD_NUM) /
   K_TIME_THRESHOLD_DEN, K_GRANULARITY_US)` 이상일 때입니다. 여기서
   `K_TIME_THRESHOLD_NUM = 9`, `K_TIME_THRESHOLD_DEN = 8`,
   `K_GRANULARITY_US = 1_000`(1 ms)입니다.

PTO(Probe Timeout)는 예상 RTT 윈도우 내에 ACK가 도착하지 않을 때 발생합니다:

```
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

타이머가 만료되면 `on_timer`는 `pto_count`를 증가시키고(`MAX_PTO_BACKOFF = 8`을
상한으로 함), `cc.on_pto(now)`를 통해 혼잡 제어기에 알리며, 타이머를 다시
설정하고 프로브 패킷(예: `PING` 프레임)을 송신해야 하는 공간에 대해
`Maybe.Some(kind)`를 반환합니다. ACK 유발(ack-eliciting) 패킷을 새로 확인하는
ACK가 수신되면 `pto_count = 0`으로 재설정됩니다.

API(외부 호출자는 `AckRanges.empty().insert_pn(...)`으로 ACK 범위 목록을
생성하여 `ranges.as_list()`를 `on_ack_received`에 전달하며, `SentPacketInfo`
필드는 `core.net.quic.recovery.pn_space` 비공개이고 `on_packet_sent`는
`SentPacketInfo.from_sent_frames`를 통해 `core.net.quic`가 구동합니다):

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
    // `space`에서 프로브 패킷 송신
}
```

[`loss_detection_surface`](#references) 및
[`loss_detection_pto`](#references)를 참고하십시오.

## 혼잡 제어 프로토콜 {#congestion-control-protocol}

세 가지 구현 모두 `core.net.quic.recovery.cc`의 `CongestionCtrl` 프로토콜을
충족합니다:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32,
                       rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;          // 사용 가능한 바이트 예산
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;     // bytes/sec; 0 = 무제한
};
```

`core.net.quic.connection_sm`은 기본적으로 `NewReno`를 인스턴스화합니다.
`NewReno.new()`, `Cubic.new()`, `Bbr.new()`는 모두 `CongestionCtrl`을 구현하며
`LossDetection`과 `AssemblyBudget.from_caps`에 `&mut dyn CongestionCtrl`로
직접 전달할 수 있습니다.

### NewReno (§7) {#newreno-7}

`core.net.quic.recovery.cc`의 상수:

```
MAX_DATAGRAM_SIZE         = 1200
INITIAL_WINDOW_BYTES      = 10 * MAX_DATAGRAM_SIZE = 12000
MIN_WINDOW_BYTES          = 2 * MAX_DATAGRAM_SIZE  = 2400
LOSS_REDUCTION_FACTOR_NUM = 1
LOSS_REDUCTION_FACTOR_DEN = 2
```

상태: **느린 시작(slow start)**은 `cwnd < ssthresh`인 동안 ACK마다
`cwnd += acked_bytes`만큼 증가합니다. 패킷 손실이 발생하면 `cwnd`를
`MIN_WINDOW_BYTES` 하한까지 절반으로 줄이고 `ssthresh = cwnd`로 설정한 뒤
**복구(recovery)** 상태로 진입합니다(외부 복구 루프가
`exit_recovery_if_appropriate(acked_time_sent)`를 호출할 때까지 반복적인 손실
감소는 무시합니다). 복구에서 벗어나면 **혼잡 회피(congestion avoidance)**는
ACK마다 `cwnd`를 `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)`만큼
증가시킵니다. `on_pto`는 `cwnd`를 변경하지 않으며, 지속적 혼잡(persistent
congestion)은 `on_packets_lost`를 통해 처리됩니다.

`NewReno.window_min_ok()`는 `cwnd >= MIN_WINDOW_BYTES`를 검사합니다. V5
정리([`v5_newreno_window_theorem`](#references))는 생성과 절반 감소 연산 전반에서
`cwnd >= MIN_WINDOW_BYTES`가 유지됨을 검증합니다. 트레이서
KAT([`new_reno_state_machine`](#references),
[`rfc9002_newreno_traces`](#references))는 RFC 9002 부록 A 시나리오를
실행합니다.

### CUBIC (RFC 9438) {#cubic-rfc-9438}

`Cubic`(`core.net.quic.recovery.cc.cubic`)은 `CUBIC_C = 0.4`, `CUBIC_BETA =
0.7`, 빠른 수렴 계수 `CUBIC_FAST_CONV_FACTOR = 0.85`를 사용하여 3차 증가
함수를 구현합니다: `W_cubic(t) = C*(t-K)^3 + W_max`, 여기서
`K = cbrt(W_max * (1 - β) / C)`입니다. [`cubic_surface`](#references),
[`cubic_typecheck`](#references) 및 [`rfc9438_cubic_traces`](#references)를
참고하십시오.

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

`Bbr`(`core.net.quic.recovery.cc.bbr`)은 윈도우 기반 전송률(`BandwidthFilter`)
및 최소 RTT(`RttFilter`) 추정치와 함께 `inflight_hi`의 상한을 제한하는
RTT 에포크 손실 계산(`LOSS_THRESH_NUM / LOSS_THRESH_DEN = 2%`)으로 구동되는
`Startup` / `Drain` / `ProbeBw(ProbeBwPhase)` / `ProbeRtt` 상태 머신을
구현합니다. [`bbr_state_machine`](#references), [`bbr_surface`](#references) 및
[`bbr_typecheck`](#references)를 참고하십시오.

`Bbr.phase()`는 소유된 `BbrPhase` 스냅샷을 반환하며, `estimated_bandwidth()`와
`estimated_min_rtt()`는 현재 필터 값을 노출합니다. `ProbeBw` 동안 8단계 이득
주기는 6개의 `Cruise(0..=5)` 위치, 1개의 `Up` 위치, 1개의 `Down` 위치를
순회합니다. 대역폭 탐색이 `ProbeRtt`로 진입하면 제어기는 최소
200밀리초(`PROBE_RTT_DURATION`) 동안 해당 단계를 유지합니다. 이 간격이 지난
시점 이후에 확인 응답(acknowledgement)을 받으면 `ProbeBw(ProbeBwPhase.Cruise(0))`로
복귀합니다.

`core.net.quic.path_mtu`의 별도 `PmtuTracker`는 RFC 8899 DPLPMTUD(`BASE_PLPMTU
= 1200`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`)를 구현합니다. 이는 두 번의
프로브 손실 동안 제안된 데이터그램 크기를 유지하다가 세 번째 손실 시
`PmtuState.ErrorDown`으로 전이합니다. 해당 제한 전에 프로브가 확인 응답되면
확정된 `plpmtu()`를 높입니다. `PmtuTracker`는 독립적인 상태 머신이며 아직 연결
송신 펌프에 직접 연결되어 있지 않습니다.

## 페이서 (§7.7) {#pacer-7-7}

`core.net.quic.pacer`(`core.net.quic`에서 재내보냄)는 병목 지점에서의 버스트성
큐잉을 방지하기 위해 "cwnd가 허용함"과 "지금 즉시 송신함"을 분리하는 토큰 버킷
속도 제한기를 제공합니다.

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // 버스트 상한 및 초기 토큰 수
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

메서드(인자 순서에 유의하십시오 — 바이트가 먼저이고 그다음 `Instant`입니다.
`check`는 토큰을 소비하지 않으며 `on_packet_sent`가 토큰을 차감합니다):

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer       // 가득 찬 상태로 시작, 속도 0(무제한)
Pacer.with_mss(mss_bytes: UInt64) -> Pacer       // capacity = 2 * mss_bytes
pacer.set_rate(rate_bps: UInt64)
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
pacer.on_packet_sent(bytes_sent: UInt64, now: Instant)
pacer.tokens() -> UInt64
pacer.rate_bps() -> UInt64
```

[`pacer_surface`](#references) 및
[`pacer_refill_progression`](#references)를 참고하십시오.

## ACK 범위 (§19.3.1) {#ack-ranges-19-3-1}

`core.net.quic.ack_ranges`는 `AckRanges`를 제공합니다. `AckRanges.empty()`는
빈 패킷 번호 집합을 생성합니다. 소비형 연산 `insert_pn(pn)`은 범위를 내림차순으로
유지하고 인접한 항목을 병합합니다. 중복 값을 삽입해도 집합은 보존됩니다. 예를
들어 9, 5, 6, 4, 5를 순서대로 삽입하면 닫힌 구간 `[9, 9]`와 `[4, 6]`이
생성됩니다.

`contains(pn)`는 멤버십을 검사하고, `largest()`는 `Maybe<UInt64>`를 반환하며,
`is_valid()`는 끝점 순서, 엄격한 내림차순 구간 순서 및 인접 구간 사이 최소 2
이상의 간격을 검사합니다. `PnSpace.build_ack_frame(delay)`는 전송을 위해 수신된
구간의 스냅샷을 생성하며, 빈 집합은 `Maybe.None`을 반환합니다.
[RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

## 참고 자료 {#references}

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
