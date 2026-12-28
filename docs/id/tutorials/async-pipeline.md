---
sidebar_position: 6
title: Pipeline asinkron dengan backpressure
description: Fan-out, fan-in, kanal terbatas, percobaan ulang, dan penghentian yang anggun.
locale: "id"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "f332711468906ce7"
slug: "/id/docs/tutorials/async-pipeline"
---

# Pipeline asinkron dengan backpressure {#an-async-pipeline-with-backpressure}

**Waktu: 55 menit. Prasyarat: [Buku resep kanal](/id/docs/cookbook/channels),
[Buku resep nursery](/id/docs/cookbook/nursery), [Buku resep ketahanan](/id/docs/cookbook/resilience).**

Kita akan membangun `ingest` — sebuah *pipeline* ETL *streaming* yang khas:

```mermaid
flowchart LR
    stdin([stdin])
    Parser[Parser]
    Validator[Validator]
    Writer[Writer]
    output([output])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "backpressure" .-> Parser
```

Setiap tahap adalah sebuah tugas. Kanal terbatas (*bounded channels*)
menghubungkannya. Laju konsumen membatasi produsen; kegagalan penulisan
sementara memicu percobaan ulang dengan penundaan eksponensial
(*exponential backoff*); `Ctrl+C` menguras *pipeline* secara anggun.

## 1. Domain {#1-the-domain}

`src/types.vr`:

```verum
mount core.time.Instant;

public type RawRecord is {
    public line_no: Int,
    public text: Text,
};

public type ParsedRecord is {
    public line_no: Int,
    public timestamp: Instant,
    public severity: Severity,
    public message: Text,
};

public type Severity is Debug | Info | Warn | Error;

public type ValidRecord is ParsedRecord { self.message.len() > 0 };
```

Penyempurnaan (*refinement*) pada `ValidRecord` menjadikan kontrak validator
benar-benar penopang beban — `ValidRecord` yang tiba di *writer* dijamin
tidak kosong.

## 2. Tahap 1: Reader {#2-stage-1-reader}

`src/reader.vr`:

```verum
mount core.async.channel.Sender;
mount core.base.result.Error;
mount core.context.standard.Logger;
mount core.io.buffer.BufReader;
mount core.io.stdio.stdin;
mount core.sync.atomic.{AtomicBool, MemoryOrdering};
mount self.types.RawRecord;

public async fn read_from_stdin(
    worker_txs: List<Sender<RawRecord>>,
    stopping: Shared<AtomicBool>,
) -> Result<Int, Error> using [Logger] {
    let input = stdin();
    let mut reader = BufReader.new(input.lock());
    let mut line_no = 0;

    while !stopping.load(MemoryOrdering.Acquire) {
        // `BufReader.next_line_async` mengembalikan `IoResult<Maybe<Text>>`
        // (`Maybe.None` pada EOF).
        match reader.next_line_async().await.map_err(|e| Error.new(f"{e}"))? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                let target = line_no % worker_txs.len();
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end(),
                };
                // `send_async` menangguhkan eksekusi saat kanal penuh — backpressure.
                if worker_txs[target].send_async(rec).await.is_err() {
                    break;                                // pipeline ditutup
                }
            }
        }
    }
    // Menjatuhkan `worker_txs` menutup setiap kanal worker dan merambatkan EOF.
    Logger.info(f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`send_async` menangguhkan tugas ketika kanal terbatas penuh — itulah
*backpressure*. *Fan-out* *round-robin* ke satu kanal per *worker* parser
menjaga kepemilikan konsumen tunggal pada setiap `Receiver<RawRecord>`.

## 3. Tahap 2: Parser (N worker) {#3-stage-2-parser-n-workers}

`src/parser.vr`:

```verum
mount core.async.channel.{Receiver, Sender};
mount core.base.result.Error;
mount core.context.standard.Logger;
mount core.text.Text;
mount core.time.Instant;
mount self.types.{ParsedRecord, RawRecord, Severity};

public async fn parse_loop(
    rx: Receiver<RawRecord>,
    tx: Sender<ParsedRecord>,
) -> Result<Int, Error> using [Logger] {
    let mut processed = 0;

    while let Maybe.Some(raw) = rx.recv_fut().await {
        match parse_one(&raw) {
            Result.Ok(parsed) => {
                if tx.send_async(parsed).await.is_err() { break; }
                processed += 1;
            }
            Result.Err(e) => {
                Logger.warn(f"parse error at line {raw.line_no}: {e}");
            }
        }
    }
    Logger.info(f"parser worker finished: {processed}");
    Result.Ok(processed)
}

