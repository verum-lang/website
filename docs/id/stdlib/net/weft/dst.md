---
sidebar_position: 12
title: "Pengujian Simulasi Deterministik"
description: "Rekayasa kualitas kelas TigerBeetle. Jam berbenih, RNG, jaringan tersimulasi dengan injeksi kekacauan, pemutaran ulang persis-bit dari satu benih tunggal. Menangkap bug logika yang tidak dapat ditangkap pengujian unit."
locale: "id"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "ddb3bb8d62d7b2eb"
slug: "/id/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

Pengujian Simulasi Deterministik (DST) adalah mekanisme kualitas yang sering
diremehkan di balik VOPR 1000-core milik TigerBeetle yang menjalankan 2 milenium
simulasi per hari, jumlah bug lolos ke pelanggan mendekati nol pada FoundationDB,
dan hypervisor deterministik komersial milik Antithesis.

Untuk kerangka kerja yang dapat diverifikasi secara konstruksi seperti Weft, SMT menangkap
bug implementasi dan DST menangkap bug logika dalam spesifikasi.

Sumber: `core/net/weft/dst.vr`.

## Mengapa DST? {#why-dst}

Pengujian unit membuktikan implementasi cocok dengan spesifikasi pada kasus-kasus
yang terpikirkan untuk ditulis oleh penulis pengujian. Pengujian unit melewatkan:

- Kondisi balapan di pohon supervisor (OneForAll memulai ulang
  anak dalam urutan yang "salah" di bawah kegagalan simultan).
- Kebocoran tugas ketika masa tenggang pembatalan habis di bawah latensi
  kekacauan.
- OOM di jalur tekanan balik ketika hulu sangat lambat dan
  laju kedatangan sangat tinggi.
- Inkonsistensi dalam penggunaan ulang pool koneksi di bawah batas waktu
  dan penutupan simultan.

DST menggantikan tiga sumber ketidakdeterministikan dengan alternatif
berbenih:

1. **Waktu** — `TestClock` mengembalikan waktu simulasi, bukan jam dinding.
2. **Keacakan** — `SeededRng` memberi umpan setiap konsumen acak (jitter LB,
   backoff, pilihan sub-protokol, keputusan HPACK).
3. **Jaringan** — `SimNetwork` menukar `TcpStream` dengan pipa
   tersimulasi dengan kenop injeksi untuk latensi, pembuangan paket, pengurutan ulang, partisi.

Ditambah `TaskSchedule` yang memaksa setiap urutan peristiwa poll / yield agar
cocok dengan penyisipan berbenih — dua benih identik mereproduksi
eksekusi yang persis sama hingga ke bit-nya.

## `TestClock` — waktu berbenih {#testclock-seeded-time}

```verum
public type TestClock is { /* buram */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, by: Duration);
    public fn now_ns(&self) -> Int;
}
```

Di dalam pengujian DST, setiap pemanggilan `Instant.now()` mengembalikan waktu
simulasi. `TestClock.advance` memajukan simulasi, memicu
pewaktu mana pun yang tenggat waktunya berada dalam jendela kemajuan.

```verum
let clk = TestClock.seeded(0x1234abcd);
clk.advance(Duration.from_millis(250));
assert(clk.now_ns() == 250_000_000);
```

## `SeededRng` — keacakan deterministik {#seededrng-deterministic-randomness}

```verum
public type SeededRng is { /* buram */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, max: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Jaminan reproduktifitas: benih yang sama menghasilkan aliran byte yang sama
lintas eksekusi, build, dan platform. Simulator menggunakan satu
instans RNG tunggal dan meneruskannya melalui setiap konsumen, sehingga urutan
konsumsi acak merupakan bagian dari jadwal deterministik.

## `NetworkEvent` — primitif kekacauan {#networkevent-chaos-primitives}

```verum
// Sebuah peristiwa adalah apa yang terjadi pada SATU operasi, bukan aturan dengan
// probabilitas terlampir — probabilitasnya berada di SimNetworkConfig dan
// alirannya sudah melempar dadunya.
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss                      // buang pengiriman atau penerimaan ini
    | Reorder                         // tukar dengan op tertunda berikutnya
    | LatencySpike(Duration)          // penundaan panjang sekali jalan
    | PeerPartition { until_ms: Int } // partisi penuh dari rekan
    | PeerReset;                      // paksa RST dari rekan
