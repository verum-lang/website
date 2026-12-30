---
sidebar_position: 11
title: "secrets — archivi di segreti Vault / cloud"
description: "Protocollo unificato SecretStore con backend per AWS Secrets Manager, GCP Secret Manager e HashiCorp Vault."
status: partial
status_detail: "Ring 5.5 (integration-client); AwsCredentials condiviso risiede in core.security.aws_credentials (Ring 5). core-tests/security/secrets/{core_protocol, aws, gcp, vault} e core-tests/security/aws_credentials passano sotto l'interprete per protocollo, regione, autenticazione, builder di configurazione e mappatura degli errori, mentre le chiamate RPC live di Vault/AWS/GCP richiedono accesso di rete a un endpoint."
locale: "it"
canonicalId: "stdlib/security/secrets"
canonicalSha256: "37174ec209d8673f"
slug: "/it/docs/stdlib/security/secrets"
---

# `core.security.secrets` — archivi di segreti {#core-security-secrets-secret-stores}

**Ring 5.5 (`integration-client`) — Protocollo unificato `SecretStore` con client Vault, AWS e GCP in Verum puro**

:::note{title="Trasporto HTTPS in Verum puro e configurazione"}

`VaultClient`, `AwsSecretsClient` e `GcpSecretsClient` sono implementati in
Verum puro sopra `core.net.http1_client` (`Http1Client`) e TLS 1.3 in Verum
puro (`core.net.tls`), senza librerie C esterne né intrinsic dell'host non
implementati:

- **`VaultClient`** (`core.security.secrets.vault`) comunica via HTTP/HTTPS con
  il `VaultConfig.address` configurato tramite autenticazione Token, AppRole o Kubernetes JWT,
  operazioni KV v2, cifratura/decifratura Transit e rinnovo dei lease.
- **`AwsSecretsClient`** (`core.security.secrets.aws`) firma le richieste con AWS
  SigV4 verso `https://secretsmanager.<region>.amazonaws.com` (oppure
  `AWS_ENDPOINT_URL_SECRETSMANAGER` / `AWS_ENDPOINT_URL` per endpoint locali).
- **`GcpSecretsClient`** (`core.security.secrets.gcp`) comunica con
  `https://secretmanager.googleapis.com` (oppure `GCP_SECRET_MANAGER_ENDPOINT`)
  utilizzando token bearer OAuth2 da una chiave JSON di service account (asserzione JWT
  RS256 in Verum puro), Application Default Credentials o un token bearer esplicito.

Poiché ogni metodo dei client esegue I/O di rete `async`, la loro invocazione richiede
un runtime asincrono attivo e l'accesso di rete all'endpoint configurato (oppure a un
endpoint di test locale).

:::


## Avvio rapido {#quick-start}

Costruire handle `SecretReference` con versione e confrontare localmente valori `SecretVersion` e `SecretError` senza contattare un archivio di segreti remoto:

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

## Perché un modulo per i segreti? {#why-a-secrets-module}

Ogni applicazione reale possiede segreti: password di database, token
API, chiavi private TLS, segreti client OAuth, chiavi di cifratura.
Questi comportano requisiti non negoziabili:

1. **Non nel codice sorgente.** Non in Git. Non nelle immagini Docker. Non in
   un `config.toml` distribuito con il binario.
2. **Non nelle variabili d'ambiente** — sono esposte ai processi
   figli, possono apparire in `/proc/<pid>/environ`, vengono registrate dai
   crash reporter.
3. **Ruotabili.** I segreti compromessi vengono sostituiti. Il codice deve
   recepire la rotazione senza riavvio.
4. **Sottoposti ad audit.** Chi ha avuto accesso a quale segreto, quando e da quale macchina.
5. **Controllati nell'accesso.** I servizi ottengono solo i segreti di cui hanno bisogno e nessun
   altro.

