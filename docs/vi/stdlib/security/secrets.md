---
sidebar_position: 11
title: "secrets — kho lưu trữ bí mật Vault / đám mây"
description: "Giao thức SecretStore thống nhất với các backend AWS Secrets Manager, GCP Secret Manager và HashiCorp Vault."
status: partial
status_detail: "Ring 5.5 (client tích hợp); AwsCredentials dùng chung nằm trong core.security.aws_credentials (Ring 5). core-tests/security/secrets/{core_protocol, aws, gcp, vault} và core-tests/security/aws_credentials đạt dưới trình thông dịch cho giao thức, vùng (region), xác thực, các bộ dựng cấu hình và ánh xạ lỗi, trong khi các lệnh gọi RPC Vault/AWS/GCP trực tiếp đòi hỏi truy cập mạng tới một điểm cuối."
locale: "vi"
canonicalId: "stdlib/security/secrets"
canonicalSha256: "37174ec209d8673f"
slug: "/vi/docs/stdlib/security/secrets"
---

# `core.security.secrets` — kho lưu trữ bí mật {#core-security-secrets-secret-stores}

**Ring 5.5 (`integration-client`) — Giao thức `SecretStore` thống nhất với các client Vault, AWS và GCP bằng Verum thuần túy**

:::note{title="Truyền tải HTTPS và cấu hình bằng Verum thuần túy"}

`VaultClient`, `AwsSecretsClient` và `GcpSecretsClient` được hiện thực bằng
Verum thuần túy trên nền `core.net.http1_client` (`Http1Client`) và TLS 1.3
bằng Verum thuần túy (`core.net.tls`), không dùng thư viện C bên ngoài hay các
intrinsic máy chủ chưa được hiện thực:

- **`VaultClient`** (`core.security.secrets.vault`) giao tiếp HTTP/HTTPS tới
  `VaultConfig.address` đã cấu hình với xác thực Token, AppRole hoặc Kubernetes JWT,
  các thao tác KV v2, mã hóa/giải mã Transit và gia hạn hợp đồng thuê (lease renewal).
- **`AwsSecretsClient`** (`core.security.secrets.aws`) ký các yêu cầu bằng AWS
  SigV4 tới `https://secretsmanager.<region>.amazonaws.com` (hoặc
  `AWS_ENDPOINT_URL_SECRETSMANAGER` / `AWS_ENDPOINT_URL` cho các điểm cuối cục bộ).
- **`GcpSecretsClient`** (`core.security.secrets.gcp`) giao tiếp với
  `https://secretmanager.googleapis.com` (hoặc `GCP_SECRET_MANAGER_ENDPOINT`)
  bằng token bearer OAuth2 từ tệp khóa JSON của tài khoản dịch vụ (khẳng định JWT
  RS256 bằng Verum thuần túy), Application Default Credentials hoặc một token bearer tường minh.

Vì mọi phương thức của client đều thực hiện I/O mạng `async`, việc gọi chúng đòi hỏi
một môi trường thời gian chạy bất đồng bộ đang hoạt động và quyền truy cập mạng tới điểm cuối đã cấu hình (hoặc một
điểm cuối kiểm thử cục bộ).

:::


## Bắt đầu nhanh {#quick-start}

Khởi tạo các tay cầm `SecretReference` có phiên bản và so sánh các giá trị `SecretVersion` và `SecretError` cục bộ mà không cần kết nối tới kho lưu trữ bí mật từ xa:

```verum
mount core.security.secrets.core_protocol.{SecretReference, SecretVersion, SecretError};

fn main() {
    let latest = SecretReference.latest("prod/db/password");
    let v_num = SecretVersion.Number(42_u64);
    let v_stage = SecretVersion.Stage("AWSCURRENT");
    let pinned = SecretReference.at("prod/db/password", v_num.clone());
    let _staged = SecretReference.at("prod/db/password", v_stage.clone());
    assert_eq(*latest.name(), "prod/db/password");
    assert(*latest.version() is SecretVersion.Latest);
    assert(*pinned.version() == SecretVersion.Number(42_u64));

    assert(v_num == SecretVersion.Number(42_u64));
    assert(v_num != SecretVersion.Latest);
    assert(v_stage == SecretVersion.Stage("AWSCURRENT"));

    let label = match v_num {
        SecretVersion.Latest => "latest",
        SecretVersion.Number(n) => f"v{n}",
        SecretVersion.Stage(s) => s,
    };
    assert_eq(label, "v42");

    let denied = SecretError.PermissionDenied("iam:GetSecretValue denied");
    assert(denied == SecretError.PermissionDenied("iam:GetSecretValue denied"));
    print(f"secrets ok: {label}");
}
```

