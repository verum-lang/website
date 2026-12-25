---
sidebar_position: 6
title: "Model galat — IntoResponse, WeftError, ExtractRejection"
description: "Galat bertipe yang selalu dirender. Klasifikasi lima sumbu (Transient / Permanent / Security / Client / Upstream) mendorong kebijakan coba ulang, pemutus sirkuit, dan pelepasan beban secara otomatis."
locale: "id"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "7dc7be8ddb77d1c2"
slug: "/id/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Model galat Verum menjadikan "setiap galat harus dirender menjadi respons"
sebagai kontrak bertipe, bukan sekadar harapan saat runtime.

Sumber: `core/net/weft/error.vr`.

## `IntoResponse` — setiap galat dirender {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

Galat terkait setiap handler mengimplementasikan `IntoResponse`. Pada batas
rute, `into_route_result` bawaan mengembalikan respons yang dirender.
`WeftError` menimpa metode tersebut untuk mengembalikan galat terklasifikasi aslinya.
Oleh karena itu pemanggil dapat membedakan batas waktu handler dari respons aplikasi
dengan status 409 atau 422.

Implementasi bawaan mencakup kasus-kasus umum:

```verum
implement IntoResponse for Response {
    fn into_response(self) -> Response { self }
}

implement IntoResponse for StatusCode {
    fn into_response(self) -> Response { resp_status(self) }
}

implement IntoResponse for Text {
    fn into_response(self) -> Response { resp_text(self) }
}

implement IntoResponse for () {
    fn into_response(self) -> Response { resp_ok() }
}
```

Jadi mengembalikan `Ok("hello")` dari handler sudah cukup — `Text`
mengimplementasikan `IntoResponse`. Mengembalikan `Ok(())` mengembalikan 200 dengan
isi kosong. Mengembalikan `Err(StatusCode.new(404))` mengembalikan 404 dengan
isi kosong.

## `WeftErrorCategory` — taksonomi yang mendorong kebijakan {#wefterrorcategory-taxonomy-that-drives-policy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;
```

Lima sumbu, masing-masing dengan status HTTP bawaan dan bit dapat-dicoba-ulang:

| Varian | Status bawaan | Dapat dicoba ulang | Kapan |
|---|---|---|---|
| `ErrTransient` | 503 Service Unavailable | ya | Kehabisan kapasitas, pacing, gangguan jaringan sementara. |
| `ErrPermanent` | 500 Internal Server Error | tidak | Pelanggaran invarian internal, status tak tertangani. |
| `ErrSecurity` | 403 Forbidden | tidak | Kegagalan autentikasi, ketidakcocokan kapabilitas — jangan pernah gemakan ke klien. |
| `ErrClient` | 400 Bad Request | tidak | Masukan cacat, kegagalan validasi. |
| `ErrUpstream` | 502 Bad Gateway | ya | Galat layanan hilir, batas waktu hulu. |

Pengakses:

```verum
implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode
    public fn is_retryable(&self) -> Bool
}
```

Taksonomi ini secara langsung mendorong perilaku middleware:

- `RetryLayer` membaca `category()` pada galat layanan dalam.
  Hanya `Transient` dan `Upstream` yang dicoba ulang — mencoba ulang
  galat `Client` (400) adalah pemborosan kapasitas yang tidak bermakna.
- `CircuitBreakerLayer` hanya menghitung `Transient` dan `Upstream`
  terhadap laju kegagalan pemutus. Handler yang memunculkan
  `Client` 1000x berturut-turut tidak memicu pemutus sirkuit.
- `TracingLayer` dan `MetricsLayer` dapat meredupkan verbositas
  galat `Client` (diharapkan) dan memperkuat galat `Permanent`
  (selalu menarik perhatian).

## `WeftError` — galat dasar untuk kegagalan internal kerangka kerja {#wefterror-base-error-for-framework-internal-failures}

```verum
public type WeftError is
    | BadRequest(Text)
    | RouteNotFound
    | MethodNotAllowed
    | ExtractionRejected(Text)
    | Timeout
    | Overloaded
    | UpstreamIo(Text)
    | Internal(Text);
