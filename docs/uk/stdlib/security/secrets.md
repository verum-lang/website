---
sidebar_position: 11
title: "secrets — сховища секретів Vault / хмарні сервіси"
description: "Уніфікований протокол SecretStore із бекендами AWS Secrets Manager, GCP Secret Manager і HashiCorp Vault."
status: partial
status_detail: "Рівень 5.5 (інтеграційний клієнт); спільний AwsCredentials міститься в core.security.aws_credentials (Рівень 5). Набори core-tests/security/secrets/{core_protocol, aws, gcp, vault} та core-tests/security/aws_credentials проходять під інтерпретатором для протоколу, регіону, автентифікації, конструкторів конфігурації та відображення помилок, тоді як живі RPC-виклики Vault/AWS/GCP потребують мережевого доступу до ендпоінта."
locale: "uk"
canonicalId: "stdlib/security/secrets"
canonicalSha256: "37174ec209d8673f"
slug: "/uk/docs/stdlib/security/secrets"
---

# `core.security.secrets` — сховища секретів {#core-security-secrets-secret-stores}

**Рівень 5.5 (`integration-client`) — уніфікований протокол `SecretStore` із клієнтами Vault, AWS і GCP на чистому Verum**

:::note{title="HTTPS-транспорт на чистому Verum і конфігурація"}

`VaultClient`, `AwsSecretsClient` і `GcpSecretsClient` реалізовані на чистому
Verum поверх `core.net.http1_client` (`Http1Client`) і TLS 1.3 на чистому Verum
(`core.net.tls`), без зовнішніх бібліотек C та нереалізованих хостових
інтринсиків:

- **`VaultClient`** (`core.security.secrets.vault`) звертається по HTTP/HTTPS
  до налаштованої адреси `VaultConfig.address` із підтримкою автентифікації за
  токеном, AppRole або Kubernetes JWT, операцій KV v2, шифрування/дешифрування
  Transit та продовження оренди.
- **`AwsSecretsClient`** (`core.security.secrets.aws`) підписує запити через
  AWS SigV4 до `https://secretsmanager.<region>.amazonaws.com` (або до
  локального ендпоінта через `AWS_ENDPOINT_URL_SECRETSMANAGER` /
  `AWS_ENDPOINT_URL`).
- **`GcpSecretsClient`** (`core.security.secrets.gcp`) взаємодіє з
  `https://secretmanager.googleapis.com` (або `GCP_SECRET_MANAGER_ENDPOINT`),
  використовуючи bearer-токени OAuth2 з JSON-ключа сервісного облікового запису
  (JWT-підпис RS256 на чистому Verum), Application Default Credentials або
  явний bearer-токен.

Оскільки кожен метод клієнтів виконує асинхронний (`async`) мережевий
ввід-вивід, для їх виклику потрібні активне асинхронне середовище виконання та
мережева доступність налаштованого ендпоінта (або локального тестового
ендпоінта).

:::


## Швидкий старт {#quick-start}

Сконструюйте версійовані дескриптори `SecretReference` та порівняйте значення `SecretVersion` і `SecretError` локально, не звертаючись до віддаленого сховища секретів:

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

## Навіщо потрібен модуль секретів? {#why-a-secrets-module}

Кожен реальний застосунок має секрети: паролі баз даних, токени API,
приватні ключі TLS, секрети клієнтів OAuth, ключі шифрування. Вони мають
обов’язкові, незмінні вимоги:

1. **Не в коді.** Не в Git. Не в образах Docker. Не у `config.toml`, що
   постачається разом із бінарним файлом.
2. **Не у змінних середовища** — вони відкриті для дочірніх процесів, можуть
   з’являтися у `/proc/<pid>/environ` і потрапляти в журнали систем звітування
   про збої.
3. **Із підтримкою ротації.** Скомпрометовані секрети замінюються. Ваш код має
   підхоплювати ротацію без перезапуску.
4. **З аудитом.** Хто, до якого секрету, коли й з якої машини звертався.
5. **Із контролем доступу.** Сервіси отримують лише потрібні їм секрети й
   жодних інших.

