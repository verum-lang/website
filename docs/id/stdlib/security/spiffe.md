---
sidebar_position: 10
title: "spiffe — identitas beban kerja (SPIFFE / SPIRE)"
description: "Identitas beban kerja SPIFFE — X.509-SVID, JWT-SVID, trust bundle, dan klien Workload API SPIRE."
status: partial
status_detail: "spiffe.id dan spiffe.svid berada di Cincin 5 (domain) serta lulus di bawah interpreter (core-tests/security/spiffe/{id, svid}); spiffe.workload_api berada di Cincin 5.5 (integration-client) dengan cakupan konstanta soket dan WorkloadApiError di core-tests/security/spiffe/workload_api, sementara RPC UDS agen SPIRE langsung memerlukan soket agen yang sedang berjalan."
locale: "id"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "2fef9aca4d0c452c"
slug: "/id/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — identitas beban kerja {#core-security-spiffe-workload-identity}

**Cincin 5 (`id`, `svid`) / Cincin 5.5 (`workload_api`) — URI SPIFFE, SVID X.509/JWT, dan klien SPIRE Workload API Verum murni**

:::note{title="Implementasi transpor dan cakupan pengujian"}

`core.security.spiffe.workload_api` mengimplementasikan SPIFFE Workload API
secara langsung dalam Verum murni sebagai gRPC di atas HTTP/2 pada soket domain Unix
(`core.net.unix`, `core.net.http2`, `core.protobuf.wire`, dan
`core.security.x509`).

Penguraian SPIFFE ID, validasi, tipe SVID/bundle, serta konstanta soket dan
taksonomi galat Workload API diuji di
`core-tests/security/spiffe/{id, svid, workload_api}` (lulus di bawah
interpreter). Pemanggilan Workload API ujung-ke-ujung membutuhkan soket agen
SPIRE yang sedang berjalan serta eksekusi runtime asinkron dan memerlukan
validasi integrasi terpisah.

:::


## Mulai cepat {#quick-start}

Urai dan validasi URI beban kerja SPIFFE tanpa memerlukan agen SPIRE yang sedang berjalan:

```verum
mount core.security.spiffe.id.{SpiffeId};

fn main() {
    let id = SpiffeId.parse(&"spiffe://prod.example.org/ns/payments/sa/checkout").unwrap();
    assert_eq(id.trust_domain().as_str(), "prod.example.org");
    assert_eq(id.path(), "/ns/payments/sa/checkout");
    assert(SpiffeId.parse(&"https://prod.example.org/wrong").is_err());
    print(f"spiffe ok: {id.to_uri()}\n");
}
```

## Apa itu SPIFFE dan mengapa penting? {#what-is-spiffe-and-why-does-it-matter}

**Secure Production Identity Framework For Everyone** (SPIFFE)
adalah jawaban standar industri atas pertanyaan yang tampak sederhana:
"apa identitas beban kerja ini?"

Dalam deployment cloud-native, model lama — firewall berbasis alamat IP,
akun layanan berumur panjang, mutual-TLS-dengan-sertifikat — tidak lagi memadai
pada skala besar:

- Pod bersifat efemeral; IP-nya terus berganti.
- Akun layanan Kubernetes hanya dapat diberi cakupan lokal klaster.
- Rotasi sertifikat yang dikelola secara manual rawan kesalahan; pemadaman akibat
  kedaluwarsa sertifikat sudah terkenal (Microsoft Azure, Slack, GitHub, …).
- Armada multi-klaster dan multi-cloud membutuhkan ruang nama identitas yang seragam.

SPIFFE menyelesaikan masalah ini dengan:

1. **SPIFFE ID** — sebuah URI yang menamai beban kerja secara seragam di seluruh
   infrastruktur: `spiffe://<trust-domain>/<path>`.
2. **SVID** — kredensial kriptografis yang membuktikan ID tersebut. Tersedia dua
   varian: X.509-SVID (sertifikat) dan JWT-SVID (token pembawa / bearer token).
