---
sidebar_position: 27
title: storage
description: "Soyut nesne deposu alt sistemi — ObjectStore protokolü + somut bağdaştırıcılar (bugün S3 uyumlu; gelecekte GCS / Azure Blob / yerel dosya sistemi)."
status: regression-only
locale: "tr"
canonicalId: "stdlib/storage"
canonicalSha256: "df5a54e15d4a0047"
slug: "/tr/docs/stdlib/storage"
---

# `core.storage` — Soyut nesne depolama alt sistemi {#core-storage-abstract-object-storage-subsystem}

`core.storage`, arka uçtan bağımsız bir nesne deposu arayüzü
(S3 tarzı get / put / head / delete / list / presign) sağlar. Tüketiciler
`ObjectStore` protokolüne karşı programlama yapar ve oluşturma zamanında
somut bir bağdaştırıcı seçer.

`core.cache` ve `core.search` ile aynı bileşim disiplini geçerlidir:
protokol düzeyindeki konular (nesne üst verisi, hatalar, seçenekler)
`types.vr` içinde yer alır; bağdaştırıcılar ise motora özgü koda devreder
(herhangi bir S3 uyumlu arka uç için `core.storage.s3`: AWS S3, MinIO,
Cloudflare R2, Wasabi, Backblaze B2; gelecekte GCS, Azure Blob ve yerel
dosya sistemi bağdaştırıcıları).

## Düzen {#layout}

| Dosya | İçeriği |
|---|---|
| `mod.vr` | yeniden dışa aktarımlar |
| `types.vr` | `ObjectStore` protokolü + Üst Veri / Hata / Seçenekler modeli |
| `s3/` | S3 uyumlu bağdaştırıcı (AWS sigv4, MinIO, R2, Wasabi, B2) |

## Nesne üst verisi ve istek seçenekleri {#object-metadata-and-request-options}

`ObjectMetadata.new(key, content_length, content_type, etag, last_modified, user_metadata)`
çağrısı `Result<ObjectMetadata, StorageError>` döndürür. Arka uç, sıfır veya
daha büyük bir bayt sayısı ve bir `Rfc3339Time` değişiklik zamanı sağlar.
Çağrıcılar bunları `content_length()` ve `last_modified()` ile okur. Diğer
erişimciler `key()`, `content_type()`, `etag()` ve `user_metadata()` şeklindedir.
ETag değerini arka uç tarafından sağlanan opak bir değer olarak ele alın.

S3 listeleme işlemi boyutu ve değişiklik zamanını hizmetten okur. PUT, GET
ve HEAD şu anda değişiklik zamanı olarak istemci saatini raporlar. Aralık
belirtilmiş bir GET, yanıt gövdesinin bayt sayısını raporlar. Hizmet
Content-Length bilgisini atladığında HEAD sıfır raporlar.

`UserMetadata`, metin değerlerini ASCII büyük/küçük harfe duyarsız adlar
altında saklar. `insert("Owner", "first")` ve `insert("OWNER", "second")`
aynı girdiye karşılık gelir. Arama için `get(&name)` veya salt okunur
yineleme için `as_map()` kullanın. S3 bağdaştırıcısı yükleme sırasında
`x-amz-meta-` ön ekini ekler.

| İstek | Oluşturma ve kısıtlar |
|---|---|
| PUT | `put_options_default()`, `application/octet-stream` değerini seçer. Yalnızca oluşturma amaçlı yazmalar için `content_type`, `user_metadata`, `if_none_match` veya koşullu üzerine yazma için `if_match_etag` ayarlayın. |
| GET | `get_options_default()`, nesnenin tamamını ister. `with_range(start, end_inclusive)` yöntemi `0 <= start <= end_inclusive` aralığını kabul eder ve bir `Result` döndürür. Aralığı `byte_range()` ile okuyun ve bir ETag koşulu için `if_none_match` ayarlayın. |
| LIST | `ListOptions.new(max_keys)`, 1 ile 1000 arasındaki değerleri kabul eder. İsteğe bağlı alanlar `prefix`, `delimiter` ve `continuation_token` şeklindedir. `max_keys()`, sınırı geri okur. |
| Presign | `PresignOptions.new(method, expires_seconds)`, 1 ile 604800 saniye arasındaki değerleri kabul eder. Yöntemler `Get`, `Put`, `Head` ve `Delete` şeklindedir. `presign_options_get(seconds)`, GET için aynı denetlenmiş sonucu döndürür. Sorgu geçersiz kılmaları `extra_query` içine konur. |

