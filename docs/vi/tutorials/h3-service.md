---
sidebar_position: 5
title: Xây dựng dịch vụ HTTP/3 đã kiểm chứng
description: Hướng dẫn đầu-cuối — thiết lập chứng chỉ TLS 1.3, gắn kết máy chủ QUIC, xử lý yêu cầu, phát luồng và khả năng quan sát — trên ngăn xếp Weft và HTTP/3 thuần Verum.
locale: "vi"
canonicalId: "tutorials/h3-service"
canonicalSha256: "f3ef006b417b5e59"
slug: "/vi/docs/tutorials/h3-service"
---

# Xây dựng dịch vụ HTTP/3 đã kiểm chứng {#build-a-verified-http-3-service}

:::note{title="Phạm vi hỗ trợ lớp truyền tải"}
Máy chủ chấp nhận các luồng QUIC được mã hóa trên socket UDP của nó. Một máy khách tin cậy chứng chỉ có thể thương lượng `h3`, gửi nhiều yêu cầu và nhận phản hồi trên từng luồng yêu cầu.
:::

**Thời lượng: 75 phút. Kiến thức nền: [Hello, World](/vi/docs/getting-started/hello-world),
[Công thức máy chủ HTTP/3](/vi/docs/cookbook/h3-server), [Các mẫu kiểu tinh chỉnh](/vi/docs/cookbook/refinements).**

Chúng ta sẽ xây dựng `tickr` — một dịch vụ HTTP/3 nhỏ gọn với các điểm cuối
kiểm tra sức khỏe và chỉ số Prometheus cùng một điểm cuối đăng ký đã được xác thực.
Xuyên suốt bài hướng dẫn, chúng ta sẽ:

- Tạo chứng chỉ TLS 1.3 tự ký dùng Ed25519 và cấu hình
  `ServerOptions`.
- Gắn kết `H3Server` và cài đặt `H3Handler` trên `H3Request` và
  `H3Response`.
- Mô hình hóa các chủ đề đăng ký dưới dạng kiểu tinh chỉnh (không dùng chuỗi thô).
- Cài đặt thân phản hồi phát luồng với `H3StreamingResponse`,
  `H3StreamWriter` và `H3DataSink`.
- Phơi bày các chỉ số Prometheus với `WeftMetricsRegistry` và `MetricsLayer`,
  đồng thời bắc cầu các ứng dụng Weft sang HTTP/3 qua `WeftH3Server`.

Toàn bộ ngăn xếp đều là thuần Verum — không dùng thư viện TLS hay QUIC bên ngoài.
Mọi byte trên đường truyền đều đi qua `core.net.tls13.handshake`,
`core.net.quic.frame` và `core.net.h3.qpack`, được bảo chứng bởi các định lý kiểm chứng
V1–V10.

## Bắt đầu nhanh {#quick-start}

Kiểm thử hàm định tuyến HTTP/3 thuần túy của `tickr` và kiểu miền tinh chỉnh `TopicName` ngoại tuyến trước khi đấu nối TLS và các socket UDP:

```verum
mount core.net.h3.request.{H3Request, H3Response};

type TopicName is Text { self.len() > 0 };

fn route_tickr(req: H3Request) -> H3Response {
    let (_, _, _, path, _, _) = req.into_parts();
    if path == "/health" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else if path == "/metrics" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else {
        H3Response.status(404_u16)
    }
}

fn main() {
    let topic: TopicName = "orders.v1";
    assert_eq(topic, "orders.v1");

    let health = route_tickr(H3Request.get("tickr.local", "/health"));
    assert_eq(health.status, 200_u16);
    let miss = route_tickr(H3Request.get("tickr.local", "/unknown"));
    assert_eq(miss.status, 404_u16);
    print(f"h3-service ok: health={health.status}, miss={miss.status}");
}
```

## 1. Khởi tạo dự án {#1-scaffold}

```bash
$ verum new tickr
$ cd tickr
```

`verum.toml`:

```toml
[cog]
name    = "tickr"
version = "0.1.0"

[language]
profile = "application"
```

Thư viện chuẩn `core` được tích hợp sẵn trong chuỗi công cụ (`verum new` cũng mặc định ghi `stdlib = "0.1"` dưới mục `[dependencies]` để ghim phiên bản trong tệp kê khai, nhưng các mô-đun `core.*` tự động phân giải mà không cần thêm phần phụ thuộc nào khác).

