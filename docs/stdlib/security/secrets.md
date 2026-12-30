---
sidebar_position: 11
title: secrets — Vault / cloud secret stores
description: Unified SecretStore protocol with AWS Secrets Manager, GCP Secret Manager, and HashiCorp Vault backends.
status: partial
status_detail: "Ring 5.5 (integration-client); shared AwsCredentials lives in core.security.aws_credentials (Ring 5). core-tests/security/secrets/{core_protocol, aws, gcp, vault} and core-tests/security/aws_credentials pass under the interpreter for protocol, region, auth, config builders, and error mapping, while live Vault/AWS/GCP RPC calls require network access to an endpoint."
---

# `core.security.secrets` — secret stores

**Ring 5.5 (`integration-client`) — Unified `SecretStore` protocol with pure-Verum Vault, AWS, and GCP clients**

:::note{title="Pure-Verum HTTPS transport and configuration"}

`VaultClient`, `AwsSecretsClient`, and `GcpSecretsClient` are implemented in
pure Verum on top of `core.net.http1_client` (`Http1Client`) and pure-Verum
TLS 1.3 (`core.net.tls`), with no external C libraries or unimplemented host
intrinsics:

- **`VaultClient`** (`core.security.secrets.vault`) talks HTTP/HTTPS to the
  configured `VaultConfig.address` with Token, AppRole, or Kubernetes JWT
  authentication, KV v2 operations, Transit encrypt/decrypt, and lease renewal.
- **`AwsSecretsClient`** (`core.security.secrets.aws`) signs requests with AWS
  SigV4 against `https://secretsmanager.<region>.amazonaws.com` (or
  `AWS_ENDPOINT_URL_SECRETSMANAGER` / `AWS_ENDPOINT_URL` for local endpoints).
- **`GcpSecretsClient`** (`core.security.secrets.gcp`) communicates with
  `https://secretmanager.googleapis.com` (or `GCP_SECRET_MANAGER_ENDPOINT`)
  using OAuth2 bearer tokens from a service-account JSON key (pure-Verum RS256
  JWT assertion), Application Default Credentials, or an explicit bearer token.

Because every client method performs `async` network I/O, calling them requires
an active async runtime and network access to the configured endpoint (or a
local test endpoint).

:::


## Quick start {#quick-start}

Construct versioned `SecretReference` handles and compare `SecretVersion` and `SecretError` values locally without contacting a remote secret store:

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

## Why a secrets module?

Every real-world application has secrets: database passwords, API
tokens, TLS private keys, OAuth client secrets, encryption keys.
They come with non-negotiable requirements:

1. **Not in source code.** Not in Git. Not in Docker images. Not in
   a `config.toml` shipped with the binary.
2. **Not in environment variables** — they're exposed to child
   processes, can appear in `/proc/<pid>/environ`, get logged by
   crash reporters.
3. **Rotatable.** Compromised secrets get replaced. Your code must
   pick up the rotation without a restart.
4. **Audited.** Who accessed what secret, when, from which machine.
5. **Access-controlled.** Services get the secrets they need and no
   others.

The industry converged on **external secret stores**: Vault, AWS
Secrets Manager, GCP Secret Manager, Kubernetes Secrets (with CSI
drivers), 1Password Connect, …. Applications fetch secrets at
startup (or on-demand), never store them at rest, never log them.

## What this module provides

- A **unified `SecretStore` protocol** — `get`, `put`, `delete`,
  `list` — that abstracts over the three major cloud backends.
- **Typed errors** — uniform `SecretError` taxonomy; backend-
  specific errors (`VaultError`, …) map to the shared type.
- **Backends:** HashiCorp Vault, AWS Secrets Manager, GCP Secret
  Manager.

The abstraction means: write your application against `SecretStore`,
swap the concrete backend in config. Cross-cloud deployment becomes
a configuration detail, not a code change.

## Core types — `core.security.secrets.core_protocol`

### `SecretError`

`SecretError` implements `Display`, `Debug`, `PartialEq`, and `Eq`:

```verum
public type SecretError is
    | NotFound { public(in super) name: Text }
    | PermissionDenied(Text)                   // 403 / IAM denied
    | Unavailable(Text)                         // 5xx / network
    | AuthenticationFailed(Text)                // local auth missing/expired
    | Malformed(Text)                           // bad payload shape
    | RateLimited { public(in super) retry_after: Duration }     // backend told us to back off
    | VersionNotFound { public(in super) name: Text, public(in super) version: SecretVersion }
    | CryptoError(Text)                         // KMS unwrap / decrypt failed
    | Backend(Text);                            // backend-specific catch-all
```

### `SecretVersion`

`SecretVersion` implements `Display`, `Debug`, `PartialEq`, `Eq`, and `Clone`:

```verum
public type SecretVersion is
    | Latest
    | Number(UInt64)           // Vault KV v2 numeric version
    | Stage(Text);             // AWS SecretsManager VersionStage
```

`Latest` is almost always what you want. `Number` / `Stage` are for
pinning to historical versions (reproducible builds, rollback).

### `SecretReference`

```verum
public type SecretReference is {
    public(in super) name: Text,                // backend-specific path
    public(in super) version: SecretVersion,
};

implement SecretReference {
    public fn latest(name: Text) -> SecretReference;
    public fn at(name: Text, version: SecretVersion) -> SecretReference;
    public fn name(&self) -> &Text;
    public fn version(&self) -> &SecretVersion;
}
```

`SecretReference` implements `Clone`.

### `Secret` — what you get back

```verum
public type Secret is {
    reference: SecretReference,
    data: List<Byte>,             // the payload
    metadata: Text,                // opaque backend-specific JSON
    created_at: Instant,
    expires_at: Instant,           // Instant.from_nanos(Int.MAX) if non-expiring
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

### `SecretStore` — the protocol

```verum
public type SecretStore is protocol {
    async fn get(&self, reference: &SecretReference) -> Result<Secret, SecretError>;
    async fn put(&self, name: &Text, value: &[Byte]) -> Result<SecretVersion, SecretError>;
    async fn delete(&self, name: &Text) -> Result<(), SecretError>;
    async fn list(&self, prefix: &Text) -> Result<List<Text>, SecretError>;
    fn description(&self) -> Text;
};
```

All three concrete clients (`VaultClient`, `AwsSecretsClient`,
`GcpSecretsClient`) implement `SecretStore`.

---

## Backend — HashiCorp Vault

`core.security.secrets.vault`. Supports KV v2 store (the most
common Vault use-case) with AppRole, Token, and Kubernetes auth
methods.

### Configuration

```verum
mount core.security.secrets.vault.{VaultConfig, VaultAuth, VaultClient};

public type VaultAuth is
    /// Static token (from VAULT_TOKEN env or explicit).
    | Token(Text)
    /// AppRole login — exchange (role_id, secret_id) for a client token.
    /// `mount_path` is the auth mount (default "approle").
    | AppRole { public role_id: Text, public secret_id: Text, public mount_path: Text }
    /// Kubernetes SA login — exchange the pod JWT for a client token.
    /// `jwt_path` is typically
    /// `/var/run/secrets/kubernetes.io/serviceaccount/token`.
    /// `mount_path` is the auth mount (default "kubernetes").
    | Kubernetes { public role: Text, public jwt_path: Text, public mount_path: Text };

public type VaultConfig is {
    address: Text,               // "https://vault.internal:8200"
    namespace: Maybe<Text>,      // Vault Enterprise namespace header
    auth: VaultAuth,
    kv_mount: Text,              // default "secret"
    tls_skip_verify: Bool,       // never true in production
    request_timeout: Duration,   // default 30s
};

implement VaultConfig {
    public fn new(address: Text, auth: VaultAuth) -> VaultConfig;
    public fn with_namespace(mut self, ns: Text) -> VaultConfig;
    public fn with_kv_mount(mut self, mount_path: Text) -> VaultConfig;
    public fn with_tls_skip_verify(mut self, skip: Bool) -> VaultConfig;
}
```

### Client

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

// VaultClient implements SecretStore (delegating via to_secret_error).
implement SecretStore for VaultClient { /* delegates */ }
```