Індустрія зійшлася на **зовнішніх сховищах секретів**: Vault, AWS Secrets
Manager, GCP Secret Manager, Kubernetes Secrets (із CSI-драйверами),
1Password Connect тощо. Застосунки отримують секрети під час запуску (або за
вимогою), ніколи не зберігають їх на диску й ніколи не записують у журнали.

## Що надає цей модуль {#what-this-module-provides}

- **Уніфікований протокол `SecretStore`** — `get`, `put`, `delete`, `list` —
  що абстрагує три основні хмарні бекенди.
- **Типізовані помилки** — єдина таксономія `SecretError`; специфічні для
  бекендів помилки (`VaultError`, …) відображаються на спільний тип.
- **Бекенди:** HashiCorp Vault, AWS Secrets Manager, GCP Secret Manager.

Абстракція означає: пишіть свій застосунок проти `SecretStore`, підміняйте
конкретний бекенд у конфігурації. Міжхмарне розгортання стає деталлю
конфігурації, а не зміною коду.

## Основні типи — `core.security.secrets.core_protocol` {#core-types-core-security-secrets-coreprotocol}

### `SecretError` {#secreterror}

`SecretError` реалізує `Display`, `Debug`, `PartialEq` та `Eq`:

```verum
public type SecretError is
    | NotFound { public(in super) name: Text }
    | PermissionDenied(Text)                   // 403 / відмова IAM
    | Unavailable(Text)                         // 5xx / мережа
    | AuthenticationFailed(Text)                // локальна автентифікація відсутня/прострочена
    | Malformed(Text)                           // хибна форма корисного навантаження
    | RateLimited { public(in super) retry_after: Duration }     // бекенд попросив зачекати
    | VersionNotFound { public(in super) name: Text, public(in super) version: SecretVersion }
    | CryptoError(Text)                         // помилка розгортання / розшифрування KMS
    | Backend(Text);                            // загальна помилка конкретного бекенду
```

### `SecretVersion` {#secretversion}

`SecretVersion` реалізує `Display`, `Debug`, `PartialEq`, `Eq` та `Clone`:

```verum
public type SecretVersion is
    | Latest
    | Number(UInt64)           // числова версія Vault KV v2
    | Stage(Text);             // VersionStage в AWS SecretsManager
```

`Latest` — це майже завжди те, що вам потрібно. `Number` / `Stage` призначені
для прив’язки до історичних версій (відтворювані збірки, відкат).

### `SecretReference` {#secretreference}

```verum
public type SecretReference is {
    public(in super) name: Text,                // шлях, специфічний для бекенду
    public(in super) version: SecretVersion,
};

implement SecretReference {
    public fn latest(name: Text) -> SecretReference;
    public fn at(name: Text, version: SecretVersion) -> SecretReference;
    public fn name(&self) -> &Text;
    public fn version(&self) -> &SecretVersion;
}
```

`SecretReference` реалізує `Clone`.

### `Secret` — те, що ви отримуєте у відповідь {#secret-what-you-get-back}

```verum
public type Secret is {
    reference: SecretReference,
    data: List<Byte>,             // корисне навантаження
    metadata: Text,                // непрозорий JSON, специфічний для бекенду
    created_at: Instant,
    expires_at: Instant,           // Instant.from_nanos(Int.MAX), якщо без терміну дії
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

### `SecretStore` — протокол {#secretstore-the-protocol}

```verum
public type SecretStore is protocol {
    async fn get(&self, reference: &SecretReference) -> Result<Secret, SecretError>;
    async fn put(&self, name: &Text, value: &[Byte]) -> Result<SecretVersion, SecretError>;
    async fn delete(&self, name: &Text) -> Result<(), SecretError>;
    async fn list(&self, prefix: &Text) -> Result<List<Text>, SecretError>;
    fn description(&self) -> Text;
};
```

Усі три конкретні клієнти (`VaultClient`, `AwsSecretsClient`,
`GcpSecretsClient`) реалізують `SecretStore`.

---

## Бекенд — HashiCorp Vault {#backend-hashicorp-vault}

`core.security.secrets.vault`. Підтримує сховище KV v2 (найпоширеніший
сценарій використання Vault) із методами автентифікації AppRole, Token та
Kubernetes.

### Конфігурація {#configuration}

```verum
mount core.security.secrets.vault.{VaultConfig, VaultAuth, VaultClient};

