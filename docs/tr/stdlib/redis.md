---
sidebar_position: 22
title: redis
description: "Halka 5'te çok amaçlı Redis istemcisi — RESP2/RESP3 kodeği, akıcı RedisConfig oluşturuculu havuzlanmış TCP istemcisi, 46 türlü komut, Akışlar (Streams), Pub/Sub yayımlama, MULTI/EXEC işlemleri ve Lua betik çalıştırma."
status: partial
status_detail: "Tüm 16 RespValue varyantı genelinde RESP2/RESP3 iletim kodlama ve kod çözme işlemleri ile PubSubMessage, StreamEntry ve TxResult türleri core-tests/redis/{protocol,codec,pubsub,stream,transaction} genelinde yorumlayıcı altında kapsanır; canlı TCP sunucu entegrasyonu ve yerel AOT denkliği izlenmeye devam etmektedir."
locale: "tr"
canonicalId: "stdlib/redis"
canonicalSha256: "2fd21eed29dcb8e6"
slug: "/tr/docs/stdlib/redis"
---

# `core.redis` — Çok amaçlı Redis istemcisi {#core-redis-multi-purpose-redis-client}

`core.redis`, TCP (`core.net.tcp`) üzerinden RESP3 (otomatik RESP2 geri
dönüşüyle) konuşan **Halka 5 (domain)** düzeyinde çok amaçlı bir Redis
istemcisidir. Semaforla sınırlanmış bir bağlantı havuzunu; dizgeler,
anahtarlar/TTL'ler, listeler, özet eşlemler (hashes), kümeler, sıralı
kümeler, akışlar, pub/sub yayımlama, ardışık düzene sokulmuş `MULTI`/`EXEC`
işlemleri ve sunucu tarafı Lua betik çalıştırma için türlü sarmalayıcılarla
birleştirir.

## Bir Redis API'si seçme {#choosing-a-redis-api}

| Gereksinim | Kullanılacak | Modül |
| --- | --- | --- |
| TTL'ler ve sayaçlarla arka uçtan bağımsız anahtar/değer önbellekleme | [`core.cache`](/tr/docs/stdlib/cache) (`RedisCacheAdapter`) | `core.cache` |
| Havuzlanmış TCP kurulumu, `HELLO 3` / RESP2 geri dönüşü, ham `exec` / `exec_bytes` ve ardışık düzen (pipeline) yığınları | `RedisConfig`, `connect` / `connect_url`, `exec_pipeline` | `core.redis.client` |
| Türlü dizgeler, anahtarlar/TTL, listeler, özet eşlemler (hashes), kümeler, sıralı kümeler ve sunucu yönetimi (46 sarmalayıcı) | `get_text`, `set_ex`, `incr`, `hset`, `zadd`, `scan`, vb. | `core.redis.commands` |
| Yalnızca eklemeli olay günlükleri, tüketici grupları ve onaylar | `StreamEntry`, `xadd`, `xread`, `xreadgroup`, `xack`, `xgroup_create` | `core.redis.stream` |
| Atomik `MULTI`/`EXEC` blokları, Pub/Sub yayımlama veya sunucu tarafı Lua betikleri | `transaction_run`, `publish`, `script_load`, `eval`, `evalsha` | `core.redis.transaction` / `pubsub` / `script` |
| Canlı bir soket olmadan doğrudan RESP2/RESP3 kablo çerçevelemesi ve kod çözme | `RespValue`, `encode`, `encode_command`, `Cursor`, `decode` | `core.redis.protocol` |

## Hızlı başlangıç {#quick-start}

### Saf istemci yapılandırması ve RESP3 kodlayıcısı (sunucu olmadan çalıştırılabilir) {#pure-redis-config-and-resp3}

```verum
mount core.redis.{redis_config_default};
mount core.redis.protocol.{RespValue, encode};

fn main() {
    let cfg = redis_config_default()
        .with_address("127.0.0.1:6379")
        .with_db(2)
        .with_pool_size(16)
        .with_client_name("orders-worker");
    assert_eq(*cfg.address(), "127.0.0.1:6379");

    let wire = encode(&RespValue.SimpleString("PONG"));
    assert_eq(wire.len(), 7);
    print(f"redis ok: addr={cfg.address()}, pong={wire.len()}B\n");
}
```

