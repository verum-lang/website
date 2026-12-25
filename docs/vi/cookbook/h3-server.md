---
title: Máy chủ HTTP/3
description: Gắn kết điểm cuối UDP và phục vụ yêu cầu bằng hàm gọi lại hoặc trình xử lý HTTP/3 bất đồng bộ.
locale: "vi"
canonicalId: "cookbook/h3-server"
canonicalSha256: "898344ed1a062135"
slug: "/vi/docs/cookbook/h3-server"
---

# Máy chủ HTTP/3 {#http-3-server}

## Gắn kết điểm cuối UDP {#bind-a-udp-endpoint}

Cung cấp một chuỗi chứng chỉ và một trình ký sở hữu cho `ServerOptions.from_cert`. Thao tác gắn kết sẽ mở socket. Hàm dưới đây yêu cầu hệ điều hành cấp một cổng cục bộ khả dụng và giải phóng nó trước khi trả về.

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

## Phục vụ yêu cầu {#serve-a-request}

Truyền một hàm gọi lại cho `run` để xử lý các yêu cầu hoàn chỉnh. Mỗi phản hồi được trả về trên chính luồng yêu cầu của nó. Hàm gọi lại này chuyển thân yêu cầu thành một phản hồi có mã trạng thái `200`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
}
```

Sau khi gắn kết, gọi `server.run(echo).await` trên biến máy chủ khả biến. Hai yêu cầu POST đồng thời chứa `left` và `right` sẽ nhận lại đúng các byte đó trên các luồng tương ứng của chúng.

Đối với tác vụ bất đồng bộ, triển khai `H3Handler.serve(&self, request: H3Request)` và truyền một `Heap<dyn H3Handler>` sở hữu cho `run_with`. Máy chủ chia sẻ trình xử lý này qua các tác vụ yêu cầu. Mỗi tác vụ sở hữu yêu cầu của mình và nursery sẽ đợi các tác vụ hoàn tất trước khi phản hồi của chúng được xếp hàng để truyền đi.

## Mẫu bộ định tuyến {#router-pattern}

Đối với định tuyến phức tạp hơn, hãy xây dựng trên nền `core.net.weft.router`:

```verum
mount core.net.weft.router.{Router};

let router = Router.new()
    .get(f"/health",    handle_health)
    .get(f"/users/:id", handle_user_get)
    .post(f"/users",    handle_user_post)
    .fallback(handle_404);

server.run(|req| router.dispatch(req)).await?;
```

:::caution{title="Chưa có tầng middleware, và không có mô-đun CORS hay giới hạn tần suất"}

`Router` là có thật và đầy đủ tính năng — `new` / `get` / `post` / `put` / `patch` / `delete` / `route` / `nest` / `fallback` / `dispatch` / `match_request` / `handle`. Thứ nó chưa có là `middleware`, và không có mô-đun `weft.cors` hay `weft.rate_limit` nào trong `core/net/weft` để truyền vào. `permissive()` và `token_bucket(...)` không tồn tại ở bất kỳ đâu.

`router.handler()` cũng chưa có — `dispatch` là điểm đầu vào, và `nest` cùng `fallback` là cách biểu đạt việc kết hợp hiện nay. Hãy bọc các mối quan tâm xuyên suốt trong trình xử lý của riêng bạn, hoặc trong một bộ định tuyến con được `nest`.

`H3Response` chỉ có `ok` / `status` / `with_header` / `to_field_list`; không có trình dựng thân `.text(...)`, vì vậy trình xử lý phải tự lắp ráp phần thân phản hồi.

:::

## Phản hồi truyền luồng (Streaming) {#streaming-responses}

:::warning{title="Mọi hàm dựng dưới đây đều thuộc nhóm bốn hàm không tồn tại"}

Cùng kết quả kiểm chứng như cảnh báo dưới mục **Máy chủ khả dụng tối thiểu** ở trên, đã được kiểm tra lại: `H3Response` chỉ có `ok(body)`, `status(code)`, `with_header(name, value)` và `to_field_list()`. Các ví dụ từ đây đến cuối trang gọi nối tiếp `.streaming(…)`, `.html(…)`, `.bytes(…)`, `.text(…)` và `.header(…)` — không hàm nào trong số đó được khai báo trên `H3Response`.

`.header` là trường hợp dễ nhầm lẫn nhất: nó CÓ tồn tại thật trên `Request` và `Response` trong `core/net/http.vr`, nhưng không có trên kiểu này. Một tên tồn tại ở đâu đó không có nghĩa là nó tồn tại ở đây, đó là lý do cảnh báo ở đầu trang được nhắc lại thay vì mặc định là vẫn còn hiệu lực xuống tận đây.

Các phần này mô tả một giao diện mà thư viện chưa có; hãy đọc chúng như bản phác thảo ý định, không phải hướng dẫn thực thi.

:::

Đối với phần thân chia đoạn — server-sent events, tải xuống tệp lớn — dùng dạng bộ ghi bất đồng bộ:

```verum
// Ý ĐỊNH, không phải hướng dẫn — `.header` và `.streaming` chưa được khai báo
// trên `H3Response`; xem cảnh báo ở trên. Mã biên dịch được hôm nay là
// `H3Response.ok(body)` / `.status(code)` / `.with_header(n, v)`.
server.run(|req: H3Request| async move {
    if req.path() == f"/stream" {
        // CHƯA PHÁT HÀNH. `H3Response` có bốn phương thức — `ok`, `status`,
        // `with_header`, `to_field_list` — và không có `.streaming(…)`. Một
        // thân phản hồi là `List<Byte>` được đưa cho `ok` ngay từ đầu, nên
        // không có bộ ghi nào để truyền cho closure. Khối dưới đây là
        // hình dạng mà bề mặt truyền luồng SẼ có; nó không biên dịch được.
        H3Response.ok(List.new())
            .with_header(f"content-type", f"text/event-stream")
            .streaming(|mut writer| async move {
                let mut i: Int = 0;
                while i < 100 {
                    writer.write_all(f"data: tick {i}\n\n".as_bytes()).await?;
                    Delay(Duration.from_secs(1)).await;
                    i = i + 1;
                }
                writer.finish().await
            })
    } else {
        H3Response.status(404_u16)
    }
}).await?;
```

## Đẩy từ máy chủ (Server push — RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

`push_emitter` quản lý hạn mức `MAX_PUSH_ID` của máy khách và theo dõi các promise đang chờ xử lý:

```verum
// Ý ĐỊNH, không phải hướng dẫn — cặp `req.try_push` / `req.emit_pushed`
// dưới đây không tồn tại, và `.header` / `.text` / `.html` / `.bytes`
// trên `H3Response` cũng vậy. Bề mặt push thực tế được nêu trong
// chú thích bên trong.
mount core.net.h3.push.{PushEmitter};

