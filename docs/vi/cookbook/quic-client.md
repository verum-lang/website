---
title: "Máy khách QUIC"
description: "Kết nối tới máy chủ QUIC v1 qua UDP và TLS 1.3, mở các luồng đa hợp, trao đổi datagram, xử lý lỗi và xuất số liệu đo đạc."
locale: "vi"
canonicalId: "cookbook/quic-client"
canonicalSha256: "69a2301ab8f45a4c"
slug: "/vi/docs/cookbook/quic-client"
---

# Máy khách QUIC {#quic-client}

Giao vận QUIC thuần Verum (`core.net.quic`) triển khai RFC 9000, RFC 9001
(lịch khóa và bắt tay TLS 1.3) và RFC 9002 (phát hiện mất gói và kiểm soát
tắc nghẽn) trực tiếp trên UDP. Hãy dùng `QuicConfig` và `QuicConnection` cho
các kết nối máy khách trực tiếp, và `core.net.quic.transport_params` /
`core.net.quic.stats` để kiểm tra tham số ở mức dây truyền dẫn cũng như quan
trắc Prometheus.

## Kết nối và trao đổi byte trên luồng hai chiều {#connect-and-exchange-bytes-on-a-bidirectional-stream}

Khởi tạo cấu hình máy khách bằng `QuicConfig.client(server_name)` (mặc định bật
xác minh chứng chỉ đầu bên kia), chọn các giao thức ALPN và giới hạn điều khiển
luồng, phân giải `SocketAddr` đích và kết nối bằng
`QuicConnection.connect(&peer, config).await?`:

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.quic.{
    ApplicationErrorCode, QuicConfig, QuicConnection, QuicError,
};
mount core.time.duration.{Duration};

async fn quic_echo(host: &Text, port: Int, payload: &[Byte]) -> Result<List<Byte>, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["echo-v1"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_initial_max_data(16 * 1024 * 1024)
        .with_initial_max_stream_data_bidi_local(1 * 1024 * 1024)
        .with_initial_max_streams_bidi(100)
        .with_max_idle_timeout(Duration.from_secs(30));

    let conn = QuicConnection.connect(&peer, config)
        .await
        .map_err(|e| f"connect: {e}")?;

    let stream = conn.open_bidi_stream()
        .await
        .map_err(|e| f"open stream: {e}")?;

    stream.write_all(payload).await.map_err(|e| f"write: {e}")?;
    stream.finish().await.map_err(|e| f"finish: {e}")?;

    let mut reply: List<Byte> = [];
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        let n = stream.read(&mut buf[..]).await.map_err(|e| f"read: {e}")?;
        if n == 0 {
            break; // đầu bên kia đã gửi FIN
        }
        reply.extend_from_slice(&buf[..n]);
    }

    conn.close(ApplicationErrorCode.new(0_u64), &"done")
        .await
        .map_err(|e| f"close: {e}")?;

    Result.Ok(reply)
}
```

Các bộ dựng `QuicConfig` chính cho máy khách:

| Bộ dựng | Tác dụng |
| --- | --- |
| `QuicConfig.client(server_name)` | Vai trò máy khách với SNI `server_name`, `verify_peer = true`, thời gian chờ nhàn rỗi 30 giây, cửa sổ kết nối 16 MiB. |
| `.with_alpn(&[Text])` | Nối thêm các mã định danh giao thức ALPN (ví dụ `&["h3"]` hoặc `&["my-rpc"]`). |
| `.with_verify_peer(Bool)` | Bật hoặc tắt xác thực chứng chỉ đầu bên kia (giữ `true` trong môi trường sản xuất). |
| `.with_initial_max_data(UInt64)` | Cửa sổ điều khiển luồng nhận ở cấp kết nối, tính bằng byte. |
| `.with_initial_max_stream_data_bidi_local(UInt64)` | Cửa sổ nhận ban đầu cho các luồng hai chiều được mở cục bộ. |
| `.with_initial_max_streams_bidi(UInt64)` | Số lượng luồng hai chiều đồng thời tối đa do đầu bên kia khởi tạo. |
| `.with_max_idle_timeout(Duration)` | Thời gian chờ nhàn rỗi của kết nối (đồng thời giới hạn thời gian hoàn tất bắt tay). |
| `.with_datagrams(Bool)` | Công bố hỗ trợ datagram không tin cậy theo RFC 9221. |
| `.with_early_data(Bool)` | Bật dữ liệu sớm 0-RTT ở nơi được hỗ trợ. |

Kiểm tra các điểm cuối đang hoạt động bằng `conn.local_addr()`, `conn.peer_addr()`
và `conn.is_established()`.

## Luồng một chiều và chấm dứt luồng {#unidirectional-streams-and-stream-termination}

Dùng `conn.open_uni_stream().await?` cho các thông điệp điều khiển hoặc đo đạc
từ xa kiểu gửi-và-quên khi không có phản hồi quay về trên cùng luồng. Mỗi
`QuicStream` cung cấp `stream_id()`, `direction()` (`StreamDirection.Bidirectional`
hoặc `StreamDirection.Unidirectional`), `write(&[Byte])`, `write_all(&[Byte])`,
`read(&mut [Byte])`, `finish()`, `reset(code)` (`RESET_STREAM`, hủy bỏ phía gửi),
và `stop_sending(code)` (`STOP_SENDING`, hủy bỏ phía nhận):

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn send_telemetry(conn: &QuicConnection, frame: &[Byte]) -> Result<(), QuicError> {
    let stream = conn.open_uni_stream().await?;
    match stream.write_all(frame).await {
        Result.Ok(()) => stream.finish().await,
        Result.Err(err) => {
            let _ = stream.reset(ApplicationErrorCode.new(1_u64)).await;
            Result.Err(err)
        }
    }
}
```

