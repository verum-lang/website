---
sidebar_position: 27
title: storage
description: "Arka uçtan bağımsız nesne depolama alt sistemi — ObjectStore protokolü, üst veri ve istek seçenekleri, StorageError taksonomisi, iş parçacığı güvenli MemoryObjectStore bağdaştırıcısı ve S3 uyumlu SigV4 istemcisi."
status: partial
status_detail: "ObjectStore protokol türleri, MemoryObjectStore bellek içi bağdaştırıcısı, S3 istemcisi davranışı ve SigV4 imzalama vektörleri core-tests/storage/{types,memory,s3/client,s3/signing} genelinde yorumlayıcı altında kapsanır; canlı uzak S3 entegrasyonu ve yerel AOT denkliği izlenmeye devam etmektedir."
locale: "tr"
canonicalId: "stdlib/storage"
canonicalSha256: "d695cbe94ab9beff"
slug: "/tr/docs/stdlib/storage"
---

# `core.storage` — Nesne depolama {#core-storage-object-storage}

`core.storage`, **Ring 5 (domain)** katmanında tek seferlik `put`, `get`, `head`, `delete`, devamlılık sayfalamalı `list`, kova hazırlığı `head_bucket` ve yerel süreli `presign` işlemlerini kapsayan arka uçtan bağımsız bir nesne depolama arayüzü sağlar.

Uygulama kodu `ObjectStore` protokolüne karşı yazılır ve oluşturma zamanında somut bir bağdaştırıcı seçer — ağ gerektirmeyen, iş parçacığı güvenli `MemoryObjectStore` (`core.storage.memory`, kökten yeniden dışa aktarılır) ya da AWS S3, MinIO, Cloudflare R2, Wasabi, Backblaze B2 ve diğer S3 uyumlu ağ geçitleri için `core.storage.s3` içindeki `S3Client<C>`.

Protokol türlerini, seçenek kurucularını ve `MemoryObjectStore` türünü kökten (`mount core.storage.{ObjectStore, MemoryObjectStore, StorageError, ObjectMetadata, UserMetadata, PutOptions, GetOptions, ListOptions, ListPage, PresignOptions, PresignMethod, put_options_default, get_options_default, presign_options_get};`), S3 istemcisi ve imzalama ilkelerini ise `core.storage.s3` veya `core.storage.s3.signing` içinden bağlayın.

## Hızlı başlangıç {#quick-start}

### Saf nesne seçenekleri ve S3 yapılandırma oluşturucusu (kova olmadan çalıştırılabilir) {#pure-storage-options}

```verum
mount core.storage.{
    get_options_default, presign_options_get, put_options_default,
};
mount core.storage.s3.{AwsCredentials, s3_config};

fn main() {
    let mut put_opts = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    assert(get_options_default().with_range(0, 1023).is_ok());
    assert(get_options_default().with_range(100, 50).is_err());
    assert(presign_options_get(900).is_ok());

    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-key");
    let _cfg = s3_config("https://minio.local:9000", "us-east-1", "artifacts", creds)
        .with_path_style(true);
    assert_eq(put_opts.content_type, "text/plain");
    print(f"storage ok: ct={put_opts.content_type}, owner={put_opts.user_metadata.get(&\"Owner\").unwrap()}\n");
}
```

### `S3Client` ile yükleme, indirme ve ön imzalama {#s3-client-upload}

