---
sidebar_position: 6
title: "Phục hồi QUIC (RFC 9002)"
description: "Phát hiện mất gói, ước lượng RTT, lùi PTO, các bộ điều khiển tắc nghẽn NewReno, CUBIC, BBR, điều tốc kiểu xô thẻ (token-bucket), khoảng ACK và DPLPMTUD."
status: partial
status_detail: "Phát hiện mất gói, theo dõi không gian PN, ước lượng RTT, khoảng ACK, các bộ điều khiển tắc nghẽn NewReno/CUBIC/BBR, điều tốc (pacing) và PmtuTracker có độ bao phủ tuân thủ một phần trên trình thông dịch trên core-tests/net/quic/{ack_ranges, recovery, recovery/rtt, recovery/cc/new_reno, pacer, path_mtu}; tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "4a02fd84d261d4de"
slug: "/vi/docs/stdlib/net/quic/recovery"
---

# Phục hồi QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` hiện thực phát hiện mất gói QUIC, ước lượng RTT, lập lịch PTO và điều khiển tắc nghẽn có thể cắm ghép, được bổ trợ bởi `core.net.quic.pacer` (RFC 9002 §7.7), `core.net.quic.ack_ranges` và `core.net.quic.path_mtu` (RFC 8899 DPLPMTUD).

| Mô-đun con | Đặc tả | Vai trò |
| --- | --- | --- |
| `core.net.quic.recovery.pn_space` | RFC 9002 §2–§3 | Theo dõi gói gửi/ACK `PnSpace` theo từng không gian và cấp phát PN đơn điệu |
| `core.net.quic.recovery.rtt` | RFC 9002 §5.3 | `RttEstimator` trung bình động lũy thừa có trọng số |
| `core.net.quic.recovery.loss_detection` | RFC 9002 §6 | Ngưỡng `LossDetection` và bộ định thời PTO |
| `core.net.quic.recovery.cc` | RFC 9002 §7 | Giao thức `CongestionCtrl` và các hằng số cửa sổ |
| `core.net.quic.recovery.cc.new_reno` | RFC 9002 §7 | Bộ điều khiển tham chiếu `NewReno` |
| `core.net.quic.recovery.cc.cubic` | RFC 9438 | Bộ điều khiển tắc nghẽn `Cubic` |
| `core.net.quic.recovery.cc.bbr` | draft-ietf-ccwg-bbr | Bộ điều khiển tắc nghẽn `Bbr` |
| `core.net.quic.pacer` | RFC 9002 §7.7 | `Pacer` kiểu xô thẻ (token-bucket) |
| `core.net.quic.path_mtu` | RFC 8899 | Máy trạng thái DPLPMTUD `PmtuTracker` độc lập |

## Bắt đầu nhanh {#quick-start}

Nạp các mẫu RTT vào `RttEstimator` theo RFC 9002 và kiểm tra RTT làm mượt cùng RTT tối thiểu:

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

## Không gian số thứ tự gói tin (`pn_space`) {#packet-number-spaces-pnspace}

