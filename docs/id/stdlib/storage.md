---
sidebar_position: 27
title: storage
description: "Subsistem penyimpanan objek agnostik-backend — protokol ObjectStore, metadata dan opsi permintaan, taksonomi StorageError, adaptor MemoryObjectStore aman-utas, serta klien SigV4 kompatibel-S3."
status: partial
status_detail: "Tipe protokol ObjectStore, adaptor dalam-memori MemoryObjectStore, perilaku klien S3, dan vektor penandatanganan SigV4 tercakup di bawah interpreter di core-tests/storage/{types,memory,s3/client,s3/signing}; integrasi S3 jarak jauh aktif dan paritas AOT native tetap dilacak."
locale: "id"
canonicalId: "stdlib/storage"
canonicalSha256: "d695cbe94ab9beff"
slug: "/id/docs/stdlib/storage"
---

# `core.storage` — Penyimpanan objek {#core-storage-object-storage}

`core.storage` menyediakan antarmuka penyimpanan objek agnostik-backend pada
**Ring 5 (domain)** yang mencakup `put`, `get`, `head`, `delete` sekali-tembak,
`list` terpaginasi-kelanjutan, kesiapan bucket `head_bucket`, dan `presign`
lokal berbatas-waktu.

Kode aplikasi dikomposisikan terhadap protokol `ObjectStore` dan memilih
adaptor konkret pada saat konstruksi — baik `MemoryObjectStore` aman-utas
tanpa jaringan (`core.storage.memory`, diekspor ulang pada akar) maupun
`S3Client<C>` di `core.storage.s3` untuk AWS S3, MinIO, Cloudflare R2, Wasabi,
Backblaze B2, dan gerbang kompatibel-S3 lainnya.

Mount tipe protokol, konstruktor opsi, dan `MemoryObjectStore` dari akar (`mount core.storage.{ObjectStore, MemoryObjectStore, StorageError, ObjectMetadata, UserMetadata, PutOptions, GetOptions, ListOptions, ListPage, PresignOptions, PresignMethod, put_options_default, get_options_default, presign_options_get};`) dan primitif klien/penandatanganan S3 dari `core.storage.s3` atau `core.storage.s3.signing`.

## Mulai cepat {#quick-start}

### Opsi objek murni dan pembangun konfigurasi S3 (dapat dijalankan tanpa bucket) {#pure-storage-options}

```verum
mount core.storage.{
    get_options_default, presign_options_get, put_options_default,
};
mount core.storage.s3.{AwsCredentials, s3_config};

fn main() {
    let mut put_opts = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    assert(get_options_default().with_range(0, 1023).is_ok());
    assert(get_options_default().with_range(100, 50).is_err());
    assert(presign_options_get(900).is_ok());

    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-key");
    let _cfg = s3_config("https://minio.local:9000", "us-east-1", "artifacts", creds)
        .with_path_style(true);
    assert_eq(put_opts.content_type, "text/plain");
    print(f"storage ok: ct={put_opts.content_type}, owner={put_opts.user_metadata.get(&\"Owner\").unwrap()}\n");
}
```

### Mengunggah, mengunduh, dan melakukan presign dengan `S3Client` {#s3-client-upload}

```verum
mount core.net.http.HttpClient;
mount core.storage.{
    GetOptions, ListOptions, ObjectStore, PutOptions, StorageError,
    get_options_default, presign_options_get, put_options_default,
};
mount core.storage.s3.{AwsCredentials, S3Client, s3_client, s3_config};

async fn upload_and_share<C: HttpClient>(http: C) -> Result<Text, StorageError> {
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-key");
    let cfg = s3_config("https://minio.local:9000", "us-east-1", "artifacts", creds)
        .with_path_style(true);
    let store: S3Client<C> = s3_client(cfg, http);

    // 1. Verifikasi keterjangkauan bucket dan kredensial saat mulai.
    store.head_bucket().await?;

    // 2. Unggah dengan prakondisi buat-saja dan metadata pengguna tak-peka huruf besar-kecil.
    let mut put_opts: PutOptions = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    let payload: List<Byte> = "hello object store".as_bytes().to_list();
    let meta = store.put(&"releases/v1/notes.txt", &payload, &put_opts).await?;
    assert_eq(meta.content_length(), payload.len());

    // 3. Unduhan berentang (offset byte inklusif).
    let get_opts: GetOptions = get_options_default().with_range(0, 4)?;
    let (_, slice) = store.get(&"releases/v1/notes.txt", &get_opts).await?;
    assert_eq(slice.len(), 5);

    // 4. URL GET ter-presign SigV4 lokal sinkron (berlaku selama 15 menit).
    let presign_opts = presign_options_get(900)?;
    store.presign(&"releases/v1/notes.txt", &presign_opts)
}
```

