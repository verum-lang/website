---
sidebar_position: 11
title: "secrets — magasins de secrets Vault / cloud"
description: "Protocole unifié SecretStore avec les backends AWS Secrets Manager, GCP Secret Manager et HashiCorp Vault."
status: partial
status_detail: "Anneau 5.5 (client d’intégration) ; le type partagé AwsCredentials vit dans core.security.aws_credentials (Anneau 5). core-tests/security/secrets/{core_protocol, aws, gcp, vault} et core-tests/security/aws_credentials réussissent sous l’interpréteur pour le protocole, la région, l’authentification, les constructeurs de configuration et le mappage d’erreurs, tandis que les appels RPC Vault/AWS/GCP en direct nécessitent un accès réseau à un point de terminaison."
locale: "fr"
canonicalId: "stdlib/security/secrets"
canonicalSha256: "37174ec209d8673f"
slug: "/fr/docs/stdlib/security/secrets"
---

# `core.security.secrets` — magasins de secrets {#core-security-secrets-secret-stores}

**Anneau 5.5 (`integration-client`) — Protocole unifié `SecretStore` avec clients Vault, AWS et GCP en Verum pur**

:::note{title="Transport HTTPS en Verum pur et configuration"}

`VaultClient`, `AwsSecretsClient` et `GcpSecretsClient` sont implémentés en
Verum pur au-dessus de `core.net.http1_client` (`Http1Client`) et de TLS 1.3 en
Verum pur (`core.net.tls`), sans bibliothèques C externes ni intrinsèques hôtes
non implémentés :

- **`VaultClient`** (`core.security.secrets.vault`) communique en HTTP/HTTPS
  avec l’adresse configurée dans `VaultConfig.address`, avec authentification
  par jeton, AppRole ou JWT Kubernetes, opérations KV v2, chiffrement/déchiffrement
  Transit et renouvellement de bail.
- **`AwsSecretsClient`** (`core.security.secrets.aws`) signe les requêtes avec
  AWS SigV4 vers `https://secretsmanager.<region>.amazonaws.com` (ou
  `AWS_ENDPOINT_URL_SECRETSMANAGER` / `AWS_ENDPOINT_URL` pour des points de
  terminaison locaux).
- **`GcpSecretsClient`** (`core.security.secrets.gcp`) communique avec
  `https://secretmanager.googleapis.com` (ou `GCP_SECRET_MANAGER_ENDPOINT`) à
  l’aide de jetons bearer OAuth2 issus d’une clé JSON de compte de service
  (assertion JWT RS256 en Verum pur), des Application Default Credentials ou
  d’un jeton bearer explicite.

Comme chaque méthode cliente effectue des E/S réseau `async`, son appel exige
un runtime asynchrone actif et un accès réseau vers le point de terminaison
configuré (ou un point de terminaison de test local).

:::


## Démarrage rapide {#quick-start}

Construisez des descripteurs `SecretReference` versionnés et comparez des valeurs `SecretVersion` et `SecretError` localement sans contacter de magasin de secrets distant :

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

## Pourquoi un module de secrets ? {#why-a-secrets-module}

Toute application réelle manipule des secrets : mots de passe de bases de données, jetons d’API, clés privées TLS, secrets clients OAuth, clés de chiffrement. Ils s’accompagnent d’exigences non négociables :

1. **Absents du code source.** Absents de Git. Absents des images Docker. Absents d’un `config.toml` livré avec le binaire.
2. **Absents des variables d’environnement** — elles sont exposées aux processus enfants, peuvent apparaître dans `/proc/<pid>/environ` et sont journalisées par les rapports de plantage.
3. **Renouvelables par rotation.** Les secrets compromis sont remplacés. Votre code doit prendre en compte la rotation sans redémarrage.
4. **Audités.** Qui a accédé à quel secret, quand et depuis quelle machine.
5. **Contrôlés par accès.** Les services obtiennent les secrets dont ils ont besoin et aucun autre.

L’industrie a convergé vers des **magasins de secrets externes** : Vault, AWS Secrets Manager, GCP Secret Manager, Kubernetes Secrets (avec pilotes CSI), 1Password Connect, …. Les applications récupèrent les secrets au démarrage (ou à la demande), ne les stockent jamais au repos et ne les journalisent jamais.

## Ce que fournit ce module {#what-this-module-provides}

- Un **protocole unifié `SecretStore`** — `get`, `put`, `delete`, `list` — qui fait abstraction des trois principaux backends cloud.
- Des **erreurs typées** — une taxonomie uniforme `SecretError` ; les erreurs propres aux backends (`VaultError`, …) se convertissent vers le type partagé.
- **Backends :** HashiCorp Vault, AWS Secrets Manager, GCP Secret Manager.