public type VaultAuth is
    /// Статичний токен (зі змінної середовища VAULT_TOKEN або заданий явно).
    | Token(Text)
    /// Вхід через AppRole — обмін (role_id, secret_id) на клієнтський токен.
    /// `mount_path` — шлях монтування автентифікації (типово "approle").
    | AppRole { public role_id: Text, public secret_id: Text, public mount_path: Text }
    /// Вхід через Kubernetes SA — обмін JWT пода на клієнтський токен.
    /// `jwt_path` зазвичай має вигляд
    /// `/var/run/secrets/kubernetes.io/serviceaccount/token`.
    /// `mount_path` — шлях монтування автентифікації (типово "kubernetes").
    | Kubernetes { public role: Text, public jwt_path: Text, public mount_path: Text };

public type VaultConfig is {
    address: Text,               // "https://vault.internal:8200"
    namespace: Maybe<Text>,      // заголовок простору імен Vault Enterprise
    auth: VaultAuth,
    kv_mount: Text,              // типово "secret"
    tls_skip_verify: Bool,       // ніколи не true у продакшні
    request_timeout: Duration,   // типово 30s
};

implement VaultConfig {
    public fn new(address: Text, auth: VaultAuth) -> VaultConfig;
    public fn with_namespace(mut self, ns: Text) -> VaultConfig;
    public fn with_kv_mount(mut self, mount_path: Text) -> VaultConfig;
    public fn with_tls_skip_verify(mut self, skip: Bool) -> VaultConfig;
}
```

### Клієнт {#client}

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

// VaultClient реалізує SecretStore (делегуючи через to_secret_error).
implement SecretStore for VaultClient { /* делегує */ }
```

Викликайте `renew_token`, щоб продовжити оренду активного клієнтського токена
через `/v1/auth/token/renew-self`, і `close`, щоб очистити кешований токен та
позначити сесію як закриту.

### Швидкий приклад — отримання пароля до БД {#quick-example-fetch-a-db-password}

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

### Помилки {#errors}

`VaultError` реалізує `Display`, `Debug`, `PartialEq` та `Eq`:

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

Використовуйте `vault.to_secret_error(e: VaultError) -> SecretError`, щоб
уніфікувати помилку до спільної таксономії, коли ваш код є узагальненим щодо
сховища.

---

## Бекенд — AWS Secrets Manager {#backend-aws-secrets-manager}

`core.security.secrets.aws`. Використовує AWS SigV4 поверх `core.net.http`;
облікові дані надходять зі змінних середовища, IMDSv2 (EC2/ECS/Fargate),
IRSA (EKS), явного значення `AwsCredentials` або ланцюжка, що по черзі
перевіряє кілька джерел.

### Конфігурація {#configuration-1}

```verum
mount core.security.secrets.aws.{
    AwsRegion, AwsCredentials, AwsCredentialProvider, AwsSecretsClient,
};

public type AwsRegion is { code: Text };   // наприклад, "us-east-1"

implement AwsRegion {
    public fn new(code: Text) -> AwsRegion;
    public fn code(&self) -> &Text;
    public fn us_east_1() -> AwsRegion;     // зручний конструктор
    public fn eu_west_1() -> AwsRegion;
}

// Поля приватні; виводить `Eq` і `Clone`, а `Debug` виводить `"AwsCredentials([redacted])"`.
// `AwsCredentials` наразі не реалізує занулення через `Drop`.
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
    /// Статичні облікові дані (тести, явна конфігурація).
    | Explicit(AwsCredentials)
    /// AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_SESSION_TOKEN.
    | Environment
    /// IMDSv2 на EC2 — роль інстанса / роль завдання на ECS / Fargate.
    | InstanceMetadata
    /// IRSA — IAM Roles for Service Accounts у EKS Kubernetes.
    | IRSA
    /// Пробувати по черзі; перемагає перше успішне джерело.
    | Chain(List<AwsCredentialProvider>);
```