### Mempaginasi dengan `list()` {#paginating-list}

Telusuri setiap halaman di bawah suatu prefiks dengan memasukkan kembali `page.next_token` ke `ListOptions.continuation_token` hingga `Maybe.None`:

```verum
mount core.storage.{ListOptions, ObjectStore, StorageError};

async fn count_prefix<S: ObjectStore>(store: &S, prefix: Text) -> Result<Int, StorageError> {
    let mut total = 0;
    let mut token: Maybe<Text> = Maybe.None;
    loop {
        let mut opts = ListOptions.new(1000)?;
        opts.prefix = Maybe.Some(prefix.clone());
        opts.continuation_token = token;
        let page = store.list(&opts).await?;
        total = total + page.objects.len();
        match page.next_token {
            Maybe.Some(next) => { token = Maybe.Some(next); }
            Maybe.None => break,
        }
    }
    Result.Ok(total)
}
```

## Memilih API penyimpanan objek {#choosing-an-object-storage-api}

| Kebutuhan | API | Catatan |
| --- | --- | --- |
| Logika aplikasi agnostik-backend atas blob dan prefiks | Protokol `ObjectStore` (`put`, `get`, `head`, `delete`, `list`, `head_bucket`, `presign`) | Memisahkan kode bisnis dari adaptor cloud atau pengujian konkret mana pun |
| Uji unit dan integrasi deterministik yang cepat tanpa I/O jaringan | `MemoryObjectStore` (`core.storage`) | Adaptor dalam-memori aman-utas yang mengimplementasikan seluruh permukaan `ObjectStore` |
| Bucket AWS S3, MinIO, Cloudflare R2, Backblaze B2, atau Wasabi | `S3Client<C>` (`core.storage.s3.{s3_config, s3_client}`) | HTTP murni-Verum + penandatanganan SigV4; mendukung endpoint gaya-jalur dan gaya-host-virtual |
| Unggahan/unduhan peramban atau klien langsung berbatas-waktu tanpa proxy | `store.presign(&key, &presign_options_get(ttl))` | Pembuatan URL SigV4 lokal sinkron dengan batas TTL eksplisit |
| Berkas POSIX/Windows lokal atau tabel relasional terstruktur | [`core.io`](/id/docs/stdlib/io) / [`core.database`](/id/docs/stdlib/database) | Pilih I/O sistem berkas untuk disk lokal dan Spindle untuk data SQL transaksional |

## Tata letak modul {#module-layout}

| Modul | Ekspor |
| --- | --- |
| `core.storage` | Ekspor ulang akar dari `ObjectStore`, `MemoryObjectStore`, `StorageError`, `ObjectMetadata`, `UserMetadata`, opsi, `ListPage`, dan konstruktor bawaan. |
| `core.storage.types` | Definisi protokol, pembawa metadata, pembangun opsi tervalidasi, dan `StorageError`. |
| `core.storage.memory` | `MemoryObjectStore` — adaptor `ObjectStore` aman-utas (`Mutex`, `Send`, `Sync`) tanpa jaringan. |
| `core.storage.s3` | Mengekspor ulang `S3Config`, `S3Client`, `s3_config`, `s3_client`, `sign_request`, `sigv4_presign`, dan `AwsCredentials`. |
| `core.storage.s3.client` | `S3Config`, `S3Client<C: HttpClient>`, `s3_config`, `s3_client`, dan implementasi `ObjectStore`. |
| `core.storage.s3.signing` | `SignedHeaders`, `sign_request`, `presign`, dan `AwsCredentials` yang diekspor ulang (dari `core.security.aws_credentials`). |

## Protokol `ObjectStore` {#objectstore-protocol}

