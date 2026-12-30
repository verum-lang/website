---
sidebar_position: 11
title: "secrets — Vault / 雲端機密儲存區"
description: "整合 AWS Secrets Manager、GCP Secret Manager 與 HashiCorp Vault 後端的統一 SecretStore 協定。"
status: partial
status_detail: "Ring 5.5（integration-client）；共用的 AwsCredentials 位於 core.security.aws_credentials（Ring 5）。core-tests/security/secrets/{core_protocol, aws, gcp, vault} 與 core-tests/security/aws_credentials 已針對協定、區域、驗證、組態建構器與錯誤對應在直譯器下通過，而即時 Vault/AWS/GCP RPC 呼叫需要對端點進行網路存取。"
locale: "zh-tw"
canonicalId: "stdlib/security/secrets"
canonicalSha256: "37174ec209d8673f"
slug: "/zh-tw/docs/stdlib/security/secrets"
---

# `core.security.secrets` — 機密儲存區 {#core-security-secrets-secret-stores}

**Ring 5.5（`integration-client`）— 整合純 Verum Vault、AWS 與 GCP 用戶端的統一 `SecretStore` 協定**

:::note{title="純 Verum HTTPS 傳輸與組態"}

`VaultClient`、`AwsSecretsClient` 與 `GcpSecretsClient` 皆以純 Verum 實作，建基於 `core.net.http1_client`（`Http1Client`）與純 Verum TLS 1.3（`core.net.tls`）之上，無任何外部 C 程式庫或未實作的主機內建原語（intrinsics）：

- **`VaultClient`**（`core.security.secrets.vault`）透過 HTTP/HTTPS 與設定的 `VaultConfig.address` 通訊，支援 Token、AppRole 或 Kubernetes JWT 驗證、KV v2 操作、Transit 加解密以及租約續期。
- **`AwsSecretsClient`**（`core.security.secrets.aws`）使用 AWS SigV4 對請求簽章，並連線至 `https://secretsmanager.<region>.amazonaws.com`（或針對本機測試端點使用 `AWS_ENDPOINT_URL_SECRETSMANAGER` / `AWS_ENDPOINT_URL`）。
- **`GcpSecretsClient`**（`core.security.secrets.gcp`）與 `https://secretmanager.googleapis.com`（或 `GCP_SECRET_MANAGER_ENDPOINT`）通訊，並透過服務帳戶 JSON 金鑰（純 Verum RS256 JWT 斷言）、Application Default Credentials 或明確指定的 Bearer 權杖取得 OAuth2 Bearer 權杖。

由於每個用戶端方法皆執行 `async` 網路 I/O，呼叫它們需要作用中的非同步執行期以及連往目標端點（或本機測試端點）的網路存取權限。

:::


## 快速入門 {#quick-start}

無需連線至遠端機密儲存區，即可在本機建構帶有版本的 `SecretReference` 控制代碼並比較 `SecretVersion` 與 `SecretError` 值：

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

## 為何需要機密管理模組？ {#why-a-secrets-module}

每個真實世界的應用程式都有機密資料：資料庫密碼、API 權杖、TLS 私鑰、OAuth 用戶端機密、加密金鑰。它們都伴隨著不可妥協的要求：

1. **不可存在於原始碼中。** 不可存於 Git、不可包入 Docker 映像檔、不可放在隨執行檔散發的 `config.toml` 中。
2. **不可存於環境變數中**——環境變數會暴露給子程序、可能出現在 `/proc/<pid>/environ` 裡，也可能被當機回報工具記錄下來。
3. **可輪替。** 外洩的機密必須能被替換。您的程式碼必須能在不重啟服務的情況下取得輪替後的新值。
4. **可稽核。** 誰在何時、從哪台機器存取了哪一項機密。
5. **受存取控制。** 服務只能取得其所需的機密，不能多拿其他資料。

業界已凝聚共識，採用**外部機密儲存區**：Vault、AWS Secrets Manager、GCP Secret Manager、Kubernetes Secrets（搭配 CSI 驅動程式）、1Password Connect 等。應用程式於啟動時（或依需求）擷取機密，絕不將其靜態落盤儲存，也絕不寫入日誌。

