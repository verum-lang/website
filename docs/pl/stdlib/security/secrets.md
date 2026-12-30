---
sidebar_position: 11
title: "secrets — Vault / chmurowe magazyny sekretów"
description: "Jednolity protokół SecretStore z backendami AWS Secrets Manager, GCP Secret Manager oraz HashiCorp Vault."
status: partial
status_detail: "Pierścień 5.5 (integration-client); współdzielony typ AwsCredentials znajduje się w core.security.aws_credentials (Pierścień 5). core-tests/security/secrets/{core_protocol, aws, gcp, vault} oraz core-tests/security/aws_credentials przechodzą w interpreterze w zakresie protokołu, regionu, uwierzytelniania, konstruktorów konfiguracji i mapowania błędów, natomiast wywołania RPC na żywo dla Vault/AWS/GCP wymagają dostępu sieciowego do punktu końcowego."
locale: "pl"
canonicalId: "stdlib/security/secrets"
canonicalSha256: "37174ec209d8673f"
slug: "/pl/docs/stdlib/security/secrets"
---

# `core.security.secrets` — magazyny sekretów {#core-security-secrets-secret-stores}

**Pierścień 5.5 (`integration-client`) — Jednolity protokół `SecretStore` z klientami Vault, AWS i GCP w czystym Verum**

:::note{title="Transport HTTPS i konfiguracja w czystym języku Verum"}

`VaultClient`, `AwsSecretsClient` oraz `GcpSecretsClient` są zaimplementowane w
czystym języku Verum na bazie `core.net.http1_client` (`Http1Client`) oraz czysto-Verumowego
TLS 1.3 (`core.net.tls`), bez zewnętrznych bibliotek C ani niezaimplementowanych
intrynseków hosta:

- **`VaultClient`** (`core.security.secrets.vault`) komunikuje się przez HTTP/HTTPS ze
  skonfigurowanym adresem `VaultConfig.address` z uwierzytelnianiem Token, AppRole lub Kubernetes JWT,
  operacjami KV v2, szyfrowaniem/deszyfrowaniem Transit oraz odnawianiem dzierżawy.
- **`AwsSecretsClient`** (`core.security.secrets.aws`) podpisuje żądania za pomocą AWS
  SigV4 wobec `https://secretsmanager.<region>.amazonaws.com` (lub
  `AWS_ENDPOINT_URL_SECRETSMANAGER` / `AWS_ENDPOINT_URL` dla lokalnych punktów końcowych).
- **`GcpSecretsClient`** (`core.security.secrets.gcp`) komunikuje się z
  `https://secretmanager.googleapis.com` (lub `GCP_SECRET_MANAGER_ENDPOINT`),
  używając tokenów okaziciela OAuth2 z pliku JSON klucza konta usługi (asercja JWT RS256
  w czystym Verum), poświadczeń Application Default Credentials lub jawnego tokenu okaziciela.

Ponieważ każda metoda klienta wykonuje asynchroniczne operacje sieciowe we/wy (`async`), ich wywołanie wymaga
aktywnego środowiska uruchomieniowego async oraz dostępu sieciowego do skonfigurowanego punktu końcowego (lub
lokalnego punktu testowego).

:::


## Szybki start {#quick-start}

Skonstruuj wersjonowane uchwyty `SecretReference` oraz porównaj wartości `SecretVersion` i `SecretError` lokalnie, bez łączenia się ze zdalnym magazynem sekretów:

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

## Dlaczego moduł sekretów? {#why-a-secrets-module}

Każda prawdziwa aplikacja ma sekrety: hasła do baz danych, tokeny API,
klucze prywatne TLS, sekrety klientów OAuth, klucze szyfrowania.
Wiążą się one z bezwarunkowymi wymaganiami:

1. **Nie w kodzie źródłowym.** Nie w Gicie. Nie w obrazach Dockera. Nie w
   pliku `config.toml` dostarczanym razem z binarką.
2. **Nie w zmiennych środowiskowych** — są one widoczne dla procesów
   potomnych, mogą pojawiać się w `/proc/<pid>/environ` i trafiają do logów
   narzędzi raportowania awarii.
3. **Możliwość rotacji.** Skompromitowane sekrety są zastępowane. Twój kod musi
   pobrać zrotowany sekret bez restartu.
