---
title: "Máy khách QUIC"
description: "Xây dựng gói quảng bá máy khách QUIC và mã hóa các tham số truyền tải của nó."
locale: "vi"
canonicalId: "cookbook/quic-client"
canonicalSha256: "d19032c8a974f756"
slug: "/vi/docs/cookbook/quic-client"
---

# Máy khách QUIC {#quic-client}

`QuicClientOptions.default()` khởi tạo lời chào TLS 1.3 và các tham số truyền tải
QUIC của máy khách. Kho chứng chỉ tin cậy mặc định là rỗng (`TrustStore.empty()`).
Dùng `QuicClientOptions.with_system_trust()` để yêu cầu các neo tin cậy của hệ thống,
và `with_alpn(protocols)` (`List<List<Byte>>`) để thiết lập các giao thức ứng dụng
đã mã hóa theo dạng truyền dẫn cần quảng bá.

## Mã hóa gói quảng bá máy khách {#encode-the-client-advertisement}

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode};

fn main() {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    print(wire.len());
}
```

Gói quảng bá đã mã hóa chiếm 53 byte. Nó cấp cho bên đối đẳng cửa sổ nhận
kết nối 1 MiB và 256 KiB trên mỗi luồng. Số lượng luồng ban đầu là
100 luồng hai chiều và 100 luồng một chiều. Thời gian chờ nhàn rỗi là
30 giây và giới hạn ID kết nối hoạt động là hai.

## Kết nối {#connecting}

`QuicClient.connect(authority, opts).await` tách `authority` (`"host:port"`,
mặc định cổng 443 nếu bỏ qua) và phân giải nó thông qua
`core.net.dns.resolve_async`. Lỗi phân giải tạo ra
`QuicClientError.Resolve`. Sau khi phân giải, lớp mặt tiền bậc cao báo
`QuicClientError.Handshake` vì tầng truyền tải bắt tay máy khách UDP/TLS
chưa khả dụng. Việc mở luồng (`open_bidi_stream`, `open_uni_stream`), gửi
gói dữ liệu (`send_datagram`), và đóng kết nối (`close`) trả về
`QuicClientError.Closed` cho đến khi có một kết nối đã thương lượng và hạn mức điều khiển luồng từ bên đối đẳng.

## Khả năng quan sát (Observability) {#observability}

Ghi lại các số đo mà ứng dụng thu thập được vào một ảnh chụp nhanh `QuicStats`.
Một bộ đếm (counter) lưu tổng tích lũy đã quan sát. Các thước đo (gauges) lưu
từng số đo riêng lẻ như RTT được làm mịn theo micro-giây và cửa sổ tắc nghẽn theo byte.

```verum
mount core.net.quic.stats.{QuicStats, QuicCounter, QuicGauge};
mount core.net.quic.stats_prometheus.render_connection;

fn connection_metrics(lost: UInt64, rtt_us: UInt64, cwnd_bytes: UInt64) -> Text {
    let mut stats = QuicStats.new();
    stats.set_counter(QuicCounter.PacketsLost, lost);
    stats.set_gauge(QuicGauge.RttSmoothedUs, rtt_us);
    stats.set_gauge(QuicGauge.CongestionWindowBytes, cwnd_bytes);
    render_connection(&stats, &Text.from("conn-1"))
}
```

Các mẫu được kết xuất mang nhãn kết nối `conn="conn-1"`.

## Xem thêm {#see-also}

- [`core.net.quic`](/vi/docs/stdlib/net/quic/) — tài liệu tham chiếu mô-đun và
  ma trận hợp đồng tinh chỉnh.
- [Gói tin (Packets)](/vi/docs/stdlib/net/quic/packets) — các định dạng truyền dẫn QUIC.
- [`core.net.h3.client`](/vi/docs/stdlib/net/http3/) — API yêu cầu/phản hồi HTTP/3
  xây dựng ở tầng trên.
