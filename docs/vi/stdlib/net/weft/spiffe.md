---
sidebar_position: 11
title: "Định danh khối lượng công việc SPIFFE"
description: "Cấu hình TrustBundleProvider, SpiffeAuthLayer, các trình xác thực JWT-SVID và X.509-SVID thuần Verum của Weft, các từ chối thông tin xác thực HTTP và ngữ nghĩa khớp của Principal."
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal, AuthRejection và các trình xác thực mật mã JWT-SVID và X.509-SVID thuần Verum (validate_jwt_svid, validate_jwt_svid_at, validate_x509_svid, validate_x509_svid_at) đã được cài đặt trong core.net.weft.spiffe; chưa có hàng tuân thủ riêng trong INVENTORY.md."
locale: "vi"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "871982a9bcd8774c"
slug: "/vi/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` tích hợp định danh khối lượng công việc SPIFFE vào đường ống middleware của Weft thông qua `SpiffeAuthLayer<P>` và `TrustBundleProvider`, được hậu thuẫn bởi các trình xác thực mật mã thuần Verum ở Vành 5 cho cả thông tin xác thực JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) và X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`). Mọi thành phần công khai đều được tái xuất từ mô-đun tổng `core.net.weft`.

## Bắt đầu nhanh {#quick-start}

Phân tích cú pháp một định danh khối lượng công việc SPIFFE và kiểm tra các biến thể `AuthMode` và `AuthRejection`:

```verum
mount core.net.weft.spiffe.{AuthMode, AuthRejection};
mount core.security.spiffe.id.{SpiffeId};

fn main() {
    let mode = AuthMode.Jwt;
    let rej = AuthRejection.MissingCredential;
    let id = SpiffeId.parse(&"spiffe://prod.example.org/ns/api/sa/gateway").unwrap();
    assert(mode is AuthMode.Jwt);
    assert(rej is AuthRejection.MissingCredential);
    assert_eq(id.trust_domain().as_str(), "prod.example.org");
    print(f"weft spiffe ok: {id.to_uri()}\n");
}
```

## Các kiểu cốt lõi {#core-types}

```verum
// Triển khai `Copy` và `Clone`.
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

implement<P: TrustBundleProvider + Send + Sync + 'static> SpiffeAuthLayer<P> {
    public fn jwt(provider: P) -> SpiffeAuthLayer<P>;
    public fn mtls(provider: P) -> SpiffeAuthLayer<P>;
}
```

- `SpiffeAuthLayer.jwt(provider)` và `SpiffeAuthLayer.mtls(provider)` yêu cầu `P: TrustBundleProvider + Send + Sync + 'static`, nhận quyền sở hữu một nhà cung cấp bên trong `Shared<P>` và bọc các handler thành `SpiffeAuthHandler<P, H>`. Việc bọc các handler qua `ServiceBuilder.layer(&auth)` chia sẻ cùng tay cầm nhà cung cấp đó để các gói tin cậy có thể được làm mới tại chỗ.
- `JwtBundle` và `X509Bundle` đến từ `core.security.spiffe.svid`.

## Trình xác thực SVID mật mã {#cryptographic-svid-validators}

Cả hai chế độ middleware đều ủy quyền cho các trình xác thực thuần Verum ở Vành 5, vốn cũng có thể được gọi trực tiếp trong mã ứng dụng hoặc các kiểm thử đơn vị tất định:

```verum
public fn validate_jwt_svid(token: &Text, bundle: &JwtBundle)
    -> Result<Principal, AuthRejection>;

public fn validate_jwt_svid_at(token: &Text, bundle: &JwtBundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid(cert_pem: &Text, bundle: &X509Bundle)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid_at(cert_pem: &Text, bundle: &X509Bundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;
```

`validate_jwt_svid` và `validate_x509_svid` đánh giá hạn sử dụng đối chiếu với thời gian epoch đồng hồ thực hiện tại (`core.time.system_time.epoch_seconds()`). Các hàm đối ứng `*_at` nhận một dấu thời gian Unix tường minh (`now_unix: Int`) để xác thực tất định không phụ thuộc vào đồng hồ.

### Xác thực JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) {#jwt-svid-validation-validatejwtsvid-validatejwtsvidat}

