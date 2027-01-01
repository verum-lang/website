---
sidebar_position: 24
title: search
description: "Arka uçtan bağımsız tam metin ve fasetli arama protokolü (SearchIndex), türlü sorgu/filtre cebiri, iş parçacığı güvenli bellek içi MemorySearchIndex bağdaştırıcısı ve Meilisearch v1 REST bağdaştırıcısı."
status: partial
status_detail: "SearchIndex protokolü, türlü sorgu/filtre cebiri, iş parçacığı güvenli MemorySearchIndex ve çevrimdışı Meilisearch v1 REST bağdaştırıcısı gidiş-dönüşleri (taklit HttpClient, wait_for_task, hata eşleme) core-tests/search/{types, memory, meilisearch/client} genelinde kısmi yorumlayıcı kapsamına sahiptir; canlı Meilisearch sunucu entegrasyonu ve yerel AOT denkliği ayrıca izlenmektedir."
locale: "tr"
canonicalId: "stdlib/search"
canonicalSha256: "5dcd016130fee92b"
slug: "/tr/docs/stdlib/search"
---

# `core.search` — Tam metin ve fasetli arama {#core-search-full-text-and-faceted-search}

`core.search`, **Halka 5 (domain)** düzeyinde arka uçtan bağımsız bir arama
soyutlaması tanımlar. Uygulama kodu türlü `SearchQuery`, `SearchFilter` ve
`SearchResults` değerlerini kullanarak `SearchIndex` protokolüne karşı
programlanır ve oluşturma zamanında somut bir arka uç bağdaştırıcısı seçer —
ya ağsız ve iş parçacığı güvenli `MemorySearchIndex` (`core.search.memory`,
kökten yeniden dışa aktarılır) ya da çağıran tarafından sağlanan herhangi bir
`core.net.http.HttpClient` üzerinde `core.search.meilisearch` içindeki
`MeiliClient<C>`.

Protokol türlerini, kurucuları ve `MemorySearchIndex` bağdaştırıcısını kökten (`mount core.search.{SearchIndex, MemorySearchIndex, SearchQuery, SearchFilter, SortSpec, SortDirection, Document, IndexConfig, SearchError, search_query_match_all, index_config_default};`),
Meilisearch bağdaştırıcısını ise `core.search.meilisearch` içinden bağlayın.

## Bir arama API'si seçme {#choosing-a-search-api}

| Gereksinim | Kullanılacak | Modül |
| --- | --- | --- |
| Arka uçtan bağımsız sorgular, belge ekleme/güncelleme (upsert) işlemleri ve dizin ayarları | `SearchIndex` protokolü, `SearchQuery`, `Document`, `IndexConfig` | `core.search.types` (`core.search` üzerinden yeniden dışa aktarılır) |
| Birim testleri veya gömülü iş yükleri için ağsız, iş parçacığı güvenli, süreç içi tam metin ve fasetli arama | `MemorySearchIndex` | `core.search.memory` (`core.search` üzerinden yeniden dışa aktarılır) |
| Herhangi bir `core.net.http.HttpClient` üzerinde üretim Meilisearch v1 sunucusu | `MeiliClient<C>`, `meili_config`, `meili_client`, `wait_for_task` | `core.search.meilisearch` |
| Arka uca özgü bir kaçış kapağıyla birleştirilebilir mantıksal ve karşılaştırma yüklemleri | `SearchFilter` (`Eq`..`Lte`, `In`, `And`, `Or`, `Not`, `RawFilter`) | `core.search.types` |
| Tek bir dosyada ilişkisel tabloların yanında gömülü SQLite FTS5 tam metin dizinleri | [`core.database`](/tr/docs/stdlib/database) (`core.database.sqlite.native.fts5`) | `core.database.sqlite.native` |

## Hızlı başlangıç {#quick-start}

### Saf sorgu ve dizin ayarları oluşturucu (sunucu olmadan çalıştırılabilir) {#pure-query-builder}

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

