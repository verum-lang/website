---
sidebar_position: 24
title: search
description: "Protokol pencarian teks penuh dan berfaset yang agnostik-backend (SearchIndex), aljabar kueri/filter bertipe, adaptor dalam-memori aman-utas MemorySearchIndex, dan adaptor REST Meilisearch v1."
status: partial
status_detail: "Protokol SearchIndex, aljabar kueri/filter bertipe, MemorySearchIndex aman-utas, dan perjalanan bolak-balik luring adaptor REST Meilisearch v1 (HttpClient tiruan, wait_for_task, pemetaan galat) memiliki cakupan interpreter partial di core-tests/search/{types, memory, meilisearch/client}; integrasi server Meilisearch aktif dan paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/search"
canonicalSha256: "5dcd016130fee92b"
slug: "/id/docs/stdlib/search"
---

# `core.search` — Pencarian teks penuh dan berfaset {#core-search-full-text-and-faceted-search}

`core.search` mendefinisikan abstraksi pencarian yang agnostik-backend pada **Cincin 5 (domain)**. Kode aplikasi memprogram terhadap protokol `SearchIndex` menggunakan nilai `SearchQuery`, `SearchFilter`, dan `SearchResults` bertipe, lalu memilih adaptor backend konkret pada waktu konstruksi — baik `MemorySearchIndex` tanpa jaringan yang aman-utas (`core.search.memory`, diekspor ulang di akar) maupun `MeiliClient<C>` di `core.search.meilisearch` di atas `core.net.http.HttpClient` apa pun yang disediakan pemanggil.

Mount tipe protokol, konstruktor, dan `MemorySearchIndex` dari akar (`mount core.search.{SearchIndex, MemorySearchIndex, SearchQuery, SearchFilter, SortSpec, SortDirection, Document, IndexConfig, SearchError, search_query_match_all, index_config_default};`) serta adaptor Meilisearch dari `core.search.meilisearch`.

## Memilih API pencarian {#choosing-a-search-api}

| Kebutuhan | Gunakan | Modul |
| --- | --- | --- |
| Kueri yang agnostik-backend, upsert dokumen, dan pengaturan indeks | Protokol `SearchIndex`, `SearchQuery`, `Document`, `IndexConfig` | `core.search.types` (diekspor ulang di `core.search`) |
| Pencarian teks penuh & berfaset dalam-proses, tanpa jaringan, dan aman-utas untuk pengujian unit atau beban kerja tertanam | `MemorySearchIndex` | `core.search.memory` (diekspor ulang di `core.search`) |
| Server Meilisearch v1 produksi di atas `core.net.http.HttpClient` apa pun | `MeiliClient<C>`, `meili_config`, `meili_client`, `wait_for_task` | `core.search.meilisearch` |
| Predikat boolean & perbandingan yang dapat dikomposisi dengan jalur keluar asli-backend | `SearchFilter` (`Eq`..`Lte`, `In`, `And`, `Or`, `Not`, `RawFilter`) | `core.search.types` |
| Indeks teks penuh SQLite FTS5 tertanam berdampingan dengan tabel relasional dalam satu berkas | [`core.database`](/id/docs/stdlib/database) (`core.database.sqlite.native.fts5`) | `core.database.sqlite.native` |

## Mulai cepat {#quick-start}

### Pembangun kueri dan pengaturan indeks murni (dapat dijalankan tanpa server) {#pure-query-builder}

```verum
mount core.encoding.json.{JsonValue};
mount core.search.{
    SearchFilter, SearchQuery, SortDirection, SortSpec, index_config_default,
};

fn main() {
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];

    let query = SearchQuery {
        q: "http",
        filter: Maybe.Some(SearchFilter.Eq { field: "stable", value: JsonValue.JsonBool(true) }),
        sort: [SortSpec { field: "downloads", direction: SortDirection.Desc }],
        facets: ["language"],
        limit: 25,
        offset: 0,
        fields: ["id", "name"],
        highlight: ["name"],
    };
    assert_eq(query.limit, 25);
    assert_eq(settings.filterable_attributes.len(), 2);
    print(f"search query ok: q={query.q}, limit={query.limit}\n");
}
```

### Menghubungkan `MeiliClient` melalui `HttpClient` {#connecting-meiliclient}

