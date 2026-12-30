---
sidebar_position: 11
title: "secrets — Vault / cofres de segredos em nuvem"
description: "Protocolo unificado SecretStore com backends para AWS Secrets Manager, GCP Secret Manager e HashiCorp Vault."
status: partial
status_detail: "Ring 5.5 (integration-client); o tipo compartilhado AwsCredentials reside em core.security.aws_credentials (Ring 5). core-tests/security/secrets/{core_protocol, aws, gcp, vault} e core-tests/security/aws_credentials passam sob o interpretador para protocolo, região, autenticação, construtores de configuração e mapeamento de erros, enquanto chamadas RPC ao vivo de Vault/AWS/GCP exigem acesso de rede a um endpoint."
locale: "pt-br"
canonicalId: "stdlib/security/secrets"
canonicalSha256: "37174ec209d8673f"
slug: "/pt-br/docs/stdlib/security/secrets"
---

# `core.security.secrets` — cofres de segredos {#core-security-secrets-secret-stores}

**Ring 5.5 (`integration-client`) — Protocolo unificado `SecretStore` com clientes Vault, AWS e GCP em Verum puro**

:::note{title="Transporte HTTPS em Verum puro e configuração"}

`VaultClient`, `AwsSecretsClient` e `GcpSecretsClient` são implementados em
Verum puro sobre `core.net.http1_client` (`Http1Client`) e TLS 1.3 em Verum puro
(`core.net.tls`), sem bibliotecas C externas nem intrínsecas de host
não implementadas:

- **`VaultClient`** (`core.security.secrets.vault`) comunica-se via HTTP/HTTPS com o
  `VaultConfig.address` configurado usando autenticação por Token, AppRole ou JWT do
  Kubernetes, operações KV v2, cifragem/decifragem Transit e renovação de lease.
- **`AwsSecretsClient`** (`core.security.secrets.aws`) assina requisições com AWS
  SigV4 contra `https://secretsmanager.<region>.amazonaws.com` (ou
  `AWS_ENDPOINT_URL_SECRETSMANAGER` / `AWS_ENDPOINT_URL` para endpoints locais).
- **`GcpSecretsClient`** (`core.security.secrets.gcp`) comunica-se com
  `https://secretmanager.googleapis.com` (ou `GCP_SECRET_MANAGER_ENDPOINT`)
  usando tokens portadores (bearer) OAuth2 de uma chave JSON de conta de serviço (asserção
  JWT RS256 em Verum puro), Application Default Credentials ou um token portador explícito.

Como todo método de cliente executa E/S de rede `async`, chamá-los requer
um runtime assíncrono ativo e acesso de rede ao endpoint configurado (ou a um
endpoint de teste local).

:::


## Início rápido {#quick-start}

Construa handles versionados `SecretReference` e compare valores de `SecretVersion` e `SecretError` localmente sem contatar um cofre de segredos remoto:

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

## Por que um módulo de segredos? {#why-a-secrets-module}

Toda aplicação do mundo real possui segredos: senhas de banco de dados, tokens
de API, chaves privadas TLS, segredos de cliente OAuth, chaves de criptografia.
Eles vêm com requisitos inegociáveis:

1. **Não no código-fonte.** Não no Git. Não em imagens Docker. Não em
   um `config.toml` distribuído junto com o binário.
2. **Não em variáveis de ambiente** — elas ficam expostas a processos
   filhos, podem aparecer em `/proc/<pid>/environ`, acabam registradas por
   coletores de falhas (crash reporters).
3. **Rotacionáveis.** Segredos comprometidos são substituídos. Seu código precisa
   absorver a rotação sem reinicialização.
4. **Auditados.** Quem acessou qual segredo, quando, a partir de qual máquina.
5. **Com controle de acesso.** Os serviços obtêm os segredos de que precisam e nenhum
   outro.

A indústria convergiu para **cofres de segredos externos**: Vault, AWS
Secrets Manager, GCP Secret Manager, Kubernetes Secrets (com drivers
CSI), 1Password Connect, …. As aplicações buscam segredos na
inicialização (ou sob demanda), nunca os armazenam em repouso, nunca os registram em log.

## O que este módulo oferece {#what-this-module-provides}

- Um **protocolo unificado `SecretStore`** — `get`, `put`, `delete`,
  `list` — que abstrai os três principais backends em nuvem.
- **Erros tipados** — taxonomia uniforme `SecretError`; erros específicos de
  backend (`VaultError`, …) mapeiam para o tipo compartilhado.