fn parse_one(raw: &RawRecord) -> Result<ParsedRecord, Error> {
    // Format: "TIMESTAMP SEVERITY MESSAGE..."
    // `Text.splitn` langsung mengembalikan `List<Text>`.
    let parts: List<Text> = raw.text.splitn(3, &" ");
    if parts.len() < 3 {
        return Result.Err(Error.new("not enough fields"));
    }
    let timestamp = parse_timestamp(&parts[0])?;
    let severity = match parts[1].as_str() {
        "DEBUG" => Severity.Debug,
        "INFO"  => Severity.Info,
        "WARN"  => Severity.Warn,
        "ERROR" => Severity.Error,
        s       => return Result.Err(Error.new(f"bad severity: {s}")),
    };
    Result.Ok(ParsedRecord {
        line_no: raw.line_no,
        timestamp,
        severity,
        message: parts[2].clone(),
    })
}

fn parse_timestamp(_s: &Text) -> Result<Instant, Error> {
    // Stub — parser produksi akan mendekode stempel waktu ISO 8601.
    Result.Ok(Instant.now())
}
```

## 4. Tahap 3: Validator {#4-stage-3-validator}

`src/validator.vr`:

```verum
mount core.async.channel.{Receiver, Sender};
mount core.base.result.Error;
mount core.context.standard.Logger;
mount self.types.{ParsedRecord, ValidRecord};

