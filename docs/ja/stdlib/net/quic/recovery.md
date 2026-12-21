---
sidebar_position: 6
title: "QUIC リカバリ (RFC 9002)"
description: "損失検出、RTT 推定、PTO バックオフ、および NewReno / CUBIC / BBR 輻輳制御器。"
locale: "ja"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "562b54aa64236d7d"
slug: "/ja/docs/stdlib/net/quic/recovery"
---

# QUIC リカバリ — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` は QUIC の損失検出と輻輳制御を実装します。役割は次の 3 つに分かれます。

- **損失検出** — 送信済みパケットのうち損失したものを判定します。
- **RTT 推定** — 平滑化 RTT、偏差、および最小 RTT を管理します。
- **輻輳制御** — 送信可能なバイト予算とペーシングを制御します。

モジュール構成は仕様に対応しています。

| ファイル | 仕様 | 役割 |
|------|------|------|
| `recovery/pn_space.vr` | §2-§3 | 空間ごとの `PnSpace` 状態、送信・ACK 追跡 |
| `recovery/rtt.vr` | §5.3 | 指数加重移動平均 RTT 推定器 |
| `recovery/loss_detection.vr` | §6 | PTO タイマー + 損失パケット検出 |
| `recovery/cc/mod.vr` | §7 | `CongestionCtrl` プロトコル + ウィンドウ定数 |
| `recovery/cc/new_reno.vr` | §7 | RFC 9002 必須アルゴリズム |
| `recovery/cc/cubic.vr` | RFC 9438 | 任意の輻輳制御器 |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | 任意の輻輳制御器 |

## パケット番号空間 {#packet-number-space}

各パケット番号空間（`PnSpaceKind.Initial`、`PnSpaceKind.Handshake`、`PnSpaceKind.Application`）は、`core.net.quic.recovery.pn_space` の `PnSpace` で独立したパケット番号および ACK 追跡を実行します。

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

`PnSpace.next_packet_number()` は狭義単調増加するパケット番号を割り当て、`pn_monotonic_ok()`（`next_pn > largest_acked_sent`）を検査します。V4 定理（[`v4_pn_monotonic_theorem`](#references)）は、`next_pn` のインクリメントが空間ごとの厳密な単調性を維持することを検証します。

ハンドシェイクの段階が完了すると（Initial → Handshake、Handshake → Application）、`LossDetection.on_keys_discarded(kind)` が `PnSpace.discard()` を呼び出し、`discarded = true` を設定して `sent_packets` を空にし、`ack_ranges` を `AckRanges.empty()` にリセットして空間のタイマー状態をクリアします。対応するパケット保護鍵の破棄は接続ステートマシン側で行われます。

## RTT 推定器 (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:   UInt64,
    smoothed_us: UInt64,
    rttvar_us:   UInt64,
    min_rtt_us:  UInt64,
    has_sample:  Bool,
};
```

初期状態（`RttEstimator.new()`）は `smoothed_us = 333_000`（333 ms）、`rttvar_us = 166_500`（166.5 ms）です。初回の `on_rtt_sample(latest_us, ack_delay_us)` は `smoothed_us = latest_us`、`rttvar_us = latest_us >> 1`、`min_rtt_us = latest_us` を設定します。2 回目以降のサンプルは `min_rtt_us` を更新し、標準の EWMA を適用します。

```
adjusted = if latest >= min_rtt + ack_delay then latest - ack_delay else latest
rttvar   = 3/4 * rttvar   + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

