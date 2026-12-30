---
sidebar_position: 11
title: "secrets — Vault / 云密钥存储"
description: "统一的 SecretStore 协议，支持 AWS Secrets Manager、GCP Secret Manager 和 HashiCorp Vault 后端。"
status: partial
status_detail: "Ring 5.5（集成客户端层）；共享的 AwsCredentials 位于 core.security.aws_credentials（Ring 5）。core-tests/security/secrets/{core_protocol, aws, gcp, vault} 与 core-tests/security/aws_credentials 在解释器下针对协议、区域、认证、配置构建器与错误映射均已通过，而实时 Vault/AWS/GCP RPC 调用需要通过网络访问端点。"
locale: "zh"
canonicalId: "stdlib/security/secrets"
canonicalSha256: "37174ec209d8673f"
slug: "/zh/docs/stdlib/security/secrets"
---

# `core.security.secrets` — 密钥存储 {#core-security-secrets-secret-stores}

**Ring 5.5（`integration-client`）—— 统一的 `SecretStore` 协议与纯 Verum Vault、AWS 和 GCP 客户端**

:::note{title="纯 Verum HTTPS 传输与配置"}

`VaultClient`、`AwsSecretsClient` 与 `GcpSecretsClient` 均基于 `core.net.http1_client`（`Http1Client`）与纯 Verum 实现的 TLS 1.3（`core.net.tls`）以纯 Verum 编写，不依赖外部 C 库，也不依赖未实现的宿主内建函数：

- **`VaultClient`**（`core.security.secrets.vault`）通过 HTTP/HTTPS 访问配置的 `VaultConfig.address`，支持 Token、AppRole 与 Kubernetes JWT 认证、KV v2 操作、Transit 加解密以及租约续期。
- **`AwsSecretsClient`**（`core.security.secrets.aws`）使用 AWS SigV4 对发往 `https://secretsmanager.<region>.amazonaws.com`（或用于本地端点的 `AWS_ENDPOINT_URL_SECRETSMANAGER` / `AWS_ENDPOINT_URL`）的请求进行签名。
- **`GcpSecretsClient`**（`core.security.secrets.gcp`）通过来自服务账号 JSON 密钥（纯 Verum RS256 JWT 断言）、Application Default Credentials 或显式 Bearer 令牌的 OAuth2 Bearer 令牌与 `https://secretmanager.googleapis.com`（或 `GCP_SECRET_MANAGER_ENDPOINT`）通信。

由于每个客户端方法都会执行 `async` 网络 I/O，调用它们需要活跃的异步运行时以及到已配置端点（或本地测试端点）的网络连通性。

:::


## 快速开始 {#quick-start}

在本地构造带版本的 `SecretReference` 句柄并比较 `SecretVersion` 与 `SecretError` 值，而无需连接远程密钥存储：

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

## 为什么需要密钥模块？ {#why-a-secrets-module}

每一个真实世界的应用程序都有密钥：数据库密码、API 令牌、TLS 私钥、OAuth 客户端密钥、加密密钥。它们伴随一系列不可妥协的要求：

1. **不能出现在源码中。** 不能进入 Git。不能打入 Docker 镜像。不能写在随二进制文件一起分发的 `config.toml` 中。
2. **不能放在环境变量中** —— 它们会暴露给子进程，可能出现在 `/proc/<pid>/environ` 中，也会被崩溃报告器记录。
3. **可轮换。** 泄漏的密钥会被替换。您的代码必须能够在不重启的情况下获取轮换后的新密钥。
4. **可审计。** 谁在何时从哪台机器访问了哪个密钥。
5. **受访问控制。** 服务只能获取其所需的密钥，而不能获取其他密钥。

业界已收敛至使用**外部密钥存储**：Vault、AWS Secrets Manager、GCP Secret Manager、Kubernetes Secrets（配合 CSI 驱动）、1Password Connect 等。应用程序在启动时（或按需）获取密钥，绝不将其落盘存储，也绝不将其写入日志。

## 本模块提供的内容 {#what-this-module-provides}

- 一个**统一的 `SecretStore` 协议** —— `get`、`put`、`delete`、`list` —— 抽象三大主流云后端。
- **类型化错误** —— 统一的 `SecretError` 分类体系；特定于后端的错误（`VaultError` 等）会映射到共享类型。
- **后端：** HashiCorp Vault、AWS Secrets Manager、GCP Secret Manager。

这种抽象意味着：您可以针对 `SecretStore` 编写应用程序，并在配置中切换具体后端。跨云部署成为配置细节，而非代码变更。

## 核心类型 — `core.security.secrets.core_protocol` {#core-types-core-security-secrets-coreprotocol}

### `SecretError` {#secreterror}

`SecretError` 实现了 `Display`、`Debug`、`PartialEq` 和 `Eq`：

