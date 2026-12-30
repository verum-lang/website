---
sidebar_position: 10
title: "Tekanan balik & pelepasan beban"
description: "ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (admisi waktu tinggal), dan WfqLayer yang adil bagi penyewa."
status: partial
status_detail: "core-tests/net/weft/backpressure lulus di bawah interpreter, mencakup pengurasan burst RateLimitLayer, LoadShedLayer, CoDelLayer, ConcurrencyLimitLayer, dan WfqLayer; AdaptiveConcurrencyLayer dan paritas AOT native memerlukan validasi terpisah."
locale: "id"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "3674ea7b9e025613"
slug: "/id/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` & `core.net.weft.adaptive` {#core-net-weft-backpressure-core-net-weft-adaptive}

Weft menegakkan tekanan balik yang eksplisit dan bertipe di tiga sumbu:

| Sumbu | Lapisan | Mekanisme |
| --- | --- | --- |
| 1. Middleware admisi | `core.net.weft.{backpressure, adaptive}` | `WeftError.Overloaded` gagal-cepat (HTTP 503) melalui semafor, bucket token CAS, batas Vegas, gerbang tinggal CoDel, atau WFQ penyewa |
| 2. Kesiapan layanan & antrean terbatas | `core.net.weft.service`, `core.async` | `Service.poll_ready` / `Permit` affine dan kanal terbatas |
| 3. Kontrol aliran transpor | `core.net.{tcp, http2, quic}` | Jendela terima TCP, `WINDOW_UPDATE` HTTP/2, kredit stream/koneksi QUIC |

`ConcurrencyLimitLayer`, `RateLimitLayer`, `CoDelLayer`, `WfqLayer`, dan `AdaptiveConcurrencyLayer` mengimplementasikan `Layer<H>` untuk `H: Handler` dengan `H.Error: From<WeftError>`, menolak lalu lintas berlebih dengan `WeftError.Overloaded` (`WeftErrorCategory.ErrTransient`, HTTP `503 Service Unavailable`). `LoadShedLayer` mengimplementasikan `Layer<H>` untuk sembarang `H: Handler` (tanpa batasan `From<WeftError>`) dan membubuhkan header `retry-after` pada respons `Result.Ok` `503` tanpa memancarkan `WeftError.Overloaded` itu sendiri. Setiap lapisan membungkus `H` ke dalam tipe penangan publiknya masing-masing (`ConcurrencyLimitHandler<H>`, `RateLimitHandler<H>`, `LoadShedHandler<H>`, `AdaptiveConcurrencyHandler<H>`, `CoDelHandler<H>`, `WfqHandler<H>`).

## Mulai cepat {#quick-start}

Uji kontrol admisi `RateLimitLayer`, `LoadShedLayer`, dan Vegas `AdaptiveConcurrencyLayer` secara langsung di memori:

```verum
mount core.net.weft.backpressure.{LoadShedLayer, RateLimitLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};

fn main() {
    let limiter = RateLimitLayer.new(100, 2);
    assert(limiter.try_consume());
    assert(limiter.try_consume());
    assert(!limiter.try_consume());

    let shed = LoadShedLayer.with_retry_after(5);
    assert_eq(shed.retry_after_seconds, 5);
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 64);
    assert_eq(vegas.current_limit(), 16);
    assert_eq(vegas.current_inflight(), 0);
    print(f"weft backpressure ok: limit={vegas.current_limit()}, inflight={vegas.current_inflight()}\n");
}
```

## `ConcurrencyLimitLayer` {#concurrencylimitlayer}

Menegakkan batas keras atas pemanggilan `handle` yang berjalan bersamaan
menggunakan `core.sync.Semaphore`:

```verum
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> }; // bidang privat

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

`ConcurrencyLimitHandler.handle` memanggil `permits.try_acquire_guard()`
non-pemblokiran. Ketika izin habis, ia gagal cepat dengan
`WeftError.Overloaded` alih-alih mengantre tanpa batas. Penjaga semafor
dilepaskan secara otomatis saat penangan dalam selesai.

## `RateLimitLayer` {#ratelimitlayer}

Pembatas laju bucket-token atomik bebas-kunci yang dibagikan di seluruh
permintaan konkuren:

```verum
public type RateLimitLayer is { state: Shared<TokenBucket> }; // bidang privat (`TokenBucket` bersifat internal)

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
    public fn try_consume(&self) -> Bool;
}
```

- Menyimpan cadangan sub-token (`tokens * 1000`) dan mengisi ulang melalui perulangan CAS menggunakan `MemoryOrdering.AcqRel` / `Acquire` sehingga penarikan konkuren tidak pernah hilang saat pengisian ulang.
- Ketika `try_consume()` mengembalikan `false`, `RateLimitHandler` gagal cepat dengan `WeftError.Overloaded`.
- Utamakan `RateLimitLayer` daripada `core.net.proxy.rate_limit.TokenBucket` (yang berpemilik-tunggal `&mut self`) kapan pun pembatas dibagikan di seluruh tugas penangan.

## `LoadShedLayer` {#loadshedlayer}

Membubuhkan header respons `retry-after` (dalam detik) pada respons HTTP `503`
`Result.Ok` yang dipancarkan oleh penangan hilir (nilai `Result.Err` diteruskan
tanpa perubahan):

```verum
public type LoadShedLayer is {
    public retry_after_seconds: Int,
};

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // konstruktor inheren (1 detik)
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

## `AdaptiveConcurrencyLayer` (Vegas) {#adaptiveconcurrencylayer-vegas}

