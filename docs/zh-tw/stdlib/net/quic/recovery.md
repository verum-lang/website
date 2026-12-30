---
sidebar_position: 6
title: "QUIC 復原 (RFC 9002)"
description: "遺失偵測、RTT 估測、PTO 退避、NewReno／CUBIC／BBR 壅塞控制器、權杖桶步調控制、ACK 區間與 DPLPMTUD。"
status: partial
status_detail: "遺失偵測、PN 空間追蹤、RTT 估測、ACK 區間、NewReno/CUBIC/BBR 壅塞控制器、步調控制與 PmtuTracker 在 core-tests/net/quic/{ack_ranges, recovery, recovery/rtt, recovery/cc/new_reno, pacer, path_mtu} 中具備部分直譯器一致性涵蓋；原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "4a02fd84d261d4de"
slug: "/zh-tw/docs/stdlib/net/quic/recovery"
---

# QUIC 復原 — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` 實作了 QUIC 的遺失偵測、RTT 估測、PTO 排程與可插拔壅塞控制，並輔以 `core.net.quic.pacer`（RFC 9002 §7.7）、`core.net.quic.ack_ranges` 與 `core.net.quic.path_mtu`（RFC 8899 DPLPMTUD）。

| 子模組 | 規格 | 角色 |
| --- | --- | --- |
| `core.net.quic.recovery.pn_space` | RFC 9002 §2–§3 | 各空間的 `PnSpace` 已傳送／ACK 追蹤與單調 PN 配置 |
| `core.net.quic.recovery.rtt` | RFC 9002 §5.3 | 指數加權 `RttEstimator` |
| `core.net.quic.recovery.loss_detection` | RFC 9002 §6 | `LossDetection` 門檻與 PTO 計時器 |
| `core.net.quic.recovery.cc` | RFC 9002 §7 | `CongestionCtrl` 協定與視窗常數 |
| `core.net.quic.recovery.cc.new_reno` | RFC 9002 §7 | `NewReno` 參考控制器 |
| `core.net.quic.recovery.cc.cubic` | RFC 9438 | `Cubic` 壅塞控制器 |
| `core.net.quic.recovery.cc.bbr` | draft-ietf-ccwg-bbr | `Bbr` 壅塞控制器 |
| `core.net.quic.pacer` | RFC 9002 §7.7 | 權杖桶（token-bucket）`Pacer` |
| `core.net.quic.path_mtu` | RFC 8899 | 獨立的 `PmtuTracker` DPLPMTUD 狀態機 |

## 快速入門 {#quick-start}

將 RTT 樣本輸入 RFC 9002 的 `RttEstimator`，並檢視平滑與最小 RTT：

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

## 封包編號空間（`pn_space`） {#packet-number-spaces-pnspace}

每個加密空間（`PnSpaceKind.Initial`、`PnSpaceKind.Handshake`、`PnSpaceKind.Application`）皆獨立追蹤已傳送封包、已接收的 ACK 區間、ECN 計數器與單調封包編號：

```verum
public type PnSpaceKind is Initial | Handshake | Application;

// 所有欄位皆為私有，透過 `PnSpace` 方法存取。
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

`PnSpace.next_packet_number()` 會配置嚴格遞增的封包編號（`pn_monotonic_ok()` 會驗證 `next_pn > largest_acked_sent`）。當 Initial 或 Handshake 金鑰退役時，`LossDetection.on_keys_discarded(kind)` 會呼叫 `PnSpace.discard()`，清除 `sent_packets`、重設 `ack_ranges` 並捨棄該空間的復原計時器。

## RTT 估測器（§5.3） {#rtt-estimator-5-3}

`RttEstimator.new()` 會將 `smoothed_us` 初始化為 `333_000`（333 ms）且 `rttvar_us` 初始化為 `166_500`（166.5 ms）。第一次呼叫 `on_rtt_sample(latest_us, ack_delay_us)` 會設定 `smoothed_us = latest_us`、`rttvar_us = latest_us >> 1` 與 `min_rtt_us = latest_us`。後續樣本則會更新 `min_rtt_us` 並套用 RFC 9002 §5.3 EWMA：

```text
adjusted = if latest >= min_rtt + ack_delay { latest - ack_delay } else { latest }
rttvar   = (3 * rttvar + |smoothed - adjusted|) / 4
smoothed = (7 * smoothed + adjusted) / 8
```

存取子 `smoothed()`、`rttvar()`、`min_rtt()` 與 `latest()` 回傳 `Duration`；`has_first_sample()` 則回報是否已記錄任何樣本。

## 遺失偵測與 PTO（§6） {#loss-detection-and-pto-6}

當滿足下列任一門檻時，具有 `packet_number <= largest_acked` 的未確認封包便會被宣告為遺失：

1. **封包門檻**：`largest_acked - packet.packet_number >= K_PACKET_THRESHOLD`（`3`）。
2. **時間門檻**：自 `time_sent` 起算的經過時間至少為 `max((max(smoothed_rtt, latest_rtt) * 9) / 8, K_GRANULARITY_US)`（`K_GRANULARITY_US = 1_000` µs）。

探測逾時（Probe Timeout, PTO）：

```text
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

