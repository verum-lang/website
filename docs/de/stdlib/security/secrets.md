---
sidebar_position: 11
title: "secrets — Vault / Cloud-Secret-Stores"
description: "Einheitliches SecretStore-Protokoll mit Backends für AWS Secrets Manager, GCP Secret Manager und HashiCorp Vault."
status: partial
status_detail: "Ring 5.5 (Integration-Client); gemeinsames AwsCredentials liegt in core.security.aws_credentials (Ring 5). core-tests/security/secrets/{core_protocol, aws, gcp, vault} und core-tests/security/aws_credentials bestehen im Interpreter für Protokoll, Region, Authentifizierung, Konfigurations-Builder und Fehlerabbildung, während Live-RPC-Aufrufe an Vault/AWS/GCP Netzwerkzugriff auf einen Endpunkt erfordern."
locale: "de"
canonicalId: "stdlib/security/secrets"
canonicalSha256: "37174ec209d8673f"
slug: "/de/docs/stdlib/security/secrets"
---

# `core.security.secrets` — Secret-Stores {#core-security-secrets-secret-stores}

**Ring 5.5 (`integration-client`) — Einheitliches `SecretStore`-Protokoll mit reinen Verum-Clients für Vault, AWS und GCP**

:::note{title="Reiner Verum-HTTPS-Transport und Konfiguration"}

`VaultClient`, `AwsSecretsClient` und `GcpSecretsClient` sind in reinem Verum
auf Basis von `core.net.http1_client` (`Http1Client`) und reinem Verum-TLS 1.3
(`core.net.tls`) implementiert — ohne externe C-Bibliotheken und ohne nicht
implementierte Host-Intrinsics:

- **`VaultClient`** (`core.security.secrets.vault`) spricht HTTP/HTTPS mit der
  konfigurierten `VaultConfig.address` und unterstützt Token-, AppRole- sowie
  Kubernetes-JWT-Authentifizierung, KV-v2-Operationen, Transit-Verschlüsselung/
  Entschlüsselung und Lease-Verlängerung.
- **`AwsSecretsClient`** (`core.security.secrets.aws`) signiert Anfragen mit
  AWS SigV4 an `https://secretsmanager.<region>.amazonaws.com` (oder
  `AWS_ENDPOINT_URL_SECRETSMANAGER` / `AWS_ENDPOINT_URL` für lokale Endpunkte).
- **`GcpSecretsClient`** (`core.security.secrets.gcp`) kommuniziert mit
  `https://secretmanager.googleapis.com` (oder `GCP_SECRET_MANAGER_ENDPOINT`)
  über OAuth2-Bearer-Tokens aus einer Service-Account-JSON-Datei (reine
  Verum-RS256-JWT-Signatur), Application Default Credentials oder einem
  expliziten Bearer-Token.

Da jede Client-Methode asynchrone (`async`) Netzwerk-I/O ausführt, erfordern
Aufrufe eine aktive Async-Laufzeit sowie Netzwerkzugriff auf den konfigurierten
Endpunkt (oder einen lokalen Test-Endpunkt).

:::


## Schnellstart {#quick-start}

Konstruieren Sie versionierte `SecretReference`-Handles und vergleichen Sie `SecretVersion`- und `SecretError`-Werte lokal, ohne einen entfernten Secret-Store zu kontaktieren:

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

## Warum ein Secrets-Modul? {#why-a-secrets-module}

Jede reale Anwendung hat Secrets: Datenbankpasswörter, API-Tokens, private
TLS-Schlüssel, OAuth-Client-Secrets, Verschlüsselungsschlüssel. Sie bringen
nicht verhandelbare Anforderungen mit:

1. **Nicht im Quellcode.** Nicht in Git. Nicht in Docker-Images. Nicht in einer
   mit dem Binary ausgelieferten `config.toml`.
2. **Nicht in Umgebungsvariablen** — sie sind für Kindprozesse sichtbar,
   können in `/proc/<pid>/environ` erscheinen und werden von Absturzberichten
   protokolliert.
3. **Rotierbar.** Kompromittierte Secrets werden ersetzt. Ihr Code muss die
   Rotation ohne Neustart übernehmen.
4. **Auditiert.** Wer hat wann und von welcher Maschine auf welches Secret
   zugegriffen.
