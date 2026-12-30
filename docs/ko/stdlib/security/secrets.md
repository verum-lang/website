---
sidebar_position: 11
title: "secrets — Vault / 클라우드 비밀 저장소"
description: "AWS Secrets Manager, GCP Secret Manager 및 HashiCorp Vault 백엔드를 지원하는 통합 SecretStore 프로토콜입니다."
status: partial
status_detail: "Ring 5.5(통합 클라이언트); 공유 AwsCredentials는 core.security.aws_credentials(Ring 5)에 위치합니다. core-tests/security/secrets/{core_protocol, aws, gcp, vault}와 core-tests/security/aws_credentials가 프로토콜, 리전, 인증, 구성 빌더 및 오류 매핑에 대해 인터프리터에서 통과하며, 라이브 Vault/AWS/GCP RPC 호출은 엔드포인트로의 네트워크 접근이 필요합니다."
locale: "ko"
canonicalId: "stdlib/security/secrets"
canonicalSha256: "37174ec209d8673f"
slug: "/ko/docs/stdlib/security/secrets"
---

# `core.security.secrets` — 비밀 저장소 {#core-security-secrets-secret-stores}

**Ring 5.5 (`integration-client`) — 순수 Verum Vault, AWS 및 GCP 클라이언트를 갖춘 통합 `SecretStore` 프로토콜**

:::note{title="순수 Verum HTTPS 전송 및 구성"}

`VaultClient`, `AwsSecretsClient` 및 `GcpSecretsClient`는 외부 C 라이브러리나 미구현 호스트 인트린직 없이 `core.net.http1_client`(`Http1Client`)와 순수 Verum TLS 1.3(`core.net.tls`) 위에 순수 Verum으로 구현됩니다:

- **`VaultClient`** (`core.security.secrets.vault`)는 Token, AppRole 또는 Kubernetes JWT 인증, KV v2 연산, Transit 암호화/복호화 및 리스(lease) 갱신을 통해 구성된 `VaultConfig.address`와 HTTP/HTTPS로 통신합니다.
- **`AwsSecretsClient`** (`core.security.secrets.aws`)는 `https://secretsmanager.<region>.amazonaws.com`(또는 로컬 엔드포인트용 `AWS_ENDPOINT_URL_SECRETSMANAGER` / `AWS_ENDPOINT_URL`)에 대해 AWS SigV4로 요청에 서명합니다.
- **`GcpSecretsClient`** (`core.security.secrets.gcp`)는 서비스 계정 JSON 키(순수 Verum RS256 JWT 어설션), Application Default Credentials 또는 명시적 베어러 토큰에서 얻은 OAuth2 베어러 토큰을 사용하여 `https://secretmanager.googleapis.com`(또는 `GCP_SECRET_MANAGER_ENDPOINT`)과 통신합니다.

모든 클라이언트 메서드가 `async` 네트워크 I/O를 수행하므로, 이를 호출하려면 활성 비동기 런타임과 구성된 엔드포인트(또는 로컬 테스트 엔드포인트)로의 네트워크 접근 권한이 필요합니다.

:::


## 빠른 시작 {#quick-start}

원격 비밀 저장소에 연결하지 않고도 로컬에서 버전 지정 `SecretReference` 핸들을 생성하고 `SecretVersion` 및 `SecretError` 값을 비교합니다:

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

## 왜 secrets 모듈이 필요한가? {#why-a-secrets-module}

실제 모든 애플리케이션에는 비밀 정보(데이터베이스 비밀번호, API 토큰, TLS 개인 키, OAuth 클라이언트 비밀 키, 암호화 키)가 존재합니다. 이 정보들에는 타협할 수 없는 요구 사항이 따릅니다:

1. **소스 코드에 넣지 않습니다.** Git에도, Docker 이미지에도, 바이너리와 함께 배포되는 `config.toml`에도 넣지 않습니다.
2. **환경 변수에 넣지 않습니다** — 자식 프로세스에 노출되고, `/proc/<pid>/environ`에 나타날 수 있으며, 크래시 리포터에 의해 기록됩니다.
3. **순환(회전) 가능해야 합니다.** 유출된 비밀 정보는 교체됩니다. 코드는 재시작 없이 교체된 비밀 정보를 반영할 수 있어야 합니다.
4. **감사되어야 합니다.** 누가, 언제, 어떤 머신에서, 어떤 비밀 정보에 접근했는지 기록되어야 합니다.
5. **접근 제어가 되어야 합니다.** 서비스는 자신에게 필요한 비밀 정보만 얻어야 하며 그 외에는 접근할 수 없어야 합니다.

