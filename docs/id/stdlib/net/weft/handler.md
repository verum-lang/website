---
sidebar_position: 3
title: "Handler & ekstraktor FromRequest"
description: "WeftRequest, Handler, Middleware, Next, catch_panic, FromRequest, dan ekstraktor bawaan termasuk PathParam<T>, QueryParam<T>, BodyBytes, BodyText, dan Json<T>."
locale: "id"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "e77f3b36162f003e"
slug: "/id/docs/stdlib/net/weft/handler"
status: unverified
status_detail: "WeftRequest, Handler, Middleware, affine Next, catch_panic, serta ekstraktor FromRequest dan Json<T> telah diimplementasikan di core.net.weft.{handler, json_extractor}; tidak ada baris konformans khusus per submodul di INVENTORY.md."
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

Lapisan handler mendefinisikan rekaman permintaan sisi server, protokol `Handler`
dan `Middleware`, serta ekstraktor permintaan bertipe.

Sumber: `core/net/weft/handler.vr`,
`core/net/weft/json_extractor.vr`.

## Mulai cepat {#quick-start}

Bangun `WeftRequest` di memori dan periksa parameter kueri yang didekode persen serta pembantu isi UTF-8-nya:

```verum
mount core.net.http.{Headers, Method};
mount core.net.weft.handler.{WeftRequest};

fn main() {
    let headers = Headers.new();
    let body: List<Byte> = b"hello weft".to_list();
    let req = WeftRequest.new(
        Method.Post,
        "/items",
        Maybe.Some("page=2&q=hello+world"),
        headers,
        body,
    );
    assert_eq(req.query_param(&"page"), Maybe.Some("2"));
    assert_eq(req.query_param(&"q"), Maybe.Some("hello world"));
    assert_eq(req.body_text(), "hello weft");
    assert_eq(req.body_bytes().len(), 10);
    print(f"weft handler ok: path={req.path}, body={req.body_text()}\n");
}
```

## `WeftRequest` — permintaan diperkaya sisi server {#weftrequest-server-side-enriched-request}

```verum
public type WeftRequest is {
    public method: Method,
    public path: Text,
    public raw_query: Maybe<Text>,
    public headers: Headers,
    public body: List<Byte>,
    public path_params: Map<Text, Text>,    // diisi oleh router saat cocok
    public peer_addr: Maybe<SocketAddr>,
};
```

Ketujuh bidang adalah data aplikasi publik untuk adaptor dan middleware.
Pemanggil dapat membangun permintaan dan memperbarui bidang-bidangnya. Konstruksi permintaan,
termasuk `peer_addr` yang dipasok, tidak menetapkan jaminan autentikasi.
Router mengisi `path_params` setelah kecocokan berhasil; listener
mengisi `peer_addr` sebelum memanggil handler.

### Pengakses praktis {#convenience-accessors}

```verum
implement WeftRequest {
    public fn new(
        method: Method,
        path: Text,
        raw_query: Maybe<Text>,
        headers: Headers,
        body: List<Byte>,
    ) -> WeftRequest
    public fn with_peer(self, addr: SocketAddr) -> WeftRequest
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // didekode-persen
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 lossy
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> core.net.http.Request // untuk proxying
}
```

Pilih pengakses sesuai masukan yang dibutuhkan handler Anda:

- `header` mengembalikan kecocokan pertama yang tidak peka huruf besar/kecil. Gunakan
  `headers.get_all` ketika validasi memerlukan setiap kemunculan tajuk.
- `query_param` mengembalikan nilai cocok pertama yang didekode-persen dengan `+`
  dikonversi menjadi spasi. `raw_query` mempertahankan kueri terkode serta
  perbedaan antara kueri yang tidak ada dan kueri kosong.
- `body_text` mengganti UTF-8 yang tidak valid. Bidang `body` dan `body_bytes`
  mempertahankan byte-nya, termasuk data biner.

`to_http_request(url)` menggunakan URL tujuan yang dipasok dan menyalin
metode, seluruh tajuk dalam urutan penyisipan, serta isi biner tidak kosong mana pun.
Isi Weft yang kosong menghasilkan permintaan HTTP tanpa isi.

## `Handler` dan middleware {#handler-and-middleware}

Handler menerima permintaan berdasarkan nilai. Tipe galat terkaitnya harus
mengimplementasikan `IntoResponse` dan bawaannya adalah `WeftError`.

```verum
public type Handler is protocol {
    type Error: IntoResponse = WeftError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, Self.Error>;
};

public type Middleware is protocol {
    async fn call(&self, req: WeftRequest, next: Next) -> Response;
};
```

