---
sidebar_position: 6
title: QUIC 復原 (RFC 9002)
description: 遺失偵測、RTT 估測、PTO 退避，以及 NewReno / CUBIC / BBR 壅塞控制器。
locale: "zh-tw"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "562b54aa64236d7d"
slug: "/zh-tw/docs/stdlib/net/quic/recovery"
---

# QUIC 復原 — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` 實作了 QUIC 的遺失偵測與壅塞控制規範。它分為三個關注點：

- **遺失偵測** — 決定哪些已傳送的封包已經遺失。
- **RTT 估測** — 平滑 RTT + 變異數 + 最小 RTT。
- **壅塞控制** — 可用位元組預算與步調控制 (pacing)。

模組結構對應規格書：

| 檔案 | 規格書 | 角色 |
|------|------|------|
| `recovery/pn_space.vr` | §2-§3 | 各空間的 `PnSpace` 狀態、已傳送/ACK 追蹤 |
| `recovery/rtt.vr` | §5.3 | 指數加權 RTT 估測器 |
| `recovery/loss_detection.vr` | §6 | PTO 計時器 + 遺失封包偵測 |
| `recovery/cc/mod.vr` | §7 | `CongestionCtrl` 協定 + 視窗常數 |
| `recovery/cc/new_reno.vr` | §7 | RFC 9002 強制演算法 |
| `recovery/cc/cubic.vr` | RFC 9438 | 選用控制器 |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | 選用控制器 |

## 封包編號空間 {#packet-number-space}

每個封包編號 (PN) 空間（`PnSpaceKind.Initial`、`PnSpaceKind.Handshake`、`PnSpaceKind.Application`）都在 `PnSpace`（`core.net.quic.recovery.pn_space`）中執行獨立的封包編號與 ACK 追蹤：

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

`PnSpace.next_packet_number()` 會分配嚴格遞增的封包編號，並檢查 `pn_monotonic_ok()`（`next_pn > largest_acked_sent`）。V4 定理（[`v4_pn_monotonic_theorem`](#references)）驗證了遞增 `next_pn` 會維持每個空間的嚴格單調性。

當某個交握階段完成時（Initial → Handshake、Handshake → Application），`LossDetection.on_keys_discarded(kind)` 會呼叫 `PnSpace.discard()` — 將 `discarded` 設為 `true`、清除 `sent_packets`、將 `ack_ranges` 重設為 `AckRanges.empty()`，並清除該空間的計時器狀態 — 同時連線狀態機也會捨棄對應的封包保護金鑰。

## RTT 估測器 (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:   UInt64,
    smoothed_us: UInt64,
    rttvar_us:   UInt64,
    min_rtt_us:  UInt64,
    has_sample:  Bool,
};
```

初始狀態（`RttEstimator.new()`）：`smoothed_us = 333_000`（333 ms）與 `rttvar_us = 166_500`（166.5 ms）。第一次呼叫 `on_rtt_sample(latest_us, ack_delay_us)` 會設定 `smoothed_us = latest_us`、`rttvar_us = latest_us >> 1` 與 `min_rtt_us = latest_us`。後續樣本則會更新 `min_rtt_us` 並套用標準的 EWMA：

```
adjusted = if latest >= min_rtt + ack_delay then latest - ack_delay else latest
rttvar   = 3/4 * rttvar   + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

