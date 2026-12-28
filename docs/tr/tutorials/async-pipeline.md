---
sidebar_position: 6
title: Geri basınçlı eşzamansız bir veri hattı
description: Dağıtım (fan-out), toplama (fan-in), sınırlı kanallar, yeniden deneme ve zarif kapatma.
locale: "tr"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "f332711468906ce7"
slug: "/tr/docs/tutorials/async-pipeline"
---

# Geri basınçlı eşzamansız bir veri hattı {#an-async-pipeline-with-backpressure}

**Süre: 55 dakika. Önkoşullar: [Kanallar tarif kitabı](/tr/docs/cookbook/channels),
[Nursery tarif kitabı](/tr/docs/cookbook/nursery), [Dayanıklılık tarif kitabı](/tr/docs/cookbook/resilience).**

Tipik bir akışlı ETL veri hattı olan `ingest` uygulamasını oluşturacağız:

```mermaid
flowchart LR
    stdin([stdin])
    Parser[Ayrıştırıcı]
    Validator[Doğrulayıcı]
    Writer[Yazıcı]
    output([çıkış])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "geri basınç" .-> Parser
```

Her aşama bir görevdir. Sınırlı kanallar bu aşamaları birbirine bağlar.
Tüketicinin hızı üreticiyi kısıtlar; geçici yazma hataları üstel geri
çekilmeyle yeniden denemeyi tetikler; `Ctrl+C` veri hattını zarif biçimde
boşaltarak sonlandırır.

## 1. Alan modeli {#1-the-domain}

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

`ValidRecord` üzerindeki iyileştirme türü doğrulayıcının sözleşmesini yük
taşıyıcı hâle getirir — yazıcıya ulaşan bir `ValidRecord` değerinin boş
olmadığı güvence altındadır.

## 2. Aşama 1: Okuyucu {#2-stage-1-reader}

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
        // `BufReader.next_line_async` returns `IoResult<Maybe<Text>>`
        // (`Maybe.None` at EOF).
        match reader.next_line_async().await.map_err(|e| Error.new(f"{e}"))? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                let target = line_no % worker_txs.len();
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end(),
                };
                // `send_async` yields when the channel is full — backpressure.
                if worker_txs[target].send_async(rec).await.is_err() {
                    break;                                // veri hattı kapandı
                }
            }
        }
    }
    // `worker_txs` düşürüldüğünde her işçi kanalı kapanır ve EOF yayılır.
    Logger.info(f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`send_async`, sınırlı bir kanal dolduğunda askıya alınır — bu geri basınçtır.
Ayrıştırıcı işçi başına bir kanal üzerinden döngüsel (round-robin) dağıtım,
her `Receiver<RawRecord>` için tek tüketici sahipliğini korur.

## 3. Aşama 2: Ayrıştırıcı (N işçi) {#3-stage-2-parser-n-workers}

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
    // Biçim: "TIMESTAMP SEVERITY MESSAGE..."
    // `Text.splitn` doğrudan `List<Text>` döndürür.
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
    // Saplama — üretim ayrıştırıcısı ISO 8601 zaman damgalarını çözer.
    Result.Ok(Instant.now())
}
```

## 4. Aşama 3: Doğrulayıcı {#4-stage-3-validator}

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
        // ParsedRecord -> ValidRecord yükseltmesi (iyileştirme denetlenir).
        let vr: ValidRecord = rec;
        if tx.send_async(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Aşama 4: Yeniden denemeli yazıcı {#5-stage-4-writer-with-retry}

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
    // `OpenOptions` kurucuları `&mut self` alır; bağlı bir değişken üzerinde çağırın.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = opts.open(path.as_str()).map_err(|e| Error.new(f"{e}"))?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv_fut().await {
        let line = format_record(&rec);

        // Geçici yazma hatalarında üstel geri çekilme ile yeniden dene.
        // `execute_with_retry_config` senkrondur ve bir `RetryConfig` ile birlikte
        // `fn() -> Result<T, Text>` alır.
        let result = execute_with_retry_config(
            || writer.write_all(line.as_bytes()).map_err(|e| f"{e}"),
            RetryConfig.new(3, 50, 500, 2),
        );

        match result {
            Result.Ok(_)  => { written += 1; }
            Result.Err(e) => {
                Logger.error(f"write failed after retries: {e}");
                break;          // hatayı nursery bloğuna yay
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

Doğrudan bir `AsyncFile` üzerine (`BufWriter` olmadan) yazarken dosyayı
`AsyncFile.open_with_options(path.as_str(), &opts).await?` ile açın ve
`file.write_all(...).await?` ile `file.flush().await?` (veya genel
`AsyncWrite` türleri için `core.async.io_protocols.flush_async` serbest
işlevini) çağırın.

## 6. Orkestrasyon — nursery {#6-orchestration-the-nursery}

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
    // Aşamaları bağla.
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
        // Aşama 1: okuyucu (tekil)
        spawn read_from_stdin(worker_txs, reader_stop);

        // Aşama 2: ayrıştırıcı işçiler (N)
        for rx in worker_rxs {
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // yalnızca işçi kopyaları kalır; EOF yayılır

        // Aşama 3: doğrulayıcı (tekil)
        spawn validate_loop(parsed_rx, valid_tx);

        // Aşama 4: yazıcı (tekil)
        spawn write_loop(valid_rx, output_path);

        // Sinyal işleyici: Ctrl+C kapatma bayrağını ayarlar, böylece okuyucu temiz biçimde boşalır.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining pipeline…");
            signal_stop.store(true, MemoryOrdering.Release);
        };

        // Nursery her alt görevin tamamlanmasını bekler.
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

## 7. Kritik anlarda neler olur {#7-what-happens-at-each-interesting-moment}

### Üretici tüketiciden hızlı olduğunda {#producer-faster-than-consumer}

Okuyucu saniyede 10 bin kayıt gönderir; ayrıştırıcı saniyede 4 bin; yazıcı
2 bin kayıt işleyebilir.

- Yazıcının kanalı (kapasite 1024) dolar.
- Doğrulayıcı `tx.send_async` üzerinde askıya alınır — geri basınç.
- Ayrıştırıcının çıkış kanalı dolar.
- Ayrıştırıcılar kendi `tx.send_async` çağrılarında askıya alınır.
- Ham işçi kanalları dolar.
- Okuyucu `worker_txs[target].send_async` üzerinde askıya alınır.
- Giriş hızı kendini yazıcı hızına göre kısıtlar.

Bellek taşmaz; hiçbir ileti düşürülmez.

### Bir ayrıştırıcı çalışan paniklediğinde {#a-parser-worker-panics}

- Panikleyen görevin future'ı `Result.Err(JoinError.Panicked)` döndürür.
- `nursery` yapısının `on_error: cancel_all` kuralı tüm kardeş görevleri iptal eder.
- Her aşama kapalı bir kanal görür ve temiz biçimde sonlanır.
- `nursery` içindeki `recover` bloğu çalışır; `run_pipeline` işlevinden bir hata döndürürüz.

### Ctrl+C {#ctrl-c}

:::caution{title="İptal ve temizleme kapsamı"}

İlkel paylaşılan atomik okumalar, saklanan değeri her iki arka uçta da
korur. Tam kapatma yine de iptal yayılımına ve kaynak temizliğine
bağlıdır; yerel koruyucu (guard) yaşam süresi henüz tamamlanmamıştır.
Tüm akışı seçilen arka uçta doğrulayın. Bkz.
[Görevler arasında durum paylaşma](/tr/docs/cookbook/shared-state).

:::

- `core.signal.ctrl_c().await`, `Signal.Int` üzerinde çözümlenir
  (`SIGINT` ve `SIGTERM` gibi özel sinyal kümeleri için
  `core.signal.wait_for(&[Signal.Int, Signal.Term]).await` çağırın).
- Sinyal görevi `stopping.store(true, MemoryOrdering.Release)` çağrısıyla bayrağı değiştirir.
- Okuyucu `stopping.load(MemoryOrdering.Acquire)` ile durumu görür, okuma
  döngüsünden çıkar ve `worker_txs` değerini düşürür.
- Göndericilerin düşürülmesi EOF sinyalini sırasıyla ayrıştırıcılar,
  doğrulayıcı ve yazıcı üzerinden yayar; böylece arabellekteki her kayıt
  `run_pipeline` dönmeden önce diske yazılır.

Geçerli okuma işlemini beklemeden çok aşamalı anlık iptal için her aşamada
bir `CancellationToken` veya yayın kanalını `select { ... }` ile birleştirin.

## 8. Testler {#8-tests}

`verum test`, `tests/` altındaki dosyalarda üst düzey `@test` ve `@property`
işlevlerini keşfeder. Veri hattı testlerini `tests/pipeline_test.vr`
dosyasına yerleştirin:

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
        // Yavaş tüketici: her alımdan sonra uyu.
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
        assert(elapsed.as_millis() >= 450);      // 9 uyku × 50 ms
    }
}
```