- **Backends:** HashiCorp Vault, AWS Secrets Manager, GCP Secret
  Manager.

A abstração significa: escreva sua aplicação contra `SecretStore`,
troque o backend concreto na configuração. A implantação multinuvem torna-se
um detalhe de configuração, não uma mudança de código.

## Tipos centrais — `core.security.secrets.core_protocol` {#core-types-core-security-secrets-coreprotocol}

### `SecretError` {#secreterror}

`SecretError` implementa `Display`, `Debug`, `PartialEq` e `Eq`:

```verum
public type SecretError is
    | NotFound { public(in super) name: Text }
    | PermissionDenied(Text)                   // 403 / IAM negado
    | Unavailable(Text)                         // 5xx / rede
    | AuthenticationFailed(Text)                // autenticação local ausente/expirada
    | Malformed(Text)                           // formato de payload inválido
    | RateLimited { public(in super) retry_after: Duration }     // o backend pediu para aguardarmos
    | VersionNotFound { public(in super) name: Text, public(in super) version: SecretVersion }
    | CryptoError(Text)                         // falha ao desempacotar/decifrar via KMS
    | Backend(Text);                            // genérico específico do backend
```

### `SecretVersion` {#secretversion}

`SecretVersion` implementa `Display`, `Debug`, `PartialEq`, `Eq` e `Clone`:

```verum
public type SecretVersion is
    | Latest
    | Number(UInt64)           // Versão numérica KV v2 do Vault
    | Stage(Text);             // VersionStage do AWS SecretsManager
```

`Latest` é quase sempre o que você quer. `Number` / `Stage` servem para
fixar versões históricas (builds reproduzíveis, rollback).

### `SecretReference` {#secretreference}

