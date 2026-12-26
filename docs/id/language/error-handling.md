---
sidebar_position: 16
title: Penanganan Kesalahan
description: "Dokumentasi Verum: Penanganan Kesalahan."
locale: "id"
canonicalId: "language/error-handling"
canonicalSha256: "319eef3518946566"
slug: "/id/docs/language/error-handling"
---

# Penanganan Kesalahan {#error-handling}

Verum memiliki pertahanan lima tingkat terhadap kesalahan:

1. **Cegah dengan tipe** — tipe penyempurnaan membuat seluruh kelas kesalahan tidak dapat direpresentasikan.
2. **Verifikasi statis** — SMT membuktikan kewajiban sebelum waktu eksekusi.
3. **Penanganan eksplisit** — `Result<T, E>` dan `Maybe<T>` adalah nilai biasa.
4. **Toleransi kesalahan** — supervisi, mulai ulang, dan pemutus sirkuit (*circuit breaker*).
5. **Pembatasan panic** — `panic` sebagai upaya terakhir, terisolasi.

## `Result<T, E>` {#result}

Tipe kesalahan kanonik:

```verum
type Result<T, E> is
    | Ok(T)
    | Err(E);
```

### Menyebarkan dengan `?` {#propagating-with}

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;    // jika Err, kembali lebih awal
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

`?` membuka bungkusan `Result.Ok` atau `Maybe.Some`. Di luar blok `try` pada
callable yang sama, kegagalan akan mengembalikan eksekusi lebih awal dari fungsi atau
closure terdekat yang melingkupinya. Tipe kembaliannya memilih konversi `FromResidual`.
Field rekaman, argumen fungsi, atau variabel lokal beranotasi tipe dapat
memberikan tipe yang diharapkan untuk sebuah ekspresi; hal tersebut tidak mengubah batas
pengembalian itu.

Batasan callback seperti `F: fn(Int) -> Result<Int, E>` menyediakan tipe
kesalahan `E` milik closure dari pemanggilan yang dipilih. Callback bersarang
menyebarkan `?` melalui tipe hasilnya sendiri.

Fungsi generik bernama juga dapat menyediakan operasi pemulihan. Diberikan
`value: Result<T, ParseError>`, meneruskan `recover<X>(ParseError) -> Result<X, FrameError>`
ke `value.or_else(recover)` akan memilih `X = T` dan menghasilkan `Result<T, FrameError>`.
Setiap parameter tipe dari fungsi bernama tersebut harus ditentukan oleh pemanggilannya.

Ketika operan dan tipe kembalian menggunakan tipe kesalahan yang berbeda,
`Result<_, F>` disebarkan ke `Result<_, E>` melalui `E.from(error)`
dengan batasan `E: From<F>`. Menyebarkan `Maybe.None` ke dalam `Result`
memerlukan `E: Default` dan mengembalikan `Result.Err(E.default())`. Sebaliknya,
menyebarkan `Result.Err` ke dalam `Maybe` mengembalikan `Maybe.None` dan membuang
kesalahan tersebut. Gunakan `ok_or` atau `ok_or_else` sebelum `?` ketika nilai yang tidak ada
membutuhkan kesalahan tertentu.