Call `renew_token` to extend the active client-token lease against
`/v1/auth/token/renew-self`, and `close` to clear the cached token and mark
the session closed.

### Quick example — fetch a DB password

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

### Errors

`VaultError` implements `Display`, `Debug`, `PartialEq`, and `Eq`:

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

Use `vault.to_secret_error(e: VaultError) -> SecretError` to unify
into the shared taxonomy when your code is generic over the store.

---

## Backend — AWS Secrets Manager

`core.security.secrets.aws`. Uses AWS SigV4 over `core.net.http`;
credentials come from environment, IMDSv2 (EC2/ECS/Fargate), IRSA
(EKS), an explicit `AwsCredentials` value, or a chain that tries
several in order.

### Configuration

```verum
mount core.security.secrets.aws.{
    AwsRegion, AwsCredentials, AwsCredentialProvider, AwsSecretsClient,
};

public type AwsRegion is { code: Text };   // e.g. "us-east-1"

implement AwsRegion {
    public fn new(code: Text) -> AwsRegion;
    public fn code(&self) -> &Text;
    public fn us_east_1() -> AwsRegion;     // convenience
    public fn eu_west_1() -> AwsRegion;
}

// Fields are private; derives `Eq` and `Clone`, and `Debug` renders `"AwsCredentials([redacted])"`.
// `AwsCredentials` does not currently implement `Drop` zeroisation.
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
    /// Static credentials (tests, explicit config).
    | Explicit(AwsCredentials)
    /// AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_SESSION_TOKEN.
    | Environment
    /// IMDSv2 on EC2 — instance role / task role on ECS / Fargate.
    | InstanceMetadata
    /// IRSA — EKS Kubernetes IAM Roles for Service Accounts.
    | IRSA
    /// Try in order; first to succeed wins.
    | Chain(List<AwsCredentialProvider>);
```

### Client

```verum
public type AwsSecretsClient is { /* Http1Client, endpoint, region, state */ };

implement AwsSecretsClient {
    public async fn connect(
        region: AwsRegion,
        provider: AwsCredentialProvider,
    ) -> Result<AwsSecretsClient, SecretError>;

    /// Accepts a full `SecretReference` so the version is part of
    /// the call — matches the SecretStore protocol shape directly.
    public async fn get_secret_value(&self, reference: &SecretReference)
        -> Result<Secret, SecretError>;

    public async fn put_secret_value(&self, name: &Text, value: &[Byte])
        -> Result<SecretVersion, SecretError>;

    public async fn delete_secret(&self, name: &Text, recovery_window: Duration)
        -> Result<(), SecretError>;

    public async fn list_secrets(&self, prefix: &Text) -> Result<List<Text>, SecretError>;

    public async fn close(&self) -> Result<(), SecretError>;
}

// AwsSecretsClient implements SecretStore:
implement SecretStore for AwsSecretsClient { /* delegates to methods above */ }
```

### Quick example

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

### Notes

- **IMDSv2** is mandatory for EC2 — v1 is deprecated and
  session-token-less. The `InstanceMetadata` provider uses v2.
- **IRSA** is the recommended way for EKS pods to assume an IAM
  role via projected SA tokens.
- `Chain([Environment, InstanceMetadata])` is a common pattern —
  use env vars locally, instance-role in production, same code.
- `AwsCredentials` is defined in `core.security.aws_credentials` (Ring 5,
  shared with S3 SigV4 signing) and re-exported by
  `core.security.secrets.aws` and `core.security.secrets`.
- Cross-account role assumption (`AssumeRole`) is not included;
  configure the client with credentials already scoped to the target
  account.

---

## Backend — GCP Secret Manager

`core.security.secrets.gcp`. OAuth2 bearer-token auth via
application-default credentials, a service-account JSON file, or
an explicit bearer token.

### Configuration

```verum
mount core.security.secrets.gcp.{GcpAuth, GcpSecretsClient};

public type GcpAuth is
    /// Path to a service-account JSON key file.
    | ServiceAccountJson(Text)
    /// Use ADC — checks GOOGLE_APPLICATION_CREDENTIALS env first,
    /// then falls back to the GCP metadata server (169.254.169.254).
    | ApplicationDefault
    /// Raw OAuth2 access token (tests / local impersonation).
    | Bearer(Text);
```

