---
sidebar_position: 6
title: QUIC 恢复 (RFC 9002)
description: 丢包检测、RTT 估算、PTO 退避以及 NewReno / CUBIC / BBR 拥塞控制器。
locale: "zh"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "46a141128593e827"
slug: "/zh/docs/stdlib/net/quic/recovery"
---

# QUIC 恢复 — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` 实现了 QUIC 的丢包检测与拥塞控制规程。它拆分为三个关注点：

- **丢包检测** — 判定哪些已发送的数据包已丢失。
- **RTT 估算** — 平滑 RTT + 方差 + 最小 RTT。
- **拥塞控制** — 可用字节预算与起搏发送（pacing）。

模块结构与规范对应：

| 文件 | 规范 | 职责 |
|------|------|------|
| `recovery/pn_space.vr` | §2-§3 | 逐空间 PN 状态、可用集合 |
| `recovery/rtt.vr` | §5.3 | 指数加权 RTT 估算器 |
| `recovery/loss_detection.vr` | §6 | PTO 定时器 + 丢包检测 |
| `recovery/cc/mod.vr` | §7 | `CongestionCtrl` 协议 |
| `recovery/cc/new_reno.vr` | §7 | RFC 9002 强制算法 |
| `recovery/cc/cubic.vr` | RFC 9438 | 可选控制器 |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | 可选控制器 |

## 包编号空间 {#packet-number-space}

每个 PN 空间（Initial、Handshake、Application）运行独立的丢包检测与拥塞控制状态：

```verum
public type PnSpaceState is {
    largest_acked: Maybe<UInt64>,
    sent_packets:  Map<UInt64, SentPacketInfo>,
    ack_ranges:    AckRanges,
    next_pn:       UInt64,
    keys:          Maybe<AeadKeys>,
    discarded:     Bool,
};
```

