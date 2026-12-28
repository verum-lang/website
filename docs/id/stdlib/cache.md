---
sidebar_position: 7
title: cache
description: "Subsistem caching agnostik-backend — protokol CacheBackend, model CacheValue dan CacheTtl, pembantu asinkron bertipe, adaptor LRU/TTL dalam memori MemoryCache, dan RedisCacheAdapter di atas core.redis."
status: partial
status_detail: "core-tests/cache/types mencakup CacheValue, CacheTtl, dan CacheError, dan core-tests/cache/memory menguji MemoryCache (kedelapan primitif CacheBackend, penggusuran LRU, kedaluwarsa TTL monotonik, dan pembantu asinkron bertipe) di interpreter; round-trip jaringan langsung RedisCacheAdapter memerlukan server Redis eksternal."
locale: "id"
canonicalId: "stdlib/cache"
canonicalSha256: "a203147ff03fd49e"
slug: "/id/docs/stdlib/cache"
---

# `core.cache` — Subsistem cache abstrak {#core-cache-abstract-cache-subsystem}

`core.cache` mendefinisikan antarmuka caching yang agnostik terhadap backend
yang terbagi rapi di dua ring:

- **`core.cache` dan `core.cache.types`** berada pada **Ring 3 (runtime)** — menyediakan protokol `CacheBackend`, `CacheValue`, `CacheTtl`, `CacheError`, dan pembantu asinkron generik tanpa ketergantungan pada penyimpanan jaringan konkret mana pun.
- **`core.cache.adapters`** berada pada **Ring 5 (domain)** — mengikat `CacheBackend` ke backend penyimpanan konkret: [`MemoryCache`](#in-memory-adapter-corecacheadaptersmemory) (cache LRU dalam memori yang aman-utas + TTL monotonik, juga diekspor ulang dari `core.cache`) dan `RedisCacheAdapter` di atas [`core.redis`](/id/docs/stdlib/redis).

Kode aplikasi memprogram terhadap `C: CacheBackend`, dengan memilih adaptor
konkret saat startup. Adaptor tidak pernah mengimplementasikan ulang
pembingkaian wire atau pooling koneksi; mereka mendelegasikan langsung ke
subsistem yang mendasarinya.

## Mulai cepat {#quick-start}

### Pembantu nilai dan TTL murni (dapat dijalankan tanpa server) {#pure-value-and-ttl-helpers}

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

### Pembantu cache-aside generik di atas `CacheBackend` {#generic-cache-aside-helper-over-cachebackend}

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

    // Compute or fetch from primary storage, then cache for 5 minutes.
    let fresh = f"{{\"id\":\"{user_id}\"}}";
    set_text(cache, &key, fresh.clone(), &CacheTtl.Seconds(300)).await?;
    Result.Ok(fresh)
}
```

### Cache dalam memori dengan `MemoryCache` (dapat dijalankan tanpa server) {#in-memory-cache-quick-start}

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

### Menghubungkan `RedisCacheAdapter` dan turun ke `core.redis` {#connecting-rediscacheadapter-and-dropping-down-to-core-redis}

```verum
mount core.cache.{CacheBackend, CacheError, CacheTtl, get_text, set_text};
mount core.cache.adapters.redis.{RedisCacheAdapter, connect_url};
mount core.redis.commands as redis_cmd;