```

Setiap varian memiliki:

- `category()` yang dipetakan ke salah satu dari lima nilai `WeftErrorCategory`
  (mis. `Timeout` adalah `ErrTransient`, `Internal` adalah `ErrPermanent`).
- `status()` yang mengembalikan `StatusCode` tertentu (mis. `Timeout` adalah
  504, `Overloaded` adalah 503).
- `public_message()` — pesan yang aman digemakan untuk isi
  respons. Galat internal dengan sengaja **tidak** menyertakan
  alasan sisi pengembang di dalam pesan publik.
- Implementasi `IntoResponse` yang mengirimkan `status()` beserta
  `public_message()` ke klien.

```verum
implement WeftError {
    public fn category(&self) -> WeftErrorCategory;
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}

implement IntoResponse for WeftError {
    fn into_response(self) -> Response {
        let status = self.status();
        let msg = self.public_message();
        resp_with_body_text(resp_status(status), msg)
    }
}
```

## `ExtractRejection` — galat ekstraktor bertipe {#extractrejection-typed-extractor-errors}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);
```

`Rejection` setiap ekstraktor adalah `ExtractRejection` secara langsung
atau tipe lain yang mengimplementasikan `IntoResponse`. Pemetaan bawaan:

- `PayloadTooLarge` -> 413
- lainnya -> 400

`public_message()` memformat detail terstruktur menjadi
pesan yang terbaca manusia: `` parameter `id` = `abc` is not a valid integer ``.

## Pola galat aplikasi {#application-error-pattern}

Aplikasi umum mendefinisikan taksonominya sendiri di atas galat
kerangka kerja:

```verum
type ApiError is
    | NotFound(Text)
    | ValidationError(List<FieldError>)
    | InternalError(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            NotFound(what) =>
                Response.not_found(f"{what} not found"),
            ValidationError(errors) =>
                Response.bad_request(Json { inner: errors }),
            InternalError(msg) => {
                // Ke log: detail lengkap.
                Logger.error(f"internal: {msg}");
                // Ke klien: minimal.
                Response.internal_server_error("internal error")
            },
            Unauthorized =>
                Response.unauthorized(),
        }
    }
}
```

Handler mengembalikan `Result<T, ApiError>`. Kompilator memeriksa setiap jalur
mengembalikan `Ok(T)` (yang mengimplementasikan `IntoResponse` melalui `T`)
atau `Err(ApiError)` (yang mengimplementasikannya melalui impl di atas).
Tidak ada jalur yang tidak dirender.

## Rantai galat dan sumber {#error-chains-and-source}

Peningkatan mendatang menambahkan `Error` sebagai protokol kelas satu:

```verum
public type Error is protocol {
    fn message(&self) -> Text;
    fn source(&self) -> Maybe<&dyn Error>;
    fn backtrace(&self) -> Maybe<Backtrace>;
    fn category(&self) -> ErrorCategory;
};
```

`source()` menyediakan rantai — `HandlerError -> RepositoryError ->
DbError -> IoError`. Middleware pencatatan mengurai seluruh rantai
menjadi rekaman JSON terstruktur; klien hanya melihat `public_message()`
tingkat atas.

Lapisan tenggat waktu permintaan mempertahankan varian dan muatan `WeftError` milik handler. Untuk galat kustom, lapisan memanggil `IntoResponse.into_route_result`. Implementasi bawaan mengembalikan respons yang dihasilkan oleh `into_response`, termasuk status HTTP-nya. Permintaan yang kedaluwarsa menghasilkan `WeftError.Timeout`. [Tenggat waktu permintaan](./service#set-a-request-deadline)

## `errdefer` — pembersihan jalur galat {#errdefer-error-path-cleanup}

`errdefer` Verum mendaftarkan blok yang hanya berjalan jika fungsi
mengembalikan `Err`:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, E> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }     // pembersihan hanya saat galat
    let data = conn.query().await?;
    pool.release(conn);                   // jalur normal
    Ok(data)
}
```

Weft menggunakannya pada jalur panas (peroleh buffer -> errdefer lepas ->
gunakan -> lepas saat berhasil). Tidak perlu boilerplate `try-finally`.

## Status {#status}

- **Implementasi**: lengkap untuk `WeftError`; protokol `Error` kelas satu
  dengan `source()` dan `backtrace()` belum diimplementasikan.
- **Kesesuaian**: pengujian `error_shape` lulus.

## Dokumentasi terkait {#related-documentation}

- [Service / Layer / ServiceBuilder](./service) — galat mengalir melalui komposisi lapisan.
- [Handler & ekstraktor](./handler) — `ExtractRejection` adalah galat ekstraktor bertipe.
- [Tekanan balik](./backpressure) — menggunakan `category().is_retryable()`.
