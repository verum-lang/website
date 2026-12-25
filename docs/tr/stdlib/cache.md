---
sidebar_position: 7
title: cache
description: "Soyut önbellek alt sistemi — CacheBackend protokolü, değer ve hata modelleri, tipli yardımcılar ve Redis bağdaştırıcısı."
status: regression-only
locale: "tr"
canonicalId: "stdlib/cache"
canonicalSha256: "6f8fbade8891458c"
slug: "/tr/docs/stdlib/cache"
---

# `core.cache` — Soyut önbellek alt sistemi {#core-cache-abstract-cache-subsystem}

`core.cache`, arka uçtan bağımsız bir önbellek arayüzü sağlar. Tüketiciler
`CacheBackend` protokolüne göre programlar ve oluşturma zamanında somut bir
bağdaştırıcı (şu anda `core.redis` üzerinde `RedisCacheAdapter`) seçer.

Bu, *neyi* önbelleğe aldığınızı (protokol yüzeyi) *nerede* yaşadığından
(arka uç uygulaması) ayırarak çağıran kodun belirli bir depodan bağımsız
kalmasını sağlar.

## Düzen {#layout}

| Dosya | İçerik |
|---|---|
| `mod.vr` | Herkese açık yeniden dışa aktarmalar (`CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, tipli yardımcılar) |
| `types.vr` | `CacheBackend` protokolü, değer/TTL/hata modelleri ve genel yardımcı işlevler |
| `adapters/mod.vr` | Bağdaştırıcı modülü şemsiyesi |
| `adapters/redis.vr` | `core.redis` üzerinde `RedisCacheAdapter` |

Bileşim disiplini: bağdaştırıcılar protokol düzeyindeki kaygıları yeniden
uygulamaz. Altta yatan çok amaçlı alt sisteme (örneğin Redis için
`core.redis`) devrederler ve yalnızca `CacheBackend` biçimli yüzeyi
sunarlar. Ek arka uçlar, çağıranlarda değişiklik gerektirmeden
`core/cache/adapters/<name>.vr` altına eklenir.

## Değer modeli {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // ham bayt yükü
    | TextValue(Text)                // UTF-8 dizesi (genellikle JSON)
    | Counter(Int)                   // monoton sayaç — atomik INCR/DECR
    | StringSet(List<Text>);         // dizeler kümesi (etiketleme / geçersiz kılma grupları)

@derive(Eq, Debug)
public type CacheTtl is
    | Persistent                     // süre sonu yok
    | Seconds(Int { >= 1 })          // N saniye sonra süresi dolar
    | Millis(Int { >= 1 });          // saniye altı duyarlılık

implement Clone for CacheTtl {
    fn clone(&self) -> Self { *self }
}
```

`core.cache` ayrıca üç değer/TTL inceleme yardımcısı dışa aktarır:

- `cache_value_kind(&CacheValue) -> Text` — `"Bytes"`, `"TextValue"`,
  `"Counter"` veya `"StringSet"` döndürür.
- `ttl_to_seconds(&CacheTtl) -> Maybe<Int>` — `Persistent` için `Maybe.None`
  döndürür, `Millis` değerini `(ms + 999) / 1000` ile tam saniyeye yukarı
  yuvarlar.
- `ttl_to_millis(&CacheTtl) -> Maybe<Int>` — `Persistent` için `Maybe.None`,
  aksi hâlde milisaniye cinsinden süre döndürür.

Arka uç sadakat notu: `RedisCacheAdapter` içinde `set`, `Bytes`, `TextValue`
(UTF-8) ve `Counter` (ondalık metin) değerlerini Redis dize değerlerine
kodlar; `get` / `mget` ise saklanan değerleri `CacheValue.Bytes` olarak
döndürür. `RedisCacheAdapter.set` veya `set_if_absent` işlevine
`CacheValue.StringSet` geçirmek `CacheError.Encoding` döndürür; Redis
kümeleri için doğrudan `core.redis.commands.sadd` kullanın.

## Hata modeli {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // anahtar yok veya süresi dolmuş
    | Network(Text)                                          // arka uç erişilebilirliği
    | Encoding(Text)                                         // serileştirme / seri çözme
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // değer arka uç sınırını aştı
    | InvalidKey(Text)                                       // anahtar arka uç kısıtlarını ihlal ediyor
    | Backend(Text);                                         // genel arka uca özgü hata
```

Bir arka uç, istenen ve saklanan türleri `CacheError.TypeMismatch`
varyantının herkese açık `expected` ve `found` alanlarında bildirir.
`RedisCacheAdapter`, `RedisError.TypeMismatch` hatasını her iki alanı da
koruyarak dönüştürür, `NotFound` ve `Network` hatalarını doğrudan eşler ve
`Auth`, `InvalidReply`, `RedirectLoop` ve `Backend` hatalarını
`CacheError.Backend` içinde sarmalar.

`Display` ve `Debug`, günlükleme için her varyantı biçimlendirir.

## CacheBackend protokolü {#cachebackend-protocol}

Her somut arka uç bu sekiz `async` ilkelini uygular:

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

| İlkel | Amaç |
|---|---|
| `get(&self, key)` | Anahtara göre değer getir; yoksa veya süresi dolmuşsa `Maybe.None` |
| `set(&self, key, value, ttl)` | Değeri TTL ile sakla; mevcut girdinin üzerine yazar |
| `set_if_absent(&self, key, value, ttl)` | Yalnızca anahtar yoksa sakla; saklandığında `true` döndürür |
| `delete(&self, key)` | Anahtarı sil; kaldırılan anahtar sayısını döndürür (`0` veya `1`) |
| `mget(&self, keys)` | Birden çok anahtar getir; istek sırasıyla anahtar başına bir girdi döndürür |
| `incr_by(&self, key, delta)` | Atomik sayaç artırımı; yoksa `0` değerinden oluşturur |
| `expire(&self, key, ttl)` | TTL'yi güncelle (`Persistent` süre sonunu kaldırır); anahtar yoksa `false` |
| `ping(&self)` | Sağlık denetimi gidiş-dönüşü |

Üst düzey işlemler `core.cache` içinde (protokol varsayılan yöntemleri
yerine) bağımsız genel `async` işlevler olarak sağlanır:

- `get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>`
- `get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>`
- `set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>`
- `set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>`
- `get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` (mevcut olduğunda `get` ve ardından `delete` gerçekleştirir)

`RedisCacheAdapter` (`core.cache.adapters.redis`) örneğini
`from_client(client: RedisClient)` veya
`connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>` ile
oluşturun. Sonlu bir TTL istendiğinde `RedisCacheAdapter.set_if_absent`
işlevinin tek bir `SET ... NX PX` yerine `set_nx` ve ardından `pexpire`
çağırdığını (iki Redis komutu) unutmayın.

## Durum {#status}

| Dosya | Durum | Notlar |
|---|---|---|
| `mod.vr` | **undocumented** | Yalnızca yeniden dışa aktarmalar |
| `types.vr` | **regression-only** | Protokol, değer/hata modeli ve yardımcılar — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **undocumented** | `core.redis` modülüne devreder |

## Yeni arka uçlar için bağdaştırıcı sözleşmesi {#adapter-contract-for-new-backends}

Yeni bir `XYZ` arka ucu eklemek için:

1. `core/cache/adapters/xyz.vr` dosyasını ekleyin.
2. `XyzAdapter` için `CacheBackend` protokolünü uygulayın.
3. Protokol düzeyindeki kaygılar — bağlantı havuzlama, yeniden denemeler,
   maskeleme — için `core.xyz` (çok amaçlı alt sistem) modülüne devredin.
4. Yalnızca `CacheBackend` biçimli yöntemleri dışa açın.
5. Tüm ilkel kümesini bir arka uç saplamasına (stub) karşı sınayan bir
   gerileme testini `core-tests/cache/xyz/` altına ekleyin.

`CacheBackend` protokolü sınırdır: çağıranlar seçilen bağdaştırıcıdan
bağımsız kalır ve her bağdaştırıcı `CacheBackend` çağrılarını altta yatan
istemcisine çevirmeye odaklanır.
