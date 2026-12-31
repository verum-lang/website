---
sidebar_position: 38
title: "Ngăn xếp QUIC, HTTP/3 & TLS 1.3"
description: "Tổng quan về ngăn xếp giao vận QUIC v1 (RFC 9000/9001/9002), TLS 1.3 (RFC 8446) và HTTP/3 (RFC 9114) + QPACK (RFC 9204) bằng Verum thuần túy."
status: partial
status_detail: "TLS 1.3 thuần Verum (bao gồm máy trạng thái bắt tay máy khách/máy chủ và phiên có kiểu trạng thái TlsClient/TlsServer), QUIC v1, các bộ giải mã/mã hóa đường truyền HTTP/3/QPACK và các bộ tiếp hợp máy chủ HTTP/3 và TLS của Weft được hiện thực xuyên suốt core.net.{tls13, quic, h3, http3, weft}; mức độ tuân thủ bao gồm các mô-đun con hằng số/codec đường truyền ổn định và độ bao phủ runtime một phần."
locale: "vi"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "f456cd893a0f7a0b"
slug: "/vi/docs/stdlib/quic-http3"
---

# Ngăn xếp QUIC, HTTP/3 & TLS 1.3 {#quic-http-3-tls-1-3-stack}

Verum cung cấp một ngăn xếp giao vận hiện đại hoàn chỉnh bằng Verum thuần túy tại **Ring 5 — domain** (`core/rings.toml`), được xây dựng trên các nguyên thủy mật mã Ring 1.5 (`core.security.{aead, cipher, ecc}`, `core.security.kdf.{hkdf, pbkdf2}`, `core.hash`, `core.mac`) và các socket UDP/TCP V-LLSI mà không cần thư viện C TLS hay QUIC bên ngoài.

## Chọn tầng giao vận {#choosing-a-transport-layer}

| Nhu cầu | Sử dụng | Mô-đun |
| --- | --- | --- |
| Máy khách hoặc máy chủ HTTP/3 ứng dụng trên QUIC v1 với nén tiêu đề QPACK | `Http3Client`, `Http3Server` | `core.net.http3` |
| Các luồng QUIC v1 hai chiều/một chiều ghép kênh thô trên UDP | `QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig` | `core.net.quic` |
| Các luồng byte TLS 1.3 được mã hóa trên TCP | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `TlsConfig` | `core.net.tls` |
| Các máy trạng thái giao thức sans-I/O tất định cho vòng lặp sự kiện tùy chỉnh, proxy hoặc DST | `core.net.tls13.*`, `core.net.quic.{packet, frame, recovery}`, `core.net.h3.*` | Các bộ máy đường truyền sans-I/O |
| HTTP/2 trên TCP+TLS hoặc định tuyến máy chủ Weft HTTP/1.1–3 đầy đủ | [`core.net.http2`](/vi/docs/stdlib/http2) hoặc [`core.net.weft`](/vi/docs/stdlib/net/weft/overview) | Các mô-đun HTTP cùng cấp |

## Phân tầng giao thức {#protocol-layering}

```mermaid
flowchart TB
    APP["Application / Weft Server (core.net.weft.{http3, h3})"]
    H3["HTTP/3 + QPACK (core.net.http3 runtime & core.net.h3 wire engine)"]
    QUIC["QUIC v1 Transport (core.net.quic: streams, packets, recovery, CC)"]
    TLS["TLS 1.3 Handshake & Key Schedule (core.net.tls13)"]
    UDP["UDP Transport (core.net.udp / core.net.quic.transport)"]
    SYS["V-LLSI Platform Syscalls (core.sys)"]

    APP --> H3
    H3 --> QUIC
    QUIC <--> TLS
    QUIC --> UDP
    UDP --> SYS
```

Khác với TCP+TLS nơi TLS đóng khung bản ghi trực tiếp trên luồng byte, QUIC mang các thông điệp bắt tay TLS 1.3 bên trong các khung `CRYPTO` và sử dụng lịch trình khóa TLS 1.3 (`core.net.tls13.keyschedule`) để dẫn xuất khóa bảo vệ gói tin và bảo vệ phần đầu QUIC (`core.net.quic.crypto`).

## Bắt đầu nhanh: yêu cầu HTTP/3 client {#quick-start-http-3-client-request}

`core.net.http3.Http3Client` mở một kết nối QUIC v1 (thương lượng ALPN `"h3"`), thiết lập các luồng một chiều điều khiển HTTP/3 và QPACK, rồi gửi yêu cầu qua các luồng QUIC hai chiều:

```verum
mount core.net.addr.{SocketAddr};
mount core.net.http.{Method};
mount core.net.http2.hpack.{HeaderField};
mount core.net.quic.{QuicConfig};
mount core.net.http3.{Http3Client, Http3Error};

async fn fetch_h3(peer: &SocketAddr) -> Result<Text, Http3Error> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["h3"]);

    let client = Http3Client.connect(peer, config).await?;
    let headers: List<HeaderField> = List.new();
    let resp = client.request(Method.Get, &"/health", &headers, b"").await?;
    let body = Text.from_utf8_lossy(resp.body.as_slice());
    client.close().await?;
    Result.Ok(body)
}
```

Đối với các luồng QUIC ghép kênh thô không có khung HTTP/3, hãy kết nối bằng `core.net.quic.QuicConnection.connect(&peer, config)` và mở luồng bằng `conn.open_bidi_stream().await` hoặc `conn.open_uni_stream().await`.

