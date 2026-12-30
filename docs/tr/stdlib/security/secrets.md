---
sidebar_position: 11
title: "secrets — Vault / bulut sır depoları"
description: "AWS Secrets Manager, GCP Secret Manager ve HashiCorp Vault arka uçlarıyla birleşik SecretStore protokolü."
status: partial
status_detail: "Katman 5.5 (integration-client); paylaşılan AwsCredentials core.security.aws_credentials (Katman 5) içinde yer alır. core-tests/security/secrets/{core_protocol, aws, gcp, vault} ve core-tests/security/aws_credentials protokol, bölge, kimlik doğrulama, yapılandırma oluşturucuları ve hata eşleme için yorumlayıcı altında geçer; canlı Vault/AWS/GCP RPC çağrıları ise bir uç noktaya ağ erişimi gerektirir."
locale: "tr"
canonicalId: "stdlib/security/secrets"
canonicalSha256: "37174ec209d8673f"
slug: "/tr/docs/stdlib/security/secrets"
---

# `core.security.secrets` — sır depoları {#core-security-secrets-secret-stores}

**Katman 5.5 (`integration-client`) — Saf Verum Vault, AWS ve GCP istemcileriyle birleşik `SecretStore` protokolü**

:::note{title="Saf Verum HTTPS aktarımı ve yapılandırması"}

`VaultClient`, `AwsSecretsClient` ve `GcpSecretsClient`, harici C kütüphaneleri veya
gerçekleştirilmemiş konak içsel işlevleri (intrinsics) olmadan, `core.net.http1_client`
(`Http1Client`) ve saf Verum TLS 1.3 (`core.net.tls`) üzerinde saf Verum ile
gerçekleştirilmiştir:

- **`VaultClient`** (`core.security.secrets.vault`), yapılandırılmış `VaultConfig.address`
  ile Token, AppRole veya Kubernetes JWT kimlik doğrulaması, KV v2 işlemleri, Transit
  şifreleme/şifre çözme ve kiralama yenileme özellikleriyle HTTP/HTTPS üzerinden konuşur.
- **`AwsSecretsClient`** (`core.security.secrets.aws`), istekleri
  `https://secretsmanager.<region>.amazonaws.com` (veya yerel uç noktalar için
  `AWS_ENDPOINT_URL_SECRETSMANAGER` / `AWS_ENDPOINT_URL`) adresine karşı AWS SigV4 ile imzalar.
- **`GcpSecretsClient`** (`core.security.secrets.gcp`), bir hizmet hesabı JSON
  anahtarından (saf Verum RS256 JWT doğrulaması), Application Default Credentials'tan
  veya açık bir taşıyıcı belirteçten (bearer token) alınan OAuth2 taşıyıcı belirteçlerini
  kullanarak `https://secretmanager.googleapis.com` (veya `GCP_SECRET_MANAGER_ENDPOINT`)
  ile iletişim kurar.

Her istemci yöntemi `async` ağ G/Ç gerçekleştirdiği için, bunları çağırmak etkin bir
asenkron çalışma zamanı ve yapılandırılmış uç noktaya (veya yerel bir test uç noktasına)
ağ erişimi gerektirir.

:::


## Hızlı başlangıç {#quick-start}

Uzak bir sır deposuna bağlanmadan yerel olarak sürümlendirilmiş `SecretReference` tutamaçları oluşturun ve `SecretVersion` ile `SecretError` değerlerini karşılaştırın:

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

## Neden bir sırlar modülü? {#why-a-secrets-module}

Gerçek dünyadaki her uygulamanın sırları vardır: veritabanı parolaları, API
belirteçleri, TLS özel anahtarları, OAuth istemci sırları, şifreleme anahtarları.
Bunlar pazarlığa kapalı gereksinimlerle gelir:

1. **Kaynak kodunda olmamalı.** Git'te olmamalı. Docker imajlarında olmamalı.
   İkili dosyayla birlikte gönderilen bir `config.toml` içinde olmamalı.
2. **Ortam değişkenlerinde olmamalı** — alt süreçlere maruz kalırlar,
   `/proc/<pid>/environ` içinde görünebilirler, çökme raporlayıcıları tarafından
   günlüğe kaydedilebilirler.
3. **Döndürülebilir (Rotatable) olmalı.** Ele geçirilen sırlar değiştirilir. Kodunuz
   yeniden başlatmaya gerek kalmadan bu değişimi alabilmelidir.