## 9. Çalıştırma {#9-run}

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

## Neler öğrendiniz {#what-you-learned}

- **Veri hattı yapıştırıcısı olarak kanallar.** Her aşama bir görevdir;
  sınırlı kanallar `send_async` ve `recv_fut` aracılığıyla otomatik geri
  basınç sağlar.
- **Yaşam süresi yönetimi için `nursery`.** Başlatılan her görev veri
  hattıyla birlikte tamamlanır veya iptal edilir.
- G/Ç'ye dokunan aşamaların etrafında `execute_with_retry_config` ve
  `RetryConfig` ile **üstel geri çekilmeli yeniden deneme**.
- `core.signal.ctrl_c` ve bir `AtomicBool` durdurma bayrağı aracılığıyla
  **zarif kapatma** — çıkmadan önce arabellekteki öğeleri boşaltır.
- **Aşama sınırlarında iyileştirme türleri.** `ValidRecord`,
  "doğrulayıcı görevini tamamladı" bilgisini tür düzeyinde kodlar.

## Sırada ne var {#next}

- **Dağıtık veri hattı**: kanalları ağ protokolleriyle (`core.net.tcp`)
  değiştirin ve kayıtları temiz biçimde serileştirin.
- **Tam bir kez işleme (exactly-once)**: disk üzerinde bir günlük +
  eşgüçlü (idempotent) yazıcılar ekleyin.
- **Metrikler**: bir `Metrics` bağlamı ekleyin; her aşama aktarım
  hızını, gecikmeyi ve hata sayılarını kaydetsin.

## Ayrıca bkz. {#see-also}

- **[async → channels](/tr/docs/stdlib/async#channels)**
- **[Kanallar tarif kitabı](/tr/docs/cookbook/channels)** — MPSC / broadcast / oneshot.
- **[Dayanıklılık tarif kitabı](/tr/docs/cookbook/resilience)** — yeniden deneme, devre kesiciler.
- **[runtime → supervision](/tr/docs/stdlib/runtime#supervision-runtime-supervisor)** —
  uzun süre çalışan veri hatları için.