async fn session_flow() -> Result<(), CacheError> {
    let cache: RedisCacheAdapter = connect_url(&"redis://127.0.0.1:6379/0").await?;
    cache.ping().await?;

    // set_text writes UTF-8 bytes; get_text decodes both TextValue and UTF-8 Bytes.
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await?;
    let state = get_text(&cache, &"session:42").await?;
    assert_eq(state, Maybe.Some("active"));

    // Atomic counter increment via CacheBackend.
    let hits = cache.incr_by(&"session:42:hits", 1).await?;
    assert_eq(hits, 1);

    // Borrow the underlying RedisClient for Redis-only commands such as SADD.
    let members: List<List<Byte>> = ["tag:v1".as_bytes().to_list()];
    let _ = redis_cmd.sadd(cache.client(), &"session:42:tags", members.as_slice()).await;
    Result.Ok(())
}
```

## Memilih pola caching {#choosing-a-caching-pattern}

| Kebutuhan | API | Catatan |
|---|---|---|
| Menyimpan string UTF-8 atau payload JSON di cache | `get_text` / `set_text` dengan `CacheTtl` | Menerima `TextValue` maupun `Bytes` UTF-8 saat membaca |
| Menyimpan blob biner mentah di cache | `get_bytes` / `set_bytes` | Menghindari overhead validasi UTF-8 |
| Penghitung pembatas laju (*rate-limit*) atau hit atomik | `cache.incr_by(&key, delta)` | Mengembalikan penghitung `Int` bertanda yang diperbarui |
| Baca-sekali untuk mengonsumsi dan menghapus | `get_and_delete` | Berguna untuk token sekali pakai atau cache nonce |
| Perintah Redis khusus backend (`SADD`, stream, pub/sub) | `cache.client()` + `core.redis.commands` | Turun dengan bersih tanpa melewati pengelolaan koneksi |

## Tata letak modul {#module-layout}

| Modul | Ring | Ekspor |
| --- | --- | --- |
| `core.cache` | 3 | Ekspor ulang akar dari `CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, `MemoryCache`, `get_text`, `get_bytes`, `set_text`, `set_bytes`, `get_and_delete`, `cache_value_kind`, `ttl_to_seconds`, `ttl_to_millis`. |
| `core.cache.types` | 3 | Definisi protokol, nilai/TTL/galat, dan fungsi pembantu asinkron generik. |
| `core.cache.adapters` | 5 | Mengekspor ulang `MemoryCache`, `RedisCacheAdapter`, `from_client`, `connect_url`. |
| `core.cache.adapters.memory` | 5 | Implementasi `CacheBackend` LRU dalam memori yang aman-utas + TTL monotonik `MemoryCache`. |
| `core.cache.adapters.redis` | 5 | `RedisCacheAdapter` yang mengimplementasikan `CacheBackend` di atas `core.redis.RedisClient`. |

## Model nilai dan TTL {#value-and-ttl-model}

### `CacheValue` {#cachevalue}

`CacheValue` menurunkan `Eq`, `Clone`, dan `Debug`:

| Varian | Muatan | Penggunaan umum |
| --- | --- | --- |
| `Bytes` | `(List<Byte>)` | Payload biner mentah atau bita tingkat-wire yang dikembalikan oleh penyimpanan berorientasi bita. |
| `TextValue` | `(Text)` | Teks UTF-8 (misalnya JSON terserialisasi). |
| `Counter` | `(Int)` | Penghitung bilangan bulat bertanda yang dipasangkan dengan `incr_by` atomik. |
| `StringSet` | `(List<Text>)` | Penandaan atau anggota grup pembatalan validasi. |

`cache_value_kind(v: &CacheValue) -> Text` mengembalikan `"Bytes"`, `"TextValue"`, `"Counter"`, atau `"StringSet"`.

### `CacheTtl` {#cachettl}

`CacheTtl` menurunkan `Eq` dan `Debug` serta mengimplementasikan `Clone`. Muatan bilangan bulat terperhalus menolak durasi kedaluwarsa nonpositif:

| Varian | Muatan | Arti |
| --- | --- | --- |
| `Persistent` | *(tidak ada)* | Tanpa kedaluwarsa; bertahan hingga ditimpa atau digusur. |
| `Seconds` | `(Int { >= 1 })` | Kedaluwarsa setelah minimal 1 detik. |
| `Millis` | `(Int { >= 1 })` | Kedaluwarsa setelah minimal 1 milidetik. |

