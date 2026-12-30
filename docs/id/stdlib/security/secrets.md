---
sidebar_position: 11
title: secrets — penyimpanan rahasia Vault / cloud
description: Protokol SecretStore terpadu dengan backend AWS Secrets Manager, GCP Secret Manager, dan HashiCorp Vault.
status: partial
status_detail: "Ring 5.5 (integration-client); AwsCredentials bersama berada di core.security.aws_credentials (Ring 5). core-tests/security/secrets/{core_protocol, aws, gcp, vault} dan core-tests/security/aws_credentials lulus di bawah interpreter untuk protokol, wilayah (region), autentikasi, pembangun konfigurasi, dan pemetaan galat, sementara panggilan RPC Vault/AWS/GCP langsung memerlukan akses jaringan ke suatu titik akhir."
locale: "id"
canonicalId: "stdlib/security/secrets"
canonicalSha256: "37174ec209d8673f"
slug: "/id/docs/stdlib/security/secrets"
---

# `core.security.secrets` — penyimpanan rahasia {#core-security-secrets-secret-stores}

**Ring 5.5 (`integration-client`) — Protokol `SecretStore` terpadu dengan klien Vault, AWS, dan GCP Verum murni**

:::note{title="Transpor HTTPS dan konfigurasi Verum murni"}

`VaultClient`, `AwsSecretsClient`, dan `GcpSecretsClient` diimplementasikan dalam
Verum murni di atas `core.net.http1_client` (`Http1Client`) dan TLS 1.3 Verum murni
(`core.net.tls`), tanpa pustaka C eksternal maupun intrinsik host yang tidak
diimplementasikan:

- **`VaultClient`** (`core.security.secrets.vault`) berkomunikasi melalui HTTP/HTTPS ke
  `VaultConfig.address` yang dikonfigurasi dengan autentikasi Token, AppRole, atau Kubernetes JWT,
  operasi KV v2, enkripsi/dekripsi Transit, dan perpanjangan sewa (lease).
- **`AwsSecretsClient`** (`core.security.secrets.aws`) menandatangani permintaan dengan AWS
  SigV4 terhadap `https://secretsmanager.<region>.amazonaws.com` (atau
  `AWS_ENDPOINT_URL_SECRETSMANAGER` / `AWS_ENDPOINT_URL` untuk titik akhir lokal).
- **`GcpSecretsClient`** (`core.security.secrets.gcp`) berkomunikasi dengan
  `https://secretmanager.googleapis.com` (atau `GCP_SECRET_MANAGER_ENDPOINT`)
  menggunakan token pembawa (bearer token) OAuth2 dari kunci JSON akun layanan (asersi
  JWT RS256 Verum murni), Application Default Credentials, atau token pembawa eksplisit.

Karena setiap metode klien melakukan I/O jaringan `async`, pemanggilannya memerlukan
runtime asinkron aktif dan akses jaringan ke titik akhir yang dikonfigurasi (atau titik akhir
pengujian lokal).

:::


## Mulai cepat {#quick-start}

Bangun pegangan `SecretReference` berversi dan bandingkan nilai `SecretVersion` serta `SecretError` secara lokal tanpa menghubungi penyimpanan rahasia jarak jauh:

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

## Mengapa modul rahasia? {#why-a-secrets-module}

Setiap aplikasi dunia nyata memiliki rahasia: kata sandi basis data, token
API, kunci privat TLS, rahasia klien OAuth, kunci enkripsi.
Semuanya hadir dengan persyaratan yang tidak dapat ditawar:

1. **Tidak di dalam kode sumber.** Tidak di Git. Tidak di dalam image Docker. Tidak di dalam
   `config.toml` yang dikirim bersama biner.
2. **Tidak di dalam variabel lingkungan** — variabel tersebut terekspos ke proses
   anak, dapat muncul di `/proc/<pid>/environ`, dan tercatat oleh
   pelapor crash.
3. **Dapat dirotasi.** Rahasia yang dikompromikan harus diganti. Kode Anda harus
   mengambil hasil rotasi tanpa memulai ulang.
