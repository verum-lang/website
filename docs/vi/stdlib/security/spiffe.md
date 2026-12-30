---
sidebar_position: 10
title: "spiffe — danh tính tác vụ (SPIFFE / SPIRE)"
description: "Danh tính tác vụ SPIFFE — X.509-SVID, JWT-SVID, bó tin cậy và máy khách API tác vụ SPIRE."
status: partial
status_detail: "spiffe.id và spiffe.svid nằm ở Vành 5 (domain) và đạt dưới trình thông dịch (core-tests/security/spiffe/{id, svid}); spiffe.workload_api nằm ở Vành 5.5 (integration-client) với độ bao phủ về hằng số socket và WorkloadApiError trong core-tests/security/spiffe/workload_api, trong khi RPC UDS tới tác nhân SPIRE trực tiếp đòi hỏi một socket tác nhân đang hoạt động."
locale: "vi"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "2fef9aca4d0c452c"
slug: "/vi/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — danh tính tác vụ {#core-security-spiffe-workload-identity}

**Vành 5 (`id`, `svid`) / Vành 5.5 (`workload_api`) — SPIFFE URI, X.509/JWT SVID và máy khách SPIRE Workload API thuần Verum**

:::note{title="Triển khai giao vận và phạm vi kiểm thử"}

`core.security.spiffe.workload_api` triển khai SPIFFE Workload API
trực tiếp bằng Verum thuần dưới dạng gRPC trên HTTP/2 qua Unix-domain socket
(`core.net.unix`, `core.net.http2`, `core.protobuf.wire` và
`core.security.x509`).

Việc phân tích cú pháp, xác thực SPIFFE ID, các kiểu SVID/bó tin cậy, cũng
như các hằng số socket và phân loại lỗi của Workload API được kiểm thử trong
`core-tests/security/spiffe/{id, svid, workload_api}` (đạt dưới trình thông
dịch). Các lời gọi Workload API đầu-cuối đòi hỏi một socket tác nhân SPIRE
đang chạy cùng môi trường thực thi bất đồng bộ và cần được kiểm định tích
hợp riêng.

:::


## Bắt đầu nhanh {#quick-start}

Phân tích cú pháp và xác thực một SPIFFE workload URI mà không cần tác nhân SPIRE đang chạy:

```verum
mount core.security.spiffe.id.{SpiffeId};

fn main() {
    let id = SpiffeId.parse(&"spiffe://prod.example.org/ns/payments/sa/checkout").unwrap();
    assert_eq(id.trust_domain().as_str(), "prod.example.org");
    assert_eq(id.path(), "/ns/payments/sa/checkout");
    assert(SpiffeId.parse(&"https://prod.example.org/wrong").is_err());
    print(f"spiffe ok: {id.to_uri()}\n");
}
```

## SPIFFE là gì và tại sao nó quan trọng? {#what-is-spiffe-and-why-does-it-matter}

**Secure Production Identity Framework For Everyone** (SPIFFE) là câu trả lời
chuẩn công nghiệp cho một câu hỏi tưởng chừng đơn giản:
"tác vụ (workload) này mang danh tính nào?"

Trong các triển khai cloud-native, mô hình cũ — tường lửa địa chỉ IP, tài khoản
dịch vụ sống lâu dài, mutual-TLS kèm chứng chỉ — sụp đổ ở quy mô lớn:

- Các pod mang tính nhất thời; địa chỉ IP của chúng thay đổi liên tục.
- Tài khoản dịch vụ Kubernetes chỉ có thể được cấp trong phạm vi cục bộ của cụm.
- Việc xoay vòng chứng chỉ thủ công rất dễ mắc lỗi; các sự cố sập dịch vụ do hết
  hạn chứng chỉ đã quá nổi tiếng (Microsoft Azure, Slack, GitHub, …).
- Các đội tàu đa cụm, đa đám mây cần một không gian tên danh tính thống nhất.

SPIFFE giải quyết vấn đề này bằng:

1. **SPIFFE ID** — một URI đặt tên thống nhất cho một tác vụ xuyên suốt hạ
   tầng: `spiffe://<trust-domain>/<path>`.
