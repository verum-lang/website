---
sidebar_position: 24
title: search
description: "Tiplenmiş arama sorguları oluşturun, sonuçları tüketin ve bir dizini Meilisearch HTTP bağdaştırıcısına bağlayın."
status: unverified
locale: "tr"
canonicalId: "stdlib/search"
canonicalSha256: "6b8bd9e7a66b3623"
slug: "/tr/docs/stdlib/search"
---

# `core.search` {#core-search}

Bir `SearchIndex`, tek bir dizini (index) temsil eder. Uygulama kodu bir `SearchQuery` sağlar ve `SearchResults` alır. Bir bağdaştırıcı (adapter), aynı protokolü bir arama hizmeti üzerinde uygular. Standart kütüphane, çağıran tarafından sağlanan bir `HttpClient` ile desteklenen bir Meilisearch bağdaştırıcısı sunar.

## Belge modeli {#document-model}

Bir `Document` iki genel alana sahiptir. `id: Text` alanı, ekleme/güncelleme (upsert) ve silme sırasında belgeyi tanımlar. `fields: JsonValue` alanı ise yükü (payload) tutar. Bir Meilisearch belgesi için bir JSON nesnesi kullanın.

## Sorgu modeli {#query-model}

Aşağıdaki işlevler bir sorgu oluşturur ve ilk sonucu okur. Uygulamalar ve bağdaştırıcılar sorguyu oluşturabilir, filtre yüklerini eşleştirebilir ve modül sınırları boyunca sonuçları okuyabilir.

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

Boş bir sorgu dizesi tüm belgelerle eşleşir. `search_query_match_all(limit, offset)`, boş filtre, sıralama ve projeksiyon ayarlarıyla bu sorguyu oluşturur. Sayfa boyutu dâhilî olarak 1 ile 1000 arasındadır. Başlangıç konumu (offset) negatif olmayan bir tam sayıdır. Bağdaştırıcı her ikisini de JSON tam sayısı olarak kodlar.

| Sorgu alanı | Kullanımı |
| --- | --- |
| `filter` | Alanları `Eq`, `Gt`, `Gte`, `Lt` veya `Lte` ile karşılaştırın. Üyelik için `In`, gruplar için `And` ve `Or`, olumsuzlama için `Not(Heap.new(filter))` kullanın. `RawFilter`, bir arka uç ifadesini olduğu gibi geçirir. |
| `sort` | Alan adları ve yönlerden oluşan sıralı liste. İlk girdi birincil sıralamadır. |
| `facets` | Eşleşen değer sayımlarının isteneceği öznitelikler. |
| `fields` | Alınacak öznitelikler. Meilisearch'ten kimliklendirilmiş eşleşmeler (hits) tüketirken açık bir projeksiyona `id` alanını dâhil edin. |
| `highlight` | Vurgulanacak öznitelikler. Arka uç sağladığında biçimlendirilmiş sonuç her eşleşmeye eşlik eder. |

## Eşleşme (Hit) + Sonuçlar (Results) {#hit-results}

`SearchHit.id` belgeyi tanımlar. `document` döndürülen JSON'u korur, `score` isteğe bağlı bir kayan nokta sıralama puanıdır ve `formatted` isteğe bağlı JSON'dur. Meilisearch, metin tanımlayıcılarının yanı sıra tam sayı belge tanımlayıcılarını da kabul eder. Bağdaştırıcısı her ikisini de tiplenmiş eşleşmede metin olarak sunar ve özgün JSON'u `document` içinde korur. [Meilisearch arama API'si](https://www.meilisearch.com/docs/reference/api/search/search-with-post)

`SearchResults`; eşleşmeleri, tahmini toplamı, sayfa başlangıcını (offset), milisaniye cinsinden işleme süresini ve faset (facet) dağılımlarını taşır. Her `FacetDistribution` bir özniteliği adlandırır ve değer/sayım çiftlerinden oluşan bir liste tutar. Geçersiz yanıt sayımları ve kullanılabilir bir tanımlayıcısı olmayan eşleşmeler `SearchError.Backend` üretir.

## IndexConfig {#indexconfig}

`index_config_default(primary_key)`, varsayılan sıralama kurallarıyla bir dizin yapılandırması oluşturur. Genel alanları birincil anahtarı, aranabilir, filtrelenebilir ve sıralanabilir öznitelikleri, durdurma sözcüklerini (stop words), eş anlamlıları (synonyms), isteğe bağlı ayrık özniteliği (distinct attribute) ve sıralama kurallarını belirtir. Eş anlamlılar, bir terim ve alternatifler listesinden oluşan çiftlerdir.

## SearchIndex protokolü {#searchindex-protocol}

| İşlem | Başarı durumunda sonuç |
| --- | --- |
| `search` | Tiplenmiş arama sayfası. |
| `upsert_documents` | Bir belge yığınının gönderimi. |
| `delete_document` | Belge kimliğine göre bir silme işleminin gönderimi. |
| `delete_by_filter` | Bir tam sayı. Meilisearch bağdaştırıcısı şu anda görev gönderiminde sıfır döndürür. Silme sayısı görev ayrıntılarında ayrıca kullanılabilir hâle gelir. |
| `configure` | Dizin için ayarların gönderimi. |
| `health` | Arka uç sağlık (health) isteğinin tamamlanması. |

Meilisearch dizin değişikliklerini asenkron olarak işler. Başarılı bir gönderim, aramada görünürlükten önce gerçekleşebilir. Bir görev UID'niz olduğunda, `wait_for_task` tamamlanana, başarısız olana, iptal edilene veya zaman aşımına uğrayana kadar yoklama (poll) yapar.

## Hata yüzeyi {#error-surface}

Her protokol işlemi `SearchError` içeren bir `Result` döndürür. Varyantlar; ağ ve arka uç hatalarını, geçersiz sorguları, eksik dizin veya belgeleri, şema çakışmalarını ve aşırı büyük yığınları birbirinden ayırır. `TooManyDocuments` gönderilen sayıyı ve sınırı gösterir.

## Yeni arka uçlar için bağdaştırıcı sözleşmesi {#adapter-contract-for-new-backends}

Bir dizine bağlı bir tür için `SearchIndex` protokolünü uygulayın. Sorgu filtrelerini, sıralamayı, projeksiyonu ve sayfalamayı arka uç isteğine çevirin. Desteklenmeyen filtreleri `SearchError.InvalidQuery` olarak bildirin ve arka uç hatalarını koruyun. Sonuç kod çözme işlemini hem geçerli yanıtlarla hem de bozuk verilerle sınayın.
