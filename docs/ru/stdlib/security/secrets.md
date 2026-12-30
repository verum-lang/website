---
sidebar_position: 11
title: "secrets — Vault и облачные хранилища секретов"
description: "Единый протокол SecretStore с бэкендами AWS Secrets Manager, GCP Secret Manager и HashiCorp Vault."
status: partial
status_detail: "Ring 5.5 (клиент интеграций); общий тип AwsCredentials находится в core.security.aws_credentials (Ring 5). Наборы core-tests/security/secrets/{core_protocol, aws, gcp, vault} и core-tests/security/aws_credentials проходят в интерпретаторе для протокола, региона, аутентификации, построителей конфигурации и отображения ошибок, тогда как живые RPC-вызовы Vault/AWS/GCP требуют сетевого доступа к эндпоинту."
locale: "ru"
canonicalId: "stdlib/security/secrets"
canonicalSha256: "37174ec209d8673f"
slug: "/ru/docs/stdlib/security/secrets"
---

# `core.security.secrets` — хранилища секретов {#core-security-secrets-secret-stores}

**Ring 5.5 (`integration-client`) — Единый протокол `SecretStore` с клиентами Vault, AWS и GCP на чистом Verum**

:::note{title="HTTPS-транспорт на чистом Verum и конфигурация"}

`VaultClient`, `AwsSecretsClient` и `GcpSecretsClient` реализованы на чистом
Verum поверх `core.net.http1_client` (`Http1Client`) и TLS 1.3 на чистом Verum
(`core.net.tls`) — без внешних библиотек C и нереализованных хостовых
интринсиков:

- **`VaultClient`** (`core.security.secrets.vault`) взаимодействует по
  HTTP/HTTPS с адресом из `VaultConfig.address`, поддерживая аутентификацию по
  токену, AppRole и JWT Kubernetes, операции KV v2, шифрование/дешифрование
  Transit и продление аренды.
- **`AwsSecretsClient`** (`core.security.secrets.aws`) подписывает запросы по
  AWS SigV4 к `https://secretsmanager.<region>.amazonaws.com` (или к локальному
  адресу через `AWS_ENDPOINT_URL_SECRETSMANAGER` / `AWS_ENDPOINT_URL`).
- **`GcpSecretsClient`** (`core.security.secrets.gcp`) обращается к
  `https://secretmanager.googleapis.com` (или `GCP_SECRET_MANAGER_ENDPOINT`),
  используя bearer-токены OAuth2 из JSON-ключа сервисного аккаунта (JWT-подпись
  RS256 на чистом Verum), Application Default Credentials или явный bearer-токен.

Поскольку все методы клиентов выполняют асинхронный (`async`) сетевой
ввод-вывод, для их вызова требуются активная асинхронная среда выполнения и
сетевая доступность настроенного эндпоинта (либо локального тестового
эндпоинта).

:::


## Быстрый старт {#quick-start}

Создайте версионированные дескрипторы `SecretReference` и сравните значения `SecretVersion` и `SecretError` локально, без обращения к удалённому хранилищу секретов:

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

## Зачем нужен модуль секретов? {#why-a-secrets-module}

У любого реального приложения есть секреты: пароли баз данных, API-токены,
приватные ключи TLS, клиентские секреты OAuth, ключи шифрования. К ним
предъявляются безусловные требования:

1. **Не в исходном коде.** Не в Git. Не в Docker-образах. Не в `config.toml`,
   поставляемом вместе с бинарным файлом.
2. **Не в переменных окружения** — они видны дочерним процессам, могут
   появляться в `/proc/<pid>/environ` и попадают в журналы отчётов о сбоях.
3. **С возможностью ротации.** Скомпрометированные секреты заменяются. Ваш
   код должен подхватывать ротацию без перезапуска.
4. **С аудитом.** Кто, когда и с какой машины получил доступ к конкретному
   секрету.
5. **С контролем доступа.** Сервисы получают только те секреты, которые им
   необходимы, и никакие другие.

