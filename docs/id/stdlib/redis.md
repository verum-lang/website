---
sidebar_position: 22
title: redis
description: "Klien Redis serbaguna pada Cincin 5 — kodek RESP2/RESP3, pool klien TCP dengan pembangun fasih RedisConfig, 46 perintah bertipe, Streams, publikasi Pub/Sub, transaksi MULTI/EXEC, dan skrip Lua."
status: partial
status_detail: "Pengodean dan pendekodean wire RESP2/RESP3 pada seluruh 16 varian RespValue serta tipe PubSubMessage, StreamEntry, dan TxResult tercakup di bawah interpreter di core-tests/redis/{protocol,codec,pubsub,stream,transaction}; integrasi server TCP aktif dan paritas AOT native tetap dilacak."
locale: "id"
canonicalId: "stdlib/redis"
canonicalSha256: "2fd21eed29dcb8e6"
slug: "/id/docs/stdlib/redis"
---

# `core.redis` — Klien Redis serbaguna {#core-redis-multi-purpose-redis-client}

`core.redis` adalah klien Redis serbaguna pada **Cincin 5 (domain)** yang berbicara RESP3 (dengan fallback RESP2 otomatis) melalui TCP (`core.net.tcp`). Modul ini memadukan pool koneksi yang dibatasi semafor dengan pembungkus bertipe untuk string, kunci/TTL, daftar, hash, himpunan, himpunan terurut, stream, publikasi pub/sub, transaksi `MULTI`/`EXEC` ter-pipeline, dan skrip Lua sisi server.

## Memilih API Redis {#choosing-a-redis-api}

| Kebutuhan | Gunakan | Modul |
| --- | --- | --- |
| Singgahan kunci/nilai yang agnostik-backend beserta TTL dan penghitung | [`core.cache`](/id/docs/stdlib/cache) (`RedisCacheAdapter`) | `core.cache` |
| Penyiapan TCP ber-pool, `HELLO 3` / fallback RESP2, `exec` / `exec_bytes` mentah, dan batch ter-pipeline | `RedisConfig`, `connect` / `connect_url`, `exec_pipeline` | `core.redis.client` |
| String bertipe, kunci/TTL, daftar, hash, himpunan, himpunan terurut, dan administrasi server (46 pembungkus) | `get_text`, `set_ex`, `incr`, `hset`, `zadd`, `scan`, dll. | `core.redis.commands` |
| Log peristiwa hanya-tambah, grup konsumen, dan pengakuan (acknowledgement) | `StreamEntry`, `xadd`, `xread`, `xreadgroup`, `xack`, `xgroup_create` | `core.redis.stream` |
| Blok `MULTI`/`EXEC` atomik, publikasi Pub/Sub, atau skrip Lua sisi server | `transaction_run`, `publish`, `script_load`, `eval`, `evalsha` | `core.redis.transaction` / `pubsub` / `script` |
| Pembingkaian dan pendekodean wire RESP2/RESP3 langsung tanpa soket aktif | `RespValue`, `encode`, `encode_command`, `Cursor`, `decode` | `core.redis.protocol` |

## Mulai cepat {#quick-start}

### Konfigurasi klien murni dan penyandi RESP3 (dapat dijalankan tanpa server) {#pure-redis-config-and-resp3}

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

### Penghitung asinkron dan pipeline melalui server Redis aktif {#async-counter-and-pipeline}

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

    // Kirim beberapa perintah dalam satu perjalanan bolak-balik pada koneksi ter-pool.
    let batch: List<List<Text>> = [
        ["INCRBY", "quota:1", "5"],
        ["TTL", "session:1"],
    ];
    let _replies = exec_pipeline(&client, &batch).await?;
    cmd.incr(&client, &"quota:1").await
}
```

## Tata letak modul {#module-layout}

| Modul | Isi |
| --- | --- |
| `core.redis` | Ekspor ulang akar: `RedisClient`, `RedisConfig`, `RedisError`, `redis_config_default`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`, `RespValue`, `RespError`, `PubSubMessage`, `publish`, `TxResult`, `transaction_run`, `StreamEntry`, `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`, `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |
| `core.redis.protocol` | Kodek wire RESP2/RESP3: `RespValue`, `RespError`, `encode`, `encode_command`, `encode_command_text`, `Cursor`, `cursor_new`, `decode`. |
| `core.redis.client` | Klien TCP ter-pool, `RedisConfig` + pembangun fasih, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`. |
| `core.redis.commands` | 46 pembungkus perintah `async` bertipe di seluruh string, kunci/TTL, daftar, hash, himpunan, himpunan terurut, dan administrasi server. |
| `core.redis.stream` | `StreamEntry` (dengan pengakses `id()` / `fields()`), `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`. |
| `core.redis.pubsub` | ADT `PubSubMessage` dan `publish`. |
| `core.redis.transaction` | `TxResult` dan `run_simple` (diekspor ulang di akar sebagai `transaction_run`). |
| `core.redis.script` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |

## Konfigurasi klien dan pool koneksi {#client-configuration-and-connection-pool}

`RedisConfig` menyimpan semua bidang secara privat serta menurunkan `Clone` dan `Debug`. Mulailah dari `redis_config_default()` (terhubung ke `127.0.0.1:6379`, basis data `0`, `pool_size = 16`, `command_timeout_ms = 5_000`, `connect_timeout_ms = 5_000`, `tls = false`, `cluster_mode = false`, `max_redirects = 6`) lalu rantaikan pembangun fasih `with_*`:

| Pembangun / Metode | Tanda tangan | Catatan |
| --- | --- | --- |
| `redis_config_default` | `fn redis_config_default() -> RedisConfig` | Konfigurasi simpul tunggal bawaan kanonik. |
| `with_address` | `fn with_address(mut self, address: Text) -> RedisConfig` | Tetapkan titik akhir `"host:port"`. |
| `with_username` | `fn with_username(mut self, username: Text) -> RedisConfig` | Nama pengguna ACL Redis 6+ opsional. |
| `with_password` | `fn with_password(mut self, password: Text) -> RedisConfig` | Kata sandi `AUTH` opsional. |
| `with_db` | `fn with_db(mut self, db: Int { >= 0, <= 15 }) -> RedisConfig` | DB logis yang dipilih melalui `SELECT` setelah jabat tangan. |
| `with_pool_size` | `fn with_pool_size(mut self, pool_size: Int { >= 1, <= 1024 }) -> RedisConfig` | Jumlah maksimum perintah/pipeline konkuren (izin semafor). |
| `with_command_timeout_ms` | `fn with_command_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Batas waktu baca dan tulis per soket dalam milidetik. |
| `with_connect_timeout_ms` | `fn with_connect_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Anggaran batas waktu sambung TCP dalam milidetik. |
| `with_tls` | `fn with_tls(mut self, enabled: Bool) -> RedisConfig` | Saat ini ditolak dengan `RedisError.Network` sebelum membuka soket (transpor TLS belum terpasang). |
| `with_cluster_mode` | `fn with_cluster_mode(mut self, enabled: Bool) -> RedisConfig` | Munculkan balasan `MOVED` / `ASK` sebagai `RedisError.Backend` untuk ditangani pemanggil. |
| `with_client_name` | `fn with_client_name(mut self, name: Text) -> RedisConfig` | Nama klien yang dikirim dengan `HELLO 3 ... SETNAME`. |
| `address` | `fn address(&self) -> &Text` | Pinjam string `"host:port"` yang dikonfigurasi. |

### Penyambungan dan eksekusi tingkat rendah {#connecting-and-low-level-execution}

| Fungsi | Tanda tangan | Perilaku |
| --- | --- | --- |
| `connect` | `async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>` | Membuka koneksi TCP awal, menegosiasikan `HELLO 3` (beralih kembali ke RESP2 `AUTH` jika `HELLO` tidak dikenal), memilih `db` bukan nol, dan menginisialisasi pool LIFO. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>` | Mengurai `redis://[user[:pass]@]host:port[/db]` (`db` dalam `0..=15`). `rediss://` menyetel `tls = true` dan gagal dengan `RedisError.Network` sebelum terhubung. |
| `exec` | `async fn exec(client: &RedisClient, args: &[Text]) -> Result<RespValue, RedisError>` | Menjalankan satu perintah berargumen teks pada koneksi ter-pool. |
| `exec_bytes` | `async fn exec_bytes(client: &RedisClient, args: &List<List<Byte>>) -> Result<RespValue, RedisError>` | Eksekusi perintah tunggal yang aman-biner. |
| `exec_pipeline` | `async fn exec_pipeline(client: &RedisClient, commands: &List<List<Text>>) -> Result<List<RespValue>, RedisError>` | Menulis semua `commands` dan membaca semua balasan secara berurutan pada satu koneksi ter-pool. |