업계는 **외부 비밀 저장소**로 수렴했습니다: Vault, AWS Secrets Manager, GCP Secret Manager, Kubernetes Secrets(CSI 드라이버 포함), 1Password Connect 등이 그 예입니다. 애플리케이션은 시작 시(또는 온디맨드로) 비밀 정보를 가져오며, 저장소에 보관하거나 로그에 남기지 않습니다.

## 이 모듈이 제공하는 것 {#what-this-module-provides}

- 세 가지 주요 클라우드 백엔드를 추상화하는 **통합 `SecretStore` 프로토콜** — `get`, `put`, `delete`, `list`.
- **타입이 지정된 오류** — 균일한 `SecretError` 분류 체계. 백엔드별 오류(`VaultError`, …)가 공유 타입으로 매핑됩니다.
- **백엔드:** HashiCorp Vault, AWS Secrets Manager, GCP Secret Manager.

이 추상화는 애플리케이션을 `SecretStore`에 맞춰 작성하고 설정에서 구체적인 백엔드를 교체할 수 있음을 의미합니다. 크로스 클라우드 배포가 코드 변경이 아닌 설정의 문제가 됩니다.

## 핵심 타입 — `core.security.secrets.core_protocol` {#core-types-core-security-secrets-coreprotocol}

### `SecretError` {#secreterror}

`SecretError`는 `Display`, `Debug`, `PartialEq` 및 `Eq`를 구현합니다:

```verum
public type SecretError is
    | NotFound { public(in super) name: Text }
    | PermissionDenied(Text)                   // 403 / IAM 거부
    | Unavailable(Text)                         // 5xx / 네트워크
    | AuthenticationFailed(Text)                // 로컬 인증 누락/만료
    | Malformed(Text)                           // 잘못된 페이로드 구조
    | RateLimited { public(in super) retry_after: Duration }     // 백엔드가 백오프를 요청함
    | VersionNotFound { public(in super) name: Text, public(in super) version: SecretVersion }
    | CryptoError(Text)                         // KMS 언래핑 / 복호화 실패
    | Backend(Text);                            // 백엔드별 포괄 오류
```

### `SecretVersion` {#secretversion}

`SecretVersion`은 `Display`, `Debug`, `PartialEq`, `Eq` 및 `Clone`을 구현합니다:

```verum
public type SecretVersion is
    | Latest
    | Number(UInt64)           // Vault KV v2 숫자 버전
    | Stage(Text);             // AWS SecretsManager VersionStage
```

거의 모든 경우 `Latest`가 적합합니다. `Number` / `Stage`는 과거 버전에 고정할 때(재현 가능한 빌드, 롤백) 사용합니다.

### `SecretReference` {#secretreference}

```verum
public type SecretReference is {
    public(in super) name: Text,                // 백엔드별 경로
    public(in super) version: SecretVersion,
};

implement SecretReference {
    public fn latest(name: Text) -> SecretReference;
    public fn at(name: Text, version: SecretVersion) -> SecretReference;
    public fn name(&self) -> &Text;
    public fn version(&self) -> &SecretVersion;
}
```

`SecretReference`는 `Clone`을 구현합니다.

### `Secret` — 반환받는 값 {#secret-what-you-get-back}

```verum
public type Secret is {
    reference: SecretReference,
    data: List<Byte>,             // 페이로드
    metadata: Text,                // 불투명한 백엔드별 JSON
    created_at: Instant,
    expires_at: Instant,           // 만료되지 않는 경우 Instant.from_nanos(Int.MAX)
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

### `SecretStore` — 프로토콜 {#secretstore-the-protocol}

```verum
public type SecretStore is protocol {
    async fn get(&self, reference: &SecretReference) -> Result<Secret, SecretError>;
    async fn put(&self, name: &Text, value: &[Byte]) -> Result<SecretVersion, SecretError>;
    async fn delete(&self, name: &Text) -> Result<(), SecretError>;
    async fn list(&self, prefix: &Text) -> Result<List<Text>, SecretError>;
    fn description(&self) -> Text;
};
```

세 가지 구체 클라이언트(`VaultClient`, `AwsSecretsClient`, `GcpSecretsClient`) 모두 `SecretStore`를 구현합니다.

---

## 백엔드 — HashiCorp Vault {#backend-hashicorp-vault}

`core.security.secrets.vault`. AppRole, Token 및 Kubernetes 인증 메서드를 사용하여 KV v2 저장소(가장 흔한 Vault 사용 사례)를 지원합니다.

### 구성 {#configuration}

```verum
mount core.security.secrets.vault.{VaultConfig, VaultAuth, VaultClient};