4. **Diaudit.** Siapa mengakses rahasia apa, kapan, dari mesin mana.
5. **Terkendali aksesnya.** Layanan hanya menerima rahasia yang dibutuhkannya dan tidak
   yang lain.

Industri menyepakati penggunaan **penyimpanan rahasia eksternal**: Vault, AWS
Secrets Manager, GCP Secret Manager, Kubernetes Secrets (dengan driver
CSI), 1Password Connect, …. Aplikasi mengambil rahasia saat
memulai (atau sesuai permintaan), tidak pernah menyimpannya dalam keadaan diam (at rest), dan tidak pernah mencatatnya ke log.

## Apa yang disediakan modul ini {#what-this-module-provides}

- **Protokol `SecretStore` terpadu** — `get`, `put`, `delete`,
  `list` — yang mengabstraksi ketiga backend cloud utama.
- **Galat bertipe** — taksonomi `SecretError` yang seragam; galat spesifik
  backend (`VaultError`, …) dipetakan ke tipe bersama.
- **Backend:** HashiCorp Vault, AWS Secrets Manager, GCP Secret
  Manager.

Abstraksi ini berarti: tulis aplikasi Anda terhadap `SecretStore`,
lalu tukar backend konkretnya di konfigurasi. Penerapan lintas cloud menjadi
detail konfigurasi, bukan perubahan kode.

## Tipe inti — `core.security.secrets.core_protocol` {#core-types-core-security-secrets-coreprotocol}

### `SecretError` {#secreterror}

`SecretError` mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`:

```verum
public type SecretError is
    | NotFound { public(in super) name: Text }
    | PermissionDenied(Text)                   // 403 / IAM ditolak
    | Unavailable(Text)                         // 5xx / jaringan
    | AuthenticationFailed(Text)                // auth lokal hilang/kedaluwarsa
    | Malformed(Text)                           // bentuk payload buruk
    | RateLimited { public(in super) retry_after: Duration }     // backend meminta kita memperlambat
    | VersionNotFound { public(in super) name: Text, public(in super) version: SecretVersion }
    | CryptoError(Text)                         // pembukaan KMS / dekripsi gagal
    | Backend(Text);                            // penampung umum khusus backend
```

### `SecretVersion` {#secretversion}

`SecretVersion` mengimplementasikan `Display`, `Debug`, `PartialEq`, `Eq`, dan `Clone`:

```verum
public type SecretVersion is
    | Latest
    | Number(UInt64)           // versi numerik KV v2 Vault
    | Stage(Text);             // AWS SecretsManager VersionStage
```

`Latest` hampir selalu menjadi pilihan yang Anda inginkan. `Number` / `Stage` digunakan untuk
menematkan ke versi historis (build yang dapat direproduksi, pemulihan balik).

### `SecretReference` {#secretreference}

```verum
public type SecretReference is {
    public(in super) name: Text,                // jalur khusus backend
    public(in super) version: SecretVersion,
};