Setiap pemanggilan `exec`, `exec_bytes`, atau `exec_pipeline` memperoleh satu izin semafor untuk seluruh perjalanan bolak-baliknya; pada kegagalan I/O soket atau pendekodean, koneksi tersebut dibuang alih-alih dikembalikan ke pool dan izinnya dilepaskan.

### `RedisError` {#rediserror}

`RedisError` mengimplementasikan `Display`, `Debug`, `Clone`, `PartialEq`, dan `Eq`: `NotFound(Text)`, `Network(Text)`, `Auth(Text)`, `InvalidReply(Text)`, `TypeMismatch { public expected: Text, public found: Text }`, `RedirectLoop { public hops: Int }`, dan `Backend(Text)`.

## Perintah bertipe (`core.redis.commands`) {#typed-commands-core-redis-commands}

Semua 46 fungsi perintah di `core.redis.commands` adalah `pub async fn` yang menerima `client: &RedisClient` sebagai parameter pertamanya dan mengembalikan `Result<T, RedisError>`. Mutasi aman-biner menerima `&[Byte]`, `&[List<Byte>]`, atau `&[(Text, List<Byte>)]` (untuk `mset`) dan diarahkan melalui `exec_bytes`.

### String (16 fungsi) {#strings-16-functions}

| Fungsi | Parameter (setelah `client`) | Kembalian `T` |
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

### Kunci dan TTL (9 fungsi) {#keys-and-ttl-9-functions}

| Fungsi | Parameter (setelah `client`) | Kembalian `T` |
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

### Daftar (6 fungsi) {#lists-6-functions}

| Fungsi | Parameter (setelah `client`) | Kembalian `T` |
| --- | --- | --- |
| `lpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `rpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `lpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `rpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `lrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `llen` | `key: &Text` | `Int` |

### Hash (5 fungsi) {#hashes-5-functions}

| Fungsi | Parameter (setelah `client`) | Kembalian `T` |
| --- | --- | --- |
| `hset` | `key: &Text, field: &Text, value: &[Byte]` | `Int` |
| `hget` | `key: &Text, field: &Text` | `Maybe<List<Byte>>` |
| `hdel` | `key: &Text, fields: &[Text]` | `Int` |
| `hgetall` | `key: &Text` | `Map<Text, List<Byte>>` |
| `hincr_by` | `key: &Text, field: &Text, delta: Int` | `Int` |

### Himpunan (4 fungsi) {#sets-4-functions}

| Fungsi | Parameter (setelah `client`) | Kembalian `T` |
| --- | --- | --- |
| `sadd` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `srem` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `smembers` | `key: &Text` | `List<List<Byte>>` |
| `sismember` | `key: &Text, member: &[Byte]` | `Bool` |

### Himpunan terurut (3 fungsi) {#sorted-sets-3-functions}

| Fungsi | Parameter (setelah `client`) | Kembalian `T` |
| --- | --- | --- |
| `zadd` | `key: &Text, member: &[Byte], score: Float` | `Int` |
| `zrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `zscore` | `key: &Text, member: &[Byte]` | `Maybe<Float>` |

### Server dan admin (3 fungsi) {#server-and-admin-3-functions}

| Fungsi | Parameter (setelah `client`) | Kembalian `T` |
| --- | --- | --- |
| `ping` | *(tidak ada)* | `()` |
| `flushdb` | *(tidak ada)* | `()` |
| `dbsize` | *(tidak ada)* | `Int` |

## Redis Streams (`core.redis.stream`) {#redis-streams-core-redis-stream}

`StreamEntry` menurunkan `Eq`, `Clone`, dan `Debug`, mendeklarasikan bidang publik `id: Text` dan `fields: List<(Text, List<Byte>)>`, serta juga memaparkan pengakses baca-saja:

- `entry.id(&self) -> &Text` — ID stream yang ditetapkan server (misalnya `"1700000000000-0"`).
- `entry.fields(&self) -> &List<(Text, List<Byte>)>` — pasangan bidang/nilai dalam urutan penyisipan.