| Pembantu | Tanda tangan | Perilaku |
| --- | --- | --- |
| `ttl_to_seconds` | `fn ttl_to_seconds(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` untuk `Persistent`; membulatkan `Millis(ms)` ke atas melalui `(ms + 999) / 1000`. |
| `ttl_to_millis` | `fn ttl_to_millis(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` untuk `Persistent`; mengalikan `Seconds(s)` dengan `1000`. |

## Taksonomi galat {#error-taxonomy}

`CacheError` mengimplementasikan `Display`, `Debug`, `Clone`, `PartialEq`, dan `Eq` (kesetaraan struktural di seluruh varian dan muatannya):

| Varian | Bidang / Muatan | Arti |
| --- | --- | --- |
| `NotFound` | `(Text)` | Kunci tidak ada atau telah kedaluwarsa. |
| `Network` | `(Text)` | Backend tidak dapat dijangkau atau kegagalan transpor. |
| `Encoding` | `(Text)` | Nilai tidak dapat disandikan untuk backend atau bita tersimpan di cache bukan UTF-8 yang valid. |
| `TypeMismatch` | `{ public expected: Text, public found: Text }` | Jenis nilai tersimpan tidak cocok dengan pembantu bertipe yang diminta atau tipe kunci Redis. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | Nilai melampaui batas ukuran backend. |
| `InvalidKey` | `(Text)` | Kunci melanggar batasan penamaan backend. |
| `Backend` | `(Text)` | Galat backend umum atau yang belum dipetakan (kegagalan autentikasi, balasan cacat bentuk, loop pengalihan). |

## Protokol `CacheBackend` {#cachebackend-protocol}

Setiap backend konkret mengimplementasikan delapan primitif `async`:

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

| Primitif | Kembalian saat berhasil | Semantik |
| --- | --- | --- |
| `get` | `Maybe<CacheValue>` | `Maybe.None` bila kunci tidak ada atau telah kedaluwarsa. |
| `set` | `()` | Menyimpan atau menimpa entri dengan `ttl`. |
| `set_if_absent` | `Bool` | Menyimpan hanya jika kunci belum ada; `true` jika baru disimpan. |
| `delete` | `Int` | Jumlah kunci yang dihapus (`0` atau `1`). |
| `mget` | `List<Maybe<CacheValue>>` | Satu entri per kunci yang diminta sesuai urutan masukan. |
| `incr_by` | `Int` | Menambahkan `delta` secara atomik (menginisialisasi kunci yang belum ada pada `0`); mengembalikan hitungan baru. |
| `expire` | `Bool` | Memperbarui TTL (`Persistent` menghapus kedaluwarsa); `false` jika kunci tidak ada. |
| `ping` | `()` | Round-trip pemeriksaan kesehatan backend. |

## Fungsi pembantu asinkron bertipe {#typed-async-helper-functions}

`core.cache` mengekspor lima fungsi `async` mandiri generik yang dibangun di atas `CacheBackend`:

| Fungsi | Tanda tangan | Perilaku |
| --- | --- | --- |
| `get_text` | `async fn get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>` | Menerima baik `CacheValue.TextValue` maupun `CacheValue.Bytes` UTF-8 valid (sehingga nilai yang disimpan melalui `RedisCacheAdapter` dapat melakukan round-trip langsung). Mengembalikan `CacheError.Encoding` pada UTF-8 tidak valid dan `CacheError.TypeMismatch` pada `Counter` atau `StringSet`. |
| `get_bytes` | `async fn get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>` | Mengembalikan payload `CacheValue.Bytes` atau `CacheError.TypeMismatch` untuk varian lainnya. |
| `set_text` | `async fn set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>` | Membungkus `value` dalam `CacheValue.TextValue` dan mendelegasikan ke `c.set`. |
| `set_bytes` | `async fn set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>` | Membungkus `value` dalam `CacheValue.Bytes` dan mendelegasikan ke `c.set`. |
| `get_and_delete` | `async fn get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` | Memanggil `c.get(key).await?` diikuti `c.delete(key).await?` bila ada (dua operasi, bukan `GETDEL` sisi-server yang atomik). |