```verum
mount core.encoding.json.{JsonMap, JsonValue, json_object, json_string, json_bool};
mount core.search.{
    Document, SearchError, SearchFilter, SearchIndex, SearchQuery,
    SearchResults, SortDirection, SortSpec, index_config_default,
};
mount core.search.meilisearch.{MeiliClient, meili_client, meili_config};
mount core.net.http.HttpClient;

async fn setup_and_query<C: HttpClient>(http: C) -> Result<SearchResults, SearchError> {
    let cfg = meili_config("http://127.0.0.1:7700", "master-key", "packages");
    let index: MeiliClient<C> = meili_client(cfg, http);

    // Konfigurasikan atribut yang dapat difilter dan diurutkan sebelum melakukan kueri.
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];
    index.configure(&settings).await?;

    // Upsert sebuah dokumen (fields harus berupa objek JSON untuk Meilisearch).
    let mut fields = JsonMap.new();
    fields.insert("name", json_string("verum-http"));
    fields.insert("language", json_string("verum"));
    fields.insert("stable", json_bool(true));
    let docs: List<Document> = [Document { id: "pkg-1", fields: json_object(fields) }];
    index.upsert_documents(&docs).await?;

    // Jalankan kueri berfilter, terurut, dan berfaset.
    let query = SearchQuery {
        q: "http",
        filter: Maybe.Some(SearchFilter.Eq { field: "stable", value: JsonValue.JsonBool(true) }),
        sort: [SortSpec { field: "downloads", direction: SortDirection.Desc }],
        facets: ["language"],
        limit: 25,
        offset: 0,
        fields: ["id", "name"],
        highlight: ["name"],
    };
    index.search(&query).await
}
```

## Tata letak modul {#module-layout}

| Modul | Ekspor |
| --- | --- |
| `core.search` | Ekspor ulang akar untuk semua tipe dan fungsi pembantu dari `core.search.types` ditambah `MemorySearchIndex`. |
| `core.search.types` | Protokol `SearchIndex`, `Document`, `SearchFilter`, `SortDirection`, `SortSpec`, `SearchQuery`, `SearchHit`, `FacetDistribution`, `SearchResults`, `IndexConfig`, `SearchError`, `search_query_match_all`, `index_config_default`. |
| `core.search.memory` | `MemorySearchIndex` — adaptor `SearchIndex` teks penuh dan berfaset dalam-proses yang aman-utas (`Mutex`, `Send`, `Sync`). |
| `core.search.meilisearch` | Mengekspor ulang `MeiliConfig`, `MeiliClient`, `meili_config`, `meili_client`, `wait_for_task`. |
| `core.search.meilisearch.client` | Implementasi HTTP Meilisearch v1 untuk `SearchIndex`. |

## Model dokumen dan kueri {#document-and-query-model}

### `Document` {#document}

`Document` menurunkan `PartialEq`, `Clone`, dan `Debug`, serta memaparkan dua bidang publik:

| Bidang | Tipe | Peran |
| --- | --- | --- |
| `id` | `Text` | Pengenal dokumen stabil yang digunakan untuk upsert dan penghapusan. |
| `fields` | `JsonValue` | Muatan dokumen terindeks (atribut teks penuh, faset, dan pengurutan). Berikan `JsonValue.JsonObject` saat menargetkan Meilisearch. |

### `SearchFilter` {#searchfilter}

`SearchFilter` menurunkan `Clone` dan `Debug` serta memodelkan aljabar filter bertipe dengan jalan keluar (escape hatch) backend eksplisit:

| Varian | Muatan | Semantik |
| --- | --- | --- |
| `Eq` | `{ public field: Text, public value: JsonValue }` | `field = value` |
| `Gt` | `{ public field: Text, public value: JsonValue }` | `field > value` |
| `Gte` | `{ public field: Text, public value: JsonValue }` | `field >= value` |
| `Lt` | `{ public field: Text, public value: JsonValue }` | `field < value` |
| `Lte` | `{ public field: Text, public value: JsonValue }` | `field <= value` |
| `In` | `{ public field: Text, public values: List<JsonValue> }` | `field IN [values...]` |
| `And` | `(List<SearchFilter>)` | Konjungsi dari semua predikat anak |
| `Or` | `(List<SearchFilter>)` | Disjungsi dari semua predikat anak |
| `Not` | `(Heap<SearchFilter>)` | Negasi dari predikat terbungkus |
| `RawFilter` | `(Text)` | Ekspresi filter asli backend yang diteruskan apa adanya (misalnya, filter geo atau vektor) |

