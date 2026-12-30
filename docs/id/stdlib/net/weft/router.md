---
sidebar_position: 4
title: "Router — dispatcher pohon radix"
description: "Perutean HTTP pohon radix dengan segmen statis, berparameter, dan wildcard, penyarangan sub-router pemangkas prefiks, penangan cadangan, dan pembungkusan middleware."
status: partial
status_detail: "core-tests/net/weft/router lulus di bawah interpreter, mencakup rute statis, penangkapan :param dan *wildcard, pembedaan metode HTTP, penyarangan, dan cadangan (fallback); paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "de30b8963b056c93"
slug: "/id/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

`Router` mencocokkan permintaan HTTP masuk berdasarkan metode dan segmen jalur
pada sebuah pohon radix. Karena `Router` mengimplementasikan `Handler`, router
dapat berperan sebagai penangan akar `WeftApp`, dikomposisikan ke dalam router
induk melalui `.nest()`, atau dibungkus middleware melalui `ServiceBuilder`.

## Mulai cepat {#quick-start}

Rangkai `Router` akar dan sarangkan sub-router berversi di bawah prefiks jalur:

```verum
mount core.net.weft.router.{Router};

fn main() {
    let api_v1 = Router.new();
    let app = Router.new().nest("/api/v1", api_v1);
    let _r = app;
    print("weft router ok\n");
}
```

## Pola jalur dan prioritas {#path-patterns-and-precedence}

| Sintaksis segmen | Mencocokkan | Representasi internal (`Segment` privat) |
| --- | --- | --- |
| `/literal` | Segmen literal persis `"literal"` | `Segment.Static(Text)` |
| `/:name` | Satu segmen tidak kosong mana pun, disimpan di `req.path_params["name"]` | `Segment.Param(Text)` |
| `/*name` | Ekor jalur (satu atau lebih segmen) | `Segment.Wildcard(Text)` |

- Segmen wildcard (`*name`) harus menjadi segmen **terakhir** dari pola; menempatkan wildcard di tengah memicu panic saat mendaftarkan rute.
- Segmen statis diprioritaskan di atas segmen `:param`, yang diprioritaskan di atas segmen `*wildcard`.

`Router.route` menerima tipe apa pun yang mengimplementasikan `Handler` (`core.net.weft.handler.Handler`):

```verum
mount core.net.http.{Method};
mount core.net.weft.router.{Router};

fn build_routes() -> Router {
    Router.new()
        .route("/users",        Method.Get, ListUsersHandler {})    // persis
        .route("/users/:id",    Method.Get, GetUserHandler {})      // parameter
        .route("/users/admin",  Method.Get, GetAdminHandler {})     // persis mengalahkan :id
        .route("/static/*path", Method.Get, ServeStaticHandler {})  // ekor wildcard
}
```

`/users/admin` dikirim ke `GetAdminHandler` alih-alih `GetUserHandler`.

## Pengiriman sadar-metode {#method-aware-dispatch}

```verum
implement Router {
    public fn new() -> Router;

    public fn route<H: Handler + 'static>(
        mut self, pattern: Text, method: Method, handler: H,
    ) -> Router;

    public fn get<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn post<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn put<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn delete<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;
    public fn patch<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router;

    public async fn dispatch(&self, mut req: WeftRequest) -> Result<Response, WeftError>;
}
```

- Kelima metode ringkas diteruskan langsung ke `.route(pattern, Method.<X>, handler)`. Gunakan `.route(...)` untuk `Head`, `Options`, `Trace`, atau `Connect`.
- Mendaftarkan penangan kedua untuk `(pattern, method)` yang sama menggantikan entri sebelumnya.
- Permintaan yang jalurnya tidak cocok dengan penangan mana pun untuk metode HTTP-nya diteruskan ke router bersarang lalu ke `.fallback(...)`. Tanpa kecocokan atau fallback, pengiriman mengembalikan `WeftError.RouteNotFound` (HTTP 404).
- Penangan yang mengembalikan galat kustom yang mengimplementasikan `IntoResponse` merender responsnya pada batas router melalui `into_route_result`, sementara varian `WeftError` (seperti `WeftError.Timeout`) merambat sebagai `Result.Err(WeftError)` agar middleware luar dapat mengklasifikasikannya.

:::note{title="Catatan pengiriman native macOS"}
Di macOS, biner AOT native yang mendaftarkan dan mengirim beberapa penangan berbeda yang mengembalikan galat `IntoResponse` kustom saat ini dapat mengalami segmentation fault; interpreter mengeksekusi pengiriman tersebut dengan bersih.
:::

## Menyarangkan sub-router (`.nest()`) {#nesting-sub-routers-nest}

