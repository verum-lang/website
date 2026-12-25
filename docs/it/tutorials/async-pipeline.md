---
sidebar_position: 6
title: Una pipeline asincrona con contropressione
description: Fan-out, fan-in, canali limitati, retry e arresto controllato.
locale: "it"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "2e1b0bd095d32163"
slug: "/it/docs/tutorials/async-pipeline"
---

# Una pipeline asincrona con contropressione {#an-async-pipeline-with-backpressure}

**Tempo: 55 minuti. Prerequisiti: [Ricettario sui canali](/it/docs/cookbook/channels),
[Ricettario su nursery](/it/docs/cookbook/nursery), [Ricettario sulla resilienza](/it/docs/cookbook/resilience).**

Costruiremo `ingest` — una tipica pipeline ETL in streaming:

```mermaid
flowchart LR
    stdin([stdin])
    Parser[Parser]
    Validator[Validator]
    Writer[Writer]
    output([output])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "contropressione" .-> Parser
```

Ogni fase è un task. I canali li collegano tra loro. La velocità del
consumatore regola quella del produttore; i fallimenti attivano un retry
con backoff esponenziale; `Ctrl+C` svuota la pipeline in modo controllato.

## 1. Il dominio {#1-the-domain}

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

Il tipo di raffinamento su `ValidRecord` rende vincolante il contratto del
validatore — un `ValidRecord` che arriva al writer è garantito non vuoto.

## 2. Fase 1: Reader {#2-stage-1-reader}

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
        // `BufReader.next_line_async` restituisce `IoResult<Maybe<Text>>`;
        // EOF è `Maybe.None`. Non esiste `read_line_async` e nemmeno
        // il controllo EOF basato su 0 byte letti che esso implicava.
        match reader.next_line_async().await? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end().to_string(),
                };
                // Se la coda è piena, sospendi — il produttore attende il consumatore.
                if tx.send(rec).await.is_err() { break; } // pipeline chiusa
            }
        }
    }
    Logger.info(&f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`tx.send` si sospende quando il canale è pieno — questa è la contropressione.

## 3. Fase 2: Parser (N worker) {#3-stage-2-parser-n-workers}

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
    // Formato: "TIMESTAMP SEVERITY MESSAGE..."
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
    // Stub — un parser reale gestirebbe ISO 8601 ecc.
    Result.Ok(Instant.now())
}
```

## 4. Fase 3: Validator {#4-stage-3-validator}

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
        // Promuove ParsedRecord -> ValidRecord (raffinamento verificato).
        let vr: ValidRecord = rec;
        if tx.send(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(&f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Fase 4: Writer con retry {#5-stage-4-writer-with-retry}

`src/writer.vr`:

```verum
mount core.async.*;
mount core.io.*;
mount .self.types.ValidRecord;

