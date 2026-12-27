---
sidebar_position: 7
title: "Memvalidasi parameter jalur"
description: "Ekstraksi parameter jalur bilangan bulat dan teks terperiksa-predikat dengan PathRefinement<T>, pabrik aturan bawaan, serta penolakan HTTP 400 otomatis."
status: unverified
status_detail: "PathRefinement<T>, pabrik aturan, dan refined_path_int/refined_path_text diimplementasikan di core.net.weft.refined_routes; belum ada baris kesesuaian per-submodul khusus di INVENTORY.md."
locale: "id"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "410390ccd4816bc9"
slug: "/id/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

`core.net.weft.refined_routes` memvalidasi segmen jalur URL yang ditangkap dari `WeftRequest` terhadap predikat bertipe sebelum kode domain berjalan. Semua item publik diekspor ulang dari payung `core.net.weft`.

## Mulai cepat {#quick-start}

Susun aturan jalur bilangan bulat, daftar izin, slug, dan predikat kustom yang dapat digunakan kembali dengan `PathRefinement<T>`:

```verum
mount core.net.weft.refined_routes.{PathRefinement, int_between, slug, text_one_of};

fn is_even_positive(n: Int) -> Bool {
    n > 0 && (n % 2 == 0)
}

fn main() {
    let version_rule = int_between("version", 1, 5);
    let env_rule = text_one_of("env", ["dev", "staging", "prod"]);
    let slug_rule = slug("post");
    let bucket_rule = PathRefinement.new("bucket", "positive even integer", is_even_positive);
    let _ = (version_rule, env_rule, slug_rule, bucket_rule);
    print("weft refined_routes rules ok\n");
}
```

## Pabrik aturan bawaan {#built-in-rule-factories}

| Pabrik | Tanda tangan | Nilai yang diterima |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Bilangan bulat desimal bertanda `min <= n <= max` (inklusif) |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Anggota persis dari `allowed` (termasuk teks Unicode) |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | 1 hingga 64 huruf ASCII, angka, atau tanda hubung (`[0-9a-zA-Z-]`) |

## Fungsi ekstraksi {#extraction-functions}

```verum
public fn refined_path_int(
    req: &WeftRequest,
    rule: &PathRefinement<Int>,
) -> Result<Int, ExtractRejection>;

public fn refined_path_text(
    req: &WeftRequest,
    rule: &PathRefinement<Text>,
) -> Result<Text, ExtractRejection>;
```

Kedua ekstraktor meminjam `&WeftRequest` dan `&PathRefinement<T>`:

- Untuk tangkapan bilangan bulat seperti `02`, `refined_path_int` mengurai teks desimal dan memeriksa predikat, mengembalikan `Result.Ok(2)`.
- Tangkapan yang hilang mengembalikan `ExtractRejection.MissingParam(name)`.
- Sintaksis non-bilangan bulat atau predikat yang gagal mengembalikan `ExtractRejection.InvalidParam { name, value, expected }`, mempertahankan ejaan segmen URL asli (misalnya `0005` di `public_message()`).
- `ExtractRejection` mengimplementasikan `IntoResponse` dan merender kedua varian kegagalan sebagai HTTP `400 Bad Request`.

## Predikat kustom {#custom-predicates}

Definisikan aturan jalur khusus-domain dengan `PathRefinement.new(name, expected, check)`:

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn is_even_positive(n: Int) -> Bool {
    n > 0 && (n % 2 == 0)
}

fn even_bucket_rule() -> PathRefinement<Int> {
    PathRefinement.new("bucket", "positive even integer", is_even_positive)
}
```

Ekstraktor meneruskan `T` yang dimiliki ke `check: fn(T) -> Bool` dan mengembalikan ejaan asli untuk tangkapan teks yang diterima. Jaga `expected` tetap ringkas dan aman bagi klien karena muncul dalam `ExtractRejection.public_message()`.

## Contoh server lengkap {#worked-server-example}

Contoh lengkap ini mendaftarkan rute berparameter pada `Router`, memvalidasi `:version` dan `:slug` di dalam `Handler`, mengonversi setiap `ExtractRejection` menjadi respons HTTP 400, lalu mengikat server dengan `WeftApp`:

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{IntoResponse, WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.refined_routes.{
    int_between, text_one_of, slug,
    refined_path_int, refined_path_text,
};
mount core.net.weft.response_ext.{resp_json};
mount core.net.weft.router.{Router};

type ArticleHandler is ();

implement Handler for ArticleHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let ver_rule = text_one_of("version", ["v1", "v2"]);
        let id_rule = int_between("org_id", 1, 1_000_000);
        let slug_rule = slug("slug");

        let version = match refined_path_text(&req, &ver_rule) {
            Result.Ok(v)    => v,
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let org_id = match refined_path_int(&req, &id_rule) {
            Result.Ok(id)   => id,
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let article_slug = match refined_path_text(&req, &slug_rule) {
            Result.Ok(s)    => s,
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };

        let body = f"{{\"version\":\"{version}\",\"org\":{org_id},\"slug\":\"{article_slug}\"}}";
        Result.Ok(resp_json(body))
    }
}

async fn run_article_server() -> Result<(), Text> {
    let router = Router.new()
        .route("/api/:version/orgs/:org_id/articles/:slug", Method.Get, ArticleHandler);

    let server = WeftApp.new(router).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## Lihat juga {#see-also}

- [Router](./router) — sintaksis pola jalur (`:param`, `*wildcard`) dan prioritas pencocokan.
- [Ekstraktor Handler & FromRequest](./handler) — `path_text`, `path_int`, `query_*`, dan `Json<T>`.
- [Model galat](./error) — `ExtractRejection` dan `IntoResponse`.