| Fungsi | Tanda tangan persis | Deskripsi |
| --- | --- | --- |
| `xadd` | `async fn xadd(client: &RedisClient, stream: &Text, id: &Text, fields: &[(Text, List<Byte>)]) -> Result<Text, RedisError>` | Tambahkan entri; teruskan `id = &"*"` untuk ID yang ditetapkan server. |
| `xrange` | `async fn xrange(client: &RedisClient, stream: &Text, start: &Text, end: &Text, count: Maybe<Int>) -> Result<List<StreamEntry>, RedisError>` | Baca entri historis antara `start` dan `end` (misalnya `"-"` hingga `"+"`). |
| `xread` | `async fn xread(client: &RedisClient, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Baca satu atau lebih pasangan `(stream_name, last_id)`; mengembalikan daftar kosong saat batas waktu habis / balasan nil. |
| `xgroup_create` | `async fn xgroup_create(client: &RedisClient, stream: &Text, group: &Text, start_id: &Text, mkstream: Bool) -> Result<(), RedisError>` | Buat grup konsumen, secara opsional membuat stream-nya (`MKSTREAM`). |
| `xreadgroup` | `async fn xreadgroup(client: &RedisClient, group: &Text, consumer: &Text, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Konsumsi entri `(stream_name, id_or_">")` sebagai `consumer` di dalam `group`. |
| `xack` | `async fn xack(client: &RedisClient, stream: &Text, group: &Text, ids: &[Text]) -> Result<Int, RedisError>` | Akui ID entri yang sudah diproses; mengembalikan jumlah yang diakui. |

### Contoh grup konsumen Streams {#streams-consumer-group-example}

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

`core.redis.pubsub` mendefinisikan tipe jumlah `PubSubMessage` dan fungsi `publish`:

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

`publish` mengirimkan perintah `PUBLISH` aman-biner dan mengembalikan jumlah pelanggan yang menerima pesan tersebut.

:::warning{title="Hanya penerbit — tanpa perulangan pelanggan"}
`core.redis.pubsub` saat ini hanya memaparkan `publish` dan tipe `PubSubMessage`. Perulangan `Subscriber` / `SUBSCRIBE` / `PSUBSCRIBE` dengan koneksi khusus belum diimplementasikan, dan `RedisClient` ter-pool melewati frame `RespValue.Push(_)` di luar jalur selama pembacaan permintaan/balasan normal.
:::

## Transaksi (`core.redis.transaction`) {#transactions-core-redis-transaction}

`run_simple` — diekspor ulang dari `core.redis` sebagai **`transaction_run`** — mengirimkan `WATCH` opsional, `MULTI`, semua perintah yang diantrekan, dan `EXEC` sebagai satu batch pipeline pada satu koneksi ter-pool:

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

`TxResult` mengimplementasikan `Clone`, `Debug`, `PartialEq`, dan `Eq`. Karena `run_simple` mem-pipeline `WATCH`, `MULTI`, perintah, dan `EXEC` bersama-sama, ia tidak mengizinkan pembacaan nilai perantara antara `WATCH` dan `MULTI`. Untuk perulangan compare-and-swap interaktif, gunakan skrip Lua (`eval` / `evalsha`) demi atomisitas satu perjalanan bolak-balik.

## Skrip Lua (`core.redis.script`) {#lua-scripting-core-redis-script}

Kelima pembantu bersifat `async` dan diekspor ulang di `core.redis`:

| Fungsi | Tanda tangan persis | Deskripsi |
| --- | --- | --- |
| `script_load` | `async fn script_load(client: &RedisClient, source: &Text) -> Result<Text, RedisError>` | Muat skrip Lua ke dalam singgahan server dan kembalikan ringkasan heksadesimal SHA-1-nya. |
| `eval` | `async fn eval(client: &RedisClient, source: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Evaluasi `source` di sisi server dengan `KEYS` dan `ARGV` aman-biner. |
| `evalsha` | `async fn evalsha(client: &RedisClient, sha: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Jalankan skrip yang sebelumnya dimuat berdasarkan ringkasan SHA-1. |
| `script_exists` | `async fn script_exists(client: &RedisClient, sha: &Text) -> Result<Bool, RedisError>` | Periksa apakah `sha` tersimpan di singgahan server. |
| `script_flush` | `async fn script_flush(client: &RedisClient) -> Result<(), RedisError>` | Kosongkan singgahan skrip sisi server. |

## Kodek wire RESP2 / RESP3 (`core.redis.protocol`) {#resp2-resp3-wire-codec-core-redis-protocol}

`core.redis.protocol` memodelkan seluruh 16 bentuk frame RESP2/RESP3 sebagai `RespValue` (`@derive(PartialEq, Clone, Debug)`): `SimpleString(Text)`, `Error_(Text)`, `Integer(Int)`, `BulkString(List<Byte>)`, `NullBulk`, `NullArray`, `Array(List<RespValue>)`, `Boolean(Bool)`, `Double(Float)`, `BigNumber(Text)`, `BulkError { public code: Text, public message: Text }`, `VerbatimString { public format: Text, public content: Text }`, `MapValue(List<(RespValue, RespValue)>)`, `SetValue(List<RespValue>)`, `Push(List<RespValue>)`, dan `Nil_`.

`Error_` dan `Nil_` memiliki garis bawah di akhir untuk menghindari tabrakan dengan prelud. `NullBulk` (`$-1\r\n`), `NullArray` (`*-1\r\n`), dan `Nil_` (`_\r\n`) tetap dibedakan dari `BulkString` / `Array` kosong.

- **Pengodean:** `encode(&RespValue) -> List<Byte>`, `encode_command(&List<List<Byte>>) -> List<Byte>`, `encode_command_text(&[Text]) -> List<Byte>`.
- **Pendekodean:** `cursor_new(bytes: List<Byte>) -> Cursor` (`Cursor` menurunkan `Clone` dan `Debug`), `decode(&Cursor) -> Result<(RespValue, Cursor), RespError>`, dan `Cursor.remaining_bytes(&self) -> List<Byte>`. Membatasi kedalaman persarangan pada 64 dan string massal pada 512 MiB.
- **`RespError` (8 varian, `Display`, `Debug`, `Clone`, `PartialEq`, `Eq`):** `UnexpectedEof`, `InvalidPrefix(Byte)`, `InvalidUtf8(Text)`, `InvalidInteger(Text)`, `InvalidBulkLength(Int)`, `InvalidArrayLength(Int)`, `TooDeep { depth: Int, limit: Int }`, `TooLarge { size: Int, limit: Int }`.

## Status {#status}

| Berkas | Status | Catatan |
| --- | --- | --- |
| `protocol.vr` | **partial** | [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) dan [core-tests/redis/codec](https://github.com/verum-lang/verum/tree/main/core-tests/redis/codec) — round-trip pengodean/pendekodean penuh 16-varian RESP2/RESP3, pengodean perintah, `Cursor` ter-pipeline, dan cakupan `RespError` di bawah interpreter. |
| `client.vr` | **undocumented** | Transpor TCP, jabat tangan RESP3/RESP2, pool koneksi LIFO yang dibatasi semafor, dan pipelining. |
| `commands.vr` | **undocumented** | 46 pembungkus perintah bertipe di seluruh string, kunci, daftar, hash, himpunan, himpunan terurut, dan admin server. |
| `pubsub.vr` | **partial** | [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) — varian `PubSubMessage` dan permukaan `publish` tercakup di bawah interpreter. |
| `transaction.vr` | **partial** | [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) — `TxResult` dan permukaan `run_simple` ter-pipeline (`transaction_run`) tercakup di bawah interpreter. |
| `stream.vr` | **partial** | [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) — pengakses `StreamEntry` dan permukaan perintah stream tercakup di bawah interpreter. |
| `script.vr` | **undocumented** | `script_load`, `eval`, `evalsha`, `script_exists`, dan `script_flush`. |

## Lihat juga {#see-also}

- [`core.cache`](/id/docs/stdlib/cache) — abstraksi `CacheBackend` dan `RedisCacheAdapter`.
- [`core.net`](/id/docs/stdlib/net) — transpor `TcpStream` yang mendasari `RedisClient`.
- [`core.sync`](/id/docs/stdlib/sync) — primitif `RwLock` dan `Semaphore` yang menopang pool koneksi.
- [`core.async`](/id/docs/stdlib/async) — model runtime asinkron.
