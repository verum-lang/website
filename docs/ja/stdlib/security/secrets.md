---
sidebar_position: 11
title: "secrets — Vault / クラウドシークレットストア"
description: "AWS Secrets Manager、GCP Secret Manager、HashiCorp Vault バックエンドを備えた統一 SecretStore プロトコル。"
status: partial
status_detail: "Ring 5.5（integration-client）。共有 AwsCredentials は core.security.aws_credentials（Ring 5）に配置されています。core-tests/security/secrets/{core_protocol, aws, gcp, vault} および core-tests/security/aws_credentials はプロトコル、リージョン、認証、設定ビルダー、およびエラーマッピングについてインタプリタ下で合格していますが、ライブの Vault/AWS/GCP RPC 呼び出しにはエンドポイントへのネットワークアクセスが必要です。"
locale: "ja"
canonicalId: "stdlib/security/secrets"
canonicalSha256: "37174ec209d8673f"
slug: "/ja/docs/stdlib/security/secrets"
---

# `core.security.secrets` — シークレットストア {#core-security-secrets-secret-stores}

**Ring 5.5（`integration-client`）— 純粋 Verum による Vault、AWS、および GCP クライアントを備えた統一 `SecretStore` プロトコル**

:::note{title="純粋な Verum による HTTPS トランスポートと設定"}

`VaultClient`、`AwsSecretsClient`、および `GcpSecretsClient` は、外部の C ライブラリや未実装のホスト組み込み関数を使わず、`core.net.http1_client`（`Http1Client`）と純粋な Verum 実装の TLS 1.3（`core.net.tls`）上に純粋な Verum で実装されています。

- **`VaultClient`**（`core.security.secrets.vault`）は設定された `VaultConfig.address` に対して HTTP/HTTPS 通信を行い、Token・AppRole・Kubernetes JWT 認証、KV v2 操作、Transit 暗号化／復号、およびトークンリース更新をサポートします。
- **`AwsSecretsClient`**（`core.security.secrets.aws`）は `https://secretsmanager.<region>.amazonaws.com`（またはローカルエンドポイント用の `AWS_ENDPOINT_URL_SECRETSMANAGER` / `AWS_ENDPOINT_URL`）宛のリクエストに AWS SigV4 署名を行います。
- **`GcpSecretsClient`**（`core.security.secrets.gcp`）は、サービスアカウント JSON 鍵（純粋な Verum による RS256 JWT アサーション）、Application Default Credentials、または明示的なベアラートークンによる OAuth2 ベアラートークンを用いて `https://secretmanager.googleapis.com`（または `GCP_SECRET_MANAGER_ENDPOINT`）と通信します。

クライアントの各メソッドは `async` なネットワーク I/O を実行するため、呼び出しには有効な非同期ランタイムと、設定されたエンドポイント（またはローカルテスト用エンドポイント）へのネットワーク到達性が必要です。

:::


## クイックスタート {#quick-start}

リモートのシークレットストアに接続することなく、バージョン付きの `SecretReference` ハンドルを構築し、`SecretVersion` および `SecretError` の値をローカルで比較します：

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

## なぜシークレットモジュールが必要なのか？ {#why-a-secrets-module}

あらゆる実際のアプリケーションには、データベースのパスワード、API トークン、TLS 秘密鍵、OAuth クライアントシークレット、暗号鍵といったシークレットが存在します。これらには譲れない要件があります。

1. **ソースコードに含めない。** Git に含めない。Docker イメージに含めない。バイナリに同梱される `config.toml` に含めない。
2. **環境変数に含めない** — 子プロセスに露出したり、`/proc/<pid>/environ` に現れたり、クラッシュレポーターによってログ出力されたりします。
3. **ローテーション可能であること。** 侵害されたシークレットは置き換えられます。コードは再起動なしでローテーションを取得できなければなりません。
4. **監査可能であること。** 誰がどのシークレットに、いつ、どのマシンからアクセスしたか。
5. **アクセス制御されていること。** サービスは必要なシークレットのみを取得し、それ以外は取得しないこと。