### Bir `HttpClient` üzerinden `MeiliClient` bağlama {#connecting-meiliclient}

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

    // Configure filterable and sortable attributes before querying.
    let mut settings = index_config_default("id");
    settings.filterable_attributes = ["stable", "language"];
    settings.sortable_attributes = ["downloads"];
    index.configure(&settings).await?;

    // Upsert a document (fields must be a JSON object for Meilisearch).
    let mut fields = JsonMap.new();
    fields.insert("name", json_string("verum-http"));
    fields.insert("language", json_string("verum"));
    fields.insert("stable", json_bool(true));
    let docs: List<Document> = [Document { id: "pkg-1", fields: json_object(fields) }];
    index.upsert_documents(&docs).await?;

    // Run a filtered, sorted, faceted query.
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

## Modül düzeni {#module-layout}

| Modül | Dışa aktarımlar |
| --- | --- |
| `core.search` | `core.search.types` içindeki tüm türlerin ve yardımcı işlevlerin kök yeniden dışa aktarımları ile `MemorySearchIndex`. |
| `core.search.types` | `SearchIndex` protokolü, `Document`, `SearchFilter`, `SortDirection`, `SortSpec`, `SearchQuery`, `SearchHit`, `FacetDistribution`, `SearchResults`, `IndexConfig`, `SearchError`, `search_query_match_all`, `index_config_default`. |
| `core.search.memory` | `MemorySearchIndex` — iş parçacığı güvenli (`Mutex`, `Send`, `Sync`) süreç içi tam metin ve fasetli `SearchIndex` bağdaştırıcısı. |
| `core.search.meilisearch` | `MeiliConfig`, `MeiliClient`, `meili_config`, `meili_client`, `wait_for_task` öğelerini yeniden dışa aktarır. |
| `core.search.meilisearch.client` | `SearchIndex` protokolünün Meilisearch v1 HTTP gerçeklemesi. |

## Belge ve sorgu modeli {#document-and-query-model}

### `Document` {#document}

`Document`; `PartialEq`, `Clone` ve `Debug` türetir ve iki genel alan sunar:

| Alan | Tür | Rol |
| --- | --- | --- |
| `id` | `Text` | Ekleme/güncelleme (upsert) ve silme için kullanılan kararlı belge tanımlayıcısı. |
| `fields` | `JsonValue` | Dizinlenen belge yükü (tam metin, faset ve sıralama öznitelikleri). Meilisearch hedeflerken bir `JsonValue.JsonObject` sağlayın. |

### `SearchFilter` {#searchfilter}

`SearchFilter`; `Clone` ve `Debug` türetir ve açık bir arka uç kaçış kapısıyla
birlikte türlü bir filtre cebiri modeller:

| Varyant | Yük | Anlambilim |
| --- | --- | --- |
| `Eq` | `{ public field: Text, public value: JsonValue }` | `field = value` |
| `Gt` | `{ public field: Text, public value: JsonValue }` | `field > value` |
| `Gte` | `{ public field: Text, public value: JsonValue }` | `field >= value` |
| `Lt` | `{ public field: Text, public value: JsonValue }` | `field < value` |
| `Lte` | `{ public field: Text, public value: JsonValue }` | `field <= value` |
| `In` | `{ public field: Text, public values: List<JsonValue> }` | `field IN [values...]` |
| `And` | `(List<SearchFilter>)` | Tüm alt yüklemlerin tümel evetlemesi (VE) |
| `Or` | `(List<SearchFilter>)` | Tüm alt yüklemlerin tikel evetlemesi (VEYA) |
| `Not` | `(Heap<SearchFilter>)` | Sarmalanan yüklemin değillemesi |
| `RawFilter` | `(Text)` | Doğrudan geçirilen arka uca özgü filtre ifadesi (örneğin coğrafi veya vektör filtreleri) |

### `SortDirection` ve `SortSpec` {#sortdirection-and-sortspec}