Batas konkurensi yang menyetel sendiri di `core.net.weft.adaptive` berdasarkan
algoritma kemacetan TCP Vegas:

```verum
public type AdaptiveConcurrencyLayer is { /* opak */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas(initial: Int, min_limit: Int, max_limit: Int) -> AdaptiveConcurrencyLayer;
    public fn default() -> AdaptiveConcurrencyLayer;
    public fn current_limit(&self) -> Int;
    public fn current_inflight(&self) -> Int;
}
```

Melacak RTT minimum teramati terhadap RTT saat ini: ketika latensi naik
(menandakan pengantrean hilir), ia menyempitkan batas konkurensi menuju
`min_limit`; ketika latensi tetap dekat minimum, ia melebarkannya menuju
`max_limit`.

## `CoDelLayer` — admisi waktu tinggal (RFC 8289) {#codellayer-sojourn-time-admission-rfc-8289}

Kontrol admisi Controlled Delay lapisan-aplikasi:

```verum
// Semua bidang bersifat privat (`CoDelState` bersifat internal).
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // target 5 ms, interval 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
    public fn should_drop(&self, sojourn_ms: Int) -> Bool;
}
```

- `CoDelHandler` membaca `x-weft-submitted-at` (dibubuhkan oleh `core.net.weft.connection.serve_http1` dan `core.net.weft.http3`) untuk menghitung waktu tinggal dalam milidetik.
- Melacak waktu tinggal minimum yang diamati pada setiap jendela geser `interval_ms`. Ketika minimum jendela melampaui `target_ms`, CoDel masuk ke mode pembuangan (dropping) dan menolak permintaan dengan `WeftError.Overloaded` pada selang kendali sub-linear `interval_ms / sqrt(drop_count)` hingga minimum jendela kembali ke atau di bawah `target_ms`.

## `WfqLayer` — deficit round-robin yang adil bagi penyewa {#wfqlayer-tenant-fair-deficit-round-robin}

`WfqLayer` menyediakan admisi deficit-round-robin O(1) lintas penyewa:

```verum
implement WfqLayer {
    public fn new() -> WfqLayer;                             // kuanta bawaan 1000 us
    public fn with_quantum_us(quantum: Int) -> WfqLayer;
    public fn register_tenant(&self, name: Text, weight: Int);
    public fn admit(&self, tenant: &Text, cost_us: Int) -> Bool;
}
```

- `register_tenant(name, weight)` menerima `Text` yang dimiliki dan menambahkan atau memperbarui bobot positif penyewa sambil mempertahankan saldo defisit terakumulasinya.
- `admit(&tenant, cost_us)` meminjam `&Text`, mengkreditkan `quantum_us * weight`, dan menerima permintaan jika saldo mencukupi `cost_us` positif, memotong `cost_us` dalam satu pembaruan CAS atomik. Biaya non-positif ditolak.
- `WfqHandler` membaca `x-weft-tenant` (bawaan ke `_default`; penyewa tak terdaftar dengan biaya positif lolos bila tidak ada slot `_default` terdaftar) dan `x-weft-cost-us` (bawaan ke `quantum_us`), mengembalikan `WeftError.Overloaded` saat ditolak.

## Contoh komposisi {#composition-example}

Teruskan setiap lapisan **berdasarkan referensi** (`&layer`) ke
`ServiceBuilder.layer`. Perhatikan bahwa `LoadShedLayer` hanya membubuhkan
`retry-after` pada respons `Result.Ok` `503`; `Result.Err(WeftError.Overloaded)`
yang dikembalikan oleh `WfqLayer`, `CoDelLayer`, atau `AdaptiveConcurrencyLayer`
diteruskan melalui `LoadShedHandler` tanpa perubahan kecuali dirender menjadi
`Response` terlebih dahulu:

```verum
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.backpressure.{WfqLayer, CoDelLayer, LoadShedLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};
mount core.net.weft.handler.{Handler};
mount core.net.weft.error.{WeftError};

fn wrap_edge<H: Handler<Error = WeftError>>(handler: H) {
    let wfq = WfqLayer.new();
    wfq.register_tenant("gold", 4);
    wfq.register_tenant("_default", 1);

    let codel = CoDelLayer.new();
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 256);
    let shed = LoadShedLayer.with_retry_after(2);

    // Urutan eksekusi masuk: shed -> vegas -> codel -> wfq -> handler.
    let _svc = ServiceBuilder.new(handler)
        .layer(&wfq)
        .layer(&codel)
        .layer(&vegas)
        .layer(&shed)
        .build();
}
```

## `select biased` dalam perulangan penangan kustom {#select-biased-in-custom-handler-loops}

Saat menulis perulangan kejadian berprioritas kustom, `select biased` melakukan
polling lengan dalam urutan deklarasi (`select` biasa mengacak lengan yang siap
demi keadilan):

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    _ = sleep_ms(100).await => continue,
}
```

## Keterbatasan yang diketahui {#known-limitations}

- Pelepasan beban sadar-prioritas melalui header permintaan belum diimplementasikan di `LoadShedLayer` (semua permintaan diperlakukan seragam).
- Preemption SLA lintas-penyewa tidak diimplementasikan di `WfqLayer`.

## Lihat juga {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — alur HTTP/1.1](./connection)
- [Model galat](./error)
- [`core.net.proxy`](/id/docs/stdlib/proxy) — pembatas laju mandiri, pemutus sirkuit, dan anggaran percobaan ulang.