4. **Audytowalność.** Kto uzyskał dostęp do jakiego sekretu, kiedy i z której maszyny.
5. **Kontrola dostępu.** Usługi otrzymują wyłącznie te sekrety, których potrzebują, i żadnych
   innych.

Branża zbiegła się wokół **zewnętrznych magazynów sekretów**: Vault, AWS
Secrets Manager, GCP Secret Manager, Kubernetes Secrets (ze sterownikami CSI),
1Password Connect, …. Aplikacje pobierają sekrety przy
uruchomieniu (lub na żądanie), nigdy nie przechowują ich w spoczynku i nigdy ich nie logują.

## Co zapewnia ten moduł {#what-this-module-provides}

- **Jednolity protokół `SecretStore`** — `get`, `put`, `delete`,
  `list` — abstrahujący nad trzema głównymi backendami chmurowymi.
- **Typowane błędy** — jednolita taksonomia `SecretError`; błędy specyficzne
  dla backendu (`VaultError`, …) mapują się na wspólny typ.
- **Backendy:** HashiCorp Vault, AWS Secrets Manager, GCP Secret
  Manager.

Ta abstrakcja oznacza, że piszesz aplikację względem protokołu `SecretStore`,
a konkretny backend podmieniasz w konfiguracji. Wdrożenie wielochmurowe staje się
szczegółem konfiguracyjnym, a nie zmianą kodu.

## Typy podstawowe — `core.security.secrets.core_protocol` {#core-types-core-security-secrets-coreprotocol}

### `SecretError` {#secreterror}

`SecretError` implementuje `Display`, `Debug`, `PartialEq` oraz `Eq`:

```verum
public type SecretError is
    | NotFound { public(in super) name: Text }
    | PermissionDenied(Text)                   // 403 / odmowa IAM
    | Unavailable(Text)                         // 5xx / sieć
    | AuthenticationFailed(Text)                // lokalne uwierzytelnianie brakujące/wygasłe
    | Malformed(Text)                           // niepoprawny kształt ładunku
    | RateLimited { public(in super) retry_after: Duration }     // backend nakazał odczekanie
    | VersionNotFound { public(in super) name: Text, public(in super) version: SecretVersion }
    | CryptoError(Text)                         // niepowodzenie odpakowania / deszyfrowania KMS
    | Backend(Text);                            // zbiorczy błąd specyficzny dla backendu
```

### `SecretVersion` {#secretversion}

`SecretVersion` implementuje `Display`, `Debug`, `PartialEq`, `Eq` oraz `Clone`:

```verum
public type SecretVersion is
    | Latest
    | Number(UInt64)           // numeryczna wersja Vault KV v2
    | Stage(Text);             // AWS SecretsManager VersionStage
```

`Latest` jest niemal zawsze tym, czego potrzebujesz. `Number` / `Stage` służą do
przypinania wersji historycznych (powtarzalne kompilacje, wycofywanie zmian).

### `SecretReference` {#secretreference}

```verum
public type SecretReference is {
    public(in super) name: Text,                // ścieżka specyficzna dla backendu
    public(in super) version: SecretVersion,
};

implement SecretReference {
    public fn latest(name: Text) -> SecretReference;
    public fn at(name: Text, version: SecretVersion) -> SecretReference;
    public fn name(&self) -> &Text;
    public fn version(&self) -> &SecretVersion;
}
```

`SecretReference` implementuje `Clone`.

### `Secret` — to, co otrzymujesz z powrotem {#secret-what-you-get-back}

```verum
public type Secret is {
    reference: SecretReference,
    data: List<Byte>,             // ładunek
    metadata: Text,                // nieprzezroczysty JSON specyficzny dla backendu
    created_at: Instant,
    expires_at: Instant,           // Instant.from_nanos(Int.MAX), jeśli nie wygasa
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

### `SecretStore` — protokół {#secretstore-the-protocol}

```verum
public type SecretStore is protocol {
    async fn get(&self, reference: &SecretReference) -> Result<Secret, SecretError>;
    async fn put(&self, name: &Text, value: &[Byte]) -> Result<SecretVersion, SecretError>;
    async fn delete(&self, name: &Text) -> Result<(), SecretError>;
    async fn list(&self, prefix: &Text) -> Result<List<Text>, SecretError>;
    fn description(&self) -> Text;
};
```

Wszystkie trzy konkretne klienty (`VaultClient`, `AwsSecretsClient`,
`GcpSecretsClient`) implementują protokół `SecretStore`.

---

## Backend — HashiCorp Vault {#backend-hashicorp-vault}

`core.security.secrets.vault`. Obsługuje magazyn KV v2 (najczęstszy
przypadek użycia Vaulta) z metodami uwierzytelniania AppRole, Token oraz Kubernetes.

### Konfiguracja {#configuration}

```verum
mount core.security.secrets.vault.{VaultConfig, VaultAuth, VaultClient};