4. **Denetlenebilir olmalı.** Hangi sırra, kim, ne zaman, hangi makineden erişti.
5. **Erişim kontrollü olmalı.** Servisler yalnızca ihtiyaç duydukları sırları alır,
   başkalarını değil.

Endüstri **harici sır depoları** üzerinde uzlaşmıştır: Vault, AWS Secrets Manager,
GCP Secret Manager, Kubernetes Secrets (CSI sürücüleriyle), 1Password Connect, ….
Uygulamalar sırları başlangıçta (veya talep üzerine) çeker, onları kalıcı olarak
saklamaz, asla günlüğe kaydetmez.

## Bu modül ne sağlar {#what-this-module-provides}

- Üç büyük bulut arka ucu üzerinde soyutlama yapan **birleşik bir `SecretStore`
  protokolü** — `get`, `put`, `delete`, `list`.
- **Türlendirilmiş hatalar** — tek biçimli `SecretError` taksonomisi; arka uca
  özgü hatalar (`VaultError`, …) paylaşılan türe eşlenir.
- **Arka uçlar:** HashiCorp Vault, AWS Secrets Manager, GCP Secret Manager.

Bu soyutlama şu anlama gelir: uygulamanızı `SecretStore` karşısında yazın,
somut arka ucu yapılandırmada değiştirin. Bulutlar arası dağıtım bir kod
değişikliği değil, bir yapılandırma ayrıntısı hâline gelir.

## Çekirdek türler — `core.security.secrets.core_protocol` {#core-types-core-security-secrets-coreprotocol}

### `SecretError` {#secreterror}

`SecretError`, `Display`, `Debug`, `PartialEq` ve `Eq` uygular:

```verum
public type SecretError is
    | NotFound { public(in super) name: Text }
    | PermissionDenied(Text)                   // 403 / IAM reddedildi
    | Unavailable(Text)                         // 5xx / ağ
    | AuthenticationFailed(Text)                // yerel kimlik doğrulama eksik/süresi dolmuş
    | Malformed(Text)                           // hatalı yük biçimi
    | RateLimited { public(in super) retry_after: Duration }     // arka uç beklememizi söyledi
    | VersionNotFound { public(in super) name: Text, public(in super) version: SecretVersion }
    | CryptoError(Text)                         // KMS açma / şifre çözme başarısız
    | Backend(Text);                            // arka uca özgü genel hata
```

### `SecretVersion` {#secretversion}

`SecretVersion`, `Display`, `Debug`, `PartialEq`, `Eq` ve `Clone` uygular:

```verum
public type SecretVersion is
    | Latest
    | Number(UInt64)           // Vault KV v2 sayısal sürüm
    | Stage(Text);             // AWS SecretsManager VersionStage
```

Neredeyse her zaman istediğiniz `Latest` değeridir. `Number` / `Stage`, geçmiş
sürümlere sabitlemek içindir (yeniden üretilebilir derlemeler, geri alma).

### `SecretReference` {#secretreference}

```verum
public type SecretReference is {
    public(in super) name: Text,                // arka uca özgü yol
    public(in super) version: SecretVersion,
};

implement SecretReference {
    public fn latest(name: Text) -> SecretReference;
    public fn at(name: Text, version: SecretVersion) -> SecretReference;
    public fn name(&self) -> &Text;
    public fn version(&self) -> &SecretVersion;
}
```

`SecretReference`, `Clone` uygular.

### `Secret` — geri aldığınız şey {#secret-what-you-get-back}

```verum
public type Secret is {
    reference: SecretReference,
    data: List<Byte>,             // yük
    metadata: Text,                // opak, arka uca özgü JSON
    created_at: Instant,
    expires_at: Instant,           // süresi dolmuyorsa Instant.from_nanos(Int.MAX)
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

### `SecretStore` — protokol {#secretstore-the-protocol}

```verum
public type SecretStore is protocol {
    async fn get(&self, reference: &SecretReference) -> Result<Secret, SecretError>;
    async fn put(&self, name: &Text, value: &[Byte]) -> Result<SecretVersion, SecretError>;
    async fn delete(&self, name: &Text) -> Result<(), SecretError>;
    async fn list(&self, prefix: &Text) -> Result<List<Text>, SecretError>;
    fn description(&self) -> Text;
};
```

Üç somut istemcinin tamamı (`VaultClient`, `AwsSecretsClient`,
`GcpSecretsClient`) `SecretStore` protokolünü gerçekleştirir.

---

## Arka uç — HashiCorp Vault {#backend-hashicorp-vault}

`core.security.secrets.vault`. AppRole, Token ve Kubernetes kimlik doğrulama
yöntemleriyle KV v2 deposunu (en yaygın Vault kullanım durumu) destekler.

### Yapılandırma {#configuration}

```verum
mount core.security.secrets.vault.{VaultConfig, VaultAuth, VaultClient};