1. **Thực thi tiêu đề và thuật toán**: giải mã tiêu đề bảo vệ JWS qua `core.security.jwt.decode_header_only`, từ chối `alg=none` (`JwtError.AlgNone`), HMAC đối xứng và mọi thuật toán không phải EdDSA, chỉ chấp nhận `JwtAlgorithm.EdDSA`.
2. **Phân tích JWKS Ed25519 theo RFC 7517**: phân tích `bundle.jwks()` bằng bộ giải mã JSON nghiêm ngặt (`core.encoding.json.decode_bytes_strict`, giới hạn ở 1 MiB) và trích xuất các khóa công khai `"kty": "OKP"` / `"crv": "Ed25519"` (tuân thủ `"alg": "EdDSA"` và `"use": "sig"` tùy chọn, xác thực dữ liệu khóa công khai 32 byte `"x"` mã hóa base64url không đệm chuẩn 43 ký tự, và từ chối các mục `"kid"` trùng lặp hoặc bất kỳ JWK nào chứa trường khóa riêng tư `"d"`). Việc chọn khóa khớp theo `kid` của tiêu đề hoặc lùi về khóa duy nhất trong gói một khóa; gói sai định dạng, `kid` không xác định hoặc tra cứu đa khóa mơ hồ trả về `AuthRejection.UntrustedSource`.
3. **Xác minh chữ ký EdDSA và thời gian**: xác minh mật mã đối với JWS thu gọn qua `core.security.jwt.verify_compact` với `VerifyOptions.new([JwtAlgorithm.EdDSA], now_unix, 60)` (sai số lệch đồng hồ cho phép 60 giây trên `exp` và `nbf`).
4. **Các claim SPIFFE bắt buộc và ràng buộc miền tin cậy**: yêu cầu một claim `exp` dạng số (từ chối các token hết hạn với `AuthRejection.Expired`) và một claim `sub` dạng chuỗi có thể phân tích qua `SpiffeId.parse`. Xác minh `spiffe_id.is_member_of(bundle.trust_domain())`, trả về `AuthRejection.UntrustedSource` khi không khớp miền tin cậy.
5. **Khởi tạo `Principal`**: sao chép các claim JWT cấp cao nhất dạng chuỗi, số nguyên và boolean vào `Principal.claims` (`Map<Text, Text>`, khóa xuất hiện đầu tiên thắng) và đặt `Principal.expires_at` từ thời gian sống còn lại tới `exp`.

### Xác thực X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`) {#x-509-svid-validation-validatex509svid-validatex509svidat}

1. **Chuỗi PEM và giải mã DER**: giải mã chứng chỉ lá và các chứng chỉ trung gian tùy chọn từ PEM qua `Certificate.from_pem_chain(cert_pem)` và phân tích từng chứng chỉ bằng `core.security.x509.certificate.parse_certificate`.
2. **Kiểm tra chứng chỉ lá SPIFFE**: từ chối bất kỳ chứng chỉ lá nào có `BasicConstraints cA=TRUE` (`leaf.is_ca()`), yêu cầu `leaf.allows_client_auth()` (vắng EKU hoặc cho phép `clientAuth` / `anyExtendedKeyUsage`), và yêu cầu `leaf.uri_sans()` chứa **đúng một** URI SAN có thể phân tích thành `SpiffeId` thuộc về `bundle.trust_domain()` (trả về `AuthRejection.UntrustedSource` nếu miền tin cậy không khớp).
3. **Dựng đường dẫn và xác thực theo RFC 5280 §6.1**: nạp `bundle.cas()` vào `core.security.x509.trust_store.TrustStore`, dựng các chuỗi ứng viên bằng `core.security.x509.path_building.build_paths(&leaf, &intermediates, &trust)`, và chạy `core.security.x509.path_validation.validate_path` (`input_default(chain, now_unix)`) để xác minh chữ ký, khoảng hiệu lực, liên kết DN nhà phát hành/chủ thể, giới hạn CA/keyCertSign/pathLen, ràng buộc tên và các phần mở rộng thiết yếu (critical extensions). Nếu không có chuỗi ứng viên nào hợp lệ, bất kỳ `PathError.Expired` nào được ánh xạ sang `AuthRejection.Expired` và các lỗi xác thực khác ánh xạ sang `AuthRejection.InvalidCredential`.
4. **Khởi tạo `Principal`**: suy ra `expires_at` từ `leaf.validity_unix_bounds()` (`notAfter`) và điền `Principal.claims` với `"spiffe.trust_domain"` và `"spiffe.path"`.

