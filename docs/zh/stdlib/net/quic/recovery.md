---
sidebar_position: 6
title: QUIC 恢复 (RFC 9002)
description: 丢包检测、RTT 估算、PTO 退避以及 NewReno / CUBIC / BBR 拥塞控制器。
locale: "zh"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "562b54aa64236d7d"
slug: "/zh/docs/stdlib/net/quic/recovery"
---

# QUIC 恢复 — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` 实现了 QUIC 的丢包检测与拥塞控制机制。它划分为三个关注点：

- **丢包检测** — 判断哪些已发送数据包已经丢失。
- **RTT 估算** — 平滑 RTT、方差以及最小 RTT。
- **拥塞控制** — 可用字节预算与发送节奏控制（pacing）。

模块结构与规范一一对应：

| 文件 | 规范 | 职责 |
|------|------|------|
| `recovery/pn_space.vr` | §2-§3 | 各编号空间的 `PnSpace` 状态、发送与 ACK 跟踪 |
| `recovery/rtt.vr` | §5.3 | 指数加权 RTT 估算器 |
| `recovery/loss_detection.vr` | §6 | PTO 定时器与丢包检测 |
| `recovery/cc/mod.vr` | §7 | `CongestionCtrl` 协议与窗口常量 |
| `recovery/cc/new_reno.vr` | §7 | RFC 9002 强制实现的算法 |
| `recovery/cc/cubic.vr` | RFC 9438 | 可选控制器 |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | 可选控制器 |

## 数据包编号空间 {#packet-number-space}

每个数据包编号空间（`PnSpaceKind.Initial`、`PnSpaceKind.Handshake`、`PnSpaceKind.Application`）都在 `PnSpace`（`core.net.quic.recovery.pn_space`）中独立执行编号分配与 ACK 跟踪：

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

`PnSpace.next_packet_number()` 分配严格递增的数据包编号，并检查 `pn_monotonic_ok()`（`next_pn > largest_acked_sent`）。V4 定理（[`v4_pn_monotonic_theorem`](#references)）验证了递增 `next_pn` 在每个编号空间内保持严格单调性。

当某个握手阶段完成（Initial → Handshake、Handshake → Application）时，`LossDetection.on_keys_discarded(kind)` 会调用 `PnSpace.discard()`——将 `discarded` 置为 `true`、清空 `sent_packets`、将 `ack_ranges` 重置为 `AckRanges.empty()` 并清除该空间的定时器状态——同时连接状态机丢弃对应的数据包保护密钥。

## RTT 估算器 (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:   UInt64,
    smoothed_us: UInt64,
    rttvar_us:   UInt64,
    min_rtt_us:  UInt64,
    has_sample:  Bool,
};
```

初始状态（`RttEstimator.new()`）：`smoothed_us = 333_000`（333 ms）且 `rttvar_us = 166_500`（166.5 ms）。首次调用 `on_rtt_sample(latest_us, ack_delay_us)` 会将 `smoothed_us` 设为 `latest_us`、`rttvar_us` 设为 `latest_us >> 1`、`min_rtt_us` 设为 `latest_us`。后续样本会更新 `min_rtt_us` 并应用标准 EWMA：

```
adjusted = if latest >= min_rtt + ack_delay then latest - ack_delay else latest
rttvar   = 3/4 * rttvar   + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