public type VaultAuth is
    /// Statik belirteç (VAULT_TOKEN ortam değişkeninden veya açık).
    | Token(Text)
    /// AppRole oturum açma — bir istemci belirteci için (role_id, secret_id) değiş tokuşu.
    /// `mount_path` kimlik doğrulama bağlama noktasıdır (varsayılan "approle").
    | AppRole { public role_id: Text, public secret_id: Text, public mount_path: Text }
    /// Kubernetes SA oturum açma — bir istemci belirteci için pod JWT değiş tokuşu.
    /// `jwt_path` tipik olarak
    /// `/var/run/secrets/kubernetes.io/serviceaccount/token` yoludur.
    /// `mount_path` kimlik doğrulama bağlama noktasıdır (varsayılan "kubernetes").
    | Kubernetes { public role: Text, public jwt_path: Text, public mount_path: Text };

public type VaultConfig is {
    address: Text,               // "https://vault.internal:8200"
    namespace: Maybe<Text>,      // Vault Enterprise ad alanı üstbilgisi
    auth: VaultAuth,
    kv_mount: Text,              // varsayılan "secret"
    tls_skip_verify: Bool,       // üretimde asla true olmamalı
    request_timeout: Duration,   // varsayılan 30s
};

implement VaultConfig {
    public fn new(address: Text, auth: VaultAuth) -> VaultConfig;
    public fn with_namespace(mut self, ns: Text) -> VaultConfig;
    public fn with_kv_mount(mut self, mount_path: Text) -> VaultConfig;
    public fn with_tls_skip_verify(mut self, skip: Bool) -> VaultConfig;
}
```

### İstemci {#client}

```verum
public type VaultClient is { /* Http1Client, oturum durumu, yapılandırma */ };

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

// VaultClient, SecretStore protokolünü gerçekleştirir (to_secret_error üzerinden delege ederek).
implement SecretStore for VaultClient { /* delege eder */ }
```

Etkin istemci belirteci kiralamasını `/v1/auth/token/renew-self` üzerinden
uzatmak için `renew_token`, önbelleğe alınan belirteci temizlemek ve oturumu
kapalı olarak işaretlemek için `close` çağırın.

### Hızlı örnek — bir DB parolası çekme {#quick-example-fetch-a-db-password}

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

### Hatalar {#errors}

`VaultError`, `Display`, `Debug`, `PartialEq` ve `Eq` uygular:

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

Kodunuz depo üzerinde jenerik olduğunda paylaşılan taksonomiye birleştirmek için
`vault.to_secret_error(e: VaultError) -> SecretError` kullanın.

---

## Arka uç — AWS Secrets Manager {#backend-aws-secrets-manager}

`core.security.secrets.aws`. `core.net.http` üzerinde AWS SigV4 kullanır;
kimlik bilgileri ortamdan, IMDSv2'den (EC2/ECS/Fargate), IRSA'dan (EKS),
açık bir `AwsCredentials` değerinden veya birkaçını sırayla deneyen bir
zincirden gelir.

### Yapılandırma {#configuration-1}

```verum
mount core.security.secrets.aws.{
    AwsRegion, AwsCredentials, AwsCredentialProvider, AwsSecretsClient,
};

public type AwsRegion is { code: Text };   // örn. "us-east-1"

implement AwsRegion {
    public fn new(code: Text) -> AwsRegion;
    public fn code(&self) -> &Text;
    public fn us_east_1() -> AwsRegion;     // kolaylık yöntemi
    public fn eu_west_1() -> AwsRegion;
}

// Alanlar özeldir; `Eq` ve `Clone` türetir ve `Debug` `"AwsCredentials([redacted])"` olarak işler.
// `AwsCredentials` şu anda `Drop` sıfırlamasını uygulamamaktadır.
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
    /// Statik kimlik bilgileri (testler, açık yapılandırma).
    | Explicit(AwsCredentials)
    /// AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_SESSION_TOKEN.
    | Environment
    /// EC2 üzerinde IMDSv2 — ECS / Fargate üzerinde örnek rolü / görev rolü.
    | InstanceMetadata
    /// IRSA — Hizmet Hesapları için EKS Kubernetes IAM Rolleri.
    | IRSA
    /// Sırayla dene; ilk başarılı olan kazanır.
    | Chain(List<AwsCredentialProvider>);
