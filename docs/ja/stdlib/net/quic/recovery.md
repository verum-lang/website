---
sidebar_position: 6
title: "QUIC リカバリ（RFC 9002）"
description: "損失検出、RTT 推定、PTO バックオフ、NewReno / CUBIC / BBR 輻輳制御器、トークンバケットペーシング、ACK 範囲、および DPLPMTUD。"
status: partial
status_detail: "損失検出、PN 空間追跡、RTT 推定、ACK 範囲、NewReno/CUBIC/BBR 輻輳制御器、ペーシング、および PmtuTracker は core-tests/net/quic/{ack_ranges, recovery, recovery/rtt, recovery/cc/new_reno, pacer, path_mtu} にわたって部分的なインタプリタ適合性カバレッジを備えています。ネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "4a02fd84d261d4de"
slug: "/ja/docs/stdlib/net/quic/recovery"
---

# QUIC リカバリ — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` は QUIC の損失検出、RTT 推定、PTO スケジューリング、および差し替え可能な輻輳制御を実装し、`core.net.quic.pacer`（RFC 9002 §7.7）、`core.net.quic.ack_ranges`、および `core.net.quic.path_mtu`（RFC 8899 DPLPMTUD）によって補完されます。

| サブモジュール | 仕様 | 役割 |
| --- | --- | --- |
| `core.net.quic.recovery.pn_space` | RFC 9002 §2–§3 | 空間ごとの `PnSpace` 送信／ACK 追跡および単調増加 PN 割り当て |
| `core.net.quic.recovery.rtt` | RFC 9002 §5.3 | 指数加重 `RttEstimator` |
| `core.net.quic.recovery.loss_detection` | RFC 9002 §6 | `LossDetection` しきい値および PTO タイマー |
| `core.net.quic.recovery.cc` | RFC 9002 §7 | `CongestionCtrl` プロトコルおよびウィンドウ定数 |
| `core.net.quic.recovery.cc.new_reno` | RFC 9002 §7 | `NewReno` リファレンス制御器 |
| `core.net.quic.recovery.cc.cubic` | RFC 9438 | `Cubic` 輻輳制御器 |
| `core.net.quic.recovery.cc.bbr` | draft-ietf-ccwg-bbr | `Bbr` 輻輳制御器 |
| `core.net.quic.pacer` | RFC 9002 §7.7 | トークンバケット `Pacer` |
| `core.net.quic.path_mtu` | RFC 8899 | 独立した `PmtuTracker` DPLPMTUD ステートマシン |

## クイックスタート {#quick-start}

RFC 9002 の `RttEstimator` に RTT サンプルを入力し、平滑化 RTT と最小 RTT を確認します：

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

## パケット番号空間（`pn_space`） {#packet-number-spaces-pnspace}

各暗号化空間（`PnSpaceKind.Initial`、`PnSpaceKind.Handshake`、`PnSpaceKind.Application`）は、送信済みパケット、受信済み ACK 範囲、ECN カウンタ、および単調増加パケット番号を独立して追跡します。

```verum
public type PnSpaceKind is Initial | Handshake | Application;

// すべてのフィールドはプライベートであり、`PnSpace` メソッドを通じてアクセスします。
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

`PnSpace.next_packet_number()` は厳密に単調増加するパケット番号を割り当てます（`pn_monotonic_ok()` は `next_pn > largest_acked_sent` を検証します）。Initial 鍵または Handshake 鍵が破棄されると、`LossDetection.on_keys_discarded(kind)` は `PnSpace.discard()` を呼び出して `sent_packets` をクリアし、`ack_ranges` をリセットし、その空間のリカバリタイマーを破棄します。

## RTT 推定器（§5.3） {#rtt-estimator-5-3}

`RttEstimator.new()` は `smoothed_us = 333_000`（333 ms）および `rttvar_us = 166_500`（166.5 ms）で初期化されます。最初の `on_rtt_sample(latest_us, ack_delay_us)` は `smoothed_us = latest_us`、`rttvar_us = latest_us >> 1`、および `min_rtt_us = latest_us` を設定します。後続のサンプルは `min_rtt_us` を更新し、RFC 9002 §5.3 EWMA を適用します。

```text
adjusted = if latest >= min_rtt + ack_delay { latest - ack_delay } else { latest }
rttvar   = (3 * rttvar + |smoothed - adjusted|) / 4
smoothed = (7 * smoothed + adjusted) / 8
```

アクセサ `smoothed()`、`rttvar()`、`min_rtt()`、および `latest()` は `Duration` を返し、`has_first_sample()` はサンプルが記録済みかどうかを報告します。

## 損失検出と PTO（§6） {#loss-detection-and-pto-6}

`packet_number <= largest_acked` である未確認パケットは、次のいずれかのしきい値が満たされたときに損失と宣言されます。

1. **パケットしきい値:** `largest_acked - packet.packet_number >= K_PACKET_THRESHOLD`（`3`）。
2. **時間しきい値:** `time_sent` からの経過時間が `max((max(smoothed_rtt, latest_rtt) * 9) / 8, K_GRANULARITY_US)` 以上（`K_GRANULARITY_US = 1_000` µs）。

プローブタイムアウト（PTO）：

```text
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