V4 定理 ([`v4_pn_monotonic_theorem`](#references)) 证明了 `next_pn > largest_acked`，且按空间严格每次递增 1。

当一个阶段结束时（收到 ServerHello 时 Initial → Handshake，完成 Finished / HANDSHAKE_DONE 时 Handshake → Application），旧空间会被*丢弃*：其密钥会被清零，未确认数据包映射会被销毁，此后带有其 PN 的数据包都会被静默忽略。

## RTT 估算器 (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:     UInt64,
    smoothed_us:   UInt64,
    rttvar_us:     UInt64,
    min_rtt_us:    UInt64,
    has_sample:    Bool,
};
```

初始状态 (`kInitialRtt`)：smoothed = 333 ms，rttvar = 166 ms。第一个样本会直接覆盖两者。后续样本应用标准 EWMA：

```
rttvar  = 3/4 * rttvar  + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

其中 `adjusted = max(min_rtt, latest - ack_delay)`。参见 [`rtt_ewma_progression`](#references)。

## 丢包检测 (§6) {#loss-detection-6}

两个信号会将数据包标记为丢失：

1. **包数阈值：** 某个编号更大的数据包（PN ≥ `pkt.pn + kPacketThreshold`）已被确认（默认 `kPacketThreshold = 3`）。
2. **时间阈值：** `now - pkt.time_sent > max(kTimeThreshold * max(smoothed_rtt, latest_rtt), kGranularity)`，其中 `kTimeThreshold = 9/8`。

当预期 RTT 窗口内未收到任何 ACK 时，PTO（探测超时）触发：

```
pto_timeout = smoothed_rtt + max(4 * rttvar, kGranularity) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

触发时，发送端发出一个或两个探测包（至少包含一个 `PING` 帧以诱发 ACK），递增 `pto_count`，并重新布防定时器。收到任意 ACK 时，`pto_count = 0`。

API：

```verum
mount core.net.quic.recovery.loss_detection.{LossDetection};
mount core.net.quic.recovery.pn_space.{SentPacketInfo};

let mut ld = LossDetection.new();
ld.on_packet_sent(PnSpace.Application, pn, SentPacketInfo { ... });
let processed = ld.on_ack_received(PnSpace.Application, &ack_frame)?;
if let Some(probe) = ld.on_timer(now) {
    // 发送探测包
}
```

参见 [`loss_detection_surface`](#references) 与 [`loss_detection_pto`](#references)。

## 拥塞控制协议 {#congestion-control-protocol}

三种实现均满足同一通用接口：

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32,
                       rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;          // 可用字节预算
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;     // 字节/秒
    fn bytes_in_flight(&self) -> UInt32;
};
```

通过 `QuicConfig.with_new_reno()` / `with_cubic()` / `with_bbr()` 进行选择；NewReno 为默认值。

### NewReno (§7) {#newreno-7}

常量：

```
MAX_DATAGRAM_SIZE   = 1200
kInitialWindow      = 10 * MAX_DATAGRAM_SIZE = 12000
kMinimumWindow      = 2 * MAX_DATAGRAM_SIZE = 2400
kLossReductionFactor = 0.5
```

状态：**慢启动（slow start）** 在每次收到 ACK 时按 `cwnd += acked_bytes` 增长，直到第一次发生丢包或 PTO，随后切换为**拥塞避免（congestion avoidance）**，按 `cwnd += acked_bytes * max_datagram_size / cwnd` 增长。在任何状态下发生丢包都会将 `cwnd` 减半，且下限为 `kMinimumWindow`。

V5 定理 ([`v5_newreno_window_theorem`](#references)) 证明了 `cwnd ≥ kMinimumWindow` 在每一次状态转换中均成立。追踪 KAT（[`new_reno_state_machine`](#references)、[`rfc9002_newreno_traces`](#references)）逐字节重放 RFC 9002 附录 A 场景。

### CUBIC (RFC 9438) {#cubic-rfc-9438}

β = 0.7 的三次方增长函数。`W_cubic(t) = C*(t-K)^3 + W_max`，其中 `K = cbrt(W_max * (1-β) / C)` 且 `C = 0.4`。参见 [`cubic_surface`](#references)、[`cubic_typecheck`](#references)、[`rfc9438_cubic_traces`](#references)。

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

由交付速率测量驱动的 Probe-BW / Probe-RTT / Startup 状态机。参见 [`bbr_state_machine`](#references)、[`bbr_surface`](#references)、[`bbr_typecheck`](#references)。

`Bbr.phase()` 返回一个拥有所有权的快照。在 `ProbeBw` 期间，增益周期会访问六个巡航位置（cruise）、一个上升位置（up）和一个下降位置（down）。当带宽探测进入 `ProbeRtt` 时，控制器会将该阶段保持至少 200 毫秒。在该时间间隔到达或之后收到的确认会使其返回第一个巡航位置。

独立的 `PmtuTracker` 在两次丢包内保留提议的数据报大小。第三次丢包会结束搜索。在该上限之前收到未决探测包的确认，则会提升已确认的路径 MTU。

## 起搏器 (§7.7) {#pacer-7-7}

令牌桶速率限制器将“cwnd 允许发送”与“立即发送”解耦，防止突发流量在瓶颈处造成排队。

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // 突发上限，同时也是初始令牌数
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

接口与参数**顺序**——字节数在前，时刻在后。没有 `next_send`：

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer      // 初始满桶，速率为 0
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
```

参见 [`pacer_surface`](#references) 与 [`pacer_refill_progression`](#references)。

## ACK 范围 (§19.3.1) {#ack-ranges-19-3-1}

`AckRanges.empty()` 创建一个空的包编号集合。消耗型操作 `insert_pn(pn)` 按降序维护范围，并合并相邻条目。插入重复项会保持集合不变。例如，依次插入 9、5、6、4 和 5 会生成闭区间 [9, 9] 和 [4, 6]。

`contains(pn)` 测试成员关系。`is_valid()` 检查端点顺序、区间的降序排列以及相邻区间之间的间隔。`PnSpace.build_ack_frame(delay)` 获取已接收区间的快照以供传输。空集合会产出 `Maybe.None`。[RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

## 参考资料 {#references}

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