```verum
mount core.net.http.HttpClient;
mount core.storage.{
    GetOptions, ListOptions, ObjectStore, PutOptions, StorageError,
    get_options_default, presign_options_get, put_options_default,
};
mount core.storage.s3.{AwsCredentials, S3Client, s3_client, s3_config};

async fn upload_and_share<C: HttpClient>(http: C) -> Result<Text, StorageError> {
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-key");
    let cfg = s3_config("https://minio.local:9000", "us-east-1", "artifacts", creds)
        .with_path_style(true);
    let store: S3Client<C> = s3_client(cfg, http);

    // 1. Başlangıçta kova erişilebilirliğini ve kimlik bilgilerini doğrula.
    store.head_bucket().await?;

    // 2. Yalnızca oluşturma ön koşulu ve büyük/küçük harfe duyarsız kullanıcı üst verisiyle yükle.
    let mut put_opts: PutOptions = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    let payload: List<Byte> = "hello object store".as_bytes().to_list();
    let meta = store.put(&"releases/v1/notes.txt", &payload, &put_opts).await?;
    assert_eq(meta.content_length(), payload.len());

    // 3. Aralıklı indirme (dahil bayt ofsetleri).
    let get_opts: GetOptions = get_options_default().with_range(0, 4)?;
    let (_, slice) = store.get(&"releases/v1/notes.txt", &get_opts).await?;
    assert_eq(slice.len(), 5);

    // 4. Eşzamanlı yerel SigV4 ön imzalı GET URL'si (15 dakika geçerli).
    let presign_opts = presign_options_get(900)?;
    store.presign(&"releases/v1/notes.txt", &presign_opts)
}
```

### `list()` ile sayfalama {#paginating-list}

`Maybe.None` dönene kadar `page.next_token` değerini `ListOptions.continuation_token` içine geri besleyerek bir ön ek altındaki her sayfayı dolaşın:

```verum
mount core.storage.{ListOptions, ObjectStore, StorageError};

async fn count_prefix<S: ObjectStore>(store: &S, prefix: Text) -> Result<Int, StorageError> {
    let mut total = 0;
    let mut token: Maybe<Text> = Maybe.None;
    loop {
        let mut opts = ListOptions.new(1000)?;
        opts.prefix = Maybe.Some(prefix.clone());
        opts.continuation_token = token;
        let page = store.list(&opts).await?;
        total = total + page.objects.len();
        match page.next_token {
            Maybe.Some(next) => { token = Maybe.Some(next); }
            Maybe.None => break,
        }
    }
    Result.Ok(total)
}
```

## Nesne depolama API'si seçimi {#choosing-an-object-storage-api}

| Gereksinim | API | Notlar |
| --- | --- | --- |
| İkili nesneler (blob) ve ön ekler üzerinde arka uçtan bağımsız uygulama mantığı | `ObjectStore` protokolü (`put`, `get`, `head`, `delete`, `list`, `head_bucket`, `presign`) | İş kodunu somut herhangi bir bulut veya test bağdaştırıcısından ayırır |
| Ağ G/Ç'si olmadan hızlı ve belirlenimci birim ve bütünleştirme testleri | `MemoryObjectStore` (`core.storage`) | Tüm `ObjectStore` yüzeyini uygulayan iş parçacığı güvenli bellek içi bağdaştırıcı |
| AWS S3, MinIO, Cloudflare R2, Backblaze B2 veya Wasabi kovaları | `S3Client<C>` (`core.storage.s3.{s3_config, s3_client}`) | Saf Verum HTTP + SigV4 imzalama; yol biçimli (path-style) ve sanal ana bilgisayar (virtual-host) uç noktalarını destekler |
| Vekil sunucu kullanmadan tarayıcıdan veya istemciden doğrudan süre sınırlı yükleme/indirme | `store.presign(&key, &presign_options_get(ttl))` | Açık TTL sınırlarıyla eşzamanlı yerel SigV4 URL üretimi |
| Yerel POSIX/Windows dosyaları veya yapılandırılmış ilişkisel tablolar | [`core.io`](/tr/docs/stdlib/io) / [`core.database`](/tr/docs/stdlib/database) | Yerel diskler için dosya sistemi G/Ç'sini, işlemsel SQL verileri için Spindle'ı tercih edin |

## Modül düzeni {#module-layout}