3. **Workload API** — agen soket domain Unix lokal
   (biasanya [SPIRE](https://spiffe.io/docs/latest/spire-about/))
   yang membagikan SVID berumur pendek dan merotasinya secara otomatis.
4. **Trust bundle** — kunci publik yang digunakan untuk memverifikasi SVID dari
   beban kerja mitra.

### Janji tiga bagian {#the-three-part-promise}

1. **Kredensial berumur pendek** — SVID biasanya berlaku selama 1 jam,
   dan dirotasi pada menit ke-30. Kunci yang hilang cepat menjadi tidak berguna.
2. **Tanpa otoritas ambien** — proses yang menginginkan identitas
   harus terhubung ke soket workload-API lokal, membuktikan identitas yang
   diatestasi kernel (UID, jalur berkas eksekusi, metadata pod K8s).
   Agen kemudian menerbitkan SVID.
3. **Lintas platform** — identitas berfederasi di seluruh klaster K8s,
   VM, bare-metal, dan serverless. Satu protokol; `spiffe://prod/service`
   memiliki makna yang stabil terlepas dari apakah beban kerja berjalan di
   AWS EKS, GKE, VM, atau rak bare-metal.

## Integrasi Verum {#verum-s-integration}

Tiga berkas di `core/security/spiffe/`:

| Berkas | Peran |
|---|---|
| `id.vr` | Tipe `SpiffeId` — mengurai, memvalidasi, merender URI `spiffe://...` |
| `svid.vr` | `X509Svid`, `JwtSvid`, trust bundle — kredensial bertipe + status verifikator |
| `workload_api.vr` | Klien SPIRE Workload API — mengambil SVID, mengalirkan pembaruan rotasi |

Ditambah middleware Weft tingkat lebih tinggi
([`core.net.weft.spiffe`](/id/docs/stdlib/net/weft/spiffe) — tidak berada di
sub-pohon ini) yang membungkus tipe-tipe tersebut dalam `SpiffeAuthLayer<P>`
dan menyediakan validator kriptografis Cincin-5 Verum murni baik untuk
JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) maupun X.509-SVID
(`validate_x509_svid` / `validate_x509_svid_at`).

---

## `SpiffeId` — identitas {#spiffeid-the-identity}

### Bentuk {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // mirip DNS, mis. "prod.example.com"
    path: Text,                 // komponen jalur, mis. "/ns/team/sa/billing"
};
```

Sebuah URI SPIFFE ID terlihat seperti:

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
         trust domain              path
```

### API {#api}

```verum
implement SpiffeId {
    // Konstruksi
    public fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // Pengakses
    public fn trust_domain(&self) -> &Text;
    public fn path(&self) -> &Text;
    public fn is_trust_domain_id(&self) -> Bool;   // true jika dan hanya jika tanpa komponen jalur

    // Perenderan
    public fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // Kueri
    public fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### Aturan validasi (dari spesifikasi SPIFFE) {#validation-rules-from-the-spiffe-spec}

Trust domain:

- 1–255 byte.
- Hanya huruf kecil `a-z`, `0-9`, `-`, `.`, `_` (huruf besar ditolak dengan `InvalidCharacters`; hanya prefiks skema `spiffe://` yang dicocokkan tanpa peka huruf besar/kecil).

Jalur (path):

- Dimulai dengan `/` (atau kosong untuk ID khusus trust-domain).
- Karakter yang diizinkan oleh `validate_path`: `a-z`, `A-Z`, `0-9`, `-`, `.`, `_`, `~`, `/`, `:`, `@`, `%` (sub-delim RFC 3986 tidak diterima).
- Panjang total URI ≤ 2048 byte.

Masukan yang tidak valid mengembalikan galat bertipe (`SpiffeId.parse` melaporkan skema yang salah sebagai `MissingScheme`; `InvalidScheme` dicadangkan di dalam enum):

```verum
public type SpiffeIdError is
    | Empty
    | MissingScheme
    | InvalidScheme(Text)
    | EmptyTrustDomain
    | InvalidTrustDomain { reason: Text }
    | PathTooLong { len: Int }
    | InvalidCharacters { at: Int, character: Byte };
```

### Contoh singkat {#quick-example}

```verum
mount core.security.spiffe.id.{SpiffeId};

let id = SpiffeId.parse(&"spiffe://prod.example.com/ns/billing/sa/api")?;
assert_eq(id.trust_domain(), &"prod.example.com");
assert_eq(id.path(), &"/ns/billing/sa/api");
assert(id.is_member_of(&"prod.example.com"));
```

---

## SVID — kredensial {#svids-credentials}

Dua varian, masing-masing dengan tipe *trust bundle* pasangannya.

### `X509Svid` — berbasis sertifikat {#x509svid-certificate-based}

