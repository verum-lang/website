---
title: "Máy chủ QUIC"
description: "Gắn kết QuicListener với thông tin xác thực TLS 1.3, chấp nhận các kết nối QUIC đồng thời và các luồng ghép kênh, xử lý datagram và xuất chỉ số điểm cuối."
locale: "vi"
canonicalId: "cookbook/quic-server"
canonicalSha256: "6c341c54298f0f9a"
slug: "/vi/docs/cookbook/quic-server"
---

# Máy chủ QUIC {#quic-server}

Hãy dùng `QuicConfig.server()` và `QuicListener` từ `core.net.quic` để chấp nhận các kết nối QUIC v1 theo RFC 9000 / RFC 9001 qua UDP với tầng kết thúc TLS 1.3 thuần Verum. Đối với các dịch vụ HTTP/3, hãy xây dựng trên [`Máy chủ HTTP/3`](/vi/docs/cookbook/h3-server) để thay thế.

## Nạp thông tin xác thực và gắn kết `QuicListener` {#load-credentials-and-bind-quiclistener}

Nạp chứng chỉ PEM (hoặc chuỗi chứng chỉ qua `Certificate.from_pem_chain`) và khóa riêng bằng `core.io.file.read_to_string`, gắn chúng vào `QuicConfig.server()`, cấu hình ALPN và các giới hạn kiểm soát luồng, rồi gắn kết một `SocketAddr` UDP:

```verum
mount core.io.file.{read_to_string};
mount core.net.addr.{SocketAddr};
mount core.net.quic.{
    ApplicationErrorCode, ConnectionEvent, QuicConfig, QuicConnection,
    QuicError, QuicListener, QuicStream, StreamDirection,
};
mount core.security.x509.credential.{Certificate, PrivateKey};
mount core.time.duration.{Duration};

fn build_server_config(cert_path: &Text, key_path: &Text) -> Result<QuicConfig, Text> {
    let cert_pem = read_to_string(cert_path).map_err(|e| f"read cert: {e}")?;
    let key_pem  = read_to_string(key_path).map_err(|e| f"read key: {e}")?;

    let certs = Certificate.from_pem_chain(&cert_pem).map_err(|e| f"parse cert: {e}")?;
    let key   = PrivateKey.from_pem(&key_pem).map_err(|e| f"parse key: {e}")?;

    let alpn: [Text; 1] = ["echo-v1"];
    let mut config = QuicConfig.server()
        .with_private_key(key)
        .with_alpn(&alpn)
        .with_initial_max_data(16 * 1024 * 1024)
        .with_initial_max_streams_bidi(128)
        .with_max_idle_timeout(Duration.from_secs(30))
        .with_datagrams(true);

    for cert in certs {
        config = config.with_certificate(cert);
    }
    Result.Ok(config)
}

async fn run_quic_echo_server(bind_addr: &Text, config: QuicConfig) -> Result<(), Text> {
    let addr = SocketAddr.from_text(bind_addr).map_err(|e| f"addr: {e}")?;
    let listener = QuicListener.bind(&addr, config)
        .await
        .map_err(|e| f"bind: {e}")?;

    print(f"QUIC listening on {listener.local_addr()}");

    nursery(on_error: wait_all) {
        loop {
            match listener.accept().await {
                Result.Ok((conn, peer)) => {
                    spawn handle_connection(conn, peer);
                }
                Result.Err(QuicError.Closed) => break,
                Result.Err(err) => {
                    print(f"accept error: {err}");
                }
            }
        }
    }
    Result.Ok(())
}
```

`QuicListener` là một tài nguyên `affine` mà phần triển khai `Drop` của nó tự động đóng bộ lắng nghe nền tảng và giải phóng socket UDP khi rời khỏi phạm vi.

## Xử lý các luồng đến và datagram {#handle-incoming-streams-and-datagrams}

Mỗi `QuicConnection` được chấp nhận sẽ chuyển giao các luồng ghép kênh và datagram theo RFC 9221 thông qua `conn.next_event().await`. Hãy sinh một tác vụ con bên trong một `nursery` theo từng kết nối cho mỗi `IncomingStream` để các luồng độc lập tiến triển mà không bị chặn đầu hàng (head-of-line blocking):

```verum
async fn handle_connection(conn: QuicConnection, peer: SocketAddr) {
    nursery(on_error: wait_all) {
        loop {
            match conn.next_event().await {
                Result.Ok(ConnectionEvent.HandshakeCompleted) => {}
                Result.Ok(ConnectionEvent.IncomingStream(stream)) => {
                    match stream.direction() {
                        StreamDirection.Bidirectional => {
                            spawn echo_bidi_stream(stream);
                        }
                        StreamDirection.Unidirectional => {
                            spawn drain_uni_stream(stream);
                        }
                    }
                }
                Result.Ok(ConnectionEvent.DatagramReceived(data)) => {
                    let _ = conn.send_datagram(data.as_slice()).await;
                }
                Result.Ok(ConnectionEvent.PeerClosed { code, reason }) => {
                    print(f"{peer} closed ({code}): {reason}");
                    break;
                }
                Result.Ok(ConnectionEvent.Closed) => break,
                Result.Err(err) => {
                    print(f"{peer} error: {err}");
                    break;
                }
            }
        }
    }
}

async fn echo_bidi_stream(stream: QuicStream) {
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        match stream.read(&mut buf[..]).await {
            Result.Ok(0) => {
                let _ = stream.finish().await;
                break;
            }
            Result.Ok(n) => {
                if stream.write_all(&buf[..n]).await.is_err() {
                    let _ = stream.reset(ApplicationErrorCode.new(1_u64)).await;
                    break;
                }
            }
            Result.Err(_) => break,
        }
    }
}

async fn drain_uni_stream(stream: QuicStream) {
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        match stream.read(&mut buf[..]).await {
            Result.Ok(0) | Result.Err(_) => break,
            Result.Ok(_) => {}
        }
    }
}
```