public type VaultAuth is
    /// Statyczny token (ze zmiennej środowiskowej VAULT_TOKEN lub jawny).
    | Token(Text)
    /// Logowanie AppRole — wymiana (role_id, secret_id) na token klienta.
    /// `mount_path` to ścieżka montowania uwierzytelniania (domyślnie "approle").
    | AppRole { public role_id: Text, public secret_id: Text, public mount_path: Text }
    /// Logowanie Kubernetes SA — wymiana tokenu JWT poda na token klienta.
    /// `jwt_path` to zazwyczaj
    /// `/var/run/secrets/kubernetes.io/serviceaccount/token`.
    /// `mount_path` to ścieżka montowania uwierzytelniania (domyślnie "kubernetes").
    | Kubernetes { public role: Text, public jwt_path: Text, public mount_path: Text };

public type VaultConfig is {
    address: Text,               // "https://vault.internal:8200"
    namespace: Maybe<Text>,      // nagłówek przestrzeni nazw Vault Enterprise
    auth: VaultAuth,
    kv_mount: Text,              // domyślnie "secret"
    tls_skip_verify: Bool,       // nigdy true na produkcji
    request_timeout: Duration,   // domyślnie 30s
};

implement VaultConfig {
    public fn new(address: Text, auth: VaultAuth) -> VaultConfig;
    public fn with_namespace(mut self, ns: Text) -> VaultConfig;
    public fn with_kv_mount(mut self, mount_path: Text) -> VaultConfig;
    public fn with_tls_skip_verify(mut self, skip: Bool) -> VaultConfig;
}
```

### Klient {#client}

```verum
public type VaultClient is { /* Http1Client, stan sesji, konfiguracja */ };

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

// VaultClient implementuje SecretStore (delegując przez to_secret_error).
implement SecretStore for VaultClient { /* deleguje */ }
```

Wywołaj `renew_token`, aby przedłużyć aktywną dzierżawę tokenu klienta wobec
`/v1/auth/token/renew-self`, oraz `close`, aby wyczyścić buforowany token i oznaczyć
sesję jako zamkniętą.

### Szybki przykład — pobranie hasła do bazy danych {#quick-example-fetch-a-db-password}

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

### Błędy {#errors}

`VaultError` implementuje `Display`, `Debug`, `PartialEq` oraz `Eq`:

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

Użyj `vault.to_secret_error(e: VaultError) -> SecretError`, aby ujednolicić
błędy do wspólnej taksonomii, gdy twój kod jest generyczny względem magazynu.

---

## Backend — AWS Secrets Manager {#backend-aws-secrets-manager}

`core.security.secrets.aws`. Wykorzystuje AWS SigV4 nad `core.net.http`;
poświadczenia pochodzą ze zmiennych środowiskowych, IMDSv2 (EC2/ECS/Fargate), IRSA
(EKS), jawnej wartości `AwsCredentials` lub łańcucha sprawdzającego kolejne
źródła w ustalonej kolejności.

### Konfiguracja {#configuration-1}

```verum
mount core.security.secrets.aws.{
    AwsRegion, AwsCredentials, AwsCredentialProvider, AwsSecretsClient,
};

public type AwsRegion is { code: Text };   // np. "us-east-1"

implement AwsRegion {
    public fn new(code: Text) -> AwsRegion;
    public fn code(&self) -> &Text;
    public fn us_east_1() -> AwsRegion;     // pomocnicze
    public fn eu_west_1() -> AwsRegion;
}

// Pola są prywatne; wyprowadza `Eq` i `Clone`, a `Debug` wypisuje `"AwsCredentials([redacted])"`.
// `AwsCredentials` nie implementuje obecnie zerowania w `Drop`.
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
    /// Statyczne poświadczenia (testy, jawna konfiguracja).
    | Explicit(AwsCredentials)
    /// AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_SESSION_TOKEN.
    | Environment
    /// IMDSv2 na EC2 — rola instancji / rola zadania w ECS / Fargate.
    | InstanceMetadata
    /// IRSA — role IAM Kubernetes w EKS dla kont usług (Service Accounts).
    | IRSA
    /// Próbuj po kolei; wygrywa pierwsze, które się powiedzie.
    | Chain(List<AwsCredentialProvider>);
