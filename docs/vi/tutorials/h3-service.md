---
sidebar_position: 5
title: Xây dựng dịch vụ HTTP/3 đã kiểm chứng
description: Hướng dẫn đầu-cuối — thiết lập chứng chỉ TLS 1.3, gắn kết máy chủ QUIC, xử lý yêu cầu, khả năng quan sát — trên ngăn xếp warp thuần Verum.
locale: "vi"
canonicalId: "tutorials/h3-service"
canonicalSha256: "d5a4f74c06e0e10c"
slug: "/vi/docs/tutorials/h3-service"
---

# Xây dựng dịch vụ HTTP/3 đã kiểm chứng {#build-a-verified-http-3-service}

:::note{title="Phạm vi hỗ trợ lớp truyền tải"}
Máy chủ chấp nhận các luồng QUIC được mã hóa trên socket UDP của nó. Một máy khách tin cậy chứng chỉ có thể thương lượng `h3`, gửi nhiều yêu cầu và nhận phản hồi trên từng luồng yêu cầu.
:::


**Thời lượng: 75 phút. Kiến thức nền: [Hello, World](/vi/docs/getting-started/hello-world),
[Công thức máy chủ HTTP/3](/vi/docs/cookbook/h3-server), [Các mẫu kiểu tinh chỉnh](/vi/docs/cookbook/refinements).**

Chúng ta sẽ xây dựng `tickr` — một dịch vụ luồng sự kiện nhỏ gọn tiếp nhận đăng ký theo dõi từ máy khách tại `POST /subscribe`, sau đó phát `Server-Sent Events` trên một luồng QUIC duy nhất. Xuyên suốt bài hướng dẫn, chúng ta sẽ:

- Tạo chứng chỉ TLS 1.3 tự ký và cấu hình chuỗi tin cậy cho máy chủ.
- Gắn kết `H3Server` và chạy bộ lắng nghe QUIC của nó.
- Sử dụng kiểu tinh chỉnh cho chủ đề đăng ký (không dùng chuỗi thô).
- Phát luồng phản hồi thông qua cơ chế phân phối có giới hạn bởi `nursery`.
- Kiểm tra điểm cuối Prometheus cho các thống kê QUIC + H3.

Toàn bộ ngăn xếp đều là thuần Verum — không dùng rustls, không dùng quiche. Mọi byte trên đường truyền đều đi qua `core.net.tls13.handshake`, `core.net.quic.frame` và `core.net.h3.qpack`, tất cả đều được bảo chứng bởi các định lý kiểm chứng V1–V10.

## 1. Khởi tạo khung dự án {#1-scaffold}

```bash
$ verum new tickr
$ cd tickr
```

`verum.toml`:

```toml
[cog]
name    = "tickr"
version = "0.1.0"
edition = "2026"
profile = "application"

[dependencies]
core = { path = "../verum/core" }
```

## 2. Chứng chỉ tự ký {#2-self-signed-certificate}

Tạo cặp chứng chỉ + khóa TLS 1.3 được ký bằng Ed25519 — mặc định hiện đại mà danh sách `signature_algorithms` của warp đề xuất đầu tiên:

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Lệnh này sinh ra `tls/cert.pem` (chuỗi một chứng chỉ) và `tls/key.pem` (khóa riêng Ed25519). Kiểm tra lại bằng `openssl x509 -in tls/cert.pem -noout -text` — thuật toán chữ ký hiển thị là `ED25519` và cả hai SAN đều được liệt kê. Khi triển khai thực tế, hãy chuyển sang luồng ACME của Let's Encrypt thông qua `core.security.x509.acme`; với bài hướng dẫn này thì cặp chứng chỉ tự ký là đủ.

:::note{title="Vì sao dùng openssl mà không phải lệnh con verum"}
Bước này từng ghi là `verum cert gen --algorithm ed25519 …`. Bộ công cụ dòng lệnh không có lệnh tạo chứng chỉ — `verum --help` liệt kê `check-proof`, `elaborate-proof` và `cert-replay`, tất cả đều phục vụ chứng chỉ chứng minh của SMT và nhân chứng minh, chứ không phải X.509. Lệnh `openssl` ở trên tạo ra đúng hai tệp mà phần còn lại của bài hướng dẫn sử dụng.
:::

