---
sidebar_position: 12
title: "Belirlenimli Benzetim Testi"
description: "Weft sunucuları için tohumlanmış saat, belirlenimli PRNG, hata enjeksiyonlu ağ olay akışı, belirlenimli görev zamanlayıcıları ve değişmez denetleyicisi."
status: partial
status_detail: "core-tests/net/weft/dst yorumlayıcı altında geçer ve TestClock ilerlemesi, SeededRng deterministik yeniden oynatma ile SimNetworkConfig oluşturucularını kapsar; tam çok görevli simülasyon yürütmesi ve yerel AOT denkliği ayrı doğrulama gerektirir."
locale: "tr"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "12e0652e5b161db1"
slug: "/tr/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

`core.net.weft.dst`, protokol ve sunucu mantığının yeniden üretilebilir zaman,
rastgelelik, hata enjeksiyonu ve görev serpiştirmesi altında sınanabilmesi için
Belirlenimli Benzetim Testi (DST) yapı taşları sağlar.

## Hızlı başlangıç {#quick-start}

Tohumlanmış bir `TestClock` saatini ilerletin ve aynı tohuma sahip iki `SeededRng` örneğinin özdeş çekimler ürettiğini doğrulayın:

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

## Neden DST {#why-dst}

Birim testleri öngörülen senaryoları kapsarken, tohumlanmış benzetim nadir
serpiştirmeleri keşfeder:

- Eşzamanlı alt görev arızaları altında gözetmen (supervisor) yeniden başlatma sırası.
- Duraklamış aşağı akış eşleriyle etkileşen iptal ek süresi (grace) dolumu.
- Yüksek geliş hızları ve yavaş yukarı akışlar altında geri basınç doyumu.
- Boşta kalma zaman aşımları ve eş sıfırlamalarıyla yarışan bağlantı havuzu tahliyesi.

`core.net.weft.dst` dört belirsizlik kaynağını tohumlanmış ilkellerle değiştirir:

1. **Zaman** — `TestClock` nanosaniye cinsinden belirlenimli olarak ilerler.
2. **Rastgelelik** — `SeededRng` yeniden üretilebilir tamsayı ve yazı-tura dizileri üretir.
3. **Ağ hataları** — `SimNetworkConfig` + `NetworkEventStream` yeniden üretilebilir paket kaybı, yeniden sıralama, bölünme (`until_ms: 500`) ve seğirmeli (jittered) gecikme olayları yayar (özel test düzenekleri için `NetworkEvent` üzerinde `NoEvent`, `LatencySpike` ve `PeerReset` varyantları da tanımlıdır).
4. **Zamanlama** — `TaskSchedule` (`RoundRobinSchedule`, `RandomSchedule`) çalıştırılabilir görev yoklama sırasını denetler.

## `TestClock` {#testclock}

```verum
// `Clone` uygular.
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
// `Clone` uygular.
public type SeededRng is { /* opak */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, bound: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Tek bir tohum çalıştırmalar ve platformlar arasında aynı diziyi üretir.

## `NetworkEvent`, `SimNetworkConfig` ve `NetworkEventStream` {#networkevent-simnetworkconfig-and-networkeventstream}

```verum
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss
    | Reorder
    | LatencySpike(Duration)
    | PeerPartition { until_ms: Int } // `until_ms`, `core.net.weft.dst` dışında özeldir
    | PeerReset;

// Binde tam sayıları (1000'de parça), platformlar arası kayan nokta kaymasını önler.
// Tüm alanlar özeldir; oluşturucular aracılığıyla kurun ve yapılandırın. `Clone` uygular.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;   // 100 us gecikme, 0 kayıp/yeniden sıralama/bölünme
    public fn chaos() -> SimNetworkConfig;     // %0,5 kayıp, 1 ms gecikme, %1 yeniden sıralama, %0,1 bölünme
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_mean_latency_us(self, us: Int) -> SimNetworkConfig;
    public fn with_reorder_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_partition_permille(self, permille: Int) -> SimNetworkConfig;
}

// Alanlar özeldir; `NetworkEventStream.new(...)` aracılığıyla oluşturun.
public type NetworkEventStream is {
    config: SimNetworkConfig,
    rng:    SeededRng,
};

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

Weft'in `SimNetworkConfig` türünün `core.net.quic.transport.SimNetwork` (bellek içi QUIC UDP datagram benzetimcisi) türünden ayrı olduğunu unutmayın.

## Belirlenimli zamanlayıcılar (`TaskSchedule`) {#deterministic-schedulers-taskschedule}

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, n_ready: Int) -> Int;
};

// Her iki tür de `TaskSchedule` uygular; alanlar özeldir.
public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
}
```

## `SimConfig` ve `WeftSimulator` {#simconfig-and-weftsimulator}

```verum
// Alanlar özeldir; `SimConfig` değerini `WeftSimulator.new(...)` içine geçirin ve
// klonlanmış tutamaçları `sim.clock()` ile `sim.rng()` üzerinden okuyun.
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

`SimConfig`, `clock`, `rng` ve `network` alanlarını özel olarak tutar (`scheduler` alanı yoktur; `RoundRobinSchedule` veya `RandomSchedule` örneklerini ayrı oluşturun). `WeftSimulator` çağıran güdümlüdür: sanal zamanı `advance(by)` ile ilerletin, `check(|| ...)` işlevine geçirilen sıfır argümanlı kapanışlarla değişmezleri kaydedin ve sonunda `sim.invariants_ok()` doğrulayın.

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

## Standart özellik adları {#standard-property-names}

`core.net.weft.dst` test raporlaması için kanonik özellik tanımlayıcılarını dışa aktarır:

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text = "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text = "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text = "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

## DST ve canlı kaos mühendisliği {#dst-vs-live-chaos-engineering}

| Yön | Canlı kaos testi | Belirlenimli benzetim (`dst`) |
| --- | --- | --- |
| Saat hızı | Gerçek duvar saati | Sanal `TestClock` (kat kat daha hızlı) |
| Yeniden üretilebilirlik | Belirlenimsiz | Tek bir `UInt64` tohumundan bit düzeyinde birebir yeniden oynatma |
| Kaynak ayak izi | Çok düğümlü küme | Tek süreç |
| Birincil değer | İşletimsel ve altyapı doğrulaması | Protokol, eşzamanlılık ve durum makinesi değişmezleri |

## Bilinen sınırlamalar {#known-limitations}

- Otomatik karşı-örnek küçültme (shrinking) ve dağıtılmış tohum çalıştırıcısı orkestrasyonu `core.net.weft.dst` içinde uygulanmamıştır; çağıranlar benzetim döngülerini doğrudan yürütür ve başarısız tohumları kaydeder.

## Ayrıca bkz. {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Dinleyici](./listener)
- [Geri basınç ve yük atma](./backpressure)