Lihat [tabel konversi pustaka standar](/id/docs/stdlib/base#controlflow-and-try)
untuk kontrak `Try` dan `FromResidual`.

### Mengumpulkan dan mempartisi hasil {#collecting-and-partitioning-results}

`collect_results` mengembalikan nilai-nilai yang berhasil secara berurutan dan berhenti segera
setelah menemukan kesalahan. `partition_results` mengonsumsi seluruh masukan dan mempertahankan
urutan asli di dalam masing-masing dari kedua daftar keluarannya.

```verum
mount core.base.iterator.IntoIterator;
mount core.base.result.{Result, collect_results, partition_results};
mount core.collections.list.List;

fn main() {
    let batch: List<Result<Int, Text>> = [Result.Ok(1), Result.Err("late")];
    match collect_results(batch.into_iter()) {
        Result.Err(message) => assert(message == "late"),
        Result.Ok(_) => panic("expected an error"),
    }

    let items: List<Result<Int, Text>> = [Result.Ok(3), Result.Err("bad"), Result.Ok(5)];
    let (values, errors) = partition_results(items.into_iter());
    assert(values.len() == 2 && values[0] == 3 && values[1] == 5);
    assert(errors.len() == 1 && errors[0] == "bad");
}
```

Sumber malas (*lazy source*) kustom mengimplementasikan `core.base.iterator.ConsumingIterator`.
Deklarasikan `Item`-nya sebagai `Result<T, E>`. Setiap pemanggilan ke
`into_next(self) -> Maybe<(Self.Item, Self)>` mengonsumsi kursor saat ini.
Kembalikan `Maybe.Some((item, next_cursor))` untuk sebuah item dan `Maybe.None` di
akhir. Hal ini memungkinkan kolektor mempertahankan setiap item saat ia memajukan atau membuang
sisa kursor. Referensi yang dikembalikan harus memiliki referen yang masa hidupnya
melampaui kursor yang dikonsumsi. Metode opsional `remaining_lower_bound`
memberikan petunjuk kapasitas dan bawaannya adalah nol.

## `throws` {#throws}

Beberapa fungsi mendeklarasikan batas kesalahan bertipe:

```verum
fn parse_addr(s: Text) throws(ParseError | DnsError) -> Addr {
    let text_addr = validate_syntax(s)?;   // dapat melempar ParseError
    resolve(text_addr)?                    // dapat melempar DnsError
}
```

- `throws(E)` mendeklarasikan tipe kesalahan yang dimaksudkan untuk dilempar. `throw` di luar
  `try/recover` dengan deklarasi `throws` yang hilang atau tidak kompatibel saat ini
  menghasilkan peringatan. Anotasi ini tidak menetapkan bahwa setiap kegagalan
  telah ditangani.
- `throw ErrorValue` membangun dan menyebarkan kesalahan.
- Beberapa tipe kesalahan ditulis `throws(A | B | C)` — kompilator
  mensintesis tipe jumlahnya.

## `try` / `recover` / `finally` {#try-recover-finally}

Penanganan kesalahan terstruktur:

```verum
try {
    risky_op()
} recover {
    Error.NotFound     => default_value(),
    Error.Timeout      => retry_op()?,
} finally {
    cleanup();
}
```

- `try` — blok yang dapat melempar kesalahan.
- `recover` — pencocokan pola terhadap kesalahan.
- `finally` — selalu dijalankan (berhasil, gagal, atau kembali lebih awal).

Varian bergaya closure:

```verum
try { risky_op() } recover |e| {
    log_error(&e);
    default_value()
}
```

Setiap penangan pemulihan (*recovery handler*) memiliki pengikatan polanya sendiri. Pengikatan tersebut tersedia di
penjaga (*guard*) dan badan penangan itu, serta tidak tersedia di penangan saudara atau
setelah `recover`. Sebuah penjaga harus bertipe `Bool`, baik tipe ekspresi di sekitarnya
disimpulkan secara otomatis maupun dianotasi. Sebuah penangan dapat membayangi (*shadow*) pengikatan luar
tanpa menggantinya setelah penangan keluar.

Ketika sebuah eksepsi keluar dari suatu lingkup, pembersihan menghentikan pemilik yang masih aktif sebelum
penangan yang melingkupinya menerima eksepsi tersebut. Jika destruktor sinkron `Drop.drop`
memunculkan `throw` eksplisit selama keluar lingkup biasa — baik berupa nilai skalar
maupun rekaman yang dimiliki sekali, termasuk penghapusan `Heap<T>` dan penghapusan saudara tupel —
nilai yang dilempar tersebut dipertahankan melintasi `try ... recover` baik pada citra sumber
maupun format kabel VBC (bytecode Verum), berbeda dari paket `PanicInfo` waktu eksekusi yang dimunculkan
oleh `panic(...)`. Variabel lokal bernama yang dimiliki yang dipindahkan ke `throw` dan pengikatan yang dimiliki yang
ditangkap oleh `recover` masing-masing dibersihkan dengan rapi satu kali. Jika metode `Drop` memunculkan kesalahan saat
eksepsi sebelumnya sudah sedang mengalami *unwinding*, waktu eksekusi melaporkan kegagalan sekunder tersebut
ke galat standar (*standard error*), melanjutkan pembersihan, dan mengirimkan eksepsi asli ke `recover`.


### Callable bersarang dan pemulihan {#nested-callables-and-recovery}

Di dalam blok `try`, `?` mengarahkan kegagalan ke penangan pemulihan di
callable tersebut. Fungsi atau closure bersarang memiliki lingkup pemulihannya sendiri:
mendeklarasikan closure di dalam `try` luar tidak membuat `recover` luar
menangani `?` milik closure itu sendiri. Tanpa `try` lokal, closure yang mengembalikan
`Result` mengembalikan kesalahannya ke pemanggilnya, termasuk
ketika dipanggil setelah `try` di sekitarnya selesai.

Sebuah `try` di dalam closure menangani kegagalan secara lokal. Callable di sekitarnya
tetap mempertahankan penangannya sendiri untuk ekspresi berikutnya. Jika pemanggil
menerapkan `?` pada `Result` yang dikembalikan closure di dalam `try`-nya sendiri,
penyebaran terpisah tersebut menggunakan penangan pemulihan milik pemanggil.

## Mencegah kesalahan dengan tipe penyempurnaan {#preventing-errors-with-refinements}

Tipe penyempurnaan membuat seluruh kategori kesalahan menjadi tidak terjangkau:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Tidak ada kasus `Err(DivByZero)` karena `b` tidak dapat bernilai nol — memanggil
`divide` dengan `b` yang mungkin bernilai nol adalah kesalahan tipe.

## Supervisi {#supervision}

Untuk sistem konkuren yang berjalan lama, `SupervisorHandle` (yang
mengimplementasikan protokol `Supervisor` di `core.runtime.supervisor`)
mensupervisi dan memulai ulang tugas anak yang gagal sesuai dengan
`SupervisionStrategy`:

```verum
mount core.runtime.supervisor.{
    ChildSpec,
    SupervisorConfig,
    SupervisorError,
    SupervisorHandle,
};

async fn start_workers() -> Result<SupervisorHandle, SupervisorError> {
    let sup = SupervisorHandle.new(SupervisorConfig.one_for_one("workers"));
    sup.supervise(worker_loop, ChildSpec.permanent("worker")).await?;
    Result.Ok(sup)
}
```

`supervise` menerima pabrik *future* (`fn() -> F`) sehingga supervisor dapat
membangun *future* baru pada setiap mulai ulang, dipasangkan dengan `ChildSpec`
yang dikonfigurasi dengan `SupervisorRestartStrategy` (`Permanent`, `Transient`,
atau `Temporary`). Panggil `sup.shutdown().await` untuk menghentikan supervisor
dan semua tugas anak yang disupervisi secara bersih.

Strategi supervisi (`SupervisionStrategy`):
- `OneForOne` — mulai ulang hanya tugas anak yang gagal, biarkan tugas saudaranya tetap berjalan.
- `OneForAll` — mulai ulang tugas anak yang gagal dan seluruh tugas saudaranya.
- `RestForOne` — mulai ulang tugas anak yang gagal dan semua anak yang dimulai setelahnya.

## Pemutus sirkuit {#circuit-breakers}

Untuk dependensi hilir yang tidak stabil:

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold:   5,
    reset_timeout_ms:    30_000,
    half_open_max_calls: 1,
});