```verum
public type SecretReference is {
    public(in super) name: Text,                // caminho específico do backend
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

### `Secret` — o que você recebe de volta {#secret-what-you-get-back}

```verum
public type Secret is {
    reference: SecretReference,
    data: List<Byte>,             // o payload
    metadata: Text,                // JSON opaco específico do backend
    created_at: Instant,
    expires_at: Instant,           // Instant.from_nanos(Int.MAX) se não expirar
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

### `SecretStore` — o protocolo {#secretstore-the-protocol}

```verum
public type SecretStore is protocol {
    async fn get(&self, reference: &SecretReference) -> Result<Secret, SecretError>;
    async fn put(&self, name: &Text, value: &[Byte]) -> Result<SecretVersion, SecretError>;
    async fn delete(&self, name: &Text) -> Result<(), SecretError>;
    async fn list(&self, prefix: &Text) -> Result<List<Text>, SecretError>;
    fn description(&self) -> Text;
};
```

Todos os três clientes concretos (`VaultClient`, `AwsSecretsClient`,
`GcpSecretsClient`) implementam `SecretStore`.

---

## Backend — HashiCorp Vault {#backend-hashicorp-vault}

`core.security.secrets.vault`. Suporta o cofre KV v2 (o caso de uso mais
comum do Vault) com métodos de autenticação AppRole, Token e
Kubernetes.

### Configuração {#configuration}

```verum
mount core.security.secrets.vault.{VaultConfig, VaultAuth, VaultClient};

public type VaultAuth is
    /// Token estático (da variável de ambiente VAULT_TOKEN ou explícito).
    | Token(Text)
    /// Login AppRole — troca (role_id, secret_id) por um token de cliente.
    /// `mount_path` é o ponto de montagem de auth (padrão "approle").
    | AppRole { public role_id: Text, public secret_id: Text, public mount_path: Text }
    /// Login SA do Kubernetes — troca o JWT do pod por um token de cliente.
    /// `jwt_path` é tipicamente
    /// `/var/run/secrets/kubernetes.io/serviceaccount/token`.
    /// `mount_path` é o ponto de montagem de auth (padrão "kubernetes").
    | Kubernetes { public role: Text, public jwt_path: Text, public mount_path: Text };

public type VaultConfig is {
    address: Text,               // "https://vault.internal:8200"
    namespace: Maybe<Text>,      // Cabeçalho de namespace do Vault Enterprise
    auth: VaultAuth,
    kv_mount: Text,              // padrão "secret"
    tls_skip_verify: Bool,       // nunca true em produção
    request_timeout: Duration,   // padrão 30s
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
public type VaultClient is { /* Http1Client, estado da sessão, configuração */ };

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

// VaultClient implementa SecretStore (delegando via to_secret_error).
implement SecretStore for VaultClient { /* delega */ }
```

Chame `renew_token` para estender o lease do token de cliente ativo em
`/v1/auth/token/renew-self`, e `close` para limpar o token em cache e marcar
a sessão como encerrada.

### Exemplo rápido — buscar uma senha de banco de dados {#quick-example-fetch-a-db-password}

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

### Erros {#errors}

`VaultError` implementa `Display`, `Debug`, `PartialEq` e `Eq`:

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
na taxonomia compartilhada quando seu código for genérico sobre o cofre.

---

## Backend — AWS Secrets Manager {#backend-aws-secrets-manager}

`core.security.secrets.aws`. Usa AWS SigV4 sobre `core.net.http`;
as credenciais vêm do ambiente, IMDSv2 (EC2/ECS/Fargate), IRSA
(EKS), de um valor explícito `AwsCredentials` ou de uma cadeia que tenta
várias opções em ordem.

### Configuração {#configuration-1}

```verum
mount core.security.secrets.aws.{
    AwsRegion, AwsCredentials, AwsCredentialProvider, AwsSecretsClient,
};

public type AwsRegion is { code: Text };   // ex. "us-east-1"

implement AwsRegion {
    public fn new(code: Text) -> AwsRegion;
    public fn code(&self) -> &Text;
    public fn us_east_1() -> AwsRegion;     // conveniência
    public fn eu_west_1() -> AwsRegion;
}

// Os campos são privados; deriva `Eq` e `Clone`, e `Debug` exibe `"AwsCredentials([redacted])"`.
// `AwsCredentials` atualmente não implementa zeroização em `Drop`.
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
    /// Credenciais estáticas (testes, configuração explícita).
    | Explicit(AwsCredentials)
    /// AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_SESSION_TOKEN.
    | Environment
    /// IMDSv2 no EC2 — papel da instância / papel da tarefa no ECS / Fargate.
    | InstanceMetadata
    /// IRSA — IAM Roles for Service Accounts no Kubernetes EKS.
    | IRSA
    /// Tenta em ordem; o primeiro que tiver sucesso vence.
    | Chain(List<AwsCredentialProvider>);
```

### Cliente {#client-1}

```verum
public type AwsSecretsClient is { /* Http1Client, endpoint, região, estado */ };

implement AwsSecretsClient {
    public async fn connect(
        region: AwsRegion,
        provider: AwsCredentialProvider,
    ) -> Result<AwsSecretsClient, SecretError>;

    /// Aceita um `SecretReference` completo para que a versão faça parte
    /// da chamada — corresponde diretamente ao formato do protocolo SecretStore.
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
implement SecretStore for AwsSecretsClient { /* delega para os métodos acima */ }
```

### Exemplo rápido {#quick-example}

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

### Observações {#notes}

- **IMDSv2** é obrigatório para EC2 — a v1 foi descontinuada e
  não possui token de sessão. O provedor `InstanceMetadata` usa v2.
- **IRSA** é a forma recomendada para pods EKS assumirem um papel IAM
  por meio de tokens de SA projetados.
- `Chain([Environment, InstanceMetadata])` é um padrão comum —
  use variáveis de ambiente localmente, papel da instância em produção, mesmo código.
- `AwsCredentials` é definido em `core.security.aws_credentials` (Ring 5,
  compartilhado com a assinatura S3 SigV4) e reexportado por
  `core.security.secrets.aws` e `core.security.secrets`.
- A assunção de papel entre contas (`AssumeRole`) não está incluída;
  configure o cliente com credenciais já restritas ao escopo da conta
  de destino.

---

## Backend — GCP Secret Manager {#backend-gcp-secret-manager}

`core.security.secrets.gcp`. Autenticação por token portador OAuth2 via
Application Default Credentials, um arquivo JSON de conta de serviço ou
um token portador explícito.

### Configuração {#configuration-2}

```verum
mount core.security.secrets.gcp.{GcpAuth, GcpSecretsClient};

public type GcpAuth is
    /// Caminho para um arquivo de chave JSON de conta de serviço.
    | ServiceAccountJson(Text)
    /// Usa ADC — verifica a variável GOOGLE_APPLICATION_CREDENTIALS primeiro,
    /// e depois recorre ao servidor de metadados do GCP (169.254.169.254).
    | ApplicationDefault
    /// Token de acesso OAuth2 bruto (testes / personificação local).
    | Bearer(Text);
```

### Cliente {#client-2}

```verum
public type GcpSecretsClient is { /* Http1Client, base_url, projeto, estado */ };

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

### Exemplo rápido {#quick-example-1}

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

## Usando o protocolo `SecretStore` genericamente {#using-the-secretstore-protocol-generically}

Escreva sua aplicação contra o protocolo; escolha o backend no
código de conexão (wiring):

```verum
async fn load_database_password<S: SecretStore>(
    store: &S,
) -> Result<Text, SecretError> {
    let secret = store.get(&SecretReference.latest("db/password")).await?;
    secret.as_text()
}

// Em main / wiring — despache estaticamente por backend:
let db_password = if cfg.prod {
    let store = VaultClient.connect(prod_vault_cfg).await.map_err(to_secret_error)?;
    load_database_password(&store).await?
} else {
    let store = AwsSecretsClient.connect(region, AwsCredentialProvider.Environment).await?;
    load_database_password(&store).await?
};
```

---

## Boas práticas {#best-practices}

### Buscar uma vez, rotacionar ao expirar {#fetch-once-rotate-on-expiry}

NÃO busque a cada requisição. Armazene o segredo em cache com seu
`expires_at`; busque novamente quando o cache estiver a `< 10 minutes` da expiração.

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

### Zerar buffers derivados ao descartar {#zeroise-on-drop}

`Secret` mantém seus campos de carga útil privados (expostos somente para leitura através de `secret.data()`, `secret.as_text()` e `secret.reference()`). Sempre que seu código copiar material secreto para um buffer de bytes mutável ou struct de chave, limpe a fatia com `core.subtle.zeroize.secure_zero(&mut [Byte])` ao terminar:

```verum
mount core.subtle.zeroize.secure_zero;

type DerivedKey is { bytes: [Byte; 32] };

implement Drop for DerivedKey {
    fn drop(&mut self) {
        secure_zero(&mut self.bytes[..]);
    }
}
```

### Nunca registrar segredos em log {#never-log-secrets}

O tipo `Secret` não implementa `Debug`. Se você precisar de um
identificador seguro para logs, registre os metadados de **referência** (`secret.reference()`)
em vez de `secret.data()` ou `secret.as_text()`.

### Rotacionar segredos, rotacionar acessos {#rotate-secrets-rotate-access}

Um segredo armazenado no Vault é tão seguro quanto o processo que consegue
lê-lo. Aplique ACLs de privilégio mínimo: «a API de cobrança pode ler
`kv/prod/db/billing-password`, nada mais». Revogue o acesso quando um
membro da equipe sair.

### Separar segredos da configuração {#separate-secrets-from-configuration}

Segredos pertencem a um cofre de segredos. Configurações **não secretas**
(timeouts, feature flags, URLs de endpoints) pertencem a um arquivo de configuração,
`verum.toml`, ou a um serviço de configuração. Misturar ambos dificulta a
auditoria.

### Backends de desenvolvimento / teste {#dev-test-backends}

Nenhum mock em memória integrado acompanha `core.security.secrets`.
Para testes locais, aponte os clientes para um servidor Vault dev local
(`vault server -dev`), configure `AWS_ENDPOINT_URL_SECRETSMANAGER` /
`GCP_SECRET_MANAGER_ENDPOINT`, ou forneça um tipo definido no teste que
implemente `SecretStore`.

---

## Estrutura de arquivos {#file-layout}

| Arquivo | Papel |
|---|---|
| `core/security/secrets/core_protocol.vr` | Protocolo `SecretStore`, `Secret`, `SecretError` |
| `core/security/secrets/aws.vr` | Cliente AWS Secrets Manager |
| `core/security/secrets/gcp.vr` | Cliente GCP Secret Manager |
| `core/security/secrets/vault.vr` | Cliente HashiCorp Vault (KV v2) |
| `core/security/secrets/mod.vr` | Reexportações públicas |

## Módulos relacionados {#related-modules}

- [`core.security.spiffe`](/pt-br/docs/stdlib/security/spiffe) — identidade
  de carga de trabalho; frequentemente o método de autenticação para o Vault (autenticação Kubernetes via
  o token de SA projetado).
- [`core.security.aead`](/pt-br/docs/stdlib/security/aead) — para cifrar
  segredos de curta duração em repouso caso você os armazene em cache fora do cofre.

## Referências {#references}

- [HashiCorp Vault — KV v2 API](https://developer.hashicorp.com/vault/api-docs/secret/kv/kv-v2)
- [AWS Secrets Manager API](https://docs.aws.amazon.com/secretsmanager/latest/apireference/)
- [GCP Secret Manager API](https://cloud.google.com/secret-manager/docs/apis)
- [OWASP — Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
