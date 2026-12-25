---
title: "Máy chủ QUIC"
description: "Mã hóa các tham số truyền tải của máy chủ QUIC và kiểm tra API lắng nghe kết nối."
locale: "vi"
canonicalId: "cookbook/quic-server"
canonicalSha256: "44884f638f0ccc06"
slug: "/vi/docs/cookbook/quic-server"
---

# Máy chủ QUIC {#quic-server}

`QuicServerOptions.from_cert(chain, signer)` nhận một chuỗi chứng chỉ DER
theo thứ tự từ lá trước (`List<List<Byte>>`) và một `Heap<dyn CertSigner>`. Hãy triển khai
giao thức `CertSigner` từ `core.net.tls13.handshake.server_sm` để chọn
một lược đồ chữ ký TLS (`scheme(&self) -> SignatureScheme`) và ký dữ liệu đầu vào
CertificateVerify (`sign(&self, scheme, signed_input)`). Việc đọc các
tham số truyền tải được quảng bá không gọi tới khóa ký. Để kiểm tra
gói quảng bá của máy chủ độc lập với thông tin xác thực, hãy dùng
`TransportParams.server_defaults()`.

Đối với chuỗi chứng chỉ PEM, `Certificate.from_pem_chain` trong
`core.security.x509.credential` bảo toàn thứ tự của các khối chứng chỉ.

## Gói quảng bá máy chủ {#server-advertisement}

`opts.transport_params()` mượn các tham số để truyền cho
`core.net.quic.transport_params.encode`. Máy chủ cấp cho bên đối đẳng một
cửa sổ nhận kết nối 10 MiB và 1 MiB trên mỗi luồng. Nó quảng bá 128
luồng cho mỗi chiều, thời gian chờ nhàn rỗi 30 giây, và giới hạn ID kết nối
hoạt động là bốn. Dùng `opts.with_alpn(protocols)` (`List<List<Byte>>`) để thiết lập
các tùy chọn ALPN ưu tiên của máy chủ.

```verum
mount core.collections.list.{List};
mount core.net.quic.transport_params.{TransportParams, encode};

fn main() {
    let params = TransportParams.server_defaults();
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    print(wire.len());
}
```

Gói quảng bá máy chủ mặc định đã mã hóa chiếm 53 byte.

## Lắng nghe kết nối {#listening}

`QuicServer.bind(addr, opts).await` phân tích `addr` thông qua `SocketAddr.from_text`.
Lớp mặt tiền bậc cao trả về `QuicServerError.Bind` khi phân tích địa chỉ
thất bại hoặc tầng truyền tải lắng nghe UDP không khả dụng. `accept().await` trả về
`QuicServerError.Closed` khi không có trình lắng nghe đã gắn kết, và `accept_loop(handler)`
vận hành `accept()` cho đến khi gặp `QuicServerError.Closed`. Một tầng truyền tải lắng nghe đã gắn kết
và một quá trình bắt tay TLS hoàn tất là điều kiện tiên quyết để có một kết nối được chấp nhận
và các luồng của nó.

## Khả năng quan sát (Observability) {#observability}

Giữ một `EndpointStats` trong thành phần thu thập các số đo.
Hợp nhất ảnh chụp nhanh cuối cùng của mỗi kết nối một lần và cập nhật thước đo
số kết nối đang hoạt động khi số lượng thay đổi.

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

Truyền ảnh chụp nhanh của điểm cuối vào `render_endpoint` từ
`core.net.quic.stats_prometheus` để tạo đầu ra trình bày văn bản Prometheus
cho một phản hồi số liệu (metrics).

## Xem thêm {#see-also}

- [`core.net.quic`](/vi/docs/stdlib/net/quic/) — tài liệu tham chiếu mô-đun.
- [Tham số truyền tải](/vi/docs/stdlib/net/quic/transport-params) —
  những gì được quảng bá trong EncryptedExtensions của máy chủ.
- [Bắt tay TLS 1.3](/vi/docs/stdlib/net/tls/handshake) — máy trạng thái
  định kiểu của máy chủ điều phối từng lần bắt tay.