// Pemutus sirkuit tidak membungkus closure secara langsung — periksa kesiapan sebelum pemanggilan.
// Ia menjawab apakah pemanggilan diizinkan dan diberi tahu bagaimana hasil pemanggilan tersebut.
async fn call_remote() -> Result<Data, Error> {
    if !breaker.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match remote_api.fetch().await {
        Result.Ok(d)  => { breaker.record_success(); Result.Ok(d) }
        Result.Err(e) => { breaker.record_failure(); Result.Err(e) }
    }
}
```

`CircuitBreaker.with_defaults()` adalah hal yang sama dengan nilai-nilai di atas.
Setelah `failure_threshold` kegagalan berturut-turut, pemutus sirkuit terbuka;
`is_call_allowed` menjawab `false` hingga `reset_timeout_ms` berlalu,
lalu mengizinkan `half_open_max_calls` pengujian sebelum menutup kembali.

Memisahkan keputusan dan pelaporan dilakukan secara sengaja: pemutus sirkuit
tidak pernah memiliki *future* tersebut, sehingga cara kerjanya sama untuk pemanggilan asinkron,
pemanggilan pemblokiran, atau sekumpulan pemanggilan yang Anda hitung sendiri.

## Percobaan ulang {#retries}

Teruskan kebijakan melalui referensi yang dapat diubah (*mutable reference*) dan sediakan fungsi yang membuat satu *future* per percobaan. *Future* tersebut mengembalikan nilai atau kesalahan dari percobaan itu.

```verum
mount core.async.future.{ready, ReadyFuture};
mount core.base.result.Result;
mount core.runtime.recovery.{execute_with_retry, RecoveryRetryPolicy};

fn read_value() -> ReadyFuture<Result<Int, Text>> {
    ready(Result.Ok(73))
}

