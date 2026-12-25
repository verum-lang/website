---
sidebar_position: 7
title: Memvalidasi parameter jalur
description: Memeriksa parameter jalur bilangan bulat dan teks dalam permintaan Weft dan mengembalikan respons HTTP 400 ketika nilai gagal validasi.
locale: "id"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "c2b2a858cfc1b3e9"
slug: "/id/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

Sebuah handler dapat memvalidasi segmen URL yang ditangkap dengan `refined_path_int` atau `refined_path_text`. Kedua fungsi membaca parameter bernama dari `WeftRequest` dan mengembalikan `Result<T, ExtractRejection>`. Router mengisi parameter tersebut ketika mencocokkan jalur permintaan.

Semua item publik di `core.net.weft.refined_routes` juga diekspor ulang dari modul payung `core.net.weft`.

## Aturan bilangan bulat dan teks {#integer-and-text-rules}

| Pabrik | Tanda tangan | Nilai yang diterima |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Bilangan bulat desimal bertanda antara `min` dan `max`, termasuk kedua titik akhir. |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Kecocokan persis dalam `List<Text>` yang disediakan, termasuk teks Unicode. |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | Satu hingga 64 huruf ASCII, angka, atau tanda hubung (`[0-9a-zA-Z-]`). |

Gunakan `refined_path_int(&req, &rule)` untuk memperoleh `Int`. Gunakan `refined_path_text(&req, &rule)` untuk memperoleh `Text` yang dimiliki. Setiap ekstraktor membaca permintaan melalui referensi bersama.

```verum
mount core.net.weft.error.{ExtractRejection};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.refined_routes.{int_between, refined_path_int, slug, refined_path_text};

fn user_id(req: &WeftRequest) -> Result<Int, ExtractRejection> {
    let rule = int_between("id", 2, 4);
    refined_path_int(req, &rule)
}

fn article_slug(req: &WeftRequest) -> Result<Text, ExtractRejection> {
    let rule = slug("slug");
    refined_path_text(req, &rule)
}
```

Untuk tangkapan bernama `id`, `02` mengembalikan `Result.Ok(2)`. Tangkapan yang hilang mengembalikan `ExtractRejection.MissingParam(name)`. Sintaks bilangan bulat yang tidak valid dan nilai yang gagal predikat mengembalikan `ExtractRejection.InvalidParam { name, value, expected }`. Kedua penolakan mengimplementasikan `IntoResponse` dan menghasilkan status HTTP 400. Kesalahan tersebut mempertahankan ejaan segmen asli, sehingga `0005` muncul sebagai `0005` dalam pesan yang dikembalikan oleh `public_message()`.

## Predikat kustom {#custom-predicates}

`PathRefinement.new(name: Text, expected: Text, check: fn(T) -> Bool)` menyimpan predikat bertipe `fn(T) -> Bool`. Ekstraktor memberikan nilai yang dimiliki kepada predikat tersebut. Predikat teks dapat menyimpan teks tersebut, dan ekstraksi yang berhasil mengembalikan ejaan aslinya. Sediakan deskripsi `expected` singkat untuk pesan kesalahan publik.

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

Lihat [router](./router) untuk pencocokan jalur dan [referensi handler](./handler) untuk ekstraktor jalur dan kueri biasa.
