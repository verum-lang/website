---
sidebar_position: 11
title: "secrets — magasins de secrets Vault / cloud"
description: "Protocole unifié SecretStore avec les backends AWS Secrets Manager, GCP Secret Manager et HashiCorp Vault."
locale: "fr"
canonicalId: "stdlib/security/secrets"
canonicalSha256: "be5f995ab19e3763"
slug: "/fr/docs/stdlib/security/secrets"
---

# `core.security.secrets` — magasins de secrets {#core-security-secrets-secret-stores}

:::caution{title="Les clients de magasins de secrets n'ont pas de backend dans ce build"}

`VaultClient`, le client AWS Secrets Manager et le client GCP Secret Manager sont des interfaces déclarées : **chaque** corps de méthode sur ces trois clients est un unique intrinsèque d’exécution que ce build n’implémente pas.
`core/security/secrets/vault.vr` en est le cas le plus parlant — `connect`, `kv_read`, `kv_write`, `kv_delete`, `kv_list`, `transit_encrypt`, `transit_decrypt`, `renew_token` et `close` représentent neuf méthodes et neuf appels `@intrinsic("verum.vault.…")`, et ces neuf clés figurent dans l’ensemble figé non implémenté.

Un appel s’arrête donc avant toute E/S réseau, avec une panique nommant la clé — le même comportement mesuré sur les familles sœurs :

```
-> Panic: @intrinsic("verum.pq.ml_kem_keygen") is not implemented in
   this build (called from ml_kem_keygen); it has no registry entry,
   so there is no value to return
```

Énoncé avec précision, car la nuance importe : le texte de panique ci-dessus a été produit en exécutant un module frère. Les appels Vault, AWS et GCP ont été **lus**, et non exécutés — ils sont `async` et nécessitent un runtime pour être atteints. Ce qui est constaté est que chacun de leurs corps est un intrinsèque non implémenté.

**Ce qui fonctionne aujourd’hui :** les types de configuration et de référence — `VaultConfig`, `VaultAuth`, `SecretReference` ainsi que les formes de politiques de rotation et de mise en cache — sont du Verum ordinaire. Le code de câblage et de politique peut être écrit et relu dès maintenant.

Cette note cesse d’être vraie dès l’instant où un intrinsèque `verum.vault.*`, `verum.aws.secretsmanager_*` ou `verum.gcp.secretmanager_*` est implémenté.

:::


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

```verum
public type SecretError is
    | NotFound { name: Text }
    | PermissionDenied(Text)                   // 403 / refus IAM
    | Unavailable(Text)                         // 5xx / réseau
    | AuthenticationFailed(Text)                // auth locale manquante/expirée
    | Malformed(Text)                           // format de charge utile invalide
    | RateLimited { retry_after: Duration }     // le backend demande de temporiser
    | VersionNotFound { name: Text, version: SecretVersion }
    | CryptoError(Text)                         // échec KMS unwrap / déchiffrement
    | Backend(Text);                            // fourre-tout spécifique au backend
```

### `SecretVersion` {#secretversion}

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
    name: Text,                // chemin spécifique au backend
    version: SecretVersion,
};

implement SecretReference {
    pub fn latest(name: Text) -> SecretReference;
    pub fn at(name: Text, version: SecretVersion) -> SecretReference;
}
```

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
    pub fn reference(&self) -> &SecretReference;
    pub fn data(&self) -> &List<Byte>;
    pub fn metadata(&self) -> &Text;
    pub fn created_at(&self) -> Instant;
    pub fn expires_at(&self) -> Instant;
    pub fn as_text(&self) -> Result<Text, SecretError>;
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
    | AppRole { role_id: Text, secret_id: Text, mount_path: Text }
    /// Connexion SA Kubernetes — échange le JWT du pod contre un jeton client.
    /// `jwt_path` est typiquement
    /// `/var/run/secrets/kubernetes.io/serviceaccount/token`.
    /// `mount_path` est le point de montage auth ("kubernetes" par défaut).
    | Kubernetes { role: Text, jwt_path: Text, mount_path: Text };

public type VaultConfig is {
    address: Text,               // "https://vault.internal:8200"
    namespace: Maybe<Text>,      // en-tête d'espace de noms Vault Enterprise
    auth: VaultAuth,
    kv_mount: Text,              // "secret" par défaut
    tls_skip_verify: Bool,       // jamais true en production
    request_timeout: Duration,   // 30s par défaut
};

implement VaultConfig {
    pub fn new(address: Text, auth: VaultAuth) -> VaultConfig;
    pub fn with_namespace(mut self, ns: Text) -> VaultConfig;
    pub fn with_kv_mount(mut self, mount_path: Text) -> VaultConfig;
    pub fn with_tls_skip_verify(mut self, skip: Bool) -> VaultConfig;
}
```

### Client {#client}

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

Le client maintient un bail de jeton renouvelé en arrière-plan ; `connect` démarre le mécanisme de renouvellement, `close` (invoqué lors du `Drop`) révoque proprement le bail.

### Exemple rapide — récupérer un mot de passe de base de données {#quick-example-fetch-a-db-password}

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

### Erreurs {#errors}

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
    pub fn new(code: Text) -> AwsRegion;
    pub fn code(&self) -> &Text;
    pub fn us_east_1() -> AwsRegion;     // utilitaire
    pub fn eu_west_1() -> AwsRegion;
}

public type AwsCredentials is {
    access_key_id: Text,
    secret_access_key: Text,   // sensible — mettre à zéro à la destruction
    session_token: Maybe<Text>,
};