業界は**外部シークレットストア**（Vault、AWS Secrets Manager、GCP Secret Manager、Kubernetes Secrets（CSI ドライバー付き）、1Password Connect など）に収束しました。アプリケーションは起動時（またはオンデマンド）にシークレットを取得し、静止状態で保存せず、決してログに出力しません。

## このモジュールが提供するもの {#what-this-module-provides}

- **統一された `SecretStore` プロトコル** — 3 つの主要なクラウドバックエンドを抽象化する `get`、`put`、`delete`、`list`。
- **型付きエラー** — 統一された `SecretError` 分類体系。バックエンド固有のエラー（`VaultError` など）を共通型にマッピングします。
- **バックエンド：** HashiCorp Vault、AWS Secrets Manager、GCP Secret Manager。

この抽象化により、`SecretStore` に対してアプリケーションを記述し、設定で具体的なバックエンドを差し替えられます。クロスクラウドデプロイがコード変更ではなく設定上の詳細になります。

## コア型 — `core.security.secrets.core_protocol` {#core-types-core-security-secrets-coreprotocol}

### `SecretError` {#secreterror}

`SecretError` は `Display`、`Debug`、`PartialEq`、および `Eq` を実装しています:

```verum
public type SecretError is
    | NotFound { public(in super) name: Text }
    | PermissionDenied(Text)                   // 403 / IAM 拒否
    | Unavailable(Text)                         // 5xx / ネットワーク
    | AuthenticationFailed(Text)                // ローカル認証の欠如・期限切れ
    | Malformed(Text)                           // 不正なペイロード形状
    | RateLimited { public(in super) retry_after: Duration }     // バックエンドからのバックオフ指示
    | VersionNotFound { public(in super) name: Text, public(in super) version: SecretVersion }
    | CryptoError(Text)                         // KMS アンラップ / 復号失敗
    | Backend(Text);                            // バックエンド固有のその他エラー
```

### `SecretVersion` {#secretversion}

`SecretVersion` は `Display`、`Debug`、`PartialEq`、`Eq`、および `Clone` を実装しています:

```verum
public type SecretVersion is
    | Latest
    | Number(UInt64)           // Vault KV v2 の数値バージョン
    | Stage(Text);             // AWS SecretsManager の VersionStage
```

ほとんどの場合、`Latest` が望ましい選択です。`Number` / `Stage` は過去のバージョンへの固定（再現可能なビルド、ロールバック）用です。

### `SecretReference` {#secretreference}

```verum
public type SecretReference is {
    public(in super) name: Text,                // バックエンド固有のパス
    public(in super) version: SecretVersion,
};

implement SecretReference {
    public fn latest(name: Text) -> SecretReference;
    public fn at(name: Text, version: SecretVersion) -> SecretReference;
    public fn name(&self) -> &Text;
    public fn version(&self) -> &SecretVersion;
}
```

`SecretReference` は `Clone` を実装しています。

### `Secret` — 返却される値 {#secret-what-you-get-back}

```verum
public type Secret is {
    reference: SecretReference,
    data: List<Byte>,             // ペイロード
    metadata: Text,                // 不透明なバックエンド固有 JSON
    created_at: Instant,
    expires_at: Instant,           // 無期限の場合は Instant.from_nanos(Int.MAX)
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

### `SecretStore` — プロトコル {#secretstore-the-protocol}

```verum
public type SecretStore is protocol {
    async fn get(&self, reference: &SecretReference) -> Result<Secret, SecretError>;
    async fn put(&self, name: &Text, value: &[Byte]) -> Result<SecretVersion, SecretError>;
    async fn delete(&self, name: &Text) -> Result<(), SecretError>;
    async fn list(&self, prefix: &Text) -> Result<List<Text>, SecretError>;
    fn description(&self) -> Text;
};
```

3 つの具象クライアントすべて（`VaultClient`、`AwsSecretsClient`、`GcpSecretsClient`）が `SecretStore` を実装しています。

---

## バックエンド — HashiCorp Vault {#backend-hashicorp-vault}

`core.security.secrets.vault`。AppRole、Token、および Kubernetes 認証方式を備えた KV v2 ストア（最も一般的な Vault ユースケース）をサポートします。

### 設定 {#configuration}

```verum
mount core.security.secrets.vault.{VaultConfig, VaultAuth, VaultClient};

