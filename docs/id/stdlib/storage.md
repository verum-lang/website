---
sidebar_position: 27
title: storage
description: Subsistem penyimpanan objek abstrak — protokol ObjectStore + adaptor konkret (kompatibel dengan S3 saat ini; GCS / Azure Blob / sistem berkas lokal di masa mendatang).
status: regression-only
locale: "id"
canonicalId: "stdlib/storage"
canonicalSha256: "df5a54e15d4a0047"
slug: "/id/docs/stdlib/storage"
---

# `core.storage` — Subsistem penyimpanan objek abstrak {#core-storage-abstract-object-storage-subsystem}

`core.storage` menyediakan antarmuka penyimpanan objek yang agnostik terhadap backend
(operasi get / put / head / delete / list / presign bergaya S3). Pengguna
memprogram terhadap protokol `ObjectStore` dan memilih adaptor konkret
pada saat konstruksi.

Disiplin komposisi yang sama seperti `core.cache` dan `core.search`:
urusan tingkat protokol (metadata objek, galat, opsi) berada di
`types.vr`; adaptor mendelegasikan ke kode khusus mesin (`core.storage.s3`
untuk backend apa pun yang kompatibel dengan S3: AWS S3, MinIO, Cloudflare R2,
Wasabi, Backblaze B2; adaptor masa mendatang untuk GCS, Azure Blob,
sistem berkas lokal).

## Tata letak {#layout}

| Berkas | Isi |
|---|---|
| `mod.vr` | ekspor ulang |
| `types.vr` | protokol `ObjectStore` + model Metadata / Error / Options |
| `s3/` | adaptor kompatibel S3 (AWS sigv4, MinIO, R2, Wasabi, B2) |

## Metadata objek dan opsi permintaan {#object-metadata-and-request-options}

`ObjectMetadata.new(key, content_length, content_type, etag, last_modified, user_metadata)`
mengembalikan `Result<ObjectMetadata, StorageError>`. Backend memasok jumlah byte sebesar
nol atau lebih dan waktu modifikasi `Rfc3339Time`. Pemanggil membacanya dengan
`content_length()` dan `last_modified()`. Pengakses lainnya adalah `key()`,
`content_type()`, `etag()`, dan `user_metadata()`. Perlakukan ETag sebagai nilai buram (opaque)
yang dipasok oleh backend.

Daftar S3 membaca ukuran dan waktu modifikasi dari layanan. PUT, GET,
dan HEAD saat ini melaporkan jam klien sebagai waktu modifikasi. GET berrentang (ranged GET)
melaporkan jumlah byte dari badan respons. HEAD melaporkan nol ketika
layanan menghilangkan Content-Length.

`UserMetadata` menyimpan nilai teks di bawah nama yang tidak peka huruf besar/kecil ASCII.
`insert("Owner", "first")` dan `insert("OWNER", "second")` merujuk ke entri yang
sama. Gunakan `get(&name)` untuk pencarian atau `as_map()` untuk iterasi baca-saja.
Adaptor S3 menambahkan prefiks `x-amz-meta-` saat unggah.

| Permintaan | Konstruksi dan batasan |
|---|---|
| PUT | `put_options_default()` memilih `application/octet-stream`. Atur `content_type`, `user_metadata`, `if_none_match` untuk penulisan khusus buat-baru, atau `if_match_etag` untuk penimpaan bersyarat. |
| GET | `get_options_default()` meminta seluruh objek. `with_range(start, end_inclusive)` menerima `0 <= start <= end_inclusive` dan mengembalikan `Result`. Baca rentang dengan `byte_range()` dan atur `if_none_match` untuk kondisi ETag. |
| LIST | `ListOptions.new(max_keys)` menerima 1 hingga 1000. Bidang opsionalnya adalah `prefix`, `delimiter`, dan `continuation_token`. `max_keys()` membaca kembali batas tersebut. |
| Presign | `PresignOptions.new(method, expires_seconds)` menerima 1 hingga 604800 detik. Metodenya adalah `Get`, `Put`, `Head`, dan `Delete`. `presign_options_get(seconds)` mengembalikan hasil terperiksa yang sama untuk GET. Penimpaan kueri masuk ke `extra_query`. |

