---
sidebar_position: 6
title: "QUIC リカバリ (RFC 9002)"
description: "損失検出、RTT 推定、PTO バックオフ、および NewReno / CUBIC / BBR 輻輳制御器。"
locale: "ja"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "46a141128593e827"
slug: "/ja/docs/stdlib/net/quic/recovery"
---

# QUIC リカバリ — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` は QUIC の損失検出および輻輳制御の規律を実装します。
次の 3 つの関心事に分割されます。

- **損失検出** — どの送信済みパケットが失われたかを判定する。
- **RTT 推定** — 平滑化 RTT + 分散 + 最小 RTT。
- **輻輳制御** — 利用可能バイト数バジェットとペーシング。

モジュール構成は仕様を反映しています：

| ファイル | 仕様 | 役割 |
|----------|------|------|
| `recovery/pn_space.vr` | §2-§3 | 空間ごとの PN 状態、利用可能セット |
| `recovery/rtt.vr` | §5.3 | 指数重み付き RTT 推定器 |
| `recovery/loss_detection.vr` | §6 | PTO タイマー + 損失パケット検出 |
| `recovery/cc/mod.vr` | §7 | `CongestionCtrl` プロトコル |
| `recovery/cc/new_reno.vr` | §7 | RFC 9002 必須アルゴリズム |
| `recovery/cc/cubic.vr` | RFC 9438 | オプションの制御器 |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | オプションの制御器 |

## パケット番号空間 {#packet-number-space}

各 PN 空間（Initial、Handshake、Application）は独立した損失検出および CC 状態を実行します。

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