## Vì sao cần mô-đun secrets? {#why-a-secrets-module}

Mọi ứng dụng thực tế đều có các bí mật: mật khẩu cơ sở dữ liệu, token
API, khóa riêng TLS, bí mật client OAuth, khóa mã hóa.
Chúng đi kèm với những yêu cầu không thể thương lượng:

1. **Không nằm trong mã nguồn.** Không trong Git. Không trong Docker image. Không trong
   tệp `config.toml` đóng gói kèm tệp thực thi.
2. **Không nằm trong biến môi trường** — chúng bị lộ cho các tiến trình
   con, có thể xuất hiện trong `/proc/<pid>/environ`, bị ghi lại bởi
   trình báo cáo sự cố.
3. **Có thể xoay vòng.** Bí mật bị lộ sẽ được thay thế. Mã của bạn phải
   nhận bản xoay vòng mà không cần khởi động lại.
4. **Được kiểm toán.** Ai đã truy cập bí mật nào, khi nào, từ máy nào.
5. **Được kiểm soát truy cập.** Các dịch vụ chỉ nhận những bí mật chúng cần và không
   nhận thêm thứ gì khác.

Ngành công nghiệp đã hội tụ về **các kho lưu trữ bí mật bên ngoài**: Vault, AWS
Secrets Manager, GCP Secret Manager, Kubernetes Secrets (với CSI
driver), 1Password Connect, …. Ứng dụng lấy bí mật khi
khởi động (hoặc theo yêu cầu), không bao giờ lưu trữ chúng ở trạng thái tĩnh, không bao giờ ghi log chúng.

## Mô-đun này cung cấp gì {#what-this-module-provides}

- Một **giao thức `SecretStore` thống nhất** — `get`, `put`, `delete`,
  `list` — trừu tượng hóa trên ba backend đám mây lớn.
- **Lỗi có định kiểu** — phân loại `SecretError` đồng nhất; các lỗi
  đặc thù theo backend (`VaultError`, …) được ánh xạ về kiểu dùng chung.
- **Các backend:** HashiCorp Vault, AWS Secrets Manager, GCP Secret
  Manager.

Sự trừu tượng hóa này có nghĩa là: viết ứng dụng của bạn bám theo `SecretStore`,
đổi backend cụ thể trong phần cấu hình. Triển khai đa đám mây trở thành
một chi tiết cấu hình, không phải thay đổi mã nguồn.

## Các kiểu cốt lõi — `core.security.secrets.core_protocol` {#core-types-core-security-secrets-coreprotocol}

### `SecretError` {#secreterror}

`SecretError` hiện thực `Display`, `Debug`, `PartialEq`, và `Eq`:

```verum
public type SecretError is
    | NotFound { public(in super) name: Text }
    | PermissionDenied(Text)                   // 403 / IAM từ chối
    | Unavailable(Text)                         // 5xx / mạng
    | AuthenticationFailed(Text)                // xác thực cục bộ thiếu/hết hạn
    | Malformed(Text)                           // cấu trúc dữ liệu sai
    | RateLimited { public(in super) retry_after: Duration }     // backend yêu cầu lùi lại
    | VersionNotFound { public(in super) name: Text, public(in super) version: SecretVersion }
    | CryptoError(Text)                         // giải bọc KMS / giải mã thất bại
    | Backend(Text);                            // lỗi tổng hợp đặc thù backend
```

### `SecretVersion` {#secretversion}

`SecretVersion` hiện thực `Display`, `Debug`, `PartialEq`, `Eq`, và `Clone`:

