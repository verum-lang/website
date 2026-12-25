---
sidebar_position: 4
title: "Router — dispatcher pohon radix"
description: "Pencocokan jalur O(k) pada pohon radix. Segmen statis / parameter / wildcard. Penyarangan sub-router dengan pemangkasan prefiks. Pengiriman sadar-metode. Monotonisitas parameter bertipe penyempurnaan diverifikasi oleh SMT."
locale: "id"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "866282ccd5c454aa"
slug: "/id/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

Router mencocokkan setiap permintaan berdasarkan metode HTTP dan segmen jalur. Router
mengimplementasikan `Handler` sendiri, sehingga sebuah Router dapat dikomposisikan
di dalam Router lain melalui `.nest()`, dapat dibungkus dalam `.layer()`,
dan dapat berperan sebagai handler akar `WeftApp`.

Sumber: `core/net/weft/router.vr`.

## Pola jalur {#path-patterns}

Tiga tipe segmen:

| Bentuk | Kecocokan | Disimpan |
|---|---|---|
| `/literal` | `"literal"` persis | `Segment.Static(Text)` |
| `/:name` | segmen tunggal apa pun | `Segment.Param(Text)` |
| `/*name` | ekor (satu atau lebih segmen) | `Segment.Wildcard(Text)` |

Wildcard harus menjadi segmen **terakhir** dari pola. Wildcard di
tengah merupakan panik `Router.route` pada waktu kompilasi.

Segmen statis diprioritaskan di atas `:param`, yang diprioritaskan
di atas `*wildcard`. Di antara segmen statis, kecocokan persis terpanjang menang —
ini adalah disambiguasi pohon radix standar.

```verum
let app = Router.new()
    .route("/users",          Method.Get, list_users)        // persis
    .route("/users/:id",      Method.Get, get_user)          // parameter
    .route("/users/admin",    Method.Get, get_admin_user)    // persis menang
    .route("/static/*path",   Method.Get, serve_static);     // wildcard
```

`/users/admin` cocok dengan `get_admin_user`, bukan `get_user(/users/:id)`.

## Pengiriman sadar-metode {#method-aware-dispatch}

```verum
implement Router {
    public fn route<H: Handler + 'static>(
        mut self, pattern: Text, method: Method, handler: H,
    ) -> Router

    public fn get<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn post<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn put<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn delete<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn patch<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
}
```

Lima pintasan metode tersebut adalah gula sintaksis di atas
`.route(pattern, Method.X, handler)`. Untuk penanganan `PUT` bersyarat
atau `OPTIONS`, gunakan `.route` secara langsung.

Mendaftarkan handler untuk metode dan jalur yang sudah ada akan menggantikan entri tersebut.
Permintaan yang metodenya tidak memiliki entri berlanjut ke router tersarang dan
fallback yang dikonfigurasi. Tanpa kecocokan atau fallback, pengiriman mengembalikan
`WeftError.RouteNotFound`.

Sebuah handler dapat mengembalikan tipe kesalahannya sendiri yang mengimplementasikan `IntoResponse`.
Secara default router mengembalikan respons yang dihasilkan oleh implementasi tersebut,
termasuk status dan badannya. Handler yang mengembalikan `WeftError.Timeout`
mempertahankan kesalahan tersebut untuk pemanggil pengiriman. Pada macOS, program native
yang mendaftarkan dan mengirimkan beberapa handler semacam itu dapat berakhir dengan
segmentation fault. Interpreter mengembalikan masing-masing respons secara individual.

## Penyarangan — `.nest()` {#nesting-nest}

```verum
let api_v1 = Router.new()
    .get("/users",      list_users_v1)
    .post("/users",     create_user_v1);

let api_v2 = Router.new()
    .get("/users",      list_users_v2)
    .post("/users",     create_user_v2);

let app = Router.new()
    .nest("/api/v1", api_v1)
    .nest("/api/v2", api_v2)
    .fallback(static_fallback);
```

Prefiks jalur **dipangkas** sebelum router dalam melihat
permintaan — `list_users_v1` melihat jalurnya sebagai `/users`, cocok dengan
pola dalam.

Urutan pendaftaran tersarang penting: prefiks tersarang **pertama** yang
cocok akan menang. Pohon utama diperiksa terlebih dahulu; router tersarang hanya berjalan saat
pohon utama meleset; terakhir `.fallback` berjalan jika tidak ada kecocokan di pohon mana pun.

Prefiks tersarang harus:

- diawali dengan `/`,
- tidak diakhiri dengan `/` (kecuali untuk akar `/`, yang merupakan kasus khusus).

`/api/v1/` dinormalisasi menjadi `/api/v1` saat pendaftaran.

## Fallback — `.fallback()` {#fallback-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router
```

Penampung semua ketika tidak ada rute yang cocok. Penggunaan tipikal:

```verum
let app = Router.new()
    .get("/", index)
    .nest("/api", api_router)
    .fallback(serve_static);  // upaya terakhir: coba sajikan berkas statis
```

Tanpa `.fallback`, permintaan yang tidak cocok mendapatkan `WeftError.RouteNotFound`
yang dirender sebagai 404 Not Found.

## Pemasangan lapisan {#layer-attachment}

Router sendiri adalah `Handler`, sehingga:

```verum
// `layer` milik `ServiceBuilder`, bukan `Router` — router adalah
// layanan terdalam dan pembangun membungkusnya. Diverifikasi terhadap
// `core/net/weft/service.vr` (`ServiceBuilder.new / layer / build`) dan
// contoh kerja di `core/net/weft/timeout.vr`.
let router = Router.new()
    .get("/", index);