Pasang `Next`, `Middleware` dan `catch_panic` dari `core.net.weft.handler`.
`Next` dideklarasikan `public type affine Next`, sehingga middleware dapat mengembalikan
respons seketika atau meneruskan permintaan ke `next.call(req).await`. Memanggil
`next.call(req).await` mengonsumsi kelanjutan; pemanggilan kedua pada nilai yang sama
adalah galat tipe.

- `Next.new` menerima fungsi asinkron dari `WeftRequest` ke `Response`.
  Nilai yang ditangkap ikut berpindah bersama kelanjutan.
- `Next.from_handler(handler)` mempertahankan respons sukses dan mengonversi
  galat handler dengan `into_response()`.
- `catch_panic` menunggu fungsi asinkron berargumen nol yang mengembalikan
  `Response`. Hasilnya adalah `Result<Response, Text>`. Panik yang tertangkap membawa
  pesan panik. Pemanggil memilih status HTTP dan isi respons.

## `FromRequest` — protokol ekstraktor bertipe {#fromrequest-typed-extractor-protocol}

```verum
public type FromRequest is protocol {
    type Rejection;
    async fn from_request(req: &mut WeftRequest) -> Result<Self, Self.Rejection>;
};
```

Ekstraktor isi (`BodyBytes`, `BodyText`, `Json<T>`) mengimplementasikan `FromRequest`.
Protokol ini bersifat asinkron sehingga ekstraktor dapat menunggu pemrosesan isi
secara asinkron atau pencarian layanan.

Tipe penolakan bawaan dirender langsung menjadi respons HTTP:
`ExtractRejection` mengimplementasikan `IntoResponse`, dan `JsonExtractError`
menyediakan `into_response(self) -> Response`. Handler memanggil `from_request`
(atau fungsi pembantu bernama) pada permintaan dan mengonversi `Result.Err(rej)`
dengan `rej.into_response()`.

