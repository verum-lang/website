---
title: "Aralıklar ve cron ile iş zamanlama"
description: "Periyodik zamanlayıcılar (TimerInterval, Interval, AsyncInterval), cron zamanlamaları, jitter ve son tarih yığınları."
locale: "tr"
canonicalId: "cookbook/scheduler"
canonicalSha256: "4aee94645c31b278"
slug: "/tr/docs/cookbook/scheduler"
---

# Aralıklar ve cron ile iş zamanlama {#scheduling-work-with-intervals-and-cron}

Periyodik işler — nabız yoklamaları (heartbeats), yoklama (polling),
metrik boşaltmaları ve takvim benzeri zamanlamalar — `core.async` içindeki
üç zamanlayıcı ilkelinin ve `core.time.cron` içindeki POSIX 5 alanlı cron
ifadelerinin üzerine kurulur:

| İlkel | Modül | Tik API'si | Ne zaman kullanılır |
|---|---|---|---|
| `TimerInterval` | `core.async.timer` | `async fn tick(&mut self) -> Instant` | Asenkron döngüler ve `select` dalları. |
| `Interval` | `core.async.interval` | `fn tick(&mut self) -> Int` (engelleyici) | Kaçırılan periyotları inceleyen adanmış iş parçacıkları veya engelleyici döngüler. |
| `AsyncInterval` | `core.async.interval` | `Stream<Item = ()>` (`interval(period)`) | Akış boru hatları (`StreamExt` birleştiricileri). |
| `CronExpr` | `core.time.cron` | `parse(&Text)` + `next_after_unix(Int)` | Duvar saati yinelenen zamanlamaları. |

## Hızlı Başlangıç {#quick-start}

`CronExpr.parse` ile 5 alanlı bir POSIX cron ifadesini ayrıştırın ve
`next_after_unix` ile ardışık zamanlanmış zaman damgalarını hesaplayın:

```verum
mount core.time.cron.{CronExpr};

fn main() {
    let expr = CronExpr.parse(&"*/5 * * * *").unwrap();
    let t0 = 1700000000;
    let next1 = expr.next_after_unix(t0).unwrap();
    let next2 = expr.next_after_unix(next1).unwrap();
    assert(next1 > t0);
    assert_eq(next2 - next1, 300);
    print(f"scheduler ok: next1={next1}, delta={next2 - next1}s");
}
```

### Temel eşzamansız tik döngüsü {#basic-async-tick-loop}

Engelleyici olmayan periyodik döngüler için `TimerInterval` (`core.async.timer`,
ayrıca `core.async` tarafından yeniden dışa aktarılır) kullanın:

```verum
mount core.async.timer.TimerInterval;
mount core.context.standard.Logger;
mount core.time.Instant;

async fn heartbeat() using [Logger] {
    let mut ticker = TimerInterval.new(1.secs());
    loop {
        let _fired_at: Instant = ticker.tick().await;
        Logger.info("still alive");
    }
}
```

`TimerInterval.tick().await`, tikin ateşlendiği `Instant` son tarihini
döndürür ve bir sonraki son tarihi `period` kadar ilerletir. İlk tikin
hemen ateşlenmesi gerekiyorsa `TimerInterval.immediate(period)` ve düzeni
şimdiden yeniden başlatmak için `ticker.reset()` kullanın.

### Kaçırılan tikleri yönetme (engelleyici `Interval`) {#handling-missed-ticks-blocking-interval}

Adanmış bir engelleyici iş parçacığı çalıştırırken — ya da döngü meşgulken
tam olarak kaç periyodun geçtiğini bilmeniz gerektiğinde —
`core.async.interval` içindeki engelleyici `Interval` yapısını kullanın.
`tick()` yöntemi eşzamanlıdır ve geçen periyot sayısını (`Int`) döndürür:
zamanında olduğunda `1`, çağırıcı geride kaldığında `1`'den büyük bir değer.

