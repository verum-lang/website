---
sidebar_position: 24
title: search
description: "Susun kueri pencarian bertipe, konsumsi hasil, dan hubungkan indeks ke adaptor HTTP Meilisearch."
status: unverified
locale: "id"
canonicalId: "stdlib/search"
canonicalSha256: "6b8bd9e7a66b3623"
slug: "/id/docs/stdlib/search"
---

# `core.search` {#core-search}

Sebuah `SearchIndex` merepresentasikan satu indeks. Kode aplikasi menyediakan `SearchQuery` dan menerima `SearchResults`. Sebuah adaptor mengimplementasikan protokol yang sama di atas layanan pencarian. Pustaka standar menyediakan adaptor Meilisearch yang didukung oleh `HttpClient` yang disediakan pemanggil.

## Model dokumen {#document-model}

Sebuah `Document` memiliki dua bidang publik. Bidang `id: Text` mengidentifikasi dokumen saat upsert dan penghapusan. Bidang `fields: JsonValue` menyimpan muatannya. Gunakan objek JSON untuk dokumen Meilisearch.

## Model kueri {#query-model}

Fungsi-fungsi berikut membangun kueri dan membaca hasil pertama. Aplikasi dan adaptor dapat menyusun kueri, mencocokkan muatan filter, dan membaca hasil di seluruh batas modul.

```verum
mount core.encoding.json.JsonValue;
mount core.search.types.{SearchFilter, SearchQuery, SearchResults, SortDirection, SortSpec};

fn release_query() -> SearchQuery {
    SearchQuery {
        q: "compiler",
        filter: Maybe.Some(SearchFilter.Eq { field: "stable", value: JsonValue.JsonBool(true) }),
        sort: [SortSpec { field: "downloads", direction: SortDirection.Desc }],
        facets: ["language"],
        limit: 25,
        offset: 0,
        fields: ["id", "name"],
        highlight: ["name"],
    }
}

fn first_hit_id(results: &SearchResults) -> Maybe<Text> {
    if results.hits.is_empty() { return Maybe.None; }
    Maybe.Some(results.hits[0].id.clone())
}
```

String kueri kosong cocok dengan semua dokumen. `search_query_match_all(limit, offset)` menyusun kueri tersebut dengan pengaturan filter, pengurutan, dan proyeksi yang kosong. Ukuran halaman berkisar dari 1 hingga 1000 inklusif. Offset berupa bilangan bulat nonnegatif. Adaptor mengodekan keduanya sebagai bilangan bulat JSON.

| Bidang kueri | Kegunaan |
| --- | --- |
| `filter` | Bandingkan bidang dengan `Eq`, `Gt`, `Gte`, `Lt`, atau `Lte`. Gunakan `In` untuk keanggotaan, `And` dan `Or` untuk pengelompokan, serta `Not(Heap.new(filter))` untuk negasi. `RawFilter` meneruskan ekspresi backend apa adanya. |
| `sort` | Daftar berurutan nama bidang dan arah pengurutan. Entri pertama adalah pengurutan utama. |
| `facets` | Atribut yang dimintai jumlah nilai yang cocok. |
| `fields` | Atribut yang diambil. Sertakan `id` dalam proyeksi eksplisit saat mengonsumsi hasil temu beridentitas dari Meilisearch. |
| `highlight` | Atribut yang disorot. Hasil terformat menyertai setiap hasil temu ketika backend menyediakannya. |

## Hit + Results {#hit-results}

`SearchHit.id` mengidentifikasi dokumen. `document` menyimpan JSON yang dikembalikan, `score` adalah skor peringkat titik-ambang opsional, dan `formatted` adalah JSON opsional. Meilisearch menerima pengidentifikasi dokumen bilangan bulat maupun teks. Adaptornya mengekspos keduanya sebagai teks dalam hit bertipe dan mempertahankan JSON asli di `document`. [API pencarian Meilisearch](https://www.meilisearch.com/docs/reference/api/search/search-with-post)

`SearchResults` membawa daftar hasil temu (hits), perkiraan total, offset halaman, waktu pemrosesan dalam milidetik, dan distribusi faset. Setiap `FacetDistribution` menamai sebuah atribut dan menyimpan daftar pasangan nilai/jumlah. Jumlah respons yang tidak valid dan hasil temu tanpa pengidentifikasi yang dapat digunakan menghasilkan `SearchError.Backend`.

## IndexConfig {#indexconfig}

`index_config_default(primary_key)` membuat konfigurasi indeks dengan aturan peringkat bawaan. Bidang publiknya menentukan kunci utama, atribut yang dapat dicari, dapat difilter, dan dapat diurutkan, stop word, sinonim, atribut distinct opsional, serta aturan peringkat. Sinonim berupa pasangan istilah dan daftar alternatifnya.

## Protokol SearchIndex {#searchindex-protocol}

| Operasi | Hasil saat berhasil |
| --- | --- |
| `search` | Halaman pencarian bertipe. |
| `upsert_documents` | Pengiriman sekumpulan dokumen. |
| `delete_document` | Pengiriman penghapusan berdasarkan ID dokumen. |
| `delete_by_filter` | Bilangan bulat. Adaptor Meilisearch saat ini mengembalikan nol saat pengiriman tugas. Jumlah penghapusan tersedia secara terpisah di detail tugas. |
| `configure` | Pengiriman pengaturan untuk indeks. |
| `health` | Penyelesaian permintaan kesehatan backend. |

Meilisearch memproses perubahan indeks secara asinkron. Pengiriman yang berhasil dapat mendahului keterlihatan dalam pencarian. Ketika Anda memiliki UID tugas, `wait_for_task` melakukan polling hingga selesai, gagal, dibatalkan, atau batas waktu habis.

## Permukaan galat {#error-surface}

Setiap operasi protokol mengembalikan `Result` dengan `SearchError`. Variannya membedakan kegagalan jaringan dan backend, kueri tidak valid, indeks atau dokumen yang hilang, konflik skema, dan batch berukuran terlalu besar. `TooManyDocuments` mengekspos jumlah yang dikirimkan dan batasnya.

## Kontrak adaptor untuk backend baru {#adapter-contract-for-new-backends}

Implementasikan `SearchIndex` untuk tipe yang terikat ke suatu indeks. Terjemahkan filter kueri, urutan, proyeksi, dan paginasi ke dalam permintaan backend. Laporkan filter yang tidak didukung sebagai `SearchError.InvalidQuery` dan pertahankan galat backend. Uji pendekodean hasil dengan balasan yang valid maupun data yang rusak.