```verum
public type ObjectStore is protocol {
    async fn put(
        &self,
        key:     &Text,
        data:    &List<Byte>,
        options: &PutOptions,
    ) -> Result<ObjectMetadata, StorageError>;

    async fn get(
        &self,
        key:     &Text,
        options: &GetOptions,
    ) -> Result<(ObjectMetadata, List<Byte>), StorageError>;

    async fn head(&self, key: &Text) -> Result<ObjectMetadata, StorageError>;

    async fn delete(&self, key: &Text) -> Result<(), StorageError>;

    async fn list(&self, options: &ListOptions) -> Result<ListPage, StorageError>;

    fn presign(
        &self,
        key:     &Text,
        options: &PresignOptions,
    ) -> Result<Text, StorageError>;

    async fn head_bucket(&self) -> Result<(), StorageError>;
};
```

:::note{title="presign bersifat sinkron"}
Enam metode `ObjectStore` melakukan I/O jaringan dan berupa `async fn`, sedangkan `presign` adalah `fn` **sinkron**: ia menghitung URL tertandatangani berbatas-waktu secara lokal menggunakan SHA-256 dan HMAC-SHA-256 tanpa perjalanan bolak-balik jaringan.
:::

- `put` mengunggah `List<Byte>` terbuffer dalam satu permintaan.
- `delete` bersifat idempoten dan berhasil bahkan jika kunci tidak ada.
- `head_bucket` memeriksa keberadaan bucket dan kredensial (cocok untuk pemeriksaan kesiapan saat mulai).

## Metadata dan opsi permintaan {#metadata-and-request-options}

### `UserMetadata` dan `ObjectMetadata` {#usermetadata-and-objectmetadata}

`UserMetadata` menurunkan `Eq` dan `Debug` (ditambah `Clone` manual) serta
menormalisasi kunci metadata dengan pencarian huruf kecil ASCII:
`insert("Owner", "a")` diikuti `insert("OWNER", "b")` memperbarui entri
yang sama.

| Tipe / Metode | Tanda tangan | Deskripsi |
| --- | --- | --- |
| `UserMetadata.new` | `fn new() -> UserMetadata` | Membuat peta metadata kosong tak-peka huruf besar-kecil. |
| `UserMetadata.insert` | `fn insert(&mut self, name: Text, value: Text)` | Menyimpan `value` di bawah `name.to_ascii_lowercase()`. |
| `UserMetadata.get` | `fn get(&self, name: &Text) -> Maybe<Text>` | Pencarian tak-peka huruf besar-kecil. |
| `UserMetadata.as_map` | `fn as_map(&self) -> &Map<Text, Text>` | Meminjam peta kunci-nilai ternormalisasi. |
| `ObjectMetadata.new` | `fn new(key: Text, content_length: Int, content_type: Text, etag: Text, last_modified: Maybe<Rfc3339Time>, user_metadata: UserMetadata) -> Result<ObjectMetadata, StorageError>` | Memvalidasi `content_length >= 0` (menolak nilai negatif dengan `StorageError.Backend`). |
| Pengakses `ObjectMetadata` | `key() -> &Text`, `content_length() -> Int`, `content_type() -> &Text`, `etag() -> &Text`, `last_modified() -> Maybe<Rfc3339Time>`, `user_metadata() -> &UserMetadata` | Meminjam atau membaca bidang metadata tersimpan (`@derive(Eq, Clone, Debug)`). `last_modified()` mengembalikan `Maybe.None` apabila respons layanan tidak membawa stempel waktu modifikasi (misalnya, `put` hanya-tulis). Perlakukan `etag` sebagai token backend opak. |

### Tipe opsi dan paginasi {#option-types-and-pagination}

