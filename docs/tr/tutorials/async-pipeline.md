---
sidebar_position: 6
title: Geri basınçlı eşzamansız bir veri hattı
description: Dağıtım (fan-out), toplama (fan-in), sınırlı kanallar, yeniden deneme ve zarif kapatma.
locale: "tr"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "2e1b0bd095d32163"
slug: "/tr/docs/tutorials/async-pipeline"
---

# Geri basınçlı eşzamansız bir veri hattı {#an-async-pipeline-with-backpressure}

**Süre: 55 dakika. Önkoşullar: [Kanallar tarif kitabı](/tr/docs/cookbook/channels),
[Nursery tarif kitabı](/tr/docs/cookbook/nursery), [Dayanıklılık tarif kitabı](/tr/docs/cookbook/resilience).**

Tipik bir akışlı ETL veri hattı olan `ingest` uygulamasını oluşturacağız:

```mermaid
flowchart LR
    stdin([stdin])
    Parser["Ayrıştırıcı"]
    Validator["Doğrulayıcı"]
    Writer["Yazıcı"]
    output(["çıkış"])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "geri basınç" .-> Parser
```

Her aşama bir görevdir. Kanallar bu aşamaları birbirine bağlar. Tüketicinin
hızı üreticiyi yavaşlatır; hatalar üstel geri çekilme (exponential backoff) ile
yeniden denemeyi tetikler; `Ctrl+C` veri hattını zarifçe boşaltır.

## 1. Alan modeli {#1-the-domain}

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

`ValidRecord` üzerindeki iyileştirme, doğrulayıcının sözleşmesini
taşıyıcı hale getirir — yazıcıya ulaşan bir `ValidRecord` değerinin boş
olmadığı garanti edilir.

## 2. Aşama 1: Okuyucu {#2-stage-1-reader}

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
        // `BufReader.next_line_async` işlevi `IoResult<Maybe<Text>>` döndürür;
        // EOF değeri `Maybe.None` olur. `read_line_async` yoktur ve onun ima
        // ettiği 0 baytlık EOF kontrolü de bulunmaz.
        match reader.next_line_async().await? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end().to_string(),
                };
                // Kuyruk doluysa askıya al — üretici tüketiciyi bekler.
                if tx.send(rec).await.is_err() { break; } // veri hattı kapandı
            }
        }
    }
    Logger.info(&f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

Kanal dolduğunda `tx.send` askıya alınır — işte geri basınç budur.

## 3. Aşama 2: Ayrıştırıcı (N çalışan) {#3-stage-2-parser-n-workers}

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
    // Biçim: "TIMESTAMP SEVERITY MESSAGE..."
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
    // Taslak — gerçek bir ayrıştırıcı ISO 8601 vb. biçimleri işler.
    Result.Ok(Instant.now())
}
```

## 4. Aşama 3: Doğrulayıcı {#4-stage-3-validator}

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
        // ParsedRecord -> ValidRecord yükseltmesi (iyileştirme denetlenir).
        let vr: ValidRecord = rec;
        if tx.send(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(&f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Aşama 4: Yeniden denemeli yazıcı {#5-stage-4-writer-with-retry}

`src/writer.vr`:

```verum
mount core.async.*;
mount core.io.*;
mount .self.types.ValidRecord;

