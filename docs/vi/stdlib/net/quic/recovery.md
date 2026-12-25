---
sidebar_position: 6
title: Phục hồi QUIC (RFC 9002)
description: Phát hiện mất gói, ước lượng RTT, lùi PTO và các bộ điều khiển tắc nghẽn NewReno / CUBIC / BBR.
locale: "vi"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "562b54aa64236d7d"
slug: "/vi/docs/stdlib/net/quic/recovery"
---

# Phục hồi QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` cài đặt cơ chế phát hiện mất gói và điều khiển tắc nghẽn
của QUIC. Mô-đun được chia thành ba mối quan tâm:

- **Phát hiện mất gói** — quyết định những gói đã gửi nào bị coi là mất.
- **Ước lượng RTT** — RTT làm mịn + phương sai + RTT tối thiểu.
- **Điều khiển tắc nghẽn** — ngân sách byte khả dụng và điều tốc.

Cấu trúc mô-đun phản ánh trực tiếp đặc tả:

| Tệp | Đặc tả | Vai trò |
|------|------|------|
| `recovery/pn_space.vr` | §2-§3 | Trạng thái `PnSpace` theo từng không gian, theo dõi gói gửi/ACK |
| `recovery/rtt.vr` | §5.3 | Bộ ước lượng RTT theo trung bình động lũy thừa có trọng số |
| `recovery/loss_detection.vr` | §6 | Bộ đếm thời gian PTO + phát hiện gói mất |
| `recovery/cc/mod.vr` | §7 | Giao thức `CongestionCtrl` + các hằng số cửa sổ |
| `recovery/cc/new_reno.vr` | §7 | Thuật toán bắt buộc của RFC 9002 |
| `recovery/cc/cubic.vr` | RFC 9438 | Bộ điều khiển tùy chọn |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | Bộ điều khiển tùy chọn |

## Không gian số thứ tự gói {#packet-number-space}

Mỗi không gian số thứ tự gói (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`,
`PnSpaceKind.Application`) vận hành việc theo dõi số thứ tự gói và ACK độc lập
trong `PnSpace` (`core.net.quic.recovery.pn_space`):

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

`PnSpace.next_packet_number()` cấp phát các số thứ tự gói tăng nghiêm ngặt
và kiểm tra `pn_monotonic_ok()` (`next_pn > largest_acked_sent`). Định lý V4
([`v4_pn_monotonic_theorem`](#references)) xác minh rằng việc tăng `next_pn` bảo
toàn tính đơn điệu nghiêm ngặt trên từng không gian.

Khi một giai đoạn bắt tay hoàn tất (Initial → Handshake, Handshake →
Application), `LossDetection.on_keys_discarded(kind)` gọi `PnSpace.discard()` —
đặt `discarded = true`, xóa `sent_packets`, đặt lại `ack_ranges` về
`AckRanges.empty()`, và xóa trạng thái bộ đếm thời gian của không gian đó —
trong khi máy trạng thái kết nối hủy các khóa bảo vệ gói tương ứng.

## Bộ ước lượng RTT (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:   UInt64,
    smoothed_us: UInt64,
    rttvar_us:   UInt64,
    min_rtt_us:  UInt64,
    has_sample:  Bool,
};
```

Trạng thái khởi tạo (`RttEstimator.new()`): `smoothed_us = 333_000` (333 ms) và
`rttvar_us = 166_500` (166.5 ms). Lần gọi `on_rtt_sample(latest_us,
ack_delay_us)` đầu tiên đặt `smoothed_us = latest_us`, `rttvar_us = latest_us >>
1`, và `min_rtt_us = latest_us`. Các mẫu tiếp theo cập nhật `min_rtt_us` và áp
dụng EWMA chuẩn:

```
adjusted = if latest >= min_rtt + ack_delay then latest - ack_delay else latest
rttvar   = 3/4 * rttvar   + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

Các hàm đọc `smoothed()`, `rttvar()`, `min_rtt()` và `latest()` chuyển đổi các
trường micrô giây sang `Duration`; `has_first_sample()` cho biết đã ghi nhận mẫu
nào hay chưa. Xem [`rtt_ewma_progression`](#references).

## Phát hiện mất gói (§6) {#loss-detection-6}

Hai tín hiệu đánh dấu một gói chưa được xác nhận có `packet_number <= largest_acked`
là bị mất:

1. **Ngưỡng gói:** `largest_acked - packet.packet_number >=
   K_PACKET_THRESHOLD` (`K_PACKET_THRESHOLD = 3`).
2. **Ngưỡng thời gian:** thời gian trôi qua kể từ `packet.time_sent` tối thiểu là
   `max((max(smoothed_rtt, latest_rtt) * K_TIME_THRESHOLD_NUM) /
   K_TIME_THRESHOLD_DEN, K_GRANULARITY_US)` với `K_TIME_THRESHOLD_NUM = 9`,
   `K_TIME_THRESHOLD_DEN = 8` và `K_GRANULARITY_US = 1_000` (1 ms).

PTO (Probe Timeout — hết thời gian thăm dò) kích hoạt khi không có ACK nào đến
trong cửa sổ RTT kỳ vọng:

```
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Khi hết hạn bộ đếm thời gian, `on_timer` tăng `pto_count` (chặn trên ở
`MAX_PTO_BACKOFF = 8`), thông báo cho bộ điều khiển tắc nghẽn qua `cc.on_pto(now)`,
kích hoạt lại bộ đếm thời gian và trả về `Maybe.Some(kind)` cho không gian cần
phát các gói thăm dò (chẳng hạn khung `PING`). Bất kỳ ACK nào mới xác nhận một
gói yêu cầu ACK đều đặt lại `pto_count = 0`.

API (phía gọi bên ngoài xây dựng danh sách dải ACK qua `AckRanges.empty().insert_pn(...)`
và truyền `ranges.as_list()` vào `on_ack_received`; các trường của `SentPacketInfo`
là riêng tư trong `core.net.quic.recovery.pn_space`, và `on_packet_sent` được
`core.net.quic` điều phối thông qua `SentPacketInfo.from_sent_frames`):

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
    // gửi (các) gói thăm dò trong `space`
}
```

Xem [`loss_detection_surface`](#references) và
[`loss_detection_pto`](#references).

## Giao thức điều khiển tắc nghẽn {#congestion-control-protocol}

Cả ba bản cài đặt đều thỏa mãn giao thức `CongestionCtrl` trong
`core.net.quic.recovery.cc`:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32,
                       rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;          // ngân sách byte khả dụng
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;     // byte/giây; 0 = không giới hạn
};
```