public type VaultAuth is
    /// 静的トークン（VAULT_TOKEN 環境変数または明示的指定）。
    | Token(Text)
    /// AppRole ログイン — (role_id, secret_id) をクライアントトークンと交換します。
    /// `mount_path` は認証マウントです（デフォルト "approle"）。
    | AppRole { public role_id: Text, public secret_id: Text, public mount_path: Text }
    /// Kubernetes SA ログイン — Pod JWT をクライアントトークンと交換します。
    /// `jwt_path` は通常
    /// `/var/run/secrets/kubernetes.io/serviceaccount/token` です。
    /// `mount_path` は認証マウントです（デフォルト "kubernetes"）。
    | Kubernetes { public role: Text, public jwt_path: Text, public mount_path: Text };

public type VaultConfig is {
    address: Text,               // "https://vault.internal:8200"
    namespace: Maybe<Text>,      // Vault Enterprise 名前空間ヘッダー
    auth: VaultAuth,
    kv_mount: Text,              // デフォルト "secret"
    tls_skip_verify: Bool,       // 本番環境では決して true にしないこと
    request_timeout: Duration,   // デフォルト 30s
};

implement VaultConfig {
    public fn new(address: Text, auth: VaultAuth) -> VaultConfig;
    public fn with_namespace(mut self, ns: Text) -> VaultConfig;
    public fn with_kv_mount(mut self, mount_path: Text) -> VaultConfig;
    public fn with_tls_skip_verify(mut self, skip: Bool) -> VaultConfig;
}
```

### クライアント {#client}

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

// VaultClient は SecretStore を実装します（to_secret_error 経由で委譲）。
implement SecretStore for VaultClient { /* 委譲 */ }
```

有効なクライアントトークンのリースを延長するには `/v1/auth/token/renew-self` に対して `renew_token` を呼び出し、キャッシュされたトークンを消去してセッションを終了するには `close` を呼び出します。

### クイック例 — DB パスワードの取得 {#quick-example-fetch-a-db-password}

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

### エラー {#errors}

`VaultError` は `Display`、`Debug`、`PartialEq`、および `Eq` を実装しています:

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

ストアに対してジェネリックなコードを書く場合は、`vault.to_secret_error(e: VaultError) -> SecretError` を使用して共通の分類体系に統合してください。

---

## バックエンド — AWS Secrets Manager {#backend-aws-secrets-manager}

`core.security.secrets.aws`。`core.net.http` 上で AWS SigV4 を使用します。認証情報は環境変数、IMDSv2（EC2/ECS/Fargate）、IRSA（EKS）、明示的な `AwsCredentials` 値、または複数を順に試行するチェーンから取得されます。

### 設定 {#configuration-1}

```verum
mount core.security.secrets.aws.{
    AwsRegion, AwsCredentials, AwsCredentialProvider, AwsSecretsClient,
};

public type AwsRegion is { code: Text };   // 例: "us-east-1"

implement AwsRegion {
    public fn new(code: Text) -> AwsRegion;
    public fn code(&self) -> &Text;
    public fn us_east_1() -> AwsRegion;     // 利便性メソッド
    public fn eu_west_1() -> AwsRegion;
}

// フィールドは非公開です。`Eq` と `Clone` を導出し、`Debug` は `"AwsCredentials([redacted])"` を出力します。
// `AwsCredentials` は現在 `Drop` によるゼロ化を実装していません。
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
    /// 静的認証情報（テスト、明示的設定）。
    | Explicit(AwsCredentials)
    /// AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_SESSION_TOKEN。
    | Environment
    /// EC2 上の IMDSv2 — ECS / Fargate 上のインスタンスロール / タスクロール。
    | InstanceMetadata
    /// IRSA — EKS Kubernetes IAM Roles for Service Accounts。
    | IRSA
    /// 順に試行し、最初に成功したものを採用します。
    | Chain(List<AwsCredentialProvider>);
```