### Client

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

// GcpSecretsClient implements SecretStore.
implement SecretStore for GcpSecretsClient { /* delegates */ }
```

### Quick example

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

## Using the `SecretStore` protocol generically

Write your application against the protocol; pick the backend in
wiring code:

```verum
async fn load_database_password<S: SecretStore>(
    store: &S,
) -> Result<Text, SecretError> {
    let secret = store.get(&SecretReference.latest("db/password")).await?;
    secret.as_text()
}

// In main / wiring — dispatch statically per backend:
let db_password = if cfg.prod {
    let store = VaultClient.connect(prod_vault_cfg).await.map_err(to_secret_error)?;
    load_database_password(&store).await?
} else {
    let store = AwsSecretsClient.connect(region, AwsCredentialProvider.Environment).await?;
    load_database_password(&store).await?
};
```

---

## Best practices

### Fetch once, rotate on expiry

Do NOT fetch on every request. Cache the secret with its
`expires_at`; re-fetch when the cache is `< 10 minutes` from expiry.

```verum
type CachedSecret is {
    value: Secret,
    refresh_at: Instant,         // 10 min before expires_at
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

### Zeroise derived buffers on drop {#zeroise-on-drop}

`Secret` keeps its payload fields private (exposed read-only through `secret.data()`, `secret.as_text()`, and `secret.reference()`). Whenever your code copies secret material into a mutable byte buffer or key struct, wipe the slice with `core.subtle.zeroize.secure_zero(&mut [Byte])` when done:

```verum
mount core.subtle.zeroize.secure_zero;

type DerivedKey is { bytes: [Byte; 32] };

implement Drop for DerivedKey {
    fn drop(&mut self) {
        secure_zero(&mut self.bytes[..]);
    }
}
```

### Never log secrets

The `Secret` type does not implement `Debug`. If you need a
log-friendly identifier, log the **reference** metadata (`secret.reference()`)
rather than `secret.data()` or `secret.as_text()`.

### Rotate secrets, rotate access

A secret stored in Vault is only as secure as the process that can
read it. Run least-privilege ACLs: "the billing API can read
`kv/prod/db/billing-password`, nothing else". Revoke access when a
team member leaves.

### Separate secrets from configuration

Secrets belong in a secret store. **Non-secret** configuration
(timeouts, feature flags, endpoint URLs) belongs in a config file,
`verum.toml`, or a config service. Mixing the two makes auditing
harder.

### Dev / test backends

No built-in in-memory mock store ships in `core.security.secrets`.
For local testing, point clients at a local Vault dev server
(`vault server -dev`), configure `AWS_ENDPOINT_URL_SECRETSMANAGER` /
`GCP_SECRET_MANAGER_ENDPOINT`, or supply a test-defined type
implementing `SecretStore`.

---

## File layout

| File | Role |
|---|---|
| `core/security/secrets/core_protocol.vr` | `SecretStore` protocol, `Secret`, `SecretError` |
| `core/security/secrets/aws.vr` | AWS Secrets Manager client |
| `core/security/secrets/gcp.vr` | GCP Secret Manager client |
| `core/security/secrets/vault.vr` | HashiCorp Vault (KV v2) client |
| `core/security/secrets/mod.vr` | Public re-exports |

## Related modules

- [`core.security.spiffe`](/docs/stdlib/security/spiffe) — workload
  identity; often the auth method for Vault (Kubernetes auth via
  the projected SA token).
- [`core.security.aead`](/docs/stdlib/security/aead) — for encrypting
  short-lived secrets at rest if you cache them outside the store.

## References

- [HashiCorp Vault — KV v2 API](https://developer.hashicorp.com/vault/api-docs/secret/kv/kv-v2)
- [AWS Secrets Manager API](https://docs.aws.amazon.com/secretsmanager/latest/apireference/)
- [GCP Secret Manager API](https://cloud.google.com/secret-manager/docs/apis)
- [OWASP — Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