## Adaptor dalam memori (`core.cache.adapters.memory`) {#in-memory-adapter-corecacheadaptersmemory}

`MemoryCache` (juga diekspor ulang langsung dari `core.cache`) menyediakan `CacheBackend` tanpa jaringan dan aman-utas (`Send` + `Sync`) yang didukung oleh `Mutex` dengan kedaluwarsa TTL jam monotonik (`Instant`) dan penggusuran LRU berkapasitas terbatas opsional.

| Item | Tanda tangan | Perilaku |
| --- | --- | --- |
| `MemoryCache.new` | `fn new() -> MemoryCache` | Membuat cache dalam memori tanpa batas (`Default` mendelegasikan ke sini). |
| `MemoryCache.with_capacity` | `fn with_capacity(max_entries: Int) -> MemoryCache` | Membatasi entri aktif hingga `max_entries` (mengalami panic jika `< 1`); membersihkan entri yang kedaluwarsa terlebih dahulu, lalu menggusur entri yang paling jarang diakses baru-baru ini. |
| `len` / `is_empty` | `fn len(&self) -> Int` / `fn is_empty(&self) -> Bool` | Mengklaim ulang entri yang kedaluwarsa dan mengembalikan jumlah aktif saat ini. |
| `capacity` | `fn capacity(&self) -> Maybe<Int>` | Mengembalikan `Maybe.Some(cap)` bila terbatas atau `Maybe.None` bila tidak terbatas. |
| `purge_expired` | `fn purge_expired(&self) -> Int` | Segera menghapus semua entri yang kedaluwarsa dan mengembalikan jumlah yang diklaim ulang. |
| `clear` | `fn clear(&self)` | Menghapus semua entri yang tersimpan. |

`MemoryCache` mempertahankan varian `CacheValue` secara persis (`Bytes`, `TextValue`, `Counter`, `StringSet`). Memanggil `incr_by` pada entri aktif non-`Counter` mengembalikan `CacheError.TypeMismatch { expected: "Counter", found }`, sedangkan memanggil `set_if_absent` pada kunci yang kedaluwarsa memperlakukannya sebagai tidak ada dan berhasil.

## Adaptor Redis (`core.cache.adapters.redis`) {#redis-adapter-core-cache-adapters-redis}