2. **SVID** — thông tin xác thực mật mã chứng thực cho ID đó. Có hai dạng:
   X.509-SVID (chứng chỉ) và JWT-SVID (token mang theo / bearer token).
3. **Workload API** — một tác nhân cục bộ qua Unix-domain socket
   (thường là [SPIRE](https://spiffe.io/docs/latest/spire-about/))
   cấp phát các SVID ngắn hạn và tự động xoay vòng chúng.
4. **Trust bundles** (bó tin cậy) — các khóa công khai dùng để xác minh SVID
   từ các tác vụ ngang hàng.

### Lời hứa ba phần {#the-three-part-promise}

1. **Thông tin xác thực ngắn hạn** — SVID thường có hiệu lực trong 1 giờ,
   được xoay vòng tại mốc 30 phút. Khóa bị lộ nhanh chóng trở nên vô giá trị.
2. **Không có quyền hạn mặc nhiên (zero ambient authority)** — một tiến trình
   muốn có danh tính phải gắn vào socket workload-API cục bộ, chứng minh danh
   tính được nhân hệ điều hành chứng thực (UID, đường dẫn tệp thực thi, siêu
   dữ liệu pod K8s). Khi đó tác nhân mới cấp SVID.
3. **Đa nền tảng** — các danh tính liên kết xuyên suốt cụm K8s, máy ảo (VM),
   máy chủ vật lý (bare-metal) và serverless. Một giao thức duy nhất;
   `spiffe://prod/service` mang ý nghĩa ổn định bất kể tác vụ chạy trên AWS EKS,
   GKE, máy ảo hay tủ rack bare-metal.

## Tích hợp của Verum {#verum-s-integration}

Ba tệp trong `core/security/spiffe/`:

| Tệp | Vai trò |
|---|---|
| `id.vr` | Kiểu `SpiffeId` — phân tích cú pháp, xác thực, kết xuất URI `spiffe://...` |
| `svid.vr` | `X509Svid`, `JwtSvid`, các bó tin cậy — thông tin xác thực định kiểu + trạng thái bộ xác minh |
| `workload_api.vr` | Máy khách SPIRE Workload API — lấy SVID, truyền luồng các bản cập nhật xoay vòng |

Cộng thêm một middleware Weft cấp cao hơn
([`core.net.weft.spiffe`](/vi/docs/stdlib/net/weft/spiffe) — không nằm trong cây
con này) bọc các kiểu trên vào `SpiffeAuthLayer<P>` và cung cấp các trình xác
thực mật mã thuần Verum thuộc Vành 5 cho cả JWT-SVID
(`validate_jwt_svid` / `validate_jwt_svid_at`) lẫn X.509-SVID
(`validate_x509_svid` / `validate_x509_svid_at`).

---

## `SpiffeId` — danh tính {#spiffeid-the-identity}

### Hình dạng {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // dạng DNS, ví dụ "prod.example.com"
    path: Text,                 // thành phần đường dẫn, ví dụ "/ns/team/sa/billing"
};
```

Một URI SPIFFE ID có dạng như sau:

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
           miền tin cậy          đường dẫn
```

### API {#api}

```verum
implement SpiffeId {
    // Khởi tạo
    public fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // Bộ truy cập
    public fn trust_domain(&self) -> &Text;
    public fn path(&self) -> &Text;
    public fn is_trust_domain_id(&self) -> Bool;   // true khi và chỉ khi không có thành phần đường dẫn

    // Kết xuất
    public fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // Truy vấn
    public fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### Quy tắc xác thực (theo đặc tả SPIFFE) {#validation-rules-from-the-spiffe-spec}

Miền tin cậy (trust domain):

- 1–255 byte.
- Chỉ gồm chữ thường `a-z`, `0-9`, `-`, `.`, `_` (các chữ cái hoa bị từ chối với lỗi `InvalidCharacters`; chỉ tiền tố lược đồ `spiffe://` được khớp không phân biệt hoa thường).

Đường dẫn (path):

- Bắt đầu bằng `/` (hoặc rỗng đối với ID chỉ có miền tin cậy).
- Các ký tự được `validate_path` cho phép: `a-z`, `A-Z`, `0-9`, `-`, `.`, `_`, `~`, `/`, `:`, `@`, `%` (không chấp nhận sub-delims của RFC 3986).
- Tổng độ dài URI ≤ 2048 byte.

Đầu vào không hợp lệ trả về một lỗi định kiểu (`SpiffeId.parse` báo lỗi lược đồ sai là `MissingScheme`; `InvalidScheme` được giữ chỗ trong enum):

```verum
public type SpiffeIdError is
    | Empty
    | MissingScheme
    | InvalidScheme(Text)
    | EmptyTrustDomain
    | InvalidTrustDomain { reason: Text }
    | PathTooLong { len: Int }
    | InvalidCharacters { at: Int, character: Byte };
```

### Ví dụ nhanh {#quick-example}

```verum
mount core.security.spiffe.id.{SpiffeId};

let id = SpiffeId.parse(&"spiffe://prod.example.com/ns/billing/sa/api")?;
assert_eq(id.trust_domain(), &"prod.example.com");
assert_eq(id.path(), &"/ns/billing/sa/api");
assert(id.is_member_of(&"prod.example.com"));
```

---

## SVID — thông tin xác thực {#svids-credentials}

Có hai dạng, mỗi dạng đi kèm một kiểu *bó tin cậy* tương ứng.

### `X509Svid` — dựa trên chứng chỉ {#x509svid-certificate-based}

```verum
// svid.vr tái sử dụng các kiểu chứng chỉ và khóa của ngăn xếp X.509 thay vì
// tự định nghĩa biến thể DER-blob riêng — một bộ phân tích, một lần kiểm tra.
mount core.security.x509.credential.{Certificate, PrivateKey};

public type X509Svid is {
    /// SPIFFE ID được gắn trong URI SAN của chứng chỉ lá.
    id: SpiffeId,
    /// Chứng chỉ lá đứng đầu, theo sau là chuỗi chứng chỉ trung gian.
    cert_chain: List<Certificate>,
    /// Khóa riêng cho chứng chỉ lá (thường là ECDSA-P256 hoặc Ed25519).
    /// NHẠY CẢM — xóa sạch trước khi giải phóng.
    private_key: PrivateKey,
    /// Thời điểm NotAfter của chứng chỉ lá.
    expires_at: Instant,
};

implement X509Svid {
    public fn new(id: SpiffeId, cert_chain: List<Certificate>,
                  private_key: PrivateKey, expires_at: Instant) -> X509Svid;
    public fn id(&self) -> &SpiffeId;
    public fn cert_chain(&self) -> &List<Certificate>;
    public fn private_key(&self) -> &PrivateKey;
    public fn expires_at(&self) -> Instant;
    public fn is_expired(&self, now: Instant) -> Bool;
}

public type X509Bundle is {
    trust_domain: Text,
    /// Các chứng chỉ CA được ủy quyền ký SVID ngang hàng cho miền tin cậy này.
    cas: List<Certificate>,
};

implement X509Bundle {
    public fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    public fn trust_domain(&self) -> &Text;
    public fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// Một mục cho mỗi miền tin cậy — triển khai liên kết nắm giữ nhiều mục;
    /// triển khai đơn miền nắm giữ đúng một mục.
    bundles: List<X509Bundle>,
};
```

Trường hợp sử dụng — **mutual TLS với danh tính SPIFFE trong SAN của chứng chỉ**.
Chứng chỉ máy khách của quá trình bắt tay TLS là một `X509Svid`; máy chủ xác
minh nó dựa trên `X509BundleSet` của mình. Danh tính bên ngang hàng = SPIFFE
URI SAN trong chứng chỉ đã được xác minh.

#### Trình trợ giúp chứng chỉ X.509 cho xác minh SPIFFE (`core.security.x509`) {#x-509-certificate-helpers-for-spiffe-verification-core-security-x509}

`X509Certificate` trong `core.security.x509.certificate` (được tái xuất từ
`core.security.x509`) cung cấp hai bộ truy cập cấp cao được dùng trong quá
trình xác thực X.509-SVID SPIFFE bên cạnh `is_ca()` và xác minh đường dẫn
RFC 5280 §6.1:

| Phương thức | Chữ ký | Ngữ nghĩa |
| --- | --- | --- |
| `allows_client_auth` | `public fn allows_client_auth(&self) -> Bool` | Trả về `true` khi phần mở rộng `extendedKeyUsage` vắng mặt (cho phép) hoặc chứa `ExtKeyUsagePurpose.ClientAuth` / `ExtKeyUsagePurpose.AnyPurpose`. |
| `uri_sans` | `public fn uri_sans(&self) -> List<Text>` | Trả về mọi Subject Alternative Name dạng `uniformResourceIdentifier` (`GeneralName.Uri`) (RFC 5280 §4.2.1.6). Chứng chỉ lá X.509-SVID SPIFFE phải mang đúng một URI SAN mã hóa một `SpiffeId` hợp lệ. |

```verum
mount core.security.x509.{parse_certificate};
mount core.security.spiffe.id.{SpiffeId};

fn inspect_svid_leaf(leaf_der: &[Byte]) -> Result<SpiffeId, Text> {
    let cert = match parse_certificate(leaf_der) {
        Result.Ok(c)  => c,
        Result.Err(e) => return Result.Err(f"bad certificate DER: {e}"),
    };
    if cert.is_ca() || !cert.allows_client_auth() {
        return Result.Err("leaf certificate is not eligible for SPIFFE clientAuth");
    }
    let uris = cert.uri_sans();
    if uris.len() != 1 {
        return Result.Err("X.509-SVID leaf must contain exactly one URI SAN");
    }
    match SpiffeId.parse(&uris[0]) {
        Result.Ok(id) => Result.Ok(id),
        Result.Err(e) => Result.Err(f"invalid SPIFFE URI SAN: {e}"),
    }
}
```

Để xác minh bó tin cậy đầy đủ — kết hợp `allows_client_auth()`, `uri_sans()`,
ràng buộc miền tin cậy và `build_paths` / `validate_path` theo RFC 5280 §6.1 —
xem [`core.net.weft.spiffe`](/vi/docs/stdlib/net/weft/spiffe).

### `JwtSvid` — dựa trên token {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// SPIFFE ID chủ thể (bản sao của trường "sub" trong JWT).
    id: SpiffeId,
    /// Danh sách đối tượng tiếp nhận — trường "aud" trong JWT.
    audiences: List<Text>,
    /// JWT tuần tự hóa dạng nén ("header.payload.signature").
    token: Text,
    /// Trường "exp" đã được phân tích.
    expires_at: Instant,
    /// Trường "iat" đã được phân tích, nếu có mặt.
    issued_at: Maybe<Instant>,
    /// Các trường còn lại dưới dạng JSON mờ truyền thẳng.
    extra_claims: Text,
};