## 本模組提供的功能 {#what-this-module-provides}

- **統一的 `SecretStore` 協定**——包含 `get`、`put`、`delete`、`list`——抽象化三大雲端後端的操作。
- **強型別錯誤**——一致的 `SecretError` 錯誤分類；各後端專屬的錯誤（如 `VaultError` 等）皆可映射至共用型別。
- **支援後端：** HashiCorp Vault、AWS Secrets Manager、GCP Secret Manager。

此抽象層意味著：您可以針對 `SecretStore` 撰寫應用程式邏輯，並在組態設定中切換具體後端。跨雲端部署只需調整組態細節，無需修改程式碼。

## 核心型別 — `core.security.secrets.core_protocol` {#core-types-core-security-secrets-coreprotocol}

### `SecretError` {#secreterror}

`SecretError` 實作了 `Display`、`Debug`、`PartialEq` 與 `Eq`：

```verum
public type SecretError is
    | NotFound { public(in super) name: Text }
    | PermissionDenied(Text)                   // 403 / IAM 拒絕存取
    | Unavailable(Text)                         // 5xx / 網路問題
    | AuthenticationFailed(Text)                // 本機驗證憑證遺失或過期
    | Malformed(Text)                           // 酬載格式錯誤
    | RateLimited { public(in super) retry_after: Duration }     // 後端要求退避重試
    | VersionNotFound { public(in super) name: Text, public(in super) version: SecretVersion }
    | CryptoError(Text)                         // KMS 解封裝或解密失敗
    | Backend(Text);                            // 後端專屬的通用錯誤
```

### `SecretVersion` {#secretversion}

`SecretVersion` 實作了 `Display`、`Debug`、`PartialEq`、`Eq` 與 `Clone`：

```verum
public type SecretVersion is
    | Latest
    | Number(UInt64)           // Vault KV v2 數值版本號
    | Stage(Text);             // AWS SecretsManager VersionStage
```

大多數情況下您需要的都是 `Latest`。`Number` / `Stage` 則用於鎖定歷史版本（例如可重現建置、版本回滾）。

### `SecretReference` {#secretreference}

```verum
public type SecretReference is {
    public(in super) name: Text,                // 後端專屬路徑
    public(in super) version: SecretVersion,
};

implement SecretReference {
    public fn latest(name: Text) -> SecretReference;
    public fn at(name: Text, version: SecretVersion) -> SecretReference;
    public fn name(&self) -> &Text;
    public fn version(&self) -> &SecretVersion;
}
```

`SecretReference` 實作了 `Clone`。

### `Secret` — 回傳結果 {#secret-what-you-get-back}

```verum
public type Secret is {
    reference: SecretReference,
    data: List<Byte>,             // 機密酬載
    metadata: Text,                // 不透明的後端專屬 JSON
    created_at: Instant,
    expires_at: Instant,           // 若無過期時間則為 Instant.from_nanos(Int.MAX)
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

### `SecretStore` — 協定定義 {#secretstore-the-protocol}

```verum
public type SecretStore is protocol {
    async fn get(&self, reference: &SecretReference) -> Result<Secret, SecretError>;
    async fn put(&self, name: &Text, value: &[Byte]) -> Result<SecretVersion, SecretError>;
    async fn delete(&self, name: &Text) -> Result<(), SecretError>;
    async fn list(&self, prefix: &Text) -> Result<List<Text>, SecretError>;
    fn description(&self) -> Text;
};
```

全部三個具體用戶端（`VaultClient`、`AwsSecretsClient`、`GcpSecretsClient`）皆實作了 `SecretStore`。

---

## 後端 — HashiCorp Vault {#backend-hashicorp-vault}

位於 `core.security.secrets.vault`。支援 KV v2 儲存引擎（最常見的 Vault 使用情境），並提供 AppRole、Token 與 Kubernetes 驗證方式。

### 組態設定 {#configuration}

```verum
mount core.security.secrets.vault.{VaultConfig, VaultAuth, VaultClient};