```

### Klient {#client-1}

```verum
public type AwsSecretsClient is { /* Http1Client, punkt końcowy, region, stan */ };

implement AwsSecretsClient {
    public async fn connect(
        region: AwsRegion,
        provider: AwsCredentialProvider,
    ) -> Result<AwsSecretsClient, SecretError>;

    /// Przyjmuje pełne `SecretReference`, dzięki czemu wersja jest częścią
    /// wywołania — odpowiada bezpośrednio kształtowi protokołu SecretStore.
    public async fn get_secret_value(&self, reference: &SecretReference)
        -> Result<Secret, SecretError>;

    public async fn put_secret_value(&self, name: &Text, value: &[Byte])
        -> Result<SecretVersion, SecretError>;

    public async fn delete_secret(&self, name: &Text, recovery_window: Duration)
        -> Result<(), SecretError>;

    public async fn list_secrets(&self, prefix: &Text) -> Result<List<Text>, SecretError>;

    public async fn close(&self) -> Result<(), SecretError>;
}

// AwsSecretsClient implementuje SecretStore:
implement SecretStore for AwsSecretsClient { /* deleguje do powyższych metod */ }
```

### Szybki przykład {#quick-example}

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

### Uwagi {#notes}

- **IMDSv2** jest obowiązkowe dla EC2 — wersja v1 jest wycofana i
  pozbawiona tokenu sesji. Dostawca `InstanceMetadata` używa v2.
- **IRSA** to zalecany sposób przyjmowania roli IAM przez pody EKS
  za pomocą projektowanych tokenów SA.
- `Chain([Environment, InstanceMetadata])` to popularny wzorzec —
  używaj zmiennych środowiskowych lokalnie, roli instancji na produkcji, ten sam kod.
- `AwsCredentials` jest zdefiniowany w `core.security.aws_credentials` (Pierścień 5,
  współdzielony z podpisywaniem S3 SigV4) i re-eksportowany przez
  `core.security.secrets.aws` oraz `core.security.secrets`.
- Przejęcie roli między kontami (`AssumeRole`) nie jest uwzględnione;
  konfiguruj klienta za pomocą poświadczeń ograniczonych już do konta
  docelowego.

---

## Backend — GCP Secret Manager {#backend-gcp-secret-manager}

`core.security.secrets.gcp`. Uwierzytelnianie tokenem okaziciela OAuth2 poprzez
Application Default Credentials (ADC), plik JSON konta usługi lub
jawny token okaziciela.

### Konfiguracja {#configuration-2}

```verum
mount core.security.secrets.gcp.{GcpAuth, GcpSecretsClient};

public type GcpAuth is
    /// Ścieżka do pliku JSON z kluczem konta usługi.
    | ServiceAccountJson(Text)
    /// Użyj ADC — najpierw sprawdza zmienną GOOGLE_APPLICATION_CREDENTIALS,
    /// a następnie korzysta z serwera metadanych GCP (169.254.169.254).
    | ApplicationDefault
    /// Surowy token dostępu OAuth2 (testy / lokalne podszywanie się).
    | Bearer(Text);
```

### Klient {#client-2}

```verum
public type GcpSecretsClient is { /* Http1Client, base_url, projekt, stan */ };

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

// GcpSecretsClient implementuje SecretStore.
implement SecretStore for GcpSecretsClient { /* deleguje */ }
```

### Szybki przykład {#quick-example-1}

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

## Generyczne używanie protokołu `SecretStore` {#using-the-secretstore-protocol-generically}

Pisz aplikację względem protokołu; konkretny backend wybieraj w
kodzie łączącym (wiring):

```verum
async fn load_database_password<S: SecretStore>(
    store: &S,
) -> Result<Text, SecretError> {
    let secret = store.get(&SecretReference.latest("db/password")).await?;
    secret.as_text()
}

