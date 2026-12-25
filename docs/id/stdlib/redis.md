---
sidebar_position: 22
title: redis
description: "Subsistem Redis serbaguna — klien RESP3 + perintah + pub/sub + stream + transaksi + skrip."
status: regression-only
locale: "id"
canonicalId: "stdlib/redis"
canonicalSha256: "d35cd1e5e28c14c7"
slug: "/id/docs/stdlib/redis"
---

# `core.redis` — Subsistem Redis serbaguna {#core-redis-multi-purpose-redis-subsystem}

Klien Redis mengirimkan perintah RESP2 dan RESP3 melalui TCP. Pustaka standar
menyediakan fungsi bantu perintah untuk cache, pub/sub, stream, transaksi,
dan skrip.

## Komposisi arsitektural {#architectural-composition}

Modul protokol mengodekan perintah dan mendekodekan balasan. Klien menggunakan
semafor untuk membatasi permintaan konkuren dan pool koneksi TCP yang menganggur.
Setiap perintah atau pipeline memegang satu izin (permit) hingga balasan terakhirnya.
Kegagalan pembacaan, penulisan, atau pendekodean soket akan membuang koneksi
tersebut dan melepaskan izinnya. Permintaan berikutnya dapat membuka koneksi baru.

**Disusun di atas** subsistem pustaka standar tingkat lebih rendah:

| Dependensi | Apa yang disediakan |
|---|---|
| `core.net.tcp` | Transportasi |
| `core.async` | Konkurensi |
| `core.sync.{rwlock, semaphore}` | Primitif pool |

Nol primitif tingkat rendah baru — setiap urusan protokol didelegasikan
ke subsistem kanonisnya.

## Tata letak {#layout}

| Berkas | Isi |
|---|---|
| `protocol.vr` | Pembingkaian RESP2 / RESP3 (`RespValue`, `RespError`, `encode`, `decode`) |
| `client.vr` | `RedisClient`, `RedisConfig`, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline` |
| `commands.vr` | Pembungkus bertipe untuk kumpulan perintah umum |
| `pubsub.vr` | `PubSubMessage`, `publish` + loop pelanggan (subscriber) |
| `transaction.vr` | `TxResult`, eksekusi transaksi MULTI/EXEC |
| `stream.vr` | `StreamEntry`, `xadd` / `xrange` / `xread` / `xreadgroup` / `xack` / `xgroup_create` |
| `script.vr` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush` |

## Model protokol RESP {#resp-protocol-model}

```verum
// RESP3, bukan RESP2: enam belas cabang, dan nilai null menjadi variannya sendiri
// alih-alih `Maybe` di dalam muatan.
public type RespValue is
    | SimpleString(Text)                  // "+OK"
    | Error_(Text)                        // "-ERR msg"  (akhiran _)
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
    | Push(List<RespValue>)               // out-of-band, pub/sub
    | Nil_;

public type RespError is
    | UnexpectedEof
    | InvalidPrefix(Byte)                 // membawa byte yang bermasalah
    | InvalidUtf8(Text)
    | InvalidInteger(Text)
    | InvalidBulkLength(Int)
    | InvalidArrayLength(Int)
    | TooDeep  { depth: Int, limit: Int }
    | TooLarge { size: Int, limit: Int };
```

`RespValue` mengimplementasikan `PartialEq`. Dua balasan bernilai sama ketika variannya cocok dan muatannya bernilai sama. Array, himpunan, dan peta membandingkan entri tersimpannya secara berurutan. Sebuah `Double` dengan muatan NaN bernilai tidak sama dengan dirinya sendiri, termasuk di dalam balasan bersarang.

Dua nama memakai garis bawah di akhir — `Error_` dan `Nil_` — karena
bentuk polosnya bertabrakan dengan prelude.

Nilai null adalah varian tersendiri, bukan `Maybe` di dalam muatan: `NullBulk` dan
`NullArray` berbeda dari `BulkString` atau `Array` yang kosong, yang merupakan
pembedaan yang dibuat oleh Redis dan akan diratakan oleh `Maybe<List<Byte>>`.

Setiap galat penguraian menyebutkan apa yang dilihatnya. `InvalidPrefix` membawa byte-nya,
`TooDeep` dan `TooLarge` membawa nilai sekaligus batasnya — sehingga pemanggil
dapat melaporkan kegagalan tanpa membaca ulang bingkai. Tidak ada varian penampung
umum `InvalidFrame` dan tidak ada `IntegerOverflow`.

Dekodernya aman secara biner: `BulkString` menyimpan `List<Byte>` dan
mempertahankan muatan non-UTF8 byte demi byte. Konversi UTF-8 terjadi pada
batas perintah lapisan atas.

## RedisClient {#redisclient}

```verum
public type RedisConfig is {
    address:            Text,               // "host:port", satu bidang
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

`connect_timeout_ms` menyediakan satu anggaran koneksi di seluruh titik akhir
yang teresolusi. `command_timeout_ms` menetapkan batas waktu baca dan tulis soket
pemblokir secara terpisah. Sebuah pipeline dapat membentang di beberapa pembacaan.

Gunakan `redis://` untuk transportasi TCP. URL `rediss://` atau `tls = true`
mengembalikan galat jaringan sebelum klien membuka soket atau mengirimkan
kredensial. Klien menegosiasikan RESP3 dengan `HELLO 3`. Server yang melaporkan
bahwa `HELLO` adalah perintah yang tidak dikenal memicu autentikasi RESP2. Penolakan
autentikasi dikembalikan ke pemanggil.

