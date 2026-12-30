---
sidebar_position: 6
title: "QUIC 恢复（RFC 9002）"
description: "丢包检测、RTT 估算、PTO 退避、NewReno / CUBIC / BBR 拥塞控制器、令牌桶速率控制（pacing）、ACK 范围以及 DPLPMTUD。"
status: partial
status_detail: "丢包检测、PN 空间追踪、RTT 估算、ACK 范围、NewReno/CUBIC/BBR 拥塞控制器、速率控制与 PmtuTracker 在 core-tests/net/quic/{ack_ranges, recovery, recovery/rtt, recovery/cc/new_reno, pacer, path_mtu} 中具备部分解释器一致性覆盖；原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "4a02fd84d261d4de"
slug: "/zh/docs/stdlib/net/quic/recovery"
---

# QUIC 恢复 — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` 实现了 QUIC 的丢包检测、RTT 估算、PTO 调度与可插拔拥塞控制，并由 `core.net.quic.pacer`（RFC 9002 §7.7）、`core.net.quic.ack_ranges` 与 `core.net.quic.path_mtu`（RFC 8899 DPLPMTUD）提供配套支持。

| 子模块 | 规范 | 职责 |
| --- | --- | --- |
| `core.net.quic.recovery.pn_space` | RFC 9002 §2–§3 | 各空间的 `PnSpace` 发送/ACK 追踪与单调 PN 分配 |
| `core.net.quic.recovery.rtt` | RFC 9002 §5.3 | 指数加权 `RttEstimator` |
| `core.net.quic.recovery.loss_detection` | RFC 9002 §6 | `LossDetection` 阈值与 PTO 定时器 |
| `core.net.quic.recovery.cc` | RFC 9002 §7 | `CongestionCtrl` 协议与窗口常量 |
| `core.net.quic.recovery.cc.new_reno` | RFC 9002 §7 | `NewReno` 参考控制器 |
| `core.net.quic.recovery.cc.cubic` | RFC 9438 | `Cubic` 拥塞控制器 |
| `core.net.quic.recovery.cc.bbr` | draft-ietf-ccwg-bbr | `Bbr` 拥塞控制器 |
| `core.net.quic.pacer` | RFC 9002 §7.7 | 令牌桶 `Pacer` |
| `core.net.quic.path_mtu` | RFC 8899 | 独立的 `PmtuTracker` DPLPMTUD 状态机 |

## 快速开始 {#quick-start}

向 RFC 9002 `RttEstimator` 输入 RTT 样本并查看平滑 RTT 与最小 RTT：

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

## 数据包编号空间（`pn_space`） {#packet-number-spaces-pnspace}

每个加密空间（`PnSpaceKind.Initial`、`PnSpaceKind.Handshake`、`PnSpaceKind.Application`）独立追踪已发送数据包、已接收 ACK 范围、ECN 计数器以及单调递增的数据包编号：

```verum
public type PnSpaceKind is Initial | Handshake | Application;

// 所有字段均为私有，通过 `PnSpace` 方法访问。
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

`PnSpace.next_packet_number()` 分配严格递增的数据包编号（`pn_monotonic_ok()` 验证 `next_pn > largest_acked_sent`）。当 Initial 或 Handshake 密钥退役时，`LossDetection.on_keys_discarded(kind)` 调用 `PnSpace.discard()`，清空 `sent_packets`、重置 `ack_ranges` 并丢弃该空间的恢复定时器。

## RTT 估算器（§5.3） {#rtt-estimator-5-3}

`RttEstimator.new()` 将 `smoothed_us` 初始化为 `333_000`（333 ms），将 `rttvar_us` 初始化为 `166_500`（166.5 ms）。首次调用 `on_rtt_sample(latest_us, ack_delay_us)` 会设置 `smoothed_us = latest_us`、`rttvar_us = latest_us >> 1` 与 `min_rtt_us = latest_us`。后续样本会更新 `min_rtt_us` 并应用 RFC 9002 §5.3 EWMA：

```text
adjusted = if latest >= min_rtt + ack_delay { latest - ack_delay } else { latest }
rttvar   = (3 * rttvar + |smoothed - adjusted|) / 4
smoothed = (7 * smoothed + adjusted) / 8
```

访问器 `smoothed()`、`rttvar()`、`min_rtt()` 与 `latest()` 返回 `Duration`；`has_first_sample()` 报告是否已记录过任何样本。

## 丢包检测与 PTO（§6） {#loss-detection-and-pto-6}

满足任一阈值条件的未确认数据包（`packet_number <= largest_acked`）将被判定为丢失：

1. **包数量阈值**：`largest_acked - packet.packet_number >= K_PACKET_THRESHOLD`（`3`）。
2. **时间阈值**：自 `time_sent` 以来经过的时间至少为 `max((max(smoothed_rtt, latest_rtt) * 9) / 8, K_GRANULARITY_US)`（`K_GRANULARITY_US = 1_000` µs）。

探测超时（PTO）：

```text
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

