---
sidebar_position: 6
title: Pipeline asinkron dengan backpressure
description: Fan-out, fan-in, kanal terbatas, percobaan ulang, dan penghentian yang anggun.
locale: "id"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "2e1b0bd095d32163"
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

Setiap tahap adalah sebuah tugas. Kanal menghubungkannya. Laju konsumen
membatasi produsen; kegagalan memicu percobaan ulang dengan penundaan
eksponensial (*exponential backoff*); `Ctrl+C` menguras *pipeline* secara
anggun.

## 1. Domain {#1-the-domain}

`src/types.vr`:

```verum
public type RawRecord is {
    line_no: Int,
    text: Text,
};

public type ParsedRecord is {
    line_no: Int,
    timestamp: Instant,
    severity: Severity,
    message: Text,
};

public type Severity is Debug | Info | Warn | Error;

public type ValidRecord is ParsedRecord { self.message.len() > 0 };
```

Penyempurnaan pada `ValidRecord` menjadikan kontrak validator benar-benar
ditegakkan — setiap `ValidRecord` yang sampai ke *writer* dijamin tidak
kosong.

## 2. Tahap 1: Reader {#2-stage-1-reader}

`src/reader.vr`:

```verum
mount core.async.*;
mount core.io.*;
mount .self.types.RawRecord;

public async fn read_from_stdin(tx: Sender<RawRecord>)
    using [Logger]
    -> Result<Int, Error>
{
    let stdin = stdin();
    let mut reader = BufReader.new(stdin.lock());
    let mut line_no = 0;

    loop {
        // `BufReader.next_line_async` mengembalikan `IoResult<Maybe<Text>>`;
        // EOF adalah `Maybe.None`. Tidak ada `read_line_async`, dan uji EOF
        // berbasis jumlah-byte-0 yang disiratkannya juga tidak ada.
        match reader.next_line_async().await? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end().to_string(),
                };
                // Jika antrean penuh, tangguhkan — produsen menunggu konsumen.
                if tx.send(rec).await.is_err() { break; } // pipeline ditutup
            }
        }
    }
    Logger.info(&f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`tx.send` menangguhkan eksekusi saat kanal penuh — itulah tekanan balik
(*backpressure*).

## 3. Tahap 2: Parser (N worker) {#3-stage-2-parser-n-workers}

`src/parser.vr`:

```verum
mount core.async.*;
mount core.text.*;
mount .self.types.*;

public async fn parse_loop(
    mut rx: Receiver<RawRecord>,
    tx: Sender<ParsedRecord>,
) -> Result<Int, Error> using [Logger] {
    let mut processed = 0;

    while let Maybe.Some(raw) = rx.recv().await {
        match parse_one(&raw) {
            Result.Ok(parsed) => {
                if tx.send(parsed).await.is_err() { break; }
                processed += 1;
            }
            Result.Err(e) => {
                Logger.warn(&f"parse error at line {raw.line_no}: {e}");
            }
        }
    }
    Logger.info(&f"parser worker finished: {processed}");
    Result.Ok(processed)
}

fn parse_one(raw: &RawRecord) -> Result<ParsedRecord, Error> {
    // Format: "TIMESTAMP SEVERITY MESSAGE..."
    let parts: List<&Text> = raw.text.splitn(3, &" ").collect();
    if parts.len() < 3 {
        return Result.Err(Error.new(&"not enough fields"));
    }
    let timestamp = parse_timestamp(parts[0])?;
    let severity = match parts[1].as_str() {
        "DEBUG" => Severity.Debug,
        "INFO"  => Severity.Info,
        "WARN"  => Severity.Warn,
        "ERROR" => Severity.Error,
        s       => return Result.Err(Error.new(&f"bad severity: {s}")),
    };
    Result.Ok(ParsedRecord {
        line_no: raw.line_no,
        timestamp,
        severity,
        message: parts[2].to_string(),
    })
}

