---
sidebar_position: 11
title: "secrets — Vault / クラウドシークレットストア"
description: "AWS Secrets Manager、GCP Secret Manager、HashiCorp Vault バックエンドを備えた統一 SecretStore プロトコル。"
locale: "ja"
canonicalId: "stdlib/security/secrets"
canonicalSha256: "be5f995ab19e3763"
slug: "/ja/docs/stdlib/security/secrets"
---

# `core.security.secrets` — シークレットストア {#core-security-secrets-secret-stores}

:::caution{title="シークレットストアクライアントはこのビルドにバックエンドがありません"}

`VaultClient`、AWS Secrets Manager クライアント、および GCP Secret Manager クライアントは宣言済みサーフェスです。3 つすべての**あらゆる**メソッド本体は、このビルドでは実装されていない単一のランタイム組み込み関数（intrinsic）になっています。`core/security/secrets/vault.vr` が最も明確な例であり、`connect`、`kv_read`、`kv_write`、`kv_delete`、`kv_list`、`transit_encrypt`、`transit_decrypt`、`renew_token`、`close` の 9 つのメソッドと 9 つの `@intrinsic("verum.vault.…")` 呼び出しがあり、9 つのキーすべてが凍結された未実装セットに含まれています。

したがって、呼び出しはネットワーク I/O の前にそのキー名を示すパニックで停止します。これは兄弟モジュールファミリーで測定されたのと同じ形状です。

```
-> Panic: @intrinsic("verum.pq.ml_kem_keygen") is not implemented in
   this build (called from ml_kem_keygen); it has no registry entry,
   so there is no value to return
```

違いが重要であるため正確に述べると、上記のパニックテキストは兄弟モジュールを実行して生成されたものです。Vault、AWS、および GCP の呼び出しは実行ではなく**読み取り**によって確認されました（これらは `async` であり、到達するにはランタイムが必要です）。測定されているのは、それらの本体のすべてが未実装の組み込み関数であるという事実です。

**現在動作するもの：** `VaultConfig`、`VaultAuth`、`SecretReference`、およびローテーション／キャッシュポリシー形状などの設定型や参照型は通常の Verum コードです。配線コードやポリシーコードは今すぐ記述してレビューできます。

この注記は、`verum.vault.*`、`verum.aws.secretsmanager_*`、または `verum.gcp.secretmanager_*` 組み込み関数が実装された時点で事実ではなくなります。

:::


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

```verum
public type SecretError is
    | NotFound { name: Text }
    | PermissionDenied(Text)                   // 403 / IAM 拒否
    | Unavailable(Text)                         // 5xx / ネットワーク
    | AuthenticationFailed(Text)                // ローカル認証の欠如・期限切れ
    | Malformed(Text)                           // 不正なペイロード形状
    | RateLimited { retry_after: Duration }     // バックエンドからのバックオフ指示
    | VersionNotFound { name: Text, version: SecretVersion }
    | CryptoError(Text)                         // KMS アンラップ / 復号失敗
    | Backend(Text);                            // バックエンド固有のその他エラー
```

### `SecretVersion` {#secretversion}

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
    name: Text,                // バックエンド固有のパス
    version: SecretVersion,
};

implement SecretReference {
    pub fn latest(name: Text) -> SecretReference;
    pub fn at(name: Text, version: SecretVersion) -> SecretReference;
}
```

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
    pub fn reference(&self) -> &SecretReference;
    pub fn data(&self) -> &List<Byte>;
    pub fn metadata(&self) -> &Text;
    pub fn created_at(&self) -> Instant;
    pub fn expires_at(&self) -> Instant;
    pub fn as_text(&self) -> Result<Text, SecretError>;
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
    | AppRole { role_id: Text, secret_id: Text, mount_path: Text }
    /// Kubernetes SA ログイン — Pod JWT をクライアントトークンと交換します。
    /// `jwt_path` は通常
    /// `/var/run/secrets/kubernetes.io/serviceaccount/token` です。
    /// `mount_path` は認証マウントです（デフォルト "kubernetes"）。
    | Kubernetes { role: Text, jwt_path: Text, mount_path: Text };

public type VaultConfig is {
    address: Text,               // "https://vault.internal:8200"
    namespace: Maybe<Text>,      // Vault Enterprise 名前空間ヘッダー
    auth: VaultAuth,
    kv_mount: Text,              // デフォルト "secret"
    tls_skip_verify: Bool,       // 本番環境では決して true にしないこと
    request_timeout: Duration,   // デフォルト 30s
};

implement VaultConfig {
    pub fn new(address: Text, auth: VaultAuth) -> VaultConfig;
    pub fn with_namespace(mut self, ns: Text) -> VaultConfig;
    pub fn with_kv_mount(mut self, mount_path: Text) -> VaultConfig;
    pub fn with_tls_skip_verify(mut self, skip: Bool) -> VaultConfig;
}
```

