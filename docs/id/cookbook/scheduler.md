---
title: "Menjadwalkan pekerjaan dengan interval dan cron"
description: "Pewaktu berkala (TimerInterval, Interval, AsyncInterval), jadwal cron, jitter, dan heap tenggat."
locale: "id"
canonicalId: "cookbook/scheduler"
canonicalSha256: "4aee94645c31b278"
slug: "/id/docs/cookbook/scheduler"
---

# Menjadwalkan pekerjaan dengan interval dan cron {#scheduling-work-with-intervals-and-cron}

Pekerjaan berkala — detak jantung (heartbeat), polling, pengosongan metrik,
dan jadwal bergaya kalender — dibangun di atas tiga primitif pewaktu di
`core.async` ditambah ekspresi cron 5-bidang POSIX di `core.time.cron`:

| Primitif | Modul | API Ketukan | Gunakan saat |
|---|---|---|---|
| `TimerInterval` | `core.async.timer` | `async fn tick(&mut self) -> Instant` | Kalang asinkron dan cabang `select`. |
| `Interval` | `core.async.interval` | `fn tick(&mut self) -> Int` (memblokir) | Utas khusus atau kalang pemblokir yang memeriksa periode terlewat. |
| `AsyncInterval` | `core.async.interval` | `Stream<Item = ()>` (`interval(period)`) | Pipeline aliran (kombinator `StreamExt`). |
| `CronExpr` | `core.time.cron` | `parse(&Text)` + `next_after_unix(Int)` | Jadwal berulang berbasis jam dinding. |

## Mulai cepat {#quick-start}

Urai ekspresi cron POSIX 5-bidang dengan `CronExpr.parse` dan hitung stempel
waktu terjadwal yang berurutan dengan `next_after_unix`:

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

### Kalang ketukan asinkron dasar {#basic-async-tick-loop}

Gunakan `TimerInterval` (`core.async.timer`, juga diekspor ulang oleh
`core.async`) untuk kalang berkala nir-pemblokiran:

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

`TimerInterval.tick().await` mengembalikan tenggat `Instant` saat ketukan
berbunyi dan memajukan tenggat berikutnya sebesar `period`. Gunakan
`TimerInterval.immediate(period)` jika ketukan pertama harus segera
berbunyi, dan `ticker.reset()` untuk memulai ulang irama dari sekarang.

### Menangani ketukan terlewat (`Interval` pemblokir) {#handling-missed-ticks-blocking-interval}

Saat menjalankan utas pemblokir khusus — atau saat Anda perlu mengetahui
secara persis berapa periode yang berlalu selagi kalang sibuk — gunakan
`Interval` pemblokir dari `core.async.interval`. `tick()` miliknya bersifat
sinkron dan mengembalikan jumlah periode yang berlalu (`Int`): `1` bila
tepat waktu, atau lebih besar dari `1` bila pemanggil tertinggal.

Tidak ada penyetel `set_missed_tick_behavior`; pemanggil memutuskan secara
langsung apakah akan melewati antrean tertunda, memutar ulang tiap periode
terlewat, atau memulai ulang irama dengan `reset()`:

```verum
mount core.async.interval.Interval;

fn run_blocking_poller() {
    let mut ticker = Interval.new(100.millis());
    loop {
        let elapsed = ticker.tick();    // 1 bila tepat waktu, >1 bila tertinggal
        if elapsed > 1 {
            // Lewati antrean (tangani sekali), putar ulang `elapsed` ketukan dalam
            // kalang untuk event-sourcing, atau mulai ulang jadwal dari sekarang:
            ticker.reset();
        }
        poll_once();
    }
}
```

Untuk kombinator aliran, `core.async.interval.{interval, interval_ms}`
mengembalikan `AsyncInterval` yang mengimplementasikan `Stream<Item = ()>`.

### Menjalankan beberapa jadwal secara konkuren {#running-several-schedules-concurrently}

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