### `SortDirection` dan `SortSpec` {#sortdirection-and-sortspec}

- `SortDirection` (`Asc` atau `Desc`) menurunkan `Eq`, `Clone`, dan `Debug`, serta menyediakan `reverse(&self) -> SortDirection` (`Asc.reverse() == Desc`, `Desc.reverse() == Asc`).
- `SortSpec` (`{ public field: Text, public direction: SortDirection }`) mengimplementasikan `PartialEq`, `Eq`, `Clone`, dan `Debug`.

### `SearchQuery` {#searchquery}

`SearchQuery` menurunkan `Clone` dan `Debug`. Tipe refinement menegakkan batas paginasi secara statis maupun pada batas waktu jalan:

| Bidang | Tipe | Arti |
| --- | --- | --- |
| `q` | `Text` | String pencarian teks bebas; string kosong cocok dengan semua dokumen. |
| `filter` | `Maybe<SearchFilter>` | Predikat filter opsional yang membatasi dokumen yang cocok. |
| `sort` | `List<SortSpec>` | Kunci pengurutan terurut; entri pertama adalah pengurutan utama. |
| `facets` | `List<Text>` | Atribut yang dihitung jumlah nilai fasetnya. |
| `limit` | `Int { >= 1, <= 1000 }` | Hit maksimum yang dikembalikan pada halaman ini (`1..=1000` inklusif). |
| `offset` | `Int { >= 0 }` | Offset paginasi nonnegatif. |
| `fields` | `List<Text>` | Proyeksi atribut yang dikembalikan (kosong = semua bidang). Sertakan `"id"` saat menggunakan proyeksi eksplisit dengan Meilisearch agar pendekodean hit dapat membaca pengenalnya. |
| `highlight` | `List<Text>` | Atribut yang disorot; dikembalikan per hit di dalam `SearchHit.formatted`. |

Gunakan `search_query_match_all(limit: Int { >= 1, <= 1000 }, offset: Int { >= 0 }) -> SearchQuery` untuk membangun halaman cocok-semua dengan `q` kosong, `filter: Maybe.None`, serta daftar `sort`, `facets`, `fields`, dan `highlight` kosong.

## Hasil dan konfigurasi indeks {#results-and-index-configuration}

### `SearchHit`, `FacetDistribution`, dan `SearchResults` {#searchhit-facetdistribution-and-searchresults}

Ketiga tipe hasil menurunkan `Clone` dan `Debug` dengan bidang publik:

| Tipe | Bidang |
| --- | --- |
| `SearchHit` | `id: Text`, `document: JsonValue`, `score: Maybe<Float>`, `formatted: Maybe<JsonValue>` |
| `FacetDistribution` | `field: Text`, `values: List<(Text, Int)>` |
| `SearchResults` | `hits: List<SearchHit>`, `estimated_total_hits: Int { >= 0 }`, `offset: Int { >= 0 }`, `facets: List<FacetDistribution>`, `processing_ms: Int { >= 0 }` |

### `IndexConfig` {#indexconfig}

`IndexConfig` menurunkan `Clone` dan `Debug` dengan delapan bidang publik: `primary_key: Text`, `searchable_attributes: List<Text>`, `filterable_attributes: List<Text>`, `sortable_attributes: List<Text>`, `stop_words: List<Text>`, `synonyms: List<(Text, List<Text>)>`, `distinct_attribute: Maybe<Text>`, dan `ranking_rules: List<Text>`.

`index_config_default(primary_key: Text) -> IndexConfig` menginisialisasi daftar atribut/stop-word/sinonim kosong, `distinct_attribute: Maybe.None`, serta aturan pemeringkatan bawaan `["words", "typo", "proximity", "attribute", "sort", "exactness"]`.

## Protokol `SearchIndex` {#searchindex-protocol}

Setiap adaptor pencarian konkret mengimplementasikan keenam metode `async` ini:

```verum
public type SearchIndex is protocol {
    async fn search(&self, query: &SearchQuery) -> Result<SearchResults, SearchError>;
    async fn upsert_documents(&self, docs: &List<Document>) -> Result<(), SearchError>;
    async fn delete_document(&self, id: &Text) -> Result<(), SearchError>;
    async fn delete_by_filter(&self, filter: &SearchFilter) -> Result<Int, SearchError>;
    async fn configure(&self, config: &IndexConfig) -> Result<(), SearchError>;
    async fn health(&self) -> Result<(), SearchError>;
};
```

| Metode | Kontrak keberhasilan |
| --- | --- |
| `search` | Mengeksekusi kueri bertipe dan mengembalikan halaman `SearchResults` tervalidasi. |
| `upsert_documents` | Mengirimkan batch dokumen; dokumen yang cocok dengan kunci utama yang ada akan diganti. |
| `delete_document` | Mengirimkan penghapusan satu dokumen berdasarkan kunci utama `id`. |
| `delete_by_filter` | Menghapus dokumen yang cocok dengan `filter` dan mengembalikan jumlahnya (lihat catatan asinkron Meilisearch di bawah). |
| `configure` | Menerapkan pengaturan indeks; pengaturan yang tidak didukung diabaikan sesuai aturan adaptor. |
| `health` | Memeriksa ketersediaan backend dengan perjalanan bolak-balik ringan. |

## Taksonomi galat {#error-taxonomy}

`SearchError` mengimplementasikan `Display`, `Debug`, `Clone`, `PartialEq`, dan `Eq`:

| Varian | Muatan | Arti |
| --- | --- | --- |
| `Network` | `(Text)` | Kegagalan transpor atau klien HTTP saat menjangkau layanan pencarian. |
| `InvalidQuery` | `(Text)` | Kueri atau filter salah bentuk atau tidak didukung backend. |
| `IndexNotFound` | `(Text)` | Indeks target tidak ada (dipetakan dari HTTP 404 oleh Meilisearch). |
| `DocumentNotFound` | `(Text)` | Pengenal dokumen yang diminta tidak ada. |
| `SchemaConflict` | `(Text)` | Konflik skema indeks atau kunci utama. |
| `TooManyDocuments` | `{ public count: Int, public limit: Int }` | Upsert batch melebihi batas jumlah dokumen backend. |
| `Backend` | `(Text)` | Respons backend non-2xx, JSON salah bentuk, hitungan respons negatif, ID hit hilang, atau kegagalan/batas waktu tugas habis. |

## Adaptor dalam memori (`core.search.memory`) {#in-memory-adapter-core-search-memory}

`MemorySearchIndex` menyediakan adaptor `SearchIndex` tanpa jaringan yang aman-utas (`Mutex`, `Send`, `Sync`) untuk pencarian teks penuh lokal, pengembangan, dan pengujian luring deterministik atas kode yang generik terhadap `S: SearchIndex`.

- **Mesin kueri:** pencocokan teks penuh konjungtif yang tidak peka huruf besar/kecil di seluruh `searchable_attributes` (atau semua bidang string jika kosong), dengan menghormati `stop_words` dan sinonim dua arah (`synonyms`).
- **Filter bertipe:** mengevaluasi `Eq` (termasuk keanggotaan larik), `Gt`, `Gte`, `Lt`, `Lte`, `In`, `And`, `Or`, dan `Not`; menolak `RawFilter` khusus backend dengan `SearchError.InvalidQuery`.
- **Pengurutan, distinct, faset & proyeksi:** pengurutan multi-kunci `SortSpec` yang stabil (nilai yang hilang diurutkan paling akhir, seri dipecahkan oleh skor relevansi dan `id` dokumen), deduplikasi `distinct_attribute`, agregasi `FacetDistribution` penuh yang dihitung sebelum paginasi, pemotongan `offset`/`limit` dengan `estimated_total_hits` yang akurat, proyeksi bidang (`query.fields`), serta penyorotan istilah `<em>...</em>` di dalam `SearchHit.formatted`.
- **Pembantu siklus hidup:** `MemorySearchIndex.new()` (`Default`), `MemorySearchIndex.with_config(config)`, `len(&self)`, `is_empty(&self)`, `clear(&self)`, `config(&self)`, dan `Debug`. `delete_by_filter` mengembalikan jumlah pasti dokumen yang dihapus.