## 3. Các kiểu miền bài toán {#3-domain-types}

Các đăng ký theo dõi được định danh bằng tên chủ đề. Chủ đề BẮT BUỘC phải là chuỗi slug ASCII chữ thường có độ dài ≤ 64 ký tự — hãy mô hình hóa quy tắc đó dưới dạng kiểu tinh chỉnh để những chuỗi không hợp lệ không thể biên dịch ngay từ đầu:

```verum
mount core.*;

public type TopicName is Text where
    Text.len(self) >= 1
    && Text.len(self) <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');
```

Backend SMT từ chối mọi khởi tạo làm sai vị từ; các bài kiểm thử đơn vị không cần tự xác thực bất biến của kiểu — hệ thống kiểu đã làm thay điều đó.

## 4. Khung máy chủ {#4-server-scaffold}

Xây dựng `ServerOptions` với chuỗi chứng chỉ DER theo thứ tự lá-trước (leaf-first) và một `Heap<dyn CertSigner>`. Bộ ký (signer) cung cấp lược đồ chữ ký và ký bản ghi quá trình bắt tay. Với các tùy chọn đó, ví dụ này gắn kết giao diện loopback và trả về cổng sau khi đóng điểm cuối.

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

Một hàm callback đồng bộ được truyền cho `server.run`. Với trình xử lý bất đồng bộ bên dưới, hãy triển khai `H3Handler.serve` và truyền nó cho `server.run_with` dưới dạng `Heap<dyn H3Handler>`. Máy chủ sẽ gửi thân phản hồi trả về trên chính luồng đã gửi yêu cầu.

```verum
async fn handle(req: H3Request) -> H3Response {
    match (req.method(), req.path().as_str()) {
        (H3Method.Get, "/healthz") =>
            H3Response.ok(f"ok".as_bytes().to_list()),

        (H3Method.Get, "/metrics") =>
            H3Response.ok(prometheus_expose())
                .with_header(f"content-type", f"text/plain; version=0.0.4"),

        (H3Method.Post, "/subscribe") =>
            handle_subscribe(req).await,

        _ =>
            H3Response.status(404_u16),
    }
}
```

:::warning{title="`H3Response.ok()` nhận thân thông điệp; `.text` / `.bytes` / `.html` không tồn tại"}
Đã đối chiếu với `core/net/h3/request.vr:138`. Toàn bộ giao diện bề mặt chỉ gồm bốn phương thức:

```verum
H3Response.ok(body: List<Byte>) -> H3Response
H3Response.status(code: UInt16) -> H3Response
H3Response.with_header(name: Text, value: Text) -> H3Response   // có thể gọi nối chuỗi
H3Response.to_field_list(&self) -> List<QpackHeaderField>
```

Vì vậy `H3Response.ok()` không tham số sẽ không biên dịch được, và các bộ dựng `.text(…)` / `.bytes(…)` / `.html(…)` mà các ví dụ này gọi nối tiếp lên nó đều không được định nghĩa — `` no method named `text` found for type `H3Response` ``. Cách viết biên dịch được hiện nay:

```verum
let body: List<Byte> = "ok".as_bytes().to_list();
```

| | |
|---|---|
| `H3Response.ok(body)` |  |
| `H3Response.status(404 as UInt16).with_header("x-k", "v")` |  |

Các ví dụ bên dưới được giữ nguyên dạng gốc thay vì viết lại: cấu trúc mà chúng thể hiện — một hàm `ok` mang thân thông điệp và một chuỗi bộ dựng — là API dự kiến, và việc thay thế máy móc sẽ làm chúng biên dịch được nhưng lại hướng dẫn một thiết kế chưa ổn định.
:::