`core.net.quic.connection_sm` khởi tạo `NewReno` theo mặc định. `NewReno.new()`,
`Cubic.new()` và `Bbr.new()` đều cài đặt `CongestionCtrl` và có thể được truyền
trực tiếp dưới dạng `&mut dyn CongestionCtrl` cho `LossDetection` và
`AssemblyBudget.from_caps`.

### NewReno (§7) {#newreno-7}

Các hằng số trong `core.net.quic.recovery.cc`:

```
MAX_DATAGRAM_SIZE         = 1200
INITIAL_WINDOW_BYTES      = 10 * MAX_DATAGRAM_SIZE = 12000
MIN_WINDOW_BYTES          = 2 * MAX_DATAGRAM_SIZE  = 2400
LOSS_REDUCTION_FACTOR_NUM = 1
LOSS_REDUCTION_FACTOR_DEN = 2
```

Các trạng thái: **slow start** tăng `cwnd += acked_bytes` theo mỗi ACK khi
`cwnd < ssthresh`. Khi mất gói, `cwnd` giảm một nửa với mức sàn là
`MIN_WINDOW_BYTES`, đặt `ssthresh = cwnd` và đi vào trạng thái **recovery** (bỏ
qua các lần cắt giảm lặp lại cho đến khi vòng lặp phục hồi bên ngoài gọi
`exit_recovery_if_appropriate(acked_time_sent)`). Khi đã thoát khỏi recovery,
**congestion avoidance** tăng `cwnd` thêm
`max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)` theo mỗi ACK. `on_pto` không
làm thay đổi `cwnd`; tắc nghẽn dai dẳng đi qua `on_packets_lost`.

