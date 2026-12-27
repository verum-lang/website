---
title: Máy khách HTTP/3
description: Gửi yêu cầu HTTP/3 qua QUIC với core.net.http3.Http3Client và cấu hình các thiết lập HTTP/3 cấp thấp, khung truyền tải và yêu cầu với core.net.h3.
locale: "vi"
canonicalId: "cookbook/h3-client"
canonicalSha256: "41be3db62a011dfb"
slug: "/vi/docs/cookbook/h3-client"
---

# Máy khách HTTP/3 {#http-3-client}

Verum cung cấp bộ công cụ máy khách HTTP/3 ở hai tầng:

- **`core.net.http3.client.Http3Client`** — máy khách HTTP/3 thuần Verum đầu-cuối trên nền `QuicConnection` (RFC 9114 + RFC 9204 QPACK), sẵn sàng kết nối tới các máy chủ QUIC thực tế và trao đổi yêu cầu cùng phản hồi HTTP/3.
- **`core.net.h3`** — khung HTTP/3 chuẩn tắc ở mức đường truyền (`core.net.h3.frame`), `SETTINGS` (`H3Settings`), `H3Request` / `H3Response`, `H3Connection` và mặt tiền `core.net.h3.client.H3Client` trong bộ nhớ.

`core.net.http3.error.Http3ErrorCode` là bản tái xuất trực tiếp của
`core.net.h3.error.H3ErrorCode`, còn các hằng số đường truyền khung / `SETTINGS` nằm trong
`core.net.h3.frame`.

## Bắt đầu nhanh {#quick-start}

Cấu hình `H3Settings` theo RFC 9114, dựng một `H3Request`, mã hóa nó thành các trường
tiêu đề QPACK và phân tích ngược lại bằng `parse_request_from_fields`:

```verum
mount core.net.h3.request.{H3Request, parse_request_from_fields};
mount core.net.h3.settings.{H3Settings};

fn main() {
    let settings = H3Settings.defaults()
        .with_field_section_limit(16384_u64)
        .unwrap();
    assert_eq(settings.field_section_limit(), Maybe.Some(16384_u64));

    let req = H3Request.get("api.verum-lang.org", "/v1/health")
        .with_header("accept", "application/json");
    let fields = req.to_field_list();
    let parsed = parse_request_from_fields(&fields, List.new()).unwrap();
    let (_, _, authority, path, _, _) = parsed.into_parts();
    assert_eq(authority, "api.verum-lang.org");
    assert_eq(path, "/v1/health");
    print(f"h3-client ok: {authority}{path}");
}
```

## Yêu cầu HTTP/3 đầu-cuối với `Http3Client` {#end-to-end-http-3-requests-with-http3client}

`Http3Client.connect(&peer, config).await?` thiết lập một kết nối QUIC
(tự động thêm ALPN `"h3"` nếu `config.alpn` rỗng), mở ba luồng đơn hướng theo
RFC 9114 §6.2 (điều khiển với `SETTINGS`, bộ mã hóa QPACK và bộ giải mã QPACK),
và trả về một tay cầm máy khách có thể tái sử dụng.

Phát yêu cầu qua `client.request(method, &path, &headers, body_slice).await?`
và đóng gọn gàng bằng `client.close().await?`:

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.http.{Method};
mount core.net.http2.hpack.{HeaderField};
mount core.net.http3.client.{Http3Client, Http3Response};
mount core.net.quic.{QuicConfig};
mount core.time.duration.{Duration};