Getter 方法 `smoothed()`、`rttvar()`、`min_rtt()` 與 `latest()` 會將微秒欄位轉換為 `Duration`；`has_first_sample()` 則回報是否已記錄樣本。請參閱 [`rtt_ewma_progression`](#references)。

## 遺失偵測 (§6) {#loss-detection-6}

有兩個訊號會將 `packet_number <= largest_acked` 的未確認封包標記為遺失：

1. **封包門檻 (Packet threshold)：** `largest_acked - packet.packet_number >= K_PACKET_THRESHOLD`（`K_PACKET_THRESHOLD = 3`）。
2. **時間門檻 (Time threshold)：** 自 `packet.time_sent` 起經過的時間至少為 `max((max(smoothed_rtt, latest_rtt) * K_TIME_THRESHOLD_NUM) / K_TIME_THRESHOLD_DEN, K_GRANULARITY_US)`，其中 `K_TIME_THRESHOLD_NUM = 9`、`K_TIME_THRESHOLD_DEN = 8` 且 `K_GRANULARITY_US = 1_000`（1 ms）。

當預期的 RTT 視窗內未收到 ACK 時，PTO（探測逾時，Probe Timeout）便會觸發：

```
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

計時器到期時，`on_timer` 會遞增 `pto_count`（上限為 `MAX_PTO_BACKOFF = 8`）、透過 `cc.on_pto(now)` 通知壅塞控制器、重新啟動計時器，並回傳應發送探測封包（例如 `PING` 訊框）之空間的 `Maybe.Some(kind)`。任何新確認了觸發確認 (ack-eliciting) 封包的 ACK 都會將 `pto_count` 重設為 `0`。

API（外部呼叫端透過 `AckRanges.empty().insert_pn(...)` 建構 ACK 範圍串列，並將 `ranges.as_list()` 傳遞給 `on_ack_received`；`SentPacketInfo` 欄位對 `core.net.quic.recovery.pn_space` 為私有，且 `on_packet_sent` 由 `core.net.quic` 透過 `SentPacketInfo.from_sent_frames` 驅動）：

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
    // 在 `space` 中傳送探測封包
}
```

請參閱 [`loss_detection_surface`](#references) 與 [`loss_detection_pto`](#references)。

## 壅塞控制協定 {#congestion-control-protocol}

三種實作皆滿足 `core.net.quic.recovery.cc` 中的 `CongestionCtrl` 協定：

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32,
                       rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;          // 可用位元組預算
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;     // 位元組/秒；0 = 無限制
};
```

`core.net.quic.connection_sm` 預設會實體化 `NewReno`。`NewReno.new()`、`Cubic.new()` 與 `Bbr.new()` 全都實作了 `CongestionCtrl`，且可直接作為 `&mut dyn CongestionCtrl` 提供給 `LossDetection` 與 `AssemblyBudget.from_caps`。

### NewReno (§7) {#newreno-7}

`core.net.quic.recovery.cc` 中的常數：

```
MAX_DATAGRAM_SIZE         = 1200
INITIAL_WINDOW_BYTES      = 10 * MAX_DATAGRAM_SIZE = 12000
MIN_WINDOW_BYTES          = 2 * MAX_DATAGRAM_SIZE  = 2400
LOSS_REDUCTION_FACTOR_NUM = 1
LOSS_REDUCTION_FACTOR_DEN = 2
```

狀態：**慢啟動 (slow start)** 在 `cwnd < ssthresh` 期間會於每次收到 ACK 時增加 `cwnd += acked_bytes`。封包遺失會將 `cwnd` 減半（下限為 `MIN_WINDOW_BYTES`）、設定 `ssthresh = cwnd`，並進入**復原 (recovery)** 狀態（在外部復原迴圈呼叫 `exit_recovery_if_appropriate(acked_time_sent)` 之前忽略重複的遺失縮減）。一旦離開復原狀態，**壅塞避免 (congestion avoidance)** 會在每次收到 ACK 時使 `cwnd` 遞增 `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)`。`on_pto` 不會改變 `cwnd`；持續性壅塞則透過 `on_packets_lost` 處理。

`NewReno.window_min_ok()` 會檢查 `cwnd >= MIN_WINDOW_BYTES`。V5 定理（[`v5_newreno_window_theorem`](#references)）驗證了 `cwnd >= MIN_WINDOW_BYTES` 在建構與減半操作期間皆成立。追蹤測試（[`new_reno_state_machine`](#references)、[`rfc9002_newreno_traces`](#references)）演練了 RFC 9002 附錄 A 的情境。

### CUBIC (RFC 9438) {#cubic-rfc-9438}

`Cubic`（`core.net.quic.recovery.cc.cubic`）實作了三次方成長函數，使用 `CUBIC_C = 0.4`、`CUBIC_BETA = 0.7` 與快速收斂因子 `CUBIC_FAST_CONV_FACTOR = 0.85`：`W_cubic(t) = C*(t-K)^3 + W_max`，其中 `K = cbrt(W_max * (1 - β) / C)`。請參閱 [`cubic_surface`](#references)、[`cubic_typecheck`](#references) 與 [`rfc9438_cubic_traces`](#references)。

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

`Bbr`（`core.net.quic.recovery.cc.bbr`）實作了一個 `Startup` / `Drain` / `ProbeBw(ProbeBwPhase)` / `ProbeRtt` 狀態機，由視窗化的傳輸速率估測（`BandwidthFilter`）與最小 RTT 估測（`RttFilter`）所驅動，加上限制 `inflight_hi` 上限的 RTT 時期遺失記帳（`LOSS_THRESH_NUM / LOSS_THRESH_DEN = 2%`）。請參閱 [`bbr_state_machine`](#references)、[`bbr_surface`](#references) 與 [`bbr_typecheck`](#references)。

`Bbr.phase()` 會回傳一個具所有權的 `BbrPhase` 快照；`estimated_bandwidth()` 與 `estimated_min_rtt()` 則公開目前的過濾器值。在 `ProbeBw` 期間，8 步增益週期會依序造訪六個 `Cruise(0..=5)` 位置、一個 `Up` 位置與一個 `Down` 位置。當頻寬探測進入 `ProbeRtt` 時，控制器會維持該階段至少 200 毫秒（`PROBE_RTT_DURATION`）。在該時間間隔或之後收到的確認會將其帶回 `ProbeBw(ProbeBwPhase.Cruise(0))`。

位於 `core.net.quic.path_mtu` 中獨立的 `PmtuTracker` 實作了 RFC 8899 DPLPMTUD（`BASE_PLPMTU = 1200`、`MAX_PROBES = 3`、`RAISE_TIMER_SECS = 600`）。它在兩次探測遺失期間會保留提議的資料報大小，並在第三次遺失時轉換至 `PmtuState.ErrorDown`；在該限制前確認探測封包則會提高已確認的 `plpmtu()`。`PmtuTracker` 是一個獨立的狀態機，目前尚未直接接線至連線傳送幫浦中。

## 步調控制器 (§7.7) {#pacer-7-7}

`core.net.quic.pacer`（由 `core.net.quic` 重新匯出）提供了一個權杖桶 (token-bucket) 速率限制器，將「`cwnd` 允許」與「立即傳送」解耦，以防止在瓶頸處發生突發驅動的佇列堆積。

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // 突發上限與初始權杖數
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

方法（請注意引數順序 — 位元組在前，接著才是 `Instant`；`check` 不會消耗權杖，而 `on_packet_sent` 才會扣除權杖）：

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer       // 初始為滿載，速率 0（無上限）
Pacer.with_mss(mss_bytes: UInt64) -> Pacer       // capacity = 2 * mss_bytes
pacer.set_rate(rate_bps: UInt64)
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
pacer.on_packet_sent(bytes_sent: UInt64, now: Instant)
pacer.tokens() -> UInt64
pacer.rate_bps() -> UInt64
```

請參閱 [`pacer_surface`](#references) 與 [`pacer_refill_progression`](#references)。

## ACK 範圍 (§19.3.1) {#ack-ranges-19-3-1}

`core.net.quic.ack_ranges` 提供了 `AckRanges`。`AckRanges.empty()` 會建立一個空的封包編號集合。消耗型操作 `insert_pn(pn)` 會以遞減順序保留範圍，並合併相鄰項目。插入重複項會保留原集合。例如，依序插入 9、5、6、4 與 5 會產生閉區間 `[9, 9]` 與 `[4, 6]`。

`contains(pn)` 測試成員資格，`largest()` 回傳 `Maybe<UInt64>`，而 `is_valid()` 檢查端點順序、嚴格遞減的區間順序，以及相鄰區間之間至少為 2 的間隙。`PnSpace.build_ack_frame(delay)` 會擷取已接收區間的快照以進行傳輸；空集合則產生 `Maybe.None`。
[RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

## 參考資料 {#references}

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
