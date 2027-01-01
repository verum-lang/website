---
sidebar_position: 2
title: "waktu"
description: "Duration, Instant, SystemTime, RFC 3339, cron, penguraian durasi, dan Hari Julian — waktu monotonik dan waktu jam dinding."
status: partial
status_detail: "Pengujian kesesuaian interpreter lulus untuk duration_parse, system_time, rfc3339, interval, dan cron (stable); duration, julian, stopwatch, instant, dan mod memiliki cakupan interpreter partial yang terukur, sementara paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/time"
canonicalSha256: "b84d28f39ea73dae"
slug: "/id/docs/stdlib/time"
---

# `core.time` — Durasi, instan, kalender {#core-time-durations-instants-calendars}

Waktu monotonik (`Instant`), waktu jam dinding (`SystemTime`), durasi
nanodetik bertanda (`Duration`), stempel waktu RFC 3339, penjadwalan
crontab POSIX, penguraian durasi yang dapat dibaca manusia, dan konversi Hari Julian.
`core.time` berada di **Cincin 2 (`data`)**; pengatur waktu berulang (`Interval` dan
`AsyncInterval`) berada di [`core.async.interval`](/id/docs/stdlib/async#timers)
(Cincin 3) karena `AsyncInterval` mengimplementasikan `Stream`.

| Berkas | Isi |
|---|---|
| `duration.vr` | `Duration` — rentang waktu nanodetik bertanda + konstruktor postfix `Int` |
| `duration_parse.vr` | Pengurai string durasi yang dapat dibaca manusia (`"1h30m"`, `"500ms"`, ISO 8601 `"PT…"`) |
| `instant.vr` | `Instant` — titik waktu monotonik |
| `stopwatch.vr` | `Stopwatch` — stopwatch monotonik yang dapat dijeda (`start`, `stop`, `lap`, `elapsed`, `restart`) |
| `system_time.vr` | `SystemTime`, `SystemTimeError`, pembantu epoch Unix (`now_unix_*`, `epoch_seconds`) |
| `rfc3339.vr` | Pengurai dan pencetak stempel waktu RFC 3339 |
| `cron.vr` | Pengurai crontab 5-kolom POSIX dan penjadwal eksekusi berikutnya |
| `julian.vr` | Konversi Hari Julian ↔ Unix / Gregorian (Richards 1998) |
| `mod.vr` | Ruang nama `Time` + ekspor ulang |

## Mulai cepat {#quick-start}

```verum
mount core.time.{Duration, Instant};
mount core.time.rfc3339.{parse as parse_rfc3339, format_rfc3339};
mount core.time.duration_parse.{parse as parse_duration};

fn main() {
    let budget: Duration = parse_duration(&"250ms").unwrap();
    assert_eq(budget.as_millis(), 250);

    let started = Instant.now();
    let elapsed = started.elapsed();
    assert(elapsed.as_nanos() >= 0);

    let ts = parse_rfc3339(&"2026-06-15T12:30:00Z").unwrap();
    assert_eq(format_rfc3339(&ts), "2026-06-15T12:30:00Z");
}
```

### Memilih tipe waktu {#choosing-a-time-type}

| Kebutuhan | Gunakan | Jaminan jam |
|---|---|---|
| Rentang waktu, batas waktu, atau delta aritmetika | `Duration` (`core.time`) | Nanodetik bertanda (`Int`); urai string manusia dengan `core.time.duration_parse.parse` |
| Mengukur latensi berlalu atau tenggat waktu | `Instant` / `Stopwatch` | Monotonik — tidak pernah melompat mundur saat perubahan NTP/DST |
| Stempel waktu jam dinding untuk log atau penyimpanan | `SystemTime` / `core.time.rfc3339` | UTC sipil / epoch Unix; dapat menyesuaikan saat sinkronisasi jam |
| Jadwal kalender berulang (`0 9 * * 1-5`) | `CronExpr` (`core.time.cron`) | Perhitungan eksekusi berikutnya crontab POSIX 5-kolom UTC murni |
| Tanggal historis / `julianday` SQLite | `core.time.julian` | Gregorian Proleptik ↔ Hari Julian / Hari Julian Termodifikasi |
| Aliran detak berkala asinkron | [`core.async.interval`](/id/docs/stdlib/async#timers) | Mengimplementasikan `Stream` pada eksekutor asinkron Ring 3 |

## Status modul {#module-status}

Setiap modul `core.time.*` membawa status kesesuaian eksplisit — kontrak yang sama
seperti [`core.base`](./base.md#module-status) dan
[`core.collections`](./collections.md#module-status). Baris status merupakan
tabel kebenaran atas API publik modul tersebut yang diuji oleh
`core-tests/time/<module>/` di bawah Tingkat 0 (interpreter) maupun Tingkat 1
(AOT). Ketidakcocokan antar-tingkat itu sendiri merupakan kegagalan pengujian.

| Status | Arti |
|---|---|
| **complete** | Semua yang disyaratkan **stable**, ditambah standar cakupan yang ditetapkan inventaris kesesuaian untuk nilai tertingginya: hukum aljabar dikunci oleh pengujian properti, integrasi lintas pustaka standar terverifikasi, dan temuan audit modul sudah mendarat atau dirutekan. Modul **stable** naik menjadi **complete** saat hal-hal tersebut terpenuhi — keduanya bukan sinonim. |
| **stable** | Setiap metode publik telah lulus uji kesesuaian pada interpreter + AOT; hukum aljabar terkunci. |
| **partial** | Sebagian stabil; sisanya tertahan oleh cacat hulu, didokumentasikan per modul. |
| **regression-only** | Pengujian tertahan oleh cacat tingkat bahasa (pemetaan ulang id fungsi pada panggilan pembantu lintas modul, resolusi `monotonic_nanos` berbasis arsip, …). |
| **undocumented** | Cuplikan dari kode sumber; belum ada penguncian kesesuaian runtime. |
| **unverified** | Rangkaian kesesuaian belum dijalankan terhadap modul ini, sehingga tidak ada satu pun pada barisnya yang merupakan pengukuran. Berbeda dari **undocumented**: modul ini SUDAH diarahkan ke `core-tests/`, tetapi belum ada hasil yang tercatat sejak pemeriksaan keaktifan yang mulai mewajibkannya. |

| Modul | Status | Rangkaian kesesuaian |
|---|---|---|
| `duration.vr` | **partial** | [core-tests/time/duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration) — konstruktor/aksesor berbasis rekaman, dekomposisi bertanda, keluaran Debug negatif, dan penjaga perkalian `Int.MIN × -1` memiliki cakupan regresi. Pengurutan rekaman dan `d / Int` pada jalur uji tetap menjadi keterbatasan yang dipatok. Validasi ulang native yang lebih luas masih tertunda. |
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — lulus di bawah interpreter dan mencakup penguraian durasi yang dapat dibaca manusia serta ISO 8601 beserta jalur galat terstruktur; validasi paritas AOT yang lebih luas masih dilacak. |
| `instant.vr` | **partial** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` dan `Time.monotonic` menggunakan `core.intrinsics.runtime.time.monotonic_nanos`. Aritmetika bertanda, pemeriksaan waktu berlalu, dan bolak-balik rekaman lulus di bawah interpreter; kasus tepi saturasi dan pengurutan rekaman tetap dilacak secara terpisah. |
| `stopwatch.vr` | **partial** | [core-tests/time/stopwatch](https://github.com/verum-lang/verum/tree/main/core-tests/time/stopwatch) — `Stopwatch` lintas platform yang didukung oleh `monotonic_nanos` dan `Duration`, mencakup `new`, `started`, `stopped`, `start`, `stop`, `reset`, `restart`, `elapsed`, `lap`, dan `is_running`. |
| `system_time.vr` | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — `checked_add`/`checked_sub` bertanda ternormalisasi-bawa yang menjaga `nanos ∈ [0, 1e9)`, semantik garis waktu bertanda di mana `Maybe.None` menandakan luapan `Int64` sementara stempel waktu pra-epoch tetap valid (konsisten dengan `from_timestamp(-100)`), dan masukan negatif ternormalisasi-floor pada `from_timestamp_millis`. Pengurutan rekaman tetap menjadi keterbatasan yang diketahui. |
| `rfc3339.vr` | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — cakupan interpreter mencakup pemformatan UTC dan offset, pemecahan hari Euklides pra-1970, dan penguraian bolak-balik. |
| `cron.vr` | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — cakupan interpreter mencakup semantik floor pada `decompose` dan penyelarasan menit untuk instan sebelum epoch. |
| `julian.vr` | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — konversi kalender `Int`/`Float` murni lulus di bawah interpreter dan mencakup hampir semua kasus di bawah AOT. |
| `mod.vr` | **partial** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — kontrol interpreter terfokus mencakup durasi tidur negatif, bolak-balik konstruktor/aksesor jam langsung, dan pembatasan monotonik/`Instant`; kasus tepi pemformatan tetap dilacak secara terpisah. |

Cakupan interpreter dan cakupan native bersifat terpisah. Audit per modul
mencatat pemeriksaan native yang tertunda, termasuk jalur irisan-byte dan pengiriman metode.
Hasil interpreter yang `stable` tidak membuktikan paritas AOT; promosi menjadi
`complete` mensyaratkan cakupan yang didefinisikan dalam [konvensi status](./status-convention.md).

Tabel status adalah kebenaran runtime, bukan anotasi `lifecycle`
berkas: `lifecycle: Lifecycle.Definition` dalam `@arch_module(...)` adalah
deklarasi siklus hidup modul sumber, sedangkan tabel di atas mencatat apa yang
saat ini disediakan oleh runtime. Bila keduanya berbeda, tabel menjadi sumber
kebenaran bagi pemanggil.

---

## `Duration` {#duration}

Rentang waktu dengan resolusi nanodetik.

### Konstruksi {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| Konstruktor | Alias singkat | Arti |
|---|---|---|
| `Duration.zero()` | — | Durasi panjang nol (`0 ns`) |
| `Duration.max_value()` | — | Durasi bertanda maksimum yang dapat direpresentasikan (`Int.max_value()` ns) |
| `Duration.from_nanos(n)` | `Duration.nanos(n)` | `n` nanodetik (bertanda) |
| `Duration.from_micros(n)` | `Duration.micros(n)` | `n` mikrodetik (bertanda) |
| `Duration.from_millis(n)` | `Duration.millis(n)` | `n` milidetik (bertanda) |
| `Duration.from_secs(n)` | `Duration.secs(n)` | `n` detik (bertanda) |
| `Duration.from_minutes(n)` | `Duration.mins(n)` | `n` menit (bertanda) |
| `Duration.from_hours(n)` | `Duration.hours(n)` | `n` jam (bertanda) |
| `Duration.from_days(n)` | — | `n` hari 24-jam (bertanda) |
| `Duration.from_weeks(n)` | — | `n` minggu 7-hari (bertanda) |
| `Duration.from_secs_f64(f)` | — | Detik pecahan yang dipotong menuju nol menjadi nanodetik |

`Duration` bersifat **bertanda**, dan setiap konstruktor mempertahankan tandanya:
`Duration.from_nanos(-1).as_nanos()` bernilai `-1`, bukan nol. Pengurangan
mempertahankan hasil negatif alih-alih membatasinya — gunakan
`saturating_sub` bila Anda menginginkan pembatasan ke nol. Inilah yang membuat
`duration_parse.parse(&Text.from("-15m"))` berarti lima belas menit
ke belakang, dan hal ini selaras dengan Go, Java, serta C++, bukan Rust.

`Duration.zero()` dan `Duration.max_value()` adalah metode statis (tidak ada
konstanta terkait `Duration.ZERO` atau `Duration.MAX`). Konstruktor singkat
(`Duration.nanos`, `.micros`, `.millis`, `.secs`, `.mins`, `.hours`) mendelegasikan
langsung ke representasi yang sama dengan padanan `from_*`-nya.

### Gula literal (pada bilangan bulat apa pun) {#literal-sugar-on-any-integer}

```verum
5.nanos()       5.micros()      5.millis()
5.secs()        5.mins()        5.hours()
// The family stops at `hours` on purpose: it mirrors `Duration`'s own
// short constructors exactly, with no synonyms. For longer spans name
// the constructor — `Duration.from_days(5)`, `Duration.from_weeks(2)`.
```

### Inspeksi {#inspection}

```verum
d.as_nanos() -> Int        d.as_micros() -> Int
d.as_millis() -> Int       d.as_secs() -> Int
d.as_minutes() -> Int      d.as_hours() -> Int
d.as_days() -> Int         d.as_weeks() -> Int
d.as_secs_f64() -> Float
d.subsec_nanos() -> Int    d.subsec_micros() -> Int    d.subsec_millis() -> Int
d.is_zero() -> Bool
```

### Aritmetika {#arithmetic}

```verum
d + d2        d - d2        d * n         d / n
d.checked_add(d2) / checked_sub / checked_mul / checked_div -> Maybe<Duration>
d.saturating_add(d2) / saturating_sub / saturating_mul
// Scaling is by `Int`. There is no float-factor multiply and no
// `saturating_div`: division can only fail on a zero divisor, which
// `checked_div` already reports.
```

Mengimplementasikan `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Default`, `Clone`, `Copy`, `Hash`, `Debug`, dan `Display` (serta mengekspos `public nanos: Int` ditambah konstanta skala satuan `NANOS_PER_MICRO`, `NANOS_PER_MILLI`, `NANOS_PER_SEC`, `NANOS_PER_MIN`, `NANOS_PER_HOUR`, `MILLIS_PER_SEC`, `MICROS_PER_SEC`).
Semua konstruktor `Duration` murni, pengakses satuan, `is_zero()`, serta
metode aritmetika `checked_*` / `saturating_*` dideklarasikan sebagai `pure fn`,
sehingga dapat dikomposisikan langsung di dalam kombinator sinkron seperti
`Maybe.and_then` tanpa memicu galat batas `excludes {Async}`.

---

## `Instant` — waktu monotonik {#instant-monotonic-time}

Selalu bergerak maju. Tidak terpengaruh oleh penyesuaian jam dinding (NTP, DST,
perubahan waktu manual). Gunakan untuk mengukur waktu berlalu.

```verum
Instant.now() -> Instant

i.elapsed() -> Duration                 // since this instant
i.duration_since(earlier) -> Maybe<Duration>   // None if i < earlier
i.saturating_duration_since(earlier) -> Duration  // zero if i < earlier

i.checked_add(duration) -> Maybe<Instant>
i.checked_sub(duration) -> Maybe<Instant>
Instant.from_nanos(nanos) -> Instant     i.as_nanos() -> Int
i + duration        i - duration        i - other -> Duration
i < other    i == other                   // comparison
```

`Instant` mengimplementasikan `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Clone`, `Copy`,
`Hash`, `Debug`, dan `Display` (ditambah `Sub<Instant, Output = Duration>`).

Impor `core.base.protocols.Ord` untuk membandingkan dua instan dengan `cmp`. Untuk
`early = Instant.from_nanos(17)` dan `late = Instant.from_nanos(43)`,
`early.cmp(&late)` mengembalikan `Ordering.Less`. Menukar argumennya akan mengembalikan
`Ordering.Greater`. Membandingkan sebuah instan dengan dirinya sendiri mengembalikan `Ordering.Equal`.

### Pengukuran umum {#typical-measurement}

```verum
let start = Instant.now();
do_work();
let elapsed = start.elapsed();
print(f"took {elapsed.as_millis()} ms");
```

---

## `Stopwatch` — pewaktuan monotonik yang dapat dijeda {#stopwatch}

Stopwatch monotonik lintas platform yang mengikuti pola deklarasi tunggal
yang sama seperti `Instant` dan `Duration`. Pembacaan jam didelegasikan ke
`core.intrinsics.runtime.time.monotonic_nanos`, dan rentang waktu berlalu mengembalikan
nilai `Duration` kanonik. Mengimplementasikan `Clone` dan `Copy`.

```verum
mount core.time.{Stopwatch, Duration};

Stopwatch.new() -> Stopwatch        // dibuat dalam keadaan berjalan
Stopwatch.started() -> Stopwatch    // alias eksplisit untuk new()
Stopwatch.stopped() -> Stopwatch    // dibuat dalam keadaan dijeda pada 0 ns

sw.start()                          // lanjutkan (no-op jika sedang berjalan)
sw.stop()                           // jeda, mempertahankan akumulasi waktu berlalu
sw.reset()                          // hapus waktu berlalu dan hentikan
sw.restart()                        // hapus waktu berlalu dan langsung mulai
sw.elapsed() -> Duration            // total waktu terakumulasi + durasi berjalan saat ini
sw.lap() -> Duration                // kembalikan waktu berlalu dan nolkan penghitung (mempertahankan status berjalan)
sw.is_running() -> Bool
```

```verum
mount core.time.{Stopwatch, Duration};

fn measure_phases() -> (Duration, Duration) {
    let mut sw = Stopwatch.started();
    let phase1 = sw.lap();
    sw.stop();
    let paused = sw.elapsed();
    sw.start();
    let phase2 = sw.elapsed();
    assert(paused >= Duration.zero());
    (phase1, phase2)
}
```

---

## `SystemTime` — waktu jam dinding {#systemtime-wall-clock-time}

Terikat pada waktu dunia nyata. Rentan terhadap penyesuaian (NTP, DST, detik kabisat).

```verum
SystemTime.now() -> SystemTime
SystemTime.UNIX_EPOCH() -> SystemTime    // 1970-01-01T00:00:00Z (fungsi statis)
SystemTime.from_timestamp(secs: Int) -> SystemTime
SystemTime.from_timestamp_millis(ms: Int) -> SystemTime

t.duration_since(&earlier) -> Result<Duration, SystemTimeError>
t.duration_since_epoch() -> Duration
t.elapsed() -> Result<Duration, SystemTimeError>
t.timestamp() -> Int                     // detik Unix bulat
t.timestamp_millis() -> Int              // milidetik Unix
t.timestamp_nanos() -> Int               // nanodetik Unix
t.checked_add(duration) -> Maybe<SystemTime>
t.checked_sub(duration) -> Maybe<SystemTime>
t + duration        t - duration
t < other    t == other

type SystemTimeError is
    | WentBackwards(Duration)      // `earlier` lebih baru daripada `self`
    | Overflow;                    // rentang tidak muat dalam nanodetik Int64

err.duration() -> Duration         // rentang mundur; nol untuk `Overflow`
```

`core.time.system_time` juga mengekspor fungsi praktis bebas untuk stempel waktu Unix jam dinding: `now_unix_ns()`, `now_unix_us()`, `now_unix_ms()`, `now_unix_s()`, dan `epoch_seconds()` (alias untuk `now_unix_s()`).

### Pembantu epoch Unix {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH())
    .unwrap_or(Duration.zero())
    .as_millis();
```

### Kapan menggunakan yang mana {#when-to-use-which}

| Kebutuhan | Gunakan |
|---|---|
| Mengukur waktu berlalu | `Instant` |
| Pewaktuan jeda / lanjut / putaran (lap) | `Stopwatch` |
| Menjadwalkan pekerjaan masa depan | `Instant.now() + duration` |
| Stempel waktu untuk log, tampilan pengguna | `SystemTime` |
| Membandingkan dengan `mtime` sistem berkas | `SystemTime` |
| Menyimpan sebagai rekaman persisten | `SystemTime` (konversi ke epoch UNIX) |

---

## Tidur (Sleep) {#sleep}

```verum
Time.sleep(duration)                            // blocking
Time.sleep_ms(ms)                               Time.sleep_secs(secs)

sleep(duration).await                            // async (from core.async)
sleep_until(instant).await
```

---

## Interval berulang (`core.async.interval`) {#repeating-intervals-core-async-interval}

`Interval` (pemblokir `tick() -> Int`) dan `AsyncInterval` (`Stream` dengan `Item = ()`) berada di **`core.async.interval`** (Cincin 3), bukan `core.time`, karena `AsyncInterval` bergantung pada `core.async.poll` dan `core.async.stream`.

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
```

Lihat **[`core.async` → Pengatur waktu dan interval](/id/docs/stdlib/async#timers)** untuk referensi API lengkap dan tabel perbandingan antara `core.async.interval.Interval`, `core.async.interval.AsyncInterval`, `core.async.timer.TimerInterval`, dan `core.async.stream.StreamInterval`.

---

## Ruang nama `Time` {#time-namespace}

Metode statis yang praktis. Waktu jam dinding sengaja tidak diletakkan di sini:
waktu tersebut adalah kapabilitas, diakses melalui konteks `Clock`, bukan metode statis
yang dapat dipanggil siapa saja. Untuk titik monotonik, gunakan `Instant.now()`.

```verum
Time.now() -> Duration                  // monotonic, since epoch
Time.monotonic() -> Int                 // raw nanoseconds
Time.sleep(duration)
Time.sleep_ms(ms)                       Time.sleep_secs(secs)
```

---

## Intrinsik tingkat rendah {#low-level-intrinsics}

Intrinsik `@requires_runtime` ini berada dalam `core.intrinsics.runtime.time`
(tidak diekspor ulang dari `core.time`) dan menopang API `Instant`,
`SystemTime`, `Stopwatch`, dan `Time` di tingkat yang lebih tinggi:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos,
    realtime_nanos,
    realtime_secs,
    sleep_ms,
    sleep_ns,
};

// monotonic_nanos() -> UInt64           // CLOCK_MONOTONIC / setara
// realtime_nanos() -> UInt64            // CLOCK_REALTIME / setara
// realtime_secs() -> Int64
// sleep_ms(ms: UInt64) / sleep_ns(ns: UInt64)
```

---

## Stempel waktu untuk log {#timestamps-for-logs}

Idiom umum — mencatat waktu absolut dan waktu berlalu monotonik:

```verum
type LogLine is {
    wall_time: SystemTime,
    elapsed_ms: Int,
    message: Text,
};

fn now_line(msg: Text, program_start: Instant) -> LogLine {
    LogLine {
        wall_time: SystemTime.now(),
        elapsed_ms: program_start.elapsed().as_millis(),
        message: msg,
    }
}
```

---

## `rfc3339` — stempel waktu ISO 8601 {#rfc3339-iso-8601-timestamps}

```verum
mount core.time.rfc3339.{Rfc3339Time, parse, format_utc, format_with_offset};

// Parse.
let t = parse(&Text.from("2026-04-22T14:30:00.123Z")).unwrap();
assert_eq(t.unix_seconds, 1_776_868_200);
assert_eq(t.nanos, 123_000_000);
assert_eq(t.offset_minutes, 0);

// Format.
let s = format_utc(t.unix_seconds, t.nanos);
let tz = format_with_offset(t.unix_seconds, 0, 180);  // +03:00
```

Tata bahasa RFC 3339 lengkap dengan aritmetika tanggal civil-from-days Howard Hinnant
(tanpa kebergantungan intrinsik matematika eksternal). Pemisah `T` / `Z` tidak peka
huruf besar/kecil, toleransi spasi untuk `T`, pecahan berpresisi
nanodetik (ditambah nol/dipotong hingga 9 digit), offset dipertahankan
saat penguraian dan diterapkan untuk menggeser `unix_seconds` ke UTC sebenarnya.
`core.time.rfc3339` juga mengekspor `format_utc_with_nanos`,
`format_iso8601_basic`, `now_utc`, `add_seconds`, dan `diff_seconds`.
`Rfc3339Time` menurunkan `Eq`, `Clone`, dan `Debug`, serta `Rfc3339Error`
(`Malformed(Text) | InvalidField(Text) | OutOfRange(Text)`) mengimplementasikan
`Display`, `Debug`, `PartialEq`, dan `Eq`. Detik kabisat `:60`
pra-2012 diterima saat penguraian dan diruntuhkan menjadi `:59` pada keluaran detik Unix.

## `cron` — evaluator ekspresi crontab {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr, CronError};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

Jadwal yang tidak terbentuk dengan baik mengembalikan `CronError` (`WrongFieldCount(Int) | InvalidField(Text) | ValueOutOfRange(Text)`, mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`).

Mengurai crontab 5-kolom POSIX:

```
┌─── minute (0-59)
│ ┌── hour (0-23)
│ │ ┌─ day-of-month (1-31)
│ │ │ ┌ month (1-12; JAN-DEC)
│ │ │ │ ┌ day-of-week (0-6; SUN-SAT)
│ │ │ │ │
* * * * *
```

Setiap bentuk sintaksis (`*`, literal, `a-b`, `a-b/s`, `*/s`, `a,b,c`),
alias `JAN..DEC` / `SUN..SAT` tanpa peka huruf besar/kecil, serta semantik ATAU vixie-cron
ketika baik DOM maupun DOW dibatasi secara eksplisit
(perilaku cron bawaan sejak penulisan ulang Paul Vixie pada 1987).

`next_after_unix` menggunakan penjadwalan lompat kolom-terkasar untuk mengurangi
pemindaian kasus terburuk dari menit-demi-menit menjadi bulan-demi-bulan
saat jauh dari kecocokan. Batas pencarian 8 tahun menjaga agar spesifikasi
patologis yang tidak memiliki waktu pemicuan tidak berputar tanpa henti.

---

## `duration_parse` — string durasi yang dapat dibaca manusia {#durationparse-human-readable-duration-strings}

```verum
mount core.time.duration_parse;

let d: Duration = duration_parse.parse(&Text.from("1h30m"))?;       // 1 h + 30 min
let t: Duration = duration_parse.parse(&Text.from("500ms"))?;       // 500 ms
let f: Duration = duration_parse.parse(&Text.from("1.5s"))?;        // 1.5 s
let n: Duration = duration_parse.parse(&Text.from("-15m"))?;        // negative span
let i: Duration = duration_parse.parse(&Text.from("PT1H30M"))?;     // ISO 8601
```

Dua tata bahasa dikenali:

| Bentuk | Contoh | Catatan |
|------|---------|-------|
| Bergaya Go ringkas | `1h30m`, `500ms`, `2h 30m` | spasi ditoleransi; pecahan diizinkan |
| Durasi ISO 8601 | `PT1H30M`, `P1D`, `PT0.5S` | berkas konfigurasi lintas bahasa |

### Unit yang didukung {#supported-units}

| Unit | Akhiran | Contoh |
|------|--------|---------|
| nanodetik | `ns` | `100ns` |
| mikrodetik | `us` / `µs` | `250us` |
| milidetik | `ms` | `500ms` |
| detik | `s` | `30s` |
| menit | `m` | `5m` |
| jam | `h` | `2h` |
| hari | `d` | `7d` |
| minggu | `w` | `1w` |

Digunakan dalam berkas konfigurasi (`timeout = "30s"`), flag CLI (`--interval 5m`),
dan API penjadwal. Masukan yang lebih panjang dari `MAX_DURATION_INPUT_BYTES` (`256`)
ditolak sebelum penguraian. `DurationParseError`
(`Empty | Malformed(Text) | UnknownUnit(Text) | Overflow | InputTooLong { public limit_bytes: Int }`)
mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`; kesalahan ketik muncul sebagai
`DurationParseError.UnknownUnit` alih-alih menggunakan nilai bawaan secara diam-diam.

## `julian` — Hari Julian ↔ Unix / Gregorian {#julian-julian-day-unix-gregorian}

```verum
mount core.time.julian;
```

Hari Julian (JD) adalah hitungan hari kontinu sejak tengah hari UTC pada
4713-01-01 SM (kalender Julian proleptik). Fungsi SQLite
`julianday(...)` / `strftime('%J', ...)` menyimpan stempel waktu dalam bentuk
ini; komputasi astronomi dan efemeris juga menggunakannya.

### Konstanta epoch {#epoch-constants}

| Konstanta | Nilai | Referensi |
|----------|-------|-----------|
| `JD_UNIX_EPOCH` | 2440587.5 | 1970-01-01 00:00 UTC |
| `JD_J2000` | 2451545.0 | 2000-01-01 12:00 UTC |
| `JD_MJD_EPOCH` | 2400000.5 | Basis Hari Julian Termodifikasi (1858-11-17) |
| `SECS_PER_DAY` / `MILLIS_PER_DAY` | `86_400` / `86_400_000` | Skala hari bilangan bulat (`SECS_PER_DAY_F`, `MILLIS_PER_DAY_F` untuk `Float64`) |

### Permukaan konversi {#conversion-surface}

```verum
public fn julian_from_unix_ms(ms: Int64) -> Float64;
public fn unix_ms_from_julian(jd: Float64) -> Int64;
public fn julian_from_unix_secs(s: Int64) -> Float64;
public fn unix_secs_from_julian(jd: Float64) -> Int64;

public fn julian_from_ymd(year: Int, month: Int, day: Int) -> Float64;
public fn ymd_from_julian(jd: Float64) -> (Int, Int, Int);

public fn time_fraction_from_hms(hour: Int, min: Int, sec: Int, ms: Int) -> Float64;
public fn hms_from_julian(jd: Float64) -> (Int, Int, Int, Int);  // (h, m, s, ms)

public fn julian_from_gregorian(y: Int, mo: Int, d: Int,
                                h: Int, mi: Int, s: Int, ms: Int) -> Float64;
public fn gregorian_from_julian(jd: Float64)
    -> (Int, Int, Int, Int, Int, Int, Int);  // (y, mo, d, h, mi, s, ms)

public fn mjd_from_julian(jd: Float64) -> Float64;
public fn julian_from_mjd(mjd: Float64) -> Float64;
```

Algoritma berasal dari Richards (*Mapping Time*, 1998). Jalur nomor hari
menggunakan aritmetika bilangan bulat; hanya pecahan waktu-dalam-hari yang menggunakan
`Float64` — mantisa 53-bit milik `Float64` menyimpan resolusi milidetik
tanpa kehilangan presisi selama ±80 juta tahun di sekitar tahun 1970.

---

## Keterbatasan yang diketahui {#open-defects}

`Duration` bersifat bertanda: `Duration.nanos(-1).as_nanos()` dan
`Duration.from_nanos(-1).as_nanos()` keduanya mengembalikan `-1`, dan
`duration_parse.parse(&Text.from("-15m"))` menerima rentang negatif.
`duration_since` melaporkan `Overflow` di luar rentang nanodetik `Int64`
alih-alih membungkus ulang hasilnya. Keterbatasan selebihnya tercantum di bawah ini.

| Modul | Keterbatasan saat ini | Catatan |
|---|---|---|
| `cron.vr` | Tidak ada dukungan untuk ekstensi vixie-cron (`@hourly`/`W`/`L`/`#n`). | Hanya ekspresi crontab POSIX 5-kolom standar yang diurai. |

## Lihat juga {#see-also}

- **[async → timers](/id/docs/stdlib/async#timers)** — `sleep`, `timeout`, `Interval`.
- **[intrinsics](/id/docs/stdlib/intrinsics)** — `monotonic_nanos`, `rdtsc`, `rdtscp`.
- **[sys](/id/docs/stdlib/sys)** — padanan `clock_gettime` / libSystem platform.
- **[`stdlib/database`](/id/docs/stdlib/database)** — SQLite native menggunakan `julian` untuk stempel waktu `julianday(...)` / `date(...)`.
