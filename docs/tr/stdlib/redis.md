---
sidebar_position: 22
title: redis
description: "Çok amaçlı Redis alt sistemi — RESP3 istemcisi + komutlar + pub/sub + akışlar + işlemler + betik çalıştırma."
status: regression-only
locale: "tr"
canonicalId: "stdlib/redis"
canonicalSha256: "d35cd1e5e28c14c7"
slug: "/tr/docs/stdlib/redis"
---

# `core.redis` — Çok amaçlı Redis alt sistemi {#core-redis-multi-purpose-redis-subsystem}

Redis istemcisi, TCP üzerinden RESP2 ve RESP3 komutları gönderir. Standart
kütüphane; önbellekler, pub/sub, akışlar (streams), işlemler (transactions) ve
betik çalıştırma (scripting) için komut yardımcıları sunar.

## Mimari bileşim {#architectural-composition}

Protokol modülü komutları kodlar ve yanıtları çözer. İstemci, eşzamanlı
istekleri sınırlamak için bir semafor ve boşta bekleyen TCP bağlantılarından
oluşan bir havuz kullanır. Her komut veya ardışık düzen (pipeline), son
yanıtına kadar bir izni elinde tutar. Soket okuma, yazma veya kod çözme
hatası bağlantıyı sonlandırır ve izni serbest bırakır. Bir sonraki istek yeni
bir bağlantı açabilir.

Alt stdlib alt sistemleri **üzerine kuruludur**:

| Bağımlılık | Sağladığı özellik |
|---|---|
| `core.net.tcp` | Aktarım (Transport) |
| `core.async` | Eşzamanlılık |
| `core.sync.{rwlock, semaphore}` | Havuz temelleri |

Sıfır yeni alt düzey temel — her protokol kaygısı kanonik alt sisteme
devredilir.

## Dosya yerleşimi {#layout}

| Dosya | İçeriği |
|---|---|
| `protocol.vr` | RESP2 / RESP3 çerçeveleme (`RespValue`, `RespError`, `encode`, `decode`) |
| `client.vr` | `RedisClient`, `RedisConfig`, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline` |
| `commands.vr` | Yaygın komut kümesi üzerinde tiplenmiş sarmalayıcılar |
| `pubsub.vr` | `PubSubMessage`, `publish` + abone döngüleri |
| `transaction.vr` | `TxResult`, MULTI/EXEC betik çalıştırma |
| `stream.vr` | `StreamEntry`, `xadd` / `xrange` / `xread` / `xreadgroup` / `xack` / `xgroup_create` |
| `script.vr` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush` |

## RESP protokol modeli {#resp-protocol-model}

```verum
// RESP2 değil RESP3: on altı kol ve boşluk (nullity), yükün içinde
// bir `Maybe` olmak yerine kendi başına bir varyanttır.
public type RespValue is
    | SimpleString(Text)                  // "+OK"
    | Error_(Text)                        // "-ERR msg"  (sonda _)
    | Integer(Int)                        // ":42"
    | BulkString(List<Byte>)              // "$N\r\n..."
    | NullBulk                            // "$-1"
    | NullArray                           // "*-1"
    | Array(List<RespValue>)              // "*N\r\n..."
    | Boolean(Bool)                       // "#t" / "#f"
    | Double(Float)                       // ","
    | BigNumber(Text)                     // "("
    | BulkError { code: Text, message: Text }
    | VerbatimString { format: Text, content: Text }
    | MapValue(List<(RespValue, RespValue)>)
    | SetValue(List<RespValue>)
    | Push(List<RespValue>)               // bant dışı, pub/sub
    | Nil_;

public type RespError is
    | UnexpectedEof
    | InvalidPrefix(Byte)                 // hatalı baytı taşır
    | InvalidUtf8(Text)
    | InvalidInteger(Text)
    | InvalidBulkLength(Int)
    | InvalidArrayLength(Int)
    | TooDeep  { depth: Int, limit: Int }
    | TooLarge { size: Int, limit: Int };
```

`RespValue`, `PartialEq` protokolünü uygular. İki yanıt, varyantları eşleştiğinde ve yükleri eşit karşılaştırıldığında eşit kabul edilir. Diziler (arrays), kümeler (sets) ve eşlemler (maps) depolanan girdilerini sırayla karşılaştırır. NaN yüküne sahip bir `Double`, iç içe geçmiş yanıtlar dâhil olmak üzere kendisine eşit değil olarak karşılaştırılır.

İki ad sonunda bir alt çizgi taşır — `Error_` ve `Nil_` — çünkü
yalın biçimleri prelude ile çakışır.