### Клієнт {#client-1}

```verum
public type AwsSecretsClient is { /* Http1Client, endpoint, region, state */ };

implement AwsSecretsClient {
    public async fn connect(
        region: AwsRegion,
        provider: AwsCredentialProvider,
    ) -> Result<AwsSecretsClient, SecretError>;

    /// Приймає повний `SecretReference`, тож версія є частиною
    /// виклику — безпосередньо відповідає формі протоколу SecretStore.
    public async fn get_secret_value(&self, reference: &SecretReference)
        -> Result<Secret, SecretError>;

    public async fn put_secret_value(&self, name: &Text, value: &[Byte])
        -> Result<SecretVersion, SecretError>;

    public async fn delete_secret(&self, name: &Text, recovery_window: Duration)
        -> Result<(), SecretError>;

    public async fn list_secrets(&self, prefix: &Text) -> Result<List<Text>, SecretError>;

    public async fn close(&self) -> Result<(), SecretError>;
}

// AwsSecretsClient реалізує SecretStore:
implement SecretStore for AwsSecretsClient { /* делегує методам вище */ }
```

### Швидкий приклад {#quick-example}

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

### Примітки {#notes}

- **IMDSv2** є обов’язковим для EC2 — v1 застарілий і не використовує
  сесійного токена. Провайдер `InstanceMetadata` використовує v2.
- **IRSA** — рекомендований спосіб для подів EKS приймати роль IAM через
  проєктовані токени SA.
- `Chain([Environment, InstanceMetadata])` — поширений патерн:
  використовуйте змінні середовища локально, роль інстанса в продакшні —
  той самий код.
- `AwsCredentials` визначено в `core.security.aws_credentials` (Рівень 5,
  спільний із підписуванням S3 SigV4) і реекспортовано модулями
  `core.security.secrets.aws` та `core.security.secrets`.
- Міжакаунтне перемикання ролей (`AssumeRole`) не включено;
  налаштовуйте клієнт з обліковими даними, уже обмеженими цільовим
  акаунтом.

---

## Бекенд — GCP Secret Manager {#backend-gcp-secret-manager}

`core.security.secrets.gcp`. Автентифікація через bearer-токен OAuth2 за
допомогою облікових даних застосунку за замовчуванням (ADC), JSON-файлу
сервісного акаунту або явного bearer-токена.

### Конфігурація {#configuration-2}

```verum
mount core.security.secrets.gcp.{GcpAuth, GcpSecretsClient};

public type GcpAuth is
    /// Шлях до JSON-файлу ключа сервісного акаунту.
    | ServiceAccountJson(Text)
    /// Використовувати ADC — спершу перевіряє змінну середовища GOOGLE_APPLICATION_CREDENTIALS,
    /// а потім переходить до сервера метаданих GCP (169.254.169.254).
    | ApplicationDefault
    /// Сирий токен доступу OAuth2 (тести / локальна імперсонація).
    | Bearer(Text);
```

### Клієнт {#client-2}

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

// GcpSecretsClient реалізує SecretStore.
implement SecretStore for GcpSecretsClient { /* делегує */ }
```

### Швидкий приклад {#quick-example-1}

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

## Узагальнене використання протоколу `SecretStore` {#using-the-secretstore-protocol-generically}

Пишіть свій застосунок проти протоколу; обирайте бекенд у коді зв’язування:

```verum
async fn load_database_password<S: SecretStore>(
    store: &S,
) -> Result<Text, SecretError> {
    let secret = store.get(&SecretReference.latest("db/password")).await?;
    secret.as_text()
}