```verum
public type SecretError is
    | NotFound { public(in super) name: Text }
    | PermissionDenied(Text)                   // 403 / IAM 拒绝
    | Unavailable(Text)                         // 5xx / 网络错误
    | AuthenticationFailed(Text)                // 本地认证缺失或已过期
    | Malformed(Text)                           // 载荷结构错误
    | RateLimited { public(in super) retry_after: Duration }     // 后端要求退避重试
    | VersionNotFound { public(in super) name: Text, public(in super) version: SecretVersion }
    | CryptoError(Text)                         // KMS 解封 / 解密失败
    | Backend(Text);                            // 后端特定的兜底错误
```

### `SecretVersion` {#secretversion}

`SecretVersion` 实现了 `Display`、`Debug`、`PartialEq`、`Eq` 和 `Clone`：

```verum
public type SecretVersion is
    | Latest
    | Number(UInt64)           // Vault KV v2 数字版本
    | Stage(Text);             // AWS SecretsManager VersionStage
```

`Latest` 几乎总是您所需要的。`Number` / `Stage` 用于固定到历史版本（可复现构建、回滚）。

### `SecretReference` {#secretreference}

```verum
public type SecretReference is {
    public(in super) name: Text,                // 特定于后端的路径
    public(in super) version: SecretVersion,
};

implement SecretReference {
    public fn latest(name: Text) -> SecretReference;
    public fn at(name: Text, version: SecretVersion) -> SecretReference;
    public fn name(&self) -> &Text;
    public fn version(&self) -> &SecretVersion;
}
```

`SecretReference` 实现了 `Clone`。

### `Secret` — 返回值 {#secret-what-you-get-back}

```verum
public type Secret is {
    reference: SecretReference,
    data: List<Byte>,             // 密钥载荷
    metadata: Text,                // 不透明的后端特定 JSON
    created_at: Instant,
    expires_at: Instant,           // 若永不过期则为 Instant.from_nanos(Int.MAX)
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

### `SecretStore` — 协议 {#secretstore-the-protocol}

```verum
public type SecretStore is protocol {
    async fn get(&self, reference: &SecretReference) -> Result<Secret, SecretError>;
    async fn put(&self, name: &Text, value: &[Byte]) -> Result<SecretVersion, SecretError>;
    async fn delete(&self, name: &Text) -> Result<(), SecretError>;
    async fn list(&self, prefix: &Text) -> Result<List<Text>, SecretError>;
    fn description(&self) -> Text;
};
```

全部三个具体客户端（`VaultClient`、`AwsSecretsClient`、`GcpSecretsClient`）均实现了 `SecretStore`。

---

## 后端 — HashiCorp Vault {#backend-hashicorp-vault}

`core.security.secrets.vault`。支持 KV v2 存储（最常见的 Vault 用例），提供 AppRole、Token 与 Kubernetes 认证方式。

### 配置 {#configuration}

```verum
mount core.security.secrets.vault.{VaultConfig, VaultAuth, VaultClient};

public type VaultAuth is
    /// 静态令牌（来自 VAULT_TOKEN 环境变量或显式传入）。
    | Token(Text)
    /// AppRole 登录 —— 用 (role_id, secret_id) 交换客户端令牌。
    /// `mount_path` 为认证挂载路径（默认 "approle"）。
    | AppRole { public role_id: Text, public secret_id: Text, public mount_path: Text }
    /// Kubernetes SA 登录 —— 用 Pod JWT 交换客户端令牌。
    /// `jwt_path` 通常为
    /// `/var/run/secrets/kubernetes.io/serviceaccount/token`。
    /// `mount_path` 为认证挂载路径（默认 "kubernetes"）。
    | Kubernetes { public role: Text, public jwt_path: Text, public mount_path: Text };

public type VaultConfig is {
    address: Text,               // "https://vault.internal:8200"
    namespace: Maybe<Text>,      // Vault Enterprise 命名空间请求头
    auth: VaultAuth,
    kv_mount: Text,              // 默认 "secret"
    tls_skip_verify: Bool,       // 生产环境中绝不可为 true
    request_timeout: Duration,   // 默认 30s
};

implement VaultConfig {
    public fn new(address: Text, auth: VaultAuth) -> VaultConfig;
    public fn with_namespace(mut self, ns: Text) -> VaultConfig;
    public fn with_kv_mount(mut self, mount_path: Text) -> VaultConfig;
    public fn with_tls_skip_verify(mut self, skip: Bool) -> VaultConfig;
}
```

### 客户端 {#client}

```verum
public type VaultClient is { /* Http1Client, session state, config */ };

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