public async fn validate_loop(
    rx: Receiver<ParsedRecord>,
    tx: Sender<ValidRecord>,
) -> Result<Int, Error> using [Logger] {
    let mut valid = 0;
    let mut invalid = 0;

    while let Maybe.Some(rec) = rx.recv_fut().await {
        if rec.message.is_empty() {
            invalid += 1;
            Logger.debug(f"dropping empty message line {rec.line_no}");
            continue;
        }
        // Promosikan ParsedRecord -> ValidRecord (penyempurnaan diperiksa).
        let vr: ValidRecord = rec;
        if tx.send_async(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Tahap 4: Writer dengan percobaan ulang {#5-stage-4-writer-with-retry}

`src/writer.vr`:

```verum
mount core.async.channel.Receiver;
mount core.async.spawn_config.RetryConfig;
mount core.async.spawn_with.execute_with_retry_config;
mount core.base.result.Error;
mount core.context.standard.Logger;
mount core.io.buffer.BufWriter;
mount core.io.file.OpenOptions;
mount core.io.path.Path;
mount core.io.protocols.Write;
mount self.types.{Severity, ValidRecord};

public async fn write_loop(
    rx: Receiver<ValidRecord>,
    path: &Path,
) -> Result<Int, Error> using [Logger] {
    // Pembangun `OpenOptions` mengambil `&mut self`, jadi panggil pada variabel terikat.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = opts.open(path.as_str()).map_err(|e| Error.new(f"{e}"))?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv_fut().await {
        let line = format_record(&rec);

        // Coba ulang dengan backoff eksponensial saat kegagalan penulisan sementara.
        // `execute_with_retry_config` bersifat sinkron dan menerima
        // `fn() -> Result<T, Text>` ditambah `RetryConfig`.
        let result = execute_with_retry_config(
            || writer.write_all(line.as_bytes()).map_err(|e| f"{e}"),
            RetryConfig.new(3, 50, 500, 2),
        );

        match result {
            Result.Ok(_)  => { written += 1; }
            Result.Err(e) => {
                Logger.error(f"write failed after retries: {e}");
                break;          // rambatkan kegagalan ke nursery
            }
        }
    }

    writer.flush().map_err(|e| Error.new(f"{e}"))?;
    Logger.info(f"writer finished: {written} records");
    Result.Ok(written)
}

fn format_record(rec: &ValidRecord) -> Text {
    let sev = match rec.severity {
        Severity.Debug => "DEBUG",
        Severity.Info  => "INFO",
        Severity.Warn  => "WARN",
        Severity.Error => "ERROR",
    };
    f"{rec.line_no:>6} {sev:>5} {rec.message}\n"
}
```

Saat menulis langsung ke `AsyncFile` (tanpa `BufWriter`), buka berkas
dengan `AsyncFile.open_with_options(path.as_str(), &opts).await?` lalu panggil
`file.write_all(...).await?` dan `file.flush().await?` (atau fungsi bebas
`core.async.io_protocols.flush_async` untuk tipe `AsyncWrite` generik).

## 6. Orkestrasi — nursery {#6-orchestration-the-nursery}

`src/main.vr`:

```verum
mount core.async.channel.{Receiver, Sender, bounded};
mount core.async.executor.RuntimeBuilder;
mount core.base.env;
mount core.base.result.Error;
mount core.context.standard.{ContextLogLevel, ContextLogRecord, Logger};
mount core.io.path.Path;
mount core.signal.ctrl_c;
mount core.sync.atomic.{AtomicBool, MemoryOrdering};
mount self.parser.parse_loop;
mount self.reader.read_from_stdin;
mount self.types.{ParsedRecord, RawRecord, ValidRecord};
mount self.validator.validate_loop;
mount self.writer.write_loop;

const PARSER_WORKERS: Int = 4;
const CHANNEL_CAPACITY: Int = 1024;

public type StdoutLogger is {
    min_level: ContextLogLevel,
};

implement StdoutLogger {
    public fn new(min_level: ContextLogLevel) -> StdoutLogger {
        StdoutLogger { min_level }
    }

    public fn log(&self, level: ContextLogLevel, message: Text) {
        if self.is_enabled(level) {
            print(f"[{level.name()}] {message}");
        }
    }
    public fn log_record(&self, record: ContextLogRecord) { self.log(record.level, record.message); }
    public fn is_enabled(&self, level: ContextLogLevel) -> Bool { level.is_enabled(self.min_level) }
    public fn trace(&self, message: Text) { self.log(ContextLogLevel.Trace, message); }
    public fn debug(&self, message: Text) { self.log(ContextLogLevel.Debug, message); }
    public fn info(&self, message: Text)  { self.log(ContextLogLevel.Info, message); }
    public fn warn(&self, message: Text)  { self.log(ContextLogLevel.Warn, message); }
    public fn error(&self, message: Text) { self.log(ContextLogLevel.Error, message); }
    public fn fatal(&self, message: Text) { self.log(ContextLogLevel.Fatal, message); }
}

async fn run_pipeline(output_path: &Path) -> Result<(), Error> using [Logger] {
    // Hubungkan tahap-tahapnya.
    let mut worker_txs: List<Sender<RawRecord>> = List.with_capacity(PARSER_WORKERS);
    let mut worker_rxs: List<Receiver<RawRecord>> = List.with_capacity(PARSER_WORKERS);
    for _ in 0..PARSER_WORKERS {
        let (tx, rx) = bounded<RawRecord>(CHANNEL_CAPACITY);
        worker_txs.push(tx);
        worker_rxs.push(rx);
    }
    let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(CHANNEL_CAPACITY);
    let (valid_tx, valid_rx) = bounded<ValidRecord>(CHANNEL_CAPACITY);

    let stopping = Shared.new(AtomicBool.new(false));
    let reader_stop = stopping.clone();
    let signal_stop = stopping.clone();

    nursery(on_error: cancel_all) {
        // Tahap 1: reader (tunggal)
        spawn read_from_stdin(worker_txs, reader_stop);

        // Tahap 2: parser workers (N)
        for rx in worker_rxs {
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // hanya klon worker yang tersisa; EOF merambat

        // Tahap 3: validator (tunggal)
        spawn validate_loop(parsed_rx, valid_tx);

        // Tahap 4: writer (tunggal)
        spawn write_loop(valid_rx, output_path);

        // Penangan sinyal: Ctrl+C menyetel flag henti agar reader menguras dengan bersih.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining pipeline…");
            signal_stop.store(true, MemoryOrdering.Release);
        };

        // Nursery menunggu setiap tugas anak.
    } recover |e| {
        Logger.error(f"pipeline error: {e:?}");
        return Result.Err(Error.new("pipeline failed"));
    }

    Result.Ok(())
}

fn main() {
    let args = env.args();
    let out_path = match args.get(1) {
        Maybe.Some(s) => Path.from_str(&s),
        Maybe.None    => Path.from_str(&"ingest.log"),
    };

    let rt = RuntimeBuilder.new()
        .enable_work_stealing()
        .enable_io()
        .enable_time()
        .build();

    rt.block_on(async {
        provide Logger = StdoutLogger.new(ContextLogLevel.Info) in {
            run_pipeline(&out_path).await.expect("pipeline");
        }
    });
}
```

## 7. Yang terjadi pada setiap momen penting {#7-what-happens-at-each-interesting-moment}

### Produsen lebih cepat daripada konsumen {#producer-faster-than-consumer}

Reader mengirim 10 K/dtk; parser mampu menangani 4 K/dtk; writer 2 K/dtk.

- Kanal writer (kapasitas 1024) terisi penuh.
- Validator menangguhkan eksekusi pada `tx.send_async` — *backpressure*.
- Kanal keluaran parser terisi penuh.
- Para parser menangguhkan eksekusi pada `tx.send_async` masing-masing.
- Kanal worker mentah terisi penuh.
- Reader menangguhkan eksekusi pada `worker_txs[target].send_async`.
- Laju masukan melambat sendiri menyesuaikan laju writer.

Tidak ada memori yang membengkak; tidak ada pesan yang terbuang.

### Salah satu worker parser mengalami panic {#a-parser-worker-panics}

- Future milik tugas yang mengalami panic mengembalikan `Result.Err(JoinError.Panicked)`.
- Opsi `on_error: cancel_all` milik nursery membatalkan semua tugas saudara.
- Setiap tahap mengamati kanal yang tertutup dan keluar secara bersih.
- Blok `recover` milik nursery berjalan; kita mengembalikan galat dari `run_pipeline`.

### Ctrl+C {#ctrl-c}

:::caution{title="Cakupan pembatalan dan pembersihan"}

Pembacaan atomik bersama primitif mempertahankan nilai yang tersimpan pada kedua
backend. Penghentian penuh tetap bergantung pada propagasi pembatalan dan
pembersihan sumber daya; masa hidup *guard* native masih belum lengkap. Periksa
seluruh alur pada backend yang dipilih. Lihat
[Berbagi state lintas tugas](/id/docs/cookbook/shared-state).

:::

- `core.signal.ctrl_c().await` selesai pada `Signal.Int` (untuk himpunan
  sinyal khusus seperti `SIGINT` dan `SIGTERM`, panggil
  `core.signal.wait_for(&[Signal.Int, Signal.Term]).await`).
- Tugas sinyal membalik `stopping.store(true, MemoryOrdering.Release)`.
- Reader mengamati `stopping.load(MemoryOrdering.Acquire)`, keluar dari
  perulangan pembacaannya, dan menjatuhkan `worker_txs`.
- Penjatuhan pengirim merambatkan EOF melalui parser, validator, dan
  writer secara berurutan, sehingga setiap rekaman dalam buffer di-flush
  sebelum `run_pipeline` kembali.

Untuk pembatalan langsung multi-tahap tanpa menunggu pembacaan saat ini selesai,
gabungkan `CancellationToken` atau kanal broadcast dengan `select { ... }`
di setiap tahap.

## 8. Pengujian {#8-tests}

`verum test` menemukan fungsi `@test` dan `@property` tingkat atas di dalam
berkas di bawah `tests/`. Letakkan pengujian pipeline di `tests/pipeline_test.vr`:

```verum
mount core.async.channel.bounded;
mount core.async.timer.sleep;
mount core.context.standard.{Clock, ContextLogLevel, ContextLogRecord, Logger};
mount core.time.{Duration, Instant, SystemTime, Time};
mount cog.parser.parse_loop;
mount cog.types.{ParsedRecord, RawRecord, ValidRecord};
mount cog.validator.validate_loop;

type SilentLogger is {};

implement SilentLogger {
    public fn log(&self, level: ContextLogLevel, message: Text) {}
    public fn log_record(&self, record: ContextLogRecord) {}
    public fn is_enabled(&self, level: ContextLogLevel) -> Bool { false }
    public fn trace(&self, message: Text) {}
    public fn debug(&self, message: Text) {}
    public fn info(&self, message: Text) {}
    public fn warn(&self, message: Text) {}
    public fn error(&self, message: Text) {}
    public fn fatal(&self, message: Text) {}
}

type TestWallClock is {};

implement TestWallClock {
    public fn now(&self) -> Instant { Instant.now() }
    public fn system_time(&self) -> SystemTime { SystemTime.now() }
    public fn sleep(&self, duration: Duration) { Time.sleep(duration); }
}

@test
async fn pipeline_preserves_count() {
    provide Logger = SilentLogger {} {
        let mut input: List<Text> = List.with_capacity(100);
        for i in 0..100 {
            input.push(f"2026-04-15T00:00:{i:02} INFO Message {i}");
        }

        let (raw_tx, raw_rx) = bounded<RawRecord>(16);
        let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(16);
        let (valid_tx, valid_rx) = bounded<ValidRecord>(16);

        nursery {
            spawn async move {
                for (i, line) in input.iter().enumerate() {
                    raw_tx.send_async(RawRecord { line_no: i + 1, text: line.clone() })
                        .await.unwrap();
                }
            };
            spawn parse_loop(raw_rx, parsed_tx);
            spawn validate_loop(parsed_rx, valid_tx);

            let mut count = 0;
            while let Maybe.Some(_r) = valid_rx.recv_fut().await { count += 1; }
            assert_eq(count, 100);
        }
    }
}

@test
async fn backpressure_throttles_sender() {
    provide Clock = TestWallClock {} {
        // Konsumen lambat: tidur setelah setiap penerimaan.
        let (tx, rx) = bounded<Int>(4);

        let sender_start = Clock.now();
        spawn async move {
            for i in 0..10 {
                tx.send_async(i).await.unwrap();
            }
        };

        for _ in 0..10 {
            let _ = rx.recv_fut().await.unwrap();
            sleep(Duration.millis(50)).await;
        }

        let elapsed = Clock.now().saturating_duration_since(sender_start);
        assert(elapsed.as_millis() >= 450);      // 9 tidur × 50 ms
    }
}
```

## 9. Menjalankan {#9-run}

```bash
$ verum test
   test pipeline_test::pipeline_preserves_count      ... ok
   test pipeline_test::backpressure_throttles_sender ... ok
   all 2 tests passed

$ verum build --release
$ cat logs.txt | ./target/release/ingest output.log
[INFO] parser worker finished: 2500
[INFO] parser worker finished: 2503
[INFO] parser worker finished: 2497
[INFO] parser worker finished: 2500
[INFO] reader finished: 10000 lines
[INFO] validator finished: 9998 valid, 2 dropped
[INFO] writer finished: 9998 records
```

## Apa yang telah Anda pelajari {#what-you-learned}

- **Kanal sebagai perekat pipeline.** Setiap tahap adalah tugas; kanal terbatas
  menyediakan *backpressure* otomatis melalui `send_async` dan `recv_fut`.
- **Nursery untuk manajemen masa hidup.** Setiap tugas yang diluncurkan selesai
  atau dibatalkan bersama pipeline.
- **Percobaan ulang dengan backoff eksponensial** melalui
  `execute_with_retry_config` dan `RetryConfig` di sekitar tahap yang
  menyentuh I/O.
- **Penghentian yang anggun** melalui `core.signal.ctrl_c` dan flag henti
  `AtomicBool` — menguras item dalam buffer sebelum keluar.
- **Tipe penyempurnaan di batas tahap.** `ValidRecord` menyandikan
  "validator telah menyelesaikan tugasnya" ke dalam tipe.

## Langkah berikutnya {#next}

- **Pipeline terdistribusi**: ganti kanal dengan protokol jaringan
  (`core.net.tcp`) dan serialisasikan rekaman dengan rapi.
- **Pemrosesan tepat sekali (*exactly-once*)**: tambahkan jurnal di disk +
  *writer* yang idempoten.
- **Metrik**: tambahkan konteks `Metrics`; setiap tahap mencatat *throughput*,
  kelambatan (*lag*), dan jumlah galat.

## Lihat juga {#see-also}

- **[async → channels](/id/docs/stdlib/async#channels)**
- **[Buku resep kanal](/id/docs/cookbook/channels)** — MPSC / broadcast / oneshot.
- **[Buku resep ketahanan](/id/docs/cookbook/resilience)** — percobaan ulang, pemutus sirkuit.
- **[runtime → supervisi](/id/docs/stdlib/runtime#supervision-runtime-supervisor)** —
  untuk pipeline yang berjalan lama.