```

### İstemci {#client-1}

```verum
public type AwsSecretsClient is { /* Http1Client, uç nokta, bölge, durum */ };

implement AwsSecretsClient {
    public async fn connect(
        region: AwsRegion,
        provider: AwsCredentialProvider,
    ) -> Result<AwsSecretsClient, SecretError>;

    /// Sürümün çağrının bir parçası olması için tam bir `SecretReference` kabul eder
    /// — doğrudan SecretStore protokolü biçimiyle eşleşir.
    public async fn get_secret_value(&self, reference: &SecretReference)
        -> Result<Secret, SecretError>;

    public async fn put_secret_value(&self, name: &Text, value: &[Byte])
        -> Result<SecretVersion, SecretError>;

    public async fn delete_secret(&self, name: &Text, recovery_window: Duration)
        -> Result<(), SecretError>;

    public async fn list_secrets(&self, prefix: &Text) -> Result<List<Text>, SecretError>;

    public async fn close(&self) -> Result<(), SecretError>;
}

// AwsSecretsClient, SecretStore protokolünü gerçekleştirir:
implement SecretStore for AwsSecretsClient { /* yukarıdaki yöntemlere delege eder */ }
```

### Hızlı örnek {#quick-example}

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

### Notlar {#notes}

- EC2 için **IMDSv2** zorunludur — v1 kullanımdan kaldırılmıştır ve
  oturum belirteci içermez. `InstanceMetadata` sağlayıcısı v2 kullanır.
- **IRSA**, EKS pod'larının yansıtılmış SA belirteçleri aracılığıyla bir IAM
  rolü üstlenmesi için önerilen yoldur.
- `Chain([Environment, InstanceMetadata])` yaygın bir örüntüdür —
  yerelde ortam değişkenlerini, üretimde örnek rolünü kullanın, aynı kod.
- `AwsCredentials`, `core.security.aws_credentials` (Katman 5, S3 SigV4
  imzalamasıyla paylaşılan) içinde tanımlıdır ve `core.security.secrets.aws`
  ile `core.security.secrets` tarafından yeniden dışa aktarılır.
- Hesaplar arası rol üstlenme (`AssumeRole`) dahil değildir; istemciyi
  zaten hedef hesaba kapsamlandırılmış kimlik bilgileriyle yapılandırın.

---

## Arka uç — GCP Secret Manager {#backend-gcp-secret-manager}

`core.security.secrets.gcp`. Uygulama varsayılan kimlik bilgileri, bir hizmet
hesabı JSON dosyası veya açık bir taşıyıcı belirteç üzerinden OAuth2 taşıyıcı
belirteç kimlik doğrulaması.

### Yapılandırma {#configuration-2}

```verum
mount core.security.secrets.gcp.{GcpAuth, GcpSecretsClient};

public type GcpAuth is
    /// Bir hizmet hesabı JSON anahtar dosyasının yolu.
    | ServiceAccountJson(Text)
    /// ADC kullan — önce GOOGLE_APPLICATION_CREDENTIALS ortam değişkenini denetler,
    /// ardından GCP meta veri sunucusuna (169.254.169.254) geri döner.
    | ApplicationDefault
    /// Ham OAuth2 erişim belirteci (testler / yerel kimliğe bürünme).
    | Bearer(Text);
```

### İstemci {#client-2}

```verum
public type GcpSecretsClient is { /* Http1Client, base_url, proje, durum */ };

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

// GcpSecretsClient, SecretStore protokolünü gerçekleştirir.
implement SecretStore for GcpSecretsClient { /* delege eder */ }
```

### Hızlı örnek {#quick-example-1}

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

## `SecretStore` protokolünü jenerik olarak kullanma {#using-the-secretstore-protocol-generically}

Uygulamanızı protokole karşı yazın; arka ucu bağlantı (wiring) kodunda seçin:

```verum
async fn load_database_password<S: SecretStore>(
    store: &S,
) -> Result<Text, SecretError> {
    let secret = store.get(&SecretReference.latest("db/password")).await?;
    secret.as_text()
}