## 2. Chứng chỉ tự ký {#2-self-signed-certificate}

Tạo một chứng chỉ TLS 1.3 và khóa riêng tư ký bằng Ed25519 — thuật toán
chữ ký mặc định được ưu tiên bởi quá trình bắt tay TLS 1.3 của Verum
(`core.net.tls13`):

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Lệnh này tạo `tls/cert.pem` (chuỗi một chứng chỉ) và
`tls/key.pem` (khóa riêng tư Ed25519). Xác minh lại bằng
`openssl x509 -in tls/cert.pem -noout -text` — thuật toán chữ ký hiển thị
là `ED25519` và cả hai SAN đều được liệt kê. Đối với môi trường thực tế,
hãy cấp phát chứng chỉ do CA ký (ví dụ thông qua một ACME client bên ngoài)
và nạp chuỗi PEM bằng
`core.security.x509.credential.Certificate.from_pem_chain`.

## 3. Kiểu miền {#3-domain-types}

Các lượt đăng ký được định địa chỉ bằng tên chủ đề. Chủ đề phải là các slug
ASCII viết thường dài từ 1 đến 64 byte — mô hình hóa điều đó bằng kiểu tinh chỉnh
để các chuỗi không hợp lệ bị từ chối ngay tại ranh giới:

```verum
mount core.text.Text;

public type TopicName is Text where
    self.len() >= 1
    && self.len() <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');

public fn parse_topic(raw: Text) -> Result<TopicName, Text> {
    if raw.len() >= 1
        && raw.len() <= 64
        && raw.chars().all(|c|
            (c >= 'a' && c <= 'z')
            || (c >= '0' && c <= '9')
            || c == '-'
            || c == '_')
    {
        Result.Ok(raw)
    } else {
        Result.Err("topic must be 1..=64 chars of [a-z0-9_-]")
    }
}
```

Một khi `TopicName` đã được khởi tạo, các handler phía sau không cần phải
xác thực lại nữa — tinh chỉnh đi kèm cùng với kiểu.

## 4. Khung máy chủ {#4-server-scaffold}

Xây dựng `ServerOptions` với chuỗi chứng chỉ DER xếp chứng chỉ lá trước (được nạp
qua `Certificate.from_pem_chain` và chuyển đổi bằng `.der_bytes()`) cùng
một `Heap<dyn CertSigner>` để ký bản ghi bắt tay TLS 1.3.
Với các tùy chọn đó, `H3Server.bind` mở socket UDP:

```verum
mount core.net.h3.server.{H3Server, H3ServerError, ServerOptions};

async fn bound_port(options: ServerOptions) -> Result<Int, H3ServerError> {
    let address: Text = "127.0.0.1:0";
    let server = H3Server.bind(&address, options).await?;
    let port = server.local_addr().port();
    server.close().await?;
    Result.Ok(port)
}
```

## 5. Xử lý yêu cầu {#5-request-handling}

Một hàm gọi lại đồng bộ `fn(H3Request) -> H3Response` có thể được truyền vào
`server.run`. Đối với các handler bất đồng bộ, hãy cài đặt `H3Handler.serve` và
truyền một `Heap<dyn H3Handler>` vào `server.run_with`.

`H3Request` giữ kín các trường của nó và chuyển giao quyền sở hữu qua
`req.into_parts()` (hoặc mượn tải trọng qua `req.body_bytes()`).
`H3Response` phơi bày `H3Response.ok(body: List<Byte>)`,
`H3Response.status(code: UInt16)` và phương thức nối chuỗi
`.with_header(name: Text, value: Text)`:

```verum
mount core.net.h3.request.{H3Method, H3Request, H3Response};
mount core.net.h3.server.H3Handler;
mount core.net.weft.metrics.WeftMetricsRegistry;
mount self.domain.parse_topic;

public type TickrHandler is {
    public metrics: Shared<WeftMetricsRegistry>,
};

implement H3Handler for TickrHandler {
    async fn serve(&self, req: H3Request) -> H3Response {
        let (method, _scheme, _authority, path, _headers, body) = req.into_parts();
        self.metrics.counter(&Text.from("tickr_requests_total")).incr();

        match (method, path.as_str()) {
            (H3Method.Get, "/healthz") =>
                H3Response.ok("ok".into_bytes())
                    .with_header("content-type", "text/plain; charset=utf-8"),

            (H3Method.Get, "/metrics") => {
                let text = self.metrics.render_prometheus();
                H3Response.ok(text.into_bytes())
                    .with_header("content-type", "text/plain; version=0.0.4")
            }

            (H3Method.Post, "/subscribe") =>
                handle_subscribe(body).await,

            _ =>
                H3Response.status(404_u16),
        }
    }
}

async fn handle_subscribe(body: List<Byte>) -> H3Response {
    let raw = match Text.from_utf8(body.as_slice()) {
        Result.Ok(t)  => t.trim(),
        Result.Err(_) => return H3Response.status(400_u16),
    };
    let topic = match parse_topic(raw) {
        Result.Ok(t)  => t,
        Result.Err(_) => return H3Response.status(400_u16),
    };

    let ack = f"data: {{\"subscribed\":\"{topic}\"}}\n\n";
    H3Response.ok(ack.into_bytes())
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 6. Phản hồi phát luồng {#6-streaming-responses}

:::caution{title="H3Handler.serve có bộ đệm so với H3StreamingResponse phát luồng"}
`H3Handler.serve` trả về một `H3Response` có bộ đệm, vốn sở hữu toàn bộ
thân phản hồi dưới dạng `List<Byte>`. Các thân phản hồi sống lâu hoặc phân khối — như Server-Sent
Events hoặc các tệp tải xuống lớn — sử dụng `H3StreamingResponse`, `H3StreamWriter`
và `H3DataSink` từ `core.net.h3.streaming`. Mô-đun này cũng cung cấp
`BytesWriter` (bọc một `List<Byte>` có sở hữu) và `CallbackWriter`
(kéo từng khối dữ liệu từ một hàm gọi lại `fn() -> Maybe<List<Byte>> + Send`).
:::

Cài đặt `H3StreamWriter` để phát các sự kiện SSE vào một `H3DataSink` có
kiểm soát áp suất ngược điều khiển luồng:

```verum
mount core.net.h3.error.H3Error;
mount core.net.h3.streaming.{H3DataSink, H3StreamWriter, H3StreamingResponse};
mount self.domain.TopicName;

public type TopicEventWriter is {
    public topic:  TopicName,
    public events: List<Text>,
};

implement H3StreamWriter for TopicEventWriter {
    async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error> {
        for payload in &self.events {
            let frame = f"data: {{\"topic\":\"{self.topic}\",\"event\":{payload}}}\n\n";
            sink.write_text(&frame).await?;
        }
        Result.Ok(())
    }
}

public fn sse_response(topic: TopicName, events: List<Text>) -> H3StreamingResponse {
    let writer = Heap.new(TopicEventWriter { topic, events }) as Heap<dyn H3StreamWriter>;
    H3StreamingResponse.ok(writer)
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 7. Áp suất ngược {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` trả về một bộ ghi
(`H3DataSink`) và một tay cầm vận chuyển (`H3DataDrain`) dùng chung một cửa sổ
byte. Bộ ghi nhận một lát cắt mượn qua `write`, văn bản UTF-8 qua
`write_text`, hoặc một danh sách byte có sở hữu qua `write_chunk`. Khi một
đầu vào vượt quá tín dụng khả dụng, bộ ghi đưa một tiền tố vào hàng đợi và
chờ (await) thêm tín dụng.

Lớp truyền tải gọi `take_pending()` để rút cạn các byte đang xếp hàng theo đúng thứ tự.
Sau khi ghi chúng ra luồng QUIC, nó hoàn trả tín dụng bằng
`acknowledge(count)`. Việc hủy đầu rút cạn hoặc `CancellationToken` của nó
khiến bộ ghi đang chờ trả về `Result.Err(H3Error.StreamCancelled)`.

Bộ điều hợp Weft HTTP/3 sử dụng cửa sổ này trong khi phát các phản hồi
phát luồng, sau đó phát phần trailer và đóng luồng ngay khi bộ ghi
trả về `Result.Ok(())`.

## 8. Khả năng quan sát và tích hợp Weft {#8-observability-and-weft-integration}

Các chỉ số được thu thập thông qua `core.net.weft.metrics`:
`WeftMetricsRegistry` theo dõi các bộ đếm có tên (`counter`) và biểu đồ phân phối
độ trễ theo mili-giây (`histogram`), kết xuất định dạng văn bản Prometheus qua
`render_prometheus()`, và cung cấp các bản chụp tất định qua
`counter_snapshot()` và `histogram_snapshot()`.

Khi phục vụ một `Handler` hoặc `Router` của Weft qua HTTP/3, hãy bọc nó trong
`MetricsLayer` và gắn lên `WeftH3Server` (`core.net.weft.h3`):

```verum
mount core.net.weft.h3.{WeftH3Config, WeftH3Server};
mount core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry};
mount core.net.weft.service.Layer;
mount core.net.weft.router.Router;
mount core.net.tls13.handshake.server_sm.CertSigner;

async fn serve_weft_h3(
    router: Router,
    cert_chain: List<List<Byte>>,
    signer: Heap<dyn CertSigner>,
) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();
    let app = metrics_layer.wrap(router);

    let cfg = WeftH3Config.server(cert_chain, signer)
        .with_max_concurrent_requests(10_000);
    let server = WeftH3Server.bind(&"0.0.0.0:8443", app, cfg).await?;
    server.serve().await
}
```

Các dấu vết ở tầng đường truyền đi qua `core.tracing` — quá trình xử lý gói
tin QUIC, các lượt bắt tay TLS và cập nhật bảng QPACK tự động phát ra span
mà không cần gắn thêm mã đo đạc bên trong handler.

## 9. Kiểm thử dịch vụ {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on 0.0.0.0:8443

# Trong một terminal khác — dùng curl với HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"subscribed":"weather"}

$ curl --http3-only -k https://localhost:8443/metrics
# TYPE tickr_requests_total counter
tickr_requests_total 3
```