| Tipe | Konstruktor / Metode | Bidang & batasan |
| --- | --- | --- |
| `PutOptions` | `put_options_default()` | Publik `content_type` (bawaan `"application/octet-stream"`), `user_metadata`, `if_none_match: Bool` (`If-None-Match: *` buat-saja), `if_match_etag: Maybe<Text>` (penimpaan konkurensi-optimistis). |
| `GetOptions` | `get_options_default()`, `with_range(mut self, start: Int, end_inclusive: Int) -> Result<GetOptions, StorageError>`, `byte_range(&self) -> Maybe<(Int, Int)>` | Privat `range` (mensyaratkan `0 <= start <= end_inclusive`, selain itu `InvalidOptions`); publik `if_none_match: Maybe<Text>`. |
| `ListOptions` | `ListOptions.new(max_keys: Int) -> Result<ListOptions, StorageError>`, `max_keys(&self) -> Int` | Publik `prefix: Maybe<Text>`, `delimiter: Maybe<Text>`, `continuation_token: Maybe<Text>`; privat `max_keys: Int { >= 1, <= 1000 }` (di luar rentang mengembalikan `InvalidOptions`). |
| `ListPage` | *(literal rekaman)* | Publik `objects: List<ObjectMetadata>`, `common_prefixes: List<Text>`, `next_token: Maybe<Text>` (`Maybe.None` bila daftar habis). |
| `PresignMethod` | `Get`, `Put`, `Head`, `Delete` | `@derive(Eq, Clone, Debug)`. |
| `PresignOptions` | `PresignOptions.new(method: PresignMethod, expires_seconds: Int) -> Result<PresignOptions, StorageError>`, `presign_options_get(expires_seconds: Int)`, `expires_seconds(&self) -> Int` | Publik `method: PresignMethod`, `extra_query: Map<Text, Text>`; privat `expires_seconds: Int { >= 1, <= 604800 }` (1 detik hingga 7 hari). |

Paginasi meneruskan `previous.next_token` secara langsung ke `ListOptions`
berikutnya:

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Result.Ok(options)
}
```

## Taksonomi galat {#error-taxonomy}

`StorageError` mengimplementasikan `Display`, `Debug`, `Clone`, `PartialEq`, dan `Eq`
(kesetaraan struktural di seluruh varian dan muatan):

| Varian | Muatan | Makna |
| --- | --- | --- |
| `NotFound` | `(Text)` | Objek atau bucket tidak ada (S3 HTTP 404 pada `get`, `head`, `head_bucket`). |
| `AccessDenied` | `(Text)` | Kegagalan otorisasi atau kredensial (S3 HTTP 403 pada `put`, `head_bucket`). |
| `Network` | `(Text)` | Kegagalan transport atau `HttpClient`. |
| `InvalidKey` | `(Text)` | Kunci melanggar batasan penamaan backend. |
| `InvalidOptions` | `(Text)` | Rentang byte, `max_keys`, `expires_seconds`, URL titik ujung, atau nama bucket tidak valid. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | Muatan melebihi batas permintaan-tunggal backend. |
| `Conflict` | `(Text)` | Prakondisi gagal (S3 HTTP 409 atau 412 pada `put` bersyarat). |
| `ChecksumMismatch` | `{ public expected: Text, public computed: Text }` | Ketidakcocokan digest integritas. |
| `Backend` | `(Text)` | Galat HTTP tak terpeta, kegagalan penandatanganan, panjang negatif, atau respons XML cacat. |

## Adaptor dalam memori (`core.storage.memory`) {#in-memory-adapter-core-storage-memory}

`MemoryObjectStore` menyediakan adaptor `ObjectStore` aman-utas (`Mutex`, `Send`, `Sync`) tanpa jaringan untuk penyimpanan satu proses, pengembangan lokal, dan pengujian luring deterministik atas kode generik `S: ObjectStore`.

- **Prakondisi & ETag:** `put` menolak kunci kosong dengan `StorageError.InvalidKey`, menegakkan `if_none_match` (buat-saja) dan `if_match_etag` (konkurensi optimistis) dengan `StorageError.Conflict`, menghitung ETag heksadesimal SHA-256 deterministik, mencatat stempel waktu `last_modified` UTC `Rfc3339Time`, dan mempertahankan `UserMetadata` tak-peka huruf besar-kecil.
- **Rentang & GET bersyarat:** `get` menegakkan `if_none_match` bersyarat (`Conflict` saat ETag cocok) serta rentang byte inklusif RFC 7233 (`with_range(start, end_inclusive)`), dan melaporkan panjang objek lengkap di `ObjectMetadata.content_length()`.
- **Paginasi & hierarki:** `list` mengembalikan kunci dalam urutan leksikografis, mendukung `prefix`, merangkum prefiks hierarki di bawah `delimiter` menjadi `common_prefixes` terdeduplikasi, dan mempaginasi dengan `max_keys` serta `continuation_token` / `next_token`.
- **Presign & siklus hidup:** `presign` secara sinkron menghasilkan `memory://<bucket>/<key>?method=<METHOD>&expires=<sec>` (ditambah parameter `extra_query` terurut). Metode praktis meliputi `MemoryObjectStore.new()` (`Default`), `MemoryObjectStore.with_bucket(name)`, `bucket(&self)`, `len(&self)`, `is_empty(&self)`, `total_bytes(&self)`, `clear(&self)`, dan `Debug`.

