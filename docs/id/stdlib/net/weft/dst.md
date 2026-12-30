---
sidebar_position: 12
title: "Pengujian Simulasi Deterministik"
description: "Jam berbenih, PRNG deterministik, aliran kejadian jaringan dengan injeksi kesalahan, penjadwal tugas deterministik, dan pemeriksa invarian untuk server Weft."
status: partial
status_detail: "core-tests/net/weft/dst lulus di bawah interpreter, mencakup kemajuan TestClock, pemutaran ulang deterministik SeededRng, dan pembangun SimNetworkConfig; eksekusi simulasi multi-tugas penuh dan paritas AOT native memerlukan validasi terpisah."
locale: "id"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "12e0652e5b161db1"
slug: "/id/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

`core.net.weft.dst` menyediakan blok penyusun Pengujian Simulasi Deterministik
(Deterministic Simulation Testing / DST) sehingga logika protokol dan server
dapat diuji di bawah waktu, keacakan, injeksi kesalahan, dan penyisipan
(interleaving) tugas yang dapat direproduksi.

## Mulai cepat {#quick-start}

Majukan `TestClock` berbenih dan verifikasi bahwa dua instans `SeededRng` dengan benih yang sama menghasilkan penarikan yang identik:

```verum
mount core.net.weft.dst.{SeededRng, TestClock};
mount core.time.duration.{Duration};

fn main() {
    let clk = TestClock.seeded(0x1234abcd_u64);
    clk.advance(Duration.from_millis(250));
    assert_eq(clk.now_ns(), 250_000_000);

    let r1 = SeededRng.new(42_u64);
    let r2 = SeededRng.new(42_u64);
    let a = r1.next_u64();
    let b = r2.next_u64();
    assert_eq(a, b);
    print(f"weft dst ok: now_ns={clk.now_ns()}, draw={a}\n");
}
```

## Mengapa DST {#why-dst}

Pengujian unit mencakup skenario yang sudah diantisipasi, sedangkan simulasi
berbenih mengeksplorasi penyisipan yang jarang terjadi:

- Pengurutan mulai ulang supervisor di bawah kegagalan anak secara bersamaan.
- Kedaluwarsa masa tenggang pembatalan yang berinteraksi dengan peer hilir yang macet.
- Penjenuhan tekanan balik di bawah laju kedatangan tinggi dan hulu yang lambat.
- Pengusiran pool koneksi yang berlomba dengan batas waktu menganggur dan reset peer.

`core.net.weft.dst` menggantikan empat sumber ketidakdeterministikan dengan
primitif berbenih:

1. **Waktu** — `TestClock` maju secara deterministik dalam nanodetik.
2. **Keacakan** — `SeededRng` menghasilkan urutan bilangan bulat dan lempar koin yang dapat direproduksi.
3. **Kesalahan jaringan** — `SimNetworkConfig` + `NetworkEventStream` memancarkan kejadian kehilangan paket, pengurutan ulang, partisi (`until_ms: 500`), dan latensi ber-jitter yang dapat direproduksi (varian `NoEvent`, `LatencySpike`, dan `PeerReset` juga didefinisikan pada `NetworkEvent` untuk harness kustom).
4. **Penjadwalan** — `TaskSchedule` (`RoundRobinSchedule`, `RandomSchedule`) mengendalikan urutan polling tugas yang siap dijalankan.

## `TestClock` {#testclock}

```verum
// Mengimplementasikan `Clone`.
public type TestClock is { /* opak */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, delta: Duration);
    public fn now_ns(&self) -> Int;
    public fn as_instant(&self) -> Instant;
}
```

```verum
mount core.net.weft.dst.{TestClock};
mount core.time.duration.{Duration};

fn advance_clock() {
    let clk = TestClock.seeded(0x1234abcd_u64);
    clk.advance(Duration.from_millis(250));
    assert_eq(clk.now_ns(), 250_000_000);
}
```

## `SeededRng` {#seededrng}

```verum
// Mengimplementasikan `Clone`.
public type SeededRng is { /* opak */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, bound: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Satu benih menghasilkan urutan yang sama di berbagai eksekusi dan platform.

## `NetworkEvent`, `SimNetworkConfig`, dan `NetworkEventStream` {#networkevent-simnetworkconfig-and-networkeventstream}

```verum
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss
    | Reorder
    | LatencySpike(Duration)
    | PeerPartition { until_ms: Int } // `until_ms` bersifat privat di luar `core.net.weft.dst`
    | PeerReset;