- `SortDirection` (`Asc` veya `Desc`); `Eq`, `Clone` ve `Debug` türetir ve `reverse(&self) -> SortDirection` (`Asc.reverse() == Desc`, `Desc.reverse() == Asc`) sağlar.
- `SortSpec` (`{ public field: Text, public direction: SortDirection }`); `PartialEq`, `Eq`, `Clone` ve `Debug` uygular.

### `SearchQuery` {#searchquery}

`SearchQuery`; `Clone` ve `Debug` türetir. Arıtma (refinement) türleri sayfalama
sınırlarını statik olarak ve çalışma zamanı sınırlarında zorlar:

| Alan | Tür | Anlamı |
| --- | --- | --- |
| `q` | `Text` | Serbest metin arama dizgesi; boş dizge tüm belgelerle eşleşir. |
| `filter` | `Maybe<SearchFilter>` | Eşleşen belgeleri kısıtlayan isteğe bağlı filtre yüklemi. |
| `sort` | `List<SortSpec>` | Sıralı sıralama anahtarları; ilk girdi birincil sıralamadır. |
| `facets` | `List<Text>` | Faset değer sayımlarının hesaplanacağı öznitelikler. |
| `limit` | `Int { >= 1, <= 1000 }` | Bu sayfada döndürülecek azami isabet sayısı (`1..=1000` kapsayıcı). |
| `offset` | `Int { >= 0 }` | Negatif olmayan sayfalama kaydırması. |
| `fields` | `List<Text>` | Döndürülecek özniteliklerin izdüşümü (boş = tüm alanlar). Meilisearch ile açık izdüşümler kullanırken isabet kod çözmenin tanımlayıcıyı okuyabilmesi için `"id"` ekleyin. |
| `highlight` | `List<Text>` | Vurgulanacak öznitelikler; isabet başına `SearchHit.formatted` içinde döndürülür. |

Boş `q`, `filter: Maybe.None` ve boş `sort`, `facets`, `fields` ile `highlight`
listelerine sahip bir tümünü-eşle sayfası oluşturmak için
`search_query_match_all(limit: Int { >= 1, <= 1000 }, offset: Int { >= 0 }) -> SearchQuery`
kullanın.

## Sonuçlar ve dizin yapılandırması {#results-and-index-configuration}

### `SearchHit`, `FacetDistribution` ve `SearchResults` {#searchhit-facetdistribution-and-searchresults}

Üç sonuç türünün tamamı genel alanlarla `Clone` ve `Debug` türetir:

| Tür | Alanlar |
| --- | --- |
| `SearchHit` | `id: Text`, `document: JsonValue`, `score: Maybe<Float>`, `formatted: Maybe<JsonValue>` |
| `FacetDistribution` | `field: Text`, `values: List<(Text, Int)>` |
| `SearchResults` | `hits: List<SearchHit>`, `estimated_total_hits: Int { >= 0 }`, `offset: Int { >= 0 }`, `facets: List<FacetDistribution>`, `processing_ms: Int { >= 0 }` |

### `IndexConfig` {#indexconfig}

`IndexConfig`, sekiz genel alanla `Clone` ve `Debug` türetir:
`primary_key: Text`, `searchable_attributes: List<Text>`,
`filterable_attributes: List<Text>`, `sortable_attributes: List<Text>`,
`stop_words: List<Text>`, `synonyms: List<(Text, List<Text>)>`,
`distinct_attribute: Maybe<Text>` ve `ranking_rules: List<Text>`.

`index_config_default(primary_key: Text) -> IndexConfig`; boş öznitelik/etkisiz
sözcük/eş anlamlı listelerini, `distinct_attribute: Maybe.None` değerini ve
varsayılan `["words", "typo", "proximity", "attribute", "sort", "exactness"]`
sıralama kurallarını başlatır.

## `SearchIndex` protokolü {#searchindex-protocol}

Her somut arama bağdaştırıcısı şu altı `async` yöntemi uygular:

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