Индустрия пришла к единому решению — **внешним хранилищам секретов**: Vault,
AWS Secrets Manager, GCP Secret Manager, Kubernetes Secrets (с CSI-драйверами),
1Password Connect и др. Приложения запрашивают секреты при запуске (или по
требованию), никогда не хранят их на диске и никогда не записывают в журналы.

## Что предоставляет этот модуль {#what-this-module-provides}

- **Единый протокол `SecretStore`** — `get`, `put`, `delete`, `list` —
  абстрагирующий три основных облачных бэкенда.
- **Типизированные ошибки** — единая таксономия `SecretError`; специфичные для
  бэкенда ошибки (`VaultError` и т. д.) преобразуются в общий тип.
- **Бэкенды:** HashiCorp Vault, AWS Secrets Manager, GCP Secret Manager.

Эта абстракция означает: пишите приложение против `SecretStore`, а
конкретный бэкенд переключайте в конфигурации. Кросс-облачное развёртывание
становится деталью конфигурации, а не изменением кода.

## Базовые типы — `core.security.secrets.core_protocol` {#core-types-core-security-secrets-coreprotocol}

### `SecretError` {#secreterror}

`SecretError` реализует `Display`, `Debug`, `PartialEq` и `Eq`:

```verum
public type SecretError is
    | NotFound { public(in super) name: Text }
    | PermissionDenied(Text)                   // 403 / отказ IAM
    | Unavailable(Text)                         // 5xx / сеть
    | AuthenticationFailed(Text)                // локальная аутентификация отсутствует или истекла
    | Malformed(Text)                           // некорректная структура полезной нагрузки
    | RateLimited { public(in super) retry_after: Duration }     // бэкенд попросил снизить частоту запросов
    | VersionNotFound { public(in super) name: Text, public(in super) version: SecretVersion }
    | CryptoError(Text)                         // ошибка расшифровки или снятия обёртки KMS
    | Backend(Text);                            // общая ошибка конкретного бэкенда
```

### `SecretVersion` {#secretversion}

`SecretVersion` реализует `Display`, `Debug`, `PartialEq`, `Eq` и `Clone`:

```verum
public type SecretVersion is
    | Latest
    | Number(UInt64)           // числовая версия Vault KV v2
    | Stage(Text);             // VersionStage в AWS SecretsManager
```

`Latest` — это почти всегда то, что вам нужно. `Number` / `Stage`
предназначены для фиксации исторических версий (воспроизводимые сборки, откат).

### `SecretReference` {#secretreference}

```verum
public type SecretReference is {
    public(in super) name: Text,                // путь, специфичный для бэкенда
    public(in super) version: SecretVersion,
};

implement SecretReference {
    public fn latest(name: Text) -> SecretReference;
    public fn at(name: Text, version: SecretVersion) -> SecretReference;
    public fn name(&self) -> &Text;
    public fn version(&self) -> &SecretVersion;
}
```

`SecretReference` реализует `Clone`.

### `Secret` — что вы получаете в ответ {#secret-what-you-get-back}

```verum
public type Secret is {
    reference: SecretReference,
    data: List<Byte>,             // полезная нагрузка
    metadata: Text,                // непрозрачный JSON, специфичный для бэкенда
    created_at: Instant,
    expires_at: Instant,           // Instant.from_nanos(Int.MAX), если срок действия не ограничен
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

Все три конкретных клиента (`VaultClient`, `AwsSecretsClient`,
`GcpSecretsClient`) реализуют `SecretStore`.

---

## Бэкенд — HashiCorp Vault {#backend-hashicorp-vault}

`core.security.secrets.vault`. Поддерживает хранилище KV v2 (наиболее
распространённый сценарий использования Vault) с методами аутентификации
AppRole, Token и Kubernetes.

### Конфигурация {#configuration}

```verum
mount core.security.secrets.vault.{VaultConfig, VaultAuth, VaultClient};