`set_missed_tick_behavior` ayarlayıcısı yoktur; çağırıcı doğrudan bir
yığını atlamaya (tek seferde işlemeye), kaçırılan her periyodu yeniden
oynatmaya veya `reset()` ile düzeni yeniden başlatmaya karar verir:

```verum
mount core.async.interval.Interval;

fn run_blocking_poller() {
    let mut ticker = Interval.new(100.millis());
    loop {
        let elapsed = ticker.tick();    // zamanında iken 1, geride iken >1
        if elapsed > 1 {
            // Birikimi atlayın (tek kez işleyin), olay kaynağı için bir döngüde
            // `elapsed` kadar tiki yeniden oynatın veya zamanlamayı şimdiden başlatın:
            ticker.reset();
        }
        poll_once();
    }
}
```

Akış birleştiricileri için `core.async.interval.{interval, interval_ms}`,
`Stream<Item = ()>` uygulayan bir `AsyncInterval` döndürür.

### Birden çok zamanlamayı eşzamanlı çalıştırma {#running-several-schedules-concurrently}

```verum
mount core.async.timer.TimerInterval;
mount core.context.standard.Logger;

async fn scheduler() using [Logger] {
    let mut fast = TimerInterval.new(500.millis());
    let mut slow = TimerInterval.new(10.secs());
    let mut hourly = TimerInterval.new(1.hours());

    loop {
        select {
            _ = fast.tick().await   => handle_fast().await,
            _ = slow.tick().await   => handle_slow().await,
            _ = hourly.tick().await => handle_hourly().await,
        }
    }
}
```

### Durdurma sinyaliyle {#with-a-stop-signal}

```verum
mount core.async.timer.{TimerInterval, sleep};
mount core.base.memory.Shared;
mount core.context.standard.Logger;
mount core.sync.{AtomicBool, MemoryOrdering};

async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = TimerInterval.new(1.secs());
    while !stop.get().load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await      => do_work().await,
            _ = sleep(50.millis()).await => continue,   // bayrağın hızlı kontrolü
        }
    }
}
```

### Jitter eklenmiş zamanlayıcılar {#jittered-timers}

Sürü hücumları (thundering herds — birçok istemcinin aynı anda yeniden
yükleme yapması) aşağı akış sunucularını aşırı yükler. Temel aralık
çevresine rastgele jitter ekleyin:

```verum
mount core.async.timer.sleep;
mount core.context.standard.{Logger, Random};

async fn reload_with_jitter() using [Logger, Random] {
    loop {
        // 30 sn ± 5 sn jitter
        let delay_ms = 30_000 + Random.int_range(-5_000, 5_000);
        sleep(delay_ms.millis()).await;
        reload_config().await;
    }
}
```

### Cron zamanlamaları {#cron-schedules}

`core.time.cron` (ayrıca `core.time` üzerinden yeniden dışa aktarılır),
5 alanlı bir POSIX cron ayrıştırıcısı ve değerlendiricisi (`CronExpr`,
`CronError`) sağlar. Alanlar `dakika saat ayın-günü ay haftanın-günü`
biçimindedir; `*`, değişmezler, `a-b`, `a-b/s`, `*/s`, virgüllü listeler,
büyük/küçük harfe duyarsız `JAN..DEC` ve `SUN..SAT` değerlerini ve hem
ayın-günü hem haftanın-günü kısıtlandığında standart vixie-cron OR
anlambilimini destekler.

```verum
mount core.async.future.Future;
mount core.async.timer.sleep;
mount core.context.standard.Clock;
mount core.time.{CronError, CronExpr, Duration};

/// 5 alanlı bir UTC cron ifadesinin her tetiklenmesinde `task` çalıştırır.
async fn run_cron<F: Future<Output = ()>>(
    spec: &Text,
    task: fn() -> F,
) -> Result<(), CronError>
    using [Clock]
{
    let cron = CronExpr.parse(spec)?;
    loop {
        let now_unix = Clock.system_time().timestamp();
        let next_unix = cron.next_after_unix(now_unix)?;
        let wait_secs = next_unix - now_unix;
        if wait_secs > 0 {
            sleep(Duration.secs(wait_secs)).await;
        }
        task().await;
    }
}

// Örnek: hafta içi mesai saatlerinde (UTC) her 5 dakikada bir
// run_cron(&"*/5 8-18 * * MON-FRI", || sync_metrics()).await?;
```

