---
sidebar_position: 11
title: "Định danh khối lượng công việc SPIFFE"
description: "Cấu hình nguồn gói tin cậy dùng chung của Weft và diễn giải các trường hợp từ chối thông tin xác thực HTTP."
locale: "vi"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "312d4a5c64c36d97"
slug: "/vi/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)` và `SpiffeAuthLayer.mtls(provider)` bọc một handler Weft. Cả hai hàm khởi tạo đều nhận quyền sở hữu một `TrustBundleProvider` bên trong một `Shared<P>`. Các handler được tạo từ cùng một lớp thông qua `Layer.wrap` dùng chung nhà cung cấp đó, vì vậy bộ nhớ đệm gói tin cậy của nó có thể được làm mới tại chỗ. Nhà cung cấp phải triển khai `TrustBundleProvider + Send + Sync + 'static`.

Mọi mục công khai trong `core.net.weft.spiffe` cũng được tái xuất khẩu từ mô-đun tổng `core.net.weft`.

```verum
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;
```

## Xử lý yêu cầu {#request-handling}

Lớp JWT đọc tiêu đề `authorization` và yêu cầu tiền tố `Bearer `. Lớp mTLS đọc văn bản chứng chỉ được cung cấp trong `x-weft-client-cert`; hãy coi văn bản đó là đầu vào chưa được kiểm chứng.

Ở cả hai chế độ, các hàm xác minh Weft hiện tại (`runtime_validate_jwt_svid` và `runtime_validate_x509_svid` trong `core/net/weft/spiffe.vr`) đều thất bại theo hướng đóng an toàn (fail-closed) và trả về `AuthRejection.InvalidCredential` bất cứ khi nào có mặt một gói tin cậy. Do đó mọi yêu cầu đều nhận về phản hồi từ chối, và ứng dụng bên trong không nhận được thực thể định danh (principal) đã xác thực nào. Khi việc xác minh thành công, `SpiffeAuthHandler` gắn `x-weft-spiffe-id` với giá trị `principal.spiffe_id().to_uri()` trước khi gọi handler bên trong.

| Đầu vào | Biến thể từ chối | Mã trạng thái HTTP | Thân phản hồi |
|---|---|---|---|
| Thiếu thông tin xác thực bắt buộc | `MissingCredential` | 401 | `missing credential` |
| Tiêu đề JWT thiếu tiền tố `Bearer ` | `InvalidCredential` | 401 | `invalid credential` |
| Có thông tin xác thực, thiếu gói tin cậy tương ứng | `UntrustedSource` | 403 | `untrusted issuer` |
| Có thông tin xác thực và có gói tin cậy cùng loại | `InvalidCredential` | 401 | `invalid credential` |

`AuthRejection.Expired` ánh xạ tới mã trạng thái HTTP 401 với thân phản hồi `credential expired`. `AuthRejection` công khai `http_status(&self) -> Int`, `public_message(&self) -> Text`, và triển khai `IntoResponse`.

Một lần từ chối là một phản hồi HTTP hoàn chỉnh. `SpiffeAuthHandler<P, H>` triển khai `Handler`, và kiểu liên kết `Error` của nó vẫn là `H.Error` của handler bên trong.

## Gói tin cậy {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

Lớp này yêu cầu nhà cung cấp cung cấp gói tin cậy tương ứng trên mỗi yêu cầu có thông tin xác thực ở dạng kỳ vọng. Nhà cung cấp tự sở hữu bộ nhớ đệm, chính sách làm mới và mọi tác vụ làm mới nền. `JwtBundle` và `X509Bundle` được khai báo trong `core.security.spiffe.svid`.

## Dữ liệu thực thể định danh {#principal-data}

`Principal` là một bản ghi đại diện cho một định danh SPIFFE đã được xác thực với các phương thức truy cập sau:

```text
Principal.spiffe_id(&self) -> &SpiffeId
Principal.expires_at(&self) -> Instant
Principal.claims(&self) -> &Map<Text, Text>
Principal.matches(&self, pattern: &Text) -> Bool
```

`Principal.matches(pattern)` so sánh URI từ `spiffe_id.to_uri()` theo từng phân đoạn phân cách bởi `/`. Một dấu `*` khớp với trọn vẹn một phân đoạn và không vượt qua dấu `/`. Cổng kiểm soát yêu cầu không thể tạo ra một `Principal` cho đến khi quá trình xác minh thông tin xác thực thành công.

Xem [hợp đồng handler Weft](./handler) và [kết hợp lớp](./service).
