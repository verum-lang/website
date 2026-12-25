---
sidebar_position: 7
title: cache
description: "Subsistem cache abstrak — protokol CacheBackend, model nilai dan galat, pembantu bertipe, dan adaptor Redis."
status: regression-only
locale: "id"
canonicalId: "stdlib/cache"
canonicalSha256: "6f8fbade8891458c"
slug: "/id/docs/stdlib/cache"
---

# `core.cache` — Subsistem cache abstrak {#core-cache-abstract-cache-subsystem}

`core.cache` menyediakan antarmuka cache yang agnostik terhadap backend. Konsumen
memprogram terhadap protokol `CacheBackend` dan memilih adaptor konkret
(saat ini `RedisCacheAdapter` di atas `core.redis`) pada waktu konstruksi.

Hal ini memisahkan *apa* yang Anda simpan dalam cache (permukaan protokol) dari *di mana*
ia berada (implementasi backend), sehingga kode pemanggil tetap independen
terhadap penyimpanan tertentu.

## Tata letak {#layout}

| Berkas | Isi |
|---|---|
| `mod.vr` | Ekspor ulang publik (`CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, pembantu bertipe) |
| `types.vr` | Protokol `CacheBackend`, model nilai/TTL/galat, dan fungsi pembantu generik |
| `adapters/mod.vr` | Payung modul adaptor |
| `adapters/redis.vr` | `RedisCacheAdapter` di atas `core.redis` |

Disiplin komposisi: adaptor tidak mengimplementasikan ulang urusan
tingkat protokol. Mereka mendelegasikan ke subsistem serbaguna yang mendasarinya
(seperti `core.redis` untuk Redis) dan hanya mengekspos permukaan berbentuk
`CacheBackend`. Backend tambahan ditempatkan di bawah `core/cache/adapters/<name>.vr`
tanpa memerlukan perubahan pada pemanggil.

## Model nilai {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // muatan bita mentah
    | TextValue(Text)                // string UTF-8 (biasanya JSON)
    | Counter(Int)                   // penghitung monoton — atomik INCR/DECR
    | StringSet(List<Text>);         // himpunan string (penandaan / grup invalidasi)

@derive(Eq, Debug)
public type CacheTtl is
    | Persistent                     // tanpa kedaluwarsa
    | Seconds(Int { >= 1 })          // kedaluwarsa setelah N detik
    | Millis(Int { >= 1 });          // presisi sub-detik

implement Clone for CacheTtl {
    fn clone(&self) -> Self { *self }
}
```

`core.cache` juga mengekspor tiga pembantu inspeksi nilai/TTL:

- `cache_value_kind(&CacheValue) -> Text` — mengembalikan `"Bytes"`, `"TextValue"`,
  `"Counter"`, atau `"StringSet"`.
- `ttl_to_seconds(&CacheTtl) -> Maybe<Int>` — mengembalikan `Maybe.None` untuk
  `Persistent`, membulatkan `Millis` ke atas menjadi detik penuh melalui `(ms + 999) / 1000`.
- `ttl_to_millis(&CacheTtl) -> Maybe<Int>` — mengembalikan `Maybe.None` untuk
  `Persistent` atau durasi milidetik untuk selainnya.

Catatan fidelitas backend: pada `RedisCacheAdapter`, `set` menyandikan `Bytes`,
`TextValue` (UTF-8), dan `Counter` (teks desimal) menjadi nilai string Redis, serta
`get` / `mget` mengembalikan nilai tersimpan sebagai `CacheValue.Bytes`. Meneruskan
`CacheValue.StringSet` ke `RedisCacheAdapter.set` atau `set_if_absent` mengembalikan
`CacheError.Encoding`; gunakan `core.redis.commands.sadd` secara langsung untuk set Redis.

## Model galat {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // kunci tidak ada atau kedaluwarsa
    | Network(Text)                                          // keterjangkauan backend
    | Encoding(Text)                                         // serialisasi / deserialisasi
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // nilai melebihi batas backend
    | InvalidKey(Text)                                       // kunci melanggar batasan backend
    | Backend(Text);                                         // kegagalan khusus-backend umum
```

Backend melaporkan tipe yang diminta dan yang tersimpan dalam bidang publik `expected` dan
`found` milik `CacheError.TypeMismatch`. `RedisCacheAdapter` mengonversi
`RedisError.TypeMismatch` dengan mempertahankan kedua bidangnya, memetakan `NotFound` dan
`Network` secara langsung, serta membungkus kegagalan `Auth`, `InvalidReply`, `RedirectLoop`, dan
`Backend` ke dalam `CacheError.Backend`.

`Display` dan `Debug` memformat setiap varian untuk pencatatan log.

## Protokol CacheBackend {#cachebackend-protocol}

Setiap backend konkret mengimplementasikan delapan primitif `async` berikut:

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

| Primitif | Tujuan |
|---|---|
| `get(&self, key)` | Ambil nilai berdasarkan kunci; `Maybe.None` jika tidak ada atau kedaluwarsa |
| `set(&self, key, value, ttl)` | Simpan nilai dengan TTL; menggantikan entri yang ada |
| `set_if_absent(&self, key, value, ttl)` | Simpan hanya jika kunci belum ada; mengembalikan `true` saat tersimpan |
| `delete(&self, key)` | Hapus kunci; mengembalikan jumlah kunci yang dihapus (`0` atau `1`) |
| `mget(&self, keys)` | Ambil beberapa kunci; mengembalikan satu entri per kunci sesuai urutan permintaan |
| `incr_by(&self, key, delta)` | Penambahan penghitung atomik; membuat pada `0` jika belum ada |
| `expire(&self, key, ttl)` | Perbarui TTL (`Persistent` menghapus kedaluwarsa); `false` jika kunci tidak ada |
| `ping(&self)` | Perjalanan bolak-balik pemeriksaan kesehatan |

Operasi tingkat lebih tinggi disediakan sebagai fungsi `async` generik mandiri di
`core.cache` (alih-alih metode bawaan protokol):

- `get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>`
- `get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>`
- `set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>`
- `set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>`
- `get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` (melakukan `get` diikuti `delete` bila ada)

Bangun `RedisCacheAdapter` (`core.cache.adapters.redis`) dengan
`from_client(client: RedisClient)` atau
`connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>`.
Perhatikan bahwa `RedisCacheAdapter.set_if_absent` memanggil `set_nx` diikuti `pexpire`
ketika TTL berhingga diminta (dua perintah Redis alih-alih satu perintah
`SET ... NX PX`).

## Status {#status}

| Berkas | Status | Catatan |
|---|---|---|
| `mod.vr` | **belum didokumentasikan** | Hanya ekspor ulang |
| `types.vr` | **hanya regresi** | Protokol, model nilai/galat, dan pembantu — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **belum didokumentasikan** | Mendelegasikan ke `core.redis` |

## Kontrak adaptor untuk backend baru {#adapter-contract-for-new-backends}

Untuk menambahkan backend `XYZ`:

1. Tambahkan `core/cache/adapters/xyz.vr`.
2. Implementasikan `CacheBackend` untuk `XyzAdapter`.
3. Delegasikan ke `core.xyz` (subsistem serbaguna) untuk urusan tingkat
   protokol — pengumpulan koneksi, percobaan ulang, penyuntingan.
4. Sediakan hanya metode-metode berbentuk `CacheBackend`.
5. Tambahkan uji regresi di bawah `core-tests/cache/xyz/` yang menguji
   seluruh himpunan primitif terhadap stub backend.

Protokol `CacheBackend` adalah batasnya: pemanggil tetap terlepas dari
adaptor yang dipilih, dan setiap adaptor tetap berfokus pada menerjemahkan pemanggilan
`CacheBackend` ke klien yang mendasarinya.