public type VaultAuth is
    /// Статический токен (из переменной окружения VAULT_TOKEN или заданный явно).
    | Token(Text)
    /// Вход через AppRole — обмен пары (role_id, secret_id) на клиентский токен.
    /// `mount_path` — точка монтирования аутентификации (по умолчанию "approle").
    | AppRole { public role_id: Text, public secret_id: Text, public mount_path: Text }
    /// Вход через Kubernetes SA — обмен JWT пода на клиентский токен.
    /// `jwt_path` обычно равен
    /// `/var/run/secrets/kubernetes.io/serviceaccount/token`.
    /// `mount_path` — точка монтирования аутентификации (по умолчанию "kubernetes").
    | Kubernetes { public role: Text, public jwt_path: Text, public mount_path: Text };

public type VaultConfig is {
    address: Text,               // "https://vault.internal:8200"
    namespace: Maybe<Text>,      // заголовок пространства имён Vault Enterprise
    auth: VaultAuth,
    kv_mount: Text,              // по умолчанию "secret"
    tls_skip_verify: Bool,       // никогда не должно быть true в продакшене
    request_timeout: Duration,   // по умолчанию 30s
};

implement VaultConfig {
    public fn new(address: Text, auth: VaultAuth) -> VaultConfig;
    public fn with_namespace(mut self, ns: Text) -> VaultConfig;
    public fn with_kv_mount(mut self, mount_path: Text) -> VaultConfig;
    public fn with_tls_skip_verify(mut self, skip: Bool) -> VaultConfig;
}
```

### Клиент {#client}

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

// VaultClient реализует SecretStore (делегируя через to_secret_error).
implement SecretStore for VaultClient { /* делегирует вызовы */ }
```

Вызывайте `renew_token`, чтобы продлить аренду активного клиентского токена
через `/v1/auth/token/renew-self`, и `close`, чтобы очистить кэшированный токен
и закрыть сессию.

### Быстрый пример — получение пароля БД {#quick-example-fetch-a-db-password}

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

### Ошибки {#errors}

`VaultError` реализует `Display`, `Debug`, `PartialEq` и `Eq`:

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

Используйте `vault.to_secret_error(e: VaultError) -> SecretError` для
приведения к общей таксономии, когда ваш код обобщён по хранилищу.

---

## Бэкенд — AWS Secrets Manager {#backend-aws-secrets-manager}

`core.security.secrets.aws`. Использует AWS SigV4 поверх `core.net.http`;
учётные данные берутся из окружения, IMDSv2 (EC2/ECS/Fargate), IRSA (EKS),
явного значения `AwsCredentials` или цепочки, пробующей несколько источников
по порядку.

### Конфигурация {#configuration-1}

```verum
mount core.security.secrets.aws.{
    AwsRegion, AwsCredentials, AwsCredentialProvider, AwsSecretsClient,
};

public type AwsRegion is { code: Text };   // например "us-east-1"

implement AwsRegion {
    public fn new(code: Text) -> AwsRegion;
    public fn code(&self) -> &Text;
    public fn us_east_1() -> AwsRegion;     // вспомогательный конструктор
    public fn eu_west_1() -> AwsRegion;
}

// Поля приватные; реализует `Eq` и `Clone` (derive), а `Debug` выводит `"AwsCredentials([redacted])"`.
// `AwsCredentials` в настоящее время не реализует затирание в `Drop`.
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
    /// Статические учётные данные (тесты, явная конфигурация).
    | Explicit(AwsCredentials)
    /// AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_SESSION_TOKEN.
    | Environment
    /// IMDSv2 на EC2 — роль инстанса / роль задачи на ECS / Fargate.
    | InstanceMetadata
    /// IRSA — роли IAM в Kubernetes EKS для сервисных аккаунтов.
    | IRSA
    /// Пробовать по порядку; побеждает первый успешный источник.
    | Chain(List<AwsCredentialProvider>);
```

### Клиент {#client-1}