```verum
mount core.encoding.json.{JsonMap, json_bool, json_int, json_object, json_string};
mount core.search.{
    Document, MemorySearchIndex, SearchFilter, SearchIndex,
    SearchQuery, SortDirection, SortSpec,
};

async fn local_search_example() {
    let idx = MemorySearchIndex.new();
    let mut fields = JsonMap.new();
    fields.insert("name".to_text(), json_string("verum-http".to_text()));
    fields.insert("stable".to_text(), json_bool(true));
    fields.insert("downloads".to_text(), json_int(1200));

    let docs: List<Document> = [Document { id: "pkg-1".to_text(), fields: json_object(fields) }];
    idx.upsert_documents(&docs).await.unwrap();

    let query = SearchQuery {
        q: "http".to_text(),
        filter: Maybe.Some(SearchFilter.Eq { field: "stable".to_text(), value: json_bool(true) }),
        sort: [SortSpec { field: "downloads".to_text(), direction: SortDirection.Desc }],
        facets: List.new(),
        limit: 10,
        offset: 0,
        fields: List.new(),
        highlight: ["name".to_text()],
    };
    let res = idx.search(&query).await.unwrap();
    assert_eq(res.estimated_total_hits, 1);
}
```

## Adaptor Meilisearch v1 (`core.search.meilisearch`) {#meilisearch-v1-adapter-core-search-meilisearch}

