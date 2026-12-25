---
title: Máy khách HTTP/3
description: "Cấu hình thiết lập máy khách HTTP/3, yêu cầu và phản hồi với `core.net.h3.client.H3Client` trên nền ngăn xếp QUIC thuần Verum."
locale: "vi"
canonicalId: "cookbook/h3-client"
canonicalSha256: "18e7e772273ec313"
slug: "/vi/docs/cookbook/h3-client"
---

# Máy khách HTTP/3 {#http-3-client}

Các API thông điệp và khung HTTP/3 vận hành trên các byte luồng QUIC. `H3Client`
phân giải địa chỉ máy đồng cấp và đưa vào hàng đợi các luồng đơn hướng điều
khiển HTTP/3 và QPACK ban đầu trong một `H3Connection` trong bộ nhớ, trong khi
các hook gửi/nhận truyền tải mạng QUIC của nó hiện chưa được nối để trao đổi
byte với máy đồng cấp. Các ví dụ dưới đây bao gồm việc cấu hình tùy chọn và
thiết lập máy khách, tạo yêu cầu và kiểm tra phản hồi trong bộ nhớ.

## Cấu hình giới hạn phần trường (field-section limit) {#configure-a-field-section-limit}

Quảng bá giới hạn 32 KiB đối với các phần trường chưa giải nén mà máy đồng cấp
gửi tới. `H3Settings.defaults()` bỏ qua thiết lập này (`field_section_limit()`
trả về `Maybe.None`). Truyền `0_u64` sẽ quảng bá giới hạn hữu hạn bằng không
byte; các giá trị lớn hơn `QUIC_VARINT_MAX` (`2⁶² − 1`) sẽ trả về
`H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Truyền thiết lập trả về cho `ClientOptions.default().with_settings(settings)`
trước khi tạo máy khách. `ClientOptions.default()` khởi đầu với kho chứng chỉ
tin cậy rỗng (`TrustStore.empty()`), ALPN `[b"h3"]`, `idle_timeout` là 30 giây,
`connect_timeout` là 10 giây, và `verify_hostname: true`; gọi
`ClientOptions.with_system_trust()` để nạp các neo tin cậy hệ thống khi khả dụng.

## Tạo yêu cầu {#build-a-request}

`H3Request.get(authority, path)` tạo một yêu cầu HTTPS GET. Dùng
`H3Request.post(authority, path, body)` cho thân yêu cầu sở hữu kiểu
`List<Byte>` và nối chuỗi `with_header(name, value)` để thêm `content-type` hoặc
các trường tiêu đề khác. `to_field_list()` phát ra bốn giả tiêu đề yêu cầu
(`:method`, `:scheme`, `:authority`, `:path`) trước tiên, theo sau là các tiêu
đề thông thường theo thứ tự chèn.

```verum
mount core.net.h3.request.H3Request;

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}
```

Trên một `H3Client`, `send(&req).await` đưa yêu cầu vào hàng đợi trên luồng hai
chiều tiếp theo của máy khách và bơm cho đến khi có phản hồi hoặc hết
`idle_timeout`. Các phương thức tiện ích `get(path).await` và
`post(path, content_type, body).await` tái sử dụng authority được phân tích từ
URL kết nối.

## Đọc phản hồi {#read-a-response}

Đọc trực tiếp các trường công khai của `H3Response`: `status` là `UInt16`,
`body` là `List<Byte>` sở hữu, và `headers` cùng `trailers` là danh sách các giá
trị `QpackHeaderField` (`name` và `value` kiểu văn bản). Duyệt theo thứ tự danh
sách khi tên trường lặp lại có ý nghĩa quan trọng. Một danh sách `trailers` rỗng
biểu thị phản hồi không có phần trường hậu tố (trailing field section).

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

Khi dựng một phản hồi, dùng `H3Response.ok(body)` cho mã trạng thái `200_u16`
hoặc `H3Response.status(code)` cho mã trạng thái tường minh. Nối thêm tiêu đề
bằng `with_header(name, value)`. Bạn có thể gán `body` và `trailers` trước khi
truyền phản hồi cho `H3Connection.send_response`. Xem
[tổng quan mô-đun HTTP/3](/vi/docs/stdlib/net/http3/).

## Truyền tải và khôi phục phiên {#transport-and-resumption}

`H3Client.connect(url_text, opts).await` phân tích URL `https` (trả về
`H3ClientError.UnsupportedScheme` cho mọi lược đồ khác), phân giải địa chỉ máy
đồng cấp qua `core.net.dns.resolve_async` (hoặc phân tích trực tiếp địa chỉ IPv6
đặt trong ngoặc vuông), và tạo một `H3Connection.new_client(opts.settings)`
trong bộ nhớ. Kiểm tra trạng thái đã phân giải bằng `authority()`, `peer_addr()`,
và `selected_alpn()`.

`H3Client.connect_resumed(url_text, opts, session, early_data).await` trước tiên
kiểm tra `early_data.len()` với `session.early_data_limit()`, trả về
`H3ClientError.EarlyDataTooLarge` nếu vượt ngưỡng trước khi ủy thác cho
`H3Client.connect`. Việc gửi yêu cầu, nhận phản hồi từ máy đồng cấp và xác nhận
chấp nhận dữ liệu sớm (early-data) đòi hỏi phải có một tầng truyền tải luồng
QUIC được gắn kèm; nếu không có, `send`, `get`, và `post` sẽ đợi đến khi hết
`opts.idle_timeout` và trả về `H3ClientError.Timeout`. Giới hạn phần trường kiểm
soát kích thước tiêu đề HTTP/3 độc lập với giới hạn dữ liệu sớm của ticket.

## Lỗi {#errors}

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

`H3Layer(_)` bọc mô hình lỗi RFC 9114 §8.1 — xem
[danh mục lỗi HTTP/3](/vi/docs/stdlib/net/http3/).

## Xem thêm {#see-also}

- [Khung HTTP/3](/vi/docs/stdlib/net/http3/frames) — tầng truyền trên dây mà
  `H3Client` phát ra.
- [QPACK](/vi/docs/stdlib/net/http3/qpack) — cách nén các tiêu đề yêu cầu.
- [`core.net.quic.api.QuicClient`](/vi/docs/cookbook/quic-client) — tầng truyền
  tải bên dưới.