| Modül | Dışa aktarımlar |
| --- | --- |
| `core.storage` | `ObjectStore`, `MemoryObjectStore`, `StorageError`, `ObjectMetadata`, `UserMetadata`, seçenekler, `ListPage` ve varsayılan kurucuların kök yeniden dışa aktarmaları. |
| `core.storage.types` | Protokol tanımı, üst veri taşıyıcıları, doğrulanmış seçenek oluşturucuları ve `StorageError`. |
| `core.storage.memory` | `MemoryObjectStore` — iş parçacığı güvenli (`Mutex`, `Send`, `Sync`), ağ gerektirmeyen `ObjectStore` bağdaştırıcısı. |
| `core.storage.s3` | `S3Config`, `S3Client`, `s3_config`, `s3_client`, `sign_request`, `sigv4_presign` ve `AwsCredentials` yeniden dışa aktarmaları. |
| `core.storage.s3.client` | `S3Config`, `S3Client<C: HttpClient>`, `s3_config`, `s3_client` ve `ObjectStore` uygulaması. |
| `core.storage.s3.signing` | `SignedHeaders`, `sign_request`, `presign` ve yeniden dışa aktarılan `AwsCredentials` (`core.security.aws_credentials` içinden). |

## `ObjectStore` protokolü {#objectstore-protocol}

```verum
public type ObjectStore is protocol {
    async fn put(
        &self,
        key:     &Text,
        data:    &List<Byte>,
        options: &PutOptions,
    ) -> Result<ObjectMetadata, StorageError>;

    async fn get(
        &self,
        key:     &Text,
        options: &GetOptions,
    ) -> Result<(ObjectMetadata, List<Byte>), StorageError>;

    async fn head(&self, key: &Text) -> Result<ObjectMetadata, StorageError>;

    async fn delete(&self, key: &Text) -> Result<(), StorageError>;

    async fn list(&self, options: &ListOptions) -> Result<ListPage, StorageError>;

    fn presign(
        &self,
        key:     &Text,
        options: &PresignOptions,
    ) -> Result<Text, StorageError>;

    async fn head_bucket(&self) -> Result<(), StorageError>;
};
```

:::note{title="presign eşzamanlıdır"}
Altı `ObjectStore` yöntemi ağ G/Ç gerçekleştirir ve `async fn` iken, `presign` **eşzamanlı** bir `fn` işlevidir: ağ gidiş-dönüşü yapmadan SHA-256 ve HMAC-SHA-256 kullanarak yerel olarak süreli imzalı bir URL hesaplar.
:::

- `put`, arabelleğe alınmış bir `List<Byte>` değerini tek bir istekte yükler.
- `delete` eşgüçlüdür (idempotent) ve anahtar mevcut olmasa bile başarılı olur.
- `head_bucket`, kova varlığını ve kimlik bilgilerini yoklar (başlangıç hazırlık denetimleri için uygundur).

## Üst veri ve istek seçenekleri {#metadata-and-request-options}

### `UserMetadata` ve `ObjectMetadata` {#usermetadata-and-objectmetadata}

`UserMetadata`, `Eq` ve `Debug` türetir (ayrıca elle `Clone`) ve üst veri anahtarlarını ASCII küçük harf aramasıyla normalleştirir: `insert("Owner", "a")` ardından `insert("OWNER", "b")` aynı girdiyi günceller.

