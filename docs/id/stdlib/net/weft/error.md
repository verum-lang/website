---
sidebar_position: 6
title: "Model galat — IntoResponse, WeftError, ExtractRejection"
description: "Galat bertipe yang selalu dirender melalui IntoResponse, dengan klasifikasi WeftErrorCategory lima sumbu yang menggerakkan middleware coba ulang, pemutus sirkuit, dan pelepasan beban."
status: partial
status_detail: "core-tests/net/weft/error dan payung core-tests/net/weft lulus di bawah interpreter, mencakup WeftError, WeftErrorCategory, ExtractRejection, dan IntoResponse; paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c1ab3baec1838ade"
slug: "/id/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Model galat Weft menjadikan "setiap galat dirender menjadi respons HTTP" sebagai kontrak bertipe yang ditegakkan pada waktu kompilasi melalui `IntoResponse`, dipasangkan dengan `WeftErrorCategory` agar lapisan ketahanan mengklasifikasikan kegagalan secara konsisten.

## Mulai cepat {#quick-start}

Klasifikasikan varian `WeftError` berdasarkan kategori kebijakan, status HTTP, kelayakan coba ulang, dan pesan publik yang disensor:

```verum
mount core.net.weft.error.{WeftError, WeftErrorCategory};

fn main() {
    let timeout = WeftError.Timeout;
    assert_eq(timeout.category(), WeftErrorCategory.ErrTransient);
    assert(timeout.category().is_retryable());
    assert_eq(timeout.status().code(), 504);

    let internal = WeftError.Internal("db password leak");
    assert_eq(internal.category(), WeftErrorCategory.ErrPermanent);
    assert(!internal.category().is_retryable());
    assert(!internal.public_message().contains("password"));
    print(f"weft error ok: timeout={timeout.status().code()}, internal={internal.status().code()}\n");
}
```

## `IntoResponse` — setiap galat dirender {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

Setiap tipe asosiasi `Handler.Error` harus mengimplementasikan `IntoResponse`. Pada batas router, `into_route_result` bawaan mengonversi galat aplikasi menjadi `Result.Ok(response)`. `WeftError` menimpa `into_route_result` untuk mempertahankan dirinya sebagai `Result.Err(self)` agar middleware luar (seperti `TimeoutLayer`, `RetryLayer`, atau `CircuitBreakerLayer`) dapat membedakan habis waktu atau kelebihan beban kerangka kerja dari respons `409` atau `422` tingkat aplikasi.

Implementasi `IntoResponse` bawaan mencakup tipe kembalian umum:

| Tipe | Respons yang dirender |
| --- | --- |
| `Response` | Diteruskan tanpa perubahan |
| `StatusCode` | Respons kosong dengan status tersebut (`resp_status(code)`) |
| `Text` | Respons teks UTF-8 `200 OK` (`resp_text(text)`) |
| `()` | Respons kosong `200 OK` (`resp_ok()`) |
| `WeftError` | `self.status()` + `self.public_message()` (dipertahankan sebagai `Result.Err` melintasi batas rute) |
| `ExtractRejection` | `413` untuk `PayloadTooLarge`, `400` untuk varian lainnya + `self.public_message()` |

## `WeftErrorCategory` — taksonomi kebijakan lima sumbu {#wefterrorcategory-five-axis-policy-taxonomy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;

implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode;
    public fn is_retryable(&self) -> Bool;
}
```

| Varian | `Display` | `Debug` | Status bawaan | Dapat dicoba ulang | Kapan |
| --- | --- | --- | --- | :---: | --- |
| `ErrTransient` | `"transient"` | `"ErrTransient"` | `503 Service Unavailable` | Ya | Kehabisan kapasitas, habis waktu, gangguan jaringan sementara |
| `ErrPermanent` | `"permanent"` | `"ErrPermanent"` | `500 Internal Server Error` | Tidak | Pelanggaran invarian internal, status tak tertangani |
| `ErrSecurity` | `"security"` | `"ErrSecurity"` | `403 Forbidden` | Tidak | Kegagalan autentikasi atau otorisasi — jangan pernah gaungkan detail internal |
| `ErrClient` | `"client"` | `"ErrClient"` | `400 Bad Request` | Tidak | Masukan klien cacat atau kegagalan validasi |
| `ErrUpstream` | `"upstream"` | `"ErrUpstream"` | `502 Bad Gateway` | Ya | Galat layanan hilir atau kegagalan transpor hulu |

`WeftErrorCategory` mengimplementasikan `Display`, `Debug`, `PartialEq`, `Eq`, `Copy`, dan `Clone`, sehingga kategori dapat diformat dalam log/metrik dan dibandingkan langsung dengan `==` / `!=`.

Lapisan middleware di `core.net.proxy.{retry, circuit_breaker}` memeriksa `category()` secara langsung:

- `RetryLayer` (`core.net.proxy.retry`) mencoba ulang galat yang `category().is_retryable()`-nya bernilai `true` (`ErrTransient`, `ErrUpstream`) serta respons HTTP `502`/`503`/`504` pada permintaan idempoten atau yang memiliki kunci idempotensi, menghindari percobaan ulang sia-sia pada galat klien `400`.
- `CircuitBreakerLayer` (`core.net.proxy.circuit_breaker`) hanya menghitung galat yang dapat dicoba ulang (`ErrTransient`, `ErrUpstream`) dan respons HTTP `502`/`503`/`504` untuk memicu pemutus sirkuit.

## `WeftError` — galat kerangka kerja {#wefterror-framework-errors}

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

implement WeftError {
    public fn category(&self) -> WeftErrorCategory;
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

- `Timeout` memetakan ke `ErrTransient` / HTTP `504`.
- `Overloaded` memetakan ke `ErrTransient` / HTTP `503`.
- `Internal(detail)` memetakan ke `ErrPermanent` / HTTP `500` dan sengaja menghilangkan `detail` dari `public_message()` agar diagnostik internal tidak bocor ke klien.
- `WeftError` mengimplementasikan `Display`, `Debug`, `PartialEq`, `Eq`, dan `IntoResponse`.

## `ExtractRejection` — kegagalan ekstraktor bertipe {#extractrejection-typed-extractor-failures}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);

implement ExtractRejection {
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

`ExtractRejection` mengimplementasikan `IntoResponse` dan `Debug`. `status()` memetakan `PayloadTooLarge` ke HTTP `413` dan semua varian lainnya ke HTTP `400`, memformat rincian terstruktur melalui `public_message()`. Perhatikan bahwa bidang bernama milik `InvalidParam` (`name`, `value`, `expected`) bersifat privat di luar `core.net.weft`; pemanggil eksternal mencocokkan dengan `InvalidParam { .. }` dan memeriksa diagnostik melalui `public_message()`.

## Pola galat aplikasi {#application-error-pattern}

Definisikan galat domain yang mengimplementasikan `IntoResponse` menggunakan pembangun `core.net.weft.response_ext` (`resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_status`, `resp_with_body_text`):

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.error.{IntoResponse};
mount core.net.weft.response_ext.{
    resp_not_found, resp_bad_request, resp_internal_error,
    resp_status, resp_with_body_text,
};

type ApiError is
    | NotFound(Text)
    | ValidationError(Text)
    | InternalError(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound(what) =>
                resp_with_body_text(resp_not_found(), f"{what} not found"),
            ApiError.ValidationError(reason) =>
                resp_with_body_text(resp_bad_request(), reason),
            ApiError.InternalError(_detail) =>
                // Catat `_detail` secara internal; kembalikan badan generik ke klien.
                resp_with_body_text(resp_internal_error(), "internal error"),
            ApiError.Unauthorized =>
                resp_status(StatusCode.unauthorized()),
        }
    }
}
```

Lihat [tenggat permintaan](./service#set-a-request-deadline) untuk cara `TimeoutLayer` mempertahankan varian `WeftError` sambil merender galat `IntoResponse` kustom.

## `errdefer` untuk pembersihan jalur galat {#errdefer-for-error-path-cleanup}

Gunakan `errdefer` milik Verum untuk menjalankan pembersihan sumber daya secara eksklusif ketika fungsi keluar dengan `Result.Err(...)`:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, PoolError> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }
    let data = conn.query().await?;
    pool.release(conn);
    Result.Ok(data)
}
```

## Lihat juga {#see-also}

- [Service / Layer / ServiceBuilder](./service) — propagasi galat antar lapisan dan `TimeoutLayer`.
- [Ekstraktor Handler & FromRequest](./handler) — `ExtractRejection` dan `JsonExtractError`.
- [Tekanan balik & pelepasan beban](./backpressure) — `WeftError.Overloaded` dan `category().is_retryable()`.