// main / bağlantı kodunda — arka uç başına statik olarak dağıt:
let db_password = if cfg.prod {
    let store = VaultClient.connect(prod_vault_cfg).await.map_err(to_secret_error)?;
    load_database_password(&store).await?
} else {
    let store = AwsSecretsClient.connect(region, AwsCredentialProvider.Environment).await?;
    load_database_password(&store).await?
};
```

---

## En iyi uygulamalar {#best-practices}

### Bir kez çek, süresi dolduğunda döndür {#fetch-once-rotate-on-expiry}

Her istekte çekMEYİN. Sırrı `expires_at` ile önbelleğe alın; önbelleğin
süresinin dolmasına `< 10 dakika` kaldığında yeniden çekin.

```verum
type CachedSecret is {
    value: Secret,
    refresh_at: Instant,         // expires_at değerinden 10 dk önce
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

### Bırakıldığında türetilmiş arabellekleri sıfırla {#zeroise-on-drop}

`Secret` yük alanlarını özel tutar (`secret.data()`, `secret.as_text()` ve `secret.reference()` aracılığıyla salt okunur olarak dışa açılır). Kodunuz gizli materyali değiştirilebilir bir bayt arabelleğine veya anahtar yapısına kopyaladığında, işiniz bittiğinde dilimi `core.subtle.zeroize.secure_zero(&mut [Byte])` ile temizleyin:

```verum
mount core.subtle.zeroize.secure_zero;

type DerivedKey is { bytes: [Byte; 32] };

implement Drop for DerivedKey {
    fn drop(&mut self) {
        secure_zero(&mut self.bytes[..]);
    }
}
```

### Sırları asla günlüğe kaydetme {#never-log-secrets}

`Secret` türü `Debug` gerçekleştirmez. Günlüğe yazılabilir bir tanımlayıcıya
ihtiyacınız varsa `secret.data()` veya `secret.as_text()` yerine **referans**
üst verisini (`secret.reference()`) günlüğe kaydedin.

### Sırları döndür, erişimi döndür {#rotate-secrets-rotate-access}

Vault'ta saklanan bir sır, yalnızca onu okuyabilen süreç kadar güvenlidir.
En az ayrıcalıklı ACL'ler çalıştırın: "billing API `kv/prod/db/billing-password`
yolunu okuyabilir, başka hiçbir şeyi değil". Bir ekip üyesi ayrıldığında erişimi
iptal edin.

### Sırları yapılandırmadan ayır {#separate-secrets-from-configuration}

Sırlar bir sır deposuna aittir. **Sır olmayan** yapılandırma (zaman aşımları,
özellik bayrakları, uç nokta URL'leri) bir yapılandırma dosyasına, `verum.toml`'a
veya bir yapılandırma servisine aittir. İkisini karıştırmak denetimi zorlaştırır.

### Geliştirme / test arka uçları {#dev-test-backends}

`core.security.secrets` içinde yerleşik bir bellek içi sahte (mock) depo
sunulmaz. Yerel testler için istemcileri yerel bir Vault geliştirme sunucusuna
(`vault server -dev`) yönlendirin, `AWS_ENDPOINT_URL_SECRETSMANAGER` /
`GCP_SECRET_MANAGER_ENDPOINT` yapılandırın veya `SecretStore` protokolünü
gerçekleştiren test tanımlı bir tür sağlayın.

---

## Dosya yerleşimi {#file-layout}

| Dosya | Rol |
|---|---|
| `core/security/secrets/core_protocol.vr` | `SecretStore` protokolü, `Secret`, `SecretError` |
| `core/security/secrets/aws.vr` | AWS Secrets Manager istemcisi |
| `core/security/secrets/gcp.vr` | GCP Secret Manager istemcisi |
| `core/security/secrets/vault.vr` | HashiCorp Vault (KV v2) istemcisi |
| `core/security/secrets/mod.vr` | Herkese açık yeniden dışa aktarmalar |

## İlgili modüller {#related-modules}

- [`core.security.spiffe`](/tr/docs/stdlib/security/spiffe) — iş yükü kimliği;
  genellikle Vault için kimlik doğrulama yöntemidir (yansıtılmış SA belirteci
  üzerinden Kubernetes kimlik doğrulaması).
- [`core.security.aead`](/tr/docs/stdlib/security/aead) — kısa ömürlü sırları
  depo dışında önbelleğe alırsanız durağan hâlde şifrelemek için.

## Kaynakça {#references}

- [HashiCorp Vault — KV v2 API](https://developer.hashicorp.com/vault/api-docs/secret/kv/kv-v2)
- [AWS Secrets Manager API](https://docs.aws.amazon.com/secretsmanager/latest/apireference/)
- [GCP Secret Manager API](https://cloud.google.com/secret-manager/docs/apis)
- [OWASP — Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