public type VaultAuth is
    /// 靜態權杖（來自 VAULT_TOKEN 環境變數或明確指定）。
    | Token(Text)
    /// AppRole 登入——以 (role_id, secret_id) 交換用戶端權杖。
    /// `mount_path` 為驗證掛載路徑（預設為 "approle"）。
    | AppRole { public role_id: Text, public secret_id: Text, public mount_path: Text }
    /// Kubernetes SA 登入——以 Pod JWT 交換用戶端權杖。
    /// `jwt_path` 通常為
    /// `/var/run/secrets/kubernetes.io/serviceaccount/token`。
    /// `mount_path` 為驗證掛載路徑（預設為 "kubernetes"）。
    | Kubernetes { public role: Text, public jwt_path: Text, public mount_path: Text };

public type VaultConfig is {
    address: Text,               // "https://vault.internal:8200"
    namespace: Maybe<Text>,      // Vault Enterprise 命名空間標頭
    auth: VaultAuth,
    kv_mount: Text,              // 預設為 "secret"
    tls_skip_verify: Bool,       // 在生產環境中絕不可設為 true
    request_timeout: Duration,   // 預設為 30 秒
};

implement VaultConfig {
    public fn new(address: Text, auth: VaultAuth) -> VaultConfig;
    public fn with_namespace(mut self, ns: Text) -> VaultConfig;
    public fn with_kv_mount(mut self, mount_path: Text) -> VaultConfig;
    public fn with_tls_skip_verify(mut self, skip: Bool) -> VaultConfig;
}
```

### 用戶端 {#client}

```verum
public type VaultClient is { /* Http1Client, 工作階段狀態, 組態 */ };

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

// VaultClient 實作 SecretStore（透過 to_secret_error 委派）。
implement SecretStore for VaultClient { /* 委派實作 */ }
```

呼叫 `renew_token` 可透過 `/v1/auth/token/renew-self` 延長目前用戶端權杖的租約，呼叫 `close` 則可清除快取的權杖並將工作階段標記為已關閉。

### 快速範例——取得資料庫密碼 {#quick-example-fetch-a-db-password}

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

### 錯誤型別 {#errors}

`VaultError` 實作了 `Display`、`Debug`、`PartialEq` 與 `Eq`：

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

當您的程式碼是針對抽象儲存區撰寫泛型邏輯時，請使用 `vault.to_secret_error(e: VaultError) -> SecretError` 將錯誤統一轉換為共用的錯誤分類。

---

## 後端 — AWS Secrets Manager {#backend-aws-secrets-manager}

位於 `core.security.secrets.aws`。透過 `core.net.http` 使用 AWS SigV4；憑證可來自環境變數、IMDSv2（EC2/ECS/Fargate）、IRSA（EKS）、明確提供的 `AwsCredentials` 值，或是依序嘗試多個來源的鏈結提供者。

### 組態設定 {#configuration-1}

```verum
mount core.security.secrets.aws.{
    AwsRegion, AwsCredentials, AwsCredentialProvider, AwsSecretsClient,
};

public type AwsRegion is { code: Text };   // 例如 "us-east-1"

implement AwsRegion {
    public fn new(code: Text) -> AwsRegion;
    public fn code(&self) -> &Text;
    public fn us_east_1() -> AwsRegion;     // 便利建構函式
    public fn eu_west_1() -> AwsRegion;
}

// 欄位為私有；衍生 `Eq` 與 `Clone`，且 `Debug` 會輸出 `"AwsCredentials([redacted])"`。
// `AwsCredentials` 目前未實作 `Drop` 歸零。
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
    /// 靜態憑證（用於測試或明確組態）。
    | Explicit(AwsCredentials)
    /// AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_SESSION_TOKEN。
    | Environment
    /// EC2 上的 IMDSv2——ECS / Fargate 上的執行個體角色或任務角色。
    | InstanceMetadata
    /// IRSA——EKS Kubernetes 的 IAM Roles for Service Accounts。
    | IRSA
    /// 依序嘗試；以第一個成功者為準。
    | Chain(List<AwsCredentialProvider>);