Cette abstraction signifie : écrivez votre application contre `SecretStore`, changez de backend concret dans la configuration. Le déploiement multi-cloud devient un détail de configuration, et non une modification du code.

## Types fondamentaux — `core.security.secrets.core_protocol` {#core-types-core-security-secrets-coreprotocol}

### `SecretError` {#secreterror}

`SecretError` implémente `Display`, `Debug`, `PartialEq` et `Eq` :

```verum
public type SecretError is
    | NotFound { public(in super) name: Text }
    | PermissionDenied(Text)                   // 403 / refus IAM
    | Unavailable(Text)                         // 5xx / réseau
    | AuthenticationFailed(Text)                // auth locale manquante/expirée
    | Malformed(Text)                           // format de charge utile invalide
    | RateLimited { public(in super) retry_after: Duration }     // le backend demande de temporiser
    | VersionNotFound { public(in super) name: Text, public(in super) version: SecretVersion }
    | CryptoError(Text)                         // échec KMS unwrap / déchiffrement
    | Backend(Text);                            // fourre-tout spécifique au backend
```

### `SecretVersion` {#secretversion}

`SecretVersion` implémente `Display`, `Debug`, `PartialEq`, `Eq` et `Clone` :

```verum
public type SecretVersion is
    | Latest
    | Number(UInt64)           // version numérique Vault KV v2
    | Stage(Text);             // AWS SecretsManager VersionStage
```

`Latest` est presque toujours ce que vous voulez. `Number` / `Stage` servent à épingler des versions historiques (compilations reproductibles, retour en arrière).

### `SecretReference` {#secretreference}

```verum
public type SecretReference is {
    public(in super) name: Text,                // chemin spécifique au backend
    public(in super) version: SecretVersion,
};

implement SecretReference {
    public fn latest(name: Text) -> SecretReference;
    public fn at(name: Text, version: SecretVersion) -> SecretReference;
    public fn name(&self) -> &Text;
    public fn version(&self) -> &SecretVersion;
}
```

`SecretReference` implémente `Clone`.

### `Secret` — ce que vous récupérez {#secret-what-you-get-back}

```verum
public type Secret is {
    reference: SecretReference,
    data: List<Byte>,             // la charge utile
    metadata: Text,                // JSON opaque spécifique au backend
    created_at: Instant,
    expires_at: Instant,           // Instant.from_nanos(Int.MAX) si sans expiration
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

### `SecretStore` — le protocole {#secretstore-the-protocol}

```verum
public type SecretStore is protocol {
    async fn get(&self, reference: &SecretReference) -> Result<Secret, SecretError>;
    async fn put(&self, name: &Text, value: &[Byte]) -> Result<SecretVersion, SecretError>;
    async fn delete(&self, name: &Text) -> Result<(), SecretError>;
    async fn list(&self, prefix: &Text) -> Result<List<Text>, SecretError>;
    fn description(&self) -> Text;
};
```

Les trois clients concrets (`VaultClient`, `AwsSecretsClient`, `GcpSecretsClient`) implémentent `SecretStore`.

---

## Backend — HashiCorp Vault {#backend-hashicorp-vault}

`core.security.secrets.vault`. Prend en charge le magasin KV v2 (le cas d’usage Vault le plus courant) avec les méthodes d’authentification AppRole, Token et Kubernetes.

### Configuration {#configuration}

```verum
mount core.security.secrets.vault.{VaultConfig, VaultAuth, VaultClient};

public type VaultAuth is
    /// Jeton statique (depuis la var. env VAULT_TOKEN ou explicite).
    | Token(Text)
    /// Connexion AppRole — échange (role_id, secret_id) contre un jeton client.
    /// `mount_path` est le point de montage auth ("approle" par défaut).
    | AppRole { public role_id: Text, public secret_id: Text, public mount_path: Text }
    /// Connexion SA Kubernetes — échange le JWT du pod contre un jeton client.
    /// `jwt_path` est typiquement
    /// `/var/run/secrets/kubernetes.io/serviceaccount/token`.
    /// `mount_path` est le point de montage auth ("kubernetes" par défaut).
    | Kubernetes { public role: Text, public jwt_path: Text, public mount_path: Text };