// VaultClient 实现 SecretStore（通过 to_secret_error 委托）。
implement SecretStore for VaultClient { /* 委托实现 */ }
```

调用 `renew_token` 可通过 `/v1/auth/token/renew-self` 续期当前客户端令牌租约，调用 `close` 可清除缓存令牌并将该会话标记为已关闭。

### 快速示例 —— 获取数据库密码 {#quick-example-fetch-a-db-password}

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

### 错误 {#errors}

`VaultError` 实现了 `Display`、`Debug`、`PartialEq` 和 `Eq`：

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

当您的代码对存储后端保持泛型时，可使用 `vault.to_secret_error(e: VaultError) -> SecretError` 将其统一到共享分类体系中。

---

## 后端 — AWS Secrets Manager {#backend-aws-secrets-manager}

`core.security.secrets.aws`。通过 `core.net.http` 使用 AWS SigV4；凭据来自环境变量、IMDSv2（EC2/ECS/Fargate）、IRSA（EKS）、显式的 `AwsCredentials` 值，或按顺序尝试多种方式的凭据链。

### 配置 {#configuration-1}

```verum
mount core.security.secrets.aws.{
    AwsRegion, AwsCredentials, AwsCredentialProvider, AwsSecretsClient,
};

public type AwsRegion is { code: Text };   // 例如 "us-east-1"

implement AwsRegion {
    public fn new(code: Text) -> AwsRegion;
    public fn code(&self) -> &Text;
    public fn us_east_1() -> AwsRegion;     // 便捷方法
    public fn eu_west_1() -> AwsRegion;
}

// 字段为私有；派生 `Eq` 和 `Clone`，且 `Debug` 渲染为 `"AwsCredentials([redacted])"`。
// `AwsCredentials` 当前未实现 `Drop` 清零。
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
    /// 静态凭据（测试、显式配置）。
    | Explicit(AwsCredentials)
    /// AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_SESSION_TOKEN。
    | Environment
    /// EC2 上的 IMDSv2 —— ECS / Fargate 上的实例角色 / 任务角色。
    | InstanceMetadata
    /// IRSA —— EKS Kubernetes Service Account 的 IAM 角色。
    | IRSA
    /// 按顺序尝试；第一个成功的胜出。
    | Chain(List<AwsCredentialProvider>);
```

### 客户端 {#client-1}

```verum
public type AwsSecretsClient is { /* Http1Client, endpoint, region, state */ };

implement AwsSecretsClient {
    public async fn connect(
        region: AwsRegion,
        provider: AwsCredentialProvider,
    ) -> Result<AwsSecretsClient, SecretError>;

    /// 接受完整的 `SecretReference`，使版本号成为调用的一部分 ——
    /// 直接匹配 SecretStore 协议形态。
    public async fn get_secret_value(&self, reference: &SecretReference)
        -> Result<Secret, SecretError>;

    public async fn put_secret_value(&self, name: &Text, value: &[Byte])
        -> Result<SecretVersion, SecretError>;

    public async fn delete_secret(&self, name: &Text, recovery_window: Duration)
        -> Result<(), SecretError>;

    public async fn list_secrets(&self, prefix: &Text) -> Result<List<Text>, SecretError>;

    public async fn close(&self) -> Result<(), SecretError>;
}

// AwsSecretsClient 实现 SecretStore：
implement SecretStore for AwsSecretsClient { /* 委托给上述方法 */ }
```

### 快速示例 {#quick-example}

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

### 说明 {#notes}

- EC2 强制使用 **IMDSv2** —— v1 已弃用且没有会话令牌。`InstanceMetadata` 提供程序使用 v2。
- **IRSA** 是 EKS Pod 通过投射的 SA 令牌扮演 IAM 角色的推荐方式。
- `Chain([Environment, InstanceMetadata])` 是一种常见模式 —— 本地使用环境变量，生产环境使用实例角色，代码完全一致。
- `AwsCredentials` 定义在 `core.security.aws_credentials`（Ring 5，与 S3 SigV4 签名共享），并由 `core.security.secrets.aws` 和 `core.security.secrets` 重新导出。
- 不包含跨账号角色扮演（`AssumeRole`）；请使用已限定在目标账号作用域内的凭据配置客户端。

---

## 后端 — GCP Secret Manager {#backend-gcp-secret-manager}

`core.security.secrets.gcp`。通过应用默认凭据（ADC）、服务账号 JSON 文件或显式 Bearer 令牌进行 OAuth2 Bearer 令牌认证。

### 配置 {#configuration-2}

```verum
mount core.security.secrets.gcp.{GcpAuth, GcpSecretsClient};

public type GcpAuth is
    /// 服务账号 JSON 密钥文件的路径。
    | ServiceAccountJson(Text)
    /// 使用 ADC —— 首先检查 GOOGLE_APPLICATION_CREDENTIALS 环境变量，
    /// 然后回退到 GCP 元数据服务器（169.254.169.254）。
    | ApplicationDefault
    /// 原始 OAuth2 访问令牌（测试 / 本地模拟）。
    | Bearer(Text);