## Ekstraktor bawaan {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn new(v: T) -> PathParam<T> { PathParam { value: v } }
    public fn into_inner(self) -> T { self.value }
}
```

Ekstrak tangkapan jalur bernama menggunakan fungsi pembantu bertipe
`path_text` dan `path_int`. Untuk tangkapan jalur yang diperiksa predikat, lihat
[Rute bertipe penyempurnaan](./refined_routes).

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

Parameter string kueri menggunakan `QueryParam<T>` (dengan `new` dan `into_inner`)
dan fungsi pembantu yang sesuai:

```verum
public fn query_text(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Text>, ExtractRejection>;

public fn query_text_optional(req: &mut WeftRequest, name: &Text)
    -> Maybe<QueryParam<Text>>;

public fn query_int(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Int>, ExtractRejection>;
```

### `BodyBytes` — isi mentah {#bodybytes-raw-body}

```verum
public type BodyBytes is { inner: List<Byte> };

implement BodyBytes {
    public fn into_inner(self) -> List<Byte> { self.inner }
    public fn as_slice(&self) -> &[Byte] { self.inner.as_slice() }
    public fn len(&self) -> Int { self.inner.len() }
}

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Result.Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

Mengkloning isi permintaan mentah tanpa validasi UTF-8. Gunakan `into_inner`,
`as_slice`, atau `len` untuk memeriksa byte yang diekstrak.

### `BodyText` — isi UTF-8 {#bodytext-utf-8-body}

```verum
public type BodyText is { inner: Text };

implement BodyText {
    public fn into_inner(self) -> Text { self.inner }
    public fn as_str(&self) -> &Text { &self.inner }
}

implement FromRequest for BodyText {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyText, ExtractRejection> {
        match Text.from_utf8(req.body_bytes()) {
            Result.Ok(t)  => Result.Ok(BodyText { inner: t }),
            Result.Err(_) => Result.Err(ExtractRejection.InvalidBody("non-UTF8 body")),
        }
    }
}
```

Memvalidasi UTF-8 pada batas ekstraksi. Handler menerima `Text` yang valid,
dapat diakses melalui `into_inner()` atau `as_str()`.

### `Json<T>` — isi JSON bertipe {#json-typed-json-body}

Weft memeriksa setiap permintaan dalam urutan berikut.

1. **Pemeriksaan Content-Type** — bawaan menerima `application/json` dan
   `application/*+json`, termasuk tipe media dengan parameter `charset`.
   Tajuk yang hilang menghasilkan `MissingContentType`. Tipe media lain menghasilkan
   `WrongContentType`.
2. **Batas ukuran isi** — dikonfigurasi pemanggil (bawaan 1 MiB). Ukuran berlebih
   mengembalikan `Result.Err(PayloadTooLarge { len, cap })`.
3. **Validasi UTF-8** — urutan tidak valid mengembalikan
   `Result.Err(InvalidUtf8 { offset })`.
4. **Penguraian sintaks** — `core.encoding.json.parse`. Galat menghasilkan
   `Result.Err(ParseError { json_err })`.
5. **Materialisasi diarahkan-tipe** — `T.from_json(value, path)`
   melalui protokol `JsonDeserialize<T>`. Pelanggaran tipe penyempurnaan
   naik sebagai `Result.Err(RefinementViolation { reason, path })`.

Untuk permintaan dengan tajuk `application/json` dan isi `73`, menunggu
`Json<Int>.from_request` menghasilkan nilai yang `into_inner()`-nya mengembalikan `73`.
Dengan tajuk `text/plain`, isi yang sama menghasilkan `WrongContentType`.

```verum
public type Json<T> is { inner: T };

implement<T> Json<T> {
    public fn into_inner(self) -> T { self.inner }
    public fn as_ref(&self) -> &T { &self.inner }
}

implement<T> FromRequest for Json<T>
    where T: JsonDeserialize<T>
{
    type Rejection = JsonExtractError;
    async fn from_request(req: &mut WeftRequest) -> Result<Json<T>, JsonExtractError> {
        let value = extract_json<T>(req, JsonExtractorConfig.default())?;
        Result.Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig` {#jsonextractorconfig}

Bawaan menerima `application/json` dan `application/*+json`, mewajibkan
tajuk content-type dan membatasi isi hingga 1 MiB. Gunakan `with_max_body_bytes`
untuk menetapkan batas berbeda. Gunakan `relaxed_content_type()` ketika tajuk yang hilang
harus diterima. Teruskan konfigurasi berdasarkan nilai ke
`extract_json<T>(req: &WeftRequest, cfg: JsonExtractorConfig)`. Karena
`JsonExtractorConfig` menurunkan `Clone` dan `Copy`, pengaturannya dapat
digunakan kembali di seluruh permintaan.

```verum
mount core.net.weft.json_extractor.JsonExtractorConfig;

fn json_config() -> JsonExtractorConfig {
    JsonExtractorConfig.default().with_max_body_bytes(65536)
}
```

#### Mengimplementasikan `JsonDeserialize<T>` {#implementing-jsondeserialize}

Weft menyediakan implementasi untuk `Int`, `Float`, `Bool`, `Text`,
`List<T>` dan `Maybe<T>`. Implementasikan protokol untuk tipe aplikasi guna
mendeskripsikan representasi JSON-nya. Implementasi memiliki pohon masukan
dan jalur yang digunakan untuk melaporkan galat. Elemen larik menerima jalur
seperti `$[2]`.

Tipe ini menggunakan dekoder teks bawaan. String JSON memindahkan teksnya
ke dalam label. Bentuk JSON yang berbeda mengembalikan galat pada jalur pemanggil.

```verum
mount core.encoding.json.JsonValue;
mount core.net.weft.json_extractor.{JsonDeserialize, JsonExtractError};

type Label is (Text);

implement JsonDeserialize<Label> for Label {
    fn from_json(value: JsonValue, path: Text) -> Result<Label, JsonExtractError> {
        let text = Text.from_json(value, path)?;
        Result.Ok(Label(text))
    }
}
```

#### `JsonExtractError` — penolakan bertipe {#jsonextracterror-typed-rejection}

Semua bidang muatan pada varian `JsonExtractError` bersifat `public`, sehingga
pemanggil eksternal dapat melakukan pencocokan pola dan memeriksa diagnostik
secara langsung. `JsonExtractError` mengimplementasikan `Display`, `Debug`,
`PartialEq`, dan `Eq`:

```verum
public type JsonExtractError is
    | MissingContentType
    | WrongContentType { public actual: Text }
    | PayloadTooLarge { public len: Int, public cap: Int }
    | InvalidUtf8 { public offset: Int }
    | ParseError { public json_err: JsonError }
    | ShapeMismatch { public reason: Text, public path: Text }
    | RefinementViolation { public reason: Text, public path: Text };
```

```verum
mount core.net.weft.handler.WeftRequest;
mount core.net.weft.json_extractor.{extract_json, JsonExtractError, JsonExtractorConfig};

fn describe_rejection(req: &WeftRequest) -> Text {
    match extract_json<Int>(req, JsonExtractorConfig.default()) {
        Result.Ok(v) => f"ok:{v}",
        Result.Err(JsonExtractError.WrongContentType { actual }) => f"wrong-type:{actual}",
        Result.Err(JsonExtractError.InvalidUtf8 { offset }) => f"bad-utf8:{offset}",
        Result.Err(JsonExtractError.ParseError { json_err }) => f"json:{json_err.line}:{json_err.column}",
        Result.Err(other) => f"{other}",
    }
}
```

`JsonExtractError.into_response(self) -> Response` merender setiap varian sebagai
respons `text/plain; charset=utf-8` dengan status HTTP bawaannya:

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity** (permintaan
  diurai secara struktural tetapi tidak memenuhi predikat penyempurnaan)

Perbedaan 400-vs-422 penting: klien sebaiknya mencoba ulang 400 dengan
struktur yang diperbaiki tetapi **tidak** 422 dengan data yang sama.

## Penulisan handler — bentuk umum {#handler-authoring-typical-shape}

Implementasikan `Handler` pada tipe handler, jalankan ekstraktor di dalam `handle`,
dan konversikan penolakan apa pun menjadi `Response` HTTP:

```verum
mount core.net.http.Response;
mount core.net.weft.error.{IntoResponse, WeftError};
mount core.net.weft.handler.{Handler, WeftRequest, path_int};
mount core.net.weft.json_extractor.{JsonExtractorConfig, extract_json};
mount core.net.weft.response_ext.resp_text;

type UpdateScoreHandler is ();

implement Handler for UpdateScoreHandler {
    type Error = WeftError;

    async fn handle(&self, mut req: WeftRequest) -> Result<Response, WeftError> {
        let user_id = match path_int(&mut req, &"id") {
            Result.Ok(p) => p.into_inner(),
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let score = match extract_json<Int>(&req, JsonExtractorConfig.default()) {
            Result.Ok(v) => v,
            Result.Err(err) => return Result.Ok(err.into_response()),
        };
        Result.Ok(resp_text(f"updated user {user_id} to {score}"))
    }
}
```

Karena `Handler.Error` memiliki batasan `IntoResponse`, handler dapat menggunakan
`WeftError` bawaan atau mendefinisikan tipe galat domain yang mengimplementasikan
`IntoResponse`. Router dan `Next.from_handler` mengonversi galat yang dikembalikan pada
batas HTTP melalui `into_response()`.

## `ClosureHandler<F>` — klosur ad-hoc sebagai handler {#closurehandler-ad-hoc-closures-as-handlers}

```verum
public type ClosureHandler<F> is { f: F };

implement<F> ClosureHandler<F> {
    public fn new(f: F) -> ClosureHandler<F> {
        ClosureHandler { f: f }
    }
}

implement<F> Handler for ClosureHandler<F>
    where F: fn(WeftRequest) -> Result<Response, WeftError>
{
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        (self.f)(req)
    }
}
```

Berguna untuk pengujian dan prototipe cepat ketika isi handler bersifat sinkron.
Handler produksi sebaiknya mengimplementasikan `Handler` secara langsung pada tipe bernama untuk
isi asinkron, tipe galat kustom, dan keterlacakan.

## Perbandingan dengan kerangka kerja arus utama {#comparison-with-mainstream-frameworks}

| Aspek | Gaya axum arus utama | Weft |
|---|---|---|
| Mekanisme ekstraktor | Trait `FromRequest` dengan impl handler-tupel | Protokol `FromRequest` (`BodyBytes`, `BodyText`, `Json<T>`) ditambah pembantu bernama (`path_text`, `path_int`, `query_*`, `extract_json`) |
| Parameter bertipe penyempurnaan | Pembungkus newtype kustom | `PathRefinement<T>` (`refined_path_int`, `refined_path_text`) dan `JsonExtractError.RefinementViolation` |
| Galat bertipe `Json<T>` | Enum penolakan tunggal | Tujuh varian dengan pemetaan status 400 / 413 / 415 / 422 yang berbeda |
| 422 untuk pelanggaran penyempurnaan | Pemetaan status manual | Bawaan ke dalam `JsonExtractError.into_response()` |
| Kelanjutan middleware | Pembungkus fungsi / struct `Next` | Tipe afine `Next` yang menegakkan konsumsi tunggal |
| Injeksi dependensi | Pembungkus ekstraktor (`State<T>`, `Extension<T>`) | Klausa sistem konteks `using [...]` eksplisit pada fungsi Verum |

## Dokumentasi terkait {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Router](./router)
- [Rute bertipe penyempurnaan](./refined_routes)
- [Model galat](./error)