implement JwtSvid {
    public fn new(
        id: SpiffeId,
        audiences: List<Text>,
        token: Text,
        expires_at: Instant,
        issued_at: Maybe<Instant>,
        extra_claims: Text,
    ) -> JwtSvid;
    public fn id(&self) -> &SpiffeId;
    public fn token(&self) -> &Text;
    public fn audiences(&self) -> &List<Text>;
    public fn expires_at(&self) -> Instant;
    public fn issued_at(&self) -> &Maybe<Instant>;
    public fn is_expired(&self, now: Instant) -> Bool;
}

public type JwtBundle is {
    trust_domain: Text,
    /// JSON định dạng JWKS chứa các khóa ký tin cậy (RFC 7517).
    jwks: Text,
};

implement JwtBundle {
    public fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    public fn trust_domain(&self) -> &Text;
    public fn jwks(&self) -> &Text;
}
```

Trường hợp sử dụng — **HTTP `Authorization: Bearer ...` để xác thực giữa các
dịch vụ** ở nơi mTLS không thuận tiện (một proxy tước bỏ chứng chỉ máy khách,
một trình khách trình duyệt, v.v.). JWT mang SPIFFE ID trong trường `sub` của nó.

### Tập hợp bó tin cậy và các phản hồi {#bundle-sets}

`X509BundleSet` và `JwtBundleSet` lưu giữ một bó tin cậy cho mỗi miền tin cậy
(`empty()`, `insert(bundle)`, `get(trust_domain)`, `all()`) — các tác vụ
thường cần xác minh các bên ngang hàng từ chính miền tin cậy của chúng VÀ mọi
miền liên kết mà chúng tương tác cùng. Workload API gói các lô trong
`X509SvidResponse` (`public svids`, `public bundles`, `new(...)`),
`JwtSvidResponse` (`public svids`, `new(...)`) và `JwtBundlesResponse`
(`public bundles`, `new(...)`).

---

## Máy khách Workload API — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

SPIRE workload API chạy như một tác nhân cục bộ, lắng nghe trên một Unix
domain socket (mặc định `unix:///tmp/spire-agent/public/api.sock` hoặc
`unix:///run/spire/sockets/agent.sock`). Các tiến trình kết nối vào và nhận
SVID + bó tin cậy được xoay vòng tự động.