Boşluk (nullity), yük içinde bir `Maybe` değil, bir varyanttır: `NullBulk` ve
`NullArray`, boş bir `BulkString` veya `Array`'den farklıdır; bu Redis'in
yaptığı ve `Maybe<List<Byte>>`'ın düzleştireceği bir ayrımdır.

Her ayrıştırma hatası ne gördüğünü adlandırır. `InvalidPrefix` baytı taşır,
`TooDeep` ve `TooLarge` hem değeri hem de sınırı taşır — böylece çağıran,
çerçeveyi yeniden okumadan hatayı bildirir. Genel bir `InvalidFrame` yakalayıcısı
ve `IntegerOverflow` yoktur.

Kod çözücü ikili (binary) güvenlidir: `BulkString`, `List<Byte>` tutar ve
UTF-8 olmayan yükleri bayt bayt korur. UTF-8 dönüştürme işlemi üst katman
komut sınırında gerçekleşir.

## RedisClient {#redisclient}

```verum
public type RedisConfig is {
    address:            Text,               // "host:port", tek alan
    username:           Maybe<Text>,
    password:           Maybe<Text>,
    db:                 Int { >= 0, <= 15 },
    pool_size:          Int { >= 1, <= 1024 },
    command_timeout_ms: Int { >= 1 },
    connect_timeout_ms: Int { >= 1 },
    tls:                Bool,
    cluster_mode:       Bool,
    max_redirects:      Int { >= 1, <= 32 },
    client_name:        Maybe<Text>,
};

public async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>;
public async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>;
public fn redis_config_default() -> RedisConfig;
```

`connect_timeout_ms`, çözümlenen uç noktalar genelinde tek bir bağlantı bütçesi
sağlar. `command_timeout_ms`, engelleyici (blocking) soketin okuma ve yazma
zaman aşımlarını ayrı ayrı ayarlar. Bir ardışık düzen (pipeline) birden fazla
okumaya yayılabilir.

TCP aktarımı için `redis://` kullanın. Bir `rediss://` URL'si veya `tls = true`
ayarı, istemci bir soket açmadan veya kimlik bilgilerini iletmeden önce bir ağ
hatası döndürür. İstemci, `HELLO 3` ile RESP3 anlaşması yapar. `HELLO` komutunun
bilinmeyen bir komut olduğunu bildiren bir sunucu, RESP2 kimlik doğrulamasını
tetikler. Kimlik doğrulama reddi çağıran tarafa döndürülür.

`cluster_mode` etkinken, `exec` bir sunucunun `MOVED` veya `ASK` yanıtını
`RedisError.Backend` olarak bildirir. İzleyip izlememeye çağıran karar verir.
Bir `RedisError.RedirectLoop` genel `hops` sayısını taşır. Bir
`RedisError.TypeMismatch` genel `expected` ve `found` tür adlarını taşır.
Varsayılan yapılandırma `127.0.0.1:6379` adresine bağlanır, 0 numaralı
veritabanını seçer ve 16 eşzamanlı komuta izin verir. Her iki zaman aşımı
ayarı da varsayılan olarak 5000 milisaniyedir.

## Komut yürütme yüzeyi {#command-execution-surface}

| İşlev | Amaç |
|---|---|
| `exec(client, args)` | Metin argümanları ve kodu çözülmüş bir `RespValue` yanıtı |
| `exec_bytes(client, args)` | `List<List<Byte>>` olarak ikili argümanlar ve kodu çözülmüş bir `RespValue` yanıtı |
| `exec_pipeline(client, batches)` | Tek bir havuzlanmış bağlantı üzerinde sıralı `List<RespValue>` yanıtları |

`commands.vr` içindeki tiplenmiş sarmalayıcılar önerilen giriş noktasıdır —
yaygın komut kümesi (`GET`, `SET`, `INCR`, `LPUSH`, `ZADD`, vb.) için argüman
biçimlendirmesini ve yanıt ayrıştırmasını kapsüllerler. Ham `exec` işlevine
yalnızca henüz sarmalanmamış bir komuta veya standart dışı bir yanıt şekline
ihtiyaç duyduğunuzda inin.

## Akışlar (olay kuyruğu) {#streams-event-queue}

```verum
public type StreamEntry is { id: Text, fields: List<(Text, List<Byte>)> };
```

| işlev | parametreler | dönüş değeri |
|---|---|---|
| `xadd` | `client, key, entry` | `Result<Text, RedisError>` |
| `xrange` | `client, key, start, end` | `Result<List<StreamEntry>, RedisError>` |
| `xread` | `client, keys, last_ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xreadgroup` | `client, group, consumer, keys, ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xack` | `client, key, group, ids` | `Result<Int, RedisError>` |
| `xgroup_create` | `client, key, group, start_id, mkstream` | `Result<(), RedisError>` |