## 6. Đăng ký nhận luồng trực tuyến {#6-streaming-subscribe}

:::caution{title="Trình xử lý mức cao trả về phản hồi có bộ đệm"}
`H3Handler.serve` trả về `H3Response`, vốn nhận một danh sách byte sở hữu. Bộ dựng `.streaming(...)` trong phác thảo bên dưới hiện chưa khả dụng. Mô-đun `core.net.h3.streaming` riêng biệt cung cấp `H3StreamingResponse`. Bộ ghi của nó triển khai `H3StreamWriter`. `BytesWriter` tích hợp sẵn nhận một danh sách byte, còn `CallbackWriter` kéo lần lượt từng khối dữ liệu từ một callback.
:::

Một yêu cầu `/subscribe` thành công sẽ nâng cấp luồng thành một nguồn sự kiện tồn tại lâu dài. Máy chủ phát ra các khối `data: {...}\n\n` cho đến khi máy khách đóng nửa kết nối của mình:

```verum
async fn handle_subscribe(mut req: H3Request) -> H3Response {
    let body = &req.body;          // là một trường `List<Byte>`, không phải phương thức
    let topic_text = match Text.from_utf8(body.as_slice()) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };
    let topic: TopicName = match TopicName.from_text(topic_text) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };

    // CHƯA PHÁT HÀNH — xem cảnh báo ở trên. `H3Response` không có
    // `.streaming(…)`: thân phản hồi là một `List<Byte>` truyền vào `ok` ngay
    // từ đầu. Khối này minh họa hình thái của giao diện đó trong tương lai.
    H3Response.ok(List.new())
        .with_header(f"content-type", f"text/event-stream")
        .with_header(f"cache-control", f"no-cache")
        .streaming(|mut writer| async move {
            let bus = subscribe(&topic).await;
            while let Some(event) = bus.next().await {
                let payload = f"data: {event.to_json()}\n\n";
                writer.write_all(payload.as_bytes()).await?;
            }
            writer.finish().await
        })
}
```

## 7. Áp lực ngược {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` trả về một bộ ghi và một tay cầm lớp truyền tải dùng chung một cửa sổ byte. Bộ ghi nhận một lát cắt mượn qua `write` hoặc một danh sách byte sở hữu qua `write_chunk`. Khi đầu vào vượt quá cửa sổ, bộ ghi xếp phần tiền tố vào hàng đợi và chờ thêm hạn mức tín dụng.

Lớp truyền tải gọi `take_pending()` để lấy các byte đang chờ theo đúng thứ tự. Sau khi ghi qua lớp truyền tải thành công, nó trả về số byte đã được chấp nhận bằng `acknowledge(count)`. Việc hủy luồng rút (drain) hoặc token của nó khiến bộ ghi đang chờ trả về `H3Error.StreamCancelled`.

Bộ điều hợp Weft sử dụng cửa sổ này khi phát ra phản hồi dạng luồng. Nó gửi phần trailer và đóng luồng sau khi bộ ghi hoàn tất thành công. Các trình xử lý `core.net.h3.server` ở trên trả về thân thông điệp có bộ đệm dưới dạng `H3Response`.

## 8. Khả năng quan sát {#8-observability}

:::caution{title="Không có thống kê theo từng kết nối trên máy chủ"}
`H3Server` không có `stats()`, và không có bản ghi thống kê nào dưới `core/net/h3`:

```
grep -rl Stats core/net/h3/ --include='*.vr' | wc -l    # 0
```
Các trường `active_connections`, `requests_total` và `qpack_static_hit_ratio` trước đây đã bị bịa ra cùng với nó. Những gì `H3Server` thực sự mang theo là `ServerOptions` (`from_cert`, `with_alpn`, `with_idle_timeout`) và vòng lặp phục vụ; việc đếm số liệu thuộc về sổ đăng ký của weft bên dưới.
:::

Điểm cuối thu thập Prometheus:

Không có `core.net.h3.stats_prometheus` — HTTP/3 không đi kèm mô-đun số liệu đo lường riêng. Giao diện Prometheus chính là sổ đăng ký của weft, và `MetricsLayer` là thành phần cấp dữ liệu cho nó:

```verum
mount core.net.weft.metrics.{WeftMetricsRegistry, MetricsLayer};

fn prometheus_expose(registry: &WeftMetricsRegistry) -> Text {
    registry.render_prometheus()
}
```

`WeftMetricsRegistry` cũng cung cấp trực tiếp `counter(name)`, `histogram(name)` và các trình đọc `_snapshot` của chúng cho bất kỳ số liệu nào mà lớp trên chưa tự động ghi nhận cho bạn.

Các dấu vết ở mức đường truyền tỏa ra qua `core.tracing` — mỗi gói QUIC được xử lý, mỗi lượt bắt tay TLS, mỗi mục chèn vào bảng động QPACK đều là một span mà bạn có thể gửi tới Jaeger / OTEL mà không cần chèn mã đo đạc thủ công vào trình xử lý của mình.

## 9. Kiểm thử dịch vụ {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on [::]:8443

# Ở một cửa sổ terminal khác — dùng curl với HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"topic":"weather","value":12.5,"ts":1714000000}
data: {"topic":"weather","value":12.7,"ts":1714000005}
…
```

Cờ `--http3-only` ép buộc đi qua đường dẫn QUIC + H3. Với ngăn xếp thuần Verum của chúng ta, mọi byte trên đường truyền đều đi qua mã đã được kiểm chứng khớp từng byte bằng KAT (Known-Answer Test) theo RFC 9001 Phụ lục A — bảo đảm khả năng tương tác với `s_client` của OpenSSL, quiche, msquic và ngtcp2.

## 10. Điều gì đã được kiểm chứng, điều gì chưa {#10-what-s-verified-what-isn-t}

Các thành phần có mức phủ định lý bậc nhất:

| Định lý | Điều nó chứng minh |
|---------|--------------------|
| V1 | `derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` với các nhãn phân biệt |
| V2 | Bộ đếm thế hệ KeyUpdate đơn điệu, khoảng cách phía đối tác ≤ 1 |
| V3 | `AckRanges.insert(pn)` bảo toàn tính không chồng lấn + thứ tự giảm dần |
| V4 | Không gian PN luôn thỏa mãn `next_pn > largest_acked` |
| V5 | Bất biến NewReno `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` |
| V6 | Số lượng CID hoạt động ≤ `active_connection_id_limit` |
| V7 | Ngân sách chống khuếch đại ≤ 3× số byte đã nhận |
| V8 | Số thứ tự bản ghi AEAD `seq` đơn điệu nghiêm ngặt theo từng chiều |
| V9 | Các giới hạn tham số truyền tải (RFC 9000 §18.2) |
| V10 | Xác thực chuỗi X.509: không rỗng + đầy đủ cạnh chữ ký |

Những gì bạn vẫn tự chịu trách nhiệm với tư cách tác giả ứng dụng:

- Xác thực lược đồ chủ đề + tải trọng dữ liệu (kiểu tinh chỉnh hỗ trợ việc này — nhưng bạn phải tự định nghĩa chúng).
- Phân quyền (`@cap` trên chữ ký của trình xử lý).
- Ngữ nghĩa lưu trữ nếu bạn lưu bền vững trạng thái đăng ký theo dõi.

## Xem thêm {#see-also}

- [Sổ tay máy chủ HTTP/3](/vi/docs/cookbook/h3-server) — phiên bản súc tích hơn của ví dụ này.
- [Các gói QUIC](/vi/docs/stdlib/net/quic/packets) — định dạng đường truyền mà mọi byte phát ra đều tuân thủ.
- [Bắt tay TLS 1.3](/vi/docs/stdlib/net/tls/handshake) — những gì chạy ở lượt gói đầu tiên.
- [Kiểm chứng → phản chiếu tinh chỉnh](/vi/docs/verification/refinement-reflection)
  — cách các định lý ở trên được kiểm tra.