Dengan `cluster_mode` diaktifkan, `exec` melaporkan balasan `MOVED` atau `ASK` dari server
sebagai `RedisError.Backend`. Pemanggil memilih apakah akan mengikutinya.
`RedisError.RedirectLoop` membawa hitungan `hops` publik.
`RedisError.TypeMismatch` membawa nama tipe `expected` dan `found` publik.
Konfigurasi bawaan terhubung ke `127.0.0.1:6379`, memilih basis data
0, dan mengizinkan 16 perintah konkuren. Kedua pengaturan batas waktu memiliki nilai bawaan
5000 milidetik.

## Antarmuka eksekusi perintah {#command-execution-surface}

| Fungsi | Tujuan |
|---|---|
| `exec(client, args)` | Argumen teks dan balasan `RespValue` yang didekodekan |
| `exec_bytes(client, args)` | Argumen biner sebagai `List<List<Byte>>` dan balasan `RespValue` yang didekodekan |
| `exec_pipeline(client, batches)` | Balasan `List<RespValue>` berurutan pada satu koneksi dalam pool |

Pembungkus bertipe di `commands.vr` adalah titik masuk yang direkomendasikan —
mereka mengenkapsulasi pemformatan argumen dan penguraian balasan untuk
kumpulan perintah umum (`GET`, `SET`, `INCR`, `LPUSH`, `ZADD`,
dll.). Turun ke `exec` mentah hanya jika Anda membutuhkan perintah yang belum
dibungkus atau bentuk balasan non-standar.

## Stream (antrean kejadian) {#streams-event-queue}

```verum
public type StreamEntry is { id: Text, fields: List<(Text, List<Byte>)> };
```

| fungsi | parameter | nilai balik |
|---|---|---|
| `xadd` | `client, key, entry` | `Result<Text, RedisError>` |
| `xrange` | `client, key, start, end` | `Result<List<StreamEntry>, RedisError>` |
| `xread` | `client, keys, last_ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xreadgroup` | `client, group, consumer, keys, ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xack` | `client, key, group, ids` | `Result<Int, RedisError>` |
| `xgroup_create` | `client, key, group, start_id, mkstream` | `Result<(), RedisError>` |


Semantik stream mengikuti Redis 5+: log append-only yang dikunci per stream,
pengakuan (acknowledgement) grup konsumen, `MKSTREAM` opsional pada pembuatan
grup pertama. Fungsi bertipe `xread` / `xreadgroup` memblokir pada
soket yang mendasarinya hingga ada balasan atau batas waktu soket habis. Pemanggil menunggu hasilnya dengan `await`.

## Pub/Sub {#pub-sub}

```verum
// Tipe jumlah, bukan rekaman: stream membawa pengakuan subscribe/unsubscribe
// di samping muatannya, dan konsumen harus mencocokkan varian yang diterima.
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

Langganan (subscription) membaca dari `RedisClient` melalui koneksi khusus
(terpisah dari pool perintah — semantik pub/sub Redis mensyaratkan
koneksi tetap dalam mode subscribe hingga UNSUBSCRIBE).

## Transaksi {#transactions}

`MULTI` / `EXEC` melalui `transaction.run_simple`, yang diekspor ulang dari
`core.redis` dengan nama **`transaction_run`** — alias itulah yang dilihat oleh
`mount core.redis.{...}`. Fungsi ini mengembalikan `TxResult`. Untuk konkurensi
optimistis (CAS berbasis WATCH), turun ke `exec` mentah dan orkestrasi
secara manual — belum ada pembungkus bertipe.

## Skrip (Lua) {#scripting-lua}

```verum
// Kelimanya adalah fungsi `async`.
public async fn script_load(client, source) -> Result<Text, RedisError>;
public async fn eval(client, source, keys, args) -> Result<RespValue, RedisError>;
public async fn evalsha(client, sha1, keys, args) -> Result<RespValue, RedisError>;
public async fn script_exists(client, sha: &Text) -> Result<Bool, RedisError>;
public async fn script_flush(client) -> Result<(), RedisError>;
```

Bolak-balik standar SCRIPT LOAD / EVALSHA; SHA skrip
dikembalikan oleh `script_load` dan dikonsumsi oleh `evalsha` untuk
jalur cepat yang dioptimalkan.

## Status {#status}

| Berkas | Status |
|---|---|
| `protocol.vr` | **regression-only** — pembingkaian RESP2 + RESP3 lengkap — [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) |
| `client.vr` | Transportasi TCP, perintah dalam pool, dan pipeline |
| `commands.vr` | **undocumented** — perintah umum telah dibungkus; daftar panjang sisanya masih menunggu — belum ada rangkaian uji kesesuaian |
| `pubsub.vr` | **unverified** — publish + loop pelanggan — [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) |
| `transaction.vr` | **unverified** — MULTI/EXEC dibungkus; CAS berbasis WATCH masih menunggu — [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) |
| `stream.vr` | **unverified** — antarmuka XADD/XREAD/XREADGROUP/XACK lengkap — [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) |
| `script.vr` | **undocumented** — antarmuka SCRIPT LOAD/EVAL/EVALSHA lengkap — belum ada rangkaian uji kesesuaian |

## Integrasi dengan `core.cache` {#integration-with-core-cache}

`core.cache.adapters.redis` adalah adaptor cache abstrak yang
mengekspos ulang sebagian `core.redis` melalui protokol
`CacheBackend`. Disiplin komposisi yang sama seperti setiap adaptor lainnya —
mendelegasikan ke `core.redis` untuk urusan tingkat protokol, dan hanya mengekspos
metode berbentuk `CacheBackend` ke lapisan atas.