```verum
public type AwsSecretsClient is { /* Http1Client, endpoint, region, state */ };

implement AwsSecretsClient {
    public async fn connect(
        region: AwsRegion,
        provider: AwsCredentialProvider,
    ) -> Result<AwsSecretsClient, SecretError>;

    /// Принимает полный `SecretReference`, чтобы версия была частью вызова —
    /// напрямую соответствует сигнатуре протокола SecretStore.
    public async fn get_secret_value(&self, reference: &SecretReference)
        -> Result<Secret, SecretError>;

    public async fn put_secret_value(&self, name: &Text, value: &[Byte])
        -> Result<SecretVersion, SecretError>;

    public async fn delete_secret(&self, name: &Text, recovery_window: Duration)
        -> Result<(), SecretError>;

    public async fn list_secrets(&self, prefix: &Text) -> Result<List<Text>, SecretError>;

    public async fn close(&self) -> Result<(), SecretError>;
}

// AwsSecretsClient реализует SecretStore:
implement SecretStore for AwsSecretsClient { /* делегирует методам выше */ }
```

### Быстрый пример {#quick-example}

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

### Примечания {#notes}

- **IMDSv2** обязателен для EC2 — версия v1 устарела и не использует
  сессионные токены. Провайдер `InstanceMetadata` использует v2.
- **IRSA** — рекомендуемый способ для подов EKS получать роль IAM через
  проецируемые токены сервисного аккаунта.
- `Chain([Environment, InstanceMetadata])` — распространённый шаблон:
  локально используются переменные окружения, в продакшене — роль инстанса,
  при одном и том же коде.
- `AwsCredentials` определён в `core.security.aws_credentials` (Ring 5,
  используется совместно с подписыванием S3 SigV4) и реэкспортируется модулями
  `core.security.secrets.aws` и `core.security.secrets`.
- Переключение ролей между аккаунтами (`AssumeRole`) не включено;
  настраивайте клиента с учётными данными, уже привязанными к целевому
  аккаунту.

---

## Бэкенд — GCP Secret Manager {#backend-gcp-secret-manager}

`core.security.secrets.gcp`. Аутентификация с помощью bearer-токена OAuth2
через учётные данные приложения по умолчанию (ADC), JSON-файл сервисного
аккаунта или явный bearer-токен.

### Конфигурация {#configuration-2}

```verum
mount core.security.secrets.gcp.{GcpAuth, GcpSecretsClient};

public type GcpAuth is
    /// Путь к JSON-файлу ключа сервисного аккаунта.
    | ServiceAccountJson(Text)
    /// Использовать ADC — сначала проверяет переменную окружения GOOGLE_APPLICATION_CREDENTIALS,
    /// затем переходит к серверу метаданных GCP (169.254.169.254).
    | ApplicationDefault
    /// Сырой токен доступа OAuth2 (для тестов или локальной имперсонации).
    | Bearer(Text);
```

### Клиент {#client-2}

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

// GcpSecretsClient реализует SecretStore.
implement SecretStore for GcpSecretsClient { /* делегирует вызовы */ }
```

### Быстрый пример {#quick-example-1}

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

## Обобщённое использование протокола `SecretStore` {#using-the-secretstore-protocol-generically}

Пишите приложение с опорой на протокол, а конкретный бэкенд выбирайте в коде
инициализации:

```verum
async fn load_database_password<S: SecretStore>(
    store: &S,
) -> Result<Text, SecretError> {
    let secret = store.get(&SecretReference.latest("db/password")).await?;
    secret.as_text()
}