implement SecretReference {
    public fn latest(name: Text) -> SecretReference;
    public fn at(name: Text, version: SecretVersion) -> SecretReference;
    public fn name(&self) -> &Text;
    public fn version(&self) -> &SecretVersion;
}
```

`SecretReference` mengimplementasikan `Clone`.

### `Secret` — nilai yang Anda dapatkan kembali {#secret-what-you-get-back}

```verum
public type Secret is {
    reference: SecretReference,
    data: List<Byte>,             // payload
    metadata: Text,                // JSON buram khusus backend
    created_at: Instant,
    expires_at: Instant,           // Instant.from_nanos(Int.MAX) jika tidak kedaluwarsa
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

Ketiga klien konkret (`VaultClient`, `AwsSecretsClient`,
`GcpSecretsClient`) mengimplementasikan `SecretStore`.

---

## Backend — HashiCorp Vault {#backend-hashicorp-vault}

`core.security.secrets.vault`. Mendukung penyimpanan KV v2 (kasus penggunaan Vault
yang paling umum) dengan metode autentikasi AppRole, Token, dan Kubernetes.

### Konfigurasi {#configuration}

```verum
mount core.security.secrets.vault.{VaultConfig, VaultAuth, VaultClient};

public type VaultAuth is
    /// Token statis (dari env VAULT_TOKEN atau eksplisit).
    | Token(Text)
    /// Login AppRole — tukarkan (role_id, secret_id) dengan token klien.
    /// `mount_path` adalah titik kait auth (bawaan "approle").
    | AppRole { public role_id: Text, public secret_id: Text, public mount_path: Text }
    /// Login SA Kubernetes — tukarkan JWT pod dengan token klien.
    /// `jwt_path` biasanya
    /// `/var/run/secrets/kubernetes.io/serviceaccount/token`.
    /// `mount_path` adalah titik kait auth (bawaan "kubernetes").
    | Kubernetes { public role: Text, public jwt_path: Text, public mount_path: Text };

public type VaultConfig is {
    address: Text,               // "https://vault.internal:8200"
    namespace: Maybe<Text>,      // header namespace Vault Enterprise
    auth: VaultAuth,
    kv_mount: Text,              // bawaan "secret"
    tls_skip_verify: Bool,       // jangan pernah true di produksi
    request_timeout: Duration,   // bawaan 30s
};

implement VaultConfig {
    public fn new(address: Text, auth: VaultAuth) -> VaultConfig;
    public fn with_namespace(mut self, ns: Text) -> VaultConfig;
    public fn with_kv_mount(mut self, mount_path: Text) -> VaultConfig;
    public fn with_tls_skip_verify(mut self, skip: Bool) -> VaultConfig;
}
```

### Klien {#client}

```verum
public type VaultClient is { /* Http1Client, status sesi, konfigurasi */ };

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

// VaultClient mengimplementasikan SecretStore (mendelegasikan melalui to_secret_error).
implement SecretStore for VaultClient { /* mendelegasikan */ }
```

Panggil `renew_token` untuk memperpanjang masa sewa token klien aktif terhadap
`/v1/auth/token/renew-self`, dan `close` untuk membersihkan token yang tersimpan di cache serta menandai
sesi telah ditutup.

### Contoh cepat — mengambil kata sandi DB {#quick-example-fetch-a-db-password}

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

### Galat {#errors}

`VaultError` mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`:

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

Gunakan `vault.to_secret_error(e: VaultError) -> SecretError` untuk menyatukan
ke taksonomi bersama ketika kode Anda bersifat generik terhadap penyimpanan.

---

## Backend — AWS Secrets Manager {#backend-aws-secrets-manager}

`core.security.secrets.aws`. Menggunakan AWS SigV4 di atas `core.net.http`;
kredensial berasal dari lingkungan, IMDSv2 (EC2/ECS/Fargate), IRSA
(EKS), nilai `AwsCredentials` eksplisit, atau rantai yang mencoba
beberapa sumber secara berurutan.

### Konfigurasi {#configuration-1}

```verum
mount core.security.secrets.aws.{
    AwsRegion, AwsCredentials, AwsCredentialProvider, AwsSecretsClient,
};

public type AwsRegion is { code: Text };   // mis. "us-east-1"

implement AwsRegion {
    public fn new(code: Text) -> AwsRegion;
    public fn code(&self) -> &Text;
    public fn us_east_1() -> AwsRegion;     // pembantu praktis
    public fn eu_west_1() -> AwsRegion;
}

// Field bersifat privat; menurunkan `Eq` dan `Clone`, serta `Debug` merender `"AwsCredentials([redacted])"`.
// `AwsCredentials` saat ini belum mengimplementasikan penolan `Drop`.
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
    /// Kredensial statis (pengujian, konfigurasi eksplisit).
    | Explicit(AwsCredentials)
    /// AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_SESSION_TOKEN.
    | Environment
    /// IMDSv2 di EC2 — peran instans / peran tugas di ECS / Fargate.
    | InstanceMetadata
    /// IRSA — EKS Kubernetes IAM Roles for Service Accounts.
    | IRSA
    /// Coba secara berurutan; yang pertama berhasil akan dipakai.
    | Chain(List<AwsCredentialProvider>);
```

### Klien {#client-1}

```verum
public type AwsSecretsClient is { /* Http1Client, titik akhir, wilayah, status */ };

implement AwsSecretsClient {
    public async fn connect(
        region: AwsRegion,
        provider: AwsCredentialProvider,
    ) -> Result<AwsSecretsClient, SecretError>;

    /// Menerima `SecretReference` lengkap sehingga versi menjadi bagian dari
    /// pemanggilan — cocok langsung dengan bentuk protokol SecretStore.
    public async fn get_secret_value(&self, reference: &SecretReference)
        -> Result<Secret, SecretError>;

    public async fn put_secret_value(&self, name: &Text, value: &[Byte])
        -> Result<SecretVersion, SecretError>;

    public async fn delete_secret(&self, name: &Text, recovery_window: Duration)
        -> Result<(), SecretError>;

    public async fn list_secrets(&self, prefix: &Text) -> Result<List<Text>, SecretError>;

    public async fn close(&self) -> Result<(), SecretError>;
}

// AwsSecretsClient mengimplementasikan SecretStore:
implement SecretStore for AwsSecretsClient { /* mendelegasikan ke metode di atas */ }
```

### Contoh cepat {#quick-example}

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

### Catatan {#notes}

- **IMDSv2** wajib untuk EC2 — v1 sudah usang dan tidak memiliki
  token sesi. Penyedia `InstanceMetadata` menggunakan v2.
- **IRSA** adalah cara yang direkomendasikan bagi pod EKS untuk mengambil peran IAM
  melalui token SA yang diproyeksikan.
- `Chain([Environment, InstanceMetadata])` adalah pola umum —
  gunakan variabel lingkungan secara lokal, peran instans di produksi, dengan kode yang sama.
- `AwsCredentials` didefinisikan di `core.security.aws_credentials` (Ring 5,
  dibagi dengan penandatanganan S3 SigV4) dan diekspor ulang oleh
  `core.security.secrets.aws` dan `core.security.secrets`.
- Pengambilan peran lintas akun (`AssumeRole`) tidak disertakan;
  konfigurasikan klien dengan kredensial yang sudah dibatasi cakupannya ke
  akun target.

---

## Backend — GCP Secret Manager {#backend-gcp-secret-manager}

`core.security.secrets.gcp`. Autentikasi token pembawa OAuth2 melalui
kredensial bawaan aplikasi, berkas JSON akun layanan, atau
token pembawa eksplisit.

### Konfigurasi {#configuration-2}

```verum
mount core.security.secrets.gcp.{GcpAuth, GcpSecretsClient};

public type GcpAuth is
    /// Jalur ke berkas kunci JSON akun layanan.
    | ServiceAccountJson(Text)
    /// Gunakan ADC — memeriksa env GOOGLE_APPLICATION_CREDENTIALS terlebih dahulu,
    /// lalu jatuh kembali ke server metadata GCP (169.254.169.254).
    | ApplicationDefault
    /// Token akses OAuth2 mentah (pengujian / peniruan lokal).
    | Bearer(Text);
```

### Klien {#client-2}

```verum
public type GcpSecretsClient is { /* Http1Client, base_url, project, status */ };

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

// GcpSecretsClient mengimplementasikan SecretStore.
implement SecretStore for GcpSecretsClient { /* mendelegasikan */ }
```

### Contoh cepat {#quick-example-1}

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

## Menggunakan protokol `SecretStore` secara generik {#using-the-secretstore-protocol-generically}

Tulis aplikasi Anda terhadap protokol; pilih backend pada
kode pengabelan (wiring):

```verum
async fn load_database_password<S: SecretStore>(
    store: &S,
) -> Result<Text, SecretError> {
    let secret = store.get(&SecretReference.latest("db/password")).await?;
    secret.as_text()
}

// Di main / pengabelan — kirim secara statis per backend:
let db_password = if cfg.prod {
    let store = VaultClient.connect(prod_vault_cfg).await.map_err(to_secret_error)?;
    load_database_password(&store).await?
} else {
    let store = AwsSecretsClient.connect(region, AwsCredentialProvider.Environment).await?;
    load_database_password(&store).await?
};
```

---

## Praktik terbaik {#best-practices}

### Ambil sekali, rotasi saat kedaluwarsa {#fetch-once-rotate-on-expiry}

JANGAN mengambil ulang pada setiap permintaan. Simpan rahasia di cache bersama
`expires_at`-nya; ambil ulang ketika cache tersisa `< 10 menit` sebelum kedaluwarsa.

```verum
type CachedSecret is {
    value: Secret,
    refresh_at: Instant,         // 10 menit sebelum expires_at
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

### Nolkan penyangga turunan saat drop {#zeroise-on-drop}

`Secret` menjaga field payload-nya tetap privat (diekspos baca-saja melalui `secret.data()`, `secret.as_text()`, dan `secret.reference()`). Setiap kali kode Anda menyalin materi rahasia ke dalam penyangga bita yang dapat dimutasi atau struct kunci, bersihkan slice tersebut dengan `core.subtle.zeroize.secure_zero(&mut [Byte])` setelah selesai:

```verum
mount core.subtle.zeroize.secure_zero;

type DerivedKey is { bytes: [Byte; 32] };

implement Drop for DerivedKey {
    fn drop(&mut self) {
        secure_zero(&mut self.bytes[..]);
    }
}
```

### Jangan pernah mencatat rahasia ke log {#never-log-secrets}

Tipe `Secret` tidak mengimplementasikan `Debug`. Jika Anda memerlukan
pengenal yang aman dicatat ke log, catat metadata **referensinya** (`secret.reference()`)
alih-alih `secret.data()` atau `secret.as_text()`.

### Rotasi rahasia, rotasi akses {#rotate-secrets-rotate-access}

Rahasia yang disimpan di Vault hanya seaman proses yang dapat
membacanya. Terapkan ACL berprinsip hak istimewa terkecil: "API penagihan dapat membaca
`kv/prod/db/billing-password`, tidak ada yang lain". Cabut akses ketika
anggota tim keluar.

### Pisahkan rahasia dari konfigurasi {#separate-secrets-from-configuration}

Rahasia tempatnya di penyimpanan rahasia. Konfigurasi **non-rahasia**
(batas waktu, feature flag, URL titik akhir) tempatnya di berkas konfigurasi,
`verum.toml`, atau layanan konfigurasi. Mencampur keduanya mempersulit
audit.

### Backend dev / pengujian {#dev-test-backends}

Tidak ada penyimpanan tiruan (mock) dalam-memori bawaan yang disertakan di
`core.security.secrets`. Untuk pengujian lokal, arahkan klien ke server dev
Vault lokal (`vault server -dev`), konfigurasikan
`AWS_ENDPOINT_URL_SECRETSMANAGER` / `GCP_SECRET_MANAGER_ENDPOINT`, atau sediakan
tipe buatan pengujian yang mengimplementasikan `SecretStore`.

---

## Tata letak berkas {#file-layout}

| Berkas | Peran |
|---|---|
| `core/security/secrets/core_protocol.vr` | Protokol `SecretStore`, `Secret`, `SecretError` |
| `core/security/secrets/aws.vr` | Klien AWS Secrets Manager |
| `core/security/secrets/gcp.vr` | Klien GCP Secret Manager |
| `core/security/secrets/vault.vr` | Klien HashiCorp Vault (KV v2) |
| `core/security/secrets/mod.vr` | Ekspor ulang publik |

## Modul terkait {#related-modules}

- [`core.security.spiffe`](/id/docs/stdlib/security/spiffe) — identitas
  beban kerja; sering kali menjadi metode auth untuk Vault (auth Kubernetes melalui
  token SA yang diproyeksikan).
- [`core.security.aead`](/id/docs/stdlib/security/aead) — untuk mengenkripsi
  rahasia berumur pendek dalam keadaan diam jika Anda menyimpannya di cache di luar penyimpanan.

## Referensi {#references}

- [HashiCorp Vault — KV v2 API](https://developer.hashicorp.com/vault/api-docs/secret/kv/kv-v2)
- [AWS Secrets Manager API](https://docs.aws.amazon.com/secretsmanager/latest/apireference/)
- [GCP Secret Manager API](https://cloud.google.com/secret-manager/docs/apis)
- [OWASP — Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