定时器到期时，`on_timer` 递增 `pto_count`（上限为 `MAX_PTO_BACKOFF = 8`）、调用 `cc.on_pto(now)`、重新装填定时器，并返回 `Maybe.Some(space)` 以发射探测数据包。新确认一个触发 ACK 的数据包会将 `pto_count` 重置为 `0`。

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
        // 在所指示的数据包编号空间中发射探测数据包。
    }
}
```

## 拥塞控制（`CongestionCtrl`） {#congestion-control-congestionctrl}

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

`NewReno.new()`、`Cubic.new()` 与 `Bbr.new()` 均实现了 `CongestionCtrl`；将其作为 `&mut dyn CongestionCtrl` 传入 `LossDetection` 方法，并作为共享的 `&dyn CongestionCtrl` 传入 `AssemblyBudget.from_caps`。

### `NewReno`（§7） {#newreno-7}

`core.net.quic.recovery.cc` 中的常量：`MAX_DATAGRAM_SIZE = 1200`、`INITIAL_WINDOW_BYTES = 12000`（`10 * MAX_DATAGRAM_SIZE`）、`MIN_WINDOW_BYTES = 2400`（`2 * MAX_DATAGRAM_SIZE`）以及丢包减半因子 `1/2`。慢启动在 `cwnd < ssthresh` 期间累加 `acked_bytes`；丢包时将 `cwnd` 减半至下限 `MIN_WINDOW_BYTES`，设置 `ssthresh = cwnd` 并进入恢复期，直到 `exit_recovery_if_appropriate(acked_time_sent)` 退出恢复；拥塞避免阶段按 `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)` 增长 `cwnd`。`NewReno.window_min_ok()` 检查 RFC 9002 §7.2 下限不变量。

### `Cubic`（RFC 9438）与 `Bbr` {#cubic-rfc-9438-and-bbr}

- **`Cubic`** 实现了采用 `CUBIC_C = 0.4`、`CUBIC_BETA = 0.7` 与 `CUBIC_FAST_CONV_FACTOR = 0.85` 的 RFC 9438 三次方增长算法。
- **`Bbr`** 实现了 `Startup`、`Drain`、`ProbeBw(ProbeBwPhase)`（8 步循环：六个 `Cruise(0..=5)`、一个 `Up`、一个 `Down`）以及 `ProbeRtt`（至少保持 `PROBE_RTT_DURATION = 200` ms），并使用窗口化的 `BandwidthFilter`、`RttFilter` 和 2% RTT 周期丢包统计。可通过 `phase()`、`estimated_bandwidth()` 与 `estimated_min_rtt()` 查询状态。

## 速率控制（`core.net.quic.pacer`）与 DPLPMTUD（`core.net.quic.path_mtu`） {#pacing-core-net-quic-pacer-and-dplpmtud-core-net-quic-pathmtu}

`Pacer` 将拥塞窗口资格与突发数据包发送解耦：

```verum
// 所有字段均为私有，通过 `Pacer` 方法访问。
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

- 使用 `Pacer.new(capacity_bytes)` 或 `Pacer.with_mss(mss_bytes)`（`capacity = 2 * mss_bytes`）构造，通过 `set_rate(rate_bps)`（`0` = 无限制）配置速率，通过 `check(bytes_requested, now)` 在不消耗令牌的前提下测试就绪状态，并通过 `on_packet_sent(bytes_sent, now)` 扣减已发送字节数。
- `PmtuTracker`（`core.net.quic.path_mtu`）实现了 RFC 8899 DPLPMTUD（`BASE_PLPMTU = 1200`、`ETHERNET_PLPMTU = 1452`、`JUMBO_PLPMTU = 9000`、`MAX_PLPMTU = 65527`、`MAX_PROBES = 3`、`RAISE_TIMER_SECS = 600`）。它在两次探测丢包期间保留提议的大小，在连续第三次丢包时转换到 `PmtuState.ErrorDown`，并在 `on_probe_acked` 成功时提升 `plpmtu()`。`PmtuTracker` 目前是一个独立的状态机，尚未直接接入连接发送泵。

## `AckRanges`（§19.3.1） {#ackranges-19-3-1}

`core.net.quic.ack_ranges.AckRanges` 按严格降序、合并的闭区间（间隔 ≥ 2）追踪已接收的数据包编号。`AckRanges.empty().insert_pn(pn)` 插入并合并相邻编号（重复插入具有幂等性）；`contains(pn)`、`largest() -> Maybe<UInt64>` 与 `is_valid() -> Bool` 用于检查集合，而 `PnSpace.build_ack_frame(delay)` 构建线协议帧（为空时返回 `Maybe.None`）。

## 另见 {#see-also}

- [`core.net.quic` 概览](/zh/docs/stdlib/net/quic/) — 模块地图与一致性状态。
- [QUIC 帧](/zh/docs/stdlib/net/quic/frames) — `ACK` 帧线协议布局与触发 ACK 的谓词。
- [QUIC 数据包](/zh/docs/stdlib/net/quic/packets) — 数据包编号截断与恢复。