public type VaultAuth is
    /// 정적 토큰 (VAULT_TOKEN 환경 변수 또는 명시적 전달).
    | Token(Text)
    /// AppRole 로그인 — (role_id, secret_id)를 클라이언트 토큰으로 교환합니다.
    /// `mount_path`는 인증 마운트입니다 (기본값 "approle").
    | AppRole { public role_id: Text, public secret_id: Text, public mount_path: Text }
    /// Kubernetes SA 로그인 — 파드 JWT를 클라이언트 토큰으로 교환합니다.
    /// `jwt_path`는 일반적으로
    /// `/var/run/secrets/kubernetes.io/serviceaccount/token`입니다.
    /// `mount_path`는 인증 마운트입니다 (기본값 "kubernetes").
    | Kubernetes { public role: Text, public jwt_path: Text, public mount_path: Text };

public type VaultConfig is {
    address: Text,               // "https://vault.internal:8200"
    namespace: Maybe<Text>,      // Vault Enterprise 네임스페이스 헤더
    auth: VaultAuth,
    kv_mount: Text,              // 기본값 "secret"
    tls_skip_verify: Bool,       // 프로덕션에서는 절대 true로 두지 말 것
    request_timeout: Duration,   // 기본값 30s
};

implement VaultConfig {
    public fn new(address: Text, auth: VaultAuth) -> VaultConfig;
    public fn with_namespace(mut self, ns: Text) -> VaultConfig;
    public fn with_kv_mount(mut self, mount_path: Text) -> VaultConfig;
    public fn with_tls_skip_verify(mut self, skip: Bool) -> VaultConfig;
}
```

### 클라이언트 {#client}

```verum
public type VaultClient is { /* Http1Client, 세션 상태, 구성 */ };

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

// VaultClient는 SecretStore를 구현합니다 (to_secret_error를 통해 위임).
implement SecretStore for VaultClient { /* 위임 */ }
```

`/v1/auth/token/renew-self`에 대해 활성 클라이언트 토큰 리스를 연장하려면 `renew_token`을 호출하고, 캐시된 토큰을 지우고 세션을 닫힌 상태로 표시하려면 `close`를 호출하십시오.

### 빠른 예제 — DB 비밀번호 가져오기 {#quick-example-fetch-a-db-password}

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

### 오류 {#errors}

`VaultError`는 `Display`, `Debug`, `PartialEq` 및 `Eq`를 구현합니다:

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

코드가 저장소에 대해 제네릭인 경우 공유 분류 체계로 통합하려면 `vault.to_secret_error(e: VaultError) -> SecretError`를 사용하십시오.

---

## 백엔드 — AWS Secrets Manager {#backend-aws-secrets-manager}

`core.security.secrets.aws`. `core.net.http` 위에서 AWS SigV4를 사용합니다. 자격 증명은 환경 변수, IMDSv2(EC2/ECS/Fargate), IRSA(EKS), 명시적 `AwsCredentials` 값 또는 여러 공급자를 순서대로 시도하는 체인에서 가져옵니다.

### 구성 {#configuration-1}

```verum
mount core.security.secrets.aws.{
    AwsRegion, AwsCredentials, AwsCredentialProvider, AwsSecretsClient,
};

public type AwsRegion is { code: Text };   // 예: "us-east-1"

implement AwsRegion {
    public fn new(code: Text) -> AwsRegion;
    public fn code(&self) -> &Text;
    public fn us_east_1() -> AwsRegion;     // 편의 함수
    public fn eu_west_1() -> AwsRegion;
}

// 필드는 비공개이며 `Eq` 및 `Clone`을 파생하고 `Debug`는 `"AwsCredentials([redacted])"`로 렌더링합니다.
// `AwsCredentials`는 현재 `Drop` 영점화를 구현하지 않습니다.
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
    /// 정적 자격 증명 (테스트, 명시적 구성).
    | Explicit(AwsCredentials)
    /// AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_SESSION_TOKEN.
    | Environment
    /// EC2의 IMDSv2 — ECS / Fargate의 인스턴스 역할 / 태스크 역할.
    | InstanceMetadata
    /// IRSA — EKS Kubernetes 서비스 계정용 IAM 역할.
    | IRSA
    /// 순서대로 시도하며, 처음 성공한 항목을 사용합니다.
    | Chain(List<AwsCredentialProvider>);