ゲッター `smoothed()`、`rttvar()`、`min_rtt()`、`latest()` はマイクロ秒フィールドを `Duration` に変換して返し、`has_first_sample()` はサンプルが記録済みかどうかを返します。[`rtt_ewma_progression`](#references) を参照してください。

## 損失検出 (§6) {#loss-detection-6}

`packet_number <= largest_acked` を満たす未確認パケットは、次のいずれかの条件で損失と判定されます。

1. **パケット閾値:** `largest_acked - packet.packet_number >= K_PACKET_THRESHOLD`（`K_PACKET_THRESHOLD = 3`）。
2. **時間閾値:** `packet.time_sent` からの経過時間が `max((max(smoothed_rtt, latest_rtt) * K_TIME_THRESHOLD_NUM) / K_TIME_THRESHOLD_DEN, K_GRANULARITY_US)` 以上であること（`K_TIME_THRESHOLD_NUM = 9`、`K_TIME_THRESHOLD_DEN = 8`、`K_GRANULARITY_US = 1_000` = 1 ms）。

PTO（Probe Timeout）は、想定される RTT ウィンドウ内に ACK が到着しない場合に発火します。

```
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

タイマー満了時に `on_timer` は `pto_count` をインクリメントし（上限 `MAX_PTO_BACKOFF = 8`）、`cc.on_pto(now)` で輻輳制御器へ通知し、タイマーを再設定したうえで、プローブパケット（`PING` フレーム等）を送出すべき空間として `Maybe.Some(kind)` を返します。ACK 誘発パケットを新たに確認する ACK を受信すると `pto_count = 0` にリセットされます。

API（外部呼び出し元は `AckRanges.empty().insert_pn(...)` で ACK 範囲リストを構築して `ranges.as_list()` を `on_ack_received` に渡します。`SentPacketInfo` のフィールドは `core.net.quic.recovery.pn_space` に非公開であり、`on_packet_sent` は `core.net.quic` 内部から `SentPacketInfo.from_sent_frames` を介して駆動されます）。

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

[`loss_detection_surface`](#references) および [`loss_detection_pto`](#references) を参照してください。

## 輻輳制御プロトコル {#congestion-control-protocol}

3 つの実装はいずれも `core.net.quic.recovery.cc` の `CongestionCtrl` プロトコルを満たします。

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

`core.net.quic.connection_sm` は既定で `NewReno` をインスタンス化します。`NewReno.new()`、`Cubic.new()`、`Bbr.new()` はすべて `CongestionCtrl` を実装しており、`LossDetection` や `AssemblyBudget.from_caps` に `&mut dyn CongestionCtrl` として直接渡せます。

### NewReno (§7) {#newreno-7}

`core.net.quic.recovery.cc` の定数:

```
MAX_DATAGRAM_SIZE         = 1200
INITIAL_WINDOW_BYTES      = 10 * MAX_DATAGRAM_SIZE = 12000
MIN_WINDOW_BYTES          = 2 * MAX_DATAGRAM_SIZE  = 2400
LOSS_REDUCTION_FACTOR_NUM = 1
LOSS_REDUCTION_FACTOR_DEN = 2
```

状態遷移: **スロースタート**では `cwnd < ssthresh` のあいだ ACK ごとに `cwnd += acked_bytes` で増加します。パケット損失が発生すると `cwnd` を半分に削減し（下限 `MIN_WINDOW_BYTES`）、`ssthresh = cwnd` を設定して**リカバリ**へ移行します（外側のリカバリループが `exit_recovery_if_appropriate(acked_time_sent)` を呼び出すまで重複削減を無視します）。リカバリを抜けると**輻輳回避**へ移り、ACK ごとに `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)` ずつ増加します。`on_pto` 自体は `cwnd` を変更せず、持続的輻輳は `on_packets_lost` 経由で処理されます。

`NewReno.window_min_ok()` は `cwnd >= MIN_WINDOW_BYTES` を検査します。V5 定理（[`v5_newreno_window_theorem`](#references)）は生成時と半減時に `cwnd >= MIN_WINDOW_BYTES` が保たれることを検証します。トレース KAT（[`new_reno_state_machine`](#references)、[`rfc9002_newreno_traces`](#references)）は RFC 9002 Appendix A のシナリオを検証します。

### CUBIC (RFC 9438) {#cubic-rfc-9438}

`Cubic`（`core.net.quic.recovery.cc.cubic`）は `CUBIC_C = 0.4`、`CUBIC_BETA = 0.7`、高速収束係数 `CUBIC_FAST_CONV_FACTOR = 0.85` を用いて三次増加関数 `W_cubic(t) = C*(t-K)^3 + W_max`（`K = cbrt(W_max * (1 - β) / C)`）を実装します。[`cubic_surface`](#references)、[`cubic_typecheck`](#references)、[`rfc9438_cubic_traces`](#references) を参照してください。

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

`Bbr`（`core.net.quic.recovery.cc.bbr`）はウィンドウ付き配送レート推定（`BandwidthFilter`）と最小 RTT 推定（`RttFilter`）で駆動される `Startup` / `Drain` / `ProbeBw(ProbeBwPhase)` / `ProbeRtt` ステートマシンを実装し、RTT エポック単位の損失集計（`LOSS_THRESH_NUM / LOSS_THRESH_DEN = 2%`）によって `inflight_hi` を制限します。[`bbr_state_machine`](#references)、[`bbr_surface`](#references)、[`bbr_typecheck`](#references) を参照してください。

`Bbr.phase()` は所有された `BbrPhase` のスナップショットを返し、`estimated_bandwidth()` と `estimated_min_rtt()` が現在のフィルタ値を返します。`ProbeBw` の 8 ステップ周期は 6 回の `Cruise(0..=5)`、1 回の `Up`、1 回の `Down` を巡回します。`ProbeRtt` に入ると少なくとも 200 ミリ秒（`PROBE_RTT_DURATION`）そのフェーズを維持し、それ以降の確認応答で `ProbeBw(ProbeBwPhase.Cruise(0))` へ戻ります。

別のモジュール `core.net.quic.path_mtu` の `PmtuTracker` は RFC 8899 DPLPMTUD（`BASE_PLPMTU = 1200`、`MAX_PROBES = 3`、`RAISE_TIMER_SECS = 600`）を実装します。2 回のプローブ損失までは提案データグラムサイズを維持し、3 回目の損失で `PmtuState.ErrorDown` に遷移します。それ以前にプローブが確認応答されると確定 `plpmtu()` を引き上げます。`PmtuTracker` は独立したステートマシンであり、接続送信ポンプへはまだ直接組み込まれていません。

## ペーサー (§7.7) {#pacer-7-7}

`core.net.quic.pacer`（`core.net.quic` から再エクスポート）は、「cwnd が許容する」ことと「今すぐ送信する」ことを分離するトークンバケット方式のレート制限器を提供し、ボトルネックでのバースト起因キューイングを防ぎます。

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // burst ceiling and initial tokens
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

メソッド一覧（引数の順序はバイト数が先、`Instant` が後です。`check` はトークンを消費せず、`on_packet_sent` が消費します）。

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer       // starts full, rate 0 (unbounded)
Pacer.with_mss(mss_bytes: UInt64) -> Pacer       // capacity = 2 * mss_bytes
pacer.set_rate(rate_bps: UInt64)
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
pacer.on_packet_sent(bytes_sent: UInt64, now: Instant)
pacer.tokens() -> UInt64
pacer.rate_bps() -> UInt64
```

[`pacer_surface`](#references) および [`pacer_refill_progression`](#references) を参照してください。

## ACK 範囲 (§19.3.1) {#ack-ranges-19-3-1}

`core.net.quic.ack_ranges` は `AckRanges` を提供します。`AckRanges.empty()` は空のパケット番号集合を作成します。消費型操作 `insert_pn(pn)` は範囲を降順に保ち、隣接するエントリを統合します。重複挿入は集合を変化させません。たとえば 9、5、6、4、5 を挿入すると閉区間 `[9, 9]` と `[4, 6]` が得られます。

`contains(pn)` は所属判定、`largest()` は `Maybe<UInt64>` を返し、`is_valid()` は端点順序、区間の厳密な降順、および隣接区間間のギャップ 2 以上を検査します。`PnSpace.build_ack_frame(delay)` は受信済み区間のスナップショットを送信用に構築し、空集合の場合は `Maybe.None` を返します。[RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

## 参照 {#references}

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