`next_after_unix`, saat dilimi veritabanı aramaları yapmadan Unix
saniyelerini UTC olarak ayrıştırır; zamanlamanız yerel saatte tanımlıysa
`after_unix` değerini yerel UTC farkınız kadar kaydırın. `core.time` ayrıca
ISO 8601 / RFC 3339 zaman damgalarını ayrıştırmak ve biçimlendirmek için
`Rfc3339Time` (`core.time.rfc3339`) ve Jülyen günü takvim aritmetiği için
`core.time.julian` modüllerini içerir.

### Yüksek duyarlıklı zamanlama {#high-precision-scheduling}

Milisaniye altı son tarihler için işletim sistemi zamanlayıcı çözünürlüğü
fazla kabadır. Kısa patlamalar halinde `Instant` tabanlı bir döndürme
(spin) döngüsü kullanın:

```verum
mount core.intrinsics.platform.spin_hint;
mount core.time.Instant;

fn spin_until(deadline: Instant) {
    while Instant.now() < deadline {
        spin_hint();
    }
}
```

Paylaşılan bir asenkron yürütücü çalışanı üzerinde döndürme döngüsü
çalıştırmayın — diğer görevleri aç bırakır. Bunu
`core.async.task.spawn_blocking` ile adanmış bir iş parçacığına aktarın.

### Çok sayıda bağımsız son tarihi yönetme {#managing-many-independent-deadlines}

Tek bir zamanlayıcı yüzlerce veya binlerce bağımsız son tarihi (örneğin
bağlantı başına zaman aşımları veya yeniden deneme kuyrukları) izlerken,
`core.collections.heap.{BinaryHeap, Reverse}` kullanarak bir min-yığında
`Ord` gerçekleyen adlandırılmış bir kayıt saklayın (demetler `Ord`
gerçeklemez ve `Reverse` iç alanı özeldir — onu `into_inner()` ile
çıkarın) ve en erken girdi için tek bir `sleep_until` kurun:

```verum
mount core.async.timer.sleep_until;
mount core.base.ordering.Ordering;
mount core.collections.heap.{BinaryHeap, Reverse};
mount core.time.Instant;

@derive(PartialEq, Eq)
type ScheduledTask is {
    deadline: Instant,
    task_id: Int,
};

implement Ord for ScheduledTask {
    fn cmp(&self, other: &ScheduledTask) -> Ordering {
        match self.deadline.cmp(&other.deadline) {
            Ordering.Equal => self.task_id.cmp(&other.task_id),
            ord            => ord,
        }
    }
}

async fn drain_deadlines(mut queue: BinaryHeap<Reverse<ScheduledTask>>) {
    while let Maybe.Some(entry) = queue.pop() {
        let task = entry.into_inner();
        sleep_until(task.deadline).await;
        fire_timeout(task.task_id).await;
    }
}
```

Bekleyen her öğe için ayrı bir zamanlayıcı görevi başlatmadan, yeni bir son
tarih eklemek ve sıradaki son tarihi çıkarmak her ikisi de `O(log n)`
karmaşıklığındadır.

### Ayrıca bakınız {#see-also}

- **[time](/tr/docs/stdlib/time)** — `Duration`, `Instant`, `SystemTime`,
  `CronExpr`, `Rfc3339Time`.
- **[async → timers](/tr/docs/stdlib/async#timers)** — `sleep`,
  `sleep_until`, `timeout`, `TimerInterval`, `Debounce`, `Throttle`.
- **[Nursery](/tr/docs/cookbook/nursery)** — zamanlamanız alt görevler
  başlatıyorsa.