```verum
mount core.storage.{
    MemoryObjectStore, ObjectStore, get_options_default, put_options_default,
};

async fn local_storage_example() {
    let store = MemoryObjectStore.with_bucket("artifacts".to_text());
    let mut put_opts = put_options_default();
    put_opts.content_type = "text/plain".to_text();
    put_opts.if_none_match = true;

    let payload: List<Byte> = [0x68_u8, 0x65_u8, 0x6C_u8, 0x6C_u8, 0x6F_u8];
    let meta = store.put(&"v1/hello.txt".to_text(), &payload, &put_opts).await.unwrap();
    assert_eq(meta.content_length(), 5);

    let range = get_options_default().with_range(0, 1).unwrap();
    let (_, slice) = store.get(&"v1/hello.txt".to_text(), &range).await.unwrap();
    assert_eq(slice.len(), 2);
}
```

## Adaptor kompatibel-S3 dan SigV4 (`core.storage.s3`) {#s3-compatible-adapter-and-sigv4-core-storage-s3}

### `S3Config`, `S3Client`, dan `AwsCredentials` {#s3config-s3client-and-awscredentials}

| Item | Tanda tangan | Deskripsi |
| --- | --- | --- |
| `AwsCredentials.new` | `fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials` | Kredensial IAM berumur panjang (`Debug` merender `"AwsCredentials([redacted])"`). |
| `AwsCredentials.with_session_token` | `fn with_session_token(mut self, t: Text) -> AwsCredentials` | Melampirkan token sesi STS / IRSA / IMDSv2 (`x-amz-security-token`). |
| `AwsCredentials.access_key_id` | `fn access_key_id(&self) -> &Text` | Meminjam ID kunci akses. |
| `s3_config` | `fn s3_config(endpoint: Text, region: Text, bucket: Text, creds: AwsCredentials) -> S3Config` | Membangun konfigurasi S3 dengan bawaan pengalamatan virtual-hosted (`<bucket>.<authority>`). |
| `S3Config.with_path_style` | `fn with_path_style(mut self, enabled: Bool) -> S3Config` | Mengaktifkan pengalamatan gaya-path (`<endpoint>/<bucket>/<key>`) untuk MinIO atau gerbang S3. |
| `s3_client` | `fn s3_client<C: HttpClient>(config: S3Config, http: C) -> S3Client<C>` | Membangun adaptor `ObjectStore` yang didukung oleh `http`. |

Kunci objek diteruskan sebagai teks mentah: `S3Client` meng-percent-encode
byte UTF-8 satu kali, mempertahankan pemisah `/`, mengodekan `%` literal
sebagai `%25`, dan menerapkan otoritas serta path kanonis yang persis sama ke
URL permintaan keluar dan tanda tangan SigV4. Saat unggahan, entri
`UserMetadata` dikirim dengan awalan tajuk `x-amz-meta-`; saat `get` dan
`head`, tajuk respons `x-amz-meta-*` dikupas dan dipulihkan ke dalam
`ObjectMetadata.user_metadata()`.

Metadata respons mempertahankan nilai layanan otoritatif: tajuk `Last-Modified` diurai secara ketat sebagai stempel waktu RFC 9110/7231 IMF-fixdate (menolak tanggal yang tidak valid dengan `StorageError.Backend`, dan menghasilkan `Maybe.None` apabila tidak ada—seperti pada respons `put` hanya-tulis—tanpa membuat-buat waktu jam dinding lokal). `head` mensyaratkan tajuk `Content-Length` yang valid sehingga panjang yang hilang dapat dibedakan dari objek nol-byte, dan respons `get` berentang `206 Partial Content` mengurai `Content-Range` untuk melaporkan panjang objek lengkap alih-alih panjang irisan.

### Penandatanganan AWS Signature V4 tingkat rendah (`core.storage.s3.signing`) {#low-level-aws-signature-v4-signing-core-storage-s3-signing}