async fn fetch_and_post(host: &Text, port: Int) -> Result<Text, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["h3"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_max_idle_timeout(Duration.from_secs(30));

    let client = Http3Client.connect(&peer, config)
        .await
        .map_err(|e| f"h3 connect: {e}")?;

    // 1. Yêu cầu GET
    let get_headers: List<HeaderField> = [
        HeaderField.new("accept", "application/json"),
    ];
    let get_resp: Http3Response = client
        .request(Method.Get, &"/v1/health", &get_headers, &[])
        .await
        .map_err(|e| f"h3 GET: {e}")?;
    print(f"GET /v1/health -> {get_resp.status.code()} ({get_resp.body.len()} bytes)");

    // 2. Yêu cầu POST kèm tải trọng JSON
    let payload: Text = "{\"name\":\"widget\"}";
    let post_headers: List<HeaderField> = [
        HeaderField.new("content-type", "application/json"),
        HeaderField.new("accept", "application/json"),
    ];
    let post_resp: Http3Response = client
        .request(Method.Post, &"/v1/items", &post_headers, payload.as_bytes())
        .await
        .map_err(|e| f"h3 POST: {e}")?;

    let body_text = Text.from_utf8_lossy(post_resp.body.as_slice());

    client.close().await.map_err(|e| f"h3 close: {e}")?;
    Result.Ok(body_text)
}
```

Kiểm tra trực tiếp `Http3Response` thông qua các trường công khai của nó:

| Trường | Kiểu | Mô tả |
| --- | --- | --- |
| `status` | `StatusCode` | Trạng thái HTTP đã giải mã (`resp.status.code()`, `resp.status.is_success()`). |
| `headers` | `List<HeaderField>` | Các tiêu đề phản hồi theo thứ tự đường truyền (`h.name()`, `h.value()`). |
| `body` | `List<Byte>` | Toàn bộ tải trọng phản hồi được tái lắp ghép từ các khung `DATA`. |
| `trailers` | `List<HeaderField>` | Các tiêu đề cuối (trailer) gửi sau `DATA`, nếu có. |

## Xử lý `Http3Error` và mã lỗi đường truyền {#handling-http3error-and-wire-error-codes}

Các thao tác của `Http3Client` trả về `Result<T, Http3Error>` (`core.net.http3.error`).
Khớp mẫu trên các biến thể của `Http3Error` và so sánh `Http3ErrorCode` với các hằng số
RFC 9114 §8.1 và RFC 9204 §6:

```verum
mount core.net.http3.error.{Http3Error, Http3ErrorCode};

fn is_retryable_h3(err: &Http3Error) -> Bool {
    match err {
        Http3Error.StreamError { code, .. } =>
            code.value() == Http3ErrorCode.H3_REQUEST_REJECTED
                || code.value() == Http3ErrorCode.H3_REQUEST_CANCELLED,
        Http3Error.ConnectionError { code, .. } =>
            code.value() == Http3ErrorCode.H3_EXCESSIVE_LOAD,
        _ => false,
    }
}
```

Các biến thể của `Http3Error` gồm `ConnectionError { code, reason }`,
`StreamError { stream_id, code, reason }`, `FrameError(Text)`,
`QpackError(Text)`, `ResponseWriter(H3Error)`, `NeedMore` và `Closed`.

## Thiết lập, yêu cầu và khung cấp thấp `core.net.h3` {#low-level-core-net-h3-settings-requests-and-framing}

Dùng trực tiếp `core.net.h3` khi xây dựng máy trạng thái HTTP/3 tùy biến,
kiểm thử bộ mã hóa/giải mã đường truyền QPACK / khung, hoặc điều khiển `H3Connection`
trên lớp truyền tải của riêng bạn.

### Cấu hình giới hạn phần trường {#configure-a-field-section-limit}

Quảng bá giới hạn 32 KiB đối với các phần trường chưa giải nén mà máy đồng cấp
gửi tới. `H3Settings.defaults()` bỏ qua thiết lập này (`field_section_limit()` trả về
`Maybe.None`). Truyền `0_u64` sẽ quảng bá giới hạn hữu hạn bằng không byte; các giá trị
lớn hơn `QUIC_VARINT_MAX` (2⁶² − 1) sẽ trả về `H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.h3.error.{H3Error};

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Truyền cấu hình thiết lập trả về vào `ClientOptions.default().with_settings(settings)`
khi cấu hình struct tùy chọn `core.net.h3.client`. `ClientOptions.default()`
khởi đầu với kho tin cậy rỗng (`TrustStore.empty()`), ALPN `[b"h3"]`,
`idle_timeout` 30 giây, `connect_timeout` 10 giây và
`verify_hostname: true`; gọi `ClientOptions.with_system_trust()` để nạp
các gốc tin cậy hệ thống khi khả dụng.