```verum
public type SecretVersion is
    | Latest
    | Number(UInt64)           // Phiên bản số của Vault KV v2
    | Stage(Text);             // VersionStage của AWS SecretsManager
```

`Latest` hầu như luôn là thứ bạn cần. `Number` / `Stage` dùng để
ghim vào các phiên bản lịch sử (dựng lại bản dựng tái lập, khôi phục lùi).

### `SecretReference` {#secretreference}

```verum
public type SecretReference is {
    public(in super) name: Text,                // đường dẫn đặc thù theo backend
    public(in super) version: SecretVersion,
};

implement SecretReference {
    public fn latest(name: Text) -> SecretReference;
    public fn at(name: Text, version: SecretVersion) -> SecretReference;
    public fn name(&self) -> &Text;
    public fn version(&self) -> &SecretVersion;
}
```

`SecretReference` hiện thực `Clone`.

### `Secret` — dữ liệu bạn nhận lại {#secret-what-you-get-back}

```verum
public type Secret is {
    reference: SecretReference,
    data: List<Byte>,             // tải trọng
    metadata: Text,                // JSON mờ đặc thù backend
    created_at: Instant,
    expires_at: Instant,           // Instant.from_nanos(Int.MAX) nếu không hết hạn
};

implement Secret {
    public fn reference(&self) -> &SecretReference;
    public fn data(&self) -> &List<Byte>;
    public fn metadata(&self) -> &Text;
    public fn created_at(&self) -> Instant;
    public fn expires_at(&self) -> Instant;
    public fn as_text(&self) -> Result<Text, SecretError>;
}
```

### `SecretStore` — giao thức {#secretstore-the-protocol}

```verum
public type SecretStore is protocol {
    async fn get(&self, reference: &SecretReference) -> Result<Secret, SecretError>;
    async fn put(&self, name: &Text, value: &[Byte]) -> Result<SecretVersion, SecretError>;
    async fn delete(&self, name: &Text) -> Result<(), SecretError>;
    async fn list(&self, prefix: &Text) -> Result<List<Text>, SecretError>;
    fn description(&self) -> Text;
};
```

Cả ba client cụ thể (`VaultClient`, `AwsSecretsClient`,
`GcpSecretsClient`) đều hiện thực `SecretStore`.

---

## Backend — HashiCorp Vault {#backend-hashicorp-vault}

`core.security.secrets.vault`. Hỗ trợ kho lưu trữ KV v2 (trường hợp sử dụng
Vault phổ biến nhất) với các phương thức xác thực AppRole, Token và Kubernetes.

### Cấu hình {#configuration}

```verum
mount core.security.secrets.vault.{VaultConfig, VaultAuth, VaultClient};

public type VaultAuth is
    /// Token tĩnh (từ biến môi trường VAULT_TOKEN hoặc truyền tường minh).
    | Token(Text)
    /// Đăng nhập AppRole — đổi (role_id, secret_id) lấy một token client.
    /// `mount_path` là đường dẫn gắn xác thực (mặc định "approle").
    | AppRole { public role_id: Text, public secret_id: Text, public mount_path: Text }
    /// Đăng nhập Kubernetes SA — đổi JWT của pod lấy một token client.
    /// `jwt_path` thường là
    /// `/var/run/secrets/kubernetes.io/serviceaccount/token`.
    /// `mount_path` là đường dẫn gắn xác thực (mặc định "kubernetes").
    | Kubernetes { public role: Text, public jwt_path: Text, public mount_path: Text };

public type VaultConfig is {
    address: Text,               // "https://vault.internal:8200"
    namespace: Maybe<Text>,      // Header namespace của Vault Enterprise
    auth: VaultAuth,
    kv_mount: Text,              // mặc định "secret"
    tls_skip_verify: Bool,       // không bao giờ đặt true trong sản xuất
    request_timeout: Duration,   // mặc định 30s
};

implement VaultConfig {
    public fn new(address: Text, auth: VaultAuth) -> VaultConfig;
    public fn with_namespace(mut self, ns: Text) -> VaultConfig;
    public fn with_kv_mount(mut self, mount_path: Text) -> VaultConfig;
    public fn with_tls_skip_verify(mut self, skip: Bool) -> VaultConfig;
}
```