let app = ServiceBuilder.new(router)
    .layer(TracingLayer.new())     // terluar lebih dulu; membungkus seluruh router
    .layer(TimeoutLayer.ms(5000))
    .layer(RateLimitLayer.new(1000, 100))    // rps, burst
    .build();
```

Anda juga dapat melapisi **sub-router individual**:

```verum
let admin_router = Router.new()
    .get("/dashboard", admin_dashboard);

let admin = ServiceBuilder.new(admin_router)
    // `jwt` atau `mtls`; tidak ada `admin_only` — cakupannya adalah
    // `nest` di bawah ini, bukan lapisannya.
    .layer(SpiffeAuthLayer.jwt(admin_secret()))
    .build();

let routes = Router.new()
    .nest("/admin", admin)        // otentikasi berlaku hanya untuk /admin/*
    .nest("/api", public_api);

let app = ServiceBuilder.new(routes)
    .layer(TracingLayer.new())    // pelacakan berlaku untuk semuanya
    .build();
```

## `match_request` — API pencocokan langsung {#matchrequest-direct-matching-api}

```verum
public fn match_request(&self, req: &mut WeftRequest)
    -> Maybe<&RouteHandler>
```

Pencocokan yang berhasil mengisi `req.path_params` dan meminjam
`RouteHandler` terdaftar dari router. Metode `Handler.handle`-nya mengembalikan
`Result<Response, WeftError>`.

## Rute bertipe penyempurnaan {#refinement-typed-routes}

Fitur unggulan. Sebuah rute dapat mendeklarasikan batasan tingkat-tipe pada
parameternya, dan kompiler membuktikan pada waktu pemeriksaan tipe bahwa
tanda tangan handler kompatibel dengan pola URL.

```verum
type ValidApiVersion is Text where |s| {
    s == "v1" || s == "v2" || s == "v3"
};

type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // SMT telah membuktikan: version adalah salah satu dari v1/v2/v3,
    // id berada di [1, 10^9]. Pemeriksaan defensif terbukti tidak diperlukan.
}

let app = Router.new()
    .route("/api/:version/users/:id", Method.Get, get_user);
```

Jika Anda lupa memperbarui `ValidApiVersion` untuk menambahkan `"v4"`, rute
`/api/v4/users/42` mengembalikan 400 (pelanggaran penyempurnaan). Jika Anda
mendaftarkan handler untuk `/api/:version/users/:id` yang mengharapkan
`PathParam<DifferentRefinement>`, kompiler menolak pendaftaran tersebut
dengan contoh penyangkal yang diturunkan oleh SMT.

Ini adalah aturan **komposisi penyempurnaan monotonik**:

1. **Penyempitan**: parameter handler `P` menerima nilai ekstraktor
   `Q` hanya jika `Q ⊆ P` (SMT membuktikan implikasi).
2. **Pelebaran**: dilarang tanpa `refinement_cast` eksplisit (jarang,
   untuk interoperabilitas warisan).
3. **Rantai**: ekstraktor → penyempitan middleware → parameter handler —
   SMT menelusuri rantai tersebut.
4. **Anggaran SMT**: setiap kewajiban memiliki batas waktu `@verify` (default
   200 ms mode `static`, 20 ms mode `fast`, 5 dtk `thorough`).
5. **Caching**: hasil dimemoisasi sehingga pembangunan berulang menggunakan kembali bukti.

Lihat [refined_routes](./refined_routes) untuk jembatan antara
sistem penyempurnaan bahasa dan router.

## Pohon keputusan waktu-kompilasi {#compile-time-decision-tree}

Peningkatan di masa depan: himpunan pola router dikonversi menjadi
pohon keputusan statis pada waktu kompilasi melalui `meta fn`. Hasilnya adalah
fungsi `dispatch` konstan yang dikompilasi menjadi tabel lompatan — nol
pencarian hash-map waktu jalan, nol alokasi per permintaan.

```verum
@const
fn build_router(routes: List<RouteSpec>) -> CompiledRouter {
    // Diperiksa SMT untuk ambiguitas. Keluarannya adalah pohon pengiriman statis.
}

meta fn expand_router_macro(input: tt) -> TokenStream
    using [AstAccess, TypeInfo, CompileDiag]
{
    let routes = parse_route_list(input)?;
    verify_no_ambiguities(&routes)?;       // SMT: apakah ada pola yang tumpang tindih?
    verify_handler_signatures(&routes)?;   // SMT: apakah ekstraktor merupakan superset dari penyempurnaan rute?
    let static_table = build_router(routes);
    quote {
        const COMPILED_ROUTER: CompiledRouter = ${lift(static_table)};
        fn dispatch(req: Request) -> Response { COMPILED_ROUTER.dispatch(req) }
    }
}
```

Kompilasi rute waktu-kompilasi saat ini belum diimplementasikan; perutean waktu jalan menggunakan pohon radix yang dijelaskan di atas.

## Status {#status}

- **Implementasi**: lengkap (pohon radix, nest, fallback, layer).
- **Kesesuaian**: pengujian `router_basic` dan `router_nest` lulus.
- **Pengiriman waktu-kompilasi**: pohon pengiriman terkompilasi belum diimplementasikan.
- **Performa**: pencarian mengikuti pohon radix dan bergantung pada segmen jalur yang
  cocok. Tidak ada batas latensi portabel yang ditetapkan oleh referensi API ini.

## Dokumentasi terkait {#related-documentation}

- [Handler & ekstraktor](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Rute bertipe penyempurnaan](./refined_routes)
- [Listener](./listener)
