---
title: "Menjadwalkan pekerjaan dengan `Interval`"
description: "Penjadwalan berbasis ketukan, pengulangan bergaya cron, dan jitter."
locale: "id"
canonicalId: "cookbook/scheduler"
canonicalSha256: "29ff9edf99ca477d"
slug: "/id/docs/cookbook/scheduler"
---

# Menjadwalkan dengan `Interval` {#scheduling-with-interval}

Pekerjaan berkala — detak jantung (heartbeat), polling, pengosongan metrik —
dibangun di atas `Interval`.

### Kalang ketukan dasar {#basic-tick-loop}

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

`ticker.tick().await` mengembalikan `Instant` — waktu saat ketukan berbunyi.
Interval ini presisi: jika `tick().await` terlambat 50 ms, ketukan berikutnya
tetap berbunyi sesuai jadwal (bukan 50 ms lebih lambat).

### Perilaku "kejar ketukan yang terlewat" {#catch-up-on-missed-ticks-behaviour}

`Interval` (`core.async.interval`) menyediakan `Interval.new(period)`,
`Interval.immediate(period)`, `tick()`, `period()`, dan `reset()`. Tidak ada
penyetel kebijakan ketukan terlewat yang dapat dikonfigurasi
(`set_missed_tick_behavior` tidak ada). Sebagai gantinya, `tick()` melaporkan
berapa banyak periode yang berlalu sejak ketukan sebelumnya — `1` saat tepat
waktu, atau lebih dari `1` ketika pemanggil tertinggal — sehingga pemanggil
memilih sendiri secara langsung apakah akan melewati tumpukan, memutar ulang
setiap periode yang terlewat, atau menyetel ulang ritme dari sekarang:

```verum
let mut ticker = Interval.new(100.millis());
let elapsed = ticker.tick();    // 1 saat tepat waktu, >1 saat tertinggal
if elapsed > 1 {
    // Lewati tumpukan (bawaan dengan menangani sekali), putar ulang `elapsed`
    // ketukan dalam loop untuk event-sourcing, atau mulai ulang jadwal dari sekarang:
    ticker.reset();
}
```

### Menjalankan beberapa jadwal secara konkuren {#running-several-schedules-concurrently}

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

### Dengan sinyal berhenti {#with-stop-signal}

```verum
async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = Interval.new(1.secs());
    while !stop.load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await => do_work().await,
            _ = sleep(50.millis()).await => continue,     // pemeriksaan cepat penanda
        }
    }
}
```

### Pewaktu ber-jitter {#jittered-timers}

Kawanan yang menyerbu bersamaan (thundering herd — banyak klien memuat ulang
pada saat yang sama) berdampak buruk bagi server hilir. Tambahkan jitter:

```verum
async fn reload_with_jitter() using [Logger, Random] {
    let base = 30.secs();
    loop {
        // jitter ±5 detik
        let jitter_ms = Random.int_range(-5000, 5000);
        sleep(base + jitter_ms.millis()).await;   // `millis`, bukan `milliseconds`
        reload_config().await;
    }
}
```

### Pengulangan bergaya cron {#cron-like-recurrence}

Pustaka standar tidak menyertakan pengurai cron penuh, tetapi untuk kasus
sederhana:

```verum
/// Jalankan `task` setiap hari pada HH:MM (waktu lokal).
async fn daily_at(hour: Int, minute: Int, task: fn() -> Future<()>)
    using [Clock]
{
    loop {
        // `SystemTime` memiliki UNIX_EPOCH / checked_add / checked_sub /
        // duration_since / duration_since_epoch / elapsed /
        // from_timestamp / from_timestamp_millis / now / timestamp /
        // timestamp_millis / timestamp_nanos. Tidak ada `next_at`,
        // dan `core/time` tidak menyertakan tipe kalender apa pun — tidak ada `Date`,
        // tidak ada `DateTime` — sehingga "HH:MM berikutnya" adalah aritmetika
        // yang Anda hitung sendiri pada detik epoch, termasuk pertanyaan offset lokal
        // dan DST yang tidak dijawab oleh pustaka standar untuk Anda.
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

### Penjadwalan presisi tinggi {#high-precision-scheduling}

Untuk penjadwalan sub-milidetik, `Interval` tidak ideal karena resolusi
pewaktu OS. Gunakan spin-loop berbasis `Instant` dalam ledakan singkat:

```verum
fn spin_until(deadline: Instant) {
    while Instant.now() < deadline { spin_hint(); }
}
```

Jangan lakukan ini pada eksekutor bersama — ini memblokir pekerja. Dedikasikan
utas tersendiri (`spawn_blocking`).

### Roda pewaktu {#timer-wheels}

Jika Anda memerlukan ribuan tenggat waktu independen (misalnya pewaktu transmisi
ulang TCP), lihat `time.TimerWheel` (tingkat pustaka): penyisipan dan
kedaluwarsa O(1) alih-alih O(n) per pewaktu.

### Lihat juga {#see-also}

- **[time](/id/docs/stdlib/time)** — `Duration`, `Instant`, `Interval`.
- **[async → timers](/id/docs/stdlib/async#timers)** — `sleep`,
  `timeout`, dll.
- **[Nursery](/id/docs/cookbook/nursery)** — jika jadwal Anda melahirkan tugas.