Il settore è confluito verso **archivi di segreti esterni**: Vault, AWS
Secrets Manager, GCP Secret Manager, Kubernetes Secrets (con driver
CSI), 1Password Connect, …. Le applicazioni recuperano i segreti all'avvio
(o su richiesta), non li salvano mai a riposo, non li registrano mai nei log.

## Cosa fornisce questo modulo {#what-this-module-provides}

- Un **protocollo unificato `SecretStore`** — `get`, `put`, `delete`,
  `list` — che astrae i tre principali backend cloud.
- **Errori tipizzati** — tassonomia uniforme `SecretError`; gli errori specifici
  del backend (`VaultError`, …) vengono mappati sul tipo condiviso.
- **Backend:** HashiCorp Vault, AWS Secrets Manager, GCP Secret
  Manager.

L'astrazione implica: scrivete la vostra applicazione contro `SecretStore`,
scambiate il backend concreto nella configurazione. Il deployment multi-cloud diventa
un dettaglio di configurazione, non una modifica al codice.

## Tipi principali — `core.security.secrets.core_protocol` {#core-types-core-security-secrets-coreprotocol}

### `SecretError` {#secreterror}

`SecretError` implementa `Display`, `Debug`, `PartialEq` ed `Eq`:

```verum
public type SecretError is
    | NotFound { public(in super) name: Text }
    | PermissionDenied(Text)                   // 403 / IAM negato
    | Unavailable(Text)                         // 5xx / rete
    | AuthenticationFailed(Text)                // autenticazione locale mancante/scaduta
    | Malformed(Text)                           // formato del payload non valido
    | RateLimited { public(in super) retry_after: Duration }     // il backend ha chiesto un backoff
    | VersionNotFound { public(in super) name: Text, public(in super) version: SecretVersion }
    | CryptoError(Text)                         // unwrap / decifratura KMS fallita
    | Backend(Text);                            // catch-all specifico del backend
```

### `SecretVersion` {#secretversion}

`SecretVersion` implementa `Display`, `Debug`, `PartialEq`, `Eq` e `Clone`:

```verum
public type SecretVersion is
    | Latest
    | Number(UInt64)           // versione numerica Vault KV v2
    | Stage(Text);             // AWS SecretsManager VersionStage
```

`Latest` è quasi sempre ciò che vi serve. `Number` / `Stage` servono per
fissare versioni storiche (build riproducibili, rollback).

### `SecretReference` {#secretreference}

```verum
public type SecretReference is {
    public(in super) name: Text,                // percorso specifico del backend
    public(in super) version: SecretVersion,
};

implement SecretReference {
    public fn latest(name: Text) -> SecretReference;
    public fn at(name: Text, version: SecretVersion) -> SecretReference;
    public fn name(&self) -> &Text;
    public fn version(&self) -> &SecretVersion;
}
```

`SecretReference` implementa `Clone`.

### `Secret` — ciò che viene restituito {#secret-what-you-get-back}

```verum
public type Secret is {
    reference: SecretReference,
    data: List<Byte>,             // il payload
    metadata: Text,                // JSON opaco specifico del backend
    created_at: Instant,
    expires_at: Instant,           // Instant.from_nanos(Int.MAX) se senza scadenza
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

### `SecretStore` — il protocollo {#secretstore-the-protocol}

```verum
public type SecretStore is protocol {
    async fn get(&self, reference: &SecretReference) -> Result<Secret, SecretError>;
    async fn put(&self, name: &Text, value: &[Byte]) -> Result<SecretVersion, SecretError>;
    async fn delete(&self, name: &Text) -> Result<(), SecretError>;
    async fn list(&self, prefix: &Text) -> Result<List<Text>, SecretError>;
    fn description(&self) -> Text;
};
```

Tutti e tre i client concreti (`VaultClient`, `AwsSecretsClient`,
`GcpSecretsClient`) implementano `SecretStore`.

---

## Backend — HashiCorp Vault {#backend-hashicorp-vault}

`core.security.secrets.vault`. Supporta lo store KV v2 (il caso d'uso
più comune di Vault) con metodi di autenticazione AppRole, Token e Kubernetes.

### Configurazione {#configuration}

```verum
mount core.security.secrets.vault.{VaultConfig, VaultAuth, VaultClient};