```

### 用戶端 {#client-1}

```verum
public type AwsSecretsClient is { /* Http1Client, 端點, 區域, 狀態 */ };

implement AwsSecretsClient {
    public async fn connect(
        region: AwsRegion,
        provider: AwsCredentialProvider,
    ) -> Result<AwsSecretsClient, SecretError>;

    /// 接受完整的 `SecretReference`，使版本資訊成為呼叫的一部分——
    /// 直接對應 SecretStore 協定的介面形狀。
    public async fn get_secret_value(&self, reference: &SecretReference)
        -> Result<Secret, SecretError>;

    public async fn put_secret_value(&self, name: &Text, value: &[Byte])
        -> Result<SecretVersion, SecretError>;

    public async fn delete_secret(&self, name: &Text, recovery_window: Duration)
        -> Result<(), SecretError>;

    public async fn list_secrets(&self, prefix: &Text) -> Result<List<Text>, SecretError>;

    public async fn close(&self) -> Result<(), SecretError>;
}

// AwsSecretsClient 實作 SecretStore：
implement SecretStore for AwsSecretsClient { /* 委派給上述方法 */ }
```

### 快速範例 {#quick-example}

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

### 注意事項 {#notes}

- 在 EC2 上強制使用 **IMDSv2**——v1 已棄用且缺乏工作階段權杖保護。`InstanceMetadata` 提供者採用 v2。
- 對於 EKS Pod，建議透過 **IRSA** 使用投射的 SA 權杖來擔任（assume）IAM 角色。
- `Chain([Environment, InstanceMetadata])` 是常見的模式——在本機開發時使用環境變數，在生產環境使用執行個體角色，兩者共用同一套程式碼。
- `AwsCredentials` 定義於 `core.security.aws_credentials`（Ring 5，與 S3 SigV4 簽章共用），並由 `core.security.secrets.aws` 與 `core.security.secrets` 重新匯出。
- 不包含跨帳戶角色擔任（`AssumeRole`）；請使用已限定於目標帳戶範圍的憑證來設定用戶端。

---

## 後端 — GCP Secret Manager {#backend-gcp-secret-manager}

位於 `core.security.secrets.gcp`。透過 Application Default Credentials、服務帳戶 JSON 檔案或明確的 Bearer 權杖進行 OAuth2 Bearer 權杖驗證。

### 組態設定 {#configuration-2}

```verum
mount core.security.secrets.gcp.{GcpAuth, GcpSecretsClient};

public type GcpAuth is
    /// 服務帳戶 JSON 金鑰檔案的路徑。
    | ServiceAccountJson(Text)
    /// 使用 ADC——先檢查 GOOGLE_APPLICATION_CREDENTIALS 環境變數，
    /// 再後備使用 GCP 中繼資料伺服器（169.254.169.254）。
    | ApplicationDefault
    /// 原始 OAuth2 存取權杖（測試或本機模擬使用）。
    | Bearer(Text);
```

### 用戶端 {#client-2}

```verum
public type GcpSecretsClient is { /* Http1Client, base_url, 專案, 狀態 */ };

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

// GcpSecretsClient 實作 SecretStore。
implement SecretStore for GcpSecretsClient { /* 委派實作 */ }
```

### 快速範例 {#quick-example-1}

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

## 以泛型方式使用 `SecretStore` 協定 {#using-the-secretstore-protocol-generically}

針對協定撰寫應用程式邏輯，並在組裝程式碼（wiring code）中決定具體後端：

```verum
async fn load_database_password<S: SecretStore>(
    store: &S,
) -> Result<Text, SecretError> {
    let secret = store.get(&SecretReference.latest("db/password")).await?;
    secret.as_text()
}

