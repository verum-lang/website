---
title: "`Interval` ile iş zamanlama"
description: "Tik tabanlı zamanlama, cron benzeri yinelenme ve jitter."
locale: "tr"
canonicalId: "cookbook/scheduler"
canonicalSha256: "29ff9edf99ca477d"
slug: "/tr/docs/cookbook/scheduler"
---

# `Interval` ile zamanlama {#scheduling-with-interval}

Periyodik işler — nabız yoklamaları (heartbeats), yoklama (polling),
metrik boşaltmaları — `Interval` üzerine kurulur.

### Temel tik döngüsü {#basic-tick-loop}

```verum
mount core.async.*;
mount core.time.*;

async fn heartbeat() using [Logger] {
    let mut ticker = Interval.new(1.secs());
    loop {
        ticker.tick().await;
        Logger.info(&"still alive");
    }
}
```

`ticker.tick().await`, tikin ateşlendiği zamanı belirten bir `Instant`
döndürür. Aralık hassastır: `tick().await` 50 ms geç kalırsa bir sonraki
tik yine zamanında ateşlenir (50 ms daha geç değil).

### "Kaçırılan tikleri telafi et" davranışı {#catch-up-on-missed-ticks-behaviour}

`Interval` (`core.async.interval`) yalnızca `Interval.new(period)`,
`Interval.immediate(period)`, `tick()`, `period()` ve `reset()` sunar.
Yapılandırılabilir bir kaçırılan tik politikası ayarlayıcısı yoktur
(`set_missed_tick_behavior` mevcut değildir). Bunun yerine `tick()`, önceki
tikten bu yana kaç periyot geçtiğini bildirir — zamanındaysa `1`, çağıran
geride kaldıysa `1`’den büyük — böylece çağıran birikimi atlamayı,
kaçırılan her periyodu yeniden oynatmayı veya ritmi şimdiden başlatmayı
doğrudan seçer:

```verum
let mut ticker = Interval.new(100.millis());
let elapsed = ticker.tick();    // zamanındaysa 1, gerideyse >1
if elapsed > 1 {
    // Birikimi atlayın (bir kez işleyerek varsayılan), olay kaynaklama için
    // bir döngüde `elapsed` adet tiki yeniden oynatın veya zamanlamayı şimdiden
    // yeniden başlatın:
    ticker.reset();
}
```

### Birden çok zamanlamayı eşzamanlı çalıştırma {#running-several-schedules-concurrently}

```verum
async fn scheduler() using [Logger] {
    let mut fast = Interval.new(500.millis());
    let mut slow = Interval.new(10.secs());
    let mut hourly = Interval.new(1.hours());

    loop {
        select {
            _ = fast.tick().await   => handle_fast().await,
            _ = slow.tick().await   => handle_slow().await,
            _ = hourly.tick().await => handle_hourly().await,
        }
    }
}
```

### Durdurma sinyali ile {#with-stop-signal}

```verum
async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = Interval.new(1.secs());
    while !stop.load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await => do_work().await,
            _ = sleep(50.millis()).await => continue,     // bayrağın hızlı denetimi
        }
    }
}
```

### Jitter eklenmiş zamanlayıcılar {#jittered-timers}

Sürü etkileri (birçok istemcinin aynı anda yeniden yükleme yapması) aşağı
akış sunucuları için kötüdür. Jitter ekleyin:

```verum
async fn reload_with_jitter() using [Logger, Random] {
    let base = 30.secs();
    loop {
        // ±5 saniye jitter
        let jitter_ms = Random.int_range(-5000, 5000);
        sleep(base + jitter_ms.millis()).await;   // `milliseconds` değil `millis`
        reload_config().await;
    }
}
```

### Cron benzeri yinelenme {#cron-like-recurrence}

Standart kütüphane tam bir cron ayrıştırıcısı içermez, ancak basit durumlar
için:

```verum
/// `task` görevini her gün SS:DD (yerel saat) zamanında çalıştır.
async fn daily_at(hour: Int, minute: Int, task: fn() -> Future<()>)
    using [Clock]
{
    loop {
        // `SystemTime`; UNIX_EPOCH / checked_add / checked_sub /
        // duration_since / duration_since_epoch / elapsed /
        // from_timestamp / from_timestamp_millis / now / timestamp /
        // timestamp_millis / timestamp_nanos sunar. `next_at` yoktur
        // ve `core/time` hiç takvim türü içermez — `Date` veya
        // `DateTime` yoktur — dolayısıyla "bir sonraki SS:DD", standart
        // kütüphanenin sizin yerinize yanıtlamadığı yerel saat dilimi
        // farkı ve yaz saati uygulaması (DST) soruları da dahil olmak
        // üzere epoch saniyesi üzerinde kendiniz yapacağınız aritmetiktir.
        let now  = Clock.system_time();
        let secs = now.timestamp();
        let today_midnight = secs - (secs % 86_400);          // UTC
        let mut target = today_midnight + hour * 3600 + minute * 60;
        if target <= secs { target = target + 86_400; }
        let wait = Duration.secs(target - secs);
        sleep(wait).await;
        task().await;
    }
}
```

### Yüksek hassasiyetli zamanlama {#high-precision-scheduling}

Milisaniye altı zamanlama için `Interval` ideal değildir — işletim sistemi
zamanlayıcı çözünürlüğü sınırlıdır. Kısa patlamalar için `Instant` tabanlı
döngü (spin-loop) kullanın:

```verum
fn spin_until(deadline: Instant) {
    while Instant.now() < deadline { spin_hint(); }
}
```

Bunu paylaşılan bir yürütücüde yapmayın — çalışanı (worker) engeller.
Ayrı bir iş parçacığı atayın (`spawn_blocking`).

### Zamanlayıcı tekerlekleri {#timer-wheels}

Binlerce bağımsız son tarihe (ör. TCP yeniden iletim zamanlayıcıları)
gereksiniminiz varsa `time.TimerWheel` (kütüphane düzeyi) yapısına bakın:
zamanlayıcı başına O(n) yerine O(1) ekleme ve süre dolumu sağlar.

### Ayrıca bakınız {#see-also}

- **[time](/tr/docs/stdlib/time)** — `Duration`, `Instant`, `Interval`.
- **[async → zamanlayıcılar](/tr/docs/stdlib/async#timers)** — `sleep`,
  `timeout` vb.
- **[Nursery](/tr/docs/cookbook/nursery)** — zamanlamanız görevler
  başlatıyorsa.