| Tür / Yöntem | İmza | Açıklama |
| --- | --- | --- |
| `UserMetadata.new` | `fn new() -> UserMetadata` | Büyük/küçük harfe duyarsız boş bir üst veri eşlemi oluşturur. |
| `UserMetadata.insert` | `fn insert(&mut self, name: Text, value: Text)` | `value` değerini `name.to_ascii_lowercase()` altında saklar. |
| `UserMetadata.get` | `fn get(&self, name: &Text) -> Maybe<Text>` | Büyük/küçük harfe duyarsız arama. |
| `UserMetadata.as_map` | `fn as_map(&self) -> &Map<Text, Text>` | Normalleştirilmiş anahtar-değer eşlemini ödünç alır. |
| `ObjectMetadata.new` | `fn new(key: Text, content_length: Int, content_type: Text, etag: Text, last_modified: Maybe<Rfc3339Time>, user_metadata: UserMetadata) -> Result<ObjectMetadata, StorageError>` | `content_length >= 0` koşulunu doğrular (negatif değerleri `StorageError.Backend` ile reddeder). |
| `ObjectMetadata` erişimcileri | `key() -> &Text`, `content_length() -> Int`, `content_type() -> &Text`, `etag() -> &Text`, `last_modified() -> Maybe<Rfc3339Time>`, `user_metadata() -> &UserMetadata` | Saklanan üst veri alanlarını ödünç alır veya okur (`@derive(Eq, Clone, Debug)`). Hizmet yanıtı bir değişiklik zaman damgası taşımadığında (örneğin yalnızca yazmaya yönelik bir `put` işleminde) `last_modified()` `Maybe.None` döndürür. `etag` değerini opak bir arka uç belirteci olarak ele alın. |

### Seçenek türleri ve sayfalama {#option-types-and-pagination}

| Tür | Kurucu / Yöntemler | Alanlar ve kısıtlar |
| --- | --- | --- |
| `PutOptions` | `put_options_default()` | Genel `content_type` (varsayılan `"application/octet-stream"`), `user_metadata`, `if_none_match: Bool` (yalnızca oluşturma `If-None-Match: *`), `if_match_etag: Maybe<Text>` (iyimser eşzamanlılık üzerine yazma). |
| `GetOptions` | `get_options_default()`, `with_range(mut self, start: Int, end_inclusive: Int) -> Result<GetOptions, StorageError>`, `byte_range(&self) -> Maybe<(Int, Int)>` | Özel `range` (`0 <= start <= end_inclusive` gerektirir, aksi halde `InvalidOptions`); genel `if_none_match: Maybe<Text>`. |
| `ListOptions` | `ListOptions.new(max_keys: Int) -> Result<ListOptions, StorageError>`, `max_keys(&self) -> Int` | Genel `prefix: Maybe<Text>`, `delimiter: Maybe<Text>`, `continuation_token: Maybe<Text>`; özel `max_keys: Int { >= 1, <= 1000 }` (aralık dışı `InvalidOptions` döndürür). |
| `ListPage` | *(kayıt sabiti)* | Genel `objects: List<ObjectMetadata>`, `common_prefixes: List<Text>`, `next_token: Maybe<Text>` (listeleme tükendiğinde `Maybe.None`). |
| `PresignMethod` | `Get`, `Put`, `Head`, `Delete` | `@derive(Eq, Clone, Debug)`. |
| `PresignOptions` | `PresignOptions.new(method: PresignMethod, expires_seconds: Int) -> Result<PresignOptions, StorageError>`, `presign_options_get(expires_seconds: Int)`, `expires_seconds(&self) -> Int` | Genel `method: PresignMethod`, `extra_query: Map<Text, Text>`; özel `expires_seconds: Int { >= 1, <= 604800 }` (1 saniye ile 7 gün arası). |

