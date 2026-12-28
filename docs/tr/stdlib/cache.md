---
sidebar_position: 7
title: cache
description: "Arka uçtan bağımsız önbellek alt sistemi — CacheBackend protokolü, CacheValue ve CacheTtl modelleri, türlenmiş asenkron yardımcılar, bellek içi LRU/TTL bağdaştırıcısı MemoryCache ve core.redis üzerinde RedisCacheAdapter."
status: partial
status_detail: "core-tests/cache/types paketi CacheValue, CacheTtl ve CacheError'u kapsar; core-tests/cache/memory paketi ise yorumlayıcı üzerinde MemoryCache'i (sekiz CacheBackend ilkelinin tamamı, LRU tahliyesi, monotonik TTL süresi dolumu ve türlenmiş asenkron yardımcılar) çalıştırır; RedisCacheAdapter canlı ağ gidiş-dönüşleri harici bir Redis sunucusu gerektirir."
locale: "tr"
canonicalId: "stdlib/cache"
canonicalSha256: "a203147ff03fd49e"
slug: "/tr/docs/stdlib/cache"
---

# `core.cache` — Soyut önbellek alt sistemi {#core-cache-abstract-cache-subsystem}

`core.cache`, iki katman arasında temiz bir şekilde ayrılmış, arka uçtan bağımsız bir önbellekleme arayüzü tanımlar:

- **`core.cache` ve `core.cache.types`** **Katman 3 (runtime)** içinde yer alır — herhangi bir somut ağ deposuna bağımlılığı olmadan `CacheBackend` protokolünü, `CacheValue`, `CacheTtl`, `CacheError` türlerini ve genel asenkron yardımcıları sağlar.
- **`core.cache.adapters`** **Katman 5 (domain)** içinde yer alır — `CacheBackend` protokolünü somut depolama arka uçlarına bağlar: [`MemoryCache`](#in-memory-adapter-corecacheadaptersmemory) (iş parçacığı güvenli bellek içi LRU + monotonik TTL önbelleği, `core.cache` içinden de yeniden dışa aktarılır) ve [`core.redis`](/tr/docs/stdlib/redis) üzerinde `RedisCacheAdapter`.

Uygulama kodu `C: CacheBackend` karşısında programlanır ve başlangıçta somut bir bağdaştırıcı seçer. Bağdaştırıcılar asla tel çerçevelemeyi veya bağlantı havuzlamayı yeniden uygulamaz; doğrudan alttaki alt sisteme devrederler.

## Hızlı başlangıç {#quick-start}

### Saf değer ve TTL yardımcıları (sunucu olmadan çalıştırılabilir) {#pure-value-and-ttl-helpers}

```verum
mount core.cache.{CacheTtl, CacheValue, cache_value_kind, ttl_to_millis, ttl_to_seconds};

fn main() {
    let ttl = CacheTtl.Seconds(300);
    assert_eq(ttl_to_seconds(&ttl), Maybe.Some(300));
    assert_eq(ttl_to_millis(&ttl), Maybe.Some(300_000));

    let val = CacheValue.TextValue("active");
    let kind = cache_value_kind(&val);
    assert_eq(kind, "TextValue");
    print(f"kind={kind}, ttl_s=300\n");
}
```

### `CacheBackend` üzerinde genel cache-aside yardımcısı {#generic-cache-aside-helper-over-cachebackend}

```verum
mount core.cache.{
    CacheBackend, CacheError, CacheTtl, get_text, set_text,
};

async fn cached_profile<C: CacheBackend>(
    cache: &C,
    user_id: &Text,
) -> Result<Text, CacheError> {
    let key = f"profile:{user_id}";
    if let Maybe.Some(hit) = get_text(cache, &key).await? {
        return Result.Ok(hit);
    }

    // Birincil depolamadan hesapla veya çek, ardından 5 dakika önbelleğe al.
    let fresh = f"{{\"id\":\"{user_id}\"}}";
    set_text(cache, &key, fresh.clone(), &CacheTtl.Seconds(300)).await?;
    Result.Ok(fresh)
}
```

### `MemoryCache` ile bellek içi önbellek (sunucu olmadan çalıştırılabilir) {#in-memory-cache-quick-start}

```verum
mount core.cache.{
    CacheBackend, CacheTtl, CacheValue, MemoryCache,
    get_text, set_text,
};

async fn demo_memory_cache() {
    let cache = MemoryCache.with_capacity(256);
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await.unwrap();
    let state = get_text(&cache, &"session:42").await.unwrap();
    assert_eq(state, Maybe.Some("active"));

    let hits = cache.incr_by(&"session:42:hits", 1).await.unwrap();
    assert_eq(hits, 1);
    assert_eq(cache.len(), 2);
}
```

### `RedisCacheAdapter` bağlama ve `core.redis` katmanına inme {#connecting-rediscacheadapter-and-dropping-down-to-core-redis}

```verum
mount core.cache.{CacheBackend, CacheError, CacheTtl, get_text, set_text};
mount core.cache.adapters.redis.{RedisCacheAdapter, connect_url};
mount core.redis.commands as redis_cmd;

async fn session_flow() -> Result<(), CacheError> {
    let cache: RedisCacheAdapter = connect_url(&"redis://127.0.0.1:6379/0").await?;
    cache.ping().await?;

    // set_text UTF-8 baytları yazar; get_text hem TextValue hem de UTF-8 Bytes değerini çözer.
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await?;
    let state = get_text(&cache, &"session:42").await?;
    assert_eq(state, Maybe.Some("active"));

    // CacheBackend aracılığıyla atomik sayaç artışı.
    let hits = cache.incr_by(&"session:42:hits", 1).await?;
    assert_eq(hits, 1);

    // SADD gibi yalnızca Redis'e özgü komutlar için alttaki RedisClient'ı ödünç al.
    let members: List<List<Byte>> = ["tag:v1".as_bytes().to_list()];
    let _ = redis_cmd.sadd(cache.client(), &"session:42:tags", members.as_slice()).await;
    Result.Ok(())
}
```

## Önbellekleme örüntüsü seçimi {#choosing-a-caching-pattern}

| Gereksinim | API | Notlar |
|---|---|---|
| UTF-8 dizgelerini veya JSON yüklerini önbellekleme | `CacheTtl` ile `get_text` / `set_text` | Okumada hem `TextValue` hem de UTF-8 `Bytes` kabul eder |
| Ham ikili veri öbeklerini (blob) önbellekleme | `get_bytes` / `set_bytes` | UTF-8 doğrulama ek maliyetinden kaçınır |
| Atomik hız sınırı veya isabet sayaçları | `cache.incr_by(&key, delta)` | Güncellenmiş işaretli `Int` sayacını döndürür |
| Tek okumalı tüket-ve-çıkar | `get_and_delete` | Tek kullanımlık belirteçler veya nonce önbellekleri için yararlıdır |
| Arka uca özgü Redis komutları (`SADD`, akışlar, pub/sub) | `cache.client()` + `core.redis.commands` | Bağlantı yönetimini atlamadan alt katmana temiz biçimde iner |

## Modül düzeni {#module-layout}

| Modül | Katman | Dışa aktarımlar |
| --- | --- | --- |
| `core.cache` | 3 | `CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, `MemoryCache`, `get_text`, `get_bytes`, `set_text`, `set_bytes`, `get_and_delete`, `cache_value_kind`, `ttl_to_seconds`, `ttl_to_millis` kök yeniden dışa aktarımları. |
| `core.cache.types` | 3 | Protokol, değer/TTL/hata tanımları ve genel asenkron yardımcı işlevler. |
| `core.cache.adapters` | 5 | `MemoryCache`, `RedisCacheAdapter`, `from_client`, `connect_url` yeniden dışa aktarımları. |
| `core.cache.adapters.memory` | 5 | `MemoryCache` iş parçacığı güvenli bellek içi LRU + monotonik TTL `CacheBackend` uygulaması. |
| `core.cache.adapters.redis` | 5 | `core.redis.RedisClient` üzerinde `CacheBackend` uygulayan `RedisCacheAdapter`. |

## Değer ve TTL modeli {#value-and-ttl-model}

### `CacheValue` {#cachevalue}

`CacheValue`; `Eq`, `Clone` ve `Debug` türetir:

| Varyant | Yük | Tipik kullanım |
| --- | --- | --- |
| `Bytes` | `(List<Byte>)` | Ham ikili yük veya bayt yönelimli depolar tarafından döndürülen tel düzeyi baytları. |
| `TextValue` | `(Text)` | UTF-8 metin (örneğin serileştirilmiş JSON). |
| `Counter` | `(Int)` | Atomik `incr_by` ile eşleştirilmiş işaretli tamsayı sayacı. |
| `StringSet` | `(List<Text>)` | Etiketleme veya geçersiz kılma grubu üyeleri. |

`cache_value_kind(v: &CacheValue) -> Text` sırasıyla `"Bytes"`, `"TextValue"`, `"Counter"` veya `"StringSet"` döndürür.

### `CacheTtl` {#cachettl}

`CacheTtl`; `Eq` ve `Debug` türetir ve `Clone` uygular. İyileştirilmiş tamsayı yükleri pozitif olmayan son kullanma sürelerini reddeder:

| Varyant | Yük | Anlam |
| --- | --- | --- |
| `Persistent` | *(yok)* | Süresi dolmaz; üzerine yazılana veya çıkarılana kadar kalıcıdır. |
| `Seconds` | `(Int { >= 1 })` | En az 1 saniye sonra süresi dolar. |
| `Millis` | `(Int { >= 1 })` | En az 1 milisaniye sonra süresi dolar. |

| Yardımcı | İmza | Davranış |
| --- | --- | --- |
| `ttl_to_seconds` | `fn ttl_to_seconds(t: &CacheTtl) -> Maybe<Int>` | `Persistent` için `Maybe.None`; `Millis(ms)` değerini `(ms + 999) / 1000` ile yukarı yuvarlar. |
| `ttl_to_millis` | `fn ttl_to_millis(t: &CacheTtl) -> Maybe<Int>` | `Persistent` için `Maybe.None`; `Seconds(s)` değerini `1000` ile çarpar. |

## Hata taksonomisi {#error-taxonomy}

`CacheError`; `Display`, `Debug`, `Clone`, `PartialEq` ve `Eq` uygular (varyantlar ve yükler genelinde yapısal eşitlik):

| Varyant | Alanlar / Yük | Anlam |
| --- | --- | --- |
| `NotFound` | `(Text)` | Anahtar yok veya süresi dolmuş. |
| `Network` | `(Text)` | Arka uca ulaşılamıyor veya aktarım hatası. |
| `Encoding` | `(Text)` | Değer arka uç için kodlanamıyor veya önbellekteki baytlar geçerli UTF-8 değil. |
| `TypeMismatch` | `{ public expected: Text, public found: Text }` | Saklanan değer türü istenen türlenmiş yardımcı veya Redis anahtar türüyle eşleşmiyor. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | Değer arka uç boyut sınırını aştı. |
| `InvalidKey` | `(Text)` | Anahtar arka uç adlandırma kısıtlarını ihlal etti. |
| `Backend` | `(Text)` | Genel veya eşlenmemiş arka uç hatası (kimlik doğrulama hatası, bozuk yanıt, yönlendirme döngüsü). |

## `CacheBackend` protokolü {#cachebackend-protocol}

Her somut arka uç sekiz `async` ilkel uygular:

```verum
public type CacheBackend is protocol {
    async fn get(&self, key: &Text) -> Result<Maybe<CacheValue>, CacheError>;
    async fn set(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<(), CacheError>;
    async fn set_if_absent(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn delete(&self, key: &Text) -> Result<Int, CacheError>;
    async fn mget(&self, keys: &List<Text>) -> Result<List<Maybe<CacheValue>>, CacheError>;
    async fn incr_by(&self, key: &Text, delta: Int) -> Result<Int, CacheError>;
    async fn expire(&self, key: &Text, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn ping(&self) -> Result<(), CacheError>;
};
```

| İlkel | Başarı dönüşü | Anlambilim |
| --- | --- | --- |
| `get` | `Maybe<CacheValue>` | Anahtar yoksa veya süresi dolmuşsa `Maybe.None`. |
| `set` | `()` | Girdiyi `ttl` ile saklar veya üzerine yazar. |
| `set_if_absent` | `Bool` | Yalnızca anahtar yoksa saklar; ancak ve ancak yeni saklandıysa `true`. |
| `delete` | `Int` | Kaldırılan anahtar sayısı (`0` veya `1`). |
| `mget` | `List<Maybe<CacheValue>>` | Girdi sırasıyla istenen her anahtar için bir girdi. |
| `incr_by` | `Int` | Atomik olarak `delta` ekler (olmayan anahtarları `0` ile başlatır); yeni sayımı döndürür. |
| `expire` | `Bool` | TTL'yi günceller (`Persistent` son kullanma süresini kaldırır); anahtar yoksa `false`. |
| `ping` | `()` | Arka uç sağlık denetimi gidiş-dönüşü. |

## Türlenmiş asenkron yardımcı işlevler {#typed-async-helper-functions}

`core.cache`, `CacheBackend` üzerine kurulu beş genel bağımsız `async` işlev dışa aktarır:

| İşlev | İmza | Davranış |
| --- | --- | --- |
| `get_text` | `async fn get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>` | Hem `CacheValue.TextValue` hem de geçerli UTF-8 `CacheValue.Bytes` kabul eder (böylece `RedisCacheAdapter` üzerinden saklanan değerler doğrudan gidiş-dönüş çalışır). Geçersiz UTF-8'de `CacheError.Encoding` ve `Counter` veya `StringSet` üzerinde `CacheError.TypeMismatch` döndürür. |
| `get_bytes` | `async fn get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>` | `CacheValue.Bytes` yükünü veya diğer herhangi bir varyant için `CacheError.TypeMismatch` döndürür. |
| `set_text` | `async fn set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>` | `value` değerini `CacheValue.TextValue` içine sarar ve `c.set` işlevine devreder. |
| `set_bytes` | `async fn set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>` | `value` değerini `CacheValue.Bytes` içine sarar ve `c.set` işlevine devreder. |
| `get_and_delete` | `async fn get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` | Önce `c.get(key).await?` ve varsa ardından `c.delete(key).await?` çağırır (atomik bir sunucu tarafı `GETDEL` değil, iki işlemdir). |

## Bellek içi bağdaştırıcı (`core.cache.adapters.memory`) {#in-memory-adapter-corecacheadaptersmemory}

`MemoryCache` (doğrudan `core.cache` içinden de yeniden dışa aktarılır), monotonik saat (`Instant`) TTL süresi dolumu ve isteğe bağlı sınırlı kapasiteli LRU tahliyesi ile bir `Mutex` tarafından desteklenen, ağsız, iş parçacığı güvenli (`Send` + `Sync`) bir `CacheBackend` sağlar.

| Öğe | İmza | Davranış |
| --- | --- | --- |
| `MemoryCache.new` | `fn new() -> MemoryCache` | Sınırsız bir bellek içi önbellek oluşturur (`Default` buraya devreder). |
| `MemoryCache.with_capacity` | `fn with_capacity(max_entries: Int) -> MemoryCache` | Canlı girdileri `max_entries` ile sınırlar (`< 1` ise panikler); önce süresi dolmuş girdileri temizler, ardından en az yakın zamanda erişilen girdiyi tahliye eder. |
| `len` / `is_empty` | `fn len(&self) -> Int` / `fn is_empty(&self) -> Bool` | Süresi dolmuş girdileri geri kazanır ve geçerli canlı sayımı döndürür. |
| `capacity` | `fn capacity(&self) -> Maybe<Int>` | Sınırlıysa `Maybe.Some(cap)` veya sınırsızsa `Maybe.None` döndürür. |
| `purge_expired` | `fn purge_expired(&self) -> Int` | Süresi dolmuş tüm girdileri hemen kaldırır ve kaç tanesinin geri kazanıldığını döndürür. |
| `clear` | `fn clear(&self)` | Saklanan tüm girdileri kaldırır. |

`MemoryCache`, tam `CacheValue` varyantlarını (`Bytes`, `TextValue`, `Counter`, `StringSet`) korur. Canlı ve `Counter` olmayan bir girdi üzerinde `incr_by` çağırmak `CacheError.TypeMismatch { expected: "Counter", found }` döndürürken, süresi dolmuş bir anahtar üzerinde `set_if_absent` çağırmak onu yok olarak ele alır ve başarılı olur.

## Redis bağdaştırıcısı (`core.cache.adapters.redis`) {#redis-adapter-core-cache-adapters-redis}

| Öğe | İmza | Açıklama |
| --- | --- | --- |
| `RedisCacheAdapter` | `@derive(Debug)` *(özel `inner: RedisClient`)* | `core.redis.commands` üzerine devreden `CacheBackend` uygulaması. |
| `from_client` | `fn from_client(client: RedisClient) -> RedisCacheAdapter` | Zaten bağlı olan bir `RedisClient` nesnesini sarar. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>` | `core.redis.connect_url(url).await` üzerinden bağlanır ve `RedisCacheAdapter` içine sarar. |
| `RedisCacheAdapter.client` | `fn client(&self) -> &RedisClient` | `CacheBackend` dışındaki komutlar (kümeler, karma eşlemeler, sıralı kümeler, akışlar, pub/sub, Lua betikleri) için alttaki `RedisClient` nesnesini ödünç alır. |

### Redis değer doğruluğu ve uyarılar {#redis-value-fidelity-and-caveats}

- **Değer kodlama:** `set` ve `set_if_absent`; `Bytes`, `TextValue` (UTF-8) ve `Counter` (ondalık metin) değerlerini Redis dizge değerleri olarak saklar. `get` ve `mget` her zaman `CacheValue.Bytes` döndürür; UTF-8 dizgeleri şeffaf biçimde çözmek için `get_text` kullanın.
- **`StringSet` reddi:** `RedisCacheAdapter.set` veya `set_if_absent` çağrısına `CacheValue.StringSet` geçirmek `CacheError.Encoding` döndürür. Yerel Redis kümeleri için `core.redis.commands.sadd` / `smembers` ile `adapter.client()` kullanın.
- **`set_if_absent` üzerinde atomik olmayan TTL:** `RedisCacheAdapter.set_if_absent`, `ttl` sonlu olduğunda `SET ... NX` ardından `PEXPIRE` gönderir (tek bir atomik `SET ... NX PX` yerine iki Redis komutu). Komutlar arasında bağlantı kesilirse anahtar TTL olmadan kalabilir.
- **Hata eşleme:** `RedisError.NotFound`, `Network` ve `TypeMismatch { expected, found }` bire bir eşlenir; `Auth`, `InvalidReply`, `RedirectLoop` ve `Backend` ise `CacheError.Backend` türüne eşlenir.

### Dağıtık kiralama edinimi ve toplu aramalar {#distributed-lease-acquisition-and-batch-lookups}

`set_if_absent` ve `mget` herhangi bir `CacheBackend` karşısında basit kiralama edinimini ve toplu okumaları destekler:

```verum
mount core.cache.{
    CacheBackend, CacheError, CacheTtl, CacheValue,
};

async fn try_acquire_and_inspect<C: CacheBackend>(
    cache: &C,
    owner: &Text,
) -> Result<Bool, CacheError> {
    let lock_val = CacheValue.TextValue(owner.clone());
    let acquired = cache
        .set_if_absent(&"lock:billing-sweep", &lock_val, &CacheTtl.Millis(5000))
        .await?;

    if acquired {
        let keys: List<Text> = ["job:last_run", "job:cursor"];
        let _snapshots = cache.mget(&keys).await?;
    }
    Result.Ok(acquired)
}
```

## Eşzamanlılık ve bellek anlambilimi {#concurrency-and-memory-semantics}

- **Paylaşılan erişim:** `RedisCacheAdapter`, boşta duran TCP bağlantı havuzunu bir `RwLock` arkasında koruyan ve eşzamanlı uçuş hâlindeki istekleri bir `Semaphore` ile sınırlayan `RedisClient` üzerine devreder. Tüm `CacheBackend` yöntemleri `&self` alarak asenkron görevler arasında paylaşılan eşzamanlı kullanıma olanak tanır.
- **Ödünç alınan girdiler:** Anahtarlar (`&Text`), değerler (`&CacheValue`) ve son kullanma süreleri (`&CacheTtl`) CBGR denetimli referanslarla geçirilir; böylece başarısız çağrılar veya salt okunur aramalar gereksiz sahiplik aktarımlarından kaçınır.

## Durum {#status}

| Dosya | Durum | Notlar |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Yalnızca kök yeniden dışa aktarmalar. |
| `types.vr` | **regression-only** | [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) — `CacheValue`, `CacheTtl`, `CacheError` ve `Display` kapsamı. |
| `adapters/memory.vr` | **partial** | [core-tests/cache/memory](https://github.com/verum-lang/verum/tree/main/core-tests/cache/memory) — sekiz `CacheBackend` yönteminin tamamı, LRU tahliyesi, TTL süresi dolumu, türlenmiş asenkron yardımcılar, `Send`/`Sync` ve `CacheError: Clone` için yorumlayıcı kapsamı. |
| `adapters/redis.vr` | **undocumented** | `core.redis` üzerine devreden ince bağdaştırıcı. |

## Yeni arka uçlar için bağdaştırıcı sözleşmesi {#adapter-contract-for-new-backends}

1. `core/cache/adapters/<name>.vr` ekleyin ve `CacheBackend` uygulayın.
2. Aktarım mantığını bağdaştırıcının içinde çoğaltmak yerine tel protokolünü, havuzlamayı ve yeniden denemeleri alttaki depo modülüne devredin.
3. Depo hatalarını `TypeMismatch` alan adlarını kaybetmeden veya hataları yutmadan `CacheError` içine eşleyin.
4. Bir arka uç saplamasına (stub) karşı sekiz protokol yönteminin tamamını sınayan `core-tests/cache/<name>/` altında bir regresyon paketi ekleyin.

## Ayrıca bakınız {#see-also}

- [`core.redis`](/tr/docs/stdlib/redis) — tam Redis istemcisi, türlenmiş komutlar, akışlar, işlemler ve Lua betikleme.
- [`core.storage`](/tr/docs/stdlib/storage) — soyut nesne depolama protokolü.
- [`core.search`](/tr/docs/stdlib/search) — soyut arama dizini protokolü.
- [`core.async`](/tr/docs/stdlib/async) — `CacheBackend` tarafından kullanılan asenkron yürütme modeli.