### Canlı bir Redis sunucusu üzerinde eşzamansız sayaç ve ardışık düzen {#async-counter-and-pipeline}

```verum
mount core.redis.{
    RedisConfig, RedisError, connect, exec_pipeline, redis_config_default,
};
mount core.redis.commands as cmd;

async fn counter_and_pipeline() -> Result<Int, RedisError> {
    let cfg: RedisConfig = redis_config_default()
        .with_address("127.0.0.1:6379")
        .with_db(0)
        .with_pool_size(16)
        .with_client_name("orders-worker");

    let client = connect(cfg).await?;
    cmd.ping(&client).await?;

    cmd.set_ex(&client, &"session:1", "ready".as_bytes(), 60).await?;
    let val = cmd.get_text(&client, &"session:1").await?;
    assert_eq(val, Maybe.Some("ready"));

    // Send multiple commands in one round-trip on a pooled connection.
    let batch: List<List<Text>> = [
        ["INCRBY", "quota:1", "5"],
        ["TTL", "session:1"],
    ];
    let _replies = exec_pipeline(&client, &batch).await?;
    cmd.incr(&client, &"quota:1").await
}
```

## Modül düzeni {#module-layout}

| Modül | İçerik |
| --- | --- |
| `core.redis` | Kök yeniden dışa aktarımlar: `RedisClient`, `RedisConfig`, `RedisError`, `redis_config_default`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`, `RespValue`, `RespError`, `PubSubMessage`, `publish`, `TxResult`, `transaction_run`, `StreamEntry`, `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`, `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |
| `core.redis.protocol` | RESP2/RESP3 iletim kodeği: `RespValue`, `RespError`, `encode`, `encode_command`, `encode_command_text`, `Cursor`, `cursor_new`, `decode`. |
| `core.redis.client` | Havuzlanmış TCP istemcisi, `RedisConfig` + akıcı oluşturucular, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`. |
| `core.redis.commands` | Dizgeler, anahtarlar/TTL, listeler, özet eşlemler, kümeler, sıralı kümeler ve sunucu yönetimi genelinde 46 türlü `async` komut sarmalayıcısı. |
| `core.redis.stream` | `StreamEntry` (`id()` / `fields()` erişimcileriyle), `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`. |
| `core.redis.pubsub` | `PubSubMessage` ADT ve `publish`. |
| `core.redis.transaction` | `TxResult` ve `run_simple` (kökte `transaction_run` olarak yeniden dışa aktarılır). |
| `core.redis.script` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |

## İstemci yapılandırması ve bağlantı havuzu {#client-configuration-and-connection-pool}

`RedisConfig` tüm alanları gizli tutar ve `Clone` ile `Debug` türetir.
`redis_config_default()` (`127.0.0.1:6379` adresine bağlanır, veritabanı `0`,
`pool_size = 16`, `command_timeout_ms = 5_000`, `connect_timeout_ms = 5_000`,
`tls = false`, `cluster_mode = false`, `max_redirects = 6`) ile başlayın ve
akıcı `with_*` oluşturucularını zincirleyin:

| Oluşturucu / Yöntem | İmza | Notlar |
| --- | --- | --- |
| `redis_config_default` | `fn redis_config_default() -> RedisConfig` | Kurallı varsayılan tek düğüm yapılandırması. |
| `with_address` | `fn with_address(mut self, address: Text) -> RedisConfig` | `"host:port"` uç noktasını ayarlar. |
| `with_username` | `fn with_username(mut self, username: Text) -> RedisConfig` | İsteğe bağlı Redis 6+ ACL kullanıcı adı. |
| `with_password` | `fn with_password(mut self, password: Text) -> RedisConfig` | İsteğe bağlı `AUTH` parolası. |
| `with_db` | `fn with_db(mut self, db: Int { >= 0, <= 15 }) -> RedisConfig` | El sıkışmadan sonra `SELECT` ile seçilen mantıksal veritabanı. |
| `with_pool_size` | `fn with_pool_size(mut self, pool_size: Int { >= 1, <= 1024 }) -> RedisConfig` | En fazla eşzamanlı komut/ardışık düzen sayısı (semafor izinleri). |
| `with_command_timeout_ms` | `fn with_command_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Milisaniye cinsinden soket başına okuma ve yazma zaman aşımı. |
| `with_connect_timeout_ms` | `fn with_connect_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Milisaniye cinsinden TCP bağlantı zaman aşımı bütçesi. |
| `with_tls` | `fn with_tls(mut self, enabled: Bool) -> RedisConfig` | Şu anda soket açılmadan önce `RedisError.Network` ile reddedilir (TLS aktarımı henüz bağlanmamıştır). |
| `with_cluster_mode` | `fn with_cluster_mode(mut self, enabled: Bool) -> RedisConfig` | Çağıranın işlemesi için `MOVED` / `ASK` yanıtlarını `RedisError.Backend` olarak yüzeye çıkarır. |
| `with_client_name` | `fn with_client_name(mut self, name: Text) -> RedisConfig` | `HELLO 3 ... SETNAME` ile gönderilen istemci adı. |
| `address` | `fn address(&self) -> &Text` | Yapılandırılan `"host:port"` dizgesini ödünç alır. |

### Bağlanma ve alt düzey yürütüm {#connecting-and-low-level-execution}

| İşlev | İmza | Davranış |
| --- | --- | --- |
| `connect` | `async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>` | İlk TCP bağlantısını açar, `HELLO 3` anlaşması yapar (`HELLO` bilinmiyorsa RESP2 `AUTH` üzerine geri döner), sıfır olmayan `db` seçer ve LIFO havuzunu başlatır. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>` | `redis://[user[:pass]@]host:port[/db]` (`db` `0..=15` aralığında) URL'sini ayrıştırır. `rediss://` `tls = true` ayarlar ve bağlanmadan önce `RedisError.Network` ile başarısız olur. |
| `exec` | `async fn exec(client: &RedisClient, args: &[Text]) -> Result<RespValue, RedisError>` | Havuzlanmış bir bağlantı üzerinde tek bir metin argümanlı komut yürütür. |
| `exec_bytes` | `async fn exec_bytes(client: &RedisClient, args: &List<List<Byte>>) -> Result<RespValue, RedisError>` | İkili güvenli tek komut yürütümü. |
| `exec_pipeline` | `async fn exec_pipeline(client: &RedisClient, commands: &List<List<Text>>) -> Result<List<RespValue>, RedisError>` | Tek bir havuzlanmış bağlantı üzerinde tüm `commands` komutlarını yazar ve tüm yanıtları sırayla okur. |