server.run(|mut req: H3Request| async move {
    if req.path() == f"/" {
        // Hứa trước một tài nguyên liên quan mà máy khách có thể sẽ tải.
        // `req.try_push` / `req.emit_pushed` không tồn tại. Đẩy từ máy chủ
        // đi qua `core.net.h3.push.PushEmitter` — `reserve`,
        // `grant`, `is_cancelled`, `mark_cancelled`,
        // `mark_client_goneaway` — và `reserve(encoded_headers)`
        // trả về `Result<PushReservation, PushError>`. Các tiêu đề đi vào
        // ở dạng ĐÃ MÃ HÓA, vì vậy bạn phải dựng danh sách trường trước.
        if let Some(push_id) = req.try_push(&f"/style.css").await {
            req.emit_pushed(push_id,
                H3Response.ok(f"body {{ font-family: sans-serif; }}"
                                  .as_bytes().to_list())
                    .with_header(f"content-type", f"text/css")).await?;
        }
        H3Response.ok(load_index_html().as_bytes().to_list())
    } else {
        // Phục vụ trực tiếp.
        H3Response.ok(fs.read("/var/www" + req.path()).await?)
    }
}).await?;
```

Nếu máy khách gửi `MAX_PUSH_ID = 0` (tắt tính năng đẩy), `try_push` trả về `None` và máy chủ tiếp tục mà không đẩy thêm.

## Dừng trình lắng nghe {#stop-the-listener}

Một tác vụ có thể sở hữu máy chủ và chờ `run` hoặc `run_with`. Việc hủy nursery bao ngoài sẽ hủy tác vụ cùng trình lắng nghe của nó, giải phóng cổng UDP cho lần gắn kết khác. Một máy chủ đang rảnh, được sở hữu có thể được đóng tường minh bằng `server.close().await`.

## Khả năng quan sát (Observability) {#observability}

```verum
let stats = server.stats();
print(f"active_conns={stats.active_connections} requests_handled={stats.requests_total}");
```

Xuất số liệu Prometheus đầy đủ qua `core.net.h3.stats_prometheus.expose` — tổng hợp thống kê truyền tải QUIC + bộ đếm yêu cầu H3 + tỷ lệ trúng/trượt bảng QPACK.

## Xem thêm {#see-also}

- [Khung HTTP/3](/vi/docs/stdlib/net/http3/frames) — những gì máy chủ phát ra.
- [Đẩy từ máy chủ](/vi/docs/stdlib/net/http3/server-push) — vòng đời của push_id.
- [Máy chủ QUIC](/vi/docs/cookbook/quic-server) — tầng truyền tải bên dưới.
- [`core.net.weft`](/vi/docs/stdlib/net/weft/overview) — ngăn xếp middleware.