### Client {#client}

```verum
public type VaultClient is { /* Http1Client, trạng thái phiên, cấu hình */ };

implement VaultClient {
    public async fn connect(config: VaultConfig) -> Result<VaultClient, VaultError>;
    public async fn kv_read(&self, path: &Text, version: SecretVersion) -> Result<Secret, VaultError>;
    public async fn kv_write(&self, path: &Text, value: &[Byte]) -> Result<UInt64, VaultError>;
    public async fn kv_delete(&self, path: &Text) -> Result<(), VaultError>;
    public async fn kv_list(&self, prefix: &Text) -> Result<List<Text>, VaultError>;
    public async fn transit_encrypt(&self, key: &Text, plaintext: &[Byte]) -> Result<Text, VaultError>;
    public async fn transit_decrypt(&self, key: &Text, ciphertext: &Text) -> Result<List<Byte>, VaultError>;
    public async fn renew_token(&self) -> Result<Duration, VaultError>;
    public async fn close(&self) -> Result<(), VaultError>;
}

// VaultClient hiện thực SecretStore (ủy quyền qua to_secret_error).
implement SecretStore for VaultClient { /* ủy quyền */ }
```

Gọi `renew_token` để gia hạn hợp đồng thuê token client đang hoạt động tới
`/v1/auth/token/renew-self`, và `close` để xóa token trong bộ nhớ đệm cũng như đánh dấu
phiên đã đóng.

### Ví dụ nhanh — lấy mật khẩu DB {#quick-example-fetch-a-db-password}

```verum
mount core.security.secrets.vault.{VaultConfig, VaultAuth, VaultClient, to_secret_error};
mount core.security.secrets.core_protocol.{SecretError, SecretVersion};

async fn load_db_password() -> Result<Text, SecretError> {
    let config = VaultConfig.new(
        "https://vault.prod.internal:8200",
        VaultAuth.Kubernetes {
            role: "billing-api",
            jwt_path: "/var/run/secrets/kubernetes.io/serviceaccount/token",
            mount_path: "kubernetes",
        },
    );
    let client = VaultClient.connect(config).await.map_err(to_secret_error)?;

    let secret = client.kv_read(&"db/prod/password", SecretVersion.Latest).await
        .map_err(to_secret_error)?;
    secret.as_text()
}
```

### Lỗi {#errors}

`VaultError` hiện thực `Display`, `Debug`, `PartialEq`, và `Eq`:

```verum
public type VaultError is
    | ConfigError(Text)
    | AuthFailure { code: Int, message: Text }
    | PathNotFound(Text)
    | PermissionDenied(Text)
    | Sealed
    | Forwarded { to_active_node: Text }
    | TooManyRedirects
    | BackendMismatch { expected: Text, actual: Text };
```

Dùng `vault.to_secret_error(e: VaultError) -> SecretError` để hợp nhất
về phân loại dùng chung khi mã của bạn viết tổng quát trên kho lưu trữ.

---

## Backend — AWS Secrets Manager {#backend-aws-secrets-manager}

`core.security.secrets.aws`. Sử dụng AWS SigV4 trên `core.net.http`;
thông tin xác thực đến từ môi trường, IMDSv2 (EC2/ECS/Fargate), IRSA
(EKS), một giá trị `AwsCredentials` tường minh hoặc một chuỗi thử
lần lượt nhiều nguồn theo thứ tự.

### Cấu hình {#configuration-1}

