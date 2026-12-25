---
sidebar_position: 11
title: Identitas beban kerja SPIFFE
description: Mengonfigurasi sumber bundel kepercayaan bersama Weft dan menafsirkan penolakan kredensial HTTP.
locale: "id"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "312d4a5c64c36d97"
slug: "/id/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)` dan `SpiffeAuthLayer.mtls(provider)` membungkus handler Weft. Kedua konstruktor mengambil kepemilikan satu `TrustBundleProvider` di dalam `Shared<P>`. Handler yang dibangun dari lapisan yang sama melalui `Layer.wrap` berbagi penyedia tersebut, sehingga cache bundel kepercayaannya dapat disegarkan di tempat. Penyedia harus mengimplementasikan `TrustBundleProvider + Send + Sync + 'static`.

Semua item publik di `core.net.weft.spiffe` juga diekspor ulang dari modul payung `core.net.weft`.

```verum
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;
```

## Penanganan permintaan {#request-handling}

Lapisan JWT membaca header `authorization` dan mensyaratkan prefiks `Bearer `. Lapisan mTLS membaca teks sertifikat yang disediakan di `x-weft-client-cert`; perlakukan teks tersebut sebagai input yang belum terverifikasi.

Dalam kedua mode, fungsi verifikasi Weft saat ini (`runtime_validate_jwt_svid` dan `runtime_validate_x509_svid` di `core/net/weft/spiffe.vr`) gagal secara tertutup (fail closed) dan mengembalikan `AuthRejection.InvalidCredential` setiap kali bundel tersedia. Oleh karena itu setiap permintaan menerima penolakan, dan aplikasi dalam tidak menerima principal terotentikasi. Ketika verifikasi berhasil, `SpiffeAuthHandler` menandai `x-weft-spiffe-id` dengan `principal.spiffe_id().to_uri()` sebelum memanggil handler dalam.

| Input | Varian penolakan | Status HTTP | Badan respons |
|---|---|---|---|
| Kredensial yang diperlukan tidak ada | `MissingCredential` | 401 | `missing credential` |
| Header JWT tidak memiliki prefiks `Bearer ` | `InvalidCredential` | 401 | `invalid credential` |
| Kredensial ada, bundel kepercayaan yang sesuai tidak ada | `UntrustedSource` | 403 | `untrusted issuer` |
| Kredensial dan jenis bundel yang cocok ada | `InvalidCredential` | 401 | `invalid credential` |

`AuthRejection.Expired` dipetakan ke status HTTP 401 dengan badan `credential expired`. `AuthRejection` mengekspos `http_status(&self) -> Int`, `public_message(&self) -> Text`, dan mengimplementasikan `IntoResponse`.

Penolakan adalah respons HTTP yang selesai. `SpiffeAuthHandler<P, H>` mengimplementasikan `Handler`, dan tipe asosiasi `Error`-nya tetap menjadi `H.Error` milik handler dalam.

## Bundel kepercayaan {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

Lapisan meminta bundel yang sesuai kepada penyedia pada setiap permintaan yang menyertakan kredensial dalam bentuk yang diharapkan. Penyedia memiliki cache, kebijakan penyegaran, dan pekerjaan penyegaran latar belakangnya. `JwtBundle` dan `X509Bundle` dideklarasikan di `core.security.spiffe.svid`.

## Data principal {#principal-data}

`Principal` adalah tipe rekaman yang merepresentasikan identitas SPIFFE tervalidasi dengan pengakses berikut:

```text
Principal.spiffe_id(&self) -> &SpiffeId
Principal.expires_at(&self) -> Instant
Principal.claims(&self) -> &Map<Text, Text>
Principal.matches(&self, pattern: &Text) -> Bool
```

`Principal.matches(pattern)` membandingkan URI dari `spiffe_id.to_uri()` satu segmen berbatas `/` pada satu waktu. Tanda `*` mencocokkan satu segmen utuh dan tidak melintasi `/`. Gerbang permintaan tidak dapat menghasilkan `Principal` sampai verifikasi kredensial berhasil.

Lihat [kontrak handler Weft](./handler) dan [komposisi lapisan](./service).