Akış (stream) semantiği Redis 5+ ile eşleşir: akış başına anahtarlanmış yalnızca
eklemeli günlük (append-only log), tüketici grubu onayı (acknowledgement), ilk
grup oluşturmada isteğe bağlı `MKSTREAM`. Tiplenmiş `xread` / `xreadgroup`
işlevleri, bir yanıt gelene veya soket zaman aşımına uğrayana kadar alttaki
sokette bekler (block). Çağıranlar sonucu await eder.

## Pub/Sub {#pub-sub}

```verum
// Bir kayıt değil, bir toplam türü: akış, yüklerin yanında
// subscribe/unsubscribe onaylarını da taşır ve bir tüketici
// hangisini aldığına göre eşleştirme yapmalıdır.
public type PubSubMessage is
    | Message  { channel: Text, payload: List<Byte> }
    | PMessage { pattern: Text, channel: Text, payload: List<Byte> }
    | Subscribed    { channel: Text, total_subscriptions: Int }
    | Unsubscribed  { channel: Text, total_subscriptions: Int }
    | PSubscribed   { pattern: Text, total_subscriptions: Int }
    | PUnsubscribed { pattern: Text, total_subscriptions: Int };

public async fn publish(
    client:  &RedisClient,
    channel: &Text,
    payload: &[Byte],
) -> Result<Int, RedisError>;
```

Abonelik, `RedisClient` üzerinden ayrılmış bir bağlantı aracılığıyla tüketim
yapar (komut havuzundan ayrıdır — Redis pub/sub semantiği, UNSUBSCRIBE
yapılana kadar bağlantının abone modunda kalmasını gerektirir).

## İşlemler (Transactions) {#transactions}

`transaction.run_simple` aracılığıyla `MULTI` / `EXEC`, `core.redis`
modülünden **`transaction_run`** adıyla yeniden dışa aktarılır — bir
`mount core.redis.{...}` ifadesinin gördüğü takma ad budur. Bir `TxResult`
döndürür. İyimser eşzamanlılık (WATCH tabanlı CAS) için ham `exec` düzeyine
inin ve manuel olarak düzenleyin — tiplenmiş bir sarmalayıcı mevcut değildir.

## Betik çalıştırma (Lua) {#scripting-lua}

```verum
// Beşi de `async`'tir.
public async fn script_load(client, source) -> Result<Text, RedisError>;
public async fn eval(client, source, keys, args) -> Result<RespValue, RedisError>;
public async fn evalsha(client, sha1, keys, args) -> Result<RespValue, RedisError>;
public async fn script_exists(client, sha: &Text) -> Result<Bool, RedisError>;
public async fn script_flush(client) -> Result<(), RedisError>;
```

Standart SCRIPT LOAD / EVALSHA gidiş-dönüşü; betik SHA değeri `script_load`
tarafından döndürülür ve optimize edilmiş hızlı yol için `evalsha` tarafından
tüketilir.

## Durum {#status}

| Dosya | Durum |
|---|---|
| `protocol.vr` | **regression-only** — RESP2 + RESP3 çerçeveleme tamamlandı — [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) |
| `client.vr` | TCP aktarımı, havuzlanmış komutlar ve ardışık düzenler (pipelines) |
| `commands.vr` | **undocumented** — yaygın komutlar sarmalandı; uzun kuyruk belirlenecek — henüz uyumluluk paketi yok |
| `pubsub.vr` | **unverified** — publish + abone döngüleri — [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) |
| `transaction.vr` | **unverified** — MULTI/EXEC sarmalandı; WATCH tabanlı CAS belirlenecek — [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) |
| `stream.vr` | **unverified** — tam XADD/XREAD/XREADGROUP/XACK yüzeyi — [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) |
| `script.vr` | **undocumented** — tam SCRIPT LOAD/EVAL/EVALSHA yüzeyi — henüz uyumluluk paketi yok |

## `core.cache` ile tümleştirme {#integration-with-core-cache}

`core.cache.adapters.redis`, `core.redis`'in bir alt kümesini `CacheBackend`
protokolü aracılığıyla yeniden sunan soyut önbellek bağdaştırıcısıdır (adapter).
Diğer her bağdaştırıcıyla aynı bileşim disiplinine sahiptir — protokol
düzeyindeki kaygıları `core.redis`'e devreder, yukarıya yalnızca
`CacheBackend` biçimli yöntemler sunar.