public type VaultAuth is
    /// Token statico (da variabile VAULT_TOKEN o esplicito).
    | Token(Text)
    /// Login AppRole — scambia (role_id, secret_id) con un token client.
    /// `mount_path` è il mount di autenticazione (predefinito "approle").
    | AppRole { public role_id: Text, public secret_id: Text, public mount_path: Text }
    /// Login Kubernetes SA — scambia il JWT del pod con un token client.
    /// `jwt_path` è tipicamente
    /// `/var/run/secrets/kubernetes.io/serviceaccount/token`.
    /// `mount_path` è il mount di autenticazione (predefinito "kubernetes").
    | Kubernetes { public role: Text, public jwt_path: Text, public mount_path: Text };

public type VaultConfig is {
    address: Text,               // "https://vault.internal:8200"
    namespace: Maybe<Text>,      // intestazione namespace Vault Enterprise
    auth: VaultAuth,
    kv_mount: Text,              // predefinito "secret"
    tls_skip_verify: Bool,       // mai true in produzione
    request_timeout: Duration,   // predefinito 30s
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
public type VaultClient is { /* Http1Client, stato sessione, config */ };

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

// VaultClient implementa SecretStore (delegando tramite to_secret_error).
implement SecretStore for VaultClient { /* delega */ }
```

Chiamate `renew_token` per estendere il lease del client-token attivo su
`/v1/auth/token/renew-self`, e `close` per cancellare il token memorizzato nella cache e contrassegnare
la sessione come chiusa.

### Esempio rapido — recuperare una password DB {#quick-example-fetch-a-db-password}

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

### Errori {#errors}

`VaultError` implementa `Display`, `Debug`, `PartialEq` ed `Eq`:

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

Usate `vault.to_secret_error(e: VaultError) -> SecretError` per unificare
nella tassonomia condivisa quando il vostro codice è generico rispetto allo store.

---

## Backend — AWS Secrets Manager {#backend-aws-secrets-manager}

`core.security.secrets.aws`. Usa AWS SigV4 sopra `core.net.http`;
le credenziali provengono dall'ambiente, da IMDSv2 (EC2/ECS/Fargate), IRSA
(EKS), da un valore esplicito `AwsCredentials` o da una catena che tenta
diverse opzioni in ordine.

### Configurazione {#configuration-1}

```verum
mount core.security.secrets.aws.{
    AwsRegion, AwsCredentials, AwsCredentialProvider, AwsSecretsClient,
};

public type AwsRegion is { code: Text };   // es. "us-east-1"

implement AwsRegion {
    public fn new(code: Text) -> AwsRegion;
    public fn code(&self) -> &Text;
    public fn us_east_1() -> AwsRegion;     // comodità
    public fn eu_west_1() -> AwsRegion;
}

// I campi sono privati; deriva `Eq` e `Clone`, e `Debug` produce `"AwsCredentials([redacted])"`.
// `AwsCredentials` non implementa attualmente l'azzeramento in `Drop`.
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
    /// Credenziali statiche (test, configurazione esplicita).
    | Explicit(AwsCredentials)
    /// AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_SESSION_TOKEN.
    | Environment
    /// IMDSv2 su EC2 — ruolo istanza / ruolo task su ECS / Fargate.
    | InstanceMetadata
    /// IRSA — Ruoli IAM Kubernetes EKS per Service Account.
    | IRSA
    /// Tenta in ordine; vince il primo che riesce.
    | Chain(List<AwsCredentialProvider>);
```

### Client {#client-1}

```verum
public type AwsSecretsClient is { /* Http1Client, endpoint, regione, stato */ };

implement AwsSecretsClient {
    public async fn connect(
        region: AwsRegion,
        provider: AwsCredentialProvider,
    ) -> Result<AwsSecretsClient, SecretError>;

    /// Accetta un `SecretReference` completo così la versione fa parte
    /// della chiamata — corrisponde direttamente alla forma del protocollo SecretStore.
    public async fn get_secret_value(&self, reference: &SecretReference)
        -> Result<Secret, SecretError>;

    public async fn put_secret_value(&self, name: &Text, value: &[Byte])
        -> Result<SecretVersion, SecretError>;

    public async fn delete_secret(&self, name: &Text, recovery_window: Duration)
        -> Result<(), SecretError>;

    public async fn list_secrets(&self, prefix: &Text) -> Result<List<Text>, SecretError>;

    public async fn close(&self) -> Result<(), SecretError>;
}

// AwsSecretsClient implementa SecretStore:
implement SecretStore for AwsSecretsClient { /* delega ai metodi sopra */ }
```

### Esempio rapido {#quick-example}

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

### Note {#notes}

- **IMDSv2** è obbligatorio per EC2 — v1 è deprecato e
  privo di session-token. Il provider `InstanceMetadata` utilizza la v2.
- **IRSA** è il modo consigliato affinché i pod EKS assumano un ruolo IAM
  tramite token SA proiettati.
- `Chain([Environment, InstanceMetadata])` è uno schema comune —
  usa le variabili d'ambiente localmente, il ruolo istanza in produzione, con lo stesso codice.
- `AwsCredentials` è definito in `core.security.aws_credentials` (Ring 5,
  condiviso con la firma S3 SigV4) e riesportato da
  `core.security.secrets.aws` e `core.security.secrets`.
- L'assunzione di ruoli cross-account (`AssumeRole`) non è inclusa;
  configurate il client con credenziali già delimitate all'account
  di destinazione.

---

## Backend — GCP Secret Manager {#backend-gcp-secret-manager}

`core.security.secrets.gcp`. Autenticazione con token bearer OAuth2 tramite
Application Default Credentials, un file JSON di service account oppure
un token bearer esplicito.

### Configurazione {#configuration-2}

```verum
mount core.security.secrets.gcp.{GcpAuth, GcpSecretsClient};

public type GcpAuth is
    /// Percorso a un file chiave JSON di service account.
    | ServiceAccountJson(Text)
    /// Usa ADC — controlla prima la variabile GOOGLE_APPLICATION_CREDENTIALS,
    /// poi ripiega sul server metadata GCP (169.254.169.254).
    | ApplicationDefault
    /// Token di accesso OAuth2 grezzo (test / impersonation locale).
    | Bearer(Text);
```

### Client {#client-2}

```verum
public type GcpSecretsClient is { /* Http1Client, base_url, progetto, stato */ };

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

// GcpSecretsClient implementa SecretStore.
implement SecretStore for GcpSecretsClient { /* delega */ }
```

### Esempio rapido {#quick-example-1}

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

## Uso generico del protocollo `SecretStore` {#using-the-secretstore-protocol-generically}

Scrivete la vostra applicazione rispetto al protocollo; scegliete il backend nel
codice di cablaggio:

```verum
async fn load_database_password<S: SecretStore>(
    store: &S,
) -> Result<Text, SecretError> {
    let secret = store.get(&SecretReference.latest("db/password")).await?;
    secret.as_text()
}

// Nel main / cablaggio — dispatch statico per backend:
let db_password = if cfg.prod {
    let store = VaultClient.connect(prod_vault_cfg).await.map_err(to_secret_error)?;
    load_database_password(&store).await?
} else {
    let store = AwsSecretsClient.connect(region, AwsCredentialProvider.Environment).await?;
    load_database_password(&store).await?
};
```

---

## Buone pratiche {#best-practices}

### Recuperare una volta, ruotare alla scadenza {#fetch-once-rotate-on-expiry}

NON recuperate a ogni richiesta. Memorizzate il segreto nella cache con il suo
`expires_at`; recuperatelo nuovamente quando la cache è a `< 10 minuti` dalla scadenza.

```verum
type CachedSecret is {
    value: Secret,
    refresh_at: Instant,         // 10 min prima di expires_at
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

### Azzerare i buffer derivati al drop {#zeroise-on-drop}

`Secret` mantiene privati i campi del payload (esposti in sola lettura tramite `secret.data()`, `secret.as_text()` e `secret.reference()`). Ogni volta che il vostro codice copia materiale segreto in un buffer di byte mutabile o in una struct chiave, azzerate la slice con `core.subtle.zeroize.secure_zero(&mut [Byte])` al termine:

```verum
mount core.subtle.zeroize.secure_zero;

type DerivedKey is { bytes: [Byte; 32] };

implement Drop for DerivedKey {
    fn drop(&mut self) {
        secure_zero(&mut self.bytes[..]);
    }
}
```

### Non registrare mai i segreti nei log {#never-log-secrets}

Il tipo `Secret` non implementa `Debug`. Se vi serve un
identificatore adatto ai log, registrate i metadati di **riferimento** (`secret.reference()`)
anziché `secret.data()` o `secret.as_text()`.

### Ruotare i segreti, ruotare gli accessi {#rotate-secrets-rotate-access}

Un segreto archiviato in Vault è sicuro solo quanto il processo che può
leggerlo. Applicare ACL basate sul principio del privilegio minimo: «la API di fatturazione può leggere
`kv/prod/db/billing-password`, nient'altro». Revocate l'accesso quando un
membro del team lascia il progetto.

### Separare i segreti dalla configurazione {#separate-secrets-from-configuration}

I segreti appartengono a un archivio di segreti. La configurazione **non segreta**
(timeout, feature flag, URL degli endpoint) appartiene a un file di configurazione,
a `verum.toml` o a un servizio di configurazione. Mescolare i due aspetti rende l'audit
più complesso.

### Backend di sviluppo / test {#dev-test-backends}

Nessun archivio mock in memoria integrato viene distribuito in
`core.security.secrets`. Per i test locali, puntate i client verso un server dev
locale di Vault (`vault server -dev`), configurate
`AWS_ENDPOINT_URL_SECRETSMANAGER` / `GCP_SECRET_MANAGER_ENDPOINT`, oppure
fornite un tipo definito nei test che implementa `SecretStore`.

---

## Struttura dei file {#file-layout}

| File | Ruolo |
|---|---|
| `core/security/secrets/core_protocol.vr` | Protocollo `SecretStore`, `Secret`, `SecretError` |
| `core/security/secrets/aws.vr` | Client AWS Secrets Manager |
| `core/security/secrets/gcp.vr` | Client GCP Secret Manager |
| `core/security/secrets/vault.vr` | Client HashiCorp Vault (KV v2) |
| `core/security/secrets/mod.vr` | Riesportazioni pubbliche |

## Moduli correlati {#related-modules}

- [`core.security.spiffe`](/it/docs/stdlib/security/spiffe) — identità del
  workload; spesso il metodo di autenticazione per Vault (autenticazione Kubernetes tramite
  il token SA proiettato).
- [`core.security.aead`](/it/docs/stdlib/security/aead) — per cifrare
  segreti a breve durata a riposo qualora vengano memorizzati in cache fuori dallo store.

## Riferimenti {#references}

- [HashiCorp Vault — KV v2 API](https://developer.hashicorp.com/vault/api-docs/secret/kv/kv-v2)
- [AWS Secrets Manager API](https://docs.aws.amazon.com/secretsmanager/latest/apireference/)
- [GCP Secret Manager API](https://cloud.google.com/secret-manager/docs/apis)
- [OWASP — Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