### クライアント {#client-1}

```verum
public type AwsSecretsClient is { /* Http1Client, endpoint, region, state */ };

implement AwsSecretsClient {
    public async fn connect(
        region: AwsRegion,
        provider: AwsCredentialProvider,
    ) -> Result<AwsSecretsClient, SecretError>;

    /// バージョンが呼び出しの一部になるよう完全な `SecretReference` を受け取ります —
    /// SecretStore プロトコル形状と直接一致します。
    public async fn get_secret_value(&self, reference: &SecretReference)
        -> Result<Secret, SecretError>;

    public async fn put_secret_value(&self, name: &Text, value: &[Byte])
        -> Result<SecretVersion, SecretError>;

    public async fn delete_secret(&self, name: &Text, recovery_window: Duration)
        -> Result<(), SecretError>;

    public async fn list_secrets(&self, prefix: &Text) -> Result<List<Text>, SecretError>;

    public async fn close(&self) -> Result<(), SecretError>;
}

// AwsSecretsClient は SecretStore を実装します:
implement SecretStore for AwsSecretsClient { /* 上記メソッドに委譲 */ }
```

### クイック例 {#quick-example}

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

### 注記 {#notes}

- **IMDSv2** は EC2 で必須です — v1 は非推奨でありセッショントークンを持ちません。`InstanceMetadata` プロバイダーは v2 を使用します。
- **IRSA** は、射影された SA トークンを介して EKS Pod が IAM ロールを引き受けるための推奨方法です。
- `Chain([Environment, InstanceMetadata])` は一般的なパターンです。ローカルでは環境変数、本番環境ではインスタンスロールを、同じコードで使い分けられます。
- `AwsCredentials` は `core.security.aws_credentials`（Ring 5、S3 SigV4 署名と共有）で定義されており、`core.security.secrets.aws` および `core.security.secrets` から再エクスポートされます。
- クロスアカウントロール引き受け（`AssumeRole`）は含まれていません。ターゲットアカウントにあらかじめスコープされた認証情報でクライアントを設定してください。

---

## バックエンド — GCP Secret Manager {#backend-gcp-secret-manager}

`core.security.secrets.gcp`。アプリケーションデフォルト認証情報、サービスアカウント JSON ファイル、または明示的なベアラートークンを介した OAuth2 ベアラートークン認証を行います。

### 設定 {#configuration-2}

```verum
mount core.security.secrets.gcp.{GcpAuth, GcpSecretsClient};

public type GcpAuth is
    /// サービスアカウント JSON 鍵ファイルへのパス。
    | ServiceAccountJson(Text)
    /// ADC を使用 — 最初に GOOGLE_APPLICATION_CREDENTIALS 環境変数を確認し、
    /// その後 GCP メタデータサーバー (169.254.169.254) にフォールバックします。
    | ApplicationDefault
    /// 生の OAuth2 アクセストークン（テスト / ローカルでの権限借用）。
    | Bearer(Text);
```

### クライアント {#client-2}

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

// GcpSecretsClient は SecretStore を実装します。
implement SecretStore for GcpSecretsClient { /* 委譲 */ }
```

### クイック例 {#quick-example-1}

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

## `SecretStore` プロトコルのジェネリックな使用 {#using-the-secretstore-protocol-generically}

アプリケーションはこのプロトコルに対して記述し、配線コードでバックエンドを選択します。

```verum
async fn load_database_password<S: SecretStore>(
    store: &S,
) -> Result<Text, SecretError> {
    let secret = store.get(&SecretReference.latest("db/password")).await?;
    secret.as_text()
}