public type VaultConfig is {
    address: Text,               // "https://vault.internal:8200"
    namespace: Maybe<Text>,      // en-tête d'espace de noms Vault Enterprise
    auth: VaultAuth,
    kv_mount: Text,              // "secret" par défaut
    tls_skip_verify: Bool,       // jamais true en production
    request_timeout: Duration,   // 30s par défaut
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

// VaultClient implémente SecretStore (en déléguant via to_secret_error).
implement SecretStore for VaultClient { /* délègue */ }
```

Appelez `renew_token` pour prolonger le bail du jeton client actif sur
`/v1/auth/token/renew-self`, et `close` pour effacer le jeton mis en cache et
marquer la session comme fermée.

### Exemple rapide — récupérer un mot de passe de base de données {#quick-example-fetch-a-db-password}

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

### Erreurs {#errors}

`VaultError` implémente `Display`, `Debug`, `PartialEq` et `Eq` :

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

Utilisez `vault.to_secret_error(e: VaultError) -> SecretError` pour unifier vers la taxonomie partagée lorsque votre code est générique sur le magasin.

---

## Backend — AWS Secrets Manager {#backend-aws-secrets-manager}

`core.security.secrets.aws`. Utilise AWS SigV4 sur `core.net.http` ; les justificatifs proviennent de l’environnement, d’IMDSv2 (EC2/ECS/Fargate), d’IRSA (EKS), d’une valeur explicite `AwsCredentials`, ou d’une chaîne qui en essaie plusieurs dans l’ordre.

### Configuration {#configuration-1}

```verum
mount core.security.secrets.aws.{
    AwsRegion, AwsCredentials, AwsCredentialProvider, AwsSecretsClient,
};

public type AwsRegion is { code: Text };   // ex. "us-east-1"

implement AwsRegion {
    public fn new(code: Text) -> AwsRegion;
    public fn code(&self) -> &Text;
    public fn us_east_1() -> AwsRegion;     // utilitaire
    public fn eu_west_1() -> AwsRegion;
}

// Les champs sont privés ; dérive `Eq` et `Clone`, et `Debug` affiche `"AwsCredentials([redacted])"`.
// `AwsCredentials` n’implémente pas actuellement la mise à zéro dans `Drop`.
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
    /// Justificatifs statiques (tests, configuration explicite).
    | Explicit(AwsCredentials)
    /// AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_SESSION_TOKEN.
    | Environment
    /// IMDSv2 sur EC2 — rôle d'instance / rôle de tâche sur ECS / Fargate.
    | InstanceMetadata
    /// IRSA — rôles IAM EKS Kubernetes pour les comptes de service.
    | IRSA
    /// Essayer dans l'ordre ; le premier qui réussit l'emporte.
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

    /// Accepte un `SecretReference` complet afin que la version fasse partie
    /// de l'appel — correspond directement à la forme du protocole SecretStore.
    public async fn get_secret_value(&self, reference: &SecretReference)
        -> Result<Secret, SecretError>;

    public async fn put_secret_value(&self, name: &Text, value: &[Byte])
        -> Result<SecretVersion, SecretError>;

    public async fn delete_secret(&self, name: &Text, recovery_window: Duration)
        -> Result<(), SecretError>;

    public async fn list_secrets(&self, prefix: &Text) -> Result<List<Text>, SecretError>;

    public async fn close(&self) -> Result<(), SecretError>;
}

// AwsSecretsClient implémente SecretStore :
implement SecretStore for AwsSecretsClient { /* délègue aux méthodes ci-dessus */ }
```

### Exemple rapide {#quick-example}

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

### Notes {#notes}

- **IMDSv2** est obligatoire pour EC2 — la v1 est dépréciée et dépourvue de jeton de session. Le fournisseur `InstanceMetadata` utilise la v2.
- **IRSA** est la méthode recommandée pour permettre aux pods EKS d’endosser un rôle IAM via des jetons de compte de service projetés.
- `Chain([Environment, InstanceMetadata])` est un schéma courant — utiliser des variables d’environnement en local, un rôle d’instance en production, avec le même code.
- `AwsCredentials` est défini dans `core.security.aws_credentials` (Anneau 5,
  partagé avec la signature S3 SigV4) et réexporté par
  `core.security.secrets.aws` et `core.security.secrets`.
- La prise de rôle inter-comptes (`AssumeRole`) n’est pas incluse ; configurez
  le client avec des justificatifs déjà limités au compte cible.

---

## Backend — GCP Secret Manager {#backend-gcp-secret-manager}

`core.security.secrets.gcp`. Authentification par jeton porteur OAuth2 via les justificatifs par défaut de l’application (ADC), un fichier JSON de compte de service, ou un jeton porteur explicite.

### Configuration {#configuration-2}

```verum
mount core.security.secrets.gcp.{GcpAuth, GcpSecretsClient};

public type GcpAuth is
    /// Chemin vers un fichier de clé JSON de compte de service.
    | ServiceAccountJson(Text)
    /// Utiliser ADC — vérifie d'abord la var. env GOOGLE_APPLICATION_CREDENTIALS,
    /// puis se rabat sur le serveur de métadonnées GCP (169.254.169.254).
    | ApplicationDefault
    /// Jeton d'accès OAuth2 brut (tests / usurpation d'identité locale).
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