Untuk permintaan REST AWS kustom di luar `ObjectStore`, panggil pembantu
SigV4 secara langsung (terverifikasi terhadap vektor uji
[autentikasi tajuk](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)
dan
[autentikasi kueri](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-query-string-auth.html)
AWS):

| Item | Tanda tangan | Catatan |
| --- | --- | --- |
| `sign_request` | `fn sign_request(method: &Text, url_path: &Text, query_pairs: &List<(Text, Text)>, req_headers: &Map<Text, Text>, body: &List<Byte>, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text) -> Result<SignedHeaders, Text>` | Mensyaratkan entri `"host"` huruf kecil di `req_headers` dan stempel waktu UTC `YYYYMMDDTHHMMSSZ`. Menghasilkan `authorization`, `x-amz-date`, `x-amz-content-sha256`, dan `x-amz-security-token` opsional. |
| `SignedHeaders.as_map` / `apply_to` | `fn as_map(&self) -> &Map<Text, Text>`, `fn apply_to(&self, target: &mut Map<Text, Text>)` | Memeriksa atau menggabungkan tajuk bertandatangan ke peta tajuk keluar. |
| `presign` *(diekspor ulang sebagai `sigv4_presign` di `core.storage.s3`)* | `fn presign(method: &Text, url_path: &Text, base_query_pairs: &List<(Text, Text)>, host: &Text, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text, expires_seconds: Int) -> Result<List<(Text, Text)>, Text>` | Menghitung parameter kueri SigV4 (`UNSIGNED-PAYLOAD`, `host` penandatanganan) yang berlaku selama `1..=604800` detik. |

## Keterbatasan saat ini {#current-limitations}

- **`put` sekali-tembak:** `S3Client.put` membuffer seluruh `List<Byte>` dalam satu HTTP `PUT`; unggahan multipart belum diimplementasikan.

## Status {#status}

| Berkas | Status | Catatan |
| --- | --- | --- |
| `types.vr` | **partial** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — `StorageError`, `PresignMethod`, `ObjectMetadata`, dan validasi opsi tercakup di bawah interpreter. |
| `memory.vr` | **partial** | [core-tests/storage/memory](https://github.com/verum-lang/verum/tree/main/core-tests/storage/memory) — adaptor `ObjectStore` dalam memori yang aman-utas tercakup di seluruh prakondisi, ETag SHA-256, rentang byte, paginasi prefiks/pembatas, dan presigning di bawah interpreter. |
| `s3/signing.vr` | **partial** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — tajuk SigV4, GET ter-presign, PUT sesi STS, dan vektor masukan tak valid tercakup di bawah interpreter. |
| `s3/client.vr` | **partial** | [core-tests/storage/s3/client](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/client) — pengalamatan target S3, pengkodean kunci, penandatanganan permintaan, dan perilaku adaptor `ObjectStore` tercakup di bawah interpreter. |

## Kontrak adaptor untuk backend baru {#adapter-contract-for-new-backends}

1. Tempatkan adaptor di bawah `core/storage/<backend>/` dengan `mod.vr` dan implementasikan `ObjectStore`.
2. Petakan galat layanan native ke varian `StorageError`, menggunakan `StorageError.Backend(msg)` untuk galat yang tak terpeta alih-alih menelannya.
3. Pertahankan paginasi berbasis kelanjutan melalui `ListPage.next_token` (satu pemanggilan daftar backend per pemanggilan `list()` — jangan pernah membuffer seluruh bucket di memori).
4. Tambahkan suite regresi di bawah `core-tests/storage/<backend>/` yang menguji respons berhasil maupun galat terhadap stub backend.

## Lihat juga {#see-also}

- [`core.net`](/id/docs/stdlib/net) — `HttpClient`, `Request`, `Response`, dan pengkodean-persen URL.
- [`core.security`](/id/docs/stdlib/security) — `AwsCredentials` dan primitif kriptografis.
- [`core.time`](/id/docs/stdlib/time) — penguraian `Rfc3339Time` dan pemformatan dasar ISO 8601.
- [`core.cache`](/id/docs/stdlib/cache) — protokol tembolok yang berbagi disiplin adaptor yang sama.
- [`core.search`](/id/docs/stdlib/search) — protokol pencarian yang berbagi disiplin adaptor yang sama.