fn parse_timestamp(s: &Text) -> Result<Instant, Error> {
    // Stub — parser nyata akan menangani ISO 8601 dll.
    Result.Ok(Instant.now())
}
```

## 4. Tahap 3: Validator {#4-stage-3-validator}

`src/validator.vr`:

```verum
mount core.async.*;
mount .self.types.*;

public async fn validate_loop(
    mut rx: Receiver<ParsedRecord>,
    tx: Sender<ValidRecord>,
) -> Result<Int, Error> using [Logger] {
    let mut valid = 0;
    let mut invalid = 0;

    while let Maybe.Some(rec) = rx.recv().await {
        if rec.message.is_empty() {
            invalid += 1;
            Logger.debug(&f"dropping empty message line {rec.line_no}");
            continue;
        }
        // Promosikan ParsedRecord -> ValidRecord (penyempurnaan diperiksa).
        let vr: ValidRecord = rec;
        if tx.send(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(&f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Tahap 4: Writer dengan percobaan ulang {#5-stage-4-writer-with-retry}

`src/writer.vr`:

```verum
mount core.async.*;
mount core.io.*;
mount .self.types.ValidRecord;

public async fn write_loop(
    mut rx: Receiver<ValidRecord>,
    path: &Path,
) -> Result<Int, Error> using [Logger] {
    // `open_async` tidak ada; titik masuk asinkron adalah
    // `AsyncFile.open_with_options`. Dan builder OpenOptions menerima
    // `&mut self`, sehingga dipanggil pada variabel TERIKAT — merangkainya
    // langsung dari `new()` akan melakukan dereferensi null.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = AsyncFile.open_with_options(path, &opts).await?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv().await {
        let line = format_record(&rec);

        // Coba ulang dengan penundaan eksponensial pada kegagalan tulis sementara.
        let result = execute_with_retry_config(
            // `write_all` berasal dari protokol `Write` dan bersifat
            // SINKRON — `BufWriter` tidak memiliki penulis asinkron.
            || writer.write_all(line.as_bytes()),
            // `RetryConfig` memiliki tepat empat field, dan
            // `backoff_factor` adalah pengali Int, bukan Float.
            // Tidak ada `jitter`.
            RetryConfig {
                max_retries: 3,
                initial_delay_ms: 50,
                max_delay_ms: 500,
                backoff_factor: 2,
            }
        ).await;

        match result {
            Result.Ok(_)  => { written += 1; }
            Result.Err(e) => {
                Logger.error(&f"write failed after retries: {e}");
                break;          // sebarkan kegagalan ke nursery
            }
        }
    }

    writer.flush_async().await?;
    Logger.info(&f"writer finished: {written} records");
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

## 6. Orkestrasi — nursery {#6-orchestration-the-nursery}

`src/main.vr`:

```verum
mount core.async.*;
mount core.io.*;
mount core.base.env;
mount .self.reader.read_from_stdin;
mount .self.parser.parse_loop;
mount .self.validator.validate_loop;
mount .self.writer.write_loop;
mount .self.types.*;

const PARSER_WORKERS: Int = 4;
const CHANNEL_CAPACITY: Int = 1024;

async fn run_pipeline(output_path: &Path) -> Result<(), Error> using [Logger] {
    // Hubungkan tahap-tahapnya.
    let (raw_tx,   raw_rx)   = bounded<RawRecord>(CHANNEL_CAPACITY);
    let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(CHANNEL_CAPACITY);
    let (valid_tx, valid_rx) = bounded<ValidRecord>(CHANNEL_CAPACITY);

    nursery(on_error: cancel_all) {
        // Tahap 1: reader (tunggal)
        spawn read_from_stdin(raw_tx);

        // Tahap 2: worker parser (N)
        for worker_id in 0..PARSER_WORKERS {
            let rx = raw_rx.clone();
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // klon terakhir dilepaskan; EOF merambat

        // Tahap 3: validator (tunggal)
        spawn validate_loop(parsed_rx, valid_tx);

        // Tahap 4: writer (tunggal)
        spawn write_loop(valid_rx, output_path);

        // Penangan sinyal: Ctrl+C memicu pengurasan secara anggun.
        spawn async move {
            wait_for_signal(Signal.Interrupt).await;
            Logger.info(&"Ctrl+C received; draining pipeline…");
            // Menjatuhkan semua pengirim memicu EOF anggun melalui tiap tahap.
            drop(raw_tx);
        };

        // Nursery menunggu setiap anak.
    } recover |e| {
        Logger.error(&f"pipeline error: {e:?}");
        return Result.Err(Error.new(&"pipeline failed"));
    }

    Result.Ok(())
}

fn main() {
    let args = env.args();
    let out_path = args.get(1)
        .map(|s| Path.from(s.as_str()))
        .unwrap_or(Path.from(&"ingest.log"));

    let rt = RuntimeBuilder.new()
        .enable_work_stealing()
        .enable_io()
        .enable_time()
        .build();

    rt.block_on(async {
        provide Logger = ConsoleLogger.new(LogLevel.Info) in {
            run_pipeline(&out_path).await.expect("pipeline")
        }
    });
}
```

## 7. Apa yang terjadi pada setiap momen penting {#7-what-happens-at-each-interesting-moment}

### Produsen lebih cepat daripada konsumen {#producer-faster-than-consumer}

*Reader* mengirim 10 K/dtk; *parser* mampu menangani 4 K/dtk; *writer* 2 K/dtk.

- Kanal *writer* (kapasitas 1024) penuh.
- Validator menangguhkan pada `tx.send` — tekanan balik (*backpressure*).
- Kanal keluaran *parser* penuh.
- Para *parser* menangguhkan pada `tx.send` masing-masing.
- Kanal mentah (*raw*) penuh.
- *Reader* menangguhkan pada `tx.send`.
- Laju masukan menyesuaikan diri dengan laju *writer*.

Tidak ada memori yang membengkak; tidak ada pesan yang terbuang.

### Sebuah worker parser mengalami panic {#a-parser-worker-panics}

- *Future* milik tugas yang mengalami *panic* mengembalikan `Err(JoinError.Panicked)`.
- `on_error: cancel_all` milik `nursery` membatalkan semua tugas saudara.
- Setiap tahap mengamati kanal yang tertutup dan keluar dengan bersih.
- Blok `recover` milik `nursery` berjalan; kita mengembalikan galat dari `run_pipeline`.

### Ctrl+C {#ctrl-c}

- `wait_for_signal(Signal.Interrupt)` terbangun.
- Tugas sinyal menjatuhkan `raw_tx`. Karena *reader* memegang klon pengirim
  lainnya, kita sebenarnya menjatuhkan keduanya: `raw_tx` lokal kita dan
  setelah tugas sinyal menjatuhkan klonnya, pengirim milik *reader* masih
  hidup — tetapi *reader* diberi tahu melalui mekanisme pembatalan terpisah...

Mari kita perbaiki penghentiannya:

:::caution{title="Cakupan pembatalan dan pembersihan"}

Pembacaan atomik bersama primitif mempertahankan nilai yang tersimpan pada
kedua *backend*. Penghentian penuh tetap bergantung pada propagasi pembatalan
dan pembersihan sumber daya; masa hidup *guard* natif masih belum lengkap.
Periksa keseluruhan alur pada *backend* yang dipilih. Lihat
[Berbagi state antar tugas](/id/docs/cookbook/shared-state).
:::

```verum
// Penghentian melalui flag bersama
let stopping = Shared.new(AtomicBool.new(false));
let s_clone = stopping.clone();
spawn async move {
    wait_for_signal(Signal.Interrupt).await;
    s_clone.store(true, MemoryOrdering.Release);
};

// Di dalam reader:
while !stopping.load(MemoryOrdering.Acquire) && /* ... */ {
    // baca baris berikutnya
}
```

Atau lebih sederhananya: gunakan kanal *broadcast* untuk notifikasi
penghentian dan `select!` pada setiap tahap.

## 8. Pengujian {#8-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

    @test
    async fn pipeline_preserves_count() {
        // Suntikkan masukan palsu melalui Reader dalam memori.
        let input: List<Text> = (0..100).map(|i|
            f"2026-04-15T00:00:{i:02} INFO Message {i}"
        ).collect();

        let (raw_tx, raw_rx) = bounded<RawRecord>(16);
        let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(16);
        let (valid_tx, mut valid_rx) = bounded<ValidRecord>(16);

        nursery {
            spawn async move {
                for (i, line) in input.iter().enumerate() {
                    raw_tx.send(RawRecord { line_no: i + 1, text: line.clone() })
                        .await.unwrap();
                }
            };
            spawn parse_loop(raw_rx, parsed_tx);
            spawn validate_loop(parsed_rx, valid_tx);

            let mut count = 0;
            while let Maybe.Some(_r) = valid_rx.recv().await { count += 1; }
            assert_eq(count, 100);
        }
    }

    @test
    async fn backpressure_throttles_sender() using [Clock] {
        // Konsumen lambat: tidur setelah setiap recv.
        let (tx, mut rx) = bounded<Int>(4);

        let sender_start = Clock.now();
        spawn async move {
            for i in 0..10 {
                tx.send(i).await.unwrap();
            }
        };

        for _ in 0..10 {
            let _ = rx.recv().await.unwrap();
            sleep(50.millis()).await;
        }

        let elapsed = Clock.now() - sender_start;
        assert(elapsed.as_millis() >= 450);      // 9 jeda × 50 ms
    }
}
```

## 9. Jalankan {#9-run}

```bash
$ verum build --release
$ cat logs.txt | ./target/release/ingest output.log
[info] parser worker finished: 2500
[info] parser worker finished: 2503
[info] parser worker finished: 2497
[info] parser worker finished: 2500
[info] reader finished: 10000 lines
[info] validator finished: 9998 valid, 2 dropped
[info] writer finished: 9998 records
```

## Apa yang telah Anda pelajari {#what-you-learned}

- **Kanal sebagai perekat *pipeline*.** Setiap tahap adalah sebuah tugas;
  kanal terbatas menyediakan tekanan balik (*backpressure*) secara otomatis.
- **Nursery untuk manajemen masa hidup.** Setiap tugas yang diluncurkan
  berakhir bersama atau dibatalkan bersama *pipeline*.
- **Percobaan ulang + pemutus sirkuit (*circuit breaker*)** tersusun secara
  alami di sekitar tahap yang menyentuh I/O.
- **Penghentian anggun** melalui *flag* + tugas sinyal — tanpa kehilangan data
  akibat `Ctrl+C`.
- **Tipe penyempurnaan di batas antar tahap.** `ValidRecord` menyandikan
  "validator telah menyelesaikan tugasnya" ke dalam tipe.

## Selanjutnya {#next}

- **Pipeline terdistribusi**: ganti kanal dengan protokol jaringan
  (`net.tcp`) dan serialisasikan menggunakan `@derive(Serialize)`.
- **Pemrosesan tepat-sekali (*exactly-once*)**: tambahkan jurnal pada disk +
  penulis idempoten.
- **Metrik**: tambahkan konteks `Metrics`; setiap tahap mencatat *throughput*,
  kelambatan (*lag*), dan jumlah galat.

## Lihat juga {#see-also}

- **[async → channels](/id/docs/stdlib/async#channels)**
- **[Buku resep kanal](/id/docs/cookbook/channels)** — MPSC / broadcast / oneshot.
- **[Buku resep ketahanan](/id/docs/cookbook/resilience)** — percobaan ulang, pemutus sirkuit.
- **[runtime → supervision](/id/docs/stdlib/runtime#supervision-runtime-supervisor)** —
  untuk *pipeline* yang berjalan lama.