### クライアント {#client}

```verum
public type VaultClient is { handle: UInt64, config: VaultConfig };

implement VaultClient {
    pub async fn connect(config: VaultConfig) -> Result<VaultClient, VaultError>;
    pub async fn kv_read(&self, path: &Text, version: SecretVersion) -> Result<Secret, VaultError>;
    pub async fn kv_write(&self, path: &Text, value: &[Byte]) -> Result<UInt64, VaultError>;
    pub async fn kv_delete(&self, path: &Text) -> Result<(), VaultError>;
    pub async fn kv_list(&self, prefix: &Text) -> Result<List<Text>, VaultError>;
}
```

クライアントはバックグラウンドで更新されるトークンリースを保持します。`connect` が更新処理を開始し、`close`（Drop 時に呼び出される）がリースをクリーンに取り消します。

### クイック例 — DB パスワードの取得 {#quick-example-fetch-a-db-password}

```verum
mount core.security.secrets.vault.{VaultConfig, VaultAuth, VaultClient};
mount core.security.secrets.core_protocol.{SecretReference};

async fn load_db_password() -> Result<Text, Error> {
    let config = VaultConfig.new(
        "https://vault.prod.internal:8200".into(),
        VaultAuth.Kubernetes {
            role: "billing-api".into(),
            jwt_path: "/var/run/secrets/kubernetes.io/serviceaccount/token".into(),
            mount_path: "kubernetes".into(),
        },
    );
    let client = VaultClient.connect(config).await?;

    let secret = client.kv_read(&"db/prod/password".into(), SecretVersion.Latest).await?;
    secret.as_text().map_err(|e| e.into())
}
```

### エラー {#errors}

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
    pub fn new(code: Text) -> AwsRegion;
    pub fn code(&self) -> &Text;
    pub fn us_east_1() -> AwsRegion;     // 利便性メソッド
    pub fn eu_west_1() -> AwsRegion;
}

public type AwsCredentials is {
    access_key_id: Text,
    secret_access_key: Text,   // 機密 — drop 時にゼロ化
    session_token: Maybe<Text>,
};

implement AwsCredentials {
    pub fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials;
    pub fn with_session_token(mut self, t: Text) -> AwsCredentials;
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
public type AwsSecretsClient is { handle: UInt64, region: AwsRegion };

implement AwsSecretsClient {
    pub async fn connect(
        region: AwsRegion,
        provider: AwsCredentialProvider,
    ) -> Result<AwsSecretsClient, SecretError>;

    /// バージョンが呼び出しの一部になるよう完全な `SecretReference` を受け取ります —
    /// SecretStore プロトコル形状と直接一致します。
    pub async fn get_secret_value(&self, reference: &SecretReference)
        -> Result<Secret, SecretError>;

    pub async fn put_secret_value(&self, name: &Text, value: &[Byte])
        -> Result<SecretVersion, SecretError>;

    pub async fn delete_secret(&self, name: &Text, recovery_window: Duration)
        -> Result<(), SecretError>;

    pub async fn list_secrets(&self, prefix: &Text) -> Result<List<Text>, SecretError>;

    pub async fn close(&self) -> Result<(), SecretError>;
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
        &SecretReference.latest("prod/api/oauth".into()),
    ).await
}
```

### 注記 {#notes}

- **IMDSv2** は EC2 で必須です — v1 は非推奨でありセッショントークンを持ちません。`InstanceMetadata` プロバイダーは v2 を使用します。
- **IRSA** は、射影された SA トークンを介して EKS Pod が IAM ロールを引き受けるための推奨方法です。
- `Chain([Environment, InstanceMetadata])` は一般的なパターンです。ローカルでは環境変数、本番環境ではインスタンスロールを、同じコードで使い分けられます。
- `assume_role` を介したクロスアカウントアクセスは将来の拡張予定です。現在は、ターゲットアカウントに既にある認証情報でクライアントを設定してください。

---

## バックエンド — GCP Secret Manager {#backend-gcp-secret-manager}

`core.security.secrets.gcp`。アプリケーションデフォルト認証情報、サービスアカウント JSON ファイル、または明示的なベアラートークンを介した OAuth2 ベアラートークン認証を行います。

### 設定 {#configuration-2}

```verum
mount core.security.secrets.gcp.{GcpAuth, GcpSecretsClient};