// GcpSecretsClient implémente SecretStore.
implement SecretStore for GcpSecretsClient { /* délègue */ }
```

### Exemple rapide {#quick-example-1}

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

## Utiliser le protocole `SecretStore` de manière générique {#using-the-secretstore-protocol-generically}

Écrivez votre application contre le protocole ; choisissez le backend dans le code de câblage :

```verum
async fn load_database_password<S: SecretStore>(
    store: &S,
) -> Result<Text, SecretError> {
    let secret = store.get(&SecretReference.latest("db/password")).await?;
    secret.as_text()
}

// Dans main / le câblage — répartition statique par backend :
let db_password = if cfg.prod {
    let store = VaultClient.connect(prod_vault_cfg).await.map_err(to_secret_error)?;
    load_database_password(&store).await?
} else {
    let store = AwsSecretsClient.connect(region, AwsCredentialProvider.Environment).await?;
    load_database_password(&store).await?
};
```

---

## Bonnes pratiques {#best-practices}

### Récupérer une fois, renouveler à l’expiration {#fetch-once-rotate-on-expiry}

NE récupérez PAS le secret à chaque requête. Mettez le secret en cache avec son `expires_at` ; récupérez-le de nouveau lorsque le cache est à `< 10 minutes` de l’expiration.

```verum
type CachedSecret is {
    value: Secret,
    refresh_at: Instant,         // 10 min avant expires_at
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

### Mettre à zéro les tampons dérivés à la destruction {#zeroise-on-drop}

`Secret` garde ses champs de charge utile privés (exposés en lecture seule via `secret.data()`, `secret.as_text()` et `secret.reference()`). Chaque fois que votre code copie des données secrètes dans un tampon d’octets mutable ou une structure de clé, effacez la tranche avec `core.subtle.zeroize.secure_zero(&mut [Byte])` une fois terminé :

```verum
mount core.subtle.zeroize.secure_zero;

type DerivedKey is { bytes: [Byte; 32] };

implement Drop for DerivedKey {
    fn drop(&mut self) {
        secure_zero(&mut self.bytes[..]);
    }
}
```

### Ne jamais journaliser les secrets {#never-log-secrets}

Le type `Secret` n’implémente pas `Debug`. Si vous avez besoin d’un identifiant compatible avec les journaux, journalisez les métadonnées de **référence** (`secret.reference()`) plutôt que `secret.data()` ou `secret.as_text()`.

### Renouveler les secrets, renouveler les accès {#rotate-secrets-rotate-access}

Un secret stocké dans Vault n’est sûr qu’à la mesure des processus qui peuvent le lire. Appliquez des ACL au moindre privilège : « l’API de facturation peut lire `kv/prod/db/billing-password`, rien d’autre ». Révoquez les accès lorsqu’un membre de l’équipe part.

### Séparer les secrets de la configuration {#separate-secrets-from-configuration}

Les secrets appartiennent à un magasin de secrets. La configuration **non secrète** (délais d’expiration, indicateurs de fonctionnalités, URL de points de terminaison) appartient à un fichier de configuration, à `verum.toml` ou à un service de configuration. Mélanger les deux complique l’audit.

### Backends de développement / test {#dev-test-backends}

Aucun simulacre en mémoire intégré n’est fourni dans `core.security.secrets`.
Pour les tests locaux, pointez les clients vers un serveur de développement Vault
local (`vault server -dev`), configurez `AWS_ENDPOINT_URL_SECRETSMANAGER` /
`GCP_SECRET_MANAGER_ENDPOINT`, ou fournissez un type défini pour les tests
implémentant `SecretStore`.

---

## Organisation des fichiers {#file-layout}

| Fichier | Rôle |
|---|---|
| `core/security/secrets/core_protocol.vr` | Protocole `SecretStore`, `Secret`, `SecretError` |
| `core/security/secrets/aws.vr` | Client AWS Secrets Manager |
| `core/security/secrets/gcp.vr` | Client GCP Secret Manager |
| `core/security/secrets/vault.vr` | Client HashiCorp Vault (KV v2) |
| `core/security/secrets/mod.vr` | Réexportations publiques |

## Modules associés {#related-modules}

- [`core.security.spiffe`](/fr/docs/stdlib/security/spiffe) — identité de charge de travail ; souvent la méthode d’authentification pour Vault (authentification Kubernetes via le jeton de compte de service projeté).
- [`core.security.aead`](/fr/docs/stdlib/security/aead) — pour chiffrer au repos des secrets à courte durée de vie si vous les mettez en cache hors du magasin.

## Références {#references}

- [HashiCorp Vault — API KV v2](https://developer.hashicorp.com/vault/api-docs/secret/kv/kv-v2)
- [API AWS Secrets Manager](https://docs.aws.amazon.com/secretsmanager/latest/apireference/)
- [API GCP Secret Manager](https://cloud.google.com/secret-manager/docs/apis)
- [OWASP — Aide-mémoire sur la gestion des secrets](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