タイマー満了時、`on_timer` は `pto_count`（上限 `MAX_PTO_BACKOFF = 8`）をインクリメントし、`cc.on_pto(now)` を呼び出してタイマーを再設定し、プローブパケットを送出すべき空間を示す `Maybe.Some(space)` を返します。ack-eliciting パケットが新たに確認応答されると `pto_count` は `0` にリセットされます。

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
        // 指定されたパケット番号空間でプローブパケットを送出する。
    }
}
```

## 輻輳制御（`CongestionCtrl`） {#congestion-control-congestionctrl}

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

`NewReno.new()`、`Cubic.new()`、および `Bbr.new()` はすべて `CongestionCtrl` を実装しています。`LossDetection` メソッドには `&mut dyn CongestionCtrl` として、`AssemblyBudget.from_caps` には共有の `&dyn CongestionCtrl` として渡します。

### `NewReno`（§7） {#newreno-7}

`core.net.quic.recovery.cc` の定数：`MAX_DATAGRAM_SIZE = 1200`、`INITIAL_WINDOW_BYTES = 12000`（`10 * MAX_DATAGRAM_SIZE`）、`MIN_WINDOW_BYTES = 2400`（`2 * MAX_DATAGRAM_SIZE`）、および損失半減係数 `1/2`。スロースタートでは `cwnd < ssthresh` の間 `acked_bytes` を加算します。損失時は下限 `MIN_WINDOW_BYTES` まで `cwnd` を半減し、`ssthresh = cwnd` を設定して、`exit_recovery_if_appropriate(acked_time_sent)` が離脱するまでリカバリに入ります。輻輳回避では `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)` ずつ `cwnd` を増加させます。`NewReno.window_min_ok()` は RFC 9002 §7.2 の下限不変条件を検査します。

### `Cubic`（RFC 9438）と `Bbr` {#cubic-rfc-9438-and-bbr}

- **`Cubic`** は `CUBIC_C = 0.4`、`CUBIC_BETA = 0.7`、および `CUBIC_FAST_CONV_FACTOR = 0.85` を用いた RFC 9438 三次増加を実装します。
- **`Bbr`** はウィンドウ付き `BandwidthFilter`、`RttFilter`、および 2% RTT エポック損失計数を用いて、`Startup`、`Drain`、`ProbeBw(ProbeBwPhase)`（8 ステップサイクル：6 つの `Cruise(0..=5)`、1 つの `Up`、1 つの `Down`）、および `ProbeRtt`（少なくとも `PROBE_RTT_DURATION = 200` ms 保持）を実装します。状態は `phase()`、`estimated_bandwidth()`、および `estimated_min_rtt()` で照会します。

## ペーシング（`core.net.quic.pacer`）と DPLPMTUD（`core.net.quic.path_mtu`） {#pacing-core-net-quic-pacer-and-dplpmtud-core-net-quic-pathmtu}

`Pacer` は輻輳ウィンドウの送信適格性とバースト的なパケット送出を分離します。

```verum
// すべてのフィールドはプライベートであり、`Pacer` メソッドを通じてアクセスします。
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

- `Pacer.new(capacity_bytes)` または `Pacer.with_mss(mss_bytes)`（`capacity = 2 * mss_bytes`）で構築し、`set_rate(rate_bps)`（`0` = 無制限）でレートを設定し、`check(bytes_requested, now)` で消費せずに送信可否を検査し、`on_packet_sent(bytes_sent, now)` で送信済みバイト数を引き落とします。
- `PmtuTracker`（`core.net.quic.path_mtu`）は RFC 8899 DPLPMTUD（`BASE_PLPMTU = 1200`、`ETHERNET_PLPMTU = 1452`、`JUMBO_PLPMTU = 9000`、`MAX_PLPMTU = 65527`、`MAX_PROBES = 3`、`RAISE_TIMER_SECS = 600`）を実装します。2 回のプローブ損失までは提案サイズを維持し、3 回連続の損失で `PmtuState.ErrorDown` へ遷移し、`on_probe_acked` が成功すると `plpmtu()` を引き上げます。`PmtuTracker` は現在独立したステートマシンであり、コネクションの送信ポンプにはまだ直接接続されていません。

## `AckRanges`（§19.3.1） {#ackranges-19-3-1}

`core.net.quic.ack_ranges.AckRanges` は、受信したパケット番号をギャップ 2 以上の厳密降順かつマージ済みの閉区間として追跡します。`AckRanges.empty().insert_pn(pn)` は隣接番号を挿入・統合します（重複はべき等です）。`contains(pn)`、`largest() -> Maybe<UInt64>`、および `is_valid() -> Bool` で集合を検査し、`PnSpace.build_ack_frame(delay)` でワイヤフレームを構築します（空の場合は `Maybe.None` を返します）。

## 関連項目 {#see-also}

- [`core.net.quic` 概要](/ja/docs/stdlib/net/quic/) — モジュールマップと適合性ステータス。
- [QUIC フレーム](/ja/docs/stdlib/net/quic/frames) — `ACK` フレームのワイヤレイアウトおよび ack-eliciting 述語。
- [QUIC パケット](/ja/docs/stdlib/net/quic/packets) — パケット番号の切り詰めと復元。
