---
sidebar_position: 11
title: "secrets — almacenes de secretos de Vault / en la nube"
description: "Protocolo unificado SecretStore con backends de AWS Secrets Manager, GCP Secret Manager y HashiCorp Vault."
status: partial
status_detail: "Anillo 5.5 (cliente-integración); el tipo compartido AwsCredentials reside en core.security.aws_credentials (Anillo 5). core-tests/security/secrets/{core_protocol, aws, gcp, vault} y core-tests/security/aws_credentials pasan bajo el intérprete para protocolo, región, autenticación, constructores de configuración y mapeo de errores, mientras que las llamadas RPC en vivo de Vault/AWS/GCP requieren acceso de red a un punto final."
locale: "es"
canonicalId: "stdlib/security/secrets"
canonicalSha256: "37174ec209d8673f"
slug: "/es/docs/stdlib/security/secrets"
---

# `core.security.secrets` — almacenes de secretos {#core-security-secrets-secret-stores}

**Anillo 5.5 (`integration-client`) — Protocolo unificado `SecretStore` con clientes en Verum puro para Vault, AWS y GCP**

:::note{title="Transporte HTTPS en Verum puro y configuración"}

`VaultClient`, `AwsSecretsClient` y `GcpSecretsClient` están implementados en
Verum puro sobre `core.net.http1_client` (`Http1Client`) y TLS 1.3 en Verum
puro (`core.net.tls`), sin bibliotecas externas en C ni intrínsecos de host
sin implementar:

- **`VaultClient`** (`core.security.secrets.vault`) se comunica por HTTP/HTTPS
  con la dirección configurada en `VaultConfig.address`, con autenticación por
  Token, AppRole o JWT de Kubernetes, operaciones KV v2, cifrado/descifrado
  Transit y renovación de arrendamiento.
- **`AwsSecretsClient`** (`core.security.secrets.aws`) firma las peticiones con
  AWS SigV4 hacia `https://secretsmanager.<region>.amazonaws.com` (o
  `AWS_ENDPOINT_URL_SECRETSMANAGER` / `AWS_ENDPOINT_URL` para puntos finales
  locales).
- **`GcpSecretsClient`** (`core.security.secrets.gcp`) se comunica con
  `https://secretmanager.googleapis.com` (o `GCP_SECRET_MANAGER_ENDPOINT`)
  mediante tokens portadores OAuth2 a partir de una clave JSON de cuenta de
  servicio (aserción JWT RS256 en Verum puro), Application Default Credentials
  o un token portador explícito.

Dado que todos los métodos de cliente realizan E/S de red `async`, invocarlos
requiere un entorno de ejecución asíncrono activo y conectividad de red con el
punto final configurado (o un punto final local de pruebas).

:::


## Inicio rápido {#quick-start}

Construya manejadores versionados `SecretReference` y compare valores de `SecretVersion` y `SecretError` localmente sin contactar con un almacén de secretos remoto:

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

## ¿Por qué un módulo de secretos? {#why-a-secrets-module}

Toda aplicación del mundo real tiene secretos: contraseñas de bases de datos, tokens
de API, claves privadas TLS, secretos de cliente OAuth, claves de cifrado.
Vienen acompañados de requisitos no negociables:

1. **No en el código fuente.** No en Git. No en imágenes Docker. No en
   un `config.toml` distribuido con el binario.
2. **No en variables de entorno** — quedan expuestos a procesos hijos,
   pueden aparecer en `/proc/<pid>/environ` y son registrados por
   informes de fallos (*crash reporters*).
3. **Rotables.** Los secretos comprometidos se reemplazan. Su código debe
   recoger la rotación sin reiniciar.
4. **Auditados.** Quién accedió a qué secreto, cuándo y desde qué máquina.
5. **Con control de acceso.** Los servicios obtienen los secretos que necesitan y ningún
   otro.

La industria convergió en **almacenes externos de secretos**: Vault, AWS
Secrets Manager, GCP Secret Manager, Kubernetes Secrets (con controladores
CSI), 1Password Connect, …. Las aplicaciones obtienen los secretos al
arranque (o bajo demanda), nunca los almacenan en reposo y nunca los registran en logs.

## Qué proporciona este módulo {#what-this-module-provides}

- Un **protocolo unificado `SecretStore`** — `get`, `put`, `delete`,
  `list` — que abstrae los tres principales backends en la nube.
- **Errores tipados** — taxonomía uniforme `SecretError`; los errores
  específicos de backend (`VaultError`, …) se mapean al tipo compartido.
- **Backends:** HashiCorp Vault, AWS Secrets Manager, GCP Secret
  Manager.