## Bắt đầu nhanh có thể chạy thử {#quick-start}

Bạn có thể thử nghiệm cục bộ cấu hình QUIC sans-I/O, xác thực mã nhận dạng kết nối và các nguyên thủy thiết lập HTTP/3 mà không cần mở socket:

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.quic.{QuicConfig};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    let _cfg = QuicConfig.client(&"example.com").with_alpn(&["h3"]);
    let cid = ConnectionId.from_bytes(b"h3-demo").unwrap();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(cid.len(), 7);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"quic-http3 overview ok: cid={cid.len()}B\n");
}
```

## Các phần tham chiếu {#reference-sections}

Mỗi tầng giao thức có một phần tham chiếu nhiều trang chuyên biệt phản ánh cây mô-đun `core.net.*`:

| Tầng | Mô-đun | Phần tham chiếu | Trang con |
| --- | --- | --- | --- |
| **TLS 1.3** | `core.net.tls13` (và lớp bọc luồng `core.net.tls`) | [`core.net.tls13`](/vi/docs/stdlib/net/tls/) | [Bắt tay](/vi/docs/stdlib/net/tls/handshake), [Phần mở rộng](/vi/docs/stdlib/net/tls/extensions), [Lịch trình khóa](/vi/docs/stdlib/net/tls/keyschedule), [Tầng bản ghi](/vi/docs/stdlib/net/tls/record-layer) |
| **QUIC v1** | `core.net.quic` | [`core.net.quic`](/vi/docs/stdlib/net/quic/) | [Khung](/vi/docs/stdlib/net/quic/frames), [Gói tin](/vi/docs/stdlib/net/quic/packets), [Mật mã](/vi/docs/stdlib/net/quic/crypto), [Tham số giao vận](/vi/docs/stdlib/net/quic/transport-params), [Phục hồi](/vi/docs/stdlib/net/quic/recovery) |
| **HTTP/3 & QPACK** | `core.net.h3` & `core.net.http3` | [`core.net.h3` / `core.net.http3`](/vi/docs/stdlib/net/http3/) | [Khung](/vi/docs/stdlib/net/http3/frames), [QPACK](/vi/docs/stdlib/net/http3/qpack), [Độ ưu tiên](/vi/docs/stdlib/net/http3/priority), [Đẩy từ máy chủ](/vi/docs/stdlib/net/http3/server-push) |

## Runtime cấp cao so với bộ máy giao thức sans-I/O {#high-level-runtime-vs-sans-i-o-protocol-engines}

| Tầng | API runtime bất đồng bộ cấp cao | Bộ máy đường truyền & máy trạng thái sans-I/O |
| --- | --- | --- |
| **TLS 1.3** | `core.net.tls.{TlsStream, TlsConnector, TlsAcceptor, TlsConfig}` | `core.net.tls13.{record, keyschedule, handshake, session}` |
| **QUIC v1** | `core.net.quic.{QuicConnection, QuicListener, QuicStream, QuicConfig}` | `core.net.quic.{packet, frame, crypto, recovery, stream_sm, connection_sm, api, transport}` |
| **HTTP/3** | `core.net.http3.{Http3Client, Http3Server}` | `core.net.h3.{connection, frame, settings, priority, push, streaming, webtransport, qpack, client, server}` |

Chọn các API runtime cấp cao khi viết ứng dụng mạng. Dùng trực tiếp các bộ máy giao thức sans-I/O khi nhúng vào vòng lặp sự kiện tùy chỉnh, viết kiểm thử mô phỏng tất định, hoặc xây dựng proxy và bộ phân tích giao thức.

## Ví dụ cookbook {#cookbook-examples}

- [`quic-client`](/vi/docs/cookbook/quic-client) — mở kết nối QUIC v1 và trao đổi dữ liệu luồng hai chiều.
- [`quic-server`](/vi/docs/cookbook/quic-server) — gắn kết `QuicListener` và chấp nhận các luồng ghép kênh.
- [`h3-client`](/vi/docs/cookbook/h3-client) — gửi các yêu cầu HTTP/3 qua QUIC.
- [`h3-server`](/vi/docs/cookbook/h3-server) — phục vụ phản hồi HTTP/3 bằng `Http3Server`.

## Trạng thái {#status}

| Tầng / mô-đun | Trạng thái | Bộ kiểm thử tuân thủ |
| --- | --- | --- |
| `core.net.tls` | **partial** | [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| `core.net.tls13` | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) — bản ghi, lịch trình khóa, bắt tay `ClientSm` / `ServerSm` và phiên có kiểu trạng thái `TlsClient` / `TlsServer` |
| `core.net.quic` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.h3` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3` | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.weft.{h3, tls}` | **partial** | [core-tests/net/weft/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/h3) và [core-tests/net/weft/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/tls) — `WeftH3Config` / `WeftH3RequestHandler` và `TlsHttp1Runner` |

## Xem thêm {#see-also}

- [`core.net`](/vi/docs/stdlib/net) — tổng quan mạng, TCP, UDP, DNS, HTTP/1.1 và lớp bọc luồng TLS.
- [`core.net.http2`](/vi/docs/stdlib/http2) — đóng khung HTTP/2 và HPACK trên TCP+TLS.
- [`core.net.weft`](/vi/docs/stdlib/net/weft/overview) — khung máy chủ HTTP tích hợp HTTP/1.1, HTTP/2 và HTTP/3.