// В main / коде связывания — статическая диспетчеризация по бэкенду:
let db_password = if cfg.prod {
    let store = VaultClient.connect(prod_vault_cfg).await.map_err(to_secret_error)?;
    load_database_password(&store).await?
} else {
    let store = AwsSecretsClient.connect(region, AwsCredentialProvider.Environment).await?;
    load_database_password(&store).await?
};
```

---

## Лучшие практики {#best-practices}

### Запрашивайте один раз, обновляйте при истечении срока {#fetch-once-rotate-on-expiry}

НЕ запрашивайте секрет при каждом запросе. Кэшируйте секрет с учётом его
`expires_at`; обновляйте его повторно, когда до истечения остаётся
`< 10 минут`.

```verum
type CachedSecret is {
    value: Secret,
    refresh_at: Instant,         // за 10 минут до expires_at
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

### Затирание производных буферов при освобождении {#zeroise-on-drop}

`Secret` хранит свои поля с данными приватными (доступными только для чтения через `secret.data()`, `secret.as_text()` и `secret.reference()`). Всякий раз, когда ваш код копирует секретные данные в изменяемый буфер байтов или структуру ключа, очищайте срез с помощью `core.subtle.zeroize.secure_zero(&mut [Byte])` по завершении работы:

```verum
mount core.subtle.zeroize.secure_zero;

type DerivedKey is { bytes: [Byte; 32] };

implement Drop for DerivedKey {
    fn drop(&mut self) {
        secure_zero(&mut self.bytes[..]);
    }
}
```

### Никогда не логируйте секреты {#never-log-secrets}

Тип `Secret` не реализует `Debug`. Если вам нужен безопасный для журналов
идентификатор, логируйте метаданные **ссылки** (`secret.reference()`),
а не `secret.data()` или `secret.as_text()`.

### Ротируйте секреты, ротируйте доступ {#rotate-secrets-rotate-access}

Секрет, хранящийся в Vault, защищён лишь настолько, насколько защищён
процесс, способный его прочитать. Применяйте списки контроля доступа (ACL) с
минимальными привилегиями: «billing API может читать
`kv/prod/db/billing-password` и ничего больше». Отзывайте доступ при уходе
участника команды.

### Отделяйте секреты от конфигурации {#separate-secrets-from-configuration}

Место секретов — в хранилище секретов. **Несекретная** конфигурация
(таймауты, флаги функций, URL конечных точек) должна находиться в файле
конфигурации, `verum.toml` или сервисе конфигураций. Смешение двух
категорий усложняет аудит.

### Бэкенды для разработки и тестирования {#dev-test-backends}

В `core.security.secrets` не входит встроенный in-memory мок хранилища.
Для локального тестирования направляйте клиентов на локальный dev-сервер
Vault (`vault server -dev`), задавайте `AWS_ENDPOINT_URL_SECRETSMANAGER` /
`GCP_SECRET_MANAGER_ENDPOINT` или передавайте определённый в тестах тип,
реализующий `SecretStore`.

---

## Структура файлов {#file-layout}

| Файл | Назначение |
|---|---|
| `core/security/secrets/core_protocol.vr` | Протокол `SecretStore`, `Secret`, `SecretError` |
| `core/security/secrets/aws.vr` | Клиент AWS Secrets Manager |
| `core/security/secrets/gcp.vr` | Клиент GCP Secret Manager |
| `core/security/secrets/vault.vr` | Клиент HashiCorp Vault (KV v2) |
| `core/security/secrets/mod.vr` | Публичный реэкспорт |

## Связанные модули {#related-modules}

- [`core.security.spiffe`](/ru/docs/stdlib/security/spiffe) — идентификация
  рабочих нагрузок; часто используется как метод аутентификации для Vault
  (Kubernetes-аутентификация через проецируемый токен SA).
- [`core.security.aead`](/ru/docs/stdlib/security/aead) — для шифрования
  короткоживущих секретов при хранении, если вы кэшируете их вне хранилища.

## Литература {#references}

- [HashiCorp Vault — KV v2 API](https://developer.hashicorp.com/vault/api-docs/secret/kv/kv-v2)
- [AWS Secrets Manager API](https://docs.aws.amazon.com/secretsmanager/latest/apireference/)
- [GCP Secret Manager API](https://cloud.google.com/secret-manager/docs/apis)
- [OWASP — Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