```

### 客户端 {#client-2}

```verum
public type GcpSecretsClient is { /* Http1Client, base_url, project, state */ };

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

// GcpSecretsClient 实现 SecretStore。
implement SecretStore for GcpSecretsClient { /* 委托实现 */ }
```

### 快速示例 {#quick-example-1}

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

## 泛型使用 `SecretStore` 协议 {#using-the-secretstore-protocol-generically}

针对协议编写应用程序；在装配代码中选择具体后端：

```verum
async fn load_database_password<S: SecretStore>(
    store: &S,
) -> Result<Text, SecretError> {
    let secret = store.get(&SecretReference.latest("db/password")).await?;
    secret.as_text()
}

// 在 main / 装配代码中 —— 按后端静态分派：
let db_password = if cfg.prod {
    let store = VaultClient.connect(prod_vault_cfg).await.map_err(to_secret_error)?;
    load_database_password(&store).await?
} else {
    let store = AwsSecretsClient.connect(region, AwsCredentialProvider.Environment).await?;
    load_database_password(&store).await?
};
```

---

## 最佳实践 {#best-practices}

### 获取一次，过期轮换 {#fetch-once-rotate-on-expiry}

切勿在每次请求时都获取密钥。将密钥与其 `expires_at` 一并缓存；当缓存距离过期不足 `10 分钟`时重新获取。

```verum
type CachedSecret is {
    value: Secret,
    refresh_at: Instant,         // 距离 expires_at 前 10 分钟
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

### 销毁时清零派生缓冲区 {#zeroise-on-drop}

`Secret` 会保持其载荷字段私有（仅通过 `secret.data()`、`secret.as_text()` 与 `secret.reference()` 提供只读访问）。每当你的代码将密钥材料复制到可变字节缓冲区或密钥结构体中时，请在用完后使用 `core.subtle.zeroize.secure_zero(&mut [Byte])` 擦除该切片：

```verum
mount core.subtle.zeroize.secure_zero;

type DerivedKey is { bytes: [Byte; 32] };

implement Drop for DerivedKey {
    fn drop(&mut self) {
        secure_zero(&mut self.bytes[..]);
    }
}
```

### 绝不将密钥写入日志 {#never-log-secrets}

`Secret` 类型未实现 `Debug`。如果您需要一个适合日志输出的标识符，请记录**引用**元数据（`secret.reference()`），而不是 `secret.data()` 或 `secret.as_text()`。

### 轮换密钥，轮换权限 {#rotate-secrets-rotate-access}

存储在 Vault 中的密钥的安全性仅取决于能够读取它的进程。请实施最小权限 ACL：“账单 API 只能读取 `kv/prod/db/billing-password`，不能读取其他任何内容”。当团队成员离开时，立即撤销其访问权限。

### 将密钥与配置分离 {#separate-secrets-from-configuration}

密钥属于密钥存储。**非敏感**配置（超时时间、特性开关、端点 URL）属于配置文件、`verum.toml` 或配置服务。将两者混在一起会让审计变得更加困难。

### 开发 / 测试后端 {#dev-test-backends}

`core.security.secrets` 未附带内置的内存模拟存储。进行本地测试时，请将客户端指向本地 Vault 开发服务器（`vault server -dev`）、配置 `AWS_ENDPOINT_URL_SECRETSMANAGER` / `GCP_SECRET_MANAGER_ENDPOINT`，或提供一个在测试中定义的 `SecretStore` 实现类型。

---

## 文件布局 {#file-layout}

| 文件 | 职责 |
|---|---|
| `core/security/secrets/core_protocol.vr` | `SecretStore` 协议、`Secret`、`SecretError` |
| `core/security/secrets/aws.vr` | AWS Secrets Manager 客户端 |
| `core/security/secrets/gcp.vr` | GCP Secret Manager 客户端 |
| `core/security/secrets/vault.vr` | HashiCorp Vault (KV v2) 客户端 |
| `core/security/secrets/mod.vr` | 公共重导出 |

## 相关模块 {#related-modules}

- [`core.security.spiffe`](/zh/docs/stdlib/security/spiffe) —— 工作负载身份；通常是 Vault 的认证方式（通过投射的 SA 令牌进行 Kubernetes 认证）。
- [`core.security.aead`](/zh/docs/stdlib/security/aead) —— 当您在密钥存储之外缓存短期密钥时，用于对其进行静态加密。

## 参考文献 {#references}

- [HashiCorp Vault — KV v2 API](https://developer.hashicorp.com/vault/api-docs/secret/kv/kv-v2)
- [AWS Secrets Manager API](https://docs.aws.amazon.com/secretsmanager/latest/apireference/)
- [GCP Secret Manager API](https://cloud.google.com/secret-manager/docs/apis)
- [OWASP — 密钥管理速查表](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
