---
sidebar_position: 12
title: "Belirlenimli Benzetim Testi"
description: "TigerBeetle düzeyinde kalite mühendisliği. Tohumlanmış saat, RNG, kaos enjeksiyonlu benzetimli ağ, tek bir tohumdan bit düzeyinde birebir yeniden oynatma. Birim testlerinin yakalayamadığı mantık hatalarını yakalar."
locale: "tr"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "ddb3bb8d62d7b2eb"
slug: "/tr/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

Belirlenimli Benzetim Testi (DST), TigerBeetle'ın günde 2 benzetimli binyıl
çalıştıran 1000 çekirdekli VOPR'sinin, FoundationDB'nin neredeyse sıfır
müşteriye sızan hata sayısının ve Antithesis'in ticari belirlenimli
hipervizörünün arkasındaki hakkı yeterince teslim edilmemiş kalite
mekanizmasıdır.

Weft gibi yapısal olarak doğrulanabilir bir çerçeve için SMT gerçekleştirim
hatalarını, DST ise belirtimdeki mantık hatalarını yakalar.

Kaynak: `core/net/weft/dst.vr`.

## Neden DST? {#why-dst}

Birim testleri, gerçekleştirimin test yazarının yazmayı düşündüğü durumlarda
belirtimle eşleştiğini kanıtlar. Şunları kaçırırlar:

- Gözetmen (supervisor) ağacındaki yarış durumları (eşzamanlı arıza altında
  OneForAll'un çocukları "yanlış" sırada yeniden başlatması).
- Kaos gecikmesi altında iptal ek süresi dolduğunda görev sızıntısı.
- Yukarı akış çok yavaş ve varış hızı çok yüksek olduğunda geri basınç
  yolunda bellek tükenmesi (OOM).
- Eşzamanlı zaman aşımı ve kapatma altında bağlantı havuzu yeniden
  kullanımında tutarsızlık.

DST, üç belirlenimsizlik kaynağını tohumlanmış alternatiflerle değiştirir:

1. **Zaman** — `TestClock` duvar saatini değil, benzetim zamanını döndürür.
2. **Rastgelelik** — `SeededRng` her rastgele tüketiciyi besler (LB titremesi,
   geri çekilme, alt protokol seçimi, HPACK kararları).
3. **Ağ** — `SimNetwork`, `TcpStream` yerine gecikme, paket düşürme, yeniden
   sıralama, bölünme için enjeksiyon düğmelerine sahip benzetimli bir boru koyar.

Artı her yoklama / bırakma (poll / yield) olay sırasını tohumlanmış bir iç
içe geçmeye uymaya zorlayan bir `TaskSchedule` — iki özdeş tohum birebir
aynı yürütmeyi bit düzeyinde yeniden üretir.

## `TestClock` — tohumlanmış zaman {#testclock-seeded-time}

```verum
public type TestClock is { /* opaque */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, by: Duration);
    public fn now_ns(&self) -> Int;
}
```

Bir DST testi içinde her `Instant.now()` çağrısı benzetim zamanını döndürür.
`TestClock.advance` benzetimi ileri taşır ve son süresi ilerletme penceresi
içine düşen tüm zamanlayıcıları tetikler.

```verum
let clk = TestClock.seeded(0x1234abcd);
clk.advance(Duration.from_millis(250));
assert(clk.now_ns() == 250_000_000);
```

## `SeededRng` — belirlenimli rastgelelik {#seededrng-deterministic-randomness}

```verum
public type SeededRng is { /* opaque */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, max: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Yeniden üretilebilirlik garantisi: aynı tohum çalıştırmalar, derlemeler ve
platformlar arasında aynı bayt akışını verir. Benzetici tek bir RNG örneği
kullanır ve bunu her tüketiciden geçirir; dolayısıyla rastgele tüketim sırası
belirlenimli zamanlamanın bir parçasıdır.

## `NetworkEvent` — kaos ilkelleri {#networkevent-chaos-primitives}

```verum
// An event is what happens to ONE operation, not a rule with a
// probability attached — the probabilities live in SimNetworkConfig and
// the stream has already rolled them.
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss                      // drop this send or receive
    | Reorder                         // swap with the next pending op
    | LatencySpike(Duration)          // one-off long delay
    | PeerPartition { until_ms: Int } // fully partition from the peer
    | PeerReset;                      // force RST from peer
```

`PacketLoss` ve `Reorder` ek veri taşımaz: bir olay var olduğunda bu işlem
için zar çoktan atılmıştır. `PeerPartition` adlandırılmış bir uç nokta kümesini
bölmek yerine eşi bir son süreye kadar yalıtır — benzetici tek bir bağlantıyı
modeller, bu nedenle `side_a` / `side_b` listeleri yoktur.

Ağ olayları benzeticiye akıtılır. Benzetici bunları kullanılabilir baytlara
sırayla, belirlenimli olarak uygular.

```verum
// Per-mille integers, not Float rates: a deterministic simulator that
// takes a seed must not compare floats to decide whether to drop.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;    // quiet: 100 us, no loss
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

public type NetworkEventStream is { /* opaque */ };

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

## Zamanlayıcılar {#schedulers}

`TaskSchedule`, bir sonraki `poll` yuvasını hangi görevin alacağını tanımlar:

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

Bir test, tüm iç içe geçmeyi yönlendirmek için zamanlamayı (adillik için
round-robin, kaos için random) ve tohumu seçebilir.

## `WeftSimulator` — giriş noktası {#weftsimulator-the-entry-point}

```verum
// No `scheduler` field — determinism comes from the seeded clock and
// rng, and there is no TaskSchedule to hand in.
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;        // quiet network
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;  // chaos network
}

public type WeftSimulator is { /* opaque */ };

implement WeftSimulator {
    public fn new(cfg: SimConfig) -> WeftSimulator;
    public fn run<App>(app: App);                        // run the user app inside the sim
    public fn advance(&self, by: Duration);              // step simulation
    public fn check<F>(&self, predicate: F);             // record a property to check
    public fn invariants_ok(&self) -> Bool;              // all checks held throughout
    public fn assert_invariant<F>(&self, predicate: F);  // single-shot assertion
}
```

## Özellik testi deseni {#property-test-pattern}

```verum
@test(dst, seed = 0x1234abcd, iterations = 1_000_000)
async fn property_no_connection_leak(
    events: Gen<List<NetworkEvent>>,
    schedule: Gen<TaskSchedule>,
) {
    // `SimConfig` has exactly three fields — clock, rng, network — and
    // one seed drives all three, which is what makes a run replayable:
    let sim = WeftSimulator.new(SimConfig.from_seed(seed));
    // ...or `SimConfig.chaos_from_seed(seed)` for the loss + latency +
    // reorder + partition preset. To tune it by hand:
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
    // There is no `run` and no `assert_invariant`. The CALLER drives:
    // `advance(by: Duration)` moves the seeded clock and bumps the tick
    // counter, and `check` records a violation without aborting.
    //
    // `check<F: fn() -> Bool>(&self, invariant: F)` takes a NULLARY
    // closure — it is not handed the simulator, so the predicate closes
    // over whatever state it needs.
    for _ in range(0, 10_000) {
        step_my_server_app(&sim);
        sim.check(|| my_app_connections_all_properly_closed());
    }

    // `check` only RECORDS; ask at the end, and report the tick count
    // so a failing seed is replayable to the step.
    assert(sim.invariants_ok(), &f"invariant broke after {sim.ticks()} ticks");
}
```

Benzetici yapılandırması şu türleri ve yöntemleri kullanır:

* ağ alanı bir `SimNetwork` değil, **`SimNetworkConfig`** alır.
  `SimNetwork`, farklı bir alt sistemde (`core/net/quic/transport/abstraction.vr`,
  QUIC datagram benzetici) yer alan farklı bir türdür ve `with_events`
  yöntemine sahip değildir. Weft DST düğmesi, `default()` / `chaos()` ön
  ayarları ve boyut başına oluşturucularıyla `SimNetworkConfig` türüdür;
* `SimConfig` **hiçbir `scheduler` alanına sahip değildir**. Zamanlama ilkesi
  ayrı bir nesnedir — `RoundRobinSchedule.new()` veya
  `RandomSchedule.new(rng)` — ve oluşturulan `TaskSchedule` yapılandırmaya değil,
  çalıştırmaya verilir.

Her yineleme:

1. Yeni bir tohum üretir.
2. Tohumdan bir olay listesi ve zamanlama üretir.
3. Kullanıcının sunucu uygulamasını benzetici içinde başlatır.
4. Benzetimi tamamlanana kadar sürer (boşalmış kuyruklar, bekleyen zamanlayıcı
   yok, başlatılan tüm görevler tamamlanır).
5. Değişmezi değerlendirir. Başarısızlık, yeniden oynatma için tohumu döker.

## Özellik kataloğu {#property-catalogue}

DST modülü, CI çiftliğinin başarısızlık oranlarını toplayabilmesi için
çerçevenin normatif özelliklerini sembolik adla önceden kaydeder:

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

Yeni bir değişmez buraya eklenerek kataloğa katılır — "kayıt" adımı budur.

## Tohumdan yeniden oynatma {#replay-from-seed}

Bir özellik başarısız olduğunda benzetici şunları döker:

- tohum,
- zamanlama izi,
- ağ olayları akışı,
- son durum anlık görüntüsü.

Aynı tohumla yapılan ikinci bir çağrı başarısızlığı bit düzeyinde birebir
yeniden üretir. Benzetici, özellik ihlalini korurken olay listesini
belirlenimli olarak en aza indiren bir küçültme (shrinking) geçişi içerir.

## CI ölçek hedefleri {#ci-scale-targets}

Hedeflenen tempo:

| Ardışık düzen | Yinelemeler | Duvar saati süresi | Tempo |
|---|---|---|---|
| PR başına | Özellik başına 1 000 benzersiz tohum | ~10 dakika | Her PR |
| Gecelik | Özellik başına 1 000 000 tohum | 64 çekirdekli bir çiftlikte ~6 saat | Gecelik |
| Sürekli | sınırsız, 1000 çekirdekli bir çiftliğe dağıtılmış | 7/24 arka plan | Her zaman açık |

Karşı örnekler bir gerileme külliyatına işlenir; böylece gelecekteki derlemeler
önce başarısızlığa yatkın tohumları yeniden çalıştırır.

## Kaos mühendisliğinden farkları {#differences-from-chaos-engineering}

| Boyut | Gerçek kaos (ör. Jepsen) | DST |
|---|---|---|
| Hız | Gerçek duvar saati | 1000 kat daha hızlı (G/Ç yok) |
| Belirlenimlilik | Belirlenimsiz, yeniden oynatması zor | Bit düzeyinde birebir yeniden oynatma |
| Kaynak maliyeti | Düğümlerden oluşan küme | Tek süreç |
| Kapsam | Dağıtık sistem düzeyi | Tek süreç doğruluğu |
| En iyi kullanım alanı | İşletimsel davranış, gerçek dünya gecikmesi | Mantık değişmezleri, yarış durumları |

Her ikisi de değerlidir. DST yukarı akıştadır — herhangi bir kaos
çalıştırması üzerinde harcanmadan önce birim testlerinin kaçırdıklarını yakalar.

## Durum {#status}

- **Gerçekleştirim**: benzetici ilkelleri (`TestClock`, `SeededRng`,
  `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`) gerçekleştirilmiştir;
  dağıtık çok düğümlü CI yürütmesi, özellik başına külliyat otomatik bakımı ve
  karşı örnek küçültme henüz gerçekleştirilmemiştir.
- **Uyumluluk**: `dst_basic` testi geçmektedir.

## İlgili belgeler {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [Geri basınç](./backpressure)