```

`PacketLoss` dan `Reorder` tidak membawa apa-apa: pada saat peristiwa ada,
dadu sudah dilempar untuk operasi ini. `PeerPartition` mengisolasi
rekan hingga tenggat waktu daripada membagi himpunan titik akhir bernama —
simulator memodelkan satu koneksi, sehingga tidak ada daftar `side_a` / `side_b`.

Peristiwa jaringan dialirkan ke dalam simulator. Simulator
menerapkannya pada byte yang tersedia secara berurutan, secara deterministik.

```verum
// Bilangan bulat per-mil, bukan laju Float: simulator deterministik yang
// menerima benih tidak boleh membandingkan float untuk memutuskan apakah akan membuang.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;    // tenang: 100 us, tanpa kehilangan
    public fn chaos() -> SimNetworkConfig {
        SimNetworkConfig {
            packet_loss_permille: 5,      // 0.5%
            mean_latency_us: 1_000,       // 1 ms
            reorder_permille: 10,         // 1%
            partition_permille: 1,        // 0.1%
        }
    }
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
}

public type NetworkEventStream is { /* buram */ };

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

## Penjadwal {#schedulers}

`TaskSchedule` mendefinisikan tugas mana yang mendapat slot `poll` berikutnya:

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, ready_count: Int) -> Int;
};

public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
    public fn pick_next(&self, ready_count: Int) -> Int;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
    public fn pick_next(&self, ready_count: Int) -> Int;
}
```

Pengujian dapat memilih jadwal (round-robin untuk keadilan, acak untuk
kekacauan) ditambah benih untuk menggerakkan seluruh penyisipan.

## `WeftSimulator` — titik masuk {#weftsimulator-the-entry-point}

```verum
// Tidak ada bidang `scheduler` — determinisme berasal dari jam dan rng
// berbenih, dan tidak ada TaskSchedule untuk diserahkan.
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;        // jaringan tenang
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;  // jaringan kekacauan
}

public type WeftSimulator is { /* buram */ };