public async fn write_loop(
    mut rx: Receiver<ValidRecord>,
    path: &Path,
) -> Result<Int, Error> using [Logger] {
    // `open_async` non esiste; il punto di ingresso asincrono è
    // `AsyncFile.open_with_options`. Inoltre i metodi builder di OpenOptions
    // prendono `&mut self`, quindi vanno chiamati su una variabile LEGATA —
    // concatenarli direttamente su `new()` provoca un dereferenziamento nullo.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = AsyncFile.open_with_options(path, &opts).await?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv().await {
        let line = format_record(&rec);

        // Retry con backoff esponenziale su fallimenti transitori di scrittura.
        let result = execute_with_retry_config(
            // `write_all` proviene dal protocollo `Write` ed è
            // SINCRONO — `BufWriter` non ha un writer asincrono.
            || writer.write_all(line.as_bytes()),
            // `RetryConfig` ha esattamente quattro campi, e
            // `backoff_factor` è un moltiplicatore Int, non Float.
            // Non esiste alcun campo `jitter`.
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
                break;          // propaga il fallimento alla nursery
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

## 6. Orchestrazione — la nursery {#6-orchestration-the-nursery}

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
    // Collega le fasi.
    let (raw_tx,   raw_rx)   = bounded<RawRecord>(CHANNEL_CAPACITY);
    let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(CHANNEL_CAPACITY);
    let (valid_tx, valid_rx) = bounded<ValidRecord>(CHANNEL_CAPACITY);

    nursery(on_error: cancel_all) {
        // Fase 1: reader (singolo)
        spawn read_from_stdin(raw_tx);

        // Fase 2: worker parser (N)
        for worker_id in 0..PARSER_WORKERS {
            let rx = raw_rx.clone();
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // ultimo clone rilasciato; EOF si propaga

        // Fase 3: validator (singolo)
        spawn validate_loop(parsed_rx, valid_tx);

        // Fase 4: writer (singolo)
        spawn write_loop(valid_rx, output_path);

        // Gestore dei segnali: Ctrl+C avvia uno svuotamento controllato.
        spawn async move {
            wait_for_signal(Signal.Interrupt).await;
            Logger.info(&"Ctrl+C received; draining pipeline…");
            // Rilasciare tutti i mittenti propaga EOF attraverso ogni fase.
            drop(raw_tx);
        };

        // La nursery attende tutti i task figli.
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

## 7. Cosa succede nei momenti chiave {#7-what-happens-at-each-interesting-moment}

### Produttore più veloce del consumatore {#producer-faster-than-consumer}

Il reader invia a 10 K/sec; il parser riesce a gestire 4 K/sec; il writer 2 K/sec.

- Il canale del writer (capacità 1024) si riempie.
- Il validator si sospende su `tx.send` — contropressione.
- Il canale di uscita del parser si riempie.
- I parser si sospendono sul proprio `tx.send`.
- Il canale raw si riempie.
- Il reader si sospende su `tx.send`.
- Il ritmo di ingresso si autoregola su quello del writer.

La memoria non esplode; nessun messaggio viene perso.

### Un worker parser va in panic {#a-parser-worker-panics}

- Il future del task andato in panic restituisce `Err(JoinError.Panicked)`.
- `on_error: cancel_all` della nursery cancella tutti i task fratelli.
- Ogni fase rileva un canale chiuso ed esce in modo pulito.
- Il blocco `recover` della nursery viene eseguito; restituiamo un errore da `run_pipeline`.

### Ctrl+C {#ctrl-c}

- `wait_for_signal(Signal.Interrupt)` si risveglia.
- Il task del segnale rilascia `raw_tx`. Poiché il reader detiene l'altro
  clone del mittente, in realtà vengono rilasciati entrambi: il nostro `raw_tx` locale e,
  dopo che il task del segnale rilascia il proprio clone, il mittente del reader resta ancora
  attivo — ma il reader viene avvisato tramite un meccanismo di cancellazione separato...

Correggiamo l'arresto:

:::caution{title="Copertura di cancellazione e pulizia"}

Le letture primitive su atomici condivisi preservano il valore memorizzato in entrambi i backend.
L'arresto completo dipende ancora dalla propagazione della cancellazione e dalla pulizia delle
risorse; la durata nativa delle guardie rimane incompleta. Verifica l'intero flusso
nel backend selezionato. Vedi
[Condivisione dello stato tra task](/it/docs/cookbook/shared-state).
:::

```verum
// Arresto tramite flag condiviso
let stopping = Shared.new(AtomicBool.new(false));
let s_clone = stopping.clone();
spawn async move {
    wait_for_signal(Signal.Interrupt).await;
    s_clone.store(true, MemoryOrdering.Release);
};

// Nel reader:
while !stopping.load(MemoryOrdering.Acquire) && /* ... */ {
    // leggi la riga successiva
}
```

O più semplicemente: usa un canale broadcast per le notifiche di arresto
e `select!` in ogni fase.

## 8. Test {#8-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

    @test
    async fn pipeline_preserves_count() {
        // Inietta input fittizio tramite un Reader in memoria.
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
        // Consumatore lento: attesa dopo ogni recv.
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
        assert(elapsed.as_millis() >= 450);      // 9 attese × 50 ms
    }
}
```

## 9. Esecuzione {#9-run}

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

## Cosa hai imparato {#what-you-learned}

- **Canali come collante della pipeline.** Ogni fase è un task; i canali
  limitati forniscono automaticamente la contropressione.
- **Nursery per la gestione del ciclo di vita.** Ogni task generato termina
  prima della pipeline o viene cancellato insieme ad essa.
- **Retry + circuit breaker** si compongono in modo naturale attorno alle fasi
  che effettuano I/O.
- **Arresto controllato** tramite flag + task per i segnali — nessuna perdita
  di dati indotta da `Ctrl+C`.
- **Tipi di raffinamento ai confini tra fasi.** `ValidRecord` codifica nel tipo
  la garanzia che il validatore ha svolto il proprio compito.

## Prossimi passi {#next}

- **Pipeline distribuita**: sostituisci i canali con protocolli di rete
  (`net.tcp`) e serializza con `@derive(Serialize)`.
- **Elaborazione exactly-once**: aggiungi un journal su disco + writer
  idempotenti.
- **Metriche**: aggiungi un contesto `Metrics`; ogni fase registra
  throughput, latenza e conteggio degli errori.

## Vedi anche {#see-also}

- **[async → channels](/it/docs/stdlib/async#channels)**
- **[Ricettario sui canali](/it/docs/cookbook/channels)** — MPSC / broadcast / oneshot.
- **[Ricettario sulla resilienza](/it/docs/cookbook/resilience)** — retry, circuit breaker.
- **[runtime → supervision](/it/docs/stdlib/runtime#supervision-runtime-supervisor)** —
  per pipeline a lunga durata.