`ListPage.objects` berisi metadata objek dan `ListPage.common_prefixes`
berisi grup yang dipilih oleh pembatas (delimiter). Teruskan kembali `next_token`
yang buram pada panggilan berikutnya. `None` mengakhiri daftar.

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Ok(options)
}
```

## Galat penyimpanan {#storage-errors}

`StorageError.InvalidOptions` membawa alasan mengapa rentang, ukuran halaman,
atau kedaluwarsa yang tidak valid ditolak. Panjang objek negatif dari adaptor menghasilkan
`StorageError.Backend`. Kasus lainnya adalah `NotFound`, `AccessDenied`,
`Network`, `InvalidKey`, `TooLarge { size, limit }`, `Conflict`, dan
`ChecksumMismatch { expected, computed }`. S3 memetakan HTTP 409 dan 412 pada
PUT bersyarat ke `Conflict`.

## Protokol ObjectStore {#objectstore-protocol}

```verum
public type ObjectStore is protocol {
    async fn put(&self, key: &Text, data: &List<Byte>, options: &PutOptions)
        -> Result<ObjectMetadata, StorageError>;
    async fn get(&self, key: &Text, options: &GetOptions)
        -> Result<(ObjectMetadata, List<Byte>), StorageError>;
    async fn head(&self, key: &Text)
        -> Result<ObjectMetadata, StorageError>;
    async fn delete(&self, key: &Text)
        -> Result<(), StorageError>;
    async fn list(&self, options: &ListOptions)
        -> Result<ListPage, StorageError>;
    fn presign(&self, key: &Text, options: &PresignOptions)
        -> Result<Text, StorageError>;
    async fn head_bucket(&self)
        -> Result<(), StorageError>;
};
```

`put` menyangga `List<Byte>` dalam satu permintaan tunggal. `delete` bersifat idempoten pada
S3. `head_bucket` mengeluarkan permintaan kesiapan tingkat bucket. `presign` menghitung
URL berbatas waktu secara lokal menggunakan SHA-256 dan HMAC-SHA-256.

Bangun klien S3 dengan `s3_config(endpoint, region, bucket, credentials)`
dan `s3_client(config, http)`. Bawaannya menempatkan bucket di dalam nama host.
Gunakan `config.with_path_style(true)` untuk menempatkan bucket di dalam jalur untuk sebuah
gateway. Kunci objek adalah teks mentah. Klien menyandikan byte UTF-8-nya,
mempertahankan garis miring, dan menggunakan jalur serta otoritas yang dihasilkan untuk
URL maupun tanda tangannya. Tanda persen literal dalam kunci disandikan sebagai
`%25`. Pengaturan transport dimiliki oleh `HttpClient` yang dipasok.

Untuk permintaan kustom, `core.storage.s3.signing.sign_request` mengembalikan
`SignedHeaders`. Gunakan `as_map()` untuk memeriksanya atau `apply_to(&mut headers)`
untuk melampirkannya. Pasok header `host` huruf kecil dan stempel waktu UTC dalam
bentuk `YYYYMMDDTHHMMSSZ`. `AwsCredentials.new(id, secret)` membangun
kredensial tersebut. `with_session_token(token)` menambahkan token STS ke masukan
penandatanganan. Tanda tangan header dan kueri diperiksa terhadap contoh S3 yang
dipublikasikan. [Contoh header](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)
dan [contoh kueri](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-query-string-auth.html).

## Status {#status}

| Berkas | Status | Catatan |
|---|---|---|
| `types.vr` | **regression-only** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — memeriksa konstruksi publik, pencarian metadata, paginasi, dan masukan yang tidak valid. |
| `s3/signing.vr` | **unverified** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — vektor GET header dan prapenandatanganan, PUT biner bertanda tangan sesi, dan masukan penandatanganan yang tidak valid; status inventaris adalah `unverified`. |

## Kontrak adaptor untuk backend baru {#adapter-contract-for-new-backends}

1. Tambahkan `core/storage/<backend>/` beserta `mod.vr`.
2. Implementasikan `ObjectStore` untuk `<Backend>Adapter`.
3. Petakan galat asli backend → varian `StorageError`. Gunakan
   `StorageError.Backend(msg)` untuk kasus yang tidak dapat dipetakan — jangan pernah
   menelannya secara diam-diam.
4. Sajikan paginasi berbasis kelanjutan melalui `ListPage.next_token`;
   satu panggilan daftar backend penuh per pemanggilan `list()`. JANGAN PERNAH
   menyangga seluruh set kunci di sisi server.
5. Tambahkan pengujian regresi di bawah `core-tests/storage/<backend>/`
   yang menguji seluruh permukaan protokol terhadap stub backend
   yang mengembalikan respons berhasil maupun galat layanan.