Mỗi không gian mã hóa (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`, `PnSpaceKind.Application`) theo dõi độc lập các gói đã gửi, các khoảng ACK đã nhận, bộ đếm ECN và số thứ tự gói đơn điệu:

```verum
public type PnSpaceKind is Initial | Handshake | Application;

// Tất cả các trường đều là riêng tư và được truy cập qua các phương thức của `PnSpace`.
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

`PnSpace.next_packet_number()` cấp phát các số thứ tự gói tăng ngặt (`pn_monotonic_ok()` xác minh `next_pn > largest_acked_sent`). Khi các khóa Initial hoặc Handshake bị loại bỏ, `LossDetection.on_keys_discarded(kind)` gọi `PnSpace.discard()`, xóa sạch `sent_packets`, đặt lại `ack_ranges` và hủy các bộ định thời phục hồi của không gian đó.

## Bộ ước lượng RTT (§5.3) {#rtt-estimator-5-3}

`RttEstimator.new()` khởi tạo `smoothed_us = 333_000` (333 ms) và `rttvar_us = 166_500` (166.5 ms). Lần gọi `on_rtt_sample(latest_us, ack_delay_us)` đầu tiên đặt `smoothed_us = latest_us`, `rttvar_us = latest_us >> 1` và `min_rtt_us = latest_us`. Các mẫu tiếp theo cập nhật `min_rtt_us` và áp dụng EWMA theo RFC 9002 §5.3:

```text
adjusted = if latest >= min_rtt + ack_delay { latest - ack_delay } else { latest }
rttvar   = (3 * rttvar + |smoothed - adjusted|) / 4
smoothed = (7 * smoothed + adjusted) / 8
```

Các bộ truy cập `smoothed()`, `rttvar()`, `min_rtt()` và `latest()` trả về `Duration`; `has_first_sample()` báo cáo liệu đã có mẫu nào được ghi nhận hay chưa.

## Phát hiện mất gói và PTO (§6) {#loss-detection-and-pto-6}

Một gói tin chưa được xác nhận với `packet_number <= largest_acked` bị tuyên bố là mất khi một trong hai ngưỡng sau thỏa mãn:

1. **Ngưỡng gói tin:** `largest_acked - packet.packet_number >= K_PACKET_THRESHOLD` (`3`).
2. **Ngưỡng thời gian:** thời gian đã trôi qua kể từ `time_sent` ít nhất bằng `max((max(smoothed_rtt, latest_rtt) * 9) / 8, K_GRANULARITY_US)` (`K_GRANULARITY_US = 1_000` µs).

Hết thời gian chờ thăm dò (PTO):

```text
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Khi hết hạn bộ định thời, `on_timer` tăng `pto_count` (giới hạn tại `MAX_PTO_BACKOFF = 8`), gọi `cc.on_pto(now)`, nạp lại bộ định thời và trả về `Maybe.Some(space)` để phát các gói thăm dò. Việc xác nhận mới một gói kích thích ACK sẽ đặt lại `pto_count` về `0`.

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
        // Phát các gói thăm dò trong không gian số thứ tự gói được chỉ định.
    }
}
```

## Điều khiển tắc nghẽn (`CongestionCtrl`) {#congestion-control-congestionctrl}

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

`NewReno.new()`, `Cubic.new()` và `Bbr.new()` đều triển khai `CongestionCtrl`; hãy truyền chúng dưới dạng `&mut dyn CongestionCtrl` tới các phương thức của `LossDetection` và dưới dạng `&dyn CongestionCtrl` dùng chung tới `AssemblyBudget.from_caps`.

### `NewReno` (§7) {#newreno-7}

Các hằng số trong `core.net.quic.recovery.cc`: `MAX_DATAGRAM_SIZE = 1200`, `INITIAL_WINDOW_BYTES = 12000` (`10 * MAX_DATAGRAM_SIZE`), `MIN_WINDOW_BYTES = 2400` (`2 * MAX_DATAGRAM_SIZE`) và hệ số giảm một nửa khi mất gói `1/2`. Khởi động chậm cộng `acked_bytes` khi `cwnd < ssthresh`; mất gói giảm một nửa `cwnd` xuống tối thiểu là mức sàn `MIN_WINDOW_BYTES`, đặt `ssthresh = cwnd` và đi vào trạng thái phục hồi cho đến khi `exit_recovery_if_appropriate(acked_time_sent)` rời khỏi nó; tránh tắc nghẽn tăng `cwnd` thêm `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)`. `NewReno.window_min_ok()` kiểm tra bất biến mức sàn RFC 9002 §7.2.

### `Cubic` (RFC 9438) và `Bbr` {#cubic-rfc-9438-and-bbr}

- **`Cubic`** hiện thực tăng trưởng bậc ba theo RFC 9438 với `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` và `CUBIC_FAST_CONV_FACTOR = 0.85`.
- **`Bbr`** hiện thực `Startup`, `Drain`, `ProbeBw(ProbeBwPhase)` (chu trình 8 bước: sáu `Cruise(0..=5)`, một `Up`, một `Down`) và `ProbeRtt` (giữ ít nhất `PROBE_RTT_DURATION = 200` ms) sử dụng `BandwidthFilter` theo cửa sổ, `RttFilter` và hạch toán mất gói 2% theo kỷ nguyên RTT. Truy vấn trạng thái qua `phase()`, `estimated_bandwidth()` và `estimated_min_rtt()`.

## Điều tốc (`core.net.quic.pacer`) và DPLPMTUD (`core.net.quic.path_mtu`) {#pacing-core-net-quic-pacer-and-dplpmtud-core-net-quic-pathmtu}

`Pacer` tách biệt điều kiện cửa sổ tắc nghẽn khỏi việc truyền gói tin dồn dập:

```verum
// Tất cả các trường đều là riêng tư và được truy cập qua các phương thức của `Pacer`.
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

- Khởi tạo bằng `Pacer.new(capacity_bytes)` hoặc `Pacer.with_mss(mss_bytes)` (`capacity = 2 * mss_bytes`), cấu hình tốc độ qua `set_rate(rate_bps)` (`0` = không giới hạn), kiểm tra mức sẵn sàng mà không tiêu thụ thẻ qua `check(bytes_requested, now)` và ghi nợ số byte đã gửi qua `on_packet_sent(bytes_sent, now)`.
- `PmtuTracker` (`core.net.quic.path_mtu`) hiện thực RFC 8899 DPLPMTUD (`BASE_PLPMTU = 1200`, `ETHERNET_PLPMTU = 1452`, `JUMBO_PLPMTU = 9000`, `MAX_PLPMTU = 65527`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`). Nó giữ kích thước đề xuất qua hai gói thăm dò bị mất, chuyển sang `PmtuState.ErrorDown` ở lần mất liên tiếp thứ ba và nâng `plpmtu()` khi `on_probe_acked` thành công. `PmtuTracker` hiện là một máy trạng thái độc lập chưa được nối trực tiếp vào vòng bơm gửi dữ liệu của kết nối.

## `AckRanges` (§19.3.1) {#ackranges-19-3-1}

`core.net.quic.ack_ranges.AckRanges` theo dõi các số thứ tự gói đã nhận dưới dạng các khoảng đóng đã gộp, giảm dần ngặt với khe hở ≥ 2. `AckRanges.empty().insert_pn(pn)` chèn và hợp nhất các số liền kề (các số trùng lặp có tính lũy đẳng); `contains(pn)`, `largest() -> Maybe<UInt64>` và `is_valid() -> Bool` kiểm tra tập hợp, còn `PnSpace.build_ack_frame(delay)` dựng khung đường truyền (trả về `Maybe.None` khi rỗng).

## Xem thêm {#see-also}

- [Tổng quan `core.net.quic`](/vi/docs/stdlib/net/quic/) — bản đồ mô-đun và trạng thái tuân thủ.
- [Các khung QUIC](/vi/docs/stdlib/net/quic/frames) — bố cục đường truyền khung `ACK` và các vị từ kích thích ACK.
- [Các gói tin QUIC](/vi/docs/stdlib/net/quic/packets) — cắt ngắn số thứ tự gói tin và khôi phục.