async fn read_with_retry(policy: &mut RecoveryRetryPolicy) -> Result<Int, Text> {
    execute_with_retry(policy, read_value).await
}
```

## `panic` dan `assert` {#panic-and-assert}

```verum
assert(x > 0);
assert_eq(left, right);
panic("invariant violated");
```

- `assert(cond)` memicu *panic* jika `cond` bernilai salah (atau dihapus dalam build
  rilis dengan `@cfg(release)` + bukti `@verify(static)`).
- `panic(msg)` melakukan *unwinding* pada tugas saat ini. Dalam konteks tersupervisi,
  supervisor memutuskan cara meresponsnya. Di luar supervisor, `panic`
  menghentikan proses secara paksa.

`unreachable()` dan `todo()` adalah *panic* dengan semantik konvensional.

## Jangan gunakan panic untuk alur kendali {#don-t-use-panic-for-control-flow}

Panic ditujukan untuk "hal ini seharusnya tidak pernah terjadi." Gunakan `Result` / `Maybe` untuk
"hal ini mungkin tidak berhasil."

## Kesalahan dan `Drop` {#errors-and-drop}

Perlakukan `Drop.drop` sebagai pembersihan yang tidak dapat gagal (*infallible*) dalam perancangan API. Meskipun
`throw` eksplisit yang dimunculkan selama *drop* sinkron biasa menyebar ke penangan
`recover` yang melingkupinya (dan kegagalan destruktor sekunder selama *unwinding* dilaporkan
ke galat standar sambil mempertahankan eksepsi asli sebagai yang utama), pembersihan yang
secara sah dapat gagal sebaiknya menyediakan metode `close()` yang dapat gagal dengan mengembalikan
`Result` sehingga pemanggil menangani kesalahan secara eksplisit.

## Contoh terapan — menyusun lima lapisan {#worked-example-composing-the-five-layers}

Klien yang tangguh untuk layanan jarak jauh yang tidak stabil menyentuh setiap lapisan
dalam urutan yang tepat:

```verum
type Error is
    | InvalidInput(Text)
    | Upstream { status: Int, body: Text }
    | CircuitOpen
    | Exhausted;

type NonEmpty<T> is List<T> { self.len() > 0 };

async fn push_all(events: NonEmpty<Event>) -> Result<(), Error>
    using [Http, Logger]
{
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 3, reset_timeout_ms: 10_000,
        half_open_max_calls: 1,
    });

    for ev in events.iter() {
        // Percobaan ulang adalah fungsi BEBAS yang menerima konfigurasi, bukan metode pada
        // objek `retry`: `execute_with_retry_config(f, config)` di
        // `core.async.spawn_with`. Fungsi ini kembali setelah `max_retries`, sehingga
        // KEHABISAN PERCOBAAN ADALAH `Err` — tidak ada predikat `retry.exhausted()`
        // untuk ditanyakan, dan percobaan ulang terjadi di dalamnya.
        if !breaker.is_call_allowed() {
            return Result.Err(Error.CircuitOpen);
        }
        let outcome = execute_with_retry_config(
            || post_event(ev),
            RetryConfig.default(),
        );
        if outcome.is_ok() { breaker.record_success(); }
        else               { breaker.record_failure(); }

        match outcome {
            Result.Ok(_)  => Logger.info(&f"sent {ev.id}"),
            Result.Err(_) => return Result.Err(Error.Exhausted),
        }
    }
    Result.Ok(())
}
```

Lapisan demi lapisan:

1. **Cegah** — `events: NonEmpty<Event>` menghilangkan kasus tepi
   kumpulan kosong pada batas pemanggilan.
2. **Verifikasi** — anggaran percobaan ulang dibawa dalam `RetryConfig` sehingga
   kompilator mengetahui cabang tersebut hanya dapat dicapai setelah anggaran percobaan ulang
   habis terpakai.
3. **Tangani** — `Result` dialirkan terus-menerus, tanpa jalan pintas `?` yang
   akan menyembunyikan sinyal sirkuit terbuka (*circuit-open*).
4. **Toleransi** — `CircuitBreaker` dan `RetryConfig` saling berkomposisi; sebuah
   supervisor di atas fungsi ini akan memulainya ulang saat terjadi *panic*.
5. **Batasi** — tidak ada `panic` di mana pun; pemanggil selalu melihat tipe
   `Error`.

Lihat **[Cookbook → ketahanan](/id/docs/cookbook/resilience)** untuk
penyusunan pohon supervisi di sekitar fungsi ini.

## Lihat juga {#see-also}

- **[Fungsi](/id/docs/language/functions)** — `throws`, `ensures`,
  `requires`.
- **[Pustaka Standar → base](/id/docs/stdlib/base)** — `Result`, `Maybe`, tipe
  kesalahan.
- **[Verifikasi → kontrak](/id/docs/verification/contracts)** — bagaimana
  kontrak mengubah kesalahan menjadi kewajiban waktu kompilasi.
- **[Cookbook → ketahanan](/id/docs/cookbook/resilience)** — percobaan ulang +
  pemutus sirkuit + supervisi dalam satu alur lengkap.
- **[Asinkron & konkurensi](/id/docs/language/async-concurrency)** —
  bagaimana konkurensi terstruktur dan pembatalan berinteraksi dengan alur kesalahan.