5. **Zugriffskontrolliert.** Dienste erhalten genau die Secrets, die sie
   benötigen, und keine anderen.

Die Industrie hat sich auf **externe Secret-Stores** geeinigt: Vault, AWS
Secrets Manager, GCP Secret Manager, Kubernetes Secrets (mit CSI-Treibern),
1Password Connect, …. Anwendungen rufen Secrets beim Start (oder bei Bedarf)
ab, speichern sie niemals im Ruhezustand und protokollieren sie niemals.

## Was dieses Modul bereitstellt {#what-this-module-provides}

- Ein **einheitliches `SecretStore`-Protokoll** — `get`, `put`, `delete`,
  `list` —, das über die drei großen Cloud-Backends abstrahiert.
- **Typisierte Fehler** — eine einheitliche `SecretError`-Taxonomie;
  Backend-spezifische Fehler (`VaultError`, …) werden auf den gemeinsamen Typ
  abgebildet.
- **Backends:** HashiCorp Vault, AWS Secrets Manager, GCP Secret Manager.

Die Abstraktion bedeutet: Schreiben Sie Ihre Anwendung gegen `SecretStore` und
tauschen Sie das konkrete Backend in der Konfiguration aus. Cloud-übergreifendes
Deployment wird zu einem Konfigurationsdetail, nicht zu einer Codeänderung.

## Kerntypen — `core.security.secrets.core_protocol` {#core-types-core-security-secrets-coreprotocol}

### `SecretError` {#secreterror}

`SecretError` implementiert `Display`, `Debug`, `PartialEq` und `Eq`:

```verum
public type SecretError is
    | NotFound { public(in super) name: Text }
    | PermissionDenied(Text)                   // 403 / IAM verweigert
    | Unavailable(Text)                         // 5xx / Netzwerk
    | AuthenticationFailed(Text)                // lokale Auth fehlt/abgelaufen
    | Malformed(Text)                           // fehlerhafte Nutzlastform
    | RateLimited { public(in super) retry_after: Duration }     // Backend hat Backoff angefordert
    | VersionNotFound { public(in super) name: Text, public(in super) version: SecretVersion }
    | CryptoError(Text)                         // KMS-Unwrap / -Entschlüsselung fehlgeschlagen
    | Backend(Text);                            // Backend-spezifischer Auffangfehler
```

### `SecretVersion` {#secretversion}

`SecretVersion` implementiert `Display`, `Debug`, `PartialEq`, `Eq` und `Clone`:

```verum
public type SecretVersion is
    | Latest
    | Number(UInt64)           // numerische Version in Vault KV v2
    | Stage(Text);             // VersionStage in AWS SecretsManager
```

`Latest` ist fast immer das, was Sie wollen. `Number` / `Stage` dienen der
Fixierung auf historische Versionen (reproduzierbare Builds, Rollback).

### `SecretReference` {#secretreference}

```verum
public type SecretReference is {
    public(in super) name: Text,                // Backend-spezifischer Pfad
    public(in super) version: SecretVersion,
};

implement SecretReference {
    public fn latest(name: Text) -> SecretReference;
    public fn at(name: Text, version: SecretVersion) -> SecretReference;
    public fn name(&self) -> &Text;
    public fn version(&self) -> &SecretVersion;
}
```

`SecretReference` implementiert `Clone`.

### `Secret` — was Sie zurückerhalten {#secret-what-you-get-back}

```verum
public type Secret is {
    reference: SecretReference,
    data: List<Byte>,             // die Nutzlast
    metadata: Text,                // opakes Backend-spezifisches JSON
    created_at: Instant,
    expires_at: Instant,           // Instant.from_nanos(Int.MAX), falls nicht ablaufend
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

### `SecretStore` — das Protokoll {#secretstore-the-protocol}

```verum
public type SecretStore is protocol {
    async fn get(&self, reference: &SecretReference) -> Result<Secret, SecretError>;
    async fn put(&self, name: &Text, value: &[Byte]) -> Result<SecretVersion, SecretError>;
    async fn delete(&self, name: &Text) -> Result<(), SecretError>;
    async fn list(&self, prefix: &Text) -> Result<List<Text>, SecretError>;
    fn description(&self) -> Text;
};
```

Alle drei konkreten Clients (`VaultClient`, `AwsSecretsClient`,
`GcpSecretsClient`) implementieren `SecretStore`.

---

## Backend — HashiCorp Vault {#backend-hashicorp-vault}

`core.security.secrets.vault`. Unterstützt den KV-v2-Store (den häufigsten
Vault-Anwendungsfall) mit den Authentifizierungsmethoden AppRole, Token und
Kubernetes.

### Konfiguration {#configuration}

```verum
mount core.security.secrets.vault.{VaultConfig, VaultAuth, VaultClient};