```verum
// svid.vr menggunakan ulang tipe sertifikat dan kunci dari tumpukan X.509
// alih-alih mendefinisikan varian blob DER sendiri — satu parser, satu audit.
mount core.security.x509.credential.{Certificate, PrivateKey};

public type X509Svid is {
    /// SPIFFE ID yang terikat di URI SAN sertifikat daun.
    id: SpiffeId,
    /// Sertifikat daun terlebih dahulu, diikuti rantai perantara.
    cert_chain: List<Certificate>,
    /// Kunci privat untuk sertifikat daun (biasanya ECDSA-P256 atau Ed25519).
    /// SENSITIF — hapus bersih sebelum dilepaskan.
    private_key: PrivateKey,
    /// NotAfter dari sertifikat daun.
    expires_at: Instant,
};

implement X509Svid {
    public fn new(id: SpiffeId, cert_chain: List<Certificate>,
                  private_key: PrivateKey, expires_at: Instant) -> X509Svid;
    public fn id(&self) -> &SpiffeId;
    public fn cert_chain(&self) -> &List<Certificate>;
    public fn private_key(&self) -> &PrivateKey;
    public fn expires_at(&self) -> Instant;
    public fn is_expired(&self, now: Instant) -> Bool;
}

public type X509Bundle is {
    trust_domain: Text,
    /// Sertifikat CA yang berwenang menandatangani SVID mitra untuk trust domain ini.
    cas: List<Certificate>,
};

implement X509Bundle {
    public fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    public fn trust_domain(&self) -> &Text;
    public fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// Satu entri per trust domain — deployment berfederasi menyimpan banyak;
    /// deployment domain tunggal menyimpan tepat satu.
    bundles: List<X509Bundle>,
};
```

Kasus penggunaan — **mutual TLS dengan identitas SPIFFE di SAN sertifikat**.
Sertifikat klien pada jabat tangan TLS adalah sebuah `X509Svid`; server
memverifikasinya terhadap `X509BundleSet` miliknya. Identitas mitra = URI SPIFFE
SAN di dalam sertifikat terverifikasi.

#### Pembantu sertifikat X.509 untuk verifikasi SPIFFE (`core.security.x509`) {#x-509-certificate-helpers-for-spiffe-verification-core-security-x509}

`X509Certificate` dalam `core.security.x509.certificate` (diekspor ulang dari `core.security.x509`) mengekspos dua pengakses tingkat tinggi yang digunakan selama validasi X.509-SVID SPIFFE bersama `is_ca()` dan verifikasi jalur RFC 5280 §6.1:

| Metode | Tanda tangan | Semantik |
| --- | --- | --- |
| `allows_client_auth` | `public fn allows_client_auth(&self) -> Bool` | Mengembalikan `true` ketika ekstensi `extendedKeyUsage` tidak ada (permisif) atau menyertakan `ExtKeyUsagePurpose.ClientAuth` / `ExtKeyUsagePurpose.AnyPurpose`. |
| `uri_sans` | `public fn uri_sans(&self) -> List<Text>` | Mengembalikan seluruh Subject Alternative Name `uniformResourceIdentifier` (`GeneralName.Uri`) (RFC 5280 §4.2.1.6). Sertifikat daun X.509-SVID SPIFFE harus membawa tepat satu URI SAN yang mengodekan `SpiffeId` yang valid. |

```verum
mount core.security.x509.{parse_certificate};
mount core.security.spiffe.id.{SpiffeId};

fn inspect_svid_leaf(leaf_der: &[Byte]) -> Result<SpiffeId, Text> {
    let cert = match parse_certificate(leaf_der) {
        Result.Ok(c)  => c,
        Result.Err(e) => return Result.Err(f"bad certificate DER: {e}"),
    };
    if cert.is_ca() || !cert.allows_client_auth() {
        return Result.Err("leaf certificate is not eligible for SPIFFE clientAuth");
    }
    let uris = cert.uri_sans();
    if uris.len() != 1 {
        return Result.Err("X.509-SVID leaf must contain exactly one URI SAN");
    }
    match SpiffeId.parse(&uris[0]) {
        Result.Ok(id) => Result.Ok(id),
        Result.Err(e) => Result.Err(f"invalid SPIFFE URI SAN: {e}"),
    }
}
```

Untuk verifikasi trust-bundle penuh — memadukan `allows_client_auth()`, `uri_sans()`, pengikatan trust-domain, dan `build_paths` / `validate_path` RFC 5280 §6.1 — lihat [`core.net.weft.spiffe`](/id/docs/stdlib/net/weft/spiffe).