## Xử lý yêu cầu và ánh xạ từ chối HTTP {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: đọc tiêu đề `authorization`, yêu cầu tiền tố `Bearer ` và gọi `validate_jwt_svid` đối chiếu với `provider.jwt_bundle()`.
- **`AuthMode.Mtls`**: đọc chuỗi chứng chỉ PEM từ `x-weft-client-cert` và gọi `validate_x509_svid` đối chiếu với `provider.x509_bundle()` (hãy coi tiêu đề này là đầu vào chưa xác minh trừ khi được tước bỏ và điền độc quyền bởi một điểm kết thúc TLS đáng tin cậy).
- Khi xác thực thành công, `SpiffeAuthHandler` đóng dấu `x-weft-spiffe-id` bằng `principal.spiffe_id().to_uri()` trước khi gọi handler bên trong.
- Khi từ chối, `SpiffeAuthHandler<P, H>` trả về một `Response` HTTP hoàn chỉnh (giữ nguyên `Handler.Error = H.Error`):

| Điều kiện yêu cầu | Biến thể `AuthRejection` | Trạng thái HTTP | Thân phản hồi |
| --- | --- | :---: | --- |
| Thiếu tiêu đề bắt buộc | `MissingCredential` | `401` | `missing credential` |
| Tiêu đề JWT thiếu tiền tố `Bearer `, dùng `alg=none` hoặc thuật toán không được hỗ trợ, xác minh EdDSA thất bại, hoặc thiếu/sai định dạng `exp`/`sub` | `InvalidCredential` | `401` | `invalid credential` |
| PEM/DER X.509 sai định dạng, chứng chỉ lá có `cA=TRUE`, EKU không cho phép `clientAuth`, số lượng URI SAN khác 1 hoặc SPIFFE ID không hợp lệ, hoặc xác thực đường dẫn RFC 5280 §6.1 thất bại | `InvalidCredential` | `401` | `invalid credential` |
| JWT-SVID hết hạn (`exp` vượt quá sai số 60 giây) hoặc chuỗi chứng chỉ X.509-SVID hết hạn | `Expired` | `401` | `credential expired` |
| Gói tin cậy vắng mặt/sai định dạng, `kid` của JWK không xác định/mơ hồ, không có đường dẫn X.509 tới một CA trong gói, hoặc SPIFFE ID nằm ngoài `bundle.trust_domain()` | `UntrustedSource` | `403` | `untrusted issuer` |

`AuthRejection` phơi bày `http_status(&self) -> Int`, `public_message(&self) -> Text`, và cài đặt `IntoResponse`.

## Kiểm tra `Principal` {#principal-inspection}

`Principal` biểu diễn một danh tính SPIFFE đã được xác thực và phơi bày:

| Phương thức | Chữ ký | Ngữ nghĩa |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Mượn SPIFFE ID đã phân tích |
| `expires_at` | `expires_at(&self) -> Instant` | Trả về dấu thời gian hết hạn của thông tin xác thực |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Mượn các claim JWT/SVID đã xác minh |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | So sánh `spiffe_id.to_uri()` theo từng phân đoạn (phân tách bởi `/`); `*` khớp một phân đoạn đầy đủ mà không vượt qua `/` |

## Ví dụ middleware hoàn chỉnh {#worked-server-example}

```verum
mount core.base.protocols.{Send, Sync};
mount core.net.http.{Method, Response};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthHandler, SpiffeAuthLayer, TrustBundleProvider};
mount core.security.spiffe.svid.{JwtBundle, X509Bundle};

type StaticBundles is {
    trust_domain: Text,
    jwks_json: Text,
};

implement Send for StaticBundles {}
implement Sync for StaticBundles {}

implement TrustBundleProvider for StaticBundles {
    fn x509_bundle(&self) -> Maybe<X509Bundle> { Maybe.None }
    fn jwt_bundle(&self) -> Maybe<JwtBundle> {
        Maybe.Some(JwtBundle.new(self.trust_domain.clone(), self.jwks_json.clone()))
    }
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

fn build_spiffe_app(bundles: StaticBundles) -> SpiffeAuthHandler<StaticBundles, Router> {
    let router = Router.new()
        .route("/whoami", Method.Get, WhoAmIHandler);

    let auth = SpiffeAuthLayer.jwt(bundles);
    ServiceBuilder.new(router)
        .layer(&auth)
        .build()
}
```

## Xem thêm {#see-also}

- [`core.security.spiffe`](/vi/docs/stdlib/security/spiffe) — `SpiffeId`, `X509Svid`, `JwtSvid`, gói tin cậy và các hàm trợ giúp `X509Certificate.{allows_client_auth, uri_sans}`.
- [Handler & bộ trích xuất FromRequest](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Mô hình lỗi](./error)