## Sự kiện kết nối và datagram không tin cậy (RFC 9221) {#connection-events-and-unreliable-datagrams-rfc-9221}

Bật datagram trên `QuicConfig` bằng `.with_datagrams(true)` và truyền tải trọng
với `conn.send_datagram(bytes).await?`. Nhận các luồng do đầu bên kia khởi tạo,
datagram đến và thông báo vòng đời bằng cách thăm dò `conn.next_event().await?`:

```verum
mount core.net.quic.{
    ApplicationErrorCode, ConnectionEvent, QuicConnection, QuicError, StreamDirection,
};

async fn drive_events(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.send_datagram("heartbeat".as_bytes()).await?;

    loop {
        match conn.next_event().await? {
            ConnectionEvent.HandshakeCompleted => {}
            ConnectionEvent.DatagramReceived(bytes) => {
                print(f"datagram ({bytes.len()} bytes)");
            }
            ConnectionEvent.IncomingStream(stream) => {
                let id = stream.stream_id();
                match stream.direction() {
                    StreamDirection.Bidirectional => {
                        let _ = stream.stop_sending(ApplicationErrorCode.new(0_u64)).await;
                    }
                    StreamDirection.Unidirectional => {
                        let mut buf: [Byte; 1024] = [0_u8; 1024];
                        let n = stream.read(&mut buf[..]).await?;
                        print(f"uni stream {id}: {n} bytes");
                    }
                }
            }
            ConnectionEvent.PeerClosed { code, reason } => {
                print(f"peer closed connection ({code}): {reason}");
                break;
            }
            ConnectionEvent.Closed => break,
        }
    }
    Result.Ok(())
}
```

## Xử lý lỗi {#error-handling}

`core.net.quic.QuicError` phân biệt lỗi thiết lập kết nối, lỗi giao vận theo
RFC 9000 §20 (`TransportErrorCode`), mã đóng và đặt lại ở cấp ứng dụng
(`ApplicationErrorCode`) và hết thời gian chờ:

| Biến thể `QuicError` | Ý nghĩa |
| --- | --- |
| `ConnectionRefused(Text)` | Đầu bên kia hoặc bảng phiên cục bộ từ chối kết nối. |
| `HandshakeFailed(Text)` | Bắt tay TLS 1.3 hoặc xác minh chứng chỉ thất bại. |
| `TransportError { code, frame_type, reason }` | Lỗi giao vận RFC 9000 §20.1 mang theo `TransportErrorCode` và loại khung kích hoạt. |
| `ApplicationError { code, reason }` | Đầu bên kia đã đóng kết nối với một `ApplicationErrorCode`. |
| `StreamReset { stream_id, code }` | Đầu bên kia đã đặt lại `stream_id` qua `RESET_STREAM`. |
| `IdleTimeout` | Bộ định thời bắt tay hoặc nhàn rỗi đã hết hạn mà đầu bên kia không có tiến triển. |
| `StatelessReset` | Đã nhận được token đặt lại phi trạng thái từ đầu bên kia (RFC 9000 §10.3). |
| `VersionMismatch` | Đầu bên kia không hỗ trợ QUIC v1. |
| `InvalidTransportParameter(Text)` | Tham số truyền tải của đầu bên kia sai định dạng hoặc ngoài phạm vi. |
| `Closed` | Thao tác được thực hiện trên một kết nối hoặc luồng đã đóng. |

## Tham số truyền tải cấp thấp và `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Khi mã hóa hoặc xác thực trực tiếp các tham số truyền tải QUIC (RFC 9000 §18),
hãy dùng `core.net.quic.transport_params.{TransportParams, encode, decode}` hoặc
`core.net.quic.api.QuicClientOptions`:

- `QuicClientOptions.default()` dựng một lời chào TLS 1.3 và `TransportParams.client_defaults()` với kho tin cậy rỗng (`TrustStore.empty()`).
- `QuicClientOptions.with_system_trust()` nạp các neo tin cậy của hệ thống, và `.with_alpn(protocols)` (`List<List<Byte>>`) cấu hình các đề nghị ALPN đã mã hóa trên đường truyền.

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

Gói quảng bá máy khách mặc định chiếm 53 byte: cửa sổ nhận kết nối 1 MiB,
256 KiB trên mỗi luồng, 100 luồng hai chiều và 100 luồng một chiều, thời gian
chờ nhàn rỗi 30 giây và giới hạn ID kết nối hoạt động là hai.

:::note{title="QuicConnection so với core.net.quic.api.QuicClient"}

Hãy dùng `core.net.quic.QuicConnection.connect` (minh họa ở trên) cho các kết
nối QUIC UDP + TLS 1.3 trực tiếp. Mặt tiền tách biệt
`core.net.quic.api.QuicClient` phân giải tên máy chủ qua
`core.net.dns.resolve_async` (báo lỗi `QuicClientError.Resolve` khi DNS thất
bại) và trả về `QuicClientError.Handshake` vì móc giao vận của nó chưa được nối
vào runtime UDP; các lời gọi stream, datagram và close trên `QuicClient` đều
trả về `QuicClientError.Closed`.

:::

## Khả năng quan trắc {#observability}

Ghi nhận các bộ đếm và đồng hồ đo quan sát được của kết nối vào một ảnh chụp
`QuicStats` và xuất văn bản hiển thị Prometheus bằng `render_connection`:

```verum
mount core.net.quic.stats.{QuicCounter, QuicGauge, QuicStats};
mount core.net.quic.stats_prometheus.{render_connection};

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

- [`core.net.quic`](/vi/docs/stdlib/net/quic/) — tài liệu tham chiếu mô-đun và ma trận hợp đồng.
- [Gói tin](/vi/docs/stdlib/net/quic/packets) — định dạng đường truyền QUIC.
- [Tham số truyền tải](/vi/docs/stdlib/net/quic/transport-params) — danh mục tham số RFC 9000 §18.
- [Máy chủ QUIC](/vi/docs/cookbook/quic-server) — chấp nhận các kết nối và luồng QUIC.
- [Máy khách HTTP/3](/vi/docs/cookbook/h3-client) — API yêu cầu/phản hồi HTTP/3 xây dựng trên nền `QuicConnection`.