Her `exec`, `exec_bytes` veya `exec_pipeline` çağrısı tam gidiş-dönüş
süresince bir semafor izni edinir; soket G/Ç veya kod çözme hatası
durumunda bağlantı havuza geri döndürülmek yerine atılır ve izni serbest
bırakılır.

### `RedisError` {#rediserror}

`RedisError`, `Display`, `Debug`, `Clone`, `PartialEq` ve `Eq` uygular: `NotFound(Text)`, `Network(Text)`,
`Auth(Text)`, `InvalidReply(Text)`, `TypeMismatch { public expected: Text, public found: Text }`,
`RedirectLoop { public hops: Int }` ve `Backend(Text)`.

## Türlü komutlar (`core.redis.commands`) {#typed-commands-core-redis-commands}

`core.redis.commands` içindeki 46 komut işlevinin tamamı ilk parametre olarak
`client: &RedisClient` alan ve `Result<T, RedisError>` döndüren `pub async fn`
işlevleridir. İkili güvenli değiştirmeler `&[Byte]`, `&[List<Byte>]` veya
(`mset` için) `&[(Text, List<Byte>)]` alır ve `exec_bytes` üzerinden yönlendirilir.

### Dizgeler (16 işlev) {#strings-16-functions}

| İşlev | Parametreler (`client` sonrasında) | Dönüş `T` |
| --- | --- | --- |
| `get` | `key: &Text` | `Maybe<List<Byte>>` |
| `get_text` | `key: &Text` | `Maybe<Text>` |
| `set` | `key: &Text, value: &[Byte]` | `()` |
| `set_ex` | `key: &Text, value: &[Byte], ttl_seconds: Int` | `()` |
| `set_px` | `key: &Text, value: &[Byte], ttl_ms: Int` | `()` |
| `set_nx` | `key: &Text, value: &[Byte]` | `Bool` |
| `del` | `keys: &[Text]` | `Int` |
| `exists` | `keys: &[Text]` | `Int` |
| `incr` | `key: &Text` | `Int` |
| `incr_by` | `key: &Text, delta: Int` | `Int` |
| `decr` | `key: &Text` | `Int` |
| `append` | `key: &Text, value: &[Byte]` | `Int` |
| `strlen` | `key: &Text` | `Int` |
| `mget` | `keys: &[Text]` | `List<Maybe<List<Byte>>>` |
| `mset` | `pairs: &[(Text, List<Byte>)]` | `()` |
| `getdel` | `key: &Text` | `Maybe<List<Byte>>` |