## Đóng kết nối êm ái và xử lý lỗi {#graceful-close-and-error-handling}

Đóng tường minh một kết nối riêng lẻ kèm mã lỗi ứng dụng và chuỗi lý do:

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn close_gracefully(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.close(ApplicationErrorCode.new(0_u64), &"server shutting down").await
}
```

Khi xử lý lỗi theo từng luồng, hãy khớp `QuicError.StreamReset { stream_id, code }` cho trường hợp bên đối đẳng hủy luồng mà không làm sập phần còn lại của kết nối, trong khi `QuicError.IdleTimeout`, `QuicError.StatelessReset`, `QuicError.TransportError`, và `QuicError.Closed` cho biết chính kết nối đó đã chấm dứt.

## Các tham số truyền tải tầng thấp và `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Để kiểm tra hoặc mã hóa các tham số truyền tải máy chủ theo RFC 9000 §18 độc lập với socket đang chạy, hãy dùng `TransportParams.server_defaults()` và `core.net.quic.transport_params.encode`:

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

Gói quảng bá mặc định của máy chủ chiếm 53 byte: cửa sổ nhận kết nối 10 MiB, 1 MiB trên mỗi luồng, 128 luồng hai chiều và 128 luồng một chiều, thời gian chờ nhàn rỗi 30 giây, và giới hạn ID kết nối hoạt động là bốn.

Đối với các backend ký tùy chỉnh (chẳng hạn HSM), `QuicServerOptions.from_cert(chain, signer)` trong `core.net.quic.api` nhận một chuỗi chứng chỉ DER theo thứ tự từ lá trước (`List<List<Byte>>`) và một `Heap<dyn CertSigner>` (`core.net.tls13.handshake.server_sm`), cùng với `.with_alpn(protocols)` và `.transport_params()`.

:::note{title="QuicListener so với core.net.quic.api.QuicServer"}

Hãy dùng `core.net.quic.QuicListener.bind` (trình bày ở trên) để gắn kết một máy chủ QUIC UDP + TLS 1.3 chạy thật. Lớp mặt tiền tách biệt `core.net.quic.api.QuicServer` phân tích địa chỉ qua `SocketAddr.from_text` và trả về `QuicServerError.Bind` vì móc truyền tải bộ lắng nghe của nó chưa được nối vào runtime UDP; `accept()` trên `QuicServer` trả về `QuicServerError.Closed` và `accept_loop(handler)` dừng lại khi gặp `QuicServerError.Closed`.

:::

## Khả năng quan sát {#observability}

Lưu giữ một giá trị `EndpointStats` (`core.net.quic.stats`) để tổng hợp ảnh chụp nhanh theo từng kết nối và các bộ đếm điểm cuối (`EndpointCounter.ConnectionsOpened`, `ConnectionsClosed`, `StatelessResetsEmitted`, `VersionNegotiationsSent`, `RetriesEmitted`, `AmplificationLimitHits`, `DatagramsDroppedUntracked`). Kết xuất định dạng văn bản Prometheus bằng `render_endpoint`:

```verum
mount core.net.quic.stats.{EndpointCounter, EndpointStats, QuicStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn record_closed_connection(
    endpoint: &mut EndpointStats,
    final_stats: &QuicStats,
    closed_total: UInt64,
    active: UInt64,
) -> Text {
    endpoint.merge_connection(final_stats);
    endpoint.set_counter(EndpointCounter.ConnectionsClosed, closed_total);
    endpoint.set_active_connections(active);
    render_endpoint(endpoint)
}
```

`render_endpoint` phát ra chuỗi chỉ số cấp điểm cuối dưới `verum_quic_endpoint_*` theo sau là các số liệu kết nối tổng hợp mang nhãn `conn="aggregate"`.

## Xem thêm {#see-also}

- [`core.net.quic`](/vi/docs/stdlib/net/quic/) — tài liệu tham chiếu mô-đun.
- [Tham số truyền tải](/vi/docs/stdlib/net/quic/transport-params) — những gì được quảng bá trong `EncryptedExtensions` của máy chủ.
- [Bắt tay TLS 1.3](/vi/docs/stdlib/net/tls/handshake) — máy trạng thái máy chủ điều khiển mỗi lượt bắt tay.
- [Máy khách QUIC](/vi/docs/cookbook/quic-client) — kết nối và mở luồng từ phía máy khách.
- [Máy chủ HTTP/3](/vi/docs/cookbook/h3-server) — phục vụ HTTP/3 và các ứng dụng Weft qua QUIC.