```

### 클라이언트 {#client-1}

```verum
public type AwsSecretsClient is { /* Http1Client, 엔드포인트, 리전, 상태 */ };

implement AwsSecretsClient {
    public async fn connect(
        region: AwsRegion,
        provider: AwsCredentialProvider,
    ) -> Result<AwsSecretsClient, SecretError>;

    /// 버전이 호출의 일부가 되도록 전체 `SecretReference`를 받습니다 —
    /// SecretStore 프로토콜 형태와 직접 일치합니다.
    public async fn get_secret_value(&self, reference: &SecretReference)
        -> Result<Secret, SecretError>;

    public async fn put_secret_value(&self, name: &Text, value: &[Byte])
        -> Result<SecretVersion, SecretError>;

    public async fn delete_secret(&self, name: &Text, recovery_window: Duration)
        -> Result<(), SecretError>;

    public async fn list_secrets(&self, prefix: &Text) -> Result<List<Text>, SecretError>;

    public async fn close(&self) -> Result<(), SecretError>;
}

// AwsSecretsClient는 SecretStore를 구현합니다:
implement SecretStore for AwsSecretsClient { /* 위 메서드들에 위임 */ }
```

### 빠른 예제 {#quick-example}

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

### 참고 {#notes}

- **IMDSv2**는 EC2에서 필수입니다 — v1은 지원 중단되었으며 세션 토큰이 없습니다. `InstanceMetadata` 공급자는 v2를 사용합니다.
- **IRSA**는 EKS 파드가 투영된 SA 토큰을 통해 IAM 역할을 수임하는 권장 방식입니다.
- `Chain([Environment, InstanceMetadata])`는 흔한 패턴입니다 — 로컬에서는 환경 변수를, 프로덕션에서는 인스턴스 역할을 동일한 코드로 사용합니다.
- `AwsCredentials`는 `core.security.aws_credentials`(Ring 5, S3 SigV4 서명과 공유)에 정의되어 있으며 `core.security.secrets.aws`와 `core.security.secrets`에서 재내보내기됩니다.
- 크로스 계정 역할 수임(`AssumeRole`)은 포함되어 있지 않습니다. 이미 대상 계정에 범위가 지정된 자격 증명으로 클라이언트를 구성하십시오.

---


## 백엔드 — GCP Secret Manager {#backend-gcp-secret-manager}

`core.security.secrets.gcp`. 애플리케이션 기본 자격 증명(ADC), 서비스 계정 JSON 파일 또는 명시적 베어러 토큰을 통한 OAuth2 베어러 토큰 인증을 사용합니다.

### 구성 {#configuration-2}

```verum
mount core.security.secrets.gcp.{GcpAuth, GcpSecretsClient};

public type GcpAuth is
    /// 서비스 계정 JSON 키 파일 경로.
    | ServiceAccountJson(Text)
    /// ADC 사용 — GOOGLE_APPLICATION_CREDENTIALS 환경 변수를 먼저 확인한 뒤,
    /// GCP 메타데이터 서버(169.254.169.254)로 폴백합니다.
    | ApplicationDefault
    /// 원시 OAuth2 액세스 토큰 (테스트 / 로컬 가장용).
    | Bearer(Text);
```

### 클라이언트 {#client-2}

```verum
public type GcpSecretsClient is { /* Http1Client, base_url, project, 상태 */ };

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

// GcpSecretsClient는 SecretStore를 구현합니다.
implement SecretStore for GcpSecretsClient { /* 위임 */ }
```

### 빠른 예제 {#quick-example-1}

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

## `SecretStore` 프로토콜을 제네릭하게 사용하기 {#using-the-secretstore-protocol-generically}

프로토콜에 맞춰 애플리케이션을 작성하고, 연결(wiring) 코드에서 백엔드를 선택하십시오:

```verum
async fn load_database_password<S: SecretStore>(
    store: &S,
) -> Result<Text, SecretError> {
    let secret = store.get(&SecretReference.latest("db/password")).await?;
    secret.as_text()
}