### Anahtarlar ve TTL (9 işlev) {#keys-and-ttl-9-functions}

| İşlev | Parametreler (`client` sonrasında) | Dönüş `T` |
| --- | --- | --- |
| `expire` | `key: &Text, seconds: Int` | `Bool` |
| `pexpire` | `key: &Text, millis: Int` | `Bool` |
| `persist` | `key: &Text` | `Bool` |
| `ttl` | `key: &Text` | `Int` |
| `pttl` | `key: &Text` | `Int` |
| `type_of` | `key: &Text` | `Text` |
| `rename` | `src: &Text, dst: &Text` | `()` |
| `unlink` | `keys: &[Text]` | `Int` |
| `scan` | `cursor: Int, match_pattern: Maybe<&Text>, count: Maybe<Int>` | `(Int, List<Text>)` |

### Listeler (6 işlev) {#lists-6-functions}

| İşlev | Parametreler (`client` sonrasında) | Dönüş `T` |
| --- | --- | --- |
| `lpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `rpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `lpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `rpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `lrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `llen` | `key: &Text` | `Int` |

### Özet eşlemler (5 işlev) {#hashes-5-functions}

| İşlev | Parametreler (`client` sonrasında) | Dönüş `T` |
| --- | --- | --- |
| `hset` | `key: &Text, field: &Text, value: &[Byte]` | `Int` |
| `hget` | `key: &Text, field: &Text` | `Maybe<List<Byte>>` |
| `hdel` | `key: &Text, fields: &[Text]` | `Int` |
| `hgetall` | `key: &Text` | `Map<Text, List<Byte>>` |
| `hincr_by` | `key: &Text, field: &Text, delta: Int` | `Int` |

### Kümeler (4 işlev) {#sets-4-functions}

| İşlev | Parametreler (`client` sonrasında) | Dönüş `T` |
| --- | --- | --- |
| `sadd` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `srem` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `smembers` | `key: &Text` | `List<List<Byte>>` |
| `sismember` | `key: &Text, member: &[Byte]` | `Bool` |

### Sıralı kümeler (3 işlev) {#sorted-sets-3-functions}

| İşlev | Parametreler (`client` sonrasında) | Dönüş `T` |
| --- | --- | --- |
| `zadd` | `key: &Text, member: &[Byte], score: Float` | `Int` |
| `zrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `zscore` | `key: &Text, member: &[Byte]` | `Maybe<Float>` |

### Sunucu ve yönetim (3 işlev) {#server-and-admin-3-functions}