// Bilangan bulat permil (bagian per 1000) menghindari pergeseran titik kambang lintas platform.
// Semua bidang bersifat privat; konstruksi dan konfigurasi melalui pembangun. Mengimplementasikan `Clone`.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;   // latensi 100 us, 0 kehilangan/pengurutan ulang/partisi
    public fn chaos() -> SimNetworkConfig;     // 0,5% kehilangan, latensi 1 ms, 1% pengurutan ulang, 0,1% partisi
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_mean_latency_us(self, us: Int) -> SimNetworkConfig;
    public fn with_reorder_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_partition_permille(self, permille: Int) -> SimNetworkConfig;
}

// Bidang bersifat privat; konstruksi melalui `NetworkEventStream.new(...)`.
public type NetworkEventStream is {
    config: SimNetworkConfig,
    rng:    SeededRng,
};

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

Perhatikan bahwa `SimNetworkConfig` milik Weft berbeda dari
`core.net.quic.transport.SimNetwork` (simulator datagram UDP QUIC dalam-memori).

## Penjadwal deterministik (`TaskSchedule`) {#deterministic-schedulers-taskschedule}

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, n_ready: Int) -> Int;
};

// Kedua tipe mengimplementasikan `TaskSchedule`; bidang bersifat privat.
public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
}
```

## `SimConfig` dan `WeftSimulator` {#simconfig-and-weftsimulator}

```verum
// Bidang bersifat privat; teruskan `SimConfig` ke `WeftSimulator.new(...)` dan baca
// handle hasil kloning melalui `sim.clock()` dan `sim.rng()`.
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;
}

public type WeftSimulator is { /* opak */ };

implement WeftSimulator {
    public fn new(config: SimConfig) -> WeftSimulator;
    public fn clock(&self) -> TestClock;
    public fn rng(&self) -> SeededRng;
    public fn advance(&self, by: Duration);
    public fn check<F: fn() -> Bool>(&self, invariant: F);
    public fn invariants_ok(&self) -> Bool;
    public fn ticks(&self) -> Int;
}
```

`SimConfig` menyimpan `clock`, `rng`, dan `network` secara privat (tidak ada bidang
`scheduler`; instansiasi `RoundRobinSchedule` atau `RandomSchedule` secara
terpisah). `WeftSimulator` digerakkan oleh pemanggil: majukan waktu virtual
dengan `advance(by)`, catat invarian melalui closure nol-argumen yang diteruskan
ke `check(|| ...)`, dan tegaskan `sim.invariants_ok()` pada akhirnya.

```verum
mount core.net.weft.dst.{
    SimConfig, SimNetworkConfig, WeftSimulator, NetworkEventStream, RandomSchedule,
};
mount core.time.duration.{Duration};

fn run_simulation_seed(seed: UInt64) {
    let cfg = SimConfig.chaos_from_seed(seed);
    let sim = WeftSimulator.new(cfg);
    let events = NetworkEventStream.new(sim.rng(), SimNetworkConfig.chaos());
    let _sched = RandomSchedule.new(sim.rng());

    let mut step = 0;
    while step < 1_000 {
        let _ev = events.next_event();
        sim.advance(Duration.from_millis(1));
        sim.check(|| true);
        step = step + 1;
    }

    assert(sim.invariants_ok(), &f"invariant violated after {sim.ticks()} ticks (seed={seed})");
}
```

## Nama properti standar {#standard-property-names}

`core.net.weft.dst` mengekspor pengenal properti kanonik untuk pelaporan
pengujian:

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text = "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text = "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text = "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

## DST vs rekayasa kekacauan langsung {#dst-vs-live-chaos-engineering}

| Aspek | Pengujian kekacauan langsung | Simulasi deterministik (`dst`) |
| --- | --- | --- |
| Kecepatan jam | Jam dinding nyata | `TestClock` virtual (berlipat kali lebih cepat) |
| Reproduksibilitas | Tidak deterministik | Pemutaran ulang persis-bit dari satu benih `UInt64` |
| Jejak sumber daya | Klaster multi-simpul | Proses tunggal |
| Nilai utama | Validasi operasional dan infrastruktur | Invarian protokol, konkurensi, dan mesin keadaan |

## Keterbatasan yang diketahui {#known-limitations}

- Pengecilan contoh penyangkal otomatis (*counterexample shrinking*) dan orkestrasi pelari-benih terdistribusi tidak diimplementasikan di `core.net.weft.dst`; pemanggil menggerakkan perulangan simulasi secara langsung dan mencatat benih yang gagal.

## Lihat juga {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [Tekanan balik & pelepasan beban](./backpressure)