### Khám phá socket {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

Phân giải đường dẫn socket:

1. Biến môi trường `SPIFFE_ENDPOINT_SOCKET` (loại bỏ tiền tố `"unix://"` ở đầu; trả về `NoEndpointConfigured` nếu được đặt thành `""` hoặc `"unix://"`).
2. Ngược lại, lùi về `DEFAULT_SOCKET` (`"/tmp/spire-agent/public/api.sock"`).

### Máy khách {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    // cộng thêm trạng thái phiên HTTP/2-over-UDS nội bộ mờ
};

implement WorkloadApiClient {
    /// Kết nối bằng đường dẫn socket từ biến môi trường / mặc định.
    public async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// Kết nối tới một đường dẫn UDS tường minh (cho kiểm thử / triển khai phi chuẩn).
    public async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    public fn socket_path(&self) -> &Text;

    /// Lấy X.509-SVID một lần. Đối với ứng dụng cần nhận biết xoay vòng, hãy dùng
    /// `x509_svid_stream` để nhận cập nhật mỗi lần xoay vòng.
    public async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// Truyền luồng các bản cập nhật X.509-SVID. Trả về giá trị mới mỗi khi
    /// xoay vòng và khi bó tin cậy thay đổi. Tôn trọng `token` để hủy bỏ.
    public fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// Lấy một JWT-SVID đã ký cho các đối tượng tiếp nhận đã cho. `subject`
    /// là tùy chọn — khi bỏ qua, tác nhân sẽ chọn danh tính mặc định
    /// cho tác vụ này.
    public async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// Truyền luồng các bản cập nhật bó tin cậy JWT.
    public fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// Xác thực một JWT-SVID đối với đối tượng tiếp nhận đã cho bằng chính bó tin cậy
    /// của tác nhân — tiện lợi khi bạn không muốn tự quản lý các bó tin cậy.
    public async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    public async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

Cả `X509SvidStream` và `JwtBundlesStream` đều triển khai
[`Stream`](/vi/docs/stdlib/async#stream) và
[`AsyncIterator`](/vi/docs/stdlib/async#stream) — hãy dùng `.poll_next(cx)`
hoặc `for await item in stream { ... }`.

### Các lỗi {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET đặt thành "" / "unix://" hoặc connect_to("")
    | ConnectFailed(UnixError)          // kết nối socket thất bại
    | HandshakeFailed(Text)             // lỗi bắt tay gRPC / TLS
    | RpcError { public code: Int, public message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // SPIFFE ID không hợp lệ trong SVID trả về
    | NoIdentityAvailable               // tác nhân không có SVID nào cho tác vụ này
    | Cancelled                          // token hủy bỏ đã được kích hoạt
    | Closed;                            // máy khách đã đóng
```

### Ví dụ nhanh — lấy SVID một lần {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn get_my_identity() -> Result<(), WorkloadApiError> {
    // connect() tự động phân giải biến môi trường SPIFFE_ENDPOINT_SOCKET
    // hoặc lùi về đường dẫn mặc định.
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Result.Ok(())
}
```

### Ví dụ nhanh — tự động xoay vòng {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn run_with_rotation(mut app_tls_config: TlsConfig) -> Result<(), WorkloadApiError> {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await?;

    // Luồng trả về các SVID mới mỗi lần SPIRE xoay vòng chúng.
    let mut stream = client.x509_svid_stream(&token);

    // Tác vụ nền nạp lại cấu hình TLS bất cứ khi nào có một SVID mới
    // tới. Hủy `token` để đóng luồng gọn gàng.
    task.spawn(async {
        for await update in stream {
            match update {
                Result.Ok(resp) => reload_tls(&mut app_tls_config, &resp.svids[0]),
                Result.Err(e)   => log_error(&f"SVID stream error: {e}"),
            }
        }
    });

    Result.Ok(())
}
```

Ghép cặp luồng xoay vòng này với một bản triển khai `TrustBundleProvider` cho
`SpiffeAuthLayer` của [`core.net.weft.spiffe`](/vi/docs/stdlib/net/weft/spiffe)
để các yêu cầu đến được xác minh dựa trên các bó tin cậy JWT và X.509 được làm
mới liên tục.

---

## Các mẫu triển khai {#deployment-patterns}

### mTLS với SPIFFE (giữa dịch vụ với dịch vụ) {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Dịch vụ A │   │   Tác nhân │   │ Dịch vụ B │
     │           │   │   SPIRE    │   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid       (xoay vòng mỗi     X509Svid
       (bó tin cậy)       30 phút)       (bó tin cậy)
                                          
       A giao tiếp TLS với B:
         bắt tay:   A trình ra X509Svid của mình (chứng chỉ máy khách)
                    B xác minh bằng bó tin cậy của B
                    A xác minh chứng chỉ của B bằng bó tin cậy của A
         ủy quyền:  A kiểm tra SPIFFE ID trong SAN chứng chỉ của B
                    với danh sách cho phép; B làm điều tương tự
```

### JWT-SVID bearer-token {#jwt-svid-bearer-token}

```
     ┌───────────┐      ┌────────────┐    ┌──────────┐
     │ Dịch vụ A │      │   SPIRE    │    │  API GW  │
     └─────┬─────┘      └─────┬──────┘    └────┬─────┘
           │ fetch_jwt_svid    │                 │
           │  (audience=gw)    ▼                 │
           │◀──── jwt ────┐                      │
           │              ▼                      │
           │       jwt:{sub:"spiffe://prod/A",   │
           │            aud:["gw"],              │
           │            exp:Instant+1h}          │
           │                                     │
           │ GET /api  Authorization: Bearer <jwt>
           │─────────────────────────────────────▶
           │                                     │ xác minh chữ ký bằng bó tin cậy
           │                                     │ kiểm tra sub khớp ACL
           │                                     │ kiểm tra aud chứa "gw"
           │                                     │ tiếp tục xử lý
```

---

## Các cân nhắc về bảo mật {#security-considerations}

### Kỷ luật miền tin cậy {#trust-domain-discipline}

Các tác vụ trong cùng một miền tin cậy ngầm tin tưởng các SVID do SPIRE cấp cho
nhau. Việc liên kết giữa các miền tin cậy đòi hỏi trao đổi các *bó tin cậy*
(bundles) — quản trị viên một miền tin cậy công bố bó tin cậy của họ; các bên
ngang hàng nhập nó vào để tin tưởng SVID của miền đó.

Không trộn lẫn các miền tin cậy một cách tùy tiện. Việc tạo `spiffe://staging/`
và `spiffe://prod/` dùng chung một bó tin cậy tương đương với việc cấp danh tính
môi trường sản xuất (production) cho các tác vụ thử nghiệm (staging).

### Xoay vòng SVID {#svid-rotation}

Một tác vụ không nhận bản cập nhật xoay vòng bó tin cậy sẽ gặp sự cố gián đoạn
khi SVID của nó hết hạn. Luôn đăng ký theo dõi luồng — đừng chỉ gọi `fetch_*`
một lần rồi lưu đệm mãi mãi.

### Bảo vệ khóa riêng {#private-key-protection}

`X509Svid.private_key` là dữ liệu nhạy cảm. Tuyệt đối không:

- Ghi nó vào nhật ký (log).
- Truyền nó ra bên ngoài tác vụ.
- Ghi xuống đĩa mà không mã hóa.

Cơ chế phân phối của SPIRE qua Unix-domain socket cục bộ được thiết kế để giữ
khóa trong bộ nhớ tiến trình; nó không bao giờ chạm xuống đĩa.

Hãy xóa sạch các byte khóa bí mật trước khi giải phóng chúng bằng
[`core.subtle.zeroize.secure_zero`](/vi/docs/stdlib/subtle#zeroise-clearing-secrets-from-memory).

### Độ lệch đồng hồ {#clock-skew}

Thời hạn của SVID là thời gian tuyệt đối. Một tác vụ có đồng hồ bị lệch nghiêm
trọng sẽ hoặc dùng quá hạn một chứng chỉ đã hết hạn (kẻ tấn công hưởng lợi)
hoặc từ chối các SVID hợp lệ (tự gây từ chối dịch vụ cho chính mình). Hãy chạy
NTP. Từ chối khởi động nếu đồng hồ lệch quá 5 phút.

### Những gì mô-đun này không làm {#what-this-module-doesn-t-do}

- Nó không chạy SPIRE. Bạn cần một hệ thống SPIRE đã triển khai — máy chủ
  (cấp phát SVID), tác nhân (socket cục bộ mà mô-đun này giao tiếp cùng), và
  các bộ chứng thực (attestor — cơ chế giúp tác nhân xác minh tiến trình nào
  đang kết nối).
- Nó không quản lý việc phân phối bó tin cậy. Các bó tin cậy đến từ tác nhân
  SPIRE (cùng workload-API), còn việc liên kết bó tin cậy được xử lý ở tầng
  máy chủ.
- `core.security.spiffe` cung cấp các kiểu danh tính, SVID, bó tin cậy và máy
  khách Workload API; phần xác minh SVID mật mã cho tác vụ HTTP và mTLS nằm
  trong [`core.net.weft.spiffe`](/vi/docs/stdlib/net/weft/spiffe)
  (`validate_jwt_svid` / `validate_jwt_svid_at` và `validate_x509_svid` /
  `validate_x509_svid_at`) xây dựng trên `core.security.jwt` và
  `core.security.x509`.

---

## Bố cục tệp {#file-layout}

| Tệp | Vai trò |
|---|---|
| `core/security/spiffe/id.vr` | Kiểu `SpiffeId` — phân tích cú pháp + xác thực |
| `core/security/spiffe/svid.vr` | `X509Svid`, `JwtSvid`, bó tin cậy, các phản hồi |
| `core/security/spiffe/workload_api.vr` | Máy khách SPIRE Workload API |
| `core/security/spiffe/mod.vr` | Các tái xuất công khai |

## Các mô-đun liên quan {#related-modules}

- [`core.net.weft.spiffe`](/vi/docs/stdlib/net/weft/spiffe) — middleware HTTP của
  Weft (`SpiffeAuthLayer`) cùng các trình xác thực mật mã thuần Verum thuộc
  Vành 5 cho JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) và
  X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`).
- [`core.net.tls`](/vi/docs/stdlib/net/tls/) — tiêu thụ `X509Svid` làm chứng
  chỉ danh tính + `X509BundleSet` làm gốc tin cậy.
- [`core.security.secrets`](/vi/docs/stdlib/security/secrets) — nếu bạn cần
  một bí mật bên cạnh danh tính (ví dụ mật khẩu cơ sở dữ liệu), hãy lấy nó từ
  kho lưu trữ bí mật.

## Tài liệu tham khảo {#references}

- [Đặc tả SPIFFE](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [Đặc tả SPIFFE-ID](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [Đặc tả X509-SVID](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [Đặc tả JWT-SVID](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [Dự án SPIRE](https://spiffe.io/docs/latest/spire-about/)