Sayfalama `previous.next_token` değerini doğrudan bir sonraki `ListOptions` yapısına iletir:

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Result.Ok(options)
}
```

## Hata taksonomisi {#error-taxonomy}

`StorageError`; `Display`, `Debug`, `Clone`, `PartialEq` ve `Eq` uygular (varyantlar ve yükler arasında yapısal eşitlik):

| Varyant | Yük | Anlam |
| --- | --- | --- |
| `NotFound` | `(Text)` | Nesne veya kova mevcut değil (`get`, `head`, `head_bucket` üzerinde S3 HTTP 404). |
| `AccessDenied` | `(Text)` | Yetkilendirme veya kimlik bilgisi hatası (`put`, `head_bucket` üzerinde S3 HTTP 403). |
| `Network` | `(Text)` | Aktarım veya `HttpClient` hatası. |
| `InvalidKey` | `(Text)` | Anahtar arka uç adlandırma kısıtlarını ihlal ediyor. |
| `InvalidOptions` | `(Text)` | Geçersiz bayt aralığı, `max_keys`, `expires_seconds`, uç nokta URL'si veya kova adı. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | Yük arka uç tek-istek sınırını aşıyor. |
| `Conflict` | `(Text)` | Ön koşul başarısız oldu (koşullu `put` üzerinde S3 HTTP 409 veya 412). |
| `ChecksumMismatch` | `{ public expected: Text, public computed: Text }` | Bütünlük özeti uyuşmazlığı. |
| `Backend` | `(Text)` | Eşlenmemiş HTTP hatası, imzalama başarısızlığı, negatif uzunluk veya hatalı biçimlendirilmiş XML yanıtı. |

## Bellek içi bağdaştırıcı (`core.storage.memory`) {#in-memory-adapter-core-storage-memory}

`MemoryObjectStore`, tek süreçli depolama, yerel geliştirme ve genel `S: ObjectStore` kodunun deterministik çevrimdışı testleri için iş parçacığı güvenli (`Mutex`, `Send`, `Sync`), ağ gerektirmeyen bir `ObjectStore` bağdaştırıcısı sağlar.

- **Ön koşullar ve ETag'ler:** `put`, boş anahtarları `StorageError.InvalidKey` ile reddeder; `if_none_match` (yalnızca oluşturma) ve `if_match_etag` (iyimser eşzamanlılık) koşullarını `StorageError.Conflict` ile zorlar; deterministik SHA-256 onaltılık ETag'ler hesaplar; UTC `Rfc3339Time` `last_modified` zaman damgalarını kaydeder ve büyük/küçük harfe duyarsız `UserMetadata` değerlerini korur.
- **Aralıklar ve koşullu GET:** `get`, koşullu `if_none_match` (ETag eşleştiğinde `Conflict`) ve RFC 7233 dahil bayt aralıklarını (`with_range(start, end_inclusive)`) uygular; `ObjectMetadata.content_length()` içinde tam nesne uzunluğunu bildirir.
- **Sayfalama ve hiyerarşi:** `list`, anahtarları sözlükbilimsel (lexicographic) sırada döndürür, `prefix` destekler, `delimiter` altındaki hiyerarşi ön eklerini tekilleştirilmiş `common_prefixes` içine daraltır ve `max_keys` ile `continuation_token` / `next_token` kullanarak sayfalar.
- **Ön imzalama ve yaşam döngüsü:** `presign`, eşzamanlı olarak `memory://<bucket>/<key>?method=<METHOD>&expires=<sec>` (artı sıralı `extra_query` parametreleri) üretir. Kolaylık yöntemleri arasında `MemoryObjectStore.new()` (`Default`), `MemoryObjectStore.with_bucket(name)`, `bucket(&self)`, `len(&self)`, `is_empty(&self)`, `total_bytes(&self)`, `clear(&self)` ve `Debug` yer alır.

```verum
mount core.storage.{
    MemoryObjectStore, ObjectStore, get_options_default, put_options_default,
};

async fn local_storage_example() {
    let store = MemoryObjectStore.with_bucket("artifacts".to_text());
    let mut put_opts = put_options_default();
    put_opts.content_type = "text/plain".to_text();
    put_opts.if_none_match = true;

    let payload: List<Byte> = [0x68_u8, 0x65_u8, 0x6C_u8, 0x6C_u8, 0x6F_u8];
    let meta = store.put(&"v1/hello.txt".to_text(), &payload, &put_opts).await.unwrap();
    assert_eq(meta.content_length(), 5);

    let range = get_options_default().with_range(0, 1).unwrap();
    let (_, slice) = store.get(&"v1/hello.txt".to_text(), &range).await.unwrap();
    assert_eq(slice.len(), 2);
}
```

## S3 uyumlu bağdaştırıcı ve SigV4 (`core.storage.s3`) {#s3-compatible-adapter-and-sigv4-core-storage-s3}

