---
sidebar_position: 1
title: core.net.quic — Giao vận QUIC v1
description: Triển khai thuần Verum cho RFC 9000 / 9001 / 9002 với các bất biến kiểu tinh chỉnh và kiến trúc bơm đồng thời có cấu trúc.
locale: "vi"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "a99d31014f2a664f"
slug: "/vi/docs/stdlib/net/quic"
---

# `core.net.quic` — Giao vận QUIC v1 {#core-net-quic-quic-v1-transport}

Một bản triển khai thuần Verum cho QUIC phiên bản 1 bao phủ các đặc tả
giao vận, mật mã học và khôi phục:

| Đặc tả | Tên | Phạm vi |
|--------|-----|---------|
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: Giao vận Đa luồng và Bảo mật trên nền UDP | Đóng khung gói tin, luồng, điều khiển luồng, xác thực đường dẫn, xoay vòng CID |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Sử dụng TLS để Bảo mật QUIC | Bảo vệ gói tin Initial / Handshake / 1-RTT, cập nhật khóa |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | Phát hiện Mất mát và Điều khiển Tắc nghẽn QUIC | Hạch toán gói tin gợi ACK, PTO, NewReno, CUBIC, BBR |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Lược đồ Ưu tiên Mở rộng cho HTTP | Được sử dụng bởi `core.net.h3.priority` |
| [RFC 8999 §15](https://datatracker.ietf.org/doc/html/rfc8999) | Các Thuộc tính Độc lập Phiên bản của QUIC | Các hằng số `version.vr` và xử lý GREASE |

Ngăn xếp hoàn toàn khép kín: không phụ thuộc C, không lối thoát nội tại
(intrinsic escape hatch). `core.net.quic.transport` trừu tượng hóa trên một
socket UDP, và `core.net.quic.connection_sm` điều phối máy trạng thái theo từng
kết nối thông qua các actor trong phạm vi `nursery` sao cho TX, RX và bộ định giờ
phát hiện mất mát không thể sống lâu hơn kết nối (quy tắc đồng thời có cấu trúc
của Verum, đặc tả §4.4).

## Bản đồ mô-đun {#module-map}

Mô-đun được tổ chức theo ranh giới các phần của RFC. Mỗi mô-đun đều có một
[ngân sách bất biến](#refinement-contracts): khi hệ thống kiểu có thể biểu diễn
một thuộc tính an toàn, nó thực hiện điều đó thông qua tinh chỉnh — các cột này
là các điểm giải tỏa (discharge pointer) đã được biên dịch của `verum verify`.

| Thành phần | Mô-đun | Kiểu chính |
|------------|--------|------------|
| Quản lý phiên bản | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `is_supported`, `is_greased` |
| ID kết nối | `core.net.quic.connection_id` | `ConnectionId { bytes: [Byte; ≤ 20] }`, `CidError` |
| Nhóm CID | `core.net.quic.cid_pool` | `CidPool`, `CidIssuer`, luồng NEW/RETIRE |
| Tầng gói tin | `core.net.quic.packet` | `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Bộ mã hóa/giải mã khung | `core.net.quic.frame` | `Frame` (27 biến thể), `decode_frame`, `encode_frame` |
| Dải ACK | `core.net.quic.ack_ranges` | `AckRanges{ranges: List<Range> refined}` — không giao nhau, giảm dần |
| Tham số giao vận | `core.net.quic.transport_params` | `TransportParams` (RFC §18), `encode`, `decode` |
| Mật mã | `core.net.quic.crypto` | AEAD Initial/Handshake/1-RTT, bảo vệ tiêu đề, thẻ toàn vẹn Retry |
| Xác thực đường dẫn | `core.net.quic.path` | `PathManager`, PATH_CHALLENGE / PATH_RESPONSE, chống khuếch đại |
| Lập lịch đường dẫn | `core.net.quic.multipath` | `PathSet`, `PathId`, `WeightedScheduler` |
| Máy trạng thái luồng | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Máy trạng thái kết nối | `core.net.quic.connection_sm` | Các pha có định kiểu (`Initial → Handshake → OneRtt → Closing`) |
| Đặt lại phi trạng thái | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet` |
| Mất mát & khôi phục | `core.net.quic.recovery` | `LossDetector`, lấy mẫu RTT, lập lịch PTO |
| Điều khiển tắc nghẽn | `core.net.quic.recovery.cc.{new_reno,cubic,bbr}` | Giao thức `CongestionCtrl` + ba thuật toán cụ thể |
| Cập nhật khóa (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, giới hạn bí mật/toàn vẹn |
| Điều tốc (RFC 9002 §7.7) | `core.net.quic.pacer` | `Pacer` thùng token, `PacerDecision` |
| Bộ định giờ nhàn rỗi (§10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker` |
| Token địa chỉ (§8.1.3) | `core.net.quic.address_token` | `Token` mờ, được niêm phong AES-GCM |
| Bơm giao vận / UDP | `core.net.quic.transport` | `UdpTransport`, `SimNetwork`, `ConnectionPump` |
| Giao diện bậc cao | `core.net.quic.api` | `QuicClient`, `QuicServer`, các lớp dựng hướng người dùng |
| Khả năng quan sát | `core.net.quic.stats`, `core.net.quic.stats_prometheus` | Bộ đếm, định dạng xuất |

`WeightedScheduler.next_path(&paths)` trả về `Maybe<PathId>`. Nó chọn đường dẫn
hợp lệ có tỷ lệ giữa số lần được chọn trước đó và trọng số thấp nhất. Trường hợp
bằng nhau tuân theo thứ tự đường dẫn. Một bộ lập lịch dùng chung đếm mỗi lần
chọn trước khi lần gọi tiếp theo chọn đường dẫn. Các đường dẫn đã thu hồi và
đường dẫn có trọng số bằng không sẽ bị bỏ qua. Tập đường dẫn hợp lệ rỗng sẽ
trả về `Maybe.None`.

## Kiến trúc {#architecture}

Trên mỗi kết nối, QUIC chạy ba tác vụ đồng thời. Bộ bơm thuần Verum mô hình
hóa chúng như các actor cộng tác bên trong một phạm vi `nursery` duy nhất —
không gì khác có thể tồn tại lâu hơn kết nối một cách hợp lệ, đó chính là
cơ sở giúp chứng minh đồng thời có cấu trúc hoàn tất.

```text
┌──────────────────────── QuicConnection<Established> ───────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ loss-detection timer │◀─── callback PTO / OnAck        │
│                    └──────────┬───────────┘                                 │
│                               │                                              │
│                               ▼                                              │
│    app writes ──▶ ┌─────────────────┐   điều tốc ┌───────────────┐          │
│                   │  TX: pump        │──────────▶│ UdpTransport   │          │
│                   │  ┌─ gộp gói ─────│            │ .send(dgram)   │          │
│                   │  ├─ bảo vệ t.đề  │            └───────────────┘          │
│                   │  ├─ niêm phong   │                                       │
│                   │  └─ build_packet │            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport   │          │
│                                                   │ .recv()        │          │
│                                                   └───────┬────────┘          │
│                                                           │                    │
│                    ┌─────────────────┐                   │                    │
│    app reads ◀── ──│  RX: pump        │◀─── datagram ────┘                    │
│                   │  ┌─ mở tiêu đề   │                                       │
│                   │  ├─ mở AEAD      │                                       │
│                   │  ├─ giải mã khung│                                       │
│                   │  └─ điều phối SM │                                       │
│                   └────────┬─────────┘                                       │
│                            │                                                  │
│                            ▼                                                  │
│          Connection SM (định kiểu) ──▶ FC luồng ──▶ {MAX_DATA, MAX_STREAM_DATA}│
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

Ba cam kết thiết kế định hình mọi tầng:

1. **Bất biến kiểu tinh chỉnh** ở bất cứ nơi nào máy có thể kiểm tra (§4.6
   dải ACK, §8.1.3 chống khuếch đại, §5.1.1 giới hạn CID hoạt động,
   RFC 9002 §7.2 sàn cwnd). Mọi vi phạm đều thất bại ngay tại hàm khởi tạo,
   không phải ở phía đối tác.
2. **Chuyển pha có định kiểu** (`Initial → Handshake → OneRtt →
   Closing`) được mã hóa làm tham số kiểu của máy trạng thái kết nối —
   trình biên dịch nghiêm cấm gửi các khung 1-RTT trước khi quá trình bắt tay
   hoàn tất.
3. **Không chia sẻ trạng thái khả biến bên ngoài một `nursery` duy nhất**. Hàng
   đợi TX, bộ điều phối RX và bộ định giờ phát hiện mất mát là anh em trong
   phạm vi của kết nối; việc hủy kết nối sẽ hủy cả ba một cách nguyên tử.

### Nhận luồng và xoay vòng ID kết nối {#receiving-streams-and-rotating-connection-ids}

`RecvStream.read()` trả về tiền tố liên tiếp bắt đầu từ byte chưa đọc tiếp
theo và một cờ cho biết liệu nó đã chạm tới kích thước cuối cùng hay chưa. Một
khoảng trống sẽ giữ lại các byte đến sau trong bộ đệm. Các phân mảnh chồng lấn
và lặp lại chỉ chuyển giao mỗi byte một lần, kể cả khi một phân mảnh mới nối
liền hai đoạn đã đệm.

`CidPool.on_new_connection_id(...)` kiểm tra giới hạn hoạt động sau khi tính
toán các lượt thu hồi được đề xuất. Một lần tiếp nhận thành công trả về các
số thứ tự cần thu hồi. Một lần tiếp nhận bị từ chối bảo toàn các ID đang hoạt
động và mức đánh dấu thu hồi.

## Hợp đồng tinh chỉnh {#refinement-contracts}

Mười bất biến (V1–V10) dẫn dắt đảm bảo tính đúng đắn của giao thức QUIC — loại
trừ lẫn nhau giữa các phiên bản, cận độ dài ID kết nối, tính đơn điệu của dải
ACK, tính đơn điệu của số hiệu gói tin, sàn cửa sổ NewReno, giới hạn CID hoạt
động, tỷ lệ chống khuếch đại, tính hợp lệ và cận của địa chỉ đối tác trong tham
số giao vận, và xác thực chuỗi X.509. Mỗi bất biến được mã hóa trong các kiểu
và được giải tỏa bởi `verum verify`:

| # | Bất biến | Mô-đun | Tệp định lý |
|---|----------|--------|-------------|
| V1 | Các hằng số phiên bản loại trừ lẫn nhau | `version` | `v1_version_theorem.vr` |
| V2 | `ConnectionId.bytes.len() ∈ [0, 20]` | `connection_id` | `v2_cid_len_theorem.vr` |
| V3 | `AckRanges` không giao nhau, giảm dần nghiêm ngặt, gap ≥ 2 | `ack_ranges` | `v3_ackranges_theorem.vr` |
| V4 | `next_pn > largest_acked_sent` (tính đơn điệu PN) | `recovery.pn_space` | `v4_pn_monotonic_theorem.vr` |
| V5 | `cwnd ≥ 2·MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `recovery.cc.new_reno` | `v5_newreno_window_theorem.vr` |
| V6 | `active_cid_count ≤ active_connection_id_limit` | `cid_pool` | `v6_cid_cap_theorem.vr` |
| V7 | `sent ≤ 3 · received` trước khi đường dẫn được xác thực | `path` | `v7_anti_amp_theorem.vr` |
| V8 | Tham số giao vận peer_addr hợp lệ (IPv4/IPv6) | `transport_params` | `v8_peer_addr_theorem.vr` |
| V9 | Cận tham số giao vận (§18.2) | `transport_params` | `v9_transport_params_theorem.vr` |
| V10 | Bộ định giờ nhàn rỗi đơn điệu | `idle_timeout` | `v10_idle_monotonic_theorem.vr` |

Chạy `verum audit --framework-axioms` trên một dự án nhập bắc cầu `core.net.quic`
để xem toàn bộ ranh giới tin cậy của các chứng minh này; mọi trích dẫn bên ngoài
của từng định lý (số RFC, bộ chứng minh định lý được tham vấn) đều hiển thị
trong cuộc kiểm toán đó.

## Sử dụng lớp giao diện bậc cao {#using-the-high-level-facade}

`core.net.quic.api` xuất ra các lớp dựng tùy chọn điểm cuối và các kiểu tay
nắm luồng `QuicApiStream`, `QuicSendStream` và `QuicRecvStream`.
`QuicApiStream.into_halves()` bảo toàn ID luồng trên cả hai nửa.

Cả hai lớp dựng tùy chọn đều cung cấp `transport_params()`, một góc nhìn chỉ đọc
về các giới hạn nhận mà điểm cuối cục bộ quảng bá. Máy khách quảng bá cửa sổ
kết nối 1 MiB và máy chủ quảng bá 10 MiB. Các tham số đã xác thực của đối tác
thiết lập hạn mức ban đầu cho bên gửi.

Giao diện máy khách báo lỗi `QuicClientError.Handshake` sau khi phân giải tên
thành công. Giao diện máy chủ báo lỗi `QuicServerError.Bind`. Để biết cách mã hóa
quảng bá cục bộ, xem [Tham số giao vận QUIC](/vi/docs/stdlib/net/quic/transport-params).

Ở tầng UDP, `RealUdpTransport.bind` gắn kết một địa chỉ socket và
`local_addr()` trả về cổng được gán, kể cả khi hàm gọi yêu cầu cổng số không.
Mỗi lần gọi `recv()` thành công trả về một datagram hoàn chỉnh. Dùng
`bytes()`, `peer_address()` và `ecn()` trên kết quả. Một datagram lớn hơn
`max_datagram_size()` sẽ phát sinh `TransportError.TooLarge`. Gọi `close()`
sẽ tiêu thụ điểm cuối và giải phóng cổng của nó.

`ServerListener.bind` chia sẻ một điểm cuối UDP đã gắn kết cho các kết nối của nó.
Gọi `receive_one().await` để xử lý một datagram. Một gói Initial máy khách đã
xác thực sẽ tạo ra một kết nối khi còn dung lượng. ACK của nó xuất phát từ
cổng đã gắn kết của bộ lắng nghe. Các gói Initial được truyền lại từ cùng một
đối tác có thể định địa chỉ tới ID đích ban đầu hoặc ID của máy chủ trong khi
quá trình bắt tay đang diễn ra. `accept().await` chờ TLS xác minh Finished.
Việc giải phóng phiên cuối cùng có thể báo lỗi hủy cho một chứng thực TLS được
đóng hộp sau khi cổng UDP đã được giải phóng.

## Làm việc trực tiếp với máy trạng thái kết nối {#dropping-down-to-the-connection-sm}

Máy trạng thái có định kiểu trong `core.net.quic.connection_sm` là điểm vào khi
một lớp giao vận tùy chỉnh (như tầng datagram phi-UDP hoặc `SimNetwork` trong
bộ nhớ) nằm bên dưới QUIC. `QuicConnectionSm<S>` mã hóa pha bắt tay trong tham
số kiểu của nó — khởi đầu tại `QuicConnectionSm<Initial>` và tiêu thụ trạng thái
trước đó khi chuyển đổi qua `promote_to_handshake`
(`QuicConnectionSm<Handshake>`), `promote_to_app` (`QuicConnectionSm<OneRtt>`),
`close` (`QuicConnectionSm<Closing>`), và `recv_peer_close`
(`QuicConnectionSm<Draining>`). Vì mỗi lần chuyển trạng thái trả về một kiểu
riêng biệt, trình biên dịch thực thi tiến trình bắt tay một cách tĩnh thay vì
kiểm tra một cờ boolean khả biến trong vòng lặp.

Một vòng lặp sự kiện mượn `HandshakeDriver` sẽ nạp các byte TLS đã nhận bằng
`driver.receive_crypto_chunk(chunk)`, khởi tạo từng phân mảnh qua
`CryptoChunk.new(space, offset, bytes)` từ
`core.net.quic.connection_sm.dispatch`. Mỗi không gian số hiệu gói tin duy trì
các độ lệch byte độc lập; trình điều khiển đệm các thông điệp TLS chưa hoàn
chỉnh, kỳ vọng thông điệp `Finished` của đối tác trong không gian `Handshake`,
và cung cấp kết quả đã xác minh qua `driver.completion()` trong thời gian trình
điều khiển còn tồn tại.

| Bước vòng lặp sự kiện | Điểm vào |
|---|---|
| Phân tích gói tin đi vào | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Rút các khung đi ra | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Kiểm tra hoàn tất bắt tay | `HandshakeDriver.handshake_complete() -> Bool`, sau đó `promote_to_app` |
| Thúc đẩy bộ định giờ đường dẫn | `path_control.on_timer(pm, now) -> TimerOutcome` |

`SimNetwork` cung cấp bộ tiêm lỗi mất gói tất định trong bộ nhớ để kiểm thử đơn
vị máy trạng thái dưới các mẫu mất gói tùy ý (`vcs/specs/L2-standard/net/quic/`
— mọi điểm tuân thủ RFC đều có kịch bản chạy bằng SimNetwork).

## Điều khiển tắc nghẽn {#congestion-control}

Ba thuật toán được cung cấp cùng triển khai giao thức `CongestionCtrl`:

```verum
type CongestionCtrl is protocol {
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

- **NewReno** (`core.net.quic.recovery.cc.new_reno`) — bộ điều khiển tham chiếu
  của RFC 9002. Lựa chọn mặc định cho kiểm thử tuân thủ. Bất biến V5
  (`cwnd ≥ 2·MAX_DATAGRAM_SIZE`) được máy kiểm tra tại mỗi lần cập nhật cửa sổ.
- **CUBIC** (`core.net.quic.recovery.cc.cubic`) — bản triển khai RFC 9438, khớp
  với thuật toán được triển khai trên BSD/Linux. Hàm cửa sổ tăng trưởng bậc ba
  được tinh chỉnh sao cho đường tiếp tuyến chỉ được tính bằng số học dấu phẩy
  cố định.
- **BBR** (`core.net.quic.recovery.cc.bbr`) — các pha BBRv1 (Startup, Drain,
  ProbeBw, ProbeRtt) với các bộ lọc băng thông / min-RTT.

Chuyển đổi bộ điều khiển bằng cách khởi tạo máy trạng thái kết nối với một
bản triển khai `CongestionCtrl` khác — máy trạng thái có tính tổng quát theo
giao thức này.

## Khả năng quan sát {#observability}

Ứng dụng điền vào `QuicStats` các số đo mà chúng thu thập được.
Dùng `set_counter` cho tổng tích lũy và `set_gauge` cho các mẫu như RTT đã
làm mịn. Cả hai thao tác đều nhận tên chỉ số có định kiểu từ
`core.net.quic.stats`. Một ảnh chụp mới khởi đầu bằng không.

`EndpointStats.merge_connection` cộng dồn các bộ đếm từ các ảnh chụp được truyền
vào. Đối với mỗi thước đo (gauge), nó giữ lại giá trị khác không gần nhất. Do
đó việc gộp cùng một ảnh chụp tích lũy hai lần sẽ đếm tổng của nó hai lần. Bộ
đếm điểm cuối và thước đo kết nối đang hoạt động được ghi nhận riêng biệt.

```verum
mount core.net.quic.stats.EndpointStats;
mount core.net.quic.stats_prometheus.render_endpoint;

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Các mẫu điểm cuối không có nhãn kết nối. Các mẫu kết nối tổng hợp sử dụng
`conn="aggregate"`.

## Khung hỗ trợ kiểm thử {#testing-scaffolding}

- `core.net.quic.transport.SimNetwork` — bộ thay thế UDP tất định trong bộ nhớ
  với tỷ lệ mất gói, cửa sổ đảo thứ tự và phân phối độ trễ có thể cấu hình.
- Các bài kiểm thử đáp án chuẩn RFC 9001 §A.1–§A.5 (bí mật Initial, thẻ toàn vẹn
  Retry, mặt nạ bảo vệ tiêu đề cho AES-128 và ChaCha20) đều nằm trong
  `vcs/specs/L2-standard/net/quic/rfc9001_*_kat.vr`.
- Kiểm thử khứ hồi mã hóa số nguyên độ dài thay đổi RFC 9000 §A.1 — xem
  `vcs/specs/L2-standard/encoding/run_quic_varint.vr`.

## Xem thêm {#see-also}

- [`core.net.h3`](/vi/docs/stdlib/net/http3/) — HTTP/3 + QPACK nằm trên tầng này.
- [`core.net.tls13`](/vi/docs/stdlib/net/tls/) — trình điều khiển bắt tay TLS 1.3
  mà `connection_sm` sử dụng qua đường dẫn khung CRYPTO.
- [`core.net.weft`](/vi/docs/stdlib/net/weft/overview) — nhóm kết nối, kiểm tra
  sức khỏe và cầu dao ngắt mạch nằm trên tầng này (không phụ thuộc giao vận).

## Các trang chuyên sâu {#deep-dive-pages}

Bản đồ ở trên cung cấp tổng quan bề mặt; các trang chuyên biệt dưới đây trình
bày từng hệ thống con kèm bố cục truyền tin chính xác từng byte, hợp đồng tinh
chỉnh và tham chiếu tệp KAT:

- [Khung (RFC 9000 §19)](/vi/docs/stdlib/net/quic/frames) — toàn bộ 20 loại khung +
  DATAGRAM, các lớp kích thước varint, phân loại gợi ACK so với thăm dò.
- [Gói tin (RFC 9000 §17)](/vi/docs/stdlib/net/quic/packets) — Tiêu đề dài Initial /
  Handshake / 0-RTT / Retry, Tiêu đề ngắn 1-RTT, Đàm phán Phiên bản.
- [Mật mã học (RFC 9001)](/vi/docs/stdlib/net/quic/crypto) — Bí mật Initial, bảo vệ
  tiêu đề (AES-ECB + ChaCha20), thẻ toàn vẹn Retry.
- [Tham số giao vận (RFC 9000 §18)](/vi/docs/stdlib/net/quic/transport-params) — 19
  tham số truyền tin, định lý cận V9, quy tắc mã hóa/giải mã.
- [Khôi phục (RFC 9002)](/vi/docs/stdlib/net/quic/recovery) — phát hiện mất mát,
  bộ ước lượng RTT, lùi PTO, NewReno / CUBIC / BBR.

## Trạng thái {#status}

Tất cả mô-đun được liệt kê trong bản đồ đều có bản triển khai thuần Verum,
trong khi mức độ bao phủ tuân thủ khác nhau tùy theo mô-đun con (`stable`,
`partial`, `regression-only` hoặc `unverified` trong bảng kiểm kê tuân thủ).
Một hàng `unverified` không có kết quả tuân thủ được ghi nhận và không phải
là đạt hay thất bại. Kiểm tra trực tiếp các hàng mô-đun trong `core-tests/INVENTORY.md`:

```bash
grep -E '^\| `net/quic' core-tests/INVENTORY.md
```

Các tệp định lý tinh chỉnh cho nghĩa vụ V1–V10 nằm trên ba thư mục tuân thủ
dưới `vcs/specs/L2-standard/`:

- `net/quic/` — `v3`, `v4`, `v5`, `v6`, `v7`, `v9`
- `net/tls13/` — `v1`, `v2`, `v8`
- `security/x509/` — `v10`

`SimNetwork` cung cấp khả năng phát lại tất định cho các kiểm thử tích hợp, và
`core.net.quic.transport.batch_io` cung cấp `recvmmsg` và `sendmmsg` trên Linux.
CUBIC và BBR tuân theo RFC 9438 và draft-ietf-ccwg-bbr.