La abstracción significa: escriba su aplicación contra `SecretStore`,
intercambie el backend concreto en la configuración. El despliegue multinube se convierte en
un detalle de configuración, no en un cambio de código.

## Tipos principales — `core.security.secrets.core_protocol` {#core-types-core-security-secrets-coreprotocol}

### `SecretError` {#secreterror}

`SecretError` implementa `Display`, `Debug`, `PartialEq` y `Eq`:

```verum
public type SecretError is
    | NotFound { public(in super) name: Text }
    | PermissionDenied(Text)                   // 403 / denegado por IAM
    | Unavailable(Text)                         // 5xx / red
    | AuthenticationFailed(Text)                // autenticación local faltante/caducada
    | Malformed(Text)                           // forma de carga útil incorrecta
    | RateLimited { public(in super) retry_after: Duration }     // el backend nos pidió retroceder
    | VersionNotFound { public(in super) name: Text, public(in super) version: SecretVersion }
    | CryptoError(Text)                         // falló el desenvuelto KMS / descifrado
    | Backend(Text);                            // genérico específico del backend
```

### `SecretVersion` {#secretversion}

`SecretVersion` implementa `Display`, `Debug`, `PartialEq`, `Eq` y `Clone`:

```verum
public type SecretVersion is
    | Latest
    | Number(UInt64)           // versión numérica de Vault KV v2
    | Stage(Text);             // VersionStage de AWS SecretsManager
```

`Latest` es casi siempre lo que desea. `Number` / `Stage` sirven para
fijar versiones históricas (compilaciones reproducibles, reversión).

### `SecretReference` {#secretreference}