public async fn write_loop(
    mut rx: Receiver<ValidRecord>,
    path: &Path,
) -> Result<Int, Error> using [Logger] {
    // `open_async` mevcut değildir; eşzamansız giriş noktası
    // `AsyncFile.open_with_options` işlevidir. Ayrıca OpenOptions
    // oluşturucu yöntemleri `&mut self` alır, bu yüzden BAĞLANMIŞ bir
    // değişken üzerinde çağrılırlar — `new()` üzerinden zincirlemek null
    // referans hatasına yol açar.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = AsyncFile.open_with_options(path, &opts).await?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv().await {
        let line = format_record(&rec);

        // Geçici yazma hatalarında üstel geri çekilme ile yeniden dene.
        let result = execute_with_retry_config(
            // `write_all` işlevi `Write` protokolünden gelir ve
            // EŞZAMANLIDIR — `BufWriter` eşzamansız yazıcı içermez.
            || writer.write_all(line.as_bytes()),
            // `RetryConfig` tam olarak dört alana sahiptir ve
            // `backoff_factor` Float değil, Int çarpanıdır.
            // `jitter` alanı yoktur.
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
                break;          // hatayı nursery'ye ilet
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

## 6. Orkestrasyon — `nursery` {#6-orchestration-the-nursery}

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
    // Aşamaları birbirine bağla.
    let (raw_tx,   raw_rx)   = bounded<RawRecord>(CHANNEL_CAPACITY);
    let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(CHANNEL_CAPACITY);
    let (valid_tx, valid_rx) = bounded<ValidRecord>(CHANNEL_CAPACITY);

    nursery(on_error: cancel_all) {
        // Aşama 1: okuyucu (tekil)
        spawn read_from_stdin(raw_tx);

        // Aşama 2: ayrıştırıcı çalışanlar (N)
        for worker_id in 0..PARSER_WORKERS {
            let rx = raw_rx.clone();
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // son kopya bırakıldı; EOF yayılır

        // Aşama 3: doğrulayıcı (tekil)
        spawn validate_loop(parsed_rx, valid_tx);

        // Aşama 4: yazıcı (tekil)
        spawn write_loop(valid_rx, output_path);

        // Sinyal işleyici: Ctrl+C zarif boşaltmayı tetikler.
        spawn async move {
            wait_for_signal(Signal.Interrupt).await;
            Logger.info(&"Ctrl+C received; draining pipeline…");
            // Tüm göndericilerin düşürülmesi her aşamada zarif EOF'yi tetikler.
            drop(raw_tx);
        };

        // Nursery her alt görevin bitmesini bekler.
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

## 7. Kritik anlarda neler olur {#7-what-happens-at-each-interesting-moment}

### Üretici tüketiciden hızlı olduğunda {#producer-faster-than-consumer}

Okuyucu saniyede 10 bin kayıt gönderir; ayrıştırıcı saniyede 4 bin; yazıcı 2 bin kayıt işleyebilir.

- Yazıcının kanalı (kapasite 1024) dolar.
- Doğrulayıcı `tx.send` üzerinde askıya alınır — geri basınç.
- Ayrıştırıcının çıkış kanalı dolar.
- Ayrıştırıcılar kendi `tx.send` çağrılarında askıya alınır.
- Ham veri kanalı dolar.
- Okuyucu `tx.send` üzerinde askıya alınır.
- Giriş hızı kendini yazıcı hızına göre kısıtlar.

Bellek taşmaz; hiçbir ileti düşürülmez.

### Bir ayrıştırıcı çalışan paniklediğinde {#a-parser-worker-panics}

- Panikleyen görevin future'ı `Err(JoinError.Panicked)` döndürür.
- `nursery` yapısının `on_error: cancel_all` kuralı tüm kardeş görevleri iptal eder.
- Her aşama kapalı bir kanal görür ve temiz biçimde sonlanır.
- `nursery` içindeki `recover` bloğu çalışır; `run_pipeline` işlevinden bir hata döndürürüz.

### Ctrl+C {#ctrl-c}

- `wait_for_signal(Signal.Interrupt)` uyanır.
- Sinyal görevi `raw_tx` göndericisini düşürür. Okuyucu diğer gönderici
  kopyasını tuttuğu için aslında ikisini de düşürmemiz gerekir: yerel
  `raw_tx` değişkenimiz ve sinyal görevi kendi kopyasını düşürdükten
  sonra okuyucunun kendi göndericisi hâlâ canlıdır — ancak okuyucuya
  ayrı bir iptal mekanizması aracılığıyla bildirim yapılır...

Kapatma mantığını düzeltelim:

:::caution{title="İptal ve temizleme kapsamı"}

İlkel paylaşılan atomik okumalar, saklanan değeri her iki arka uçta da
korur. Tam kapatma yine de iptal yayılımına ve kaynak temizliğine
bağlıdır; yerel koruyucu (guard) yaşam süresi henüz tamamlanmamıştır.
Tüm akışı seçilen arka uçta doğrulayın. Bkz.
[Görevler arasında durum paylaşma](/tr/docs/cookbook/shared-state).
:::

```verum
// Paylaşılan bayrak üzerinden kapatma
let stopping = Shared.new(AtomicBool.new(false));
let s_clone = stopping.clone();
spawn async move {
    wait_for_signal(Signal.Interrupt).await;
    s_clone.store(true, MemoryOrdering.Release);
};

// Okuyucu içinde:
while !stopping.load(MemoryOrdering.Acquire) && /* ... */ {
    // sonraki satırı oku
}
```

Veya daha basitçe: kapatma bildirimleri için bir yayın (broadcast) kanalı
ve her aşamada `select!` kullanın.

## 8. Testler {#8-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

    @test
    async fn pipeline_preserves_count() {
        // Bellek içi bir Reader üzerinden sahte girdi enjekte et.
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
        // Yavaş tüketici: her recv sonrasında uyu.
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
        assert(elapsed.as_millis() >= 450);      // 9 uyku × 50 ms
    }
}
```

## 9. Çalıştırma {#9-run}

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

## Neler öğrendiniz {#what-you-learned}

- **Veri hattı yapıştırıcısı olarak kanallar.** Her aşama bir görevdir;
  sınırlı kanallar otomatik geri basınç sağlar.
- **Yaşam süresi yönetimi için `nursery`.** Başlatılan her görev
  veri hattıyla birlikte yaşar veya onunla iptal edilir.
- **Yeniden deneme + devre kesici (circuit breaker)** G/Ç'ye dokunan
  aşamalarda doğal biçimde birleşir.
- **Bayrak + sinyal göreviyle zarif kapatma** — `Ctrl+C` kaynaklı
  veri kaybı yaşanmaz.
- **Aşama sınırlarında iyileştirme türleri.** `ValidRecord`,
  "doğrulayıcı görevini tamamladı" bilgisini tür düzeyinde kodlar.

## Sırada ne var {#next}

- **Dağıtık veri hattı**: kanalları ağ protokolleriyle (`net.tcp`)
  değiştirin ve `@derive(Serialize)` ile serileştirin.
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
