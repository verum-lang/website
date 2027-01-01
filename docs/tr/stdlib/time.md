---
sidebar_position: 2
title: "Zaman"
description: "Duration, Instant, SystemTime, RFC 3339, cron, süre ayrıştırma ve Jülyen Günü — monotonik ve duvar saati zamanı."
status: partial
status_detail: "Yorumlayıcı uyumluluk testleri duration_parse, system_time, rfc3339, interval ve cron (stable) için geçer; duration, julian, stopwatch, instant ve mod ölçülmüş partial yorumlayıcı kapsamına sahiptir; yerel AOT denkliği ise ayrıca izlenmektedir."
locale: "tr"
canonicalId: "stdlib/time"
canonicalSha256: "b84d28f39ea73dae"
slug: "/tr/docs/stdlib/time"
---

# `core.time` — Süreler, anlar, takvimler {#core-time-durations-instants-calendars}

Monotonik zaman (`Instant`), duvar saati zamanı (`SystemTime`), işaretli
nanosaniye süreleri (`Duration`), RFC 3339 zaman damgaları, POSIX crontab
zamanlaması, insan tarafından okunabilir süre ayrıştırması ve Jülyen Günü
dönüşümleri.
`core.time` **Halka 2 (`data`)** içinde yer alır; yinelenen zamanlayıcılar
(`Interval` ve `AsyncInterval`), `AsyncInterval` `Stream` uyguladığı için
[`core.async.interval`](/tr/docs/stdlib/async#timers) (Halka 3) içinde
bulunur.

| Dosya | İçindekiler |
|---|---|
| `duration.vr` | `Duration` — işaretli nanosaniye zaman aralığı + son ek `Int` kurucuları |
| `duration_parse.vr` | İnsan tarafından okunabilir süre dizgesi ayrıştırıcısı (`"1h30m"`, `"500ms"`, ISO 8601 `"PT…"`) |
| `instant.vr` | `Instant` — zamanda monotonik nokta |
| `stopwatch.vr` | `Stopwatch` — duraklatılabilir monotonik kronometre (`start`, `stop`, `lap`, `elapsed`, `restart`) |
| `system_time.vr` | `SystemTime`, `SystemTimeError`, Unix dönemi yardımcıları (`now_unix_*`, `epoch_seconds`) |
| `rfc3339.vr` | RFC 3339 zaman damgası ayrıştırıcısı ve yazdırıcısı |
| `cron.vr` | POSIX 5 alanlı crontab ayrıştırıcısı ve sonraki tetikleme zamanlayıcısı |
| `julian.vr` | Jülyen Günü ↔ Unix / Miladi dönüşümler (Richards 1998) |
| `mod.vr` | `Time` ad alanı + yeniden dışa aktarımlar |

## Hızlı başlangıç {#quick-start}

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

### Zaman türü seçimi {#choosing-a-time-type}

| Gereksinim | Kullanılacak | Saat garantisi |
|---|---|---|
| Zaman aralığı, zaman aşımı veya aritmetik fark | `Duration` (`core.time`) | İşaretli nanosaniye (`Int`); insan tarafından okunabilir dizgeleri `core.time.duration_parse.parse` ile ayrıştırın |
| Geçen gecikmeyi veya son tarihleri ölçme | `Instant` / `Stopwatch` | Monotonik — NTP/yaz saati değişikliklerinde asla geriye sıçramaz |
| Günlükler veya depolama için duvar saati zaman damgası | `SystemTime` / `core.time.rfc3339` | Medeni UTC / Unix dönemi; saat eşitlemesinde ayarlanabilir |
| Yinelenen takvim zamanlaması (`0 9 * * 1-5`) | `CronExpr` (`core.time.cron`) | Saf UTC 5 alanlı POSIX crontab sonraki tetikleme hesaplaması |
| Tarihsel tarihler / SQLite `julianday` | `core.time.julian` | Öngörülü Miladi ↔ Jülyen Günü / Değiştirilmiş Jülyen Günü |
| Asenkron periyodik tik akışı | [`core.async.interval`](/tr/docs/stdlib/async#timers) | Halka 3 asenkron yürütücülerinde `Stream` uygular |

## Modül durumu {#module-status}

Her `core.time.*` modülü açık bir uyumluluk (conformance) durumu taşır —
[`core.base`](./base.md#module-status) ve
[`core.collections`](./collections.md#module-status) ile aynı sözleşme.
Durum satırı, modülün hem Katman 0 (yorumlayıcı) hem de Katman 1 (AOT) altında
`core-tests/time/<module>/` tarafından sınanan genel API'si üzerindeki doğruluk
tablosudur. Katmanlar arasındaki uyumsuzluk kendi başına bir test başarısızlığıdır.

| Durum | Anlamı |
|---|---|
| **complete** | **stable** durumunun gerektirdiği her şeye ek olarak uyumluluk envanterinin en üst düzey için belirlediği kapsam çıtası: özellik testleriyle sabitlenmiş cebirsel yasalar, doğrulanmış çapraz standart kütüphane entegrasyonu ve modülün denetim bulgularının sonuçlandırılmış veya yönlendirilmiş olması. **stable** bir modül bunlar tamamlandığında **complete** düzeyine yükselir — bu ikisi eş anlamlı değildir. |
| **stable** | Her genel yöntem yorumlayıcı + AOT altında uyumluluk testinden geçmiştir; cebirsel yasalar sabitlenmiştir. |
| **partial** | Alt küme kararlıdır; geri kalanı modül bazında belgelenen yukarı akış kusurları tarafından engellenmektedir. |
| **regression-only** | Testler dil düzeyindeki kusurlara takılmaktadır (modüller arası yardımcı çağrılarda işlev kimliği yeniden eşlemesi, arşiv güdümlü `monotonic_nanos` çözümlemesi, …). |
| **undocumented** | Kaynaktan anlık görüntü; henüz çalışma zamanı uyumluluk sabitlemesi yoktur. |
| **unverified** | Uyumluluk paketi bu modüle karşı çalıştırılmamıştır; bu nedenle satırındaki hiçbir şey bir ölçüm değildir. **undocumented** durumundan farklıdır: modül `core-tests/` içine yönlendirilmiştir, ancak bunu talep etmeye başlayan canlılık denetiminden bu yana hiçbir sonuç kaydedilmemiştir. |

| Modül | Durum | Uyumluluk paketi |
|---|---|---|
| `duration.vr` | **partial** | [core-tests/time/duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration) — kayıt tabanlı kurucular/erişimciler, işaretli ayrıştırma, negatif Debug çıktısı ve `Int.MIN × -1` çarpma koruması gerileme kapsamına sahiptir. Kayıtları sıralama ve test ardışık düzeni `d / Int` sabitlenmiş sınırlamalar olarak kalır. Daha geniş yerel yeniden doğrulama beklemektedir. |
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — yorumlayıcı altında geçer ve yapılandırılmış hata yollarıyla birlikte insan tarafından okunabilir ve ISO 8601 süre ayrıştırmasını kapsar; daha geniş AOT denkliği doğrulaması izlenmektedir. |
| `instant.vr` | **partial** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` ve `Time.monotonic`, `core.intrinsics.runtime.time.monotonic_nanos` kullanır. İşaretli aritmetik, geçen süre denetimleri ve kayıt gidiş-dönüşleri yorumlayıcı altında geçer; doygunluk uç durumları ve kayıt sıralama ayrıca izlenmektedir. |
| `stopwatch.vr` | **partial** | [core-tests/time/stopwatch](https://github.com/verum-lang/verum/tree/main/core-tests/time/stopwatch) — `monotonic_nanos` ve `Duration` ile desteklenen, `new`, `started`, `stopped`, `start`, `stop`, `reset`, `restart`, `elapsed`, `lap` ve `is_running` işlemlerini kapsayan çapraz platform `Stopwatch`. |
| `system_time.vr` | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — `nanos ∈ [0, 1e9)` koşulunu koruyan elde-normalleştirilmiş işaretli `checked_add`/`checked_sub`, `Maybe.None` değerinin `Int64` taşmasını işaret ettiği ve dönem öncesi zaman damgalarının geçerli kaldığı işaretli zaman çizelgesi semantiği (`from_timestamp(-100)` ile tutarlı) ve `from_timestamp_millis` içinde taban-normalleştirilmiş negatif girdiler. Kayıt sıralama bilinen bir sınırlama olarak kalır. |
| `rfc3339.vr` | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — yorumlayıcı kapsamı UTC ve kaydırma biçimlendirmesini, 1970 öncesi Öklid gün bölmeyi ve gidiş-dönüş ayrıştırmayı içerir. |
| `cron.vr` | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — yorumlayıcı kapsamı `decompose` işleminin taban semantiğini ve dönem öncesi anlar için dakika hizalamasını içerir. |
| `julian.vr` | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — saf `Int`/`Float` takvim dönüşümleri yorumlayıcı altında geçer ve AOT altında neredeyse tüm durumları kapsar. |
| `mod.vr` | **partial** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — odaklanmış yorumlayıcı denetimleri negatif uyku sürelerini, canlı saat kurucu/erişimci gidiş-dönüşlerini ve monotonik/`Instant` aralıklandırmasını kapsar; biçimlendirme uç durumları ayrıca izlenmektedir. |

Yorumlayıcı kapsamı ile yerel kapsam ayrıdır. Modül başına denetimler,
bayt dilimi ve yöntem dağıtım yolları dahil olmak üzere bekleyen yerel
denetimleri kaydeder. `stable` bir yorumlayıcı sonucu AOT denkliğini tesis
etmez; `complete` düzeyine yükselmek [durum kuralında](./status-convention.md)
tanımlanan kapsamı gerektirir.

Durum tablosu çalışma zamanı gerçeğidir, dosyanın `lifecycle` açıklaması değil:
`@arch_module(...)` içindeki `lifecycle: Lifecycle.Definition` kaynak modülün
yaşam döngüsü bildirimidir; yukarıdaki tablo ise çalışma zamanının şu anda
sunduklarını kaydeder. İkisi ayrıştığında, çağırıcılar için doğruluk kaynağı
tablodur.

---

## `Duration` {#duration}

Nanosaniye çözünürlüğünde zaman aralığı.

### Oluşturma {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| Kurucu | Kısa takma ad | Anlamı |
|---|---|---|
| `Duration.zero()` | — | Sıfır uzunlukta süre (`0 ns`) |
| `Duration.max_value()` | — | Temsil edilebilir en büyük işaretli süre (`Int.max_value()` ns) |
| `Duration.from_nanos(n)` | `Duration.nanos(n)` | `n` nanosaniye (işaretli) |
| `Duration.from_micros(n)` | `Duration.micros(n)` | `n` mikrosaniye (işaretli) |
| `Duration.from_millis(n)` | `Duration.millis(n)` | `n` milisaniye (işaretli) |
| `Duration.from_secs(n)` | `Duration.secs(n)` | `n` saniye (işaretli) |
| `Duration.from_minutes(n)` | `Duration.mins(n)` | `n` dakika (işaretli) |
| `Duration.from_hours(n)` | `Duration.hours(n)` | `n` saat (işaretli) |
| `Duration.from_days(n)` | — | `n` adet 24 saatlik gün (işaretli) |
| `Duration.from_weeks(n)` | — | `n` adet 7 günlük hafta (işaretli) |
| `Duration.from_secs_f64(f)` | — | Sıfıra doğru kesilmiş kesirli saniyeler (nanosaniye olarak) |

`Duration` **işaretlidir** ve her kurucu işareti korur:
`Duration.from_nanos(-1).as_nanos()` sıfır değil, `-1` döndürür. Çıkarma
işlemi sıfıra sabitlemek yerine negatif bir sonuç tutar — sıfıra sabitlemek
istediğinizde `saturating_sub` kullanın. `duration_parse.parse(&Text.from("-15m"))`
ifadesinin on beş dakika geriye anlamına gelmesini sağlayan budur ve
Rust yerine Go, Java ve C++ ile uyumludur.

`Duration.zero()` ve `Duration.max_value()` statik yöntemlerdir (`Duration.ZERO`
veya `Duration.MAX` ilişkili sabitleri yoktur). Kısa kurucular (`Duration.nanos`,
`.micros`, `.millis`, `.secs`, `.mins`, `.hours`) doğrudan `from_*`
karşılıklarıyla aynı temsile devreder.

### Sabit sözdizimsel kolaylık (herhangi bir tam sayı üzerinde) {#literal-sugar-on-any-integer}

```verum
5.nanos()       5.micros()      5.millis()
5.secs()        5.mins()        5.hours()
// Aile kasıtlı olarak `hours` düzeyinde durur: `Duration`'ın kendi kısa
// kurucularını eş anlamlılar olmadan bire bir yansıtır. Daha uzun aralıklar için
// kurucuyu adlandırın — `Duration.from_days(5)`, `Duration.from_weeks(2)`.
```

### İnceleme {#inspection}

```verum
d.as_nanos() -> Int        d.as_micros() -> Int
d.as_millis() -> Int       d.as_secs() -> Int
d.as_minutes() -> Int      d.as_hours() -> Int
d.as_days() -> Int         d.as_weeks() -> Int
d.as_secs_f64() -> Float
d.subsec_nanos() -> Int    d.subsec_micros() -> Int    d.subsec_millis() -> Int
d.is_zero() -> Bool
```

### Aritmetik {#arithmetic}

```verum
d + d2        d - d2        d * n         d / n
d.checked_add(d2) / checked_sub / checked_mul / checked_div -> Maybe<Duration>
d.saturating_add(d2) / saturating_sub / saturating_mul
// Ölçekleme `Int` iledir. Kayan nokta çarpanlı çarpma ve `saturating_div`
// yoktur: bölme yalnızca sıfır bölenle başarısız olabilir, ki bunu
// `checked_div` zaten bildirir.
```

`PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Default`, `Clone`, `Copy`, `Hash`, `Debug` ve `Display` protokollerini uygular (ayrıca `public nanos: Int` ile `NANOS_PER_MICRO`, `NANOS_PER_MILLI`, `NANOS_PER_SEC`, `NANOS_PER_MIN`, `NANOS_PER_HOUR`, `MILLIS_PER_SEC`, `MICROS_PER_SEC` birim ölçeği sabitlerini sunar).
Tüm saf `Duration` yapıcıları, birim erişimcileri, `is_zero()` ve
`checked_*` / `saturating_*` aritmetik yöntemleri `pure fn` olarak bildirilmiştir;
bu nedenle bir `excludes {Async}` kısıt hatasını tetiklemeden `Maybe.and_then`
gibi senkron birleştiriciler içinde doğrudan birleştirilebilirler.

---

## `Instant` — monotonik zaman {#instant-monotonic-time}

Her zaman ileri doğru hareket eder. Duvar saati ayarlamalarından (NTP, DST,
elle saat değişiklikleri) etkilenmez. Geçen süreyi ölçmek için kullanın.

```verum
Instant.now() -> Instant

i.elapsed() -> Duration                 // bu andan itibaren
i.duration_since(earlier) -> Maybe<Duration>   // i < earlier ise None
i.saturating_duration_since(earlier) -> Duration  // i < earlier ise sıfır

i.checked_add(duration) -> Maybe<Instant>
i.checked_sub(duration) -> Maybe<Instant>
Instant.from_nanos(nanos) -> Instant     i.as_nanos() -> Int
i + duration        i - duration        i - other -> Duration
i < other    i == other                   // karşılaştırma
```

`Instant`; `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Clone`, `Copy`,
`Hash`, `Debug` ve `Display` uygular (ayrıca `Sub<Instant, Output = Duration>`).
İki anı `cmp` ile karşılaştırmak için `core.base.protocols.Ord` modülünü
içe aktarın. `early = Instant.from_nanos(17)` ve `late = Instant.from_nanos(43)`
için `early.cmp(&late)`, `Ordering.Less` döndürür. Argümanların yerini
değiştirmek `Ordering.Greater` döndürür. Bir anı kendisiyle karşılaştırmak
`Ordering.Equal` döndürür.

### Tipik ölçüm {#typical-measurement}

```verum
let start = Instant.now();
do_work();
let elapsed = start.elapsed();
print(f"took {elapsed.as_millis()} ms");
```

---

## `Stopwatch` — duraklatılabilir monotonik zamanlama {#stopwatch}

`Instant` ve `Duration` ile aynı tek bildirim (single-declaration) örüntüsünü
izleyen çapraz platform monotonik kronometre. Saat okumaları
`core.intrinsics.runtime.time.monotonic_nanos` işlevine devredilir ve geçen
süre aralıkları kanonik `Duration` değerleri döndürür. `Clone` ve `Copy`
protokollerini uygular.

```verum
mount core.time.{Stopwatch, Duration};

Stopwatch.new() -> Stopwatch        // çalışır durumda oluşturulur
Stopwatch.started() -> Stopwatch    // new() için açık takma ad
Stopwatch.stopped() -> Stopwatch    // 0 ns değerinde duraklatılmış olarak oluşturulur

sw.start()                          // sürdür (çalışıyorsa etkisiz işlem)
sw.stop()                           // biriken geçen süreyi koruyarak duraklat
sw.reset()                          // geçen süreyi temizle ve durdur
sw.restart()                        // geçen süreyi temizle ve hemen başlat
sw.elapsed() -> Duration            // toplam biriken + mevcut çalışma süresi
sw.lap() -> Duration                // geçen süreyi döndür ve sayacı sıfırla (çalışma durumunu korur)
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

## `SystemTime` — duvar saati zamanı {#systemtime-wall-clock-time}

Gerçek dünya zamanına bağlıdır. Ayarlamalara (NTP, DST, artık saniyeler)
tabidir.

```verum
SystemTime.now() -> SystemTime
SystemTime.UNIX_EPOCH() -> SystemTime    // 1970-01-01T00:00:00Z (static function)
SystemTime.from_timestamp(secs: Int) -> SystemTime
SystemTime.from_timestamp_millis(ms: Int) -> SystemTime

t.duration_since(&earlier) -> Result<Duration, SystemTimeError>
t.duration_since_epoch() -> Duration
t.elapsed() -> Result<Duration, SystemTimeError>
t.timestamp() -> Int                     // whole Unix seconds
t.timestamp_millis() -> Int              // Unix milliseconds
t.timestamp_nanos() -> Int               // Unix nanoseconds
t.checked_add(duration) -> Maybe<SystemTime>
t.checked_sub(duration) -> Maybe<SystemTime>
t + duration        t - duration
t < other    t == other

type SystemTimeError is
    | WentBackwards(Duration)      // `earlier` is later than `self`
    | Overflow;                    // span does not fit in Int64 nanoseconds

err.duration() -> Duration         // the backwards span; zero for `Overflow`
```

`core.time.system_time` ayrıca duvar saati Unix zaman damgaları için serbest
kolaylık işlevleri dışa aktarır: `now_unix_ns()`, `now_unix_us()`,
`now_unix_ms()`, `now_unix_s()` ve `epoch_seconds()` (`now_unix_s()` takma adı).

### Unix dönemi yardımcısı {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH())
    .unwrap_or(Duration.zero())
    .as_millis();
```

### Hangisini ne zaman kullanmalı {#when-to-use-which}

| Gereksinim | Kullanılacak |
|---|---|
| Geçen süreyi ölçme | `Instant` |
| Duraklatma / sürdürme / tur zamanlaması | `Stopwatch` |
| Gelecek işi zamanlama | `Instant.now() + duration` |
| Günlükler, kullanıcı görünümü için zaman damgası | `SystemTime` |
| Dosya sistemi `mtime` ile karşılaştırma | `SystemTime` |
| Kalıcı kayıt olarak saklama | `SystemTime` (UNIX dönemine dönüştürün) |

---

## Uyku {#sleep}

```verum
Time.sleep(duration)                            // engelleyici
Time.sleep_ms(ms)                               Time.sleep_secs(secs)

sleep(duration).await                            // eşzamansız (core.async içinden)
sleep_until(instant).await
```

---

## Yinelenen aralıklar (`core.async.interval`) {#repeating-intervals-core-async-interval}

`Interval` (engelleyici `tick() -> Int`) ve `AsyncInterval` (`Item = ()` ile `Stream`) `core.time` içinde değil **`core.async.interval`** (Halka 3) içinde yer alır; çünkü `AsyncInterval`, `core.async.poll` ve `core.async.stream` modüllerine bağımlıdır.

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
```

Tam API başvurusu ile `core.async.interval.Interval`, `core.async.interval.AsyncInterval`, `core.async.timer.TimerInterval` ve `core.async.stream.StreamInterval` arasındaki karşılaştırma tablosu için **[`core.async` → Zamanlayıcılar ve aralıklar](/tr/docs/stdlib/async#timers)** bölümüne bakın.

---

## `Time` ad alanı {#time-namespace}

Kullanışlı statik yöntemler. Duvar saati zamanı kasıtlı olarak burada
değildir: herkesin çağırabileceği statik bir işlev değil, `Clock` bağlamı
üzerinden erişilen bir yetenektir. Monotonik bir nokta için `Instant.now()`
kullanın.

```verum
Time.now() -> Duration                  // dönemden beri monotonik
Time.monotonic() -> Int                 // ham nanosaniye
Time.sleep(duration)
Time.sleep_ms(ms)                       Time.sleep_secs(secs)
```

---

## Düşük seviyeli içsel işlevler {#low-level-intrinsics}

Bu `@requires_runtime` içsel işlevleri `core.intrinsics.runtime.time` içinde
yaşar (`core.time` tarafından yeniden dışa aktarılmaz) ve daha üst düzey
`Instant`, `SystemTime`, `Stopwatch` ve `Time` API'lerini destekler:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos,
    realtime_nanos,
    realtime_secs,
    sleep_ms,
    sleep_ns,
};

// monotonic_nanos() -> UInt64           // CLOCK_MONOTONIC / eşdeğeri
// realtime_nanos() -> UInt64            // CLOCK_REALTIME / eşdeğeri
// realtime_secs() -> Int64
// sleep_ms(ms: UInt64) / sleep_ns(ns: UInt64)
```

---

## Günlükler için zaman damgaları {#timestamps-for-logs}

Yaygın deyim — mutlak zamanı ve monotonik geçen süreyi kaydedin:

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

## `rfc3339` — ISO 8601 zaman damgaları {#rfc3339-iso-8601-timestamps}

```verum
mount core.time.rfc3339.{Rfc3339Time, parse, format_utc, format_with_offset};

// Ayrıştır.
let t = parse(&Text.from("2026-04-22T14:30:00.123Z")).unwrap();
assert_eq(t.unix_seconds, 1_776_868_200);
assert_eq(t.nanos, 123_000_000);
assert_eq(t.offset_minutes, 0);

// Biçimlendir.
let s = format_utc(t.unix_seconds, t.nanos);
let tz = format_with_offset(t.unix_seconds, 0, 180);  // +03:00
```

Howard Hinnant günlerden-medeni-tarih aritmetiğine sahip eksiksiz RFC 3339
dilbilgisi (dış matematiksel içsel işlev bağımlılığı yoktur). Büyük/küçük
harfe duyarsız `T` / `Z` ayırıcıları, `T` yerine boşluk toleransı,
nanosaniye duyarlıklı kesirler (9 basamağa doldurulur/kırpılır), ayrıştırma
sırasında korunan ve `unix_seconds` değerini gerçek UTC'ye kaydırmak için
uygulanan saat dilimi farkı. `core.time.rfc3339` ayrıca `format_utc_with_nanos`,
`format_iso8601_basic`, `now_utc`, `add_seconds` ve `diff_seconds` işlevlerini
dışa aktarır. `Rfc3339Time`; `Eq`, `Clone` ve `Debug` türetir ve `Rfc3339Error`
(`Malformed(Text) | InvalidField(Text) | OutOfRange(Text)`), `Display`,
`Debug`, `PartialEq` ve `Eq` uygular. 2012 öncesi `:60` artık saniyeleri ayrıştırmada kabul
edilir, unix-saniye çıktısında `:59` değerine indirgenir.

## `cron` — crontab ifadesi değerlendiricisi {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr, CronError};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

Hatalı biçimlendirilmiş zamanlamalar `CronError` döndürür
(`WrongFieldCount(Int) | InvalidField(Text) | ValueOutOfRange(Text)`;
`Display`, `Debug`, `PartialEq` ve `Eq` uygular).

POSIX 5 alanlı crontab biçimini ayrıştırır:

```
┌─── dakika (0-59)
│ ┌── saat (0-23)
│ │ ┌─ ayın günü (1-31)
│ │ │ ┌ ay (1-12; JAN-DEC)
│ │ │ │ ┌ haftanın günü (0-6; SUN-SAT)
│ │ │ │ │
* * * * *
```

Tüm sözdizimsel biçimler (`*`, sabit değer, `a-b`, `a-b/s`, `*/s`, `a,b,c`),
büyük/küçük harfe duyarsız `JAN..DEC` / `SUN..SAT` takma adları ve hem DOM
hem de DOW açıkça kısıtlandığında vixie-cron OR semantiği (Paul Vixie'nin
1987'deki yeniden yazımından bu yana varsayılan cron davranışı).

`next_after_unix`, bir eşleşmeden uzakken en kötü durum taramasını dakikadan
dakikaya taramadan aydan aya taramaya düşürmek için en kaba alan atlama
zamanlamasını kullanır. 8 yıllık arama üst sınırı, hiç tetiklenmeyecek
patolojik belirtimlere karşı koruma sağlar.

---

## `duration_parse` — insan tarafından okunabilir süre dizgeleri {#durationparse-human-readable-duration-strings}

```verum
mount core.time.duration_parse;

let d: Duration = duration_parse.parse(&Text.from("1h30m"))?;       // 1 sa + 30 dk
let t: Duration = duration_parse.parse(&Text.from("500ms"))?;       // 500 ms
let f: Duration = duration_parse.parse(&Text.from("1.5s"))?;        // 1.5 sn
let n: Duration = duration_parse.parse(&Text.from("-15m"))?;        // negatif aralık
let i: Duration = duration_parse.parse(&Text.from("PT1H30M"))?;     // ISO 8601
```

Tanınan iki dilbilgisi:

| Biçim | Örnek | Notlar |
|------|---------|-------|
| Kompakt Go tarzı | `1h30m`, `500ms`, `2h 30m` | boşluklar hoş görülür; kesirli değerler uygundur |
| ISO 8601 süresi | `PT1H30M`, `P1D`, `PT0.5S` | diller arası yapılandırma dosyaları |

### Desteklenen birimler {#supported-units}

| Birim | Son ek | Örnek |
|------|--------|---------|
| nanosaniye | `ns` | `100ns` |
| mikrosaniye | `us` / `µs` | `250us` |
| milisaniye | `ms` | `500ms` |
| saniye | `s` | `30s` |
| dakika | `m` | `5m` |
| saat | `h` | `2h` |
| gün | `d` | `7d` |
| hafta | `w` | `1w` |

Yapılandırma dosyalarında (`timeout = "30s"`), CLI bayraklarında
(`--interval 5m`) ve zamanlayıcı API'lerinde kullanılır. `MAX_DURATION_INPUT_BYTES`
(`256`) sınırından uzun girdiler ayrıştırılmadan önce reddedilir. `DurationParseError`
(`Empty | Malformed(Text) | UnknownUnit(Text) | Overflow | InputTooLong { public limit_bytes: Int }`),
`Display`, `Debug`, `PartialEq` ve `Eq` uygular; yazım hataları sessizce
varsayılana dönmek yerine `DurationParseError.UnknownUnit` olarak ortaya çıkar.

## `julian` — Jülyen Günü ↔ Unix / Miladi {#julian-julian-day-unix-gregorian}

```verum
mount core.time.julian;
```

Jülyen Günü (JD), MÖ 4713-01-01 öğlen UTC'den (proleptik Jülyen takvimi)
bu yana geçen kesintisiz gün sayısıdır. SQLite'ın
`julianday(...)` / `strftime('%J', ...)` işlevleri zaman damgalarını bu
biçimde saklar; astronomi ve gök günlüğü (ephemeris) hesaplamaları da
bunu kullanır.

### Dönem sabitleri {#epoch-constants}

| Sabit | Değer | Referans |
|----------|-------|-----------|
| `JD_UNIX_EPOCH` | 2440587.5 | 1970-01-01 00:00 UTC |
| `JD_J2000` | 2451545.0 | 2000-01-01 12:00 UTC |
| `JD_MJD_EPOCH` | 2400000.5 | Değiştirilmiş Jülyen Günü tabanı (1858-11-17) |
| `SECS_PER_DAY` / `MILLIS_PER_DAY` | `86_400` / `86_400_000` | Tam sayı gün ölçekleri (`Float64` için `SECS_PER_DAY_F`, `MILLIS_PER_DAY_F`) |

### Dönüşüm yüzeyi {#conversion-surface}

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

Algoritmalar Richards'a (*Mapping Time*, 1998) aittir. Gün sayısı yolu
tam sayı aritmetiğidir; yalnızca gün içi kesirli zaman `Float64` kullanır —
Float64'ün 53 bitlik mantisi, 1970 civarında ±80 milyon yıl boyunca
milisaniye çözünürlüğünü kayıpsız taşır.

---

## Bilinen sınırlamalar {#open-defects}

`Duration` işaretlidir: `Duration.nanos(-1).as_nanos()` ve
`Duration.from_nanos(-1).as_nanos()` işlevlerinin ikisi de `-1` döndürür ve
`duration_parse.parse(&Text.from("-15m"))` negatif bir aralığı kabul eder.
`duration_since`, sonucu sarmak yerine `Int64` nanosaniye aralığının ötesinde
`Overflow` bildirir. Kalan sınırlamalar aşağıda listelenmiştir.

| Modül | Mevcut sınırlama | Notlar |
|---|---|---|
| `cron.vr` | vixie-cron uzantıları (`@hourly`/`W`/`L`/`#n`) için destek yoktur. | Yalnızca standart 5 alanlı POSIX crontab ifadeleri ayrıştırılır. |

## Ayrıca bakınız {#see-also}

- **[async → zamanlayıcılar](/tr/docs/stdlib/async#timers)** — `sleep`, `timeout`, `Interval`.
- **[intrinsics](/tr/docs/stdlib/intrinsics)** — `monotonic_nanos`, `rdtsc`, `rdtscp`.
- **[sys](/tr/docs/stdlib/sys)** — platform `clock_gettime` / libSystem eşdeğerleri.
- **[`stdlib/database`](/tr/docs/stdlib/database)** — yerel SQLite, `julianday(...)` / `date(...)` zaman damgaları için `julian` kullanır.
