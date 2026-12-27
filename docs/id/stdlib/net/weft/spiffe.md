---
sidebar_position: 11
title: "Identitas beban kerja SPIFFE"
description: "Mengonfigurasi TrustBundleProvider dan SpiffeAuthLayer milik Weft, validator JWT-SVID dan X.509-SVID Verum murni, penolakan kredensial HTTP, serta semantik pencocokan Principal."
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal, AuthRejection, serta validator kriptografis JWT-SVID dan X.509-SVID Verum murni (validate_jwt_svid, validate_jwt_svid_at, validate_x509_svid, validate_x509_svid_at) diimplementasikan dalam core.net.weft.spiffe; belum ada baris kesesuaian khusus di INVENTORY.md."
locale: "id"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "871982a9bcd8774c"
slug: "/id/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` mengintegrasikan identitas beban kerja SPIFFE ke dalam
alur middleware Weft melalui `SpiffeAuthLayer<P>` dan `TrustBundleProvider`,
didukung oleh validator kriptografis Ring-5 Verum murni untuk kredensial
JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) dan X.509-SVID
(`validate_x509_svid` / `validate_x509_svid_at`). Semua item publik diekspor
ulang dari payung `core.net.weft`.

## Mulai cepat {#quick-start}

Urai pengidentifikasi beban kerja SPIFFE dan periksa varian `AuthMode` serta `AuthRejection`:

```verum
mount core.net.weft.spiffe.{AuthMode, AuthRejection};
mount core.security.spiffe.id.{SpiffeId};

fn main() {
    let mode = AuthMode.Jwt;
    let rej = AuthRejection.MissingCredential;
    let id = SpiffeId.parse(&"spiffe://prod.example.org/ns/api/sa/gateway").unwrap();
    assert(mode is AuthMode.Jwt);
    assert(rej is AuthRejection.MissingCredential);
    assert_eq(id.trust_domain().as_str(), "prod.example.org");
    print(f"weft spiffe ok: {id.to_uri()}\n");
}
```

## Tipe inti {#core-types}

```verum
// Mengimplementasikan `Copy` dan `Clone`.
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;

public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};

implement<P: TrustBundleProvider + Send + Sync + 'static> SpiffeAuthLayer<P> {
    public fn jwt(provider: P) -> SpiffeAuthLayer<P>;
    public fn mtls(provider: P) -> SpiffeAuthLayer<P>;
}
```

- `SpiffeAuthLayer.jwt(provider)` dan `SpiffeAuthLayer.mtls(provider)` mensyaratkan `P: TrustBundleProvider + Send + Sync + 'static`, mengambil kepemilikan satu penyedia di dalam `Shared<P>` dan membungkus penangan ke dalam `SpiffeAuthHandler<P, H>`. Membungkus penangan melalui `ServiceBuilder.layer(&auth)` berbagi handle penyedia yang sama sehingga bundel kepercayaan dapat disegarkan di tempat.
- `JwtBundle` dan `X509Bundle` berasal dari `core.security.spiffe.svid`.

## Validator SVID kriptografis {#cryptographic-svid-validators}

Kedua mode middleware mendelegasikan ke validator Ring-5 Verum murni yang juga
dapat dipanggil secara langsung dalam kode aplikasi atau pengujian unit
deterministik:

```verum
public fn validate_jwt_svid(token: &Text, bundle: &JwtBundle)
    -> Result<Principal, AuthRejection>;

public fn validate_jwt_svid_at(token: &Text, bundle: &JwtBundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid(cert_pem: &Text, bundle: &X509Bundle)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid_at(cert_pem: &Text, bundle: &X509Bundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;
```

`validate_jwt_svid` dan `validate_x509_svid` mengevaluasi kedaluwarsa
terhadap waktu epoch jam dinding saat ini
(`core.time.system_time.epoch_seconds()`). Padanannya `*_at` menerima stempel
waktu Unix eksplisit (`now_unix: Int`) untuk verifikasi deterministik tanpa
ketergantungan pada jam.

### Validasi JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) {#jwt-svid-validation-validatejwtsvid-validatejwtsvidat}