读取方法 `smoothed()`、`rttvar()`、`min_rtt()` 和 `latest()` 将微秒字段转换为 `Duration`；`has_first_sample()` 报告是否已记录过样本。参见 [`rtt_ewma_progression`](#references)。

## 丢包检测 (§6) {#loss-detection-6}

满足 `packet_number <= largest_acked` 的未确认数据包会通过两个信号被判定为丢失：

1. **数据包阈值：** `largest_acked - packet.packet_number >= K_PACKET_THRESHOLD`（`K_PACKET_THRESHOLD = 3`）。
2. **时间阈值：** 自 `packet.time_sent` 以来经过的时间不少于 `max((max(smoothed_rtt, latest_rtt) * K_TIME_THRESHOLD_NUM) / K_TIME_THRESHOLD_DEN, K_GRANULARITY_US)`，其中 `K_TIME_THRESHOLD_NUM = 9`、`K_TIME_THRESHOLD_DEN = 8`、`K_GRANULARITY_US = 1_000`（1 ms）。

当在预期 RTT 窗口内未收到 ACK 时，PTO（探测超时）会触发：

```
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

定时器到期时，`on_timer` 递增 `pto_count`（上限为 `MAX_PTO_BACKOFF = 8`），通过 `cc.on_pto(now)` 通知拥塞控制器，重新设置定时器，并返回 `Maybe.Some(kind)` 指示应当发送探测包（例如 `PING` 帧）的编号空间。任何新确认了触发 ACK 数据包的 ACK 都会将 `pto_count` 重置为 `0`。

API（外部调用方通过 `AckRanges.empty().insert_pn(...)` 构造 ACK 范围列表并将 `ranges.as_list()` 传给 `on_ack_received`；`SentPacketInfo` 的字段对 `core.net.quic.recovery.pn_space` 私有，`on_packet_sent` 由 `core.net.quic` 通过 `SentPacketInfo.from_sent_frames` 驱动）：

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

参见 [`loss_detection_surface`](#references) 与 [`loss_detection_pto`](#references)。

## 拥塞控制协议 {#congestion-control-protocol}

三种实现均满足 `core.net.quic.recovery.cc` 中的 `CongestionCtrl` 协议：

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

`core.net.quic.connection_sm` 默认实例化 `NewReno`。`NewReno.new()`、`Cubic.new()` 与 `Bbr.new()` 均实现了 `CongestionCtrl`，可直接作为 `&mut dyn CongestionCtrl` 传入 `LossDetection` 和 `AssemblyBudget.from_caps`。

### NewReno (§7) {#newreno-7}

`core.net.quic.recovery.cc` 中的常量：

```
MAX_DATAGRAM_SIZE         = 1200
INITIAL_WINDOW_BYTES      = 10 * MAX_DATAGRAM_SIZE = 12000
MIN_WINDOW_BYTES          = 2 * MAX_DATAGRAM_SIZE  = 2400
LOSS_REDUCTION_FACTOR_NUM = 1
LOSS_REDUCTION_FACTOR_DEN = 2
```

状态：**慢启动（slow start）**阶段在 `cwnd < ssthresh` 时每次收到 ACK 增长 `cwnd += acked_bytes`。发生丢包时将 `cwnd` 减半（下限为 `MIN_WINDOW_BYTES`），置 `ssthresh = cwnd`，并进入**恢复（recovery）**状态（忽略重复的丢包缩减，直到外层恢复循环调用 `exit_recovery_if_appropriate(acked_time_sent)`）。退出恢复后，**拥塞避免（congestion avoidance）**阶段每次收到 ACK 使 `cwnd` 增加 `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)`。`on_pto` 不会修改 `cwnd`；持续拥塞通过 `on_packets_lost` 处理。

`NewReno.window_min_ok()` 检查 `cwnd >= MIN_WINDOW_BYTES`。V5 定理（[`v5_newreno_window_theorem`](#references)）验证了 `cwnd >= MIN_WINDOW_BYTES` 在构造和减半操作中始终成立。追踪 KAT（[`new_reno_state_machine`](#references)、[`rfc9002_newreno_traces`](#references)）演练了 RFC 9002 附录 A 的场景。

### CUBIC (RFC 9438) {#cubic-rfc-9438}

`Cubic`（`core.net.quic.recovery.cc.cubic`）使用 `CUBIC_C = 0.4`、`CUBIC_BETA = 0.7` 以及快速收敛系数 `CUBIC_FAST_CONV_FACTOR = 0.85` 实现三次增长函数：`W_cubic(t) = C*(t-K)^3 + W_max`，其中 `K = cbrt(W_max * (1 - β) / C)`。参见 [`cubic_surface`](#references)、[`cubic_typecheck`](#references) 与 [`rfc9438_cubic_traces`](#references)。

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

`Bbr`（`core.net.quic.recovery.cc.bbr`）实现了 `Startup` / `Drain` / `ProbeBw(ProbeBwPhase)` / `ProbeRtt` 状态机，由窗口化交付速率（`BandwidthFilter`）与最小 RTT（`RttFilter`）估算驱动，并结合按 RTT 周期统计的丢包率（`LOSS_THRESH_NUM / LOSS_THRESH_DEN = 2%`）限制 `inflight_hi`。参见 [`bbr_state_machine`](#references)、[`bbr_surface`](#references) 与 [`bbr_typecheck`](#references)。

`Bbr.phase()` 返回拥有的 `BbrPhase` 快照；`estimated_bandwidth()` 与 `estimated_min_rtt()` 公开当前滤波值。在 `ProbeBw` 期间，8 步增益周期依次经过六个 `Cruise(0..=5)` 位置、一个 `Up` 位置和一个 `Down` 位置。当带宽探测进入 `ProbeRtt` 时，控制器至少保持该阶段 200 毫秒（`PROBE_RTT_DURATION`）。达到或超过该时长后的确认会将其切换回 `ProbeBw(ProbeBwPhase.Cruise(0))`。

位于 `core.net.quic.path_mtu` 的独立类型 `PmtuTracker` 实现了 RFC 8899 DPLPMTUD（`BASE_PLPMTU = 1200`、`MAX_PROBES = 3`、`RAISE_TIMER_SECS = 600`）。它在前两次探测丢包期间保持提议的数据报大小，并在第三次丢包时转换到 `PmtuState.ErrorDown`；在达到该限制前确认探测包会提升已确认的 `plpmtu()`。`PmtuTracker` 是一个独立状态机，目前尚未直接接入连接发送循环。

## 发送节奏器 (§7.7) {#pacer-7-7}

`core.net.quic.pacer`（由 `core.net.quic` 重新导出）提供基于令牌桶的速率限制器，将“cwnd 允许发送”与“立即发送”解耦，以避免突发流量在瓶颈处引发排队。

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // burst ceiling and initial tokens
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

方法（注意参数顺序——字节数在前，`Instant` 在后；`check` 不消耗令牌，`on_packet_sent` 扣减令牌）：

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer       // starts full, rate 0 (unbounded)
Pacer.with_mss(mss_bytes: UInt64) -> Pacer       // capacity = 2 * mss_bytes
pacer.set_rate(rate_bps: UInt64)
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
pacer.on_packet_sent(bytes_sent: UInt64, now: Instant)
pacer.tokens() -> UInt64
pacer.rate_bps() -> UInt64
```

参见 [`pacer_surface`](#references) 与 [`pacer_refill_progression`](#references)。

## ACK 范围 (§19.3.1) {#ack-ranges-19-3-1}

`core.net.quic.ack_ranges` 提供 `AckRanges`。`AckRanges.empty()` 创建一个空的数据包编号集合。消费型操作 `insert_pn(pn)` 保持各范围按降序排列并合并相邻区间。插入重复编号保持集合不变。例如，依次插入 9、5、6、4 和 5 会得到闭区间 `[9, 9]` 和 `[4, 6]`。

`contains(pn)` 检测成员归属，`largest()` 返回 `Maybe<UInt64>`，`is_valid()` 检查端点顺序、严格降序的区间顺序以及相邻区间之间至少为 2 的间隙。`PnSpace.build_ack_frame(delay)` 获取已接收区间的快照用于发送；空集合会返回 `Maybe.None`。
[RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

## 参考 {#references}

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