```verum
mount core.security.secrets.aws.{
    AwsRegion, AwsCredentials, AwsCredentialProvider, AwsSecretsClient,
};

public type AwsRegion is { code: Text };   // ví dụ: "us-east-1"

implement AwsRegion {
    public fn new(code: Text) -> AwsRegion;
    public fn code(&self) -> &Text;
    public fn us_east_1() -> AwsRegion;     // tiện ích
    public fn eu_west_1() -> AwsRegion;
}

// Các trường đều riêng tư; dẫn xuất `Eq` và `Clone`, và `Debug` hiển thị `"AwsCredentials([redacted])"`.
// `AwsCredentials` hiện chưa triển khai `Drop` để xóa sạch bộ nhớ.
public type AwsCredentials is {
    access_key_id: Text,
    secret_access_key: Text,
    session_token: Maybe<Text>,
};

implement AwsCredentials {
    public fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials;
    public fn with_session_token(mut self, t: Text) -> AwsCredentials;
    public fn access_key_id(&self) -> &Text;
}

public type AwsCredentialProvider is
    /// Thông tin xác thực tĩnh (kiểm thử, cấu hình tường minh).
    | Explicit(AwsCredentials)
    /// AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_SESSION_TOKEN.
    | Environment
    /// IMDSv2 trên EC2 — vai trò phiên bản / vai trò tác vụ trên ECS / Fargate.
    | InstanceMetadata
    /// IRSA — Vai trò IAM Kubernetes EKS cho Tài khoản Dịch vụ.
    | IRSA
    /// Thử theo thứ tự; nguồn đầu tiên thành công sẽ được chọn.
    | Chain(List<AwsCredentialProvider>);
```

### Client {#client-1}

```verum
public type AwsSecretsClient is { /* Http1Client, điểm cuối, vùng, trạng thái */ };

implement AwsSecretsClient {
    public async fn connect(
        region: AwsRegion,
        provider: AwsCredentialProvider,
    ) -> Result<AwsSecretsClient, SecretError>;

    /// Chấp nhận một `SecretReference` đầy đủ để phiên bản là một phần
    /// của lời gọi — khớp trực tiếp với hình dạng giao thức SecretStore.
    public async fn get_secret_value(&self, reference: &SecretReference)
        -> Result<Secret, SecretError>;

    public async fn put_secret_value(&self, name: &Text, value: &[Byte])
        -> Result<SecretVersion, SecretError>;

    public async fn delete_secret(&self, name: &Text, recovery_window: Duration)
        -> Result<(), SecretError>;

    public async fn list_secrets(&self, prefix: &Text) -> Result<List<Text>, SecretError>;

    public async fn close(&self) -> Result<(), SecretError>;
}

// AwsSecretsClient hiện thực SecretStore:
implement SecretStore for AwsSecretsClient { /* ủy quyền tới các phương thức trên */ }
```

### Ví dụ nhanh {#quick-example}

```verum
mount core.security.secrets.aws.{AwsRegion, AwsCredentialProvider, AwsSecretsClient};
mount core.security.secrets.core_protocol.{SecretReference, SecretVersion};

async fn load_prod_credentials() -> Result<Secret, SecretError> {
    let client = AwsSecretsClient.connect(
        AwsRegion.us_east_1(),
        AwsCredentialProvider.InstanceMetadata,
    ).await?;

    client.get_secret_value(
        &SecretReference.latest("prod/api/oauth"),
    ).await
}
```

### Ghi chú {#notes}

- **IMDSv2** là bắt buộc đối với EC2 — v1 đã lỗi thời và
  không có token phiên. Trình cung cấp `InstanceMetadata` dùng v2.
- **IRSA** là cách được khuyến nghị để các pod EKS đảm nhận một vai trò
  IAM thông qua token SA được chiếu vào pod.
- `Chain([Environment, InstanceMetadata])` là một mẫu phổ biến —
  dùng biến môi trường ở cục bộ, vai trò phiên bản trong sản xuất, cùng một mã nguồn.
- `AwsCredentials` được định nghĩa trong `core.security.aws_credentials` (Ring 5,
  dùng chung với ký S3 SigV4) và được xuất lại bởi
  `core.security.secrets.aws` cùng `core.security.secrets`.
- Giả định vai trò liên tài khoản (`AssumeRole`) không được bao gồm;
  hãy cấu hình client bằng thông tin xác thực đã giới hạn phạm vi sẵn trong tài khoản
  đích.

---

## Backend — GCP Secret Manager {#backend-gcp-secret-manager}