`ListPage.objects` nesne üst verisini, `ListPage.common_prefixes` ise bir
sınırlayıcı (delimiter) ile seçilen grupları içerir. Opak `next_token`
değerini sonraki çağrıda geri geçirin. `None` listelemeyi sonlandırır.

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Ok(options)
}
```

## Depolama hataları {#storage-errors}

`StorageError.InvalidOptions`, geçersiz bir aralığın, sayfa boyutunun veya
süre sonunun neden reddedildiğini taşır. Bir bağdaştırıcıdan gelen negatif
nesne uzunluğu `StorageError.Backend` üretir. Diğer durumlar `NotFound`,
`AccessDenied`, `Network`, `InvalidKey`, `TooLarge { size, limit }`,
`Conflict` ve `ChecksumMismatch { expected, computed }` şeklindedir. S3,
koşullu bir PUT üzerindeki HTTP 409 ve 412 durumlarını `Conflict` olarak
eşler.

## ObjectStore protokolü {#objectstore-protocol}

```verum
public type ObjectStore is protocol {
    async fn put(&self, key: &Text, data: &List<Byte>, options: &PutOptions)
        -> Result<ObjectMetadata, StorageError>;
    async fn get(&self, key: &Text, options: &GetOptions)
        -> Result<(ObjectMetadata, List<Byte>), StorageError>;
    async fn head(&self, key: &Text)
        -> Result<ObjectMetadata, StorageError>;
    async fn delete(&self, key: &Text)
        -> Result<(), StorageError>;
    async fn list(&self, options: &ListOptions)
        -> Result<ListPage, StorageError>;
    fn presign(&self, key: &Text, options: &PresignOptions)
        -> Result<Text, StorageError>;
    async fn head_bucket(&self)
        -> Result<(), StorageError>;
};
```

`put`, bir `List<Byte>` değerini tek bir istekte arabelleğe alır. `delete`,
S3 üzerinde eşgüçlüdür (idempotent). `head_bucket`, kova düzeyinde bir
hazırlık isteği gönderir. `presign`, SHA-256 ve HMAC-SHA-256 kullanarak
yerel olarak süreli bir URL hesaplar.

`s3_config(endpoint, region, bucket, credentials)` ve
`s3_client(config, http)` ile bir S3 istemcisi oluşturun. Varsayılan
davranış kovayı ana bilgisayar adına koyar. Bir ağ geçidi için kovayı
yola koymak üzere `config.with_path_style(true)` kullanın. Nesne
anahtarları ham metindir. İstemci bunların UTF-8 baytlarını kodlar, eğik
çizgileri korur ve ortaya çıkan yol ile yetki kısmını hem URL hem de
imzası için kullanır. Anahtardaki gerçek bir yüzde işareti `%25` olarak
kodlanır. Aktarım ayarları sağlanan `HttpClient` nesnesine aittir.

Özel istekler için `core.storage.s3.signing.sign_request`, `SignedHeaders`
döndürür. Bunları incelemek için `as_map()`, eklemek için ise
`apply_to(&mut headers)` kullanın. Küçük harfli bir `host` başlığı ve
`YYYYMMDDTHHMMSSZ` biçiminde bir UTC zaman damgası sağlayın.
`AwsCredentials.new(id, secret)` kimlik bilgilerini oluşturur.
`with_session_token(token)`, imzalama girdilerine bir STS belirteci ekler.
Başlık ve sorgu imzaları yayımlanmış S3 örneklerine karşı doğrulanır.
[Başlık örneği](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)
ve [sorgu örneği](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-query-string-auth.html).

## Durum {#status}

| Dosya | Durum | Notlar |
|---|---|---|
| `types.vr` | **regression-only** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — denetlenmiş genel oluşturma, üst veri araması, sayfalama ve geçersiz girdiler. |
| `s3/signing.vr` | **unverified** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — başlık ve ön imzalı GET vektörleri, oturum imzalı ikili PUT ve geçersiz imzalama girdileri; envanter durumu `unverified`. |

## Yeni arka uçlar için bağdaştırıcı sözleşmesi {#adapter-contract-for-new-backends}

1. `mod.vr` dosyasıyla `core/storage/<backend>/` dizinini ekleyin.
2. `<Backend>Adapter` için `ObjectStore` protokolünü uygulayın.
3. Arka uca özgü hataları → `StorageError` varyantlarına eşleyin.
   Eşlenemeyen durumlar için `StorageError.Backend(msg)` kullanın — asla
   sessizce yutmayın.
4. Devamlılık tabanlı sayfalamayı `ListPage.next_token` üzerinden sunun;
   her `list()` çağrısı başına bir tam arka uç liste çağrısı yapın. ASLA
   tüm anahtar kümesini sunucu tarafında arabelleğe almayın.
5. Hem başarılı yanıtlar hem de hizmet hataları döndüren bir arka uç
   saplamasına (stub) karşı tüm protokol yüzeyini sınayan bir gerileme
   testini `core-tests/storage/<backend>/` altına ekleyin.