implement AwsCredentials {
    pub fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials;
    pub fn with_session_token(mut self, t: Text) -> AwsCredentials;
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
public type AwsSecretsClient is { handle: UInt64, region: AwsRegion };

implement AwsSecretsClient {
    pub async fn connect(
        region: AwsRegion,
        provider: AwsCredentialProvider,
    ) -> Result<AwsSecretsClient, SecretError>;

    /// Accepte un `SecretReference` complet afin que la version fasse partie
    /// de l'appel — correspond directement à la forme du protocole SecretStore.
    pub async fn get_secret_value(&self, reference: &SecretReference)
        -> Result<Secret, SecretError>;

    pub async fn put_secret_value(&self, name: &Text, value: &[Byte])
        -> Result<SecretVersion, SecretError>;

    pub async fn delete_secret(&self, name: &Text, recovery_window: Duration)
        -> Result<(), SecretError>;

    pub async fn list_secrets(&self, prefix: &Text) -> Result<List<Text>, SecretError>;

    pub async fn close(&self) -> Result<(), SecretError>;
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
        &SecretReference.latest("prod/api/oauth".into()),
    ).await
}
```

### Notes {#notes}

- **IMDSv2** est obligatoire pour EC2 — la v1 est dépréciée et dépourvue de jeton de session. Le fournisseur `InstanceMetadata` utilise la v2.
- **IRSA** est la méthode recommandée pour permettre aux pods EKS d’endosser un rôle IAM via des jetons de compte de service projetés.
- `Chain([Environment, InstanceMetadata])` est un schéma courant — utiliser des variables d’environnement en local, un rôle d’instance en production, avec le même code.
- L’accès inter-comptes via `assume_role` est une évolution future ; aujourd’hui, configurez le client avec des justificatifs déjà présents dans le compte cible.

---

## Backend — GCP Secret Manager {#backend-gcp-secret-manager}

`core.security.secrets.gcp`. Authentification par jeton porteur OAuth2 via les justificatifs par défaut de l’application (ADC), un fichier JSON de compte de service, ou un jeton porteur explicite.

### Configuration {#configuration-2}

```verum
mount core.security.secrets.gcp.{GcpAuth, GcpSecretsClient};

public type GcpAuth is
    /// Chemin vers un fichier de clé JSON de compte de service.
    | ServiceAccountJson(Text)
    /// Utiliser ADC — résout dans l'ordre :
    ///   var. env GOOGLE_APPLICATION_CREDENTIALS → serveur de métadonnées → gcloud.
    | ApplicationDefault
    /// Jeton d'accès OAuth2 brut (tests / usurpation d'identité locale).
    | Bearer(Text);
```

### Client {#client-2}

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

// GcpSecretsClient implémente SecretStore.
implement SecretStore for GcpSecretsClient { /* délègue */ }
```

### Exemple rapide {#quick-example-1}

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

## Utiliser le protocole `SecretStore` de manière générique {#using-the-secretstore-protocol-generically}

Écrivez votre application contre le protocole ; choisissez le backend dans le code de câblage :

```verum
async fn load_database_password<S: SecretStore>(
    store: &S,
) -> Result<Text, Error> {
    let secret = store.get(&SecretReference.latest("db/password".into())).await?;
    secret.as_text().map_err(|e| e.into())
}

// Dans main / le câblage :
let store = if cfg.prod {
    VaultClient.connect(prod_vault_cfg).await?
} else {
    AwsSecretsClient.connect(region, AwsCredentialProvider.Environment).await?
};
let db_password = load_database_password(&store).await?;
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
            self.value = store.get(&self.value.reference).await.unwrap();
            self.refresh_at = self.value.expires_at.checked_sub(Duration.mins(10)).unwrap_or(Instant.from_nanos(Int.MAX));
        }
        &self.value
    }
}
```

### Mettre à zéro à la destruction {#zeroise-on-drop}

Les secrets dans `Secret.data` et leurs dérivés doivent être effacés de la mémoire lorsqu’ils ne sont plus nécessaires :

```verum
implement Drop for Secret {
    fn drop(&mut self) {
        // Au mieux — requiert util.zeroise (planifié P1)
        core.subtle.zeroize.secure_zero(&mut self.data);
    }
}
```

### Ne jamais journaliser les secrets {#never-log-secrets}

Le type `Secret` n’implémente pas `Debug`. Si vous avez besoin d’un identifiant compatible avec les journaux, journalisez la **référence** (`secret.reference.name`) — une métadonnée sûre.

### Renouveler les secrets, renouveler les accès {#rotate-secrets-rotate-access}

Un secret stocké dans Vault n’est sûr qu’à la mesure des processus qui peuvent le lire. Appliquez des ACL au moindre privilège : « l’API de facturation peut lire `kv/prod/db/billing-password`, rien d’autre ». Révoquez les accès lorsqu’un membre de l’équipe part.

### Séparer les secrets de la configuration {#separate-secrets-from-configuration}

Les secrets appartiennent à un magasin de secrets. La configuration **non secrète** (délais d’expiration, indicateurs de fonctionnalités, URL de points de terminaison) appartient à un fichier de configuration, à `verum.toml` ou à un service de configuration. Mélanger les deux complique l’audit.

### Backends de développement / test {#dev-test-backends}

Un simulacre local `InMemorySecretStore` pour les tests est une évolution future. Aujourd’hui, les tests s’exécutent soit contre un serveur de développement Vault local (`vault server -dev`), soit en injectant un simulacre implémentant `SecretStore`.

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