// main / 配線コード内 — バックエンドごとに静的にディスパッチ:
let db_password = if cfg.prod {
    let store = VaultClient.connect(prod_vault_cfg).await.map_err(to_secret_error)?;
    load_database_password(&store).await?
} else {
    let store = AwsSecretsClient.connect(region, AwsCredentialProvider.Environment).await?;
    load_database_password(&store).await?
};
```

---

## ベストプラクティス {#best-practices}

### 一度取得し、有効期限でローテーションする {#fetch-once-rotate-on-expiry}

リクエストごとに取得**しないでください**。シークレットをその `expires_at` とともにキャッシュし、キャッシュの有効期限まで `< 10 分` になったときに再取得してください。

```verum
type CachedSecret is {
    value: Secret,
    refresh_at: Instant,         // expires_at の 10 分前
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

### Drop 時に派生バッファをゼロ化する {#zeroise-on-drop}

`Secret` はペイロードフィールドを非公開に保ちます（`secret.data()`、`secret.as_text()`、`secret.reference()` を通じて読み取り専用で公開）。コード内でシークレットデータを可変バイトバッファや鍵構造体へコピーした場合は、使用後に `core.subtle.zeroize.secure_zero(&mut [Byte])` でスライスを消去してください：

```verum
mount core.subtle.zeroize.secure_zero;

type DerivedKey is { bytes: [Byte; 32] };

implement Drop for DerivedKey {
    fn drop(&mut self) {
        secure_zero(&mut self.bytes[..]);
    }
}
```

### シークレットを決してログに出力しない {#never-log-secrets}

`Secret` 型は `Debug` を実装していません。ログ出力に適した識別子が必要な場合は、`secret.data()` や `secret.as_text()` ではなく**参照**メタデータ（`secret.reference()`）をログに出力してください。

### シークレットをローテーションし、アクセスもローテーションする {#rotate-secrets-rotate-access}

Vault に保存されたシークレットは、それを読み取れるプロセスと同じ程度の安全性しか持ちません。「課金 API は `kv/prod/db/billing-password` のみを読み取れ、それ以外は一切読み取れない」といった最小権限の ACL を運用してください。チームメンバーが離脱した際にはアクセス権を取り消してください。

### シークレットと設定を分離する {#separate-secrets-from-configuration}

シークレットはシークレットストアに置くべきです。**非シークレット**の設定（タイムアウト、フィーチャーフラグ、エンドポイント URL）は、設定ファイル、`verum.toml`、または設定サービスに置きます。両者を混在させると監査が困難になります。

### 開発 / テスト用バックエンド {#dev-test-backends}

`core.security.secrets` には組み込みのインメモリモックストアは同梱されていません。ローカルテストでは、ローカルの Vault 開発サーバー（`vault server -dev`）をクライアントの接続先に指定するか、`AWS_ENDPOINT_URL_SECRETSMANAGER` / `GCP_SECRET_MANAGER_ENDPOINT` を設定するか、あるいは `SecretStore` を実装するテスト定義型を提供してください。

---

## ファイル構成 {#file-layout}

| ファイル | 役割 |
|---|---|
| `core/security/secrets/core_protocol.vr` | `SecretStore` プロトコル、`Secret`、`SecretError` |
| `core/security/secrets/aws.vr` | AWS Secrets Manager クライアント |
| `core/security/secrets/gcp.vr` | GCP Secret Manager クライアント |
| `core/security/secrets/vault.vr` | HashiCorp Vault（KV v2）クライアント |
| `core/security/secrets/mod.vr` | パブリック再エクスポート |

## 関連モジュール {#related-modules}

- [`core.security.spiffe`](/ja/docs/stdlib/security/spiffe) — ワークロードアイデンティティ。多くの場合 Vault の認証方式（射影された SA トークンを介した Kubernetes 認証）として使用されます。
- [`core.security.aead`](/ja/docs/stdlib/security/aead) — ストア外にキャッシュする場合に、短寿命シークレットを静止状態で暗号化するために使用します。

## 参考文献 {#references}

- [HashiCorp Vault — KV v2 API](https://developer.hashicorp.com/vault/api-docs/secret/kv/kv-v2)
- [AWS Secrets Manager API](https://docs.aws.amazon.com/secretsmanager/latest/apireference/)
- [GCP Secret Manager API](https://cloud.google.com/secret-manager/docs/apis)
- [OWASP — Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