// main / 연결 코드에서 — 백엔드별로 정적 디스패치:
let db_password = if cfg.prod {
    let store = VaultClient.connect(prod_vault_cfg).await.map_err(to_secret_error)?;
    load_database_password(&store).await?
} else {
    let store = AwsSecretsClient.connect(region, AwsCredentialProvider.Environment).await?;
    load_database_password(&store).await?
};
```

---

## 모범 사례 {#best-practices}

### 한 번 가져오고 만료 시 순환 {#fetch-once-rotate-on-expiry}

매 요청마다 가져오지 마십시오. `expires_at`과 함께 비밀 정보를 캐시하고, 캐시 만료가 `< 10 minutes` 남았을 때 다시 가져오십시오.

```verum
type CachedSecret is {
    value: Secret,
    refresh_at: Instant,         // expires_at보다 10분 전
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

### 드롭 시 파생 버퍼 영점화 {#zeroise-on-drop}

`Secret`은 페이로드 필드를 비공개로 유지하며(`secret.data()`, `secret.as_text()`, `secret.reference()`를 통해 읽기 전용으로 노출), 코드에서 비밀 데이터를 가변 바이트 버퍼나 키 구조체로 복사할 때마다 사용이 끝난 뒤 `core.subtle.zeroize.secure_zero(&mut [Byte])`로 슬라이스를 지워야 합니다:

```verum
mount core.subtle.zeroize.secure_zero;

type DerivedKey is { bytes: [Byte; 32] };

implement Drop for DerivedKey {
    fn drop(&mut self) {
        secure_zero(&mut self.bytes[..]);
    }
}
```

### 비밀 정보를 절대 로깅하지 말 것 {#never-log-secrets}

`Secret` 타입은 `Debug`를 구현하지 않습니다. 로그 친화적인 식별자가 필요하다면
`secret.data()`나 `secret.as_text()` 대신 **참조** 메타데이터(`secret.reference()`)를
로깅하십시오.

### 비밀 정보 순환, 접근 권한 순환 {#rotate-secrets-rotate-access}

Vault에 저장된 비밀 정보의 보안 수준은 이를 읽을 수 있는 프로세스의 보안 수준에 달려 있습니다. 최소 권한 ACL을 운영하십시오("결제 API는 `kv/prod/db/billing-password`만 읽을 수 있고 그 외에는 아무것도 읽을 수 없다"). 팀원이 퇴사하면 접근 권한을 회수하십시오.

### 비밀 정보와 구성 분리 {#separate-secrets-from-configuration}

비밀 정보는 비밀 저장소에 보관해야 합니다. **비밀이 아닌** 구성(타임아웃, 기능 플래그, 엔드포인트 URL)은 구성 파일, `verum.toml` 또는 구성 서비스에 둡니다. 둘을 섞으면 감사가 어려워집니다.

### 개발 / 테스트 백엔드 {#dev-test-backends}

`core.security.secrets`에는 내장 인메모리 모의 저장소가 제공되지 않습니다. 로컬 테스트를 위해서는 클라이언트가 로컬 Vault 개발 서버(`vault server -dev`)를 가리키도록 하거나, `AWS_ENDPOINT_URL_SECRETSMANAGER` / `GCP_SECRET_MANAGER_ENDPOINT`를 구성하거나, `SecretStore`를 구현하는 테스트용 타입을 직접 제공하십시오.

---

## 파일 배치 {#file-layout}

| 파일 | 역할 |
|---|---|
| `core/security/secrets/core_protocol.vr` | `SecretStore` 프로토콜, `Secret`, `SecretError` |
| `core/security/secrets/aws.vr` | AWS Secrets Manager 클라이언트 |
| `core/security/secrets/gcp.vr` | GCP Secret Manager 클라이언트 |
| `core/security/secrets/vault.vr` | HashiCorp Vault (KV v2) 클라이언트 |
| `core/security/secrets/mod.vr` | 공개 재내보내기(re-exports) |

## 관련 모듈 {#related-modules}

- [`core.security.spiffe`](/ko/docs/stdlib/security/spiffe) — 워크로드 신원. 종종 Vault의 인증 방식(투영된 SA 토큰을 통한 Kubernetes 인증)으로 사용됩니다.
- [`core.security.aead`](/ko/docs/stdlib/security/aead) — 저장소 외부에 단기 비밀 정보를 캐시할 때 저장 시 암호화하기 위해 사용합니다.

## 참고 문헌 {#references}

- [HashiCorp Vault — KV v2 API](https://developer.hashicorp.com/vault/api-docs/secret/kv/kv-v2)
- [AWS Secrets Manager API](https://docs.aws.amazon.com/secretsmanager/latest/apireference/)
- [GCP Secret Manager API](https://cloud.google.com/secret-manager/docs/apis)
- [OWASP — Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