| Yöntem | Başarı sözleşmesi |
| --- | --- |
| `search` | Türlü sorguyu yürütür ve doğrulanmış bir `SearchResults` sayfası döndürür. |
| `upsert_documents` | Bir belge toplu işi gönderir; mevcut bir birincil anahtarla eşleşen belgeler değiştirilir. |
| `delete_document` | Birincil anahtar `id` ile tek bir belgenin silinmesini gönderir. |
| `delete_by_filter` | `filter` ile eşleşen belgeleri siler ve bir sayı döndürür (aşağıdaki Meilisearch asenkron notuna bakın). |
| `configure` | Dizin ayarlarını uygular; desteklenmeyen ayarlar bağdaştırıcı kurallarına göre yoksayılır. |
| `health` | Hafif bir gidiş-dönüş ile arka uç kullanılabilirliğini yoklar. |

## Hata sınıflandırması {#error-taxonomy}

`SearchError`; `Display`, `Debug`, `Clone`, `PartialEq` ve `Eq` uygular:

| Varyant | Yük | Anlamı |
| --- | --- | --- |
| `Network` | `(Text)` | Arama hizmetine ulaşırken aktarım veya HTTP istemcisi hatası. |
| `InvalidQuery` | `(Text)` | Hatalı biçimlendirilmiş veya arka uç tarafından desteklenmeyen sorgu ya da filtre. |
| `IndexNotFound` | `(Text)` | Hedef dizin mevcut değil (Meilisearch tarafından HTTP 404'ten eşlenir). |
| `DocumentNotFound` | `(Text)` | İstenen belge tanımlayıcısı mevcut değil. |
| `SchemaConflict` | `(Text)` | Dizin şeması veya birincil anahtar çakışması. |
| `TooManyDocuments` | `{ public count: Int, public limit: Int }` | Toplu ekleme/güncelleme arka uç belge sayısı üst sınırını aştı. |
| `Backend` | `(Text)` | 2xx olmayan arka uç yanıtı, hatalı biçimlendirilmiş JSON, negatif yanıt sayımları, eksik isabet kimliği veya görev başarısızlığı/zaman aşımı. |

## Bellek içi bağdaştırıcı (`core.search.memory`) {#in-memory-adapter-core-search-memory}

`MemorySearchIndex`; yerel tam metin araması, geliştirme ve `S: SearchIndex` üzerinde genel kodların deterministik çevrimdışı testleri için iş parçacığı güvenli (`Mutex`, `Send`, `Sync`), ağsız bir `SearchIndex` bağdaştırıcısı sağlar.

- **Sorgu motoru:** `stop_words` ve çift yönlü `synonyms` kurallarına uyarak `searchable_attributes` (veya boşsa tüm dizge alanları) genelinde büyük/küçük harfe duyarsız birleşik tam metin eşleştirme.
- **Türlü filtreler:** `Eq` (dizi üyeliği dahil), `Gt`, `Gte`, `Lt`, `Lte`, `In`, `And`, `Or` ve `Not` ifadelerini değerlendirir; arka uca özgü `RawFilter` ifadelerini `SearchError.InvalidQuery` ile reddeder.
- **Sıralama, tekilleştirme, fasetler ve izdüşüm:** kararlı çok anahtarlı `SortSpec` sıralaması (eksik değerler sona sıralanır, eşitlikler alaka puanı ve belge `id` değeriyle bozulur), `distinct_attribute` tekilleştirmesi, sayfalamadan önce hesaplanan tam `FacetDistribution` toplulaştırması, doğru `estimated_total_hits` değeriyle `offset`/`limit` dilimlemesi, alan izdüşümü (`query.fields`) ve `SearchHit.formatted` içinde `<em>...</em>` terim vurgulaması.
- **Yaşam döngüsü yardımcıları:** `MemorySearchIndex.new()` (`Default`), `MemorySearchIndex.with_config(config)`, `len(&self)`, `is_empty(&self)`, `clear(&self)`, `config(&self)` ve `Debug`. `delete_by_filter` kaldırılan belgelerin tam sayısını döndürür.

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

## Meilisearch v1 bağdaştırıcısı (`core.search.meilisearch`) {#meilisearch-v1-adapter-core-search-meilisearch}

`core.search.meilisearch`, herhangi bir `C: HttpClient` kullanarak
[Meilisearch v1 REST API](https://www.meilisearch.com/docs/reference/api/search/search-with-post)
üzerinde `SearchIndex` uygular. İstekler `Authorization: Bearer <api_key>`
ile kimlik doğrular, `Accept: application/json` ayarlar ve
`User-Agent: verum-meilisearch/0.1` taşır.

| Öğe | İmza | Açıklama |
| --- | --- | --- |
| `MeiliConfig` | *(gizli alanlar; `@derive(Clone, Debug)`)* | Uç nokta `base_url`, `api_key`, `index_uid` ve `timeout_ms: Int { >= 1 }`. |
| `meili_config` | `fn meili_config(base_url: Text, api_key: Text, index_uid: Text) -> MeiliConfig` | Varsayılan `timeout_ms = 10_000` ile bir yapılandırma oluşturur. |
| `MeiliClient<C>` | `<C: HttpClient>` (`@derive(Clone, Debug)`) | `MeiliConfig` ve bir `HttpClient` sarmalayan somut `SearchIndex` bağdaştırıcısı. |
| `meili_client` | `fn meili_client<C: HttpClient>(config: MeiliConfig, http: C) -> MeiliClient<C>` | Bir `MeiliClient` oluşturur. |
| `wait_for_task` | `async fn wait_for_task<C: HttpClient>(client: &MeiliClient<C>, task_uid: Int, timeout_s: Int) -> Result<(), SearchError>` | Durum `"succeeded"` olana kadar her saniye `GET /tasks/{task_uid}` yoklar; `"failed"`, `"canceled"`, bilinmeyen durum veya zaman aşımında `SearchError.Backend` döndürür. |

### İletim davranışı ve yanıt doğrulaması {#wire-behavior-and-response-validation}

- `search`, `POST /indexes/{uid}/search` gönderir; `limit` ve `offset`
  alanlarını JSON tamsayıları olarak, `sort` girdilerini `"field:asc"` /
  `"field:desc"` olarak, `fields` alanını `attributesToRetrieve` olarak ve
  `highlight` alanını `attributesToHighlight` olarak kodlar. Hem dizge hem
  de tamsayı isabet `id` alanları kabul edilir ve ham isabet JSON'ını
  `SearchHit.document` içinde korurken `Text` olarak sunulur. `_rankingScore`
  `score` alanına, `_formatted` ise `formatted` alanına eşlenir. Negatif
  sayımlar (`estimatedTotalHits`/`totalHits`, `offset`, `processingTimeMs`
  veya faset sayımları) ve dizge ya da tamsayı `id` içermeyen isabetler
  `SearchError.Backend` döndürür.
- `upsert_documents`, `POST /indexes/{uid}/documents` gönderir (boş bir
  `docs` listesi HTTP çağrısı olmadan yerel olarak başarılı olur).
  `Document.fields` bir `JsonValue.JsonObject` olduğunda bağdaştırıcı
  `Document.id` değerinden `"id"` ekler.
- `delete_document`, `DELETE /indexes/{uid}/documents/{id}` gönderir;
  `delete_by_filter`, `POST /indexes/{uid}/documents/delete` gönderir;
  `configure`, boş olmayan ayar alanları için `PATCH /indexes/{uid}/settings`
  gönderir; `health`, `GET /health` gönderir.

:::warning{title="Geçerli Meilisearch bağdaştırıcısı sınırlamaları"}
- **Asenkron görev UID'leri `SearchIndex` yöntemleri tarafından yüzeye çıkarılmaz:** Meilisearch dizinleme değiştirmelerini eşzamansız yürütür ve `{ "taskUid": ... }` döndürür. `upsert_documents`, `delete_document`, `delete_by_filter` ve `configure` şu anda bu yanıt gövdesini atar (`delete_by_filter` her zaman `Result.Ok(0)` döndürür). `wait_for_task` ile dizinleme görünürlüğünü beklemek için `task_uid` değerini Meilisearch'ün `/tasks` uç noktası üzerinden ayrıca edinin.
- **`MeiliConfig.timeout_ms`, HTTP aktarımına bağlanmamıştır:** `MeiliClient`, istekleri `MeiliConfig.timeout_ms` üzerinden istek başına zaman aşımı eklemeden çağıranın `HttpClient` örneğine devreder. İstek zaman aşımlarını `meili_client` işlevine geçirdiğiniz `HttpClient` örneğinde yapılandırın.
- **Yalnızca nesne belgeler:** `upsert_documents`, `Document.id` değerini yalnızca `Document.fields` bir `JsonValue.JsonObject` olduğunda ekler; nesne olmayan değerler değiştirilmeden geçirilir ve Meilisearch tarafından reddedilir.
:::

## Yeni bir arka uç bağdaştırıcısı gerçekleştirme {#implementing-a-new-backend-adapter}

Başka bir arama motoru bağdaştırıcısı eklemek için tek bir dizine bağlı bir
tür üzerinde `SearchIndex` uygulayın: `SearchFilter`, `SortSpec`, alan
izdüşümü ve sayfalamayı arka uç isteklerine çevirin; desteklenmeyen
filtreleri `SearchError.InvalidQuery` üzerinden bildirin; arka uç durumunu
ve hata gövdelerini `SearchError.Backend` içinde koruyun; hem geçerli hem
de hatalı biçimlendirilmiş yanıt yüklerini doğrulayın.

## Durum {#status}

| Dosya | Durum | Notlar |
| --- | --- | --- |
| `mod.vr` | **undocumented** | `types` ve `MemorySearchIndex` kök yeniden dışa aktarımları. |
| `types.vr` | **partial** | [core-tests/search/types](https://github.com/verum-lang/verum/tree/main/core-tests/search/types) — yorumlayıcı altında kapsanan türlü sorgu, filtre, sonuç, yapılandırma ve hata tanımları. |
| `memory.vr` | **partial** | [core-tests/search/memory](https://github.com/verum-lang/verum/tree/main/core-tests/search/memory) — tam metin, filtreler, sıralama, fasetler, distinct, sayfalama, izdüşüm, vurgulama ve silme genelinde yorumlayıcı altında kapsanan iş parçacığı güvenli bellek içi `SearchIndex` bağdaştırıcısı. |
| `meilisearch/client.vr` | **partial** | [core-tests/search/meilisearch/client](https://github.com/verum-lang/verum/tree/main/core-tests/search/meilisearch/client) — çevrimdışı bir taklit `HttpClient` üzerinden yorumlayıcı altında kapsanan Meilisearch v1 REST bağdaştırıcısı (yapılandırma varsayılanları, `search`, `upsert_documents`, `delete_document`, `delete_by_filter`, `configure`, `health`, `wait_for_task` ve 404/500 hata eşleme); canlı sunucu entegrasyonu ve yerel AOT denkliği ayrıca izlenmektedir. |

## Ayrıca bkz. {#see-also}

- [`core.encoding`](/tr/docs/stdlib/encoding) — `JsonValue`, `JsonMap`, `encode` ve `decode`.
- [`core.net`](/tr/docs/stdlib/net) — `HttpClient`, `Request`, `Response` ve `Method`.
- [`core.storage`](/tr/docs/stdlib/storage) — aynı bağdaştırıcı örüntüsünü izleyen nesne depolama protokolü.
- [`core.cache`](/tr/docs/stdlib/cache) — aynı bağdaştırıcı örüntüsünü izleyen önbellek protokolü.