// 於 main 或組裝層中——依後端進行靜態分派：
let db_password = if cfg.prod {
    let store = VaultClient.connect(prod_vault_cfg).await.map_err(to_secret_error)?;
    load_database_password(&store).await?
} else {
    let store = AwsSecretsClient.connect(region, AwsCredentialProvider.Environment).await?;
    load_database_password(&store).await?
};
```

---

## 最佳實務 {#best-practices}

### 讀取一次，到期時輪替 {#fetch-once-rotate-on-expiry}

**切勿**在每次請求時重新擷取機密。請搭配 `expires_at` 快取機密，並在快取距離到期不足 10 分鐘時重新擷取。

```verum
type CachedSecret is {
    value: Secret,
    refresh_at: Instant,         // expires_at 前 10 分鐘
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

### 釋放衍生緩衝區時歸零 {#zeroise-on-drop}

`Secret` 將其酬載欄位設為私有（僅透過 `secret.data()`、`secret.as_text()` 與 `secret.reference()` 提供唯讀存取）。每當您的程式碼將機密資料複製到可變位元組緩衝區或金鑰結構中時，請在完成後使用 `core.subtle.zeroize.secure_zero(&mut [Byte])` 清除該切片：

```verum
mount core.subtle.zeroize.secure_zero;

type DerivedKey is { bytes: [Byte; 32] };

implement Drop for DerivedKey {
    fn drop(&mut self) {
        secure_zero(&mut self.bytes[..]);
    }
}
```

### 絕不記錄機密內容 {#never-log-secrets}

`Secret` 型別未實作 `Debug`。如果您需要一個可安全寫入日誌的識別資訊，請記錄其**參考**中繼資料（`secret.reference()`），而非 `secret.data()` 或 `secret.as_text()`。

### 輪替機密，也輪替存取權限 {#rotate-secrets-rotate-access}

儲存在 Vault 中的機密，其安全性取決於有權讀取它的程序。請落實最小權限 ACL 原則：「帳務 API 只能讀取 `kv/prod/db/billing-password`，不得存取其他路徑」。當團隊成員離職時，應立即撤銷其存取權限。

### 將機密與一般組態分離 {#separate-secrets-from-configuration}

機密屬於機密儲存區。**非機密**組態（逾時設定、功能旗標、端點 URL）則應存放在組態檔、`verum.toml` 或組態服務中。將兩者混為一談會大幅增加稽核的難度。

### 開發與測試後端 {#dev-test-backends}

`core.security.secrets` 未內建記憶體內模擬儲存區。進行本機測試時，請將用戶端指向本機的 Vault 開發伺服器（`vault server -dev`）、設定 `AWS_ENDPOINT_URL_SECRETSMANAGER` / `GCP_SECRET_MANAGER_ENDPOINT`，或提供實作 `SecretStore` 的測試自訂型別。

---

## 檔案配置 {#file-layout}

| 檔案 | 職責 |
|---|---|
| `core/security/secrets/core_protocol.vr` | `SecretStore` 協定、`Secret`、`SecretError` |
| `core/security/secrets/aws.vr` | AWS Secrets Manager 用戶端 |
| `core/security/secrets/gcp.vr` | GCP Secret Manager 用戶端 |
| `core/security/secrets/vault.vr` | HashiCorp Vault（KV v2）用戶端 |
| `core/security/secrets/mod.vr` | 公開重新匯出介面 |

## 相關模組 {#related-modules}

- [`core.security.spiffe`](/zh-tw/docs/stdlib/security/spiffe) — 工作負載身分識別；常作為 Vault 的驗證方法（透過投射的 SA 權杖進行 Kubernetes 驗證）。
- [`core.security.aead`](/zh-tw/docs/stdlib/security/aead) — 若需在儲存區之外快取短期機密，可用於靜態加密保護。

## 參考資料 {#references}

- [HashiCorp Vault — KV v2 API](https://developer.hashicorp.com/vault/api-docs/secret/kv/kv-v2)
- [AWS Secrets Manager API](https://docs.aws.amazon.com/secretsmanager/latest/apireference/)
- [GCP Secret Manager API](https://cloud.google.com/secret-manager/docs/apis)
- [OWASP — Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