`NewReno.window_min_ok()` kiểm tra `cwnd >= MIN_WINDOW_BYTES`. Định lý V5
([`v5_newreno_window_theorem`](#references)) xác minh rằng `cwnd >=
MIN_WINDOW_BYTES` luôn đúng qua bước khởi tạo và phép chia đôi. Các KAT theo
vết ([`new_reno_state_machine`](#references),
[`rfc9002_newreno_traces`](#references)) kiểm thử các kịch bản ở Phụ lục A của
RFC 9002.

### CUBIC (RFC 9438) {#cubic-rfc-9438}

`Cubic` (`core.net.quic.recovery.cc.cubic`) cài đặt hàm tăng trưởng lập phương
với `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` và hệ số hội tụ nhanh
`CUBIC_FAST_CONV_FACTOR = 0.85`: `W_cubic(t) = C*(t-K)^3 + W_max` trong đó
`K = cbrt(W_max * (1 - β) / C)`. Xem [`cubic_surface`](#references),
[`cubic_typecheck`](#references) và [`rfc9438_cubic_traces`](#references).

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

`Bbr` (`core.net.quic.recovery.cc.bbr`) cài đặt máy trạng thái `Startup` /
`Drain` / `ProbeBw(ProbeBwPhase)` / `ProbeRtt` được dẫn dắt bởi ước lượng tốc
độ phân phối theo cửa sổ (`BandwidthFilter`) và RTT tối thiểu (`RttFilter`),
cộng với thống kê mất gói theo kỷ nguyên RTT (`LOSS_THRESH_NUM / LOSS_THRESH_DEN
= 2%`) để chặn trần `inflight_hi`. Xem [`bbr_state_machine`](#references),
[`bbr_surface`](#references) và [`bbr_typecheck`](#references).

`Bbr.phase()` trả về ảnh chụp `BbrPhase` thuộc quyền sở hữu; `estimated_bandwidth()`
và `estimated_min_rtt()` phơi bày các giá trị bộ lọc hiện tại. Trong `ProbeBw`,
chu kỳ hệ số khuếch đại 8 bước đi qua sáu vị trí `Cruise(0..=5)`, một vị trí
`Up` và một vị trí `Down`. Khi thăm dò băng thông bước vào `ProbeRtt`, bộ điều
khiển giữ pha đó tối thiểu 200 mili giây (`PROBE_RTT_DURATION`). Một xác nhận
tại hoặc sau khoảng thời gian đó sẽ đưa nó trở lại `ProbeBw(ProbeBwPhase.Cruise(0))`.

Một `PmtuTracker` riêng biệt trong `core.net.quic.path_mtu` cài đặt DPLPMTUD
theo RFC 8899 (`BASE_PLPMTU = 1200`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`).
Nó giữ kích thước datagram đề xuất qua hai lần mất gói thăm dò và chuyển sang
`PmtuState.ErrorDown` ở lần mất thứ ba; việc xác nhận gói thăm dò trước giới
hạn đó sẽ nâng giá trị `plpmtu()` đã xác nhận. `PmtuTracker` là một máy trạng
thái độc lập và chưa được nối trực tiếp vào vòng bơm gửi của kết nối.

## Bộ điều tốc (§7.7) {#pacer-7-7}

`core.net.quic.pacer` (được tái xuất bởi `core.net.quic`) cung cấp bộ giới hạn
tốc độ theo xô thẻ (token-bucket) nhằm tách biệt giữa "cwnd cho phép" và "gửi
ngay lập tức" để ngăn tình trạng xếp hàng do gửi dồn cục tại nút cổ chai.

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // trần đột biến và số token ban đầu
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

Các phương thức (lưu ý thứ tự tham số — byte trước, rồi đến `Instant`; `check`
không tiêu thụ token, còn `on_packet_sent` rút cạn chúng):

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer       // khởi tạo đầy, tốc độ 0 (không giới hạn)
Pacer.with_mss(mss_bytes: UInt64) -> Pacer       // dung lượng = 2 * mss_bytes
pacer.set_rate(rate_bps: UInt64)
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
pacer.on_packet_sent(bytes_sent: UInt64, now: Instant)
pacer.tokens() -> UInt64
pacer.rate_bps() -> UInt64
```

Xem [`pacer_surface`](#references) và
[`pacer_refill_progression`](#references).

## Dải ACK (§19.3.1) {#ack-ranges-19-3-1}

`core.net.quic.ack_ranges` cung cấp `AckRanges`. `AckRanges.empty()` tạo một
tập hợp số thứ tự gói rỗng. Thao tác tiêu thụ `insert_pn(pn)` duy trì các dải
theo thứ tự giảm dần và gộp các mục liền kề. Việc chèn một phần tử trùng lặp sẽ
giữ nguyên tập hợp. Ví dụ: chèn 9, 5, 6, 4 và 5 tạo ra các đoạn đóng `[9, 9]` và
`[4, 6]`.

`contains(pn)` kiểm tra tính thuộc tập, `largest()` trả về `Maybe<UInt64>`, và
`is_valid()` kiểm tra thứ tự hai đầu mút, thứ tự giảm nghiêm ngặt giữa các đoạn
và khoảng cách tối thiểu bằng 2 giữa hai đoạn lân cận. `PnSpace.build_ack_frame(delay)`
lấy ảnh chụp các đoạn đã nhận để truyền đi; tập hợp rỗng trả về `Maybe.None`.
[RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

## Tài liệu tham chiếu {#references}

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