計時器到期時，`on_timer` 會將 `pto_count` 遞增（上限為 `MAX_PTO_BACKOFF = 8`）、呼叫 `cc.on_pto(now)`、重新設定計時器，並回傳 `Maybe.Some(space)` 以發送探測封包。新確認一個會觸發 ACK 的封包會將 `pto_count` 重設為 `0`。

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
        // 在指定的封包編號空間中發送探測封包。
    }
}
```

## 壅塞控制（`CongestionCtrl`） {#congestion-control-congestionctrl}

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

`NewReno.new()`、`Cubic.new()` 與 `Bbr.new()` 皆實作 `CongestionCtrl`；可將它們以 `&mut dyn CongestionCtrl` 傳遞給 `LossDetection` 方法，並以共享的 `&dyn CongestionCtrl` 傳遞給 `AssemblyBudget.from_caps`。

### `NewReno`（§7） {#newreno-7}

`core.net.quic.recovery.cc` 中的常數：`MAX_DATAGRAM_SIZE = 1200`、`INITIAL_WINDOW_BYTES = 12000`（`10 * MAX_DATAGRAM_SIZE`）、`MIN_WINDOW_BYTES = 2400`（`2 * MAX_DATAGRAM_SIZE`）與遺失減半因子 `1/2`。在慢啟動期間當 `cwnd < ssthresh` 時會加上 `acked_bytes`；發生遺失時會將 `cwnd` 減半（下限為 `MIN_WINDOW_BYTES`）、設定 `ssthresh = cwnd` 並進入復原期，直到 `exit_recovery_if_appropriate(acked_time_sent)` 離開為止；在壅塞避免階段則以 `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)` 成長 `cwnd`。`NewReno.window_min_ok()` 會檢查 RFC 9002 §7.2 的下限不變量。

### `Cubic`（RFC 9438）與 `Bbr` {#cubic-rfc-9438-and-bbr}

- **`Cubic`** 實作了帶有 `CUBIC_C = 0.4`、`CUBIC_BETA = 0.7` 與 `CUBIC_FAST_CONV_FACTOR = 0.85` 的 RFC 9438 三次方成長演算法。
- **`Bbr`** 實作了 `Startup`、`Drain`、`ProbeBw(ProbeBwPhase)`（8 步循環：六次 `Cruise(0..=5)`、一次 `Up`、一次 `Down`）與 `ProbeRtt`（至少維持 `PROBE_RTT_DURATION = 200` ms），並採用視窗式 `BandwidthFilter`、`RttFilter` 與 2% RTT 紀元遺失記帳。可透過 `phase()`、`estimated_bandwidth()` 與 `estimated_min_rtt()` 查詢狀態。

## 步調控制（`core.net.quic.pacer`）與 DPLPMTUD（`core.net.quic.path_mtu`） {#pacing-core-net-quic-pacer-and-dplpmtud-core-net-quic-pathmtu}

`Pacer` 將壅塞視窗資格與突發性封包傳輸解耦：

```verum
// 所有欄位皆為私有，透過 `Pacer` 方法存取。
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

- 使用 `Pacer.new(capacity_bytes)` 或 `Pacer.with_mss(mss_bytes)`（`capacity = 2 * mss_bytes`）建構，透過 `set_rate(rate_bps)` 設定速率（`0` = 無上限），透過 `check(bytes_requested, now)` 測試就緒狀態而不消耗權杖，並透過 `on_packet_sent(bytes_sent, now)` 扣除已傳送位元組。
- `PmtuTracker`（`core.net.quic.path_mtu`）實作 RFC 8899 DPLPMTUD（`BASE_PLPMTU = 1200`、`ETHERNET_PLPMTU = 1452`、`JUMBO_PLPMTU = 9000`、`MAX_PLPMTU = 65527`、`MAX_PROBES = 3`、`RAISE_TIMER_SECS = 600`）。它在兩次探測遺失時會保留提議的大小、在連續第三次遺失時轉移至 `PmtuState.ErrorDown`，並在 `on_probe_acked` 成功時提升 `plpmtu()`。`PmtuTracker` 目前為獨立的狀態機，尚未直接串接至連線傳送幫浦。

## `AckRanges`（§19.3.1） {#ackranges-19-3-1}

`core.net.quic.ack_ranges.AckRanges` 以嚴格遞減、已合併且間距 ≥ 2 的閉區間追蹤已接收的封包編號。`AckRanges.empty().insert_pn(pn)` 會插入並合併相鄰編號（重複插入具冪等性）；`contains(pn)`、`largest() -> Maybe<UInt64>` 與 `is_valid() -> Bool` 用於檢查集合，而 `PnSpace.build_ack_frame(delay)` 則用於建構線路訊框（集合為空時回傳 `Maybe.None`）。

## 另請參閱 {#see-also}

- [`core.net.quic` 概觀](/zh-tw/docs/stdlib/net/quic/) — 模組對照表與一致性狀態。
- [QUIC 訊框](/zh-tw/docs/stdlib/net/quic/frames) — `ACK` 訊框線路佈局與觸發 ACK 的述詞。
- [QUIC 封包](/zh-tw/docs/stdlib/net/quic/packets) — 封包編號截斷與復原。
