---
sidebar_position: 11
title: "Định danh khối lượng công việc SPIFFE"
description: "Cấu hình TrustBundleProvider và SpiffeAuthLayer của Weft, diễn giải các từ chối thông tin xác thực HTTP và kiểm tra ngữ nghĩa khớp của Principal."
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal và AuthRejection được cài đặt trong core.net.weft.spiffe; việc xác minh mật mã SVID hiện đang fail-closed trong khi chờ tích hợp bộ xác minh, và chưa có hàng tuân thủ riêng trong INVENTORY.md."
locale: "vi"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "4b8f98e2ecf6ac7a"
slug: "/vi/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` tích hợp định danh khối lượng công việc SPIFFE vào đường ống middleware của Weft thông qua `SpiffeAuthLayer<P>` và `TrustBundleProvider`. Mọi thành phần công khai đều được tái xuất từ mô-đun tổng `core.net.weft`.

:::warning{title="Giới hạn xác thực SVID đóng khi lỗi (fail-closed) hiện tại"}
Cả hai điểm vào xác thực lúc chạy (`runtime_validate_jwt_svid` và `runtime_validate_x509_svid` trong `core/net/weft/spiffe.vr`) hiện tại đều **fail closed** (từ chối mặc định) và trả về `AuthRejection.InvalidCredential` bất cứ khi nào có mặt gói tin cậy khớp. Do đó, `SpiffeAuthLayer` hiện từ chối mọi yêu cầu với HTTP 401 (hoặc 403 khi chưa nạp gói tin cậy nào), và không có `Principal` nào được xác thực đi tới handler bên trong cho đến khi phần xác minh mật mã SVID được nối vào.
:::

## Các kiểu cốt lõi {#core-types}

```verum
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;

public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

- `SpiffeAuthLayer.jwt(provider)` và `SpiffeAuthLayer.mtls(provider)` nhận quyền sở hữu một `TrustBundleProvider` bên trong `Shared<P>`. Việc bọc các handler qua `ServiceBuilder.layer(&auth)` chia sẻ cùng tay cầm nhà cung cấp đó để các gói tin cậy có thể được làm mới tại chỗ.
- `JwtBundle` và `X509Bundle` đến từ `core.security.spiffe.svid`.

## Xử lý yêu cầu và ánh xạ từ chối HTTP {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: đọc tiêu đề `authorization` và yêu cầu tiền tố `Bearer `.
- **`AuthMode.Mtls`**: đọc văn bản chứng chỉ ngang hàng từ `x-weft-client-cert` (hãy coi tiêu đề này là đầu vào chưa xác minh trừ khi được tước bỏ và điền độc quyền bởi một điểm kết thúc TLS đáng tin cậy).
- Khi xác thực thành công, `SpiffeAuthHandler` đóng dấu `x-weft-spiffe-id` bằng `principal.spiffe_id().to_uri()` trước khi gọi handler bên trong.
- Khi từ chối, `SpiffeAuthHandler<P, H>` trả về một `Response` HTTP hoàn chỉnh (giữ nguyên `Handler.Error = H.Error`):

| Điều kiện yêu cầu | Biến thể `AuthRejection` | Trạng thái HTTP | Thân phản hồi |
| --- | --- | :---: | --- |
| Thiếu tiêu đề bắt buộc | `MissingCredential` | `401` | `missing credential` |
| Tiêu đề JWT thiếu tiền tố `Bearer ` | `InvalidCredential` | `401` | `invalid credential` |
| Có thông tin xác thực, thiếu gói tin cậy khớp | `UntrustedSource` | `403` | `untrusted issuer` |
| Có cả thông tin xác thực và gói tin cậy khớp (nhánh fail-closed hiện tại) | `InvalidCredential` | `401` | `invalid credential` |
| SVID đã hết hạn | `Expired` | `401` | `credential expired` |

`AuthRejection` phơi bày `http_status(&self) -> Int`, `public_message(&self) -> Text`, và cài đặt `IntoResponse`.

## Kiểm tra `Principal` {#principal-inspection}

`Principal` biểu diễn một danh tính SPIFFE đã được xác thực và phơi bày:

| Phương thức | Chữ ký | Ngữ nghĩa |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Mượn SPIFFE ID đã phân tích |
| `expires_at` | `expires_at(&self) -> Instant` | Trả về dấu thời gian hết hạn của thông tin xác thực |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Mượn các claim JWT/SVID đã xác minh |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | So sánh `spiffe_id.to_uri()` theo từng phân đoạn (phân tách bởi `/`); `*` khớp một phân đoạn đầy đủ mà không vượt qua `/` |

## Ví dụ máy chủ hoàn chỉnh {#worked-server-example}

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer, TrustBundleProvider};
mount core.security.spiffe.svid.{JwtBundle, X509Bundle};

type StaticBundles is {
    jwt: Maybe<JwtBundle>,
    x509: Maybe<X509Bundle>,
};

implement TrustBundleProvider for StaticBundles {
    fn x509_bundle(&self) -> Maybe<X509Bundle> { self.x509.clone() }
    fn jwt_bundle(&self) -> Maybe<JwtBundle> { self.jwt.clone() }
    fn reload(&self) -> Result<(), Text> { Result.Ok(()) }
}

type WhoAmIHandler is ();

implement Handler for WhoAmIHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let caller = match req.header(&"x-weft-spiffe-id") {
            Maybe.Some(id) => id.clone(),
            Maybe.None     => "unauthenticated",
        };
        Result.Ok(resp_text(f"caller={caller}"))
    }
}

async fn run_spiffe_server(bundles: StaticBundles) -> Result<(), Text> {
    let router = Router.new()
        .route("/whoami", Method.Get, WhoAmIHandler);

    let auth = SpiffeAuthLayer.jwt(bundles);
    let app = ServiceBuilder.new(router)
        .layer(&auth)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8443")?;
    server.serve().await
}
```

## Xem thêm {#see-also}

- [Handler & bộ trích xuất FromRequest](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Mô hình lỗi](./error)