1. **Penegakan header & algoritma**: mendekode header terproteksi JWS melalui `core.security.jwt.decode_header_only`, menolak `alg=none` (`JwtError.AlgNone`), HMAC simetris, serta seluruh algoritma non-EdDSA, dan hanya menerima `JwtAlgorithm.EdDSA`.
2. **Penguraian JWKS Ed25519 RFC 7517**: mengurai `bundle.jwks()` dengan pendekodean JSON ketat (`core.encoding.json.decode_bytes_strict`, dibatasi 1 MiB) dan mengekstrak kunci publik `"kty": "OKP"` / `"crv": "Ed25519"` (mematuhi `"alg": "EdDSA"` dan `"use": "sig"` opsional, memvalidasi materi kunci publik `"x"` 32-byte base64url kanonis tanpa padding sepanjang 43 karakter, serta menolak entri `"kid"` duplikat atau JWK apa pun yang mengandung field kunci privat `"d"`). Pemilihan kunci mencocokkan `kid` header atau jatuh kembali ke satu-satunya kunci dalam bundel berkunci tunggal; bundel salah format, `kid` tidak dikenal, atau pencarian multi-kunci yang ambigu mengembalikan `AuthRejection.UntrustedSource`.
3. **Verifikasi tanda tangan EdDSA & waktu**: memverifikasi JWS ringkas secara kriptografis melalui `core.security.jwt.verify_compact` dengan `VerifyOptions.new([JwtAlgorithm.EdDSA], now_unix, 60)` (kelonggaran selisih jam 60 detik pada `exp` dan `nbf`).
4. **Klaim SPIFFE wajib & pengikatan domain kepercayaan**: mensyaratkan klaim `exp` numerik (menolak token kedaluwarsa dengan `AuthRejection.Expired`) dan klaim `sub` string yang dapat diurai melalui `SpiffeId.parse`. Memverifikasi `spiffe_id.is_member_of(bundle.trust_domain())`, mengembalikan `AuthRejection.UntrustedSource` jika domain kepercayaan tidak cocok.
5. **Konstruksi Principal**: menyalin klaim JWT tingkat atas bertipe string, integer, dan boolean ke dalam `Principal.claims` (`Map<Text, Text>`, kunci yang pertama kali terlihat menang) serta mengatur `Principal.expires_at` dari sisa masa aktif hingga `exp`.

### Validasi X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`) {#x-509-svid-validation-validatex509svid-validatex509svidat}

1. **Rantai PEM & pendekodean DER**: mendekode sertifikat daun (*leaf*) dan sertifikat perantara opsional dari PEM melalui `Certificate.from_pem_chain(cert_pem)` serta mengurai setiap sertifikat dengan `core.security.x509.certificate.parse_certificate`.
2. **Pemeriksaan daun SPIFFE**: menolak sertifikat daun mana pun dengan `BasicConstraints cA=TRUE` (`leaf.is_ca()`), mensyaratkan `leaf.allows_client_auth()` (EKU tidak ada atau mengizinkan `clientAuth` / `anyExtendedKeyUsage`), dan mensyaratkan `leaf.uri_sans()` berisi **tepat satu** URI SAN yang dapat diurai sebagai `SpiffeId` milik `bundle.trust_domain()` (mengembalikan `AuthRejection.UntrustedSource` untuk domain kepercayaan yang tidak cocok).
3. **Pembangunan & validasi jalur RFC 5280 §6.1**: memuat `bundle.cas()` ke dalam `core.security.x509.trust_store.TrustStore`, membangun rantai kandidat dengan `core.security.x509.path_building.build_paths(&leaf, &intermediates, &trust)`, dan menjalankan `core.security.x509.path_validation.validate_path` (`input_default(chain, now_unix)`) untuk memverifikasi tanda tangan, interval validitas, perantaian DN penerbit/subjek, batas CA/keyCertSign/pathLen, batasan nama, dan ekstensi kritis. Jika tidak ada jalur kandidat yang valid, `PathError.Expired` apa pun dipetakan ke `AuthRejection.Expired` dan kesalahan validasi lainnya dipetakan ke `AuthRejection.InvalidCredential`.
4. **Konstruksi Principal**: menurunkan `expires_at` dari `leaf.validity_unix_bounds()` (`notAfter`) dan mengisi `Principal.claims` dengan `"spiffe.trust_domain"` dan `"spiffe.path"`.