public type VaultAuth is
    /// Statisches Token (aus VAULT_TOKEN env oder explizit).
    | Token(Text)
    /// AppRole-Anmeldung — tauscht (role_id, secret_id) gegen ein Client-Token.
    /// `mount_path` ist der Auth-Mount (Standard "approle").
    | AppRole { public role_id: Text, public secret_id: Text, public mount_path: Text }
    /// Kubernetes-SA-Anmeldung — tauscht das Pod-JWT gegen ein Client-Token.
    /// `jwt_path` ist typischerweise
    /// `/var/run/secrets/kubernetes.io/serviceaccount/token`.
    /// `mount_path` ist der Auth-Mount (Standard "kubernetes").
    | Kubernetes { public role: Text, public jwt_path: Text, public mount_path: Text };

public type VaultConfig is {
    address: Text,               // "https://vault.internal:8200"
    namespace: Maybe<Text>,      // Vault-Enterprise-Namespace-Header
    auth: VaultAuth,
    kv_mount: Text,              // Standard "secret"
    tls_skip_verify: Bool,       // in Produktion niemals true
    request_timeout: Duration,   // Standard 30s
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

// VaultClient implementiert SecretStore (delegiert über to_secret_error).
implement SecretStore for VaultClient { /* delegiert */ }
```

Rufen Sie `renew_token` auf, um das aktive Client-Token-Lease über
`/v1/auth/token/renew-self` zu verlängern, und `close`, um das zwischengespeicherte
Token zu löschen und die Sitzung als geschlossen zu markieren.

### Schnellbeispiel — ein DB-Passwort abrufen {#quick-example-fetch-a-db-password}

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

### Fehler {#errors}

`VaultError` implementiert `Display`, `Debug`, `PartialEq` und `Eq`:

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

Verwenden Sie `vault.to_secret_error(e: VaultError) -> SecretError`, um Fehler
in die gemeinsame Taxonomie zu vereinheitlichen, wenn Ihr Code generisch über
den Store ist.

---

## Backend — AWS Secrets Manager {#backend-aws-secrets-manager}

`core.security.secrets.aws`. Verwendet AWS SigV4 über `core.net.http`;
Anmeldedaten stammen aus der Umgebung, IMDSv2 (EC2/ECS/Fargate), IRSA (EKS),
einem expliziten `AwsCredentials`-Wert oder einer Kette, die mehrere nacheinander
probiert.

### Konfiguration {#configuration-1}

```verum
mount core.security.secrets.aws.{
    AwsRegion, AwsCredentials, AwsCredentialProvider, AwsSecretsClient,
};

public type AwsRegion is { code: Text };   // z. B. "us-east-1"

implement AwsRegion {
    public fn new(code: Text) -> AwsRegion;
    public fn code(&self) -> &Text;
    public fn us_east_1() -> AwsRegion;     // Komfortmethode
    public fn eu_west_1() -> AwsRegion;
}

// Felder sind privat; leitet `Eq` und `Clone` ab, und `Debug` gibt `"AwsCredentials([redacted])"` aus.
// `AwsCredentials` implementiert derzeit keine `Drop`-Nullung.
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
    /// Statische Anmeldedaten (Tests, explizite Konfiguration).
    | Explicit(AwsCredentials)
    /// AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_SESSION_TOKEN.
    | Environment
    /// IMDSv2 auf EC2 — Instance-Role / Task-Role auf ECS / Fargate.
    | InstanceMetadata
    /// IRSA — EKS Kubernetes IAM Roles for Service Accounts.
    | IRSA
    /// Der Reihe nach versuchen; der erste Erfolg gewinnt.
    | Chain(List<AwsCredentialProvider>);
```

### Client {#client-1}

```verum
public type AwsSecretsClient is { /* Http1Client, endpoint, region, state */ };

implement AwsSecretsClient {
    public async fn connect(
        region: AwsRegion,
        provider: AwsCredentialProvider,
    ) -> Result<AwsSecretsClient, SecretError>;

    /// Akzeptiert eine vollständige `SecretReference`, sodass die Version Teil
    /// des Aufrufs ist — entspricht direkt der Form des SecretStore-Protokolls.
    public async fn get_secret_value(&self, reference: &SecretReference)
        -> Result<Secret, SecretError>;

    public async fn put_secret_value(&self, name: &Text, value: &[Byte])
        -> Result<SecretVersion, SecretError>;

    public async fn delete_secret(&self, name: &Text, recovery_window: Duration)
        -> Result<(), SecretError>;

    public async fn list_secrets(&self, prefix: &Text) -> Result<List<Text>, SecretError>;

    public async fn close(&self) -> Result<(), SecretError>;
}

// AwsSecretsClient implementiert SecretStore:
implement SecretStore for AwsSecretsClient { /* delegiert an die obigen Methoden */ }
```

### Schnellbeispiel {#quick-example}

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

### Hinweise {#notes}

- **IMDSv2** ist für EC2 verpflichtend — v1 ist veraltet und ohne
  Session-Token. Der `InstanceMetadata`-Provider verwendet v2.
- **IRSA** ist der empfohlene Weg für EKS-Pods, über projizierte SA-Tokens
  eine IAM-Rolle anzunehmen.
- `Chain([Environment, InstanceMetadata])` ist ein gängiges Muster — lokal
  Umgebungsvariablen nutzen, in Produktion die Instance-Role, derselbe Code.
- `AwsCredentials` ist in `core.security.aws_credentials` (Ring 5, gemeinsam
  genutzt mit der S3-SigV4-Signierung) definiert und wird durch
  `core.security.secrets.aws` sowie `core.security.secrets` re-exportiert.
- Kontoübergreifende Rollenübernahme (`AssumeRole`) ist nicht enthalten;
  konfigurieren Sie den Client mit Anmeldedaten, die bereits auf das Zielkonto
  beschränkt sind.

---

## Backend — GCP Secret Manager {#backend-gcp-secret-manager}

`core.security.secrets.gcp`. OAuth2-Bearer-Token-Authentifizierung über
Application-Default-Credentials, eine Service-Account-JSON-Datei oder ein
explizites Bearer-Token.

### Konfiguration {#configuration-2}

```verum
mount core.security.secrets.gcp.{GcpAuth, GcpSecretsClient};

public type GcpAuth is
    /// Pfad zu einer Service-Account-JSON-Schlüsseldatei.
    | ServiceAccountJson(Text)
    /// ADC verwenden — prüft zuerst GOOGLE_APPLICATION_CREDENTIALS env
    /// und fällt dann auf den GCP-Metadatenserver (169.254.169.254) zurück.
    | ApplicationDefault
    /// Rohes OAuth2-Zugriffstoken (Tests / lokale Impersonation).
    | Bearer(Text);
```

### Client {#client-2}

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

// GcpSecretsClient implementiert SecretStore.
implement SecretStore for GcpSecretsClient { /* delegiert */ }
```

### Schnellbeispiel {#quick-example-1}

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

## Das `SecretStore`-Protokoll generisch verwenden {#using-the-secretstore-protocol-generically}

Schreiben Sie Ihre Anwendung gegen das Protokoll; wählen Sie das Backend im
Verdrahtungscode:

```verum
async fn load_database_password<S: SecretStore>(
    store: &S,
) -> Result<Text, SecretError> {
    let secret = store.get(&SecretReference.latest("db/password")).await?;
    secret.as_text()
}

// In main / Verdrahtung — statischer Dispatch pro Backend:
let db_password = if cfg.prod {
    let store = VaultClient.connect(prod_vault_cfg).await.map_err(to_secret_error)?;
    load_database_password(&store).await?
} else {
    let store = AwsSecretsClient.connect(region, AwsCredentialProvider.Environment).await?;
    load_database_password(&store).await?
};
```

---

## Best Practices {#best-practices}

### Einmal abrufen, bei Ablauf rotieren {#fetch-once-rotate-on-expiry}

Rufen Sie Secrets NICHT bei jeder Anfrage ab. Cachen Sie das Secret mit seinem
`expires_at`; rufen Sie es erneut ab, wenn der Cache `< 10 Minuten` vor dem
Ablauf steht.

```verum
type CachedSecret is {
    value: Secret,
    refresh_at: Instant,         // 10 Min. vor expires_at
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

### Abgeleitete Puffer beim Drop nullen {#zeroise-on-drop}

`Secret` hält seine Nutzlastfelder privat (nur lesend zugänglich über `secret.data()`, `secret.as_text()` und `secret.reference()`). Wann immer Ihr Code geheimes Material in einen veränderlichen Byte-Puffer oder eine Schlüsselstruktur kopiert, löschen Sie den Slice anschließend mit `core.subtle.zeroize.secure_zero(&mut [Byte])`:

```verum
mount core.subtle.zeroize.secure_zero;

type DerivedKey is { bytes: [Byte; 32] };

implement Drop for DerivedKey {
    fn drop(&mut self) {
        secure_zero(&mut self.bytes[..]);
    }
}
```

### Secrets niemals protokollieren {#never-log-secrets}

Der Typ `Secret` implementiert `Debug` nicht. Wenn Sie eine log-taugliche
Kennung benötigen, protokollieren Sie die **Referenz**-Metadaten
(`secret.reference()`) statt `secret.data()` oder `secret.as_text()`.

### Secrets rotieren, Zugriff rotieren {#rotate-secrets-rotate-access}

Ein in Vault gespeichertes Secret ist nur so sicher wie der Prozess, der es
lesen kann. Betreiben Sie ACLs nach dem Prinzip der minimalen Rechte: „Die
Billing-API darf `kv/prod/db/billing-password` lesen, sonst nichts.“ Entziehen
Sie den Zugriff, wenn ein Teammitglied ausscheidet.

### Secrets von Konfiguration trennen {#separate-secrets-from-configuration}

Secrets gehören in einen Secret-Store. **Nicht-geheime** Konfiguration
(Timeouts, Feature-Flags, Endpunkt-URLs) gehört in eine Konfigurationsdatei,
`verum.toml` oder einen Konfigurationsdienst. Beides zu vermischen erschwert
das Auditing.

### Dev-/Test-Backends {#dev-test-backends}

In `core.security.secrets` ist kein eingebauter In-Memory-Mock-Store
enthalten. Für lokale Tests richten Sie die Clients auf einen lokalen
Vault-Dev-Server (`vault server -dev`), konfigurieren
`AWS_ENDPOINT_URL_SECRETSMANAGER` / `GCP_SECRET_MANAGER_ENDPOINT` oder stellen
einen im Test definierten Typ bereit, der `SecretStore` implementiert.

---

## Dateistruktur {#file-layout}

| Datei | Rolle |
|---|---|
| `core/security/secrets/core_protocol.vr` | `SecretStore`-Protokoll, `Secret`, `SecretError` |
| `core/security/secrets/aws.vr` | AWS-Secrets-Manager-Client |
| `core/security/secrets/gcp.vr` | GCP-Secret-Manager-Client |
| `core/security/secrets/vault.vr` | HashiCorp-Vault-(KV-v2-)Client |
| `core/security/secrets/mod.vr` | Öffentliche Re-Exporte |

## Verwandte Module {#related-modules}

- [`core.security.spiffe`](/de/docs/stdlib/security/spiffe) — Workload-Identität;
  häufig die Authentifizierungsmethode für Vault (Kubernetes-Authentifizierung
  über das projizierte SA-Token).
- [`core.security.aead`](/de/docs/stdlib/security/aead) — zum Verschlüsseln
  kurzlebiger Secrets im Ruhezustand, wenn Sie sie außerhalb des Stores cachen.

## Referenzen {#references}

- [HashiCorp Vault — KV v2 API](https://developer.hashicorp.com/vault/api-docs/secret/kv/kv-v2)
- [AWS Secrets Manager API](https://docs.aws.amazon.com/secretsmanager/latest/apireference/)
- [GCP Secret Manager API](https://cloud.google.com/secret-manager/docs/apis)
- [OWASP — Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