// W main / kodzie łączącym — rozsyłaj statycznie dla każdego backendu:
let db_password = if cfg.prod {
    let store = VaultClient.connect(prod_vault_cfg).await.map_err(to_secret_error)?;
    load_database_password(&store).await?
} else {
    let store = AwsSecretsClient.connect(region, AwsCredentialProvider.Environment).await?;
    load_database_password(&store).await?
};
```

---

## Najlepsze praktyki {#best-practices}

### Pobieraj raz, rotuj przed wygaśnięciem {#fetch-once-rotate-on-expiry}

NIE pobieraj przy każdym żądaniu. Buforuj sekret wraz z jego
`expires_at`; pobierz ponownie, gdy buforowi pozostanie `< 10 minut` do wygaśnięcia.

```verum
type CachedSecret is {
    value: Secret,
    refresh_at: Instant,         // 10 min przed expires_at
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

### Zerowanie pochodnych buforów przy zwalnianiu (drop) {#zeroise-on-drop}

`Secret` utrzymuje swoje pola ładunku jako prywatne (udostępniane tylko do odczytu przez `secret.data()`, `secret.as_text()` oraz `secret.reference()`). Ilekroć Twój kod kopiuje materiał sekretny do mutowalnego bufora bajtów lub struktury klucza, wymaż wycinek za pomocą `core.subtle.zeroize.secure_zero(&mut [Byte])` po zakończeniu pracy:

```verum
mount core.subtle.zeroize.secure_zero;

type DerivedKey is { bytes: [Byte; 32] };

implement Drop for DerivedKey {
    fn drop(&mut self) {
        secure_zero(&mut self.bytes[..]);
    }
}
```

### Nigdy nie loguj sekretów {#never-log-secrets}

Typ `Secret` nie implementuje `Debug`. Jeśli potrzebujesz
identyfikatora bezpiecznego dla logów, loguj metadane **referencji** (`secret.reference()`)
zamiast `secret.data()` lub `secret.as_text()`.

### Rotuj sekrety, rotuj dostęp {#rotate-secrets-rotate-access}

Sekret przechowywany w Vault jest tylko tak bezpieczny, jak proces mogący go
odczytać. Stosuj listy ACL zgodne z zasadą najmniejszych uprawnień: „billing API może czytać
`kv/prod/db/billing-password` i nic poza tym". Odbieraj dostęp, gdy członek
zespołu odchodzi.

### Oddzielaj sekrety od konfiguracji {#separate-secrets-from-configuration}

Sekrety należą do magazynu sekretów. **Nietajna** konfiguracja
(limity czasu, flagi funkcji, adresy URL punktów końcowych) należą do pliku konfiguracyjnego,
`verum.toml` lub usługi konfiguracji. Mieszanie obu utrudnia audyt.

### Backendy deweloperskie / testowe {#dev-test-backends}

W `core.security.secrets` nie jest dostarczany żaden wbudowany mock magazynu
w pamięci. Do testów lokalnych skieruj klientów na lokalny serwer deweloperski
Vault (`vault server -dev`), skonfiguruj `AWS_ENDPOINT_URL_SECRETSMANAGER` /
`GCP_SECRET_MANAGER_ENDPOINT` lub dostarcz typ zdefiniowany w testach
implementujący `SecretStore`.

---

## Układ plików {#file-layout}

| Plik | Rola |
|---|---|
| `core/security/secrets/core_protocol.vr` | Protokół `SecretStore`, `Secret`, `SecretError` |
| `core/security/secrets/aws.vr` | Klient AWS Secrets Manager |
| `core/security/secrets/gcp.vr` | Klient GCP Secret Manager |
| `core/security/secrets/vault.vr` | Klient HashiCorp Vault (KV v2) |
| `core/security/secrets/mod.vr` | Re-eksporty publiczne |

## Powiązane moduły {#related-modules}

- [`core.security.spiffe`](/pl/docs/stdlib/security/spiffe) — tożsamość
  obciążeń; często metoda uwierzytelniania dla Vault (uwierzytelnianie Kubernetes przez
  projektowany token SA).
- [`core.security.aead`](/pl/docs/stdlib/security/aead) — do szyfrowania
  krótkożyjących sekretów w spoczynku, jeśli buforujesz je poza magazynem.

## Bibliografia {#references}

- [HashiCorp Vault — API KV v2](https://developer.hashicorp.com/vault/api-docs/secret/kv/kv-v2)
- [API AWS Secrets Manager](https://docs.aws.amazon.com/secretsmanager/latest/apireference/)
- [API GCP Secret Manager](https://cloud.google.com/secret-manager/docs/apis)
- [OWASP — Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