`core.security.secrets.gcp`. Xác thực bằng token bearer OAuth2 thông qua
thông tin xác thực mặc định của ứng dụng (ADC), tệp JSON tài khoản dịch vụ hoặc
một token bearer tường minh.

### Cấu hình {#configuration-2}

```verum
mount core.security.secrets.gcp.{GcpAuth, GcpSecretsClient};

public type GcpAuth is
    /// Đường dẫn tới tệp khóa JSON của tài khoản dịch vụ.
    | ServiceAccountJson(Text)
    /// Dùng ADC — kiểm tra biến môi trường GOOGLE_APPLICATION_CREDENTIALS trước,
    /// sau đó dự phòng bằng máy chủ metadata GCP (169.254.169.254).
    | ApplicationDefault
    /// Token truy cập OAuth2 thô (kiểm thử / mạo danh cục bộ).
    | Bearer(Text);
```

### Client {#client-2}

```verum
public type GcpSecretsClient is { /* Http1Client, base_url, project, trạng thái */ };

implement GcpSecretsClient {
    public async fn connect(project: Text, auth: GcpAuth)
        -> Result<GcpSecretsClient, SecretError>;

    public async fn access_secret_version(&self, reference: &SecretReference)
        -> Result<Secret, SecretError>;

    public async fn add_secret_version(&self, name: &Text, value: &[Byte])
        -> Result<SecretVersion, SecretError>;

    public async fn delete_secret(&self, name: &Text) -> Result<(), SecretError>;
    public async fn list_secrets(&self, prefix: &Text) -> Result<List<Text>, SecretError>;
    public async fn close(&self) -> Result<(), SecretError>;
}

// GcpSecretsClient hiện thực SecretStore.
implement SecretStore for GcpSecretsClient { /* ủy quyền */ }
```

### Ví dụ nhanh {#quick-example-1}

```verum
mount core.security.secrets.gcp.{GcpAuth, GcpSecretsClient};
mount core.security.secrets.core_protocol.{SecretReference};

async fn load_stripe_key() -> Result<Text, SecretError> {
    let client = GcpSecretsClient.connect(
        "my-project-123",
        GcpAuth.ApplicationDefault,
    ).await?;

    let secret = client.access_secret_version(
        &SecretReference.latest(
            "projects/my-project-123/secrets/stripe-key",
        ),
    ).await?;
    secret.as_text()
}
```

---

## Sử dụng giao thức `SecretStore` một cách tổng quát {#using-the-secretstore-protocol-generically}

Viết ứng dụng của bạn bám theo giao thức; chọn backend ở trong
mã kết nối (wiring code):

```verum
async fn load_database_password<S: SecretStore>(
    store: &S,
) -> Result<Text, SecretError> {
    let secret = store.get(&SecretReference.latest("db/password")).await?;
    secret.as_text()
}

// Trong main / kết nối — điều phối tĩnh theo từng backend:
let db_password = if cfg.prod {
    let store = VaultClient.connect(prod_vault_cfg).await.map_err(to_secret_error)?;
    load_database_password(&store).await?
} else {
    let store = AwsSecretsClient.connect(region, AwsCredentialProvider.Environment).await?;
    load_database_password(&store).await?
};
```

---

## Thực hành tốt nhất {#best-practices}

### Lấy một lần, xoay vòng khi hết hạn {#fetch-once-rotate-on-expiry}

KHÔNG lấy bí mật trên mỗi yêu cầu. Lưu đệm bí mật kèm theo
`expires_at` của nó; lấy lại khi bộ nhớ đệm còn `< 10 phút` trước khi hết hạn.

```verum
type CachedSecret is {
    value: Secret,
    refresh_at: Instant,         // 10 phút trước expires_at
};

implement CachedSecret {
    async fn get_or_refresh<S: SecretStore>(&mut self, store: &S) -> &Secret {
        if Instant.now() >= self.refresh_at {
            self.value = store.get(self.value.reference()).await.unwrap();
            self.refresh_at = self.value.expires_at().checked_sub(Duration.mins(10)).unwrap_or(Instant.from_nanos(Int.MAX));
        }
        &self.value
    }
}
```