// У main / коді зв’язування — диспетчеризуйте статично для кожного бекенду:
let db_password = if cfg.prod {
    let store = VaultClient.connect(prod_vault_cfg).await.map_err(to_secret_error)?;
    load_database_password(&store).await?
} else {
    let store = AwsSecretsClient.connect(region, AwsCredentialProvider.Environment).await?;
    load_database_password(&store).await?
};
```

---

## Найкращі практики {#best-practices}

### Отримувати один раз, оновлювати перед завершенням терміну дії {#fetch-once-rotate-on-expiry}

НЕ виконуйте запит на кожне звернення. Кешуйте секрет разом із його
`expires_at`; оновлюйте, коли до закінчення терміну дії кешу лишається
`< 10 minutes`.

```verum
type CachedSecret is {
    value: Secret,
    refresh_at: Instant,         // за 10 хв до expires_at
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

### Занулення похідних буферів при звільненні (drop) {#zeroise-on-drop}

`Secret` зберігає свої поля корисного навантаження приватними (вони доступні лише для читання через `secret.data()`, `secret.as_text()` і `secret.reference()`). Щоразу, коли ваш код копіює секретний матеріал у змінний буфер байтів або структуру ключа, очищуйте зріз за допомогою `core.subtle.zeroize.secure_zero(&mut [Byte])` після завершення роботи:

```verum
mount core.subtle.zeroize.secure_zero;

type DerivedKey is { bytes: [Byte; 32] };

implement Drop for DerivedKey {
    fn drop(&mut self) {
        secure_zero(&mut self.bytes[..]);
    }
}
```

### Ніколи не записуйте секрети в журнали {#never-log-secrets}

Тип `Secret` не реалізує `Debug`. Якщо вам потрібен придатний для журналу
ідентифікатор, записуйте метадані **посилання** (`secret.reference()`),
а не `secret.data()` чи `secret.as_text()`.

### Здійснюйте ротацію секретів, здійснюйте ротацію доступу {#rotate-secrets-rotate-access}

Секрет, збережений у Vault, настільки ж захищений, наскільки захищений процес,
що може його прочитати. Застосовуйте ACL за принципом найменших привілеїв:
«API білінгу може читати `kv/prod/db/billing-password` і більше нічого».
Відкликайте доступ, коли учасник команди йде.

### Відокремлюйте секрети від конфігурації {#separate-secrets-from-configuration}

Місце секретів — у сховищі секретів. **Несекретна** конфігурація
(таймаути, прапорці функцій, URL-адреси кінцевих точок) належить файлу
конфігурації, `verum.toml` або сервісу конфігурацій. Змішування цих двох
речей ускладнює аудит.

### Бекенди для розробки та тестування {#dev-test-backends}

У `core.security.secrets` не постачається вбудована імітація сховища в пам’яті.
Для локального тестування спрямуйте клієнти на локальний dev-сервер Vault
(`vault server -dev`), налаштуйте `AWS_ENDPOINT_URL_SECRETSMANAGER` /
`GCP_SECRET_MANAGER_ENDPOINT` або надайте визначений у тесті тип,
що реалізує `SecretStore`.

---

## Структура файлів {#file-layout}

| Файл | Роль |
|---|---|
| `core/security/secrets/core_protocol.vr` | Протокол `SecretStore`, `Secret`, `SecretError` |
| `core/security/secrets/aws.vr` | Клієнт AWS Secrets Manager |
| `core/security/secrets/gcp.vr` | Клієнт GCP Secret Manager |
| `core/security/secrets/vault.vr` | Клієнт HashiCorp Vault (KV v2) |
| `core/security/secrets/mod.vr` | Публічні реекспорти |

## Пов’язані модулі {#related-modules}

- [`core.security.spiffe`](/uk/docs/stdlib/security/spiffe) — ідентичність
  робочих навантажень; часто метод автентифікації для Vault (автентифікація
  Kubernetes через проєктований токен SA).
- [`core.security.aead`](/uk/docs/stdlib/security/aead) — для шифрування
  короткоживучих секретів у стані спокою, якщо ви кешуєте їх поза сховищем.

## Джерела {#references}

- [HashiCorp Vault — KV v2 API](https://developer.hashicorp.com/vault/api-docs/secret/kv/kv-v2)
- [AWS Secrets Manager API](https://docs.aws.amazon.com/secretsmanager/latest/apireference/)
- [GCP Secret Manager API](https://cloud.google.com/secret-manager/docs/apis)
- [OWASP — Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