### `S3Config`, `S3Client` ve `AwsCredentials` {#s3config-s3client-and-awscredentials}

| Öğe | İmza | Açıklama |
| --- | --- | --- |
| `AwsCredentials.new` | `fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials` | Uzun ömürlü IAM kimlik bilgileri (`Debug`, `"AwsCredentials([redacted])"` yazar). |
| `AwsCredentials.with_session_token` | `fn with_session_token(mut self, t: Text) -> AwsCredentials` | Bir STS / IRSA / IMDSv2 oturum belirteci (`x-amz-security-token`) ekler. |
| `AwsCredentials.access_key_id` | `fn access_key_id(&self) -> &Text` | Erişim anahtarı kimliğini ödünç alır. |
| `s3_config` | `fn s3_config(endpoint: Text, region: Text, bucket: Text, creds: AwsCredentials) -> S3Config` | Varsayılan olarak sanal barındırıcılı adresleme (`<bucket>.<authority>`) kullanan bir S3 yapılandırması oluşturur. |
| `S3Config.with_path_style` | `fn with_path_style(mut self, enabled: Bool) -> S3Config` | MinIO veya S3 ağ geçitleri için yol tarzı adreslemeyi (`<endpoint>/<bucket>/<key>`) etkinleştirir. |
| `s3_client` | `fn s3_client<C: HttpClient>(config: S3Config, http: C) -> S3Client<C>` | `http` ile desteklenen bir `ObjectStore` bağdaştırıcısı oluşturur. |

Nesne anahtarları ham metin olarak iletilir: `S3Client` UTF-8 baytlarını bir kez yüzde-kodlar (percent-encode), `/` ayırıcılarını korur, düz `%` karakterini `%25` olarak kodlar ve hem giden istek URL'sine hem de SigV4 imzasına birebir aynı yetki ve kurallı yolu uygular. Yükleme sırasında `UserMetadata` girdileri `x-amz-meta-` başlık önekiyle gönderilir; `get` ve `head` işlemlerinde `x-amz-meta-*` yanıt başlıkları soyularak `ObjectMetadata.user_metadata()` içine geri yüklenir.

Yanıt üst verileri yetkili hizmet değerlerini korur: `Last-Modified` başlıkları katı biçimde RFC 9110/7231 IMF-fixdate zaman damgaları olarak ayrıştırılır (geçersiz tarihleri `StorageError.Backend` ile reddeder ve yerel duvar saati zamanı uydurmadan, yalnızca yazmaya yönelik `put` yanıtları gibi bulunmadığı durumlarda `Maybe.None` üretir). `head`, eksik bir uzunluğun sıfır baytlık bir nesneden ayırt edilebilmesi için geçerli bir `Content-Length` başlığı gerektirir ve aralıklı `206 Partial Content` `get` yanıtları dilim uzunluğu yerine tam nesne uzunluğunu bildirmek için `Content-Range` başlığını ayrıştırır.

### Düşük düzeyli AWS Signature V4 imzalama (`core.storage.s3.signing`) {#low-level-aws-signature-v4-signing-core-storage-s3-signing}

`ObjectStore` dışındaki özel AWS REST istekleri için SigV4 yardımcılarını doğrudan çağırın (AWS [başlık kimlik doğrulama](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html) ve [sorgu kimlik doğrulama](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-query-string-auth.html) test vektörlerine karşı doğrulanmıştır):

