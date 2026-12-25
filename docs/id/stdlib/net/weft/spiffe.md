---
sidebar_position: 11
title: "Identitas beban kerja SPIFFE"
description: "Mengonfigurasi TrustBundleProvider dan SpiffeAuthLayer milik Weft, menafsirkan penolakan kredensial HTTP, dan memeriksa semantik pencocokan Principal."
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal, dan AuthRejection diimplementasikan dalam core.net.weft.spiffe; verifikasi kriptografis SVID saat ini gagal secara tertutup sembari menunggu integrasi pemverifikasi, dan belum ada baris kesesuaian khusus di INVENTORY.md."
locale: "id"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "4b8f98e2ecf6ac7a"
slug: "/id/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` mengintegrasikan identitas beban kerja SPIFFE ke dalam
alur middleware Weft melalui `SpiffeAuthLayer<P>` dan `TrustBundleProvider`.
Semua item publik diekspor ulang dari payung `core.net.weft`.

:::warning{title="Keterbatasan validasi SVID gagal-tertutup saat ini"}
Kedua titik masuk validasi runtime (`runtime_validate_jwt_svid` dan
`runtime_validate_x509_svid` di `core/net/weft/spiffe.vr`) saat ini **gagal
secara tertutup** (*fail closed*) dan mengembalikan
`AuthRejection.InvalidCredential` setiap kali bundel kepercayaan yang cocok
tersedia. Akibatnya, `SpiffeAuthLayer` saat ini menolak setiap permintaan
dengan HTTP 401 (atau 403 bila tidak ada bundel kepercayaan yang dimuat), dan
tidak ada `Principal` terautentikasi yang mencapai penangan dalam hingga
verifikasi SVID kriptografis terpasang.
:::

## Tipe inti {#core-types}

```verum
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
```

- `SpiffeAuthLayer.jwt(provider)` dan `SpiffeAuthLayer.mtls(provider)` mengambil kepemilikan satu `TrustBundleProvider` di dalam `Shared<P>`. Membungkus penangan melalui `ServiceBuilder.layer(&auth)` berbagi handle penyedia yang sama sehingga bundel kepercayaan dapat disegarkan di tempat.
- `JwtBundle` dan `X509Bundle` berasal dari `core.security.spiffe.svid`.

## Penanganan permintaan dan pemetaan penolakan HTTP {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: membaca header `authorization` dan mensyaratkan prefiks `Bearer `.
- **`AuthMode.Mtls`**: membaca teks sertifikat peer dari `x-weft-client-cert` (perlakukan header ini sebagai masukan tidak terverifikasi kecuali dibersihkan dan diisi secara eksklusif oleh terminator TLS tepercaya).
- Saat validasi berhasil, `SpiffeAuthHandler` membubuhkan `x-weft-spiffe-id` dengan `principal.spiffe_id().to_uri()` sebelum memanggil penangan dalam.
- Saat ditolak, `SpiffeAuthHandler<P, H>` mengembalikan `Response` HTTP lengkap (mempertahankan `Handler.Error = H.Error`):

| Kondisi permintaan | Varian `AuthRejection` | Status HTTP | Badan respons |
| --- | --- | :---: | --- |
| Header wajib tidak ada | `MissingCredential` | `401` | `missing credential` |
| Header JWT tidak memiliki prefiks `Bearer ` | `InvalidCredential` | `401` | `invalid credential` |
| Kredensial ada, bundel kepercayaan yang cocok tidak ada | `UntrustedSource` | `403` | `untrusted issuer` |
| Kredensial dan bundel kepercayaan yang cocok ada (jalur gagal-tertutup saat ini) | `InvalidCredential` | `401` | `invalid credential` |
| SVID kedaluwarsa | `Expired` | `401` | `credential expired` |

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

## Contoh server lengkap {#worked-server-example}

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer, TrustBundleProvider};
mount core.security.spiffe.svid.{JwtBundle, X509Bundle};

type StaticBundles is {
    jwt: Maybe<JwtBundle>,
    x509: Maybe<X509Bundle>,
};

implement TrustBundleProvider for StaticBundles {
    fn x509_bundle(&self) -> Maybe<X509Bundle> { self.x509.clone() }
    fn jwt_bundle(&self) -> Maybe<JwtBundle> { self.jwt.clone() }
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

async fn run_spiffe_server(bundles: StaticBundles) -> Result<(), Text> {
    let router = Router.new()
        .route("/whoami", Method.Get, WhoAmIHandler);

    let auth = SpiffeAuthLayer.jwt(bundles);
    let app = ServiceBuilder.new(router)
        .layer(&auth)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8443")?;
    server.serve().await
}
```

## Lihat juga {#see-also}

- [Ekstraktor Handler & FromRequest](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Model galat](./error)