public type GcpAuth is
    /// サービスアカウント JSON 鍵ファイルへのパス。
    | ServiceAccountJson(Text)
    /// ADC を使用 — 次の順序で解決します:
    ///   GOOGLE_APPLICATION_CREDENTIALS 環境変数 → メタデータサーバー → gcloud。
    | ApplicationDefault
    /// 生の OAuth2 アクセストークン（テスト / ローカルでの権限借用）。
    | Bearer(Text);
```

### クライアント {#client-2}

```verum
public type GcpSecretsClient is { handle: UInt64, project: Text };

implement GcpSecretsClient {
    pub async fn connect(project: Text, auth: GcpAuth)
        -> Result<GcpSecretsClient, SecretError>;

    pub async fn access_secret_version(&self, reference: &SecretReference)
        -> Result<Secret, SecretError>;

    pub async fn add_secret_version(&self, name: &Text, value: &[Byte])
        -> Result<SecretVersion, SecretError>;

    pub async fn delete_secret(&self, name: &Text) -> Result<(), SecretError>;
    pub async fn list_secrets(&self, prefix: &Text) -> Result<List<Text>, SecretError>;
    pub async fn close(&self) -> Result<(), SecretError>;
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
        "my-project-123".into(),
        GcpAuth.ApplicationDefault,
    ).await?;

    let secret = client.access_secret_version(
        &SecretReference.latest(
            "projects/my-project-123/secrets/stripe-key".into(),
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
) -> Result<Text, Error> {
    let secret = store.get(&SecretReference.latest("db/password".into())).await?;
    secret.as_text().map_err(|e| e.into())
}

// main / 配線コード内:
let store = if cfg.prod {
    VaultClient.connect(prod_vault_cfg).await?
} else {
    AwsSecretsClient.connect(region, AwsCredentialProvider.Environment).await?
};
let db_password = load_database_password(&store).await?;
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
            self.value = store.get(&self.value.reference).await.unwrap();
            self.refresh_at = self.value.expires_at.checked_sub(Duration.mins(10)).unwrap_or(Instant.from_nanos(Int.MAX));
        }
        &self.value
    }
}
```

### Drop 時にゼロ化する {#zeroise-on-drop}

`Secret.data` およびその派生データ内のシークレットは、不要になった時点でメモリから消去する必要があります。

```verum
implement Drop for Secret {
    fn drop(&mut self) {
        // ベストエフォート — util.zeroise が必要 (計画中 P1)
        core.subtle.zeroize.secure_zero(&mut self.data);
    }
}
```

### シークレットを決してログに出力しない {#never-log-secrets}

`Secret` 型は `Debug` を実装していません。ログ出力に適した識別子が必要な場合は、安全なメタデータである**参照**（`secret.reference.name`）をログに出力してください。

### シークレットをローテーションし、アクセスもローテーションする {#rotate-secrets-rotate-access}

Vault に保存されたシークレットは、それを読み取れるプロセスと同じ程度の安全性しか持ちません。「課金 API は `kv/prod/db/billing-password` のみを読み取れ、それ以外は一切読み取れない」といった最小権限の ACL を運用してください。チームメンバーが離脱した際にはアクセス権を取り消してください。

### シークレットと設定を分離する {#separate-secrets-from-configuration}

シークレットはシークレットストアに置くべきです。**非シークレット**の設定（タイムアウト、フィーチャーフラグ、エンドポイント URL）は、設定ファイル、`verum.toml`、または設定サービスに置きます。両者を混在させると監査が困難になります。

### 開発 / テスト用バックエンド {#dev-test-backends}

テスト用のローカルな `InMemorySecretStore` モックは将来の拡張予定です。現在は、ローカルの Vault 開発サーバー（`vault server -dev`）に対してテストを実行するか、`SecretStore` を実装するモックを注入してください。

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