### Xây dựng `H3Request` và kiểm tra `H3Response` {#build-an-h3request-and-inspect-an-h3response}

`H3Request.get(authority, path)` tạo một yêu cầu HTTPS GET. Dùng
`H3Request.post(authority, path, body)` cho thân `List<Byte>` có sở hữu và
nối chuỗi `with_header(name, value)` để thêm các tiêu đề thông thường. `to_field_list()`
phát bốn tiêu đề giả của yêu cầu (`:method`, `:scheme`, `:authority`,
`:path`) trước tiên, theo sau là các tiêu đề thông thường theo thứ tự chèn.

```verum
mount core.net.h3.request.{H3Request, H3Response};

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

Trên `H3Response`, `status` có kiểu `UInt16`, `body` có kiểu `List<Byte>`, còn `headers` /
`trailers` có kiểu `List<QpackHeaderField>`. Khởi tạo phản hồi bằng
`H3Response.ok(body)` hoặc `H3Response.status(code)` cộng thêm `.with_header(name, value)`.

### Mặt tiền trong bộ nhớ `H3Client` và kiểm tra nối lại phiên {#h3client-in-memory-facade-and-resumption-checks}

:::note{title="Http3Client so với core.net.h3.client.H3Client"}

Hãy dùng `core.net.http3.client.Http3Client` (mục đầu tiên ở trên) cho các yêu cầu
mạng thực tế qua QUIC. `core.net.h3.client.H3Client` phân giải địa chỉ máy đồng cấp
và chuẩn bị một `H3Connection.new_client(opts.settings)` trong bộ nhớ
(phơi bày `authority()`, `peer_addr()` và `selected_alpn()`), trong khi các hook
truyền tải gửi/nhận QUIC của nó chưa được nối để trao đổi byte với máy đồng cấp —
gọi `send`, `get` hoặc `post` sẽ chờ đến `opts.idle_timeout` và trả về
`H3ClientError.Timeout`.

:::

`H3Client.connect(url_text, opts).await` kiểm tra hợp lệ một URL `https` (trả về
`H3ClientError.UnsupportedScheme` cho bất kỳ scheme nào khác) và phân giải máy đồng cấp
qua `core.net.dns.resolve_async` (hoặc phân tích trực tiếp một IPv6 literal đặt trong ngoặc vuông).
`H3Client.connect_resumed(url_text, opts, session, early_data).await` trước tiên
kiểm tra `early_data.len()` đối chiếu với `session.early_data_limit()`, trả về
`H3ClientError.EarlyDataTooLarge` khi vượt quá trước khi ủy quyền cho `connect`.

```verum
public type H3ClientError is
      UrlParse(UrlError)
    | UnsupportedScheme(Text)
    | Resolve(Text)
    | Trust(TrustError)
    | Transport(Text)
    | Handshake(Text)
    | H3Layer(H3Error)
    | Timeout
    | EarlyDataTooLarge(Int)
    | Closed;
```

## Xem thêm {#see-also}

- [Tổng quan mô-đun HTTP/3](/vi/docs/stdlib/net/http3/) — mã lỗi và máy trạng thái kết nối.
- [Khung HTTP/3](/vi/docs/stdlib/net/http3/frames) — mã hóa khung đường truyền và các hằng số `SETTINGS`.
- [QPACK](/vi/docs/stdlib/net/http3/qpack) — cách nén tiêu đề yêu cầu và phản hồi.
- [Máy khách QUIC](/vi/docs/cookbook/quic-client) — lớp truyền tải `QuicConnection` bên dưới.
- [Máy chủ HTTP/3](/vi/docs/cookbook/h3-server) — phía máy chủ tương ứng.