```verum
public fn nest(mut self, prefix: Text, inner: Router) -> Router;
```

`.nest(prefix, inner)` memasang **`Router`** lain di bawah `prefix`, memangkas
`prefix` dari `req.path` sebelum mengirim ke `inner`:

```verum
mount core.net.weft.router.{Router};

fn build_versioned_api() -> Router {
    let api_v1 = Router.new()
        .get("/users",  list_users_v1)
        .post("/users", create_user_v1);

    let api_v2 = Router.new()
        .get("/users",  list_users_v2)
        .post("/users", create_user_v2);

    Router.new()
        .nest("/api/v1", api_v1)
        .nest("/api/v2", api_v2)
        .fallback(static_fallback)
}
```

- `prefix` harus diawali `/`; garis miring di akhir seperti `/api/v1/` dinormalisasi menjadi `/api/v1` saat pendaftaran.
- Urutan pengiriman adalah: pohon radix utama terlebih dahulu, lalu router bersarang sesuai urutan pendaftaran (prefiks cocok pertama menang), lalu `.fallback(...)`.

## Penangan cadangan (`.fallback()`) {#fallback-handlers-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router;
```

Mendaftarkan penangan penampung-semua yang dipanggil ketika pohon utama maupun
router bersarang mana pun tidak cocok. Tanpa fallback, permintaan yang tidak
cocok mengembalikan `WeftError.RouteNotFound`.

## Melampirkan lapisan middleware {#attaching-middleware-layers}

Lapisan middleware dilampirkan melalui `ServiceBuilder` (meneruskan setiap
lapisan berdasarkan referensi `&L`), tidak pernah melalui metode pada `Router`:

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.tracing.{TracingLayer};
mount core.net.weft.timeout.{TimeoutLayer};
mount core.net.weft.backpressure.{RateLimitLayer};

fn build_app() {
    let router = Router.new()
        .get("/", index);

    let tracing = TracingLayer.new();
    let timeout = TimeoutLayer.ms(5_000);
    let rate_limit = RateLimitLayer.new(1_000, 100);

    let _app = ServiceBuilder.new(router)
        .layer(&tracing)
        .layer(&timeout)
        .layer(&rate_limit)
        .build();
}
```

### Membatasi cakupan middleware ke sub-pohon {#scoping-middleware-to-a-sub-tree}

Karena `Router.nest(prefix, inner)` mensyaratkan `inner: Router` (bukan
`Handler` terbungkus sebarang), lampirkan middleware bercakupan-rute baik dengan
membungkus penangan individual sebelum mendaftarkannya pada sub-router, atau
dengan menerapkan lapisan ke seluruh router dan memeriksa jalur di dalam
lapisan middleware:

```verum
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer};
mount core.net.weft.tracing.{TracingLayer};

fn build_scoped_app<P: core.net.weft.spiffe.TrustBundleProvider + Send + Sync + 'static>(bundles: P) {
    let auth = SpiffeAuthLayer.jwt(bundles);

    // Bungkus penangan admin secara langsung, lalu pasang di dalam Router admin.
    let protected_dashboard = ServiceBuilder.new(AdminDashboardHandler)
        .layer(&auth)
        .build();

    let admin_router = Router.new()
        .get("/dashboard", protected_dashboard);

    let routes = Router.new()
        .nest("/admin", admin_router)
        .nest("/api", public_api_router());

    let tracing = TracingLayer.new();
    let _app = ServiceBuilder.new(routes)
        .layer(&tracing)
        .build();
}
```

## Pencocokan langsung (`match_request`) {#direct-matching-matchrequest}

```verum
public fn match_request(&self, req: &mut WeftRequest) -> Maybe<&RouteHandler>;
```

Mengisi `req.path_params` saat cocok dan meminjam `RouteHandler` terdaftar
(yang `Handler.handle`-nya mengembalikan `Result<Response, WeftError>`).

## Memvalidasi parameter jalur yang tertangkap {#validating-captured-path-parameters}

Penangan menerima `req: WeftRequest` dan memvalidasi tangkapan jalur secara
eksplisit menggunakan `req.path_param(...)` /
`core.net.weft.handler.{path_text, path_int}` atau ekstraktor terperiksa-predikat
`refined_path_int` dan `refined_path_text` di
[`core.net.weft.refined_routes`](./refined_routes). Parameter tidak valid
mengembalikan `ExtractRejection`, yang dirender sebagai HTTP `400 Bad Request`.

## Lihat juga {#see-also}

- [Ekstraktor Handler & FromRequest](./handler)
- [Memvalidasi parameter jalur (`refined_routes`)](./refined_routes)
- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
