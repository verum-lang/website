---
sidebar_position: 11
title: "secrets — Vault и облачные хранилища секретов"
description: "Единый протокол SecretStore с бэкендами AWS Secrets Manager, GCP Secret Manager и HashiCorp Vault."
locale: "ru"
canonicalId: "stdlib/security/secrets"
canonicalSha256: "be5f995ab19e3763"
slug: "/ru/docs/stdlib/security/secrets"
---

# `core.security.secrets` — хранилища секретов {#core-security-secrets-secret-stores}

:::caution{title="У клиентов хранилищ секретов нет бэкенда в данной сборке"}

`VaultClient`, клиент AWS Secrets Manager и клиент GCP Secret Manager
представляют собой объявленные интерфейсы: тело **каждого** метода во всех
трёх клиентах — это один интринсик времени выполнения, который в данной
сборке не реализован. `core/security/secrets/vault.vr` — самый наглядный
пример: `connect`, `kv_read`, `kv_write`, `kv_delete`, `kv_list`,
`transit_encrypt`, `transit_decrypt`, `renew_token` и `close` — девять
методов и девять вызовов `@intrinsic("verum.vault.…")`, и все девять ключей
находятся в замороженном наборе нереализованных интринсиков.

Поэтому вызов останавливается до любого сетевого ввода-вывода с паникой,
указывающей имя ключа — та же картина, что зафиксирована в родственных
семействах:

```
-> Panic: @intrinsic("verum.pq.ml_kem_keygen") is not implemented in
   this build (called from ml_kem_keygen); it has no registry entry,
   so there is no value to return
```

Формулируем точно, поскольку разница важна: приведённый выше текст паники
получен при запуске родственного модуля. Вызовы Vault, AWS и GCP были
**изучены по коду**, а не запущены — они являются `async` и требуют среды
выполнения, чтобы до них дойти. Подтверждённый факт состоит в том, что тело
каждого из них является нереализованным интринсиком.

**Что работает уже сейчас:** типы конфигурации и ссылок — `VaultConfig`,
`VaultAuth`, `SecretReference`, а также структуры политик ротации и
кэширования — это обычный код Verum. Код связывания и политик можно писать
и проверять уже сейчас.

Это примечание перестанет быть актуальным, как только будет реализован
интринсик `verum.vault.*`, `verum.aws.secretsmanager_*` или
`verum.gcp.secretmanager_*`.

:::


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

```verum
public type SecretError is
    | NotFound { name: Text }
    | PermissionDenied(Text)                   // 403 / отказ IAM
    | Unavailable(Text)                         // 5xx / сеть
    | AuthenticationFailed(Text)                // локальная аутентификация отсутствует или истекла
    | Malformed(Text)                           // некорректная структура полезной нагрузки
    | RateLimited { retry_after: Duration }     // бэкенд попросил снизить частоту запросов
    | VersionNotFound { name: Text, version: SecretVersion }
    | CryptoError(Text)                         // ошибка расшифровки или снятия обёртки KMS
    | Backend(Text);                            // общая ошибка конкретного бэкенда
```

### `SecretVersion` {#secretversion}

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
    name: Text,                // путь, специфичный для бэкенда
    version: SecretVersion,
};

implement SecretReference {
    pub fn latest(name: Text) -> SecretReference;
    pub fn at(name: Text, version: SecretVersion) -> SecretReference;
}
```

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
    pub fn reference(&self) -> &SecretReference;
    pub fn data(&self) -> &List<Byte>;
    pub fn metadata(&self) -> &Text;
    pub fn created_at(&self) -> Instant;
    pub fn expires_at(&self) -> Instant;
    pub fn as_text(&self) -> Result<Text, SecretError>;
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
    | AppRole { role_id: Text, secret_id: Text, mount_path: Text }
    /// Вход через Kubernetes SA — обмен JWT пода на клиентский токен.
    /// `jwt_path` обычно равен
    /// `/var/run/secrets/kubernetes.io/serviceaccount/token`.
    /// `mount_path` — точка монтирования аутентификации (по умолчанию "kubernetes").
    | Kubernetes { role: Text, jwt_path: Text, mount_path: Text };

public type VaultConfig is {
    address: Text,               // "https://vault.internal:8200"
    namespace: Maybe<Text>,      // заголовок пространства имён Vault Enterprise
    auth: VaultAuth,
    kv_mount: Text,              // по умолчанию "secret"
    tls_skip_verify: Bool,       // никогда не должно быть true в продакшене
    request_timeout: Duration,   // по умолчанию 30s
};

implement VaultConfig {
    pub fn new(address: Text, auth: VaultAuth) -> VaultConfig;
    pub fn with_namespace(mut self, ns: Text) -> VaultConfig;
    pub fn with_kv_mount(mut self, mount_path: Text) -> VaultConfig;
    pub fn with_tls_skip_verify(mut self, skip: Bool) -> VaultConfig;
}
```