### Xóa sạch các bộ đệm dẫn xuất về 0 khi hủy (drop) {#zeroise-on-drop}

`Secret` giữ các trường dữ liệu tải của nó ở chế độ riêng tư (chỉ cho phép đọc thông qua `secret.data()`, `secret.as_text()`, và `secret.reference()`). Bất cứ khi nào mã của bạn sao chép dữ liệu bí mật vào một bộ đệm byte có thể thay đổi hoặc struct khóa, hãy xóa sạch slice đó bằng `core.subtle.zeroize.secure_zero(&mut [Byte])` khi dùng xong:

```verum
mount core.subtle.zeroize.secure_zero;

type DerivedKey is { bytes: [Byte; 32] };

implement Drop for DerivedKey {
    fn drop(&mut self) {
        secure_zero(&mut self.bytes[..]);
    }
}
```

### Không bao giờ ghi log bí mật {#never-log-secrets}

Kiểu `Secret` không hiện thực `Debug`. Nếu bạn cần một
định danh thân thiện với log, hãy ghi log siêu dữ liệu **tham chiếu** (`secret.reference()`)
thay vì `secret.data()` hay `secret.as_text()`.

### Xoay vòng bí mật, xoay vòng quyền truy cập {#rotate-secrets-rotate-access}

Một bí mật lưu trong Vault chỉ an toàn bằng tiến trình có thể
đọc nó. Áp dụng ACL tối thiểu đặc quyền: "billing API chỉ có thể đọc
`kv/prod/db/billing-password`, không gì khác". Thu hồi quyền truy cập khi một
thành viên rời nhóm.

### Tách biệt bí mật khỏi cấu hình {#separate-secrets-from-configuration}

Bí mật thuộc về kho lưu trữ bí mật. Cấu hình **không phải bí mật**
(thời gian chờ, cờ tính năng, URL điểm cuối) thuộc về tệp cấu hình,
`verum.toml`, hoặc dịch vụ cấu hình. Trộn lẫn hai thứ khiến việc kiểm toán
khó khăn hơn.

### Các backend phát triển / kiểm thử {#dev-test-backends}

Không có kho lưu trữ giả lập trong bộ nhớ nào được tích hợp sẵn trong `core.security.secrets`.
Để kiểm thử cục bộ, hãy trỏ các client tới một máy chủ Vault dev cục bộ
(`vault server -dev`), cấu hình `AWS_ENDPOINT_URL_SECRETSMANAGER` /
`GCP_SECRET_MANAGER_ENDPOINT`, hoặc cung cấp một kiểu tự định nghĩa trong kiểm thử
hiện thực `SecretStore`.

---

## Bố cục tệp {#file-layout}

| Tệp | Vai trò |
|---|---|
| `core/security/secrets/core_protocol.vr` | Giao thức `SecretStore`, `Secret`, `SecretError` |
| `core/security/secrets/aws.vr` | Client AWS Secrets Manager |
| `core/security/secrets/gcp.vr` | Client GCP Secret Manager |
| `core/security/secrets/vault.vr` | Client HashiCorp Vault (KV v2) |
| `core/security/secrets/mod.vr` | Xuất lại công khai |

## Các mô-đun liên quan {#related-modules}

- [`core.security.spiffe`](/vi/docs/stdlib/security/spiffe) — danh tính
  khối lượng công việc; thường là phương thức xác thực cho Vault (xác thực Kubernetes thông qua
  token SA được chiếu vào).
- [`core.security.aead`](/vi/docs/stdlib/security/aead) — để mã hóa
  các bí mật ngắn hạn ở trạng thái tĩnh nếu bạn lưu đệm chúng bên ngoài kho lưu trữ.

## Tài liệu tham khảo {#references}

- [HashiCorp Vault — KV v2 API](https://developer.hashicorp.com/vault/api-docs/secret/kv/kv-v2)
- [AWS Secrets Manager API](https://docs.aws.amazon.com/secretsmanager/latest/apireference/)
- [GCP Secret Manager API](https://cloud.google.com/secret-manager/docs/apis)
- [OWASP — Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