### `JwtSvid` — berbasis token {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// SPIFFE ID subjek (salinan klaim "sub" JWT).
    id: SpiffeId,
    /// Daftar audiens — klaim "aud" JWT.
    audiences: List<Text>,
    /// JWT terserialisasi ringkas ("header.payload.signature").
    token: Text,
    /// Klaim "exp" yang telah diurai.
    expires_at: Instant,
    /// Klaim "iat" yang telah diurai, jika ada.
    issued_at: Maybe<Instant>,
    /// Klaim tersisa sebagai passthrough JSON opak.
    extra_claims: Text,
};

implement JwtSvid {
    public fn new(
        id: SpiffeId,
        audiences: List<Text>,
        token: Text,
        expires_at: Instant,
        issued_at: Maybe<Instant>,
        extra_claims: Text,
    ) -> JwtSvid;
    public fn id(&self) -> &SpiffeId;
    public fn token(&self) -> &Text;
    public fn audiences(&self) -> &List<Text>;
    public fn expires_at(&self) -> Instant;
    public fn issued_at(&self) -> &Maybe<Instant>;
    public fn is_expired(&self, now: Instant) -> Bool;
}

public type JwtBundle is {
    trust_domain: Text,
    /// JSON berformat JWKS berisi kunci penandatanganan tepercaya (RFC 7517).
    jwks: Text,
};

implement JwtBundle {
    public fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    public fn trust_domain(&self) -> &Text;
    public fn jwks(&self) -> &Text;
}
```

Kasus penggunaan — **HTTP `Authorization: Bearer ...` untuk autentikasi
antar-layanan** ketika mTLS tidak praktis (proksi menghapus sertifikat klien,
klien peramban, dll.). JWT membawa SPIFFE ID di dalam klaim `sub`-nya.

### Himpunan bundle dan respons {#bundle-sets}

`X509BundleSet` dan `JwtBundleSet` menyimpan satu bundle per trust domain
(`empty()`, `insert(bundle)`, `get(trust_domain)`, `all()`) — beban kerja
umumnya perlu memverifikasi mitra dari trust domain-nya sendiri DAN
domain berfederasi mana pun yang berinteroperasi dengannya. Workload API
membungkus batch dalam `X509SvidResponse` (`public svids`, `public bundles`, `new(...)`),
`JwtSvidResponse` (`public svids`, `new(...)`), dan `JwtBundlesResponse`
(`public bundles`, `new(...)`).

---

## Klien Workload API — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

SPIRE Workload API berjalan sebagai agen lokal yang mendengarkan pada soket
domain Unix (bawaan `unix:///tmp/spire-agent/public/api.sock` atau
`unix:///run/spire/sockets/agent.sock`). Proses terhubung dan menerima
SVID + bundle, yang dirotasi secara otomatis.

### Penemuan soket {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

Menentukan jalur soket:

1. Variabel lingkungan `SPIFFE_ENDPOINT_SOCKET` (menghapus prefiks awal `"unix://"`; mengembalikan `NoEndpointConfigured` jika disetel ke `""` atau `"unix://"`).
2. Jika tidak, mundur ke `DEFAULT_SOCKET` (`"/tmp/spire-agent/public/api.sock"`).

### Klien {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    // ditambah status sesi internal HTTP/2-di-atas-UDS yang opak
};