| İşlev | Parametreler (`client` sonrasında) | Dönüş `T` |
| --- | --- | --- |
| `ping` | *(yok)* | `()` |
| `flushdb` | *(yok)* | `()` |
| `dbsize` | *(yok)* | `Int` |

## Redis Akışları (`core.redis.stream`) {#redis-streams-core-redis-stream}

`StreamEntry`; `Eq`, `Clone` ve `Debug` türetir, `public` `id: Text` ve
`fields: List<(Text, List<Byte>)>` alanlarını bildirir ve ayrıca salt okunur erişimciler sunar:

- `entry.id(&self) -> &Text` — sunucu tarafından atanan akış kimliği (örneğin `"1700000000000-0"`).
- `entry.fields(&self) -> &List<(Text, List<Byte>)>` — ekleme sırasıyla alan/değer çiftleri.

| İşlev | Tam imza | Açıklama |
| --- | --- | --- |
| `xadd` | `async fn xadd(client: &RedisClient, stream: &Text, id: &Text, fields: &[(Text, List<Byte>)]) -> Result<Text, RedisError>` | Bir girdi ekler; sunucu tarafından atanan kimlikler için `id = &"*"` geçirin. |
| `xrange` | `async fn xrange(client: &RedisClient, stream: &Text, start: &Text, end: &Text, count: Maybe<Int>) -> Result<List<StreamEntry>, RedisError>` | `start` ile `end` arasındaki (örneğin `"-"` ile `"+"`) tarihsel girdileri okur. |
| `xread` | `async fn xread(client: &RedisClient, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Bir veya daha fazla `(stream_name, last_id)` çiftini okur; zaman aşımı/nil yanıtta boş liste döndürür. |
| `xgroup_create` | `async fn xgroup_create(client: &RedisClient, stream: &Text, group: &Text, start_id: &Text, mkstream: Bool) -> Result<(), RedisError>` | Bir tüketici grubu oluşturur, isteğe bağlı olarak akışı da oluşturur (`MKSTREAM`). |
| `xreadgroup` | `async fn xreadgroup(client: &RedisClient, group: &Text, consumer: &Text, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | `group` içinde `consumer` olarak `(stream_name, id_or_">")` girdilerini tüketir. |
| `xack` | `async fn xack(client: &RedisClient, stream: &Text, group: &Text, ids: &[Text]) -> Result<Int, RedisError>` | İşlenmiş girdi kimliklerini onaylar; onaylanan sayıyı döndürür. |

### Akışlar tüketici grubu örneği {#streams-consumer-group-example}

```verum
mount core.redis.{
    RedisClient, RedisError, xack, xadd, xgroup_create, xreadgroup,
};

async fn process_one_event(client: &RedisClient) -> Result<(), RedisError> {
    xgroup_create(client, &"events", &"workers", &"0", true).await?;

    let fields: List<(Text, List<Byte>)> = [
        ("kind", "order.created".as_bytes().to_list()),
        ("order_id", "42".as_bytes().to_list()),
    ];
    let _msg_id = xadd(client, &"events", &"*", fields.as_slice()).await?;

    let streams: List<(Text, Text)> = [("events", ">")];
    let batches = xreadgroup(
        client, &"workers", &"worker-1", streams.as_slice(),
        Maybe.Some(10), Maybe.Some(1000),
    ).await?;

    let mut ack_ids: List<Text> = List.new();
    for (_stream, entries) in batches.iter() {
        for entry in entries.iter() {
            assert(!entry.fields().is_empty());
            ack_ids.push(entry.id().clone());
        }
    }
    let _ = xack(client, &"events", &"workers", ack_ids.as_slice()).await?;
    Result.Ok(())
}
```

## Pub/Sub (`core.redis.pubsub`) {#pub-sub-core-redis-pubsub}

`core.redis.pubsub`, `PubSubMessage` toplam türünü ve `publish` işlevini tanımlar:

```verum
@derive(Eq, Clone, Debug)
public type PubSubMessage is
    | Message { public channel: Text, public payload: List<Byte> }
    | PMessage { public pattern: Text, public channel: Text, public payload: List<Byte> }
    | Subscribed { public channel: Text, public total_subscriptions: Int }
    | Unsubscribed { public channel: Text, public total_subscriptions: Int }
    | PSubscribed { public pattern: Text, public total_subscriptions: Int }
    | PUnsubscribed { public pattern: Text, public total_subscriptions: Int };

pub async fn publish(
    client:  &RedisClient,
    channel: &Text,
    payload: &[Byte],
) -> Result<Int, RedisError>;
```

`publish`, ikili güvenli bir `PUBLISH` komutu gönderir ve iletiyi alan abone
sayısını döndürür.

:::warning{title="Yalnızca yayımlayıcı — abone döngüsü yok"}
`core.redis.pubsub` şu anda yalnızca `publish` ve `PubSubMessage` türünü
sunar. Adanmış bağlantılı bir `Subscriber` / `SUBSCRIBE` / `PSUBSCRIBE`
döngüsü gerçekleştirilmemiştir ve havuzlanmış `RedisClient`, normal
istek/yanıt okumaları sırasında bant dışı `RespValue.Push(_)` çerçevelerini
atlar.
:::

## İşlemler (`core.redis.transaction`) {#transactions-core-redis-transaction}

`core.redis` üzerinden **`transaction_run`** olarak yeniden dışa aktarılan
`run_simple`, tek bir havuzlanmış bağlantı üzerinde isteğe bağlı `WATCH`,
`MULTI`, kuyruğa alınmış tüm komutları ve `EXEC` komutunu tek bir ardışık
düzen toplu işi olarak gönderir:

```verum
@derive(Clone, Debug)
public type TxResult is
    | Committed(List<RespValue>)
    | Aborted;

pub async fn run_simple(
    client:      &RedisClient,
    watch_keys:  &[Text],
    queued_cmds: &List<List<Text>>,
) -> Result<TxResult, RedisError>;
```

`TxResult`; `Clone`, `Debug`, `PartialEq` ve `Eq` uygular. `run_simple`, `WATCH`, `MULTI`, komutlar ve `EXEC` komutlarını birlikte
ardışık düzene soktuğundan `WATCH` ile `MULTI` arasında ara değerlerin
okunmasına izin vermez. Etkileşimli karşılaştır-ve-değiştir döngüleri için
tek gidiş-dönüş atomikliği amacıyla Lua betik çalıştırma (`eval` / `evalsha`)
kullanın.

## Lua betik çalıştırma (`core.redis.script`) {#lua-scripting-core-redis-script}

Beş yardımcının tamamı `async` işlevlerdir ve `core.redis` üzerinde yeniden
dışa aktarılır:

| İşlev | Tam imza | Açıklama |
| --- | --- | --- |
| `script_load` | `async fn script_load(client: &RedisClient, source: &Text) -> Result<Text, RedisError>` | Bir Lua betiğini sunucu önbelleğine yükler ve SHA-1 onaltılık özetini döndürür. |
| `eval` | `async fn eval(client: &RedisClient, source: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | `KEYS` ve ikili güvenli `ARGV` ile sunucu tarafında `source` değerlendirir. |
| `evalsha` | `async fn evalsha(client: &RedisClient, sha: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Önceden yüklenmiş bir betiği SHA-1 özetiyle yürütür. |
| `script_exists` | `async fn script_exists(client: &RedisClient, sha: &Text) -> Result<Bool, RedisError>` | `sha` betiğinin sunucuda önbellekte olup olmadığını denetler. |
| `script_flush` | `async fn script_flush(client: &RedisClient) -> Result<(), RedisError>` | Sunucu tarafı betik önbelleğini temizler. |

## RESP2 / RESP3 iletim kodeği (`core.redis.protocol`) {#resp2-resp3-wire-codec-core-redis-protocol}

`core.redis.protocol`, 16 RESP2/RESP3 çerçeve şeklinin tamamını `RespValue`
(`@derive(PartialEq, Clone, Debug)`) olarak modeller: `SimpleString(Text)`,
`Error_(Text)`, `Integer(Int)`, `BulkString(List<Byte>)`, `NullBulk`,
`NullArray`, `Array(List<RespValue>)`, `Boolean(Bool)`, `Double(Float)`,
`BigNumber(Text)`, `BulkError { public code: Text, public message: Text }`,
`VerbatimString { public format: Text, public content: Text }`,
`MapValue(List<(RespValue, RespValue)>)`, `SetValue(List<RespValue>)`,
`Push(List<RespValue>)` ve `Nil_`.

`Error_` ve `Nil_`, başlangıç yüklemesi (prelude) çakışmalarını önlemek
için sonda alt çizgi taşır. `NullBulk` (`$-1\r\n`), `NullArray` (`*-1\r\n`)
ve `Nil_` (`_\r\n`), boş `BulkString` / `Array` değerlerinden ayrı kalır.

- **Kodlama:** `encode(&RespValue) -> List<Byte>`, `encode_command(&List<List<Byte>>) -> List<Byte>`, `encode_command_text(&[Text]) -> List<Byte>`.
- **Kod çözme:** `cursor_new(bytes: List<Byte>) -> Cursor` (`Cursor`, `Clone` ve `Debug` türetir), `decode(&Cursor) -> Result<(RespValue, Cursor), RespError>` ve `Cursor.remaining_bytes(&self) -> List<Byte>`. İç içe geçme derinliğini 64, toplu dizgeleri 512 MiB ile sınırlar.
- **`RespError` (8 varyant, `Display`, `Debug`, `Clone`, `PartialEq`, `Eq`):** `UnexpectedEof`, `InvalidPrefix(Byte)`, `InvalidUtf8(Text)`, `InvalidInteger(Text)`, `InvalidBulkLength(Int)`, `InvalidArrayLength(Int)`, `TooDeep { depth: Int, limit: Int }`, `TooLarge { size: Int, limit: Int }`.

## Durum {#status}

| Dosya | Durum | Notlar |
| --- | --- | --- |
| `protocol.vr` | **partial** | [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) ve [core-tests/redis/codec](https://github.com/verum-lang/verum/tree/main/core-tests/redis/codec) — yorumlayıcı altında tam 16 varyantlı RESP2/RESP3 kodlama/kod çözme gidiş-dönüşleri, komut kodlama, ardışık düzenli `Cursor` ve `RespError` kapsamı. |
| `client.vr` | **undocumented** | TCP aktarımı, RESP3/RESP2 el sıkışması, semaforla sınırlanmış LIFO bağlantı havuzu ve ardışık düzenleme. |
| `commands.vr` | **undocumented** | Dizgeler, anahtarlar, listeler, özet eşlemler, kümeler, sıralı kümeler ve sunucu yönetimi genelinde 46 türlü komut sarmalayıcısı. |
| `pubsub.vr` | **partial** | [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) — yorumlayıcı altında kapsanan `PubSubMessage` varyantları ve `publish` yüzeyi. |
| `transaction.vr` | **partial** | [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) — yorumlayıcı altında kapsanan `TxResult` ve ardışık düzene sokulmuş `run_simple` (`transaction_run`) yüzeyi. |
| `stream.vr` | **partial** | [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) — yorumlayıcı altında kapsanan `StreamEntry` erişimcileri ve akış komut yüzeyi. |
| `script.vr` | **undocumented** | `script_load`, `eval`, `evalsha`, `script_exists` ve `script_flush`. |

## Ayrıca bkz. {#see-also}

- [`core.cache`](/tr/docs/stdlib/cache) — `CacheBackend` soyutlaması ve `RedisCacheAdapter`.
- [`core.net`](/tr/docs/stdlib/net) — `RedisClient` altındaki `TcpStream` aktarımı.
- [`core.sync`](/tr/docs/stdlib/sync) — bağlantı havuzunu destekleyen `RwLock` ve `Semaphore` ilkelleri.
- [`core.async`](/tr/docs/stdlib/async) — eşzamansız çalışma zamanı modeli.