| Öğe | İmza | Notlar |
| --- | --- | --- |
| `sign_request` | `fn sign_request(method: &Text, url_path: &Text, query_pairs: &List<(Text, Text)>, req_headers: &Map<Text, Text>, body: &List<Byte>, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text) -> Result<SignedHeaders, Text>` | `req_headers` içinde küçük harfli `"host"` girdisi ve UTC `YYYYMMDDTHHMMSSZ` zaman damgası gerektirir. `authorization`, `x-amz-date`, `x-amz-content-sha256` ve isteğe bağlı `x-amz-security-token` üretir. |
| `SignedHeaders.as_map` / `apply_to` | `fn as_map(&self) -> &Map<Text, Text>`, `fn apply_to(&self, target: &mut Map<Text, Text>)` | İmzalı başlıkları inceler veya giden başlık eşlemine birleştirir. |
| `presign` *(`core.storage.s3` içinde `sigv4_presign` olarak yeniden dışa aktarılır)* | `fn presign(method: &Text, url_path: &Text, base_query_pairs: &List<(Text, Text)>, host: &Text, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text, expires_seconds: Int) -> Result<List<(Text, Text)>, Text>` | `1..=604800` saniye geçerli SigV4 sorgu parametrelerini (`UNSIGNED-PAYLOAD`, imzalayan `host`) hesaplar. |

## Mevcut sınırlamalar {#current-limitations}

- **Tek seferlik `put`:** `S3Client.put`, tüm `List<Byte>` değerini tek bir HTTP `PUT` isteğinde arabelleğe alır; çok parçalı yükleme (multipart upload) uygulanmamıştır.

## Durum {#status}

| Dosya | Durum | Notlar |
| --- | --- | --- |
| `types.vr` | **partial** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — yorumlayıcı altında kapsanan `StorageError`, `PresignMethod`, `ObjectMetadata` ve seçenek doğrulaması. |
| `memory.vr` | **partial** | [core-tests/storage/memory](https://github.com/verum-lang/verum/tree/main/core-tests/storage/memory) — ön koşullar, SHA-256 ETag'ler, bayt aralıkları, ön ek/ayırıcı sayfalaması ve ön imzalama genelinde yorumlayıcı altında kapsanan iş parçacığı güvenli bellek içi `ObjectStore` bağdaştırıcısı. |
| `s3/signing.vr` | **partial** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — yorumlayıcı altında kapsanan SigV4 başlığı, ön imzalı GET, STS oturumu PUT ve geçersiz girdi vektörleri. |
| `s3/client.vr` | **partial** | [core-tests/storage/s3/client](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/client) — yorumlayıcı altında kapsanan S3 hedef adresleme, anahtar kodlama, istek imzalama ve `ObjectStore` bağdaştırıcı davranışı. |

## Yeni arka uçlar için bağdaştırıcı sözleşmesi {#adapter-contract-for-new-backends}

1. Bağdaştırıcıyı `mod.vr` ile birlikte `core/storage/<backend>/` altına yerleştirin ve `ObjectStore` protokolünü uygulayın.
2. Yerel hizmet hatalarını `StorageError` varyantlarına eşleyin; eşlenemeyen hataları yutmak yerine `StorageError.Backend(msg)` kullanın.
3. Devamlılık tabanlı sayfalamayı `ListPage.next_token` üzerinden koruyun (`list()` çağrısı başına bir arka uç liste çağrısı — hiçbir zaman tüm kovayı bellekte arabelleğe almayın).
4. Bir arka uç saplamasına (stub) karşı hem başarılı hem de hatalı yanıtları çalıştıran bir gerileme paketini `core-tests/storage/<backend>/` altına ekleyin.

## Ayrıca bkz. {#see-also}

- [`core.net`](/tr/docs/stdlib/net) — `HttpClient`, `Request`, `Response` ve URL yüzde-kodlama.
- [`core.security`](/tr/docs/stdlib/security) — `AwsCredentials` ve kriptografik ilkeller.
- [`core.time`](/tr/docs/stdlib/time) — `Rfc3339Time` ayrıştırma ve ISO 8601 temel biçimlendirme.
- [`core.cache`](/tr/docs/stdlib/cache) — aynı bağdaştırıcı disiplinini paylaşan önbellek protokolü.
- [`core.search`](/tr/docs/stdlib/search) — aynı bağdaştırıcı disiplinini paylaşan arama protokolü.