Cờ `--http3-only` ép đi qua đường truyền QUIC + HTTP/3. Mọi byte trên đường truyền
đều đi qua các mô-đun TLS 1.3, QUIC và QPACK thuần Verum, vốn
tuân thủ các vector kiểm thử trong RFC 9001 Phụ lục A để tương tác chuẩn với
các HTTP/3 client tiêu chuẩn.

## 10. Phần nào đã được kiểm chứng, phần nào chưa {#10-what-s-verified-what-isn-t}

Các bất biến giao thức được bảo chứng bằng độ phủ định lý:

| Định lý | Nội dung được chứng minh |
|---------|--------------------------|
| V1 | `derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` với các nhãn phân biệt |
| V2 | Bộ đếm thế hệ KeyUpdate đơn điệu tăng, khoảng cách phía ngang hàng ≤ 1 |
| V3 | `AckRanges.insert(pn)` bảo toàn tính không chồng lấn + thứ tự giảm dần |
| V4 | Không gian PN luôn thỏa mãn `next_pn > largest_acked` |
| V5 | Bất biến NewReno `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` |
| V6 | Số lượng CID đang hoạt động ≤ `active_connection_id_limit` |
| V7 | Ngân sách chống khuếch đại ≤ 3× số byte đã nhận |
| V8 | Chỉ số `seq` của bản ghi AEAD tăng nghiêm ngặt theo từng chiều |
| V9 | Các giới hạn tham số truyền tải (RFC 9000 §18.2) |
| V10 | Xác thực chuỗi X.509: khác rỗng + đầy đủ cạnh chữ ký |

Những phần bạn vẫn tự chịu trách nhiệm với tư cách tác giả ứng dụng:

- Xác thực lược đồ chủ đề và tải trọng (kiểu tinh chỉnh hỗ trợ tốt, nhưng bạn là người
  định nghĩa các vị từ).
- Phân quyền (tiêm `using [Auth]` từ `core.context.standard` hoặc
  thực thi kiểm tra truy cập trong handler/middleware của bạn).
- Ngữ nghĩa lưu trữ nếu bạn lưu bền vững trạng thái đăng ký.

## Xem thêm {#see-also}

- [Sổ tay thực chiến máy chủ HTTP/3](/vi/docs/cookbook/h3-server) — phiên bản súc tích hơn
  của ví dụ này.
- [Các gói tin QUIC](/vi/docs/stdlib/net/quic/packets) — định dạng đường truyền
  mà mọi byte được phát ra đều tuân thủ.
- [Bắt tay TLS 1.3](/vi/docs/stdlib/net/tls/handshake) — những gì diễn ra ở
  lượt truyền đầu tiên.
- [Kiểm chứng → phản chiếu tinh chỉnh](/vi/docs/verification/refinement-reflection)
  — cách các định lý ở trên được kiểm tra.