```verum
public type SecretReference is {
    public(in super) name: Text,                // ruta específica del backend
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

### `Secret` — lo que recibe de vuelta {#secret-what-you-get-back}

```verum
public type Secret is {
    reference: SecretReference,
    data: List<Byte>,             // la carga útil
    metadata: Text,                // JSON opaco específico del backend
    created_at: Instant,
    expires_at: Instant,           // Instant.from_nanos(Int.MAX) si no caduca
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

### `SecretStore` — el protocolo {#secretstore-the-protocol}

```verum
public type SecretStore is protocol {
    async fn get(&self, reference: &SecretReference) -> Result<Secret, SecretError>;
    async fn put(&self, name: &Text, value: &[Byte]) -> Result<SecretVersion, SecretError>;
    async fn delete(&self, name: &Text) -> Result<(), SecretError>;
    async fn list(&self, prefix: &Text) -> Result<List<Text>, SecretError>;
    fn description(&self) -> Text;
};
```

Los tres clientes concretos (`VaultClient`, `AwsSecretsClient`,
`GcpSecretsClient`) implementan `SecretStore`.

---

## Backend — HashiCorp Vault {#backend-hashicorp-vault}

`core.security.secrets.vault`. Soporta el almacén KV v2 (el caso de uso más
común de Vault) con métodos de autenticación AppRole, Token y Kubernetes.

### Configuración {#configuration}

```verum
mount core.security.secrets.vault.{VaultConfig, VaultAuth, VaultClient};

public type VaultAuth is
    /// Token estático (desde env VAULT_TOKEN o explícito).
    | Token(Text)
    /// Inicio de sesión AppRole — intercambia (role_id, secret_id) por un token de cliente.
    /// `mount_path` es el punto de montaje de autenticación (por defecto "approle").
    | AppRole { public role_id: Text, public secret_id: Text, public mount_path: Text }
    /// Inicio de sesión de Kubernetes SA — intercambia el JWT del pod por un token de cliente.
    /// `jwt_path` suele ser
    /// `/var/run/secrets/kubernetes.io/serviceaccount/token`.
    /// `mount_path` es el punto de montaje de autenticación (por defecto "kubernetes").
    | Kubernetes { public role: Text, public jwt_path: Text, public mount_path: Text };

public type VaultConfig is {
    address: Text,               // "https://vault.internal:8200"
    namespace: Maybe<Text>,      // cabecera de espacio de nombres de Vault Enterprise
    auth: VaultAuth,
    kv_mount: Text,              // por defecto "secret"
    tls_skip_verify: Bool,       // nunca true en producción
    request_timeout: Duration,   // por defecto 30s
};

implement VaultConfig {
    public fn new(address: Text, auth: VaultAuth) -> VaultConfig;
    public fn with_namespace(mut self, ns: Text) -> VaultConfig;
    public fn with_kv_mount(mut self, mount_path: Text) -> VaultConfig;
    public fn with_tls_skip_verify(mut self, skip: Bool) -> VaultConfig;
}
```

### Cliente {#client}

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

// VaultClient implementa SecretStore (delegando mediante to_secret_error).
implement SecretStore for VaultClient { /* delega */ }
```

Llama a `renew_token` para extender el arrendamiento activo del token de
cliente contra `/v1/auth/token/renew-self`, y a `close` para limpiar el token
en caché y marcar la sesión como cerrada.

### Ejemplo rápido — obtener una contraseña de BD {#quick-example-fetch-a-db-password}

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

### Errores {#errors}

`VaultError` implementa `Display`, `Debug`, `PartialEq` y `Eq`:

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

Use `vault.to_secret_error(e: VaultError) -> SecretError` para unificar
en la taxonomía compartida cuando su código sea genérico sobre el almacén.

---

## Backend — AWS Secrets Manager {#backend-aws-secrets-manager}

`core.security.secrets.aws`. Usa AWS SigV4 sobre `core.net.http`;
las credenciales provienen del entorno, IMDSv2 (EC2/ECS/Fargate), IRSA
(EKS), un valor explícito `AwsCredentials` o una cadena que prueba
varios en orden.

### Configuración {#configuration-1}

```verum
mount core.security.secrets.aws.{
    AwsRegion, AwsCredentials, AwsCredentialProvider, AwsSecretsClient,
};

public type AwsRegion is { code: Text };   // p. ej. "us-east-1"

implement AwsRegion {
    public fn new(code: Text) -> AwsRegion;
    public fn code(&self) -> &Text;
    public fn us_east_1() -> AwsRegion;     // conveniencia
    public fn eu_west_1() -> AwsRegion;
}

// Los campos son privados; deriva `Eq` y `Clone`, y `Debug` renderiza `"AwsCredentials([redacted])"`.
// `AwsCredentials` actualmente no implementa puesta a cero en `Drop`.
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
    /// Credenciales estáticas (pruebas, configuración explícita).
    | Explicit(AwsCredentials)
    /// AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_SESSION_TOKEN.
    | Environment
    /// IMDSv2 en EC2 — rol de instancia / rol de tarea en ECS / Fargate.
    | InstanceMetadata
    /// IRSA — Roles de IAM de Kubernetes en EKS para Cuentas de Servicio.
    | IRSA
    /// Probar en orden; gana el primero que tenga éxito.
    | Chain(List<AwsCredentialProvider>);
```

### Cliente {#client-1}

```verum
public type AwsSecretsClient is { /* Http1Client, endpoint, region, state */ };

implement AwsSecretsClient {
    public async fn connect(
        region: AwsRegion,
        provider: AwsCredentialProvider,
    ) -> Result<AwsSecretsClient, SecretError>;

    /// Acepta un `SecretReference` completo para que la versión forme parte de
    /// la llamada — coincide directamente con la forma del protocolo SecretStore.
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
implement SecretStore for AwsSecretsClient { /* delega a los métodos anteriores */ }
```

### Ejemplo rápido {#quick-example}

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

### Notas {#notes}

- **IMDSv2** es obligatorio para EC2 — la v1 está obsoleta y
  carece de token de sesión. El proveedor `InstanceMetadata` usa v2.
- **IRSA** es la forma recomendada para que los pods de EKS asuman un rol de
  IAM mediante tokens SA proyectados.
- `Chain([Environment, InstanceMetadata])` es un patrón común —
  usar variables de entorno localmente, rol de instancia en producción, el mismo código.
- `AwsCredentials` está definido en `core.security.aws_credentials` (Anillo 5,
  compartido con la firma S3 SigV4) y es reexportado por
  `core.security.secrets.aws` y `core.security.secrets`.
- La asunción de roles entre cuentas (`AssumeRole`) no está incluida;
  configure el cliente con credenciales cuyo alcance ya corresponda a la
  cuenta de destino.

---

## Backend — GCP Secret Manager {#backend-gcp-secret-manager}

`core.security.secrets.gcp`. Autenticación con token portador OAuth2 mediante
credenciales predeterminadas de aplicación, un archivo JSON de cuenta de servicio o
un token portador explícito.

### Configuración {#configuration-2}

```verum
mount core.security.secrets.gcp.{GcpAuth, GcpSecretsClient};

public type GcpAuth is
    /// Ruta a un archivo de clave JSON de cuenta de servicio.
    | ServiceAccountJson(Text)
    /// Usar ADC — comprueba primero env GOOGLE_APPLICATION_CREDENTIALS,
    /// luego recurre al servidor de metadatos de GCP (169.254.169.254).
    | ApplicationDefault
    /// Token de acceso OAuth2 sin procesar (pruebas / suplantación local).
    | Bearer(Text);
```

### Cliente {#client-2}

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

// GcpSecretsClient implementa SecretStore.
implement SecretStore for GcpSecretsClient { /* delega */ }
```

### Ejemplo rápido {#quick-example-1}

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

## Uso genérico del protocolo `SecretStore` {#using-the-secretstore-protocol-generically}

Escriba su aplicación contra el protocolo; elija el backend en el
código de conexión:

```verum
async fn load_database_password<S: SecretStore>(
    store: &S,
) -> Result<Text, SecretError> {
    let secret = store.get(&SecretReference.latest("db/password")).await?;
    secret.as_text()
}

// En main / código de conexión — despacha estáticamente por backend:
let db_password = if cfg.prod {
    let store = VaultClient.connect(prod_vault_cfg).await.map_err(to_secret_error)?;
    load_database_password(&store).await?
} else {
    let store = AwsSecretsClient.connect(region, AwsCredentialProvider.Environment).await?;
    load_database_password(&store).await?
};
```

---

## Mejores prácticas {#best-practices}

### Obtener una vez, rotar al caducar {#fetch-once-rotate-on-expiry}

NO obtenga el secreto en cada solicitud. Almacene en caché el secreto con su
`expires_at`; vuelva a obtenerlo cuando falten `< 10 minutes` para la caducidad en caché.

```verum
type CachedSecret is {
    value: Secret,
    refresh_at: Instant,         // 10 min antes de expires_at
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

### Poner a cero los búferes derivados al liberar {#zeroise-on-drop}

`Secret` mantiene privados sus campos de carga útil (expuestos en modo de solo lectura mediante `secret.data()`, `secret.as_text()` y `secret.reference()`). Siempre que su código copie material secreto en un búfer mutable de bytes o en una estructura de clave, limpie la porción (*slice*) con `core.subtle.zeroize.secure_zero(&mut [Byte])` al terminar:

```verum
mount core.subtle.zeroize.secure_zero;

type DerivedKey is { bytes: [Byte; 32] };

implement Drop for DerivedKey {
    fn drop(&mut self) {
        secure_zero(&mut self.bytes[..]);
    }
}
```

### Nunca registrar secretos en logs {#never-log-secrets}

El tipo `Secret` no implementa `Debug`. Si necesita un
identificador apto para logs, registre los metadatos de la **referencia** (`secret.reference()`)
en lugar de `secret.data()` o `secret.as_text()`.

### Rotar secretos, rotar accesos {#rotate-secrets-rotate-access}

Un secreto almacenado en Vault es solo tan seguro como el proceso que puede
leerlo. Aplique ACLs de mínimo privilegio: «la API de facturación puede leer
`kv/prod/db/billing-password`, nada más». Revoque el acceso cuando un
miembro del equipo se marche.

### Separar los secretos de la configuración {#separate-secrets-from-configuration}

Los secretos pertenecen a un almacén de secretos. La configuración **no secreta**
(tiempos de espera, banderas de características, URLs de puntos finales) pertenece a un archivo de configuración,
a `verum.toml` o a un servicio de configuración. Mezclar ambos dificulta la
auditoría.

### Backends de desarrollo / pruebas {#dev-test-backends}

No se incluye ningún almacén simulado en memoria integrado en `core.security.secrets`.
Para pruebas locales, apunte los clientes a un servidor Vault de desarrollo local
(`vault server -dev`), configure `AWS_ENDPOINT_URL_SECRETSMANAGER` /
`GCP_SECRET_MANAGER_ENDPOINT`, o proporcione un tipo definido por la prueba que
implemente `SecretStore`.

---

## Disposición de archivos {#file-layout}

| Archivo | Función |
|---|---|
| `core/security/secrets/core_protocol.vr` | Protocolo `SecretStore`, `Secret`, `SecretError` |
| `core/security/secrets/aws.vr` | Cliente de AWS Secrets Manager |
| `core/security/secrets/gcp.vr` | Cliente de GCP Secret Manager |
| `core/security/secrets/vault.vr` | Cliente de HashiCorp Vault (KV v2) |
| `core/security/secrets/mod.vr` | Reexportaciones públicas |

## Módulos relacionados {#related-modules}

- [`core.security.spiffe`](/es/docs/stdlib/security/spiffe) — identidad de cargas
  de trabajo; a menudo el método de autenticación para Vault (autenticación de Kubernetes mediante
  el token SA proyectado).
- [`core.security.aead`](/es/docs/stdlib/security/aead) — para cifrar
  secretos de corta duración en reposo si los almacena en caché fuera del almacén.

## Referencias {#references}

- [HashiCorp Vault — API KV v2](https://developer.hashicorp.com/vault/api-docs/secret/kv/kv-v2)
- [API de AWS Secrets Manager](https://docs.aws.amazon.com/secretsmanager/latest/apireference/)
- [API de GCP Secret Manager](https://cloud.google.com/secret-manager/docs/apis)
- [OWASP — Hoja de referencia de gestión de secretos](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