`core.search.meilisearch` mengimplementasikan `SearchIndex` di atas [Meilisearch v1 REST API](https://www.meilisearch.com/docs/reference/api/search/search-with-post) menggunakan `C: HttpClient` apa pun. Permintaan diautentikasi dengan `Authorization: Bearer <api_key>`, menetapkan `Accept: application/json`, dan membawa `User-Agent: verum-meilisearch/0.1`.

| Item | Tanda tangan | Deskripsi |
| --- | --- | --- |
| `MeiliConfig` | *(bidang privat; `@derive(Clone, Debug)`)* | Titik akhir `base_url`, `api_key`, `index_uid`, dan `timeout_ms: Int { >= 1 }`. |
| `meili_config` | `fn meili_config(base_url: Text, api_key: Text, index_uid: Text) -> MeiliConfig` | Membangun konfigurasi dengan `timeout_ms = 10_000` bawaan. |
| `MeiliClient<C>` | `<C: HttpClient>` (`@derive(Clone, Debug)`) | Adaptor `SearchIndex` konkret yang membungkus `MeiliConfig` dan `HttpClient`. |
| `meili_client` | `fn meili_client<C: HttpClient>(config: MeiliConfig, http: C) -> MeiliClient<C>` | Membangun `MeiliClient`. |
| `wait_for_task` | `async fn wait_for_task<C: HttpClient>(client: &MeiliClient<C>, task_uid: Int, timeout_s: Int) -> Result<(), SearchError>` | Melakukan polling `GET /tasks/{task_uid}` setiap detik hingga statusnya `"succeeded"`, mengembalikan `SearchError.Backend` pada `"failed"`, `"canceled"`, status tidak dikenal, atau batas waktu habis. |

### Perilaku wire dan validasi respons {#wire-behavior-and-response-validation}

- `search` mengirimkan `POST /indexes/{uid}/search`, mengodekan `limit` dan `offset` sebagai bilangan bulat JSON, entri `sort` sebagai `"field:asc"` / `"field:desc"`, `fields` sebagai `attributesToRetrieve`, dan `highlight` sebagai `attributesToHighlight`. Baik bidang `id` hit bertipe string maupun bilangan bulat diterima dan dipaparkan sebagai `Text` sambil mempertahankan JSON hit mentah di `SearchHit.document`. `_rankingScore` dipetakan ke `score` dan `_formatted` dipetakan ke `formatted`. Hitungan negatif (`estimatedTotalHits`/`totalHits`, `offset`, `processingTimeMs`, atau hitungan faset) serta hit yang tidak memiliki `id` string atau bilangan bulat mengembalikan `SearchError.Backend`.
- `upsert_documents` mengirimkan `POST /indexes/{uid}/documents` (daftar `docs` kosong berhasil secara lokal tanpa pemanggilan HTTP). Ketika `Document.fields` berupa `JsonValue.JsonObject`, adaptor menyisipkan `"id"` dari `Document.id`.
- `delete_document` mengirimkan `DELETE /indexes/{uid}/documents/{id}`; `delete_by_filter` mengirimkan `POST /indexes/{uid}/documents/delete`; `configure` mengirimkan `PATCH /indexes/{uid}/settings` untuk bidang pengaturan tidak kosong; `health` mengirimkan `GET /health`.

:::warning{title="Keterbatasan adaptor Meilisearch saat ini"}
- **UID tugas asinkron tidak dimunculkan oleh metode `SearchIndex`:** Meilisearch mengeksekusi mutasi pengindeksan secara asinkron dan mengembalikan `{ "taskUid": ... }`. `upsert_documents`, `delete_document`, `delete_by_filter`, dan `configure` saat ini membuang badan respons tersebut (`delete_by_filter` selalu mengembalikan `Result.Ok(0)`). Untuk memblokir hingga visibilitas pengindeksan menggunakan `wait_for_task`, peroleh `task_uid` secara terpisah melalui titik akhir `/tasks` Meilisearch.
- **`MeiliConfig.timeout_ms` belum terhubung ke transpor HTTP:** `MeiliClient` mendelegasikan permintaan ke `HttpClient` milik pemanggil tanpa melampirkan batas waktu per permintaan dari `MeiliConfig.timeout_ms`. Konfigurasikan batas waktu permintaan pada instans `HttpClient` yang Anda teruskan ke `meili_client`.
- **Hanya dokumen objek:** `upsert_documents` menyisipkan `Document.id` hanya ketika `Document.fields` berupa `JsonValue.JsonObject`; nilai non-objek diteruskan tanpa modifikasi dan akan ditolak oleh Meilisearch.
:::

## Mengimplementasikan adaptor backend baru {#implementing-a-new-backend-adapter}

Untuk menambahkan adaptor mesin pencari lain, implementasikan `SearchIndex` bagi tipe yang terikat pada satu indeks: terjemahkan `SearchFilter`, `SortSpec`, proyeksi bidang, dan paginasi menjadi permintaan backend; laporkan filter yang tidak didukung melalui `SearchError.InvalidQuery`; pertahankan status dan badan galat backend di `SearchError.Backend`; serta validasi muatan respons yang valid maupun yang salah bentuk.

## Status {#status}

| Berkas | Status | Catatan |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Ekspor ulang akar untuk `types` dan `MemorySearchIndex`. |
| `types.vr` | **partial** | [core-tests/search/types](https://github.com/verum-lang/verum/tree/main/core-tests/search/types) — definisi kueri, filter, hasil, konfigurasi, dan galat bertipe tercakup di bawah interpreter. |
| `memory.vr` | **partial** | [core-tests/search/memory](https://github.com/verum-lang/verum/tree/main/core-tests/search/memory) — adaptor `SearchIndex` dalam memori yang aman-utas tercakup di seluruh teks penuh, filter, pengurutan, faset, distinct, paginasi, proyeksi, penyorotan, dan penghapusan di bawah interpreter. |
| `meilisearch/client.vr` | **partial** | [core-tests/search/meilisearch/client](https://github.com/verum-lang/verum/tree/main/core-tests/search/meilisearch/client) — adaptor REST Meilisearch v1 yang tercakup di bawah interpreter melalui `HttpClient` tiruan luring (bawaan konfigurasi, `search`, `upsert_documents`, `delete_document`, `delete_by_filter`, `configure`, `health`, `wait_for_task`, dan pemetaan galat 404/500); integrasi server aktif dan paritas AOT native dilacak secara terpisah. |

## Lihat juga {#see-also}

- [`core.encoding`](/id/docs/stdlib/encoding) — `JsonValue`, `JsonMap`, `encode`, dan `decode`.
- [`core.net`](/id/docs/stdlib/net) — `HttpClient`, `Request`, `Response`, dan `Method`.
- [`core.storage`](/id/docs/stdlib/storage) — protokol penyimpanan objek yang mengikuti pola adaptor yang sama.
- [`core.cache`](/id/docs/stdlib/cache) — protokol cache yang mengikuti pola adaptor yang sama.