### Клиент {#client}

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

Клиент поддерживает аренду токена с фоновым продлением; `connect` запускает
обновитель, `close` (вызываемый при Drop) корректно отзывает аренду.

### Быстрый пример — получение пароля БД {#quick-example-fetch-a-db-password}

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

### Ошибки {#errors}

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
    pub fn new(code: Text) -> AwsRegion;
    pub fn code(&self) -> &Text;
    pub fn us_east_1() -> AwsRegion;     // вспомогательный конструктор
    pub fn eu_west_1() -> AwsRegion;
}

public type AwsCredentials is {
    access_key_id: Text,
    secret_access_key: Text,   // чувствительное поле — затирать при drop
    session_token: Maybe<Text>,
};

implement AwsCredentials {
    pub fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials;
    pub fn with_session_token(mut self, t: Text) -> AwsCredentials;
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
public type AwsSecretsClient is { handle: UInt64, region: AwsRegion };

implement AwsSecretsClient {
    pub async fn connect(
        region: AwsRegion,
        provider: AwsCredentialProvider,
    ) -> Result<AwsSecretsClient, SecretError>;

    /// Принимает полный `SecretReference`, чтобы версия была частью вызова —
    /// напрямую соответствует сигнатуре протокола SecretStore.
    pub async fn get_secret_value(&self, reference: &SecretReference)
        -> Result<Secret, SecretError>;

    pub async fn put_secret_value(&self, name: &Text, value: &[Byte])
        -> Result<SecretVersion, SecretError>;

    pub async fn delete_secret(&self, name: &Text, recovery_window: Duration)
        -> Result<(), SecretError>;

    pub async fn list_secrets(&self, prefix: &Text) -> Result<List<Text>, SecretError>;

    pub async fn close(&self) -> Result<(), SecretError>;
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
        &SecretReference.latest("prod/api/oauth".into()),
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
- Межаккаунтный доступ через `assume_role` — будущее улучшение; на сегодня
  настраивайте клиента с учётными данными, уже принадлежащими целевому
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
    /// Использовать ADC — разрешается в следующем порядке:
    ///   переменная GOOGLE_APPLICATION_CREDENTIALS → сервер метаданных → gcloud.
    | ApplicationDefault
    /// Сырой токен доступа OAuth2 (для тестов или локальной имперсонации).
    | Bearer(Text);
```

### Клиент {#client-2}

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

// GcpSecretsClient реализует SecretStore.
implement SecretStore for GcpSecretsClient { /* делегирует вызовы */ }
```

### Быстрый пример {#quick-example-1}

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

## Обобщённое использование протокола `SecretStore` {#using-the-secretstore-protocol-generically}

Пишите приложение с опорой на протокол, а конкретный бэкенд выбирайте в коде
инициализации:

```verum
async fn load_database_password<S: SecretStore>(
    store: &S,
) -> Result<Text, Error> {
    let secret = store.get(&SecretReference.latest("db/password".into())).await?;
    secret.as_text().map_err(|e| e.into())
}

// В main / коде связывания:
let store = if cfg.prod {
    VaultClient.connect(prod_vault_cfg).await?
} else {
    AwsSecretsClient.connect(region, AwsCredentialProvider.Environment).await?
};
let db_password = load_database_password(&store).await?;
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
            self.value = store.get(&self.value.reference).await.unwrap();
            self.refresh_at = self.value.expires_at.checked_sub(Duration.mins(10)).unwrap_or(Instant.from_nanos(Int.MAX));
        }
        &self.value
    }
}
```

### Затирание при освобождении {#zeroise-on-drop}

Секреты в `Secret.data` и производных структурах должны стираться из памяти,
когда больше не нужны:

```verum
implement Drop for Secret {
    fn drop(&mut self) {
        // По мере возможности — требует util.zeroise (запланировано P1)
        core.subtle.zeroize.secure_zero(&mut self.data);
    }
}
```

### Никогда не логируйте секреты {#never-log-secrets}

Тип `Secret` не реализует `Debug`. Если вам нужен безопасный для журналов
идентификатор, логируйте **ссылку** (`secret.reference.name`) — безопасные
метаданные.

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

Локальная заглушка `InMemorySecretStore` для тестов — планируемое
улучшение. Сегодня тесты либо запускаются против локального dev-сервера
Vault (`vault server -dev`), либо подставляют мок, реализующий `SecretStore`.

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