## Penanganan permintaan dan pemetaan penolakan HTTP {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: membaca header `authorization`, mensyaratkan prefiks `Bearer `, dan memanggil `validate_jwt_svid` terhadap `provider.jwt_bundle()`.
- **`AuthMode.Mtls`**: membaca rantai sertifikat PEM dari `x-weft-client-cert` dan memanggil `validate_x509_svid` terhadap `provider.x509_bundle()` (perlakukan header ini sebagai masukan tidak terverifikasi kecuali dibersihkan dan diisi secara eksklusif oleh terminator TLS tepercaya).
- Saat validasi berhasil, `SpiffeAuthHandler` membubuhkan `x-weft-spiffe-id` dengan `principal.spiffe_id().to_uri()` sebelum memanggil penangan dalam.
- Saat ditolak, `SpiffeAuthHandler<P, H>` mengembalikan `Response` HTTP lengkap (mempertahankan `Handler.Error = H.Error`):

| Kondisi permintaan | Varian `AuthRejection` | Status HTTP | Badan respons |
| --- | --- | :---: | --- |
| Header wajib tidak ada | `MissingCredential` | `401` | `missing credential` |
| Header JWT tidak memiliki prefiks `Bearer `, memakai `alg=none` atau algoritma tidak didukung, gagal verifikasi EdDSA, atau `exp`/`sub` hilang/salah format | `InvalidCredential` | `401` | `invalid credential` |
| PEM/DER X.509 salah format, daun memiliki `cA=TRUE`, EKU melarang `clientAuth`, jumlah URI SAN bukan 1 atau SPIFFE ID tidak valid, atau validasi jalur RFC 5280 §6.1 gagal | `InvalidCredential` | `401` | `invalid credential` |
| JWT-SVID kedaluwarsa (`exp` melampaui kelonggaran 60 dtk) atau rantai sertifikat X.509-SVID kedaluwarsa | `Expired` | `401` | `credential expired` |
| Bundel kepercayaan tidak ada/salah format, `kid` JWK tidak dikenal/ambigu, tidak ada jalur X.509 ke CA bundel, atau SPIFFE ID di luar `bundle.trust_domain()` | `UntrustedSource` | `403` | `untrusted issuer` |

`AuthRejection` mengekspos `http_status(&self) -> Int`,
`public_message(&self) -> Text`, dan mengimplementasikan `IntoResponse`.

## Pemeriksaan `Principal` {#principal-inspection}

`Principal` merepresentasikan identitas SPIFFE yang tervalidasi dan mengekspos:

| Metode | Tanda tangan | Semantik |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Meminjam SPIFFE ID yang terurai |
| `expires_at` | `expires_at(&self) -> Instant` | Mengembalikan stempel waktu kedaluwarsa kredensial |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Meminjam klaim JWT/SVID yang terverifikasi |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | Membandingkan `spiffe_id.to_uri()` segmen demi segmen (berpemisah `/`); `*` mencocokkan satu segmen penuh tanpa melintasi `/` |

## Contoh middleware lengkap {#worked-server-example}

```verum
mount core.base.protocols.{Send, Sync};
mount core.net.http.{Method, Response};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthHandler, SpiffeAuthLayer, TrustBundleProvider};
mount core.security.spiffe.svid.{JwtBundle, X509Bundle};

type StaticBundles is {
    trust_domain: Text,
    jwks_json: Text,
};

implement Send for StaticBundles {}
implement Sync for StaticBundles {}

implement TrustBundleProvider for StaticBundles {
    fn x509_bundle(&self) -> Maybe<X509Bundle> { Maybe.None }
    fn jwt_bundle(&self) -> Maybe<JwtBundle> {
        Maybe.Some(JwtBundle.new(self.trust_domain.clone(), self.jwks_json.clone()))
    }
    fn reload(&self) -> Result<(), Text> { Result.Ok(()) }
}

type WhoAmIHandler is ();

implement Handler for WhoAmIHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let caller = match req.header(&"x-weft-spiffe-id") {
            Maybe.Some(id) => id.clone(),
            Maybe.None     => "unauthenticated",
        };
        Result.Ok(resp_text(f"caller={caller}"))
    }
}

fn build_spiffe_app(bundles: StaticBundles) -> SpiffeAuthHandler<StaticBundles, Router> {
    let router = Router.new()
        .route("/whoami", Method.Get, WhoAmIHandler);

    let auth = SpiffeAuthLayer.jwt(bundles);
    ServiceBuilder.new(router)
        .layer(&auth)
        .build()
}
```

## Lihat juga {#see-also}

- [`core.security.spiffe`](/id/docs/stdlib/security/spiffe) — `SpiffeId`, `X509Svid`, `JwtSvid`, bundel kepercayaan, serta pembantu `X509Certificate.{allows_client_auth, uri_sans}`.
- [Ekstraktor Handler & FromRequest](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Model galat](./error)