V4 定理 ([`v4_pn_monotonic_theorem`](#references)) は、`next_pn > largest_acked` と、
1 ずつの増加が空間ごとに厳密であることを証明します。

ステージが終了すると（ServerHello 時の Initial → Handshake、Finished / HANDSHAKE_DONE 時の
Handshake → Application）、古い空間は *破棄（discard）* されます。すなわち、鍵はゼロクリアされ、
未確認パケットマップはドロップされ、その PN を持つ後続パケットは暗黙のうちに無視されます。

## RTT 推定器 (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:     UInt64,
    smoothed_us:   UInt64,
    rttvar_us:     UInt64,
    min_rtt_us:    UInt64,
    has_sample:    Bool,
};
```

初期状態 (`kInitialRtt`): smoothed = 333 ms、rttvar = 166 ms。
最初のサンプルが両方を直接上書きします。以降のサンプルには標準の EWMA を適用します。

```
rttvar   = 3/4 * rttvar  + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

ここで `adjusted = max(min_rtt, latest - ack_delay)` です。
[`rtt_ewma_progression`](#references) を参照してください。

## 損失検出 (§6) {#loss-detection-6}

2 つのシグナルがパケットを損失としてマークします。

1. **しきい値:** PN ≥ `pkt.pn + kPacketThreshold` を持つより新しいパケットが
   確認応答された場合（デフォルト `kPacketThreshold = 3`）。
2. **時間しきい値:** `now - pkt.time_sent > max(kTimeThreshold * max(smoothed_rtt, latest_rtt), kGranularity)`
   ただし `kTimeThreshold = 9/8`。

PTO（Probe Timeout）は、期待される RTT ウィンドウ内に ACK が到着しなかったときに発火します。

```
pto_timeout = smoothed_rtt + max(4 * rttvar, kGranularity) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

発火時、送信者は 1 つまたは 2 つのプローブパケット（ACK を誘発するため少なくとも 1 つの `PING`
フレーム）を送出し、`pto_count` をインクリメントして再アームします。いずれかの ACK を受信すると
`pto_count = 0` にリセットされます。

API：

```verum
mount core.net.quic.recovery.loss_detection.{LossDetection};
mount core.net.quic.recovery.pn_space.{SentPacketInfo};

let mut ld = LossDetection.new();
ld.on_packet_sent(PnSpace.Application, pn, SentPacketInfo { ... });
let processed = ld.on_ack_received(PnSpace.Application, &ack_frame)?;
if let Some(probe) = ld.on_timer(now) {
    // プローブパケットを送信
}
```

[`loss_detection_surface`](#references) および
[`loss_detection_pto`](#references) を参照してください。

## 輻輳制御プロトコル {#congestion-control-protocol}

3 つの実装はすべて共通のインターフェースを満たします。

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32,
                       rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;          // 利用可能バイト数バジェット
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;     // バイト/秒
    fn bytes_in_flight(&self) -> UInt32;
};
```

選択は `QuicConfig.with_new_reno()` / `with_cubic()` / `with_bbr()` を通じて行います。
デフォルトは NewReno です。

### NewReno (§7) {#newreno-7}

定数：

```
MAX_DATAGRAM_SIZE    = 1200
kInitialWindow       = 10 * MAX_DATAGRAM_SIZE = 12000
kMinimumWindow       = 2 * MAX_DATAGRAM_SIZE = 2400
kLossReductionFactor = 0.5
```

状態：**スロースタート**では最初の損失または PTO まで ACK ごとに `cwnd += acked_bytes` で増加し、
その後 **輻輳回避**に切り替わって `cwnd += acked_bytes * max_datagram_size / cwnd` となります。
どの状態でも損失が発生すると `cwnd` は半減し、`kMinimumWindow` が下限となります。

V5 定理 ([`v5_newreno_window_theorem`](#references)) は、すべての状態遷移にわたって
`cwnd ≥ kMinimumWindow` が成り立つことを証明します。トレーサ KAT
([`new_reno_state_machine`](#references)、[`rfc9002_newreno_traces`](#references)) は、
RFC 9002 Appendix A のシナリオをバイト単位でリプレイします。

### CUBIC (RFC 9438) {#cubic-rfc-9438}

β = 0.7 の 3 次成長関数です。`W_cubic(t) = C*(t-K)^3 + W_max`、ただし
`K = cbrt(W_max * (1-β) / C)` かつ `C = 0.4` です。[`cubic_surface`](#references)、
[`cubic_typecheck`](#references)、[`rfc9438_cubic_traces`](#references) を参照してください。

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

配信レート計測によって駆動される Probe-BW / Probe-RTT / Startup 状態機械です。
[`bbr_state_machine`](#references)、[`bbr_surface`](#references)、
[`bbr_typecheck`](#references) を参照してください。

`Bbr.phase()` は所有されたスナップショットを返します。`ProbeBw` 中、ゲインサイクルは
6 つの巡航（cruise）位置、1 つの上昇（up）位置、1 つの下降（down）位置を巡回します。
帯域幅プロービングが `ProbeRtt` に入ると、制御器はそのフェーズを少なくとも 200 ミリ秒間
維持します。その間隔以降に確認応答が届くと、最初の巡航位置に戻ります。

独立した `PmtuTracker` は 2 回の損失にわたり提案されたデータグラムサイズを保持します。
3 回目の損失で探索が終了します。その上限に達する前に未処理プローブの確認応答を受けると、
確定されたパス MTU が引き上げられます。

## ペーサー (§7.7) {#pacer-7-7}

トークンバケット式のレートリミッタにより、「cwnd が許可する」ことと「今すぐ送信する」ことが
切り離されます。ボトルネックでのバースト駆動キューイングを防止します。

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // バースト上限かつ初期トークン数
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

サーフェス、および引数の**順序**（バイト数が先、時刻が後）を示します。`next_send` はありません：

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer      // 満杯状態で開始、レート 0
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
```

[`pacer_surface`](#references) および
[`pacer_refill_progression`](#references) を参照してください。

## ACK 範囲 (§19.3.1) {#ack-ranges-19-3-1}

`AckRanges.empty()` は空のパケット番号集合を作成します。消費型操作 `insert_pn(pn)` は
範囲を降順に保ち、隣接するエントリをマージします。重複値の挿入は集合をそのまま維持します。
たとえば、9, 5, 6, 4, 5 を順に挿入すると、閉区間 [9, 9] と [4, 6] が生成されます。

`contains(pn)` は所属を判定します。`is_valid()` は端点の順序、区間の降順、および隣接区間間の
ギャップをチェックします。`PnSpace.build_ack_frame(delay)` は送信用に受信済み区間の
スナップショットを取得します。空の集合は `Maybe.None` を返します。
[RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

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