### Dengan sinyal berhenti {#with-a-stop-signal}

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
            _ = sleep(50.millis()).await => continue,   // pemeriksaan cepat terhadap flag
        }
    }
}
```

### Pewaktu ber-jitter {#jittered-timers}

Kawanan gemuruh (*thundering herds*, banyak klien memuat ulang pada saat
yang sama) membebani server hilir secara berlebihan. Tambahkan jitter acak
di sekitar interval dasar:

```verum
mount core.async.timer.sleep;
mount core.context.standard.{Logger, Random};

async fn reload_with_jitter() using [Logger, Random] {
    loop {
        // 30d ± 5d jitter
        let delay_ms = 30_000 + Random.int_range(-5_000, 5_000);
        sleep(delay_ms.millis()).await;
        reload_config().await;
    }
}
```

### Jadwal cron {#cron-schedules}

`core.time.cron` (juga diekspor ulang dari `core.time`) menyediakan
pengurai dan evaluator cron 5-bidang POSIX (`CronExpr`, `CronError`).
Bidangnya adalah `minute hour day-of-month month day-of-week`, mendukung
`*`, literal, `a-b`, `a-b/s`, `*/s`, daftar dipisah koma, `JAN..DEC` dan
`SUN..SAT` tak peka huruf besar-kecil, serta semantik ATAU (OR) standar
vixie-cron ketika baik `day-of-month` maupun `day-of-week` dibatasi.

```verum
mount core.async.future.Future;
mount core.async.timer.sleep;
mount core.context.standard.Clock;
mount core.time.{CronError, CronExpr, Duration};

/// Jalankan `task` pada setiap pemicuan ekspresi cron UTC 5-bidang.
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

// Contoh: setiap 5 menit selama jam kerja hari kerja (UTC)
// run_cron(&"*/5 8-18 * * MON-FRI", || sync_metrics()).await?;
```

`next_after_unix` menguraikan detik Unix dalam UTC tanpa pencarian basis
data zona waktu; geser `after_unix` sebesar offset UTC lokal Anda jika
jadwal didefinisikan dalam waktu lokal. `core.time` juga menyediakan
`Rfc3339Time` (`core.time.rfc3339`) untuk mengurai dan memformat stempel
waktu ISO 8601 / RFC 3339, serta `core.time.julian` untuk aritmetika
kalender hari-Julian.

### Penjadwalan presisi tinggi {#high-precision-scheduling}

Untuk tenggat sub-milidetik, resolusi pewaktu OS terlalu kasar. Gunakan
kalang putar (spin loop) berbasis `Instant` dalam semburan singkat:

```verum
mount core.intrinsics.platform.spin_hint;
mount core.time.Instant;

fn spin_until(deadline: Instant) {
    while Instant.now() < deadline {
        spin_hint();
    }
}
```

Jangan jalankan kalang putar pada pekerja eksekutor asinkron bersama —
hal itu membuat tugas lain kelaparan waktu CPU. Alihkan ke utas khusus
dengan `core.async.task.spawn_blocking`.

### Mengelola banyak tenggat independen {#managing-many-independent-deadlines}

Saat satu penjadwal melacak ratusan atau ribuan tenggat independen
(seperti batas waktu per koneksi atau antrean coba ulang), simpan suatu
rekaman bernama yang mengimplementasikan `Ord` dalam min-heap menggunakan
`core.collections.heap.{BinaryHeap, Reverse}` (tupel tidak
mengimplementasikan `Ord`, dan bidang dalam `Reverse` bersifat privat —
ekstrak dengan `into_inner()`) dan pasang satu `sleep_until` untuk entri
paling awal:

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

Menyisipkan tenggat baru dan mengeluarkan tenggat berikutnya yang jatuh
tempo keduanya berwaktu `O(log n)`, tanpa menjalankan satu tugas pewaktu
per item tertunda.

### Lihat juga {#see-also}

- **[time](/id/docs/stdlib/time)** — `Duration`, `Instant`, `SystemTime`,
  `CronExpr`, `Rfc3339Time`.
- **[async → timers](/id/docs/stdlib/async#timers)** — `sleep`,
  `sleep_until`, `timeout`, `TimerInterval`, `Debounce`, `Throttle`.
- **[Nursery](/id/docs/cookbook/nursery)** — jika jadwal Anda menjalankan
  tugas anak.