implement WorkloadApiClient {
    /// Terhubung menggunakan variabel lingkungan / jalur soket bawaan.
    public async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// Terhubung ke jalur UDS eksplisit (pengujian / deployment non-standar).
    public async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    public fn socket_path(&self) -> &Text;

    /// Pengambilan X.509-SVID sekali jalan. Untuk aplikasi yang sadar rotasi gunakan
    /// `x509_svid_stream` yang menghasilkan pembaruan pada setiap rotasi.
    public async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// Pembaruan X.509-SVID mengalir. Menghasilkan nilai pada setiap rotasi dan
    /// perubahan trust-bundle. Mematuhi `token` untuk pembatalan.
    public fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// Ambil JWT-SVID bertanda tangan untuk audiens tertentu. `subject`
    /// bersifat opsional — bila dihilangkan, agen memilih identitas bawaan
    /// untuk beban kerja ini.
    public async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// Alirkan pembaruan trust-bundle JWT.
    public fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// Validasi JWT-SVID terhadap audiens yang diberikan menggunakan
    /// bundle milik agen sendiri — praktis jika Anda tidak ingin mengelola
    /// bundle sendiri.
    public async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    public async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

`X509SvidStream` dan `JwtBundlesStream` keduanya mengimplementasikan
[`Stream`](/id/docs/stdlib/async#stream) dan
[`AsyncIterator`](/id/docs/stdlib/async#stream) — gunakan
`.poll_next(cx)` atau `for await item in stream { ... }`.

### Galat {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET disetel ke "" / "unix://" atau connect_to("")
    | ConnectFailed(UnixError)          // koneksi soket gagal
    | HandshakeFailed(Text)             // jabat tangan gRPC / galat TLS
    | RpcError { public code: Int, public message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // SPIFFE ID buruk pada SVID yang dikembalikan
    | NoIdentityAvailable               // agen tidak punya SVID untuk beban kerja ini
    | Cancelled                          // token pembatalan dipicu
    | Closed;                            // klien sudah ditutup
```

### Contoh singkat — mengambil SVID satu kali {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn get_my_identity() -> Result<(), WorkloadApiError> {
    // connect() otomatis menyelesaikan variabel lingkungan SPIFFE_ENDPOINT_SOCKET
    // atau mundur ke jalur bawaan.
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Result.Ok(())
}
```

### Contoh singkat — rotasi otomatis {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn run_with_rotation(mut app_tls_config: TlsConfig) -> Result<(), WorkloadApiError> {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await?;

    // Aliran menghasilkan SVID baru setiap kali SPIRE merotasinya.
    let mut stream = client.x509_svid_stream(&token);

    // Tugas latar belakang yang memuat ulang konfigurasi TLS setiap kali SVID baru
    // tiba. Batalkan `token` untuk membongkar aliran secara bersih.
    task.spawn(async {
        for await update in stream {
            match update {
                Result.Ok(resp) => reload_tls(&mut app_tls_config, &resp.svids[0]),
                Result.Err(e)   => log_error(&f"SVID stream error: {e}"),
            }
        }
    });

    Result.Ok(())
}
```

Pasangkan aliran rotasi ini dengan implementasi `TrustBundleProvider` untuk
`SpiffeAuthLayer` milik [`core.net.weft.spiffe`](/id/docs/stdlib/net/weft/spiffe)
sehingga permintaan masuk diverifikasi terhadap trust bundle JWT dan X.509
yang terus diperbarui.

---

## Pola deployment {#deployment-patterns}

### mTLS dengan SPIFFE (layanan-ke-layanan) {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Service A │   │   SPIRE    │   │ Service B │
     │           │   │   agent    │   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid        (merotasi            X509Svid
       (bundle)         tiap 30 mnt)         (bundle)
                                          
       A berbicara TLS ke B:
         jabat tangan:  A menyajikan X509Svid miliknya (sertifikat klien)
                        B memverifikasi dengan bundle miliknya
                        A memverifikasi sertifikat B dengan bundle miliknya
         otorisasi:     A memeriksa SPIFFE ID di SAN sertifikat B
                        terhadap daftar izinkannya; B melakukan hal yang sama
```

### Token pembawa JWT-SVID {#jwt-svid-bearer-token}

```
     ┌───────────┐      ┌────────────┐    ┌──────────┐
     │ Service A │      │   SPIRE    │    │  API GW  │
     └─────┬─────┘      └─────┬──────┘    └────┬─────┘
           │ fetch_jwt_svid    │                 │
           │  (audience=gw)    ▼                 │
           │◀──── jwt ────┐                      │
           │              ▼                      │
           │       jwt:{sub:"spiffe://prod/A",   │
           │            aud:["gw"],              │
           │            exp:Instant+1h}          │
           │                                     │
           │ GET /api  Authorization: Bearer <jwt>
           │─────────────────────────────────────▶
           │                                     │ verifikasi tanda tangan dengan bundle
           │                                     │ periksa kecocokan sub di ACL
           │                                     │ periksa aud mengandung "gw"
           │                                     │ lanjutkan
```

---

## Pertimbangan keamanan {#security-considerations}

### Disiplin trust-domain {#trust-domain-discipline}

Beban kerja di dalam satu trust domain secara implisit memercayai SVID terbitan
SPIRE milik satu sama lain. Federasi lintas trust domain memerlukan
pertukaran *bundle* — administrator trust-domain menerbitkan bundle
mereka; mitra mengimpornya untuk memercayai SVID mereka.

Jangan mencampur trust domain secara sembarangan. Membuat `spiffe://staging/`
dan `spiffe://prod/` dengan bundle bersama setara dengan memberikan
identitas produksi kepada beban kerja staging.

### Rotasi SVID {#svid-rotation}

Beban kerja yang tidak mengambil pembaruan rotasi bundle akan mengalami pemadaman
saat SVID-nya kedaluwarsa. Selalu berlangganan aliran — jangan hanya memanggil
`fetch_*` sekali lalu menyimpannya di cache selamanya.

### Perlindungan kunci privat {#private-key-protection}

`X509Svid.private_key` bersifat sensitif. Jangan pernah:

- Mencatatnya ke log.
- Mengirimkannya ke luar beban kerja.
- Menulisnya ke disk tanpa enkripsi.

Pengiriman SPIRE melalui soket domain Unix lokal dirancang untuk
menjaga kunci tetap berada di memori proses; kunci tersebut tidak pernah menyentuh disk.

Hapus bersih byte kunci rahasia sebelum melepaskannya menggunakan
[`core.subtle.zeroize.secure_zero`](/id/docs/stdlib/subtle#zeroise-clearing-secrets-from-memory).

### Pergeseran jam {#clock-skew}

Kedaluwarsa SVID adalah waktu absolut. Beban kerja dengan jam yang sangat
bergeser akan terus menggunakan sertifikat yang sudah kedaluwarsa (penyerang menang) atau
menolak SVID yang valid (penolakan layanan terhadap dirinya sendiri). Jalankan NTP. Tolak
untuk memulai dengan selisih jam > 5 menit.

### Apa yang tidak dilakukan modul ini {#what-this-module-doesn-t-do}

- Modul ini tidak menjalankan SPIRE. Anda memerlukan deployment SPIRE — server
  (menerbitkan SVID), agen (soket lokal yang dihubungi modul ini),
  dan attestor (mekanisme yang digunakan agen untuk memverifikasi proses apa
  yang sedang terhubung).
- Modul ini tidak mengelola distribusi trust-bundle. Bundle berasal dari
  agen SPIRE (workload-API yang sama), dengan federasi bundle
  ditangani di tingkat server.
- `core.security.spiffe` menyediakan tipe identitas, SVID, trust-bundle, dan
  klien Workload API; verifikasi SVID kriptografis untuk beban kerja HTTP dan
  mTLS berada di
  [`core.net.weft.spiffe`](/id/docs/stdlib/net/weft/spiffe) (`validate_jwt_svid`
  / `validate_jwt_svid_at` dan `validate_x509_svid` / `validate_x509_svid_at`)
  yang dibangun di atas `core.security.jwt` dan `core.security.x509`.

---

## Tata letak berkas {#file-layout}

| Berkas | Peran |
|---|---|
| `core/security/spiffe/id.vr` | Tipe `SpiffeId` — mengurai + memvalidasi |
| `core/security/spiffe/svid.vr` | `X509Svid`, `JwtSvid`, bundle, respons |
| `core/security/spiffe/workload_api.vr` | Klien SPIRE Workload API |
| `core/security/spiffe/mod.vr` | Ekspor ulang publik |

## Modul terkait {#related-modules}

- [`core.net.weft.spiffe`](/id/docs/stdlib/net/weft/spiffe) — middleware HTTP
  Weft (`SpiffeAuthLayer`) serta validator kriptografis Cincin-5 Verum murni
  untuk JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) dan X.509-SVID
  (`validate_x509_svid` / `validate_x509_svid_at`).
- [`core.net.tls`](/id/docs/stdlib/net/tls/) — mengonsumsi `X509Svid` sebagai
  sertifikat identitas + `X509BundleSet` sebagai akar kepercayaan.
- [`core.security.secrets`](/id/docs/stdlib/security/secrets) — jika Anda
  memerlukan rahasia selain identitas (mis. kata sandi basis data),
  ambil dari penyimpanan rahasia.

## Referensi {#references}

- [Spesifikasi SPIFFE](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [Spesifikasi SPIFFE-ID](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [Spesifikasi X509-SVID](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [Spesifikasi JWT-SVID](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [Proyek SPIRE](https://spiffe.io/docs/latest/spire-about/)