| Item | Tanda tangan | Deskripsi |
| --- | --- | --- |
| `RedisCacheAdapter` | `@derive(Debug)` *(privat `inner: RedisClient`)* | Implementasi `CacheBackend` yang mendelegasikan ke `core.redis.commands`. |
| `from_client` | `fn from_client(client: RedisClient) -> RedisCacheAdapter` | Membungkus `RedisClient` yang sudah terhubung. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>` | Terhubung melalui `core.redis.connect_url(url).await` dan membungkus dalam `RedisCacheAdapter`. |
| `RedisCacheAdapter.client` | `fn client(&self) -> &RedisClient` | Meminjam `RedisClient` yang mendasarinya untuk perintah di luar `CacheBackend` (set, hash, sorted set, stream, pub/sub, skrip Lua). |

### Kesetiaan nilai Redis dan catatan {#redis-value-fidelity-and-caveats}

- **Penyandian nilai:** `set` dan `set_if_absent` menyimpan `Bytes`, `TextValue` (UTF-8), dan `Counter` (teks desimal) sebagai nilai string Redis. `get` dan `mget` selalu mengembalikan `CacheValue.Bytes`; gunakan `get_text` untuk mendekode string UTF-8 secara transparan.
- **Penolakan `StringSet`:** Meneruskan `CacheValue.StringSet` ke `RedisCacheAdapter.set` atau `set_if_absent` mengembalikan `CacheError.Encoding`. Gunakan `adapter.client()` bersama `core.redis.commands.sadd` / `smembers` untuk set Redis natif.
- **TTL non-atomik pada `set_if_absent`:** `RedisCacheAdapter.set_if_absent` menerbitkan `SET ... NX` diikuti oleh `PEXPIRE` ketika `ttl` terbatas (dua perintah Redis alih-alih satu `SET ... NX PX` atomik). Jika koneksi terputus di antara kedua perintah, kunci dapat bertahan tanpa TTL.
- **Pemetaan galat:** `RedisError.NotFound`, `Network`, dan `TypeMismatch { expected, found }` dipetakan 1-ke-1; `Auth`, `InvalidReply`, `RedirectLoop`, dan `Backend` dipetakan ke `CacheError.Backend`.

### Akuisisi sewa terdistribusi dan pencarian batch {#distributed-lease-acquisition-and-batch-lookups}

`set_if_absent` dan `mget` mendukung akuisisi sewa (*lease*) sederhana dan pembacaan batch terhadap `CacheBackend` mana pun:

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

## Semantik konkurensi dan memori {#concurrency-and-memory-semantics}

- **Akses bersama:** `RedisCacheAdapter` mendelegasikan ke `RedisClient`, yang menjaga pool koneksi TCP menganggur di balik `RwLock` dan membatasi permintaan dalam-penerbangan konkuren dengan `Semaphore`. Semua metode `CacheBackend` menerima `&self`, memungkinkan penggunaan konkuren bersama di seluruh tugas asinkron.
- **Masukan pinjaman:** Kunci (`&Text`), nilai (`&CacheValue`), dan masa kedaluwarsa (`&CacheTtl`) diteruskan melalui referensi terperiksa CBGR sehingga pemanggilan yang gagal atau pencarian hanya-baca menghindari transfer kepemilikan yang tidak perlu.

## Status {#status}

| Berkas | Status | Catatan |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Hanya ekspor ulang akar. |
| `types.vr` | **regression-only** | [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) — cakupan `CacheValue`, `CacheTtl`, `CacheError`, dan `Display`. |
| `adapters/memory.vr` | **partial** | [core-tests/cache/memory](https://github.com/verum-lang/verum/tree/main/core-tests/cache/memory) — cakupan interpreter atas kedelapan metode `CacheBackend`, penggusuran LRU, kedaluwarsa TTL, pembantu asinkron bertipe, `Send`/`Sync`, dan `CacheError: Clone`. |
| `adapters/redis.vr` | **undocumented** | Adaptor tipis yang mendelegasikan ke `core.redis`. |

## Kontrak adaptor untuk backend baru {#adapter-contract-for-new-backends}

1. Tambahkan `core/cache/adapters/<name>.vr` dan implementasikan `CacheBackend`.
2. Delegasikan protokol wire, pooling, dan percobaan ulang ke modul penyimpanan yang mendasarinya alih-alih menduplikasi logika transpor di dalam adaptor.
3. Petakan galat penyimpanan ke `CacheError` tanpa kehilangan nama bidang `TypeMismatch` atau menelan kegagalan.
4. Tambahkan rangkaian regresi di bawah `core-tests/cache/<name>/` yang menguji kedelapan metode protokol terhadap stub backend.

## Lihat juga {#see-also}

- [`core.redis`](/id/docs/stdlib/redis) — klien Redis lengkap, perintah bertipe, stream, transaksi, dan skrip Lua.
- [`core.storage`](/id/docs/stdlib/storage) — protokol penyimpanan objek abstrak.
- [`core.search`](/id/docs/stdlib/search) — protokol indeks pencarian abstrak.
- [`core.async`](/id/docs/stdlib/async) — model eksekusi asinkron yang digunakan oleh `CacheBackend`.