implement WeftSimulator {
    public fn new(cfg: SimConfig) -> WeftSimulator;
    public fn run<App>(app: App);                        // jalankan aplikasi pengguna di dalam sim
    public fn advance(&self, by: Duration);              // langkahkan simulasi
    public fn check<F>(&self, predicate: F);             // catat properti untuk diperiksa
    public fn invariants_ok(&self) -> Bool;              // seluruh pemeriksaan bertahan sepanjang waktu
    public fn assert_invariant<F>(&self, predicate: F);  // asersi sekali jalan
}
```

## Pola pengujian properti {#property-test-pattern}

```verum
@test(dst, seed = 0x1234abcd, iterations = 1_000_000)
async fn property_no_connection_leak(
    events: Gen<List<NetworkEvent>>,
    schedule: Gen<TaskSchedule>,
) {
    // `SimConfig` memiliki tepat tiga bidang — clock, rng, network — dan
    // satu benih menggerakkan ketiganya, yang membuat eksekusi dapat diputar ulang:
    let sim = WeftSimulator.new(SimConfig.from_seed(seed));
    // ...atau `SimConfig.chaos_from_seed(seed)` untuk prasetel kehilangan + latensi +
    // pengurutan ulang + partisi. Untuk menyetelnya secara manual:
    //
    //   SimConfig {
    //       clock:   TestClock.seeded(seed),
    //       rng:     SeededRng.new(seed),
    //       network: SimNetworkConfig.default()
    //                    .with_packet_loss_permille(5)
    //                    .with_mean_latency_us(800)
    //                    .with_reorder_permille(2)
    //                    .with_partition_permille(1),
    //   }
    // Tidak ada `run` dan tidak ada `assert_invariant`. PEMANGGIL yang menggerakkan:
    // `advance(by: Duration)` menggerakkan jam berbenih dan menaikkan penghitung
    // tik, dan `check` mencatat pelanggaran tanpa membatalkan.
    //
    // `check<F: fn() -> Bool>(&self, invariant: F)` menerima klosur
    // NULAR — simulator tidak diserahkan kepadanya, sehingga predikat menutup
    // status apa pun yang dibutuhkannya.
    for _ in range(0, 10_000) {
        step_my_server_app(&sim);
        sim.check(|| my_app_connections_all_properly_closed());
    }

    // `check` hanya MENCATAT; tanyakan di akhir, dan laporkan jumlah tik
    // sehingga benih yang gagal dapat diputar ulang hingga ke langkahnya.
    assert(sim.invariants_ok(), &f"invariant broke after {sim.ticks()} ticks");
}
```

Konfigurasi simulator menggunakan tipe dan metode berikut:

* bidang jaringan menerima **`SimNetworkConfig`**, bukan `SimNetwork`.
  `SimNetwork` adalah tipe berbeda di subsistem berbeda
  (`core/net/quic/transport/abstraction.vr`, simulator datagram
  QUIC) dan tidak memiliki `with_events`. Kenop DST Weft adalah
  `SimNetworkConfig`, dengan prasetel `default()` / `chaos()` dan
  pembangun per dimensi;
* `SimConfig` **tidak memiliki bidang `scheduler`**. Kebijakan penjadwalan adalah
  objek terpisah — `RoundRobinSchedule.new()` atau
  `RandomSchedule.new(rng)` — dan `TaskSchedule` yang dihasilkan diserahkan
  ke eksekusi, bukan ke konfigurasi.

Setiap iterasi:

1. Menghasilkan benih baru.
2. Menghasilkan daftar peristiwa dan jadwal dari benih tersebut.
3. Mem-boot aplikasi server pengguna di dalam simulator.
4. Menggerakkan simulasi hingga selesai (antrean terkuras, tidak ada pewaktu
   tertunda, seluruh tugas yang dimunculkan selesai).
5. Mengevaluasi invarian. Kegagalan mencurahkan benih untuk pemutaran ulang.

## Katalog properti {#property-catalogue}

Modul DST mendaftarkan terlebih dahulu properti normatif kerangka kerja
berdasarkan nama simbolis sehingga gugus CI dapat mengagregasi laju kegagalan:

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text =
    "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text =
    "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text =
    "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

Invarian baru bergabung ke dalam katalog dengan menambahkannya di sini — itulah
langkah "pendaftaran".

## Pemutaran ulang dari benih {#replay-from-seed}

Ketika sebuah properti gagal, simulator mencurahkan:

- benih,
- jejak jadwal,
- aliran peristiwa jaringan,
- cuplikan status akhir.

Pemanggilan kedua dengan benih yang sama mereproduksi kegagalan
persis-bit. Simulator menyertakan fase penyusutan (shrinking) yang secara
deterministik meminimalkan daftar peristiwa sambil tetap mempertahankan
pelanggaran properti.

## Target skala CI {#ci-scale-targets}

Irama yang dimaksudkan:

| Alur | Iterasi | Waktu dinding | Irama |
|---|---|---|---|
| Per-PR | 1.000 benih unik per properti | ~10 menit | Setiap PR |
| Malam | 1.000.000 benih per properti | ~6 jam pada gugus 64-core | Setiap malam |
| Berkelanjutan | tak terbatas, terdistribusi di seluruh gugus 1000-core | Latar belakang 24/7 | Selalu aktif |

Contoh tandingan dikomit ke korpus regresi sehingga build mendatang
menjalankan ulang benih yang rentan gagal terlebih dahulu.

## Perbedaan dari rekayasa kekacauan {#differences-from-chaos-engineering}

| Aspek | Kekacauan nyata (mis. Jepsen) | DST |
|---|---|---|
| Kecepatan | Jam dinding nyata | 1000x lebih cepat (tanpa I/O) |
| Determinisme | Non-deterministik, sulit diputar ulang | Pemutaran ulang persis-bit |
| Biaya sumber daya | Klaster simpul | Proses tunggal |
| Cakupan | Tingkat sistem terdistribusi | Kebenaran proses tunggal |
| Terbaik untuk | Perilaku operasional, latensi dunia nyata | Invarian logika, kondisi balapan |

Keduanya berharga. DST berada di hulu — ia menangkap apa yang dilewatkan pengujian unit
sebelum eksekusi kekacauan apa pun terbuang sia-sia untuk itu.

## Status {#status}

- **Implementasi**: primitif simulator (`TestClock`, `SeededRng`,
  `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`) telah diimplementasikan;
  eksekusi CI multi-simpul terdistribusi, kurasi otomatis korpus per properti,
  dan penyusutan contoh tandingan belum diimplementasikan.
- **Kesesuaian**: pengujian `dst_basic` lulus.

## Dokumentasi terkait {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [Tekanan balik](./backpressure)
